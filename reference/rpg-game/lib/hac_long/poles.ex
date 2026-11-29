defmodule HacLong.Poles do
  @moduledoc """
  Tứ Cực (DECISIONS "Tứ Cực: canh cực"): bốn cực Đông / Nam / Tây / Bắc, mỗi cực một ghế chủ cực giữ bằng hình nhân
  (phân thân, bản nhân vật lúc đặt). Số luật ở `RULES.poles`, thông tin cực ở `POLES` (`poles.json`).

  - Ghế trống: thần thú Hộ Cực giữ (hình nhân Võ Đường lớp `beast.cls`, mức `beast_mode`, ở CS người khiêu chiến); thắng
    một trận là lên ghế.
  - Có chủ: thắng hình nhân chủ cực `win_streak` trận liên tiếp (thua là chuỗi về 0; cực bị Tiên nhân chiếm đóng chỉ cần
    `occupied_streak`). Máu hình nhân đầy mỗi trận. Mỗi người `tries_per_day` lượt mỗi cực mỗi ngày (giờ VN), lượt tính
    lúc vào trận. Người vừa lên được miễn khiêu chiến `shield_min` phút. Chủ cực đổi thì chuỗi của mọi người xóa.
  - Mỗi tài khoản giữ tối đa một cực; đang giữ cực thì không khiêu chiến cực khác.
  - Chuỗi của ai đạt `alert_streak` thì thư báo chủ cực (người thật). Chủ cực ở cực mình gia cố được `reinforce_per_day`
    lần mỗi ngày: xóa chuỗi mọi người, cập nhật hình nhân.
  - Thưởng ngày (`payout_hour` giờ VN) gửi thư cho chủ cực người thật; bot giữ cực không nhận gì. Cực Ấn hình nhân thủ
    thắng dồn vào thưởng ngày. Mất cực: thư lộc truyền thừa theo số ngày đã giữ.
  - Chiếm đóng / Linh Khí / phó tướng (Tiên nhân xâm chiếm) và Tranh Bá dùng chung trạng thái này.

  Trạng thái trong bộ nhớ (một tiến trình), ghi xuống `pole_seats` mỗi lần đổi; `pole_history` là bia ghi danh. Tra cứu
  nhanh ai đang giữ cực (`held_by/1`, `buff/1`) qua `:persistent_term`.
  """
  use GenServer
  require Logger
  import Ecto.Query

  alias HacLong.Repo
  alias HacLong.Game.Data

  @dirs ~w(dong nam tay bac)
  @utc_offset 7 * 3600
  @held_key {__MODULE__, :held}

  def dirs, do: @dirs
  def rules, do: Data.rules().poles
  def info(dir), do: Data.pole(dir)

  # ---------- giờ ----------
  def now_s, do: System.os_time(:second)

  @doc "Ngày (giờ Việt Nam) của mốc `now` (giây unix), dạng \"YYYY-MM-DD\"."
  def day(now \\ now_s()),
    do: (now + @utc_offset) |> DateTime.from_unix!() |> DateTime.to_date() |> Date.to_iso8601()

  def hour(now \\ now_s()), do: (now + @utc_offset) |> DateTime.from_unix!() |> Map.get(:hour)

  # ---------- tra nhanh ----------
  @doc "Cực mà nhân vật `uid` đang giữ (\"dong\"…), nil nếu không."
  def held_by(uid), do: Map.get(:persistent_term.get(@held_key, %{}), uid)

  @doc "Buff hệ của chủ cực `uid` (`%{element, dmg, res}`), nil nếu không giữ cực."
  def buff(uid) do
    case held_by(uid) do
      nil ->
        nil

      dir ->
        b = rules().buff
        %{element: info(dir).element, dmg: b.dmg, res: b.res}
    end
  end

  @doc "Danh hiệu chủ cực của `uid` (\"Đông Cực Chủ\"…), nil nếu không giữ."
  def title(uid), do: (dir = held_by(uid)) && info(dir).title

  @doc "Cực của bản đồ `map_id` (\"dong\"…), nil nếu không phải bản đồ cực."
  def dir_of_map(map_id), do: Enum.find(@dirs, &(info(&1).map == map_id))

  # ---------- API ----------
  def start_link(_), do: GenServer.start_link(__MODULE__, nil, name: __MODULE__)

  @doc "Bốn ghế (thông tin công khai) và tình trạng của `uid` (lượt còn, chuỗi) — cho giao diện."
  def view(uid), do: call({:view, uid})

  @doc """
  Bắt đầu khiêu chiến cực `dir`. `who`: `%{uid, account, bot, name, rebirths}`. Trả `{:ok, foe}` với
  `foe = %{kind: :beast, cls, name, sprite}` hoặc `%{kind: :holder, snapshot, name}`, kèm `ref` (mốc chủ cực hiện tại,
  để lúc xong biết ghế có đổi chủ trong lúc đánh) — hoặc `{:error, msg}`. Lượt tính ngay lúc này.
  """
  def start(who, dir), do: call({:start, who, dir})

  @doc """
  Xong trận khiêu chiến: `result` "win" / "lose" / khác (bỏ chạy = thua). `pre`: bản nhân vật trước trận (làm hình nhân
  nếu đoạt cực). Trả `%{msg, reward: %{gold, items}, seized: bool}`.
  """
  def finish(who, dir, ref, result, pre), do: call({:finish, who, dir, ref, result, pre})

  @doc "Chủ cực gia cố cực mình (ở cực): xóa chuỗi mọi người, cập nhật hình nhân."
  def reinforce(uid, p), do: call({:reinforce, uid, p})

  @doc "Chủ cực cập nhật hình nhân theo nhân vật hiện tại."
  def refresh(uid, p), do: call({:refresh, uid, p})

  @doc "Chủ cực đặt lời thách (hiện khi người khác bấm vào hình nhân)."
  def motto(uid, text), do: call({:motto, uid, text})

  @doc "Chủ cực rời ghế (thần thú về giữ)."
  def leave(uid), do: call({:leave, uid, "left"})

  @doc "Bia ghi danh cực `dir`: các đời chủ cực gần nhất (mới trước)."
  def history(dir, n \\ nil) do
    n = n || rules().history

    from(h in "pole_history",
      where: h.pole == ^dir,
      order_by: [desc: h.until],
      limit: ^n,
      select: %{
        name: h.name,
        bot: h.bot,
        since: h.since,
        until: h.until,
        defenses: h.defenses,
        reason: h.reason
      }
    )
    |> Repo.all()
  rescue
    _ -> []
  end

  @doc "Quản trị: đưa ghế `dir` về thần thú (ghi bia lý do \"admin\")."
  def admin_reset(dir), do: call({:admin_reset, dir})

  @doc "Trạng thái thô (test, quản trị)."
  def state, do: call(:state)

  @doc "Chạy phát thưởng ngày ngay (test; `now` giây unix)."
  def payout(now \\ now_s()), do: call({:payout, now})

  @doc "Test: đặt chủ cực trực tiếp."
  def put_holder(dir, who, p), do: call({:put_holder, dir, who, p})

  # Đợt 3/4 dùng chung: đặt trạng thái chiếm đóng, Linh Khí, phó tướng
  def update_seat(dir, fun), do: call({:update_seat, dir, fun})

  @doc "Ghế `dir` (map trong bộ nhớ, có `snapshot`)."
  def seat(dir), do: call({:seat, dir})

  defp call(msg) do
    GenServer.call(__MODULE__, msg, 15_000)
  catch
    :exit, _ -> {:error, "Tứ Cực đang bận, thử lại sau."}
  end

  # ---------- GenServer ----------
  @impl true
  def init(_) do
    s = %{seats: load()}
    cache(s)
    Process.send_after(self(), :tick, 30_000)
    {:ok, s}
  end

  @impl true
  def handle_call(:state, _from, s), do: {:reply, s, s}
  def handle_call({:seat, dir}, _from, s), do: {:reply, s.seats[dir], s}

  def handle_call({:view, uid}, _from, s), do: {:reply, view_of(s, uid), s}

  def handle_call({:start, who, dir}, _from, s) do
    {reply, s} = do_start(s, who, dir)
    {:reply, reply, s}
  end

  def handle_call({:finish, who, dir, ref, result, pre}, _from, s) do
    {reply, s} = do_finish(s, who, dir, ref, result, pre)
    {:reply, reply, s}
  end

  def handle_call({:reinforce, uid, p}, _from, s) do
    case mine(s, uid) do
      nil ->
        {:reply, {:error, "Bạn không giữ cực nào."}, s}

      {dir, seat} ->
        today = day()

        cond do
          (seat.holder.reinforced_on || "") == today and
              (seat.holder[:reinforced_n] || 0) >= rules().reinforce_per_day ->
            {:reply, {:error, "Hôm nay đã gia cố rồi, mai gia cố tiếp."}, s}

          true ->
            n =
              if seat.holder.reinforced_on == today,
                do: (seat.holder[:reinforced_n] || 0) + 1,
                else: 1

            holder =
              seat.holder
              |> Map.merge(%{reinforced_on: today, reinforced_n: n})
              |> Map.merge(holder_look(p))

            seat = %{seat | holder: holder, streaks: %{}, snapshot: snap(p)}
            s = save_seat(s, dir, seat)

            {:reply,
             {:ok,
              "✦ Gia cố #{info(dir).name}: chuỗi thắng của mọi người xóa sạch, hình nhân theo bạn hiện tại."},
             s}
        end
    end
  end

  def handle_call({:refresh, uid, p}, _from, s) do
    case mine(s, uid) do
      nil ->
        {:reply, {:error, "Bạn không giữ cực nào."}, s}

      {dir, seat} ->
        seat = %{seat | holder: Map.merge(seat.holder, holder_look(p)), snapshot: snap(p)}

        {:reply, {:ok, "✦ Hình nhân #{info(dir).name} đã theo bạn hiện tại."},
         save_seat(s, dir, seat)}
    end
  end

  def handle_call({:motto, uid, text}, _from, s) do
    case mine(s, uid) do
      nil ->
        {:reply, {:error, "Bạn không giữ cực nào."}, s}

      {dir, seat} ->
        t =
          (text || "")
          |> to_string()
          |> String.replace(~r/\s+/u, " ")
          |> String.trim()
          |> String.slice(0, rules().motto_max)

        t = if HacLong.Game.Names.banned?(t), do: nil, else: t

        if t == nil do
          {:reply, {:error, "Lời thách có từ không phù hợp."}, s}
        else
          seat = %{seat | holder: Map.put(seat.holder, :motto, t)}
          {:reply, {:ok, "✦ Đã đặt lời thách."}, save_seat(s, dir, seat)}
        end
    end
  end

  def handle_call({:leave, uid, reason}, _from, s) do
    case mine(s, uid) do
      nil ->
        {:reply, {:error, "Bạn không giữ cực nào."}, s}

      {dir, _} ->
        {:reply, {:ok, "✦ Đã rời #{info(dir).name}, thần thú trở về giữ cực."},
         vacate(s, dir, reason)}
    end
  end

  def handle_call({:admin_reset, dir}, _from, s) do
    if dir in @dirs,
      do: {:reply, :ok, vacate(s, dir, "admin")},
      else: {:reply, {:error, "Cực không có."}, s}
  end

  def handle_call({:payout, now}, _from, s), do: {:reply, :ok, do_payout(s, now, true)}

  def handle_call({:put_holder, dir, who, p}, _from, s) do
    {s, _} = seize(s, dir, who, p, false)
    {:reply, :ok, s}
  end

  def handle_call({:update_seat, dir, fun}, _from, s) do
    case s.seats[dir] do
      nil ->
        {:reply, {:error, :no_seat}, s}

      seat ->
        seat2 = fun.(seat)
        {:reply, {:ok, seat2}, save_seat(s, dir, seat2)}
    end
  end

  defp do_start(s, who, dir) do
    case check_start(s, who, dir) do
      {:error, _} = e ->
        {e, s}

      {:ok, seat} ->
        today = day()
        st = streak(seat, who.uid, today)
        seat = put_streak(seat, who.uid, %{st | tries: st.tries + 1})
        s = save_seat(s, dir, seat)

        foe =
          case seat.holder do
            nil ->
              b = info(dir).beast
              %{kind: :beast, cls: b.cls, name: b.name, sprite: b.sprite}

            h ->
              %{kind: :holder, snapshot: seat.snapshot, name: h.name}
          end

        {{:ok, Map.merge(foe, %{ref: ref(seat), streak: st.n})}, s}
    end
  end

  defp do_finish(s, who, dir, ref, result, pre) do
    seat = s.seats[dir]
    r = rules()

    cond do
      seat == nil ->
        {%{msg: "", reward: nil, seized: false}, s}

      ref(seat) != ref ->
        {%{
           msg: "✦ #{info(dir).name} đã đổi chủ trong lúc bạn đánh, trận này không tính.",
           reward: nil,
           seized: false
         }, s}

      result == "win" ->
        today = day()
        st = streak(seat, who.uid, today)
        n = st.n + 1
        need = if seat.holder == nil, do: 1, else: need(seat)

        if n >= need do
          {s, msg} = seize(s, dir, who, pre)
          reward = Map.merge(%{gold: 0, items: %{}}, chest(r.seize_chest))
          {%{msg: msg, reward: reward, seized: true}, s}
        else
          seat = put_streak(seat, who.uid, %{st | n: n})
          alert(seat, dir, who, n)
          s = save_seat(s, dir, seat)
          w = r.win_reward

          {%{
             msg:
               "✦ Thắng hình nhân #{seat.holder.name}: chuỗi #{n}/#{need}. Thắng thêm #{need - n} trận liên tiếp để đoạt #{info(dir).name}.",
             reward: %{gold: w[:gold] || 0, items: cuc(w[:cuc_an])},
             seized: false
           }, s}
        end

      true ->
        st = streak(seat, who.uid, day())
        seat = put_streak(seat, who.uid, %{st | n: 0})
        seat = defended(seat)
        s = save_seat(s, dir, seat)
        l = r.lose_reward

        who_name =
          if seat.holder, do: "hình nhân #{seat.holder.name}", else: info(dir).beast.name

        {%{
           msg: "✦ Thua #{who_name}. Chuỗi thắng về 0.",
           reward: %{gold: l[:gold] || 0, items: cuc(l[:cuc_an])},
           seized: false
         }, s}
    end
  end

  @impl true
  def handle_info(:tick, s) do
    Process.send_after(self(), :tick, 60_000)
    s = do_payout(s, now_s(), false)
    s = expire_occupation(s)
    s = maybe_bot(s)
    {:noreply, s}
  rescue
    e ->
      Logger.error("Tứ Cực: tick lỗi: " <> Exception.message(e))
      {:noreply, s}
  end

  def handle_info(_, s), do: {:noreply, s}

  # Bot khiêu chiến (DECISIONS "Tứ Cực: canh cực"): mỗi `bot_every_min` phút, với xác suất `bot_chance`, một bot đã chuyển
  # sinh khiêu chiến một cực ngẫu nhiên theo đúng luật (khiên, lượt, chuỗi); trận mô phỏng luật đồ sát thật
  # (`SlayDuel.fight/2`) với thần thú hoặc hình nhân chủ cực. Bot không cần bùa, không nhận thưởng khiêu chiến.
  defp maybe_bot(s) do
    r = rules()
    every = (r[:bot_every_min] || 0) * 60

    if every > 0 and now_s() - (s[:bot_at] || 0) >= every do
      s = Map.put(s, :bot_at, now_s())
      if :rand.uniform() < (r[:bot_chance] || 0), do: bot_try(s), else: s
    else
      s
    end
  end

  defp bot_try(s) do
    with true <- HacLong.Bots.on?(),
         [_ | _] = ids <- HacLong.Bots.user_ids(),
         uid = Enum.random(ids),
         %{} = p <- HacLong.Game.Characters.load(uid),
         true <- (Map.get(p, :rebirths) || 0) >= rules().min_rebirths do
      dir = Enum.random(@dirs)
      who = %{uid: uid, account: uid, bot: true, name: p.name, rebirths: p.rebirths}

      case do_start(s, who, dir) do
        {{:ok, foe}, s} ->
          enemy =
            case foe.kind do
              :beast ->
                k = min(who.rebirths, HacLong.Game.Training.max_k_limit())

                HacLong.Game.Training.dummy(foe.cls, k, rules().beast_mode)
                |> Map.put(:name, foe.name)

              :holder ->
                %{foe.snapshot | name: "Hình nhân " <> foe.name}
            end

          res =
            if HacLong.Game.SlayDuel.fight(%{p | battle: nil}, enemy) == 1,
              do: "win",
              else: "lose"

          {_, s} = do_finish(s, who, dir, foe.ref, res, p)
          s

        {_, s} ->
          s
      end
    else
      _ -> s
    end
  rescue
    e ->
      Logger.error("Tứ Cực: bot khiêu chiến lỗi: " <> Exception.message(e))
      s
  end

  # ---------- luật ----------
  defp ref(%{holder: nil}), do: "beast"
  defp ref(%{holder: h}), do: "#{h.uid}:#{h.since}"

  @doc false
  def need(seat) do
    r = rules()
    if occupied?(seat), do: r.occupied_streak, else: r.win_streak
  end

  def occupied?(seat), do: is_integer(seat[:occupied_until]) and seat.occupied_until > now_s()

  defp streak(seat, uid, today) do
    case Map.get(seat.streaks, uid) do
      %{day: ^today} = st -> st
      %{} = st -> %{st | day: today, tries: 0}
      nil -> %{n: 0, day: today, tries: 0}
    end
  end

  defp put_streak(seat, uid, st), do: %{seat | streaks: Map.put(seat.streaks, uid, st)}

  defp check_start(s, who, dir) do
    r = rules()
    seat = s.seats[dir]

    cond do
      seat == nil ->
        {:error, "Cực không có."}

      (who[:rebirths] || 0) < r.min_rebirths ->
        {:error, "Cần chuyển sinh từ #{r.min_rebirths} lần trở lên mới khiêu chiến cực."}

      mine_account(s, who) != nil ->
        {d, _} = mine_account(s, who)

        {:error,
         "Tài khoản bạn đang giữ #{info(d).name}, mỗi tài khoản chỉ giữ một cực. Rời cực đó trước nếu muốn khiêu chiến cực khác."}

      seat.holder != nil and is_integer(seat.holder[:shield_until]) and
          seat.holder.shield_until > now_s() ->
        m = div(seat.holder.shield_until - now_s() + 59, 60)
        {:error, "#{seat.holder.name} vừa lên giữ cực, còn #{m} phút miễn khiêu chiến."}

      streak(seat, who.uid, day()).tries >= r.tries_per_day ->
        {:error,
         "Hôm nay bạn đã khiêu chiến #{info(dir).name} đủ #{r.tries_per_day} lần, mai quay lại."}

      seat.holder != nil and seat.snapshot == nil ->
        {:error, "Hình nhân chủ cực đang dựng lại, thử lại sau."}

      true ->
        {:ok, seat}
    end
  end

  defp mine(s, uid),
    do: Enum.find(s.seats, fn {_d, seat} -> seat.holder && seat.holder.uid == uid end)

  defp mine_account(s, who) do
    Enum.find(s.seats, fn {_d, seat} ->
      h = seat.holder

      h &&
        (h.uid == who.uid or
           (is_integer(h[:account]) and is_integer(who[:account]) and h.account == who.account))
    end)
  end

  # người khiêu chiến thắng đủ: lên ghế (bản nhân vật trước trận làm hình nhân)
  defp seize(s, dir, who, pre, announce \\ true) do
    s = vacate(s, dir, "lost", false)
    seat = s.seats[dir]
    r = rules()

    holder =
      %{
        uid: who.uid,
        account: who[:account],
        bot: who[:bot] == true,
        name: pre.name,
        since: now_s(),
        shield_until: now_s() + r.shield_min * 60,
        motto: nil,
        deputy: nil,
        reinforced_on: nil,
        reinforced_n: 0,
        defenses: 0
      }
      |> Map.merge(holder_look(pre))

    seat = %{
      seat
      | holder: holder,
        snapshot: snap(pre),
        streaks: %{},
        bank: 0,
        bank_day: nil,
        bank_n: 0
    }

    s = save_seat(s, dir, seat)

    msg =
      "✦ #{pre.name} đoạt #{info(dir).name}! Hình nhân của #{pre.name} giờ canh giữ cực (#{r.shield_min} phút miễn khiêu chiến)."

    if announce, do: safe(fn -> HacLong.Chat.system(msg) end)
    {s, msg}
  end

  # chủ cực rời ghế (thua / tự rời / quản trị): ghi bia, lộc truyền thừa, thần thú về giữ
  defp vacate(s, dir, reason, announce \\ true) do
    seat = s.seats[dir]

    case seat && seat.holder do
      nil ->
        s

      h ->
        now = now_s()
        days = max(0, div(now - h.since, 86_400))

        safe(fn ->
          Repo.insert_all("pole_history", [
            %{
              pole: dir,
              user_id: h.uid,
              name: h.name,
              bot: h.bot,
              since: DateTime.from_unix!(h.since),
              until: DateTime.from_unix!(now),
              defenses: h.defenses || 0,
              reason: reason,
              inserted_at: DateTime.from_unix!(now)
            }
          ])
        end)

        unless h.bot, do: legacy(h, dir, days, reason)

        if announce and reason == "left",
          do:
            safe(fn ->
              HacLong.Chat.system(
                "✦ #{h.name} rời #{info(dir).name}, thần thú #{info(dir).beast.name} trở về giữ cực."
              )
            end)

        seat = %{seat | holder: nil, snapshot: nil, streaks: %{}, bank: 0, bank_n: 0}
        save_seat(s, dir, seat)
    end
  end

  defp legacy(h, dir, days, reason) do
    r = rules()
    d = min(days, r.legacy_cap_days)
    l = r.legacy_per_day
    gold = (l[:gold] || 0) * d
    cuc = (l[:cuc_an] || 0) * d
    why = if reason == "lost", do: "bị đoạt", else: "rời"

    if d > 0 do
      safe(fn ->
        HacLong.Mailbox.send(h.uid, %{
          subject: "✦ Lộc truyền thừa #{info(dir).name}",
          body:
            "#{info(dir).name} đã #{why} sau #{days} ngày bạn giữ. Lộc truyền thừa theo số ngày đã giữ (tối đa #{r.legacy_cap_days} ngày).",
          gold: gold,
          items: if(cuc > 0, do: %{"cuc_an" => cuc}, else: %{})
        })
      end)
    end
  end

  # hình nhân thủ thắng: chủ cực +1 lần thủ, dồn Cực Ấn (tối đa mỗi ngày) vào thưởng ngày
  defp defended(%{holder: nil} = seat), do: seat

  defp defended(seat) do
    r = rules()
    today = day()
    n = if seat[:bank_day] == today, do: seat[:bank_n] || 0, else: 0
    add = if n < r.defense_cap_day, do: r.defense_cuc_an, else: 0

    %{
      seat
      | holder: Map.update(seat.holder, :defenses, 1, &(&1 + 1)),
        bank: (seat[:bank] || 0) + add,
        bank_day: today,
        bank_n: n + 1
    }
  end

  defp alert(%{holder: %{bot: false} = h}, dir, who, n) do
    if n == rules().alert_streak do
      safe(fn ->
        HacLong.Mailbox.send(h.uid, %{
          subject: "⚠ #{info(dir).name} đang bị công",
          body:
            "#{who.name} đã thắng hình nhân của bạn #{n} trận liên tiếp (cần #{need(%{occupied_until: nil}) - n} trận nữa để đoạt cực). Tới #{info(dir).name} gia cố để xóa chuỗi thắng của mọi người."
        })
      end)
    end
  end

  defp alert(_, _, _, _), do: :ok

  defp chest(c) do
    items = Map.new(c[:items] || %{}, fn {k, v} -> {to_string(k), v} end)
    items = if (c[:cuc_an] || 0) > 0, do: Map.put(items, "cuc_an", c.cuc_an), else: items
    %{gold: c[:gold] || 0, items: items}
  end

  defp cuc(n) when is_integer(n) and n > 0, do: %{"cuc_an" => n}
  defp cuc(_), do: %{}

  # thưởng ngày: tới giờ `payout_hour` mỗi ngày, mỗi ghế có chủ người thật (không bị chiếm đóng) một thư
  defp do_payout(s, now, force) do
    r = rules()
    today = day(now)

    if force or hour(now) >= r.payout_hour do
      Enum.reduce(@dirs, s, fn dir, s ->
        seat = s.seats[dir]

        cond do
          seat == nil or seat.holder == nil or seat[:paid_on] == today ->
            s

          seat.holder.bot ->
            save_seat(s, dir, %{seat | paid_on: today, bank: 0})

          occupied?(seat) ->
            save_seat(s, dir, %{seat | paid_on: today, bank: 0})

          true ->
            pay(seat, dir)
            save_seat(s, dir, %{seat | paid_on: today, bank: 0})
        end
      end)
    else
      s
    end
  end

  defp pay(seat, dir) do
    r = rules()
    lk = min(seat[:linh_khi] || 0, r.linh_khi_max)
    f = 1 + r.linh_khi_step * lk
    d = r.daily
    gold = round((d[:gold] || 0) * f)
    cuc = round((d[:cuc_an] || 0) * f) + (seat[:bank] || 0)
    items = Map.new(d[:items] || %{}, fn {k, v} -> {to_string(k), v} end)

    items =
      if lk >= 3,
        do:
          Map.merge(
            items,
            Map.new(d[:items_lk3] || %{}, fn {k, v} -> {to_string(k), v} end),
            fn _, a, b -> a + b end
          ),
        else: items

    items = if cuc > 0, do: Map.put(items, "cuc_an", cuc), else: items

    safe(fn ->
      HacLong.Mailbox.send(seat.holder.uid, %{
        subject: "✦ Lộc #{info(dir).name}",
        body:
          "Lộc giữ #{info(dir).name} hôm nay (Linh Khí bậc #{lk}, ×#{f}). Hình nhân đã thủ thắng #{seat.holder.defenses || 0} trận kể từ khi bạn lên.",
        gold: gold,
        items: items
      })
    end)
  end

  defp expire_occupation(s) do
    Enum.reduce(@dirs, s, fn dir, s ->
      seat = s.seats[dir]

      if seat && is_integer(seat[:occupied_until]) and seat.occupied_until <= now_s(),
        do: save_seat(s, dir, %{seat | occupied_until: nil}),
        else: s
    end)
  end

  # ---------- giao diện ----------
  defp view_of(s, uid) do
    today = day()
    r = rules()

    seats =
      Enum.map(@dirs, fn dir ->
        seat = s.seats[dir]
        i = info(dir)
        h = seat.holder
        st = streak(seat, uid, today)

        %{
          dir: dir,
          name: i.name,
          map: i.map,
          element: i.element,
          color: i.color,
          title: i.title,
          beast: %{name: i.beast.name, sprite: i.beast.sprite},
          holder:
            h &&
              %{
                name: h.name,
                cls: h.cls,
                level: h.level,
                rebirths: h.rebirths,
                bot: h.bot,
                mine: h.uid == uid,
                days: div(now_s() - h.since, 86_400),
                since: h.since,
                motto: h[:motto],
                defenses: h[:defenses] || 0,
                look: h[:look],
                shield_s: max(0, (h[:shield_until] || 0) - now_s()),
                deputy: h[:deputy] && h.deputy[:name],
                reinforced_today: h[:reinforced_on] == today
              },
          need: if(h, do: need(seat), else: 1),
          linh_khi: seat[:linh_khi] || 0,
          occupied_s: if(occupied?(seat), do: seat.occupied_until - now_s(), else: 0),
          me: %{streak: st.n, tries_left: max(0, r.tries_per_day - st.tries)}
        }
      end)

    %{
      seats: seats,
      held:
        Enum.find_value(s.seats, fn {d, seat} -> seat.holder && seat.holder.uid == uid && d end),
      rules: %{
        min_rebirths: r.min_rebirths,
        win_streak: r.win_streak,
        occupied_streak: r.occupied_streak,
        tries_per_day: r.tries_per_day,
        shield_min: r.shield_min,
        charm_price: r.charm_price,
        payout_hour: r.payout_hour,
        motto_max: r.motto_max,
        buff: r.buff,
        daily: chest(r.daily),
        seize: chest(r.seize_chest),
        win: chest(r.win_reward),
        shop: Enum.map(r.shop, &%{id: &1.id, cost: &1.cost, needs: &1[:needs] || []})
      }
    }
  end

  # ---------- lưu ----------
  defp holder_look(p) do
    %{
      cls: p.cls,
      level: p.level,
      rebirths: Map.get(p, :rebirths) || 0,
      look: safe(fn -> HacLong.Game.Engine.look(p) end)
    }
  end

  defp snap(p), do: %{p | battle: nil} |> Map.drop([:mail_out])

  defp blank,
    do: %{
      holder: nil,
      snapshot: nil,
      streaks: %{},
      linh_khi: 0,
      occupied_until: nil,
      paid_on: nil,
      bank: 0,
      bank_day: nil,
      bank_n: 0
    }

  defp load do
    rows =
      try do
        from(r in "pole_seats", select: %{pole: r.pole, data: r.data, snapshot: r.snapshot})
        |> Repo.all()
      rescue
        _ -> []
      end

    by = Map.new(rows, &{&1.pole, &1})

    Map.new(@dirs, fn dir ->
      case by[dir] do
        nil -> {dir, blank()}
        row -> {dir, decode(row)}
      end
    end)
  end

  defp decode(%{data: d, snapshot: bin}) do
    seat = Map.merge(blank(), atomize(d))

    seat = %{
      seat
      | streaks: Map.new(seat.streaks || %{}, fn {k, v} -> {to_int(k), atomize(v)} end)
    }

    snapshot =
      if is_binary(bin),
        do: safe(fn -> :erlang.binary_to_term(bin) end),
        else: nil

    holder = seat.holder && atomize(seat.holder)
    %{seat | holder: holder, snapshot: snapshot}
  end

  @keys ~w(holder snapshot streaks linh_khi occupied_until paid_on bank bank_day bank_n uid account bot name cls level rebirths since shield_until motto deputy reinforced_on reinforced_n defenses look n day tries)

  defp atomize(m) when is_map(m) do
    Map.new(m, fn
      {k, v} when is_binary(k) ->
        if k in @keys,
          do: {String.to_atom(k), if(k == "look", do: v, else: atomize(v))},
          else: {k, v}

      {k, v} ->
        {k, v}
    end)
  end

  defp atomize(v), do: v

  defp to_int(k) when is_integer(k), do: k
  defp to_int(k) when is_binary(k), do: String.to_integer(k)

  defp save_seat(s, dir, seat) do
    s = %{s | seats: Map.put(s.seats, dir, seat)}
    cache(s)

    data =
      seat
      |> Map.drop([:snapshot])
      |> Map.update(:streaks, %{}, fn m -> Map.new(m, fn {k, v} -> {to_string(k), v} end) end)

    bin = seat.snapshot && :erlang.term_to_binary(seat.snapshot)
    now = DateTime.truncate(DateTime.utc_now(), :second)

    safe(fn ->
      Repo.insert_all(
        "pole_seats",
        [%{pole: dir, data: data, snapshot: bin, inserted_at: now, updated_at: now}],
        on_conflict: {:replace, [:data, :snapshot, :updated_at]},
        conflict_target: :pole
      )
    end)

    s
  end

  defp cache(s) do
    held = for {d, seat} <- s.seats, seat.holder, into: %{}, do: {seat.holder.uid, d}
    if :persistent_term.get(@held_key, nil) != held, do: :persistent_term.put(@held_key, held)
  end

  defp safe(f) do
    f.()
  rescue
    e ->
      Logger.error("Tứ Cực: " <> Exception.message(e))
      nil
  catch
    :exit, _ -> nil
  end
end
