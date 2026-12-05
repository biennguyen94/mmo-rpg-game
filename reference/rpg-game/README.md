# Hắc Long RPG

Game nhập vai chơi trên trình duyệt, tối ưu cho điện thoại: đi trên bản đồ ô vuông, bước vào quái
để đánh, lên cấp, mua đồ, hạ trùm từng vùng và cuối cùng tiêu diệt **Hắc Long**.

Server viết bằng **Elixir + Phoenix + PostgreSQL**: đăng ký/đăng nhập, nhân vật lưu trong
database, toàn bộ luật chơi (chiến đấu, rơi đồ, mua bán) chạy trên server. Trình duyệt chỉ
vẽ giao diện và gửi thao tác qua Phoenix Channels, nên không sửa được chỉ số từ phía người chơi.

## Chạy

Cần Elixir ≥ 1.14 (OTP ≥ 25) và PostgreSQL (mặc định `postgres`/`postgres` trên `localhost`,
sửa trong `config/dev.exs`).

```bash
mix setup          # tải thư viện, tạo database, chạy migration
mix phx.server     # mở http://localhost:4000
mix test           # chạy test (cần PostgreSQL)
node --test test/js/*.test.mjs   # test hàm thuần của giao diện
node e2e/run.mjs   # e2e trình duyệt thật (chuẩn bị: e2e/README.md)
```

## Nội dung

- 4 lớp nhân vật như MU: **Kiếm Sĩ**, **Phù Thủy**, **Tiên Nữ**, **Đấu Sĩ** (mỗi tài khoản một nhân vật),
  mỗi lớp 3 kỹ năng tốn MP (mở ở cấp 1, 10, 25)
- Bản đồ ô vuông: Nhà riêng, Làng và 6 vùng đất; mỗi vùng có 2 bản đồ quái và một phòng trùm,
  nối với nhau bằng cổng. Quái dùng chung giữa mọi người, đi lang thang và hồi lại sau khi bị hạ;
  thấy người chơi khác trên cùng bản đồ. Nhân vật và quái di chuyển mượt
- Đài Phúc Lành ở Làng và sâu trong mỗi vùng: chạm để nhận phúc lành của vùng và đặt điểm hồi sinh; đi xa dùng Chọn bản đồ
- 24 loại quái thường, 6 trùm trong phòng riêng (hỏi xác nhận trước khi đấu; hạ trùm để mở
  cổng sang vùng tiếp theo)
- Chiến đấu theo lượt: tấn công, kỹ năng (có hồi chiêu), uống máu, bỏ chạy; hiệu ứng trạng thái
  (độc, bỏng, choáng, suy yếu, cuồng nộ...)
- Đồ rơi từ quái kiểu MU: đồ thường (May mắn, Kỹ năng, dòng cộng thêm +4…+16), đồ hoàn hảo, đồ Thần (DECISIONS B-15)
- Sổ tay quái vật: hạ đủ mốc mỗi loài thì đánh loài đó mạnh hơn
- Chuyển sinh ở cấp 50: về cấp 1 với điểm tiềm năng cộng thêm
- Ngày và đêm theo giờ Việt Nam; ban đêm có quái Bóng Đêm
- Rương Báu ở Thợ Rèn (ra đồ ngẫu nhiên), Rương Gia Truyền ở Nhà mở mỗi ngày
- Bang hội: lập/vào bang, chat bang, quỹ bang lên cấp, nhiệm vụ bang mỗi tuần, bảng xếp hạng bang
  (theo quỹ và theo sát thương lên trùm thế giới)
- Nhân vật mặc đúng đồ đang trang bị (người khác cũng thấy); thú cưng đi theo sau, thỉnh thoảng
  cắn thêm một đòn trong trận, lên cấp theo số trận thắng (cấp 5 học kỹ năng riêng); hạ đủ 100
  con một loài quái thường thì thuần phục được loài đó
- Trang trí nhà bằng đồ mua ở Thợ Mộc; nhà tiện nghi thì thêm kinh nghiệm; thăm và khen nhà
  người khác
- Tổ đội tối đa 3 người: đánh chung một con quái, chia thưởng, chat tổ đội
- Chạm vào người chơi khác để xem đồ, mời tổ đội, thách đấu ở đấu trường (PvP với bản sao chỉ số,
  điểm Elo)
- Chợ giữa người chơi: rao bán, mua; tiền bán được gửi qua hộp thư
- Giao dịch trực tiếp: hai bên bỏ đồ/vàng vào, cả hai xác nhận thì mới đổi
- Bạn bè và nhắn tin riêng: kết bạn theo tên hoặc chạm vào người khác, xem ai đang online,
  tin chưa đọc
- Nghề: Bác Đầu Bếp nấu món ăn tăng chỉ số trong vài trận; Thợ Rèn rèn đồ chỉ số ngẫu nhiên
  từ quặng; nghề lên cấp theo số lần làm
- Lễ hội theo mùa (Trung Thu, Bí Ngô, Giáng Sinh, Tết): quái rơi quà lễ hội, thêm kinh
  nghiệm, đổi đồ trang trí chỉ có trong mùa ở Người Tổ Chức Hội
- Lên cấp nhận 5 điểm tiềm năng (Đấu Sĩ 7) để cộng vào Sức mạnh, Nhanh nhẹn, Thể lực, Năng lượng (STR / AGI /
  VIT / ENE như MU); chỉ số nào tăng tấn công tùy lớp. Lên cấp, nghỉ trọ, uống nước giếng hồi đầy máu và MP
- NPC trong Làng: Trưởng Làng giao nhiệm vụ, Thợ Rèn bán vũ khí/giáp/khiên, Bà Lang bán và pha
  thuốc, Chủ Quán Trọ cho nghỉ; mua bán phải đến gặp họ. 2 món đồ hiếm chỉ rơi từ trùm
- Hái Thảo Dược/Linh Chi, đào Quặng Sắt/Mithril trên bản đồ (dùng chung, mọc lại); mang đi pha
  đồ uống ở Bà Lang, bán, nộp nhiệm vụ hoặc nhờ Thợ Rèn nâng cấp đồ đang mặc (tới +5)
- Câu cá ở hồ nước: phao chìm thì giật đúng lúc; Cá Chép Vàng rất hiếm; Bác Đầu Bếp nấu cá thành
  món ăn; việc hằng ngày có câu cá. Hồ Long Vương (từ cấp 30): câu được thú hiếm Long Vương (mỗi giờ Ngài nổi
  3 phút ở một ô nước ngẫu nhiên; thả trúng ô đó 1/2.000, Long Khí tới ×3, Mồi Rồng ×2; Đàn Cá Vàng 15 phút
  một lần, việc ngày của Ông Lão), Bia Long Vương ghi tên người câu được
- 18 nhiệm vụ: mỗi vùng một việc diệt quái, một việc thu thập, một việc hạ trùm
- Việc hằng ngày ở Bảng Tin: 3 việc mới mỗi ngày cho mỗi người, theo các vùng đã mở
- Tên nhân vật không trùng nhau (không phân biệt hoa thường)
- Hướng dẫn người mới 5 bước (có vòng sáng chỉ đường trên bản đồ), xong được quà tân thủ
- 36 thành tựu, 28 danh hiệu hiện cạnh tên trong chat và bảng xếp hạng
- Hộp thư: thưởng nhận lúc vắng mặt, quà của quản trị viên
- Âm thanh và nhạc nền tự tổng hợp (Web Audio): nhạc đổi theo nơi đang đứng, ngày đêm, trận đánh; bật/tắt riêng
- Chat thế giới (bong bóng lời nói trên đầu người cùng bản đồ) và bảng xếp hạng: cấp cao nhất,
  săn nhiều nhất, ai hạ Hắc Long trước. Bấm tên người khác trong khung chat để báo cáo tin
  nhắn hoặc chặn người đó
- Trùm thế giới: Cổ Long Ba Đầu xuất hiện định kỳ ở Tế Đàn, cả server đánh chung một thanh máu,
  chia thưởng theo sát thương
- Tháp Vô Tận: leo từng tầng sinh ngẫu nhiên, quái mạnh dần không có trần, bảng kỷ lục
- Gục ngã mất 10% vàng và tỉnh dậy ở Nhà; giếng nước ở Nhà hồi máu miễn phí
- Mỗi tài khoản một nhân vật, lưu sau mỗi thao tác, chơi tiếp được trên thiết bị khác

- Quản trị viên: xử lý báo cáo, cấm chat, khóa tài khoản, thông báo cả server, tặng quà qua
  hộp thư, gọi trùm thế giới

Thêm từ đợt 8 phase 2026-10 (`docs/archive/PHASE_PLAN.md`):

- 10 kỹ năng Tháp Thử Thách mỗi lớp (mở ở tầng 10 … 100), **nguyên tố** khắc nhau, mang **bộ 4 kỹ năng** vào trận
- **10 vùng đất chuyển sinh** cấp quái 52–150 (cần chuyển sinh 1…10), rơi đồ quý hơn; Tháp tầng 61–160 dùng quái các vùng này
- **Tự đánh** khi đang mở game: chọn quái, % uống bình, lọc đồ quý; tự tắt khi hết bình, có người tên đỏ, rời bản đồ
- **Bản đồ động**: nước gợn, cây lay, thời tiết theo vùng, đom đóm / đèn lồng ban đêm, khói bếp (tắt được)
- Người chơi AI biết về Làng mua bình, nghỉ trọ
- Bộ hình đồ **Pixel** CC0 thay cho hình MU (Menu → Cài đặt → Hình đồ)
- Đồ rơi lúc túi đồ hiếm đầy gửi vào Hộp thư; hủy đồ ngay trên bảng kết quả trận; ép đồ trong túi ở Thợ Rèn

Một lượt chơi từ đầu đến khi hạ Hắc Long mất khoảng 430 trận nếu chỉ đánh quái, khoảng 340
trận nếu làm cả nhiệm vụ và việc hằng ngày (theo mô phỏng).

## Cách hoạt động

```
Trình duyệt (priv/static: index.html, js/ui.js, js/net.js)
   │  POST /api/register, /api/login  → token
   │  POST /api/ws-ticket (token ở header) → vé dùng một lần
   │  WebSocket /socket?ticket=…  → kênh "game" {v: phiên bản giao diện}
   ▼
HacLongWeb.GameChannel ── lệnh {"act": "attack"} ──▶ HacLong.Game.Session (1 tiến trình / tài khoản)
        ▲                                               │  HacLong.Game.Commands  (kiểm tra đầu vào)
        │ "map": quái, người chơi                       │  HacLong.Game.Engine    (luật chơi)
        │                                               │  HacLong.World          (đi lại, cổng, chạm quái)
        │                                               ▼
        └──── PubSub "map:<id>" ◀── HacLong.World.MapServer (1 tiến trình / bản đồ dùng chung)
                                                        │
                                                   PostgreSQL (bảng users, characters)
```

- **Client chỉ gửi ý định** (tấn công, mua món X, cộng điểm vào Sức mạnh...). Server tính sát
  thương, vàng, kinh nghiệm, đồ rơi rồi trả về trạng thái nhân vật kèm các chỉ số tính sẵn
  (`view`: máu tối đa, tấn công, giá nghỉ trọ, vùng đã mở). Client không có công thức nào.
- **Mỗi tài khoản một tiến trình `Session`**: mọi lệnh được xử lý tuần tự nên mở nhiều tab không
  gây ghi đè hay nhân đôi đồ. Sau mỗi thay đổi, trạng thái được ghi ngay vào database và đẩy sang
  các tab khác. Rảnh 10 phút thì tiến trình tự tắt, lần sau nạp lại từ database.
- **Trận đấu đang dở cũng được lưu** (cột `battle`), tải lại trang không thoát được trận.
- **Bản đồ**: mỗi bản đồ dùng chung (Làng, 6 vùng) có một tiến trình `MapServer` giữ vị trí quái
  và người chơi, xử lý lần lượt nên hai người cùng lao vào một con quái thì chỉ người đến trước
  được đánh. Server kiểm tra từng bước đi (ô kề bên, không xuyên vật cản, tối đa khoảng 11
  bước/giây). Vị trí được ghi vào database theo lô, khi đổi bản đồ, vào trận hoặc đóng game.
- **Tài khoản**: mật khẩu băm bằng PBKDF2. Mỗi lần đăng nhập tạo một token ngẫu nhiên (hạn
  30 ngày), database chỉ giữ mã băm nên thu hồi được: đăng xuất, đăng xuất mọi thiết bị, đổi
  mật khẩu. Giới hạn số lần đăng nhập/đăng ký (`HacLong.RateLimit`) và tốc độ thao tác.
- **Mất mạng**: client tự kết nối lại, hiện thanh báo và lấy trạng thái mới nhất khi vào lại.

## Cấu trúc

```
priv/game_data/*.json               Dữ liệu game, mỗi loại một file: classes, zones, items, shop, recipes, quests,
                                    pets, furniture, events, upgrade, chaos, rules (số luật chơi)
priv/maps/*.json                    Bản đồ (vẽ bằng ký tự), cổng, NPC, chỗ sinh quái và điểm thu thập
priv/static/                        Giao diện: index.html, css/, js/ (ui, map, net, sound, doll), assets/
lib/hac_long/game/data.ex           Đọc và ghép priv/game_data/ (giải thích các trường)
lib/hac_long/game/data_check.ex     Kiểm dữ liệu lúc biên dịch (id sai → lỗi biên dịch)
lib/hac_long/game/engine.ex         Luật chơi (hàm thuần)
lib/hac_long/game/commands.ex       Lệnh từ client → hàm engine
lib/hac_long/game/session.ex        Tiến trình giữ nhân vật đang online
lib/hac_long/game/characters.ex     Đọc/ghi bảng characters
lib/hac_long/game/quests.ex         Nhiệm vụ: nhận, tiến độ, trả và nhận thưởng
lib/hac_long/game/daily.ex          Việc hằng ngày
lib/hac_long/game/tower.ex          Tháp Vô Tận: sinh tầng, quái, lên tầng, thưởng
lib/hac_long/game/tutorial.ex       Hướng dẫn người mới
lib/hac_long/game/fishing.ex        Câu cá
lib/hac_long/game/achievements.ex   Thành tựu và danh hiệu
lib/hac_long/game/gear.ex           Đồ có chỉ số ngẫu nhiên
lib/hac_long/game/bestiary.ex       Sổ tay quái vật
lib/hac_long/game/chests.ex         Rương Báu, Rương Gia Truyền
lib/hac_long/game/pets.ex           Thú cưng
lib/hac_long/game/home.ex           Trang trí nhà
lib/hac_long/game/crafting.ex       Nghề nấu ăn, rèn đồ; món ăn đang có tác dụng
lib/hac_long/game/events.ex         Lễ hội theo mùa
lib/hac_long/friends.ex             Bạn bè, tin nhắn riêng
lib/hac_long/world/clock.ex         Ngày và đêm
lib/hac_long/guilds.ex              Bang hội
lib/hac_long/guild_quests.ex        Nhiệm vụ bang mỗi tuần, sát thương trùm thế giới theo bang
lib/hac_long/party.ex               Tổ đội, trận đánh chung
lib/hac_long/arena.ex               Đấu trường (PvP bất đồng bộ, điểm Elo)
lib/hac_long/market.ex              Chợ giữa người chơi
lib/hac_long/trade.ex               Giao dịch trực tiếp (bảng giao dịch trong bộ nhớ)
lib/hac_long/game/trade_offer.ex    Giao dịch trực tiếp: kiểm tra, lấy và trao đồ (hàm thuần)
lib/hac_long/homes.ex               Thăm nhà, khen nhà
lib/hac_long/game/names.ex          Kiểm tra và chuẩn hóa tên nhân vật
lib/hac_long/game/simulator.ex      Bot chơi thử để kiểm tra cân bằng
lib/hac_long/world.ex               Đi lại trên bản đồ, qua cổng, chạm quái, kết thúc trận
lib/hac_long/world/maps.ex          Đọc priv/maps (giải thích định dạng và các ký tự)
lib/hac_long/world/map_server.ex    Tiến trình giữ quái và người chơi của một bản đồ
lib/hac_long/accounts.ex            Đăng ký, đăng nhập, token
lib/hac_long/chat.ex                Chat thế giới (giữ 50 tin gần nhất)
lib/hac_long/leaderboard.ex         Bảng xếp hạng
lib/hac_long/moderation.ex          Chặn, báo cáo, cấm chat, khóa tài khoản, vai trò (player/mod/admin)
lib/hac_long/admin.ex               Lệnh quản trị trên nhân vật (chạy trong Session), nhật ký admin_log
lib/hac_long/audit.ex               Đối soát vàng / đồ hiếm với gold_log, gear_log; dọn nhật ký cũ
lib/hac_long/mailbox.ex             Hộp thư: gửi thư kèm quà, mở thư nhận quà
lib/hac_long/rate_limit.ex          Giới hạn tần suất (đăng nhập, chat...)
lib/hac_long/world_boss.ex          Trùm thế giới: lịch xuất hiện, máu chung, chia thưởng
lib/hac_long_web/channels/          UserSocket, GameChannel
lib/hac_long_web/controllers/       API đăng nhập; trang chủ (chèn dữ liệu game cho client)
lib/hac_long_web/remote_ip.ex       Lấy IP thật từ X-Forwarded-For khi chạy sau proxy tin cậy
lib/mix/tasks/                      mix hac_long.simulate, hac_long.journey, hac_long.admin, hac_long.audit
priv/static/js/logic.js             Hàm thuần của giao diện (tìm đường, hình theo cấp…), test bằng node --test
e2e/                                E2E Playwright + soak test (xem e2e/README.md)
.github/workflows/ci.yml            CI: format, biên dịch không cảnh báo, mix test
```

## Chỉnh sửa game

- **Thêm quái / vùng / đồ**: sửa `priv/game_data/zones.json` / `items.json`, khởi động lại server
  (dữ liệu nạp lúc biên dịch; gõ nhầm id món đồ / quái thì biên dịch báo lỗi kèm tên file + id). Chỉ số quái được
  tính tự động từ cấp độ (`make_monster` trong `engine.ex`), dùng `mult` để làm một con mạnh
  hoặc yếu hơn. Client nhận dữ liệu này từ server nên không phải sửa gì thêm.
- **Thêm nhiệm vụ / công thức**: thêm vào `priv/game_data/quests.json` / `recipes.json`
  (giải thích các trường ở `lib/hac_long/game/data.ex`). Hàng NPC bán nằm ở `stock` của NPC
  trong `priv/maps/village.json`.
- **Sửa bản đồ**: sửa `priv/maps/<id>.json` (ý nghĩa các ký tự xem `lib/hac_long/world/maps.ex`),
  rồi chạy `mix test`: test kiểm tra cổng nối hai chiều và chỗ đứng hợp lệ.
- **Chỉnh số cân bằng** (chí mạng, né, EXP lên cấp, chỉ số quái, tỉ lệ rơi, giá bán lại, rương, rèn, tháp, thú cưng,
  bang, chợ, câu cá, từ cấm khi đặt tên…): sửa `priv/game_data/rules.json` (`RULES`), không phải sửa code.
  Chạy `mix hac_long.simulate 20 --seed 1` trước / sau để so.
- **Đổi công thức chiến đấu**: `derived`, `make_monster`, `damage` trong `lib/hac_long/game/engine.ex`.
- Sau khi đổi số, chạy mô phỏng để xem game có quá dễ hay quá khó:

```bash
mix hac_long.simulate 10
```

Kết quả in ra, cho mỗi lớp và bốn cách chơi (chỉ đánh, +nhiệm vụ, +việc hằng ngày, +nâng cấp
đồ ở Thợ Rèn), số trận
trung bình để thắng, số lần chết, vàng/kinh nghiệm từ nhiệm vụ và việc hằng ngày, và cấp độ
lúc hạ từng trùm.

Muốn xem **cả hành trình một nhân vật** (từ cấp 1, mặc đồ gì, ép tới đâu, hạ trùm, chuyển sinh, vào vùng chuyển sinh,
mất bao nhiêu trận mỗi chặng, chết ở đâu):

```bash
scripts/balance/journey.sh --cls dk --rebirths 10 --seed 42          # = mix hac_long.journey …
scripts/balance/journey.sh --cls all --rebirths 3 --seed 1 --csv     # cả 4 lớp, bảng so sánh, CSV từng trận
scripts/balance/journey.sh --rebirths 10 --farm 1000 --seed 42       # đủ chuyển sinh rồi cày thêm 1000 trận ở vùng cuối
```

Báo cáo Markdown (và CSV) ghi ở `tmp/journey/`: tổng, từng chặng, từng khoảng cấp (bản đồ chính, lượt / trận, máu bị đánh,
vàng), quái hay làm gục, nhân vật ở mỗi mốc chuyển sinh (chỉ số, đồ +N, dòng, Excellent, ngọc), diễn biến. Cùng seed thì
cùng kết quả, nên chạy trước / sau khi đổi số. Cách bot chơi: `lib/hac_long/game/journey.ex` (moduledoc).

## Giao thức

| Kênh | Nội dung |
| --- | --- |
| `POST /api/register`, `POST /api/login` | `{username, password}` → `{token, username}` |
| `GET /api/me` | Header `Authorization: Bearer <token>` → `{username}` hoặc 401 |
| | Tài khoản bị khóa: đăng nhập trả 403 kèm lý do và thời hạn; token cũ hết hiệu lực |
| `POST /api/logout`, `POST /api/logout_all` | (có token) đăng xuất thiết bị này / mọi thiết bị |
| `POST /api/password` | (có token) `{current, password}` → `{token, username}`; thiết bị khác bị đăng xuất |
| `POST /api/ws-ticket` | (có token) → `{ticket}`: vé dùng một lần, sống 30 giây, để mở `/socket?ticket=…` (token không nằm trong URL); 20 lần / phút |
| | Quá giới hạn thì trả 429 kèm `retry-after` |
| join `"game"` | `{v}` (mã phiên bản giao diện, `window.CLIENT_VERSION`); sai mã → lỗi `{reason: "version"}`, client tự tải lại trang. Thành công → `{username, user_id, admin, role, blocked, mail, player}` (`admin`: thấy tab Quản trị, tức `role` là `mod`/`admin`) (`player` là `null` nếu chưa tạo nhân vật; `blocked` là `[{id, name}]` người đã chặn; `mail` là số thư chưa mở) |
| push `"cmd"` | `{act, rid?, ...}` → `{ok, msg?, result?, player}`. `rid` (mã yêu cầu, trừ lệnh đi): gửi lại cùng `rid` thì trả kết quả cũ, không chạy hai lần. Đợt 3: `upgrade {slot, confirm?}` (slot gồm `wing`; bước có thể vỡ đồ cần `confirm: true`, kết quả có `upgrade: {result: success/down/destroy, level}`), `unequip {slot: shield/wing}`, `lock {id, on}` (khóa / mở khóa đồ), `chaos {id, gear?}` (Máy Hỗn Nguyên, cạnh Lão Hỗn Nguyên; kết quả có `chaos: {result, out}`) |
| server push `"player"` | `{player}` khi nhân vật đổi từ tab khác |
| server push `"map"` | `{map, phase, monsters, nodes, players}` (người chơi kèm `look`, `tag`) (`phase`: dawn/day/dusk/night; quái Bóng Đêm có `rare: true`) của bản đồ đang đứng, mỗi khi có thay đổi |
| push `"chat"` | `{text}` → ok hoặc `{msg}` lỗi (cả khi bị cấm chat); server đẩy `"chat"` `{id, uid, name, title, tag, map, text, at, guild?}` cho mọi người (trừ người đã chặn `uid`), `"chat_history"` lúc mới vào |
| push `"block"`, `"unblock"` | `{uid}` → `{blocked}`: chặn/bỏ chặn chat của một người |
| push `"report"` | `{id}` (id tin chat) → ok hoặc `{msg}` lỗi; tối đa 10 lần/10 phút |
| push `"guild"` | `{op, ...}`: `list {q}`, `info`, `join {id}`, `cancel {id}`, `accept`/`reject`/`kick`/`promote`/`demote`/`transfer {uid}`, `leave`, `disband`, `settings {open?, notice?}` → `{guild, msg}` (hoặc `{guilds, requested}` với `list`); server đẩy `"guild"` `{guild}` khi bang của mình đổi. Chat bang: push `"chat"` `{text, to: "guild"}` |
| push `"party"` | `{op, ...}`: `invite {uid}`, `accept`, `decline`, `leave`, `kick {uid}`, `info` → `{party}`; server đẩy `"party"` `{party}`, `"party_invite"` `{from, name}`, `"shared"` `{key, hp, n}` (máu chung khi đánh cùng). Chat tổ đội: `"chat"` `{text, to: "party"}` |
| push `"inspect"` | `{uid}` → thông tin người chơi khác: tên, lớp, cấp, `look`, danh hiệu, bang, đồ đang mặc, điểm đấu trường |
| push `"friends"` | `{op, ...}`: `list`, `request {uid \| name}`, `accept`/`decline`/`remove {uid}` → `{friends, incoming, outgoing, unread, max, msg}`; server đẩy `"friends"` `{msg}` khi danh sách đổi |
| push `"dm"` | `{op: "history", uid}` → `{with, messages, unread}` (đánh dấu đã đọc); `{op: "send", uid, text}` → `{message}`; server đẩy `"dm"` (một tin) cho người nhận và các tab của người gửi |
| push `"visit"` | `{uid}` → `{id, name, look, decor, comfort, likes, liked}`: nhà của người khác |
| push `"home_like"` | `{uid}` → `{likes}`: khen nhà (mỗi nhà một lần; chủ nhà nhận `"notice"`) |
| push `"trade"` | `{op, ...}`: `request {uid}`, `accept`, `decline`, `cancel`, `offer {offer: {items: {id: n}, gear: [uid], gold}}`, `ready`, `info` → `{trade}`; server đẩy `"trade"` `{trade}` (`null` khi xong/hủy) và `"trade_request"` `{from, name}`. Đổi món thì cả hai phải xác nhận lại |
| push `"arena"` | → `{me: {rating, wins, losses, today, per_day}, suggestions, top}` |
| push `"market"` | `{q?}` → `{listings: [{id, seller, name, item, count, gear, price, mine}], fee, max}` |
| push `"mail"` | → `{mails: [{id, subject, body, gold, xp, items, claimed, at}], unread}`; server đẩy `"mail"` `{unread}` khi có thư mới hoặc vừa mở thư |
| push `"admin"` | `role` `mod`: `reports`, `lookup {name}` → `{user: {id, username, role, character: {name, cls, level, gold, kills}, …}}`, `resolve {id, action: dismiss/mute, minutes}`, `mute {uid, minutes?}`, `unmute {uid}`, `announce {text}`. `role` `admin` thêm: `resolve` với `action: ban`, `ban {uid, minutes?, reason?}` (không có `minutes` là vĩnh viễn), `unban {uid}`, `gift {uid \| all: true, filter?: {min_level?, max_level?, min_rebirths?, online?}, subject, body?, gold?, xp?, items?}` (gửi mọi người: trừ bot), `gift_count {filter?}` → `{count}`, `gift_log` → `{log}` (20 đợt gửi gần nhất), `world_boss`, `invasion`, `open_ds`, `open_bc` (mở ngay Quảng Trường Quỷ / Lâu Đài Máu); chỉnh nhân vật `{uid, ...}`: `give_xp {xp}`, `set_level {level}`, `add_gold {amount}`, `add_points {n}`, `add_stats {str?, agi?, vit?, ene?}`, `reset_stats` (chỉ số gốc của lớp, điểm tiềm năng theo cấp / chuyển sinh), `clear_bag` (hủy mọi trang bị trong túi, giữ đồ đang mặc / cất tủ), `give_item {id, count?, up?}`, `give_gear {base, opt?, exc?, luck?, skill?, anc?, wopt?, up?}`, `set_tower {floor}` (kỷ lục tháp), `set_rebirths {n}`, `heal` → `{msg, user}`; xem: `audit {days?}` → `{audit: {problems, stats}}`, `gold_log {uid}` / `admin_log {uid?}` → `{log}`. Mọi lệnh có thay đổi ghi `admin_log`. Xem `docs/ADMIN_GUIDE.md` |
| server push `"world_boss"` | `{alive, name, hp, maxHp, endsAt, nextAt, now, fighters, top}` khi trùm thế giới thay đổi |
| server push `"notice"` | `{msg}`: thông báo riêng (vd. nhận thưởng trùm thế giới) |
| push `"leaderboard"` | → `{level, kills, dragon, tower, guild, guild_boss, arena, me}` (mỗi bảng 10 người kèm `title`, `me` là hạng theo cấp) |

Các `act`: `create {name, cls}`, `reset`, `move {dir, confirm?}` (`up`/`down`/`left`/`right`;
bước vào trùm thì nhận `confirm: "boss"`, gửi lại với `confirm: true` để đấu),
(bước vào Đài Phúc Lành, ô `W`, thì nhận `blessing: true`: phúc lành + điểm hồi sinh; lệnh `teleport` cũ đã bỏ, B-26),
`attack`, `skill {skill?}` (id kỹ năng trong bộ đang mang, không có thì dùng kỹ năng đầu), `skill_set {ids}` (Phase 3: chọn tối đa 4 kỹ năng đã mở mang vào trận, đổi được cả khi đang đánh), `potion`, `flee`, `leave`, `auto {on, target, hp, mp, loot}` (Phase 4: bật / tắt tự đánh khi online, B-31), `alloc {stat, n}`, `equip {id}`,
`unequip {slot}`, `use {id}` (`equip`, `sell`, `upgrade` nhận cả id đồ ngẫu nhiên `#...`), `rebirth`
(Trưởng Làng, cấp 50), `mail_claim {id}` (mở thư, nhận quà), `title_set {id}` (`null` để
bỏ danh hiệu), `fish_cast` (đứng cạnh nước; trả `wait` mili giây tới lúc cá cắn và `window`),
`fish_reel`, `chest_open` (Rương Gia Truyền ở Nhà), `chest_buy {tier}` (Thợ Rèn: wood/silver/gold),
`guild_create {name, tag}`, `guild_donate {amount}`, `pet_buy {id}` (Người Nuôi Thú),
`cook {id}` (Bác Đầu Bếp), `smith {slot}` (Thợ Rèn: weapon/armor/shield),
`event_exchange {id}` (Người Tổ Chức Hội: decor/gear/potions/gold), `use {id}` (bình máu hoặc
món ăn), `pet_tame {id}` (Người Nuôi Thú, id quái đã hạ ≥ 100 con), `pet_choose {id}` (`null` để thú ở nhà), `decor_buy {id}` (Thợ Mộc), `decor_place {id, x, y}`,
`decor_take {x, y}` (ở Nhà), `pvp_challenge {uid}` (thách đấu), `market_sell {id, count, price}`,
`market_buy {listing}`, `market_cancel {listing}` (đứng cạnh Chủ Chợ). Bước vào NPC thì nhận `npc: id`; các lệnh sau phải đứng cạnh
đúng NPC: `buy {id, n}`, `sell {id}` (Thợ Rèn, Bà Lang), `upgrade {slot}` (Thợ Rèn), `craft {id}` (Bà Lang), `rest`
(Chủ Quán Trọ), `quest_accept {id}`, `quest_turnin {id}` (Trưởng Làng), `daily_claim {i}`
(Bảng Tin), `tower_enter {floor}` (Người Gác Tháp).

Trạng thái nhân vật có `pos: {map, x, y}`, `waystones` (các đá đã ghi nhớ),
`quests: {active: {id: số_đã_hạ}, done: [id]}`, `daily: {date, tasks}`, `upgrades: {id_đồ: cấp}`,
`guild` (bang đang ở: `{id, name, tag, level, role}`, không lưu trong bảng characters),
`chest_day`, `pet`, `pets`, `furniture: {id: số}` (đồ trang trí trong kho), `decor: [{id, x, y}]`
(đồ đã đặt), `view.look` (`{hair, weapon, armor, shield, pet}`: lớp hình để vẽ nhân vật),
`view.comfort`, `fish_caught`, `gear: [{uid, base, opt, exc, luck, skill, anc…}]` (đồ riêng từng món; `view.gear` có tên, `kind`, chỉ số,
giá bán), `bestiary: {id_quái: số}`, `rebirths`, `battle.effects: {player, monster}` (hiệu ứng
`[{id, turns, power}]`), `battle.cds` (hồi chiêu `[{id, turns}]`), `achievements: [id]`, `title` (id thành tựu làm danh hiệu), `view.achievements`
(`[{id, done, have}]`), `view.forge` (đồ đang mặc, cấp nâng và giá lên cấp tiếp), `tutorial` (bước
hướng dẫn đang làm, `null` khi xong; `view.tutorial` là `{step, total, text, hint, target}`
với `target` là ô cần tới trên bản đồ đang đứng), `tower` (tầng tháp
đang leo: `floor, tiles, stairs, exit, monsters`, khi `pos.map` là `"tower"`), `tower_best`; khi đang đánh, `battle.encounter` cho biết con quái
nào trên bản đồ.

## Production

Triển khai bằng Docker lên VPS (chỉ có IP, có domain với Caddy hoặc nginx làm TLS proxy, có
Cloudflare): xem [docs/DEPLOY.md](docs/DEPLOY.md).

Chạy trực tiếp không dùng Docker:

```bash
export DATABASE_URL=ecto://USER:PASS@HOST/hac_long
export SECRET_KEY_BASE=$(mix phx.gen.secret)
export PHX_HOST=game.example.com   # chỉ có IP: PHX_HOST=<ip> PHX_SCHEME=http PHX_URL_PORT=4000
MIX_ENV=prod mix do compile, ecto.migrate
MIX_ENV=prod PHX_SERVER=true mix phx.server
```

Ép buổi trong ngày để thử: `TIME_OF_DAY=night mix phx.server` (dawn, day, dusk, night).

Trùm thế giới chỉnh bằng `config :hac_long, :world_boss` hoặc biến môi trường
`WORLD_BOSS_FIRST_MINUTES`, `WORLD_BOSS_EVERY_MINUTES`, `WORLD_BOSS_DURATION_MINUTES`,
`WORLD_BOSS_HP` (vd. `WORLD_BOSS_FIRST_MINUTES=0.5 WORLD_BOSS_HP=5000 mix phx.server` để thử).

Nếu chạy sau proxy (nginx, load balancer), khai báo IP của proxy để giới hạn theo IP thấy IP
thật của người chơi (lấy từ `X-Forwarded-For`; header từ kết nối khác bị bỏ qua):

```bash
export TRUSTED_PROXIES="127.0.0.1,10.0.0.0/8"
```

Cấp hoặc thu hồi quyền quản trị (tab Quản trị hiện sau khi tải lại trang):

```bash
mix hac_long.admin TÊN_ĐĂNG_NHẬP            # admin; MIX_ENV=prod khi chạy trên server
mix hac_long.admin TÊN_ĐĂNG_NHẬP --role mod # chỉ kiểm duyệt chat
mix hac_long.admin TÊN_ĐĂNG_NHẬP --revoke
```

Đối soát vàng / đồ hiếm với nhật ký (thoát mã 1 nếu lệch, dùng cho cron), dọn nhật ký cũ:

```bash
mix hac_long.audit [--days 7]
mix hac_long.audit --prune 180
```

Đồ từ `Item.txt` của anh và bộ hình đổi theo cấp +N (xem `assets_src/items/README.md`):

```bash
mix hac_long.icons              # quét assets_src/items/icons → priv/static/assets/item_icons.json
mix hac_long.items.import       # Item.txt → priv/items_raw.json + priv/items_from_txt.json (nháp)
```

Bộ hình đồ Pixel CC0 (Phase 7, đã có sẵn trong git; chỉ chạy lại khi thêm đồ mới):

```bash
git clone --depth 1 https://github.com/crawl/tiles /tmp/crawl-tiles
python3 scripts/pixel_icons.py /tmp/crawl-tiles/releases/Nov-2015   # → priv/static/assets/pixel/ + pixel_icons.json
# hình quần / cánh lấy từ assets_src/pixel_extra/{leggings,wings}/ (CC0, có sẵn trong git)
```

Hướng dẫn quản trị đầy đủ (tab Quản trị, chỉnh nhân vật, nhật ký, công thức nhân vật admin):
[docs/ADMIN_GUIDE.md](docs/ADMIN_GUIDE.md). Hướng dẫn người chơi: [docs/USER_GUIDE.md](docs/USER_GUIDE.md); lịch và cách
tham gia các sự kiện: [docs/EVENTS.md](docs/EVENTS.md).

## Hướng phát triển tiếp

Kế hoạch các phase đã làm (lưu trữ): [docs/archive/PHASE_PLAN.md](docs/archive/PHASE_PLAN.md) (các phase tiếp theo, lấy từ các mục đã chọn trong
[docs/FEATURE_CATALOG.md](docs/FEATURE_CATALOG.md)). Lịch sử: [docs/archive/ROADMAP.md](docs/archive/ROADMAP.md).

## Bản quyền hình ảnh

Hình quái vật, ô bản đồ và bộ hình đồ Pixel từ Dungeon Crawl Stone Soup (CC0), icon từ game-icons.net (CC BY 3.0).
Chi tiết và ghi tên tác giả xem [CREDITS.md](CREDITS.md).
