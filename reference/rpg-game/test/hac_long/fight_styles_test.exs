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
    assert FightStyles.world().hp_cap == 400_000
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
end
