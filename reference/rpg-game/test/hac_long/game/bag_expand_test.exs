defmodule HacLong.Game.BagExpandTest do
  @moduledoc """
  Túi mở rộng (DECISIONS "Túi mở rộng"): mỗi bậc `RULES.loot.bag_expand` trả vàng thêm chỗ trang bị cho nhân vật; đồ rơi,
  rương… dùng sức chứa mới; lưu qua database; không mở được trong trận, thiếu vàng, đã mở hết.
  """
  use HacLongWeb.ChannelCase

  alias HacLong.Game.{Characters, Commands, Data, Engine, Gear}

  @steps Data.rules().loot.bag_expand
  @base Data.rules().loot.gear_bag

  defp fresh(gold) do
    {_, p} = Commands.run(nil, %{"act" => "create", "name" => "Tui", "cls" => "dk"})
    %{p | gold: gold}
  end

  # một món trang bị riêng (như đồ rơi) để thử `Gear.add/2`
  defp one_gear do
    [g] =
      fresh(0)
      |> Map.put(:gear, [])
      |> Map.put(:equip, %{})
      |> Engine.add_item("item_1_1", 1)
      |> Gear.list()

    g
  end

  test "nhân vật mới: chỉ túi chính, bậc kế tiếp là bậc đầu" do
    p = fresh(0)
    assert Gear.max_bag(p) == @base and Gear.bag_extra(p) == 0
    assert Gear.next_bag_expand(p) == hd(@steps)
    assert %{max: @base, base: @base, next: %{}} = Engine.view(p).bag
  end

  test "mua từng bậc: trừ vàng, thêm chỗ; hết bậc thì báo tối đa" do
    total = @steps |> Enum.map(& &1.gold) |> Enum.sum()
    p = fresh(total + 7)

    p =
      Enum.reduce(@steps, p, fn st, acc ->
        before = Gear.max_bag(acc)
        {r, acc2} = Commands.run(acc, %{"act" => "bag_expand"})
        assert r.ok, r[:msg]
        assert acc2.gold == acc.gold - st.gold and Gear.max_bag(acc2) == before + st.gear
        acc2
      end)

    assert p.gold == 7
    assert Gear.max_bag(p) == @base + (@steps |> Enum.map(& &1.gear) |> Enum.sum())
    assert Gear.next_bag_expand(p) == nil

    assert {%{ok: false, msg: "Túi đã mở rộng tối đa" <> _}, ^p} =
             Commands.run(p, %{"act" => "bag_expand"})
  end

  test "thiếu vàng / đang trong trận: không mở, không trừ vàng" do
    p = fresh(hd(@steps).gold - 1)
    assert {%{ok: false, msg: "Cần " <> _}, ^p} = Commands.run(p, %{"act" => "bag_expand"})
    q = %{fresh(10 ** 7) | battle: %{over: false}}
    assert {%{ok: false, msg: "Đang trong trận."}, ^q} = Engine.bag_expand(q)
  end

  test "túi chính đầy thì đồ rơi gửi Hộp thư; mở rộng xong thì vào túi" do
    p = fresh(10 ** 7)
    p = Engine.add_item(p, "item_1_1", @base - length(Gear.bag(p)))
    assert length(Gear.bag(p)) == @base
    assert {_, :mailed} = Gear.add(p, %{one_gear() | uid: "x1"})
    {%{ok: true}, p} = Engine.bag_expand(p)
    assert {p2, :kept} = Gear.add(p, %{one_gear() | uid: "x2"})
    assert length(Gear.bag(p2)) == @base + 1
  end

  test "lưu và đọc lại từ database giữ số bậc đã mua" do
    u = create_user()
    {%{ok: true}, p} = Engine.bag_expand(fresh(10 ** 7))
    Characters.save!(u.id, %{p | name: "Tui#{u.id}"}, "TEST")
    assert Gear.bag_extra(Characters.load(u.id)) == 1
  end
end
