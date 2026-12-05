defmodule HacLong.Game.Achievements do
  @moduledoc """
  Thành tựu và danh hiệu. Hàm thuần, như `Engine`.

  - Mỗi thành tựu có điều kiện tính từ trạng thái nhân vật (`value/2` so với `goal`), nên nhân
    vật cũ vào game là nhận luôn những thành tựu đã đủ điều kiện.
  - Một số thành tựu cho danh hiệu (`title`); người chơi chọn một danh hiệu để hiện cạnh tên
    trong chat và bảng xếp hạng.

  Trạng thái trong nhân vật: `achievements: [id]` (theo thứ tự đạt được), `title: id | nil`.
  """

  alias HacLong.Game.{Bestiary, Data, Engine, Gear, Pets}
  alias HacLong.World.Maps

  @list [
    %{
      id: "hunter",
      name: "Thợ Săn",
      desc: "Hạ 100 quái.",
      stat: :kills,
      goal: 100,
      title: "Thợ Săn"
    },
    %{
      id: "slayer",
      name: "Đồ Tể",
      desc: "Hạ 1.000 quái.",
      stat: :kills,
      goal: 1000,
      title: "Đồ Tể"
    },
    %{
      id: "legend_hunter",
      name: "Săn Không Nghỉ",
      desc: "Hạ 5.000 quái.",
      stat: :kills,
      goal: 5000,
      title: "Thợ Săn Huyền Thoại"
    },
    %{
      id: "level_max",
      name: "Đỉnh Cao",
      desc: "Đạt cấp tối đa.",
      stat: :level,
      goal: :max_level,
      title: "Bậc Thầy"
    },
    %{
      id: "villager",
      name: "Cánh Tay Phải",
      desc: "Hoàn thành mọi nhiệm vụ của Trưởng Làng.",
      stat: :quests,
      goal: :all_quests,
      title: "Người Của Làng"
    },
    %{
      id: "traveler",
      name: "Lữ Khách",
      desc: "Ghé mọi bản đồ phụ (trừ bản đồ bí mật).",
      stat: :travel,
      goal: :all_maps,
      title: "Lữ Khách"
    },
    %{
      id: "tower_10",
      name: "Leo Tháp",
      desc: "Vượt tầng 10 Tháp Vô Tận.",
      stat: :tower,
      goal: 10
    },
    %{
      id: "tower_30",
      name: "Trên Mây",
      desc: "Vượt tầng 30 Tháp Vô Tận.",
      stat: :tower,
      goal: 30,
      title: "Kẻ Leo Tháp"
    },
    %{
      id: "tower_50",
      name: "Không Có Đỉnh",
      desc: "Vượt tầng 50 Tháp Vô Tận.",
      stat: :tower,
      goal: 50,
      title: "Chúa Tể Tháp"
    },
    %{
      id: "angler",
      name: "Cần Thủ",
      desc: "Câu được 100 con cá.",
      stat: :fish,
      goal: 100,
      title: "Cần Thủ"
    },
    %{
      id: "golden_fish",
      name: "Cá Chép Hóa Rồng",
      desc: "Câu được Cá Chép Vàng.",
      stat: :gold_fish,
      goal: 1,
      title: "Vua Câu Cá"
    },
    %{
      id: "long_vuong",
      name: "Long Vương Chủ",
      desc: "Câu được Long Vương ở Biển Long Vương.",
      stat: :long_vuong,
      goal: 1,
      title: "Long Vương Chủ"
    },
    %{
      id: "pet_lover",
      name: "Bạn Của Muông Thú",
      desc: "Có đủ mọi loài thú cưng.",
      stat: :pets,
      goal: :all_pets,
      title: "Người Nuôi Thú"
    },
    %{
      id: "reborn",
      name: "Tái Sinh",
      desc: "Chuyển sinh lần đầu.",
      stat: :rebirths,
      goal: 1,
      title: "Người Tái Sinh"
    },
    %{
      id: "naturalist",
      name: "Nhà Sinh Vật Học",
      desc: "Hạ ít nhất một con mỗi loài trong sổ tay quái vật.",
      stat: :species,
      goal: :all_species,
      title: "Nhà Sinh Vật Học"
    },
    %{
      id: "epic",
      name: "Của Hiếm",
      desc: "Có một món đồ hoàn hảo hoặc đồ Thần.",
      stat: :epic,
      goal: 1,
      title: "Kẻ May Mắn"
    },
    %{
      id: "scale",
      name: "Vảy Cổ Long",
      desc: "Có Vảy Cổ Long từ trùm thế giới.",
      stat: :scale,
      goal: 1,
      title: "Săn Cổ Long"
    },
    %{
      id: "boss_top",
      name: "Kình Địch Cổ Long",
      desc: "Lọt top 3 sát thương khi hạ trùm thế giới.",
      stat: :boss_top,
      goal: 1
    },
    %{
      id: "boss_top_10",
      name: "Khắc Tinh Cổ Long",
      desc: "Lọt top 3 sát thương trùm thế giới 10 lần.",
      stat: :boss_top,
      goal: 10,
      title: "Khắc Tinh Cổ Long"
    },
    %{
      id: "daily_100",
      name: "Cần Mẫn",
      desc: "Làm xong 100 việc hằng ngày.",
      stat: :daily_done,
      goal: 100,
      title: "Người Cần Mẫn"
    },
    %{
      id: "tamer",
      name: "Thuần Thú",
      desc: "Thuần phục một loài quái.",
      stat: :tamed,
      goal: 1,
      title: "Người Thuần Thú"
    },
    %{
      id: "pet_master",
      name: "Bậc Thầy Thuần Thú",
      desc: "Nuôi một con thú lên cấp tối đa.",
      stat: :pet_level,
      goal: :max_pet_level,
      title: "Bậc Thầy Thuần Thú"
    },
    %{
      id: "chef",
      name: "Đầu Bếp Làng",
      desc: "Nghề Nấu ăn đạt cấp tối đa.",
      stat: :cook_level,
      goal: :max_craft_level,
      title: "Đầu Bếp"
    },
    %{
      id: "master_smith",
      name: "Thợ Cả",
      desc: "Nghề Rèn đồ đạt cấp tối đa.",
      stat: :smith_level,
      goal: :max_craft_level,
      title: "Thợ Cả"
    },
    %{
      id: "festival",
      name: "Người Đi Hội",
      desc: "Đổi quà ở lễ hội 10 lần.",
      stat: :festival,
      goal: 10,
      title: "Người Đi Hội"
    },
    # DECISIONS "Động Bí Ẩn"
    %{
      id: "night_walker",
      name: "Kẻ Đi Đêm",
      desc: "Vào Động Bí Ẩn trong 10 đêm khác nhau.",
      stat: :secret_nights,
      goal: :night_walker,
      title: "Kẻ Đi Đêm"
    },
    %{
      id: "secret_boss",
      name: "Diệt Thạch Long",
      desc: "Hạ Thạch Long Ẩn trong Động Bí Ẩn.",
      stat: {:boss, "vn_thach_long_than"},
      goal: 1,
      title: "Diệt Thạch Long"
    },
    # DECISIONS "Tết: không khí, hiệu ứng, giao diện": chơi trong dịp Tết (mục player_fx bật) nhận danh hiệu theo năm
    %{
      id: "don_xuan",
      name: "Đón Xuân",
      desc: "Vào game trong dịp Tết.",
      stat: :tet,
      goal: 1,
      title: "Đón " <> ((Data.rules()[:tet] || %{})[:year_name] || "Xuân")
    },
    # Tứ Cực (DECISIONS "Tứ Cực: canh cực"): Ấn Tứ Tượng đổi bằng Cực Ấn ở Đài Canh; có ấn trong túi là đạt
    %{
      id: "an_thanh_long",
      name: "Ấn Thanh Long",
      desc: "Có Ấn Thanh Long (đổi bằng Cực Ấn ở Đài Canh các cực).",
      stat: {:item, "an_thanh_long"},
      goal: 1,
      title: "Thanh Long Hộ Pháp"
    },
    %{
      id: "an_chu_tuoc",
      name: "Ấn Chu Tước",
      desc: "Có Ấn Chu Tước (đổi bằng Cực Ấn ở Đài Canh các cực).",
      stat: {:item, "an_chu_tuoc"},
      goal: 1,
      title: "Chu Tước Hộ Pháp"
    },
    %{
      id: "an_bach_ho",
      name: "Ấn Bạch Hổ",
      desc: "Có Ấn Bạch Hổ (đổi bằng Cực Ấn ở Đài Canh các cực).",
      stat: {:item, "an_bach_ho"},
      goal: 1,
      title: "Bạch Hổ Hộ Pháp"
    },
    %{
      id: "an_huyen_vu",
      name: "Ấn Huyền Vũ",
      desc: "Có Ấn Huyền Vũ (đổi bằng Cực Ấn ở Đài Canh các cực).",
      stat: {:item, "an_huyen_vu"},
      goal: 1,
      title: "Huyền Vũ Hộ Pháp"
    },
    %{
      id: "an_tu_tuong",
      name: "Tứ Tượng Hội Tụ",
      desc: "Có Ấn Tứ Tượng (đủ bốn ấn rồi đổi ở Đài Canh).",
      stat: {:item, "an_tu_tuong"},
      goal: 1,
      title: "Tứ Tượng Chí Tôn"
    }
  ]

  # Đã bỏ (DECISIONS "Thành tựu gọn lại"): thành tựu quá dễ (Chiến Công Đầu, Có Nghề, Lão Luyện, Trùm Đầu Tiên, Đại Gia,
  # Thần Binh, Buông Cần, Chăm Chỉ, Thầy Dạy Thú), trùm vùng cũ ("Diệt <trùm>" mỗi vùng, Diệt Rồng) và Lì Đòn. Nhân vật
  # nạp từ database bỏ id không còn (`known/1`), danh hiệu không còn thì về không danh hiệu.

  def all, do: Enum.map(@list, &Map.put(&1, :goal, goal(&1)))

  @doc "Chỉ giữ thành tựu còn có (`ids` đọc từ database)."
  def known(ids), do: Enum.filter(ids || [], &get/1)

  @doc "Danh hiệu còn dùng được (id thành tựu còn có và cho danh hiệu), không thì nil."
  def known_title(id), do: if(id && get(id)[:title], do: id)
  def get(id), do: Enum.find(all(), &(&1.id == id))

  defp goal(%{goal: :max_level}), do: Engine.max_level()
  defp goal(%{goal: :all_quests}), do: length(Data.quests())
  defp goal(%{goal: :all_species}), do: length(Bestiary.species())
  # thú hiếm (Long Vương) không tính vào "đủ thú"
  defp goal(%{goal: :all_pets}), do: Enum.count(Data.pets(), &(!&1[:rare]))
  defp goal(%{goal: :max_pet_level}), do: Pets.max_level()
  defp goal(%{goal: :max_craft_level}), do: HacLong.Game.Crafting.max_level()
  defp goal(%{goal: :all_maps}), do: length(Maps.travel_ids())
  defp goal(%{goal: :night_walker}), do: HacLong.World.Secret.rules().night_walker
  defp goal(%{goal: g}), do: g

  @doc "Giá trị hiện tại của chỉ số `stat` để so với mục tiêu."
  def value(p, {:boss, id}), do: if(id in p.bosses, do: 1, else: 0)
  def value(p, {:item, id}), do: min(1, Map.get(p.inv, id, 0))
  def value(p, :kills), do: p.kills
  def value(p, :secret_nights), do: HacLong.World.Secret.load(Map.get(p, :secret)).nights
  def value(p, :bosses), do: length(p.bosses)
  def value(p, :victory), do: if(p.victory, do: 1, else: 0)
  def value(p, :level), do: p.level
  def value(p, :quests), do: length((Map.get(p, :quests) || %{done: []}).done)
  def value(p, :travel), do: Enum.count(Maps.travel_ids(), &(&1 in (Map.get(p, :visited) || [])))
  def value(p, :tower), do: Map.get(p, :tower_best) || 0
  def value(p, :fish), do: Map.get(p, :fish_caught) || 0
  def value(p, :gold_fish), do: min(1, Map.get(p.inv, "fish_gold", 0))
  def value(p, :scale), do: min(1, Map.get(p.inv, "dragon_scale", 0))
  def value(p, :gold), do: p.gold
  def value(p, :rebirths), do: Map.get(p, :rebirths) || 0

  def value(p, :pets),
    do: Enum.count(Map.get(p, :pets) || [], &(Data.pet(&1) && !Data.pet(&1)[:rare]))

  def value(p, :long_vuong),
    do: if("long_vuong" in (Map.get(p, :pets) || []), do: 1, else: 0)

  def value(p, :tamed), do: Enum.count(Map.get(p, :pets) || [], &String.starts_with?(&1, "tame:"))
  def value(p, :daily_done), do: Map.get(p, :daily_done) || 0
  def value(p, :boss_top), do: Map.get(p, :boss_top) || 0
  def value(p, :cook_level), do: HacLong.Game.Crafting.level(p, :cook)
  def value(p, :smith_level), do: HacLong.Game.Crafting.level(p, :smith)
  def value(p, :festival), do: Map.get(p, :festival) || 0

  def value(p, :pet_level),
    do: (Map.get(p, :pets) || []) |> Enum.map(&Pets.level(p, &1)) |> Enum.max(fn -> 0 end)

  def value(p, :species),
    do: Enum.count(Bestiary.species(), &(Bestiary.count(p, &1) > 0))

  def value(p, :epic),
    do: min(1, Enum.count(Map.get(p, :gear) || [], &(Gear.kind(&1) in ["exc", "anc"])))

  def value(p, :deaths), do: p.deaths
  def value(_p, :tet), do: if(HacLong.TienLen.Tet.feature?("player_fx"), do: 1, else: 0)

  def value(p, :forge),
    do: (Map.get(p, :upgrades) || %{}) |> Map.values() |> Enum.max(fn -> 0 end)

  defp have(p), do: Map.get(p, :achievements) || []

  @doc """
  Thêm các thành tựu vừa đủ điều kiện. Trả về `{nhân_vật, thông_báo | nil}`.
  """
  def check(nil), do: {nil, nil}

  def check(p) do
    got = have(p)
    new = Enum.filter(all(), &(&1.id not in got and value(p, &1.stat) >= &1.goal))

    case new do
      [] ->
        {p, nil}

      _ ->
        p = Map.put(p, :achievements, got ++ Enum.map(new, & &1.id))
        titles = new |> Enum.map(& &1[:title]) |> Enum.filter(& &1)

        msg =
          (
            names = Enum.map_join(new, ", ", & &1.name)
            tl = Enum.join(titles, ", ")

            if titles == [],
              do: "🏅 Thành tựu mới: #{names}.",
              else: "🏅 Thành tựu mới: #{names}. Danh hiệu mới: #{tl} (chọn ở tab Nhân vật)."
          )

        {p, msg}
    end
  end

  @doc "Chọn danh hiệu (`nil` hoặc \"\" để bỏ)."
  def set_title(p, id) when id in [nil, ""],
    do: {%{ok: true, msg: "Đã bỏ danh hiệu."}, Map.put(p, :title, nil)}

  def set_title(p, id) do
    a = get(id)

    cond do
      a == nil or a[:title] == nil -> {%{ok: false, msg: "Không có danh hiệu này."}, p}
      id not in have(p) -> {%{ok: false, msg: "Bạn chưa đạt thành tựu \"#{a.name}\"."}, p}
      true -> {%{ok: true, msg: "Danh hiệu: #{a.title}."}, Map.put(p, :title, id)}
    end
  end

  @doc "Tên danh hiệu của id (nil nếu không có)."
  def title_name(nil), do: nil
  def title_name(id), do: get(id)[:title]

  @doc "Tiến độ mọi thành tựu, gửi cho client: `[%{id, done, have}]`."
  def view(p) do
    got = have(p)
    Enum.map(all(), &%{id: &1.id, done: &1.id in got, have: min(value(p, &1.stat), &1.goal)})
  end

  @doc """
  C5 (DECISIONS "Tính năng C1–C6"): thành tựu nổi bật trên hồ sơ: tối đa `n` thành tựu đã đạt, khó nhất trước
  (đứng sau trong danh sách là khó hơn; có danh hiệu thì ưu tiên), kèm số đã đạt / tổng.
  """
  def highlights(p, n \\ 3) do
    got = have(p)
    list = all()

    top =
      list
      |> Enum.with_index()
      |> Enum.filter(fn {a, _} -> a.id in got end)
      |> Enum.sort_by(fn {a, i} -> {if(a[:title], do: 0, else: 1), -i} end)
      |> Enum.take(n)
      |> Enum.map(fn {a, _} -> Map.take(a, [:id, :name, :title]) end)

    %{top: top, done: Enum.count(list, &(&1.id in got)), total: length(list)}
  end

  @doc "Danh sách cho client (không có hàm tính)."
  def client_data, do: Enum.map(all(), &Map.take(&1, [:id, :name, :desc, :title, :goal]))
end
