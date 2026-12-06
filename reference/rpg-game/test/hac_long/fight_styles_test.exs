defmodule HacLong.FightStylesTest do
  @moduledoc "DECISIONS \"Kiểu đánh chung\": kiểu theo sự kiện, thông số quản trị chỉnh, trần máu kiểu phòng sự kiện."
  use ExUnit.Case, async: false

  alias HacLong.FightStyles

  setup do
    FightStyles.reset()
    on_exit(fn -> FightStyles.reset() end)
    :ok
  end

  test "mặc định: Tiên Tôn kiểu phòng sự kiện, lính Tiên nhân một mình, quái thường tổ đội; Cổ Long cố định" do
    assert FightStyles.style("tien_ton") == "room"
    assert FightStyles.style("tien_nhan") == "solo"
    assert FightStyles.style("map") == "party"
    assert FightStyles.event_of(%{tien: "dong", boss: true}) == "tien_ton"
    assert FightStyles.event_of(%{gold: true}) == "invasion"
    v = FightStyles.view()
    wb = Enum.find(v.events, &(&1.id == "world_boss"))
    assert Enum.map(wb.allowed, & &1.id) == ["world"]
    assert FightStyles.world().hp_cap == 2_000_000
  end

  test "đổi kiểu, thông số; kiểm giới hạn; kiểu không cho phép thì từ chối" do
    assert {:ok, _} =
             FightStyles.set(%{
               "events" => %{"tien_nhan" => "room"},
               "params" => %{"room.per_player" => "0,5", "world.hp_cap" => 900_000}
             })

    assert FightStyles.style("tien_nhan") == "room"
    assert FightStyles.get("room.per_player") == 0.5
    assert FightStyles.world().hp_cap == 900_000
    assert {:error, _} = FightStyles.set(%{"events" => %{"world_boss" => "solo"}})
    assert {:error, _} = FightStyles.set(%{"params" => %{"room.per_player" => 99}})
    assert {:error, _} = FightStyles.set(%{"params" => %{"khong_co" => 1}})
    FightStyles.reset()
    assert FightStyles.style("tien_nhan") == "solo"
  end

  test "kiểu phòng sự kiện: trần máu × máu gốc, quá số giây đầu thì không cộng" do
    before = %{max: 1000, hp: 800, joined: MapSet.new([1])}
    big = %{max: 9000, hp: 8800, joined: MapSet.new([1, 2])}
    cap = FightStyles.get("room.cap_mult")
    r = FightStyles.room_cap(before, big, 1000, 0, 1)
    assert r.max == round(1000 * cap) and r.hp == 800 + (r.max - 1000)
    late = FightStyles.room_cap(before, big, 1000, 0, (FightStyles.get("room.grow_s") + 1) * 1000)
    assert late.max == 1000 and late.hp == 800 and MapSet.size(late.joined) == 2
  end

  test "sức Tiên nhân: mặc định giữ nguyên, quản trị nhân máu / công / thủ riêng lính và Tiên Tôn" do
    mon = %{hp: 1000, maxHp: 1000, atk: 200, def: 100}
    assert FightStyles.tien_scale(mon, true) == mon

    assert {:ok, _} =
             FightStyles.set(%{
               "params" => %{
                 "tien.boss_hp" => 3,
                 "tien.boss_atk" => "1,5",
                 "tien.soldier_def" => 0.5
               }
             })

    assert FightStyles.tien_scale(mon, true) == %{hp: 3000, maxHp: 3000, atk: 300, def: 100}
    assert FightStyles.tien_scale(mon, false) == %{hp: 1000, maxHp: 1000, atk: 200, def: 50}
    assert {:error, _} = FightStyles.set(%{"params" => %{"tien.boss_hp" => 50}})
  end

  test "sức quái sự kiện: mặc định giữ nguyên; quản trị nhân máu / công / thủ từng sự kiện, Cổ Long không nhân máu trận" do
    mon = %{hp: 900, maxHp: 1000, base_max: 1000, atk: 200, def: 100}
    p = %{battle: %{monster: mon}}
    assert FightStyles.tune_battle(p, "bc") == p
    assert FightStyles.tune_battle(%{battle: nil}, "bc") == %{battle: nil}
    ids = Enum.map(FightStyles.view().tune, & &1.id)
    assert "bc" in ids and "ds" in ids and "world_boss" in ids and "invasion" in ids

    assert {:ok, _} =
             FightStyles.set(%{
               "params" => %{"ev.bc.hp" => 2, "ev.bc.atk" => "1,5", "ev.bc.def" => 3}
             })

    assert FightStyles.tune("bc") == %{hp: 2, atk: 1.5, def: 3}
    assert FightStyles.tune("ds") == %{hp: 1, atk: 1, def: 1}
    t = FightStyles.tune_battle(p, "bc").battle.monster
    assert t == %{hp: 1800, maxHp: 2000, base_max: 2000, atk: 300, def: 300}
    assert FightStyles.tune_battle(p, "ds") == p
    assert {:error, _} = FightStyles.set(%{"params" => %{"ev.bc.hp" => 50}})

    assert {:ok, _} =
             FightStyles.set(%{"params" => %{"ev.world_boss.hp" => 5, "ev.world_boss.atk" => 2}})

    w = FightStyles.tune_battle(p, "world_boss", false).battle.monster
    assert w.maxHp == 1000 and w.atk == 400
  end
end
