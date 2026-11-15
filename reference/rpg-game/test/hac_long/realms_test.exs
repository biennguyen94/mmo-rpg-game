defmodule HacLong.RealmsTest do
  @moduledoc "Phase 6 (B-30) → DECISIONS \"Bỏ bản đồ chuyển sinh\": 10 bản đồ cuối game, chúa tể ở phòng trùm, tháp 61+."
  use ExUnit.Case, async: true

  alias HacLong.Game.{CsScale, Data, Engine, Gear, Tower}
  alias HacLong.World
  alias HacLong.World.Maps

  @r Data.rules().realms

  defp hero(level, cs) do
    {:ok, p} = Engine.new_player("Cs", "dk")

    Map.merge(p, %{
      level: level,
      rebirths: cs,
      gold: 1_000_000,
      pos: %{map: "village", x: 1, y: 1}
    })
  end

  # DECISIONS "Bỏ bản đồ chuyển sinh": vùng chuyển sinh k chỉ còn bản đồ 1 (realm_KK) làm bản đồ thường cấp 46–50
  test "10 bản đồ cuối game (vùng chuyển sinh cũ): bản đồ thường cấp 46–50, nối Làng → 1 → … → 10, mã cũ chuyển" do
    ids = for k <- 1..10, do: "realm_" <> String.pad_leading("#{k}", 2, "0")
    maps = Enum.map(ids, &Maps.get/1)

    assert Enum.all?(
             maps,
             &(&1 && &1.side and &1.realm == nil and &1.min_rebirths == nil and &1.waystone)
           )

    assert Enum.map(maps, & &1.endgame) == Enum.to_list(1..10)
    assert Enum.all?(Maps.ids(), &(not String.match?(&1, ~r/^realm_\d\d_\d$/)))
    assert Enum.all?(Maps.ids(), &(Maps.get(&1).realm == nil))

    for {m, k} <- Enum.with_index(maps, 1) do
      assert Enum.map(m.spawns, &Data.side_monster(&1.monster).level) == [46, 48, 50]

      assert Enum.all?(m.spawns, fn sp ->
               s = Data.side_monster(sp.monster)
               s[:stat_level] == nil and s[:mult] == nil and s[:lord] != true
             end)

      back = if k == 1, do: "village", else: Enum.at(ids, k - 2)
      assert Enum.any?(m.portals, &(&1.to == back))
      if k < 10, do: assert(Enum.any?(m.portals, &(&1.to == Enum.at(ids, k))))
      assert Enum.all?(m.portals, &Maps.get(&1.to))

      for n <- 2..5 do
        assert Data.map_moved("#{Enum.at(ids, k - 1)}_#{n}") == Enum.at(ids, k - 1)
        assert %{map: id} = World.valid_pos(%{map: "#{Enum.at(ids, k - 1)}_#{n}", x: 3, y: 8})
        assert id == Enum.at(ids, k - 1)
      end
    end
  end

  test "vào bản đồ cuối game chỉ cần đủ cấp (không cần chuyển sinh)" do
    r1 = Maps.get("realm_01")
    r3 = Maps.get("realm_03")
    assert World.min_level(r1) == 46
    refute World.can_travel?(hero(45, 0), r1)
    assert World.can_travel?(hero(46, 0), r1)
    assert World.can_travel?(hero(50, 0), r3)

    assert {%{ok: false, msg: "Cần đạt cấp 46" <> _}, _} =
             World.travel(hero(45, 3), 1, "realm_01")
  end

  test "chúa tể giữ dữ liệu (cấp 50 × hệ số, rơi đồ quý), ở phòng trùm vùng chính; người chuyển sinh ≥ k mới gặp" do
    spec = Data.side_monster("r10_ancient_lich")
    m = Engine.make_monster(spec, false)
    base = Engine.make_monster(%{id: "x", name: "x", level: @r.stat_level}, false)
    assert m.level == 150 and spec.lord
    assert m.maxHp == round(base.maxHp * spec.mult)
    assert m.atk == round(base.atk * spec.atk_mult) and m.element == "light"
    assert m.xp == round(Engine.base_xp(@r.stat_level) * spec.xp_mult)

    rooms = for z <- Data.zones(), do: z.id <> "_boss"

    for k <- 1..10 do
      room = CsScale.lord_room(k)
      assert room in rooms, "chúa tể #{k}: #{inspect(room)}"
      assert CsScale.lord_spec(room, 0) == nil
      assert CsScale.lord_spec(room, k - 1) == nil or CsScale.lord_level(room, k - 1) < k
      assert %{id: id, lord: true} = CsScale.lord_spec(room, k)
      assert id == Engine.realm_lord(k).id
    end

    plain = %{boss: false}
    rich = %{boss: false, rich: 5}
    assert Gear.drop_chance(rich) > Gear.drop_chance(plain)
    assert Gear.exc_chance(rich) == Gear.exc_chance(plain)
    assert Gear.luck_chance(rich) == Gear.luck_chance(plain)
  end

  test "tháp: tầng 1–60 vùng cũ, 61–160 vùng chuyển sinh, sau đó quay vòng có tiền tố" do
    f61 = Tower.build(61, 1)
    assert Enum.all?(f61.monsters, &String.starts_with?(&1.kind, "r1_"))
    assert f61.theme == Maps.get("realm_01").floor

    f160 = Tower.build(160, 1)
    boss = Enum.find(f160.monsters, & &1.elite)
    assert boss.kind == "r10_ancient_lich"
    assert Tower.battle_monster(boss).element == "light"

    f161 = Tower.build(161, 1)
    assert Enum.all?(f161.monsters, &(&1.name =~ "Cổ Đại"))
  end
end
