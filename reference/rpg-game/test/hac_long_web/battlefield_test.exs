defmodule HacLongWeb.BattlefieldTest do
  @moduledoc "Chiến trường bang (DECISIONS \"Chiến trường bang\"): hàm thuần, tuyên chiến → nhận → trận → thưởng."
  use HacLongWeb.ChannelCase

  import Ecto.Query

  alias HacLong.{Accounts, Battlefield, Guilds, Repo}
  alias HacLong.Game.{Characters, Commands, Session}
  alias HacLongWeb.{ClientVersion, UserSocket}

  @r Battlefield.rules()

  setup do
    HacLong.RateLimit.reset()
    Battlefield.reset()
    HacLong.Slay.reset()
    :ok
  end

  defp player(user, attrs) do
    name = "Ct #{System.unique_integer([:positive]) |> rem(100_000)}"
    {_, p} = Commands.run(nil, %{"act" => "create", "name" => name, "cls" => "dk"})

    p =
      p
      |> Map.put(:tutorial, nil)
      |> Map.put(:pos, %{map: "village", x: 12, y: 14})
      |> Map.merge(%{gold: 50_000, level: 20})
      |> Map.merge(attrs)

    {p, _} = HacLong.Game.Achievements.check(p)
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

  defp gop(socket, op, payload \\ %{}) do
    ref = push(socket, "guild", Map.put(payload, "op", op))
    assert_reply ref, status, reply
    {status, reply}
  end

  # bang mới, bang chủ online; trả {bang_chủ, socket, gid, tag}
  defp guild(attrs \\ %{}) do
    u = create_user()
    player(u, attrs)
    s = join(u)
    tag = "C#{rem(System.unique_integer([:positive]), 1000)}"
    r = cmd(s, %{"act" => "guild_create", "name" => "Bang #{tag}", "tag" => tag})
    {u, s, r.player.guild.id, tag}
  end

  # tuyên chiến hẹn giờ + nhận, rồi bắt đầu ngay; trả bản đồ trận
  defp live_match(sa, sb, tb) do
    at = System.os_time(:second) + 7200

    assert {:ok, %{msg: msg}} =
             gop(sa, "bf_declare", %{"tag" => tb, "mode" => "at", "at" => at, "size" => 5})

    assert msg =~ "Đã tuyên chiến"
    {:ok, %{guild: %{bf: %{list: [%{id: id, status: "pending"}]}}}} = gop(sb, "info")
    assert {:ok, %{msg: "Đã nhận chiến." <> _}} = gop(sb, "bf_accept", %{"bf" => id})
    assert :ok = Battlefield.start_now(id)
    assert %{map: map} = Battlefield.live_at("chien_truong")
    {id, map}
  end

  describe "hàm thuần" do
    test "chiếm trụ: một bên đủ capture_s giây thì đổi chủ; hai bên cùng đứng thì đứng yên; trụ gần trại địch chậm" do
      p = %{owner: nil, cap: nil, prog: 0.0}
      a = MapSet.new(["a"])

      {p1, nil} = Battlefield.capture(p, nil, a, @r.capture_s - 1)
      assert p1.cap == "a"
      {p2, "a"} = Battlefield.capture(p1, nil, a, 1)
      assert p2.owner == "a"

      both = MapSet.new(["a", "b"])
      assert {^p1, nil} = Battlefield.capture(p1, nil, both, 5)

      # trụ nhà của b: a chiếm mất gấp đôi thời gian
      {h, nil} = Battlefield.capture(p, "b", a, @r.capture_s)
      assert h.prog == @r.capture_s * @r.enemy_home_mult
    end

    test "điểm hạ người: theo mốc chuyển sinh, tối đa ×max_mult, hạ lại cùng người giảm dần" do
      base = @r.kill_points
      assert Battlefield.kill_points(0, 0, 0) == base
      assert Battlefield.kill_points(30, 0, 0) == base
      assert Battlefield.kill_points(0, 30, 0) == base * @r.max_mult
      assert Battlefield.kill_points(0, 0, 1) == round(base * @r.repeat_decay)
    end

    test "thưởng: thắng > hòa > thua, MVP thêm đồ, đánh ngay × reward_mult" do
      w = Battlefield.rewards(10, :win)
      d = Battlefield.rewards(10, :draw)
      l = Battlefield.rewards(10, :lose)
      assert w.gold > d.gold and d.gold > l.gold
      assert map_size(w.items) > 0 and l.items == %{}
      assert map_size(Battlefield.rewards(10, :lose, mvp: true).items) > 0
      assert Battlefield.rewards(10, :win, now: true).gold == round(w.gold * @r.now.reward_mult)
      assert Battlefield.fund(:win, true) == round(@r.reward.win_fund * @r.now.reward_mult)
    end

    test "giờ hẹn: trước ít nhất lead_min_s, không quá lead_max_s" do
      now = 1_000_000
      assert {:error, _} = Battlefield.validate_at(now + 60, now)
      assert :ok = Battlefield.validate_at(now + @r.lead_min_s + 1, now)
      assert {:error, _} = Battlefield.validate_at(now + @r.lead_max_s + 60, now)
    end

    test "bản đồ: đủ phòng, trại và trụ nằm trên ô đi được" do
      assert Battlefield.maps_ok?()
      m = HacLong.World.Maps.get("chien_truong")
      assert m.event == "battlefield"
      assert Battlefield.in_camp?("a", 5, 15)
      refute Battlefield.in_camp?("a", 20, 15)
      assert Battlefield.in_camp?("b", 35, 15)
    end
  end

  test "tuyên chiến: chỉ bang chủ / phó, không trùng lời mời, từ chối và rút" do
    {_la, sa, _ga, _ta} = guild()
    {_lb, sb, _gb, tb} = guild()
    at = System.os_time(:second) + 7200

    assert {:error, %{msg: msg}} =
             gop(sa, "bf_declare", %{
               "tag" => tb,
               "mode" => "at",
               "at" => System.os_time(:second) + 60
             })

    assert msg =~ "Hẹn trước"

    assert {:ok, _} = gop(sa, "bf_declare", %{"tag" => tb, "mode" => "at", "at" => at})

    assert {:error, %{msg: dup}} =
             gop(sa, "bf_declare", %{"tag" => tb, "mode" => "at", "at" => at})

    assert dup =~ "đang có"

    {:ok, %{guild: %{bf: %{list: [%{id: id, mine: false}]}}}} = gop(sb, "info")
    assert {:ok, %{msg: "Đã từ chối."}} = gop(sb, "bf_decline", %{"bf" => id})

    assert {:ok, _} = gop(sa, "bf_declare", %{"tag" => tb, "mode" => "at", "at" => at})
    {:ok, %{guild: %{bf: %{list: [%{id: id2, mine: true}]}}}} = gop(sa, "info")
    assert {:ok, %{msg: "Đã rút" <> _}} = gop(sa, "bf_withdraw", %{"bf" => id2})
    {:ok, %{guild: %{bf: %{list: []}}}} = gop(sa, "info")
  end

  test "đánh ngay cần đủ người online" do
    {_la, sa, _ga, _ta} = guild()
    {_lb, _sb, _gb, tb} = guild()
    assert {:error, %{msg: msg}} = gop(sa, "bf_declare", %{"tag" => tb, "mode" => "now"})
    assert msg =~ "online"
  end

  test "trận: vào chiến trường, chiếm trụ ghi điểm, phá Linh Thạch, hết trận trả thưởng và đưa về Làng" do
    {la, sa, ga, _ta} = guild()
    {lb, sb, gb, tb} = guild()
    fund_a = Repo.one(from g in "guilds", where: g.id == ^ga, select: g.fund)
    {id, map} = live_match(sa, sb, tb)

    # vào: về trại bang mình
    r = cmd(sa, %{"act" => "bf_enter"})
    assert r.ok
    [x, y] = @r.camps.a.spawn
    assert %{map: ^map, x: ^x, y: ^y} = Session.get(la.id).pos
    assert r.player.view.bf.side == "a"
    cmd(sb, %{"act" => "bf_enter"})

    # HUD: trạng thái trận đẩy xuống mỗi bước
    Battlefield.tick_now(0)
    assert_push "bf", %{live: %{map: ^map, points: %{"a" => _}}, respawn: 0}

    # A đứng ở trụ giữa đủ capture_s giây → chiếm, sau đó giữ trụ ra điểm
    [px, py] = Enum.find(@r.pillars, &(&1.id == "trung")).at
    Session.teleport(la.id, %{map: map, x: px - 1, y: py})
    for _ <- 1..@r.capture_s, do: Battlefield.tick_now(1)
    live = Battlefield.live_at(map)
    assert Enum.find(live.pillars, &(&1.id == "trung")).owner == "a"
    for _ <- 1..@r.hold_every_s, do: Battlefield.tick_now(1)
    assert Battlefield.live_at(map).points["a"] >= @r.hold_points

    # phá Linh Thạch trại B
    stone_b = Battlefield.live_at(map).stones["b"]
    assert is_integer(stone_b)
    Battlefield.stone_defeated(map, la.id, stone_b, %{id: ga})
    _ = Battlefield.live_at(map)
    Battlefield.tick_now(0)
    live = Battlefield.live_at(map)
    assert live.points["a"] >= @r.stone.points
    assert live.stones["b"] == nil

    # Linh Thạch của bang mình thì không đánh được
    pa = Session.get(la.id)
    assert Battlefield.stone_blocked(pa, live.stones["a"]) =~ "bang bạn"

    :ok = Battlefield.finish_now(map)
    assert_push "bf_end", %{result: "a", mvp: %{name: _}, rows: [_ | _]}
    assert Battlefield.live_at(map) == nil

    row =
      Repo.one(
        from b in "battlefields",
          where: b.id == ^id,
          select: %{status: b.status, result: b.result, a: b.a_points}
      )

    assert %{status: "done", result: "a"} = row

    wait = fn f, n ->
      fund = Repo.one(from g in "guilds", where: g.id == ^ga, select: g.fund)

      if fund > fund_a or n == 0,
        do: fund,
        else: Process.sleep(20) && f.(f, n - 1)
    end

    assert wait.(wait, 200) == fund_a + @r.reward.win_fund

    mails = fn uid ->
      Repo.all(
        from m in "event_rewards", where: m.user_id == ^uid and m.event == "bf", select: m.gold
      )
    end

    back = fn f, n ->
      if (mails.(la.id) != [] and Session.get(la.id).pos.map == "village") or n == 0,
        do: :ok,
        else: Process.sleep(20) && f.(f, n - 1)
    end

    back.(back, 200)
    assert [g] = mails.(la.id)
    assert g == Battlefield.rewards(0, :win).gold
    assert Session.get(la.id).pos.map == "village"
    assert [_] = mails.(lb.id)
    assert Guilds.member_ids(gb) == [lb.id]

    {:ok, %{guild: %{bf: %{history: [%{result: "win", kind: "bf"} | _]}}}} = gop(sa, "info")
  end

  test "đồ sát ở chiến trường: chỉ bang địch, trại bang mình an toàn, hạ người +điểm, không mất vàng, về trại" do
    {la, sa, _ga, _ta} = guild(%{level: 40, stats: %{str: 400, agi: 100, vit: 300, ene: 20}})
    {lb, sb, _gb, tb} = guild()
    {_id, map} = live_match(sa, sb, tb)
    cmd(sa, %{"act" => "bf_enter"})
    cmd(sb, %{"act" => "bf_enter"})

    # B đứng trong trại mình: không đánh được
    [bx, by] = @r.camps.b.spawn
    Session.teleport(la.id, %{map: map, x: bx - 1, y: by})
    ref = push(sa, "slay", %{"uid" => lb.id})
    assert_reply ref, :error, %{msg: msg}
    assert msg =~ "trại"

    # ra giữa bản đồ
    Session.teleport(la.id, %{map: map, x: 16, y: 15})
    Session.teleport(lb.id, %{map: map, x: 17, y: 15})
    gold_b = Session.get(lb.id).gold
    ref = push(sa, "slay", %{"uid" => lb.id})
    assert_reply ref, :ok, _

    Enum.reduce_while(1..200, nil, fn _, _ ->
      case not match?(%{battle: %{over: true}}, Session.get(la.id)) && HacLong.Slay.peek(la.id) do
        %{mine: true} -> {:cont, cmd(sa, %{"act" => "attack"})}
        %{mine: false} -> {:cont, cmd(sb, %{"act" => "attack"})}
        _ -> {:halt, :ok}
      end
    end)

    wait = fn f, n ->
      p = Session.get(lb.id)

      if (p.pos.x == bx and p.pos.y == by) or n == 0,
        do: p,
        else: Process.sleep(20) && f.(f, n - 1)
    end

    pb = wait.(wait, 1500)
    assert %{map: ^map, x: ^bx, y: ^by} = pb.pos
    assert pb.gold == gold_b
    refute HacLong.Slay.red?(la.id)
    assert HacLong.Slay.protected_s(lb.id) > @r.protect_s
    assert Battlefield.respawn_left(lb.id) > 0
    assert Battlefield.live_at(map).points["a"] == @r.kill_points

    # đang chờ hồi sinh: chưa đánh được ai
    Session.teleport(lb.id, %{map: map, x: 17, y: 15})
    ref = push(sb, "slay", %{"uid" => la.id})
    assert_reply ref, :error, %{msg: wmsg}
    assert wmsg =~ "hồi sinh"
  end

  test "xem trận: ai cũng thấy các trận đang đánh" do
    {_la, sa, _ga, ta} = guild()
    {_lb, sb, _gb, tb} = guild()
    {id, _map} = live_match(sa, sb, tb)
    watcher = join(create_user() |> tap(&player(&1, %{})))
    ref = push(watcher, "bf_watch", %{})
    assert_reply ref, :ok, %{live: [%{id: ^id, a: %{tag: ^ta}, b: %{tag: ^tb}, points: _}]}
  end

  describe "bot (DECISIONS \"Bot vào Chiến Trường\")" do
    test "bang bot nhận lời tuyên chiến ngay" do
      {_la, sa, _ga, _ta} = guild()
      {lb, _sb, gb, tb} = guild()
      Repo.update_all(from(u in "users", where: u.id == ^lb.id), set: [role: "bot"])
      at = System.os_time(:second) + 7200

      assert {:ok, %{msg: msg}} =
               gop(sa, "bf_declare", %{"tag" => tb, "mode" => "at", "at" => at, "size" => 5})

      assert msg =~ "Bang bot nhận lời"

      assert Repo.one(from x in "battlefields", where: x.b_id == ^gb, select: x.status) ==
               "scheduled"
    end

    test "bot đủ cấp được chọn đi phá Linh Thạch: đánh Linh Thạch trong tầm" do
      {la, sa, _ga, _ta} = guild(%{level: 60})
      {_lb, sb, _gb, tb} = guild()
      {_id, map} = live_match(sa, sb, tb)
      cmd(sa, %{"act" => "bf_enter"})
      m = Battlefield.live_at(map)
      sid = m.stones["b"]
      assert is_integer(sid)
      Session.teleport(la.id, %{map: map, x: 30, y: 15})
      pa = Session.get(la.id)
      d = HacLong.Game.Engine.derived(pa)
      pa = %{pa | hp: d.maxHp}
      me = %{id: la.id, name: pa.name, tag: pa.guild.tag, level: 60, x: 30, y: 15, safe: false}
      others = for i <- 1..2, do: %{me | id: -i, name: "Ban #{i}", level: 20}
      stone = %{id: sid, x: 31, y: 15, busy: false}
      snap = %{players: [me | others], monsters: [stone]}

      assert %{"act" => "engage", "x" => 31, "y" => 15} =
               HacLong.Bots.Brain.bf_play(pa, d, snap, la.id)
    end

    test "gợi ý bang để tuyên chiến; quản trị: danh sách, bắt đầu, kết thúc ngay" do
      {_la, sa, ga, _ta} = guild()
      {lb, _sb, gb, tb} = guild()
      Repo.update_all(from(u in "users", where: u.id == ^lb.id), set: [role: "bot"])
      assert {:ok, %{targets: t}} = gop(sa, "bf_targets")
      assert %{bot: true} = Enum.find(t, &(&1.id == gb))
      refute Enum.any?(t, &(&1.id == ga))

      at = System.os_time(:second) + 7200
      gop(sa, "bf_declare", %{"tag" => tb, "mode" => "at", "at" => at, "size" => 5})
      assert [%{id: id, status: "scheduled", a: %{id: ^ga}}] = Battlefield.admin_list()
      assert :ok = Battlefield.start_now(id)
      assert [%{status: "live", map: map, points: %{"a" => 0}}] = Battlefield.admin_list()
      assert is_binary(map)
      Battlefield.admin_finish(id)
      assert Battlefield.admin_list() == []
      assert {:error, _} = Battlefield.admin_finish(id)
    end

    test "bot vào trận của bang, đánh người bang địch trong tầm, đi chiếm trụ" do
      {la, sa, _ga, _ta} = guild()
      {lb, sb, _gb, tb} = guild()
      {_id, map} = live_match(sa, sb, tb)
      pa = Session.get(la.id)
      assert {nil, %{"act" => "bf_enter"}} = HacLong.Bots.Brain.arena_job(pa)
      assert HacLong.Bots.Brain.arena_map?(map)

      cmd(sa, %{"act" => "bf_enter"})
      cmd(sb, %{"act" => "bf_enter"})
      Session.teleport(la.id, %{map: map, x: 16, y: 15})
      Session.teleport(lb.id, %{map: map, x: 17, y: 15})
      pa = Session.get(la.id)
      pb = Session.get(lb.id)
      assert HacLong.Bots.Brain.arena_job(pa) == nil
      d = HacLong.Game.Engine.derived(pa)

      foe = %{id: lb.id, x: 17, y: 15, tag: pb.guild.tag, safe: false, level: pb.level}
      snap = %{players: [foe], monsters: []}
      assert {:slay, lb.id} == HacLong.Bots.Brain.bf_play(pa, d, snap, la.id)

      # không ai trong tầm: đi về phía một trụ (lệnh đi) hoặc đứng giữ
      cmd = HacLong.Bots.Brain.bf_play(pa, d, %{players: [], monsters: []}, la.id)
      assert cmd == nil or match?(%{"act" => _}, cmd) or is_tuple(cmd)
      refute match?({:slay, _}, cmd)
    end
  end
end
