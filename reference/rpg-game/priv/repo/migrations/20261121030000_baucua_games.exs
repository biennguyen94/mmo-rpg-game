defmodule HacLong.Repo.Migrations.BaucuaGames do
  # CHANGE_REASON: Bầu Cua: xem ván đã chơi (anh yêu cầu 2026-11-21). Một dòng mỗi ván mở bát có người thật; `player_ids` là
  # người thật (chỉ họ xem được), `data` giữ 3 hột, tiền đặt từng ô, ăn / thua của cả bàn (kể cả máy).
  use Ecto.Migration

  def change do
    create table(:baucua_games) do
      add :room_id, :string, null: false
      add :ref, :string, size: 120, null: false
      add :player_ids, {:array, :integer}, null: false, default: []
      add :data, :map, null: false
      timestamps(type: :utc_datetime, updated_at: false)
    end

    create unique_index(:baucua_games, [:ref])
    create index(:baucua_games, [:player_ids], using: :gin)
  end
end
