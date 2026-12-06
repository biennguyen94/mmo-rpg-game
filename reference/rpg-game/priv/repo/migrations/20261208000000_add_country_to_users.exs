defmodule HacLong.Repo.Migrations.AddCountryToUsers do
  use Ecto.Migration

  # DECISIONS "Quốc kỳ cạnh tên": mã nước ISO 3166-1 alpha-2 (chữ thường) của tài khoản (dòng tài khoản đăng nhập,
  # nhân vật thêm dùng cờ của tài khoản); nil = không hiện cờ. country_at: lần đổi gần nhất (giới hạn đổi theo ngày).
  def change do
    alter table(:users) do
      add :country, :string, size: 2
      add :country_at, :utc_datetime
    end
  end
end
