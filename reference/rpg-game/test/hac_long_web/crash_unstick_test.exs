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

  test "trận hỏng (lỗi máy chủ khi đánh): kết thúc trận, trả lại nhân vật trước trận, phiên vẫn sống" do
    user = create_user()
    {_, p} = Commands.run(nil, %{"act" => "create", "name" => "Kẹt Trận", "cls" => "dk"})
    pre = %{p | gold: 777, tutorial: nil}
    # trận dữ liệu hỏng (quái thiếu chỉ số): mỗi lần đánh đều lỗi
    bad = %{
      over: false,
      monster: %{name: "Hỏng", hp: 10},
      log: [],
      encounter: %{training: %{foe: "mg"}, pre: pre}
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
    assert r.player.battle == nil and r.player.gold == 777
    assert log =~ "gỡ kẹt"
    # phiên vẫn chạy: lệnh sau trả lời bình thường
    r = cmd(socket, %{"act" => "leave"})
    assert r.player.battle == nil
  end
end
