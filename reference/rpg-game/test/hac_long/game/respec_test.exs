defmodule HacLong.Game.RespecTest do
  # DECISIONS "Chí mạng chủ yếu từ đồ": chí mạng theo Nhanh nhẹn có trần thấp; nhân vật cũ đặt lại điểm miễn phí một lần
  use ExUnit.Case, async: true

  alias HacLong.Game.{Commands, Data, Engine}

  defp hero(cls) do
    {_, p} = Commands.run(nil, %{"act" => "create", "name" => "Tay", "cls" => cls})
    p
  end

  test "Nhanh nhẹn chỉ cho chí mạng tới trần RULES.combat.crit.max, hệ số tới crit_mult.max" do
    c = Data.rules().combat
    p = hero("dk")
    agi = %{p | stats: %{p.stats | agi: 1000}}
    assert Engine.derived(agi).crit <= c.crit.max + 1.0e-9
    assert_in_delta Engine.derived(agi).critMult, c.crit_mult.max, 1.0e-9
    assert c.crit.max <= 0.1 and c.crit_mult.max <= 1.8
  end

  test "nhân vật mới không có lượt miễn phí; nhân vật cũ đặt lại một lần, giữ nguyên tổng điểm" do
    new = hero("dk")
    refute Engine.free_respec?(new)
    assert {%{ok: false}, _} = Commands.run(new, %{"act" => "respec"})

    base = Data.class("dk").base

    old =
      %{new | level: 60, points: 7, stats: %{base | agi: base.agi + 200, str: base.str + 50}}
      |> Map.put(:respec_v, 0)

    assert Engine.free_respec?(old)
    assert Engine.view(old).respecFree

    {r, p} = Commands.run(old, %{"act" => "respec"})
    assert r.ok
    assert p.stats == base
    assert p.points == 7 + 250
    refute Engine.free_respec?(p)
    assert {%{ok: false}, ^p} = Commands.run(p, %{"act" => "respec"})
  end
end
