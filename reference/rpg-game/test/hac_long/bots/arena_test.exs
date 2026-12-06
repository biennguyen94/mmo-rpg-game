defmodule HacLong.Bots.ArenaTest do
  # DECISIONS "Bot vào Hỗn Chiến Thành, Công Thành Chiến", "Bang của bot"
  use HacLong.DataCase, async: false

  import Ecto.Query

  alias HacLong.{Bots, CastleSiege, ChaosCastle, Guilds, Repo}
  alias HacLong.Bots.Brain
  alias HacLong.Game.Engine

  setup do
    on_exit(fn ->
      ChaosCastle.finish_now()
      CastleSiege.finish_now()
    end)

    :ok
  end

  defp player(attrs) do
    {:ok, p} = Engine.new_player("Bot", "dk")
    Map.merge(p, Map.merge(%{level: 60, gold: 1_000_000, tutorial: nil}, attrs))
  end

  defp foe(id, x, y, attrs \\ %{}),
    do: Map.merge(%{id: id, x: x, y: y, level: 60, safe: false, duel: nil, tag: nil}, attrs)

  test "bang bot: lập các bang trong luật, chia đều bot, chạy lại không đổi" do
    uids = for i <- 1..5, do: Bots.ensure_account(90 + i)
    [{t1, g1, n1}, {t2, g2, n2}] = Bots.Guilds.ensure(uids)
    assert [t1, t2] == Enum.map(Bots.Guilds.list(), & &1.tag)
    assert n1 + n2 == 3 and abs(n1 - n2) <= 1

    count = fn gid ->
      Repo.one(from m in "guild_members", where: m.guild_id == ^gid, select: count())
    end

    # 2 bang chủ + 3 thành viên
    assert count.(g1) + count.(g2) == 5 and abs(count.(g1) - count.(g2)) <= 1
    assert Enum.all?(uids, &Guilds.member_of/1)
    assert %{role: "leader"} = Guilds.member_of(hd(uids))

    assert [{_, ^g1, 0}, {_, ^g2, 0}] = Bots.Guilds.ensure(uids)
  end

  test "bang bot: ký hiệu đã thuộc bang người thật thì bỏ bang đó" do
    {:ok, human} =
      HacLong.Accounts.register(%{
        "username" => "nguoi#{System.unique_integer([:positive])}",
        "password" => "matkhau1"
      })

    {:ok, p} = Engine.new_player("Người", "dk")
    tag = hd(Bots.Guilds.list()).tag

    {:ok, _, _} =
      Guilds.create(human.id, "Bang Người Thật", tag, %{p | gold: 10_000}, fn _ -> :ok end)

    uids = for i <- 1..3, do: Bots.ensure_account(80 + i)
    assert [{other, _, _}] = Bots.Guilds.ensure(uids)
    assert other != tag
    assert Guilds.member_of(human.id).tag == tag
  end

  test "Hỗn Chiến Thành đang cho vào: bot được chọn có vé thì vào, không thì mua; chưa mở thì thôi" do
    p = player(%{name: "x"})
    assert Brain.arena_job(p) == nil

    {:ok, _} = ChaosCastle.open_now()
    starts = ChaosCastle.status().starts_at
    name = Enum.find_value(1..200, &(Brain.cc_pick?("Bot #{&1}", starts) && "Bot #{&1}"))
    skip = Enum.find_value(1..200, &(not Brain.cc_pick?("Bot #{&1}", starts) && "Bot #{&1}"))

    assert {"tower", %{"act" => "cc_buy"}} = Brain.arena_job(%{p | name: name})

    assert {"tower", %{"act" => "cc_enter"}} =
             Brain.arena_job(%{p | name: name, inv: Map.put(p.inv, ChaosCastle.ticket(), 1)})

    assert Brain.arena_job(%{p | name: skip}) == nil
    assert Brain.arena_job(%{p | name: name, level: 1}) == nil

    # khoảng `join` phần bot được chọn
    picked = Enum.count(1..1000, &Brain.cc_pick?("B#{&1}", starts))
    assert_in_delta picked / 1000, HacLong.Game.Data.rules().bots.events.chaos_castle.join, 0.08
  end

  test "Công Thành Chiến: bang chủ / phó bang bot đăng ký lúc chưa đánh; đang đánh thì thành viên vào thành" do
    gid = 987_654
    leader = player(%{name: "Chủ", guild: %{id: gid, name: "B", tag: "BB", role: "leader"}})
    member = player(%{name: "Lính", guild: %{id: gid, name: "B", tag: "BB", role: "member"}})

    assert {"tower", %{"act" => "cs_register"}} = Brain.arena_job(leader)
    assert Brain.arena_job(member) == nil
    assert Brain.arena_job(%{leader | gold: 0}) == nil
    assert Brain.arena_job(%{leader | guild: nil}) == nil

    :ok = CastleSiege.start_now(true)
    assert {"tower", %{"act" => "cs_enter"}} = Brain.arena_job(member)
    assert Brain.arena_job(%{member | level: 1}) == nil
  end

  test "trong thành: người trong tầm thì đồ sát; Công Thành Chiến bỏ qua người cùng bang" do
    p = player(%{pos: %{map: ChaosCastle.map_id(), x: 10, y: 10}})
    snap = %{monsters: [], players: [foe(1, 10, 10), foe(2, 11, 10)]}
    assert {:slay, 2} = Brain.arena_fight(p, snap, 1, true)

    # được bảo vệ / đang đồ sát / dưới cấp đồ sát: không đánh
    for o <- [
          foe(2, 11, 10, %{safe: true}),
          foe(2, 11, 10, %{duel: %{}}),
          foe(2, 11, 10, %{level: 1})
        ] do
      refute match?({:slay, _}, Brain.arena_fight(p, %{snap | players: [o]}, 1, true))
    end

    g = %{id: 1, name: "B", tag: "AA", role: "member"}
    s = Map.merge(p, %{pos: %{map: CastleSiege.map_id(), x: 10, y: 10}, guild: g})
    same = %{snap | players: [foe(2, 11, 10, %{tag: "AA"})]}
    other = %{snap | players: [foe(2, 11, 10, %{tag: "ZZ"})]}
    refute match?({:slay, _}, Brain.arena_fight(s, same, 1, false))
    assert {:slay, 2} = Brain.arena_fight(s, other, 1, false)
  end

  test "trong thành: không ai trong tầm thì Hỗn Chiến Thành đánh quái, Công Thành Chiến đi tới Vương Miện" do
    p = player(%{pos: %{map: ChaosCastle.map_id(), x: 10, y: 10}})
    mon = %{id: 9, kind: "x", x: 11, y: 10, boss: false, busy: false}
    assert %{"act" => act} = Brain.arena_fight(p, %{monsters: [mon], players: []}, 1, true)
    assert act in ["engage", "move"]

    s =
      player(%{
        pos: %{map: CastleSiege.map_id(), x: 12, y: 16},
        guild: %{id: 1, name: "B", tag: "AA", role: "member"}
      })

    [cx, cy] = CastleSiege.rules().crown.at
    crown = %{id: 7, kind: CastleSiege.crown_kind(), x: cx, y: cy, boss: true, busy: false}
    assert %{"act" => "move"} = Brain.arena_fight(s, %{monsters: [crown], players: []}, 1, false)

    # Vương Miện trong tầm: đánh nó trước cả người bang khác trong tầm
    near = %{s | pos: %{s.pos | x: cx, y: cy + 1}}
    enemy = foe(2, cx + 1, cy + 1, %{tag: "ZZ"})

    assert %{"act" => "engage", "x" => ^cx, "y" => ^cy} =
             Brain.arena_fight(near, %{monsters: [crown], players: [enemy]}, 1, false)

    # có người đang đánh nó: vào đánh chung (máu chung, bang ra đòn cuối chiếm; DECISIONS "Công Thành Chiến tính điểm")
    busy = %{crown | busy: true}

    assert %{"act" => "engage", "x" => ^cx} =
             Brain.arena_fight(near, %{monsters: [busy], players: [enemy]}, 1, false)

    # DECISIONS "Công Thành Chiến: Vương Miện hiện thì ngưng đồ sát": Vương Miện đang hiện → không đồ sát, đi tới nó;
    # bang mình đang giữ vẫn đánh nó
    :ok = CastleSiege.start_now(true)
    far = %{s | pos: %{s.pos | x: cx + 6, y: cy + 8}}
    foe_near = foe(2, cx + 6, cy + 8, %{tag: "ZZ"})

    refute match?(
             {:slay, _},
             Brain.arena_fight(far, %{monsters: [crown], players: [foe_near]}, 1, false)
           )

    CastleSiege.defeated(1, :sys.get_state(CastleSiege).crown, s.guild)
    Process.sleep(50)

    assert %{"act" => "engage", "x" => ^cx} =
             Brain.arena_fight(near, %{monsters: [busy], players: []}, 1, false)

    # Vương Miện vừa bị hạ (chưa hiện lại): đồ sát người bang khác
    assert {:slay, 2} = Brain.arena_fight(near, %{monsters: [], players: [enemy]}, 1, false)
    CastleSiege.finish_now()
  end

  test "bản đồ thành: không rời (không về Làng mua bình), chưa đánh thì đứng chờ" do
    p = player(%{pos: %{map: ChaosCastle.map_id(), x: 10, y: 10}, inv: %{}})
    assert Brain.arena_map?(ChaosCastle.map_id()) and Brain.arena_map?(CastleSiege.map_id())
    refute Brain.arena_map?("village")
    assert Brain.decide(p, %{monsters: [], players: []}, %{uid: 1}) == nil
  end
end
