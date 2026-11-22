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

  test "bàn chơi vui: nhà cái lắc trước, đặt chip, sẵn sàng, mở bát, trả xu đúng luật, lắc ván mới" do
    {:ok, id} = Room.open(mode: :fun, bet_ms: 60_000, roll_ms: 50, seeds: [7, 8])
    :ok = Room.join(id, 1, "Cái")
    :ok = Room.join(id, 2, "Con")
    # chưa lắc: chưa đặt được
    assert {:error, _} = Room.bet(id, 2, "cua", 100)
    assert {:error, _} = Room.roll(id, 2)
    :ok = Room.roll(id, 1)
    assert {:error, _} = Room.roll(id, 1)
    v = wait_phase(id, 2, :betting)
    assert v.dice == nil and v.ms_left > 0
    assert {:error, _} = Room.bet(id, 1, "cua", 100)
    assert {:error, _} = Room.bet(id, 2, "cua", 123)
    :ok = Room.bet(id, 2, "cua", 100)
    :ok = Room.bet(id, 2, "tom", 50)
    # chưa ai sẵn sàng: nhà cái chưa mở được
    assert {:error, _} = Room.open_bowl(id, 1)
    :ok = Room.ready(id, 2)
    assert {:error, _} = Room.bet(id, 2, "ga", 10)
    assert {:error, _} = Room.clear_bets(id, 2)
    v = Room.view(id, 1)
    assert v.all_ready and v.locked and Enum.find(v.seats, &(&1.id == 2)).ready
    assert {:error, _} = Room.open_bowl(id, 2)
    :ok = Room.open_bowl(id, 1)
    v = Room.view(id, 2)
    assert v.phase == :result
    dice = Game.roll(7)
    assert v.dice == dice
    net = Game.net(%{"cua" => 100, "tom" => 50}, dice)
    assert Enum.find(v.seats, &(&1.id == 2)).balance == 10_000 + net
    assert Enum.find(v.seats, &(&1.id == 1)).balance == 10_000 - net
    # xong ván chờ nhà cái lắc ván mới
    Process.sleep(150)
    assert Room.view(id, 2).phase == :result
    assert {:error, _} = Room.roll(id, 2)
    :ok = Room.roll(id, 1)
    v = wait_phase(id, 2, :betting)
    assert v.board["cua"].total == 0 and v.history == [dice] and not v.locked
  end

  test "hết giờ đặt: ai chưa bấm cũng tự sẵn sàng (kể cả chưa đặt), chốt cược; nhà cái rời trước khi mở bát thì bỏ ván" do
    {:ok, id} = Room.open(mode: :fun, bet_ms: 150, roll_ms: 30, open_ms: 60_000, seeds: [3])
    :ok = Room.join(id, 1, "Cái")
    :ok = Room.join(id, 2, "Con")
    :ok = Room.join(id, 3, "Ngó")
    :ok = Room.roll(id, 1)
    wait_phase(id, 2, :betting)
    :ok = Room.bet(id, 2, "ca", 100)
    assert {:error, _} = Room.open_bowl(id, 1)
    Process.sleep(300)
    v = Room.view(id, 1)
    assert v.locked and v.all_ready and Enum.all?(v.seats, &(&1.host or &1.ready))
    assert {:error, _} = Room.bet(id, 3, "ca", 100)
    :ok = Room.leave(id, 1)
    v = Room.view(id, 2)
    assert v.phase == :idle and v.host == 2 and v.board["ca"].total == 0
    assert Enum.find(v.seats, &(&1.id == 2)).balance == 10_000
  end

  test "bàn cược vàng: trả vàng thật một lần; không đủ vàng / nhà cái không đủ thì không đặt được; không có máy" do
    {c, cn} = player!(1_000_000)
    {p, pn} = player!(60_000)
    {:ok, id} = Room.open(mode: :gold, bet_ms: 60_000, roll_ms: 50, seeds: [11])
    on_exit(fn -> if pid = Room.whereis(id), do: Process.exit(pid, :kill) end)
    :ok = Room.join(id, c, cn)
    :ok = Room.join(id, p, pn)
    assert {:error, _} = Room.add_bot(id, c)
    :ok = Room.roll(id, c)
    wait_phase(id, p, :betting)
    assert {:error, _} = Room.bet(id, p, "ga", 100_000)
    :ok = Room.bet(id, p, "ga", 50_000)
    :ok = Room.bet(id, p, "nai", 10_000)
    :ok = Room.ready(id, p)
    :ok = Room.open_bowl(id, c)
    wait_phase(id, p, :result)
    net = Game.net(%{"ga" => 50_000, "nai" => 10_000}, Game.roll(11))
    assert Session.get(p).gold == 60_000 + net
    assert Session.get(c).gold == 1_000_000 - net

    # ván đã chơi: người chơi và nhà cái đều thấy, đủ hột + tiền đặt; người ngoài không xem được
    assert [g] = HacLong.BauCua.Records.list(p)
    assert %DateTime{time_zone: "Etc/UTC"} = g.at

    assert g.dice == Game.roll(11) and g.me["net"] == net and
             g.me["bets"] == %{"ga" => 50_000, "nai" => 10_000}

    assert [_] = HacLong.BauCua.Records.list(c)
    {o, _} = player!(0)
    assert HacLong.BauCua.Records.get(g.id, o) == nil
  end

  test "cả bàn sẵn sàng mà nhà cái treo máy: quá open_ms thì tự mở bát" do
    {:ok, id} = Room.open(mode: :fun, bet_ms: 60_000, roll_ms: 30, open_ms: 150, seeds: [5])
    :ok = Room.join(id, 1, "Cái")
    :ok = Room.join(id, 2, "Con")
    :ok = Room.roll(id, 1)
    wait_phase(id, 2, :betting)
    :ok = Room.bet(id, 2, "bau", 100)
    :ok = Room.ready(id, 2)
    v = Room.view(id, 1)
    assert v.locked and v.ms_left > 0
    v = wait_phase(id, 2, :result)
    assert v.dice == Game.roll(5)
  end

  test "giới hạn từng ô: cược vàng 1k–1M mỗi người mỗi ô (ô khác tính riêng)" do
    {c, cn} = player!(10_000_000)
    {p, pn} = player!(3_000_000)
    {:ok, id} = Room.open(mode: :gold, bet_ms: 60_000, roll_ms: 30, seeds: [1])
    on_exit(fn -> if pid = Room.whereis(id), do: Process.exit(pid, :kill) end)
    :ok = Room.join(id, c, cn)
    :ok = Room.join(id, p, pn)
    :ok = Room.roll(id, c)
    wait_phase(id, p, :betting)
    for _ <- 1..10, do: :ok = Room.bet(id, p, "cua", 100_000)
    assert {:error, "Mỗi ô đặt từ 1000 đến 1000000."} = Room.bet(id, p, "cua", 1000)
    :ok = Room.bet(id, p, "ga", 1000)
    v = Room.view(id, p)
    assert v.board["cua"].mine == 1_000_000 and v.cell_min == 1000 and v.cell_max == 1_000_000
  end

  test "bán cái: nhà cái mời, người kia đồng ý thì làm cái (cố định); xoay vòng: mở bát xong chuyển cái cho người thật kế tiếp" do
    {:ok, id} = Room.open(mode: :fun, bet_ms: 60_000, roll_ms: 30, seeds: [1, 2, 3])
    :ok = Room.join(id, 1, "A")
    :ok = Room.join(id, 2, "B")
    :ok = Room.join(id, 3, "C")
    :ok = Room.add_bot(id, 1)
    assert {:error, _} = Room.propose(id, 2, 3)
    assert {:error, _} = Room.propose(id, 1, "bot:1")
    :ok = Room.propose(id, 1, 2)
    assert Room.view(id, 2).proposal == %{to: 2, from: 1}
    assert {:error, _} = Room.answer(id, 3, true)
    :ok = Room.answer(id, 2, true)
    v = Room.view(id, 1)
    assert v.host == 2 and v.proposal == nil and v.dealer_mode == :fixed
    # từ chối thì giữ nguyên
    :ok = Room.propose(id, 2, 3)
    :ok = Room.answer(id, 3, false)
    assert Room.view(id, 1).host == 2
    # xoay vòng
    assert {:error, _} = Room.set_mode(id, 1, :rotate)
    :ok = Room.set_mode(id, 2, :rotate)
    assert Room.view(id, 1).next_dealer == 3
    :ok = Room.roll(id, 2)
    assert {:error, _} = Room.set_mode(id, 2, :fixed)
    wait_phase(id, 1, :betting)
    :ok = Room.ready(id, 1)
    :ok = Room.ready(id, 3)
    :ok = Room.ready(id, "bot:1")
    :ok = Room.open_bowl(id, 2)
    v = Room.view(id, 1)
    assert v.phase == :result and v.host == 3 and v.next_dealer == 1
  end

  test "quản trị xem ẩn: thấy hột dưới bát lúc đặt cược, chưa lắc / đã mở thì không" do
    {:ok, id} = Room.open(mode: :fun, bet_ms: 60_000, roll_ms: 30, seeds: [9])
    :ok = Room.join(id, 1, "Cái")
    assert Room.peek(id) == nil
    :ok = Room.roll(id, 1)
    wait_phase(id, 1, :betting)
    assert Room.peek(id) == Game.roll(9)
    :ok = Room.open_bowl(id, 1)
    assert Room.peek(id) == nil
  end
end
