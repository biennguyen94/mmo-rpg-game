defmodule HacLong.Bots.BrainFitTest do
  # DECISIONS "Bot chọn bãi theo sức thật", "Bot chơi theo phiên"
  use ExUnit.Case, async: true

  alias HacLong.Bots.{Bot, Brain}
  alias HacLong.Game.{Data, Engine}
  alias HacLong.World.Maps

  defp player(attrs) do
    {:ok, p} = Engine.new_player("Bot", "dw")
    p = Map.merge(p, Map.merge(%{level: Engine.max_level(), gold: 1_000_000}, attrs))
    %{p | hp: Engine.derived(p).maxHp}
  end

  # DECISIONS "Bỏ bản đồ chuyển sinh": không còn bản đồ chuyển sinh, bản đồ thường luôn đánh nổi (quái mạnh theo CS bot);
  # cần hạ chúa tể thì tới phòng trùm có chúa tể đó, gục nhiều ở phòng đó thì tạm tránh
  test "bản đồ thường luôn đánh nổi; cần chúa tể thì tới phòng trùm, phòng đang tránh thì luyện bản đồ thường" do
    assert Brain.fit?(player(%{rebirths: 12}), Maps.get("realm_01"))
    assert Brain.fit?(player(%{}), Maps.get("forest_1"))

    p = player(%{rebirths: 1})
    room = HacLong.Game.CsScale.lord_room(1)
    assert Brain.realm_target(p) == room
    n = Data.rules().bots.play.avoid.deaths

    st =
      Enum.reduce(1..n, %{fails: %{}, avoid: %{}}, fn i, st ->
        Brain.note_death(st, room, 1_000 + i)
      end)

    assert room in Brain.avoiding(st, 2_000)
    assert Brain.realm_target(p, Brain.avoiding(st, 2_000)) == nil
  end

  test "chỉ thoát game lúc rảnh" do
    p = player(%{pos: %{map: "forest_1", x: 1, y: 1}})
    assert Bot.leave_ok?(p, -1)
    refute Bot.leave_ok?(%{p | battle: %{over: false}}, -1)
    assert Bot.leave_ok?(%{p | battle: %{over: true}}, -1)
    refute Bot.leave_ok?(%{p | pos: %{p.pos | map: "tower"}}, -1)
    assert Bot.leave_ok?(nil, -1)
  end
end
