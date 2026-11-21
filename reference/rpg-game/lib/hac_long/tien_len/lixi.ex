defmodule HacLong.TienLen.Lixi do
  @moduledoc """
  Lì xì thật trong ván (DECISIONS "Sòng bài: chế độ Tết", C2): người lì xì mất vàng, người nhận được vàng, đúng một lần
  (`HacLong.TienLen.Gold.settle/3`, nhật ký vàng ref `LIXI`), ghi sổ `lixi_log`. Chỉ lúc Tết; mức trong
  `RULES.tet.lixi.amounts`; mỗi ngày (giờ Việt Nam) một người gửi tối đa `daily_send_max`, nhận tối đa `daily_receive_max`.
  Bàn (Tiến Lên / Xì Dách) kiểm hai người cùng ngồi bàn trước khi gọi `give/4`.
  """
  import Ecto.Query

  alias HacLong.Repo
  alias HacLong.TienLen.{Gold, Tet}

  defp cfg, do: HacLong.Game.Data.rules().tet.lixi

  @doc "`from` lì xì `amount` vàng cho `to`. `{:ok, amount}` hoặc `{:error, lý_do}`."
  def give(from, to, amount, where \\ "") do
    c = cfg()

    cond do
      not Tet.on?() ->
        {:error, "Chỉ lì xì được trong dịp Tết."}

      not (is_integer(from) and is_integer(to)) or from == to ->
        {:error, "Chỉ lì xì cho người chơi khác trong bàn."}

      amount not in c.amounts ->
        {:error, "Mức lì xì không hợp lệ."}

      HacLong.RateLimit.hit({:lixi, from}, 1, c.cooldown_ms) != :ok ->
        {:error, "Lì xì chậm thôi."}

      sent_today(from) + amount > c.daily_send_max ->
        {:error, "Hôm nay bạn đã lì xì đủ #{c.daily_send_max} vàng, mai lì xì tiếp nhé."}

      received_today(to) + amount > c.daily_receive_max ->
        {:error, "Người này hôm nay đã nhận đủ lì xì rồi."}

      Map.get(Gold.balances([from]), from, 0) < amount ->
        {:error, "Không đủ vàng để lì xì #{amount}."}

      true ->
        key =
          "lixi:#{from}:#{to}:#{System.unique_integer([:positive, :monotonic])}:#{System.system_time(:millisecond)}"

        case Gold.settle(
               key,
               [%{from: from, to: to, amount: amount, reason: :lixi}],
               "LIXI #{where}"
             ) do
          {:ok, [%{amount: ^amount}]} ->
            Repo.insert_all("lixi_log", [
              %{
                from_id: from,
                to_id: to,
                amount: amount,
                inserted_at: DateTime.truncate(DateTime.utc_now(), :second)
              }
            ])

            {:ok, amount}

          _ ->
            {:error, "Chưa lì xì được, thử lại."}
        end
    end
  end

  # đầu ngày hôm nay (giờ Việt Nam) tính theo UTC
  defp day_start do
    {:ok, dt} = DateTime.new(Tet.today(), ~T[00:00:00], "Etc/UTC")
    dt |> DateTime.add(-7 * 3600) |> DateTime.truncate(:second)
  end

  @doc "Vàng `uid` đã lì xì hôm nay."
  def sent_today(uid), do: sum(from(l in "lixi_log", where: l.from_id == ^uid))
  @doc "Vàng `uid` đã nhận lì xì hôm nay."
  def received_today(uid), do: sum(from(l in "lixi_log", where: l.to_id == ^uid))

  defp sum(q) do
    since = day_start()

    Repo.one(from(l in q, where: l.inserted_at >= ^since, select: coalesce(sum(l.amount), 0)))
    |> to_int()
  end

  defp to_int(%Decimal{} = d), do: Decimal.to_integer(d)
  defp to_int(n), do: n
end
