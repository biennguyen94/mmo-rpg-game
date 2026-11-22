defmodule HacLong.XiDach.Records do
  @moduledoc """
  Lưu ván Xì Dách đã xong để xem lại (DECISIONS "Xì Dách: ván đã chơi"). `HacLong.XiDach.Room` gọi `record/1` lúc ván xong;
  chỉ lưu khi có người thật. Chỉ người đã ngồi trong ván xem được (`get/2`).
  """
  import Ecto.Query
  require Logger

  alias HacLong.Repo

  @doc "Lưu một ván: `%{room_id, ref, stake, round, dealer, players: [%{id, name, bot, cards, points, kind, result, delta}]}`."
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
          "stake" => g.stake,
          "round" => g.round,
          "dealer" => g.dealer,
          "players" => Enum.map(players, &player_row/1)
        },
        inserted_at: DateTime.truncate(DateTime.utc_now(), :second)
      }

      case Repo.insert_all("xidach_games", [row], on_conflict: :nothing, returning: [:id]) do
        {1, [%{id: id}]} -> {:ok, id}
        _ -> :skipped
      end
    end
  rescue
    e ->
      Logger.error("Xì Dách: lưu ván lỗi: " <> Exception.message(e))
      :skipped
  end

  defp player_row(p) do
    r = p.result

    %{
      "id" => p.id,
      "name" => p.name,
      "bot" => p.bot,
      "dealer" => p.dealer,
      "cards" => p.cards,
      "points" => p.points,
      "kind" => to_string(p.kind),
      "outcome" => r && to_string(r.outcome),
      "mult" => r && r.mult,
      "why" => r && r.why,
      "delta" => p.delta || 0
    }
  end

  @doc "Các ván gần nhất của `uid` (mới trước): `%{id, at, stake, dealer, me, players}`."
  def list(uid, n \\ HacLong.GameHistory.cfg().keep_per_player) do
    from(g in "xidach_games",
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
    from(g in "xidach_games",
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
    me = Enum.find(ps, &(&1["id"] == uid)) || %{}

    %{
      id: g.id,
      at: utc(g.at),
      stake: g.data["stake"],
      round: g.data["round"],
      dealer: Enum.find_value(ps, &(&1["dealer"] && &1["name"])),
      me: me,
      players: ps
    }
  end

  # cột inserted_at lưu giờ UTC không múi giờ (NaiveDateTime): gửi đi dạng DateTime UTC ("…Z"), không thì trình duyệt
  # hiểu là giờ máy (lệch 7 tiếng) và Wire của Tiến Lên biến struct thành object ("Invalid Date")
  defp utc(%NaiveDateTime{} = n), do: DateTime.from_naive!(n, "Etc/UTC")
  defp utc(x), do: x
end
