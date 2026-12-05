defmodule HacLong.Repo.Migrations.ArenaSeasons do
  @moduledoc "Đấu trường: mùa giải (A1), nhật ký phòng thủ + Phục thù (A5). DECISIONS \"Đấu trường: mùa, xếp hạng theo CS, Phục thù\"."
  use Ecto.Migration

  def change do
    alter table(:pvp) do
      # mùa của s_wins / s_losses (mùa khác mùa hiện tại thì coi như 0)
      add :season, :integer, null: false, default: 0
      add :s_wins, :integer, null: false, default: 0
      add :s_losses, :integer, null: false, default: 0
    end

    # mùa đã chốt (trao thưởng, kéo điểm về 1000); khóa chính chống chốt hai lần
    create table(:arena_seasons, primary_key: false) do
      add :season, :integer, primary_key: true
      add :closed_at, :utc_datetime, null: false
    end

    # mỗi lần bản sao của `defender_id` bị thách đấu
    create table(:arena_log) do
      add :attacker_id, references(:users, on_delete: :delete_all), null: false
      add :defender_id, references(:users, on_delete: :delete_all), null: false
      add :attacker_name, :string, null: false
      # người thách đấu thắng
      add :won, :boolean, null: false
      # điểm người phòng thủ đổi
      add :delta, :integer, null: false
      add :revenge, :boolean, null: false, default: false
      add :revenged, :boolean, null: false, default: false
      add :inserted_at, :utc_datetime, null: false
    end

    create index(:arena_log, [:defender_id, :inserted_at])
  end
end
