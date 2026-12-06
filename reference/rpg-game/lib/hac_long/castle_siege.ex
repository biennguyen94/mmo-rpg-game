defmodule HacLong.CastleSiege do
  @moduledoc """
  Công Thành Chiến (kiểu MU Castle Siege, DECISIONS B-22; số ở `RULES.castle_siege`).

  - **Lịch** (giờ Việt Nam, hàm thuần `next_start/1`): mỗi tuần vào thứ `weekday` lúc `hour:minute`, đánh `run_minutes`
    phút trên bản đồ chung `map` (`event: "castle_siege"`).
  - **Đăng ký** (`register/2`, ở Người Gác Tháp, trước giờ đánh): bang chủ / phó bang, tốn `register_gold` vàng của người
    đăng ký. Bang đang giữ thành không cần đăng ký.
  - **Vào** (`enter/2`, từ Session): trong lúc đánh, thành viên từ `min_level` của bang đã đăng ký hoặc bang giữ thành
    (quản trị mở ngay thì mọi bang); đứng ở sân phía nam. Gục thì về Làng (không mất vàng), vào lại được.
  - **Vương Miện** (`crown`) ở giữa thành: bang ra đòn cuối thì **giữ Vương Miện** (`defeated/3`); Vương Miện hiện lại
    sau `crown.respawn_s` giây; bang đang giữ vẫn đánh được nó. Máu chung cho mọi người, mọi bang, không hồi khi bỏ dở;
    mạnh theo chuyển sinh cao nhất trong thành (`crown_scale/2`). Người các bang khác nhau đồ sát nhau (`HacLong.Slay`)
    không mất vàng, không tên đỏ; cùng bang không đánh nhau; **Vương Miện đang hiện thì không mở trận đồ sát mới**
    (DECISIONS "Công Thành Chiến: Vương Miện hiện thì ngưng đồ sát"), trận đang dở đánh tới xong.
  - **Điểm** (DECISIONS "Công Thành Chiến tính điểm"): bang giữ Vương Miện `points.per_second` điểm mỗi giây, sát thương
    lên Vương Miện `points.crown_pct` điểm mỗi 1% máu (`crown_hit/3`), đòn kết liễu + `points.crown_kill`, hạ người
    bang khác `points.kill` (`kill/2`), chủ động đồ sát mà thua − `points.attack_lose` (`attack_lost/1`). Gục trong thành chờ `respawn_wait_s` giây mới vào lại (`died/1`).
  - **Kết thúc:** hết giờ mà Vương Miện đang bị đánh thì đánh thêm (tối đa `overtime.max_s`). Bang nhiều điểm nhất là
    **Chủ Thành** tới trận sau (giữ trong bảng `castle_siege`; bằng điểm thì Chủ Thành cũ). Người ở trong thành từ
    `reward_min_inside_s` giây nhận `reward` (bang nhất) / `reward_second` (bang nhì) qua thư. Người còn trong thành về
    Làng.

  Trạng thái công khai ở ETS (`status/0`) để Session / `Engine.view` đọc không cần gọi tiến trình. Tiến trình không gọi
  đồng bộ vào Session (đưa người về Làng, gửi thư chạy trong Task). `config :hac_long, :castle_siege, auto: false`
  (test): không tự chạy theo lịch, không tự nạp từ database (`reload/0`).
  """
  use GenServer
  require Logger

  import Ecto.Query

  alias HacLong.{Chat, Guilds, Mailbox, Repo, World}
  alias HacLong.Game.{Data, Session}
  alias HacLong.World.{MapServer, Maps}

  @r Data.rules().castle_siege
  @utc_offset 7 * 3600
  @table :castle_siege

  def rules, do: @r
  def map_id, do: @r.map
  def crown_kind, do: @r.crown.kind

  def start_link(_), do: GenServer.start_link(__MODULE__, :ok, name: __MODULE__)

  # ---------- Lịch (hàm thuần) ----------

  @doc "Lần đánh tiếp theo (unix) sau `now`: thứ `weekday` lúc `hour:minute` giờ Việt Nam."
  def next_start(now \\ DateTime.utc_now()) do
    t = DateTime.to_unix(now)
    local = DateTime.from_unix!(t + @utc_offset)
    days = rem(@r.weekday - Date.day_of_week(local) + 7, 7)

    at =
      DateTime.new!(Date.add(DateTime.to_date(local), days), Time.new!(@r.hour, @r.minute, 0))
      |> DateTime.to_unix()
      |> Kernel.-(@utc_offset)

    if at > t, do: at, else: at + 7 * 86_400
  end

  # ---------- Đọc trạng thái (không gọi tiến trình) ----------

  @doc "`%{phase: \"idle\" | \"fight\", ends_at, next_at, owner, holder, registered, open_all, crown}`."
  def status do
    with ref when ref != :undefined <- :ets.whereis(@table),
         [{:status, s}] <- :ets.lookup(@table, :status) do
      s
    else
      _ ->
        %{
          phase: "idle",
          ends_at: nil,
          next_at: next_start(),
          owner: nil,
          holder: nil,
          registered: [],
          open_all: false,
          crown: false,
          crown_back: nil,
          points: [],
          top_k: @r.crown.min_k,
          overtime: false
        }
    end
  end

  def fighting?, do: status().phase == "fight"

  @doc "Thông tin cho giao diện."
  def view(p) do
    s = status()
    g = p[:guild]

    Map.merge(Map.drop(s, [:registered]), %{
      min_level: @r.min_level,
      run_minutes: @r.run_minutes,
      register_gold: @r.register_gold,
      points_rule:
        Map.take(@r.points, [:per_second, :kill, :attack_lose, :crown_pct, :crown_kill]),
      crown_respawn_s: @r.crown.respawn_s,
      respawn_wait_s: @r.respawn_wait_s,
      overtime_max_s: @r.overtime.max_s,
      min_inside_s: @r.reward_min_inside_s,
      # vừa gục trong thành: số giây còn chờ (nút Vào thành đếm ngược)
      wait: if(is_binary(p[:name]), do: respawn_left({:name, p.name}), else: 0),
      registered_count: length(s.registered),
      mine_registered: g != nil and g.id in s.registered,
      can_enter: g != nil and allowed?(s, g.id),
      staff: g != nil and g.role in ~w(leader officer),
      inside: p[:pos] != nil and p.pos.map == @r.map
    })
  end

  defp allowed?(s, gid),
    do: s.open_all or gid in s.registered or (s.owner != nil and s.owner.id == gid)

  @doc "Lý do người `p` không được đánh Vương Miện (chưa đánh, không có bang), nil nếu được."
  def crown_blocked(p, m) do
    s = status()

    cond do
      m.kind != @r.crown.kind -> nil
      s.phase != "fight" -> "Công Thành Chiến chưa bắt đầu."
      p[:guild] == nil -> "Cần ở trong một bang."
      true -> nil
    end
  end

  @doc "Chỉ số Vương Miện (quái bản đồ sự kiện)."
  def crown_spec do
    c = @r.crown
    %{id: c.kind, name: c.name, level: c.level, mult: c.mult}
  end

  @doc """
  Vương Miện mạnh theo `k` (chuyển sinh cao nhất trong thành, từ `crown.min_k` tới `crown.max_k`): máu, thủ × `hp_mult` ×
  (1 + `hp_per_cs` × (k − min_k)); công × `atk_mult` × (1 + `atk_per_cs` × (k − min_k)). Hàm thuần trên quái trận.
  """
  def crown_scale(m, k) do
    c = @r.crown
    d = min(max(k || 0, c.min_k), c.max_k) - c.min_k
    fh = c.hp_mult * (1 + c.hp_per_cs * d)
    fa = c.atk_mult * (1 + c.atk_per_cs * d)
    up = fn m, key, f -> if is_number(m[key]), do: Map.put(m, key, round(m[key] * f)), else: m end
    m |> up.(:maxHp, fh) |> up.(:hp, fh) |> up.(:atk, fa)
  end

  @doc "Trận vừa dựng với Vương Miện: mạnh theo chuyển sinh cao nhất đang ở trong thành (`status().top_k`)."
  def scale_crown(%{battle: %{monster: m}} = p) do
    if m[:id] == @r.crown.kind or m[:kind] == @r.crown.kind,
      do: put_in(p.battle.monster, crown_scale(m, status().top_k)),
      else: p
  end

  @doc "Số giây còn phải chờ mới vào lại thành sau khi gục (0: vào được). `who`: uid hoặc `{:name, tên}` (giao diện)."
  def respawn_left(who) do
    with ref when ref != :undefined <- :ets.whereis(@table),
         [{_, at}] <- :ets.lookup(@table, {:dead, who}) do
      max(0, at + @r.respawn_wait_s - System.os_time(:second))
    else
      _ -> 0
    end
  end

  @doc """
  Người `uid` (tên `name`, để giao diện đếm ngược) vừa gục trong thành (thua Vương Miện / bị đồ sát): chờ
  `respawn_wait_s` giây mới vào lại.
  """
  def died(uid, name \\ nil) do
    if :ets.whereis(@table) != :undefined do
      now = System.os_time(:second)
      :ets.insert(@table, {{:dead, uid}, now})
      if name, do: :ets.insert(@table, {{:dead, {:name, name}}, now})
    end

    :ok
  end

  @doc """
  Người bang `guild` gây `dmg` sát thương lên Vương Miện (máu tối đa `max`): bang + `points.crown_pct` điểm mỗi 1% máu.
  """
  def crown_hit(guild, dmg, max)
      when is_map(guild) and is_number(dmg) and dmg > 0 and is_number(max) and max > 0,
      do: GenServer.cast(__MODULE__, {:crown_hit, Map.take(guild, [:id, :name, :tag]), dmg, max})

  def crown_hit(_, _, _), do: :ok

  @doc """
  Điểm sát thương Vương Miện (hàm thuần): `dmg` trên máu tối đa `max` → `points.crown_pct` điểm mỗi 1% (số thực).
  """
  def crown_points(dmg, max), do: dmg * 100 / max(max, 1) * @r.points.crown_pct

  @doc "Người bang `guild` chủ động đồ sát mà thua: bang − `points.attack_lose` điểm (không dưới 0)."
  def attack_lost(guild) when is_map(guild),
    do: GenServer.cast(__MODULE__, {:attack_lost, Map.take(guild, [:id, :name, :tag])})

  def attack_lost(_), do: :ok

  @doc "Người bang `guild` hạ người `loser` (tên `name`) trong thành: + `points.kill` điểm cho bang, người gục chờ vào lại."
  def kill(guild, loser, name \\ nil) do
    died(loser, name)

    if guild && Process.whereis(__MODULE__),
      do: GenServer.cast(__MODULE__, {:kill, Map.take(guild, [:id, :name, :tag])})

    :ok
  end

  # ---------- Đăng ký, vào ----------

  @doc "Bang chủ / phó bang đăng ký bang mình cho trận tới (tốn `register_gold`). Trả `{kết_quả, nhân_vật}`."
  def register(p, _uid) do
    g = p[:guild]
    s = status()

    cond do
      g == nil ->
        {%{ok: false, msg: "Cần ở trong một bang."}, p}

      g.role not in ~w(leader officer) ->
        {%{ok: false, msg: "Chỉ bang chủ / phó bang được đăng ký."}, p}

      s.phase == "fight" ->
        {%{ok: false, msg: "Công Thành Chiến đang diễn ra, đăng ký trận sau."}, p}

      s.owner && s.owner.id == g.id ->
        {%{ok: false, msg: "Bang bạn đang giữ thành, không cần đăng ký."}, p}

      g.id in s.registered ->
        {%{ok: false, msg: "Bang bạn đã đăng ký rồi."}, p}

      p.gold < @r.register_gold ->
        {%{ok: false, msg: "Cần #{@r.register_gold} vàng để đăng ký."}, p}

      true ->
        case GenServer.call(__MODULE__, {:register, g.id}) do
          :ok ->
            {%{
               ok: true,
               msg:
                 "🏰 Đã đăng ký bang [#{g.tag}] cho Công Thành Chiến (−#{@r.register_gold} vàng)."
             }, %{p | gold: p.gold - @r.register_gold}}

          {:error, msg} ->
            {%{ok: false, msg: msg}, p}
        end
    end
  end

  @doc "Vào thành (Session gọi). Trả `{kết_quả, nhân_vật}`."
  def enter(p, uid) do
    s = status()
    g = p[:guild]

    cond do
      World.near_npc(p, ["tower"]) == nil ->
        {%{ok: false, msg: "Hãy đến gặp Người Gác Tháp ở Làng."}, p}

      p.battle ->
        {%{ok: false, msg: "Đang trong trận đấu."}, p}

      s.phase != "fight" ->
        {%{ok: false, msg: "Công Thành Chiến chưa bắt đầu."}, p}

      g == nil ->
        {%{ok: false, msg: "Cần ở trong một bang."}, p}

      not allowed?(s, g.id) ->
        {%{ok: false, msg: "Bang bạn chưa đăng ký Công Thành Chiến."}, p}

      p.level < @r.min_level ->
        {%{ok: false, msg: "Cần cấp #{@r.min_level}."}, p}

      p.hp <= 0 ->
        {%{ok: false, msg: "Bạn cần hồi máu trước."}, p}

      (w = respawn_left(uid)) > 0 ->
        {%{ok: false, msg: "Bạn vừa gục trong thành, chờ #{w} giây nữa mới vào lại."}, p}

      true ->
        GenServer.cast(__MODULE__, {:entered, uid, Map.take(g, [:id, :name, :tag])})

        {%{
           ok: true,
           msg:
             "🏰 Vào Thành Hắc Long! Đánh Vương Miện ở giữa thành lấy điểm cho bang; Vương Miện đang hiện thì không đồ sát, chỉ lúc nó vừa bị hạ. Hết giờ bang nhiều điểm nhất làm Chủ Thành."
         }, World.warp(p, uid, spawn_pos())}
    end
  end

  defp spawn_pos do
    m = Maps.get(@r.map)
    [y0, y1] = @r.spawn_rows

    {x, y} =
      Enum.random(for y <- y0..y1, x <- 0..(m.width - 1), Maps.walkable?(m, x, y), do: {x, y})

    %{map: @r.map, x: x, y: y}
  end

  # ---------- Từ trò chơi / quản trị ----------

  @doc "Người `uid` (bang `guild`) vừa hạ quái `mid` trên bản đồ thành."
  def defeated(uid, mid, guild),
    do:
      if(Process.whereis(__MODULE__),
        do: GenServer.cast(__MODULE__, {:defeated, uid, mid, guild})
      )

  @doc "Bắt đầu ngay (quản trị / test). `open_all`: mọi bang vào được."
  def start_now(open_all \\ true), do: GenServer.call(__MODULE__, {:start, open_all})

  @doc "Quản trị / thử: bang `guild` hạ Vương Miện ngay (Vương Miện biến mất, đồ sát mở tới khi nó hiện lại)."
  def take_now(guild), do: GenServer.call(__MODULE__, {:take, guild})

  @doc "Kết thúc ngay (test)."
  def finish_now, do: GenServer.call(__MODULE__, :finish)

  @doc "Nạp lại Chủ Thành / đăng ký từ database."
  def reload, do: GenServer.call(__MODULE__, :reload)

  @doc "Tính điểm / thời gian có mặt ngay (test). `extra`: cộng thêm giây có mặt cho từng người `%{uid => giây}`."
  def tick_now(extra \\ %{}), do: GenServer.call(__MODULE__, {:tick, extra})

  # ---------- Máy chủ ----------

  @impl true
  def init(:ok) do
    :ets.new(@table, [:named_table, :public, read_concurrency: true])

    s = %{
      phase: :idle,
      ends_at: nil,
      owner: nil,
      registered: [],
      holder: nil,
      open_all: false,
      crown: nil,
      crown_back: nil,
      inside: MapSet.new(),
      timer: nil
    }

    s = Map.merge(s, fresh())
    if auto?(), do: send(self(), :load)
    {:ok, publish(s)}
  end

  # điểm từng bang, bang đã vào, người đã vào (bang), giây có mặt, chuyển sinh cao nhất, hiệp phụ đã dùng, lần tính trước
  defp fresh,
    do: %{
      points: %{},
      guilds: %{},
      who: %{},
      present: %{},
      top_k: @r.crown.min_k,
      over: 0,
      last: System.os_time(:second)
    }

  defp auto?, do: Application.get_env(:hac_long, :castle_siege, [])[:auto] != false

  @impl true
  def handle_call({:register, gid}, _from, s) do
    if s.phase == :fight or gid in s.registered do
      {:reply, {:error, "Không đăng ký được lúc này."}, s}
    else
      s = %{s | registered: s.registered ++ [gid]}
      save(s)
      {:reply, :ok, publish(s)}
    end
  end

  def handle_call({:start, open_all}, _from, s) do
    s = if s.phase == :fight, do: finish(cancel(s)), else: s
    {:reply, :ok, begin(cancel(s), open_all)}
  end

  def handle_call(:finish, _from, s),
    do: {:reply, :ok, if(s.phase == :fight, do: finish(cancel(s)), else: s)}

  def handle_call(:reload, _from, s), do: {:reply, :ok, s |> load() |> publish()}

  def handle_call({:take, guild}, _from, %{phase: :fight, crown: mid} = s) when mid != nil do
    safe(fn -> MapServer.clear_monsters(@r.map) end)
    {:reply, :ok, capture(s, guild)}
  end

  def handle_call({:take, _}, _from, s), do: {:reply, {:error, "Vương Miện chưa hiện."}, s}

  def handle_call({:tick, extra}, _from, s) do
    s = if s.phase == :fight, do: tick(s), else: s
    s = %{s | present: Map.merge(s.present, extra, fn _, a, b -> a + b end)}
    {:reply, :ok, publish(s)}
  end

  @impl true
  def handle_cast({:entered, uid, g}, s) do
    {:noreply,
     %{
       s
       | inside: MapSet.put(s.inside, uid),
         who: Map.put(s.who, uid, g.id),
         guilds: Map.put(s.guilds, g.id, g)
     }}
  end

  def handle_cast({:defeated, uid, mid, guild}, %{phase: :fight, crown: mid} = s)
      when guild != nil do
    _ = uid
    {:noreply, capture(s, guild)}
  end

  def handle_cast({:defeated, _, _, _}, s), do: {:noreply, s}

  def handle_cast({:kill, g}, %{phase: :fight} = s) do
    {:noreply,
     publish(%{
       s
       | points: Map.update(s.points, g.id, @r.points.kill, &(&1 + @r.points.kill)),
         guilds: Map.put(s.guilds, g.id, g)
     })}
  end

  def handle_cast({:kill, _}, s), do: {:noreply, s}

  def handle_cast({:crown_hit, g, dmg, max}, %{phase: :fight} = s) do
    add = crown_points(dmg, max)

    {:noreply,
     publish(%{
       s
       | points: Map.update(s.points, g.id, add, &(&1 + add)),
         guilds: Map.put(s.guilds, g.id, g)
     })}
  end

  def handle_cast({:crown_hit, _, _, _}, s), do: {:noreply, s}

  def handle_cast({:attack_lost, g}, %{phase: :fight} = s) do
    sub = @r.points.attack_lose

    {:noreply,
     publish(%{
       s
       | points: Map.update(s.points, g.id, 0, &max(0, &1 - sub)),
         guilds: Map.put(s.guilds, g.id, g)
     })}
  end

  def handle_cast({:attack_lost, _}, s), do: {:noreply, s}

  # bang `guild` hạ Vương Miện: giữ nó, + crown_kill, đồ sát mở tới khi nó hiện lại
  defp capture(s, guild) do
    g = %{id: guild.id, name: guild.name, tag: guild.tag}
    # bang giữ trước được tính điểm tới lúc mất Vương Miện
    s = accrue(s)

    Chat.system(
      "👑 [#{g.tag}] #{g.name} hạ Vương Miện (+#{@r.points.crown_kill} điểm) và giữ nó! Đồ sát mở trong #{@r.crown.respawn_s} giây tới khi Vương Miện hiện lại."
    )

    Process.send_after(self(), :crown, @r.crown.respawn_s * 1000)
    add = @r.points.crown_kill

    nudge(%{
      s
      | holder: g,
        crown: nil,
        crown_back: System.os_time(:second) + @r.crown.respawn_s,
        guilds: Map.put(s.guilds, g.id, g),
        points: Map.update(s.points, g.id, add, &(&1 + add))
    })
  end

  @impl true
  def handle_info(:load, s), do: {:noreply, s |> load() |> publish() |> schedule()}

  def handle_info(:start, s) do
    # D3: quản trị tắt sự kiện: bỏ lần này, hẹn lần sau
    if HacLong.EventSwitch.off?("cs") do
      Chat.system("🏰 Công Thành Chiến tuần này tạm nghỉ.")

      {:noreply,
       arm(%{s | timer: nil}, next_start(DateTime.add(DateTime.utc_now(), 120)), :start)}
    else
      {:noreply, begin(%{s | timer: nil}, false)}
    end
  end

  def handle_info(:finish, s) do
    s = %{s | timer: nil}

    # C: hết giờ mà Vương Miện đang bị đánh thì đánh thêm từng `overtime.step_s` giây (tối đa `overtime.max_s`)
    if s.phase == :fight and s.over < @r.overtime.max_s and crown_busy?(s) do
      if s.over == 0,
        do: Chat.system("⏳ Công Thành Chiến: Vương Miện đang bị đánh, đánh thêm tới khi xong!")

      ends = s.ends_at + @r.overtime.step_s

      {:noreply,
       %{s | over: s.over + @r.overtime.step_s, ends_at: ends} |> publish() |> arm(ends, :finish)}
    else
      {:noreply, finish(s)}
    end
  end

  def handle_info(:tick, %{phase: :fight} = s) do
    Process.send_after(self(), :tick, @r.points.tick_s * 1000)
    {:noreply, s |> tick() |> publish()}
  end

  def handle_info(:tick, s), do: {:noreply, s}

  def handle_info(:crown, %{phase: :fight} = s), do: {:noreply, publish(spawn_crown(s))}
  def handle_info(:crown, s), do: {:noreply, s}

  # ---------- Diễn biến ----------

  defp begin(s, open_all) do
    if not open_all and s.registered == [] and s.owner == nil do
      Chat.system("🏰 Công Thành Chiến tuần này không có bang nào đăng ký.")
      s |> publish() |> schedule()
    else
      safe(fn -> MapServer.clear_monsters(@r.map) end)
      ends = System.os_time(:second) + @r.run_minutes * 60

      s =
        Map.merge(s, %{
          phase: :fight,
          ends_at: ends,
          holder: s.owner,
          open_all: open_all,
          inside: MapSet.new()
        })
        |> Map.merge(fresh())

      s =
        if s.owner,
          do: %{s | guilds: Map.put(s.guilds, s.owner.id, s.owner), points: %{s.owner.id => 0}},
          else: s

      s = spawn_crown(s)
      Process.send_after(self(), :tick, @r.points.tick_s * 1000)

      Chat.system(
        "🏰 Công Thành Chiến bắt đầu (#{@r.run_minutes} phút)! Thành viên các bang đã đăng ký gặp Người Gác Tháp ở Làng để vào thành. Đánh Vương Miện lấy điểm cho bang (Vương Miện đang hiện thì không đồ sát), hết giờ bang nhiều điểm nhất làm Chủ Thành."
      )

      s |> publish() |> arm(ends, :finish)
    end
  end

  defp spawn_crown(s) do
    {x, y} = List.to_tuple(@r.crown.at)

    case safe(fn ->
           MapServer.put_monster(
             @r.map,
             @r.crown.kind,
             {x, y},
             true,
             false,
             Map.put(Map.take(crown_spec(), [:name, :level]), :crown, true)
           )
         end) do
      %{id: id} -> nudge(%{s | crown: id, crown_back: nil})
      _ -> s
    end
  end

  defp finish(s) do
    s = tick(s)
    {first, second} = ranking(s)
    owner = first || s.owner

    text =
      cond do
        first ->
          "🏆 Công Thành Chiến kết thúc: [#{first.tag}] #{first.name} là Chủ Thành Hắc Long (#{round(s.points[first.id])} điểm)!" <>
            if(second,
              do:
                " Hạng nhì: [#{second.tag}] #{second.name} (#{round(s.points[second.id])} điểm).",
              else: ""
            )

        owner ->
          "🏰 Công Thành Chiến kết thúc: không bang nào có điểm, [#{owner.tag}] #{owner.name} vẫn là Chủ Thành."

        true ->
          "🏰 Công Thành Chiến kết thúc: chưa bang nào giữ được thành."
      end

    Chat.system(text)
    inside = MapSet.to_list(s.inside)
    # D: chỉ người ở trong thành đủ lâu
    stayed = fn g ->
      for {uid, gid} <- s.who,
          gid == g.id,
          Map.get(s.present, uid, 0) >= @r.reward_min_inside_s,
          do: uid
    end

    win_uids = if first, do: stayed.(first), else: []
    second_uids = if second, do: stayed.(second), else: []

    Task.start(fn ->
      safe(fn -> MapServer.clear_monsters(@r.map) end)
      Enum.each(inside, &send_home/1)
      if first, do: reward(first, win_uids, 1)
      if second, do: reward(second, second_uids, 2)
    end)

    s = %{
      s
      | phase: :idle,
        ends_at: nil,
        owner: owner,
        registered: [],
        holder: nil,
        open_all: false,
        crown: nil,
        crown_back: nil,
        inside: MapSet.new()
    }

    s = Map.merge(s, fresh())
    save(s)
    s |> publish() |> schedule()
  end

  # Bang nhất, bang nhì theo điểm (>0). Bằng điểm: Chủ Thành cũ, rồi bang đang giữ Vương Miện, rồi bang có điểm trước.
  defp ranking(s) do
    pref = fn gid ->
      {-Map.get(s.points, gid, 0), if(s.owner && s.owner.id == gid, do: 0, else: 1),
       if(s.holder && s.holder.id == gid, do: 0, else: 1), gid}
    end

    ranked =
      s.points
      |> Enum.filter(fn {_, v} -> v > 0 end)
      |> Enum.map(&elem(&1, 0))
      |> Enum.sort_by(pref)
      |> Enum.map(&guild_of(s, &1))
      |> Enum.reject(&is_nil/1)

    {Enum.at(ranked, 0), Enum.at(ranked, 1)}
  end

  defp guild_of(s, gid) do
    s.guilds[gid] || (s.owner && s.owner.id == gid && s.owner) ||
      (s.holder && s.holder.id == gid && s.holder)
  end

  # A, D, E: cộng điểm cho bang giữ Vương Miện, giây có mặt cho người đang ở trong thành; chuyển sinh cao nhất trong thành
  defp tick(s) do
    now = System.os_time(:second)
    dt = max(0, now - s.last)
    s = accrue(s)

    here =
      (safe(fn -> MapServer.snapshot(@r.map).players end) || [])
      |> Enum.filter(&Map.has_key?(s.who, &1.id))

    present =
      Enum.reduce(here, s.present, fn pl, acc -> Map.update(acc, pl.id, dt, &(&1 + dt)) end)

    top = Enum.reduce(here, 0, &max(&1[:rebirths] || 0, &2))
    %{s | present: present, top_k: min(max(top, @r.crown.min_k), @r.crown.max_k)}
  end

  defp accrue(s) do
    now = System.os_time(:second)
    dt = max(0, now - s.last)
    add = dt * @r.points.per_second

    points =
      if s.holder && add > 0,
        do: Map.update(s.points, s.holder.id, add, &(&1 + add)),
        else: s.points

    %{s | points: points, last: now}
  end

  defp crown_busy?(s) do
    s.crown != nil and
      Enum.any?(
        safe(fn -> MapServer.snapshot(@r.map).monsters end) || [],
        &(&1.id == s.crown and &1.busy)
      )
  end

  defp reward(g, uids, rank) do
    r = if rank == 1, do: @r.reward, else: @r.reward_second
    items = Map.new(r.items, fn {k, v} -> {to_string(k), v} end)

    {subject, body} =
      if rank == 1,
        do:
          {"🏰 Chủ Thành Hắc Long",
           "Bang [#{g.tag}] #{g.name} nhiều điểm nhất Công Thành Chiến và làm Chủ Thành. Phần thưởng cho người đã ở trong thành từ #{div(@r.reward_min_inside_s, 60)} phút."},
        else:
          {"🏰 Công Thành Chiến: hạng nhì",
           "Bang [#{g.tag}] #{g.name} đứng thứ nhì Công Thành Chiến. Phần thưởng cho người đã ở trong thành từ #{div(@r.reward_min_inside_s, 60)} phút."}

    for uid <- uids do
      safe(fn ->
        Mailbox.send_cs(uid, %{
          subject: subject,
          event: "cs",
          rank: rank,
          body: body,
          gold: r.gold,
          items: items
        })
      end)
    end
  end

  # Vương Miện hiện / bị hạ: người trong thành nhận lại trạng thái (thanh sự kiện, nút đồ sát `slayMap`)
  # (ghi trạng thái công khai trước để Session đọc đúng)
  defp nudge(s) do
    s = publish(s)
    ids = MapSet.to_list(s.inside)
    if ids != [], do: Task.start(fn -> Enum.each(ids, &Session.refresh_view/1) end)
    s
  end

  defp send_home(uid) do
    safe(fn ->
      if Session.online?(uid) do
        Session.admin(uid, fn p ->
          if p.pos.map == @r.map and p.battle == nil,
            do:
              {:ok, World.warp(p, uid, World.village_spawn()),
               "Công Thành Chiến kết thúc, bạn được đưa về Làng."},
            else: {:error, "không ở trong thành"}
        end)
      end
    end)
  end

  # ---------- Lưu ----------

  defp load(s) do
    case safe(fn ->
           Repo.one(
             from c in "castle_siege",
               where: c.id == 1,
               select: %{owner: c.owner_guild_id, registered: c.registered}
           )
         end) do
      %{owner: gid, registered: reg} ->
        %{s | owner: gid && safe(fn -> Guilds.info_brief(gid) end), registered: reg || []}

      # chưa có dòng nào: chưa ai giữ thành, chưa ai đăng ký
      nil ->
        %{s | owner: nil, registered: []}

      _ ->
        s
    end
  end

  defp save(s) do
    now = DateTime.utc_now() |> DateTime.truncate(:second)

    row = %{
      id: 1,
      owner_guild_id: s.owner && s.owner.id,
      owner_since: s.owner && now,
      registered: s.registered,
      inserted_at: now,
      updated_at: now
    }

    safe(fn ->
      Repo.insert_all("castle_siege", [row],
        on_conflict: {:replace, [:owner_guild_id, :registered, :updated_at]},
        conflict_target: :id
      )
    end)
  end

  defp publish(s) do
    :ets.insert(
      @table,
      {:status,
       %{
         phase: to_string(s.phase),
         ends_at: s.ends_at,
         next_at: next_start(),
         owner: s.owner,
         holder: s.holder,
         registered: s.registered,
         open_all: s.open_all,
         crown: s.crown != nil,
         # Vương Miện vừa bị hạ: lúc hiện lại (unix), trước đó được đồ sát
         crown_back: s[:crown_back],
         # bảng điểm (tối đa 5 bang, nhiều điểm trước), mốc chuyển sinh của Vương Miện, đang đánh thêm giờ
         points:
           s.points
           |> Enum.sort_by(fn {gid, v} -> {-v, gid} end)
           |> Enum.take(5)
           |> Enum.flat_map(fn {gid, v} ->
             case guild_of(s, gid) do
               nil -> []
               g -> [%{id: gid, tag: g.tag, name: g.name, pts: round(v)}]
             end
           end),
         top_k: s.top_k,
         overtime: s.over > 0
       }}
    )

    s
  end

  defp schedule(s) do
    if auto?(), do: arm(cancel(s), next_start(), :start), else: s
  end

  defp arm(s, at, msg) do
    s = cancel(s)
    %{s | timer: Process.send_after(self(), msg, max(0, at - System.os_time(:second)) * 1000)}
  end

  defp cancel(%{timer: nil} = s), do: s

  defp cancel(%{timer: t} = s) do
    Process.cancel_timer(t)
    %{s | timer: nil}
  end

  defp safe(f) do
    f.()
  rescue
    e ->
      Logger.error("Công Thành Chiến: " <> Exception.message(e))
      nil
  catch
    :exit, _ -> nil
  end
end
