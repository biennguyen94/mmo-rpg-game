defmodule HacLong.Slay do
  @moduledoc """
  Đồ sát (PK không cần đồng ý; thay PK cược vàng, đã bỏ; `DECISIONS.md` P18).

  - `attack/2` (gọi từ kênh của người tấn công): cả hai online, cùng bản đồ chung, không ở vùng
    an toàn (`RULES.slay.safe_maps`), cùng từ cấp `RULES.slay.min_level`. Người tấn công không đang đánh;
    người bị đánh đang đánh quái vẫn bị đồ sát ngay (trận đánh quái bị ngắt, quái được nhả ra giữ máu),
    chỉ không được khi đang trong một trận đồ sát khác (`DECISIONS.md` "Đồ sát cắt ngang trận đánh quái").
    Hai bên vào trận ngay (`Session.slay_begin/2`), đối thủ hiện như quái là bản sao chỉ số.
  - Máu hai bên giữ ở đây. Luân phiên lượt, người tấn công đi trước. Mỗi lượt `RULES.slay.turn_s`
    giây; quá giờ thì server đánh thường thay (`Session.slay_auto/1`).
  - Ra đòn: Session chạy Engine ở chế độ `live` (đối thủ không tự đánh trả), rồi báo `acted/4`;
    đối thủ nhận `{:slay_sync, ...}` (máu mới, dòng nhật ký, tới lượt mình).
  - Hết máu hoặc bỏ chạy là thua: chết như thường (mất vàng theo `death_gold_loss`, về Nhà), số
    vàng mất chuyển cho người thắng. `settle/4` giữ hai Session (như giao dịch) và ghi hai nhân vật
    + một dòng `pk_matches` trong **một transaction** (nhật ký vàng lý do `SLAY`).

  Chống lạm dụng (`DECISIONS.md` P19):
  - Người vừa gục được **bảo vệ** `RULES.slay.protect_s` giây (không bị đồ sát; tự đi đồ sát người khác
    thì mất bảo vệ).
  - Không giới hạn số lần đồ sát (anh bỏ giới hạn 3 lần / giờ cùng một người, 2026-10-26).
  - Người tấn công thắng một người **không** tên đỏ thì bị **tên đỏ** `RULES.slay.red_s` giây (cộng dồn).
    Người tên đỏ gục trong đồ sát mất vàng gấp `RULES.slay.red_gold_mult` lần. Hạ người tên đỏ thì không
    bị đỏ tên.
  - Mỗi trận xong báo kênh thế giới.

  Bảo vệ / tên đỏ giữ ở bảng ETS `:slay_marks` (đọc nhanh cho bản đồ, hồ sơ), số lần đánh
  theo cặp giữ trong trạng thái tiến trình; khởi động lại server thì mất (chấp nhận).

  Tiến trình này không bao giờ gọi đồng bộ vào Session (Session gọi vào đây), nên không khóa chéo.
  """
  use GenServer
  require Logger
  import Ecto.Query

  alias HacLong.{Repo, World}
  alias HacLong.Game.{BattleText, Characters, Daily, Data, Engine, Session}
  alias HacLong.World.Maps

  @r Data.rules().slay
  @duel_map Data.rules().duel.map
  @marks :slay_marks

  def rules, do: @r

  @doc "Đang tên đỏ không."
  def red?(uid), do: until(uid, :red) > now()

  @doc "Còn bao nhiêu giây được bảo vệ (0 nếu không)."
  def protected_s(uid), do: max(0, ceil((until(uid, :safe) - now()) / 1000))

  @doc "Còn bao nhiêu giây tên đỏ (0 nếu không)."
  def red_s(uid), do: max(0, ceil((until(uid, :red) - now()) / 1000))

  @doc "Các trận đồ sát gần nhất của `uid` (bảng `pk_matches`; `wager` = số vàng người thua mất)."
  def history(uid, n \\ 20) do
    from(m in "pk_matches",
      where: m.a_id == ^uid or m.b_id == ^uid,
      order_by: [desc: m.id],
      limit: ^n,
      select: %{
        id: m.id,
        a_id: m.a_id,
        b_id: m.b_id,
        a_name: m.a_name,
        b_name: m.b_name,
        wager: m.wager,
        winner_id: m.winner_id,
        rounds: m.rounds,
        at: m.inserted_at
      }
    )
    |> Repo.all()
  end

  defp until(uid, key) do
    case :ets.whereis(@marks) != :undefined && :ets.lookup(@marks, {uid, key}) do
      [{_, t}] -> t
      _ -> 0
    end
  end

  defp mark(uid, key, t), do: :ets.insert(@marks, {{uid, key}, t})
  defp now, do: System.system_time(:millisecond)

  def start_link(_), do: GenServer.start_link(__MODULE__, :ok, name: __MODULE__)

  @impl true
  def init(:ok) do
    if :ets.whereis(@marks) == :undefined,
      do: :ets.new(@marks, [:named_table, :public, read_concurrency: true])

    {:ok, %{fights: %{}, by_uid: %{}, next: 1, invites: %{}, duels: %{}}}
  end

  # ---------- Bắt đầu ----------

  @doc "`a` đồ sát `b`. Trả `{:ok, fight}` hoặc `{:error, lý_do}`."
  def attack(a, b) do
    if is_integer(b) and duel_foe(a) == b, do: duel_attack(a, b), else: slay_attack(a, b)
  end

  defp slay_attack(a, b) do
    with true <- (is_integer(b) and b != a) || {:error, "Không đánh được người này."},
         true <- Session.online?(b) || {:error, "Người này không online."},
         pa = Session.get(a),
         pb = Session.get(b),
         :ok <- check(pa, pb),
         :ok <- respawn_check(a, pa),
         {:ok, f} <- start(a, b, pa, pb),
         :ok <- begin(b, f, a, pa, nil),
         :ok <- begin(a, f, b, pb, b) do
      {:ok, f}
    end
  end

  # chiến trường: người đang chờ hồi sinh chưa được đánh (DECISIONS "Chiến trường bang")
  defp respawn_check(uid, p) do
    t = if p && battlefield?(p), do: HacLong.Battlefield.respawn_left(uid), else: 0
    if t > 0, do: {:error, "Bạn đang chờ hồi sinh (còn #{t} giây)."}, else: :ok
  end

  @doc "Điều kiện đồ sát (hàm thuần): người tấn công `pa`, người bị đánh `pb`."
  def check(pa, pb) do
    cond do
      pa == nil ->
        {:error, "Chưa có nhân vật."}

      pb == nil ->
        {:error, "Người này chưa có nhân vật."}

      pa.level < @r.min_level ->
        {:error, "Cần đạt cấp #{@r.min_level} mới được đồ sát."}

      pb.level < @r.min_level ->
        {:error, "#{pb.name} dưới cấp #{@r.min_level}, chưa đánh được."}

      pa.battle != nil ->
        {:error, "Bạn đang trong trận đấu."}

      slaying?(pb) ->
        {:error, "#{pb.name} đang bị đồ sát / đồ sát người khác."}

      pa.hp <= 0 ->
        {:error, "Bạn cần hồi máu trước."}

      pb.hp <= 0 ->
        {:error, "#{pb.name} đang gục ngã."}

      pa.pos.map != pb.pos.map ->
        {:error, "Hãy đến cùng bản đồ với #{pb.name}."}

      # bấm người trên bản đồ là đánh, không cần chạy sát bên: trong tầm theo cánh (DECISIONS "Tầm đánh theo cánh")
      max(abs(pa.pos.x - pb.pos.x), abs(pa.pos.y - pb.pos.y)) > HacLong.Game.Gear.reach(pa) ->
        {:error, "#{pb.name} ở xa quá, lại gần trong #{HacLong.Game.Gear.reach(pa)} ô để đồ sát."}

      # luật theo bản đồ / giờ sự kiện (cùng hàm với nút đồ sát trên bản đồ, `map_closed/1`)
      why = map_closed(pa) ->
        {:error, why}

      castle?(pa) and (pa[:guild] == nil or pb[:guild] == nil or pa.guild.id == pb.guild.id) ->
        {:error, "Trong Công Thành Chiến chỉ đánh người bang khác."}

      # Chiến trường bang (DECISIONS "Chiến trường bang"): chỉ bang địch, không đánh người đang ở trại bang họ
      battlefield?(pa) ->
        case HacLong.Battlefield.slay_check(pa, pb) do
          nil -> :ok
          why -> {:error, why}
        end

      true ->
        :ok
    end
  end

  @doc """
  Bản đồ người `p` đang đứng có cho đồ sát lúc này không (hàm đọc trạng thái sự kiện): nil = cho, chuỗi = lý do không.
  Chỉ xét luật theo bản đồ / giờ sự kiện (vùng an toàn, Hồ Tỷ Thí, Biển Long Vương / Đồi Sáo Diều theo giờ báo,
  Pháp Trường, Hỗn Chiến Thành, Công Thành Chiến); luật theo người (cấp, bang, bảo vệ) ở `check/2`. Client dùng để
  ẩn / hiện nút đồ sát trên bản đồ (`slayMap` trong `Engine.view`, DECISIONS "Sự kiện: luật đồ sát / gục / quái").
  """
  def map_closed(p) do
    m = p.pos.map

    cond do
      # bản đồ riêng không có trong danh sách (Tháp, phòng sự kiện)
      HacLong.World.Maps.get(m) == nil ->
        "Không đồ sát ở đây."

      not safe_ok?(p.pos) ->
        "Đây là vùng an toàn, không được đánh nhau."

      # Hồ Tỷ Thí: chỉ đánh đối thủ đấu trực tiếp của mình (đi qua `duel_attack/2`)
      m == @duel_map.map ->
        "Ở #{duel_name()} chỉ đánh đối thủ đấu trực tiếp của mình."

      # Biển Long Vương / Đồi Sáo Diều: chỉ đồ sát từ lúc báo sắp xuất hiện tới lúc xuất hiện
      m == HacLong.LakeEvent.map_id() and not HacLong.LakeEvent.pk_open?() ->
        "Biển Long Vương chỉ được đồ sát từ lúc báo Long Vương sắp nổi tới khi Ngài nổi."

      m == HacLong.Game.Kite.map_id() and not HacLong.SkyEvent.pk_open?() ->
        "Đồi Sáo Diều chỉ được đồ sát từ lúc báo Chim Lạc sắp tới tới khi chim xuất hiện."

      # Pháp Trường (DECISIONS "Pháp Trường Huyết Nguyệt"): chỉ đồ sát lúc Huyết Nguyệt mở
      m == HacLong.BloodMoon.map_id() and not HacLong.BloodMoon.open?() ->
        "Pháp Trường chỉ được đồ sát khi Huyết Nguyệt mọc."

      # Hỗn Chiến Thành (B-19): chỉ đánh nhau khi thành đang hỗn chiến (hết giờ vào)
      chaos_castle?(p) and not HacLong.ChaosCastle.fighting?() ->
        "Hỗn Chiến Thành chưa bắt đầu, chưa được đánh nhau."

      # Công Thành Chiến (B-22): chỉ lúc đang đánh
      castle?(p) and not HacLong.CastleSiege.fighting?() ->
        "Công Thành Chiến chưa bắt đầu, chưa được đánh nhau."

      # Vương Miện đang hiện: không mở trận đồ sát mới, trận đang dở đánh tiếp (DECISIONS "Công Thành Chiến: Vương Miện
      # hiện thì ngưng đồ sát")
      castle?(p) and HacLong.CastleSiege.status().crown ->
        "Vương Miện đang hiện: không đồ sát, hãy đánh Vương Miện. Đồ sát mở khi Vương Miện bị hạ."

      true ->
        nil
    end
  end

  @doc "Đang trong trận đồ sát chưa xong (không cắt ngang được)."
  def slaying?(p), do: match?(%{battle: %{over: false, encounter: %{slay: _}}}, p)

  defp safe_ok?(pos), do: pos.map not in @r.safe_maps and World.shared?(pos)

  # trong Hỗn Chiến Thành: không mất vàng, không tên đỏ / bảo vệ, thua là bị loại về Làng
  defp chaos_castle?(p), do: HacLong.ChaosCastle.map?(p.pos.map)
  defp castle?(p), do: p.pos.map == HacLong.CastleSiege.map_id()
  defp battlefield?(p), do: HacLong.Battlefield.map?(p.pos.map)

  # trận bắt đầu ở Pháp Trường lúc Huyết Nguyệt mở (`f.blood`)
  defp blood?(f), do: f[:blood] == true

  # bản đồ sự kiện (Hỗn Chiến Thành, Công Thành Chiến; Huyết Nguyệt theo trận): không tên đỏ / vàng thêm, thua về Làng
  defp event_map?(p), do: chaos_castle?(p) or castle?(p) or battlefield?(p)

  # Session `uid` vào trận với bản sao của `foe`; lỗi thì hủy trận (và trận đã mở của bên kia).
  defp begin(uid, f, foe, foe_p, undo) do
    case Session.slay_begin(uid, %{fight: public(f, uid), foe: opponent(foe_p, foe)}) do
      :ok ->
        :ok

      err ->
        abort(f.id)
        if undo, do: Session.slay_cancel(undo, f.id)
        err
    end
  end

  @doc "Bản sao chỉ số của `p` làm đối thủ: máu thật, máu hiện tại của người đó."
  def opponent(p, uid) do
    max_hp = Engine.derived(p).maxHp

    HacLong.Clone.opponent(p, uid)
    |> Map.merge(%{maxHp: max_hp, hp: min(p.hp, max_hp), special: nil})
  end

  # ---------- Đấu trực tiếp giao hữu (E2; DECISIONS "Bỏ Đấu trường, Võ Đường đánh bản sao người khác") ----------

  @duel_s Data.rules().duel.invite_s

  @doc "Bản đồ riêng của đấu trực tiếp."
  def duel_map, do: @duel_map.map

  @doc "Ô đứng trên bản đồ đấu trực tiếp: người mời (`true`) ô a, người nhận ô b."
  def duel_spot(inviter?) do
    [x, y] = if inviter?, do: @duel_map.a, else: @duel_map.b
    %{map: @duel_map.map, x: x, y: y}
  end

  @doc "`a` mời `b` đấu trực tiếp (giao hữu). Trả `{:ok, thông_báo}` hoặc `{:error, lý_do}`."
  def duel_invite(a, b) do
    with true <- (is_integer(b) and b != a) || {:error, "Không mời được người này."},
         true <- Session.online?(b) || {:error, "Người này không online."},
         pa = Session.get(a),
         pb = Session.get(b),
         :ok <- duel_check(a, b, pa, pb),
         :ok <- GenServer.call(__MODULE__, {:duel_invite, a, b}) do
      Phoenix.PubSub.broadcast(
        HacLong.PubSub,
        Session.topic(b),
        {:duel_invite, %{from: a, name: pa.name, level: pa.level, cls: pa.cls, s: @duel_s}}
      )

      {:ok, "Đã mời #{pb.name} đấu trực tiếp, chờ nhận (#{@duel_s} giây)."}
    end
  end

  @doc "`b` trả lời lời mời đấu: nhận (`true`) thì hai bên vào trận ngay, từ chối thì báo người mời."
  def duel_answer(b, false) do
    case GenServer.call(__MODULE__, {:duel_take, b}) do
      {:ok, a} ->
        notice(
          a,
          "⚔ #{(Session.get(b) || %{name: "Người kia"}).name} từ chối đấu trực tiếp."
        )

        {:ok, "Đã từ chối."}

      err ->
        err
    end
  end

  def duel_answer(b, true) do
    with {:ok, a} <- GenServer.call(__MODULE__, {:duel_take, b}),
         true <- Session.online?(a) || {:error, "Người mời đã rời game."},
         pa = Session.get(a),
         pb = Session.get(b),
         :ok <- duel_check(a, b, pa, pb),
         :ok <- GenServer.call(__MODULE__, {:duel_pair, a, b, pa, pb}) do
      # DECISIONS "Đấu trực tiếp ở Hồ Tỷ Thí": hai người tới hai đầu hồ, tự đi lại gần trong tầm cánh rồi đồ sát nhau
      Session.teleport(a, duel_spot(true))
      Session.teleport(b, duel_spot(false))

      notice(
        a,
        "⚔ #{pb.name} nhận đấu! Vào #{duel_name()}: lại gần trong tầm đánh rồi bấm Đồ sát (#{@duel_map.wait_s} giây không đánh thì về chỗ cũ)."
      )

      {:ok,
       "⚔ Vào #{duel_name()} với #{pa.name}: lại gần trong tầm đánh rồi bấm Đồ sát (#{@duel_map.wait_s} giây không đánh thì về chỗ cũ)."}
    end
  end

  defp duel_name, do: HacLong.World.Maps.get(@duel_map.map).name

  @doc "Đối thủ đấu trực tiếp đang chờ đánh ở Hồ Tỷ Thí của `uid` (nil nếu không)."
  def duel_foe(uid), do: GenServer.call(__MODULE__, {:duel_foe, uid})

  # hai người đã ở Hồ Tỷ Thí: `a` bấm đồ sát `b` thì vào trận đấu trực tiếp (giao hữu: không chết, không mất vàng, không điểm)
  defp duel_attack(a, b) do
    pa = Session.get(a)
    pb = Session.get(b)

    cond do
      pa == nil or pb == nil ->
        {:error, "Người này chưa có nhân vật."}

      pa.battle != nil ->
        {:error, "Bạn đang trong trận đấu."}

      pb.battle != nil ->
        {:error, "#{pb.name} đang trong trận đấu."}

      pa.pos.map != pb.pos.map ->
        {:error, "Hãy đến cùng bản đồ với #{pb.name}."}

      max(abs(pa.pos.x - pb.pos.x), abs(pa.pos.y - pb.pos.y)) > HacLong.Game.Gear.reach(pa) ->
        {:error, "#{pb.name} ở xa quá, lại gần trong #{HacLong.Game.Gear.reach(pa)} ô để đánh."}

      true ->
        {back, hp0} = GenServer.call(__MODULE__, {:duel_backs, a, b})
        pa = %{pa | hp: Engine.derived(pa).maxHp}
        pb = %{pb | hp: Engine.derived(pb).maxHp}

        with {:ok, f} <- GenServer.call(__MODULE__, {:start, a, b, pa, pb, :duel, back, hp0}),
             :ok <- begin(b, f, a, pa, nil),
             :ok <- begin(a, f, b, pb, b) do
          {:ok, f}
        end
    end
  end

  @doc "Điều kiện đấu trực tiếp (hàm thuần): cả hai rảnh tay, khác tài khoản."
  def duel_check(a, b, pa, pb) do
    cond do
      pa == nil or pb == nil ->
        {:error, "Người này chưa có nhân vật."}

      b in HacLong.Accounts.account_rows(a) ->
        {:error, "Không đấu nhân vật cùng tài khoản."}

      pa.battle != nil ->
        {:error, "#{pa.name} đang trong trận đấu."}

      pb.battle != nil ->
        {:error, "#{pb.name} đang trong trận đấu."}

      pa.hp <= 0 ->
        {:error, "#{pa.name} đang gục ngã."}

      pb.hp <= 0 ->
        {:error, "#{pb.name} đang gục ngã."}

      true ->
        :ok
    end
  end

  # ---------- API cho Session ----------

  def start(a, b, pa, pb), do: GenServer.call(__MODULE__, {:start, a, b, pa, pb, :slay})
  def abort(id), do: GenServer.call(__MODULE__, {:abort, id})

  @doc "Trận đồ sát của `uid`: `%{id, foe, mine, hp, foe_hp, until, map, first, fx, foe_fx, foe_char}` hoặc nil."
  def peek(uid), do: GenServer.call(__MODULE__, {:peek, uid})

  @doc """
  `uid` vừa ra đòn xong ở lượt của mình: máu mình và máu đối thủ sau lượt; `lines` là nhật ký trận
  của lượt đó (phía người đánh), được đổi góc nhìn rồi ghi sang nhật ký đối thủ.
  `extra`: `fx` / `foe_fx` trạng thái trận mới của mình / đối thủ (`Engine.pvp_fx/1`), `foe_lines` dòng nhật ký
  đã ở góc nhìn đối thủ (khiên đỡ, bất tử…).
  """
  def acted(uid, hp, foe_hp, auto? \\ false, lines \\ [], extra \\ %{}),
    do: GenServer.call(__MODULE__, {:acted, uid, hp, foe_hp, auto?, lines, extra})

  @doc "`uid` bỏ chạy: thua như gục ngã."
  def flee(uid), do: GenServer.call(__MODULE__, {:flee, uid})

  @doc false
  def reset, do: GenServer.call(__MODULE__, :reset)

  # ---------- GenServer ----------

  @impl true
  def handle_call({:duel_invite, a, b}, _from, s) do
    cond do
      Map.has_key?(s.by_uid, a) ->
        {:reply, {:error, "Bạn đang trong một trận."}, s}

      Map.has_key?(s.by_uid, b) ->
        {:reply, {:error, "Người này đang trong một trận."}, s}

      true ->
        {:reply, :ok,
         put_in(s.invites[b], {a, System.system_time(:millisecond) + @duel_s * 1000})}
    end
  end

  def handle_call({:duel_pair, a, b, pa, pb}, _from, s) do
    ref = make_ref()
    Process.send_after(self(), {:duel_wait_over, a, b, ref}, @duel_map.wait_s * 1000)

    duels =
      s.duels
      |> Map.put(a, %{foe: b, back: pa.pos, hp: pa.hp, ref: ref})
      |> Map.put(b, %{foe: a, back: pb.pos, hp: pb.hp, ref: ref})

    {:reply, :ok, %{s | duels: duels}}
  end

  def handle_call({:duel_foe, uid}, _from, s), do: {:reply, get_in(s.duels, [uid, :foe]), s}

  def handle_call({:duel_backs, a, b}, _from, s) do
    da = s.duels[a] || %{}
    db = s.duels[b] || %{}
    # đã vào trận: bỏ hẹn giờ chờ (xong trận Session tự về chỗ cũ)
    duels = s.duels |> Map.delete(a) |> Map.delete(b)

    {:reply, {%{a => da[:back], b => db[:back]}, %{a => da[:hp], b => db[:hp]}},
     %{s | duels: duels}}
  end

  def handle_call({:duel_take, b}, _from, s) do
    {inv, invites} = Map.pop(s.invites, b)
    s = %{s | invites: invites}

    case inv do
      {a, until} ->
        if until >= System.system_time(:millisecond),
          do: {:reply, {:ok, a}, s},
          else: {:reply, {:error, "Lời mời đã hết hạn."}, s}

      nil ->
        {:reply, {:error, "Không có lời mời đấu nào."}, s}
    end
  end

  def handle_call({:start, a, b, pa, pb, mode}, from, s),
    do: handle_call({:start, a, b, pa, pb, mode, %{}, %{}}, from, s)

  def handle_call({:start, a, b, pa, pb, mode, back, hp0}, _from, s) do
    cond do
      mode == :slay and protected_s(b) > 0 ->
        {:reply, {:error, "#{pb.name} vừa gục, đang được bảo vệ (còn #{protected_s(b)} giây)."},
         s}

      Map.has_key?(s.by_uid, a) ->
        {:reply, {:error, "Bạn đang trong một trận đồ sát."}, s}

      Map.has_key?(s.by_uid, b) ->
        {:reply, {:error, "#{pb.name} đang trong một trận đồ sát."}, s}

      true ->
        f = %{
          id: s.next,
          a: a,
          b: b,
          names: %{a => pa.name, b => pb.name},
          red: %{a => red?(a), b => red?(b)},
          hp: %{a => pa.hp, b => pb.hp},
          # chiến trường: máu tối đa lúc vào trận để chốt theo % máu khi hết `max_turns` lượt
          maxhp:
            if(HacLong.Battlefield.map?(pa.pos.map),
              do: %{a => Engine.derived(pa).maxHp, b => Engine.derived(pb).maxHp}
            ),
          # hiệu ứng chéo (DECISIONS "Đồ sát: hiệu ứng chéo"): trạng thái trận mỗi bên (`Engine.pvp_fx/1`, nil: đầu trận)
          # và nhân vật lúc vào trận (đồ, thú cưng) để bên kia tính đòn đỡ của người này
          fx: %{a => nil, b => nil},
          chars: %{a => pa, b => pb},
          map: pa.pos.map,
          # Huyết Nguyệt: trận bắt đầu lúc trăng đang mọc ở Pháp Trường thì chốt theo luật sự kiện kể cả khi trăng đã lặn
          # giữa trận (DECISIONS "Pháp Trường Huyết Nguyệt")
          blood: mode == :slay and HacLong.BloodMoon.active_at?(pa.pos.map),
          # :slay đồ sát | :duel đấu trực tiếp giao hữu (không chết, không vàng, không điểm)
          mode: mode,
          # đấu trực tiếp: chỗ cũ và máu cũ của mỗi người trước khi vào Hồ Tỷ Thí (xong trận trả lại)
          back: back,
          hp0: hp0,
          turn: a,
          turns: 0,
          misses: 0,
          until: nil,
          timer: nil
        }

        f = arm(f)

        # tự đi đồ sát thì mất bảo vệ
        if mode == :slay, do: :ets.delete(@marks, {a, :safe})

        s = %{
          s
          | fights: Map.put(s.fights, f.id, f),
            by_uid: s.by_uid |> Map.put(a, f.id) |> Map.put(b, f.id),
            next: s.next + 1
        }

        {:reply, {:ok, f}, s}
    end
  end

  def handle_call({:abort, id}, _from, s), do: {:reply, :ok, drop(s, id)}

  def handle_call({:peek, uid}, _from, s) do
    {:reply, with(%{} = f <- fight(s, uid), do: public(f, uid)), s}
  end

  def handle_call({:acted, uid, hp, foe_hp, auto?, lines, extra}, _from, s) do
    case fight(s, uid) do
      %{turn: ^uid} = f ->
        foe = foe(f, uid)
        dmg = max(0, f.hp[foe] - max(foe_hp, 0))
        healed = max(0, hp - f.hp[uid])
        hp = max(hp, 0)
        f = %{f | hp: %{uid => hp, foe => max(foe_hp, 0)}, turns: f.turns + 1, misses: 0}

        fx =
          (f[:fx] || %{})
          |> then(&if(extra[:fx], do: Map.put(&1, uid, extra.fx), else: &1))
          |> then(&if(extra[:foe_fx], do: Map.put(&1, foe, extra.foe_fx), else: &1))

        f = Map.put(f, :fx, fx)

        # một khối lượt của người vừa đánh trong nhật ký người bị đánh (cách dòng với lượt trước)
        turn = "slay-#{f.turns}"

        text =
          (sync_text(f.names[uid], f.names[foe], lines, dmg, healed, auto?) ++
             Enum.map(extra[:foe_lines] || [], &entry(&1, "bad")))
          |> Enum.map(&Map.put(&1, :turn, turn))

        cond do
          f.hp[foe] <= 0 ->
            # đòn kết liễu: người thua vẫn thấy chi tiết đòn trước dòng "… hạ gục <tên>"
            f = Map.put(f, :last, text)
            {:reply, {:ok, %{mine: false, until: nil}}, finish(s, f, uid, foe, :ko)}

          # gục vì độc đầu lượt của mình
          hp <= 0 ->
            {:reply, {:ok, %{mine: false, until: nil}}, finish(s, f, foe, uid, :ko)}

          # chiến trường: hết `max_turns` lượt thì ai còn % máu cao hơn thắng (bằng nhau: người vừa đánh thắng)
          f[:maxhp] != nil and f.turns >= HacLong.Battlefield.rules().max_turns ->
            pct = fn id -> f.hp[id] / max(1, f.maxhp[id]) end
            {w, l} = if pct.(foe) > pct.(uid), do: {foe, uid}, else: {uid, foe}
            {:reply, {:ok, %{mine: false, until: nil}}, finish(s, f, w, l, :turns)}

          true ->
            cancel(f)
            f = arm(%{f | turn: foe})

            # đối thủ bị choáng: Session của họ tự bỏ lượt ngay khi nhận tin này (không chờ hết giờ)
            Session.slay_sync(foe, %{
              id: f.id,
              hp: f.hp[foe],
              foe_hp: hp,
              until: f.until,
              text: text,
              fx: fx[foe],
              stunned:
                match?(%{effects: [_ | _]}, fx[foe]) and
                  Enum.any?(fx[foe].effects, &(&1.id == "stun"))
            })

            {:reply, {:ok, %{mine: false, until: f.until}}, put(s, f)}
        end

      nil ->
        {:reply, {:error, "Trận đồ sát đã kết thúc."}, s}

      _ ->
        {:reply, {:error, "Chưa tới lượt bạn."}, s}
    end
  end

  def handle_call({:flee, uid}, _from, s) do
    case fight(s, uid) do
      nil -> {:reply, {:error, "Trận đồ sát đã kết thúc."}, s}
      f -> {:reply, :ok, finish(s, f, foe(f, uid), uid, :fled)}
    end
  end

  def handle_call(:reset, _from, s) do
    Enum.each(s.fights, fn {_, f} -> cancel(f) end)
    :ets.delete_all_objects(@marks)
    {:reply, :ok, elem(init(:ok), 1)}
  end

  @impl true
  # hết giờ chờ ở Hồ Tỷ Thí mà chưa đánh: cả hai về chỗ cũ
  def handle_info({:duel_wait_over, a, b, ref}, s) do
    case s.duels[a] do
      %{ref: ^ref} ->
        for {uid, d} <- [{a, s.duels[a]}, {b, s.duels[b]}], d do
          Session.teleport(uid, d.back)
          notice(uid, "⚔ Hết giờ đấu trực tiếp mà chưa đánh: về chỗ cũ.")
        end

        {:noreply, %{s | duels: s.duels |> Map.delete(a) |> Map.delete(b)}}

      _ ->
        {:noreply, s}
    end
  end

  def handle_info({:turn_over, id, uid}, s) do
    case s.fights[id] do
      %{turn: ^uid} = f ->
        if f.misses >= @r.max_timeouts do
          # đánh thay mãi không được (Session không chạy): người này thua
          {:noreply, finish(s, f, foe(f, uid), uid, :fled)}
        else
          Task.start(fn -> auto(uid) end)
          {:noreply, put(s, arm(%{f | misses: f.misses + 1}))}
        end

      _ ->
        {:noreply, s}
    end
  end

  defp auto(uid) do
    Session.slay_auto(uid)
  catch
    :exit, _ -> :ok
  end

  # ---------- Kết thúc ----------

  defp finish(s, f, winner, loser, why) do
    cancel(f)
    Task.start(fn -> settle(f, winner, loser, why) end)
    drop(s, f.id)
  end

  @doc """
  Chốt trận `f`: `loser` chết như thường (mất vàng, về Nhà), số vàng mất chuyển cho `winner`.
  Giữ cả hai Session rồi ghi hai nhân vật + `pk_matches` trong một transaction.
  """
  def settle(%{mode: :duel} = f, winner, loser, why), do: settle_duel(f, winner, loser, why)

  def settle(f, winner, loser, why) do
    with {:ok, rw, pw} <- Session.hold(winner) do
      case Session.hold(loser) do
        {:ok, rl, pl} ->
          try do
            {pw2, pl2, lost} = outcome(f, pw, pl, winner, why)

            # Huyết Nguyệt: +1 mạng, cơ hội rơi ngọc vào túi người hạ (lưu cùng transaction bên dưới)
            blood = blood?(f)

            {pw2, jewel} =
              if blood, do: blood_kill(f, winner, loser, pw, pl, pw2), else: {pw2, nil}

            # Bảng Truy Nã (DECISIONS "Bảng Truy Nã"): chỉ đồ sát ngoài bản đồ (không sự kiện); người hạ ăn mọi lệnh
            # treo lên người gục, ghi cùng transaction bên dưới
            open? = not blood and not event_map?(pw) and in_fight?(pl, f)
            wanted = open? and HacLong.Bounty.wanted?(loser, f.names[loser])

            {bounty, bids} =
              if wanted,
                do:
                  HacLong.Bounty.claimable(winner, loser, f.names[loser],
                    same_party: same_party?(winner, loser)
                  ),
                else: {0, []}

            pw2 = if bounty > 0, do: bounty_gold(pw2, bounty, f.names[loser]), else: pw2

            day = Date.from_iso8601!(Daily.today())

            Repo.transaction(fn ->
              {1, [%{id: id}]} =
                Repo.insert_all(
                  "pk_matches",
                  [
                    %{
                      a_id: f.a,
                      b_id: f.b,
                      a_name: f.names[f.a],
                      b_name: f.names[f.b],
                      wager: lost,
                      winner_id: winner,
                      rounds: f.turns,
                      day: day,
                      inserted_at: DateTime.truncate(DateTime.utc_now(), :second)
                    }
                  ],
                  returning: [:id]
                )

              if bids != [], do: HacLong.Bounty.mark_claimed!(bids, winner, f.names[winner])
              Characters.save!(winner, pw2, "SLAY", "pk:#{id}")
              Characters.save!(loser, pl2, "SLAY", "pk:#{id}")
            end)

            if pl2.pos.map != pl.pos.map, do: World.leave(pl, loser)

            # Chiến Trường (DECISIONS "Chiến trường bang"): điểm cho bang người thắng, không tên đỏ, không mất vàng,
            # người thua về trại chờ hồi sinh; không báo kênh chung
            bf = if battlefield?(pw), do: battlefield_kill(f, winner, loser, pw, pl)

            cond do
              blood ->
                :ok

              chaos_castle?(pw) ->
                HacLong.ChaosCastle.kill(winner, :player)

              # Công Thành Chiến: + điểm cho bang người thắng, người gục chờ trước khi vào lại thành
              # người chủ động đánh (f.a) mà thua: bang người đó − points.attack_lose
              castle?(pw) ->
                HacLong.CastleSiege.kill(pw[:guild], loser, f.names[loser])
                if loser == f.a, do: HacLong.CastleSiege.attack_lost(pl[:guild])

              bf ->
                :ok

              true ->
                marks(f, winner, loser, wanted)
            end

            # người gục được hỏi có treo thưởng lên người vừa hạ mình không (giao diện: hộp nhỏ trên bản đồ)
            if open? do
              HacLong.Bounty.record_kill(loser, winner, f.names[winner])

              Phoenix.PubSub.broadcast(
                HacLong.PubSub,
                Session.topic(loser),
                {:bounty_offer, f.names[winner]}
              )
            end

            if bids != [],
              do: HacLong.Bounty.claimed(bids, f.names[winner], f.names[loser], bounty)

            if !bf, do: HacLong.Chat.system(announce(f, winner, loser, why))
            Session.release(winner, rw, pw2)
            Session.release(loser, rl, pl2)

            for uid <- [winner, loser],
                back = (f[:back] || %{})[uid],
                do: Session.teleport(uid, back)

            # chiến trường: người gục về trại bang mình (cùng bản đồ: dời chỗ qua Session để bản đồ thấy)
            if bf && bf.camp, do: Session.teleport(loser, bf.camp)

            if bf do
              notice(winner, "⚔ Bạn hạ #{f.names[loser]}." <> bf.note)

              notice(
                loser,
                "💀 Bạn bị #{f.names[winner]} hạ (không mất vàng). Về trại, chờ #{HacLong.Battlefield.rules().respawn_s} giây hồi sinh."
              )
            else
              if blood do
                notice(
                  winner,
                  "🩸 Bạn hạ #{f.names[loser]}." <>
                    if(jewel, do: " Nhặt được #{Data.item(jewel).name}!", else: "")
                )

                notice(
                  loser,
                  "💀 Bạn bị #{f.names[winner]} hạ ở Pháp Trường (không mất vàng). Nghỉ #{HacLong.BloodMoon.rules().relock_s} giây rồi vào lại."
                )
              else
                notice(
                  winner,
                  "🗡 Bạn hạ #{f.names[loser]}, nhận #{lost} vàng." <>
                    if(bounty > 0, do: " 🎯 Tiền truy nã: #{bounty} vàng!", else: "")
                )

                notice(
                  loser,
                  if(why == :fled,
                    do:
                      "💀 Bạn bỏ chạy khỏi #{f.names[winner]}: tính như gục ngã, mất #{lost} vàng.",
                    else: "💀 Bạn bị #{f.names[winner]} hạ, mất #{lost} vàng."
                  )
                )
              end
            end
          rescue
            e ->
              Logger.error("Đồ sát #{f.a}-#{f.b} lỗi: " <> Exception.message(e))
              Session.release(winner, rw, nil)
              Session.release(loser, rl, nil)
              unstick(f)
          end

        other ->
          Logger.error("Đồ sát #{f.a}-#{f.b}: không giữ được #{loser}: #{inspect(other)}")
          Session.release(winner, rw, nil)
          unstick(f)
      end
    else
      other ->
        Logger.error("Đồ sát #{f.a}-#{f.b}: không giữ được #{winner}: #{inspect(other)}")
        unstick(f)
    end
  end

  # chốt trận không xong (trận đã bỏ khỏi Slay): hai người thoát trận như bỏ chạy, không mất gì — không kẹt "Lượt của
  # đối thủ" mãi (DECISIONS "Đồ sát: gỡ kẹt khi chốt trận lỗi")
  defp unstick(f) do
    for uid <- [f.a, f.b] do
      try do
        Session.slay_unstick(uid)
      catch
        _, _ -> :ok
      end
    end

    :ok
  end

  # Huyết Nguyệt: tính mạng, ngọc rơi thì vào túi người hạ (`pw2`) kèm một dòng nhật ký trận
  defp blood_kill(f, winner, loser, pw, pl, pw2) do
    jewel =
      HacLong.BloodMoon.kill(
        winner,
        loser,
        %{name: f.names[winner], rebirths: pw[:rebirths]},
        %{name: f.names[loser], rebirths: pl[:rebirths]}
      )

    if jewel do
      pw2 = %{pw2 | inv: Map.update(pw2.inv, jewel, 1, &(&1 + 1))}
      line = "🩸 Huyết Nguyệt: nhặt được #{Data.item(jewel).name}!"
      {if(pw2.battle, do: log(pw2, line, "win"), else: pw2), jewel}
    else
      {pw2, nil}
    end
  end

  @doc false
  def outcome(f, pw, pl, winner, why) do
    pl2 =
      if in_fight?(pl, f) do
        pl = %{pl | hp: 0}

        pl =
          cond do
            why == :fled ->
              log(pl, "🏃 #{pl.name} bỏ chạy: tính như gục ngã.", "bad")

            why == :turns ->
              log(
                pl,
                "⏱ Hết #{HacLong.Battlefield.rules().max_turns} lượt: #{f.names[winner]} còn nhiều máu hơn, #{pl.name} thua.",
                "bad"
              )

            true ->
              Enum.reduce(f[:last] || [], pl, &push(&2, entry(&1, "bad")))
              |> log("#{f.names[winner]} hạ gục #{pl.name}.", "bad")
          end

        # Huyết Nguyệt: gục không mất vàng như bản đồ sự kiện (Engine.lose xem `battle.blood_moon`)
        pl = if blood?(f), do: put_in(pl.battle[:blood_moon], true), else: pl
        {_, pl2} = Engine.finish_lose(pl)

        cc? = event_map?(pl) or blood?(f)

        # tên đỏ gục: mất vàng gấp `red_gold_mult` lần (không áp trong Hỗn Chiến Thành)
        extra =
          if f.red[foe(f, winner)] and not cc?,
            do: min(pl2.gold, floor(Engine.death_loss(pl) * (@r.red_gold_mult - 1))),
            else: 0

        pl2 =
          if extra > 0,
            do: log(%{pl2 | gold: pl2.gold - extra}, "🔴 Tên đỏ: mất thêm #{extra} vàng.", "bad"),
            else: pl2

        cond do
          # chiến trường: hồi sinh đầy máu ở trại (Slay dời về trại sau khi chốt)
          battlefield?(pl) -> %{pl2 | hp: Engine.derived(pl2).maxHp}
          cc? -> %{pl2 | pos: World.village_spawn()}
          true -> %{pl2 | pos: Maps.home_spawn()}
        end
      else
        pl
      end

    lost = max(0, pl.gold - pl2.gold)

    pw2 =
      if in_fight?(pw, f) do
        {_, pw} = Engine.finish_win(%{pw | hp: max(1, f.hp[winner])})
        pw = %{pw | gold: pw.gold + lost}
        pw = put_in(pw.battle.reward, %{pw.battle.reward | gold: lost})

        text =
          cond do
            blood?(f) and why == :fled -> "#{f.names[foe(f, winner)]} bỏ chạy."
            blood?(f) -> "Bạn hạ #{f.names[foe(f, winner)]}."
            why == :fled -> "#{f.names[foe(f, winner)]} bỏ chạy. Bạn nhận #{lost} vàng."
            true -> "Bạn nhận #{lost} vàng của #{f.names[foe(f, winner)]}."
          end

        log(pw, text, "win")
      else
        %{pw | gold: pw.gold + lost}
      end

    {pw2, pl2, lost}
  end

  # tiền truy nã cộng vào người hạ (kèm dòng nhật ký trận, phần thưởng trận)
  defp bounty_gold(pw, gold, name) do
    pw = %{pw | gold: pw.gold + gold}

    if pw.battle do
      pw = update_in(pw.battle.reward, &%{&1 | gold: (&1.gold || 0) + gold})
      log(pw, "🎯 Hạ kẻ bị truy nã #{name}: nhận #{gold} vàng tiền thưởng.", "win")
    else
      pw
    end
  end

  defp same_party?(a, b) do
    case HacLong.Party.of(a) do
      %{members: m} -> b in m
      _ -> false
    end
  catch
    :exit, _ -> false
  end

  # người thua được bảo vệ; người tấn công hạ người không tên đỏ thì bị tên đỏ (cộng dồn). Hạ người đang bị truy nã
  # (Bảng Truy Nã) cũng không bị tên đỏ.
  defp marks(f, winner, loser, wanted) do
    t = now()
    mark(loser, :safe, t + @r.protect_s * 1000)

    if winner == f.a and not f.red[loser] and not wanted,
      do: mark(winner, :red, max(until(winner, :red), t) + @r.red_s * 1000)
  end

  # Đấu trực tiếp xong: không ai chết / mất vàng / điểm; hai bên trả lại máu trước trận (giao hữu).
  defp settle_duel(f, winner, loser, why) do
    with {:ok, rw, pw} <- Session.hold(winner) do
      case Session.hold(loser) do
        {:ok, rl, pl} ->
          try do
            how = if why == :fled, do: "#{f.names[loser]} bỏ chạy. ", else: ""

            pw2 =
              duel_end(
                winner,
                pw,
                f,
                "win",
                [],
                "🏆 #{how}#{f.names[winner]} thắng!",
                "win"
              )

            pl2 =
              duel_end(
                loser,
                pl,
                f,
                "lose",
                if(why == :fled, do: [], else: f[:last] || []),
                "#{f.names[loser]} thua #{f.names[winner]}. Giao hữu: không mất gì.",
                "bad"
              )

            Characters.save!(winner, pw2, "DUEL")
            Characters.save!(loser, pl2, "DUEL")

            HacLong.Chat.system("⚔ Đấu trực tiếp: #{f.names[winner]} thắng #{f.names[loser]}.")

            Session.release(winner, rw, pw2)
            Session.release(loser, rl, pl2)

            # `duel_end` đã đặt chỗ cũ, `release` đổi bản đồ trong Session: chỉ dịch chuyển khi chưa về đúng chỗ (vd giữ
            # quá giờ nên lần nhả bị bỏ qua). Dịch chuyển luôn thì `relocate` đóng màn kết quả của cả hai ngay (lỗi cũ)
            for uid <- [winner, loser],
                back = (f[:back] || %{})[uid],
                match?(%{pos: pos} when pos != back, Session.get(uid)),
                do: Session.teleport(uid, back)

            notice(winner, "⚔ Thắng #{f.names[loser]} (đấu trực tiếp).")
            notice(loser, "⚔ Thua #{f.names[winner]} (đấu trực tiếp).")
          rescue
            e ->
              Logger.error("Đấu trực tiếp #{f.a}-#{f.b} lỗi: " <> Exception.message(e))
              Session.release(winner, rw, nil)
              Session.release(loser, rl, nil)
              unstick(f)
          end

        other ->
          Logger.error("Đấu trực tiếp #{f.a}-#{f.b}: không giữ được #{loser}: #{inspect(other)}")
          Session.release(winner, rw, nil)
          unstick(f)
      end
    else
      other ->
        Logger.error("Đấu trực tiếp #{f.a}-#{f.b}: không giữ được #{winner}: #{inspect(other)}")
        unstick(f)
    end
  end

  defp duel_end(uid, p, f, result, lines, text, kind) do
    if in_fight?(p, f) do
      hp0 = p.battle.encounter[:hp0] || p.hp
      back = p.battle.encounter[:back]
      p = Enum.reduce(lines, p, &push(&2, entry(&1, "bad"))) |> log(text, kind)

      b =
        Map.merge(p.battle, %{
          over: true,
          result: result,
          reward: %{xp: 0, gold: 0, items: [], levels: 0}
        })

      # về chỗ cũ: chỉ đổi `pos`; Session đổi bản đồ khi nhận lại nhân vật (`release`), vì bản đồ theo dõi tiến trình gọi
      # vào bản đồ (gọi từ đây thì tiến trình này xong là người chơi biến mất khỏi danh sách trên bản đồ)
      _ = uid
      p = %{p | battle: b, hp: max(1, min(hp0, Engine.derived(p).maxHp))}
      if back, do: HacLong.World.drop_stale_tower(%{p | pos: back}), else: p
    else
      p
    end
  end

  # chiến trường: cộng điểm bang người thắng, người thua chờ hồi sinh + bảo vệ (`respawn_s` + `protect_s`), chỗ về trại
  defp battlefield_kill(f, winner, loser, pw, pl) do
    r = HacLong.Battlefield.rules()
    mark(loser, :safe, now() + (r.respawn_s + r.protect_s) * 1000)

    pts =
      HacLong.Battlefield.kill(pw.pos.map, winner, loser, %{
        winner_gid: pw[:guild] && pw.guild.id,
        winner_cs: pw[:rebirths] || 0,
        loser_cs: pl[:rebirths] || 0,
        winner_name: f.names[winner],
        loser_name: f.names[loser]
      })

    %{
      camp: HacLong.Battlefield.camp_pos(pl.pos.map, pl[:guild] && pl.guild.id),
      note:
        if(pts > 0,
          do: " Bang bạn +#{pts} điểm.",
          else: " Không tính điểm (hạ người này nhiều lần)."
        )
    }
  end

  defp announce(f, winner, loser, why) do
    where = Maps.get(f.map).name

    if why == :fled,
      do: "🗡 #{f.names[loser]} bỏ chạy khỏi #{f.names[winner]} ở #{where}.",
      else: "🗡 #{f.names[winner]} đã đồ sát #{f.names[loser]} ở #{where}."
  end

  defp in_fight?(p, f),
    do: match?(%{battle: %{over: false, encounter: %{slay: id}}} when id == f.id, p)

  defp log(p, text, kind), do: push(p, %{text: text, kind: kind})

  defp push(p, e), do: put_in(p.battle.log, Enum.take(p.battle.log ++ [e], -60))

  defp entry(%{} = e, _kind), do: e
  defp entry(t, kind) when is_binary(t), do: %{text: t, kind: kind}

  # ---------- Tiện ích ----------

  # Nhật ký lượt của người đánh, đổi sang góc nhìn người bị đánh (một dòng mỗi dòng gốc).
  # Không có dòng nào (lượt chạy ngoài Session) thì tóm tắt theo máu như trước.
  defp sync_text(name, foe_name, lines, dmg, healed, auto?) do
    who = if auto?, do: "#{name} (hết giờ, tự đánh)", else: name

    mirrored =
      for l <- lines,
          e = entry(l, "bad"),
          not (e.text =~ ~r/ hồi 0 máu/u),
          do: flip(e, name, foe_name)

    case mirrored do
      [] ->
        cond do
          dmg > 0 -> [entry("⚔ #{who} gây #{dmg} sát thương cho bạn.", "bad")]
          healed > 0 -> [entry("#{who} hồi #{healed} máu.", "bad")]
          true -> [entry("#{who} ra đòn nhưng không trúng.", "bad")]
        end

      _ when auto? ->
        [entry("⏱ #{name} hết giờ, server đánh thay.", "bad") | mirrored]

      _ ->
        mirrored
    end
  end

  # dòng của người đánh → góc nhìn người bị đánh: chữ thêm tên người đánh (`BattleText.mirror/4`), `who` đổi bên
  # (tên đậm, màu, ⚔ sát thương, máu còn lại vẫn vẽ như dòng của mình — DECISIONS "Nhật ký trận dễ đọc")
  defp flip(e, name, foe_name) do
    e = %{e | text: BattleText.mirror(e.text, name, foe_name), kind: "bad"}

    case e[:who] do
      "me" -> %{e | who: "foe"}
      "foe" -> %{e | who: "me"}
      _ -> e
    end
  end

  defp public(f, uid) do
    foe = foe(f, uid)

    %{
      id: f.id,
      foe: foe,
      mine: f.turn == uid,
      hp: f.hp[uid],
      foe_hp: f.hp[foe],
      until: f.until,
      map: f.map,
      # lượt đầu của người tấn công (đòn mở màn, `RULES.slay.first_strike_mult`)
      first: f.turns == 0,
      duel: f[:mode] == :duel,
      back: (f[:back] || %{})[uid],
      hp0: (f[:hp0] || %{})[uid],
      fx: (f[:fx] || %{})[uid],
      foe_fx: (f[:fx] || %{})[foe],
      foe_char: (f[:chars] || %{})[foe]
    }
  end

  defp arm(f) do
    # DECISIONS "Lượt đánh người 5 giây": thêm fx_grace_ms cho hiệu ứng đòn trước (client hiện tối đa turn_s giây)
    ms = @r.turn_s * 1000 + Map.get(@r, :fx_grace_ms, 0)
    timer = Process.send_after(self(), {:turn_over, f.id, f.turn}, ms)
    %{f | timer: timer, until: System.system_time(:millisecond) + ms}
  end

  defp cancel(%{timer: nil}), do: :ok
  defp cancel(%{timer: t}), do: Process.cancel_timer(t)

  defp foe(%{a: a, b: b}, uid), do: if(uid == a, do: b, else: a)

  defp fight(s, uid), do: s.fights[s.by_uid[uid]]

  defp put(s, f), do: %{s | fights: Map.put(s.fights, f.id, f)}

  defp drop(s, id) do
    case s.fights[id] do
      nil ->
        s

      f ->
        cancel(f)
        %{s | fights: Map.delete(s.fights, id), by_uid: Map.drop(s.by_uid, [f.a, f.b])}
    end
  end

  defp notice(uid, text),
    do: Phoenix.PubSub.broadcast(HacLong.PubSub, Session.topic(uid), {:notice, text})
end
