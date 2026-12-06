defmodule HacLong.Bots.Bot do
  @moduledoc """
  Một người chơi AI (Phase 16). Gắn vào `Session` của tài khoản bot như một tab đang mở (nên có mặt trên
  bản đồ, ai cũng thấy trong danh sách Quanh đây, xem được hồ sơ, thách đấu được), rồi cứ mỗi nhịp hỏi
  `HacLong.Bots.Brain` lệnh tiếp theo và gửi qua `Session.command/2` như client.

  Thỉnh thoảng nói một câu trong kênh thế giới; lời mời cược đấu thì từ chối sau vài giây. Vừa gục (bị đồ sát,
  thua quái…) thì đứng nghỉ ở Làng `RULES.bots.rest_after_death_s` giây rồi mới đi luyện tiếp (`Brain.rest_until/5`).

  Lịch chơi như người (DECISIONS "Bot chơi theo phiên"): mỗi phiên online `RULES.bots.schedule.online_h` giờ rồi thoát hẳn
  `offline_h` giờ (biến khỏi bản đồ, danh sách online), thoát khi đang rảnh (không trận, không ở tháp / phòng sự kiện, không
  đồ sát); lúc khởi động một phần bot đang offline (`start_offline`). Trong phiên thỉnh thoảng đứng treo `afk_min` phút
  (mỗi `afk_every_min` phút) ở chỗ không có trận. Quản trị gọi bot vào Huyết Nguyệt thì bot offline cũng vào lại.
  Bot gắn vào Session qua một tiến trình "tab" riêng (`tab`): thoát là tắt tab đó, như người đóng trình duyệt.

  Câu cá (DECISIONS "Bot câu cá, bot try hard"): hẹn lượt ra Biển Long Vương (`RULES.bots.fish`), báo Brain ô Long Vương /
  Đàn Cá Vàng đang có; thả câu xong thì giật cần sau khi cá cắn `react_ms` mili giây. Bot try hard (`RULES.bots.tryhard`)
  nghỉ ít hơn, leo Tháp và ra hồ thường hơn, giật cần nhanh hơn.
  """
  use GenServer, restart: :transient
  require Logger

  alias HacLong.Chat
  alias HacLong.Bots.Brain
  alias HacLong.Game.Session
  alias HacLong.World.{Maps, MapServer}

  @lines [
    "Có ai đi tổ đội không?",
    "Quái ở đây rơi đồ ổn đấy.",
    "Sắp lên cấp rồi!",
    "Bình máu giờ đắt quá…",
    "Ai biết chỗ luyện cấp nhanh không?",
    "Hôm nay may mắn ghê.",
    "Đợi quái vàng xâm lăng thôi.",
    "Chào mọi người!",
    "Vừa hạ được một con khó nhằn.",
    "Bản đồ Chất Việt đẹp phết."
  ]
  # trung bình khoảng 4 phút một câu (mỗi nhịp ~0,6 giây)
  @chat_chance 1 / 400
  @tower_every HacLong.Game.Data.rules().bots.play.tower_every_min
  # câu cá, bot try hard (DECISIONS "Bot câu cá, bot try hard")
  @fish HacLong.Game.Data.rules().bots.fish
  @tryhard HacLong.Game.Data.rules().bots.tryhard
  @feed_every HacLong.Game.Data.rules().bots.play.feed_every_min
  @tower_max HacLong.Game.Data.rules().bots.play.tower_max_min * 60_000
  # tự gỡ kẹt (DECISIONS "Đưa về Làng"): đứng yên quá chừng này thì về Làng
  @stuck_ms HacLong.Game.Data.rules().bots.play.stuck_min * 60_000
  @forge HacLong.Game.Data.rules().bots.forge
  # lịch chơi theo phiên (DECISIONS "Bot chơi theo phiên")
  @sched HacLong.Game.Data.rules().bots.schedule

  def start_link({uid, _name, _cls} = arg),
    do:
      GenServer.start_link(__MODULE__, arg, name: {:via, Registry, {HacLong.Bots.Registry, uid}})

  @impl true
  def init({uid, name, cls}) do
    Process.send_after(self(), :start, 1000 + :rand.uniform(4000))

    # `rest_until` theo đồng hồ đơn điệu (có thể là số âm trên máy ảo): mốc "chưa nghỉ" là lúc khởi động, không phải 0
    {:ok,
     %{
       uid: uid,
       name: name,
       cls: cls,
       tries: 0,
       deaths: nil,
       rest_until: System.monotonic_time(:millisecond),
       # lần leo Tháp Vô Tận tiếp theo (`RULES.bots.play.tower_every_min`)
       next_tower: next_in(System.monotonic_time(:millisecond), tower_every(uid)),
       # lượt ra Biển Long Vương câu cá tiếp theo, và lúc lượt đang câu kết thúc
       next_fish: next_in(System.monotonic_time(:millisecond), fish_every(uid)),
       fish_until: System.monotonic_time(:millisecond),
       # đã thả câu, đang chờ giật cần (`:reel`)
       reeling: false,
       # lần cho thú ăn tiếp theo (`play.feed_every_min`): ngay từ đầu được cho ăn
       next_feed: System.monotonic_time(:millisecond),
       # bản đồ đang đứng ở nhịp trước (gục thì biết gục ở đâu) và các chỗ đang tránh (`Brain.note_death/3`)
       last_map: nil,
       # lúc vào bản đồ tháp (Tháp Vô Tận / Quảng Trường / Lâu Đài / Kalima): ở quá `play.tower_max_min` phút thì ra cổng
       tower_since: nil,
       # tầng lúc vào Tháp Vô Tận lượt này (Brain ra cổng khi vừa lên qua hết một chặng 10 tầng, không ra ngay tầng vào)
       tower_from: nil,
       # dấu vết tiến triển ở nhịp trước và lúc nó bắt đầu không đổi (`unstick/4`)
       sig: nil,
       still_since: nil,
       deaths_at: %{fails: %{}, avoid: %{}},
       # phiên chơi: online / offline tới `next_switch`; tab: tiến trình gắn vào Session lúc online; treo máy tới `afk_until`
       online: :rand.uniform() >= @sched.start_offline,
       tab: nil,
       next_switch: nil,
       afk_until: System.monotonic_time(:millisecond),
       # rèn liên tục từ lúc nào; nghỉ rèn tới `no_forge_until` (DECISIONS "Bot rèn có giới hạn thời gian")
       forge_since: nil,
       no_forge_until: 0,
       next_afk: next_in(System.monotonic_time(:millisecond), @sched.afk_every_min)
     }}
  end

  # quản trị tắt bot (`HacLong.Bots.set(false)`): thoát game như người đóng trình duyệt rồi dừng hẳn (không khởi động lại)
  @impl true
  def handle_call(:shutdown, _from, s) do
    if s.tab, do: Process.exit(s.tab, :kill)
    {:stop, :normal, :ok, %{s | tab: nil}}
  end

  @impl true
  def handle_info(:start, s) do
    now = System.monotonic_time(:millisecond)

    if s.online do
      s = go_online(s, now)
      Phoenix.PubSub.subscribe(HacLong.PubSub, Session.topic(s.uid))
      send(self(), :tick)
      {:noreply, s}
    else
      # vừa khởi động mà đang "offline": vào lại sau một quãng ngẫu nhiên trong phiên offline
      Phoenix.PubSub.subscribe(HacLong.PubSub, Session.topic(s.uid))
      s = %{s | next_switch: now + round(:rand.uniform() * hours(@sched.offline_h))}
      send(self(), :wake)
      {:noreply, s}
    end
  catch
    # Session chưa mở được (vd. nạp nhân vật lỗi): thử lại sau, không làm sập cả nhóm bot
    kind, reason ->
      Logger.warning("bot #{s.uid} chưa vào được: #{inspect(kind)} #{inspect(reason)}")
      Process.send_after(self(), :start, 30_000)
      {:noreply, s}
  end

  # thả diều (DECISIONS "Đồi Sáo Diều…"): gió giật thì giữ dây
  def handle_info(:hold, s) do
    Session.command(s.uid, %{"act" => "kite_hold"})
    {:noreply, %{s | reeling: false}}
  catch
    _, _ -> {:noreply, %{s | reeling: false}}
  end

  def handle_info(:reel, s) do
    Session.command(s.uid, %{"act" => "fish_reel"})
    {:noreply, %{s | reeling: false}}
  catch
    _, _ -> {:noreply, %{s | reeling: false}}
  end

  # đang offline: tới giờ (hoặc quản trị gọi vào Huyết Nguyệt) thì vào lại, không thì hỏi lại sau một phút
  def handle_info(:wake, %{online: false} = s) do
    now = System.monotonic_time(:millisecond)

    # tới giờ chơi, bị gọi vào Huyết Nguyệt, Tiên nhân sắp / đang xâm chiếm (DECISIONS "Tứ Cực: bot online cho Tiên nhân"),
    # hoặc Công Thành Chiến đang đánh mà bot ở trong bang (DECISIONS "Bot vào Hỗn Chiến Thành, Công Thành Chiến")
    if now >= s.next_switch or HacLong.BloodMoon.bot_on?(s.uid) or HacLong.Poles.bots_call?() or
         siege_call?(s.uid) do
      send(self(), :tick)
      {:noreply, go_online(s, now)}
    else
      Process.send_after(self(), :wake, 60_000)
      {:noreply, s}
    end
  catch
    kind, reason ->
      Logger.warning("bot #{s.uid} chưa vào lại được: #{inspect(kind)} #{inspect(reason)}")
      Process.send_after(self(), :wake, 60_000)
      {:noreply, s}
  end

  def handle_info(:wake, s), do: {:noreply, s}

  # nhịp cũ còn trong hộp thư lúc vừa thoát: bỏ
  def handle_info(:tick, %{online: false} = s), do: {:noreply, s}

  def handle_info(:tick, s) do
    s = tick(s)
    {:noreply, s}
  catch
    kind, reason ->
      Logger.warning("bot #{s.uid}: #{inspect(kind)} #{inspect(reason)}")
      Process.send_after(self(), :tick, 3000)
      {:noreply, s}
  end

  # các tin khác phát cho người chơi (thông báo, cập nhật nhân vật…): bỏ qua
  def handle_info(_msg, s), do: {:noreply, s}

  defp tick(s) do
    p = Session.get(s.uid)
    now = System.monotonic_time(:millisecond)

    if now >= s.next_switch and leave_ok?(p, s.uid),
      do: go_offline(s, now),
      else: play(s, p, now)
  end

  defp play(s, p, now) do
    s = afk_turn(s, p, now)
    s = forge_turn(s, p, now)

    # vừa gục (về Làng): nghỉ một lúc rồi mới đi luyện tiếp; gục nhiều ở một chỗ thì tạm tránh chỗ đó
    s = note_death(s, p, now)

    s = %{
      s
      | rest_until: Brain.rest_until(s.rest_until, s.deaths, p, now, rest_mult(s.uid)),
        deaths: p && p.deaths
    }

    s = fish_turn(s, now)
    {dragon, school} = lake_tiles(p)
    {bird, flock} = HacLong.SkyEvent.tiles()
    snap = p && snapshot(p)

    # sự kiện (DECISIONS "Bot đi sự kiện"): Cổ Long, Mảnh Sao (chỉ hỏi khi đang ở đồi), Golden Invasion
    hill? = p != nil and p.pos.map == HacLong.Game.Kite.map_id()
    inv = HacLong.Invasion.status()
    name = if s.tries > 0, do: "#{s.name} #{s.tries}", else: s.name

    # Huyết Nguyệt (DECISIONS "Pháp Trường Huyết Nguyệt"): bot được quản trị gọi thì bỏ nghỉ / việc khác, vào Pháp Trường
    # tìm người gần nhất đồ sát (trong trận vẫn đánh như thường qua `Brain.decide/3`)
    # (đang đánh quái / leo Tháp thì bỏ ngang, đi luôn; trận đồ sát thì đánh cho xong)
    blood = p != nil and not HacLong.Slay.slaying?(p) and HacLong.BloodMoon.bot_on?(s.uid)

    # trăng đã lặn mà bot còn đứng ở Pháp Trường (đánh xong trận dở): về Làng, không đứng chơ vơ ở bản đồ không quái
    if p != nil and p.pos.map == HacLong.BloodMoon.map_id() and not HacLong.BloodMoon.open?() and
         not HacLong.Slay.slaying?(p) and (p.battle == nil or p.battle.over),
       do: Session.to_village(s.uid, "BLOOD_MOON")

    # Hỗn Chiến Thành đã xong / bot đã bị loại, Công Thành Chiến đã hết giờ mà bot còn đứng trong thành (đang dở trận lúc
    # kết thúc nên chưa được đưa về): về Làng
    if p != nil and arena_over?(p, s.uid) and not HacLong.Slay.slaying?(p) and
         (p.battle == nil or p.battle.over),
       do: Session.to_village(s.uid, "ARENA_OVER")

    cmd =
      cond do
        blood ->
          blood_step(
            s.uid,
            Brain.blood_job(
              p,
              snap,
              s.uid,
              HacLong.BloodMoon.locked_s(s.uid),
              HacLong.BloodMoon.altar_lit()
            )
          )

        # Tiên nhân đang xâm chiếm (DECISIONS "Tứ Cực: Tiên nhân được ưu tiên"): không đứng nghỉ sau khi gục, không treo
        # máy (máu thấp thì Brain tự hồi trước khi đi)
        # Công Thành Chiến (bot bang đang đánh): vào lại ngay sau khi gục, không nghỉ / treo máy
        Brain.resting?(p, s.rest_until, now) and not invading?() and not sieging?(p) ->
          nil

        # đang treo máy (đứng yên, không trận)
        now < s.afk_until and not invading?() and not sieging?(p) ->
          nil

        # Hỗn Chiến Thành / Công Thành Chiến: đồ sát người trong tầm làm ngay như Huyết Nguyệt (`blood_step/2`)
        true ->
          blood_step(
            s.uid,
            Brain.decide(p, snap, %{
              uid: s.uid,
              no_forge: now < s.no_forge_until,
              name: name,
              cls: s.cls,
              seed: s.uid,
              tower_due: now >= s.next_tower,
              feed_due: now >= s.next_feed,
              tower_stuck: s.tower_since != nil and now - s.tower_since > @tower_max,
              tower_from: s.tower_from,
              fishing: now < s.fish_until,
              dragon: dragon,
              school: school,
              bird: bird,
              flock: flock,
              # bot chờ `bots.events.delay_s` giây sau khi sự kiện mở (DECISIONS "Sự kiện khó theo CS thật" E)
              world_boss: world_boss_ready?(),
              stars: if(hill?, do: HacLong.SkyEvent.public().stars, else: []),
              # Golden Invasion + xâm lăng Rồng Đỏ / Phù Thủy Trắng (DECISIONS "Bot đi sự kiện: Rồng Đỏ, Phù Thủy Trắng")
              invasion: Map.merge(raid_maps(), if(inv_ready?(inv), do: inv.maps, else: %{})),
              tien: HacLong.Poles.tien_maps(),
              pole_wave: HacLong.Poles.wave_visits(),
              reeling: s.reeling,
              avoid: Brain.avoiding(s.deaths_at, now),
              struggle: Brain.struggling?(s.deaths_at, now)
            })
          )
      end

    s =
      case cmd && Session.command(s.uid, cmd) do
        # thả câu: giật cần sau khi cá cắn một lúc (phản xạ như người, chậm quá thì trượt)
        {%{ok: false}, nil} ->
          %{s | tries: s.tries + 1}

        # vừa vào tháp / cho thú ăn: hẹn lần sau
        {%{ok: true} = r, _} ->
          case cmd["act"] do
            "fish_cast" ->
              Process.send_after(self(), :reel, r.wait + react(s.uid))
              %{s | reeling: true}

            "kite_fly" ->
              Process.send_after(self(), :hold, r.wait + react(s.uid))
              %{s | reeling: true}

            "tower_enter" ->
              %{s | next_tower: next_in(now, tower_every(s.uid))}

            "pet_feed" ->
              %{s | next_feed: next_in(now, @feed_every)}

            _ ->
              s
          end

        _ ->
          s
      end

    if p && !p.battle && :rand.uniform() < @chat_chance, do: say(s, p)
    Process.send_after(self(), :tick, delay(p, cmd))
    in_tower = p != nil and p.pos.map == "tower"
    floor = in_tower && is_map(p[:tower]) && p.tower[:floor]

    s = %{
      s
      | last_map: p && p.pos.map,
        tower_since: if(in_tower, do: s.tower_since || now),
        tower_from: if(in_tower, do: s.tower_from || floor)
    }

    unstick(
      s,
      p,
      (Brain.resting?(p, s.rest_until, now) or now < s.afk_until) and not invading?(),
      now
    )
  end

  # ---------- Phiên chơi (DECISIONS "Bot chơi theo phiên") ----------

  defp hours([lo, hi]), do: round((lo + :rand.uniform() * (hi - lo)) * 3_600_000)

  # tab: tiến trình đứng thay trình duyệt (Session theo dõi nó; tắt nó là thoát game)
  defp go_online(s, now) do
    tab = spawn(fn -> tab_loop() end)
    Session.attach(s.uid, tab)

    %{
      s
      | online: true,
        tab: tab,
        next_switch: now + hours(@sched.online_h),
        sig: nil,
        still_since: nil
    }
  end

  defp go_offline(s, now) do
    if s.tab, do: Process.exit(s.tab, :kill)
    Process.send_after(self(), :wake, 60_000)
    %{s | online: false, tab: nil, next_switch: now + hours(@sched.offline_h), reeling: false}
  end

  defp tab_loop do
    receive do
      _ -> tab_loop()
    end
  end

  @doc false
  # thoát được lúc này: đang rảnh (không trận / trận đã xong, không ở tháp / phòng sự kiện, không đồ sát, không bị gọi vào
  # Huyết Nguyệt, không ở Hỗn Chiến Thành / Thành Hắc Long, bang không đang Công Thành)
  def leave_ok?(nil, _uid), do: true

  def leave_ok?(p, uid) do
    (p.battle == nil or p.battle.over) and p.pos.map != "tower" and
      p.pos.map != HacLong.BloodMoon.map_id() and not HacLong.Slay.slaying?(p) and
      not HacLong.BloodMoon.bot_on?(uid) and not HacLong.Poles.bots_call?() and
      not Brain.arena_map?(p.pos.map) and not sieging?(p)
  end

  # rèn liên tục quá `forge.session_max_min` phút: nghỉ rèn `forge.cooldown_min` phút (đi luyện, sự kiện, chuyển sinh…)
  defp forge_turn(s, nil, _now), do: s
  defp forge_turn(%{no_forge_until: t} = s, _p, now) when now < t, do: %{s | forge_since: nil}

  defp forge_turn(s, p, now) do
    cond do
      not Brain.forging?(p, %{seed: s.uid}) ->
        %{s | forge_since: nil}

      s.forge_since == nil ->
        %{s | forge_since: now}

      now - s.forge_since > @forge.session_max_min * 60_000 ->
        Logger.info(
          "bot #{s.uid} rèn quá #{@forge.session_max_min} phút: nghỉ rèn #{@forge.cooldown_min} phút"
        )

        %{s | forge_since: nil, no_forge_until: now + @forge.cooldown_min * 60_000}

      true ->
        s
    end
  end

  defp arena_over?(%{pos: %{map: m}} = p, uid) do
    cond do
      HacLong.ChaosCastle.map?(m) ->
        HacLong.ChaosCastle.status().phase == "idle" or
          (HacLong.ChaosCastle.fighting?() and not HacLong.ChaosCastle.alive?(uid))

      m == HacLong.CastleSiege.map_id() ->
        not HacLong.CastleSiege.fighting?()

      # Chiến Trường đã kết thúc (hoặc trận ở đây không phải của bang bot): về Làng
      HacLong.Battlefield.map?(m) ->
        bf = HacLong.Battlefield.live_at(m)
        bf == nil or p[:guild] == nil or HacLong.Battlefield.side_of(bf, p.guild.id) == nil

      true ->
        false
    end
  end

  # Công Thành Chiến đang đánh và bot ở trong bang (bang bot, DECISIONS "Bang của bot")
  defp sieging?(p),
    do:
      p != nil and p[:guild] != nil and
        (HacLong.CastleSiege.fighting?() or HacLong.Battlefield.live_for(p.guild.id) != nil)

  # bot offline: Công Thành Chiến đang đánh và bot ở trong bang (đọc database chỉ lúc đang đánh)
  defp siege_call?(uid),
    do:
      (HacLong.CastleSiege.fighting?() and HacLong.Guilds.member_of(uid) != nil) or
        (HacLong.Battlefield.any_live?() and bf_guild_live?(uid))

  # bang của bot có trận Chiến Trường đang đánh
  defp bf_guild_live?(uid) do
    case HacLong.Guilds.brief(uid) do
      %{id: gid} -> HacLong.Battlefield.live_for(gid) != nil
      _ -> false
    end
  end

  # có cực đang bị Tiên nhân đánh (`Poles.tien_maps/0`, đọc nhanh)
  defp invading?, do: HacLong.Poles.tien_maps() != []

  # treo máy: tới lượt mà đang rảnh ở bản đồ thường thì đứng `afk_min` phút (Tiên nhân đang xâm chiếm: không treo)
  defp afk_turn(s, p, now) do
    cond do
      now < s.afk_until or now < s.next_afk or invading?() ->
        s

      p != nil and p.battle == nil and p.pos.map != "tower" and not Brain.arena_map?(p.pos.map) and
          not sieging?(p) ->
        until = now + round(min_between(@sched.afk_min) * 60_000)
        %{s | afk_until: until, next_afk: next_in(until, @sched.afk_every_min)}

      true ->
        s
    end
  end

  defp min_between([lo, hi]), do: lo + :rand.uniform() * (hi - lo)

  # Tự gỡ kẹt: không nghỉ mà vị trí, máu, kinh nghiệm, vàng, lượt trận không đổi quá `play.stuck_min` phút thì về
  # Làng (Session.to_village: kết thúc trận như bỏ chạy, rời tháp / phòng sự kiện), bắt đầu đo lại.
  defp unstick(s, nil, _resting, _now), do: %{s | sig: nil, still_since: nil}
  defp unstick(s, _p, true, _now), do: %{s | sig: nil, still_since: nil}

  defp unstick(s, p, false, now) do
    # câu cá lâu một chỗ không phải kẹt: số cá câu được, Long Khí cũng là tiến triển
    sig =
      {p.pos, p.hp, p.xp, p.gold, p.level, p.battle && p.battle[:turn], p[:fish_caught],
       p[:long_khi]}

    cond do
      sig != s.sig ->
        %{s | sig: sig, still_since: now}

      now - s.still_since > @stuck_ms ->
        Logger.info("bot #{s.uid} kẹt ở #{p.pos.map} (#{p.pos.x}, #{p.pos.y}) quá lâu: về Làng")
        Session.to_village(s.uid, "BOT_STUCK")
        %{s | sig: nil, still_since: nil}

      true ->
        s
    end
  end

  # số lần gục tăng so với nhịp trước: gục ở bản đồ nhịp trước đứng
  defp note_death(%{deaths: d, last_map: m} = s, %{deaths: now_d}, now)
       when is_integer(d) and is_binary(m) and now_d > d,
       do: %{s | deaths_at: Brain.note_death(s.deaths_at, m, now)}

  defp note_death(s, _p, _now), do: s

  defp tryhard?(uid), do: Brain.tryhard?(uid)
  defp tower_every(uid), do: if(tryhard?(uid), do: @tryhard.tower_every_min, else: @tower_every)
  defp fish_every(uid), do: if(tryhard?(uid), do: @tryhard.fish_every_min, else: @fish.every_min)
  defp fish_stay(uid), do: if(tryhard?(uid), do: @tryhard.fish_stay_min, else: @fish.stay_min)
  defp rest_mult(uid), do: if(tryhard?(uid), do: @tryhard.rest_mult, else: 1)

  defp react(uid) do
    [lo, hi] = if tryhard?(uid), do: @tryhard.react_ms, else: @fish.react_ms
    lo + :rand.uniform(hi - lo + 1) - 1
  end

  # tới lượt ra hồ: câu trong `fish_stay` phút, hẹn lượt sau
  defp fish_turn(s, now) do
    if now >= s.next_fish,
      do: %{
        s
        | fish_until: next_in(now, fish_stay(s.uid)),
          next_fish: next_in(now, fish_every(s.uid))
      },
      else: s
  end

  # ô Long Vương / Đàn Cá Vàng đang có; chưa đủ cấp vào hồ thì khỏi hỏi
  defp lake_tiles(%{level: lv}) do
    lake = Maps.get(HacLong.LakeEvent.map_id())
    if lake && lv >= (lake[:min_level] || 1), do: HacLong.LakeEvent.tiles(), else: {nil, nil}
  end

  defp lake_tiles(_), do: {nil, nil}

  # Huyết Nguyệt (cả Hỗn Chiến Thành, Công Thành Chiến: `{:slay, uid}`): dịch chuyển vào Pháp Trường / đồ sát người trong
  # tầm làm ngay (không phải lệnh Session); còn lại
  # (đi tới, uống bình) trả lệnh cho Session như thường
  defp blood_step(uid, {:teleport, {x, y}}) do
    Session.teleport(uid, %{map: HacLong.BloodMoon.map_id(), x: x, y: y})
    nil
  end

  defp blood_step(uid, {:slay, target}) do
    HacLong.Slay.attack(uid, target)
    nil
  end

  defp blood_step(_uid, cmd), do: cmd

  # mốc ngẫu nhiên trong khoảng [lo, hi] phút kể từ `now`
  defp next_in(now, [lo, hi]), do: now + round((lo + :rand.uniform() * (hi - lo)) * 60_000)

  defp snapshot(%{pos: %{map: id}}) do
    m = Maps.get(id)
    if m && not m.private and id != "tower", do: MapServer.snapshot(id)
  end

  defp snapshot(_), do: nil

  # bản đồ còn quái xâm lăng (`HacLong.Raids`): `%{id => "run"}`
  @ev_delay HacLong.Game.Data.rules().bots.events.delay_s

  defp world_boss_ready? do
    case HacLong.WorldBoss.status() do
      %{alive: true} = b ->
        System.system_time(:millisecond) - (b[:bornAt] || 0) >= @ev_delay * 1000

      _ ->
        false
    end
  catch
    _, _ -> false
  end

  defp inv_ready?(%{active: true, ends_at: e}) when is_integer(e),
    do: System.system_time(:second) - (e - HacLong.Invasion.rules().minutes * 60) >= @ev_delay

  defp inv_ready?(_), do: false

  defp raid_maps do
    if Brain.raids?() do
      for {k, %{active: true, maps: ms, ends_at: e}} <- HacLong.Raids.status(),
          System.system_time(:second) - (e - HacLong.Raids.rule(k).minutes * 60) >= @ev_delay,
          {id, left} <- ms,
          left > 0,
          into: %{},
          do: {id, "run"}
    else
      %{}
    end
  catch
    _, _ -> %{}
  end

  # trong trận (kể cả đang chờ lượt đồ sát) thì hỏi lại nhanh
  defp delay(%{battle: %{}}, _), do: 700 + :rand.uniform(700)
  defp delay(_p, nil), do: 2000 + :rand.uniform(2000)
  # đi qua lại chờ (hết quái, chờ trùm / hết giờ): hỏi lại chậm
  defp delay(_p, %{"act" => "move", "wait" => true}), do: 3000 + :rand.uniform(2000)
  defp delay(_p, %{"act" => "move"}), do: 280 + :rand.uniform(220)
  defp delay(_p, _), do: 600 + :rand.uniform(600)

  # quản trị tắt bot chat (`HacLong.Bots.chat_on?/0`): không nói
  defp say(s, p) do
    if HacLong.Bots.chat_on?(),
      do: Chat.post(%{uid: s.uid, name: p.name, map: p.pos.map}, Enum.random(@lines))
  end
end
