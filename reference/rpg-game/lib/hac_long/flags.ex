defmodule HacLong.Flags do
  @moduledoc """
  Quốc kỳ cạnh tên (DECISIONS "Quốc kỳ cạnh tên"): mỗi tài khoản (dòng `users` đăng nhập) có một mã nước ISO 3166-1
  alpha-2 chữ thường (`users.country`), mọi nhân vật của tài khoản dùng chung. Hình cờ ở `priv/static/assets/flags/<mã>.svg`
  (thư viện flag-icons, MIT; xem CREDITS.md) — danh sách mã hợp lệ lấy từ chính các tệp đó.

  Client nhận cả bảng tên nhân vật → mã cờ khi vào game (`all/0`) và bản thay đổi qua `topic/0` khi ai đó đổi cờ; tên chưa
  biết thì hỏi `lookup/1`. Bảng đệm trong `:persistent_term`, dựng lại sau `@ttl_ms` hoặc khi có người đổi cờ.

  Đổi cờ (`set/2`): cách lần đổi trước ít nhất `RULES.flags.change_days` ngày; lần chọn đầu tiên (đang chưa có cờ) không
  tính (bỏ cờ rồi chọn lại vẫn tính). Quản trị đổi cho bất kỳ tài khoản nào (`admin_set/2`), không giới hạn. Bot chưa đặt cờ: cờ cố định theo id
  (`bot_flag/1`).
  """
  import Ecto.Query

  alias HacLong.Repo
  alias HacLong.Accounts.User

  @flags_dir Path.expand("../../priv/static/assets/flags", __DIR__)
  @codes @flags_dir
         |> File.ls!()
         |> Enum.filter(&String.ends_with?(&1, ".svg"))
         |> Enum.map(&Path.basename(&1, ".svg"))
         |> Enum.filter(&(String.length(&1) == 2))
         |> Enum.sort()
  for f <- @codes, do: @external_resource(Path.join(@flags_dir, f <> ".svg"))

  @key {__MODULE__, :all}
  @topic "flags"
  @ttl_ms 120_000

  def topic, do: @topic
  def codes, do: @codes
  defp rules, do: HacLong.Game.Data.rules().flags

  @doc "Mã hợp lệ (chữ thường, có hình cờ)."
  def valid?(code) when is_binary(code), do: code in @codes
  def valid?(_), do: false

  @doc "Chuẩn hóa mã client gửi: chữ thường, \"\" / nil = bỏ cờ. `{:ok, mã | nil}` hoặc `:error`."
  def normalize(nil), do: {:ok, nil}
  def normalize(""), do: {:ok, nil}

  def normalize(code) when is_binary(code) do
    c = code |> String.trim() |> String.downcase()
    if valid?(c), do: {:ok, c}, else: :error
  end

  def normalize(_), do: :error

  @doc "Cờ của bot chưa đặt cờ: cố định theo id tài khoản."
  def bot_flag(acct_id) when is_integer(acct_id) do
    r = rules()
    h = :erlang.phash2({:bot_flag, acct_id}, 10_000)

    if h < r.bot_other_pct * 10_000 and r.bot_others != [],
      do: Enum.at(r.bot_others, rem(h, length(r.bot_others))),
      else: r.bot_default
  end

  @doc "Bảng tên nhân vật → mã cờ (chỉ những người có cờ)."
  def all do
    now = System.monotonic_time(:millisecond)

    case :persistent_term.get(@key, nil) do
      {at, map} when now - at < @ttl_ms -> map
      _ -> refresh()
    end
  end

  @doc "Dựng lại bảng đệm từ DB."
  def refresh do
    map =
      Repo.all(
        from c in HacLong.Game.Character,
          join: u in User,
          on: u.id == c.user_id,
          left_join: a in User,
          on: a.id == u.account_id,
          select:
            {c.name, coalesce(a.country, u.country), coalesce(a.role, u.role),
             coalesce(u.account_id, u.id)}
      )
      |> Enum.reduce(%{}, fn {name, country, role, acct}, acc ->
        case country || (role == "bot" && bot_flag(acct)) do
          c when is_binary(c) -> Map.put(acc, name, c)
          _ -> acc
        end
      end)

    :persistent_term.put(@key, {System.monotonic_time(:millisecond), map})
    map
  end

  @doc "Cờ của một số tên (tên không có cờ trả nil). Tối đa 200 tên mỗi lần."
  def lookup(names) when is_list(names) do
    m = all()
    names |> Enum.filter(&is_binary/1) |> Enum.take(200) |> Map.new(&{&1, Map.get(m, &1)})
  end

  def lookup(_), do: %{}

  @doc "Cờ và lúc được đổi tiếp của tài khoản chứa `uid`: `%{code, next_at}` (next_at nil = đổi ngay được)."
  def mine(uid) when is_integer(uid) do
    acct = HacLong.Accounts.account_id(uid)

    case acct &&
           Repo.one(
             from u in User, where: u.id == ^acct, select: {u.country, u.country_at, u.role}
           ) do
      {country, at, role} ->
        %{
          code: country || (role == "bot" && bot_flag(acct)) || nil,
          next_at: next_at(country, at)
        }

      _ ->
        %{code: nil, next_at: nil}
    end
  end

  # lần chọn đầu chưa ghi `country_at` → đổi ngay được; đã từng đổi (kể cả đổi sang "không cờ") thì tính từ lúc đó
  defp next_at(_, nil), do: nil

  defp next_at(_, at) do
    t = DateTime.add(at, rules().change_days * 86_400, :second)
    if DateTime.compare(t, DateTime.utc_now()) == :gt, do: t, else: nil
  end

  @doc """
  Người chơi đổi cờ cho tài khoản chứa `uid`. Lần chọn đầu (chưa có cờ) không tính lượt; sau đó phải cách lần đổi trước
  `change_days` ngày. `{:ok, %{code, next_at}}` hoặc `{:error, msg}`.
  """
  def set(uid, code) when is_integer(uid) do
    acct = HacLong.Accounts.account_id(uid)
    u = acct && Repo.get(User, acct)

    with %User{} <- u || {:error, "Không có tài khoản."},
         {:ok, c} <- normalize(code) |> err("Không có nước này."),
         :ok <- if(c == u.country, do: {:error, "Đang dùng cờ này rồi."}, else: :ok),
         :ok <- wait_ok(u) do
      at =
        if u.country == nil and u.country_at == nil,
          do: nil,
          else: DateTime.utc_now() |> DateTime.truncate(:second)

      save(u, c, at)
      {:ok, mine(uid)}
    end
  end

  def set(_, _), do: {:error, "Không có tài khoản."}

  defp err(:error, msg), do: {:error, msg}
  defp err(ok, _), do: ok

  defp wait_ok(%User{country: country, country_at: at}) do
    case next_at(country, at) do
      nil ->
        :ok

      t ->
        d = max(1, div(DateTime.diff(t, DateTime.utc_now()) + 3599, 3600))

        {:error,
         "Mỗi #{rules().change_days} ngày chỉ đổi cờ được 1 lần. Đổi lại sau #{if d >= 24, do: "#{div(d + 23, 24)} ngày", else: "#{d} giờ"}."}
    end
  end

  @doc "Quản trị đặt cờ cho tài khoản chứa `uid` (không giới hạn, không tính lượt đổi của người chơi)."
  def admin_set(uid, code) when is_integer(uid) do
    acct = HacLong.Accounts.account_id(uid)
    u = acct && Repo.get(User, acct)

    with %User{} <- u || {:error, "Không có tài khoản này."},
         {:ok, c} <- normalize(code) |> err("Không có nước này.") do
      save(u, c, u.country_at)
      {:ok, %{account: u.username, code: c}}
    end
  end

  def admin_set(_, _), do: {:error, "Không có tài khoản này."}

  defp save(%User{id: acct} = u, code, at) do
    from(x in User, where: x.id == ^acct) |> Repo.update_all(set: [country: code, country_at: at])
    shown = code || (u.role == "bot" && bot_flag(acct)) || nil
    changed = names(acct) |> Map.new(&{&1, shown})
    {at0, map} = :persistent_term.get(@key, {System.monotonic_time(:millisecond), all()})

    map =
      Enum.reduce(changed, map, fn
        {n, nil}, m -> Map.delete(m, n)
        {n, c}, m -> Map.put(m, n, c)
      end)

    :persistent_term.put(@key, {at0, map})
    Phoenix.PubSub.broadcast(HacLong.PubSub, @topic, {:flags, changed})
  end

  # tên mọi nhân vật của tài khoản
  defp names(acct) do
    Repo.all(
      from c in HacLong.Game.Character,
        join: u in User,
        on: u.id == c.user_id,
        where: u.id == ^acct or u.account_id == ^acct,
        select: c.name
    )
  end
end
