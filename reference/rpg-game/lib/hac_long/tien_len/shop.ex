defmodule HacLong.TienLen.Shop do
  @moduledoc """
  Cửa hàng Tiến Lên (port `TienLen.Shop` của repo Tiến Lên Miền Nam, SH1; anh yêu cầu 2026-11-20): **mặt sau lá bài**
  (người cùng bàn đều thấy; "Cổ điển" miễn phí, ai cũng có sẵn và dùng mặc định). **Mặt bàn** không bán: quản trị chọn
  một mặt bàn chung cho mọi bàn (`table/0`, `set_table/1`, lưu dòng `admin_log` op `tienlen_table` mới nhất). Hình chỉ là
  CSS (`back-<id>`, `felt-<id>` trong style.css), không có tác dụng gì tới ván.

  - Giá = giá xu repo gốc × `RULES.tienlen.shop_price_mult`, trả bằng vàng nhân vật (`HacLong.TienLen.Gold.spend/5`,
    nhật ký vàng `TIENLEN`); không hoàn, không tặng.
  - Đồ đã mua lưu bảng `tienlen_items` (`user_id`, `item_id`, `equipped`); khóa (`user_id`, `item_id`) nên không trả
    hai lần một món.
  """
  import Ecto.Query

  alias HacLong.Repo
  alias HacLong.TienLen.Gold

  @mult HacLong.Game.Data.rules().tienlen.shop_price_mult

  @items [
    %{id: "classic", kind: "card_back", name: "Cổ điển", icon: "🂠", base: 0},
    # Heo đất: có sẵn cho mọi người và là mặt sau mặc định (anh yêu cầu 2026-11-21)
    %{id: "heo_dat", kind: "card_back", name: "Heo đất", icon: "🐷", base: 0},
    %{id: "meo_u", kind: "card_back", name: "Mèo ú", icon: "🐱", base: 400},
    %{id: "lixi", kind: "card_back", name: "Bao lì xì", icon: "🧧", base: 500},
    %{id: "tra_sua", kind: "card_back", name: "Trà sữa trân châu", icon: "🧋", base: 500},
    %{id: "banh_mi", kind: "card_back", name: "Bánh mì Sài Gòn", icon: "🥖", base: 500},
    %{id: "hoa_mai", kind: "card_back", name: "Hoa mai", icon: "🌼", base: 600},
    %{id: "ngan_ha", kind: "card_back", name: "Dải ngân hà", icon: "✨", base: 1_000},
    %{id: "rong_vang", kind: "card_back", name: "Rồng vàng", icon: "🐉", base: 1_500},
    # Tết (DECISIONS "Sòng bài: chế độ Tết")
    %{id: "de_vang", kind: "card_back", name: "Dê vàng Đinh Mùi", icon: "🐐", base: 800},
    %{id: "banh_chung", kind: "card_back", name: "Bánh chưng", icon: "🎍", base: 500},
    %{id: "cau_doi", kind: "card_back", name: "Câu đối đỏ", icon: "🧧", base: 500},
    %{id: "phao_tep", kind: "card_back", name: "Pháo tép", icon: "🧨", base: 500},
    %{id: "felt", kind: "table", name: "Nỉ xanh cổ điển", icon: "🟩", base: 0},
    %{id: "quan_coc", kind: "table", name: "Quán cóc vỉa hè", icon: "🪑", base: 500},
    %{id: "ca_phe", kind: "table", name: "Cà phê sữa đá", icon: "☕", base: 500},
    %{id: "ruong_lua", kind: "table", name: "Ruộng lúa quê nhà", icon: "🌾", base: 600},
    %{id: "bai_bien", kind: "table", name: "Bãi biển Vũng Tàu", icon: "🏖️", base: 700},
    %{id: "tet", kind: "table", name: "Tết đỏ vàng", icon: "🧧", base: 800},
    %{id: "trung_thu", kind: "table", name: "Đêm Trung thu", icon: "🏮", base: 800},
    %{id: "vu_tru", kind: "table", name: "Vũ trụ bao la", icon: "🌌", base: 1_200},
    %{id: "song_bai", kind: "table", name: "Sòng bài Las Vegas", icon: "🎰", base: 1_500},
    %{id: "chieu_hoa", kind: "table", name: "Chiếu hoa ngày Tết", icon: "🎋", base: 800},
    %{id: "mam_ngu_qua", kind: "table", name: "Mâm ngũ quả", icon: "🍊", base: 800}
  ]
  @defaults %{"card_back" => "heo_dat", "table" => "felt"}

  @doc "Mặt sau lá bài mặc định (người chưa chọn, máy chơi)."
  def default_back, do: @defaults["card_back"]

  @doc "Món bán ở cửa hàng: mặt sau lá bài (có `price` vàng)."
  def items,
    do:
      for(
        i <- @items,
        i.kind == "card_back",
        do:
          i
          |> Map.put(:price, i.base * @mult)
          |> Map.put(:default, i.id == @defaults["card_back"])
      )

  @doc "Các mặt bàn quản trị chọn được."
  def tables, do: for(i <- @items, i.kind == "table", do: Map.take(i, [:id, :name, :icon]))

  @doc "Mặt bàn chung đang dùng (quản trị đặt; mặc định `felt`)."
  def table do
    case :persistent_term.get({__MODULE__, :table}, nil) do
      nil ->
        t = loaded_table()
        :persistent_term.put({__MODULE__, :table}, t)
        t

      t ->
        t
    end
  end

  @doc "Quản trị đặt mặt bàn chung."
  def set_table(id) do
    if Enum.any?(tables(), &(&1.id == id)) do
      :persistent_term.put({__MODULE__, :table}, id)
      {:ok, id}
    else
      {:error, "Không có mặt bàn này."}
    end
  end

  defp loaded_table do
    case HacLong.Admin.recent_op("tienlen_table", 1) do
      [%{params: %{"id" => id}}] ->
        if Enum.any?(tables(), &(&1.id == id)), do: id, else: @defaults["table"]

      _ ->
        @defaults["table"]
    end
  rescue
    _ -> @defaults["table"]
  end

  @doc "Món theo id, hoặc nil."
  def item(id), do: Enum.find(items(), &(&1.id == id))

  defp rows(uid),
    do:
      Repo.all(
        from t in "tienlen_items", where: t.user_id == ^uid, select: {t.item_id, t.equipped}
      )

  @doc "Cửa hàng của `uid`: mọi món, đã có (`owned`, gồm món miễn phí), đang dùng mỗi loại (`equipped`)."
  def view(uid) do
    r = rows(uid)

    %{
      items: items(),
      owned: Enum.uniq(Enum.map(r, &elem(&1, 0)) ++ for(i <- items(), i.price == 0, do: i.id)),
      equipped: equipped(uid, r),
      table: table()
    }
  end

  @doc "Món đang dùng mỗi loại: `%{\"card_back\" => id, \"table\" => id}`."
  def equipped(uid, r \\ nil) do
    on = for {id, true} <- r || rows(uid), it = item(id), into: %{}, do: {it.kind, id}
    @defaults |> Map.merge(on) |> Map.put("table", table())
  end

  @doc "Mua món `id` (trừ vàng, chưa dùng). `{:ok, view}` / `{:error, lý_do}`."
  def buy(uid, id) do
    it = item(id)

    owned =
      it &&
        (it.price == 0 or
           Repo.exists?(from t in "tienlen_items", where: t.user_id == ^uid and t.item_id == ^id))

    cond do
      it == nil ->
        {:error, "Không có món này."}

      owned ->
        {:error, "Đã có món này."}

      true ->
        case Gold.spend(uid, it.price, "tienlen_shop", "shop:#{id}") do
          {:ok, _left} ->
            now = DateTime.truncate(DateTime.utc_now(), :second)

            Repo.insert_all(
              "tienlen_items",
              [%{user_id: uid, item_id: id, equipped: false, inserted_at: now}],
              on_conflict: :nothing
            )

            {:ok, view(uid)}

          {:error, :insufficient_coins} ->
            {:error, "Không đủ vàng (cần #{it.price})."}

          _ ->
            {:error, "Chưa mua được, thử lại."}
        end
    end
  end

  @doc "Dùng món `id` đã có (miễn phí). `{:ok, view}` / `{:error, lý_do}`."
  def equip(uid, id) do
    it = item(id)

    cond do
      it == nil ->
        {:error, "Không có món này."}

      it.price > 0 and
          not Repo.exists?(
            from t in "tienlen_items", where: t.user_id == ^uid and t.item_id == ^id
          ) ->
        {:error, "Chưa mua món này."}

      true ->
        same = for i <- items(), i.kind == it.kind, do: i.id

        Repo.transaction(fn ->
          Repo.update_all(
            from(t in "tienlen_items", where: t.user_id == ^uid and t.item_id in ^same),
            set: [equipped: false]
          )

          # món miễn phí cũng ghi một dòng để nhớ lựa chọn (Cổ điển khác mặc định Heo đất)
          now = DateTime.truncate(DateTime.utc_now(), :second)

          Repo.insert_all(
            "tienlen_items",
            [%{user_id: uid, item_id: id, equipped: true, inserted_at: now}],
            on_conflict: [set: [equipped: true]],
            conflict_target: [:user_id, :item_id]
          )
        end)

        {:ok, view(uid)}
    end
  end
end
