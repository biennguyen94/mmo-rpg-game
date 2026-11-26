defmodule HacLong.LordRematchTest do
  # DECISIONS "Chúa tể hạ lại": từ chuyển sinh max_rebirths, chúa tể đã từng hạ thì máu, công × lord_rematch_mult
  use HacLong.DataCase, async: false

  alias HacLong.Game.{Awaken, Commands, Engine}

  setup do
    on_exit(fn -> :persistent_term.erase({Awaken, :lord_rematch_mult}) end)
  end

  defp fight(rebirths, kills) do
    lord = Engine.realm_lord(Engine.max_rebirths())
    {_, p} = Commands.run(nil, %{"act" => "create", "name" => "Lord", "cls" => "dk"})
    p = %{p | level: 100} |> Map.merge(%{rebirths: rebirths, bestiary: %{lord.id => kills}})
    m0 = Engine.make_monster(lord, false)
    m = m0 |> Map.merge(%{id: lord.id, lord: true, hp: m0.maxHp})
    put_in(p, [Access.key(:battle)], %{monster: m, log: []})
  end

  test "đánh lại chúa tể đã hạ (chuyển sinh ≥ tối đa): máu, công × hệ số; lần đầu giữ nguyên" do
    Awaken.set_lord_rematch_mult(0.8)
    base = fight(Engine.max_rebirths(), 0)
    m0 = base.battle.monster

    refute Awaken.rematch?(base, m0)
    assert Awaken.rematch(base).battle.monster == m0

    again = fight(Engine.max_rebirths() + 3, 1)
    assert Awaken.rematch?(again, again.battle.monster)
    m = Awaken.rematch(again).battle.monster

    assert {m.maxHp, m.atk, m.hp} ==
             {round(m0.maxHp * 0.8), round(m0.atk * 0.8), round(m0.hp * 0.8)}

    # chưa tới mốc chuyển sinh tối đa: giữ nguyên dù đã hạ
    early = fight(Engine.max_rebirths() - 1, 2)
    refute Awaken.rematch?(early, early.battle.monster)
  end

  test "mặc định từ rules.json; quản trị đặt, đọc lại từ admin_log" do
    :persistent_term.erase({Awaken, :lord_rematch_mult})
    assert Awaken.lord_rematch_mult() == Awaken.default_lord_rematch_mult()

    {:ok, qt} =
      HacLong.Accounts.register(%{"username" => "qt_rematch", "password" => "password123"})

    HacLong.Admin.log!(qt, "lord_rematch_mult", nil, %{"mult" => "0,6"}, nil)
    :persistent_term.erase({Awaken, :lord_rematch_mult})
    assert Awaken.lord_rematch_mult() == 0.6
  end
end
