defmodule HacLong.DropRatesTest do
  # DECISIONS "Quản trị: tỉ lệ rơi": quản trị đổi tỉ lệ rơi ngọc / đồ quý, chỗ rơi đọc số mới, lưu qua khởi động lại
  use HacLong.DataCase, async: false

  alias HacLong.DropRates
  alias HacLong.Game.{Data, Engine, Gear}

  setup do
    :persistent_term.erase({DropRates, :overrides})
    on_exit(fn -> :persistent_term.erase({DropRates, :overrides}) end)
  end

  test "mặc định đúng số trong dữ liệu; mục có tên món rơi" do
    l = DropRates.list()
    jm = Enum.find(l, &(&1.id == "jewel_monster"))
    assert jm.value == Data.jewels().monster_chance and not jm.changed
    assert jm.label =~ "Ngọc Ước Nguyện"
    assert Enum.find(l, &(&1.id == "kundun_mark")).label =~ "Dấu Ấn Kundun"
    assert Enum.find(l, &(&1.id == "bikip_boss")).label =~ "Bí Kíp"
    assert DropRates.rate("gear_boss", 0.123) == 0.123
  end

  test "đặt, kiểm số, bỏ mục bằng mặc định, về mặc định" do
    assert {:error, _} = DropRates.set(%{"rates" => %{"jewel_monster" => 1.5}})
    assert {:error, _} = DropRates.set(%{"rates" => %{"khong_co" => 0.1}})

    assert {:ok, o} =
             DropRates.set(%{
               "rates" => %{
                 "jewel_monster" => 0.05,
                 "gear_boss" => Data.rules().loot.gear_chance.boss
               }
             })

    assert o == %{"jewel_monster" => 0.05}
    assert DropRates.rate("jewel_monster", 0.015) == 0.05
    assert {:ok, %{}} = DropRates.set(%{"reset" => true})
  end

  test "chỗ rơi đọc số mới: ngọc 100%, chỉ một loại ngọc; đồ rơi, Excellent theo số mới" do
    {:ok, _} =
      DropRates.set(%{
        "rates" => %{
          "jewel_monster" => 1.0,
          "jw_jewel_bless" => 0,
          "jw_jewel_soul" => 0,
          "jw_jewel_chaos" => 0,
          "jw_jewel_life" => 5,
          "gear_normal" => 0.0,
          "exc_boss" => 1.0
        }
      })

    assert Enum.uniq(for _ <- 1..30, do: Engine.pick_jewel()) == ["jewel_life"]
    assert Gear.drop_chance(%{level: 20, boss: false}) == 0.0
    assert Gear.exc_chance(%{level: 20, boss: true}) == 1.0
  end

  test "lưu qua khởi động lại (dòng admin_log mới nhất)" do
    {:ok, qt} = HacLong.Accounts.register(%{"username" => "qt_drop", "password" => "password123"})

    HacLong.Admin.log!(
      qt,
      "drop_rates_state",
      nil,
      %{"rates" => %{"ds_ticket" => 0.2, "rac" => 1}},
      nil
    )

    :persistent_term.erase({DropRates, :overrides})
    assert DropRates.overrides() == %{"ds_ticket" => 0.2}
    assert HacLong.Game.DevilSquare.ticket_chance(%{level: 80}) == 0.2
  end
end
