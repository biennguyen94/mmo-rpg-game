defmodule HacLong.Repo.Migrations.CreateHallOfFameAndBounties do
  use Ecto.Migration

  # DECISIONS "Đài Vinh Danh": tượng dựng mỗi tuần (week = Chủ nhật dựng tượng, giờ Việt Nam), một dòng mỗi bệ.
  # DECISIONS "Bảng Truy Nã": mỗi lần treo thưởng một dòng; claimed_at / refunded_at trống = còn treo.
  def change do
    create table(:hall_of_fame) do
      add :week, :date, null: false
      add :slot, :string, null: false
      add :user_id, references(:users, on_delete: :nilify_all)
      add :name, :string, null: false
      add :cls, :string
      add :look, :map
      add :detail, :map, null: false, default: %{}
      add :inserted_at, :utc_datetime, null: false
    end

    create unique_index(:hall_of_fame, [:week, :slot])

    create table(:bounties) do
      add :target_id, references(:users, on_delete: :delete_all), null: false
      add :target_name, :string, null: false
      add :poster_id, references(:users, on_delete: :nilify_all)
      add :poster_name, :string, null: false
      add :amount, :bigint, null: false
      add :fee, :bigint, null: false
      add :expires_at, :utc_datetime, null: false
      add :claimed_by, references(:users, on_delete: :nilify_all)
      add :claimer_name, :string
      add :claimed_at, :utc_datetime
      add :refunded_at, :utc_datetime
      add :inserted_at, :utc_datetime, null: false
    end

    create index(:bounties, [:target_id], where: "claimed_at IS NULL AND refunded_at IS NULL")
    create index(:bounties, [:claimed_by, :claimed_at])
    create index(:bounties, [:expires_at], where: "claimed_at IS NULL AND refunded_at IS NULL")
  end
end
