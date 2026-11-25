defmodule HacLong.PvpTierBalanceTest do
  @moduledoc """
  Cân bằng lớp khi đánh người theo mốc chuyển sinh — đồ sát (RULES.pvp.class_taken_by_rebirth) và Đấu trường
  (class_taken_arena_by_rebirth): mỗi mốc của bảng (0–10, 15, 20, 30, 50, 100) đo 4 lớp bằng cả nhân vật đồ ngang nhau
  (Max.tier: hồ sơ mốc / tối đa) lẫn nhân vật chơi thật từ hành trình dài (scripts/pvp/journey_chars.bin), cộng chung
  (PvpBalance.sets/0, SET=tier|journey để đo riêng): không lớp nào thắng lệch 50% quá BALANCE_TOL (mặc định 15%). Chạy lâu (vài phút) nên không chạy cùng `mix test`:
      mix test --only balance
      BALANCE_N=24 BALANCE_TOL=0.20 mix test --only balance   (nhanh hơn, ít chính xác hơn)
  Lỗi thì chạy `TUNE=1 mix run --no-start scripts/pvp/tune.exs` để có bảng gợi ý (scripts/pvp/README.md).
  """
  use ExUnit.Case, async: false

  @moduletag :balance
  @moduletag timeout: :infinity

  Code.require_file("scripts/pvp/balance.exs")

  for mode <- [:slay, :arena] do
    @mode mode
    test "#{mode}: mỗi mốc của bảng không lớp nào lệch 50% quá ngưỡng (đồ tối đa + đồ thật)" do
      check(@mode)
    end
  end

  defp check(mode) do
    n = String.to_integer(System.get_env("BALANCE_N") || "48")
    tol = String.to_float(System.get_env("BALANCE_TOL") || "0.15")
    table = PvpBalance.rules_table(mode)

    rows =
      for k <- [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 15, 20, 30, 50, 100] do
        m = PvpBalance.measure(PvpBalance.row(table, k), k, n, 1, mode)
        IO.puts("#{mode} r#{k}: #{PvpBalance.fmt_m(m)}  lệch #{round(PvpBalance.dev(m) * 100)}%")
        {k, m}
      end

    bad = for {k, m} <- rows, PvpBalance.dev(m) > tol, do: "r#{k} (#{PvpBalance.fmt_m(m)})"
    assert bad == [], "#{mode} lệch quá #{round(tol * 100)}%: #{Enum.join(bad, "; ")}"
  end
end
