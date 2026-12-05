defmodule HacLong.Repo.Migrations.Battlefields do
  use Ecto.Migration

  # DECISIONS "Chiến trường bang": trận chiến trường giữa hai bang (thay chiến bang cũ; bảng guild_wars giữ để xem lại).
  # status: pending (chờ bang kia nhận) | scheduled (đã nhận, chờ giờ) | live | done | declined | expired | cancelled
  def change do
    create table(:battlefields) do
      add :a_id, references(:guilds, on_delete: :delete_all), null: false
      add :b_id, references(:guilds, on_delete: :delete_all), null: false
      add :declared_by, :bigint
      add :mode, :string, null: false
      add :size, :integer, null: false
      add :start_at, :utc_datetime, null: false
      add :answer_by, :utc_datetime, null: false
      add :status, :string, null: false
      add :room, :integer
      add :a_points, :integer, null: false, default: 0
      add :b_points, :integer, null: false, default: 0
      add :result, :string
      add :mvp_id, :bigint
      add :stats, :map, null: false, default: %{}
      add :ended_at, :utc_datetime
      add :inserted_at, :utc_datetime, null: false, default: fragment("now()")
    end

    create index(:battlefields, [:status])
    create index(:battlefields, [:a_id])
    create index(:battlefields, [:b_id])
  end
end
