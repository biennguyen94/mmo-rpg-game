defmodule HacLong.Game.Commands do
  @moduledoc """
  Chuyển lệnh client gửi lên (`%{"act" => ..., ...}`) thành lời gọi engine.

  Trả về `{kết_quả, nhân_vật_mới}`; nhân vật là `nil` khi chưa tạo hoặc vừa xóa.
  Client chỉ gửi *ý định* (tấn công, mua món X...), mọi con số đều do server tính.
  """

  alias HacLong.Game.{
    Achievements,
    Chaos,
    Chests,
    Crafting,
    Daily,
    Data,
    BloodCastle,
    DevilSquare,
    Engine,
    Events,
    Fishing,
    Pets,
    Quests,
    Storage,
    Tower,
    Tutorial
  }

  alias HacLong.World
  alias HacLong.World.Maps

  def run(nil, %{"act" => "create"} = c) do
    case Engine.new_player(c["name"], c["cls"]) do
      {:ok, p} ->
        {%{ok: true, msg: "Chào mừng #{p.name}!"},
         p
         |> Map.put(:pos, Maps.home_spawn())
         |> Map.put(:waystones, [])
         |> Map.put(:quests, Quests.empty())
         |> Map.put(:victory_at, nil)
         |> Map.put(:daily, nil)
         |> Map.put(:tower, nil)
         |> Map.put(:tower_best, 0)
         |> Map.put(:tutorial, 0)}

      {:error, msg} ->
        {%{ok: false, msg: msg}, nil}
    end
  end

  def run(nil, _), do: {%{ok: false, msg: "Chưa có nhân vật."}, nil}
  def run(p, %{"act" => "create"}), do: {%{ok: false, msg: "Đã có nhân vật."}, p}
  def run(_p, %{"act" => "reset"}), do: {%{ok: true}, nil}

  def run(p, %{"act" => act} = c) do
    case act do
      "rest" ->
        rest(p)

      a when a in ~w(attack skill potion mana flee) ->
        Engine.act(p, a, c["skill"])

      "leave" ->
        Engine.leave_battle(p)

      # Phase 4 (B-31): bật / tắt tự đánh (Session chạy nhịp ra lệnh khi còn tab mở)
      "auto" ->
        HacLong.Game.AutoHunt.configure(p, c)

      "loot_filter" ->
        HacLong.Game.AutoHunt.loot_filter(p, c)

      "auto_save" ->
        HacLong.Game.AutoHunt.save(p, c)

      # ⚡ Đánh nhanh theo combo (DECISIONS "Đánh nhanh theo combo")
      "quick" ->
        HacLong.Game.QuickFight.toggle(p, c["on"])

      "fight_mode" ->
        HacLong.Game.QuickFight.set_mode(p, c["mode"])

      "combo_set" ->
        HacLong.Game.QuickFight.set_combo(p, c["steps"])

      "quick_manual" ->
        HacLong.Game.QuickFight.manual(p)

      # Phase 3 (B-29): bộ kỹ năng mang vào trận
      "skill_set" ->
        Engine.set_skills(p, c["ids"])

      # thông thạo kỹ năng: đột phá ở mốc cấp 5 / 10 bằng Bí Kíp ("item") hoặc Ngọc Tâm Linh ("alt")
      "skill_break" ->
        HacLong.Game.Mastery.break_through(p, to_string(c["skill"]), c["pay"])

      "alloc" ->
        Engine.allocate(p, c["stat"], int(c["n"] || 1))

      "respec" ->
        Engine.respec(p)

      # Tứ Cực: trong bản đồ cực không tháo / đổi xuống cánh dưới cấp yêu cầu (DECISIONS "Tứ Cực: điều kiện cánh cấp 3")
      "equip" ->
        HacLong.Poles.keep_wing(p, Engine.equip(p, c["id"], c["hand"]))

      "unequip" ->
        HacLong.Poles.keep_wing(p, Engine.unequip(p, c["slot"]))

      "lock" ->
        Engine.lock(p, c["id"], c["on"] != false)

      "chaos" ->
        at_npc(p, ["chaos"], "Lão Hỗn Nguyên ở Làng", fn _ ->
          Chaos.combine(p, c["id"], c["gear"], c["cls"])
        end)

      "use" ->
        case Data.item(c["id"]) do
          %{slot: "food"} -> Crafting.eat(p, c["id"])
          _ -> Engine.use_potion(p, c["id"])
        end

      "cook" ->
        at_npc(p, ["cook"], "Bác Đầu Bếp ở Làng", fn _ -> Crafting.cook(p, c["id"]) end)

      "smith" ->
        at_npc(p, ["shop"], "Thợ Rèn ở Làng", fn _ -> Crafting.smith(p, c["slot"]) end)

      "event_exchange" ->
        at_npc(p, ["event"], "Người Tổ Chức Hội ở Làng", fn _ -> Events.exchange(p, c["id"]) end)

      "sell" ->
        sell(p, c["id"])

      "buy" ->
        buy(p, c["id"], int(c["n"] || 1))

      "craft" ->
        craft(p, c["id"])

      # Thương Nhân Chợ Nổi (DECISIONS "Bản đồ đẹp hơn")
      "trader_buy" ->
        at_npc(p, ["trader"], "Thương Nhân ở Chợ Nổi", fn _ ->
          HacLong.Game.Trader.buy(p, c["id"], HacLong.Game.Daily.today())
        end)

      "title_set" ->
        Achievements.set_title(p, c["id"])

      "fish_cast" ->
        at =
          case c do
            %{"x" => x, "y" => y} when is_integer(x) and is_integer(y) -> {x, y}
            _ -> nil
          end

        {dragon, school} = HacLong.LakeEvent.tiles()
        Fishing.cast(p, System.monotonic_time(:millisecond), at, dragon, school)

      "elder_claim" ->
        Fishing.claim_elder(p)

      "fish_reel" ->
        Fishing.reel(p, System.monotonic_time(:millisecond))

      # Đồi Sáo Diều (DECISIONS "Đồi Sáo Diều, Chim Lạc, Hắc Long")
      "kite_fly" ->
        at =
          case c do
            %{"x" => x, "y" => y} when is_integer(x) and is_integer(y) -> {x, y}
            _ -> nil
          end

        {bird, flock} = HacLong.SkyEvent.tiles()
        HacLong.Game.Kite.fly(p, System.monotonic_time(:millisecond), at, bird, flock)

      "kite_hold" ->
        HacLong.Game.Kite.hold(p, System.monotonic_time(:millisecond))

      "kite_elder" ->
        at_npc(p, ["kite"], "Ông Lão Làm Diều ở Đồi Sáo Diều", fn _ ->
          HacLong.Game.Kite.claim_elder(p)
        end)

      "kite_craft" ->
        at_npc(p, ["kite"], "Ông Lão Làm Diều ở Đồi Sáo Diều", fn _ ->
          HacLong.Game.Kite.craft(p)
        end)

      "star_pick" ->
        star_pick(p, c["x"], c["y"])

      "egg_hatch" ->
        HacLong.Game.DragonEgg.hatch(p, System.os_time(:second))

      "pet_buy" ->
        at_npc(p, ["pets"], "Người Nuôi Thú ở Làng", fn _ -> Pets.buy(p, c["id"]) end)

      "pet_tame" ->
        at_npc(p, ["pets"], "Người Nuôi Thú ở Làng", fn _ -> Pets.tame(p, c["id"]) end)

      "pet_feed" ->
        at_npc(p, ["pets"], "Người Nuôi Thú ở Làng", fn _ -> Pets.feed(p) end)

      "pet_seal" ->
        Pets.seal(p, c["id"])

      "pet_unseal" ->
        Pets.unseal(p, c["uid"])

      "pet_choose" ->
        Pets.choose(p, c["id"])

      "chest_buy" ->
        at_npc(p, ["shop"], "Thợ Rèn ở Làng", fn _ -> Chests.buy(p, c["tier"]) end)

      # Rương Gia Truyền đã bỏ (DECISIONS "Bỏ Rương Gia Truyền, Đài Phúc Lành")
      "chest_open" ->
        {%{ok: false, msg: "Rương Gia Truyền đã bỏ."}, p}

      "upgrade" ->
        at_npc(p, ["shop"], "Thợ Rèn ở Làng", fn _ ->
          Engine.upgrade(p, c["id"] || c["slot"], c["confirm"] == true)
        end)

      # ghép Hắc Long từ Long Vương + Chim Lạc cấp tối đa (DECISIONS "Thú thành vật phẩm")
      "hac_combine" ->
        at_npc(p, ["chaos"], "Lão Hỗn Nguyên ở Làng", fn _ ->
          HacLong.Game.DragonEgg.combine(p)
        end)

      # Phase 20: ép +10 / +11 kiểu MU ở Máy Hỗn Nguyên (DECISIONS B-13)
      "chaos_upgrade" ->
        at_npc(p, ["chaos"], "Lão Hỗn Nguyên ở Làng", fn _ ->
          Engine.upgrade(p, c["id"] || c["slot"], c["confirm"] == true, "chaos")
        end)

      "life" ->
        at_npc(p, ["shop"], "Thợ Rèn ở Làng", fn _ -> Engine.life(p, c["id"] || c["slot"]) end)

      "discard" ->
        Engine.discard(p, c["id"], c["n"] || 1)

      "store" ->
        at_npc(p, ["wardrobe"], "Thủ Kho ở Làng", fn _ ->
          Storage.store(p, c["id"], c["n"] || 1)
        end)

      "unstore" ->
        at_npc(p, ["wardrobe"], "Thủ Kho ở Làng", fn _ ->
          Storage.take(p, c["id"], c["n"] || 1)
        end)

      # cất / rút vàng ở Tủ Đồ (`n` vàng)
      "gold_store" ->
        at_npc(p, ["wardrobe"], "Thủ Kho ở Làng", fn _ -> Storage.store_gold(p, c["n"]) end)

      "gold_take" ->
        at_npc(p, ["wardrobe"], "Thủ Kho ở Làng", fn _ -> Storage.take_gold(p, c["n"]) end)

      "storage_expand" ->
        at_npc(p, ["wardrobe"], "Thủ Kho ở Làng", fn _ -> Storage.expand(p) end)

      "quest_accept" ->
        at_npc(p, ["quests"], "Trưởng Làng", fn _ -> Quests.accept(p, c["id"]) end)

      "quest_turnin" ->
        at_npc(p, ["quests"], "Trưởng Làng", fn _ -> Quests.turn_in(p, c["id"]) end)

      "rebirth" ->
        at_npc(p, ["quests"], "Trưởng Làng", fn _ -> Engine.rebirth(p) end)

      "tutorial_skip" ->
        Tutorial.skip(p)

      # Quảng Trường Quỷ (Phase 18 M1): vào / mua vé ở Người Gác Tháp
      "ds_enter" ->
        at_npc(p, ["tower"], "Người Gác Tháp ở Làng", fn _ -> DevilSquare.enter(p) end)

      "ds_buy" ->
        at_npc(p, ["tower"], "Người Gác Tháp ở Làng", fn _ -> DevilSquare.buy_ticket(p) end)

      # Lâu Đài Máu (Phase 18 M2)
      "bc_enter" ->
        at_npc(p, ["tower"], "Người Gác Tháp ở Làng", fn _ -> BloodCastle.enter(p) end)

      "bc_buy" ->
        at_npc(p, ["tower"], "Người Gác Tháp ở Làng", fn _ -> BloodCastle.buy_ticket(p) end)

      # Hỗn Chiến Thành (B-19): mua vé ở Người Gác Tháp (vào thành đi qua Session, act "cc_enter")
      "cc_buy" ->
        at_npc(p, ["tower"], "Người Gác Tháp ở Làng", fn _ ->
          HacLong.ChaosCastle.buy_ticket(p)
        end)

      # Công Thành Chiến (B-22): bang chủ / phó bang đăng ký ở Người Gác Tháp
      "cs_register" ->
        at_npc(p, ["tower"], "Người Gác Tháp ở Làng", fn _ ->
          HacLong.CastleSiege.register(p, nil)
        end)

      # Kalima (B-21): đưa Bản Đồ Thất Lạc cho Người Gác Tháp
      "kal_enter" ->
        at_npc(p, ["tower"], "Người Gác Tháp ở Làng", fn _ -> HacLong.Game.Kalima.enter(p) end)

      "tower_enter" ->
        at_npc(p, ["tower"], "Người Gác Tháp ở Làng", fn _ ->
          Tower.enter(p, int(c["floor"] || 1))
        end)

      "daily_claim" ->
        at_npc(p, ["daily"], "Bảng Tin ở Làng", fn _ -> Daily.claim(p, int(c["i"])) end)

      _ ->
        invalid(p)
    end
  end

  def run(p, _), do: invalid(p)

  defp invalid(p), do: {%{ok: false, msg: "Thao tác không hợp lệ."}, p}

  @merchants ["shop", "herbalist"]

  # Chạy `fun` nếu đang đứng cạnh NPC có vai trò phù hợp.
  @doc "Chạy `fun` khi đứng cạnh NPC có vai trò trong `roles`; không thì nhắc đến gặp `who`."
  def at_npc(p, roles, who, fun) do
    case World.near_npc(p, roles) do
      nil -> {%{ok: false, msg: "Hãy đến gặp #{who}."}, p}
      npc -> fun.(npc)
    end
  end

  defp rest(p), do: at_npc(p, ["inn"], "Chủ Quán Trọ ở Làng", fn _ -> Engine.rest(p) end)

  defp buy(p, id, n) do
    at_npc(p, @merchants, "Thợ Rèn hoặc Bà Lang", fn npc ->
      if id in npc.stock,
        do: Engine.buy(p, id, n),
        else: {%{ok: false, msg: "#{npc.name} không bán món này."}, p}
    end)
  end

  defp sell(p, id),
    do: at_npc(p, @merchants, "Thợ Rèn hoặc Bà Lang", fn _ -> Engine.sell(p, id) end)

  defp craft(p, id),
    do: at_npc(p, ["herbalist"], "Bà Lang", fn _ -> Crafting.brew(p, id) end)

  # Mưa sao băng: đứng trên / cạnh ô Mảnh Sao ở Đồi Sáo Diều thì nhặt (server giữ danh sách sao, ai nhặt trước được)
  defp star_pick(p, x, y) when is_integer(x) and is_integer(y) do
    item = HacLong.Game.Kite.rules().meteor.item

    cond do
      p.battle ->
        {%{ok: false, msg: "Đang trong trận."}, p}

      p.pos.map != HacLong.Game.Kite.map_id() or max(abs(p.pos.x - x), abs(p.pos.y - y)) > 1 ->
        {%{ok: false, msg: "Hãy đứng cạnh Mảnh Sao để nhặt."}, p}

      HacLong.SkyEvent.take_star({x, y}) == :ok ->
        {%{ok: true, msg: "🌠 Nhặt được #{Data.item(item).name}! Còn ấm.", gift: item},
         Engine.add_item(p, item)}

      true ->
        {%{ok: false, msg: "Mảnh Sao đã có người nhặt hoặc nguội tắt rồi."}, p}
    end
  end

  defp star_pick(p, _, _), do: {%{ok: false, msg: "Chọn Mảnh Sao để nhặt."}, p}

  defp int(n) when is_integer(n), do: n

  defp int(s) when is_binary(s) do
    case Integer.parse(s) do
      {n, ""} -> n
      _ -> nil
    end
  end

  defp int(_), do: nil
end
