defmodule HacLong.Bots.Guilds do
  @moduledoc """
  Bang của bot (DECISIONS "Bang của bot", `RULES.bots.guilds`): để bot vào được Công Thành Chiến (chỉ bang đã đăng ký).

  - `ensure/1` (gọi lúc khởi động bot): mỗi bang trong `list` chưa có thì lập (không tốn vàng), bang chủ là bot đầu tiên
    chưa ở bang nào. Tên / ký hiệu đã có người dùng (bang người thật) thì bỏ qua bang đó.
  - Bot chưa ở bang nào được chia đều vào các bang bot còn chỗ (sức chứa `Guilds.capacity/1` theo quỹ, như người
    thật). Bot đã ở bang (kể cả bang khác) giữ nguyên; bang người thật không bị đụng tới.
  """
  import Ecto.Query
  require Logger

  alias HacLong.{Guilds, Repo}
  alias HacLong.Game.Names

  @list HacLong.Game.Data.rules().bots.guilds.list

  @doc "Các bang bot trong luật: `[%{name, tag}]`."
  def list, do: @list

  @doc "Lập các bang bot còn thiếu, xếp bot `uids` chưa có bang vào. Trả `[{tag, id bang, số bot mới vào}]`."
  def ensure(uids) do
    free = Enum.reject(uids, &Guilds.member_of/1)

    {free, gids} =
      Enum.reduce(@list, {free, []}, fn g, {free, acc} ->
        case gid_of(g) do
          {:ok, gid} ->
            {free, [{g.tag, gid} | acc]}

          :missing when free != [] ->
            [leader | rest] = free
            {rest, [{g.tag, create(g, leader)} | acc]}

          _ ->
            {free, acc}
        end
      end)

    gids = Enum.reverse(gids)

    # chia đều: mỗi bot vào bang bot đang ít người nhất còn chỗ
    slots = Map.new(gids, fn {_tag, gid} -> {gid, {members(gid), cap(gid)}} end)

    {_, picks} =
      Enum.reduce(free, {slots, []}, fn uid, {slots, acc} ->
        case slots
             |> Enum.filter(fn {_, {n, c}} -> n < c end)
             |> Enum.min_by(fn {gid, {n, _}} -> {n, gid} end, fn -> nil end) do
          nil -> {slots, acc}
          {gid, {n, c}} -> {Map.put(slots, gid, {n + 1, c}), [{gid, uid} | acc]}
        end
      end)

    by_gid = Enum.group_by(picks, &elem(&1, 0), &elem(&1, 1))
    Enum.each(by_gid, fn {gid, uids} -> add(gid, uids) end)
    for {tag, gid} <- gids, do: {tag, gid, length(Map.get(by_gid, gid, []))}
  rescue
    e ->
      Logger.warning("bang bot: " <> Exception.message(e))
      []
  end

  # bang bot đã có (`{:ok, id}`), chưa có (`:missing`), hoặc tên / ký hiệu thuộc bang người thật (`:taken`)
  defp gid_of(g) do
    rows =
      Repo.all(
        from x in "guilds",
          where: x.tag == ^g.tag or x.name_key == ^Names.key(g.name),
          select: {x.id, x.tag, x.leader_id}
      )

    case rows do
      [] ->
        :missing

      [{id, tag, leader}] when tag == g.tag ->
        if HacLong.Bots.bot?(leader), do: {:ok, id}, else: :taken

      _ ->
        :taken
    end
  end

  defp members(gid),
    do: Repo.one(from m in "guild_members", where: m.guild_id == ^gid, select: count())

  defp cap(gid) do
    fund = Repo.one(from x in "guilds", where: x.id == ^gid, select: x.fund) || 0
    Guilds.capacity(Guilds.level(fund))
  end

  defp create(g, leader) do
    now = DateTime.utc_now() |> DateTime.truncate(:second)

    {:ok, gid} =
      Repo.transaction(fn ->
        {1, [%{id: gid}]} =
          Repo.insert_all(
            "guilds",
            [
              %{
                name: g.name,
                name_key: Names.key(g.name),
                tag: g.tag,
                leader_id: leader,
                inserted_at: now
              }
            ],
            returning: [:id]
          )

        Repo.insert_all("guild_members", [
          %{user_id: leader, guild_id: gid, role: "leader", inserted_at: now}
        ])

        gid
      end)

    HacLong.Game.Session.refresh_guild(leader)
    gid
  end

  defp add(gid, uids) do
    now = DateTime.utc_now() |> DateTime.truncate(:second)

    Repo.insert_all(
      "guild_members",
      Enum.map(uids, &%{user_id: &1, guild_id: gid, role: "member", inserted_at: now})
    )

    Enum.each(uids, &HacLong.Game.Session.refresh_guild/1)
  end
end
