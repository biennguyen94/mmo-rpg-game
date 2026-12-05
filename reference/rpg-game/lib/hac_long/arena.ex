defmodule HacLong.Arena do
  @moduledoc """
  Đấu trường (PvP bất đồng bộ): đánh với bản sao chỉ số của người chơi khác, người đó không
  cần online.

  - Bản sao dựng từ nhân vật đã lưu của đối thủ (`opponent/1`): máu, tấn công, phòng thủ, chí
    mạng, né như lúc họ mặc đồ; dùng kỹ năng đầu của lớp như đòn đặc biệt mỗi 3 lượt.
  - Thắng/thua đổi điểm Elo của cả hai (`finish/4`, K = 32; bản sao thua chỉ mất ½). Thua hay bỏ chạy
    không mất vàng, máu như trước trận. Người thắng (người thách đấu) được vàng theo CS (`win_gold/2`).
  - Mỗi ngày (giờ Việt Nam) đấu tối đa `@per_day` trận.
  - **Mùa** (`RULES.arena.season`, A1): hết mùa trao thưởng theo hạng trong dải CS rồi kéo điểm về 1000 một nửa
    (`close_season/1`, chạy khi có người mở / đánh đấu trường sau lúc hết mùa). Xếp hạng theo dải CS (`top/2`, A2).
  - **Nhật ký phòng thủ + Phục thù** (A5): mỗi lần bản sao bị thách đấu ghi `arena_log`; ai thắng bản sao của mình trong
    `revenge_hours` giờ thì được thách lại một lần không tính lượt ngày, thắng được vàng × `revenge_gold_mult`.
  """
  import Ecto.Query

  alias HacLong.Repo
  alias HacLong.Game.{Character, Characters, Daily, Data, Engine}

  # số ở `RULES.arena` (`priv/game_data/rules.json`)
  @per_day Data.rules().arena.per_day
  @k Data.rules().arena.elo_k
  @season Data.rules().arena.season
  @anchor Date.from_iso8601!(Data.rules().arena.season.anchor)
  @bands Data.rules().event_rooms.bands

  def per_day, do: @per_day

  # ---------- Điểm ----------

  @doc "Điểm của người chơi: `%{rating, wins, losses, today}` (chưa đấu trận nào thì 1000)."
  def stats(uid) do
    today = Daily.today()

    case Repo.one(
           from r in "pvp",
             where: r.user_id == ^uid,
             select: map(r, [:rating, :wins, :losses, :day, :today, :season, :s_wins, :s_losses])
         ) do
      nil ->
        %{rating: 1000, wins: 0, losses: 0, today: 0, s_wins: 0, s_losses: 0}

      r ->
        cur? = r.season == season()

        %{
          rating: r.rating,
          wins: r.wins,
          losses: r.losses,
          today: if(r.day == today, do: r.today, else: 0),
          s_wins: if(cur?, do: r.s_wins, else: 0),
          s_losses: if(cur?, do: r.s_losses, else: 0)
        }
    end
  end

  # ---------- Mùa (A1) ----------

  @doc "Số mùa của ngày `date` (giờ Việt Nam; mùa 0 bắt đầu ở `season.anchor`)."
  def season(date \\ nil) do
    date = date || Date.from_iso8601!(Daily.today())
    max(0, div(Date.diff(date, @anchor), @season.weeks * 7))
  end

  @doc "Lúc mùa `n` kết thúc (unix, 0 giờ sáng giờ Việt Nam ngày đầu mùa sau)."
  def season_ends(n) do
    Date.add(@anchor, (n + 1) * @season.weeks * 7)
    |> DateTime.new!(~T[00:00:00], "Etc/UTC")
    |> DateTime.to_unix()
    |> Kernel.-(7 * 3600)
  end

  @doc "Số ngày một mùa."
  def season_days, do: @season.weeks * 7

  @doc "Thông tin mùa hiện tại cho giao diện."
  def season_info do
    n = season()
    %{n: n + 1, ends_at: season_ends(n), min_games: @season.min_games}
  end

  @doc "Thưởng hạng `rank` (1…; nil: chỉ đủ số trận) ở dải `band`: `%{gold, items}` hoặc nil."
  def season_reward(rank, band) do
    mult = Enum.at(@season.band_gold_mult, band) || List.last(@season.band_gold_mult)

    case (rank && Enum.at(@season.ranks, rank - 1)) || (rank == nil && @season.participation) do
      %{gold: g, items: items} ->
        %{gold: round(g * mult), items: Map.new(items, fn {k, v} -> {to_string(k), v} end)}

      _ ->
        nil
    end
  end

  @doc """
  Chốt mùa `n` (một lần, khóa ở `arena_seasons`): mỗi dải CS xếp theo điểm những người đánh ≥ `min_games` trận trong mùa,
  gửi thư thưởng; rồi kéo mọi điểm về 1000 (`reset_mult`). Trả số người nhận thưởng (nil nếu mùa đã chốt).
  """
  def close_season(n) do
    {claimed, _} =
      Repo.insert_all(
        "arena_seasons",
        [%{season: n, closed_at: DateTime.truncate(DateTime.utc_now(), :second)}],
        on_conflict: :nothing
      )

    if claimed == 1, do: pay_season(n)
  end

  @doc "Mùa trước chưa chốt thì chốt (gọi khi mở / đánh đấu trường)."
  def maybe_close_season do
    n = season()

    # nhớ mùa đã chốt trong bộ nhớ để không ghi DB mỗi trận
    if n > 0 and :persistent_term.get({__MODULE__, :closed}, -1) < n - 1 do
      close_season(n - 1)
      :persistent_term.put({__MODULE__, :closed}, n - 1)
    end

    :ok
  rescue
    _ -> :ok
  end

  defp pay_season(n) do
    rows =
      Repo.all(
        from r in "pvp",
          join: c in Character,
          on: c.user_id == r.user_id,
          where: r.season == ^n and r.s_wins + r.s_losses >= ^@season.min_games,
          select: %{user_id: r.user_id, rating: r.rating, rebirths: c.rebirths}
      )

    sent =
      rows
      |> Enum.group_by(&HacLong.Game.EventRooms.band(&1.rebirths))
      |> Enum.flat_map(fn {band, list} ->
        list
        |> Enum.sort_by(&(-&1.rating))
        |> Enum.with_index(1)
        |> Enum.map(fn {r, i} ->
          rank = if i <= length(@season.ranks), do: i
          rw = season_reward(rank, band)

          if rw do
            HacLong.Mailbox.send(r.user_id, %{
              subject: "🏟 Thưởng mùa đấu trường #{n + 1}",
              body:
                "Mùa #{n + 1} khép lại: bạn " <>
                  if(rank,
                    do: "hạng #{rank} dải #{HacLong.Game.EventRooms.label(band)}",
                    else: "đã đấu đủ trận"
                  ) <>
                  " (điểm #{r.rating}). Điểm mùa mới kéo về gần 1000.",
              gold: rw.gold,
              xp: 0,
              items: rw.items,
              event: "arena_season",
              rank: rank
            })
          end

          r.user_id
        end)
      end)

    mult = @season.reset_mult

    Repo.update_all(
      from(r in "pvp",
        update: [
          set: [
            rating:
              fragment("1000 + round((? - 1000) * ?::float)::int", r.rating, type(^mult, :float))
          ]
        ]
      ),
      []
    )

    length(sent)
  end

  defp ensure(uid) do
    Repo.insert_all("pvp", [%{user_id: uid}], on_conflict: :nothing)
  end

  @doc "Điểm Elo thay đổi của người có điểm `a` khi đấu với người có điểm `b`."
  def delta(a, b, won?) do
    expected = 1 / (1 + :math.pow(10, (b - a) / 400))
    round(@k * (if(won?, do: 1, else: 0) - expected))
  end

  # ---------- Thách đấu ----------

  @doc """
  Kiểm tra được thách đấu `target` không, và dựng quái-bản-sao của đối thủ.
  Trả về `{:ok, quái, nhân vật đối thủ}` hoặc `{:error, lý_do}`.
  """
  def challenge(uid, target, opts \\ []) do
    s = stats(uid)
    revenge = opts[:revenge] && revenge_row(uid, target, opts[:revenge])
    opp = is_integer(target) && target != uid && Characters.load(target)
    lo = min_rebirths(uid)

    cond do
      target == uid ->
        {:error, "Không tự thách đấu mình được."}

      !opp ->
        {:error, "Không tìm thấy đối thủ."}

      target in HacLong.Accounts.account_rows(uid) ->
        {:error, "Không thách đấu nhân vật cùng tài khoản."}

      (Map.get(opp, :rebirths) || 0) < lo ->
        {:error,
         "Chỉ thách đấu người cùng hạng (#{tier_label(uid)}) hoặc hạng trên: từ chuyển sinh #{lo} trở lên."}

      opts[:revenge] != nil and revenge == nil ->
        {:error, "Không Phục thù được trận này nữa."}

      revenge == nil and s.today >= @per_day ->
        {:error, "Hôm nay đã đấu đủ #{@per_day} trận. Mai quay lại nhé."}

      true ->
        {:ok, opponent(opp, target), opp}
    end
  end

  # ---------- Hạng theo số lần chuyển sinh (DECISIONS "Đấu trường: chỉ thách cùng hạng hoặc hạng trên") ----------
  # Hạng dùng chung khoảng của phòng sự kiện (`RULES.event_rooms.bands`: CS 0–1, 2–3, …, 10+).

  defp rebirths_of(uid),
    do: Repo.one(from c in Character, where: c.user_id == ^uid, select: c.rebirths) || 0

  @doc "Số lần chuyển sinh thấp nhất người `uid` được thách đấu: mốc đầu của hạng mình."
  def min_rebirths(uid) do
    band = HacLong.Game.EventRooms.band(rebirths_of(uid))
    [lo, _hi] = Enum.at(Data.rules().event_rooms.bands, band)
    lo
  end

  @doc "Nhãn hạng của người `uid`, vd \"CS 2–3\"."
  def tier_label(uid),
    do: uid |> rebirths_of() |> HacLong.Game.EventRooms.band() |> HacLong.Game.EventRooms.label()

  @doc "Bản sao chỉ số của nhân vật `p` dùng làm đối thủ trong trận."
  def opponent(p, uid) do
    d = Engine.derived(p)
    skill = hd(Data.class(p.cls).skills)

    %{
      id: "hero",
      name: p.name,
      level: p.level,
      boss: false,
      final: false,
      special: %{name: skill.name, every: 3, mult: 1.8},
      on_hit: nil,
      # cánh: % sát thương gộp vào tấn công. Phase 8: phần giảm sát thương nhận (cánh × Excellent) ở `taken`,
      # bỏ qua phòng thủ (dòng cánh) ở `ignore_def`, máu thật (trước đây gộp hấp thụ của cánh vào máu, bỏ sót Excellent)
      maxHp: d.maxHp,
      hp: d.maxHp,
      atk: round(d.atk * (1 + d.wingDmg)),
      taken: Float.round((1 - d.wingAbsorb) * (1 - d.excAbsorb) * 1.0, 4),
      ignore_def: d.ignoreDef,
      # Excellent "phản sát thương" của người đó: người đánh bản sao (đồ sát) cũng bị phản
      reflect: d.excReflect,
      def: d.def,
      crit: d.crit,
      # Phase 8: hệ số chí mạng thật của người đó (trước đây ×monster_crit_mult như quái)
      crit_mult: d.critMult,
      dodge: d.dodge,
      xp: 0,
      gold: 0,
      pvp: uid,
      look: Engine.look(p),
      # DECISIONS "Cân bằng đánh người": lớp (hệ số nhận sát thương theo lớp) và kỹ năng thật của người đó
      cls: p.cls,
      # số lần chuyển sinh: chọn dòng hệ số lớp (RULES.pvp.class_taken_by_rebirth)
      rebirths: Map.get(p, :rebirths) || 0,
      # Đấu trường: hệ số lớp theo bảng riêng (RULES.pvp.class_taken_arena_by_rebirth); đồ sát ghi đè false
      arena: true,
      skills: Engine.copy_skills(p),
      mp: d.maxMp,
      maxMp: d.maxMp,
      mp_regen: Engine.mp_regen(p)
    }
  end

  @doc """
  Trận với `target` vừa xong (`result`: "win" | "lose" | "fled"). Cập nhật điểm hai bên.
  Trả về `%{won, delta, their_delta, gold}` (vàng thưởng cho người thách đấu nếu thắng, `win_gold/2`).

  `async: true` (mặc định, thách đấu bản sao): đối thủ không tự đánh nên bản sao thua chỉ mất
  `RULES.arena.clone_loss_mult` (½) số điểm (DECISIONS "Đấu trường: thua không mất vàng, thưởng theo CS").
  Đấu trực tiếp (`async: false`) hai bên đổi điểm đủ.
  """
  def finish(uid, target, result, opts \\ []) do
    maybe_close_season()
    won? = result == "win"
    me = stats(uid)
    them = stats(target)
    dm = delta(me.rating, them.rating, won?)
    dt = delta(them.rating, me.rating, not won?)

    dt =
      if Keyword.get(opts, :async, true) and dt < 0,
        do: -round(-dt * Data.rules().arena.clone_loss_mult),
        else: dt

    today = Daily.today()
    cur = season()
    async? = Keyword.get(opts, :async, true)
    revenge = opts[:revenge]
    # Phục thù không tính vào số trận trong ngày
    used = if revenge, do: me.today, else: me.today + 1

    Repo.transaction(fn ->
      ensure(uid)
      ensure(target)

      Repo.update_all(from(r in "pvp", where: r.user_id == ^uid),
        set: [
          rating: max(0, me.rating + dm),
          day: today,
          today: used,
          season: cur,
          s_wins: me.s_wins + if(won?, do: 1, else: 0),
          s_losses: me.s_losses + if(won?, do: 0, else: 1)
        ],
        inc: [wins: if(won?, do: 1, else: 0), losses: if(won?, do: 0, else: 1)]
      )

      Repo.update_all(from(r in "pvp", where: r.user_id == ^target),
        set: [
          rating: max(0, them.rating + dt),
          season: cur,
          s_wins: them.s_wins + if(won?, do: 0, else: 1),
          s_losses: them.s_losses + if(won?, do: 1, else: 0)
        ],
        inc: [wins: if(won?, do: 0, else: 1), losses: if(won?, do: 1, else: 0)]
      )

      if revenge,
        do:
          Repo.update_all(from(l in "arena_log", where: l.id == ^revenge), set: [revenged: true])

      # nhật ký phòng thủ của người bị thách (chỉ thách đấu bản sao)
      if async? do
        Repo.insert_all("arena_log", [
          %{
            attacker_id: uid,
            defender_id: target,
            attacker_name: name_of(uid),
            won: won?,
            delta: dt,
            revenge: revenge != nil,
            inserted_at: DateTime.truncate(DateTime.utc_now(), :second)
          }
        ])
      end
    end)

    gold = if(won?, do: win_gold(rebirths_of(uid), dm), else: 0)
    gold = if revenge, do: round(gold * Data.rules().arena.revenge_gold_mult), else: gold

    %{won: won?, delta: dm, their_delta: dt, gold: gold, revenge: revenge != nil}
  end

  defp name_of(uid),
    do: Repo.one(from c in Character, where: c.user_id == ^uid, select: c.name) || "?"

  # ---------- Nhật ký phòng thủ, Phục thù (A5) ----------

  @doc """
  Những lần bản sao của `uid` bị thách đấu (mới nhất trước): `%{id, name, attacker_id, won, delta, at, revenge?}`.
  `revenge?`: người kia thắng, chưa Phục thù, trong `revenge_hours` giờ.
  """
  def defenses(uid, n \\ 10) do
    since = DateTime.add(DateTime.utc_now(), -Data.rules().arena.revenge_hours * 3600, :second)

    Repo.all(
      from l in "arena_log",
        where: l.defender_id == ^uid,
        order_by: [desc: l.id],
        limit: ^n,
        select:
          map(l, [
            :id,
            :attacker_id,
            :attacker_name,
            :won,
            :delta,
            :revenge,
            :revenged,
            :inserted_at
          ])
    )
    |> Enum.map(fn l ->
      %{
        id: l.id,
        attacker_id: l.attacker_id,
        name: l.attacker_name,
        won: l.won,
        delta: l.delta,
        was_revenge: l.revenge,
        at: DateTime.to_unix(DateTime.from_naive!(l.inserted_at, "Etc/UTC")),
        can_revenge:
          l.won and not l.revenged and not l.revenge and
            NaiveDateTime.compare(l.inserted_at, DateTime.to_naive(since)) == :gt
      }
    end)
  end

  defp revenge_row(uid, target, id) when is_integer(id) do
    Enum.find(defenses(uid, 50), &(&1.id == id and &1.attacker_id == target and &1.can_revenge))
  end

  defp revenge_row(_, _, _), do: nil

  @doc """
  Vàng thưởng khi thắng (`RULES.arena.win_gold`): `base + per_rebirth × min(CS, cap_rebirths) + per_point × điểm tăng`.
  """
  def win_gold(rebirths, gained) do
    g = Data.rules().arena.win_gold
    g.base + g.per_rebirth * min(rebirths || 0, g.cap_rebirths) + g.per_point * max(0, gained)
  end

  # ---------- Danh sách ----------

  @doc "Đối thủ gợi ý: những người có điểm gần mình nhất (trừ mình)."
  def suggestions(uid, n \\ 5) do
    me = stats(uid).rating
    lo = min_rebirths(uid)
    mine = HacLong.Accounts.account_rows(uid)

    from(c in Character,
      left_join: r in "pvp",
      on: r.user_id == c.user_id,
      left_join: gm in "guild_members",
      on: gm.user_id == c.user_id,
      left_join: g in "guilds",
      on: g.id == gm.guild_id,
      # cùng hạng hoặc hạng trên, trừ nhân vật cùng tài khoản; cùng hạng (gần mình) trước
      where: c.user_id not in ^mine and c.rebirths >= ^lo,
      order_by: [
        asc: c.rebirths,
        asc: fragment("abs(coalesce(?, 1000) - ?)", r.rating, ^me),
        desc: c.level
      ],
      limit: ^n,
      select: %{
        user_id: c.user_id,
        name: c.name,
        cls: c.cls,
        level: c.level,
        rebirths: c.rebirths,
        rating: coalesce(r.rating, 1000),
        # ký hiệu bang: danh sách tô màu bang địch đang chiến như trên bản đồ
        tag: g.tag
      }
    )
    |> Repo.all()
  end

  @doc """
  Tìm đối thủ theo tên (chứa `q`, không phân biệt hoa thường), trừ mình; tối đa `n` người,
  tên khớp đúng lên đầu. Cùng dạng với `suggestions/2`.
  """
  def search(uid, q, n \\ 10) do
    q = q |> to_string() |> String.replace(~r/[%_\\\\]/, "") |> String.trim()

    lo = min_rebirths(uid)
    mine = HacLong.Accounts.account_rows(uid)

    if q == "" do
      []
    else
      from(c in Character,
        left_join: r in "pvp",
        on: r.user_id == c.user_id,
        left_join: gm in "guild_members",
        on: gm.user_id == c.user_id,
        left_join: g in "guilds",
        on: g.id == gm.guild_id,
        where: c.user_id not in ^mine and c.rebirths >= ^lo and ilike(c.name, ^"%#{q}%"),
        order_by: [desc: fragment("lower(?) = lower(?)", c.name, ^q), desc: c.level, asc: c.name],
        limit: ^n,
        select: %{
          user_id: c.user_id,
          name: c.name,
          cls: c.cls,
          level: c.level,
          rating: coalesce(r.rating, 1000),
          tag: g.tag
        }
      )
      |> Repo.all()
    end
  end

  @doc "Bảng xếp hạng đấu trường; `band` (A2): chỉ người trong dải CS đó (`event_rooms.bands`), nil: mọi người."
  def top(n \\ 10, band \\ nil) do
    [lo, hi] = if band, do: Enum.at(@bands, band) || [0, 100_000], else: [0, 100_000]

    from(r in "pvp",
      join: c in Character,
      on: c.user_id == r.user_id,
      where: r.wins + r.losses > 0 and c.rebirths >= ^lo and c.rebirths <= ^hi,
      order_by: [desc: r.rating, desc: r.wins],
      limit: ^n,
      select: %{
        user_id: c.user_id,
        name: c.name,
        cls: c.cls,
        level: c.level,
        rating: r.rating,
        wins: r.wins,
        losses: r.losses,
        rebirths: c.rebirths
      }
    )
    |> Repo.all()
    |> Enum.with_index(1)
    |> Enum.map(fn {row, i} -> Map.put(row, :rank, i) end)
  end
end
