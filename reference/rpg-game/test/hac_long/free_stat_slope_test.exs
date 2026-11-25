defmodule HacLong.FreeStatSlopeTest do
  # DECISIONS "Cấp tối đa 100: quái vùng tự do": hệ số quản trị chỉnh, không giới hạn, giữ qua khởi động lại server
  use HacLong.DataCase, async: false

  alias HacLong.Game.{CsScale, Engine}

  setup do
    on_exit(fn -> :persistent_term.erase({CsScale, :free_stat_slope}) end)
  end

  test "mặc định ×1: quái vùng tự do cấp L tính chỉ số ở đúng cấp L" do
    :persistent_term.erase({CsScale, :free_stat_slope})
    assert CsScale.free_stat_slope() == CsScale.default_free_stat_slope()
    assert CsScale.free_stat_level(100) == 100
    assert CsScale.free_stats(%{level: 100}) == %{level: 100}
  end

  test "đặt hệ số bất kỳ (nhỏ hơn 1, 0, âm, lớn hơn 1): cấp tính chỉ số đổi theo, kinh nghiệm theo cấp hiện" do
    from = Map.get(CsScale.rules(), :free_stat_from, 50)
    CsScale.set_free_stat_slope(0.3)
    assert CsScale.free_stat_level(100) == round(from + 0.3 * (100 - from))
    assert CsScale.free_stat_level(from) == from

    spec = CsScale.free_stats(%{id: "x", name: "Quái", level: 100, xp_mult: 1.0})
    assert spec.stat_level == round(from + 0.3 * (100 - from)) and spec.xp_level == 100

    # máu theo cấp tính chỉ số, kinh nghiệm theo cấp hiện
    full = Engine.make_monster(%{id: "x", name: "Quái", level: 100, xp_mult: 1.0}, false)
    soft = Engine.make_monster(spec, false)
    assert soft.maxHp < full.maxHp and soft.xp == full.xp and soft.level == 100

    CsScale.set_free_stat_slope(0)
    assert CsScale.free_stat_level(100) == from
    CsScale.set_free_stat_slope(-5)
    assert CsScale.free_stat_level(100) == 1
    CsScale.set_free_stat_slope(2)
    assert CsScale.free_stat_level(100) == from + 2 * (100 - from)
  end

  test "đọc từ chữ quản trị nhập; đọc lại từ admin_log sau khi khởi động lại" do
    assert CsScale.parse_slope("0,35") == 0.35 and CsScale.parse_slope(" -1.5 ") == -1.5
    assert CsScale.parse_slope("abc") == nil and CsScale.parse_slope(nil) == nil

    {:ok, qt} =
      HacLong.Accounts.register(%{"username" => "qt_slope", "password" => "password123"})

    HacLong.Admin.log!(qt, "free_stat_slope", nil, %{"slope" => "0,4"}, nil)
    :persistent_term.erase({CsScale, :free_stat_slope})
    assert CsScale.free_stat_slope() == 0.4

    HacLong.Admin.log!(qt, "free_stat_slope", nil, %{"slope" => 3}, nil)
    :persistent_term.erase({CsScale, :free_stat_slope})
    assert CsScale.free_stat_slope() == 3.0
  end
end
