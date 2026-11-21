# Đội hình và tiêu chí "hấp dẫn" cho trùm sự kiện nhiều người (DECISIONS "Mô phỏng trùm sự kiện nhiều người").
# Dùng chung cho scripts/balance/event_sim.exs (báo cáo) và test/balance/event_boss_balance_test.exs (kiểm tra).
Code.require_file("scripts/pvp/build.exs")

defmodule EventCases do
  alias HacLong.Game.EventSim

  @classes ~w(dk dw elf mg)
  @tiers [0, 2, 4, 6, 8, 10]
  def tiers, do: @tiers

  # Ba kiểu nhân vật ở mỗi mốc CS:
  #  yếu  — người vừa đạt mốc (đồ theo hồ sơ chơi thật, scripts/pvp/tier_profile.json)
  #  khá  — đã cày thêm: ép +7, 2 dòng, 2 Excellent, cánh 2 +7, tháp +30, May mắn (sát ngưỡng Thức Tỉnh)
  #  mạnh — đồ tối đa (+11 full Excellent, cánh 3, tháp 100, Long Vương) ở mốc đó
  def build(:yeu, cls, k), do: Max.tier(cls, k, max: false) |> elem(0)

  def build(:kha, cls, k) do
    row = Max.profile()["tiers"][to_string(k)]

    over = %{
      up: max(row["up"], 7),
      opt: max(row["opt"], 2),
      exc: max(row["exc"], 2),
      wing: max(row["wing"], 2),
      wing_up: max(row["wing_up"], 7),
      tower: min(100, row["tower"] + 30),
      luck: true,
      skill: true
    }

    Max.tier(cls, k, max: false, over: over) |> elem(0)
  end

  def build(:manh, cls, k), do: Max.build(cls, rebirths: k)

  @doc "Bộ nhớ đệm nhân vật {kiểu, lớp, mốc} (dựng một lần, vài giây)."
  def cache do
    for kind <- [:yeu, :kha, :manh], cls <- @classes, k <- @tiers, into: %{} do
      {{kind, cls, k}, build(kind, cls, k)}
    end
  end

  # Đội hình: {nhãn, [kiểu…], [vòng vào trận…] | nil}. Tổ đội (Thạch Long Ẩn, Kalima) tối đa 3 người
  @party [
    {"1 yếu", [:yeu], nil},
    {"2 yếu", [:yeu, :yeu], nil},
    {"3 yếu", [:yeu, :yeu, :yeu], nil},
    {"1 khá", [:kha], nil},
    {"3 khá", [:kha, :kha, :kha], nil},
    {"1 mạnh", [:manh], nil},
    {"2 mạnh", [:manh, :manh], nil},
    {"3 mạnh", [:manh, :manh, :manh], nil},
    {"mạnh + yếu", [:manh, :yeu], nil},
    {"yếu + mạnh", [:yeu, :manh], nil},
    {"mạnh + 2 yếu", [:manh, :yeu, :yeu], nil},
    {"mạnh + khá + yếu", [:manh, :kha, :yeu], nil},
    {"2 yếu, mạnh vào vòng 5", [:yeu, :yeu, :manh], [0, 0, 5]}
  ]
  @room @party ++
          [
            {"6 yếu", List.duplicate(:yeu, 6), nil},
            {"mạnh + 5 yếu", [:manh | List.duplicate(:yeu, 5)], nil},
            {"3 mạnh + 3 yếu", [:manh, :yeu, :manh, :yeu, :manh, :yeu], nil}
          ]

  def comps(e) when e in [:secret, :kal], do: @party
  def comps(_e), do: @room

  @doc "Chạy `n` trận một đội hình ở mốc `k`; lớp xoay vòng theo lượt chạy. Gom số liệu."
  def measure(cache, e, k, {_label, kinds, join}, n) do
    runs =
      for i <- 1..n do
        :rand.seed(:exsss, {i, k, :erlang.phash2({e, kinds})})

        ps =
          kinds
          |> Enum.with_index()
          |> Enum.map(fn {kind, j} -> cache[{kind, Enum.at(@classes, rem(i + j, 4)), k}] end)

        EventSim.run(ps, e, join: join)
      end

    wins = Enum.filter(runs, &(&1.result == "win"))
    fs = for r <- runs, {f, kind} <- Enum.zip(r.fighters, kinds), do: {kind, f, r}
    by = fn kind -> for {^kind, f, _} <- fs, do: f end
    yeu_win = for {:yeu, f, r} <- fs, r.result == "win", do: f

    %{
      win: length(wins) / n,
      rounds: median(Enum.map(wins, & &1.rounds)),
      rounds_all: median(Enum.map(runs, & &1.rounds)),
      max: median(Enum.map(runs, & &1.max)),
      base: median(Enum.map(runs, & &1.base)),
      yeu_share: median(Enum.map(yeu_win, & &1.share)),
      yeu_died: rate(by.(:yeu), & &1.died),
      manh_died: rate(by.(:manh), & &1.died),
      kha_died: rate(by.(:kha), & &1.died),
      awake: rate(fs |> Enum.map(&elem(&1, 1)), & &1.awakened),
      pots: median(Enum.map(Enum.map(fs, &elem(&1, 1)), & &1.potions)),
      n: n
    }
  end

  defp median([]), do: nil
  defp median(l), do: l |> Enum.sort() |> Enum.at(div(length(l), 2))
  defp rate([], _), do: nil
  defp rate(l, f), do: Enum.count(l, f) / length(l)

  # ---------- Tiêu chí ----------
  # Một vòng = mỗi người một lệnh (⚡ đánh nhanh: 0,6 giây; bấm tay ~1,5 giây).
  @min_rounds 6
  # so sánh tương đối giữa hai đội hình: chênh quá @tol mới tính (20 trận mỗi ô: sai số tỉ lệ thắng ~±11%)
  @tol 0.15
  @max_rounds 60

  @doc """
  Kiểm số liệu `res` (%{{e, k, label} => m}) theo tiêu chí; trả danh sách lỗi (chuỗi). Tiêu chí:

  1. Không chết quá nhanh: đội hình nào thắng cũng mất ≥ #{@min_rounds} vòng (trùm không gục sau vài đòn, kể cả cả
     tổ đội mạnh — mỗi người mạnh cộng máu chung).
  2. Không quá lâu: thắng trung vị ≤ #{@max_rounds} vòng.
  3. Người mạnh có thử thách: "1 mạnh" gặp bản Thức Tỉnh, mất ≥ 8 vòng, có uống bình.
  4. Người thường có đường thắng: tổ "3 yếu" thắng ≥ 50% ở Quảng Trường Quỷ / Lâu Đài Máu / Kalima; Thạch Long Ẩn (trùm
     hiếm, đánh tổ đội) ≥ 30%.
  5. Không "vách đá" ngưỡng Thức Tỉnh: "1 khá" thắng không kém "1 yếu" quá 15%; "3 khá" không kém "3 yếu" quá 15%.
  6. Thêm người không tệ đi: "2 yếu" ≥ "1 yếu" − 15%, "3 yếu" ≥ "2 yếu" − 15%; thêm người mạnh vào tổ người thường
     ("mạnh + 2 yếu", "2 yếu, mạnh vào vòng 5") thắng ≥ "3 yếu" − 5% và ≥ 90%.
  7. Xen kẽ công bằng: trong "mạnh + 2 yếu" (và "mạnh + 5 yếu"), mỗi người yếu góp ≥ 3% sát thương; người yếu gục
     ≤ 50%, hoặc không nhiều hơn tổ toàn người yếu cùng cỡ ("3 yếu" / "6 yếu") quá 15% (người mạnh vào không làm hại
     đồng đội yếu; trùm vốn khó với người yếu như Thạch Long Ẩn CS 10 thì so với chính tổ người yếu).
  8. Thứ tự vào không đổi kết quả nhiều: "mạnh + yếu" và "yếu + mạnh" chênh tỉ lệ thắng ≤ 15%, vòng chênh ≤ 30%.
  """
  def violations(res) do
    for {{e, k, label}, m} <- res, msg <- check(e, k, label, m, res), do: "#{EventSim.name(e)} CS #{k} · #{label}: #{msg}"
  end

  defp check(e, k, label, m, res) do
    get = fn l -> res[{e, k, l}] end
    w = fn l -> (get.(l) || %{win: 0})[:win] end
    # tổ toàn người yếu cùng cỡ với đội hình có người mạnh
    alone = get.(if label == "mạnh + 5 yếu", do: "6 yếu", else: "3 yếu")

    [
      m.rounds && m.rounds < @min_rounds && "thắng sau #{m.rounds} vòng (< #{@min_rounds}: quá nhanh)",
      m.rounds && m.rounds > @max_rounds && "thắng sau #{m.rounds} vòng (> #{@max_rounds}: quá lâu)",
      label == "1 mạnh" && m.awake < 1 && "người mạnh không gặp bản Thức Tỉnh",
      label == "1 mạnh" && m.rounds && m.rounds < 8 && "người mạnh hạ trong #{m.rounds} vòng (< 8)",
      label == "1 mạnh" && (m.pots || 0) < 1 && "người mạnh không cần uống bình",
      label == "3 yếu" && m.win < if(e == :secret, do: 0.3, else: 0.5) &&
        "tổ 3 người thường chỉ thắng #{pct(m.win)}",
      label == "1 khá" && m.win < w.("1 yếu") - @tol && "vách đá Thức Tỉnh: khá #{pct(m.win)} < yếu #{pct(w.("1 yếu"))}",
      label == "3 khá" && m.win < w.("3 yếu") - @tol && "vách đá Thức Tỉnh: 3 khá #{pct(m.win)} < 3 yếu #{pct(w.("3 yếu"))}",
      label == "2 yếu" && m.win < w.("1 yếu") - @tol && "thêm người mà tệ đi (#{pct(m.win)} < #{pct(w.("1 yếu"))})",
      label == "3 yếu" && m.win < w.("2 yếu") - @tol && "thêm người mà tệ đi (#{pct(m.win)} < #{pct(w.("2 yếu"))})",
      label in ["mạnh + 2 yếu", "2 yếu, mạnh vào vòng 5"] && (m.win < w.("3 yếu") - 0.05 or m.win < 0.9) &&
        "có người mạnh mà chỉ thắng #{pct(m.win)} (3 yếu: #{pct(w.("3 yếu"))})",
      label in ["mạnh + 2 yếu", "mạnh + 5 yếu"] && m.yeu_share && m.yeu_share < 0.03 &&
        "người yếu chỉ góp #{pct(m.yeu_share)} sát thương",
      label in ["mạnh + 2 yếu", "mạnh + 5 yếu"] && weak_hurt(m, alone) &&
        "người yếu gục #{pct(m.yeu_died)} (không có người mạnh: #{pct((alone || %{})[:yeu_died])})",
      label == "yếu + mạnh" && get.("mạnh + yếu") && order_bad(m, get.("mạnh + yếu")) &&
        "thứ tự vào đổi kết quả nhiều (#{pct(m.win)}/#{m.rounds} vòng ↔ #{pct(get.("mạnh + yếu").win)}/#{get.("mạnh + yếu").rounds} vòng)"
    ]
    |> Enum.filter(&is_binary/1)
  end

  # người yếu gục > 50% và nhiều hơn tổ toàn người yếu cùng cỡ quá 15%: người mạnh vào làm hại đồng đội yếu
  defp weak_hurt(m, alone) do
    d = m.yeu_died || 0
    d > 0.5 and d > ((alone || %{})[:yeu_died] || 0) + 0.15
  end

  defp order_bad(a, b) do
    abs(a.win - b.win) > 0.15 or
      (a.rounds && b.rounds && abs(a.rounds - b.rounds) / max(min(a.rounds, b.rounds), 1) > 0.3)
  end

  def pct(nil), do: "—"
  def pct(x), do: "#{round(x * 100)}%"

  @doc "Một dòng bảng."
  def row(label, m) do
    String.pad_trailing(label, 24) <>
      " thắng #{String.pad_leading(pct(m.win), 4)} · vòng #{String.pad_leading(to_string(m.rounds || "—"), 3)}" <>
      " · máu #{m.base}→#{m.max}" <>
      " · yếu góp #{pct(m.yeu_share)} gục #{pct(m.yeu_died)} · khá gục #{pct(m.kha_died)} · mạnh gục #{pct(m.manh_died)}" <>
      " · Thức Tỉnh #{pct(m.awake)} · bình #{m.pots}"
  end

end
