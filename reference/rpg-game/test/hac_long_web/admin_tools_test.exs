defmodule HacLongWeb.AdminToolsTest do
  # DECISIONS "Quản trị: 13 tính năng": các lệnh đọc (bảng bot, sức khỏe, kinh tế, lịch, thống kê, nhiều nick, lịch sử),
  # bảo trì (chặn đăng nhập, mở lại), thông báo hẹn giờ, ghi chú, mô phỏng; người thường không gọi được.
  use HacLongWeb.ChannelCase

  import Phoenix.ConnTest, only: [build_conn: 0, dispatch: 5]
  import Ecto.Query

  alias HacLong.{Accounts, AdminTools, Moderation, Repo}
  alias HacLong.Game.{Characters, Commands}
  alias HacLongWeb.{ClientVersion, UserSocket}

  @endpoint HacLongWeb.Endpoint

  setup do
    HacLong.RateLimit.reset()

    clear = fn ->
      Enum.each([:maintenance, :announce], &:persistent_term.erase({AdminTools, &1}))
    end

    clear.()
    on_exit(clear)
    :ok
  end

  defp join(user) do
    {_, p} =
      Commands.run(nil, %{
        "act" => "create",
        "name" => "At #{rem(System.unique_integer([:positive]), 100_000)}",
        "cls" => "dk"
      })

    Characters.save!(
      user.id,
      Map.merge(p, %{tutorial: nil, pos: %{map: "village", x: 12, y: 14}}),
      "TEST"
    )

    {:ok, socket} = connect(UserSocket, %{"ticket" => Accounts.issue_ws_ticket(user)})
    {:ok, _reply, socket} = subscribe_and_join(socket, "game", %{"v" => ClientVersion.current()})
    socket
  end

  defp admin(socket, op, payload \\ %{}) do
    ref = push(socket, "admin", Map.put(payload, "op", op))
    assert_reply ref, status, r, 5000
    {status, r}
  end

  defp admin_socket do
    a = create_user()
    {:ok, _} = Moderation.set_admin(a.username, true)
    {a, join(a)}
  end

  defp login(name, pass) do
    conn =
      dispatch(build_conn(), @endpoint, :post, "/api/login", %{username: name, password: pass})

    {conn.status, Jason.decode!(conn.resp_body)}
  end

  test "lệnh đọc trả dữ liệu; người thường bị từ chối" do
    {_a, sa} = admin_socket()
    su = join(create_user())

    assert {:ok, %{bots: bots}} = admin(sa, "bots_status")
    assert is_list(bots)
    assert {:ok, %{health: h}} = admin(sa, "health")
    assert h.db.ok and h.online >= 1 and is_list(h.errors)
    assert h.humans + h.bots_online == h.online and h.bots_online <= h.bots
    assert {:ok, %{economy: e}} = admin(sa, "economy", %{"days" => 7})
    assert e.flow.days == 7 and is_integer(e.carried) and is_list(e.anomalies)
    assert e.anomaly_limit == HacLong.Game.Data.rules().admin_tools.anomaly_gold_day
    assert {:ok, %{events: ev}} = admin(sa, "events_today")
    assert Enum.any?(ev, &(&1.name =~ "Quảng Trường Quỷ"))
    assert {:ok, %{stats: s}} = admin(sa, "stats")
    assert s.players >= 2 and is_map(s.by_cls)
    assert {:ok, %{groups: g}} = admin(sa, "ip_groups")
    assert is_list(g)

    assert {:error, _} = admin(su, "health")
    assert {:error, _} = admin(su, "maintenance", %{"action" => "schedule", "minutes" => 0})
  end

  test "nhiều nick: cùng IP đăng nhập gần nhất gom thành nhóm, IP che bớt" do
    {_a, sa} = admin_socket()
    u1 = create_user()
    u2 = create_user()
    Accounts.touch_ip(u1.id, "203.0.113.7")
    Accounts.touch_ip(u2.id, "203.0.113.7")

    assert {:ok, %{groups: groups}} = admin(sa, "ip_groups")
    grp = Enum.find(groups, &(&1.ip == "203.0.*.7"))
    assert grp && Enum.sort(Enum.map(grp.accounts, & &1.id)) == Enum.sort([u1.id, u2.id])
    assert grp.lixi.n == 0
  end

  test "ghi chú: lưu kèm người viết, đọc lại theo tài khoản; chữ trống bị từ chối" do
    {a, sa} = admin_socket()
    u = create_user()
    assert {:error, _} = admin(sa, "note", %{"uid" => u.id, "text" => "  "})
    assert {:ok, %{notes: [n]}} = admin(sa, "note", %{"uid" => u.id, "text" => "đã cảnh cáo"})
    assert n.text == "đã cảnh cáo" and n.by == a.username
    assert {:ok, %{notes: [_]}} = admin(sa, "notes", %{"uid" => u.id})
  end

  test "thông báo hẹn giờ: kiểm tra, lưu, đọc lại sau khởi động lại; gửi đúng lượt" do
    {_a, sa} = admin_socket()

    assert {:error, _} =
             admin(sa, "announce_schedule", %{"list" => [%{"text" => "x", "every_min" => 5}]})

    assert {:error, _} =
             admin(sa, "announce_schedule", %{"list" => [%{"text" => "x", "at" => "25:00"}]})

    assert {:ok, %{announcements: [a1, a2]}} =
             admin(sa, "announce_schedule", %{
               "list" => [
                 %{"text" => "Mỗi giờ", "every_min" => 60},
                 %{"text" => "Tối", "at" => "20:30"}
               ]
             })

    assert a1["every_min"] == 60 and a2["at"] == "20:30" and a1["id"] != a2["id"]
    # như vừa khởi động lại
    :persistent_term.erase({AdminTools, :announce})
    assert Enum.map(AdminTools.announcements(), & &1["text"]) == ["Mỗi giờ", "Tối"]

    sent = AdminTools.tick_announcements(%{})
    assert Map.has_key?(sent, a1["id"])
    # vừa gửi: nhịp sau không gửi lại
    assert AdminTools.tick_announcements(sent) == sent
  end

  test "bảo trì: hẹn, tới giờ chặn đăng nhập người thường (quản trị vẫn vào), mở lại gửi quà" do
    {a, sa} = admin_socket()
    {:ok, u} = Accounts.register(%{"username" => "baotri_u", "password" => "matkhau1"})
    {_, p} = Commands.run(nil, %{"act" => "create", "name" => "Bao Tri", "cls" => "dk"})
    Characters.save!(u.id, Map.merge(p, %{tutorial: nil}), "TEST")

    assert {:ok, %{maintenance: m}} =
             admin(sa, "maintenance", %{
               "action" => "schedule",
               "minutes" => 10,
               "msg" => "bản mới"
             })

    refute m.on
    assert m.msg == "bản mới"
    assert {200, _} = login("baotri_u", "matkhau1")

    # tới giờ (đặt giờ đã qua rồi cho đồng hồ chạy một nhịp)
    :persistent_term.put({AdminTools, :maintenance}, %{
      m
      | at: System.system_time(:millisecond) - 1
    })

    AdminTools.tick_maintenance(nil)
    assert AdminTools.maintenance_on?()

    assert {503, %{"error" => err}} = login("baotri_u", "matkhau1")
    assert err =~ "bản mới"
    assert :error = connect(UserSocket, %{"ticket" => Accounts.issue_ws_ticket(u)})
    assert {:ok, _} = connect(UserSocket, %{"ticket" => Accounts.issue_ws_ticket(a)})

    # khởi động lại: đọc bản lưu lúc hẹn (giờ đã qua), nhịp đồng hồ đầu tiên bật lại bảo trì
    :persistent_term.erase({AdminTools, :maintenance})
    AdminTools.tick_maintenance(nil)
    assert AdminTools.maintenance_on?()

    assert {:ok, %{maintenance: %{on: false}}} =
             admin(sa, "maintenance", %{"action" => "end", "gift" => 500})

    assert {200, _} = login("baotri_u", "matkhau1")
    :persistent_term.erase({AdminTools, :maintenance})
    refute AdminTools.maintenance_on?()

    assert Repo.aggregate(from(m in "mails", where: m.user_id == ^u.id and m.gold == 500), :count) ==
             1
  end

  test "lịch sử đồ, vàng của nhân vật" do
    {_a, sa} = admin_socket()
    u = create_user()
    _ = join(u)
    assert {:ok, %{history: %{gear: gear, gold: gold}}} = admin(sa, "history", %{"uid" => u.id})
    assert is_list(gear) and is_list(gold)
  end

  test "ma trận đồ sát: 16 cặp lớp, tỉ lệ trong [0, 1]" do
    r = HacLong.Game.Training.matrix({0, "typical"}, {0, "typical"}, 1)
    assert map_size(r.cells) == 16
    assert r.lo >= 0 and r.hi <= 1 and r.lo <= r.avg and r.avg <= r.hi
  end

  test "cảnh báo vàng bất thường: không tính vàng do quản trị cộng (ADMIN), vàng kiếm thường vượt ngưỡng thì có" do
    limit = HacLong.Game.Data.rules().admin_tools.anomaly_gold_day
    u = create_user()
    join(u)
    name = Repo.one(from c in "characters", where: c.user_id == ^u.id, select: c.name)

    log = fn reason ->
      Repo.insert_all("gold_log", [
        %{user_id: u.id, delta: limit + 1, balance: limit + 1, reason: reason, ref: nil}
      ])
    end

    mine? = fn ->
      :persistent_term.erase({AdminTools, :alerts})

      Enum.any?(
        AdminTools.alerts().items,
        &(&1.kind == "gold" and String.starts_with?(&1.text, name <> " tăng"))
      )
    end

    log.("ADMIN")
    refute mine?.()
    log.("SELL")
    assert mine?.()
    :persistent_term.erase({AdminTools, :alerts})
    assert Enum.all?(AdminTools.alerts().items, &is_binary(&1.key))
  end
end
