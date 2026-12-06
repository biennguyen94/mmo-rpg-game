defmodule HacLong.Battlefield do
  @moduledoc """
  Chiến trường bang (DECISIONS "Chiến trường bang"; số ở `RULES.battlefield`). Thay chiến bang cũ.

  - **Tuyên chiến** (`declare/3`, bang chủ / phó bang): `"at"` hẹn giờ (trước `lead_min_s` … `lead_max_s`), bang kia
    nhận / từ chối (`answer/3`) trong `answer_s` giây (chậm nhất `answer_before_s` trước giờ đánh); `"now"` đánh ngay
    (mỗi bang ≥ `now.min_online` thành viên online, nhận trong `now.answer_s` giây, vào trận sau `now.prep_s` giây).
    Quy mô `size` (5 / 10): số người mỗi bang trên bản đồ cùng lúc. Lưu ở bảng `battlefields` (qua khởi động lại).
  - **Phòng:** `rooms` bản đồ giống nhau (`map_id/1`); tới giờ trận lấy phòng trống. Bang tuyên chiến là bên **a**
    (trại trái), bang kia bên **b** (trại phải).
  - **Trong trận** (`tick/1` mỗi giây, đọc vị trí người trên bản đồ): trụ (`pillars`) đổi chủ khi một bang đứng
    trong vòng mà không có người bang kia; trụ đang giữ cho điểm đều; hạ người bang địch (`kill/4`, Slay gọi) và
    hạ Linh Thạch trong trại địch (`stone_defeated/3`) cho điểm. Đạt `target` điểm hoặc hết `minutes` phút là xong.
  - **Trại:** người trong trại của bang mình không bị đồ sát (`slay_check/2`); gục thì về trại (`camp_pos/2`), chờ
    `respawn_s` giây không đánh, không chiếm trụ, rồi bảo vệ thêm `protect_s` giây.
  - **Thưởng** (`finish`): quỹ bang, vàng theo CS, đồ cho bang thắng, MVP; người đứng trại quá `idle_camp_s` giây
    liền không nhận. Đánh ngay × `now.reward_mult`.

  Phần tính toán thuần (`capture/4`, `kill_points/4`, `rewards/3`, `validate_at/2`) có test riêng; tiến trình giữ trận
  đang đánh trong bộ nhớ, trạng thái công khai ở ETS (`live_for/1`) để Session / Engine đọc không cần gọi tiến trình.
  """
  use GenServer
  require Logger

  import Ecto.Query

  alias HacLong.{Chat, Guilds, Mailbox, Repo}
  alias HacLong.Game.{Data, EventRooms, Session}
  alias HacLong.World.{MapServer, Maps}

  @r Data.rules().battlefield
  @table :battlefield

  def rules, do: @r

  # ---------- Phòng / bản đồ ----------

  @doc "Bản đồ của phòng `i` (0…rooms−1)."
  def map_id(0), do: "chien_truong"
  def map_id(i), do: "chien_truong_#{i}"
  def map_ids, do: for(i <- 0..(@r.rooms - 1), do: map_id(i))
  def map?(id), do: id in map_ids()
  defp room_of(map), do: Enum.find_index(map_ids(), &(&1 == map))

  @doc "Chỉ số Linh Thạch (quái bản đồ sự kiện)."
  def stone_spec do
    c = @r.stone
    %{id: c.kind, name: c.name, level: c.level, mult: c.mult}
  end

  # ---------- Hàm thuần ----------

  @doc """
  Kiểm giờ hẹn `at` (unix) lúc `now`: `:ok` hoặc `{:error, lý_do}`.
  """
  def validate_at(at, now) when is_integer(at) do
    cond do
      at < now + @r.lead_min_s ->
        {:error, "Hẹn trước ít nhất #{div(@r.lead_min_s, 60)} phút."}

      at > now + @r.lead_max_s ->
        {:error, "Chỉ hẹn trong vòng #{div(@r.lead_max_s, 3600)} giờ tới."}

      true ->
        :ok
    end
  end

  def validate_at(_, _), do: {:error, "Giờ hẹn không hợp lệ."}

  @doc """
  Một bước chiếm trụ (`dt` giây). `pillar`: `%{owner, cap, prog}` (`cap`: bang đang chiếm, `prog`: giây đã chiếm);
  `present`: tập bên ("a" / "b") có người đứng trong vòng. Trả `{trụ_mới, bên_vừa_chiếm | nil}`.

  Một bên có mặt, không phải chủ: tiến độ tăng `dt` (× `enemy_home_mult` nếu trụ gần trại bên kia); đủ `capture_s` thì
  đổi chủ. Chủ có mặt một mình: tiến độ của bên kia mất dần. Hai bên cùng có mặt: đứng yên. Không ai: giữ nguyên.
  """
  def capture(pillar, home, present, dt) do
    case MapSet.to_list(present) do
      [side] when side != pillar.owner ->
        speed = if home != nil and home != side, do: @r.enemy_home_mult, else: 1.0
        prog = if pillar.cap == side, do: pillar.prog + dt * speed, else: dt * speed

        if prog >= @r.capture_s,
          do: {%{pillar | owner: side, cap: nil, prog: 0.0}, side},
          else: {%{pillar | cap: side, prog: prog}, nil}

      [side] when side == pillar.owner ->
        prog = max(0.0, pillar.prog - dt)
        {%{pillar | prog: prog, cap: if(prog > 0, do: pillar.cap)}, nil}

      _ ->
        {pillar, nil}
    end
  end

  @doc """
  Điểm khi người CS `k_cs` hạ người CS `v_cs`, đã hạ người này `n` lần trước đó trong trận.
  """
  def kill_points(k_cs, v_cs, n, _opts \\ []) do
    gap = max(0, EventRooms.band(v_cs) - EventRooms.band(k_cs))
    base = min(@r.kill_points + @r.band_bonus * gap, @r.kill_points * @r.max_mult)
    max(0, round(base * :math.pow(@r.repeat_decay, n)))
  end

  @doc """
  Thưởng của một người: `%{gold, items}`. `outcome`: :win | :draw | :lose; `now?`: trận đánh ngay; `mvp?`.
  """
  def rewards(cs, outcome, opts \\ []) do
    rw = @r.reward
    mult = %{win: 1.0, draw: rw.draw_mult, lose: rw.lose_mult}[outcome]
    k = if opts[:now], do: @r.now.reward_mult, else: 1.0
    gold = round((rw.gold_base + rw.gold_per_rebirth * min(cs || 0, rw.cap_rebirths)) * mult * k)

    items =
      (if(outcome == :win, do: Map.to_list(rw.win_items), else: []) ++
         if(opts[:mvp], do: Map.to_list(rw.mvp_items), else: []))
      |> Enum.reduce(%{}, fn {item, n}, acc ->
        n = if opts[:now], do: floor(n * k), else: n
        if n > 0, do: Map.update(acc, to_string(item), n, &(&1 + n)), else: acc
      end)

    %{gold: gold, items: items}
  end

  @doc "Quỹ bang theo kết quả (:win | :draw | :lose), trận đánh ngay × `now.reward_mult`."
  def fund(outcome, now?) do
    rw = @r.reward
    f = %{win: rw.win_fund, draw: rw.draw_fund, lose: rw.lose_fund}[outcome]
    if now?, do: round(f * @r.now.reward_mult), else: f
  end

  @doc "Ô (x, y) trong trại bên `side`."
  def in_camp?(side, x, y) do
    [x0, y0, x1, y1] = @r.camps[String.to_existing_atom(side)].rect
    x >= x0 and x <= x1 and y >= y0 and y <= y1
  end

  defp in_ring?({px, py}, x, y), do: max(abs(px - x), abs(py - y)) <= @r.radius

  # ---------- Đọc trạng thái (không gọi tiến trình) ----------

  @doc """
  Trận đang đánh của bang `gid` (nil nếu không có): `%{id, map, side, enemy, mine, theirs, ends_at, pillars, size,
  inside, my_inside}` để giao diện / Session đọc.
  """
  def live_for(nil), do: nil

  def live_for(gid) do
    with ref when ref != :undefined <- :ets.whereis(@table),
         [{{:guild, ^gid}, m}] <- :ets.lookup(@table, {:guild, gid}) do
      m
    else
      _ -> nil
    end
  end

  @doc "Trận đang đánh ở bản đồ `map` (nil nếu không có)."
  def live_at(map) do
    with ref when ref != :undefined <- :ets.whereis(@table),
         [{{:map, ^map}, m}] <- :ets.lookup(@table, {:map, map}) do
      m
    else
      _ -> nil
    end
  end

  @doc "Bang bên `side` còn chỗ trong bản đồ trận `m` không (đếm người đang đứng trong đó)."
  def room?(m, side), do: inside_count(m.map, m, side, nil) < m.size

  @doc "Mọi trận đang đánh (công khai, cho người xem trận), trận bắt đầu trước lên trước."
  def watch do
    if :ets.whereis(@table) == :undefined,
      do: [],
      else:
        :ets.match(@table, {{:map, :_}, :"$1"})
        |> Enum.map(&hd/1)
        |> Enum.sort_by(& &1.id)
  end

  @doc "Có trận nào đang đánh không (đọc nhanh, bot offline hỏi mỗi phút)."
  def any_live? do
    :ets.whereis(@table) != :undefined and
      :ets.match(@table, {{:map, :_}, :_}, 1) != :"$end_of_table"
  end

  @doc "Bên (\"a\" / \"b\") của bang `gid` trong trận `m`."
  def side_of(m, gid), do: if(m.a.id == gid, do: "a", else: if(m.b.id == gid, do: "b"))

  @doc "Số giây còn chờ hồi sinh của người `uid` (0 nếu không)."
  def respawn_left(uid) do
    with ref when ref != :undefined <- :ets.whereis(@table),
         [{{:dead, ^uid}, t}] <- :ets.lookup(@table, {:dead, uid}) do
      max(0, ceil((t - System.system_time(:millisecond)) / 1000))
    else
      _ -> 0
    end
  end

  @doc "Chỗ đứng trong trại của bang `gid` ở trận đang đánh tại `map` (nil nếu không phải)."
  def camp_pos(map, gid) do
    with %{} = m <- live_at(map), side when side != nil <- side_of(m, gid) do
      [x, y] = @r.camps[String.to_existing_atom(side)].spawn
      %{map: map, x: x, y: y}
    else
      _ -> nil
    end
  end

  @doc """
  Luật đồ sát ở chiến trường (Slay gọi khi `pa` đánh `pb` trên bản đồ chiến trường): nil nếu được, chuỗi lý do nếu không.
  """
  def slay_check(pa, pb) do
    m = live_at(pa.pos.map)
    ga = pa[:guild] && pa.guild.id
    gb = pb[:guild] && pb.guild.id

    cond do
      m == nil ->
        "Chiến trường chưa bắt đầu, chưa được đánh nhau."

      ga == nil or gb == nil or ga == gb ->
        "Ở chiến trường chỉ đánh người bang địch."

      side_of(m, ga) == nil or side_of(m, gb) == nil ->
        "Ở chiến trường chỉ đánh người bang địch."

      in_camp?(side_of(m, gb), pb.pos.x, pb.pos.y) ->
        "#{pb.name} đang ở trong trại của bang mình."

      true ->
        nil
    end
  end

  @doc "Lý do người `p` không đánh được Linh Thạch `mid` (của bang mình / trận chưa đánh), nil nếu được."
  def stone_blocked(p, mid) do
    m = live_at(p.pos.map)
    g = p[:guild] && p.guild.id

    cond do
      m == nil -> "Chiến trường chưa bắt đầu."
      g == nil or side_of(m, g) == nil -> "Bạn không thuộc bang trong trận này."
      m.stones[side_of(m, g)] == mid -> "Đây là Linh Thạch của bang bạn, hãy bảo vệ nó!"
      true -> nil
    end
  end

  # ---------- API (Session / kênh) ----------

  @doc """
  Bảng chiến trường cho bang của người `uid` (trang Bang hội): lời mời đến / đi, trận đã hẹn, trận đang đánh, lịch sử.
  """
  def view(nil, _uid), do: nil

  def view(g, uid) do
    gid = g.id
    now = System.os_time(:second)

    rows =
      Repo.all(
        from b in "battlefields",
          where:
            (b.a_id == ^gid or b.b_id == ^gid) and b.status in ["pending", "scheduled", "live"],
          order_by: [asc: b.start_at],
          select: map(b, [:id, :a_id, :b_id, :mode, :size, :start_at, :answer_by, :status])
      )

    list =
      for r <- rows do
        enemy = Guilds.info_brief(if r.a_id == gid, do: r.b_id, else: r.a_id)

        %{
          id: r.id,
          mine: r.a_id == gid,
          enemy: enemy,
          mode: r.mode,
          size: r.size,
          at: unix(r.start_at),
          answer_by: unix(r.answer_by),
          status: r.status
        }
      end

    %{
      now: now,
      staff: g.role in ~w(leader officer),
      list: list,
      live: live_for(gid),
      respawn: respawn_left(uid),
      history: history(gid, 10),
      season: season_board(10),
      rules: %{
        sizes: @r.sizes,
        minutes: @r.minutes,
        target: @r.target,
        lead_min_s: @r.lead_min_s,
        lead_max_s: @r.lead_max_s,
        now_min_online: @r.now.min_online
      }
    }
  end

  @doc "Các trận đã xong của bang `gid` (mới nhất trước), kèm trận chiến bang cũ (`guild_wars`) để xem lại."
  def history(gid, n \\ 10) do
    new =
      Repo.all(
        from b in "battlefields",
          where: (b.a_id == ^gid or b.b_id == ^gid) and b.status == "done",
          order_by: [desc: b.ended_at],
          limit: ^n,
          select: map(b, [:id, :a_id, :b_id, :a_points, :b_points, :result, :mode, :ended_at])
      )
      |> Enum.map(fn r ->
        mine_a = r.a_id == gid
        enemy = Guilds.info_brief(if mine_a, do: r.b_id, else: r.a_id)

        %{
          id: r.id,
          kind: "bf",
          enemy: enemy,
          mine: if(mine_a, do: r.a_points, else: r.b_points),
          theirs: if(mine_a, do: r.b_points, else: r.a_points),
          result: outcome_for(r.result, mine_a),
          mode: r.mode,
          at: r.ended_at && unix(r.ended_at)
        }
      end)

    old =
      Repo.all(
        from w in "guild_wars",
          where: (w.a_id == ^gid or w.b_id == ^gid) and not is_nil(w.result),
          order_by: [desc: w.ends_at],
          limit: ^n,
          select: map(w, [:id, :a_id, :b_id, :a_points, :b_points, :result, :ends_at])
      )
      |> Enum.map(fn r ->
        mine_a = r.a_id == gid

        %{
          id: r.id,
          kind: "old",
          enemy: Guilds.info_brief(if mine_a, do: r.b_id, else: r.a_id),
          mine: if(mine_a, do: r.a_points, else: r.b_points),
          theirs: if(mine_a, do: r.b_points, else: r.a_points),
          result: outcome_for(r.result, mine_a),
          at: unix(r.ends_at)
        }
      end)

    (new ++ old) |> Enum.sort_by(&(&1.at || 0), :desc) |> Enum.take(n)
  rescue
    _ -> []
  end

  @doc """
  Xếp hạng Chiến Trường mùa này (lịch `HacLong.Season`): thắng 3, hòa 1, thua 0; bằng
  nhau thì tổng điểm trận. `%{n, ends_at, rows: [%{rank, guild, wins, draws, losses, score, pts}]}` (tối đa `limit`).
  """
  def season_board(limit \\ 10) do
    n = HacLong.Season.current()
    ends = HacLong.Season.ends(n)
    starts = DateTime.from_unix!(ends - HacLong.Season.days() * 86_400)

    rows =
      Repo.all(
        from b in "battlefields",
          where: b.status == "done" and b.ended_at >= ^starts,
          select: map(b, [:a_id, :b_id, :a_points, :b_points, :result])
      )

    table =
      Enum.reduce(rows, %{}, fn r, acc ->
        acc
        |> tally(r.a_id, outcome_for(r.result, true), r.a_points)
        |> tally(r.b_id, outcome_for(r.result, false), r.b_points)
      end)

    list =
      table
      |> Enum.map(fn {gid, t} -> Map.put(t, :guild, Guilds.info_brief(gid)) end)
      |> Enum.filter(& &1.guild)
      |> Enum.sort_by(&{-&1.score, -&1.pts})
      |> Enum.take(limit)
      |> Enum.with_index(1)
      |> Enum.map(fn {t, i} -> Map.put(t, :rank, i) end)

    %{n: n + 1, ends_at: ends, rows: list}
  rescue
    _ -> %{n: 0, ends_at: 0, rows: []}
  end

  defp tally(acc, gid, res, pts) do
    t = Map.get(acc, gid, %{wins: 0, draws: 0, losses: 0, score: 0, pts: 0})

    t =
      case res do
        "win" -> %{t | wins: t.wins + 1, score: t.score + 3}
        "draw" -> %{t | draws: t.draws + 1, score: t.score + 1}
        _ -> %{t | losses: t.losses + 1}
      end

    Map.put(acc, gid, %{t | pts: t.pts + (pts || 0)})
  end

  defp outcome_for("draw", _), do: "draw"
  defp outcome_for("a", true), do: "win"
  defp outcome_for("b", false), do: "win"
  defp outcome_for(nil, _), do: "draw"
  defp outcome_for(_, _), do: "lose"

  @doc """
  Bang chủ / phó bang `actor` tuyên chiến bang `target_gid`. `opts`: `%{"mode" => "at" | "now", "at" => unix,
  "size" => 5 | 10}`. Trả `{:ok, msg}` / `{:error, msg}`.
  """
  def declare(actor, target_gid, opts),
    do: GenServer.call(__MODULE__, {:declare, actor, target_gid, opts})

  @doc "Bang chủ / phó bang bang bị tuyên chiến nhận (`true`) hoặc từ chối trận `id`."
  def answer(actor, id, accept?), do: GenServer.call(__MODULE__, {:answer, actor, id, accept?})

  @doc "Bang tuyên chiến rút lời mời `id` (chưa nhận)."
  def withdraw(actor, id), do: GenServer.call(__MODULE__, {:withdraw, actor, id})

  @doc "Vào chiến trường (Session gọi). Trả `{kết_quả, nhân_vật}`."
  def enter(p, uid) do
    g = p[:guild]
    m = g && live_for(g.id)

    cond do
      p.battle -> {%{ok: false, msg: "Đang trong trận đấu."}, p}
      g == nil -> {%{ok: false, msg: "Cần ở trong một bang."}, p}
      m == nil -> {%{ok: false, msg: "Bang bạn không có trận chiến trường đang đánh."}, p}
      p.level < @r.min_level -> {%{ok: false, msg: "Cần cấp #{@r.min_level}."}, p}
      p.hp <= 0 -> {%{ok: false, msg: "Bạn cần hồi máu trước."}, p}
      p.pos.map == m.map -> {%{ok: false, msg: "Bạn đang ở chiến trường."}, p}
      true -> do_enter(p, uid, g, m)
    end
  end

  defp do_enter(p, uid, g, m) do
    case GenServer.call(__MODULE__, {:enter, m.map, uid, g.id}) do
      {:ok, pos} ->
        {%{
           ok: true,
           msg: "⚔ Vào Chiến Trường! Chiếm trụ, hạ người bang địch và Linh Thạch để ghi điểm."
         }, HacLong.World.warp(p, uid, pos)}

      {:error, msg} ->
        {%{ok: false, msg: msg}, p}
    end
  end

  @doc "Rời chiến trường về Làng (Session gọi)."
  def leave(p, uid) do
    cond do
      p.battle ->
        {%{ok: false, msg: "Đang trong trận đấu."}, p}

      not map?(p.pos.map) ->
        {%{ok: false, msg: "Bạn không ở chiến trường."}, p}

      true ->
        {%{ok: true, msg: "Đã rời chiến trường."},
         HacLong.World.warp(p, uid, HacLong.World.village_spawn())}
    end
  end

  @doc """
  Người `winner` hạ `loser` bằng đồ sát ở chiến trường `map` (Slay gọi sau khi chốt trận). Cộng điểm, đặt chờ hồi sinh.
  Trả số điểm bang người thắng nhận.
  """
  def kill(map, winner, loser, info) do
    if Process.whereis(__MODULE__),
      do: GenServer.call(__MODULE__, {:kill, map, winner, loser, info}),
      else: 0
  catch
    :exit, _ -> 0
  end

  @doc "Người `uid` (bang `guild`) vừa hạ quái `mid` ở bản đồ `map` (Linh Thạch thì cộng điểm)."
  def stone_defeated(map, uid, mid, guild),
    do:
      if(Process.whereis(__MODULE__),
        do: GenServer.cast(__MODULE__, {:stone, map, uid, mid, guild})
      )

  @doc "Người `uid` gục vì quái (Linh Thạch) ở chiến trường: đặt chờ hồi sinh."
  def died(uid), do: mark_dead(uid)

  @doc false
  def reset, do: GenServer.call(__MODULE__, :reset)

  @doc "Bắt đầu ngay trận đã hẹn `id` (test / quản trị)."
  def start_now(id), do: GenServer.call(__MODULE__, {:start_now, id})

  @doc "Kết thúc ngay trận ở bản đồ `map` (test / quản trị)."
  def finish_now(map), do: GenServer.call(__MODULE__, {:finish_now, map})

  @doc """
  Cho Menu → Sự kiện: `%{live: số trận đang đánh, ends_at: trận đang đánh xong sớm nhất (unix giây) | nil,
  next_at: trận hẹn sắp tới gần nhất (unix giây) | nil}`.
  """
  def menu do
    live = watch()
    now = DateTime.utc_now()

    next =
      Repo.one(
        from x in "battlefields",
          where: x.status == "scheduled" and x.start_at > ^now,
          select: min(x.start_at)
      )

    %{
      live: length(live),
      ends_at:
        live |> Enum.map(& &1[:ends_at]) |> Enum.reject(&is_nil/1) |> Enum.min(fn -> nil end),
      next_at: unix(next)
    }
  end

  @doc """
  Quản trị: lời tuyên chiến đang chờ, trận hẹn, trận đang đánh (mới nhất trước) — `%{id, status, a, b, size, mode, at,
  map, points}`.
  """
  def admin_list do
    rows =
      Repo.all(
        from x in "battlefields",
          where: x.status in ["pending", "scheduled", "live"],
          order_by: [desc: x.id],
          limit: 30,
          select: %{
            id: x.id,
            status: x.status,
            a_id: x.a_id,
            b_id: x.b_id,
            size: x.size,
            mode: x.mode,
            start_at: x.start_at
          }
      )

    live = Map.new(watch(), &{&1.id, &1})

    for r <- rows do
      m = live[r.id]

      %{
        id: r.id,
        status: r.status,
        a: Guilds.info_brief(r.a_id),
        b: Guilds.info_brief(r.b_id),
        size: r.size,
        mode: r.mode,
        at: unix(r.start_at),
        map: m && m.map,
        points: m && m.points
      }
    end
  end

  @doc """
  Gợi ý bang để tuyên chiến (bang chủ / phó bang mở form): các bang khác, nhiều người online trước, `bot: true` là bang
  của bot (nhận lời ngay). `%{id, tag, name, online, bot}`, tối đa `n`.
  """
  def targets(gid, n \\ 12) do
    # bang có người đang mở game (Session đang chạy), bang bot, rồi các bang quỹ cao
    running =
      Registry.select(HacLong.Game.Registry, [{{:"$1", :_, :_}, [], [:"$1"]}])
      |> Enum.filter(&is_integer/1)

    with_people =
      Repo.all(
        from m in "guild_members",
          where: m.user_id in ^running and m.guild_id != ^gid,
          distinct: true,
          select: m.guild_id
      )

    Repo.all(
      from g in "guilds",
        join: u in "users",
        on: u.id == g.leader_id,
        where: g.id != ^gid and (g.id in ^with_people or u.role == "bot"),
        select: %{id: g.id, tag: g.tag, name: g.name, bot: u.role == "bot", fund: g.fund}
    )
    |> Enum.concat(
      Repo.all(
        from g in "guilds",
          join: u in "users",
          on: u.id == g.leader_id,
          where: g.id != ^gid,
          order_by: [desc: g.fund, asc: g.id],
          limit: 20,
          select: %{id: g.id, tag: g.tag, name: g.name, bot: u.role == "bot", fund: g.fund}
      )
    )
    |> Enum.uniq_by(& &1.id)
    |> Enum.map(&(&1 |> Map.delete(:fund) |> Map.put(:online, online_count(&1.id))))
    |> Enum.sort_by(&{-&1.online, not &1.bot})
    |> Enum.take(n)
  end

  @doc "Quản trị: kết thúc ngay trận đang đánh `id` (chốt theo điểm hiện tại)."
  def admin_finish(id) do
    case Enum.find(watch(), &(&1.id == id)) do
      %{map: map} -> finish_now(map)
      _ -> {:error, "Trận này không đang đánh."}
    end
  end

  @doc "Chạy một bước trận (test): `dt` giây."
  def tick_now(dt \\ 1), do: GenServer.call(__MODULE__, {:tick, dt})

  # ---------- Máy chủ ----------

  def start_link(_), do: GenServer.start_link(__MODULE__, :ok, name: __MODULE__)

  @impl true
  def init(:ok) do
    :ets.new(@table, [:named_table, :public, read_concurrency: true])
    # test: không tự chạy (`tick_now/1`, `start_now/1`)
    if auto?() do
      send(self(), :load)
      :timer.send_interval(1000, :tick)
    end

    {:ok, %{live: %{}, timers: %{}}}
  end

  defp auto?, do: Application.get_env(:hac_long, :battlefield, [])[:auto] != false

  @impl true
  def handle_call({:declare, actor, target, opts}, _from, s) do
    case do_declare(actor, target, opts) do
      {:ok, msg, id} -> bot_accept(msg, id, target, s)
      e -> {:reply, e, s}
    end
  catch
    _, e -> {:reply, {:error, "Không tuyên chiến được: #{inspect(e)}"}, s}
  end

  def handle_call({:answer, actor, id, accept?}, _from, s) do
    {reply, s} = do_answer(actor, id, accept?, s)
    {:reply, reply, s}
  end

  def handle_call({:withdraw, actor, id}, _from, s) do
    with {:ok, g} <- staff(actor),
         %{} = r <- row(id),
         true <-
           (r.status == "pending" and r.a_id == g.id) || {:error, "Không rút được lời mời này."} do
      set_status(id, "cancelled")
      Guilds.system(r.b_id, "⚔ Bang [#{g.tag}] đã rút lời tuyên chiến.")
      refresh(r.a_id)
      refresh(r.b_id)
      {:reply, {:ok, "Đã rút lời tuyên chiến."}, s}
    else
      nil -> {:reply, {:error, "Không thấy trận này."}, s}
      {:error, _} = e -> {:reply, e, s}
    end
  end

  def handle_call({:enter, map, uid, gid}, _from, s) do
    case s.live[map] do
      nil ->
        {:reply, {:error, "Trận đã kết thúc."}, s}

      m ->
        side = side_of(m, gid)
        inside = inside_count(map, m, side, uid)

        if inside >= m.size do
          {:reply,
           {:error, "Bang bạn đã đủ #{m.size} người trong chiến trường. Chờ có người ra."}, s}
        else
          [x, y] = @r.camps[String.to_existing_atom(side)].spawn
          m = put_in(m, [:players, uid], player_row(m, uid, side))
          {:reply, {:ok, %{map: map, x: x, y: y}}, publish_put(s, m)}
        end
    end
  end

  def handle_call({:kill, map, winner, loser, info}, _from, s) do
    case s.live[map] do
      nil ->
        {:reply, 0, s}

      m ->
        ws = side_of(m, info.winner_gid)
        n = get_in(m, [:pairs, {winner, loser}]) || 0
        pts = if ws, do: kill_points(info.winner_cs, info.loser_cs, n), else: 0
        mark_dead(loser)

        m =
          m
          |> put_in([:pairs, {winner, loser}], n + 1)
          |> add_points(ws, pts)
          |> bump(winner, :kills, 1)
          |> bump(winner, :points, pts)
          |> bump(loser, :deaths, 1)
          |> feed(
            "⚔ #{info.winner_name} hạ #{info.loser_name}" <>
              if(pts > 0, do: " (+#{pts})", else: "")
          )

        {:reply, pts, check_end(publish_put(s, m))}
    end
  end

  def handle_call(:reset, _from, s) do
    for {_, m} <- s.live, do: safe(fn -> MapServer.clear_monsters(m.map) end)
    :ets.delete_all_objects(@table)
    {:reply, :ok, %{s | live: %{}}}
  end

  def handle_call({:start_now, id}, _from, s) do
    case row(id) do
      %{status: st} = r when st in ["scheduled", "pending"] ->
        s = begin(s, r)
        {:reply, :ok, s}

      _ ->
        {:reply, {:error, "Không có trận này."}, s}
    end
  end

  def handle_call({:finish_now, map}, _from, s) do
    case s.live[map] do
      nil -> {:reply, :ok, s}
      m -> {:reply, :ok, finish(s, m)}
    end
  end

  def handle_call({:tick, dt}, _from, s) do
    s = tick(s, dt)
    for {_, m} <- s.live, do: push_live(m)
    {:reply, :ok, s}
  end

  @impl true
  def handle_cast({:stone, map, uid, mid, guild}, s) do
    with %{} = m <- s.live[map],
         side when side != nil <- guild && side_of(m, guild.id),
         enemy = other(side),
         ^mid <- m.stones[enemy] do
      pts = @r.stone.points
      Process.send_after(self(), {:stone_respawn, map, enemy}, @r.stone.respawn_s * 1000)

      m =
        %{m | stones: Map.put(m.stones, enemy, nil)}
        |> add_points(side, pts)
        |> bump(uid, :points, pts)
        |> bump(uid, :stones, 1)
        |> feed(
          "💎 #{name_of(m, uid)} phá Linh Thạch bang [#{m[String.to_existing_atom(enemy)].tag}] (+#{pts})"
        )

      {:noreply, check_end(publish_put(s, m))}
    else
      _ -> {:noreply, s}
    end
  end

  @impl true
  def handle_info(:load, s), do: {:noreply, load(s)}

  def handle_info(:tick, s) do
    s = tick(s, 1)
    for {_, m} <- s.live, do: push_live(m)
    {:noreply, s}
  end

  def handle_info({:start, id}, s) do
    case row(id) do
      %{status: "scheduled"} = r -> {:noreply, begin(s, r)}
      _ -> {:noreply, s}
    end
  end

  def handle_info({:expire, id}, s) do
    case row(id) do
      %{status: "pending"} = r ->
        set_status(id, "expired")
        Guilds.system(r.a_id, "⚔ Lời tuyên chiến hết hạn, bang kia chưa nhận.")
        refresh(r.a_id)
        refresh(r.b_id)

      _ ->
        :ok
    end

    {:noreply, s}
  end

  def handle_info({:remind, id, mins}, s) do
    case row(id) do
      %{status: "scheduled"} = r ->
        text =
          "⚔ Chiến trường với bang #{tag_of(r.b_id)} / #{tag_of(r.a_id)} bắt đầu sau #{mins} phút!"

        for gid <- [r.a_id, r.b_id], do: notify_guild(gid, text)

      _ ->
        :ok
    end

    {:noreply, s}
  end

  def handle_info({:stone_respawn, map, side}, s) do
    case s.live[map] do
      nil -> {:noreply, s}
      m -> {:noreply, publish_put(s, spawn_stone(m, side))}
    end
  end

  def handle_info(_, s), do: {:noreply, s}

  # ---------- Tuyên chiến ----------

  defp do_declare(actor, target, opts) do
    now = System.os_time(:second)
    mode = if opts["mode"] == "now", do: "now", else: "at"
    size = if opts["size"] in @r.sizes, do: opts["size"], else: hd(@r.sizes)

    with {:ok, g} <- staff(actor),
         true <-
           (is_integer(target) and target != g.id) ||
             {:error, "Chọn một bang khác để tuyên chiến."},
         %{} = enemy <- Guilds.info_brief(target) || {:error, "Không tìm thấy bang này."},
         :ok <- busy_check(g.id, target),
         {:ok, at, answer_by} <- timing(mode, opts["at"], now, g.id, target) do
      {1, [%{id: id}]} =
        Repo.insert_all(
          "battlefields",
          [
            %{
              a_id: g.id,
              b_id: target,
              declared_by: actor,
              mode: mode,
              size: size,
              start_at: DateTime.from_unix!(at),
              answer_by: DateTime.from_unix!(answer_by),
              status: "pending"
            }
          ],
          returning: [:id]
        )

      Process.send_after(self(), {:expire, id}, max(0, answer_by - now) * 1000)

      when_text =
        if mode == "now",
          do: "đánh ngay (nhận trong #{div(@r.now.answer_s, 60)} phút)",
          else: "lúc #{vn_time(at)}"

      notify_staff(
        target,
        "⚔ Bang [#{g.tag}] #{g.name} tuyên chiến bang bạn ở Chiến Trường (#{size}v#{size}, #{when_text})! Mở Bang hội để nhận hoặc từ chối."
      )

      Guilds.system(target, "⚔ Bang [#{g.tag}] tuyên chiến (#{size}v#{size}, #{when_text}).")
      refresh(g.id)
      refresh(target)
      {:ok, "Đã tuyên chiến bang [#{enemy.tag}] #{enemy.name} (#{when_text}).", id}
    end
  end

  # Bang chủ bang bị tuyên chiến là bot (bang bot, DECISIONS "Bot vào Chiến Trường"): nhận lời ngay
  defp bot_accept(msg, id, target, s) do
    leader =
      Repo.one(from g in "guilds", where: g.id == ^target, select: g.leader_id)

    if Data.rules().bots.events[:battlefield] == true and HacLong.Bots.bot?(leader) do
      case accept(row(id), Guilds.info_brief(target), s) do
        {{:ok, text}, s} -> {:reply, {:ok, msg <> " Bang bot nhận lời. " <> text}, s}
        {_, s} -> {:reply, {:ok, msg}, s}
      end
    else
      {:reply, {:ok, msg}, s}
    end
  end

  defp timing("now", _at, now, a, b) do
    need = @r.now.min_online

    cond do
      online_count(a) < need ->
        {:error, "Đánh ngay cần bang bạn có ít nhất #{need} người online."}

      online_count(b) < need ->
        {:error, "Bang kia chưa đủ #{need} người online để đánh ngay."}

      true ->
        answer_by = now + @r.now.answer_s
        {:ok, answer_by + @r.now.prep_s, answer_by}
    end
  end

  defp timing("at", at, now, _a, _b) do
    with :ok <- validate_at(at, now) do
      {:ok, at, min(now + @r.answer_s, at - @r.answer_before_s)}
    end
  end

  # bang đang có lời mời / trận hẹn / trận đang đánh với nhau, hoặc vừa đánh nhau
  defp busy_check(a, b) do
    since = DateTime.add(DateTime.utc_now(), -@r.rematch_hours * 3600, :second)

    cond do
      Repo.exists?(
        from x in "battlefields",
          where:
            ((x.a_id == ^a and x.b_id == ^b) or (x.a_id == ^b and x.b_id == ^a)) and
                x.status in ["pending", "scheduled", "live"]
      ) ->
        {:error, "Hai bang đang có một lời tuyên chiến / trận hẹn với nhau."}

      Repo.exists?(
        from x in "battlefields",
          where:
            ((x.a_id == ^a and x.b_id == ^b) or (x.a_id == ^b and x.b_id == ^a)) and
              x.status == "done" and x.ended_at > ^since
      ) ->
        {:error, "Hai bang vừa đánh nhau, #{@r.rematch_hours} giờ sau mới tuyên chiến lại được."}

      true ->
        :ok
    end
  end

  defp do_answer(actor, id, accept?, s) do
    with {:ok, g} <- staff(actor),
         %{} = r <- row(id) || {:error, "Không thấy lời tuyên chiến này."},
         true <-
           (r.status == "pending" and r.b_id == g.id) ||
             {:error, "Không có lời tuyên chiến này đang chờ."},
         true <-
           unix(r.answer_by) > System.os_time(:second) || {:error, "Lời tuyên chiến đã hết hạn."} do
      if accept? do
        accept(r, g, s)
      else
        set_status(id, "declined")
        Guilds.system(r.a_id, "⚔ Bang [#{g.tag}] từ chối lời tuyên chiến.")
        refresh(r.a_id)
        refresh(r.b_id)
        {{:ok, "Đã từ chối."}, s}
      end
    else
      {:error, _} = e -> {e, s}
    end
  end

  defp accept(r, g, s) do
    at = unix(r.start_at)

    # đánh ngay: vào trận sau prep_s giây kể từ lúc nhận (không phải từ lúc tuyên)
    at = if r.mode == "now", do: System.os_time(:second) + @r.now.prep_s, else: at

    if overlapping(at) >= @r.rooms do
      {{:error, "Giờ đó đã kín #{@r.rooms} phòng chiến trường, hãy hẹn giờ khác."}, s}
    else
      Repo.update_all(from(x in "battlefields", where: x.id == ^r.id),
        set: [status: "scheduled", start_at: DateTime.from_unix!(at)]
      )

      ga = Guilds.info_brief(r.a_id)
      text = "⚔ Chiến Trường [#{ga.tag}] đấu [#{g.tag}] (#{r.size}v#{r.size}) lúc #{vn_time(at)}!"
      Chat.system(text)
      for gid <- [r.a_id, r.b_id], do: Guilds.system(gid, text)
      refresh(r.a_id)
      refresh(r.b_id)
      {{:ok, "Đã nhận chiến. #{text}"}, arm_match(s, r.id, at)}
    end
  end

  defp overlapping(at) do
    span = @r.minutes * 60

    Repo.all(
      from x in "battlefields",
        where: x.status in ["scheduled", "live"],
        select: x.start_at
    )
    |> Enum.count(fn t -> abs(unix(t) - at) < span end)
  end

  defp arm_match(s, id, at) do
    now = System.os_time(:second)
    Process.send_after(self(), {:start, id}, max(0, at - now) * 1000)

    for mins <- [5, 1],
        at - now > mins * 60 + 5,
        do: Process.send_after(self(), {:remind, id, mins}, (at - now - mins * 60) * 1000)

    s
  end

  # khởi động lại server: hẹn lại trận đã hẹn, bỏ lời mời quá hạn, trận đang đánh (mất trong bộ nhớ) thì hủy
  defp load(s) do
    now = System.os_time(:second)

    try do
      Repo.update_all(from(x in "battlefields", where: x.status == "live"),
        set: [status: "cancelled", ended_at: DateTime.truncate(DateTime.utc_now(), :second)]
      )

      for r <-
            Repo.all(
              from x in "battlefields",
                where: x.status in ["pending", "scheduled"],
                select: map(x, [:id, :status, :start_at, :answer_by])
            ) do
        cond do
          r.status == "pending" ->
            Process.send_after(self(), {:expire, r.id}, max(0, unix(r.answer_by) - now) * 1000)

          unix(r.start_at) + @r.minutes * 60 < now ->
            set_status(r.id, "cancelled")

          true ->
            arm_match(s, r.id, unix(r.start_at))
        end
      end
    rescue
      _ -> :ok
    end

    s
  end

  # ---------- Diễn biến trận ----------

  defp begin(s, r) do
    used = s.live |> Map.keys() |> MapSet.new()

    case Enum.find(map_ids(), &(&1 not in used)) do
      nil ->
        set_status(r.id, "cancelled")
        text = "⚔ Chiến Trường kín phòng, trận đã hủy."
        for gid <- [r.a_id, r.b_id], do: notify_guild(gid, text)
        s

      map ->
        safe(fn -> MapServer.clear_monsters(map) end)
        ga = Guilds.info_brief(r.a_id)
        gb = Guilds.info_brief(r.b_id)
        now = System.os_time(:second)

        Repo.update_all(from(x in "battlefields", where: x.id == ^r.id),
          set: [status: "live", room: room_of(map)]
        )

        m =
          %{
            id: r.id,
            map: map,
            a: ga,
            b: gb,
            mode: r.mode,
            size: r.size,
            started_at: now,
            ends_at: now + @r.minutes * 60,
            points: %{"a" => 0, "b" => 0},
            hold: %{"a" => 0.0, "b" => 0.0},
            pillars: Map.new(@r.pillars, fn p -> {p.id, %{owner: nil, cap: nil, prog: 0.0}} end),
            stones: %{"a" => nil, "b" => nil},
            players: %{},
            pairs: %{},
            feed: []
          }
          |> spawn_stone("a")
          |> spawn_stone("b")

        text =
          "⚔ Chiến Trường [#{ga.tag}] đấu [#{gb.tag}] bắt đầu (#{@r.minutes} phút, #{@r.target} điểm)! Thành viên hai bang vào bằng nút Vào chiến trường ở Bang hội."

        Chat.system(text)

        for gid <- [r.a_id, r.b_id],
            do: notify_guild(gid, "⚔ Chiến Trường bắt đầu! Bấm Vào chiến trường ở Bang hội.")

        refresh(r.a_id)
        refresh(r.b_id)
        publish_put(s, m)
    end
  end

  defp spawn_stone(m, side) do
    [x, y] = @r.camps[String.to_existing_atom(side)].stone

    case safe(fn ->
           MapServer.put_monster(m.map, @r.stone.kind, {x, y}, true, false, %{
             name: @r.stone.name,
             level: @r.stone.level
           })
         end) do
      %{id: id} -> %{m | stones: Map.put(m.stones, side, id)}
      _ -> m
    end
  end

  defp tick(s, dt) do
    Enum.reduce(Map.values(s.live), s, fn m, s -> s |> publish_put(step(m, dt)) |> check_end() end)
  end

  # một bước: vị trí người trên bản đồ → trụ, điểm giữ trụ, thời gian đứng trại / giữ trụ của từng người
  defp step(m, dt) do
    snap = safe(fn -> MapServer.snapshot(m.map) end) || %{players: []}
    tags = %{m.a.tag => "a", m.b.tag => "b"}
    now_ms = System.system_time(:millisecond)

    people =
      for pl <- snap.players, side = tags[pl.tag], side != nil do
        dead? = match?([{_, t}] when t > now_ms, :ets.lookup(@table, {:dead, pl.id}))
        %{id: pl.id, name: pl.name, side: side, x: pl.x, y: pl.y, dead: dead?, cs: pl.rebirths}
      end

    # số người mỗi bang đang đứng trong bản đồ trận (giao diện, người xem trận)
    here = %{
      "a" => Enum.count(people, &(&1.side == "a")),
      "b" => Enum.count(people, &(&1.side == "b"))
    }

    m =
      Enum.reduce(people, Map.put(m, :here, here), fn pl, m ->
        row = m.players[pl.id] || player_row(m, pl.id, pl.side)
        in_camp = in_camp?(pl.side, pl.x, pl.y) and not pl.dead
        streak = if in_camp, do: row.camp_streak + dt, else: 0

        row = %{
          row
          | name: pl.name,
            cs: pl.cs,
            camp_streak: streak,
            camp_max: max(row.camp_max, streak)
        }

        put_in(m, [:players, pl.id], row)
      end)

    {m, events} =
      Enum.reduce(@r.pillars, {m, []}, fn pdef, {m, ev} ->
        at = List.to_tuple(pdef.at)
        here = Enum.filter(people, &(not &1.dead and in_ring?(at, &1.x, &1.y)))
        present = MapSet.new(here, & &1.side)
        {pil, took} = capture(m.pillars[pdef.id], pdef.home, present, dt)
        m = put_in(m, [:pillars, pdef.id], pil)

        # người đứng giữ trụ của bang mình: giây giữ trụ (MVP, bảng tổng kết)
        m =
          Enum.reduce(here, m, fn pl, m ->
            if pil.owner == pl.side, do: bump(m, pl.id, :hold_s, dt), else: m
          end)

        ev = if took, do: [{pdef, took} | ev], else: ev
        {m, ev}
      end)

    m =
      Enum.reduce(events, m, fn {pdef, side}, m ->
        g = m[String.to_existing_atom(side)]
        feed(m, "🚩 Bang [#{g.tag}] chiếm #{pdef.name}")
      end)

    # điểm giữ trụ: mỗi trụ hold_points mỗi hold_every_s giây
    Enum.reduce(["a", "b"], m, fn side, m ->
      owned = Enum.count(m.pillars, fn {_, p} -> p.owner == side end)
      acc = m.hold[side] + owned * dt * @r.hold_points / @r.hold_every_s
      whole = floor(acc)
      m = put_in(m, [:hold, side], acc - whole)
      if whole > 0, do: add_points(m, side, whole), else: m
    end)
  end

  defp check_end(s) do
    now = System.os_time(:second)

    Enum.reduce(Map.values(s.live), s, fn m, s ->
      if m.points["a"] >= @r.target or m.points["b"] >= @r.target or now >= m.ends_at,
        do: finish(s, m),
        else: s
    end)
  end

  defp finish(s, m) do
    result =
      cond do
        m.points["a"] > m.points["b"] -> "a"
        m.points["b"] > m.points["a"] -> "b"
        true -> "draw"
      end

    now? = m.mode == "now"

    # MVP: nhiều điểm nhất bên thắng (hòa: cả trận), bằng điểm thì giữ trụ lâu hơn
    pool =
      m.players
      |> Enum.filter(fn {_, r} -> result == "draw" or r.side == result end)
      |> Enum.filter(fn {_, r} -> r.points > 0 or r.hold_s > 0 end)

    mvp =
      case Enum.max_by(pool, fn {_, r} -> {r.points, r.hold_s} end, fn -> nil end) do
        {uid, _} -> uid
        nil -> nil
      end

    stats =
      Map.new(m.players, fn {uid, r} ->
        {to_string(uid),
         %{
           name: r.name,
           side: r.side,
           kills: r.kills,
           deaths: r.deaths,
           points: r.points,
           hold_s: round(r.hold_s),
           stones: r.stones,
           idle: r.camp_max >= @r.idle_camp_s
         }}
      end)

    safe(fn ->
      Repo.update_all(from(x in "battlefields", where: x.id == ^m.id),
        set: [
          status: "done",
          a_points: m.points["a"],
          b_points: m.points["b"],
          result: result,
          mvp_id: mvp,
          stats: stats,
          ended_at: DateTime.truncate(DateTime.utc_now(), :second)
        ]
      )
    end)

    score = "#{m.points["a"]} – #{m.points["b"]}"

    Chat.system(
      case result do
        "draw" ->
          "⚔ Chiến Trường [#{m.a.tag}] đấu [#{m.b.tag}] hòa #{score}."

        side ->
          {w, l} = if side == "a", do: {m.a, m.b}, else: {m.b, m.a}
          "🏆 Bang [#{w.tag}] #{w.name} thắng Chiến Trường trước [#{l.tag}] #{l.name} #{score}!"
      end
    )

    players = m.players
    map = m.map

    Task.start(fn ->
      safe(fn -> MapServer.clear_monsters(map) end)
      pay(m, result, mvp, now?)

      for {uid, _} <- players do
        safe(fn ->
          if Session.online?(uid) and match?(%{pos: %{map: ^map}}, Session.get(uid)),
            do: Session.teleport(uid, HacLong.World.village_spawn())
        end)
      end

      refresh(m.a.id)
      refresh(m.b.id)
    end)

    summary = summary(m, result, mvp)

    for {side, g} <- [{"a", m.a}, {"b", m.b}] do
      topic_send(g.id, {:bf, nil, %{}})
      topic_send(g.id, {:bf_end, Map.put(summary, :side, side)})
    end

    for {uid, _} <- players, do: :ets.delete(@table, {:dead, uid})
    :ets.delete(@table, {:map, m.map})
    :ets.delete(@table, {:guild, m.a.id})
    :ets.delete(@table, {:guild, m.b.id})
    %{s | live: Map.delete(s.live, m.map)}
  end

  defp pay(m, result, mvp, now?) do
    for {side, g} <- [{"a", m.a}, {"b", m.b}] do
      outcome = outcome_atom(result, side)
      f = fund(outcome, now?)
      safe(fn -> Guilds.add_fund(g.id, f) end)
      safe(fn -> Guilds.system(g.id, "⚔ Chiến Trường xong (#{label(outcome)}): quỹ +#{f}.") end)
    end

    for {uid, r} <- m.players, r.camp_max < @r.idle_camp_s do
      outcome = outcome_atom(result, r.side)
      rw = rewards(r.cs, outcome, now: now?, mvp: uid == mvp)

      safe(fn ->
        Mailbox.send(uid, %{
          subject: "⚔ Thưởng Chiến Trường",
          event: "bf",
          rank: if(outcome == :win, do: 1, else: if(outcome == :draw, do: 2, else: 3)),
          body:
            "Chiến Trường [#{m.a.tag}] đấu [#{m.b.tag}] #{m.points["a"]} – #{m.points["b"]} (#{label(outcome)}). " <>
              "Bạn: #{r.kills} mạng, #{r.points} điểm, giữ trụ #{round(r.hold_s)} giây." <>
              if(uid == mvp, do: " 🌟 MVP!", else: ""),
          gold: rw.gold,
          xp: 0,
          items: rw.items
        })
      end)
    end

    :ok
  end

  # bảng tổng kết gửi hai bang: tỉ số, MVP, 5 người nhiều điểm nhất mỗi bên
  defp summary(m, result, mvp) do
    rows =
      m.players
      |> Enum.map(fn {uid, r} ->
        %{
          id: uid,
          name: r.name,
          side: r.side,
          kills: r.kills,
          deaths: r.deaths,
          points: r.points,
          hold_s: round(r.hold_s),
          stones: r.stones,
          idle: r.camp_max >= @r.idle_camp_s
        }
      end)
      |> Enum.sort_by(&{-&1.points, -&1.hold_s})

    %{
      id: m.id,
      a: m.a,
      b: m.b,
      points: m.points,
      result: result,
      mvp: Enum.find(rows, &(&1.id == mvp)),
      rows:
        Enum.take(Enum.filter(rows, &(&1.side == "a")), 5) ++
          Enum.take(Enum.filter(rows, &(&1.side == "b")), 5)
    }
  end

  # trạng thái công khai + ai đang chờ hồi sinh (kênh tự lấy số giây của mình) gửi cả hai bang
  defp push_live(m) do
    now = System.system_time(:millisecond)

    dead =
      for {uid, _} <- m.players,
          [{_, t}] <- [:ets.lookup(@table, {:dead, uid})],
          t > now,
          into: %{},
          do: {uid, t}

    pub = public(m)

    for {side, g} <- [{"a", m.a}, {"b", m.b}],
        do: topic_send(g.id, {:bf, Map.put(pub, :side, side), dead})
  end

  defp topic_send(gid, msg), do: Phoenix.PubSub.broadcast(HacLong.PubSub, Guilds.topic(gid), msg)

  defp outcome_atom("draw", _), do: :draw
  defp outcome_atom(side, side), do: :win
  defp outcome_atom(_, _), do: :lose

  defp label(:win), do: "thắng"
  defp label(:draw), do: "hòa"
  defp label(:lose), do: "thua"

  # ---------- Tiện ích trận ----------

  defp player_row(m, uid, side) do
    (m.players[uid] ||
       %{
         side: side,
         name: "",
         cs: 0,
         kills: 0,
         deaths: 0,
         points: 0,
         stones: 0,
         hold_s: 0.0,
         camp_streak: 0,
         camp_max: 0
       })
    |> Map.put(:side, side)
  end

  defp bump(m, uid, key, n) do
    case m.players[uid] do
      nil -> m
      r -> put_in(m, [:players, uid], Map.update!(r, key, &(&1 + n)))
    end
  end

  defp add_points(m, nil, _), do: m
  defp add_points(m, side, n), do: update_in(m, [:points, side], &(&1 + n))

  defp feed(m, text),
    do: %{m | feed: Enum.take([%{t: System.os_time(:second), text: text} | m.feed], 8)}

  defp name_of(m, uid), do: (m.players[uid] || %{name: "?"}).name

  defp other("a"), do: "b"
  defp other("b"), do: "a"

  # số người bang `side` đang ở bản đồ trận (trừ `uid`)
  defp inside_count(map, m, side, uid) do
    tag = m[String.to_existing_atom(side)].tag
    snap = safe(fn -> MapServer.snapshot(map) end) || %{players: []}
    Enum.count(snap.players, &(&1.tag == tag and &1.id != uid))
  end

  defp mark_dead(uid) do
    if :ets.whereis(@table) != :undefined,
      do:
        :ets.insert(
          @table,
          {{:dead, uid}, System.system_time(:millisecond) + @r.respawn_s * 1000}
        )

    :ok
  end

  # trạng thái công khai (ETS): theo bản đồ và theo bang
  defp publish_put(s, m) do
    pub = public(m)
    :ets.insert(@table, {{:map, m.map}, pub})
    :ets.insert(@table, {{:guild, m.a.id}, Map.put(pub, :side, "a")})
    :ets.insert(@table, {{:guild, m.b.id}, Map.put(pub, :side, "b")})
    %{s | live: Map.put(s.live, m.map, m)}
  end

  defp public(m) do
    %{
      id: m.id,
      map: m.map,
      a: m.a,
      b: m.b,
      mode: m.mode,
      size: m.size,
      ends_at: m.ends_at,
      target: @r.target,
      points: m.points,
      stones: m.stones,
      pillars:
        for pdef <- @r.pillars do
          p = m.pillars[pdef.id]

          %{
            id: pdef.id,
            name: pdef.name,
            at: pdef.at,
            owner: p.owner,
            cap: p.cap,
            pct: round(p.prog / @r.capture_s * 100)
          }
        end,
      feed: m.feed,
      inside: m[:here] || %{"a" => 0, "b" => 0}
    }
  end

  defp staff(actor) do
    case Guilds.member_of(actor) do
      %{role: r} = m when r in ~w(leader officer) -> {:ok, m}
      _ -> {:error, "Chỉ bang chủ hoặc phó bang làm được."}
    end
  end

  defp row(id) when is_integer(id) do
    Repo.one(
      from x in "battlefields",
        where: x.id == ^id,
        select: map(x, [:id, :a_id, :b_id, :mode, :size, :start_at, :answer_by, :status])
    )
  end

  defp row(_), do: nil

  defp set_status(id, st),
    do: Repo.update_all(from(x in "battlefields", where: x.id == ^id), set: [status: st])

  defp online_count(gid), do: Enum.count(Guilds.member_ids(gid), &Session.online?/1)

  defp notify_staff(gid, text) do
    for uid <- Guilds.staff_ids(gid), do: send_to(uid, {:notice, text})
  end

  defp notify_guild(gid, text) do
    for uid <- Guilds.member_ids(gid), do: send_to(uid, {:notice, text})
  end

  defp tag_of(gid), do: "[" <> (Guilds.info_brief(gid) || %{tag: "?"}).tag <> "]"

  defp refresh(gid),
    do: safe(fn -> Enum.each(Guilds.member_ids(gid), &Session.refresh_guild/1) end)

  defp send_to(uid, msg), do: Phoenix.PubSub.broadcast(HacLong.PubSub, Session.topic(uid), msg)

  defp vn_time(t) do
    d = DateTime.from_unix!(t + 7 * 3600)
    pad = &String.pad_leading(to_string(&1), 2, "0")
    "#{pad.(d.hour)}:#{pad.(d.minute)} #{pad.(d.day)}/#{pad.(d.month)}"
  end

  defp unix(%NaiveDateTime{} = t), do: t |> DateTime.from_naive!("Etc/UTC") |> DateTime.to_unix()
  defp unix(%DateTime{} = t), do: DateTime.to_unix(t)
  defp unix(nil), do: nil

  defp safe(f) do
    f.()
  rescue
    e ->
      Logger.debug("Chiến trường: " <> Exception.message(e))
      nil
  catch
    :exit, _ -> nil
  end

  @doc false
  def maps_ok?, do: Enum.all?(map_ids(), &(Maps.get(&1) != nil))
end
