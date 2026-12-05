defmodule HacLong.Game.Events do
  @moduledoc """
  Sự kiện theo mùa (`EVENTS` trong `priv/game_data/events.json`): mỗi sự kiện có khoảng ngày trong năm
  (`from`, `to` dạng "MM-DD", giờ Việt Nam; qua năm mới được, vd. 12-15 tới 01-02).

  Trong thời gian sự kiện:
  - quái thường có 20% rơi vật phẩm lễ hội (`token`), trùm rơi 3 cái;
  - kinh nghiệm mỗi trận +10%;
  - Người Tổ Chức Hội trong Làng đổi vật phẩm lễ hội lấy quà (`exchange/2`): bình máu lớn, Túi Quà (món đồ có dòng cộng
    thêm, có khi Excellent), vàng theo cấp và số lần chuyển sinh, ngọc ép đồ (DECISIONS "Lễ hội: nâng phần thưởng").

  Thử một sự kiện bất kỳ lúc nào: cấu hình `:hac_long, :event` (hoặc biến môi trường `EVENT`)
  là id sự kiện, hay `"none"` để tắt (test mặc định tắt).
  """

  alias HacLong.Game.{Daily, Data, Engine, Gear}

  # số ở `RULES.events` và `RULES.loot.event_token_chance` (`priv/game_data/rules.json`)
  @rules Data.rules().events
  @drop_chance Data.rules().loot.event_token_chance
  @xp_bonus @rules.xp_bonus
  @gear_weights Enum.map(@rules.gear_weights, &List.to_tuple/1)

  # quản trị chỉnh được (DECISIONS "Quản trị: tỉ lệ rơi")
  def drop_chance, do: HacLong.DropRates.rate("event_token", @drop_chance)
  def xp_bonus(nil), do: 0
  def xp_bonus(_event), do: @xp_bonus

  @doc "Sự kiện đang diễn ra (nil nếu không có)."
  def current(now \\ DateTime.utc_now()) do
    case Application.get_env(:hac_long, :event) || System.get_env("EVENT") do
      "none" -> nil
      nil -> on_date(Daily.today(now))
      id -> Data.event(id)
    end
  end

  @doc "Sự kiện diễn ra vào ngày `date` (\"YYYY-MM-DD\")."
  def on_date(date) do
    md = String.slice(date, 5, 5)

    Enum.find(Data.events(), fn e ->
      if e.from <= e.to, do: md >= e.from and md <= e.to, else: md >= e.from or md <= e.to
    end)
  end

  @doc "Sự kiện sắp tới tính từ ngày `date`: `{sự_kiện, số_ngày_nữa}`."
  def next(date) do
    d = Date.from_iso8601!(date)

    Enum.map(Data.events(), fn e ->
      start = start_after(d, e.from)
      {e, Date.diff(start, d)}
    end)
    |> Enum.min_by(&elem(&1, 1))
  end

  defp start_after(d, md) do
    [m, day] = md |> String.split("-") |> Enum.map(&String.to_integer/1)
    this = Date.new!(d.year, m, day)
    if Date.compare(this, d) == :lt, do: Date.new!(d.year + 1, m, day), else: this
  end

  @doc "Quà đổi được ở sự kiện `e`: `[%{id, name, cost, kind}]` (giá tính bằng vật phẩm lễ hội)."
  def shop(_e, p) do
    [
      %{
        id: "gear",
        name: "Túi Quà Lễ Hội",
        cost: @rules.shop.gear,
        desc:
          "Một món đồ hợp cấp, chắc chắn có dòng cộng thêm từ +8; #{round(@rules.exc_chance * 100)}% ra món Excellent."
      },
      %{
        id: "potions",
        name: "#{@rules.potions} #{Data.item("potion_l").name}",
        cost: @rules.shop.potions,
        desc: "Hồi #{Data.item("potion_l").heal} máu mỗi bình."
      },
      %{
        id: "gold",
        name: "#{gold(p)} vàng",
        cost: @rules.shop.gold,
        desc: "Vàng tăng theo cấp và số lần chuyển sinh."
      }
    ] ++
      for j <- @rules.jewels do
        %{id: j.id, name: "1 #{Data.item(j.id).name}", cost: j.cost, desc: "Ngọc ép đồ."}
      end
  end

  # vàng theo cấp và số lần chuyển sinh (DECISIONS "Lễ hội: nâng phần thưởng")
  defp gold(p),
    do:
      round(
        (@rules.gold_base + p.level * @rules.gold_per_level) *
          (1 + @rules.gold_per_rebirth * (Map.get(p, :rebirths) || 0))
      )

  @doc "Đổi vật phẩm lễ hội lấy quà `id` (đứng cạnh Người Tổ Chức Hội)."
  def exchange(p, id) do
    e = current()
    offer = e && Enum.find(shop(e, p), &(&1.id == id))

    cond do
      e == nil ->
        {%{ok: false, msg: "Chưa tới mùa lễ hội."}, p}

      offer == nil ->
        {%{ok: false, msg: "Không có quà này."}, p}

      Map.get(p.inv, e.token, 0) < offer.cost ->
        {%{ok: false, msg: "Cần #{offer.cost} #{Data.item(e.token).name}."}, p}

      id == "gear" and length(Gear.bag(p)) >= Gear.max_bag(p) ->
        {%{ok: false, msg: "Túi trang bị đầy (#{Gear.max_bag(p)} món). Bán bớt đã."}, p}

      true ->
        left = p.inv[e.token] - offer.cost
        inv = if left > 0, do: Map.put(p.inv, e.token, left), else: Map.delete(p.inv, e.token)
        p = %{p | inv: inv} |> Map.put(:festival, (Map.get(p, :festival) || 0) + 1)
        {p, msg} = give(p, e, id)
        {%{ok: true, msg: msg}, p}
    end
  end

  defp give(p, _e, "gear") do
    g = Gear.roll(max(p.level, Data.rules().chests.min_level), @gear_weights)
    g = if HacLong.Game.Rng.uniform() < @rules.exc_chance, do: Gear.add_exc_line(g), else: g
    {p, :kept} = Gear.add(p, g)
    {p, "Túi Quà Lễ Hội: #{Gear.label(g)}!"}
  end

  defp give(p, _e, "potions"),
    do:
      {Engine.add_item(p, "potion_l", @rules.potions),
       "Nhận #{@rules.potions} #{Data.item("potion_l").name}."}

  defp give(p, _e, "jewel_" <> _ = id),
    do: {Engine.add_item(p, id, 1), "Nhận 1 #{Data.item(id).name}."}

  defp give(p, _e, "gold") do
    g = gold(p)
    {%{p | gold: p.gold + g}, "Nhận #{g} vàng."}
  end
end
