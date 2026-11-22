# Vì sao vòng tròn Võ Đường (Training.round_robin: người đánh + bản sao máy điều khiển `battle.mirror`) khác đồ sát thật
# (SlaySim: hai bên đều là người, luân phiên lượt, hiệu ứng chéo)? Cùng một bộ nhân vật, đánh theo cả 2 cách.
#   SET=training|max K=10 TMODE=max N=30 mix run --no-start scripts/pvp/vo_duong_vs_slay.exs
System.put_env("POT", System.get_env("POT") || "1")
Code.require_file(Path.join(__DIR__, "sim.exs"))
alias HacLong.Game.{Commands, Engine, Training}
alias HacLong.Arena

k = String.to_integer(System.get_env("K") || "10")
mode = System.get_env("TMODE") || "max"
set = System.get_env("SET") || "training"
n = String.to_integer(System.get_env("N") || "30")
cls = ~w(dk dw elf mg)

ps =
  Map.new(cls, fn c ->
    p =
      if set == "max",
        do: Max.build(c, rebirths: k),
        else: Training.dummy(c, k, mode)

    d = Engine.derived(p)
    # NOMANA=1: không mang bình mana (vòng tròn Võ Đường không uống mana)
    mana = if System.get_env("NOMANA") == "1", do: 0, else: 100
    inv = p.inv |> Map.put("potion_l", 100) |> Map.put("mana_l", mana)
    {c, %{p | hp: d.maxHp, battle: nil, inv: inv} |> Map.put(:mp, d.maxMp)}
  end)

# như Training.fight (Võ Đường thật: Session "training")
mirror_fight = fn a, b ->
  foe = Arena.opponent(b, 2) |> Map.merge(%{training: true, arena: false})
  {_, p} = Engine.start_with_monster(a, 1, foe)
  # FIX=1: bản sao của người thách (đối thủ máy đánh vào) cũng theo luật đồ sát như bên kia
  copy = Arena.opponent(a, 1)

  copy =
    if System.get_env("FIX") == "1",
      do: Map.merge(copy, %{training: true, arena: false}),
      else: copy

  p = put_in(p.battle[:mirror], Engine.mirror(b, copy))

  p =
    Enum.reduce_while(1..200, p, fn _, p ->
      if p.battle.over do
        {:halt, p}
      else
        low? = p.hp < Engine.derived(p).maxHp * 0.5 and Map.get(p.inv, "potion_l", 0) > 0
        {r, p2} = if low?, do: Commands.run(p, %{"act" => "potion"}), else: {%{ok: false}, p}

        p2 =
          if r[:ok] == false do
            {act, sk} = Engine.auto_strike(p)
            elem(Engine.act(p, act, sk), 1)
          else
            p2
          end

        {:cont, p2}
      end
    end)

  case p.battle.result do
    "win" -> 1
    "lose" -> 2
    _ -> :draw
  end
end

slay_fight = fn a, b -> SlaySim.fight(a, b).winner end

IO.puts("=== bộ #{set}, CS #{k}#{if set == "training", do: " mức #{mode}", else: ""}, #{n} trận mỗi chiều ===")

for {name, f} <- [{"Võ Đường (bản sao máy)", mirror_fight}, {"đồ sát (2 người)", slay_fight}] do
  tab =
    for(a <- cls, b <- cls, a != b, do: {a, b})
    |> Task.async_stream(
      fn {a, b} ->
        res = for _ <- 1..n, do: f.(ps[a], %{ps[b] | name: "#{b}x"})
        {{a, b}, Enum.count(res, &(&1 == 1)) / max(Enum.count(res, &(&1 in [1, 2])), 1)}
      end,
      timeout: :infinity
    )
    |> Map.new(fn {:ok, r} -> r end)

  avg =
    Enum.map_join(cls, "  ", fn c ->
      x = for({{a, _}, w} <- tab, a == c, do: w) ++ for({{_, b}, w} <- tab, b == c, do: 1 - w)
      "#{c} #{round(Enum.sum(x) / length(x) * 100)}%"
    end)

  first = Enum.sum(Map.values(tab)) / map_size(tab)
  IO.puts("  #{String.pad_trailing(name, 24)} #{avg}   (người đánh trước / người thách thắng #{round(first * 100)}%)")
end
