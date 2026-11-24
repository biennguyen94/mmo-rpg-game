defmodule HacLong.Adaptive do
  @moduledoc """
  Quái thích ứng theo sức thật của người đánh (DECISIONS "Bỏ thang vùng, thay bằng quái thích ứng"; số mặc định ở
  `RULES.adaptive`, quản trị chỉnh ở tab Quản trị → "Quái thích ứng", lưu ở dòng `admin_log` op `adaptive_set` mới nhất).

  Lúc vào trận với quái thường trên bản đồ thường (vùng chính, bản đồ phụ, chất Việt, vùng tự do): ước tính số lượt người
  này cần để hạ quái (`HacLong.Game.Awaken.turns/2`: công, đồ, cánh, kỹ năng mạnh nhất, thông thạo, chí mạng) là t. t
  ≥ `target` (mục tiêu số lượt) thì quái giữ nguyên; t < `target` thì máu × f = min(target / t, `hp_cap`), công ×
  min(√f, `atk_cap`), kinh nghiệm và vàng × f. `target` = 0: tắt. Chỉ người đã chuyển sinh ít nhất `min_rebirths` lần. Trùm, chúa tể, quái vàng, quái đột kích, trùm đêm,
  tháp, sự kiện, Động Bí Ẩn không áp. Cùng chỗ quản trị còn mục tiêu lượt Thức Tỉnh của trùm vùng (`boss_target`) và
  chúa tể (`lord_target`), `HacLong.Game.Awaken`.
  """
  use GenServer

  alias HacLong.Game.{Awaken, Data}

  @key {__MODULE__, :settings}

  @doc "Số mặc định (`RULES.adaptive`)."
  def defaults do
    r = Data.rules().adaptive
    b = Data.rules().awaken.bosses

    %{
      target: r.target * 1.0,
      hp_cap: r.hp_cap * 1.0,
      atk_cap: r.atk_cap * 1.0,
      # Thức Tỉnh trùm vùng / chúa tể (`RULES.awaken.bosses.zone|lord.min_turns`, DECISIONS "Trùm vùng, chúa tể Thức Tỉnh")
      boss_target: b.zone.min_turns * 1.0,
      lord_target: b.lord.min_turns * 1.0
    }
  end

  @doc "Cài đặt đang dùng: `%{target, hp_cap, atk_cap, boss_target, lord_target}`."
  def settings, do: :persistent_term.get(@key, defaults())

  @doc """
  Mức sàn ô nhập của quản trị (không có mức trần, anh yêu cầu 2026-11-24): số lượt không âm (0 = tắt), trần máu / công
  không dưới 1 (dưới 1 thì quái yếu đi).
  """
  def limits,
    do: %{target: 0.0, hp_cap: 1.0, atk_cap: 1.0, boss_target: 0.0, lord_target: 0.0}

  @doc """
  Đặt cài đặt từ quản trị (`%{"target" => …, "hp_cap" => …, "atk_cap" => …}`, thiếu ô nào giữ ô đó; `"reset"` = true về
  mặc định). Trả `{:ok, settings}` hoặc `{:error, msg}`.
  """
  def set(%{"reset" => r}) when r in [true, "1", 1] do
    :persistent_term.put(@key, defaults())
    {:ok, settings()}
  end

  def set(params) when is_map(params) do
    cur = settings()

    parsed =
      Enum.reduce_while(Map.keys(limits()), {:ok, Map.merge(defaults(), cur)}, fn k, {:ok, acc} ->
        case num(params[to_string(k)]) do
          nil ->
            {:cont, {:ok, acc}}

          v ->
            lo = limits()[k]

            if v >= lo,
              do: {:cont, {:ok, Map.put(acc, k, v)}},
              else: {:halt, {:error, "#{label(k)} không được nhỏ hơn #{fmt(lo)}."}}
        end
      end)

    with {:ok, s} <- parsed do
      :persistent_term.put(@key, s)
      {:ok, s}
    end
  end

  defp fmt(x) when x == trunc(x), do: Integer.to_string(trunc(x))
  defp fmt(x), do: to_string(x)

  defp label(:target), do: "Mục tiêu số lượt"
  defp label(:hp_cap), do: "Trần máu"
  defp label(:atk_cap), do: "Trần công"
  defp label(:boss_target), do: "Mục tiêu lượt trùm vùng"
  defp label(:lord_target), do: "Mục tiêu lượt chúa tể"

  @doc """
  Trùm vùng `boss` (dữ liệu) có Thức Tỉnh với người `p` không: chỉ khi đánh lại trùm đã từng hạ (lần đầu là cửa mở vùng,
  hạ Hắc Long là thắng game: giữ nguyên) và người đó đã chuyển sinh hoặc cao hơn trùm đủ cấp.
  """
  def zone_boss_awaken?(p, boss) do
    c = Data.rules().awaken.bosses.zone

    settings().boss_target > 0 and boss.id in (Map.get(p, :bosses) || []) and
      ((Map.get(p, :rebirths) || 0) >= c.min_rebirths or p.level >= boss.level + c.level_gap)
  end

  defp num(v) when is_number(v), do: v * 1.0

  defp num(v) when is_binary(v) do
    case Float.parse(String.replace(String.trim(v), ",", ".")) do
      {f, ""} -> f
      _ -> nil
    end
  end

  defp num(_), do: nil

  @doc "Hệ số `{máu, công}` cho người cần `t` lượt (hàm thuần)."
  def factors(t, s \\ settings()) do
    if s.target > 0 and is_number(t) and t > 0 and t < s.target do
      f = min(s.target / t, s.hp_cap)
      {f, min(:math.sqrt(f), s.atk_cap)}
    else
      {1.0, 1.0}
    end
  end

  @doc "Quái `m` (đã dựng, `Engine.make_monster`) bản thích ứng với người `p` (hàm thuần trên `s`)."
  def apply(p, m, s \\ settings()) do
    {f, a} =
      if (Map.get(p, :rebirths) || 0) >= Data.rules().adaptive.min_rebirths,
        do: factors(Awaken.turns(p, m), s),
        else: {1.0, 1.0}

    if f <= 1.001 do
      m
    else
      up = fn v, k -> if is_number(v), do: round(v * k), else: v end

      Map.merge(m, %{
        maxHp: up.(m.maxHp, f),
        hp: up.(Map.get(m, :hp, m.maxHp), f),
        atk: up.(m.atk, a),
        xp: up.(m.xp, f),
        gold: up.(m.gold, f),
        adapt: Float.round(f, 2),
        adapt_atk: Float.round(a, 2)
      })
    end
  end

  # ---------- nạp cài đặt đã lưu lúc khởi động ----------

  def start_link(_), do: GenServer.start_link(__MODULE__, :ok, name: __MODULE__)

  @impl true
  def init(:ok) do
    if Application.get_env(:hac_long, :adaptive, [])[:load] != false, do: load()
    {:ok, nil}
  end

  defp load do
    case HacLong.Admin.recent_op("adaptive_set", 1) do
      [%{params: p}] when is_map(p) -> set(p)
      _ -> :ok
    end
  rescue
    _ -> :ok
  end
end
