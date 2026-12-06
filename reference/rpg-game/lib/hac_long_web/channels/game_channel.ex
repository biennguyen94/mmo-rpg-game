defmodule HacLongWeb.GameChannel do
  @moduledoc """
  Kênh chơi game.

  - Client gửi `"cmd"` với payload `%{"act" => ..., ...}` (xem `HacLong.Game.Commands`;
    bước đi là `%{"act" => "move", "dir" => "up" | "down" | "left" | "right"}`) và nhận lại
    kết quả kèm trạng thái nhân vật mới.
  - Khi nhân vật đổi từ tab khác, server đẩy `"player"`.
  - Server đẩy `"map"` với quái và người chơi trên bản đồ nhân vật đang đứng, mỗi khi
    bản đồ đó thay đổi. Kênh tự chuyển theo dõi khi nhân vật sang bản đồ khác.
  - Chat thế giới: client gửi `"chat"` với `%{"text" => ...}`; server đẩy `"chat"` (một tin)
    cho mọi người và `"chat_history"` (các tin gần nhất) lúc mới vào.
  - `"leaderboard"`: trả về các bảng xếp hạng và hạng của mình.
  - Server đẩy `"world_boss"` (trạng thái trùm thế giới: còn sống, máu, top sát thương) mỗi
    khi thay đổi, và `"notice"` (`%{msg}`) khi có thông báo riêng (vd. nhận thưởng trùm).
  - `"block"` / `"unblock"` `%{"uid"}`: ẩn/hiện chat của một người; `"report"` `%{"id"}`: báo
    cáo một tin nhắn chat.
  - `"guild"` `%{"op" => ...}`: bang hội (xem `guild/3`); chat bang là `"chat"` với
    `"to" => "guild"`, server đẩy `"chat"` kèm `guild: true`; đổi bang thì server đẩy `"guild"`.
  - `"party"` `%{"op" => ...}`: tổ đội (`invite {uid}`, `accept`, `decline`, `leave`,
    `kick {uid}`, `info`); server đẩy `"party"` (tổ đội đổi), `"party_invite"` (có lời mời),
    `"shared"` (máu chung của trận đánh cùng). Chat tổ đội: `"chat"` với `"to" => "party"`.
  - `"train_find"` `{q}`: Võ Đường, tìm nhân vật theo tên để đánh bản sao (`{found: [...]}`); đánh là lệnh `"cmd"`
    `%{"act" => "train_start", "foe" => "player", "uid" => ...}`.
  - `"market"` `%{"q"}`: hàng đang bán ở chợ và hàng mình đang rao; rao bán, mua, rút về là
    lệnh `"cmd"` `market_sell {id, count, price}`, `market_buy {listing}`,
    `market_cancel {listing}` (đứng cạnh Chủ Chợ).
  - `"duel"` `%{"op" => "invite" | "accept" | "decline"}`: đấu trực tiếp giao hữu (`HacLong.Slay.duel_invite/2`); server
    đẩy `"duel_invite"` `%{from, name, level, cls, s}` cho người được mời.
  - `"trade"` `%{"op" => ...}`: giao dịch trực tiếp (`request {uid}`, `accept`, `decline`,
    `cancel`, `offer {offer: {items, gear, gold}}`, `ready`, `info`); server đẩy `"trade"`
    (`%{trade: bảng | nil}`) và `"trade_request"` (`%{from, name}`). Xem `HacLong.Trade`.
  - `"friends"` `%{"op" => ...}`: bạn bè (`list`, `request {uid | name}`, `accept {uid}`,
    `decline {uid}`, `remove {uid}`); server đẩy `"friends"` (`%{msg}`) khi danh sách đổi.
    `"dm"`: tin riêng (`history {uid}`, `send {uid, text}`); server đẩy `"dm"` (một tin, cả
    cho người gửi để các tab khác thấy). Xem `HacLong.Friends`.
  - `"inspect"` `%{"uid"}`: xem hồ sơ người chơi (cả của mình; `profile` theo `HacLong.Profile`).
  - `"mail"`: danh sách thư; server đẩy `"mail"` `%{unread}` khi có thư mới. Mở thư (nhận quà)
    là lệnh `"cmd"` `%{"act" => "mail_claim", "id" => ...}`.
  - `"admin"` `%{"op" => ...}` (chỉ tài khoản quản trị): xem/xử lý báo cáo, tra cứu, cấm chat,
    khóa tài khoản, thông báo, tặng quà qua hộp thư, gọi trùm thế giới. Xem `admin/3`.
  """
  require Logger
  use HacLongWeb, :channel

  alias HacLong.{
    Accounts,
    Chat,
    Friends,
    Guilds,
    Leaderboard,
    Mailbox,
    Market,
    Moderation,
    Party,
    RateLimit,
    Trade,
    WorldBoss
  }

  alias HacLong.Game.{
    Achievements,
    Chests,
    Daily,
    Data,
    Engine,
    Quests,
    Session,
    TradeOffer,
    Tutorial
  }

  alias HacLong.World.{Maps, MapServer}

  # mod: xử lý báo cáo, tra cứu, cấm chat, thông báo (không khóa tài khoản, không sửa nhân vật)
  @mod_ops ~w(reports lookup resolve mute unmute announce online)
  # chỉ đọc: không ghi admin_log
  @read_ops ~w(reports lookup accounts audit gold_log admin_log online gift_count gift_log pw_requests flags blood_moon adaptive
               bots_status health maintenance_get economy stats events_today ip_groups history notes announce_list
               drop_rates loto_settings poles admin_log_search admin_alerts)

  @impl true
  # Giao diện mở từ trước khi cập nhật server (mã phiên bản khác): từ chối, client tự tải lại trang.
  def join("game", params, socket) do
    if params["v"] == HacLongWeb.ClientVersion.current(),
      # client mới xin nhận nhân vật theo phần đổi (`patch/2`); test, công cụ khác nhận bản đầy đủ
      do: join_game(assign(socket, :patch, params["patch"] == true)),
      else: {:error, %{reason: "version", msg: "Đã có bản cập nhật, đang tải lại trang..."}}
  end

  defp join_game(socket) do
    uid = socket.assigns.user_id
    Phoenix.PubSub.subscribe(HacLong.PubSub, Session.topic(uid))
    Phoenix.PubSub.subscribe(HacLong.PubSub, Chat.topic())
    Phoenix.PubSub.subscribe(HacLong.PubSub, WorldBoss.topic())
    Phoenix.PubSub.subscribe(HacLong.PubSub, HacLong.LakeEvent.topic())
    Phoenix.PubSub.subscribe(HacLong.PubSub, HacLong.SkyEvent.topic())
    Phoenix.PubSub.subscribe(HacLong.PubSub, HacLong.BloodMoon.topic())
    Phoenix.PubSub.subscribe(HacLong.PubSub, HacLong.NamePack.topic())
    Phoenix.PubSub.subscribe(HacLong.PubSub, HacLong.Flags.topic())
    # Đài Vinh Danh, Bảng Truy Nã (DECISIONS "Đài Vinh Danh", "Bảng Truy Nã")
    Phoenix.PubSub.subscribe(HacLong.PubSub, "hof")
    Phoenix.PubSub.subscribe(HacLong.PubSub, "bounty")
    player = Session.attach(uid, self())
    send(self(), :push_map)
    blocked = Moderation.blocked(uid)
    gid = player && player[:guild] && player.guild.id
    if gid, do: Phoenix.PubSub.subscribe(HacLong.PubSub, Guilds.topic(gid))

    reply = %{
      username: socket.assigns.username,
      user_id: uid,
      # thấy tab Quản trị (mod hoặc admin); `role` cho biết được dùng lệnh nào
      admin: socket.assigns[:role] in ~w(mod admin),
      role: socket.assigns[:role] || "player",
      blocked: blocked,
      mail: Mailbox.unread(uid),
      party: party_view(uid),
      trade: Trade.of(uid),
      dm: Friends.unread(uid),
      # cài đặt giao diện theo tài khoản (DECISIONS "Tính năng C1–C6", C3)
      prefs: HacLong.Accounts.ui_prefs(uid),
      prefs_keys: HacLong.Game.Data.rules().ui_prefs.keys,
      # quốc kỳ cạnh tên (DECISIONS "Quốc kỳ cạnh tên"): tên nhân vật → mã cờ, và cờ của mình
      flags: HacLong.Flags.all(),
      my_flag: HacLong.Flags.mine(uid),
      flag_codes: HacLong.Flags.codes(),
      # tượng Đài Vinh Danh; tên → tổng vàng truy nã (dấu 💀 trên bản đồ)
      hof: HacLong.HallOfFame.statues(),
      bounties: HacLong.Bounty.totals(),
      player: present(player)
    }

    {:ok, reply,
     socket
     # bản nhân vật đã gửi lần cuối: trả lời lệnh / đẩy "player" sau đó chỉ gửi phần đổi (`patch/2`)
     |> assign(:sent, reply.player)
     |> assign(:map, nil)
     |> assign(:guild_id, gid)
     |> assign(:blocked, Moderation.blocked_ids(uid))}
  end

  @impl true
  def handle_in("cmd", %{} = cmd, socket) do
    {result, player} = Session.command(socket.assigns.user_id, cmd)
    socket = follow_map(socket, player)
    {payload, socket} = patch(socket, present(player))
    {:reply, {:ok, Map.merge(result, payload)}, socket}
  end

  def handle_in("chat", %{"text" => text} = payload, socket) do
    uid = socket.assigns.user_id

    with :ok <- chat_limit(uid),
         :ok <- not_muted(uid),
         %{} = p <- Session.get(uid) || {:error, "Hãy tạo nhân vật trước."},
         from = %{
           uid: uid,
           name: p.name,
           map: p.pos.map,
           title: Achievements.title_name(p[:title]),
           tag: p[:guild] && p.guild.tag
         },
         {:ok, _msg} <- post_chat(payload["to"], p, from, text) do
      {:reply, :ok, socket}
    else
      {:error, msg} -> {:reply, {:error, %{msg: msg}}, socket}
    end
  end

  # cài đặt giao diện theo tài khoản (DECISIONS "Tính năng C1–C6", C3): client gửi cả bộ khi có thay đổi
  def handle_in("prefs_save", %{"prefs" => prefs}, socket) when is_map(prefs) do
    with :ok <- RateLimit.hit({:prefs_save, socket.assigns.user_id}, 12, :timer.minutes(1)),
         {:ok, saved} <- HacLong.Accounts.save_ui_prefs(socket.assigns.user_id, prefs) do
      {:reply, {:ok, %{prefs: saved}}, socket}
    else
      {:error, msg} when is_binary(msg) -> {:reply, {:error, %{msg: msg}}, socket}
      {:error, _} -> {:reply, {:error, %{msg: "Thao tác quá nhanh."}}, socket}
    end
  end

  # quốc kỳ (DECISIONS "Quốc kỳ cạnh tên"): đổi cờ của tài khoản; hỏi cờ những tên client chưa biết
  def handle_in("flag_set", %{"code" => code}, socket) do
    with :ok <- RateLimit.hit({:flag_set, socket.assigns.user_id}, 10, :timer.minutes(1)),
         {:ok, mine} <- HacLong.Flags.set(socket.assigns.user_id, code) do
      {:reply, {:ok, %{my_flag: mine}}, socket}
    else
      {:error, msg} when is_binary(msg) -> {:reply, {:error, %{msg: msg}}, socket}
      _ -> {:reply, {:error, %{msg: "Thao tác quá nhanh."}}, socket}
    end
  end

  def handle_in("flags_lookup", %{"names" => names}, socket) when is_list(names) do
    case RateLimit.hit({:flags_lookup, socket.assigns.user_id}, 30, :timer.minutes(1)) do
      :ok -> {:reply, {:ok, %{flags: HacLong.Flags.lookup(names)}}, socket}
      _ -> {:reply, {:error, %{msg: "Thao tác quá nhanh."}}, socket}
    end
  end

  # Bảng Truy Nã (DECISIONS "Bảng Truy Nã"): danh sách đang truy nã, lệnh mình treo, người vừa hạ mình (treo được)
  def handle_in("bounty_view", _payload, socket) do
    uid = socket.assigns.user_id

    case RateLimit.hit({:bounty_view, uid}, 30, :timer.minutes(1)) do
      :ok ->
        r = HacLong.Bounty.rules()

        {:reply,
         {:ok,
          %{
            board: HacLong.Bounty.board(),
            mine: HacLong.Bounty.mine(uid),
            killers: Enum.map(HacLong.Bounty.killers(uid), &Map.take(&1, [:name, :at])),
            rules: Map.take(r, [:min, :max, :fee_pct, :hours, :killer_hours, :max_open])
          }}, socket}

      _ ->
        {:reply, {:error, %{msg: "Thao tác quá nhanh."}}, socket}
    end
  end

  # Menu → Sự kiện (DECISIONS "Menu Sự kiện"): lịch sự kiện đang mở / sắp mở như thẻ quản trị 📅 Lịch sự kiện
  def handle_in("events_schedule", _payload, socket) do
    case RateLimit.hit({:events_schedule, socket.assigns.user_id}, 20, :timer.minutes(1)) do
      :ok ->
        ev = HacLong.AdminTools.events()

        # hướng dẫn từng sự kiện (nút ⓘ, DECISIONS "Menu Sự kiện: hướng dẫn"), số lấy từ dữ liệu game
        guides = for %{id: id} <- ev, g = HacLong.EventGuide.guide(id), into: %{}, do: {id, g}
        {:reply, {:ok, %{events: ev, guides: guides, now: System.system_time(:second)}}, socket}

      {:error, _} ->
        {:reply, {:error, %{msg: "Thao tác quá nhanh."}}, socket}
    end
  end

  # C6 (DECISIONS "Tính năng C1–C6"): Menu → Sự kiện → Thưởng của tôi
  def handle_in("event_history", _payload, socket) do
    case RateLimit.hit({:event_history, socket.assigns.user_id}, 20, :timer.minutes(1)) do
      :ok -> {:reply, {:ok, %{list: HacLong.EventRewards.list(socket.assigns.user_id)}}, socket}
      {:error, _} -> {:reply, {:error, %{msg: "Thao tác quá nhanh."}}, socket}
    end
  end

  def handle_in("leaderboard", _payload, socket) do
    uid = socket.assigns.user_id

    case RateLimit.hit({:leaderboard, uid}, 20, :timer.minutes(1)) do
      :ok ->
        me = Leaderboard.me(uid)

        # `me` cũ là hạng chung (số), client cũ vẫn đọc được; `me_rank` có thêm hạng trong lớp
        boards = Leaderboard.boards() |> Map.put(:me, me && me.level) |> Map.put(:me_rank, me)
        {:reply, {:ok, boards}, socket}

      {:error, _} ->
        {:reply, {:error, %{msg: "Thao tác quá nhanh."}}, socket}
    end
  end

  def handle_in("guild", %{"op" => op} = p, socket) do
    uid = socket.assigns.user_id

    with :ok <- limit({:guild, uid}, 40, :timer.minutes(1)),
         {:ok, data} <- guild(op, p, uid) do
      {:reply, {:ok, data}, socket}
    else
      {:error, msg} -> {:reply, {:error, %{msg: msg}}, socket}
    end
  end

  def handle_in("party", %{"op" => op} = p, socket) do
    uid = socket.assigns.user_id

    target = p["uid"]

    result =
      case op do
        "info" -> :ok
        "invite" when is_integer(target) -> invite(uid, target)
        "accept" -> Party.accept(uid)
        "decline" -> Party.decline(uid)
        "leave" -> Party.leave(uid)
        "kick" when is_integer(target) -> Party.kick(uid, target)
        _ -> {:error, "Thao tác không hợp lệ."}
      end

    with :ok <- limit({:party, uid}, 40, :timer.minutes(1)),
         :ok <- result do
      {:reply, {:ok, %{party: party_view(uid)}}, socket}
    else
      {:error, msg} -> {:reply, {:error, %{msg: msg}}, socket}
    end
  end

  # tìm người chơi theo vài ký tự trong tên (mục Bạn bè)
  def handle_in("friends", %{"op" => "search"} = p, socket) do
    uid = socket.assigns.user_id

    with :ok <- limit({:friend_search, uid}, 30, :timer.minutes(1)),
         {:ok, rows} <- Friends.search(uid, p["q"]) do
      {:reply, {:ok, %{results: rows}}, socket}
    else
      {:error, msg} -> {:reply, {:error, %{msg: msg}}, socket}
    end
  end

  def handle_in("friends", %{"op" => op} = p, socket) do
    uid = socket.assigns.user_id
    target = p["uid"]

    result =
      case op do
        "list" -> {:ok, nil}
        "request" when is_integer(target) -> Friends.request(uid, target)
        "request" -> Friends.request_by_name(uid, p["name"])
        "accept" when is_integer(target) -> Friends.accept(uid, target)
        "decline" when is_integer(target) -> Friends.decline(uid, target)
        "remove" when is_integer(target) -> Friends.remove(uid, target)
        _ -> {:error, "Thao tác không hợp lệ."}
      end

    with :ok <- limit({:friends, uid}, 40, :timer.minutes(1)),
         {:ok, msg} <- result do
      {:reply, {:ok, Map.put(Friends.list(uid), :msg, msg)}, socket}
    else
      {:error, msg} -> {:reply, {:error, %{msg: msg}}, socket}
    end
  end

  # thiệp chúc Tết cho bạn bè (HacLong.TetCard): mẫu thiệp + câu chúc chọn sẵn, gửi qua Hộp thư
  def handle_in("tet_card", %{"to" => to, "card" => card, "wish" => wish}, socket) do
    uid = socket.assigns.user_id
    name = (Session.get(uid) || %{name: "Bạn"}).name

    with :ok <- limit({:tet_card_rate, uid}, 10, :timer.minutes(1)),
         {:ok, msg} <- HacLong.TetCard.send(uid, name, to, card, wish) do
      {:reply, {:ok, %{msg: msg}}, socket}
    else
      {:error, msg} -> {:reply, {:error, %{msg: msg}}, socket}
    end
  end

  def handle_in("dm", %{"op" => "history", "uid" => other}, socket) when is_integer(other) do
    uid = socket.assigns.user_id

    with :ok <- limit({:dm_read, uid}, 60, :timer.minutes(1)) do
      {:reply, {:ok, Map.put(Friends.history(uid, other), :unread, Friends.unread(uid))}, socket}
    else
      {:error, msg} -> {:reply, {:error, %{msg: msg}}, socket}
    end
  end

  # xóa một tin / cả cuộc trò chuyện (DECISIONS "Quản trị là bạn mặc định")
  def handle_in("dm", %{"op" => op} = p, socket) when op in ["delete", "clear"] do
    uid = socket.assigns.user_id

    result =
      if op == "delete",
        do: Friends.delete_message(uid, p["id"]),
        else: Friends.clear(uid, p["uid"])

    with :ok <- limit({:dm_del, uid}, 60, :timer.minutes(1)),
         {:ok, msg} <- result do
      {:reply, {:ok, %{msg: msg, unread: Friends.unread(uid)}}, socket}
    else
      {:error, msg} -> {:reply, {:error, %{msg: msg}}, socket}
    end
  end

  def handle_in("dm", %{"op" => "send", "uid" => to, "text" => text}, socket)
      when is_integer(to) do
    uid = socket.assigns.user_id

    with :ok <- chat_limit(uid),
         :ok <- not_muted(uid),
         {:ok, msg} <- Friends.send_message(uid, to, text) do
      {:reply, {:ok, %{message: msg}}, socket}
    else
      {:error, msg} -> {:reply, {:error, %{msg: msg}}, socket}
    end
  end

  def handle_in("trade", %{"op" => op} = p, socket) do
    uid = socket.assigns.user_id

    with :ok <- limit({:trade, uid}, 60, :timer.minutes(1)),
         :ok <- trade(op, p, uid) do
      {:reply, {:ok, %{trade: Trade.of(uid)}}, socket}
    else
      {:error, msg} -> {:reply, {:error, %{msg: msg}}, socket}
    end
  end

  # lịch sử đồ sát (Menu → Thành tựu)
  def handle_in("slay_history", _p, socket),
    do: {:reply, {:ok, %{history: HacLong.Slay.history(socket.assigns.user_id)}}, socket}

  # Đồ sát (`HacLong.Slay`): đánh ngay người chơi cùng bản đồ, không cần đồng ý
  def handle_in("slay", %{"uid" => target}, socket) do
    uid = socket.assigns.user_id

    with :ok <- limit({:slay, uid}, 20, :timer.minutes(1)),
         {:ok, _f} <- HacLong.Slay.attack(uid, target) do
      {:reply, {:ok, %{}}, socket}
    else
      {:error, msg} -> {:reply, {:error, %{msg: msg}}, socket}
    end
  end

  # E2 đấu trường trực tiếp: mời (`invite {uid}`), nhận (`accept`), từ chối (`decline`); server đẩy `"duel_invite"`
  def handle_in("duel", %{"op" => op} = p, socket) do
    uid = socket.assigns.user_id

    run = fn ->
      case op do
        "invite" -> HacLong.Slay.duel_invite(uid, p["uid"])
        "accept" -> HacLong.Slay.duel_answer(uid, true)
        "decline" -> HacLong.Slay.duel_answer(uid, false)
        _ -> {:error, "Thao tác không hợp lệ."}
      end
    end

    with :ok <- limit({:duel, uid}, 20, :timer.minutes(1)),
         {:ok, msg} <- run.() do
      {:reply, {:ok, %{msg: msg}}, socket}
    else
      {:error, msg} -> {:reply, {:error, %{msg: msg}}, socket}
    end
  end

  # Tiến Lên (Phase 17): sảnh, bàn bài, xem trận, xem lại ván (`HacLongWeb.TienLenHandler`)
  def handle_in(ev, p, socket) when ev in ~w(tl xd bc) and not is_map_key(p, "__casino_ok") do
    if casino_ok?(ev, p, socket),
      do: handle_in(ev, Map.put(p, "__casino_ok", true), socket),
      else: {:reply, {:error, %{msg: "Sòng bài đang đóng."}}, socket}
  end

  def handle_in("tl", p, socket) do
    case limit({:tl, socket.assigns.user_id}, 300, :timer.minutes(1)) do
      :ok -> HacLongWeb.TienLenHandler.handle_in(p, socket)
      {:error, msg} -> {:reply, {:error, %{msg: msg}}, socket}
    end
  end

  # Xì Dách: bàn, nhà cái, xét bài (`HacLongWeb.XiDachHandler`)
  # Bầu Cua Tôm Cá (`HacLongWeb.BauCuaHandler`)
  # Lô tô (`HacLongWeb.LotoHandler`, DECISIONS "Lô tô")
  def handle_in("lt", p, socket) do
    case limit({:lt, socket.assigns.user_id}, 400, :timer.minutes(1)) do
      :ok -> HacLongWeb.LotoHandler.handle_in(p, socket)
      {:error, msg} -> {:reply, {:error, %{msg: msg}}, socket}
    end
  end

  def handle_in("bc", p, socket) do
    case limit({:bc, socket.assigns.user_id}, 400, :timer.minutes(1)) do
      :ok -> HacLongWeb.BauCuaHandler.handle_in(p, socket)
      {:error, msg} -> {:reply, {:error, %{msg: msg}}, socket}
    end
  end

  def handle_in("xd", p, socket) do
    case limit({:xd, socket.assigns.user_id}, 300, :timer.minutes(1)) do
      :ok -> HacLongWeb.XiDachHandler.handle_in(p, socket)
      {:error, msg} -> {:reply, {:error, %{msg: msg}}, socket}
    end
  end

  # Quảng Trường Quỷ (Phase 18 M1): bảng xếp hạng hôm nay
  def handle_in("ds_top", _p, socket) do
    top = HacLong.DevilSquareBoard.top()
    {:reply, {:ok, %{top: Enum.map(top, &Map.take(&1, [:name, :score]))}}, socket}
  end

  def handle_in("market", p, socket) do
    uid = socket.assigns.user_id

    with :ok <- limit({:market, uid}, 40, :timer.minutes(1)) do
      {:reply,
       {:ok,
        %{
          listings: Market.listings(p["q"] || "", uid),
          fee: Market.fee_pct(),
          max: Market.max_active()
        }}, socket}
    else
      {:error, msg} -> {:reply, {:error, %{msg: msg}}, socket}
    end
  end

  # xem trận Chiến Trường đang đánh (DECISIONS "Chiến trường: xem trận"): ai cũng xem được điểm, trụ, diễn biến
  def handle_in("bf_watch", _payload, socket) do
    with :ok <- limit({:bf_watch, socket.assigns.user_id}, 40, :timer.minutes(1)) do
      {:reply, {:ok, %{live: HacLong.Battlefield.watch()}}, socket}
    else
      {:error, msg} -> {:reply, {:error, %{msg: msg}}, socket}
    end
  end

  # Võ Đường: tìm nhân vật theo tên để đánh bản sao (DECISIONS "Bỏ Đấu trường, Võ Đường đánh bản sao người khác")
  def handle_in("train_find", %{"q" => q}, socket) when is_binary(q) do
    uid = socket.assigns.user_id

    with :ok <- limit({:train_find, uid}, 30, :timer.minutes(1)) do
      {:reply, {:ok, %{found: HacLong.Game.Training.find(uid, String.slice(q, 0, 24))}}, socket}
    else
      {:error, msg} -> {:reply, {:error, %{msg: msg}}, socket}
    end
  end

  # tab "Đang online" ở Quanh đây: mọi người đang online (không lộ tên đăng nhập), bản đồ đang đứng
  def handle_in("online", _p, socket) do
    with :ok <- limit({:online, socket.assigns.user_id}, 30, :timer.minutes(1)) do
      %{count: n, players: ps} = Session.online()

      list =
        for o <- ps do
          o
          |> Map.drop([:account])
          |> Map.put(:map_name, (HacLong.World.Maps.get(o.map) || %{name: "Tháp / sự kiện"}).name)
        end

      {:reply, {:ok, %{count: n, players: list}}, socket}
    else
      {:error, msg} -> {:reply, {:error, %{msg: msg}}, socket}
    end
  end

  def handle_in("inspect", %{"uid" => target}, socket) when is_integer(target) do
    uid = socket.assigns.user_id

    with :ok <- limit({:inspect, uid}, 60, :timer.minutes(1)),
         %{} = p <- online_or_saved(target) || {:error, "Không tìm thấy người chơi."} do
      name = fn id -> (it = HacLong.Game.Gear.item(p, id)) && it.name end
      guild = Guilds.brief(target)
      party = Party.of(uid)

      {:reply,
       {:ok,
        %{
          id: target,
          name: p.name,
          cls: p.cls,
          level: p.level,
          rebirths: Map.get(p, :rebirths, 0),
          look: Engine.look(p),
          title: Achievements.title_name(p[:title]),
          # Tứ Cực: đang giữ cực nào ("✦ Đông Cực Chủ"), vô địch Tranh Bá ("👑 Thiên Hạ Đệ Nhất")
          pole: HacLong.Poles.held_by(target),
          champ: HacLong.Poles.champion?(target),
          guild: guild && %{name: guild.name, tag: guild.tag},
          # C5: thành tựu nổi bật
          highlights: Achievements.highlights(p),
          gear: Map.new(p.equip, fn {slot, id} -> {slot, name.(id)} end),
          blocked: target in socket.assigns.blocked,
          party: party && target in party.members,
          me: target == uid,
          # Phase 13: hồ sơ đầy đủ (xem cả của mình)
          profile:
            HacLong.Profile.build(
              target,
              p,
              Registry.lookup(HacLong.Game.Registry, target) != []
            )
        }}, socket}
    else
      {:error, msg} -> {:reply, {:error, %{msg: msg}}, socket}
    end
  end

  def handle_in("mail", payload, socket) do
    uid = socket.assigns.user_id

    with :ok <- limit({:mail, uid}, 30, :timer.minutes(1)) do
      # xóa thư đã đọc (Phase 5, H12)
      if payload["op"] == "delete_read", do: Mailbox.delete_read(uid)

      {:reply, {:ok, %{mails: Mailbox.list(uid), unread: Mailbox.unread(uid)}}, socket}
    else
      {:error, msg} -> {:reply, {:error, %{msg: msg}}, socket}
    end
  end

  def handle_in("block", %{"uid" => id}, socket) when is_integer(id) do
    uid = socket.assigns.user_id

    case Moderation.block(uid, id) do
      :ok ->
        {:reply, {:ok, %{blocked: Moderation.blocked(uid)}},
         assign(socket, :blocked, Moderation.blocked_ids(uid))}

      {:error, msg} ->
        {:reply, {:error, %{msg: msg}}, socket}
    end
  end

  def handle_in("unblock", %{"uid" => id}, socket) when is_integer(id) do
    uid = socket.assigns.user_id
    Moderation.unblock(uid, id)

    {:reply, {:ok, %{blocked: Moderation.blocked(uid)}},
     assign(socket, :blocked, Moderation.blocked_ids(uid))}
  end

  def handle_in("report", %{"id" => id}, socket) when is_integer(id) do
    uid = socket.assigns.user_id

    with :ok <- limit({:report, uid}, 10, :timer.minutes(10)),
         :ok <- Moderation.report(uid, id) do
      {:reply, :ok, socket}
    else
      {:error, msg} -> {:reply, {:error, %{msg: msg}}, socket}
    end
  end

  def handle_in("admin", %{"op" => op} = p, %{assigns: %{role: role}} = socket)
      when role in ~w(mod admin) and is_binary(op) do
    Logger.info("quản trị #{socket.assigns.username}: #{op} #{inspect(Map.delete(p, "op"))}")

    result =
      cond do
        role == "mod" and (op not in @mod_ops or p["action"] == "ban") ->
          {:error, "Cần quyền quản trị viên."}

        # sửa nhân vật: HacLong.Admin tự ghi admin_log (kèm mã dòng vào nhật ký vàng/đồ)
        op in HacLong.Admin.char_ops() ->
          admin_char(op, p, socket)

        op in @read_ops ->
          admin(op, p, socket)

        true ->
          id = HacLong.Admin.log!(admin_of(socket), op, target(p), p, nil)
          result = admin(op, p, socket)
          HacLong.Admin.set_result(id, log_result(op, result))
          result
      end

    case result do
      {:ok, data} -> {:reply, {:ok, data}, socket}
      :ok -> {:reply, {:ok, %{}}, socket}
      {:error, msg} -> {:reply, {:error, %{msg: msg}}, socket}
    end
  end

  def handle_in("admin", _p, socket), do: {:reply, {:error, %{msg: "Không có quyền."}}, socket}

  def handle_in(_event, _payload, socket), do: {:reply, {:error, %{msg: "Sai cú pháp."}}, socket}

  defp adaptive_info do
    s = HacLong.Adaptive.settings()

    Map.merge(s, %{
      defaults: HacLong.Adaptive.defaults(),
      limits: HacLong.Adaptive.limits(),
      # quái vùng tự do quá cấp free_stat_from (DECISIONS "Cấp tối đa 100: quái vùng tự do"), quản trị chỉnh không giới hạn
      free_slope: HacLong.Game.CsScale.free_stat_slope(),
      free_slope_default: HacLong.Game.CsScale.default_free_stat_slope(),
      free_from: Map.get(HacLong.Game.CsScale.rules(), :free_stat_from, 50),
      # chúa tể hạ lại (DECISIONS "Chúa tể hạ lại")
      lord_rematch: HacLong.Game.Awaken.lord_rematch_mult(),
      lord_rematch_default: HacLong.Game.Awaken.default_lord_rematch_mult(),
      max_rebirths: HacLong.Game.Engine.max_rebirths()
    })
  end

  # Động Bí Ẩn: đang mở không, quản trị ép gì, đêm nay theo lịch có mở không
  defp secret_flags do
    alias HacLong.World.Secret
    night = Secret.night_of(DateTime.utc_now())
    %{open: Secret.open?(), override: Secret.override(), tonight: Secret.open_night?(night)}
  end

  # không ghi mật khẩu tạm vào admin_log
  defp log_result("reset_password", {:ok, %{username: name}}),
    do: {:ok, "đã đặt lại mật khẩu #{name}"}

  defp log_result(_op, result), do: result

  # người đang online thì lấy trạng thái mới nhất, không thì đọc database
  defp online_or_saved(uid) do
    case Registry.lookup(HacLong.Game.Registry, uid) do
      [_] -> Session.get(uid)
      [] -> HacLong.Game.Characters.load(uid)
    end
  end

  # ---------- Giao dịch ----------

  defp trade("request", %{"uid" => target}, uid) when is_integer(target) do
    with false <- HacLong.Bots.bot?(target) && {:error, "Người này không nhận giao dịch."},
         [_] <- Registry.lookup(HacLong.Game.Registry, target) || [],
         %{name: name} = me <- Session.get(uid),
         true <-
           Trade.near?(me, Session.get(target)) ||
             {:error, "Hãy đứng gần người kia (cùng bản đồ) để giao dịch."} do
      Trade.request(uid, name, target)
    else
      {:error, _} = err -> err
      _ -> {:error, "Người này không online."}
    end
  end

  defp trade("accept", _p, uid) do
    case Session.get(uid) do
      %{name: name} -> Trade.accept(uid, name)
      _ -> {:error, "Chưa có nhân vật."}
    end
  end

  defp trade("decline", _p, uid), do: Trade.decline(uid)
  defp trade("cancel", _p, uid), do: Trade.cancel(uid)
  defp trade("ready", _p, uid), do: Trade.ready(uid)
  defp trade("info", _p, _uid), do: :ok

  defp trade("offer", p, uid) do
    with %{} = player <- Session.get(uid) || {:error, "Chưa có nhân vật."},
         {:ok, offer} <- TradeOffer.parse(player, p["offer"]) do
      Trade.offer(uid, offer)
    end
  end

  defp trade(_op, _p, _uid), do: {:error, "Thao tác không hợp lệ."}

  # ---------- Tổ đội ----------

  # chỉ mời được người đang online
  defp invite(uid, target) do
    case Registry.lookup(HacLong.Game.Registry, target) do
      [_] -> Party.invite(uid, target)
      [] -> {:error, "Người này không online."}
    end
  end

  defp party_view(uid) do
    case Party.of(uid) do
      nil ->
        nil

      party ->
        members =
          for m <- party.members, p = Session.get(m) do
            %{
              id: m,
              name: p.name,
              cls: p.cls,
              level: p.level,
              hp: p.hp,
              maxHp: Engine.derived(p).maxHp,
              map: p.pos.map
            }
          end

        %{id: party.id, leader: party.leader, members: members, max: Party.max()}
    end
  end

  defp party_chat(from, text) do
    case Party.of(from.uid) do
      nil ->
        {:error, "Bạn chưa ở trong tổ đội nào."}

      party ->
        text = text |> String.replace(~r/\s+/u, " ") |> String.trim() |> String.slice(0, 120)

        if text == "" do
          {:error, "Tin nhắn trống."}
        else
          msg =
            Map.merge(from, %{
              id: nil,
              text: text,
              party: true,
              at: System.system_time(:millisecond)
            })

          for m <- party.members,
              do: Phoenix.PubSub.broadcast(HacLong.PubSub, Session.topic(m), {:party_chat, msg})

          {:ok, msg}
        end
    end
  end

  # Kênh chat: thế giới (mặc định), bang hội, tổ đội.
  defp post_chat("guild", p, from, text), do: guild_chat(p, from, text)
  defp post_chat("party", _p, from, text), do: party_chat(from, text)
  defp post_chat(_, _p, from, text), do: Chat.post(from, text)

  # ---------- Bang hội ----------

  defp guild_chat(%{guild: %{id: gid}}, from, text) do
    text =
      text
      |> String.replace(~r/[\p{Cc}\p{Cf}]/u, " ")
      |> String.replace(~r/\s+/u, " ")
      |> String.trim()
      |> String.slice(0, 120)

    if text == "" do
      {:error, "Tin nhắn trống."}
    else
      msg =
        Map.merge(from, %{id: nil, text: text, guild: true, at: System.system_time(:millisecond)})

      Phoenix.PubSub.broadcast(HacLong.PubSub, Guilds.topic(gid), {:guild_chat, msg})
      {:ok, msg}
    end
  end

  defp guild_chat(_p, _from, _text), do: {:error, "Bạn chưa vào bang nào."}

  # Trả về {:ok, dữ_liệu} hoặc {:error, lý_do}. Sau mỗi thay đổi trả lại thông tin bang.
  defp guild("list", p, uid),
    do: {:ok, %{guilds: Guilds.list(p["q"] || ""), requested: Guilds.my_requests(uid)}}

  defp guild("info", _p, uid) do
    case Guilds.brief(uid) do
      nil ->
        {:ok, %{guild: nil}}

      b ->
        info =
          Guilds.info(b.id, uid)
          |> Map.put(:bf, HacLong.Battlefield.view(b, uid))

        {:ok, %{guild: info}}
    end
  end

  # gợi ý bang để tuyên chiến Chiến Trường (form tuyên chiến)
  defp guild("bf_targets", _p, uid) do
    case Guilds.brief(uid) do
      nil -> {:error, "Bạn chưa ở bang nào."}
      b -> {:ok, %{targets: HacLong.Battlefield.targets(b.id)}}
    end
  end

  defp guild(op, p, uid) do
    target = p["uid"]
    gid = p["id"]

    result =
      case op do
        "join" -> Guilds.join(uid, gid)
        "cancel" -> Guilds.cancel_request(uid, gid)
        "accept" -> Guilds.accept(uid, target)
        "reject" -> Guilds.reject(uid, target)
        "kick" -> Guilds.kick(uid, target)
        "promote" -> Guilds.set_role(uid, target, "officer")
        "demote" -> Guilds.set_role(uid, target, "member")
        "transfer" -> Guilds.transfer(uid, target)
        "leave" -> Guilds.leave(uid)
        "disband" -> Guilds.disband(uid)
        "settings" -> Guilds.settings(uid, p)
        # Chiến trường bang (DECISIONS "Chiến trường bang")
        "bf_declare" -> HacLong.Battlefield.declare(uid, gid || Guilds.id_by_tag(p["tag"]), p)
        "bf_accept" -> HacLong.Battlefield.answer(uid, p["bf"], true)
        "bf_decline" -> HacLong.Battlefield.answer(uid, p["bf"], false)
        "bf_withdraw" -> HacLong.Battlefield.withdraw(uid, p["bf"])
        _ -> {:error, "Thao tác không hợp lệ."}
      end

    with {:ok, msg} <- result do
      {:ok, info} = guild("info", p, uid)
      {:ok, Map.put(info, :msg, msg)}
    end
  end

  # ---------- Quản trị ----------

  defp admin_of(socket), do: %{id: socket.assigns.user_id, username: socket.assigns.username}

  # trạng thái bảo trì giữ qua khởi động lại: dòng admin_log op maintenance_state (HacLong.AdminTools.maintenance/0 đọc)
  defp drop_rates_view,
    do: Enum.map(HacLong.DropRates.list(), &Map.update!(&1, :kind, fn k -> Atom.to_string(k) end))

  defp save_maintenance(m, socket),
    do:
      HacLong.Admin.log!(
        admin_of(socket),
        "maintenance_state",
        nil,
        %{"on" => m.on, "at" => m.at, "msg" => m.msg},
        nil
      )

  defp target(%{"uid" => id}) when is_integer(id), do: id
  defp target(_), do: nil

  defp admin_char(op, %{"uid" => id} = p, socket) when is_integer(id) do
    with {:ok, msg} <- HacLong.Admin.run(admin_of(socket), op, id, p) do
      user = HacLong.Accounts.get_user(id)
      {:ok, %{msg: msg, user: user && Moderation.info(user)}}
    end
  end

  defp admin_char(_op, _p, _socket), do: {:error, "Chọn người chơi (tra cứu trước)."}

  defp admin("audit", p, _s) do
    days = if is_integer(p["days"]) and p["days"] in 1..90, do: p["days"], else: 1
    {:ok, %{audit: HacLong.Audit.run(days: days)}}
  end

  defp admin("gold_log", %{"uid" => id}, _s) when is_integer(id),
    do: {:ok, %{log: HacLong.Audit.gold_history(id)}}

  defp admin("admin_log", p, _s) do
    uid = if is_integer(p["uid"]), do: p["uid"]
    {:ok, %{log: HacLong.Admin.recent(50, uid)}}
  end

  # D2: lọc nhật ký quản trị (người, lệnh, ngày); client tự xuất CSV
  defp admin("admin_log_search", p, _s) do
    max = Map.get(HacLong.Game.Data.rules().admin_tools, :log_search_max, 500)
    {:ok, %{log: HacLong.Admin.search(p, max)}}
  end

  # D4: cảnh báo cho chấm đỏ Menu → Quản trị
  defp admin("admin_alerts", _p, _s), do: {:ok, %{alerts: HacLong.AdminTools.alerts()}}

  # D3: bật / tắt lần mở theo lịch của một sự kiện; dòng admin_log event_switch_state giữ trạng thái qua khởi động lại
  defp admin("event_switch", %{"id" => id, "on" => on}, s)
       when is_binary(id) and is_boolean(on) do
    with {:ok, off} <- HacLong.EventSwitch.set(id, on) do
      HacLong.Admin.log!(admin_of(s), "event_switch_state", nil, %{"off" => off}, nil)

      {:ok,
       %{
         off: off,
         events: HacLong.AdminTools.events(),
         msg:
           if(on,
             do: "Đã bật lại sự kiện theo lịch.",
             else: "Đã tắt sự kiện theo lịch (mở tay vẫn được)."
           )
       }}
    end
  end

  defp admin("reports", _p, _s), do: {:ok, %{reports: Moderation.open_reports()}}

  # người đang online (Phase 5, K10)
  defp admin("online", _p, _s), do: {:ok, %{online: Session.online()}}

  # tài khoản đã đăng ký (tìm theo tên đăng nhập / tên nhân vật, có trang), xóa hẳn tài khoản
  defp admin("accounts", p, _s),
    do:
      {:ok,
       %{
         accounts:
           HacLong.Accounts.admin_accounts(p["q"], p["page"], p["bots"] == true, p["country"])
       }}

  # quốc kỳ (DECISIONS "Quốc kỳ cạnh tên"): quản trị đặt / bỏ cờ của một tài khoản, không giới hạn số lần
  defp admin("set_flag", %{"uid" => uid} = p, _s) when is_integer(uid) do
    case HacLong.Flags.admin_set(uid, p["code"]) do
      {:ok, r} ->
        {:ok, %{msg: "Đã đặt cờ #{String.upcase(r.code || "—")} cho #{r.account}.", flag: r}}

      e ->
        e
    end
  end

  defp admin("delete_account", %{"uid" => uid, "confirm" => confirm}, s) when is_integer(uid) do
    u = HacLong.Accounts.get_user(uid)

    cond do
      u == nil -> {:error, "Không có tài khoản này."}
      confirm != u.username -> {:error, "Gõ đúng tên đăng nhập \"#{u.username}\" để xác nhận."}
      true -> deleted(HacLong.Accounts.admin_delete_account(uid, s.assigns.user_id))
    end
  end

  defp admin("delete_account", _p, _s), do: {:error, "Thiếu tài khoản cần xóa."}

  # đúng tên thì mở luôn; không thì tìm gần đúng (tên chứa chữ gõ vào): một kết quả thì mở, nhiều thì trả danh sách
  # `matches` để chọn (anh yêu cầu 2026-12-05)
  defp admin("lookup", %{"name" => name}, _s) do
    case Moderation.find_user(name) do
      nil ->
        case Moderation.search_users(name) do
          [] -> {:error, "Không tìm thấy \"#{name}\"."}
          [one] -> {:ok, %{user: Moderation.info(HacLong.Accounts.get_user(one.id))}}
          many -> {:ok, %{matches: many}}
        end

      u ->
        {:ok, %{user: Moderation.info(u)}}
    end
  end

  defp admin("resolve", %{"id" => id, "action" => action} = p, s)
       when action in ~w(dismiss mute ban) do
    report = Enum.find(Moderation.open_reports(), &(&1.id == id))

    cond do
      report == nil ->
        {:error, "Báo cáo không còn."}

      action == "dismiss" ->
        Moderation.resolve(id, s.assigns.user_id, action)

      true ->
        with :ok <- punish(action, report.target_id, p),
             do: Moderation.resolve(id, s.assigns.user_id, action)
    end
  end

  defp admin(op, %{"uid" => id} = p, _s)
       when op in ~w(mute unmute ban unban) and is_integer(id) do
    case op do
      "unmute" -> Moderation.unmute(id)
      "unban" -> Moderation.unban(id)
      _ -> punish(op, id, p)
    end
  end

  # Quên mật khẩu (DECISIONS "Quên mật khẩu"): yêu cầu chờ xử lý, đặt lại mật khẩu tạm, bỏ qua yêu cầu
  defp admin("pw_requests", _p, _s),
    do: {:ok, %{requests: HacLong.Accounts.PasswordReset.open()}}

  defp admin("reset_password", %{"uid" => id}, s) when is_integer(id) do
    case HacLong.Accounts.PasswordReset.reset(id, s.assigns.user_id) do
      {:ok, name, temp} ->
        {:ok,
         %{
           temp: temp,
           username: name,
           msg: "Mật khẩu mới của #{name}: #{temp} (báo cho người chơi, đăng nhập rồi đổi lại)."
         }}

      {:error, msg} ->
        {:error, msg}
    end
  end

  defp admin("pw_dismiss", %{"id" => id}, s) when is_integer(id),
    do: HacLong.Accounts.PasswordReset.dismiss(id, s.assigns.user_id)

  defp admin("announce", %{"text" => text}, _s) when is_binary(text) and text != "" do
    Chat.system("📢 " <> String.slice(String.trim(text), 0, 200))
    :ok
  end

  # Tặng quà qua hộp thư: cho một người (`uid`) hoặc mọi người (`all: true`).
  defp admin("gift", p, _s) do
    mail = %{
      subject: p["subject"] || "Quà từ Ban Quản Trị",
      body: p["body"] || "",
      gold: p["gold"] || 0,
      xp: p["xp"] || 0,
      items: p["items"] || %{}
    }

    # trần mỗi thư quản trị (`RULES.mail`), tránh gõ nhầm số; thư hệ thống (bán chợ, quà bang) không giới hạn
    cap = HacLong.Game.Data.rules().mail

    case p do
      _ when is_integer(mail.gold) and mail.gold > cap.max_gold ->
        {:error, "Mỗi thư tối đa #{cap.max_gold} vàng."}

      _ when is_integer(mail.xp) and mail.xp > cap.max_xp ->
        {:error, "Mỗi thư tối đa #{cap.max_xp} kinh nghiệm."}

      %{"all" => true} ->
        with {:ok, n} <- Mailbox.send_all(mail, p["filter"] || %{}), do: {:ok, %{sent: n}}

      %{"uid" => id} when is_integer(id) ->
        with :ok <- Mailbox.send(id, mail), do: {:ok, %{sent: 1}}

      _ ->
        {:error, "Chọn người nhận."}
    end
  end

  # Phase 2: xem trước số người nhận quà cho mọi người (theo bộ lọc), lịch sử các đợt gửi
  defp admin("gift_count", p, _s),
    do: {:ok, %{count: length(Mailbox.recipients(p["filter"] || %{}))}}

  defp admin("gift_log", _p, _s), do: {:ok, %{log: HacLong.Admin.recent_op("gift", 20)}}

  # gỡ kẹt: đưa một người (cả bot) về Làng / mọi bot về Làng (DECISIONS "Đưa về Làng")
  defp admin("to_village", %{"uid" => id}, _s) when is_integer(id) do
    case Session.to_village(id) do
      {:ok, msg} -> {:ok, %{msg: msg}}
      err -> err
    end
  end

  # tới chỗ người chơi: nhân vật của quản trị dịch chuyển tới bản đồ và ô của người đó (bản đồ chung; tháp / phòng sự
  # kiện / bản đồ riêng thì thôi)
  defp admin("goto_player", %{"uid" => id}, s) when is_integer(id) do
    me = s.assigns.user_id
    target = if id == me, do: nil, else: Session.get(id)

    cond do
      target == nil ->
        {:error, "Không tìm thấy nhân vật."}

      not HacLong.World.shared?(target.pos) ->
        {:error, "#{target.name} đang ở bản đồ riêng (tháp, sự kiện…), không tới được."}

      true ->
        case Session.teleport(me, target.pos) do
          {:ok, msg} -> {:ok, %{msg: "#{msg} Chỗ của #{target.name}."}}
          err -> err
        end
    end
  end

  defp admin("bots_to_village", _p, _s) do
    ids = HacLong.Bots.user_ids()
    n = Enum.count(ids, &match?({:ok, _}, Session.to_village(&1, "ADMIN_BOTS")))
    {:ok, %{msg: "Đã đưa #{n}/#{length(ids)} bot về Làng."}}
  end

  # Đài Vinh Danh (DECISIONS "Đài Vinh Danh"): dựng lại tượng tuần này ngay (không chờ Chủ nhật)
  defp admin("hof_rebuild", _p, _s),
    do: {:ok, %{hof: HacLong.HallOfFame.rebuild(), msg: "Đã dựng lại tượng Đài Vinh Danh."}}

  defp admin("flags", _p, _s),
    do:
      {:ok,
       %{
         mob_move: HacLong.World.MobMove.on?(),
         bots_on: HacLong.Bots.on?(),
         bots_chat: HacLong.Bots.chat_on?(),
         bots_running: HacLong.Bots.running(),
         name_pack: HacLong.NamePack.get(),
         secret: secret_flags()
       }}

  # Động Bí Ẩn (DECISIONS "Động Bí Ẩn"): quản trị mở / đóng / theo lịch (hiệu lực tới 5 giờ sáng), gọi trùm đêm.
  # Dòng admin_log này (params.mode) là trạng thái lưu lại.
  defp admin("secret", %{"mode" => mode}, _s) when mode in ["open", "close", "auto"] do
    HacLong.World.Secret.set_override(mode)

    msg =
      case mode do
        "open" -> "Đã mở Động Bí Ẩn tới 5 giờ sáng."
        "close" -> "Đã đóng Động Bí Ẩn tới 5 giờ sáng."
        "auto" -> "Động Bí Ẩn mở / đóng theo lịch."
      end

    {:ok, %{secret: secret_flags(), msg: msg}}
  end

  defp admin("secret_boss", _p, _s) do
    case HacLong.World.SecretWatch.summon_boss() do
      :ok -> {:ok, %{msg: "Thạch Long Ẩn đã thức giấc trong Động Bí Ẩn.", secret: secret_flags()}}
      {:error, msg} -> {:error, msg}
    end
  end

  # bộ tên cho cả server (DECISIONS "Bộ tên thay cho tên MU"); dòng admin_log này (params.pack) là trạng thái lưu lại
  defp admin("name_pack", %{"pack" => pack}, _s) when is_binary(pack) do
    if pack in HacLong.NamePack.packs() do
      HacLong.NamePack.set(pack)

      {:ok,
       %{
         name_pack: pack,
         msg:
           if(pack == "alt",
             do: "Đã đổi sang tên mới cho cả server.",
             else: "Đã đổi về tên MU cho cả server."
           )
       }}
    else
      {:error, "Bộ tên không hợp lệ."}
    end
  end

  # bật / tắt bot (DECISIONS "Bật / tắt bot"): dòng admin_log này (params.on) là trạng thái lưu lại
  # bật / tắt bot chat (chat bản đồ + câu máy chơi trong sòng bài); dòng admin_log op "bots_chat" là trạng thái lưu
  defp admin("bots_chat", %{"on" => on}, _s) when is_boolean(on) do
    HacLong.Bots.set_chat(on)

    {:ok,
     %{
       bots_chat: on,
       msg:
         if(on,
           do: "Đã bật bot chat.",
           else: "Đã tắt bot chat: bot không nói trên kênh chat và trong sòng bài."
         )
     }}
  end

  defp admin("bots_on", %{"on" => on}, _s) when is_boolean(on) do
    n = HacLong.Bots.set(on)

    {:ok,
     %{
       bots_on: on,
       bots_running: n,
       msg:
         if(on,
           do: "Đã bật bot (#{n} bot đang chạy).",
           else: "Đã tắt bot: mọi bot đã thoát game, dữ liệu bot vẫn giữ."
         )
     }}
  end

  # bật / tắt quái đi lang thang cho cả server; dòng admin_log này (params.on) là trạng thái lưu lại
  defp admin("mob_move", %{"on" => on}, _s) when is_boolean(on) do
    HacLong.World.MobMove.set(on)

    {:ok,
     %{
       mob_move: on,
       msg: if(on, do: "Quái đi lại bình thường.", else: "Quái đứng yên trên mọi bản đồ.")
     }}
  end

  defp admin("world_boss", _p, _s) do
    was = WorldBoss.status().alive
    st = WorldBoss.spawn_now()
    left = div(max(0, (st[:endsAt] || 0) - st.now), 60_000)

    msg =
      if was,
        do: "#{st.name} đang ở Tế Đàn rồi (còn #{left} phút).",
        else: "Đã gọi #{st.name}: xuất hiện ở Tế Đàn, đã báo cả server (#{left} phút)."

    {:ok, %{status: st, msg: msg}}
  end

  # cho trùm thế giới bay đi ngay (không ai được thưởng)
  defp admin("world_boss_off", _p, _s) do
    :ok = WorldBoss.despawn()
    {:ok, %{msg: "#{WorldBoss.name()} đã bay đi (không ai được thưởng)."}}
  end

  defp admin("lake_school", _p, _s) do
    st = HacLong.LakeEvent.school_summon()

    {:ok,
     %{
       msg:
         "Đàn Cá Vàng đã hiện ở ô #{Enum.join(st.school, ", ")} Biển Long Vương (#{div(st.schoolLeft, 1000)} giây).",
       lake: st
     }}
  end

  # Đồi Sáo Diều (DECISIONS "Đồi Sáo Diều, Chim Lạc, Hắc Long"): gọi Chim Lạc / Đàn Hạc / mưa sao băng
  defp admin("sky_" <> kind, _p, _s) when kind in ["bird", "flock", "meteor"] do
    st = HacLong.SkyEvent.summon(String.to_existing_atom(kind))

    msg =
      case kind do
        "bird" ->
          "Chim Lạc đang lượn ở ô #{Enum.join(st.bird, ", ")} Đồi Sáo Diều (#{div(st.birdLeft, 1000)} giây)."

        "flock" ->
          "Đàn Hạc đang bay ở ô #{Enum.join(st.flock, ", ")} Đồi Sáo Diều (#{div(st.flockLeft, 1000)} giây)."

        "meteor" ->
          "Mưa sao băng: #{length(st.stars)} Mảnh Sao trên Đồi Sáo Diều."
      end

    {:ok, %{msg: msg, sky: st}}
  end

  defp admin("lake_summon", _p, _s) do
    st = HacLong.LakeEvent.summon()

    {:ok,
     %{
       msg:
         "Long Vương đã nổi ở ô #{Enum.join(st.tile, ", ")} Biển Long Vương (#{div(st.left, 1000)} giây).",
       lake: st
     }}
  end

  # Huyết Nguyệt ở Pháp Trường (DECISIONS "Pháp Trường Huyết Nguyệt"): trạng thái, mở / đóng, lịch hằng ngày, gọi / rút bot
  defp admin("blood_moon", _p, _s), do: {:ok, %{blood_moon: HacLong.BloodMoon.public()}}

  defp admin("blood_moon_open", p, _s) do
    mins = p["minutes"]
    mins = if is_binary(mins), do: String.to_integer(mins), else: mins

    with {:ok, st} <- HacLong.BloodMoon.open_now(mins) do
      {:ok,
       %{
         msg: "Huyết Nguyệt đã mọc ở Pháp Trường (#{div(st.left + 59_999, 60_000)} phút).",
         blood_moon: st
       }}
    end
  rescue
    ArgumentError -> {:error, "Số phút không hợp lệ."}
  end

  defp admin("blood_moon_close", _p, _s) do
    with {:ok, st} <- HacLong.BloodMoon.close_now() do
      {:ok, %{msg: "Đã đóng Huyết Nguyệt, quà top đã gửi.", blood_moon: st}}
    end
  end

  defp admin("blood_moon_daily", p, _s) do
    at = if p["at"] in [nil, ""], do: nil, else: p["at"]

    with {:ok, st} <- HacLong.BloodMoon.set_daily(at) do
      {:ok,
       %{
         msg:
           if(at,
             do: "Huyết Nguyệt tự mọc lúc #{at} mỗi ngày.",
             else: "Đã tắt lịch Huyết Nguyệt hằng ngày."
           ),
         blood_moon: st
       }}
    end
  end

  # quà top 1, 2, 3 (`rewards`: [%{mã ngọc => số}]; `reset`: về mặc định RULES). Dòng admin_log này là mức đang dùng.
  defp admin("blood_moon_rewards", p, _s) do
    with {:ok, st} <- HacLong.BloodMoon.set_rewards(if(p["reset"], do: nil, else: p["rewards"])) do
      {:ok,
       %{
         msg: if(p["reset"], do: "Quà top về mặc định.", else: "Đã lưu quà top 1, 2, 3."),
         blood_moon: st
       }}
    end
  end

  defp admin("blood_moon_altar", _p, _s) do
    if HacLong.BloodMoon.open?() do
      HacLong.BloodMoon.altar_now()
      {:ok, %{msg: "Đã thắp Bàn thờ Huyết Ngọc."}}
    else
      {:error, "Mở Huyết Nguyệt trước rồi mới thắp Bàn thờ."}
    end
  end

  defp admin("blood_moon_bots", _p, _s) do
    with {:ok, n} <- HacLong.BloodMoon.summon_bots() do
      {:ok, %{msg: "Đã gọi #{n} bot vào Pháp Trường.", blood_moon: HacLong.BloodMoon.public()}}
    end
  end

  defp admin("blood_moon_recall", _p, _s) do
    {:ok, n} = HacLong.BloodMoon.recall_bots()
    {:ok, %{msg: "Đã cho #{n} bot về Làng.", blood_moon: HacLong.BloodMoon.public()}}
  end

  # Võ Đường (DECISIONS "Võ Đường: sân tập đánh thử"): quản trị đặt bản sao nhân vật bất kỳ làm đối thủ riêng (rồi vào
  # Võ Đường chọn "Nhân vật đã chọn"); chạy vòng tròn 4 hình nhân
  defp admin("training_vs", %{"uid" => uid}, s) when is_integer(uid) do
    case HacLong.Game.Characters.load(uid) do
      %{} = p ->
        d = Engine.derived(p)
        p = %{p | hp: d.maxHp} |> Map.put(:mp, d.maxMp)
        HacLong.Game.Training.put_custom(s.assigns.user_id, %{p | name: "Bản Sao #{p.name}"})
        {:ok, %{msg: "Đã chọn #{p.name} làm đối thủ ở Võ Đường (mục \"Nhân vật đã chọn\")."}}

      _ ->
        {:error, "Không tìm thấy nhân vật."}
    end
  end

  # mốc chuyển sinh cao nhất của hình nhân (DECISIONS "Võ Đường: phòng riêng, luật đồ sát"); dòng admin_log này là trạng
  # thái lưu lại
  # kỹ năng thú: hệ số sát thương (DECISIONS "Kỹ năng thú: Hắc Long Hỏa Chưởng"); dòng admin_log này là trạng thái lưu lại
  # Tiến Lên: mặt bàn chung cho mọi bàn (DECISIONS "Tiến Lên: mặt bàn do quản trị đặt"); dòng admin_log này là trạng thái
  # sòng bài: chế độ Tết (DECISIONS "Sòng bài: chế độ Tết"); dòng admin_log này là trạng thái lưu lại
  defp admin("tet_mode", %{"mode" => m} = p, _s) do
    with {:ok, _} <- HacLong.TienLen.Tet.set_range(p) do
      HacLong.TienLen.Tet.set_mode(m)
    end
    |> case do
      {:ok, m} ->
        HacLong.TienLen.Tet.broadcast()
        {:ok, %{msg: "Đã đổi chế độ Tết.", tet: Map.put(HacLong.TienLen.Tet.client(), :mode, m)}}

      {:error, msg} ->
        {:error, msg}
    end
  end

  defp admin("tet_features", p, _s) when is_map(p) do
    {:ok, _} = HacLong.TienLen.Tet.set_features(p)
    HacLong.TienLen.Tet.broadcast()
    {:ok, %{msg: "Đã lưu các mục Tết.", tet: HacLong.TienLen.Tet.client()}}
  end

  defp admin("casino_mode", %{"mode" => m}, _s) do
    case HacLong.TienLen.Tet.set_casino_mode(m) do
      {:ok, m} ->
        HacLong.TienLen.Tet.broadcast()

        {:ok,
         %{
           msg: if(m == "on", do: "Đã mở sòng bài.", else: "Đã đóng sòng bài."),
           tet: HacLong.TienLen.Tet.client()
         }}

      {:error, msg} ->
        {:error, msg}
    end
  end

  # Lô tô: cài đặt (tốc độ hô, thời gian bán, số tờ, phần nhà cái, giá tờ); dòng admin_log op loto_state là trạng thái
  # Tứ Cực (DECISIONS "Tứ Cực: canh cực"): xem 4 ghế; đưa một ghế về thần thú
  defp admin("poles", _p, _s), do: {:ok, %{poles: HacLong.Poles.view(0)}}

  # Tranh Bá mô phỏng nhiều trận, có thể quá 10 giây chờ của lệnh (trước đây client báo "mất kết nối" dù server vẫn
  # chạy xong): chạy nền, trả lời ngay, xong thì đẩy "admin_done" (DECISIONS "Tranh Bá chạy nền")
  defp admin("tranh_ba_run", _p, s) do
    me = self()
    adm = admin_of(s)

    Task.start(fn ->
      done =
        case HacLong.Poles.run_tranh_ba() do
          {:error, m} ->
            %{op: "tranh_ba_run", ok: false, msg: "Chưa Tranh Bá được: #{m}."}

          res ->
            HacLong.Admin.log!(adm, "tranh_ba_run", nil, %{}, nil)
            %{op: "tranh_ba_run", ok: true, msg: "Tranh Bá xong: #{res.champion.name} vô địch."}
        end

      send(me, {:admin_done, done})
    end)

    {:ok, %{msg: "Đang chạy Tranh Bá… xong sẽ báo.", pending: true}}
  end

  defp admin("tien_start", _p, s) do
    HacLong.Poles.start_invasion()
    HacLong.Admin.log!(admin_of(s), "tien_start", nil, %{}, nil)
    n = length(HacLong.Poles.tien_maps())
    b = HacLong.Poles.bots_ready()

    msg =
      if n == 0,
        do: "Chưa cực nào có chủ: Tiên nhân chỉ đánh cực đang có chủ.",
        else:
          "Tiên nhân xâm chiếm #{n} cực đang có chủ. #{b} bot đủ điều kiện (cánh cấp #{HacLong.Poles.rules().min_wing_tier}, đã chuyển sinh) sẽ tới giúp."

    {:ok, %{msg: msg}}
  end

  defp admin("tien_end", _p, s) do
    HacLong.Poles.end_invasion()
    HacLong.Admin.log!(admin_of(s), "tien_end", nil, %{}, nil)
    {:ok, %{msg: "Đã kết thúc Tiên nhân xâm chiếm."}}
  end

  defp admin("pole_reset", %{"dir" => dir}, s) when dir in ~w(dong nam tay bac) do
    case HacLong.Poles.admin_reset(dir) do
      :ok ->
        HacLong.Admin.log!(admin_of(s), "pole_reset", nil, %{"dir" => dir}, nil)
        {:ok, %{msg: "Đã đưa #{HacLong.Poles.info(dir).name} về thần thú."}}

      {:error, m} ->
        {:error, m}
    end
  end

  # DECISIONS "Kiểu đánh chung": xem / đổi kiểu đánh chung của từng sự kiện và thông số từng kiểu
  defp admin("fight_styles", _p, _s), do: {:ok, %{fight_styles: HacLong.FightStyles.view()}}

  defp admin("fight_styles_set", p, s) do
    attrs = %{"params" => p["params"] || %{}, "events" => p["events"] || %{}}

    case if(p["reset"] == true,
           do: HacLong.FightStyles.reset(),
           else: HacLong.FightStyles.set(attrs)
         ) do
      {:ok, o} ->
        HacLong.Admin.log!(admin_of(s), "fight_styles_state", nil, %{"state" => o}, nil)

        {:ok,
         %{
           msg:
             if(p["reset"] == true,
               do: "Kiểu đánh chung về mặc định.",
               else: "Đã lưu kiểu đánh chung."
             ),
           fight_styles: HacLong.FightStyles.view()
         }}

      {:error, m} ->
        {:error, m}
    end
  end

  # DECISIONS "Tứ Cực: bot tranh cực theo giờ": chạy ngay một lượt giờ tranh cực của bot
  defp admin("pole_bot_wave", _p, s) do
    %{sent: n, bots: b} = HacLong.Poles.run_bot_wave()
    HacLong.Admin.log!(admin_of(s), "pole_bot_wave", nil, %{"sent" => n, "bots" => b}, nil)

    msg =
      if b == 0,
        do:
          "Giờ tranh cực: chưa có bot nào đủ điều kiện (đang mặc cánh cấp #{HacLong.Poles.rules().min_wing_tier}, đã chuyển sinh).",
        else:
          "Giờ tranh cực: #{b} bot đủ điều kiện, #{n} bot đang đi tới Đài Canh các cực (tới nơi mới khiêu chiến)."

    {:ok, %{msg: msg}}
  end

  # DECISIONS "Tứ Cực: quản trị": bỏ miễn khiêu chiến sau khi đoạt cực (khiêu chiến ngay, không chờ shield_min phút)
  defp admin("pole_unshield", %{"dir" => dir}, s) when dir in ~w(dong nam tay bac) do
    case HacLong.Poles.admin_unshield(dir) do
      :ok ->
        HacLong.Admin.log!(admin_of(s), "pole_unshield", nil, %{"dir" => dir}, nil)
        {:ok, %{msg: "#{HacLong.Poles.info(dir).name}: đã bỏ miễn khiêu chiến, đánh được ngay."}}

      {:error, m} ->
        {:error, m}
    end
  end

  # Tứ Cực: kiểm tra / sửa mượn sức hình nhân (DECISIONS "Tứ Cực: quản trị kiểm tra mượn sức hình nhân")
  defp admin("effigy_list", _p, _s),
    do: {:ok, %{effigy: HacLong.Game.Session.effigy_list()}}

  defp admin("effigy_fix", p, s) do
    uids =
      case p do
        %{"uid" => uid} when is_integer(uid) -> [uid]
        %{"all" => true} -> Enum.map(HacLong.Game.Session.effigy_list(), & &1.uid)
        %{"stale" => true} -> for r <- HacLong.Game.Session.effigy_list(), r.stale, do: r.uid
        _ -> []
      end

    n = Enum.count(uids, &(HacLong.Game.Session.effigy_force(&1) == :ok))
    HacLong.Admin.log!(admin_of(s), "effigy_fix", nil, %{"uids" => uids, "n" => n}, nil)

    {:ok,
     %{
       msg:
         if(n == 0, do: "Không có ai cần trả sức.", else: "Đã trả sức hình nhân cho #{n} người."),
       effigy: HacLong.Game.Session.effigy_list()
     }}
  end

  defp admin("loto_settings", _p, _s), do: {:ok, %{settings: HacLong.Loto.Settings.view()}}

  defp admin("loto_set", p, s) do
    with {:ok, o} <- HacLong.Loto.Settings.set(Map.drop(p, ["op"])) do
      HacLong.Admin.log!(admin_of(s), "loto_state", nil, %{"settings" => o}, nil)

      {:ok,
       %{
         msg:
           if(p["reset"] == true, do: "Đã đưa Lô tô về mặc định.", else: "Đã lưu cài đặt Lô tô."),
         settings: HacLong.Loto.Settings.view()
       }}
    end
  end

  defp admin("loto_mode", %{"mode" => m}, _s) do
    case HacLong.TienLen.Tet.set_loto_mode(m) do
      {:ok, _} ->
        HacLong.TienLen.Tet.broadcast()
        {:ok, %{msg: "Đã đổi chế độ Lô tô.", tet: HacLong.TienLen.Tet.client()}}

      {:error, msg} ->
        {:error, msg}
    end
  end

  defp admin("baucua_mode", %{"mode" => m}, _s) do
    case HacLong.TienLen.Tet.set_baucua_mode(m) do
      {:ok, _} ->
        HacLong.TienLen.Tet.broadcast()
        {:ok, %{msg: "Đã đổi chế độ Bầu Cua.", tet: HacLong.TienLen.Tet.client()}}

      {:error, msg} ->
        {:error, msg}
    end
  end

  defp admin("tet_fireworks", _p, _s) do
    HacLong.TienLen.Tet.fireworks_now()
    {:ok, %{msg: "Đã bắn pháo hoa cho mọi người đang online."}}
  end

  defp admin("tet_lion", _p, _s) do
    ms = HacLong.TienLen.Tet.lion_now()

    note =
      if HacLong.TienLen.Tet.feature?(:map_fx),
        do: "",
        else: " Đang không Tết hoặc mục bản đồ Tết tắt: chỉ máy đang bật xem trước Tết thấy."

    {:ok, %{msg: "Đã mở múa lân ở Làng (#{div(ms, 60_000)} phút).#{note}", ms: ms}}
  end

  defp admin("tienlen_table", %{"id" => id}, _s) do
    case HacLong.TienLen.Shop.set_table(id) do
      {:ok, t} -> {:ok, %{msg: "Đã đổi mặt bàn (Tiến Lên, Xì Dách).", tienlen_table: t}}
      {:error, msg} -> {:error, msg}
    end
  end

  defp admin("pet_skill_set", p, _s) do
    case HacLong.Game.PetSkill.set_mult(p["mult"]) do
      {:ok, m} ->
        {:ok, %{msg: "Đã lưu: #{HacLong.Game.PetSkill.skill().name} hệ số ×#{m}.", mult: m}}

      {:error, msg} ->
        {:error, msg}
    end
  end

  defp admin("training_cfg", p, _s) do
    case HacLong.Game.Training.set_max_k(p["max_k"]) do
      {:ok, k} -> {:ok, %{msg: "Võ Đường: hình nhân chọn được tới CS #{k}.", max_k: k}}
      {:error, msg} -> {:error, msg}
    end
  end

  # ---------- Quản trị: công cụ vận hành (HacLong.AdminTools, DECISIONS "Quản trị: 13 tính năng") ----------
  defp admin("bots_status", _p, _s), do: {:ok, %{bots: HacLong.AdminTools.bots()}}

  # 💎 Tỉ lệ rơi (DECISIONS "Quản trị: tỉ lệ rơi"): đọc / đặt; trạng thái lưu ở dòng admin_log op drop_rates_state
  defp admin("drop_rates", _p, _s), do: {:ok, %{rates: drop_rates_view()}}

  defp admin("drop_rates_set", p, s) do
    with {:ok, o} <- HacLong.DropRates.set(Map.take(p, ["rates", "reset"])) do
      HacLong.Admin.log!(admin_of(s), "drop_rates_state", nil, %{"rates" => o}, nil)

      {:ok,
       %{
         msg:
           if(p["reset"] == true, do: "Đã đưa tỉ lệ rơi về mặc định.", else: "Đã lưu tỉ lệ rơi."),
         rates: drop_rates_view()
       }}
    end
  end

  defp admin("health", _p, _s), do: {:ok, %{health: HacLong.AdminTools.health()}}

  defp admin("maintenance_get", _p, _s),
    do: {:ok, %{maintenance: HacLong.AdminTools.maintenance()}}

  defp admin("events_today", _p, _s),
    do: {:ok, %{events: HacLong.AdminTools.events(), now: System.system_time(:second)}}

  defp admin("economy", p, _s) do
    days = if is_integer(p["days"]) and p["days"] in 1..30, do: p["days"], else: 1
    {:ok, %{economy: HacLong.AdminTools.economy(days)}}
  end

  defp admin("stats", _p, _s), do: {:ok, %{stats: HacLong.AdminTools.stats()}}
  defp admin("ip_groups", _p, _s), do: {:ok, %{groups: HacLong.AdminTools.ip_groups()}}

  defp admin("history", %{"uid" => id}, _s) when is_integer(id),
    do: {:ok, %{history: HacLong.AdminTools.history(id)}}

  defp admin("notes", %{"uid" => id}, _s) when is_integer(id),
    do: {:ok, %{notes: HacLong.AdminTools.notes(id)}}

  # ghi chú: chính dòng admin_log (op "note", params text) là ghi chú
  defp admin("note", %{"uid" => id, "text" => t}, _s) when is_integer(id) and is_binary(t) do
    if String.trim(t) == "",
      do: {:error, "Ghi chú trống."},
      else: {:ok, %{msg: "Đã ghi chú.", notes: HacLong.AdminTools.notes(id)}}
  end

  defp admin("announce_list", _p, _s),
    do: {:ok, %{announcements: HacLong.AdminTools.announcements()}}

  # danh sách thông báo hẹn giờ: lưu cả danh sách (dòng admin_log op announce_schedule là bản lưu)
  defp admin("announce_schedule", %{"list" => l}, s) do
    with {:ok, l} <- HacLong.AdminTools.set_announcements(l) do
      HacLong.Admin.log!(admin_of(s), "announce_state", nil, %{"list" => l}, nil)
      {:ok, %{msg: "Đã lưu #{length(l)} thông báo hẹn giờ.", announcements: l}}
    end
  end

  defp admin("maintenance", %{"action" => "schedule"} = p, s) do
    min = if is_integer(p["minutes"]) and p["minutes"] in 0..240, do: p["minutes"], else: 10

    with {:ok, m} <- HacLong.AdminTools.schedule_maintenance(min, p["msg"]) do
      save_maintenance(m, s)

      {:ok,
       %{
         msg: if(min == 0, do: "Đã bật bảo trì.", else: "Đã hẹn bảo trì sau #{min} phút."),
         maintenance: m
       }}
    end
  end

  defp admin("maintenance", %{"action" => "end"} = p, s) do
    gift = if is_integer(p["gift"]) and p["gift"] in 0..100_000_000, do: p["gift"], else: 0

    with {:ok, m} <- HacLong.AdminTools.end_maintenance(gift) do
      save_maintenance(m, s)

      {:ok,
       %{
         msg:
           "Đã mở lại server#{if gift > 0, do: ", gửi #{gift} vàng đền bù cho mọi người", else: ""}.",
         maintenance: m
       }}
    end
  end

  # ma trận đồ sát từ Quản trị (chạy nền, xong báo kết quả): bên A (mốc, mức) đấu bên B (mốc, mức), 16 cặp lớp
  defp admin("sim_matrix", p, _s) do
    alias HacLong.Game.Training
    kmax = Training.max_k_limit()

    side = fn k, m ->
      {if(is_integer(k), do: min(max(k, 0), kmax), else: 10),
       if(m in Training.modes(), do: m, else: "typical")}
    end

    a = side.(p["ka"], p["ma"])
    b = side.(p["kb"], p["mb"])
    n = if is_integer(p["n"]), do: min(max(p["n"], 1), 30), else: 8
    tag = fn {k, m} -> "CS #{k} #{Training.mode_name(m)}" end
    label = "Ma trận đồ sát: A = #{tag.(a)} · B = #{tag.(b)}"
    me = self()

    run = fn ->
      r = Training.matrix(a, b, n)

      send(
        me,
        {:notice,
         "🧪 #{label}: A thắng trung bình #{round(r.avg * 100)}% (cặp lệch nhất #{round(r.lo * 100)}–#{round(r.hi * 100)}%)."}
      )
    end

    case Training.start_round_robin(run) do
      :ok -> {:ok, %{msg: "#{label}: đang chạy, xong sẽ báo kết quả."}}
      :busy -> {:error, "Đang chạy một mô phỏng khác, chờ xong rồi chạy lại."}
    end
  end

  # trùm sự kiện (chạy nền, DECISIONS "Sự kiện khó theo CS thật" G): N người cùng mốc / mức đánh trùm phòng sự kiện
  # đúng đường server (mốc phòng, Thức Tỉnh, máu chung, hệ số quản trị) — số vòng tới khi hạ
  defp admin("sim_event", p, _s) do
    alias HacLong.Game.{EventSim, Training}
    ev = Enum.find(EventSim.events() -- [:secret], :ds, &(Atom.to_string(&1) == p["ev"]))
    k = if is_integer(p["k"]), do: min(max(p["k"], 0), Training.max_k_limit()), else: 10
    mode = if p["mode"] in Training.modes(), do: p["mode"], else: "typical"
    n = if is_integer(p["n"]), do: min(max(p["n"], 1), 3), else: 3
    label = "#{EventSim.name(ev)}: #{n} người CS #{k} #{Training.mode_name(mode)}"
    me = self()

    run = fn ->
      res =
        for seed <- 1..4 do
          :rand.seed(:exsss, {seed, k, 17})

          ps =
            for i <- 1..n,
                do: Training.dummy(Enum.at(Training.classes(), rem(i + seed, 4)), k, mode)

          EventSim.run(ps, ev)
        end

      wins = Enum.count(res, &(&1.result == "win"))
      avg = Enum.sum(Enum.map(res, & &1.rounds)) / length(res)

      send(
        me,
        {:notice,
         "🧪 #{label}: thắng #{wins}/4, trung bình #{Float.round(avg, 1)} vòng, máu trùm #{hd(res).max}."}
      )
    end

    case Training.start_round_robin(run) do
      :ok -> {:ok, %{msg: "#{label}: đang chạy, xong sẽ báo kết quả."}}
      :busy -> {:error, "Đang chạy một mô phỏng khác, chờ xong rồi chạy lại."}
    end
  end

  # hành trình mô phỏng (chạy nền): một lớp tới N lần chuyển sinh
  defp admin("sim_journey", p, _s) do
    alias HacLong.Game.Training
    cls = if p["cls"] in Training.classes(), do: p["cls"], else: "dk"
    rb = if is_integer(p["rebirths"]), do: min(max(p["rebirths"], 0), 10), else: 2
    me = self()

    run = fn ->
      r = HacLong.AdminTools.journey(cls, rb)

      send(
        me,
        {:notice,
         "🧪 Hành trình #{Data.class(cls).name} tới CS #{rb}: #{if r.done, do: "xong", else: "chưa xong"} · #{r.fights} trận · gục #{r.deaths} lần · ≈ #{r.hours} giờ Tự đánh."}
      )
    end

    case Training.start_round_robin(run) do
      :ok ->
        {:ok,
         %{
           msg:
             "Hành trình #{Data.class(cls).name} tới CS #{rb}: đang chạy (có thể vài phút), xong sẽ báo kết quả."
         }}

      :busy ->
        {:error, "Đang chạy một mô phỏng khác, chờ xong rồi chạy lại."}
    end
  end

  defp admin("training_rr", p, _s) do
    alias HacLong.Game.Training

    # mốc CS mô phỏng: tới RULES.training.max_k_limit (không giới hạn theo mốc chọn được ở Võ Đường)
    k = if is_integer(p["k"]), do: min(max(p["k"], 0), Training.max_k_limit()), else: 10
    mode = if p["mode"] in Training.modes(), do: p["mode"], else: "typical"
    n = if is_integer(p["n"]), do: min(max(p["n"], 1), 50), else: 6
    label = "Vòng tròn CS #{k} (#{Training.mode_name(mode)}, #{n} trận mỗi chiều)"
    me = self()

    # chạy nền (vài giây tới hơn chục giây, quá giờ chờ 10 giây của trình duyệt): xong thì gửi kết quả về thông báo
    run = fn ->
      rates = Training.round_robin(k, mode, n)

      msg =
        "🥋 #{label}: " <>
          Enum.map_join(
            Training.classes(),
            " · ",
            &"#{Data.class(&1).name} #{round(rates[&1] * 100)}%"
          )

      send(me, {:notice, msg})
    end

    case Training.start_round_robin(run) do
      :ok -> {:ok, %{msg: "#{label}: đang chạy, xong sẽ báo kết quả."}}
      :busy -> {:error, "Đang chạy một vòng tròn khác, chờ xong rồi chạy lại."}
    end
  end

  # Quái thích ứng (DECISIONS "Bỏ thang vùng, thay bằng quái thích ứng"): xem, đặt mục tiêu số lượt / trần máu / trần công
  defp admin("adaptive", _p, _s), do: {:ok, %{adaptive: adaptive_info()}}

  defp admin("free_stat_slope", p, _s) do
    case HacLong.Game.CsScale.parse_slope(p["slope"]) do
      nil ->
        {:error, "Hệ số phải là một số."}

      v ->
        v = HacLong.Game.CsScale.set_free_stat_slope(v)

        {:ok,
         %{
           msg:
             "Đã lưu: quái vùng tự do quá cấp #{Map.get(HacLong.Game.CsScale.rules(), :free_stat_from, 50)} mạnh lên ×#{v} so với cấp hiện.",
           adaptive: adaptive_info()
         }}
    end
  end

  defp admin("lord_rematch_mult", p, _s) do
    case HacLong.Game.CsScale.parse_slope(p["mult"]) do
      v when is_number(v) and v > 0 ->
        v = HacLong.Game.Awaken.set_lord_rematch_mult(v)

        {:ok,
         %{
           msg:
             "Đã lưu: chúa tể đánh lại (từ chuyển sinh #{HacLong.Game.Engine.max_rebirths()}) máu, công ×#{v}.",
           adaptive: adaptive_info()
         }}

      _ ->
        {:error, "Hệ số phải là số lớn hơn 0."}
    end
  end

  defp admin("adaptive_set", p, _s) do
    case HacLong.Adaptive.set(Map.drop(p, ["op"])) do
      {:ok, st} ->
        msg =
          if st.target > 0,
            do:
              "Đã lưu: mục tiêu #{st.target} lượt, trần máu ×#{st.hp_cap}, trần công ×#{st.atk_cap}.",
            else: "Đã tắt quái thích ứng."

        {:ok, %{msg: msg, adaptive: adaptive_info()}}

      {:error, msg} ->
        {:error, msg}
    end
  end

  # Golden Invasion ngay (Phase 7)
  defp admin("invasion", _p, _s), do: {:ok, %{invasion: HacLong.Invasion.start_now()}}

  # Quảng Trường Quỷ / Lâu Đài Máu mở ngay một đợt ngoài lịch, báo cả server
  defp admin("open_ds", _p, _s), do: open_event(HacLong.Game.DevilSquare, "😈 Quảng Trường Quỷ")
  defp admin("open_bc", _p, _s), do: open_event(HacLong.Game.BloodCastle, "🏰 Lâu Đài Máu")

  # B-19: Hỗn Chiến Thành mở ngay (tự báo kênh chat), hỗn chiến sau `entry_minutes` phút
  defp admin("open_cc", _p, _s) do
    {:ok, w} = HacLong.ChaosCastle.open_now()
    mins = div(w.starts_at - System.os_time(:second) + 59, 60)
    {:ok, %{msg: "Đã mở ⚔ Hỗn Chiến Thành: vào trong #{mins} phút, rồi hỗn chiến.", window: w}}
  end

  # B-22: Công Thành Chiến bắt đầu ngay, mọi bang vào được (tự báo kênh chat)
  defp admin("open_cs", _p, _s) do
    :ok = HacLong.CastleSiege.start_now(true)
    {:ok, %{msg: "Đã mở 🏰 Công Thành Chiến (mọi bang vào được)."}}
  end

  # Công Thành Chiến: bang của người `uid` hạ Vương Miện ngay (thử luật đồ sát khi Vương Miện vắng)
  defp admin("cs_take", %{"uid" => uid}, _s) when is_integer(uid) do
    with %{} = p <- HacLong.Game.Session.get(uid),
         %{} = g <- p[:guild],
         :ok <- HacLong.CastleSiege.take_now(g) do
      {:ok, %{msg: "👑 [#{g.tag}] hạ Vương Miện."}}
    else
      {:error, m} -> {:error, m}
      _ -> {:error, "Không tìm thấy người / bang."}
    end
  end

  # Chiến Trường (thẻ quản trị ⚔ Chiến Trường): danh sách, bắt đầu / kết thúc ngay theo mã trận
  defp admin("bf_list", _p, _s), do: {:ok, %{bf: HacLong.Battlefield.admin_list()}}

  defp admin("bf_start", %{"id" => id}, _s) when is_integer(id) do
    case HacLong.Battlefield.start_now(id) do
      :ok ->
        {:ok,
         %{msg: "Đã bắt đầu trận Chiến Trường ##{id}.", bf: HacLong.Battlefield.admin_list()}}

      {:error, msg} ->
        {:error, msg}
    end
  end

  defp admin("bf_finish", %{"id" => id}, _s) when is_integer(id) do
    case HacLong.Battlefield.admin_finish(id) do
      {:error, msg} -> {:error, msg}
      _ -> {:ok, %{msg: "Đã kết thúc trận ##{id}.", bf: HacLong.Battlefield.admin_list()}}
    end
  end

  # trận hẹn / lời mời của bang người `uid` bắt đầu ngay (e2e: không cần biết mã trận)
  defp admin("bf_start", %{"uid" => uid}, _s) when is_integer(uid) do
    import Ecto.Query

    gid = (HacLong.Guilds.member_of(uid) || %{})[:id]

    id =
      gid &&
        HacLong.Repo.one(
          from x in "battlefields",
            where: (x.a_id == ^gid or x.b_id == ^gid) and x.status in ["scheduled", "pending"],
            order_by: [desc: x.id],
            limit: 1,
            select: x.id
        )

    case id && HacLong.Battlefield.start_now(id) do
      :ok -> {:ok, %{msg: "Đã bắt đầu trận Chiến Trường ##{id}."}}
      _ -> {:error, "Bang người này không có trận hẹn / lời tuyên chiến nào."}
    end
  end

  # B-20: xâm lăng mở ngay (tự báo kênh chat)
  defp admin("raid_" <> key, _p, _s) when key in ["red_dragon", "white_wizard"] do
    case HacLong.Raids.start_now(key) do
      {:ok, st} ->
        r = HacLong.Raids.rule(key)
        {:ok, %{msg: "Đã mở #{r.icon} #{r.name} ở #{map_size(st.maps)} bản đồ.", raid: st}}

      err ->
        err
    end
  end

  defp admin(_op, _p, _s), do: {:error, "Lệnh quản trị không hợp lệ."}

  defp open_event(mod, name) do
    w = mod.open_now()
    mins = div(w.closes_at - w.opens_at, 60)

    HacLong.Chat.system(
      "#{name} mở ngay (quản trị viên): vào trong #{mins} phút ở Người Gác Tháp, cấp từ #{mod.rules().min_level}, cần vé."
    )

    {:ok, %{msg: "Đã mở #{name} trong #{mins} phút.", window: w}}
  end

  # `minutes`: số phút, hoặc nil/0 là vĩnh viễn
  defp punish("mute", id, p), do: Moderation.mute(id, minutes(p))

  defp punish("ban", id, p) do
    with :ok <- Moderation.ban(id, minutes(p), p["reason"]) do
      # đăng xuất ngay mọi thiết bị đang mở game
      HacLongWeb.Endpoint.broadcast("user_socket:#{id}", "disconnect", %{})
      :ok
    end
  end

  defp minutes(%{"minutes" => m}) when is_integer(m) and m > 0, do: m
  defp minutes(_), do: nil

  defp not_muted(uid) do
    user = Accounts.get_user(uid)

    if Accounts.muted?(user) do
      until =
        if user.muted_until.year >= 9999,
          do: "vĩnh viễn",
          else:
            "đến " <> Calendar.strftime(DateTime.add(user.muted_until, 7 * 3600), "%H:%M %d/%m")

      {:error, "Bạn đang bị cấm chat #{until}."}
    else
      :ok
    end
  end

  defp limit(key, n, window) do
    case RateLimit.hit(key, n, window) do
      :ok -> :ok
      {:error, _} -> {:error, "Thao tác quá nhanh."}
    end
  end

  # 5 tin mỗi 10 giây, chống spam.
  defp chat_limit(uid) do
    case RateLimit.hit({:chat, uid}, 5, 10_000) do
      :ok -> :ok
      {:error, secs} -> {:error, "Chat chậm lại chút, đợi #{secs} giây."}
    end
  end

  # sòng bài đóng (Tet.casino_open?/0): quản trị vẫn vào; người đang ngồi bàn vẫn chơi / rời / xem lại ván được
  defp casino_ok?(ev, p, socket) do
    a = socket.assigns

    HacLong.TienLen.Tet.casino_open?() or a[:role] in ~w(mod admin) or
      p["op"] in ~w(resume view leave history game replay) or
      a[%{"tl" => :tl_room, "xd" => :xd_room, "bc" => :bc_room}[ev]] != nil or a[:tl_watch] != nil or
      a[:xd_watch] != nil
  end

  @impl true
  def handle_info(:push_map, socket) do
    push(socket, "chat_history", %{
      messages: Enum.reject(Chat.history(), &(&1.uid in socket.assigns.blocked))
    })

    push(socket, "world_boss", WorldBoss.status())
    push(socket, "invasion", HacLong.Invasion.status())
    push(socket, "lake", HacLong.LakeEvent.public())
    push(socket, "sky", HacLong.SkyEvent.public())
    push(socket, "blood_moon", HacLong.BloodMoon.public())
    {:noreply, follow_map(socket, Session.get(socket.assigns.user_id))}
  end

  def handle_info({:invasion, status}, socket) do
    push(socket, "invasion", status)
    {:noreply, socket}
  end

  # quản trị đổi bộ tên: client tải lại trang để nạp bộ tên mới
  def handle_info({:flags, changed}, socket) do
    push(socket, "flags", %{flags: changed})
    {:noreply, socket}
  end

  def handle_info({:hof, statues}, socket) do
    push(socket, "hof", %{hof: statues})
    {:noreply, socket}
  end

  def handle_info({:bounty_offer, name}, socket) do
    push(socket, "bounty_offer", %{name: name})
    {:noreply, socket}
  end

  def handle_info({:bounties, totals}, socket) do
    push(socket, "bounties", %{bounties: totals})
    {:noreply, socket}
  end

  def handle_info({:name_pack, pack}, socket) do
    push(socket, "name_pack", %{pack: pack})
    {:noreply, socket}
  end

  def handle_info({:sky, st}, socket) do
    push(socket, "sky", st)
    {:noreply, socket}
  end

  def handle_info({:blood_moon, st}, socket) do
    push(socket, "blood_moon", st)
    {:noreply, socket}
  end

  # Chiến trường bang: trạng thái trận của bang mình (mỗi giây) và tổng kết lúc xong
  def handle_info({:bf, live, dead}, socket) do
    t = Map.get(dead || %{}, socket.assigns.user_id)
    left = if t, do: max(0, ceil((t - System.system_time(:millisecond)) / 1000)), else: 0
    push(socket, "bf", %{live: live, respawn: left})
    {:noreply, socket}
  end

  def handle_info({:bf_end, summary}, socket) do
    push(socket, "bf_end", summary)
    {:noreply, socket}
  end

  def handle_info({:lake, st}, socket) do
    push(socket, "lake", st)
    {:noreply, socket}
  end

  def handle_info({:world_boss, status}, socket) do
    push(socket, "world_boss", status)
    {:noreply, socket}
  end

  # Bang của mình vừa đổi (vào, rời, bị đuổi, giải tán): đổi kênh chat bang.
  def handle_info({:guild, brief}, socket) do
    old = socket.assigns[:guild_id]
    new = brief && brief.id

    if old != new do
      if old, do: Phoenix.PubSub.unsubscribe(HacLong.PubSub, Guilds.topic(old))
      if new, do: Phoenix.PubSub.subscribe(HacLong.PubSub, Guilds.topic(new))
    end

    push(socket, "guild", %{guild: brief})
    {:noreply, assign(socket, :guild_id, new)}
  end

  def handle_info({:guild_chat, msg}, socket) do
    unless msg.uid in socket.assigns.blocked, do: push(socket, "chat", msg)
    {:noreply, socket}
  end

  def handle_info({:party, _pid}, socket) do
    push(socket, "party", %{party: party_view(socket.assigns.user_id)})
    {:noreply, socket}
  end

  def handle_info({:party_invite, nil}, socket) do
    push(socket, "party_invite", %{from: nil})
    {:noreply, socket}
  end

  def handle_info({:party_invite, from}, socket) do
    name = (p = Session.get(from)) && p.name
    push(socket, "party_invite", %{from: from, name: name})
    {:noreply, socket}
  end

  def handle_info({:friends, text}, socket) do
    push(socket, "friends", %{msg: text})
    {:noreply, socket}
  end

  # tin riêng: người đã chặn thì không nhận
  def handle_info({:dm, msg}, socket) do
    unless msg.from in socket.assigns.blocked, do: push(socket, "dm", msg)
    {:noreply, socket}
  end

  def handle_info({:duel_invite, req}, socket) do
    unless req.from in socket.assigns.blocked, do: push(socket, "duel_invite", req)
    {:noreply, socket}
  end

  def handle_info({:trade_request, req}, socket) do
    push(socket, "trade_request", req)
    {:noreply, socket}
  end

  def handle_info({:trade, view}, socket) do
    push(socket, "trade", %{trade: view})
    {:noreply, socket}
  end

  def handle_info({:party_chat, msg}, socket) do
    unless msg.uid in socket.assigns.blocked, do: push(socket, "chat", msg)
    {:noreply, socket}
  end

  def handle_info({:shared_hp, key, hp, n, max}, socket) do
    push(socket, "shared", %{key: key, hp: hp, n: n, max: max})
    {:noreply, socket}
  end

  def handle_info({:mail, unread}, socket) do
    push(socket, "mail", %{unread: unread})
    {:noreply, socket}
  end

  # tài khoản vừa vào nhân vật khác (ở thiết bị / tab khác): mỗi tài khoản một nhân vật online (DECISIONS "Nhiều nhân
  # vật"). Báo client (không tự nối lại) rồi đóng kênh.
  def handle_info(:kicked, socket) do
    push(socket, "kicked", %{msg: "Tài khoản vừa vào nhân vật khác ở nơi khác."})
    {:stop, :normal, socket}
  end

  def handle_info({:admin_done, done}, socket) do
    push(socket, "admin_done", done)
    {:noreply, socket}
  end

  def handle_info({:notice, msg}, socket) do
    push(socket, "notice", %{msg: msg})
    {:noreply, socket}
  end

  # chế độ Tết đổi (quản trị) / pháo hoa thử: đẩy xuống mọi người đang online
  def handle_info({:tet, info}, socket) do
    push(socket, "tet", info)
    {:noreply, socket}
  end

  def handle_info({:tet_lion, ms}, socket) do
    push(socket, "tet_lion", %{ms: ms})
    {:noreply, socket}
  end

  def handle_info({:tet_fireworks, seconds}, socket) do
    push(socket, "tet_fw", %{seconds: seconds})
    {:noreply, socket}
  end

  def handle_info({:chat, msg}, socket) do
    unless msg.uid in socket.assigns.blocked, do: push(socket, "chat", msg)
    {:noreply, socket}
  end

  def handle_info({:player, player, origin}, socket) do
    socket =
      if origin != self() do
        {payload, socket} = patch(socket, present(player))
        push(socket, "player", payload)
        socket
      else
        socket
      end

    {:noreply, follow_map(socket, player)}
  end

  def handle_info({:map_state, id, snap}, socket) do
    if id == socket.assigns.map, do: push(socket, "map", snap)
    {:noreply, socket}
  end

  # Tiến Lên (Phase 17): tin của phòng / sảnh; tin lạ khác thì bỏ qua
  def handle_info(msg, socket) do
    case HacLongWeb.TienLenHandler.handle_info(msg, socket) do
      :skip ->
        case HacLongWeb.XiDachHandler.handle_info(msg, socket) do
          :skip ->
            case HacLongWeb.BauCuaHandler.handle_info(msg, socket) do
              :skip ->
                case HacLongWeb.LotoHandler.handle_info(msg, socket) do
                  :skip -> {:noreply, socket}
                  other -> other
                end

              other ->
                other
            end

          other ->
            other
        end

      other ->
        other
    end
  end

  # Nhân vật sang bản đồ khác: đổi kênh PubSub đang nghe và gửi ngay trạng thái bản đồ mới.
  # Phòng sự kiện đánh chung (HacLong.EventRoom): nghe kênh của phòng, người cùng phòng thấy nhau như bản đồ chung.
  defp follow_map(socket, player) do
    map_id =
      case player do
        %{pos: %{map: "tower"}, tower: %{room: room}} -> {:room, room}
        %{pos: %{map: id}} -> id
        _ -> nil
      end

    if map_id == socket.assigns.map do
      socket
    else
      if old = socket.assigns.map, do: unsubscribe(old)

      if map_id do
        case map_id do
          {:room, room} ->
            Phoenix.PubSub.subscribe(HacLong.PubSub, HacLong.EventRoom.topic(room))

            push(
              socket,
              "map",
              HacLong.EventRoom.snapshot(room) ||
                %{
                  map: "tower",
                  phase: HacLong.World.Clock.phase(),
                  monsters: [],
                  nodes: [],
                  players: []
                }
            )

          _ ->
            follow_shared(socket, map_id)
        end
      end

      assign(socket, :map, map_id)
    end
  end

  defp follow_shared(socket, map_id) do
    if Maps.get(map_id).private do
      push(socket, "map", %{
        map: map_id,
        phase: HacLong.World.Clock.phase(),
        monsters: [],
        nodes: [],
        players: []
      })
    else
      Phoenix.PubSub.subscribe(HacLong.PubSub, MapServer.topic(map_id))
      push(socket, "map", MapServer.snapshot(map_id))
    end
  end

  defp unsubscribe({:room, room}),
    do: Phoenix.PubSub.unsubscribe(HacLong.PubSub, HacLong.EventRoom.topic(room))

  defp unsubscribe(map_id) do
    unless Maps.get(map_id).private,
      do: Phoenix.PubSub.unsubscribe(HacLong.PubSub, MapServer.topic(map_id))
  end

  # Kèm các chỉ số tính sẵn (máu tối đa, tấn công, giá nghỉ trọ...) cho client hiển thị.
  # sự kiện đang diễn ra (quà đổi được) hoặc sự kiện sắp tới
  defp event_view(player) do
    case HacLong.Game.Events.current() do
      nil ->
        {e, days} = HacLong.Game.Events.next(Daily.today())
        %{active: false, next: %{name: e.name, icon: e.icon, days: days}}

      e ->
        %{
          active: true,
          id: e.id,
          name: e.name,
          icon: e.icon,
          desc: e.desc,
          token: e.token,
          shop: HacLong.Game.Events.shop(e, player)
        }
    end
  end

  defp slay_left(%{battle: %{live: true, over: false, encounter: %{until: until}}})
       when is_integer(until),
       do: max(0, until - System.system_time(:millisecond))

  defp slay_left(_), do: nil

  # Gửi nhân vật theo phần đổi (DECISIONS "Gửi nhân vật theo phần đổi"): so với bản đã gửi lần cuối trên kết nối này
  # (`socket.assigns.sent`), chỉ gửi khóa cấp 1 đã đổi và, với `view`, khóa cấp 2 đã đổi; `gone` / `view_gone`: khóa đã
  # bỏ. Client (net.js) ghép vào bản đầy đủ theo đúng thứ tự nhận. Chưa có bản cũ (hoặc nil) thì gửi đủ.
  defp patch(socket, nil), do: {%{player: nil}, assign(socket, :sent, nil)}

  defp patch(%{assigns: %{patch: true, sent: %{} = old}} = socket, new) do
    changed = for {k, v} <- new, Map.get(old, k, :__none) != v, into: %{}, do: {k, v}
    gone = for k <- Map.keys(old), not Map.has_key?(new, k), do: k

    {changed, view_extra} =
      case {old[:view], changed[:view]} do
        {%{} = ov, %{} = nv} ->
          vc = for {k, v} <- nv, Map.get(ov, k, :__none) != v, into: %{}, do: {k, v}
          vg = for k <- Map.keys(ov), not Map.has_key?(nv, k), do: k
          {Map.put(changed, :view, vc), %{view_patch: true, view_gone: vg}}

        _ ->
          {changed, %{}}
      end

    {Map.merge(%{player: changed, patch: true, gone: gone}, view_extra),
     assign(socket, :sent, new)}
  end

  defp patch(socket, new), do: {%{player: new}, assign(socket, :sent, new)}

  defp present(nil), do: nil

  # không gửi đối thủ đấu trường chạy như người (đồ đạc của người khác) xuống client
  defp present(%{battle: %{mirror: _} = b} = player),
    do: present(%{player | battle: Map.delete(b, :mirror)})

  defp present(player) do
    # có việc mới hoặc việc đã xong chờ trả: hiện dấu "!" trên đầu Trưởng Làng
    ready =
      Quests.available(player) != [] or
        Enum.any?(Map.keys(player.quests.active), &Quests.complete?(player, Data.quest(&1)))

    view =
      player
      |> Engine.view()
      |> Map.merge(%{
        questReady: ready,
        dailyReady: Daily.ready?(player),
        dailyLeft: Daily.seconds_left(),
        # đồ sát: số mili giây còn lại của lượt (client tự đếm theo đồng hồ máy mình, không lệch giờ)
        slayLeft: slay_left(player),
        tutorial: Tutorial.view(player),
        # việc của Ông Lão Câu Cá (Biển Long Vương)
        elder: HacLong.Game.Fishing.elder(player),
        # Đồi Sáo Diều / Hắc Long: việc Ông Lão Làm Diều, Phong Khí, trứng đang ấp, điều kiện làm lễ còn thiếu
        kite:
          Map.put(
            HacLong.Game.Kite.elder(player),
            :phong_khi,
            HacLong.Game.Kite.phong_khi(player)
          ),
        egg: HacLong.Game.DragonEgg.progress(player, System.os_time(:second)),
        hacMissing: HacLong.Game.DragonEgg.combine_missing(player),
        # Thương Nhân Chợ Nổi: món hôm nay, đã mua mấy lần
        trader: HacLong.Game.Trader.view(player, Daily.today()),
        # Động Bí Ẩn: cửa đêm nay có mở không (Lão Từ nói, cổng hiện khe đá phát sáng)
        secret: %{open: HacLong.World.Secret.open?(), night: HacLong.World.Clock.night?()},
        # Phase 4: tự đánh được ở bản đồ này không, loại quái cho chọn
        autoMap: %{
          ok: HacLong.Game.AutoHunt.map_ok?(player.pos.map),
          kinds: HacLong.Game.AutoHunt.kinds(player.pos.map)
        },
        achievements: Achievements.view(player),
        event: event_view(player),
        crafting: %{
          cook: HacLong.Game.Crafting.level(player, :cook),
          smith: HacLong.Game.Crafting.level(player, :smith),
          smithGold: HacLong.Game.Crafting.smith_gold(player)
        },
        chests:
          Enum.map(Chests.tiers(), fn t ->
            %{
              id: t.id,
              name: t.name,
              price: Chests.price(t, player.level),
              odds: Map.new(t.weights, fn {r, w} -> {r, w} end)
            }
          end)
      })

    # thùng đồ chung: client dùng `view.storage` (DECISIONS "Nhiều nhân vật")
    player |> Map.drop([:storage, :shared_storage]) |> Map.put(:view, view)
  end

  # đóng tab thì hủy giao dịch đang dở (người kia khỏi phải chờ)
  @impl true
  def terminate(_reason, socket) do
    if uid = socket.assigns[:user_id], do: Trade.cancel(uid)
    :ok
  end

  defp deleted({:ok, name, n}),
    do: {:ok, %{msg: "Đã xóa tài khoản @#{name} (#{n} nhân vật).", deleted: true}}

  defp deleted({:error, msg}), do: {:error, msg}
end
