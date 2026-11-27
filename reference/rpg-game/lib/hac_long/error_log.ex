defmodule HacLong.ErrorLog do
  @moduledoc """
  Giữ 30 lỗi gần nhất (mức `:error` trở lên) trong bộ nhớ cho Quản trị → 🩺 Sức khỏe server (DECISIONS "Quản trị: 13 tính
  năng"). Là một handler của `:logger` (`install/0` gọi lúc khởi động), không ghi đĩa; khởi động lại thì mất.
  """
  @table :hl_error_log
  @keep 30

  @doc "Tạo bảng và gắn handler (gọi một lần lúc khởi động ứng dụng)."
  def install do
    if :ets.whereis(@table) == :undefined,
      do: :ets.new(@table, [:named_table, :public, :ordered_set, read_concurrency: true])

    :logger.remove_handler(__MODULE__)
    :logger.add_handler(__MODULE__, __MODULE__, %{level: :error})
    :ok
  end

  # handler :logger
  def log(%{level: level, msg: msg, meta: meta}, _cfg) do
    text =
      case msg do
        {:string, s} -> IO.chardata_to_string(s)
        {:report, r} -> inspect(r, limit: 20)
        {f, a} when is_list(a) -> :io_lib.format(f, a) |> IO.chardata_to_string()
        other -> inspect(other, limit: 20)
      end

    key = System.unique_integer([:monotonic])
    at = div(Map.get(meta, :time, System.os_time(:microsecond)), 1000)
    :ets.insert(@table, {key, %{level: level, at: at, text: String.slice(text, 0, 400)}})
    trim()
  rescue
    _ -> :ok
  end

  defp trim do
    if :ets.info(@table, :size) > @keep, do: :ets.delete(@table, :ets.first(@table))
  end

  @doc "Lỗi gần nhất trước (`[%{level, at (ms), text}]`)."
  def recent do
    if :ets.whereis(@table) == :undefined,
      do: [],
      else: @table |> :ets.tab2list() |> Enum.map(&elem(&1, 1)) |> Enum.reverse()
  end
end
