defmodule HacLong.EventSwitch do
  @moduledoc """
  D3 (DECISIONS "Quản trị D1–D4"): quản trị tắt / bật từng sự kiện theo lịch ngay trong 📅 Lịch sự kiện.

  Tắt thì lần mở **theo lịch** bị bỏ qua (lịch vẫn tính, lần sau vẫn hẹn); quản trị mở tay vẫn được. Sự kiện tắt được:
  `ids/0` (Quảng Trường Quỷ, Lâu Đài Máu, Hỗn Chiến Thành, Công Thành Chiến, Golden Invasion, Trùm thế giới).

  Như trạng thái bảo trì: không thêm bảng, trạng thái là dòng `admin_log` op `event_switch_state` mới nhất
  (`params.off` = danh sách id đang tắt, quản trị bấm thì ghi thêm dòng này), đệm trong `:persistent_term`.
  """
  @key {__MODULE__, :off}
  @ids ~w(ds bc cc cs invasion world_boss)

  @doc "Các sự kiện bật / tắt được."
  def ids, do: @ids

  @doc "Sự kiện `id` đang bị quản trị tắt?"
  def off?(id), do: id in off()

  @doc "Danh sách id đang tắt."
  def off do
    case :persistent_term.get(@key, :unset) do
      :unset ->
        v = load()
        :persistent_term.put(@key, v)
        v

      v ->
        v
    end
  end

  @doc "Bật (`on = true`) / tắt sự kiện `id`. Trả danh sách đang tắt mới (người gọi ghi `admin_log` `event_switch_state`)."
  def set(id, on) when id in @ids and is_boolean(on) do
    l = off() |> List.delete(id) |> then(&if(on, do: &1, else: [id | &1])) |> Enum.sort()
    :persistent_term.put(@key, l)
    {:ok, l}
  end

  def set(_, _), do: {:error, "Sự kiện này không bật / tắt được."}

  @doc "Đặt lại cả danh sách (test)."
  def put(l) when is_list(l), do: :persistent_term.put(@key, Enum.filter(l, &(&1 in @ids)))

  defp load do
    case HacLong.Admin.recent_op("event_switch_state", 1) do
      [%{params: %{"off" => l}}] when is_list(l) -> Enum.filter(l, &(&1 in @ids))
      _ -> []
    end
  rescue
    _ -> []
  end
end
