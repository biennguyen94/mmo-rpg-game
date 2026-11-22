defmodule HacLong.Game.SlayDuel do
  @moduledoc """
  Một trận đồ sát mô phỏng giữa hai nhân vật, cả hai đều đánh như người (DECISIONS "Võ Đường: vòng tròn theo luật đồ sát"):
  đúng đường server của đồ sát (`Session.slay_turn`): mỗi bên đánh bản sao (`Slay.opponent`) của bên kia trong trận của
  mình, luân phiên lượt (người tấn công đi trước, đòn mở màn × `RULES.slay.first_strike_mult`), trạng thái trận mỗi bên
  giữ qua lượt (`Engine.pvp_fx`), hiệu ứng chéo (`pvp_aim` / `pvp_turn_start` / `pvp_take_debuffs` / `pvp_defend` /
  `pvp_receive`). Máu dưới một nửa thì uống bình máu, hết MP cho mọi kỹ năng đã hồi chiêu thì uống bình mana.

  Cùng cách với `scripts/pvp/sim.exs` (`SlaySim.fight/2`, `POT=1`) — công cụ chỉnh bảng hệ số lớp — để số đo ở trang
  Quản trị khớp với bảng.
  """

  alias HacLong.Game.{Commands, Data, Engine}
  alias HacLong.Slay

  # như Session.slay_turn: máu bản sao đệm trong lượt để biết đủ sát thương (cả phần lố)
  @pad 10_000_000
  @cap 200

  @doc "Một trận, `a` đánh trước. Trả 1 (`a` thắng), 2 (`b` thắng) hoặc `:draw` (quá #{@cap} lượt)."
  def fight(a, b) do
    ps = %{1 => enter(a, b, 2), 2 => enter(b, a, 1)}
    chars = %{1 => a, 2 => b}
    loop(ps, chars, %{1 => ps[1].hp, 2 => ps[2].hp}, %{1 => nil, 2 => nil}, 1, 0)
  end

  defp enter(p, foe, uid) do
    {_, p} = Engine.start_with_monster(p, 0, Slay.opponent(foe, uid))
    b = Map.merge(p.battle, %{live: true, encounter: %{slay: 1, foe: uid, mine: false, until: 0}})
    %{p | battle: b}
  end

  defp loop(_ps, _c, _hp, _fx, _uid, n) when n >= @cap, do: :draw

  defp loop(ps, chars, hp, fx, uid, n) do
    foe_id = 3 - uid

    p =
      %{ps[uid] | hp: hp[uid]}
      |> put_in([:battle, :monster, :hp], hp[foe_id] + @pad)
      |> put_in([:battle, :log], [])
      |> Engine.pvp_put_fx(fx[uid])

    foe = Engine.pvp_victim(chars[foe_id], fx[foe_id], hp[foe_id])
    p = p |> Engine.pvp_aim(foe) |> Engine.pvp_turn_start()
    p2 = if p.hp > 0, do: turn(p), else: p

    raw = hp[foe_id] + @pad - p2.battle.monster.hp
    raw = if n == 0, do: round(raw * Data.rules().slay.first_strike_mult), else: raw

    {p2, debuffs} = Engine.pvp_take_debuffs(p2)
    {foe2, _real} = Engine.pvp_defend(foe, raw)
    foe2 = Engine.pvp_receive(foe2, debuffs)

    hp = %{uid => max(p2.hp, 0), foe_id => max(foe2.hp, 0)}
    fx = %{fx | uid => Engine.pvp_fx(p2), foe_id => Engine.pvp_fx(foe2)}
    ps = Map.put(ps, uid, p2)

    cond do
      hp[foe_id] <= 0 -> uid
      hp[uid] <= 0 -> foe_id
      true -> loop(ps, chars, hp, fx, foe_id, n + 1)
    end
  end

  # lượt của một bên: bình máu dưới nửa máu, bình mana khi hết MP, còn lại đánh (kỹ năng mạnh nhất)
  defp turn(p) do
    {act, sk} = Engine.auto_strike(p)
    pot? = p.hp < Engine.derived(p).maxHp * 0.5 and Map.get(p.inv, "potion_l", 0) > 0

    mana? =
      sk == nil and Map.get(p.inv, "mana_l", 0) > 0 and
        Enum.any?(
          Engine.skills(p),
          &(Engine.cooldown(p, &1.id) == 0 and (p.mp || 0) < Engine.skill_mp(p, &1))
        )

    strike = if sk, do: %{"act" => "skill", "skill" => sk}, else: %{"act" => act}

    cmd =
      cond do
        pot? -> %{"act" => "potion"}
        mana? -> %{"act" => "mana"}
        true -> strike
      end

    {r, p2} = Commands.run(p, cmd)
    # bình chưa dùng được (RULES.pvp.potion_cd / potion_max) thì đánh
    if r[:ok] == false, do: elem(Commands.run(p, strike), 1), else: p2
  end
end
