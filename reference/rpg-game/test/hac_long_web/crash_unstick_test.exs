defmodule HacLongWeb.CrashUnstickTest do
  @moduledoc """
  Gỡ kẹt trận (anh báo "kẹt trận, bấm là mất kết nối, F5 không hết"): lệnh làm lỗi máy chủ lúc đang có trận thì kết thúc trận
  đó (trận có `pre` trả lại nhân vật như trước trận) và trả lời bình thường, tiến trình không chết.
  """
  use HacLongWeb.ChannelCase
  import ExUnit.CaptureLog

  alias HacLong.Accounts
  alias HacLong.Game.{Characters, Commands}
  alias HacLongWeb.{ClientVersion, UserSocket}

  defp join(user) do
    {:ok, socket} = connect(UserSocket, %{"ticket" => Accounts.issue_ws_ticket(user)})
    {:ok, _reply, socket} = subscribe_and_join(socket, "game", %{"v" => ClientVersion.current()})
    socket
  end

  defp cmd(socket, payload) do
    ref = push(socket, "cmd", payload)
    assert_reply ref, :ok, reply, 5000
    reply
  end

  test "trận hỏng (lỗi máy chủ khi đánh): kết thúc trận, phiên vẫn sống" do
    user = create_user()
    {_, p} = Commands.run(nil, %{"act" => "create", "name" => "Kẹt Trận", "cls" => "dk"})
    pre = %{p | gold: 777, tutorial: nil}
    # trận dữ liệu hỏng (quái thiếu chỉ số): mỗi lần đánh đều lỗi
    bad = %{
      over: false,
      monster: %{name: "Hỏng", hp: 10},
      log: [],
      encounter: %{}
    }

    Characters.save!(user.id, %{pre | gold: 5, battle: bad}, "TEST")
    socket = join(user)

    log =
      capture_log(fn ->
        r = cmd(socket, %{"act" => "attack"})
        send(self(), {:r, r})
      end)

    assert_received {:r, r}
    assert r.ok == false and r.msg =~ "đã kết thúc"
    assert r.player.battle == nil and r.player.gold == 5
    assert log =~ "gỡ kẹt"
    # phiên vẫn chạy: lệnh sau trả lời bình thường
    r = cmd(socket, %{"act" => "leave"})
    assert r.player.battle == nil
  end

  # log máy chủ của anh: `pre` qua database có victory_at là chuỗi → lưu lỗi Ecto.ChangeError mỗi lần
  test "trận Võ Đường đã lưu xuống database rồi nạp lại: kết thúc trận, trả máu / vàng / túi đồ trước trận, lưu lại được" do
    user = create_user()
    {_, p} = Commands.run(nil, %{"act" => "create", "name" => "Nạp Lại", "cls" => "dk"})
    won = DateTime.utc_now() |> DateTime.truncate(:second)

    pre =
      p
      |> Map.merge(%{gold: 4321, victory_at: won, tutorial: nil})
      |> HacLong.Game.Engine.add_item("potion_s", 7)

    b = %{
      over: false,
      monster: %{name: "Hình Nhân", hp: 100, maxHp: 100},
      log: [],
      encounter: %{training: %{foe: "mg"}, pre: pre}
    }

    in_battle = %{pre | gold: 4321, hp: 1, battle: b, inv: Map.delete(pre.inv, "potion_s")}
    Characters.save!(user.id, in_battle, "TEST")

    loaded = Characters.load(user.id)
    assert loaded.battle == nil

    assert loaded.gold == 4321 and loaded.inv["potion_s"] == pre.inv["potion_s"] and
             loaded.hp == pre.hp

    assert %DateTime{} = loaded.victory_at
    # lưu lại (trước đây lỗi vì victory_at là chuỗi)
    assert :ok =
             Characters.save!(user.id, %{loaded | victory_at: DateTime.to_iso8601(won)}, "TEST")

    assert Characters.load(user.id).victory_at == won

    # vào game: không còn trận kẹt, đánh / rời bình thường
    socket = join(user)
    r = cmd(socket, %{"act" => "leave"})
    assert r.player.battle == nil
  end
end
