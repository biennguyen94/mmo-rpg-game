defmodule HacLong.Game.QuickFightTest do
  @moduledoc "DECISIONS \"Đánh nhanh theo combo\": combo danh sách ưu tiên, bước once, uống bình, rời trận khi xong."
  use ExUnit.Case, async: true

  alias HacLong.Game.{Commands, Engine, QuickFight, Rng}

  setup do
    on_exit(&Rng.clear/0)
    :ok
  end

  defp player do
    {_, p} = Commands.run(nil, %{"act" => "create", "name" => "Qf", "cls" => "dk"})
    p = %{p | level: 40, stats: %{str: 200, agi: 60, vit: 150, ene: 30}}
    d = Engine.derived(p)
    p |> Map.put(:hp, d.maxHp) |> Map.put(:mp, d.maxMp)
  end

  defp fight(p) do
    spec = %{id: "t_q", name: "Quái thử", level: 20, element: "earth", mult: 30, atk_mult: 0.1}
    {_, p} = Engine.start_side_encounter(p, spec, "Thử", "forest")
    p
  end

  defp skills(p), do: Enum.map(Engine.skills(p), & &1.id)

  test "lưu combo: chỉ đòn thường / kỹ năng đang mang, tối đa max_steps; bật / tắt lưu trong auto_cfg" do
    p = player()
    [k | _] = skills(p)

    {%{ok: true}, p} =
      QuickFight.set_combo(p, [%{"id" => k, "once" => true}, %{"id" => "attack"}])

    assert QuickFight.combo(p) == [
             %{"id" => k, "once" => true},
             %{"id" => "attack", "once" => false}
           ]

    assert {%{ok: false}, _} = QuickFight.set_combo(p, [%{"id" => "khong_co"}])
    too_many = for _ <- 1..(QuickFight.max_steps() + 1), do: %{"id" => "attack"}
    assert {%{ok: false}, _} = QuickFight.set_combo(p, too_many)

    refute QuickFight.on?(p)
    {_, p} = QuickFight.toggle(p, true)
    assert QuickFight.on?(p) and p.auto_cfg["combo"] != nil
  end

  test "chỉ chạy khi bật, đang trận với quái, chưa bấm Đánh tay, không bật Tự đánh" do
    p = player()
    {_, on} = QuickFight.toggle(p, true)
    refute QuickFight.active?(on)
    b = fight(on)
    assert QuickFight.active?(b)
    {_, m} = QuickFight.manual(b)
    refute QuickFight.active?(m)
    refute QuickFight.active?(Map.put(b, :auto, %{}))
    {_, off} = QuickFight.toggle(b, false)
    refute QuickFight.active?(off)
  end

  test "đấu trường (bản sao, arena) cũng tự đánh lượt; bản sao đồ sát (arena false) không qua nhánh này" do
    {_, p} = QuickFight.toggle(player(), true)
    b = fight(p)
    arena = put_in(b.battle.monster, Map.merge(b.battle.monster, %{pvp: 7, arena: true}))
    assert QuickFight.active?(arena)
    copy = put_in(b.battle.monster, Map.merge(b.battle.monster, %{pvp: 7, arena: false}))
    refute QuickFight.active?(copy)
  end

  test "danh sách ưu tiên: bước đầu dùng được; hồi chiêu thì sang bước sau; trận xong thì rời" do
    p = player()
    [k1, k2 | _] = skills(p)
    {_, p} = QuickFight.set_combo(p, [%{"id" => k1}, %{"id" => k2}, %{"id" => "attack"}])
    {_, p} = QuickFight.toggle(p, true)
    b = fight(p)
    assert QuickFight.decide(b) == %{"act" => "skill", "skill" => k1}

    Rng.put_sequence([0.5])
    {_, b2} = Engine.act(b, "skill", k1)

    if Engine.cooldown(b2, k1) > 0,
      do: assert(QuickFight.decide(b2) == %{"act" => "skill", "skill" => k2})

    assert QuickFight.decide(put_in(b.battle.over, true)) == %{"act" => "leave"}
  end

  test "bước once bỏ qua khi hiệu ứng buff còn; máu thấp thì uống bình" do
    p = player()
    buff = Enum.find(Engine.skills(p), &(&1[:effect] in ~w(war_cry guard shadow_step)))

    if buff do
      {_, p} = QuickFight.set_combo(p, [%{"id" => buff.id, "once" => true}, %{"id" => "attack"}])
      b = fight(p)
      assert QuickFight.decide(b)["skill"] == buff.id
      Rng.put_sequence([0.5])
      {_, b2} = Engine.act(b, "skill", buff.id)
      # còn hiệu ứng (kể cả đã hết hồi chiêu) thì không buff lại
      b2 = put_in(b2.battle.cds, [])
      if Engine.buff_active?(b2, buff), do: assert(QuickFight.decide(b2) == %{"act" => "attack"})
    end

    low = fight(Engine.add_item(%{p | hp: 10}, "potion_l", 3))
    assert QuickFight.decide(low) == %{"act" => "potion"}
  end

  test "vòng kỹ năng: kỹ năng hồi chiêu xong thì dùng lại; thiếu MP thì uống mana thay vì đánh thường" do
    p = player()
    [k | _] = skills(p)
    {_, p} = QuickFight.set_combo(p, [%{"id" => k, "once" => false}])
    p = fight(p)
    assert QuickFight.decide(p) == %{"act" => "skill", "skill" => k}

    # đủ MP trên ngưỡng tự uống nhưng không đủ cho kỹ năng: có bình mana thì uống, không có thì đánh thường
    cost = Engine.skill_mp(p, Enum.find(Engine.skills(p), &(&1.id == k)))
    low = %{p | mp: max(0, cost - 1)} |> Map.put(:auto_cfg, Map.put(p.auto_cfg, "mp", 0))
    assert QuickFight.decide(Engine.add_item(low, "mana_l")) == %{"act" => "mana"}
    assert QuickFight.decide(%{low | inv: Map.delete(low.inv, "mana_l")}) == %{"act" => "attack"}
  end

  # DECISIONS "Ba chế độ đánh"
  test "ba chế độ đánh: fight_mode lưu quick / hand; 🎮 thì server không tự đánh (cả trận Tứ Cực)" do
    p = player()
    {%{ok: true}, ph} = Commands.run(p, %{"act" => "fight_mode", "mode" => "hand"})
    assert QuickFight.hand?(ph) and not QuickFight.on?(ph)
    refute QuickFight.active?(fight(ph))
    pole = Map.put(fight(ph).battle, :encounter, %{pole: %{dir: "dong"}})
    refute QuickFight.active?(%{ph | battle: pole})

    {%{ok: true}, pq} = Commands.run(ph, %{"act" => "fight_mode", "mode" => "quick"})
    assert QuickFight.on?(pq) and not QuickFight.hand?(pq)
    assert QuickFight.active?(fight(pq))

    {%{ok: true}, pp} = Commands.run(pq, %{"act" => "fight_mode", "mode" => "panel"})
    refute QuickFight.on?(pp) or QuickFight.hand?(pp)
    refute QuickFight.active?(fight(pp))

    # Tứ Cực ở 📋 vẫn đánh trên bản đồ theo combo (chạm hình nhân là đánh luôn)
    assert QuickFight.active?(%{
             pp
             | battle: Map.put(fight(pp).battle, :encounter, %{pole: %{dir: "dong"}})
           })

    assert {%{ok: false}, _} = Commands.run(pp, %{"act" => "fight_mode", "mode" => "x"})
  end
end
