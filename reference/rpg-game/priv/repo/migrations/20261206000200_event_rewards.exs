defmodule HacLong.Repo.Migrations.EventRewards do
  use Ecto.Migration

  # DECISIONS "Tính năng C1–C6" (C6): lịch sử thưởng sự kiện của mỗi nhân vật (Menu → Sự kiện → Thưởng của tôi)
  def change do
    create table(:event_rewards) do
      add :user_id, references(:users, on_delete: :delete_all), null: false
      add :event, :string, null: false
      add :rank, :integer
      add :gold, :bigint, null: false, default: 0
      add :items, :map, null: false, default: %{}
      add :note, :string
      add :inserted_at, :utc_datetime, null: false, default: fragment("now()")
    end

    create index(:event_rewards, [:user_id, :inserted_at])
  end
end
