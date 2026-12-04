defmodule HacLong.Game.AchievementsTest do
  use ExUnit.Case, async: true

  alias HacLong.Game.{Achievements, Engine}

  defp player do
    {:ok, p} = Engine.new_player("Thử", "mg")
    p
  end

  test "đủ điều kiện thì nhận thành tựu, mỗi cái một lần" do
    p = player()
    assert {^p, nil} = Achievements.check(p)

    {p, msg} = Achievements.check(%{p | kills: 100})
    assert p.achievements == ["hunter"]
    assert msg == "🏅 Thành tựu mới: Thợ Săn. Danh hiệu mới: Thợ Săn (chọn ở tab Nhân vật)."

    assert {^p, nil} = Achievements.check(p)

    {p, _} = Achievements.check(%{p | inv: %{"fish_gold" => 1}})
    assert "golden_fish" in p.achievements
  end

  test "chọn danh hiệu đã đạt" do
    {p, _} = Achievements.check(%{player() | kills: 100})

    assert {%{ok: false, msg: "Bạn chưa đạt thành tựu \"Đồ Tể\"."}, _} =
             Achievements.set_title(p, "slayer")

    assert {%{ok: false}, _} = Achievements.set_title(p, "khong_co")
    {%{ok: true, msg: "Danh hiệu: Thợ Săn."}, p} = Achievements.set_title(p, "hunter")
    assert Achievements.title_name(p.title) == "Thợ Săn"
    {%{ok: true}, p} = Achievements.set_title(p, nil)
    assert p.title == nil
  end

  test "tiến độ gửi cho client" do
    v = Achievements.view(%{player() | kills: 250})
    assert %{id: "slayer", done: false, have: 250} = Enum.find(v, &(&1.id == "slayer"))
    assert Enum.find(Achievements.all(), &(&1.id == "level_max")).goal == Engine.max_level()
  end

  # DECISIONS "Thành tựu gọn lại": thành tựu đã bỏ không còn; nạp nhân vật cũ thì bỏ id cũ, danh hiệu cũ về nil
  test "thành tựu đã bỏ: không còn, nhân vật cũ nạp lại bỏ id / danh hiệu không còn" do
    ids = Enum.map(Achievements.all(), & &1.id)

    for gone <-
          ~w(first_blood level_10 level_25 first_boss rich forged fisher daily_10 pet_skill dragon stubborn boss_wolf),
        do: refute(gone in ids, gone)

    {p, _} = Achievements.check(%{player() | kills: 5, level: 30, gold: 50_000, deaths: 20})
    assert p.achievements == []
    assert Achievements.known(["first_blood", "hunter", "boss_wolf"]) == ["hunter"]
    assert Achievements.known_title("boss_wolf") == nil
    assert Achievements.known_title("hunter") == "hunter"
    assert Achievements.known_title(nil) == nil
  end
end
