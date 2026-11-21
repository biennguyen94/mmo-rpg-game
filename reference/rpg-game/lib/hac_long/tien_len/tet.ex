defmodule HacLong.TienLen.Tet do
  @moduledoc """
  Chế độ Tết cho sòng bài (DECISIONS "Sòng bài: chế độ Tết"). Quản trị chọn `auto` / `on` / `off` (lệnh `tet_mode`, dòng
  `admin_log` cuối là trạng thái lưu lại); `auto` bật trong khoảng `RULES.tet.auto_from`–`auto_to` theo ngày Việt Nam.
  Lúc Tết: giao diện Tết ở client, câu chat / biểu cảm / đồ ném Tết, lì xì thật (`HacLong.TienLen.Lixi`).
  """
  @modes ~w(auto on off)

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

  @doc "Dữ liệu cho client (sảnh / bàn): đang Tết không, chữ, mức lì xì."
  def client do
    c = cfg()

    %{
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
