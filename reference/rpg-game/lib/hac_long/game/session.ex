defmodule HacLong.Game.Session do
  @moduledoc """
  Tiến trình giữ nhân vật của một tài khoản khi người chơi đang online.

  Mọi lệnh của cùng một tài khoản đi qua đúng một tiến trình này nên được xử lý
  lần lượt, kể cả khi mở nhiều tab: không có chuyện hai thao tác cùng đọc một
  trạng thái cũ rồi ghi đè nhau. Sau mỗi thay đổi, trạng thái được ghi vào
  PostgreSQL và phát cho các tab khác qua PubSub.

  - Các tab đang mở (`GameChannel`) gắn vào Session bằng `attach/2`. Còn ít nhất một tab thì
    nhân vật có mặt trên bản đồ; tab cuối đóng thì rời bản đồ. Không còn tab nào và
    không ai dùng trong `@idle_timeout` thì tiến trình tự tắt.
  - Bước đi (`"move"`) rất nhiều nên không ghi database mỗi bước: vị trí được ghi dồn sau
    `@flush_ms`, khi đổi bản đồ, khi vào trận, khi đóng game và khi tiến trình tắt.
  - Bước đi bị giới hạn tốc độ (`@step_ms`) để không chạy nhanh bằng script; các lệnh khác
    (đánh, mua bán...) cũng vậy (`@act_ms`), nhanh hơn tay người bấm nhiều.
  """
  use GenServer, restart: :transient
  require Logger

  alias HacLong.AccountStorage

  alias HacLong.Game.{
    Achievements,
    AutoHunt,
    BattleText,
    Characters,
    Commands,
    Daily,
    Engine,
    Names,
    QuickFight,
    Quests,
    Tower,
    Tutorial
  }

  alias HacLong.{Arena, GuildQuests, Guilds, Mailbox, Market, Party, World, WorldBoss}
  alias HacLong.World.{MapServer, Maps}
  alias HacLong.Slay

  @idle_timeout :timer.minutes(10)
  @flush_ms 5_000
  @rid_memory 64
  # giao dịch giữ Session tối đa chừng này (rồi tự nhả, coi như giao dịch không thành)
  @hold_ms 3_000
  # khoảng cách tối thiểu giữa hai bước, cho phép dồn vài bước khi mạng giật
  @step_ms 90
  @step_burst 4
  @act_ms 80
  @act_burst 10

  def topic(user_id), do: "player:#{user_id}"

  @doc "Trạng thái hiện tại (nil nếu chưa tạo nhân vật)."
  def get(user_id), do: call(user_id, :get)

  @doc "Tab `pid` mở game: nhân vật có mặt trên bản đồ. Trả về trạng thái hiện tại."
  def attach(user_id, pid), do: call(user_id, {:attach, pid})

  @doc "Chạy một lệnh từ client. Trả về `{kết_quả, nhân_vật}`."
  def command(user_id, cmd) when is_map(cmd), do: call(user_id, {:command, cmd, self()})

  @doc """
  Trùm thế giới đã gục hoặc bay đi (gọi từ `HacLong.WorldBoss`). `info`:
  `%{result: "win" | "fled", reward: nil | %{gold, xp, items, share}}`. Kết thúc trận đang
  đánh trùm (nếu có) và trao thưởng; người chơi không online thì vẫn nhận (lưu database).
  """
  def world_boss_end(user_id, info), do: call(user_id, {:world_boss_end, info})

  @doc """
  Đồng đội vừa hạ con quái đang đánh chung (gọi từ `HacLong.Party`). `info`:
  `%{key, n, xp, gold, killer}`. Trận của người này (nếu còn đánh) kết thúc bằng chiến thắng.
  """
  def shared_end(user_id, info), do: call(user_id, {:shared_end, info})

  @doc """
  Tin từ phòng sự kiện (`HacLong.EventRoom`): `{:room_sync, id, tháp}`, `{:room_kill, id, mid, phần}`,
  `{:room_end, id, info}`. Không khởi động Session (người không online kết thúc lượt ở bước đi sau).
  """
  def room_cast(user_id, msg) do
    case Registry.lookup(HacLong.Game.Registry, user_id) do
      [{pid, _}] -> GenServer.cast(pid, msg)
      [] -> :ok
    end
  end

  @doc "Đang mở game (Session chạy và có tab). Không khởi động Session."
  def online?(user_id) do
    case Registry.lookup(HacLong.Game.Registry, user_id) do
      [{pid, _}] ->
        try do
          GenServer.call(pid, :online_info, 1000) != nil
        catch
          :exit, _ -> false
        end

      [] ->
        false
    end
  end

  @doc """
  Đồ sát (`HacLong.Slay`): vào trận với bản sao `foe` của đối thủ. `info`: `%{fight, foe}`.
  Trả `:ok` hoặc `{:error, lý_do}` (đang đánh, đã gục, rời bản đồ...).
  """
  def slay_begin(user_id, info), do: call(user_id, {:slay_begin, info})

  @doc "Trận đồ sát `id` không mở được ở bên kia: bỏ trận vừa vào (không ai mất gì)."
  def slay_cancel(user_id, id), do: call(user_id, {:slay_cancel, id})

  @doc "Hết giờ lượt đồ sát: đánh thường thay người chơi."
  def slay_auto(user_id), do: call(user_id, :slay_auto)

  @doc "Đối thủ đồ sát vừa ra đòn: `%{id, hp, foe_hp, until, text}`. Không khởi động Session."
  def slay_sync(user_id, info) do
    case Registry.lookup(HacLong.Game.Registry, user_id) do
      [{pid, _}] -> GenServer.cast(pid, {:slay_sync, info})
      [] -> :ok
    end
  end

  @doc """
  Giữ Session (cho giao dịch trực tiếp ghi cả hai nhân vật trong một transaction): trả về
  `{:ok, ref, nhân_vật}`; từ lúc đó tới `release/3` (hoặc sau `@hold_ms`) mọi lệnh khác của
  người này phải xếp hàng đợi, nên nhân vật không đổi dưới tay người giữ.
  """
  def hold(user_id) do
    ref = make_ref()

    case call(user_id, {:hold, ref}) do
      {:ok, p} -> {:ok, ref, p}
      err -> err
    end
  end

  @doc """
  Nhả Session đã `hold/1`. `player`: nhân vật mới (người giữ đã lưu database) hoặc `nil` nếu
  không đổi gì.
  """
  def release(user_id, ref, player), do: call(user_id, {:release, ref, player})

  @doc """
  Thao tác quản trị trên nhân vật (`HacLong.Admin`): `fun.(nhân_vật)` trả về
  `{:ok, nhân_vật_mới, thông_báo}` hoặc `{:error, lý_do}`. Chạy trong Session nên không đè
  lên lệnh người chơi đang gửi; lưu với lý do `"ADMIN"`, `ref` là mã dòng `admin_log`.
  """
  def admin(user_id, fun, ref \\ nil) when is_function(fun, 1),
    do: call(user_id, {:admin, fun, ref})

  @doc """
  Đưa nhân vật về Đá Dịch Chuyển ở Làng (quản trị gỡ kẹt; bot tự gỡ khi đứng yên lâu, DECISIONS "Đưa về Làng"):
  đang trong trận thì kết thúc như bỏ chạy (không mất gì), rời tháp / phòng sự kiện. `{:ok, msg}` / `{:error, msg}`.
  """
  def to_village(user_id, why \\ "ADMIN"), do: call(user_id, {:to_village, why})

  @doc """
  Quản trị (DECISIONS "Tứ Cực: quản trị kiểm tra mượn sức hình nhân"): mọi người đang mượn sức hình nhân (Session đang
  chạy, cả bot): `[%{uid, name, dir, map, battle, level, rebirths, real_level, real_rebirths, xp, stale}]`. `stale`: lý do
  bất thường (hết Tiên nhân / không ở bản đồ cực) hoặc nil.
  """
  def effigy_list do
    tien? = HacLong.Poles.tien_maps() != []

    for {uid, _pid, _} <-
          Registry.select(HacLong.Game.Registry, [
            {{:"$1", :"$2", :"$3"}, [], [{{:"$1", :"$2", :"$3"}}]}
          ]),
        is_integer(uid),
        row = effigy_row(uid, tien?),
        row != nil,
        do: row
  end

  defp effigy_row(uid, tien?) do
    case Registry.lookup(HacLong.Game.Registry, uid) do
      [{pid, _}] ->
        p = :sys.get_state(pid, 2000).player

        if HacLong.Game.Effigy.on?(p) do
          orig = p.effigy_swap.orig

          %{
            uid: uid,
            name: p.name,
            bot: HacLong.Bots.bot?(uid),
            dir: p.effigy_swap.dir,
            map: p.pos.map,
            battle: p.battle != nil,
            level: p.level,
            rebirths: p.rebirths,
            real_level: orig.level,
            real_rebirths: orig.rebirths,
            xp: p.effigy_swap[:xp] || 0,
            stale:
              cond do
                not tien? -> "Đã hết Tiên nhân"
                HacLong.Poles.dir_of_map(p.pos.map) == nil -> "Không ở bản đồ cực"
                true -> nil
              end
          }
        end

      _ ->
        nil
    end
  catch
    _, _ -> nil
  end

  @doc """
  Gỡ kẹt đồ sát (anh báo "bị treo, không làm được gì"): trận đồ sát của người này không còn ở `HacLong.Slay` (chốt trận
  lỗi giữa chừng) mà nhân vật vẫn đang trận: kết thúc trận như bỏ chạy, không mất gì. Chỉ khi Session đang chạy.
  """
  def slay_unstick(user_id) do
    case Registry.lookup(HacLong.Game.Registry, user_id) do
      [_ | _] -> call(user_id, :slay_unstick)
      _ -> :ok
    end
  end

  @doc "Quản trị: buộc trả sức hình nhân (cả khi đang trận). `:ok` | `:none` (không mượn)."
  def effigy_force(user_id) do
    case Registry.lookup(HacLong.Game.Registry, user_id) do
      [_ | _] -> call(user_id, :effigy_force)
      _ -> :none
    end
  end

  @doc "Hết Tiên nhân: trả sức hình nhân nếu người chơi đang mượn (chỉ khi Session đang chạy)."
  def effigy_end(user_id) do
    case Registry.lookup(HacLong.Game.Registry, user_id) do
      [_ | _] -> call(user_id, :effigy_end)
      _ -> :ok
    end
  end

  @doc """
  Quản trị dịch chuyển nhân vật của mình tới ô `pos` (`%{map, x, y}`, bản đồ chung) — tới chỗ người chơi khác.
  Như `to_village/2`: đang trong trận thì kết thúc như bỏ chạy, rời tháp / phòng sự kiện.
  """
  def teleport(user_id, pos), do: call(user_id, {:teleport, pos})

  @doc """
  Tắt Session của `user_id` nếu đang chạy (ghi nốt trạng thái ở `terminate/2`). Dùng khi đổi / xóa nhân vật: mỗi tài
  khoản một nhân vật online, Session của nhân vật khác không giữ bản cũ của thùng đồ chung (DECISIONS "Nhiều nhân vật").
  """
  def stop(user_id) do
    case Registry.lookup(HacLong.Game.Registry, user_id) do
      [{pid, _}] ->
        try do
          GenServer.stop(pid, :normal, 10_000)
        catch
          :exit, _ -> :ok
        end

      [] ->
        :ok
    end
  end

  @doc """
  Người chơi đang mở game (Session có tab): `%{count, players: [%{id, name, level, rebirths, cls, map}]}`
  (tối đa `limit` người, theo tên). Không khởi động Session nào; Session đang bận quá 1 giây thì bỏ qua.
  """
  def online(limit \\ 200) do
    players =
      HacLong.Game.Registry
      |> Registry.select([{{:_, :"$1", :_}, [], [:"$1"]}])
      |> Enum.map(fn pid ->
        try do
          GenServer.call(pid, :online_info, 1000)
        catch
          :exit, _ -> nil
        end
      end)
      |> Enum.reject(&is_nil/1)

    # tên đăng nhập của tài khoản (nhiều nhân vật một tài khoản, DECISIONS "Nhiều nhân vật")
    names = HacLong.Accounts.account_names(Enum.map(players, & &1.id))
    players = Enum.map(players, &Map.put(&1, :account, names[&1.id]))

    %{count: length(players), players: players |> Enum.sort_by(& &1.name) |> Enum.take(limit)}
  end

  @doc "Bang của người chơi vừa đổi: Session đang chạy thì nạp lại (không chạy thì thôi)."
  def refresh_guild(user_id) do
    case Registry.lookup(HacLong.Game.Registry, user_id) do
      [{pid, _}] -> GenServer.cast(pid, :refresh_guild)
      [] -> :ok
    end
  end

  defp call(user_id, msg, retry \\ true) do
    pid =
      case DynamicSupervisor.start_child(HacLong.Game.SessionSupervisor, {__MODULE__, user_id}) do
        {:ok, pid} -> pid
        {:error, {:already_started, pid}} -> pid
      end

    GenServer.call(pid, msg)
  catch
    # tiến trình vừa tự tắt vì rảnh đúng lúc gọi: khởi động lại và thử một lần nữa
    :exit, {reason, _} when retry and reason in [:noproc, :normal] -> call(user_id, msg, false)
  end

  def start_link(user_id) do
    GenServer.start_link(__MODULE__, user_id,
      name: {:via, Registry, {HacLong.Game.Registry, user_id}}
    )
  end

  @impl true
  def init(user_id) do
    # để `terminate/2` chạy khi server tắt (deploy) và ghi nốt vị trí chưa lưu
    Process.flag(:trap_exit, true)

    acct = HacLong.Accounts.account_id(user_id) || user_id

    s = %{
      user_id: user_id,
      # tài khoản của nhân vật (thùng đồ chung, DECISIONS "Nhiều nhân vật")
      account: acct,
      # trận đồ sát đã lưu mà không còn ở Slay (server vừa khởi động lại / chốt trận lỗi): thoát trận ngay lúc vào game
      player: user_id |> Characters.load() |> stale_slay(user_id) |> with_guild(user_id),
      # tài khoản bot: không báo cả server khi bot ép / ghép thành công, nhặt đồ Thần (tránh loãng dải thông báo)
      bot: HacLong.Bots.bot?(user_id),
      tabs: %{},
      dirty: false,
      flush_timer: nil,
      steps: {@step_burst, now()},
      acts: {@act_burst, now()},
      # lệnh đã chạy theo `rid` (mã yêu cầu của client): gửi lại cùng `rid` thì trả kết quả cũ,
      # không chạy lần hai (bấm đúp, mạng chập chờn gửi lại). Giữ `@rid_memory` mã gần nhất.
      rids: %{},
      rid_order: :queue.new(),
      # `{ref, timer}` khi giao dịch đang giữ Session (`hold/1`); `queue`: lệnh đợi tới lúc nhả
      held: nil,
      queue: [],
      # Phase 4: hẹn giờ nhịp tự đánh (`:auto_tick`) khi `player.auto` đang bật
      auto_timer: nil,
      # nhịp quái tầng Tháp / Quảng Trường / Lâu Đài / Kalima đi lang thang (`:tower_wander`)
      tower_timer: nil
    }

    {:ok, %{s | player: with_storage(s.player, s)}, @idle_timeout}
  end

  # Thùng đồ chung của tài khoản (DECISIONS "Nhiều nhân vật", `HacLong.AccountStorage`): nạp bản sao vào
  # `player.storage`; Tủ Đồ kiểu cũ của nhân vật (riêng) thì chuyển vào thùng chung một lần.
  defp with_storage(nil, _s), do: nil

  defp with_storage(p, s) do
    shared = AccountStorage.get(s.account)

    case AccountStorage.merge_legacy(p, shared) do
      nil ->
        p |> Map.put(:storage, shared) |> Map.put(:shared_storage, true) |> acct_chest(s)

      {p, st} ->
        p = p |> Map.put(:storage, st) |> Map.put(:shared_storage, true) |> acct_chest(s)

        {:ok, _} =
          HacLong.Repo.transaction(fn ->
            Characters.save!(s.user_id, p, "SHARED")
            AccountStorage.write!(s.account, st)
          end)

        p
    end
  end

  # Rương Gia Truyền mỗi tài khoản một lần mỗi ngày: nhân vật khác cùng tài khoản đã mở hôm nay thì ghi
  # `acct_chest_day` (chỉ trong bộ nhớ; chỉ đặt khi có, để nhân vật một mình không thêm khóa nào)
  defp acct_chest(p, s) do
    today = Daily.today()

    opened = HacLong.Accounts.sibling_chest?(s.user_id, today)

    if opened, do: Map.put(p, :acct_chest_day, today), else: Map.delete(p, :acct_chest_day)
  end

  @storage_acts ~w(store unstore gold_store gold_take storage_expand)

  # lệnh bị khóa lúc mượn sức hình nhân (đồ, điểm, kỹ năng, thú, chuyển sinh, hình nhân, sự kiện / trận khác)
  @effigy_locked ~w(equip unequip lock chaos smith sell upgrade hac_combine chaos_upgrade life discard store unstore
    gold_store gold_take storage_expand rebirth alloc respec skill_set skill_break pet_buy pet_tame pet_feed pet_seal
    pet_unseal pet_choose egg_hatch title_set pole_refresh pole_reinforce pole_challenge pole_charm pvp_challenge
    train_enter train_start ds_enter ds_buy bc_enter bc_buy kal_enter tower_enter cc_buy cs_register)

  @doc false
  def effigy_locked, do: @effigy_locked

  # mượn sức hình nhân còn hợp lệ không: hết Tiên nhân / không ở bản đồ cực (và không đang trận) thì trả sức
  defp effigy_due(%{effigy_swap: %{}, battle: nil} = p) do
    if HacLong.Poles.tien_maps() == [] or HacLong.Poles.dir_of_map(p.pos.map) == nil,
      do: {HacLong.Game.Effigy.real(p), "✦ Đã trả sức hình nhân, nhân vật về như cũ."},
      else: {p, nil}
  end

  defp effigy_due(p), do: {p, nil}

  defp effigy_check(%{player: %{effigy_swap: %{}} = p} = s) do
    case effigy_due(p) do
      {^p, nil} ->
        s

      {p2, note} ->
        s = save(s, p2)
        broadcast(s, p2, nil)
        notify(s, note)
        s
    end
  end

  defp effigy_check(s), do: s

  # trước lệnh Thủ Kho / lúc vào game: lấy bản mới nhất của thùng chung (nhân vật khác vừa cất / lấy)
  defp fresh_storage(%{player: nil} = s), do: s

  defp fresh_storage(s),
    do: %{
      s
      | player: s.player |> Map.put(:storage, AccountStorage.get(s.account)) |> acct_chest(s)
    }

  # Bang hội không lưu trong bảng characters: đọc từ HacLong.Guilds.
  defp with_guild(nil, _uid), do: nil
  defp with_guild(p, uid), do: Map.put(p, :guild, Guilds.brief(uid))

  @impl true
  def handle_call({:release, ref, player}, _from, %{held: {ref, timer}} = s) do
    Process.cancel_timer(timer)
    s = %{s | held: nil}

    s =
      if player do
        Characters.put_reason("TRADE")

        # nhân vật trả về đã đổi chỗ (đấu trực tiếp xong về chỗ cũ): đổi bản đồ ngay trong Session này, để bản đồ theo
        # dõi đúng tiến trình của người chơi (không mất khỏi danh sách người trên bản đồ)
        if s.player && s.player.pos != player.pos and map_size(s.tabs) > 0 do
          World.leave(s.player, s.user_id)
          World.enter(player, s.user_id)
        end

        World.sync_duel(s.player, player, s.user_id)
        s = cancel_flush(%{s | player: player, dirty: false})
        broadcast(s, player, nil)
        s
      else
        if s.dirty, do: mark_dirty(s), else: s
      end

    s = replay(s)

    # đồ sát vừa chốt (nhân vật được trả về sau khi giữ): đang bật ⚡ thì server tự rời màn trận
    reply(:ok, arm_auto(s))
  end

  # nhả muộn (đã tự nhả vì quá giờ) hoặc nhả hai lần: bỏ qua
  def handle_call({:release, _ref, _player}, _from, %{held: nil} = s), do: reply(:ok, s)

  # đang bị giữ: lệnh xếp hàng, trả lời sau khi nhả
  def handle_call(msg, from, %{held: {_, _}} = s),
    do: {:noreply, %{s | queue: [{msg, from} | s.queue]}}

  def handle_call(msg, from, s) do
    {reason, ref} = save_reason(msg)
    Characters.put_reason(reason, ref)

    try do
      handle(msg, from, fresh(s))
    rescue
      e -> crash_unstick(e, __STACKTRACE__, msg, s)
    end
  end

  # Gỡ kẹt (anh báo "kẹt trận, bấm là mất kết nối, F5 không hết"): lệnh làm lỗi máy chủ lúc đang có trận thì trước đây tiến
  # trình chết, nạp lại đúng trận đã lưu, bấm lại lỗi tiếp — kẹt mãi. Nay ghi lỗi đầy đủ, kết thúc trận đó (trận có `pre`:
  # Võ Đường, Tứ Cực trả lại nhân vật như trước trận; trận khác về Làng như bỏ chạy, không mất gì) rồi trả lời bình thường.
  # Không có trận thì lỗi như cũ (để tiến trình khởi động lại).
  defp crash_unstick(e, st, {:command, cmd, _origin}, %{player: %{battle: %{} = b} = p} = s) do
    Logger.error(
      "Session #{s.user_id}: lệnh #{inspect(cmd["act"])} lỗi trong trận, kết thúc trận để gỡ kẹt: " <>
        Exception.format(:error, e, st)
    )

    p2 =
      case b[:encounter] do
        %{pre: %{} = pre} -> %{pre | battle: nil}
        _ -> %{p | battle: nil, hp: max(p.hp, 1)}
      end

    s = save(s, p2)
    broadcast(s, p2, nil)
    msg = "Trận đấu gặp lỗi máy chủ nên đã kết thúc (không mất gì). Lỗi đã được ghi lại để sửa."
    reply({%{ok: false, msg: msg}, p2}, s)
  end

  defp crash_unstick(e, st, _msg, _s), do: reraise(e, st)

  # Chạy lại các lệnh đã xếp hàng trong lúc bị giữ, theo đúng thứ tự đến.
  defp replay(%{queue: []} = s), do: s

  defp replay(s) do
    queue = Enum.reverse(s.queue)

    Enum.reduce(queue, %{s | queue: []}, fn {msg, from}, s ->
      case handle_call(msg, from, s) do
        {:reply, value, s, _timeout} ->
          GenServer.reply(from, value)
          s

        # lại bị giữ (lệnh vừa chạy là `hold`): những lệnh sau tiếp tục xếp hàng
        {:noreply, s} ->
          s
      end
    end)
  end

  # Lý do ghi vào nhật ký vàng / đồ hiếm cho lần lưu nhân vật của lệnh này.
  defp save_reason({:command, %{"act" => act} = cmd, _origin}) when is_binary(act) do
    reason = if act =~ ~r/^[a-z_]{1,32}$/, do: String.upcase(act), else: "CMD"
    ref = Enum.find([cmd["listing"], cmd["id"], cmd["uid"]], &(is_binary(&1) or is_integer(&1)))
    {reason, ref}
  end

  defp save_reason({:world_boss_end, _}), do: {"WORLD_BOSS", nil}
  defp save_reason({:shared_end, _}), do: {"PARTY", nil}
  defp save_reason({:slay_begin, _}), do: {"SLAY", nil}
  defp save_reason(:slay_auto), do: {"SLAY", nil}
  defp save_reason({:admin, _fun, ref}), do: {"ADMIN", ref}
  defp save_reason({:to_village, why}), do: {"TO_VILLAGE", why}
  defp save_reason(_), do: {"OTHER", nil}

  @impl true
  def handle_cast(:refresh_guild, %{player: nil} = s), do: {:noreply, s, timeout(s)}

  def handle_cast({:slay_sync, info}, %{player: %{battle: %{over: false} = b} = p} = s) do
    if b[:encounter][:slay] == info.id do
      lines =
        for t <- List.wrap(info.text), do: if(is_map(t), do: t, else: %{text: t, kind: "bad"})

      log = Enum.take(b.log ++ lines, -60)
      enc = %{b.encounter | mine: true, until: info.until}
      b = %{b | log: log, encounter: enc, monster: %{b.monster | hp: info.foe_hp}}
      p = %{p | hp: info.hp, battle: b}
      s = s |> Map.put(:player, p) |> mark_dirty()
      broadcast(s, p, nil)
      World.refresh(p, s.user_id)
      # tới lượt mình: đang bật ⚡ thì server ra đòn theo combo
      {:noreply, arm_auto(s), timeout(s)}
    else
      {:noreply, s, timeout(s)}
    end
  end

  def handle_cast({:slay_sync, _info}, s), do: {:noreply, s, timeout(s)}

  # phòng sự kiện: giao dịch đang giữ Session thì đợi nhả rồi mới đổi nhân vật
  def handle_cast({tag, _, _} = msg, %{held: {_, _}} = s) when tag in [:room_sync, :room_end],
    do: retry_cast(msg, s)

  def handle_cast({:room_kill, _, _, _} = msg, %{held: {_, _}} = s), do: retry_cast(msg, s)

  def handle_cast({:room_sync, id, shared}, %{player: %{tower: %{room: id} = t} = p} = s) do
    t2 = HacLong.EventRoom.merge(t, shared)
    p = %{p | tower: t2}

    # cả phòng sang đợt sau (Quảng Trường): về chỗ vào của bãi mới
    p =
      if t2.floor != t.floor and p.battle == nil do
        [ex, ey] = t2.exit
        %{p | pos: %{p.pos | x: ex, y: ey - 1}}
      else
        p
      end

    s = s |> Map.put(:player, p) |> mark_dirty()
    broadcast(s, p, nil)
    {:noreply, s, timeout(s)}
  end

  # người khác hạ con quái mình đang đánh cùng: thắng, vàng / kinh nghiệm theo phần sát thương mình gây
  def handle_cast(
        {:room_kill, id, mid, share},
        %{player: %{battle: %{over: false, encounter: %{room: id, tower: mid} = enc}} = old} = s
      ) do
    p =
      old
      |> put_in([:battle, :monster, :xp], round((enc[:base_xp] || 0) * share))
      |> put_in([:battle, :monster, :gold], round((enc[:base_gold] || 0) * share))
      |> put_in([:battle, :monster, :hp], 0)

    {_, p} = Engine.finish_win(p)
    text = "Người khác ra đòn kết liễu! Bạn góp #{round(share * 100)}% sát thương."
    p = put_in(p.battle.log, Enum.take(p.battle.log ++ [%{text: text, kind: "info"}], -60))
    p = battle_over(s, old, p)
    s = save(s, p)
    broadcast(s, p, nil)
    track_guild(old, p, nil)
    {:noreply, s, timeout(s)}
  end

  def handle_cast({:room_end, id, info}, %{player: %{tower: %{room: id}} = old} = s) do
    p =
      case old.battle do
        %{over: false} = b ->
          log = Enum.take(b.log ++ [%{text: "Sự kiện kết thúc.", kind: "info"}], -60)
          %{old | battle: %{b | over: true, result: "fled", log: log}}

        _ ->
          old
      end

    {r, p} = HacLong.EventRoom.settle(p, info)
    p = ds_record(p, s)
    if p.pos.map != old.pos.map and map_size(s.tabs) > 0, do: World.enter(p, s.user_id)
    s = save(s, p)
    broadcast(s, p, nil)
    notify(s, r.msg)
    {:noreply, s, timeout(s)}
  end

  # người khác vừa đánh con quái phòng mình đang đánh: giữ máu mới, số người (kênh đã nhận "shared", không đẩy lại)
  def handle_cast(
        {:room_hp, id, mid, hp, n, max},
        %{player: %{battle: %{over: false, encounter: %{room: id, tower: mid} = enc} = b} = p} = s
      ) do
    b = %{b | monster: %{b.monster | hp: hp, maxHp: max}, encounter: %{enc | room_n: n}}
    {:noreply, %{s | player: %{p | battle: b}}, timeout(s)}
  end

  def handle_cast({:room_hp, _, _, _, _, _}, s), do: {:noreply, s, timeout(s)}

  def handle_cast({tag, _, _}, s) when tag in [:room_sync, :room_end],
    do: {:noreply, s, timeout(s)}

  def handle_cast({:room_kill, _, _, _}, s), do: {:noreply, s, timeout(s)}

  def handle_cast(:refresh_guild, s) do
    p = with_guild(s.player, s.user_id)
    s = %{s | player: p}
    broadcast(s, p, nil)
    if map_size(s.tabs) > 0, do: World.refresh(p, s.user_id)
    Phoenix.PubSub.broadcast(HacLong.PubSub, topic(s.user_id), {:guild, p.guild})
    {:noreply, s, timeout(s)}
  end

  # Sang ngày mới thì đổi việc hằng ngày (lưu cùng lần ghi tiếp theo).
  defp fresh(s), do: %{s | player: Daily.ensure(s.player, Daily.today())}

  defp handle(:get, _from, s), do: reply(s.player, s)

  defp handle(:online_info, _from, %{player: p} = s) when p != nil and map_size(s.tabs) > 0,
    do:
      reply(
        %{
          id: s.user_id,
          name: p.name,
          level: p.level,
          rebirths: Map.get(p, :rebirths) || 0,
          cls: p.cls,
          map: p.pos.map,
          # tab "Đang online" ở Quanh đây: hình, ký hiệu bang, tên đỏ
          look: Engine.look(p),
          tag: p[:guild] && p.guild[:tag],
          red: HacLong.Slay.red?(s.user_id)
        },
        s
      )

  defp handle(:online_info, _from, s), do: reply(nil, s)

  defp handle({:attach, pid}, _from, s) do
    s = s |> cc_back() |> fresh_storage()
    if map_size(s.tabs) == 0, do: World.enter(s.player, s.user_id)
    HacLong.Party.back(s.user_id)
    s = %{s | tabs: Map.put(s.tabs, Process.monitor(pid), pid)}
    reply(s.player, s)
  end

  defp handle({:command, %{"act" => act} = cmd, origin}, _from, s)
       when act in ["move", "engage", "travel", "cc_enter", "cs_enter"] do
    case take(s, :steps, @step_ms, @step_burst) do
      {:ok, s} ->
        {result, player} = run_move(effigy_check(s), cmd)
        # rời bản đồ cực khi đang mượn sức hình nhân: trả sức ngay
        {player, back} = effigy_due(player)
        if back, do: notify(s, back)

        # bước ra / lên cầu thang có thể kết thúc lượt Quảng Trường Quỷ; gặp quái: ghi thời tiết vào trận
        player = player |> ds_record(s) |> weather_battle(s.user_id)
        {player, notes} = checks(player)
        old = s.player

        s =
          cond do
            player == old ->
              s

            old.pos.map != player.pos.map or player.battle != nil or
              player.waystones != old.waystones or player[:tower] != old[:tower] or
              player[:tutorial] != old[:tutorial] or
                player[:achievements] != old[:achievements] ->
              save(s, player)

            true ->
              s |> Map.put(:player, player) |> mark_dirty()
          end

        if player != old, do: broadcast(s, player, origin)
        left_trade(s.user_id, old, player)
        Enum.each(notes, &notify(s, &1))

        # bước vào quái lúc bật ⚡ Đánh nhanh: hẹn nhịp để server đánh theo combo (DECISIONS "Đánh nhanh theo combo")
        s = arm_auto(s)
        reply({result, player}, s)

      :too_fast ->
        reply({%{ok: false}, s.player}, s)
    end
  end

  defp handle({:command, %{"rid" => rid} = cmd, origin}, from, s)
       when is_binary(rid) and byte_size(rid) in 1..64 do
    case s.rids do
      %{^rid => result} ->
        reply({result, s.player}, s)

      _ ->
        case handle({:command, Map.delete(cmd, "rid"), origin}, from, s) do
          {:reply, {result, _player} = value, s, t} ->
            {:reply, value, remember_rid(s, rid, result), t}

          other ->
            other
        end
    end
  end

  defp handle({:command, cmd, origin}, _from, s) do
    case take(s, :acts, @act_ms, @act_burst) do
      {:ok, s} -> s |> effigy_check() |> run_command(cmd, origin)
      :too_fast -> reply({%{ok: false, msg: "Thao tác quá nhanh."}, s.player}, s)
    end
  end

  defp handle({:shared_end, info}, _from, %{player: %{battle: %{over: false} = b}} = s) do
    if b[:encounter][:shared] == info.key do
      old = s.player
      p = shared_reward(old, info)
      {_, p} = Engine.finish_win(p)
      log = p.battle.log ++ [%{text: "Đồng đội ra đòn kết liễu!", kind: "info"}]
      p = put_in(p.battle.log, Enum.take(log, -60))
      p = battle_over(s, old, p)
      s = save(s, p)
      broadcast(s, p, nil)
      track_guild(old, p, nil)
      reply(:ok, s)
    else
      reply(:ok, s)
    end
  end

  defp handle({:shared_end, _info}, _from, s), do: reply(:ok, s)

  defp handle({:slay_begin, _info}, _from, %{player: nil} = s),
    do: reply({:error, "Chưa có nhân vật."}, s)

  defp handle({:slay_begin, %{fight: f, foe: foe}}, _from, s) do
    p = s.player

    # E2 đấu trường trực tiếp: hai bên rảnh tay, bản đồ nào cũng được, vào trận đầy máu (giữ máu cũ ở `hp0`)
    duel = f[:duel] == true

    cond do
      HacLong.Slay.slaying?(p) ->
        reply({:error, "#{p.name} đang trong trận đồ sát khác."}, s)

      # người tấn công phải rảnh tay (Slay.check); người bị đánh đang đánh quái thì trận đó bị ngắt
      (f.mine or duel) and p.battle != nil ->
        reply({:error, "#{p.name} đang trong trận đấu."}, s)

      p.hp <= 0 ->
        reply({:error, "#{p.name} đang gục ngã."}, s)

      p.pos.map != f.map and not duel ->
        reply({:error, "#{p.name} đã rời bản đồ."}, s)

      true ->
        cut = p.battle != nil and not p.battle.over and p.battle.monster[:name]
        p = interrupt_battle(p, s.user_id)

        # đấu trực tiếp (đã ở Hồ Tỷ Thí): máu cũ và chỗ cũ trước khi vào hồ, xong trận trả lại
        hp0 = f[:hp0] || p.hp
        back = f[:back] || p.pos
        p = if duel, do: %{p | hp: Engine.derived(p).maxHp}, else: p
        mp = Maps.get(p.pos.map)
        {_, p2} = Engine.start_with_monster(p, mp.zone || 0, foe)
        enc = %{slay: f.id, foe: f.foe, mine: f.mine, until: f.until}
        enc = if duel, do: Map.merge(enc, %{duel: true, hp0: hp0, back: back}), else: enc

        b =
          Map.merge(p2.battle, %{
            zone: mp.zone,
            encounter: enc,
            live: true,
            place: mp.name,
            theme: mp[:theme]
          })

        text =
          cond do
            duel and f.mine ->
              "⚔ Đấu trường trực tiếp: #{p2.name} đấu #{foe.name}! #{p2.name} ra đòn trước. Không mất vàng."

            duel ->
              "⚔ Đấu trường trực tiếp: #{foe.name} đấu #{p2.name}! #{foe.name} ra đòn trước. Không mất vàng."

            f.mine ->
              "🗡 #{p2.name} đồ sát #{foe.name}! #{p2.name} ra đòn trước."

            true ->
              "⚠ #{foe.name} đồ sát #{p2.name}! Bỏ chạy tính như gục ngã."
          end

        text = if cut, do: "Trận với #{cut} bị cắt ngang. " <> text, else: text
        b = %{b | log: [%{text: text, kind: "bad"}]}
        p2 = %{p2 | battle: b}
        left_trade(s.user_id, p, p2)
        s = save(s, p2)
        broadcast(s, p2, nil)

        # ⚡ Đồ sát nhanh: người đi trước đang bật ⚡ thì server ra đòn theo combo; người cùng bản đồ thấy ⚔
        World.refresh(p2, s.user_id)
        reply(:ok, arm_auto(s))
    end
  end

  defp handle(
         {:slay_cancel, id},
         _from,
         %{player: %{battle: %{encounter: %{slay: id} = enc}} = p} = s
       ) do
    p = %{p | battle: nil}
    # đấu trực tiếp bị hủy: về chỗ cũ (máu cũ)
    p = if enc[:back], do: World.warp(%{p | hp: enc[:hp0] || p.hp}, s.user_id, enc.back), else: p
    s = save(s, p)
    broadcast(s, p, nil)
    reply(:ok, s)
  end

  defp handle({:slay_cancel, _id}, _from, s), do: reply(:ok, s)

  # hết giờ lượt đồ sát: server ra đòn thay, dùng kỹ năng mạnh nhất còn dùng được (DECISIONS "Cân bằng đánh người")
  defp handle(:slay_auto, _from, %{player: %{battle: %{over: false, live: true}} = p} = s) do
    cmd =
      case HacLong.Game.Engine.auto_strike(p) do
        {"skill", id} -> %{"act" => "skill", "skill" => id, "auto" => true}
        _ -> %{"act" => "attack", "auto" => true}
      end

    run_command_(s, cmd, nil)
  end

  defp handle(:slay_auto, _from, s), do: reply(:ok, s)

  defp handle({:hold, _ref}, _from, %{player: nil} = s),
    do: reply({:error, "Chưa có nhân vật."}, s)

  # hết Tiên nhân (Poles gọi): trả sức hình nhân; đang trong trận thì để lệnh kế tiếp sau trận trả (`effigy_check/1`)
  defp handle(:effigy_end, _from, %{player: %{effigy_swap: %{}} = p} = s) do
    if p.battle == nil do
      p2 = HacLong.Game.Effigy.real(p)
      s = save(s, p2)
      broadcast(s, p2, nil)
      notify(s, "✦ Tiên nhân đã rút: trả sức hình nhân, nhân vật về như cũ.")
      reply(:ok, s)
    else
      reply(:ok, s)
    end
  end

  defp handle(:effigy_end, _from, s), do: reply(:ok, s)

  defp handle(:effigy_force, _from, %{player: %{effigy_swap: %{}} = p} = s) do
    p2 = HacLong.Game.Effigy.real(p)
    s = save(s, p2)
    broadcast(s, p2, nil)
    notify(s, "✦ Quản trị đã trả sức hình nhân cho bạn, nhân vật về như cũ.")
    reply(:ok, s)
  end

  defp handle(:effigy_force, _from, s), do: reply(:none, s)

  defp handle(
         :slay_unstick,
         _from,
         %{player: %{battle: %{over: false, encounter: %{slay: _}} = b} = p} = s
       ) do
    if Slay.peek(s.user_id) == nil do
      log =
        Enum.take(
          b.log ++ [%{text: "Trận đồ sát đã kết thúc (gỡ kẹt, không mất gì).", kind: "info"}],
          -60
        )

      p2 = %{p | battle: Map.merge(b, %{over: true, result: "fled", log: log}), hp: max(p.hp, 1)}
      s = save(s, p2)
      broadcast(s, p2, nil)
      reply(:ok, s)
    else
      reply(:ok, s)
    end
  end

  defp handle(:slay_unstick, _from, s), do: reply(:ok, s)

  defp handle({:hold, ref}, _from, s) do
    timer = Process.send_after(self(), {:hold_expired, ref}, @hold_ms)
    reply({:ok, s.player}, %{s | held: {ref, timer}})
  end

  defp handle({:admin, _fun, _ref}, _from, %{player: nil} = s),
    do: reply({:error, "Người này chưa có nhân vật."}, s)

  defp handle({:to_village, _why}, _from, %{player: nil} = s),
    do: reply({:error, "Chưa có nhân vật."}, s)

  defp handle({:to_village, _why}, _from, s) do
    {old, p, s} = relocate(s, World.village_spawn())
    notify(s, "🏠 Đã đưa bạn về Làng.")
    reply({:ok, "Đã đưa #{p.name} về Làng (từ #{old.pos.map})."}, s)
  end

  defp handle({:teleport, _pos}, _from, %{player: nil} = s),
    do: reply({:error, "Chưa có nhân vật."}, s)

  defp handle({:teleport, pos}, _from, s) do
    {_old, _p, s} = relocate(s, pos)
    reply({:ok, "Đã tới #{HacLong.World.Maps.get(pos.map).name} (#{pos.x}, #{pos.y})."}, s)
  end

  defp handle({:admin, fun, _ref}, _from, s) do
    old = s.player

    case fun.(old) do
      {:ok, p, msg} ->
        s = save(s, p)
        broadcast(s, p, nil)

        if map_size(s.tabs) > 0 && World.info(p) != World.info(old),
          do: World.refresh(p, s.user_id)

        reply({:ok, msg}, s)

      {:error, _} = err ->
        reply(err, s)
    end
  end

  defp handle({:world_boss_end, _info}, _from, %{player: nil} = s), do: reply(:ok, s)

  defp handle({:world_boss_end, info}, _from, s) do
    old = s.player
    p = s.player

    p =
      if World.world_battle?(p),
        do:
          end_world_battle(
            p,
            info.result,
            if(info.result == "win",
              do: "#{WorldBoss.name()} đã gục ngã!",
              else: "#{WorldBoss.name()} đã bay đi."
            )
          ),
        else: p

    # lọt top 3 sát thương (cho thành tựu), kể cả khi không online
    p =
      if info.reward && info.reward[:top],
        do: Map.put(p, :boss_top, (Map.get(p, :boss_top) || 0) + 1),
        else: p

    # Long Ân: dắt Long Vương thì thưởng trùm thế giới thêm (DECISIONS "Long Vương: thần thú độc nhất")
    boost = 1 + HacLong.Game.Pets.trait(p, :boss)

    reward =
      info.reward &&
        %{info.reward | gold: round(info.reward.gold * boost), xp: round(info.reward.xp * boost)}

    {p, notice} =
      case reward do
        nil ->
          {p, if(info.result == "win", do: nil, else: "#{WorldBoss.name()} đã bay đi.")}

        # không online: gửi thưởng qua hộp thư, lần sau vào game thấy ngay
        r when map_size(s.tabs) == 0 ->
          xp = min(r.xp, 3 * Engine.xp_need(p))

          Mailbox.send(s.user_id, %{
            subject: "Thưởng trùm thế giới",
            body: "#{WorldBoss.name()} đã gục ngã. Bạn gây #{r.share}% sát thương.",
            gold: r.gold,
            xp: xp,
            items: r.items
          })

          {p, nil}

        r ->
          # không cho người cấp thấp nhảy vọt quá nhiều cấp nhờ một trận
          xp = min(r.xp, 3 * Engine.xp_need(p))
          p = %{p | gold: p.gold + r.gold}
          p = Enum.reduce(r.items, p, fn {id, n}, p -> Engine.add_item(p, id, n) end)
          {levels, p} = Engine.gain_xp(p, xp)

          text =
            "Thưởng trùm thế giới (#{r.share}% sát thương): +#{r.gold} vàng, +#{xp} kinh nghiệm#{Enum.map_join(r.items, fn {id, _} -> ", " <> HacLong.Game.Data.item(id).name end)}."

          p =
            if World.world_battle?(p) do
              b = p.battle
              reward = %{xp: xp, gold: r.gold, items: Map.keys(r.items), levels: levels}

              %{
                p
                | battle: %{
                    b
                    | reward: reward,
                      log: Enum.take(b.log ++ [%{text: text, kind: "win"}], -60)
                  }
              }
            else
              p
            end

          {p, text}
      end

    s = if p != old, do: save(s, p), else: s
    broadcast(s, p, nil)
    if notice, do: Phoenix.PubSub.broadcast(HacLong.PubSub, topic(s.user_id), {:notice, notice})
    reply(:ok, s)
  end

  # Tạo nhân vật: kiểm tra tên hợp lệ và chưa ai dùng (cần database nên làm ở đây).
  defp run_command(%{player: nil} = s, %{"act" => "create"} = cmd, origin) do
    with {:ok, name} <- Names.validate(cmd["name"]),
         false <- Characters.name_taken?(name) do
      run_command_(s, Map.put(cmd, "name", name), origin)
    else
      {:error, msg} -> reply({%{ok: false, msg: msg}, nil}, s)
      true -> reply({%{ok: false, msg: "Tên này đã có người dùng."}, nil}, s)
    end
  rescue
    # hai người cùng lấy một tên đúng lúc: ràng buộc duy nhất trong database chặn người sau
    Ecto.ConstraintError -> reply({%{ok: false, msg: "Tên này đã có người dùng."}, nil}, s)
  end

  # đang mượn sức hình nhân (DECISIONS "Tứ Cực: chủ cực mượn sức hình nhân"): khóa lệnh đổi đồ / điểm / kỹ năng / thú /
  # chuyển sinh / hình nhân / sự kiện khác (sức mượn chỉ để đánh Tiên nhân)
  defp run_command(%{player: %{effigy_swap: %{}} = p} = s, %{"act" => act}, _origin)
       when act in @effigy_locked do
    reply(
      {%{
         ok: false,
         msg: "Đang mượn sức hình nhân: trả sức ở Sứ Giả trước (hoặc đợi hết Tiên nhân)."
       }, p},
      s
    )
  end

  # Mở thư: đánh dấu thư đã nhận và ghi nhân vật trong cùng một transaction.
  defp run_command(%{player: p} = s, %{"act" => act} = cmd, origin)
       when p != nil and act in ["mail_claim", "mail_claim_all"] do
    save = &Characters.save!(s.user_id, &1)

    result =
      if act == "mail_claim",
        do: Mailbox.claim(s.user_id, cmd["id"], p, save),
        else: Mailbox.claim_all(s.user_id, p, save)

    case result do
      {:ok, msg, player} ->
        s = cancel_flush(%{s | player: player, dirty: false})
        broadcast(s, player, origin)
        reply({%{ok: true, msg: msg}, player}, s)

      {:error, msg} ->
        reply({%{ok: false, msg: msg}, p}, s)
    end
  end

  # Lập bang, góp quỹ: trừ vàng và ghi nhân vật trong cùng transaction với bảng bang hội.
  defp run_command(%{player: p} = s, %{"act" => act} = cmd, origin)
       when p != nil and act in ["guild_create", "guild_donate"] do
    save = &Characters.save!(s.user_id, &1)

    result =
      if act == "guild_create",
        do: Guilds.create(s.user_id, cmd["name"], cmd["tag"], p, save),
        else: Guilds.donate(s.user_id, cmd["amount"], p, save)

    case result do
      {:ok, msg, player} ->
        player = with_guild(player, s.user_id)
        s = cancel_flush(%{s | player: player, dirty: false})
        broadcast(s, player, origin)
        reply({%{ok: true, msg: msg}, player}, s)

      {:error, msg} ->
        reply({%{ok: false, msg: msg}, p}, s)
    end
  end

  # Chợ: rao bán, mua, rút về; đồ và vàng đổi trong cùng transaction với bảng chợ.
  defp run_command(%{player: p} = s, %{"act" => act} = cmd, origin)
       when p != nil and act in ["market_sell", "market_buy", "market_cancel"] do
    save = &Characters.save!(s.user_id, &1)

    result =
      cond do
        p.battle ->
          {:error, "Đang trong trận đấu."}

        World.near_npc(p, ["market"]) == nil ->
          {:error, "Hãy đến gặp Chủ Chợ ở Làng."}

        act == "market_sell" ->
          Market.list(s.user_id, p, cmd["id"], cmd["count"] || 1, cmd["price"], save)

        act == "market_buy" ->
          Market.buy(s.user_id, p, cmd["listing"], save)

        true ->
          Market.cancel(s.user_id, p, cmd["listing"], save)
      end

    case result do
      {:ok, msg, player} ->
        s = cancel_flush(%{s | player: player, dirty: false})
        broadcast(s, player, origin)
        reply({%{ok: true, msg: msg}, player}, s)

      {:error, msg} ->
        reply({%{ok: false, msg: msg}, p}, s)
    end
  end

  defp run_command(s, cmd, origin), do: run_command_(s, cmd, origin)

  defp run_command_(s, cmd, origin) do
    s = if cmd["act"] in @storage_acts, do: fresh_storage(s), else: s
    old = s.player
    {result, player} = run(s, old, cmd)
    # nhân vật vừa tạo cũng có ngay việc hằng ngày
    player =
      s
      |> after_command(old, player, cmd)
      |> ds_record(s)
      |> Daily.ensure(Daily.today())
      |> weather_battle(s.user_id)
      |> secret_boss(s.user_id)
      |> then(&(&1 && Engine.cap_vitals(&1)))

    # nhân vật vừa tạo: gắn thông tin bang (chưa có) như lúc nạp từ database
    player =
      if player && old == nil,
        do: player |> with_guild(s.user_id) |> with_storage(s),
        else: player

    {player, notes} = checks(player)

    left_trade(s.user_id, old, player)

    s =
      if player != old do
        broadcast(s, player, origin)
        # đổi đồ, lên cấp, dắt thú khác: người cùng bản đồ thấy ngay
        if player && old && map_size(s.tabs) > 0 && World.info(player) != World.info(old),
          do: World.refresh(player, s.user_id)

        if player, do: save(s, player), else: delete(s)
      else
        s
      end

    Enum.each(notes, &notify(s, &1))
    track_guild(old, player, result)
    s = arm_auto(s)

    # câu được thú hiếm (Long Vương): ghi Bia Long Vương, đánh số, báo cả server
    {rare, result} = if is_map(result), do: Map.pop(result, :rare_pet), else: {nil, result}
    result = if rare && player, do: rare_pet(s, player, rare, result), else: result

    # ép đồ / ghép cánh thành công: báo cả server (không gửi kèm cho client). Bot không báo, trừ khi câu được Long
    # Vương (DECISIONS "Bot câu cá, bot try hard": hiếm, như người chơi thật)
    {announce, result} = if is_map(result), do: Map.pop(result, :announce), else: {nil, result}
    if announce && (!s[:bot] or rare != nil), do: HacLong.Chat.system(announce)
    if !s[:bot], do: Enum.each(anc_announce(old, player), &HacLong.Chat.system/1)

    reply({result, player}, s)
  end

  @doc """
  Vừa thắng trận (`old` đang đánh, `player` đã xong) và nhặt được đồ Thần: các dòng báo cả server (docs/FX_PLAN.md đợt 4,
  dải thông báo).
  """
  def anc_announce(
        %{battle: %{over: false}},
        %{battle: %{over: true, reward: %{gear_ids: ids}}} = p
      ) do
    for id <- ids,
        g = HacLong.Game.Gear.find(p, id),
        g[:anc],
        do: "✨ #{p.name} vừa nhặt được #{HacLong.Game.Gear.label(g)}!"
  end

  def anc_announce(_old, _player), do: []

  defp rare_pet(s, player, pet, result) do
    name = HacLong.Game.Data.pet(pet).name
    n = HacLong.RarePets.record!(s.user_id, player.name, pet)

    cond do
      pet == HacLong.Game.Kite.rules().bird.pet ->
        HacLong.SkyEvent.fly_away()

        Map.merge(result, %{
          msg: "#{result.msg} Bạn là #{name} Chủ thứ #{n}.",
          bird: true,
          announce: "🐦 #{player.name} đã cảm hóa #{name} ở Đồi Sáo Diều! #{name} Chủ thứ #{n}."
        })

      pet in HacLong.Game.DragonEgg.pets() ->
        # người đầu tiên của server có Hắc Long (thường hay Chân Thân): báo riêng (DECISIONS "… Hắc Long")
        first? =
          HacLong.Game.DragonEgg.pets()
          |> Enum.flat_map(&HacLong.RarePets.list/1)
          |> Enum.min_by(& &1.at, DateTime, fn -> nil end)
          |> then(&(&1 && &1.user_id == s.user_id))

        Map.merge(result, %{
          msg: "#{result.msg} Bạn là #{name} Chủ thứ #{n}.",
          hac: true,
          announce:
            if(first?,
              do:
                "🏆🐉 #{player.name} là người ĐẦU TIÊN của server thuần phục #{name}! Linh vật Con Rồng Cháu Tiên đã về.",
              else: "🐉 #{player.name} đã có #{name}! #{name} Chủ thứ #{n}."
            )
        })

      true ->
        HacLong.LakeEvent.dive()

        Map.merge(result, %{
          msg: "#{result.msg} Bạn là #{name} Chủ thứ #{n}.",
          dragon: true,
          announce:
            "🐉 #{player.name} đã câu được #{name} ở Biển Long Vương! #{name} Chủ thứ #{n}."
        })
    end
  end

  # Góp tiến độ nhiệm vụ bang (không chờ: ghi database ngoài tiến trình này).
  defp track_guild(old, %{guild: %{id: gid}} = new, result) when old != nil do
    events =
      %{
        "kill" => new.kills - old.kills,
        "fish" => (Map.get(new, :fish_caught) || 0) - (Map.get(old, :fish_caught) || 0),
        "gather" => if(is_map(result) and result[:gather], do: 1, else: 0),
        "boss" => if(zone_boss_win?(old, new), do: 1, else: 0)
      }
      |> Map.filter(fn {_, n} -> n > 0 end)

    if events != %{}, do: Task.start(fn -> GuildQuests.progress(gid, events) end)
    :ok
  end

  defp track_guild(_old, _new, _result), do: :ok

  defp zone_boss_win?(old, new) do
    b = new.battle

    b && b.over && b.result == "win" && b.monster.boss && !b.monster[:world] &&
      !b.monster[:pvp] && !(old.battle && old.battle.over)
  end

  # Thời tiết ảnh hưởng chỉ số (DECISIONS "Bản đồ đẹp hơn"): trận vừa bắt đầu ghi mức cộng của thời tiết bản đồ
  # (`battle.wx`, nil nếu không có / đánh người); Engine đọc lúc tính sát thương kỹ năng.
  # Chủ cực (DECISIONS "Tứ Cực: canh cực"): cùng lúc ghi buff hệ của cực (`battle.pb`), chỉ khi đánh quái.
  defp weather_battle(%{battle: %{} = b, pos: %{map: map}} = p, uid)
       when not is_map_key(b, :wx) do
    pvp = b[:live] != nil or (is_map(b[:monster]) and b.monster[:pvp] != nil)
    wx = if pvp, do: nil, else: Maps.get(map) |> then(&(&1 && HacLong.World.Weather.bonus(&1)))
    pb = if pvp, do: nil, else: HacLong.Poles.buff(uid)

    # hướng vừa đẩy lùi Tiên nhân: + kinh nghiệm khi đánh quái (DECISIONS "Tứ Cực: Tiên nhân")
    # bang giữ từ 3 cực: Tứ Tượng hội tụ (DECISIONS "Tứ Cực: Bang Tứ Tượng")
    px =
      if pvp,
        do: 0,
        else:
          HacLong.Poles.dir_xp(Maps.get(map)) +
            HacLong.Poles.guild_bonus(p[:guild] && p.guild[:id])

    %{p | battle: b |> Map.put(:wx, wx) |> Map.put(:pb, pb) |> Map.put(:px, px)}
  end

  defp weather_battle(p, _uid), do: p

  # Hạ trùm đêm Động Bí Ẩn (DECISIONS "Động Bí Ẩn"): thêm `RULES.secret.boss_items`, ghi Bia, báo cả server (một lần mỗi trận)
  defp secret_boss(%{battle: %{over: true, result: "win", monster: %{id: id}} = b} = p, uid) do
    r = HacLong.World.Secret.rules()

    if id == r.boss and not Map.get(b, :secret_paid, false) do
      # bản Thức Tỉnh: thêm vật phẩm (`RULES.awaken.bosses.secret.items`)
      items =
        if b.monster[:awakened],
          do:
            Map.merge(r.boss_items, HacLong.Game.Awaken.items("secret"), fn _k, a, b -> a + b end),
          else: r.boss_items

      p = Enum.reduce(items, p, fn {item, n}, p -> Engine.add_item(p, to_string(item), n) end)

      night = HacLong.World.Secret.night_of(DateTime.utc_now())
      HacLong.World.SecretRecords.record(uid, p.name, "boss", night)

      if not HacLong.Bots.bot?(uid),
        do: HacLong.Chat.system("⚔ #{p.name} đã hạ #{b.monster.name} trong Động Bí Ẩn!")

      put_in(p, [:battle, :secret_paid], true)
    else
      p
    end
  end

  defp secret_boss(p, _uid), do: p

  # Hướng dẫn người mới và thành tựu: tính lại sau mỗi thay đổi, trả về các thông báo mới.
  defp checks(player) do
    {player, tut} = Tutorial.check(player)
    {player, ach} = Achievements.check(player)
    {player, Enum.reject([tut, ach], &is_nil/1)}
  end

  # Thông báo riêng cho người chơi này (hiện ở mọi tab đang mở), vd. bước hướng dẫn mới.
  defp notify(_s, nil), do: :ok

  defp notify(s, text),
    do: Phoenix.PubSub.broadcast(HacLong.PubSub, topic(s.user_id), {:notice, text})

  # Đánh trùm thế giới: máu trùm là máu chung ở HacLong.WorldBoss. Trước lượt đánh lấy máu
  # mới nhất, sau lượt đánh báo sát thương vừa gây.
  @strikes ~w(attack skill potion mana flee)

  defp run(s, %{battle: %{over: false} = b} = p, %{"act" => act} = cmd) when act in @strikes do
    cond do
      b[:live] -> slay_strike(s, p, cmd)
      World.world_battle?(p) -> world_strike(s, p, cmd)
      key = b[:encounter][:shared] -> shared_strike(s, p, cmd, key)
      room = b[:encounter][:room] -> room_strike(s, p, cmd, room)
      true -> Commands.run(p, cmd)
    end
  end

  # Thách đấu (đấu trường): đối thủ là bản sao chỉ số dựng từ database.
  defp run(s, p, %{"act" => "pvp_challenge"} = cmd) do
    with nil <- p.battle && {:error, "Đang trong trận đấu."},
         true <- p.hp > 0 || {:error, "Bạn cần hồi máu trước."},
         {:ok, m, foe} <- Arena.challenge(s.user_id, cmd["uid"]) do
      {r, p2} = Engine.start_with_monster(p, 1, m)

      # đối thủ đánh như người thật (kỹ năng, thú cưng, buff), DECISIONS "Cân bằng đánh người"
      p2 =
        if p2.battle,
          do: put_in(p2.battle[:mirror], Engine.mirror(foe, Arena.opponent(p, s.user_id))),
          else: p2

      enc = %{pvp: m.pvp, hp: p.hp, gold: p.gold, deaths: p.deaths}

      # Đấu trường không hồi máu trước trận: ghi máu lúc vào để người chơi biết vì sao gục sớm
      start = %{
        text: "❤ Bạn vào trận với #{p2.hp} / #{Engine.derived(p2).maxHp} máu.",
        kind: "info"
      }

      p2 = if p2.battle, do: update_in(p2.battle.log, &(&1 ++ [start])), else: p2
      {Map.put(r, :msg, "Thách đấu #{m.name}!"), put_in(p2.battle[:encounter], enc)}
    else
      {:error, msg} -> {%{ok: false, msg: msg}, p}
    end
  end

  # Võ Đường (DECISIONS "Võ Đường: sân tập đánh thử"): đánh thử hình nhân / bao cát / bản sao mình; giữ bản nhân vật
  # trước trận (`encounter.pre`) để trả lại y nguyên khi xong (`battle_over`)
  # Võ Đường: Võ Sư ở Làng đưa vào phòng riêng (DECISIONS "Võ Đường: phòng riêng, luật đồ sát")
  defp run(s, p, %{"act" => "train_enter"}) do
    alias HacLong.Game.Training
    room = HacLong.World.Maps.get(Training.room())

    cond do
      p.battle != nil ->
        {%{ok: false, msg: "Đang trong trận đấu."}, p}

      p.level < Training.min_level() ->
        {%{ok: false, msg: "Võ Đường mở từ cấp #{Training.min_level()}."}, p}

      World.near_npc(p, ["training"]) == nil ->
        {%{ok: false, msg: "Hãy đến gặp Võ Sư ở Làng."}, p}

      true ->
        [x, y] = Training.rules().spawn
        p = World.warp(p, s.user_id, %{map: room.id, x: x, y: y})
        {%{ok: true, msg: "🥋 Vào #{room.name}: chạm vào hình nhân để đồ sát."}, p}
    end
  end

  defp run(s, p, %{"act" => "train_start"} = cmd) do
    alias HacLong.Game.Training

    foe = cmd["foe"]
    top = Training.max_k()

    k =
      if is_integer(cmd["k"]),
        do: min(max(cmd["k"], 0), top),
        else: min(Map.get(p, :rebirths) || 0, top)

    mode = if cmd["mode"] in Training.modes(), do: cmd["mode"], else: "typical"
    back = cmd["back"] != false

    cond do
      p.battle != nil ->
        {%{ok: false, msg: "Đang trong trận đấu."}, p}

      p.level < Training.min_level() ->
        {%{ok: false, msg: "Võ Đường mở từ cấp #{Training.min_level()}."}, p}

      p.pos.map != Training.room() ->
        {%{ok: false, msg: "Vào Võ Đường (gặp Võ Sư ở Làng) để đánh thử."}, p}

      foe == "custom" and Training.custom(s.user_id) == nil ->
        {%{ok: false, msg: "Quản trị chưa chọn nhân vật làm đối thủ."}, p}

      foe not in (Training.classes() ++ ["bag", "self", "custom"]) ->
        {%{ok: false, msg: "Chọn đối thủ."}, p}

      # hình nhân / bao cát đứng trong phòng: đánh trong tầm cánh (DECISIONS "Tầm đánh theo cánh")
      (at = Training.spot(foe)) && far?(p.pos, at, HacLong.Game.Gear.reach(p)) ->
        {%{ok: false, msg: "Lại gần hơn (trong #{HacLong.Game.Gear.reach(p)} ô) để đánh."}, p}

      true ->
        d = Engine.derived(p)
        pre = p
        pf = %{p | hp: d.maxHp} |> Map.put(:mp, d.maxMp)

        dummy =
          case foe do
            "bag" -> nil
            "self" -> %{p | name: "Bản Sao #{p.name}", battle: nil}
            "custom" -> Training.custom(s.user_id)
            cls -> Training.dummy(cls, k, mode)
          end

        m =
          if dummy,
            # mã người -1: client coi là đối thủ người (vẽ hình nhân vật, không phải hình quái)
            do:
              Arena.opponent(dummy, -1)
              # luật đồ sát: bảng hệ số lớp của đồ sát (`arena: false`), không phải của Đấu trường
              |> Map.merge(%{training: true, arena: false})
              |> then(&if(back, do: &1, else: Map.put(&1, :passive, true))),
            else: Training.bag(k)

        {r, p2} = Engine.start_with_monster(pf, 1, m)

        p2 =
          if p2.battle && dummy && back,
            # bản sao mình (hình nhân đánh vào) cũng luật đồ sát như bên kia, không phải bảng Đấu trường
            do:
              put_in(
                p2.battle[:mirror],
                Engine.mirror(dummy, Training.copy(pf, s.user_id))
              ),
            else: p2

        # `npc`: hình nhân đứng trong phòng (⚡ đánh nhanh ở lại bản đồ thì hiệu ứng bám vào đó)
        npc = Training.npc(foe)

        cfg = %{foe: foe, k: k, mode: mode, back: back, npc: npc}

        line = %{
          text:
            "🥋 Võ Đường: đấu thử với #{m.name}. Không mất gì, không được gì; xong trận mọi thứ trở lại như trước.",
          kind: "info"
        }

        p2 =
          if p2.battle,
            do:
              p2
              |> put_in([:battle, :encounter], %{training: cfg, pre: pre})
              |> update_in([:battle, :log], &(&1 ++ [line])),
            else: p2

        {Map.put(r, :msg, "Võ Đường: đấu với #{m.name}."), p2}
    end
  end

  # ---------- Tứ Cực (DECISIONS "Tứ Cực: canh cực") ----------
  defp run(s, p, %{"act" => "pole_view"}),
    do: {%{ok: true, poles: HacLong.Poles.view(s.user_id)}, p}

  defp run(_s, p, %{"act" => "pole_history", "dir" => dir}) when dir in ~w(dong nam tay bac),
    do: {%{ok: true, dir: dir, history: HacLong.Poles.history(dir)}, p}

  defp run(_s, p, %{"act" => "pole_charm"}) do
    r = HacLong.Poles.rules()

    cond do
      HacLong.Poles.dir_of_map(p.pos.map) == nil ->
        {%{ok: false, msg: "Phân Thân Phù bán ở Sứ Giả các cực."}, p}

      p.gold < r.charm_price ->
        {%{ok: false, msg: "Cần #{r.charm_price} vàng để mua Phân Thân Phù."}, p}

      true ->
        p = %{p | gold: p.gold - r.charm_price} |> Engine.add_item("phan_than_phu")
        {%{ok: true, msg: "Mua 1 Phân Thân Phù (−#{r.charm_price} vàng)."}, p}
    end
  end

  defp run(s, p, %{"act" => "pole_challenge"}) do
    alias HacLong.Game.Training
    alias HacLong.Poles

    dir = Poles.dir_of_map(p.pos.map)
    guard = dir && Enum.find(HacLong.World.Maps.get(p.pos.map).npcs, &(&1.role == "pole_guard"))

    cond do
      p.battle != nil ->
        {%{ok: false, msg: "Đang trong trận đấu."}, p}

      dir == nil ->
        {%{ok: false, msg: "Tới bản đồ cực để khiêu chiến."}, p}

      far?(p.pos, guard.at, max(HacLong.Game.Gear.reach(p), 1)) ->
        {%{ok: false, msg: "Lại gần Đài Canh hơn để khiêu chiến."}, p}

      Map.get(p.inv, "phan_than_phu", 0) < 1 ->
        {%{
           ok: false,
           msg: "Cần 1 Phân Thân Phù trong túi để khiêu chiến: gặp Sứ Giả cạnh đài canh để mua."
         }, p}

      true ->
        who = pole_who(s, p)

        case Poles.start(who, dir) do
          {:error, msg} ->
            {%{ok: false, msg: msg}, p}

          {:ok, foe} ->
            d = Engine.derived(p)
            pre = p
            pf = %{p | hp: d.maxHp} |> Map.put(:mp, d.maxMp)
            k = min(who.rebirths, Training.max_k_limit())

            dummy =
              case foe.kind do
                :beast ->
                  Training.dummy(foe.cls, k, Poles.rules().beast_mode)
                  |> Map.put(:name, foe.name)

                :holder ->
                  %{foe.snapshot | name: "Hình nhân " <> foe.name, battle: nil}
              end

            m =
              Arena.opponent(dummy, -1)
              |> Map.merge(%{training: true, arena: false, pole: dir})
              |> then(&if(foe.kind == :beast, do: Map.put(&1, :beast, foe.sprite), else: &1))

            {r, p2} = Engine.start_with_monster(pf, 1, m)

            p2 =
              if p2.battle,
                do:
                  put_in(p2.battle[:mirror], Engine.mirror(dummy, Training.copy(pf, s.user_id))),
                else: p2

            cfg = %{
              dir: dir,
              ref: foe.ref,
              kind: to_string(foe.kind),
              streak: foe.streak,
              npc: guard.id
            }

            name = Poles.info(dir).name

            line = %{
              text:
                "✦ #{name}: khiêu chiến #{m.name}. Máu đầy, luật đồ sát; xong trận mọi thứ trở lại như trước (trừ thưởng).",
              kind: "info"
            }

            p2 =
              if p2.battle,
                do:
                  p2
                  |> put_in([:battle, :encounter], %{pole: cfg, pre: pre})
                  |> update_in([:battle, :log], &(&1 ++ [line])),
                else: p2

            {Map.put(r, :msg, "#{name}: khiêu chiến #{m.name}."), p2}
        end
    end
  end

  defp run(s, p, %{"act" => "pole_reinforce"}) do
    dir = HacLong.Poles.held_by(s.user_id)

    cond do
      dir == nil ->
        {%{ok: false, msg: "Bạn không giữ cực nào."}, p}

      HacLong.Poles.dir_of_map(p.pos.map) != dir ->
        {%{ok: false, msg: "Tới cực của mình để gia cố."}, p}

      true ->
        pole_reply(HacLong.Poles.reinforce(s.user_id, p), p)
    end
  end

  # client chờ "Lượt của đối thủ" quá lâu: hỏi trận đồ sát còn không; mất ở Slay thì thoát trận (gỡ kẹt, không mất gì)
  defp run(s, %{battle: %{over: false, encounter: %{slay: _}} = b} = p, %{"act" => "slay_check"}) do
    if Slay.peek(s.user_id) == nil do
      log =
        Enum.take(
          b.log ++ [%{text: "Trận đồ sát đã kết thúc (gỡ kẹt, không mất gì).", kind: "info"}],
          -60
        )

      {%{ok: true},
       %{p | battle: Map.merge(b, %{over: true, result: "fled", log: log}), hp: max(p.hp, 1)}}
    else
      {%{ok: true}, p}
    end
  end

  defp run(_s, p, %{"act" => "slay_check"}), do: {%{ok: true}, p}

  # mượn sức hình nhân cực mình (DECISIONS "Tứ Cực: chủ cực mượn sức hình nhân"): lúc Tiên nhân xâm chiếm, ở bản đồ cực
  # bất kỳ (Sứ Giả), chủ cực tạm dùng toàn bộ chỉ số hình nhân; hết Tiên nhân / rời bản đồ cực thì tự trả
  defp run(s, p, %{"act" => "pole_borrow"}) do
    cond do
      p.battle != nil ->
        {%{ok: false, msg: "Đang trong trận."}, p}

      HacLong.Poles.dir_of_map(p.pos.map) == nil ->
        {%{ok: false, msg: "Tới bản đồ cực để mượn sức hình nhân."}, p}

      HacLong.Poles.tien_maps() == [] ->
        {%{ok: false, msg: "Chỉ mượn được sức hình nhân lúc Tiên nhân xâm chiếm."}, p}

      true ->
        case HacLong.Poles.snapshot_of(s.user_id) do
          {dir, %{} = snap} ->
            p2 = HacLong.Game.Effigy.borrow(p, snap, dir)

            {%{
               ok: true,
               msg:
                 "✦ Đang mượn sức hình nhân #{HacLong.Poles.info(dir).name} (cấp #{p2.level}, CS #{p2.rebirths}). Hết Tiên nhân hoặc rời bản đồ cực thì tự trả."
             }, p2}

          _ ->
            {%{ok: false, msg: "Chỉ chủ cực mới mượn được sức hình nhân cực mình."}, p}
        end
    end
  end

  defp run(_s, p, %{"act" => "pole_unborrow"}) do
    cond do
      not HacLong.Game.Effigy.on?(p) ->
        {%{ok: false, msg: "Bạn không mượn sức hình nhân."}, p}

      p.battle != nil ->
        {%{ok: false, msg: "Đang trong trận."}, p}

      true ->
        {%{ok: true, msg: "✦ Đã trả sức hình nhân, nhân vật về như cũ."},
         HacLong.Game.Effigy.real(p)}
    end
  end

  defp run(s, p, %{"act" => "pole_refresh"}) do
    dir = HacLong.Poles.held_by(s.user_id)

    if dir && HacLong.Poles.dir_of_map(p.pos.map) == dir,
      do: pole_reply(HacLong.Poles.refresh(s.user_id, p), p),
      else: {%{ok: false, msg: "Tới cực của mình để cập nhật hình nhân."}, p}
  end

  defp run(s, p, %{"act" => "pole_motto", "text" => t}),
    do: pole_reply(HacLong.Poles.motto(s.user_id, t), p)

  defp run(s, p, %{"act" => "pole_leave"}), do: pole_reply(HacLong.Poles.leave(s.user_id), p)

  defp run(s, p, %{"act" => "pole_deputy", "name" => n}),
    do: pole_reply(HacLong.Poles.deputy(s.user_id, n), p)

  # Đổi Cực Ấn ở Sứ Giả (DECISIONS "Tứ Cực: Cực Ấn riêng từng cực"): dùng Cực Ấn của cực đang đứng; ấn thần thú chỉ ở cực
  # của nó, Ấn Tứ Tượng (đủ 4 ấn) và ngọc ở cả 4 cực; ngọc (`stack`) đổi nhiều lần, `n` món mỗi lần
  defp run(_s, p, %{"act" => "pole_shop", "id" => id} = c) do
    r = HacLong.Poles.rules()
    dir = HacLong.Poles.dir_of_map(p.pos.map)
    row = Enum.find(r.shop, &(&1.id == id))
    n = if row && row[:stack] && is_integer(c["n"]), do: max(1, min(c["n"], 99)), else: 1
    cid = dir && HacLong.Poles.cuc_id(dir)
    have = if cid, do: Map.get(p.inv, cid, 0), else: 0
    item = HacLong.Game.Data.item(id)

    cond do
      dir == nil ->
        {%{ok: false, msg: "Đổi Cực Ấn ở Sứ Giả các cực."}, p}

      row == nil or (row[:pole] != nil and row[:pole] != dir) ->
        {%{ok: false, msg: "Sứ Giả #{HacLong.Poles.info(dir).name} không đổi món này."}, p}

      !row[:stack] and Map.get(p.inv, id, 0) > 0 ->
        {%{ok: false, msg: "Bạn đã có #{item.name}."}, p}

      Enum.any?(row[:needs] || [], &(Map.get(p.inv, &1, 0) < 1)) ->
        {%{
           ok: false,
           msg:
             "Cần đủ bốn Ấn Thanh Long, Chu Tước, Bạch Hổ, Huyền Vũ trong túi (mỗi ấn đổi ở cực của nó)."
         }, p}

      have < row.cost * n ->
        {%{
           ok: false,
           msg: "Cần #{row.cost * n} #{HacLong.Game.Data.item(cid).name} (đang có #{have})."
         }, p}

      true ->
        p = p |> Engine.take_item(cid, row.cost * n) |> Engine.add_item(id, n)
        {p, note} = HacLong.Game.Achievements.check(p)

        msg =
          "Đổi #{row.cost * n} #{HacLong.Game.Data.item(cid).name} lấy #{if n > 1, do: "#{n} ", else: ""}#{item.name}." <>
            if(note, do: " " <> note, else: "")

        {%{ok: true, msg: msg}, p}
    end
  end

  # Cực Ấn cũ (chung, trước khi tách) → Cực Ấn của cực đang đứng, 1:1, hết số đang có
  defp run(_s, p, %{"act" => "pole_convert"}) do
    dir = HacLong.Poles.dir_of_map(p.pos.map)
    old = Map.get(p.inv, "cuc_an", 0)

    cond do
      dir == nil ->
        {%{ok: false, msg: "Đổi Cực Ấn cũ ở Sứ Giả các cực."}, p}

      old < 1 ->
        {%{ok: false, msg: "Không có Cực Ấn cũ."}, p}

      true ->
        cid = HacLong.Poles.cuc_id(dir)
        p = p |> Engine.take_item("cuc_an", old) |> Engine.add_item(cid, old)

        {%{ok: true, msg: "Đổi #{old} Cực Ấn cũ lấy #{old} #{HacLong.Game.Data.item(cid).name}."},
         p}
    end
  end

  # Bia Động Bí Ẩn: người tìm ra động đầu tiên mỗi đêm, người hạ Thạch Long Ẩn, mới trước
  defp run(_s, p, %{"act" => "secret_board"}),
    do: {%{ok: true, board: HacLong.World.SecretRecords.recent(30)}, p}

  # Bia Long Vương / Bia Chim Lạc / Bia Hắc Long: người đã có thú hiếm đó, sớm trước
  defp run(_s, p, %{"act" => act}) when act in ["dragon_board", "bird_board", "hac_board"] do
    pets =
      case act do
        "dragon_board" -> [HacLong.Game.Fishing.dragon().pet]
        "bird_board" -> [HacLong.Game.Kite.rules().bird.pet]
        "hac_board" -> HacLong.Game.DragonEgg.pets()
      end

    board =
      pets
      |> Enum.flat_map(&HacLong.RarePets.list/1)
      |> Enum.sort_by(& &1.at, DateTime)
      |> Enum.with_index(1)
      |> Enum.map(fn {r, i} -> %{r | n: i} end)
      |> Enum.map(&%{n: &1.n, name: &1.name, at: Date.to_iso8601(DateTime.to_date(&1.at))})

    {%{ok: true, board: board}, p}
  end

  # Quảng Trường Quỷ / Lâu Đài Máu / Kalima: vào phòng đánh chung (HacLong.EventRoom)
  defp run(s, p, %{"act" => act}) when act in ["ds_enter", "bc_enter", "kal_enter"] do
    Commands.at_npc(p, ["tower"], "Người Gác Tháp ở Làng", fn _ ->
      HacLong.EventRoom.enter(act, p, s.user_id)
    end)
  end

  defp run(_s, p, cmd), do: Commands.run(p, cmd)

  # Đồ sát: chỉ ra đòn ở lượt của mình; máu hai bên lấy từ HacLong.Slay.
  defp slay_strike(s, p, %{"act" => act} = cmd) do
    uid = s.user_id

    case Slay.peek(uid) do
      nil ->
        b = p.battle
        log = Enum.take(b.log ++ [%{text: "Trận đồ sát đã kết thúc.", kind: "info"}], -60)
        {%{ok: true}, %{p | battle: %{b | over: true, result: "fled", log: log}}}

      %{mine: false} ->
        {%{ok: false, msg: "Chưa tới lượt bạn."}, p}

      _f when act == "flee" ->
        Slay.flee(uid)
        {%{ok: true, msg: "Bạn bỏ chạy: tính như gục ngã."}, p}

      f ->
        slay_turn(uid, p, f, cmd)
    end
  end

  @slay_pad 10_000_000

  # Một lượt đồ sát (DECISIONS "Đồ sát: hiệu ứng chéo"): trạng thái trận của mình lấy từ Slay (đối thủ có thể đã
  # đặt choáng / suy yếu / độc, đã làm vỡ khiên của mình…); bản sao đối thủ né theo buff của họ; sát thương mình gây
  # đi qua thủ thế / khiên / bất tử / thú / Long Vương của đối thủ; hiệu ứng mình đặt lên bản sao chuyển sang họ.
  # Chạy với nhật ký trống để biết đúng những dòng lượt này rồi gửi sang đối thủ.
  defp slay_turn(uid, p, f, cmd) do
    old_log = p.battle.log

    # máu bản sao đệm thêm `@slay_pad` trong lượt: Engine chặn máu ở 0, cần đủ sát thương (cả phần lố) để trừ phần
    # đỡ đòn của đối thủ trước rồi mới biết họ còn sống không
    p =
      %{p | hp: f.hp}
      |> put_in([:battle, :monster, :hp], f.foe_hp + @slay_pad)
      |> put_in([:battle, :log], [])
      |> Engine.pvp_put_fx(f[:fx])

    foe = f[:foe_char] && Engine.pvp_victim(f.foe_char, f[:foe_fx], f.foe_hp)
    p = if foe, do: Engine.pvp_aim(p, foe), else: p
    stunned? = Engine.stunned?(p)
    p = Engine.pvp_turn_start(p)

    ran =
      if p.hp <= 0,
        do: {%{ok: true}, p},
        else: Commands.run(p, Map.delete(cmd, "auto"))

    case ran do
      {%{ok: false} = r, _} ->
        {r, slay_undo(p, f, old_log)}

      {r, p2} ->
        # nhật ký lượt này gửi sang đối thủ nguyên dòng (tên, chiêu, sát thương, máu còn lại) để họ thấy chi tiết như
        # mình; lấy sau `slay_hit` (sát thương / máu còn lại thật), bỏ các dòng góc nhìn của họ mà `slay_hit` thêm vào
        n = length(p2.battle.log)
        {p2, foe2} = slay_hit(p2, foe, f.foe_hp, f[:first] == true)
        lines = Enum.take(p2.battle.log, n)
        foe_lines = if foe2, do: foe2.battle.log, else: []
        p2 = put_in(p2.battle.log, Enum.take(old_log ++ p2.battle.log, -60))

        extra = %{
          fx: Engine.pvp_fx(p2),
          foe_fx: foe2 && Engine.pvp_fx(foe2),
          foe_lines: foe_lines
        }

        auto? = cmd["auto"] == true and not stunned?

        case Slay.acted(uid, p2.hp, p2.battle.monster.hp, auto?, lines, extra) do
          {:ok, v} ->
            enc = %{p2.battle.encounter | mine: v.mine, until: v.until}
            {r, put_in(p2.battle.encounter, enc)}

          {:error, msg} ->
            {%{ok: false, msg: msg}, slay_undo(p, f, old_log)}
        end
    end
  end

  defp slay_undo(p, f, old_log) do
    %{p | hp: f.hp}
    |> put_in([:battle, :monster, :hp], f.foe_hp)
    |> put_in([:battle, :log], old_log)
  end

  # sát thương lượt này vào đối thủ đi qua phần đỡ đòn của họ; hiệu ứng lên bản sao chuyển sang họ.
  # Dòng của đối thủ (khiên đỡ, bất tử…) ghi ở trận của họ (góc nhìn họ) và ở trận mình (đổi góc nhìn).
  @first_strike HacLong.Game.Data.rules().slay[:first_strike_mult] || 1

  defp slay_hit(p2, nil, foe_hp, _first?) do
    raw = foe_hp + @slay_pad - p2.battle.monster.hp
    hp = max(0, foe_hp - raw)
    {p2 |> fix_slay_log(raw, raw, hp, false) |> put_in([:battle, :monster, :hp], hp), nil}
  end

  # `first?`: lượt đầu của người tấn công, sát thương × `RULES.slay.first_strike_mult` (đòn mở màn)
  defp slay_hit(p2, foe, foe_hp, first?) do
    raw = foe_hp + @slay_pad - p2.battle.monster.hp
    opening? = first? and raw > 0 and @first_strike < 1
    raw = if opening?, do: round(raw * @first_strike), else: raw
    {p2, debuffs} = Engine.pvp_take_debuffs(p2)
    {foe2, real} = Engine.pvp_defend(foe, raw)
    foe2 = Engine.pvp_receive(foe2, debuffs)
    name = p2.battle.monster.name

    foe2 =
      if opening?,
        do:
          Engine.add_log(
            foe2,
            "⚔ Đòn mở màn: sát thương ×#{@first_strike} (bạn kịp phòng bị).",
            "info"
          ),
        else: foe2

    foe2 =
      if raw > 0 and real < raw,
        do:
          Engine.add_log(
            foe2,
            "🛡 Bạn chỉ mất #{real} máu (thủ thế / khiên / thú che chắn).",
            "good"
          ),
        else: foe2

    # đòn mở màn ghi ngay trong dòng đánh của mình (`fix_slay_log`), không thêm dòng riêng
    mine =
      foe2.battle.log
      |> Enum.reject(&String.starts_with?(&1.text, "⚔ Đòn mở màn"))
      |> Enum.map(&BattleText.mirror(&1.text, name, p2.name))

    # nhật ký lượt này của mình: máu còn lại thật của đối thủ (máy tính trận cộng tạm `@slay_pad`) và sát thương thật
    # (sau đòn mở màn, thủ thế / khiên của họ) thay số tạm
    p2 = fix_slay_log(p2, raw, real, max(foe2.hp, 0), opening?)

    p2 =
      p2
      |> put_in([:battle, :monster, :hp], max(foe2.hp, 0))
      |> update_in([:battle, :log], &(&1 ++ Enum.map(mine, fn t -> %{text: t, kind: "info"} end)))

    {p2, foe2}
  end

  defp fix_slay_log(p2, raw, real, left, opening?) do
    log =
      Enum.map(p2.battle.log, fn
        %{left: l} = e when is_integer(l) and l > div(@slay_pad, 2) -> %{e | left: left}
        e -> e
      end)

    # dòng đòn đánh cuối cùng của mình có sát thương (lượt này)
    idx =
      log
      |> Enum.with_index()
      |> Enum.filter(fn {e, _} -> e[:who] == "me" and e[:dmg] end)
      |> List.last()

    note = "đòn mở màn ×#{@first_strike}"

    log =
      case idx do
        {%{dmg: d} = e, i} when raw > 0 and (real != d or opening?) ->
          text = String.replace(e.text, "gây #{d} sát thương", "gây #{real} sát thương")

          e =
            if opening?,
              do: %{
                e
                | note: if(e[:note], do: "#{e.note}; #{note}", else: note),
                  text: String.replace_suffix(text, ".", " (#{note}).")
              },
              else: %{e | text: text}

          List.replace_at(log, i, %{e | dmg: real})

        _ ->
          log
      end

    put_in(p2, [:battle, :log], log)
  end

  defp world_strike(s, p, cmd) do
    case WorldBoss.hp() do
      nil ->
        {%{ok: true}, end_world_battle(p, "fled", "#{WorldBoss.name()} đã rời khỏi Tế Đàn.")}

      hp ->
        p = put_in(p.battle.monster.hp, hp)
        {result, p2} = Commands.run(p, cmd)
        dealt = if p2.battle, do: hp - p2.battle.monster.hp, else: 0

        case dealt > 0 && WorldBoss.hit(s.user_id, p.name, dealt) do
          false ->
            {result, p2}

          {:alive, left} ->
            {result, put_in(p2.battle.monster.hp, left)}

          :killed ->
            p2 = put_in(p2.battle.monster.hp, 0)

            # người khác vừa đánh trước nên máu chung hết sớm hơn máu mình thấy
            if p2.battle.over,
              do: {result, p2},
              else:
                {%{ok: true, result: "win"},
                 end_world_battle(p2, "win", "🏆 #{WorldBoss.name()} gục ngã dưới đòn của bạn!")}

          :gone ->
            {%{ok: true},
             end_world_battle(p2, "win", "#{WorldBoss.name()} đã bị người khác hạ gục.")}
        end
    end
  end

  # Trận đánh chung với tổ đội: máu quái ở HacLong.Party, thưởng chia theo số người.
  defp shared_strike(s, p, cmd, key) do
    case Party.fight(key) do
      # không có tổ đội hoặc mọi người khác đã rời: đánh như thường
      nil ->
        Commands.run(p, cmd)

      f ->
        p =
          p
          |> put_in([:battle, :monster, :hp], f.hp)
          |> put_in([:battle, :monster, :maxHp], f.max)
          |> shared_reward(f)

        {result, p2} = Commands.run(p, cmd)
        dealt = if p2.battle, do: f.hp - p2.battle.monster.hp, else: 0

        case dealt > 0 && Party.hit(key, s.user_id, dealt) do
          false ->
            {result, p2}

          {:alive, left} ->
            {result, put_in(p2.battle.monster.hp, left)}

          {:killed, _n} ->
            if p2.battle.over, do: {result, p2}, else: shared_win(p2)

          # đồng đội vừa hạ trước
          :gone ->
            shared_win(p2)
        end
    end
  end

  # Đánh quái phòng sự kiện: máu quái ở HacLong.EventRoom. Phần thưởng trận của người hạ theo phần sát thương mình gây
  # (đặt sẵn trước đòn, đòn không hạ thì trả lại); người khác hạ trước thì đợi tin `{:room_kill, ...}` của phòng.
  defp room_strike(s, p, cmd, room) do
    enc = p.battle.encounter
    mid = enc.tower

    case HacLong.EventRoom.fight(room, mid, s.user_id) do
      nil ->
        {%{ok: true}, p}

      f ->
        share = min(1.0, (f.mine + f.hp) / max(f.max, 1))

        p =
          p
          |> put_in([:battle, :monster, :hp], f.hp)
          |> put_in([:battle, :monster, :maxHp], f.max)
          |> put_in([:battle, :monster, :xp], round(enc.base_xp * share))
          |> put_in([:battle, :monster, :gold], round(enc.base_gold * share))

        {result, p2} = Commands.run(p, cmd)
        dealt = if p2.battle, do: f.hp - p2.battle.monster.hp, else: 0

        case dealt > 0 && HacLong.EventRoom.hit(room, s.user_id, mid, dealt) do
          false ->
            {result, room_base(p2)}

          {:alive, left} ->
            {result, p2 |> put_in([:battle, :monster, :hp], left) |> room_base()}

          {:killed, k} ->
            enc2 = Map.merge(p2.battle.encounter, %{killed: true, pts: k.pts, role: k.role})
            enc2 = if k[:end], do: Map.put(enc2, :end, k[:end]), else: enc2
            p2 = put_in(p2.battle.encounter, enc2)
            if p2.battle.over, do: {result, p2}, else: shared_win(p2)

          :gone ->
            {%{ok: true}, p}
        end
    end
  end

  # đòn chưa hạ quái: phần thưởng trận về như cũ (trận còn dài, phần sát thương còn đổi)
  defp room_base(%{battle: %{over: false, encounter: enc}} = p) do
    p
    |> put_in([:battle, :monster, :xp], enc.base_xp)
    |> put_in([:battle, :monster, :gold], enc.base_gold)
  end

  defp room_base(p), do: p

  defp shared_win(p) do
    {r, p} = Engine.finish_win(p)
    {Map.put(r, :result, "win"), p}
  end

  # thưởng mỗi người = thưởng gốc × `RULES.party.share_bonus` / số người (một người thì giữ nguyên)
  defp shared_reward(p, %{n: n, xp: xp, gold: gold}) when n > 1 do
    # hệ số quản trị chỉnh được (DECISIONS "Kiểu đánh chung", kiểu tổ đội)
    k = HacLong.FightStyles.get("party.share_bonus") / n

    p
    |> put_in([:battle, :monster, :xp], round(xp * k))
    |> put_in([:battle, :monster, :gold], round(gold * k))
  end

  defp shared_reward(p, _), do: p

  defp end_world_battle(%{battle: %{over: false}} = p, result, text) do
    b = p.battle
    b = if result == "win", do: put_in(b.monster.hp, 0), else: b
    entry = %{text: text, kind: if(result == "win", do: "win", else: "info")}
    %{p | battle: %{b | over: true, result: result, log: Enum.take(b.log ++ [entry], -60)}}
  end

  defp end_world_battle(p, _result, _text), do: p

  @impl true
  def handle_info({:DOWN, ref, :process, _pid, _}, s) do
    s = %{s | tabs: Map.delete(s.tabs, ref)}

    if map_size(s.tabs) == 0 do
      World.leave(s.player, s.user_id)
      # tự đánh chỉ chạy khi online: đóng hết tab là tắt
      s = auto_off(s, nil)

      # rớt mạng / đóng hết tab: hẹn rời tổ đội, hủy giao dịch đang dính
      HacLong.Party.away(s.user_id)
      uid = s.user_id
      Task.start(fn -> HacLong.Trade.cancel(uid) end)
      Characters.put_reason("MOVE")
      {:noreply, flush(s), @idle_timeout}
    else
      {:noreply, s}
    end
  end

  # Nhịp tự đánh (Phase 4): hỏi `AutoHunt` lệnh tiếp theo rồi chạy như lệnh client gửi (cùng giới hạn tốc độ).
  def handle_info(:auto_tick, s) do
    s = %{s | auto_timer: nil}

    cond do
      # ⚡ Đánh nhanh (DECISIONS "Đánh nhanh theo combo"): trận với quái người chơi tự chọn, server đánh theo combo
      not AutoHunt.on?(s.player) and s.held == nil and map_size(s.tabs) > 0 and
          QuickFight.active?(s.player) ->
        try do
          {:noreply, quick_step(s), timeout(s)}
        rescue
          e ->
            {:reply, _, s, t} =
              crash_unstick(e, __STACKTRACE__, {:command, %{"act" => "quick"}, nil}, s)

            {:noreply, s, t}
        end

      not AutoHunt.on?(s.player) ->
        {:noreply, s, timeout(s)}

      map_size(s.tabs) == 0 ->
        {:noreply, auto_off(s, nil), timeout(s)}

      # giao dịch đang giữ Session: chờ nhịp sau
      s.held != nil ->
        {:noreply, arm_auto(s, AutoHunt.delay(s.player, nil)), timeout(s)}

      true ->
        {:noreply, auto_step(s), timeout(s)}
    end
  end

  def handle_info(:tower_wander, s) do
    s = %{s | tower_timer: nil}
    p = s.player

    s =
      with %{pos: %{map: "tower", x: x, y: y}, tower: %{} = t, battle: nil} <- p,
           nil <- s.held,
           t2 when t2 != t <- Tower.wander(t, {x, y}) do
        p = %{p | tower: t2}
        broadcast(s, p, nil)
        s |> Map.put(:player, p) |> mark_dirty()
      else
        _ -> s
      end

    {:noreply, arm_tower(s), timeout(s)}
  end

  def handle_info(:flush, s) do
    Characters.put_reason("MOVE")
    {:noreply, flush(%{s | flush_timer: nil}), timeout(s)}
  end

  # giao dịch giữ quá lâu (tiến trình giao dịch chết giữa chừng): tự nhả, không đổi gì
  def handle_info({:hold_expired, ref}, %{held: {ref, _}} = s) do
    Logger.warning("Session #{s.user_id}: giao dịch giữ quá #{@hold_ms} ms, tự nhả")
    s = %{s | held: nil}
    s = if s.dirty, do: mark_dirty(s), else: s
    {:noreply, replay(s), timeout(s)}
  end

  def handle_info({:hold_expired, _ref}, s), do: {:noreply, s, timeout(s)}

  def handle_info(:timeout, %{held: nil} = s) do
    if map_size(s.tabs) == 0, do: {:stop, :normal, flush(s)}, else: {:noreply, s}
  end

  def handle_info(:timeout, s), do: {:noreply, s}

  def handle_info({:EXIT, _pid, _reason}, s), do: {:noreply, s, timeout(s)}

  @impl true
  def terminate(_reason, s) do
    Characters.put_reason("MOVE")
    flush(s)
  end

  # ---------- Nội bộ ----------

  defp retry_cast(msg, s) do
    Process.send_after(self(), {:"$gen_cast", msg}, 200)
    {:noreply, s, timeout(s)}
  end

  # "Thao tác quá nhanh" không ghi nhớ: gửi lại cùng mã sau đó vẫn chạy được.
  defp remember_rid(s, _rid, %{ok: false, msg: "Thao tác quá nhanh."}), do: s

  defp remember_rid(s, rid, result) do
    order = :queue.in(rid, s.rid_order)

    if :queue.len(order) > @rid_memory do
      {{:value, old}, order} = :queue.out(order)
      %{s | rids: s.rids |> Map.delete(old) |> Map.put(rid, result), rid_order: order}
    else
      %{s | rids: Map.put(s.rids, rid, result), rid_order: order}
    end
  end

  defp reply(value, s), do: {:reply, value, arm_tower(s), timeout(s)}

  # đang ở tầng riêng (`tower`) và có tab mở: hẹn nhịp cho quái tầng đi lang thang (như `:wander_ms` của bản đồ chung)
  # phòng sự kiện chung: quái đứng yên (vị trí quái là của phòng, không của từng người)
  defp arm_tower(%{player: %{tower: %{room: _}}} = s), do: s

  defp arm_tower(%{tower_timer: nil, player: %{pos: %{map: "tower"}, tower: %{}}} = s)
       when map_size(s.tabs) > 0 do
    case Application.get_env(:hac_long, :wander_ms) do
      ms when is_integer(ms) -> %{s | tower_timer: Process.send_after(self(), :tower_wander, ms)}
      _ -> s
    end
  end

  defp arm_tower(s), do: s

  # ---------- Tự đánh (Phase 4) ----------

  defp auto_step(s) do
    p = s.player

    case AutoHunt.decide(p, auto_snapshot(p)) do
      {:stop, why} ->
        auto_off(s, why)

      :wait ->
        arm_auto(s, AutoHunt.delay(p, nil))

      {:cmd, cmd} ->
        {reason, ref} = save_reason({:command, cmd, :auto})
        Characters.put_reason(reason, ref)

        # `:busy`: lệnh đang chạy không tự hẹn nhịp (hẹn ngay dưới đây theo lệnh vừa gửi)
        {:reply, _value, s, _t} =
          handle({:command, cmd, :auto}, nil, fresh(%{s | auto_timer: :busy}))

        arm_auto(%{s | auto_timer: nil}, AutoHunt.delay(s.player, cmd))
    end
  end

  defp quick_step(s) do
    cmd = QuickFight.decide(s.player)
    {reason, ref} = save_reason({:command, cmd, :auto})
    Characters.put_reason(reason, ref)

    {:reply, _value, s, _t} =
      handle({:command, cmd, :auto}, nil, fresh(%{s | auto_timer: :busy}))

    arm_auto(%{s | auto_timer: nil}, QuickFight.tick_ms(s.player))
  end

  defp auto_snapshot(%{pos: %{map: id}}),
    do: if(AutoHunt.map_ok?(id), do: MapServer.snapshot(id))

  # hẹn nhịp tự đánh tiếp theo (nếu đang bật, còn tab và chưa hẹn)
  defp arm_auto(s, ms \\ nil)

  defp arm_auto(%{auto_timer: nil, player: p} = s, ms) when map_size(s.tabs) > 0 do
    cond do
      AutoHunt.on?(p) ->
        %{s | auto_timer: Process.send_after(self(), :auto_tick, ms || AutoHunt.delay(p, nil))}

      QuickFight.active?(p) ->
        %{s | auto_timer: Process.send_after(self(), :auto_tick, ms || QuickFight.tick_ms(p))}

      true ->
        s
    end
  end

  defp arm_auto(s, _ms), do: s

  defp auto_off(s, why) do
    if AutoHunt.on?(s.player) do
      if is_reference(s.auto_timer), do: Process.cancel_timer(s.auto_timer)
      p = AutoHunt.stop(s.player)
      s = %{s | player: p, auto_timer: nil}
      broadcast(s, p, nil)
      notify(s, why)
      s
    else
      s
    end
  end

  # B-19: mở lại game khi đã bị loại khỏi Hỗn Chiến Thành (đóng tab là bị loại) thì về Làng
  defp cc_back(%{player: %{pos: %{map: map}, battle: nil} = p, tabs: tabs} = s)
       when map_size(tabs) == 0 do
    out? =
      (HacLong.ChaosCastle.map?(map) and not HacLong.ChaosCastle.alive?(s.user_id)) or
        map == HacLong.Slay.duel_map() or
        (map == HacLong.CastleSiege.map_id() and not HacLong.CastleSiege.fighting?())

    # Động Bí Ẩn đã đóng (vào lại game lúc trời sáng): ra cổng Đền Cổ
    secret_out? =
      Maps.get(map) && Maps.get(map).secret != nil and not HacLong.World.Secret.open?()

    cond do
      out? ->
        save(s, %{p | pos: World.village_spawn()})

      secret_out? ->
        e = HacLong.World.Secret.rules().exit
        save(s, %{p | pos: %{map: e.map, x: e.x, y: e.y}})

      true ->
        s
    end
  end

  defp cc_back(s), do: s

  # Còn tab đang mở thì không tự tắt (nhân vật vẫn đứng trên bản đồ).
  defp timeout(%{tabs: tabs}) when map_size(tabs) > 0, do: :infinity
  defp timeout(_), do: @idle_timeout

  defp run_move(%{player: nil} = s, _cmd), do: {%{ok: false, msg: "Chưa có nhân vật."}, s.player}

  # Phase 15a: bảng chọn bản đồ (tốn vàng, nhật ký vàng TRAVEL)
  defp run_move(s, %{"act" => "travel"} = cmd) do
    Characters.put_reason("TRAVEL", cmd["to"])
    World.travel(s.player, s.user_id, cmd["to"])
  end

  # B-19: vào Hỗn Chiến Thành (đổi bản đồ như dịch chuyển)
  defp run_move(s, %{"act" => "cc_enter"}), do: HacLong.ChaosCastle.enter(s.player, s.user_id)
  # B-22: vào Công Thành Chiến
  defp run_move(s, %{"act" => "cs_enter"}), do: HacLong.CastleSiege.enter(s.player, s.user_id)

  # đánh quái từ xa trong tầm cánh (DECISIONS "Tầm đánh theo cánh")
  defp run_move(s, %{"act" => "engage"} = cmd),
    do: World.engage(s.player, s.user_id, cmd["x"], cmd["y"], cmd["confirm"] == true)

  defp run_move(s, cmd),
    do: World.move(s.player, s.user_id, cmd["dir"], cmd["confirm"] == true)

  # Quảng Trường Quỷ vừa kết thúc (`DevilSquare.finish/3` đặt `ds_result`): ghi bảng xếp hạng ngày
  defp ds_record(%{ds_result: %{score: score}} = player, s) do
    HacLong.DevilSquareBoard.record(Daily.today(), s.user_id, player.name, score)
    Map.delete(player, :ds_result)
  end

  defp ds_record(player, _s), do: player

  defp after_command(s, old, player, cmd) do
    cond do
      # trận vừa kết thúc: cập nhật quái trên bản đồ, gục ngã thì về Nhà
      player && old && old.battle && not old.battle.over && player.battle && player.battle.over ->
        battle_over(s, old, player)

      # Phase 13: máu quái đang đánh trên bản đồ chung, mọi người cùng bản đồ thấy như nhau
      player && player.battle && match?(%{map: _, mid: _}, player.battle[:encounter]) ->
        %{map: map_id, mid: mid} = player.battle.encounter
        m = player.battle.monster
        MapServer.hp(map_id, mid, round(max(m.hp, 0) * 100 / max(m.maxHp, 1)))
        player

      cmd["act"] == "create" and player && old == nil ->
        if map_size(s.tabs) > 0, do: World.enter(player, s.user_id)
        player

      # vừa vào tháp: rời bản đồ Làng (người khác không thấy mình nữa)
      old && player && player.pos.map == Tower.map_id() && old.pos.map != Tower.map_id() ->
        World.leave(old, s.user_id)
        player

      cmd["act"] == "reset" and old && player == nil ->
        World.leave(old, s.user_id)
        player

      true ->
        player
    end
  end

  # Bị đồ sát giữa trận đánh quái: trận đó kết thúc như bỏ chạy (quái nhả ra, giữ máu; đồng đội đánh tiếp),
  # không mất gì. Đang ở bảng kết quả (trận đã xong) thì chỉ đóng bảng.
  # DECISIONS "Đồ sát: gỡ kẹt khi chốt trận lỗi": lúc nạp nhân vật, trận đồ sát / đấu trực tiếp không còn ở Slay → kết thúc
  # như bỏ chạy, không mất gì
  defp stale_slay(%{battle: %{over: false, encounter: %{slay: _}} = b} = p, uid) do
    if Slay.peek(uid) == nil do
      log =
        Enum.take(
          (b[:log] || []) ++
            [%{text: "Trận đồ sát đã kết thúc (gỡ kẹt, không mất gì).", kind: "info"}],
          -60
        )

      %{p | battle: Map.merge(b, %{over: true, result: "fled", log: log}), hp: max(p.hp, 1)}
    else
      p
    end
  catch
    :exit, _ -> p
  end

  defp stale_slay(p, _uid), do: p

  defp interrupt_battle(%{battle: %{over: false} = b} = p, uid) do
    p
    |> Map.put(:battle, %{b | over: true, result: "fled"})
    |> World.finish_encounter(uid)
    |> Map.put(:battle, nil)
  end

  defp interrupt_battle(p, _uid), do: Map.put(p, :battle, nil)

  # chiến bang sau trận đấu trường: thắng thành viên bang địch thì ghi điểm; đánh người bang địch mà không được điểm
  # thì nói lý do. Trả phần chữ nối vào dòng kết quả ("" nếu hai người không thuộc hai bang đang chiến nhau).
  defp war_note(won?, uid, target) do
    alias HacLong.GuildWars

    cond do
      won? ->
        case GuildWars.record(uid, target) do
          {:ok, _} ->
            " ⚔ Chiến bang: bang bạn +1 điểm."

          {:error, :limit} ->
            " ⚔ Chiến bang: không tính điểm (đã thắng người này #{GuildWars.rules().same_target_max} lần)."

          _ ->
            ""
        end

      GuildWars.war_between(uid, target) ->
        " ⚔ Chiến bang: không tính điểm (chỉ thắng mới được điểm)."

      true ->
        ""
    end
  end

  defp far?(%{x: x, y: y}, {nx, ny}, reach), do: max(abs(nx - x), abs(ny - y)) > reach

  defp pole_reply({:ok, msg}, p), do: {%{ok: true, msg: msg}, p}
  defp pole_reply({:error, msg}, p), do: {%{ok: false, msg: msg}, p}

  defp pole_who(s, p) do
    %{
      uid: s.user_id,
      account: HacLong.Accounts.account_id(s.user_id),
      bot: HacLong.Bots.bot?(s.user_id),
      name: p.name,
      rebirths: Map.get(p, :rebirths) || 0,
      wing: HacLong.Game.Gear.wing_tier(p)
    }
  end

  # Tứ Cực xong (DECISIONS "Tứ Cực: canh cực"): như Võ Đường trả lại nhân vật trước trận, rồi cộng thưởng khiêu chiến; đoạt
  # cực thì Phân Thân Phù cháy thành hình nhân (trừ 1 lá)
  defp battle_over(s, _old, %{battle: %{encounter: %{pole: cfg, pre: pre}} = b}) do
    who = pole_who(s, pre)
    r = HacLong.Poles.finish(who, cfg.dir, cfg.ref, b.result, pre)
    reward = r[:reward] || %{gold: 0, items: %{}}

    pre =
      Enum.reduce(reward.items || %{}, %{pre | gold: pre.gold + (reward.gold || 0)}, fn {id, n},
                                                                                        acc ->
        Engine.add_item(acc, id, n)
      end)

    pre = if r[:seized], do: Engine.take_item(pre, "phan_than_phu"), else: pre

    got =
      [if((reward.gold || 0) > 0, do: "+#{reward.gold} vàng")] ++
        Enum.map(reward.items || %{}, fn {id, n} -> "+#{n} #{HacLong.Game.Data.item(id).name}" end)

    got = got |> Enum.reject(&is_nil/1) |> Enum.join(", ")
    text = String.trim("#{r.msg} #{if got != "", do: "(#{got})", else: ""}")

    b = %{
      b
      | reward: %{xp: 0, gold: reward.gold || 0, items: [], levels: 0},
        log:
          Enum.take(
            b.log ++ [%{text: text, kind: if(b.result == "win", do: "win", else: "info")}],
            -60
          )
    }

    b =
      Map.put(b, :encounter, %{
        pole: Map.merge(cfg, %{msg: r.msg, seized: r[:seized] == true, got: got})
      })

    %{pre | battle: b}
  end

  # Võ Đường xong: trả lại nhân vật trước trận (máu, MP, bình, vàng, thông thạo, sổ quái…), chỉ giữ trận đã xong kèm
  # bảng kết quả (DECISIONS "Võ Đường: sân tập đánh thử")
  defp battle_over(_s, _old, %{battle: %{encounter: %{training: cfg, pre: pre}} = b}) do
    rep = HacLong.Game.Training.report(b)

    word =
      case b.result do
        "win" -> "Thắng"
        "lose" -> "Thua"
        _ -> "Dừng"
      end

    text =
      "🥋 #{word} sau #{rep.turns} lượt · gây #{rep.dealt} sát thương (#{rep.per_turn} / lượt, đòn lớn nhất #{rep.best}) · " <>
        "nhận #{rep.taken} · quái trượt #{rep.foe_miss}/#{rep.foe_swings}. Mọi thứ đã trở lại như trước trận."

    b = %{
      b
      | reward: %{xp: 0, gold: 0, items: [], levels: 0},
        log: Enum.take(b.log ++ [%{text: text, kind: "win"}], -60)
    }

    b = Map.put(b, :encounter, %{training: cfg, report: rep})
    %{pre | battle: b}
  end

  # Trận đấu trường xong: đổi điểm. Thua (gục ngã) tính như chết thường: mất vàng, về Nhà
  # (Engine đã trừ vàng/máu); bỏ chạy thì máu, vàng như trước trận.
  defp battle_over(s, _old, %{battle: %{encounter: %{pvp: target} = enc} = b} = player) do
    r = Arena.finish(s.user_id, target, b.result)
    # chiến bang: thắng thành viên bang địch thì ghi điểm cho bang
    war = war_note(r.won, s.user_id, target)

    player =
      cond do
        r.won ->
          %{player | gold: player.gold + r.gold}

        b.result == "lose" ->
          World.leave(player, s.user_id)
          %{player | pos: HacLong.World.Maps.home_spawn()}

        true ->
          %{player | hp: max(1, enc.hp), gold: enc.gold, deaths: enc.deaths}
      end

    sign = fn d -> if d >= 0, do: "+#{d}", else: "#{d}" end

    text =
      if r.won,
        do: "🏟 Thắng! Điểm đấu trường #{sign.(r.delta)}, thưởng #{r.gold} vàng." <> war,
        else:
          if(b.result == "lose",
            do: "🏟 Thua trận đấu trường (điểm #{sign.(r.delta)}).",
            else: "🏟 Bỏ chạy khỏi đấu trường (điểm #{sign.(r.delta)}). Không mất vàng."
          ) <> war

    reward = %{xp: 0, gold: r.gold, items: [], levels: 0}

    player = %{
      player
      | battle: %{b | reward: reward, log: Enum.take(b.log ++ [%{text: text, kind: "win"}], -60)}
    }

    Phoenix.PubSub.broadcast(
      HacLong.PubSub,
      topic(target),
      {:notice,
       if(r.won,
         do:
           "🏟 #{player.name} thách đấu bạn ở đấu trường và thắng (điểm của bạn #{sign.(r.their_delta)}).",
         else:
           "🏟 #{player.name} thách đấu bạn ở đấu trường và thua (điểm của bạn #{sign.(r.their_delta)})."
       )}
    )

    player
  end

  # Trận vừa kết thúc: cập nhật quái trên bản đồ, gục ngã thì về Nhà, tính nhiệm vụ...
  defp battle_over(s, old, player) do
    player =
      player
      |> Tower.keep_hp()
      |> room_after_battle(s.user_id)
      |> World.finish_encounter(s.user_id)

    # lần đầu hạ Hắc Long: ghi lại thời điểm cho bảng xếp hạng
    player =
      if player.victory and not old.victory,
        do: Map.put(player, :victory_at, DateTime.truncate(DateTime.utc_now(), :second)),
        else: player

    if player.battle.result == "win" do
      player
      |> guild_xp()
      |> Quests.on_kill(player.battle.monster.id)
      |> Daily.on_kill(player.battle.monster.id, player.battle.zone, player.pos.map)
    else
      player
    end
  end

  # trận với quái phòng sự kiện (HacLong.EventRoom) hay quái tháp riêng
  defp room_after_battle(%{tower: %{room: _}} = p, uid),
    do: HacLong.EventRoom.after_battle(p, uid)

  defp room_after_battle(p, _uid), do: Tower.after_battle(p)

  # Bang từ cấp 2: thêm kinh nghiệm mỗi trận thắng.
  defp guild_xp(%{guild: %{level: lv}} = p) when lv > 1 do
    bonus = round(p.battle.monster.xp * Guilds.xp_bonus(lv))

    if bonus > 0 do
      {_levels, p} = Engine.gain_xp(p, bonus)
      log = p.battle.log ++ [%{text: "Bang hội: +#{bonus} kinh nghiệm.", kind: "good"}]
      put_in(p.battle.log, Enum.take(log, -60))
    else
      p
    end
  end

  defp guild_xp(p), do: p

  # Xô token: mỗi `every_ms` hồi một lượt, tối đa `burst` lượt.
  defp take(s, key, every_ms, burst) do
    {tokens, at} = Map.fetch!(s, key)
    t = now()
    tokens = min(burst, tokens + (t - at) / every_ms)

    if tokens >= 1,
      do: {:ok, Map.put(s, key, {tokens - 1, t})},
      else: :too_fast
  end

  defp now, do: System.monotonic_time(:millisecond)

  defp broadcast(s, player, origin) do
    Phoenix.PubSub.broadcast(HacLong.PubSub, topic(s.user_id), {:player, player, origin})
  end

  # giao dịch trực tiếp tự hủy khi đổi bản đồ hoặc vào trận (Phase 5, E5); chạy riêng vì Trade
  # có thể đang giữ Session này
  defp left_trade(uid, %{pos: %{map: m}} = old, %{pos: %{map: m2}} = new)
       when m != m2 or (old.battle == nil and new.battle != nil) do
    why = if m != m2, do: "đã rời bản đồ", else: "đã vào trận đánh"
    Task.start(fn -> HacLong.Trade.left(uid, why) end)
  end

  defp left_trade(_uid, _old, _new), do: :ok

  # đồ rơi lúc túi đồ hiếm đầy (`Gear.add/2`): gửi Hộp thư cùng transaction với lần ghi nhân vật
  # chuyển nhân vật sang ô `pos`: đang ở bảng kết quả / trận đã xong vẫn được (chỉ đóng bảng); trận đang đánh kết thúc
  # như bỏ chạy; rời tháp / phòng sự kiện
  defp relocate(s, pos) do
    old = s.player

    # đang đồ sát / đấu trực tiếp: báo trận kết thúc như bỏ chạy (không thì đối thủ chờ mãi một trận không còn ai đánh);
    # trận chốt ở tiến trình riêng sau khi lệnh này xong
    if HacLong.Slay.slaying?(old), do: HacLong.Slay.flee(s.user_id)
    room = get_in(old, [:tower, :room])
    if room, do: HacLong.EventRoom.leave(room, s.user_id)

    p =
      old
      |> interrupt_battle(s.user_id)
      |> Map.put(:tower, nil)
      |> Map.put(:pos, pos)

    if map_size(s.tabs) > 0 do
      World.leave(old, s.user_id)
      World.enter(p, s.user_id)
    end

    s = save(s, p)
    broadcast(s, p, nil)
    {old, p, s}
  end

  # lệnh Thủ Kho đổi thùng chung: ghi thùng và nhân vật cùng transaction. Đồ vào thùng: nhân vật trước (nhật ký `out`
  # rồi `in`); đồ ra khỏi thùng: thùng trước.
  defp save(s, %{storage_dirty: true} = player) do
    p = Map.delete(player, :storage_dirty)
    old = (s.player && s.player[:storage]) || AccountStorage.empty()

    {:ok, _} =
      HacLong.Repo.transaction(fn ->
        if AccountStorage.added?(old, p.storage) do
          Characters.save!(s.user_id, p)
          AccountStorage.write!(s.account, p.storage)
        else
          AccountStorage.write!(s.account, p.storage)
          Characters.save!(s.user_id, p)
        end
      end)

    cancel_flush(%{s | player: p, dirty: false})
  end

  defp save(s, %{mail_out: [_ | _]} = player) do
    {:ok, player} =
      HacLong.Repo.transaction(fn ->
        player = Mailbox.send_overflow(s.user_id, player)
        Characters.save!(s.user_id, player)
        player
      end)

    cancel_flush(%{s | player: player, dirty: false})
  end

  defp save(s, player) do
    World.sync_duel(s.player, player, s.user_id)
    Characters.save!(s.user_id, player)
    cancel_flush(%{s | player: player, dirty: false})
  end

  defp delete(s) do
    Characters.delete!(s.user_id)
    cancel_flush(%{s | player: nil, dirty: false})
  end

  defp mark_dirty(%{player: %{mail_out: [_ | _]} = p} = s), do: save(s, p)

  defp mark_dirty(%{flush_timer: nil} = s),
    do: %{s | dirty: true, flush_timer: Process.send_after(self(), :flush, @flush_ms)}

  defp mark_dirty(s), do: %{s | dirty: true}

  defp cancel_flush(%{flush_timer: nil} = s), do: s

  defp cancel_flush(s) do
    Process.cancel_timer(s.flush_timer)
    %{s | flush_timer: nil}
  end

  # đang bị giao dịch giữ: không ghi (giao dịch sẽ ghi nhân vật mới), để sau khi nhả
  defp flush(%{held: {_, _}} = s), do: s
  defp flush(%{dirty: true, player: p} = s) when p != nil, do: save(s, p)
  defp flush(s), do: s
end
