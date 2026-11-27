defmodule HacLong.TetCard do
  @moduledoc """
  Thiệp chúc Tết (DECISIONS "Tết: không khí, hiệu ứng, giao diện"): người chơi gửi thiệp cho bạn bè qua Hộp thư, chỉ có
  hình (mẫu thiệp `RULES.tet.cards`) và một câu chúc chọn sẵn (`RULES.tet.greetings`, không gõ tự do nên không cần kiểm
  duyệt), không kèm vàng / đồ. Chỉ khi đang Tết và mục "cards" bật; mỗi người tối đa `RULES.tet.cards_daily_max` thiệp một
  ngày (theo khung 24 giờ của `HacLong.RateLimit`).
  """
  alias HacLong.{Friends, Mailbox, RateLimit}
  alias HacLong.Game.Data
  alias HacLong.TienLen.Tet

  defp rules, do: Data.rules().tet

  def cards, do: rules()[:cards] || []

  @doc "Gửi thiệp mẫu `card` (id) kèm câu chúc thứ `wish` (chỉ số) từ `from` (uid, tên) tới bạn `to` (uid)."
  def send(from, from_name, to, card, wish) do
    c = Enum.find(cards(), &(&1.id == card))
    w = is_integer(wish) && Enum.at(rules()[:greetings] || [], wish)

    cond do
      not Tet.feature?("cards") -> {:error, "Chỉ gửi thiệp được trong dịp Tết."}
      not is_integer(to) or to == from -> {:error, "Người nhận không hợp lệ."}
      not Friends.friends?(from, to) -> {:error, "Chỉ gửi thiệp cho bạn bè."}
      c == nil or w in [nil, false] -> {:error, "Thiệp không hợp lệ."}
      true -> deliver(from, from_name, to, c, w)
    end
  end

  defp deliver(from, from_name, to, c, w) do
    max = rules()[:cards_daily_max] || 10

    case RateLimit.hit({:tet_card, from}, max, 86_400_000) do
      :ok ->
        Mailbox.send(to, %{
          subject: "🧧 Thiệp chúc Tết từ #{from_name}",
          body: "#{c.emoji} #{c.name}\n\n#{w}\n\n— #{from_name}"
        })

        {:ok, "Đã gửi #{c.name}."}

      {:error, _} ->
        {:error, "Hôm nay đã gửi đủ #{max} thiệp."}
    end
  end
end
