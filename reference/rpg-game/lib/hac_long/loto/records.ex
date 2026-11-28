defmodule HacLong.Loto.Records do
  @moduledoc """
  Lưu ván Lô tô đã xong để xem lại (DECISIONS "Lô tô"; như `HacLong.BauCua.Records`). `HacLong.Loto.Room` gọi `record/1`
  khi xong ván; chỉ lưu khi có người thật mua tờ. Chỉ người đã mua tờ trong ván xem được.
  """
  import Ecto.Query
  require Logger

  alias HacLong.Repo

  @doc "Lưu một ván: `%{room_id, ref, mode, round, price, called, house, players: [%{id, name, bot, tickets, cost, win, net}]}`."
  def record(%{players: players} = g) do
    ids = for %{id: id} <- players, is_integer(id), do: id

    if ids == [] do
      :skipped
    else
      row = %{
        room_id: g.room_id,
        ref: g.ref,
        player_ids: Enum.uniq(ids),
        data: %{
          "mode" => to_string(g.mode),
          "round" => g.round,
          "price" => g.price,
          "called" => g.called,
          "house" => g.house,
          "players" =>
            Enum.map(players, fn p ->
              %{
                "id" => p.id,
                "name" => p.name,
                "bot" => p.bot,
                "tickets" => p.tickets,
                "cost" => p.cost,
                "win" => p.win,
                "net" => p.net || 0
              }
            end)
        },
        inserted_at: DateTime.truncate(DateTime.utc_now(), :second)
      }

      case Repo.insert_all("loto_games", [row], on_conflict: :nothing, returning: [:id]) do
        {1, [%{id: id}]} -> {:ok, id}
        _ -> :skipped
      end
    end
  rescue
    e ->
      Logger.error("Lô tô: lưu ván lỗi: " <> Exception.message(e))
      :skipped
  end

  @doc "Các ván gần nhất của `uid` (mới trước)."
  def list(uid, n \\ HacLong.GameHistory.cfg().keep_per_player) do
    from(g in "loto_games",
      where: ^uid in g.player_ids,
      order_by: [desc: g.id],
      limit: ^n,
      select: %{id: g.id, at: g.inserted_at, data: g.data}
    )
    |> Repo.all()
    |> Enum.map(&shape(&1, uid))
  end

  @doc "Ván `id` nếu `uid` đã ngồi trong đó, không thì nil."
  def get(id, uid) when is_integer(id) do
    from(g in "loto_games",
      where: g.id == ^id and ^uid in g.player_ids,
      select: %{id: g.id, at: g.inserted_at, data: g.data}
    )
    |> Repo.one()
    |> case do
      nil -> nil
      g -> shape(g, uid)
    end
  end

  def get(_id, _uid), do: nil

  defp shape(g, uid) do
    ps = g.data["players"]

    %{
      id: g.id,
      at: utc(g.at),
      mode: g.data["mode"],
      round: g.data["round"],
      price: g.data["price"],
      called: g.data["called"] || [],
      house: g.data["house"] || 0,
      winners: for(p <- ps, p["win"], do: p["name"]),
      me: Enum.find(ps, &(&1["id"] == uid)) || %{},
      players: ps
    }
  end

  # cột inserted_at lưu giờ UTC không múi giờ (NaiveDateTime): gửi đi dạng DateTime UTC ("…Z"), không thì trình duyệt
  # hiểu là giờ máy (lệch 7 tiếng) và Wire của Tiến Lên biến struct thành object ("Invalid Date")
  defp utc(%NaiveDateTime{} = n), do: DateTime.from_naive!(n, "Etc/UTC")
  defp utc(x), do: x
end
