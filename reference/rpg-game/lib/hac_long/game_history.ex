defmodule HacLong.GameHistory do
  @moduledoc """
  Dọn "Ván đã chơi" của sòng bài (DECISIONS "Giới hạn ván đã chơi", anh chọn A 2026-11-22): bảng `tienlen_games`,
  `xidach_games`, `baucua_games`, `loto_games`. Mỗi đêm lúc `RULES.game_history.prune_hour` giờ Việt Nam xóa ván:

  - cũ hơn `keep_days` ngày, hoặc
  - không còn nằm trong `keep_per_player` ván gần nhất của **bất kỳ** người chơi thật nào trong ván đó (ván chung chỉ mất
    khi người cuối cùng còn giữ nó cũng đã chơi thêm đủ `keep_per_player` ván).

  Danh sách "Ván đã chơi" mỗi trò hiện đúng `keep_per_player` ván gần nhất. Tắt khi chạy test (`config :hac_long,
  :game_history, auto: false`); quản trị / script gọi `prune/1` trực tiếp được.
  """
  use GenServer
  require Logger

  alias HacLong.Repo

  @tables ~w(tienlen_games xidach_games baucua_games loto_games)
  # giờ Việt Nam = UTC + 7
  @vn_offset_s 7 * 3600

  def cfg, do: HacLong.Game.Data.rules().game_history
  def tables, do: @tables

  def start_link(_), do: GenServer.start_link(__MODULE__, nil, name: __MODULE__)

  @impl true
  def init(nil) do
    if auto?(), do: schedule()
    {:ok, nil}
  end

  @impl true
  def handle_info(:prune, st) do
    try do
      r = prune()
      Logger.info("Ván đã chơi: dọn #{inspect(r)}")
    rescue
      e -> Logger.error("Ván đã chơi: dọn lỗi " <> Exception.message(e))
    end

    schedule()
    {:noreply, st}
  end

  defp auto?, do: Application.get_env(:hac_long, :game_history, [])[:auto] != false

  defp schedule, do: Process.send_after(self(), :prune, ms_until_next(DateTime.utc_now()))

  @doc "Mili giây từ `now` (UTC) tới lần dọn kế tiếp (`prune_hour` giờ Việt Nam)."
  def ms_until_next(now) do
    vn = DateTime.add(now, @vn_offset_s, :second)

    today = %{
      (DateTime.to_date(vn)
       |> DateTime.new!(Time.new!(cfg().prune_hour, 0, 0)))
      | time_zone: "Etc/UTC"
    }

    target =
      if DateTime.compare(today, vn) == :gt, do: today, else: DateTime.add(today, 86_400, :second)

    max(1000, DateTime.diff(target, vn, :millisecond))
  end

  @doc """
  Dọn cả 3 bảng theo luật trên (`now`: mốc tính `keep_days`, mặc định bây giờ). Trả `%{bảng => số ván đã xóa}`.
  """
  def prune(now \\ DateTime.utc_now()) do
    c = cfg()

    cutoff =
      now
      |> DateTime.add(-c.keep_days * 86_400, :second)
      |> DateTime.to_naive()
      |> NaiveDateTime.truncate(:second)

    Map.new(@tables, fn t -> {t, prune_table(t, cutoff, c.keep_per_player)} end)
  end

  # một ván còn giữ nếu ít nhất một người chơi thật trong ván có ít hơn `keep` ván mới hơn nó (cùng bảng)
  defp prune_table(t, cutoff, keep) do
    sql = """
    DELETE FROM #{t} g
    WHERE g.inserted_at < $1
       OR NOT EXISTS (
         SELECT 1 FROM unnest(g.player_ids) AS u(id)
         WHERE (SELECT count(*) FROM #{t} g2 WHERE g2.player_ids @> ARRAY[u.id] AND g2.id > g.id) < $2
       )
    """

    %{num_rows: n} = Repo.query!(sql, [cutoff, keep])
    n
  end
end
