defmodule HacLong.TienLen.Tet do
  @moduledoc """
  Chế độ Tết cho sòng bài (DECISIONS "Sòng bài: chế độ Tết"). Quản trị chọn `auto` / `on` / `off` (lệnh `tet_mode`, dòng
  `admin_log` cuối là trạng thái lưu lại); `auto` bật trong khoảng `RULES.tet.auto_from`–`auto_to` theo ngày Việt Nam.
  Lúc Tết: giao diện Tết ở client, câu chat / biểu cảm / đồ ném Tết, lì xì thật (`HacLong.TienLen.Lixi`).
  """
  @modes ~w(auto on off)
  @features ~w(village countdown bots)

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

  defp in_range?(date) do
    with {:ok, from} <- Date.from_iso8601(cfg().auto_from),
         {:ok, to} <- Date.from_iso8601(cfg().auto_to) do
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

  @doc "Mục `name` đang chạy không (đang Tết và quản trị bật mục đó)."
  def feature?(name), do: on?() and Map.get(features(), to_string(name), true)

  @doc "Phát cài đặt Tết mới cho mọi người đang online (Làng, giao thừa đổi ngay, không cần tải lại)."
  def broadcast,
    do: Phoenix.PubSub.broadcast(HacLong.PubSub, HacLong.Chat.topic(), {:tet, client()})

  @doc "Quản trị bắn pháo hoa thử (mọi người đang online thấy)."
  def fireworks_now(seconds \\ 12),
    do: Phoenix.PubSub.broadcast(HacLong.PubSub, HacLong.Chat.topic(), {:tet_fireworks, seconds})

  @doc "Câu thoại Tết của máy chơi cho `trigger` (chỉ khi mục `bots` đang chạy)."
  def bot_lines(trigger) do
    if feature?(:bots), do: Map.get(cfg().bot_lines, trigger, []), else: []
  end

  @doc "Dữ liệu cho client (sảnh / bàn): đang Tết không, chữ, mức lì xì."
  def client do
    c = cfg()

    %{
      features: features(),
      giao_thua: c.giao_thua,
      countdown_hours: c.countdown_hours,
      fireworks_seconds: c.fireworks_seconds,
      village_decor: c.village_decor,
      npc_greetings: c.npc_greetings,
      server_now: System.system_time(:millisecond),
      on: on?(),
      mode: mode(),
      from: c.auto_from,
      to: c.auto_to,
      year: c.year_name,
      couplet: c.couplet,
      greetings: c.greetings,
      lixi: c.lixi.amounts
    }
  end

  @doc "Biểu cảm / câu chat / đồ ném thêm lúc Tết."
  def reactions, do: if(on?(), do: cfg().reactions, else: [])
  def phrases, do: if(on?(), do: cfg().phrases, else: [])
  def throws, do: if(on?(), do: cfg().throws, else: [])
end
