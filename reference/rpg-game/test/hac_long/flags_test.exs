defmodule HacLong.FlagsTest do
  @moduledoc "Quốc kỳ cạnh tên (DECISIONS \"Quốc kỳ cạnh tên\"): cờ theo tài khoản, đổi 7 ngày 1 lần, quản trị đổi tự do."
  use HacLong.DataCase, async: false

  import Ecto.Query
  alias HacLong.{Accounts, Flags, Repo}
  alias HacLong.Accounts.User
  alias HacLong.Game.{Characters, Commands}

  defp user(name) do
    {:ok, u} = Accounts.register(%{"username" => name, "password" => "matkhau1"})
    u
  end

  defp char(uid, name) do
    {_, p} = Commands.run(nil, %{"act" => "create", "name" => name, "cls" => "dk"})
    Characters.save!(uid, p, "TEST")
  end

  defp uniq, do: rem(System.unique_integer([:positive]), 100_000)

  test "mã hợp lệ lấy từ hình cờ; chuẩn hóa chữ hoa, trống = bỏ cờ" do
    assert "vn" in Flags.codes() and "us" in Flags.codes()
    assert Flags.normalize("VN") == {:ok, "vn"}
    assert Flags.normalize("") == {:ok, nil}
    assert Flags.normalize("zz") == :error
    assert Flags.normalize(12) == :error
  end

  test "lần chọn đầu không tính; đổi lần sau phải chờ change_days; bỏ cờ rồi chọn lại vẫn tính" do
    u = user("flag#{uniq()}")
    name = "Co Do #{uniq()}"
    char(u.id, name)

    assert Flags.mine(u.id) == %{code: nil, next_at: nil}
    assert {:ok, %{code: "vn", next_at: nil}} = Flags.set(u.id, "vn")
    assert Flags.lookup([name]) == %{name => "vn"}
    assert {:error, "Đang dùng cờ này rồi."} = Flags.set(u.id, "VN")
    assert {:error, "Không có nước này."} = Flags.set(u.id, "zz")

    # lần đổi thứ hai: được, rồi phải chờ
    assert {:ok, %{code: "jp", next_at: %DateTime{}}} = Flags.set(u.id, "jp")
    assert {:error, "Mỗi 7 ngày chỉ đổi cờ được 1 lần." <> _} = Flags.set(u.id, "us")
    assert {:error, "Mỗi 7 ngày" <> _} = Flags.set(u.id, "")

    # quá hạn: đổi được, bỏ cờ thì tên không còn cờ; chọn lại ngay sau khi bỏ vẫn phải chờ
    old = DateTime.utc_now() |> DateTime.add(-8 * 86_400) |> DateTime.truncate(:second)
    from(x in User, where: x.id == ^u.id) |> Repo.update_all(set: [country_at: old])
    assert {:ok, %{code: nil}} = Flags.set(u.id, "")
    assert Flags.lookup([name]) == %{name => nil}
    assert {:error, "Mỗi 7 ngày" <> _} = Flags.set(u.id, "kr")
  end

  test "quản trị đổi cờ không giới hạn, lọc tài khoản theo cờ" do
    u = user("flagadm#{uniq()}")
    name = "Co Adm #{uniq()}"
    char(u.id, name)

    assert {:ok, %{code: "fr"}} = Flags.admin_set(u.id, "fr")
    assert {:ok, %{code: "de"}} = Flags.admin_set(u.id, "de")
    assert {:error, _} = Flags.admin_set(u.id, "xx")
    assert Flags.lookup([name])[name] == "de"

    # quản trị đặt không tính lượt của người chơi: người chơi vẫn đổi ngay được
    assert Flags.mine(u.id).next_at == nil

    assert [%{id: id, country: "de"}] = Accounts.admin_accounts(u.username, 1, false, "de").rows
    assert id == u.id
    assert Accounts.admin_accounts(u.username, 1, false, "vn").rows == []
    assert {:ok, _} = Flags.admin_set(u.id, nil)
    assert [%{country: nil}] = Accounts.admin_accounts(u.username, 1, false, "none").rows
  end

  test "bot chưa đặt cờ: cờ cố định theo id, phần lớn là cờ mặc định" do
    r = HacLong.Game.Data.rules().flags
    fl = for id <- 1..2000, do: Flags.bot_flag(id)
    assert Enum.all?(fl, &(&1 == r.bot_default or &1 in r.bot_others))
    assert Flags.bot_flag(42) == Flags.bot_flag(42)
    others = Enum.count(fl, &(&1 != r.bot_default)) / length(fl)
    assert others > r.bot_other_pct * 0.5 and others < r.bot_other_pct * 1.5
  end

  test "lookup giới hạn 200 tên, tên lạ trả nil" do
    m = Flags.lookup(for i <- 1..300, do: "khong co #{i}")
    assert map_size(m) == 200 and Enum.all?(Map.values(m), &is_nil/1)
    assert Flags.lookup(nil) == %{}
  end
end
