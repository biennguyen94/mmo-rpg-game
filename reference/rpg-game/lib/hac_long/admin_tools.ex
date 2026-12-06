defmodule HacLong.AdminTools do
  @moduledoc """
  Công cụ vận hành cho tab Quản trị (DECISIONS "Quản trị: 13 tính năng"):

  - `bots/0` — bảng bot: cấp, CS, đang ở đâu, đang làm gì, vàng túi / tủ, ngọc, số lần gục.
  - `health/0` — sức khỏe server: người online, bộ nhớ, tiến trình, cơ sở dữ liệu, lỗi gần đây (`HacLong.ErrorLog`).
  - Bảo trì (`maintenance/0`, `schedule_maintenance/2`, `end_maintenance/1`): báo đếm ngược, tới giờ thì chặn người
    không phải quản trị vào game và ngắt kết nối họ; mở lại tùy chọn gửi quà đền bù. Lưu ở `admin_log` (op
    `maintenance`), giữ qua khởi động lại.
  - Thông báo hẹn giờ / lặp lại (`announcements/0`, `set_announcements/1`; op `announce_schedule`).
  - Ghi chú quản trị trên tài khoản (`notes/1`, op `note`, chỉ quản trị thấy).

  `HacLong.AdminTools.Clock` chạy mỗi 20 giây: báo đếm ngược bảo trì, bật bảo trì đúng giờ, gửi thông báo hẹn giờ.
  """
  import Ecto.Query

  alias HacLong.{Admin, Chat, Repo}
  alias HacLong.Game.{Session, Storage}

  # ---------- 🤖 Bảng bot ----------

  @doc "Mọi bot: tình trạng từ phiên đang chạy (bot tắt / chưa vào thì đọc từ database)."
  def bots do
    now = System.monotonic_time(:millisecond)

    for uid <- HacLong.Bots.user_ids() do
      p = safe(fn -> Session.get(uid) end) || load(uid)
      st = bot_state(uid)

      jewels =
        if p,
          do: Map.take(p.inv || %{}, ~w(jewel_bless jewel_soul jewel_chaos jewel_life)),
          else: %{}

      %{
        id: uid,
        name: p && p.name,
        cls: p && p.cls,
        level: p && p.level,
        rebirths: (p && Map.get(p, :rebirths)) || 0,
        map: p && p.pos && p.pos.map,
        gold: (p && p.gold) || 0,
        bank: (p && safe(fn -> Storage.gold(p) end)) || 0,
        jewels: jewels,
        deaths: (p && p.deaths) || 0,
        doing: doing(p, st, now)
      }
    end
  end

  defp load(uid) do
    case safe(fn -> HacLong.Game.Characters.load(uid) end) do
      {:ok, p} -> p
      %{} = p -> p
      _ -> nil
    end
  end

  defp bot_state(uid) do
    case Registry.lookup(HacLong.Bots.Registry, uid) do
      [{pid, _}] -> safe(fn -> :sys.get_state(pid, 1000) end)
      _ -> nil
    end
  end

  defp doing(nil, _st, _now), do: "chưa có nhân vật"
  defp doing(_p, nil, _now), do: "không chạy (bot đang tắt)"

  defp doing(p, st, now) do
    cond do
      Map.get(st, :online) == false -> "offline (giả lập thoát game)"
      p[:battle] && !p.battle[:over] -> "đang đánh #{p.battle.monster[:name]}"
      now < (Map.get(st, :rest_until) || 0) -> "nghỉ sau khi gục"
      now < (Map.get(st, :afk_until) || 0) -> "treo máy"
      now < (Map.get(st, :fish_until) || 0) -> "câu cá"
      p.pos.map == "tower" -> "leo Tháp"
      p.pos.map == "village" -> "ở Làng (mua bán, rèn, cất vàng)"
      true -> "luyện quái"
    end
  end

  # ---------- 🩺 Sức khỏe server ----------

  @doc "Online, bộ nhớ, tiến trình, hàng đợi, thời gian chạy, cơ sở dữ liệu (độ trễ), lỗi gần đây."
  def health do
    {up_ms, _} = :erlang.statistics(:wall_clock)
    mem = :erlang.memory()
    t0 = System.monotonic_time(:microsecond)

    db =
      try do
        Repo.query!("select 1")
        %{ok: true, ms: Float.round((System.monotonic_time(:microsecond) - t0) / 1000, 1)}
      rescue
        e -> %{ok: false, error: Exception.message(e) |> String.slice(0, 200)}
      end

    # "Đang online" gồm cả bot đang chơi: tách người thật / bot online; `bots` = số tài khoản bot trong DB
    on = safe(fn -> Session.online(100_000) end) || %{count: 0, players: []}
    bot_ids = MapSet.new(HacLong.Bots.user_ids())
    bots_on = Enum.count(on.players, &MapSet.member?(bot_ids, &1.id))

    %{
      online: on.count,
      humans: on.count - bots_on,
      bots_online: bots_on,
      bots: MapSet.size(bot_ids),
      memory_mb: round(mem[:total] / 1_048_576),
      processes: :erlang.system_info(:process_count),
      run_queue: :erlang.statistics(:run_queue),
      uptime_min: div(up_ms, 60_000),
      db: db,
      errors: HacLong.ErrorLog.recent()
    }
  end

  # ---------- 🛠 Bảo trì ----------

  @mkey {__MODULE__, :maintenance}

  @doc "`%{on, at (ms, giờ bắt đầu nếu đang hẹn), msg}`."
  def maintenance do
    case :persistent_term.get(@mkey, :unset) do
      :unset ->
        m = load_maintenance()
        :persistent_term.put(@mkey, m)
        m

      m ->
        m
    end
  end

  defp load_maintenance do
    case Admin.recent_op("maintenance_state", 1) do
      [%{params: %{"on" => on} = p}] -> %{on: on == true, at: p["at"], msg: p["msg"] || ""}
      _ -> off()
    end
  rescue
    _ -> off()
  catch
    :exit, _ -> off()
  end

  defp off, do: %{on: false, at: nil, msg: ""}

  @doc "Đang bảo trì (chặn người không phải quản trị)."
  def maintenance_on?, do: maintenance().on

  @doc "Hẹn bảo trì sau `minutes` phút (0 = ngay). Trả trạng thái mới (để ghi `admin_log`)."
  def schedule_maintenance(minutes, msg) when is_integer(minutes) and minutes >= 0 do
    at = System.system_time(:millisecond) + minutes * 60_000
    m = %{on: minutes == 0, at: at, msg: String.slice(to_string(msg || ""), 0, 200)}
    :persistent_term.put(@mkey, m)

    if minutes == 0,
      do: start_maintenance(),
      else:
        Chat.system(
          "🛠 Server bảo trì sau #{minutes} phút#{if m.msg != "", do: ": " <> m.msg, else: "."} Hãy về chỗ an toàn."
        )

    {:ok, m}
  end

  @doc "Hết bảo trì; `gift` (vàng) > 0 thì gửi quà đền bù cho mọi người."
  def end_maintenance(gift \\ 0) do
    :persistent_term.put(@mkey, off())
    Chat.system("✅ Server đã mở lại. Cảm ơn mọi người đã chờ!")

    if is_integer(gift) and gift > 0,
      do:
        HacLong.Mailbox.send_all(%{
          subject: "Quà đền bù bảo trì",
          body: "Cảm ơn bạn đã chờ server bảo trì.",
          gold: gift
        })

    {:ok, off()}
  end

  # tới giờ: bật chặn, ngắt kết nối người không phải quản trị (phiên lưu lại như thoát game)
  defp start_maintenance do
    m = %{maintenance() | on: true}
    :persistent_term.put(@mkey, m)
    Chat.system("🛠 Server bắt đầu bảo trì#{if m.msg != "", do: ": " <> m.msg, else: ""}.")

    admins = MapSet.new(admin_rows())

    # lưu trạng thái (đồng hồ tự bật thì không có quản trị nào ra lệnh): khởi động lại vẫn đang bảo trì
    safe(fn ->
      Admin.log!(
        %{id: 0, username: "hệ thống"},
        "maintenance_state",
        nil,
        %{"on" => true, "at" => m.at, "msg" => m.msg},
        nil
      )
    end)

    for %{id: id} <- (safe(fn -> Session.online(1_000_000) end) || %{players: []}).players,
        id not in admins do
      HacLongWeb.Endpoint.broadcast("user_socket:#{id}", "disconnect", %{})
    end

    :ok
  end

  # dòng người chơi (nhân vật) thuộc tài khoản quản trị
  defp admin_rows do
    Repo.all(
      from u in "users",
        left_join: a in "users",
        on: a.id == u.account_id,
        where: u.role == "admin" or a.role == "admin",
        select: u.id
    )
  end

  # gọi mỗi nhịp đồng hồ: đếm ngược 10 / 5 / 3 / 1 phút rồi bật
  @doc false
  def tick_maintenance(last_warn) do
    m = maintenance()

    cond do
      m.on or m.at == nil ->
        last_warn

      true ->
        left = m.at - System.system_time(:millisecond)
        mins = div(left + 59_999, 60_000)

        cond do
          left <= 0 ->
            start_maintenance()
            nil

          mins in [10, 5, 3, 1] and last_warn != mins ->
            Chat.system("🛠 Server bảo trì sau #{mins} phút. Hãy về chỗ an toàn.")
            mins

          true ->
            last_warn
        end
    end
  end

  # ---------- 📢 Thông báo hẹn giờ / lặp lại ----------

  @akey {__MODULE__, :announce}

  @doc "Danh sách: `[%{id, text, every_min | nil, at \"HH:MM\" (giờ Việt Nam) | nil}]`."
  def announcements do
    case :persistent_term.get(@akey, :unset) do
      :unset ->
        l =
          try do
            case Admin.recent_op("announce_state", 1) do
              [%{params: %{"list" => l}}] when is_list(l) ->
                Enum.map(l, &norm_ann/1) |> Enum.reject(&is_nil/1)

              _ ->
                []
            end
          rescue
            _ -> []
          end

        :persistent_term.put(@akey, l)
        l

      l ->
        l
    end
  end

  @doc "Đặt cả danh sách (quản trị sửa / thêm / xóa). Trả danh sách đã chuẩn hóa hoặc lỗi."
  def set_announcements(list) when is_list(list) do
    l = Enum.map(list, &norm_ann/1)

    if Enum.any?(l, &is_nil/1) do
      {:error, "Mỗi thông báo cần chữ và lặp lại (phút ≥ 10) hoặc giờ HH:MM."}
    else
      :persistent_term.put(@akey, l)
      {:ok, l}
    end
  end

  def set_announcements(_), do: {:error, "Danh sách không hợp lệ."}

  defp norm_ann(%{"text" => t} = a) when is_binary(t) and t != "" do
    every = a["every_min"]
    at = a["at"]

    every = if is_integer(every) and every >= 10, do: every
    at = if is_binary(at) and Regex.match?(~r/^([01]\d|2[0-3]):[0-5]\d$/, at), do: at

    if every || at,
      do: %{
        "id" => a["id"] || Integer.to_string(System.unique_integer([:positive])),
        "text" => String.slice(String.trim(t), 0, 200),
        "every_min" => every,
        "at" => at
      }
  end

  defp norm_ann(_), do: nil

  # mỗi nhịp đồng hồ: gửi thông báo tới lượt (`sent`: id → phút server gửi lần cuối / ngày-giờ đã gửi)
  @doc false
  def tick_announcements(sent) do
    now_min = div(System.system_time(:second), 60)
    vn = DateTime.add(DateTime.utc_now(), 7 * 3600)
    hhmm = Calendar.strftime(vn, "%H:%M")
    day = Date.to_iso8601(DateTime.to_date(vn))

    Enum.reduce(announcements(), sent, fn a, sent ->
      id = a["id"]

      cond do
        a["every_min"] && now_min - Map.get(sent, id, 0) >= a["every_min"] ->
          Chat.system("📢 " <> a["text"])
          Map.put(sent, id, now_min)

        a["at"] == hhmm and Map.get(sent, {id, :day}) != day ->
          Chat.system("📢 " <> a["text"])
          Map.put(sent, {id, :day}, day)

        true ->
          sent
      end
    end)
  end

  # ---------- 📝 Ghi chú quản trị ----------

  @doc "Ghi chú trên tài khoản `uid` (mới nhất trước): `[%{at, by, text}]`."
  def notes(uid) when is_integer(uid) do
    Repo.all(
      from l in "admin_log",
        left_join: u in "users",
        on: u.id == l.admin_id,
        where: l.op == "note" and l.target_id == ^uid,
        order_by: [desc: l.id],
        limit: 30,
        select: %{at: l.inserted_at, by: coalesce(l.admin_name, u.username), params: l.params}
    )
    |> Enum.map(fn r -> %{at: r.at, by: r.by, text: (r.params || %{})["text"]} end)
    # lệnh bị từ chối (chữ trống) vẫn có dòng nhật ký: bỏ qua
    |> Enum.filter(&(is_binary(&1.text) and String.trim(&1.text) != ""))
  rescue
    _ -> []
  end

  # ---------- 📅 Lịch sự kiện hôm nay ----------

  @doc "Sự kiện đang mở / sắp mở: `[%{id, name, at (lần mở sau, unix), state, until (đang mở: giờ đóng, unix), guide}]`."
  def events do
    now = DateTime.utc_now()
    unix = DateTime.to_unix(now)

    # đang mở: `until` = giờ đóng (unix) — cột "Lúc" ghi giờ đóng, không ghi lần mở sau (DECISIONS "Lịch sự kiện: giờ đóng")
    win = fn mod ->
      case mod.window(now) do
        %{closes_at: c} -> {mod.next_open(now), "đang mở (còn cho vào)", c}
        _ -> {mod.next_open(now), "", nil}
      end
    end

    rows = [
      fn ->
        {at, st, until} = win.(HacLong.Game.DevilSquare)
        {"ds", "😈 Quảng Trường Quỷ", at, st, until}
      end,
      fn ->
        {at, st, until} = win.(HacLong.Game.BloodCastle)
        {"bc", "🏰 Lâu Đài Máu", at, st, until}
      end,
      fn ->
        st = HacLong.ChaosCastle.status()

        case st.phase do
          "entry" -> {"cc", "⚔ Hỗn Chiến Thành", st[:next_at], "đang cho vào", st[:starts_at]}
          "fight" -> {"cc", "⚔ Hỗn Chiến Thành", st[:next_at], "đang hỗn chiến", st[:ends_at]}
          _ -> {"cc", "⚔ Hỗn Chiến Thành", st[:next_at] || st[:starts_at], "", nil}
        end
      end,
      fn ->
        st = HacLong.CastleSiege.status()
        fight = st.phase == "fight"

        {"cs", "👑 Công Thành Chiến", st[:next_at], if(fight, do: "đang đánh", else: ""),
         if(fight, do: st[:ends_at])}
      end,
      fn ->
        iv = safe(fn -> HacLong.Invasion.status() end) || %{}
        on = iv[:active] == true

        {"invasion", "✨ Golden Invasion", DateTime.to_unix(HacLong.Invasion.next_start(now)),
         if(on, do: "đang diễn ra", else: ""), if(on, do: iv[:ends_at])}
      end,
      fn ->
        st = HacLong.WorldBoss.status()
        ms = fn t -> t && div(t, if(t > 10_000_000_000, do: 1000, else: 1)) end
        alive = st[:alive] == true

        {"world_boss", "🐲 Trùm thế giới", ms.(st[:nextAt]),
         if(alive, do: "đang xuất hiện", else: ""), if(alive, do: ms.(st[:endsAt]))}
      end,
      fn ->
        {"tranh_ba", "🏆 Tứ Cực Tranh Bá", HacLong.Poles.next_tranh_ba(), "", nil}
      end,
      # Tứ Cực (DECISIONS "Tứ Cực: Tiên nhân")
      fn ->
        iv = safe(fn -> HacLong.Poles.invasion() end) || %{}
        on = iv[:active] == true

        {"tien_nhan", "🌫 Tiên nhân xâm chiếm Tứ Cực", iv[:next_at],
         if(on, do: "đang xâm chiếm", else: ""), if(on, do: iv[:ends_at])}
      end,
      # Long Vương / Chim Lạc (DECISIONS "Menu Sự kiện: Long Vương, Chim Lạc, Chiến trường"): giờ ngẫu nhiên mỗi giờ,
      # chỉ hiện giờ khi đã báo trước
      fn ->
        m = HacLong.LakeEvent.menu()
        up = m.left > 0

        {"long_vuong", "🐉 Long Vương nổi", m.next_at,
         cond do
           up -> "đang nổi"
           m.next_at -> "sắp nổi (đồ sát mở)"
           true -> "mỗi giờ, giờ ngẫu nhiên"
         end, if(up, do: unix + div(m.left, 1000))}
      end,
      fn ->
        m = HacLong.SkyEvent.menu()
        up = m.left > 0

        {"chim_lac", "🕊 Chim Lạc lượn", m.next_at,
         cond do
           up -> "đang lượn"
           m.next_at -> "sắp lượn (đồ sát mở)"
           true -> "mỗi giờ, giờ ngẫu nhiên"
         end, if(up, do: unix + div(m.left, 1000))}
      end,
      fn ->
        m = HacLong.Battlefield.menu()

        {"bf", "⚔ Chiến trường bang", m.next_at,
         if(m.live > 0, do: "#{m.live} trận đang đánh", else: "theo lời tuyên chiến"),
         if(m.live > 0, do: m.ends_at)}
      end,
      fn ->
        bm = HacLong.BloodMoon.public()

        {"blood_moon", "🩸 Huyết Nguyệt", nil,
         if(bm.open, do: "đang mở", else: if(bm[:daily], do: "hằng ngày #{bm.daily}", else: "")),
         if(bm.open and (bm[:left] || 0) > 0, do: unix + div(bm.left, 1000))}
      end
    ]

    raids =
      for {k, r} <- HacLong.Game.Data.rules().raids, is_map(r), r[:name] do
        fn ->
          {"raid_#{k}", "#{r[:icon] || "🐉"} " <> r.name,
           DateTime.to_unix(HacLong.Raids.next_start(to_string(k), now)), "", nil}
        end
      end

    tet =
      if HacLong.TienLen.Tet.on?() do
        gt = HacLong.TienLen.Tet.client().giao_thua

        gt_unix =
          with s when is_binary(s) <- gt,
               {:ok, d, _} <- DateTime.from_iso8601(s),
               do: DateTime.to_unix(d),
               else: (_ -> nil)

        [fn -> {"lion", "🦁 Múa lân (Làng)", next_lion(unix), "", nil} end] ++
          if(gt_unix && gt_unix > unix,
            do: [fn -> {"giao_thua", "🧨 Giao thừa", gt_unix, "", nil} end],
            else: []
          )
      else
        []
      end

    (rows ++ raids ++ tet)
    |> Enum.map(fn f -> safe(f) end)
    |> Enum.reject(&is_nil/1)
    |> Enum.map(fn {id, name, at, state, until} ->
      # D3: quản trị tắt lần mở theo lịch (`HacLong.EventSwitch`)
      off = HacLong.EventSwitch.off?(id)

      %{
        id: id,
        name: name,
        at: if(off and state == "", do: nil, else: at),
        state: if(off and state == "", do: "tạm nghỉ", else: state),
        until: until,
        guide: id != nil,
        off: off,
        can_off: id in HacLong.EventSwitch.ids()
      }
    end)
    # đang mở (có giờ đóng) trước, rồi theo giờ mở; không có giờ (giờ ngẫu nhiên, theo tuyên chiến) cuối
    |> Enum.sort_by(&{is_nil(&1.until), &1.at || 9_999_999_999})
  end

  # múa lân (tetmap.js): mỗi 2 giờ từ 8h tới 22h giờ Việt Nam
  defp next_lion(unix) do
    vn = unix + 7 * 3600
    day = div(vn, 86_400) * 86_400

    Enum.find_value(0..1, fn d ->
      Enum.find_value([8, 10, 12, 14, 16, 18, 20, 22], fn h ->
        t = day + d * 86_400 + h * 3600 - 7 * 3600
        if t > unix, do: t
      end)
    end)
  end

  # ---------- 📊 Kinh tế toàn server ----------

  @doc """
  Tổng vàng (túi nhân vật, Thủ Kho), tổng ngọc, dòng vàng theo nguồn `days` ngày (`HacLong.Audit.stats/1`), và cảnh báo:
  tài khoản người chơi (không tính bot) tăng ròng hơn `RULES.admin_tools.anomaly_gold_day` vàng trong 24 giờ.
  """
  def economy(days \\ 1) do
    bots = HacLong.Bots.user_ids()

    carried =
      Repo.one(
        from c in "characters",
          where: c.user_id not in ^bots,
          select: type(coalesce(sum(c.gold), 0), :integer)
      )

    banked =
      Repo.one(
        from a in "account_storage",
          where: a.account_id not in ^bots,
          select: type(coalesce(sum(a.gold), 0), :integer)
      )

    jewels =
      for j <- ~w(jewel_bless jewel_soul jewel_chaos jewel_life jewel_creation), into: %{} do
        n =
          Repo.one(
            from c in "characters",
              where: c.user_id not in ^bots,
              select:
                type(
                  coalesce(sum(fragment("COALESCE((?->>?)::bigint, 0)", c.inv, ^j)), 0),
                  :integer
                )
          )

        {j, n}
      end

    {limit, anomalies} = gold_anomalies(bots)

    %{
      carried: carried,
      banked: banked,
      jewels: jewels,
      flow: HacLong.Audit.stats(days),
      anomaly_limit: limit,
      anomalies: anomalies
    }
  end

  defp tools_rule(k, d), do: Map.get(HacLong.Game.Data.rules()[:admin_tools] || %{}, k, d)

  # nhân vật người chơi tăng ròng hơn `anomaly_gold_day` vàng trong 24 giờ. Không tính vàng do quản trị cộng
  # (lý do "ADMIN", anh yêu cầu 2026-12-05): quản trị tự cộng / tặng thì không phải bất thường cần báo.
  defp gold_anomalies(bots) do
    limit = tools_rule(:anomaly_gold_day, 20_000_000)
    since = DateTime.add(DateTime.utc_now(), -86_400, :second)

    anomalies =
      Repo.all(
        from l in "gold_log",
          left_join: c in "characters",
          on: c.user_id == l.user_id,
          where:
            l.inserted_at >= ^since and l.user_id not in ^bots and
              l.reason not in ["BASELINE", "CARRY", "ADMIN"],
          group_by: [l.user_id, c.name],
          having: sum(l.delta) > ^limit,
          order_by: [desc: sum(l.delta)],
          limit: 20,
          select: %{user_id: l.user_id, name: c.name, net: type(sum(l.delta), :integer)}
      )

    {limit, anomalies}
  end

  # ---------- 🔴 Cảnh báo tự động (D4) ----------

  @doc """
  D4 (DECISIONS "Quản trị D1–D4"): cảnh báo cho chấm đỏ Menu → Quản trị: báo cáo chưa xử lý, nhân vật tăng vàng bất
  thường (như thẻ 📊 Kinh tế), lỗi server trong 60 phút qua ≥ `admin_tools.alert_errors_hour`. Đệm `alert_cache_s` giây.
  Trả `%{n, items: [%{kind, key, text}]}`; `key` để quản trị bấm "Đã xem" ẩn cảnh báo ở giao diện (đổi khi có chuyện
  mới: số báo cáo khác, vàng tăng thêm một mức ngưỡng, lỗi ở giờ khác).
  """
  def alerts do
    key = {__MODULE__, :alerts}
    now = System.monotonic_time(:second)
    ttl = tools_rule(:alert_cache_s, 60)

    case :persistent_term.get(key, nil) do
      {t, v} when now - t < ttl ->
        v

      _ ->
        v = build_alerts()
        :persistent_term.put(key, {now, v})
        v
    end
  end

  defp build_alerts do
    reports = safe(fn -> length(HacLong.Moderation.open_reports()) end) || 0
    {limit, gold} = safe(fn -> gold_anomalies(HacLong.Bots.user_ids()) end) || {0, []}
    hour_ago = System.os_time(:millisecond) - 3_600_000
    errs = Enum.count(HacLong.ErrorLog.recent(), &(&1.at >= hour_ago))
    err_limit = tools_rule(:alert_errors_hour, 5)

    items =
      if(reports > 0,
        do: [%{kind: "reports", key: "reports:#{reports}", text: "#{reports} báo cáo chưa xử lý"}],
        else: []
      ) ++
        Enum.map(gold, fn a ->
          %{
            kind: "gold",
            # ẩn rồi thì chỉ hiện lại khi người này tăng thêm một mức ngưỡng nữa
            key: "gold:#{a.user_id}:#{div(a.net, max(limit, 1))}",
            text:
              "#{a.name || "#" <> to_string(a.user_id)} tăng #{a.net} vàng / 24 giờ (ngưỡng #{limit})"
          }
        end) ++
        if(errs >= err_limit,
          do: [
            %{
              kind: "errors",
              key: "errors:#{div(System.os_time(:second), 3600)}",
              text: "#{errs} lỗi server trong 60 phút qua (ngưỡng #{err_limit})"
            }
          ],
          else: []
        )

    %{n: length(items), items: items}
  end

  # ---------- 📈 Thống kê thật từ người chơi ----------

  @doc "Số nhân vật theo lớp, theo mốc CS, theo khoảng cấp; đồ sát thật theo lớp (`pk_matches`); trung bình lần gục."
  def stats do
    bots = HacLong.Bots.user_ids()

    chars =
      Repo.all(
        from c in "characters",
          where: c.user_id not in ^bots,
          select: %{cls: c.cls, cs: c.rebirths, level: c.level, deaths: c.deaths}
      )

    band = fn cs ->
      cond do
        cs == 0 -> "0"
        cs <= 5 -> "1–5"
        cs <= 10 -> "6–10"
        cs <= 30 -> "11–30"
        cs <= 50 -> "31–50"
        true -> "51+"
      end
    end

    by_cls =
      chars
      |> Enum.group_by(& &1.cls)
      |> Map.new(fn {k, l} ->
        {k,
         %{n: length(l), deaths: div(Enum.sum(Enum.map(l, &(&1.deaths || 0))), max(length(l), 1))}}
      end)

    by_cs = chars |> Enum.frequencies_by(&band.(&1.cs || 0))
    by_lv = chars |> Enum.frequencies_by(&(div(max((&1.level || 1) - 1, 0), 20) * 20 + 1))

    pk =
      Repo.all(
        from m in "pk_matches",
          join: a in "characters",
          on: a.user_id == m.a_id,
          join: b in "characters",
          on: b.user_id == m.b_id,
          where: not is_nil(m.winner_id),
          select: %{a: a.cls, b: b.cls, a_id: m.a_id, w: m.winner_id}
      )

    pvp =
      pk
      |> Enum.flat_map(fn r -> [{r.a, r.w == r.a_id}, {r.b, r.w != r.a_id}] end)
      |> Enum.group_by(&elem(&1, 0), &elem(&1, 1))
      |> Map.new(fn {k, l} ->
        {k, %{n: length(l), win: Enum.count(l, & &1) / max(length(l), 1)}}
      end)

    %{
      players: length(chars),
      by_cls: by_cls,
      by_cs: by_cs,
      by_lv: by_lv,
      pvp: pvp,
      pk_total: length(pk)
    }
  end

  # ---------- 👥 Tài khoản nghi nhiều nick ----------

  @doc "Nhóm tài khoản (không tính bot) cùng IP đăng nhập gần nhất, kèm lì xì qua lại trong nhóm (30 ngày)."
  def ip_groups do
    rows =
      Repo.all(
        from u in "users",
          where: not is_nil(u.last_ip) and is_nil(u.account_id) and u.role != "bot",
          select: %{id: u.id, username: u.username, ip: u.last_ip, last: u.last_login_at}
      )

    since = DateTime.add(DateTime.utc_now(), -30 * 86_400, :second)

    rows
    |> Enum.group_by(& &1.ip)
    |> Enum.filter(fn {_, l} -> length(l) > 1 end)
    |> Enum.map(fn {ip, l} ->
      ids = Enum.flat_map(l, &[&1.id | HacLong.Accounts.account_rows(&1.id)]) |> Enum.uniq()

      lixi =
        Repo.one(
          from x in "lixi_log",
            where: x.from_id in ^ids and x.to_id in ^ids and x.inserted_at >= ^since,
            select: %{n: count(), gold: type(coalesce(sum(x.amount), 0), :integer)}
        )

      %{
        ip: mask_ip(ip),
        accounts: Enum.map(l, &Map.take(&1, [:id, :username, :last])),
        lixi: lixi
      }
    end)
    |> Enum.sort_by(&(-length(&1.accounts)))
  end

  # che bớt IP khi hiện (đủ để nhận ra cùng IP, không lộ hết)
  defp mask_ip(ip) do
    case String.split(ip, ".") do
      [a, b, _, d] -> "#{a}.#{b}.*.#{d}"
      _ -> String.slice(ip, 0, 12) <> "…"
    end
  end

  # ---------- 🧪 Hành trình mô phỏng (chạy nền từ Quản trị) ----------

  @doc """
  Một hành trình mô phỏng lớp `cls` tới `rebirths` lần chuyển sinh (`HacLong.Game.Journey`, như
  scripts/balance/journey_cs100.exs): số trận, số lần gục, giờ Tự đánh ước tính (mỗi lượt `auto.tick_ms.battle` ms, mỗi
  trận thêm 6 bước đi + một nhịp nghỉ).
  """
  def journey(cls, rebirths) do
    :rand.seed(:exsss, {7, 7, 7})
    r = HacLong.Game.Journey.run(cls, rebirths: rebirths, max_fights: 400_000, players: true)
    t = HacLong.Game.Data.rules().auto.tick_ms
    secs = (r.turns * t.battle + r.fights * (6 * t.move + t.idle)) / 1000

    %{
      cls: cls,
      fights: r.fights,
      deaths: r.deaths,
      rebirths: r.rebirths,
      done: r.done,
      hours: Float.round(secs / 3600, 1)
    }
  end

  # ---------- 🔁 Lịch sử đồ, vàng (khôi phục) ----------

  @doc "Lịch sử đồ hiếm (vào / ra, lý do) và vàng của nhân vật `uid` (mới nhất trước)."
  def history(uid) when is_integer(uid) do
    gear =
      Repo.all(
        from g in "gear_log",
          where: g.user_id == ^uid,
          order_by: [desc: g.id],
          limit: 60,
          select: %{
            at: g.inserted_at,
            uid: g.uid,
            base: g.base,
            rarity: g.rarity,
            action: g.action,
            reason: g.reason,
            ref: g.ref
          }
      )
      |> Enum.map(fn g ->
        Map.put(g, :name, (HacLong.Game.Data.item(g.base) || %{name: g.base})[:name])
      end)

    %{gear: gear, gold: HacLong.Audit.gold_history(uid, 60)}
  end

  defp safe(f) do
    f.()
  rescue
    _ -> nil
  catch
    :exit, _ -> nil
  end
end

defmodule HacLong.AdminTools.Clock do
  @moduledoc "Nhịp 20 giây cho `HacLong.AdminTools`: đếm ngược / bật bảo trì, thông báo hẹn giờ."
  use GenServer

  def start_link(_), do: GenServer.start_link(__MODULE__, :ok, name: __MODULE__)

  @impl true
  def init(:ok) do
    Process.send_after(self(), :tick, 20_000)
    {:ok, %{warn: nil, sent: %{}}}
  end

  @impl true
  def handle_info(:tick, s) do
    Process.send_after(self(), :tick, 20_000)

    s =
      try do
        %{
          s
          | warn: HacLong.AdminTools.tick_maintenance(s.warn),
            sent: HacLong.AdminTools.tick_announcements(s.sent)
        }
      rescue
        _ -> s
      end

    {:noreply, s}
  end
end
