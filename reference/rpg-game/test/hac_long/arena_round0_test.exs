defmodule HacLong.ArenaRound0Test do
  # DECISIONS "Đấu trường: thua không mất vàng, thưởng theo CS" và "Lượt đánh người 5 giây"
  use HacLong.DataCase, async: false

  alias HacLong.{Accounts, Arena}
  alias HacLong.Game.{Characters, Commands, Data, Engine}

  defp hero(rebirths) do
    {:ok, u} =
      Accounts.register(%{
        "username" => "r0#{System.unique_integer([:positive])}",
        "password" => "matkhau1"
      })

    {_, p} =
      Commands.run(nil, %{"act" => "create", "name" => "R0#{rem(u.id, 100_000)}x", "cls" => "dk"})

    Characters.save!(u.id, Map.put(p, :rebirths, rebirths), "TEST")
    u.id
  end

  test "lượt đánh người 5 giây, chờ thêm cho hiệu ứng" do
    assert Data.rules().slay.turn_s == 5
    assert Data.rules().slay.fx_grace_ms > 0
  end

  test "vàng thắng theo CS + điểm tăng" do
    g = Data.rules().arena.win_gold
    assert Arena.win_gold(0, 0) == g.base
    assert Arena.win_gold(10, 16) == g.base + 10 * g.per_rebirth + 16 * g.per_point
    assert Arena.win_gold(999, -5) == g.base + g.cap_rebirths * g.per_rebirth
  end

  test "thách đấu bản sao: bản sao thua chỉ mất ½ điểm; đấu trực tiếp mất đủ" do
    a = hero(4)
    b = hero(4)
    r = Arena.finish(a, b, "win")
    full = Arena.delta(1000, 1000, false)
    assert r.won and r.delta > 0
    assert r.their_delta == -round(-full * Data.rules().arena.clone_loss_mult)
    assert Arena.stats(b).rating == 1000 + r.their_delta
    assert r.gold == Arena.win_gold(4, r.delta)

    c = hero(4)
    d = hero(4)
    r2 = Arena.finish(c, d, "win", async: false)
    assert r2.their_delta == full
  end

  test "gục ở đấu trường không mất vàng, không tính chết" do
    {_, p} = Commands.run(nil, %{"act" => "create", "name" => "Rz", "cls" => "dk"})
    p = %{p | gold: 10_000}
    foe = Arena.opponent(p, 1)
    {_, p} = Engine.start_with_monster(p, 1, foe)
    p = put_in(p.battle[:encounter], %{pvp: 1, hp: p.hp, gold: p.gold, deaths: p.deaths})
    {_, p2} = Engine.finish_lose(p)
    assert p2.gold == 10_000 and p2.deaths == p.deaths
    assert Enum.any?(p2.battle.log, &(&1.text =~ "Không mất vàng"))
  end
end
