defmodule HacLongWeb.TrainingTest do
  @moduledoc "Võ Đường (DECISIONS \"Võ Đường: phòng riêng, luật đồ sát\"): đánh thử hình nhân, không mất gì, không được gì."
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

  @room %{map: "vo_duong", x: 7, y: 8}

  test "hình nhân dựng theo mốc: cấp tối đa, đúng số lần chuyển sinh, mặc đồ; Tối đa: +11 đủ dòng, Hắc Long Chân Thân" do
    p = Training.dummy("elf", 3, "typical")
    assert p.level == HacLong.Game.Engine.max_level() and p.rebirths == 3 and p.cls == "elf"
    assert map_size(Map.reject(p.equip, fn {_, v} -> v == nil end)) >= 6
    strong = Training.dummy("elf", 3, "strong")
    assert HacLong.Game.Engine.derived(strong).atk > HacLong.Game.Engine.derived(p).atk

    mx = Training.dummy("dk", 12, "max")
    assert mx.rebirths == 12 and mx.pet == "hac_long_chan"
    worn = mx.equip |> Map.values() |> Enum.reject(&is_nil/1)
    gear = Enum.map(worn, &HacLong.Game.Gear.item(mx, &1))
    assert Enum.all?(worn, &(mx.upgrades[&1] == 11))
    assert Enum.all?(gear, &(&1.opt == HacLong.Game.Gear.max_opt() and &1.luck == true))
    assert Enum.count(gear, &(&1[:slot] in ["ring", "pendant"])) == 3
    assert Enum.any?(gear, &(&1[:slot] == "wing"))
  end

  test "mốc tối đa do quản trị đặt" do
    old = Training.max_k()
    assert {:ok, 30} = Training.set_max_k(30)
    assert Training.max_k() == 30
    assert {:error, _} = Training.set_max_k(Training.rules().max_k_limit + 1)
    Training.set_max_k(old)
  end

  test "đấu hình nhân tới hết: trả lại y nguyên (máu, vàng, bình, chết), có bảng kết quả; dưới cấp 20 không vào được" do
    user = create_user()
    stats = %{str: 300, agi: 80, vit: 200, ene: 20}

    p0 =
      player(user, %{
        level: 50,
        gold: 1234,
        hp: 50,
        inv: %{"potion_s" => 3},
        stats: stats,
        pos: %{map: "vo_duong", x: 12, y: 7}
      })

    socket = join(user)

    r = cmd(socket, %{"act" => "train_start", "foe" => "mg", "k" => 0, "mode" => "typical"})
    assert r.ok and r.player.battle.encounter.training.foe == "mg"

    # luật đồ sát: bảng hệ số lớp của đồ sát, hình nhân đứng trong phòng (NPC hn_mg)
    m = r.player.battle.monster

    # đối thủ là "người" (mã âm): client vẽ hình nhân vật, không phải hình quái
    assert m.training == true and m.pvp == -1 and
             r.player.battle.encounter.training.npc == "hn_mg"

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

    # bao cát: không đánh lại; ngoài tầm (không cánh: sát bên) thì không đánh được
    r = cmd(socket, %{"act" => "train_start", "foe" => "bag", "k" => 2})
    refute r.ok
    ub = create_user()
    player(ub, %{level: 50, hp: 50, stats: stats, pos: %{map: "vo_duong", x: 11, y: 3}})
    socket = join(ub)
    r = cmd(socket, %{"act" => "train_start", "foe" => "bag", "k" => 2})
    hp0 = r.player.hp

    # đòn thường có thể trượt (ngẫu nhiên): đánh tới khi trúng; bao cát không đánh lại nên máu mình không đổi
    r =
      Enum.reduce_while(1..8, nil, fn _, _ ->
        r = cmd(socket, %{"act" => "attack"})
        if r.player.battle.monster.hp < 99_999_999, do: {:halt, r}, else: {:cont, r}
      end)

    assert r.player.hp == hp0 and r.player.battle.monster.hp < 99_999_999
    r = cmd(socket, %{"act" => "flee"})
    r = fight(socket, r, 5)
    assert r.player.battle.over and r.player.hp == 50

    u2 = create_user()
    player(u2, %{level: 10, pos: @room})
    s2 = join(u2)
    r = cmd(s2, %{"act" => "train_start", "foe" => "dk"})
    refute r.ok
  end

  test "Võ Sư ở Làng đưa vào phòng riêng; ngoài phòng không đánh được" do
    user = create_user()
    player(user, %{level: 30, pos: %{map: "village", x: 17, y: 15}})
    socket = join(user)
    r = cmd(socket, %{"act" => "train_start", "foe" => "dk"})
    refute r.ok
    r = cmd(socket, %{"act" => "train_enter"})
    assert r.ok and r.player.pos.map == "vo_duong"
    r = cmd(socket, %{"act" => "train_start", "foe" => "elf", "k" => 1})
    refute r.ok
    assert r.msg =~ "Lại gần"
    r = cmd(socket, %{"act" => "train_start", "foe" => "self"})
    assert r.ok and r.player.battle != nil
  end

  test "bản sao người khác: tìm theo tên, đánh bản sao (đầy máu, tên Bản Sao …), xong trả lại y nguyên" do
    tag = "Bs#{System.unique_integer([:positive]) |> rem(100_000)}"
    user = create_user()
    p0 = player(user, %{level: 50, gold: 777, name: tag <> "a", pos: @room})
    socket = join(user)
    other = create_user()
    player(other, %{level: 40, hp: 5, name: tag <> "b"})

    ref = push(socket, "train_find", %{"q" => String.downcase(tag)})
    assert_reply ref, :ok, %{found: found}
    assert Enum.map(found, & &1.user_id) == [other.id]
    ref = push(socket, "train_find", %{"q" => "%"})
    assert_reply ref, :ok, %{found: []}

    r = cmd(socket, %{"act" => "train_start", "foe" => "player", "uid" => 999_999_999})
    refute r.ok

    r =
      cmd(socket, %{"act" => "train_start", "foe" => "player", "uid" => other.id, "back" => false})

    assert r.ok
    m = r.player.battle.monster
    assert m.name == "Bản Sao #{tag}b" and m.hp == m.maxHp and m.training == true
    assert r.player.battle.encounter.training.uid == other.id

    r = fight(socket, r)
    assert r.player.battle.over
    after_ = HacLong.Game.Session.get(user.id)
    assert after_.gold == p0.gold
  end
end
