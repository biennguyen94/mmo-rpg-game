defmodule HacLong.Loto.Game do
  @moduledoc """
  Lô tô kiểu Việt Nam (DECISIONS "Lô tô"): hàm thuần, ngẫu nhiên chỉ từ `seed`.

  - Tờ dò 9 hàng × 9 cột. Cột `c` (0..8) chứa số trong dải `range/1` (cột 0: 1–9, cột 1: 10–19 … cột 8: 80–90). Mỗi hàng
    đúng 5 số, 4 ô trống. Trong một tờ không có số trùng; mỗi cột xếp từ nhỏ tới lớn từ trên xuống.
  - Người hô rút lần lượt hết 1..90 theo thứ tự `draw_order/1`.
  - Kinh: một hàng có đủ 5 số đã hô (`kinh_rows/2`). Chờ: hàng chỉ còn thiếu 1 số (`waiting/2`).
  - Chia quỹ (`payout/3`): người thua mất tiền tờ; phần đó trừ `cut` (vào hệ thống) chia đều cho người kinh. Tiền tờ của
    chính người kinh giữ nguyên.
  """

  @rows 9
  @per_row 5

  @doc "Dải số của cột `c` (0..8)."
  def range(0), do: 1..9
  def range(8), do: 80..90
  def range(c) when c in 1..7, do: (c * 10)..(c * 10 + 9)

  @doc "Một tờ dò từ `seed`: danh sách 9 hàng, mỗi hàng 9 ô (số hoặc nil)."
  def ticket(seed) do
    :rand.seed(:exsss, {seed, seed * 7 + 3, seed * 31 + 11})
    # mỗi hàng chọn 5 cột
    cols_of_row = for _ <- 1..@rows, do: Enum.take_random(0..8, @per_row) |> Enum.sort()

    # mỗi cột: lấy đủ số cho các hàng có ô ở cột đó, xếp tăng dần từ trên xuống
    by_col =
      for c <- 0..8, into: %{} do
        rows = for {cs, r} <- Enum.with_index(cols_of_row), c in cs, do: r
        nums = range(c) |> Enum.take_random(length(rows)) |> Enum.sort()
        {c, Map.new(Enum.zip(rows, nums))}
      end

    for r <- 0..(@rows - 1) do
      for c <- 0..8, do: Map.get(by_col[c], r)
    end
  end

  @doc "Các số của tờ (45 số)."
  def numbers(ticket), do: ticket |> List.flatten() |> Enum.reject(&is_nil/1)

  @doc "Thứ tự hô 1..90 từ `seed`."
  def draw_order(seed) do
    :rand.seed(:exsss, {seed, seed * 13 + 5, seed * 17 + 1})
    Enum.shuffle(1..90)
  end

  @doc "Chỉ số các hàng đã đủ 5 số trong `called` (MapSet)."
  def kinh_rows(ticket, called) do
    for {row, i} <- Enum.with_index(ticket),
        nums = Enum.reject(row, &is_nil/1),
        Enum.all?(nums, &MapSet.member?(called, &1)),
        do: i
  end

  @doc "Tờ đã kinh chưa."
  def kinh?(ticket, called), do: kinh_rows(ticket, called) != []

  @doc "Các số mà hô ra thì tờ kinh ngay (hàng chỉ còn thiếu 1 số)."
  def waiting(ticket, called) do
    ticket
    |> Enum.flat_map(fn row ->
      case Enum.reject(row, &(is_nil(&1) or MapSet.member?(called, &1))) do
        [n] -> [n]
        _ -> []
      end
    end)
    |> Enum.uniq()
    |> Enum.sort()
  end

  @doc """
  Chia quỹ: `costs` `%{người => tiền tờ đã mua}`, `winners` danh sách người kinh, `cut` phần hệ thống (0..1).
  Trả `%{nets: %{người => ăn / thua}, house: tiền vào hệ thống, debts: [%{from, to, amount}]}` — `to: :house` là phần hệ
  thống. Người thua trả tiền tờ: (1 − cut) chia đều cho người kinh (dư lẻ cho người kinh đầu), còn lại vào hệ thống.
  """
  def payout(costs, winners, cut) do
    winners = Enum.uniq(winners)
    k = length(winners)

    if k == 0 do
      %{nets: Map.new(costs, fn {id, _} -> {id, 0} end), house: 0, debts: []}
    else
      losers = for {id, c} <- costs, id not in winners, c > 0, do: {id, c}

      debts =
        Enum.flat_map(losers, fn {id, c} ->
          h = round(c * cut)
          share = c - h
          each = div(share, k)
          extra = share - each * k

          house = if h > 0, do: [%{from: id, to: :house, amount: h}], else: []

          pays =
            winners
            |> Enum.with_index()
            |> Enum.map(fn {w, i} ->
              %{from: id, to: w, amount: each + if(i == 0, do: extra, else: 0)}
            end)
            |> Enum.filter(&(&1.amount > 0))

          house ++ pays
        end)

      nets =
        Enum.reduce(debts, Map.new(costs, fn {id, _} -> {id, 0} end), fn d, acc ->
          acc = Map.update(acc, d.from, -d.amount, &(&1 - d.amount))
          if d.to == :house, do: acc, else: Map.update(acc, d.to, d.amount, &(&1 + d.amount))
        end)

      %{
        nets: nets,
        house: debts |> Enum.filter(&(&1.to == :house)) |> Enum.map(& &1.amount) |> Enum.sum(),
        debts: debts
      }
    end
  end
end
