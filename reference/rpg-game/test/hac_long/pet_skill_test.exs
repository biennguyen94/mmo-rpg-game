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

  # anh hỏi 2026-11-22: chí mạng có áp cho Hắc Long Hỏa Chưởng và các kỹ năng khác không
  test "chí mạng áp cho mọi kỹ năng gây sát thương của 4 lớp (lớp, tháp, Hỏa Chưởng), nhân đủ mọi đòn" do
    for cls <- ~w(dk dw elf mg) do
      {_, p} = Commands.run(nil, %{"act" => "create", "name" => "Cm#{cls}", "cls" => cls})

      p =
        %{p | level: 400, mp: 99_999}
        |> Map.put(:tower_best, 999)
        |> Map.put(:pets, [PetSkill.pet()])
        |> Map.put(:pet, PetSkill.pet())

      # kỹ năng luôn chí mạng (vd Tam Tiễn: hiệu ứng backstab `always_crit`)
      always =
        Map.new(
          Engine.copy_skills(
            Map.put(p, :skill_set, Enum.map(Engine.available_skills(p), & &1.id))
          ),
          &{&1.id, &1.crit}
        )

      checked =
        for k <- Engine.available_skills(p) do
          hit = fn roll ->
            q = Map.put(p, :skill_set, [k.id])
            {_, q} = Engine.start_with_monster(q, 1, HacLong.Game.Training.bag(0))
            HacLong.Game.Rng.put_sequence([roll])
            {_, q} = Engine.act(q, "skill", k.id)
            HacLong.Game.Rng.clear()

            Enum.find(
              q.battle.log,
              &(&1[:who] == "me" and &1[:act] == k.name and is_integer(&1[:dmg]))
            )
          end

          crit = hit.(0.0)
          plain = hit.(0.999)

          # kỹ năng không gây sát thương (hồi máu, buff…) thì bỏ qua
          if crit && plain do
            assert crit[:crit] == true, "#{cls} #{k.name}: ép chí mạng mà không chí mạng"

            assert plain[:crit] in [false, nil] or always[k.id] == true,
                   "#{cls} #{k.name}: không ép mà vẫn chí mạng"

            if plain[:crit] != true,
              do:
                assert(
                  crit.dmg > plain.dmg,
                  "#{cls} #{k.name}: chí mạng không mạnh hơn (#{crit.dmg} ≤ #{plain.dmg})"
                )

            k.id
          end
        end

      # Hỏa Chưởng và đủ kỹ năng lớp / tháp thật sự đã được kiểm (không bị bỏ qua)
      assert PetSkill.id() in checked, "#{cls}: Hỏa Chưởng không được kiểm"

      assert Enum.count(checked, & &1) >= 5,
             "#{cls}: chỉ kiểm #{Enum.count(checked, & &1)} kỹ năng"
    end
  end
end
