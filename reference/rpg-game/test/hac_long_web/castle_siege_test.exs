defmodule HacLongWeb.CastleSiegeTest do
  @moduledoc "Công Thành Chiến (B-22): lịch tuần, đăng ký, vào thành, Vương Miện, đồ sát giữa bang, Chủ Thành, thưởng."
  use HacLongWeb.ChannelCase

  alias HacLong.{Accounts, CastleSiege, Guilds, Mailbox, Slay}
  alias HacLong.Game.{Characters, Commands, Session}
  alias HacLong.World.MapServer
  alias HacLongWeb.{ClientVersion, UserSocket}

  @r CastleSiege.rules()
  @tower %{map: "village", x: 20, y: 8}

  setup do
    HacLong.RateLimit.reset()
    Slay.reset()
    CastleSiege.reload()

    on_exit(fn ->
      CastleSiege.finish_now()
    end)

    :ok
  end

  defp player(user, attrs \\ %{}) do
    name = "Ct #{System.unique_integer([:positive]) |> rem(100_000)}"
    {_, p} = Commands.run(nil, %{"act" => "create", "name" => name, "cls" => "dk"})

    p =
      p
      |> Map.put(:tutorial, nil)
      |> Map.put(:pos, @tower)
      |> Map.merge(%{gold: 500_000, level: 40})
      |> Map.merge(attrs)

    Characters.save!(user.id, p, "TEST")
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

  defp wait(pred, n \\ 100) do
    cond do
      pred.() -> :ok
      n == 0 -> flunk("chờ quá lâu")
      true -> Process.sleep(20) && wait(pred, n - 1)
    end
  end

  # bang mới với bang chủ online đứng cạnh Người Gác Tháp: {user, socket, gid}
  defp guild do
    u = create_user()
    player(u)
    s = join(u)
    tag = "C#{rem(System.unique_integer([:positive]), 1000)}"
    r = cmd(s, %{"act" => "guild_create", "name" => "Bang #{tag}", "tag" => tag})
    {u, s, r.player.guild.id}
  end

  defp vn(d, h, m), do: DateTime.new!(d, Time.new!(h, m, 0)) |> DateTime.add(-7 * 3600)

  test "lịch: mỗi tuần vào thứ weekday lúc hour:minute giờ Việt Nam" do
    # 2026-10-10 là thứ Bảy
    sat = ~D[2026-10-10]
    assert Date.day_of_week(sat) == 6
    at = DateTime.to_unix(vn(Date.add(sat, @r.weekday - 6), @r.hour, @r.minute))
    assert CastleSiege.next_start(DateTime.from_unix!(at - 60)) == at
    assert CastleSiege.next_start(DateTime.from_unix!(at)) == at + 7 * 86_400
  end

  test "đăng ký → vào thành → Vương Miện → bang giữ Vương Miện thành Chủ Thành, thành viên nhận thư" do
    {ua, sa, ga} = guild()
    {ub, sb, gb} = guild()

    # chưa có bang thì không đăng ký được; bang chủ đăng ký, mất vàng
    r = cmd(sa, %{"act" => "cs_register"})
    assert r.ok
    assert r.player.view.cs.mine_registered
    assert cmd(sb, %{"act" => "cs_register"}).ok
    refute cmd(sb, %{"act" => "cs_register"}).ok

    # nạp lại từ database vẫn còn đăng ký
    CastleSiege.reload()
    assert CastleSiege.status().registered |> Enum.sort() == Enum.sort([ga, gb])

    # chưa đánh thì chưa vào được
    refute cmd(sa, %{"act" => "cs_enter"}).ok

    :ok = CastleSiege.start_now(false)
    ra = cmd(sa, %{"act" => "cs_enter"})
    assert ra.ok and ra.player.pos.map == @r.map
    assert cmd(sb, %{"act" => "cs_enter"}).ok

    crown = MapServer.snapshot(@r.map).monsters |> Enum.find(&(&1.kind == @r.crown.kind))
    assert crown.name == @r.crown.name and crown.boss

    a = Session.get(ua.id)
    b = Session.get(ub.id)
    # đứng trong tầm đồ sát (RULES.slay.reach)
    b = %{b | pos: %{b.pos | x: a.pos.x, y: a.pos.y}}

    # Vương Miện đang hiện: không đồ sát mới (DECISIONS "Công Thành Chiến: Vương Miện hiện thì ngưng đồ sát")
    assert {:error, "Vương Miện đang hiện" <> _} = Slay.check(a, b)
    assert Slay.map_closed(a) =~ "Vương Miện đang hiện"

    # sát thương lên Vương Miện: điểm theo bang, mỗi 1% máu points.crown_pct
    CastleSiege.crown_hit(a.guild, 50, 1000)
    wait(fn -> Enum.any?(CastleSiege.status().points, &(&1.id == ga)) end)
    assert CastleSiege.crown_points(50, 1000) == 5 * @r.points.crown_pct

    # bang B hạ Vương Miện → giữ, + crown_kill; bang đang giữ vẫn đánh được Vương Miện
    CastleSiege.defeated(ub.id, crown.id, b.guild)
    wait(fn -> CastleSiege.status().holder != nil end)
    st = CastleSiege.status()
    assert st.holder.id == gb and is_integer(st.crown_back) and not st.crown
    assert Enum.find(st.points, &(&1.id == gb)).pts >= @r.points.crown_kill
    assert CastleSiege.crown_blocked(b, crown) == nil
    assert CastleSiege.crown_blocked(a, crown) == nil

    # Vương Miện chưa hiện lại: đồ sát khác bang được, cùng bang không
    assert Slay.check(a, b) == :ok

    assert {:error, "Trong Công Thành Chiến chỉ đánh người bang khác."} =
             Slay.check(a, %{b | guild: a.guild})

    # G: hạ người bang khác + điểm; người gục chờ mới vào lại
    CastleSiege.kill(a.guild, ub.id)
    CastleSiege.kill(b.guild, ua.id)
    CastleSiege.kill(b.guild, ua.id)
    assert CastleSiege.respawn_left(ua.id) in (@r.respawn_wait_s - 1)..@r.respawn_wait_s

    assert {%{ok: false, msg: "Bạn vừa gục" <> _}, _} =
             CastleSiege.enter(%{a | pos: @tower, battle: nil}, ua.id)

    # giao diện: đếm theo tên
    CastleSiege.kill(b.guild, ua.id, a.name)
    assert CastleSiege.view(a).wait > 0
    assert CastleSiege.view(b).wait == 0

    # chủ động đồ sát mà thua: bang − attack_lose (DECISIONS "… chủ động đồ sát mà thua bị trừ điểm"), không dưới 0
    CastleSiege.attack_lost(a.guild)
    CastleSiege.attack_lost(%{id: 987_654, name: "Rong", tag: "RG"})

    # A: bảng điểm; D: có mặt đủ lâu (A, B đều ở trong thành 5 phút)
    :ok =
      CastleSiege.tick_now(%{ua.id => @r.reward_min_inside_s, ub.id => @r.reward_min_inside_s})

    [first, second | _] = CastleSiege.status().points
    assert first.id == gb and first.pts >= 3 * @r.points.kill + @r.points.crown_kill

    assert second.id == ga and
             second.pts == @r.points.kill + 5 * @r.points.crown_pct - @r.points.attack_lose

    refute Enum.any?(CastleSiege.status().points, &(&1.id == 987_654 and &1.pts != 0))

    :ok = CastleSiege.finish_now()
    st = CastleSiege.status()
    assert st.phase == "idle" and st.owner.id == gb and st.registered == [] and st.points == []

    wait(fn -> Session.get(ua.id).pos.map == "village" end)
    wait(fn -> Mailbox.list(ub.id) |> Enum.any?(&(&1.subject =~ "Chủ Thành")) end)
    assert Enum.find(Mailbox.list(ub.id), &(&1.subject =~ "Chủ Thành")).gold == @r.reward.gold
    refute Mailbox.list(ua.id) |> Enum.any?(&(&1.subject =~ "Chủ Thành"))
    # bang nhì: nửa thưởng
    wait(fn -> Mailbox.list(ua.id) |> Enum.any?(&(&1.subject =~ "hạng nhì")) end)

    assert Enum.find(Mailbox.list(ua.id), &(&1.subject =~ "hạng nhì")).gold ==
             @r.reward_second.gold

    # Chủ Thành giữ qua khởi động lại
    CastleSiege.reload()
    assert CastleSiege.status().owner.id == gb
    _ = ga
  end

  test "Vương Miện: mạnh theo chuyển sinh cao nhất trong thành, máu chung không hồi, mọi bang đánh chung" do
    c = @r.crown
    m = %{id: c.kind, maxHp: 1000, hp: 1000, atk: 100, def: 50}
    lo = CastleSiege.crown_scale(m, 0)
    assert lo.maxHp == round(1000 * c.hp_mult) and lo.def == 50
    assert CastleSiege.crown_scale(m, c.min_k) == lo
    hi = CastleSiege.crown_scale(m, 500)
    assert hi == CastleSiege.crown_scale(m, c.max_k)
    assert hi.maxHp > lo.maxHp and hi.atk > lo.atk

    :ok = CastleSiege.start_now(true)
    crown = MapServer.snapshot(@r.map).monsters |> Enum.find(&(&1.kind == c.kind))
    assert crown.crown and HacLong.FightStyles.style_of(crown) == "room"

    # bỏ dở ở 40%: không hồi theo thời gian
    assert {:engage, _} = MapServer.engage(@r.map, 424_242, {crown.x, crown.y}, true)
    MapServer.hp(@r.map, crown.id, 40)
    :ok = MapServer.release(@r.map, 424_242, crown.id)
    Process.sleep(1100)
    assert Enum.find(MapServer.snapshot(@r.map).monsters, &(&1.id == crown.id)).hp == 40
  end

  test "bang ra đòn cuối chiếm Vương Miện (người vào đánh chung), không phải bang người mở trận" do
    :ok = CastleSiege.start_now(true)
    crown = MapServer.snapshot(@r.map).monsters |> Enum.find(&(&1.kind == @r.crown.kind))
    g1 = %{id: 900_001, name: "Mo Tran", tag: "MO"}
    g2 = %{id: 900_002, name: "Ket Lieu", tag: "KL"}

    battle = fn enc ->
      %{
        pos: %{map: @r.map, x: 1, y: 1},
        battle: %{over: true, result: "win", encounter: enc}
      }
    end

    key = HacLong.World.fight_key(@r.map, crown.id)
    # người mở trận: đồng đội (bang khác) ra đòn cuối → không chiếm
    HacLong.World.finish_encounter(
      Map.put(battle.(%{map: @r.map, mid: crown.id, shared: key, killer: 2}), :guild, g1),
      1
    )

    # người vào sau ra đòn cuối → bang người đó chiếm
    HacLong.World.finish_encounter(
      Map.put(battle.(%{map: @r.map, mid: crown.id, shared: key, joined: true}), :guild, g2),
      2
    )

    wait(fn -> match?(%{id: 900_002}, CastleSiege.status().holder) end)
    # đòn của người mở trận (bang g1) không tính
    refute Enum.any?(CastleSiege.status().points, &(&1.id == g1.id))
  end

  test "không bang, không phải bang chủ / phó: không đăng ký, không vào được" do
    u = create_user()
    player(u)
    s = join(u)
    r = cmd(s, %{"act" => "cs_register"})
    refute r.ok
    assert r.msg =~ "bang"

    {_, _, gid} = guild()
    m = create_user()
    player(m)
    {:ok, _} = Guilds.join(m.id, gid)
    p = %{Session.get(m.id) | guild: %{id: gid, name: "x", tag: "x", role: "member"}}
    assert {%{ok: false, msg: "Chỉ bang chủ" <> _}, _} = CastleSiege.register(p, m.id)

    # không bang nào đăng ký: trận không diễn ra
    :ok = CastleSiege.start_now(false)
    assert CastleSiege.status().phase == "idle"

    # bang khác đăng ký: trận diễn ra, bang chưa đăng ký không vào được
    {_, s2, _} = guild()
    assert cmd(s2, %{"act" => "cs_register"}).ok
    :ok = CastleSiege.start_now(false)
    assert {%{ok: false, msg: "Bang bạn chưa đăng ký" <> _}, _} = CastleSiege.enter(p, m.id)
  end
end
