defmodule HacLong.AdminDTest do
  # DECISIONS "Quản trị D1–D4": D2 lọc nhật ký, D3 tắt sự kiện theo lịch, D4 cảnh báo
  use HacLong.DataCase, async: false

  alias HacLong.{Accounts, Admin, AdminTools, EventSwitch}
  alias HacLong.Game.{BloodCastle, DevilSquare}

  setup do
    EventSwitch.put([])
    on_exit(fn -> EventSwitch.put([]) end)
    :ok
  end

  test "D3: tắt Quảng Trường Quỷ thì không có đợt theo lịch; mở tay vẫn được; bật lại thì như cũ" do
    # 1 phút sau giờ mở một đợt (tìm đợt gần nhất bằng chính lịch)
    t =
      Enum.find(0..(24 * 60), fn m ->
        DevilSquare.window(DateTime.add(~U[2026-01-01 00:00:00Z], m * 60))
      end)

    at = DateTime.add(~U[2026-01-01 00:00:00Z], t * 60)
    assert DevilSquare.window(at)

    assert {:ok, ["ds"]} = EventSwitch.set("ds", false)
    assert EventSwitch.off?("ds")
    assert DevilSquare.window(at) == nil
    # Lâu Đài Máu không bị ảnh hưởng
    tb =
      Enum.find(0..(24 * 60), fn m ->
        BloodCastle.window(DateTime.add(~U[2026-01-01 00:00:00Z], m * 60))
      end)

    assert BloodCastle.window(DateTime.add(~U[2026-01-01 00:00:00Z], tb * 60))

    assert {:ok, []} = EventSwitch.set("ds", true)
    assert DevilSquare.window(at)
    assert {:error, _} = EventSwitch.set("raid_x", false)
  end

  test "D3: lịch sự kiện ghi tạm nghỉ, có cờ can_off" do
    EventSwitch.put(["bc"])
    ev = AdminTools.events()
    bc = Enum.find(ev, &(&1.id == "bc"))
    assert bc.off and bc.can_off
    if bc.until == nil, do: assert(bc.state == "tạm nghỉ" and bc.at == nil)
    assert Enum.find(ev, &(&1.id == "ds")).off == false
  end

  test "D3: trạng thái đọc lại từ admin_log event_switch_state" do
    {:ok, a} = Accounts.register(%{"username" => "admd3", "password" => "matkhau1"})

    Admin.log!(
      %{id: a.id, username: a.username},
      "event_switch_state",
      nil,
      %{"off" => ["cc", "lạ"]},
      nil
    )

    :persistent_term.erase({EventSwitch, :off})
    assert EventSwitch.off() == ["cc"]
  end

  test "D2: lọc nhật ký theo người, lệnh, ngày" do
    {:ok, a} = Accounts.register(%{"username" => "admlocx", "password" => "matkhau1"})
    {:ok, b} = Accounts.register(%{"username" => "admkhac", "password" => "matkhau1"})
    Admin.log!(%{id: a.id, username: a.username}, "mute", nil, %{"minutes" => 60}, nil)
    Admin.log!(%{id: a.id, username: a.username}, "gift_all", nil, %{}, nil)
    Admin.log!(%{id: b.id, username: b.username}, "mute", nil, %{}, nil)

    assert [%{op: "gift_all"}, %{op: "mute"}] = Admin.search(%{"admin" => "locx"})
    assert [%{admin: "admlocx"}] = Admin.search(%{"admin" => "locx", "cmd" => "mut"})
    # bộ lọc ngày theo giờ VN (UTC+7): sau 17:00 UTC đã sang ngày VN hôm sau
    today =
      DateTime.utc_now() |> DateTime.add(7 * 3600) |> DateTime.to_date() |> Date.to_iso8601()

    assert length(Admin.search(%{"admin" => "adm", "from" => today, "to" => today})) >= 3
    assert Admin.search(%{"admin" => "locx", "to" => "2000-01-01"}) == []
    assert length(Admin.search(%{"admin" => "adm", "limit" => 1})) == 1
    # `_` / `%` tìm đúng chữ (không phải ký tự đại diện của LIKE)
    assert [%{op: "gift_all"}] = Admin.search(%{"admin" => "locx", "cmd" => "gift_all"})
    assert [] = Admin.search(%{"admin" => "locx", "cmd" => "gift%all"})
    assert [] = Admin.search(%{"admin" => "loc_x"})
  end

  test "D4: cảnh báo có báo cáo chưa xử lý" do
    :persistent_term.erase({AdminTools, :alerts})
    a = AdminTools.alerts()
    assert is_integer(a.n) and length(a.items) == a.n
  end
end
