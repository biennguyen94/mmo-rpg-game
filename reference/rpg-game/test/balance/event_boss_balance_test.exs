defmodule HacLong.EventBossBalanceTest do
  @moduledoc """
  Trùm sự kiện nhiều người (DECISIONS "Mô phỏng trùm sự kiện nhiều người"): mọi sự kiện (Thạch Long Ẩn, trùm Quảng
  Trường Quỷ, Hiệp Sĩ Máu, Kundun) × mốc CS 0–10 × đội hình (yếu / khá / mạnh xen kẽ, 1–6 người, vào trễ, đổi thứ tự),
  đánh bằng engine thật (`HacLong.Game.EventSim`), phải đạt mọi tiêu chí "hấp dẫn" ở `EventCases.violations/1`
  (scripts/balance/event_cases.exs). Chạy riêng (~2–3 phút):

      mix test --only balance test/balance/event_boss_balance_test.exs
      EVENT_N=20 mix test --only balance test/balance/event_boss_balance_test.exs   (nhiều trận hơn mỗi ô)

  Lỗi thì xem bảng đầy đủ: `mix run --no-start scripts/balance/event_sim.exs` (tmp/event_sim/report.md).
  """
  use ExUnit.Case, async: false

  @moduletag :balance
  @moduletag timeout: :infinity

  Code.require_file("scripts/balance/event_cases.exs")

  test "mọi sự kiện × mốc × đội hình đạt tiêu chí hấp dẫn" do
    n = String.to_integer(System.get_env("EVENT_N") || "20")
    cache = EventCases.cache()

    jobs =
      for e <- HacLong.Game.EventSim.events(),
          k <- EventCases.tiers(),
          c <- EventCases.comps(e),
          do: {e, k, c}

    res =
      jobs
      |> Task.async_stream(
        fn {e, k, {label, _, _} = c} ->
          {{e, k, label}, EventCases.measure(cache, e, k, c, n)}
        end,
        timeout: :infinity,
        max_concurrency: System.schedulers_online()
      )
      |> Map.new(fn {:ok, r} -> r end)

    bad = EventCases.violations(res)
    assert bad == [], "#{length(bad)} tiêu chí không đạt:\n" <> Enum.join(bad, "\n")
  end
end
