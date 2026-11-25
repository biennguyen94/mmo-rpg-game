defmodule HacLong.Repo.Migrations.AddRespecVToCharacters do
  # CHANGE_REASON: chí mạng chủ yếu từ đồ (anh duyệt 2026-11-25, DECISIONS "Chí mạng chủ yếu từ đồ"): người đã cộng Nhanh
  # nhẹn để lấy chí mạng được đặt lại điểm miễn phí một lần. `respec_v` = phiên bản lượt miễn phí đã dùng; nhỏ hơn
  # RULES.character.free_respec thì còn lượt (nhân vật cũ mặc định 0, nhân vật mới tạo sau đổi luật đặt bằng phiên bản hiện tại).
  use Ecto.Migration

  def change do
    alter table(:characters) do
      add :respec_v, :integer, null: false, default: 0
    end
  end
end
