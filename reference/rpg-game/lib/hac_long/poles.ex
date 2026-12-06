defmodule HacLong.Poles do
  @moduledoc """
  Tứ Cực (DECISIONS "Tứ Cực: canh cực"): bốn cực Đông / Nam / Tây / Bắc, mỗi cực một ghế chủ cực giữ bằng hình nhân
  (phân thân, bản nhân vật lúc đặt). Số luật ở `RULES.poles`, thông tin cực ở `POLES` (`poles.json`).

  - Ghế trống: thần thú Hộ Cực giữ (hình nhân Võ Đường lớp `beast.cls`, mức `beast_mode`, ở CS người khiêu chiến); thắng
    một trận là lên ghế.
  - Có chủ: thắng hình nhân chủ cực `win_streak` trận liên tiếp (thua là chuỗi về 0; cực bị Tiên nhân chiếm đóng chỉ cần
    `occupied_streak`). Máu hình nhân đầy mỗi trận. Mỗi người `tries_per_day` lượt mỗi cực mỗi ngày (giờ VN), lượt tính
    lúc vào trận. Người vừa lên được miễn khiêu chiến `shield_min` phút. Chủ cực đổi thì chuỗi của mọi người xóa.
  - Mỗi tài khoản giữ tối đa một cực; đang giữ cực thì không khiêu chiến cực khác.
  - Chuỗi của ai đạt `alert_streak` thì thư báo chủ cực (người thật). Chủ cực ở cực mình gia cố được `reinforce_per_day`
    lần mỗi ngày: xóa chuỗi mọi người, cập nhật hình nhân.
  - Thưởng ngày (`payout_hour` giờ VN) gửi thư cho chủ cực người thật; bot giữ cực không nhận gì. Cực Ấn hình nhân thủ
    thắng dồn vào thưởng ngày. Mất cực: thư lộc truyền thừa theo số ngày đã giữ.
  - Chiếm đóng / Linh Khí / phó tướng (Tiên nhân xâm chiếm) và Tranh Bá dùng chung trạng thái này.

  Trạng thái trong bộ nhớ (một tiến trình), ghi xuống `pole_seats` mỗi lần đổi; `pole_history` là bia ghi danh. Tra cứu
  nhanh ai đang giữ cực (`held_by/1`, `buff/1`) qua `:persistent_term`.
  """
  use GenServer
  require Logger
  import Ecto.Query

  alias HacLong.Repo
  alias HacLong.Game.Data

  @dirs ~w(dong nam tay bac)
  @utc_offset 7 * 3600
  @held_key {__MODULE__, :held}
  @tien_key {__MODULE__, :tien_maps}
  @wave_key {__MODULE__, :wave_visits}
  @effigy_key {__MODULE__, :effigy}
  @call_key {__MODULE__, :bot_call}

  def dirs, do: @dirs
  def rules, do: Data.rules().poles
  def info(dir), do: Data.pole(dir)

  # ---------- giờ ----------
  def now_s, do: System.os_time(:second)

  @doc "Ngày (giờ Việt Nam) của mốc `now` (giây unix), dạng \"YYYY-MM-DD\"."
  def day(now \\ now_s()),
    do: (now + @utc_offset) |> DateTime.from_unix!() |> DateTime.to_date() |> Date.to_iso8601()

  def hour(now \\ now_s()), do: (now + @utc_offset) |> DateTime.from_unix!() |> Map.get(:hour)

  # ---------- tra nhanh ----------
  @doc "Cực mà nhân vật `uid` đang giữ (\"dong\"…), nil nếu không."
  def held_by(uid), do: Map.get(:persistent_term.get(@held_key, %{}), uid)

  @doc """
  Hình nhân của chủ cực `uid` dựng lúc nhân vật ở cấp / số lần chuyển sinh nào (`%{level, rebirths}`), nil nếu không giữ
  cực. Bot giữ cực so với mình để cập nhật hình nhân lúc mạnh nhất (cấp tối đa, trước khi chuyển sinh).
  """
  def effigy_of(uid), do: Map.get(:persistent_term.get(@effigy_key, %{}), uid)

  @doc """
  Đang gọi bot vào game cho Tiên nhân xâm chiếm (DECISIONS "Tứ Cực: bot online cho Tiên nhân"): từ lúc báo trước
  (`invasion.warn_min` phút) tới hết giờ xâm chiếm theo lịch, hoặc khi đang có cực bị đánh (kể cả quản trị mở).
  """
  def bots_call?(now \\ now_s()) do
    tien_maps() != [] or
      case :persistent_term.get(@call_key, nil) do
        {a, b} -> now >= a and now < b
        _ -> false
      end
  end

  @doc "Buff hệ của chủ cực `uid` (`%{element, dmg, res}`), nil nếu không giữ cực."
  def buff(uid) do
    case held_by(uid) do
      nil ->
        nil

      dir ->
        b = rules().buff
        %{element: info(dir).element, dmg: b.dmg, res: b.res}
    end
  end

  @doc "Danh hiệu chủ cực của `uid` (\"Đông Cực Chủ\"…), nil nếu không giữ."
  def title(uid), do: (dir = held_by(uid)) && info(dir).title

  @doc """
  Bản đồ `map` là bản đồ cực (cần cánh cấp `min_wing_tier`): `p` vào được không (DECISIONS "Tứ Cực: điều kiện cánh cấp 3").
  Bản đồ khác: luôn true.
  """
  def enter_ok?(p, %{pole: d}) when d in @dirs,
    do: HacLong.Game.Gear.wing_tier(p) >= rules().min_wing_tier

  def enter_ok?(_p, _map), do: true

  def wing_msg,
    do: "Cần đang mặc cánh cấp #{rules().min_wing_tier} trở lên mới vào được bản đồ cực."

  @doc """
  Đang ở bản đồ cực mà lệnh vừa rồi làm cánh xuống dưới cấp `min_wing_tier` (tháo cánh, mặc cánh thấp hơn): giữ nhân vật
  cũ, báo lỗi. Không thì trả kết quả của lệnh.
  """
  def keep_wing(old, {r, new}) do
    min = rules().min_wing_tier
    pos = is_map(old) && old[:pos]
    on_pole? = is_map(pos) and dir_of_map(pos[:map]) != nil

    if on_pole? and is_map(new) and HacLong.Game.Gear.wing_tier(old) >= min and
         HacLong.Game.Gear.wing_tier(new) < min,
       do:
         {%{
            ok: false,
            msg: "Trong bản đồ cực không được tháo cánh (cần cánh cấp #{min} trở lên)."
          }, old},
       else: {r, new}
  end

  @doc "Cực của bản đồ `map_id` (\"dong\"…), nil nếu không phải bản đồ cực."
  def dir_of_map(map_id), do: Enum.find(@dirs, &(info(&1).map == map_id))

  # ---------- API ----------
  def start_link(_), do: GenServer.start_link(__MODULE__, nil, name: __MODULE__)

  @doc "Bốn ghế (thông tin công khai) và tình trạng của `uid` (lượt còn, chuỗi) — cho giao diện."
  def view(uid), do: call({:view, uid})

  @doc """
  Bắt đầu khiêu chiến cực `dir`. `who`: `%{uid, account, bot, name, rebirths}`. Trả `{:ok, foe}` với
  `foe = %{kind: :beast, cls, name, sprite}` hoặc `%{kind: :holder, snapshot, name}`, kèm `ref` (mốc chủ cực hiện tại,
  để lúc xong biết ghế có đổi chủ trong lúc đánh) — hoặc `{:error, msg}`. Lượt tính ngay lúc này.
  """
  def start(who, dir), do: call({:start, who, dir})

  @doc """
  Xong trận khiêu chiến: `result` "win" / "lose" / khác (bỏ chạy = thua). `pre`: bản nhân vật trước trận (làm hình nhân
  nếu đoạt cực). Trả `%{msg, reward: %{gold, items}, seized: bool}`.
  """
  def finish(who, dir, ref, result, pre) do
    case call({:finish, who, dir, ref, result, pre}) do
      # vàng thưởng × theo chuyển sinh người đánh (DECISIONS "Cân bằng vàng: thưởng cố định theo chuyển sinh")
      %{reward: %{gold: g} = rw} = res ->
        cs = who[:rebirths] || Map.get(pre || %{}, :rebirths) || 0
        %{res | reward: %{rw | gold: HacLong.Game.Engine.cs_gold(g, cs)}}

      res ->
        res
    end
  end

  @doc "Chủ cực gia cố cực mình (ở cực): xóa chuỗi mọi người, cập nhật hình nhân."
  def reinforce(uid, p), do: call({:reinforce, uid, p})

  @doc "Cực và bản hình nhân của chủ cực `uid` (`{dir, snapshot}`), nil nếu không giữ cực / chưa có hình nhân."
  def snapshot_of(uid), do: call({:snapshot_of, uid})

  @doc "Chủ cực cập nhật hình nhân theo nhân vật hiện tại."
  def refresh(uid, p), do: call({:refresh, uid, p})

  @doc "Chủ cực đặt lời thách (hiện khi người khác bấm vào hình nhân)."
  def motto(uid, text), do: call({:motto, uid, text})

  @doc "Chủ cực rời ghế (thần thú về giữ)."
  def leave(uid), do: call({:leave, uid, "left"})

  @doc "Bia ghi danh cực `dir`: các đời chủ cực gần nhất (mới trước)."
  def history(dir, n \\ nil) do
    n = n || rules().history

    from(h in "pole_history",
      where: h.pole == ^dir,
      order_by: [desc: h.until],
      limit: ^n,
      select: %{
        name: h.name,
        bot: h.bot,
        since: h.since,
        until: h.until,
        defenses: h.defenses,
        reason: h.reason
      }
    )
    |> Repo.all()
  rescue
    _ -> []
  end

  @doc "Quản trị: đưa ghế `dir` về thần thú (ghi bia lý do \"admin\")."
  def admin_reset(dir), do: call({:admin_reset, dir})

  @doc """
  Quản trị: bỏ thời gian miễn khiêu chiến của chủ cực `dir` (người vừa lên được miễn `shield_min` phút) để khiêu chiến được
  ngay. Trả `:ok` hoặc `{:error, msg}` (cực trống / không đang miễn).
  """
  def admin_unshield(dir) do
    case update_seat(dir, fn
           %{holder: %{shield_until: t} = h} = seat when is_integer(t) ->
             %{seat | holder: Map.put(h, :shield_until, nil)}

           seat ->
             seat
         end) do
      {:ok, %{holder: nil}} -> {:error, "Cực đang trống (thần thú giữ)."}
      {:ok, _} -> :ok
      {:error, _} -> {:error, "Cực không có."}
    end
  end

  @doc "Trạng thái thô (test, quản trị)."
  def state, do: call(:state)

  @doc "Chạy phát thưởng ngày ngay (test; `now` giây unix)."
  def payout(now \\ now_s()), do: call({:payout, now})

  @doc "Test: đặt chủ cực trực tiếp."
  def put_holder(dir, who, p), do: call({:put_holder, dir, who, p})

  # Đợt 3/4 dùng chung: đặt trạng thái chiếm đóng, Linh Khí, phó tướng
  def update_seat(dir, fun), do: call({:update_seat, dir, fun})

  # ---------- Bang Tứ Tượng, Tranh Bá (DECISIONS "Tứ Cực: Bang Tứ Tượng", "Tứ Cực: Tranh Bá") ----------
  @guild_key {__MODULE__, :guilds}
  @champ_key {__MODULE__, :champ}

  @doc "Kinh nghiệm cộng thêm cho thành viên bang `gid` khi bang giữ từ `RULES.poles.guild.min_poles` cực (0 nếu không)."
  def guild_bonus(gid) when is_integer(gid) do
    g = rules().guild
    if Map.get(:persistent_term.get(@guild_key, %{}), gid, 0) >= g.min_poles, do: g.xp, else: 0
  end

  def guild_bonus(_), do: 0

  @doc "Thiên Hạ Đệ Nhất còn hạn: `%{uid, name, bot, until}` hoặc nil (Đài Vinh Danh, DECISIONS \"Đài Vinh Danh\")."
  def champion do
    case :persistent_term.get(@champ_key, nil) do
      %{until: t} = c -> if t > now_s(), do: c
      _ -> nil
    end
  end

  @doc "Nhân vật `uid` đang là Thiên Hạ Đệ Nhất (vô địch Tranh Bá tuần này) không."
  def champion?(uid) do
    case :persistent_term.get(@champ_key, nil) do
      %{uid: ^uid, until: t} -> t > now_s()
      _ -> false
    end
  end

  @doc "Lần Tranh Bá tiếp theo (unix) sau `now` (hàm thuần)."
  def next_tranh_ba(now \\ now_s(), r \\ rules().tranh_ba),
    do: next_invasion(now, %{days: [r.day], hour: r.hour, minute: r.minute})

  @doc "Quản trị / test: Tranh Bá ngay. Trả kết quả (`%{table, matches, champion}`) hoặc `{:error, msg}`."
  # mô phỏng nhiều trận có thể quá 15 giây (DECISIONS "Tranh Bá chạy nền"): chờ tới 2 phút
  def run_tranh_ba do
    case call(:tranh_ba_fighters) do
      {:error, _} = e ->
        e

      fighters ->
        GenServer.call(
          __MODULE__,
          {:tranh_ba_commit, fighters, tb_matches(fighters, rules().tranh_ba)},
          30_000
        )
    end
  catch
    :exit, _ -> {:error, "Tứ Cực đang bận, thử lại sau"}
  end

  defp tb_key({d, seat}), do: {d, seat.holder.uid, seat.holder.since}

  @doc "Kết quả Tranh Bá gần nhất (nil nếu chưa có)."
  def tranh_ba, do: call(:tranh_ba_view)

  # ---------- Tiên nhân xâm chiếm (DECISIONS "Tứ Cực: Tiên nhân") ----------
  @dirxp_key {__MODULE__, :dirxp}

  def inv_rules, do: rules().invasion

  @doc "Lần Tiên nhân xâm chiếm tiếp theo (unix) sau `now` (hàm thuần, theo `RULES.poles.invasion` days / hour / minute giờ VN)."
  def next_invasion(now \\ now_s(), r \\ inv_rules()) do
    local = now + @utc_offset
    day0 = div(local, 86_400) * 86_400

    Enum.find_value(0..8, fn d ->
      t = day0 + d * 86_400 + r.hour * 3600 + r.minute * 60
      dow = t |> DateTime.from_unix!() |> DateTime.to_date() |> Date.day_of_week()
      if dow in r.days and t > local, do: t - @utc_offset
    end)
  end

  @doc "Trạng thái sự kiện Tiên nhân: `%{active, ends_at, next_at, dirs: %{dir => %{wave, waves, left, status}}}`."
  def invasion, do: call(:invasion)

  @doc "Quản trị / test: Tiên nhân xâm chiếm ngay."
  def start_invasion, do: call(:start_invasion)

  @doc "Quản trị / test: kết thúc ngay (cực chưa đẩy lùi thì bị chiếm đóng)."
  def end_invasion, do: call(:end_invasion)

  @doc """
  Tiên Tôn đánh chung bị hạ (DECISIONS "Kiểu đánh chung"): mỗi người đã gây sát thương được điểm góp sức theo phần sát thương
  (cứ 10 % máu tối đa 1 điểm, ít nhất 1, tối đa `boss_points`). `dmg`: uid → sát thương; `names`: uid → tên.
  """
  def tien_assist(dir, dmg, names, max_hp) do
    if Process.whereis(__MODULE__) != nil and map_size(dmg) > 0,
      do: GenServer.cast(__MODULE__, {:tien_assist, dir, dmg, names, max_hp})

    :ok
  end

  @doc "MapServer báo: một Tiên nhân của cực `dir` vừa bị `uid` (tên `name`) hạ, còn `left` con trên bản đồ."
  def tien_killed(dir, uid, name, boss?, left) do
    if Process.whereis(__MODULE__),
      do: GenServer.cast(__MODULE__, {:tien_killed, dir, uid, name, boss?, left})

    :ok
  end

  @doc "Chủ cực đặt / bỏ phó tướng (tên nhân vật; \"\" để bỏ)."
  def deputy(uid, name), do: call({:deputy, uid, name})

  @doc "Hướng của bản đồ `map` (cực, cõi vùng tự do, vùng thường theo `zone_dirs`), nil nếu không thuộc hướng nào."
  def map_dir(%{pole: d}) when d in @dirs, do: d
  def map_dir(%{pole_dir: d}) when d in @dirs, do: d

  def map_dir(%{zone: z}) when is_integer(z),
    do: Map.get(inv_rules().zone_dirs, String.to_atom(to_string(z)))

  def map_dir(_), do: nil

  @doc "Kinh nghiệm cộng thêm (0..) khi đánh quái ở bản đồ `map`: hướng vừa đẩy lùi Tiên nhân được +exp_pct trong exp_hours giờ."
  def dir_xp(map) do
    case map && map_dir(map) do
      nil ->
        0

      d ->
        until = Map.get(:persistent_term.get(@dirxp_key, %{}), d, 0)
        if until > now_s(), do: inv_rules().exp_pct, else: 0
    end
  end

  @doc "Ghế `dir` (map trong bộ nhớ, có `snapshot`)."
  def seat(dir), do: call({:seat, dir})

  defp call(msg) do
    GenServer.call(__MODULE__, msg, 15_000)
  catch
    :exit, _ -> {:error, "Tứ Cực đang bận, thử lại sau."}
  end

  # ---------- GenServer ----------
  @impl true
  def init(_) do
    s = %{seats: load(), tranh: load_tranh()}
    cache(s)
    Process.send_after(self(), :tick, 30_000)
    {:ok, s}
  end

  @impl true
  def handle_call(:state, _from, s), do: {:reply, s, s}
  def handle_call({:seat, dir}, _from, s), do: {:reply, s.seats[dir], s}

  def handle_call({:view, uid}, _from, s), do: {:reply, view_of(s, uid), s}

  def handle_call({:start, who, dir}, _from, s) do
    {reply, s} = do_start(s, who, dir)
    {:reply, reply, s}
  end

  def handle_call({:finish, who, dir, ref, result, pre}, _from, s) do
    {reply, s} = do_finish(s, who, dir, ref, result, pre)
    {:reply, reply, s}
  end

  def handle_call({:reinforce, uid, p}, _from, s) do
    case mine(s, uid) do
      nil ->
        {:reply, {:error, "Bạn không giữ cực nào."}, s}

      {dir, seat} ->
        today = day()

        cond do
          (seat.holder.reinforced_on || "") == today and
              (seat.holder[:reinforced_n] || 0) >= rules().reinforce_per_day ->
            {:reply, {:error, "Hôm nay đã gia cố rồi, mai gia cố tiếp."}, s}

          true ->
            n =
              if seat.holder.reinforced_on == today,
                do: (seat.holder[:reinforced_n] || 0) + 1,
                else: 1

            holder =
              seat.holder
              |> Map.merge(%{reinforced_on: today, reinforced_n: n})
              |> Map.merge(holder_look(p))

            seat = %{seat | holder: holder, streaks: %{}, snapshot: snap(p)}
            s = save_seat(s, dir, seat)

            {:reply,
             {:ok,
              "✦ Gia cố #{info(dir).name}: chuỗi thắng của mọi người xóa sạch, hình nhân theo bạn hiện tại."},
             s}
        end
    end
  end

  def handle_call({:snapshot_of, uid}, _from, s) do
    case mine(s, uid) do
      {dir, %{snapshot: %{} = snap}} -> {:reply, {dir, snap}, s}
      _ -> {:reply, nil, s}
    end
  end

  def handle_call({:refresh, uid, p}, _from, s) do
    case mine(s, uid) do
      nil ->
        {:reply, {:error, "Bạn không giữ cực nào."}, s}

      {dir, seat} ->
        seat = %{seat | holder: Map.merge(seat.holder, holder_look(p)), snapshot: snap(p)}

        {:reply, {:ok, "✦ Hình nhân #{info(dir).name} đã theo bạn hiện tại."},
         save_seat(s, dir, seat)}
    end
  end

  def handle_call({:motto, uid, text}, _from, s) do
    case mine(s, uid) do
      nil ->
        {:reply, {:error, "Bạn không giữ cực nào."}, s}

      {dir, seat} ->
        t =
          (text || "")
          |> to_string()
          |> String.replace(~r/\s+/u, " ")
          |> String.trim()
          |> String.slice(0, rules().motto_max)

        t = if HacLong.Game.Names.banned?(t), do: nil, else: t

        if t == nil do
          {:reply, {:error, "Lời thách có từ không phù hợp."}, s}
        else
          seat = %{seat | holder: Map.put(seat.holder, :motto, t)}
          {:reply, {:ok, "✦ Đã đặt lời thách."}, save_seat(s, dir, seat)}
        end
    end
  end

  def handle_call({:leave, uid, reason}, _from, s) do
    case mine(s, uid) do
      nil ->
        {:reply, {:error, "Bạn không giữ cực nào."}, s}

      {dir, _} ->
        {:reply, {:ok, "✦ Đã rời #{info(dir).name}, thần thú trở về giữ cực."},
         vacate(s, dir, reason)}
    end
  end

  def handle_call({:bot_wave, per_pole}, _from, s) do
    s = bot_wave(s, per_pole || (rules()[:bot_waves] || %{})[:per_pole] || 1)
    {:reply, %{sent: s[:wave_sent] || 0, bots: s[:wave_pool] || 0}, s}
  end

  def handle_call({:volunteer, uid, name}, _from, s) do
    today = day()
    vol = s[:volunteer] || %{}
    now = now_s()

    # ghế thần thú (holder nil) hoặc ghế người khác không có khiên
    open =
      @dirs
      |> Enum.map(&{&1, s.seats[&1].holder})
      |> Enum.filter(fn {_d, h} ->
        h == nil or (h.uid != uid and not (is_integer(h[:shield_until]) and h.shield_until > now))
      end)
      |> Enum.map(fn {d, h} -> {d, if(h, do: {1, h[:rebirths] || 0}, else: {0, 0})} end)

    cond do
      vol[uid] == today or held_by(uid) != nil or Map.has_key?(s[:visits] || %{}, name) or
          open == [] ->
        {:reply, :no, s}

      true ->
        {dir, _} = Enum.min_by(open, &elem(&1, 1))
        w = rules()[:bot_waves] || %{}
        visit = %{uid: uid, dir: dir, until: now + (w[:visit_s] || 600), done: nil}

        s =
          s
          |> Map.put(:volunteer, Map.put(vol, uid, today))
          |> Map.put(:visits, Map.put(s[:visits] || %{}, name, visit))
          |> publish_visits()

        {:reply, {:ok, dir}, s}
    end
  end

  # bot đã tới Đài Canh (hoặc quá giờ chờ, `:force`): khiêu chiến ngay một chuỗi
  def handle_call({:bot_arrived, name}, _from, s) do
    {r, s} = visit_fight(s, name)
    {:reply, r, s}
  end

  def handle_call({:admin_reset, dir}, _from, s) do
    if dir in @dirs,
      do: {:reply, :ok, vacate(s, dir, "admin")},
      else: {:reply, {:error, "Cực không có."}, s}
  end

  def handle_call({:payout, now}, _from, s), do: {:reply, :ok, do_payout(s, now, true)}

  def handle_call({:put_holder, dir, who, p}, _from, s) do
    {s, _} = seize(s, dir, who, p, false)
    {:reply, :ok, s}
  end

  def handle_call(:tranh_ba_fighters, _from, s), do: {:reply, tb_fighters(s), s}

  def handle_call({:tranh_ba_commit, fighters, matches}, _from, s) do
    # chủ cực đổi trong lúc đánh: bỏ, đánh lại
    now = tb_fighters(s)

    if is_list(now) and Enum.map(now, &tb_key/1) == Enum.map(fighters, &tb_key/1) do
      {res, s} = tb_commit(s, fighters, matches)
      {:reply, res, s}
    else
      {:reply, {:error, "chủ cực vừa đổi, chạy lại"}, s}
    end
  end

  def handle_call(:tranh_ba_view, _from, s), do: {:reply, s[:tranh], s}

  def handle_call(:invasion, _from, s), do: {:reply, inv_view(s), s}
  def handle_call(:start_invasion, _from, s), do: {:reply, :ok, begin_invasion(s)}
  def handle_call(:end_invasion, _from, s), do: {:reply, :ok, finish_invasion(s)}

  def handle_call({:deputy, uid, name}, _from, s) do
    case mine(s, uid) do
      nil ->
        {:reply, {:error, "Bạn không giữ cực nào."}, s}

      {dir, seat} ->
        name = String.trim(to_string(name || ""))

        cond do
          name == "" ->
            seat = %{seat | holder: Map.put(seat.holder, :deputy, nil)}
            {:reply, {:ok, "✦ Đã bỏ phó tướng."}, save_seat(s, dir, seat)}

          true ->
            key = HacLong.Game.Names.key(name)

            row =
              safe(fn ->
                Repo.one(
                  from(c in "characters",
                    where: c.name_key == ^key,
                    select: %{uid: c.user_id, name: c.name}
                  )
                )
              end)

            cond do
              row == nil ->
                {:reply, {:error, "Không có nhân vật tên này."}, s}

              row.uid == uid ->
                {:reply, {:error, "Không tự làm phó tướng của mình được."}, s}

              true ->
                seat = %{
                  seat
                  | holder: Map.put(seat.holder, :deputy, %{uid: row.uid, name: row.name})
                }

                {:reply, {:ok, "✦ #{row.name} là phó tướng #{info(dir).name}."},
                 save_seat(s, dir, seat)}
            end
        end
    end
  end

  def handle_call({:update_seat, dir, fun}, _from, s) do
    case s.seats[dir] do
      nil ->
        {:reply, {:error, :no_seat}, s}

      seat ->
        seat2 = fun.(seat)
        {:reply, {:ok, seat2}, save_seat(s, dir, seat2)}
    end
  end

  defp do_start(s, who, dir) do
    case check_start(s, who, dir) do
      {:error, _} = e ->
        {e, s}

      {:ok, seat} ->
        today = day()
        st = streak(seat, who.uid, today)
        seat = put_streak(seat, who.uid, %{st | tries: st.tries + 1})
        s = save_seat(s, dir, seat)

        foe =
          case seat.holder do
            nil ->
              b = info(dir).beast
              %{kind: :beast, cls: b.cls, name: b.name, sprite: b.sprite}

            h ->
              %{kind: :holder, snapshot: seat.snapshot, name: h.name}
          end

        {{:ok, Map.merge(foe, %{ref: ref(seat), streak: st.n})}, s}
    end
  end

  defp do_finish(s, who, dir, ref, result, pre) do
    seat = s.seats[dir]
    r = rules()

    cond do
      seat == nil ->
        {%{msg: "", reward: nil, seized: false}, s}

      ref(seat) != ref ->
        {%{
           msg: "✦ #{info(dir).name} đã đổi chủ trong lúc bạn đánh, trận này không tính.",
           reward: nil,
           seized: false
         }, s}

      result == "win" ->
        today = day()
        st = streak(seat, who.uid, today)
        n = st.n + 1
        need = if seat.holder == nil, do: 1, else: need(seat)

        if n >= need do
          {s, msg} = seize(s, dir, who, pre)
          reward = Map.merge(%{gold: 0, items: %{}}, chest(r.seize_chest, dir))
          {%{msg: msg, reward: reward, seized: true}, s}
        else
          seat = put_streak(seat, who.uid, %{st | n: n})
          alert(seat, dir, who, n)
          s = save_seat(s, dir, seat)
          w = r.win_reward

          {%{
             msg:
               "✦ Thắng hình nhân #{seat.holder.name}: chuỗi #{n}/#{need}. Thắng thêm #{need - n} trận liên tiếp để đoạt #{info(dir).name}.",
             reward: %{gold: w[:gold] || 0, items: cuc(w[:cuc_an], dir)},
             seized: false
           }, s}
        end

      true ->
        st = streak(seat, who.uid, day())
        seat = put_streak(seat, who.uid, %{st | n: 0})
        seat = defended(seat)
        s = save_seat(s, dir, seat)
        l = r.lose_reward

        who_name =
          if seat.holder, do: "hình nhân #{seat.holder.name}", else: info(dir).beast.name

        {%{
           msg: "✦ Thua #{who_name}. Chuỗi thắng về 0.",
           reward: %{gold: l[:gold] || 0, items: cuc(l[:cuc_an], dir)},
           seized: false
         }, s}
    end
  end

  @impl true
  def handle_cast({:tien_assist, dir, dmg, names, max_hp}, %{inv: %{} = inv} = s) do
    top = inv_rules().boss_points

    contrib =
      Enum.reduce(dmg, inv.contrib, fn {uid, d}, acc ->
        pts = d |> Kernel.*(10) |> div(max(max_hp, 1)) |> max(1) |> min(top)
        name = names[uid]

        Map.update(acc, dir, %{uid => %{name: name, pts: pts}}, fn m ->
          Map.update(
            m,
            uid,
            %{name: name, pts: pts},
            &%{&1 | pts: &1.pts + pts, name: name || &1.name}
          )
        end)
      end)

    {:noreply, put_in(s.inv.contrib, contrib)}
  end

  def handle_cast({:tien_assist, _, _, _, _}, s), do: {:noreply, s}

  def handle_cast({:tien_killed, dir, uid, name, boss?, left}, s) do
    {:noreply, on_tien_killed(s, dir, uid, name, boss?, left)}
  rescue
    e ->
      Logger.error("Tứ Cực: Tiên nhân lỗi: " <> Exception.message(e))
      {:noreply, s}
  end

  @impl true
  def handle_info(:tick, s) do
    Process.send_after(self(), :tick, 60_000)
    s = do_payout(s, now_s(), false)
    s = expire_occupation(s)
    s = maybe_bot(s)
    s = maybe_bot_wave(s)
    s = visits_tick(s)
    s = inv_tick(s)
    s = publish_call(s)
    s = tb_tick(s)
    {:noreply, s}
  rescue
    e ->
      Logger.error("Tứ Cực: tick lỗi: " <> Exception.message(e))
      {:noreply, s}
  end

  def handle_info(_, s), do: {:noreply, s}

  # Bot khiêu chiến (DECISIONS "Tứ Cực: canh cực"): mỗi `bot_every_min` phút, với xác suất `bot_chance`, một bot đã chuyển
  # sinh khiêu chiến một cực ngẫu nhiên theo đúng luật (khiên, lượt, chuỗi); trận mô phỏng luật đồ sát thật
  # (`SlayDuel.fight/2`) với thần thú hoặc hình nhân chủ cực. Bot không cần bùa, không nhận thưởng khiêu chiến.
  defp maybe_bot(s) do
    r = rules()
    every = (r[:bot_every_min] || 0) * 60

    if every > 0 and now_s() - (s[:bot_at] || 0) >= every do
      s = Map.put(s, :bot_at, now_s())
      if :rand.uniform() < (r[:bot_chance] || 0), do: bot_try(s), else: s
    else
      s
    end
  end

  defp bot_try(s) do
    with true <- HacLong.Bots.on?(),
         [_ | _] = ids <- HacLong.Bots.user_ids(),
         uid = Enum.random(ids),
         %{} = p <- HacLong.Game.Characters.load(uid),
         true <- bot_ok?(p) do
      {_, s} = bot_fight(s, uid, p, Enum.random(@dirs))
      s
    else
      _ -> s
    end
  rescue
    e ->
      Logger.error("Tứ Cực: bot khiêu chiến lỗi: " <> Exception.message(e))
      s
  end

  @doc "Số bot đủ điều kiện vào cực (cánh cấp yêu cầu, đã chuyển sinh): lên đài giờ tranh cực, tới giúp lúc Tiên nhân."
  def bots_ready do
    Enum.count(HacLong.Bots.user_ids(), fn uid ->
      case HacLong.Game.Characters.load(uid) do
        %{} = p -> bot_ok?(p)
        _ -> false
      end
    end)
  end

  # bot đủ điều kiện lên đài: đang mặc cánh cấp yêu cầu, đã chuyển sinh
  defp bot_ok?(p),
    do: HacLong.Game.Gear.wing_tier(p) >= rules().min_wing_tier and (p.rebirths || 0) >= 1

  # một trận khiêu chiến của bot `uid` ở cực `dir` theo đúng luật (khiên, lượt, mỗi tài khoản một cực, chuỗi), trận mô phỏng
  # luật đồ sát thật (`SlayDuel.fight/2`) với thần thú hoặc hình nhân chủ cực; trả {"win" | "lose" | nil (không vào được),
  # trạng thái}. Bot không cần bùa, không nhận thưởng khiêu chiến.
  defp bot_fight(s, uid, p, dir) do
    who = %{
      uid: uid,
      account: uid,
      bot: true,
      name: p.name,
      rebirths: p.rebirths,
      wing: HacLong.Game.Gear.wing_tier(p)
    }

    case do_start(s, who, dir) do
      {{:ok, foe}, s} ->
        enemy =
          case foe.kind do
            :beast ->
              k = min(who.rebirths, HacLong.Game.Training.max_k_limit())

              HacLong.Game.Training.dummy(foe.cls, k, rules().beast_mode)
              |> Map.put(:name, foe.name)

            :holder ->
              %{foe.snapshot | name: "Hình nhân " <> foe.name}
          end

        res =
          if HacLong.Game.SlayDuel.fight(%{p | battle: nil}, enemy) == 1, do: "win", else: "lose"

        {r, s} = do_finish(s, who, dir, foe.ref, res, p)
        {if(r[:seized], do: "seized", else: res), s}

      {_, s} ->
        {nil, s}
    end
  end

  # Giờ tranh cực của bot (DECISIONS "Tứ Cực: bot tranh cực theo giờ", `RULES.poles.bot_waves`): mỗi ngày các khung giờ VN
  # `times`, mỗi cực tối đa `per_pole` bot đủ điều kiện (ngẫu nhiên trong số bot có cánh, đã chuyển sinh) lên đài đánh liền một
  # chuỗi: thắng thì đánh tiếp tới khi thua, hết lượt trong ngày, đoạt cực hoặc không vào được (khiên, đang giữ cực khác…).
  # Thần thú, chủ cực người thật hay bot khác đều bị tranh như nhau.
  defp maybe_bot_wave(s) do
    w = rules()[:bot_waves] || %{}
    now = now_s()
    t = now + @utc_offset
    hm = rem(div(t, 60), 1440)
    slot = Enum.find(w[:times] || [], fn x -> abs(hm - hm_of(x)) <= 2 end)
    key = slot && day(now) <> " " <> slot

    if key != nil and auto?() and s[:wave_done] != key and HacLong.Bots.on?() do
      s = Map.put(s, :wave_done, key)
      bot_wave(s, w[:per_pole] || 1)
    else
      s
    end
  rescue
    e ->
      Logger.error("Tứ Cực: giờ tranh cực lỗi: " <> Exception.message(e))
      s
  end

  defp hm_of(str) do
    [h, m] = String.split(str, ":") |> Enum.map(&String.to_integer/1)
    h * 60 + m
  end

  @doc "Gọi ngay một lượt giờ tranh cực của bot (quản trị, test): trả `%{sent: số bot được gọi lên đài, bots: số bot đủ điều kiện}`."
  def run_bot_wave(per_pole \\ nil), do: call({:bot_wave, per_pole})

  defp bot_wave(s, per_pole) do
    pool =
      HacLong.Bots.user_ids()
      |> Enum.shuffle()
      |> Enum.flat_map(fn uid ->
        case HacLong.Game.Characters.load(uid) do
          # bot đang giữ cực không đi khiêu chiến cực khác (mỗi tài khoản một cực)
          %{} = p -> if bot_ok?(p) and held_by(uid) == nil, do: [{uid, p}], else: []
          _ -> []
        end
      end)

    if pool != [] do
      safe(fn ->
        HacLong.Chat.system("⚔ Giờ tranh cực: các cao thủ lên Đài Canh bốn cực khiêu chiến!")
      end)
    end

    # chia bot cho từng cực; bot ĐI tới Đài Canh (bot `Brain.pole_wave_job/3`), tới nơi mới khiêu chiến (`bot_arrived/1`);
    # quá `visit_s` giây chưa tới thì vẫn đánh (tick), đánh xong đứng lại `linger_s` giây
    now = now_s()
    w = rules()[:bot_waves] || %{}
    busy = Map.keys(s[:visits] || %{})

    {visits, _} =
      Enum.reduce(
        @dirs,
        {s[:visits] || %{}, Enum.reject(pool, fn {_, p} -> p.name in busy end)},
        fn dir, {vs, pool} ->
          {mine, rest} = Enum.split(pool, per_pole)

          vs =
            Enum.reduce(mine, vs, fn {uid, p}, vs ->
              Map.put(vs, p.name, %{
                uid: uid,
                dir: dir,
                until: now + (w[:visit_s] || 600),
                done: nil
              })
            end)

          {vs, rest}
        end
      )

    sent = map_size(visits) - length(busy)

    s
    |> Map.put(:visits, visits)
    |> Map.put(:wave_sent, sent)
    |> Map.put(:wave_pool, length(pool))
    |> publish_visits()
  end

  @doc "Bot đang được gọi lên Đài Canh (`%{tên => %{dir, map, done}}`), đọc nhanh không qua tiến trình (bot dùng)."
  def wave_visits, do: :persistent_term.get(@wave_key, %{})

  @doc """
  Bot `uid` (tên `name`) tự xin lên đài trước khi chuyển sinh (DECISIONS "Tứ Cực: bot cấp tối đa tranh cực"): mỗi bot mỗi
  ngày (giờ VN) một lần, không giữ cực, chưa có lượt gọi; chọn cực: ghế thần thú trước, rồi ghế chủ có số lần chuyển sinh
  thấp nhất; bỏ ghế đang có khiên. Ghi lượt gọi như giờ tranh cực (bot đi tới Đài Canh, tới nơi mới khiêu chiến). Trả
  `{:ok, dir}` hoặc `:no`.
  """
  def volunteer(uid, name), do: call({:volunteer, uid, name})

  @doc "Bot `name` đã tới Đài Canh cực được gọi: khiêu chiến liền một chuỗi. Trả số trận đã đánh (0: không có lượt gọi)."
  def bot_arrived(name), do: call({:bot_arrived, name})

  defp visit_fight(s, name) do
    case (s[:visits] || %{})[name] do
      %{done: nil, uid: uid, dir: dir} = v ->
        {s, n} =
          case HacLong.Game.Characters.load(uid) do
            %{} = p -> bot_streak(s, uid, p, dir, 0, 0)
            _ -> {s, 0}
          end

        linger = (rules()[:bot_waves] || %{})[:linger_s] || 120
        s = put_in(s, [:visits, name], %{v | done: now_s() + linger}) |> publish_visits()
        {n, s}

      _ ->
        {0, s}
    end
  end

  # tick: quá giờ chờ mà chưa tới thì vẫn đánh; đứng đủ lâu sau trận thì thả bot đi
  defp visits_tick(s) do
    now = now_s()

    s =
      Enum.reduce(s[:visits] || %{}, s, fn
        {name, %{done: nil, until: u}}, s when now >= u -> elem(visit_fight(s, name), 1)
        _, s -> s
      end)

    vs = for {k, v} <- s[:visits] || %{}, v.done == nil or v.done > now, into: %{}, do: {k, v}
    s |> Map.put(:visits, vs) |> publish_visits()
  end

  defp publish_visits(s) do
    vm =
      Map.new(s[:visits] || %{}, fn {k, v} ->
        {k, %{dir: v.dir, map: info(v.dir).map, done: v.done != nil}}
      end)

    if :persistent_term.get(@wave_key, nil) != vm, do: :persistent_term.put(@wave_key, vm)
    s
  end

  # đánh liền tới khi thua / đoạt cực / không vào được (tối đa lượt mỗi ngày)
  defp bot_streak(s, uid, p, dir, n, k) do
    if k >= rules().tries_per_day do
      {s, n}
    else
      case bot_fight(s, uid, p, dir) do
        {"win", s} -> bot_streak(s, uid, p, dir, n + 1, k + 1)
        {nil, s} -> {s, n}
        {_, s} -> {s, n + 1}
      end
    end
  end

  # ---------- Tranh Bá: thân ----------
  defp tb_tick(s) do
    now = now_s()
    s = if s[:tb_next] == nil, do: Map.put(s, :tb_next, next_tranh_ba(now)), else: s

    if auto?() and now >= s.tb_next do
      s = Map.put(s, :tb_next, next_tranh_ba(now + 60))

      # đánh ở tiến trình riêng (không chặn Tứ Cực), xong ghi lại qua `:tranh_ba_commit`
      Task.start(fn ->
        case run_tranh_ba() do
          {:error, msg} ->
            safe(fn -> HacLong.Chat.system("🏆 Tứ Cực Tranh Bá tuần này hoãn: #{msg}") end)

          _ ->
            :ok
        end
      end)

      s
    else
      s
    end
  end

  # hình nhân các chủ cực đánh vòng tròn (trận mô phỏng luật đồ sát), mỗi cặp `rounds` trận mỗi bên ra đòn trước
  # Tranh Bá (DECISIONS "Tranh Bá chạy nền"): mô phỏng các trận tốn vài giây tới hàng chục giây trên máy yếu, nên làm
  # NGOÀI tiến trình Tứ Cực (trước đây chặn mọi lời gọi Tứ Cực → kênh người chơi chờ, client báo mất kết nối):
  # lấy danh sách chủ cực (`:tranh_ba_fighters`), đánh ở tiến trình gọi (`tb_matches/2`), rồi ghi kết quả (`:tranh_ba_commit`)
  defp tb_fighters(s) do
    fighters = for d <- @dirs, seat = s.seats[d], seat.holder && seat.snapshot, do: {d, seat}
    if length(fighters) < 2, do: {:error, "cần ít nhất 2 cực có chủ"}, else: fighters
  end

  defp tb_matches(fighters, r) do
    pairs =
      for {a, i} <- Enum.with_index(fighters),
          {b, j} <- Enum.with_index(fighters),
          i < j,
          do: {a, b}

    Enum.map(pairs, fn {{da, sa}, {db, sb}} ->
      pa = %{sa.snapshot | name: sa.holder.name, battle: nil}
      pb = %{sb.snapshot | name: sb.holder.name <> " ", battle: nil}

      res =
        for _ <- 1..r.rounds do
          x = safe(fn -> HacLong.Game.SlayDuel.fight(pa, pb) end)
          y = safe(fn -> HacLong.Game.SlayDuel.fight(pb, pa) end)

          [
            if(x == 1, do: :a, else: if(x == 2, do: :b)),
            if(y == 1, do: :b, else: if(y == 2, do: :a))
          ]
        end
        |> List.flatten()

      # dr: trận hòa (quá số lượt SlayDuel) hoặc lỗi, không cộng cho bên nào
      wa = Enum.count(res, &(&1 == :a))
      wb = Enum.count(res, &(&1 == :b))
      %{a: da, b: db, wa: wa, wb: wb, dr: length(res) - wa - wb}
    end)
  end

  defp tb_commit(s, fighters, matches) do
    r = rules().tranh_ba

    table =
      fighters
      |> Enum.map(fn {d, seat} ->
        w =
          Enum.sum(
            for m <- matches, do: if(m.a == d, do: m.wa, else: if(m.b == d, do: m.wb, else: 0))
          )

        l =
          Enum.sum(
            for m <- matches, do: if(m.a == d, do: m.wb, else: if(m.b == d, do: m.wa, else: 0))
          )

        %{
          dir: d,
          name: seat.holder.name,
          uid: seat.holder.uid,
          bot: seat.holder.bot,
          since: seat.holder.since,
          wins: w,
          losses: l,
          draws: Enum.sum(for m <- matches, d in [m.a, m.b], do: m.dr)
        }
      end)
      |> Enum.sort_by(&{-&1.wins, &1.since})

    [top, second | _] = table

    # hòa số trận: ai thắng đối đầu
    top =
      if top.wins == second.wins do
        m = Enum.find(matches, &(MapSet.new([&1.a, &1.b]) == MapSet.new([top.dir, second.dir])))
        tw = if m.a == top.dir, do: m.wa, else: m.wb
        sw = if m.a == top.dir, do: m.wb, else: m.wa
        if sw > tw, do: second, else: top
      else
        top
      end

    champion = %{
      uid: top.uid,
      name: top.name,
      dir: top.dir,
      bot: top.bot,
      until: now_s() + r.days * 86_400
    }

    res = %{
      at: now_s(),
      table: Enum.map(table, &Map.delete(&1, :since)),
      matches: matches,
      champion: champion
    }

    s = Map.put(s, :tranh, res)
    cache(s)
    save_tranh(res)

    lines =
      Enum.map_join(matches, "; ", fn m ->
        "#{info(m.a).name} #{m.wa}–#{m.wb} #{info(m.b).name}" <>
          if(m.dr > 0, do: " (#{m.dr} hòa)", else: "")
      end)

    safe(fn ->
      HacLong.Chat.system(
        "🏆 Tứ Cực Tranh Bá: #{lines}. #{top.name} (#{info(top.dir).name}) là #{r.title} #{r.days} ngày!"
      )
    end)

    unless top.bot do
      safe(fn ->
        mail_cs(
          top.uid,
          Map.merge(
            %{
              subject: "🏆 #{r.title}",
              event: "tranh_ba",
              rank: 1,
              body: "Hình nhân của bạn thắng Tứ Cực Tranh Bá tuần này (#{top.wins} trận thắng)."
            },
            chest(r.reward, top.dir)
          )
        )
      end)
    end

    {res, s}
  end

  defp save_tranh(res) do
    now = DateTime.truncate(DateTime.utc_now(), :second)

    safe(fn ->
      Repo.insert_all(
        "pole_seats",
        [%{pole: "tranh_ba", data: res, snapshot: nil, inserted_at: now, updated_at: now}],
        on_conflict: {:replace, [:data, :updated_at]},
        conflict_target: :pole
      )
    end)
  end

  defp load_tranh do
    case boot_read(
           fn ->
             Repo.one(from(r in "pole_seats", where: r.pole == "tranh_ba", select: r.data))
           end,
           nil
         ) do
      %{"champion" => c} = d when is_map(c) ->
        %{
          at: d["at"],
          table: Enum.map(d["table"] || [], &atomize_any/1),
          matches: Enum.map(d["matches"] || [], &atomize_any/1),
          champion: atomize_any(c)
        }

      _ ->
        nil
    end
  end

  defp atomize_any(m) when is_map(m),
    do: Map.new(m, fn {k, v} -> {if(is_binary(k), do: String.to_atom(k), else: k), v} end)

  # ---------- Tiên nhân: thân ----------
  defp auto?, do: Application.get_env(:hac_long, :poles, [])[:auto] != false

  # khung giờ gọi bot (`bots_call?/0`): báo trước → hết giờ xâm chiếm của lượt tới (chỉ khi có cực có chủ, tự chạy theo lịch)
  defp publish_call(s) do
    r = inv_rules()
    held? = Enum.any?(s.seats, fn {_, seat} -> seat.holder != nil end)

    w =
      if auto?() and held? and is_integer(s[:inv_next]),
        do: {s.inv_next - r.warn_min * 60, s.inv_next + r.minutes * 60},
        else: nil

    if :persistent_term.get(@call_key, :none) != w, do: :persistent_term.put(@call_key, w)
    s
  end

  defp inv_tick(s) do
    now = now_s()
    r = inv_rules()
    s = if s[:inv_next] == nil, do: Map.put(s, :inv_next, next_invasion(now)), else: s

    cond do
      s[:inv] != nil and now >= s.inv.ends_at ->
        finish_invasion(s)

      not auto?() ->
        s

      s[:inv] == nil and now >= s.inv_next ->
        begin_invasion(s)

      s[:inv] == nil and s[:inv_warned] != s.inv_next and now >= s.inv_next - r.warn_min * 60 ->
        warn(s)

      true ->
        s
    end
  end

  defp warn(s) do
    r = inv_rules()
    held = for d <- @dirs, s.seats[d].holder, do: d

    if held != [] do
      names = Enum.map_join(held, ", ", &info(&1).name)

      safe(fn ->
        HacLong.Chat.system(
          "🌫 #{r.warn_min} phút nữa Tiên nhân ngoại lục xâm chiếm #{names}! Chủ cực và người giúp sức chuẩn bị."
        )
      end)

      for d <- held,
          h = s.seats[d].holder,
          u <- [h, h[:deputy]],
          u,
          is_integer(u[:uid]),
          u[:bot] != true do
        safe(fn ->
          HacLong.Mailbox.send(u.uid, %{
            subject: "🌫 Tiên nhân sắp xâm chiếm #{info(d).name}",
            body:
              "#{r.warn_min} phút nữa Tiên nhân ngoại lục kéo tới #{info(d).name}. Hạ hết #{length(r.waves)} đợt quân và Tiên Tôn trong #{r.minutes} phút để giữ cực (Linh Khí +1). Thua thì cực bị chiếm đóng #{r.occupy_hours} giờ."
          })
        end)
      end
    end

    Map.put(s, :inv_warned, s.inv_next)
  end

  defp begin_invasion(s) do
    r = inv_rules()
    now = now_s()
    s = if s[:inv], do: finish_invasion(s), else: s
    held = for d <- @dirs, s.seats[d].holder, do: d
    s = Map.merge(s, %{inv_next: next_invasion(now + 60)})

    if held == [] do
      safe(fn ->
        HacLong.Chat.system(
          "🌫 Tiên nhân ngoại lục kéo tới Tứ Cực, thấy không cực nào có chủ nên bỏ đi."
        )
      end)

      s
    else
      dirs =
        Map.new(held, fn d ->
          {d, %{wave: 1, waves: length(r.waves), left: spawn_wave(d, 1), status: "run"}}
        end)

      s = Map.put(s, :inv, %{dirs: dirs, ends_at: now + r.minutes * 60, contrib: %{}})
      names = Enum.map_join(held, ", ", &info(&1).name)

      safe(fn ->
        HacLong.Chat.system(
          "⚔ Tiên nhân ngoại lục xâm chiếm #{names}! #{r.minutes} phút: hạ hết #{length(r.waves)} đợt quân rồi Tiên Tôn để giữ cực. Ai cũng tới giúp được."
        )
      end)

      publish(s)
    end
  end

  # thả đợt `wave` (1..số đợt; quá số đợt là Tiên Tôn) lên bản đồ cực `dir`; trả số con đã thả
  defp spawn_wave(dir, wave) do
    r = inv_rules()
    i = info(dir)
    boss? = wave > length(r.waves)
    n = if boss?, do: 1, else: Enum.at(r.waves, wave - 1)
    kind = if boss?, do: i.invader_boss, else: i.invader
    sp = Data.side_monster(kind)
    map = HacLong.World.Maps.get(i.map)
    # chừa quanh đài canh (Tiên nhân không đứng đè lối tới hình nhân)
    {gx, gy} = (Enum.find(map.npcs, &(&1.role == "pole_guard")) || %{at: {0, 0}}).at

    # không thả đè lên quái đang đứng (Tiên Tôn đè lính thì bấm Tiên Tôn lại đánh trúng lính)
    taken =
      safe(fn -> MapSet.new(HacLong.World.MapServer.snapshot(i.map).monsters, &{&1.x, &1.y}) end)

    taken = if is_struct(taken, MapSet), do: taken, else: MapSet.new()

    spots =
      for y <- 2..(map.height - 3),
          x <- 2..(map.width - 3),
          HacLong.World.Maps.walkable?(map, x, y),
          HacLong.World.Maps.portal_at(map, x, y) == nil,
          abs(x - gx) > 2 or abs(y - gy) > 2,
          not MapSet.member?(taken, {x, y}),
          do: {x, y}

    spots
    |> Enum.take_random(n)
    |> Enum.map(fn pos ->
      safe(fn ->
        HacLong.World.MapServer.put_monster(i.map, kind, pos, boss?, false, %{
          tien: dir,
          name: sp.name,
          level: sp.level
        })
      end)
    end)
    |> Enum.count(& &1)
  end

  defp on_tien_killed(%{inv: %{dirs: dirs} = inv} = s, dir, uid, name, boss?, left) do
    case dirs[dir] do
      %{status: "run"} = st ->
        r = inv_rules()
        pts = if boss?, do: r.boss_points, else: 1

        contrib =
          Map.update(inv.contrib, dir, %{uid => %{name: name, pts: pts}}, fn m ->
            Map.update(
              m,
              uid,
              %{name: name, pts: pts},
              &%{&1 | pts: &1.pts + pts, name: name || &1.name}
            )
          end)

        s = put_in(s.inv.contrib, contrib)

        cond do
          left > 0 ->
            publish(put_in(s.inv.dirs[dir].left, left))

          boss? or st.wave > length(r.waves) ->
            s = won(s, dir)

            if Enum.all?(s.inv.dirs, fn {_, x} -> x.status != "run" end),
              do: finish_invasion(s),
              else: publish(s)

          true ->
            wave = st.wave + 1
            n = spawn_wave(dir, wave)

            if wave > length(r.waves),
              do:
                safe(fn ->
                  HacLong.Chat.system(
                    "👑 #{Data.side_monster(info(dir).invader_boss).name} giáng xuống #{info(dir).name}!"
                  )
                end)

            publish(put_in(s.inv.dirs[dir], %{st | wave: wave, left: n}))
        end

      _ ->
        s
    end
  end

  defp on_tien_killed(s, _, _, _, _, _), do: s

  # đẩy lùi xong: Linh Khí +1, hết chiếm đóng, cả hướng +kinh nghiệm, thư thưởng
  defp won(s, dir) do
    r = inv_rules()
    seat = s.seats[dir]
    lk = min((seat[:linh_khi] || 0) + 1, rules().linh_khi_max)

    seat =
      %{seat | linh_khi: lk, occupied_until: nil}
      |> Map.put(:exp_until, now_s() + r.exp_hours * 3600)

    s = save_seat(s, dir, seat)
    s = put_in(s.inv.dirs[dir].status, "won")
    h = seat.holder
    contrib = Map.get(s.inv.contrib, dir, %{})

    mail = fn uid, subject, c ->
      safe(fn ->
        mail_cs(
          uid,
          Map.merge(
            %{
              subject: subject,
              body: "#{info(dir).name} đã đẩy lùi Tiên nhân ngoại lục.",
              event: "tien_nhan"
            },
            chest(c, dir)
          )
        )
      end)
    end

    if h && !h.bot, do: mail.(h.uid, "🛡 Giữ vững #{info(dir).name}", r.holder_reward)
    if h && h[:deputy], do: mail.(h.deputy.uid, "🛡 Phó tướng #{info(dir).name}", r.deputy_reward)

    ranked = contrib |> Enum.sort_by(fn {_, c} -> -c.pts end)

    for {{uid, _c}, i} <- Enum.with_index(ranked), is_integer(uid), not HacLong.Bots.bot?(uid) do
      mail.(uid, "⚔ Góp sức giữ #{info(dir).name}", r.helper_reward)
      if i < r.top_n, do: mail.(uid, "🏅 Top #{i + 1} giữ #{info(dir).name}", r.top_reward)
    end

    top =
      ranked |> Enum.take(r.top_n) |> Enum.map_join(", ", fn {_, c} -> "#{c.name} (#{c.pts})" end)

    safe(fn ->
      HacLong.Chat.system(
        "🎉 #{info(dir).name} đẩy lùi Tiên nhân! Linh Khí bậc #{lk}; cả hướng #{info(dir).name |> String.replace(" Cực", "")} +#{round(r.exp_pct * 100)}% kinh nghiệm #{r.exp_hours} giờ.#{if top != "", do: " Góp sức nhiều nhất: " <> top <> ".", else: ""}"
      )
    end)

    s
  end

  # hết giờ: cực chưa đẩy lùi bị chiếm đóng; Tiên nhân còn lại biến mất
  defp finish_invasion(%{inv: %{dirs: dirs}} = s) do
    r = inv_rules()

    s =
      Enum.reduce(dirs, s, fn {dir, st}, s ->
        safe(fn -> HacLong.World.MapServer.end_tien(info(dir).map) end)

        if st.status == "run" do
          seat = %{s.seats[dir] | occupied_until: now_s() + r.occupy_hours * 3600}

          safe(fn ->
            HacLong.Chat.system(
              "💀 #{info(dir).name} thất thủ! Tiên nhân chiếm đóng #{r.occupy_hours} giờ: không lộc ngày, khiêu chiến chỉ cần #{rules().occupied_streak} trận liên tiếp."
            )
          end)

          save_seat(s, dir, seat)
        else
          s
        end
      end)

    s = publish(Map.put(s, :inv, nil))
    effigy_end(s)
    s
  end

  defp finish_invasion(s), do: s

  # hết Tiên nhân: chủ cực đang mượn sức hình nhân tự trả (gọi Session ở tiến trình riêng, tránh chờ vòng với Session)
  defp effigy_end(s) do
    uids = for {_d, seat} <- s.seats, seat.holder, do: seat.holder.uid

    spawn(fn -> Enum.each(uids, &safe(fn -> HacLong.Game.Session.effigy_end(&1) end)) end)
    :ok
  end

  defp inv_view(s) do
    inv = s[:inv]

    %{
      active: inv != nil,
      ends_at: inv && inv.ends_at,
      next_at: s[:inv_next] || next_invasion(),
      dirs: (inv && inv.dirs) || %{},
      top:
        if(inv,
          do:
            Map.new(inv.contrib, fn {d, m} ->
              {d,
               m
               |> Enum.sort_by(fn {_, c} -> -c.pts end)
               |> Enum.take(5)
               |> Enum.map(fn {_, c} -> %{name: c.name, pts: c.pts} end)}
            end),
          else: %{}
        )
    }
  end

  defp publish(s) do
    safe(fn -> Phoenix.PubSub.broadcast(HacLong.PubSub, "poles", {:poles_inv, inv_view(s)}) end)

    # bản đồ cực còn đang bị Tiên nhân đánh, cho bot đọc nhanh (`tien_maps/0`)
    tm =
      case s[:inv] do
        %{dirs: dirs} -> for({d, %{status: "run"}} <- dirs, do: info(d).map)
        _ -> []
      end

    if :persistent_term.get(@tien_key, nil) != tm, do: :persistent_term.put(@tien_key, tm)
    s
  end

  @doc "Bản đồ cực đang bị Tiên nhân xâm chiếm (chưa đẩy lùi), đọc nhanh không qua tiến trình (bot dùng)."
  def tien_maps, do: :persistent_term.get(@tien_key, [])

  # ---------- luật ----------
  defp ref(%{holder: nil}), do: "beast"
  defp ref(%{holder: h}), do: "#{h.uid}:#{h.since}"

  @doc false
  def need(seat) do
    r = rules()
    if occupied?(seat), do: r.occupied_streak, else: r.win_streak
  end

  def occupied?(seat), do: is_integer(seat[:occupied_until]) and seat.occupied_until > now_s()

  defp streak(seat, uid, today) do
    case Map.get(seat.streaks, uid) do
      %{day: ^today} = st -> st
      %{} = st -> %{st | day: today, tries: 0}
      nil -> %{n: 0, day: today, tries: 0}
    end
  end

  defp put_streak(seat, uid, st), do: %{seat | streaks: Map.put(seat.streaks, uid, st)}

  defp check_start(s, who, dir) do
    r = rules()
    seat = s.seats[dir]

    cond do
      seat == nil ->
        {:error, "Cực không có."}

      (who[:wing] || 0) < r.min_wing_tier ->
        {:error, "Cần đang mặc cánh cấp #{r.min_wing_tier} trở lên mới khiêu chiến cực."}

      mine_account(s, who) != nil ->
        {d, _} = mine_account(s, who)

        {:error,
         "Tài khoản bạn đang giữ #{info(d).name}, mỗi tài khoản chỉ giữ một cực. Rời cực đó trước nếu muốn khiêu chiến cực khác."}

      seat.holder != nil and is_integer(seat.holder[:shield_until]) and
          seat.holder.shield_until > now_s() ->
        m = div(seat.holder.shield_until - now_s() + 59, 60)
        {:error, "#{seat.holder.name} vừa lên giữ cực, còn #{m} phút miễn khiêu chiến."}

      streak(seat, who.uid, day()).tries >= r.tries_per_day ->
        {:error,
         "Hôm nay bạn đã khiêu chiến #{info(dir).name} đủ #{r.tries_per_day} lần, mai quay lại."}

      seat.holder != nil and seat.snapshot == nil ->
        {:error, "Hình nhân chủ cực đang dựng lại, thử lại sau."}

      true ->
        {:ok, seat}
    end
  end

  defp mine(s, uid),
    do: Enum.find(s.seats, fn {_d, seat} -> seat.holder && seat.holder.uid == uid end)

  defp mine_account(s, who) do
    Enum.find(s.seats, fn {_d, seat} ->
      h = seat.holder

      h &&
        (h.uid == who.uid or
           (is_integer(h[:account]) and is_integer(who[:account]) and h.account == who.account))
    end)
  end

  # người khiêu chiến thắng đủ: lên ghế (bản nhân vật trước trận làm hình nhân)
  defp seize(s, dir, who, pre, announce \\ true) do
    s = vacate(s, dir, "lost", false)
    seat = s.seats[dir]
    r = rules()

    holder =
      %{
        uid: who.uid,
        account: who[:account],
        bot: who[:bot] == true,
        name: pre.name,
        since: now_s(),
        shield_until: now_s() + r.shield_min * 60,
        motto: nil,
        deputy: nil,
        reinforced_on: nil,
        reinforced_n: 0,
        defenses: 0
      }
      |> Map.merge(holder_look(pre))

    seat = %{
      seat
      | holder: holder,
        snapshot: snap(pre),
        streaks: %{},
        bank: 0,
        bank_day: nil,
        bank_n: 0
    }

    s = save_seat(s, dir, seat)

    msg =
      "✦ #{pre.name} đoạt được #{info(dir).name}! Hình nhân của #{pre.name} giờ canh giữ cực (#{r.shield_min} phút miễn khiêu chiến)."

    if announce, do: safe(fn -> HacLong.Chat.system(msg) end)
    {s, msg}
  end

  # chủ cực rời ghế (thua / tự rời / quản trị): ghi bia, lộc truyền thừa, thần thú về giữ
  defp vacate(s, dir, reason, announce \\ true) do
    seat = s.seats[dir]

    case seat && seat.holder do
      nil ->
        s

      h ->
        now = now_s()
        days = max(0, div(now - h.since, 86_400))

        safe(fn ->
          Repo.insert_all("pole_history", [
            %{
              pole: dir,
              user_id: h.uid,
              name: h.name,
              bot: h.bot,
              since: DateTime.from_unix!(h.since),
              until: DateTime.from_unix!(now),
              defenses: h.defenses || 0,
              reason: reason,
              inserted_at: DateTime.from_unix!(now)
            }
          ])
        end)

        unless h.bot, do: legacy(h, dir, days, reason)

        if announce and reason == "left",
          do:
            safe(fn ->
              HacLong.Chat.system(
                "✦ #{h.name} rời #{info(dir).name}, thần thú #{info(dir).beast.name} trở về giữ cực."
              )
            end)

        seat = %{seat | holder: nil, snapshot: nil, streaks: %{}, bank: 0, bank_n: 0}
        save_seat(s, dir, seat)
    end
  end

  defp legacy(h, dir, days, reason) do
    r = rules()
    d = min(days, r.legacy_cap_days)
    l = r.legacy_per_day
    gold = (l[:gold] || 0) * d
    cuc = (l[:cuc_an] || 0) * d
    why = if reason == "lost", do: "bị đoạt", else: "rời"

    if d > 0 do
      safe(fn ->
        mail_cs(h.uid, %{
          subject: "✦ Lộc truyền thừa #{info(dir).name}",
          body:
            "#{info(dir).name} đã #{why} sau #{days} ngày bạn giữ. Lộc truyền thừa theo số ngày đã giữ (tối đa #{r.legacy_cap_days} ngày).",
          gold: gold,
          items: if(cuc > 0, do: %{cuc_id(dir) => cuc}, else: %{})
        })
      end)
    end
  end

  # hình nhân thủ thắng: chủ cực +1 lần thủ, dồn Cực Ấn (tối đa mỗi ngày) vào thưởng ngày
  defp defended(%{holder: nil} = seat), do: seat

  defp defended(seat) do
    r = rules()
    today = day()
    n = if seat[:bank_day] == today, do: seat[:bank_n] || 0, else: 0
    add = if n < r.defense_cap_day, do: r.defense_cuc_an, else: 0

    %{
      seat
      | holder: Map.update(seat.holder, :defenses, 1, &(&1 + 1)),
        bank: (seat[:bank] || 0) + add,
        bank_day: today,
        bank_n: n + 1
    }
  end

  defp alert(%{holder: %{bot: false} = h}, dir, who, n) do
    if n == rules().alert_streak do
      safe(fn ->
        HacLong.Mailbox.send(h.uid, %{
          subject: "⚠ #{info(dir).name} đang bị công",
          body:
            "#{who.name} đã thắng hình nhân của bạn #{n} trận liên tiếp (cần #{need(%{occupied_until: nil}) - n} trận nữa để đoạt cực). Tới #{info(dir).name} gia cố để xóa chuỗi thắng của mọi người."
        })
      end)
    end
  end

  defp alert(_, _, _, _), do: :ok

  # thư thưởng có vàng: vàng × theo chuyển sinh người nhận (DECISIONS "Cân bằng vàng: thưởng cố định theo chuyển sinh")
  defp mail_cs(uid, attrs), do: HacLong.Mailbox.send_cs(uid, attrs)

  # Cực Ấn riêng từng cực (DECISIONS "Tứ Cực: Cực Ấn riêng từng cực"): thưởng ở cực nào là Cực Ấn của cực đó; `dir` nil
  # (bảng luật cho client) thì giữ khóa chung "cuc_an"
  defp chest(c, dir \\ nil) do
    items = Map.new(c[:items] || %{}, fn {k, v} -> {to_string(k), v} end)
    items = if (c[:cuc_an] || 0) > 0, do: Map.put(items, cuc_key(dir), c.cuc_an), else: items
    %{gold: c[:gold] || 0, items: items}
  end

  defp cuc_key(nil), do: "cuc_an"
  defp cuc_key(dir), do: cuc_id(dir)

  defp cuc(n, dir) when is_integer(n) and n > 0, do: %{cuc_id(dir) => n}
  defp cuc(_, _), do: %{}

  @doc "Mã vật phẩm Cực Ấn của cực `dir` (\"cuc_an_dong\" …): mỗi cực một loại, chỉ đổi được ở Sứ Giả cực đó."
  def cuc_id(dir), do: "cuc_an_" <> dir

  # thưởng ngày: tới giờ `payout_hour` mỗi ngày, mỗi ghế có chủ người thật (không bị chiếm đóng) một thư
  defp do_payout(s, now, force) do
    r = rules()
    today = day(now)

    if force or hour(now) >= r.payout_hour do
      Enum.reduce(@dirs, s, fn dir, s ->
        seat = s.seats[dir]

        cond do
          seat == nil or seat.holder == nil or seat[:paid_on] == today ->
            s

          seat.holder.bot ->
            save_seat(s, dir, %{seat | paid_on: today, bank: 0})

          occupied?(seat) ->
            save_seat(s, dir, %{seat | paid_on: today, bank: 0})

          true ->
            pay(seat, dir)
            save_seat(s, dir, %{seat | paid_on: today, bank: 0})
        end
      end)
    else
      s
    end
  end

  defp pay(seat, dir) do
    r = rules()
    lk = min(seat[:linh_khi] || 0, r.linh_khi_max)
    f = 1 + r.linh_khi_step * lk
    d = r.daily
    gold = round((d[:gold] || 0) * f)
    cuc = round((d[:cuc_an] || 0) * f) + (seat[:bank] || 0)
    items = Map.new(d[:items] || %{}, fn {k, v} -> {to_string(k), v} end)

    items =
      if lk >= 3,
        do:
          Map.merge(
            items,
            Map.new(d[:items_lk3] || %{}, fn {k, v} -> {to_string(k), v} end),
            fn _, a, b -> a + b end
          ),
        else: items

    items = if cuc > 0, do: Map.put(items, cuc_id(dir), cuc), else: items

    safe(fn ->
      mail_cs(seat.holder.uid, %{
        subject: "✦ Lộc #{info(dir).name}",
        body:
          "Lộc giữ #{info(dir).name} hôm nay (Linh Khí bậc #{lk}, ×#{f}). Hình nhân đã thủ thắng #{seat.holder.defenses || 0} trận kể từ khi bạn lên.",
        gold: gold,
        items: items
      })
    end)
  end

  defp expire_occupation(s) do
    Enum.reduce(@dirs, s, fn dir, s ->
      seat = s.seats[dir]

      if seat && is_integer(seat[:occupied_until]) and seat.occupied_until <= now_s(),
        do: save_seat(s, dir, %{seat | occupied_until: nil}),
        else: s
    end)
  end

  # ---------- giao diện ----------
  defp view_of(s, uid) do
    today = day()
    r = rules()

    seats =
      Enum.map(@dirs, fn dir ->
        seat = s.seats[dir]
        i = info(dir)
        h = seat.holder
        st = streak(seat, uid, today)

        %{
          dir: dir,
          name: i.name,
          map: i.map,
          element: i.element,
          color: i.color,
          title: i.title,
          beast: %{name: i.beast.name, sprite: i.beast.sprite},
          holder:
            h &&
              %{
                name: h.name,
                cls: h.cls,
                level: h.level,
                rebirths: h.rebirths,
                bot: h.bot,
                mine: h.uid == uid,
                days: div(now_s() - h.since, 86_400),
                since: h.since,
                motto: h[:motto],
                defenses: h[:defenses] || 0,
                look: h[:look],
                shield_s: max(0, (h[:shield_until] || 0) - now_s()),
                deputy: h[:deputy] && h.deputy[:name],
                reinforced_today: h[:reinforced_on] == today
              },
          need: if(h, do: need(seat), else: 1),
          linh_khi: seat[:linh_khi] || 0,
          occupied_s: if(occupied?(seat), do: seat.occupied_until - now_s(), else: 0),
          me: %{streak: st.n, tries_left: max(0, r.tries_per_day - st.tries)}
        }
      end)

    %{
      seats: seats,
      inv: inv_view(s),
      tranh: s[:tranh] && Map.take(s.tranh, [:at, :table, :matches, :champion]),
      tb_next: s[:tb_next] || next_tranh_ba(),
      guilds:
        for(
          {gid, n} <- :persistent_term.get(@guild_key, %{}),
          tag =
            Enum.find_value(s.seats, fn {_, seat} ->
              seat.holder && seat.holder[:guild_id] == gid && seat.holder[:guild_tag]
            end),
          do: %{tag: tag, n: n, on: n >= r.guild.min_poles}
        ),
      held:
        Enum.find_value(s.seats, fn {d, seat} -> seat.holder && seat.holder.uid == uid && d end),
      rules: %{
        min_wing_tier: r.min_wing_tier,
        win_streak: r.win_streak,
        occupied_streak: r.occupied_streak,
        tries_per_day: r.tries_per_day,
        shield_min: r.shield_min,
        charm_price: r.charm_price,
        payout_hour: r.payout_hour,
        motto_max: r.motto_max,
        buff: r.buff,
        daily: chest(r.daily),
        seize: chest(r.seize_chest),
        win: chest(r.win_reward),
        shop:
          Enum.map(
            r.shop,
            &%{
              id: &1.id,
              cost: &1.cost,
              needs: &1[:needs] || [],
              pole: &1[:pole],
              stack: &1[:stack] == true
            }
          ),
        guild_xp: r.guild.xp,
        guild_min: r.guild.min_poles
      }
    }
  end

  # ---------- lưu ----------
  defp holder_look(p) do
    g = Map.get(p, :guild)

    %{
      guild_id: g && g[:id],
      guild_tag: g && g[:tag],
      cls: p.cls,
      level: p.level,
      rebirths: Map.get(p, :rebirths) || 0,
      look: safe(fn -> HacLong.Game.Engine.look(p) end)
    }
  end

  defp snap(p), do: %{p | battle: nil} |> Map.drop([:mail_out])

  defp blank,
    do: %{
      holder: nil,
      snapshot: nil,
      streaks: %{},
      linh_khi: 0,
      occupied_until: nil,
      paid_on: nil,
      bank: 0,
      bank_day: nil,
      bank_n: 0
    }

  defp load do
    rows =
      boot_read(
        fn ->
          from(r in "pole_seats", select: %{pole: r.pole, data: r.data, snapshot: r.snapshot})
          |> Repo.all()
        end,
        []
      )

    by = Map.new(rows, &{&1.pole, &1})

    Map.new(@dirs, fn dir ->
      case by[dir] do
        nil -> {dir, blank()}
        row -> {dir, decode(row)}
      end
    end)
  end

  defp decode(%{data: d, snapshot: bin}) do
    seat = Map.merge(blank(), atomize(d))

    seat = %{
      seat
      | streaks: Map.new(seat.streaks || %{}, fn {k, v} -> {to_int(k), atomize(v)} end)
    }

    snapshot =
      if is_binary(bin),
        do: safe(fn -> :erlang.binary_to_term(bin) end),
        else: nil

    holder = seat.holder && atomize(seat.holder)
    %{seat | holder: holder, snapshot: snapshot}
  end

  @keys ~w(holder snapshot streaks linh_khi occupied_until exp_until paid_on bank bank_day bank_n uid account bot name cls level rebirths since shield_until motto deputy reinforced_on reinforced_n defenses look n day tries guild_id guild_tag)

  defp atomize(m) when is_map(m) do
    Map.new(m, fn
      {k, v} when is_binary(k) ->
        if k in @keys,
          do: {String.to_atom(k), if(k == "look", do: v, else: atomize(v))},
          else: {k, v}

      {k, v} ->
        {k, v}
    end)
  end

  defp atomize(v), do: v

  defp to_int(k) when is_integer(k), do: k
  defp to_int(k) when is_binary(k), do: String.to_integer(k)

  defp save_seat(s, dir, seat) do
    s = %{s | seats: Map.put(s.seats, dir, seat)}
    cache(s)

    data =
      seat
      |> Map.drop([:snapshot])
      |> Map.update(:streaks, %{}, fn m -> Map.new(m, fn {k, v} -> {to_string(k), v} end) end)

    bin = seat.snapshot && :erlang.term_to_binary(seat.snapshot)
    now = DateTime.truncate(DateTime.utc_now(), :second)

    safe(fn ->
      Repo.insert_all(
        "pole_seats",
        [%{pole: dir, data: data, snapshot: bin, inserted_at: now, updated_at: now}],
        on_conflict: {:replace, [:data, :snapshot, :updated_at]},
        conflict_target: :pole
      )
    end)

    s
  end

  defp cache(s) do
    held = for {d, seat} <- s.seats, seat.holder, into: %{}, do: {seat.holder.uid, d}
    if :persistent_term.get(@held_key, nil) != held, do: :persistent_term.put(@held_key, held)

    effigy =
      for {_d, seat} <- s.seats,
          seat.holder,
          into: %{},
          do:
            {seat.holder.uid,
             %{level: seat.holder[:level] || 0, rebirths: seat.holder[:rebirths] || 0}}

    if :persistent_term.get(@effigy_key, nil) != effigy,
      do: :persistent_term.put(@effigy_key, effigy)

    xp =
      for {d, seat} <- s.seats, is_integer(seat[:exp_until]), into: %{}, do: {d, seat.exp_until}

    if :persistent_term.get(@dirxp_key, nil) != xp, do: :persistent_term.put(@dirxp_key, xp)

    gs =
      s.seats
      |> Enum.map(fn {_, seat} -> seat.holder && seat.holder[:guild_id] end)
      |> Enum.reject(&is_nil/1)
      |> Enum.frequencies()

    if :persistent_term.get(@guild_key, nil) != gs, do: :persistent_term.put(@guild_key, gs)

    champ = get_in(s, [:tranh, :champion])

    if :persistent_term.get(@champ_key, :unset) != champ,
      do: :persistent_term.put(@champ_key, champ)
  end

  # đọc trạng thái lúc khởi động: server vừa bật, nhiều tiến trình cùng đọc database nên hết kết nối tạm thời. Đọc
  # hỏng mà coi như trống thì mất chủ cực / Thiên Hạ Đệ Nhất (rồi lưu đè trống), nên thử lại (tối đa ~30 giây) rồi mới
  # dừng (supervisor khởi động lại). Tắt tự chạy (test) thì như cũ: hỏng là trả `fallback`.
  defp boot_read(f, fallback, n \\ 20) do
    f.()
  rescue
    e ->
      cond do
        not auto?() ->
          fallback

        n > 0 ->
          Logger.warning("Tứ Cực: đọc trạng thái lỗi, thử lại: " <> Exception.message(e))
          Process.sleep(1500)
          boot_read(f, fallback, n - 1)

        true ->
          reraise e, __STACKTRACE__
      end
  end

  defp safe(f) do
    f.()
  rescue
    e ->
      Logger.error("Tứ Cực: " <> Exception.message(e))
      nil
  catch
    :exit, _ -> nil
  end
end
