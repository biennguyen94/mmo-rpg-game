defmodule HacLong.TienLen.TetTest do
  @moduledoc "Sòng bài chế độ Tết: bật / tắt / tự động, đồ Tết chỉ lúc Tết, lì xì thật có giới hạn (DECISIONS \"Sòng bài: chế độ Tết\")."
  use HacLongWeb.ChannelCase

  alias HacLong.Game.{Characters, Commands, Session}
  alias HacLong.TienLen.{Chat, Lixi, Shop, Tet, Throws}

  setup do
    HacLong.RateLimit.reset()
    on_exit(fn -> Tet.set_mode("auto") end)
    :ok
  end

  defp player!(gold) do
    u = create_user()

    {_, p} =
      Commands.run(nil, %{
        "act" => "create",
        "name" => "Tet #{System.unique_integer([:positive]) |> rem(100_000)}",
        "cls" => "dk"
      })

    Characters.save!(u.id, Map.put(p, :gold, gold), "TEST")
    u.id
  end

  test "tự động theo ngày; quản trị bật / tắt" do
    assert Tet.on?(~D[2027-02-06])
    refute Tet.on?(~D[2026-11-21])
    Tet.set_mode("on")
    assert Tet.on?(~D[2026-11-21])
    Tet.set_mode("off")
    refute Tet.on?(~D[2027-02-06])
    assert {:error, _} = Tet.set_mode("abc")
  end

  test "đồ ném / biểu cảm / câu chúc Tết chỉ có lúc Tết; mặt sau, mặt bàn Tết trong cửa hàng" do
    Tet.set_mode("off")
    refute Throws.item("phao_tep")
    refute "🧧" in Chat.reactions()
    Tet.set_mode("on")
    assert %{emoji: "🧨"} = Throws.item("phao_tep")
    assert "🧧" in Chat.reactions()
    assert Enum.any?(Chat.phrases(), &String.contains?(&1, "năm mới"))
    assert Shop.item("de_vang") && Enum.any?(Shop.tables(), &(&1.id == "chieu_hoa"))
  end

  test "các mục Tết: chỉ chạy khi đang Tết và quản trị bật; máy chơi có câu Tết" do
    on_exit(fn -> Tet.set_features(%{"village" => true, "countdown" => true, "bots" => true}) end)
    Tet.set_mode("off")
    refute Tet.feature?(:village)
    assert Tet.bot_lines(:start) == []
    Tet.set_mode("on")
    assert Tet.feature?(:village) and Tet.feature?(:countdown)
    assert Tet.bot_lines(:start) != []
    {:ok, f} = Tet.set_features(%{"bots" => false, "village" => true, "bogus" => true})
    refute Map.has_key?(f, "bogus")
    refute Tet.feature?(:bots)
    assert Tet.bot_lines(:start) == []
    assert %{features: %{"bots" => false}, giao_thua: _, village_decor: [_ | _]} = Tet.client()
  end

  test "quản trị chọn từ ngày / tới ngày / mùng 1; Bầu Cua mở theo lịch Tết hoặc quản trị" do
    on_exit(fn ->
      Tet.set_range(%{"from" => "2027-01-30", "to" => "2027-02-15", "new_year" => "2027-02-06"})
      Tet.set_baucua_mode("auto")
    end)

    {:ok, r} =
      Tet.set_range(%{"from" => "2026-11-01", "to" => "2026-11-30", "new_year" => "2027-02-06"})

    assert r.giao_thua == "2027-02-05T17:00:00Z"
    assert Tet.on?(~D[2026-11-21])
    refute Tet.on?(~D[2027-02-06])
    assert {:error, _} = Tet.set_range(%{"from" => "2026-12-31", "to" => "2026-12-01"})
    Tet.set_mode("off")
    Tet.set_baucua_mode("auto")
    refute Tet.baucua_open?()
    Tet.set_baucua_mode("on")
    assert Tet.baucua_open?()
  end

  test "lì xì: chuyển vàng thật, chỉ lúc Tết, mức hợp lệ, đủ vàng, giới hạn mỗi ngày" do
    a = player!(2_000_000)
    b = player!(0)
    Tet.set_mode("off")
    assert {:error, _} = Lixi.give(a, b, 10_000)
    Tet.set_mode("on")
    assert {:error, _} = Lixi.give(a, b, 12_345)
    assert {:error, _} = Lixi.give(a, a, 10_000)
    assert {:ok, 200_000} = Lixi.give(a, b, 200_000)
    assert Session.get(a).gold == 1_800_000 and Session.get(b).gold == 200_000
    assert Lixi.sent_today(a) == 200_000 and Lixi.received_today(b) == 200_000

    # giới hạn gửi mỗi ngày 500.000: 200k + 200k được, thêm 200k thì quá
    HacLong.RateLimit.reset()
    assert {:ok, _} = Lixi.give(a, b, 200_000)
    HacLong.RateLimit.reset()
    assert {:error, msg} = Lixi.give(a, b, 200_000)
    assert msg =~ "đủ"

    # thiếu vàng
    c = player!(5_000)
    HacLong.RateLimit.reset()
    assert {:error, _} = Lixi.give(c, b, 10_000)
  end

  # DECISIONS "Tết: quản trị mở múa lân ngay"
  test "múa lân ngay: phát tet_lion cho mọi người, người vào giữa buổi nhận phần còn lại" do
    Phoenix.PubSub.subscribe(HacLong.PubSub, HacLong.Chat.topic())
    ms = Tet.lion_now()
    assert ms == 4 * 60_000
    assert_receive {:tet_lion, ^ms}
    left = Tet.client().lion_left
    assert left > ms - 5_000 and left <= ms
  after
    :persistent_term.erase({Tet, :lion_until})
  end
end
