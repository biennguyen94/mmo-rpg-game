defmodule HacLong.BauCua.Room do
  @moduledoc """
  Một bàn Bầu Cua Tôm Cá là một tiến trình (DECISIONS "Bầu Cua Tôm Cá").

  - Chủ bàn là nhà cái. Bàn `:gold` (cược vàng, chỉ người thật) hoặc `:fun` (xu ảo `fun_start` mỗi người, có máy chơi).
  - Vòng (anh yêu cầu 2026-11-21, như bầu cua thật): `:idle` → nhà cái bấm Lắc → `:rolling` (`roll_ms`, hột úp dưới bát,
    chưa ai biết) → `:betting` (đặt cược rồi bấm Sẵn sàng; hết `bet_ms` thì cả bàn tự sẵn sàng, chốt cược) → cả bàn sẵn sàng
    thì nhà cái bấm Mở bát (quá `open_ms` mà chưa bấm thì tự mở, tránh nhà cái treo máy) → `:result` (trả tiền) → nhà cái
    bấm Lắc ván mới.
  - Nhà cái (= chủ bàn): `:fixed` hoặc `:rotate` (mở bát xong chuyển cái cho người thật kế tiếp theo thứ tự ngồi). Giữa hai
    ván nhà cái mời người khác làm cái ("bán cái"); người đó đồng ý mới đổi (cái cố định).
  - Đặt cược: chip trong `chips` / `fun_chips`; mỗi người mỗi ô trong `cell_min`..`cell_max` (`fun_cell_*`); phải đủ vàng / xu cho tiền mình
    đặt; nhà cái phải đủ cho 3 × tổng ô bị đặt nhiều nhất (`Game.max_liability/1`). Bàn vàng trả một lần mỗi ván
    (`HacLong.TienLen.Gold.settle/3`, ref `BAUCUA`).
  - Rời bàn giữa lúc đặt: tiền đặt của mình bị bỏ (chưa mất gì). Nhà cái rời trước khi mở bát: bỏ ván, chờ nhà cái mới lắc.
  - Đẩy `{:bc_updated, id}` sau mỗi thay đổi, `{:bc_fx, id, payload}` cho hiệu ứng (chip bay, kết quả).
  """
  use GenServer, restart: :temporary
  require Logger

  alias HacLong.BauCua.Game
  alias HacLong.TienLen.Gold

  @registry HacLong.BauCua.Registry
  @sup HacLong.BauCua.RoomSupervisor

  defp cfg, do: HacLong.Game.Data.rules().baucua

  # ---------- API ----------

  def open(opts) do
    cond do
      DynamicSupervisor.count_children(@sup).active >= cfg().max_rooms ->
        {:error, "Đã quá nhiều bàn, thử lại sau."}

      true ->
        id =
          Keyword.get_lazy(opts, :id, fn ->
            :crypto.strong_rand_bytes(3) |> Base.encode32(padding: false) |> binary_part(0, 5)
          end)

        case DynamicSupervisor.start_child(@sup, {__MODULE__, Keyword.put(opts, :id, id)}) do
          {:ok, _} -> {:ok, id}
          err -> err
        end
    end
  end

  @doc false
  def start_link(opts),
    do: GenServer.start_link(__MODULE__, opts, name: {:via, Registry, {@registry, opts[:id]}})

  def topic(id), do: "bc:" <> id
  def lobby_topic, do: "bc:lobby"

  def whereis(id) do
    case Registry.lookup(@registry, id) do
      [{pid, _}] -> if Process.alive?(pid), do: pid
      [] -> nil
    end
  end

  def list do
    for {_, pid, _, _} <- DynamicSupervisor.which_children(@sup),
        is_pid(pid),
        s = safe(pid, :summary),
        s,
        not s.private,
        do: s
  end

  def room_of(uid) do
    Enum.find_value(DynamicSupervisor.which_children(@sup), fn {_, pid, _, _} ->
      safe(pid, {:seated?, uid})
    end)
  end

  defp safe(pid, msg) do
    GenServer.call(pid, msg, 1000)
  catch
    :exit, _ -> nil
  end

  def join(id, uid, name), do: call(id, {:join, uid, name, self()})
  def leave(id, uid), do: call(id, {:leave, uid})
  def bet(id, uid, sym, amount), do: call(id, {:bet, uid, sym, amount})
  def clear_bets(id, uid), do: call(id, {:clear, uid})
  @doc "Nhà cái lắc (bắt đầu ván; lúc chờ hoặc sau khi mở bát)."
  def roll(id, uid), do: call(id, {:roll, uid})
  @doc "Nhà con đặt xong: sẵn sàng (không đặt / bỏ cược được nữa)."
  def ready(id, uid), do: call(id, {:ready, uid})
  @doc "Nhà cái mở bát khi cả bàn đã sẵn sàng."
  def open_bowl(id, uid), do: call(id, {:open, uid})
  @doc "Nhà cái đổi cách làm cái: `:rotate` | `:fixed` (giữa hai ván)."
  def set_mode(id, uid, mode), do: call(id, {:dealer_mode, uid, mode})
  @doc "Nhà cái mời `target` làm cái (bán cái); `answer/3` để nhận / từ chối."
  def propose(id, uid, target), do: call(id, {:propose, uid, target})
  def answer(id, uid, yes?), do: call(id, {:answer, uid, yes?})
  def add_bot(id, uid), do: call(id, {:add_bot, uid})
  def remove_bot(id, uid, bot), do: call(id, {:remove_bot, uid, bot})
  def refill(id, uid), do: call(id, {:refill, uid})
  def view(id, uid), do: call(id, {:view, uid})
  @doc "Quản trị xem ẩn: 3 hột dưới bát lúc đang lắc / đặt cược (nil khi chưa lắc hoặc đã mở)."
  def peek(id), do: call(id, :peek)
  def admin_close(id), do: call(id, :admin_close)

  defp call(id, msg) do
    case whereis(id) do
      nil -> {:error, "Không tìm thấy bàn."}
      pid -> GenServer.call(pid, msg)
    end
  catch
    :exit, _ -> {:error, "Không tìm thấy bàn."}
  end

  # ---------- tiến trình ----------

  @impl true
  def init(opts) do
    st = %{
      id: opts[:id],
      mode: if(opts[:mode] == :gold, do: :gold, else: :fun),
      private: Keyword.get(opts, :private, false),
      host: nil,
      seats: [],
      bets: %{},
      fun: %{},
      phase: :idle,
      dealer_mode: if(opts[:dealer_mode] == :rotate, do: :rotate, else: :fixed),
      proposal: nil,
      ready: MapSet.new(),
      locked: false,
      deadline: nil,
      timer: nil,
      dice: nil,
      nets: %{},
      round: 0,
      history: [],
      bot_n: 0,
      seeds: Keyword.get(opts, :seeds, []),
      bet_ms: Keyword.get(opts, :bet_ms, cfg().bet_ms),
      roll_ms: Keyword.get(opts, :roll_ms, cfg().roll_ms),
      open_ms: Keyword.get(opts, :open_ms, cfg().open_ms),
      bot_ms: Keyword.get(opts, :bot_ms, cfg().bot_ms),
      dc_ms: Keyword.get(opts, :disconnect_ms, cfg().disconnect_ms),
      dc: %{},
      born: System.system_time(:millisecond),
      note: nil
    }

    Process.send_after(self(), :empty_check, st.dc_ms)
    {:ok, st}
  end

  @impl true
  def handle_call(:summary, _from, st) do
    host = Enum.find(st.seats, &(&1.id == st.host))

    {:reply,
     %{
       id: st.id,
       private: st.private,
       mode: st.mode,
       players: length(st.seats),
       max: cfg().max_seats,
       host_name: host && host.name
     }, st}
  end

  def handle_call({:seated?, uid}, _from, st), do: {:reply, if(seated?(st, uid), do: st.id), st}

  def handle_call({:join, uid, name, pid}, _from, st) do
    cond do
      seated?(st, uid) ->
        Process.monitor(pid)
        st = update_seat(st, uid, &%{&1 | connected: true, pids: [pid | &1.pids]})
        {:reply, :ok, changed(%{st | dc: Map.delete(st.dc, uid)})}

      length(st.seats) >= cfg().max_seats ->
        {:reply, {:error, "Bàn đã đủ người."}, st}

      true ->
        Process.monitor(pid)
        seat = %{id: uid, name: name, bot: false, connected: true, pids: [pid]}
        st = %{st | seats: st.seats ++ [seat], fun: Map.put_new(st.fun, uid, cfg().fun_start)}
        st = if st.host == nil, do: %{st | host: uid}, else: st
        {:reply, :ok, changed(st, true)}
    end
  end

  def handle_call({:leave, uid}, _from, st), do: {:reply, :ok, remove_seat(st, uid)}

  def handle_call({:bet, uid, sym, amount}, _from, st) do
    case place(st, uid, sym, amount) do
      {:ok, st} -> {:reply, :ok, st}
      err -> {:reply, err, st}
    end
  end

  def handle_call({:clear, uid}, _from, st) do
    if st.phase == :betting and not st.locked and not MapSet.member?(st.ready, uid) and
         Map.has_key?(st.bets, uid),
       do: {:reply, :ok, changed(%{st | bets: Map.delete(st.bets, uid)})},
       else: {:reply, {:error, "Không có tiền đặt để bỏ."}, st}
  end

  def handle_call({:roll, uid}, _from, st) do
    cond do
      uid != st.host -> {:reply, {:error, "Chỉ nhà cái lắc."}, st}
      st.phase not in [:idle, :result] -> {:reply, {:error, "Ván này chưa mở bát."}, st}
      true -> {:reply, :ok, start_roll(st)}
    end
  end

  def handle_call({:dealer_mode, uid, mode}, _from, st) do
    cond do
      uid != st.host ->
        {:reply, {:error, "Chỉ nhà cái đổi cách làm cái."}, st}

      st.phase not in [:idle, :result] ->
        {:reply, {:error, "Đổi sau khi mở bát."}, st}

      mode in [:rotate, :fixed] ->
        note = if mode == :rotate, do: "Nhà cái xoay vòng mỗi ván.", else: "Nhà cái cố định."
        {:reply, :ok, changed(%{st | dealer_mode: mode, note: note})}

      true ->
        {:reply, {:error, "Không hợp lệ."}, st}
    end
  end

  def handle_call({:propose, uid, target}, _from, st) do
    seat = Enum.find(st.seats, &(&1.id == target))

    cond do
      uid != st.host ->
        {:reply, {:error, "Chỉ nhà cái mời người khác làm cái."}, st}

      st.phase not in [:idle, :result] ->
        {:reply, {:error, "Mời sau khi mở bát."}, st}

      seat == nil or target == uid ->
        {:reply, {:error, "Người này không ngồi bàn."}, st}

      seat.bot ->
        {:reply, {:error, "Máy không làm cái được."}, st}

      true ->
        {:reply, :ok,
         changed(%{
           st
           | proposal: %{to: target, from: uid},
             note: "Đang chờ #{seat.name} đồng ý làm cái."
         })}
    end
  end

  def handle_call({:answer, uid, yes?}, _from, st) do
    case st.proposal do
      %{to: ^uid} ->
        name = name_of(st, uid)

        st =
          if yes? and st.phase in [:idle, :result],
            do: %{
              st
              | host: uid,
                dealer_mode: :fixed,
                proposal: nil,
                note: "#{name} nhận làm nhà cái."
            },
            else: %{st | proposal: nil, note: "#{name} không nhận làm cái."}

        {:reply, :ok, changed(st, true)}

      _ ->
        {:reply, {:error, "Không có lời mời nào cho bạn."}, st}
    end
  end

  def handle_call({:ready, uid}, _from, st) do
    cond do
      uid == st.host -> {:reply, {:error, "Nhà cái không cần sẵn sàng."}, st}
      not seated?(st, uid) -> {:reply, {:error, "Bạn chưa ngồi bàn này."}, st}
      st.phase != :betting or st.locked -> {:reply, {:error, "Chưa tới lúc đặt cược."}, st}
      true -> {:reply, :ok, mark_ready(st, uid)}
    end
  end

  def handle_call({:open, uid}, _from, st) do
    cond do
      uid != st.host -> {:reply, {:error, "Chỉ nhà cái mở bát."}, st}
      st.phase != :betting -> {:reply, {:error, "Chưa tới lúc mở bát."}, st}
      not all_ready?(st) -> {:reply, {:error, "Chờ mọi người sẵn sàng."}, st}
      true -> {:reply, :ok, reveal(st)}
    end
  end

  def handle_call({:add_bot, uid}, _from, st) do
    cond do
      uid != st.host ->
        {:reply, {:error, "Chỉ chủ bàn thêm máy."}, st}

      st.mode != :fun ->
        {:reply, {:error, "Máy chơi chỉ ở bàn chơi vui."}, st}

      length(st.seats) >= cfg().max_seats ->
        {:reply, {:error, "Bàn đã đủ người."}, st}

      true ->
        n = st.bot_n + 1

        names = [
          "Bà Tư bán cá",
          "Chú Ba xe ôm",
          "Cô Út",
          "Ông Sáu",
          "Thằng Tí",
          "Bà Năm",
          "Anh Hai",
          "Chị Bảy"
        ]

        id = "bot:#{n}"

        bot = %{
          id: id,
          name: Enum.at(names, rem(n - 1, length(names))) <> " 🤖",
          bot: true,
          connected: true,
          pids: []
        }

        st = %{st | seats: st.seats ++ [bot], bot_n: n, fun: Map.put(st.fun, id, cfg().fun_start)}
        {:reply, :ok, changed(schedule_bots(st), true)}
    end
  end

  def handle_call({:remove_bot, uid, bot}, _from, st) do
    if uid == st.host and is_binary(bot) and String.starts_with?(bot, "bot:"),
      do: {:reply, :ok, remove_seat(st, bot)},
      else: {:reply, {:error, "Không bỏ được."}, st}
  end

  # chơi vui hết xu: xin lại xu đầu (giữa hai lần lắc)
  def handle_call({:refill, uid}, _from, st) do
    if st.mode == :fun and seated?(st, uid) and
         Map.get(st.fun, uid, 0) < Enum.min(cfg().fun_chips),
       do:
         {:reply, :ok,
          changed(%{
            st
            | fun: Map.put(st.fun, uid, cfg().fun_start),
              note: "#{name_of(st, uid)} xin thêm xu."
          })},
       else: {:reply, {:error, "Còn xu thì chơi tiếp nha."}, st}
  end

  def handle_call({:view, uid}, _from, st), do: {:reply, render(st, uid), st}

  def handle_call(:peek, _from, st),
    do: {:reply, if(st.phase in [:rolling, :betting], do: st.dice), st}

  def handle_call(:admin_close, _from, st) do
    Phoenix.PubSub.broadcast(HacLong.PubSub, topic(st.id), {:bc_closed, st.id})
    lobby()
    {:stop, :normal, :ok, st}
  end

  @impl true
  # lắc xong: mở cược, đồng hồ bet_ms
  def handle_info(:bet_open, st) do
    if st.phase == :rolling,
      do:
        {:noreply,
         %{st | phase: :betting} |> arm(:bet_over, st.bet_ms) |> schedule_bots() |> changed()},
      else: {:noreply, st}
  end

  # hết giờ: ai chưa bấm cũng tự sẵn sàng, chốt cược
  def handle_info(:bet_over, st) do
    if st.phase == :betting and not st.locked,
      do: {:noreply, st |> lock() |> changed()},
      else: {:noreply, st}
  end

  # cả bàn sẵn sàng mà nhà cái chưa mở bát sau open_ms: tự mở
  def handle_info(:auto_open, st) do
    if st.phase == :betting and st.locked, do: {:noreply, reveal(st)}, else: {:noreply, st}
  end

  def handle_info({:bot_ready, id}, st) do
    if st.phase == :betting and not st.locked and seated?(st, id),
      do: {:noreply, mark_ready(st, id)},
      else: {:noreply, st}
  end

  def handle_info({:say, id, text}, st) do
    say(st, id, text)
    {:noreply, st}
  end

  def handle_info({:bot_bet, id}, st) do
    if st.phase == :betting and not st.locked and seated?(st, id) do
      chips = cfg().fun_chips
      bal = Map.get(st.fun, id, 0) - (st.bets |> Map.get(id, %{}) |> Map.values() |> Enum.sum())

      amt =
        chips
        |> Enum.filter(&(&1 <= bal))
        |> Enum.take(3)
        |> then(&if(&1 == [], do: nil, else: Enum.random(&1)))

      case amt && place(st, id, Enum.random(Game.symbols()), amt) do
        {:ok, st} ->
          if :rand.uniform(4) == 1, do: say(st, id, HacLong.TienLen.Tet.bot_say(:bet, :bc))
          {:noreply, st}

        _ ->
          {:noreply, st}
      end
    else
      {:noreply, st}
    end
  end

  def handle_info({:DOWN, _ref, :process, pid, _}, st) do
    case Enum.find(st.seats, &(pid in &1.pids)) do
      nil ->
        {:noreply, st}

      seat ->
        pids = List.delete(seat.pids, pid)
        st = update_seat(st, seat.id, &%{&1 | pids: pids, connected: pids != []})

        if pids == [] do
          ref = Process.send_after(self(), {:gone, seat.id}, st.dc_ms)
          {:noreply, changed(%{st | dc: Map.put(st.dc, seat.id, ref)})}
        else
          {:noreply, st}
        end
    end
  end

  def handle_info({:gone, uid}, st) do
    if Map.has_key?(st.dc, uid),
      do: {:noreply, remove_seat(%{st | dc: Map.delete(st.dc, uid)}, uid)},
      else: {:noreply, st}
  end

  def handle_info(:empty_check, st) do
    if Enum.any?(st.seats, &(not &1.bot)), do: {:noreply, st}, else: {:stop, :normal, st}
  end

  def handle_info(_, st), do: {:noreply, st}

  # ---------- vòng chơi ----------

  defp mark_ready(st, uid) do
    st = %{st | ready: MapSet.put(st.ready, uid)}
    if players_ready?(st), do: st |> lock() |> changed(), else: changed(st)
  end

  defp players_ready?(st),
    do: Enum.all?(st.seats, &(&1.id == st.host or MapSet.member?(st.ready, &1.id)))

  defp all_ready?(st), do: st.locked or players_ready?(st)

  defp lock(st), do: %{st | locked: true} |> arm(:auto_open, st.open_ms)

  defp place(st, uid, sym, amount) do
    c = cfg()

    {chips, cmin, cmax} =
      if st.mode == :gold,
        do: {c.chips, c.cell_min, c.cell_max},
        else: {c.fun_chips, c.fun_cell_min, c.fun_cell_max}

    mine = Map.get(st.bets, uid, %{})
    total = mine |> Map.values() |> Enum.sum()
    cell = Map.get(mine, sym, 0) + amount

    cond do
      st.phase != :betting ->
        {:error, "Chờ nhà cái lắc xong rồi đặt."}

      st.locked ->
        {:error, "Đã chốt cược, chờ nhà cái mở bát."}

      MapSet.member?(st.ready, uid) ->
        {:error, "Bạn đã sẵn sàng, không đặt thêm được."}

      not seated?(st, uid) ->
        {:error, "Bạn chưa ngồi bàn này."}

      uid == st.host ->
        {:error, "Nhà cái không đặt cược."}

      sym not in Game.symbols() ->
        {:error, "Ô không hợp lệ."}

      amount not in chips ->
        {:error, "Chip không hợp lệ."}

      cell > cmax or cell < cmin ->
        {:error, "Mỗi ô đặt từ #{cmin} đến #{cmax}."}

      balance(st, uid) < total + amount ->
        {:error, if(st.mode == :gold, do: "Không đủ vàng.", else: "Hết xu rồi.")}

      dealer_short?(st, uid, sym, amount) ->
        {:error,
         "Nhà cái không đủ #{if st.mode == :gold, do: "vàng", else: "xu"} để nhận thêm cược ô này."}

      true ->
        bets = Map.put(st.bets, uid, Map.update(mine, sym, amount, &(&1 + amount)))
        st = %{st | bets: bets}
        fx(st, %{kind: "bet", uid: uid, sym: sym, amount: amount})
        {:ok, changed(st)}
    end
  end

  defp balance(%{mode: :fun} = st, uid), do: Map.get(st.fun, uid, 0)
  defp balance(_st, uid) when is_integer(uid), do: Map.get(Gold.balances([uid]), uid, 0)
  defp balance(_st, _uid), do: 0

  defp dealer_short?(st, uid, sym, amount) do
    bets =
      Map.update(
        st.bets,
        uid,
        %{sym => amount},
        &Map.update(&1, sym, amount, fn a -> a + amount end)
      )

    balance(st, st.host) < Game.max_liability(bets)
  end

  defp start_roll(st) do
    {seed, seeds} =
      case st.seeds do
        [s | rest] -> {s, rest}
        [] -> {:erlang.unique_integer([:positive]) + System.system_time(:microsecond), []}
      end

    dice = Game.roll(seed)

    st = %{
      st
      | phase: :rolling,
        dice: dice,
        seeds: seeds,
        round: st.round + 1,
        note: nil,
        bets: %{},
        nets: %{},
        ready: MapSet.new(),
        locked: false,
        proposal: nil
    }

    fx(st, %{kind: "shake"})
    st |> arm(:bet_open, st.roll_ms) |> changed()
  end

  defp reveal(st) do
    nets = Map.new(st.bets, fn {uid, b} -> {uid, Game.net(b, st.dice)} end)
    dealer_net = -Enum.sum(Map.values(nets))
    st = %{st | phase: :result, nets: Map.put(nets, st.host, dealer_net)}
    st = settle(st, nets)
    record(st)
    hist = Enum.take([st.dice | st.history], cfg().history)
    st = %{st | history: hist}

    fx(st, %{
      kind: "result",
      dice: st.dice,
      nets: Map.to_list(st.nets) |> Enum.map(fn {k, v} -> [k, v] end)
    })

    for s <- st.seats, s.bot, n = nets[s.id], n != nil and n != 0, :rand.uniform(2) == 1 do
      Process.send_after(
        self(),
        {:say, s.id, HacLong.TienLen.Tet.bot_say(if(n > 0, do: :win, else: :lose), :bc)},
        900
      )
    end

    if st.timer, do: Process.cancel_timer(st.timer)
    st = %{st | timer: nil, deadline: nil}

    # cái xoay vòng: mở bát xong chuyển cái cho người thật kế tiếp
    case st.dealer_mode == :rotate && next_dealer(st) do
      nd when nd not in [nil, false] and nd != st.host ->
        %{st | host: nd, note: "Ván tới: #{name_of(st, nd)} làm cái."} |> changed(true)

      _ ->
        changed(st)
    end
  end

  defp settle(%{mode: :fun} = st, nets) do
    fun =
      Enum.reduce(nets, st.fun, fn {uid, n}, f ->
        f |> Map.update(uid, n, &max(0, &1 + n)) |> Map.update(st.host, -n, &max(0, &1 - n))
      end)

    %{st | fun: fun}
  end

  defp settle(st, nets) do
    debts =
      for {uid, n} <- nets, n != 0, is_integer(uid) do
        if n > 0,
          do: %{from: st.host, to: uid, amount: n, reason: :baucua},
          else: %{from: uid, to: st.host, amount: -n, reason: :baucua}
      end

    case Gold.settle("bc:#{st.id}:#{st.born}:#{st.round}", debts, "BAUCUA #{st.id}") do
      {:ok, _} -> st
      err -> Logger.error("Bầu cua: trả vàng lỗi #{inspect(err)}") && st
    end
  end

  # lưu ván để xem lại (HacLong.BauCua.Records): hột, tiền đặt từng ô, ăn / thua của cả bàn
  defp record(st) do
    players =
      for s <- st.seats, s.id == st.host or Map.has_key?(st.bets, s.id) do
        %{
          id: s.id,
          name: s.name,
          bot: s.bot,
          host: s.id == st.host,
          bets: Map.get(st.bets, s.id, %{}),
          net: Map.get(st.nets, s.id, 0)
        }
      end

    HacLong.BauCua.Records.record(%{
      room_id: st.id,
      ref: "bc:#{st.id}:#{st.born}:#{st.round}",
      mode: st.mode,
      round: st.round,
      dice: st.dice,
      players: players
    })
  end

  defp arm(st, msg, ms) do
    if st.timer, do: Process.cancel_timer(st.timer)
    %{st | timer: Process.send_after(self(), msg, ms), deadline: now() + ms}
  end

  defp schedule_bots(st) do
    for s <- st.seats, s.bot, s.id != st.host do
      for i <- 1..Enum.random(1..3),
          do:
            Process.send_after(self(), {:bot_bet, s.id}, st.bot_ms * i + :rand.uniform(st.bot_ms))

      Process.send_after(self(), {:bot_ready, s.id}, st.bot_ms * 4 + :rand.uniform(st.bot_ms * 2))
    end

    st
  end

  # ---------- ghế ----------

  defp remove_seat(st, uid) do
    if seated?(st, uid) do
      st =
        if st.phase == :betting,
          do: %{st | bets: Map.delete(st.bets, uid), ready: MapSet.delete(st.ready, uid)},
          else: st

      seats = Enum.reject(st.seats, &(&1.id == uid))
      host = if st.host == uid, do: Enum.find_value(seats, &(not &1.bot && &1.id)), else: st.host

      # nhà cái rời trước khi mở bát: bỏ ván (chưa ai mất gì), nhà cái mới lắc lại
      st =
        if st.host == uid and st.phase in [:rolling, :betting] do
          if st.timer, do: Process.cancel_timer(st.timer)

          %{
            st
            | phase: :idle,
              bets: %{},
              ready: MapSet.new(),
              locked: false,
              dice: nil,
              timer: nil,
              deadline: nil
          }
        else
          st
        end

      proposal =
        if st.proposal && uid in [st.proposal.to, st.proposal.from], do: nil, else: st.proposal

      st = %{st | seats: seats, host: host, proposal: proposal}

      st =
        if st.phase == :betting and not st.locked and seats != [] and players_ready?(st),
          do: lock(st),
          else: st

      if Enum.any?(seats, &(not &1.bot)) do
        changed(st, true)
      else
        lobby()
        send(self(), :empty_check)
        st
      end
    else
      st
    end
  end

  defp seated?(st, uid), do: Enum.any?(st.seats, &(&1.id == uid))

  # người thật ngồi sau nhà cái hiện tại (vòng lại đầu); không có ai khác thì giữ nguyên
  defp next_dealer(st) do
    humans = for s <- st.seats, not s.bot, do: s.id

    case Enum.find_index(humans, &(&1 == st.host)) do
      nil -> List.first(humans)
      i -> Enum.at(humans, rem(i + 1, length(humans)))
    end
  end

  defp update_seat(st, uid, fun),
    do: %{st | seats: Enum.map(st.seats, &if(&1.id == uid, do: fun.(&1), else: &1))}

  defp name_of(st, uid), do: Enum.find_value(st.seats, "?", &(&1.id == uid && &1.name))

  defp changed(st, lobby? \\ false) do
    Phoenix.PubSub.broadcast(HacLong.PubSub, topic(st.id), {:bc_updated, st.id})
    if lobby?, do: lobby()
    st
  end

  # máy chơi nói câu Tết (mục "bots"): bong bóng trên ghế
  defp say(_st, _id, nil), do: :ok
  defp say(st, id, text), do: fx(st, %{kind: "say", uid: id, text: text})

  defp fx(st, payload),
    do: Phoenix.PubSub.broadcast(HacLong.PubSub, topic(st.id), {:bc_fx, st.id, payload})

  defp lobby, do: Phoenix.PubSub.broadcast(HacLong.PubSub, lobby_topic(), :bc_lobby)
  defp now, do: System.monotonic_time(:millisecond)

  # ---------- hiển thị ----------

  @doc false
  def render(st, uid) do
    gold =
      if st.mode == :gold,
        do: Gold.balances(Enum.filter(Enum.map(st.seats, & &1.id), &is_integer/1)),
        else: %{}

    totals = Game.totals(st.bets)
    mine = Map.get(st.bets, uid, %{})
    c = cfg()

    %{
      id: st.id,
      mode: st.mode,
      private: st.private,
      host: st.host,
      me: if(seated?(st, uid), do: uid),
      phase: st.phase,
      round: st.round,
      ms_left: st.deadline && max(0, st.deadline - now()),
      locked: st.locked,
      all_ready: st.phase == :betting and all_ready?(st),
      dice: if(st.phase == :result, do: st.dice),
      chips: if(st.mode == :gold, do: c.chips, else: c.fun_chips),
      cell_min: if(st.mode == :gold, do: c.cell_min, else: c.fun_cell_min),
      cell_max: if(st.mode == :gold, do: c.cell_max, else: c.fun_cell_max),
      dealer_mode: st.dealer_mode,
      proposal: st.proposal,
      next_dealer: if(st.dealer_mode == :rotate, do: next_dealer(st)),
      board:
        Map.new(
          Game.symbols(),
          &{&1, %{total: Map.get(totals, &1, 0), mine: Map.get(mine, &1, 0)}}
        ),
      history: st.history,
      note: st.note,
      seats:
        for s <- st.seats do
          %{
            id: s.id,
            name: s.name,
            bot: s.bot,
            connected: s.connected,
            host: s.id == st.host,
            balance: if(st.mode == :fun, do: Map.get(st.fun, s.id, 0), else: Map.get(gold, s.id)),
            bet: st.bets |> Map.get(s.id, %{}) |> Map.values() |> Enum.sum(),
            ready: st.phase == :betting and (st.locked or MapSet.member?(st.ready, s.id)),
            net: if(st.phase == :result, do: Map.get(st.nets, s.id))
          }
        end
    }
  end
end
