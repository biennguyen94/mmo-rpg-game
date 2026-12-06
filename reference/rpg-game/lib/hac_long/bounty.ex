defmodule HacLong.Bounty do
  @moduledoc """
  Bảng Truy Nã (DECISIONS "Bảng Truy Nã"): treo vàng lên đầu người đã đồ sát mình; ai hạ được người đó trong đồ sát thì
  ăn toàn bộ.

  - Treo (`post/5`, gọi trong Session như chợ): chỉ lên người đã hạ mình trong đồ sát ngoài bản đồ (không tính sự kiện,
    đấu giao hữu) trong `RULES.bounty.killer_hours` giờ (`record_kill/3`, Slay gọi). Mỗi lần treo `amount`
    (`min`..`max`) + phí `fee_pct` (mất luôn), trừ vàng và ghi bảng `bounties` trong một transaction. Mỗi người đang treo
    tối đa `max_open` lệnh. Lệnh gắn với **nhân vật** (tài khoản + tên): đổi sang nhân vật khác thì không bị săn.
  - Ăn (`claimable/4` + `mark_claimed!/3`, Slay gọi khi chốt đồ sát ngoài bản đồ, cùng transaction ghi hai nhân vật):
    người hạ ăn tổng mọi lệnh đang treo lên người gục. Không ăn khi cùng tổ đội, người hạ là bot. Hạ người đang bị truy
    nã thì không bị tên đỏ.
  - Hết hạn (`hours` giờ) chưa ai ăn: trả `amount` qua thư cho người treo (không trả phí). Tiến trình quét mỗi phút
    (tắt khi test: `config :hac_long, :bounty, auto: false`; test gọi `expire/1`).
  - Tổng tiền treo theo tên (`totals/0`) giữ ở `:persistent_term`, đẩy PubSub `"bounty"` khi đổi (dấu 💀 trên bản đồ).

  Danh sách "ai vừa hạ mình" giữ ở ETS `:bounty_kills` (như tên đỏ ở `HacLong.Slay`): khởi động lại server thì mất
  (chấp nhận).
  """
  use GenServer
  require Logger
  import Ecto.Query

  alias HacLong.{Mailbox, Repo}
  alias HacLong.Accounts.User
  alias HacLong.Game.Data
  alias HacLong.World.Maps

  @kills :bounty_kills
  @totals {__MODULE__, :totals}

  def rules, do: Data.rules().bounty

  def start_link(_), do: GenServer.start_link(__MODULE__, nil, name: __MODULE__)

  @impl true
  def init(nil) do
    ensure_table()
    if auto?(), do: Process.send_after(self(), :tick, 5_000)
    {:ok, nil}
  end

  @impl true
  def handle_info(:tick, st) do
    try do
      expire()
    rescue
      e -> Logger.error("Bảng Truy Nã: " <> Exception.message(e))
    end

    Process.send_after(self(), :tick, 60_000)
    {:noreply, st}
  end

  defp auto?, do: Application.get_env(:hac_long, :bounty, [])[:auto] != false

  defp ensure_table do
    if :ets.whereis(@kills) == :undefined,
      do: :ets.new(@kills, [:named_table, :public, :bag, write_concurrency: true])

    :ok
  end

  defp now, do: DateTime.utc_now() |> DateTime.truncate(:second)

  # truy vấn không schema trả cột utc_datetime dạng NaiveDateTime (giờ UTC)
  defp unix(%NaiveDateTime{} = t), do: t |> DateTime.from_naive!("Etc/UTC") |> DateTime.to_unix()
  defp unix(%DateTime{} = t), do: DateTime.to_unix(t)
  defp now_ms, do: System.system_time(:millisecond)

  @doc "Phí treo cho `amount` vàng (làm tròn lên)."
  def fee(amount), do: ceil(amount * rules().fee_pct)

  # ---------- ai vừa hạ mình ----------

  @doc "Slay: `winner` (tên `name`) vừa hạ `loser` trong đồ sát ngoài bản đồ."
  def record_kill(loser, winner, name) do
    ensure_table()
    :ets.insert(@kills, {loser, winner, name, now_ms()})
    :ok
  end

  @doc "Người đã hạ `uid` trong `killer_hours` giờ qua, mới nhất trước: `[%{uid, name, at}]` (mỗi tên một dòng)."
  def killers(uid) do
    ensure_table()
    since = now_ms() - rules().killer_hours * 3_600_000

    :ets.lookup(@kills, uid)
    |> Enum.filter(fn {_, _, _, t} -> t >= since end)
    |> Enum.sort_by(fn {_, _, _, t} -> -t end)
    |> Enum.uniq_by(fn {_, w, n, _} -> {w, n} end)
    |> Enum.map(fn {_, w, n, t} -> %{uid: w, name: n, at: div(t, 1000)} end)
  end

  @doc false
  def clear_kills, do: ensure_table() && :ets.delete_all_objects(@kills)

  # ---------- treo ----------

  defp open_q,
    do: from(b in "bounties", where: is_nil(b.claimed_at) and is_nil(b.refunded_at))

  @doc """
  Treo `amount` vàng lên `target` (tên người đã hạ mình). `save`: ghi nhân vật (gọi trong transaction).
  `{:ok, msg, p}` hoặc `{:error, msg}`.
  """
  def post(uid, p, target, amount, save) do
    r = rules()
    k = Enum.find(killers(uid), &(&1.name == target))
    cost = is_integer(amount) && amount + fee(amount)

    open =
      Repo.one(from(b in open_q(), where: b.poster_id == ^uid, select: count(b.id)))

    cond do
      p.battle && !p.battle[:over] ->
        {:error, "Đang trong trận đấu."}

      k == nil ->
        {:error, "Chỉ treo thưởng được lên người đã đồ sát bạn trong #{r.killer_hours} giờ qua."}

      not is_integer(amount) or amount < r.min or amount > r.max ->
        {:error, "Tiền thưởng từ #{fmt(r.min)} tới #{fmt(r.max)} vàng."}

      p.gold < cost ->
        {:error, "Cần #{fmt(cost)} vàng (thưởng #{fmt(amount)} + phí #{fmt(fee(amount))})."}

      open >= r.max_open ->
        {:error, "Bạn đang treo đủ #{r.max_open} lệnh truy nã."}

      true ->
        p2 = %{p | gold: p.gold - cost}
        at = now()

        Repo.transaction(fn ->
          Repo.insert_all("bounties", [
            %{
              target_id: k.uid,
              target_name: k.name,
              poster_id: uid,
              poster_name: p.name,
              amount: amount,
              fee: fee(amount),
              expires_at: DateTime.add(at, r.hours * 3600, :second),
              inserted_at: at
            }
          ])

          HacLong.Game.Characters.put_reason("BOUNTY")
          save.(p2)
        end)

        changed()
        total = totals()[k.name] || amount

        if amount >= r.announce_min,
          do:
            HacLong.Chat.system(
              "💀 #{p.name} treo #{fmt(amount)} vàng truy nã #{k.name} (tổng #{fmt(total)} vàng)."
            )

        {:ok,
         "Đã treo #{fmt(amount)} vàng truy nã #{k.name} (phí #{fmt(fee(amount))}). Ai hạ được trong #{r.hours} giờ sẽ nhận.",
         p2}
    end
  end

  # ---------- ăn thưởng ----------

  @doc """
  Slay, trước transaction chốt đồ sát ngoài bản đồ: lệnh treo lên `loser` (nhân vật `loser_name`) mà `winner` ăn được.
  `{tổng, [id]}`; `{0, []}` khi không có hoặc không được ăn (bot, cùng tổ đội).
  """
  def claimable(winner, loser, loser_name, opts \\ []) do
    ids_total =
      from(b in open_q(),
        where: b.target_id == ^loser and b.target_name == ^loser_name,
        select: {b.id, b.amount}
      )
      |> Repo.all()

    cond do
      ids_total == [] -> {0, []}
      winner == loser -> {0, []}
      bot?(winner) -> {0, []}
      Keyword.get(opts, :same_party, false) -> {0, []}
      true -> {Enum.sum(Enum.map(ids_total, &elem(&1, 1))), Enum.map(ids_total, &elem(&1, 0))}
    end
  end

  @doc "Đang bị truy nã (còn lệnh treo lên nhân vật này)."
  def wanted?(uid, name),
    do: Repo.exists?(from(b in open_q(), where: b.target_id == ^uid and b.target_name == ^name))

  @doc """
  Trong transaction chốt đồ sát: đánh dấu các lệnh `ids` đã bị `winner` (tên `name`) ăn. Lệnh vừa hết hạn / bị ăn chỗ
  khác thì raise (transaction quay lui, `Slay` coi như chốt lỗi).
  """
  def mark_claimed!(ids, winner, name) do
    n = length(ids)

    {^n, _} =
      Repo.update_all(from(b in open_q(), where: b.id in ^ids),
        set: [claimed_by: winner, claimer_name: name, claimed_at: now()]
      )

    :ok
  end

  @doc "Sau khi chốt (ngoài transaction): làm mới tổng, báo kênh chung, thư cho người treo."
  def claimed(ids, winner_name, target_name, total) do
    changed()
    HacLong.Chat.system("🎯 #{winner_name} hạ #{target_name}, nhận #{fmt(total)} vàng truy nã.")

    from(b in "bounties", where: b.id in ^ids, select: b.poster_id)
    |> Repo.all()
    |> Enum.reject(&is_nil/1)
    |> Enum.uniq()
    |> Enum.each(
      &Mailbox.send(&1, %{
        subject: "🎯 #{target_name} đã bị hạ",
        body: "#{winner_name} đã hạ #{target_name} và nhận tiền thưởng truy nã."
      })
    )

    :ok
  end

  # ---------- hết hạn ----------

  @doc "Trả lại tiền các lệnh quá hạn (qua thư, không trả phí). Trả số lệnh đã trả."
  def expire(at \\ now()) do
    rows =
      from(b in open_q(),
        where: b.expires_at <= ^at,
        select: %{id: b.id, poster: b.poster_id, target: b.target_name, amount: b.amount}
      )
      |> Repo.all()

    n =
      Enum.count(rows, fn r ->
        {:ok, ok} =
          Repo.transaction(fn ->
            case Repo.update_all(from(b in open_q(), where: b.id == ^r.id),
                   set: [refunded_at: at]
                 ) do
              {1, _} ->
                if r.poster,
                  do:
                    Mailbox.send(r.poster, %{
                      subject: "Truy nã #{r.target} hết hạn",
                      body:
                        "Chưa ai hạ được #{r.target}. Trả lại #{fmt(r.amount)} vàng tiền thưởng (phí treo không hoàn lại).",
                      gold: r.amount
                    })

                true

              _ ->
                false
            end
          end)

        ok
      end)

    if n > 0, do: changed()
    n
  end

  # ---------- xem ----------

  @doc "Tổng tiền đang treo theo tên nhân vật: `%{tên => vàng}` (dấu 💀 trên bản đồ)."
  def totals do
    case :persistent_term.get(@totals, nil) do
      nil ->
        t = load_totals()
        :persistent_term.put(@totals, t)
        t

      t ->
        t
    end
  end

  defp load_totals do
    from(b in open_q(), group_by: b.target_name, select: {b.target_name, sum(b.amount)})
    |> Repo.all()
    |> Map.new(fn {n, s} -> {n, to_int(s)} end)
  end

  defp changed do
    :persistent_term.erase(@totals)
    Phoenix.PubSub.broadcast(HacLong.PubSub, "bounty", {:bounties, totals()})
  end

  @doc """
  Bảng truy nã: mỗi người bị truy nã một dòng `%{name, total, count, posters, expires_at, where, online}` (nhiều tiền
  trước). `where`: tên bản đồ người đó đang đứng (chỉ khi đang online đúng nhân vật đó).
  """
  def board do
    from(b in open_q(),
      order_by: [asc: b.id],
      select: %{
        target_id: b.target_id,
        name: b.target_name,
        amount: b.amount,
        poster: b.poster_name,
        expires_at: b.expires_at
      }
    )
    |> Repo.all()
    |> Enum.group_by(&{&1.target_id, &1.name})
    |> Enum.map(fn {{uid, name}, l} ->
      loc = location(uid, name)

      %{
        name: name,
        total: Enum.sum(Enum.map(l, & &1.amount)),
        count: length(l),
        posters: l |> Enum.map(& &1.poster) |> Enum.uniq(),
        expires_at: l |> Enum.map(& &1.expires_at) |> Enum.map(&unix/1) |> Enum.max(),
        online: loc != nil,
        where: loc
      }
    end)
    |> Enum.sort_by(&(-&1.total))
  end

  @doc "Lệnh mình đang treo: `[%{id, name, amount, expires_at}]`."
  def mine(uid) do
    from(b in open_q(),
      where: b.poster_id == ^uid,
      order_by: [desc: b.id],
      select: %{id: b.id, name: b.target_name, amount: b.amount, expires_at: b.expires_at}
    )
    |> Repo.all()
    |> Enum.map(&%{&1 | expires_at: unix(&1.expires_at)})
  end

  # tên bản đồ người `uid` đang đứng, chỉ khi đang online đúng nhân vật `name`
  defp location(uid, name) do
    case Registry.lookup(HacLong.Game.Registry, uid) do
      [{pid, _}] ->
        try do
          case GenServer.call(pid, :online_info, 1000) do
            %{name: ^name, map: m} -> Maps.get(m).name
            _ -> nil
          end
        catch
          :exit, _ -> nil
        end

      [] ->
        nil
    end
  end

  @doc "Người ăn nhiều vàng truy nã nhất `days` ngày qua: `[%{uid, name, gold, count}]`."
  def top_hunters(days, n) do
    since = DateTime.add(now(), -days * 86_400, :second)

    from(b in "bounties",
      where: not is_nil(b.claimed_by) and b.claimed_at >= ^since,
      group_by: [b.claimed_by, b.claimer_name],
      order_by: [desc: sum(b.amount), asc: min(b.claimed_at)],
      limit: ^n,
      select: %{uid: b.claimed_by, name: b.claimer_name, gold: sum(b.amount), count: count(b.id)}
    )
    |> Repo.all()
    |> Enum.map(&%{&1 | gold: to_int(&1.gold)})
  end

  defp bot?(uid),
    do: Repo.exists?(from(u in User, where: u.id == ^uid and u.role == "bot"))

  defp to_int(%Decimal{} = d), do: Decimal.to_integer(d)
  defp to_int(n) when is_integer(n), do: n
  defp to_int(_), do: 0

  defp fmt(n),
    do:
      n
      |> Integer.to_string()
      |> String.reverse()
      |> String.replace(~r/(\d{3})(?=\d)/, "\\1.")
      |> String.reverse()
end
