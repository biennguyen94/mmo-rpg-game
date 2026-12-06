defmodule HacLong.EventGuide do
  @moduledoc """
  Hướng dẫn từng sự kiện cho Menu → Sự kiện (nút ⓘ, DECISIONS "Menu Sự kiện: hướng dẫn"): khi nào, điều kiện, cách vào,
  cách chơi, thưởng. Số lấy từ dữ liệu game (`RULES.*`, tỉ lệ rơi đang dùng `HacLong.DropRates`), không ghi cứng, nên luôn
  khớp khi quản trị hay dữ liệu đổi. Nội dung theo docs/EVENTS.md.

  `guide(id)` → `%{title, lines: [chuỗi]}` hoặc nil. Mã sự kiện như `HacLong.AdminTools.events/0` (`id`).
  """
  alias HacLong.Game.Data

  defp r, do: Data.rules()
  defp name(id), do: (Data.item(to_string(id)) || %{name: to_string(id)}).name

  defp pet_name(id),
    do: (Data.pet(to_string(id)) || Data.item(to_string(id)) || %{name: to_string(id)}).name

  defp num(n) when is_integer(n),
    do: n |> Integer.to_string() |> String.replace(~r/\B(?=(\d{3})+$)/, ".")

  defp num(n), do: num(round(n))

  defp pct(x),
    do:
      "#{Float.round(x * 100.0, 1) |> to_string() |> String.replace(~r/\.0$/, "") |> String.replace(".", ",")}%"

  defp dec(x) when is_integer(x), do: Integer.to_string(x)

  defp dec(x),
    do:
      x
      |> Float.round(2)
      |> to_string()
      |> String.replace(~r/\.0$/, "")
      |> String.replace(".", ",")

  defp items(m) when is_map(m),
    do:
      m
      |> Enum.sort_by(&to_string(elem(&1, 0)))
      |> Enum.map_join(", ", fn {id, n} -> "#{n} #{name(id)}" end)

  # "1h, 3h, 5h … 23h" (giờ Việt Nam) cho lịch mỗi `every` giờ, lệch `offset_min` phút
  defp times(every, offset_min) do
    list =
      for k <- 0..(div(24, every) - 1) do
        t = offset_min + k * every * 60
        h = div(t, 60) |> rem(24)
        m = rem(t, 60)
        if m == 0, do: "#{h}h", else: "#{h}h#{String.pad_leading("#{m}", 2, "0")}"
      end

    case list do
      l when length(l) > 4 -> Enum.join(Enum.take(l, 3), ", ") <> " … " <> List.last(l)
      l -> Enum.join(l, ", ")
    end
  end

  @tower "Người Gác Tháp (Làng)"

  @doc "Hướng dẫn sự kiện `id`, hoặc nil."
  @cs_events ~w(ds bc cc cs tranh_ba tien_nhan)

  def guide(id) do
    case guide_lines(id) do
      %{} = g -> Map.put(g, :rules, rules(id))
      nil -> nil
    end
  end

  defp guide_lines(id) do
    case base_guide(id) do
      %{lines: ls} = g when id in @cs_events ->
        c = r().reward_cs

        %{
          g
          | lines:
              ls ++
                [
                  "Vàng thưởng × (1 + #{pct(c.per_cs)} × số lần chuyển sinh, tính tới #{c.cap} lần): chuyển sinh càng nhiều nhận càng nhiều vàng."
                ]
        }

      g ->
        g
    end
  end

  # ---------- Luật nhanh (DECISIONS "Sự kiện: luật đồ sát / gục / quái") ----------
  # `rules(id)` → `[%{c, i, t}]`: dòng ngắn luôn hiện dưới tên sự kiện ở Menu → Sự kiện. `c`: on (được đồ sát) / off (không) /
  # out (gục là xong) / back (gục vào lại được) / mob (quái mạnh theo gì). Số và kiểu đánh chung lấy từ dữ liệu / quản trị.

  @doc "Luật nhanh của sự kiện `id`: đồ sát, gục, quái mạnh theo gì (`[%{c, i, t}]`, rỗng nếu không áp dụng)."
  def rules(id), do: base_rules(id)

  defp slay_on(t), do: %{c: "on", i: "🗡", t: t}
  defp slay_off(t), do: %{c: "off", i: "🛡", t: t}
  defp out(t), do: %{c: "out", i: "💀", t: t}
  defp back(t), do: %{c: "back", i: "↻", t: t}
  defp mob(t), do: %{c: "mob", i: "📈", t: t}

  @map_slay "Đồ sát: theo luật bản đồ thường (Làng là vùng an toàn)."
  @map_death "Gục: như đánh quái thường, quay lại đánh tiếp được."

  # câu tả kiểu đánh chung đang dùng (`HacLong.FightStyles`, quản trị đổi được)
  defp style_text(style) do
    fs = HacLong.FightStyles

    case style do
      "world" ->
        w = fs.world()

        "chung một máu cả server; #{w.grow_minutes} phút đầu mỗi người mới vào +#{num(w.hp_per_fighter)} máu (tối đa #{num(w.hp_cap)}); công, thủ cố định"

      "room" ->
        grow = fs.get("room.grow_s") || 0
        cap = fs.get("room.cap_mult") || 0

        "ai cũng vào đánh chung một máu; người vào sau#{if grow > 0, do: " (#{grow} giây đầu)", else: ""} +#{pct(fs.get("room.per_player") || 0)} máu gốc#{if cap > 0, do: " (tối đa ×#{dec(cap)})", else: ""}; công, thủ theo chuyển sinh cao nhất của người đã vào"

      "solo" ->
        "máu, công, thủ theo chuyển sinh người đánh; mỗi con một người đánh"

      _ ->
        "máu, công, thủ theo chuyển sinh từng người đánh; tổ đội đánh chung một máu (nâng theo người mạnh hơn)"
    end
  end

  defp room_mob(what),
    do:
      mob(
        "#{what} theo mốc chuyển sinh của phòng (phòng: #{Enum.map_join(0..(HacLong.Game.EventRooms.count() - 1), ", ", &HacLong.Game.EventRooms.label/1)}; quái theo mốc cao nhất của phòng) và bậc cấp; trùm / quái đánh chung: #{style_text(HacLong.FightStyles.style("event_room"))}."
      )

  defp base_rules("ds"),
    do: [
      slay_off("Không đồ sát (phòng sự kiện)."),
      out("Gục: rời phòng, hết lượt lần mở này."),
      room_mob("Quái")
    ]

  defp base_rules("bc"),
    do: [
      slay_off("Không đồ sát (phòng sự kiện)."),
      out("Gục: rời phòng, hết lượt lần mở này (thưởng theo quân canh đã hạ)."),
      room_mob("Quân canh, cổng, trùm")
    ]

  defp base_rules("cc"),
    do: [
      slay_on(
        "Đồ sát: được, chỉ khi đang hỗn chiến (không mất vàng, không tên đỏ); lúc đang cho vào thì chưa."
      ),
      out("Gục / rời thành / thoát game: bị loại, về Làng."),
      mob("Quái theo mốc chuyển sinh của thành, không theo người đánh.")
    ]

  defp base_rules("cs") do
    d = r().castle_siege
    c = d.crown

    [
      slay_on(
        "Đồ sát: chỉ người bang khác, chỉ trong #{c.respawn_s} giây sau khi #{c.name} bị hạ (#{c.name} đang hiện thì không đồ sát mới, trận đang dở đánh tiếp); không mất vàng, không tên đỏ."
      ),
      back("Gục: về Làng, chờ #{d.respawn_wait_s} giây rồi vào lại được."),
      mob(
        "#{c.name}: máu, công theo chuyển sinh CAO NHẤT trong số người đang ở trong thành (từ CS #{c.min_k}, tối đa CS #{c.max_k}); mọi bang đánh chung một máu, không hồi máu, thêm người không thêm máu."
      )
    ]
  end

  defp base_rules("invasion"),
    do: [
      slay_on(@map_slay),
      back(@map_death),
      mob("Quái vàng: #{style_text(HacLong.FightStyles.style("invasion"))}.")
    ]

  defp base_rules("world_boss"),
    do: [
      slay_on(@map_slay),
      back("Gục: hồi máu rồi quay lại đánh tiếp, phần sát thương đã gây vẫn giữ."),
      mob(
        "Trùm: #{style_text(HacLong.FightStyles.style("world_boss"))}. Người vào đánh càng nhiều chuyển sinh trùm càng thêm nhiều máu; có giáp nên sống ít nhất #{HacLong.FightStyles.world().min_minutes} phút."
      ),
      %{
        c: "off",
        i: "🤖",
        t:
          "Bot: vào sau #{div(Data.rules().bots.events.delay_s, 60)} phút, tối đa #{Data.rules().bots.events.world_boss_max} bot, sát thương ×#{Data.rules().bots.events.world_boss_dmg}, không vào top / không nhận thưởng đòn cuối."
      }
    ]

  defp base_rules("tranh_ba"),
    do: [%{c: "off", i: "🤖", t: "Hình nhân tự đánh, không cần có mặt, không đồ sát."}]

  defp base_rules("tien_nhan"),
    do: [
      slay_on(@map_slay),
      back(@map_death),
      mob(
        "Lính Tiên nhân: #{style_text(HacLong.FightStyles.style("tien_nhan"))}. Tiên Tôn: #{style_text(HacLong.FightStyles.style("tien_ton"))}."
      )
    ]

  defp base_rules("blood_moon") do
    d = r().blood_moon

    [
      slay_on(
        "Đồ sát: tự do cả bản đồ khi trăng mọc, kể cả cùng tổ đội / bang; ngoài giờ là vùng an toàn."
      ),
      back("Gục: không mất vàng, không tên đỏ; về Làng, chờ #{d.relock_s} giây rồi vào lại."),
      mob("Không có quái, chỉ đánh người.")
    ]
  end

  defp base_rules("raid_" <> _),
    do: [
      slay_on(@map_slay),
      back(@map_death),
      mob(
        "Đầu đàn: mạnh theo chuyển sinh người đánh (như trùm vùng). Quân đi kèm: #{style_text(HacLong.FightStyles.style("map"))}."
      )
    ]

  # Long Vương / Chim Lạc / Chiến trường (DECISIONS "Menu Sự kiện: Long Vương, Chim Lạc, Chiến trường")
  defp base_rules("long_vuong"),
    do: [
      slay_on(
        "Đồ sát: chỉ từ lúc báo trước (#{r().slay.event_pk.warn_min} phút) tới lúc Long Vương nổi; ngoài khung đó Biển Long Vương là vùng an toàn."
      ),
      back("Gục: như bị đồ sát ở bản đồ thường, quay lại câu tiếp được."),
      %{c: "mob", i: "🎣", t: "Không có quái: thả câu trúng đúng ô Long Vương mới có cơ hội."}
    ]

  defp base_rules("chim_lac"),
    do: [
      slay_on(
        "Đồ sát: chỉ từ lúc báo trước (#{r().slay.event_pk.warn_min} phút) tới lúc Chim Lạc lượn; ngoài khung đó Đồi Sáo Diều là vùng an toàn."
      ),
      back("Gục: như bị đồ sát ở bản đồ thường, quay lại thả diều tiếp được."),
      %{c: "mob", i: "🪁", t: "Không có quái: thả diều trúng đúng ô Chim Lạc mới có cơ hội."}
    ]

  defp base_rules("bf") do
    d = r().battlefield

    [
      slay_on("Đồ sát: chỉ người bang địch; đứng trong trại bang mình thì không bị đồ sát."),
      back(
        "Gục: về trại, chờ #{d.respawn_s} giây rồi đánh tiếp (được bảo vệ thêm #{d.protect_s} giây)."
      ),
      mob(
        "#{d.stone.name}: mạnh theo chuyển sinh người đánh; trùm đánh chung: #{style_text(HacLong.FightStyles.style("map"))}."
      )
    ]
  end

  defp base_rules(_), do: []

  defp base_guide("ds") do
    d = r().devil_square
    rw = d.reward

    waves =
      Enum.map_join(d.waves, " / ", &if(&1.boss, do: "#{&1.count} trùm", else: "#{&1.count}"))

    tiers = Enum.map_join(d.tiers, ", ", &"cấp #{&1.from}+ → quái cấp #{&1.level}")
    [p1, p2] = Enum.take(d.ticket_drop.parts, 2)

    %{
      title: "😈 Quảng Trường Quỷ",
      lines: [
        "Khi nào: #{times(d.every_hours, round(d.offset_hours * 60))} (giờ Việt Nam); cho vào trong #{d.entry_minutes} phút đầu, mỗi lần mở vào một lần.",
        "Điều kiện: cấp #{d.min_level}+ và 1 #{name(d.ticket)}.",
        "Vé: mua ở #{@tower} #{num(d.ticket_price)} vàng, hoặc ghép #{name(p1)} + #{name(p2)} ở Máy Hỗn Nguyên. Hai mảnh rơi từ quái thường cấp #{d.ticket_drop.min_level}+ (#{pct(HacLong.DropRates.rate("ds_ticket", d.ticket_drop.chance))}).",
        "Cách vào: #{@tower} → thẻ 😈 Quảng Trường Quỷ → Vào.",
        "Cách chơi: đánh chung theo phòng (người cùng mốc chuyển sinh, cùng bậc cấp vào chung một phòng). #{d.run_minutes} phút, #{length(d.waves)} đợt: #{waves}. Hạ hết một đợt thì cầu thang \"Đợt sau\" mở. Quái theo cấp: #{tiers}.",
        "Điểm: mỗi quái #{d.score.monster} điểm, mỗi trùm #{d.score.boss} điểm (người ra đòn hạ).",
        "Thưởng: vàng, kinh nghiệm theo điểm; cứ #{rw.jewel_every} điểm một viên ngọc; qua hết các đợt thêm 1 món đồ (#{pct(rw.clear_exc_chance)} Excellent, #{pct(rw.clear_anc_chance)} đồ Thần nếu là món bộ giáp).",
        "Top ngày (qua thư lúc 0h05): " <>
          (d.top
           |> Enum.with_index(1)
           |> Enum.map_join("; ", fn {t, i} ->
             "hạng #{i}: #{num(t.gold)} vàng + #{items(t.items)}"
           end)) <> "."
      ]
    }
  end

  defp base_guide("bc") do
    d = r().blood_castle
    s = d.reward.success
    [p1, p2] = Enum.take(d.ticket_drop.parts, 2)
    tiers = Enum.map_join(d.tiers, ", ", &"cấp #{&1.from}+ → quái cấp #{&1.level}")

    %{
      title: "🏰 Lâu Đài Máu",
      lines: [
        "Khi nào: #{times(d.every_hours, d.offset_minutes)}; cho vào trong #{d.entry_minutes} phút đầu, mỗi lần mở vào một lần.",
        "Điều kiện: cấp #{d.min_level}+ và 1 #{name(d.ticket)}.",
        "Vé: mua ở #{@tower} #{num(d.ticket_price)} vàng, hoặc ghép #{name(p1)} + #{name(p2)} ở Máy Hỗn Nguyên. Hai mảnh rơi từ quái thường cấp #{d.ticket_drop.min_level}+ (#{pct(HacLong.DropRates.rate("bc_ticket", d.ticket_drop.chance))}).",
        "Cách vào: #{@tower} → thẻ 🏰 Lâu Đài Máu → Vào.",
        "Cách chơi: đánh chung theo phòng, #{d.run_minutes} phút, ba bước chung của cả phòng: hạ #{d.guards} quân canh → phá #{d.gate.name} → hạ trùm #{d.boss.name}. Quái theo cấp: #{tiers}.",
        "Thắng: người gây nhiều sát thương nhất lên trùm nhận vàng, kinh nghiệm, #{s.jewels} ngọc và #{items(s.items)} (nguyên liệu ghép cánh cấp 3). Người khác trong phòng nhận theo phần sát thương lên trùm và số quân canh mình hạ.",
        "Không xong (hết giờ, gục, tự về): thưởng theo số quân canh mình đã hạ."
      ]
    }
  end

  defp base_guide("cc") do
    d = r().chaos_castle
    rw = d.reward

    %{
      title: "⚔ Hỗn Chiến Thành",
      lines: [
        "Khi nào: #{times(d.every_hours, d.offset_minutes)}; cho vào trong #{d.entry_minutes} phút đầu, sau đó #{d.run_minutes} phút hỗn chiến.",
        "Điều kiện: cấp #{d.min_level}+ và 1 #{name(d.ticket)} (mua ở #{@tower} #{num(d.ticket_price)} vàng, hoặc rơi #{pct(HacLong.DropRates.rate("cc_ticket", d.ticket_drop.chance))} từ quái thường cấp #{d.ticket_drop.min_level}+).",
        "Cách vào: #{@tower} → thẻ ⚔ Hỗn Chiến Thành → Vào. Mọi người vào cùng một thành.",
        "Cách chơi: hết giờ cho vào thì thành thả quái (#{d.total} trừ số người vào, ít nhất #{d.min_monsters} con). Quái và người đánh lẫn nhau; đồ sát trong thành không mất vàng, không tên đỏ. Gục ngã, rời thành, thoát game là bị loại (về Làng, không mất vàng).",
        "Thắng (còn đúng 1 người và hết quái): #{num(rw.winner.gold)} vàng + #{items(rw.winner.items)}.",
        "Hết giờ: mỗi người còn trụ #{num(rw.survivor.gold)} vàng + #{items(rw.survivor.items)}; mỗi người mình hạ +#{num(rw.per_player_kill)} vàng. Thưởng gửi qua thư."
      ]
    }
  end

  defp base_guide("cs") do
    d = r().castle_siege

    day =
      Enum.at(
        ["Chủ Nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"],
        rem(d.weekday, 7)
      )

    %{
      title: "👑 Công Thành Chiến",
      lines: [
        "Khi nào: #{day} #{d.hour}h#{String.pad_leading("#{d.minute}", 2, "0")} mỗi tuần, đánh #{d.run_minutes} phút.",
        "Đăng ký: bang chủ / phó bang đến #{@tower} → thẻ Công Thành Chiến → Đăng ký (#{num(d.register_gold)} vàng), trước giờ đánh. Bang đang là Chủ Thành tự động tham gia.",
        "Vào: trong giờ đánh, thành viên cấp #{d.min_level}+ của bang tham gia gặp #{@tower} → Vào thành. Gục ngã thì về Làng (không mất vàng), chờ #{d.respawn_wait_s} giây mới vào lại.",
        "Cách chơi: giữa thành có #{d.crown.name}, mọi bang đánh chung một máu (không hồi khi bỏ dở); bang của người ra đòn cuối giữ #{d.crown.name}, #{d.crown.respawn_s} giây sau nó hiện lại (bang đang giữ vẫn đánh được). #{d.crown.name} đang hiện thì không ai đồ sát được; chỉ trong #{d.crown.respawn_s} giây chờ nó hiện lại người hai bang khác nhau mới đồ sát nhau (không mất vàng, không tên đỏ).",
        "Điểm theo bang: mỗi 1% máu #{d.crown.name} bang gây ra +#{dec(d.points.crown_pct)}; đòn kết liễu +#{d.points.crown_kill}; giữ #{d.crown.name} +#{dec(d.points.per_second)} mỗi giây; hạ người bang khác trong thành +#{d.points.kill}; chủ động đồ sát mà thua −#{d.points.attack_lose} (người bị đánh thua không bị trừ). Hết giờ mà #{d.crown.name} đang bị đánh thì đánh thêm (tối đa #{d.overtime.max_s} giây).",
        "Kết quả: bang nhiều điểm nhất là Chủ Thành tới trận sau (bằng điểm: Chủ Thành cũ, rồi bang đang giữ). Người ở trong thành từ #{div(d.reward_min_inside_s, 60)} phút nhận qua thư: bang nhất #{num(d.reward.gold)} vàng + #{items(d.reward.items)}; bang nhì #{num(d.reward_second.gold)} vàng + #{items(d.reward_second.items)}."
      ]
    }
  end

  defp base_guide("invasion") do
    d = r().invasion

    maps =
      d.maps
      |> Map.keys()
      |> Enum.map_join(", ", &(HacLong.World.Maps.get(to_string(&1)) || %{name: &1}).name)

    %{
      title: "✨ Golden Invasion",
      lines: [
        "Khi nào: mỗi #{d.every_hours} giờ (0h, 2h, 4h …), kéo dài #{d.minutes} phút.",
        "Ở đâu: #{maps}; mỗi bản đồ vài quái vàng (có quầng vàng).",
        "Tham gia: không cần vé, không giới hạn cấp; ai nhanh tay thì được.",
        "Quái vàng: mạnh hơn quái thường ×#{dec(d.strength_mult)}, thưởng vàng / kinh nghiệm ×#{d.reward_mult}, #{pct(d.jewel_chance)} rơi ngọc; hạ rồi không hồi sinh.",
        "Trùm vàng: hạ hết quái vàng một bản đồ thì trùm vàng xuất hiện ở đó, hạ được #{if d.boss_jewel_chance >= 1, do: "chắc chắn rơi ngọc", else: "#{pct(d.boss_jewel_chance)} rơi ngọc"}.",
        "Đợt: có #{d.waves} đợt; hạ trùm vàng thì đợt quái vàng mới xuất hiện (tới đợt #{d.waves}). Bot chỉ vào sau #{div(Data.rules().bots.events.delay_s, 60)} phút."
      ]
    }
  end

  defp base_guide("tranh_ba") do
    t = r().poles.tranh_ba
    g = r().poles.guild
    day = if t.day == 7, do: "chủ nhật", else: "thứ #{t.day + 1}"

    %{
      title: "🏆 Tứ Cực Tranh Bá",
      lines: [
        "Khi nào: #{day} hằng tuần lúc #{t.hour}:#{String.pad_leading("#{t.minute}", 2, "0")} (giờ Việt Nam), cần ít nhất 2 cực có chủ.",
        "Cách chơi: hình nhân của các chủ cực tự đánh vòng tròn (luật đồ sát thật), mỗi cặp #{t.rounds * 2} trận (mỗi bên ra đòn trước #{t.rounds} trận). Kết quả từng cặp báo cả server.",
        "Thắng nhiều trận nhất (hòa thì xét đối đầu): danh hiệu \"#{t.title}\" #{t.days} ngày (hiện trên tên ở bản đồ) và thư #{num(t.reward.gold)} vàng, #{t.reward.cuc_an} Cực Ấn, #{items(t.reward.items)} (bot không nhận).",
        "Muốn hình nhân mạnh: chủ cực tới cực bấm 🔄 Cập nhật hình nhân hoặc 🛡 Gia cố trước giờ Tranh Bá.",
        "Bang Tứ Tượng: một bang có thành viên giữ từ #{g.min_poles} cực trở lên thì cả bang +#{pct(g.xp)} kinh nghiệm khi đánh quái."
      ]
    }
  end

  defp base_guide("tien_nhan") do
    p = r().poles
    d = p.invasion
    wd = ~w(_ 2 3 4 5 6 7 CN)

    days =
      Enum.map_join(d.days, ", ", fn x ->
        if x == 7, do: "chủ nhật", else: "thứ #{Enum.at(wd, x)}"
      end)

    poles =
      ~w(dong nam tay bac)
      |> Enum.map_join(", ", fn k ->
        i = Data.pole(k)
        "#{i.name} ← #{Data.side_monster(i.invader).name}"
      end)

    %{
      title: "🌫 Tiên nhân xâm chiếm Tứ Cực",
      lines: [
        "Khi nào: #{days} lúc #{d.hour}:#{String.pad_leading("#{d.minute}", 2, "0")} (giờ Việt Nam), kéo dài #{d.minutes} phút; báo trước #{d.warn_min} phút (thư cho chủ cực và phó tướng).",
        "Ở đâu: các cực đang có chủ (#{poles}).",
        "Cách chơi: mỗi cực #{length(d.waves)} đợt quân (#{Enum.join(d.waves, " / ")} con), hạ hết đợt này mới ra đợt sau, cuối cùng Tiên Tôn. Quân mạnh theo chuyển sinh người đánh; ai cũng tới giúp được (tổ đội, bang).",
        "Giữ được: Linh Khí +1 (lộc ngày ×(1 + #{dec(p.linh_khi_step)} × bậc), tối đa bậc #{p.linh_khi_max}); cả hướng +#{pct(d.exp_pct)} kinh nghiệm #{d.exp_hours} giờ; chủ cực #{num(d.holder_reward.gold)} vàng, #{d.holder_reward.cuc_an} Cực Ấn, #{items(d.holder_reward.items)}; phó tướng #{num(d.deputy_reward.gold)} vàng, #{d.deputy_reward.cuc_an} Cực Ấn; ai hạ được ít nhất 1 con #{num(d.helper_reward.gold)} vàng, #{d.helper_reward.cuc_an} Cực Ấn; #{d.top_n} người góp sức nhiều nhất thêm #{items(d.top_reward.items)} (Tiên Tôn tính #{d.boss_points} điểm).",
        "Thất thủ (hết giờ chưa hạ hết): cực bị chiếm đóng #{d.occupy_hours} giờ: không lộc ngày, người khác khiêu chiến chỉ cần thắng #{p.occupied_streak} trận liên tiếp."
      ]
    }
  end

  defp base_guide("world_boss") do
    i = HacLong.WorldBoss.guide_info()
    w = i.reward

    %{
      title: "🐲 Trùm thế giới #{HacLong.WorldBoss.name()}",
      lines: [
        "Khi nào: khoảng #{div(i.every_minutes || 120, 60)} giờ một lần, mỗi lần #{i.duration_minutes} phút; cả server nhận thông báo khi trùm xuất hiện.",
        "Ở đâu: Tế Đàn (cổng phía dưới bên trái Làng).",
        "Cách chơi: cả server đánh chung một thanh máu; mỗi người đánh theo lượt như trận thường. Bật ⚡ Đánh nhanh rồi chạm trùm là đánh ngay trên bản đồ.",
        "Thưởng khi trùm gục (theo phần sát thương của mình): vàng #{num(w.gold)} + #{num(w.gold_share)} × phần sát thương, kinh nghiệm #{num(w.xp)} + #{num(w.xp_share)} × phần sát thương; gây từ #{pct(i.join_min_share)} máu trùm thêm #{items(i.join_items)}.",
        "3 người gây nhiều sát thương nhất thêm #{name("dragon_scale")} + 1 viên ngọc; người ra đòn cuối thêm #{num(w.killer_gold)} vàng. Đã thoát game vẫn nhận.",
        "Máu trùm: mỗi người mới vào trong #{i.grow_minutes} phút đầu thêm máu (người nhiều chuyển sinh thêm nhiều hơn). Giáp: trùm không thể gục trước #{i.min_minutes} phút kể từ lúc xuất hiện.",
        "Hết giờ chưa hạ được thì trùm bay đi, không ai được thưởng — rủ cả bang / tổ đội cùng đánh."
      ]
    }
  end

  defp base_guide("blood_moon") do
    d = r().blood_moon
    [t1 | _] = d.top_rewards

    %{
      title: "🩸 Huyết Nguyệt (Pháp Trường)",
      lines: [
        "Khi nào: quản trị mở, hoặc theo giờ hằng ngày nếu có lịch; báo trước #{d.warn_min} phút, kéo dài #{d.minutes} phút.",
        "Ở đâu: Pháp Trường, cổng phía nam Làng.",
        "Cách chơi: cả bản đồ được đồ sát tự do, kể cả người cùng tổ đội. Gục không mất vàng, không tên đỏ; về Làng, nghỉ #{d.relock_s} giây mới vào lại được.",
        "Mỗi lần hạ người: #{pct(d.drop_pct)} cơ hội rơi một viên ngọc; hạ người nhiều lần chuyển sinh hơn mình dễ rơi hơn, hạ đi hạ lại cùng một người thì mỗi lần cơ hội còn #{pct(d.repeat_decay)}. Hạ bot chỉ tính điểm.",
        "Trăng lặn: top #{length(d.top_rewards)} người hạ nhiều mạng nhất nhận ngọc qua hộp thư (hạng 1: #{items(t1)}). Quan Giám Trảm ở Pháp Trường giải thích luật."
      ]
    }
  end

  defp base_guide("long_vuong") do
    d = r().fishing.dragon
    w = r().slay.event_pk.warn_min

    %{
      title: "🐉 Long Vương nổi",
      lines: [
        "Khi nào: mỗi #{div(d.every, 60)} phút một lần, vào lúc ngẫu nhiên (không báo giờ trước); cả server được báo #{w} phút trước khi Ngài nổi. Ngài nổi #{div(d.stay, 60)} phút rồi lặn.",
        "Ở đâu: Biển Long Vương, một ô nước ngẫu nhiên cách bờ tới #{d.reach} ô (có dấu trên mặt nước).",
        "Cách chơi: thả câu trúng đúng ô Long Vương: #{pct(d.chance)} cơ hội × (1 + Long Khí / #{d.long_khi_div}) × #{d.bait_mult} nếu có #{name(d.bait)}. Long Khí +1 mỗi con cá câu được (tối đa #{d.long_khi_max}).",
        "Thưởng: thú #{pet_name(d.pet)}. Có người câu được thì Ngài lặn ngay, cả server được báo.",
        "Từ lúc báo trước tới lúc Ngài nổi, Biển Long Vương được đồ sát; ngoài khung đó là vùng an toàn."
      ]
    }
  end

  defp base_guide("chim_lac") do
    d = r().sky.bird
    w = r().slay.event_pk.warn_min

    %{
      title: "🕊 Chim Lạc lượn",
      lines: [
        "Khi nào: mỗi #{div(d.every, 60)} phút một lần, vào lúc ngẫu nhiên (không báo giờ trước); cả server được báo #{w} phút trước khi Chim Lạc lượn. Chim lượn #{div(d.stay, 60)} phút rồi bay đi.",
        "Ở đâu: Đồi Sáo Diều, một ô trời gần mép đồi.",
        "Cách chơi: thả diều trúng đúng ô Chim Lạc rồi giữ dây đúng lúc gió giật: #{pct(d.chance)} cơ hội × (1 + Phong Khí / #{d.phong_khi_div}) × #{d.bait_mult} nếu có #{name(d.bait)}. Phong Khí +1 mỗi lần được quà gió (tối đa #{d.phong_khi_max}), về 0 khi cảm hóa được chim.",
        "Thưởng: thú #{pet_name(d.pet)}. Có người cảm hóa được thì chim bay đi ngay, cả server được báo.",
        "Từ lúc báo trước tới lúc chim lượn, Đồi Sáo Diều được đồ sát; ngoài khung đó là vùng an toàn."
      ]
    }
  end

  defp base_guide("bf") do
    d = r().battlefield
    w = d.reward

    %{
      title: "⚔ Chiến trường bang",
      lines: [
        "Khi nào: bang chủ / phó bang tuyên chiến bang khác (Bang → Chiến trường): hẹn giờ trước #{div(d.lead_min_s, 3600)} giờ tới #{div(d.lead_max_s, 3600)} giờ, bang kia nhận trong #{div(d.answer_s, 3600)} giờ; hoặc đánh ngay khi mỗi bang có ít nhất #{d.now.min_online} thành viên online. Lịch ở đây là trận hẹn gần nhất của cả server.",
        "Tham gia: thành viên bang từ cấp #{d.min_level}; mỗi bang tối đa #{Enum.join(d.sizes, " / ")} người trên bản đồ cùng lúc (theo lời tuyên chiến).",
        "Cách chơi: #{d.minutes} phút hoặc tới khi một bang đạt #{d.target} điểm. Giữ trụ (đứng trong vòng mà không có người bang kia) +#{d.hold_points} điểm mỗi #{d.hold_every_s} giây mỗi trụ; hạ người bang địch +#{d.kill_points}; hạ #{d.stone.name} trong trại địch +#{d.stone.points}.",
        "Thưởng: quỹ bang thắng #{num(w.win_fund)} / hòa #{num(w.draw_fund)} / thua #{num(w.lose_fund)}; mỗi người #{num(w.gold_base)} + #{num(w.gold_per_rebirth)} × chuyển sinh (tính tới #{w.cap_rebirths}) vàng (hòa ×#{dec(w.draw_mult)}, thua ×#{dec(w.lose_mult)}); bang thắng thêm #{items(w.win_items)}, MVP thêm #{items(w.mvp_items)}. Đánh ngay: thưởng ×#{dec(d.now.reward_mult)}. Đứng trại quá #{div(d.idle_camp_s, 60)} phút liền thì không nhận."
      ]
    }
  end

  defp base_guide("raid_" <> key) do
    case Map.get(r().raids, String.to_existing_atom(key)) do
      %{} = d ->
        minion = if d.minion, do: " và #{d.minion.count} #{d.minion.name} đi lang thang", else: ""
        drops = Enum.map_join(d.drops, ", ", fn {id, c} -> "#{name(id)} #{pct(c)}" end)

        %{
          title: "#{d.icon} #{d.name}",
          lines: [
            "Khi nào: mỗi #{d.every_hours} giờ (#{times(d.every_hours, d.offset_minutes)}), #{d.minutes} phút.",
            "Ở đâu: #{d.pick} bản đồ vùng chính ngẫu nhiên; cả server nhận thông báo kèm tên bản đồ.",
            "Tham gia: không cần vé, ai cũng đánh được.",
            "Mỗi bản đồ #{d.leader.count} #{d.leader.name} (cấp trùm vùng + #{d.leader.level_bonus})#{minion}. Quái xâm lăng không hồi sinh; hạ hết thì đợt mới tới (#{d.waves} đợt), hạ hết đợt cuối thì kết thúc sớm. Bot chỉ vào sau #{div(Data.rules().bots.events.delay_s, 60)} phút.",
            "Thưởng: kinh nghiệm, vàng ×#{d.reward_mult}; #{d.leader.name} #{if d.jewel_chance >= 1, do: "chắc chắn rơi 1 ngọc", else: "#{pct(d.jewel_chance)} rơi ngọc"}, có thể thêm #{drops}."
          ]
        }

      _ ->
        nil
    end
  rescue
    ArgumentError -> nil
  end

  defp base_guide("lion") do
    %{
      title: "🦁 Múa lân (Làng)",
      lines: [
        "Dịp Tết: đoàn lân đi quanh Làng mỗi 2 giờ (8h tới 22h).",
        "Chỉ để xem cho vui, không cần làm gì; đứng ở Làng là thấy."
      ]
    }
  end

  defp base_guide("giao_thua") do
    %{
      title: "🧨 Giao thừa",
      lines: [
        "Đêm giao thừa: đồng hồ đếm ngược ở mép trên, đúng giao thừa cả server bắn pháo hoa.",
        "Không cần làm gì; có thể gửi thiệp chúc Tết cho bạn bè (Bạn bè → thiệp)."
      ]
    }
  end

  defp base_guide(_), do: nil
end
