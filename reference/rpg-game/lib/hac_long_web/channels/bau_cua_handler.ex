defmodule HacLongWeb.BauCuaHandler do
  @moduledoc """
  Bàn Bầu Cua Tôm Cá qua kênh `game` (DECISIONS "Bầu Cua Tôm Cá"). Client gửi `"bc"` với `op`:
  `lobby`, `create` (`mode` gold / fun, `private`), `join` / `leave` / `view` / `resume`, `bet` (`sym`, `amount`), `clear`,
  `roll` / `open` (nhà cái), `ready`, `dealer_mode` (`rotate` / `fixed`), `propose` (`target`) / `answer` (`yes`),
  `add_bot` / `remove_bot`, `refill` (chơi vui hết xu), `admin_close`.
  Chỉ mở khi `HacLong.TienLen.Tet.baucua_open?/0` (quản trị mở, hoặc theo lịch Tết).
  Đẩy xuống: `"bc"` (`%{id, view}`; `closed: true` khi bàn bị đóng), `"bc_fx"` (chip bay, lắc, kết quả), `"bc_lobby"`.
  """
  import Phoenix.Channel
  import Phoenix.Socket, only: [assign: 3]

  alias HacLong.BauCua.Room
  alias HacLong.Game.Session
  alias HacLong.TienLen.Tet

  def handle_in(%{"op" => op} = p, socket) do
    case op(op, p, socket.assigns.user_id, socket) do
      {:ok, reply, socket} -> {:reply, {:ok, reply}, socket}
      {:error, msg, socket} -> {:reply, {:error, %{msg: msg}}, socket}
    end
  end

  def handle_in(_p, socket), do: {:reply, {:error, %{msg: "Lệnh không hợp lệ."}}, socket}

  defp op("lobby", _p, _uid, socket) do
    socket =
      if socket.assigns[:bc_lobby] do
        socket
      else
        Phoenix.PubSub.subscribe(HacLong.PubSub, Room.lobby_topic())
        assign(socket, :bc_lobby, true)
      end

    c = HacLong.Game.Data.rules().baucua

    {:ok,
     %{
       open: Tet.baucua_open?(),
       rooms: Room.list(),
       room: socket.assigns[:bc_room],
       max_seats: c.max_seats,
       tet: Tet.client()
     }, socket}
  end

  defp op("create", p, uid, socket) do
    if Tet.baucua_open?() do
      case Room.open(
             mode: if(p["mode"] == "gold", do: :gold, else: :fun),
             private: p["private"] == true,
             dealer_mode: if(p["dealer_mode"] == "rotate", do: :rotate, else: :fixed)
           ) do
        {:ok, id} -> sit(id, uid, socket)
        {:error, msg} when is_binary(msg) -> {:error, msg, socket}
        _ -> {:error, "Không mở được bàn.", socket}
      end
    else
      {:error, "Bầu Cua chưa mở (chỉ có dịp Tết hoặc khi quản trị mở).", socket}
    end
  end

  defp op("join", %{"id" => id}, uid, socket) when is_binary(id) do
    if Tet.baucua_open?() or socket.assigns[:bc_room] == id,
      do: sit(String.upcase(String.trim(id)), uid, socket),
      else: {:error, "Bầu Cua chưa mở.", socket}
  end

  defp op("resume", _p, uid, socket) do
    case socket.assigns[:bc_room] || Room.room_of(uid) do
      nil -> {:ok, %{}, socket}
      id -> sit(id, uid, socket)
    end
  end

  defp op("leave", _p, uid, socket) do
    case socket.assigns[:bc_room] do
      nil ->
        {:ok, %{}, socket}

      id ->
        Room.leave(id, uid)
        Phoenix.PubSub.unsubscribe(HacLong.PubSub, Room.topic(id))
        {:ok, %{}, assign(socket, :bc_room, nil)}
    end
  end

  defp op("view", _p, uid, socket) do
    case socket.assigns[:bc_room] do
      nil -> {:error, "Bạn chưa ngồi bàn nào.", socket}
      id -> reply_view(id, Room.view(id, uid), socket)
    end
  end

  defp op("bet", p, uid, socket), do: room(socket, &Room.bet(&1, uid, p["sym"], p["amount"]))
  defp op("clear", _p, uid, socket), do: room(socket, &Room.clear_bets(&1, uid))
  defp op("roll", _p, uid, socket), do: room(socket, &Room.roll(&1, uid))
  defp op("ready", _p, uid, socket), do: room(socket, &Room.ready(&1, uid))
  defp op("open", _p, uid, socket), do: room(socket, &Room.open_bowl(&1, uid))

  # quản trị xem ẩn (như Tiến Lên / Xì Dách): hột dưới bát của bàn mình đang ngồi
  defp op("peek", _p, _uid, socket) do
    id = socket.assigns[:bc_room]

    if socket.assigns[:role] == "admin" and id,
      do: {:ok, %{dice: Room.peek(id)}, socket},
      else: {:error, "Không được phép.", socket}
  end

  defp op("dealer_mode", p, uid, socket),
    do:
      room(socket, &Room.set_mode(&1, uid, if(p["mode"] == "rotate", do: :rotate, else: :fixed)))

  defp op("propose", p, uid, socket), do: room(socket, &Room.propose(&1, uid, p["target"]))
  defp op("answer", p, uid, socket), do: room(socket, &Room.answer(&1, uid, p["yes"] == true))

  # ván đã chơi (HacLong.BauCua.Records)
  defp op("history", _p, uid, socket),
    do: {:ok, %{games: HacLong.BauCua.Records.list(uid)}, socket}

  defp op("game", p, uid, socket) do
    case HacLong.BauCua.Records.get(if(is_integer(p["id"]), do: p["id"], else: -1), uid) do
      nil -> {:error, "Không tìm thấy ván này.", socket}
      g -> {:ok, %{game: g}, socket}
    end
  end

  defp op("add_bot", _p, uid, socket), do: room(socket, &Room.add_bot(&1, uid))
  defp op("remove_bot", p, uid, socket), do: room(socket, &Room.remove_bot(&1, uid, p["id"]))
  defp op("refill", _p, uid, socket), do: room(socket, &Room.refill(&1, uid))

  defp op("admin_close", %{"id" => id}, _uid, socket) when is_binary(id) do
    if socket.assigns[:role] == "admin",
      do: Room.admin_close(id) && {:ok, %{}, socket},
      else: {:error, "Không được phép.", socket}
  end

  defp op(_op, _p, _uid, socket), do: {:error, "Lệnh không hợp lệ.", socket}

  # ---------- tin từ bàn / sảnh ----------

  @doc "Tin PubSub của Bầu Cua: `{:noreply, socket}`, hoặc `:skip`."
  def handle_info({:bc_updated, id}, socket) do
    if socket.assigns[:bc_room] == id do
      case Room.view(id, socket.assigns.user_id) do
        %{} = v -> push(socket, "bc", %{id: id, view: v})
        _ -> :ok
      end
    end

    {:noreply, socket}
  end

  def handle_info({:bc_fx, id, payload}, socket) do
    if socket.assigns[:bc_room] == id, do: push(socket, "bc_fx", payload)
    {:noreply, socket}
  end

  def handle_info({:bc_closed, id}, socket) do
    if socket.assigns[:bc_room] == id do
      push(socket, "bc", %{id: id, view: nil, closed: true})
      {:noreply, assign(socket, :bc_room, nil)}
    else
      {:noreply, socket}
    end
  end

  def handle_info(:bc_lobby, socket) do
    if socket.assigns[:bc_lobby], do: push(socket, "bc_lobby", %{})
    {:noreply, socket}
  end

  def handle_info(_msg, _socket), do: :skip

  # ---------- tiện ích ----------

  defp sit(id, uid, socket) do
    socket =
      case socket.assigns[:bc_room] do
        nil ->
          socket

        ^id ->
          socket

        old ->
          Room.leave(old, uid) && Phoenix.PubSub.unsubscribe(HacLong.PubSub, Room.topic(old)) &&
            assign(socket, :bc_room, nil)
      end

    case Room.join(id, uid, name(uid)) do
      :ok ->
        if socket.assigns[:bc_room] != id,
          do: Phoenix.PubSub.subscribe(HacLong.PubSub, Room.topic(id))

        socket = assign(socket, :bc_room, id)
        reply_view(id, Room.view(id, uid), socket)

      {:error, msg} ->
        {:error, msg, socket}
    end
  end

  defp reply_view(_id, {:error, msg}, socket), do: {:error, msg, socket}
  defp reply_view(id, v, socket), do: {:ok, %{id: id, view: v}, socket}

  defp room(socket, fun) do
    case socket.assigns[:bc_room] do
      nil ->
        {:error, "Bạn chưa ngồi bàn nào.", socket}

      id ->
        case fun.(id) do
          :ok -> {:ok, %{}, socket}
          {:error, msg} -> {:error, msg, socket}
        end
    end
  end

  defp name(uid) do
    case Session.get(uid) do
      %{name: name} -> name
      _ -> "Người chơi #{uid}"
    end
  end
end
