defmodule HacLong.Repo.Migrations.AddLastIpToUsers do
  # CHANGE_REASON: Quản trị "Tài khoản nghi nhiều nick" (anh duyệt 2026-11-27, DECISIONS "Quản trị: 13 tính năng"): ghi IP
  # lần đăng nhập / vào game gần nhất của tài khoản để nhóm các tài khoản cùng IP. Chỉ quản trị xem.
  use Ecto.Migration

  def change do
    alter table(:users) do
      add :last_ip, :string, size: 64
    end

    create index(:users, [:last_ip])
  end
end
