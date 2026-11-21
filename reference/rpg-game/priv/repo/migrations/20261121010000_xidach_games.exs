defmodule HacLong.Repo.Migrations.XidachGames do
  # CHANGE_REASON: Xì Dách: xem ván đã chơi (anh yêu cầu 2026-11-21). Một dòng mỗi ván xong có người thật; `player_ids` là
  # người thật (chỉ họ xem được), `data` giữ bài, điểm, kết quả, tiền +/- của cả bàn (kể cả máy).
  use Ecto.Migration

  def change do
    create table(:xidach_games) do
      add :room_id, :string, null: false
      add :ref, :string, size: 120, null: false
      add :player_ids, {:array, :integer}, null: false, default: []
      add :data, :map, null: false
      timestamps(type: :utc_datetime, updated_at: false)
    end

    create unique_index(:xidach_games, [:ref])
    create index(:xidach_games, [:player_ids], using: :gin)
  end
end
