defmodule HacLong.Game.Chests do
  @moduledoc """
  Rương: chỗ tiêu vàng. Hàm thuần, như `Engine`.

  - Rương Báu bán ở Thợ Rèn (`buy/2`): mở ra một món đồ chỉ số ngẫu nhiên hợp cấp người chơi.
    Giá bằng mấy lần giá bán lại vũ khí tốt nhất ở cấp đó, nên mua rương về bán lại luôn lỗ;
    rương đắt hơn thì dễ ra đồ hiếm hơn.

  Rương Gia Truyền (quà mỗi ngày ở Nhà) đã bỏ cùng Nhà (DECISIONS "Bỏ Rương Gia Truyền, Đài Phúc Lành").
  """

  alias HacLong.Game.{Data, Engine, Gear, Rng}

  # số ở `RULES.chests` (`priv/game_data/rules.json`); tỉ lệ số dòng cộng thêm `[{số_dòng, tỉ_lệ}]` (B-15)
  @rules Data.rules().chests
  @tiers Enum.map(@rules.tiers, fn t -> %{t | weights: Enum.map(t.weights, &List.to_tuple/1)} end)

  def tiers, do: @tiers
  def tier(id), do: Enum.find(@tiers, &(&1.id == id))

  @doc "Giá rương theo cấp người chơi."
  def price(%{times: k}, level) do
    best =
      Data.items()
      |> Enum.filter(fn {_, it} ->
        it.slot == "weapon" and it.price > 0 and !it[:drop] and
          it.level <= max(level, @rules.min_level)
      end)
      |> Enum.map(fn {_, it} -> it.price end)
      |> Enum.max()

    round(best * @rules.price_ratio * k)
  end

  # đồ trong rương hợp cấp người chơi (ít nhất cấp 3 để có đồ gốc)
  defp roll(p, weights), do: Gear.roll(max(p.level, @rules.min_level), weights)

  def buy(p, id) do
    t = tier(id)
    cost = t && price(t, p.level)

    cond do
      t == nil ->
        {%{ok: false, msg: "Không có loại rương này."}, p}

      p.gold < cost ->
        {%{ok: false, msg: "Cần #{cost} vàng."}, p}

      length(Gear.bag(p)) >= Gear.max_bag(p) ->
        {%{ok: false, msg: "Túi trang bị đầy (#{Gear.max_bag(p)} món). Bán bớt đã."}, p}

      true ->
        g = roll(p, t.weights)
        {p, :kept} = Gear.add(%{p | gold: p.gold - cost}, g)

        # thêm một viên ngọc ép đồ (rương đắt hơn thì dễ ra hơn)
        {p, jewel} =
          if Rng.uniform() < Data.jewels().chest_chance[t.id] do
            id = Engine.pick_jewel()
            {Engine.add_item(p, id), ", kèm #{Data.item(id).name}"}
          else
            {p, ""}
          end

        {%{
           ok: true,
           msg: "Mở #{t.name}: #{Gear.label(g)}#{jewel}!",
           gear: g.uid
         }, p}
    end
  end
end
