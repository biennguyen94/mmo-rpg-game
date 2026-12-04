defmodule HacLong.TienLen.Tet do
  @moduledoc """
  Chế độ Tết cho sòng bài (DECISIONS "Sòng bài: chế độ Tết"). Quản trị chọn `auto` / `on` / `off` (lệnh `tet_mode`, dòng
  `admin_log` cuối là trạng thái lưu lại); `auto` bật trong khoảng `RULES.tet.auto_from`–`auto_to` theo ngày Việt Nam.
  Lúc Tết: giao diện Tết ở client, câu chat / biểu cảm / đồ ném Tết, lì xì thật (`HacLong.TienLen.Lixi`).
  """
  @modes ~w(auto on off)
  # mục Tết (DECISIONS "Tết: không khí, hiệu ứng, giao diện"): map_fx bản đồ; player_fx nhân vật; screens màn hình, chat;
  # cards thiệp chúc Tết; music nhạc, tiếng pháo
  @features ~w(village countdown bots map_fx player_fx screens cards music)

  defp cfg, do: HacLong.Game.Data.rules().tet

  @doc "Ngày hôm nay theo giờ Việt Nam (UTC+7)."
  def today, do: DateTime.utc_now() |> DateTime.add(7 * 3600) |> DateTime.to_date()

  @doc "Chế độ quản trị đặt: `\"auto\"` (mặc định), `\"on\"`, `\"off\"`."
  def mode do
    case :persistent_term.get({__MODULE__, :mode}, nil) do
      nil ->
        m = loaded_mode()
        :persistent_term.put({__MODULE__, :mode}, m)
        m

      m ->
        m
    end
  end

  defp loaded_mode do
    case HacLong.Admin.recent_op("tet_mode", 1) do
      [%{params: %{"mode" => m}}] when m in @modes -> m
      _ -> "auto"
    end
  rescue
    _ -> "auto"
  end

  @doc "Quản trị đặt chế độ."
  def set_mode(m) when m in @modes do
    :persistent_term.put({__MODULE__, :mode}, m)
    {:ok, m}
  end

  def set_mode(_), do: {:error, "Chế độ không hợp lệ."}

  @doc "Đang Tết không (`date` mặc định hôm nay giờ Việt Nam)."
  def on?(date \\ nil) do
    case mode() do
      "on" -> true
      "off" -> false
      _ -> in_range?(date || today())
    end
  end

  @doc """
  Khoảng ngày tự động và giờ giao thừa: quản trị đặt (lệnh `tet_mode` có `from`, `to`, `new_year` = ngày mùng 1), không thì
  `RULES.tet`. `%{from, to, giao_thua}` (giao thừa là 0h mùng 1 giờ Việt Nam, ghi theo UTC).
  """
  def range do
    case :persistent_term.get({__MODULE__, :range}, nil) do
      nil ->
        r = loaded_range()
        :persistent_term.put({__MODULE__, :range}, r)
        r

      r ->
        r
    end
  end

  defp default_range, do: %{from: cfg().auto_from, to: cfg().auto_to, giao_thua: cfg().giao_thua}

  defp loaded_range do
    case HacLong.Admin.recent_op("tet_mode", 1) do
      [%{params: %{} = p}] -> merge_range(default_range(), p)
      _ -> default_range()
    end
  rescue
    _ -> default_range()
  end

  # ngày hợp lệ YYYY-MM-DD mới nhận; `new_year` (mùng 1) → giao thừa 0h giờ Việt Nam = 17:00 UTC hôm trước
  defp merge_range(r, p) do
    date = fn k ->
      with s when is_binary(s) <- p[k],
           {:ok, d} <- Date.from_iso8601(s),
           do: Date.to_iso8601(d),
           else: (_ -> nil)
    end

    r = if d = date.("from"), do: %{r | from: d}, else: r
    r = if d = date.("to"), do: %{r | to: d}, else: r

    case date.("new_year") do
      nil ->
        r

      d ->
        %{
          r
          | giao_thua:
              (d |> Date.from_iso8601!() |> Date.add(-1) |> Date.to_iso8601()) <> "T17:00:00Z"
        }
    end
  end

  @doc "Quản trị đặt khoảng ngày / ngày mùng 1 (cùng lệnh `tet_mode`)."
  def set_range(p) when is_map(p) do
    r = merge_range(range(), p)

    if Date.compare(Date.from_iso8601!(r.from), Date.from_iso8601!(r.to)) == :gt do
      {:error, "Từ ngày phải trước tới ngày."}
    else
      :persistent_term.put({__MODULE__, :range}, r)
      {:ok, r}
    end
  end

  defp in_range?(date) do
    with {:ok, from} <- Date.from_iso8601(range().from),
         {:ok, to} <- Date.from_iso8601(range().to) do
      Date.compare(date, from) != :lt and Date.compare(date, to) != :gt
    else
      _ -> false
    end
  end

  @doc "Công tắc từng mục (quản trị đặt, mặc định bật): `%{\"village\" => true, ...}`."
  def features do
    case :persistent_term.get({__MODULE__, :features}, nil) do
      nil ->
        f = loaded_features()
        :persistent_term.put({__MODULE__, :features}, f)
        f

      f ->
        f
    end
  end

  defp loaded_features do
    base = Map.new(@features, &{&1, true})

    case HacLong.Admin.recent_op("tet_features", 1) do
      [%{params: %{} = p}] ->
        Map.merge(base, Map.take(p, @features) |> Map.new(fn {k, v} -> {k, v == true} end))

      _ ->
        base
    end
  rescue
    _ -> Map.new(@features, &{&1, true})
  end

  @doc "Quản trị bật / tắt từng mục."
  def set_features(p) when is_map(p) do
    f =
      Map.merge(features(), p |> Map.take(@features) |> Map.new(fn {k, v} -> {k, v == true} end))

    :persistent_term.put({__MODULE__, :features}, f)
    {:ok, f}
  end

  @doc """
  Sòng bài (Tiến Lên, Xì Dách, Bầu Cua): quản trị chọn `on` / `off` (mặc định `off`, anh yêu cầu 2026-11-21). Đóng thì nút
  Sòng bài trong Menu ẩn và không vào sảnh / mở bàn mới được (bàn đang chơi vẫn chơi tiếp tới khi rời).
  """
  def casino_mode do
    case :persistent_term.get({__MODULE__, :casino}, nil) do
      nil ->
        m =
          try do
            case HacLong.Admin.recent_op("casino_mode", 1) do
              [%{params: %{"mode" => m}}] when m in ~w(on off) -> m
              _ -> "off"
            end
          rescue
            _ -> "off"
          end

        :persistent_term.put({__MODULE__, :casino}, m)
        m

      m ->
        m
    end
  end

  def set_casino_mode(m) when m in ~w(on off) do
    :persistent_term.put({__MODULE__, :casino}, m)
    {:ok, m}
  end

  def set_casino_mode(_), do: {:error, "Chế độ không hợp lệ."}

  def casino_open?, do: casino_mode() == "on"

  @doc "Bầu Cua: quản trị chọn `auto` (theo lịch Tết, mặc định) / `on` / `off`."
  def baucua_mode do
    case :persistent_term.get({__MODULE__, :baucua}, nil) do
      nil ->
        m =
          try do
            case HacLong.Admin.recent_op("baucua_mode", 1) do
              [%{params: %{"mode" => m}}] when m in @modes -> m
              _ -> "auto"
            end
          rescue
            _ -> "auto"
          end

        :persistent_term.put({__MODULE__, :baucua}, m)
        m

      m ->
        m
    end
  end

  def set_baucua_mode(m) when m in @modes do
    :persistent_term.put({__MODULE__, :baucua}, m)
    {:ok, m}
  end

  def set_baucua_mode(_), do: {:error, "Chế độ không hợp lệ."}

  @doc "Lô tô (DECISIONS \"Lô tô\"): quản trị chọn `auto` (theo lịch Tết, mặc định) / `on` / `off`, như Bầu Cua."
  def loto_mode do
    case :persistent_term.get({__MODULE__, :loto}, nil) do
      nil ->
        m =
          try do
            case HacLong.Admin.recent_op("loto_mode", 1) do
              [%{params: %{"mode" => m}}] when m in @modes -> m
              _ -> "auto"
            end
          rescue
            _ -> "auto"
          end

        :persistent_term.put({__MODULE__, :loto}, m)
        m

      m ->
        m
    end
  end

  def set_loto_mode(m) when m in @modes do
    :persistent_term.put({__MODULE__, :loto}, m)
    {:ok, m}
  end

  def set_loto_mode(_), do: {:error, "Chế độ không hợp lệ."}

  @doc "Lô tô đang mở không (quản trị mở, hoặc tự động và đang Tết)."
  def loto_open? do
    case loto_mode() do
      "on" -> true
      "off" -> false
      _ -> on?()
    end
  end

  @doc "Bầu Cua đang mở không (quản trị mở, hoặc tự động và đang Tết)."
  def baucua_open? do
    case baucua_mode() do
      "on" -> true
      "off" -> false
      _ -> on?()
    end
  end

  @doc "Mục `name` đang chạy không (đang Tết và quản trị bật mục đó)."
  def feature?(name), do: on?() and Map.get(features(), to_string(name), true)

  @doc "Phát cài đặt Tết mới cho mọi người đang online (Làng, giao thừa đổi ngay, không cần tải lại)."
  def broadcast,
    do: Phoenix.PubSub.broadcast(HacLong.PubSub, HacLong.Chat.topic(), {:tet, client()})

  @doc "Quản trị bắn pháo hoa thử (mọi người đang online thấy)."
  def fireworks_now(seconds \\ 12),
    do: Phoenix.PubSub.broadcast(HacLong.PubSub, HacLong.Chat.topic(), {:tet_fireworks, seconds})

  # múa lân ở Làng: một buổi dài 4 phút (bằng `LION_MIN` trong tetmap.js, chỉ là hình)
  @lion_ms 4 * 60_000

  @doc """
  Quản trị mở múa lân ngay (không chờ lịch mỗi 2 giờ): mọi người đang online ở Làng thấy một buổi 4 phút; người vào
  game giữa buổi nhận phần còn lại qua `client/0` (`lion_left`). Chỉ là hình, vẫn cần đang Tết và mục `map_fx` bật
  (hoặc máy đang xem trước Tết). Trả về số mili giây của buổi múa.
  """
  def lion_now do
    :persistent_term.put({__MODULE__, :lion_until}, System.system_time(:millisecond) + @lion_ms)
    Phoenix.PubSub.broadcast(HacLong.PubSub, HacLong.Chat.topic(), {:tet_lion, @lion_ms})
    @lion_ms
  end

  @doc "Số mili giây còn lại của buổi múa lân quản trị mở (0: không có)."
  def lion_left,
    do:
      max(
        0,
        :persistent_term.get({__MODULE__, :lion_until}, 0) - System.system_time(:millisecond)
      )

  @doc "Câu thoại Tết của máy chơi cho `trigger` (chỉ khi mục `bots` đang chạy)."
  def bot_lines(trigger, game \\ :tl) do
    key = %{tl: :bot_lines, xd: :bot_lines_xd, bc: :bot_lines_bc, lt: :bot_lines_lt}[game]
    # quản trị tắt bot chat: máy chơi không nói
    if feature?(:bots) and HacLong.Bots.chat_on?(),
      do: Map.get(Map.get(cfg(), key, %{}), trigger, []),
      else: []
  end

  @doc "Một câu Tết ngẫu nhiên cho máy chơi (`nil` nếu mục tắt / không có câu)."
  def bot_say(trigger, game) do
    case bot_lines(trigger, game) do
      [] -> nil
      lines -> Enum.random(lines)
    end
  end

  @doc "Dữ liệu cho client (sảnh / bàn): đang Tết không, chữ, mức lì xì."
  def client do
    c = cfg()

    %{
      casino: casino_open?(),
      baucua: baucua_open?(),
      baucua_mode: baucua_mode(),
      loto: loto_open?(),
      loto_mode: loto_mode(),
      features: features(),
      giao_thua: range().giao_thua,
      countdown_hours: c.countdown_hours,
      fireworks_seconds: c.fireworks_seconds,
      village_decor: c.village_decor,
      npc_greetings: c.npc_greetings,
      server_now: System.system_time(:millisecond),
      lion_left: lion_left(),
      on: on?(),
      mode: mode(),
      from: range().from,
      to: range().to,
      year: c.year_name,
      couplet: c.couplet,
      greetings: c.greetings,
      lixi: c.lixi.amounts,
      cards: Map.get(c, :cards, []),
      cards_daily_max: Map.get(c, :cards_daily_max, 10)
    }
  end

  @doc "Biểu cảm / câu chat / đồ ném thêm lúc Tết."
  def reactions, do: if(on?(), do: cfg().reactions, else: [])
  def phrases, do: if(on?(), do: cfg().phrases, else: [])
  def throws, do: if(on?(), do: cfg().throws, else: [])
end
