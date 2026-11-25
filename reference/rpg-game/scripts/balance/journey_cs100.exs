# Hành trình dài tới chuyển sinh N (mặc định 100) cho một lớp: báo cáo như `mix hac_long.journey`, kèm thời gian chơi
# thật ước tính theo nhịp Tự đánh (RULES.auto.tick_ms: mỗi lượt trận `battle`, mỗi trận thêm ~`walk` bước đi `move`)
# và lưu nhân vật ở từng mốc (trước mỗi lần chuyển sinh, cấp tối đa) để đo đồ sát (scripts/balance/pvp_from_journey.exs).
#   CLS=dk SEED=1 RB=100 mix run --no-start scripts/balance/journey_cs100.exs
alias HacLong.Game.{Data, Journey, JourneyReport}

cls = System.get_env("CLS") || "dk"
seed = String.to_integer(System.get_env("SEED") || "1")
rb = String.to_integer(System.get_env("RB") || "100")
out = System.get_env("OUT") || "tmp/j_cs#{rb}"
File.mkdir_p!(out)

:rand.seed(:exsss, {seed, seed, seed})
t0 = System.monotonic_time(:millisecond)
r = Journey.run(cls, rebirths: rb, max_fights: 2_000_000, players: true)
ms = System.monotonic_time(:millisecond) - t0

base = Path.join(out, "#{cls}-s#{seed}")
File.write!(base <> ".md", JourneyReport.markdown(r, seed))
File.write!(base <> "-tiers.bin", :erlang.term_to_binary(r.tiers))

# thời gian thật ước tính: Tự đánh, mỗi lượt `battle` ms, mỗi trận thêm `walk` bước `move` ms tới con kế + 1 nhịp nghỉ
t = Data.rules().auto.tick_ms
walk = String.to_integer(System.get_env("WALK") || "6")
sec = fn fights, turns -> (turns * t.battle + fights * (walk * t.move + t.idle)) / 1000 end
h = fn s -> Float.round(s / 3600, 1) end

rows =
  r.cycles
  |> Enum.sort()
  |> Enum.map(fn {k, c} -> {k, c.fights, c.losses, c.turns, sec.(c.fights, c.turns)} end)

{_, total} =
  Enum.reduce(rows, {0, []}, fn {k, f, l, tu, s}, {acc, list} ->
    {acc + s, list ++ [{k, f, l, tu, s, acc + s}]}
  end)

File.write!(
  base <> "-time.md",
  "# Thời gian chơi ước tính (#{cls}, seed #{seed})\n\nTự đánh: #{t.battle} ms / lượt, mỗi trận thêm #{walk} bước × #{t.move} ms + #{t.idle} ms.\n\n" <>
    "| Chặng | Trận | Chết | Lượt | Giờ chặng | Giờ cộng dồn |\n|---|---|---|---|---|---|\n" <>
    Enum.map_join(total, "\n", fn {k, f, l, tu, s, c} -> "| #{k} | #{f} | #{l} | #{tu} | #{h.(s)} | #{h.(c)} |" end) <> "\n"
)

IO.puts(
  "#{cls}: #{if r.done, do: "xong", else: "CHƯA XONG"} · #{r.fights} trận · chết #{r.deaths} · CS #{r.rebirths} · " <>
    "≈ #{h.(elem(List.last(total), 5))} giờ Tự đánh · mô phỏng #{div(ms, 1000)} giây → #{base}.md"
)
