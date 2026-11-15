defmodule HacLong.Game.EventSimTest do
  # DECISIONS "Mô phỏng trùm sự kiện nhiều người": cơ chế mô phỏng (máu chung, Thức Tỉnh, vào trễ) — nhanh, chạy cùng mix test
  use ExUnit.Case, async: true

  alias HacLong.Game.{Data, EventSim}

  Code.require_file("scripts/pvp/build.exs")

  @hp Data.rules().awaken.bosses.bc.hp

  setup_all do
    %{weak: Max.tier("dk", 10, max: false) |> elem(0), strong: Max.build("dw", rebirths: 10)}
  end

  test "người thường đánh một mình: máu chung = máu gốc, không Thức Tỉnh, đánh tới khi xong", %{
    weak: w
  } do
    :rand.seed(:exsss, {1, 2, 3})
    r = EventSim.run([w], :bc)
    assert r.max == r.base and r.result in ["win", "lose", "timeout"] and r.rounds > 0
    assert [%{awakened: false, share: share}] = r.fighters
    assert r.result != "win" or share == 1.0
  end

  test "người mạnh + người thường: chỉ người mạnh Thức Tỉnh, máu chung cộng phần của người mạnh một lần",
       %{weak: w, strong: s} do
    :rand.seed(:exsss, {1, 2, 3})
    r = EventSim.run([w, s], :bc)
    assert r.max == round(r.base * @hp)
    assert [%{awakened: false}, %{awakened: true}] = r.fighters
    assert_in_delta Enum.sum(Enum.map(r.fighters, & &1.share)), 1.0, 0.001

    # hai người mạnh: cộng hai lần
    r2 = EventSim.run([s, s], :bc)
    assert r2.max == r2.base + 2 * round(r2.base * (@hp - 1))
  end

  test "vào trễ: người vào vòng sau chưa đánh ở các vòng đầu", %{weak: w, strong: s} do
    :rand.seed(:exsss, {1, 2, 3})
    r = EventSim.run([w, s], :bc, join: [0, 3])
    [a, b] = r.fighters
    assert a.turns >= b.turns + min(3, r.rounds)
  end

  test "mốc phòng: Kalima theo người chuyển sinh nhiều nhất, Thạch Long theo từng người" do
    assert EventSim.room_k(:kal, [%{rebirths: 2}, %{rebirths: 7}]) == 7
    assert EventSim.room_k(:secret, [%{rebirths: 2}]) == nil
  end
end
