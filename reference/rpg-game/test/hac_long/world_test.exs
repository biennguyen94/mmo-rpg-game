defmodule HacLong.WorldTest do
  # Các bản đồ dùng chung là tiến trình toàn cục nên không chạy song song.
  use ExUnit.Case, async: false

  alias HacLong.Game.{Commands, Data, Engine}
  alias HacLong.World
  alias HacLong.World.{Maps, MapServer}

  setup do
    for id <- ~w(village forest_1 forest_2 camp_1), do: MapServer.clear_monsters(id)
    uid = System.unique_integer([:positive])
    {_, p} = Commands.run(nil, %{"act" => "create", "name" => "Đi Bộ", "cls" => "dk"})

    on_exit(fn ->
      for id <- ~w(village forest_1 forest_2 camp_1), do: MapServer.leave(id, uid)
    end)

    %{uid: uid, p: p}
  end

  defp at(p, map, x, y), do: %{p | pos: %{map: map, x: x, y: y}}

  # Một ô đi được trong bản đồ mà ô bên phải và ô bên trên cũng đi được (không phải cổng).
  defp open_spot(map_id) do
    map = Maps.get(map_id)
    ok? = fn x, y -> Maps.walkable?(map, x, y) and Maps.portal_at(map, x, y) == nil end

    hd(
      for y <- 1..(map.height - 2),
          x <- 1..(map.width - 2),
          ok?.(x, y) and ok?.(x + 1, y) and ok?.(x, y - 1),
          do: {x, y}
    )
  end

  test "các bản đồ hợp lệ: cổng nối hai chiều, chỗ đứng đi được" do
    for id <- Maps.ids(), map = Maps.get(id), portal <- map.portals do
      target = Maps.get(portal.to)
      assert target, "#{id}: cổng tới #{portal.to} không tồn tại"
      {x, y} = portal.spawn
      assert Maps.walkable?(target, x, y) and Maps.portal_at(target, x, y) == nil
      # phòng riêng (Võ Đường) vào bằng NPC, chỉ có cổng ra
      assert map.private or Enum.any?(target.portals, &(&1.to == id)),
             "#{portal.to} không có cổng về #{id}"
    end

    # chỗ hồi sinh mặc định ở Làng (Nhà đã bỏ, DECISIONS "Bỏ Nhà: Thủ Kho ở Làng")
    home = Maps.home_spawn()
    assert home.map == "village" and Maps.walkable?(Maps.get("village"), home.x, home.y)
    assert Maps.get("home") == nil
  end

  test "nhân vật mới ở Làng; đá vào tường / cây bị chặn; giếng giữa Làng hồi máu", %{
    uid: uid,
    p: p
  } do
    assert p.pos == Maps.home_spawn() and p.pos.map == "village"
    World.enter(p, uid)

    {%{ok: false}, _} = World.move(at(p, "village", 1, 1), uid, "up")
    {%{ok: false, msg: "Hướng đi không hợp lệ."}, _} = World.move(p, uid, "bay")

    # giếng (ô F) ở giữa quảng trường
    v = Maps.get("village")

    {fx, fy} =
      Enum.find_value(0..(v.height - 1), fn y ->
        Enum.find_value(0..(v.width - 1), &(Maps.tile(v, &1, y) == "F" && {&1, y}))
      end)

    q = at(%{p | hp: 5}, "village", fx - 1, fy)
    {%{ok: true, msg: msg}, q} = World.move(q, uid, "right")
    assert msg =~ "nước giếng"
    assert q.hp == Engine.derived(q).maxHp and q.pos.x == fx - 1
  end

  test "cổng vào vùng chưa đủ cấp bị khóa (mở theo cấp, không cần hạ trùm)", %{uid: uid, p: p} do
    # Tứ Cực: Trại Goblin ở cổng phía đông Làng (mép phải, dưới)
    p = at(p, "village", 23, 11)
    World.enter(p, uid)

    assert {%{ok: false, msg: "Cần đạt cấp 6 để vào Trại Goblin."}, ^p} =
             World.move(p, uid, "right")

    {%{ok: true}, p2} = World.move(%{p | level: 6, bosses: []}, uid, "right")
    assert p2.pos.map == "camp_1"
    snap = MapServer.snapshot("camp_1")
    assert Enum.any?(snap.players, &(&1.id == uid))
    refute Enum.any?(MapServer.snapshot("village").players, &(&1.id == uid))
  end

  test "quái Bóng Đêm mạnh hơn, thưởng nhiều hơn", %{uid: uid, p: p} do
    {x, y} = open_spot("forest_1")
    p = at(p, "forest_1", x, y)
    World.enter(p, uid)
    MapServer.put_monster("forest_1", "spider", {x + 1, y}, false, true)
    assert [%{rare: true}] = MapServer.snapshot("forest_1").monsters

    {%{ok: true}, f} = World.move(p, uid, "right")
    m = f.battle.monster
    assert m.name == "Nhện Độc Bóng Đêm" and m.night
    spec = HacLong.Game.Data.monster("spider")
    strong = Engine.make_monster(Map.put(spec, :mult, 1.5), false)
    normal = Engine.make_monster(spec, false)
    assert m.maxHp == strong.maxHp and m.xp == strong.xp and m.xp > normal.xp
    assert HacLong.Game.Gear.drop_chance(m) == 0.25
  end

  test "buổi trong ngày theo giờ Việt Nam" do
    alias HacLong.World.Clock
    at_utc = fn h -> DateTime.new!(~D[2026-10-01], Time.new!(h, 0, 0)) end
    # 7 giờ sáng giờ Việt Nam là 0 giờ UTC
    assert Clock.phase(at_utc.(0)) == "day"
    assert Clock.phase(at_utc.(22)) == "dawn"
    assert Clock.phase(at_utc.(11)) == "dusk"
    assert Clock.phase(at_utc.(15)) == "night"
    assert Clock.night?(at_utc.(20))
  end

  test "chạm quái thì vào trận, người khác không tranh được", %{uid: uid, p: p} do
    {x, y} = open_spot("forest_1")
    p = at(p, "forest_1", x, y)
    World.enter(p, uid)
    m = MapServer.put_monster("forest_1", "spider", {x + 1, y})

    {%{ok: true}, fighting} = World.move(p, uid, "right")
    assert fighting.battle.monster.id == "spider"
    assert fighting.pos == p.pos

    other = System.unique_integer([:positive])
    q = at(p, "forest_1", x + 2, y)
    World.enter(q, other)
    assert {%{ok: false, msg: msg}, ^q} = World.move(q, other, "left")
    assert msg =~ "đang giao chiến"
    MapServer.leave("forest_1", other)

    # bỏ chạy: quái được nhả ra
    done = put_in(fighting.battle, %{fighting.battle | over: true, result: "fled"})
    World.finish_encounter(done, uid)
    assert [%{id: id, busy: false}] = MapServer.snapshot("forest_1").monsters
    assert id == m.id

    # thắng: quái biến mất
    {_, fighting} = World.move(p, uid, "right")
    won = put_in(fighting.battle, %{fighting.battle | over: true, result: "win"})
    assert World.finish_encounter(won, uid).pos == p.pos
    assert MapServer.snapshot("forest_1").monsters == []
  end

  test "gục ngã thì về nhà và rời bản đồ", %{uid: uid, p: p} do
    {x, y} = open_spot("forest_1")
    p = at(p, "forest_1", x, y)
    World.enter(p, uid)
    MapServer.put_monster("forest_1", "bat", {x, y - 1})
    {_, fighting} = World.move(p, uid, "up")
    lost = put_in(fighting.battle, %{fighting.battle | over: true, result: "lose"})
    p2 = World.finish_encounter(lost, uid)
    assert p2.pos == Maps.home_spawn()
    assert MapServer.snapshot("forest_1").players == []
    assert [%{busy: false}] = MapServer.snapshot("forest_1").monsters
  end

  test "trùm đứng cuối bản đồ 2; quái sinh ra theo cấu hình × spawn_mult" do
    # bản đồ mới dựng có đủ quái theo `spawns` × `RULES.world.spawn_mult` (DECISIONS "Tăng số quái bản đồ thường"), đứng ở
    # ô đi được
    map = Maps.get("forest_1")
    mult = Data.rules().world.spawn_mult
    {:ok, s} = MapServer.init("forest_1")
    assert map_size(s.monsters) == Enum.sum(Enum.map(map.spawns, &round(&1.max * mult)))
    refute Enum.any?(Map.values(s.monsters), & &1.boss)

    for {_, m} <- s.monsters do
      {x, y} = m.pos
      assert Maps.walkable?(map, x, y) and Maps.portal_at(map, x, y) == nil
    end

    # trùm vùng đứng cuối bản đồ 2 (DECISIONS "Bỏ phòng trùm")
    two = Maps.get("forest_2")
    {:ok, s} = MapServer.init("forest_2")
    assert [boss] = s.monsters |> Map.values() |> Enum.filter(& &1.boss)
    assert boss.kind == "wolf" and boss.pos == two.boss.at
  end

  test "mỗi vùng: bản đồ 1 → bản đồ 2 (trùm đứng cuối bản đồ 2, không còn phòng trùm); quái bản đồ 2 mạnh hơn" do
    for {z, zi} <- Enum.with_index(HacLong.Game.Data.zones()) do
      one = Maps.get("#{z.id}_1")
      two = Maps.get("#{z.id}_2")
      assert Maps.get("#{z.id}_boss") == nil and Data.map_moved("#{z.id}_boss") == two.id
      assert one.zone == zi and two.zone == zi and two.boss && one.boss == nil
      {bx, by} = two.boss.at
      assert Maps.walkable?(two, bx, by)

      # bỏ qua cổng sang bản đồ phụ (Phase 15a) và Hồ Long Vương (cổng ở Rừng Mê 1)
      main = fn m ->
        m.portals
        |> Enum.map(& &1.to)
        |> Enum.reject(&(Maps.get(&1).side or &1 == "long_vuong_lake"))
        |> Enum.sort()
      end

      assert main.(one) == Enum.sort(["village", two.id])
      assert main.(two) == [one.id]
      assert two.entry
      level = fn m -> Enum.find(z.monsters, &(&1.id == m.monster)).level end
      assert Enum.max(Enum.map(two.spawns, level)) >= Enum.max(Enum.map(one.spawns, level))
    end
  end

  test "trùm: hỏi xác nhận trước khi đấu", %{uid: uid, p: p} do
    room = Maps.get("forest_2")
    {bx, by} = room.boss.at
    MapServer.clear_monsters("forest_2")
    MapServer.put_monster("forest_2", "wolf", {bx, by}, true)
    p = at(p, "forest_2", bx, by + 1)
    World.enter(p, uid)

    assert {%{ok: false, confirm: "boss", boss: %{name: "Sói Xám Đầu Đàn", level: 6}}, ^p} =
             World.move(p, uid, "up")

    assert [%{busy: false}] = MapServer.snapshot("forest_2").monsters
    {%{ok: true}, fighting} = World.move(p, uid, "up", true)
    assert fighting.battle.monster.boss
  end

  test "NPC chặn đường, bước vào thì mở hội thoại", %{uid: uid, p: p} do
    p = at(p, "village", 10, 8)
    World.enter(p, uid)
    assert {%{ok: true, npc: "elder"}, ^p} = World.move(p, uid, "up")
    assert World.near_npc(p, ["quests"]).id == "elder"
    refute World.near_npc(p, ["shop"])
    refute Maps.walkable?(Maps.get("village"), 10, 7)
  end

  test "hái thảo dược, đào quặng: ai đến trước người đó được", %{uid: uid, p: p} do
    {x, y} = open_spot("forest_1")
    p = at(p, "forest_1", x, y)
    World.enter(p, uid)
    MapServer.put_node("forest_1", "herb", {x + 1, y})
    MapServer.put_node("forest_1", "ore", {x, y - 1})

    {%{ok: true, msg: "Hái được Thảo Dược."}, p2} = World.move(p, uid, "right")
    assert p2.inv["herb"] == 1 and p2.pos == p.pos
    {%{ok: true, msg: "Đào được Quặng Sắt."}, p3} = World.move(p2, uid, "up")
    assert p3.inv["ore"] == 1
    assert MapServer.snapshot("forest_1").nodes == []
    # điểm đã hái thì ô đó trống, bước vào là đi bình thường
    {%{ok: true}, p4} = World.move(p3, uid, "right")
    assert p4.pos.x == x + 1
  end

  test "điểm thu thập mọc theo cấu hình" do
    map = Maps.get("forest_2")
    {:ok, s} = MapServer.init("forest_2")
    assert map_size(s.nodes) == Enum.sum(Enum.map(map.gather, & &1.max))

    assert s.nodes |> Map.values() |> Enum.map(& &1.item) |> Enum.uniq() |> Enum.sort() == [
             "herb",
             "ore"
           ]

    assert Enum.all?(Maps.get("lair_1").gather, &(&1.item in ~w(herb_rare ore_rare)))
  end

  # DECISIONS "Bỏ hẳn Đài Phúc Lành": không còn ô W, chỗ đá cũ đi qua được; gục ngã thì về Làng
  test "Đài Phúc Lành đã bỏ hẳn: không còn ô W, chỗ đá cũ đi được, gục thì về Làng", %{
    uid: uid,
    p: p
  } do
    for id <- Maps.ids(), row <- Maps.get(id).tiles, do: refute(row =~ "W", id)
    refute Map.has_key?(Maps.legend(), "W")

    two = Maps.get("forest_2")
    {sx, sy} = two.entry
    p = at(p, "forest_2", sx, sy)
    World.enter(p, uid)

    {%{ok: true} = r, p} = World.move(p, uid, "up")
    refute r[:msg]
    assert {p.pos.x, p.pos.y} == {sx, sy - 1}

    lost = %{p | battle: %{over: true, result: "lose"}}
    assert World.finish_encounter(lost, uid).pos.map == "village"
  end

  test "thành tựu Lữ Khách: ghé mọi bản đồ phụ (trừ bí mật), đếm theo visited" do
    ids = Maps.travel_ids()
    assert "realm_01" in ids and "dong_cuc" in ids
    refute "vn_dong_bi_an" in ids or "village" in ids
    a = HacLong.Game.Achievements.get("traveler")
    assert a.goal == length(ids)
    assert HacLong.Game.Achievements.value(%{visited: ["realm_01", "village", "x"]}, :travel) == 1
    assert HacLong.Game.Achievements.value(%{visited: ids}, :travel) == a.goal
  end

  # Phase 13: máu quái đang bị đánh phát cho cả bản đồ; nhả ra thì giữ máu, hồi dần (B-25)
  test "máu quái đang đánh hiện cho mọi người cùng bản đồ", %{uid: uid} do
    {x, y} = open_spot("forest_1")
    MapServer.put_monster("forest_1", "bat", {x, y})
    [m] = MapServer.snapshot("forest_1").monsters
    assert m.hp == 100
    assert {:engage, _} = MapServer.step("forest_1", uid, {x, y})
    MapServer.hp("forest_1", m.id, 40)
    assert [%{hp: 40, busy: true}] = MapServer.snapshot("forest_1").monsters
    MapServer.release("forest_1", uid, m.id)
    assert [%{hp: hp, busy: false}] = MapServer.snapshot("forest_1").monsters
    assert hp in 40..50
  end

  # ---------- Phase 15a: bản đồ phụ, chọn bản đồ ----------

  test "20 bản đồ phụ (10 nhóm × 2): mỗi nhóm gọn trong dải 5 cấp, nối liền 1..50, cổng hai chiều, nối từ bản đồ có sẵn" do
    # DECISIONS "Gộp bản đồ phụ: 2 bản mỗi nhóm", "Bản đồ thường theo dải 5 cấp": bản 1 mã side_b (cấp b..b+2), bản 2 mã
    # side_{b+4} (b+2..b+4)
    ids =
      for g <- 0..9,
          i <- [5 * g + 1, 5 * g + 5],
          do: "side_" <> String.pad_leading("#{i}", 2, "0")

    sides = Enum.map(ids, &Maps.get/1)
    assert Enum.all?(sides, &(&1 && &1.side && &1.zone == nil))

    assert Enum.sort(for id <- Maps.ids(), String.match?(id, ~r/^side_\d\d$/), do: id) ==
             Enum.sort(ids)

    assert Enum.map(sides, &World.min_level/1) == Enum.flat_map(0..9, &[5 * &1 + 1, 5 * &1 + 3])

    # quái bản đồ phụ không lẫn quái chất Việt (script từng chọn nhầm loài cùng cấp)
    for m <- sides,
        sp <- m.spawns,
        do: refute(String.starts_with?(sp.monster, "vn_"), "#{m.id}: #{sp.monster}")

    # mọi cấp 1..50 đều có quái bản đồ phụ đúng cấp; mỗi nhóm không tràn ra ngoài dải 5 cấp của nó
    levels = for m <- sides, sp <- m.spawns, do: Data.side_monster(sp.monster).level
    assert MapSet.new(levels) == MapSet.new(1..50)

    for {m, i} <- Enum.with_index(sides) do
      band = div(i, 2) * 5
      lv = Enum.map(m.spawns, &Data.side_monster(&1.monster).level)
      assert Enum.all?(lv, &(&1 > band and &1 <= band + 5)), "#{m.id}: #{inspect(lv)}"
    end

    for m <- sides, pt <- m.portals do
      back = Maps.get(pt.to)
      assert Enum.any?(back.portals, &(&1.to == m.id)), "#{m.id} → #{pt.to} không có cổng ngược"
      {x, y} = pt.spawn
      assert Maps.walkable?(back, x, y), "#{m.id} → #{pt.to}: ô đứng #{x},#{y} không đi được"
    end

    entries =
      for m <- Enum.take_every(sides, 2), pt <- m.portals, not Maps.get(pt.to).side, do: pt.to

    assert length(Enum.uniq(entries)) == 10
  end

  test "bản đồ chất Việt có quái nằm gọn trong một dải 5 cấp (DECISIONS \"Bản đồ thường theo dải 5 cấp\")" do
    for id <- Maps.ids(), String.starts_with?(id, "vn_"), m = Maps.get(id), m.spawns != [] do
      lv = Enum.map(m.spawns, &Data.side_monster(&1.monster).level)
      assert div(Enum.min(lv) - 1, 5) == div(Enum.max(lv) - 1, 5), "#{id}: #{inspect(lv)}"
    end
  end

  test "mã bản đồ phụ đã gộp: vị trí lưu ở mã cũ về điểm vào bản đồ mới, đã ghé mã cũ coi như đã ghé mã mới" do
    for i <- 1..50, id = "side_" <> String.pad_leading("#{i}", 2, "0"), Maps.get(id) == nil do
      new = Data.map_moved(id)
      assert new && Maps.get(new), id
      assert %{map: ^new, x: x, y: y} = World.valid_pos(%{map: id, x: 3, y: 8})
      assert Maps.walkable?(Maps.get(new), x, y)
    end

    assert Data.map_moved("side_13") == "side_11" and Data.map_moved("side_14") == "side_15"
  end

  test "đánh quái bản đồ phụ: không cần mở vùng, nền trận theo chủ đề", %{uid: uid, p: p} do
    map = Maps.get("side_30")
    MapServer.clear_monsters("side_30")

    {x, y} =
      Enum.find(for(yy <- 1..14, xx <- 2..21, do: {xx, yy}), fn {a, b} ->
        Maps.walkable?(map, a, b) and Maps.walkable?(map, a + 1, b)
      end)

    kind = hd(map.spawns).monster
    MapServer.put_monster("side_30", kind, {x + 1, y})
    p = at(%{p | level: 30}, "side_30", x, y)
    World.enter(p, uid)
    {%{ok: true}, f} = World.move(p, uid, "right")
    assert f.battle.monster.id == kind and f.battle.monster.level == Data.side_monster(kind).level
    assert f.battle.place == "Thung Lũng U Linh 2" and f.battle.theme == "graveyard"
    MapServer.leave("side_30", uid)
  end

  test "chọn bản đồ: giá theo cấp, Làng miễn phí, đủ cấp + đủ vàng là đi được", %{
    uid: uid,
    p: p
  } do
    assert World.travel_cost(Maps.get("village")) == 0
    assert World.travel_cost(Maps.get("forest_1")) == 20 + 4 * 1
    assert World.travel_cost(Maps.get("side_11")) == 20 + 4 * 11
    p = %{at(p, "village", 12, 10) | gold: 1000}

    # chưa đủ cấp thì chưa đi được; đủ cấp thì không cần mở vùng / đi qua cổng trước
    assert {%{ok: false, msg: "Cần đạt cấp 11" <> _}, _} = World.travel(p, uid, "side_11")
    {%{ok: true}, q} = World.travel(p, uid, "forest_1")
    assert q.pos.map == "forest_1" and q.gold == 1000 - 24
    {%{ok: true}, q} = World.travel(%{q | level: 11, visited: []}, uid, "side_11")
    assert q.pos.map == "side_11" and Maps.walkable?(Maps.get("side_11"), q.pos.x, q.pos.y)

    poor = %{q | gold: 5, pos: %{q.pos | map: "village"}}
    assert {%{ok: false, msg: "Cần 64 vàng."}, _} = World.travel(poor, uid, "side_11")
    {%{ok: true}, h} = World.travel(%{q | gold: 0}, uid, "village")
    assert h.gold == 0
    for id <- ~w(village forest_1 side_11), do: MapServer.leave(id, uid)
  end

  test "đi qua cổng vào bản đồ phụ thì ghi nhớ để chọn bản đồ", %{uid: uid, p: p} do
    f1 = Maps.get("forest_1")
    pt = Enum.find(f1.portals, &(&1.to == "side_01"))
    {px, py} = pt.at
    p = at(p, "forest_1", px - 1, py)
    World.enter(p, uid)
    {%{ok: true}, q} = World.move(p, uid, "right")
    assert q.pos.map == "side_01" and "side_01" in q.visited
    MapServer.leave("side_01", uid)
  end

  # trận lưu dở trên bản đồ đã gộp / bỏ (vd realm_02_4 → realm_02): chốt trận không làm sập phiên
  test "chốt trận trên bản đồ không còn chạy: bỏ qua, không lỗi", %{uid: uid, p: p} do
    gone = "realm_02_4"
    assert Maps.get(gone) == nil and Data.map_moved(gone) == "realm_02"

    for result <- ~w(win lose) do
      b = %{over: true, result: result, encounter: %{map: gone, mid: 2}}
      assert %{} = World.finish_encounter(Map.put(p, :battle, b), uid)
    end

    assert MapServer.defeat(gone, uid, 2) == :ok
    assert MapServer.release(gone, uid, 2) == :ok
    assert MapServer.leave(gone, uid) == :ok
  end
end
