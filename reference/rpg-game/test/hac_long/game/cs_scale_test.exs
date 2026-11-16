defmodule HacLong.Game.CsScaleTest do
  # DECISIONS "Quái co giãn theo chuyển sinh người đánh": quái thường bản đồ thường mạnh theo CS người đánh; cuối game
  # (cấp 50) khớp quái vùng chuyển sinh cùng mức; đánh chung tổ đội: máu chung, chỉ số / thưởng riêng.
  use ExUnit.Case, async: false

  alias HacLong.Game.{Awaken, Commands, CsScale, Data, Engine}
  alias HacLong.{RealmLadder, World}
  alias HacLong.World.{Maps, MapServer}

  defp mon(lv, k, ks \\ Enum.to_list(1..10)),
    do: %{id: "x", name: "Quái", level: lv} |> CsScale.adjust(k, ks) |> Engine.make_monster(false)

  test "chưa chuyển sinh: quái giữ nguyên; càng nhiều chuyển sinh quái càng mạnh, thưởng càng nhiều" do
    spec = %{id: "x", name: "Quái", level: 20}
    assert CsScale.adjust(spec, 0) == spec

    ms = for k <- 0..10, do: mon(20, k)

    for {a, b} <- Enum.zip(ms, tl(ms)) do
      assert b.maxHp > a.maxHp and b.atk > a.atk and b.def > a.def and b.xp > a.xp
    end

    # cấp hiện không đổi
    assert Enum.all?(ms, &(&1.level == 20))
  end

  test "cấp 50: quái bản đồ thường bản CS k = quái vùng chuyển sinh k (cùng công, thủ, kinh nghiệm; máu thêm)" do
    rr = RealmLadder.rules()

    for k <- [1, 5, 10] do
      n = mon(50, k)

      r =
        Engine.make_monster(
          %{
            id: "x",
            name: "Quái",
            level: 50,
            mult: RealmLadder.curve(k, :hp, rr),
            atk_mult: RealmLadder.curve(k, :atk, rr),
            xp_mult: RealmLadder.curve(k, :xp, rr)
          },
          false
        )

      # công, thủ, kinh nghiệm như vùng chuyển sinh; máu thêm × (1 + hp_extra × k) (DECISIONS "Quái theo chuyển sinh:
      # thêm máu")
      assert {n.atk, n.def, n.xp} == {r.atk, r.def, r.xp}
      assert_in_delta n.maxHp, r.maxHp * (1 + CsScale.rules().hp_extra * k), 2
    end
  end

  test "thang vùng co giãn theo server: mức CS dời theo thang (server lâu năm quái CS 1 mạnh như mức thang)" do
    base = mon(30, 1)
    shifted = mon(30, 1, [3, 4, 5, 6, 7, 8, 9, 10, 11, 12])
    assert shifted.maxHp > base.maxHp
    assert shifted.maxHp == mon(30, 3).maxHp
    # quá chuyển sinh 10: mức tiếp tục tăng
    assert mon(30, 12).maxHp > mon(30, 10).maxHp
  end

  describe "trên bản đồ" do
    setup do
      MapServer.clear_monsters("side_30")
      uid = System.unique_integer([:positive])
      on_exit(fn -> MapServer.leave("side_30", uid) end)
      %{uid: uid}
    end

    defp fight(uid, cs) do
      map = Maps.get("side_30")
      MapServer.clear_monsters("side_30")

      {x, y} =
        Enum.find(for(yy <- 1..14, xx <- 2..21, do: {xx, yy}), fn {a, b} ->
          Maps.walkable?(map, a, b) and Maps.walkable?(map, a + 1, b)
        end)

      kind = hd(map.spawns).monster
      MapServer.put_monster("side_30", kind, {x + 1, y})
      {_, p} = Commands.run(nil, %{"act" => "create", "name" => "Đi Bộ", "cls" => "dk"})
      p = %{p | level: 30, pos: %{map: "side_30", x: x, y: y}} |> Map.put(:rebirths, cs)
      World.enter(p, uid)
      {%{ok: true}, f} = World.move(p, uid, "right")
      MapServer.leave("side_30", uid)
      {kind, f.battle.monster}
    end

    test "người CS 5 gặp bản quái mạnh hơn người thường, cấp hiện như nhau", %{uid: uid} do
      {kind, m0} = fight(uid, 0)
      {^kind, m5} = fight(uid, 5)
      assert m0.level == Data.side_monster(kind).level and m5.level == m0.level
      assert m5.maxHp > m0.maxHp * 2 and m5.atk > m0.atk and m5.xp > m0.xp
      assert m5[:cs_level] == 5.0 and m0[:cs_level] == nil
    end
  end

  test "đánh chung: người mạnh hơn vào sau thì máu chung nâng lên tới máu bản của người đó; người yếu vào sau không kéo xuống" do
    weak = mon(30, 0)
    strong = mon(30, 10)
    pool = Awaken.join(nil, 1, weak)
    assert pool.max == weak.maxHp
    pool = Awaken.join(pool, 2, strong)
    assert pool.max == strong.maxHp and pool.hp == strong.maxHp

    # người mạnh mở trận, người yếu vào: giữ máu của người mạnh
    p2 = Awaken.join(Awaken.join(nil, 1, strong), 2, weak)
    assert p2.max == strong.maxHp
  end

  # đứng cạnh trùm của bản đồ `room` (đặt lại `kind` mỗi lần: test khác có thể vừa dọn / hạ trùm) rồi bước vào đánh
  defp boss_fight(room, kind, cs, level \\ 50) do
    map = Maps.get(room)
    uid = System.unique_integer([:positive])
    MapServer.clear_monsters(room)
    MapServer.put_monster(room, kind, map.boss.at, true)
    [boss] = Enum.filter(MapServer.snapshot(room).monsters, & &1.boss)

    {{x, y}, dir} =
      Enum.find(
        [
          {{boss.x, boss.y + 1}, "up"},
          {{boss.x, boss.y - 1}, "down"},
          {{boss.x + 1, boss.y}, "left"},
          {{boss.x - 1, boss.y}, "right"}
        ],
        fn {{x, y}, _} -> Maps.walkable?(map, x, y) and Maps.portal_at(map, x, y) == nil end
      )

    {_, p} = Commands.run(nil, %{"act" => "create", "name" => "Phòng Trùm", "cls" => "dk"})
    p = %{p | level: level, pos: %{map: room, x: x, y: y}} |> Map.put(:rebirths, cs)
    p = %{p | bosses: Enum.map(Data.zones(), & &1.boss.id)}
    World.enter(p, uid)
    {r, f} = World.move(p, uid, dir, true)
    MapServer.leave(room, uid)
    MapServer.release(room, uid, boss.id)
    {r, f}
  end

  # DECISIONS "Chúa tể ở vùng tự do": chúa tể vùng chuyển sinh k đứng trên vùng tự do realm_KK; trùm vùng chính chỉ là trùm vùng
  test "vùng tự do: người chuyển sinh ≥ k đánh chúa tể (không nhân hệ số trùm lần nữa), chưa đủ thì không đánh được" do
    room = CsScale.lord_room(1)
    kind = Maps.get(room).boss.monster

    {%{ok: true}, f} = boss_fight(room, kind, 1)
    lord = f.battle.monster
    assert lord.id == Engine.realm_lord(1).id and lord.lord and lord.boss == false
    assert lord.maxHp == Engine.make_monster(CsScale.lord_spec(room, 1), false).maxHp
    # mạnh theo thang vùng, không theo cấp người đánh
    {%{ok: true}, f20} = boss_fight(room, kind, 1, 20)
    assert f20.battle.monster.maxHp == lord.maxHp

    {r, f0} = boss_fight(room, kind, 0)
    assert r.ok == false and r.msg =~ "chuyển sinh từ 1 lần" and f0.battle == nil
  end

  test "trùm vùng chính: người chuyển sinh gặp trùm vùng (không còn chúa tể)" do
    zone = hd(Data.zones())
    {%{ok: true}, f} = boss_fight(zone.id <> "_2", zone.boss.id, 3)
    assert f.battle.monster.id == zone.boss.id and f.battle.monster.boss
    refute f.battle.monster[:lord]
  end

  # DECISIONS "Quái thường: công cao hơn ở cấp thấp"
  test "quái thường cấp thấp công cao hơn, giảm dần tới ×1; máu, thủ, thưởng giữ nguyên" do
    r = Data.rules().monster.low_atk
    m5 = %{id: "x", name: "x", level: r.from} |> CsScale.low_atk() |> Engine.make_monster(false)
    p5 = Engine.make_monster(%{id: "x", name: "x", level: r.from}, false)
    assert m5.atk == round(p5.atk * r.max)
    assert {m5.maxHp, m5.def, m5.xp} == {p5.maxHp, p5.def, p5.xp}

    assert CsScale.low_atk(%{id: "x", name: "x", level: r.until}) == %{
             id: "x",
             name: "x",
             level: r.until
           }

    mid = CsScale.low_atk(%{id: "x", name: "x", level: div(r.from + r.until, 2)})
    assert mid.atk_mult > 1 and mid.atk_mult < r.max
  end

  # DECISIONS "Quái tinh anh trên bản đồ thường"
  test "quái tinh anh trên bản đồ thường: máu, công đều ×elite_mult (cả bản CS), thưởng ×elite_reward" do
    r = Data.rules().elite
    assert r.chance > 0
    map = Maps.get("side_21")
    uid = System.unique_integer([:positive])
    on_exit(fn -> MapServer.leave("side_21", uid) end)

    {x, y} =
      Enum.find(for(yy <- 1..14, xx <- 2..21, do: {xx, yy}), fn {a, b} ->
        Maps.walkable?(map, a, b) and Maps.walkable?(map, a + 1, b)
      end)

    kind = hd(map.spawns).monster

    fight = fn elite?, cs ->
      MapServer.clear_monsters("side_21")

      MapServer.put_monster(
        "side_21",
        kind,
        {x + 1, y},
        false,
        false,
        if(elite?, do: %{elite: true}, else: %{})
      )

      {_, p} = Commands.run(nil, %{"act" => "create", "name" => "Tinh Anh", "cls" => "dk"})
      p = %{p | level: 30, pos: %{map: "side_21", x: x, y: y}} |> Map.put(:rebirths, cs)
      World.enter(p, uid)
      {%{ok: true}, f} = World.move(p, uid, "right")
      MapServer.leave("side_21", uid)
      f.battle.monster
    end

    for cs <- [0, 5] do
      n = fight.(false, cs)
      e = fight.(true, cs)
      assert e.name =~ "Tinh Anh"
      assert_in_delta e.maxHp / n.maxHp, r.elite_mult, 0.02
      assert_in_delta e.atk / n.atk, r.elite_mult, 0.02
    end
  end

  # DECISIONS "Quái chính xác theo chuyển sinh"
  test "quái theo chuyển sinh: chính xác hơn (giảm né của người), dùng kỹ năng nhiều hơn, từ cấp 40 có 2 kỹ năng" do
    c = Data.rules().combat.dodge
    r = CsScale.rules()
    p0 = %{rebirths: 0}
    assert Engine.monster_acc(p0, %{}) == 1

    assert_in_delta Engine.monster_acc(p0, %{cs_level: 10.0}),
                    1 - c.monster_acc_per_cs * 10,
                    1.0e-9

    assert Engine.monster_acc(%{rebirths: 30}, %{}) == 1 - c.monster_acc_max

    plain = %{id: "x", name: "x", level: 45, element: "fire"} |> Engine.make_monster(false)

    cs =
      %{id: "x", name: "x", level: 45, element: "fire"}
      |> CsScale.adjust(3)
      |> Engine.make_monster(false)

    assert cs.mskill_chance == r.skill_chance and cs.mskill_chance > plain.mskill_chance
    assert length(cs.mskills) == 2 and length(plain.mskills) == 1

    low =
      %{id: "x", name: "x", level: 30, element: "fire"}
      |> CsScale.adjust(3)
      |> Engine.make_monster(false)

    assert length(low.mskills) == 1
  end
end
