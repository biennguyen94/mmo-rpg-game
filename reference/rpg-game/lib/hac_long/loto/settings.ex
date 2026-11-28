defmodule HacLong.Loto.Settings do
  @moduledoc """
  Cài đặt Lô tô quản trị chỉnh được (DECISIONS "Lô tô"): tốc độ hô, thời gian bán tờ, số tờ tối đa mỗi người, phần nhà cái,
  giá tờ (bàn vàng / chơi vui). Mặc định đọc từ `RULES.loto`; quản trị đổi thì giữ trong `persistent_term` và lưu ở `admin_log`
  (op `loto_state`, dòng mới nhất là trạng thái), giữ qua khởi động lại. `cfg/0` là `RULES.loto` đã áp phần quản trị đổi.
  """
  alias HacLong.Game.Data

  @key {__MODULE__, :overrides}

  # khóa → kiểm số (giá trị đã đổi đơn vị lưu: ms, tỉ lệ 0..1, danh sách giá)
  @limits %{
    "call_ms" => {:int, 300, 20_000},
    "sell_ms" => {:int, 5_000, 120_000},
    "max_tickets" => {:int, 1, 6},
    "house_cut" => {:num, 0.0, 0.5},
    "prices" => {:list, 1, 10_000_000},
    "fun_prices" => {:list, 1, 100_000}
  }

  @doc "`RULES.loto` đã áp phần quản trị đổi."
  def cfg do
    Enum.reduce(overrides(), Data.rules().loto, fn {k, v}, acc ->
      Map.put(acc, String.to_existing_atom(k), v)
    end)
  end

  @doc "Phần quản trị đã đổi (`%{\"call_ms\" => 3000, …}`)."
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
    case HacLong.Admin.recent_op("loto_state", 1) do
      [%{params: %{"settings" => m}}] when is_map(m) ->
        m |> Enum.filter(fn {k, v} -> valid?(k, v) end) |> Map.new()

      _ ->
        %{}
    end
  rescue
    _ -> %{}
  catch
    :exit, _ -> %{}
  end

  @doc "Cài đặt cho giao diện quản trị: mặc định, đang dùng, đã đổi chưa."
  def view do
    d = Data.rules().loto
    c = cfg()
    o = overrides()

    for k <- Map.keys(@limits), into: %{} do
      a = String.to_existing_atom(k)
      {k, %{default: Map.get(d, a), value: Map.get(c, a), changed: Map.has_key?(o, k)}}
    end
  end

  @doc "Đặt (`%{khóa => giá trị}`; bằng mặc định thì bỏ) hoặc `%{\"reset\" => true}`. `{:ok, phần đã đổi}` / `{:error, lý do}`."
  def set(%{"reset" => true}), do: put(%{})

  def set(m) when is_map(m) do
    d = Data.rules().loto

    Enum.reduce_while(Map.take(m, Map.keys(@limits)), {:ok, overrides()}, fn {k, v}, {:ok, acc} ->
      v = norm(k, v)

      cond do
        not valid?(k, v) -> {:halt, {:error, "Giá trị không hợp lệ: #{label(k)}."}}
        v == Map.get(d, String.to_existing_atom(k)) -> {:cont, {:ok, Map.delete(acc, k)}}
        true -> {:cont, {:ok, Map.put(acc, k, v)}}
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

  defp norm(k, v) when k in ["prices", "fun_prices"] and is_list(v),
    do: v |> Enum.filter(&is_integer/1) |> Enum.uniq() |> Enum.sort()

  defp norm("house_cut", v) when is_integer(v), do: v * 1.0
  defp norm(_k, v), do: v

  defp valid?(k, v) do
    case @limits[k] do
      {:int, lo, hi} ->
        is_integer(v) and v >= lo and v <= hi

      {:num, lo, hi} ->
        is_number(v) and v >= lo and v <= hi

      {:list, lo, hi} ->
        is_list(v) and v != [] and length(v) <= 8 and
          Enum.all?(v, &(is_integer(&1) and &1 >= lo and &1 <= hi))

      _ ->
        false
    end
  end

  defp label("call_ms"), do: "giây mỗi số hô"
  defp label("sell_ms"), do: "thời gian bán tờ"
  defp label("max_tickets"), do: "số tờ tối đa"
  defp label("house_cut"), do: "phần nhà cái"
  defp label("prices"), do: "giá tờ bàn vàng"
  defp label("fun_prices"), do: "giá tờ chơi vui"
end
