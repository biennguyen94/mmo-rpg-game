defmodule HacLong.Accounts do
  @moduledoc "Tài khoản người chơi: đăng ký, đăng nhập, token đăng nhập, đổi mật khẩu."

  import Ecto.Query

  alias HacLong.Repo
  alias HacLong.Accounts.{Password, User, UserToken}

  # token đăng nhập có hạn 30 ngày
  @token_max_age 30 * 24 * 3600

  def get_user(id), do: Repo.get(User, id)

  def register(attrs) do
    %User{} |> User.registration_changeset(attrs) |> Repo.insert()
  end

  def authenticate(username, password) when is_binary(username) and is_binary(password) do
    # dòng nhân vật thêm (`account_id`) không phải tài khoản: không đăng nhập được
    user =
      Repo.one(
        from u in User,
          where:
            u.username == ^(username |> String.trim() |> String.downcase()) and
              is_nil(u.account_id)
      )

    cond do
      user && Password.verify(password, user.password_hash) ->
        if banned?(user), do: {:error, {:banned, user}}, else: {:ok, user}

      user ->
        {:error, :invalid}

      true ->
        # chạy hash giả để thời gian phản hồi không lộ tên đăng nhập có tồn tại hay không
        Password.no_user_verify()
        {:error, :invalid}
    end
  end

  def authenticate(_, _), do: {:error, :invalid}

  @doc "Tài khoản đang bị khóa?"
  def banned?(%User{banned_until: nil}), do: false
  def banned?(%User{banned_until: t}), do: DateTime.compare(t, DateTime.utc_now()) == :gt

  @doc "Đang bị cấm chat?"
  def muted?(%User{muted_until: nil}), do: false
  def muted?(%User{muted_until: t}), do: DateTime.compare(t, DateTime.utc_now()) == :gt

  # ---------- Token đăng nhập ----------
  # Token là chuỗi ngẫu nhiên 32 byte; database chỉ giữ mã băm của nó. Mỗi lần đăng nhập
  # một token mới (mỗi thiết bị một token), xóa token là đăng xuất thiết bị đó.

  @doc "Tạo token đăng nhập mới cho `user`."
  def sign_token(%User{id: id}) do
    token = :crypto.strong_rand_bytes(32)
    Repo.insert!(%UserToken{user_id: id, token_hash: hash(token)})
    Base.url_encode64(token, padding: false)
  end

  def verify_token(token) when is_binary(token) do
    cutoff = DateTime.add(DateTime.utc_now(), -@token_max_age, :second)

    with {:ok, raw} <- Base.url_decode64(token, padding: false),
         %User{} = user <-
           Repo.one(
             from t in UserToken,
               join: u in assoc(t, :user),
               where: t.token_hash == ^hash(raw) and t.inserted_at > ^cutoff,
               select: u
           ),
         false <- banned?(user) do
      {:ok, user}
    else
      _ -> {:error, :invalid}
    end
  end

  def verify_token(_), do: {:error, :invalid}

  @doc """
  Vé WebSocket dùng một lần cho tài khoản `user`, vào nhân vật `cid` (mã người chơi của nhân vật, mặc định chính tài
  khoản; xem `HacLong.Accounts.WsTicket`). `cid` không thuộc tài khoản thì nil.
  """
  def issue_ws_ticket(user, cid \\ nil)

  def issue_ws_ticket(%User{id: id}, nil), do: HacLong.Accounts.WsTicket.issue(id)

  def issue_ws_ticket(%User{id: id}, cid) when is_integer(cid) do
    if cid in account_rows(id), do: HacLong.Accounts.WsTicket.issue(cid)
  end

  def issue_ws_ticket(_, _), do: nil

  @doc """
  Dùng vé WebSocket: `{:ok, player, account}` (vé bị xóa; `player` là dòng của nhân vật, `account` là tài khoản đăng
  nhập — có thể là cùng một dòng) hoặc `:error` (sai / đã dùng / hết hạn / bị khóa).
  """
  def consume_ws_ticket(ticket) do
    with {:ok, id} <- HacLong.Accounts.WsTicket.consume(ticket),
         %User{} = user <- get_user(id),
         %User{} = acct <- account(user),
         false <- banned?(acct) do
      {:ok, user, acct}
    else
      _ -> :error
    end
  end

  # ---------- Nhiều nhân vật (DECISIONS "Nhiều nhân vật") ----------

  @max_characters HacLong.Game.Data.rules().account.max_characters

  def max_characters, do: @max_characters

  @doc "Mã tài khoản của dòng / mã người chơi (nhân vật thêm trỏ về tài khoản; tài khoản là chính nó)."
  def account_id(%User{account_id: nil, id: id}), do: id
  def account_id(%User{account_id: a}), do: a

  def account_id(uid) when is_integer(uid) do
    Repo.one(from u in User, where: u.id == ^uid, select: coalesce(u.account_id, u.id))
  end

  def account_id(_), do: nil

  @ui_prefs HacLong.Game.Data.rules().ui_prefs

  @doc """
  Cài đặt giao diện của tài khoản chứa `uid` (DECISIONS "Tính năng C1–C6"): `%{khóa => chuỗi}`, rỗng nếu chưa lưu.
  """
  def ui_prefs(uid) when is_integer(uid) do
    case account_id(uid) do
      nil -> %{}
      a -> Repo.one(from u in User, where: u.id == ^a, select: u.ui_prefs) || %{}
    end
  end

  @doc """
  Lưu cài đặt giao diện cho tài khoản chứa `uid`. Chỉ giữ khóa trong `RULES.ui_prefs.keys`, giá trị là chuỗi dài tối đa
  `max_len` (khóa / giá trị khác bị bỏ). Trả `{:ok, prefs}`.
  """
  def save_ui_prefs(uid, prefs) when is_integer(uid) and is_map(prefs) do
    clean = clean_ui_prefs(prefs)

    case account_id(uid) do
      nil ->
        {:error, "Không tìm thấy tài khoản."}

      a ->
        from(u in User, where: u.id == ^a) |> Repo.update_all(set: [ui_prefs: clean])
        {:ok, clean}
    end
  end

  def save_ui_prefs(_, _), do: {:error, "Dữ liệu không hợp lệ."}

  @doc "Bỏ khóa lạ, giá trị không phải chuỗi hoặc quá dài."
  def clean_ui_prefs(prefs) do
    for {k, v} <- prefs,
        k in @ui_prefs.keys,
        is_binary(v),
        String.length(v) <= @ui_prefs.max_len,
        into: %{},
        do: {k, v}
  end

  @doc "Tài khoản (dòng đăng nhập) của `user`."
  def account(%User{account_id: nil} = u), do: u
  def account(%User{account_id: a}), do: get_user(a)

  @doc "Mọi mã người chơi của tài khoản chứa `uid` (tài khoản trước, rồi nhân vật thêm theo thứ tự tạo)."
  def account_rows(uid) when is_integer(uid) do
    case account_id(uid) do
      nil ->
        []

      a ->
        Repo.all(
          from u in User,
            where: u.id == ^a or u.account_id == ^a,
            order_by: [asc: u.id],
            select: u.id
        )
    end
  end

  @doc "Tên đăng nhập của tài khoản cho từng mã người chơi: `%{uid => tên}`."
  def account_names([]), do: %{}

  def account_names(ids) do
    Repo.all(
      from u in User,
        join: a in User,
        on: a.id == coalesce(u.account_id, u.id),
        where: u.id in ^ids,
        select: {u.id, a.username}
    )
    |> Map.new()
  end

  @doc "Các mã người chơi khác cùng tài khoản với `uid`."
  def siblings(uid), do: account_rows(uid) -- [uid]

  @doc """
  Nhân vật của tài khoản `acct` (mã tài khoản), cũ trước: `[%{id, name, cls, level, rebirths, map, played_at, look}]`
  (`id`: mã người chơi để vào game; `look`: hình nhân vật mặc đồ như `Engine.look/1`, cho màn chọn nhân vật).
  """
  def characters(acct) when is_integer(acct) do
    acct
    |> character_rows()
    |> Enum.map(fn c ->
      look =
        case HacLong.Game.Characters.load(c.id) do
          nil -> nil
          p -> HacLong.Game.Engine.look(p)
        end

      Map.put(c, :look, look)
    end)
  end

  defp character_rows(acct) do
    Repo.all(
      from u in User,
        join: c in HacLong.Game.Character,
        on: c.user_id == u.id,
        where: u.id == ^acct or u.account_id == ^acct,
        order_by: [asc: c.inserted_at, asc: u.id],
        select: %{
          id: u.id,
          name: c.name,
          cls: c.cls,
          level: c.level,
          rebirths: c.rebirths,
          map: c.map_id,
          played_at: c.updated_at
        }
    )
  end

  @doc """
  Chỗ để tạo nhân vật mới của tài khoản `acct`: mã người chơi chưa có nhân vật (dòng tài khoản, dòng thêm bỏ dở) hoặc
  dòng thêm mới tạo. `{:ok, uid}` / `{:error, msg}` khi đã đủ #{@max_characters} nhân vật.
  """
  def character_slot(%User{account_id: nil} = acct) do
    free =
      Repo.one(
        from u in User,
          left_join: c in HacLong.Game.Character,
          on: c.user_id == u.id,
          where: (u.id == ^acct.id or u.account_id == ^acct.id) and is_nil(c.id),
          order_by: [asc: u.id],
          limit: 1,
          select: u.id
      )

    cond do
      free ->
        {:ok, free}

      length(character_rows(acct.id)) >= @max_characters ->
        {:error, "Mỗi tài khoản tối đa #{@max_characters} nhân vật."}

      true ->
        # tên đăng nhập nội bộ (không đăng nhập được: có `account_id`, mật khẩu ngẫu nhiên)
        suffix = Base.url_encode64(:crypto.strong_rand_bytes(6), padding: false)
        now = DateTime.utc_now() |> DateTime.truncate(:second)

        row =
          Repo.insert!(%User{
            username: "~#{acct.id}~#{suffix}",
            password_hash: Password.hash(Base.encode64(:crypto.strong_rand_bytes(24))),
            role: "player",
            account_id: acct.id,
            # cấm chat / khóa của tài khoản áp cả nhân vật mới
            muted_until: acct.muted_until,
            banned_until: acct.banned_until,
            ban_reason: acct.ban_reason,
            inserted_at: now,
            updated_at: now
          })

        {:ok, row.id}
    end
  end

  def character_slot(_), do: {:error, "Không có tài khoản."}

  @doc """
  Xóa nhân vật `cid` của tài khoản `acct`: phải gõ đúng tên nhân vật và mật khẩu tài khoản. Đồ, vàng, bạn bè, bang, thư,
  hàng trên chợ của nhân vật đó mất hẳn (anh duyệt: không chuyển vào thùng chung). Chủ bang phải nhường trước.
  """
  def delete_character(%User{account_id: nil} = acct, cid, name, password) do
    c = cid in account_rows(acct.id) && Repo.get_by(HacLong.Game.Character, user_id: cid)

    cond do
      !c ->
        {:error, "Không có nhân vật này."}

      HacLong.Game.Names.key(to_string(name)) != c.name_key ->
        {:error, "Tên nhân vật không đúng."}

      not match?({:ok, _}, authenticate(acct.username, to_string(password))) ->
        {:error, "Mật khẩu không đúng."}

      Repo.exists?(from g in "guilds", where: g.leader_id == ^cid) ->
        {:error, "#{c.name} đang là chủ bang: nhường chủ bang hoặc giải tán bang trước."}

      true ->
        HacLong.Game.Session.stop(cid)
        HacLongWeb.Endpoint.broadcast("user_socket:#{cid}", "disconnect", %{})
        wipe_character(acct.id, cid)
        {:ok, c.name}
    end
  end

  def delete_character(_, _, _, _), do: {:error, "Không có tài khoản."}

  @admin_page 30

  @doc "Ghi IP lần đăng nhập gần nhất của tài khoản (Quản trị → tài khoản nghi nhiều nick)."
  def touch_ip(acct_id, ip) when is_integer(acct_id) and is_binary(ip) do
    Repo.update_all(from(u in User, where: u.id == ^acct_id),
      set: [last_ip: String.slice(ip, 0, 64)]
    )

    :ok
  end

  def touch_ip(_, _), do: :ok

  @doc "Ghi lần vào game gần nhất của tài khoản (dòng tài khoản `acct_id`)."
  def touch_login(acct_id) do
    now = DateTime.truncate(DateTime.utc_now(), :second)
    Repo.update_all(from(u in User, where: u.id == ^acct_id), set: [last_login_at: now])
    :ok
  end

  @doc """
  Quản trị: tài khoản đã đăng ký (không tính dòng nhân vật thêm), mới đăng ký trước. `q`: lọc theo tên đăng nhập hoặc
  tên nhân vật (không phân biệt hoa thường); `bots`: có tính tài khoản bot không. Trang `page` (từ 1), mỗi trang 30.
  Trả `%{total, page, pages, rows: [%{id, username, role, at, last_login, banned, chars: [%{id, name, level, rebirths}]}]}`.
  """
  def admin_accounts(q, page, bots \\ false, country \\ nil) do
    q = if is_binary(q), do: String.trim(q), else: ""
    page = if is_integer(page) and page > 0, do: page, else: 1
    like = "%" <> String.replace(q, ~w(% _ \\), &("\\" <> &1)) <> "%"

    base =
      from u in User,
        where: is_nil(u.account_id),
        where: ^bots or u.role != "bot"

    # lọc theo cờ (DECISIONS "Quốc kỳ cạnh tên"): "none" = chưa có cờ
    base =
      case country do
        "none" ->
          from(u in base, where: is_nil(u.country))

        c when is_binary(c) and c != "" ->
          from(u in base, where: u.country == ^String.downcase(c))

        _ ->
          base
      end

    base =
      if q == "",
        do: base,
        else:
          from(u in base,
            where:
              ilike(u.username, ^like) or
                u.id in subquery(
                  from c in HacLong.Game.Character,
                    join: r in User,
                    on: r.id == c.user_id,
                    where: ilike(c.name, ^like),
                    select: coalesce(r.account_id, r.id)
                )
          )

    total = Repo.aggregate(base, :count)

    users =
      Repo.all(
        from u in base,
          order_by: [desc: u.inserted_at, desc: u.id],
          limit: @admin_page,
          offset: ^((page - 1) * @admin_page),
          select: %{
            id: u.id,
            username: u.username,
            role: u.role,
            at: u.inserted_at,
            last_login: u.last_login_at,
            banned_until: u.banned_until,
            country: u.country
          }
      )

    chars =
      Repo.all(
        from u in User,
          join: c in HacLong.Game.Character,
          on: c.user_id == u.id,
          where: u.id in ^Enum.map(users, & &1.id) or u.account_id in ^Enum.map(users, & &1.id),
          order_by: [asc: c.inserted_at],
          select:
            {coalesce(u.account_id, u.id),
             %{id: u.id, name: c.name, level: c.level, rebirths: c.rebirths}}
      )
      |> Enum.group_by(&elem(&1, 0), &elem(&1, 1))

    now = DateTime.utc_now()

    rows =
      for u <- users do
        %{
          id: u.id,
          username: u.username,
          role: u.role,
          at: u.at,
          last_login: u.last_login,
          banned: u.banned_until != nil and DateTime.compare(u.banned_until, now) == :gt,
          country: u.country || (u.role == "bot" && HacLong.Flags.bot_flag(u.id)) || nil,
          chars: Map.get(chars, u.id, [])
        }
      end

    %{
      total: total,
      page: page,
      pages: max(1, div(total + @admin_page - 1, @admin_page)),
      rows: rows
    }
  end

  @doc """
  Quản trị xóa hẳn tài khoản `acct` (dòng tài khoản) cùng mọi nhân vật của nó: tắt Session, ngắt kết nối, ghi nhật ký
  vàng / đồ (`DELETE`) rồi xóa các dòng `users` (bạn bè, thư, chợ, bang… xóa dây chuyền theo khóa ngoại). Không xóa
  quản trị viên, chính mình; nhân vật đang là chủ bang thì tự nhường chủ bang / giải tán bang (`Guilds.handover/1`). `{:ok, username, số nhân vật}`.
  """
  def admin_delete_account(acct, admin_uid) when is_integer(acct) do
    u = get_user(acct)
    rows = if u, do: account_rows(acct), else: []

    cond do
      u == nil or u.account_id != nil ->
        {:error, "Không có tài khoản này."}

      u.role == "admin" ->
        {:error, "Không xóa tài khoản quản trị."}

      acct == account_id(admin_uid) ->
        {:error, "Không tự xóa tài khoản của mình."}

      true ->
        # chủ bang: tự nhường cho phó bang / thành viên góp nhiều nhất, bang chỉ còn mình thì giải tán
        for uid <- rows, do: HacLong.Guilds.handover(uid)

        for uid <- rows do
          HacLong.Game.Session.stop(uid)
          HacLongWeb.Endpoint.broadcast("user_socket:#{uid}", "disconnect", %{})
        end

        n = Repo.aggregate(from(c in HacLong.Game.Character, where: c.user_id in ^rows), :count)

        Repo.transaction(fn ->
          for uid <- rows, do: HacLong.Game.Characters.delete!(uid)
          Repo.delete_all(from x in User, where: x.account_id == ^acct)
          Repo.delete_all(from x in User, where: x.id == ^acct)
        end)

        {:ok, u.username, n}
    end
  end

  def admin_delete_account(_, _), do: {:error, "Không có tài khoản này."}

  # Nhân vật thêm: xóa dòng `users` (mọi bảng gắn theo xóa kèm). Nhân vật trên dòng tài khoản: xóa nhân vật và dữ liệu
  # người chơi gắn theo mã đó, giữ những gì của tài khoản (token, câu hỏi bảo mật, chặn chat, báo cáo, yêu cầu mật khẩu).
  defp wipe_character(acct, cid) do
    Repo.transaction(fn ->
      HacLong.Game.Characters.delete!(cid)

      if cid == acct do
        for {table, cols} <- [
              {"friends", [:user_id, :friend_id]},
              {"private_messages", [:from_id, :to_id]},
              {"guild_members", [:user_id]},
              {"guild_requests", [:user_id]},
              {"mails", [:user_id]},
              {"market_listings", [:seller_id]},
              {"pk_matches", [:a_id, :b_id]},
              {"pvp", [:user_id]},
              {"rare_pets", [:user_id]}
            ],
            col <- cols do
          Repo.delete_all(from t in table, where: field(t, ^col) == ^cid)
        end
      else
        Repo.delete_all(from u in User, where: u.id == ^cid and u.account_id == ^acct)
      end
    end)

    :ok
  end

  @doc "Đăng xuất thiết bị đang dùng `token`."
  def revoke_token(token) when is_binary(token) do
    with {:ok, raw} <- Base.url_decode64(token, padding: false) do
      Repo.delete_all(from t in UserToken, where: t.token_hash == ^hash(raw))
    end

    :ok
  end

  def revoke_token(_), do: :ok

  @doc "Đăng xuất mọi thiết bị của `user`."
  def revoke_all(%User{id: id}) do
    Repo.delete_all(from t in UserToken, where: t.user_id == ^id)
    :ok
  end

  @doc "Đổi mật khẩu: kiểm tra mật khẩu cũ, rồi thu hồi mọi token cũ."
  def change_password(%User{} = user, current, new) do
    with {:ok, _} <- authenticate(user.username, current) do
      cs = User.password_changeset(user, %{"password" => new})

      case Repo.update(cs) do
        {:ok, user} ->
          revoke_all(user)
          {:ok, user}

        error ->
          error
      end
    end
  end

  # ---------- Câu hỏi bảo mật (DECISIONS "Câu hỏi bảo mật") ----------

  @doc "Câu trả lời chuẩn hóa trước khi băm / so: bỏ khoảng trắng thừa, không phân biệt hoa thường."
  def normalize_answer(a) when is_binary(a),
    do:
      a
      |> :unicode.characters_to_nfc_binary()
      |> String.downcase()
      |> String.split()
      |> Enum.join(" ")

  def normalize_answer(_), do: nil

  @doc "Câu hỏi bảo mật của tài khoản `username` (id), nil nếu không có tài khoản / chưa đặt (tài khoản bot: nil)."
  def security_question(username) when is_binary(username) do
    case Repo.get_by(User, username: username |> String.trim() |> String.downcase()) do
      %User{role: role, security_question: q} when role != "bot" -> q
      _ -> nil
    end
  end

  def security_question(_), do: nil

  @doc """
  Quên mật khẩu: câu trả lời đúng thì đặt mật khẩu mới và đăng xuất mọi thiết bị. `{:ok, user}`,
  `{:error, :invalid}` (sai / không có tài khoản / chưa đặt câu hỏi) hoặc `{:error, changeset}` (mật khẩu mới không hợp lệ).
  """
  def recover(username, answer, new_password) when is_binary(username) do
    u = Repo.get_by(User, username: username |> String.trim() |> String.downcase())
    a = normalize_answer(answer)

    cond do
      u == nil or u.role == "bot" or u.security_answer_hash == nil or a == nil ->
        Password.no_user_verify()
        {:error, :invalid}

      not Password.verify(a, u.security_answer_hash) ->
        {:error, :invalid}

      true ->
        case Repo.update(User.password_changeset(u, %{"password" => new_password})) do
          {:ok, u} ->
            revoke_all(u)
            {:ok, u}

          error ->
            error
        end
    end
  end

  def recover(_, _, _), do: {:error, :invalid}

  @doc "Đặt / đổi câu hỏi bảo mật: cần mật khẩu hiện tại."
  def set_security(%User{} = user, current, question, answer) do
    with {:ok, _} <- authenticate(user.username, current) do
      user
      |> User.security_changeset(%{"question" => question, "answer" => answer})
      |> Repo.update()
    end
  end

  defp hash(raw), do: :crypto.hash(:sha256, raw)
end
