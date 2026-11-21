defmodule HacLong.AdminAccountsTest do
  @moduledoc "Quản trị: danh sách tài khoản đã đăng ký, xóa hẳn tài khoản (DECISIONS \"Quản trị: danh sách tài khoản, xóa tài khoản\")."
  use HacLong.DataCase, async: false

  import Ecto.Query
  alias HacLong.{Accounts, Repo}
  alias HacLong.Game.{Characters, Commands}

  defp user(name) do
    {:ok, u} = Accounts.register(%{"username" => name, "password" => "matkhau1"})
    u
  end

  defp char(uid, name) do
    {_, p} = Commands.run(nil, %{"act" => "create", "name" => name, "cls" => "dk"})
    Characters.save!(uid, p, "TEST")
  end

  test "liệt kê, tìm theo tên đăng nhập / tên nhân vật; xóa hẳn tài khoản và nhân vật" do
    a = user("acc#{System.unique_integer([:positive])}")
    char(a.id, "Tieu Ho #{rem(System.unique_integer([:positive]), 10_000)}")
    admin = user("adm#{System.unique_integer([:positive])}")

    r = Accounts.admin_accounts(a.username, 1)
    assert [%{id: id, chars: [%{name: "Tieu Ho" <> _}]}] = r.rows
    assert id == a.id
    [c] = hd(r.rows).chars
    assert [%{id: ^id}] = Accounts.admin_accounts(c.name, 1).rows

    assert hd(r.rows).last_login == nil
    :ok = Accounts.touch_login(a.id)
    assert %DateTime{} = hd(Accounts.admin_accounts(a.username, 1).rows).last_login

    assert {:error, _} = Accounts.admin_delete_account(admin.id, admin.id)
    assert {:ok, _, 1} = Accounts.admin_delete_account(a.id, admin.id)
    assert Accounts.get_user(a.id) == nil and Characters.load(a.id) == nil
    assert Accounts.admin_accounts(a.username, 1).rows == []
  end

  test "xóa tài khoản chủ bang: tự nhường cho phó bang góp nhiều nhất; bang chỉ còn mình thì giải tán" do
    admin = user("adm#{System.unique_integer([:positive])}")
    now = DateTime.truncate(DateTime.utc_now(), :second)

    guild = fn leader, members ->
      k = "g#{System.unique_integer([:positive])}"

      {1, [%{id: gid}]} =
        Repo.insert_all(
          "guilds",
          [
            %{
              name: k,
              name_key: k,
              tag: String.slice(k, -4, 4),
              leader_id: leader,
              inserted_at: now
            }
          ],
          returning: [:id]
        )

      rows =
        for {uid, role, c} <- [{leader, "leader", 0} | members],
            do: %{user_id: uid, guild_id: gid, role: role, contributed: c, inserted_at: now}

      Repo.insert_all("guild_members", rows)
      gid
    end

    lead = user("ld#{System.unique_integer([:positive])}")
    char(lead.id, "Bang Chu #{rem(System.unique_integer([:positive]), 10_000)}")
    m1 = user("m1#{System.unique_integer([:positive])}")
    m2 = user("m2#{System.unique_integer([:positive])}")
    gid = guild.(lead.id, [{m1.id, "member", 999}, {m2.id, "officer", 10}])
    assert {:ok, _, 1} = Accounts.admin_delete_account(lead.id, admin.id)
    assert Repo.one(from g in "guilds", where: g.id == ^gid, select: g.leader_id) == m2.id

    solo = user("so#{System.unique_integer([:positive])}")
    gid2 = guild.(solo.id, [])
    assert {:ok, _, 0} = Accounts.admin_delete_account(solo.id, admin.id)
    refute Repo.exists?(from g in "guilds", where: g.id == ^gid2)
  end
end
