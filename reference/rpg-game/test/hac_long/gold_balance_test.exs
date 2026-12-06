defmodule HacLong.GoldBalanceTest do
  # DECISIONS "Cân bằng vàng: trần mất vàng khi chết", "Cân bằng vàng: thưởng cố định theo chuyển sinh"
  use HacLong.DataCase, async: false

  alias HacLong.{Accounts, Mailbox}
  alias HacLong.Game.{Characters, Commands, CsScale, Data, Engine}

  @char Data.rules().character
  @rc Data.rules().reward_cs

  defp cap(lv, cs) do
    m = CsScale.adjust(%{id: "_", level: lv}, cs) |> Map.get(:mult, 1)
    round(@char.death_gold_cap_kills * Engine.base_gold(lv) * m)
  end

  test "gục: ít vàng mất death_gold_loss, nhiều vàng mất tối đa bằng vàng của N con quái cùng cấp, cùng chuyển sinh" do
    {_, p} = Commands.run(nil, %{"act" => "create", "name" => "gb1", "cls" => "dk"})
    p = %{p | level: 90}

    assert Engine.death_loss(%{p | gold: 1000}) == floor(1000 * @char.death_gold_loss)

    rich = %{p | gold: 3_000_000}
    assert Engine.death_loss(rich) == cap(90, 0)
    assert Engine.death_loss(rich) < floor(3_000_000 * @char.death_gold_loss)

    # chuyển sinh nhiều: quái rơi nhiều vàng hơn nên trần cao hơn
    rich10 = Map.put(rich, :rebirths, 10)
    assert Engine.death_loss(rich10) == cap(90, 10)
    assert cap(90, 10) > cap(90, 0)

    assert Engine.death_loss(%{p | gold: 0}) == 0
  end

  test "cs_gold: × (1 + per_cs × min(CS, cap)), vàng 0 giữ 0" do
    assert Engine.cs_gold(10_000, 0) == 10_000
    assert Engine.cs_gold(10_000, nil) == 10_000
    assert Engine.cs_gold(10_000, 5) == round(10_000 * (1 + @rc.per_cs * 5))
    assert Engine.cs_gold(10_000, @rc.cap + 50) == round(10_000 * (1 + @rc.per_cs * @rc.cap))
    assert Engine.cs_gold(0, 10) == 0
  end

  test "thư thưởng sự kiện (send_cs): vàng × theo chuyển sinh người nhận" do
    {:ok, u} = Accounts.register(%{"username" => "gbmail", "password" => "matkhau1"})
    {_, p} = Commands.run(nil, %{"act" => "create", "name" => "gbmail", "cls" => "dk"})
    Characters.save!(u.id, Map.put(p, :rebirths, 4))
    assert Characters.rebirths(u.id) == 4

    assert :ok = Mailbox.send_cs(u.id, %{subject: "Thưởng", gold: 30_000})
    [m] = Mailbox.list(u.id)
    assert m.gold == Engine.cs_gold(30_000, 4)
    assert m.gold > 30_000
  end
end
