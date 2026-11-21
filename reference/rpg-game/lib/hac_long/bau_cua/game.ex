defmodule HacLong.BauCua.Game do
  @moduledoc """
  Bầu Cua Tôm Cá (DECISIONS "Bầu Cua Tôm Cá"): hàm thuần, ngẫu nhiên chỉ từ `seed`.

  6 ô `bau cua tom ca ga nai`, 3 hột. Đặt X vào một ô: ô đó ra N hột (N ≥ 1) thì nhà cái trả X × N (tiền đặt vẫn của mình),
  không ra hột nào thì mất X cho nhà cái. Nhà cái gánh trường hợp xấu nhất `max_liability/1` = 3 × tổng tiền ô bị đặt nhiều nhất.
  """

  @symbols ~w(bau cua tom ca ga nai)

  @doc "Các ô theo thứ tự trên chiếu."
  def symbols, do: @symbols

  @doc "Lắc 3 hột từ `seed` (số nguyên)."
  def roll(seed) do
    :rand.seed(:exsss, {seed, seed * 7 + 1, seed * 13 + 3})
    for _ <- 1..3, do: Enum.at(@symbols, :rand.uniform(6) - 1)
  end

  @doc "Tiền thắng / thua của một người: `bets` `%{ô => tiền}`, `dice` 3 ô. Dương là nhà cái trả, âm là trả nhà cái."
  def net(bets, dice) do
    Enum.reduce(bets, 0, fn {sym, amt}, acc ->
      case Enum.count(dice, &(&1 == sym)) do
        0 -> acc - amt
        n -> acc + amt * n
      end
    end)
  end

  @doc "Tổng tiền đặt theo ô của cả bàn: `%{ô => tổng}`."
  def totals(all_bets) do
    Enum.reduce(all_bets, %{}, fn {_uid, bets}, acc ->
      Enum.reduce(bets, acc, fn {sym, amt}, a -> Map.update(a, sym, amt, &(&1 + amt)) end)
    end)
  end

  @doc "Nhà cái phải trả tối đa bao nhiêu (3 hột cùng ra ô bị đặt nhiều nhất)."
  def max_liability(all_bets) do
    case totals(all_bets) |> Map.values() do
      [] -> 0
      vs -> 3 * Enum.max(vs)
    end
  end
end
