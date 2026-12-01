defmodule HacLong.XiDach.Room do
  @moduledoc """
  Một bàn Xì Dách là một tiến trình (DECISIONS "Xì Dách: bàn, nhà cái, tiền"): giữ ghế, nhà cái, ván đang chơi
  (`HacLong.XiDach.Game`), đồng hồ lượt, máy chơi, kết nối. Mọi lệnh đi qua tiến trình nên xử lý theo thứ tự đến.

  - Ghế: tối đa `max_seats` (người là `user_id` số nguyên, máy là `"bot:N"`). Chủ phòng là người mở, rời thì
    người kế tiếp làm chủ.
  - Nhà cái: `:rotate` (xoay vòng mỗi ván theo thứ tự ngồi) hoặc `:fixed` (một người cố định). Người mở bàn chọn
    lúc mở; chủ phòng đổi sang xoay vòng, hoặc đề xuất một người làm cái cố định (người đó phải đồng ý).
  - Vàng: nhà con cần `min_balance_mult × S`, nhà cái cần `min_balance_mult × S × số nhà con`; nhà con thiếu vàng
    ngồi ngoài ván đó. Ván xong trả một lần (`HacLong.TienLen.Gold.settle/3`, khóa theo phòng + ván).
  - Rời bàn / mất kết nối quá `disconnect_ms` giữa ván: nhà con thua ×1, nhà cái thì mọi nhà con chưa xét thắng ×1.
  - Đẩy `{:xd_updated, id}` lên `topic(id)` sau mỗi thay đổi; người nghe tự hỏi `view/2` (bài người khác không đi
    theo tin). Sảnh nghe `lobby_topic/0`.
  """
  use GenServer, restart: :temporary
  require Logger

  alias HacLong.TienLen.{Card, Gold}
  alias HacLong.XiDach.Game

  @registry HacLong.XiDach.Registry
  @sup HacLong.XiDach.RoomSupervisor

  defp cfg, do: HacLong.Game.Data.rules().xidach

  # ---------- API ----------

  @doc "Mở bàn: `stake`, `private`, `dealer_mode` (`:rotate` | `:host`). `{:ok, id}`."
  def open(opts) do
    stake = Keyword.get(opts, :stake, 0)

    cond do
      not is_integer(stake) or stake < 0 or stake > cfg().stake_max ->
        {:error, "Mức cược không hợp lệ."}

      DynamicSupervisor.count_children(@sup).active >= cfg().max_rooms ->
        {:error, "Đã quá nhiều bàn, thử lại sau."}

      true ->
        id = Keyword.get_lazy(opts, :id, &new_id/0)

        case DynamicSupervisor.start_child(@sup, {__MODULE__, Keyword.put(opts, :id, id)}) do
          {:ok, _} -> {:ok, id}
          err -> err
        end
    end
  end

  @doc false
  def start_link(opts),
    do: GenServer.start_link(__MODULE__, opts, name: {:via, Registry, {@registry, opts[:id]}})

  def topic(id), do: "xd:" <> id
  def lobby_topic, do: "xd:lobby"

  def whereis(id) do
    case Registry.lookup(@registry, id) do
      [{pid, _}] -> if Process.alive?(pid), do: pid
      [] -> nil
    end
  end

  @doc "Các bàn công khai (tóm tắt)."
  def list do
    for {_, pid, _, _} <- DynamicSupervisor.which_children(@sup),
        is_pid(pid),
        s = safe_summary(pid),
        s != nil,
        not s.private,
        do: s
  end

  defp safe_summary(pid) do
    GenServer.call(pid, :summary, 1000)
  catch
    :exit, _ -> nil
  end

  def join(id, uid, name, back \\ nil), do: call(id, {:join, uid, name, back, self()})
  def leave(id, uid), do: call(id, {:leave, uid})
  def start_game(id, uid), do: call(id, {:start, uid})
  def draw(id, uid), do: call(id, {:act, uid, :draw})
  def stand(id, uid), do: call(id, {:act, uid, :stand})
  def check(id, uid, target), do: call(id, {:act, uid, {:check, target}})
  def check_all(id, uid), do: call(id, {:act, uid, :check_all})
  @doc "Chủ phòng thêm máy (`level` `:easy` | `:normal`, chỉ bàn cược 0)."
  def add_bot(id, uid, level \\ :normal), do: call(id, {:add_bot, uid, level})
  @doc "Chủ phòng đổi mức cược (giữa hai ván; bàn có máy chỉ cược 0)."
  def set_stake(id, uid, stake), do: call(id, {:stake, uid, stake})
  @doc "Chủ phòng ẩn / hiện bàn ở sảnh."
  def set_private(id, uid, private?), do: call(id, {:private, uid, private?})
  def remove_bot(id, uid, bot), do: call(id, {:remove_bot, uid, bot})
  def set_rotate(id, uid), do: call(id, {:rotate, uid})
  def propose(id, uid, target), do: call(id, {:propose, uid, target})
  def answer(id, uid, yes?), do: call(id, {:answer, uid, yes?})
  def view(id, uid), do: call(id, {:view, uid})

  @doc "Biểu cảm trên ghế mình (cả bàn thấy)."
  def react(id, uid, emoji), do: call(id, {:react, uid, emoji})
  @doc "Ném đồ vào ghế `to` (tốn vàng như Tiến Lên, `HacLong.TienLen.Throws`)."
  def throw(id, uid, to, item), do: call(id, {:throw, uid, to, item})
  @doc "Gửi tin đã dựng (`HacLong.TienLen.Chat.prepare/3`) vào chat bàn."
  def chat(id, uid, msg), do: call(id, {:chat, uid, msg})
  @doc "Lì xì thật cho người cùng bàn (Tết, `HacLong.TienLen.Lixi`)."
  def lixi(id, uid, to, amount), do: call(id, {:lixi, uid, to, amount})
  def chat_history(id, uid), do: call(id, {:chat_history, uid})

  @doc "Bàn `uid` đang ngồi (tải lại trang / mất kết nối rồi vào lại), hoặc nil."
  def room_of(uid) do
    Enum.find_value(DynamicSupervisor.which_children(@sup), fn {_, pid, _, _} ->
      try do
        GenServer.call(pid, {:seated?, uid}, 1000)
      catch
        :exit, _ -> nil
      end
    end)
  end

  @doc "Khoe bài: lật các lá `codes` của mình cho cả bàn xem (trong ván đang chơi)."
  def show(id, uid, codes), do: call(id, {:show, uid, codes})
  def peek(id, uid), do: call(id, {:peek, uid})
  def admin_close(id), do: call(id, :admin_close)

  defp call(id, msg) do
    case whereis(id) do
      nil -> {:error, "Không tìm thấy bàn."}
      pid -> GenServer.call(pid, msg)
    end
  catch
    :exit, _ -> {:error, "Không tìm thấy bàn."}
  end

  defp new_id,
    do: :crypto.strong_rand_bytes(3) |> Base.encode32(padding: false) |> binary_part(0, 5)

  # ---------- tiến trình ----------

  @impl true
  def init(opts) do
    st = %{
      id: opts[:id],
      stake: Keyword.get(opts, :stake, 0),
      private: Keyword.get(opts, :private, false),
      mode: if(opts[:dealer_mode] == :rotate, do: :rotate, else: :fixed),
      dealer: nil,
      host: nil,
      seats: [],
      game: nil,
      round: 0,
      deltas: %{},
      proposal: nil,
      timer: nil,
      deadline: nil,
      bot_timer: nil,
      deal_until: 0,
      deal_wait:
        Keyword.get_lazy(opts, :deal_wait, fn ->
          Application.get_env(:hac_long, :xidach_deal_wait, true)
        end),
      dc: %{},
      bot_n: 0,
      seeds: Keyword.get(opts, :seeds, []),
      turn_ms: Keyword.get(opts, :turn_ms, cfg().turn_ms),
      dealer_ms: Keyword.get(opts, :dealer_ms),
      turn_total: nil,
      dc_ms: Keyword.get(opts, :disconnect_ms, cfg().disconnect_ms),
      bot_ms: Keyword.get(opts, :bot_ms, cfg().bot_ms),
      note: nil,
      shown: %{},
      chat: [],
      born: System.system_time(:millisecond)
    }

    # không ai vào trong disconnect_ms thì đóng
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
       stake: st.stake,
       players: length(st.seats),
       max: cfg().max_seats,
       playing: playing?(st),
       host_name: host && host.name,
       mode: st.mode
     }, st}
  end

  def handle_call({:join, uid, name, back, pid}, _from, st) do
    case Enum.find(st.seats, &(&1.id == uid)) do
      %{} ->
        Process.monitor(pid)

        st =
          update_seat(
            st,
            uid,
            &%{&1 | connected: true, pids: [pid | &1.pids], back: back || &1.back}
          )

        st = %{st | dc: Map.delete(st.dc, uid)}
        {:reply, :ok, changed(st)}

      nil ->
        cond do
          length(st.seats) >= cfg().max_seats ->
            {:reply, {:error, "Bàn đã đủ #{cfg().max_seats} người."}, st}

          st.stake > 0 and Enum.any?(st.seats, &bot?(&1.id)) ->
            {:reply, {:error, "Bàn có máy chơi chỉ chơi vui."}, st}

          st.stake > 0 and
              Map.get(Gold.balances([uid]), uid, 0) < cfg().min_balance_mult * st.stake ->
            {:reply,
             {:error, "Cần ít nhất #{cfg().min_balance_mult * st.stake} vàng để ngồi bàn này."},
             st}

          true ->
            Process.monitor(pid)
            seat = %{id: uid, name: name, bot: false, back: back, connected: true, pids: [pid]}
            st = %{st | seats: st.seats ++ [seat]}
            st = if st.host == nil, do: %{st | host: uid, dealer: st.dealer || uid}, else: st
            {:reply, :ok, changed(st, true)}
        end
    end
  end

  def handle_call({:leave, uid}, _from, st), do: {:reply, :ok, remove_seat(st, uid)}

  def handle_call({:start, uid}, _from, st) do
    cond do
      uid != st.host -> {:reply, {:error, "Chỉ chủ phòng chia bài."}, st}
      playing?(st) -> {:reply, {:error, "Ván đang chơi."}, st}
      true -> start(st)
    end
  end

  def handle_call({:act, uid, action}, _from, st) do
    case act(st, uid, action) do
      {:ok, st} -> {:reply, :ok, st}
      {:error, msg} -> {:reply, {:error, msg}, st}
    end
  end

  def handle_call({:stake, uid, stake}, _from, st) do
    cond do
      uid != st.host ->
        {:reply, {:error, "Chỉ chủ phòng đổi mức cược."}, st}

      playing?(st) ->
        {:reply, {:error, "Đổi sau khi ván xong."}, st}

      not is_integer(stake) or stake < 0 or stake > cfg().stake_max ->
        {:reply, {:error, "Mức cược không hợp lệ."}, st}

      stake > 0 and Enum.any?(st.seats, & &1.bot) ->
        {:reply, {:error, "Bàn có máy chơi chỉ chơi vui (cược 0)."}, st}

      true ->
        {:reply, :ok, changed(%{st | stake: stake, note: "Mức cược: #{stake} vàng."}, true)}
    end
  end

  def handle_call({:private, uid, private?}, _from, st) do
    if uid == st.host,
      do: {:reply, :ok, changed(%{st | private: private? == true}, true)},
      else: {:reply, {:error, "Chỉ chủ phòng đổi."}, st}
  end

  def handle_call({:add_bot, uid, level}, _from, st) do
    cond do
      uid != st.host ->
        {:reply, {:error, "Chỉ chủ phòng thêm máy."}, st}

      st.stake > 0 ->
        {:reply, {:error, "Máy chơi chỉ ở bàn chơi vui (cược 0)."}, st}

      length(st.seats) >= cfg().max_seats ->
        {:reply, {:error, "Bàn đã đủ người."}, st}

      true ->
        n = st.bot_n + 1
        level = if level == :easy, do: :easy, else: :normal
        name = if level == :easy, do: "Máy dễ #{n}", else: "Máy #{n}"

        bot = %{
          id: "bot:#{n}",
          name: name,
          bot: true,
          level: level,
          back: nil,
          connected: true,
          pids: []
        }

        {:reply, :ok, changed(%{st | seats: st.seats ++ [bot], bot_n: n}, true)}
    end
  end

  def handle_call({:remove_bot, uid, bot}, _from, st) do
    cond do
      uid != st.host -> {:reply, {:error, "Chỉ chủ phòng bỏ máy."}, st}
      not bot?(bot) -> {:reply, {:error, "Không phải máy."}, st}
      true -> {:reply, :ok, remove_seat(st, bot)}
    end
  end

  def handle_call({:rotate, uid}, _from, st) do
    cond do
      uid != st.host ->
        {:reply, {:error, "Chỉ chủ phòng đổi cách làm cái."}, st}

      playing?(st) ->
        {:reply, {:error, "Đổi sau khi ván xong."}, st}

      true ->
        {:reply, :ok,
         changed(%{st | mode: :rotate, proposal: nil, note: "Nhà cái xoay vòng mỗi ván."})}
    end
  end

  def handle_call({:propose, uid, target}, _from, st) do
    seat = Enum.find(st.seats, &(&1.id == target))

    cond do
      uid != st.host ->
        {:reply, {:error, "Chỉ chủ phòng đề xuất nhà cái."}, st}

      playing?(st) ->
        {:reply, {:error, "Đổi sau khi ván xong."}, st}

      seat == nil ->
        {:reply, {:error, "Người này không ngồi bàn."}, st}

      target == uid or seat.bot ->
        {:reply, :ok,
         changed(%{
           st
           | mode: :fixed,
             dealer: target,
             proposal: nil,
             note: "#{seat.name} làm nhà cái."
         })}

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
          if yes? and not playing?(st),
            do: %{
              st
              | mode: :fixed,
                dealer: uid,
                # nhận làm cái thì nhận luôn chủ phòng (anh yêu cầu 2026-11-21)
                host: uid,
                proposal: nil,
                note: "#{name} nhận làm nhà cái và chủ phòng."
            },
            else: %{st | proposal: nil, note: "#{name} không nhận làm cái."}

        {:reply, :ok, changed(st)}

      _ ->
        {:reply, {:error, "Không có đề xuất nào cho bạn."}, st}
    end
  end

  def handle_call({:view, uid}, _from, st), do: {:reply, render(st, uid), st}

  def handle_call({:react, uid, emoji}, _from, st) do
    cond do
      not seated?(st, uid) ->
        {:reply, {:error, "Bạn chưa ngồi bàn này."}, st}

      emoji not in HacLong.TienLen.Chat.reactions() ->
        {:reply, {:error, "Biểu cảm không hợp lệ."}, st}

      true ->
        {:reply, :ok, fx(st, %{kind: "reaction", seat: uid, emoji: emoji})}
    end
  end

  def handle_call({:throw, uid, to, item_id}, _from, st) do
    item = HacLong.TienLen.Throws.item(item_id)

    cond do
      not seated?(st, uid) or not is_integer(uid) ->
        {:reply, {:error, "Bạn chưa ngồi bàn này."}, st}

      item == nil ->
        {:reply, {:error, "Không có món này."}, st}

      to == uid or not seated?(st, to) ->
        {:reply, {:error, "Chọn người khác trong bàn."}, st}

      HacLong.RateLimit.hit({:throw, uid}, 1, HacLong.TienLen.Throws.cooldown()) != :ok ->
        {:reply, {:error, "Ném chậm thôi."}, st}

      true ->
        case Gold.spend(uid, item.price, "throw", "#{item.emoji} bàn Xì Dách #{st.id}") do
          {:ok, _} ->
            {:reply, :ok, fx(st, %{kind: "throw", from: uid, to: to, item: item.id})}

          {:error, :insufficient_coins} ->
            {:reply, {:error, "Không đủ vàng (cần #{item.price})."}, st}

          _ ->
            {:reply, {:error, "Chưa ném được, thử lại."}, st}
        end
    end
  end

  def handle_call({:lixi, uid, to, amount}, _from, st) do
    if seated?(st, uid) and seated?(st, to) and is_integer(to) do
      case HacLong.TienLen.Lixi.give(uid, to, amount, "Xì Dách #{st.id}") do
        {:ok, a} -> {:reply, :ok, fx(st, %{kind: "lixi", from: uid, to: to, amount: a})}
        err -> {:reply, err, st}
      end
    else
      {:reply, {:error, "Chỉ lì xì cho người chơi khác trong bàn."}, st}
    end
  end

  def handle_call({:chat, uid, msg}, _from, st) do
    if seated?(st, uid) do
      msg = Map.put(msg, :seat, uid)
      Phoenix.PubSub.broadcast(HacLong.PubSub, topic(st.id), {:xd_chat, st.id, msg})
      {:reply, :ok, %{st | chat: Enum.take([msg | st.chat], 50)}}
    else
      {:reply, {:error, "Bạn chưa ngồi bàn này."}, st}
    end
  end

  def handle_call({:chat_history, uid}, _from, st),
    do:
      {:reply,
       if(seated?(st, uid),
         do: {:ok, Enum.reverse(st.chat)},
         else: {:error, "Bạn chưa ngồi bàn này."}
       ), st}

  def handle_call({:seated?, uid}, _from, st),
    do: {:reply, if(Enum.any?(st.seats, &(&1.id == uid)), do: st.id), st}

  def handle_call({:show, uid, codes}, _from, st) do
    hand = st.game && st.game.hands[uid]
    mine = if hand, do: codes(hand), else: []

    cond do
      not playing?(st) or hand == nil ->
        {:reply, {:error, "Chỉ khoe bài khi đang có ván."}, st}

      not is_list(codes) or codes == [] or not Enum.all?(codes, &(&1 in mine)) ->
        {:reply, {:error, "Chọn lá bài của bạn để lật."}, st}

      true ->
        shown = Map.update(st.shown, uid, MapSet.new(codes), &MapSet.union(&1, MapSet.new(codes)))
        n = MapSet.size(shown[uid])

        {:reply, :ok,
         changed(%{st | shown: shown, note: "#{name_of(st, uid)} khoe #{n} lá bài."})}
    end
  end

  # quản trị 👁: bài cả bàn (trừ mình) và `@peek_deck` lá sắp bốc trên bộ bài (đúng thứ tự rút)
  @peek_deck 5
  def handle_call({:peek, uid}, _from, st) do
    seated = st.game && Enum.any?(st.seats, &(&1.id == uid))

    hands =
      if seated,
        do:
          for({s, cards} <- st.game.hands, s != uid, into: %{}, do: {to_string(s), codes(cards)}),
        else: %{}

    deck = if seated, do: codes(Enum.take(st.game.deck, @peek_deck)), else: []

    # điểm từng tay như lúc lật bài (quản trị khỏi đếm): `%{id => %{points, kind}}`
    values =
      if seated,
        do:
          for(
            {s, cards} <- st.game.hands,
            s != uid,
            into: %{},
            do: {to_string(s), Map.take(Game.value(cards), [:points, :kind])}
          ),
        else: %{}

    {:reply, %{hands: hands, deck: deck, values: values}, st}
  end

  def handle_call(:admin_close, _from, st) do
    Phoenix.PubSub.broadcast(HacLong.PubSub, topic(st.id), {:xd_closed, st.id})
    lobby()
    {:stop, :normal, :ok, st}
  end

  @impl true
  def handle_info(:turn, st) do
    st = %{st | timer: nil}

    case st.game && Game.timeout(st.game) do
      {:ok, g, _} -> {:noreply, after_move(st, g)}
      _ -> {:noreply, st}
    end
  end

  def handle_info(:bot, st), do: {:noreply, bot_move(%{st | bot_timer: nil})}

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

  # ---------- ván ----------

  defp playing?(st), do: st.game != nil and st.game.phase != :done

  defp start(st) do
    seated = Enum.map(st.seats, & &1.id)
    dealer = next_dealer(st)

    mult = cfg().min_balance_mult
    others = seated -- [dealer]
    bal = if st.stake > 0, do: Gold.balances(Enum.filter(seated, &is_integer/1)), else: %{}
    rich = fn id -> st.stake == 0 or Map.get(bal, id, 0) >= mult * st.stake end
    {players, out} = Enum.split_with(others, rich)

    cond do
      players == [] ->
        {:reply, {:error, "Cần ít nhất 2 người đủ vàng để chia bài."}, st}

      st.stake > 0 and Map.get(bal, dealer, 0) < mult * st.stake * length(players) ->
        {:reply,
         {:error,
          "#{name_of(st, dealer)} (nhà cái) cần ít nhất #{mult * st.stake * length(players)} vàng."},
         st}

      true ->
        {seed, seeds} =
          case st.seeds do
            [s | rest] -> {s, rest}
            [] -> {HacLong.TienLen.Deck.new_seed(), []}
          end

        order = Enum.filter(seated, &(&1 in [dealer | players]))
        {g, _ev} = Game.new(order, dealer, seed)

        note =
          if out == [],
            do: "Ván #{st.round + 1}: #{name_of(st, dealer)} làm cái.",
            else:
              "Ván #{st.round + 1}: #{name_of(st, dealer)} làm cái. Thiếu vàng, ngồi ngoài: #{Enum.map_join(out, ", ", &name_of(st, &1))}."

        st = %{
          st
          | dealer: dealer,
            round: st.round + 1,
            deltas: %{},
            seeds: seeds,
            note: note,
            proposal: nil,
            shown: %{},
            deal_until: now() + deal_ms(st, length(order))
        }

        {:reply, :ok, after_move(st, g, true)}
    end
  end

  # nhà cái ván tới: xoay vòng thì người ngồi sau cái ván trước; cố định thì người đã chọn (rời bàn thì chủ phòng)
  defp next_dealer(st) do
    seated = Enum.map(st.seats, & &1.id)

    cond do
      st.mode == :rotate and st.round > 0 -> next_after(seated, st.dealer)
      st.dealer in seated -> st.dealer
      true -> st.host
    end
  end

  defp next_after(seated, cur) do
    case Enum.find_index(seated, &(&1 == cur)) do
      nil -> hd(seated)
      i -> Enum.at(seated, rem(i + 1, length(seated)))
    end
  end

  defp act(st, uid, action) do
    g = st.game

    cond do
      g == nil or g.phase == :done ->
        {:error, "Chưa có ván."}

      true ->
        res =
          case action do
            :draw -> Game.draw(g, uid)
            :stand -> Game.stand(g, uid)
            {:check, t} when uid == g.dealer -> Game.check(g, t)
            :check_all when uid == g.dealer -> Game.check_all(g)
            _ -> {:error, "Chỉ nhà cái xét bài."}
          end

        case res do
          {:ok, g, _} -> {:ok, after_move(st, g)}
          err -> err
        end
    end
  end

  # sau mỗi nước: xong ván thì trả vàng; đặt lại đồng hồ; máy chơi tới lượt thì hẹn giờ đánh
  defp after_move(st, g, lobby? \\ false) do
    bot_talk(st, g)
    st = %{st | game: g}
    st = if g.phase == :done, do: settle(st), else: st
    st = st |> reset_timer() |> schedule_bot()
    changed(st, lobby? or g.phase == :done)
  end

  # máy chơi nói câu Tết (HacLong.TienLen.Tet, mục "bots"): lúc chia, lúc bị xét; hiện bong bóng trên ghế
  defp bot_talk(st, g) do
    old = (st.game && st.game.results) || %{}
    new_game? = st.game == nil or (st.game.phase == :done and g.phase != :done)

    lines =
      if new_game? do
        for s <- st.seats,
            s.bot,
            :rand.uniform(3) == 1,
            t = HacLong.TienLen.Tet.bot_say(:start, :xd),
            do: {s, t}
      else
        for s <- st.seats,
            s.bot,
            r = g.results[s.id],
            not Map.has_key?(old, s.id),
            :rand.uniform(2) == 1 do
          kind = Game.value(g.hands[s.id]).kind

          trig =
            cond do
              r.outcome == :win and kind in [:xi_bang, :xi_dach, :ngu_linh] -> :special
              r.outcome == :win -> :win
              r.outcome == :lose -> :lose
              true -> nil
            end

          {s, trig && HacLong.TienLen.Tet.bot_say(trig, :xd)}
        end
      end

    for {s, text} <- lines, text do
      msg = %{
        id: System.unique_integer([:positive, :monotonic]),
        user_id: nil,
        name: s.name,
        text: text,
        seat: s.id,
        bot: true,
        at: DateTime.utc_now(:second)
      }

      Phoenix.PubSub.broadcast(HacLong.PubSub, topic(st.id), {:xd_chat, st.id, msg})
    end
  end

  defp settle(st) do
    g = st.game

    debts =
      for {s, r} <- g.results, r.outcome != :push, r.mult > 0, st.stake > 0 do
        amount = r.mult * st.stake

        if r.outcome == :win,
          do: %{from: g.dealer, to: s, amount: amount, reason: :xidach},
          else: %{from: s, to: g.dealer, amount: amount, reason: :xidach}
      end

    paid =
      case Gold.settle("xd:#{st.id}:#{st.born}:#{st.round}", debts, "XIDACH #{st.id}") do
        {:ok, list} when is_list(list) -> list
        _ -> []
      end

    deltas =
      Enum.reduce(paid, %{}, fn d, acc ->
        acc
        |> Map.update(d.from, -d.amount, &(&1 - d.amount))
        |> Map.update(d.to, d.amount, &(&1 + d.amount))
      end)

    st = %{st | deltas: deltas}
    record(st)
    st
  end

  # lưu ván để xem lại (HacLong.XiDach.Records): bài cả bàn đã lật, kết quả, tiền +/-
  defp record(st) do
    seats =
      for s <- render(st, nil).seats, s.in_game do
        %{s | dealer: s.game_dealer}
      end

    HacLong.XiDach.Records.record(%{
      room_id: st.id,
      ref: "xd:#{st.id}:#{st.born}:#{st.round}",
      stake: st.stake,
      round: st.round,
      dealer: st.game.dealer,
      players: seats
    })
  end

  defp reset_timer(st) do
    if st.timer, do: Process.cancel_timer(st.timer)

    if playing?(st) do
      # lượt đầu ván: cộng thời gian lá bay khi chia (người chưa thấy bài thì chưa đếm giờ)
      ms = turn_length(st) + deal_left(st)
      %{st | timer: Process.send_after(self(), :turn, ms), deadline: now() + ms, turn_total: ms}
    else
      %{st | timer: nil, deadline: nil}
    end
  end

  @doc false
  # lượt nhà cái dài hơn, theo số nhà con chưa xét (RULES.xidach.dealer_*); nhà con giữ turn_ms
  def turn_length(%{game: %{phase: :dealer} = g} = st) do
    c = cfg()
    pending = Enum.count(g.players, &(not Map.has_key?(g.results, &1)))
    base = Map.get(st, :dealer_ms) || c.dealer_turn_ms
    min(base + c.dealer_per_player_ms * pending, max(base, c.dealer_turn_max_ms))
  end

  def turn_length(st), do: st.turn_ms

  # Chia bài (DECISIONS "Sòng bài: chờ chia bài xong"): client cho 2 lá bay tới mỗi người (xidach.js `runFlights`: mỗi lá
  # trễ 90 ms, bay 360 ms); máy chưa rút, đồng hồ lượt chưa chạy tới khi lá cuối tới nơi. Tắt trong test (`:xidach_deal_wait`, hoặc
  # `Room.open(deal_wait: …)` cho từng bàn).
  @deal_card_ms 90
  @deal_tail_ms 700
  defp deal_ms(st, n) do
    if Map.get(st, :deal_wait, true),
      do: 2 * n * @deal_card_ms + @deal_tail_ms,
      else: 0
  end

  defp deal_left(st), do: max((Map.get(st, :deal_until) || 0) - now(), 0)

  defp schedule_bot(st) do
    if st.bot_timer, do: Process.cancel_timer(st.bot_timer)

    if playing?(st) and bot?(st.game.current),
      do: %{st | bot_timer: Process.send_after(self(), :bot, max(st.bot_ms, deal_left(st)))},
      else: %{st | bot_timer: nil}
  end

  # máy: nhà con non thì rút, 16 trở lên dằn; nhà cái rút tới bot_dealer_stop rồi xét hết
  defp bot_move(st) do
    g = st.game

    if playing?(st) and bot?(g.current) do
      v = Game.value(g.hands[g.current])
      easy? = Enum.any?(st.seats, &(&1.id == g.current and Map.get(&1, :level) == :easy))

      res =
        cond do
          g.phase == :players and v.points < 16 ->
            Game.draw(g, g.current)

          # máy dễ: 16–17 vẫn hay rút thêm (dễ quắc); làm cái thì đủ điểm là xét luôn
          easy? and g.phase == :players and v.points <= 17 and v.kind == :normal and
              :rand.uniform(2) == 1 ->
            Game.draw(g, g.current)

          easy? and g.phase == :dealer and Game.dealer_ready?(g) ->
            Game.check_all(g)

          g.phase == :players ->
            Game.stand(g, g.current)

          v.kind in [:quac, :ngu_linh] or length(g.hands[g.dealer]) >= 5 ->
            Game.check_all(g)

          v.points < cfg().bot_dealer_stop or not Game.dealer_ready?(g) ->
            Game.draw(g, g.dealer)

          true ->
            Game.check_all(g)
        end

      case res do
        {:ok, g, _} -> after_move(st, g)
        _ -> st
      end
    else
      st
    end
  end

  # ---------- ghế ----------

  defp remove_seat(st, uid) do
    if Enum.any?(st.seats, &(&1.id == uid)) do
      st =
        if playing?(st) do
          {g, _} = Game.remove(st.game, uid)
          after_move(st, g)
        else
          st
        end

      seats = Enum.reject(st.seats, &(&1.id == uid))
      host = if st.host == uid, do: Enum.find_value(seats, &(not &1.bot && &1.id)), else: st.host
      dealer = if st.dealer == uid and not playing?(st), do: host, else: st.dealer

      proposal =
        if st.proposal && uid in [st.proposal.to, st.proposal.from], do: nil, else: st.proposal

      st = %{st | seats: seats, host: host, dealer: dealer, proposal: proposal}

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

  # hiệu ứng cho cả bàn (biểu cảm, ném đồ): không đổi trạng thái bàn
  defp fx(st, payload) do
    Phoenix.PubSub.broadcast(HacLong.PubSub, topic(st.id), {:xd_fx, st.id, payload})
    st
  end

  defp update_seat(st, uid, fun),
    do: %{st | seats: Enum.map(st.seats, &if(&1.id == uid, do: fun.(&1), else: &1))}

  defp name_of(st, uid), do: Enum.find_value(st.seats, "Người đã rời", &(&1.id == uid && &1.name))

  defp bot?(id), do: is_binary(id) and String.starts_with?(id, "bot:")

  defp changed(st, lobby? \\ false) do
    Phoenix.PubSub.broadcast(HacLong.PubSub, topic(st.id), {:xd_updated, st.id})
    if lobby?, do: lobby()
    st
  end

  defp lobby, do: Phoenix.PubSub.broadcast(HacLong.PubSub, lobby_topic(), :xd_lobby)

  defp now, do: System.monotonic_time(:millisecond)

  defp codes(cards), do: Enum.map(cards, &Card.to_code/1)

  # ---------- hiển thị ----------

  # bài của `s` mà `uid` thấy: của mình; người đã có kết quả (đã lật / đã xét); ván xong thì thấy hết; nhà cái lộ
  # cho nhà con đã được xét
  defp visible?(g, uid, s) do
    s == uid or g.phase == :done or Map.has_key?(g.results, s) or
      (s == g.dealer and Map.has_key?(g.results, uid))
  end

  @doc false
  def render(st, uid) do
    g = st.game
    me = Enum.find(st.seats, &(&1.id == uid))

    bal =
      if st.stake > 0,
        do: Gold.balances(Enum.filter(Enum.map(st.seats, & &1.id), &is_integer/1)),
        else: %{}

    dealer = if playing?(st), do: g.dealer, else: next_dealer(st)
    dealer_view = g && g.dealer == uid && g.phase == :dealer

    seats =
      for s <- st.seats do
        hand = g && g.hands[s.id]
        show = hand != nil and visible?(g, uid, s.id)
        val = if show, do: Game.value(hand)
        res = g && g.results[s.id]

        %{
          id: s.id,
          name: s.name,
          bot: s.bot,
          back: s.back,
          connected: s.connected,
          host: s.id == st.host,
          dealer: s.id == dealer,
          game_dealer: g != nil and g.dealer == s.id,
          in_game: hand != nil,
          count: hand && length(hand),
          cards: if(show, do: codes(hand)),
          # lá tự khoe (mọi người thấy; lá còn lại vẫn úp)
          shown:
            if(hand,
              do: Enum.filter(codes(hand), &(&1 in Map.get(st.shown, s.id, MapSet.new()))),
              else: []
            ),
          points: val && val.points,
          kind: val && val.kind,
          stood: g != nil and MapSet.member?(g.stood, s.id),
          result: res && %{outcome: res.outcome, mult: res.mult, why: res.why},
          gold: Map.get(bal, s.id),
          delta: Map.get(st.deltas, s.id)
        }
      end

    %{
      id: st.id,
      stake: st.stake,
      private: st.private,
      host: st.host,
      mode: st.mode,
      dealer: dealer,
      me: if(me, do: uid),
      round: st.round,
      status: if(playing?(st), do: "playing", else: "waiting"),
      phase: g && g.phase,
      current: playing?(st) && g.current,
      turn_ms_left: st.deadline && max(0, st.deadline - now()),
      turn_ms_total: st.deadline && st.turn_total,
      proposal: st.proposal,
      note: st.note,
      dealer_ready: dealer_view && Game.dealer_ready?(g),
      deck: g && length(g.deck),
      seats: seats
    }
  end
end
