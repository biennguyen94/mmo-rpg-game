defmodule HacLong.Game.Data do
  @moduledoc """
  Dữ liệu game, đọc lúc biên dịch từ mọi file `priv/game_data/*.json` (sửa file để thêm
  quái, vùng đất, vật phẩm, đổi số luật chơi; biên dịch lại là có hiệu lực). Mỗi file là một
  object gồm một vài khóa lớn bên dưới; các file được ghép lại, hai file trùng khóa là lỗi biên
  dịch. Tham chiếu sai (id món đồ, quái, lớp...) cũng là lỗi biên dịch (`HacLong.Game.DataCheck`).
  Client nhận cùng dữ liệu này qua `window.GAME_DATA` (xem `HacLongWeb.PageController`).

  | File | Khóa |
  |---|---|
  | `classes.json` | `CLASSES` |
  | `zones.json` | `ZONES`, `BOSS_DROPS` |
  | `items.json` | `ITEMS` |
  | `shop.json` | `SHOP` |
  | `recipes.json` | `RECIPES` |
  | `quests.json` | `QUESTS` |
  | `pets.json` | `PETS` |
  | `events.json` | `EVENTS` |
  | `upgrade.json` | `UPGRADE`, `JEWELS` |
  | `chaos.json` | `CHAOS` |
  | `rules.json` | `RULES` (số luật chơi: chiến đấu, EXP, rơi đồ, giá, rương, rèn, tháp, thú, bang, chợ, từ cấm...) |

  - `CLASSES`: lớp nhân vật với chỉ số gốc (`base`), điểm mỗi cấp (`points`), công thức chỉ số
    (`derived`) và các kỹ năng (`skills`, mở ở cấp `level`; `effect` là kiểu tác dụng, số của nó ở
    `RULES.skill_effects`).
  - `ZONES`: vùng đất theo thứ tự mở khóa; mỗi vùng có quái thường và một trùm.
    Quái chỉ khai báo `level`, `mult` (hệ số sức mạnh, mặc định 1) và `special`
    (đòn đặc biệt của trùm, dùng mỗi `every` lượt với sát thương ×`mult`, có thể kèm hiệu ứng
    `effect`), `on_hit` (hiệu ứng gây ra với xác suất `chance` mỗi đòn trúng);
    chỉ số còn lại tính trong `HacLong.Game.Engine.make_monster/2`.
  - `ITEMS`: `slot` là weapon | armor | shield | potion; `drop: true` là đồ chỉ rơi từ trùm.
  - `BOSS_DROPS`: đồ trùm rơi ra lần đầu bị hạ. `SHOP`: những món cửa hàng bán.
  - `ITEMS` có `slot: "material"`: nguyên liệu (thu thập trên bản đồ), `sprite` là hình của nó.
  - `RECIPES`: công thức pha chế ở NPC `npc`: `needs` (nguyên liệu → số lượng) ra một `out`.
  - `LPC` (`lpc.json`, sinh bằng `scripts/lpc/build.py`): hình nhân vật theo lớp / bộ / mã vũ khí, khiên
    (`Engine.look`); trường `doll` cũ của món không còn dùng.
  - `PETS`: thú cưng bán ở Người Nuôi Thú; `bonus` là phần trăm cộng thêm (`atk`, `def`, `crit`, `reduce`,
    `gold` từ quái, `xp`); `flat` là máu / MP cộng số mỗi cấp thú (`hp`, `mp`).
  - `ITEMS` có `slot: "wing"`: cánh (ô trang bị thứ tư) của lớp `cls`, cấp `tier`; `dmg` / `absorb`
    là phần sát thương gây thêm / giảm khi nhận.
  - `UPGRADE`: các bước ép kiểu MU, mỗi cấp một bước (`steps`: `level`, `items` (ngọc tốn mỗi lần),
    `rate`, `fail` = nil | `down` (tụt một cấp) | `reset` (về +0) | `destroy` (vỡ đồ), `at` = `smith`
    (Thợ Rèn) | `chaos` (Máy Hỗn Nguyên), `eff` cấp tính chỉ số đồ); cánh: từ `double_from` mỗi cấp tính gấp đôi; ép thành công từ
    `announce_from` thì báo cả server (DECISIONS B-13).
  - `JEWELS`: tỉ lệ rơi ngọc (`weights` theo loại; quái cấp ≥ `monster_level`, trùm, tháp, rương).
  - `CHAOS`: công thức Máy Hỗn Nguyên (`HacLong.Game.Chaos`).
  - `QUESTS`: nhiệm vụ nhận ở Trưởng Làng. `type`: `kill` (hạ `count` con `target`),
    `collect` (nộp `count` nguyên liệu `target`), `boss` (hạ trùm `target`). Nhận được khi
    vùng `zone` đã mở và đã xong các nhiệm vụ trong `requires`.

  Khóa của các trường được chuyển thành atom; id (lớp, vật phẩm, trùm) giữ nguyên là chuỗi
  vì chúng đến từ client và được lưu trong database.
  """

  @dir Path.expand("../../../priv/game_data", __DIR__)
  @files @dir |> Path.join("*.json") |> Path.wildcard() |> Enum.sort()
  for f <- @files, do: @external_resource(f)

  @doc false
  # thêm / bớt file trong thư mục cũng biên dịch lại (`@external_resource` chỉ theo dõi file đã có)
  def __mix_recompile__?,
    do: @dir |> Path.join("*.json") |> Path.wildcard() |> Enum.sort() != @files

  atomize = fn atomize, v ->
    cond do
      is_map(v) -> Map.new(v, fn {k, x} -> {String.to_atom(k), atomize.(atomize, x)} end)
      is_list(v) -> Enum.map(v, &atomize.(atomize, &1))
      true -> v
    end
  end

  # mỗi file là một object các khóa lớn (`CLASSES`, `ZONES`...); hai file cùng khóa là lỗi
  raw =
    Enum.reduce(@files, %{}, fn f, acc ->
      part = f |> File.read!() |> Jason.decode!()

      case Enum.filter(Map.keys(part), &Map.has_key?(acc, &1)) do
        [] ->
          Map.merge(acc, part)

        dup ->
          raise CompileError,
            description: "#{Path.basename(f)}: khóa #{inspect(dup)} đã có ở file khác"
      end
    end)

  by_id = fn m -> Map.new(m, fn {id, x} -> {id, atomize.(atomize, x)} end) end

  @classes by_id.(raw["CLASSES"])
  @zones atomize.(atomize, raw["ZONES"])
  # Phase 15a: quái của bản đồ phụ (không thuộc vùng nào), `side.json`
  # Phase 6 (B-30): quái 10 vùng đất chuyển sinh (`realms.json`, scripts/gen_realms.py) đánh như quái bản đồ phụ
  # trùm bản đồ phụ cấp 40–50 (`SIDE_BOSSES`, DECISIONS "Trùm bản đồ phụ cấp 40–50") đi cùng quái bản đồ phụ
  @side_monsters atomize.(
                   atomize,
                   (raw["SIDE_MONSTERS"] || []) ++
                     (raw["SIDE_BOSSES"] || []) ++
                     (raw["REALM_MONSTERS"] || []) ++ (raw["POLE_INVADERS"] || [])
                 )
  @side_by_id Map.new(@side_monsters, &{&1.id, &1})
  # mã bản đồ đã gộp → mã bản đồ mới (DECISIONS "Gộp bản đồ phụ: 2 bản mỗi nhóm"; scripts/gen_side_maps.py)
  @map_moved (raw["SIDE_MAP_MOVED"] || %{})
             |> Map.merge(raw["REALM_MAP_MOVED"] || %{})
             |> Map.merge(raw["BOSS_ROOM_MOVED"] || %{})
  # Phase 15b (`docs/archive/ITEMS_PHASE15B.md`): đồ dựng từ Item.txt (`items_mu.json`, khóa `ITEMS_MU`,
  # `mix hac_long.items.build`) gộp vào ITEMS. Khi có đồ mới, đồ cũ trong `ITEM_PICK.legacy` mang
  # `legacy: %{kind, tier}`: thôi bán / rơi, nhân vật nạp lên thì đổi sang đồ mới cùng ô, cùng bậc.
  @pick raw["ITEM_PICK"] || %{}
  # hình nhân vật theo đồ (`lpc.json`, scripts/lpc/build.py; khóa chuỗi: tên bộ là tiếng Việt)
  @lpc raw["LPC"] || %{}
  @mu_items by_id.(raw["ITEMS_MU"] || %{})
  @legacy if @mu_items == %{},
            do: %{},
            else:
              for(
                {kind, ids} <- @pick["legacy"] || %{},
                {id, tier} <- Enum.with_index(ids, 1),
                into: %{},
                do: {id, %{kind: kind, tier: tier}}
              )
  # `ITEM_PICK.removed` (B-43): đồ Item.txt đã bỏ khỏi game (sách phép Summoner) → món thay; nạp nhân vật thì đổi
  # (`Engine.migrate_items/1`), tra món đã bỏ (thư, chợ cũ) thì trả món thay
  @removed @pick["removed"] || %{}
  # `ITEM_PICK.refs`: đồ riêng của Hắc Long (cánh, đồ trùm) mượn hình gốc theo `ref` "nhóm/số"
  @refs @pick["refs"] || %{}
  @items by_id.(raw["ITEMS"])
         |> Map.new(fn {id, it} ->
           it = if(l = @legacy[id], do: Map.put(it, :legacy, l), else: it)
           {id, if(r = @refs[id], do: Map.put(it, :ref, r), else: it)}
         end)
         |> Map.merge(@mu_items)
  @mu_slots ~w(weapon shield helm armor pants gloves boots ring pendant)
  # nhẫn / dây chuyền chỉ rơi (không bán, không phải đồ khởi đầu)
  @jewelry ~w(ring pendant)
  @mu_sorted @mu_items
             |> Enum.sort_by(fn {id, it} ->
               {Enum.find_index(@mu_slots, &(&1 == it.slot)), it.tier, id}
             end)
  # đồ cũ → đồ mới theo lớp: `{id_cũ, lớp} => id_mới`
  # món phụ (`alt`, Phase 19) chỉ rơi: không làm đồ thay, đồ khởi đầu, hàng bán
  @replace for {old, %{kind: kind, tier: tier}} <- @legacy,
               {id, it} <- @mu_sorted,
               it.slot == kind and it.tier == tier and !it[:alt],
               cls <- it.classes,
               into: %{},
               do: {{old, cls}, id}
  # đồ khởi đầu theo lớp: bậc 1 mọi ô trừ khiên (`%{ô => id}`)
  @starters @mu_sorted
            |> Enum.filter(fn {_, it} ->
              it.tier == 1 and it.slot not in ["shield" | @jewelry] and !it[:alt]
            end)
            |> Enum.flat_map(fn {id, it} -> for c <- it.classes, do: {c, it.slot, id} end)
            |> Enum.group_by(&elem(&1, 0), &{String.to_atom(elem(&1, 1)), elem(&1, 2)})
            |> Map.new(fn {c, l} -> {c, Map.new(l)} end)
  @boss_drops raw["BOSS_DROPS"]
  @pets atomize.(atomize, raw["PETS"])
  @events atomize.(atomize, raw["EVENTS"])
  # cửa hàng: bỏ đồ cũ đã thay, thêm đồ mới có giá (theo ô, bậc)
  @shop (raw["SHOP"] -- Map.keys(@legacy)) ++
          for({id, it} <- @mu_sorted, it.price > 0, it.slot not in @jewelry, !it[:alt], do: id)
  @recipes atomize.(atomize, raw["RECIPES"])
           |> Enum.map(
             &Map.update!(&1, :needs, fn n ->
               Map.new(n, fn {k, v} -> {Atom.to_string(k), v} end)
             end)
           )
  @quests atomize.(atomize, raw["QUESTS"])
          |> Enum.map(fn q ->
            Map.update!(q, :reward, fn r ->
              Map.update!(r, :items, fn i ->
                Map.new(i, fn {k, v} -> {Atom.to_string(k), v} end)
              end)
            end)
          end)

  strs = fn m -> Map.new(m, fn {k, v} -> {Atom.to_string(k), v} end) end

  @upgrade atomize.(atomize, raw["UPGRADE"])
           |> Map.update!(:steps, fn ss -> Enum.map(ss, &Map.update!(&1, :items, strs)) end)
  @upgrade_steps Map.new(@upgrade.steps, &{&1.level, &1})
  @jewels atomize.(atomize, raw["JEWELS"])
          |> Map.update!(:weights, strs)
          |> Map.update!(:chest_chance, strs)
  @chaos atomize.(atomize, raw["CHAOS"]) |> Enum.map(&Map.update!(&1, :items, strs))

  # RULES: số luật chơi (chiến đấu, kinh tế, rơi đồ...). Khóa thành atom; danh sách id món đồ
  # (`start_items`, `smith_costs`) giữ khóa chuỗi như `inv`.
  @rules atomize.(atomize, raw["RULES"])
         |> update_in([:character, :start_items], strs)
         |> update_in([:tutorial, :reward, :items], strs)
         |> update_in(
           [:crafting, :smith_costs],
           &Map.new(&1, fn {k, v} -> {Atom.to_string(k), strs.(v)} end)
         )
  @raw_rules raw["RULES"]

  @check %{
    classes: @classes,
    zones: @zones,
    side_monsters: @side_monsters,
    items: @items,
    boss_drops: @boss_drops,
    shop: @shop,
    recipes: @recipes,
    quests: @quests,
    pets: @pets,
    events: @events,
    upgrade: @upgrade,
    jewels: @jewels,
    chaos: @chaos,
    rules: @rules
  }
  HacLong.Game.DataCheck.run!(@check)

  @doc false
  # cho `HacLong.World.Maps` kiểm bản đồ lúc biên dịch
  def check_input, do: @check

  @doc """
  Số luật chơi (`RULES` trong `priv/game_data/rules.json`). Các module đọc lúc biên dịch
  (`@x Data.rules().nhóm.khóa`), nên sửa số xong phải biên dịch lại như mọi dữ liệu khác.
  """
  def rules, do: @rules
  @doc "`RULES` nguyên dạng JSON (khóa chuỗi), gửi cho client."
  def raw_rules, do: @raw_rules

  @doc "Bình máu hợp cấp `level` (`RULES.loot.potions`: mốc cấp cao nhất không quá `level`)."
  def potion_for(level),
    do:
      (Enum.find(@rules.loot.potions, &(level >= &1.level)) || List.last(@rules.loot.potions)).id

  def upgrade, do: @upgrade
  @doc "Bước ép lên cấp `level` (nil nếu vượt cấp tối đa)."
  def upgrade_step(level), do: Map.get(@upgrade_steps, level)
  def jewels, do: @jewels
  def chaos, do: @chaos
  def chaos(id), do: Enum.find(@chaos, &(&1.id == id))

  @doc "Bảng gán đồ → hình nhân vật LPC (`LPC`, khóa chuỗi; DECISIONS \"Hình nhân vật LPC\")."
  def lpc, do: @lpc

  def classes, do: @classes
  def class(id), do: Map.get(@classes, id)
  def zones, do: @zones
  @doc "Quái bản đồ phụ (Phase 15a)."
  def side_monsters, do: @side_monsters

  # Lô tô (`loto.json`, DECISIONS "Lô tô"): câu hô mỗi số `"1"`…`"90"` (khóa `_doc`, `sourceType`… bỏ qua)
  @loto_calls (raw["LOTO_CALLS"] || %{})
              |> Enum.flat_map(fn {k, v} ->
                case Integer.parse(k) do
                  {n, ""} -> [{n, v}]
                  _ -> []
                end
              end)
              |> Map.new()

  # Tứ Cực (`poles.json`, DECISIONS "Tứ Cực: canh cực"): bốn cực "dong" / "nam" / "tay" / "bac" (khóa chuỗi), giá trị khóa atom
  @poles (raw["POLES"] || %{})
         |> Map.drop(~w(_doc sourceType version verified))
         |> Map.new(fn {k, v} -> {k, atomize.(atomize, v)} end)

  @doc "Bốn cực (`%{\"dong\" => %{name, map, element, beast, title, seal, color}, …}`)."
  def poles, do: @poles
  def pole(d), do: Map.get(@poles, d)

  @doc "Câu hô lô tô của số `n` (1..90), nil nếu không có."
  def loto_call(n), do: Map.get(@loto_calls, n)
  def side_monster(id), do: Map.get(@side_by_id, id)

  @doc "Bản đồ đã gộp: mã cũ → mã mới (nil nếu `id` không phải mã cũ đã bỏ)."
  def map_moved(id), do: Map.get(@map_moved, id)
  def zone(i) when is_integer(i) and i >= 0, do: Enum.at(@zones, i)
  def zone(_), do: nil
  def zone_count, do: length(@zones)

  @monsters Enum.flat_map(@zones, fn z -> [z.boss | z.monsters] end) |> Map.new(&{&1.id, &1})
  @doc "Quái (hoặc trùm vùng) theo id."
  def monster(id), do: Map.get(@monsters, id)
  def items, do: @items
  def item(id), do: Map.get(@items, id) || ((r = @removed[id]) && Map.get(@items, r))

  @doc "Đồ mới thay đồ cũ `id` cho lớp `cls` (Phase 15b); nil nếu `id` không phải đồ cũ đã thay."
  def replacement(id, cls), do: Map.get(@replace, {id, cls}) || @removed[id]

  # số món của mỗi bộ giáp cho từng lớp (Phase 15c, thưởng đủ bộ): `{bộ, lớp} => n`
  @set_sizes for({_, it} <- @mu_sorted, it[:set], c <- it.classes, do: {it.set, c})
             |> Enum.frequencies()

  @doc "Số món của bộ giáp `set` mà lớp `cls` mặc được (Đấu Sĩ không mũ: 4); 0 nếu không có."
  def set_size(set, cls), do: Map.get(@set_sizes, {set, cls}, 0)

  @doc "Đồ cũ đã được thay bằng đồ Item.txt (thôi bán / rơi)."
  def legacy?(id), do: Map.has_key?(@legacy, id) or Map.has_key?(@removed, id)

  @doc """
  Đồ khởi đầu của lớp `cls`: `%{weapon: id, armor: id, …}` (bậc 1 trong `items_mu.json`).
  Chưa có đồ mới thì Gậy Gỗ + Áo Da Mỏng như cũ.
  """
  def starters(cls), do: Map.get(@starters, cls, %{weapon: "club", armor: "vest"})
  def boss_drop(boss_id), do: Map.get(@boss_drops, boss_id)
  def shop, do: @shop

  @doc """
  Hàng của một NPC bán đồ (`stock` trong bản đồ): có đồ cũ đã thay (Phase 15b) thì bỏ đồ cũ, thêm
  mọi đồ Item.txt có giá (theo ô, bậc); không thì giữ nguyên.
  """
  def stock(list) do
    if Enum.any?(list, &legacy?/1),
      do:
        (list -- Map.keys(@legacy)) ++
          for(
            {id, it} <- @mu_sorted,
            it.price > 0,
            it.slot not in @jewelry,
            !it[:alt],
            # B-24: chỉ đồ cơ bản (kiểu MU), đồ cao hơn chỉ có từ quái rơi / sự kiện / chợ
            (it[:level] || 1) <= @rules.shop.smith_max_level,
            do: id
          ),
      else: list
  end

  def recipes, do: @recipes
  def recipe(id), do: Enum.find(@recipes, &(&1.id == id))
  def pets, do: @pets
  def pet(id), do: Enum.find(@pets, &(&1.id == id))
  def events, do: @events
  def event(id), do: Enum.find(@events, &(&1.id == id))
  def quests, do: @quests
  def quest(id), do: Enum.find(@quests, &(&1.id == id))
end
