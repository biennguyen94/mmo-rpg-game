defmodule HacLong.EventHardTest do
  # DECISIONS "Sự kiện khó theo CS thật": phòng sự kiện chia mỗi 10 mốc sau CS 10, Cổ Long máu theo chuyển sinh người
  # vào + giáp sống tối thiểu, hệ số sức quái chung cho mọi sự kiện
  use ExUnit.Case, async: false

  alias HacLong.{FightStyles, WorldBoss}
  alias HacLong.Game.{Data, EventRooms}
  alias HacLong.ChaosCastle

  test "phòng sự kiện: CS 10–19, 20–29 … 90+ khác phòng, quái mốc cao nhất của khoảng (tối đa max_k)" do
    assert EventRooms.band(10) == EventRooms.band(19)
    refute EventRooms.band(19) == EventRooms.band(20)
    assert EventRooms.k(EventRooms.band(45)) == 49
    assert EventRooms.k(EventRooms.band(150)) == Data.rules().event_scale.max_k
    assert EventRooms.label(EventRooms.band(95)) == "CS 90+"
    assert EventRooms.label(EventRooms.band(33)) == "CS 30–39"

    # mỗi phòng Hỗn Chiến Thành có bản đồ riêng
    for b <- 0..(EventRooms.count() - 1),
        do: assert(HacLong.World.Maps.get(ChaosCastle.map_id(b)), "thiếu bản đồ phòng #{b}")
  end

  test "Cổ Long: người chuyển sinh nhiều vào cộng nhiều máu hơn; giáp: không xuống dưới sàn theo thời gian" do
    r = %{
      hp_per_fighter: 1000,
      hp_cap: 1_000_000,
      grow_minutes: 5,
      hp_per_cs: 0.05,
      min_minutes: 10
    }

    assert WorldBoss.grown(10_000, 10_000, true, 0, r, 0) == {11_000, 11_000}
    assert WorldBoss.grown(10_000, 10_000, true, 0, r, 40) == {13_000, 13_000}
    assert WorldBoss.grown(10_000, 10_000, false, 0, r, 40) == {10_000, 10_000}

    assert WorldBoss.floor_hp(100_000, 0, r) == 100_000
    assert WorldBoss.floor_hp(100_000, 5 * 60_000, r) == 50_000
    assert WorldBoss.floor_hp(100_000, 11 * 60_000, r) == 0
    assert WorldBoss.floor_hp(100_000, 0, %{r | min_minutes: 0}) == 0
  end

  test "hệ số sức quái chung (ev.all.*) nhân thêm cho từng sự kiện" do
    on_exit(fn -> FightStyles.reset() end)
    base = FightStyles.tune("ds")
    {:ok, _} = FightStyles.set(%{"params" => %{"ev.all.hp" => 2.0}})
    assert FightStyles.tune("ds").hp == base.hp * 2.0
    assert FightStyles.tune("all").hp == 2.0
  end
end
