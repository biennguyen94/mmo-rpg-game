defmodule HacLong.BotsToggleTest do
  # DECISIONS "Bật / tắt bot" (anh yêu cầu 2026-11-22)
  use HacLong.DataCase, async: false

  alias HacLong.Bots

  setup do
    on_exit(fn -> :persistent_term.put({Bots, :on}, true) end)
  end

  test "tắt / bật bot; trạng thái đọc lại từ admin_log (giữ qua khởi động lại server)" do
    {:ok, qt} = HacLong.Accounts.register(%{"username" => "qt_bots", "password" => "password123"})
    assert Bots.set(false) == 0
    refute Bots.on?()
    assert Bots.running() == 0

    # như sau khởi động lại: quên bộ đệm, đọc dòng admin_log op bots_on mới nhất
    HacLong.Admin.log!(qt, "bots_on", nil, %{"on" => false}, nil)
    :persistent_term.erase({Bots, :on})
    refute Bots.on?()

    HacLong.Admin.log!(qt, "bots_on", nil, %{"on" => true}, nil)
    :persistent_term.erase({Bots, :on})
    assert Bots.on?()
  end
end
