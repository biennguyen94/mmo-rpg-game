defmodule HacLongWeb.PolesTest do
  @moduledoc "Tứ Cực (DECISIONS \"Tứ Cực: canh cực\"): ghế chủ cực, thần thú, chuỗi thắng, khiên, lượt, thưởng, gia cố."
  use HacLongWeb.ChannelCase

  alias HacLong.{Accounts, Poles}
  alias HacLong.Game.{Characters, Commands}
  alias HacLongWeb.{ClientVersion, UserSocket}

  setup do
    # ghế về thần thú, bỏ chiếm đóng (test kết thúc Tiên nhân để lại cực bị chiếm đóng 24 giờ), quên lượt thưởng ngày
    # (thưởng theo ghế, 1 lần / ngày: test khác gọi `payout` trước thì ghế đã "trả hôm nay")
    clean = fn ->
      Poles.end_invasion()

      for d <- Poles.dirs() do
        Poles.admin_reset(d)
        Poles.update_seat(d, fn s -> %{s | occupied_until: nil, paid_on: nil} end)
      end
    end

    clean.()
    on_exit(clean)
    :ok
  end

  defp player(user, attrs) do
    name = "Tc #{System.unique_integer([:positive]) |> rem(100_000)}"
    {_, p} = Commands.run(nil, %{"act" => "create", "name" => name, "cls" => "dk"})
    {wing, attrs} = Map.pop(attrs, :wing)
    p = p |> Map.put(:tutorial, nil) |> Map.merge(attrs)
    p = if wing, do: with_wing(p, wing), else: p
    Characters.save!(user.id, p, "TEST")
    p
  end

  # mặc cánh Kiếm Sĩ bậc `tier` (Tứ Cực: bản đồ cực cần cánh cấp 3)
  defp with_wing(p, tier) do
    id = "wing_dk_#{tier}"
    p = HacLong.Game.Engine.add_item(%{p | level: max(p.level, 50)}, id)
    {_, p} = HacLong.Game.Engine.equip(p, id)
    assert HacLong.Game.Gear.wing_tier(p) == tier
    p
  end

  defp join(user) do
    {:ok, socket} = connect(UserSocket, %{"ticket" => Accounts.issue_ws_ticket(user)})
    {:ok, _reply, socket} = subscribe_and_join(socket, "game", %{"v" => ClientVersion.current()})
    socket
  end

  defp cmd(socket, payload) do
    ref = push(socket, "cmd", payload)
    assert_reply ref, :ok, reply

    if reply[:msg] == "Thao tác quá nhanh." do
      Process.sleep(100)
      cmd(socket, payload)
    else
      reply
    end
  end

  defp fight(socket, r, n \\ 200) do
    Enum.reduce_while(1..n, r, fn _, r ->
      if r.player.battle.over,
        do: {:halt, r},
        else: {:cont, cmd(socket, %{"act" => "attack"})}
    end)
  end

  defp who(uid, name, extra \\ %{}),
    do: Map.merge(%{uid: uid, account: uid, bot: false, name: name, rebirths: 2, wing: 3}, extra)

  defp pre(name),
    do: Commands.run(nil, %{"act" => "create", "name" => name, "cls" => "elf"}) |> elem(1)

  test "ghế trống: thắng thần thú một trận là lên; có chủ: thắng 5 trận liên tiếp, thua là chuỗi về 0; khiên; lượt mỗi ngày" do
    a = who(900_001, "Chủ A")
    assert {:ok, %{kind: :beast, ref: "beast"} = foe} = Poles.start(a, "dong")
    assert foe.name == "Thanh Long Hộ Cực"
    r = Poles.finish(a, "dong", "beast", "win", pre("Chủ A"))
    assert r.seized and r.reward.items["cuc_an_dong"] == Poles.rules().seize_chest.cuc_an
    assert Poles.held_by(900_001) == "dong"
    assert %{element: "lightning", dmg: dmg} = Poles.buff(900_001)
    assert dmg > 0

    # khiên: người vừa lên được miễn khiêu chiến
    b = who(900_002, "Người B")
    assert {:error, msg} = Poles.start(b, "dong")
    assert msg =~ "miễn khiêu chiến"

    # quản trị bỏ miễn (DECISIONS "Tứ Cực: quản trị"): khiêu chiến được ngay; cực trống thì báo lỗi
    assert Poles.admin_unshield("dong") == :ok
    assert Poles.state().seats["dong"].holder.shield_until == nil
    assert {:error, _} = Poles.admin_unshield("bac")

    # chủ cực không khiêu chiến cực khác (mỗi tài khoản một cực)
    assert {:error, m2} = Poles.start(a, "nam")
    assert m2 =~ "mỗi tài khoản chỉ giữ một cực"

    # chưa mặc cánh cấp 3 thì không được
    assert {:error, m3} = Poles.start(who(900_003, "Non", %{wing: 2}), "dong")
    assert m3 =~ "cánh cấp 3"

    # có chủ: đánh hình nhân; thắng 2, thua 1 → về 0
    {:ok, %{kind: :holder, ref: ref, snapshot: snap}} = Poles.start(b, "dong")
    assert snap.name == "Chủ A"
    assert %{seized: false} = Poles.finish(b, "dong", ref, "win", pre("Người B"))
    {:ok, _} = Poles.start(b, "dong")
    assert %{seized: false, msg: msg} = Poles.finish(b, "dong", ref, "win", pre("Người B"))
    assert msg =~ "2/5"
    {:ok, _} = Poles.start(b, "dong")
    assert %{seized: false} = Poles.finish(b, "dong", ref, "lose", pre("Người B"))
    v = Poles.view(900_002) |> Map.fetch!(:seats) |> Enum.find(&(&1.dir == "dong"))
    assert v.me.streak == 0 and v.me.tries_left == Poles.rules().tries_per_day - 3
    assert v.holder.defenses == 1

    # 5 trận liên tiếp → đoạt; bia ghi danh có Chủ A
    for _ <- 1..4 do
      {:ok, _} = Poles.start(b, "dong")
      assert %{seized: false} = Poles.finish(b, "dong", ref, "win", pre("Người B"))
    end

    {:ok, _} = Poles.start(b, "dong")
    assert %{seized: true} = Poles.finish(b, "dong", ref, "win", pre("Người B"))
    assert Poles.held_by(900_002) == "dong" and Poles.held_by(900_001) == nil
    assert [%{name: "Chủ A", reason: "lost"} | _] = Poles.history("dong")

    # đổi chủ giữa trận: trận cũ không tính
    assert %{seized: false, reward: nil} =
             Poles.finish(who(900_004, "Muộn"), "dong", ref, "win", pre("Muộn"))

    # hết lượt trong ngày
    Poles.update_seat("dong", fn s -> %{s | holder: %{s.holder | shield_until: 0}} end)
    c = who(900_005, "Người C")

    for _ <- 1..Poles.rules().tries_per_day do
      {:ok, _} = Poles.start(c, "dong")
      Poles.finish(c, "dong", "x", "lose", pre("Người C"))
    end

    assert {:error, m4} = Poles.start(c, "dong")
    assert m4 =~ "đủ #{Poles.rules().tries_per_day} lần"
  end

  test "thưởng ngày qua thư cho chủ cực người thật (Cực Ấn hình nhân thủ thắng dồn vào); bot không nhận; chiếm đóng chỉ cần 3 trận" do
    user = create_user()
    p = player(user, %{rebirths: 2})
    Poles.put_holder("nam", who(user.id, p.name), p)
    Poles.update_seat("nam", fn s -> %{s | holder: %{s.holder | shield_until: 0}} end)

    # hình nhân thủ thắng 2 trận
    x = who(900_010, "Kẻ Công")

    for _ <- 1..2 do
      {:ok, %{ref: ref}} = Poles.start(x, "nam")
      Poles.finish(x, "nam", ref, "lose", pre("Kẻ Công"))
    end

    Poles.payout()
    [mail | _] = HacLong.Mailbox.list(user.id)
    assert mail.subject =~ "Lộc Nam Cực"
    r = Poles.rules()
    assert mail.items["cuc_an_nam"] == r.daily.cuc_an + 2 * r.defense_cuc_an

    # vàng × theo chuyển sinh người nhận (DECISIONS "Cân bằng vàng: thưởng cố định theo chuyển sinh")
    assert Characters.rebirths(user.id) == 2
    assert mail.gold == HacLong.Game.Engine.cs_gold(r.daily.gold, 2)

    # bot giữ cực: không thư
    Poles.put_holder("tay", who(900_020, "Bot", %{bot: true}), pre("Bot"))
    Poles.payout()
    assert Poles.state().seats["tay"].paid_on == Poles.day()

    # chiếm đóng: chỉ cần occupied_streak trận
    Poles.update_seat("nam", fn s -> %{s | occupied_until: Poles.now_s() + 3600} end)
    {:ok, %{ref: ref}} = Poles.start(x, "nam")
    assert %{msg: msg} = Poles.finish(x, "nam", ref, "win", pre("Kẻ Công"))
    assert msg =~ "1/#{r.occupied_streak}"
  end

  test "khiêu chiến qua lệnh: cần Phân Thân Phù, đứng gần Đài Canh; trận luật đồ sát với thần thú; xong trận trả lại như cũ + thưởng" do
    user = create_user()
    stats = %{str: 600, agi: 200, vit: 400, ene: 50}

    player(user, %{
      level: 100,
      rebirths: 1,
      gold: 500_000,
      hp: 77,
      stats: stats,
      inv: %{"potion_s" => 2},
      wing: 3,
      pos: %{map: "dong_cuc", x: 17, y: 13}
    })

    socket = join(user)
    r = cmd(socket, %{"act" => "pole_view"})
    assert length(r.poles.seats) == 4

    r = cmd(socket, %{"act" => "pole_challenge"})
    refute r.ok
    assert r.msg =~ "Phân Thân Phù"

    r = cmd(socket, %{"act" => "pole_charm"})
    assert r.ok and r.player.inv["phan_than_phu"] == 1
    gold0 = r.player.gold

    r = cmd(socket, %{"act" => "pole_challenge"})
    assert r.ok
    m = r.player.battle.monster
    assert m.pvp == -1 and m.beast == "pole_dong" and m.name == "Thanh Long Hộ Cực"
    assert r.player.battle.encounter.pole.dir == "dong"

    r = fight(socket, r)
    b = r.player.battle
    assert b.over and b.encounter.pole.msg =~ "✦"
    # máu trở lại như trước trận
    assert r.player.hp == 77 and r.player.inv["potion_s"] == 2

    rr = Poles.rules()
    cs = &HacLong.Game.Engine.cs_gold(&1, r.player.rebirths)

    if b.result == "win" do
      assert r.player.gold == gold0 + cs.(rr.seize_chest.gold)
      assert r.player.inv["phan_than_phu"] == nil or r.player.inv["phan_than_phu"] == 0
      assert Poles.held_by(user.id) == "dong"

      # chủ cực gia cố một lần mỗi ngày
      cmd(socket, %{"act" => "leave"})
      assert cmd(socket, %{"act" => "pole_reinforce"}).ok
      refute cmd(socket, %{"act" => "pole_reinforce"}).ok
      assert cmd(socket, %{"act" => "pole_motto", "text" => "Qua được 5 lần đã!"}).ok
      seat = Poles.view(user.id).seats |> Enum.find(&(&1.dir == "dong"))
      assert seat.holder.motto == "Qua được 5 lần đã!" and seat.holder.mine
    else
      assert r.player.gold == gold0 + cs.(rr.lose_reward.gold)
      assert r.player.inv["phan_than_phu"] == 1
    end
  end

  # DECISIONS "Tứ Cực: Cực Ấn riêng từng cực"
  test "Cực Ấn riêng từng cực: Sứ Giả chỉ đổi ấn của cực mình, Ấn Tứ Tượng cần đủ 4 ấn, đổi ngọc, đổi Cực Ấn cũ" do
    user = create_user()

    player(user, %{
      inv: %{
        "cuc_an_bac" => 300,
        "cuc_an_dong" => 999,
        "cuc_an" => 50,
        "an_thanh_long" => 1,
        "an_chu_tuoc" => 1,
        "an_bach_ho" => 1
      },
      pos: %{map: "bac_cuc", x: 17, y: 13}
    })

    socket = join(user)

    # ấn của cực khác không đổi ở đây; Cực Ấn Đông không dùng được ở Bắc Cực
    refute cmd(socket, %{"act" => "pole_shop", "id" => "an_thanh_long"}).ok
    refute cmd(socket, %{"act" => "pole_shop", "id" => "an_tu_tuong"}).ok

    r = cmd(socket, %{"act" => "pole_shop", "id" => "an_huyen_vu"})
    assert r.ok and r.player.inv["an_huyen_vu"] == 1 and r.player.inv["cuc_an_bac"] == 240
    assert r.player.inv["cuc_an_dong"] == 999

    r = cmd(socket, %{"act" => "pole_shop", "id" => "an_tu_tuong"})
    assert r.ok and "an_tu_tuong" in r.player.achievements
    assert r.player.inv["cuc_an_bac"] == 140

    # ngọc: đổi nhiều lần, n món mỗi lần
    bless = Enum.find(Poles.rules().shop, &(&1.id == "jewel_bless")).cost
    r = cmd(socket, %{"act" => "pole_shop", "id" => "jewel_bless", "n" => 10})

    assert r.ok and r.player.inv["jewel_bless"] >= 10 and
             r.player.inv["cuc_an_bac"] == 140 - 10 * bless

    # Cực Ấn cũ đổi 1:1 sang Cực Ấn cực đang đứng
    r = cmd(socket, %{"act" => "pole_convert"})

    assert r.ok and r.player.inv["cuc_an_bac"] == 140 - 10 * bless + 50 and
             (r.player.inv["cuc_an"] || 0) == 0

    r = cmd(socket, %{"act" => "title_set", "id" => "an_tu_tuong"})
    assert r.player.title == "an_tu_tuong"
  end

  test "Tiên nhân: các cực có chủ bị xâm chiếm theo đợt rồi Tiên Tôn; hạ hết thì Linh Khí +1, cả hướng + kinh nghiệm; hết giờ chưa xong thì chiếm đóng" do
    alias HacLong.World.MapServer
    r = Poles.inv_rules()
    user = create_user()
    p = player(user, %{rebirths: 2})
    Poles.put_holder("dong", who(user.id, p.name), p)
    Poles.put_holder("nam", who(900_031, "Chủ Nam", %{bot: true}), pre("Chủ Nam"))
    for m <- ~w(dong_cuc nam_cuc), do: MapServer.clear_monsters(m)

    Poles.start_invasion()
    iv = Poles.invasion()
    assert iv.active and Map.keys(iv.dirs) |> Enum.sort() == ~w(dong nam)

    # bot đọc nhanh danh sách cực đang bị đánh (DECISIONS "Tứ Cực: bot đi Tiên nhân")
    assert Enum.sort(Poles.tien_maps()) == ~w(dong_cuc nam_cuc)
    tien = fn m -> MapServer.snapshot(m).monsters |> Enum.filter(&(&1.tien != nil)) end
    assert length(tien.("dong_cuc")) == hd(r.waves)

    assert Enum.all?(
             tien.("dong_cuc"),
             &(&1.kind == "tien_earth" and &1.name == "Thạch Tiên Nhân")
           )

    # hạ hết từng đợt (giả MapServer báo còn 0 con) → đợt sau → Tiên Tôn
    for w <- 1..length(r.waves) do
      Poles.tien_killed("dong", user.id, p.name, false, 0)
      Process.sleep(30)
      iv = Poles.invasion()
      assert iv.dirs["dong"].wave == w + 1
    end

    assert Enum.any?(tien.("dong_cuc"), &(&1.kind == "tien_ton_earth" and &1.boss))

    # DECISIONS "Tứ Cực: Tiên Tôn mạnh theo CS": người CS 99 đánh thì Tiên Tôn vẫn mạnh hơn hẳn lính (trước đây trùm chỉ
    # tăng theo chuyển sinh tới mốc 10, lính tăng mãi)
    # quái trên bản đồ đi lại: ô nhắm có thể vừa có con khác bước vào (lính thay Tiên Tôn) → thử lại tới khi đúng loại
    fight = fn kind ->
      # (quái tinh anh được cộng chỉ số: bỏ qua, thử con / lần khác)
      # lính có thể đứng chồng ô với Tiên Tôn (nhắm ô đó luôn trúng lính): trúng lính khi đang nhắm Tiên Tôn thì hạ con lính đó
      Enum.reduce_while(1..40, nil, fn _, _ ->
        m = Enum.find(tien.("dong_cuc"), &(&1.kind == kind))
        hero = %{p | rebirths: 99, battle: nil, pos: %{map: "dong_cuc", x: m.x - 1, y: m.y}}
        {r, h} = HacLong.World.engage(hero, user.id, m.x, m.y, true)
        assert r.ok, inspect(r)
        mon = h.battle.monster
        mid = h.battle.encounter.mid

        if mon.id == "tien_earth" and kind != "tien_earth",
          do: HacLong.World.MapServer.defeat("dong_cuc", user.id, mid),
          else: HacLong.World.MapServer.release("dong_cuc", user.id, mid)

        if mon.id == kind and mon[:elite] != true, do: {:halt, mon}, else: {:cont, mon}
      end)
    end

    minion = fight.("tien_earth")
    boss = fight.("tien_ton_earth")

    assert minion.id == "tien_earth" and boss.id == "tien_ton_earth"

    assert boss.maxHp > 4 * minion.maxHp and boss.atk > 2 * minion.atk,
           inspect(
             {Map.take(boss, [:maxHp, :atk, :elite, :id]),
              Map.take(minion, [:maxHp, :atk, :elite, :id])}
           )

    # DECISIONS "Tứ Cực: quản trị chỉnh sức Tiên nhân": hệ số quản trị nhân máu / công / thủ Tiên Tôn khi vào trận
    {:ok, _} =
      HacLong.FightStyles.set(%{"params" => %{"tien.boss_hp" => 2, "tien.boss_def" => 3}})

    boss2 = fight.("tien_ton_earth")
    HacLong.FightStyles.reset()
    assert_in_delta boss2.maxHp, 2 * boss.maxHp, 2
    assert_in_delta boss2.def, 3 * boss.def, 3
    assert boss2.atk == boss.atk

    # DECISIONS "Kiểu đánh chung": Tiên Tôn kiểu phòng sự kiện — người không cùng tổ đội vào đánh chung, chung máu, người vào
    # sau cộng máu (có trần), quái theo mốc chuyển sinh cao nhất; gục thì ai gây sát thương cũng được điểm góp sức
    alias HacLong.{FightStyles, Party, World}
    tb = Enum.find(tien.("dong_cuc"), &(&1.kind == "tien_ton_earth"))
    a = %{p | rebirths: 2, battle: nil, pos: %{map: "dong_cuc", x: tb.x - 1, y: tb.y}}
    {r1, a2} = World.engage(a, user.id, tb.x, tb.y, true)
    assert r1.ok, inspect(r1)
    key = a2.battle.encounter.shared
    f1 = Party.fight(key)
    assert f1.style == "room" and f1.n == 1 and f1.k == 2

    u2 = create_user()
    p2 = player(u2, %{rebirths: 5})
    b = %{p2 | battle: nil, pos: %{map: "dong_cuc", x: tb.x + 1, y: tb.y}}
    {r2, b2} = World.engage(b, u2.id, tb.x, tb.y, true)
    assert r2.ok and r2.msg =~ "đánh chung", inspect(r2)
    f2 = Party.fight(key)
    assert f2.n == 2 and f2.k == 5 and f2.max > f1.max
    assert f2.max <= round(f1.max * FightStyles.get("room.cap_mult"))
    assert b2.battle.monster.maxHp == f2.max

    # một mình: người thứ ba không vào được
    {:ok, _} = FightStyles.set(%{"events" => %{"tien_ton" => "solo"}})
    u3 = create_user()
    p3 = player(u3, %{rebirths: 1})

    {r3, _} =
      World.engage(
        %{p3 | battle: nil, pos: %{map: "dong_cuc", x: tb.x, y: tb.y - 1}},
        u3.id,
        tb.x,
        tb.y,
        true
      )

    refute r3.ok
    FightStyles.reset()

    # gục: cả hai người gây sát thương được điểm góp sức theo phần sát thương
    Party.hit(key, user.id, div(f2.hp, 3))
    {:killed, 2} = Party.hit(key, u2.id, f2.hp)
    Process.sleep(50)
    names = Poles.invasion().top["dong"] |> Enum.map(& &1.name)
    assert p.name in names and p2.name in names
    HacLong.World.MapServer.release("dong_cuc", user.id, a2.battle.encounter.mid)
    Poles.tien_killed("dong", user.id, p.name, true, 0)
    Process.sleep(30)
    assert Poles.invasion().dirs["dong"].status == "won"
    seat = Poles.state().seats["dong"]
    assert seat.linh_khi == 1 and Poles.dir_xp(HacLong.World.Maps.get("realm_03")) == r.exp_pct
    assert Poles.dir_xp(HacLong.World.Maps.get("camp_1")) == r.exp_pct
    assert Poles.dir_xp(HacLong.World.Maps.get("realm_01")) == 0
    assert Enum.any?(HacLong.Mailbox.list(user.id), &(&1.subject =~ "Giữ vững Đông Cực"))

    # Nam chưa xong: hết giờ → chiếm đóng, Tiên nhân còn lại biến mất
    Poles.end_invasion()
    refute Poles.invasion().active
    assert Poles.tien_maps() == []
    assert Poles.occupied?(Poles.state().seats["nam"])
    assert tien.("nam_cuc") == []
    v = Poles.view(user.id).seats |> Enum.find(&(&1.dir == "nam"))
    assert v.occupied_s > 0 and v.need == Poles.rules().occupied_streak
    Poles.update_seat("nam", fn s -> %{s | occupied_until: nil} end)
    Poles.update_seat("dong", fn s -> Map.merge(s, %{linh_khi: 0, exp_until: nil}) end)
  end

  test "lịch Tiên nhân: lần sau rơi đúng thứ, giờ (giờ VN); có trong Menu Sự kiện kèm hướng dẫn" do
    r = Poles.inv_rules()
    # thứ hai 2026-11-30 00:00 giờ VN
    mon = DateTime.to_unix(~U[2026-11-29 17:00:00Z])
    nxt = Poles.next_invasion(mon, r)
    local = DateTime.from_unix!(nxt + 7 * 3600)
    assert Date.day_of_week(DateTime.to_date(local)) == hd(r.days)
    assert {local.hour, local.minute} == {r.hour, r.minute}
    assert Enum.any?(HacLong.AdminTools.events(), &(&1.id == "tien_nhan"))
    assert %{title: t, lines: [_ | _]} = HacLong.EventGuide.guide("tien_nhan")
    assert t =~ "Tiên nhân"
  end

  test "Tranh Bá: hình nhân các chủ cực đánh vòng tròn; vô địch có danh hiệu; bang giữ 3 cực được Tứ Tượng hội tụ" do
    alias HacLong.Game.Training
    assert {:error, _} = Poles.run_tranh_ba()

    for {d, cls, i} <- [{"dong", "dk", 1}, {"nam", "dw", 2}, {"tay", "elf", 3}] do
      p = Training.dummy(cls, 2, "typical") |> Map.put(:guild, %{id: 4242, tag: "TT"})
      Poles.put_holder(d, who(900_100 + i, "Hn #{cls}", %{bot: true}), %{p | name: "Hn #{cls}"})
    end

    res = Poles.run_tranh_ba()
    assert length(res.table) == 3 and length(res.matches) == 3
    r = Poles.rules().tranh_ba
    assert Enum.all?(res.matches, &(&1.wa + &1.wb + &1.dr == 2 * r.rounds))

    # mỗi hình nhân đấu 2 người, mỗi cặp 2 × rounds trận: thắng + thua + hòa = 4 × rounds
    assert Enum.all?(res.table, &(&1.wins + &1.losses + &1.draws == 4 * r.rounds))
    c = res.champion
    assert Poles.champion?(c.uid) and c.until > Poles.now_s()
    assert hd(res.table).wins >= List.last(res.table).wins
    assert Poles.guild_bonus(4242) == Poles.rules().guild.xp
    assert Poles.guild_bonus(1) == 0
    assert Enum.any?(HacLong.AdminTools.events(), &(&1.id == "tranh_ba"))
    assert %{lines: [_ | _]} = HacLong.EventGuide.guide("tranh_ba")
  end

  test "bản đồ cực cần cánh cấp 3 (đi cổng, dịch chuyển); trong cực không tháo / đổi xuống cánh thấp hơn" do
    alias HacLong.World
    user = create_user()
    p = player(user, %{level: 60, gold: 100_000, wing: 2, pos: %{map: "realm_05", x: 24, y: 8}})
    uid = user.id

    assert {%{ok: false, msg: msg}, _} = World.travel(p, uid, "dong_cuc")
    assert msg =~ "cánh cấp 3"
    refute World.can_travel?(p, HacLong.World.Maps.get("dong_cuc"))
    assert World.can_travel?(p, HacLong.World.Maps.get("realm_10"))
    World.enter(p, uid)
    assert {%{ok: false, msg: m2}, _} = World.move(p, uid, "right")
    assert m2 =~ "cánh cấp 3"

    p3 = with_wing(p, 3)
    assert {%{ok: true}, q} = World.move(p3, uid, "right")
    assert q.pos.map == "dong_cuc"
    HacLong.World.MapServer.leave("realm_05", uid)
    HacLong.World.MapServer.leave("dong_cuc", uid)

    # trong cực: không tháo cánh, không đổi xuống cánh bậc 2; ra khỏi cực thì tháo được
    {r, q2} = Commands.run(q, %{"act" => "unequip", "slot" => "wing"})

    assert r.ok == false and r.msg =~ "không được tháo cánh" and
             HacLong.Game.Gear.wing_tier(q2) == 3

    q = HacLong.Game.Engine.add_item(q, "wing_dk_2")
    {r, q3} = Commands.run(q, %{"act" => "equip", "id" => "wing_dk_2"})
    assert r.ok == false and HacLong.Game.Gear.wing_tier(q3) == 3

    {r, q4} =
      Commands.run(%{q | pos: %{map: "village", x: 12, y: 8}}, %{
        "act" => "unequip",
        "slot" => "wing"
      })

    assert r.ok and HacLong.Game.Gear.wing_tier(q4) == 0
  end

  # DECISIONS "Tứ Cực: bot tranh cực theo giờ"
  test "giờ tranh cực: bot đủ điều kiện (cánh, chuyển sinh) lên đài đánh liền một chuỗi; bot không cánh bỏ qua" do
    import Ecto.Query

    mk = fn attrs ->
      u = create_user()

      HacLong.Repo.update_all(from(x in HacLong.Accounts.User, where: x.id == ^u.id),
        set: [role: "bot"]
      )

      player(u, attrs)
      u
    end

    strong = mk.(%{wing: 3, rebirths: 3, level: 100})
    _weak = mk.(%{rebirths: 3, level: 100})
    # bot được gọi đi tới Đài Canh (chưa đánh); tới nơi mới khiêu chiến
    %{sent: 1, bots: 1} = Poles.run_bot_wave(1)
    sname = HacLong.Game.Characters.load(strong.id).name
    assert %{map: pmap, done: false} = Poles.wave_visits()[sname]

    # Brain: chưa ở bản đồ cực thì đi tới (bay / đi cổng); đứng cạnh hình nhân thì báo tới nơi
    bp = HacLong.Game.Characters.load(strong.id)
    bd = HacLong.Game.Engine.derived(bp)
    bp = %{bp | hp: bd.maxHp}
    opts = %{pole_wave: Poles.wave_visits()}

    assert %{"act" => "travel", "to" => ^pmap} =
             HacLong.Bots.Brain.pole_wave_job(%{bp | gold: 10_000}, bd, nil, opts)

    # ít vàng: đi bộ qua cổng
    assert %{"act" => "move"} = HacLong.Bots.Brain.pole_wave_job(%{bp | gold: 0}, bd, nil, opts)

    {gx, gy} = Enum.find(HacLong.World.Maps.get(pmap).npcs, &(&1.role == "pole_guard")).at
    at = %{bp | pos: %{map: pmap, x: gx + 1, y: gy}}
    assert HacLong.Bots.Brain.pole_wave_job(at, bd, nil, opts) == :stay
    assert Poles.wave_visits()[sname].done
    # gọi lần nữa không đánh thêm
    assert Poles.bot_arrived(sname) == 0

    n =
      Enum.sum(
        for d <- Poles.dirs(), do: (Poles.state().seats[d].streaks[strong.id] || %{})[:tries] || 0
      )

    assert n >= 1 or Poles.held_by(strong.id) != nil
    st = Poles.state()

    # bot mạnh đã khiêu chiến đúng một cực (lượt trong ngày tính ở chuỗi của bot đó)
    tried =
      for d <- Poles.dirs(),
          ((st.seats[d].streaks[strong.id] || %{})[:tries] || 0) > 0,
          do: d

    # đánh một cực: còn chuỗi ở cực đó, hoặc đã đoạt cực (đoạt thì chuỗi mọi người xóa)
    assert length(tried) == 1 or Poles.held_by(strong.id) != nil
    assert n <= Poles.rules().tries_per_day
  end

  test "bot giữ cực: cấp tối đa thì tới cực cập nhật hình nhân trước khi chuyển sinh; Tiên nhân xâm chiếm thì bot được gọi online, chưa thoát" do
    alias HacLong.Bots.{Bot, Brain}
    {_, p0} = Commands.run(nil, %{"act" => "create", "name" => "Bot Giữ Cực", "cls" => "dk"})
    Poles.put_holder("dong", who(900_041, p0.name, %{bot: true}), p0)
    assert %{level: 1, rebirths: 0} = Poles.effigy_of(900_041)
    assert Poles.effigy_of(900_042) == nil

    top = with_wing(%{p0 | level: HacLong.Game.Engine.max_level(), gold: 1_000_000}, 3)
    opts = %{uid: 900_041}
    # chưa ở cực: đi tới (dịch chuyển / cổng); ở cực: cập nhật hình nhân
    assert %{"act" => "travel", "to" => "dong_cuc"} = Brain.effigy_job(top, opts)
    here = %{top | pos: %{map: "dong_cuc", x: 5, y: 5}}
    assert Brain.effigy_job(here, opts) == %{"act" => "pole_refresh"}
    {:ok, _} = Poles.refresh(900_041, top)
    assert Poles.effigy_of(900_041).level == top.level

    # hình nhân đã theo mình: thôi, đi chuyển sinh như thường; bot không giữ cực: không có việc này
    assert Brain.effigy_job(here, opts) == nil
    assert Brain.effigy_job(here, %{uid: 900_042}) == nil

    # Tiên nhân xâm chiếm: gọi bot online (offline thì vào), đang online thì chưa thoát
    refute Poles.bots_call?()
    Poles.start_invasion()
    assert Poles.bots_call?()
    refute Bot.leave_ok?(%{here | battle: nil}, 900_041)
    Poles.end_invasion()
    refute Poles.bots_call?()
  end

  test "bot cấp tối đa chưa giữ cực: trước khi chuyển sinh xin lên đài một lần mỗi ngày (ghế thần thú trước, bỏ ghế có khiên), rồi đi tới Đài Canh" do
    alias HacLong.Bots.Brain
    {_, b} = Commands.run(nil, %{"act" => "create", "name" => "Bot Tranh Cực", "cls" => "dk"})

    top =
      with_wing(%{b | level: HacLong.Game.Engine.max_level(), rebirths: 1, gold: 1_000_000}, 3)

    d = HacLong.Game.Engine.derived(top)
    top = %{top | hp: d.maxHp}

    # ghế Đông có chủ đang có khiên: bỏ; các ghế thần thú: chọn ghế thần thú
    Poles.put_holder("dong", who(900_061, "Chủ Đông"), pre("Chủ Đông"))
    opts = %{uid: 900_062, pole_wave: Poles.wave_visits()}

    assert %{"act" => "travel", "to" => to} = Brain.contest_job(top, d, nil, opts)
    assert %{dir: dir} = Poles.wave_visits()["Bot Tranh Cực"]
    assert dir != "dong" and Poles.state().seats[dir].holder == nil
    assert to == Poles.info(dir).map

    # mỗi ngày một lần; bot giữ cực, chưa chuyển sinh: không xin
    assert Poles.volunteer(900_062, "Bot Tranh Cực") == :no
    assert Brain.contest_job(top, d, nil, %{uid: 900_061}) == nil
    assert Brain.contest_job(%{top | rebirths: 0}, d, nil, %{uid: 900_063}) == nil
  end

  test "Tiên nhân xâm chiếm: bot giữ cực tới cực mình trước, cực mình đẩy lùi xong thì sang giúp cực khác; bot khác giúp mọi cực" do
    alias HacLong.Bots.Brain
    {_, b} = Commands.run(nil, %{"act" => "create", "name" => "Bot Chủ Nam", "cls" => "dk"})
    p = with_wing(%{b | level: 80, rebirths: 2, gold: 1_000_000}, 3)
    d = HacLong.Game.Engine.derived(p)
    p = %{p | hp: d.maxHp}
    Poles.put_holder("nam", who(900_071, p.name, %{bot: true}), p)
    tien = ~w(dong_cuc nam_cuc tay_cuc)

    # chủ Nam: luôn tới Nam Cực (bot khác chia theo tên)
    assert %{"act" => "travel", "to" => "nam_cuc"} =
             Brain.tien_job(p, d, nil, %{tien: tien, uid: 900_071})

    # Nam Cực đã đẩy lùi: sang giúp cực khác đang bị đánh
    assert %{"act" => "travel", "to" => help} =
             Brain.tien_job(p, d, nil, %{tien: ~w(dong_cuc tay_cuc), uid: 900_071})

    assert help in ~w(dong_cuc tay_cuc)
    # bot không giữ cực: vẫn tới một cực đang bị đánh
    assert %{"act" => "travel", "to" => to} =
             Brain.tien_job(p, d, nil, %{tien: ~w(dong_cuc tay_cuc), uid: 900_072})

    assert to in ~w(dong_cuc tay_cuc)
  end

  test "Tiên nhân được ưu tiên: bot chủ cực ở Làng (có vàng, ngọc để rèn, cấp tối đa sắp chuyển sinh) đi thẳng tới cực" do
    alias HacLong.Bots.Brain
    alias HacLong.Game.Engine
    {_, b} = Commands.run(nil, %{"act" => "create", "name" => "Bot Chủ Tây", "cls" => "dk"})

    p =
      with_wing(%{b | level: Engine.max_level(), rebirths: 2, gold: 5_000_000}, 3)
      |> Engine.add_item("jewel_bless", 30)
      |> Engine.add_item("jewel_soul", 30)
      |> Engine.add_item("potion_l", 5)

    d = Engine.derived(p)
    p = %{p | hp: d.maxHp, pos: %{map: "village", x: 15, y: 14}}
    Poles.put_holder("tay", who(900_081, p.name, %{bot: true}), p)

    opts = %{uid: 900_081, tien: ~w(dong_cuc tay_cuc), pole_wave: %{}}
    assert Brain.invasion_for?(p, opts)
    assert %{"act" => "travel", "to" => "tay_cuc"} = Brain.decide(p, nil, opts)

    # máu thấp: hồi trước rồi mới đi (không lao vào chết)
    low = %{p | hp: round(d.maxHp * 0.2)}
    refute match?(%{"act" => "travel", "to" => "tay_cuc"}, Brain.decide(low, nil, opts))

    # không có Tiên nhân: làm việc thường (không đi cực)
    refute match?(
             %{"act" => "travel", "to" => "tay_cuc"},
             Brain.decide(p, nil, %{opts | tien: []})
           )
  end

  test "chủ cực mượn sức hình nhân lúc Tiên nhân (ở cực bất kỳ): chỉ số hình nhân, khóa đổi đồ, lưu bản thật; rời cực / hết Tiên nhân thì trả" do
    alias HacLong.Game.Effigy
    user = create_user()

    # hình nhân Đông Cực dựng lúc cấp 100, CS 3; giờ chủ cực đã chuyển sinh, cấp thấp (50: mặc được cánh)
    weak =
      player(user, %{
        level: 5,
        rebirths: 4,
        gold: 1000,
        stats: %{str: 30, agi: 20, vit: 25, ene: 10},
        wing: 3,
        pos: %{map: "tay_cuc", x: 10, y: 10}
      })

    strong = %{weak | level: 100, rebirths: 3, stats: %{str: 900, agi: 300, vit: 600, ene: 50}}
    Poles.put_holder("dong", who(user.id, weak.name, %{rebirths: 3}), strong)
    socket = join(user)

    # chưa có Tiên nhân: chưa mượn được
    r = cmd(socket, %{"act" => "pole_borrow"})
    refute r.ok and r.msg =~ "Tiên nhân"

    Poles.start_invasion()

    # ở Tây Cực (không phải cực mình) vẫn mượn được sức hình nhân Đông Cực
    r = cmd(socket, %{"act" => "pole_borrow"})
    assert r.ok, inspect(r)
    assert r.player.level == 100 and r.player.rebirths == 3 and r.player.effigy_swap.dir == "dong"

    assert HacLong.Game.Engine.derived(r.player).maxHp >
             HacLong.Game.Engine.derived(weak).maxHp * 3

    # khóa đổi đồ / chuyển sinh / cập nhật hình nhân; database vẫn là bản thật
    for act <- ~w(unequip rebirth pole_refresh alloc) do
      r2 = cmd(socket, %{"act" => act, "slot" => "weapon"})
      refute r2.ok
      assert r2.msg =~ "mượn sức hình nhân"
    end

    saved = Characters.load(user.id)
    assert saved.level == weak.level and saved.rebirths == 4

    # kinh nghiệm kiếm được lúc mượn: cộng cho nhân vật thật khi trả
    gained = HacLong.Game.Engine.gain_xp(r.player, 50) |> elem(1)
    back = Effigy.real(gained)
    assert back.level == weak.level and back.rebirths == 4 and back.stats == weak.stats
    assert back.xp + back.level * 0 >= weak.xp

    # trả sức tay ở Sứ Giả
    r = cmd(socket, %{"act" => "pole_unborrow"})
    assert r.ok and r.player.level == weak.level and r.player[:effigy_swap] == nil

    # mượn lại rồi hết Tiên nhân: tự trả
    assert cmd(socket, %{"act" => "pole_borrow"}).ok
    Poles.end_invasion()
    Process.sleep(150)
    r = cmd(socket, %{"act" => "pole_view"})
    assert r.player.level == weak.level and r.player[:effigy_swap] == nil
    # người không giữ cực: không mượn được
    other = create_user()
    player(other, %{level: 50, wing: 3, pos: %{map: "dong_cuc", x: 10, y: 10}})
    Poles.start_invasion()
    r = cmd(join(other), %{"act" => "pole_borrow"})
    refute r.ok and r.msg =~ "chủ cực"
    Poles.end_invasion()
  end

  test "mượn / trả sức hình nhân (hàm thuần): đồ đang mặc đổi theo hình nhân, đồ nhặt thêm giữ lại, máu giữ tỉ lệ" do
    alias HacLong.Game.{Effigy, Engine}
    {_, a} = Commands.run(nil, %{"act" => "create", "name" => "Mượn Sức", "cls" => "dk"})
    a = with_wing(a, 3)
    snap = %{a | level: 100, rebirths: 2, stats: %{str: 800, agi: 200, vit: 500, ene: 40}}
    me = %{a | level: 3, rebirths: 3}
    me = %{me | hp: div(Engine.derived(me).maxHp, 2)}
    b = Effigy.borrow(me, snap, "nam")
    assert b.level == 100 and Effigy.dir(b) == "nam"
    assert_in_delta b.hp / Engine.derived(b).maxHp, 0.5, 0.02

    # nhặt thêm một món trong lúc mượn: trả sức vẫn còn
    extra = %{uid: "#NEWDROP1", base: "item_1_0", bonus: %{}, rarity: 0}
    back = Effigy.real(%{b | gear: b.gear ++ [extra]})
    assert back.level == 3 and back.rebirths == 3 and back.equip == me.equip
    assert Enum.any?(back.gear, &(&1.uid == "#NEWDROP1"))
    assert length(back.gear) == length(me.gear) + 1
    assert_in_delta back.hp / Engine.derived(back).maxHp, 0.5, 0.02
  end

  test "bot chủ cực lúc Tiên nhân: ở bản đồ cực mà hình nhân mạnh hơn thì mượn sức; đang mượn chỉ hồi máu / đánh Tiên nhân" do
    alias HacLong.Bots.Brain
    alias HacLong.Game.{Effigy, Engine}
    {_, b} = Commands.run(nil, %{"act" => "create", "name" => "Bot Mượn Sức", "cls" => "dk"})

    p =
      with_wing(%{b | level: 60, rebirths: 2, gold: 100_000}, 3) |> Engine.add_item("potion_l", 5)

    snap = %{p | level: 100, rebirths: 4}
    Poles.put_holder("bac", who(900_091, p.name, %{bot: true, rebirths: 4}), snap)
    d = Engine.derived(p)
    here = %{p | hp: d.maxHp, pos: %{map: "bac_cuc", x: 10, y: 10}}
    opts = %{uid: 900_091, tien: ~w(bac_cuc), pole_wave: %{}}

    # ở cực mình, hình nhân mạnh hơn: mượn sức
    assert Brain.decide(here, nil, opts) == %{"act" => "pole_borrow"}
    # chưa ở cực: đi tới trước
    assert %{"act" => "travel", "to" => "bac_cuc"} =
             Brain.decide(%{here | pos: %{map: "village", x: 15, y: 14}}, nil, opts)

    # hình nhân không mạnh hơn: không mượn
    Poles.put_holder("bac", who(900_091, p.name, %{bot: true}), %{p | level: 50, rebirths: 1})
    refute Brain.decide(here, nil, opts) == %{"act" => "pole_borrow"}

    # đang mượn: có điểm chưa cộng / đồ tốt hơn trong túi cũng không làm (lệnh bị khóa), chỉ đánh Tiên nhân / hồi máu
    on = Effigy.borrow(%{here | points: 10}, snap, "bac")
    cmd = Brain.decide(on, nil, opts)
    refute cmd && cmd["act"] in HacLong.Game.Session.effigy_locked()
    refute match?(%{"act" => "alloc"}, cmd)
    low = %{on | hp: 1}
    assert %{"act" => "use"} = Brain.decide(low, nil, opts)
    # hết Tiên nhân mà còn mượn (lúc đó đang trận): tự trả
    assert Brain.decide(on, nil, %{opts | tien: []}) == %{"act" => "pole_unborrow"}
  end

  test "quản trị kiểm tra mượn sức hình nhân: danh sách người đang mượn (sức đang dùng / thật), buộc trả sức kể cả đang trận" do
    alias HacLong.Game.Session
    user = create_user()
    weak = player(user, %{level: 50, rebirths: 4, wing: 3, pos: %{map: "nam_cuc", x: 10, y: 10}})

    Poles.put_holder("dong", who(user.id, weak.name, %{rebirths: 6}), %{
      weak
      | level: 100,
        rebirths: 6
    })

    socket = join(user)
    Poles.start_invasion()
    assert cmd(socket, %{"act" => "pole_borrow"}).ok

    assert [row] = Enum.filter(Session.effigy_list(), &(&1.uid == user.id))
    assert row.dir == "dong" and row.level == 100 and row.rebirths == 6
    assert row.real_level == 50 and row.real_rebirths == 4 and row.stale == nil and not row.bot

    # đang trận vẫn trả được (ca kẹt)
    [{pid, _}] = Registry.lookup(HacLong.Game.Registry, user.id)
    :sys.replace_state(pid, fn st -> put_in(st.player.battle, %{over: false}) end)
    assert Session.effigy_force(user.id) == :ok
    assert Enum.all?(Session.effigy_list(), &(&1.uid != user.id))
    p = :sys.get_state(pid).player
    assert p.level == 50 and p.rebirths == 4 and p[:effigy_swap] == nil
    assert Session.effigy_force(user.id) == :none
    :sys.replace_state(pid, fn st -> put_in(st.player.battle, nil) end)
  end

  test "đồ sát kẹt (trận đã mất ở Slay mà nhân vật vẫn đang trận): hỏi lại / gỡ kẹt thì thoát trận, không mất gì; mượn sức không chặn chốt trận" do
    alias HacLong.Game.Session
    user = create_user()
    p0 = player(user, %{level: 60, gold: 5000, pos: %{map: "nam_cuc", x: 10, y: 10}})
    socket = join(user)
    [{pid, _}] = Registry.lookup(HacLong.Game.Registry, user.id)

    stuck = fn ->
      :sys.replace_state(pid, fn st ->
        b = %{
          over: false,
          log: [],
          monster: %{name: "Thu Hà", hp: 0, maxHp: 100, pvp: true},
          encounter: %{slay: 987_654, foe: 900_099, mine: false, until: nil}
        }

        put_in(st.player.battle, b)
      end)
    end

    # client hỏi lại: thoát trận, vàng giữ nguyên
    stuck.()
    r = cmd(socket, %{"act" => "slay_check"})
    assert r.player.battle.over and r.player.gold == p0.gold

    # Slay gọi gỡ kẹt khi chốt trận lỗi
    stuck.()
    assert Session.slay_unstick(user.id) == :ok
    assert :sys.get_state(pid).player.battle.over

    # đang mượn sức hình nhân: vẫn giữ (hold) được để chốt đồ sát / trả vàng sòng bài
    :sys.replace_state(pid, fn st -> put_in(st.player.battle, nil) end)

    Poles.put_holder("dong", who(user.id, p0.name, %{rebirths: 6}), %{
      p0
      | level: 100,
        rebirths: 6
    })

    Poles.start_invasion()
    assert cmd(socket, %{"act" => "pole_borrow"}).ok
    assert {:ok, ref, held} = Session.hold(user.id)
    assert held[:effigy_swap] != nil
    Session.release(user.id, ref, nil)
  end

  test "đồ sát kẹt đã lưu (server khởi động lại / chốt trận lỗi): vào game là thoát trận ngay, không mất gì" do
    user = create_user()

    b = %{
      over: false,
      result: nil,
      log: [],
      turn: 3,
      monster: %{name: "Thu Hà", hp: 0, maxHp: 100, pvp: true},
      encounter: %{slay: 123_456, foe: 900_099, mine: false, until: nil}
    }

    p0 = player(user, %{level: 60, gold: 7000, battle: b, pos: %{map: "nam_cuc", x: 10, y: 10}})
    Characters.save!(user.id, p0, "TEST")
    r = cmd(join(user), %{"act" => "pole_view"})
    assert r.player.battle.over and r.player.gold == 7000
  end

  test "Tranh Bá chạy nền: trong lúc đánh, Tứ Cực vẫn trả lời ngay (không chặn kênh người chơi)" do
    alias HacLong.Game.Training

    for {d, cls, i} <- [{"dong", "dk", 1}, {"nam", "dw", 2}, {"tay", "elf", 3}, {"bac", "mg", 4}] do
      p = Training.dummy(cls, 40, "typical")
      Poles.put_holder(d, who(900_200 + i, "Hb #{cls}", %{bot: true}), %{p | name: "Hb #{cls}"})
    end

    t = Task.async(fn -> Poles.run_tranh_ba() end)
    Process.sleep(50)
    {us, v} = :timer.tc(fn -> Poles.view(0) end)
    assert is_map(v)
    assert us < 500_000, "Tứ Cực chờ #{div(us, 1000)} ms"
    res = Task.await(t, 120_000)
    assert res.champion.name =~ "Hb "
    assert Poles.tranh_ba().champion.uid == res.champion.uid
  end
end
