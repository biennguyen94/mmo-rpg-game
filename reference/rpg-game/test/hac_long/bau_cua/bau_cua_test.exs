defmodule HacLong.BauCua.BauCuaTest do
  @moduledoc "Bầu Cua Tôm Cá: luật trả tiền, bàn chơi vui / cược vàng (DECISIONS \"Bầu Cua Tôm Cá\")."
  use HacLongWeb.ChannelCase

  alias HacLong.BauCua.{Game, Room}
  alias HacLong.Game.{Characters, Commands, Session}

  test "luật: ô ra N hột ăn X × N, không ra thì mất X; nhà cái gánh 3 × ô bị đặt nhiều nhất" do
    assert Game.net(%{"cua" => 100}, ~w(cua cua ga)) == 200
    assert Game.net(%{"cua" => 100, "tom" => 50}, ~w(cua ga nai)) == 50
    assert Game.net(%{"bau" => 100}, ~w(cua ga nai)) == -100
    assert Game.net(%{"ca" => 10}, ~w(ca ca ca)) == 30
    assert Game.max_liability(%{1 => %{"cua" => 100}, 2 => %{"cua" => 50, "ga" => 200}}) == 600
    dice = Game.roll(42)
    assert length(dice) == 3 and Enum.all?(dice, &(&1 in Game.symbols()))
    assert Game.roll(42) == dice
  end

  defp player!(gold) do
    u = create_user()

    {_, p} =
      Commands.run(nil, %{
        "act" => "create",
        "name" => "Bc #{System.unique_integer([:positive]) |> rem(100_000)}",
        "cls" => "dk"
      })

    Characters.save!(u.id, Map.put(p, :gold, gold), "TEST")
    {u.id, p.name}
  end

  defp wait_phase(id, uid, phase, n \\ 100) do
    v = Room.view(id, uid)

    cond do
      v.phase == phase -> v
      n == 0 -> flunk("không tới #{phase}: #{inspect(v.phase)}")
      true -> Process.sleep(20) && wait_phase(id, uid, phase, n - 1)
    end
  end

  test "bàn chơi vui: đặt chip, nhà cái lắc, trả xu đúng luật, ván mới" do
    {:ok, id} = Room.open(mode: :fun, bet_ms: 60_000, roll_ms: 50, result_ms: 80, seeds: [7])
    :ok = Room.join(id, 1, "Cái")
    :ok = Room.join(id, 2, "Con")
    assert {:error, _} = Room.bet(id, 1, "cua", 100)
    assert {:error, _} = Room.bet(id, 2, "cua", 123)
    :ok = Room.bet(id, 2, "cua", 100)
    :ok = Room.bet(id, 2, "tom", 50)
    assert {:error, _} = Room.roll(id, 2)
    :ok = Room.roll(id, 1)
    v = wait_phase(id, 2, :result)
    dice = Game.roll(7)
    assert v.dice == dice
    net = Game.net(%{"cua" => 100, "tom" => 50}, dice)
    assert Enum.find(v.seats, &(&1.id == 2)).balance == 10_000 + net
    assert Enum.find(v.seats, &(&1.id == 1)).balance == 10_000 - net
    # xong ván chờ nhà cái bấm Ván mới
    Process.sleep(150)
    assert Room.view(id, 2).phase == :result
    assert {:error, _} = Room.next_round(id, 2)
    :ok = Room.next_round(id, 1)
    v = wait_phase(id, 2, :betting)
    assert v.board["cua"].total == 0 and v.history == [dice]
  end

  test "bàn cược vàng: trả vàng thật một lần; không đủ vàng / nhà cái không đủ thì không đặt được; không có máy" do
    {c, cn} = player!(1_000_000)
    {p, pn} = player!(60_000)
    {:ok, id} = Room.open(mode: :gold, bet_ms: 60_000, roll_ms: 50, result_ms: 5_000, seeds: [11])
    on_exit(fn -> if pid = Room.whereis(id), do: Process.exit(pid, :kill) end)
    :ok = Room.join(id, c, cn)
    :ok = Room.join(id, p, pn)
    assert {:error, _} = Room.add_bot(id, c)
    assert {:error, _} = Room.bet(id, p, "ga", 100_000)
    :ok = Room.bet(id, p, "ga", 50_000)
    :ok = Room.bet(id, p, "nai", 10_000)
    :ok = Room.roll(id, c)
    wait_phase(id, p, :result)
    net = Game.net(%{"ga" => 50_000, "nai" => 10_000}, Game.roll(11))
    assert Session.get(p).gold == 60_000 + net
    assert Session.get(c).gold == 1_000_000 - net

    # ván đã chơi: người chơi và nhà cái đều thấy, đủ hột + tiền đặt; người ngoài không xem được
    assert [g] = HacLong.BauCua.Records.list(p)

    assert g.dice == Game.roll(11) and g.me["net"] == net and
             g.me["bets"] == %{"ga" => 50_000, "nai" => 10_000}

    assert [_] = HacLong.BauCua.Records.list(c)
    {o, _} = player!(0)
    assert HacLong.BauCua.Records.get(g.id, o) == nil
  end
end
