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
        "Vào: trong giờ đánh, thành viên cấp #{d.min_level}+ của bang tham gia gặp #{@tower} → Vào thành. Gục ngã thì về Làng (không mất vàng) và vào lại được.",
        "Cách chơi: giữa thành có #{d.crown.name}. Bang nào hạ được thì giữ #{d.crown.name}; #{d.crown.respawn_s} giây sau nó hiện lại cho bang khác giành (bang đang giữ không đánh được nó, hãy chặn người bang khác). Người hai bang khác nhau được đồ sát nhau, không mất vàng, không tên đỏ.",
        "Kết quả: hết giờ, bang đang giữ #{d.crown.name} là Chủ Thành tới trận sau; mọi thành viên nhận qua thư #{num(d.reward.gold)} vàng + #{items(d.reward.items)}."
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
        "Trùm vàng: hạ hết quái vàng một bản đồ thì trùm vàng xuất hiện ở đó, hạ được #{if d.boss_jewel_chance >= 1, do: "chắc chắn rơi ngọc", else: "#{pct(d.boss_jewel_chance)} rơi ngọc"}."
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
            "Mỗi bản đồ #{d.leader.count} #{d.leader.name} (cấp trùm vùng + #{d.leader.level_bonus})#{minion}. Quái xâm lăng không hồi sinh; hạ hết thì kết thúc sớm.",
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
