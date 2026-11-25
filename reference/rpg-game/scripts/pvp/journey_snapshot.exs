# Lưu nhân vật "chơi thật" ở các mốc của bảng hệ số lớp (0–10, 15, 20, 30, 50, 100) từ hành trình dài
# (scripts/balance/journey_cs100.exs → <DIR>/<lớp>-s<seed>-tiers.bin) vào scripts/pvp/journey_chars.bin (vào git, nhỏ),
# để PvpBalance đo / chỉnh bảng bằng cả nhân vật đồ thật lẫn nhân vật tối đa (SET=mix, mặc định).
# Mốc không có trong hành trình (vd 100: hành trình chỉ lưu nhân vật TRƯỚC mỗi lần chuyển sinh, tức tới CS 99)
# dùng mốc gần nhất bên dưới.
#   DIR=tmp/j_cs100 SEED=1 mix run --no-start scripts/pvp/journey_snapshot.exs
dir = System.get_env("DIR") || "tmp/j_cs100"
seed = System.get_env("SEED") || "1"
ks = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 15, 20, 30, 50, 100]

chars =
  for c <- ~w(dk dw elf mg), into: %{} do
    t = File.read!(Path.join(dir, "#{c}-s#{seed}-tiers.bin")) |> :erlang.binary_to_term()

    {c,
     Map.new(ks, fn k ->
       have = t |> Map.keys() |> Enum.filter(&(&1 <= k)) |> Enum.max()
       {k, t[have]}
     end)}
  end

out = Path.join(__DIR__, "journey_chars.bin")

File.write!(
  out,
  :erlang.term_to_binary(%{source: "#{dir} seed #{seed}", chars: chars}, compressed: 9)
)

IO.puts("Đã ghi #{out} (#{div(File.stat!(out).size, 1024)} KB)")
