defmodule HacLong.Game.Bestiary do
  @moduledoc """
  Sổ tay quái vật: đếm số con đã hạ của từng loài (`bestiary: %{id_quái => số}`).
  Hàm thuần, như `Engine`.

  Hạ đủ mốc thì hiểu loài đó hơn: được thưởng vàng một lần và đánh loài đó mạnh hơn
  vĩnh viễn (`mastery/2`).
  """

  alias HacLong.Game.Data

  # {số con, sát thương cộng thêm lên loài đó, thưởng vàng = số lần vàng rơi của loài}
  # mốc `{số_con, sát_thương_cộng_thêm, số_lần_vàng}`, ở `RULES.bestiary.marks`
  @marks Enum.map(Data.rules().bestiary.marks, &{&1.kills, &1.bonus, &1.gold})

  def marks, do: @marks

  @doc """
  Mọi loài có trong sổ: quái thường và trùm của các vùng, quái bản đồ thường khác (`SIDE_MONSTERS`); bỏ quái bản đồ sâu
  vùng chuyển sinh cũ (`depth`, không còn xuất hiện, DECISIONS "Bỏ bản đồ chuyển sinh").
  """
  def species do
    (Enum.flat_map(Data.zones(), fn z -> z.monsters ++ [z.boss] end) ++ Data.side_monsters())
    |> Enum.reject(&(&1[:depth] != nil))
    |> Enum.map(& &1.id)
    |> Enum.uniq()
  end

  def count(p, id), do: Map.get(Map.get(p, :bestiary) || %{}, id, 0)

  @doc "Sát thương cộng thêm lên loài `id` (0, 0.05 hoặc 0.10)."
  def mastery(p, id) do
    n = count(p, id)

    @marks
    |> Enum.filter(fn {k, _, _} -> n >= k end)
    |> Enum.map(fn {_, b, _} -> b end)
    |> Enum.max(fn -> 0 end)
  end

  @doc """
  Vừa hạ con `m`: cộng vào sổ. Nếu vừa chạm mốc thì trả thêm `{mốc, thưởng_vàng}`.
  """
  def record(p, m) do
    n = count(p, m.id) + 1
    p = Map.put(p, :bestiary, Map.put(Map.get(p, :bestiary) || %{}, m.id, n))

    case Enum.find(@marks, fn {k, _, _} -> k == n end) do
      nil -> {p, nil}
      {k, bonus, times} -> {p, %{kills: k, bonus: bonus, gold: base_gold(m) * times}}
    end
  end

  # vàng rơi trung bình của loài ở cấp gốc (không tính may rủi)
  defp base_gold(m), do: round(HacLong.Game.Engine.base_gold(m.level))
end
