# Đánh thật (Engine.act, kỹ năng như Tự đánh "all": buff trước rồi mạnh nhất; bình máu dưới 35%) nhân vật lớp c, cấp 50,
# chuyển sinh k (đồ / cánh / tháp theo hồ sơ mốc k, như scripts/balance/cs_scale.exs) với quái thường cấp 50 bản CS k.
# Quái thích ứng theo sức người đánh như trên bản đồ (HacLong.Adaptive, NOADAPT=1 để tắt).
# Ghi: lượt / con, % máu mất / con, số bình máu / con, tỉ lệ thua. Thử hệ số: ATKX / DEFX / HPX (thêm mỗi mức CS e).
#   MIX_ENV=test mix run --no-start scripts/balance/cs_fight.exs
#   UP=9 EXC=2 WING=2 TOWER=100 ATKX=0.05 MIX_ENV=test mix run --no-start scripts/balance/cs_fight.exs
System.put_env("CS_LIB", "1")
Code.require_file(Path.join(__DIR__, "cs_scale.exs"))

defmodule CsFight do
  alias HacLong.Bots.Brain
  alias HacLong.Game.{CsScale, Engine}

  def spec(k) do
    s = %{id: "sim", name: "Quái", level: 50} |> CsScale.low_atk() |> CsScale.adjust(k)
    e = s[:cs_level] || 0
    x = fn env -> 1 + String.to_float(System.get_env(env) || "0.0") * e end
    m = Map.get(s, :mult, 1)
    # thủ theo `mult` (cùng máu): tăng mult ×DEFX, bù hp_mult để chỉ thủ đổi (công theo atk_mult)
    %{s | mult: m * x.("DEFX")}
    |> Map.put(:hp_mult, Map.get(s, :hp_mult, 1) * x.("HPX") / x.("DEFX"))
    |> Map.put(:atk_mult, Map.get(s, :atk_mult, m) * x.("ATKX"))
  end

  def one(p, spec) do
    p = %{p | hp: Engine.derived(p).maxHp, mp: Engine.derived(p).maxMp}
    p = Map.update(p, :inv, %{}, &Map.merge(&1, %{"potion_l" => 99, "mana_l" => 99}))
    {_, p} = Engine.start_side_encounter(p, spec, "Thử", "forest")
    # quái thích ứng như trên bản đồ (HacLong.Adaptive; NOADAPT=1 để so)
    p =
      if System.get_env("NOADAPT") == "1",
        do: p,
        else: put_in(p.battle.monster, HacLong.Adaptive.apply(p, p.battle.monster))
    max0 = Engine.derived(p).maxHp
    loop(p, 0, 0, 0, max0)
  end

  defp loop(%{battle: %{over: true} = b}, t, lost, pots, max0), do: {t, lost / max0, pots, b.result}
  defp loop(_p, t, lost, pots, max0) when t >= 60, do: {t, lost / max0, pots, "timeout"}

  defp loop(p, t, lost, pots, max0) do
    c = Brain.fight(p, 0.35, 0.3, "all")
    {_, q} = Engine.act(p, c["act"], c["skill"])
    loop(q, t + 1, lost + max(0, p.hp - q.hp), pots + if(c["act"] == "potion", do: 1, else: 0), max0)
  end
end

alias HacLong.Game.Engine
:rand.seed(:exsss, {1, 2, 3})
# thử cài đặt quái thích ứng như ô quản trị: AD_TARGET / AD_HP / AD_ATK
HacLong.Adaptive.set(%{"target" => System.get_env("AD_TARGET"), "hp_cap" => System.get_env("AD_HP"), "atk_cap" => System.get_env("AD_ATK")})
k = String.to_integer(System.get_env("CS") || "10")
IO.puts("CS #{k} cấp 50 · 30 trận mỗi lớp · lượt / con · máu mất / con · bình / con · thua")

for cls <- ~w(dk dw elf mg) do
  p = CsSim.char(cls, 50, k)
  rs = for _ <- 1..30, do: CsFight.one(p, CsFight.spec(k))
  avg = fn f -> Enum.sum(Enum.map(rs, f)) / length(rs) end
  d = Engine.derived(p)
  m = Engine.make_monster(CsFight.spec(k), false)

  IO.puts(
    "#{cls}: #{Float.round(avg.(&elem(&1, 0)), 1)} lượt · #{round(avg.(&elem(&1, 1)) * 100)}% máu · " <>
      "#{Float.round(avg.(&elem(&1, 2)), 1)} bình · thua #{Enum.count(rs, &(elem(&1, 3) != "win"))}/30" <>
      "   (người: công #{d.atk}, thủ #{d.def}, máu #{d.maxHp} · quái: máu #{m.maxHp}, công #{m.atk}, thủ #{m.def})"
  )
end
