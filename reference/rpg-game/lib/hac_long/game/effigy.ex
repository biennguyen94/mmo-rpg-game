defmodule HacLong.Game.Effigy do
  @moduledoc """
  Mượn sức hình nhân (DECISIONS "Tứ Cực: chủ cực mượn sức hình nhân"): lúc Tiên nhân xâm chiếm, chủ cực đứng ở bản đồ cực
  bất kỳ chọn ở Sứ Giả để tạm dùng toàn bộ chỉ số chiến đấu của hình nhân cực mình (bản dựng lúc gia cố / cập nhật). Hàm
  thuần.

  - `borrow/3`: thay phần chiến đấu (`@fields`: cấp, chuyển sinh, điểm chỉ số, đồ đang mặc, kỹ năng, thú, món ăn…) bằng
    của hình nhân; đồ đang mặc của hình nhân thay cho đồ đang mặc của mình trong `gear`; bản gốc cất ở `effigy_swap`.
  - `real/1`: trả lại như cũ; đồ mới nhặt được trong lúc mượn giữ lại; kinh nghiệm kiếm được lúc mượn (cộng dồn ở
    `effigy_swap.xp`, xem `HacLong.Game.Engine.gain_xp/2`) cộng vào nhân vật thật; máu / MP giữ tỉ lệ.
  - Lưu database luôn lưu bản thật (`HacLong.Game.Characters.save!/4` gọi `real/1`), nên server khởi động lại giữa chừng
    không làm hỏng nhân vật.
  """
  alias HacLong.Game.Engine

  @fields ~w(level rebirths stats equip skill_set skill_mastery pet pets pet_xp blessing food drink upgrades long_khi)a

  @doc "Đang mượn sức hình nhân không."
  def on?(p), do: is_map(p) and is_map(p[:effigy_swap])

  @doc "Cực của hình nhân đang mượn (\"dong\"…), nil nếu không mượn."
  def dir(p), do: on?(p) && p.effigy_swap.dir

  @doc """
  Mượn sức hình nhân `snap` (bản nhân vật lúc dựng hình nhân) của cực `dir`. Đang mượn rồi thì trả lại trước rồi mượn mới.
  """
  def borrow(p, snap, dir) do
    p = real(p)
    ratio = ratio(p)
    own_eq = equipped_uids(p)
    snap_eq = equipped_uids(snap)
    snap_gear = Enum.filter(snap[:gear] || [], &(&1.uid in snap_eq))

    # đồ của mình đang mặc cất đi; cùng một món (uid) có trong hình nhân thì lấy bản của hình nhân
    keep = Enum.reject(p.gear || [], &(&1.uid in own_eq or &1.uid in snap_eq))

    swapped =
      p
      |> Map.merge(Map.take(snap, @fields))
      |> Map.put(:gear, keep ++ snap_gear)

    swapped
    |> Map.put(:effigy_swap, %{
      dir: dir,
      orig: Map.take(p, [:gear | @fields]),
      snap_uids: snap_eq,
      xp: 0
    })
    |> fill(ratio)
  end

  @doc "Trả sức hình nhân, về nhân vật thật (không mượn thì giữ nguyên)."
  def real(%{effigy_swap: %{orig: orig} = sw} = p) do
    ratio = ratio(p)
    known = MapSet.new(Enum.map(orig.gear || [], & &1.uid) ++ sw.snap_uids)
    # đồ mới (nhặt được, quà) trong lúc mượn: giữ lại
    fresh = Enum.reject(p.gear || [], &MapSet.member?(known, &1.uid))

    p =
      p
      |> Map.delete(:effigy_swap)
      |> Map.merge(Map.take(orig, @fields))
      |> Map.put(:gear, (orig.gear || []) ++ fresh)

    {_levels, p} = if (sw.xp || 0) > 0, do: Engine.gain_xp(p, sw.xp), else: {0, p}
    fill(p, ratio)
  end

  def real(p), do: p

  defp equipped_uids(p),
    do: for({_slot, id} <- p[:equip] || %{}, is_binary(id), do: id)

  defp ratio(p) do
    d = Engine.derived(p)
    {min(1.0, p.hp / max(d.maxHp, 1)), min(1.0, (p[:mp] || 0) / max(d.maxMp, 1))}
  end

  defp fill(p, {hr, mr}) do
    d = Engine.derived(p)
    %{p | hp: max(1, round(d.maxHp * hr)), mp: round(d.maxMp * mr)}
  end
end
