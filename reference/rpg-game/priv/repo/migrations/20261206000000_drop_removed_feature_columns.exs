defmodule HacLong.Repo.Migrations.DropRemovedFeatureColumns do
  # DECISIONS "Dọn dẹp sau rà soát (2026-12-05)": cột / bảng của tính năng đã bỏ, không còn code đọc ghi
  # (Rương Gia Truyền: `chest_day`; Nhà: `furniture`, `decor`, `home_likes`; Đài Phúc Lành: `blessing`).
  use Ecto.Migration

  def up do
    alter table(:characters) do
      remove :chest_day
      remove :furniture
      remove :decor
      remove :blessing
    end

    drop table(:home_likes)
  end

  def down do
    alter table(:characters) do
      add :chest_day, :string
      add :furniture, :map, null: false, default: %{}
      add :decor, {:array, :map}, null: false, default: []
      add :blessing, :map
    end

    create table(:home_likes, primary_key: false) do
      add :owner_id, references(:users, on_delete: :delete_all), null: false
      add :liker_id, references(:users, on_delete: :delete_all), null: false
      timestamps(type: :utc_datetime, updated_at: false)
    end

    create unique_index(:home_likes, [:owner_id, :liker_id])
  end
end
