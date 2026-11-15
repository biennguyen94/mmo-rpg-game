defmodule HacLong.Game.EventSim do
  @moduledoc """
  Mô phỏng nhiều người cùng đánh một trùm sự kiện (DECISIONS "Mô phỏng trùm sự kiện nhiều người"): đúng như server —
  mỗi người một trận riêng với bản trùm của mình (`boss/3`: dựng, nhân theo chuyển sinh, Thức Tỉnh nếu đủ mạnh), máu
  chung một thanh (máu gốc do người vào đầu đặt, mỗi người mạnh cộng phần Thức Tỉnh một lần, `Awaken.shared_max/4`).

  Mỗi vòng, mọi người còn đứng ra một lệnh do bot chọn (`Brain.fight/2`: kỹ năng mạnh nhất, uống bình dưới ngưỡng máu);
  trùm đánh lại trong trận của từng người (công / thủ theo bản của người đó). Sát thương mỗi người trừ vào máu chung.
  Người gục thì ra khỏi trận (không vào lại). Hết máu chung: thắng; mọi người gục: thua; quá `max_rounds`: hòa.

  Dùng cho `scripts/balance/event_sim.exs` (báo cáo) và `test/balance/event_boss_balance_test.exs` (tiêu chí).
  Hàm thuần; ngẫu nhiên theo `:rand` của tiến trình gọi (đặt seed trước khi chạy).
  """

  alias HacLong.Bots.Brain

  alias HacLong.Game.{
    Awaken,
    BloodCastle,
    Commands,
    Data,
    DevilSquare,
    Engine,
    EventRooms,
    Kalima
  }

  @events [:secret, :ds, :bc, :kal]
  def events, do: @events

  @names %{
    secret: "Thạch Long Ẩn",
    ds: "Trùm Quảng Trường Quỷ",
    bc: "Hiệp Sĩ Máu",
    kal: "Kundun"
  }
  def name(e), do: @names[e]

  @doc """
  Mốc chuyển sinh trùm dùng khi `players` cùng đánh sự kiện `e`: Thạch Long Ẩn theo người đánh (mỗi người riêng, trả
  nil); Quảng Trường Quỷ / Lâu Đài Máu theo phòng (mốc của người đầu); Kalima theo người chuyển sinh nhiều nhất tổ.
  """
  def room_k(:secret, _players), do: nil
  def room_k(:kal, players), do: players |> Enum.map(&rb/1) |> Enum.max() |> min(10)
  def room_k(_e, [p | _]), do: EventRooms.k(EventRooms.band(rb(p)))

  defp rb(p), do: Map.get(p, :rebirths) || 0

  @doc "Nhân vật `p` vào trận với trùm sự kiện `e` (mốc phòng `k`): nhân vật trong trận, đã Thức Tỉnh nếu đủ mạnh."
  def boss(p, :secret, _k) do
    spec = Data.side_monster(Data.rules().secret.boss)
    {%{ok: true}, p} = Engine.start_side_encounter(p, spec, "động", "cave", true)
    p |> Engine.scale_event(rb(p)) |> Awaken.maybe("secret")
  end

  def boss(p, :ds, k) do
    r = Data.rules().devil_square
    b = Data.zones() |> Enum.map(& &1.boss) |> Enum.reject(&(&1[:final] == true)) |> List.last()
    lv = List.last(r.tiers).level + List.last(r.waves).add_level
    m = DevilSquare.battle_monster(%{kind: b.id, name: b.name, level: lv, elite: true})
    room(p, m, k, "ds")
  end

  def boss(p, :bc, k) do
    b = Data.rules().blood_castle.boss
    lv = List.last(Data.rules().blood_castle.tiers).level + b.add_level

    m =
      BloodCastle.battle_monster(%{
        kind: b.kind,
        name: b.name,
        level: lv,
        role: "boss",
        elite: true
      })

    room(p, m, k, "bc")
  end

  def boss(p, :kal, k) do
    b = Data.rules().kalima.boss
    lv = List.last(Data.rules().kalima.tiers).level + b.add_level
    m = Kalima.battle_monster(%{kind: b.kind, name: b.name, level: lv, role: "boss", elite: true})
    room(p, m, k, "kal")
  end

  defp room(p, m, k, key) do
    {%{ok: true}, p} = Engine.start_with_monster(p, Data.zone_count() - 1, m)
    p |> Engine.scale_event(k) |> Awaken.maybe(key)
  end

  @doc """
  Chạy một trận chung. `players`: danh sách nhân vật (đã đầy máu / mana), theo thứ tự vào trận. Tùy chọn:
  `join` (danh sách vòng vào trận của từng người, mặc định 0 — vào trễ: người mạnh tới giữa trận), `hp_at` (uống bình
  dưới tỉ lệ máu, mặc định 0,5), `potions` (bình máu / mana mỗi người, mặc định 30), `max_rounds` (mặc định 200).

  Trả `%{result, rounds, max, base, fighters: [%{awakened, dmg, share, died, potions, turns, cls, rebirths}]}`.
  """
  def run(players, e, opts \\ []) do
    hp_at = opts[:hp_at] || 0.5
    pots = opts[:potions] || 30
    max_rounds = opts[:max_rounds] || 200
    join = opts[:join] || List.duplicate(0, length(players))
    k = room_k(e, players)

    fs =
      players
      |> Enum.zip(join)
      |> Enum.with_index()
      |> Enum.map(fn {{p, j}, i} ->
        d = Engine.derived(p)

        p =
          %{p | battle: nil, hp: d.maxHp, mp: d.maxMp}
          |> Map.update(:inv, %{}, &Map.merge(&1, %{"potion_l" => pots, "mana_l" => pots}))

        %{i: i, p: p, join: j, in: false, out: false, dmg: 0, pots0: pots, died: false, turns: 0}
      end)

    pool = %{hp: nil, max: nil, base: nil, boosted: MapSet.new()}
    loop(fs, pool, e, k, hp_at, 0, max_rounds)
  end

  defp loop(fs, pool, e, k, hp_at, round, max_rounds) do
    # vào trận theo lượt hẹn
    {fs, pool} =
      Enum.map_reduce(fs, pool, fn f, pool ->
        if not f.in and not f.out and f.join <= round, do: enter(f, pool, e, k), else: {f, pool}
      end)

    cond do
      pool.hp != nil and pool.hp <= 0 ->
        finish(fs, pool, "win", round)

      round >= max_rounds ->
        finish(fs, pool, "timeout", round)

      Enum.all?(fs, &(&1.out or (not &1.in and &1.join <= round))) and pool.hp != nil ->
        finish(fs, pool, "lose", round)

      true ->
        {fs, pool} = Enum.map_reduce(fs, pool, &act(&1, &2, hp_at))
        loop(fs, pool, e, k, hp_at, round + 1, max_rounds)
    end
  end

  defp enter(f, pool, e, k) do
    p = boss(f.p, e, k)
    m = p.battle.monster
    base = m[:base_max] || m.maxHp

    pool =
      if pool.max == nil,
        do: %{pool | hp: base, max: base, base: base},
        else: pool

    {max, hp, boosted} =
      Awaken.shared_max({pool.max, pool.hp}, pool.boosted, f.i, m[:awaken_extra] || 0)

    {%{f | p: p, in: true}, %{pool | max: max, hp: hp, boosted: boosted}}
  end

  # một lệnh của người `f` (đang trong trận, còn đứng, trùm còn máu)
  defp act(%{in: true, out: false} = f, %{hp: hp} = pool, hp_at) when hp > 0 do
    p =
      f.p |> put_in([:battle, :monster, :hp], hp) |> put_in([:battle, :monster, :maxHp], pool.max)

    {_, p2} = Commands.run(p, Brain.fight(p, hp_at))
    left = if p2.battle, do: max(p2.battle.monster.hp, 0), else: hp
    dealt = max(hp - left, 0)
    lost = p2.battle && p2.battle.over && p2.battle.result != "win"
    f = %{f | p: p2, dmg: f.dmg + dealt, turns: f.turns + 1}
    f = if lost, do: %{f | out: true, died: true}, else: f
    {f, %{pool | hp: hp - dealt}}
  end

  defp act(f, pool, _hp_at), do: {f, pool}

  defp finish(fs, pool, result, round) do
    total = max(Enum.sum(Enum.map(fs, & &1.dmg)), 1)

    %{
      result: result,
      rounds: round,
      max: pool.max || 0,
      base: pool.base || 0,
      fighters:
        Enum.map(fs, fn f ->
          %{
            cls: f.p.cls,
            rebirths: rb(f.p),
            awakened: (f.p[:battle] && f.p.battle.monster[:awakened]) == true,
            dmg: f.dmg,
            share: f.dmg / total,
            died: f.died,
            turns: f.turns,
            potions: f.pots0 - (f.p.inv["potion_l"] || 0)
          }
        end)
    }
  end
end
