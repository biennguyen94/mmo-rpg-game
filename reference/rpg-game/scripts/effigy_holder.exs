# Chuẩn bị cho e2e/effigy.mjs: gọi vào server đang chạy (`elixir --sname mu --cookie hl -S mix phx.server`) qua Erlang
# distribution (như scripts/hacprep.exs): đặt nhân vật `uid` làm chủ Đông Cực với hình nhân cấp 100, CS hiện tại + 2
# (như test "chủ cực mượn sức hình nhân" trong test/hac_long_web/poles_test.exs), rồi mở đợt Tiên nhân.
#
#     elixir --sname e2e$RANDOM --cookie hl scripts/effigy_holder.exs <uid>
#
# Chỉ dùng cho máy thử: ghi đè chủ Đông Cực. Dọn lại: lệnh quản trị `tien_end` và `pole_reset` (bài e2e tự gọi ở cuối).
[uid] = System.argv()
uid = String.to_integer(uid)
{:ok, host} = :inet.gethostname()
node = :"#{System.get_env("HL_NODE", "mu")}@#{host}"
true = Node.connect(node) || raise "không kết nối được #{node}"

code = """
alias HacLong.{Accounts, Poles}
alias HacLong.Game.Session

uid = #{uid}
me = self()
# đọc nhân vật đang chơi trong Session (không đổi gì)
Session.admin(uid, fn p -> send(me, {:p, p}); {:ok, p, "e2e: đọc nhân vật"} end)
p = receive do {:p, p} -> p after 5000 -> raise "không đọc được nhân vật #{uid}" end

acct = Accounts.account(Accounts.get_user(uid))
strong = %{p | level: 100, rebirths: p.rebirths + 2}
who = %{uid: uid, account: acct.id, bot: false, name: p.name, rebirths: strong.rebirths, wing: 3}
Poles.put_holder("dong", who, strong)
Poles.start_invasion()
{:ok, p.name, strong.rebirths}
"""

{res, _} = :erpc.call(node, Code, :eval_string, [code])
IO.inspect(res, label: "effigy_holder")
