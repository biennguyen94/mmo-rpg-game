Code.require_file(Path.join(__DIR__, "event_monsters.exs"))
alias HacLong.Game.{Data, Engine}
items = Map.new(Data.items(), fn {id, it} -> {id, Map.merge(it, %{id: id, sell: Engine.sell_price(id), buy: (id in Data.shop() && it[:price]) || nil})} end)
out = %{
  items: items,
  shop: Data.shop(),
  upgrade: Data.upgrade(),
  classes: Data.classes(),
  rules: Data.rules(),
  chaos: Data.chaos(),
  recipes: Data.recipes(),
  # Hồ Long Vương: cấp vào (DECISIONS "Long Vương")
  lake: Map.take(HacLong.World.Maps.get("long_vuong_lake"), [:name, :min_level]),
  # Pháp Trường Huyết Nguyệt (DECISIONS "Pháp Trường Huyết Nguyệt"): cấp vào
  bm_map: Map.take(HacLong.World.Maps.get(Data.rules().blood_moon.map), [:name, :min_level]),
  library: HacLong.Library.get(),
  # lịch mặc định trong config/config.exs (máy chủ có thể đổi bằng biến môi trường WORLD_BOSS_*)
  world_boss: Map.new(Config.Reader.read!("config/config.exs", env: :prod)[:hac_long][:world_boss]),
  tower_rows: for(f <- [1, 5, 10, 20, 30, 40, 50, 60, 80, 100, 150], do: Map.put(HacLong.Game.Tower.floor_reward(f), :floor, f)),
  jewels: Data.jewels(),
  pets: Data.pets(),
  festivals: Data.events(),
  # quái sự kiện theo chuyển sinh, so với nhân vật cùng mốc (event_monsters.exs)
  event_monsters: KhoDo.EventMonsters.rows(),
  tl_backs: HacLong.TienLen.Shop.items(),
  tl_tables: HacLong.TienLen.Shop.tables(),
  # quái co giãn theo chuyển sinh người đánh (HacLong.Game.CsScale): hệ số so với quái thường cùng cấp
  cs_rows:
    for k <- [0, 1, 2, 3, 5, 7, 10, 15, 20] do
      s = HacLong.Game.CsScale.adjust(%{id: "x", name: "x", level: 30}, k)
      %{k: k, e: s[:cs_level] || 0, hp: (s[:mult] || 1) * (s[:hp_mult] || 1), def: s[:mult] || 1, atk: s[:atk_mult] || 1, xp: s[:xp_mult] || 1, rich: s[:rich] || 0, jewel: s[:jewel_chance] || 0}
    end,
  # Tứ Cực (DECISIONS "Tứ Cực: Tiên Tôn mạnh theo CS"): lính Tiên nhân và Tiên Tôn theo chuyển sinh người đánh
  tien_rows:
    for k <- [0, 10, 30, 60, 100] do
      mk = fn id, boss -> Data.side_monster(id) |> HacLong.Game.CsScale.low_atk() |> HacLong.Game.CsScale.adjust(k) |> Engine.make_monster(boss) end
      m = mk.("tien_earth", false) |> HacLong.FightStyles.tien_scale(false)
      b = mk.("tien_ton_earth", true) |> HacLong.FightStyles.tien_scale(true)
      %{k: k, m: %{hp: m.maxHp, atk: m.atk, def: m.def}, b: %{hp: b.maxHp, atk: b.atk, def: b.def}}
    end,
  # 10 vùng tự do (DECISIONS "Vùng tự do", "Chúa tể ở vùng tự do"): quái theo cấp người đánh, chúa tể vùng k
  free_zones:
    for k <- 1..10, id = HacLong.Game.CsScale.lord_room(k), m = HacLong.World.Maps.get(id) do
      lord = Engine.realm_lord(k)
      lm = Engine.make_monster(HacLong.Game.CsScale.lord_spec(id, k), false)
      mons = m.spawns |> Enum.map(& &1.monster) |> Enum.uniq() |> Enum.map(&Data.side_monster/1) |> Enum.sort_by(& &1.level)
      %{
        k: k, id: id, name: m.name,
        monsters: Enum.map(mons, &%{name: &1.name, off: &1.level - Data.rules().cs_scale.free_mid, element: &1[:element]}),
        lord: %{name: lord.name, level: lm.level, hp: lm.maxHp, atk: lm.atk, def: lm.def, element: lord[:element], respawn: m.boss.respawn}
      }
    end
}
File.write!(System.argv() |> hd, Jason.encode!(out, pretty: false))
