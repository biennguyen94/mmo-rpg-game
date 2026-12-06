# Hướng dẫn quản trị Hắc Long

Tài liệu cho người vận hành server: cấp quyền, dùng tab **Quản trị** trong game, lệnh dòng lệnh,
nhật ký vàng / đồ hiếm / quản trị, và công thức dựng nhân vật admin.

> Viết theo mẫu `docs/ADMIN_GUIDE.md` của MU Web. Thiết kế: `docs/archive/INTEGRATION_PLAN.md` mục 1–2;
> code: `lib/hac_long/admin.ex`, `lib/hac_long/audit.ex`, `game_channel.ex` (phần `# ---------- Quản trị`).

## Mục lục

1. [Vai trò và cấp quyền](#1-vai-trò-và-cấp-quyền)
2. [Tab Quản trị](#2-tab-quản-trị)
3. [Chỉnh nhân vật](#3-chỉnh-nhân-vật)
4. [Nhật ký và kiểm tra vàng](#4-nhật-ký-và-kiểm-tra-vàng)
5. [Dòng lệnh](#5-dòng-lệnh)
6. [Công thức: nhân vật admin tối đa](#6-công-thức-nhân-vật-admin-tối-đa)
7. [Giao dịch trực tiếp an toàn (cho người vận hành)](#7-giao-dịch-trực-tiếp-an-toàn-cho-người-vận-hành)
8. [Xử lý sự cố](#8-xử-lý-sự-cố)
9. [Ép đồ, Máy Hỗn Nguyên, khóa đồ (Đợt 3)](#9-ép-đồ-máy-hỗn-nguyên-khóa-đồ-đợt-3)
10. [Hình đồ theo cấp và Item.txt](#10-hình-đồ-theo-cấp-và-itemtxt)
11. [Chỉnh số luật chơi, từ cấm khi đặt tên](#11-chỉnh-số-luật-chơi-từ-cấm-khi-đặt-tên)
12. [Đợt 8 phase 2026-10: tự đánh, bot mua bình, bộ hình Pixel, vùng chuyển sinh](#12-đợt-8-phase-2026-10)

---

## 1. Vai trò và cấp quyền

Mỗi tài khoản có một vai trò (`users.role`):

| Vai trò | Thấy tab Quản trị | Được làm |
|---|---|---|
| `player` | không | chơi bình thường |
| `mod` | có | xem / xử lý báo cáo chat (bỏ qua, cấm chat; **không** khóa), tra cứu người chơi, cấm / bỏ cấm chat, thông báo toàn server |
| `admin` | có | tất cả: thêm khóa / mở khóa tài khoản, tặng quà qua thư, gọi trùm thế giới, **chỉnh nhân vật**, kiểm tra vàng, xem nhật ký |

Tài khoản `admin = true` cũ được migration `20261027000000` chuyển thành `admin`.

**Cấp quyền** (người đó tải lại trang để thấy tab):

```bash
# máy dev
mix hac_long.admin ten_dang_nhap               # admin
mix hac_long.admin ten_dang_nhap --role mod    # mod
mix hac_long.admin ten_dang_nhap --revoke      # về player

# bản release / Docker
docker compose exec app bin/hac_long eval 'HacLong.Release.admin("ten_dang_nhap")'
docker compose exec app bin/hac_long eval 'HacLong.Release.role("ten_dang_nhap", "mod")'
docker compose exec app bin/hac_long eval 'HacLong.Release.admin("ten_dang_nhap", false)'
```

Mod gọi lệnh chỉ dành cho admin → "Cần quyền quản trị viên."; người chơi thường → "Không có quyền.".

## 2. Tab Quản trị

Thứ tự các khối trong tab:

1. **Báo cáo chưa xử lý**: tin chat bị báo cáo. Nút *Bỏ qua*, *Cấm chat 1 giờ*, *Khóa 1 ngày* (chỉ admin).
2. **Tra cứu người chơi**: gõ tên nhân vật hoặc tên đăng nhập. Thẻ kết quả: cấp, vàng, số quái, số lần bị báo cáo,
   trạng thái khóa / cấm chat, các nút cấm chat / khóa. (Bỏ "gửi quà" riêng từ Phase 11: dùng **Chỉnh nhân vật**.)
3. **Chỉnh nhân vật** (admin, hiện dưới thẻ tra cứu): xem mục 3.
4. **Thông báo cho cả server**: hiện trong chat của mọi người.
5. **Quà cho mọi người** (admin, Phase 2): thư kèm vàng / kinh nghiệm và **nhiều món** (bấm **+ Thêm** cho từng đồ thường
   hoặc trang bị riêng: 0–4 dòng cộng thêm, +0…+11, ×1…10; **✕** để bỏ khỏi giỏ).
   - **Người nhận:** bỏ trống là mọi nhân vật (không tính bot); lọc được theo cấp từ / đến, số lần chuyển sinh tối thiểu,
     chỉ người đang online.
   - **Xem trước và gửi:** hiện số người khớp bộ lọc và nội dung thư, xác nhận rồi mới gửi.
   - **Lịch sử gửi:** 20 đợt gần nhất (lúc gửi, người gửi, tiêu đề, quà, bộ lọc, kết quả).
   - Túi đồ hiếm không đủ chỗ thì người nhận chưa mở được thư.
5b. **Đang online**: bấm tên người chơi để mở hồ sơ của họ; nút **Tra** mở thẻ tra cứu quản trị.
6. **🔑 Quên mật khẩu** (admin): tài khoản có câu hỏi bảo mật thì người chơi tự lấy lại mật khẩu (trả lời đúng là đặt
   mật khẩu mới). Ở đây là danh sách yêu cầu của tài khoản chưa có câu hỏi / quên câu trả lời, gửi ở màn đăng nhập (tên đăng nhập + cách liên lạc). Kiểm tra
   đúng chủ tài khoản rồi bấm **Đặt lại mật khẩu**: ra mật khẩu tạm 8 ký tự (chỉ hiện một lần, không ghi vào nhật ký quản trị),
   mọi thiết bị của họ bị đăng xuất; báo mật khẩu cho người chơi, nhắc họ đổi lại. Ở thẻ tra cứu người chơi cũng có nút
   **🔑 Đặt lại mật khẩu**. Lệnh: `pw_requests`, `reset_password` (`uid`), `pw_dismiss` (`id`).
6. **Sự kiện** (admin): gọi trùm thế giới Cổ Long (**🕊 Cổ Long bay đi** cho trùm đang có bay đi ngay, không ai được thưởng — lệnh `world_boss_off`), bắt đầu Golden Invasion, **mở ngay Quảng Trường Quỷ / Lâu Đài Máu** (một đợt ngoài lịch, cho vào trong `entry_minutes` = 10 phút, báo cả server; người chơi vẫn cần vé và đủ cấp, ai đã vào đợt thường vẫn vào được; giữ trong bộ nhớ — khởi động lại server là mất). **⚔ Mở Hỗn Chiến Thành** mở một lượt ngay (cho vào 5 phút rồi hỗn chiến 10 phút). **🐲 Rồng Đỏ / 🧙 Phù Thủy Trắng xâm lăng** bắt đầu ngay ở bản đồ ngẫu nhiên. Lệnh: `world_boss`, `invasion`, `open_ds`, `open_bc`, `open_cc`, `raid_red_dragon`, `raid_white_wizard`, `lake_summon` (**🐉 Gọi Long Vương nổi**: Ngài nổi ngay ở một ô nước ngẫu nhiên của Hồ Long Vương trong 3 phút, như lần nổi theo giờ), `lake_school` (**✨ Gọi Đàn Cá Vàng**: hiện ngay 2 phút), `sky_bird` / `sky_flock` / `sky_meteor` / `sky_hoi` (**🐦 Gọi Chim Lạc**, **🕊 Gọi Đàn Hạc**, **🌠 Mưa sao băng** ở Đồi Sáo Diều), `open_cs` (**🏰 Mở Công Thành Chiến**: bắt đầu ngay, mọi bang vào được, kết quả Chủ Thành tính thật).
6b. **🩸 Huyết Nguyệt (Pháp Trường)** (admin; DECISIONS "Pháp Trường Huyết Nguyệt"): thẻ hiện trạng thái (đang mở / còn bao
   lâu, số người trên bản đồ, số bot được gọi, ngọc đã rơi, lịch, top 10 trực tiếp). **🩸 Mở ngay** (ô **Số phút**, 1..60,
   mặc định 10; báo cả server), **🌕 Đóng sớm** (chốt bảng, top 3 người thật nhận ngọc qua thư), **🤖 Gọi tất cả bot vào**
   (chỉ khi đang mở: mọi bot đang chạy bỏ việc đang làm, kể cả đang leo Tháp, vào Pháp Trường tìm người gần nhất để đồ sát;
   gục thì về Làng, hết 30 giây khóa thì tự quay lại), **🏠 Rút bot về** (bot đang ở Pháp Trường về Làng; hết giờ cũng tự
   về), **Tự mở hằng ngày lúc** HH:MM → **💾 Lưu lịch** (giờ Việt Nam, báo trước 5 phút) / **Tắt lịch**. **Quà top**: bảng
   hạng 1 / 2 / 3 × 4 loại ngọc (mỗi ô 0..99) → **💾 Lưu quà top** / **↺ Về mặc định** (mặc định trong `RULES.blood_moon
   .top_rewards`: 3 / 2 / 1 viên mỗi loại); hạng để toàn 0 thì không có quà; đổi giữa lúc đang mở thì cuối đợt đó dùng mức
   mới; dòng Nhật ký quản trị hợp lệ mới nhất là mức đang dùng (khởi động lại vẫn giữ). Lệnh: `blood_moon_rewards`
   (`rewards`: 3 phần tử `{mã ngọc: số}`, hoặc `reset: true`), `blood_moon`
   (đọc), `blood_moon_open` (`minutes`), `blood_moon_close`, `blood_moon_bots`, `blood_moon_recall`, `blood_moon_daily`
   (`at`: "HH:MM" hoặc rỗng để tắt; dòng Nhật ký quản trị mới nhất là lịch đang dùng, khởi động lại server vẫn giữ). Trạng
   thái sự kiện chỉ trong bộ nhớ: khởi động lại server lúc đang mở thì sự kiện mất, không ai nhận quà.
6c. **⚡ Độ mạnh của quái** (trước tên "Quái thích ứng"; chia 3 nhóm, mỗi ô ghi 🔽 làm quái yếu đi / 🔼 làm quái mạnh lên,
   áp theo thứ tự): **1. Quái thường** — bước 1 hệ số quái vùng tự do (bớt khó), bước 2 quái theo số lần chuyển sinh (chỉ
   xem, `rules.json` `cs_scale`), bước 3 quái thích ứng (bớt dễ); **2. Trùm 6 vùng** — mục tiêu lượt Thức Tỉnh; **3. Chúa tể**
   — bước 1 mục tiêu lượt Thức Tỉnh (mọi lần đánh), bước 2 hệ số đánh lại (chỉ các lần sau). Chi tiết từng mục bên dưới.
   **Quái thích ứng** (admin; DECISIONS "Bỏ thang vùng, thay bằng quái thích ứng", thay thẻ Thang vùng chuyển sinh đã bỏ):
   3 ô **Mục tiêu số lượt** (0 = tắt), **Trần máu (×)**, **Trần công (×)**, bảng xem trước (người cần 1 / 2 / 3 / 4 / 6 lượt →
   máu, công, kinh nghiệm và vàng của quái), nút **💾 Lưu**, **↺ Về mặc định** (`RULES.adaptive`: 5 / ×2 / ×1,3), **⏻ Tắt**.
   Áp ngay cho trận mới; cài đặt lưu ở Nhật ký quản trị (dòng `adaptive_set` mới nhất, khởi động lại server vẫn giữ). Lệnh:
   `adaptive` (đọc), `adaptive_set` (`target`, `hp_cap`, `atk_cap`; `reset`: true). Không có mức trần (anh yêu cầu 2026-11-24), chỉ mức sàn: mục tiêu ≥ 0, trần máu ≥ 1,
   trần công ≥ 1. Hai ô thêm **Mục tiêu lượt trùm vùng** (mặc định 9) và **Mục tiêu lượt chúa tể** (mặc định 6): Thức Tỉnh
   của trùm vùng (đánh lại, người đã chuyển sinh hoặc cao hơn trùm từ 10 cấp) và chúa tể (DECISIONS "Trùm vùng, chúa tể Thức
   Tỉnh"); 0 = tắt (không có mức trần); lệnh `adaptive_set` thêm `boss_target`, `lord_target`.
   Mục **Quái vùng tự do quá cấp 50** (DECISIONS "Cấp tối đa 100: quái vùng tự do"): hệ số tốc độ mạnh lên của quái vùng tự
   do quá cấp 50 — máu / công / thủ như quái cấp 50 + hệ số × (cấp − 50), cấp hiện, kinh nghiệm, vàng giữ theo cấp hiện.
   Mặc định ×1 (như cấp hiện); 0,3 ≈ số lần chết như khi cấp tối đa còn 50 (mô phỏng); không giới hạn trên / dưới. Lưu ở
   Nhật ký quản trị (dòng `free_stat_slope` mới nhất), lệnh `free_stat_slope` (`slope`).
   Mục **Chúa tể đánh lại** (DECISIONS "Chúa tể hạ lại"): từ chuyển sinh 10, mỗi lần chuyển sinh phải hạ lại chúa tể vùng
   cuối; chúa tể người đó đã từng hạ thì máu, công (sau Thức Tỉnh) × hệ số (mặc định ×0,9 trong `rules.json`
   `awaken.bosses.lord.rematch_mult`; lần hạ đầu giữ nguyên). Lớn hơn 0, lưu ở Nhật ký quản trị (dòng `lord_rematch_mult`),
   lệnh `lord_rematch_mult` (`mult`).
7. **Kiểm tra vàng** (admin): xem mục 4.
8. **Nhật ký quản trị** (admin): 50 thao tác mới nhất.

Quà qua thư và chỉnh nhân vật khác nhau: quà nằm trong hộp thư, người chơi phải bấm nhận; chỉnh nhân vật đổi
ngay (người đang online thấy liền), kể cả khi người đó offline.

## 3. Chỉnh nhân vật

Mỗi dòng trong khối là một lệnh (`op` của kênh `"admin"`, xem `HacLong.Admin`):

| Dòng | `op` | Tham số | Ghi chú |
|---|---|---|---|
| Kinh nghiệm | `give_xp` | `xp` 1..1 000 000 000 | lên cấp như đánh quái (mỗi cấp +5 điểm tiềm năng, Thuật Sĩ Kiếm +7), dừng ở cấp tối đa 100 (`RULES.character.max_level`) |
| Đặt cấp | `set_level` | `level` 1..50 | xp về 0; điểm tiềm năng ± điểm mỗi cấp × số cấp đổi (không dưới 0, **cộng vào** điểm đang có); hồi đầy máu |
| Vàng | `add_gold` | `amount` (âm để trừ) | không xuống dưới 0 |
| Điểm tiềm năng | `add_points` | `n` (âm để trừ) | |
| Chỉ số | `add_stats` | `str`, `agi`, `vit`, `ene` (âm để trừ) | cộng thẳng vào chỉ số, không dưới 1 |
| Cho lượt đặt lại điểm | `grant_respec` | | cho nhân vật thêm **một lượt đặt lại điểm miễn phí** (người chơi tự bấm **↺ Đặt lại điểm** ở tab Nhân vật: chỉ số về gốc, giữ nguyên tổng điểm, kể cả điểm thưởng). Mọi nhân vật có trước khi đổi luật chí mạng đã có sẵn một lượt (`rules.json` `character.free_respec`; tăng số này để cho mọi người thêm một lượt). Nút **↺ Cho lượt đặt lại điểm** |
| Đặt lại chỉ số | `reset_stats` | | chỉ số về **gốc của lớp**; điểm tiềm năng **đặt** đúng như người chơi thật ở cấp / số lần chuyển sinh hiện tại, chưa cộng: (cấp − 1) × điểm mỗi cấp + số lần chuyển sinh × 25 (`rules.json` `rebirth_points`). Bỏ hết điểm đã cộng / `add_points` / `add_stats` trước đó. Nút **Đặt lại chỉ số** (cạnh Hồi đầy máu, có hỏi xác nhận) |
| Đồ thường (xếp chồng) | `give_item` | `id`, `count` 1..9999, `up` 0..11, `wopt` (cánh cấp 2 / 3, Phase 15e: `hp` / `mp` / `ignore_def`) | **mọi** món trong `priv/game_data/items.json`, cả đồ không bán / chỉ rơi từ trùm (`relic`, `dragonshield`), ngọc (`jewel_bless`, `jewel_soul`, `jewel_chaos`), cánh (`wing_<lớp>_1`, `wing_<lớp>_2`, `wing_<lớp>_3`). Trang bị (vũ khí, giáp, khiên, trang sức, cánh) luôn thành **món riêng** 0 dòng trong túi trang bị, mỗi món một chỗ (cần chỗ trống). Tab Quản trị: mục **Đồ thường** chỉ liệt kê bình, ngọc, nguyên liệu, vé…; trang bị tặng ở mục **Trang bị** |
| Trang bị | `give_gear` | `anc` (tuỳ chọn, Phase 15g: `true` = đồ Bộ Thần, chỉ món bộ giáp), `luck` / `skill` (tuỳ chọn, Phase 15d: `true` để có dòng May mắn / Kỹ năng; Kỹ năng chỉ vũ khí), `exc` (tuỳ chọn, Phase 15c: dòng Excellent, B-16 đủ 6 dòng: vũ khí / dây chuyền `atk_pct crit heal_kill mp_kill atk_lvl ar_pct`, đồ khác `hp_pct dmg_red gold_pct mp_pct reflect def_rate`, cánh không có Excellent; trên trang Quản trị là các ô tick, chỉ hiện nhóm hợp món đang chọn — Kỹ năng chỉ hiện với vũ khí, Đồ Thần chỉ với món thuộc bộ), `wopt` (tuỳ chọn, chỉ cánh bậc 2–3: `hp` / `mp` / `ignore_def`), `base` (mọi loại kể cả cánh; id đồ Item.txt `item_<nhóm>_<số>`, xem `docs/ITEMS_PICK.md`), `opt` 0..4 (dòng cộng thêm, mỗi dòng +4; B-15 bỏ `rarity` / `bonus`), `up` | tạo một món riêng kiểu MU. Túi trang bị đầy (40, `rules.json` `loot.gear_bag`) thì báo lỗi |
| Thú cưng | `give_pet` | `id` (thú trong `priv/game_data/pets.json`, kể cả thần thú `long_vuong`, `chim_lac`, `hac_long`, `hac_long_chan`), `level` 1..cấp tối đa của thú (thú thường 20, thần thú 30) hoặc `"max"`, `lead` (`false`: chỉ tặng, không dắt) | tặng thú, đặt cấp thú, dắt theo luôn (trừ `lead: false`); đã có thì chỉ đặt lại cấp. Tab Quản trị: mục **Thú cưng** (🐉 thần thú ở đầu danh sách). Không ghi Bia Long Vương / Bia Chim Lạc, không báo cả server |
| Long Khí / Phong Khí | `set_qi` | `long` (0..`RULES.fishing.dragon.long_khi_max`), `phong` (0..`RULES.sky.bird.phong_khi_max`), số hoặc `"max"`; có ít nhất một | đặt Long Khí (Hồ Long Vương) / Phong Khí (Đồi Sáo Diều): đầy cả hai là một điều kiện Long Phượng Hội nhận Bọc Trăm Trứng. Tab Quản trị: dòng **Long Khí / Phong Khí** |
| Kỷ lục tháp | `set_tower` | `floor` 0..1000 | đặt kỷ lục Tháp Thử Thách (Phase 3: mở kỹ năng tháp ở tầng 10, 20, … 100) |
| Chuyển sinh | `set_rebirths` | `n` 0..10 | đặt số lần chuyển sinh (Phase 6: mở vùng đất chuyển sinh), không đổi cấp / điểm |
| Thông thạo kỹ năng | `set_mastery` | `lv` 1..10 | đặt cấp thông thạo mọi kỹ năng đang có (điểm = mốc cấp đó; cấp 4 / 9 thì đủ điểm chờ đột phá) |
| Hủy đồ trong túi | `clear_bag` | | xóa **mọi thứ** trong túi: trang bị (cả món khóa, kèm cấp ép), bình, ngọc, nguyên liệu, vé, thú dạng vật phẩm…; đồ đang mặc và đồ cất Tủ Đồ giữ nguyên. Nút **Hủy đồ trong túi** (đỏ, hỏi xác nhận). Không hoàn tác |
| Hồi đầy máu | `heal` | | |

- Lệnh chạy **trong tiến trình Session** của người đó, nên không đè lên lệnh người chơi đang gửi.
- Mỗi lệnh ghi một dòng `admin_log` (cả khi lỗi) và ghi nhật ký vàng / đồ hiếm với lý do `ADMIN`, `ref = admin:<mã dòng admin_log>`.
- Từ Đợt 3, cấp nâng lưu theo **từng món** (`upgrades[uid]`): đồ thường được tách thành bản riêng (độ hiếm 0) khi
  nâng cấp, khóa, hoặc khi admin tặng kèm `up`. Dữ liệu cũ (cấp theo loại) tự tách lúc người chơi vào game.

## 4. Nhật ký và kiểm tra vàng

### 4.1 Ba bảng nhật ký

| Bảng | Ghi gì | Ghi lúc nào |
|---|---|---|
| `gold_log` | `user_id, delta, balance, reason, ref, inserted_at` | mỗi lần vàng của nhân vật đổi, **cùng transaction** với lần lưu nhân vật (`Characters.save!/4`) |
| `gear_log` | `user_id, uid, base, rarity, action (in/out), reason, ref` | đồ hiếm (`uid` bắt đầu bằng `#`) vào / ra nhân vật, cùng transaction |
| `admin_log` | `admin_id, admin_name, op, target_id, params, result` | mọi thao tác quản trị có thay đổi dữ liệu (tra cứu, xem báo cáo, xem nhật ký thì không ghi) |

`reason` của `gold_log` / `gear_log`:

- Lệnh người chơi: tên lệnh viết hoa, vd `ATTACK` (đánh quái), `SELL`, `BUY`, `REST`, `UPGRADE`, `MARKET_BUY`, `MAIL_CLAIM`, `GUILD_DONATE`, `CREATE`.
  `ref` là `id` / `listing` / `uid` của lệnh nếu có (vd `SELL` + `dagger`).
- Do server: `TRADE` (giao dịch trực tiếp, `ref = trade:<A>-<B>-<thời điểm>` giống nhau ở hai bên), `WORLD_BOSS`, `PARTY`,
  `ADMIN`, `MOVE` (ghi dồn vị trí), `DELETE` / `RESET` (xóa nhân vật).
- Dữ liệu cũ: `BASELINE` (vàng / đồ hiếm lúc chạy migration). Dọn nhật ký: `CARRY` (mục 4.3).

Tổng `delta` của một tài khoản luôn bằng vàng hiện có. Đó là điều kiện đối soát.

### 4.2 Kiểm tra vàng

Trong game: tab Quản trị → **Kiểm tra vàng** → *1 ngày* / *7 ngày*. Dòng lệnh: `mix hac_long.audit [--days 7]`.

Lỗi (dòng lệnh thoát mã 1, hợp cho cron):

| Lỗi | Nghĩa | Làm gì |
|---|---|---|
| `gold_mismatch` | vàng nhân vật ≠ tổng nhật ký | có chỗ sửa thẳng database, hoặc code mới ghi nhân vật không qua `Characters.save!`. Xem `gold_log` của người đó |
| `gear_duplicate` | cùng `uid` đồ hiếm ở hai chỗ (hai nhân vật, hoặc nhân vật và chợ) | **dấu hiệu nhân đồ**. Tra `gear_log` theo `uid` để thấy đồ đi đường nào |
| `gear_unlogged` | đồ hiếm đang ở nhân vật nhưng dòng nhật ký cuối của nó không phải `in` cho người đó | thường đi kèm `gear_duplicate` |

Thống kê (không phải lỗi): vàng vào / ra theo lý do và 10 người nhận nhiều vàng nhất trong N ngày.
Một lý do tăng vọt bất thường (vd `SELL` gấp 10 lần mọi ngày) là chỗ nên xem trước.

Xem nhật ký một người: thẻ tra cứu → **Nhật ký vàng** (50 dòng mới nhất) / **Nhật ký quản trị**.
Tra đồ hiếm bằng SQL:

```sql
SELECT * FROM gear_log WHERE uid = '#ABCDEFGH' ORDER BY id;
SELECT * FROM gold_log WHERE user_id = 42 ORDER BY id DESC LIMIT 100;
```

### 4.3 Dọn nhật ký cũ

```bash
mix hac_long.audit --prune 180
docker compose exec app bin/hac_long eval 'HacLong.Release.prune_logs(180)'
```

- `gold_log`: dòng cũ hơn 180 ngày của mỗi tài khoản gộp thành **một dòng `CARRY`**, nên tổng vẫn khớp.
- `gear_log`: xóa dòng cũ, nhưng giữ dòng cuối cùng của mỗi `uid` (đối soát cần biết đồ đang ở đâu).
- Không bắt buộc: mặc định giữ hết.

### 4.4 Cron gợi ý

```cron
# 4 giờ sáng: đối soát; có lỗi thì in ra stderr và thoát mã 1 (cron gửi mail)
0 4 * * *  cd /srv/hac_long && docker compose exec -T app bin/hac_long eval 'HacLong.Release.audit(1)'
# Chủ nhật: dọn nhật ký > 180 ngày
0 5 * * 0  cd /srv/hac_long && docker compose exec -T app bin/hac_long eval 'HacLong.Release.prune_logs(180)'
```

## 5. Dòng lệnh

Trên server đang chạy (bản release), `rpc` chạy **trong** node đang chạy nên thấy Session của người đang online:

```bash
# chỉnh nhân vật (người ra lệnh ghi là "console" trong admin_log)
docker compose exec app bin/hac_long rpc 'HacLong.Admin.console("Tên Nhân Vật", "give_xp", %{"xp" => 50000}) |> IO.inspect()'
docker compose exec app bin/hac_long rpc 'HacLong.Admin.console("ten_dang_nhap", "add_gold", %{"amount" => 100000}) |> IO.inspect()'

# xem 20 thao tác quản trị mới nhất
docker compose exec app bin/hac_long rpc 'HacLong.Admin.recent(20) |> IO.inspect()'

# đối soát (eval: node riêng, có lỗi thì thoát mã 1)
docker compose exec app bin/hac_long eval 'HacLong.Release.audit(7)'
```

`rpc` chạy trong server đang chạy (dùng cho lệnh sửa nhân vật, để Session của người đang online thấy ngay);
`eval` mở node riêng (dùng cho đối soát, dọn nhật ký, cấp quyền). Đừng gọi `System.halt` qua `rpc`: nó tắt server.

Máy dev (server đang chạy bằng `mix phx.server`): dùng tab Quản trị, hoặc console trình duyệt (mục 6).
`mix hac_long.audit` chạy được song song với server (chỉ đọc database).

Lệnh kênh `"admin"` đầy đủ (cho người viết công cụ): xem bảng giao thức trong `README.md`.

## 6. Công thức: nhân vật admin tối đa

**Cách nhanh (nút bấm):** tab **Quản trị** → **Tra cứu người chơi** (tên nhân vật / tên đăng nhập) → thẻ
**⚡ Dựng nhân vật tối đa** → chọn **cấp** (mặc định 100) và số lần chuyển sinh (ô nhập 0–999, mặc định 10; chuyển sinh vô hạn: quá 10 lần mỗi lần +10 điểm;
điểm tiềm năng tự tính đúng theo cấp / chuyển sinh như người chơi thật rồi tự cộng hết, vd cấp 100 chuyển sinh 10:
745 điểm, Đấu Sĩ 943), bộ giáp Excellent / Đồ Thần, tay trái vũ khí thứ hai
hoặc khiên (lớp cầm 2 vũ khí; vũ khí 2 tay như cung Tiên Nữ thì bỏ qua), tick **Mặc luôn đồ**, vàng, ngọc / vật phẩm,
Long Vương → **⚡ Dựng tối đa**. Thẻ chạy lần lượt đúng các lệnh bên dưới (mỗi lệnh ghi Nhật ký quản trị), hiện ✓ / ✗ từng
bước. Hàng **Nhẫn 1 / Nhẫn 2 / Dây chuyền** chọn món (mặc định Nhẫn Phép × 2, Dây Chuyền Nước; món kháng hệ ghi
"kháng 🔥 Lửa"… để dựng nhân vật chống kỹ năng quái theo hệ, `RULES.monster_skills.resist`, mỗi món +11 kháng 21%, cộng dồn
cùng hệ tối đa 50%). Tick **Thần thú cấp tối đa**: tặng Long Vương, Chim Lạc, Hắc Long Chân Thân cấp 30, dắt con cuối
(danh sách ở `admin_max_build.pets`). Tick **Đầy Long Khí, Phong Khí** (`set_qi`). Vật phẩm có thêm đồ thả diều (Sáo
Đồng, Mảnh Sao, Lông Hạc, Mảnh Mây). Chỉ số chia đủ **chỉ số yêu cầu** của đồ trước rồi mới chia theo tỉ lệ của lớp (đồ chưa đủ yêu cầu không có tác dụng,
DECISIONS "Đồ quá cấp sau chuyển sinh không có tác dụng"). Bộ đồ, ép, dòng, vật phẩm, vàng đọc ở
`priv/game_data/rules.json` → `admin_max_build` (đổi ở đó, không sửa code). Có **Mặc luôn đồ** thì đồ tặng mặc ngay
(`give_gear` `equip: true`, tay trái `hand: "left"`), đồ cũ về túi; **túi đầy** thì món bị thay ra (hoặc món chưa mặc
được) gửi vào **Hộp thư** của người đó, giữ nguyên +N và mọi dòng (mặc luôn không cần chỗ trống trước; không tick mặc luôn
thì túi đầy báo lỗi như cũ). Món chưa mặc được (vd chọn cấp thấp hơn cấp yêu cầu 45–48) nằm trong túi, dòng đó ⚠ ghi lý do.

**Cách thủ công (console):** đăng nhập tài khoản admin (lớp nào cũng được), mở console trình duyệt (F12 → Console), sửa dòng `NAME` rồi dán cả
khối. `NAME` là **tên nhân vật hoặc tên đăng nhập** của người cần dựng (để trống = chính mình). Lớp, bộ đồ và tỉ lệ
chia điểm lấy theo **nhân vật được dựng**, không theo admin; người đó đang online hay không đều được (đang online thì
thấy ngay). Dòng đầu console ghi "Dựng cho: …" để kiểm đúng người trước khi xem kết quả.

```js
const NAME = '';   // tên nhân vật / tên đăng nhập cần dựng; để trống = chính mình
const who = (await Net.admin('lookup', { name: NAME || window.__hl.player().name })).user;
const uid = who.id, cls = who.character.cls;   // dk / dw / elf / mg
console.log(`Dựng cho: ${who.character.name} (${cls}), tài khoản ${who.username}`);
const A = async (op, p = {}) => { try { const r = await Net.admin(op, { uid, ...p }); console.log(op, r.msg); return r; } catch (e) { console.warn(op, e.msg); } };

// chuyển sinh 10 lần: mở đủ 10 vùng đất chuyển sinh (Phase 6); lệnh này chỉ đặt số lần, không về cấp 1
await A('set_rebirths', { n: 10 });
// cấp tối đa (100)
await A('set_level', { level: 100 });
// kỷ lục Tháp Thử Thách 100: mở đủ 10 kỹ năng tháp (Phase 3); chọn bộ kỹ năng ở Menu → Kỹ năng → ⚙
await A('set_tower', { floor: 100 });
// thông thạo mọi kỹ năng cấp tối đa (10): chạy SAU set_level / set_tower để có đủ kỹ năng
await A('set_mastery', { lv: 10 });
// đặt lại chỉ số (chạy SAU set_rebirths / set_level): chỉ số gốc của lớp, điểm tiềm năng đúng như người chơi thật
// cấp 100 chuyển sinh 10 lần: 99 × 5 + 10 × 25 = 745 (Đấu Sĩ 99 × 7 + 250 = 943). Điểm đã cày / cộng trước đó bỏ hết.
const pts = Number((await A('reset_stats')).msg.match(/(\d+) điểm/)[1]);

// vàng
await A('add_gold', { amount: 100000000 });

// chia hết điểm tiềm năng theo tỉ lệ gợi ý của lớp (lệnh quản trị, chạy được cho cả người khác); điểm lẻ vào chỉ số đầu
const SHARE = {
  dk:  [['str', 0.45], ['agi', 0.2], ['vit', 0.25], ['ene', 0.1]],
  dw:  [['ene', 0.5], ['agi', 0.2], ['vit', 0.2], ['str', 0.1]],
  elf: [['agi', 0.45], ['str', 0.2], ['vit', 0.25], ['ene', 0.1]],
  mg:  [['str', 0.4], ['ene', 0.25], ['agi', 0.2], ['vit', 0.15]],
}[cls];
const add = Object.fromEntries(SHARE.map(([k, r]) => [k, Math.floor(pts * r)]));
add[SHARE[0][0]] += pts - Object.values(add).reduce((a, b) => a + b, 0);
await A('add_stats', add);
await A('add_points', { n: -pts });

// đồ tốt nhất từng lớp (cấp 47–48): vũ khí, tay trái (Kiếm Sĩ / Phù Thủy / Đấu Sĩ cầm 2 vũ khí, B-42; muốn khiên thì thay bằng
// `shield: 'item_6_18'`), bộ giáp 5 món (Đấu Sĩ không mũ), 2 nhẫn, dây chuyền, cánh cấp 3
const SET = {
  dk:  { weapon: 'item_0_19', left: 'item_0_19', set: ['item_7_33', 'item_8_33', 'item_9_33', 'item_10_33', 'item_11_33'] }, // 2 Kiếm Tổng Lãnh Thiên Thần, bộ Ánh Dương
  dw:  { weapon: 'item_5_11', left: 'item_5_11', set: ['item_7_30', 'item_8_30', 'item_9_30', 'item_10_30', 'item_11_30'] }, // 2 Gậy Kundun, bộ Sương Độc
  elf: { weapon: 'item_4_24', set: ['item_7_31', 'item_8_31', 'item_9_31', 'item_10_31', 'item_11_31'] },                     // Cung Air Lyn (2 tay: không tay trái), bộ Tia Tiên
  mg:  { weapon: 'item_0_28', left: 'item_0_28', set: ['item_8_29', 'item_9_29', 'item_10_29', 'item_11_29'] },              // 2 Kiếm Đế Vương, bộ Long Kỵ Sĩ
}[cls];
const EXC_W = ['atk_pct', 'crit', 'heal_kill', 'mp_kill', 'atk_lvl', 'ar_pct'];   // vũ khí / dây chuyền
const EXC_A = ['hp_pct', 'dmg_red', 'gold_pct', 'mp_pct', 'reflect', 'def_rate']; // giáp / khiên / nhẫn
// "+N" là cấp ép (tối đa +11); opt 4 = 4 dòng cộng thêm (+16 tấn công / phòng thủ), luck = May mắn
await A('give_gear', { base: SET.weapon, opt: 4, luck: true, skill: true, up: 11, exc: EXC_W });
// vũ khí tay trái: trong túi đồ bấm món → "Cầm tay trái" (hoặc kéo vào ô Khiên / Tay trái)
if (SET.left) await A('give_gear', { base: SET.left, opt: 4, luck: true, skill: true, up: 11, exc: EXC_W });
if (SET.shield) await A('give_gear', { base: SET.shield, opt: 4, luck: true, up: 11, exc: EXC_A });
for (const base of SET.set) await A('give_gear', { base, opt: 4, luck: true, up: 11, exc: EXC_A });
// Đồ Thần thay cho Excellent (chọn một trong hai cho bộ giáp): await A('give_gear', { base, opt: 4, luck: true, up: 11, anc: true });
// nhẫn / dây chuyền: mặc định Nhẫn Phép × 2 + Dây Chuyền Nước (kháng ☀ Ánh Sáng); muốn kháng hệ thì đổi mã,
// vd Nhẫn Gió item_13_23, Nhẫn Lửa item_13_21, Nhẫn Băng item_13_8, Nhẫn Độc item_13_9 (Bóng Tối), Nhẫn Đất item_13_22,
// Dây Chuyền Sét item_13_12 / Lửa item_13_13 / Băng item_13_25 / Gió item_13_26 (RULES.monster_skills.resist.items)
const RINGS = ['item_13_24', 'item_13_24'], PENDANT = 'item_13_27';
for (const base of RINGS) await A('give_gear', { base, opt: 4, luck: true, up: 11, exc: EXC_A });
await A('give_gear', { base: PENDANT, opt: 4, luck: true, up: 11, exc: EXC_W });
// cánh cấp 3 đúng lớp (cấp mặc 45): 4 dòng cộng thêm (phòng thủ), May mắn, dòng phụ cánh hp / mp / ignore_def
await A('give_gear', { base: `wing_${cls}_3`, opt: 4, luck: true, up: 11, wopt: 'ignore_def' });

// ngọc để tự ép / ghép thêm
await A('give_item', { id: 'jewel_bless', count: 50 });
await A('give_item', { id: 'jewel_soul', count: 50 });
await A('give_item', { id: 'jewel_chaos', count: 50 });
await A('give_item', { id: 'jewel_life', count: 50 });

// bình máu / mana, nguyên liệu nâng cấp / nấu ăn, vé sự kiện
await A('give_item', { id: 'potion_l', count: 500 });
await A('give_item', { id: 'mana_l', count: 500 });
await A('give_item', { id: 'ore_rare', count: 100 });
await A('give_item', { id: 'dragon_scale', count: 20 });
await A('give_item', { id: 'mam_co', count: 20 });
for (const id of ['ds_ticket', 'bc_ticket', 'cc_ticket', 'lost_map']) await A('give_item', { id, count: 10 });

// thần thú cấp tối đa ('max' = 30): Long Vương, Chim Lạc, Hắc Long Chân Thân; chỉ dắt con cuối (lead: false thì không dắt)
const PETS = ['long_vuong', 'chim_lac', 'hac_long_chan'];
for (const id of PETS) await A('give_pet', { id, level: 'max', lead: id === PETS[PETS.length - 1] });
// đầy Long Khí (Hồ Long Vương) và Phong Khí (Đồi Sáo Diều)
await A('set_qi', { long: 'max', phong: 'max' });
// Mồi Rồng để câu ở Hồ Long Vương; đồ thả diều: Sáo Đồng (mồi Chim Lạc), Mảnh Sao, Lông Hạc, Mảnh Mây
await A('give_item', { id: 'dragon_bait', count: 100 });
for (const [id, count] of [['sao_dong', 10], ['manh_sao', 20], ['long_hac', 50], ['manh_may', 50]]) await A('give_item', { id, count });

await A('heal');
```

Cần 13 chỗ trong túi trang bị (tối đa 40): dọn túi trước. Đồ tặng nằm trong túi, chưa mặc (thêm `equip: true` vào
`give_gear` để mặc luôn; vũ khí tay trái thêm `hand: 'left'`).

Sau đó mở tab **Túi đồ** (phím `I`), kéo vũ khí / giáp / khiên / cánh vào ô trang bị (hoặc bấm món → **Trang bị**).
Nên bấm **🔒 Khóa** cho từng món để không lỡ bán / rao chợ / bỏ vào máy ghép. Kiểm lại: tab Quản trị →
tra chính mình → **Nhật ký quản trị** có đủ các dòng; **Kiểm tra vàng** vẫn "Không có lỗi".

Chạy lại công thức nhiều lần vẫn ra cùng chỉ số / điểm (nhờ `reset_stats`); riêng **vàng** (`add_gold`) và **đồ / ngọc**
(`give_gear`, `give_item`) vẫn cộng thêm vào cái đang có.

Thần thú tặng bằng `give_pet` **không** ghi lên Bia Long Vương / Bia Chim Lạc, không báo cả server (chỉ
người tự câu / cảm hóa / ấp được); danh hiệu Long Vương Chủ
thì có (thành tựu tính theo thú đang có).

Không có trong công thức: thành tựu, nhiệm vụ, Bọc Trăm Trứng (tặng món `boc_tram_trung` thì không ấp được vì chưa có trứng
đang ấp; Long Phượng Hội đã bỏ, Hắc Long ghép ở Lão Hỗn Nguyên; công thức đã cho sẵn Hắc Long Chân Thân).
Kỹ năng thường mở theo cấp (cấp 50 là đủ), kỹ năng tháp mở bằng `set_tower`, thông thạo bằng `set_mastery`.

## 7. Giao dịch trực tiếp an toàn (cho người vận hành)

Từ Đợt 2, giao dịch trực tiếp giữa hai người ghi **cả hai nhân vật trong một transaction** (`HacLong.Trade.execute/1`):

1. Giữ Session người A rồi người B (`Session.hold/1`). Trong lúc giữ, mọi lệnh khác của hai người xếp hàng đợi
   (thường vài mili giây), Session không tự ghi vị trí.
2. Lấy đồ hai bên, trao chéo bằng hàm thuần; ghi hai nhân vật trong một `Repo.transaction` (nhật ký `TRADE`, cùng `ref`).
3. Nhả hai Session với nhân vật mới (`Session.release/3`); lỗi ở bất kỳ bước nào thì nhả mà **không ai đổi gì**.

Giữ quá 3 giây (tiến trình giao dịch chết giữa chừng) thì Session tự nhả, log `warning` "giao dịch giữ quá 3000 ms".
Thấy dòng này thường xuyên là có vấn đề, nên báo lập trình viên.

## 8. Xử lý sự cố

| Triệu chứng | Nguyên nhân thường gặp | Cách xử lý |
|---|---|---|
| Không thấy tab Quản trị | chưa tải lại trang sau khi cấp quyền; vai trò vẫn `player` | `SELECT username, role FROM users WHERE username = '...'`, cấp lại, tải lại trang |
| "Cần quyền quản trị viên." | tài khoản là `mod` | cấp `admin` nếu cần |
| "Người này chưa có nhân vật." | tài khoản chưa tạo nhân vật / đã xóa | |
| "Túi trang bị đã đầy (40 món)." | `give_gear` khi túi đủ 40 món chưa mặc | bảo người chơi bán bớt, hoặc tặng đồ thường |
| Người chơi báo "đồ rơi biến mất" khi túi đồ hiếm đầy | từ Phase 1 đồ rơi lúc túi đầy được **gửi Hộp thư** (mỗi món một thư, cùng transaction với lần lưu nhân vật) | bảo người chơi mở Hộp thư; tra `gear_log` lý do lưu của trận đó |
| Bot đứng yên, không đánh quái | (đã sửa ở Phase 5) mốc nghỉ của bot so với đồng hồ đơn điệu có thể âm | cập nhật bản mới; kiểm `characters.updated_at` của tài khoản `bot_*` có đổi sau vài phút |
| Tự đánh tự tắt | hết bình máu, có người tên đỏ, bị đồ sát, gục / bỏ chạy, rời bản đồ, đóng hết tab | đúng thiết kế (B-31); thông báo lý do hiện ở góc màn hình người chơi |
| `gold_mismatch` sau khi sửa SQL tay | sửa vàng thẳng database không có dòng nhật ký | đừng sửa tay; dùng `add_gold`. Đã lỡ thì thêm một dòng `gold_log` (`reason = 'MANUAL'`, `delta` = phần chênh) |
| Kiểm tra vàng chậm | bảng nhật ký lớn | dọn `--prune 180` |

## 9. Ép đồ, Máy Hỗn Nguyên, khóa đồ (Đợt 3)

Số liệu ở `priv/game_data/upgrade.json` (`UPGRADE`, `JEWELS`), `chaos.json` (`CHAOS`), `items.json` (các món `jewel_*`, `wing_*`), `rules.json` (`RULES.upgrade`: giá, % cộng mỗi cấp); sửa xong phải build lại.

- **Thợ Rèn:** +1 → +5 bằng quặng (chắc chắn). +6 bằng Ngọc Ước Nguyện (100 %); +7 / +8 / +9 bằng Ngọc Tâm Linh
  (70 / 60 / 50 %, thất bại tụt 1 cấp); +10 / +11 bằng Ngọc Hỗn Nguyên (50 / 45 %, thất bại **vỡ đồ**: vũ khí về Gậy Gỗ,
  giáp về Áo Da Mỏng, khiên / cánh trống). Ép thành công từ +10 thì báo cả server (`UPGRADE.announce_from`).
- **Ngọc rơi:** quái cấp ≥ 12 (0,6 %), trùm vùng (30 %; trùm trong tháp tính như quái thường), top 3 trùm thế giới
  (1 viên), Tháp Vô Tận mỗi 10 tầng (chỉ lần đầu lên tới tầng đó), Rương Báu (3 / 8 / 15 %).
- **Máy Hỗn Nguyên** (Lão Hỗn Nguyên, Làng): cánh cấp 1 (đồ +5↑ + 1 Hỗn Nguyên + 20 000 vàng, 10 % + 5 % mỗi cấp trên +5,
  tối đa 60 %), cánh cấp 2 (cánh cấp 1 +5↑ + 5/5/2 ngọc + 200 000 vàng, 20 % + …), Ngọc Hỗn Nguyên (10 Mithril + 1 Vảy
  Cổ Long + 5 000 vàng, 70 %). Thất bại mất hết. Ghép cánh thành công thì báo cả server.
- **Khóa đồ:** người chơi khóa / mở khóa trong bảng chi tiết món đồ. Đồ khóa không bán, rao chợ, giao dịch, bỏ vào máy được.
- Người chơi mất đồ do ép / ghép thất bại: đó là luật chơi. Muốn đền thì tra `gear_log` theo `uid` (lý do `UPGRADE` /
  `CHAOS`, hành động `out`) rồi tặng lại bằng `give_gear` / `give_item` kèm `up`.

### Ngọc Sinh Mệnh, Tủ Đồ, vứt đồ, trần thư (Phase 4)

- **Ngọc Sinh Mệnh** (`jewel_life`): ép ở Thợ Rèn, mỗi dòng +4 tấn công (vũ khí) / phòng thủ (giáp, khiên, cánh), tối đa 4
  dòng, 50 %; thất bại mất một dòng. Số ở `RULES.upgrade.life`; tỉ lệ rơi theo `JEWELS.weights.jewel_life` (`upgrade.json`).
- **Tủ Đồ** ở Thủ Kho (Làng): 40 loại đồ thường + 20 đồ hiếm, mở rộng +10 đồ hiếm × 3 lần bằng vàng (`RULES.storage`). Đồ hiếm đang cất
  vẫn thuộc danh sách đồ của nhân vật (cờ `stored`); cất / lấy không ghi `gear_log`.
- **Vứt đồ:** đồ hiếm vứt đi ghi `gear_log` `out` lý do `DISCARD`; muốn trả lại thì tra `uid` như đồ vỡ khi ép.
- **Thư quản trị** (`gift`, cả "gửi mọi người"): mỗi thư tối đa `RULES.mail.max_gold` vàng và `max_xp` EXP (1 000 000).
  Vượt thì báo "Mỗi thư tối đa … vàng." và không gửi. Thư hệ thống (bán chợ, quà bang) không bị giới hạn.

### Golden Invasion (Phase 7)

- Tự chạy mỗi 2 giờ (0h, 2h… giờ Việt Nam), 15 phút. Tab Quản trị → khung **Sự kiện** → **✨ Golden Invasion** để chạy thử / bù.
- Chỉnh ở `rules.json` → `RULES.invasion`: `every_hours`, `minutes`, `maps` (bản đồ → số quái vàng), `strength_mult`,
  `reward_mult`, `jewel_chance`, `boss`, `boss_jewel_chance`. Build lại sau khi sửa.

### Tiến Lên (Phase 17)

- Mỗi bàn một tiến trình (`HacLong.TienLen.RoomServer`), tối đa `RULES.tienlen.max_rooms` bàn, cược tối đa
  `RULES.tienlen.stake_max`. Vàng trả qua `HacLong.TienLen.Gold`: nhật ký vàng lý do `TIENLEN` (ref
  `room:<mã>:game:<n>:end` / `:chain:<k>`), ném đồ `TIENLEN_THROW`. Mỗi lần trả một khóa ở bảng
  `tienlen_settlements` nên không trả hai lần.
- Ván đã chơi ở bảng `tienlen_games` (người thật trong `player_ids`, `replay` để xem lại).

- **Tài khoản đã đăng ký** hiện thêm "Đăng nhập gần nhất" (cột `users.last_login_at`, ghi mỗi lần vào game).

### Tết (lịch chung) và chế độ Tết của Sòng bài

- Tab Quản trị → thẻ **"🧧 Tết"** (lịch dùng chung cho Làng, giao thừa và Sòng bài): Tự động (theo `RULES.tet.auto_from`–`auto_to`,
  giờ Việt Nam) / Bật ngay / Tắt. Chọn **Từ ngày / Tới ngày** (cho chế độ Tự động) và **Mùng 1 Tết** (giờ giao thừa) rồi bấm Lưu
  chế độ, ngày. Các mục (chạy khi đang Tết, bật / tắt riêng): 🎋 Làng trang trí + NPC chào Tết, 🧨 đếm ngược + pháo hoa giao
  thừa (`RULES.tet.giao_thua`). Nút 🎆 Bắn pháo hoa thử: mọi người đang online thấy ngay.
  Nút 🦁 Múa lân ngay: mở ngay một buổi múa lân 4 phút ở Làng (không chờ lịch mỗi 2 giờ), ai đang ở Làng hoặc vào
  Làng trong 4 phút đó đều thấy; cần đang Tết và bật mục bản đồ (hoặc máy đang xem trước Tết).
  Thêm các mục: 🌸 bản đồ (hoa đào / mai rơi, đèn lồng ở cổng, mưa xuân, câu đối, bánh chưng, múa lân ở Làng), 🎉 nhân vật
  (pháo giấy khi lên cấp / chuyển sinh / hạ trùm, tên viền đỏ vàng, lì xì lướt qua cổng, danh hiệu Đón Xuân), 🐐 màn đăng nhập
  Tết + lời chúc + biểu tượng Tết trong chat, 💌 thiệp chúc Tết cho bạn bè qua Hộp thư (`rules.json` `tet.cards`,
  `cards_daily_max`), 🎵 nhạc Tết ở Làng và lúc giao thừa.
- Thẻ **"🎴 Sòng bài"**: **Nút Sòng bài trong Menu** Mở / Đóng (mặc định Đóng; đóng thì người chơi không thấy nút Sòng bài);
  **chế độ Tết của sòng bài** theo lịch ở thẻ 🧧 Tết (giao diện, câu chúc, lì xì) với mục 🤖 máy chơi nói câu Tết;
  **🦀 Bầu Cua**: Tự động theo lịch Tết / Mở / Đóng (bàn cược vàng trả qua nhật ký vàng ref `BAUCUA …`); **🎱 Lô tô**: như Bầu
  Cua (ref `LOTO …`; phần nhà cái mất khỏi game); **🃏 Mặt bàn** Tiến Lên,
  Xì Dách. Đổi gì cũng áp dụng ngay, không cần ai tải lại.
- Thẻ **"🎱 Lô tô: cài đặt"** (Công cụ quản trị): giây mỗi số hô (mặc định 5), thời gian bán tờ (30 giây), số tờ tối đa mỗi
  người (3), phần nhà cái (5%), giá tờ bàn vàng / chơi vui (danh sách, cách nhau dấu phẩy). Áp dụng ngay (bàn đang hô theo tốc độ
  mới từ số kế tiếp; giá tờ cho bàn mở sau), giữ qua khởi động lại; ↺ về mặc định. Câu hô 90 số ở `priv/game_data/loto.json`.
- **Ván đã chơi** (cả 4 trò): server tự dọn mỗi đêm 4 giờ — giữ 30 ngày, 50 ván gần nhất mỗi người mỗi trò (`rules.json` →
  `game_history`); dọn ngay: `bin/hac_long eval 'HacLong.Release.prune_games()'`.
- **🤖 Bot** (Quản trị → Bản đồ): Tắt bot / Bật bot — tắt thì bot thoát game, không chạy nữa; dữ liệu bot giữ nguyên, trạng thái
  giữ qua khởi động lại.
- Lì xì thật trong ván: bảng `lixi_log` (from_id, to_id, amount, inserted_at); nhật ký vàng lý do `TIENLEN`, ref `LIXI …`. Giới hạn
  mỗi ngày ở `RULES.tet.lixi` (gửi 500.000, nhận 1.000.000). Nghi chuyển vàng giữa nick thì tra `lixi_log` theo người.

### Xì Dách

- Mỗi bàn một tiến trình (`HacLong.XiDach.Room`), số ở `RULES.xidach` (`max_rooms`, `max_seats`, `stake_max`,
  `min_balance_mult`, `turn_ms`, `disconnect_ms`). Vàng trả qua `HacLong.TienLen.Gold` một lần mỗi ván: nhật ký vàng lý do
  `TIENLEN`, ref `XIDACH <mã bàn>`, khóa `xd:<mã>:…` ở bảng `tienlen_settlements`.
- Quản trị: 👀 Xem bàn ở sảnh; ngồi bàn thì 👁 xem bài cả bàn (chỉ mình thấy); ⛔ đóng bàn (ván đang chơi bị hủy, không trả tiền).

### Xã hội, PK cược vàng (đã bỏ 2026-10-25), chiến bang (Phase 5)

- **Đang online:** tab Quản trị → "Đang online" → Xem (tên, lớp, cấp, bản đồ; Tra để mở thông tin). Mod cũng xem được.
- **Đồ sát** (thay PK cược vàng từ 2026-10-10, `RULES.slay`, `DECISIONS.md` P18): không cần đồng ý, luân phiên lượt 10 giây, người thua mất `death_gold_loss` vàng cho người thắng (nhật ký vàng lý do `SLAY`). PK cược cũ (`RULES.pk`): mời cược đã tắt. Mỗi trận một dòng ở bảng `pk_matches`
  (người mời, người nhận, cược, người thắng; `winner_id` trống = hòa); nhật ký vàng lý do `PK_BET`, ref `pk:<id>`. Không phí và
  không giới hạn cấp nên cược cũng là một đường chuyển vàng giữa hai tài khoản (như giao dịch): tra `gold_log` theo `PK_BET`
  nếu nghi chuyển vàng cho nick phụ.
- **Chiến Trường** (thay chiến bang cũ từ 2026-12, `RULES.battlefield`, `DECISIONS.md` "Chiến trường bang"): bảng `battlefields`
  (`status` pending / scheduled / live / done / declined / cancelled / expired; `result` a / b / draw; `room` = bản đồ
  `chien_truong*`). Tiến trình `HacLong.Battlefield` giữ trận đang đánh (ETS `:battlefield`), đặt hẹn lại sau khi khởi động
  lại server; trận `live` lúc server tắt thành `cancelled` (không thưởng). Thưởng qua thư (`event_rewards` event `bf`).
  Bảng `guild_wars` cũ giữ để xem lịch sử, không ghi thêm. Bang có bang chủ là bot thì tự nhận lời (`RULES.bots.events.battlefield`;
  tắt thì bang bot không nhận, bot không vào chiến trường). Thẻ **⚔ Chiến Trường** (Quản trị → nhóm sự
  kiện, dưới Pháp Trường Huyết Nguyệt): **🔄 Tải danh sách** liệt kê lời tuyên chiến đang chờ, trận đã hẹn và trận đang đánh
  (tỉ số); **▶ Bắt đầu ngay** cho trận chờ / đã hẹn (thử trên máy dev, gỡ trận kẹt giờ); **⏹ Kết thúc** (có hỏi lại) chốt trận
  đang đánh theo tỉ số hiện tại, thưởng như hết giờ. Lệnh kênh `bf_list`, `bf_start {id}`, `bf_finish {id}`; `bf_start {uid}`
  (trận mới nhất của bang người đó) giữ cho e2e. Trong iex:
  `Battlefield.start_now(id)`, `Battlefield.finish_now(map)`, `Battlefield.tick_now(giây)`. Máy dev cần `HL_BOTS=20` mới có bot.
- **Mùa** (`RULES.season`: `weeks`, `anchor` — ngày thứ Hai bắt đầu mùa 1): chỉ dùng cho xếp hạng mùa của Chiến Trường. Đấu
  trường đã bỏ (DECISIONS "Bỏ Đấu trường, Võ Đường đánh bản sao người khác"); bảng `pvp`, `arena_log`, `arena_seasons` giữ
  làm lịch sử, không ghi thêm. Đấu trực tiếp giao hữu: `RULES.duel` (`invite_s`, bản đồ Hồ Tỷ Thí `map`).
- **Hộp thư:** giữ 100 thư, thư quá 30 ngày tự xóa trừ thư còn quà chưa nhận (`RULES.mail.keep`, `expire_days`).
- **Giao dịch:** lời mời 30 s, mở tối đa 180 s, hai người cách ≤ 8 ô cùng bản đồ (`RULES.trade`).

## 10. Hình đồ theo cấp và Item.txt

Dữ liệu của anh đặt ở `reference/rpg-game/assets_src/items/` (đưa vào git bình thường):

```
assets_src/items/
  Item.txt          ← bảng đồ
  icons/            ← hình đồ (PNG / WebP)
```

### 10.1 Thay hình đồ (dùng được ngay)

1. Đặt hình vào `assets_src/items/icons/`, tên theo mẫu:

   | Tên file | Dùng cho |
   |---|---|
   | `{id}_{N}.png` | đồ Hắc Long hiện có, từ cấp **+N** trở lên (vd `broadsword_0.png`, `broadsword_5.png`, `broadsword_10.png`) |
   | `{id}.png` | đồ Hắc Long, mọi cấp |
   | `item_{nhóm}_{số}_{N}.png`, `item_{nhóm}_{số}.png` | đồ có `"ref": "nhóm/số"` (dòng trong Item.txt) |

   `id` là khóa món đồ trong `priv/game_data/items.json` (`club`, `broadsword`, `relic`, `wing_dk_1`, `jewel_bless`…).
2. Chạy `mix hac_long.icons` (trong `reference/rpg-game`). Lệnh in số hình đã nhận, file bị bỏ qua (sai tên) và danh sách
   đồ chưa có hình riêng.
3. Tải lại trang. Game chọn hình có mốc **lớn nhất ≤ cấp nâng** của món: có `_0`, `_5`, `_10` thì +0…+4 dùng `_0`,
   +5…+9 dùng `_5`, +10, +11 dùng `_10`. Mốc tùy anh. Thiếu hình thì dùng icon cũ, không lỗi.
4. Deploy: commit `assets_src/items`, `priv/static/assets/items`, `priv/static/assets/item_icons.json` rồi làm như
   `docs/DEPLOY.md` (bản Docker không chạy được `mix`).

Thư mục khác: `mix hac_long.icons --src ~/hinh-do` hoặc biến `HL_ITEM_ICONS_DIR`.

### 10.2 Đọc Item.txt (nháp, chưa thay đồ trong game)

```bash
mix hac_long.items.import                 # mặc định assets_src/items/Item.txt
mix hac_long.items.import đường/dẫn/Item.txt
```

- Ghi `priv/items_raw.json` (nguyên số trong file) và `priv/items_from_txt.json` (đồ dạng Hắc Long: `id item_{nhóm}_{số}`,
  `ref`, ô, đòn thấp / cao, phòng thủ, cấp, yêu cầu STR / AGI / VIT / ENE, lớp mặc được).
- In số món theo nhóm và cảnh báo dòng hỏng (thiếu cột, chữ ở chỗ số…).
- Đưa đồ này vào game (cửa hàng, rơi theo vùng, đồ theo lớp, đủ 10 ô trang bị) là **Phase 6** trong `docs/archive/PHASE_PLAN.md`.

## 11. Chỉnh số luật chơi, từ cấm khi đặt tên

Từ Phase 1, dữ liệu game nằm ở thư mục `priv/game_data/` (mỗi loại một file), số luật chơi ở
`priv/game_data/rules.json` (khóa `RULES`). Sửa xong phải **build lại** (`mix compile` / deploy lại), như sửa đồ hay quái.

| Muốn chỉnh | Chỗ sửa trong `rules.json` |
|---|---|
| Cấp tối đa, vàng / bình máu lúc tạo nhân vật, chuyển sinh, giá nghỉ trọ, phạt khi chết | `character` |
| EXP cần lên cấp (`coef × cấp^exp + base`); phạt EXP khi cao hơn quái thường > 10 cấp | `xp`, `xp.penalty` |
| Chí mạng, hệ số chí mạng, né theo Nhanh nhẹn; % hồi MP mỗi lượt; tỉ lệ bỏ chạy; đòn thấp ~ cao (`damage_spread`), sàn mềm (`soft_floor`), tỉ lệ trúng quái (`hit`) | `combat` |
| Sức mạnh kỹ năng (hệ số đòn, số lượt, % hiệu ứng) | `skill_effects` (theo kiểu tác dụng, xem `effect` của kỹ năng trong `classes.json`) |
| Chỉ số quái theo cấp, hệ số trùm | `monster` |
| Tỉ lệ rơi bình máu / đồ, số dòng cộng thêm (`gear_weights`) | `loot` |
| Giá bán lại (40 %) | `shop.sell_ratio` |
| Rương, rèn, tháp, thú cưng, sổ quái, lễ hội, việc hằng ngày, câu cá | `chests`, `crafting`, `tower`, `pets`, `bestiary`, `events`, `daily`, `fishing` |
| Bang (giá lập, mốc quỹ, thưởng nhiệm vụ tuần), chợ (phí, số món), đấu trực tiếp, mùa Chiến Trường, tổ đội | `guild`, `market`, `duel`, `season`, `party` |
| Từ cấm khi đặt tên nhân vật / bang | `names` |
| Ngọc Sinh Mệnh; sức chứa Tủ Đồ và giá mở rộng; trần vàng / EXP mỗi thư quản trị | `upgrade.life`, `storage`, `mail` |
| PK cược vàng, chiến bang, tổ đội (chia thưởng, hạn mời), giao dịch tự hủy, hộp thư (giữ / hết hạn), xếp hạng (top, cache), phó bang tối đa, hạn đơn xin vào | `pk`, `guild_war`, `party`, `trade`, `mail`, `leaderboard`, `guild.max_officers`, `guild.request_days` |
| Nguyên tố (vòng khắc, % mạnh / yếu, nguyên tố quái theo cấp) | `elements` |
| Kỹ năng Tháp Thử Thách (số kỹ năng mang vào trận, kháng choáng của trùm); số từng kỹ năng ở `classes.json` → `tower_skills` | `tower_skills` |
| Vùng đất chuyển sinh (cấp vào, hệ số sức mạnh quái, rơi đồ / ngọc thêm); quái từng vùng ở `realms.json` | `realms` |
| Né tối đa (`combat.dodge.max_total`), dòng Excellent theo cấp (`excellent.options.weapon.atk_lvl`) | `combat`, `excellent` |
| Tự đánh: nhịp ra lệnh, % uống bình mặc định / giới hạn, số dòng cộng thêm để giữ đồ khi lọc "chỉ đồ quý" | `auto` |
| Bot: số bot, thời gian nghỉ sau khi gục, ngưỡng mua bình (`potion_min` / `potion_buy` / `mana_min` / `mana_buy`), loại bình (`potion_heal_min`), nghỉ trọ (`inn_gold_mult`); câu cá, săn Long Vương (`fish`); bot try hard (`tryhard`) | `bots` |

- **Gõ nhầm id** (món đồ, quái, lớp…) ở bất kỳ file nào trong `priv/game_data/` hay `priv/maps/` thì build **dừng** và in
  danh sách lỗi, vd `shop.json: SHOP có món "daggerr" không có trong ITEMS`. Sửa đúng id rồi build lại.
- Đổi số cân bằng thì chạy `mix hac_long.simulate 20 --seed 1` trước và sau để so (cùng seed → cùng kết quả nếu số không đổi).
- Xem cả hành trình một nhân vật tới chuyển sinh và vùng chuyển sinh: `scripts/balance/journey.sh --cls dk --rebirths 10 --seed 42`
  (báo cáo ở `tmp/journey/`, tùy chọn: `mix help hac_long.journey`).

**Từ cấm** (`names`):

- `banned_words`: khớp **nguyên từ**, không phân biệt hoa thường và dấu (`"quan tri"` chặn "Quản Trị", "QUAN TRI"; số và
  ký hiệu là chỗ ngắt từ nên `"gm"` chặn "GM01" nhưng `"lon"` không chặn "Thiên Long"). Viết không dấu, chữ thường; cụm
  nhiều từ được.
- `banned_parts`: khớp **một phần** tên viết liền (bỏ khoảng trắng, đổi số kiểu `4dm1n` → `admin`). Chỉ để từ dài, rõ
  nghĩa, nếu không sẽ chặn nhầm tên thường.
- Áp dụng khi tạo nhân vật mới, lập bang mới (tên và ký hiệu). Tên đã có không bị đổi.


## Người chơi AI (Phase 16)

- **Động Bí Ẩn** (Quản trị → Động Bí Ẩn, chỉ quản trị viên): **Mở ngay**, **Đóng** (có hiệu lực tới 5 giờ sáng kế tiếp; đóng
  thì người trong động bị đưa ra Đền Cổ), **Theo lịch** (ban đêm, khoảng 60% số đêm), **Gọi Thạch Long Ẩn** (trùm đêm thức
  giấc ngay). Thử ở máy dev: biến `SECRET_OPEN=1` / `0`.
- **Bộ tên** (Quản trị → Bộ tên, chỉ quản trị viên): chọn **Tên MU** (mặc định) hoặc **Tên mới** cho cả server. Người đang
  chơi tự tải lại trang. Chỉ đổi chữ hiện ra; đồ, dữ liệu, database giữ nguyên. Sửa / thêm tên mới ở
  `priv/static/i18n/names_alt.json` (mỗi dòng: tên gốc → [tên mới tiếng Việt, tiếng Anh]), không cần build, deploy lại là có.
- Server chạy sẵn **20 người chơi AI** (tài khoản `bot_01` … `bot_20`, vai trò `bot`): đi lại, đánh quái, lên cấp, nói vài câu
  trong chat. Người chơi không thấy dấu hiệu bot; bot không có trên bảng xếp hạng, không nhận giao dịch, từ chối cược đấu.
- Đổi số bot: biến môi trường `HL_BOTS` khi khởi động (deploy: ghi `HL_BOTS=5` vào `.env` rồi `docker compose up -d`; `HL_BOTS=0` để tắt). Mặc định `RULES.bots.count` = 0 (không có bot).
- Tài khoản bot có trong tab Quản trị như người chơi thường (tra cứu, chỉnh nhân vật, khóa…). Xóa hẳn: tắt bot (`HL_BOTS=0`)
  rồi xóa tài khoản trong database.
- **Bang của bot** (DECISIONS "Bang của bot"): khởi động bot thì có sẵn các bang trong `RULES.bots.guilds.list` (mặc định
  Long Hổ Môn [LHM], Thiên Ưng Bảo [TUB]); bot chưa ở bang nào được chia đều vào, bot đầu tiên làm bang chủ. Ký hiệu / tên đã có
  bang người thật thì bỏ bang đó. Đổi tên / thêm bang: sửa `list` rồi khởi động lại (bang cũ vẫn còn, bot đã ở bang giữ nguyên).
- **Bot đi Hỗn Chiến Thành / Công Thành Chiến** (`RULES.bots.events.chaos_castle.join`, `castle_siege`): mỗi lượt Hỗn Chiến
  Thành khoảng 60% bot đủ cấp mua vé vào; bang bot tự đăng ký Công Thành Chiến (bang chủ / phó bang đủ vàng dư), lúc đánh bot
  offline của bang cũng vào game, gục thì vào lại. Thử: **⚔ Mở Hỗn Chiến Thành** / **🏰 Mở Công Thành Chiến** trong Quản trị →
  Sự kiện. Không muốn bot dự: `chaos_castle` bỏ khỏi `bots.events` / `castle_siege: false`.

## Quảng Trường Quỷ (Phase 18)

- Lịch, vé, thưởng: `RULES.devil_square` (`priv/game_data/rules.json`), giải thích ở `docs/archive/EVENTS_PHASE18.md`.
- Thử ngoài giờ: khởi động với `HL_DS_OPEN=1` (luôn mở; vẫn mỗi người một lần mỗi đợt).
- Tặng vé: `give_item` với `id: "ds_ticket"`.
- Gửi thưởng top 3 một ngày bằng tay (vd. server khởi động lại trước 0h05): trong iex
  `HacLong.DevilSquareBoard.payout("2026-10-10")`. Bảng xếp hạng ngày giữ trong bộ nhớ, khởi động lại thì mất bảng hôm đó.

## Lâu Đài Máu (Phase 18 M2)

- Lịch, vé, thưởng: `RULES.blood_castle`, giải thích ở `docs/archive/EVENTS_PHASE18.md` §M2. `HL_DS_OPEN=1` mở luôn cả Lâu Đài.
- Tặng vé: `give_item` với `id: "bc_ticket"`; tặng lông vũ (bù lỗi): `id: "condor_feather"`.

## 12. Đợt 8 phase 2026-10

Chi tiết từng quyết định ở `docs/DECISIONS.md` B-25 … B-33; bảng công thức ở `docs/FORMULA_AUDIT.md`.

| Phase | Nội dung | Việc của người vận hành |
|---|---|---|
| 1 | Sửa lỗi: tháp quay vòng có tiền tố tên, quái giữ máu sau khi người chơi bỏ chạy, đồ rơi lúc túi đầy gửi Hộp thư, `give_gear` tặng được cánh và dòng phụ cánh | Không |
| 2 | Giao diện: bấm avatar mở hồ sơ, nút Hủy đồ rơi, Thợ Rèn ép đồ trong túi, Đài Phúc Lành thay Đá dịch chuyển, quà cho mọi người nhiều món + lịch sử | Migration `add_blessing` |
| 8 | Rà công thức (B-28): Excellent "tấn công theo cấp" 0,6, né tối đa 60 %, ép nhẫn máu cộng máu, quái không né; PvP dùng đúng chỉ số | Không |
| 3 | 10 kỹ năng Tháp Thử Thách mỗi lớp, nguyên tố, bộ 4 kỹ năng (Menu → Kỹ năng → ⚙) | Migration `add_skill_set`; quản trị `set_tower` |
| 6 | 10 vùng đất chuyển sinh (cấp quái 52–150), tháp tầng 61–160 | Quản trị `set_rebirths`; sinh lại dữ liệu: `python3 scripts/gen_realms.py` rồi `node e2e/tint_sprites.mjs` |
| 4 | Tự đánh khi online (thanh 🤖 dưới bản đồ) | Không; chỉnh số ở `RULES.auto` |
| 5 | Bản đồ động; bot mua bình / nghỉ trọ; sửa lỗi bot đứng yên | Chỉnh số ở `RULES.bots` |
| 7 | Bộ hình đồ Pixel CC0 (Menu → Cài đặt → Hình đồ) | Không; xem mục 12.3 |

### 12.1 Tự đánh (Phase 4, B-31)

- Chạy **trong Session của người chơi** khi còn ít nhất một tab mở; đóng hết tab là tắt. Không có tự đánh offline, không thêm cột
  database (cài đặt nằm trong bộ nhớ `player.auto`).
- Mỗi nhịp server tự chọn lệnh và chạy qua đúng đường lệnh client (cùng luật, giới hạn tốc độ, nhật ký vàng / đồ). Lý do lưu
  trong `gold_log` / `gear_log` vẫn là tên lệnh (`ATTACK`, `SKILL`, `DISCARD`…).
- Không bật được ở Làng, bản đồ sự kiện riêng, Tháp, Hỗn Chiến Thành, Công Thành Chiến.
- Lọc "chỉ đồ quý" hủy đồ thường vừa nhặt; người chơi khiếu nại mất đồ thì tra `gear_log` lý do `DISCARD` quanh giờ đó.

### 12.2 Người chơi AI (Phase 5, B-32)

- Còn ít bình thì về Làng mua ở Bà Lang; máu thấp, hết bình mà đủ vàng thì nghỉ ở Quán Trọ, không thì về giếng giữa Làng.
- Kiểm tra bot có chạy: `SELECT c.name, c.map_id, c.gold, c.updated_at FROM characters c JOIN users u ON u.id = c.user_id
  WHERE u.role = 'bot' ORDER BY c.updated_at DESC;` — `updated_at` phải đổi sau vài phút.

### 12.3 Bộ hình đồ Pixel (Phase 7, B-33)

- Người chơi chọn ở Menu → Cài đặt → **Hình đồ**: MU (chỉ hiện khi máy chủ có hình MU, mục 10.1) / Pixel / Biểu tượng.
  Mặc định MU nếu có, không thì Pixel.
- Hình Pixel (CC0, Dungeon Crawl Stone Soup) **có sẵn trong git**: `priv/static/assets/pixel/` và bảng tra
  `priv/static/assets/pixel_icons.json`. Thêm đồ mới thì chạy lại (xem README → "Chỉnh sửa game"):
  `python3 scripts/pixel_icons.py <crawl/tiles>/releases/Nov-2015` (hình quần lấy sẵn từ `assets_src/pixel_extra/leggings/`). Món chưa có hình Pixel
  (đồ ăn) dùng hình cũ; cánh dùng đôi cánh Draconian của Dungeon Crawl (`assets_src/pixel_extra/wings/`).
- Hình MU vẫn **không bao giờ** vào git / Docker (mục 10.1).

### Bật / tắt quái di chuyển

- Quản trị → **Bản đồ**: nút Tắt / Bật quái đi lang thang cho **cả server** (mọi bản đồ). Tắt thì quái đứng yên, vẫn đánh và
  hồi sinh như thường. Trạng thái lưu ở `admin_log` (op `mob_move`), khởi động lại server vẫn giữ. Chỉ quản trị viên.

### Đưa về Làng (gỡ kẹt)

- Nút 🏠 ở danh sách người đang online và **Về Làng** ở thẻ tra cứu: đang đánh thì trận kết thúc như bỏ chạy (không mất
  gì), rời tháp / sự kiện, về chỗ xuất hiện ở Làng. Thẻ **Bản đồ**: **Đưa mọi bot về Làng**. Chỉ quản trị viên; ghi `admin_log`
  (op `to_village` / `bots_to_village`).
- Bot tự về Làng khi đứng yên (vị trí, máu, kinh nghiệm, vàng, lượt trận không đổi) quá `bots.play.stuck_min` phút (10);
  log server: `bot <id> kẹt ở <bản đồ> (x, y) quá lâu: về Làng`.

### Nhiều nhân vật (theo tài khoản)

- Mỗi nhân vật là một dòng `users` (nhân vật thêm có `account_id` trỏ về tài khoản, tên đăng nhập `~<id>~…`, không
  đăng nhập được). Tra cứu theo tên nhân vật hoặc tên đăng nhập: thẻ hiện tài khoản và mọi nhân vật; bấm tên để xem nhân
  vật khác. Lệnh sửa (cộng vàng, tặng đồ, về Làng…) áp **nhân vật đang xem**; cấm chat / khóa áp **cả tài khoản**.
- Thùng đồ chung ở bảng `account_storage` (một dòng mỗi tài khoản). `mix hac_long.audit` đối soát cả thùng (đồ hiếm trong
  thùng phải có `gear_log` cuối là `in`, lý do `SHARED`, mã tài khoản).
- Quà "gửi mọi người": mỗi tài khoản một thư, vào nhân vật chơi gần nhất; "Số người nhận" đếm theo tài khoản.

### Tới chỗ người chơi

- Nút 📍 ở danh sách online và **📍 Đến chỗ** ở thẻ tra cứu: nhân vật của quản trị dịch chuyển tới đúng bản đồ, ô của người đó
  (đang đánh thì trận kết thúc như bỏ chạy). Người đó ở bản đồ riêng (tháp, sự kiện) thì không tới được. Ghi `admin_log`
  op `goto_player`. Số lần chuyển sinh ở "Chỉnh nhân vật" đặt được tới 999 (chuyển sinh vô hạn).


## Võ Đường (2026-11-16)

- Thẻ tra cứu người chơi → **🥋 Võ Đường**: chép nhân vật đó (đồ, chỉ số, kỹ năng) làm đối thủ "Nhân vật đã chọn" ở bảng Võ Sư
  của quản trị (op `training_vs`, chỉ giữ trong bộ nhớ, mất khi khởi động lại server).
- Thẻ **Võ Đường: vòng tròn**: chọn mốc CS, mức, số trận mỗi cặp (≤ 20) → 4 hình nhân đánh vòng tròn, ra tỉ lệ thắng mỗi lớp
  (op `training_rr`) — dùng để xem cân bằng lớp nhanh.
- Thẻ **Võ Đường: mốc chuyển sinh hình nhân**: hình nhân chọn được CS 0 tới mốc này (mặc định `RULES.training.max_k` 10, tối đa
  `max_k_limit` 100; op `training_cfg`, dòng `admin_log` mới nhất là trạng thái lưu lại). Quá CS 10 thì đồ theo hồ sơ mốc 10, điểm
  cộng theo số lần chuyển sinh. Vòng tròn giờ chạy theo luật đồ sát.
- Thẻ **🐉 Kỹ năng thú**: hệ số sát thương tổng của Hắc Long Hỏa Chưởng (mặc định ×2,5, 0,5–5; op `pet_skill_set`, lưu lại
  qua khởi động lại). Người đang trong trận nhận hệ số mới từ lần dùng kế tiếp.

## Tài khoản đã đăng ký (2026-11-20)

- Thẻ **Tài khoản đã đăng ký**: bấm **Xem** (ô trống: tất cả; hoặc gõ tên đăng nhập / tên nhân vật), 30 tài khoản / trang, tick
  "Hiện cả bot" nếu cần. **Tra cứu** mở thẻ tra cứu như thường. **🗑** → gõ đúng tên đăng nhập → **Xóa hẳn**: xóa tài khoản và mọi
  nhân vật (đồ, vàng, bạn bè, thư, hàng trên chợ), không hoàn tác. Không xóa được tài khoản quản trị, chính mình. Nhân vật đang là
  chủ bang thì tự nhường chủ bang cho phó bang góp nhiều nhất (không có phó: thành viên góp nhiều nhất); bang chỉ còn người đó thì
  giải tán.

## Công cụ quản trị (2026-11-27)

Ô **🔍 Tìm mục quản trị** đầu tab: gõ (có dấu hay không dấu đều được, vd. `bao tri`) để chỉ còn thẻ khớp tiêu đề; **Mục lục** liệt
kê các thẻ, bấm để cuộn tới. Mỗi thẻ công cụ bấm **Xem** để tải, **↻** để tải lại.

- **🛠 Bảo trì**: nhập số phút (0 = ngay) và lời nhắn → **Hẹn bảo trì**. Cả server được báo trước 10, 5, 3, 1 phút; tới giờ người
  không phải quản trị bị ngắt kết nối, đăng nhập thấy "Server đang bảo trì: <lời nhắn>". Quản trị vẫn vào được để kiểm tra. Xong:
  nhập vàng đền bù (0 = không gửi) → **Mở lại server** (khi mới hẹn thì nút là **Hủy hẹn bảo trì**). Khởi động lại server giữa chừng
  vẫn nhớ đang bảo trì.
- **🩺 Sức khỏe server**: online / bot, bộ nhớ, tiến trình, hàng đợi CPU (cao kéo dài = server quá tải), thời gian chạy, database
  (ổn / lỗi, độ trễ), 30 lỗi gần nhất kể từ lúc khởi động.
- **🤖 Bảng bot**: mỗi bot ở đâu, đang làm gì, vàng túi / tủ, ngọc, số lần gục. 🏠 đưa về Làng, **Tra** mở thẻ tra cứu.
- **📊 Kinh tế toàn server**: chọn 1 / 7 / 30 ngày → tổng vàng, ngọc, vàng thu / chi theo nguồn; **⚠ Tăng vàng bất thường**: người
  tăng ròng hơn 20 triệu vàng trong 24 giờ (đổi ở `rules.json` → `admin_tools.anomaly_gold_day`), bấm **Tra** để xem lịch sử.
- **📅 Lịch sự kiện**: sự kiện đang mở / sắp mở và còn bao lâu.
- **📈 Thống kê người chơi**: số nhân vật theo lớp, CS, cấp; tỉ lệ thắng đồ sát thật theo lớp (đối chiếu với mô phỏng).
- **👥 Nghi nhiều nick (cùng IP)**: các nhóm tài khoản cùng IP đăng nhập gần nhất + lì xì qua lại trong nhóm. Chỉ để xem; cùng IP
  có thể là quán net / cùng nhà.
- **📢 Thông báo hẹn giờ**: **＋ Thêm** → nhập chữ, điền *Mỗi N phút* (≥ 10) **hoặc** *lúc HH:MM* (giờ Việt Nam) → **💾 Lưu**. ✖ để xóa
  một dòng (nhớ bấm Lưu).
- **🧪 Chạy mô phỏng**: ma trận đồ sát (bên A, bên B: mốc CS + mức đầu tư) hoặc hành trình một lớp tới CS N. Chạy nền; kết quả hiện
  thành thông báo khi xong.
- **🧧 Xem trước Tết**: bật trên máy này để xem mọi hiệu ứng Tết mà không bật Tết cho cả server; tải lại trang để thấy đủ.
- Ở thẻ **tra cứu** người chơi có thêm:
  - **📝 Ghi chú quản trị**: ghi lại (vd. đã cảnh cáo), quản trị khác cũng thấy.
  - **🔁 Lịch sử đồ, vàng**: bấm **Xem**. Dòng đồ "ra" có **↩ Trả lại**: nhập cấp ép (lịch sử không lưu cấp ép, dòng, Excellent —
    cần đủ dòng thì dùng *Tặng trang bị*). Dòng vàng bị trừ có **↩ Trả lại** đúng số đó.
- **💎 Tỉ lệ rơi ngọc, đồ quý**: bấm **Xem**, sửa ô (tỉ lệ theo %, trọng số loại ngọc là số tương đối) → **💾 Lưu**; áp dụng
  ngay cho cả server, giữ qua khởi động lại. Mỗi dòng ghi món rơi và số mặc định; ô đã đổi có ●. **↺ Về mặc định** trả mọi số
  như trong dữ liệu game. Ví dụ sự kiện nhân đôi ngọc: tăng "Quái thường cấp ≥ 12 rơi 1 viên ngọc" từ 1,5 % lên 3 %, xong thì về
  mặc định.


## Tab quản trị, cảnh báo, lọc nhật ký, tắt sự kiện (2026-12-05)

- **Tab:** đầu trang Quản trị có hàng tab 👤 Người chơi / 🖥 Server / 📅 Sự kiện / 💰 Kinh tế / 🧩 Nội dung / 📜 Nhật ký / 📋 Tất
  cả. Máy nhớ tab đang chọn. Gõ vào ô 🔍 tìm mục quản trị thì tìm trên mọi tab. Điều hành viên chỉ thấy Người chơi, Server, Tất cả.
- **Cảnh báo:** chấm đỏ ở Menu → Quản trị là số cảnh báo (báo cáo chưa xử lý, tăng vàng bất thường, nhiều lỗi server trong giờ
  qua). Khung 🔴 Cảnh báo ở đầu trang liệt kê từng dòng (vàng: xem thẻ 📊 Kinh tế; lỗi: thẻ 🩺 Sức khỏe server); ↻ để tải lại. Tự cập nhật mỗi 5 phút (`admin_tools.alert_poll_s`).
- **Nhật ký:** tab 📜 Nhật ký → lọc theo tên quản trị, lệnh (vd `gift`, `ban`), từ ngày / đến ngày → **🔎 Lọc**. **⬇ Xuất CSV** tải về
  file mở bằng Excel.
- **Tắt / bật sự kiện:** tab 📅 Sự kiện → Lịch sự kiện → cột cuối **⏸ Tắt** / **▶ Bật** (Quảng Trường Quỷ, Lâu Đài Máu, Hỗn Chiến
  Thành, Công Thành Chiến, Golden Invasion, Trùm thế giới). Tắt thì không mở lượt mới, trận đang diễn ra vẫn chạy hết; lịch ghi
  "tạm nghỉ". Giữ qua khởi động lại.

## Tứ Cực (2026-11-29)
Chi tiết luật: DECISIONS "Tứ Cực: …". Số ở `priv/game_data/rules.json → poles` (khiêu chiến, thưởng, `invasion` Tiên nhân,
`tranh_ba`, `guild`), cực ở `priv/game_data/poles.json`. Bản đồ cực sinh bằng `python3 scripts/four_poles.py` (chạy lại được).
- **Thẻ ✦ Tứ Cực** (Quản trị → cạnh thẻ Sự kiện, chỉ quyền admin): nút **🌫 Tiên nhân xâm chiếm** / **🛑 Kết thúc Tiên nhân**,
  **🏆 Chạy Tranh Bá** (mờ khi chưa đủ 2 cực có chủ), **⚔ Giờ tranh cực (bot)** (gọi ngay một lượt: bot đi tới Đài Canh rồi mới khiêu chiến, đứng lại 2 phút;
  thông báo ghi số bot đủ điều kiện và số bot đang đi; 0 bot nghĩa là chưa bot nào mặc cánh cấp 3 + đã chuyển sinh) và 4 dòng cực với nút **🛡 Bỏ miễn** (người vừa đoạt cực hết thời gian miễn khiêu chiến, ai cũng đánh được ngay; lệnh
  `pole_unshield {dir}`) và **Về thần thú** (hỏi lại trước khi làm). Các nút gọi đúng
  các lệnh dưới đây.
- Lệnh quản trị (cũng gọi được bằng `Net.admin` ở console trình duyệt khi đang đăng nhập tài khoản quản trị):
  - `poles` — xem 4 ghế (chủ cực, chuỗi, Linh Khí, chiếm đóng, Tiên nhân, Tranh Bá).
  - `pole_reset {dir: "dong" | "nam" | "tay" | "bac"}` — đưa ghế về thần thú (ghi Bia lý do "quản trị đưa về"; chủ cũ vẫn nhận lộc
    truyền thừa).
  - `tien_start` / `tien_end` — Tiên nhân xâm chiếm ngay / kết thúc ngay (cực chưa đẩy lùi bị chiếm đóng).
  - `tranh_ba_run` — chạy Tứ Cực Tranh Bá ngay (cần ≥ 2 cực có chủ).
  Mọi lệnh đổi trạng thái ghi vào nhật ký quản trị.
- Deploy: chạy `mix ecto.migrate` (bảng `pole_seats`, `pole_history`). Tiên nhân / Tranh Bá tự chạy theo lịch giờ Việt Nam; tắt
  ở môi trường thử bằng `config :hac_long, :poles, auto: false`. Bot khiêu chiến theo `poles.bot_every_min` (0 là tắt).

## Kiểu đánh chung (2026-11-29)
Chi tiết: DECISIONS "Kiểu đánh chung". Mặc định ở `priv/game_data/rules.json → fight_styles`.
- **Thẻ ⚔ Kiểu đánh chung** (Quản trị, chỉ quyền admin, ngay dưới thẻ Tứ Cực):
  - **Kiểu theo sự kiện**: mỗi sự kiện một ô chọn (chỉ hiện kiểu hợp lệ, kiểu mặc định ghi "(mặc định)"; sự kiện chỉ một kiểu
    ghi "(cố định)"). Cổ Long cố định kiểu Cổ Long; phòng sự kiện cố định kiểu phòng; Tiên Tôn, lính Tiên nhân, quái vàng,
    quái thường chọn được phòng / tổ đội / một mình.
  - **Thông số từng kiểu**: 8 ô số, mỗi ô ghi giá trị mặc định và giới hạn; ngoài giới hạn thì báo lỗi, không lưu.
  - **👑 Sức Tiên nhân (Tứ Cực)**: 6 ô hệ số máu / công / thủ cho lính Tiên nhân và Tiên Tôn (1 = như công thức, 0,1–20;
    vd Tiên Tôn máu 2 = gấp đôi máu). Nhân sau phần mạnh theo chuyển sinh người đánh.
  - **💪 Sức quái sự kiện**: bảng mỗi sự kiện một hàng, 3 ô Máu × / Công × / Thủ × (1 = như công thức, 0,1–20; ô đã đổi
    viền vàng, rê chuột xem mặc định): Quảng Trường Quỷ, Lâu Đài Máu, Kalima (quái thường + trùm), Hỗn Chiến Thành, Công
    Thành Chiến (Vương Miện), Chiến trường bang (Linh Thạch), Cổ Long, Golden Invasion (quái vàng), Xâm lăng (Rồng Đỏ, Phù
    Thủy Trắng). Nhân sau phần mạnh theo chuyển sinh. Con quái phòng sự kiện đang bị đánh giữ máu chung cũ; Cổ Long nhân máu
    lúc xuất hiện lần sau. Vd Lâu Đài Máu quá dễ: Máu 2, Công 1,5.
  - **💾 Lưu** (lệnh `fight_styles_set {events, params}`) / **↺ Về mặc định** (`fight_styles_set {reset: true}`, hỏi lại).
    Có hiệu lực với trận mở sau khi lưu; trận đang đánh giữ số cũ. Trạng thái lưu trong nhật ký quản trị (op
    `fight_styles_state`), giữ qua khởi động lại. Xem nhanh: lệnh `fight_styles`.
- Lưu ý: thông số "Phòng sự kiện" áp cho cả phòng Quảng Trường Quỷ / Lâu Đài Máu / Kalima lẫn quái đặt kiểu phòng trên bản
  đồ (Tiên Tôn).
- **💪 Mượn sức hình nhân** (trong thẻ ✦ Tứ Cực): xem ai đang dùng sức hình nhân lúc Tiên nhân, ⚠ ca bất thường; trả sức từng
  người / ca bất thường / tất cả (cả khi đang trận). Database luôn lưu nhân vật thật nên trả sức không mất gì.

## Bot chat (2026-12-04)
- Quản trị → khung Bot → **Tắt bot chat / Bật bot chat**: bot không nói trên kênh chat và trong sòng bài (bot vẫn chạy). Giữ
  qua khởi động lại.

