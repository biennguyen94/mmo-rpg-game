defmodule HacLong.Loto.Room do
  @moduledoc """
  Một bàn Lô tô là một tiến trình (DECISIONS "Lô tô"; luật `HacLong.Loto.Game`, số ở `RULES.loto`).

  - Bàn `:gold` (cược vàng, chỉ người thật) hoặc `:fun` (xu ảo `fun_start` mỗi người, có máy chơi). Giá một tờ chọn lúc mở bàn
    (`prices` / `fun_prices`). Chủ bàn bấm Mở bán và thêm / bớt máy; ai cũng chơi, kể cả chủ bàn.
  - Vòng: `:idle` → chủ bàn mở bán → `:selling` (`sell_ms`: mua 0..`max_tickets` tờ, bấm Sẵn sàng; cả bàn sẵn sàng hoặc hết giờ
    thì chốt) → `:calling` (mỗi `call_ms` hô một số, kèm câu hô `Data.loto_call/1`) → có người kinh thì `:claim` (`claim_ms`
    cho người dò tay bấm KINH! cùng số đó) → `:result` (chia quỹ) → chủ bàn mở bán ván mới.
  - Kinh: người tự dò (mặc định) và máy được máy kinh hộ ngay khi đủ hàng; người dò tay (`manual`) bấm KINH!, kinh sai chỉ báo
    "chưa đủ", không phạt. Không ai mua tờ thì không hô.
  - Tiền: người thua mất tiền tờ; trừ `house_cut` vào hệ thống, còn lại chia đều cho người kinh (`Game.payout/3`). Bàn vàng trả
    một lần mỗi ván (`HacLong.TienLen.Gold.settle/3`, ref `LOTO`, phần hệ thống `to: :house`); mua tờ chỉ kiểm đủ vàng.
  - Rời bàn lúc bán: bỏ tờ (chưa mất gì). Rời lúc đang hô: tờ vẫn dò tự động tới hết ván, tiền tính như thường. Chủ bàn rời:
    người thật kế tiếp làm chủ, ván vẫn chạy.
  - Đẩy `{:lt_updated, id}` sau mỗi thay đổi, `{:lt_fx, id, payload}` cho hiệu ứng (hô số, kinh, nói).
  """
  use GenServer, restart: :temporary
  require Logger

  alias HacLong.Loto.Game
  alias HacLong.TienLen.Gold

  @registry HacLong.Loto.Registry
  @sup HacLong.Loto.RoomSupervisor

  # RULES.loto đã áp phần quản trị đổi (HacLong.Loto.Settings)
  defp cfg, do: HacLong.Loto.Settings.cfg()

  # ---------- API ----------

  def open(opts) do
    if DynamicSupervisor.count_children(@sup).active >= cfg().max_rooms do
      {:error, "Đã quá nhiều bàn, thử lại sau."}
    else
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

  def topic(id), do: "lt:" <> id
  def lobby_topic, do: "lt:lobby"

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
        # bàn chỉ còn máy (người thật rời giữa ván, chờ hô xong) không hiện ở sảnh
        s.host_name != nil,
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
  @doc "Chủ bàn mở bán tờ (bắt đầu ván; lúc chờ hoặc sau khi xong ván)."
  def start(id, uid), do: call(id, {:start, uid})
  @doc "Đặt số tờ của mình (0..max_tickets) lúc đang bán."
  def tickets(id, uid, n), do: call(id, {:tickets, uid, n})
  def ready(id, uid), do: call(id, {:ready, uid})
  @doc "Bấm KINH! (người dò tay; người tự dò máy kinh hộ)."
  def kinh(id, uid), do: call(id, {:kinh, uid})
  @doc "Tự dò (`false`) hay dò tay (`true`)."
  def manual(id, uid, on?), do: call(id, {:manual, uid, on?})
  def add_bot(id, uid), do: call(id, {:add_bot, uid})
  def remove_bot(id, uid, bot), do: call(id, {:remove_bot, uid, bot})
  def refill(id, uid), do: call(id, {:refill, uid})
  def view(id, uid), do: call(id, {:view, uid})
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
    mode = if opts[:mode] == :gold, do: :gold, else: :fun
    prices = if mode == :gold, do: cfg().prices, else: cfg().fun_prices
    price = if opts[:price] in prices, do: opts[:price], else: hd(prices)

    st = %{
      id: opts[:id],
      mode: mode,
      price: price,
      private: Keyword.get(opts, :private, false),
      host: nil,
      seats: [],
      fun: %{},
      phase: :idle,
      tickets: %{},
      ready: MapSet.new(),
      manual: MapSet.new(),
      order: [],
      called: [],
      winners: [],
      nets: %{},
      house: 0,
      waited: MapSet.new(),
      deadline: nil,
      timer: nil,
      round: 0,
      history: [],
      bot_n: 0,
      seeds: Keyword.get(opts, :seeds, []),
      # nil: theo cài đặt hiện tại (quản trị đổi là bàn đang mở theo luôn); test truyền số riêng
      sell_ms: Keyword.get(opts, :sell_ms),
      call_ms: Keyword.get(opts, :call_ms),
      claim_ms: Keyword.get(opts, :claim_ms),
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
       price: st.price,
       phase: st.phase,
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

  def handle_call({:start, uid}, _from, st) do
    cond do
      uid != st.host -> {:reply, {:error, "Chỉ chủ bàn mở bán."}, st}
      st.phase not in [:idle, :result] -> {:reply, {:error, "Ván này chưa xong."}, st}
      true -> {:reply, :ok, start_selling(st)}
    end
  end

  def handle_call({:tickets, uid, n}, _from, st) do
    case set_tickets(st, uid, n) do
      {:ok, st} -> {:reply, :ok, changed(st)}
      err -> {:reply, err, st}
    end
  end

  def handle_call({:ready, uid}, _from, st) do
    cond do
      not seated?(st, uid) -> {:reply, {:error, "Bạn chưa ngồi bàn này."}, st}
      st.phase != :selling -> {:reply, {:error, "Chưa tới lúc mua tờ."}, st}
      true -> {:reply, :ok, mark_ready(st, uid)}
    end
  end

  def handle_call({:kinh, uid}, _from, st) do
    cond do
      st.phase not in [:calling, :claim] ->
        {:reply, {:error, "Chưa hô số nào."}, st}

      uid in st.winners ->
        {:reply, :ok, st}

      not won?(st, uid) ->
        {:reply, {:error, "Chưa đủ 5 số một hàng, dò lại nha!"}, st}

      true ->
        {:reply, :ok, claim(st, [uid])}
    end
  end

  def handle_call({:manual, uid, on?}, _from, st) do
    if seated?(st, uid) do
      manual = if on?, do: MapSet.put(st.manual, uid), else: MapSet.delete(st.manual, uid)
      st = %{st | manual: manual}
      # vừa chuyển sang tự dò mà tờ đã kinh: máy kinh hộ luôn
      st =
        if not on? and st.phase in [:calling, :claim] and won?(st, uid),
          do: claim(st, [uid]),
          else: st

      {:reply, :ok, changed(st)}
    else
      {:reply, {:error, "Bạn chưa ngồi bàn này."}, st}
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
        st = if st.phase == :selling, do: schedule_bot(st, id), else: st
        {:reply, :ok, changed(st, true)}
    end
  end

  def handle_call({:remove_bot, uid, bot}, _from, st) do
    if uid == st.host and is_binary(bot) and String.starts_with?(bot, "bot:") and
         st.phase in [:idle, :selling, :result],
       do: {:reply, :ok, remove_seat(st, bot)},
       else: {:reply, {:error, "Không bỏ được."}, st}
  end

  def handle_call({:refill, uid}, _from, st) do
    if st.mode == :fun and seated?(st, uid) and Map.get(st.fun, uid, 0) < st.price,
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

  def handle_call(:admin_close, _from, st) do
    Phoenix.PubSub.broadcast(HacLong.PubSub, topic(st.id), {:lt_closed, st.id})
    lobby()
    {:stop, :normal, :ok, st}
  end

  @impl true
  def handle_info(:sell_over, st) do
    if st.phase == :selling, do: {:noreply, begin_calling(st)}, else: {:noreply, st}
  end

  def handle_info(:call, st) do
    if st.phase == :calling, do: {:noreply, call_next(st)}, else: {:noreply, st}
  end

  def handle_info(:finish, st) do
    if st.phase == :claim, do: {:noreply, finish(st)}, else: {:noreply, st}
  end

  def handle_info({:bot_buy, id}, st) do
    if st.phase == :selling and seated?(st, id) and not MapSet.member?(st.ready, id) do
      n = Enum.random(1..cfg().max_tickets)

      case set_tickets(st, id, n) do
        {:ok, st} ->
          if :rand.uniform(3) == 1, do: say(st, id, HacLong.TienLen.Tet.bot_say(:buy, :lt))
          {:noreply, changed(st)}

        _ ->
          {:noreply, st}
      end
    else
      {:noreply, st}
    end
  end

  def handle_info({:bot_ready, id}, st) do
    if st.phase == :selling and seated?(st, id),
      do: {:noreply, mark_ready(st, id)},
      else: {:noreply, st}
  end

  def handle_info({:say, id, text}, st) do
    say(st, id, text)
    {:noreply, st}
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
    if Enum.any?(st.seats, &(not &1.bot)) or st.phase in [:calling, :claim],
      do: {:noreply, st},
      else: {:stop, :normal, st}
  end

  def handle_info(_, st), do: {:noreply, st}

  # ---------- vòng chơi ----------

  defp start_selling(st) do
    st = %{
      st
      | phase: :selling,
        round: st.round + 1,
        tickets: %{},
        ready: MapSet.new(),
        order: [],
        called: [],
        winners: [],
        nets: %{},
        house: 0,
        waited: MapSet.new(),
        note: nil
    }

    st =
      Enum.reduce(st.seats, st, fn s, acc -> if s.bot, do: schedule_bot(acc, s.id), else: acc end)

    fx(st, %{kind: "sell"})
    st |> arm(:sell_over, ms(st, :sell_ms)) |> changed(true)
  end

  defp schedule_bot(st, id) do
    Process.send_after(self(), {:bot_buy, id}, st.bot_ms + :rand.uniform(st.bot_ms))
    Process.send_after(self(), {:bot_ready, id}, st.bot_ms * 3 + :rand.uniform(st.bot_ms * 2))
    st
  end

  defp set_tickets(st, uid, n) do
    have = st.tickets |> Map.get(uid, []) |> length()
    max = cfg().max_tickets

    cond do
      st.phase != :selling ->
        {:error, "Chưa tới lúc mua tờ."}

      not seated?(st, uid) ->
        {:error, "Bạn chưa ngồi bàn này."}

      MapSet.member?(st.ready, uid) ->
        {:error, "Bạn đã sẵn sàng, không đổi tờ được nữa."}

      not is_integer(n) or n < 0 or n > max ->
        {:error, "Mỗi người mua 0 tới #{max} tờ."}

      n > have and balance(st, uid) < n * st.price ->
        {:error, if(st.mode == :gold, do: "Không đủ vàng mua tờ.", else: "Hết xu rồi.")}

      true ->
        {:ok, %{st | tickets: Map.put(st.tickets, uid, resize(st, uid, n))}}
    end
  end

  # giữ các tờ đã có (tờ không đổi số khi mua thêm), thêm / bớt tờ cuối
  defp resize(st, uid, n) do
    mine = Map.get(st.tickets, uid, [])

    if n <= length(mine),
      do: Enum.take(mine, n),
      else: mine ++ for(_ <- 1..(n - length(mine)), do: Game.ticket(seed()))
  end

  defp seed, do: :erlang.unique_integer([:positive]) + System.system_time(:microsecond)

  defp mark_ready(st, uid) do
    st = %{st | ready: MapSet.put(st.ready, uid)}

    if Enum.all?(st.seats, &MapSet.member?(st.ready, &1.id)),
      do: begin_calling(st),
      else: changed(st)
  end

  defp begin_calling(st) do
    if st.timer, do: Process.cancel_timer(st.timer)

    if Enum.all?(st.tickets, fn {_, t} -> t == [] end) do
      %{
        st
        | phase: :idle,
          timer: nil,
          deadline: nil,
          tickets: %{},
          note: "Không ai mua tờ, chờ chủ bàn mở bán lại."
      }
      |> changed(true)
    else
      {seed, seeds} =
        case st.seeds do
          [s | rest] -> {s, rest}
          [] -> {seed(), []}
        end

      st = %{
        st
        | phase: :calling,
          order: Game.draw_order(seed),
          seeds: seeds,
          called: [],
          timer: nil
      }

      fx(st, %{kind: "start"})
      # số đầu tiên hô sau một nhịp ngắn
      st |> arm(:call, min(ms(st, :call_ms), 1500)) |> changed(true)
    end
  end

  defp call_next(%{order: []} = st), do: finish(st)

  defp call_next(%{order: [n | rest]} = st) do
    st = %{st | order: rest, called: [n | st.called]}
    fx(st, %{kind: "call", n: n, text: HacLong.Game.Data.loto_call(n), count: length(st.called)})
    st = bots_wait(st)

    # người tự dò (mặc định) và máy: máy kinh hộ ngay khi đủ hàng
    auto =
      for {uid, ts} <- st.tickets,
          ts != [],
          not MapSet.member?(st.manual, uid),
          won?(st, uid),
          do: uid

    if auto != [],
      do: claim(st, auto),
      else: st |> arm(:call, ms(st, :call_ms)) |> changed()
  end

  defp claim(st, uids) do
    winners = Enum.uniq(st.winners ++ uids)
    for u <- uids, u not in st.winners, do: fx(st, %{kind: "kinh", uid: u, name: name_of(st, u)})

    if st.phase == :claim,
      do: changed(%{st | winners: winners}),
      else:
        %{st | winners: winners, phase: :claim} |> arm(:finish, ms(st, :claim_ms)) |> changed()
  end

  defp finish(st) do
    if st.timer, do: Process.cancel_timer(st.timer)
    costs = for {uid, ts} <- st.tickets, ts != [], into: %{}, do: {uid, length(ts) * st.price}
    %{nets: nets, house: house, debts: debts} = Game.payout(costs, st.winners, cfg().house_cut)
    st = %{st | phase: :result, nets: nets, house: house, timer: nil, deadline: nil}
    st = settle(st, nets, debts)
    record(st, costs)

    h = %{
      winners: Enum.map(st.winners, &name_of(st, &1)),
      count: length(st.called),
      last: List.first(st.called)
    }

    st = %{st | history: Enum.take([h | st.history], cfg().history)}
    fx(st, %{kind: "result", winners: st.winners, nets: Enum.map(nets, fn {k, v} -> [k, v] end)})

    for s <- st.seats, s.bot, Map.has_key?(costs, s.id), :rand.uniform(2) == 1 do
      Process.send_after(
        self(),
        {:say, s.id,
         HacLong.TienLen.Tet.bot_say(if(s.id in st.winners, do: :win, else: :lose), :lt)},
        900
      )
    end

    # người thật đã rời hết giữa ván: xong ván thì đóng bàn
    if not Enum.any?(st.seats, &(not &1.bot)), do: send(self(), :empty_check)
    changed(st, true)
  end

  # máy chơi lên tiếng khi vừa vào thế chờ
  defp bots_wait(st) do
    called = MapSet.new(st.called)

    Enum.reduce(st.seats, st, fn s, acc ->
      if s.bot and not MapSet.member?(acc.waited, s.id) and
           Enum.any?(Map.get(acc.tickets, s.id, []), &(Game.waiting(&1, called) != [])) do
        if :rand.uniform(2) == 1, do: say(acc, s.id, HacLong.TienLen.Tet.bot_say(:wait, :lt))
        %{acc | waited: MapSet.put(acc.waited, s.id)}
      else
        acc
      end
    end)
  end

  defp won?(st, uid) do
    called = MapSet.new(st.called)
    Enum.any?(Map.get(st.tickets, uid, []), &Game.kinh?(&1, called))
  end

  defp balance(%{mode: :fun} = st, uid), do: Map.get(st.fun, uid, 0)
  defp balance(_st, uid) when is_integer(uid), do: Map.get(Gold.balances([uid]), uid, 0)
  defp balance(_st, _uid), do: 0

  defp settle(%{mode: :fun} = st, nets, _debts) do
    %{
      st
      | fun:
          Enum.reduce(nets, st.fun, fn {uid, n}, f ->
            Map.update(f, uid, max(0, n), &max(0, &1 + n))
          end)
    }
  end

  defp settle(st, _nets, debts) do
    debts = for d <- debts, is_integer(d.from), do: Map.put(d, :reason, :loto)

    case Gold.settle("lt:#{st.id}:#{st.born}:#{st.round}", debts, "LOTO #{st.id}") do
      {:ok, _} -> st
      err -> Logger.error("Lô tô: trả vàng lỗi #{inspect(err)}") && st
    end
  end

  # lưu ván để xem lại (HacLong.Loto.Records): số đã hô, người kinh, tờ / tiền từng người
  defp record(st, costs) do
    players =
      for s <- st.seats, Map.has_key?(costs, s.id) do
        %{
          id: s.id,
          name: s.name,
          bot: s.bot,
          tickets: length(Map.get(st.tickets, s.id, [])),
          cost: costs[s.id],
          win: s.id in st.winners,
          net: Map.get(st.nets, s.id, 0)
        }
      end

    HacLong.Loto.Records.record(%{
      room_id: st.id,
      ref: "lt:#{st.id}:#{st.born}:#{st.round}",
      mode: st.mode,
      round: st.round,
      price: st.price,
      called: Enum.reverse(st.called),
      house: st.house,
      players: players
    })
  end

  defp ms(st, k), do: Map.get(st, k) || Map.get(cfg(), k)

  defp arm(st, msg, ms) do
    if st.timer, do: Process.cancel_timer(st.timer)
    %{st | timer: Process.send_after(self(), msg, ms), deadline: now() + ms}
  end

  # ---------- ghế ----------

  defp remove_seat(st, uid) do
    if seated?(st, uid) do
      # rời lúc bán: bỏ tờ; rời lúc đang hô: tờ vẫn dò tự động tới hết ván
      st =
        if st.phase == :selling,
          do: %{st | tickets: Map.delete(st.tickets, uid), ready: MapSet.delete(st.ready, uid)},
          else: %{st | manual: MapSet.delete(st.manual, uid)}

      seats = Enum.reject(st.seats, &(&1.id == uid))
      host = if st.host == uid, do: Enum.find_value(seats, &(not &1.bot && &1.id)), else: st.host
      st = %{st | seats: seats, host: host}

      st =
        if st.phase == :selling and seats != [] and
             Enum.all?(seats, &MapSet.member?(st.ready, &1.id)),
           do: begin_calling(st),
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

  defp update_seat(st, uid, fun),
    do: %{st | seats: Enum.map(st.seats, &if(&1.id == uid, do: fun.(&1), else: &1))}

  defp name_of(st, uid),
    do: Enum.find_value(st.seats, "Người đã rời bàn", &(&1.id == uid && &1.name))

  defp changed(st, lobby? \\ false) do
    Phoenix.PubSub.broadcast(HacLong.PubSub, topic(st.id), {:lt_updated, st.id})
    if lobby?, do: lobby()
    st
  end

  defp say(_st, _id, nil), do: :ok
  defp say(st, id, text), do: fx(st, %{kind: "say", uid: id, text: text})

  defp fx(st, payload),
    do: Phoenix.PubSub.broadcast(HacLong.PubSub, topic(st.id), {:lt_fx, st.id, payload})

  defp lobby, do: Phoenix.PubSub.broadcast(HacLong.PubSub, lobby_topic(), :lt_lobby)
  defp now, do: System.monotonic_time(:millisecond)

  # ---------- hiển thị ----------

  @doc false
  def render(st, uid) do
    gold =
      if st.mode == :gold,
        do: Gold.balances(Enum.filter(Enum.map(st.seats, & &1.id), &is_integer/1)),
        else: %{}

    called = MapSet.new(st.called)
    mine = Map.get(st.tickets, uid, [])
    c = cfg()
    pot = st.tickets |> Map.values() |> Enum.map(&length/1) |> Enum.sum() |> Kernel.*(st.price)
    last = List.first(st.called)

    %{
      id: st.id,
      mode: st.mode,
      private: st.private,
      host: st.host,
      me: if(seated?(st, uid), do: uid),
      phase: st.phase,
      round: st.round,
      ms_left: st.deadline && max(0, st.deadline - now()),
      price: st.price,
      max_tickets: c.max_tickets,
      house_cut: c.house_cut,
      call_ms: ms(st, :call_ms),
      pot: pot,
      called: Enum.reverse(st.called),
      last: last,
      last_text: last && HacLong.Game.Data.loto_call(last),
      manual: MapSet.member?(st.manual, uid),
      tickets:
        for t <- mine do
          %{rows: t, kinh: Game.kinh_rows(t, called), waiting: Game.waiting(t, called)}
        end,
      winners: Enum.map(st.winners, &%{id: &1, name: name_of(st, &1)}),
      house: st.house,
      history: st.history,
      note: st.note,
      seats:
        for s <- st.seats do
          ts = Map.get(st.tickets, s.id, [])

          %{
            id: s.id,
            name: s.name,
            bot: s.bot,
            connected: s.connected,
            host: s.id == st.host,
            balance: if(st.mode == :fun, do: Map.get(st.fun, s.id, 0), else: Map.get(gold, s.id)),
            tickets: length(ts),
            ready: st.phase == :selling and MapSet.member?(st.ready, s.id),
            waiting:
              st.phase in [:calling, :claim] and Enum.any?(ts, &(Game.waiting(&1, called) != [])),
            winner: s.id in st.winners,
            net: if(st.phase == :result, do: Map.get(st.nets, s.id))
          }
        end
    }
  end
end
