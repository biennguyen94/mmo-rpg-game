defmodule HacLong.Clone do
  @moduledoc """
  Bản sao chỉ số của một nhân vật, dùng làm đối thủ máy điều khiển: Võ Đường (hình nhân, bản sao mình / người khác),
  Tứ Cực (hình nhân canh cực), đồ sát (phía bị đánh), đấu trực tiếp. Tách từ `HacLong.Arena` khi bỏ Đấu trường
  (DECISIONS "Bỏ Đấu trường, Võ Đường đánh bản sao người khác").
  """

  alias HacLong.Game.{Data, Engine}

  @doc "Bản sao chỉ số của nhân vật `p` dùng làm đối thủ trong trận."
  def opponent(p, uid) do
    d = Engine.derived(p)
    skill = hd(Data.class(p.cls).skills)

    %{
      id: "hero",
      name: p.name,
      level: p.level,
      boss: false,
      final: false,
      special: %{name: skill.name, every: 3, mult: 1.8},
      on_hit: nil,
      # cánh: % sát thương gộp vào tấn công. Phase 8: phần giảm sát thương nhận (cánh × Excellent) ở `taken`,
      # bỏ qua phòng thủ (dòng cánh) ở `ignore_def`, máu thật (trước đây gộp hấp thụ của cánh vào máu, bỏ sót Excellent)
      maxHp: d.maxHp,
      hp: d.maxHp,
      atk: round(d.atk * (1 + d.wingDmg)),
      taken: Float.round((1 - d.wingAbsorb) * (1 - d.excAbsorb) * 1.0, 4),
      ignore_def: d.ignoreDef,
      # Excellent "phản sát thương" của người đó: người đánh bản sao (đồ sát) cũng bị phản
      reflect: d.excReflect,
      def: d.def,
      crit: d.crit,
      # Phase 8: hệ số chí mạng thật của người đó (trước đây ×monster_crit_mult như quái)
      crit_mult: d.critMult,
      dodge: d.dodge,
      xp: 0,
      gold: 0,
      pvp: uid,
      look: Engine.look(p),
      # DECISIONS "Cân bằng đánh người": lớp (hệ số nhận sát thương theo lớp) và kỹ năng thật của người đó
      cls: p.cls,
      # số lần chuyển sinh: chọn dòng hệ số lớp (RULES.pvp.class_taken_by_rebirth)
      rebirths: Map.get(p, :rebirths) || 0,
      skills: Engine.copy_skills(p),
      mp: d.maxMp,
      maxMp: d.maxMp,
      mp_regen: Engine.mp_regen(p)
    }
  end
end
