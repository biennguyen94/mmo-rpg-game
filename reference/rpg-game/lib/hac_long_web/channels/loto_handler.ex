defmodule HacLongWeb.LotoHandler do
  @moduledoc """
  Bàn Lô tô qua kênh `game` (DECISIONS "Lô tô"). Client gửi `"lt"` với `op`:
  `lobby`, `create` (`mode` gold / fun, `price`, `private`), `join` / `leave` / `view` / `resume`, `start` (chủ bàn mở bán),
  `tickets` (`n` tờ), `ready`, `kinh`, `manual` (`on`: dò tay), `history` / `game`, `add_bot` / `remove_bot`, `refill`,
  `admin_close`. Chỉ mở khi `HacLong.TienLen.Tet.loto_open?/0` (quản trị mở, hoặc theo lịch Tết).
  Đẩy xuống: `"lt"` (`%{id, view}`; `closed: true` khi bàn bị đóng), `"lt_fx"` (hô số, kinh, kết quả, nói), `"lt_lobby"`.
  """
  import Phoenix.Channel
  import Phoenix.Socket, only: [assign: 3]

  alias HacLong.Loto.Room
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
      if socket.assigns[:lt_lobby] do
        socket
      else
        Phoenix.PubSub.subscribe(HacLong.PubSub, Room.lobby_topic())
        assign(socket, :lt_lobby, true)
      end

    c = HacLong.Loto.Settings.cfg()

    {:ok,
     %{
       open: Tet.loto_open?(),
       rooms: Room.list(),
       room: socket.assigns[:lt_room],
       max_seats: c.max_seats,
       prices: c.prices,
       fun_prices: c.fun_prices,
       max_tickets: c.max_tickets,
       house_cut: c.house_cut,
       tet: Tet.client()
     }, socket}
  end

  defp op("create", p, uid, socket) do
    if Tet.loto_open?() do
      case Room.open(
             mode: if(p["mode"] == "gold", do: :gold, else: :fun),
             private: p["private"] == true,
             price: p["price"]
           ) do
        {:ok, id} -> sit(id, uid, socket)
        {:error, msg} when is_binary(msg) -> {:error, msg, socket}
        _ -> {:error, "Không mở được bàn.", socket}
      end
    else
      {:error, "Lô tô chưa mở (chỉ có dịp Tết hoặc khi quản trị mở).", socket}
    end
  end

  defp op("join", %{"id" => id}, uid, socket) when is_binary(id) do
    if Tet.loto_open?() or socket.assigns[:lt_room] == id,
      do: sit(String.upcase(String.trim(id)), uid, socket),
      else: {:error, "Lô tô chưa mở.", socket}
  end

  defp op("resume", _p, uid, socket) do
    case socket.assigns[:lt_room] || Room.room_of(uid) do
      nil -> {:ok, %{}, socket}
      id -> sit(id, uid, socket)
    end
  end

  defp op("leave", _p, uid, socket) do
    case socket.assigns[:lt_room] do
      nil ->
        {:ok, %{}, socket}

      id ->
        Room.leave(id, uid)
        Phoenix.PubSub.unsubscribe(HacLong.PubSub, Room.topic(id))
        {:ok, %{}, assign(socket, :lt_room, nil)}
    end
  end

  defp op("view", _p, uid, socket) do
    case socket.assigns[:lt_room] do
      nil -> {:error, "Bạn chưa ngồi bàn nào.", socket}
      id -> reply_view(id, Room.view(id, uid), socket)
    end
  end

  defp op("tickets", p, uid, socket), do: room(socket, &Room.tickets(&1, uid, p["n"]))
  defp op("start", _p, uid, socket), do: room(socket, &Room.start(&1, uid))
  defp op("ready", _p, uid, socket), do: room(socket, &Room.ready(&1, uid))
  defp op("kinh", _p, uid, socket), do: room(socket, &Room.kinh(&1, uid))
  defp op("manual", p, uid, socket), do: room(socket, &Room.manual(&1, uid, p["on"] == true))

  # ván đã chơi (HacLong.Loto.Records)
  defp op("history", _p, uid, socket),
    do: {:ok, %{games: HacLong.Loto.Records.list(uid)}, socket}

  defp op("game", p, uid, socket) do
    case HacLong.Loto.Records.get(if(is_integer(p["id"]), do: p["id"], else: -1), uid) do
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

  @doc "Tin PubSub của Lô tô: `{:noreply, socket}`, hoặc `:skip`."
  def handle_info({:lt_updated, id}, socket) do
    if socket.assigns[:lt_room] == id do
      case Room.view(id, socket.assigns.user_id) do
        %{} = v -> push(socket, "lt", %{id: id, view: v})
        _ -> :ok
      end
    end

    {:noreply, socket}
  end

  def handle_info({:lt_fx, id, payload}, socket) do
    if socket.assigns[:lt_room] == id, do: push(socket, "lt_fx", payload)
    {:noreply, socket}
  end

  def handle_info({:lt_closed, id}, socket) do
    if socket.assigns[:lt_room] == id do
      push(socket, "lt", %{id: id, view: nil, closed: true})
      {:noreply, assign(socket, :lt_room, nil)}
    else
      {:noreply, socket}
    end
  end

  def handle_info(:lt_lobby, socket) do
    if socket.assigns[:lt_lobby], do: push(socket, "lt_lobby", %{})
    {:noreply, socket}
  end

  def handle_info(_msg, _socket), do: :skip

  # ---------- tiện ích ----------

  defp sit(id, uid, socket) do
    socket =
      case socket.assigns[:lt_room] do
        nil ->
          socket

        ^id ->
          socket

        old ->
          Room.leave(old, uid) && Phoenix.PubSub.unsubscribe(HacLong.PubSub, Room.topic(old)) &&
            assign(socket, :lt_room, nil)
      end

    case Room.join(id, uid, name(uid)) do
      :ok ->
        if socket.assigns[:lt_room] != id,
          do: Phoenix.PubSub.subscribe(HacLong.PubSub, Room.topic(id))

        socket = assign(socket, :lt_room, id)
        reply_view(id, Room.view(id, uid), socket)

      {:error, msg} ->
        {:error, msg, socket}
    end
  end

  defp reply_view(_id, {:error, msg}, socket), do: {:error, msg, socket}
  defp reply_view(id, v, socket), do: {:ok, %{id: id, view: v}, socket}

  defp room(socket, fun) do
    case socket.assigns[:lt_room] do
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
