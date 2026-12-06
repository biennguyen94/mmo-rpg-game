defmodule HacLong.WorldBoss do
  @moduledoc """
  Trùm thế giới: Cổ Long Ba Đầu xuất hiện định kỳ ở Tế Đàn, cả server đánh chung một
  thanh máu.

  - Mỗi người vẫn đánh theo lượt như trận thường (trùm đánh trả từng người), nhưng sát
    thương gây ra được trừ vào thanh máu chung ở tiến trình này (`hit/3`).
  - Trùm gục: ai có gây sát thương đều được thưởng theo phần sát thương của mình (so với
    tổng máu trùm), 3 người gây nhiều nhất được thêm Vảy Cổ Long, người ra đòn cuối thêm
    vàng. Hết `duration_minutes` mà chưa hạ được thì trùm bay đi, không ai được thưởng.
  - Thưởng được gửi tới `HacLong.Game.Session` của từng người (tự khởi động nếu người đó
    đã rời game), nên không mất phần của ai.
  - Trạng thái (còn sống, máu, top sát thương) phát qua PubSub `"world_boss"`.

  Cấu hình `config :hac_long, :world_boss, every_minutes:, duration_minutes:, hp:,
  first_after_minutes:`; `every_minutes: nil` thì không tự xuất hiện (dùng `spawn_now/1`).
  """
  use GenServer

  alias HacLong.Chat
  alias HacLong.Game.{Engine, Session}

  @topic "world_boss"
  # giới hạn bot ở Cổ Long (DECISIONS "Sự kiện khó theo CS thật" E)
  @bot_ev HacLong.Game.Data.rules().bots.events
  @flush_ms 300
  @spec_ %{
    id: "ancient_dragon",
    name: "Cổ Long Ba Đầu",
    level: 34,
    special: %{name: "Hơi Thở Ba Đầu", every: 4, mult: 2.2}
  }

  # thưởng khi trùm gục: vàng / kinh nghiệm = gốc + phần × tỉ lệ sát thương; người ra đòn cuối thêm vàng
  @reward %{gold: 300, gold_share: 5000, xp: 1000, xp_share: 30_000, killer_gold: 500}

  @doc "Số thưởng, lịch, phần tham gia (cho hướng dẫn Menu → Sự kiện, `HacLong.EventGuide`)."
  def guide_info do
    %{
      reward: @reward,
      every_minutes: conf(:every_minutes),
      grow_minutes: HacLong.FightStyles.world().grow_minutes,
      min_minutes: HacLong.FightStyles.world().min_minutes,
      duration_minutes: conf(:duration_minutes),
      join_min_share: HacLong.FightStyles.world().join_min_share,
      join_items: HacLong.Game.Data.rules().world_boss.join_items
    }
  end

  def topic, do: @topic
  def name, do: @spec_.name

  def start_link(_), do: GenServer.start_link(__MODULE__, nil, name: __MODULE__)

  @doc "Trạng thái công khai: `%{alive, hp, maxHp, endsAt, nextAt, top}` (thời gian: ms)."
  def status, do: GenServer.call(__MODULE__, :status)

  @doc "Cho trùm xuất hiện ngay (thử nghiệm, quản trị). `hp:` để đổi lượng máu; `grow: false`: không tăng máu theo người vào đánh; `armor: false`: không giáp (sống tối thiểu `min_minutes`)."
  def spawn_now(opts \\ []), do: GenServer.call(__MODULE__, {:spawn, opts})

  @doc "Cho trùm bay đi ngay (thử nghiệm, quản trị)."
  def despawn, do: GenServer.call(__MODULE__, :despawn)

  @doc "Bắt đầu đánh: `{:ok, quái}` (quái dùng cho trận của người này) hoặc `{:error, lý_do}`."
  def engage(uid, rebirths \\ 0), do: GenServer.call(__MODULE__, {:engage, uid, rebirths || 0})

  @doc "Máu hiện tại, hoặc nil nếu trùm không còn."
  def hp, do: GenServer.call(__MODULE__, :hp)

  @doc """
  Người `uid` gây `dmg` sát thương. Trả về `{:alive, máu_còn}`, `:killed` (đòn này hạ trùm)
  hoặc `:gone` (trùm đã gục hoặc bay đi trước đó).
  """
  def hit(uid, name, dmg), do: GenServer.call(__MODULE__, {:hit, uid, name, dmg})

  # ---------- Tiến trình ----------

  defp conf(key), do: Keyword.get(Application.get_env(:hac_long, :world_boss, []), key)

  @impl true
  def init(_) do
    s = %{boss: nil, next_at: nil, timer: nil, flush: false}
    {:ok, schedule(s, conf(:first_after_minutes))}
  end

  defp schedule(s, nil), do: %{s | next_at: nil}

  defp schedule(s, minutes) do
    ms = round(minutes * 60_000)
    ref = Process.send_after(self(), :spawn, ms)
    %{s | next_at: now() + ms, timer: ref}
  end

  defp now, do: System.system_time(:millisecond)

  @impl true
  def handle_call(:status, _from, s), do: {:reply, public(s), s}
  def handle_call(:hp, _from, s), do: {:reply, s.boss && s.boss.hp, s}

  def handle_call({:spawn, opts}, _from, s) do
    s = if s.boss, do: s, else: spawn_boss(s, opts)
    {:reply, public(s), s}
  end

  def handle_call(:despawn, _from, %{boss: nil} = s), do: {:reply, :ok, s}
  def handle_call(:despawn, _from, s), do: {:reply, :ok, finish(s, :escaped)}

  def handle_call({:engage, _uid, _rb}, _from, %{boss: nil} = s),
    do: {:reply, {:error, "#{@spec_.name} chưa xuất hiện."}, s}

  def handle_call({:engage, uid, rb}, _from, s) do
    {bot?, s} = bot_check(s, uid)

    # tối đa `world_boss_max` bot đánh Cổ Long (DECISIONS "Sự kiện khó theo CS thật" E)
    if bot? and not MapSet.member?(s.boss.fighters, uid) and
         MapSet.size(MapSet.intersection(s.boss.bots, s.boss.fighters)) >= @bot_ev.world_boss_max do
      {:reply, {:error, "Đủ người đánh rồi."}, s}
    else
      engage_ok(s, uid, rb)
    end
  end

  def handle_call({:hit, _uid, _name, _dmg}, _from, %{boss: nil} = s), do: {:reply, :gone, s}

  def handle_call({:hit, uid, name, dmg}, _from, s) when is_integer(dmg) and dmg > 0 do
    b = s.boss
    # bot gây ít sát thương hơn (DECISIONS "Sự kiện khó theo CS thật" E)
    dmg =
      if MapSet.member?(b.bots, uid),
        do: max(1, round(dmg * @bot_ev.world_boss_dmg)),
        else: dmg

    # giáp (DECISIONS "Sự kiện khó theo CS thật"): không xuống dưới mức sàn theo thời gian; phần vượt không tính
    floor =
      if b[:armor] == false,
        do: 0,
        else: floor_hp(b.max_hp, now() - b.born, HacLong.FightStyles.world())

    dmg = min(dmg, b.hp - floor)

    if dmg <= 0 do
      {:reply, {:alive, b.hp, :armor}, s}
    else
      hit_apply(s, b, uid, name, dmg)
    end
  end

  def handle_call({:hit, _uid, _name, _dmg}, _from, s), do: {:reply, {:alive, s.boss.hp}, s}

  # bot hay người thật: hỏi database một lần mỗi người mỗi lần trùm xuất hiện
  defp bot_check(s, uid) do
    cond do
      MapSet.member?(s.boss.bots, uid) -> {true, s}
      MapSet.member?(s.boss.humans, uid) -> {false, s}
      HacLong.Bots.bot?(uid) -> {true, update_in(s.boss.bots, &MapSet.put(&1, uid))}
      true -> {false, update_in(s.boss.humans, &MapSet.put(&1, uid))}
    end
  end

  defp engage_ok(s, uid, rb) do
    s = grow(s, uid, rb)
    b = s.boss
    m = Engine.make_monster(@spec_, false)

    monster =
      Map.merge(m, %{maxHp: b.max_hp, hp: b.hp, xp: 0, gold: 0, world: true})

    s = put_in(s.boss.fighters, MapSet.put(b.fighters, uid))
    {:reply, {:ok, monster}, s}
  end

  defp hit_apply(s, b, uid, name, dmg) do
    damage =
      Map.update(b.damage, uid, %{name: name, dmg: dmg}, &%{&1 | dmg: &1.dmg + dmg, name: name})

    b = %{b | hp: b.hp - dmg, damage: damage, fighters: MapSet.put(b.fighters, uid)}

    if b.hp <= 0 do
      {:reply, :killed, finish(%{s | boss: b}, {:killed, uid})}
    else
      {:reply, {:alive, b.hp}, changed(%{s | boss: b})}
    end
  end

  @impl true
  def handle_info(:spawn, s) do
    cond do
      s.boss -> {:noreply, s}
      # D3: quản trị tắt sự kiện: không gọi trùm theo lịch, hẹn lần sau
      HacLong.EventSwitch.off?("world_boss") -> {:noreply, schedule(s, conf(:every_minutes))}
      true -> {:noreply, spawn_boss(s, [])}
    end
  end

  def handle_info({:escape, id}, %{boss: %{id: id}} = s), do: {:noreply, finish(s, :escaped)}
  def handle_info({:escape, _}, s), do: {:noreply, s}

  def handle_info(:flush, s) do
    Phoenix.PubSub.broadcast(HacLong.PubSub, @topic, {:world_boss, public(s)})
    {:noreply, %{s | flush: false}}
  end

  # ---------- Nội bộ ----------

  @r HacLong.Game.Data.rules().world_boss

  @doc """
  Máu thêm khi người mới vào đánh (hàm thuần, DECISIONS "Review sự kiện theo chuyển sinh"): trong `grow_minutes` phút
  đầu, người chưa đánh lần nào thì máu và máu tối đa + `hp_per_fighter` × (1 + `hp_per_cs` × chuyển sinh người đó), máu
  tối đa không quá `hp_cap`. Trả `{máu, máu tối đa}`.
  """
  def grown(hp, max_hp, new?, since_ms, r \\ @r, rebirths \\ 0) do
    if new? and since_ms < r.grow_minutes * 60_000 and max_hp < r.hp_cap do
      per = round(r.hp_per_fighter * (1 + Map.get(r, :hp_per_cs, 0) * (rebirths || 0)))
      add = min(per, r.hp_cap - max_hp)
      {hp + add, max_hp + add}
    else
      {hp, max_hp}
    end
  end

  @doc """
  Máu sàn của trùm sau `since_ms` (hàm thuần, DECISIONS "Sự kiện khó theo CS thật"): mất không nhanh hơn máu tối đa /
  `min_minutes` mỗi phút, nên sống ít nhất `min_minutes` phút. `min_minutes` 0: không có sàn (0).
  """
  def floor_hp(max_hp, since_ms, r \\ @r) do
    m = Map.get(r, :min_minutes, 0) || 0

    if m > 0,
      do: max(0, ceil(max_hp * (1 - since_ms / (m * 60_000)))),
      else: 0
  end

  defp grow(%{boss: %{grow: false}} = s, _uid, _rb), do: s

  defp grow(%{boss: b} = s, uid, rb) do
    # thông số kiểu Cổ Long quản trị chỉnh được (DECISIONS "Kiểu đánh chung")
    {hp, max_hp} =
      grown(
        b.hp,
        b.max_hp,
        not MapSet.member?(b.fighters, uid),
        now() - b.born,
        HacLong.FightStyles.world(),
        rb
      )

    if max_hp != b.max_hp, do: changed(%{s | boss: %{b | hp: hp, max_hp: max_hp}}), else: s
  end

  defp spawn_boss(s, opts) do
    if s.timer, do: Process.cancel_timer(s.timer)

    # máu × hệ số quản trị (DECISIONS "Quản trị chỉnh sức quái sự kiện"); `opts[:hp]` (quản trị gọi kèm máu) giữ nguyên
    hp = opts[:hp] || round((conf(:hp) || 20_000) * HacLong.FightStyles.tune("world_boss").hp)
    minutes = conf(:duration_minutes) || 30
    id = System.unique_integer([:positive])
    Process.send_after(self(), {:escape, id}, minutes * 60_000)

    boss = %{
      id: id,
      hp: hp,
      max_hp: hp,
      ends_at: now() + minutes * 60_000,
      born: now(),
      grow: opts[:grow] != false,
      # `armor: false` (thử nghiệm): không có giáp sống tối thiểu
      armor: opts[:armor] != false,
      damage: %{},
      fighters: MapSet.new(),
      bots: MapSet.new(),
      humans: MapSet.new()
    }

    Chat.system(
      "⚔️ #{@spec_.name} đã xuất hiện ở Tế Đàn (cổng phía dưới bên trái Làng)! Cả server cùng đánh, #{minutes} phút."
    )

    changed(%{s | boss: boss, next_at: nil, timer: nil})
  end

  defp finish(s, outcome) do
    b = s.boss

    # bot không vào top 3, không nhận thưởng đòn cuối (DECISIONS "Sự kiện khó theo CS thật" E)
    top =
      b.damage
      |> Enum.reject(fn {uid, _} -> MapSet.member?(b.bots, uid) end)
      |> Enum.sort_by(fn {_, d} -> -d.dmg end)
      |> Enum.take(3)
      |> Enum.map(&elem(&1, 0))

    for uid <- MapSet.to_list(b.fighters) do
      info =
        case outcome do
          {:killed, killer} ->
            case b.damage[uid] do
              nil ->
                %{result: "win", reward: nil}

              d ->
                rw = reward(d.dmg, b.max_hp, uid in top, uid == killer and uid not in b.bots)
                rank = Enum.find_index(top, &(&1 == uid))

                # C6: lịch sử thưởng sự kiện (hạng theo sát thương, chỉ ghi top 3)
                Task.start(fn ->
                  HacLong.EventRewards.record(uid, "world_boss", %{
                    rank: rank && rank + 1,
                    gold: rw.gold,
                    note: "Hạ Trùm thế giới"
                  })
                end)

                %{result: "win", reward: rw}
            end

          :escaped ->
            %{result: "fled", reward: nil}
        end

      # không chờ: Session của người này có thể đang gọi sang đây
      Task.start(fn -> Session.world_boss_end(uid, info) end)
    end

    # sát thương cộng vào bang (bảng xếp hạng bang), kể cả khi trùm bay đi
    dmg = Map.new(b.damage, fn {uid, d} -> {uid, d.dmg} end)
    Task.start(fn -> HacLong.GuildQuests.add_boss_damage(dmg) end)

    case outcome do
      {:killed, killer} ->
        who = b.damage[killer].name
        best = top |> Enum.map(&b.damage[&1].name) |> Enum.join(", ")

        Chat.system(
          "🏆 #{@spec_.name} đã gục ngã! Đòn cuối: #{who}. Gây nhiều sát thương nhất: #{best}."
        )

      :escaped ->
        Chat.system("#{@spec_.name} đã bay đi. Hẹn lần sau!")
    end

    s = %{s | boss: nil} |> schedule(conf(:every_minutes))
    changed(s)
  end

  # Phần thưởng theo tỷ lệ sát thương trên tổng máu trùm.
  defp reward(dmg, max_hp, top?, killer?) do
    share = dmg / max_hp
    # thưởng tham gia: gây đủ `join_min_share` máu tối đa
    join =
      if share >= HacLong.FightStyles.world().join_min_share,
        do: Map.new(@r.join_items, fn {k, v} -> {to_string(k), v} end),
        else: %{}

    %{
      gold:
        round(@reward.gold + @reward.gold_share * share) +
          if(killer?, do: @reward.killer_gold, else: 0),
      xp: round(@reward.xp + @reward.xp_share * share),
      # top 3 sát thương: Vảy Cổ Long + một viên ngọc ép đồ
      items:
        Map.merge(
          join,
          if(top?, do: %{"dragon_scale" => 1, HacLong.Game.Engine.pick_jewel() => 1}, else: %{}),
          fn _, a, b -> a + b end
        ),
      share: Float.round(share * 100, 1),
      top: top?
    }
  end

  defp changed(%{flush: true} = s), do: s

  defp changed(s) do
    Process.send_after(self(), :flush, @flush_ms)
    %{s | flush: true}
  end

  defp public(%{boss: nil} = s),
    do: %{alive: false, name: @spec_.name, nextAt: s.next_at, now: now()}

  defp public(%{boss: b}) do
    top =
      b.damage
      |> Enum.sort_by(fn {_, d} -> -d.dmg end)
      |> Enum.take(5)
      |> Enum.map(fn {uid, d} -> %{id: uid, name: d.name, dmg: d.dmg} end)

    %{
      alive: true,
      name: @spec_.name,
      hp: b.hp,
      maxHp: b.max_hp,
      endsAt: b.ends_at,
      bornAt: b.born,
      now: now(),
      fighters: MapSet.size(b.fighters),
      top: top
    }
  end
end
