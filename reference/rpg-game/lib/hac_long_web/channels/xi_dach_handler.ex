defmodule HacLongWeb.XiDachHandler do
  @moduledoc """
  Bàn Xì Dách qua kênh `game` (DECISIONS "Xì Dách: bàn, nhà cái, tiền"). Client gửi `"xd"` với `op`:

  | op | tham số | việc |
  |---|---|---|
  | `lobby` | | các bàn công khai + bàn đang ngồi; nghe cập nhật sảnh |
  | `create` | `stake`, `private`, `dealer_mode` (`rotate` / `host`) | mở bàn rồi ngồi vào |
  | `join` / `leave` / `view` | `id` | ngồi / rời / xem bàn |
  | `start` | | chủ phòng chia bài |
  | `draw` / `stand` | | rút / dằn (nhà con tới lượt; nhà cái chỉ rút) |
  | `check` / `check_all` | `target` | nhà cái xét một người / xét hết |
  | `show` | `cards` (mã lá) | khoe bài: lật các lá của mình cho cả bàn xem |
  | `add_bot` / `remove_bot` | `id` | chủ phòng, chỉ bàn cược 0 |
  | `rotate` / `propose` / `answer` | `target` / `yes` | đổi nhà cái xoay vòng / đề xuất người làm cái / trả lời |
  | `watch` / `unwatch` | `id` | xem bàn (không thấy bài ai chưa lật) |
  | `peek` / `admin_close` | `id` | quản trị: xem bài cả bàn mình ngồi + lá sắp bốc / đóng bàn |

  Sự kiện đẩy xuống: `"xd"` (`%{id, view}` sau mỗi thay đổi; `closed: true` khi bàn bị đóng), `"xd_lobby"`.
  """
  import Phoenix.Channel
  import Phoenix.Socket, only: [assign: 3]

  alias HacLong.Game.Session
  alias HacLong.TienLen.Shop
  alias HacLong.XiDach.Room

  def handle_in(%{"op" => op} = p, socket) do
    case op(op, p, socket.assigns.user_id, socket) do
      {:ok, reply, socket} -> {:reply, {:ok, reply}, socket}
      {:error, msg, socket} -> {:reply, {:error, %{msg: msg}}, socket}
    end
  end

  def handle_in(_p, socket), do: {:reply, {:error, %{msg: "Lệnh không hợp lệ."}}, socket}

  # vào lại game (tải lại trang, ra app khác lâu): đang ngồi bàn nào thì ngồi lại
  defp op("resume", _p, uid, socket) do
    case socket.assigns[:xd_room] || Room.room_of(uid) do
      nil -> {:ok, %{}, socket}
      id -> sit(id, uid, socket)
    end
  end

  defp op("lobby", _p, _uid, socket) do
    socket =
      if socket.assigns[:xd_lobby] do
        socket
      else
        Phoenix.PubSub.subscribe(HacLong.PubSub, Room.lobby_topic())
        assign(socket, :xd_lobby, true)
      end

    c = HacLong.Game.Data.rules().xidach

    {:ok,
     %{
       rooms: Room.list(),
       room: socket.assigns[:xd_room],
       stake_max: c.stake_max,
       min_balance_mult: c.min_balance_mult,
       max_seats: c.max_seats,
       phrases: HacLong.TienLen.Chat.phrases(),
       reactions: HacLong.TienLen.Chat.reactions(),
       throws: HacLong.TienLen.Throws.items(),
       tet: HacLong.TienLen.Tet.client()
     }, socket}
  end

  defp op("create", p, uid, socket) do
    mode = if p["dealer_mode"] == "rotate", do: :rotate, else: :host

    case Room.open(stake: int(p["stake"]), private: p["private"] == true, dealer_mode: mode) do
      {:ok, id} -> sit(id, uid, socket)
      {:error, msg} when is_binary(msg) -> {:error, msg, socket}
      _ -> {:error, "Không mở được bàn.", socket}
    end
  end

  defp op("join", %{"id" => id}, uid, socket) when is_binary(id),
    do: sit(String.upcase(String.trim(id)), uid, socket)

  defp op("leave", _p, uid, socket) do
    case socket.assigns[:xd_room] do
      nil ->
        {:ok, %{}, socket}

      id ->
        Room.leave(id, uid)
        {:ok, %{}, drop(socket, :xd_room)}
    end
  end

  defp op("view", _p, uid, socket) do
    case socket.assigns[:xd_room] do
      nil -> {:error, "Bạn chưa ngồi bàn nào.", socket}
      id -> reply_view(id, Room.view(id, uid), socket)
    end
  end

  defp op("start", _p, uid, socket), do: room(socket, &Room.start_game(&1, uid))
  defp op("draw", _p, uid, socket), do: room(socket, &Room.draw(&1, uid))
  defp op("stand", _p, uid, socket), do: room(socket, &Room.stand(&1, uid))
  defp op("check", p, uid, socket), do: room(socket, &Room.check(&1, uid, p["target"]))
  defp op("check_all", _p, uid, socket), do: room(socket, &Room.check_all(&1, uid))
  defp op("show", p, uid, socket), do: room(socket, &Room.show(&1, uid, p["cards"]))

  defp op("add_bot", p, uid, socket),
    do: room(socket, &Room.add_bot(&1, uid, if(p["level"] == "easy", do: :easy, else: :normal)))

  defp op("stake", p, uid, socket), do: room(socket, &Room.set_stake(&1, uid, int(p["stake"])))

  defp op("private", p, uid, socket),
    do: room(socket, &Room.set_private(&1, uid, p["private"] == true))

  # mời bạn: tin riêng kèm mã bàn; người nhận bấm 🂡 Vào bàn (client nhận ra `🂡 … [mã]`)
  defp op("friends", _p, uid, socket) do
    friends =
      uid
      |> HacLong.Friends.list()
      |> Map.get(:friends, [])
      |> Enum.map(&Map.take(&1, [:id, :name, :level, :online]))
      |> Enum.sort_by(&{!&1.online, &1.name})

    {:ok, %{friends: friends}, socket}
  end

  defp op("invite", p, uid, socket) do
    with id when is_binary(id) <- socket.assigns[:xd_room] || {:error, "Bạn chưa ngồi bàn nào."},
         to when is_integer(to) <- p["uid"] || {:error, "Không tìm thấy người này."},
         :ok <- invite_rate(uid),
         %{} = v <- Room.view(id, uid),
         {:ok, _msg} <- HacLong.Friends.send_message(uid, to, invite_text(id, v.stake)) do
      {:ok, %{}, socket}
    else
      {:error, msg} when is_binary(msg) -> {:error, msg, socket}
      _ -> {:error, "Chưa mời được, thử lại.", socket}
    end
  end

  defp op("remove_bot", p, uid, socket), do: room(socket, &Room.remove_bot(&1, uid, p["id"]))
  defp op("rotate", _p, uid, socket), do: room(socket, &Room.set_rotate(&1, uid))
  defp op("propose", p, uid, socket), do: room(socket, &Room.propose(&1, uid, p["target"]))
  defp op("answer", p, uid, socket), do: room(socket, &Room.answer(&1, uid, p["yes"] == true))

  # ván đã chơi (HacLong.XiDach.Records): danh sách / một ván (chỉ người đã ngồi trong ván)
  defp op("history", _p, uid, socket),
    do: {:ok, %{games: HacLong.XiDach.Records.list(uid)}, socket}

  defp op("game", p, uid, socket) do
    case HacLong.XiDach.Records.get(int(p["id"]), uid) do
      nil -> {:error, "Không tìm thấy ván này.", socket}
      g -> {:ok, %{game: g}, socket}
    end
  end

  defp op("react", p, uid, socket), do: room(socket, &Room.react(&1, uid, p["emoji"]))
  defp op("throw", p, uid, socket), do: room(socket, &Room.throw(&1, uid, p["to"], p["item"]))

  defp op("lixi", p, uid, socket),
    do: room(socket, &Room.lixi(&1, uid, p["to"], int(p["amount"])))

  defp op("chat", p, uid, socket) do
    with id when is_binary(id) <- socket.assigns[:xd_room] || {:error, "Bạn chưa ngồi bàn nào."},
         :ok <-
           if(HacLong.Accounts.muted?(HacLong.Accounts.get_user(uid)),
             do: {:error, "Bạn đang bị cấm chat."},
             else: :ok
           ),
         {:ok, msg} <- HacLong.TienLen.Chat.prepare(uid, name(uid), p["text"]),
         :ok <- Room.chat(id, uid, msg) do
      {:ok, %{}, socket}
    else
      {:error, msg} when is_binary(msg) -> {:error, msg, socket}
      {:error, :chat_too_fast} -> {:error, "Nhắn chậm thôi.", socket}
      _ -> {:error, "Tin nhắn không hợp lệ.", socket}
    end
  end

  defp op("chat_history", _p, uid, socket) do
    case socket.assigns[:xd_room] && Room.chat_history(socket.assigns[:xd_room], uid) do
      {:ok, msgs} -> {:ok, %{chat: msgs}, socket}
      _ -> {:ok, %{chat: []}, socket}
    end
  end

  defp op("peek", _p, uid, socket) do
    id = socket.assigns[:xd_room]

    if socket.assigns[:role] == "admin" and id,
      do: {:ok, Room.peek(id, uid), socket},
      else: {:error, "Không được phép.", socket}
  end

  defp op("admin_close", %{"id" => id}, _uid, socket) when is_binary(id) do
    if socket.assigns[:role] == "admin" do
      Room.admin_close(id)
      {:ok, %{}, socket}
    else
      {:error, "Không được phép.", socket}
    end
  end

  defp op("watch", %{"id" => id}, _uid, socket) when is_binary(id) do
    case Room.view(id, nil) do
      %{} = v ->
        socket = drop(socket, :xd_watch)
        Phoenix.PubSub.subscribe(HacLong.PubSub, Room.topic(id))
        {:ok, %{id: id, view: v}, assign(socket, :xd_watch, id)}

      {:error, msg} ->
        {:error, msg, socket}
    end
  end

  defp op("unwatch", _p, _uid, socket), do: {:ok, %{}, drop(socket, :xd_watch)}

  defp op(_op, _p, _uid, socket), do: {:error, "Lệnh không hợp lệ.", socket}

  @doc "Chữ của lời mời (client tìm `[mã bàn]` sau 🂡 để hiện nút Vào bàn)."
  def invite_text(room_id, stake) do
    bet = if stake > 0, do: "cược #{stake} vàng", else: "chơi vui"
    "🂡 Mời bạn vào bàn Xì Dách [#{room_id}] · #{bet}"
  end

  defp invite_rate(uid) do
    case HacLong.RateLimit.hit({:xd_invite, uid}, 10, 60_000) do
      :ok -> :ok
      _ -> {:error, "Mời chậm thôi, chờ chút rồi mời tiếp."}
    end
  end

  # ---------- tin từ bàn / sảnh ----------

  @doc "Tin PubSub của Xì Dách: `{:noreply, socket}`, hoặc `:skip` nếu không phải."
  def handle_info({:xd_updated, id}, socket) do
    v =
      cond do
        socket.assigns[:xd_room] == id -> Room.view(id, socket.assigns.user_id)
        socket.assigns[:xd_watch] == id -> Room.view(id, nil)
        true -> nil
      end

    if is_map(v), do: push(socket, "xd", %{id: id, view: v})
    {:noreply, socket}
  end

  def handle_info({:xd_closed, id}, socket) do
    if id in [socket.assigns[:xd_room], socket.assigns[:xd_watch]] do
      push(socket, "xd", %{id: id, view: nil, closed: true})
      {:noreply, socket |> drop(:xd_room) |> drop(:xd_watch)}
    else
      {:noreply, socket}
    end
  end

  def handle_info({:xd_fx, id, payload}, socket) do
    if id in [socket.assigns[:xd_room], socket.assigns[:xd_watch]],
      do: push(socket, "xd_fx", payload)

    {:noreply, socket}
  end

  def handle_info({:xd_chat, id, msg}, socket) do
    if id == socket.assigns[:xd_room], do: push(socket, "xd_chat", msg)
    {:noreply, socket}
  end

  def handle_info(:xd_lobby, socket) do
    if socket.assigns[:xd_lobby], do: push(socket, "xd_lobby", %{})
    {:noreply, socket}
  end

  def handle_info(_msg, _socket), do: :skip

  # ---------- tiện ích ----------

  defp sit(id, uid, socket) do
    socket =
      case socket.assigns[:xd_room] do
        nil -> socket
        ^id -> socket
        old -> Room.leave(old, uid) && drop(socket, :xd_room)
      end

    case Room.join(id, uid, name(uid), Shop.equipped(uid)["card_back"]) do
      :ok ->
        if socket.assigns[:xd_room] != id and socket.assigns[:xd_watch] != id,
          do: Phoenix.PubSub.subscribe(HacLong.PubSub, Room.topic(id))

        socket = socket |> assign(:xd_room, id)
        reply_view(id, Room.view(id, uid), socket)

      {:error, msg} ->
        {:error, msg, socket}
    end
  end

  defp reply_view(_id, {:error, msg}, socket), do: {:error, msg, socket}
  defp reply_view(id, v, socket), do: {:ok, %{id: id, view: v}, socket}

  defp room(socket, fun) do
    case socket.assigns[:xd_room] do
      nil ->
        {:error, "Bạn chưa ngồi bàn nào.", socket}

      id ->
        case fun.(id) do
          :ok -> {:ok, %{}, socket}
          {:error, msg} -> {:error, msg, socket}
        end
    end
  end

  # bỏ nghe bàn (trừ khi vẫn ngồi / xem chính bàn đó)
  defp drop(socket, key) do
    other = if key == :xd_room, do: :xd_watch, else: :xd_room

    case socket.assigns[key] do
      nil ->
        socket

      id ->
        if socket.assigns[other] != id,
          do: Phoenix.PubSub.unsubscribe(HacLong.PubSub, Room.topic(id))

        assign(socket, key, nil)
    end
  end

  defp name(uid) do
    case Session.get(uid) do
      %{name: name} -> name
      _ -> "Người chơi #{uid}"
    end
  end

  defp int(v) when is_integer(v), do: v

  defp int(v) when is_binary(v) do
    case Integer.parse(v) do
      {n, ""} -> n
      _ -> -1
    end
  end

  defp int(_), do: 0
end
