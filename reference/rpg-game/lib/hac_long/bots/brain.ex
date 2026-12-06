defmodule HacLong.Bots.Brain do
  @moduledoc """
  Bộ não người chơi AI (Phase 16): hàm thuần, từ nhân vật `p` và trạng thái bản đồ đang đứng `snap`
  (`MapServer.snapshot/1`, nil ở bản đồ riêng) trả về **một lệnh** như client gửi (`%{"act" => ...}`)
  hoặc nil (đứng chờ). Bot gửi lệnh qua `Session` nên theo đúng luật, giới hạn tốc độ như người thật.

  Thứ tự ưu tiên:
  1. Chưa có nhân vật → tạo (`name`, `cls` do tiến trình bot chọn).
  2. Trong trận: xong → rời; máu < 35 % và có bình → uống; MP thiếu và có bình mana → uống mana;
     kỹ năng mạnh nhất đang sẵn → dùng; còn lại đánh thường.
  3. Còn điểm tiềm năng → cộng hết vào chỉ số chính của lớp.
  4. Trong túi có vũ khí / giáp / khiên tốt hơn đồ đang mặc → mặc.
  5. Máu < 45 % và có bình → uống.
  6. Sắp hết bình (Phase 5, `RULES.bots.potion_min` / `mana_min`) mà đủ vàng → về Làng mua ở Bà Lang (`restock/1`).
  7. Máu < 45 %, hết bình: đủ vàng thì nghỉ ở Quán Trọ Làng, không thì uống nước giếng giữa Làng (miễn phí).
  8. Chưa ở bản đồ hợp cấp → dịch chuyển (nếu được và đủ vàng) hoặc đi bộ qua cổng theo đường ngắn nhất.
  9. Ở bản đồ hợp cấp → đi tới con quái gần nhất không ai đánh, cấp không quá cấp mình + 1.
  10. Đủ cấp (cấp trùm + 1) mà trùm vùng kế tiếp chưa hạ → vào phòng trùm đánh để mở vùng mới.
  11. Cấp tối đa, đủ điều kiện → về Làng chuyển sinh (Trưởng Làng); cần hạ chúa tể vùng chuyển sinh trước thì đi vùng đó.
  12. Rảnh mà dư vàng, có ngọc → về Làng ép đồ / thêm dòng / ghép, nâng cánh (`forge_job/2`, DECISIONS "Bot ép đồ,
      chuyển sinh"). Đang chờ ghép cánh (cánh đã tháo ra túi) thì làm trước cả bước mặc đồ.
      Rèn đi trước chuyển sinh và mọi sự kiện; từ `forge.chaos_from_rebirths` lần chuyển sinh bot nào cũng ép +10 / +11
      (DECISIONS "Bot ưu tiên rèn đồ, săn Hắc Long"). Món trong túi chỉ số gốc hơn hẳn món đang mặc (`spares/1`) thì ép
      món đó trước, hơn món đang mặc kể cả cấp ép thì thay; cánh đủ cấp ép để ghép bậc kế thì thôi ép, để dành ngọc
      (DECISIONS "Bot ép món dự bị, để dành ngọc ghép cánh").
  13. Túi trang bị gần đầy → về Làng bán đồ thừa ở Thợ Rèn (`sell_job/1`); cho thú ăn mỗi vài phút (`opts.feed_due`).
  14. Gục nhiều lần ở một chỗ (phòng trùm đánh không lại, bản đồ quá mạnh) → tạm tránh chỗ đó (`opts.avoid`, tiến trình
      bot ghi bằng `note_death/3`); chuyển sinh tối đa + cấp tối đa → luyện ở vùng chuyển sinh, khó dần
      (`realm_target/2`; DECISIONS "Bot cuối game").

  16. Sự kiện (DECISIONS "Bot đi sự kiện", `RULES.bots.events`): Cổ Long còn sống (`opts.world_boss`) → về Tế Đàn đánh;
      Mảnh Sao trên Đồi Sáo Diều (`opts.stars`) → nhặt; Golden Invasion (`opts.invasion`, bản đồ còn quái vàng) → sang
      bản đồ hợp cấp, đánh quái vàng trước. Tiên nhân xâm chiếm Tứ Cực (`opts.tien`: bản đồ cực đang bị đánh; DECISIONS
      "Tứ Cực: bot đi Tiên nhân") → bot vào được cực (cánh cấp yêu cầu), đủ máu thì tới cực gần nhất hạ Tiên nhân / Tiên Tôn.

  15. Câu cá (DECISIONS "Bot câu cá, bot try hard"): Long Vương nổi thì bot săn rồng (`chaser?/1`, chưa có Ngài) bỏ việc
      rảnh, kể cả đang leo Tháp Vô Tận, ra Biển Long Vương thả trúng ô Ngài; tới lượt ra hồ (`opts.fishing`) thì câu ở ô
      Đàn Cá Vàng hoặc ô nước cạnh bên, câu đủ cá thì nhận việc Ông Lão. Bot try hard (`tryhard?/1`) chơi dồn dập hơn.

  17. Săn Hắc Long (`hac_seeker?/1`, `RULES.bots.hac`): từ `min_rebirths` lần chuyển sinh, chưa có Hắc Long → Long Vương nổi
      hay Chim Lạc lượn đều đi săn; có con nào chưa cấp tối đa thì dắt con đó (`hac_lead/1`), cho ăn khi vàng dư >
      `hac.feed_mult` × giá; đủ hai con cấp tối đa thì về Lão Hỗn Nguyên ghép (`hac_job/1`).
  18. Hỗn Chiến Thành, Công Thành Chiến (`arena_job/1`, `arena_play/4`, DECISIONS "Bot vào Hỗn Chiến Thành, Công Thành
      Chiến"): mua vé / đăng ký / vào ở Người Gác Tháp; trong thành không rời bản đồ, đánh Vương Miện, đồ sát, đánh quái.

  Vừa gục (số lần chết tăng) thì nghỉ ngẫu nhiên `RULES.bots.rest_after_death_s` giây ([ít nhất, nhiều nhất]) trước
  khi đi luyện tiếp (`rest_until/4`, `resting?/3`); không thì bot dịch chuyển về chỗ cũ ngay sau vài giây, trông như
  chưa chết.
  """
  alias HacLong.Game.{
    BloodCastle,
    CsScale,
    Data,
    DevilSquare,
    Engine,
    Fishing,
    Gear,
    Kalima,
    Mastery,
    Pets,
    Rng,
    Storage,
    Tower
  }

  alias HacLong.World
  alias HacLong.World.Maps

  @main %{"dk" => "str", "dw" => "ene", "elf" => "agi", "mg" => "str"}
  @dirs %{"up" => {0, -1}, "down" => {0, 1}, "left" => {-1, 0}, "right" => {1, 0}}

  @rest Data.rules().bots.rest_after_death_s
  @shop Data.rules().bots
  @hp_ids ~w(potion_s potion_m potion_l)
  @mp_ids ~w(mana_s mana_m mana_l)

  @doc """
  Mốc (ms) bot được đi luyện tiếp: số lần chết của `p` tăng so với `prev_deaths` (lần trước bot nhìn) thì nghỉ
  ngẫu nhiên trong `RULES.bots.rest_after_death_s` giây tính từ `now`; không thì giữ `until`.
  """
  def rest_until(until, prev_deaths, p, now, mult \\ 1) do
    if is_integer(prev_deaths) and p != nil and (p[:deaths] || 0) > prev_deaths do
      [lo, hi] = @rest
      now + round((lo + Rng.uniform() * (hi - lo)) * 1000 * mult)
    else
      until
    end
  end

  @doc "Đang nghỉ sau khi gục: chưa tới mốc và không ở trong trận (trận đã xong thì vẫn rời trận như thường)."
  def resting?(p, until, now), do: p != nil and p.battle == nil and now < until

  def decide(p, snap, opts \\ %{})

  def decide(nil, _snap, opts),
    do: %{"act" => "create", "name" => opts[:name] || "Lữ Khách", "cls" => opts[:cls] || "dk"}

  def decide(%{battle: %{over: true}}, _snap, _opts), do: %{"act" => "leave"}
  # đồ sát: chưa tới lượt thì chờ (không gửi lệnh)
  def decide(%{battle: %{live: true, encounter: %{mine: false}}}, _snap, _opts), do: nil
  def decide(%{battle: %{}} = p, _snap, _opts), do: fight(p)

  def decide(p, snap, opts) do
    d = Engine.derived(p)

    # Tiên nhân đang xâm chiếm và bot này đánh được (DECISIONS "Tứ Cực: Tiên nhân được ưu tiên"): việc khác nhường
    inv? = invasion_for?(p, opts)

    cond do
      # đang mượn sức hình nhân (DECISIONS "Tứ Cực: chủ cực mượn sức hình nhân"): lệnh đồ / điểm / kỹ năng bị khóa, chỉ
      # hồi máu và đánh Tiên nhân; hết Tiên nhân thì Session tự trả sức ở lệnh kế tiếp
      HacLong.Game.Effigy.on?(p) ->
        borrowed(p, d, snap, opts)

      p.points > 0 ->
        alloc(p)

      # trong Hỗn Chiến Thành / Công Thành Chiến (DECISIONS "Bot vào Hỗn Chiến Thành, Công Thành Chiến"): không rời bản
      # đồ (rời là bị loại), chỉ uống bình và đánh
      p[:pos] != nil and arena_map?(p.pos.map) ->
        arena_play(p, d, snap, opts[:uid])

      # đã thả câu, tiến trình bot hẹn giờ giật cần (`opts.reeling`): đứng yên chờ
      opts[:reeling] == true and (p[:fishing] != nil or p[:kite] != nil) ->
        nil

      # cánh đã tháo ra túi để ghép lên cấp: ghép trước (không thì bước mặc đồ lại mặc vào)
      # (đang nghỉ rèn `opts.no_forge`: bỏ qua, bước mặc đồ mặc lại)
      # (Tiên nhân: không tháo cánh ra ghép, không thì không vào được bản đồ cực)
      job = not inv? && opts[:no_forge] != true && wing_combine(p, spare_gold(p)) ->
        with_cash(p, job, snap)

      # món vừa tháo ra để pha dòng Excellent / May mắn: pha trước (không thì bước mặc đồ lại mặc vào)
      job = not inv? && opts[:no_forge] != true && line_combine(p, spare_gold(p)) ->
        with_cash(p, job, snap)

      g = better_gear(p) ->
        g

      # đột phá thông thạo, đổi bộ kỹ năng khi mở kỹ năng mới (không cần tới NPC)
      job = skill_job(p) ->
        do_job(p, job, snap)

      p.hp < d.maxHp * 0.45 and Engine.best_potion(p, d.maxHp - p.hp) ->
        %{"act" => "use", "id" => Engine.best_potion(p, d.maxHp - p.hp)}

      # trong Tháp / Quảng Trường / Lâu Đài / Kalima: đánh hết quái, lên tầng / đợt hoặc ra cổng
      # ở bản đồ tháp quá lâu (`opts.tower_stuck`, tiến trình bot đo): ra cổng
      p.pos.map == "tower" and opts[:tower_stuck] == true and p[:tower] != nil ->
        tower_walk(p, [List.to_tuple(p.tower.exit)]) || idle_step(p)

      # Long Vương nổi: bot săn rồng bỏ dở Tháp Vô Tận (không bỏ Quảng Trường / Lâu Đài / Kalima) ra hồ
      # Tiên nhân xâm chiếm: cũng bỏ dở Tháp Vô Tận ra đi giữ cực
      p.pos.map == "tower" and plain_tower?(p) and (chasing?(p, opts) or inv?) ->
        tower_walk(p, [List.to_tuple(p.tower.exit)]) || idle_step(p)

      p.pos.map == "tower" ->
        tower_play(p, d, opts)

      # Tiên nhân xâm chiếm: đi đánh ngay (máu dưới 45 % thì tien_job nhường cho hồi máu bên dưới); chỉ đi mua bình khi
      # hết sạch bình
      cmd = inv? && Engine.best_potion(p, d.maxHp) != nil && tien_job(p, d, snap, opts) ->
        cmd

      # mua bình bằng cả vàng trong Thủ Kho: thiếu thì rút đúng số thiếu trước
      (need = restock(%{p | gold: p.gold + bank(p)})) != [] ->
        cost = Enum.sum(for {id, n} <- need, do: n * Engine.price(p, id))

        if p.gold < cost,
          do: with_cash(p, nil, snap, cost),
          else: shop(p, need, snap)

      p.hp < d.maxHp * 0.45 ->
        heal(p, d, snap)

      # vừa mua bình xong / hết bình: Tiên nhân vẫn trước rèn đồ, chuyển sinh, sự kiện khác
      cmd = inv? && tien_job(p, d, snap, opts) ->
        cmd

      # Hỗn Chiến Thành chỉ cho vào vài phút, Công Thành Chiến theo giờ: trước rèn đồ, chuyển sinh
      job = arena_job(p) ->
        {_, %{"act" => act}} = job

        if String.ends_with?(act, "_enter") and p.hp < d.maxHp * Data.rules().bots.play.event_hp,
          do: heal(p, d, snap),
          else: with_cash(p, job, snap, arena_cost(act))

      # rèn đồ đi trước chuyển sinh, sự kiện (DECISIONS "Bot ưu tiên rèn đồ, săn Hắc Long"): có ngọc, dư vàng là ép
      job = opts[:no_forge] != true && forge_job(p, opts) ->
        with_cash(p, job, snap)

      # giữ cực: cấp tối đa (mạnh nhất) thì cập nhật hình nhân trước khi chuyển sinh (DECISIONS "Tứ Cực: bot cập nhật
      # hình nhân")
      cmd = rebirth_ready?(p) && effigy_job(p, opts) ->
        cmd

      # cấp tối đa (mạnh nhất), chưa giữ cực: thử tranh cực một lần mỗi ngày trước khi chuyển sinh (DECISIONS "Tứ Cực:
      # bot cấp tối đa tranh cực"); đang có lượt gọi thì đi tới Đài Canh / khiêu chiến / đứng lại
      cmd = rebirth_ready?(p) && contest_job(p, d, snap, opts) ->
        if cmd == :stay, do: nil, else: cmd

      rebirth_ready?(p) ->
        at_village_npc(p, "quests", snap, fn -> %{"act" => "rebirth"} end)

      cmd = fish_job(p, snap, opts, :chase) ->
        cmd

      cmd = world_boss_job(p, d, opts) ->
        cmd

      cmd = pole_wave_job(p, d, snap, opts) ->
        if cmd == :stay, do: nil, else: cmd

      cmd = tien_job(p, d, snap, opts) ->
        cmd

      cmd = star_job(p, snap, opts) ->
        cmd

      job = event_job(p, d) ->
        if job == :heal, do: heal(p, d, snap), else: do_job(p, job, snap)

      # Tháp Vô Tận tới lượt: đi trước bán đồ / thú nuôi / câu cá lúc rảnh (trước đây đứng cuối nên bot lúc nào cũng
      # có việc khác, kỷ lục Tháp mãi 0, không có kỹ năng Tháp; DECISIONS "Bot leo Tháp, đột phá, bộ kỹ năng")
      job = tower_job(p, d, opts) ->
        if job == :heal, do: heal(p, d, snap), else: do_job(p, job, snap)

      job = sell_job(p) ->
        do_job(p, job, snap)

      job = hac_job(p) ->
        do_job(p, job, snap)

      job = pet_job(p, opts) ->
        with_cash(p, job, snap)

      # mang nhiều vàng: về Thủ Kho cất (chết chỉ mất 10% số mang theo)
      job = bank_job(p) ->
        do_job(p, job, snap)

      cmd = fish_job(p, snap, opts, :idle) ->
        cmd

      true ->
        roam(p, snap, opts)
    end
  end

  @doc """
  Huyết Nguyệt (DECISIONS "Pháp Trường Huyết Nguyệt"), bot `me` được gọi vào Pháp Trường, ngoài trận:

  - trận vừa xong thì rời trận; đang đánh quái / leo Tháp (`Session.teleport/2` kết thúc trận như bỏ chạy, rời tháp) thì
    bỏ ngang đi luôn;
  - chưa ở Pháp Trường: còn bị khóa (`locked_s` > 0, vừa gục) thì chờ; máu thấp thì uống bình; rồi `{:teleport, ô}`
    (một ô đất ngẫu nhiên trên sân);
  - ở Pháp Trường: máu thấp thì uống bình; người gần nhất (không phải mình, không đang được bảo vệ, đủ cấp đồ sát) trong
    tầm đánh thì `{:slay, uid}`, xa thì đi tới; không có ai thì đi lang thang.
  """
  def blood_job(p, snap, me, locked_s, altar \\ nil) do
    d = Engine.derived(p)
    pot = p.hp < d.maxHp * 0.45 && Engine.best_potion(p, d.maxHp - p.hp)
    map_id = HacLong.BloodMoon.map_id()

    cond do
      match?(%{battle: %{over: true}}, p) ->
        %{"act" => "leave"}

      p.battle != nil and p.pos.map == map_id ->
        fight(p)

      pot && p.battle == nil ->
        %{"act" => "use", "id" => pot}

      p.pos.map != map_id and locked_s > 0 ->
        nil

      p.pos.map != map_id ->
        {:teleport, Enum.random(HacLong.BloodMoon.map_spawns())}

      true ->
        blood_target(p, snap, me, altar)
    end
  end

  # Bàn thờ đang sáng (`altar`: các ô): người trong tầm thì đánh, không thì ra bàn thờ đứng giữ (đã đứng trên đó thì chờ)
  defp blood_target(p, snap, me, altar) do
    min = Data.rules().slay.min_level
    at = fn o -> max(abs(o.x - p.pos.x), abs(o.y - p.pos.y)) end

    foes =
      ((snap && snap.players) || [])
      |> Enum.reject(&(&1.id == me or &1.safe or &1.level < min))
      |> Enum.sort_by(at)

    on_altar = altar != nil and {p.pos.x, p.pos.y} in altar

    case foes do
      [o | _] when is_map(o) ->
        cond do
          at.(o) <= Gear.reach(p) -> {:slay, o.id}
          on_altar -> nil
          altar != nil -> walk(p, Maps.get(p.pos.map), altar, snap) || wander(p)
          true -> walk(p, Maps.get(p.pos.map), [{o.x, o.y}], snap) || wander(p)
        end

      [] ->
        cond do
          on_altar -> nil
          altar != nil -> walk(p, Maps.get(p.pos.map), altar, snap) || wander(p)
          true -> wander(p)
        end
    end
  end

  @doc """
  Cộng điểm (DECISIONS "Máu theo chuyển sinh"): khoảng `RULES.bots.vit_share` số điểm đã cộng vào Thể lực, còn lại vào
  chỉ số chính của lớp.
  """
  def alloc(p) do
    base = Data.class(p.cls).base
    spent = Enum.sum(Map.values(p.stats)) - Enum.sum(Map.values(base))

    need =
      Map.get(base, :vit, 0) + round(@shop.vit_share * (spent + p.points)) -
        Map.get(p.stats, :vit, 0)

    # mỗi lần tối đa 99 điểm (server từ chối số lớn hơn): trước đây nhánh Thể Lực không chặn, vừa chuyển sinh (hàng trăm
    # điểm) là gửi mãi một lệnh bị từ chối, bot đứng kẹt ở Làng
    if need > 0,
      do: %{"act" => "alloc", "stat" => "vit", "n" => Enum.min([p.points, need, 99])},
      else: %{"act" => "alloc", "stat" => @main[p.cls] || "str", "n" => min(p.points, 99)}
  end

  # ---------- Sự kiện (DECISIONS "Bot đi sự kiện") ----------
  @ev Data.rules().bots.events
  @bf_raid Data.rules().bots.battlefield.raid
  @bf_raid_lv Data.rules().bots.battlefield.raid_min_level

  @doc "Cổ Long còn sống (`opts.world_boss`): bot đủ cấp, đủ máu về Tế Đàn, bước vào ô trùm (vào trận luôn)."
  def world_boss_job(p, d, opts) do
    wb = @ev.world_boss
    altar = opts[:world_boss] == true && Maps.get(wb.map)

    cond do
      !altar or altar.world_boss == nil -> nil
      p.level < wb.min_level or p.hp < d.maxHp * wb.hp_pct -> nil
      p.pos.map != altar.id -> go_to(p, altar.id)
      true -> walk(p, altar, [altar.world_boss], nil)
    end
  end

  @doc """
  Tiên nhân xâm chiếm Tứ Cực (`opts.tien`: id bản đồ cực còn quân Tiên nhân; DECISIONS "Tứ Cực: bot đi Tiên nhân"): bot vào
  được bản đồ cực (`Poles.enter_ok?/2`: đang mặc cánh cấp yêu cầu), đã chuyển sinh, đủ máu → tới cực (đang đứng ở cực bị đánh
  thì ở lại, không thì cực đầu danh sách), đánh Tiên nhân / Tiên Tôn (quái có `tien`).
  """
  def tien_job(p, d, snap, opts) do
    maps = own_pole_only(opts[:tien] || [], opts[:uid])

    cond do
      maps == [] or (p.rebirths || 0) < 1 or p.hp < d.maxHp * 0.45 ->
        nil

      not HacLong.Poles.enter_ok?(p, Maps.get(hd(maps))) ->
        nil

      # chủ cực ở bản đồ cực mà hình nhân mạnh hơn mình: mượn sức hình nhân trước khi đánh
      cmd = p.pos.map in maps && borrow_job(p, opts) ->
        cmd

      # Tiên Tôn đã xuống: vào đánh chung luôn (kể cả đang có người đánh) khi kiểu đánh chung cho phép (DECISIONS "Kiểu
      # đánh chung"); không thì săn lính
      p.pos.map in maps ->
        tien_boss(p, snap) || hunt(p, snap, fn m, _map -> m[:tien] != nil end, true)

      true ->
        go_to(p, Enum.at(maps, rem(:erlang.phash2(p.name), length(maps))))
    end
  end

  @doc """
  Bot giữ cực (`opts.uid`) mà hình nhân dựng lúc yếu hơn hiện tại (cấp thấp hơn hoặc số lần chuyển sinh khác): tới bản đồ
  cực rồi `pole_refresh`. nil khi không giữ cực / hình nhân đã theo mình.
  """
  def effigy_job(p, opts) do
    uid = opts[:uid]
    dir = uid && HacLong.Poles.held_by(uid)
    e = dir && HacLong.Poles.effigy_of(uid)

    cond do
      dir == nil or e == nil -> nil
      e.level >= p.level and e.rebirths == (Map.get(p, :rebirths) || 0) -> nil
      p.pos.map == HacLong.Poles.info(dir).map -> %{"act" => "pole_refresh"}
      true -> go_to(p, HacLong.Poles.info(dir).map)
    end
  end

  defp borrowed(p, d, snap, opts) do
    cond do
      # hết Tiên nhân / không ở bản đồ cực: trả sức (Session chưa trả được vì lúc đó đang trận)
      (opts[:tien] || []) == [] or HacLong.Poles.dir_of_map(p.pos.map) == nil ->
        %{"act" => "pole_unborrow"}

      p.hp < d.maxHp * 0.45 and Engine.best_potion(p, d.maxHp - p.hp) ->
        %{"act" => "use", "id" => Engine.best_potion(p, d.maxHp - p.hp)}

      p.hp < d.maxHp * 0.45 ->
        heal(p, d, snap)

      cmd = tien_job(p, d, snap, opts) ->
        cmd

      true ->
        nil
    end
  end

  @doc """
  Bot giữ cực, đang ở bản đồ cực lúc Tiên nhân xâm chiếm, hình nhân mạnh hơn mình (cấp hoặc số lần chuyển sinh cao hơn):
  mượn sức hình nhân (`pole_borrow`, như người chơi bấm ở Sứ Giả).
  """
  def borrow_job(p, opts) do
    uid = opts[:uid]
    e = uid && HacLong.Poles.effigy_of(uid)

    if e && (opts[:tien] || []) != [] and not HacLong.Game.Effigy.on?(p) and p.battle == nil and
         HacLong.Poles.dir_of_map(p.pos.map) != nil and
         (e.level > p.level or e.rebirths > (Map.get(p, :rebirths) || 0)),
       do: %{"act" => "pole_borrow"}
  end

  @doc """
  Tiên nhân đang xâm chiếm (`opts.tien`) và bot này đánh được: đã chuyển sinh, vào được bản đồ cực (cánh cấp 3).
  """
  def invasion_for?(p, opts) do
    maps = opts[:tien] || []

    maps != [] and (Map.get(p, :rebirths) || 0) >= 1 and
      HacLong.Poles.enter_ok?(p, Maps.get(hd(maps)))
  end

  # bot đang giữ cực giữ cực của mình trước (DECISIONS "Tứ Cực: chủ cực bot giữ cực mình trước"): cực mình đang bị đánh thì
  # chỉ tới đó; đã đẩy lùi (không còn bị đánh) thì sang giúp các cực khác như bot thường
  defp own_pole_only(maps, uid) do
    dir = uid && HacLong.Poles.held_by(uid)

    if dir && HacLong.Poles.info(dir).map in maps,
      do: [HacLong.Poles.info(dir).map],
      else: maps
  end

  @doc """
  Bot cấp tối đa chưa giữ cực, đủ điều kiện vào bản đồ cực (cánh, đã chuyển sinh): xin lên đài (`Poles.volunteer/2`, mỗi
  ngày một lần) rồi làm như giờ tranh cực (`pole_wave_job/4`). nil: không có việc này (đi chuyển sinh).
  """
  def contest_job(p, d, snap, opts) do
    uid = opts[:uid]
    visits = opts[:pole_wave] || %{}

    cond do
      Map.has_key?(visits, p.name) ->
        pole_wave_job(p, d, snap, opts)

      uid == nil or HacLong.Poles.held_by(uid) != nil or (Map.get(p, :rebirths) || 0) < 1 or
          HacLong.Game.Gear.wing_tier(p) < HacLong.Poles.rules().min_wing_tier ->
        nil

      true ->
        case HacLong.Poles.volunteer(uid, p.name) do
          {:ok, _dir} ->
            pole_wave_job(p, d, snap, Map.put(opts, :pole_wave, HacLong.Poles.wave_visits()))

          _ ->
            nil
        end
    end
  catch
    :exit, _ -> nil
  end

  @doc """
  Giờ tranh cực (DECISIONS "Tứ Cực: bot tranh cực theo giờ"): bot được gọi (`opts.pole_wave`, `Poles.wave_visits/0`) đi tới
  Đài Canh cực, đứng cạnh hình nhân thì báo `Poles.bot_arrived/1` (khiêu chiến); đánh xong đứng lại một lúc (`:stay`).
  """
  def pole_wave_job(p, d, snap, opts) do
    case (opts[:pole_wave] || %{})[p.name] do
      %{map: target} = v ->
        map = Maps.get(target)
        guard = Enum.find(map.npcs, &(&1.role == "pole_guard"))

        cond do
          p.hp < d.maxHp * 0.3 -> nil
          p.pos.map != target -> go_to(p, target)
          guard == nil -> nil
          near?(p, guard.at) -> arrive(p, v)
          true -> walk(p, map, around(map, guard.at), snap) || :stay
        end

      _ ->
        nil
    end
  end

  defp arrive(p, %{done: false}) do
    HacLong.Poles.bot_arrived(p.name)
    :stay
  catch
    :exit, _ -> :stay
  end

  defp arrive(_p, _v), do: :stay

  defp near?(p, {x, y}), do: max(abs(p.pos.x - x), abs(p.pos.y - y)) <= 1

  # ô đi được sát `{x, y}` (đứng cạnh hình nhân)
  defp around(map, {x, y}) do
    for dx <- -1..1,
        dy <- -1..1,
        {dx, dy} != {0, 0},
        Maps.walkable?(map, x + dx, y + dy),
        do: {x + dx, y + dy}
  end

  defp tien_boss(_p, nil), do: nil

  defp tien_boss(p, snap) do
    boss = Enum.find(snap.monsters, &(&1[:tien] != nil and &1[:boss] == true))

    if boss && (not boss.busy or HacLong.FightStyles.style("tien_ton") == "room") do
      if max(abs(boss.x - p.pos.x), abs(boss.y - p.pos.y)) <= max(HacLong.Game.Gear.reach(p), 1),
        do: engage_cmd({boss.x, boss.y}),
        else: walk(p, Maps.get(p.pos.map), [{boss.x, boss.y}], snap)
    end
  end

  @doc "Mảnh Sao (`opts.stars`, `[[x, y]]`) trên Đồi Sáo Diều, bot đang ở đồi: đứng cạnh thì nhặt, xa thì đi tới."
  def star_job(p, snap, opts) do
    stars = for [x, y] <- opts[:stars] || [], do: {x, y}
    hill = HacLong.Game.Kite.map_id()

    if @ev.star and stars != [] and p.pos.map == hill do
      me = {p.pos.x, p.pos.y}
      {x, y} = Enum.min_by(stars, &dist(me, &1))

      if dist(me, {x, y}) <= 1,
        do: %{"act" => "star_pick", "x" => x, "y" => y},
        else: walk(p, Maps.get(hill), [{x, y}], snap)
    end
  end

  @doc """
  Golden Invasion đang chạy (`opts.invasion`: `%{id bản đồ => "run" | "boss" | "done"}`): bản đồ còn quái vàng, hợp cấp
  (như `target_map/2`: quái không quá cấp mình + 1), chọn bản đồ quái cao nhất; nil nếu không có.
  """
  def invasion_map(p, inv) when is_map(inv) and map_size(inv) > 0 do
    if @ev.invasion do
      for {id, st} <- inv,
          st in ["run", "boss"],
          m = Maps.get(id),
          m != nil and reachable?(p, m),
          lo = World.min_level(m),
          lo != nil and lo <= p.level,
          hi = max_level(m),
          hi <= p.level + 1 do
        {hi, id}
      end
      |> Enum.max(fn -> nil end)
      |> then(&(&1 && elem(&1, 1)))
    end
  end

  def invasion_map(_p, _inv), do: nil

  @doc "Bot đi đánh xâm lăng Rồng Đỏ / Phù Thủy Trắng không (`RULES.bots.events.raids`)."
  def raids?, do: is_map(@ev[:raids])

  @doc "Quái sự kiện bot đánh trước: quái vàng Golden Invasion, lính xâm lăng; đầu đàn xâm lăng khi không quá cấp mình + `leader_over`."
  def event_mob?(m, p) do
    cond do
      m[:gold] == true -> true
      m[:raid] == nil -> false
      not m.boss -> true
      true -> (m[:level] || 0) <= p.level + @ev.raids.leader_over
    end
  end

  # ---------- Câu cá, săn Long Vương (DECISIONS "Bot câu cá, bot try hard") ----------
  @fish Data.rules().bots.fish
  @tryhard Data.rules().bots.tryhard
  @reach Data.rules().fishing.dragon.reach
  @dragon_pet Data.rules().fishing.dragon.pet

  @doc "Bot try hard (`RULES.bots.tryhard.every`): chơi dồn dập hơn, luôn săn Long Vương, luôn ép liều."
  def tryhard?(seed) when is_integer(seed), do: rem(seed, @tryhard.every) == 0
  def tryhard?(_), do: false

  @doc "Bot đi săn Long Vương khi Ngài nổi: bot try hard hoặc seed chia hết cho `RULES.bots.fish.chase_every`."
  def chaser?(seed) when is_integer(seed), do: tryhard?(seed) or rem(seed, @fish.chase_every) == 0
  def chaser?(_), do: false

  @doc """
  Câu cá ở Biển Long Vương. `mode` `:chase`: Long Vương đang nổi (`opts.dragon`, ô `{x, y}`), bot săn rồng chưa có Ngài →
  ra hồ, đứng trong tầm câu, thả trúng ô Ngài. `:idle`: đang trong lượt ra hồ (`opts.fishing`, tiến trình bot hẹn) →
  câu ở ô Đàn Cá Vàng nếu có (`opts.school`), không thì ô nước cạnh bên; câu đủ cá thì nhận việc Ông Lão. Chưa đủ cấp
  vào hồ thì nil.
  """
  def fish_job(p, snap, opts, mode) do
    cond do
      mode == :idle and opts[:fishing] == true and kiter?(opts[:seed]) -> kite_job(p, snap, opts)
      cmd = lake_job(p, snap, opts, mode) -> cmd
      # Chim Lạc lượn: bot săn Hắc Long ra đồi thả trúng ô chim (`kite_job/3` nhắm Chim Lạc khi chưa có)
      mode == :chase and bird_chasing?(p, opts) -> kite_job(p, snap, opts)
      true -> nil
    end
  end

  @doc """
  Bot thả diều (DECISIONS "Đồi Sáo Diều, Chim Lạc, Hắc Long"): một nửa số bot (seed lẻ) dùng lượt "ra hồ" để ra Đồi Sáo Diều.
  Đứng chỗ thoáng trên đồi (`Kite.stands/1`, mỗi bot một chỗ, `spread/5`), thả vào ô Chim Lạc nếu đang lượn và chưa có, không thì ô Đàn Hạc, không thì
  lên giữa trời (`Kite.aim/3`); thả đủ thì nhận việc Ông Lão Làm Diều.
  """
  def kiter?(seed) when is_integer(seed), do: rem(seed, 2) == 1
  def kiter?(_), do: false

  def kite_job(p, snap, opts) do
    hill = Maps.get(HacLong.Game.Kite.map_id())
    e = HacLong.Game.Kite.elder(p)
    bird = opts[:bird]

    target =
      cond do
        bird && HacLong.Game.Kite.rules().bird.pet not in (Map.get(p, :pets) || []) -> bird
        opts[:flock] -> opts[:flock]
        true -> :any
      end

    cond do
      hill == nil or p.level < (hill[:min_level] || 1) ->
        nil

      p.pos.map != hill.id ->
        go_to(p, hill.id)

      p[:daily] != nil and e.n >= e.count and not e.done ->
        at_npc_cmd(p, hill, "kite_maker", %{"act" => "kite_elder"}, snap)

      true ->
        kite_at(p, hill, target, snap, opts[:seed])
    end
  end

  defp at_npc_cmd(p, map, id, cmd, snap) do
    n = Enum.find(map.npcs, &(&1.id == id))
    {nx, ny} = n.at

    if max(abs(p.pos.x - nx), abs(p.pos.y - ny)) <= 1,
      do: cmd,
      else: walk(p, map, for({dx, dy} <- Map.values(@dirs), do: {nx + dx, ny + dy}), snap) || cmd
  end

  defp kite_at(p, map, target, snap, seed) do
    me = {p.pos.x, p.pos.y}

    # dây diều không giới hạn: đứng chỗ thoáng nào cũng thả tới ô Chim Lạc / Đàn Hạc (gần ô đó hơn cho tự nhiên)
    all =
      case target do
        :any ->
          sky_stands(map)

        {tx, _} ->
          for {x, y} <- sky_stands(map), abs(x - tx) <= 4, do: {x, y}
      end

    stands =
      if target == :any,
        do: spread(all, Map.put(p, :fishing, p[:kite]), me, seed, snap),
        else: all

    cond do
      all == [] and target != :any ->
        kite_at(p, map, :any, snap, seed)

      me in stands ->
        case target do
          {x, y} -> %{"act" => "kite_fly", "x" => x, "y" => y}
          :any -> %{"act" => "kite_fly"}
        end

      true ->
        walk(p, map, stands, snap)
    end
  end

  @doc "Ô đứng thả diều được trên bản đồ `map` (`HacLong.Game.Kite.stands/1`: chỗ thoáng, có trời trong tầm dây diều)."
  def sky_stands(map), do: HacLong.Game.Kite.stands(map)

  defp lake_job(p, snap, opts, mode) do
    lake = Maps.get(HacLong.LakeEvent.map_id())

    target =
      case mode do
        :chase ->
          if chasing?(p, opts), do: opts[:dragon]

        :idle ->
          if opts[:fishing] == true, do: opts[:school] || :any
      end

    cond do
      target == nil or lake == nil or p.level < (lake[:min_level] || 1) ->
        nil

      p.pos.map != lake.id ->
        go_to(p, lake.id)

      mode == :idle and elder_ready?(p) ->
        %{"act" => "elder_claim"}

      true ->
        fish_at(p, lake, target, snap, opts[:seed])
    end
  end

  defp plain_tower?(%{tower: %{} = t}), do: t[:ds] == nil and t[:bc] == nil and t[:kal] == nil
  defp plain_tower?(_), do: false

  @doc "Long Vương đang nổi (`opts.dragon`), bot này săn rồng và chưa có Ngài, đủ cấp vào Biển Long Vương."
  def chasing?(p, opts) do
    lake = Maps.get(HacLong.LakeEvent.map_id())

    opts[:dragon] != nil and (chaser?(opts[:seed]) or hac_seeker?(p)) and lake != nil and
      p.level >= (lake[:min_level] || 1) and @dragon_pet not in (Map.get(p, :pets) || [])
  end

  @doc "Chim Lạc đang lượn (`opts.bird`), bot săn Hắc Long (`hac_seeker?/1`) chưa có Chim Lạc, đủ cấp lên Đồi Sáo Diều."
  def bird_chasing?(p, opts) do
    hill = Maps.get(HacLong.Game.Kite.map_id())

    opts[:bird] != nil and hac_seeker?(p) and hill != nil and p.level >= (hill[:min_level] || 1) and
      HacLong.Game.Kite.rules().bird.pet not in (Map.get(p, :pets) || [])
  end

  defp elder_ready?(p) do
    e = Fishing.elder(p)
    p[:daily] != nil and e.n >= e.count and not e.done
  end

  defp fish_at(p, map, target, snap, seed) do
    me = {p.pos.x, p.pos.y}

    all =
      case target do
        :any ->
          stand_tiles(map)

        {tx, ty} ->
          for {x, y} <- stand_tiles(map), max(abs(x - tx), abs(y - ty)) <= @reach, do: {x, y}
      end

    # Long Vương / Đàn Cá Vàng: cần nhanh, ô nào trong tầm cũng được; câu thường thì mỗi bot một chỗ
    stands = if target == :any, do: spread(all, p, me, seed, snap), else: all

    cond do
      all == [] and target != :any ->
        fish_at(p, map, :any, snap, seed)

      me in stands ->
        case target do
          {x, y} -> %{"act" => "fish_cast", "x" => x, "y" => y}
          :any -> %{"act" => "fish_cast"}
        end

      true ->
        walk(p, map, stands, snap) || if(Fishing.near_water?(p), do: %{"act" => "fish_cast"})
    end
  end

  # Mỗi bot một chỗ câu (anh báo "bot dồn một ô"): trước đây đi tới ô câu gần nhất nên con nào cũng về cùng một ô.
  # Đang câu ở ô hợp lệ không ai đứng thì ở lại; không thì chọn trong các ô còn trống một ô theo seed của bot (đổi mỗi giờ
  # cho khác lượt trước), ô đã có người khác đứng thì bỏ qua (hết ô trống thì chọn trong tất cả).
  @doc false
  def spread([], _p, _me, _seed, _snap), do: []

  def spread(stands, p, me, seed, snap) do
    others =
      for o <- (snap && snap[:players]) || [], o.id != seed, into: MapSet.new(), do: {o.x, o.y}

    if p[:fishing] != nil and me in stands and me not in others do
      [me]
    else
      free = Enum.reject(stands, &(&1 in others))
      pool = if free == [], do: stands, else: free
      hour = div(System.os_time(:second), 3600)
      [Enum.min_by(pool, fn {x, y} -> :erlang.phash2({seed, x, y, hour}) end)]
    end
  end

  @doc "Ô đứng câu được trên bản đồ `map`: đi được, không phải cổng, cạnh (4 hướng) một ô nước."
  def stand_tiles(map) do
    for y <- 0..(map.height - 1),
        x <- 0..(map.width - 1),
        plain?(map, {x, y}),
        Enum.any?(Map.values(@dirs), fn {dx, dy} -> Maps.water?(map, x + dx, y + dy) end),
        do: {x, y}
  end

  # ---------- Ép đồ, cánh, chuyển sinh ----------
  @forge Data.rules().bots.forge
  @life Data.rules().upgrade.life
  @max_level Data.rules().character.max_level
  # bot chuyển sinh tới trần riêng (DECISIONS "Bot chuyển sinh quá 10, chọn vùng theo thang")
  @bot_rebirths Data.rules().bots.max_rebirths
  @per_day Data.rules().character.rebirth_per_day

  # bot dừng ở mốc chuyển sinh tối đa (không chuyển sinh vô hạn, DECISIONS "Chuyển sinh vô hạn"): quá mốc thì không
  # còn chúa tể phải hạ
  # chúa tể cần hạ trước lần chuyển sinh tới (cả khi quá mốc 10: hạ lại chúa tể vùng cuối); đã tới trần của bot thì không
  defp need(p),
    do: if((Map.get(p, :rebirths) || 0) >= @bot_rebirths, do: nil, else: Engine.rebirth_need(p))

  # vàng được tiêu cho rèn (giữ lại `gold_keep_per_level` × cấp để mua bình)
  @doc false
  # (cả vàng cất trong Thủ Kho: bước làm rút ra trước, `with_cash/4`)
  def spare_gold(p), do: p.gold + bank(p) - @forge.gold_keep_per_level * p.level

  # ---------- Thủ Kho: cất / rút vàng (DECISIONS "Bot cất vàng vào Thủ Kho") ----------
  @bank Data.rules().bots.bank

  @doc "Vàng bot đang cất trong Thủ Kho."
  def bank(p), do: Storage.gold(p)

  @doc "Vàng bot mang theo khi đi luyện: `bank.carry_per_level` × cấp."
  def carry(p), do: @bank.carry_per_level * p.level

  @doc """
  Mang quá `bank.deposit_mult` × `carry/1` vàng: về Thủ Kho cất phần dư (giữ `carry/1`). Trả `{"wardrobe", lệnh}` hoặc nil.
  """
  def bank_job(p) do
    keep = carry(p)

    if p.gold > keep * @bank.deposit_mult,
      do: {"wardrobe", %{"act" => "gold_store", "n" => p.gold - keep}}
  end

  # việc cần vàng (`job`, cần `need` vàng trong túi; nil = chưa biết, rút hết): thiếu mà tủ còn thì về Thủ Kho rút trước
  defp with_cash(p, job, snap, need \\ nil) do
    b = bank(p)

    cond do
      b <= 0 ->
        do_job(p, job, snap)

      need == nil ->
        do_job(p, {"wardrobe", %{"act" => "gold_take", "n" => b}}, snap)

      p.gold < need ->
        do_job(p, {"wardrobe", %{"act" => "gold_take", "n" => min(b, need - p.gold)}}, snap)

      true ->
        do_job(p, job, snap)
    end
  end

  # `{vai NPC ở Làng hoặc nil, lệnh}`: đi tới NPC rồi gửi lệnh (nil: gửi ngay)
  defp do_job(_p, {nil, cmd}, _snap), do: cmd
  defp do_job(p, {role, cmd}, snap), do: at_village_npc(p, role, snap, fn -> cmd end)

  @doc """
  Bot đang có việc rèn (ép, pha dòng, ghép cánh…): tiến trình bot đo thời gian rèn liên tục để nghỉ rèn sau
  `forge.session_max_min` phút (DECISIONS "Bot rèn có giới hạn thời gian").
  """
  def forging?(p, opts \\ %{}) do
    spare = spare_gold(p)

    p[:battle] == nil and
      (wing_combine(p, spare) || line_combine(p, spare) || forge_job(p, opts)) != nil
  end

  @doc "Cấp tối đa, đủ điều kiện chuyển sinh (đã hạ chúa tể nếu cần, chưa chuyển sinh tối đa)."
  def rebirth_ready?(p) do
    p.level >= @max_level and (Map.get(p, :rebirths) || 0) < @bot_rebirths and
      need(p) == nil and Engine.rebirths_today(p) < @per_day
  end

  @doc """
  Việc rèn bot làm được bây giờ: `{vai NPC, lệnh}` hoặc nil. Thứ tự: ép món đang mặc cấp thấp nhất (bước có thể hỏng chỉ
  khi dư ngọc; +10 / +11 chỉ bot liều), thêm dòng Ngọc Sinh Mệnh, ghép / nâng cánh.
  """
  def forge_job(p, opts \\ %{}) do
    spare = spare_gold(p)

    # chưa có cánh: làm cánh trước (không thì Ngọc Ước Nguyện cứ bị dùng ép lại đồ mới mặc, không bao giờ đủ cho
    # món làm cánh); có cánh rồi thì ép đồ, cánh như thường rồi mới nâng cánh
    # món dự bị (`spare_job/3`) đi trước ép món đang mặc: món cũ +11 không giữ chỗ mãi (DECISIONS "Bot ép món dự bị,
    # để dành ngọc ghép cánh")
    cond do
      spare <= 0 ->
        nil

      p.equip[:wing] == nil ->
        make_chaos_job(p, spare) || wing_job(p, spare) || spare_job(p, spare, opts) ||
          upgrade_job(p, spare, opts) || life_job(p)

      true ->
        make_chaos_job(p, spare) || spare_job(p, spare, opts) || upgrade_job(p, spare, opts) ||
          life_job(p) || exc_job(p, spare) || luck_job(p, spare) || wing_job(p, spare) ||
          smith_job(p, spare)
    end
  end

  defp daring?(p, opts) do
    seed = opts[:seed] || 1

    rem(seed, @forge.daring_every) == 0 or tryhard?(seed) or
      (Map.get(p, :rebirths) || 0) >= @forge.chaos_from_rebirths
  end

  # ô đồ một món trong túi sẽ thay khi mặc (nhẫn: ô nhẫn yếu hơn)
  defp spare_slot(p, %{slot: "ring"}),
    do: Enum.min_by([:ring1, :ring2], &worth(p, Gear.item(p, p.equip[&1])))

  defp spare_slot(p, it), do: Engine.equip_slot(p, it)

  @doc """
  Món dự bị tốt nhất cho mỗi ô: `%{ô => món}`. Món trong túi mặc được, chỉ số gốc (`power/1`) ≥ (1 + `forge.spare_better`)
  × món đang mặc nhưng chưa hơn món đó kể cả cấp ép (hơn rồi thì bước mặc đồ đã thay); vũ khí phải cùng kiểu 1 tay / 2 tay
  với vũ khí đang cầm. Mỗi ô lấy món mạnh nhất kể cả cấp ép (món đang ép dở không bị bỏ khi rơi món gốc nhỉnh hơn).
  """
  def spares(p) do
    p
    |> Gear.bag()
    |> Enum.map(&Gear.resolve/1)
    |> Enum.filter(
      &(&1.slot in Engine.gear_slots() and not &1.locked and Engine.can_wear?(p, &1))
    )
    |> Enum.flat_map(fn it ->
      slot = spare_slot(p, it)
      cur = Gear.item(p, p.equip[slot])

      same_hand =
        slot != :weapon or cur == nil or Engine.two_handed?(it) == Engine.two_handed?(cur)

      if cur && same_hand && power(it) >= power(cur) * (1 + @forge.spare_better) &&
           worth(p, it) <= worth(p, cur),
         do: [{slot, it}],
         else: []
    end)
    |> Enum.group_by(&elem(&1, 0), &elem(&1, 1))
    |> Map.new(fn {slot, its} ->
      {slot, Enum.max_by(its, &{worth(p, &1), power(&1)})}
    end)
  end

  # ép món dự bị (Thợ Rèn; +10 / +11 ở Máy Hỗn Nguyên như món đang mặc: chỉ bot liều). Món thấp cấp ép nhất đi trước.
  defp spare_job(p, spare, opts) do
    daring = daring?(p, opts)

    p
    |> spares()
    |> Enum.flat_map(fn {_slot, it} ->
      lv = Engine.upgrade_level(p, it.uid)
      cost = Engine.upgrade_cost(it, lv)

      if cost && cost.gold <= spare &&
           has?(p, cost.items, if(cost.fail, do: @forge.spare, else: 0)) && risk_ok?(p, cost) &&
           (cost.at == "smith" or daring),
         do: [{lv, it.uid, cost.at}],
         else: []
    end)
    |> Enum.sort()
    |> case do
      [] -> nil
      [{_, uid, "smith"} | _] -> {"shop", %{"act" => "upgrade", "id" => uid, "confirm" => true}}
      [{_, uid, _} | _] -> {"chaos", %{"act" => "chaos_upgrade", "id" => uid, "confirm" => true}}
    end
  end

  # bước có thể hỏng về +0 (+7 trở lên): chỉ liều khi còn dư `forge.risk_reserve` Ngọc Ước Nguyện (ngoài số bước này
  # tốn) để ép lại từ đầu; không thì giữ +6, đưa các món khác lên +6 trước (DECISIONS "Bot chỉ liều ép khi dư ngọc")
  defp risk_ok?(_p, %{fail: nil}), do: true

  defp risk_ok?(p, cost) do
    need =
      Enum.find_value(cost.items, 0, fn {k, n} -> if to_string(k) == "jewel_bless", do: n end)

    Map.get(p.inv, "jewel_bless", 0) >= @forge.risk_reserve + need
  end

  # cánh đã đủ cấp ép để ghép lên bậc kế (`wing_job/2`): thôi ép, để dành ngọc cho công thức (ghép xong cánh mới về +0)
  defp wing_hold?(p, :wing) do
    id = p.equip[:wing]
    r = id && wing_recipe(wing_tier(p, id) + 1)
    r != nil and Engine.upgrade_level(p, id) >= r.gear.min_up
  end

  defp wing_hold?(_p, _slot), do: false

  defp has?(p, items, extra \\ 0),
    do: Enum.all?(items, fn {m, n} -> Map.get(p.inv, to_string(m), 0) >= n + extra end)

  defp upgrade_job(p, spare, opts) do
    daring = daring?(p, opts)
    held = p |> spares() |> Map.keys()

    p.equip
    |> Enum.reject(fn {slot, _} -> slot in held or wing_hold?(p, slot) end)
    |> Enum.flat_map(fn {slot, id} ->
      it = id && Gear.item(p, id)
      lv = if id, do: Engine.upgrade_level(p, id), else: 0
      cost = it && Engine.upgrade_cost(it, lv)

      ok =
        cost && cost.gold <= spare &&
          has?(p, cost.items, if(cost.fail, do: @forge.spare, else: 0)) && risk_ok?(p, cost) &&
          (cost.at == "smith" or daring)

      if ok, do: [{lv + focus_lead(slot), slot, cost.at}], else: []
    end)
    |> Enum.sort()
    |> case do
      [] ->
        nil

      [{_, slot, "smith"} | _] ->
        {"shop", %{"act" => "upgrade", "slot" => to_string(slot), "confirm" => true}}

      [{_, slot, _} | _] ->
        {"chaos", %{"act" => "chaos_upgrade", "slot" => to_string(slot), "confirm" => true}}
    end
  end

  # dồn ngọc vào món đáng giá (vũ khí, giáp, cánh, khiên: `forge.focus_slots`) trước: các ô khác chỉ ép khi kém món
  # đáng giá thấp nhất `forge.focus_lead` cấp (DECISIONS "Bot dùng ngọc khôn hơn")
  defp focus_lead(slot),
    do: if(to_string(slot) in @forge.focus_slots, do: 0, else: @forge.focus_lead)

  # Ngọc Sinh Mệnh (DECISIONS "Bot nâng đồ đủ kiểu"): mọi món đang mặc, món đáng giá (`life_slots`, rồi `focus_slots`)
  # trước, món ít dòng trước
  @worn ~w(weapon armor wing shield helm pants gloves boots ring1 ring2 pendant)
  @doc false
  def life_job(p) do
    if Map.get(p.inv, @life.jewel, 0) >= 1 do
      for {slot, i} <- Enum.with_index(@worn),
          id = p.equip[String.to_existing_atom(slot)],
          id != nil,
          g = (Gear.instance?(id) && Gear.find(p, id)) || %{},
          lines = g[:opt] || 0,
          lines < @life.max_lines do
        rank =
          if(slot in @forge.life_slots,
            do: 0,
            else: if(slot in @forge.focus_slots, do: 1, else: 2)
          )

        {rank, lines, i, slot}
      end
      |> Enum.min(fn -> nil end)
      |> then(fn
        nil -> nil
        {_, _, _, slot} -> {"shop", %{"act" => "life", "slot" => slot}}
      end)
    end
  end

  # Pha May mắn (DECISIONS "Bot nâng đồ đủ kiểu"): như Pha Excellent, món chưa có May mắn, ép từ min_up
  @doc false
  def luck_job(p, spare) do
    chaos_line_job(p, spare, Data.chaos("add_luck"), fn g, _it -> g[:luck] != true end)
  end

  # Ngọc Hỗn Nguyên từ 10 Quặng Mithril + 1 Vảy Cổ Long (luôn làm khi đủ: quặng hiếm, vảy chỉ dùng vào việc này)
  @doc false
  def make_chaos_job(p, spare) do
    r = Data.chaos("make_chaos")
    if r && r.gold <= spare && has?(p, r.items), do: {"chaos", %{"act" => "chaos", "id" => r.id}}
  end

  # Rèn đồ ở Thợ Rèn (nghề Rèn): đủ quặng, vàng, túi còn chỗ; giữ đủ Quặng Mithril làm Ngọc Hỗn Nguyên khi đã có Vảy Cổ
  # Long; vũ khí trước, rồi giáp, khiên
  @doc false
  def smith_job(p, spare) do
    costs = Data.rules().crafting.smith_costs
    mc = Data.chaos("make_chaos")

    keep =
      if mc && Map.get(p.inv, "dragon_scale", 0) > 0,
        do: Map.get(mc.items, :ore_rare, Map.get(mc.items, "ore_rare", 0)),
        else: 0

    if HacLong.Game.Crafting.smith_gold(p) <= spare and length(Gear.bag(p)) < Gear.max_bag(p) - 2 do
      Enum.find_value(~w(weapon armor shield), fn slot ->
        cost = costs[String.to_atom(slot)] || costs[slot]

        ok =
          cost &&
            Enum.all?(cost, fn {k, n} ->
              k = to_string(k)
              Map.get(p.inv, k, 0) >= n + if(k == "ore_rare", do: keep, else: 0)
            end)

        if ok, do: {"shop", %{"act" => "smith", "slot" => slot}}
      end)
    end
  end

  # Pha Excellent (DECISIONS "Bot pha Excellent"): món đang mặc ép từ min_up, còn thiếu dòng
  @doc false
  def exc_job(p, spare) do
    chaos_line_job(p, spare, Data.chaos("add_exc"), fn g, it ->
      length(g[:exc] || []) < length(Gear.exc_pool(it.slot))
    end)
  end

  # thêm dòng ở Máy Hỗn Nguyên (`r`: add_exc / add_luck) cho món đang mặc ép từ min_up thỏa `need?`: món đáng giá trước, ít
  # dòng Excellent trước; giữ Ngọc Hỗn Nguyên đủ ghép cánh kế tiếp.
  # Máy chỉ nhận món trong túi (`Chaos.gear_input`: "Tháo … ra trước đã"): đứng ở Lão Hỗn Nguyên thì tháo món ra, bước
  # kế tiếp `line_combine/2` pha, xong bước mặc đồ mặc lại. (Trước đây gửi thẳng món đang mặc: server từ chối mà không
  # tốn gì, việc này đứng trước chuyển sinh nên bot đứng ở Lão Hỗn Nguyên cả ngày.)
  defp chaos_line_job(p, spare, r, need?) do
    if line_ready?(p, spare, r) do
      r.gear.slots
      |> Enum.flat_map(fn slot ->
        for k <- [String.to_atom(slot), String.to_atom(slot <> "1"), String.to_atom(slot <> "2")],
            uid = p.equip[k],
            uid && Gear.instance?(uid),
            g = Gear.find(p, uid),
            it = Gear.resolve(g),
            g[:locked] != true,
            Engine.upgrade_level(p, uid) >= r.gear.min_up,
            need?.(g, it),
            do: {if(slot in @forge.focus_slots, do: 0, else: 1), length(g[:exc] || []), k}
      end)
      |> Enum.min(fn -> nil end)
      |> then(fn
        nil -> nil
        {_, _, k} -> {"chaos", %{"act" => "unequip", "slot" => to_string(k)}}
      end)
    end
  end

  # đủ nguyên liệu, vàng cho công thức thêm dòng `r`, vẫn giữ Ngọc Hỗn Nguyên đủ ghép cánh kế tiếp
  defp line_ready?(p, spare, r) do
    next = wing_recipe(wing_tier(p, p.equip[:wing]) + 1)

    keep =
      if next,
        do: Enum.find_value(next.items, 0, fn {k, n} -> to_string(k) == "jewel_chaos" && n end),
        else: 0

    r != nil and r.gold <= spare and has?(p, r.items) and
      Map.get(p.inv, "jewel_chaos", 0) >= keep + 1
  end

  @doc """
  Món bước mặc đồ sắp mặc lại vào ô đang trống (vừa tháo ra ở `chaos_line_job/4`), ép từ min_up, còn thiếu dòng: pha
  Excellent, rồi May mắn ở Máy Hỗn Nguyên khi đủ nguyên liệu. Không đủ / đủ dòng thì nil (bước mặc đồ mặc lại).
  """
  def line_combine(p, spare) do
    with %{"act" => "equip", "id" => uid} = eq <- better_gear(p),
         g when g != nil <- Gear.find(p, uid),
         false <- Gear.equipped?(p, uid),
         true <- g[:locked] != true,
         it = Gear.resolve(g),
         # ô sẽ mặc lại: vũ khí cầm tay trái (cầm 2 vũ khí) nằm ở ô khiên
         dest = if(eq["hand"] == "left", do: :shield, else: Engine.equip_slot(p, it)),
         true <- it.slot != "wing" and p.equip[dest] == nil do
      up = Engine.upgrade_level(p, uid)

      Enum.find_value(
        [
          {Data.chaos("add_exc"),
           fn -> length(g[:exc] || []) < length(Gear.exc_pool(it.slot)) end},
          {Data.chaos("add_luck"), fn -> g[:luck] != true end}
        ],
        fn {r, need?} ->
          if r && it.slot in r.gear.slots && up >= r.gear.min_up && need?.() &&
               line_ready?(p, spare, r),
             do: {"chaos", %{"act" => "chaos", "id" => r.id, "gear" => uid}}
        end
      )
    else
      _ -> nil
    end
  end

  defp wing_recipe(tier), do: Data.chaos("wing#{tier}")

  defp wing_tier(p, id), do: (id && (Gear.item(p, id) || %{})[:tier]) || 0

  # cánh trong túi (vừa tháo ra) đủ điều kiện công thức kế tiếp: ghép ngay ở Máy Hỗn Nguyên
  defp wing_combine(p, spare) do
    Enum.find_value(Gear.bag(p), fn g ->
      it = Gear.resolve(g)
      r = it.slot == "wing" && wing_recipe((it[:tier] || 0) + 1)

      if r && r.gold <= spare && has?(p, r.items) && it[:tier] == r.gear[:tier] &&
           Engine.upgrade_level(p, g.uid) >= r.gear.min_up && !g[:locked] do
        {"chaos", %{"act" => "chaos", "id" => r.id, "gear" => g.uid}}
      end
    end)
  end

  defp wing_job(p, spare) do
    worn = p.equip[:wing]
    r = wing_recipe(wing_tier(p, worn) + 1)
    ready = r != nil and r.gold <= spare and has?(p, r.items)

    cond do
      r == nil ->
        nil

      # chưa có cánh: ép sẵn món làm cánh lên +min_up (kể cả khi chưa đủ Ngọc Hỗn Nguyên / vàng để ghép)
      worn == nil ->
        first_wing(p, r, spare, ready)

      not ready ->
        nil

      # đang mặc cánh đủ cấp ép: tháo ra để ghép lên cấp (bước kế tiếp: `wing_combine/2`)
      worn && Engine.upgrade_level(p, worn) >= r.gear.min_up ->
        {nil, %{"act" => "unequip", "slot" => "wing"}}

      true ->
        nil
    end
  end

  # một món trong túi (vũ khí / giáp / khiên) ép tới +min_up rồi bỏ vào máy
  # món dự bị (`spares/1`) chỉ làm cánh khi không còn món nào khác
  defp first_wing(p, r, spare, ready) do
    held = p |> spares() |> Map.values() |> Enum.map(& &1.uid)

    bag =
      for g <- Gear.bag(p),
          !g[:locked],
          Gear.resolve(g).slot in r.gear.slots,
          do: {g.uid not in held, Engine.upgrade_level(p, g.uid), g.uid}

    case bag |> Enum.sort(:desc) |> Enum.map(&Tuple.delete_at(&1, 0)) do
      [{up, uid} | _] when up >= r.gear.min_up ->
        if ready, do: {"chaos", %{"act" => "chaos", "id" => r.id, "gear" => uid}}

      [{up, uid} | _] ->
        cost = Engine.upgrade_cost(Gear.item(p, uid), up)

        if cost && cost.at == "smith" && cost.gold <= spare && has?(p, cost.items),
          do: {"shop", %{"act" => "upgrade", "id" => uid, "confirm" => true}}

      [] ->
        nil
    end
  end

  # ---------- Sự kiện, thú cưng, tháp (DECISIONS "Bot chơi như người thật") ----------
  @play Data.rules().bots.play

  @doc """
  Sự kiện bot tham gia lúc rảnh: Quảng Trường Quỷ / Lâu Đài Máu đang mở, đủ cấp, chưa vào đợt này → có vé thì vào, không
  thì ghép vé từ mảnh ở Máy Hỗn Nguyên hoặc mua; Kalima: có Bản Đồ Thất Lạc thì vào, đủ 5 Dấu Ấn Kundun thì ghép bản đồ.
  Trả `{vai NPC, lệnh}`, `:heal` (sắp vào mà máu < `play.event_hp`: hồi máu trước, như người chơi) hoặc nil.
  """
  def event_job(p, d \\ nil) do
    d = d || Engine.derived(p)
    spare = spare_gold(p)

    job =
      sched_event(p, DevilSquare.view(p), "ds", "ds_ticket", spare) ||
        sched_event(p, BloodCastle.view(p), "bc", "bc_ticket", spare) ||
        kalima_job(p, spare)

    case job do
      {_, %{"act" => act}} = job ->
        if String.ends_with?(act, "_enter") and p.hp < d.maxHp * Data.rules().bots.play.event_hp,
          do: :heal,
          else: job

      nil ->
        nil
    end
  end

  defp sched_event(p, v, kind, recipe, spare) do
    r = Data.chaos(recipe)

    cond do
      not v.open or v.used or p.level < v.min_level -> nil
      v.tickets > 0 -> {"tower", %{"act" => kind <> "_enter"}}
      r.gold <= spare and has?(p, r.items) -> {"chaos", %{"act" => "chaos", "id" => recipe}}
      v.price <= spare -> {"tower", %{"act" => kind <> "_buy"}}
      true -> nil
    end
  end

  defp kalima_job(p, spare) do
    v = Kalima.view(p)
    r = Data.chaos("lost_map")

    cond do
      p.level < v.min_level -> nil
      v.maps > 0 -> {"tower", %{"act" => "kal_enter"}}
      r.gold <= spare and has?(p, r.items) -> {"chaos", %{"act" => "chaos", "id" => "lost_map"}}
      true -> nil
    end
  end

  # ---------- Hỗn Chiến Thành, Công Thành Chiến (DECISIONS "Bot vào Hỗn Chiến Thành, Công Thành Chiến") ----------

  @doc "Bản đồ `id` là Hỗn Chiến Thành (phòng nào cũng được) hoặc Thành Hắc Long (Công Thành Chiến)."
  def arena_map?(id),
    do:
      HacLong.ChaosCastle.map?(id) or id == HacLong.CastleSiege.map_id() or
        HacLong.Battlefield.map?(id)

  @doc """
  Việc ở Người Gác Tháp cho Hỗn Chiến Thành / Công Thành Chiến (`{"tower", lệnh}` hoặc nil):

  - Hỗn Chiến Thành đang cho vào, bot đủ cấp, được chọn lượt này (`cc_pick?/2`): có vé thì vào, không thì mua (vàng dư);
  - Công Thành Chiến đang đánh, bang bot được vào, đủ cấp: vào thành; chưa đánh, bot là bang chủ / phó bang, bang chưa
    đăng ký, không giữ thành, vàng dư đủ: đăng ký.
  """
  def arena_job(p) do
    spare = spare_gold(p)
    cc_job(p, spare) || siege_job(p, spare) || bf_job(p)
  end

  # Chiến trường bang (DECISIONS "Bot vào Chiến Trường"): bang mình đang đánh, đủ cấp → vào (đủ người thì server từ chối)
  defp bf_job(p) do
    g = p[:guild]
    m = @ev[:battlefield] == true && g && HacLong.Battlefield.live_for(g.id)

    if m && p.level >= HacLong.Battlefield.rules().min_level && p.pos.map != m.map &&
         HacLong.Battlefield.room?(m, m.side),
       do: {nil, %{"act" => "bf_enter"}}
  end

  defp arena_cost("cc_buy"), do: HacLong.ChaosCastle.rules().ticket_price
  defp arena_cost("cs_register"), do: HacLong.CastleSiege.rules().register_gold
  defp arena_cost(_), do: 0

  defp cc_job(p, spare) do
    v = @ev[:chaos_castle] && HacLong.ChaosCastle.view(p)

    cond do
      v == nil or v.phase != "entry" or v.inside or p.level < v.min_level -> nil
      not cc_pick?(p.name, v.starts_at) -> nil
      v.tickets > 0 -> {"tower", %{"act" => "cc_enter"}}
      v.price <= spare -> {"tower", %{"act" => "cc_buy"}}
      true -> nil
    end
  end

  @doc "Bot tên `name` có vào Hỗn Chiến Thành lượt bắt đầu lúc `starts_at` không (khoảng `events.chaos_castle.join` phần bot)."
  def cc_pick?(name, starts_at),
    do: :erlang.phash2({name, starts_at}, 1000) < round(@ev.chaos_castle.join * 1000)

  defp siege_job(p, spare) do
    g = p[:guild]
    v = @ev[:castle_siege] == true && g != nil && HacLong.CastleSiege.view(p)

    cond do
      !v ->
        nil

      v.phase == "fight" ->
        if v.can_enter and not v.inside and p.level >= v.min_level,
          do: {"tower", %{"act" => "cs_enter"}}

      v.staff and not v.mine_registered and not (v.owner != nil and v.owner.id == g.id) and
          v.register_gold <= spare ->
        {"tower", %{"act" => "cs_register"}}

      true ->
        nil
    end
  end

  @doc """
  Trong thành (`arena_map?/1`): chưa tới lúc đánh thì đứng chờ; máu thấp thì uống bình. Đang đánh:

  - Công Thành Chiến: Vương Miện trong tầm, chưa ai đánh, bang mình không giữ → đánh nó trước;
  - người đánh được (không phải mình, không được bảo vệ, không đang đồ sát, đủ cấp đồ sát; Công Thành Chiến: khác bang) trong tầm →
    `{:slay, uid}`;
  - Công Thành Chiến: Vương Miện còn đó, bang mình không giữ → đánh / đi tới nó; bang mình giữ → đi về phía người bang
    khác gần nhất (đứng giữ);
  - Hỗn Chiến Thành: đánh quái gần nhất, hết quái thì đi về phía người gần nhất.
  """
  def arena_play(p, d, snap, me) do
    if HacLong.Battlefield.map?(p.pos.map),
      do: bf_play(p, d, snap, me),
      else: castle_play(p, d, snap, me)
  end

  @doc """
  Bot ở Chiến Trường: chờ hồi sinh thì đứng; máu thấp uống bình; người bang địch trong tầm (không ở trại bang họ, không
  được bảo vệ) → đồ sát; khoảng `bots.battlefield.raid` phần bot (theo tên) đi phá Linh Thạch trại địch; còn lại đi
  chiếm / giữ trụ gần nhất chưa thuộc bang mình (giữ hết thì về trụ gần trại địch nhất).
  """
  def bf_play(p, d, snap, me) do
    m = HacLong.Battlefield.live_at(p.pos.map)
    side = m && p[:guild] && HacLong.Battlefield.side_of(m, p.guild.id)
    pot = p.hp < d.maxHp * 0.45 && Engine.best_potion(p, d.maxHp - p.hp)

    cond do
      side == nil or snap == nil -> nil
      HacLong.Battlefield.respawn_left(me) > 0 -> nil
      pot -> %{"act" => "use", "id" => pot}
      true -> bf_fight(p, snap, me, m, side)
    end
  end

  defp bf_fight(p, snap, me, m, side) do
    r = HacLong.Battlefield.rules()
    enemy = if side == "a", do: "b", else: "a"
    etag = m[String.to_existing_atom(enemy)].tag
    at = fn {x, y} -> max(abs(x - p.pos.x), abs(y - p.pos.y)) end
    min = Data.rules().slay.min_level
    map = Maps.get(p.pos.map)

    foes =
      snap.players
      |> Enum.filter(
        &(&1.id != me and &1[:tag] == etag and not &1.safe and &1.level >= min and
            not HacLong.Battlefield.in_camp?(enemy, &1.x, &1.y))
      )
      |> Enum.sort_by(&at.({&1.x, &1.y}))

    stone = Enum.find(snap.monsters, &(&1.id == m.stones[enemy] and not &1.busy))
    raider? = p.level >= @bf_raid_lv and bf_raider?(p, snap, m, side)

    pillar =
      m.pillars
      |> Enum.sort_by(fn x -> {x.owner == side, at.(List.to_tuple(x.at))} end)
      |> List.first()

    cond do
      foes != [] and at.({hd(foes).x, hd(foes).y}) <= Gear.reach(p) ->
        {:slay, hd(foes).id}

      raider? and stone && at.({stone.x, stone.y}) <= Gear.reach(p) ->
        engage_cmd({stone.x, stone.y})

      raider? and stone ->
        walk(p, map, around(map, {stone.x, stone.y}), snap) || wander(p)

      pillar ->
        {px, py} = List.to_tuple(pillar.at)

        if at.({px, py}) <= r.radius,
          do: nil,
          else:
            walk(p, map, ring(map, {px, py}, r.radius), snap) ||
              (foes != [] && walk(p, map, [{hd(foes).x, hd(foes).y}], snap)) || wander(p)

      true ->
        wander(p)
    end
  end

  # đi phá Linh Thạch: giữ đủ mọi trụ thì ai cũng đi; không thì `@bf_raid` phần người bang mình trong trận (ít nhất 1),
  # xếp theo tên + mã trận (mỗi trận một nhóm khác)
  defp bf_raider?(p, snap, m, side) do
    if Enum.all?(m.pillars, &(&1.owner == side)) do
      true
    else
      tag = m[String.to_existing_atom(side)].tag
      mine = Enum.filter(snap.players, &(&1[:tag] == tag))
      n = max(length(mine), 1)

      # đủ 3 người trở lên thì luôn có ít nhất 1 người đi phá; chọn trong những người đủ cấp
      k = if n >= 3, do: max(1, round(n * @bf_raid)), else: round(n * @bf_raid)

      able =
        mine
        |> Enum.filter(&((&1[:level] || 0) >= @bf_raid_lv))
        |> Enum.map(& &1.name)
        |> Enum.concat([p.name])
        |> Enum.uniq()
        |> Enum.sort_by(&:erlang.phash2({&1, m.id}))

      Enum.find_index(able, &(&1 == p.name)) < k
    end
  end

  # các ô đi được trong vòng `rad` quanh (x, y)
  defp ring(map, {x, y}, rad) do
    for dx <- -rad..rad,
        dy <- -rad..rad,
        {dx, dy} != {0, 0},
        plain?(map, {x + dx, y + dy}),
        do: {x + dx, y + dy}
  end

  defp castle_play(p, d, snap, me) do
    cc? = HacLong.ChaosCastle.map?(p.pos.map)
    on? = if cc?, do: HacLong.ChaosCastle.fighting?(), else: HacLong.CastleSiege.fighting?()
    pot = p.hp < d.maxHp * 0.45 && Engine.best_potion(p, d.maxHp - p.hp)

    cond do
      pot -> %{"act" => "use", "id" => pot}
      not on? or snap == nil -> nil
      true -> arena_fight(p, snap, me, cc?)
    end
  end

  @doc "Đang đánh trong thành (`cc?`: Hỗn Chiến Thành, không thì Công Thành Chiến): xem `arena_play/4`."
  def arena_fight(p, snap, me, cc?) do
    min = Data.rules().slay.min_level
    at = fn o -> max(abs(o.x - p.pos.x), abs(o.y - p.pos.y)) end
    tag = p[:guild] && p.guild[:tag]
    map = Maps.get(p.pos.map)

    foes =
      snap.players
      |> Enum.reject(
        &(&1.id == me or &1.safe or &1.level < min or &1[:duel] != nil or
            (not cc? and (tag == nil or &1[:tag] == tag)))
      )
      |> Enum.sort_by(at)

    near = Enum.map(Enum.take(foes, 3), &{&1.x, &1.y})
    crown = not cc? && crown_in_reach(p, snap)

    case foes do
      # Công Thành Chiến: Vương Miện trong tầm, bang mình chưa giữ → đánh nó trước (đồ sát nhau mãi thì không ai giữ)
      _ when is_tuple(crown) ->
        engage_cmd(crown)

      [o | _] when p.level >= min ->
        if at.(o) <= Gear.reach(p), do: {:slay, o.id}, else: arena_move(p, snap, map, near, cc?)

      _ ->
        arena_move(p, snap, map, near, cc?)
    end
  end

  # Vương Miện (bang mình không giữ; đang có người đánh thì vào đánh chung) trong tầm đánh: `{x, y}`, không thì nil
  defp crown_in_reach(p, snap) do
    s = HacLong.CastleSiege.status()
    mine? = s.holder != nil and p[:guild] != nil and s.holder.id == p.guild.id

    c =
      not mine? &&
        Enum.find(snap.monsters, &(&1.kind == HacLong.CastleSiege.crown_kind()))

    if c && max(abs(c.x - p.pos.x), abs(c.y - p.pos.y)) <= Gear.reach(p), do: {c.x, c.y}
  end

  # không ai trong tầm: Hỗn Chiến Thành đánh quái, Công Thành Chiến đánh Vương Miện (bang khác giữ / chưa ai giữ)
  defp arena_move(p, snap, map, near, true) do
    hunt(p, snap, fn _m, _map -> true end, false) ||
      (near != [] && walk(p, map, near, snap)) || wander(p)
  end

  defp arena_move(p, snap, map, near, false) do
    s = HacLong.CastleSiege.status()
    mine? = s.holder != nil and p[:guild] != nil and s.holder.id == p.guild.id
    crown = Enum.find(snap.monsters, &(&1.kind == HacLong.CastleSiege.crown_kind()))

    cond do
      crown && not mine? ->
        walk(p, map, [{crown.x, crown.y}], snap) || wander(p)

      near != [] ->
        walk(p, map, near, snap) || wander(p)

      true ->
        wander(p)
    end
  end

  # ---------- Săn Hắc Long (DECISIONS "Bot ưu tiên rèn đồ, săn Hắc Long") ----------
  @hac Data.rules().bots.hac
  @hac_pets HacLong.Game.DragonEgg.pets()
  @hac_parts [@dragon_pet, HacLong.Game.Kite.rules().bird.pet]

  @doc "Bot săn Hắc Long: từ `bots.hac.min_rebirths` lần chuyển sinh, chưa có Hắc Long / Hắc Long Chân Thân."
  def hac_seeker?(p) do
    (Map.get(p, :rebirths) || 0) >= @hac.min_rebirths and
      not Enum.any?(@hac_pets, &(&1 in (Map.get(p, :pets) || [])))
  end

  @doc "Thú bot săn Hắc Long cần dắt để lên cấp: Long Vương rồi Chim Lạc, con đã có mà chưa cấp tối đa; nil nếu không."
  def hac_lead(p) do
    if hac_seeker?(p) do
      owned = Map.get(p, :pets) || []
      Enum.find(@hac_parts, &(&1 in owned and Pets.level(p, &1) < Pets.max_level(&1)))
    end
  end

  @doc "Đủ Long Vương + Chim Lạc cấp tối đa: về Lão Hỗn Nguyên ghép Hắc Long (`{vai NPC, lệnh}` hoặc nil)."
  def hac_job(p) do
    if hac_seeker?(p) and HacLong.Game.DragonEgg.combine_missing(p) == [],
      do: {"chaos", %{"act" => "hac_combine"}}
  end

  @doc """
  Thú cưng như `HacLong.Game.Journey`: thú mạnh hơn hẳn (`Pets.power/3` > `play.pet_better` × thú mạnh nhất đang có)
  mà giá ≤ `play.pet_budget` vàng dư → mua ở cửa hàng / thuần phục; dắt con mạnh nhất; vàng dư > `play.feed_mult` × giá
  cho ăn và tới lượt (`opts.feed_due`: mỗi `play.feed_every_min` phút, tiến trình bot hẹn) → cho ăn. Trả `{vai NPC | nil, lệnh}` hoặc nil.
  """
  def pet_job(p, opts \\ %{}) do
    spare = spare_gold(p)
    owned = Map.get(p, :pets) || []
    best = Enum.max_by(owned, &Pets.power(p, &1), fn -> nil end)
    cur = Pets.power(p, best)
    budget = spare * @play.pet_budget

    shop =
      for pt <- Data.pets(),
          !pt[:rare],
          pt.id not in owned,
          pt.price <= budget,
          do: {"pet_buy", pt.id, pt.id}

    tame =
      for t <- Pets.tameable(p), t.price <= budget, do: {"pet_tame", t.id, "tame:" <> t.id}

    cand =
      (shop ++ tame)
      |> Enum.map(fn {act, id, pet} -> {act, id, Pets.power(p, pet, 1)} end)
      |> Enum.max_by(&elem(&1, 2), fn -> nil end)

    feed = Pets.feed_cost(p)

    # săn Hắc Long: dắt Long Vương / Chim Lạc chưa cấp tối đa thay con mạnh nhất, cho ăn rộng tay hơn
    lead = hac_lead(p)
    pick = lead || best
    mult = if lead != nil and lead == p[:pet], do: @hac.feed_mult, else: @play.feed_mult

    # ép đồ trước, nuôi thú sau (DECISIONS "Bot giữ vàng ép đồ"): còn việc rèn làm được bằng vàng dư thì chưa mua /
    # thuần / cho ăn (vẫn dắt con mạnh nhất)
    forge_first = forge_job(p, Map.delete(opts, :no_forge)) != nil

    cond do
      not forge_first and match?({_, _, pw} when pw > cur * @play.pet_better, cand) ->
        {act, id, _} = cand
        {"pets", %{"act" => act, "id" => id}}

      pick && pick != p[:pet] ->
        {nil, %{"act" => "pet_choose", "id" => pick}}

      # cho ăn từ từ như người thật: tiến trình bot hẹn giờ (`feed_due`, `play.feed_every_min`)
      not forge_first and feed && spare > feed * mult && Map.get(opts, :feed_due, true) ->
        {"pets", %{"act" => "pet_feed"}}

      true ->
        nil
    end
  end

  @doc """
  Leo Tháp Vô Tận lúc rảnh: từ cấp `play.tower_level`, tới lượt (`opts.tower_due`: tiến trình bot đặt mỗi
  `play.tower_every_min` phút) thì vào từ tầng bắt đầu cao nhất đã mở; máu chưa đầy thì hồi trước (`:heal`).
  """
  def tower_job(p, d, opts \\ %{}) do
    cond do
      not (opts[:tower_due] == true and p.level >= @play.tower_level) ->
        nil

      p.hp < d.maxHp * @play.tower_enter_hp ->
        :heal

      true ->
        floor = p |> Map.get(:tower_best, 0) |> Tower.starts() |> List.last()
        {"tower", %{"act" => "tower_enter", "floor" => floor}}
    end
  end

  @doc """
  Đang ở bản đồ riêng `tower` (Tháp, Quảng Trường, Lâu Đài, Kalima): còn quái thì tới con gần nhất đánh; hết quái thì
  lên cầu thang (Tháp, Quảng Trường); Lâu Đài / Kalima xong thì bước một bước để về Làng. Ra cổng `<` khi máu
  < `play.leave_hp` và hết bình, hoặc (Tháp) vừa xong một chặng 10 tầng / máu < `play.tower_hp` sau một tầng.
  """
  def tower_play(p, d, opts \\ %{})
  def tower_play(%{tower: nil} = p, _d, _opts), do: any_step(p)

  def tower_play(%{tower: t} = p, d, opts) do
    me = {p.pos.x, p.pos.y}
    low = p.hp < d.maxHp * @play.leave_hp and Engine.best_potion(p, d.maxHp - p.hp) == nil
    done = (t[:bc] && t.bc.done) || (t[:kal] && t.kal.done)
    plain? = t[:ds] == nil and t[:bc] == nil and t[:kal] == nil

    # mọi con là đích: quái chắn đường thì con chắn đó cũng là đích, luôn có đường
    targets = t.monsters |> Enum.sort_by(&dist(me, {&1.x, &1.y})) |> Enum.map(&{&1.x, &1.y})

    cond do
      done ->
        any_step(p)

      low ->
        tower_walk(p, [List.to_tuple(t.exit)])

      # vừa lên qua hết một chặng 10 tầng (đang ở tầng 11, 21… mà không phải tầng vào lượt này): ra cổng. Tầng 10 xong
      # thì lên cầu thang trước: kỷ lục `tower_best` chỉ ghi khi lên cầu thang (trước đây ra cổng ngay ở tầng 10 nên kỷ
      # lục mãi là 9, lần sau lại vào từ tầng 1 — bot "kẹt tầng 9")
      plain? and rem(t.floor, 10) == 1 and t.floor > (opts[:tower_from] || t.floor) ->
        tower_walk(p, [List.to_tuple(t.exit)])

      targets != [] ->
        tower_walk(p, targets)

      plain? and p.hp < d.maxHp * @play.tower_hp ->
        tower_walk(p, [List.to_tuple(t.exit)])

      t[:ds] != nil or plain? ->
        tower_walk(p, [List.to_tuple(t.stairs)])

      # Lâu Đài / Kalima chưa xong mà hết quái (trùm sắp hiện): đi qua lại chậm chờ (trước đây đứng im không gửi lệnh
      # gì, mà server chỉ xét hết giờ / phòng đã đóng khi bước đi, nên bot kẹt mãi trong tháp, vd. sau khi khởi động lại)
      true ->
        idle_step(p)
    end
  end

  @doc false
  # bước sang ô trống "." kế bên (không bước vào cổng / cầu thang), đánh dấu `wait` để tiến trình bot hỏi lại chậm
  def idle_step(%{tower: t} = p) when is_map(t) do
    Enum.find_value(["up", "down", "left", "right"], fn dir ->
      {dx, dy} = @dirs[dir]

      if tower_tile(t, {p.pos.x + dx, p.pos.y + dy}) == ".",
        do: %{"act" => "move", "dir" => dir, "wait" => true}
    end) || Map.put(any_step(p), "wait", true)
  end

  def idle_step(p), do: Map.put(any_step(p), "wait", true)

  # bước một ô bất kỳ (Lâu Đài / Kalima xong, lượt đã hết: bước nào cũng về Làng)
  defp any_step(p) do
    Enum.find_value(["up", "down", "left", "right"], fn dir ->
      {dx, dy} = @dirs[dir]
      t = p[:tower]

      if t == nil or tower_tile(t, {p.pos.x + dx, p.pos.y + dy}) in [".", ">", "<"],
        do: %{"act" => "move", "dir" => dir}
    end) || %{"act" => "move", "dir" => "up"}
  end

  defp tower_tile(t, {x, y}), do: t.tiles |> Enum.at(y, "") |> String.at(x)

  # đường đi trên tầng (ô "." đi được; cầu thang, quái chỉ là đích)
  defp tower_walk(%{tower: t} = p, goals) do
    goals = MapSet.new(goals)
    blocked = t.monsters |> MapSet.new(&{&1.x, &1.y}) |> MapSet.difference(goals)
    free? = fn pos -> tower_tile(t, pos) == "." end

    case first_step(free?, {p.pos.x, p.pos.y}, goals, blocked) do
      # không có đường (quái chắn hết lối…): đi qua lại chờ, không đứng im
      nil -> idle_step(p)
      dir -> %{"act" => "move", "dir" => dir}
    end
  end

  # Chúa tể vùng chuyển sinh (DECISIONS "Bot cuối game", "Bỏ bản đồ chuyển sinh"): cấp tối đa mà cần hạ chúa tể trước lần
  # chuyển sinh tới thì tới phòng trùm có chúa tể đó (`CsScale.lord_room/1`); phòng đang tránh (gục nhiều) thì luyện bản
  # đồ thường như mọi lúc (quái bản đồ thường mạnh theo chuyển sinh của bot).
  @doc false
  def realm_target(p, avoid \\ []) do
    with true <- p.level >= @max_level,
         %{realm: k} <- need(p),
         room when is_binary(room) <- HacLong.Game.CsScale.lord_room(k),
         false <- room in avoid do
      room
    else
      _ -> nil
    end
  end

  # ---------- Sức thật so với bãi ----------
  @doc """
  Bot đánh nổi bãi `map` không. Trước đây xét vùng chuyển sinh (DECISIONS "Bot chọn bãi theo sức thật"); nay không còn
  bản đồ chuyển sinh, quái bản đồ thường mạnh theo chuyển sinh của chính bot (DECISIONS "Bỏ bản đồ chuyển sinh"): luôn đánh
  nổi, chọn theo cấp.
  """
  def fit?(_p, _map), do: true

  # khóa "cả vùng" trong danh sách tránh (`note_death/3`)
  defp realm_key(r), do: "realm:#{r}"

  # ---------- Chết nhiều ở một chỗ: tạm tránh ----------
  @avoid Data.rules().bots.play.avoid

  @doc """
  Ghi một lần gục ở bản đồ `map` (lúc `now`, ms) vào `%{fails: %{bản_đồ => [mốc]}, avoid: %{bản_đồ => tới_mốc}}`:
  gục `play.avoid.deaths` lần trong `window_min` phút ở cùng một chỗ (phòng trùm đánh không lại, bản đồ quá mạnh) thì
  tránh chỗ đó `hours` giờ (DECISIONS "Bot cuối game").
  """
  def note_death(st, map, now) do
    # gục nhiều lần bất kể ở đâu (khóa `:any`): bot đang quá sức → tạm luyện bản đồ thấp hơn (`target_map/3`,
    # DECISIONS "Bot giữ vàng ép đồ")
    st = st |> note_one(map, now) |> note_one(:any, now)

    # gục rải rác ở nhiều bản đồ của cùng một vùng chuyển sinh cũng tính (trước đây mỗi bản đồ đếm riêng, bot chết khắp
    # vùng 1–4 mà không lần nào đủ 3 lần ở một bản đồ)
    case map && Maps.get(map) do
      %{realm: r} when r != nil -> note_one(st, realm_key(r), now)
      _ -> st
    end
  end

  defp note_one(st, map, now) do
    win = @avoid.window_min * 60_000
    recent = [now | Enum.filter(Map.get(st.fails, map, []), &(now - &1 < win))]

    if length(recent) >= @avoid.deaths,
      do: %{
        st
        | fails: Map.delete(st.fails, map),
          avoid: Map.put(st.avoid, map, now + round(@avoid.hours * 3_600_000))
      },
      else: %{st | fails: Map.put(st.fails, map, recent)}
  end

  @doc "Các bản đồ đang tránh lúc `now`."
  def avoiding(st, now), do: for({m, t} <- st.avoid, m != :any, now < t, do: m)

  @doc "Đang quá sức lúc `now`: gục `play.avoid.deaths` lần trong `window_min` phút ở bất cứ đâu, trong `hours` giờ sau đó."
  def struggling?(st, now), do: now < Map.get(st.avoid, :any, 0)

  # ---------- Dọn túi ----------
  @sell Data.rules().bots.sell
  @gear_bag Data.rules().loot.gear_bag

  @doc """
  Túi trang bị gần đầy (≥ `bots.sell.full_at` món) thì về Làng bán đồ thừa ở Thợ Rèn; đang ở Làng thì bán tiếp tới khi
  còn `down_to` món. Đồ thừa: chưa khóa, không Excellent / May mắn / đồ Thần, không phải cánh, và: chưa ép mà mặc không được (lớp
  khác), không hơn món đang mặc ở ô đó, hoặc kém món dự bị tốt nhất cùng ô (`spares/1`); đã ép mà chỉ số gốc lẫn sức
  kể cả cấp ép đều kém món đang mặc (đồ cũ thay bằng món dự bị). Chưa có cánh thì giữ một món làm cánh (`first_wing/4`).
  """
  def sell_job(p) do
    bag = Gear.bag(p)
    n = length(bag)
    village? = p.pos.map == "village"

    if n >= min(@sell.full_at, @gear_bag) or (village? and n > @sell.down_to) do
      keep = wing_material(p, bag)
      sp = spares(p)

      Enum.find_value(bag, fn g ->
        it = Gear.resolve(g)
        if g.uid != keep and junk?(p, it, sp), do: {"shop", %{"act" => "sell", "id" => g.uid}}
      end)
    end
  end

  defp junk?(p, it, sp) do
    plain =
      not it.locked and not it.stored and it.slot != "wing" and not it.excellent and not it.luck and
        not it.anc

    up = Engine.upgrade_level(p, it.uid)
    cur = it.slot in Engine.gear_slots() && Gear.item(p, p.equip[spare_slot(p, it)])

    cond do
      not plain -> false
      not Engine.can_wear?(p, it) -> up == 0
      it.slot not in Engine.gear_slots() -> false
      # đồ cũ đã ép (vd thay bằng món dự bị): bán khi chỉ số gốc thấp hơn và không hơn kể cả cấp ép
      up > 0 -> power(it) < power(cur) and worth(p, it) < worth(p, cur)
      power(it) <= power(cur) -> true
      # món dự bị kém hơn món dự bị tốt nhất cùng ô (`spares/1`)
      true -> spare_extra?(p, it, sp)
    end
  end

  defp spare_extra?(p, it, sp) do
    best = Map.get(sp, spare_slot(p, it))
    best != nil and best.uid != it.uid
  end

  # món giữ lại để ghép cánh đầu tiên (như `first_wing/4`: món ép cao nhất trong các ô của công thức)
  defp wing_material(p, bag) do
    r = p.equip[:wing] == nil && wing_recipe(1)

    if r do
      held = p |> spares() |> Map.values() |> Enum.map(& &1.uid)

      bag
      |> Enum.filter(&(!&1[:locked] and Gear.resolve(&1).slot in r.gear.slots))
      |> Enum.max_by(&{&1.uid not in held, Engine.upgrade_level(p, &1.uid), &1.uid}, fn -> nil end)
      |> then(&(&1 && &1.uid))
    end
  end

  # ---------- Trận đánh ----------

  @doc """
  Lệnh trong trận: máu < `hp` (tỉ lệ máu tối đa) và có bình → uống; chưa có kỹ năng dùng được và MP < `mp` → uống
  mana; kỹ năng mạnh nhất (cuối bộ kỹ năng) đang sẵn → dùng; còn lại đánh thường. Tự đánh (Phase 4) dùng chung.
  """
  def fight(p, hp \\ 0.35, mp_pct \\ 0.3, mode \\ nil) do
    d = Engine.derived(p)
    mp = Map.get(p, :mp) || 0

    ready = p |> fight_skills(mode) |> Enum.filter(&(Engine.cooldown(p, &1.id) == 0))
    skill = Enum.find(ready, &(mp >= Engine.skill_mp(p, &1)))

    # hết MP cho kỹ năng đã hồi chiêu (lớp ít MP với kỹ năng tháp tốn nhiều) thì cũng uống bình mana
    starved? = ready != [] and d.maxMp >= Enum.min(Enum.map(ready, &Engine.skill_mp(p, &1)))

    cond do
      # đánh người: bình còn được uống (giới hạn số bình / lượt chờ), không thì đánh tiếp thay vì đứng im
      p.hp < d.maxHp * hp and Engine.best_potion(p, d.maxHp - p.hp) != nil and
          Engine.potion_ready?(p) ->
        %{"act" => "potion"}

      skill == nil and (mp < d.maxMp * mp_pct or starved?) and Engine.best_mana(p, d.maxMp - mp) &&
          Engine.mana_ready?(p) ->
        %{"act" => "mana"}

      skill ->
        %{"act" => "skill", "skill" => skill.id}

      true ->
        %{"act" => "attack"}
    end
  end

  # bot (mode nil): kỹ năng mạnh nhất trước. Tự đánh: "all" kỹ năng buff trước rồi mạnh nhất, "basic" không dùng,
  # "boss" chỉ khi quái là trùm / tinh anh / quái vàng / quái Bóng Đêm
  defp fight_skills(p, nil), do: p |> Engine.skills() |> Enum.reverse()
  defp fight_skills(_p, "basic"), do: []

  defp fight_skills(p, "boss") do
    m = (p.battle || %{})[:monster] || %{}

    if m[:boss] || m[:elite] || m[:golden] || m[:rare] || m[:world],
      do: fight_skills(p, "all"),
      else: []
  end

  defp fight_skills(p, _all) do
    {buffs, rest} = p |> Engine.skills() |> Enum.reverse() |> Enum.split_with(&buff?/1)
    buffs ++ rest
  end

  @buff_effects ~w(war_cry guard shadow_step)
  defp buff?(k), do: k[:buff] != nil or k[:effect] in @buff_effects

  @doc """
  Bộ kỹ năng bot mang vào trận (tối đa `loadout`, chỉ kỹ năng tốn không quá MP tối đa): luôn giữ một kỹ năng hồi máu /
  hút máu mạnh nhất nếu có, còn lại là các kỹ năng hệ số cao nhất (kỹ năng lớp không có hệ số tính 1).
  Trả danh sách id xếp yếu → mạnh (`fight/1` dùng từ cuối lên).
  """
  def loadout(p, n) do
    # bỏ kỹ năng tốn hơn MP tối đa (không bao giờ dùng được)
    max_mp = Engine.derived(p).maxMp
    avail = Enum.filter(Engine.available_skills(p), &(Engine.skill_mp(p, &1) <= max_mp))
    sustain = avail |> Enum.filter(&sustain?/1) |> Enum.max_by(&skill_power/1, fn -> nil end)
    rest = avail |> Enum.reject(&(&1 == sustain)) |> Enum.sort_by(&skill_power/1, :desc)
    picked = if sustain, do: [sustain | Enum.take(rest, n - 1)], else: Enum.take(rest, n)
    picked |> Enum.sort_by(&skill_power/1) |> Enum.map(& &1.id)
  end

  @tower_loadout Data.rules().tower_skills.loadout

  @doc """
  Kỹ năng (DECISIONS "Bot leo Tháp, đột phá, bộ kỹ năng"): kỹ năng đang mang đủ điểm thông thạo mà kẹt ở mốc đột phá
  (`RULES.skill_mastery.break`) thì đột phá — có Bí Kíp dùng Bí Kíp, không thì Ngọc Tâm Linh khi còn dư `forge.spare`
  viên; bộ kỹ năng khác `loadout/2` (vd vừa mở kỹ năng Tháp) thì đổi. Trả `{nil, lệnh}` hoặc nil.
  """
  def skill_job(p) do
    break_job(p) || set_job(p)
  end

  defp break_job(p) do
    r = Mastery.rules()

    p
    |> Engine.skills()
    |> Enum.sort_by(&skill_power/1, :desc)
    |> Enum.find_value(fn k ->
      e = Mastery.entry(p, k.id)
      cost = Mastery.break_cost(e.lv + 1)

      pay =
        cond do
          cost == nil or e.xp < Mastery.need(e.lv + 1) -> nil
          Map.get(p.inv, r.item, 0) >= cost.cost -> "item"
          Map.get(p.inv, r.alt_item, 0) >= cost.alt + @forge.spare -> "alt"
          true -> nil
        end

      if pay, do: {nil, %{"act" => "skill_break", "skill" => k.id, "pay" => pay}}
    end)
  end

  defp set_job(p) do
    ids = loadout(p, @tower_loadout)
    cur = p |> Engine.skills() |> Enum.map(& &1.id)
    if ids != [] and ids != cur, do: {nil, %{"act" => "skill_set", "ids" => ids}}
  end

  defp sustain?(k), do: k[:effect] == "holy" or (k[:heal] || 0) > 0 or (k[:drain] || 0) > 0
  defp skill_power(k), do: k[:mult] || 1

  # ---------- Đồ đạc, hồi máu ----------

  # món trong túi đồ hiếm mạnh hơn món đang mặc cùng loại (vũ khí theo tấn công, giáp / khiên theo phòng thủ;
  # vũ khí 2 tay so với vũ khí + khiên đang cầm; lớp cầm 2 vũ khí: vũ khí 1 tay ở tay trái so với khiên / vũ khí
  # tay trái đang cầm). Trả lệnh `equip` hoặc nil.
  defp better_gear(p), do: better_wing(p) || better_armor(p)

  # cánh trong túi (ghép xong ở Máy Hỗn Nguyên, nhặt được) hơn cánh đang mặc: bậc cao hơn, cùng bậc thì ép cao hơn.
  # Trước đây chỉ xét `Engine.gear_slots/0` (không có cánh) nên bot ghép cánh xong để trong túi, rồi lại ghép tiếp.
  defp better_wing(p) do
    rank = fn uid -> {wing_tier(p, uid), Engine.upgrade_level(p, uid)} end
    worn = p.equip[:wing]

    p
    |> Gear.bag()
    |> Enum.filter(fn g ->
      it = Gear.resolve(g)
      it.slot == "wing" and Engine.can_wear?(p, it)
    end)
    |> Enum.max_by(&rank.(&1.uid), fn -> nil end)
    |> then(fn g -> if g && (worn == nil or rank.(g.uid) > rank.(worn)), do: equip(g) end)
  end

  defp better_armor(p) do
    weapon = Gear.item(p, p.equip.weapon)
    left = Gear.item(p, p.equip.shield)
    k = Engine.dual_rules().mult

    p
    |> Gear.bag()
    |> Enum.map(&Gear.resolve/1)
    |> Enum.filter(&(&1.slot in Engine.gear_slots() and Engine.can_wear?(p, &1)))
    |> Enum.find_value(fn it ->
      slot = Engine.equip_slot(p, it)
      cur = Gear.item(p, p.equip[slot])

      left_power =
        if left && left.slot == "weapon", do: worth(p, left) * k, else: worth(p, left)

      cond do
        # vũ khí 2 tay không cầm khiên (B-41)
        slot == :shield and Engine.two_handed?(weapon) ->
          nil

        # vũ khí 2 tay thay 1 tay: phải hơn cả vũ khí lẫn tay trái đang cầm
        slot == :weapon and Engine.two_handed?(it) ->
          if worth(p, it) > worth(p, cur) + left_power, do: equip(it)

        slot == :weapon and worth(p, it) > worth(p, cur) ->
          equip(it)

        # cầm 2 vũ khí (B-42): vũ khí 1 tay vào tay trái nếu hơn khiên / vũ khí tay trái
        slot == :weapon and Engine.dual_class?(p.cls) and weapon && not Engine.two_handed?(weapon) and
          Engine.dual_pair?(weapon, it) and worth(p, it) * k > left_power ->
          equip(it, "left")

        slot != :weapon and worth(p, it) > worth(p, cur) and
            not (slot == :shield and left != nil and left.slot == "weapon") ->
          equip(it)

        true ->
          nil
      end
    end)
  end

  defp equip(it, hand \\ nil),
    do:
      %{"act" => "equip", "id" => it.uid}
      |> then(&if(hand, do: Map.put(&1, "hand", hand), else: &1))

  @doc """
  Sức mạnh thô một món đồ (tấn công + phòng thủ + dòng cộng thêm + dòng Excellent, mỗi dòng Excellent bằng
  `bots.forge.exc_line_worth` dòng cộng thêm, May mắn bằng 1 dòng), để so với món đang mặc.
  """
  def power(nil), do: 0

  def power(it),
    do:
      (it[:atk] || 0) + (it[:def] || 0) +
        ((it[:opt] || 0) + length(it[:exc] || []) * @forge.exc_line_worth +
           if(it[:luck] == true, do: 1, else: 0)) * Engine.line_value(it)

  # sức mạnh kể cả cấp ép (DECISIONS "Bot dùng ngọc khôn hơn"): món +5 không bị thay bằng món +0 nhỉnh hơn chút,
  # trước đây mất trắng 5 Ngọc Ước Nguyện mỗi lần thay đồ
  defp worth(_p, nil), do: 0
  defp worth(p, it), do: power(it) + Engine.upgrade_bonus(p, it.uid)

  # hết bình: đủ vàng thì nghỉ trọ ở Làng, không thì uống giếng giữa Làng (miễn phí)
  defp heal(p, _d, snap) do
    if p.gold >= Engine.rest_cost(p) * @shop.inn_gold_mult and village_npc("inn"),
      do: at_village_npc(p, "inn", snap, fn -> %{"act" => "rest"} end),
      else: go_fountain(p, snap)
  end

  # ---------- Mua bình (Phase 5, B-32) ----------

  @doc """
  Bình cần mua: `[{id, số}]`. Còn ít hơn `RULES.bots.potion_min` bình máu thì mua tới `potion_buy` (bình mana tương
  tự, chỉ lớp có MP); chỉ tính khi mua được ít nhất mức tối thiểu với số vàng đang có.
  """
  def restock(p) do
    d = Engine.derived(p)

    kinds =
      [{@hp_ids, d.maxHp, @shop.potion_min, @shop.potion_buy}] ++
        if d.maxMp > 0, do: [{@mp_ids, d.maxMp, @shop.mana_min, @shop.mana_buy}], else: []

    {need, _gold} =
      Enum.reduce(kinds, {[], p.gold}, fn {ids, max, min, buy}, {acc, gold} ->
        have = Enum.sum(Enum.map(useful(p, ids, max), &Map.get(p.inv, &1, 0)))

        with true <- have < min,
             id when id != nil <- pick_potion(p, ids, max, gold, min),
             n = min(buy - have, div(gold, Engine.price(p, id))),
             true <- n >= min - have do
          {acc ++ [{id, n}], gold - n * Engine.price(p, id)}
        else
          _ -> {acc, gold}
        end
      end)

    need
  end

  # Bình hồi số cố định (DECISIONS "Bình máu / mana hồi số"): chỉ đếm loại còn hồi được ≥ `potion_heal_min` máu (MP)
  # tối đa (trong các loại mua được ở cấp này); bình nhỏ nhặt từ đầu game không đủ dùng cuối game. Không loại nào đủ
  # (đầu game): đếm hết.
  defp useful(p, ids, max) do
    ok? = fn id ->
      Engine.buy_level_ok?(p, Data.item(id)) and
        elem(Engine.potion_amount(p, id), 1) >= max * @shop.potion_heal_min
    end

    case Enum.filter(ids, ok?) do
      [] -> ids
      ok -> ok
    end
  end

  # rẻ nhất mà hồi được ≥ `potion_heal_min` máu (MP) tối đa; không có thì loại mạnh nhất mua được `min` bình
  defp pick_potion(p, ids, max, gold, min) do
    ok =
      Enum.filter(ids, fn id ->
        it = Data.item(id)

        (it[:level] || 0) <= p.level and Engine.buy_level_ok?(p, it) and
          gold >= Engine.price(p, id) * min
      end)

    Enum.find(ok, &(elem(Engine.potion_amount(p, &1), 1) >= max * @shop.potion_heal_min)) ||
      List.last(ok)
  end

  defp shop(p, [{id, n} | _], snap),
    do: at_village_npc(p, "herbalist", snap, fn -> %{"act" => "buy", "id" => id, "n" => n} end)

  defp village_npc(role), do: Enum.find(Maps.get("village").npcs, &(&1.role == role))

  # tới NPC `role` ở Làng; đứng cạnh rồi thì ra lệnh `then`
  defp at_village_npc(%{pos: %{map: "village", x: x, y: y}} = p, role, snap, then) do
    %{at: {nx, ny}} = village_npc(role)

    if abs(nx - x) + abs(ny - y) == 1,
      do: then.(),
      else: walk(p, Maps.get("village"), [{nx, ny}], snap)
  end

  defp at_village_npc(p, _role, _snap, _then), do: go_to(p, "village")

  # giếng ở Làng (ô "F"; Nhà đã bỏ, DECISIONS "Bỏ Nhà: Thủ Kho ở Làng")
  defp go_fountain(%{pos: %{map: "village"}} = p, snap) do
    map = Maps.get("village")

    fountain =
      for {row, y} <- Enum.with_index(rows(map)), {"F", x} <- Enum.with_index(row), do: {x, y}

    walk(p, map, fountain, snap)
  end

  defp go_fountain(p, _snap), do: go_to(p, "village")

  # ---------- Chọn nơi luyện, di chuyển ----------

  @doc """
  Bản đồ luyện cho `p`: có quái, cấp quái thấp nhất ≤ cấp mình, cao nhất ≤ cấp mình + 2 (bản đồ phụ gộp có 4 mức cấp,
  DECISIONS "Gộp bản đồ phụ: 2 bản mỗi nhóm"); trong 3 bản đồ
  cấp cao nhất thì mỗi bot (`seed`) chọn một cái để các bot không dồn về một chỗ. Vùng tự do (quái theo cấp người đánh:
  cấp mình −2 / 0 / +2, DECISIONS "Vùng tự do: quái theo cấp người đánh") hợp mọi cấp: thêm một vùng (theo `seed`) vào
  danh sách như bản đồ quái cấp mình − 2 … cấp mình.
  """
  def target_map(p, seed \\ 0, struggle \\ false)

  # quá sức (gục `play.avoid.deaths` lần trong `window_min` phút ở bất cứ đâu): bỏ vùng tự do (quái theo cấp mình), luyện
  # bản đồ thường có quái thấp hơn mình ít nhất `play.struggle_gap` cấp để giữ vàng ép đồ (DECISIONS "Bot giữ vàng ép đồ")
  def target_map(p, seed, true) do
    gap = Map.get(@play, :struggle_gap, 5)

    safe =
      for id <- Maps.ids(),
          m = Maps.get(id),
          not m.private and id != "tower" and m.spawns != [] and m.secret == nil and
            not is_integer(m[:endgame]),
          reachable?(p, m),
          lo = World.min_level(m),
          lo != nil and lo <= p.level,
          hi = max_level(m),
          hi <= p.level - gap,
          do: {hi, lo, id}

    case Enum.sort(safe, :desc) do
      [] -> target_map(p, seed, false)
      best -> best |> Enum.at(rem(seed, min(3, length(best)))) |> elem(2)
    end
  end

  def target_map(p, seed, false) do
    candidates =
      for id <- Maps.ids(),
          m = Maps.get(id),
          not m.private and id != "tower" and m.spawns != [] and m.secret == nil,
          reachable?(p, m),
          lo = World.min_level(m),
          lo != nil and lo <= p.level,
          hi = max_level(m),
          hi <= p.level + 2,
          do: {hi, lo, id}

    free = for id <- Maps.ids(), m = Maps.get(id), is_integer(m[:endgame]), do: id
    spread = CsScale.rules().free_spread
    top = candidates |> Enum.map(&elem(&1, 0)) |> Enum.max(fn -> 0 end)

    candidates =
      cond do
        free == [] ->
          candidates

        # cấp tối đa 100 (DECISIONS "Cấp tối đa 100"): quá cấp quái bản đồ thường (quái cao nhất ≤ 50) thì chỉ vùng tự do
        # (quái theo cấp mình), không thì quái thấp hơn quá `RULES.xp.penalty.from` cấp bị phạt kinh nghiệm; mỗi bot
        # (`seed`) một bản đồ để không dồn về một chỗ
        p.level - top > spread ->
          [{p.level, p.level - spread, Enum.at(free, rem(seed, length(free)))}]

        true ->
          [
            {p.level, p.level - spread, Enum.at(free, rem(div(seed, 3), length(free)))}
            | candidates
          ]
      end

    case Enum.sort(candidates, :desc) do
      [] -> "forest_1"
      best -> best |> Enum.at(rem(seed, min(3, length(best)))) |> elem(2)
    end
  end

  defp max_level(%{side: true} = m),
    do: m.spawns |> Enum.map(&Data.side_monster(&1.monster).level) |> Enum.max()

  defp max_level(m) do
    z = Data.zone(m.zone)
    kinds = Enum.map(m.spawns, & &1.monster)
    z.monsters |> Enum.filter(&(&1.id in kinds)) |> Enum.map(& &1.level) |> Enum.max(fn -> 99 end)
  end

  # tới được: bản đồ vùng đã mở, bản đồ phụ đã tới hoặc có đường cổng từ Làng qua các vùng đã mở
  defp reachable?(p, %{side: true, id: id}) do
    id in (Map.get(p, :visited) || []) or next_portal(p, "village", id) != nil
  end

  defp reachable?(p, %{zone: zi}) when is_integer(zi), do: Engine.zone_unlocked?(p, zi)
  defp reachable?(_p, _m), do: true

  defp roam(p, snap, opts) do
    {seed, avoid} = {opts[:seed] || 0, opts[:avoid] || []}
    here = p.pos.map
    realm = realm_target(p, avoid)
    inv = !realm && invasion_map(p, opts[:invasion])
    boss = boss_room(p, avoid)
    target = boss || realm || inv || target_map(p, seed, opts[:struggle] == true)

    cond do
      here != target ->
        go_to(p, target)

      # trùm vùng / chúa tể (đứng cuối bản đồ 2 của vùng, DECISIONS "Bỏ phòng trùm"; người chuyển sinh gặp chúa tể):
      # đánh trùm, trùm chưa hồi sinh thì đánh quái thường chờ
      boss || realm ->
        hunt_boss(p, snap) || hunt(p, snap)

      # Golden Invasion: quái vàng trước; xâm lăng Rồng Đỏ / Phù Thủy Trắng: quái xâm lăng trước
      inv == here ->
        hunt(p, snap, fn m, _map -> event_mob?(m, p) end, false) || hunt(p, snap)

      true ->
        hunt(p, snap)
    end
  end

  # tới bản đồ `target`: dịch chuyển nếu được và đủ vàng (giữ lại ít nhất gấp đôi giá), không thì đi bộ qua cổng
  defp go_to(p, target) do
    map = Maps.get(target)
    cost = World.travel_cost(map)

    if World.can_travel?(p, map) and p.gold >= cost * 2,
      do: %{"act" => "travel", "to" => target},
      else: walk_route(p, target)
  end

  defp walk_route(p, target) do
    here = Maps.get(p.pos.map)

    case next_portal(p, here.id, target) do
      nil -> if(here.id != "village", do: %{"act" => "travel", "to" => "village"})
      portal -> walk(p, here, [portal.at], nil)
    end
  end

  @doc "Cổng đầu tiên trên đường ngắn nhất (theo số lần qua cổng) từ bản đồ `from` tới `to`, hoặc nil."
  def next_portal(p, from, to) do
    bfs_maps(p, [{from, nil}], MapSet.new([from]), to)
  end

  defp bfs_maps(_p, [], _seen, _to), do: nil

  defp bfs_maps(p, [{id, first} | rest], seen, to) do
    if id == to do
      first
    else
      next =
        for pt <- Maps.get(id).portals,
            not MapSet.member?(seen, pt.to),
            m = Maps.get(pt.to),
            not m.private and m.secret == nil,
            open?(p, m),
            do: {pt.to, first || pt}

      seen = Enum.reduce(next, seen, fn {mid, _}, s -> MapSet.put(s, mid) end)
      bfs_maps(p, rest ++ next, seen, to)
    end
  end

  defp open?(p, %{zone: zi}) when is_integer(zi), do: Engine.zone_unlocked?(p, zi)
  # Tứ Cực: bản đồ cực cần cánh cấp 3
  defp open?(p, %{pole: d} = m) when is_binary(d), do: HacLong.Poles.enter_ok?(p, m)
  defp open?(_p, _m), do: true

  @doc """
  Bản đồ có trùm vùng nên đánh (bản đồ 2 của vùng, DECISIONS "Bỏ phòng trùm"): trùm của vùng cuối đã mở chưa hạ và cấp
  mình ≥ cấp trùm + 1 (nil nếu không).
  """
  def boss_room(p, avoid \\ []) do
    zones = Data.zones()

    zones
    |> Enum.with_index()
    |> Enum.find(fn {z, i} -> Engine.zone_unlocked?(p, i) and z.boss.id not in p.bosses end)
    |> case do
      {z, i} when p.level >= z.boss.level + 1 ->
        room = boss_map(i)
        if room && room not in avoid, do: room

      _ ->
        nil
    end
  end

  # bản đồ có trùm của vùng `zi`
  defp boss_map(zi) do
    Enum.find(Maps.ids(), fn id -> (m = Maps.get(id)) && m.zone == zi && m.boss != nil end)
  end

  # đi tới trùm của bản đồ (không ai đang đánh); không có thì nil
  defp hunt_boss(_p, nil), do: nil

  defp hunt_boss(p, snap) do
    t = for m <- snap.monsters, m.boss, not m.busy, do: {m.x, m.y}
    if t != [], do: walk(p, Maps.get(p.pos.map), t, snap)
  end

  @doc """
  Đi tới con quái gần nhất không ai đánh (trùm thường của bản đồ có quái hồi sinh thì bỏ qua) thỏa `keep`
  (`fn quái, bản_đồ -> bool`, mặc định cấp không quá cấp mình + 1); không có con nào thì đi lang thang.
  """
  def hunt(p, snap, keep \\ nil, wander? \\ true)
  def hunt(p, nil, _keep, wander?), do: if(wander?, do: wander(p))

  def hunt(p, snap, keep, wander?) do
    me = {p.pos.x, p.pos.y}
    map = Maps.get(p.pos.map)
    keep = keep || fn m, map -> monster_level(map, m.kind, p.level) <= p.level + 1 end

    targets =
      snap.monsters
      # trùm vàng Golden Invasion (`gold`), đầu đàn xâm lăng không quá mạnh thì đánh, trùm thường của bản đồ có quái hồi sinh thì bỏ qua
      |> Enum.reject(
        &(&1.busy or
            (&1.boss and map.spawns != [] and &1[:gold] != true and
               not (&1[:raid] != nil and event_mob?(&1, p))))
      )
      |> Enum.filter(&keep.(&1, map))
      |> Enum.sort_by(&dist(me, {&1.x, &1.y}))
      |> Enum.map(&{&1.x, &1.y})

    # con gần nhất đã trong tầm cánh (DECISIONS "Tầm đánh theo cánh": không cánh sát bên, cánh 1 / 2 / 3 = 3 / 5 / 8 ô):
    # đánh từ xa luôn, không chạy tới sát (Tự đánh, bot)
    reach = HacLong.Game.Gear.reach(p)

    in_reach =
      Enum.find(targets, fn {x, y} -> max(abs(x - p.pos.x), abs(y - p.pos.y)) <= reach end)

    cond do
      targets == [] -> if(wander?, do: wander(p))
      in_reach && reach > 1 -> engage_cmd(in_reach)
      true -> walk(p, map, Enum.take(targets, 3), snap) || if(wander?, do: wander(p))
    end
  end

  defp engage_cmd({x, y}), do: %{"act" => "engage", "x" => x, "y" => y, "confirm" => true}

  @doc "Cấp loại quái `kind` trên bản đồ `map` (99 nếu không biết); vùng tự do: cấp gặp khi người cấp `lv` đánh."
  def monster_level(map, kind, lv), do: CsScale.free_level(monster_level(map, kind), map, lv)

  def monster_level(%{side: true}, kind), do: (Data.side_monster(kind) || %{level: 99}).level

  def monster_level(%{zone: zi}, kind) when is_integer(zi) do
    z = Data.zone(zi)
    Enum.find_value(z.monsters ++ [z.boss], 99, &(&1.id == kind && &1.level))
  end

  def monster_level(_, _), do: 99

  defp wander(p) do
    map = Maps.get(p.pos.map)
    {x, y} = {p.pos.x, p.pos.y}

    @dirs
    |> Enum.shuffle()
    |> Enum.find_value(fn {dir, {dx, dy}} ->
      if Maps.walkable?(map, x + dx, y + dy) and Maps.portal_at(map, x + dx, y + dy) == nil,
        do: %{"act" => "move", "dir" => dir}
    end)
  end

  # ---------- Tìm đường trên ô ----------

  @doc """
  Bước đi đầu tiên (`%{"act" => "move", "dir" => ...}`) tới ô gần nhất trong `goals`, hoặc nil. Ô đi được theo
  `Maps.walkable?/3`; cổng, giếng, quái chỉ được bước vào nếu là đích.
  """
  def walk(p, map, goals, snap) do
    goals = MapSet.new(goals)
    start = {p.pos.x, p.pos.y}
    blocked = monsters_at(snap) |> MapSet.difference(goals)

    case first_step(&plain?(map, &1), start, goals, blocked) do
      nil -> nil
      # gặp trùm vào trận luôn (như client, Phase 11)
      dir -> %{"act" => "move", "dir" => dir, "confirm" => true}
    end
  end

  defp monsters_at(nil), do: MapSet.new()
  defp monsters_at(snap), do: MapSet.new(snap.monsters, &{&1.x, &1.y})

  # `free?`: ô đi qua được (đích luôn bước vào được)
  defp first_step(free?, start, goals, blocked) do
    queue = :queue.from_list([{start, nil}])
    search(free?, queue, MapSet.new([start]), goals, blocked)
  end

  defp search(free?, queue, seen, goals, blocked) do
    case :queue.out(queue) do
      {:empty, _} ->
        nil

      {{:value, {pos, first}}, queue} ->
        if MapSet.member?(goals, pos) and first != nil do
          first
        else
          {queue, seen} =
            Enum.reduce(@dirs, {queue, seen}, fn {dir, {dx, dy}}, {q, s} ->
              {x, y} = pos
              nxt = {x + dx, y + dy}
              goal? = MapSet.member?(goals, nxt)

              if MapSet.member?(s, nxt) or MapSet.member?(blocked, nxt) or
                   not (goal? or free?.(nxt)) do
                {q, s}
              else
                {:queue.in({nxt, first || dir}, q), MapSet.put(s, nxt)}
              end
            end)

          search(free?, queue, seen, goals, blocked)
        end
    end
  end

  defp plain?(map, {x, y}),
    do: Maps.walkable?(map, x, y) and Maps.portal_at(map, x, y) == nil

  defp rows(map),
    do:
      Enum.map(0..(map.height - 1), fn y ->
        Enum.map(0..(map.width - 1), &Maps.tile(map, &1, y))
      end)

  defp dist({a, b}, {c, d}), do: abs(a - c) + abs(b - d)
end
