defmodule HacLong.Season do
  @moduledoc """
  Lịch mùa (`RULES.season`): mùa dài `weeks` tuần tính từ `anchor` (thứ Hai, giờ Việt Nam). Xếp hạng Chiến Trường
  theo mùa dùng lịch này (trước là lịch mùa đấu trường, DECISIONS "Bỏ Đấu trường, Võ Đường đánh bản sao người khác").
  """

  alias HacLong.Game.{Daily, Data}

  @season Data.rules().season
  @anchor Date.from_iso8601!(@season.anchor)

  @doc "Số mùa của ngày `date` (giờ Việt Nam; mùa 0 bắt đầu ở `anchor`)."
  def current(date \\ nil) do
    date = date || Date.from_iso8601!(Daily.today())
    max(0, div(Date.diff(date, @anchor), days()))
  end

  @doc "Lúc mùa `n` kết thúc (unix, 0 giờ sáng giờ Việt Nam ngày đầu mùa sau)."
  def ends(n) do
    Date.add(@anchor, (n + 1) * days())
    |> DateTime.new!(~T[00:00:00], "Etc/UTC")
    |> DateTime.to_unix()
    |> Kernel.-(7 * 3600)
  end

  @doc "Số ngày một mùa."
  def days, do: @season.weeks * 7
end
