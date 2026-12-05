defmodule HacLong.Admin do
  @moduledoc """
  Lệnh quản trị trên nhân vật (FEATURE_CATALOG K1) và nhật ký quản trị `admin_log` (K2).

  Mọi lệnh sửa nhân vật chạy trong `HacLong.Game.Session` của người đó (`Session.admin/3`), nên
  không đè lên lệnh người chơi đang gửi, và được lưu với lý do `ADMIN` vào nhật ký vàng / đồ
  hiếm (`ref` = mã dòng `admin_log`). Người chơi không online thì Session tự mở, ghi xong tự tắt.

  Lệnh (`op`, tham số):

  | op | tham số | việc |
  |---|---|---|
  | `give_xp` | `xp` (1..1e9) | cộng kinh nghiệm, lên cấp như đánh quái |
  | `set_level` | `level` (1..cấp tối đa) | đặt cấp, xp về 0; điểm tiềm năng ± 3 × số cấp đổi |
  | `add_gold` | `amount` (âm được, không dưới 0) | cộng/trừ vàng |
  | `give_item` | `id`, `count` (1..9999), `up` (0..11), `wopt` (cánh: `hp` / `mp` / `ignore_def`) | tặng đồ thường, cả đồ không bán/không rơi (`relic`, `dragonshield`); trang bị (vũ khí, giáp, khiên, cánh, nhẫn, dây chuyền) thì mỗi món là một món riêng trong túi trang bị |
  | `give_gear` | `base`, `opt` (0..4: số dòng cộng thêm +4 mỗi dòng), `up`, `exc` (dòng Excellent), `luck`, `skill` (true; Kỹ năng chỉ vũ khí), `anc` (true: đồ Bộ Thần, chỉ món bộ giáp) | tặng một món đồ (kiểu MU, B-15) |
  | `give_pet` | `id` (thú trong `PETS`, kể cả thần thú Long Vương, Chim Lạc, Hắc Long, Hắc Long Chân Thân), `level` (1..cấp tối đa của thú, hoặc `"max"`), `lead` (false: không dắt theo) | tặng thú, đặt cấp thú, dắt theo (không ghi Bia) |
  | `add_points` | `n` (âm được) | cộng/trừ điểm tiềm năng |
  | `add_stats` | `str`, `agi`, `vit`, `ene` | cộng/trừ thẳng vào chỉ số (không dưới 1) |
  | `heal` | | hồi đầy máu |
  | `set_mastery` | `lv` (1..`RULES.skill_mastery.max`) | đặt cấp thông thạo mọi kỹ năng đang có (điểm = mốc cấp đó; cấp ngay trước mốc đột phá thì đủ điểm, chờ đột phá) |
  | `set_qi` | `long`, `phong` (số 0..tối đa, hoặc `"max"`; có ít nhất một) | đặt Long Khí (Biển Long Vương) / Phong Khí (Đồi Sáo Diều) |
  """

  import Ecto.Query
  alias HacLong.Repo
  alias HacLong.Game.{Data, Engine, Gear, Kite, Pets, Session}

  @char_ops ~w(give_xp set_level add_gold give_item give_gear give_pet add_points add_stats reset_stats auto_stats grant_respec clear_bag heal set_tower set_rebirths set_mastery set_qi)
  @max_xp 1_000_000_000
  @max_gold 1_000_000_000_000
  @max_count 9_999
  @max_stat 100_000

  def char_ops, do: @char_ops

  @doc """
  Chạy lệnh `op` lên nhân vật của tài khoản `target_id`, do `admin` (`%{id, username}`) ra lệnh.
  Ghi `admin_log` (cả khi lỗi). Trả về `{:ok, thông_báo}` hoặc `{:error, lý_do}`.
  """
  def run(admin, op, target_id, params) when op in @char_ops and is_integer(target_id) do
    case build(op, params) do
      {:ok, fun} ->
        id = log!(admin, op, target_id, params, nil)
        result = Session.admin(target_id, fun, "admin:#{id}")
        set_result(id, result)
        result

      {:error, msg} = err ->
        log!(admin, op, target_id, params, "lỗi: " <> msg)
        err
    end
  end

  def run(_admin, _op, _target, _params), do: {:error, "Lệnh quản trị không hợp lệ."}

  @doc """
  Chạy lệnh từ dòng lệnh server (`bin/hac_long rpc`), người ra lệnh ghi là `console`:

      bin/hac_long rpc 'HacLong.Admin.console("Tên nhân vật", "set_level", %{"level" => 50}) |> IO.inspect()'

  `name`: tên nhân vật hoặc tên đăng nhập.
  """
  def console(name, op, params \\ %{}) do
    case HacLong.Moderation.find_user(name) do
      nil -> {:error, "Không tìm thấy \"#{name}\"."}
      u -> run(%{id: 0, username: "console"}, op, u.id, params)
    end
  end

  # ---------- Từng lệnh (hàm thuần trên nhân vật) ----------

  @doc false
  def build("give_xp", %{"xp" => xp}) when is_integer(xp) and xp in 1..@max_xp do
    {:ok,
     fn p ->
       {levels, p} = Engine.gain_xp(p, xp)

       msg =
         if levels > 0,
           do: "+#{xp} kinh nghiệm, lên cấp #{p.level}.",
           else: "+#{xp} kinh nghiệm."

       {:ok, p, msg}
     end}
  end

  # Phase 3: kỷ lục Tháp Vô Tận (mở kỹ năng tháp ở tầng 10, 20, … 100)
  def build("set_tower", %{"floor" => f}) when is_integer(f) and f in 0..1000 do
    {:ok,
     fn p ->
       {:ok, Map.put(p, :tower_best, f), "Kỷ lục tháp: #{Map.get(p, :tower_best) || 0} → #{f}."}
     end}
  end

  # Phase 6: số lần chuyển sinh (mở vùng đất chuyển sinh); không đổi cấp / điểm
  def build("set_mastery", %{"lv" => lv}) when is_integer(lv) do
    max = HacLong.Game.Mastery.max()

    if lv in 1..max,
      do:
        {:ok,
         fn p ->
           # cấp ngay trước mốc đột phá (4, 9): đủ điểm, chờ đột phá
           brk = lv < max and HacLong.Game.Mastery.break_cost(lv + 1)
           e = %{lv: lv, xp: HacLong.Game.Mastery.need(if(brk, do: lv + 1, else: lv))}
           m = for k <- Engine.available_skills(p), into: %{}, do: {k.id, e}
           {:ok, Map.put(p, :skill_mastery, m), "Thông thạo mọi kỹ năng: cấp #{lv}."}
         end},
      else: {:error, "Cấp thông thạo phải từ 1 tới #{max}."}
  end

  def build("set_rebirths", %{"n" => n} = a) when is_integer(n) do
    # chuyển sinh vô hạn: giới hạn chỉ để chặn nhập nhầm
    max = 999

    if n in 0..max,
      do:
        {:ok,
         fn p ->
           msg = "Chuyển sinh: #{Map.get(p, :rebirths) || 0} → #{n} lần"
           auto(Map.put(p, :rebirths, n), a, msg)
         end},
      else: {:error, "Số lần chuyển sinh phải từ 0 tới #{max}."}
  end

  def build("set_level", %{"level" => lv} = a) when is_integer(lv) do
    if lv in 1..Engine.max_level() do
      {:ok,
       fn p ->
         points = max(0, p.points + (lv - p.level) * Engine.points_per_level(p.cls))
         p = %{p | level: lv, xp: 0, points: points}
         auto(%{p | hp: Engine.derived(p).maxHp}, a, "Đã đặt cấp #{lv}")
       end}
    else
      {:error, "Cấp phải từ 1 tới #{Engine.max_level()}."}
    end
  end

  def build("add_gold", %{"amount" => n}) when is_integer(n) and abs(n) <= @max_gold and n != 0 do
    {:ok,
     fn p ->
       gold = max(0, p.gold + n)
       {:ok, %{p | gold: gold}, "Vàng: #{p.gold} → #{gold}."}
     end}
  end

  # Tặng thú cưng (kể cả thần thú Long Vương / Chim Lạc / Hắc Long), đặt cấp thú và dắt theo luôn (`lead: false` thì không).
  # Thú quản trị tặng không ghi Bia Long Vương (bia chỉ ghi người tự câu được).
  def build("give_pet", %{"id" => id} = a) do
    pet = is_binary(id) && Data.pet(id)
    # "max": cấp tối đa của thú (Long Vương 30, thú khác `RULES.pets.max_level`)
    lv = if a["level"] == "max" and pet, do: Pets.max_level(id), else: a["level"] || 1

    cond do
      !pet ->
        {:error, "Không có thú \"#{id}\"."}

      not (is_integer(lv) and lv in 1..Pets.max_level(id)) ->
        {:error, "Cấp thú phải từ 1 tới #{Pets.max_level(id)}."}

      true ->
        {:ok,
         fn p ->
           owned = Map.get(p, :pets) || []
           xp = Map.put(Map.get(p, :pet_xp) || %{}, id, Pets.xp_for(lv))

           p =
             p
             |> Map.put(:pets, if(id in owned, do: owned, else: owned ++ [id]))
             |> Map.put(:pet_xp, xp)

           # `lead: false`: chỉ tặng, giữ thú đang dắt (Dựng tối đa tặng nhiều thần thú, dắt con cuối)
           if a["lead"] == false,
             do: {:ok, p, "Đã tặng #{pet.name} cấp #{lv}."},
             else: {:ok, Map.put(p, :pet, id), "Đã tặng #{pet.name} cấp #{lv} (đang dắt theo)."}
         end}
    end
  end

  def build("give_item", %{"id" => id} = a) do
    count = a["count"] || 1
    up = a["up"] || 0
    it = is_binary(id) && Data.item(id)
    # Phase 15e: dòng phụ cho sẵn của cánh (`hp` / `mp` / `ignore_def`)
    wopt = a["wopt"]

    cond do
      !it ->
        {:error, "Không có món đồ \"#{id}\"."}

      wopt != nil and not (it.slot == "wing" and Gear.wopt_value(it[:tier], wopt) > 0) ->
        {:error, "Dòng cánh không hợp lệ (cánh bậc có dòng: hp, mp, ignore_def)."}

      not (is_integer(count) and count in 1..@max_count) ->
        {:error, "Số lượng phải từ 1 tới #{@max_count}."}

      not (is_integer(up) and up in 0..Engine.max_upgrade()) ->
        {:error, "Cấp nâng phải từ 0 tới #{Engine.max_upgrade()}."}

      up > 0 and it.slot not in Engine.equip_slots() ->
        {:error, "#{it.name} không nâng cấp được."}

      # trang bị luôn là từng món riêng (`Gear.plain/1`) trong túi trang bị
      Engine.gear_item?(id) ->
        {:ok,
         fn p ->
           if length(Gear.bag(p)) + count > Gear.max_bag(p) do
             {:error, "Túi trang bị không đủ chỗ cho #{count} món (tối đa #{Gear.max_bag(p)})."}
           else
             gs = for _ <- 1..count, do: Gear.plain(id)
             gs = if wopt, do: Enum.map(gs, &Map.put(&1, :wopt, wopt)), else: gs
             p = Map.put(p, :gear, (Map.get(p, :gear) || []) ++ gs)
             p = Enum.reduce(gs, p, &put_upgrade(&2, &1.uid, up))

             msg =
               if up > 0,
                 do: "Đã tặng #{it.name} +#{up} ×#{count}.",
                 else: "Đã tặng #{it.name} ×#{count}."

             {:ok, p, msg}
           end
         end}

      true ->
        {:ok,
         fn p ->
           p = Engine.add_item(p, id, count)
           {:ok, p, "Đã tặng #{it.name} ×#{count}."}
         end}
    end
  end

  def build("give_gear", %{"base" => base} = a) do
    opt = a["opt"] || 0
    up = a["up"] || 0
    it = is_binary(base) && Data.item(base)
    # Phase 15c: dòng Excellent cho sẵn (`exc`: danh sách id dòng hợp loại đồ)
    exc = a["exc"] || []
    # Phase 15d: May mắn (mọi món) / Kỹ năng (chỉ vũ khí)
    luck = a["luck"] == true
    skill = a["skill"] == true
    # Phase 15g: đồ Bộ Thần (chỉ món bộ giáp)
    anc = a["anc"] == true

    # cánh: dòng cộng thêm (phòng thủ), May mắn, dòng phụ cánh `wopt` (hp / mp / ignore_def)
    wopt = a["wopt"]

    # `equip`: tặng xong mặc luôn (như người chơi bấm Trang bị; `hand` "left": cầm tay trái). Không mặc được
    # (chưa đủ cấp / chỉ số, sai lớp…) thì món vẫn nằm trong túi, thông báo ghi lý do.
    equip = a["equip"] == true
    hand = if a["hand"] == "left", do: "left"

    cond do
      !it or it.slot not in ["wing" | Engine.gear_slots()] ->
        {:error, "\"#{base}\" không phải vũ khí / giáp / khiên / trang sức / cánh."}

      wopt not in [nil, ""] and not (it.slot == "wing" and Gear.wopt_value(it[:tier], wopt) > 0) ->
        {:error, "Dòng cánh không hợp lệ (cánh bậc có dòng: hp, mp, ignore_def)."}

      not (is_integer(opt) and opt in 0..Gear.max_opt()) ->
        {:error, "Số dòng cộng thêm phải từ 0 tới #{Gear.max_opt()}."}

      not (is_integer(up) and up in 0..Engine.max_upgrade()) ->
        {:error, "Cấp nâng phải từ 0 tới #{Engine.max_upgrade()}."}

      not (is_list(exc) and (exc == [] or it.slot != "wing") and
               Enum.all?(exc, &(is_binary(&1) and Gear.exc_value(it.slot, &1) > 0))) ->
        {:error, "Dòng Excellent không hợp lệ cho loại đồ này."}

      skill and it.slot != "weapon" ->
        {:error, "Chỉ vũ khí mới có dòng Kỹ năng."}

      anc and !it[:set] ->
        {:error, "Chỉ món bộ giáp mới là đồ Thần."}

      true ->
        {:ok,
         fn p ->
           # mặc luôn thì không cần chỗ trống trước: món mới lên người, món bị thay ra mà túi đầy thì gửi Hộp thư
           if not equip and length(Gear.bag(p)) >= Gear.max_bag(p) do
             {:error, "Túi trang bị đã đầy (#{Gear.max_bag(p)} món)."}
           else
             g = Gear.new(base, opt)
             g = if exc == [], do: g, else: Map.put(g, :exc, Enum.uniq(exc))
             g = if luck, do: Map.put(g, :luck, true), else: g
             g = if skill, do: Map.put(g, :skill, true), else: g
             g = if anc, do: Map.put(g, :anc, true), else: g
             g = if wopt in [nil, ""], do: g, else: Map.put(g, :wopt, wopt)
             before = MapSet.new(Gear.bag(p), & &1.uid)
             p = Map.put(p, :gear, Gear.list(p) ++ [g])
             p = if up > 0, do: put_upgrade(p, g.uid, up), else: p
             text = "Đã tặng #{Gear.resolve(g).name}#{if up > 0, do: " +#{up}", else: ""}"

             {p, text} =
               case equip && Engine.equip(p, g.uid, hand) do
                 false -> {p, text <> "."}
                 {%{ok: true}, p2} -> {p2, text <> ", đã mặc."}
                 {r, _} -> {p, text <> " (chưa mặc: #{r[:msg] || "không mặc được"})."}
               end

             {p, mailed} = bag_overflow(p, before)

             {:ok, p,
              if(mailed == [],
                do: text,
                else: text <> " Túi trang bị đầy: #{Enum.join(mailed, ", ")} gửi vào Hộp thư."
              )}
           end
         end}
    end
  end

  def build("add_points", %{"n" => n}) when is_integer(n) and abs(n) <= @max_stat and n != 0 do
    {:ok,
     fn p ->
       points = max(0, p.points + n)
       {:ok, %{p | points: points}, "Điểm tiềm năng: #{p.points} → #{points}."}
     end}
  end

  def build("add_stats", a) when is_map(a) do
    deltas = Map.take(a, ~w(str agi vit ene))

    if deltas != %{} and Enum.all?(deltas, fn {_, v} -> is_integer(v) and abs(v) <= @max_stat end) do
      {:ok,
       fn p ->
         stats =
           Enum.reduce(deltas, p.stats, fn {k, v}, st ->
             Map.update!(st, String.to_existing_atom(k), &max(1, &1 + v))
           end)

         text = Enum.map_join(stats, ", ", fn {k, v} -> "#{k} #{v}" end)
         {:ok, %{p | stats: stats}, "Chỉ số: #{text}."}
       end}
    else
      {:error, "Cần ít nhất một trong str, agi, vit, ene (số nguyên)."}
    end
  end

  # chỉ số về gốc của lớp, điểm tiềm năng đúng như người chơi thật ở cấp / số lần chuyển sinh này (chưa cộng):
  # (cấp − 1) × điểm mỗi cấp + điểm chuyển sinh (`Engine.rebirth_bonus/1`)
  def build("reset_stats", _a),
    do:
      {:ok,
       fn p ->
         points =
           (p.level - 1) * Engine.points_per_level(p.cls) +
             Engine.rebirth_bonus(Map.get(p, :rebirths) || 0)

         p = %{p | stats: Data.class(p.cls).base, points: points}
         d = Engine.derived(p)

         {:ok, Map.merge(p, %{hp: min(p.hp, d.maxHp), mp: min(p.mp || 0, d.maxMp)}),
          "Đặt lại chỉ số gốc, #{points} điểm tiềm năng chưa cộng."}
       end}

  # tự chia điểm như Dựng nhân vật tối đa (DECISIONS "Quản trị: đặt cấp / chuyển sinh tự chia điểm"): chỉ số về gốc, điểm
  # đúng theo cấp / chuyển sinh rồi chia hết — đủ chỉ số yêu cầu của đồ đang mặc trước, còn lại theo tỉ lệ của lớp
  # (`admin_max_build.share`), phần lẻ vào chỉ số đầu
  def build("auto_stats", _a),
    do:
      {:ok,
       fn p ->
         p = auto_stats(p)
         text = Enum.map_join(p.stats, ", ", fn {k, v} -> "#{k} #{v}" end)

         {:ok, p,
          "Tự chia điểm theo cấp #{p.level}, chuyển sinh #{Map.get(p, :rebirths) || 0}: #{text}."}
       end}

  # cho lại một lượt đặt lại điểm miễn phí (DECISIONS "Chí mạng chủ yếu từ đồ"; người chơi tự bấm ở tab Nhân vật)
  def build("grant_respec", _a),
    do:
      {:ok,
       fn p ->
         {:ok, Map.put(p, :respec_v, Engine.free_respec_version() - 1),
          "Cho một lượt đặt lại điểm miễn phí (người chơi bấm ở tab Nhân vật)."}
       end}

  # hủy mọi thứ trong túi: trang bị (cả món khóa, kèm cấp ép) và đồ xếp chồng (bình, ngọc, nguyên liệu, vé, thú dạng
  # vật phẩm…); đồ đang mặc và đồ cất Tủ Đồ giữ nguyên (DECISIONS "Quản trị: Hủy đồ trong túi hủy hết")
  def build("clear_bag", _a),
    do:
      {:ok,
       fn p ->
         bag = Gear.bag(p)
         uids = Enum.map(bag, & &1.uid)

         stacks = p.inv |> Map.values() |> Enum.sum()

         p =
           p
           |> Map.put(:gear, Enum.reject(Gear.list(p), &(&1.uid in uids)))
           |> Map.update(:upgrades, %{}, &Map.drop(&1 || %{}, uids))
           |> Map.put(:inv, %{})

         {:ok, p, "Đã hủy #{length(bag)} trang bị và #{stacks} vật phẩm khác trong túi."}
       end}

  # Long Khí (`RULES.fishing.dragon.long_khi_max`) / Phong Khí (`RULES.sky.bird.phong_khi_max`): số hoặc "max"
  def build("set_qi", a) when is_map(a) do
    lmax = Data.rules().fishing.dragon.long_khi_max
    pmax = Kite.phong_khi_max()
    val = fn v, max -> if v == "max", do: max, else: v end
    l = val.(a["long"], lmax)
    f = val.(a["phong"], pmax)
    ok? = fn v, max -> v == nil or (is_integer(v) and v in 0..max) end

    cond do
      l == nil and f == nil ->
        {:error, "Cần long và/hoặc phong."}

      not ok?.(l, lmax) ->
        {:error, "Long Khí phải từ 0 tới #{lmax}."}

      not ok?.(f, pmax) ->
        {:error, "Phong Khí phải từ 0 tới #{pmax}."}

      true ->
        {:ok,
         fn p ->
           p = if l, do: Map.put(p, :long_khi, l), else: p
           p = if f, do: Kite.put_sky(p, &%{&1 | phong_khi: f}), else: p

           {:ok, p,
            "Long Khí #{Map.get(p, :long_khi) || 0}/#{lmax}, Phong Khí #{Kite.phong_khi(p)}/#{pmax}."}
         end}
    end
  end

  def build("heal", _a),
    do:
      {:ok,
       fn p ->
         {:ok, Map.merge(p, %{hp: Engine.derived(p).maxHp, mp: Engine.derived(p).maxMp}),
          "Đã hồi đầy máu và MP."}
       end}

  def build(_op, _a), do: {:error, "Tham số không hợp lệ."}

  # túi trang bị vượt `Gear.max_bag(p)` sau khi tặng / mặc (món mới chưa mặc được, món bị thay ra): các món mới vào túi
  # (không có trong `before`) gửi Hộp thư qua `mail_out` (Session gửi khi lưu), giữ +N và mọi dòng. Trả {p, tên món}.
  defp bag_overflow(p, before) do
    extra = length(Gear.bag(p)) - Gear.max_bag(p)

    if extra <= 0 do
      {p, []}
    else
      out = p |> Gear.bag() |> Enum.reject(&MapSet.member?(before, &1.uid)) |> Enum.take(extra)
      ups = Map.get(p, :upgrades) || %{}
      uids = Enum.map(out, & &1.uid)
      mail = for g <- out, do: Map.put(g, :up, Map.get(ups, g.uid, 0))

      p =
        p
        |> Map.put(:gear, Enum.reject(Gear.list(p), &(&1.uid in uids)))
        |> Map.put(:upgrades, Map.drop(ups, uids))
        |> Map.update(:mail_out, mail, &(&1 ++ mail))

      names =
        for g <- out,
            up = Map.get(ups, g.uid, 0),
            do: Gear.label(g) <> if(up > 0, do: " +#{up}", else: "")

      {p, names}
    end
  end

  defp put_upgrade(p, _id, 0), do: p

  defp put_upgrade(p, id, up),
    do: Map.put(p, :upgrades, Map.put(Map.get(p, :upgrades) || %{}, id, up))

  # ---------- Nhật ký quản trị ----------

  @doc """
  Ghi một dòng `admin_log`. `admin`: `%{id, username}`; `result`: nil (chưa xong, cập nhật sau
  bằng `set_result/2`) hoặc chuỗi kết quả. Trả về mã dòng.
  """
  def log!(admin, op, target_id, params, result) do
    params = params |> Map.drop(["op"]) |> Map.new(fn {k, v} -> {to_string(k), v} end)

    {1, [%{id: id}]} =
      Repo.insert_all(
        "admin_log",
        [
          %{
            admin_id: admin.id,
            admin_name: admin.username,
            op: String.slice(to_string(op), 0, 32),
            target_id: target_id,
            params: params,
            result: result && String.slice(result, 0, 200)
          }
        ],
        returning: [:id]
      )

    id
  end

  @doc "Ghi kết quả (`{:ok, thông_báo}` / `{:error, lý_do}` / `:ok` / chuỗi) vào dòng `admin_log`."
  def set_result(id, result) do
    text =
      case result do
        {:ok, msg} when is_binary(msg) -> msg
        {:ok, data} -> "ok " <> inspect(data, limit: 5)
        :ok -> "ok"
        {:error, msg} when is_binary(msg) -> "lỗi: " <> msg
        other -> inspect(other, limit: 5)
      end

    Repo.update_all(from(l in "admin_log", where: l.id == ^id),
      set: [result: String.slice(text, 0, 200)]
    )

    :ok
  end

  @doc "Các dòng `admin_log` mới nhất của lệnh `op` (vd. lịch sử tặng quà)."
  def recent_op(op, limit) do
    Repo.all(
      from l in "admin_log",
        where: l.op == ^op,
        order_by: [desc: l.id],
        limit: ^limit,
        select: %{
          id: l.id,
          admin: l.admin_name,
          target_id: l.target_id,
          params: l.params,
          result: l.result,
          at: l.inserted_at
        }
    )
  end

  @doc "Các dòng `admin_log` mới nhất (lọc theo người bị tác động nếu có `target_id`)."
  def recent(limit \\ 50, target_id \\ nil) do
    q =
      from l in "admin_log",
        order_by: [desc: l.id],
        limit: ^limit,
        select: %{
          id: l.id,
          admin: l.admin_name,
          op: l.op,
          target_id: l.target_id,
          params: l.params,
          result: l.result,
          at: l.inserted_at
        }

    q = if target_id, do: where(q, [l], l.target_id == ^target_id), else: q
    Repo.all(q)
  end

  @doc """
  D2 (DECISIONS "Quản trị D1–D4"): lọc nhật ký quản trị. `f`: `"admin"` (tên quản trị, chứa), `"cmd"` (lệnh, chứa; không dùng khóa `op` vì trùng tên lệnh quản trị),
  `"from"` / `"to"` (ngày `YYYY-MM-DD` giờ Việt Nam, gồm cả hai đầu), `"limit"` (tối đa `max`). Mới nhất trước.
  """
  def search(f, max \\ 500) when is_map(f) do
    limit = f["limit"] |> then(&if(is_integer(&1) and &1 > 0, do: min(&1, max), else: max))
    # ký tự đặc biệt của LIKE (`%`, `_`, `\`) tìm đúng chữ
    like = fn v -> "%" <> String.replace(String.trim(v), ~r/[%_\\]/, "\\\\\\0") <> "%" end

    q =
      from l in "admin_log",
        order_by: [desc: l.id],
        limit: ^limit,
        select: %{
          id: l.id,
          admin: l.admin_name,
          op: l.op,
          target_id: l.target_id,
          params: l.params,
          result: l.result,
          at: l.inserted_at
        }

    q =
      case f["admin"] do
        a when is_binary(a) and a != "" -> where(q, [l], ilike(l.admin_name, ^like.(a)))
        _ -> q
      end

    q =
      case f["cmd"] do
        o when is_binary(o) and o != "" -> where(q, [l], ilike(l.op, ^like.(o)))
        _ -> q
      end

    q =
      case vn_day(f["from"], 0) do
        nil -> q
        t -> where(q, [l], l.inserted_at >= ^t)
      end

    q =
      case vn_day(f["to"], 1) do
        nil -> q
        t -> where(q, [l], l.inserted_at < ^t)
      end

    Repo.all(q)
  end

  # đầu ngày `YYYY-MM-DD` (giờ Việt Nam) + `plus` ngày, theo giờ UTC không múi (cột inserted_at)
  defp vn_day(s, plus) when is_binary(s) do
    case Date.from_iso8601(s) do
      {:ok, d} ->
        d |> Date.add(plus) |> NaiveDateTime.new!(~T[00:00:00]) |> NaiveDateTime.add(-7 * 3600)

      _ ->
        nil
    end
  end

  defp vn_day(_, _), do: nil

  # đặt cấp / chuyển sinh kèm `"auto" => true`: chia lại điểm luôn như Dựng nhân vật tối đa
  defp auto(p, %{"auto" => true}, msg) do
    p = auto_stats(p)
    text = Enum.map_join(p.stats, ", ", fn {k, v} -> "#{k} #{v}" end)
    {:ok, p, "#{msg}; tự chia điểm: #{text}."}
  end

  defp auto(p, _a, msg), do: {:ok, p, msg <> "."}

  @doc "Chỉ số chia sẵn như Dựng nhân vật tối đa (xem `build(\"auto_stats\", _)`)."
  def auto_stats(p) do
    total =
      (p.level - 1) * Engine.points_per_level(p.cls) +
        Engine.rebirth_bonus(Map.get(p, :rebirths) || 0)

    base = Data.class(p.cls).base

    need =
      for uid <- Map.values(p.equip || %{}),
          g = Gear.find(p, uid),
          g != nil,
          {k, v} <- (Data.item(g.base) || %{})[:req] || %{},
          reduce: %{} do
        acc -> Map.update(acc, k, v - Map.get(base, k, 0), &max(&1, v - Map.get(base, k, 0)))
      end

    {add, left} =
      Enum.reduce(need, {%{}, total}, fn {k, v}, {add, left} ->
        n = min(max(0, v), left)
        {Map.put(add, k, n), left - n}
      end)

    share =
      Enum.map(Data.rules().admin_max_build.share[String.to_existing_atom(p.cls)], fn [k, r] ->
        {String.to_existing_atom(k), r}
      end)

    rest = left

    {add, left} =
      Enum.reduce(share, {add, left}, fn {k, r}, {add, left} ->
        n = floor(rest * r)
        {Map.update(add, k, n, &(&1 + n)), left - n}
      end)

    {first, _} = hd(share)
    add = Map.update(add, first, left, &(&1 + left))
    stats = Map.new(base, fn {k, v} -> {k, v + Map.get(add, k, 0)} end)
    p = %{p | stats: stats, points: 0}
    d = Engine.derived(p)
    Map.merge(p, %{hp: d.maxHp, mp: d.maxMp})
  end
end
