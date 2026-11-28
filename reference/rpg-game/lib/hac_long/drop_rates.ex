defmodule HacLong.DropRates do
  @moduledoc """
  Tỉ lệ rơi ngọc, đồ quý quản trị chỉnh được (DECISIONS "Quản trị: tỉ lệ rơi"). Mỗi mục có khóa, nhóm, tên ghi rõ món rơi,
  số mặc định đọc từ `priv/game_data/` (rules.json, upgrade.json `JEWELS`). Quản trị đổi thì số mới giữ trong
  `persistent_term`, lưu ở `admin_log` (op `drop_rates_state`, dòng mới nhất là trạng thái), giữ qua khởi động lại. Chỗ rơi
  đồ đọc `rate/2` (khóa, số mặc định): chưa đổi thì đúng số trong dữ liệu.

  Tỉ lệ là xác suất 0..1 (giao diện ghi %); trọng số loại ngọc là số tương đối (≥ 0).
  """
  alias HacLong.Game.Data

  @key {__MODULE__, :overrides}

  defp r, do: Data.rules()

  defp name(id), do: (Data.item(id) || %{name: id}).name

  defp names(ids), do: ids |> Enum.map(&name/1) |> Enum.uniq() |> Enum.join(", ")

  @doc "Mọi mục: `[%{id, group, label, kind (:chance | :weight), default}]`."
  def entries do
    j = Data.jewels()
    loot = r().loot
    exc = r().excellent.chance
    anc = r().ancient.chance
    bk = r().skill_mastery.drop
    bk_name = name(r().skill_mastery.item)
    ds = r().devil_square.ticket_drop
    bc = r().blood_castle.ticket_drop
    cc = r().chaos_castle.ticket_drop
    km = r().kalima.mark_drop
    jw = names(Map.keys(j.weights) |> Enum.map(&to_string/1) |> Enum.sort())

    [
      %{
        id: "jewel_monster",
        group: "💎 Ngọc",
        kind: :chance,
        default: j.monster_chance,
        label: "Quái thường cấp ≥ #{j.monster_level} rơi 1 viên ngọc (#{jw})"
      },
      %{
        id: "jewel_boss",
        group: "💎 Ngọc",
        kind: :chance,
        default: j.boss_chance,
        label: "Trùm rơi 1 viên ngọc (#{jw})"
      }
    ] ++
      for {jid, w} <- Enum.sort_by(j.weights, &to_string(elem(&1, 0))) do
        %{
          id: "jw_#{jid}",
          group: "💎 Ngọc",
          kind: :weight,
          default: w,
          label:
            "Trọng số loại ngọc: #{name(to_string(jid))} (khi đã rơi ngọc, loại nào theo tỉ lệ trọng số)"
        }
      end ++
      [
        %{
          id: "gear_normal",
          group: "⚔ Trang bị rơi",
          kind: :chance,
          default: loot.gear_chance.normal,
          label: "Quái thường rơi 1 món trang bị"
        },
        %{
          id: "gear_elite",
          group: "⚔ Trang bị rơi",
          kind: :chance,
          default: loot.gear_chance.elite,
          label: "Quái Tinh Anh rơi 1 món trang bị"
        },
        %{
          id: "gear_night",
          group: "⚔ Trang bị rơi",
          kind: :chance,
          default: loot.gear_chance.night,
          label: "Quái Bóng Đêm rơi 1 món trang bị"
        },
        %{
          id: "gear_boss",
          group: "⚔ Trang bị rơi",
          kind: :chance,
          default: loot.gear_chance.boss,
          label: "Trùm rơi 1 món trang bị"
        },
        %{
          id: "exc_normal",
          group: "✦ Đồ Excellent",
          kind: :chance,
          default: exc.normal,
          label: "Món rơi từ quái thường là đồ Excellent"
        },
        %{
          id: "exc_elite",
          group: "✦ Đồ Excellent",
          kind: :chance,
          default: exc.elite,
          label: "Món rơi từ quái Tinh Anh là đồ Excellent"
        },
        %{
          id: "exc_night",
          group: "✦ Đồ Excellent",
          kind: :chance,
          default: exc.night,
          label: "Món rơi từ quái Bóng Đêm là đồ Excellent"
        },
        %{
          id: "exc_boss",
          group: "✦ Đồ Excellent",
          kind: :chance,
          default: exc.boss,
          label: "Món rơi từ trùm là đồ Excellent"
        },
        %{
          id: "anc_normal",
          group: "★ Đồ Thần (bộ giáp)",
          kind: :chance,
          default: anc.normal,
          label: "Món bộ giáp rơi từ quái thường là đồ Thần"
        },
        %{
          id: "anc_elite",
          group: "★ Đồ Thần (bộ giáp)",
          kind: :chance,
          default: anc.elite,
          label: "Món bộ giáp rơi từ quái Tinh Anh là đồ Thần"
        },
        %{
          id: "anc_night",
          group: "★ Đồ Thần (bộ giáp)",
          kind: :chance,
          default: anc.night,
          label: "Món bộ giáp rơi từ quái Bóng Đêm là đồ Thần"
        },
        %{
          id: "anc_boss",
          group: "★ Đồ Thần (bộ giáp)",
          kind: :chance,
          default: anc.boss,
          label: "Món bộ giáp rơi từ trùm là đồ Thần"
        },
        %{
          id: "bikip_boss",
          group: "📜 Đồ quý khác",
          kind: :chance,
          default: bk.boss,
          label: "Trùm hạ lại rơi #{bk_name} (lần đầu hạ trùm luôn rơi)"
        },
        %{
          id: "bikip_elite",
          group: "📜 Đồ quý khác",
          kind: :chance,
          default: bk.elite,
          label: "Quái Tinh Anh rơi #{bk_name}"
        },
        %{
          id: "ds_ticket",
          group: "📜 Đồ quý khác",
          kind: :chance,
          default: ds.chance,
          label:
            "Quái thường cấp ≥ #{ds.min_level} rơi mảnh vé Quảng Trường Quỷ (#{names(ds.parts)})"
        },
        %{
          id: "bc_ticket",
          group: "📜 Đồ quý khác",
          kind: :chance,
          default: bc.chance,
          label: "Quái thường cấp ≥ #{bc.min_level} rơi mảnh vé Lâu Đài Máu (#{names(bc.parts)})"
        },
        %{
          id: "cc_ticket",
          group: "📜 Đồ quý khác",
          kind: :chance,
          default: cc.chance,
          label:
            "Quái thường cấp ≥ #{cc.min_level} rơi vé Hỗn Chiến Thành (#{name(HacLong.ChaosCastle.ticket())})"
        },
        %{
          id: "kundun_mark",
          group: "📜 Đồ quý khác",
          kind: :chance,
          default: km.chance,
          label: "Quái thường cấp ≥ #{km.min_level} rơi #{name(HacLong.Game.Kalima.mark())}"
        },
        %{
          id: "potion",
          group: "📜 Đồ quý khác",
          kind: :chance,
          default: loot.potion_chance,
          label: "Quái thường rơi bình máu (theo cấp quái)"
        },
        %{
          id: "event_token",
          group: "📜 Đồ quý khác",
          kind: :chance,
          default: loot.event_token_chance,
          label: "Quái rơi vật phẩm lễ hội (khi đang có lễ hội)"
        }
      ]
  end

  @doc "Số đang dùng của mục `id`: quản trị đã đổi thì số đó, không thì `default` (số trong dữ liệu)."
  def rate(id, default) do
    case Map.fetch(overrides(), id) do
      {:ok, v} -> v
      :error -> default
    end
  end

  @doc "Trọng số loại ngọc đang dùng (`JEWELS.weights` với phần quản trị đã đổi)."
  def jewel_weights do
    o = overrides()
    Map.new(Data.jewels().weights, fn {id, w} -> {id, Map.get(o, "jw_#{id}", w)} end)
  end

  @doc "Các mục kèm số đang dùng (`value`) cho giao diện quản trị."
  def list do
    o = overrides()

    Enum.map(
      entries(),
      &Map.merge(&1, %{value: Map.get(o, &1.id, &1.default), changed: Map.has_key?(o, &1.id)})
    )
  end

  @doc "Các mục quản trị đã đổi (`%{id => số}`)."
  def overrides do
    case :persistent_term.get(@key, :unset) do
      :unset ->
        o = load()
        :persistent_term.put(@key, o)
        o

      o ->
        o
    end
  end

  defp load do
    case HacLong.Admin.recent_op("drop_rates_state", 1) do
      [%{params: %{"rates" => m}}] when is_map(m) -> clean(m)
      _ -> %{}
    end
  rescue
    _ -> %{}
  catch
    :exit, _ -> %{}
  end

  # chỉ giữ khóa đã biết, số hợp lệ
  defp clean(m) do
    kinds = Map.new(entries(), &{&1.id, &1.kind})

    for {k, v} <- m,
        Map.has_key?(kinds, k),
        is_number(v),
        ok?(kinds[k], v),
        into: %{},
        do: {k, v * 1.0}
  end

  defp ok?(:chance, v), do: v >= 0 and v <= 1
  defp ok?(:weight, v), do: v >= 0 and v <= 1_000_000

  @doc """
  Đặt số mới (`%{id => số}`; tỉ lệ 0..1, trọng số ≥ 0). Số bằng mặc định thì bỏ khỏi phần đã đổi. `reset: true` về hết
  mặc định. Trả `{:ok, phần đã đổi}` hoặc `{:error, lý do}`.
  """
  def set(%{"reset" => true}), do: put(%{})

  def set(%{"rates" => m}) when is_map(m) do
    defaults = Map.new(entries(), &{&1.id, {&1.kind, &1.default}})

    Enum.reduce_while(m, {:ok, overrides()}, fn {k, v}, {:ok, acc} ->
      case defaults[k] do
        nil ->
          {:halt, {:error, "Không có mục #{k}."}}

        {kind, d} ->
          cond do
            not is_number(v) or not ok?(kind, v) ->
              {:halt,
               {:error,
                if(kind == :chance, do: "Tỉ lệ phải từ 0 tới 100%.", else: "Trọng số phải ≥ 0.")}}

            abs(v - d) < 1.0e-9 ->
              {:cont, {:ok, Map.delete(acc, k)}}

            true ->
              {:cont, {:ok, Map.put(acc, k, v * 1.0)}}
          end
      end
    end)
    |> case do
      {:ok, o} -> put(o)
      err -> err
    end
  end

  def set(_), do: {:error, "Thiếu số."}

  defp put(o) do
    :persistent_term.put(@key, o)
    {:ok, o}
  end
end
