defmodule HacLong.Repo.Migrations.UsersUiPrefs do
  use Ecto.Migration

  # DECISIONS "Tính năng C1–C6": cài đặt giao diện lưu theo tài khoản (dòng tài khoản đăng nhập, không theo nhân vật)
  def change do
    alter table(:users) do
      add :ui_prefs, :map, null: false, default: %{}
    end
  end
end
