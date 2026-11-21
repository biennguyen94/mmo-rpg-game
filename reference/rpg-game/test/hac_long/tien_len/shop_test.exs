defmodule HacLong.TienLen.ShopTest do
  @moduledoc "Cửa hàng Tiến Lên (port TienLen.Shop): mua bằng vàng, dùng, mặt sau lá bài vào ghế khi ngồi bàn."
  use HacLongWeb.ChannelCase

  alias HacLong.Game.{Characters, Commands, Session}
  alias HacLong.TienLen.Shop

  defp player!(gold) do
    u = create_user()

    {_, p} =
      Commands.run(nil, %{
        "act" => "create",
        "name" => "Sh #{rem(System.unique_integer([:positive]), 100_000)}",
        "cls" => "dk"
      })

    Characters.save!(u.id, Map.put(p, :gold, gold), "TEST")
    u
  end

  test "mua trừ vàng, không mua hai lần, thiếu vàng không mua được; dùng món đã có, mặc định miễn phí" do
    price = Shop.item("meo_u").price
    u = player!(price + 5)
    v = Shop.view(u.id)
    assert v.equipped == %{"card_back" => "heo_dat", "table" => "felt"}
    assert "heo_dat" in v.owned and "classic" in v.owned
    assert {:error, _} = Shop.equip(u.id, "meo_u")

    assert {:ok, v} = Shop.buy(u.id, "meo_u")
    assert "meo_u" in v.owned and Session.get(u.id).gold == 5
    assert {:error, _} = Shop.buy(u.id, "meo_u")
    assert {:error, _} = Shop.buy(u.id, "rong_vang")

    assert {:ok, v} = Shop.equip(u.id, "meo_u")
    assert v.equipped["card_back"] == "meo_u"
    assert {:ok, v} = Shop.equip(u.id, "classic")
    assert v.equipped["card_back"] == "classic"
    assert Shop.view(u.id).equipped["card_back"] == "classic"
    assert {:ok, v} = Shop.equip(u.id, "heo_dat")
    assert v.equipped["card_back"] == "heo_dat"
  end
end
