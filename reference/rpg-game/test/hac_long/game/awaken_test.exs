defmodule HacLong.Game.AwakenTest do
  # DECISIONS "Trùm Thức Tỉnh theo sức người đánh", "Thức Tỉnh theo mức chênh, máu chung theo số người"
  use ExUnit.Case, async: true

  alias HacLong.Game.{Awaken, Data, Engine}

  @r Data.rules().awaken
  @cfg @r.bosses.secret

  defp in_battle(m) do
    {:ok, p} = Engine.new_player("Thu", "dk")
    p = %{p | level: 50, hp: 9999}
    {_, p} = Engine.start_with_monster(p, 0, Map.put(m, :hp, m.maxHp))
    p
  end

  defp boss, do: Engine.make_monster(Data.side_monster(Data.rules().secret.boss), true)

  # trùm có máu sao cho người mới cần đúng `t` lượt (ước tính)
  defp boss_turns(t) do
    p = in_battle(%{boss() | def: 0})
    per = Awaken.turns(p, p.battle.monster) / p.battle.monster.maxHp
    in_battle(%{boss() | def: 0, maxHp: round(t / per)})
  end

  test "người thường (cần ≥ min_turns lượt): bản thường, chỉ ghi máu gốc / phần máu chung" do
    p = in_battle(boss())
    assert Awaken.turns(p, p.battle.monster) >= @r.min_turns
    q = Awaken.maybe(p, "secret")
    m = q.battle.monster
    refute m[:awakened]
    assert m.maxHp == p.battle.monster.maxHp and m.atk == p.battle.monster.atk
    assert m.base_max == m.maxHp and m.awaken_extra == 0
    assert m.group_extra == round(m.maxHp * (@cfg[:per_player] || @r.per_player))
  end

  test "liền mạch quanh ngưỡng: vừa dưới min_turns chỉ nhích nhẹ, càng mạnh càng trâu" do
    near = boss_turns(@r.min_turns * 0.95) |> Awaken.maybe("secret")
    far = boss_turns(@r.min_turns * 0.25) |> Awaken.maybe("secret")
    f_near = near.battle.monster.maxHp / near.battle.monster.base_max
    f_far = far.battle.monster.maxHp / far.battle.monster.base_max
    assert f_near > 1.0 and f_near < 1.1
    assert_in_delta f_far, 4.0, 0.05
    # công / thủ nhích theo mức thức tỉnh: gần ngưỡng gần như không đổi
    assert near.battle.monster.atk <= round(boss().atk * 1.15)
    assert far.battle.monster.def >= near.battle.monster.def
  end

  test "Thức Tỉnh: tên, dòng nhật ký, một lần; trần máu hp_cap" do
    p = boss_turns(0.01)
    q = Awaken.maybe(p, "secret")
    m = q.battle.monster
    assert m.awakened and String.ends_with?(m.name, @r.suffix)
    assert m.maxHp == round(m.base_max * @cfg.hp_cap)
    assert m.awaken_extra == m.maxHp - m.base_max
    assert List.last(q.battle.log).text =~ "thức tỉnh"
    assert Awaken.maybe(q, "secret") == q
  end

  test "công thức tỉnh không đẩy đòn lớn nhất quá burst × máu người đánh (không giảm công gốc)" do
    p = boss_turns(1.0)
    base = p.battle.monster
    q = Awaken.maybe(p, "secret")
    m = q.battle.monster
    cap = @r.burst * Engine.derived(q).maxHp

    if Awaken.max_hit(q, base, base.atk) < cap,
      do: assert(Awaken.max_hit(q, m, m.atk) <= cap * 1.01),
      else: assert(m.atk == base.atk)

    # người máu dày: công được tăng nhưng vẫn dưới trần
    p2 = %{p | stats: Map.update!(p.stats, :vit, &(&1 + 2000))}
    p2 = %{p2 | hp: Engine.derived(p2).maxHp}
    q2 = Awaken.maybe(p2, "secret")
    m2 = q2.battle.monster
    assert m2.atk > base.atk
    assert Awaken.max_hit(q2, m2, m2.atk) <= @r.burst * Engine.derived(q2).maxHp * 1.01
  end

  test "máu chung: người vào đầu đặt máu, người sau cộng phần mỗi người + phần thức tỉnh, mỗi người một lần" do
    weak = %{base_max: 1000, maxHp: 1000, awaken_extra: 0, group_extra: 350}
    strong = %{base_max: 1000, maxHp: 3000, awaken_extra: 2000, group_extra: 350}
    pool = Awaken.join(nil, :a, weak)
    assert %{max: 1000, hp: 1000} = pool
    pool = Awaken.join(pool, :b, strong)
    assert %{max: 3350, hp: 3350} = pool
    assert Awaken.join(pool, :b, strong) == pool
    assert %{max: 3700} = Awaken.join(%{pool | hp: 100}, :c, weak)
    assert %{max: 3000} = Awaken.join(nil, :s, strong)
  end

  test "trùm không bật Thức Tỉnh: không đổi; vật phẩm thêm của trùm đêm" do
    p = boss_turns(0.5)
    assert Awaken.maybe(p, "khong_co") == p
    assert Awaken.items("secret") == @cfg.items
  end
end
