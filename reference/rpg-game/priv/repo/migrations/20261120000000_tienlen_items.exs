defmodule HacLong.Repo.Migrations.TienlenItems do
  # CHANGE_REASON: cửa hàng Tiến Lên (mặt sau lá bài, bàn chơi; port TienLen.Shop của repo Tiến Lên Miền Nam, anh yêu
  # cầu 2026-11-20). Một dòng mỗi món nhân vật đã mua; `equipped` = đang dùng (mỗi loại một món).
  use Ecto.Migration

  def change do
    create table(:tienlen_items, primary_key: false) do
      add :user_id, references(:users, on_delete: :delete_all), null: false, primary_key: true
      add :item_id, :string, null: false, primary_key: true
      add :equipped, :boolean, null: false, default: false
      add :inserted_at, :utc_datetime, null: false
    end
  end
end
