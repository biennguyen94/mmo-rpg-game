defmodule HacLong.XiDach.RoomTest do
  use ExUnit.Case, async: false
  alias HacLong.XiDach.Room

  defp open(opts \\ []) do
    {:ok, id} = Room.open(Keyword.merge([stake: 0, bot_ms: 10, turn_ms: 5_000], opts))
    id
  end

  defp wait(id, uid, fun, n \\ 200) do
    v = Room.view(id, uid)

    cond do
      fun.(v) -> v
      n == 0 -> flunk("hết giờ chờ: #{inspect(v, limit: 5)}")
      true -> Process.sleep(10) && wait(id, uid, fun, n - 1)
    end
  end

  test "mở bàn, máy chơi, ván tự chạy tới xong khi người làm cái xét hết" do
    id = open()
    :ok = Room.join(id, 1, "Chủ")
    :ok = Room.add_bot(id, 1)
    :ok = Room.add_bot(id, 1)
    :ok = Room.start_game(id, 1)
    v = Room.view(id, 1)
    assert v.dealer == 1 and v.round == 1
    # các máy (nhà con) đánh xong thì tới cái
    v = wait(id, 1, &(&1.status == "waiting" or &1.phase == :dealer))

    if v.status == "playing" do
      # cái rút tới khi đủ điểm rồi xét hết
      draw_until_ready(id, v)
      :ok = Room.check_all(id, 1)
      v = Room.view(id, 1)
      assert v.status == "waiting"
    end

    v = Room.view(id, 1)
    assert Enum.all?(v.seats, &(&1.dealer or &1.result != nil))
    # ván xong: thấy hết bài
    assert Enum.all?(v.seats, &is_list(&1.cards))
  end

  defp draw_until_ready(id, v) do
    if v.dealer_ready or v.phase != :dealer do
      v
    else
      Room.draw(id, 1)
      draw_until_ready(id, Room.view(id, 1))
    end
  end

  test "khoe bài: lá đã khoe ai cũng thấy, lá khác vẫn úp; không khoe lá của người khác" do
    id = open(bot_ms: 60_000)
    :ok = Room.join(id, 1, "A")
    :ok = Room.join(id, 2, "B")
    :ok = Room.start_game(id, 1)
    v = Room.view(id, 2)

    if v.status == "playing" do
      [c1 | _] = Enum.find(v.seats, &(&1.id == 2)).cards
      {:error, _} = Room.show(id, 1, [c1])
      :ok = Room.show(id, 2, [c1])
      b = Enum.find(Room.view(id, 1).seats, &(&1.id == 2))
      assert b.shown == [c1]
      assert b.cards == nil or b.result != nil
    end
  end

  test "lượt nhà cái: 30 giây + 3 giây mỗi nhà con chưa xét, tối đa 60; nhà con 20 giây" do
    g = %HacLong.XiDach.Game{phase: :dealer, players: Enum.to_list(1..3), results: %{1 => %{}}}
    assert Room.turn_length(%{game: g, turn_ms: 20_000}) == 36_000
    g14 = %{g | players: Enum.to_list(1..14), results: %{}}
    assert Room.turn_length(%{game: g14, turn_ms: 20_000}) == 60_000
    assert Room.turn_length(%{game: %{g | phase: :players}, turn_ms: 20_000}) == 20_000
  end

  test "chủ phòng: máy dễ / thường, đổi cược (bàn có máy chỉ cược 0), ẩn khỏi sảnh" do
    id = open()
    :ok = Room.join(id, 1, "A")
    :ok = Room.join(id, 2, "B")
    :ok = Room.set_stake(id, 1, 500)
    assert Enum.find(Room.list(), &(&1.id == id)).stake == 500
    {:error, _} = Room.set_stake(id, 2, 0)
    {:error, _} = Room.add_bot(id, 1, :easy)
    :ok = Room.set_stake(id, 1, 0)
    :ok = Room.add_bot(id, 1, :easy)
    :ok = Room.add_bot(id, 1, :normal)
    names = Enum.map(Room.view(id, 1).seats, & &1.name)
    assert "Máy dễ 1" in names and "Máy 2" in names
    {:error, _} = Room.set_stake(id, 1, 100)
    :ok = Room.set_private(id, 1, true)
    assert Room.view(id, 1).private
    refute Enum.any?(Room.list(), &(&1.id == id))
  end

  test "mất kết nối: vào lại trước hạn vẫn trong ván; quá hạn thì bị loại (thua)" do
    {:ok, id} = Room.open(stake: 0, bot_ms: 60_000, disconnect_ms: 150)
    :ok = Room.join(id, 1, "A")
    me = self()

    pid =
      spawn(fn ->
        Room.join(id, 2, "B")
        send(me, :joined)
        receive do: (:stop -> :ok)
      end)

    assert_receive :joined
    :ok = Room.start_game(id, 1)
    send(pid, :stop)
    Process.sleep(50)
    assert Enum.find(Room.view(id, 1).seats, &(&1.id == 2)).connected == false
    :ok = Room.join(id, 2, "B")
    Process.sleep(200)
    assert Enum.any?(Room.view(id, 1).seats, &(&1.id == 2))
  end

  test "người khác không thấy bài chưa lật" do
    id = open(bot_ms: 60_000)
    :ok = Room.join(id, 1, "A")
    :ok = Room.join(id, 2, "B")
    :ok = Room.start_game(id, 1)
    v = Room.view(id, 2)
    me = Enum.find(v.seats, &(&1.id == 2))
    other = Enum.find(v.seats, &(&1.id == 1))
    assert is_list(me.cards)
    assert other.cards in [nil, false] or other.result != nil or v.status == "waiting"
  end

  # nhà cái của ván vừa chia (ván có thể đã xong ngay nếu có xì dách / xì bàng)
  defp game_dealer(id), do: Enum.find(Room.view(id, 1).seats, & &1.game_dealer).id

  test "xoay vòng: ván sau người kế làm cái; đề xuất phải đồng ý" do
    id = open(dealer_mode: :rotate)
    :ok = Room.join(id, 1, "A")
    :ok = Room.join(id, 2, "B")
    :ok = Room.join(id, 3, "C")
    :ok = Room.start_game(id, 1)
    assert game_dealer(id) == 1
    finish(id)
    :ok = Room.start_game(id, 1)
    assert game_dealer(id) == 2
    finish(id)

    :ok = Room.propose(id, 1, 3)
    assert %{to: 3} = Room.view(id, 1).proposal
    {:error, _} = Room.answer(id, 2, true)
    :ok = Room.answer(id, 3, true)
    v = Room.view(id, 1)
    assert v.mode == :fixed and v.dealer == 3
    # nhận làm cái thì thành chủ phòng: người chia bài từ giờ là C
    assert v.host == 3
    {:error, _} = Room.start_game(id, 1)
    :ok = Room.start_game(id, 3)
    assert game_dealer(id) == 3
    finish(id)
    :ok = Room.start_game(id, 3)
    assert game_dealer(id) == 3
  end

  test "nhà con rời giữa ván thua; chỉ chủ phòng chia bài; bàn có máy không cược" do
    id = open(bot_ms: 60_000)
    :ok = Room.join(id, 1, "A")
    :ok = Room.join(id, 2, "B")
    {:error, _} = Room.start_game(id, 2)
    :ok = Room.start_game(id, 1)
    v = Room.view(id, 1)

    if v.status == "playing" do
      :ok = Room.leave(id, 2)
      v = Room.view(id, 1)
      assert v.status == "waiting"
    end

    id2 = open(stake: 100)
    assert {:error, _} = Room.add_bot(id2, 1)
  end

  # chơi hết ván: nhà con dằn, cái rút tới đủ rồi xét hết
  defp finish(id) do
    v = Room.view(id, 1)

    cond do
      v.status == "waiting" ->
        :ok

      v.phase == :players ->
        Room.stand(id, v.current)
        finish(id)

      v.phase == :dealer ->
        d = v.dealer

        case Room.check_all(id, d) do
          :ok -> :ok
          _ -> Room.draw(id, d)
        end

        finish(id)
    end
  end

  # anh yêu cầu 2026-11-22: 👁 của quản trị thấy cả lá sắp bốc trên bộ bài
  test "quản trị xem ẩn: bài cả bàn (trừ mình) và 5 lá sắp bốc đúng thứ tự rút; người ngoài không thấy gì" do
    id = open(bot_ms: 60_000)
    :ok = Room.join(id, 1, "Chủ")
    :ok = Room.add_bot(id, 1)
    :ok = Room.start_game(id, 1)

    %{hands: hands, deck: deck, values: values} = Room.peek(id, 1)
    assert map_size(hands) == 1 and not Map.has_key?(hands, "1")
    assert length(deck) == 5

    # điểm từng tay như lúc lật bài (quản trị khỏi đếm)
    game0 = :sys.get_state(Room.whereis(id)).game

    for {sid, v} <- values do
      cards = Enum.find_value(game0.hands, fn {s, c} -> if to_string(s) == sid, do: c end)
      assert v == Map.take(HacLong.XiDach.Game.value(cards), [:points, :kind])
    end

    assert Map.keys(values) == Map.keys(hands)

    # đúng là 5 lá trên cùng của bộ bài (lá bốc tiếp theo đứng đầu)
    game = :sys.get_state(Room.whereis(id)).game
    assert deck == Enum.map(Enum.take(game.deck, 5), &HacLong.TienLen.Card.to_code/1)

    assert Room.peek(id, 999) == %{hands: %{}, deck: [], values: %{}}
  end

  test "chờ chia bài xong (lá bay tới mọi ghế) máy mới rút; đồng hồ lượt cộng thời gian chia" do
    id = open(bot_ms: 10, deal_wait: true)
    :ok = Room.join(id, 1, "Chủ")
    :ok = Room.add_bot(id, 1)
    :ok = Room.start_game(id, 1)
    st = :sys.get_state(Room.whereis(id))

    # 2 người × 2 lá × 90 ms + 700 ms (so theo mốc thật `deal_until`, máy bận cũng không lệch)
    left = st.deal_until - System.monotonic_time(:millisecond)
    assert left <= 1060
    assert st.turn_total > st.turn_ms
    g0 = st.game

    # trước mốc chia xong: máy chưa rút
    if left > 150 do
      Process.sleep(left - 120)
      assert System.monotonic_time(:millisecond) < st.deal_until
      assert :sys.get_state(Room.whereis(id)).game == g0
    end

    # sau mốc: máy đã rút / dằn
    wait = fn wait, n ->
      cond do
        :sys.get_state(Room.whereis(id)).game != g0 -> :ok
        n == 0 -> :timeout
        true -> Process.sleep(50) && wait.(wait, n - 1)
      end
    end

    # chỉ khi đầu ván đúng là lượt máy (máy được chia xì bàng / xì dách thì không rút, lượt sang nhà cái người)
    bot_turn? = Enum.any?(st.seats, &(&1.id == st.game.current and &1.bot))
    if bot_turn?, do: assert(wait.(wait, 60) == :ok)
  end
end
