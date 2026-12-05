# E2E và soak test — Hắc Long

Chạy trên **server thật** (database thật), mỗi kịch bản dùng tài khoản ngẫu nhiên nên chạy lại bao nhiêu lần cũng được.

## Chuẩn bị (một lần)

```bash
cd reference/rpg-game
mix ecto.setup                       # nếu chưa có database
mix run scripts/e2e_seed.exs         # tài khoản quản trị e2e_admin (dùng để tặng vàng / đồ cho nhân vật test)
HL_DS_OPEN=1 HL_BOTS=0 TRUSTED_PROXIES=127.0.0.1 mix phx.server   # ds / bc cần sự kiện luôn mở; tắt bot cho ổn định
```

`TRUSTED_PROXIES=127.0.0.1`: mỗi người chơi test gửi `X-Forwarded-For` riêng, không chạm giới hạn đăng ký 5 tài khoản / giờ / IP.

Playwright: máy đã có sẵn (`/opt/node-tools`, Chromium `/opt/pw-browsers/chromium`) thì không cần cài. Máy khác:
`cd e2e && npm install && npx playwright install chromium`.

## Chạy

```bash
node e2e/run.mjs                     # mọi kịch bản trong danh sách `names` của run.mjs (CI chạy cái này), in PASS / FAIL từng bước
node e2e/smoke.mjs                   # từng kịch bản
HL_SHOTS_DOCS=1 node e2e/run.mjs     # chạy xong chép ảnh chọn lọc sang docs/screenshots (ảnh trong tài liệu)
SOAK_BOTS=30 SOAK_MINUTES=10 node e2e/soak.mjs   # soak
mix hac_long.audit                   # sau soak: vàng khớp nhật ký, không trùng đồ hiếm
```

Tham số: `node e2e/<kịch bản>.mjs [url] [thư_mục_ảnh]` (mặc định `http://localhost:4000`, `e2e/screenshots/`, thư mục ảnh
không vào git).

## Kịch bản

| File | Kiểm |
|---|---|
| `bloodmoon.mjs` | Pháp Trường Huyết Nguyệt: cổng Làng → bản đồ 60×40 không quái, ngày thường không đồ sát; quản trị 🩸 Mở ngay ở tab Quản trị → dải đếm giờ, trăng máu; A hạ B: không mất vàng, về Làng, khóa vào lại; Bảng Huyết Nguyệt; 🤖 gọi bot (server có bot); 🌕 Đóng sớm → top 1 nhận thư ngọc |
| `groundfx.mjs` | hiệu ứng kỹ năng trên mặt đất: canvas mặt đất sân đấu có sóng / dấu lúc trúng, còn dấu sau ~1,3 giây (Kiếm Sĩ, Pháp Sư, Tiên Nữ); ⚡ bản đồ có dấu; ảnh bảng mẫu 8 kiểu |
| `ladder.mjs` | thang vùng co giãn: thẻ 🗺 Thang vùng ở Quản trị, đặt tay vùng 1 = 12 → bản đồ và Chọn bản đồ ghi ≈ CS 12, quái vùng 1 mạnh hơn; bỏ đặt tay về tự động |
| `killfx.mjs` | 4 lớp, mỗi lớp 2 kỹ năng hạ quái một đòn ở màn trận: đòn trúng xong (lần `fx-hit` cuối) rồi quái mới mờ (`fx-dying`) |
| `smoke.mjs` | tạo 4 lớp (chỉ số gốc, máu / MP), ra Làng → Rừng Mê, đánh quái, mua / bán ở Bà Lang, nghỉ trọ, cộng điểm (gom lệnh), các tab |
| `social.mjs` | 2 người: tổ đội (bấm Vào tổ đội), bạn bè + tin riêng, chat thế giới, giao dịch (bấm trên bảng giao dịch: vàng + đồ), chợ (rao, mua, nhận tiền qua thư) |
| `progress.mjs` | nhiệm vụ Trưởng Làng (nhận → hạ 5 Dơi Hang → trả), Bảng Tin, ép đồ +1, Ngọc Sinh Mệnh (đồ đang mặc + đồ trong túi chọn từ tooltip), mua rương, vứt đồ, Máy Hỗn Nguyên, Tủ Đồ ở Nhà |
| `admin.mjs` | tab Quản trị: tra cứu, cấm / bỏ cấm chat, gửi quà qua thư, cộng vàng, nhật ký vàng, kiểm tra vàng |
| `mobile.mjs` | 360 × 740: các tab, NPC, trận đánh không tràn ngang; nút đủ lớn để chạm |
| `pk.mjs` | Phase 5, hai trình duyệt: PK cược vàng (nhận / từ chối / quá số vàng / hết hạn 30 s), lịch sử trận, xếp hạng theo lớp, lệnh chat `/w`, danh sách online của quản trị |
| `features.mjs` | đợt 8 phase 2026-10: tự đánh (bật, tự hạ quái, tắt; Làng không bật được), kỷ lục tháp mở kỹ năng tháp + chọn bộ 4 kỹ năng, khóa vùng chuyển sinh theo số lần chuyển sinh, bộ hình đồ Pixel / Biểu tượng, nút hiệu ứng bản đồ |
| `lose.mjs` | gục ngã ở vùng chuyển sinh 10: thanh máu màn trận hiện 0, bảng kết quả ghi số máu được hồi ở nhà trọ, không lỗi JS (vẽ bản đồ khi khung ẩn) |
| `pets.mjs` | thú cưng: Người Nuôi Thú hiện sức cắn + kỹ năng, mua Chó Săn, cho ăn (+20 trận, lên cấp, giá theo cấp²), Menu Thú cưng hiện tỉ lệ cắn và hai kỹ năng, chưa đủ sổ quái thì không thuần được quái bản đồ phụ |
| `tower.mjs` | Tháp Vô Tận: vào tầng 1, quái trên tầng tự đi lang thang (server đẩy vị trí mới), hiệu ứng bản đồ theo nền tầng, không lỗi JS |
| `soak.mjs` | N bot WebSocket (không cần trình duyệt): đi, đánh, chat, xem chợ; đo p50 / p95 / max, lỗi, mất kết nối, bộ nhớ |

Mọi kịch bản Playwright còn kiểm **không có lỗi JS** trên trang.

Bảng trên chỉ tả vài kịch bản chính; danh sách đủ là `names` trong `run.mjs` (mỗi file mở đầu bằng chú thích kiểm gì).

**Không nằm trong `run.mjs`** (DECISIONS "Dọn dẹp sau rà soát"):

| File | Vì sao |
|---|---|
| `bots_toggle.mjs` | cần server chạy với `HL_BOTS` > 0 (CI không có bot) |
| `effigy.mjs` | cần tham số thứ 3: script `.exs` đặt chủ cực + Tiên nhân qua rpc (server `--sname hl --cookie hl`) |
| `app_icons.mjs`, `tint_sprites.mjs` | công cụ dựng hình (icon ứng dụng, tô màu sprite), không phải kiểm thử |
| `i18n_sweep.mjs` | công cụ: gom chữ tiếng Việt trên các màn cho `scripts/i18n_check.cjs` |
| `perf_battle.mjs`, `perf_walk.mjs` | đo hiệu năng (khung hình, thời gian vẽ), in số liệu, không PASS / FAIL |
| `soak.mjs` | chạy riêng ở bước soak của CI |

`adminSession` lưu phiên quản trị (token) vào thư mục tạm của máy và dùng lại tối đa 1 giờ: server chỉ cho đăng nhập 10 lần / 5
phút mỗi tài khoản, chạy liền nhiều kịch bản quản trị sẽ bị chặn.

## Hook test `window.__hl`

Chỉ có khi mở trang với `?test=1` (`ui.js`, `testHook`). Kịch bản đọc trạng thái thay vì đoán chữ trên màn hình:

- `__hl.player()` trạng thái nhân vật (bản sao), `__hl.ui()` tab, NPC đang mở, hộp thoại, đang chờ server, tổ đội, giao dịch;
- `__hl.world()` quái / người trên bản đồ, `__hl.npcs(map)`;
- `__hl.walkTo(x, y)` đi như chạm vào bản đồ (tìm đường của client), `__hl.step(dir)`, `__hl.send(cmd)` gửi lệnh như bấm nút.

Hook không mở thêm quyền gì: server vẫn kiểm mọi lệnh như với người chơi thật.

## Viết kịch bản mới

Dùng `lib.mjs`: `newPlayer`, `adminSession` (`admin(op, tênNhânVật, payload)`), `travel(page, map)`, `meetNpc`, `engage`,
`fight`, `act(page, 'data-act' | selector)`, `send`, `shot`, `overflowX`, `reporter(tên)` (`check` / `done`).
