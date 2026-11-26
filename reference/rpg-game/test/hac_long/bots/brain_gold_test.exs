defmodule HacLong.Bots.BrainGoldTest do
  # DECISIONS "Bot giữ vàng ép đồ": ép đồ trước rồi mới nuôi thú; gục nhiều thì luyện bản đồ thấp hơn
  use ExUnit.Case, async: true

  alias HacLong.Bots.Brain
  alias HacLong.Game.{Data, Engine, Pets}
  alias HacLong.World.Maps

  @play Data.rules().bots.play
  @avoid @play.avoid

  defp player(attrs) do
    {:ok, p} = Engine.new_player("Bot", "dk")
    Map.merge(p, attrs)
  end

  test "còn việc ép đồ làm được (có ngọc, dư vàng): chưa mua / cho thú ăn; hết ngọc thì nuôi thú như cũ" do
    p =
      player(%{
        level: 30,
        gold: 2_000_000,
        pets: ["sheep"],
        pet: "sheep",
        inv: %{"jewel_bless" => 5}
      })

    assert Brain.forge_job(p) != nil
    assert Brain.pet_job(p, %{feed_due: true}) == nil

    poor = %{p | inv: %{}}
    assert Brain.forge_job(poor) == nil
    assert {"pets", %{"act" => act}} = Brain.pet_job(poor, %{feed_due: true})
    assert act in ~w(pet_buy pet_tame pet_feed)
    assert Pets.feed_cost(poor) != nil
  end

  test "gục nhiều lần ở bất cứ đâu: tạm luyện bản đồ thường quái thấp hơn (bỏ vùng tự do)" do
    st = %{fails: %{}, avoid: %{}}

    st =
      Enum.reduce(1..@avoid.deaths, st, fn i, st ->
        # mỗi lần gục ở một bản đồ khác nhau: từng bản đồ chưa đủ, tổng cộng thì đủ
        Brain.note_death(st, "map_#{i}", 1_000 * i)
      end)

    assert Brain.struggling?(st, 1_000 * @avoid.deaths)
    refute Brain.struggling?(st, 1_000 * @avoid.deaths + round(@avoid.hours * 3_600_000))
    assert Brain.avoiding(st, 1_000 * @avoid.deaths) == []

    all = Data.zones() |> Enum.map(& &1.boss.id)
    p = player(%{level: 80, bosses: all})
    gap = @play.struggle_gap

    for s <- 0..5 do
      id = Brain.target_map(p, s, true)
      m = Maps.get(id)
      refute is_integer(m[:endgame])
      assert HacLong.World.min_level(m) <= p.level - gap
    end

    # không quá sức: cấp 80 chỉ vùng tự do như trước
    assert is_integer(Maps.get(Brain.target_map(p, 0, false))[:endgame])
  end
end
