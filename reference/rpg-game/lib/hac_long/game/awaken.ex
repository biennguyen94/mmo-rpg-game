defmodule HacLong.Game.Awaken do
  @moduledoc """
  Trùm "Thức Tỉnh" theo mức chênh sức người đánh (DECISIONS "Trùm Thức Tỉnh theo sức người đánh", "Thức Tỉnh theo mức
  chênh, máu chung theo số người"). Cấu hình chung ở `RULES.awaken`, mỗi trùm bật bằng khóa riêng
  (`RULES.awaken.bosses.<khóa>`).

  - **Máu** (`hp/2`): trùm luôn chịu được ít nhất `min_turns` lượt (ước tính, `turns/2`) của người đánh: hệ số máu
    = `min_turns` / số lượt ước tính (≥ 1, ≤ `hp_cap`). Người cần ≥ `min_turns` lượt gặp bản thường; vừa dưới ngưỡng thì
    nhích nhẹ (liền mạch, không "vách đá"); càng mạnh càng trâu.
  - **Mức thức tỉnh** `w` = 1 − số lượt ước tính / `min_turns` (0..1): công trùm nhích về mức hạ người đó trong
    `die_turns` lượt (ước tính, chưa tính bình máu, `die_turns/2`) nhưng đòn lớn nhất không quá `burst` × máu người đó,
    thủ × (1 + w × (`def` − 1)), thưởng kinh nghiệm / vàng ×
    (1 + w × (`reward` − 1)). Có thức tỉnh (hệ số máu > 1): tên thêm `suffix`, dòng nhật ký, hạ được thêm `items`.
  - **Máu chung** (phòng sự kiện, tổ đội; `join/3`): người vào đầu đặt máu (máu gốc + phần thức tỉnh của mình); mỗi
    người vào sau cộng `per_player` × máu gốc (nhóm đông trận vẫn đủ dài) cộng phần thức tỉnh của người đó; mỗi người
    một lần.

  Ước tính lượt hạ trùm: đòn kỹ năng mạnh nhất đang mang (hệ số × thông thạo) × cánh × sát thương kỹ năng × kỳ vọng chí
  mạng, trừ thủ như `Engine.damage/4`. Lượt trùm hạ người: đòn thường trùm (kỳ vọng chí mạng) trừ thủ, × hấp thụ cánh /
  Excellent. Không tính khắc hệ, thời tiết, bùa, né: chỉ để so mức.
  """

  alias HacLong.Game.{Bestiary, Data, Engine, Mastery}

  def rules, do: Data.rules().awaken

  @doc "Cấu hình Thức Tỉnh của trùm `key` (vd \"secret\"), nil nếu trùm đó không bật."
  def config(key), do: rules().bosses[String.to_atom(key)]

  defp soft, do: Data.rules().combat.soft_floor

  defp hit(raw, dfn) do
    if raw > 0, do: max(raw * raw / (raw + max(dfn, 0)), raw * soft()), else: 0
  end

  @doc "Ước tính số lượt nhân vật `p` cần để hạ quái `m` (máu tối đa)."
  def turns(p, m) do
    d = Engine.derived(p)

    {mult, def_mult} =
      p
      |> Engine.skills()
      |> Enum.map(fn k ->
        {(k[:mult] || 1) * Mastery.mult(Mastery.level(p, k.id)), k[:def_mult]}
      end)
      |> Enum.max_by(&elem(&1, 0), fn -> {1, nil} end)

    crit = 1 + min(d.crit, 1) * max(d.critMult - 1, 0)
    raw = d.atk * mult * (1 + d.wingDmg) * (1 + d.skillDmg) * crit
    m.maxHp / max(hit(raw, m.def * (1 - d.ignoreDef) * (def_mult || 1)), 1)
  end

  @doc "Ước tính số lượt quái `m` (công `atk`) cần để hạ nhân vật `p` đầy máu, không uống bình."
  def die_turns(p, m, atk \\ nil) do
    d = Engine.derived(p)
    cm = m[:crit_mult] || Data.rules().combat.monster_crit_mult
    raw = (atk || m.atk) * (1 + (m[:crit] || 0) * (cm - 1))
    taken = (1 - d.wingAbsorb) * (1 - d.excAbsorb)
    d.maxHp / max(hit(raw, d.def) * taken, 1)
  end

  @doc "Hệ số máu cho người cần `t` lượt (ước tính): `min_turns / t`, trong [1, hp_cap]."
  def hp(t, cfg), do: min(max(min_turns(cfg) / max(t, 0.01), 1.0), (cfg[:hp_cap] || 10) * 1.0)

  # mục tiêu lượt của trùm (`min_turns` riêng, không có thì chung)
  defp min_turns(cfg), do: cfg[:min_turns] || rules().min_turns

  @doc "Mức thức tỉnh 0..1 cho người cần `t` lượt."
  def weight(t, cfg \\ %{}), do: min(max(1 - t / min_turns(cfg), 0.0), 1.0)

  @doc """
  Trận đang đánh trùm `key` (`p.battle.monster`, đã nhân theo chuyển sinh): áp Thức Tỉnh theo mức chênh của `p`; luôn
  ghi `base_max` (máu gốc) và `group_extra` (phần máu chung mỗi người vào sau) cho trận chung. Gọi một lần mỗi trận.
  `over`: đè cấu hình (vd `%{min_turns: 6}` từ quản trị, `HacLong.Adaptive`); `min_turns` 0 là tắt.
  """
  def maybe(p, key, over \\ %{})

  def maybe(%{battle: %{monster: _}} = p, "lord", over),
    do: p |> do_maybe("lord", over) |> rematch()

  def maybe(%{battle: %{monster: _}} = p, key, over), do: do_maybe(p, key, over)
  def maybe(p, _key, _over), do: p

  defp do_maybe(%{battle: %{monster: m}} = p, key, over) do
    cfg = config(key) && Map.merge(config(key), over)

    if cfg == nil or Map.has_key?(m, :base_max) or cfg[:min_turns] == 0 do
      p
    else
      t = turns(p, m)
      hm = hp(t, cfg)
      w = weight(t, cfg)
      base = m.maxHp
      up = fn v, f -> if is_number(v), do: round(v * f), else: v end

      shared = %{
        base_max: base,
        # trùm có `per_player` riêng (Động Bí Ẩn) giữ số của trùm; còn lại theo kiểu phòng sự kiện, quản trị chỉnh được
        group_extra:
          round(base * (cfg[:per_player] || HacLong.FightStyles.get("room.per_player")))
      }

      if hm <= 1.0 do
        put_in(p.battle.monster, Map.merge(m, Map.put(shared, :awaken_extra, 0)))
      else
        atk = awaken_atk(p, m, w, cfg)
        dfm = 1 + w * (cfg.def - 1)
        rw = 1 + w * (cfg.reward - 1)

        m =
          m
          |> Map.merge(shared)
          |> Map.merge(%{
            maxHp: up.(base, hm),
            hp: up.(base, hm),
            atk: atk,
            def: up.(m.def, dfm),
            xp: up.(m[:xp], rw),
            gold: up.(m[:gold], rw),
            name: m.name <> rules().suffix,
            awakened: true,
            awaken_extra: up.(base, hm) - base
          })

        line = %{
          text:
            "🔥 #{m.name}: cảm nhận sức mạnh của #{p.name}, trùm thức tỉnh! (máu ×#{fmt(hm)}, thủ ×#{fmt(dfm)}, " <>
              "công ×#{fmt(atk / max(p.battle.monster.atk, 1))})",
          kind: "bad"
        }

        p = put_in(p.battle.monster, m)
        put_in(p.battle.log, p.battle.log ++ [line])
      end
    end
  end

  @rematch_key {__MODULE__, :lord_rematch_mult}

  @doc """
  Chúa tể hạ lại (DECISIONS "Chúa tể hạ lại"): người đã chuyển sinh ≥ `Engine.max_rebirths/0` đánh chúa tể mình đã từng
  hạ (chuyển sinh vô hạn phải hạ lại mỗi lần) — máu, công chúa tể × `lord_rematch_mult/0`. Lần hạ đầu giữ nguyên.
  """
  def rematch?(p, m),
    do:
      m[:lord] == true and (Map.get(p, :rebirths) || 0) >= Engine.max_rebirths() and
        Bestiary.count(p, m.id) >= 1

  def rematch(%{battle: %{monster: m}} = p) do
    f = lord_rematch_mult()

    if f != 1 and rematch?(p, m) do
      up = fn v -> if is_number(v), do: max(1, round(v * f)), else: v end

      # máu gốc / phần thức tỉnh (máu chung khi đánh cùng) giảm theo cùng hệ số
      m =
        Enum.reduce([:maxHp, :hp, :atk, :base_max, :awaken_extra], m, fn k, m ->
          if is_number(m[k]), do: Map.put(m, k, up.(m[k])), else: m
        end)

      line = %{text: "#{m.name} từng bị #{p.name} hạ: máu, công ×#{fmt(f)}.", kind: "info"}
      p = put_in(p.battle.monster, m)
      put_in(p.battle.log, (p.battle.log || []) ++ [line])
    else
      p
    end
  end

  def rematch(p), do: p

  @doc "Hệ số chúa tể hạ lại đang dùng: quản trị đặt (admin_log op `lord_rematch_mult`), không có thì rules.json."
  def lord_rematch_mult do
    case :persistent_term.get(@rematch_key, :unset) do
      :unset ->
        v = load_rematch()
        :persistent_term.put(@rematch_key, v)
        v

      v ->
        v
    end
  end

  def set_lord_rematch_mult(v) when is_number(v) do
    :persistent_term.put(@rematch_key, v * 1.0)
    v * 1.0
  end

  def default_lord_rematch_mult, do: Map.get(config("lord") || %{}, :rematch_mult, 1) * 1.0

  defp load_rematch do
    case HacLong.Admin.recent_op("lord_rematch_mult", 1) do
      [%{params: %{"mult" => v}}] ->
        HacLong.Game.CsScale.parse_slope(v) || default_lord_rematch_mult()

      _ ->
        default_lord_rematch_mult()
    end
  rescue
    _ -> default_lord_rematch_mult()
  catch
    :exit, _ -> default_lord_rematch_mult()
  end

  # công thức tỉnh: nhích về mức hạ người này trong `die_turns` lượt (ước tính), theo mức thức tỉnh `w`; không giảm.
  # Trần `burst` (của trùm, không có thì chung): đòn lớn nhất (chiêu đặc biệt hoặc chí mạng) không quá `burst` × máu tối đa của người này (không bị
  # hạ một phát, kịp uống bình).
  defp awaken_atk(p, m, w, cfg) do
    target = rules().die_turns
    by_die = solve(m.atk, &(die_turns(p, m, &1) <= target))
    burst = cfg[:burst] || rules().burst
    by_burst = solve(m.atk, &(max_hit(p, m, &1) >= burst * Engine.derived(p).maxHp))
    need = max(min(by_die, by_burst), m.atk)
    round(m.atk + w * (need - m.atk))
  end

  # công nhỏ nhất (≥ `atk`) làm `ok?` đúng (tìm nhị phân, `ok?` tăng dần theo công)
  defp solve(atk, ok?) do
    if ok?.(atk) do
      atk
    else
      Enum.reduce(1..30, {atk, atk * 100}, fn _, {lo, hi} ->
        mid = (lo + hi) / 2
        if ok?.(mid), do: {lo, mid}, else: {mid, hi}
      end)
      |> elem(1)
    end
  end

  @doc "Đòn lớn nhất của quái `m` (công `atk`) lên `p`: chiêu đặc biệt hoặc chí mạng, đã trừ thủ và hấp thụ."
  def max_hit(p, m, atk) do
    d = Engine.derived(p)
    cm = m[:crit_mult] || Data.rules().combat.monster_crit_mult
    k = max((m[:special] || %{})[:mult] || 1, cm)
    hit(atk * k, d.def) * (1 - d.wingAbsorb) * (1 - d.excAbsorb)
  end

  # hệ số in ra nhật ký (số nguyên từ rules.json như hp_cap 30 cũng được)
  defp fmt(x), do: (x * 1.0) |> Float.round(1) |> to_string() |> String.replace(".", ",")

  @doc """
  Máu chung khi `uid` vào trận (phòng sự kiện, tổ đội). `pool` = nil (chưa ai đánh) hoặc `%{max, hp, joined}`;
  `m`: trùm trong trận của người vào (`base_max`, `awaken_extra`, `group_extra` từ `maybe/2`). Người vào đầu đặt máu
  = máu gốc + phần thức tỉnh; người vào sau cộng `group_extra` + phần thức tỉnh của mình, và nếu bản quái của người đó máu
  cao hơn máu chung (quái co giãn theo chuyển sinh) thì cộng thêm phần chênh; mỗi người một lần.
  """
  def join(nil, uid, m) do
    max = (m[:base_max] || m.maxHp) + (m[:awaken_extra] || 0)
    %{max: max, hp: max, joined: MapSet.new([uid])}
  end

  def join(%{joined: joined} = pool, uid, m) do
    if MapSet.member?(joined, uid) do
      pool
    else
      # người vào sau mạnh hơn (bản quái co giãn theo chuyển sinh của họ máu cao hơn, DECISIONS "Quái co giãn theo chuyển
      # sinh người đánh"): máu chung nâng lên ít nhất tới máu bản của người đó
      # (chỉ quái thường; trùm Thức Tỉnh / quái sự kiện có `base_max` đã cộng phần riêng ở trên)
      raise = if m[:base_max], do: 0, else: max(0, (m[:maxHp] || 0) - pool.max)
      add = (m[:awaken_extra] || 0) + (m[:group_extra] || 0) + raise
      %{pool | max: pool.max + add, hp: pool.hp + add, joined: MapSet.put(joined, uid)}
    end
  end

  @doc "Vật phẩm thưởng thêm khi hạ bản Thức Tỉnh của trùm `key`."
  def items(key), do: (config(key) || %{})[:items] || %{}
end
