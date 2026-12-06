defmodule HacLongWeb.BountyTest do
  @moduledoc """
  Bảng Truy Nã (DECISIONS "Bảng Truy Nã") và Đài Vinh Danh (DECISIONS "Đài Vinh Danh"): treo thưởng lên người vừa đồ
  sát mình, người hạ ăn thưởng (không tên đỏ), hết hạn trả qua thư; tượng mỗi tuần, chỉ người thật.
  """
  use HacLongWeb.ChannelCase

  import Ecto.Query

  alias HacLong.{Accounts, Bounty, HallOfFame, Repo, Slay}
  alias HacLong.Game.{Characters, Commands, Session}
  alias HacLong.World.Maps
  alias HacLongWeb.{ClientVersion, UserSocket}

  setup do
    HacLong.RateLimit.reset()
    Slay.reset()
    Bounty.clear_kills()
    :ok
  end

  defp field do
    [p | _] = Maps.get("forest_1").portals
    {x, y} = p.at
    %{map: "forest_1", x: x, y: y - 1}
  end

  defp player(user, attrs) do
    name = "Tn #{System.unique_integer([:positive]) |> rem(100_000)}"
    {_, p} = Commands.run(nil, %{"act" => "create", "name" => name, "cls" => "dk"})
    p = p |> Map.put(:tutorial, nil) |> Map.put(:pos, field()) |> Map.merge(attrs)
    {p, _} = HacLong.Game.Achievements.check(p)
    Characters.save!(user.id, p, "TEST")
    p
  end

  defp join(user) do
    {:ok, socket} = connect(UserSocket, %{"ticket" => Accounts.issue_ws_ticket(user)})
    {:ok, reply, socket} = subscribe_and_join(socket, "game", %{"v" => ClientVersion.current()})
    {socket, reply}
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

  defp strong(lv \\ 40),
    do: %{level: lv, stats: %{str: 400 + lv, agi: 100, vit: 300, ene: 20}}

  defp fight_out(sa, sb, uid) do
    Enum.reduce_while(1..200, nil, fn _, _ ->
      case not match?(%{battle: %{over: true}}, Session.get(uid)) && Slay.peek(uid) do
        %{mine: true} -> {:cont, cmd(sa, %{"act" => "attack"})}
        %{mine: false} -> {:cont, cmd(sb, %{"act" => "attack"})}
        _ -> {:halt, :ok}
      end
    end)
  end

  defp settled(uid, n \\ 1500) do
    p = Session.get(uid)

    cond do
      p.battle && p.battle.over -> p
      n == 0 -> flunk("trận đồ sát chưa được chốt")
      true -> Process.sleep(20) && settled(uid, n - 1)
    end
  end

  defp wait_until(f, n \\ 250) do
    cond do
      f.() -> true
      n == 0 -> false
      true -> Process.sleep(20) && wait_until(f, n - 1)
    end
  end

  test "đồ sát → người gục được hỏi treo thưởng → treo → người khác hạ kẻ bị truy nã: ăn hết, không tên đỏ" do
    ua = create_user()
    ub = create_user()
    uc = create_user()
    a = player(ua, Map.put(strong(), :gold, 5000))
    b = player(ub, %{level: 10, gold: 200_000})
    # C mạnh hẳn A để trận C hạ A không phụ thuộc may rủi
    c =
      player(uc, %{
        level: 80,
        gold: 1000,
        stats: %{str: 1200, agi: 200, vit: 900, ene: 20}
      })

    {sa, _} = join(ua)
    {sb, _} = join(ub)
    {sc, join_c} = join(uc)
    assert join_c.hof |> length() == 5 and is_map(join_c.bounties)

    # chưa ai hạ mình: không treo được
    r = cmd(sb, %{"act" => "bounty_post", "target" => a.name, "amount" => 10_000})
    assert r.ok == false and r.msg =~ "đã đồ sát bạn"

    ref = push(sa, "slay", %{"uid" => ub.id})
    assert_reply ref, :ok, _
    fight_out(sa, sb, ua.id)
    settled(ub.id)
    assert_push "bounty_offer", %{name: an}
    assert an == a.name

    ref = push(sb, "bounty_view", %{})
    assert_reply ref, :ok, %{killers: [%{name: ^an}], board: [], rules: %{min: 5000}}

    # ngoài khoảng / thiếu vàng
    assert cmd(sb, %{"act" => "bounty_post", "target" => an, "amount" => 100}).msg =~ "từ 5.000"

    assert cmd(sb, %{"act" => "bounty_post", "target" => an, "amount" => 600_000}).msg =~
             "tới 500.000"

    gold0 = Session.get(ub.id).gold
    r = cmd(sb, %{"act" => "bounty_post", "target" => an, "amount" => 60_000})
    assert r.ok, r.msg
    # thưởng + phí 10%
    assert Session.get(ub.id).gold == gold0 - 66_000
    assert Bounty.totals()[an] == 60_000
    assert_push "bounties", %{bounties: %{^an => 60_000}}
    assert Enum.any?(HacLong.Chat.history(), &(&1.text =~ "truy nã #{an}"))

    ref = push(sc, "bounty_view", %{})
    assert_reply ref, :ok, %{board: [%{name: ^an, total: 60_000, online: true, where: where}]}
    assert is_binary(where)

    # A hết tên đỏ: hạ A vẫn không bị tên đỏ vì A đang bị truy nã
    :ets.delete(:slay_marks, {ua.id, :red})
    refute Slay.red?(ua.id)
    gold_c = Session.get(uc.id).gold

    ref = push(sc, "slay", %{"uid" => ua.id})
    assert_reply ref, :ok, _
    fight_out(sc, sa, uc.id)
    pc = settled(uc.id)
    assert pc.battle.result == "win"

    assert wait_until(fn -> Bounty.totals() == %{} or not Map.has_key?(Bounty.totals(), an) end)
    pc = Session.get(uc.id)
    assert pc.gold >= gold_c + 60_000
    refute Slay.red?(uc.id)
    assert Enum.any?(pc.battle.log, &(&1.text =~ "tiền thưởng"))

    assert [%{uid: hid, gold: 60_000, count: 1}] = Bounty.top_hunters(7, 5)
    assert hid == uc.id
    assert wait_until(fn -> Enum.any?(HacLong.Chat.history(), &(&1.text =~ "vàng truy nã")) end)
    # người treo nhận thư báo
    assert Repo.exists?(
             from(m in "mails", where: m.user_id == ^ub.id and like(m.subject, "%bị hạ%"))
           )

    # Đài Vinh Danh: bệ Thợ Săn là C
    list = HallOfFame.rebuild()
    assert %{name: name, detail: %{"gold" => 60_000}} = Enum.find(list, &(&1.slot == "hunter"))
    assert name == c.name
    _ = b
  end

  test "cùng tổ đội hoặc bot hạ thì không ăn; tên khác (nhân vật khác) không bị săn" do
    ua = create_user()
    ub = create_user()

    insert = fn target, name ->
      Repo.insert_all("bounties", [
        %{
          target_id: target,
          target_name: name,
          poster_id: ub.id,
          poster_name: "P",
          amount: 9000,
          fee: 900,
          expires_at: DateTime.add(DateTime.utc_now(), 3600) |> DateTime.truncate(:second),
          inserted_at: DateTime.utc_now() |> DateTime.truncate(:second)
        }
      ])
    end

    insert.(ua.id, "Ke Ac")
    assert {9000, [_]} = Bounty.claimable(ub.id, ua.id, "Ke Ac")
    assert {0, []} = Bounty.claimable(ub.id, ua.id, "Ke Ac", same_party: true)
    assert {0, []} = Bounty.claimable(ub.id, ua.id, "Nhan Vat Khac")
    assert Bounty.wanted?(ua.id, "Ke Ac")
    refute Bounty.wanted?(ua.id, "Nhan Vat Khac")

    Repo.update_all(from(u in Accounts.User, where: u.id == ^ub.id), set: [role: "bot"])
    assert {0, []} = Bounty.claimable(ub.id, ua.id, "Ke Ac")
  end

  test "hết hạn: trả tiền thưởng qua thư (không trả phí), bỏ khỏi bảng" do
    ua = create_user()
    ub = create_user()
    past = DateTime.add(DateTime.utc_now(), -60) |> DateTime.truncate(:second)

    Repo.insert_all("bounties", [
      %{
        target_id: ua.id,
        target_name: "Tron Thoat",
        poster_id: ub.id,
        poster_name: "P",
        amount: 20_000,
        fee: 2000,
        expires_at: past,
        inserted_at: past
      }
    ])

    Bounty.expire()
    refute Map.has_key?(Bounty.totals(), "Tron Thoat")

    assert [%{gold: 20_000}] =
             Repo.all(
               from(m in "mails",
                 where: m.user_id == ^ub.id and like(m.subject, "%hết hạn%"),
                 select: %{gold: m.gold}
               )
             )

    # chạy lại không trả hai lần
    assert Bounty.expire() == 0
  end

  test "Đài Vinh Danh: tuần đến hạn theo giờ Việt Nam; chỉ người thật; bệ trống; dựng lại tuần thay tượng cũ" do
    # Chủ nhật 2026-12-06 20:59 giờ VN (13:59 UTC) → Chủ nhật trước; 21:00 → hôm nay; thứ Tư → Chủ nhật vừa qua
    assert HallOfFame.due_week(~U[2026-12-06 13:59:00Z]) == ~D[2026-11-29]
    assert HallOfFame.due_week(~U[2026-12-06 14:00:00Z]) == ~D[2026-12-06]
    assert HallOfFame.due_week(~U[2026-12-09 03:00:00Z]) == ~D[2026-12-06]

    uh = create_user()
    ubot = create_user()
    h = player(uh, %{level: 90, rebirths: 3, tower_best: 12})
    player(ubot, %{level: 100, rebirths: 9, tower_best: 99})
    Repo.update_all(from(u in Accounts.User, where: u.id == ^ubot.id), set: [role: "bot"])

    list = HallOfFame.rebuild(~D[2026-12-06])
    assert Enum.map(list, & &1.slot) == HallOfFame.slot_ids()
    top = Enum.find(list, &(&1.slot == "top"))
    assert top.name == h.name and top.uid == uh.id and is_map(top.look)
    assert top.detail["rebirths"] == 3
    assert Enum.find(list, &(&1.slot == "tower")).name == h.name
    assert Enum.find(list, &(&1.slot == "champion")).name == nil

    # bệ trống: có Thiên Hạ Đệ Nhất giữa tuần thì dựng bổ sung, tượng đã đứng giữ nguyên
    key = {HacLong.Poles, :champ}
    old = :persistent_term.get(key, nil)

    :persistent_term.put(key, %{
      uid: uh.id,
      name: h.name,
      dir: "dong",
      bot: false,
      until: System.os_time(:second) + 3600
    })

    assert HallOfFame.fill_empty(~D[2026-12-06]) == 1
    assert Enum.find(HallOfFame.statues(), &(&1.slot == "champion")).name == h.name
    assert HallOfFame.fill_empty(~D[2026-12-06]) == 0
    :persistent_term.put(key, old)

    # dựng lại cùng tuần: thay, không nhân đôi
    HallOfFame.rebuild(~D[2026-12-06])

    assert Repo.one(
             from(x in "hall_of_fame", where: x.week == ^~D[2026-12-06], select: count(x.id))
           ) == 2
  end
end
