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
    price = Shop.item("heo_dat").price
    u = player!(price + 5)
    v = Shop.view(u.id)
    assert v.equipped == %{"card_back" => "classic", "table" => "felt"}
    assert {:error, _} = Shop.equip(u.id, "heo_dat")

    assert {:ok, v} = Shop.buy(u.id, "heo_dat")
    assert "heo_dat" in v.owned and Session.get(u.id).gold == 5
    assert {:error, _} = Shop.buy(u.id, "heo_dat")
    assert {:error, _} = Shop.buy(u.id, "rong_vang")

    assert {:ok, v} = Shop.equip(u.id, "heo_dat")
    assert v.equipped["card_back"] == "heo_dat"
    assert {:ok, v} = Shop.equip(u.id, "classic")
    assert v.equipped["card_back"] == "classic"
  end
end
