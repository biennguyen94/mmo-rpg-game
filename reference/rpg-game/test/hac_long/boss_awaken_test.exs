defmodule HacLong.BossAwakenTest do
  # DECISIONS "Trùm vùng, chúa tể Thức Tỉnh": trùm vùng (đánh lại), chúa tể Thức Tỉnh theo sức người đánh; quái lính đột
  # kích ở vùng chính mạnh theo chuyển sinh người đánh
  use ExUnit.Case, async: false

  alias HacLong.{Adaptive, World}
  alias HacLong.Game.{Commands, CsScale, Data, Engine}
  alias HacLong.World.{Maps, MapServer}

  setup do
    on_exit(fn -> Adaptive.set(%{"reset" => true}) end)
    :ok
  end

  # đứng cạnh trùm của `room` (đặt lại `kind`), bước vào đánh
  defp boss_fight(room, kind, attrs) do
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

    {_, p} = Commands.run(nil, %{"act" => "create", "name" => "Trùm Tỉnh", "cls" => "dk"})
    p = Map.merge(%{p | pos: %{map: room, x: x, y: y}}, attrs)
    World.enter(p, uid)
    {r, f} = World.move(p, uid, dir, true)
    MapServer.leave(room, uid)
    MapServer.release(room, uid, boss.id)
    {r, f}
  end

  test "trùm vùng: đánh lại khi đã chuyển sinh và quá mạnh thì Thức Tỉnh; lần đầu, chưa chuyển sinh đúng cấp thì giữ" do
    z = hd(Data.zones())
    room = z.id <> "_2"
    strong = %{level: 50, rebirths: 1, stats: %{str: 800, agi: 50, vit: 300, ene: 30}}

    {%{ok: true}, f} = boss_fight(room, z.boss.id, Map.put(strong, :bosses, [z.boss.id]))
    assert f.battle.monster.awakened and f.battle.monster.name =~ "Thức Tỉnh"

    # lần đầu (chưa hạ): giữ nguyên
    {%{ok: true}, f} = boss_fight(room, z.boss.id, Map.put(strong, :bosses, []))
    refute f.battle.monster[:awakened]

    # chưa chuyển sinh, cấp gần trùm: giữ nguyên
    {%{ok: true}, f} =
      boss_fight(room, z.boss.id, %{level: z.boss.level + 2, rebirths: 0, bosses: [z.boss.id]})

    refute f.battle.monster[:awakened]

    # quản trị tắt (mục tiêu 0)
    {:ok, _} = Adaptive.set(%{"boss_target" => 0})
    {%{ok: true}, f} = boss_fight(room, z.boss.id, Map.put(strong, :bosses, [z.boss.id]))
    refute f.battle.monster[:awakened]
  end

  test "chúa tể: người hạ quá nhanh gặp bản Thức Tỉnh (trần máu RULES.awaken.bosses.lord.hp_cap)" do
    room = CsScale.lord_room(1)
    kind = Maps.get(room).boss.monster
    strong = %{level: 50, rebirths: 1, stats: %{str: 3000, agi: 50, vit: 300, ene: 30}}
    {%{ok: true}, f} = boss_fight(room, kind, strong)
    m = f.battle.monster
    base = Engine.make_monster(CsScale.lord_spec(room, 1), false)
    cap = HacLong.Game.Data.rules().awaken.bosses.lord.hp_cap
    assert m.awakened and m.maxHp > base.maxHp and m.maxHp <= base.maxHp * cap + 1

    # DECISIONS "Chúa tể: trần máu Thức Tỉnh 20": người mạnh không còn bị trần 3 chặn
    assert m.maxHp > base.maxHp * 3

    {:ok, _} = Adaptive.set(%{"lord_target" => 0})
    {%{ok: true}, f} = boss_fight(room, kind, strong)
    refute f.battle.monster[:awakened]
  end

  test "quái lính đột kích ở vùng chính mạnh theo chuyển sinh người đánh" do
    map_id = "forest_1"
    map = Maps.get(map_id)
    r = HacLong.Raids.rule("white_wizard")

    fight = fn cs ->
      MapServer.clear_monsters(map_id)
      MapServer.raid(map_id, "white_wizard", [{r.minion.kind, 1, false}])
      [m] = Enum.filter(MapServer.snapshot(map_id).monsters, &(&1.kind == r.minion.kind))

      {{x, y}, dir} =
        Enum.find(
          [
            {{m.x, m.y + 1}, "up"},
            {{m.x, m.y - 1}, "down"},
            {{m.x + 1, m.y}, "left"},
            {{m.x - 1, m.y}, "right"}
          ],
          fn {{x, y}, _} -> Maps.walkable?(map, x, y) and Maps.portal_at(map, x, y) == nil end
        )

      uid = System.unique_integer([:positive])
      {_, p} = Commands.run(nil, %{"act" => "create", "name" => "Đột Kích", "cls" => "dk"})
      p = %{p | level: 30, pos: %{map: map_id, x: x, y: y}} |> Map.put(:rebirths, cs)
      World.enter(p, uid)
      {%{ok: true}, f} = World.move(p, uid, dir)
      MapServer.leave(map_id, uid)
      MapServer.clear_monsters(map_id)
      f.battle.monster
    end

    m0 = fight.(0)
    m5 = fight.(5)
    assert m5.maxHp > m0.maxHp * 2 and m5.atk > m0.atk and m5[:cs_level] == 5.0
  end

  # DECISIONS "Trùm bản đồ phụ cấp 40–50": trùm đứng ở Lò Nguyên Tố 2, Đỉnh Khổng Lồ 2, Vực Quỷ 2
  test "trùm bản đồ phụ cấp 40–50: là trùm, mạnh theo chuyển sinh, đánh lại Thức Tỉnh; hạ lần đầu được đồ, danh hiệu" do
    for {room, kind} <- [
          {"side_40", "sb_lo_chu"},
          {"side_45", "sb_vua_dinh_may"},
          {"side_50", "sb_quy_vuong"}
        ] do
      assert Maps.get(room).boss.monster == kind
      assert Data.side_monster(kind).side_boss
    end

    base = Engine.make_monster(Data.side_monster("sb_quy_vuong"), true)

    {%{ok: true}, f} =
      boss_fight("side_50", "sb_quy_vuong", %{level: 51, rebirths: 0, bosses: []})

    m = f.battle.monster
    assert m.boss and m.id == "sb_quy_vuong" and m.maxHp == base.maxHp
    refute m[:awakened]

    # chuyển sinh: mạnh lên như trùm vùng
    {%{ok: true}, f} =
      boss_fight("side_50", "sb_quy_vuong", %{level: 51, rebirths: 3, bosses: []})

    assert f.battle.monster.maxHp > base.maxHp

    # đã hạ, quá mạnh: Thức Tỉnh
    strong = %{
      level: 90,
      rebirths: 2,
      stats: %{str: 4000, agi: 50, vit: 300, ene: 30},
      bosses: ["sb_quy_vuong"]
    }

    {%{ok: true}, f} = boss_fight("side_50", "sb_quy_vuong", strong)
    assert f.battle.monster.awakened

    # hạ lần đầu: vào danh sách trùm đã hạ, chắc chắn một món đồ và Bí Kíp
    {%{ok: true}, f} =
      boss_fight("side_40", "sb_lo_chu", %{
        level: 60,
        rebirths: 0,
        bosses: [],
        stats: %{str: 4000, agi: 50, vit: 300, ene: 30}
      })

    f =
      Enum.reduce_while(1..60, f, fn _, q ->
        if q.battle.over,
          do: {:halt, q},
          else: {:cont, elem(Commands.run(q, %{"act" => "attack"}), 1)}
      end)

    assert f.battle.result == "win"
    assert "sb_lo_chu" in f.bosses
    assert (f.battle.reward[:gear] || []) != []
    assert f.battle.log |> Enum.any?(&(&1.text =~ "Lần đầu hạ Lò Chủ Nguyên Tố"))
    assert Map.get(f.inv, HacLong.Game.Mastery.rules().item, 0) >= 1
  end
end
