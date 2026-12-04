defmodule HacLong.Game.AutoHunt do
  @moduledoc """
  Tự đánh quái (Phase 4, `DECISIONS.md` B-31): chỉ chạy khi người chơi đang online (còn tab mở), trên bản đồ đang đứng.

  Cài đặt nằm ở `p.auto` (chỉ trong bộ nhớ, không lưu database; đóng hết tab là tắt):
  `%{map, target, hp, mp, loot, keep, range, origin, skills, kills}`. Bật là lưu cài đặt (trừ bản đồ, chỗ bật, số
  quái) vào `p.auto_cfg` (cột `characters.auto_cfg`) để lần sau, máy khác, mở lại đúng như cũ.

  - `target`: `"all"` (mọi quái trên bản đồ), `"level"` (quái cấp không quá cấp mình + 1; bản đồ không có con nào
    như vậy, vd vùng chuyển sinh, thì mọi quái) hoặc mã một loại quái có trên bản đồ.
  - `hp`, `mp`: % máu / MP dưới mức này thì uống bình (`RULES.auto.hp_pct`, `mp_pct`).
  - `loot`: `"all"` giữ mọi đồ rơi; `"pick"` hủy món đồ vừa nhặt không thuộc loại nào trong `keep`
    (`RULES.auto.keep`: exc, anc, luck, opt, better, cls, ring, pendant, mat; cánh / ngọc / vật phẩm khác luôn giữ;
    nguyên liệu bỏ ngay lúc rơi, `trash_item?/2`).
    `"good"` cũ đọc như `"pick"` với `RULES.auto.keep_default`.
  - `range`: 0 săn cả bản đồ; N chỉ đánh quái trong N ô (Manhattan) quanh `origin` (chỗ bật), hết quái thì về `origin`.
  - `skills`: `"all"` dùng bộ kỹ năng (buff trước), `"basic"` chỉ đòn thường, `"boss"` chỉ dùng kỹ năng với trùm /
    tinh anh / quái vàng / quái Bóng Đêm (`Brain.fight/4`).
  - `kills`: số quái đã hạ lúc bật (client hiện số hạ được từ lúc bật).

  `decide/2` là hàm thuần: từ nhân vật và trạng thái bản đồ (`MapServer.snapshot/1`) trả `{:cmd, lệnh}` (lệnh như
  client gửi, chạy qua `Session` nên theo đúng luật và giới hạn tốc độ), `:wait` hoặc `{:stop, lý_do}`. Dùng lại
  `HacLong.Bots.Brain` (đánh, tìm đường), kỹ năng là bộ 4 kỹ năng đang mang (`Engine.skills/1`).

  Dừng khi: hết bình máu, có người tên đỏ (đồ sát) trên bản đồ, bị đồ sát, thua / bỏ chạy, rời bản đồ.
  """
  alias HacLong.Bots.Brain
  alias HacLong.Game.{Data, Engine, Gear}
  alias HacLong.World.Maps

  @r Data.rules().auto

  @doc "Nhịp (ms) tới lần ra lệnh sau, theo lệnh vừa gửi."
  def delay(%{battle: %{}}, _cmd), do: @r.tick_ms.battle
  def delay(_p, %{"act" => "move"}), do: @r.tick_ms.move
  def delay(_p, _cmd), do: @r.tick_ms.idle

  @doc "Bản đồ tự đánh được: có quái hồi sinh, không riêng, không phải Tháp / Hỗn Chiến Thành / Công Thành Chiến."
  def map_ok?(id) do
    m = Maps.get(id)

    m != nil and not m.private and m.spawns != [] and
      id not in ["tower", HacLong.CastleSiege.map_id()] and not HacLong.ChaosCastle.map?(id)
  end

  @doc "Loại quái (mã, tên, cấp) trên bản đồ `id`, để client cho chọn."
  def kinds(id) do
    case Maps.get(id) do
      nil ->
        []

      m ->
        m.spawns
        |> Enum.map(& &1.monster)
        |> Enum.uniq()
        |> Enum.map(&%{id: &1, level: Brain.monster_level(m, &1), name: name(&1)})
    end
  end

  defp name(kind), do: (Data.side_monster(kind) || Data.monster(kind) || %{name: kind}).name

  @doc """
  Lệnh `"auto_save"` (⚙ → 💾 Lưu): lưu cài đặt tự đánh vào `auto_cfg` mà không bắt đầu (nút 🤖 bật / tắt dùng cài đặt
  đã lưu). Ngưỡng % máu / mana dùng chung cho ⚡ Đánh nhanh. Đang tự đánh thì áp luôn (không đổi chỗ bắt đầu).
  """
  def save(p, c) do
    old = Map.get(p, :auto_cfg) || %{}
    {loot, keep} = loot(c["loot"] || old["loot"], c["keep"] || old["keep"])

    cfg =
      Map.merge(old, %{
        "target" => if(is_binary(c["target"]), do: c["target"], else: old["target"] || "all"),
        "hp" => pct(c["hp"] || old["hp"], @r.hp_pct),
        "mp" => pct(c["mp"] || old["mp"], @r.mp_pct),
        "loot" => loot,
        "keep" => keep,
        # danh sách giữ lại đã có ô nhẫn / dây chuyền / nguyên liệu (`migrate/1`)
        "keep_v" => 2,
        "range" =>
          if(c["range"] in @r.range_options,
            do: c["range"],
            else: old["range"] || @r.range_default
          ),
        "skills" => if(c["skills"] in @r.skills, do: c["skills"], else: old["skills"] || "all")
      })

    p = Map.put(p, :auto_cfg, cfg)

    p =
      case p do
        %{auto: %{} = a} ->
          %{
            p
            | auto:
                Map.merge(a, %{
                  hp: cfg["hp"],
                  mp: cfg["mp"],
                  loot: loot,
                  keep: keep,
                  range: cfg["range"],
                  skills: cfg["skills"]
                })
          }

        _ ->
          p
      end

    {%{ok: true, msg: "Đã lưu cài đặt tự đánh."}, p}
  end

  @doc """
  Lệnh `"auto"`: `on` false tắt; true bật với `target`, `hp`, `mp`, `loot` (thiếu hoặc sai thì lấy mặc định,
  % kẹp trong giới hạn). Trả `{kết_quả, nhân_vật}` như `Commands.run/2`.
  """
  def configure(p, %{"on" => false}), do: {%{ok: true, msg: "Đã tắt tự đánh."}, stop(p)}

  def configure(p, c) do
    id = p.pos.map
    kinds = Enum.map(kinds(id), & &1.id)
    target = c["target"]

    cond do
      not map_ok?(id) ->
        {%{ok: false, msg: "Bản đồ này không tự đánh được."}, p}

      target not in ["all", "level"] and target not in kinds ->
        {%{ok: false, msg: "Chọn quái có trên bản đồ này."}, p}

      true ->
        {loot, keep} = loot(c["loot"], c["keep"])

        auto = %{
          map: id,
          target: target,
          hp: pct(c["hp"], @r.hp_pct),
          mp: pct(c["mp"], @r.mp_pct),
          loot: loot,
          keep: keep,
          range: if(c["range"] in @r.range_options, do: c["range"], else: @r.range_default),
          origin: [p.pos.x, p.pos.y],
          skills: if(c["skills"] in @r.skills, do: c["skills"], else: "all"),
          kills: p.kills
        }

        cfg =
          auto
          |> Map.take([:target, :hp, :mp, :loot, :keep, :range, :skills])
          |> Map.new(fn {k, v} -> {to_string(k), v} end)
          # giữ cài đặt tự hủy đồ rơi (`loot_filter/2`) đã lưu cùng chỗ
          |> Map.merge(Map.take(Map.get(p, :auto_cfg) || %{}, ["filter", "quick", "combo"]))
          |> Map.put("keep_v", 2)

        {%{ok: true, msg: "Bắt đầu tự đánh."},
         p |> Map.put(:auto, auto) |> Map.put(:auto_cfg, cfg)}
    end
  end

  # "good" (bản cũ) = lọc theo mặc định
  defp loot("good", _keep), do: {"pick", @r.keep_default}

  defp loot("pick", keep) when is_list(keep),
    do: {"pick", Enum.filter(@r.keep, &(&1 in keep))}

  defp loot("pick", _keep), do: {"pick", @r.keep_default}
  defp loot(_, _keep), do: {"all", @r.keep_default}

  defp pct(v, r) when is_integer(v), do: v |> max(r.min) |> min(r.max)
  defp pct(_v, r), do: r.default

  @doc "Tắt tự đánh."
  def stop(p), do: Map.delete(p, :auto)

  def on?(p), do: match?(%{auto: %{}}, p)

  @doc "Lệnh tự đánh tiếp theo (xem moduledoc)."
  def decide(%{auto: a} = p, snap) do
    d = Engine.derived(p)
    hp = a.hp / 100

    case p.battle do
      %{over: true} = b ->
        after_battle(p, b, a)

      %{live: true} ->
        {:stop, "Bạn bị đồ sát — tự đánh đã tắt."}

      %{} ->
        if p.hp < d.maxHp * hp and Engine.best_potion(p, d.maxHp - p.hp) == nil,
          do: {:stop, "Hết bình máu — tự đánh đã tắt."},
          else: {:cmd, fight(p, hp, a)}

      nil ->
        roam(p, snap, a, d, hp)
    end
  end

  # bật cả ⚡ Đánh nhanh: đánh theo combo (DECISIONS "Đánh nhanh theo combo"), không thì theo ô "Kỹ năng"
  defp fight(p, hp, a) do
    if HacLong.Game.QuickFight.on?(p),
      do: HacLong.Game.QuickFight.decide(p),
      else: Brain.fight(p, hp, a.mp / 100, Map.get(a, :skills, "all"))
  end

  defp after_battle(p, b, a) do
    cond do
      b.result != "win" ->
        {:stop,
         if(b.result == "lose",
           do: "Bạn đã gục — tự đánh đã tắt.",
           else: "Đã rời trận — tự đánh đã tắt."
         )}

      id = a.loot == "pick" && junk(p, b, a.keep) ->
        {:cmd, %{"act" => "discard", "id" => id}}

      true ->
        {:cmd, %{"act" => "leave"}}
    end
  end

  # món đồ thường vừa nhặt (còn trong túi, chưa khóa) đầu tiên
  defp junk(p, b, keep) do
    reward = b[:reward] || %{}

    Enum.find(reward[:gear_ids] || [], fn uid ->
      g = Gear.find(p, uid)
      g != nil and !g[:locked] and !g[:stored] and not good?(p, Gear.resolve(g), keep)
    end)
  end

  @doc """
  Lệnh `"loot_filter"` (Menu → Cài đặt): tự hủy đồ rơi không thuộc loại nào trong `keep` (như lọc đồ của tự đánh, áp
  cả khi đánh tay; `Engine` bỏ món ngay lúc rơi). Lưu ở `p.auto_cfg["filter"]` = `%{"on", "keep"}` (theo nhân vật).
  """
  def loot_filter(p, c) do
    on = c["on"] == true

    keep =
      if is_list(c["keep"]), do: Enum.filter(@r.keep, &(&1 in c["keep"])), else: @r.keep_default

    cfg =
      (Map.get(p, :auto_cfg) || %{})
      |> migrate()
      |> Map.put("filter", %{"on" => on, "keep" => keep})

    {%{
       ok: true,
       msg: if(on, do: "Đã bật tự hủy đồ rơi không giữ lại.", else: "Đã tắt tự hủy đồ rơi.")
     }, Map.put(p, :auto_cfg, cfg)}
  end

  @doc "Loại đồ giữ lại khi bật tự hủy đồ rơi, hoặc nil nếu tắt."
  def filter_keep(p) do
    case (Map.get(p, :auto_cfg) || %{})["filter"] do
      %{"on" => true, "keep" => keep} when is_list(keep) -> keep
      _ -> nil
    end
  end

  @doc "Món đáng giữ khi lọc `\"pick\"` theo các loại `keep` (xem moduledoc)."
  def good?(p, it, keep \\ @r.keep_default) do
    it.slot not in Engine.gear_slots() or Enum.any?(keep, &keep?(&1, p, it))
  end

  @doc """
  Vật phẩm `id` vừa rơi (không phải trang bị) bị hủy luôn không: là nguyên liệu (`slot: "material"`, trừ ngọc) và người
  chơi bỏ chọn "Nguyên liệu" ở Tự hủy đồ rơi (đang bật) hoặc ở Tự đánh đang chạy kiểu lọc đồ.
  """
  def trash_item?(p, id) do
    it = Data.item(id)

    it != nil and it.slot == "material" and not String.starts_with?(id, "jewel_") and
      Enum.any?([filter_keep(p), auto_keep(p)], &(is_list(&1) and "mat" not in &1))
  end

  defp auto_keep(%{auto: %{loot: "pick", keep: keep}}), do: keep
  defp auto_keep(_), do: nil

  @doc """
  Cài đặt lưu trước khi có ô nhẫn / dây chuyền / nguyên liệu (ba loại này luôn giữ): thêm `RULES.auto.keep_new` vào danh
  sách giữ lại (tự đánh, tự hủy đồ rơi) để không hủy bất ngờ; đánh dấu `"keep_v" => 2`. Gọi lúc nạp nhân vật.
  """
  def migrate(%{"keep_v" => 2} = cfg), do: cfg

  def migrate(cfg) when is_map(cfg) do
    add = fn keep -> if is_list(keep), do: Enum.uniq(keep ++ @r.keep_new), else: keep end

    cfg
    |> Map.update("keep", nil, add)
    |> then(fn c ->
      case c["filter"] do
        %{} = f -> Map.put(c, "filter", Map.update(f, "keep", nil, add))
        _ -> c
      end
    end)
    |> Map.put("keep_v", 2)
  end

  def migrate(cfg), do: cfg

  defp keep?("exc", _p, it), do: it.exc != []
  defp keep?("anc", _p, it), do: it.anc == true
  defp keep?("luck", _p, it), do: it.luck == true or it.skill == true
  defp keep?("opt", _p, it), do: it.opt >= @r.keep_opt_min
  defp keep?("better", p, it), do: better?(p, it)
  defp keep?("cls", p, it), do: Engine.can_wear?(p, it)
  defp keep?("ring", _p, it), do: it.slot == "ring"
  defp keep?("pendant", _p, it), do: it.slot == "pendant"
  defp keep?(_, _p, _it), do: false

  # đồ đang mặc tính cả cấp ép (+N), như so sánh trên bảng chi tiết của client (`view.bonus`); món mới rơi luôn +0
  defp better?(p, it) do
    cur = p.equip[Engine.equip_slot(p, it)]

    Engine.can_wear?(p, it) and
      Brain.power(it) >
        Brain.power(Gear.item(p, cur)) + if(cur, do: Engine.upgrade_bonus(p, cur), else: 0)
  end

  defp roam(p, snap, a, d, hp) do
    cond do
      p.pos.map != a.map ->
        {:stop, "Đã rời bản đồ — tự đánh đã tắt."}

      snap != nil and Enum.any?(snap.players, &(&1.red and &1.name != p.name)) ->
        {:stop, "Có người tên đỏ gần đây — tự đánh đã tắt."}

      Engine.best_potion(p, d.maxHp) == nil ->
        {:stop, "Hết bình máu — tự đánh đã tắt."}

      p.hp < d.maxHp * hp ->
        {:cmd, %{"act" => "use", "id" => Engine.best_potion(p, d.maxHp - p.hp)}}

      true ->
        hunt(p, snap, a)
    end
  end

  # cả bản đồ: như bot (không có quái thì đi lang thang)
  defp hunt(p, snap, %{range: r} = a) when r > 0 do
    [ox, oy] = a.origin
    near = keep(p, a)
    keep = fn m, map -> abs(m.x - ox) + abs(m.y - oy) <= r and near.(m, map) end

    cond do
      cmd = Brain.hunt(p, snap, keep, false) -> {:cmd, cmd}
      [p.pos.x, p.pos.y] == a.origin -> :wait
      cmd = Brain.walk(p, Maps.get(p.pos.map), [{ox, oy}], snap) -> {:cmd, cmd}
      true -> :wait
    end
  end

  defp hunt(p, snap, a) do
    case Brain.hunt(p, snap, keep(p, a)) do
      nil -> :wait
      cmd -> {:cmd, cmd}
    end
  end

  defp keep(_p, %{target: "all"}), do: fn _m, _map -> true end

  defp keep(p, %{target: "level"}) do
    map = Maps.get(p.pos.map)
    # vùng tự do: cấp quái theo cấp người đánh
    fit =
      for k <- kinds(map.id),
          HacLong.Game.CsScale.free_level(k.level, map, p.level) <= p.level + 1,
          do: k.id

    fit = if fit == [], do: Enum.map(kinds(map.id), & &1.id), else: fit
    fn m, _map -> m.kind in fit end
  end

  defp keep(_p, %{target: kind}), do: fn m, _map -> m.kind == kind end
end
