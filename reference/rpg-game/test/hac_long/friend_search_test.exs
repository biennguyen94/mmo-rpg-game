defmodule HacLong.FriendSearchTest do
  @moduledoc "Bạn bè: tìm nhân vật theo vài ký tự trong tên, kèm quan hệ (DECISIONS \"Tìm bạn theo vài ký tự\")."
  use HacLong.DataCase, async: false

  alias HacLong.{Accounts, Friends}
  alias HacLong.Game.{Characters, Commands}

  defp player(name) do
    {:ok, u} =
      Accounts.register(%{
        "username" => "fs#{System.unique_integer([:positive])}",
        "password" => "matkhau1"
      })

    {_, p} = Commands.run(nil, %{"act" => "create", "name" => name, "cls" => "dk"})
    Characters.save!(u.id, p, "TEST")
    u.id
  end

  test "vài ký tự giữa tên, không phân biệt hoa thường; bỏ mình; quan hệ bạn / đã mời / mời mình" do
    tag = Integer.to_string(rem(System.unique_integer([:positive]), 9000) + 1000)
    me = player("Zq#{tag}me")
    a = player("Zq#{tag}an")
    b = player("Xx Zq#{tag}")
    c = player("Zq#{tag}co")

    assert {:ok, rows} = Friends.search(me, "zQ#{tag}")
    names = Enum.map(rows, & &1.name)
    assert Enum.sort(names) == Enum.sort(["Zq#{tag}an", "Xx Zq#{tag}", "Zq#{tag}co"])
    # tên bắt đầu bằng chuỗi tìm lên trước
    assert List.last(names) == "Xx Zq#{tag}"
    assert Enum.all?(rows, &(&1.rel == nil and is_boolean(&1.online)))

    {:ok, _} = Friends.request(me, a)
    {:ok, _} = Friends.request(c, me)
    {:ok, _} = Friends.request(me, b)
    {:ok, _} = Friends.accept(b, me)
    {:ok, rows} = Friends.search(me, "#{tag}")
    rel = Map.new(rows, &{&1.id, &1.rel})
    assert rel[a] == "out" and rel[b] == "friend" and rel[c] == "in"

    assert {:error, "Nhập ít nhất 2 ký tự."} = Friends.search(me, "z")
    assert {:ok, []} = Friends.search(me, "%_")
  end
end
