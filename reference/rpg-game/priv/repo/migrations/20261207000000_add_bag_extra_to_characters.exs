defmodule HacLong.Repo.Migrations.AddBagExtraToCharacters do
  # CHANGE_REASON: Túi mở rộng (anh yêu cầu 2026-12-05, DECISIONS "Túi mở rộng"): số bậc túi mở rộng đã mua của nhân
  # vật (`RULES.loot.bag_expand`); 0 = chỉ túi chính.
  use Ecto.Migration

  def change do
    alter table(:characters) do
      add :bag_extra, :integer, null: false, default: 0
    end
  end
end
