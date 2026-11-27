defmodule HacLong.TetCardTest do
  @moduledoc "Tết (DECISIONS \"Tết: không khí, hiệu ứng, giao diện\"): thiệp chúc Tết cho bạn bè; danh hiệu Đón Xuân."
  use HacLongWeb.ChannelCase

  alias HacLong.{Friends, Mailbox, TetCard}
  alias HacLong.Game.{Achievements, Characters, Commands}
  alias HacLong.TienLen.Tet

  setup do
    HacLong.RateLimit.reset()
    on_exit(fn -> Tet.set_mode("auto") end)
    :ok
  end

  defp player! do
    u = create_user()
    n = "Thiep #{System.unique_integer([:positive]) |> rem(100_000)}"
    {_, p} = Commands.run(nil, %{"act" => "create", "name" => n, "cls" => "dk"})
    Characters.save!(u.id, p, "TEST")
    u
  end

  test "chỉ lúc Tết, chỉ bạn bè, thiệp / câu chúc có sẵn; tới Hộp thư; giới hạn mỗi ngày" do
    a = player!()
    b = player!()
    c = player!()
    {:ok, _} = Friends.request(a.id, b.id)
    {:ok, _} = Friends.accept(b.id, a.id)

    Tet.set_mode("off")
    assert {:error, _} = TetCard.send(a.id, "An", b.id, "mai", 0)

    Tet.set_mode("on")
    assert {:error, "Chỉ gửi thiệp cho bạn bè."} = TetCard.send(a.id, "An", c.id, "mai", 0)
    assert {:error, "Thiệp không hợp lệ."} = TetCard.send(a.id, "An", b.id, "khong_co", 0)
    assert {:error, "Thiệp không hợp lệ."} = TetCard.send(a.id, "An", b.id, "mai", 999)

    assert {:ok, _} = TetCard.send(a.id, "An", b.id, "dao", 1)
    [m | _] = Mailbox.list(b.id)
    assert m.subject =~ "Thiệp chúc Tết từ An"
    assert m.body =~ "🌸"

    max = HacLong.Game.Data.rules().tet.cards_daily_max
    for _ <- 2..max, do: assert({:ok, _} = TetCard.send(a.id, "An", b.id, "mai", 0))
    assert {:error, _} = TetCard.send(a.id, "An", b.id, "mai", 0)
  end

  test "danh hiệu Đón Xuân: chơi trong dịp Tết (mục player_fx)" do
    {_, p} = Commands.run(nil, %{"act" => "create", "name" => "Xuan", "cls" => "dk"})
    Tet.set_mode("off")
    {p1, _} = Achievements.check(p)
    refute "don_xuan" in p1.achievements

    Tet.set_mode("on")
    {p2, msg} = Achievements.check(p)
    assert "don_xuan" in p2.achievements
    assert msg =~ "Đón Xuân"
  end
end
