defmodule HacLong.SeasonTest do
  # Lịch mùa (`RULES.season`) và xếp hạng Chiến Trường theo mùa (DECISIONS "Bỏ Đấu trường, Võ Đường đánh bản sao người
  # khác": lịch mùa tách khỏi Đấu trường)
  use HacLong.DataCase, async: false

  alias HacLong.{Repo, Season}
  alias HacLong.Game.Data

  @se Data.rules().season

  test "lượt đánh người 3 giây, chờ thêm cho hiệu ứng" do
    assert Data.rules().slay.turn_s == 3
    assert Data.rules().slay.fx_grace_ms > 0
  end

  test "mùa: số mùa theo ngày, mùa kết thúc lúc 0 giờ giờ Việt Nam" do
    anchor = Date.from_iso8601!(@se.anchor)
    assert Season.current(anchor) == 0
    assert Season.current(Date.add(anchor, @se.weeks * 7 - 1)) == 0
    assert Season.current(Date.add(anchor, @se.weeks * 7)) == 1
    {:ok, end0} = DateTime.from_unix(Season.ends(0))
    assert end0.hour == 17
    assert Season.days() == @se.weeks * 7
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
