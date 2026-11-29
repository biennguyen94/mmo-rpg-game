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
  test "10 bản đồ cuối game (vùng chuyển sinh cũ): bản đồ thường cấp 46–50, nối theo 4 hướng, mã cũ chuyển" do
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

      # Tứ Cực: cõi 1–9 nối thành 4 chuỗi theo hướng (bản đồ 2 vùng cao nhất → cõi → … → bản đồ cực), cõi 10 là
      # Trung Cực nối 4 cực
      assert Enum.all?(m.portals, &Maps.get(&1.to))

      if k == 10 do
        assert m.pole == "center"
        assert Enum.sort(Enum.map(m.portals, & &1.to)) == ~w(bac_cuc dong_cuc nam_cuc tay_cuc)
      else
        assert m.pole_dir in ~w(dong nam tay bac)
        assert length(m.portals) == 2
      end

      for n <- 2..5 do
        assert Data.map_moved("#{Enum.at(ids, k - 1)}_#{n}") == Enum.at(ids, k - 1)
        assert %{map: id} = World.valid_pos(%{map: "#{Enum.at(ids, k - 1)}_#{n}", x: 3, y: 8})
        assert id == Enum.at(ids, k - 1)
      end
    end
  end

  # DECISIONS "Tứ Cực: bản đồ 4 hướng"
  test "Tứ Cực: Làng → vùng thường → vùng tự do → cực theo 4 hướng, đường đi qua cổng" do
    chains = %{
      "dong" => ~w(village camp_1 camp_2 realm_03 realm_05 dong_cuc),
      "nam" => ~w(village graveyard_1 graveyard_2 realm_01 realm_08 nam_cuc),
      "tay" => ~w(village swamp_1 swamp_2 realm_04 realm_06 realm_09 tay_cuc),
      "bac" => ~w(village lair_1 lair_2 realm_02 realm_07 bac_cuc)
    }

    for {dir, ids} <- chains do
      for [a, b] <- Enum.chunk_every(ids, 2, 1, :discard) do
        assert Enum.any?(Maps.get(a).portals, &(&1.to == b)), "#{a} → #{b}"
        assert Enum.any?(Maps.get(b).portals, &(&1.to == a)), "#{b} → #{a}"
      end

      pole = Maps.get(List.last(ids))
      assert pole.pole == dir and pole.spawns == [] and pole.waystone
      assert Enum.any?(pole.portals, &(&1.to == "realm_10"))

      assert Enum.map(pole.npcs, & &1.role) |> Enum.sort() ==
               ~w(pole_guard pole_keeper pole_stele)

      # cổng nào cũng đặt người lên ô đi được
      for id <- ids, pt <- Maps.get(id).portals do
        {x, y} = pt.spawn
        assert Maps.walkable?(Maps.get(pt.to), x, y), "#{id} → #{pt.to} #{inspect(pt.spawn)}"
      end
    end

    # cổng Làng theo hướng: Đông mép phải, Nam mép dưới, Tây mép trái, Bắc mép trên
    v = Maps.get("village")
    side = fn to -> Enum.find(v.portals, &(&1.to == to)).at end
    assert {24, _} = side.("forest_1")
    assert {24, _} = side.("camp_1")
    assert {_, 16} = side.("graveyard_1")
    assert {0, _} = side.("mountain_1")
    assert {0, _} = side.("swamp_1")
    assert {_, 0} = side.("lair_1")
    refute Enum.any?(v.portals, &String.starts_with?(&1.to, "realm_"))
  end

  # DECISIONS "Vùng tự do: quái theo cấp người đánh"
  test "vùng tự do: không yêu cầu cấp, giá dịch chuyển cơ bản" do
    r1 = Maps.get("realm_01")
    assert World.min_level(r1) == nil

    assert World.can_travel?(hero(1, 0), r1) and
             World.can_travel?(hero(50, 3), Maps.get("realm_10"))

    assert {%{ok: true}, q} = World.travel(hero(5, 0), 1, "realm_03")
    assert q.pos.map == "realm_03"
    HacLong.World.MapServer.leave("realm_03", 1)
  end

  test "vùng tự do: người cấp 5 và cấp 45 cùng bản đồ, mỗi người gặp quái quanh cấp mình (−2 / 0 / +2)" do
    alias HacLong.World.MapServer
    map = Maps.get("realm_02")
    uid = System.unique_integer([:positive])
    on_exit(fn -> MapServer.leave("realm_02", uid) end)

    {x, y} =
      hd(
        for yy <- 2..(map.height - 3),
            xx <- 2..(map.width - 3),
            Maps.walkable?(map, xx, yy) and Maps.walkable?(map, xx + 1, yy) and
              Maps.portal_at(map, xx, yy) == nil and Maps.portal_at(map, xx + 1, yy) == nil,
            do: {xx, yy}
      )

    fight = fn lv, kind ->
      MapServer.clear_monsters("realm_02")
      MapServer.put_monster("realm_02", kind, {x + 1, y})
      p = %{hero(lv, 0) | pos: %{map: "realm_02", x: x, y: y}}
      World.enter(p, uid)
      {%{ok: true}, f} = World.move(p, uid, "right", true)
      MapServer.leave("realm_02", uid)
      f.battle.monster
    end

    [lo, mid, hi] = Enum.map(map.spawns, & &1.monster)
    assert Enum.map([lo, mid, hi], &fight.(5, &1).level) == [3, 5, 7]
    assert Enum.map([lo, mid, hi], &fight.(45, &1).level) == [43, 45, 47]

    # mép: cấp 1 không xuống dưới 1, cấp tối đa không vượt cấp tối đa (DECISIONS "Cấp tối đa 100")
    top = HacLong.Game.Engine.max_level()
    assert fight.(1, lo).level == 1 and fight.(top, hi).level == top
    # cùng loài: người cấp cao gặp bản mạnh hơn
    assert fight.(45, mid).maxHp > fight.(5, mid).maxHp
  end

  test "chúa tể giữ dữ liệu (cấp 50 × hệ số, rơi đồ quý), ở phòng trùm vùng chính; người chuyển sinh ≥ k mới gặp" do
    spec = Data.side_monster("r10_ancient_lich")
    m = Engine.make_monster(spec, false)
    base = Engine.make_monster(%{id: "x", name: "x", level: @r.stat_level}, false)
    assert m.level == 150 and spec.lord
    assert m.maxHp == round(base.maxHp * spec.mult)
    assert m.atk == round(base.atk * spec.atk_mult) and m.element == "light"
    assert m.xp == round(Engine.base_xp(@r.stat_level) * spec.xp_mult)

    # DECISIONS "Chúa tể ở vùng tự do": chúa tể vùng k đứng trên vùng tự do realm_KK, chỉ người chuyển sinh ≥ k đánh
    for k <- 1..10 do
      room = CsScale.lord_room(k)
      assert room == "realm_" <> String.pad_leading("#{k}", 2, "0")
      map = Maps.get(room)
      assert map.endgame == k and map.boss.monster == Engine.realm_lord(k).id
      assert Maps.walkable?(map, elem(map.boss.at, 0), elem(map.boss.at, 1))
      assert CsScale.lord_spec(room, 0) == nil
      assert CsScale.lord_spec(room, k - 1) == nil
      assert %{id: id, lord: true} = CsScale.lord_spec(room, k)
      assert id == Engine.realm_lord(k).id
    end

    # trùm vùng chính không còn chúa tể
    for z <- Data.zones(), do: assert(CsScale.lord_spec(z.id <> "_2", 10) == nil)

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
