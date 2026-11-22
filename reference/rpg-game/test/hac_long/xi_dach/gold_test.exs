defmodule HacLong.XiDach.GoldTest do
  @moduledoc "Xì Dách trả bằng vàng Hắc Long: bỏ chạy thua ×1, tổng vàng không đổi, thiếu vàng không được ngồi."
  use HacLongWeb.ChannelCase

  alias HacLong.Game.{Characters, Commands, Session}
  alias HacLong.XiDach.{Game, Room}

  defp player!(gold) do
    u = create_user()
    name = "Xd #{System.unique_integer([:positive]) |> rem(100_000)}"
    {_, p} = Commands.run(nil, %{"act" => "create", "name" => name, "cls" => "dk"})
    p = p |> Map.put(:tutorial, nil) |> Map.put(:gold, gold)
    Characters.save!(u.id, p, "TEST")
    {u.id, name}
  end

  defp gold(uid), do: Session.get(uid).gold

  # seed mà không ai có bài đặc biệt lúc chia
  defp plain_seed(seats, dealer),
    do:
      Enum.find(1..1000, fn s -> match?({%{phase: :players}, []}, Game.new(seats, dealer, s)) end)

  defp room!(seats, opts) do
    {:ok, id} =
      Room.open(Keyword.merge([stake: 100, seeds: [plain_seed(seats, hd(seats))]], opts))

    pid = Room.whereis(id)
    on_exit(fn -> if Process.alive?(pid), do: Process.exit(pid, :kill) end)
    id
  end

  test "nhà con bỏ chạy giữa ván thua 1×S cho nhà cái" do
    {a, an} = player!(1000)
    {b, bn} = player!(1000)
    id = room!([a, b], [])
    :ok = Room.join(id, a, an)
    :ok = Room.join(id, b, bn)
    :ok = Room.start_game(id, a)
    assert Room.view(id, a).dealer == a
    :ok = Room.leave(id, b)
    assert gold(a) == 1100
    assert gold(b) == 900
  end

  test "ván xong: tổng vàng không đổi, chênh lệch khớp kết quả" do
    {a, an} = player!(1000)
    {b, bn} = player!(1000)
    {c, cn} = player!(1000)
    id = room!([a, b, c], [])
    for {u, n} <- [{a, an}, {b, bn}, {c, cn}], do: :ok = Room.join(id, u, n)
    :ok = Room.start_game(id, a)
    :ok = Room.stand(id, b)
    :ok = Room.stand(id, c)
    dealer_finish(id, a)
    v = Room.view(id, a)
    assert v.status == "waiting"
    assert gold(a) + gold(b) + gold(c) == 3000

    # ván đã chơi: mỗi người thật thấy ván này, đủ bài cả bàn
    assert [g] = HacLong.XiDach.Records.list(b)
    assert %DateTime{time_zone: "Etc/UTC"} = g.at
    assert length(g.players) == 3 and Enum.all?(g.players, &(length(&1["cards"]) >= 2))
    assert HacLong.XiDach.Records.get(g.id, b).id == g.id
    {o, _} = player!(10)
    assert HacLong.XiDach.Records.get(g.id, o) == nil

    for s <- v.seats, s.id != a do
      want = %{win: s.result.mult * 100, lose: -s.result.mult * 100, push: 0}[s.result.outcome]
      assert gold(s.id) - 1000 == want
    end
  end

  test "thiếu vàng (dưới 2×S) không được ngồi; nhà cái thiếu vàng không chia được" do
    {a, an} = player!(150)
    {b, bn} = player!(1000)
    id = room!([a, b], [])
    assert {:error, _} = Room.join(id, a, an)
    :ok = Room.join(id, b, bn)

    {c, cn} = player!(250)
    :ok = Room.join(id, c, cn)
    {d, dn} = player!(1000)
    :ok = Room.join(id, d, dn)
    # b chủ phòng làm cái, cần 2×100×2 = 400: đủ
    :ok = Room.start_game(id, b)
  end

  defp dealer_finish(id, d) do
    case Room.check_all(id, d) do
      :ok ->
        :ok

      {:error, _} ->
        :ok = Room.draw(id, d)
        dealer_finish(id, d)
    end
  end
end
