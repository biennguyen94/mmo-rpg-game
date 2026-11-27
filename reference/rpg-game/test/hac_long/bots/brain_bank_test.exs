defmodule HacLong.Bots.BrainBankTest do
  # DECISIONS "Bot cất vàng vào Thủ Kho": mang nhiều thì về cất, cần (ép đồ, mua bình, thú) thì rút
  use ExUnit.Case, async: true

  alias HacLong.Bots.Brain
  alias HacLong.Game.{Data, Engine}
  alias HacLong.World.Maps

  @bank Data.rules().bots.bank

  defp player(attrs) do
    {:ok, p} = Engine.new_player("Bot", "dk")
    p = p |> Map.merge(%{level: 40}) |> Map.merge(attrs)
    d = Engine.derived(p)
    %{p | hp: d.maxHp} |> Map.put(:mp, d.maxMp)
  end

  defp at_wardrobe(p) do
    {x, y} = Enum.find(Maps.get("village").npcs, &(&1.role == "wardrobe")).at
    Map.put(p, :pos, %{map: "village", x: x, y: y + 1})
  end

  defp stock,
    do: %{
      "potion_l" => 99,
      "potion_m" => 99,
      "potion_s" => 99,
      "mana_l" => 99,
      "mana_m" => 99,
      "mana_s" => 99
    }

  test "mang quá deposit_mult × carry: cất phần dư, giữ carry; ít hơn thì thôi" do
    p = player(%{inv: stock()})
    keep = Brain.carry(p)
    assert keep == @bank.carry_per_level * p.level

    rich = %{p | gold: keep * @bank.deposit_mult + 1}
    assert {"wardrobe", %{"act" => "gold_store", "n" => n}} = Brain.bank_job(rich)
    assert n == rich.gold - keep
    assert Brain.bank_job(%{p | gold: keep * @bank.deposit_mult}) == nil
  end

  test "vàng trong tủ tính vào vàng dư; có việc ép đồ thì rút ra trước" do
    p = player(%{gold: 0, inv: Map.put(stock(), "jewel_bless", 3), storage: %{gold: 5_000_000}})
    assert Brain.spare_gold(p) > 0
    assert Brain.forge_job(p) != nil
    assert %{"act" => "gold_take", "n" => 5_000_000} = Brain.decide(at_wardrobe(p), nil)
  end

  test "hết bình, túi không đủ vàng mà tủ có: rút đúng số thiếu" do
    p = player(%{gold: 0, inv: %{}, storage: %{gold: 1_000_000}})
    assert Brain.restock(p) == []
    assert Brain.restock(%{p | gold: 1_000_000}) != []
    assert %{"act" => "gold_take", "n" => n} = Brain.decide(at_wardrobe(p), nil)
    assert n > 0 and n < 1_000_000
  end
end
