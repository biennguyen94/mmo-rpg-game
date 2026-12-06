defmodule HacLong.Game.DailyTest do
  use ExUnit.Case, async: true

  alias HacLong.Game.{Commands, Daily}

  defp player(attrs \\ %{}) do
    {_, p} = Commands.run(nil, %{"act" => "create", "name" => "Chăm Chỉ", "cls" => "dk"})
    Map.merge(p, attrs)
  end

  test "ngày theo giờ Việt Nam; đếm giờ tới lúc có việc mới" do
    assert Daily.today(~U[2026-10-01 16:59:59Z]) == "2026-10-01"
    assert Daily.today(~U[2026-10-01 17:00:00Z]) == "2026-10-02"
    assert Daily.seconds_left(~U[2026-10-01 16:59:00Z]) == 60
  end

  test "mỗi ngày 4 việc cố định theo tên và ngày, ở bản đồ đúng tầm cấp; thưởng theo cấp người chơi" do
    p = Daily.ensure(player(), "2026-10-01")

    assert [%{kind: "kill"}, %{kind: "map"}, %{kind: "gather"}, %{kind: "fish"}] =
             p.daily.tasks

    hunts = Daily.hunt_maps(p)
    assert hunts != [] and Enum.all?(hunts, &(&1.lv <= 3))
    [kill, map, gather, _fish] = p.daily.tasks
    assert kill.map in Enum.map(hunts, & &1.id)
    assert kill.target in Enum.map(Enum.find(hunts, &(&1.id == kill.map)).mons, & &1.id)
    assert map.target == map.map and map.map in Enum.map(hunts, & &1.id)
    assert gather.target in ~w(herb ore)
    assert Enum.all?(p.daily.tasks, &(&1.progress == 0 and not &1.claimed))
    assert Enum.all?(p.daily.tasks, &(&1.reward.gold > 0 and &1.reward.xp > 0))

    # cùng ngày thì giữ nguyên (kể cả tiến độ), ngày khác thì đổi
    p2 = Daily.on_kill(p, kill.target, nil, kill.map)
    assert Daily.ensure(p2, "2026-10-01") == p2
    assert Daily.ensure(p2, "2026-10-02").daily.date == "2026-10-02"
    assert Daily.generate(p, "2026-10-01") == p.daily.tasks

    # cấp 24: bản đồ cấp quái 16–26; cấp 70 (quá mọi bản đồ): vùng tự do
    mid = Daily.hunt_maps(player(%{level: 24}))
    assert mid != [] and Enum.all?(mid, &(&1.lv in 16..26 and not &1.free))
    high = player(%{level: 70})
    assert Enum.all?(Daily.hunt_maps(high), & &1.free)

    # thưởng theo cấp người chơi: cả 4 việc khoảng 1/3 kinh nghiệm một cấp
    for lv <- [10, 40, 70, 100] do
      q = player(%{level: lv})
      xp = q |> Daily.generate("2026-10-01") |> Enum.map(& &1.reward.xp) |> Enum.sum()
      ratio = xp / HacLong.Game.Engine.xp_to_next(lv, 0)
      assert ratio > 0.3 and ratio < 0.4, "cấp #{lv}: #{ratio}"
    end
  end

  test "làm đủ 4 việc: thưởng thêm ngọc, bình thuốc; từ cấp 50 thêm Cực Ấn; một lần mỗi ngày" do
    p = Daily.ensure(player(%{level: 55}), "2026-10-01")
    p = put_in(p.daily.tasks, Enum.map(p.daily.tasks, &%{&1 | progress: &1.count}))
    board = %{p | pos: %{map: "village", x: 14, y: 8}}
    items = Daily.bonus_items(board)
    assert [{jewel, 1} | _] = items
    assert jewel in ~w(jewel_bless jewel_soul jewel_life)
    assert Enum.any?(items, fn {id, n} -> String.starts_with?(id, "cuc_an_") and n == 2 end)

    {r3, b3} =
      Enum.reduce(0..2, {nil, board}, fn i, {_, b} ->
        Commands.run(b, %{"act" => "daily_claim", "i" => i})
      end)

    refute r3.msg =~ "🎁"
    {%{ok: true, msg: msg}, b4} = Commands.run(b3, %{"act" => "daily_claim", "i" => 3})
    assert msg =~ "🎁"
    assert b4.daily.bonus
    for {id, n} <- items, do: assert(Map.get(b4.inv, id, 0) >= n)

    # cấp thấp: không có Cực Ấn
    refute Enum.any?(Daily.bonus_items(Daily.ensure(player(), "2026-10-01")), fn {id, _} ->
             String.starts_with?(id, "cuc_an")
           end)
  end

  test "tiến độ, nhận thưởng một lần ở Bảng Tin" do
    p = Daily.ensure(player(), "2026-10-01")
    [kill, zone, gather, fish] = p.daily.tasks

    p = Enum.reduce(1..kill.count, p, fn _, p -> Daily.on_kill(p, kill.target, nil, zone.map) end)

    # hạ quái vừa tính cho việc "hạ loại quái" vừa tính cho việc "hạ quái ở bản đồ" (đúng bản đồ)
    assert Enum.at(p.daily.tasks, 1).progress == min(kill.count, zone.count)

    assert Enum.at(Daily.on_kill(p, "x", nil, "khac").daily.tasks, 1).progress ==
             min(kill.count, zone.count)

    p = Enum.reduce(1..20, p, fn _, p -> Daily.on_gather(p, gather.target) end)
    assert Enum.at(p.daily.tasks, 2).progress == gather.count
    assert Daily.ready?(p)

    # câu cá: cá thật mới tính, giày cũ thì không
    p = Enum.reduce(1..fish.count, p, fn _, p -> Daily.on_fish(p) end)
    assert Enum.at(p.daily.tasks, 3).progress == fish.count
    assert fish.reward.gold > 0

    board = %{p | pos: %{map: "village", x: 14, y: 8}}
    far = %{p | pos: %{map: "village", x: 12, y: 15}}

    assert {%{ok: false, msg: "Hãy đến gặp Bảng Tin ở Làng."}, _} =
             Commands.run(far, %{"act" => "daily_claim", "i" => 0})

    {%{ok: true}, claimed} = Commands.run(board, %{"act" => "daily_claim", "i" => 0})
    assert claimed.gold == p.gold + kill.reward.gold
    assert claimed.daily_done == 1

    assert {%{ok: false, msg: "Đã nhận thưởng rồi."}, _} =
             Commands.run(claimed, %{"act" => "daily_claim", "i" => 0})

    assert {%{ok: false, msg: "Chưa làm xong."}, _} =
             Commands.run(
               %{
                 board
                 | daily: %{board.daily | tasks: [%{kill | progress: 0} | tl(board.daily.tasks)]}
               },
               %{"act" => "daily_claim", "i" => 0}
             )

    assert {%{ok: false}, _} = Commands.run(board, %{"act" => "daily_claim", "i" => 7})
    assert {%{ok: false}, _} = Commands.run(board, %{"act" => "daily_claim", "i" => "x"})
  end

  test "câu được cá thì tính việc hằng ngày, vớt giày cũ thì không" do
    p = Daily.ensure(player(), HacLong.Game.Daily.today(DateTime.utc_now()))
    fish = Enum.find(p.daily.tasks, &(&1.kind == "fish"))
    assert fish.progress == 0
    {%{ok: true}, p1} = HacLong.Game.Fishing.land(p, "fish_small")
    assert Enum.find(p1.daily.tasks, &(&1.kind == "fish")).progress == 1
    {%{ok: true}, p2} = HacLong.Game.Fishing.land(p, "old_boot")
    assert Enum.find(p2.daily.tasks, &(&1.kind == "fish")).progress == 0
  end
end
