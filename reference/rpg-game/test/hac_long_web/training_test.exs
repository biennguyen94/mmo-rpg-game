defmodule HacLongWeb.TrainingTest do
  @moduledoc "Võ Đường (DECISIONS \"Võ Đường: sân tập đánh thử\"): đánh thử hình nhân, không mất gì, không được gì."
  use HacLongWeb.ChannelCase

  alias HacLong.Accounts
  alias HacLong.Game.{Characters, Commands, Training}
  alias HacLongWeb.{ClientVersion, UserSocket}

  defp player(user, attrs) do
    name = "Vd #{System.unique_integer([:positive]) |> rem(100_000)}"
    {_, p} = Commands.run(nil, %{"act" => "create", "name" => name, "cls" => "dk"})
    p = p |> Map.put(:tutorial, nil) |> Map.merge(attrs)
    Characters.save!(user.id, p, "TEST")
    p
  end

  defp join(user) do
    {:ok, socket} = connect(UserSocket, %{"ticket" => Accounts.issue_ws_ticket(user)})
    {:ok, _reply, socket} = subscribe_and_join(socket, "game", %{"v" => ClientVersion.current()})
    socket
  end

  defp cmd(socket, payload) do
    ref = push(socket, "cmd", payload)
    assert_reply ref, :ok, reply

    if reply[:msg] == "Thao tác quá nhanh." do
      Process.sleep(100)
      cmd(socket, payload)
    else
      reply
    end
  end

  defp fight(socket, r, n \\ 120) do
    Enum.reduce_while(1..n, r, fn _, r ->
      if r.player.battle.over,
        do: {:halt, r},
        else: {:cont, cmd(socket, %{"act" => "attack"})}
    end)
  end

  test "hình nhân dựng theo mốc: cấp 50, đúng số lần chuyển sinh, mặc đồ" do
    p = Training.dummy("elf", 3, "typical")
    assert p.level == 50 and p.rebirths == 3 and p.cls == "elf"
    assert map_size(Map.reject(p.equip, fn {_, v} -> v == nil end)) >= 6
    strong = Training.dummy("elf", 3, "strong")
    assert HacLong.Game.Engine.derived(strong).atk > HacLong.Game.Engine.derived(p).atk
  end

  test "đấu hình nhân tới hết: trả lại y nguyên (máu, vàng, bình, chết), có bảng kết quả; dưới cấp 20 không vào được" do
    user = create_user()
    stats = %{str: 300, agi: 80, vit: 200, ene: 20}
    p0 = player(user, %{level: 50, gold: 1234, hp: 50, inv: %{"potion_s" => 3}, stats: stats})
    socket = join(user)

    r = cmd(socket, %{"act" => "train_start", "foe" => "mg", "k" => 0, "mode" => "typical"})
    assert r.ok and r.player.battle.encounter.training.foe == "mg"
    # vào trận đầy máu
    assert r.player.hp > 50

    r = fight(socket, r)
    b = r.player.battle
    assert b.over and b.result in ~w(win lose)
    assert %{dealt: dealt, turns: turns} = b.encounter.report
    assert dealt > 0 and turns > 0
    assert Enum.any?(b.log, &(&1.text =~ "🥋"))
    assert r.player.gold == 1234 and r.player.hp == 50 and r.player.inv["potion_s"] == 3
    assert r.player.deaths == p0.deaths and r.player.xp == p0.xp

    r = cmd(socket, %{"act" => "leave"})
    assert r.player.battle == nil and r.player.gold == 1234

    # bao cát: không đánh lại
    r = cmd(socket, %{"act" => "train_start", "foe" => "bag", "k" => 2})
    hp0 = r.player.hp
    r = cmd(socket, %{"act" => "attack"})
    assert r.player.hp == hp0 and r.player.battle.monster.hp < 99_999_999
    r = cmd(socket, %{"act" => "flee"})
    r = fight(socket, r, 5)
    assert r.player.battle.over and r.player.hp == 50

    u2 = create_user()
    player(u2, %{level: 10})
    s2 = join(u2)
    r = cmd(s2, %{"act" => "train_start", "foe" => "dk"})
    refute r.ok
  end
end
