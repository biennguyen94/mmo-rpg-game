# Vì sao đồ tối đa gần như luôn thắng đồ theo mốc khi đồ sát (cùng lớp, cùng CS K, cùng cấp tối đa): chỉ số hai bên,
# một đòn qua từng bước công thức (đòn gốc → sau thủ → sau hệ số đánh người / cánh / Excellent), các hệ số nhân tạo ra
# khoảng cách, và tỉ lệ thắng mô phỏng (scripts/pvp/sim.exs SlaySim). Ghi JSON cho Kho Đồ (scripts/kho_do/build.sh).
#   K=30 N=10 mix run --no-start scripts/pvp/gear_gap.exs [ra.json]
System.put_env("POT", System.get_env("POT") || "1")
Code.require_file(Path.join(__DIR__, "sim.exs"))
alias HacLong.Game.{Data, Engine, Mastery}

k = String.to_integer(System.get_env("K") || "30")
n = String.to_integer(System.get_env("N") || "10")
out = List.first(System.argv())
classes = ~w(dk dw elf mg)
pv = Engine.pvp_rules()
soft = Data.rules().combat.soft_floor

prep = fn p ->
  d = Engine.derived(p)
  inv = p.inv |> Map.put("potion_l", 100) |> Map.put("mana_l", 100)
  %{p | battle: nil, hp: d.maxHp, inv: inv} |> Map.put(:mp, d.maxMp)
end

# kỹ năng mạnh nhất đang mang: hệ số × thông thạo
skill = fn p ->
  p
  |> Engine.skills()
  |> Enum.map(&{(&1[:mult] || 1) * Mastery.mult(Mastery.level(p, &1.id)), &1.name})
  |> Enum.max_by(&elem(&1, 0), fn -> {1.0, "đòn thường"} end)
end

stats = fn p ->
  d = Engine.derived(p)
  {sm, sn} = skill.(p)
  armor = p.equip[:armor]

  %{
    hp: d.maxHp,
    atk: (d.atkMin + d.atkMax) / 2,
    def: d.def,
    crit: d.crit,
    crit_mult: d.critMult,
    wing_dmg: d.wingDmg,
    wing_absorb: d.wingAbsorb,
    exc_absorb: d[:excAbsorb] || 0,
    ignore_def: d[:ignoreDef] || 0,
    skill_dmg: d[:skillDmg] || 0,
    dodge: d.dodge,
    skill: sm,
    skill_name: sn,
    up: if(armor, do: Engine.upgrade_level(p, armor), else: 0),
    pet: p[:pet] && (Data.pets() |> Enum.find(&(&1.id == p[:pet])) || %{name: p[:pet]}).name
  }
end

# kỳ vọng chí mạng khi đánh người: 1 + tỉ lệ (đã thu nhỏ) × phần cộng thêm của hệ số (đã thu nhỏ)
crit_x = fn s -> 1 + Engine.pvp_crit(min(s.crit, 1)) * (Engine.pvp_crit_mult(s.crit_mult) - 1) end

hit = fn a, b, cls_b ->
  raw = a.atk * a.skill * (1 + a.wing_dmg) * (1 + a.skill_dmg) * crit_x.(a)
  dfn = b.def * (1 - a.ignore_def)
  after_def = max(raw * raw / (raw + dfn), raw * soft)
  cls_mult = Engine.pvp_taken(cls_b, k)
  taken = (1 - b.wing_absorb) * (1 - b.exc_absorb)
  final = after_def * cls_mult * taken
  %{raw: round(raw), after_def: round(after_def), final: round(final), hits: b.hp / max(final, 1)}
end

rows =
  for c <- classes do
    pm = prep.(Max.build(c, rebirths: k))
    pt = prep.(elem(Max.tier(c, k, max: false), 0))
    sm = stats.(pm)
    st = stats.(pt)
    hm = hit.(sm, st, c)
    ht = hit.(st, sm, c)

    # khoảng cách mỗi đòn tách theo yếu tố (tích các hệ số = tỉ lệ đòn nhận thật hai chiều)
    factors = [
      {"Công (ép, Excellent, dòng cộng thêm, thú)", sm.atk / st.atk},
      {"Kỹ năng mạnh nhất (tháp, thông thạo)", sm.skill / st.skill},
      {"% sát thương cánh", (1 + sm.wing_dmg) / (1 + st.wing_dmg)},
      {"% sát thương kỹ năng, chí mạng",
       (1 + sm.skill_dmg) * crit_x.(sm) / ((1 + st.skill_dmg) * crit_x.(st))},
      {"Phòng thủ (đòn² / (đòn + thủ))", hm.after_def / hm.raw / (ht.after_def / ht.raw)},
      {"Hấp thụ cánh + giảm sát thương Excellent",
       (1 - st.wing_absorb) * (1 - st.exc_absorb) / ((1 - sm.wing_absorb) * (1 - sm.exc_absorb))}
    ]

    res1 = for _ <- 1..n, do: SlaySim.fight(pm, %{pt | name: pt.name <> "B"})
    res2 = for _ <- 1..n, do: SlaySim.fight(%{pt | name: pt.name <> "B"}, pm)
    wins = Enum.count(res1, &(&1.winner == 1)) + Enum.count(res2, &(&1.winner == 2))
    turns = Enum.sum(Enum.map(res1 ++ res2, & &1.turns)) / (2 * n)

    IO.puts(
      "#{c}: đòn tối đa→theo mốc #{hm.final} (#{Float.round(hm.hits, 1)} đòn hạ) · theo mốc→tối đa #{ht.final} " <>
        "(#{Float.round(ht.hits, 1)} đòn) · ×#{Float.round(hm.final / max(ht.final, 1), 1)} · thắng #{round(wins * 50 / n)}% · #{Float.round(turns, 1)} lượt"
    )

    %{
      cls: c,
      max: sm,
      tier: st,
      hit_max: hm,
      hit_tier: ht,
      ratio: hm.final / max(ht.final, 1),
      factors: Enum.map(factors, fn {name, x} -> %{name: name, x: x} end),
      win: wins / (2 * n),
      turns: turns
    }
  end

data = %{
  k: k,
  n: n,
  dmg_mult: pv.dmg_mult,
  crit_rate_mult: pv.crit_rate_mult,
  crit_bonus_mult: pv.crit_bonus_mult,
  dodge_mult: pv.dodge_mult,
  soft_floor: soft,
  rows: rows
}

if out, do: File.write!(out, Jason.encode!(data, pretty: true))
