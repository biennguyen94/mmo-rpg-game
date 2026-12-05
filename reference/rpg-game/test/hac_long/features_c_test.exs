defmodule HacLong.FeaturesCTest do
  # DECISIONS "Tính năng C1–C6": C3 cài đặt theo tài khoản, C5 thành tựu nổi bật, C6 lịch sử thưởng sự kiện
  use HacLong.DataCase, async: true

  alias HacLong.{Accounts, EventRewards, Mailbox}
  alias HacLong.Game.{Achievements, Characters, Commands}

  setup do
    {:ok, acct} = Accounts.register(%{"username" => "cprefs", "password" => "matkhau1"})

    # chỗ trống đầu tiên là chính dòng tài khoản: tạo nhân vật ở đó, rồi lấy thêm một chỗ nhân vật riêng
    {:ok, a} = Accounts.character_slot(acct)
    {_, p} = Commands.run(nil, %{"act" => "create", "name" => "CPrefsA", "cls" => "dk"})
    Characters.save!(a, p, "TEST")
    {:ok, cid} = Accounts.character_slot(acct)
    assert cid != acct.id
    %{acct: acct, cid: cid}
  end

  test "C3: cài đặt lưu theo tài khoản, nhân vật nào cũng đọc được; khóa lạ bị bỏ", %{
    acct: acct,
    cid: cid
  } do
    assert Accounts.ui_prefs(cid) == %{}

    assert {:ok, saved} =
             Accounts.save_ui_prefs(cid, %{
               "hl-theme" => "night",
               "evil" => "x",
               "hl-fx" => 1,
               "hl-zoom" => String.duplicate("9", 999)
             })

    assert saved == %{"hl-theme" => "night"}
    assert Accounts.ui_prefs(acct.id) == %{"hl-theme" => "night"}
    assert Accounts.ui_prefs(cid) == %{"hl-theme" => "night"}
    assert {:error, _} = Accounts.save_ui_prefs(cid, "x")
  end

  test "C6: thư thưởng có event thì ghi lịch sử, thư thường thì không", %{acct: acct} do
    :ok = Mailbox.send(acct.id, %{subject: "Thư thường", gold: 5})

    :ok =
      Mailbox.send(acct.id, %{
        subject: "Quảng Trường Quỷ: hạng 2",
        event: "ds",
        rank: 2,
        gold: 1000,
        items: %{"jewel_bless" => 3}
      })

    :ok =
      EventRewards.record(acct.id, "world_boss", %{rank: nil, gold: 50, note: "Hạ Trùm thế giới"})

    assert [wb, ds] = EventRewards.list(acct.id)
    assert %{event: "world_boss", rank: nil, gold: 50} = wb
    assert %{event: "ds", rank: 2, gold: 1000, items: %{"jewel_bless" => 3}} = ds
    assert ds.note =~ "hạng 2"
    assert %DateTime{} = ds.at
  end

  test "C6: chỉ giữ history_keep dòng mới nhất", %{acct: acct} do
    keep = HacLong.Game.Data.rules().event_nav.history_keep
    for i <- 1..(keep + 3), do: EventRewards.record(acct.id, "cc", %{gold: i})
    l = EventRewards.list(acct.id)
    assert length(l) == keep
    assert hd(l).gold == keep + 3
  end

  test "C5: thành tựu nổi bật: chỉ món đã đạt, tối đa 3, kèm số đạt / tổng" do
    all = Achievements.all()
    ids = all |> Enum.take(5) |> Enum.map(& &1.id)
    h = Achievements.highlights(%{achievements: ids})
    assert h.done == 5 and h.total == length(all)
    assert length(h.top) == 3
    assert Enum.all?(h.top, &(&1.id in ids))
    assert %{top: [], done: 0} = Achievements.highlights(%{})
  end
end
