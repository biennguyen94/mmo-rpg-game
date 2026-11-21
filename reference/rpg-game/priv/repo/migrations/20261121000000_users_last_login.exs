defmodule HacLong.Repo.Migrations.UsersLastLogin do
  use Ecto.Migration

  # lần vào game gần nhất của tài khoản (quản trị → Tài khoản đã đăng ký)
  def change do
    alter table(:users) do
      add :last_login_at, :utc_datetime
    end
  end
end
