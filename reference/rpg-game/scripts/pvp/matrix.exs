# Ma trận đồ sát: mọi cặp lớp (4 × 4, kể cả cùng lớp) × các tình huống lệch / cùng cấp, chuyển sinh (CS), đồ, và kết hợp.
# Mỗi ô: tỉ lệ thắng của bên A (cột trái của tình huống) trước bên B, đánh N trận mỗi chiều (A tấn công trước, rồi B tấn
# công trước), đúng đường server (scripts/pvp/sim.exs SlaySim, uống bình như người, hệ số lớp theo CS người bị đánh).
# Nhân vật: Max.tier/3 (đồ theo hồ sơ mốc `tier`) hoặc Max.build/2 (đồ tối đa `max`), cấp `level`.
#   N=12 mix run --no-start scripts/pvp/matrix.exs            (ghi tmp/pvp_matrix.md, tmp/pvp_matrix.json cho Kho Đồ)
#   ONLY=same,level N=24 mix run --no-start scripts/pvp/matrix.exs
System.put_env("POT", System.get_env("POT") || "1")
Code.require_file(Path.join(__DIR__, "sim.exs"))
alias HacLong.Game.Engine

n = String.to_integer(System.get_env("N") || "12")
only = System.get_env("ONLY") && String.split(System.get_env("ONLY"), ",")
cls = ~w(dk dw elf mg)
cname = %{"dk" => "Kiếm Sĩ", "dw" => "Phù Thủy", "elf" => "Tiên Nữ", "mg" => "Đấu Sĩ"}

# nhân vật {cs, cấp, đồ}: :tier đồ theo hồ sơ mốc (người vừa đạt mốc), :max đồ tối đa (+11, Excellent, cánh 3, thú)
build = fn c, {k, lv, gear} ->
  p =
    case gear do
      :max -> Max.build(c, rebirths: k, level: lv)
      :tier -> elem(Max.tier(c, k, max: false, level: lv), 0)
    end

  d = Engine.derived(p)
  inv = p.inv |> Map.put("potion_l", 100) |> Map.put("mana_l", 100)
  %{p | battle: nil, hp: d.maxHp, inv: inv} |> Map.put(:mp, d.maxMp)
end

g = fn
  :max -> "đồ tối đa"
  :tier -> "đồ theo mốc"
end

lbl = fn {k, lv, gear} -> "CS #{k} cấp #{lv} #{g.(gear)}" end

# {nhóm, tên, bên A, bên B}
scen = [
  {"same", "Cùng mọi thứ", {0, 100, :tier}, {0, 100, :tier}},
  {"same", "Cùng mọi thứ", {5, 100, :tier}, {5, 100, :tier}},
  {"same", "Cùng mọi thứ", {10, 100, :tier}, {10, 100, :tier}},
  {"same", "Cùng mọi thứ", {30, 100, :max}, {30, 100, :max}},
  {"same", "Cùng mọi thứ", {100, 100, :max}, {100, 100, :max}},
  {"level", "Lệch cấp", {10, 100, :tier}, {10, 90, :tier}},
  {"level", "Lệch cấp", {10, 100, :tier}, {10, 80, :tier}},
  {"level", "Lệch cấp", {10, 100, :tier}, {10, 60, :tier}},
  {"cs", "Lệch CS", {1, 100, :tier}, {0, 100, :tier}},
  {"cs", "Lệch CS", {5, 100, :tier}, {3, 100, :tier}},
  {"cs", "Lệch CS", {10, 100, :tier}, {5, 100, :tier}},
  {"cs", "Lệch CS", {30, 100, :max}, {10, 100, :max}},
  {"cs", "Lệch CS", {100, 100, :max}, {50, 100, :max}},
  {"cs_pure", "Lệch CS, cùng đồ tối đa", {11, 100, :max}, {10, 100, :max}},
  {"cs_pure", "Lệch CS, cùng đồ tối đa", {12, 100, :max}, {10, 100, :max}},
  {"cs_pure", "Lệch CS, cùng đồ tối đa", {15, 100, :max}, {10, 100, :max}},
  {"cs_pure", "Lệch CS, cùng đồ tối đa", {55, 100, :max}, {50, 100, :max}},
  {"level_pure", "Lệch cấp, cùng đồ tối đa", {30, 100, :max}, {30, 95, :max}},
  {"level_pure", "Lệch cấp, cùng đồ tối đa", {30, 100, :max}, {30, 90, :max}},
  {"level_pure", "Lệch cấp, cùng đồ tối đa", {30, 100, :max}, {30, 80, :max}},
  {"gear", "Lệch đồ", {10, 100, :max}, {10, 100, :tier}},
  {"gear", "Lệch đồ", {30, 100, :max}, {30, 100, :tier}},
  {"mix", "CS cao, đồ kém", {30, 100, :tier}, {10, 100, :max}},
  {"mix", "CS cao, cấp thấp", {30, 80, :max}, {10, 100, :max}},
  {"mix", "Cấp thấp, đồ tốt", {30, 80, :max}, {30, 100, :tier}}
]

scen = if only, do: Enum.filter(scen, &(elem(&1, 0) in only)), else: scen

specs = scen |> Enum.flat_map(fn {_, _, a, b} -> [a, b] end) |> Enum.uniq()

chars =
  for(c <- cls, s <- specs, do: {c, s})
  |> Task.async_stream(fn {c, s} -> {{c, s}, build.(c, s)} end, timeout: :infinity)
  |> Map.new(fn {:ok, r} -> r end)

pct = fn x -> "#{round(x * 100)}%" end

blocks =
  for {_grp, name, a, b} <- scen do
    cells =
      for(x <- cls, y <- cls, do: {x, y})
      |> Task.async_stream(
        fn {x, y} ->
          pa = chars[{x, a}]
          pb = %{chars[{y, b}] | name: chars[{y, b}].name <> "B"}
          r1 = for _ <- 1..n, do: SlaySim.fight(pa, pb)
          r2 = for _ <- 1..n, do: SlaySim.fight(pb, pa)
          wins = Enum.count(r1, &(&1.winner == 1)) + Enum.count(r2, &(&1.winner == 2))
          draws = Enum.count(r1 ++ r2, &(&1.winner == :draw))
          turns = Enum.sum(Enum.map(r1 ++ r2, & &1.turns)) / (2 * n)
          {{x, y}, %{w: wins / (2 * n), d: draws, t: turns}}
        end,
        timeout: :infinity
      )
      |> Map.new(fn {:ok, r} -> r end)

    all = Map.values(cells)
    mirror = for c <- cls, do: cells[{c, c}].w
    avg = Enum.sum(Enum.map(all, & &1.w)) / length(all)
    {lo, hi} = Enum.min_max(Enum.map(all, & &1.w))
    turns = Enum.sum(Enum.map(all, & &1.t)) / length(all)
    draws = Enum.sum(Enum.map(all, & &1.d))

    head =
      "### #{name}: A = #{lbl.(a)} · B = #{lbl.(b)}\n\n" <>
        "A thắng trung bình **#{pct.(avg)}** (thấp nhất #{pct.(lo)}, cao nhất #{pct.(hi)}), cùng lớp #{Enum.map_join(mirror, " / ", pct)}, " <>
        "lượt TB #{Float.round(turns, 1)}, hòa #{draws}\n\n"

    table =
      "| A \\ B | " <>
        Enum.map_join(cls, " | ", &cname[&1]) <>
        " |\n|---|" <>
        String.duplicate("---|", 4) <>
        "\n" <>
        Enum.map_join(cls, "\n", fn x ->
          "| #{cname[x]} | " <>
            Enum.map_join(cls, " | ", fn y -> pct.(cells[{x, y}].w) end) <> " |"
        end)

    IO.puts(
      "#{name}: #{lbl.(a)} vs #{lbl.(b)} → A #{pct.(avg)} (#{pct.(lo)}–#{pct.(hi)}), cùng lớp #{Enum.map_join(mirror, "/", pct)}, lượt #{Float.round(turns, 1)}, hòa #{draws}"
    )

    summary = %{
      group: elem(Enum.find(scen, &(elem(&1, 2) == a and elem(&1, 3) == b)), 0),
      name: name,
      a: lbl.(a),
      b: lbl.(b),
      avg: avg,
      lo: lo,
      hi: hi,
      mirror: mirror,
      turns: turns,
      draws: draws,
      cells: Map.new(cells, fn {{x, y}, c} -> {"#{x}-#{y}", c.w} end)
    }

    {head <> table <> "\n", summary}
  end

{blocks, summaries} = Enum.unzip(blocks)

stats =
  for c <- cls, s <- specs do
    d = Engine.derived(chars[{c, s}])

    "| #{cname[c]} | #{lbl.(s)} | #{d.maxHp} | #{d.atkMin}–#{d.atkMax} | #{d.def} | #{round(d.crit * 100)}% |"
  end

File.mkdir_p!("tmp")

File.write!(
  "tmp/pvp_matrix.md",
  "# Ma trận đồ sát (N = #{n} trận mỗi chiều)\n\n" <>
    Enum.join(blocks, "\n") <>
    "\n## Chỉ số nhân vật\n\n| Lớp | Nhân vật | Máu | Công | Thủ | Chí mạng |\n|---|---|---|---|---|---|\n" <>
    Enum.join(stats, "\n") <> "\n"
)

# cho Kho Đồ (scripts/kho_do/build.sh đọc nếu có): MATRIX_JSON=đường/dẫn.json, mặc định tmp/pvp_matrix.json
File.write!(
  System.get_env("MATRIX_JSON") || "tmp/pvp_matrix.json",
  Jason.encode!(%{n: n, scenarios: summaries}, pretty: true)
)

IO.puts("→ tmp/pvp_matrix.md, tmp/pvp_matrix.json")
