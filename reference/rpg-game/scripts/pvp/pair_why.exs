# Vì sao lớp A thắng lớp B (nhân vật tối đa, đủ kỹ năng tháp, chuyển sinh k): đánh N trận mỗi chiều qua SlaySim, in mỗi bên
# gây / hồi / số lượt bị choáng trung bình mỗi trận và kỹ năng hay dùng (đếm từ nhật ký trận).
#   A=elf B=dk KS=10,30 N=40 mix run --no-start scripts/pvp/pair_why.exs
System.put_env("POT", System.get_env("POT") || "1")
Code.require_file(Path.join(__DIR__, "sim.exs"))

a = System.get_env("A") || "elf"
b = System.get_env("B") || "dk"
ks = (System.get_env("KS") || "10,30") |> String.split(",") |> Enum.map(&String.to_integer/1)
n = String.to_integer(System.get_env("N") || "40")

for k <- ks do
  pa = Max.build(a, rebirths: k)
  pb = %{Max.build(b, rebirths: k) | name: "B2"}
  IO.puts("\n=== CS #{k}: #{a} (người 1) vs #{b} (người 2), #{n} trận mỗi chiều ===")

  for {label, x, y} <- [{"#{a} đánh trước", pa, pb}, {"#{b} đánh trước", pb, %{pa | name: "A2"}}] do
    res = for _ <- 1..n, do: SlaySim.fight(x, y)
    w1 = Enum.count(res, &(&1.winner == 1))

    by =
      res
      |> Enum.reduce(%{}, fn r, acc ->
        Map.merge(acc, r.st[:by] || %{}, fn _, u, v -> u + v end)
      end)
      |> Enum.group_by(fn {{who, _}, _} -> who end, fn {{_, key}, v} -> {key, v} end)

    IO.puts(
      "  #{label}: người đánh trước thắng #{round(w1 * 100 / n)}%, lượt TB #{Float.round(Enum.sum(Enum.map(res, & &1.turns)) / n, 1)}"
    )

    for {who, m} <- Enum.sort(by) do
      IO.puts(
        "    người #{who}: " <>
          Enum.map_join(Enum.sort(m), ", ", fn {key, v} -> "#{key} #{round(v / n)}" end)
      )
    end
  end
end
