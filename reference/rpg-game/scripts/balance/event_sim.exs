# Báo cáo trùm sự kiện nhiều người (DECISIONS "Mô phỏng trùm sự kiện nhiều người"): mọi sự kiện × mốc CS × đội hình
# (yếu / khá / mạnh xen kẽ, ít / nhiều người, vào trễ), đánh bằng engine thật (HacLong.Game.EventSim), kiểm tiêu chí
# "hấp dẫn" (scripts/balance/event_cases.exs). Không cần server / database.
#
#   mix run --no-start scripts/balance/event_sim.exs                  # đầy đủ (N=20 trận mỗi ô, ~2–3 phút)
#   N=4 EVENTS=secret,bc CS=10 mix run --no-start scripts/balance/event_sim.exs
#
# Ghi tmp/event_sim/report.md; thoát mã 1 nếu có tiêu chí không đạt.
Code.require_file("scripts/balance/event_cases.exs")
alias HacLong.Game.EventSim

n = String.to_integer(System.get_env("N") || "20")
events = (System.get_env("EVENTS") || "secret,ds,bc,kal") |> String.split(",") |> Enum.map(&String.to_atom/1)
tiers = (System.get_env("CS") && System.get_env("CS") |> String.split(",") |> Enum.map(&String.to_integer/1)) || EventCases.tiers()

t0 = System.monotonic_time(:second)
cache = EventCases.cache()

jobs = for e <- events, k <- tiers, c <- EventCases.comps(e), do: {e, k, c}

res =
  jobs
  |> Task.async_stream(fn {e, k, {label, _, _} = c} -> {{e, k, label}, EventCases.measure(cache, e, k, c, n)} end,
    timeout: :infinity,
    max_concurrency: System.schedulers_online()
  )
  |> Map.new(fn {:ok, r} -> r end)

lines =
  for e <- events, k <- tiers do
    ["\n### #{EventSim.name(e)} · CS #{k}\n" | for({label, _, _} <- EventCases.comps(e), do: EventCases.row(label, res[{e, k, label}]))]
  end
  |> List.flatten()

bad = EventCases.violations(res)
out = Enum.join(lines, "\n") <> "\n\n## Tiêu chí\n" <> if(bad == [], do: "ĐẠT tất cả", else: Enum.map_join(bad, "\n", &"✗ #{&1}"))
File.mkdir_p!("tmp/event_sim")
File.write!("tmp/event_sim/report.md", out)
IO.puts(out)
IO.puts("\n#{length(jobs)} ô × #{n} trận, #{System.monotonic_time(:second) - t0} giây")
if bad != [], do: System.halt(1)
