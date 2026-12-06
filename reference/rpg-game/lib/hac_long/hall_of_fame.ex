defmodule HacLong.HallOfFame do
  @moduledoc """
  Đài Vinh Danh (DECISIONS "Đài Vinh Danh"): 5 bệ tượng ở Làng (NPC `role: "statue"`, id `hof_<bệ>`), mỗi bệ là tượng một
  người thật, vẽ bằng ngoại hình nhân vật (`Engine.look/1`) lúc dựng.

  - Bệ (`RULES.hall_of_fame.slots`): `top` hạng 1 bảng cấp, `champion` Thiên Hạ Đệ Nhất (Tranh Bá), `crown` bang chủ bang
    giữ Vương Miện Công Thành, `tower` tầng Tháp cao nhất, `hunter` nhận nhiều vàng truy nã nhất `hunter_days` ngày qua.
  - Dựng lại mỗi tuần lúc `day` `hour:minute` giờ Việt Nam (sau Tranh Bá). Tiến trình xem mỗi phút: tuần đến hạn
    (`due_week/1`) mới hơn tuần đã dựng thì dựng (server tắt đúng giờ thì dựng khi bật lại). Bảng `hall_of_fame` giữ mọi
    tuần; tượng đang đứng là tuần mới nhất.
  - Bot không có tượng; bệ không có ai thì trống ("Chờ anh hùng").
  - Tượng đang đứng giữ ở `:persistent_term` (đọc nhanh khi vào game); dựng xong báo kênh chung và đẩy PubSub `"hof"`.

  Tắt tự dựng khi chạy test (`config :hac_long, :hall_of_fame, auto: false`); test / quản trị gọi `rebuild/1`.
  """
  use GenServer
  require Logger
  import Ecto.Query

  alias HacLong.{Bounty, CastleSiege, Flags, Guilds, Leaderboard, Poles, Repo}
  alias HacLong.Accounts.User
  alias HacLong.Game.{Characters, Data, Engine}

  @key {__MODULE__, :statues}
  @vn_offset_s 7 * 3600

  def rules, do: Data.rules().hall_of_fame
  def slot_ids, do: Enum.map(rules().slots, & &1.id)

  def start_link(_), do: GenServer.start_link(__MODULE__, nil, name: __MODULE__)

  @impl true
  def init(nil) do
    # chờ server khởi động xong (các tiến trình khác nạp trạng thái, vd Thiên Hạ Đệ Nhất của Tứ Cực) rồi mới dựng
    if auto?(), do: Process.send_after(self(), :tick, 60_000)
    {:ok, nil}
  end

  @impl true
  def handle_info(:tick, st) do
    try do
      due = due_week(DateTime.utc_now())
      w = latest_week()

      if w == nil or Date.compare(w, due) == :lt, do: rebuild(due), else: fill_empty(w)
    rescue
      e -> Logger.error("Đài Vinh Danh: " <> Exception.message(e))
    end

    Process.send_after(self(), :tick, 60_000)
    {:noreply, st}
  end

  defp auto?, do: Application.get_env(:hac_long, :hall_of_fame, [])[:auto] != false

  @doc """
  Ngày (giờ Việt Nam) của lần dựng tượng gần nhất đã tới hạn tính tới `now` (UTC): ngày thứ `day` trong tuần gần nhất mà
  `hour:minute` đã qua. Hàm thuần.
  """
  def due_week(%DateTime{} = now, r \\ rules()) do
    vn = DateTime.add(now, @vn_offset_s, :second)
    today = DateTime.to_date(vn)
    back = rem(Date.day_of_week(today) - r.day + 7, 7)
    d = Date.add(today, -back)
    passed = Time.compare(DateTime.to_time(vn), Time.new!(r.hour, r.minute, 0)) != :lt
    if back == 0 and not passed, do: Date.add(d, -7), else: d
  end

  defp latest_week, do: Repo.one(from(h in "hall_of_fame", select: max(h.week)))

  @doc """
  Tượng đang đứng: danh sách theo thứ tự bệ `%{uid, slot, title, name, cls, look, flag, detail, week}` (`name` nil: bệ
  trống).
  """
  def statues do
    case :persistent_term.get(@key, nil) do
      nil ->
        s = load()
        :persistent_term.put(@key, s)
        s

      s ->
        s
    end
    |> with_flags()
  end

  defp with_flags(list) do
    flags = Flags.lookup(for s <- list, s.name, do: s.name)
    Enum.map(list, &Map.put(&1, :flag, &1.name && flags[&1.name]))
  end

  defp load do
    rows =
      case latest_week() do
        nil ->
          []

        w ->
          from(h in "hall_of_fame",
            where: h.week == ^w,
            select: %{
              uid: h.user_id,
              slot: h.slot,
              name: h.name,
              cls: h.cls,
              look: h.look,
              detail: h.detail,
              week: h.week
            }
          )
          |> Repo.all()
      end

    by = Map.new(rows, &{&1.slot, &1})

    for sl <- rules().slots do
      case by[sl.id] do
        nil ->
          %{
            uid: nil,
            slot: sl.id,
            title: sl.title,
            name: nil,
            cls: nil,
            look: nil,
            detail: %{},
            week: nil
          }

        r ->
          Map.put(r, :title, sl.title)
      end
    end
  end

  @doc """
  Dựng tượng tuần `week` (mặc định tuần đến hạn): chọn người cho từng bệ, ghi bảng (thay tuần đó nếu đã có), làm mới bộ
  nhớ, báo kênh chung. Trả danh sách tượng.
  """
  def rebuild(week \\ due_week(DateTime.utc_now())) do
    now = DateTime.utc_now() |> DateTime.truncate(:second)

    rows =
      for sl <- rules().slots, c = pick(sl.id), c != nil do
        %{
          week: week,
          slot: sl.id,
          user_id: c.uid,
          name: c.name,
          cls: c.cls,
          look: c.look,
          detail: c.detail,
          inserted_at: now
        }
      end

    Repo.transaction(fn ->
      Repo.delete_all(from(h in "hall_of_fame", where: h.week == ^week))
      if rows != [], do: Repo.insert_all("hall_of_fame", rows)
    end)

    :persistent_term.erase(@key)
    list = statues()
    Phoenix.PubSub.broadcast(HacLong.PubSub, "hof", {:hof, list})

    if rows != [] and auto?() do
      names = Enum.map_join(rows, ", ", & &1.name)
      HacLong.Chat.system("🗿 Đài Vinh Danh ở Làng dựng tượng mới: #{names}.")
    end

    list
  end

  @doc """
  Bệ còn trống của tuần `week` mà giờ đã có người đủ điều kiện (vd Thiên Hạ Đệ Nhất mới có trong tuần, bang mới giữ
  Vương Miện) thì dựng bổ sung; tượng đã đứng giữ nguyên tới lần dựng tuần sau. Trả số tượng dựng thêm.
  """
  def fill_empty(week) do
    have =
      from(h in "hall_of_fame", where: h.week == ^week, select: h.slot)
      |> Repo.all()
      |> MapSet.new()

    now = DateTime.utc_now() |> DateTime.truncate(:second)

    rows =
      for sl <- rules().slots, not MapSet.member?(have, sl.id), c = pick(sl.id), c != nil do
        %{
          week: week,
          slot: sl.id,
          user_id: c.uid,
          name: c.name,
          cls: c.cls,
          look: c.look,
          detail: c.detail,
          inserted_at: now
        }
      end

    if rows != [] do
      Repo.insert_all("hall_of_fame", rows,
        on_conflict: :nothing,
        conflict_target: [:week, :slot]
      )

      :persistent_term.erase(@key)
      Phoenix.PubSub.broadcast(HacLong.PubSub, "hof", {:hof, statues()})

      if auto?() do
        names = Enum.map_join(rows, ", ", & &1.name)
        HacLong.Chat.system("🗿 Đài Vinh Danh ở Làng dựng thêm tượng: #{names}.")
      end
    end

    length(rows)
  end

  # ---------- chọn người cho từng bệ (chỉ người thật) ----------

  @doc false
  def pick("top") do
    case Leaderboard.top(:level, 1) do
      [r | _] ->
        hero(r.user_id, r.name, %{rebirths: r.rebirths, level: r.level})

      _ ->
        nil
    end
  end

  def pick("tower") do
    case Leaderboard.top(:tower, 1) do
      [r | _] -> hero(r.user_id, r.name, %{floor: r.tower_best})
      _ -> nil
    end
  end

  def pick("champion") do
    case Poles.champion() do
      %{uid: uid, name: name} = c when is_integer(uid) ->
        if c[:bot] || bot?(uid), do: nil, else: hero(uid, name, %{})

      _ ->
        nil
    end
  end

  def pick("crown") do
    st = CastleSiege.status()

    with %{id: gid} = g <- st.holder || st.owner,
         uid when is_integer(uid) <- Guilds.leader_id(gid),
         false <- bot?(uid),
         %{name: name} <- Characters.load(uid) do
      hero(uid, name, %{guild: g[:name], tag: g[:tag]})
    else
      _ -> nil
    end
  end

  def pick("hunter") do
    case Bounty.top_hunters(rules().hunter_days, 1) do
      [%{uid: uid, name: name, gold: gold, count: n} | _] ->
        if bot?(uid), do: nil, else: hero(uid, name, %{gold: gold, count: n})

      _ ->
        nil
    end
  end

  def pick(_), do: nil

  # ngoại hình lấy từ nhân vật đang dùng của tài khoản nếu đúng tên (đổi nhân vật khác thì tượng không có hình riêng)
  defp hero(uid, name, detail) do
    p = Characters.load(uid)
    p = if p && p.name == name, do: p

    %{
      uid: uid,
      name: name,
      cls: p && p.cls,
      look: p && stringify(Engine.look(p)),
      detail: detail
    }
  end

  defp bot?(uid),
    do: Repo.exists?(from(u in User, where: u.id == ^uid and u.role == "bot"))

  # ngoại hình đi qua cột JSON: khóa chuỗi như khi đọc lại
  defp stringify(look), do: look |> Jason.encode!() |> Jason.decode!()
end
