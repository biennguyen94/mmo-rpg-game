defmodule HacLong.Game.CsScale do
  @moduledoc """
  Quái bản đồ thường co giãn theo số lần chuyển sinh của người đánh (DECISIONS "Quái co giãn theo chuyển sinh người
  đánh"; số ở `RULES.cs_scale`). Hàm thuần, gọi lúc vào trận.

  Người chuyển sinh k (k ≥ 1) gặp quái cấp L "bản CS k": mức hiệu lực `e = k_hl(k) × ramp(L)` (`k_hl`: thang vùng co
  giãn theo server, `HacLong.RealmLadder.k/1`; `ramp(L)` = min(1, L / `full_level`): mới chuyển sinh về cấp thấp, đồ cấp
  thấp nên quái chỉ mạnh lên dần, tới cấp `full_level` thì đủ mức). Máu, thủ × đường cong máu của thang vùng ở mức e,
  công × đường cong công, kinh nghiệm × đường cong kinh nghiệm, rơi đồ / ngọc như vùng chuyển sinh mức e; máu thêm
  × (1 + `hp_extra` × e) (chỉ máu). Cấp hiện không đổi.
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
        # máu thêm theo mức (DECISIONS "Quái theo chuyển sinh: thêm máu"): kỹ năng Tháp làm trận quá ngắn; công, thủ giữ
        hp_mult: Float.round(Map.get(spec, :hp_mult, 1) * (1 + Map.get(r, :hp_extra, 0) * e), 3),
        atk_mult: Float.round(Map.get(spec, :atk_mult, m) * RealmLadder.curve(e, :atk, rr), 3),
        xp_mult: Float.round(Map.get(spec, :xp_mult, m) * RealmLadder.curve(e, :xp, rr), 3),
        rich: max(Map.get(spec, :rich, 0), e),
        jewel_chance:
          max(
            Map.get(spec, :jewel_chance) || 0,
            min(rr.ladder.jewel_max, rr.jewel_base + rr.jewel_per_realm * e)
          )
          |> Float.round(4),
        cs_level: Float.round(e, 2),
        # dùng kỹ năng nhiều hơn (DECISIONS "Quái chính xác theo chuyển sinh"): `skill_chance` mỗi lượt, từ cấp
        # `skill_two_from` có 2 kỹ năng
        mskill_chance: max(Map.get(spec, :mskill_chance) || 0, Map.get(r, :skill_chance, 0)),
        mskill_count:
          if(spec.level >= Map.get(r, :skill_two_from, 999),
            do: 2,
            else: Map.get(spec, :mskill_count)
          )
      })
    end
  end

  @doc """
  Quái thường cấp thấp đánh đau hơn (DECISIONS "Quái thường: công cao hơn ở cấp thấp"; `RULES.monster.low_atk`): công ×
  `max` ở cấp ≤ `from`, giảm dần tới ×1 ở cấp `until`; máu, thủ, thưởng giữ nguyên.
  """
  def low_atk(spec) do
    r = Data.rules().monster.low_atk
    k = min(max((r.until - spec.level) / (r.until - r.from), 0), 1)
    f = 1 + (r.max - 1) * k

    if f <= 1,
      do: spec,
      else:
        Map.put(
          spec,
          :atk_mult,
          Float.round(Map.get(spec, :atk_mult, Map.get(spec, :mult, 1)) * f, 3)
        )
  end

  @doc """
  Vùng tự do (DECISIONS "Vùng tự do: quái theo cấp người đánh"): loài cấp dữ liệu `d` trên bản đồ `endgame` gặp ở cấp
  người đánh `lv` + (d − `free_mid`), trong 1..cấp tối đa; bản đồ khác (hoặc không biết cấp người đánh) giữ `d`.
  """
  def free_level(d, %{endgame: k}, lv) when is_integer(k) and is_integer(lv),
    do: min(max(lv + d - rules().free_mid, 1), HacLong.Game.Engine.max_level())

  def free_level(d, _map, _lv), do: d

  @doc """
  Cấp tính chỉ số của quái vùng tự do cấp `lv` (DECISIONS "Cấp tối đa 100: quái vùng tự do"): tới `free_stat_from` như cấp
  hiện, quá đó chỉ số lên chậm hơn: `from + free_stat_slope × (lv − from)` (slope 1 = như cấp hiện). Cấp hiện giữ nguyên
  (kinh nghiệm, vàng, rơi theo cấp hiện).
  """
  def free_stat_level(lv) do
    from = Map.get(rules(), :free_stat_from, 50)
    slope = free_stat_slope()

    # hệ số không chặn (quản trị đặt tùy ý, kể cả âm / lớn hơn 1); cấp tính chỉ số tối thiểu 1 cho công thức chỉ số quái
    if lv > from and slope != 1, do: max(1, round(from + slope * (lv - from))), else: lv
  end

  @slope_key {__MODULE__, :free_stat_slope}

  @doc """
  Hệ số `free_stat_slope` đang dùng: quản trị đặt (dòng `admin_log` op `free_stat_slope` mới nhất, giữ qua khởi động lại),
  không có thì `RULES.cs_scale.free_stat_slope`.
  """
  def free_stat_slope do
    case :persistent_term.get(@slope_key, :unset) do
      :unset ->
        v = load_slope()
        :persistent_term.put(@slope_key, v)
        v

      v ->
        v
    end
  end

  @doc "Quản trị đặt hệ số (bất kỳ số thực nào, không giới hạn); người gọi ghi `admin_log` với `params.slope`."
  def set_free_stat_slope(v) when is_number(v) do
    :persistent_term.put(@slope_key, v * 1.0)
    v * 1.0
  end

  @doc "Đọc hệ số từ chữ quản trị nhập (dấu phẩy hoặc chấm), nil nếu không phải số."
  def parse_slope(v) when is_number(v), do: v * 1.0

  def parse_slope(v) when is_binary(v) do
    case Float.parse(String.replace(String.trim(v), ",", ".")) do
      {f, ""} -> f
      _ -> nil
    end
  end

  def parse_slope(_), do: nil

  @doc "Hệ số mặc định trong `rules.json`."
  def default_free_stat_slope, do: Map.get(rules(), :free_stat_slope, 1) * 1.0

  defp load_slope do
    case HacLong.Admin.recent_op("free_stat_slope", 1) do
      [%{params: %{"slope" => v}}] when is_number(v) ->
        v * 1.0

      [%{params: %{"slope" => v}}] when is_binary(v) ->
        parse_slope(v) || default_free_stat_slope()

      _ ->
        default_free_stat_slope()
    end
  rescue
    _ -> default_free_stat_slope()
  catch
    :exit, _ -> default_free_stat_slope()
  end

  @doc "Quái `spec` đã đặt cấp vùng tự do: thêm `stat_level` (`free_stat_level/1`) khi khác cấp hiện."
  def free_stats(spec) do
    sl = free_stat_level(spec.level)

    # kinh nghiệm vẫn theo cấp hiện (`xp_level`, Engine.make_monster), chỉ máu / công / thủ theo `stat_level`
    if sl == spec.level,
      do: spec,
      else: spec |> Map.put(:stat_level, sl) |> Map.put(:xp_level, spec.level)
  end

  # ---------- Chúa tể vùng chuyển sinh ở vùng tự do (DECISIONS "Chúa tể ở vùng tự do") ----------

  @doc "Bản đồ có chúa tể vùng chuyển sinh `k` (vùng tự do `realm_KK`, DECISIONS \"Chúa tể ở vùng tự do\"), nil nếu không có."
  def lord_room(k) when is_integer(k) do
    id = "realm_" <> String.pad_leading("#{k}", 2, "0")
    if HacLong.World.Maps.get(id), do: id
  end

  @doc "Mức chúa tể của bản đồ `map_id` nếu người chuyển sinh `cs` đánh được (cs ≥ mức), không thì nil."
  def lord_level(map_id, cs) when is_integer(cs) and cs > 0 do
    case HacLong.World.Maps.get(map_id) do
      %{endgame: k, boss: %{monster: m}} when is_integer(k) and is_binary(m) and cs >= k -> k
      _ -> nil
    end
  end

  def lord_level(_map_id, _cs), do: nil

  @doc "Chúa tể (dữ liệu, đã dời theo thang vùng co giãn) người chuyển sinh `cs` gặp ở phòng trùm `map_id`, hoặc nil."
  def lord_spec(map_id, cs) do
    with k when is_integer(k) <- lord_level(map_id, cs),
         %{} = lord <- HacLong.Game.Engine.realm_lord(k) do
      lord |> RealmLadder.adjust(k, cs) |> Map.put(:lord, true)
    else
      _ -> nil
    end
  end
end
