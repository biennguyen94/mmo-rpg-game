defmodule HacLongWeb.GuildRolesTest do
  @moduledoc "Phase 5 (H4): tối đa 2 phó bang, đơn xin vào hết hạn."
  use HacLongWeb.ChannelCase

  import Ecto.Query

  alias HacLong.{Accounts, Guilds, Repo}
  alias HacLong.Game.{Characters, Commands}
  alias HacLongWeb.{ClientVersion, UserSocket}

  setup do
    HacLong.RateLimit.reset()
    :ok
  end

  defp player(user, attrs \\ %{}) do
    name = "Bh #{System.unique_integer([:positive]) |> rem(100_000)}"
    {_, p} = Commands.run(nil, %{"act" => "create", "name" => name, "cls" => "dk"})

    p =
      p
      |> Map.put(:tutorial, nil)
      |> Map.put(:pos, %{map: "village", x: 12, y: 14})
      |> Map.merge(%{gold: 50_000})
      |> Map.merge(attrs)

    {p, _} = HacLong.Game.Achievements.check(p)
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

  defp gop(socket, op, payload \\ %{}) do
    ref = push(socket, "guild", Map.put(payload, "op", op))
    assert_reply ref, status, reply
    {status, reply}
  end

  # bang mới, bang chủ online; trả {bang_chủ, socket, gid, tag}
  defp guild do
    u = create_user()
    player(u)
    s = join(u)
    tag = "W#{rem(System.unique_integer([:positive]), 1000)}"
    r = cmd(s, %{"act" => "guild_create", "name" => "Bang #{tag}", "tag" => tag})
    {u, s, r.player.guild.id, tag}
  end

  defp add(gid) do
    u = create_user()
    player(u, %{level: 40})
    {:ok, _} = Guilds.join(u.id, gid)
    u
  end

  test "tối đa 2 phó bang; nhường bang chủ khi đã đủ phó thì bang chủ cũ làm thành viên" do
    {_l, s, gid, _} = guild()
    [a, b, c] = for _ <- 1..3, do: add(gid)

    assert {:ok, _} = gop(s, "promote", %{"uid" => a.id})
    assert {:ok, _} = gop(s, "promote", %{"uid" => b.id})
    assert {:error, %{msg: msg}} = gop(s, "promote", %{"uid" => c.id})
    assert msg =~ "đủ 2 phó bang"

    assert {:ok, _} = gop(s, "transfer", %{"uid" => c.id})
    roles = Repo.all(from m in "guild_members", where: m.guild_id == ^gid, select: m.role)
    assert Enum.frequencies(roles) == %{"leader" => 1, "officer" => 2, "member" => 1}
  end

  test "đơn xin vào quá 7 ngày tự bỏ" do
    {_l, s, gid, _} = guild()
    {:ok, _} = gop(s, "settings", %{"open" => false, "notice" => ""})
    u = create_user()
    player(u)
    {:ok, _} = Guilds.join(u.id, gid)
    assert Guilds.my_requests(u.id) == [gid]
    old = DateTime.utc_now() |> DateTime.add(-8 * 86_400, :second) |> DateTime.truncate(:second)

    Repo.update_all(from(r in "guild_requests", where: r.user_id == ^u.id),
      set: [inserted_at: old]
    )

    assert Guilds.my_requests(u.id) == []
  end
end
