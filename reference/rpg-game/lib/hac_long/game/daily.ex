defmodule HacLong.Game.Daily do
  @moduledoc """
  Việc hằng ngày ở Bảng Tin trong Làng. Hàm thuần, như `Engine`.

  Mỗi ngày (theo giờ Việt Nam) mỗi nhân vật có 4 việc, chọn ngẫu nhiên nhưng cố định trong
  ngày (theo tên nhân vật và ngày), lấy từ hai vùng cao nhất đã mở:

  - `kill`: hạ N con một loại quái;
  - `zone`: hạ N quái bất kỳ ở một vùng;
  - `gather`: hái/đào N một loại nguyên liệu;
  - `fish`: câu được N con cá (ủng cũ không tính).

  Việc tự nhận, không cần đến Bảng Tin; làm xong thì đến Bảng Tin nhận thưởng.
  Trạng thái trong nhân vật: `daily: %{date: "2026-10-01", tasks: [...]}`.
  """

  alias HacLong.Game.{Data, Engine}

  # giờ Việt Nam: việc mới lúc 0 giờ
  @utc_offset 7 * 3600
  # số ở `RULES.daily` (`priv/game_data/rules.json`): khoảng số lượng `[ít, nhiều]`, hệ số thưởng
  @rules Data.rules().daily

  def today(now \\ DateTime.utc_now()),
    do: now |> DateTime.add(@utc_offset, :second) |> DateTime.to_date() |> Date.to_iso8601()

  @doc "Giây còn lại tới lúc có việc mới."
  def seconds_left(now \\ DateTime.utc_now()) do
    local = DateTime.add(now, @utc_offset, :second)
    86_400 - (local.hour * 3600 + local.minute * 60 + local.second)
  end

  @doc "Đổi sang việc của ngày `date` nếu đang giữ việc của ngày khác."
  def ensure(nil, _date), do: nil
  def ensure(%{daily: %{date: date}} = p, date), do: p

  def ensure(p, date),
    do: Map.put(p, :daily, %{date: date, tasks: generate(p, date), bosses: [], rebirths: 0})

  @doc """
  4 việc của ngày `date` (DECISIONS "Bảng Tin theo cấp người chơi"): lấy ở bản đồ đúng tầm cấp người chơi (`hunt_maps/1`:
  bản đồ vùng, bản đồ phụ; quá cấp quái cao nhất thì vùng tự do, quái theo cấp người đánh), thưởng theo cấp người chơi.
  """
  def generate(p, date) do
    <<a::32, b::32, c::32, _::binary>> = :crypto.hash(:sha256, "#{p.name}|#{date}")
    rng = :rand.seed_s(:exsss, {a, b, c})

    hunts = hunt_maps(p)
    {mk, rng} = pick(hunts, rng)
    {monster, rng} = pick(mk.mons, rng)
    {nk, rng} = range(@rules.kill, rng)
    {mz, rng} = pick(hunts -- [mk], rng, mk)
    {nz, rng} = range(@rules.zone, rng)
    {mg, rng} = pick(Enum.filter(hunts, &(&1.gather != [])), rng, gather_map(p))
    {item, rng} = pick(if(mg, do: mg.gather, else: ~w(herb ore)), rng)
    {ng, rng} = range(@rules.gather, rng)
    {nf, _rng} = range(@rules.fish, rng)
    verb = if String.starts_with?(item, "ore"), do: "Đào", else: "Hái"

    [
      task(p, "kill", monster.id, mk, nk, "Hạ #{nk} #{monster.name}"),
      task(p, "map", mz.id, mz, nz, "Hạ #{nz} quái ở #{mz.name}"),
      task(p, "gather", item, mg, ng, "#{verb} #{ng} #{Data.item(item).name}"),
      task(p, "fish", nil, nil, nf, "Câu #{nf} con cá")
    ]
  end

  @doc """
  Bản đồ săn quái đúng tầm cấp người chơi `p` (tới được bằng bảng chọn bản đồ), gần cấp nhất trước, tối đa
  `RULES.daily.maps` bản: cấp quái cao nhất của bản đồ trong `[cấp − below, cấp + above]`; không có bản nào (cấp vượt mọi
  bản đồ) thì vùng tự do. Mỗi bản: `%{id, name, lv, mons: [%{id, name}], gather: [item]}`.
  """
  def hunt_maps(p) do
    lv = p.level
    [below, above] = @rules.level_window
    all = for id <- HacLong.World.Maps.shared_ids(), m = hunt_map(p, id), do: m

    near =
      all
      |> Enum.filter(&(&1.free == false and &1.lv <= lv + above and &1.lv >= lv - below))
      |> Enum.sort_by(&{abs(&1.lv - lv), &1.id})

    # vùng tự do: cả 10 bản (quái theo cấp người đánh), việc bốc ngẫu nhiên trong đó
    free? = near == []
    near = if free?, do: Enum.filter(all, & &1.free) |> Enum.sort_by(& &1.id), else: near

    near =
      if near == [],
        do:
          Enum.filter(all, &(&1.free == false and &1.lv <= lv + above))
          |> Enum.sort_by(&{-&1.lv, &1.id}),
        else: near

    if free?, do: near, else: Enum.take(near, @rules.maps)
  end

  defp hunt_map(p, id) do
    m = HacLong.World.Maps.get(id)
    kinds = (m.spawns || []) |> Enum.map(& &1.monster) |> Enum.uniq()

    mons =
      for k <- kinds,
          x = Data.side_monster(k) || Data.monster(k),
          do: %{id: k, name: x.name, level: x.level}

    cond do
      mons == [] or m.event != nil or m.secret != nil or m.private ->
        nil

      not HacLong.World.can_travel?(p, m) ->
        nil

      true ->
        %{
          id: id,
          name: m.name,
          free: is_integer(m[:endgame]),
          lv:
            if(is_integer(m[:endgame]), do: p.level, else: Enum.max(Enum.map(mons, & &1.level))),
          mons: mons,
          gather: (m.gather || []) |> Enum.map(& &1.item) |> Enum.uniq()
        }
    end
  end

  # chỗ hái / đào khi các bản đồ săn không có điểm thu thập: bản đồ có điểm thu thập gần cấp nhất (cấp quái ≤ cấp người chơi)
  defp gather_map(p) do
    for(
      id <- HacLong.World.Maps.shared_ids(),
      m = hunt_map(p, id),
      m.gather != [],
      m.lv <= p.level + 2,
      do: m
    )
    |> Enum.sort_by(&{-&1.lv, &1.id})
    |> List.first()
  end

  defp pick(list, rng, default \\ nil)
  defp pick([], rng, default), do: {default, rng}

  defp pick(list, rng, _default) do
    {i, rng} = :rand.uniform_s(length(list), rng)
    {Enum.at(list, i - 1), rng}
  end

  defp range([lo, hi], rng) do
    {i, rng} = :rand.uniform_s(hi - lo + 1, rng)
    {lo + i - 1, rng}
  end

  # thưởng theo cấp người chơi (lúc sinh việc): kinh nghiệm = phần của một cấp (`reward.level_pct`), vàng = vàng một con quái
  # cùng cấp × `reward.gold_kills` (việc hạ quái: × số con)
  defp task(p, kind, target, map, count, name) do
    r = @rules.reward
    lv = p.level
    need = Engine.xp_to_next(lv, Map.get(p, :rebirths) || 0)
    k = String.to_atom(kind)
    gold_kills = r.gold_kills[k]

    gold =
      round(
        Engine.base_gold(lv) * if(kind in ~w(kill map), do: gold_kills * count, else: gold_kills)
      )

    %{
      kind: kind,
      target: target,
      zone: nil,
      map: map && map.id,
      count: count,
      progress: 0,
      claimed: false,
      name: name,
      reward: %{gold: gold, xp: round(need * r.level_pct[k])}
    }
  end

  defp update(p, fun) do
    case p do
      %{daily: %{tasks: tasks} = d} -> %{p | daily: %{d | tasks: Enum.map(tasks, fun)}}
      _ -> p
    end
  end

  defp bump(t), do: %{t | progress: min(t.count, t.progress + 1)}

  @doc "Vừa hạ quái `monster_id` ở vùng `zone` (việc cũ kiểu `zone`), trên bản đồ `map_id`."
  def on_kill(p, monster_id, zone, map_id \\ nil) do
    update(p, fn
      %{kind: "kill", target: ^monster_id} = t -> bump(t)
      %{kind: "zone", zone: ^zone} = t when zone != nil -> bump(t)
      %{kind: "map", target: ^map_id} = t when map_id != nil -> bump(t)
      t -> t
    end)
  end

  @doc "Vừa hái/đào được nguyên liệu `item`."
  def on_gather(p, item) do
    update(p, fn
      %{kind: "gather", target: ^item} = t -> bump(t)
      t -> t
    end)
  end

  @doc "Vừa câu được một con cá ở Biển Long Vương (việc của Ông Lão, đếm tới `max`)."
  def on_lake_fish(%{daily: %{} = d} = p, max),
    do: %{p | daily: Map.put(d, :lake_n, min((d[:lake_n] || 0) + 1, max))}

  def on_lake_fish(p, _max), do: p

  @doc "Vừa câu được một con cá."
  def on_fish(p) do
    update(p, fn
      %{kind: "fish"} = t -> bump(t)
      t -> t
    end)
  end

  def ready?(%{daily: %{tasks: tasks}}),
    do: Enum.any?(tasks, &(&1.progress >= &1.count and not &1.claimed))

  def ready?(_), do: false

  @doc "Nhận thưởng việc thứ `i` (tính từ 0)."
  def claim(p, i) do
    tasks = get_in(p, [:daily, :tasks]) || []
    t = is_integer(i) and i >= 0 and Enum.at(tasks, i)

    cond do
      !t ->
        {%{ok: false, msg: "Không có việc này."}, p}

      t.claimed ->
        {%{ok: false, msg: "Đã nhận thưởng rồi."}, p}

      t.progress < t.count ->
        {%{ok: false, msg: "Chưa làm xong."}, p}

      true ->
        p = %{p | gold: p.gold + t.reward.gold}
        p = Map.put(p, :daily_done, (Map.get(p, :daily_done) || 0) + 1)
        p = put_in(p.daily.tasks, List.replace_at(tasks, i, %{t | claimed: true}))
        {_levels, p} = Engine.gain_xp(p, t.reward.xp)
        {extra, p} = bonus(p)

        {%{
           ok: true,
           msg:
             "Xong việc: #{t.name}! +#{t.reward.gold} vàng, +#{t.reward.xp} kinh nghiệm." <> extra
         }, p}
    end
  end

  @doc """
  Phần thưởng làm đủ việc trong ngày (`RULES.daily.bonus`): 1 ngọc (chọn theo tên + ngày), bình thuốc, từ cấp
  `cuc_an_level` hoặc đã chuyển sinh thêm Cực Ấn của một cực (chọn theo tên + ngày). Một lần mỗi ngày (`daily.bonus`).
  """
  def bonus_items(p) do
    b = @rules.bonus
    date = get_in(p, [:daily, :date]) || ""
    <<h::32, h2::32, _::binary>> = :crypto.hash(:sha256, "#{p.name}|#{date}|bonus")
    jewel = Enum.at(b.jewels, rem(h, length(b.jewels)))
    items = [{jewel, 1} | Enum.map(b.items, fn {k, v} -> {to_string(k), v} end)]

    if p.level >= b.cuc_an_level or (Map.get(p, :rebirths) || 0) > 0 do
      dir = Enum.at(~w(dong nam tay bac), rem(h2, 4))
      items ++ [{"cuc_an_" <> dir, b.cuc_an}]
    else
      items
    end
  end

  defp bonus(%{daily: %{tasks: tasks} = d} = p) do
    if d[:bonus] != true and tasks != [] and Enum.all?(tasks, & &1.claimed) do
      items = bonus_items(p)
      p = Enum.reduce(items, p, fn {id, n}, p -> Engine.add_item(p, id, n) end)
      p = put_in(p, [:daily, :bonus], true)
      names = Enum.map_join(items, ", ", fn {id, n} -> "#{n} #{Data.item(id).name}" end)
      {" 🎁 Làm đủ việc hôm nay: +" <> names <> ".", p}
    else
      {"", p}
    end
  end
end
