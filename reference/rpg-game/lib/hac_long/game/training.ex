defmodule HacLong.Game.Training do
  @moduledoc """
  Võ Đường (DECISIONS "Võ Đường: sân tập đánh thử"): đánh thử với hình nhân do máy điều khiển, không mất gì, không được gì.

  - Đối thủ: hình nhân 4 lớp (`dk`, `dw`, `elf`, `mg`), bao cát (`bag`, không đánh lại) hoặc bản sao chính mình (`self`).
  - Hình nhân dựng như mô phỏng cân bằng (`scripts/pvp/build.exs`): cấp tối đa (`RULES.character.max_level`), `k` lần chuyển sinh, đồ / ép / dòng / cánh /
    tháp / thông thạo theo hồ sơ người chơi thật ở mốc k (`priv/game_data/profiles/tier_profile.json`), mức đầu tư
    `typical` (hồ sơ), `strong` (ép +7, 2 dòng Excellent, May mắn, cánh 2 +3, tháp ≥ 80) hoặc `max` (mọi món +11, đủ dòng
    Excellent, đủ dòng cộng thêm, May mắn, kỹ năng: vũ khí, khiên / vũ khí tay trái, bộ giáp, 2 nhẫn, dây chuyền, cánh 3;
    thú Hắc Long Chân Thân cấp tối đa, tháp 100). Dựng một lần mỗi bộ (`{lớp, k, mức}`) rồi giữ trong bộ nhớ.
  - Mốc k từ 0 tới `max_k/0` (quản trị đặt, mặc định `RULES.training.max_k`); quá mốc cuối của hồ sơ đồ thì dùng đồ mốc
    cuối, số lần chuyển sinh (điểm cộng) vẫn theo k.
  - Ở phòng riêng `vo_duong` (DECISIONS "Võ Đường: phòng riêng, luật đồ sát"): 4 hình nhân đứng như NPC, chạm vào để đồ
    sát. Trận theo luật đồ sát (bảng hệ số lớp `class_taken_by_rebirth`, đòn mở màn), đối thủ máy ra đòn như người
    (kỹ năng, buff, thú, hồi máu); `Session` giữ bản nhân vật trước trận và trả lại y nguyên khi xong.
  """

  alias HacLong.Admin
  alias HacLong.Game.{Commands, Data, Engine, Gear, Mastery}

  @profile_path Path.expand("../../../priv/game_data/profiles/tier_profile.json", __DIR__)
  @external_resource @profile_path
  @profile @profile_path |> File.read!() |> Jason.decode!()

  @classes ~w(dk dw elf mg)
  @modes ~w(typical strong max)
  @r Data.rules().training
  @min_level @r.min_level
  @room @r.room

  def classes, do: @classes
  def modes, do: @modes
  def min_level, do: @min_level
  def room, do: @room
  def rules, do: @r

  @doc "Mốc chuyển sinh cao nhất chọn được cho hình nhân (quản trị đặt; lưu ở dòng `admin_log` op `training_cfg` mới nhất)."
  def max_k do
    case :persistent_term.get({__MODULE__, :max_k}, nil) do
      nil ->
        k = loaded_max_k()
        :persistent_term.put({__MODULE__, :max_k}, k)
        k

      k ->
        k
    end
  end

  @doc "Quản trị: đặt mốc tối đa (0..`RULES.training.max_k_limit`)."
  def set_max_k(k) when is_integer(k) do
    if k in 0..@r.max_k_limit do
      :persistent_term.put({__MODULE__, :max_k}, k)
      {:ok, k}
    else
      {:error, "Mốc tối đa phải từ 0 tới #{@r.max_k_limit}."}
    end
  end

  def set_max_k(_), do: {:error, "Mốc tối đa phải là số nguyên."}

  defp loaded_max_k do
    case HacLong.Admin.recent_op("training_cfg", 1) do
      [%{params: %{"max_k" => k}}] when is_integer(k) -> min(max(k, 0), @r.max_k_limit)
      _ -> @r.max_k
    end
  rescue
    _ -> @r.max_k
  end

  defp dummy_npc(foe) do
    Enum.find(
      HacLong.World.Maps.get(@room).npcs,
      &(&1.role == "training_dummy" and &1.cls == foe)
    )
  end

  @doc "Mã NPC hình nhân / bao cát `foe` đứng trong phòng (nil: không đứng trên bản đồ, vd bản sao)."
  def npc(foe), do: (n = dummy_npc(foe)) && n.id

  @doc "Ô của hình nhân / bao cát `foe` trong phòng, hoặc nil."
  def spot(foe), do: (n = dummy_npc(foe)) && n.at

  @doc "Ngoại hình hình nhân lớp `cls` đứng ở Võ Đường (bộ Tối đa)."
  def look(cls) when cls in @classes, do: Engine.look(dummy(cls, 0, "max"))

  @mode_name %{"typical" => "điển hình", "strong" => "chăm", "max" => "tối đa"}
  def mode_name(m), do: @mode_name[m] || m

  # chăm: người chơi ép kỹ, cánh 2 (như mô phỏng `UP=9 EXC=2 WING=2`)
  @strong %{"up" => 7, "exc" => 2, "opt" => 2, "luck" => true, "wing" => 2, "wing_up" => 3}

  @exc_w ~w(atk_pct crit heal_kill mp_kill atk_lvl ar_pct)
  @exc_a ~w(hp_pct dmg_red gold_pct mp_pct reflect def_rate)
  @set %{
    "dk" => {"item_0_19", "item_0_19", ~w(item_7_33 item_8_33 item_9_33 item_10_33 item_11_33)},
    "dw" => {"item_5_11", "item_5_11", ~w(item_7_30 item_8_30 item_9_30 item_10_30 item_11_30)},
    "elf" => {"item_4_24", nil, ~w(item_7_31 item_8_31 item_9_31 item_10_31 item_11_31)},
    "mg" => {"item_0_28", "item_0_28", ~w(item_8_29 item_9_29 item_10_29 item_11_29)}
  }
  @share %{
    "dk" => [{"str", 0.45}, {"agi", 0.2}, {"vit", 0.25}, {"ene", 0.1}],
    "dw" => [{"ene", 0.5}, {"agi", 0.2}, {"vit", 0.2}, {"str", 0.1}],
    "elf" => [{"agi", 0.45}, {"str", 0.2}, {"vit", 0.25}, {"ene", 0.1}],
    "mg" => [{"str", 0.4}, {"ene", 0.25}, {"agi", 0.2}, {"vit", 0.15}]
  }
  @wear ~w(weapon helm armor pants gloves boots ring pendant)

  @doc "Hồ sơ đồ của mốc `k` (0..10; quá thì mốc cuối)."
  def row(k) do
    tiers = @profile["tiers"]
    tiers[to_string(min(max(k, 0), 10))] || tiers["10"]
  end

  @doc "Hình nhân lớp `cls`, mốc chuyển sinh `k`, mức `mode` (dựng một lần rồi giữ trong bộ nhớ)."
  def dummy(cls, k, mode) when cls in @classes and mode in @modes do
    k = min(max(k, 0), @r.max_k_limit)
    key = {__MODULE__, cls, k, mode}

    case :persistent_term.get(key, nil) do
      nil ->
        p = build(cls, k, mode)
        :persistent_term.put(key, p)
        p

      p ->
        p
    end
  end

  defp build(cls, k, "max"), do: gen_max(cls, k) |> named(cls, k, "max")

  defp build(cls, k, "strong") do
    r = row(k)
    r = Map.merge(r, @strong) |> Map.put("tower", max(r["tower"] || 0, 80))
    tier_gen(cls, k, r) |> named(cls, k, "strong")
  end

  defp build(cls, k, _typical), do: tier_gen(cls, k, row(k)) |> named(cls, k, "typical")

  defp named(p, cls, k, mode),
    do: %{p | name: "Hình Nhân #{Data.class(cls).name} CS #{k} (#{mode_name(mode)})"}

  @doc "Bao cát mốc `k`: máu rất lớn, thủ như hình nhân Kiếm Sĩ điển hình cùng mốc; không đánh lại."
  def bag(k) do
    d = Engine.derived(dummy("dk", k, "typical"))

    %{
      id: "training_bag",
      name: "Bao Cát",
      level: Engine.max_level(),
      boss: false,
      final: false,
      special: nil,
      on_hit: nil,
      maxHp: 99_999_999,
      hp: 99_999_999,
      atk: 0,
      def: d.def,
      crit: 0,
      dodge: 0,
      xp: 0,
      gold: 0,
      passive: true,
      training: true,
      mskills: [],
      mskill_chance: 0
    }
  end

  # ---------- dựng (như scripts/pvp/build.exs) ----------

  defp op(p, name, params) do
    {:ok, f} = Admin.build(name, params)
    {:ok, p, _} = f.(p)
    p
  end

  defp picks(cls, slot, lv, hands) do
    Data.items()
    |> Enum.filter(fn {_, i} ->
      i[:slot] == slot and i[:tier] != nil and cls in (i[:classes] || []) and
        (i[:level] || 0) <= max(lv, 1) and (hands == nil or i[:hands] == hands)
    end)
    |> Enum.sort_by(fn {_, i} -> {-(i[:atkMax] || i[:def] || 0), -(i[:level] || 0)} end)
    |> Enum.map(&elem(&1, 0))
  end

  defp wear(p, ids, params, hand \\ nil) do
    Enum.reduce_while(ids, {p, :none}, fn id, {p, _} ->
      p2 = op(p, "give_gear", Map.put(params, "base", id))
      g = Enum.find(Gear.bag(p2), &(&1.base == id))

      cmd =
        %{"act" => "equip", "id" => g.uid}
        |> then(&if(hand, do: Map.put(&1, "hand", hand), else: &1))

      {r, p3} = Commands.run(p2, cmd)
      if r[:ok] == false, do: {:cont, {p, :none}}, else: {:halt, {p3, id}}
    end)
  end

  defp base_char(cls, k, tower) do
    {_, p} = Commands.run(nil, %{"act" => "create", "name" => "HinhNhan#{cls}", "cls" => cls})

    p =
      p
      |> op("set_rebirths", %{"n" => k})
      |> op("set_level", %{"level" => Engine.max_level()})
      |> op("set_tower", %{"floor" => tower})
      |> op("reset_stats", %{})

    total = p.points
    add = Map.new(@share[cls], fn {s, x} -> {s, floor(total * x)} end)
    {first, _} = hd(@share[cls])
    add = Map.update!(add, first, &(&1 + total - Enum.sum(Map.values(add))))
    p |> op("add_stats", add) |> op("add_points", %{"n" => -total})
  end

  defp finish(p) do
    p =
      p
      |> op("give_item", %{"id" => "potion_l", "count" => 500})
      |> op("give_item", %{"id" => "mana_l", "count" => 500})

    d = Engine.derived(p)
    %{p | hp: d.maxHp} |> Map.put(:mp, d.maxMp)
  end

  defp tier_gen(cls, k, r) do
    p = base_char(cls, k, r["tower"] || 0)

    base =
      %{"up" => r["up"], "luck" => r["luck"]}
      |> then(&if((r["opt"] || 0) > 0, do: Map.put(&1, "opt", r["opt"]), else: &1))

    exc_w = Enum.take(@exc_w, r["exc"] || 0)
    exc_a = Enum.take(@exc_a, r["exc"] || 0)
    dual = cls in Data.rules().dual_wield.classes

    lv = %{
      "weapon" => r["weapon_level"],
      "ring" => r["jewel_level"],
      "pendant" => r["jewel_level"]
    }

    p =
      Enum.reduce(@wear, p, fn slot, p ->
        l = lv[slot] || r["armor_level"]
        exc = if slot in ~w(weapon pendant), do: exc_w, else: exc_a
        params = Map.merge(base, %{"exc" => exc, "skill" => slot == "weapon" and r["skill"]})
        ids = picks(cls, slot, l, if(slot == "weapon" and dual, do: 1))
        n = if slot == "ring", do: 2, else: 1

        Enum.reduce(1..n, p, fn _, p ->
          case wear(p, ids, params) do
            {p, :none} ->
              p

            {p, id} ->
              if slot == "weapon" and dual, do: elem(wear(p, [id], params, "left"), 0), else: p
          end
        end)
      end)

    p =
      if (r["wing"] || 0) > 0 do
        wp = Map.merge(base, %{"up" => r["wing_up"] || 0, "base" => "wing_#{cls}_#{r["wing"]}"})
        wp = if r["wing"] >= 2, do: Map.put(wp, "wopt", "ignore_def"), else: wp
        p = op(p, "give_gear", wp)
        g = Enum.find(Gear.bag(p), &(&1.base == wp["base"]))
        elem(Commands.run(p, %{"act" => "equip", "id" => g.uid}), 1)
      else
        p
      end

    p = if r["pet"], do: op(p, "give_pet", %{"id" => r["pet"], "level" => 20}), else: p
    p |> op("set_mastery", %{"lv" => min(Mastery.max(), r["mastery"] || 0)}) |> finish()
  end

  defp gen_max(cls, k) do
    p = base_char(cls, k, 100)
    {weapon, left, set} = @set[cls]
    full = %{"up" => 11, "luck" => true, "opt" => Gear.max_opt()}
    exc_w = @exc_w
    exc_a = @exc_a

    p = op(p, "give_gear", Map.merge(full, %{"base" => weapon, "skill" => true, "exc" => exc_w}))

    p =
      Enum.reduce(set, p, &op(&2, "give_gear", Map.merge(full, %{"base" => &1, "exc" => exc_a})))

    p =
      p
      |> op("give_gear", Map.merge(full, %{"base" => "item_13_24", "exc" => exc_a}))
      |> op("give_gear", Map.merge(full, %{"base" => "item_13_24", "exc" => exc_a}))
      |> op("give_gear", Map.merge(full, %{"base" => "item_13_27", "exc" => exc_w}))
      |> op("give_gear", Map.merge(full, %{"base" => "wing_#{cls}_3", "wopt" => "ignore_def"}))

    p =
      Enum.reduce(Gear.bag(p), p, fn g, p ->
        {r, p2} = Commands.run(p, %{"act" => "equip", "id" => g.uid})
        if r[:ok] == false, do: p, else: p2
      end)

    p =
      if left do
        p =
          op(p, "give_gear", Map.merge(full, %{"base" => left, "skill" => true, "exc" => exc_w}))

        g = Enum.find(Gear.bag(p), &(&1.base == left))
        {r, p2} = Commands.run(p, %{"act" => "equip", "id" => g.uid, "hand" => "left"})
        if r[:ok] == false, do: p, else: p2
      else
        p
      end

    p
    |> op("give_pet", %{"id" => @r.max_pet, "level" => HacLong.Game.Pets.max_level(@r.max_pet)})
    |> op("set_mastery", %{"lv" => Mastery.max()})
    |> finish()
  end

  # ---------- báo cáo sau trận ----------

  @doc """
  Bảng kết quả từ nhật ký trận (`log` của người đánh): lượt, sát thương gây / nhận, đòn lớn nhất, tỉ lệ trúng, chí
  mạng, bị né, bình đã uống.
  """
  def report(b) do
    log = b.log || []
    mine = Enum.filter(log, &(&1[:who] == "me"))
    foe = Enum.filter(log, &(&1[:who] == "foe"))
    hits = Enum.filter(mine, &is_number(&1[:dmg]))
    dealt = Enum.sum(Enum.map(hits, & &1.dmg))
    taken = foe |> Enum.filter(&is_number(&1[:dmg])) |> Enum.map(& &1.dmg) |> Enum.sum()
    swings = length(hits) + Enum.count(mine, &(&1[:miss] == true))
    turns = max(b[:turn] || 1, 1)

    %{
      result: b.result,
      turns: turns,
      dealt: dealt,
      per_turn: round(dealt / turns),
      best: hits |> Enum.map(& &1.dmg) |> Enum.max(fn -> 0 end),
      hit_rate: if(swings > 0, do: Float.round(length(hits) / swings, 2), else: 0.0),
      crits: Enum.count(hits, &(&1[:crit] == true)),
      taken: taken,
      foe_miss: Enum.count(foe, &(&1[:miss] == true)),
      foe_swings: length(foe),
      potions: Enum.count(log, &(&1[:potion] != nil))
    }
  end

  # ---------- quản trị ----------

  @doc "Quản trị: đặt bản sao nhân vật `p` làm đối thủ riêng của quản trị `uid` (đối thủ `custom` ở Võ Đường)."
  def put_custom(uid, p), do: :persistent_term.put({__MODULE__, :custom, uid}, %{p | battle: nil})

  @doc "Đối thủ riêng quản trị `uid` đã đặt, hoặc nil."
  def custom(uid), do: :persistent_term.get({__MODULE__, :custom, uid}, nil)

  @doc """
  Bản sao người `p` (mã `uid`) trong trận Võ Đường, cả hai chiều (hình nhân mình đánh / bản sao mình hình nhân đánh):
  luật đồ sát (bảng hệ số lớp của đồ sát).
  """
  def copy(p, uid),
    do: HacLong.Clone.opponent(p, uid) |> Map.put(:training, true)

  @doc """
  Bản sao nhân vật người khác (mã `uid`) làm đối thủ Võ Đường của `me` (DECISIONS "Bỏ Đấu trường, Võ Đường đánh bản sao
  người khác"): đồ, kỹ năng, thú như đã lưu, đầy máu / MP, tên "Bản Sao …". Không có / là chính mình thì nil.
  """
  def other(uid, me) when is_integer(uid) and uid != me do
    case HacLong.Game.Characters.load(uid) do
      %{} = p ->
        d = Engine.derived(p)
        %{p | hp: d.maxHp, name: "Bản Sao #{p.name}", battle: nil} |> Map.put(:mp, d.maxMp)

      _ ->
        nil
    end
  end

  def other(_uid, _me), do: nil

  @doc """
  Tìm nhân vật theo tên (chứa `q`, không phân biệt hoa thường) để đánh bản sao ở Võ Đường, trừ chính `me`; tối đa `n`
  người, tên khớp đúng lên đầu. `[%{user_id, name, cls, level, rebirths, tag}]`.
  """
  def find(me, q, n \\ 10) do
    import Ecto.Query
    q = q |> to_string() |> String.replace(~r/[%_\\\\]/, "") |> String.trim()

    if q == "" do
      []
    else
      from(c in HacLong.Game.Character,
        left_join: gm in "guild_members",
        on: gm.user_id == c.user_id,
        left_join: g in "guilds",
        on: g.id == gm.guild_id,
        where: c.user_id != ^me and ilike(c.name, ^"%#{q}%"),
        order_by: [
          desc: fragment("lower(?) = lower(?)", c.name, ^q),
          desc: c.rebirths,
          desc: c.level,
          asc: c.name
        ],
        limit: ^n,
        select: %{
          user_id: c.user_id,
          name: c.name,
          cls: c.cls,
          level: c.level,
          rebirths: c.rebirths,
          tag: g.tag
        }
      )
      |> HacLong.Repo.all()
    end
  end

  @doc """
  Quản trị: chạy `run` (vòng tròn) ở tiến trình nền; mỗi lúc một vòng tròn trên server. `:ok` / `:busy`.
  """
  def start_round_robin(run) do
    me = make_ref()

    if :persistent_term.get({__MODULE__, :rr}, nil) do
      :busy
    else
      :persistent_term.put({__MODULE__, :rr}, me)

      Task.start(fn ->
        try do
          run.()
        after
          :persistent_term.erase({__MODULE__, :rr})
        end
      end)

      :ok
    end
  end

  @doc """
  Quản trị: 4 hình nhân mốc `k` (0..`RULES.training.max_k_limit`, không phụ thuộc mốc chọn được ở Võ Đường), mức
  `mode` đánh vòng tròn theo luật đồ sát thật (`HacLong.Game.SlayDuel`: hai bên đều đánh như người, luân phiên lượt —
  cùng cách với công cụ chỉnh bảng hệ số lớp `scripts/pvp/tune.exs`), mỗi cặp `n` trận mỗi chiều. Trả
  `%{lớp => tỉ lệ thắng}` (cả khi đánh trước lẫn đánh sau, trận hòa không tính).
  """
  def round_robin(k, mode, n) do
    ps = Map.new(@classes, &{&1, dummy(&1, k, mode)})

    # 12 cặp đánh song song (mỗi cặp một tiến trình)
    tab =
      for(a <- @classes, b <- @classes, a != b, do: {a, b})
      |> Task.async_stream(
        fn {a, b} ->
          res = for _ <- 1..n, do: HacLong.Game.SlayDuel.fight(ps[a], %{ps[b] | name: "#{b}x"})
          decided = Enum.count(res, &(&1 in [1, 2]))
          {{a, b}, Enum.count(res, &(&1 == 1)) / max(decided, 1)}
        end,
        timeout: :infinity,
        ordered: false
      )
      |> Map.new(fn {:ok, r} -> r end)

    Map.new(@classes, fn c ->
      x = for({{a, _}, w} <- tab, a == c, do: w) ++ for({{_, b}, w} <- tab, b == c, do: 1 - w)
      {c, Float.round(Enum.sum(x) / length(x), 2)}
    end)
  end

  @doc """
  Quản trị → 🧪 Mô phỏng (DECISIONS "Quản trị: 13 tính năng"): ma trận đồ sát bên A (mốc `ka`, mức `ma`) đấu bên B (mốc
  `kb`, mức `mb`) ở cả 16 cặp lớp (kể cả cùng lớp), `n` trận mỗi chiều, luật đồ sát thật (`SlayDuel`). Trả
  `%{avg, lo, hi, cells: %{"a-b" => tỉ lệ A thắng}}` (trận hòa không tính).
  """
  def matrix({ka, ma}, {kb, mb}, n) do
    pairs =
      for(a <- @classes, b <- @classes, do: {a, b})
      |> Task.async_stream(
        fn {a, b} ->
          pa = dummy(a, ka, ma)
          pb = %{dummy(b, kb, mb) | name: "#{b}B"}
          r1 = for _ <- 1..n, do: HacLong.Game.SlayDuel.fight(pa, pb)
          r2 = for _ <- 1..n, do: HacLong.Game.SlayDuel.fight(pb, pa)
          w = Enum.count(r1, &(&1 == 1)) + Enum.count(r2, &(&1 == 2))
          decided = Enum.count(r1 ++ r2, &(&1 in [1, 2]))
          {"#{a}-#{b}", w / max(decided, 1)}
        end,
        timeout: :infinity,
        ordered: false
      )
      |> Map.new(fn {:ok, r} -> r end)

    vals = Map.values(pairs)
    {lo, hi} = Enum.min_max(vals)
    %{avg: Float.round(Enum.sum(vals) / length(vals), 2), lo: lo, hi: hi, cells: pairs}
  end

  @doc "Mốc chuyển sinh cao nhất cho mô phỏng vòng tròn của quản trị (`RULES.training.max_k_limit`)."
  def max_k_limit, do: @r.max_k_limit
end
