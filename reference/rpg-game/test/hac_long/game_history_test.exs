defmodule HacLong.GameHistoryTest do
  # DECISIONS "Giới hạn ván đã chơi" (anh chọn A 2026-11-22)
  use HacLong.DataCase, async: false

  alias HacLong.{GameHistory, Repo}

  defp game(ids, at, i) do
    Repo.insert_all("baucua_games", [
      %{
        room_id: "R",
        ref: "t:#{i}:#{System.unique_integer([:positive])}",
        player_ids: ids,
        data: %{},
        inserted_at: at
      }
    ])
  end

  defp count(uid),
    do: Repo.one(from(g in "baucua_games", where: ^uid in g.player_ids, select: count(g.id)))

  test "giữ 50 ván gần nhất mỗi người; ván chung còn người giữ thì giữ; quá 30 ngày thì xóa" do
    now = DateTime.utc_now()

    at = fn days ->
      now
      |> DateTime.add(-days * 86_400, :second)
      |> DateTime.to_naive()
      |> NaiveDateTime.truncate(:second)
    end

    keep = GameHistory.cfg().keep_per_player
    assert keep == 50 and GameHistory.cfg().keep_days == 30

    # A, B chơi chung 1 ván đầu; rồi A chơi thêm 55 ván một mình, B không chơi thêm
    game([1, 2], at.(5), 0)
    for i <- 1..55, do: game([1], at.(4), i)
    # C: 3 ván, 1 ván quá 30 ngày
    game([3], at.(31), 100)
    game([3], at.(2), 101)
    game([3], at.(1), 102)

    r = GameHistory.prune(now)
    # 55 ván riêng của A giữ 50 (xóa 5) + 1 ván quá 30 ngày của C
    assert r["baucua_games"] == 5 + 1

    # A còn đúng 50 ván (+ ván chung vẫn còn vì B giữ nó) → 51 ván có A
    assert count(1) == keep + 1
    assert count(2) == 1
    # C: mất ván quá 30 ngày
    assert count(3) == 2
    # chạy lại không xóa thêm
    assert GameHistory.prune(now)["baucua_games"] == 0
  end

  test "lần dọn kế tiếp lúc prune_hour giờ Việt Nam" do
    h = GameHistory.cfg().prune_hour
    # 20:00 UTC = 3:00 giờ Việt Nam → tới 4:00 còn 1 giờ (prune_hour 4)
    ms = GameHistory.ms_until_next(~U[2026-11-22 20:00:00Z])
    assert ms == (h - 3) * 3_600_000
    # 22:00 UTC = 5:00 → tới 4:00 hôm sau còn 23 giờ
    assert GameHistory.ms_until_next(~U[2026-11-22 22:00:00Z]) == (24 - 5 + h) * 3_600_000
  end
end
