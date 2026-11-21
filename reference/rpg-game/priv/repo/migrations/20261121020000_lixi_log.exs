defmodule HacLong.Repo.Migrations.LixiLog do
  # CHANGE_REASON: sòng bài chế độ Tết, lì xì thật trong ván (anh duyệt C2, 2026-11-21): sổ lì xì để giới hạn mỗi ngày và tra cứu.
  use Ecto.Migration

  def change do
    create table(:lixi_log) do
      add :from_id, references(:users, on_delete: :delete_all), null: false
      add :to_id, references(:users, on_delete: :delete_all), null: false
      add :amount, :bigint, null: false
      add :inserted_at, :utc_datetime, null: false
    end

    create index(:lixi_log, [:from_id, :inserted_at])
    create index(:lixi_log, [:to_id, :inserted_at])
  end
end
