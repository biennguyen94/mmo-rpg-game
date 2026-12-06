defmodule HacLong.Game.Characters do
  @moduledoc """
  Đọc/ghi nhân vật trong PostgreSQL và chuyển qua lại giữa dòng trong bảng
  và map trạng thái mà `HacLong.Game.Engine` dùng.
  """

  import Ecto.Query
  alias HacLong.Repo
  alias HacLong.Game.{Character, Names}
  alias HacLong.World
  alias HacLong.World.Maps

  @save_version 1

  @doc "Số lần chuyển sinh của nhân vật `user_id` (0 nếu không có)."
  def rebirths(user_id) when is_integer(user_id) do
    import Ecto.Query, only: [from: 2]
    Repo.one(from(c in Character, where: c.user_id == ^user_id, select: c.rebirths)) || 0
  end

  def rebirths(_), do: 0

  def load(user_id) do
    case Repo.get_by(Character, user_id: user_id) do
      nil -> nil
      c -> to_player(c)
    end
  end

  @doc """
  Ghi đè toàn bộ trạng thái nhân vật (tạo mới nếu chưa có).

  Cùng transaction đó ghi nhật ký vàng (`gold_log`, khi vàng đổi) và đồ hiếm (`gear_log`, đồ
  chỉ số ngẫu nhiên vào/ra). `reason`/`ref` cho biết vì sao đổi (vd. `"SELL"`, `"TRADE"`);
  bỏ trống thì lấy lý do `Session` đặt cho lệnh đang chạy (`put_reason/2`), không có thì `"OTHER"`.
  """
  def save!(user_id, player, reason \\ nil, ref \\ nil) do
    # đang mượn sức hình nhân: lưu nhân vật thật (DECISIONS "Tứ Cực: chủ cực mượn sức hình nhân")
    player = HacLong.Game.Effigy.real(player)

    attrs =
      player
      |> Map.merge(%{
        map_id: player.pos.map,
        x: player.pos.x,
        y: player.pos.y,
        name_key: Names.key(player.name)
      })
      |> Map.take(Character.fields())
      # thùng đồ chung (DECISIONS "Nhiều nhân vật") ghi ở `account_storage`; cột `storage` kiểu cũ để trống
      |> then(&if(player[:shared_storage], do: Map.put(&1, :storage, %{}), else: &1))
      # đối thủ đấu trường chạy như người (`battle.mirror`) chỉ giữ trong bộ nhớ
      |> Map.update(:battle, nil, &(&1 && Map.delete(&1, :mirror)))
      # ngày giờ đi qua JSON (vd nhân vật trả lại từ `pre` của trận đã lưu) có thể thành chuỗi: đổi lại, không thì lưu lỗi
      |> Map.update(:victory_at, nil, &datetime/1)

    now = DateTime.utc_now() |> DateTime.truncate(:second)

    Repo.transaction(fn ->
      old = locked_row(user_id)

      Repo.insert!(
        struct(
          Character,
          Map.merge(attrs, %{user_id: user_id, inserted_at: now, updated_at: now})
        ),
        on_conflict: {:replace, Character.fields() ++ [:updated_at]},
        conflict_target: :user_id
      )

      log!(user_id, old, %{gold: player.gold, gear: player[:gear] || []}, reason, ref)
    end)

    :ok
  end

  defp datetime(%DateTime{} = d), do: DateTime.truncate(d, :second)

  defp datetime(s) when is_binary(s) do
    case DateTime.from_iso8601(s) do
      {:ok, d, _} -> DateTime.truncate(d, :second)
      _ -> nil
    end
  end

  defp datetime(_), do: nil

  @doc """
  Lý do (và mã tham chiếu) cho các lần lưu nhân vật tiếp theo trong tiến trình này, tới khi
  đặt lại. `Session` gọi trước mỗi lệnh.
  """
  def put_reason(reason, ref \\ nil) do
    Process.put(:hl_save_reason, {reason, ref})
    :ok
  end

  @doc "Tên đã có người khác dùng chưa (không phân biệt hoa thường)."
  def name_taken?(name) do
    Repo.exists?(from c in Character, where: c.name_key == ^Names.key(name))
  end

  def delete!(user_id) do
    Repo.transaction(fn ->
      old = locked_row(user_id)
      Repo.delete_all(from c in Character, where: c.user_id == ^user_id)
      if old, do: log!(user_id, old, %{gold: 0, gear: []}, "DELETE", nil)
    end)

    :ok
  end

  # ---------- Nhật ký vàng / đồ hiếm ----------

  defp locked_row(user_id) do
    Repo.one(
      from c in Character,
        where: c.user_id == ^user_id,
        select: %{gold: c.gold, gear: c.gear},
        lock: "FOR UPDATE"
    )
  end

  defp log!(user_id, old, new, reason, ref) do
    {reason, ref} = reason_ref(reason, ref)
    old = old || %{gold: 0, gear: []}
    delta = new.gold - old.gold

    if delta != 0 do
      Repo.insert_all("gold_log", [
        %{user_id: user_id, delta: delta, balance: new.gold, reason: reason, ref: ref}
      ])
    end

    before = Map.new(old.gear || [], &{&1["uid"], {&1["base"], &1["rarity"]}})
    now = Map.new(new.gear, &{&1.uid, {&1.base, &1.rarity}})

    rows =
      for {uid, {base, rarity}} <- Map.drop(now, Map.keys(before)) do
        %{user_id: user_id, uid: uid, base: base, rarity: rarity, action: "in"}
      end ++
        for {uid, {base, rarity}} <- Map.drop(before, Map.keys(now)) do
          %{user_id: user_id, uid: uid, base: base, rarity: rarity, action: "out"}
        end

    if rows != [] do
      Repo.insert_all("gear_log", Enum.map(rows, &Map.merge(&1, %{reason: reason, ref: ref})))
    end

    :ok
  end

  defp reason_ref(nil, ref) do
    case Process.get(:hl_save_reason) do
      {reason, ref2} -> reason_ref(reason, ref || ref2)
      nil -> reason_ref("OTHER", ref)
    end
  end

  defp reason_ref(reason, ref) do
    ref = if ref == nil, do: nil, else: ref |> to_string() |> String.slice(0, 64)
    {String.slice(reason, 0, 32), ref}
  end

  # Cột kiểu map được Postgres trả về với khóa chuỗi; đổi lại thành atom như engine dùng.
  # Cấp nâng theo loại đồ thường (dữ liệu trước Đợt 3) được tách thành bản riêng từng món.
  # Máu / MP không vượt mức tối đa (B-15: đồ cũ mất điểm chỉ số cộng thêm nên máu tối đa có thể giảm).
  defp to_player(%Character{} = c) do
    p =
      c
      |> to_map()
      |> HacLong.Game.Engine.migrate_items()
      |> HacLong.Game.Engine.split_upgrades()
      |> HacLong.Game.Engine.instance_gear()
      # vũ khí 2 tay không cầm khiên (B-41)
      |> HacLong.Game.Engine.two_hand_fix()
      # trạng thái tháp kẹt khi đã ở bản đồ khác (dịch chuyển ra từ trong sự kiện trước bản sửa)
      |> HacLong.World.drop_stale_tower()
      # nhân vật có trước thông thạo kỹ năng: kỹ năng đang có lên cấp tối đa
      |> HacLong.Game.Mastery.legacy()
      |> drop_pre_battle()

    d = HacLong.Game.Engine.derived(p)
    %{p | hp: min(p.hp, d.maxHp), mp: min(p.mp, d.maxMp)}
  end

  # Trận "trả lại như trước trận" (Võ Đường, Tứ Cực: `encounter.pre`) đã lưu xuống database rồi nạp lại (phiên tắt lúc mất
  # mạng lâu): `pre` qua JSON bị đổi kiểu (ngày giờ thành chuỗi, mã vật phẩm thành atom) nên không trả lại được nữa, lưu thì
  # lỗi (anh báo kẹt trận). Kết thúc trận luôn khi nạp: máu, MP, vàng, túi đồ lấy từ `pre` (đổi lại khóa túi về chuỗi), mọi thứ
  # khác giữ như nhân vật đã lưu; trận coi như bỏ dở (không thưởng, không mất gì).
  defp drop_pre_battle(%{battle: %{encounter: %{pre: %{} = pre}}} = p) do
    inv =
      case pre[:inv] do
        %{} = i -> Map.new(i, fn {k, v} -> {to_string(k), v} end)
        _ -> p.inv
      end

    Map.merge(p, %{
      battle: nil,
      hp: int_or(pre[:hp], p.hp),
      mp: int_or(pre[:mp], p.mp),
      gold: int_or(pre[:gold], p.gold),
      inv: inv
    })
  end

  defp drop_pre_battle(p), do: p

  defp int_or(v, _d) when is_integer(v), do: v
  defp int_or(_v, d), do: d

  defp to_map(c) do
    %{
      version: @save_version,
      name: c.name,
      cls: c.cls,
      level: c.level,
      xp: c.xp,
      gold: c.gold,
      hp: c.hp,
      points: c.points,
      stats: Map.new(~w(str agi vit ene)a, &{&1, Map.fetch!(c.stats, Atom.to_string(&1))}),
      mp: c.mp || 0,
      equip:
        Map.new(HacLong.Game.Engine.equip_slots(), &{String.to_atom(&1), Map.get(c.equip, &1)}),
      inv: c.inv,
      bosses: c.bosses,
      kills: c.kills,
      deaths: c.deaths,
      victory: c.victory,
      battle: c.battle && atomize(c.battle),
      pos: pos(c),
      quests: quests(c.quests),
      victory_at: c.victory_at,
      daily: daily(c.daily),
      tower: tower(c.tower),
      tower_best: c.tower_best || 0,
      tutorial: c.tutorial,
      upgrades:
        Map.filter(c.upgrades || %{}, fn {id, _} ->
          HacLong.Game.Data.item(id) || HacLong.Game.Gear.instance?(id)
        end),
      fish_caught: c.fish_caught || 0,
      long_khi: c.long_khi || 0,
      # Đồi Sáo Diều / Hắc Long: Phong Khí, Bọc Trăm Trứng đang ấp, hội đã hưởng lộc (`HacLong.Game.Kite.load/1`)
      sky: HacLong.Game.Kite.load(c.sky),
      achievements: HacLong.Game.Achievements.known(c.achievements),
      title: HacLong.Game.Achievements.known_title(c.title),
      gear: HacLong.Game.Gear.load(c.gear),
      bestiary: c.bestiary || %{},
      rebirths: c.rebirths || 0,
      pets: Enum.filter(c.pets || [], &HacLong.Game.Pets.data/1),
      pet: if(c.pet && HacLong.Game.Pets.data(c.pet), do: c.pet),
      pet_xp: c.pet_xp || %{},
      daily_done: c.daily_done || 0,
      boss_top: c.boss_top || 0,
      food: food(c.food),
      drink: food(c.drink),
      skill_set: if(is_list(c.skill_set) and c.skill_set != [], do: c.skill_set),
      skill_mastery: HacLong.Game.Mastery.load(c.skill_mastery),
      # cài đặt cũ (trước ô nhẫn / dây chuyền / nguyên liệu): thêm ba ô đó vào danh sách giữ lại
      auto_cfg: if(is_map(c.auto_cfg), do: HacLong.Game.AutoHunt.migrate(c.auto_cfg)),
      secret: if(is_map(c.secret), do: HacLong.World.Secret.load(c.secret)),
      respec_v: c.respec_v || 0,
      bag_extra: c.bag_extra || 0,
      crafting: %{
        cook: (c.crafting || %{})["cook"] || 0,
        smith: (c.crafting || %{})["smith"] || 0
      },
      festival: c.festival || 0,
      storage: HacLong.Game.Storage.load(c.storage),
      # bản đồ đã gộp: đã ghé mã cũ coi như đã ghé mã mới
      visited:
        (c.visited || [])
        |> Enum.map(&(HacLong.Game.Data.map_moved(&1) || &1))
        |> Enum.filter(&Maps.get/1)
        |> Enum.uniq()
    }
  end

  # món ăn đang có tác dụng (bỏ nếu món không còn trong dữ liệu)
  defp food(%{"id" => id, "left" => left}) when is_integer(left) and left > 0 do
    if HacLong.Game.Data.item(id), do: %{id: id, left: left}
  end

  defp food(_), do: nil

  # Bỏ nhiệm vụ không còn trong dữ liệu game (đổi tên, xóa bớt).
  defp quests(%{"active" => active, "done" => done}) do
    known = MapSet.new(Enum.map(HacLong.Game.Data.quests(), & &1.id))

    %{
      active: Map.filter(active, fn {id, _} -> id in known end),
      done: Enum.filter(done, &(&1 in known))
    }
  end

  defp quests(_), do: HacLong.Game.Quests.empty()

  defp daily(%{"date" => date, "tasks" => tasks} = d) do
    %{
      date: date,
      # trùm đã nhận thưởng hôm nay (`Engine.boss_daily/3`)
      bosses: d["bosses"] || [],
      # số lần chuyển sinh hôm nay (DECISIONS "Chuyển sinh tối đa mỗi ngày")
      rebirths: d["rebirths"] || 0,
      tasks:
        Enum.map(tasks, fn t ->
          %{
            kind: t["kind"],
            target: t["target"],
            zone: t["zone"],
            map: t["map"],
            count: t["count"],
            progress: t["progress"],
            claimed: t["claimed"],
            name: t["name"],
            reward: %{gold: t["reward"]["gold"], xp: t["reward"]["xp"]}
          }
        end)
    }
    # Quảng Trường Quỷ (Phase 18 M1): đợt đã vào, điểm cao nhất hôm nay (chỉ có khi đã chơi)
    |> then(fn m ->
      Enum.reduce(
        [
          {"ds_slot", :ds_slot},
          {"ds_best", :ds_best},
          {"bc_slot", :bc_slot},
          {"lake_n", :lake_n},
          {"lake_done", :lake_done},
          {"kite_n", :kite_n},
          {"kite_done", :kite_done},
          {"bonus", :bonus}
        ],
        m,
        fn {k, a}, m ->
          if d[k] == nil, do: m, else: Map.put(m, a, d[k])
        end
      )
    end)
  end

  defp daily(_), do: nil

  # Trong tháp thì giữ vị trí (tầng tháp không có trong priv/maps nên valid_pos không biết).
  defp pos(%Character{map_id: "tower", tower: %{}, x: x, y: y}), do: %{map: "tower", x: x, y: y}

  defp pos(%Character{map_id: "tower"}), do: HacLong.World.Maps.home_spawn()

  defp pos(c), do: World.valid_pos(%{map: c.map_id, x: c.x, y: c.y})

  defp tower(%{"floor" => floor} = t) do
    # Quảng Trường Quỷ / Lâu Đài Máu (Phase 18) chạy trên trạng thái tháp, thêm `ds` / `bc`
    ds = t["ds"]
    bc = t["bc"]
    kal = t["kal"]

    %{
      floor: floor,
      tiles: t["tiles"],
      stairs: t["stairs"],
      exit: t["exit"],
      monsters:
        Enum.map(t["monsters"], fn m ->
          %{
            id: m["id"],
            kind: m["kind"],
            name: m["name"],
            level: m["level"],
            x: m["x"],
            y: m["y"],
            elite: m["elite"],
            role: m["role"],
            hp_pct: m["hp_pct"]
          }
          |> Map.reject(fn {k, v} -> k in [:role, :hp_pct] and v == nil end)
        end)
    }
    # Phase 6: nền tầng (tầng 61+ là vùng đất chuyển sinh); bản lưu cũ không có
    |> then(fn tw -> if t["theme"], do: Map.put(tw, :theme, t["theme"]), else: tw end)
    |> then(fn tw ->
      if is_map(ds),
        do:
          Map.put(tw, :ds, %{
            level: ds["level"],
            ends_at: ds["ends_at"],
            score: ds["score"],
            waves: ds["waves"]
          }),
        else: tw
    end)
    |> then(fn tw ->
      if is_map(bc),
        do:
          Map.put(tw, :bc, %{
            level: bc["level"],
            ends_at: bc["ends_at"],
            stage: bc["stage"],
            guards: bc["guards"],
            killed: bc["killed"],
            done: bc["done"] == true
          }),
        else: tw
    end)
    # Kalima (B-21)
    |> then(fn tw ->
      if is_map(kal),
        do:
          Map.put(tw, :kal, %{
            n: kal["n"],
            level: kal["level"],
            ends_at: kal["ends_at"],
            stage: kal["stage"],
            guards: kal["guards"],
            killed: kal["killed"],
            done: kal["done"] == true
          }),
        else: tw
    end)
  end

  defp tower(_), do: nil

  # Tên các trường có trong trận đấu (trận, quái, nhật ký, phần thưởng).
  @battle_keys Map.new(
                 ~w(zone monster turn skillCd cds effects player turns power on_hit effect chance
                    log over result reward encounter map mid world world_boss tower elite
                    id name level boss final special maxHp atk def crit dodge xp gold hp
                    every mult text kind items levels gear night shared joined pvp look hair weapon armor
                    shield pet deaths golden jewel_chance place theme reward_mult slay foe mine until live raid
                    ds bc kal gear_ids taken ignore_def crit_mult element rich
                    cls skills mp maxMp mp_regen mcds stun_free pstun_free hits def_mult cd overkill
                    last_hit pet_revived tidal_at aura rebirths pots_used pot_at
                    who act miss reflect heal left note potion)a,
                 &{Atom.to_string(&1), &1}
               )

  # khóa ngoài danh sách (vd. `look.aura`, `rebirths`, `pots_used` thêm sau): dùng atom nếu đã có sẵn, không thì
  # giữ chuỗi — không tạo atom mới từ dữ liệu, và nhân vật lưu giữa trận vẫn nạp được (trước đây crash, không vào game)
  defp atomize(m) when is_map(m),
    do: Map.new(m, fn {k, v} -> {battle_key(k), atomize(v)} end)

  defp atomize(l) when is_list(l), do: Enum.map(l, &atomize/1)
  defp atomize(v), do: v

  defp battle_key(k) when is_binary(k) do
    Map.get_lazy(@battle_keys, k, fn ->
      try do
        String.to_existing_atom(k)
      rescue
        ArgumentError -> k
      end
    end)
  end

  defp battle_key(k), do: k
end
