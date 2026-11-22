defmodule HacLong.Bots.BrainForgeTest do
  # DECISIONS "Bot ép đồ, chuyển sinh": bot rèn đồ, ghép cánh, chuyển sinh như người thật
  use ExUnit.Case, async: true

  alias HacLong.Bots.Brain
  alias HacLong.Game.{Data, Engine, Gear}

  @f Data.rules().bots.forge

  defp player(attrs \\ %{}) do
    {:ok, p} = Engine.new_player("Bot", "dk")
    Map.merge(p, Map.merge(%{level: 30, gold: 10_000_000}, attrs))
  end

  defp up(p, id, n), do: Map.put(p, :upgrades, Map.put(p[:upgrades] || %{}, id, n))

  test "ép món đang mặc cấp thấp nhất bằng Ngọc Ước Nguyện ở Thợ Rèn; giữ lại vàng mua bình" do
    p = player(%{inv: %{"jewel_bless" => 1}})
    assert {"shop", %{"act" => "upgrade", "slot" => _}} = Brain.forge_job(p)
    # vàng không dư quá phần giữ lại: không ép
    assert Brain.forge_job(%{p | gold: @f.gold_keep_per_level * p.level}) == nil
    # không có ngọc: không ép
    assert Brain.forge_job(%{p | inv: %{}}) == nil
  end

  test "bước có thể hỏng (+7) chỉ ép khi dư Ngọc Tâm Linh và dư Ngọc Ước Nguyện để ép lại" do
    p = player()
    p = Enum.reduce(p.equip, p, fn {_s, id}, p -> if id, do: up(p, id, 6), else: p end)
    reserve = %{"jewel_bless" => @f.risk_reserve}
    assert Brain.forge_job(%{p | inv: Map.put(reserve, "jewel_soul", 1)}) == nil

    assert {"shop", %{"act" => "upgrade"}} =
             Brain.forge_job(%{p | inv: Map.put(reserve, "jewel_soul", 1 + @f.spare)})
  end

  test "chưa đủ dư Ngọc Ước Nguyện: giữ +6, không liều +7; món khác chưa +6 thì ép món đó" do
    p = player()
    p = Enum.reduce(p.equip, p, fn {_s, id}, p -> if id, do: up(p, id, 6), else: p end)
    inv = %{"jewel_bless" => @f.risk_reserve - 1, "jewel_soul" => 9}
    assert Brain.forge_job(%{p | inv: inv}) == nil

    # một món còn +3: ép món đó lên (luôn thành công)
    p = up(p, p.equip.armor, 3)

    assert {"shop", %{"act" => "upgrade", "slot" => "armor"}} =
             Brain.forge_job(%{p | inv: inv})
  end

  test "+10 / +11 ở Máy Hỗn Nguyên chỉ bot liều" do
    p =
      player(%{
        inv: %{"jewel_bless" => 9 + @f.risk_reserve, "jewel_soul" => 9, "jewel_chaos" => 9}
      })

    p = Enum.reduce(p.equip, p, fn {_s, id}, p -> if id, do: up(p, id, 9), else: p end)
    assert Brain.forge_job(p, %{seed: 1}) == nil

    assert {"chaos", %{"act" => "chaos_upgrade"}} =
             Brain.forge_job(p, %{seed: @f.daring_every})
  end

  test "Ngọc Sinh Mệnh thêm dòng cho vũ khí" do
    p = player(%{inv: %{"jewel_life" => 1}})
    assert {"shop", %{"act" => "life", "slot" => "weapon"}} = Brain.forge_job(p)
  end

  test "chưa có cánh: ép món trong túi tới +5 rồi ghép cánh cấp 1" do
    p = player(%{inv: %{"jewel_chaos" => 1, "jewel_bless" => 1}})
    p = p |> Gear.add(%{Gear.new("item_8_33") | uid: "#SAC"}) |> elem(0)
    # món đang mặc không ép được nữa (đã +11) để bot làm cánh
    p = Enum.reduce(p.equip, p, fn {_s, id}, p -> if id, do: up(p, id, 11), else: p end)
    assert {"shop", %{"act" => "upgrade", "id" => "#SAC"}} = Brain.forge_job(p)

    p = up(p, "#SAC", 5)

    assert {"chaos", %{"act" => "chaos", "id" => "wing1", "gear" => "#SAC"}} =
             Brain.forge_job(p)
  end

  test "cánh đủ cấp: tháo ra rồi ghép lên cấp (trước cả bước mặc đồ)" do
    mats = %{"jewel_bless" => 5, "jewel_soul" => 5, "jewel_chaos" => 2}
    p = player(%{inv: mats})
    p = Enum.reduce(p.equip, p, fn {_s, id}, p -> if id, do: up(p, id, 11), else: p end)
    {p, _} = Gear.add(p, %{Gear.new("wing_dk_1") | uid: "#W1"})
    {%{ok: true}, p} = Engine.equip(p, "#W1")

    # cánh ép tới +9 ở Thợ Rèn trước (cấp thấp nhất được ép trước), +10 chỉ bot liều
    p = up(p, "#W1", 9)
    assert {nil, %{"act" => "unequip", "slot" => "wing"}} = Brain.forge_job(p)

    {_, p} = Engine.unequip(p, "wing")
    # đứng cạnh Lão Hỗn Nguyên ở Làng
    %{at: {x, y}} = Enum.find(HacLong.World.Maps.get("village").npcs, &(&1.role == "chaos"))
    p = Map.put(p, :pos, %{map: "village", x: x, y: y + 1})

    assert %{"act" => "chaos", "id" => "wing2", "gear" => "#W1"} = Brain.decide(p, nil)
  end

  test "chuyển sinh: cấp tối đa; lần sau cần hạ chúa tể thì tới phòng trùm có chúa tể đó" do
    max = Data.rules().character.max_level
    p = player(%{level: max, inv: %{"potion_l" => 20, "mana_l" => 20}})
    p = %{p | hp: Engine.derived(p).maxHp}
    assert Brain.rebirth_ready?(p)
    refute Brain.rebirth_ready?(%{p | level: max - 1})

    # DECISIONS "Bỏ bản đồ chuyển sinh": chúa tể ở phòng trùm vùng chính
    q =
      p
      |> Map.put(:rebirths, 1)
      |> Map.put(:stats, %{str: 30_000, agi: 5_000, vit: 30_000, ene: 100})

    refute Brain.rebirth_ready?(q)
    assert Brain.realm_target(q) == HacLong.Game.CsScale.lord_room(1)
    assert Brain.realm_target(Map.put(player(), :rebirths, 1)) == nil

    # đứng cạnh Trưởng Làng thì gửi lệnh chuyển sinh
    %{at: {x, y}} = Enum.find(HacLong.World.Maps.get("village").npcs, &(&1.role == "quests"))

    assert %{"act" => "rebirth"} =
             Brain.decide(Map.put(p, :pos, %{map: "village", x: x, y: y + 1}), nil)
  end

  # DECISIONS "Bot pha Excellent"
  test "pha Excellent cho món đang mặc ép từ +5 khi đủ ngọc, giữ Ngọc Hỗn Nguyên cho cánh kế tiếp; tính dòng Excellent khi so đồ" do
    p = player(%{level: 50, inv: %{"jewel_chaos" => 1, "jewel_life" => 2}})
    w = p.equip.weapon
    p = up(p, w, 7)
    # chưa có cánh: Ngọc Hỗn Nguyên để dành ghép cánh
    p0 = Map.put(p, :life_free, true)
    refute match?({"chaos", %{"act" => "unequip"}}, Brain.forge_job(p0))
    refute match?({"chaos", %{"id" => "add_exc"}}, Brain.forge_job(p0))

    full = HacLong.Game.Gear.max_opt()
    rich = %{p | inv: %{"jewel_chaos" => 20, "jewel_life" => 2}}
    wing = %{uid: "#WX1", base: "wing_dk_3", bonus: %{}, rarity: 0}
    rich = %{rich | gear: [wing | rich.gear], equip: Map.put(rich.equip, :wing, "#WX1")}

    # mọi món đã đủ dòng cộng thêm (Ngọc Sinh Mệnh đi trước, DECISIONS "Bot nâng đồ đủ kiểu")
    rich = %{rich | gear: Enum.map(rich.gear, &Map.put(&1, :opt, full))}
    # máy chỉ nhận món trong túi: tháo ra trước (pha ở `line_combine/2`)
    assert {"chaos", %{"act" => "unequip", "slot" => _}} = Brain.forge_job(rich)

    base = %{atk: 100, opt: 0}

    assert Brain.power(Map.put(base, :exc, ["atk_pct", "crit"])) >
             Brain.power(Map.put(base, :opt, 2))
  end

  # DECISIONS "Bot nâng đồ đủ kiểu"
  test "Ngọc Sinh Mệnh cho mọi món đang mặc; Pha May mắn; làm Ngọc Hỗn Nguyên; rèn đồ; May mắn tính khi so đồ" do
    full = HacLong.Game.Gear.max_opt()
    p = player(%{level: 50, inv: %{"jewel_life" => 1}})
    keep = [p.equip.weapon, p.equip.armor]
    p = %{p | gear: Enum.map(p.gear, &if(&1.uid in keep, do: Map.put(&1, :opt, full), else: &1))}
    assert {"shop", %{"act" => "life", "slot" => slot}} = Brain.life_job(p)
    refute slot in ["weapon", "armor"]

    wing = %{uid: "#WX2", base: "wing_dk_3", bonus: %{}, rarity: 0}

    q = %{
      p
      | gear: [wing | p.gear],
        equip: Map.put(p.equip, :wing, "#WX2"),
        inv: %{"jewel_chaos" => 1, "jewel_bless" => 3}
    }

    q = up(q, p.equip.weapon, 3)

    # máy chỉ nhận món trong túi: bot tháo món đang mặc ra trước (ở Lão Hỗn Nguyên), pha ở `line_combine/2`
    assert {"chaos", %{"act" => "unequip", "slot" => "weapon"}} = Brain.luck_job(q, 10_000_000)
    assert Brain.luck_job(%{q | inv: %{"jewel_bless" => 3}}, 10_000_000) == nil

    assert {"chaos", %{"id" => "make_chaos"}} =
             Brain.make_chaos_job(
               %{p | inv: %{"ore_rare" => 10, "dragon_scale" => 1}},
               10_000_000
             )

    assert Brain.make_chaos_job(%{p | inv: %{"ore_rare" => 9, "dragon_scale" => 1}}, 10_000_000) ==
             nil

    assert {"shop", %{"act" => "smith", "slot" => "weapon"}} =
             Brain.smith_job(%{p | inv: %{"ore" => 6, "ore_rare" => 2}}, 10_000_000)

    # có Vảy Cổ Long: giữ 10 Mithril làm ngọc, không rèn vũ khí bằng Mithril
    assert Brain.smith_job(
             %{p | inv: %{"ore" => 6, "ore_rare" => 2, "dragon_scale" => 1}},
             10_000_000
           ) == nil

    assert Brain.power(%{atk: 100, luck: true}) > Brain.power(%{atk: 100})
  end

  # bot đứng ở Lão Hỗn Nguyên cả ngày (anh báo 2026-11-22): bot gửi món đang mặc vào máy, server từ chối mãi
  test "pha Excellent / May mắn: tháo món ra, pha ở máy (server nhận), xong thì mặc lại" do
    p = player(%{level: 50})
    wing = %{uid: "#WX9", base: "wing_dk_3", bonus: %{}, rarity: 0}
    w = p.equip.weapon

    p =
      %{p | gear: [wing | p.gear], equip: Map.put(p.equip, :wing, "#WX9"), gold: 10_000_000}
      |> Map.put(:inv, %{"jewel_chaos" => 3, "jewel_life" => 6})
      |> up(w, 7)

    assert {"chaos", %{"act" => "unequip", "slot" => slot}} = Brain.exc_job(p, 10_000_000)
    {_, p2} = Engine.unequip(p, slot)
    refute Gear.equipped?(p2, w)

    assert {"chaos", %{"act" => "chaos", "id" => "add_exc", "gear" => ^w}} =
             Brain.line_combine(p2, 10_000_000)

    # đúng luồng server: máy nhận món trong túi (trước đây trả "Tháo … ra trước đã")
    {res, p3} = HacLong.Game.Chaos.combine(p2, "add_exc", w)
    assert res.ok, res[:msg]
    assert p3.inv["jewel_chaos"] == 2

    # hết nguyên liệu: không pha nữa → bước mặc đồ mặc lại
    p4 = %{p3 | inv: %{}}
    assert Brain.line_combine(p4, 10_000_000) == nil
  end

  # 6 bot vẫn đứng ở Lão Hỗn Nguyên (anh báo 2026-11-22): cầm 2 vũ khí, vũ khí tay trái ở ô khiên; bot tháo ra để pha
  # dòng nhưng bước pha chỉ xét ô vũ khí (đang có đồ) nên không pha, bước mặc đồ mặc lại tay trái, rồi lại tháo… mãi
  test "cầm 2 vũ khí: vũ khí tay trái tháo ra thì pha được (không vòng tháo / mặc); nghỉ rèn thì không rèn" do
    p = player(%{level: 50})
    wing = %{uid: "#WX8", base: "wing_dk_3", bonus: %{}, rarity: 0}
    left = %{uid: "#L1", base: p.gear |> hd() |> Map.get(:base), bonus: %{}, rarity: 0}
    true = Engine.dual_class?(p.cls)

    p =
      %{p | gear: [wing, left | p.gear], gold: 10_000_000}
      |> Map.put(:equip, Map.merge(p.equip, %{wing: "#WX8", shield: "#L1"}))
      |> Map.put(:inv, %{"jewel_chaos" => 3, "jewel_life" => 6})
      |> up(p.equip.weapon, 7)
      |> up("#L1", 7)

    # tháo lần lượt: vũ khí tay phải trước (ô đáng giá), rồi tay trái
    {_, p} = Engine.unequip(p, "weapon")

    {_, p} =
      Engine.equip(
        p,
        Enum.find(
          p.gear,
          &(&1.uid != "#L1" and &1.uid != "#WX8" and not Gear.equipped?(p, &1.uid))
        ).uid,
        nil
      )

    {_, p1} = Engine.unequip(p, "shield")
    refute Gear.equipped?(p1, "#L1")
    assert {"chaos", %{"act" => "chaos", "gear" => "#L1"}} = Brain.line_combine(p1, 10_000_000)

    # đang nghỉ rèn: không pha / ép, bước mặc đồ mặc lại tay trái
    refute match?({"chaos", _}, Brain.decide(p1, nil, %{no_forge: true}))
    assert Brain.forging?(p1)
  end
end
