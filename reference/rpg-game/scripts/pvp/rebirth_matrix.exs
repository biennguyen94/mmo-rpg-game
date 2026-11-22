# Đồ sát chéo 4 lớp nhân vật tối đa (đủ kỹ năng tháp, +11 đủ dòng, cánh 3, thú) ở nhiều mốc chuyển sinh, đúng đường server
# (`SlaySim.fight/2`, hai bên đều là người): bảng tỉ lệ thắng (hàng = người tấn công đi trước) + trung bình mỗi lớp.
# Uống bình máu dưới 50% máu như người thật và như scripts/pvp/tune.exs (POT=0: không uống).
#   KS=10,20,30,50 N=60 mix run --no-start scripts/pvp/rebirth_matrix.exs
System.put_env("POT", System.get_env("POT") || "1")
Code.require_file(Path.join(__DIR__, "sim.exs"))
alias HacLong.Game.Engine

ks =
  (System.get_env("KS") || "10,20,30,50") |> String.split(",") |> Enum.map(&String.to_integer/1)

n = String.to_integer(System.get_env("N") || "60")
cls = ~w(dk dw elf mg)
cname = %{"dk" => "Kiếm Sĩ", "dw" => "Phù Thủy", "elf" => "Tiên Nữ", "mg" => "Đấu Sĩ"}

for k <- ks do
  ps = Map.new(cls, &{&1, Max.build(&1, rebirths: k)})
  IO.puts("\n=== CS #{k}: #{n} trận mỗi cặp mỗi chiều (hàng tấn công trước) ===")

  for c <- cls do
    d = Engine.derived(ps[c])

    IO.puts(
      "  #{String.pad_trailing(cname[c], 9)} máu #{d.maxHp} công #{d.atkMin}–#{d.atkMax} thủ #{d.def} chí mạng #{round(d.crit * 100)}% ×#{Float.round(d.critMult * 1.0, 2)} " <>
        "· #{ps[c] |> Engine.skills() |> Enum.map_join(", ", & &1.name)}"
    )
  end

  wins =
    for a <- cls, b <- cls, a != b, into: %{} do
      pb = %{ps[b] | name: ps[b].name <> "2"}
      res = for _ <- 1..n, do: SlaySim.fight(ps[a], pb)
      {{a, b}, {Enum.count(res, &(&1.winner == 1)) / n, Enum.sum(Enum.map(res, & &1.turns)) / n}}
    end

  IO.puts(
    String.pad_trailing("", 10) <>
      Enum.map_join(cls, "", &String.pad_leading(cname[&1], 10)) <> "   cả 2 chiều"
  )

  for a <- cls do
    cells =
      Enum.map_join(cls, "", fn b ->
        if a == b,
          do: String.pad_leading("—", 10),
          else: String.pad_leading("#{round(elem(wins[{a, b}], 0) * 100)}%", 10)
      end)

    # tỉ lệ thắng cả khi tấn công lẫn bị đánh
    both = for b <- cls, b != a, do: [elem(wins[{a, b}], 0), 1 - elem(wins[{b, a}], 0)]
    avg = both |> List.flatten() |> then(&(Enum.sum(&1) / length(&1)))
    IO.puts(String.pad_trailing(cname[a], 10) <> cells <> "   #{round(avg * 100)}%")
  end

  turns = for {_, {_, t}} <- wins, do: t
  IO.puts("  lượt TB mỗi trận: #{Float.round(Enum.sum(turns) / length(turns), 1)}")
end
