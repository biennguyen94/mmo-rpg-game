defmodule HacLong.Game.CsScale do
  @moduledoc """
  Quái bản đồ thường co giãn theo số lần chuyển sinh của người đánh (DECISIONS "Quái co giãn theo chuyển sinh người
  đánh"; số ở `RULES.cs_scale`). Hàm thuần, gọi lúc vào trận.

  Người chuyển sinh k (k ≥ 1) gặp quái cấp L "bản CS k": mức hiệu lực `e = k_hl(k) × ramp(L)` (`k_hl`: thang vùng co
  giãn theo server, `HacLong.RealmLadder.k/1`; `ramp(L)` = min(1, L / `full_level`): mới chuyển sinh về cấp thấp, đồ cấp
  thấp nên quái chỉ mạnh lên dần, tới cấp `full_level` thì đủ mức). Máu, thủ × đường cong máu của thang vùng ở mức e,
  công × đường cong công, kinh nghiệm × đường cong kinh nghiệm, rơi đồ / ngọc như vùng chuyển sinh mức e. Cấp hiện không đổi.
  """

  alias HacLong.Game.Data
  alias HacLong.RealmLadder

  def rules, do: Data.rules().cs_scale

  @doc "Mức hiệu lực cho người chuyển sinh `k` đánh quái cấp `lv` (0 = không co giãn)."
  def level(k, lv, ks \\ RealmLadder.ks(), r \\ rules())
  def level(k, _lv, _ks, _r) when not is_integer(k) or k <= 0, do: 0.0

  def level(k, lv, ks, r) do
    kh = Enum.at(ks, k - 1) || k + ((List.last(ks) || length(ks)) - length(ks))
    kh * min(1.0, max(lv, 1) / r.full_level)
  end

  @doc "Quái `spec` (cấp `spec.level`) bản cho người chuyển sinh `k`; k = 0 thì giữ nguyên."
  def adjust(spec, k, ks \\ RealmLadder.ks(), r \\ rules(), rr \\ RealmLadder.rules()) do
    e = level(k, spec.level, ks, r)

    if e <= 0 do
      spec
    else
      m = Map.get(spec, :mult, 1)

      Map.merge(spec, %{
        mult: Float.round(m * RealmLadder.curve(e, :hp, rr), 3),
        atk_mult: Float.round(Map.get(spec, :atk_mult, m) * RealmLadder.curve(e, :atk, rr), 3),
        xp_mult: Float.round(Map.get(spec, :xp_mult, m) * RealmLadder.curve(e, :xp, rr), 3),
        rich: max(Map.get(spec, :rich, 0), e),
        jewel_chance:
          max(
            Map.get(spec, :jewel_chance) || 0,
            min(rr.ladder.jewel_max, rr.jewel_base + rr.jewel_per_realm * e)
          )
          |> Float.round(4),
        cs_level: Float.round(e, 2)
      })
    end
  end
end
