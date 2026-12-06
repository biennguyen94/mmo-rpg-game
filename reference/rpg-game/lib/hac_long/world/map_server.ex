defmodule HacLong.World.MapServer do
  @moduledoc """
  Một tiến trình cho mỗi bản đồ dùng chung (Làng và các vùng quái).

  Giữ vị trí quái và người chơi đang có mặt. Mọi thay đổi trên bản đồ đi qua đây nên
  được xử lý lần lượt: hai người cùng lao vào một con quái thì chỉ người đến trước được đánh.

  - Quái sinh ra theo `spawns` của bản đồ, đi lang thang mỗi `:wander_ms` (cấu hình),
    bị hạ thì hồi lại sau `respawn` giây. Quái không bước vào ô có người, cổng hay quái khác.
  - Ban đêm (`HacLong.World.Clock`) quái thường mới sinh có `@rare_chance` là quái Bóng Đêm
    (`rare: true`): mạnh hơn, thưởng nhiều hơn, dễ rơi đồ hơn (xem `HacLong.World`).
  - Người chơi bước vào ô có quái thì con quái bị khóa cho người đó (`busy`) tới khi trận xong.
  - Điểm thu thập (thảo dược, quặng) mọc theo `gather`; ai bước vào trước thì hái được,
    điểm đó biến mất và mọc lại ở chỗ ngẫu nhiên sau `respawn` giây.
  - Người chơi được gắn với tiến trình `Session` của họ; Session tắt thì tự rời bản đồ và
    nhả quái đang khóa.
  - Có thay đổi thì gom lại và phát toàn bộ trạng thái bản đồ qua PubSub `"map:<id>"`
    (tối đa khoảng 20 lần mỗi giây).
  """
  use GenServer

  alias HacLong.Game.Data
  alias HacLong.World.{Clock, Maps}

  @flush_ms 50
  @dirs [{0, -1}, {0, 1}, {-1, 0}, {1, 0}]
  # quái không sinh ra quá gần cổng để người vừa vào không bị đánh ngay
  @safe_radius 3
  # `RULES.world.night_rare_chance` (`priv/game_data/rules.json`)
  @rare_chance Data.rules().world.night_rare_chance

  def topic(map_id), do: "map:#{map_id}"

  def child_spec(map_id),
    do: %{id: {__MODULE__, map_id}, start: {__MODULE__, :start_link, [map_id]}}

  def start_link(map_id),
    do: GenServer.start_link(__MODULE__, map_id, name: via(map_id))

  defp via(map_id), do: {:via, Registry, {HacLong.World.Registry, map_id}}

  # ---------- API ----------

  @doc "Người chơi vào bản đồ. `info`: tên, lớp, cấp để người khác nhìn thấy."
  def enter(map_id, uid, info, {x, y}),
    do: GenServer.call(via(map_id), {:enter, uid, info, {x, y}, self()})

  def leave(map_id, uid), do: tidy(map_id, {:leave, uid})

  @doc "Đổi thông tin người khác thấy (tên, cấp, ngoại hình...) của người đang ở bản đồ."
  def update(map_id, uid, info), do: GenServer.call(via(map_id), {:update, uid, info})

  @doc """
  Người chơi bước sang ô `{x, y}` (đã kiểm tra địa hình). Trả về:
  `:ok` (đã đi), `{:engage, quái}` (ô có quái, quái đã bị khóa cho người này, người
  đứng yên), `{:busy, quái}` (quái đang đánh với người khác) hoặc `{:confirm_boss, trùm}`
  (ô có trùm mà chưa xác nhận muốn đấu: chưa khóa gì), hoặc `{:gather, điểm}` (ô có
  điểm thu thập: đã hái, điểm biến mất; người đứng yên).
  """
  def step(map_id, uid, {x, y}, confirm_boss? \\ false),
    do: GenServer.call(via(map_id), {:step, uid, {x, y}, confirm_boss?})

  @doc """
  Đánh quái ở ô `{x, y}` từ xa (trong tầm cánh, World kiểm): như bước vào ô quái nhưng người không di chuyển;
  ô không có quái thì `:none`.
  """
  def engage(map_id, uid, {x, y}, confirm_boss? \\ false),
    do: GenServer.call(via(map_id), {:engage, uid, {x, y}, confirm_boss?})

  @doc "Trận thắng: quái biến mất và hẹn giờ hồi lại."
  def defeat(map_id, uid, mid), do: tidy(map_id, {:defeat, uid, mid})

  @doc "Người giữ quái rời trận chung nhưng đồng đội vẫn đánh: chuyển quái cho `to`."
  def reassign(map_id, from, mid, to), do: tidy(map_id, {:reassign, from, mid, to})

  @doc "Trận thua hoặc bỏ chạy: nhả quái ra."
  def release(map_id, uid, mid), do: tidy(map_id, {:release, uid, mid})

  # Dọn dẹp (rời / thắng / nhả quái) trên bản đồ không còn chạy (đã gộp / bỏ, vd `realm_02_4` → `realm_02`; trận lưu dở
  # từ trước): không có gì để dọn, bỏ qua thay vì làm sập phiên người chơi (sập rồi nạp lại trận dở → lặp mãi)
  defp tidy(map_id, msg) do
    if GenServer.whereis(via(map_id)) == nil,
      do: :ok,
      else: GenServer.call(via(map_id), msg)
  catch
    :exit, {:noproc, _} -> :ok
  end

  def snapshot(map_id), do: GenServer.call(via(map_id), :snapshot)

  @doc "Máu (phần trăm) của quái `mid` đang bị đánh, để mọi người cùng bản đồ thấy (Phase 13)."
  def hp(map_id, mid, pct), do: GenServer.cast(via(map_id), {:hp, mid, pct})

  @doc "Đặt một con quái vào ô cho trước (dùng trong test)."
  def put_monster(map_id, kind, {x, y}, boss? \\ false, rare? \\ false, extra \\ %{}),
    do: GenServer.call(via(map_id), {:put_monster, kind, {x, y}, boss?, rare?, extra})

  @doc "Đặt một điểm thu thập vào ô cho trước (dùng trong test)."
  def put_node(map_id, item, {x, y}), do: GenServer.call(via(map_id), {:put_node, item, {x, y}})

  @doc "Golden Invasion: thả `n` quái vàng (không hồi sinh) vào bản đồ."
  def invade(map_id, n), do: GenServer.call(via(map_id), {:invade, n})

  @doc "Golden Invasion: thả trùm vàng của vùng."
  def invade_boss(map_id), do: GenServer.call(via(map_id), :invade_boss)
  def end_tien(map_id), do: GenServer.call(via(map_id), :end_tien)

  @doc """
  Xâm lăng (B-20, `HacLong.Raids`): thả quái loại `key` vào bản đồ; `units`: `[{kind, số_con, đầu_đàn?}]`. Không hồi
  sinh, đầu đàn đứng yên. Trả số con có mặt.
  """
  def raid(map_id, key, units), do: GenServer.call(via(map_id), {:raid, key, units})

  @doc "Xâm lăng `key` kết thúc: con chưa ai đánh thì biến mất."
  def end_raid(map_id, key), do: GenServer.call(via(map_id), {:end_raid, key})

  @doc "Golden Invasion kết thúc: quái vàng chưa ai đánh thì biến mất."
  def end_invasion(map_id), do: GenServer.call(via(map_id), :end_invasion)

  @doc "Xóa hết quái, điểm thu thập và tắt hồi (dùng trong test)."
  def clear_monsters(map_id), do: GenServer.call(via(map_id), :clear_monsters)

  # ---------- Tiến trình ----------

  @impl true
  def init(map_id) do
    map = Maps.get(map_id)
    zone = map.zone && Data.zone(map.zone)

    s = %{
      map: map,
      zone: zone,
      monsters: %{},
      nodes: %{},
      players: %{},
      next_id: 1,
      flush_scheduled: false,
      respawn: true
    }

    s = Enum.reduce(Enum.with_index(map.spawns), s, fn {sp, i}, s -> fill_spawn(s, sp, i) end)
    s = Enum.reduce(Enum.with_index(map.gather), s, fn {g, i}, s -> fill_nodes(s, g, i) end)
    s = if map.boss && (zone || map.boss.monster), do: spawn_boss(s), else: s
    schedule_wander()
    {:ok, s}
  end

  @impl true
  def handle_call({:enter, uid, info, pos, pid}, _from, s) do
    # vào lại (vd. đổi tab) thì bỏ theo dõi tiến trình cũ
    with %{ref: ref} <- s.players[uid], do: Process.demonitor(ref, [:flush])

    ref = Process.monitor(pid)
    player = Map.merge(info, %{id: uid, pos: pos, ref: ref})
    {:reply, :ok, changed(put_in(s.players[uid], player))}
  end

  def handle_call({:leave, uid}, _from, s), do: {:reply, :ok, remove_player(s, uid)}

  def handle_call({:update, uid, info}, _from, s) do
    case s.players[uid] do
      nil -> {:reply, :ok, s}
      pl -> {:reply, :ok, changed(put_in(s.players[uid], Map.merge(pl, info)))}
    end
  end

  def handle_call({:engage, uid, pos, confirm?}, from, s) do
    if monster_at(s, pos),
      do: handle_call({:step, uid, pos, confirm?}, from, s),
      else: {:reply, :none, s}
  end

  def handle_call({:step, uid, pos, confirm?}, _from, s) do
    case node_at(s, pos) do
      nil -> step_monster(s, uid, pos, confirm?)
      node -> {:reply, {:gather, public_node(node)}, gathered(s, node)}
    end
  end

  def handle_call({:defeat, uid, mid}, _from, s) do
    case s.monsters[mid] do
      %{busy: ^uid} = m ->
        s = %{s | monsters: Map.delete(s.monsters, mid)}

        cond do
          # quái vàng (Golden Invasion) không hồi sinh; hạ hết thì báo để thả trùm / kết thúc
          m[:gold] ->
            if not Enum.any?(s.monsters, fn {_, x} -> x[:gold] end),
              do: HacLong.Invasion.cleared(s.map.id, m.boss)

          # Tiên nhân xâm chiếm Tứ Cực (DECISIONS "Tứ Cực: Tiên nhân") không hồi sinh; báo để ra đợt sau / xong
          m[:tien] ->
            left = Enum.count(s.monsters, fn {_, x} -> x[:tien] == m.tien end)
            who = (s.players[uid] || %{})[:name]
            HacLong.Poles.tien_killed(m.tien, uid, who, m.boss, left)

          # quái xâm lăng (B-20) không hồi sinh
          m[:raid] ->
            left = Enum.count(s.monsters, fn {_, x} -> x[:raid] == m.raid end)
            HacLong.Raids.killed(m.raid, s.map.id, m.boss, left)

          s.respawn ->
            Process.send_after(self(), {:respawn, m.origin}, respawn_ms(s, m.origin))

          true ->
            :ok
        end

        {:reply, :ok, changed(s)}

      _ ->
        {:reply, :ok, s}
    end
  end

  def handle_call({:reassign, from, mid, to}, _from, s) do
    case s.monsters[mid] do
      %{busy: ^from} -> {:reply, :ok, changed(put_in(s.monsters[mid].busy, to))}
      _ -> {:reply, :ok, s}
    end
  end

  def handle_call({:release, uid, mid}, _from, s) do
    case s.monsters[mid] do
      %{busy: ^uid} = m ->
        # bỏ chạy / thua: quái giữ máu, hồi dần (không đầy lại ngay)
        {:reply, :ok,
         changed(put_in(s.monsters[mid], Map.merge(m, %{busy: nil, hp_at: now_s()})))}

      _ ->
        {:reply, :ok, s}
    end
  end

  def handle_call(:snapshot, _from, s), do: {:reply, snapshot_of(s), s}

  def handle_call({:put_monster, kind, pos, boss?, rare?, extra}, _from, s) do
    origin = if boss?, do: :boss, else: {:manual, kind}
    {m, s} = new_monster(s, kind, pos, boss?, origin)

    # `extra`: tên / cấp riêng hiện trên bản đồ (vd Vương Miện, B-22); `elite`: quái Tinh Anh (test); `night_boss`: trùm
    # đêm Động Bí Ẩn (hiện như trùm, không hồi sinh)
    m =
      Map.merge(
        %{m | rare: rare?},
        Map.take(extra, [:name, :level, :night_boss, :elite, :tien, :crown])
      )

    m = if extra[:night_boss], do: %{m | boss: true}, else: m
    s = put_in(s.monsters[m.id], m)
    {:reply, public(m), changed(s)}
  end

  def handle_call({:put_node, item, pos}, _from, s) do
    s = new_node(s, item, pos, :manual)
    {:reply, public_node(s.nodes[s.next_id - 1]), changed(s)}
  end

  def handle_call({:invade, n}, _from, s) do
    s =
      Enum.reduce(1..n//1, s, fn _, s ->
        # vùng chuyển sinh (không có vùng): quái vàng là quái của bản đồ (DECISIONS "Review sự kiện theo chuyển sinh")
        case (s.zone || s.map.realm || s.map[:endgame]) && free_tile(s) do
          x when x in [nil, false] ->
            s

          pos ->
            kind =
              if s.zone,
                do: Enum.random(s.zone.monsters).id,
                else: Enum.random(s.map.spawns).monster

            {m, s} = new_monster(s, kind, pos, false, :gold)
            put_in(s.monsters[m.id], Map.put(%{m | rare: false}, :gold, true))
        end
      end)

    {:reply, Enum.count(s.monsters, fn {_, m} -> m[:gold] end), changed(s)}
  end

  def handle_call(:invade_boss, _from, s) do
    case s.zone && free_tile(s) do
      nil ->
        {:reply, :error, s}

      pos ->
        {m, s} = new_monster(s, s.zone.boss.id, pos, true, :gold)
        s = put_in(s.monsters[m.id], Map.put(m, :gold, true))
        {:reply, :ok, changed(s)}
    end
  end

  def handle_call({:raid, key, units}, _from, s) do
    s =
      for {kind, n, leader?} <- units, _ <- 1..n//1, reduce: s do
        s ->
          case (s.zone || s.map.realm || s.map[:endgame]) && free_tile(s) do
            x when x in [nil, false] ->
              s

            pos ->
              {m, s} = new_monster(s, kind, pos, leader?, {:raid, key})
              spec = HacLong.Raids.spec(key, kind, s.map)

              put_in(
                s.monsters[m.id],
                Map.merge(%{m | rare: false}, %{raid: key, name: spec.name, level: spec.level})
              )
          end
      end

    {:reply, Enum.count(s.monsters, fn {_, m} -> m[:raid] == key end), changed(s)}
  end

  def handle_call({:end_raid, key}, _from, s) do
    gone = for {id, m} <- s.monsters, m[:raid] == key && m.busy == nil, do: id
    {:reply, :ok, changed(%{s | monsters: Map.drop(s.monsters, gone)})}
  end

  # Tiên nhân (Tứ Cực) hết giờ: con chưa ai đánh biến mất
  def handle_call(:end_tien, _from, s) do
    gone = for {id, m} <- s.monsters, m[:tien] && m.busy == nil, do: id
    {:reply, :ok, changed(%{s | monsters: Map.drop(s.monsters, gone)})}
  end

  def handle_call(:end_invasion, _from, s) do
    gone = for {id, m} <- s.monsters, m[:gold] && m.busy == nil, do: id
    {:reply, :ok, changed(%{s | monsters: Map.drop(s.monsters, gone)})}
  end

  def handle_call(:clear_monsters, _from, s),
    do: {:reply, :ok, changed(%{s | monsters: %{}, nodes: %{}, respawn: false})}

  @impl true
  def handle_cast({:hp, mid, pct}, s) do
    case s.monsters[mid] do
      %{busy: b} when b != nil -> {:noreply, changed(put_in(s.monsters[mid][:hp], pct))}
      _ -> {:noreply, s}
    end
  end

  @impl true
  def handle_info(:wander, s) do
    schedule_wander()
    {:noreply, if(HacLong.World.MobMove.on?(), do: wander(s), else: s)}
  end

  def handle_info({:respawn, :boss}, s), do: {:noreply, if(s.respawn, do: spawn_boss(s), else: s)}

  def handle_info({:respawn, {:spawn, i}}, s) do
    if s.respawn, do: {:noreply, fill_spawn(s, Enum.at(s.map.spawns, i), i)}, else: {:noreply, s}
  end

  def handle_info({:respawn, {:gather, i}}, s) do
    if s.respawn,
      do: {:noreply, fill_nodes(s, Enum.at(s.map.gather, i), i)},
      else: {:noreply, s}
  end

  def handle_info({:respawn, _}, s), do: {:noreply, s}

  def handle_info(:flush, s) do
    Phoenix.PubSub.broadcast(
      HacLong.PubSub,
      topic(s.map.id),
      {:map_state, s.map.id, snapshot_of(s)}
    )

    {:noreply, %{s | flush_scheduled: false}}
  end

  def handle_info({:DOWN, ref, :process, _pid, _}, s) do
    case Enum.find(s.players, fn {_, p} -> p.ref == ref end) do
      {uid, _} -> {:noreply, remove_player(s, uid)}
      nil -> {:noreply, s}
    end
  end

  # ---------- Nội bộ ----------

  defp step_monster(s, uid, pos, confirm?) do
    case monster_at(s, pos) do
      %{boss: true, busy: nil} = m when not confirm? ->
        {:reply, {:confirm_boss, public(m)}, s}

      %{busy: nil} = m ->
        # máu còn lại sau khi người trước bỏ chạy (hồi dần theo thời gian, `cur_hp/1`)
        m = Map.merge(m, %{busy: uid, hp: cur_hp(m), hp_at: nil})
        {:reply, {:engage, public(m)}, changed(put_in(s.monsters[m.id], m))}

      %{busy: ^uid} = m ->
        {:reply, {:engage, public(m)}, s}

      %{} = m ->
        {:reply, {:busy, Map.put(public(m), :owner, m.busy)}, s}

      nil ->
        s = if s.players[uid], do: put_in(s.players[uid].pos, pos), else: s
        {:reply, :ok, changed(s)}
    end
  end

  defp node_at(s, pos), do: Enum.find_value(s.nodes, fn {_, n} -> n.pos == pos && n end)

  defp gathered(s, node) do
    s = %{s | nodes: Map.delete(s.nodes, node.id)}

    case node.origin do
      {:gather, i} when s.respawn ->
        Process.send_after(
          self(),
          {:respawn, node.origin},
          Enum.at(s.map.gather, i).respawn * 1000
        )

      _ ->
        :ok
    end

    changed(s)
  end

  defp fill_nodes(s, g, i) do
    have = Enum.count(s.nodes, fn {_, n} -> n.origin == {:gather, i} end)

    Enum.reduce(1..(g.max - have)//1, s, fn _, s ->
      case free_tile(s) do
        nil -> s
        pos -> s |> new_node(g.item, pos, {:gather, i}) |> changed()
      end
    end)
  end

  defp new_node(s, item, pos, origin) do
    n = %{id: s.next_id, item: item, pos: pos, origin: origin}
    %{s | nodes: Map.put(s.nodes, n.id, n), next_id: s.next_id + 1}
  end

  defp public_node(n) do
    {x, y} = n.pos
    %{id: n.id, item: n.item, x: x, y: y}
  end

  defp remove_player(s, uid) do
    case Map.pop(s.players, uid) do
      {nil, _} ->
        s

      {p, players} ->
        Process.demonitor(p.ref, [:flush])

        monsters =
          Map.new(s.monsters, fn
            {id, %{busy: ^uid} = m} -> {id, Map.merge(m, %{busy: nil, hp_at: now_s()})}
            other -> other
          end)

        changed(%{s | players: players, monsters: monsters})
    end
  end

  defp changed(%{flush_scheduled: true} = s), do: s

  defp changed(s) do
    Process.send_after(self(), :flush, @flush_ms)
    %{s | flush_scheduled: true}
  end

  defp schedule_wander do
    case Application.get_env(:hac_long, :wander_ms) do
      ms when is_integer(ms) -> Process.send_after(self(), :wander, ms)
      _ -> :ok
    end
  end

  defp respawn_ms(s, :boss), do: s.map.boss.respawn * 1000
  defp respawn_ms(s, {:spawn, i}), do: Enum.at(s.map.spawns, i).respawn * 1000
  defp respawn_ms(_s, _), do: 30_000

  # bản đồ thường đông quái hơn số trong dữ liệu bản đồ (DECISIONS "Tăng số quái bản đồ thường", `RULES.world.spawn_mult`);
  # sự kiện, Động Bí Ẩn, bản đồ riêng giữ đúng số
  @spawn_mult Data.rules().world.spawn_mult
  defp spawn_max(s, sp) do
    if s.map.event == nil and s.map.secret == nil and not s.map.private,
      do: round(sp.max * @spawn_mult),
      else: sp.max
  end

  defp fill_spawn(s, sp, i) do
    have = Enum.count(s.monsters, fn {_, m} -> m.origin == {:spawn, i} end)

    Enum.reduce(1..(spawn_max(s, sp) - have)//1, s, fn _, s ->
      case free_tile(s) do
        nil -> s
        pos -> s |> new_monster(sp.monster, pos, false, {:spawn, i}) |> elem(1) |> changed()
      end
    end)
  end

  defp spawn_boss(s) do
    if Enum.any?(s.monsters, fn {_, m} -> m.boss end) do
      s
    else
      {_, s} = new_monster(s, s.map.boss.monster || s.zone.boss.id, s.map.boss.at, true, :boss)
      changed(s)
    end
  end

  defp new_monster(s, kind, pos, boss?, origin) do
    rare = match?({:spawn, _}, origin) and Clock.night?() and :rand.uniform() < @rare_chance

    # Động Bí Ẩn (DECISIONS "Động Bí Ẩn"): quái sinh ra có `RULES.secret.elite_chance` là quái Tinh Anh; bản đồ thường
    # (DECISIONS "Quái tinh anh trên bản đồ thường") theo `RULES.elite.chance`
    elite_chance =
      cond do
        s.map.secret != nil ->
          HacLong.World.Secret.rules().elite_chance

        s.map.event == nil and not s.map.private and s.map[:realm] == nil ->
          Data.rules().elite.chance

        true ->
          0
      end

    elite = match?({:spawn, _}, origin) and not boss? and :rand.uniform() < elite_chance

    m = %{
      id: s.next_id,
      kind: kind,
      pos: pos,
      boss: boss?,
      busy: nil,
      origin: origin,
      rare: rare and not elite
    }

    m = if elite, do: Map.put(m, :elite, true), else: m

    # quái Động Bí Ẩn bị ẩn khỏi Thư viện (client không tra được): gửi kèm tên, cấp
    m =
      case s.map.secret && Data.side_monster(kind) do
        %{name: name, level: level} -> Map.merge(m, %{name: name, level: level})
        _ -> m
      end

    {m, %{s | monsters: Map.put(s.monsters, m.id, m), next_id: s.next_id + 1}}
  end

  # Máu quái (phần trăm) bị bỏ dở hồi `RULES.monster.flee_regen_pct_s` % mỗi giây kể từ lúc được nhả; đầy thì nil.
  @hp_regen HacLong.Game.Data.rules().monster.flee_regen_pct_s
  # Vương Miện Công Thành Chiến: máu chung giữ nguyên, không hồi (DECISIONS "Công Thành Chiến tính điểm")
  defp cur_hp(%{crown: true} = m), do: m[:hp]

  defp cur_hp(%{hp: hp, hp_at: at}) when is_number(hp) and is_integer(at) do
    v = hp + @hp_regen * (now_s() - at)
    if v >= 100, do: nil, else: round(v)
  end

  defp cur_hp(m), do: m[:hp]

  defp now_s, do: System.monotonic_time(:second)

  defp monster_at(s, pos), do: Enum.find_value(s.monsters, fn {_, m} -> m.pos == pos && m end)

  defp occupied?(s, pos) do
    Enum.any?(s.monsters, fn {_, m} -> m.pos == pos end) or
      Enum.any?(s.nodes, fn {_, n} -> n.pos == pos end) or
      Enum.any?(s.players, fn {_, p} -> p.pos == pos end)
  end

  defp open_tile?(s, {x, y} = pos) do
    Maps.walkable?(s.map, x, y) and Maps.portal_at(s.map, x, y) == nil and not occupied?(s, pos)
  end

  # Ô trống ngẫu nhiên, cách xa các cổng và người chơi.
  defp free_tile(s) do
    far? = fn {x, y}, {px, py} -> abs(x - px) + abs(y - py) > @safe_radius end

    candidates =
      for y <- 0..(s.map.height - 1),
          x <- 0..(s.map.width - 1),
          open_tile?(s, {x, y}),
          Enum.all?(s.map.portals, &far?.({x, y}, &1.at)),
          Enum.all?(s.players, fn {_, p} -> far?.({x, y}, p.pos) end),
          s.map.boss == nil or far?.({x, y}, s.map.boss.at),
          do: {x, y}

    if candidates == [], do: nil, else: Enum.random(candidates)
  end

  defp wander(s) do
    Enum.reduce(Map.keys(s.monsters), s, fn id, s ->
      m = s.monsters[id]

      if m.boss or m.busy != nil or :rand.uniform() > 0.35 do
        s
      else
        {x, y} = m.pos
        {dx, dy} = Enum.random(@dirs)
        to = {x + dx, y + dy}
        if open_tile?(s, to), do: changed(put_in(s.monsters[id].pos, to)), else: s
      end
    end)
  end

  defp public(m) do
    {x, y} = m.pos

    %{
      id: m.id,
      kind: m.kind,
      x: x,
      y: y,
      boss: m.boss,
      busy: m.busy != nil,
      # ai đang đánh (client: con mình đang đánh thì không vẽ tia chém giả, chỉ hiệu ứng đòn thật)
      by: if(is_integer(m.busy), do: m.busy),
      rare: m.rare,
      gold: m[:gold] == true,
      elite: m[:elite] == true,
      # trùm đêm Động Bí Ẩn: trận dựng như trùm (trước đây mất cờ này, Thạch Long Ẩn đánh như quái thường)
      night_boss: m[:night_boss] == true,
      # quái xâm lăng (B-20): tên, cấp riêng (không có trong bảng quái của client)
      raid: m[:raid],
      # Tiên nhân xâm chiếm Tứ Cực: cực bị đánh
      tien: m[:tien],
      crown: m[:crown] == true,
      name: m[:name],
      level: m[:level],
      # phần trăm máu (100 khi chưa ai đánh; bị bỏ dở thì hồi dần)
      hp: cur_hp(m) || 100
    }
  end

  defp snapshot_of(s) do
    %{
      map: s.map.id,
      phase: Clock.phase(),
      # B5: thời tiết chung cả server theo giờ (HacLong.World.Weather), nil ở bản đồ không có thời tiết
      weather: HacLong.World.Weather.kind(s.map),
      monsters: s.monsters |> Map.values() |> Enum.map(&public/1),
      nodes: s.nodes |> Map.values() |> Enum.map(&public_node/1),
      players:
        Enum.map(s.players, fn {uid, p} ->
          {x, y} = p.pos

          %{
            id: uid,
            name: p.name,
            cls: p.cls,
            level: p.level,
            rebirths: p[:rebirths] || 0,
            look: p[:look],
            tag: p[:tag],
            # đồ sát: tên đỏ, đang được bảo vệ (vừa gục), đang đồ sát (đối thủ, % máu)
            red: HacLong.Slay.red?(uid),
            safe: HacLong.Slay.protected_s(uid) > 0,
            # số giây còn lại: client tự đếm ngược, hết giờ thì tự bỏ 🛡 / tên đỏ (bản đồ không gửi lại khi chỉ hết giờ)
            safe_s: HacLong.Slay.protected_s(uid),
            red_s: HacLong.Slay.red_s(uid),
            duel: p[:duel],
            # Tứ Cực: đang giữ cực nào (client ghi "✦ Đông Cực Chủ" trên tên)
            pole: HacLong.Poles.held_by(uid),
            # vô địch Tứ Cực Tranh Bá tuần này: "👑 Thiên Hạ Đệ Nhất" trên tên
            champ: HacLong.Poles.champion?(uid),
            x: x,
            y: y
          }
        end)
    }
  end
end
