defmodule HacLong.Bots do
  @moduledoc """
  Người chơi AI (Phase 16, câu 16-A): `RULES.bots.count` bot (mặc định 0 = tắt, bật bằng `HL_BOTS`) chạy trên server như người chơi
  thật (đi lại, đánh quái, lên cấp, cộng điểm, mặc đồ rơi ra, về Nhà hồi máu, nói vài câu trong chat).

  - Mỗi bot là một tài khoản `bot_01`… (`users.role = "bot"`, mật khẩu ngẫu nhiên, không đăng nhập được
    bằng tay) có nhân vật thật trong database; điều khiển bởi `HacLong.Bots.Bot` qua `Session`.
  - Không đánh dấu là bot. Không lên bảng xếp hạng (`HacLong.Leaderboard` bỏ tài khoản bot), không nhận
    giao dịch, từ chối cược đấu; vẫn thách đấu (đấu trường) được.
  - Số bot chỉnh bằng biến môi trường `HL_BOTS` (0 là tắt); test tắt sẵn.
  - Quản trị bật / tắt bot (DECISIONS "Bật / tắt bot", anh yêu cầu 2026-11-22): tắt thì mọi bot thoát game như người đóng
    trình duyệt (tài khoản, nhân vật, đồ vẫn giữ trong database), không bot nào chạy cho tới khi bật lại; bật thì khởi động
    lại đủ `count/0` bot. Trạng thái là dòng `admin_log` op `bots_on` mới nhất (giữ qua khởi động lại server).
  """
  use Supervisor
  import Ecto.Query

  alias HacLong.{Accounts, Repo}
  alias HacLong.Accounts.User
  alias HacLong.Game.Data

  @names ~w(Hắc_Phong Bạch_Vân Thanh_Tùng Minh_Khang Gia_Huy Bảo_Ngọc Thu_Hà Đức_Anh Quốc_Bảo Hải_Đăng
            Ngọc_Lan Phong_Vũ Tuấn_Kiệt Lam_Anh Khánh_Linh Hoàng_Long Mộc_Miên Trúc_Lâm Vân_Phi Tiểu_Hổ
            Kim_Ngân Thiên_Ân Bích_Thủy Hùng_Cường Mai_Chi Tùng_Lâm Diệp_Anh Hà_My Trọng_Nghĩa An_Nhiên)
  @classes ~w(dk dw elf mg)

  def start_link(_), do: Supervisor.start_link(__MODULE__, :ok, name: __MODULE__)

  @doc "Số bot sẽ chạy (cấu hình `:bots, :count`, mặc định `RULES.bots.count`)."
  def count do
    Application.get_env(:hac_long, :bots, [])[:count] || Data.rules().bots.count
  end

  @impl true
  def init(:ok) do
    children = [
      {Registry, keys: :unique, name: HacLong.Bots.Registry},
      {DynamicSupervisor, name: HacLong.Bots.Sup, strategy: :one_for_one},
      {Task, &start_bots/0}
    ]

    Supervisor.init(children, strategy: :rest_for_one)
  end

  defp start_bots do
    if on?() do
      uids = for i <- 1..count()//1, count() > 0, do: ensure_account(i)

      # bang của bot (DECISIONS "Bang của bot"): có sẵn trước khi bot vào game, Công Thành Chiến đăng ký được
      if uids != [], do: HacLong.Bots.Guilds.ensure(uids)

      for {uid, i} <- Enum.with_index(uids, 1) do
        name = @names |> Enum.at(rem(i - 1, length(@names))) |> String.replace("_", " ")
        cls = Enum.at(@classes, rem(i - 1, 4))

        # đang chạy rồi (bật lại khi chưa tắt hết) thì thôi
        if Registry.lookup(HacLong.Bots.Registry, uid) == [],
          do:
            DynamicSupervisor.start_child(HacLong.Bots.Sup, {HacLong.Bots.Bot, {uid, name, cls}})
      end
    end

    :ok
  end

  @key {__MODULE__, :on}
  @chat_key {__MODULE__, :chat}

  @doc """
  Bot có được chat không (quản trị bật / tắt, DECISIONS "Quản trị: bật / tắt bot chat"): câu bot nói trên kênh chat bản đồ
  và câu máy chơi nói trong sòng bài (Tiến Lên, Xì Dách, Bầu Cua, Lô tô). Lưu ở `admin_log` (op `bots_chat`, dòng mới nhất),
  giữ qua khởi động lại; chưa đặt bao giờ / DB lỗi: bật.
  """
  def chat_on? do
    case :persistent_term.get(@chat_key, :unset) do
      :unset ->
        v =
          try do
            case HacLong.Admin.recent_op("bots_chat", 1) do
              [%{params: %{"on" => v}}] when is_boolean(v) -> v
              _ -> true
            end
          rescue
            _ -> true
          end

        :persistent_term.put(@chat_key, v)
        v

      v ->
        v
    end
  end

  @doc "Bật / tắt bot chat (người gọi đã ghi `admin_log` với `params.on`)."
  def set_chat(on) when is_boolean(on), do: :persistent_term.put(@chat_key, on)

  @doc "Bot đang được phép chạy không (quản trị bật / tắt; chưa đặt bao giờ hoặc DB lỗi: bật)."
  def on? do
    case :persistent_term.get(@key, :unset) do
      :unset ->
        v = load_on()
        :persistent_term.put(@key, v)
        v

      v ->
        v
    end
  end

  defp load_on do
    case HacLong.Admin.recent_op("bots_on", 1) do
      [%{params: %{"on" => v}}] when is_boolean(v) -> v
      _ -> true
    end
  rescue
    _ -> true
  end

  @doc """
  Bật / tắt bot (người gọi đã ghi `admin_log` với `params.on`). Tắt: mọi bot thoát game rồi dừng; bật: khởi động lại.
  Trả số bot đang chạy sau khi đổi.
  """
  def set(on) when is_boolean(on) do
    :persistent_term.put(@key, on)
    if on, do: start_bots(), else: stop_bots()
    running()
  end

  @doc "Số bot đang chạy."
  def running do
    case Process.whereis(HacLong.Bots.Sup) do
      nil -> 0
      _ -> DynamicSupervisor.count_children(HacLong.Bots.Sup).active
    end
  end

  defp stop_bots do
    if Process.whereis(HacLong.Bots.Sup) do
      for {_, pid, _, _} <- DynamicSupervisor.which_children(HacLong.Bots.Sup), is_pid(pid) do
        # thoát game (tắt tab như người đóng trình duyệt) rồi dừng hẳn; không trả lời kịp thì dừng luôn
        try do
          GenServer.call(pid, :shutdown, 5_000)
        catch
          :exit, _ -> DynamicSupervisor.terminate_child(HacLong.Bots.Sup, pid)
        end
      end
    end

    :ok
  end

  @doc "Tài khoản bot thứ `i` (tạo nếu chưa có), trả về id."
  def ensure_account(i) do
    username = "bot_" <> String.pad_leading("#{i}", 2, "0")

    user =
      Repo.get_by(User, username: username) ||
        case Accounts.register(%{
               "username" => username,
               "password" => Base.encode64(:crypto.strong_rand_bytes(18))
             }) do
          {:ok, u} -> u
          {:error, _} -> Repo.get_by!(User, username: username)
        end

    if user.role != "bot",
      do: Repo.update_all(from(u in User, where: u.id == ^user.id), set: [role: "bot"])

    user.id
  end

  @doc "Mã tài khoản mọi bot (`users.role = \"bot\"`)."
  def user_ids,
    do: Repo.all(from(u in User, where: u.role == "bot", select: u.id, order_by: u.id))

  @doc "Tài khoản có phải bot không."
  def bot?(user_id) when is_integer(user_id),
    do: Repo.exists?(from u in User, where: u.id == ^user_id and u.role == "bot")

  def bot?(_), do: false
end
