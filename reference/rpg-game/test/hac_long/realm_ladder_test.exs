defmodule HacLong.RealmLadderTest do
  @moduledoc """
  Đường cong sức mạnh theo mức chuyển sinh (thang vùng co giãn đã bỏ, DECISIONS "Bỏ thang vùng, thay bằng quái thích
  ứng": mức = số lần chuyển sinh).
  """
  use ExUnit.Case, async: true

  alias HacLong.RealmLadder
  alias HacLong.Game.Data

  @r Data.rules().realms
  @l @r.ladder
  @base Enum.to_list(1..10)

  test "thang cố định: mức vùng r là r" do
    assert RealmLadder.ks() == @base
    assert RealmLadder.k(7) == 7
  end

  test "đường cong: tới mức 10 như vùng cũ, sau 10 dốc riêng" do
    for k <- [1, 5, 10] do
      assert_in_delta RealmLadder.curve(k, :hp), 1 + @r.mult_per_realm * k, 1.0e-9
      assert_in_delta RealmLadder.curve(k, :atk), 1 + @r.atk_mult_per_realm * k, 1.0e-9
    end

    assert_in_delta RealmLadder.curve(20, :hp),
                    1 + @r.mult_per_realm * 10 + @l.hp_after * 10,
                    1.0e-9
  end

  test "quái: thang gốc giữ nguyên; dời thang thì mạnh lên; người tụt hậu bị đánh nhẹ hơn" do
    # quái vùng 1 còn hệ số chuyển sinh (bản đồ sâu cũ; DECISIONS "Bỏ bản đồ chuyển sinh": bản đồ 1 nay là quái thường)
    spec = Data.side_monster("r1_fire_elemental_2")
    assert RealmLadder.adjust(spec, 1, 1, @base) == spec

    ks = [12 | Enum.to_list(13..21)]
    up = RealmLadder.adjust(spec, 1, 12, ks)
    assert up.mult > spec.mult and up.atk_mult > spec.atk_mult and up.level == spec.level + 110
    assert up.ladder == 12

    weak = RealmLadder.adjust(spec, 1, 1, ks)
    assert weak.mult == up.mult and weak.atk_mult < up.atk_mult

    lord = Data.side_monster("r1_hell_hound_2") || spec
    assert RealmLadder.adjust(lord, 1, 12, ks).mult >= up.mult * 0.9
  end
end
