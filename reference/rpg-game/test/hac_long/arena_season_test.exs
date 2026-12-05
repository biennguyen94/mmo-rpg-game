defmodule HacLong.ArenaSeasonTest do
  # DECISIONS "Đấu trường: mùa, xếp hạng theo CS, Phục thù" (A1, A2, A5) và xếp hạng Chiến Trường theo mùa
  use HacLong.DataCase, async: false

  import Ecto.Query

  alias HacLong.{Accounts, Arena, Repo}
  alias HacLong.Game.{Characters, Commands, Data}

  @se Data.rules().arena.season

  defp hero(rebirths) do
    {:ok, u} =
      Accounts.register(%{
        "username" => "as#{System.unique_integer([:positive])}",
        "password" => "matkhau1"
      })

    {_, p} =
      Commands.run(nil, %{"act" => "create", "name" => "As#{rem(u.id, 100_000)}x", "cls" => "dk"})

    Characters.save!(u.id, Map.put(p, :rebirths, rebirths), "TEST")
    u.id
  end

  test "mùa: số mùa theo ngày, mùa kết thúc lúc 0 giờ giờ Việt Nam" do
    anchor = Date.from_iso8601!(@se.anchor)
    assert Arena.season(anchor) == 0
    assert Arena.season(Date.add(anchor, @se.weeks * 7 - 1)) == 0
    assert Arena.season(Date.add(anchor, @se.weeks * 7)) == 1
    {:ok, end0} = DateTime.from_unix(Arena.season_ends(0))
    assert end0.hour == 17
    assert Arena.season_reward(1, 0).gold > Arena.season_reward(3, 0).gold
    assert Arena.season_reward(1, 5).gold > Arena.season_reward(1, 0).gold
    assert Arena.season_reward(nil, 0).gold == @se.participation.gold
  end

  test "trận đấu tính số trận mùa; chốt mùa: thưởng theo dải CS, kéo điểm về 1000 một nửa, chỉ chốt một lần" do
    a = hero(0)
    b = hero(0)
    c = hero(10)

    for _ <- 1..@se.min_games, do: Arena.finish(a, b, "win")
    sa = Arena.stats(a)
    assert sa.s_wins == @se.min_games and sa.rating > 1000

    # đưa cả ba về "mùa trước" rồi chốt mùa đó
    n = Arena.season()
    Repo.update_all("pvp", set: [season: n])
    rating_a = sa.rating
    sent = Arena.close_season(n)
    # a và b đủ trận (b là bản sao thua nhưng vẫn tính trận), c chưa đấu
    assert sent == 2
    assert Arena.close_season(n) == nil

    mails = fn uid ->
      Repo.all(
        from m in "event_rewards",
          where: m.user_id == ^uid and m.event == "arena_season",
          select: {m.rank, m.gold}
      )
    end

    assert [{1, g1}] = mails.(a)
    assert g1 == Arena.season_reward(1, 0).gold
    assert [{2, _}] = mails.(b)
    assert mails.(c) == []
    assert Arena.stats(a).rating == 1000 + round((rating_a - 1000) * @se.reset_mult)
  end

  test "xếp hạng theo dải CS" do
    a = hero(0)
    b = hero(0)
    c = hero(10)
    d = hero(10)
    Arena.finish(a, b, "win")
    Arena.finish(c, d, "win")
    low = Arena.top(10, 0) |> Enum.map(& &1.user_id)
    high = Arena.top(10, HacLong.Game.EventRooms.band(10)) |> Enum.map(& &1.user_id)
    assert a in low and b in low and c not in low
    assert c in high and a not in high
  end

  test "nhật ký phòng thủ + Phục thù: không tính lượt ngày, vàng × revenge_gold_mult, chỉ một lần" do
    a = hero(2)
    b = hero(2)
    r = Arena.finish(a, b, "win")
    assert [%{name: _, won: true, can_revenge: true, id: id, attacker_id: ^a}] = Arena.defenses(b)
    assert r.won

    # b dùng hết lượt hôm nay vẫn Phục thù được
    Repo.update_all(from(p in "pvp", where: p.user_id == ^b),
      set: [today: Arena.per_day(), day: HacLong.Game.Daily.today()]
    )

    assert {:error, _} = Arena.challenge(b, a)
    assert {:ok, _, _} = Arena.challenge(b, a, revenge: id)
    assert {:error, _} = Arena.challenge(b, hero(2), revenge: id)

    rv = Arena.finish(b, a, "win", revenge: id)
    assert rv.revenge
    assert rv.gold == round(Arena.win_gold(2, rv.delta) * Data.rules().arena.revenge_gold_mult)
    assert Arena.stats(b).today == Arena.per_day()
    assert [%{can_revenge: false}] = Arena.defenses(b)
    assert {:error, _} = Arena.challenge(b, a, revenge: id)
    # a thấy lần bị Phục thù, không Phục thù lại lần Phục thù
    assert [%{was_revenge: true, can_revenge: false}] = Arena.defenses(a)
  end

  test "xếp hạng Chiến Trường mùa này: thắng 3, hòa 1" do
    mk = fn tag ->
      {1, [%{id: id}]} =
        Repo.insert_all(
          "guilds",
          [
            %{
              name: "Bang #{tag}",
              name_key: "bang #{String.downcase(tag)}",
              tag: tag,
              inserted_at: DateTime.truncate(DateTime.utc_now(), :second)
            }
          ],
          returning: [:id]
        )

      id
    end

    g1 = mk.("SX1")
    g2 = mk.("SX2")
    now = DateTime.truncate(DateTime.utc_now(), :second)

    row = fn a, b, res ->
      %{
        a_id: a,
        b_id: b,
        mode: "at",
        size: 5,
        start_at: now,
        answer_by: now,
        status: "done",
        a_points: 300,
        b_points: 100,
        result: res,
        ended_at: now
      }
    end

    Repo.insert_all("battlefields", [row.(g1, g2, "a"), row.(g2, g1, "draw")])
    %{rows: [first, second]} = HacLong.Battlefield.season_board()
    assert first.guild.id == g1 and first.score == 4 and first.wins == 1
    assert second.guild.id == g2 and second.score == 1
  end
end
