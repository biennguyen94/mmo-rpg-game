# Bot kẹt ở NPC rèn (anh báo 2026-11-22: bot đứng ở Lão Hỗn Nguyên rất lâu): mô phỏng nhiều nhân vật kiểu bot cuối game,
# lặp "Brain chọn việc rèn → chạy lệnh qua chính Commands của server". In lệnh bị server từ chối (bot sẽ gửi lại mãi)
# và số bước tới khi hết việc rèn.
#   MIX_ENV=test mix run --no-start scripts/balance/bot_forge_loop.exs [số_nhân_vật] [số_bước]
alias HacLong.Bots.Brain
alias HacLong.Game.{Commands, Data, Engine}
alias HacLong.World.Maps

[n, steps] =
  case System.argv() do
    [a, b] -> [String.to_integer(a), String.to_integer(b)]
    [a] -> [String.to_integer(a), 400]
    _ -> [40, 400]
  end

:rand.seed(:exsss, {1, 2, 3})

npc_at = fn role -> Enum.find(Maps.get("village").npcs, &(&1.role == role)).at end

near = fn p, role ->
  {x, y} = npc_at.(role)
  Map.put(p, :pos, %{map: "village", x: x, y: y + 1})
end

classes = ~w(dk dw elf mg)
jewels = ~w(jewel_bless jewel_soul jewel_chaos jewel_life jewel_creation)

make = fn i ->
  {:ok, p} = Engine.new_player("B#{i}", Enum.at(classes, rem(i, 4)))
  lv = Data.rules().character.max_level

  p = %{p | level: lv, gold: 2_000_000_000}
  p = Map.put(p, :rebirths, 15 + rem(i, 11))
  inv = Map.new(jewels, &{&1, Enum.random(0..40)})
  p = %{p | inv: Map.merge(p.inv, inv)}
  # lớp cầm 2 vũ khí: thêm vũ khí tay trái (ô khiên), như bot thật
  p =
    if Engine.dual_class?(p.cls) do
      left = %{uid: "#L#{i}", base: Enum.find(p.gear, &(&1.uid == p.equip.weapon)).base, bonus: %{}, rarity: 0}
      %{p | gear: [left | p.gear], equip: %{p.equip | shield: "#L#{i}"}}
    else
      p
    end

  ups = for {_slot, id} <- p.equip, id != nil, into: %{}, do: {id, Enum.random(5..11)}
  Map.put(p, :upgrades, Map.merge(p[:upgrades] || %{}, ups))
end

stats = %{fails: %{}, stuck: 0, done: 0, loops: 0}

stats =
  Enum.reduce(1..n, stats, fn i, st ->
    p0 = make.(i)

    {_p, st, _last, k} =
      Enum.reduce_while(1..steps, {p0, st, nil, 0}, fn step, {p, st, last, _} ->
        job =
          Brain.line_combine(p, Brain.spare_gold(p)) || Brain.forge_job(p, %{seed: i})

        loop? = Enum.any?(Process.get_keys(), &match?({:unequip, ^i, _}, &1) and Process.get(&1) > 10)

        case if(loop?, do: :loop, else: job) do
          :loop ->
            {:halt, {p, %{st | loops: st.loops + 1}, nil, step}}

          nil ->
            {:halt, {p, %{st | done: st.done + 1}, nil, step}}

          {role, cmd} ->
            key = {:unequip, i, cmd["slot"]}
            if cmd["act"] == "unequip", do: Process.put(key, (Process.get(key) || 0) + 1)
            p1 = if role, do: near.(p, role), else: p
            {res, p2} = Commands.run(p1, cmd)

            if res[:ok] == false do
              key = {cmd["act"], cmd["id"], res[:msg] |> to_string() |> String.slice(0, 70)}
              st = %{st | fails: Map.update(st.fails, key, 1, &(&1 + 1))}

              if last == cmd,
                do: {:halt, {p2, %{st | stuck: st.stuck + 1}, cmd, step}},
                else: {:cont, {p2, st, cmd, step}}
            else
              # mặc lại đồ tốt hơn như bước mặc đồ của bot (để vòng tháo → pha → mặc chạy trọn)
              p3 =
                case Brain.decide(near.(p2, "chaos"), nil, %{seed: i}) do
                  %{"act" => "equip"} = eq -> elem(Commands.run(p2, eq), 1)
                  _ -> p2
                end

              {:cont, {p3, st, nil, step}}
            end
        end
      end)

    IO.puts("bot #{i}: #{k} bước")
    st
  end)

IO.puts("\nxong việc rèn: #{stats.done}/#{n}, kẹt (cùng lệnh bị từ chối 2 lần liền): #{stats.stuck}, vòng tháo / mặc: #{stats.loops}")
IO.puts("lệnh bị từ chối:")

stats.fails
|> Enum.sort_by(&(-elem(&1, 1)))
|> Enum.each(fn {{act, id, msg}, c} -> IO.puts("  #{c}× #{act} #{id} — #{msg}") end)
