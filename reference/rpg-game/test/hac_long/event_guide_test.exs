defmodule HacLong.EventGuideTest do
  # DECISIONS "Menu Sự kiện: hướng dẫn": mỗi sự kiện trong lịch có hướng dẫn, số lấy từ dữ liệu game
  use HacLong.DataCase, async: false

  alias HacLong.{DropRates, EventGuide}
  alias HacLong.Game.Data

  test "mọi sự kiện thường có hướng dẫn (khi nào, cách chơi, thưởng)" do
    for id <-
          ~w(ds bc cc cs invasion world_boss blood_moon raid_red_dragon raid_white_wizard lion giao_thua) do
      g = EventGuide.guide(id)
      assert g && g.title != "" and length(g.lines) >= 2, id
    end

    assert EventGuide.guide("khong_co") == nil
    assert EventGuide.guide("raid_khong_co") == nil
  end

  test "số theo dữ liệu: giá vé, cấp, tỉ lệ rơi đang dùng; thứ của Công Thành Chiến" do
    ds = Data.rules().devil_square
    text = Enum.join(EventGuide.guide("ds").lines, " ")
    assert text =~ "cấp #{ds.min_level}+"
    assert text =~ "20.000 vàng"
    assert Enum.join(EventGuide.guide("cs").lines, " ") =~ "Thứ Bảy"

    :persistent_term.erase({DropRates, :overrides})
    {:ok, _} = DropRates.set(%{"rates" => %{"ds_ticket" => 0.25}})
    assert Enum.join(EventGuide.guide("ds").lines, " ") =~ "(25%)"
    :persistent_term.erase({DropRates, :overrides})
  end

  test "lịch có mã sự kiện và đánh dấu có hướng dẫn; có cả hai đợt xâm lăng" do
    ev = HacLong.AdminTools.events()
    ids = Enum.map(ev, & &1.id)
    assert "ds" in ids and "raid_red_dragon" in ids and "raid_white_wizard" in ids
    assert Enum.all?(ev, &(&1.guide == (EventGuide.guide(&1.id) != nil)))
  end

  # DECISIONS "Lịch sự kiện: giờ đóng": đang mở thì có `until` (giờ đóng), hết giờ thì thôi
  test "sự kiện đang mở có giờ đóng (until), đóng rồi thì không" do
    w = HacLong.Game.BloodCastle.open_now()
    bc = Enum.find(HacLong.AdminTools.events(), &(&1.id == "bc"))
    assert bc.state =~ "đang mở" and bc.until == w.closes_at

    :persistent_term.erase({HacLong.Game.BloodCastle, :forced})
    bc = Enum.find(HacLong.AdminTools.events(), &(&1.id == "bc"))
    if HacLong.Game.BloodCastle.window() == nil, do: assert(bc.until == nil and bc.state == "")
  end
end
