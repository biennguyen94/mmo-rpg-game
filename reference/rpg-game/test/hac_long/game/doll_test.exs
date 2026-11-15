defmodule HacLong.Game.DollTest do
  # DECISIONS "Hình nhân vật LPC": ngoại hình theo đồ đang mặc (Engine.look, lpc.json → assets/lpc/parts.json)
  use ExUnit.Case, async: true

  alias HacLong.Game.{Data, Engine, Gear}

  @dir "priv/static/assets/lpc"

  defp parts, do: @dir |> Path.join("parts.json") |> File.read!() |> Jason.decode!()

  defp wear(p, ids) do
    Enum.reduce(ids, p, fn id, p ->
      {p, _} = Gear.add(p, %{Gear.new(id) | uid: "#" <> id})
      put_in(p, [:equip, String.to_atom(Data.item(id).slot)], "#" <> id)
    end)
  end

  defp set_ids(name), do: for({k, v} <- Data.items(), v[:set] == name, do: k)

  defp ids(v) when is_binary(v), do: [v]
  defp ids(v) when is_list(v), do: Enum.flat_map(v, &ids/1)

  defp ids(v) when is_map(v),
    do: v |> Map.drop(~w(attack open body cls wing pet aura)) |> Map.values() |> ids()

  defp ids(_), do: []

  test "mọi phần hình trong bảng gán có trong parts.json, mọi tấm ảnh có file" do
    d = Data.lpc()
    pj = parts()

    used =
      ids(d["classes"]) ++
        ids(d["sets"]) ++
        ids(d["weapons"]) ++
        ids(d["shields"]) ++
        ids(d["basic_armor"]) ++
        ids(pj["signature"]) ++
        Enum.flat_map(pj["npcs"], fn {_, n} -> ids(n["parts"]) ++ ids(n["weapon"]) end)

    assert Enum.uniq(used) -- Map.keys(pj["parts"]) == []

    missing =
      for {_, lays} <- pj["parts"],
          l <- lays,
          not File.exists?(Path.join(@dir, l["f"])),
          do: l["f"]

    assert missing == []
    # mỗi lớp có hoạt ảnh đi 4 hướng
    assert Enum.all?(pj["parts"], fn {_, lays} ->
             Enum.all?(lays, &(&1["a"]["walk"] || &1["a"] != %{}))
           end)
  end

  test "mọi bộ giáp, vũ khí, khiên trong game đều có hình" do
    d = Data.lpc()

    # găng của bộ áo choàng (Phù Thủy, Tiên Nữ) không vẽ: tay trần
    for {id, it} <- Data.items(), it[:slot] in ~w(helm armor pants gloves boots), it[:set] do
      assert s = d["sets"][it.set], "#{id} #{it.set}"
      assert s[it.slot] || it.slot == "gloves", "#{id} #{it.name}"
    end

    for {id, it} <- Data.items(),
        it[:slot] in ~w(weapon shield),
        String.starts_with?(id, "item_") do
      v = d[if(it.slot == "weapon", do: "weapons", else: "shields")][id]
      assert v["m"] && v["f"], "#{id} #{it.name}"
      if it.slot == "weapon", do: assert(v["attack"] in ~w(slash thrust spellcast shoot))
    end
  end

  test "mặc đủ bộ: mũ, giáp, quần, găng, giày, áo choàng theo bộ; mũ kín ẩn tóc; đòn theo vũ khí" do
    {:ok, p} = Engine.new_player("A", "dk")
    l = p |> wear(set_ids("Hắc Long") ++ ["item_0_17", "item_6_11"]) |> Engine.look()
    s = Data.lpc()["sets"]["Hắc Long"]

    assert {l.helm, l.armor, l.pants, l.gloves, l.boots, l.cloak} ==
             {s["helm"], s["armor"], s["pants"], s["gloves"], s["boots"], s["cloak"]}

    assert l.hair == nil and l.body == "m"
    assert l.weapon == Data.lpc()["weapons"]["item_0_17"]["m"]
    assert l.shield == Data.lpc()["shields"]["item_6_11"]["m"]
    assert l.attack == "slash"
  end

  test "mũ hở vẫn thấy tóc; đồ khởi đầu không áo choàng; Phù Thủy có râu; Tiên Nữ thân nữ, cầm cung; ô trống mặc đồ lót" do
    {:ok, k} = Engine.new_player("K", "dk")
    l = Engine.look(k)
    # mũ da của bộ Da là mũ hở
    assert l.helm != nil and l.hair == Data.lpc()["classes"]["dk"]["hair"]
    assert l.cloak == nil
    {:ok, e} = Engine.new_player("E", "elf")
    l = Engine.look(e)

    assert l.body == "f" and l.attack == "shoot" and
             String.starts_with?(l.weapon, "weapon_ranged_bow")

    {:ok, w} = Engine.new_player("W", "dw")
    assert Engine.look(w).beard != nil
    bare = Engine.look(%{w | equip: %{}})
    u = Data.lpc()["classes"]["dw"]["under"]

    assert {bare.armor, bare.pants, bare.boots, bare.weapon} ==
             {u["armor"], u["pants"], u["boots"], nil}
  end
end
