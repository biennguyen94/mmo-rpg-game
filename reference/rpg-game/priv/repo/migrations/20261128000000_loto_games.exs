defmodule HacLong.Repo.Migrations.LotoGames do
  # CHANGE_REASON: Lô tô (anh duyệt đề xuất, 2026-11-28): xem ván đã chơi như Bầu Cua. Một dòng mỗi ván có người thật mua tờ;
  # `player_ids` là người thật (chỉ họ xem được), `data` giữ số đã hô, người kinh, tờ / tiền / ăn thua từng người, phần hệ thống.
  use Ecto.Migration

  def change do
    create table(:loto_games) do
      add :room_id, :string, null: false
      add :ref, :string, size: 120, null: false
      add :player_ids, {:array, :integer}, null: false, default: []
      add :data, :map, null: false
      timestamps(type: :utc_datetime, updated_at: false)
    end

    create unique_index(:loto_games, [:ref])
    create index(:loto_games, [:player_ids], using: :gin)
  end
end
