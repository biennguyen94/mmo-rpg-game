defmodule HacLong.AdaptiveTest do
  # DECISIONS "Bỏ thang vùng, thay bằng quái thích ứng": quái thường thích ứng theo sức thật người đánh
  use ExUnit.Case, async: false

  alias HacLong.Adaptive
  alias HacLong.Game.{Commands, Engine}
  alias HacLong.World
  alias HacLong.World.{Maps, MapServer}

  setup do
    on_exit(fn -> Adaptive.set(%{"reset" => true}) end)
    :ok
  end

  @s %{target: 5.0, hp_cap: 2.0, atk_cap: 1.3}

  test "hệ số: đủ lượt thì giữ; ít lượt thì máu × mục tiêu / t (tới trần), công × √ (tới trần); mục tiêu 0 tắt" do
    assert Adaptive.factors(7, @s) == {1.0, 1.0}
    assert Adaptive.factors(5, @s) == {1.0, 1.0}
    {f, a} = Adaptive.factors(4, @s)
    assert_in_delta f, 1.25, 1.0e-9
    assert_in_delta a, :math.sqrt(1.25), 1.0e-9
    assert Adaptive.factors(1, @s) == {2.0, 1.3}
    assert Adaptive.factors(1, %{@s | target: 0.0}) == {1.0, 1.0}
  end

  test "quản trị đặt: kiểm giới hạn, đặt từng ô, về mặc định" do
    assert {:ok, %{target: 6.0, hp_cap: 2.0}} = Adaptive.set(%{"target" => "6"})
    assert {:ok, %{hp_cap: 2.5}} = Adaptive.set(%{"hp_cap" => "2,5"})
    # không có mức trần (chỉ mức sàn): trần công 9, mục tiêu 50 lượt được
    assert {:ok, %{atk_cap: 9.0, target: 50.0}} =
             Adaptive.set(%{"atk_cap" => "9", "target" => "50"})

    assert {:error, _} = Adaptive.set(%{"atk_cap" => "0.5"})
    assert {:error, _} = Adaptive.set(%{"target" => "-1"})
    assert Adaptive.settings().atk_cap == 9.0
    assert {:ok, s} = Adaptive.set(%{"reset" => true})
    assert s == Adaptive.defaults()
  end

  defp fight(lv, cs, str, map_id \\ "side_30") do
    map = Maps.get(map_id)
    uid = System.unique_integer([:positive])
    MapServer.clear_monsters(map_id)

    {x, y} =
      Enum.find(for(yy <- 1..14, xx <- 2..21, do: {xx, yy}), fn {a, b} ->
        Maps.walkable?(map, a, b) and Maps.walkable?(map, a + 1, b)
      end)

    kind = hd(map.spawns).monster
    MapServer.put_monster(map_id, kind, {x + 1, y})
    {_, p} = Commands.run(nil, %{"act" => "create", "name" => "Thích Ứng", "cls" => "dk"})
    p = %{p | level: lv, pos: %{map: map_id, x: x, y: y}} |> Map.put(:rebirths, cs)
    p = if str, do: put_in(p.stats.str, str), else: p
    World.enter(p, uid)
    {%{ok: true}, f} = World.move(p, uid, "right")
    MapServer.leave(map_id, uid)
    f
  end

  test "trên bản đồ: người hạ quá nhanh gặp quái thích ứng (máu, công, thưởng), người yếu giữ nguyên, tắt thì giữ" do
    # nhân vật cấp 50, chuyển sinh 1, sức 1500 đánh quái cấp ~30: hạ rất nhanh
    f = fight(50, 1, 1500)
    m = f.battle.monster
    # hạ trong chưa tới 1 lượt: chạm trần máu ×2, công ×1,3
    assert m.adapt == 2.0 and m.adapt_atk == 1.3
    assert Enum.any?(f.battle.log, &(&1.text =~ "thích ứng sức bạn"))

    # nhân vật cấp 30 không đồ: cần nhiều lượt, giữ nguyên
    weak = fight(30, 1, 30)

    # chưa chuyển sinh: không áp (RULES.adaptive.min_rebirths)
    refute fight(50, 0, 1500).battle.monster[:adapt]
    refute weak.battle.monster[:adapt]

    {:ok, _} = Adaptive.set(%{"target" => 0})
    off = fight(50, 1, 1500)
    refute off.battle.monster[:adapt]

    assert off.battle.monster.maxHp * 2 == m.maxHp or
             abs(off.battle.monster.maxHp * 2 - m.maxHp) <= 1

    assert off.battle.monster.xp < m.xp
    assert Engine.derived(f).maxHp > 0
  end
end
