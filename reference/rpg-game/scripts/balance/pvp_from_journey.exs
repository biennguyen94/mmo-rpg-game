# Đồ sát giữa 4 lớp bằng nhân vật "chơi thật" lấy từ hành trình (scripts/balance/journey_cs100.exs lưu <lớp>-s<seed>-tiers.bin:
# nhân vật cấp tối đa trước mỗi lần chuyển sinh). Đúng đường đồ sát (scripts/pvp/sim.exs SlaySim, uống bình như người).
#   DIR=tmp/j_cs100 SEED=1 KS=0,5,10,20,30,50,75,99 N=40 mix run --no-start scripts/balance/pvp_from_journey.exs
System.put_env("POT", System.get_env("POT") || "1")
Code.require_file(Path.join(__DIR__, "../pvp/sim.exs"))
alias HacLong.Game.Engine

dir = System.get_env("DIR") || "tmp/j_cs100"
seed = System.get_env("SEED") || "1"
n = String.to_integer(System.get_env("N") || "40")
cls = ~w(dk dw elf mg)
cname = %{"dk" => "Kiếm Sĩ", "dw" => "Phù Thủy", "elf" => "Tiên Nữ", "mg" => "Đấu Sĩ"}
tiers = Map.new(cls, fn c -> {c, File.read!(Path.join(dir, "#{c}-s#{seed}-tiers.bin")) |> :erlang.binary_to_term()} end)
ks = (System.get_env("KS") || "0,5,10,20,30,50,75,99") |> String.split(",") |> Enum.map(&String.to_integer/1)

prep = fn p ->
  d = Engine.derived(p)
  inv = p.inv |> Map.put("potion_l", 100) |> Map.put("mana_l", 100)
  %{p | battle: nil, hp: d.maxHp, inv: inv} |> Map.put(:mp, d.maxMp)
end

for k <- ks, Enum.all?(cls, &Map.has_key?(tiers[&1], k)) do
  ps = Map.new(cls, &{&1, prep.(tiers[&1][k])})

  stats =
    Enum.map_join(cls, " · ", fn c ->
      d = Engine.derived(ps[c])
      "#{cname[c]} máu #{d.maxHp} công #{d.atkMax}"
    end)

  tab =
    for(a <- cls, b <- cls, a != b, do: {a, b})
    |> Task.async_stream(
      fn {a, b} ->
        res = for _ <- 1..n, do: SlaySim.fight(ps[a], %{ps[b] | name: ps[b].name <> "2"}).winner
        {{a, b}, Enum.count(res, &(&1 == 1)) / max(Enum.count(res, &(&1 in [1, 2])), 1)}
      end,
      timeout: :infinity
    )
    |> Map.new(fn {:ok, r} -> r end)

  rates =
    Enum.map_join(cls, "  ", fn c ->
      x = for({{a, _}, w} <- tab, a == c, do: w) ++ for({{_, b}, w} <- tab, b == c, do: 1 - w)
      "#{cname[c]} #{round(Enum.sum(x) / length(x) * 100)}%"
    end)

  IO.puts("CS #{k}: #{rates}\n   #{stats}")
end
