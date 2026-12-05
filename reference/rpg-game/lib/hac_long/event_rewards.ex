defmodule HacLong.EventRewards do
  @moduledoc """
  C6 (DECISIONS "Tính năng C1–C6"): lịch sử thưởng sự kiện (sự kiện nào, hạng mấy, được gì).

  Ghi khi gửi thư thưởng có `event` (`HacLong.Mailbox.send/2` với khóa `event`, `rank`) và khi hạ trùm thế giới.
  Mỗi nhân vật giữ `keep` dòng mới nhất (`RULES.event_nav.history_keep`). Chỉ để xem, không đổi gì trong game.
  """
  import Ecto.Query

  alias HacLong.Repo

  defp keep, do: Map.get(HacLong.Game.Data.rules().event_nav, :history_keep, 30)

  @doc "Ghi một lần nhận thưởng. `attrs`: `rank`, `gold`, `items` (`%{id => số}`), `note`. Lỗi DB thì bỏ qua."
  def record(uid, event, attrs \\ %{})

  def record(uid, event, attrs) when is_integer(uid) and is_binary(event) do
    a = Map.new(attrs, fn {k, v} -> {to_string(k), v} end)

    items =
      for {k, n} <- a["items"] || %{}, is_integer(n), n > 0, into: %{}, do: {to_string(k), n}

    Repo.insert_all("event_rewards", [
      %{
        user_id: uid,
        event: event,
        rank: if(is_integer(a["rank"]), do: a["rank"]),
        gold: if(is_integer(a["gold"]) and a["gold"] > 0, do: a["gold"], else: 0),
        items: items,
        note: a["note"] && a["note"] |> to_string() |> String.slice(0, 200),
        inserted_at: DateTime.truncate(DateTime.utc_now(), :second)
      }
    ])

    prune(uid)
    :ok
  rescue
    _ -> :error
  end

  def record(_, _, _), do: :error

  @doc "Các lần nhận thưởng gần nhất của `uid`: `[%{event, rank, gold, items, note, at}]` (mới nhất trước)."
  def list(uid, n \\ nil) when is_integer(uid) do
    Repo.all(
      from r in "event_rewards",
        where: r.user_id == ^uid,
        order_by: [desc: r.id],
        limit: ^(n || keep()),
        select: %{
          event: r.event,
          rank: r.rank,
          gold: r.gold,
          items: r.items,
          note: r.note,
          at: type(r.inserted_at, :utc_datetime)
        }
    )
  rescue
    _ -> []
  end

  defp prune(uid) do
    old =
      from(r in "event_rewards",
        where: r.user_id == ^uid,
        order_by: [desc: r.id],
        offset: ^keep(),
        select: r.id
      )
      |> Repo.all()

    if old != [], do: Repo.delete_all(from r in "event_rewards", where: r.id in ^old)
  end
end
