defmodule HacLong.PetSkillTest do
  @moduledoc "Kỹ năng thú (DECISIONS \"Kỹ năng thú: Hắc Long Hỏa Chưởng\"): có khi dắt Hắc Long Chân Thân, bỏ dắt là mất."
  use ExUnit.Case, async: false

  alias HacLong.Game.{Commands, Engine, PetSkill, QuickFight}

  defp hero(pet) do
    {_, p} = Commands.run(nil, %{"act" => "create", "name" => "Rong", "cls" => "dk"})
    %{p | level: 50, mp: 900} |> Map.put(:pets, [PetSkill.pet()]) |> Map.put(:pet, pet)
  end

  test "dắt thì có kỹ năng (bộ kỹ năng, combo); bỏ dắt thì mất ở mọi nơi" do
    id = PetSkill.id()
    p = hero(PetSkill.pet())
    assert id in Enum.map(Engine.available_skills(p), & &1.id)
    # chưa chọn bộ: tự vào bộ mang vào trận
    assert id in Enum.map(Engine.skills(p), & &1.id)
    p = Map.put(p, :skill_set, [id])
    p = Map.put(p, :auto_cfg, %{"quick" => true, "combo" => [%{"id" => id}]})
    assert QuickFight.combo(p) == [%{"id" => id, "once" => false}]

    off = Map.put(p, :pet, nil)
    refute id in Enum.map(Engine.available_skills(off), & &1.id)
    refute id in Enum.map(Engine.skills(off), & &1.id)
    assert QuickFight.combo(off) == []
    assert Engine.view(off).petSkills == [] and Engine.view(p).petSkills != []
  end

  test "đánh: 3 đòn, không hồi chiêu, hệ số quản trị chỉnh được" do
    p = hero(PetSkill.pet()) |> Map.put(:skill_set, [PetSkill.id()])
    {_, p} = Engine.start_with_monster(p, 1, HacLong.Game.Training.bag(0))
    {_, p1} = Engine.act(p, "skill", PetSkill.id())
    line = Enum.find(p1.battle.log, &(&1[:act] == PetSkill.skill().name))
    assert line && line[:hits] == 3

    unless p1.battle.over do
      {r, _} = Engine.act(p1, "skill", PetSkill.id())
      refute r[:ok] == false and r[:msg] =~ "hồi"
    end

    old = PetSkill.mult()
    assert {:ok, 3.0} = PetSkill.set_mult(3)
    assert PetSkill.skill().mult == 3.0
    assert {:error, _} = PetSkill.set_mult(99)
    PetSkill.set_mult(old)
  end
end
