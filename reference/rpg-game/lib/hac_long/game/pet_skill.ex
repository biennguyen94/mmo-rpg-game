defmodule HacLong.Game.PetSkill do
  @moduledoc """
  Kỹ năng thú (DECISIONS "Kỹ năng thú: Hắc Long Hỏa Chưởng", `RULES.pet_skill`): đang dắt thú `pet` (Hắc Long Chân Thân)
  thì mọi lớp có thêm kỹ năng `skill` (như kỹ năng tháp: `floor`, mọi tác dụng trong dữ liệu). `Engine.available_skills/1`
  thêm vào, nên bỏ dắt là mất khỏi danh sách, bộ kỹ năng, combo ⚡, tự đánh.

  Hệ số sát thương (`mult`) quản trị chỉnh (`mult_min..mult_max`), lưu ở dòng `admin_log` op `pet_skill_set` mới nhất.
  """
  alias HacLong.Game.Data

  @r Data.rules().pet_skill
  @key {__MODULE__, :mult}

  def rules, do: @r
  def pet, do: @r.pet
  def id, do: @r.skill.id

  @doc "Hệ số sát thương đang dùng."
  def mult do
    case :persistent_term.get(@key, nil) do
      nil ->
        m = loaded()
        :persistent_term.put(@key, m)
        m

      m ->
        m
    end
  end

  @doc "Quản trị: đặt hệ số (số trong `mult_min..mult_max`)."
  def set_mult(m) when is_number(m) do
    if m >= @r.mult_min and m <= @r.mult_max do
      :persistent_term.put(@key, m * 1.0)
      {:ok, m * 1.0}
    else
      {:error, "Hệ số phải từ #{@r.mult_min} tới #{@r.mult_max}."}
    end
  end

  def set_mult(_), do: {:error, "Hệ số phải là số."}

  defp loaded do
    case HacLong.Admin.recent_op("pet_skill_set", 1) do
      [%{params: %{"mult" => m}}] when is_number(m) and m >= @r.mult_min and m <= @r.mult_max ->
        m * 1.0

      _ ->
        @r.skill.mult * 1.0
    end
  rescue
    _ -> @r.skill.mult * 1.0
  end

  @doc "Định nghĩa kỹ năng (hệ số hiện tại)."
  def skill, do: %{@r.skill | mult: mult()}

  @doc "Kỹ năng thú của nhân vật `p` (đang dắt đúng thú) dạng danh sách, không thì []."
  def for(p), do: if(Map.get(p, :pet) == @r.pet, do: [skill()], else: [])
end
