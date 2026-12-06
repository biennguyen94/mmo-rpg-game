defmodule HacLong.FightStyles do
  @moduledoc """
  Kiểu đánh chung một con quái và kiểu gán cho từng sự kiện (DECISIONS "Kiểu đánh chung", `RULES.fight_styles`).

  - Kiểu: `"world"` (Cổ Long: chung máu cả server), `"room"` (phòng sự kiện: ai cũng vào, chung máu, người vào sau cộng máu,
    công / thủ theo mốc chuyển sinh cao nhất), `"party"` (tổ đội: chỉ cùng tổ đội), `"solo"` (một mình, quái khóa).
  - Thông số (`params`, khóa "kiểu.tên"): mặc định trong `RULES.fight_styles.params`.
  - Sự kiện (`events`) → kiểu đang dùng, trong danh sách `allowed` của sự kiện đó.

  Quản trị đổi (`set/1`) thì giữ trong `persistent_term` và lưu ở `admin_log` (op `fight_styles_state`, dòng mới nhất là
  trạng thái), giữ qua khởi động lại; `reset/0` về mặc định.
  """
  alias HacLong.Game.Data

  @key {__MODULE__, :overrides}
  @styles ~w(world room party solo)

  # khóa → {kiểu số, nhỏ nhất, lớn nhất, nhãn}
  @limits %{
    "world.hp_per_fighter" => {:int, 0, 10_000_000, "Cổ Long: máu cộng mỗi người mới vào"},
    "world.hp_cap" => {:int, 1_000, 100_000_000, "Cổ Long: máu tối đa"},
    "world.grow_minutes" => {:num, 0, 60, "Cổ Long: số phút đầu còn cộng máu"},
    "world.hp_per_cs" =>
      {:num, 0, 5, "Cổ Long: máu cộng thêm × (1 + hệ số × chuyển sinh người vào)"},
    "world.min_minutes" => {:num, 0, 60, "Cổ Long: sống ít nhất (phút, 0 = tắt giáp)"},
    "world.join_min_share" =>
      {:num, 0, 1, "Cổ Long: phần máu tối thiểu để nhận quà tham gia (0..1)"},
    "room.per_player" => {:num, 0, 5, "Phòng sự kiện: mỗi người vào sau cộng × máu gốc"},
    "room.cap_mult" => {:num, 0, 100, "Phòng sự kiện: máu tối đa × máu gốc (0 = không giới hạn)"},
    "room.grow_s" => {:int, 0, 3600, "Phòng sự kiện: số giây đầu còn cộng máu (0 = luôn cộng)"},
    "party.share_bonus" => {:num, 0.5, 5, "Tổ đội: thưởng mỗi người × hệ số / số người"},
    "tien.soldier_hp" => {:num, 0.1, 20, "Lính Tiên nhân: máu ×"},
    "tien.soldier_atk" => {:num, 0.1, 20, "Lính Tiên nhân: công ×"},
    "tien.soldier_def" => {:num, 0.1, 20, "Lính Tiên nhân: thủ ×"},
    "tien.boss_hp" => {:num, 0.1, 20, "Tiên Tôn: máu ×"},
    "tien.boss_atk" => {:num, 0.1, 20, "Tiên Tôn: công ×"},
    "tien.boss_def" => {:num, 0.1, 20, "Tiên Tôn: thủ ×"}
  }

  # Sức quái sự kiện (DECISIONS "Quản trị chỉnh sức quái sự kiện"): mỗi sự kiện ba hệ số máu / công / thủ `ev.<id>.hp|atk|def`
  # "all": nhân thêm cho mọi sự kiện (DECISIONS "Sự kiện khó theo CS thật" G)
  @tune_events [
    {"all", "🌐 Mọi sự kiện (nhân thêm)"},
    {"ds", "😈 Quảng Trường Quỷ"},
    {"bc", "🏰 Lâu Đài Máu"},
    {"kalima", "🗿 Kalima"},
    {"cc", "⚔ Hỗn Chiến Thành"},
    {"cs", "👑 Công Thành Chiến (Vương Miện)"},
    {"bf", "💎 Chiến trường bang (Linh Thạch)"},
    {"world_boss", "🐉 Cổ Long (trùm thế giới)"},
    {"invasion", "✨ Golden Invasion (quái vàng)"},
    {"raid", "🐲 Xâm lăng (Rồng Đỏ, Phù Thủy Trắng)"}
  ]
  @ev_limits (for {id, name} <- @tune_events,
                  {k, w} <- [{"hp", "máu"}, {"atk", "công"}, {"def", "thủ"}],
                  into: %{} do
                {"ev.#{id}.#{k}", {:num, 0.1, 20, "#{name}: #{w} ×"}}
              end)
  @limits Map.merge(@limits, @ev_limits)

  @doc "Các sự kiện chỉnh được sức quái: `[{id, tên}]`."
  def tune_events, do: @tune_events

  @doc "Hệ số máu / công / thủ quản trị đặt cho quái sự kiện `id`: `%{hp, atk, def}` (mặc định 1)."
  def tune(id) do
    p = params()
    g = fn key -> p["ev.#{id}.#{key}"] || 1 end
    # hệ số chung "all" nhân thêm cho từng sự kiện
    a = fn key -> if id == "all", do: 1, else: p["ev.all.#{key}"] || 1 end
    %{hp: g.("hp") * a.("hp"), atk: g.("atk") * a.("atk"), def: g.("def") * a.("def")}
  end

  @doc """
  Nhân máu / công / thủ quái trận `p.battle.monster` theo hệ số quản trị của sự kiện `id` (`tune/1`). Gọi ngay sau khi vào
  trận, sau `Engine.scale_event/2` và trước khi dùng máu chung (phòng sự kiện) / tiếp máu dở. `hp?` false: không nhân máu
  (Cổ Long: máu chung cả server, nhân lúc xuất hiện).
  """
  def tune_battle(p, id, hp? \\ true)

  def tune_battle(%{battle: %{monster: m}} = p, id, hp?) when is_map(m) do
    t = tune(id)
    t = if hp?, do: t, else: %{t | hp: 1}

    if t.hp == 1 and t.atk == 1 and t.def == 1,
      do: p,
      else: put_in(p.battle.monster, scale_mon(m, t.hp, t.atk, t.def))
  end

  def tune_battle(p, _id, _hp?), do: p

  defp scale_mon(mon, fh, fa, fd) do
    up = fn m, key, f ->
      if is_number(m[key]) and f != 1, do: Map.put(m, key, max(1, round(m[key] * f))), else: m
    end

    mon |> up.(:maxHp, fh) |> up.(:hp, fh) |> up.(:base_max, fh) |> up.(:atk, fa) |> up.(:def, fd)
  end

  @event_names %{
    "world_boss" => "🐉 Cổ Long (trùm thế giới)",
    "event_room" => "😈 Quảng Trường Quỷ / 🏰 Lâu Đài Máu / Kalima",
    "tien_ton" => "👑 Tiên Tôn (Tứ Cực)",
    "tien_nhan" => "🌫 Lính Tiên nhân (Tứ Cực)",
    "invasion" => "✨ Quái vàng Golden Invasion",
    "map" => "Quái thường, trùm vùng trên bản đồ"
  }

  @style_names %{
    "world" => "Kiểu Cổ Long",
    "room" => "Kiểu phòng sự kiện",
    "party" => "Kiểu tổ đội",
    "solo" => "Một mình"
  }

  defp rules, do: Data.rules().fight_styles

  @doc "Thông số đang dùng (`\"room.per_player\"` …)."
  def get(k), do: Map.get(params(), k)

  def params do
    o = overrides()
    Map.merge(str_keys(rules().params), o["params"] || %{})
  end

  @doc "Kiểu đang dùng của sự kiện `ev` (\"tien_ton\" …)."
  def style(ev) do
    d = str_keys(rules().events)
    Map.get(overrides()["events"] || %{}, ev) || Map.get(d, ev) || "party"
  end

  @doc "Cấu hình Cổ Long (`hp_per_fighter`, `hp_cap`, `grow_minutes`, `join_min_share`) đã áp phần quản trị đổi."
  def world do
    p = params()

    %{
      hp_per_fighter: p["world.hp_per_fighter"],
      hp_cap: p["world.hp_cap"],
      grow_minutes: p["world.grow_minutes"],
      hp_per_cs: p["world.hp_per_cs"] || 0,
      min_minutes: p["world.min_minutes"] || 0,
      join_min_share: p["world.join_min_share"],
      join_items: Data.rules().world_boss.join_items
    }
  end

  @doc """
  Kiểu phòng sự kiện: người vào sau làm máu chung từ `before` thành `joined_pool` (`%{max, hp, joined}`, `HacLong.Game.Awaken.join/3`);
  chỉ cộng máu trong `room.grow_s` giây đầu kể từ lúc trận mở (`started_ms`, 0 = luôn cộng) và máu tối đa không quá
  `room.cap_mult` × máu gốc `base` (0 = không giới hạn). Trả pool đã áp trần.
  """
  def room_cap(
        before,
        joined_pool,
        base,
        started_ms,
        now_ms \\ System.monotonic_time(:millisecond)
      ) do
    grow = get("room.grow_s") || 0
    cap = get("room.cap_mult") || 0
    late? = grow > 0 and is_integer(started_ms) and now_ms - started_ms > grow * 1000

    cond do
      late? ->
        %{joined_pool | max: before.max, hp: before.hp}

      cap > 0 and is_number(base) and joined_pool.max > max(before.max, round(base * cap)) ->
        top = max(before.max, round(base * cap))
        %{joined_pool | max: top, hp: before.hp + (top - before.max)}

      true ->
        joined_pool
    end
  end

  @doc """
  Quản trị chỉnh sức Tiên nhân (DECISIONS "Tứ Cực: quản trị chỉnh sức Tiên nhân"): nhân máu / công / thủ của quái trận
  `mon` (đã mạnh theo chuyển sinh) với hệ số `tien.boss_*` (Tiên Tôn, `boss?`) hoặc `tien.soldier_*` (lính).
  """
  def tien_scale(mon, boss?) do
    pre = if boss?, do: "tien.boss_", else: "tien.soldier_"
    p = params()
    fh = p[pre <> "hp"] || 1
    fa = p[pre <> "atk"] || 1
    fd = p[pre <> "def"] || 1

    up = fn m, key, f ->
      if is_number(m[key]) and f != 1, do: Map.put(m, key, max(1, round(m[key] * f))), else: m
    end

    mon |> up.(:maxHp, fh) |> up.(:hp, fh) |> up.(:atk, fa) |> up.(:def, fd)
  end

  @doc "Bảng sức quái sự kiện cho quản trị: `[%{id, name}]` (ô nhập là thông số `ev.<id>.hp|atk|def` trong `params`)."
  def tune_view, do: Enum.map(@tune_events, fn {id, name} -> %{id: id, name: name} end)

  @doc "Kiểu đánh chung của một con quái trên bản đồ chung (`m`: quái MapServer)."
  def event_of(m) do
    cond do
      m[:tien] != nil and m[:boss] == true -> "tien_ton"
      m[:tien] != nil -> "tien_nhan"
      m[:gold] == true -> "invasion"
      true -> "map"
    end
  end

  # Vương Miện Công Thành Chiến luôn kiểu phòng: mọi bang đánh chung một máu, ai ra đòn cuối thì bang đó chiếm
  # (DECISIONS "Công Thành Chiến tính điểm")
  def style_of(%{crown: true}), do: "room"
  def style_of(m), do: style(event_of(m))

  @doc "Bảng cho giao diện quản trị: thông số (mặc định, đang dùng), sự kiện (kiểu chọn được, đang dùng)."
  def view do
    d = str_keys(rules().params)
    p = params()
    allowed = str_keys(rules().allowed)

    %{
      params:
        for k <- Map.keys(@limits) |> Enum.sort() do
          {_t, lo, hi, label} = @limits[k]
          %{key: k, label: label, default: d[k], value: p[k], min: lo, max: hi}
        end,
      events:
        for ev <- ~w(world_boss event_room tien_ton tien_nhan invasion map) do
          %{
            id: ev,
            name: @event_names[ev],
            style: style(ev),
            default: str_keys(rules().events)[ev],
            allowed: Enum.map(allowed[ev] || [], &%{id: &1, name: @style_names[&1]})
          }
        end,
      styles: @style_names,
      tune: tune_view()
    }
  end

  @doc """
  Đổi từ quản trị: `%{"params" => %{khóa => số}, "events" => %{sự kiện => kiểu}}`; thiếu ô nào giữ ô đó. Trả
  `{:ok, overrides}` hoặc `{:error, lý_do}`.
  """
  def set(attrs) when is_map(attrs) do
    o = overrides()
    allowed = str_keys(rules().allowed)

    with {:ok, ps} <- check_params(attrs["params"] || %{}),
         {:ok, evs} <- check_events(attrs["events"] || %{}, allowed) do
      o2 = %{
        "params" => Map.merge(o["params"] || %{}, ps),
        "events" => Map.merge(o["events"] || %{}, evs)
      }

      :persistent_term.put(@key, o2)
      {:ok, o2}
    end
  end

  def reset do
    :persistent_term.put(@key, %{})
    {:ok, %{}}
  end

  defp check_params(ps) do
    Enum.reduce_while(ps, {:ok, %{}}, fn {k, v}, {:ok, acc} ->
      case {@limits[k], num(v)} do
        {nil, _} ->
          {:halt, {:error, "Không có thông số #{k}."}}

        {_, nil} ->
          {:halt, {:error, "#{elem(@limits[k], 3)}: không phải số."}}

        {{t, lo, hi, label}, n} when n < lo or n > hi ->
          _ = t
          {:halt, {:error, "#{label}: trong #{lo}–#{hi}."}}

        {{:int, _, _, _}, n} ->
          {:cont, {:ok, Map.put(acc, k, round(n))}}

        {_, n} ->
          {:cont, {:ok, Map.put(acc, k, n * 1.0)}}
      end
    end)
  end

  defp check_events(evs, allowed) do
    Enum.reduce_while(evs, {:ok, %{}}, fn {ev, st}, {:ok, acc} ->
      if st in @styles and st in (allowed[ev] || []),
        do: {:cont, {:ok, Map.put(acc, ev, st)}},
        else: {:halt, {:error, "#{@event_names[ev] || ev} không chọn được kiểu #{st}."}}
    end)
  end

  defp num(v) when is_number(v), do: v

  defp num(v) when is_binary(v) do
    case Float.parse(String.replace(v, ",", ".")) do
      {n, _} -> n
      :error -> nil
    end
  end

  defp num(_), do: nil

  @doc "Phần quản trị đã đổi (`%{\"params\" => …, \"events\" => …}`)."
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
    case HacLong.Admin.recent_op("fight_styles_state", 1) do
      [%{params: %{"state" => %{} = m}}] ->
        case set_silent(m) do
          {:ok, o} -> o
          _ -> %{}
        end

      _ ->
        %{}
    end
  rescue
    _ -> %{}
  catch
    :exit, _ -> %{}
  end

  # kiểm lại trạng thái đã lưu (bỏ ô không còn hợp lệ) mà không ghi persistent_term
  defp set_silent(m) do
    allowed = str_keys(rules().allowed)

    ps =
      (m["params"] || %{})
      |> Enum.filter(fn {k, v} -> match?({:ok, _}, check_params(%{k => v})) end)

    evs =
      (m["events"] || %{})
      |> Enum.filter(fn {k, v} -> match?({:ok, _}, check_events(%{k => v}, allowed)) end)

    {:ok, %{"params" => elem(check_params(Map.new(ps)), 1), "events" => Map.new(evs)}}
  end

  defp str_keys(m), do: Map.new(m, fn {k, v} -> {to_string(k), v} end)
end
