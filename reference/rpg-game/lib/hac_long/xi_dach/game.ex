defmodule HacLong.XiDach.Game do
  @moduledoc """
  Xì Dách (DECISIONS "Xì Dách: luật"): một ván, hàm thuần (không tiến trình, không ngẫu nhiên ngoài `seed`).

  - 1 bộ 52 lá (`HacLong.TienLen.Card`), 1 nhà cái + 1–14 nhà con, mỗi người 2 lá, chia từ người sau nhà cái.
  - Điểm: 2–10 theo số, J/Q/K = 10, Át = 1, 10 hoặc 11 (chọn có lợi nhất); từ 4 lá trở lên Át chỉ tính 1.
  - Bài đặc biệt lúc chia (lật ngay): **Xì bàng** (2 Át, ×2) > **Xì dách** (Át + 10/J/Q/K, ×1). Nhà cái có bài đặc biệt thì
    ván xử luôn: cùng loại hòa, nhà con mạnh hơn thắng theo bài mình, còn lại thua theo bài cái. Nhà con có bài đặc biệt
    (cái không có) thì thắng luôn.
  - Nhà con lần lượt rút (tối đa 5 lá) hoặc dằn. Rút quá 21 hoặc đủ 5 lá thì tự dằn. **Ngũ linh** (5 lá ≤ 21) không lật,
    chờ cái xét.
  - Nhà cái rút sau; được **xét bài** (so với từng nhà con) khi 2 lá đã đủ 15, hoặc từ 3 lá đủ 16 (cái đã quắc / ngũ
    linh thì xét được luôn). Kết quả tính ở lúc xét; cái rút thêm sau đó không đổi kết quả đã xét.
  - So khi xét (`compare/3`): nhà con dằn khi còn non (< 16, chưa ngũ linh) thua ×2; nhà con quắc: cái cũng quắc thì
    hòa, không thì thua ×1 (quắc trên 27 thua ×2); cái quắc thì nhà con còn lại thắng ×1; ngũ linh gặp ngũ linh thì ít
    điểm hơn thắng; ngũ linh thắng bài thường; bài thường so điểm, bằng nhau hòa.

  Kết quả mỗi nhà con: `%{outcome: :win | :lose | :push, mult: 0 | 1 | 2, why: chuỗi}` (thắng / thua theo nhà con).
  """
  alias HacLong.TienLen.{Card, Deck}

  defstruct [
    :dealer,
    players: [],
    deck: [],
    hands: %{},
    stood: MapSet.new(),
    results: %{},
    phase: :players,
    current: nil
  ]

  @type t :: %__MODULE__{}

  # ---------- điểm ----------

  @doc "Điểm của bài: `%{points, kind}`, kind `:xi_bang | :xi_dach | :ngu_linh | :quac | :normal`."
  def value(cards) do
    n = length(cards)
    aces = Enum.count(cards, &(&1.rank == 14))
    base = cards |> Enum.reject(&(&1.rank == 14)) |> Enum.map(&pip/1) |> Enum.sum()
    points = best(base, aces, n)

    kind =
      cond do
        n == 2 and aces == 2 -> :xi_bang
        n == 2 and aces == 1 and Enum.any?(cards, &(&1.rank in 10..13)) -> :xi_dach
        points > 21 -> :quac
        n == 5 -> :ngu_linh
        true -> :normal
      end

    %{points: points, kind: kind}
  end

  defp pip(%Card{rank: r}) when r in 11..13, do: 10
  defp pip(%Card{rank: 15}), do: 2
  defp pip(%Card{rank: r}), do: r

  # Át: từ 4 lá chỉ tính 1; dưới 4 lá chọn 1 / 10 / 11 sao cho cao nhất mà không quá 21 (không cách nào thì thấp nhất)
  defp best(base, aces, n) when n >= 4, do: base + aces

  defp best(base, aces, _n) do
    sums =
      Enum.reduce(1..aces//1, [base], fn _, acc -> for s <- acc, a <- [1, 10, 11], do: s + a end)

    ok = Enum.filter(sums, &(&1 <= 21))
    if ok == [], do: Enum.min(sums), else: Enum.max(ok)
  end

  defp special_rank(:xi_bang), do: 2
  defp special_rank(:xi_dach), do: 1
  defp special_rank(_), do: 0

  defp special_mult(:xi_bang), do: 2
  defp special_mult(_), do: 1

  defp special_name(:xi_bang), do: "Xì bàng"
  defp special_name(:xi_dach), do: "Xì dách"

  # ---------- ván ----------

  @doc "Chia ván mới: `seats` (thứ tự ngồi), `dealer` (một ghế trong đó), `seed`. Trả `{game, events}`."
  def new(seats, dealer, seed) when length(seats) >= 2 do
    {before, [^dealer | rest]} = Enum.split_while(seats, &(&1 != dealer))
    players = rest ++ before
    order = players ++ [dealer]
    deck = Card.all() |> Deck.shuffle(seed)

    {hands, deck} =
      Enum.reduce(1..2, {Map.new(order, &{&1, []}), deck}, fn _, {h, d} ->
        Enum.reduce(order, {h, d}, fn s, {h, [c | d]} -> {Map.update!(h, s, &(&1 ++ [c])), d} end)
      end)

    g = %__MODULE__{dealer: dealer, players: players, deck: deck, hands: hands}
    dk = value(hands[dealer]).kind

    if special_rank(dk) > 0 do
      results =
        Map.new(players, fn s ->
          pk = value(hands[s]).kind

          r =
            cond do
              special_rank(pk) == special_rank(dk) ->
                res(:push, 0, "Cùng #{special_name(pk)} với cái")

              special_rank(pk) > special_rank(dk) ->
                res(:win, special_mult(pk), special_name(pk))

              true ->
                res(:lose, special_mult(dk), "Cái #{special_name(dk)}")
            end

          {s, r}
        end)

      {%{g | results: results, phase: :done},
       [{:dealer_special, dk}] ++ Enum.map(results, fn {s, r} -> {:result, s, r} end)}
    else
      {g, events} =
        Enum.reduce(players, {g, []}, fn s, {g, ev} ->
          pk = value(hands[s]).kind

          if special_rank(pk) > 0 do
            r = res(:win, special_mult(pk), special_name(pk))
            {%{g | results: Map.put(g.results, s, r)}, ev ++ [{:result, s, r}]}
          else
            {g, ev}
          end
        end)

      {advance(g), events}
    end
  end

  defp res(outcome, mult, why), do: %{outcome: outcome, mult: mult, why: why}

  # lượt kế: nhà con đầu tiên chưa xong (chưa có kết quả, chưa dằn); hết thì tới nhà cái
  defp advance(%{phase: :players} = g) do
    case Enum.find(
           g.players,
           &(not Map.has_key?(g.results, &1) and not MapSet.member?(g.stood, &1))
         ) do
      nil -> done_or(%{g | phase: :dealer, current: g.dealer})
      s -> %{g | current: s}
    end
  end

  defp advance(g), do: done_or(g)

  defp done_or(g) do
    if Enum.all?(g.players, &Map.has_key?(g.results, &1)),
      do: %{g | phase: :done, current: nil},
      else: g
  end

  @doc "Nhà cái đã được xét bài chưa (2 lá đủ 15, từ 3 lá đủ 16; đã quắc / ngũ linh thì được)."
  def dealer_ready?(g) do
    cards = g.hands[g.dealer]
    v = value(cards)
    v.kind in [:quac, :ngu_linh] or v.points >= if(length(cards) == 2, do: 15, else: 16)
  end

  @doc "Rút một lá (nhà con tới lượt, hoặc nhà cái lúc của cái). `{:ok, game, events}` / `{:error, lý_do}`."
  def draw(%{phase: :players, current: s} = g, s) do
    cards = g.hands[s]

    cond do
      length(cards) >= 5 ->
        {:error, "Đã đủ 5 lá."}

      true ->
        {g, c} = take(g, s)
        v = value(g.hands[s])

        if v.kind in [:quac, :ngu_linh] or length(g.hands[s]) >= 5,
          do: {:ok, advance(%{g | stood: MapSet.put(g.stood, s)}), [{:drew, s, c}, {:stood, s}]},
          else: {:ok, g, [{:drew, s, c}]}
    end
  end

  def draw(%{phase: :dealer, dealer: d} = g, d) do
    v = value(g.hands[d])

    cond do
      length(g.hands[d]) >= 5 -> {:error, "Đã đủ 5 lá."}
      v.kind == :quac -> {:error, "Đã quắc."}
      true -> (fn {g, c} -> {:ok, g, [{:drew, d, c}]} end).(take(g, d))
    end
  end

  def draw(_g, _s), do: {:error, "Chưa tới lượt."}

  defp take(%{deck: [c | rest]} = g, s),
    do: {%{g | deck: rest, hands: Map.update!(g.hands, s, &(&1 ++ [c]))}, c}

  @doc "Nhà con dằn (dừng rút). Dằn khi còn non bị phạt lúc xét."
  def stand(%{phase: :players, current: s} = g, s),
    do: {:ok, advance(%{g | stood: MapSet.put(g.stood, s)}), [{:stood, s}]}

  def stand(_g, _s), do: {:error, "Chưa tới lượt."}

  @doc "Nhà cái xét bài nhà con `target` (đủ điểm mới xét được)."
  def check(%{phase: :dealer} = g, target) do
    cond do
      target not in g.players or Map.has_key?(g.results, target) ->
        {:error, "Không xét được người này."}

      not dealer_ready?(g) ->
        {:error, "Cái chưa đủ điểm để xét (2 lá cần 15, từ 3 lá cần 16)."}

      true ->
        r = compare(g.hands[g.dealer], g.hands[target], MapSet.member?(g.stood, target))
        {:ok, done_or(%{g | results: Map.put(g.results, target, r)}), [{:result, target, r}]}
    end
  end

  def check(_g, _t), do: {:error, "Chưa tới lúc xét bài."}

  @doc "Nhà cái xét mọi nhà con còn lại."
  def check_all(%{phase: :dealer} = g) do
    if dealer_ready?(g) do
      Enum.reduce(g.players, {:ok, g, []}, fn s, {:ok, g, ev} ->
        if Map.has_key?(g.results, s),
          do: {:ok, g, ev},
          else: (fn {:ok, g2, e} -> {:ok, g2, ev ++ e} end).(check(g, s))
      end)
    else
      {:error, "Cái chưa đủ điểm để xét (2 lá cần 15, từ 3 lá cần 16)."}
    end
  end

  def check_all(_g), do: {:error, "Chưa tới lúc xét bài."}

  @doc "Bỏ một nhà con khỏi ván (rời bàn): chưa có kết quả thì thua ×1. Nhà cái rời: mọi nhà con chưa xét thắng ×1."
  def remove(%{phase: :done} = g, _s), do: {g, []}

  def remove(%{dealer: d} = g, d) do
    left =
      for s <- g.players, not Map.has_key?(g.results, s), do: {s, res(:win, 1, "Cái bỏ chạy")}

    {%{g | results: Map.merge(g.results, Map.new(left)), phase: :done, current: nil},
     Enum.map(left, fn {s, r} -> {:result, s, r} end)}
  end

  def remove(g, s) do
    if s in g.players and not Map.has_key?(g.results, s) do
      r = res(:lose, 1, "Bỏ chạy")
      g = %{g | results: Map.put(g.results, s, r), stood: MapSet.put(g.stood, s)}
      g = if g.current == s, do: advance(g), else: done_or(g)
      {g, [{:result, s, r}]}
    else
      {g, []}
    end
  end

  @doc "Hết giờ: nhà con non thì rút, đủ thì dằn; nhà cái chưa đủ điểm thì rút, đủ thì xét hết."
  def timeout(%{phase: :players, current: s} = g) do
    if value(g.hands[s]).points < 16, do: draw(g, s), else: stand(g, s)
  end

  def timeout(%{phase: :dealer} = g) do
    if dealer_ready?(g), do: check_all(g), else: draw(g, g.dealer)
  end

  def timeout(_g), do: {:error, "Ván đã xong."}

  @doc """
  So bài lúc nhà cái xét (`dealer` bài cái lúc đó, `player` bài nhà con, `stood?` nhà con đã tự dằn). Kết quả theo nhà con.
  """
  def compare(dealer, player, stood? \\ true) do
    d = value(dealer)
    p = value(player)

    cond do
      p.kind == :normal and p.points < 16 and stood? ->
        # 2 lá gọi là dằn, từ 3 lá là dừng (anh yêu cầu 2026-11-21)
        res(:lose, 2, "#{if length(player) == 2, do: "Dằn", else: "Dừng"} non (#{p.points})")

      p.kind == :quac and d.kind == :quac ->
        res(:push, 0, "Cùng quắc")

      p.kind == :quac ->
        res(:lose, if(p.points > 27, do: 2, else: 1), "Quắc #{p.points}")

      d.kind == :quac ->
        res(:win, 1, "Cái quắc")

      p.kind == :ngu_linh and d.kind == :ngu_linh ->
        cond do
          p.points < d.points -> res(:win, 1, "Ngũ linh nhỏ hơn")
          p.points > d.points -> res(:lose, 1, "Ngũ linh lớn hơn")
          true -> res(:push, 0, "Ngũ linh bằng điểm")
        end

      p.kind == :ngu_linh ->
        res(:win, 1, "Ngũ linh")

      d.kind == :ngu_linh ->
        res(:lose, 1, "Cái ngũ linh")

      p.points > d.points ->
        res(:win, 1, "#{p.points} hơn #{d.points}")

      p.points < d.points ->
        res(:lose, 1, "#{p.points} thua #{d.points}")

      true ->
        res(:push, 0, "Bằng điểm #{p.points}")
    end
  end
end
