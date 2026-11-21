defmodule HacLong.Game.EventSimTest do
  # DECISIONS "Mô phỏng trùm sự kiện nhiều người": cơ chế mô phỏng (máu chung, Thức Tỉnh, vào trễ) — nhanh, chạy cùng mix test
  use ExUnit.Case, async: true

  alias HacLong.Game.{Data, EventSim}

  Code.require_file("scripts/pvp/build.exs")

  @pp Data.rules().awaken.bosses.bc[:per_player] || Data.rules().awaken.per_player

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

  test "máu chung: người vào sau cộng phần mỗi người; người mạnh thêm phần Thức Tỉnh của mình; chỉ người mạnh Thức Tỉnh",
       %{weak: w, strong: s} do
    :rand.seed(:exsss, {1, 2, 3})
    # hai người thường: máu gốc + phần người thứ hai
    r0 = EventSim.run([w, w], :bc)
    assert r0.max == r0.base + round(r0.base * @pp)

    r = EventSim.run([w, s], :bc)
    assert r.base == r0.base and r.max > r0.max
    assert [%{awakened: false}, %{awakened: true}] = r.fighters
    assert_in_delta Enum.sum(Enum.map(r.fighters, & &1.share)), 1.0, 0.001

    # hai người mạnh: mỗi người một phần Thức Tỉnh
    r2 = EventSim.run([s, s], :bc)
    assert r2.max > r.max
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
