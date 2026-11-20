defmodule HacLong.XiDach.GameTest do
  use ExUnit.Case, async: true
  alias HacLong.TienLen.Card
  alias HacLong.XiDach.Game

  defp c(codes), do: Card.parse_many!(codes)
  defp v(codes), do: Game.value(c(codes))

  describe "value/1" do
    test "J/Q/K = 10, số theo số" do
      assert %{points: 20, kind: :normal} = v("KS QH")
      assert %{points: 17, kind: :normal} = v("7S 10H")
    end

    test "Át 1/10/11 dưới 4 lá" do
      assert %{points: 21, kind: :xi_dach} = v("AS KH")
      assert %{points: 18, kind: :normal} = v("AS 7H")
      assert %{points: 21, kind: :normal} = v("AS 5H 5C")
      assert %{points: 16, kind: :normal} = v("AS 6H 9C")
      assert %{points: 21, kind: :normal} = v("AS AH QC")
    end

    test "từ 4 lá Át chỉ tính 1" do
      assert %{points: 13, kind: :normal} = v("AS 2H 3C 7D")
    end

    test "xì bàng, ngũ linh, quắc" do
      assert %{kind: :xi_bang} = v("AS AH")
      assert %{points: 15, kind: :ngu_linh} = v("AS 2H 3C 4D 5S")
      assert %{points: 22, kind: :quac} = v("KS 5H 7C")
      assert %{points: 28, kind: :quac} = v("KS QH 8C")
    end
  end

  describe "compare/3 (theo nhà con)" do
    test "dằn non phạt ×2" do
      assert %{outcome: :lose, mult: 2} = Game.compare(c("10S 7H"), c("10H 5C"))
    end

    test "cùng quắc hòa; nhà con quắc thua ×1, trên 27 ×2" do
      assert %{outcome: :push} = Game.compare(c("10S 6H 9C"), c("10H 5C 9D"))
      assert %{outcome: :lose, mult: 1} = Game.compare(c("10S 7H"), c("10H 5C 9D"))
      assert %{outcome: :lose, mult: 2} = Game.compare(c("10S 7H"), c("10H QC 9D"))
      assert %{outcome: :push} = Game.compare(c("10S 6H 9C"), c("10H QC 9D"))
    end

    test "cái quắc thì nhà con thắng ×1" do
      assert %{outcome: :win, mult: 1} = Game.compare(c("10S 6H 9C"), c("10H 7C"))
    end

    test "ngũ linh" do
      assert %{outcome: :win} = Game.compare(c("10S QH"), c("AS 2H 3C 4D 5S"))
      assert %{outcome: :lose} = Game.compare(c("AS 2H 3C 4D 5S"), c("10S QH"))
      assert %{outcome: :win} = Game.compare(c("AH 2C 3D 4S 6H"), c("AS 2H 3C 4D 5S"))
      assert %{outcome: :lose} = Game.compare(c("AS 2H 3C 4D 5S"), c("AH 2C 3D 4S 6H"))
    end

    test "so điểm" do
      assert %{outcome: :win} = Game.compare(c("10S 7H"), c("10H 9C"))
      assert %{outcome: :lose} = Game.compare(c("10S 9H"), c("10H 7C"))
      assert %{outcome: :push} = Game.compare(c("10S 8H"), c("10H 8C"))
    end
  end

  # tìm seed cho ván không ai có bài đặc biệt
  defp plain_game(seats, dealer) do
    Enum.find_value(1..500, fn seed ->
      {g, ev} = Game.new(seats, dealer, seed)
      if ev == [] and g.phase == :players, do: g
    end)
  end

  test "chia 2 lá, nhà con đi trước theo thứ tự sau cái" do
    g = plain_game([:a, :b, :c], :b)
    assert g.players == [:c, :a]
    assert g.current == :c
    assert Enum.all?(g.hands, fn {_, h} -> length(h) == 2 end)
    assert length(g.deck) == 52 - 6
  end

  test "luồng ván: rút, dằn, cái xét, kết quả lúc xét không đổi" do
    g = plain_game([:d, :p1, :p2], :d)

    g = %{
      g
      | hands: %{g.hands | d: c("10S 6H"), p1: c("10H 9C"), p2: c("8D 9D")},
        deck: c("5S 7C 3H 9S") ++ g.deck
    }

    {:ok, g, _} = Game.stand(g, :p1)
    assert g.current == :p2
    {:error, _} = Game.draw(g, :p1)
    {:ok, g, _} = Game.draw(g, :p2)
    # p2: 8+9+5 = 22 quắc → tự dằn
    assert g.phase == :dealer and g.current == :d
    # cái 16 xét p2 quắc: thua ×1
    {:ok, g, [{:result, :p2, %{outcome: :lose, mult: 1}}]} = Game.check(g, :p2)
    # cái rút 7 → 23 quắc; p1 thắng; p2 vẫn thua
    {:ok, g, _} = Game.draw(g, :d)
    {:ok, g, _} = Game.check(g, :p1)
    assert g.results.p1.outcome == :win
    assert g.results.p2.outcome == :lose
    assert g.phase == :done
  end

  test "cái chưa đủ điểm không được xét" do
    g = plain_game([:d, :p1], :d)
    g = %{g | hands: %{g.hands | d: c("10S 4H"), p1: c("10H 9C")}, deck: c("AC 2S") ++ g.deck}
    {:ok, g, _} = Game.stand(g, :p1)
    {:error, _} = Game.check(g, :p1)
    # 2 lá 15 thì xét được
    g15 = %{g | hands: %{g.hands | d: c("10S 5H")}}
    assert Game.dealer_ready?(g15)
    # 3 lá 15 thì chưa
    {:ok, g, _} = Game.draw(g, :d)
    refute Game.dealer_ready?(g)
    {:ok, g, _} = Game.draw(g, :d)
    assert Game.dealer_ready?(g)
  end

  test "bài đặc biệt lúc chia" do
    seed =
      Enum.find(1..5000, fn s ->
        {g, _} = Game.new([:d, :p1], :d, s)
        Game.value(g.hands[:p1]).kind == :xi_dach and Game.value(g.hands[:d]).kind == :normal
      end)

    {g, ev} = Game.new([:d, :p1], :d, seed)
    assert [{:result, :p1, %{outcome: :win, mult: 1}}] = ev
    assert g.phase == :done
  end

  test "bỏ chạy: nhà con thua ×1, cái bỏ chạy nhà con thắng" do
    g = plain_game([:d, :p1, :p2], :d)
    {g1, [{:result, :p1, %{outcome: :lose}}]} = Game.remove(g, :p1)
    assert g1.current == :p2
    {g2, ev} = Game.remove(g, :d)
    assert length(ev) == 2 and g2.phase == :done
  end

  test "hết giờ: non thì rút, đủ thì dằn" do
    g = plain_game([:d, :p1], :d)
    g = %{g | hands: %{g.hands | p1: c("10H 9C")}}
    {:ok, g, [{:stood, :p1}]} = Game.timeout(g)
    assert g.phase == :dealer
  end
end
