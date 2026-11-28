defmodule HacLong.Loto.LotoTest do
  @moduledoc "Lô tô: tờ dò, kinh / chờ, chia quỹ, bàn chơi vui / cược vàng, ván đã chơi (DECISIONS \"Lô tô\")."
  use HacLongWeb.ChannelCase

  alias HacLong.Loto.{Game, Room}
  alias HacLong.Game.{Characters, Commands, Session}

  test "tờ dò: 9 hàng, mỗi hàng 5 số; cột đúng dải, tăng dần; không trùng; cùng seed cùng tờ" do
    for seed <- 1..200 do
      t = Game.ticket(seed)
      assert length(t) == 9 and Enum.all?(t, &(length(&1) == 9))
      assert Enum.all?(t, fn row -> Enum.count(row, &(&1 != nil)) == 5 end)
      nums = Game.numbers(t)
      assert length(nums) == 45 and length(Enum.uniq(nums)) == 45

      for c <- 0..8 do
        col = t |> Enum.map(&Enum.at(&1, c)) |> Enum.reject(&is_nil/1)
        assert Enum.all?(col, &(&1 in Game.range(c)))
        assert col == Enum.sort(col)
      end
    end

    assert Game.ticket(7) == Game.ticket(7)
    order = Game.draw_order(3)
    assert Enum.sort(order) == Enum.to_list(1..90) and Game.draw_order(3) == order
  end

  test "kinh đủ 5 số một hàng; chờ là hàng thiếu đúng 1 số" do
    t = Game.ticket(11)
    row = t |> hd() |> Enum.reject(&is_nil/1)
    [last | four] = Enum.reverse(row)
    called = MapSet.new(four)
    refute Game.kinh?(t, called)
    assert last in Game.waiting(t, called)
    assert Game.kinh_rows(t, MapSet.put(called, last)) == [0]
  end

  test "chia quỹ: người thua trả tiền tờ, trừ phần hệ thống, chia đều người kinh; tiền tờ người kinh giữ nguyên" do
    %{nets: nets, house: house, debts: debts} =
      Game.payout(%{1 => 2000, 2 => 1000, 3 => 3000}, [1], 0.05)

    assert house == 50 + 150
    assert nets == %{1 => 950 + 2850, 2 => -1000, 3 => -3000}
    assert Enum.any?(debts, &(&1.to == :house))
    # hai người cùng kinh: chia đều, lẻ cho người đầu
    %{nets: n2} = Game.payout(%{1 => 1000, 2 => 1000, 3 => 1001}, [1, 2], 0.0)
    assert n2[1] + n2[2] == 1001 and n2[3] == -1001 and (n2[1] - n2[2]) in [0, 1]
    assert Game.payout(%{1 => 100}, [], 0.05).nets == %{1 => 0}
  end

  defp player!(gold) do
    u = create_user()

    {_, p} =
      Commands.run(nil, %{
        "act" => "create",
        "name" => "Lt #{System.unique_integer([:positive]) |> rem(100_000)}",
        "cls" => "dk"
      })

    Characters.save!(u.id, Map.put(p, :gold, gold), "TEST")
    {u.id, p.name}
  end

  defp wait_phase(id, uid, phase, n \\ 300) do
    v = Room.view(id, uid)

    cond do
      v.phase == phase -> v
      n == 0 -> flunk("không tới #{phase}: #{inspect(v.phase)}")
      true -> Process.sleep(20) && wait_phase(id, uid, phase, n - 1)
    end
  end

  test "bàn chơi vui: mở bán, mua tờ, sẵn sàng, hô số, tự dò kinh, chia xu; máy chơi mua tờ; ván mới" do
    {:ok, id} =
      Room.open(
        mode: :fun,
        price: 100,
        sell_ms: 60_000,
        call_ms: 5,
        claim_ms: 30,
        bot_ms: 5,
        seeds: [1, 2]
      )

    :ok = Room.join(id, 1, "Chủ")
    :ok = Room.join(id, 2, "Khách")
    :ok = Room.add_bot(id, 1)
    assert {:error, _} = Room.start(id, 2)
    assert {:error, _} = Room.tickets(id, 1, 1)
    :ok = Room.start(id, 1)
    assert {:error, _} = Room.tickets(id, 1, 4)
    :ok = Room.tickets(id, 1, 2)
    :ok = Room.tickets(id, 2, 1)
    v = Room.view(id, 1)
    assert length(v.tickets) == 2 and v.phase == :selling
    # đổi số tờ không đổi các tờ đã có
    first = hd(v.tickets).rows
    :ok = Room.tickets(id, 1, 1)
    assert hd(Room.view(id, 1).tickets).rows == first
    :ok = Room.tickets(id, 1, 2)
    :ok = Room.ready(id, 1)
    assert {:error, _} = Room.tickets(id, 1, 3)
    :ok = Room.ready(id, 2)
    v = wait_phase(id, 1, :result)
    assert v.winners != [] and length(v.called) >= 5
    # người kinh có hàng đủ số đã hô
    called = MapSet.new(v.called)

    for w <- v.winners, is_integer(w.id) do
      assert Enum.any?(Room.view(id, w.id).tickets, &(&1.kinh != []))
      assert Enum.any?(Room.view(id, w.id).tickets, &Game.kinh?(&1.rows, called))
    end

    # tổng xu sau ván: thua trừ đúng tiền tờ, phần hệ thống mất khỏi bàn
    total = v.seats |> Enum.map(& &1.balance) |> Enum.sum()
    assert total == 3 * 10_000 - v.house
    :ok = Room.start(id, 1)
    v = Room.view(id, 1)
    assert v.phase == :selling and v.tickets == [] and v.called == [] and length(v.history) == 1
  end

  test "dò tay: không tự kinh; bấm KINH! khi chưa đủ chỉ báo, đủ thì kinh; không ai mua tờ thì không hô" do
    {:ok, id} =
      Room.open(
        mode: :fun,
        price: 10,
        sell_ms: 60_000,
        call_ms: 60_000,
        claim_ms: 60_000,
        seeds: [4]
      )

    :ok = Room.join(id, 1, "Chủ")
    :ok = Room.manual(id, 1, true)
    :ok = Room.start(id, 1)
    :ok = Room.ready(id, 1)
    v = Room.view(id, 1)
    assert v.phase == :idle and v.note =~ "Không ai mua tờ"
    :ok = Room.start(id, 1)
    :ok = Room.tickets(id, 1, 1)
    :ok = Room.ready(id, 1)
    v = wait_phase(id, 1, :calling)
    assert v.manual
    assert {:error, "Chưa đủ 5 số một hàng, dò lại nha!"} = Room.kinh(id, 1)
    # gọi tới khi đủ một hàng (gửi nhịp hô bằng tay)
    pid = Room.whereis(id)

    Enum.reduce_while(1..90, nil, fn _, _ ->
      send(pid, :call)
      v = Room.view(id, 1)

      if Enum.any?(v.tickets, &Game.kinh?(&1.rows, MapSet.new(v.called))),
        do: {:halt, v},
        else: {:cont, v}
    end)

    v = Room.view(id, 1)
    assert v.phase == :calling and v.winners == []
    :ok = Room.kinh(id, 1)
    v = Room.view(id, 1)
    assert v.phase == :claim
    assert [%{id: 1}] = v.winners
  end

  test "bàn cược vàng: mua tờ cần đủ vàng; trả vàng thật một lần, phần hệ thống mất khỏi game; ván đã chơi" do
    {a, an} = player!(100_000)
    {b, bn} = player!(15_000)

    {:ok, id} =
      Room.open(mode: :gold, price: 10_000, sell_ms: 60_000, call_ms: 5, claim_ms: 30, seeds: [9])

    on_exit(fn -> if pid = Room.whereis(id), do: Process.exit(pid, :kill) end)
    :ok = Room.join(id, a, an)
    :ok = Room.join(id, b, bn)
    assert {:error, _} = Room.add_bot(id, a)
    :ok = Room.start(id, a)
    assert {:error, "Không đủ vàng mua tờ."} = Room.tickets(id, b, 2)
    :ok = Room.tickets(id, b, 1)
    :ok = Room.tickets(id, a, 3)
    :ok = Room.ready(id, a)
    :ok = Room.ready(id, b)
    v = wait_phase(id, a, :result)
    ga = Session.get(a).gold
    gb = Session.get(b).gold
    net = fn uid -> Enum.find(v.seats, &(&1.id == uid)).net end
    assert ga == 100_000 + net.(a) and gb == 15_000 + net.(b)
    assert ga + gb == 115_000 - v.house
    assert [g] = HacLong.Loto.Records.list(a)
    assert g.called == v.called and g.price == 10_000
    {o, _} = player!(0)
    assert HacLong.Loto.Records.get(g.id, o) == nil
  end

  test "rời bàn lúc bán thì bỏ tờ; chủ bàn rời thì người thật kế tiếp làm chủ" do
    {:ok, id} = Room.open(mode: :fun, price: 10, sell_ms: 60_000, call_ms: 60_000)
    :ok = Room.join(id, 1, "Chủ")
    :ok = Room.join(id, 2, "Khách")
    :ok = Room.start(id, 1)
    :ok = Room.tickets(id, 1, 2)
    :ok = Room.leave(id, 1)
    v = Room.view(id, 2)
    assert v.host == 2 and v.pot == 0
  end

  # DECISIONS "Lô tô": quản trị chỉnh tốc độ hô, số tờ, phần nhà cái, giá tờ; lưu qua khởi động lại
  test "cài đặt quản trị: đổi, kiểm số, bỏ mục bằng mặc định, lưu qua khởi động lại" do
    alias HacLong.Loto.Settings
    :persistent_term.erase({Settings, :overrides})
    on_exit(fn -> :persistent_term.erase({Settings, :overrides}) end)
    d = HacLong.Game.Data.rules().loto
    assert Settings.cfg().call_ms == d.call_ms
    assert {:error, _} = Settings.set(%{"max_tickets" => 9})
    assert {:error, _} = Settings.set(%{"prices" => []})

    {:ok, o} =
      Settings.set(%{
        "call_ms" => 2000,
        "max_tickets" => 2,
        "fun_prices" => [50, 5, 50],
        "house_cut" => d.house_cut
      })

    assert o == %{"call_ms" => 2000, "max_tickets" => 2, "fun_prices" => [5, 50]}
    assert Settings.cfg().max_tickets == 2

    {:ok, id} = Room.open(mode: :fun, price: 5, sell_ms: 60_000)
    :ok = Room.join(id, 1, "Chủ")
    :ok = Room.start(id, 1)
    assert {:error, _} = Room.tickets(id, 1, 3)
    assert Room.view(id, 1).call_ms == 2000

    {:ok, qt} = HacLong.Accounts.register(%{"username" => "qt_loto", "password" => "password123"})

    HacLong.Admin.log!(
      qt,
      "loto_state",
      nil,
      %{"settings" => %{"call_ms" => 4000, "rac" => 1}},
      nil
    )

    :persistent_term.erase({Settings, :overrides})
    assert Settings.overrides() == %{"call_ms" => 4000}
    assert {:ok, %{}} = Settings.set(%{"reset" => true})
  end
end
