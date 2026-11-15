defmodule HacLong.RealmLadder do
  @moduledoc """
  Đường cong sức mạnh theo mức chuyển sinh (số ở `RULES.realms`, `RULES.realms.ladder`), hàm thuần.

  Trước đây thang vùng co giãn theo phân bố chuyển sinh của server (tính lại mỗi ngày, quản trị đặt tay). Bỏ từ khi bỏ bản
  đồ chuyển sinh (DECISIONS "Bỏ thang vùng, thay bằng quái thích ứng"): mức hiệu lực của chuyển sinh k luôn là k
  (`ks/0` = thang gốc); độ khó theo sức người đánh do `HacLong.Adaptive`.
  """

  alias HacLong.Game.Data

  def rules, do: Data.rules().realms
  def ladder_rules, do: rules().ladder
  def max_realm, do: length(ladder_rules().percentiles)
  def base, do: Enum.to_list(1..max_realm())

  @doc "Mức hiệu lực các vùng 1..10 (thang gốc)."
  def ks, do: base()

  @doc "Mức hiệu lực vùng `r`: chính r."
  def k(r), do: r

  @doc """
  Hệ số theo mức `ke` (hàm thuần), đường cong hai đoạn: tới mức 10 `1 + per × ke` như vùng cũ, sau 10 dốc riêng `after`.
  `kind`: :hp (máu, thủ), :atk, :xp.
  """
  def curve(ke, kind, r \\ rules()) do
    {per, aft} =
      case kind do
        :hp -> {r.mult_per_realm, r.ladder.hp_after}
        :atk -> {r.atk_mult_per_realm, r.ladder.atk_after}
        :xp -> {r.xp_mult_per_realm, r.ladder.xp_after}
      end

    cap = r.ladder |> Map.get(:curve_knee, 10)
    1 + per * min(ke, cap) + aft * max(0, ke - cap)
  end

  @doc """
  Quái vùng chuyển sinh `spec` (dữ liệu `realms.json`) ở vùng `realm` đánh với người `cs` lần chuyển sinh (hàm thuần trên
  `ks`): dời mức thêm `k_hl − realm`, tính lại hệ số; người đánh thấp hơn mức bản đồ thì công tính tới `cs + margin`.
  Thang gốc và người không tụt hậu: trả đúng `spec` cũ.
  """
  def adjust(spec, realm, cs, ks \\ ks(), r \\ rules())

  def adjust(%{rich: ke0} = spec, realm, cs, ks, r) when is_integer(realm) and is_number(ke0) do
    delta = (Enum.at(ks, realm - 1) || realm) - realm
    ke = ke0 + delta
    lord = spec[:lord] == true
    lk = if lord, do: realm + delta, else: ke
    bm = if lord, do: r.boss_mult, else: 1

    # công chúa tể nhân riêng (`lord_atk_mult`, DECISIONS "Quái vùng chuyển sinh: bớt máu, đánh đau hơn")
    ba = if lord, do: r.lord_atk_mult, else: 1
    margin = r.ladder.underdog_margin
    atk_k = if is_integer(cs) and cs + margin < lk, do: max(cs + margin, realm * 1.0), else: lk

    if delta == 0 and atk_k == lk do
      spec
    else
      Map.merge(spec, %{
        level: spec.level + 10 * delta,
        mult: Float.round(curve(lk, :hp, r) * bm, 3),
        atk_mult: Float.round(curve(atk_k, :atk, r) * ba, 3),
        xp_mult: Float.round(curve(lk, :xp, r) * bm, 3),
        rich: if(lord, do: spec.rich + delta, else: ke),
        jewel_chance:
          min(
            r.ladder.jewel_max,
            (r.jewel_base + r.jewel_per_realm * lk) * if(lord, do: 5, else: 1)
          )
          |> Float.round(4),
        ladder: realm + delta
      })
    end
  end

  def adjust(spec, _realm, _cs, _ks, _r), do: spec
end
