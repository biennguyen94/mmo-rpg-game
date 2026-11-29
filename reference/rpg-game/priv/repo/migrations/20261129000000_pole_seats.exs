defmodule HacLong.Repo.Migrations.PoleSeats do
  # CHANGE_REASON: Tứ Cực (anh duyệt "tất cả như e đề xuất, làm hết", 2026-11-29): mỗi cực một ghế chủ cực giữ bằng hình
  # nhân (phân thân). `pole_seats`: một dòng mỗi cực, `data` giữ chủ cực (tên, lớp, tài khoản, từ khi, khiên, lời thách, phó
  # tướng), chuỗi thắng / lượt của người khiêu chiến, Linh Khí, chiếm đóng; `snapshot` là bản nhân vật lúc đặt hình nhân
  # (`:erlang.term_to_binary`, chỉ server đọc). `pole_history`: bia ghi danh các đời chủ cực.
  use Ecto.Migration

  def change do
    create table(:pole_seats, primary_key: false) do
      add :pole, :string, primary_key: true
      add :data, :map, null: false, default: %{}
      add :snapshot, :binary
      timestamps(type: :utc_datetime)
    end

    create table(:pole_history) do
      add :pole, :string, null: false
      add :user_id, :integer
      add :name, :string, null: false
      add :bot, :boolean, null: false, default: false
      add :since, :utc_datetime, null: false
      add :until, :utc_datetime, null: false
      add :defenses, :integer, null: false, default: 0
      add :reason, :string, null: false
      timestamps(type: :utc_datetime, updated_at: false)
    end

    create index(:pole_history, [:pole, :until])
  end
end
