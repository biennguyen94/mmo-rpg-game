# Quái bản đồ thường co giãn theo chuyển sinh người đánh (DECISIONS "Quái co giãn theo chuyển sinh người đánh").
# Dựng nhân vật lớp c, cấp L, chuyển sinh k: điểm như admin (chia theo lớp), mỗi ô mặc món tốt nhất của lớp có cấp đồ ≤
# min(L, cấp đồ trong hồ sơ mốc k), ép / dòng / May mắn / cánh / thú / thông thạo theo hồ sơ chơi thật của mốc k
# (`scripts/pvp/tier_profile.json`; cánh chỉ khi L ≥ cấp mặc cánh). Đánh quái thường cấp L (bản đồ thường) đã co giãn theo k
# (`HacLong.Game.CsScale`): số lượt hạ quái (`Awaken.turns`), số lượt quái hạ mình đầy máu (`Awaken.die_turns`).
#   MIX_ENV=test mix run --no-start scripts/balance/cs_scale.exs            # bảng với RULES hiện tại
#   OFF=1 MIX_ENV=test mix run --no-start scripts/balance/cs_scale.exs      # không co giãn (so sánh)
#   FULL=1 …                                                                 # mặc đồ đúng cấp mình ở mọi ô
#   UP=7 EXC=2 WING=1 …                                                      # đồ ép +7, 2 dòng Excellent, cánh 1
#   NAKED=1 …                                                                # không mặc đồ, không cánh, không thú
#   TOWER=100 …                                                              # kỷ lục tháp 100 (mặc định: theo hồ sơ mốc k)
Code.require_file(Path.join(__DIR__, "../pvp/build.exs"))

defmodule CsSim do
  alias HacLong.Game.{Awaken, Commands, Data, Engine, Gear, Mastery}

  @share %{
    "dk" => [{"str", 0.45}, {"agi", 0.2}, {"vit", 0.25}, {"ene", 0.1}],
    "dw" => [{"ene", 0.5}, {"agi", 0.2}, {"vit", 0.2}, {"str", 0.1}],
    "elf" => [{"agi", 0.45}, {"str", 0.2}, {"vit", 0.25}, {"ene", 0.1}],
    "mg" => [{"str", 0.4}, {"ene", 0.25}, {"agi", 0.2}, {"vit", 0.15}]
  }
  @wear ~w(weapon helm armor pants gloves boots ring pendant)
  @exc_w ~w(atk_pct crit heal_kill mp_kill atk_lvl ar_pct)
  @exc_a ~w(hp_pct dmg_red gold_pct mp_pct reflect def_rate)

  defp op(p, name, params), do: Max.op(p, name, params)

  defp picks(cls, slot, lv, hands) do
    Data.items()
    |> Enum.filter(fn {_, i} ->
      i[:slot] == slot and i[:tier] != nil and cls in (i[:classes] || []) and (i[:level] || 0) <= max(lv, 1) and
        (hands == nil or i[:hands] == hands)
    end)
    |> Enum.sort_by(fn {_, i} -> {-(i[:atkMax] || i[:def] || 0), -(i[:level] || 0)} end)
    |> Enum.map(&elem(&1, 0))
  end

  defp wear(p, ids, params, hand \\ nil) do
    Enum.reduce_while(ids, {p, :none}, fn id, {p, _} ->
      p2 = op(p, "give_gear", Map.put(params, "base", id))
      g = Enum.find(Gear.bag(p2), &(&1.base == id))
      cmd = %{"act" => "equip", "id" => g.uid} |> then(&if(hand, do: Map.put(&1, "hand", hand), else: &1))
      {r, p3} = Commands.run(p2, cmd)
      if r[:ok] == false, do: {:cont, {p, :none}}, else: {:halt, {p3, id}}
    end)
  end

  @doc "Nhân vật lớp `cls`, cấp `lv`, chuyển sinh `k`."
  def char(cls, lv, k) do
    tiers = Max.profile()["tiers"]
    r = tiers[to_string(min(k, 10))]
    # UP=7 EXC=2 WING=1: chất lượng đồ khác hồ sơ (người chơi chăm ép đồ)
    r =
      Enum.reduce([{"UP", "up"}, {"EXC", "exc"}, {"WING", "wing"}], r, fn {env, key}, r ->
        case System.get_env(env) do
          nil -> r
          v -> Map.put(r, key, String.to_integer(v))
        end
      end)
    {_, p} = Commands.run(nil, %{"act" => "create", "name" => "Sim#{cls}", "cls" => cls})

    p =
      p
      |> op("set_rebirths", %{"n" => k})
      |> op("set_level", %{"level" => lv})
      |> op("reset_stats", %{})

    total = p.points
    add = Map.new(@share[cls], fn {s, x} -> {s, floor(total * x)} end)
    {first, _} = hd(@share[cls])
    add = Map.update!(add, first, &(&1 + total - Enum.sum(Map.values(add))))
    p = p |> op("add_stats", add) |> op("add_points", %{"n" => -total})

    base =
      %{"up" => r["up"], "luck" => r["luck"]}
      |> then(&if(r["opt"] > 0, do: Map.put(&1, "opt", r["opt"]), else: &1))

    exc_w = Enum.take(@exc_w, r["exc"])
    exc_a = Enum.take(@exc_a, r["exc"])
    dual = cls in Data.rules().dual_wield.classes
    cap = %{"weapon" => r["weapon_level"], "ring" => r["jewel_level"], "pendant" => r["jewel_level"]}

    naked = System.get_env("NAKED") == "1"

    p =
      Enum.reduce(if(naked, do: [], else: @wear), p, fn slot, p ->
        # FULL=1: đồ đúng cấp mình ở mọi ô (không giới hạn theo hồ sơ chơi thật)
        l = if System.get_env("FULL") == "1", do: lv, else: min(lv, cap[slot] || r["armor_level"])
        exc = if slot in ~w(weapon pendant), do: exc_w, else: exc_a
        params = Map.merge(base, %{"exc" => exc, "skill" => slot == "weapon" and r["skill"]})
        ids = picks(cls, slot, l, if(slot == "weapon" and dual, do: 1))
        n = if slot == "ring", do: 2, else: 1

        Enum.reduce(1..n, p, fn _, p ->
          case wear(p, ids, params) do
            {p, :none} -> p
            {p, id} -> if slot == "weapon" and dual, do: elem(wear(p, [id], params, "left"), 0), else: p
          end
        end)
      end)

    # cánh: mặc được thì mặc (cấp cánh theo hồ sơ; cánh có cấp tối thiểu)
    p =
      if r["wing"] > 0 and not naked do
        wp = Map.merge(base, %{"up" => r["wing_up"], "base" => "wing_#{cls}_#{r["wing"]}"})
        p2 = op(p, "give_gear", wp)
        g = Enum.find(Gear.bag(p2), &(&1.base == wp["base"]))
        {res, p3} = Commands.run(p2, %{"act" => "equip", "id" => g.uid})
        if res[:ok] == false, do: p, else: p3
      else
        p
      end

    p = if r["pet"] && !naked, do: op(p, "give_pet", %{"id" => r["pet"], "level" => 20}), else: p
    p = op(p, "set_mastery", %{"lv" => min(Mastery.max(), r["mastery"])})
    # kỷ lục tháp theo hồ sơ mốc k (mở kỹ năng tháp, mang bộ mạnh nhất như mặc định); TOWER=N: tầng N
    tower = if t = System.get_env("TOWER"), do: String.to_integer(t), else: r["tower"] || 0
    p = Map.put(p, :tower_best, tower)
    %{p | hp: Engine.derived(p).maxHp}
  end

  @doc "Quái thường cấp `lv` (như quái bản đồ thường) đã co giãn theo chuyển sinh `k` của người đánh."
  def monster(lv, k, off?) do
    spec = %{id: "sim", name: "Quái", level: lv}
    # như quái bản đồ thường: công cấp thấp (`low_atk`), rồi bản CS k
    spec = if off?, do: spec, else: spec |> HacLong.Game.CsScale.low_atk() |> HacLong.Game.CsScale.adjust(k)
    m = Engine.make_monster(spec, false)
    # thử hệ số thêm theo mức CS e (chưa có trong RULES): HPX / DEFX / ATKX = phần thêm mỗi mức, vd HPX=0.05
    e = spec[:cs_level] || 0
    x = fn env -> 1 + String.to_float(System.get_env(env) || "0.0") * e end
    %{m | maxHp: round(m.maxHp * x.("HPX")), def: round(m.def * x.("DEFX")), atk: round(m.atk * x.("ATKX"))}
  end

  def row(lv, k, off?) do
    vs =
      for cls <- ~w(dk dw elf mg) do
        p = char(cls, lv, k)
        m = monster(lv, k, off?)
        {Awaken.turns(p, m), Awaken.die_turns(p, m), m.xp}
      end

    n = length(vs)
    avg = fn i -> Enum.sum(Enum.map(vs, &elem(&1, i))) / n end
    {avg.(0), avg.(1), avg.(2)}
  end
end

if System.get_env("CS_LIB") != "1" do
  off? = System.get_env("OFF") == "1"
  IO.puts("Quái bản đồ thường co giãn theo CS người đánh#{if off?, do: " — TẮT (so sánh)", else: ""}")
  IO.puts("trung bình 4 lớp: lượt hạ quái · lượt quái hạ mình (đầy máu, không bình) · EXP mỗi con")

  for lv <- [5, 15, 25, 40, 50] do
    cells =
      for k <- [0, 1, 3, 5, 10] do
        {t, d, xp} = CsSim.row(lv, k, off?)
        "CS#{k}: #{Float.round(t, 1)}·#{Float.round(d, 1)}·#{round(xp)}"
      end

    IO.puts("cấp #{lv}  " <> Enum.join(cells, "  |  "))
  end
end
