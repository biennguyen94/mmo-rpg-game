defmodule HacLong.AdminAccountsTest do
  @moduledoc "Quản trị: danh sách tài khoản đã đăng ký, xóa hẳn tài khoản (DECISIONS \"Quản trị: danh sách tài khoản, xóa tài khoản\")."
  use HacLong.DataCase, async: false

  alias HacLong.Accounts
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

    assert {:error, _} = Accounts.admin_delete_account(admin.id, admin.id)
    assert {:ok, _, 1} = Accounts.admin_delete_account(a.id, admin.id)
    assert Accounts.get_user(a.id) == nil and Characters.load(a.id) == nil
    assert Accounts.admin_accounts(a.username, 1).rows == []
  end
end
