defmodule HacLong.Game.EventScaleTest do
  @moduledoc "Quái sự kiện mạnh theo mốc chuyển sinh của phòng / tổ đội (`RULES.event_scale`, `Engine.scale_event/2`)."
  use ExUnit.Case, async: true

  alias HacLong.Game.{Data, DevilSquare, Engine}

  @r Data.rules().event_scale

  defp hero do
    {:ok, p} = Engine.new_player("Sk", "dk")

    # số lần chuyển sinh của người đánh không còn ảnh hưởng: chỉ mốc truyền vào
    p = Map.merge(p, %{level: 50, rebirths: 7})
    q = DevilSquare.battle_monster(%{kind: "ghoul", name: "Ma Cà Rồng", level: 48, elite: false})
    {%{ok: true}, p} = Engine.start_with_monster(p, 0, q)
    p
  end

  test "chưa chuyển sinh: giữ nguyên; k lần: máu / thủ / công / thưởng nhân theo RULES" do
    base = hero()
    assert Engine.scale_event(base, 0) == base

    m0 = base.battle.monster
    m = Engine.scale_event(hero(), 5).battle.monster
    assert m.maxHp == round(m0.maxHp * (1 + 5 * @r.hp_per_rebirth))
    assert m.hp == m.maxHp
    assert m.def == round(m0.def * (1 + 5 * @r.hp_per_rebirth))
    assert m.atk == round(m0.atk * (1 + 5 * @r.atk_per_rebirth))
    assert m.xp == round(m0.xp * (1 + 5 * @r.reward_per_rebirth))
  end

  # DECISIONS "Sự kiện khó theo CS thật": quá mốc 10 vẫn mạnh thêm (có trần after_max), dừng ở event_scale.max_k
  test "quá mốc 10 vẫn mạnh thêm, có trần" do
    m10 = Engine.scale_event(hero(), 10).battle.monster
    m45 = Engine.scale_event(hero(), 45).battle.monster
    m100 = Engine.scale_event(hero(), 100).battle.monster
    m200 = Engine.scale_event(hero(), 200).battle.monster
    assert m45.maxHp > m10.maxHp and m45.atk > m10.atk
    assert m100.maxHp == m200.maxHp
    {xh, _, _} = Engine.event_after(100)
    assert xh == HacLong.Game.Data.rules().event_scale.after_max.hp
    assert Engine.event_after(10) == {1, 1, 1}
  end
end
