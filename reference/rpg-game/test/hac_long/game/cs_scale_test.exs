defmodule HacLong.Game.CsScaleTest do
  # DECISIONS "Quái co giãn theo chuyển sinh người đánh": quái thường bản đồ thường mạnh theo CS người đánh; cuối game
  # (cấp 50) khớp quái vùng chuyển sinh cùng mức; đánh chung tổ đội: máu chung, chỉ số / thưởng riêng.
  use ExUnit.Case, async: false

  alias HacLong.Game.{Awaken, Commands, CsScale, Data, Engine}
  alias HacLong.{RealmLadder, World}
  alias HacLong.World.{Maps, MapServer}

  defp mon(lv, k, ks \\ Enum.to_list(1..10)),
    do: %{id: "x", name: "Quái", level: lv} |> CsScale.adjust(k, ks) |> Engine.make_monster(false)

  test "chưa chuyển sinh: quái giữ nguyên; càng nhiều chuyển sinh quái càng mạnh, thưởng càng nhiều" do
    spec = %{id: "x", name: "Quái", level: 20}
    assert CsScale.adjust(spec, 0) == spec

    ms = for k <- 0..10, do: mon(20, k)

    for {a, b} <- Enum.zip(ms, tl(ms)) do
      assert b.maxHp > a.maxHp and b.atk > a.atk and b.def > a.def and b.xp > a.xp
    end

    # cấp hiện không đổi
    assert Enum.all?(ms, &(&1.level == 20))
  end

  test "cấp 50: quái bản đồ thường bản CS k = quái vùng chuyển sinh k (cùng máu, công, thủ, kinh nghiệm)" do
    rr = RealmLadder.rules()

    for k <- [1, 5, 10] do
      n = mon(50, k)

      r =
        Engine.make_monster(
          %{
            id: "x",
            name: "Quái",
            level: 50,
            mult: RealmLadder.curve(k, :hp, rr),
            atk_mult: RealmLadder.curve(k, :atk, rr),
            xp_mult: RealmLadder.curve(k, :xp, rr)
          },
          false
        )

      assert {n.maxHp, n.atk, n.def, n.xp} == {r.maxHp, r.atk, r.def, r.xp}
    end
  end

  test "thang vùng co giãn theo server: mức CS dời theo thang (server lâu năm quái CS 1 mạnh như mức thang)" do
    base = mon(30, 1)
    shifted = mon(30, 1, [3, 4, 5, 6, 7, 8, 9, 10, 11, 12])
    assert shifted.maxHp > base.maxHp
    assert shifted.maxHp == mon(30, 3).maxHp
    # quá chuyển sinh 10: mức tiếp tục tăng
    assert mon(30, 12).maxHp > mon(30, 10).maxHp
  end

  describe "trên bản đồ" do
    setup do
      MapServer.clear_monsters("side_30")
      uid = System.unique_integer([:positive])
      on_exit(fn -> MapServer.leave("side_30", uid) end)
      %{uid: uid}
    end

    defp fight(uid, cs) do
      map = Maps.get("side_30")
      MapServer.clear_monsters("side_30")

      {x, y} =
        Enum.find(for(yy <- 1..14, xx <- 2..21, do: {xx, yy}), fn {a, b} ->
          Maps.walkable?(map, a, b) and Maps.walkable?(map, a + 1, b)
        end)

      kind = hd(map.spawns).monster
      MapServer.put_monster("side_30", kind, {x + 1, y})
      {_, p} = Commands.run(nil, %{"act" => "create", "name" => "Đi Bộ", "cls" => "dk"})
      p = %{p | level: 30, pos: %{map: "side_30", x: x, y: y}} |> Map.put(:rebirths, cs)
      World.enter(p, uid)
      {%{ok: true}, f} = World.move(p, uid, "right")
      MapServer.leave("side_30", uid)
      {kind, f.battle.monster}
    end

    test "người CS 5 gặp bản quái mạnh hơn người thường, cấp hiện như nhau", %{uid: uid} do
      {kind, m0} = fight(uid, 0)
      {^kind, m5} = fight(uid, 5)
      assert m0.level == Data.side_monster(kind).level and m5.level == m0.level
      assert m5.maxHp > m0.maxHp * 2 and m5.atk > m0.atk and m5.xp > m0.xp
      assert m5[:cs_level] == 5.0 and m0[:cs_level] == nil
    end
  end

  test "đánh chung: người mạnh hơn vào sau thì máu chung nâng lên tới máu bản của người đó; người yếu vào sau không kéo xuống" do
    weak = mon(30, 0)
    strong = mon(30, 10)
    pool = Awaken.join(nil, 1, weak)
    assert pool.max == weak.maxHp
    pool = Awaken.join(pool, 2, strong)
    assert pool.max == strong.maxHp and pool.hp == strong.maxHp

    # người mạnh mở trận, người yếu vào: giữ máu của người mạnh
    p2 = Awaken.join(Awaken.join(nil, 1, strong), 2, weak)
    assert p2.max == strong.maxHp
  end
end
