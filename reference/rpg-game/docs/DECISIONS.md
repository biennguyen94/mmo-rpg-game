# Quyết định nhỏ đã tự chốt — Hắc Long

> Những điều anh không nói tới mà em phải chọn khi làm, kèm lý do. Quyết định ảnh hưởng cân bằng / dữ liệu lưu / giao thức
> thì **không** tự chốt mà ghi vào `OPEN_QUESTIONS.md` để hỏi. Anh thấy chỗ nào không hợp thì báo, em đổi lại.
>
> Mỗi dòng: ngày · phase / đợt · quyết định · lý do.

## Phase 1 — Nền dữ liệu và cấu hình (2026-10-04)

| # | Quyết định | Lý do |
|---|---|---|
| P1-1 | Tách dữ liệu thành 12 file `priv/game_data/*.json`; mỗi file vẫn là object các **khóa lớn cũ** (`CLASSES`, `ZONES`…), không đổi tên khóa. `BOSS_DROPS` đi cùng `zones.json`, `JEWELS` cùng `upgrade.json`. | Sửa ít nhất có thể; client và code đọc khóa như cũ; nhóm theo chỗ dùng. |
| P1-2 | Hai file trùng khóa lớn → lỗi biên dịch (không ghi đè). | Tránh sửa nhầm một bản mà bản kia thắng âm thầm. |
| P1-3 | `RULES` nạp **lúc biên dịch** như mọi dữ liệu khác (không đọc lúc chạy). | Giữ kiểu Hắc Long (dữ liệu là hằng số biên dịch, nhanh); đổi số thì build lại như sửa đồ / quái. |
| P1-4 | Khóa trong `rules.json` viết `snake_case` (như `double_from`, `chest_chance` có sẵn); client nhận một số ở `GAME_DATA.RULES` kiểu `camelCase` như trước. | Thống nhất với dữ liệu server có sẵn, không đổi tên khóa client đang dùng. |
| P1-5 | Số chuyển sang `RULES` giữ **đúng giá trị và thứ tự phép tính** (vd `xp / 3` vẫn là chia 3 — `xp_div`, không đổi thành nhân 0,333). | Simulator cùng seed phải giống hệt trước / sau (đã kiểm: giống hệt). |
| P1-6 | Thông số của kỹ năng nằm ở `RULES.skill_effects` theo **kiểu tác dụng** (`cleave`, `holy`…), không nằm ở từng kỹ năng trong `classes.json`. | Nhiều kỹ năng dùng chung một kiểu tác dụng (`fire_ball`, `stun_bash`); sửa một chỗ. Câu thông báo trong trận (`+40%`…) tính từ số này. |
| P1-7 | **Để lại trong code** (không phải số cân bằng): thời gian (`@flush_ms`, `@hold_ms`, câu cá chờ / cửa sổ giật), giới hạn tần suất lệnh, kích thước tháp 13×11, độ dài tên 2–16 / bang 3–20 / chat 120, số dòng nhật ký, giới hạn quản trị, giới hạn chống lạm dụng của giao dịch (8 dòng, 10 triệu vàng), bạn bè (50), hộp thư (50). | Là giới hạn kỹ thuật / an toàn, không phải luật chơi; để trong code tránh sửa nhầm làm hỏng server. |
| P1-8 | **Để lại trong code, chuyển sau nếu cần:** danh sách thành tựu (`achievements.ex`), các bước hướng dẫn (`tutorial.ex`, chỉ quà đã sang `RULES.tutorial`), trùm thế giới (`world_boss.ex`). | Là nội dung có cấu trúc riêng (điều kiện là atom / hàm), chuyển sang JSON cần thêm bước dịch; chưa có nhu cầu chỉnh. |
| P1-9 | Kiểm dữ liệu (J2) chạy trong `Data` và `Maps` lúc biên dịch; lỗi gom hết rồi báo một lần, mỗi dòng có tên file + id. Danh sách `role` NPC và kỹ năng thú hợp lệ nằm trong `DataCheck` (code xử lý chúng ở đó). | Gõ nhầm id không lọt ra lúc chơi; thấy mọi lỗi một lượt thay vì sửa từng cái. |
| P1-10 | Từ cấm (B9): hai danh sách. `banned_words` khớp **nguyên từ** (sau bỏ dấu, chữ thường; số / ký hiệu là chỗ ngắt từ) để từ ngắn như `gm`, `dm`, `lon` không chặn nhầm "Thiên **Lon**g". `banned_parts` khớp **một phần** tên viết liền (có đổi `4dm1n` → `admin`), chỉ để từ dài, không lẫn. Bỏ `cac` khỏi danh sách vì trùng chữ "các". | Chặn được cách lách thường gặp mà ít chặn nhầm tên tiếng Việt. Anh sửa danh sách ở `rules.json` → `RULES.names`. |
| P1-11 | Từ cấm áp dụng cho tên nhân vật **mới**, tên và ký hiệu bang **mới**; tên đã có không bị đổi. | Đổi tên người đang chơi là việc của quản trị (chưa có công cụ đổi tên). |
| P1-12 | Vị trí lưu hỏng (B11): coi là hỏng khi bản đồ không còn, ô không đi được, **hoặc** bị bít cả bốn phía. Về **điểm vào của chính bản đồ đó** (cạnh đá dịch chuyển; không có thì chỗ đứng khi qua cổng vào), không được thì về Nhà. | Sau khi sửa bản đồ, người chơi vẫn ở vùng của mình thay vì bị đá về Nhà. |
| P1-13 | `mix hac_long.simulate` thêm `--seed`; tên bot lấy từ số ngẫu nhiên có seed (trước dùng `System.unique_integer`, làm việc hằng ngày đổi theo lần chạy). | Cần kết quả lặp lại được để so trước / sau khi đổi số. |

## Phase 2 — Lưới an toàn test (2026-10-04)

| # | Quyết định | Lý do |
|---|---|---|
| P2-1 | Hook test `window.__hl` chỉ bật khi mở trang với `?test=1`; chỉ đọc trạng thái và gọi đúng các thao tác người chơi vẫn làm (đi tới ô, gửi lệnh). | Không mở quyền mới; server vẫn kiểm mọi lệnh. Người chơi thường không thấy gì khác. |
| P2-2 | E2E dùng tài khoản quản trị `e2e_admin` (do `scripts/e2e_seed.exs` tạo) để tặng vàng / đồ / cấp cho nhân vật test qua lệnh quản trị thật, thay vì sửa database. | Đi đúng đường người vận hành dùng (có nhật ký ADMIN), kịch bản ngắn mà vẫn qua server thật. |
| P2-3 | Mỗi người chơi test gửi `X-Forwarded-For` ngẫu nhiên; server e2e chạy với `TRUSTED_PROXIES=127.0.0.1`. | Không phải nới giới hạn đăng ký 5 tài khoản / giờ / IP trong code. |
| P2-4 | Soak viết bằng WebSocket thô (giao thức Phoenix v2) trong Node, không cần trình duyệt hay thư viện ngoài; tìm đường dùng chung `logic.js` với client. | Chạy được 30–100 bot trên một máy, không phụ thuộc gói npm. |
| P2-5 | Ngưỡng soak đạt: không lỗi giao thức / quá giờ / mất kết nối, p95 < 150 ms (`SOAK_P95_MS`), có trận đánh; sau đó `mix hac_long.audit` sạch. | Theo `INTEGRATION_PLAN §5.3`. |
| P2-6 | CI: workflow riêng `hac-long-e2e.yml`, chỉ chạy khi sửa `reference/rpg-game/**`; tự chạy soak ngắn 10 bot / 2 phút, soak 30 bot / 10 phút chạy tay (Run workflow). | Câu 5-A / 5-B; giữ CI nhanh. |
| P2-7 | Hàm thuần của client (tìm đường, hình theo cấp, tỉ lệ máy ghép, cấp thú, gom lệnh cộng điểm) chuyển sang `priv/static/js/logic.js` (`window.HLLogic`), `ui.js` / `map.js` gọi lại; test `node --test test/js/*.test.mjs`. | Test được không cần trình duyệt; giữ JS thuần như cũ (không thêm bước build). |
| P2-8 | Ảnh trong tài liệu: `HL_SHOTS_DOCS=1 node e2e/run.mjs` chép 7 ảnh chọn lọc sang `docs/screenshots/e2e-*.png`. Ảnh cũ chụp tay giữ nguyên. | Ảnh luôn đúng giao diện hiện tại khi chạy lại e2e. |
| P2-9 | Giá thuần phục thú (`RULES.pets.tame_price*`) gửi cho client; mô tả việc hằng ngày sửa thành 4 việc (code tạo 4 việc từ trước, moduledoc ghi nhầm 3). | e2e bắt được chỗ lệch. |

## Phase 3 — Công thức chiến đấu (2026-10-04)

| # | Quyết định | Lý do |
|---|---|---|
| P3-1 | Hệ số kỹ năng / chí mạng / % cánh nhân **trước** bước trừ thủ (trước đây nhân sau). | Đúng thứ tự A1 của MU; đòn mạnh ít bị thủ "ăn" hơn. Simulator cho thấy không đổi cân bằng (thủ quái thấp). |
| P3-2 | Hệ số DR của quái `monster_dr = 0,8` × cấp (không chỉnh thêm). | Trúng quái cùng cấp 91–95 %, simulator lệch ≤ 2,7 % nên không cần bù. |
| P3-3 | Trượt quyết định bằng `Rng.uniform() < 1 − tỉ lệ trúng` (số ngẫu nhiên lớn = trúng). | Giữ cách test cũ: dãy số 0,99 là "đòn tốt". |
| P3-4 | `dodge` của quái giữ trong dữ liệu quái nhưng chỉ còn dùng ở đấu trường (né của bản sao người chơi). | Người đánh quái giờ theo tỉ lệ trúng (3-A). |

## Phase 4 — Ngọc, ép, kho (2026-10-04)

| # | Quyết định | Lý do |
|---|---|---|
| P4-1 | Đồ hiếm cất tủ vẫn nằm trong `gear` của nhân vật với cờ `stored`; đồ thường cất ở cột mới `characters.storage`. | Nhật ký đồ hiếm, đối soát trùng `uid` không phải đổi; cất / lấy không phải "ra / vào" nhân vật. |
| P4-2 | Ép (+N, Ngọc Sinh Mệnh) đồ thường **trong túi** tách một món ra thành bản riêng, nên cần một chỗ trống trong túi đồ hiếm (20). | Cấp ép / dòng tùy chọn lưu theo bản riêng như đồ đang mặc (Đợt 3, C10). |
| P4-3 | Ngọc Sinh Mệnh thất bại khi món chưa có dòng nào: chỉ mất ngọc. Ép được cả đồ đang khóa. | Đúng đề xuất §12.1; khóa chỉ chặn bán / vứt / giao dịch / máy ghép. |
| P4-4 | Nút "Ép" trong tooltip chỉ **chọn món** cho thẻ "Ép đồ" (không ép ngay); ở xa Thợ Rèn thì báo mang tới, món đã chọn giữ đến khi tới. | Ép có thể vỡ đồ: luôn thấy giá, tỉ lệ, rủi ro trước khi bấm. |
| P4-5 | Vứt một món: hộp xác nhận; nhiều món: hỏi số lượng (mặc định cả chồng). Đồ đang cất không vứt được (lấy ra trước). | Không có tách chồng (4-E) nên chọn số ngay khi vứt. |
| P4-6 | Bot simulator không dùng Ngọc Sinh Mệnh. | Giữ so sánh trước / sau; ngọc chỉ +4 / dòng, ít ảnh hưởng. |
| P4-7 | Kết quả lệnh `upgrade` / `life` kèm `uid` món vừa ép. | Client giữ món đang chọn khi đồ thường vừa được tách thành bản riêng. |

## Phase 5 — Xã hội, xếp hạng, PK cược vàng (2026-10-04)

| # | Quyết định | Lý do |
|---|---|---|
| P5-1 | Trận cược: người mời đánh trước; hết 30 lượt thì so **% máu còn**, bằng nhau là hòa (không ai mất vàng). Không đổi điểm Elo. | Luật rõ, kết quả lặp lại được khi test; Elo chỉ cho đấu trường thường. |
| P5-2 | Cược và đấu trường dùng chung bản sao `Arena.opponent/2` (cánh gộp vào máu / công). | Một chỗ tính sức mạnh PvP. |
| P5-3 | "Online" = Session còn chạy (như tổ đội, giao dịch, bạn bè hiện có); danh sách online của quản trị thì chỉ tính người còn mở tab. | Giữ cách hiện có; quản trị cần biết ai thật sự đang chơi. |
| P5-4 | Nhường bang chủ khi bang đã đủ 2 phó và người nhận là thành viên thường: bang chủ cũ thành **thành viên**. | Không vượt giới hạn phó bang. |
| P5-5 | Chiến bang chỉ tính trận **người thách đấu thắng** (không tính khi bản sao thắng). Tuyên chiến bằng ký hiệu bang. | Điểm do người chơi tự đánh; ký hiệu ngắn, dễ gõ. |
| P5-6 | Bảng xếp hạng: cache 60 s cho mọi bảng (cả bảng cũ), top 10 bảng cũ giữ nguyên; `me` (hạng chung) giữ cho client cũ, thêm `me_rank`. | Lợi nhất khi đông người; không phá client đang mở. |
| P5-7 | Lời mời tổ đội hết hạn mà tổ đội chỉ có người mời (lập lúc mời) và không còn lời mời nào: tổ đội tan. | Không để tổ đội một người treo mãi. |
| P5-8 | Giao dịch: "đi xa" kiểm lúc mời và lúc chốt (cùng bản đồ, ≤ 8 ô); không theo dõi từng bước đi. Đổi bản đồ / vào trận thì hủy ngay. | Đủ chặn giao dịch từ xa mà không tốn công theo dõi vị trí. |
| P5-9 | "Xóa thư đã đọc" chỉ xóa thư đã mở (đã nhận quà); thư chưa mở không xóa được. | Không lỡ tay mất quà. |

## Phase 8 — Giao diện, hướng dẫn người chơi (2026-10-04)

| # | Quyết định | Lý do |
|---|---|---|
| P8-1 | Thông báo (L2) chỉ lưu ở **trình duyệt** (`localStorage` theo tài khoản, 50 tin), không thêm bảng database / giao thức. | Không đụng schema / protocol; mất tin cũ khi đổi máy là chấp nhận được (tin quan trọng đã có ở Hộp thư). |
| P8-2 | Tin giữ lại: lên cấp, ép thất bại hoặc thành công từ +7, ghép (máy Hỗn Nguyên), thư mới, lời mời (tổ đội, giao dịch, cược), kết quả cược, tin hệ thống gửi riêng. Tin vặt ("Đã gửi lời mời") không lưu. | Bảng gọn, chỉ những gì người chơi muốn xem lại. |
| P8-3 | Hiệu ứng lớn (M11) chỉ bằng CSS (không canvas, không ảnh mới); "giảm chuyển động" thì chỉ hiện rồi mờ đi. | Nhẹ, không cần asset. |
| P8-4 | `USER_GUIDE.md` dùng ảnh e2e có sẵn (thêm `e2e-pk.png`, `e2e-wardrobe.png`; `run.mjs` chép lại khi `HL_SHOTS_DOCS=1`). | Ảnh luôn khớp giao diện hiện tại. |

## Phase 7 — Golden Invasion (2026-10-04)

| # | Quyết định | Lý do |
|---|---|---|
| P7-1 | Quái vàng ở bản đồ đầu mỗi vùng (6 bản đồ × 4 con), loài ngẫu nhiên của vùng; số trong `RULES.invasion.maps`. | Ai cũng có chỗ đánh hợp cấp; anh đổi bản đồ / số lượng trong data. |
| P7-2 | Quái vàng mạnh ×1,5 (như quái Bóng Đêm), trùm vàng giữ sức trùm vùng; thưởng ×5 không đổi sức mạnh. | Thưởng lớn thì phải khó hơn một chút, nhưng người cùng cấp vẫn đánh được. |
| P7-3 | Hết giờ: quái vàng chưa ai đánh biến mất, trận đang đánh thì đánh nốt (vẫn nhận thưởng). | Không cắt ngang trận của người chơi. |
| P7-4 | Bản đồ nào hết chỗ trống để thả quái thì coi như xong; mọi bản đồ xong (đã hạ trùm vàng) thì kết thúc sớm. | Không kẹt sự kiện. |
| P7-5 | Trạng thái sự kiện không lưu database; server khởi động lại thì đợt đang chạy mất, đợi lịch tiếp theo. | Sự kiện ngắn (15 phút); không thêm bảng. |

## Phase 9 — Menu, chat trong bản đồ, màn vừa khít (2026-10-04)

| # | Quyết định | Lý do |
|---|---|---|
| P9-1 | Menu tách tab Khác thành: Nhiệm vụ, Hành trình (hồi máu, hành trình trùm, trùm thế giới sắp tới), Đấu trường, Xếp hạng, Bang hội, Thành tựu, Thú cưng, Kỹ năng, Sổ quái, Cài đặt (+ Quản trị cho admin). Dùng lại đúng nội dung cũ. | Không mất tính năng nào, ít rủi ro. |
| P9-2 | Nút 🗺 trên dock tạm hiện thông báo "sắp có"; bảng chọn bản đồ làm ở Phase 10 cùng 20 bản đồ mới. Phím M giữ "về bản đồ" tới Phase 10. | Đúng thứ tự anh chốt (9-E). |
| P9-3 | Nút 💬 hiện cả trên máy tính (cùng chỗ góc dưới phải); máy tính có thêm Enter / Esc. Trong trận đánh không hiện khung chat (màn trận đánh riêng). | Một cách dùng cho mọi máy; trận đánh cần chỗ cho nút hành động. |
| P9-4 | Hộp thoại trên bản đồ (thông tin người chơi, lời mời…) nằm trên khung chat. | e2e phát hiện khung chat đang mở che nút trong hộp thoại. |

## Phase 10 — Hai ngôn ngữ (2026-10-04)

| # | Quyết định | Lý do |
|---|---|---|
| P10-1 | Dịch trên trình duyệt bằng từ điển mẫu câu (`i18n.js` + `en.json`) thay vì gắn khóa vào từng câu trong code / server. | Anh muốn làm cả A + B + C nhưng ít credit: một cơ chế phủ giao diện, dữ liệu game và tin server; không đổi giao thức / schema. |
| P10-2 | Ngôn ngữ lưu ở trình duyệt, không lưu theo tài khoản. | Không thêm cột database; đổi máy thì chọn lại một lần. |
| P10-3 | Bản dịch đầu do máy dịch theo bảng thuật ngữ (Kiếm Sĩ = Dark Knight, Ngọc Ước Nguyện = Jewel of Bless…), kiểm tự động giữ đúng {n}. | Nhanh; anh / người chơi góp ý thì sửa thẳng `en.json`. |

## Phase 11 (2026-10-09)
- **P11-1** Sáng / Tối / Tự động chỉ đổi độ tối khi vẽ bản đồ (lưu `hl-theme` ở trình duyệt); luật ngày đêm (quái hiếm ban đêm) vẫn theo giờ server, biểu tượng giờ trên bản đồ vẫn là giờ thật.
- **P11-2** Chat ở góc bản đồ: mỗi tin hiện 5 giây kể từ lúc tới; lịch sử nạp lúc vào game không hiện ở góc (bấm 💬 để xem). `/d` chỉ xóa trên máy mình.
- **P11-3** Gặp trùm: client luôn gửi `move` kèm `confirm: true` nên vào trận ngay; server giữ nguyên giao thức (`confirm: "boss"` vẫn có cho client cũ).
- **P11-4** Quà cho mọi người kèm trang bị: khóa `items` `"gear:<mẫu>:<độ hiếm>:<+N>"` trong thư (không đổi schema `mails`); độ hiếm 0 = đồ thường, 1..3 = đồ hiếm chỉ số `1 + cấp/6` cho 1..3 chỉ số đầu (như lệnh `give_gear` không nhập chỉ số); mỗi thư tối đa 100 món mỗi loại; túi đồ hiếm không đủ chỗ thì không mở được thư (không tự bán).
- **P11-5** Bỏ form "Gửi quà" riêng ở thẻ tra cứu người chơi (trùng Chỉnh nhân vật); lệnh `gift` với `uid` trên server vẫn giữ.

## Phase 12 (2026-10-09) — MP
- **P12-1** MP kỹ năng: `mp` gốc ở `classes.json` (kỹ năng mạnh / mở muộn gốc cao hơn, đã phản ánh sát thương) × (1 + `RULES.combat.skill_mp_per_level` (0.04) × (cấp − 1)). Không thêm cấp kỹ năng (game chưa có).
- **P12-2** Hồi MP mỗi lượt: `mp_regen` (0.03) × MP tối đa + `mp_regen_ene` (0.1) × Năng lượng (cả đồ cộng), tối thiểu 1 (câu 12-A).
- **P12-3** Bình máu `heal` → `heal_pct` 0.2 / 0.4 / 0.7; thêm `mana_s/m/l` (`mana_pct` cùng mức), slot `potion`, Bà Lang bán. Giá mua bình × (1 + `RULES.shop.potion_price_per_level` (0.1) × (cấp − 1)); giá bán lại theo giá gốc (không lời khi mua rồi bán).
- **P12-4** Trong trận thêm lệnh `mana` (như `potion`, mất một lượt, chọn bình nhỏ nhất đủ đầy). Phím Q vẫn chỉ uống bình máu.

## Phase 13 (2026-10-09) — người chơi và quái trên bản đồ
- **P13-1** Máu quái: Session gửi `MapServer.hp/3` (phần trăm) sau mỗi lệnh khi đang đánh quái của bản đồ chung; snapshot có `hp` (100 khi chưa ai đánh), nhả quái thì về 100. Tần suất theo lượt đánh (không thêm luồng riêng), gộp vào lần phát bản đồ ~20 lần/giây sẵn có.
- **P13-2** Không vẽ người khác (cả thú cưng, bong bóng chat của họ) trên bản đồ; `playerAt` luôn null. Dock thêm **👫 Quanh đây** (số đỏ = số người khác cùng bản đồ) → danh sách → hồ sơ.
- **P13-3** Hồ sơ dùng lại lệnh `inspect` (thêm `me`, `profile`, `HacLong.Profile`): mình và người khác cùng bố cục; người khác có nút hành động (tổ đội, thăm nhà, giao dịch, kết bạn, thách đấu, cược đấu, chặn chat). "Lần cuối online" = lần ghi nhân vật gần nhất (`characters.updated_at`). Vàng người khác hiện như ảnh mẫu.
- **P13-4** Tab Nhân vật: chỉ số hiện `+N` từ đồ hiếm; tấn công / phòng thủ / máu hiện `+N%` từ thú cưng + món ăn (`view.extra`).

## Phase 14 (2026-10-09) — Thư viện
- **P14-1** `HacLong.Library` sinh danh sách bản đồ (bỏ Nhà riêng), quái (cả trùm vùng; chỉ số theo `Engine.make_monster/2`, vàng lấy trung bình không may rủi), vật phẩm (nguồn: NPC bán, pha chế / nấu, thưởng nhiệm vụ, trùm rơi, bình quái rơi theo `RULES.loot.potions`, ngọc theo `JEWELS`, thu thập) từ dữ liệu game, giữ trong `:persistent_term`, gửi một lần trong `GAME_DATA.LIBRARY`.
- **P14-2** Tìm theo tên không cần dấu (`HLLogic.fold`), cả tên đã dịch khi chơi tiếng Anh; gõ chỉ vẽ lại phần kết quả. Tên trong chi tiết là liên kết sang mục tương ứng. Đồ hiếm chỉ số ngẫu nhiên không liệt kê riêng (là biến thể của vũ khí / giáp / khiên).

## Phase 15a (2026-10-09) — 50 bản đồ phụ, chọn bản đồ
- **P15a-1** Anh yêu cầu **50** bản đồ (thay 20 trong 9-B). 10 nhóm chủ đề × 5 bản đồ (`side_01`…`side_50`), bản đồ i có quái cấp i, i+1, i+2 (52 loài trong `priv/game_data/side.json`, chỉ số theo `RULES.monster` như vùng cũ). Không trùm, không khóa theo vùng, không liên quan Hắc Long.
- **P15a-2** Cổng: trong nhóm nối tiếp trái ↔ phải; bản đồ đầu nhóm có cổng (ô `O`, mép phải) từ một bản đồ có sẵn gần cấp: Rừng Mê 1, Rừng Mê 2, Trại Goblin 1, 2, Nghĩa Địa Cổ 2, Núi Khổng Lồ 1, 2, Đầm Lầy Rồng 2, Hang Hắc Long 1, 2. Bản đồ sinh bằng `scripts/gen_side_maps.py` (hạt giống cố định; ô không tới được từ cổng bị lấp).
- **P15a-3** Hình 52 loài quái lấy từ Dungeon Crawl Stone Soup tiles (CC0, `github.com/crawl/tiles`, bản Nov-2015) bằng `scripts/side_monsters.py`, ghi `CREDITS.md`. Nền ô / trận dùng lại hình vùng cũ (`theme`).
- **P15a-4** Chọn bản đồ (phím **M**, nút dock **Chọn map**): mọi bản đồ (trừ Tháp) xếp theo cấp quái thấp nhất; giá `RULES.travel` = 20 + 4 × cấp (Làng, Nhà miễn phí; Tế Đàn không quái = 20). Tới được: Làng, Nhà, bản đồ vùng đã mở, bản đồ phụ đã đi qua cổng (`characters.visited`, migration mới). Nhật ký vàng lý do `TRAVEL`. Đá dịch chuyển giữ nguyên.
- **P15a-5** Trận ở bản đồ phụ: `battle.zone = nil`, `battle.place` / `battle.theme` cho nền; không tính vào việc hằng ngày "hạ N quái ở vùng X". Golden Invasion không vào bản đồ phụ.

## Phase 16 (2026-10-09) — người chơi AI
- **P16-1** 20 bot (`RULES.bots.count`; biến môi trường `HL_BOTS` đổi số, `0` là tắt; test luôn tắt). Mỗi bot là tài khoản thật `bot_01`… với `users.role = "bot"` (migration nới ràng buộc `users_role`), mật khẩu ngẫu nhiên, nhân vật thật trong database. Lớp xoay vòng Kiếm Sĩ / Phù Thủy / Tiên Nữ / Đấu Sĩ; tên tiếng Việt (trùng tên người thật thì thêm số).
- **P16-2** `HacLong.Bots.Bot` gắn vào `Session` như một tab đang mở và gửi lệnh qua `Session.command/2` → cùng luật, cùng giới hạn tốc độ, cùng lưu database / nhật ký vàng như người thật. Quyết định trong `HacLong.Bots.Brain` (hàm thuần, có test): đánh (kỹ năng mạnh nhất, máu < 35 % uống bình, thiếu MP uống mana), cộng điểm vào chỉ số chính, mặc đồ rơi tốt hơn, máu < 45 % uống bình hoặc về Nhà uống giếng, chọn bản đồ hợp cấp (cấp quái cao nhất ≤ cấp + 1; mỗi bot chọn một trong 3 bản đồ tốt nhất để không dồn một chỗ), dịch chuyển nếu đủ gấp đôi giá, không thì đi bộ qua cổng theo đường ngắn nhất (mở dần bản đồ phụ), săn quái gần nhất.
- **P16-3** Không đánh dấu là bot. Không lên bảng xếp hạng và không chiếm hạng người thật (`Leaderboard` bỏ `role = "bot"`). Giao dịch với bot bị từ chối ("Người này không nhận giao dịch."). Lời mời cược đấu: bot từ chối sau vài giây. Thách đấu (đấu trường, PK với bản sao) đánh được bot như người thường.
- **P16-5** Đủ cấp (cấp trùm + 1) thì bot vào phòng trùm vùng chưa hạ để mở vùng mới (nên lên tiếp được các nhóm bản đồ phụ có cổng trong vùng sau).
- **P16-4** Khoảng 4 phút mỗi bot nói một câu ngắn trong kênh thế giới (danh sách câu cố định). Bot không mua đồ ở NPC, không làm nhiệm vụ / việc hằng ngày, không vào tháp (để sau nếu cần).

## Cân bằng đầu game (2026-10-09)
- **B-1** Máu quái `RULES.monster.hp.base` 20 → **170**: trước đó nhân vật mới (đánh 70–110) hạ quái cấp 1–5 một đòn ở cả 4 lớp. Giờ quái cùng cấp cần ~2–3 đòn ở cấp 1–10 (chưa tính vũ khí), tăng dần ~3–7 đòn ở cấp 30–50 tùy lớp. Trùm vùng cũng trâu hơn tương ứng (Sói Xám 474 → 834 máu). Mô phỏng 4 lớp × 5 lượt: vẫn thắng Hắc Long 5/5, số trận (~390) và số lần chết gần như không đổi. Kinh nghiệm / vàng mỗi quái không đổi.
- **B-2** (theo yêu cầu) Thách đấu ở đấu trường: **gục ngã tính như chết thường** — mất `death_gold_loss` vàng, tăng số lần chết, máu còn `death_hp`, về Nhà. Bỏ chạy vẫn tính thua điểm Elo nhưng không mất vàng / máu như trước trận.
- **B-3** Sửa lỗi: quái bản đồ phụ trên bản đồ luôn hiện "cấp 1" vì client chỉ tra cấp quái vùng; giờ tra thêm `LIBRARY.monsters`.

## Đồ sát thay PK cược vàng (2026-10-10, theo yêu cầu)
- **P18-1** PK kiểu đồ sát: không cần bên kia đồng ý. Bấm **🗡 Đồ sát** trong hồ sơ / bảng người chơi → cả hai vào trận ngay (`HacLong.Slay`, kênh `slay`). Đối thủ hiện như quái là bản sao chỉ số, máu là máu thật (không quy đổi cánh như đấu trường).
- **P18-2** Luân phiên lượt, người tấn công đi trước, mỗi lượt `RULES.slay.turn_s` = 10 giây; quá giờ server đánh thường thay. Đánh thay thất bại `RULES.slay.max_timeouts` = 3 lần liền (Session không chạy) thì người đó thua. Engine chạy ở chế độ `live` (đối thủ không tự đánh trả; độc / choáng không tác dụng chéo giữa hai người).
- **P18-3** Điều kiện: cả hai online, cùng bản đồ chung (không phải tháp), ngoài vùng an toàn `RULES.slay.safe_maps` (Làng, Nhà), cả hai từ cấp `RULES.slay.min_level` = 10, không ai đang đánh. Bot bị đánh được như người (đánh thay khi hết giờ).
- **P18-4** Hết máu hoặc **bỏ chạy** = gục ngã như chết thường (mất `death_gold_loss` vàng, máu còn `death_hp`, về Nhà, +1 lần chết). Số vàng mất chuyển cho người thắng. Chốt trận giữ cả hai Session rồi ghi hai nhân vật + một dòng `pk_matches` (a = người tấn công, `wager` = vàng chuyển) trong một transaction, nhật ký vàng lý do `SLAY`.
- **P18-5** PK cược vàng cũ: mời cược qua kênh trả lỗi (đã thay); lịch sử `pk_matches` và số thắng/thua trong hồ sơ dùng chung cho đồ sát. Thách đấu đấu trường giữ nguyên.

## Đồ sát: chống lạm dụng (2026-10-10, theo yêu cầu)
- **P19-1** Người vừa gục trong đồ sát được **bảo vệ** `RULES.slay.protect_s` = 120 giây (không bị đồ sát). Tự đi đồ sát người khác thì mất bảo vệ ngay.
- **P19-2** Một người đồ sát cùng một người tối đa `RULES.slay.per_target_hour` = 3 lần trong 60 phút gần nhất (tính lúc mở trận, kể cả trận thua / bỏ chạy). Chống "nuôi" vàng bằng nick phụ.
- **P19-3** **Tên đỏ:** người tấn công thắng một người không tên đỏ thì đỏ tên `RULES.slay.red_s` = 30 phút, cộng dồn mỗi lần. Người tên đỏ gục trong đồ sát mất vàng gấp `RULES.slay.red_gold_mult` = 2 lần (20%), toàn bộ về tay người thắng. Hạ người tên đỏ, hoặc người bị đánh thắng lại, thì không bị đỏ tên. Tên đỏ hiện màu đỏ đậm trong Quanh đây và hồ sơ (kèm số phút còn lại); hồ sơ cũng hiện thời gian bảo vệ.
- **P19-4** Mỗi trận xong báo kênh thế giới: "X đã hạ Y ở <bản đồ>." hoặc "Y bỏ chạy khỏi X ở <bản đồ>."
- **P19-5** Bảo vệ / tên đỏ / số lần đánh giữ trong bộ nhớ (`HacLong.Slay`, bảng ETS `:slay_marks`), khởi động lại server thì xóa. Chấp nhận vì thời hạn ngắn (≤ 30 phút); cần bền hơn thì thêm cột vào `characters`.
- **P19-6** Đồng hồ lượt đồ sát: server gửi số mili giây còn lại (`view.slayLeft`, tính lúc gửi), client cộng vào đồng hồ máy mình nên máy lệch giờ vẫn đếm đúng. Bot đang đồ sát mà chưa tới lượt thì chờ (không gửi lệnh), hỏi lại mỗi ~1 giây; tới lượt thì đánh / uống bình như đánh quái.

## Phase 17 — Tiến Lên Miền Nam (2026-10-10, theo yêu cầu)
Nguồn: repo `biennguyen94/Tien-Len-Mien-Nam` @ `c1f3f07` (của anh, Elixir/Phoenix). Luật là `docs/RULES.md` T1–T26 của repo đó, giữ nguyên.
- **P17-1** Port gần nguyên văn, đổi namespace `TienLen` → `HacLong.TienLen` (`lib/hac_long/tien_len/`):
  - REUSE: `Card`, `Deck`, `Combination`, `Rules`, `InstantWin`, `Payout`, `Bot`, `Hint`, `Lobby`, `Commentary`, `BotTalk`, `Throws`, `Replay` cùng test của chúng.
  - ADAPT `Game`: `Enum.sum_by` → `map |> sum` (Elixir 1.17).
  - ADAPT `Room`: cược tối đa `RULES.tienlen.stake_max`; ván có bot vẫn ra kết quả để lưu xem lại.
  - ADAPT `RoomServer`: số phòng tối đa `RULES.tienlen.max_rooms`; module tiền / ghi ván cắm từ cấu hình `:tienlen_economy`, `:tienlen_recorder`; bỏ lì xì Tết; khớp `HacLong.RateLimit`.
  - REWRITE `Chat` (biểu cảm, câu nhanh, chuẩn hóa) và `Text` (lấy từ `TienLenWeb.Text`, "coin" → "vàng").
- **P17-2** Tiền là **vàng Hắc Long** (`HacLong.TienLen.Gold`, thay `TienLen.Economy`):
  - Cách trả giữ nguyên luật T20–T25: cược S, cần ≥ 10×S vàng để được chia bài (từ 2026-10-11: 2×S, `RULES.tienlen.min_balance_mult`); tiền hạng, chặt heo / chặt chồng, thối heo, tới trắng; thiếu vàng thì trả tối đa số đang có, chia theo tỉ lệ.
  - Mọi lần trả giữ Session của người liên quan (theo thứ tự id) rồi ghi nhân vật + khóa trả (`tienlen_settlements`) trong một transaction, nhật ký vàng lý do `TIENLEN`.
  - Ném đồ trừ vàng, lý do `TIENLEN_THROW`.
  - Không có thưởng ngày / cứu trợ / chuyển xu riêng.
- **P17-3** Bàn có bot thì cược = 0 (giữ B1 của repo gốc), nên không cày vàng từ bot. Khác repo gốc: ván có bot **vẫn được lưu** để xem lại (Hắc Long không có bảng xếp hạng Tiến Lên); chỉ người thật có tên trong `player_ids`.
- **P17-4** Không port: tài khoản, bảng xếp hạng Tiến Lên, nhiệm vụ / mùa giải, bạn bè / mời / chat sảnh / chat riêng (Hắc Long đã có), cửa hàng mặt bài, tướng xấu hổ, sự kiện Tết / Trung thu, trang quản trị riêng. Có thể thêm sau nếu anh muốn.
- **P17-5** Kênh: thêm sự kiện `tl` vào kênh `game` (`HacLongWeb.TienLenHandler`) thay các LiveView. Kênh là tiến trình được phòng theo dõi: đóng hết tab thì 20 giây sau bị loại khỏi ván (T15).

## Chọn bản đồ (2026-10-10, theo yêu cầu)
- **P15-T1** Bảng chọn bản đồ: **đủ cấp + đủ vàng** là đi được. Đủ cấp = cấp nhân vật ≥ cấp quái thấp nhất của bản đồ (`World.min_level/1`; bản đồ không có quái thì luôn được). Bỏ điều kiện "vùng đã mở" (bản đồ thường) và "đã đi qua cổng" (bản đồ phụ). Giá giữ nguyên `RULES.travel`. Tháp và bản đồ riêng vẫn không dịch chuyển tới được.
- **B-4** (theo yêu cầu, 2026-10-10) **Bỏ khóa vùng bằng trùm.** Vùng `zi` mở khi cấp nhân vật ≥ cấp quái thấp nhất của vùng (`Engine.zone_level/1`): cổng, đá dịch chuyển, chọn bản đồ, đánh quái, việc hằng ngày, nhiệm vụ, bot đều theo đó. Trùm thành thử thách có thưởng (`RULES.boss_rewards`):
  - hạ lần đầu: chắc chắn một món đồ Hiếm (75%) / Sử Thi (25%) **đúng lớp** cấp ≤ cấp trùm, cộng món rơi riêng cũ (Khiên Rồng, Bảo vật) nếu có;
  - thành tựu + danh hiệu "Diệt <trùm>" cho 5 trùm vùng (Hắc Long giữ "Kẻ Diệt Rồng");
  - lần đầu mỗi ngày hạ một trùm vùng: vùng 1–3 +1 Ngọc Ước Nguyện, vùng 4–6 +1 Ngọc Tâm Linh (ghi trong `daily.bosses`).
  - Mô phỏng 4 lớp × 5 lượt sau thay đổi: vẫn thắng 5/5, Hắc Long ở cấp ~35, số trận gần như cũ; ngọc thu được ~gấp đôi.
- **P17-6** Mời bạn vào bàn Tiến Lên: chỉ bạn bè (dùng tin riêng sẵn có), nội dung `🃏 Mời bạn vào bàn Tiến Lên [mã] · …`; client nhận ra `[mã]` để hiện nút Vào bàn (thông báo nổi + trong khung tin riêng). Tối đa 10 lời mời / phút.

## Bản tiếng Anh cho các phần mới (2026-10-10)
- **I-1** Dịch 347 câu mới (Tiến Lên, đồ sát, thưởng trùm, chọn bản đồ) và 50 tên bản đồ phụ vào `priv/static/i18n/en.json`. Tên trò chơi ở bản tiếng Anh viết "Tien Len" (không dấu).
- **I-2** `scripts/i18n_extract.py` coi `{a}` `{b}` `{n}` (chỗ trống câu bình luận Tiến Lên) là chỗ nội suy, đánh số `{0}`… như tên / số; `i18n.js` thử khớp mẫu dự phòng cho cả khối chữ trước khi tách câu (chỗ trống không được nuốt qua ranh giới câu), nên câu mẫu nhiều câu ("Ối dồi ôi! {0} vừa chặt…") dịch được.
- **I-3** Thông báo kênh thế giới khi đồ sát đổi thành "🗡 A đã đồ sát B ở X." (rõ nghĩa hơn "đã hạ", và đủ chữ cố định để khớp mẫu dịch).

## Phase 15b — Đồ từ Item.txt, M1 (2026-10-10, anh chốt)
- **I15b-1** Nguồn `afrokick/muonlinejs` (`tools/Item.txt`, `public/items`); anh bỏ qua license. Vẫn giữ CLAUDE.md §7 phần "không vào git / Docker": file và hình ở `assets_src/private/`, hình chép ra `priv/static/assets/mu_items/` (thư mục `items/` cũ là hình tự vẽ, vẫn trong git); CI `private-assets` kiểm cả đường dẫn Hắc Long.
- **I15b-2** Chọn theo bậc (114 món: vũ khí 7 bậc × 3 dòng lớp, khiên 3, bộ giáp 5 món × 6 bậc × 3 dòng lớp; Đấu Sĩ dùng chung đồ DK, không mũ). Yêu cầu chỉ số × 0,35; bậc 1 không đòi chỉ số.
- **I15b-3** Item.txt quyết định món gì (tên, hình, lớp, tỉ lệ), Hắc Long quyết định mạnh cỡ nào (đường cong công / thủ / giá cũ) để giữ cân bằng. Mọi hệ số trong `priv/game_data/item_pick.json`, giải thích từng khóa ở `docs/archive/ITEMS_PHASE15B.md` §3.
- **I15b-4** Lệnh tải thư mục hình tự động bị chặn trong môi trường cloud (clone repo ngoài) → hình chép tay vào `assets_src/private/item_icons/`.
- **I15b-5 (M2)** Đồ dựng ra ghi file riêng `items_mu.json` (`ITEMS_MU`), không sửa `items.json` / `shop.json` / bản đồ: `Data` gộp vào `ITEMS`, gắn `legacy` cho đồ cũ trong `ITEM_PICK.legacy`, tự thay đồ cũ trong cửa hàng và hàng Thợ Rèn. Đồ cũ vẫn còn định nghĩa (thư, chợ, Tủ Đồ cũ vẫn mở được) và được đổi khi nạp nhân vật.
- **I15b-6** Giá món trong bộ giáp chia theo tỉ lệ thủ (`piece_weight: "def"`): đủ bộ = giá giáp cũ cùng bậc, để giữ kinh tế (trọng số tay làm tổng bộ đắt gấp 3,4).
- **I15b-7** Đồ rơi từ quái hợp lớp người hạ (`RULES.loot.gear_own_class: true`) để tốc độ có đồ như trước; đổi `false` là kiểu MU (rơi đồ mọi lớp).
- **I15b-8** Yêu cầu chỉ số so với chỉ số gốc đã cộng điểm (không tính đồ), chỉ kiểm lúc mặc.
- **I15b-9 (M3)** Hình đồ lấy từ repo riêng của anh `biennguyen94/mmo-rpg-game-items` (`item_ref/items`), chỉ chép hình của đồ đang có trong game, cắt viền trong suốt bằng ImageMagick lúc `mix hac_long.icons`. Cánh, Thánh Kiếm, Khiên Vảy Rồng mượn hình MU qua `ITEM_PICK.refs` (đổi được).
- **I15c-1** Bậc 7–8: Kiếm Sĩ / Đấu Sĩ Hắc Long, Phượng Hoàng Đen; Phù Thủy Đại Linh Hồn, Hồn Bóng Tối; Tiên Nữ Thần Thánh, Linh Hồn Đỏ (bộ "bậc 2" của MU, dùng tên đẹp; số theo đường cong Hắc Long).
- **I15c-2** Nhẫn / dây chuyền: chỉ số cho tay (Item.txt nhóm 13 không có số dùng được), chỉ rơi, không bán.
- **I15c-3** Thưởng đủ bộ chỉ tính từ bậc 2 (`min_tier`), để bộ khởi đầu không cho thưởng sẵn.
- **I15c-4** Excellent chỉ cho đồ rơi từ quái và đồ trùm lần đầu; dòng lấy từ dòng Excellent MU nhưng rút gọn còn 7 dòng game tính được.
- **I15d-1** Kỹ năng trên vũ khí = chiêu +10 % sát thương (anh chốt, phương án a; không giảm hồi chiêu, không mở chiêu sớm).
- **I15d-2** May mắn trên giáp / trang sức chỉ cộng tỉ lệ ép ngọc, không cộng chí mạng (anh chốt, như MU).
- **I15d-3** May mắn / Kỹ năng chỉ có ở đồ rơi từ quái và đồ trùm lần đầu (như Excellent); tỉ lệ ép có May mắn tối đa 95 %.
- **I15e-1** Cánh cấp 3 dùng hình gốc 12/36–12/39 theo Item.txt bản afrokick (Đấu Sĩ lấy Wings of Hurricane vì bản này không có Wing of Ruin); số theo đường cong cánh cấp 1 → 2 (10 → 18 → 25 %).
- **I15e-2** Dòng cánh chỉ bốc khi ghép ở Máy Hỗn Nguyên (cánh tặng không có dòng, trừ khi quản trị ghi `wopt`); cánh cấp 2 cũ giữ nguyên, không bù dòng.
- **I15e-3** `ignore_def` áp lên phòng thủ đối thủ sau hệ số kỹ năng (`def_mult`), trước công thức sát thương.
- **I15f-1** Mục 4 (Máy Chaos): thêm Pha Excellent / Pha May mắn (biến đổi chính món đồ) thay vì đồ Chaos mới; thất bại mất món như mọi công thức của máy. Trái Cây hoãn vì cần đổi schema (OPEN_QUESTIONS 15f-A).
- **I15g-1** Bộ Thần (mục 6): không tạo bộ mới mà cho mọi bộ giáp sẵn có một bản Thần (rơi hiếm); thưởng theo số món Thần cùng bộ, cộng dồn với thưởng đủ bộ thường. Vũ khí / khiên / trang sức không có bản Thần.
- **I15h-1** Chợ (mục 7): chợ và giao dịch trực tiếp đã có từ trước nên mục này là sửa lỗi mất dòng đồ khi rao bán + lọc / sắp xếp ở client; không thêm đấu giá / đặt mua (sẽ đổi schema).
- **I15i-1** Báo cáo cân bằng (mục 8) tính thẳng từ dữ liệu (không đo trên server thật) + simulator; ghi vào `docs/BALANCE_REPORT.md`, chỉ nêu nhận xét, không tự đổi số gameplay.
- **E18-1** Quảng Trường Quỷ chạy như một chế độ của Tháp Vô Tận (bản đồ riêng, trạng thái trong cột `tower`) để không đổi schema; một người một lượt (không đánh chung), NPC dùng lại Người Gác Tháp.
- **E18-2** Mở lệch Golden Invasion 1 giờ (1h, 3h … 23h), 10 phút cho vào, lượt 5 phút; hết giờ được kiểm khi người chơi bước tiếp (không có hẹn giờ riêng mỗi lượt).
- **E18-3** Thưởng tính một lần lúc kết thúc theo điểm; lượt đủ ≈ giá vé về vàng, lãi là ngọc + món đồ khi qua hết đợt; kinh nghiệm ≈ 1 cấp / lượt đủ.
- **E18-4** Bảng xếp hạng ngày giữ trong bộ nhớ (không thêm bảng DB); thưởng top 3 gửi thư lúc 0h05.
- **E18-5** Lâu Đài Máu là một người một lượt (như Quảng Trường), ba bước quân canh → cổng → trùm; mở lệch 30 phút (0h30, 2h30 …) để không trùng Quảng Trường / Golden Invasion.
- **E18-6** Lượt thắng ≈ giá vé về vàng; lãi là Lông Vũ Kền Kền + 2 ngọc + kinh nghiệm. Không xong thì thưởng theo quân canh đã hạ, không có lông vũ.
- **E18-7** Cổng / trùm hiện ở ô trống gần cầu thang lên nhưng không trùng ô người chơi đang đứng (đứng sẵn trên ô quái thì không bước vào đánh được).

## Bot nghỉ sau khi gục (2026-10-11, anh chốt)

- **B-1** Bot gục (bị đồ sát, thua quái…) về Nhà rồi đứng nghỉ ngẫu nhiên 30–90 giây (`RULES.bots.rest_after_death_s`,
  anh chọn) mới đi luyện tiếp. Trước đây bot dịch chuyển về chỗ cũ chỉ sau ~4 giây nên trông như không chết. Người chơi
  thật không đổi gì (đồ sát người chơi đã về Nhà, rời bản đồ đúng). Bot nhận ra mình vừa gục qua số lần chết (`deaths`)
  tăng; khởi động lại server thì không nghỉ (chấp nhận).
- **B-2** Hình nhân vật: giáp bậc 7–8 và vũ khí bậc 8 (Rìu Lưỡi Liềm) chưa có hình đồ cũ cùng bậc nên trước đây nhân vật hiện
  không giáp / tay không. `ItemBuild.look/3` cho bậc cao hơn danh sách `ITEM_PICK.legacy` mượn món cũ bậc cao nhất (giáp tấm,
  rìu đôi). Mũ / quần / găng / giày vẫn chưa vẽ lên nhân vật (cần thêm hình CC0, chưa làm).
- **B-3** Hình gốc MU cho món dùng hằng ngày (`ITEM_PICK.refs`): bình máu 14/1–3, bình mana 14/4–6, Ngọc Ước Nguyện 14/13, Linh Hồn
  14/14, Sinh Mệnh 14/16, Hỗn Nguyên 12/15, Vé Quảng Trường 14/19 (Invitation of Devil Square), Vé Lâu Đài 13/18 (Invisibility
  Cloak — vé Blood Castle của MU), Lông Vũ Kền Kền 13/53 (Condor's Feathers), Quả Lộc 14/0 (Apple). Chỉ đổi hình, không đổi
  gameplay; máy chủ chưa chép hình mới thì vẫn dùng icon cũ.
- **B-4** (anh chốt) Món phụ (`alt`, `ITEM_PICK.weapons_alt / shields_alt / sets_alt`): cùng công / thủ / cấp / giá với món chính
  cùng bậc, chỉ khác tên, hình, yêu cầu chỉ số (lấy từ Item.txt). Chỉ rơi: không bán, không làm đồ khởi đầu, không làm đồ thay
  đồ cũ. Đồ rơi lấy mọi món thuộc 2 mức cấp cao nhất (trước: 2 món) để món phụ không đẩy bậc dưới ra. Khiên 3 → 8 bậc. Đấu Sĩ
  có bộ riêng MU (Quạ Bão, Dũng Mãnh, Ưng Sấm, Cuồng Phong) làm bộ phụ, không mũ. Đổi tên để không trùng đồ cũ: 2/0 Chùy Tròn
  (đồ cũ có Chùy Gai), 6/7 Khiên Đinh (Khiên Gai), 1/5 Rìu Chiến Binh (Rìu Chiến).
- **B-5** (anh chốt phương án B) Đồ đặc biệt từ quái thường (`rules.json`): tỉ lệ rơi đồ `loot.gear_chance.normal` 4% → 6%,
  Excellent `excellent.chance.normal` 4% → 10%, Thần `ancient.chance.normal` 1% → 5%. Quái thường giờ ~1/167 con ra Excellent,
  ~1/775 con ra Thần. Tinh anh / đêm / trùm giữ nguyên số; tỉ lệ trên mỗi món đã rơi của quái thường có chỗ cao hơn, nhưng tính
  trên mỗi con hạ thì tinh anh / đêm / trùm vẫn cao hơn nhiều vì rơi đồ thường xuyên hơn (50% / 25% / 35% so với 6%).
- **B-6** (anh chốt) Tên ngọc theo bản MU Việt: Jewel of Bless = **Ngọc Ước Nguyện** (trước: Phúc Lành), Jewel of Soul =
  **Ngọc Tâm Linh** (trước: Linh Hồn). Ngọc Sinh Mệnh (Life) và Ngọc Hỗn Nguyên (Chaos) giữ nguyên. Chỉ đổi tên hiển thị, id
  (`jewel_bless`, `jewel_soul`) và luật ép không đổi; bộ giáp / cánh / kỹ năng tên "Linh Hồn" giữ nguyên.
- **B-7** (anh yêu cầu) Máy Hỗn Nguyên ghép cánh (`wing1`, `wing2`, `wing3`): người chơi **chọn lớp** của cánh ra (mặc định lớp
  mình) để ghép cánh lớp khác đem bán ở chợ / tặng. Lệnh `chaos` thêm trường tùy chọn `cls`; lớp không có thì dùng lớp nhân vật.
  Cánh lớp khác vẫn không mặc được (giữ luật lớp). Cánh đầu vào của `wing2` / `wing3` nhận cánh lớp nào cũng được (như cũ).
- **B-8** (anh yêu cầu) Túi đồ: ô trống cạnh Mũ thành ô **Thú nuôi** — hiện thú đang dắt (hình thú, cấp thú), bấm mở Menu → Thú cưng
  để chọn / đổi thú. Chỉ là giao diện (thú vẫn chọn bằng `pet_choose`, không kéo thả). Thú trong `pets.json` có thể thêm `ref`
  ("13/80"…) để dùng hình MU riêng của anh: `mix hac_long.items.fetch --icons-from` chép cả hình của thú có `ref`. Chưa gán `ref`
  cho thú nào vì hình thú MU (Thiên Thần, Satan, sừng Uniria / Dinorant / Fenrir, Ngựa Đen, Quạ Đen, Daemon, Tinh Linh, Rudolph,
  Gấu Trúc) không khớp sáu thú hiện có — chờ anh chọn.
- **B-9** (anh chọn, em đề xuất số) Thêm 6 thú theo hình thú MU anh cung cấp, bán ở Người Nuôi Thú, dùng lại các loại
  cộng chỉ số và kỹ năng có sẵn (không đổi Engine): Gấu Trúc 13/80 (12.000 vàng, EXP +6%, vàng +6%, Móc Túi), Quạ Đen 13/5
  (20.000, tấn công +5%, Phấn Độc), Thiên Thần Hộ Mệnh 13/0 (25.000, phòng thủ +5%, máu +5%, Liếm Vết Thương), Quỷ Satan 13/1
  (60.000, tấn công +7%, Cắn Xé), Tinh Linh Hộ Vệ 13/65 (80.000, phòng thủ +6%, máu +7%, Liếm Vết Thương), Ác Quỷ Daemon 13/64
  (120.000, tấn công +8%, EXP +3%, Cắn Xé). Hình: có hình MU (`ref`) thì dùng ở ô Thú nuôi, danh sách thú và cửa hàng; không có
  (máy chưa chép hình riêng) thì dùng hình CC0 trong `pets/` — trên bản đồ luôn dùng hình CC0 (cỡ ô 32px). Không thêm Rudolph,
  Ngựa Đen, các "Sừng" (Uniria, Dinorant, Fenrir): không có hình CC0 hợp / hình chỉ là cái sừng. Thành tựu "có đủ thú" giờ cần 12 thú.
- **B-10** (anh chọn) Đấu trường: thêm ô **tìm người chơi theo tên** để thách đấu bất kỳ ai (trước chỉ có 5 người điểm gần nhất
  nên hai người điểm khác nhau có thể không thấy nhau). Kênh thêm `arena_find {q}` → `{found}` (tối đa 10 người, tên chứa `q`,
  không phân biệt hoa thường, tên khớp đúng lên đầu, không ra chính mình; giới hạn 30 lần / phút). Thách đấu vẫn qua
  `pvp_challenge` như cũ (giới hạn trận / ngày giữ nguyên).
- **B-11** (anh chốt) **Tháo được vũ khí và giáp** như mọi ô khác (trước: chỉ thay bằng món khác). Tay không thì tấn công chỉ
  tính theo chỉ số (không cộng vũ khí, ép, dòng phụ của vũ khí); không giáp thì phòng thủ chỉ còn phần chỉ số và các ô khác.
  Hình nhân vật vẽ tay không / không giáp. Client: nút Tháo và kéo vũ khí / giáp từ ô trang bị về túi.
- **B-12** (anh yêu cầu) Sổ tay quái vật gồm cả **52 loài quái bản đồ phụ** (`SIDE_MONSTERS`), không chỉ 30 loài của 6 vùng chính
  (trước đó hạ quái bản đồ phụ vẫn được đếm và cộng % sát thương, chỉ là sổ không hiện). Sổ chia hai nhóm: Vùng chính, Bản đồ phụ.
  Thành tựu "Nhà Sinh Vật Học" (hạ đủ mỗi loài) giờ cần đủ 82 loài; ai đã nhận rồi vẫn giữ.
- **B-13** (anh chốt) **Ép đồ kiểu MU** (`priv/game_data/upgrade.json`, `Engine.upgrade_cost/2`):
  +1 → +6 mỗi lần 1 Ngọc Ước Nguyện, luôn thành công (bỏ đường ép bằng quặng / Vảy Cổ Long; quặng vẫn dùng rèn đồ và Máy Hỗn
  Nguyên); +7 → +9 1 Ngọc Tâm Linh, 50 % (May mắn +25 % = 75 %), thất bại **về +0**; +10 / +11 chỉ ép ở Máy Hỗn Nguyên (lệnh
  mới `chaos_upgrade` ở Lão Hỗn Nguyên): +10 = 1 Hỗn Nguyên + 1 Ước Nguyện + 1 Tâm Linh 50 %, +11 = 1 Hỗn Nguyên + 2 Ước
  Nguyện + 2 Tâm Linh 45 %, thất bại vỡ đồ. Vàng như cũ (8 % giá × cấp lên). Đồ đã ép trước đây giữ nguyên cấp. Bỏ
  `RULES.upgrade.rare_ore_level` / `scale_step` (không còn dùng).
- **B-14** (anh yêu cầu) **Bảng chi tiết món đồ kiểu MU** (chỉ giao diện): chữ giữa nền tối; tên màu theo loại (thường trắng, +7 trở
  lên vàng, "Đồ hoàn hảo …" xanh lá cho Excellent, "Đồ Thần …" trên dải xanh cho đồ Thần); "Cấp / Sức mạnh … yêu cầu: N" (thiếu
  thì đỏ kèm số thiếu); dải "Dùng cho …" (đỏ khi lớp mình không dùng được); các dòng cộng thêm màu xanh ("Gia tăng …", May mắn,
  Kỹ năng, Ngọc Sinh Mệnh, Excellent, dòng cánh); khung thông tin bộ (Bộ Thần: các mức thưởng, mức đã đạt sáng; bộ giáp
  thường: thưởng đủ bộ). Độ hiếm Tốt / Hiếm / Sử Thi (của Hắc Long, không có trong MU) hiện thành "Gia tăng <chỉ số> +N".
  Client nhận thêm `RULES.ancient.bonus` để hiện mức thưởng Bộ Thần.
- **B-15** (anh chốt "làm đi, cho giống MU") **Bỏ độ hiếm Tốt / Hiếm / Sử Thi, đồ theo kiểu MU**: đồ thường (có thể kèm May mắn,
  Kỹ năng, **dòng cộng thêm** +4 / +8 / +12 / +16), đồ hoàn hảo (Excellent), đồ Thần — như MU, không còn chỉ số STR / AGI / VIT /
  ENE cộng ngẫu nhiên và hậu tố tên ("… Sức Mạnh"). Dòng cộng thêm dùng chung trường `opt` với Ngọc Sinh Mệnh (mỗi dòng
  `RULES.upgrade.life.per_line` = 4 tấn công / phòng thủ, tối đa 4 dòng). Đồ rơi từ quái: `RULES.loot.gear_weights` giờ là
  `[số dòng, trọng số]` = không dòng 50 %, +4 35 %, +8 12 %, +12 3 % (em đề xuất số). Rương, rèn, Túi Quà Lễ Hội, trùm lần đầu,
  Quảng Trường Quỷ giữ nguyên bảng trọng số cũ nhưng đọc là số dòng (độ hiếm 1..3 → 1..3 dòng), nên luôn có dòng.
  **Đồ cũ**: khi nạp, độ hiếm N thành N dòng cộng thêm (lấy số lớn hơn nếu món đã có dòng Ngọc Sinh Mệnh), bỏ điểm chỉ số
  cộng thêm; thư cũ `gear:<mẫu>:<1..3>:<+N>` mở ra cũng thành chừng đó dòng. Không đổi schema: hai trường `rarity` (luôn 0) /
  `bonus` (luôn rỗng) giữ trong `gear` và cột `gear_log.rarity`. Giá bán: `giá × 0.4 × (1 + 0.25 × số dòng)` × Excellent ×
  May mắn / Kỹ năng × Thần (`RULES.shop.gear_opt_value`, bỏ `gear_rarity_value`, `gear_bonus_value`, `loot.gear_bonus_per_level`).
  Thành tựu "Của Hiếm" đổi thành có một món hoàn hảo hoặc đồ Thần (ai nhận rồi vẫn giữ). Quản trị: `give_gear` nhận `opt` 0..4
  thay `rarity` / `bonus`. Client: tên / viền / bóng icon theo loại (`kind`: xanh có dòng, lục hoàn hảo, Thần), bỏ nhãn độ hiếm.
- **B-16** (anh chốt "làm 1 và 2", em đề xuất số) **Excellent đủ 6 dòng mỗi nhóm như MU** (`RULES.excellent.options`):
  vũ khí / dây chuyền thêm `atk_lvl` (tấn công + cấp × 0.1; MU là cấp/20, nhân đôi cho hợp số tấn công Hắc Long) và `ar_pct`
  (MU "tăng tốc độ đánh"; trận theo lượt nên đổi thành tỉ lệ trúng +10 %); giáp / khiên / nhẫn thêm `mp_pct` (MP tối đa +4 %),
  `reflect` (phản 5 % sát thương quái vừa gây, cộng dồn tối đa `max_reflect` 20 %, quái còn ít nhất 1 máu — không giết bằng phản
  đòn; chỉ trận đánh quái, chưa áp vào PK) và `def_rate` (MU "tỉ lệ phòng thủ thành công +10 %" → tỉ lệ né × 1.1). Đồ rơi vẫn
  1–3 dòng (`excellent.lines` giữ nguyên); Máy Hỗn Nguyên "Pha Excellent" thêm tới đủ 6 dòng (trước tối đa 3). Quản trị: ô tặng
  đồ riêng có thêm ô tick May mắn / Kỹ năng / đồ Thần và từng dòng Excellent (server vẫn kiểm dòng hợp loại đồ); client nhận
  `RULES.excOptions`.
- **B-17** (anh yêu cầu "tôi muốn có tất cả items trong file Item.txt", em đề xuất số) **Đủ trang bị của Item.txt**:
  thêm 135 món còn thiếu (tổng 281 → 416): mọi vũ khí nhóm 0–5, khiên nhóm 6, bộ giáp nhóm 7–11. Không thêm: Kiếm Tổng Lãnh
  Thiên Thần 0/19 và Khiên Rồng 6/13 (đã có dạng đồ trùm `relic`, `dragonshield`), Tên / Mũi Tên Nỏ 4/7, 4/15 (đạn, Hắc Long
  không có). Lớp: cờ lớp ≥ 1 (cả đồ bậc tiến hóa 2, 3) cho lớp gốc; đồ của **Chúa Tể** (quyền trượng, bộ Hắc Chủ / Vinh Quang /
  Ánh Dương / Bá Vương) → Kiếm Sĩ + Đấu Sĩ; đồ của **Triệu Hồi Sư** (sách, gậy Hồng Đen / Hào Quang / Huệ Tây, bộ Hồng Đen /
  Hào Quang / Huệ Tây / Nữ Hoàng) → Phù Thủy. **Bậc mới**: vũ khí bậc 9 / 10 / 11 (cấp 37 / 42 / 47, công 98 / 120 / 145
  theo `stats.weapon_atk` / `staff_atk`, giá 28k / 50k / 85k), bộ giáp bậc 9 / 10 (cấp 40 / 48, thủ cả bộ 80 / 105, giá
  32k / 70k), khiên bậc 9 / 10 (cấp 46 / 50, thủ 52 / 62, giá 45k / 80k). Bậc theo cấp rơi MU: vũ khí ≤ 110 / 130 / 150, giáp
  106–150 / 380, khiên < 380 / 380; món cấp MU thấp vào bậc cũ làm món phụ. Món chính mỗi bậc bán ở cửa hàng, món phụ chỉ
  rơi (như Phase 19). Tiên Nữ không có bộ giáp bậc 9 trong Item.txt (bậc 8 lên thẳng 10). `ItemBuild`: thêm `mode: "curve"`,
  sách phép (không có sát thương trong file) lấy khoảng ±10 %, danh sách chính được `null`. Chưa thêm (cần hệ thống mới, chờ
  anh chốt): cánh của Chúa Tể / Triệu Hồi Sư (12/40, 12/41, 12/43), ngọc cầu / sách phép học kỹ năng (12/7–48, nhóm 15),
  hạt / giáo hạt socket, thú cưỡi, nhẫn biến hình / nhẫn sự kiện, vật phẩm sự kiện / nhiệm vụ (nhóm 13–14).
- **B-18** (anh chốt "làm luôn 9, 1, 2, 3, 4", em đề xuất số) **Ghép vé kiểu MU**: quái không rơi thẳng vé nữa mà rơi **mảnh vé**
  (`RULES.devil_square.ticket_drop` / `blood_castle.ticket_drop`): Mắt Quỷ / Chìa Khóa Quỷ (quái cấp ≥ 30, 2 %), Cuộn Giấy Tổng
  Lãnh Thiên Thần / Xương Máu (cấp ≥ 35, 1 %) — gấp đôi tỉ lệ rơi vé cũ vì cần 2 mảnh. Ghép ở Máy Hỗn Nguyên (`chaos.json`
  `ds_ticket`: 2 mảnh + 1 Hỗn Nguyên + 10.000 vàng, 80 %; `bc_ticket`: 2 mảnh + 1 Hỗn Nguyên + 15.000 vàng, 80 %; hỏng mất cả).
  Vẫn mua vé bằng vàng ở Người Gác Tháp như cũ. Hình gốc theo `refs` 14/17, 14/18, 13/16, 13/17.
- **B-19** (anh chốt "làm luôn 9, 1, 2, 3, 4", em đề xuất số) **Hỗn Chiến Thành** (kiểu MU Chaos Castle, `RULES.chaos_castle`,
  `HacLong.ChaosCastle`): mỗi 2 giờ lệch 90 phút (1h30, 3h30 … 23h30), cho vào **5 phút** rồi **10 phút** hỗn chiến. Cấp ≥ 15,
  tốn 1 **Áo Giáp Vệ Binh** (`cc_ticket`, hình 13/29; mua 15.000 vàng ở Người Gác Tháp hoặc rơi 0,5 % từ quái cấp ≥ 15).
  Bản đồ chung `chaos_castle` (`event: "chaos_castle"`): không chọn map / dịch chuyển tới, vào lại game khi đã bị loại thì về
  Làng. Lúc bắt đầu thả `max(10, 30 − số người)` quái cấp trung bình người vào ± 2 (quái vùng + quái phụ, không trùm). Trong
  thành được đồ sát nhau ngay khi hỗn chiến (trước đó cấm), **không mất vàng, không tên đỏ**; gục (quái hay người), đổi bản
  đồ, thoát game là bị loại, về Làng. Còn đúng 1 người và hết quái → thắng: 60.000 vàng + 1 Hỗn Nguyên + 2 Ước Nguyện + 1 Tâm
  Linh; hết giờ → người còn trụ: 8.000 vàng + 1 Ước Nguyện; mỗi người hạ được +2.000 vàng. Thưởng **gửi thư**. Khác MU: không
  thu hẹp sàn, không chia theo 7 cấp thành (một thành, quái theo cấp người vào), không rơi đồ khi chết.
- **B-20** (anh chốt "làm luôn 9, 1, 2, 3, 4", em đề xuất số) **Rồng Đỏ / Phù Thủy Trắng xâm lăng** (`RULES.raids`,
  `HacLong.Raids`, tách khỏi Golden Invasion để chạy song song): **Rồng Đỏ** 2h45, 6h45 … 22h45 (4 giờ một lần), 20 phút, 3
  bản đồ vùng ngẫu nhiên, mỗi bản đồ 2 Rồng Đỏ (cấp trùm vùng + 4, sức ×1,5, tính như trùm, đứng yên); **Phù Thủy Trắng**
  0h45, 4h45 … 20h45, 20 phút, 2 bản đồ, mỗi bản đồ 1 Phù Thủy Trắng (cấp trùm vùng + 5, sức ×2) + 6 Lính Orc (cấp quái mạnh
  nhất vùng + 1, sức ×1,2, đi lang thang). Không hồi sinh; thưởng kinh nghiệm/vàng ×4 (Rồng) / ×3 (Phù Thủy); đầu đàn chắc chắn
  rơi 1 ngọc và có thể rơi thêm (Rồng: Hỗn Nguyên 30 %, Sinh Mệnh 10 %; Phù Thủy: Hỗn Nguyên 50 %, Tâm Linh 30 %); Lính Orc
  rơi ngọc 15 %. Hạ hết → kết thúc sớm; hết giờ con chưa ai đánh biến mất. Khác MU: không rơi Hộp Kundun (chưa có hộp), quái
  theo cấp vùng thay vì cấp cố định, hình tô lại màu từ hình CC0 sẵn có.
- **B-21** (anh chốt "làm luôn 9, 1, 2, 3, 4", em đề xuất số) **Kalima** (`RULES.kalima`, `HacLong.Game.Kalima`, chạy trên
  trạng thái tháp như Lâu Đài Máu, `p.tower.kal`, không đổi schema): **Dấu Ấn Kundun** (`kundun_mark`, 14/29) rơi 1 % từ quái
  thường cấp ≥ 20; ghép **5 dấu ấn + 5.000 vàng** ở Máy Hỗn Nguyên ra **Bản Đồ Thất Lạc** (`lost_map`, 14/28, 100 %). Đưa bản
  đồ cho Người Gác Tháp (không theo lịch, từ cấp 20) → **Kalima 1–7 theo cấp nhân vật** (20/25/30/35/40/45/50 → quái cấp
  22/27/…/52). 10 phút: hạ 10 quái Kalima (×1,15) → **Kundun** (cấp +3, sức ×1,8, máu ×5) hiện gần cầu thang lên → hạ
  Kundun: vàng ×300 / kinh nghiệm ×10 theo cấp quái, 3 ngọc, **1 món đồ** (Excellent 50 %, đồ Thần 30 % nếu là bộ giáp).
  Không xong: thưởng theo số quái đã hạ. Khác MU: chỉ một loại dấu ấn / bản đồ (không chia 7 cấp vật phẩm), Kalima là bản
  đồ riêng một người (không tổ đội, không cổng mở cho người khác). Sửa kèm: trận đang đánh trong Quảng Trường / Lâu Đài
  (quái có cờ `ds` / `bc`) lưu xuống rồi nạp lại bị lỗi vì thiếu khóa trong `Characters @battle_keys` — đã thêm `ds bc kal`.
- **B-22** (anh chốt "làm luôn 9, 1, 2, 3, 4", em đề xuất số) **Công Thành Chiến** (`RULES.castle_siege`,
  `HacLong.CastleSiege`, bản đồ chung `castle_siege` "Thành Hắc Long"): **thứ Bảy 20h00, 30 phút** mỗi tuần. Bang chủ / phó
  bang đăng ký ở Người Gác Tháp trước giờ đánh (**200.000 vàng** của người đăng ký); bang đang giữ thành không cần đăng ký;
  không ai đăng ký và chưa có Chủ Thành thì tuần đó không đánh. Trong trận, thành viên cấp ≥ 30 của các bang tham gia vào
  thành (sân phía nam), gục thì về Làng không mất vàng, vào lại được. **Vương Miện** (cấp 50, sức ×2,5, đứng giữa thành): bang
  hạ được thì giữ Vương Miện, nó hiện lại sau 60 giây, bang đang giữ không đánh được nó. Người hai bang khác nhau đồ sát
  nhau (không mất vàng, không tên đỏ), cùng bang không đánh nhau. Hết giờ: bang đang giữ Vương Miện là **Chủ Thành** tới trận
  sau; mọi thành viên nhận qua thư **100.000 vàng + 1 Hỗn Nguyên + 3 Ước Nguyện + 2 Tâm Linh**. Khác MU: không có cổng /
  tượng thủ thành / máy bắn đá, không thu thuế, Chủ Thành chỉ có danh hiệu trên thẻ + phần thưởng. **CHANGE_REASON (schema):**
  thêm bảng `castle_siege` (một dòng: `owner_guild_id`, `owner_since`, `registered`) để Chủ Thành và đăng ký còn sau khi khởi
  động lại server; không đổi bảng cũ.
- **B-23** (anh chốt "ok sửa") **Tăng tỉ lệ rơi vé / nguyên liệu sự kiện** (đồ không quý, mua vé bằng vàng rẻ hơn cày):
  Mắt Quỷ / Chìa Khóa Quỷ 2 % → **5 %**, Cuộn Giấy Tổng Lãnh Thiên Thần / Xương Máu 1 % → **4 %**, Áo Giáp Vệ Binh 0,5 % →
  **2 %**, Dấu Ấn Kundun 1 % → **4 %** (≈ 40 / 50 / 50 / 125 quái cho một vé / Bản Đồ Thất Lạc). Cấp quái bắt đầu rơi giữ nguyên.
  Cùng đợt (anh chốt "ok"): **ghép vé không cần Ngọc Hỗn Nguyên nữa** (ngọc quá hiếm so với vé mua được bằng vàng):
  `ds_ticket` 2 mảnh + 12.000 vàng, `bc_ticket` 2 mảnh + 18.000 vàng (vẫn 80 %); **Áo Giáp Vệ Binh 15.000 → 5.000 vàng**
  (cấp 15 mỗi quái ≈ 36 vàng, giá cũ ≈ 420 quái).
- **B-24** (anh chốt "như em đề xuất") **Thợ Rèn chỉ bán đồ cơ bản** (kiểu MU): đồ thường cấp ≤ 17 (`RULES.shop.smith_max_level`,
  4 bậc đầu, 75 món thay vì 170); đồ cấp 22+ chỉ có từ quái rơi, sự kiện, rương, chợ / giao dịch. Bù lại quái thường rơi đồ
  6 % → **8 %** (`RULES.loot.gear_chance.normal`; Bóng Đêm, trùm, tinh anh giữ nguyên). Đồ đã mua trước giữ nguyên.


- **B-25** (anh chốt "ok theo đề xuất", Phase 1 đợt sửa lỗi 2026-10-16):
  - **Túi đồ hiếm đầy (20/20): đồ rơi gửi vào Hộp thư** thay vì tự bán. Mỗi món một thư, giữ đủ dòng (May mắn / Kỹ năng /
    Excellent / Thần / dòng phụ cánh) qua khóa `items` mới `"gearx:<base64 JSON>"` (không đổi schema `mails`); gửi cùng
    transaction với lần ghi nhân vật (`Session.save`). Hộp thư đã có `RULES.mail.keep` thư chưa mở thì mới bán lấy vàng.
  - **"+N" chỉ là cấp ép.** Dòng cộng thêm (Ngọc Sinh Mệnh) ghi chữ: `Kiếm Rồng (cộng thêm 8)` thay cho `(+8)`.
  - **Tháp Thử Thách tầng 51+**: 5 vùng quái lặp lại theo vòng 50 tầng, tên thêm hậu tố vòng (Cổ Đại, Hắc Ám, Thần Thoại,
    Hỗn Mang, Vĩnh Hằng) để không trùng tên / hình với tầng 1–50 ở cùng chỗ (chỉ số vẫn tăng theo tầng như cũ).
  - **Bỏ chạy rồi đánh lại quái trên bản đồ: quái giữ máu** đã mất và hồi 2 % máu tối đa mỗi giây (không về đầy ngay).
  - Quản trị `give_gear` nhận cả cánh (dòng cộng thêm, May mắn, `wopt`).
- **B-26** (anh chốt "ok làm phase 2", 2026-10-16) **Đài Phúc Lành thay đá dịch chuyển** (ô `W`, việc đi lại đã có bảng
  chọn bản đồ). Chạm đài: phúc lành của bản đồ (+5 % kinh nghiệm / phòng thủ / tấn công / vàng / máu tối đa, loại theo thứ
  tự đài, `RULES.blessing`) và đài thành **điểm hồi sinh** khi gục ở bản đồ thường (bản đồ sự kiện vẫn về Làng; chưa chạm
  đài nào thì về Nhà). Phúc lành tính theo **số trận** (30 trận, như món ăn) thay vì 10 phút như đề xuất, để Engine vẫn là
  hàm thuần, không phụ thuộc đồng hồ. Bỏ lệnh `teleport` và bảng dịch chuyển. Cột mới `characters.blessing` (map,
  migration `20261105000000_add_blessing`). Thành tựu "Lữ Khách" giờ là ghé mọi Đài Phúc Lành. Hình đài: tô vàng từ hình
  đá cũ (`e2e/tint_sprites.mjs`).
  - Cùng đợt: đồ nhận sau trận bấm xem chi tiết và **🗑 Hủy** ngay trên bảng kết quả (vứt được khi trận đã xong);
    Thợ Rèn có hai thẻ **Đang mặc / Trong túi**, hướng dẫn ép thành bảng gấp gọn; bấm avatar mở hồ sơ, bấm đồ trong hồ sơ
    (mình và người khác) xem chi tiết; header bỏ lớp và chuyển sinh.
  - Quà cho mọi người: nhiều món một thư, lọc người nhận (cấp, chuyển sinh, online), **không gửi bot**, xem trước số
    người nhận, lịch sử 20 đợt (`gift_count`, `gift_log`, chỉ đọc).
- **B-27** (Phase 8, rà soát công thức, `docs/FORMULA_AUDIT.md`) sửa 3 lỗi khi đánh người (Đấu trường, Đồ sát, PK cược):
  phần giảm sát thương của đối thủ (hấp thụ cánh × Excellent "giảm sát thương") giờ áp vào đòn đánh họ (`taken`; trước đây
  Đồ sát bỏ qua hẳn, Đấu trường chỉ quy cánh vào máu); dòng cánh "bỏ qua phòng thủ" của đối thủ có tác dụng khi họ đánh
  mình; chí mạng của bản sao đối thủ dùng hệ số thật của người đó thay vì × 1,5 của quái. Đề xuất A–D trong báo cáo chờ anh chốt.
- **B-28** (anh chốt "A, B, C, D ok", `docs/FORMULA_AUDIT.md` §2): Excellent `atk_lvl` 0,1 → **0,6** (cấp 50 ≈ +30 công);
  né chặn **`combat.dodge.max_total` 0,6** sau khi nhân Excellent `def_rate`; **ép nhẫn chỉ có máu cộng máu** (8 % máu gốc
  mỗi cấp hiệu dụng) thay vì +1 thủ; bỏ `monster.dodge` khỏi RULES (quái không né, trúng theo AR / DR).
- **B-29** (anh chốt "làm phase 3", theo đề xuất Phase 3) **Kỹ năng Tháp Thử Thách + nguyên tố + bộ 4 kỹ năng.**
  - Mỗi lớp 10 kỹ năng tháp (`CLASSES[lớp].tower_skills`), mở khi kỷ lục tháp ≥ tầng 10, 20, … 100, giữ vĩnh viễn.
    Hệ số 1,45× (tầng 10) → 3,7× (tầng 100), MP 13 → 40 (tăng theo cấp như kỹ năng lớp).
  - Tác dụng ghi trong dữ liệu (`RULES.tower_skills._doc`): nhiều đòn, xuyên giáp, chắc chí mạng, hồi máu, hút máu, khống chế,
    cuồng nộ / thủ thế / né, **khiên** (hấp thụ % máu tối đa), **bất tử** (gục thì đứng dậy một lần), **phá giáp**, độc / đốt.
    Mô tả trên giao diện dựng từ số, không chép chữ.
  - **Nguyên tố** (`RULES.elements`): Lửa > Băng > Gió > Đất > Sét > Lửa, Ánh Sáng ↔ Bóng Tối.
    - Kỹ năng khắc nguyên tố quái +30 % sát thương, bị khắc −20 %; đòn thường không nguyên tố.
    - Quái mang nguyên tố theo cấp (`by_level`), vì vậy tháp, bản đồ phụ, sự kiện đều có nguyên tố.
    - 12 kỹ năng lớp cũ được gán nguyên tố.
  - **Bộ kỹ năng:** mang tối đa 4 kỹ năng (kỹ năng lớp + kỹ năng tháp) vào trận, chọn ở Menu → Kỹ năng → ⚙ (bỏ nút ⚙ trong trận cho gọn, theo yêu cầu).
    - Đổi được cả khi đang đánh; hồi chiêu giữ nguyên.
    - Chưa chọn thì mặc định 4 kỹ năng mạnh nhất đã mở.
    - Cột mới `characters.skill_set` (migration `20261106000000_add_skill_set`).
    - Quản trị thêm `set_tower {floor}`.
- **B-30** (anh chốt phương án (a) và "ok" Phase 6) **10 vùng đất chuyển sinh** (`realm_01…10`, `scripts/gen_realms.py`,
  `priv/game_data/realms.json`, `RULES.realms`).
  - **Vào:** vùng k cần chuyển sinh ≥ k và cấp ≥ 40 (qua Chọn bản đồ, cổng nối vùng k ↔ k+1, vùng 1 nối Làng);
    mỗi vùng có Đài Phúc Lành.
  - **Quái:** mỗi vùng 3 quái + 1 chúa tể, cấp hiện 52…150, nguyên tố riêng.
    - Giữ cấp tối đa 50: chỉ số quái tính ở cấp 50 × hệ số (1 + 0,4k; chúa tể × 1,8).
    - Vàng / kinh nghiệm theo cấp hiện.
    - Đo bằng script cân bằng: nhân vật CS1 đồ +7 đánh được vùng 1; chúa tể vùng 10 là thử thách cho nhân vật tối đa
      (hạ ~9 lượt, trụ ~12 lượt). Hệ số 0,15 thử trước quá dễ, đã tăng lên 0,4.
  - **Rơi quý hơn:** tỉ lệ ra đồ / Excellent / May mắn / đồ Thần × (1 + 0,1 × k), tối đa 0,9; ngọc 2 % + 0,4 % × k mỗi quái
    (chúa tể × 5).
  - **Tháp:** tầng 1–60 quái 6 vùng cũ, 61–160 quái 10 vùng đất chuyển sinh (nền tầng theo vùng), sau đó quay vòng có
    tiền tố tên.
  - **Hình quái:** 40 hình tô lại từ hình CC0 sẵn có (`e2e/tint_sprites.mjs`).
  - **Quản trị:** thêm `set_rebirths {n}` (chỉ đặt số lần, không về cấp 1).
- **B-31** (anh chốt "chỉ online thôi, làm phase 4") **Tự đánh quái** (`HacLong.Game.AutoHunt`, `RULES.auto`).
  - **Chỉ khi online:** chạy trong `Session` (nhịp `:auto_tick`) khi còn ít nhất một tab mở; đóng hết tab là tắt.
    Không có tự đánh offline.
  - **Server-authoritative:** client chỉ gửi lệnh `auto {on, target, hp, mp, loot}`; mỗi nhịp server tự chọn lệnh
    (`move` / `attack` / `skill` / `potion` / `mana` / `use` / `discard` / `leave`) và chạy qua đúng đường lệnh client
    (cùng luật, cùng giới hạn tốc độ, cùng lưu database).
  - **Dùng lại bot:** `Bots.Brain.fight/3` (ngưỡng máu / mana theo cài đặt, kỹ năng mạnh nhất trong bộ 4 kỹ năng đang mang)
    và `Brain.hunt/3` (tìm đường tới con quái gần nhất không ai đánh).
  - **Chọn quái:** quái hợp cấp (cấp ≤ cấp mình + 1; bản đồ không có con nào như vậy, vd vùng chuyển sinh, thì mọi quái thường)
    hoặc một loại có trên bản đồ. Không đánh trùm của bản đồ có quái hồi sinh.
  - **Lọc đồ "chỉ đồ quý":** hủy món đồ thường vừa nhặt; giữ Excellent / Thần / May mắn / Kỹ năng / từ
    `keep_opt_min` (2) dòng cộng thêm / cánh / trang sức / món tốt hơn đồ đang mặc / món đã khóa. Ngọc, bình, nguyên liệu luôn giữ.
  - **Dừng:** hết bình máu, có người tên đỏ trên bản đồ, bị đồ sát, gục ngã / bỏ chạy, rời bản đồ.
  - **Không tự đánh:** bản đồ riêng (Nhà, sự kiện), Làng, Tháp, Hỗn Chiến Thành, Công Thành Chiến.
  - Cài đặt chỉ nằm trong bộ nhớ (`player.auto`, không thêm cột database); cài đặt lần trước nhớ ở trình duyệt.
- **B-32** (anh "ok làm phase 5") **Bản đồ động + bot thông minh hơn.**
  - **Bản đồ động** (chỉ ở client, `map.js`, không đổi luật): nước gợn, cây lay theo gió, quái đứng yên nhún nhẹ, đài phun nước lấp lánh;
    thời tiết theo nền bản đồ (đầm lầy mưa, hang / vùng chuyển sinh tro lửa, núi tuyết, nghĩa địa sương, rừng / trại lá rơi,
    Làng khói bếp từ góc mỗi khối nhà); ban đêm / chạng vạng có đom đóm và đèn lồng quanh người dân.
    - Hạt tính thẳng từ thời gian (không giữ trạng thái), vẽ lại ~12 khung/giây khi đang xem bản đồ, dừng khi ẩn tab.
    - Nút tắt ở Menu → Cài đặt (`hl-fx`); máy đặt "giảm chuyển động" thì mặc định tắt.
  - **Bot mua bình** (`Brain.restock/1`, `RULES.bots`): còn < 3 bình máu (< 2 bình mana, lớp có MP) mà đủ vàng mua ít nhất
    mức đó thì về Làng mua ở Bà Lang tới 10 / 6 bình. Loại bình: rẻ nhất hồi được ≥ 30 % máu (MP) tối đa, không có thì
    loại mạnh nhất mua được.
  - **Bot nghỉ trọ:** máu < 45 %, hết bình, không mua nổi bình mà có ≥ 2 × giá trọ thì nghỉ ở Quán Trọ Làng; không thì về
    Nhà uống giếng như cũ.
  - **Sửa lỗi bot đứng yên:** mốc "nghỉ sau khi gục" khởi đầu bằng 0 trong khi `System.monotonic_time` có thể là số âm
    (máy ảo) → bot bị coi là đang nghỉ mãi, không làm gì từ lúc khởi động server. Giờ mốc khởi đầu là lúc bot khởi động.
    Chạy thử 90 giây: cả 20 bot về Làng mua bình rồi đi săn, lên kinh nghiệm bình thường.
- **B-33** (anh "ok làm phase 7") **Bộ hình đồ thay thế, không dùng hình MU.**
  - Menu → Cài đặt → **Hình đồ**: **MU** (chỉ hiện khi máy chủ có hình MU riêng, `mix hac_long.icons`) / **Pixel** / **Biểu tượng**
    (SVG game-icons như trước). Mặc định: MU nếu có, không thì Pixel. Lưu ở trình duyệt (`hl-icons`); chỉ đổi hình, không đổi luật.
  - **Pixel:** 173 hình CC0 từ Dungeon Crawl Stone Soup cho 454 món (mọi vũ khí, khiên, mũ, giáp, quần, găng, giày, nhẫn, dây
    chuyền, bình, ngọc, vé / nguyên liệu sự kiện). `scripts/pixel_icons.py`: mỗi loại đồ một dãy hình yếu → mạnh, món trong loại
    xếp theo cấp rồi chia đều nên đồ cấp cao trông xịn hơn; Pháp Sư mặc áo choàng / đội nón, Tiên Nữ giáp da / vảy rồng; nhẫn,
    dây chuyền theo nguyên tố trong tên. Bỏ mọi file thuộc `TILES_UNDER_UNKNOWN_LICENSE.md`.
  - Chưa có hình pixel (cánh, đồ ăn, nguyên liệu đã có hình riêng) thì giữ hình cũ.
  - Hình MU vẫn không vào git / Docker; bộ Pixel có trong git (CC0, ghi ở `CREDITS.md`).
- **B-34** (anh góp ý sau đợt 8 phase, 2026-10-17) **Sửa theo phản hồi.**
  - Mang **5 kỹ năng** vào trận (`RULES.tower_skills.loadout` 4 → 5; điện thoại 4 kỹ năng để trống một ô).
  - **Bỏ chạy giữ máu quái** cả trong Tháp, Quảng Trường Quỷ, Lâu Đài Máu, Kalima (`Tower.keep_hp/1`, `resume_hp/2`; quái
    lưu `hp_pct`). Quái bản đồ chung hồi `RULES.monster.flee_regen_pct_s` = 0,5 %/giây (trước 2 %/giây, đầy lại sau ~50 giây
    nên trông như không giữ máu).
  - Thanh máu quái: chữ "❤ máu / tối đa" ở giữa cho mọi loại quái (quái vàng trước bị lệch trái do trùng class `.gold`).
  - Nhẫn, dây chuyền MU (hình gốc ~21 px) phóng vừa ô kiểu điểm ảnh, sáng hơn.
  - Header điện thoại: tên + cấp một dòng (cấp luôn hiện), vàng xuống dòng dưới tên.
  - Cài đặt: hàng nút xuống dòng, không che tiêu đề mục.
  - Hiệu ứng bản đồ: vòng `requestAnimationFrame` ~30 khung/giây đều nhịp (trước ~12 khung/giây bằng hẹn giờ nên lá / tuyết giật).

## Hạ kỹ năng lớp xuống dưới kỹ năng Tháp (2026-10-17, anh chốt phương án A)
- Trước: kỹ năng lớp cấp 1 mạnh hơn kỹ năng Tháp tầng 10–30 (Chém Xoáy 220% hồi 3 lượt so với Phong Trảm tầng 10 145% hồi 4 lượt), thưởng Tháp gần như vô nghĩa đầu game.
- `RULES.skill_effects`: `cleave` 2.2 → 1.4 (Chém Xoáy); `fire_ball` 2.0 → 1.35, giữ xuyên 30% giáp (Cầu Lửa, Kiếm Lửa); `judgement` 1.8 → 1.4 (Phán Quyết); `backstab` `def_mult` 0.5 → 0.7 (Tam Tiễn xuyên 30% giáp, vẫn chắc chắn chí mạng). Mô tả trong `classes.json` sửa theo.
- Giữ nguyên các kỹ năng mà tác dụng phụ là chính: Trảm Choáng, Tia Sét, Hồi Sinh Lực, Tăng Sức Mạnh, Khiên Linh Hồn, Nộ Chiến, Kiếm Độc Hỏa.
- `mix hac_long.simulate 5 --seed 42` trước / sau: cả 4 lớp vẫn hạ Hắc Long 5/5 mọi cách chơi; phần lớn số trận chỉ xê dịch vài phần trăm, chết 0–2. Riêng Kiếm Sĩ "chỉ đánh" (không nhiệm vụ / nâng cấp) khó hơn rõ: 450 → 508 trận, chết 0 → 6 (Chém Xoáy là đòn chính của lớp này). Theo dõi; cần thì nâng `cleave` lên 1.5.

## Tự đánh kiểu MU Helper: phạm vi, kỹ năng, lọc đồ, lưu cài đặt (2026-10-17, anh chốt "làm như đề xuất")
- So với MU Helper (Hunting / Obtaining): làm (1) phạm vi săn + về chỗ cũ, (2) cách dùng kỹ năng + buff trước,
  (3) lọc đồ theo loại tích chọn, (5) lưu cài đặt theo nhân vật. Không làm: đánh trả từ xa, nhặt theo phạm vi, sửa đồ
  (game theo lượt, đồ tự vào túi, không có độ bền). Không làm (anh chốt 2026-10-17): giữ đồ theo tên, tự về Làng mua bình (hết bình máu thì tự đánh vẫn tắt).
- `RULES.auto` (version 2): `range_options` [0, 4, 8, 12] ô (0 = cả bản đồ, mặc định), khoảng cách Manhattan tính từ chỗ bật;
  `skills` all / basic / boss; `keep` exc / anc / luck / opt / better / cls, `keep_default` như bộ lọc "chỉ đồ quý" cũ
  (không có `cls`). Ngọc, nguyên liệu, cánh, nhẫn, dây chuyền luôn giữ. `loot: "good"` cũ đọc như `"pick"` + mặc định.
- "Kỹ năng buff tung trước": kỹ năng có `buff` (Tháp) hoặc tác dụng war_cry / guard / shadow_step xếp trước trong lượt chọn;
  hồi chiêu các kỹ năng này đều ≥ số lượt buff nên không tung đè.
- **CHANGE_REASON (schema):** thêm cột `characters.auto_cfg` (map, migration `20261107000000_add_auto_cfg`) lưu cài đặt
  lần bật gần nhất (target, hp, mp, loot, keep, range, skills). `p.auto` (đang chạy) vẫn chỉ trong bộ nhớ như B-31.
- Lệnh `auto` nhận thêm `range`, `skills`, `keep` (protocol thêm trường, client cũ không gửi thì lấy mặc định).

## Đồ sát cắt ngang trận đánh quái (2026-10-17, anh chốt)
- Người bị đồ sát đang đánh quái (bản đồ chung, đánh cùng tổ đội, ở bảng kết quả) vẫn bị đồ sát ngay: trận đó kết thúc như bỏ chạy
  (`World.finish_encounter/2` với kết quả "fled": quái nhả ra, giữ máu; đồng đội đánh tiếp), không phạt; nhật ký trận đồ sát ghi
  "Trận với … bị cắt ngang". Chỉ chặn khi người đó đang trong một trận đồ sát khác (`Slay.slaying?/1`).
- Người tấn công vẫn phải rảnh tay (không trong trận nào). Tự đánh của người bị đánh tự tắt như trước (bị đồ sát).

## Cân bằng cuối game (2026-10-17, anh chốt "ok như đề xuất")
- **A. Công quái vùng chuyển sinh** tách khỏi máu: máu vẫn × (1 + 0,4k), công × (1 + 0,15k) (`RULES.realms.atk_mult_per_realm`,
  `realms.json` thêm `atk_mult`, chúa tể × hệ số chúa tể). Trước đó công nhân cùng hệ số máu nên vùng 10 công ×5, giáp gần như vô dụng.
- **B. Ngọc vùng chuyển sinh**: 2 % + 1 %·k mỗi con (`jewel_per_realm` 0,004 → 0,01). Vàng đã nhân theo vùng nên giữ.
- **C. "Rơi quý thêm"** chỉ nhân tỉ lệ ra đồ; tỉ lệ Excellent / May mắn / Thần nhân không nhân nữa (trước nhân hai lần: nhiều đồ rơi hơn và mỗi món dễ quý hơn).
- **D. Dòng cộng thêm / Ngọc Sinh Mệnh**: mỗi dòng = 4 % công (vũ khí) hoặc thủ (món khác) gốc của món, ít nhất +4
  (`RULES.upgrade.life.per_line_pct`; `Engine.line_value/1`, client `lineVal`). Trước cộng phẳng +4 nên đồ bậc cao gần như không đáng ép dòng.
- **E. Né trong trận đánh quái** cộng buff né (Ảnh Bộ…) tối đa 85 % (`RULES.combat.dodge.max_with_buff`; `Engine.dodge_chance/2`). Trước buff cộng không trần.
- **F. MP kỹ năng** tăng 2 % mỗi cấp nhân vật (`skill_mp_per_level` 0,04 → 0,02): cấp 50 trước tốn ×2,96, nay ×1,98.
- Không làm (để sau): đường cong ép +N so với bậc đồ, định giá hiệu ứng kỹ năng.
- Mô phỏng (Kiếm Sĩ cấp 50, đồ bậc 11 +7 hai dòng, cánh cấp 3 +7, 200 trận mỗi loại quái), trước → sau:

  | Quái | Công | Máu mất mỗi trận thắng | Thua | Excellent / 100 con | Ngọc / 100 con |
  |---|---|---|---|---|---|
  | Vùng 1 | 462 → 379 | 3,5 % → 2,4 % | 0 → 0 | — | — |
  | Vùng 5 | 990 → 578 | 16,8 % → 6,4 % | 0 → 0 | 1,8 → 1,2 | 4 → 7 |
  | Vùng 10 | 1650 → 825 | 55 % → 27 % | 25 % → 0 % | 3,2 → 1,6 | 6 → 12 |
  | Chúa tể vùng 10 | 2970 → 1485 | — | 100 % → 83 % (không bình) | — | 30 → 60 |

- `mix hac_long.simulate 5 --seed 42`: cả 4 lớp vẫn hạ Hắc Long 5/5; Kiếm Sĩ "chỉ đánh" 508 → 451 trận, chết 6 → 1; các lớp khác xê dịch ít.

## Công cụ mô phỏng cả hành trình (2026-10-17, anh yêu cầu)
- `mix hac_long.journey` / `scripts/balance/journey.sh` (`HacLong.Game.Journey`, báo cáo `HacLong.Game.JourneyReport`): một bot
  chơi từ cấp 1 qua tối đa 10 lần chuyển sinh bằng đúng hàm của game (đánh, rơi đồ, ép, Ngọc Sinh Mệnh, Máy Hỗn Nguyên
  ghép cánh, nghỉ trọ, mua bình như bot thật, chuyển sinh). Chỉ là công cụ đo, không đổi luật game.
- Cách bot tự quyết (không có trong KB, em tự chọn cho công cụ): chọn bản đồ nhiều EXP nhất mỗi con trong các bản đồ dịch
  chuyển tới được (bản đồ thường bỏ nếu quái cao hơn mình quá 2 cấp), thua 2 trong 8 trận gần nhất thì tránh bản đồ đó 150 trận;
  chúa tể vùng chuyển sinh thử mỗi 40 trận (cấp ≥ 40); so đồ bằng điểm `công × máu hiệu dụng` (`Journey.score/1`);
  ép Ước Nguyện → +6, Tâm Linh → +9 (tắt bằng `--no-soul`), +10/+11 chỉ khi `--chaos-up`; giữ ngọc cho bậc cánh tiếp theo;
  chuyển sinh ngay ở cấp 50 sau khi hạ Hắc Long. Không mô phỏng: việc hằng ngày, sự kiện, tháp, chợ, tổ đội, PK, trùm thế giới.
- Lần chạy đầu (`--rebirths 10 --farm 1000 --seed 42`, Kiếm Sĩ), để anh xem:
  - mỗi chặng sau chuyển sinh vẫn ~470–530 trận (chặng đầu ~590): 15 điểm mỗi lần chuyển sinh và đồ giữ lại làm cấp 1–40 nhanh
    hơn ít (lượt / trận giảm 4,7 → 3), nhưng số trận gần như không đổi vì EXP cần lên cấp không đổi;
  - cấp 40 → 50 ở vùng chuyển sinh chỉ mất 3–5 trận (quái vùng cấp 52–150 cho EXP rất lớn);
  - cày ở các vùng cuối sau cấp 50: ~14 % trận thua, phần lớn do chúa tể (thua gần 100 %) và quái vùng 9–10;
  - ghép cánh 1 với món +5 chỉ 10 %: 7 lần thử đều trượt; ngọc Ước Nguyện hiếm nên đồ ép ít khi quá +5.

## Cân bằng ngọc, cánh, kinh nghiệm vùng chuyển sinh (2026-10-17, anh chốt "làm 1 2 3")
- **1. Kinh nghiệm quái vùng chuyển sinh** tính ở `stat_level` (50) × `xp_mult` = 1 + 0,2k (chúa tể × `boss_mult`)
  (`RULES.realms.xp_mult_per_realm`, `realms.json` thêm `xp_mult`, `Engine.make_monster/2`). Trước tính theo cấp hiện 52–150 × hệ số máu:
  quái vùng 10 cho ~54.700 kinh nghiệm (gấp 42 quái cấp 45), cấp 40 → 50 chỉ 4 con. Vàng vẫn theo cấp hiện.
- **2. Ngọc rơi** quái thường cấp ≥ 12: `JEWELS.monster_chance` 0,006 → 0,015 (~1 viên mỗi 67 con, 1 Ước Nguyện mỗi ~150 con).
  Ngọc vùng chuyển sinh (2 % + 1 %·k) giữ.
- **3. Ghép cánh cấp 1**: tỉ lệ gốc 0,10 → 0,25 (món +5 25 %, +7 35 %, trần 60 % giữ). Cánh 2, 3 giữ.
- Không làm (anh chưa chọn): kinh nghiệm / điểm theo số lần chuyển sinh, sức chúa tể.
- `scripts/balance/journey.sh --cls all --rebirths 10 --farm 1000 --seed 42`, trước → sau:

  | Lớp | Tổng trận | Trận cấp 40 → 50 mỗi chặng (vùng chuyển sinh) | Ép thành công | Món ép cuối (cao nhất) | Cánh |
  |---|---|---|---|---|---|
  | Kiếm Sĩ | 6442 → 7051 | 19 → 74 | 5 → 49 | +2 → +9 | không → không (9 lần trượt) |
  | Phù Thủy | 6452 → 6954 | 20 → 67 | 39 → 63 | +9 → +9 | có → có |
  | Tiên Nữ | 6439 → 6888 | 19 → 60 | 19 → 77 | +9 → +9 | có → có |
  | Đấu Sĩ | 6437 → 6916 | 19 → 62 | 3 → 94 | +2 → +9 | không → có |

  Chết ở vùng chuyển sinh tăng (Kiếm Sĩ 6 → 64 trên ~740 trận) vì giờ phải đánh ở đó thật; cày sau cấp 50 thua ít hơn (Kiếm Sĩ 137 → 113 / 1000) nhờ đồ ép cao hơn.

## Thú cưng: sức cắn riêng, cấp 20, cho ăn, thuần phục vùng chuyển sinh (2026-10-17, anh chốt "làm hết, nhưng thú không quá mạnh")
- **A. Sức cắn riêng mỗi thú** (`PETS.bite`, 15 % → 30 % đòn thường, thú đắt mạnh hơn) thay cho sức cắn chung 25 %. Tỉ lệ cắn
  30 % + 0,5 %/cấp (trước 35 % + 2 %/cấp), sức cắn + 0,8 %/cấp (trước + 2 %/cấp), Cắn Xé × 1,6 (trước × 2), Liếm Vết Thương 4 % (trước 5 %).
- **B. Móc Túi** lấy 10 % số vàng con quái rơi (trước cấp quái × 3: quái vùng chuyển sinh cấp 150 làm vàng gấp đôi).
- **C. Thuần phục** cả quái bản đồ phụ và vùng chuyển sinh (trừ trùm, chúa tể vùng chuyển sinh). Vùng k: công +3 % + 0,5 %·k,
  sức cắn 15 % + 1 %·k, giá × (1 + k). Thú thuần có 2 kỹ năng: Cắn Xé (cấp 5), Húc Ngã (cấp 15).
- **D. Cấp tối đa 10 → 20** (1.900 trận), chỉ số cộng +5 %/cấp (trước +10 %/cấp, nên cấp 20 ≈ cấp 10 cũ); kỹ năng thứ hai (`PETS.skill2`)
  ở cấp 15. **Cho ăn** ở Người Nuôi Thú (lệnh `pet_feed`, protocol thêm lệnh): 500 × cấp² vàng → +20 trận cho thú đang dắt.
  Thành tựu "Bậc Thầy Thuần Thú" (cấp tối đa) giờ cần cấp 20.
- **E.** Menu → Thú cưng và Người Nuôi Thú hiện tỉ lệ cắn, sức cắn, hai kỹ năng (đã học / khóa), giá cho ăn (`Engine.view/1` thêm
  `pets`, `tameable`, `taming`); Kho Đồ thêm mục Thú cưng.
- Đo (Kiếm Sĩ cấp 50, đồ +7, 300 trận với quái vùng 7; không thú: 6,1 lượt, mất 40 % máu), trước → sau:

  | Thú | Trước cấp 10 | Sau cấp 10 | Sau cấp 20 |
  |---|---|---|---|
  | Ác Quỷ Daemon (120.000) | 4,2 lượt, 23 % máu | 4,8 lượt, 28 % | 4,1 lượt, 23 % |
  | Chó Săn (3.000) | 4,5 lượt, 25 % | 5,2 lượt, 33 % | 4,9 lượt, 26 % |
  | Thú thuần quái vùng chính | 4,4 lượt, 25 % | 5,4 lượt, 33 % | 5,2 lượt, 28 % |
  | Thú thuần quái vùng 10 | — | 4,7 lượt, 27 % | 4,5 lượt, 23 % |
  | Sóc Túi: vàng mỗi con (970 khi không thú) | 1.980 | 1.244 | 1.334 |

  Thú mạnh nhất ở cấp 20 chỉ ngang cấp 10 cũ; thú đắt giờ hơn thú rẻ rõ rệt.

## Mô phỏng hành trình có thú cưng (2026-10-17)
- `mix hac_long.journey` cho bot nuôi thú (`--no-pets`, `--no-feed` để tắt): mua / thuần phục con mạnh hơn hẳn (≥ 10 %) khi giá ≤ 30 %
  vàng dư, dắt con mạnh nhất (điểm = phần cắn trung bình mỗi lượt + công + nửa thủ / máu cộng thêm), cho ăn khi vàng dư > 20 lần giá.
  Báo cáo ghi thú ở mỗi mốc, vàng tiêu cho thú, diễn biến mua / thuần / đạt cấp 5, 10, 15, 20.
- Kiếm Sĩ, 10 lần chuyển sinh + cày 1000 trận, seed 42: không thú → có thú: 7051 → 6880 trận, chết 204 → 55, lượt / trận các chặng
  sau 4,2 → 3,3. Bot mua Cừu Bông ở cấp 41 (vàng đầu game eo hẹp), Bằng Mã Lửa (40.000) ở chặng 1, thú đạt cấp 20 sau ~1.850 trận
  dắt theo; vàng dư không đủ để cho ăn (cần > 20 lần giá).

## Ép +7 → +11 chênh lệch lớn, +10/+11 không vỡ (2026-10-17, anh yêu cầu, em đề xuất số)
- +10, +11 (Máy Hỗn Nguyên) thất bại **về +0, không vỡ đồ** (`fail: "reset"`, không cần xác nhận nữa); tỉ lệ giảm: +10 50 % → **35 %**,
  +11 45 % → **25 %** (May mắn vẫn + 25 %). +7 → +9 giữ 50 %.
- Chỉ số cộng theo bảng `eff` của từng bước trong `UPGRADE` (`Engine.upgrade_eff/1`): cộng = eff × 8 % × chỉ số gốc món.

  | Cấp | +6 | +7 | +8 | +9 | +10 | +11 |
  |---|---|---|---|---|---|---|
  | Trước (% chỉ số gốc) | 48 | 56 | 64 | 72 | 88 | 104 |
  | Sau | 48 | 62 | 80 | 104 | 140 | 190 |
  | Bước nhảy sau (trước) | | +14 (+8) | +18 (+8) | +24 (+8) | +36 (+16) | +50 (+16) |

  +1 → +6 không đổi. Cánh: % sát thương / hấp thụ theo cấp vẫn như cũ (`effective_level/1`, từ +10 gấp đôi), chỉ phần thủ của cánh theo bảng mới.
- Mô phỏng hành trình giữ mặc định không ép +10/+11 (`--chaos-up` để bật): seed 42 bật thì bot thử +10 hai lần đều trượt, vũ khí +9 về +0.

## Ép +10/+11 khác biệt, cánh theo bậc (2026-10-17, anh chốt; thay cho mục "Ép +7 → +11 chênh lệch lớn" ngay trên)
- Đồ: +1 → +9 như cũ (8 %/cấp, +9 = 72 %); **+10 = 120 %, +11 = 180 %** chỉ số gốc (`UPGRADE.steps[].eff` 15 / 22,5).
- Tỉ lệ: +10 35 %, +11 25 %, thất bại về +0 (không vỡ). **May mắn theo bước** (`UPGRADE.steps[].luck`): +7 → +9 cộng 25 % (75 %),
  +10 / +11 chỉ cộng 10 % (45 % / 35 %) — May mắn dễ có (đồ rơi 10–35 %, Pha May mắn) nên không để +11 thành 50 %.
- Cánh (`RULES.wing_upgrade`, `Engine.wing_up/3`; bỏ `combat.wing_per_level`):
  - sát thương mọi bậc: +2 %/cấp tới +9, lên +10 thêm 12 %, lên +11 thêm 15 % (+11 = +45 %; cánh 3 +11 gây thêm 70 %);
  - hấp thụ theo bậc: cánh 1 +0,5 %/cấp, +3 %, +5 %; cánh 2 +0,75 %/cấp, +5 %, +7 %; cánh 3 +1 %/cấp, +7 %, +9 %; trần 50 %
    (+9 / +10 / +11: cánh 1 14,5 / 17,5 / 22,5 %, cánh 2 21,75 / 26,75 / 33,75 %, cánh 3 34 / 41 / 50 %); cánh 2 hấp thụ gốc 18 % → 15 %;
  - phòng thủ cánh theo bảng eff như đồ.
- Ảnh hưởng người chơi hiện có: đồ +10 / +11 mạnh lên; cánh đang ép giảm hấp thụ (vd cánh 3 +9 43 % → 34 %, cánh 2 +9 36 % → 21,75 %).

## Tầng Tháp / Quảng Trường / Lâu Đài / Kalima: quái đi lang thang, hiệu ứng bản đồ (2026-10-17, anh báo)
- Quái trên tầng riêng (`p.tower.monsters`) đi lang thang như bản đồ chung: Session hẹn `:tower_wander` mỗi `:wander_ms` (1,2 s) khi
  đang ở tầng và có tab mở, không trong trận, không bị giao dịch giữ; `Tower.wander/4`: mỗi con 35 % đi một ô sang ô trống `.`,
  không đè quái khác, không vào ô người chơi; trùm tầng (`elite`) đứng yên. Vị trí mới đẩy cho client như mọi thay đổi nhân vật.
- Hiệu ứng bản đồ (lá, tuyết, mưa, tro, sương) bật cả trên tầng, theo nền của tầng; không có ngày đêm (trong nhà).

## Chuyển sinh: thêm kinh nghiệm, điểm, điều kiện chúa tể (2026-10-17, anh chốt A + C, 25 điểm)
- **A.** Kinh nghiệm lên cấp × (1 + `character.rebirth_xp_pct` × số lần đã chuyển sinh), `rebirth_xp_pct` = 0,25
  (`Engine.xp_to_next/2`, `xp_need/1`; trần EXP trùm thế giới cũng theo `xp_need`).
- **C.** Từ lần chuyển sinh `rebirth_lord_from` (1): muốn chuyển sinh lần n + 1 phải từng hạ chúa tể vùng chuyển sinh n
  (đếm trong sổ quái; `Engine.rebirth_need/1`, `realm_lord/1`). Thẻ chuyển sinh ở Trưởng Làng ghi chúa tể còn thiếu và ẩn nút.
- **Điểm:** 15 → 25 điểm tiềm năng mỗi lần chuyển sinh (`rebirth_points`).
- Cả ba số sửa được trong `priv/game_data/rules.json` (`character`), khởi động lại server để có hiệu lực.
- Mô phỏng (seed 42, `tmp/journey_ac`): mỗi lớp ~12 900–16 200 trận (trước ~5 900), mỗi chặng 593 → ~1 760 trận; Kiếm Sĩ / Tiên Nữ chết
  ~13 lần. Pháp Sư kẹt chúa tể vùng 9 (thua 138 trận), Thuật Sĩ kẹt vùng 7–8 (thua ~290 trận): đánh một mình chúa tể vùng 7–10
  gần như không thắng (thử 200 trận ở cấp 50: Kiếm Sĩ 0 %, Pháp Sư 1 %, Thuật Sĩ 0 %). Sức chúa tể: đang hỏi anh
  (giữ khó để đánh cùng người khác hay giảm theo vùng).

## Vùng chuyển sinh 5 bản đồ (2026-10-17, anh yêu cầu "thêm mỗi vùng 4 bản đồ", chốt quái mạnh dần, chúa tể ở bản đồ 5)
- `RULES.realms.maps_per_realm` = 5, `depth_step` = 0,2 (version 4), sinh bằng `scripts/gen_realms.py`.
- Bản đồ 1 `realm_KK` giữ như cũ (cửa vào, Đài Phúc Lành, cổng vùng trước / sau), thêm cổng mép dưới vào `realm_KK_2` → … →
  `realm_KK_5` (tên "<vùng> 2…5"); bản đồ 2–5 không có Đài Phúc Lành. Vào bằng cổng hoặc Chọn bản đồ, cùng điều kiện vùng.
- Quái: 3 loài của vùng; bản đồ thứ n đánh như vùng k + 0,2 × (n − 1): hệ số máu / công / kinh nghiệm, `rich` (rơi đồ), ngọc
  và cấp hiện (+2 mỗi bản đồ) nội suy về phía vùng k + 1, nên bản đồ 5 vẫn yếu hơn bản đồ 1 vùng sau. (Đề xuất ban đầu
  +5 % / bản đồ; nội suy để vùng cao không vượt vùng sau — ví dụ vùng 9 bản đồ 5 +5 % × 4 sẽ mạnh hơn vùng 10.)
  Quái bản đồ 1 giữ id cũ (sổ quái, thú đã thuần không đổi); bản đồ sau `r<k>_<loài>_<n>` (`depth: n`), hình tô tối dần.
- Chúa tể dời sang bản đồ 5, sức vẫn theo vùng k, đánh dấu `lord: true` (trước nhận diện bằng `rich > k`, nay bản đồ sâu có
  `rich` lẻ nên đổi sang cờ: `Engine.realm_lord/1`, thú cưng, tháp, mô phỏng). Tháp tầng 61–160 chỉ dùng quái bản đồ 1.

## Mô phỏng hành trình: leo tháp, ép +10/+11 ở chặng cao (2026-10-17, anh yêu cầu mô phỏng đầy đủ hơn)
- Trước đó mô phỏng không leo tháp (không có kỹ năng tháp) và không ép +10/+11, nên nhân vật chuyển sinh cao yếu hơn người
  chơi thật. Thử chúa tể với cùng nhân vật (200 trận, chúa tể giữ nguyên sức): Pháp Sư chúa tể vùng 9 0 % → tháp 100: 84 %,
  +9 đủ 4 dòng + tháp 100: 98,5 %; Thuật Sĩ chúa tể vùng 8 0 % → tháp 50: 62 %, +9 + tháp 100: 99,5 %.
- `Journey` thêm: leo Tháp Vô Tận mỗi `tower_every` (300) trận từ cấp `tower_level` (30), từ tầng bắt đầu cao nhất đã mở,
  tối đa `tower_floors` (30) tầng / lần, dừng khi máu < 50 % sau một tầng hoặc thua; dùng `Tower.build/2`,
  `Tower.battle_monster/1`, `Tower.climb/1` (thưởng, ngọc mỗi 10 tầng, kỷ lục mở kỹ năng tháp). Ép +10/+11 tự bật từ lần
  chuyển sinh `chaos_from` (5). Tùy chọn `--no-tower`, `--tower-every`, `--tower-floors`, `--chaos-from`.
- Kết quả (seed 42, `tmp/journey_full`, 5 bản đồ / vùng, chúa tể giữ nguyên sức): mọi lớp xong 10 lần chuyển sinh trong
  12 200–12 800 trận (~16–20 giờ đánh), chết 8–22 lần; hạ chúa tể 26–32 lần, thua 3–6; kỷ lục tháp 49–59. Không còn chặng
  kẹt → **giữ nguyên sức chúa tể** (khó với người chơi chưa leo tháp / ép đồ, đúng ý ban đầu).

## Bot chọn kỹ năng, uống mana (2026-10-17, anh "sửa 2 điểm trên")
- (Bản đầu thêm công thức đổi 2 Tâm Linh → 1 Ước Nguyện; anh không muốn đổi ngọc → bỏ, thay bằng chỉnh tỉ lệ rơi, mục dưới.)
- Tiên Nữ ở tháp 100 thua chúa tể nhiều hơn tháp 50: không phải mất kỹ năng hồi máu (bộ vẫn có Phúc Lành) mà do MP — kỹ năng
  tháp 60–100 tốn 55–79 MP ở cấp 50, Tiên Nữ / Kiếm Sĩ chỉ có 83–113 MP; bot chỉ uống mana khi MP < 30 %. Sửa bot
  (`Brain.fight/1`): còn kỹ năng hết hồi chiêu mà không đủ MP thì uống bình mana; `Brain.loadout/2`: bỏ kỹ năng tốn hơn MP tối
  đa, giữ một kỹ năng hồi / hút máu, còn lại hệ số cao nhất. Tiên Nữ tháp 100 vs chúa tể vùng 9: 21 % → 54 % (tháp 50: 83 %).

## Tỉ lệ rơi Ước Nguyện (2026-10-17, anh: không đổi ngọc, chỉnh tỉ lệ rơi)
- Trọng số loại ngọc (`JEWELS.weights`, upgrade.json): Ước Nguyện 50 → **60**, Tâm Linh 35 → **25** (Hỗn Nguyên 15, Sinh Mệnh 10
  giữ nguyên, tổng không đổi nên số ngọc rơi như cũ). Mỗi viên ngọc rơi: Ước Nguyện 45 % → 55 %, Tâm Linh 32 % → 23 %.
- Lý do: mô phỏng đầy đủ thừa 33–56 Tâm Linh cuối hành trình, Ước Nguyện cạn nên giáp / trang sức kẹt +0…+4.

## MP kỹ năng tháp theo lớp (2026-10-17, anh chốt phương án B)
- Kiếm Sĩ / Tiên Nữ cộng Năng lượng chỉ được MP (không thêm công), MP cấp 50 ~80 / ~113, trong khi kỹ năng tháp tầng 100 tốn
  79 MP ở cấp 50. `RULES.tower_skills.mp_mult` = {dk: 0,5, elf: 0,6} nhân MP **kỹ năng tháp** (có `floor`) của lớp đó; kỹ
  năng lớp và lớp khác giữ nguyên (`Engine.skill_mp/2`, client `Logic.skillMp` nhận hệ số qua `RULES.towerSkills.mp_mult`).
  Kiếm Sĩ cấp 50: kỹ năng tầng 100 79 → 40 MP; Tiên Nữ 79 → 47 MP.
- Sổ ngọc mô phỏng (`JourneyReport` mục "Sổ ngọc"): mỗi lớp nhận ~250 Ước Nguyện cả hành trình, dùng 150–210 để ép +1…+6 — đủ
  ~40 món +6, nhưng đồ cuối vẫn +0…+4 vì mỗi chặng chuyển sinh rơi đồ bậc cao hơn, thay món đã ép. Bot đã thử ém ngọc (món phụ
  chỉ ép khi cấp ≥ 45 hoặc đánh vất vả) và thay đồ khắt khe hơn: tốn ngọc ít hơn nhưng chết nhiều gấp 3–10 lần → giữ mặc định
  (thay khi hơn 5 % + 2 % mỗi cấp ép). **Anh chốt (a): giữ nguyên** — đồ ép cao "dính" ở chặng cuối như MU; tỉ lệ Ước Nguyện 60 /
  Tâm Linh 25 giữ; không thêm chuyển cấp ép.

## Máy Hỗn Nguyên: Pha Excellent / May mắn thất bại giữ món (2026-10-17, anh: "cánh thì mất, còn lại không mất đồ")
- Công thức `mode` (Pha Excellent, Pha May mắn) thất bại: **giữ món đồ** (cấp ép, dòng không đổi), chỉ mất nguyên liệu + vàng;
  không hỏi xác nhận nữa. Công thức ra món mới (ghép cánh 1 / 2 / 3) vẫn mất món đồ bỏ vào (`Chaos.transform/4`).

## Tự đánh: thêm "Tất cả quái", đổi tên "Quái hợp cấp" (2026-10-17, anh yêu cầu)
- `AutoHunt` thêm `target: "all"` (mọi quái trên bản đồ), **mặc định mới**. `"level"` giữ nguyên cách lọc (cấp ≤ cấp mình + 1,
  không có thì mọi quái) nhưng đổi tên hiển thị "Quái không cao hơn mình (≤ cấp + 1)" — tên cũ "Quái hợp cấp" gây hiểu nhầm vì
  ở cấp cao / vùng chuyển sinh gần như đánh tất cả. Cài đặt đã lưu (`auto_cfg`) giữ lựa chọn cũ của người chơi.

## Quái sự kiện theo chuyển sinh (2026-10-17, anh "theo e đề xuất")
> Thay bởi "Sự kiện đánh chung theo phòng" (2026-10-26): hệ số giữ nguyên, nhưng `k` là mốc của phòng / tổ đội, không còn
> theo người đánh.

- Quái sự kiện làm cho cấp 35–50 chưa chuyển sinh (mạnh nhất ~×1,8), người chuyển sinh cao đánh quá dễ. `RULES.event_scale`:
  với k lần chuyển sinh của **người đánh** (tối đa `max_rebirths`): máu / thủ × (1 + 0,4k), công × (1 + 0,15k) — như vùng
  chuyển sinh — kinh nghiệm / vàng × (1 + 0,2k). `Engine.scale_event/1` gọi ngay khi vào trận: Quảng Trường Quỷ, Lâu Đài Máu,
  Kalima (trước `Tower.resume_hp`), bản đồ sự kiện (Hỗn Chiến Thành, Vương Miện) và quái vàng Golden Invasion (`World.encounter/3`).
- Đề xuất ghi "theo trung bình người trong phòng"; làm theo **người đánh** vì mỗi người đánh bản quái riêng (máu quái trên bản đồ
  chung lưu theo %), ai chuyển sinh nhiều gặp quái mạnh hơn, người mới vẫn đánh được. Trùm thế giới (máu chung cả server) và tháp
  (đã mạnh theo tầng) không áp.

## Bỏ Menu → Hành trình (2026-10-17, anh "ok làm đi")
- Mục Hành trình (tàn dư tab cũ: hồi máu, 6 trùm vùng, hết bình, giờ trùm thế giới, thẻ Chiến thắng) bỏ khỏi Menu.
- Giữ 2 phần có ích: **"Mục tiêu kế tiếp"** (Menu → Nhiệm vụ và Trưởng Làng): chưa chuyển sinh và dưới cấp tối đa → trùm vùng kế
  tiếp; sau đó → lên cấp tối đa / hạ chúa tể (kèm tên bản đồ, `view.rebirthNeed.map`) / đủ điều kiện chuyển sinh; chuyển sinh tối
  đa thì ẩn. **Giờ trùm thế giới xuất hiện** ở Bảng Tin và Menu → Nhiệm vụ.

## Cài đặt: tự hủy đồ rơi (2026-10-17, anh yêu cầu)
- Menu → Cài đặt thẻ "Tự hủy đồ rơi": bật thì món trang bị rơi (`Engine.gear_drop`) không thuộc loại nào trong danh sách "Giữ
  lại" bị bỏ ngay, không vào túi, ghi "🗑 Tự hủy …" — áp cả đánh tay lẫn tự đánh. Loại giữ lại và luật như lọc đồ của tự đánh
  (`AutoHunt.good?/3`: Excellent, Thần, May mắn / Kỹ năng, từ `keep_opt_min` dòng, tốt hơn đồ đang mặc, mặc được); nhẫn, dây
  chuyền, cánh, ngọc, nguyên liệu luôn giữ; đồ trùm rơi lần đầu (`boss_gear`) không lọc.
- Lệnh `loot_filter {on, keep}`; lưu theo nhân vật trong `auto_cfg["filter"]` (cột có sẵn, không cần migration); bật tự đánh
  không ghi đè mục này.

## Cài đặt: bỏ nút "Chơi lại từ đầu" (2026-10-17, anh hỏi "có cần không, không thì bỏ")
- Mỗi tài khoản một nhân vật; nút xóa vĩnh viễn toàn bộ tiến trình (cấp, đồ, kho, ngọc, chuyển sinh) không hoàn tác được, dễ bấm
  nhầm, và lợi ích duy nhất (đổi lớp / chơi lại) làm được bằng tài khoản mới. Bỏ nút và trạng thái xác nhận khỏi `ui.js`.
- Lệnh server `reset` (`commands.ex`) giữ lại cho test / quản trị; client không còn gửi.

## Icon ứng dụng (2026-10-17, anh yêu cầu "thêm avatar hình cho game")
- Ô tắt trình duyệt / màn hình chính hiện trống vì `favicon.ico` là ảnh trong suốt mặc định. Icon mới: hình trùm **Hắc Long**
  (`monsters/shadow_dragon.png`, CC0) phóng to kiểu pixel trên nền trắng, sinh bằng `node e2e/app_icons.mjs`.
- `priv/static/app/`: `icon-192/512.png`, `icon-maskable-512.png` (Android cắt hình), `apple-touch-icon.png` (iPhone),
  `favicon-32.png`; `favicon.ico` 64×64. `manifest.json` (tên, màu, icon; "Thêm vào màn hình chính" mở toàn màn hình).
  `static_paths` thêm `app`, `manifest.json`.
- Bản 2 (2026-10-18, anh "theo em đề xuất"): Chrome không hiện icon thẻ (giữ icon trống cũ), Brave vẽ rồng nhỏ, tối. Icon thành
  hình vuông kín nền tím sáng hơn, không viền / lề, rồng gần kín ô (trình duyệt, máy tự bo góc / cắt tròn; maskable vẫn chừa
  vùng an toàn). `favicon.ico` là ICO thật 16/32/48 (trước là PNG đổi đuôi). Đường dẫn icon / manifest thêm `?v=2` để trình
  duyệt tải lại; đổi hình lần sau thì tăng số này.
- Bản 3 (2026-10-18, anh "nền trắng ok hơn đen"): nền icon trắng (giữa trắng, mép tím rất nhạt), bóng rồng xám nhẹ thay ánh
  đỏ; đường dẫn `?v=3`.

## Quản trị: lệnh `reset_stats` (2026-10-18, anh "làm 1 thôi")
- Công thức "nhân vật admin tối đa" cộng dồn lên điểm / chỉ số đã cày nên mạnh hơn người chơi thật. Lệnh mới `reset_stats`
  (nút **Đặt lại chỉ số** ở Chỉnh nhân vật, hỏi xác nhận): chỉ số về gốc của lớp, điểm tiềm năng **đặt** bằng
  (cấp − 1) × điểm mỗi cấp + số lần chuyển sinh × `rebirth_points` (chỉ lên cấp và chuyển sinh cho điểm), chưa cộng.
- `docs/ADMIN_GUIDE.md` §6: `set_rebirths 10` → `set_level 50` → `reset_stats` (495 điểm, Thuật Sĩ Kiếm 593), bỏ
  `add_points 300` / `add_stats`; thêm đoạn tự chia điểm theo tỉ lệ gợi ý từng lớp (chỉ cho chính mình). Sửa "+3 điểm mỗi cấp"
  thành đúng 5 (Thuật Sĩ Kiếm 7). Vàng / đồ vẫn cộng thêm (anh chỉ chọn mục 1).

## Đổi chữ "đồ hiếm" thành "trang bị" (2026-10-18, anh "đồ chữ trắng, xanh vẫn được xem là đồ hiếm")
- Từ B-15 mọi trang bị rơi ra là một món riêng (có `uid`, dòng cộng thêm), nên "túi đồ hiếm" thật ra là túi trang bị: đồ trắng,
  xanh cũng nằm đó. Đổi mọi chữ người chơi thấy: "Túi trang bị đầy…", "Trang bị x/20" (Túi đồ, Tủ Đồ), lọc chợ "Trang bị",
  thư "Túi trang bị đầy: …"; bản tiếng Anh "Gear bag". Đồ Excellent / Thần vẫn có nhãn riêng. Tên nội bộ (`gear_log`, đối
  soát, tài liệu quản trị) giữ nguyên.

## Túi trang bị 40 (2026-10-18, anh "làm như em đề xuất")
- Giới hạn túi trang bị (món chưa mặc) từ số cứng 20 trong `Gear` (có từ thời túi chỉ chứa đồ hiếm) chuyển vào
  `rules.json` `RULES.loot.gear_bag`, tăng lên **40**: mọi món rơi giờ đều vào túi, ~32 món / giờ cày nên 20 đầy chưa tới
  một giờ. Client đọc `RULES.gearBag` như cũ. Tủ Đồ (20, mở rộng bằng vàng) không đổi.

## Deploy: truyền `HL_BOTS` vào container (2026-10-18)
- `docker-compose.yml` chưa truyền `HL_BOTS` nên đặt trong `.env` không có tác dụng (luôn 20 bot). Thêm `HL_BOTS: ${HL_BOTS:-}`;
  `config/runtime.exs` coi giá trị rỗng là chưa đặt (lấy `RULES.bots.count`). `.env.example`, `DEPLOY.md` ghi cách đặt.

## Bot mặc định 0 (2026-10-18, anh yêu cầu)
- `rules.json` `RULES.bots.count` 20 → **0**: server không chạy bot trừ khi đặt `HL_BOTS` (vd. `.env` `HL_BOTS=10`). Bot cũ
  trong database giữ nguyên, chỉ không chạy.

## Trang bị luôn là món riêng (2026-10-18, anh "làm đi")
- Trước: trang bị mua ở cửa hàng / thưởng / admin "Đồ thường" nằm xếp chồng trong `inv` (không tính túi), còn đồ rơi là món
  riêng (tính túi) → cùng một món mà hai kiểu, mua vô hạn không giới hạn túi. Nay mọi trang bị (vũ khí, giáp, khiên, nhẫn,
  dây chuyền, cánh) là **món riêng** trong túi trang bị (`Engine.add_item/3` → `Gear.add/2`, 0 dòng, túi đầy thì gửi Hộp
  thư); bình, ngọc, nguyên liệu, vé vẫn xếp chồng. Mua trang bị khi túi đầy bị từ chối. Đồ khởi đầu đang mặc cũng là món riêng.
- Dữ liệu cũ (`Engine.instance_gear/1`, chạy lúc nạp nhân vật, sau `split_upgrades`): đồ đang mặc mã loại → món riêng; chồng
  trang bị trong túi → từng món (dư thì `mail_out` → Hộp thư, không mất); chồng trang bị trong Tủ Đồ → món cất tủ.
- Lệnh gửi mã loại (`equip` / `sell` / `discard` / `lock` với `"item_1_0"`, công cụ / test cũ) dùng món riêng cùng loại đầu
  tiên trong túi (`Engine.bag_uid/2`). Thư cũ có trang bị mã loại cũng cần chỗ túi khi mở.
- Tab Quản trị: "Đồ thường (bình, ngọc, nguyên liệu, vé…)" không còn liệt kê trang bị; trang bị tặng ở "Trang bị".

## Quản trị `clear_bag` + chỉ số món đồ xuống dòng (2026-10-18, anh yêu cầu)
- Lệnh `clear_bag` (nút "Hủy trang bị trong túi", hỏi xác nhận): xóa mọi trang bị trong túi trang bị, cả món khóa và cấp ép
  của chúng; đồ đang mặc, đồ cất Tủ Đồ, bình / ngọc / nguyên liệu giữ nguyên.
- Bảng chi tiết món đồ (và Thư viện): mỗi chỉ số chính một dòng (cánh: phòng thủ / sát thương / nhận sát thương / lớp; nhẫn:
  máu / phòng thủ) thay vì nối " · ". Danh sách gọn (cửa hàng, chợ) vẫn một dòng. Tab Nhân vật / hồ sơ: dòng Cánh tách
  "+x% sát thương" và "−y% nhận" thành hai dòng.
- Form gửi quà (riêng / mọi người): mục "Đồ thường (bình, ngọc, nguyên liệu, vé…)" không còn liệt kê trang bị; trang bị gửi
  ở mục "Trang bị" (chọn món một dòng riêng, rồi số dòng "0–4 dòng", +N, số lượng). Giữ hai mục vì trang bị cần dòng / +N,
  đồ xếp chồng chỉ cần số lượng.
- Tab Quản trị → Trang bị: ô "dòng phụ cánh" chỉ hiện khi món chọn là cánh có dòng phụ (bậc trong `wing_options.by_tier`,
  hiện là cấp 2–3), ghi số của bậc đó (vd. "Cánh: máu tối đa +120"); client nhận bảng qua `RULES.wingOptions`.
- Tab Quản trị → Trang bị: ô tick Excellent chỉ hiện nhóm hợp món đang chọn (vũ khí / dây chuyền → "Excellent vũ khí /
  dây chuyền"; giáp, mũ, quần, găng, giày, khiên, nhẫn → "Excellent giáp / khiên / nhẫn"; cánh → không có), "Kỹ năng" chỉ
  với vũ khí, "Đồ Thần" chỉ với món thuộc bộ; đổi món thì bỏ tick các ô bị ẩn. Server `give_gear` cũng từ chối Excellent
  trên cánh (như rơi đồ: cánh không ra Excellent).
- Bộ hình Pixel: quần thay hình chân nhân vật Dungeon Crawl (`player/legs`, bị cắt / phóng nên xấu) bằng **CC0 Leggings
  Icons** (AntumDeluge, CC0, anh tải gửi; 9 hình 32×32 ở `assets_src/pixel_extra/leggings/`, nguồn trong `SOURCES.md`).
  `scripts/pixel_icons.py` đọc "extra:leggings/…" từ thư mục đó; dãy hình: Pháp Sư vải → áo choàng → quần lụa → giáp quỷ,
  Tiên Nữ da → lá rừng → giáp xanh, còn lại vải → da → xích → giáp tấm → giáp thép → giáp quỷ. Bỏ `e2e/crop_icons.mjs`.
- Bộ hình Pixel: cánh (trước dùng biểu tượng SVG) dùng đôi cánh Draconian của Dungeon Crawl (`player/drcwing`, CC0, anh
  chỉ nguồn), ghép sát hai cánh + căn giữa, để ở `assets_src/pixel_extra/wings/`. Màu theo lớp / bậc 1→3: Chiến Binh nâu →
  đỏ → tím, Pháp Sư trắng → vàng → xanh nhạt, Tiên Nữ lục → đốm → trắng, Đấu Sĩ xám → tím → đen.
- Hình MU (`mix hac_long.icons`): mũ (`item_7_*`), bình / ngọc (`item_14_*`) sau khi cắt viền được chừa thêm viền trong suốt
  (`-extent 118%`) để món đồ chiếm ~85% khung. Hình gốc của các món này chỉ ~20–60 px nên bị phóng 2–3 lần trên màn hình
  nét và nhòe; chừa viền làm món đồ nhỏ đi chút trong ô nhưng bớt nhòe (anh xem ảnh trước / sau và đồng ý). Máy chủ chạy lại
  `mix hac_long.icons` (hoặc `scripts/setup_items.sh`) để có hình mới.
- Hình MU mũ / bình / ngọc: đổi mức chừa viền từ ~85% sang **~75%** khung (`-extent 133%`, anh chọn).
- (anh "ok làm đi") **Thêm Kiếm Tổng Lãnh Thiên Thần** (Sword of Archangel, `0/19`) làm kiếm phụ bậc 11 cho Kiếm Sĩ + Đấu
  Sĩ (`item_0_19`, cấp 47, công 145, cùng giá / chỉ rơi như các món phụ bậc 11; yêu cầu str 49 agi 18) — B-17 từng bỏ vì
  trùng hình với đồ trùm Thánh Kiếm Diệt Long (`relic`). Không còn hình kiếm MU nào chưa dùng (`0/32`–`0/35` là găng đấm,
  `2/22` trống), nên `relic` giữ hình `0/19` nhưng luôn lấy **bản phát sáng** (`icon_variant: "e"` trong `items.json`, client
  `ownIcon`). Công thức nhân vật tối đa (ADMIN_GUIDE §6): vũ khí Kiếm Sĩ đổi từ Kiếm Lửa Lượn sang Kiếm Tổng Lãnh Thiên Thần.
- Công thức nhân vật tối đa (ADMIN_GUIDE §6) dựng theo **tên** (`NAME`, trống = chính mình): lớp lấy từ nhân vật được dựng
  (`lookup` trả thêm `character.cls`), không theo admin; chia điểm bằng `add_stats` + `add_points` (lệnh quản trị) thay cho
  lệnh người chơi `alloc`, nên dựng được cho người khác, online hay offline. Console in "Dựng cho: …" để kiểm đúng người.
- (anh "theo e đề xuất hết") **Bà Lang: đồ uống thay pha bình máu; món ăn giảm % kéo dài trận.**
  - Bỏ 6 công thức pha / nấu bình máu ở Bà Lang (bình vẫn mua ở Bà Lang). Thay bằng 4 đồ uống (`items.json`, `drink: true`,
    `slot: "food"`): Bia Thảo Dược (Thảo Dược ×3) vàng +8 %; Rượu Thuốc (Thảo Dược ×2 + Linh Chi) máu +6 %; Rượu Linh Chi
    (Linh Chi ×2) EXP +8 % — 30 trận; Rượu Long Huyết (Linh Chi ×3 + Cá Chép Vàng, nghề cấp 3) công +4 %, thủ +4 %, 40 trận.
    Pha cần cấp nghề Nấu ăn (`Crafting.brew/2`; sau đó đổi thành không cộng kinh nghiệm nghề, mục dưới).
  - Đồ uống nằm **ô riêng** `characters.drink` (migration `20261108000000_add_drink`), cộng dồn với món ăn; uống món khác thì thay.
  - Món ăn Bác Đầu Bếp (trước 10–20 % trong 5–10 trận, hết rất nhanh khi tự đánh): Chả Cá công +5 % 30 trận, Bánh Mì Cá thủ
    +6 % 30 trận, Bánh Xèo Lươn máu +6 % công +4 % 40 trận, Mâm Cỗ Cá Vàng EXP +10 % vàng +5 % 50 trận — ngang Đài Phúc
    Lành (+5 %, 30 trận). Hình đồ uống: chai thuốc CC0 của Dungeon Crawl (`assets/food/`, `CREDITS.md`).
- (anh "ok làm đi") **Nghề Nấu ăn chậm lại; món cá vàng mạnh hẳn.** Cá Chép Vàng cắn câu 1 % (hồ sâu 2 %), ~7–14 phút câu một
  con, nên hai món cần nó phải đáng công:
  - Mâm Cỗ Cá Vàng: EXP +10 %, vàng +10 %, công / thủ / máu +5 %, **100 trận**. Rượu Long Huyết: công +8 %, thủ +8 %, máu +5 %,
    **80 trận**. Hai món cùng lúc: +13 % công / thủ, +10 % máu. Món thường giữ nguyên.
  - Ngưỡng nghề Nấu ăn `RULES.crafting.cook_levels` = 0 / 20 / 60 / 120 / 200 (trước dùng chung `levels` 0 / 5 / 15 / 30 / 50 với
    Rèn; Rèn giữ nguyên). Kinh nghiệm theo công thức (`xp` trong `recipes.json`): Chả Cá, Bánh Mì Cá 1; Bánh Xèo Lươn 2; Mâm Cỗ 5;
    **pha đồ uống 0** (chỉ nấu ở Bác Đầu Bếp mới lên nghề). Cày riêng: cấp 3 ~40–60 phút, cấp 5 ~2,5–3,5 giờ.
  - Nhân vật đã có kinh nghiệm nghề giữ số lần nấu, cấp tính lại theo ngưỡng mới (có thể tụt cấp). Client nhận
    `RULES.craftLevels` dạng `{cook, smith}`.
- (anh "ok làm đi") **Nghề Rèn chậm lại, ít ra đồ 3 dòng hơn.** Trước: ngưỡng 0 / 5 / 15 / 30 / 50 lần rèn (~1,5–2,5 giờ hái
  quặng lên cấp 5), 3 dòng 6 % × cấp nghề (cấp 5: 30 %, quái rơi chỉ 3 %). Nay `RULES.crafting.levels` = 0 / 15 / 40 / 80 / 130
  (cấp 3 ~2 giờ, cấp 5 ~5–6 giờ cày riêng) và `smith_epic_per_level` = 4 (cấp 5: 20 %); 2 dòng 50 %, giá quặng / vàng và "luôn
  ít nhất 1 dòng" giữ nguyên. Cấp Rèn đã có tính lại theo ngưỡng mới. Kho Đồ thêm ghi chú rèn đồ (`{{SMITH}}`).
- (anh "ok nâng 2 cục đi") **Rèn vũ khí tốn 2 Quặng Mithril** (`RULES.crafting.smith_costs.weapon.ore_rare` 1 → 2; giáp, khiên giữ 1).
  Quặng Mithril hái từ cấp 18 (~25–40 giây một cục khi hái riêng), trước đó nút thắt chỉ là quặng thường.
- (anh "ok làm đi", chọn màu vàng, "thêm bến, thuyền, cầu") **Long Vương: thú hiếm duy nhất, câu ở Hồ Long Vương.**
  - Bản đồ mới `long_vuong_lake` (27 × 20, `priv/maps/long_vuong_lake.json`): hồ ở giữa, Vực Rồng (nước sâu) ở tâm, lối đi vòng
    quanh, 4 bến gỗ + một cầu bắc qua hồ có nhánh ra sát Vực Rồng, thuyền, sen, cây đước, đèn lồng, Miếu Long Vương có tượng rồng
    vàng. Không có quái, không PK (không phải bản đồ sự kiện, không có quái để đánh). Cổng ở mép trái Rừng Mê 1; cũng có trong
    bảng Chọn map. Vào từ **cấp 30** (`min_level`; trước đây chỉ vùng chuyển sinh có `min_level`, nay bản đồ thường không quái cũng
    dùng: cổng chặn, `World.min_level/1` trả cấp này để tính giá dịch chuyển).
  - Ô mới (`Maps.@legend`): `=` nước sâu, `M` cây đước, `Q` sen, `U` thuyền (đều là nước, đứng cạnh câu được), `B` / `E` bến / cầu
    gỗ (đi được), `G` tượng rồng, `J` đèn lồng. Hình: `scripts/long_vuong_assets.sh` (CREDITS).
  - Bảng cá `RULES.fishing.pools.lake`: ủng 5, Cá Diếc 25, Cá Chép 35, Lươn Điện 32, **Cá Chép Vàng 3** (hồ sâu 2, hồ thường 1).
  - `RULES.fishing.dragon`: mỗi lần **thả câu** ở hồ có 1/20.000 cơ hội Long Vương cắn (quyết định lúc thả, client hiện "Có gì đó rất
    lớn…", khung rung); giật đúng lúc thì được, trễ thì "dây câu đứt". Có **Mồi Rồng** trong túi: mỗi lần thả tốn 1 mồi, 1/10.000.
    Mồi pha ở Bà Lang: Cá Chép Vàng + 3 Linh Chi → **100 mồi** (công thức có `n`), cần nghề Nấu ăn cấp 3, không cộng kinh nghiệm nghề.
  - Mỗi nhân vật tối đa 1 con; đã có thì lần đó ra Cá Chép Vàng. Không bán (`PETS.rare`), không tính vào thành tựu "đủ thú".
  - Chỉ số (`pets.json`): công +10 %, thủ +8 %, máu +8 %, EXP +5 %, vàng +5 % (×1,95 ở cấp 20), sức cắn 45 %. Kỹ năng: **Thủy Long Ba**
    (cấp 5, cắn ×2 và quái choáng 1 lượt, mỗi 3 lượt một lần), **Long Lân Hộ Thể** (cấp 15, giảm 10 % sát thương nhận, mỗi lần cắn hồi
    5 % máu), **Long Vương Hồi Sinh** (cấp 20 = `RULES.pets.skill3_level`, mỗi trận một lần gục thì sống lại 30 % máu). Số ở
    `RULES.pets.skills` (`tidal_*`, `scales_*`, `rebirth_hp`).
  - **Bia Long Vương**: bảng `rare_pets` (migration `20261109000000_create_rare_pets`, `HacLong.RarePets`), đánh số theo thứ tự;
    câu được thì báo cả server "… Long Vương Chủ thứ #n", thành tựu + danh hiệu **Long Vương Chủ**. NPC Ông Lão Câu Cá và Bia Long
    Vương (role `dragon`) hiện tỉ lệ, số mồi, kỹ năng và bảng tên (lệnh `dragon_board`).
- (anh "cập nhật admin để cấp thú nuôi này") **Lệnh quản trị `give_pet`** (`id` thú trong `PETS` kể cả `long_vuong`, `level` 1..20):
  tặng thú, đặt cấp thú, dắt theo luôn; đã có thì chỉ đặt lại cấp. Tab Quản trị có mục **Thú cưng** (🐉 Long Vương đầu danh sách),
  công thức nhân vật tối đa (ADMIN_GUIDE §6) thêm Long Vương cấp 20 + 100 Mồi Rồng. Thú quản trị tặng **không** ghi Bia Long Vương
  và không báo cả server (bia chỉ dành cho người tự câu được); thành tựu / danh hiệu Long Vương Chủ vẫn có (tính theo thú đang có).
- (anh "làm 1-6") **Hiệu ứng câu cá và Hồ Long Vương** (chỉ client, `map.js` + `ui.js`, không đổi luật; game vẽ bằng Canvas 2D, không
  dùng Phaser). Câu ở mọi hồ: cần + dây + phao (ném theo đường cong, vòng gợn, nhấp nhô), cắn câu (phao chìm, dấu ! nảy, nước bắn,
  bản đồ rung nhẹ; Long Vương quầng vàng, rung mạnh), câu được (cá bay vòng cung xoay tròn, lấp lánh; Cá Chép Vàng / Long Vương có
  cột sáng và sao, Long Vương hiện hình rồng lớn), Ủng Cũ (ủng bay to dần vào màn hình, 💫 trên đầu, quạ bay ngang). Hồ Long
  Vương (`fish: "lake"`): bóng cá lượn (trang trí, không liên quan tỉ lệ), xoáy Vực Rồng, lá / hoa rơi ban ngày, tia nắng lúc sáng
  sớm / chiều tà, đèn lồng sáng ban đêm. Theo công tắc hiệu ứng (`hl-fx`) và "giảm chuyển động". Không làm "cá to kéo lê nhân vật"
  (vị trí do server quyết) và chưa cho người khác thấy phao của mình.

## Long Vương nổi mỗi giờ (thay 1/20.000 mỗi lần thả)

Anh chọn (bước 1): thay cơ hội 1/20.000 ở mọi lần thả câu bằng một lần **Long Vương nổi** mỗi giờ để người chơi có lúc hồi hộp và có
việc để làm ở hồ ngoài lúc đó.
- `HacLong.LakeEvent` (GenServer, trong bộ nhớ): mỗi `RULES.fishing.dragon.every` = 3600 giây, vào một lúc ngẫu nhiên trong giờ, Ngài
  nổi ở một ô nước ngẫu nhiên của Hồ Long Vương (ô trong tầm `reach` = 3 ô của một ô đi được cạnh nước, tức câu tới được), ở lại
  `stay` = 180 giây. Có người câu được (`Session.rare_pet` gọi `dive/0`) hoặc hết giờ thì lặn. Mọi người nhận `lake` (`{tile, left}`)
  qua kênh; client vẽ bọt vàng + bóng rồng ở ô đó (cả khi tắt hiệu ứng, chỉ không động) và báo người đang ở hồ.
- Thả câu gửi ô nước đã chọn (`fish_cast` có `x`, `y`; nút Câu cá gửi ô phao mặc định). Server kiểm ô là nước, trong tầm `reach`.
  Chỉ lần thả **trúng đúng ô Ngài** ở hồ mới có cơ hội `chance` = 1/2.000 × (1 + Long Khí / `long_khi_div` 100) × `bait_mult` 2 nếu có
  Mồi Rồng; mồi **chỉ tốn khi thả trúng ô Ngài**.
- **Long Khí** (`characters.long_khi`, migration `20261110000000_add_long_khi`): +1 mỗi con cá (kể cả Cá Chép Vàng nhả lại) câu được ở hồ,
  tối đa `long_khi_max` 200, về 0 khi câu được Ngài. Hiện ở thanh câu cá và thẻ Long Vương (cơ hội hiện tại).
- Đầy Long Khí + mồi: 1/333 mỗi lần thả trúng ô; ~20 lần thả trong 3 phút ≈ 5,8 % mỗi lần nổi, trung bình ~17 lần nổi (~17 giờ nếu lần
  nào cũng có mặt). Quản trị: `lake_summon` gọi Ngài nổi ngay. Test: `config :hac_long, :lake_event, auto: false`.
- Bước 2: xem "Đàn Cá Vàng, việc của Ông Lão".

## Đàn Cá Vàng, việc của Ông Lão

Anh chọn (bước 2 của "Long Vương nổi mỗi giờ"), để thời gian giữa các lần Ngài nổi vẫn đáng ở hồ:
- **Đàn Cá Vàng** (`RULES.fishing.school`): `HacLong.LakeEvent` hẹn thêm sự kiện thứ hai, mỗi `every` = 900 giây vào lúc ngẫu nhiên,
  hiện ở một ô câu tới được (khác ô Ngài nếu Ngài đang nổi) trong `stay` = 120 giây; không tan khi có người câu. Thả trúng ô đó:
  `gold_chance` = 15 % ra Cá Chép Vàng (còn lại theo bảng cá hồ, Cá Chép Vàng 3 %), mỗi con cá +`long_khi` = 3 Long Khí thay cho +1.
  Client vẽ cá vàng lượn + viền chấm, báo người đang ở hồ. Quản trị: `lake_school`.
- **Việc của Ông Lão** (`RULES.fishing.elder`): câu `count` = 30 con cá ở hồ trong ngày (ủng cũ không tính; đếm ở `daily.lake_n`, cùng
  ngày với việc ở Bảng Tin nên không cần migration) rồi gặp Ông Lão (thẻ trên Long Vương) nhận một lần: vàng / kinh nghiệm theo công
  thức việc câu cá ở Bảng Tin (`daily.reward.fish`, theo cấp nhân vật, × 30 con) và +`long_khi` = 20 Long Khí. Lệnh `elder_claim`.
- Ủng cũ không còn cộng Long Khí (chỉ cá).

## Đăng nhập nhanh hơn, quên mật khẩu, hồ sơ, Tiên Nữ

- **Đăng nhập nhanh hơn:** `pbkdf2_elixir` tự lặp 160.000 vòng HMAC bằng Elixir (~0,6 giây mỗi lần đăng nhập / đăng ký).
  `HacLong.Accounts.Password` dùng `:crypto.pbkdf2_hmac/5` (C trong OTP): cùng thuật toán, số vòng, định dạng hash nên tài khoản cũ
  vẫn đăng nhập được, ~0,13 giây (đo ở máy dev). Nút đăng nhập / tạo tài khoản đổi chữ "Đang đăng nhập…" ngay khi bấm.
- **Quên mật khẩu:** tài khoản không có email nên không gửi mail được. Màn đăng nhập có "Quên mật khẩu?": người chơi để lại tên
  đăng nhập + cách liên lạc (`POST /api/forgot`, giới hạn 5 lần/giờ/IP, luôn trả ok để không lộ tài khoản có tồn tại không; mỗi
  tài khoản một yêu cầu chờ). Bảng `password_resets` (migration `20261111000000`). Quản trị đặt lại → mật khẩu tạm 8 ký tự, thu hồi
  mọi token, đăng xuất mọi thiết bị; mật khẩu tạm không ghi vào `admin_log`.
- **Hồ sơ:** phần Trang bị dùng lưới ô y như Túi đồ → Trang bị đang mặc (viền loại đồ, viền +N, ô Thú nuôi; thú hiếm như Long
  Vương có viền vàng xoay). Profile gửi thêm `pet_id`, `pet_lv`. Viền +7 / +9 giờ cũng nhấp nháy nhẹ (+11 vẫn mạnh nhất), ở mọi chỗ
  có ô đồ.
- **Tiên Nữ hình nữ:** thân `base/elf_f` + tóc `hair/fem_yellow` (Dungeon Crawl CC0); `classes.json` thêm `body`, `Engine.look`
  gửi `body`, `doll.js` dùng `look.body` thay thân nam mặc định.

## Hiệu ứng trận đánh và di chuyển (FX_PLAN đợt 1 + một phần đợt 5)

- `priv/static/js/fx.js` (`BattleFx`): canvas trong suốt phủ màn hình (`#bfx`, không bắt chuột), vị trí lấy từ hình quái / nhân
  vật trong bảng trận lúc phát, nên mọi chế độ dùng bảng trận đều có. Chỉ là hình, server vẫn quyết định kết quả.
  - Đòn thường theo lớp: Kiếm Sĩ / Đấu Sĩ hai vệt chém, Tiên Nữ tên bay, Phù Thủy cầu phép; nhân vật nhún tới; quái chớp trắng,
    hạt tung; chí mạng: chữ "CHÍ MẠNG!", vòng to, rung bảng. Trượt: quái né sang bên.
  - Kỹ năng theo hệ: lửa (cầu lửa + tàn lửa bay lên), sét (3 tia từ trên + chớp màn hình), gió (3 lưỡi gió + xoáy), đất (đá rơi +
    bụi + rung), bóng tối (cầu tím + co lại), ánh sáng (cột sáng). Kỹ năng lên mình (hồi máu, tăng sức) có vòng sáng + dấu "+".
  - Quái đánh mình: vết cào đỏ + viền đỏ màn hình. Quái gục: tan thành hạt, vàng bay về số vàng trên đầu trang.
    Thanh máu quái có lớp trắng trễ chạy theo.
  - Tự đánh / đánh chung: suy ra từ máu hai bên khi server đẩy trạng thái trận mới.
- Bản đồ (`map.js` `moveFx`): bụi bước chân (gợn nước khi đi trên bến / cầu gỗ), vòng sáng ở ô vừa chạm để đi tới, cột sáng khi
  vừa sang bản đồ mới.
- Theo công tắc hiệu ứng (`hl-fx`) và "giảm chuyển động". Hướng C (người khác thấy mình đánh trên bản đồ) cần server gửi thêm sự
  kiện, chưa làm.
- **Đợt 2 (2026-10-23):**
  - Đồ rơi: thắng trận thì mỗi món (tối đa 6) một cột sáng ở chỗ quái theo độ quý: Thần vàng, Excellent xanh lá, có dòng cộng
    thêm xanh dương, ngọc theo màu ngọc (Ước Nguyện trắng xanh, Tâm Linh tím, Hỗn Nguyên cam, Sinh Mệnh xanh lá). Thần /
    Excellent: cột to, tên món, chớp màn hình, rung, âm "rare". Dòng đồ nhận được hiện dần và viền sáng theo độ quý (Thần /
    Excellent nhấp nháy).
  - Ép đồ (Thợ Rèn, +10/+11 ở Máy Hỗn Nguyên), Máy Hỗn Nguyên, Ngọc Sinh Mệnh: món ở giữa màn hình (nền tối), ngọc / nguyên liệu
    xoáy vào, búa gõ tia lửa ~0,8 giây rồi ra kết quả. Thành công nổ sáng mạnh dần (từ +7 có tia, +10/+11 cam + chớp + rung);
    thất bại nứt + khói xám ("THẤT BẠI" / "VỀ +0" / "TỤT CẤP"); vỡ đồ thì vỡ thành mảnh. Kết quả do server quyết ngay từ đầu;
    client chỉ hoãn thông báo + vẽ lại màn hình ~0,85 giây cho khớp hoạt cảnh (tắt hiệu ứng thì như cũ, không chờ).
- **Đợt 3 (2026-10-23):**
  - Bản đồ (hướng C): người khác không vẽ trên bản đồ (P13-2) nên không có "thấy người khác vung vũ khí"; thay vào đó quái đang
    bị đánh (⚔) lóe tia chém, máu quái tụt thì hiện tia chém + "-N%" (máu quái server gửi theo %), quái đang bị đánh rồi biến
    mất thì tan thành hạt. Suy ra từ sự kiện `map` có sẵn, không thêm gì vào protocol.
  - Hào quang theo đồ: `Engine.aura/1` → `look.aura` (0 / 7 / 9 / 11): đủ bộ giáp (`set_bonus`) và mọi món của bộ từ +7 / +9 /
    +11. Chỉ để vẽ: quầng sáng + hạt bay lên quanh nhân vật trên bản đồ, viền sáng nhấp nháy quanh hình nhân vật trong trận, đối
    thủ đấu trường, hồ sơ (người khác cũng thấy qua `look`). Có cánh: hạt sáng rơi phía sau.
  - Trạng thái trong trận (`BattleFx.ambient`): độc bong bóng xanh, bỏng tàn lửa, chảy máu giọt đỏ, choáng sao xoay trên đầu
    (cả quái và mình).
  - Thú cưng: đọc nhật ký trận (🐾 … cắn thêm N): hình thú nhảy từ mình sang quái, vết cào + số màu hồng; Thủy Long Ba (🌊) thêm
    cột nước + rồng vàng bay ngang màn hình; Long Vương Hồi Sinh (🐉) rồng vàng bay ngang.
- **Đợt 4 (2026-10-23):** (`window.Celebrate` trong `js/fx.js`)
  - Lên cấp: chữ LEVEL UP + tia sáng giữa màn hình, chỉ số tăng (máu, MP, tấn công, phòng thủ, điểm cộng) bay lên, cột sáng vàng
    ở chỗ nhân vật trên bản đồ. Chạy cả khi tự đánh / quản trị cộng kinh nghiệm (so trạng thái cũ với mới mỗi lần server đẩy).
  - Chuyển sinh: màn chuyển cảnh (xoáy sáng, hình nhân vật lớn, "Lần thứ N"), bấm để tắt sớm.
  - Thành tựu / danh hiệu mới: thẻ huy hiệu trượt xuống dưới thanh trên cùng (thay toast). Lần đầu hạ trùm / Hắc Long: chữ lớn
    "TRÙM ĐÃ GỤC" + chớp + rung.
  - Thông báo cả server (tin hệ thống `uid 0` trong chat thế giới: ép +7 trở lên, ghép cánh, Long Vương, trùm vàng, sự kiện, quản
    trị): dải chạy ngang dưới thanh trên cùng, màu theo loại (đoán từ biểu tượng / chữ), xếp hàng tối đa 5. Thêm một tin: **nhặt
    được đồ Thần** (`Session.anc_announce/2`, "✨ X vừa nhặt được … (Đồ Thần)!"), dùng đúng kênh tin hệ thống có sẵn.
- **Đợt 5 (2026-10-23):**
  - Di chuyển: nhân vật nhún khi đi, vừa sang bản đồ thì hiện từ nhỏ tới to (thêm cột sáng có sẵn).
  - Giao diện: số vàng trên đầu trang chạy dần tới số mới; món mới vào túi: ô nảy + viền sáng lần đầu thấy trong Túi đồ; rương bật
    nắp, sáng vàng, vật phẩm bay ra (Rương Gia Truyền, mua rương); nút "Nhận quà" / "Nhận hết" trong Hộp thư lắc nhẹ.
  - Thế giới: cổng đi được có vòng xoáy sáng; Thợ Rèn tóe tia lửa, Bà Lang / Bác Đầu Bếp nồi bốc khói, Ông Lão Câu Cá giật cần,
    Lão Hỗn Nguyên lò xoáy sáng; Trại có bụi cát bay (game không có Núi Lửa / Hoang Mạc; Hang / Núi đã có tàn lửa / tuyết).

## Cân bằng đánh người

Anh duyệt (2026-10-23) sau khi đo 2 nhân vật cấp 50, chuyển sinh 10, đồ +11 full Excellent, cánh 3, Long Vương: đòn thường 45–78%
máu (có thú), một kỹ năng 75–167% máu, chí mạng 58–73% ×2,1–2,5, né 56–60% → một chiêu là chết, ai đánh trước thắng.
- `RULES.pvp` (khi đối thủ là người: bản sao `HacLong.Arena.opponent/2` có `pvp`): mọi sát thương lên người × `dmg_mult` 0,3 (đòn
  thường, kỹ năng, thú cắn — trước đây thú cắn còn bỏ qua giảm sát thương của cánh / Excellent bên kia —, độc); tỉ lệ chí mạng ×
  `crit_rate_mult` 0,5, phần cộng thêm của hệ số chí mạng × `crit_bonus_mult` 0,5; né × `dodge_mult` 0,6. **Thu nhỏ theo tỉ lệ,
  không chặn trần** (anh lo chặn trần thiệt người đồ VIP). Áp cả hai chiều (người đánh bản sao và bản sao đánh người).
- Choáng: bản sao vừa thoát choáng thì kháng `stun_immune` 2 lượt (`Engine.stun_monster/2`).
- Đồ sát hết giờ: server ra đòn thay bằng kỹ năng mạnh nhất đang dùng được (`Engine.auto_strike/1`), không có thì đánh thường.
  Sửa luôn: trận `live` (đồ sát) trước đây không trừ hồi chiêu sau đòn đánh / kỹ năng (chỉ trừ khi uống bình).
- PK cược (`PkFight`, đang tắt mời, thay bằng đồ sát): dùng đúng bộ máy trận (`Engine.act`, chế độ `live`), mỗi bên dùng kỹ năng
  thật (`auto_strike`), **ra đòn cùng lúc** mỗi lượt; cả hai cùng gục thì bên bị đánh lố ít hơn thắng.
- Kết quả giả lập (PK cược, 200 trận mỗi cặp, nhân vật tối đa): cùng lớp ~50/50 (hết lợi thế đánh trước), 7–10 lượt. Lớp chênh
  nhau rõ: Kiếm Sĩ thắng Đấu Sĩ 197/200, Tiên Nữ thắng Phù Thủy 144/200 → cân bằng lớp là việc riêng, chưa làm.
- **Đấu trường: đối thủ chạy như người** (anh duyệt): `Engine.mirror/2` dựng nhân vật bị thách đấu trong trận `live` với bản
  sao người thách đấu, giữ ở `battle.mirror` (chỉ trong bộ nhớ: không lưu database — `Characters.save!` bỏ đi —, không gửi client —
  `present/1` bỏ đi). Lượt đối thủ (`mirror_turn`): kỹ năng mạnh nhất (`auto_strike`), thú cưng, buff, hồi máu, gây choáng mình
  (kháng 2 lượt sau khi thoát). Cho công bằng như ra đòn cùng lúc: choáng gây trong lượt có hiệu lực từ lượt sau; buff thủ / thú
  che chắn / phản sát thương (Excellent) của đối thủ áp lên đòn của mình; đối thủ bị hạ vẫn được Long Vương Hồi Sinh và kịp ra đòn
  cuối, cả hai cùng gục thì bên bị đánh lố ít hơn thắng. Mất `mirror` (server khởi động lại giữa trận) thì đối thủ dùng kỹ năng
  của bản sao (`copy_skill`, theo `Arena.opponent.skills`). Giả lập 200 trận, hai nhân vật giống nhau: người thách đấu thắng
  ~55–60% (trước đây 100%).
- **Cân bằng lớp** (anh duyệt): `RULES.pvp.class_taken` nhân thêm vào sát thương lên người theo lớp người bị đánh: Kiếm Sĩ 1,16,
  Tiên Nữ 1,08 (nay 0,98, xem B-41 / B-42), Phù Thủy 0,9, Đấu Sĩ 0,66 (nay 0,75) (chỉnh bằng giả lập PK cược 300 trận mỗi cặp, nhân vật tối đa): mọi cặp khác lớp
  44–56% (trước: Kiếm Sĩ thắng Đấu Sĩ 197/200).
- Sửa kèm: trận lưu khóa `tidal_at` / `pet_revived` (Long Vương) trước đây không nạp lại được sau khi server khởi động lại.


## Không vẽ thú cưng trên bản đồ (2026-10-23, anh yêu cầu)

Thú cưng đi cạnh nhân vật làm rối bản đồ: `map.js` không vẽ thú trên bản đồ nữa (bỏ `drawPet` / `petTile`). Thú vẫn đánh cùng
trong trận, vẫn hiện trong hồ sơ và hình xem trước Nhà. Không đổi luật chơi.

## Phản sát thương khi đánh người (2026-10-23, anh duyệt)

Anh báo đối thủ đấu trường còn 1 máu không chết: Excellent "phản sát thương" (B-16) cố ý chừa 1 máu. Đổi: **đánh người**
(đối thủ có `pvp`: đấu trường, bản sao) phản đòn hạ được đối thủ, cả hai chiều (đối thủ phản lại mình cũng hạ được mình).
Đánh quái giữ như cũ (quái không chết vì phản đòn). Đối thủ đấu trường gục vì phản đòn / độc vẫn được Long Vương Hồi Sinh
(`mirror_revive`), mình gục vì phản đòn cũng vậy. Đồ sát / PK cược không có phản đòn (mỗi bên tính đòn riêng) nên không đổi.

## Thông thạo kỹ năng (2026-10-24, anh duyệt)

Anh muốn kỹ năng có cấp và rèn qua đánh. Anh duyệt đề xuất và chốt: **thông số kỹ năng hiện có là của cấp 10** (không tăng
sức mạnh tối đa, cân bằng đánh người vừa chỉnh giữ nguyên ở cấp tối đa); **nhân vật có trước tính năng: mọi kỹ năng đang có lên
cấp 10** (không ai yếu đi), kỹ năng mở sau đó và nhân vật mới luyện từ cấp 1.
- `HacLong.Game.Mastery`, số ở `RULES.skill_mastery` (DESIGN). Cột mới `characters.skill_mastery` (map `id → %{lv, xp}`; NULL =
  nhân vật cũ, nạp lên cấp 10, `Mastery.legacy/1`).
- Cấp L: hệ số sát thương × (0,75 + 0,25 × (L − 1) / 9); dưới cấp 4 MP ×1,15; dưới cấp 7 hồi chiêu +1 lượt; dưới cấp 10 tác dụng
  phụ ×0,8 (hồi máu, hút máu, tỉ lệ khống chế / choáng của Trảm Choáng, sức buff / debuff / độc). Áp cả bản sao đấu trường (theo
  cấp của người đó).
- Luyện: mỗi lần dùng kỹ năng với quái +2 điểm, tự đánh +1, trùm / quái tinh anh / trùm thế giới ×3, quái thấp hơn mình quá 10 cấp
  không tính, đánh người không tính (tránh hai người đánh nhau để luyện). Tổng điểm lên cấp 2…10: 20 / 60 / 120 / 200 / 320 / 480 /
  700 / 1000 / 1400.
- Đột phá lên cấp 5 (1 Bí Kíp hoặc 5 Ngọc Tâm Linh) và cấp 10 (3 Bí Kíp hoặc 15 Ngọc Tâm Linh) ở Menu → Kỹ năng (lệnh
  `skill_break`). Bí Kíp (vật phẩm mới `bi_kip`, hình pixel sách da) rơi: trùm vùng 30 %, quái tinh anh 10 %, trùm thế giới 100 %.
- Giao diện: số cấp trên nút kỹ năng trong trận, Menu → Kỹ năng có cấp / sức % / thanh điểm / nút đột phá; lên cấp kỹ năng có chữ
  vàng + vòng sáng trên nhân vật. Quản trị `set_mastery` đặt cấp mọi kỹ năng đang có.
- Không chạy lại giả lập đánh người: ở cấp 10 mọi số y như trước nên kết quả cân bằng cũ giữ nguyên; chênh lệch chỉ khi hai bên khác
  cấp thông thạo (người luyện nhiều mạnh hơn, đúng ý tính năng).

## Bot ép đồ, chuyển sinh (2026-10-24, anh duyệt)

Trước đây bot không ép đồ (ngọc nhặt được nằm yên, đồ luôn +0) và lên cấp tối đa thì đứng luyện mãi. Anh duyệt đề xuất:
- `HacLong.Bots.Brain.forge_job/2` (`RULES.bots.forge`, DESIGN): lúc rảnh (sau mua bình / nghỉ) mà vàng dư quá
  `gold_keep_per_level` × cấp (100 × cấp, trước 400; để mua bình) thì về Làng rèn, gửi đúng lệnh như người chơi:
  - ép món đang mặc cấp thấp nhất trước ở Thợ Rèn; bước có thể hỏng (+7 trở lên) chỉ ép khi còn dư ít nhất `spare` (2) viên
    mỗi loại ngọc cần; +10 / +11 ở Máy Hỗn Nguyên chỉ bot "liều" (seed chia hết cho `daring_every` = 10, khoảng 10 % bot);
  - Ngọc Sinh Mệnh thêm dòng cho vũ khí, áo giáp (tới 4 dòng);
  - cánh: chưa có thì ép một món trong túi (vũ khí / giáp / khiên) tới +5 rồi ghép cánh cấp 1; cánh đang mặc đủ cấp ép và đủ
    nguyên liệu công thức kế tiếp thì tháo ra rồi ghép lên cấp (bước ghép làm trước cả bước mặc đồ để không mặc lại).
- Bot ép / ghép thành công, nhặt đồ Thần: **không báo cả server** (Session biết tài khoản bot, `HacLong.Bots.bot?/1`).
- Chuyển sinh như người thật: cấp tối đa, chưa chuyển sinh tối đa, đã hạ chúa tể nếu cần → về Trưởng Làng chuyển sinh. Cần hạ
  chúa tể vùng chuyển sinh N thì đi vùng đó (`realm_target/1`): đánh mọi quái (quái vùng chuyển sinh cao hơn cấp tối đa),
  hạ đủ `realm_kills` (30) quái ở bản đồ trước mới sang bản đồ sau, chúa tể ở bản đồ cuối, gặp chúa tể thì đánh trước.
- Bot mạnh lên theo thời gian (ảnh hưởng xếp hạng): chấp nhận, để người chơi có đối thủ ngang tầm. Bảng xếp hạng vẫn loại bot
  như trước (`role != "bot"`).

## Nguồn Bí Kíp (2026-10-24, anh duyệt)

Kiểm tra cân bằng bằng `mix hac_long.journey` (4 lớp, chuyển sinh 3 lần, seed 1–2, có thêm bước đột phá kỹ năng): Bí Kíp chỉ
1–4 cuốn sau 3 lần chuyển sinh, kỹ năng kẹt ở cấp 4 / 9 (cần khoảng 20 cuốn cho 5 kỹ năng đang mang), Kiếm Sĩ đầu game chết
nhiều hơn mốc cũ (2 → 11 trận). Anh duyệt tăng nguồn (`RULES.skill_mastery.drop`):
- lần đầu hạ mỗi trùm vùng / chúa tể vùng chuyển sinh: chắc chắn `first_boss` (1) cuốn;
- Tháp Vô Tận: mỗi `tower_every` (10) tầng vượt lần đầu 1 cuốn (`Tower.climb/1`, cùng mốc ngọc mỗi 10 tầng);
- quái tinh anh 10 % → 15 %; trùm hạ lại 30 %, trùm thế giới 100 % giữ nguyên.
Chạy lại cùng seed: 20–30 cuốn sau 3 lần chuyển sinh, kỹ năng đang mang lên cấp 9–10; Kiếm Sĩ chặng đầu chết 11 → 5, các chặng
sau còn nhẹ hơn mốc cũ (mất 10–15 % máu / trận so với 20–29 %). Không đổi sức kỹ năng cấp 1 (anh chưa duyệt mục 2).

## Vũ khí 1 tay / 2 tay (B-41, 2026-10-24, anh duyệt hướng 2)

Anh: theo MU, vũ khí 2 tay không cầm khiên; "làm sao sát MU nhất mà vẫn cân bằng".
- `hands` của vũ khí lấy từ Item.txt (cung / nỏ, món rộng 2 ô = 2 tay; `ItemBuild.hands/1`). Item.txt không có cột 2 tay riêng.
- MU không có hệ số "2 tay ×…": lợi thế nằm sẵn trong sát thương từng món (2 tay cùng cấp mạnh hơn 1 tay khoảng ×1,06–1,73,
  trung bình ×1,37; gậy so sức mạnh phép chỉ khoảng ×1,07). Game chia bậc nên trước đây mọi món cùng bậc chép công của món chính,
  mất chênh lệch này. Nay: công bậc = công **1 tay**; món 2 tay nhân tỉ lệ của chính nó so với 1 tay cùng cấp Item.txt
  (`ITEM_PICK.stats.two_hand`), giữ đúng thứ tự mạnh yếu của MU.
- Cân bằng: đo bằng điểm sức mạnh của bot (`Journey.score`, sát thương × máu hiệu dụng), 2 tay cần khoảng ×1,6 ở bậc giữa / cao
  mới bằng 1 tay + khiên → thêm `scale` 1,15 chung (2 tay ≈ hòa vốn, món MU vốn mạnh như Daybreak, Beuroba vẫn mạnh hơn),
  sàn ×1,0 (2 tay không yếu hơn 1 tay cùng bậc).
- Mặc 2 tay: khiên về túi; cầm 2 tay thì không mặc khiên; nhân vật cũ cầm 2 tay + khiên: khiên về túi lúc nạp
  (`Engine.two_hand_fix/1`). Tiên Nữ cầm cung / nỏ không có khiên (đúng MU).
- Phù Thủy: món chính bậc 3 / 4 / 8 đổi sang gậy 1 tay cùng cấp (gậy 2 tay MU gần như không mạnh hơn nên không đáng mất khiên).
- Bot: đổi sang 2 tay khi hơn cả vũ khí + khiên đang cầm.
- Kiểm tra (`mix hac_long.journey`, 4 lớp, chuyển sinh 3, seed 1–5, trung bình, bản cũ / bản mới): số trận Kiếm Sĩ 3190 / 3231,
  Phù Thủy 3157 / 3165, Tiên Nữ 3120 / 3120, Đấu Sĩ 3150 / 3125; số lần chết dao động theo seed (Kiếm Sĩ 18 / 19, Phù Thủy 7 / 6,
  Tiên Nữ 8 / 6, Đấu Sĩ 2 / 4) → chơi từ đầu không lệch.
- Đánh người (PK cược 300 trận mỗi cặp, nhân vật tối đa như `ADMIN_GUIDE` §6): Tiên Nữ tối đa vốn không cầm khiên, nay Cung Air Lyn
  công 145 → 248 nên thắng 72–76 % mọi lớp. Chỉnh `RULES.pvp.class_taken.elf` 1,08 → **1,3** (như cách chỉnh cân bằng lớp trước):
  mọi cặp có Tiên Nữ 48–52 %. Các cặp khác giữ như cũ (Kiếm Sĩ / Đấu Sĩ 41 %, trước 35 %).
- Chưa làm: cầm 2 vũ khí 1 tay (Kiếm Sĩ, Đấu Sĩ) — chờ công thức (`OPEN_QUESTIONS` B41-A).

## Cầm 2 vũ khí 1 tay (B-42, 2026-10-24, anh duyệt)

Anh: Kiếm Sĩ, Phù Thủy, Đấu Sĩ cầm được 2 vũ khí 1 tay (vd 2 Gậy Tổng Lãnh Thiên Thần cho Phù Thủy / Đấu Sĩ); Tiên Nữ không
(cung / nỏ 2 tay). Anh chọn bắt đầu bằng **cộng thẳng 2 vũ khí** (k = 1), đo xong mới quyết có hạ hay không.
- `RULES.dual_wield` (DESIGN): `classes` dk / dw / mg, `mult` k = 1,0, `left_exc` (dòng Excellent của vũ khí tay trái được tính:
  hồi máu / MP khi hạ quái; các dòng % như tăng sát thương, chí mạng, trúng, công theo cấp chỉ lấy của tay phải).
- Vũ khí tay trái nằm ở ô `shield` (không đổi database): lệnh `equip` thêm `hand: "left"` (tùy chọn). Công thêm = k × (công + ép +
  dòng cộng thêm của vũ khí tay trái), cộng trước các phần trăm; không có phòng thủ khiên. May mắn / Kỹ năng chỉ của tay phải.
- Điều kiện: lớp trong `classes`, vũ khí 1 tay, tay phải đang cầm vũ khí 1 tay. Mặc vũ khí 2 tay: vũ khí tay trái về túi (như khiên).
- Bot (`Brain`), mô phỏng hành trình (`Journey.gear_up` thử cả tay trái), giao diện (nút "Cầm tay trái" trong bảng chi tiết, kéo vũ
  khí vào ô khiên, ô ghi "Tay trái"). Hình nhân vật chưa vẽ vũ khí tay trái.
- Đo với k = 1:
  - Chơi từ đầu (`mix hac_long.journey`, 4 lớp, chuyển sinh 3, seed 1–5): bot Phù Thủy cầm 2 gậy ở 4/5 seed, Kiếm Sĩ / Đấu Sĩ vẫn
    chọn Kiếm Bình Minh 2 tay; số trận / số lần chết như trước (Phù Thủy 3157 trận, chết 4,6; trước 3165 / 5,8).
  - Nhân vật tối đa (PK cược 300 trận, đồ +11 full Excellent): 2 vũ khí thắng bản 1 tay + khiên cùng lớp 75–79 % (k = 0,65:
    64–69 %; k = 0,5: 57–59 %); 2 vũ khí thắng Tiên Nữ 78–84 % (k = 0,5: 58–66 %). Khiên cuối game yếu vì các dòng Excellent
    phòng thủ của khiên trùng với bộ giáp (giảm sát thương, phản đòn có trần).
- Anh chọn **giữ k = 1** (2026-10-24) và cân bằng lại lớp khi đánh người: nhân vật tối đa nay là Kiếm Sĩ / Phù Thủy / Đấu Sĩ cầm 2
  vũ khí (`ADMIN_GUIDE` §6), Tiên Nữ cung. Chỉnh `RULES.pvp.class_taken` bằng PK cược 300 trận mỗi cặp: Tiên Nữ 1,3 → **0,98**,
  Đấu Sĩ 0,66 → **0,75** (Kiếm Sĩ 1,16, Phù Thủy 0,9 giữ nguyên) → mọi cặp khác lớp 47–54 % (trước khi chỉnh: Đấu Sĩ thắng 64–82 %,
  Tiên Nữ thua 16–22 %). Người cầm khiên cuối game chịu thiệt khi đánh người (đúng lựa chọn k = 1).
- Anh chọn (2026-10-24): **gậy chỉ cặp với gậy** (`dual_wield.staff_pair_only`, `Engine.dual_pair?/2`); kiếm / rìu / chùy / giáo 1 tay
  cặp tự do (kiếm + rìu được). Đổi tay phải sang loại không hợp (gậy ↔ kiếm…) thì vũ khí tay trái về túi; nạp nhân vật cũ cầm cặp
  không hợp thì tay trái về túi.

## Bỏ sách phép Summoner (B-43, 2026-10-24, anh chọn A)

Sách Sahamutt / Neil / Bóng Ma (Item.txt 5/21–5/23) là sách phép tay trái của lớp Summoner (sát thương 0), trước đây bị nhập như
vũ khí và làm món phụ của Phù Thủy bậc 5–7 (chép công món chính, cầm 2 vũ khí thì vào tay trái). Game không có Summoner nên bỏ:
- xóa khỏi `ITEM_PICK.weapons_alt.dw` (không rơi, không trong Thư viện / Kho Đồ);
- `ITEM_PICK.removed`: sách → gậy 1 tay của Phù Thủy (Sahamutt, Neil → Gậy Huyền Thoại bậc 6; Bóng Ma → Gậy Hồi Sinh bậc 7). Nạp nhân
  vật thì đổi (giữ ép +N, dòng, Excellent), `Data.item/1` của sách (thư, chợ cũ) trả món thay.

## Thông báo ép đồ từ +10 (2026-10-24, anh yêu cầu)

`UPGRADE.announce_from` 7 → **10**: chỉ ép thành công +10, +11 (Máy Hỗn Nguyên) mới báo cả server; +7 → +9 chỉ người ép thấy.

## Sửa kẹt "Đang ở trong Tháp" (2026-10-24, anh báo lỗi)

Anh bấm vào Kalima ở Làng nhưng báo "Đang ở trong Tháp". Nguyên nhân: Chọn map (`World.travel`) không chặn khi đang ở bản đồ riêng
`tower` (Tháp / Quảng Trường Quỷ / Lâu Đài Máu / Kalima) → nhân vật ra bản đồ khác nhưng `p.tower` vẫn còn, các lối vào sự kiện coi
như đang trong tháp. Sửa:
- Chọn map khi đang trong tháp / sự kiện: chặn, "ra bằng cổng trước" (để kết thúc lượt, nhận thưởng như cũ).
- `World.drop_stale_tower/1`: đổi vị trí sang bản đồ khác (`warp`, Chọn map) hoặc nạp nhân vật mà không đứng ở `tower` thì bỏ
  `p.tower`; vào Kalima / Lâu Đài Máu / Quảng Trường Quỷ chỉ chặn khi thật sự đang đứng trong tháp → nhân vật đang kẹt vào lại được ngay.

## Cất vàng trong Tủ Đồ (2026-10-24, anh yêu cầu)

Tủ Đồ ở Nhà nhận thêm vàng (`storage.gold`, lưu chung cột `storage`, không đổi database): lệnh `gold_store` / `gold_take` (`n` vàng),
đứng cạnh Tủ Đồ như cất đồ. Vàng trong tủ không tính là vàng mang theo: không mất khi chết (`death_gold_loss`) hay thua đồ sát, không
tiêu / giao dịch được cho tới khi rút ra (giống kho Zen MU). Không phí, không giới hạn (`RULES.storage.gold_max` để trống; đặt số thì
có trần). Nhật ký vàng (`gold_log`) ghi phần vàng mang theo giảm / tăng như mọi lệnh khác nên đối soát vẫn khớp.

## Kiểm tra mọi chỉ số có tác dụng (2026-10-24, anh hỏi)

Đo bằng thí nghiệm (cùng nhân vật, cùng quái, bật / tắt từng chỉ số) và test `test/hac_long/game/stat_effect_test.exs`:
cánh (% sát thương, % hấp thụ, ép +N, dòng bỏ qua phòng thủ / máu / MP, dòng cộng thêm), Excellent (chí mạng, % công, giảm sát thương,
tỉ lệ phòng thủ, % máu), chí mạng, né, trúng, phòng thủ đều có tác dụng khi đánh quái và đánh người.
Sửa một chỗ thiếu: đánh **bản sao người** (đồ sát, PK cược; đấu trường khi mất `mirror`) trước đây bỏ sót Excellent "phản sát thương"
của bên bị đánh. Nay bản sao mang `reflect` (`Arena.opponent/2`), người đánh bị phản lại; phản đòn ở đây không hạ gục (còn ít nhất
1 máu) vì trận do Slay / PkFight chốt theo máu hai bên. Đấu trường (`mirror`) giữ như cũ (phản đòn hạ được).

## Nhật ký đồ sát chi tiết cho bên bị đánh (2026-10-24, anh yêu cầu)

Trước: bên bị đánh chỉ thấy tóm tắt theo máu ("X gây N sát thương cho bạn", đòn cuối chỉ "X hạ gục bạn").
Nay `Session` chạy lượt của người đánh với nhật ký trống, gửi đúng các dòng của lượt đó (kỹ năng, chí mạng, nhiều đòn,
khắc hệ, trượt, thú cưng cắn, hút máu…) cho `Slay.acted/5`; `Slay.mirror/3` đổi góc nhìn ("Bạn" → tên người đánh,
tên người bị đánh → "bạn", "gây N sát thương" thêm "cho bạn", dòng không nhắc tên người đánh thì thêm "Tên: " ở đầu)
rồi ghi sang nhật ký đối thủ, mỗi dòng một dòng. Đòn kết liễu cũng ghi các dòng đó trước "X hạ gục bạn.".
Không có dòng nào thì vẫn tóm tắt theo máu như trước. Chỉ là chữ hiển thị, không đổi luật.

Mở rộng (anh yêu cầu "làm cho tất cả"): hàm đổi góc nhìn chuyển sang `HacLong.Game.BattleText` (`mirror/4`, `view/4`), dùng chung:
- **Đồ sát** (cả Hỗn Chiến Thành / Công Thành dùng Slay): như trên.
- **PK cược** (`PkFight`): nhật ký trận (cả hai bên cùng xem) ghi ngôi thứ ba từ đúng dòng của Engine
  ("✨ Chém Xoáy: A gây N sát thương cho B (CHÍ MẠNG!)", "A nổi cuồng nộ…", "A: 💫 B bị choáng!"), thay câu tóm tắt cũ.
- **Đấu trường / thách đấu** (bản sao chạy `battle.mirror`): lượt của đối thủ máy hiện đúng các dòng của nó (góc nhìn
  người thách đấu: "✨ Tam Tiễn: Chu gây N sát thương cho bạn"); máu mình bị giảm thêm nhờ thủ thế / khiên / thú che chắn thì
  có dòng "Bạn chỉ mất N máu (…)".
Bỏ dòng "hồi 0 máu" (Khiên Thánh lúc đầy máu) khỏi nhật ký đổi góc nhìn.

## Đồ sát: hiệu ứng chéo (2026-10-24, anh duyệt DS-1)

Lỗi cũ: đồ sát và PK cược để mỗi bên đánh bản sao chỉ số tĩnh của bên kia, nên hiệu ứng chỉ nằm ở trận người gây ra:
choáng / suy yếu / độc lên đối thủ không có tác dụng; thủ thế, khiên, bất tử, ảnh bộ, Vảy Rồng, Long Vương Hồi Sinh của
người bị đánh không đỡ được đòn. Sửa cho chạy đúng như dữ liệu đã ghi (hàm thuần `Engine.pvp_*`):
- `Slay` giữ trạng thái trận mỗi bên (`fx`: hiệu ứng trên mình, lượt, kháng choáng, Long Vương đã cứu) và nhân vật lúc vào
  trận; `Session.slay_turn` lấy lại trạng thái đó đầu lượt (đối thủ có thể đã đặt choáng / độc, làm vỡ khiên…).
- Đầu lượt: độc / bỏng / chảy máu trên mình trừ máu (`pvp_turn_start`); bị choáng thì mất lượt — Session tự bỏ lượt ngay
  khi nhận tin (không chờ hết giờ), nhật ký không ghi "hết giờ".
- Bản sao đối thủ né thêm theo buff ảnh bộ của họ (trần như né người), kháng choáng nếu họ vừa thoát choáng (`pvp_aim`).
- Sát thương lượt này (máu bản sao đệm thêm trong lượt để biết cả phần lố) đi qua thủ thế, thú che chắn, khiên, rồi bất tử /
  Long Vương của người bị đánh (`pvp_defend`); hiệu ứng mình đặt lên bản sao chuyển sang họ (`pvp_take_debuffs` /
  `pvp_receive`, phá giáp giữ lại vì tính trong đòn của mình). Nhật ký hai bên có dòng khiên đỡ / bất tử / "chỉ mất N máu".
- PK cược (đánh cùng lúc) dùng chung các hàm trên; bỏ cờ choáng riêng của `PkFight`.
- `RULES.pvp.stun_mult = 0.5`: mọi tỉ lệ choáng lên người (kỹ năng lớp, kỹ năng tháp, Thủy Long Ba) × 0.5 (anh duyệt);
  đánh quái giữ nguyên. Áp cả đấu trường.
- Đấu trường (bản sao chạy `battle.mirror`) giữ như trước (đã có thủ thế / khiên / thú của người chơi), chỉ thêm `stun_mult`.

Mô phỏng 4 lớp tối đa (`scripts/pvp/run.exs`, `scripts/pvp/pk.exs`) sau khi sửa: Kiếm Sĩ thắng 78% đồ sát / 83% PK cược
vì **Bất Tử dùng lại được mỗi lần hết hồi chiêu** (cứu nhiều lần một trận, cộng Long Vương). Chờ anh duyệt cân bằng (DS-3).
Bản mô phỏng trước (062849a) gửi sai khóa kỹ năng (luôn dùng kỹ năng đầu) nên số 46–54% lúc đó không đúng.

## Đánh người: mỗi trận cứu một lần (2026-10-24, anh duyệt DS-3)

Khi đối thủ là người (đồ sát, PK cược, Đấu trường, Hỗn Chiến / Công Thành dùng Slay), Bất Tử và Long Vương Hồi Sinh
dùng chung **một lần cứu mỗi trận** (`battle.pet_revived`): cái nào kích hoạt trước thì cái kia không cứu nữa, dùng lại
Bất Tử (hết hồi chiêu) cũng không cứu thêm (`Engine.survive/2`). Đánh quái giữ như cũ. Lý do: Bất Tử dùng lại được nên
Kiếm Sĩ được cứu nhiều lần mỗi trận (thắng 78% đồ sát / 83% PK cược).

Mô phỏng sau khi áp (4 lớp tối đa, `scripts/pvp/`): PK cược 47 / 46 / 62 / 45% (Kiếm Sĩ / Phù Thủy / Tiên Nữ / Đấu Sĩ);
đồ sát không uống bình 41 / 60 / 43 / 55%. Chưa đổi `class_taken.dw` (đề xuất 0.95 lúc trước): PK cược Phù Thủy đã 46%,
và đồ sát có uống bình máu cho số khác hẳn (DS-4) nên chờ chốt DS-4 rồi chỉnh một lần.

## Đánh người: sát thương ×0.2 (2026-10-24, anh duyệt DS-4a)

`RULES.pvp.dmg_mult` 0.3 → 0.2: ở cấp tối đa một đòn còn ~35–55% máu (trước 55–84%), cần 3–4 đòn mới hạ. Luật bình máu khi
đánh người (DS-4b) chờ anh chọn; số mô phỏng các phương án ở `OPEN_QUESTIONS.md` DS-4.

## Đánh người: bình máu + chỉnh hệ số lớp (2026-10-24, anh duyệt DS-4b)

Khi đánh người (đồ sát, Đấu trường; PK cược tự đánh nên không uống): bình máu hồi × `RULES.pvp.potion_mult` (0.5), mỗi
`potion_cd` (3) lượt của mình uống được một lần — uống ở lượt T thì lượt T + 3 mới uống lại; chưa tới thì báo "bình máu
dùng lại sau N lượt", không mất lượt (`Engine.act_potion`, `battle.pot_at`). Bình mana và đánh quái giữ nguyên.
Lý do: một đòn ~35–55% máu, bình lớn hồi 70% mỗi lượt thì bên bị đánh đau hơn cứ uống mãi; thử 4 phương án
(OPEN_QUESTIONS DS-4 cũ), hồi ×0.5 + hồi chiêu gần cân bằng nhất, trận 9–15 lượt.

`class_taken`: Kiếm Sĩ 1.16 → 1.1, Tiên Nữ 0.98 → 1.06 (Phù Thủy 0.9, Đấu Sĩ 0.75 giữ). Mô phỏng 4 lớp tối đa
(`scripts/pvp/`, đồ sát `POT=1` uống bình dưới 50% máu / mana khi hết MP): đồ sát 47 / 46 / 52 / 55%, PK cược
54 / 45 / 52 / 49% (Kiếm Sĩ / Phù Thủy / Tiên Nữ / Đấu Sĩ).

## Đồ sát: đòn mở màn (2026-10-25, anh duyệt DS-2 phương án A)

Lượt đầu của người tấn công gây sát thương × `RULES.slay.first_strike_mult` (0.5): đối thủ kịp phòng bị. Tính ở
`Session.slay_hit` (Slay báo `first` khi chưa ai ra đòn), trước phần đỡ đòn của người bị đánh; nhật ký hai bên có dòng
"⚔ Đòn mở màn". Chỉ đồ sát (cả Hỗn Chiến Thành / Công Thành dùng Slay); PK cược đánh cùng lúc, Đấu trường giữ luật riêng.
Thử 4 phương án (`scripts/pvp/run.exs`, `FIRST_MULT`, `DEF_SHIELD`): người đi trước thắng 69% → 48–50%.

`class_taken` chỉnh lại theo cả hai chế độ: Kiếm Sĩ 1.1 → 1.08, Phù Thủy 0.9 → 0.86 (Tiên Nữ 1.06, Đấu Sĩ 0.75).
Mô phỏng 4 lớp tối đa: đồ sát (uống bình) 43 / 54 / 53 / 50%, PK cược 54 / 45 / 50 / 51% (Kiếm Sĩ / Phù Thủy / Tiên Nữ /
Đấu Sĩ); người đi trước thắng 49%. Kiếm Sĩ đồ sát hơi thấp: hai chế độ kéo ngược nhau (PK cược tự đánh không uống bình,
Kiếm Sĩ mạnh; đồ sát dài và có bình, Kiếm Sĩ ít MP) nên một hệ số không cân được cả hai.

## Đánh người: tối đa 3 bình máu mỗi trận (2026-10-25, anh duyệt DS-5)

`RULES.pvp.potion_max` = 3: khi đánh người mỗi trận uống tối đa 3 bình máu (thêm vào hồi ×0.5, 3 lượt / lần;
`battle.pots_used`, báo "mỗi trận chỉ uống được 3 bình máu", không mất lượt). Lý do: nhân vật chưa max (hành trình thật
0–5 lần chuyển sinh) sát thương nhỏ hơn lượng bình hồi → 42–100% trận đồ sát hòa 200 lượt; có giới hạn thì hết hòa ở
mọi mốc, ở mốc max mỗi người vốn uống 2–3 bình nên gần như không đổi.

## MP kỹ năng theo lớp: cả kỹ năng lớp (2026-10-25, anh duyệt DS-6 bước 1)

`RULES.tower_skills.mp_mult` (Kiếm Sĩ ×0.5, Tiên Nữ ×0.6) trước chỉ nhân MP kỹ năng tháp; nay nhân **mọi kỹ năng**
(lớp + tháp) — `Engine.skill_mp/2`, client `logic.js skillMp`. Lý do (DS-6, `scripts/pvp/why.exs`): hai lớp ít Năng lượng
(Kiếm Sĩ 80 MP mọi mốc trong hành trình, Tiên Nữ ~115) chỉ dùng được kỹ năng 22–37% lượt, Phù Thủy / Đấu Sĩ 75–100%;
MP vô hạn thì sát thương / lượt Kiếm Sĩ +25–80%, Tiên Nữ ~+40%.

Đánh quái (hành trình 3 lần chuyển sinh, 3 seed, cùng seed trước / sau): Kiếm Sĩ đi hết hành trình ít hơn 12–20% lượt
(~9 000 → ~7 600; trước chậm nhất, nay ngang Đấu Sĩ 6 200–7 500), chết 3 / 7 / 13 → 1 / 2 / 4; Tiên Nữ −1–7% lượt;
Phù Thủy / Đấu Sĩ không đổi.

Ghi chú: `Journey.run/2` không tự đặt seed (mix task đặt `:rand.seed`); script đo trước đây gọi thẳng `run(…, seed: s)`
nên không lặp lại được — đã sửa `scripts/pvp/journey_pk.exs`.

## MP mỗi cấp Kiếm Sĩ / Tiên Nữ 1 → 3 (2026-10-25, anh duyệt DS-6 bước 2a)

`CLASSES.dk.derived.mp.level` và `CLASSES.elf.derived.mp.level` 1 → 3 (Phù Thủy / Đấu Sĩ 2). Lý do: MP Kiếm Sĩ =
20 + 1×cấp + 1×Năng lượng (80 ở cấp 50 khi không cộng Năng lượng), hồi MP = 3% MP tối đa → ~3–4 MP / lượt trong khi kỹ
năng tốn 8–25 (đã ×0.5); sau bước 1 Kiếm Sĩ vẫn chỉ dùng kỹ năng 27–37% lượt. Cấp 50 không cộng Năng lượng: Kiếm Sĩ
80 → 180 MP, Tiên Nữ ~112 → ~212.
Đánh quái (hành trình 3 lần chuyển sinh, 3 seed, cùng seed trước / sau 2a): Kiếm Sĩ ~7 600 → ~6 750 lượt (−8–16%),
Tiên Nữ ~5 950 → ~5 280 (−8–13%), Phù Thủy / Đấu Sĩ không đổi; 4 lớp nay 4 900–7 500 lượt (trước bước 1 Kiếm Sĩ ~9 000).
Đánh người: tỉ lệ dùng kỹ năng với đồ giống nhau 62–93% mọi lớp (trước Kiếm Sĩ 22–28%).

`scripts/pvp/build.exs` `Max.tier/2`: nhân vật đồ giống hệt nhau theo mốc chuyển sinh (cùng hồ sơ cho mọi lớp) để đo
đánh người tách khỏi may rủi đồ của hành trình (`SRC=tier` cho `journey_pk.exs`, `why.exs`).

## Đánh người: hồi máu từ kỹ năng / thú × heal_mult (2026-10-25, anh duyệt DS-6 (c))

`RULES.pvp.heal_mult` = 0.5: khi đánh người (Đồ sát, Đấu trường) máu hồi từ kỹ năng (Hồi Sinh Lực, Tăng Sức
Mạnh, Phúc Lành… — `skill.heal` và hiệu ứng `holy`) và kỹ năng thú (hồi máu, Long Lân Hộ Thể) × 0.5 (`Engine.pvp_heal/2`).
Đánh quái giữ nguyên; bình máu đã có luật riêng (`potion_mult`); hút máu và khiên không đổi. Lý do (DS-6,
`scripts/pvp/why.exs`, đồ giống nhau theo mốc): Tiên Nữ hồi 208–278 máu / lượt ở 3–5 lần chuyển sinh ≈ 70–80% sát thương
nhận, đánh không chết. Hiện trong ⓘ "Đánh quái và đánh người khác nhau thế nào?" và Kho Đồ.

`Engine.pvp_taken/1` đọc bảng lớp từ `:persistent_term` `{Engine, :class_taken}` nếu có (chỉ `scripts/pvp/tune.exs` đặt
để thử bảng khác không cần biên dịch lại); server không đặt nên luôn dùng `RULES.pvp.class_taken`.

## Bỏ PK cược vàng (2026-10-25, theo yêu cầu anh)

PK cược vàng bỏ hẳn khỏi game: Đồ sát là đủ. Từ P18 (2026-10-10) mời cược đã tắt, nay xóa luôn phần còn lại:
`HacLong.PkBet` (lời mời, nhận lời mời cũ, hủy khi rớt mạng), `HacLong.Game.PkFight` (trận tự đánh), sự kiện kênh `pk`,
`pk_invite`, `pk_result`, hộp thoại lời mời / kết quả cược ở client, bot từ chối cược, `RULES.pk`, `pk_bet_test`,
`scripts/pvp/pk.exs`; chữ "PK cược" trong ⓘ (chí mạng, né, đánh người) và cột PK cược ở Kho Đồ.

- Giữ bảng `pk_matches`: Đồ sát ghi lịch sử trận vào đó (cả dòng cược cũ). Lịch sử lấy bằng sự kiện kênh mới
  `slay_history` → `HacLong.Slay.history/2` (thay `pk` op `info`); hồ sơ "PK cược thắng / thua" đổi thành "Đồ sát thắng / thua"
  (cùng số đếm từ `pk_matches`). Không cần migration, không mất dữ liệu.
- Cân bằng lớp (DS-6) từ nay chỉ đo đồ sát: `scripts/pvp/tune.exs`, `journey_pk.exs` bỏ phần PK cược.

## Đánh người: hệ số lớp theo mốc chuyển sinh (2026-10-25, anh duyệt DS-6 phương án A)

`RULES.pvp.class_taken` (một bộ cho mọi mốc) thay bằng `RULES.pvp.class_taken_by_rebirth`: 11 dòng (0–10 lần chuyển
sinh) × 4 lớp. Sát thương lên người = đòn × `dmg_mult` × hệ số của **lớp và số lần chuyển sinh của người bị đánh**
(`Engine.pvp_taken/2`; bản sao người `Arena.opponent` mang `rebirths`; quá 10 lần dùng dòng 10). Áp cho Đồ sát
(cả Hỗn Chiến Thành / Công Thành Chiến) và Đấu trường. Lý do: một bộ chung tốt nhất vẫn lệch TB 35% (lớp mạnh đổi theo
mốc), bảng theo mốc lệch 2–10% (đo đồ giống nhau theo mốc, `Max.tier/2`).

Bảng ban đầu (dk / dw / elf / mg): r0 0.98/0.85/0.97/0.91 · r1 1.00/0.85/1.00/0.87 · r2 0.95/0.83/1.07/0.87 ·
r3 0.96/0.84/1.12/0.81 · r4 1.14/0.78/1.13/0.74 · r5 1.16/0.78/1.12/0.74 · r6 1.12/0.71/0.95/0.98 ·
r7 1.10/0.71/0.97/0.97 · r8 1.12/0.73/1.01/0.90 · r9 1.33/0.67/1.03/0.81 · r10 1.24/0.84/0.91/0.78.

Công cụ chạy lại khi đổi gameplay (`scripts/pvp/README.md`): `scripts/pvp/tune.exs` kiểm tra (mặc định) / tự chỉnh và gợi
ý (`TUNE=1`) / ghi rules.json (`WRITE=1`); test `mix test --only balance` (ngưỡng 15%, không chạy cùng `mix test`).
Trận khác mốc: người mốc cao gần như luôn thắng (chênh 1 mốc ≥ 99% ở r0–r7, r8 vs r7 83%, r10 vs r9 96%); hệ số lớp
không bù được khoảng cách mốc và không nhằm làm việc đó.

### Hồ sơ đồ theo mốc lấy từ hành trình chơi thật (2026-10-25, anh duyệt)

Trước: `Max.tier/2` cho mọi mốc mặc **bậc đồ cao nhất** của lớp (chỉ khác +N / dòng / cánh theo công thức) — không giống
người chơi mốc thấp. Nay: `scripts/pvp/profile.exs` chạy `Journey` 4 lớp × 3 seed × 10 lần chuyển sinh (`Journey`
thêm tùy chọn `players: true` giữ nhân vật ở mỗi mốc), tính chung 4 lớp ở mỗi mốc (cấp đồ trung vị vũ khí / giáp /
trang sức, +N, dòng, Excellent, cánh, tháp, thông thạo, thú; không giảm theo mốc) → `scripts/pvp/tier_profile.json`
(sửa tay được). `Max.tier/2` mặc món tốt nhất của lớp có cấp đồ ≤ hồ sơ. Hồ sơ hiện tại: vũ khí cấp 47 từ r0 (thưởng
trùm), giáp cấp 1 → 12 (r2) → 17 (r7), trang sức 29, ép +0 → +1, Excellent 0 → 1 dòng (r4), cánh bậc 1 +1 từ r3, tháp
17 → 57, thông thạo 7 → 10, không thú.

Bảng `class_taken_by_rebirth` chỉnh lại trên hồ sơ này (dk / dw / elf / mg): r0 1.02/0.83/0.97/0.89 ·
r1 1.17/0.76/1.02/0.81 · r2 1.18/0.77/1.03/0.79 · r3 1.09/0.72/0.90/1.04 · r4 1.13/0.71/0.91/1.02 ·
r5 1.12/0.73/0.90/1.02 · r6 1.10/0.74/0.97/0.93 · r7 1.08/0.75/0.98/0.92 · r8 1.10/0.77/0.97/0.90 ·
r9 1.12/0.73/1.01/0.90 · r10 1.12/0.75/1.00/0.88. Kiểm (seed khác, 48 trận mỗi chiều): mọi mốc lệch 3–9%.
Nhân vật tối đa (+11 full Excellent, cánh 3, thú; `run.exs`) với dòng r10: Kiếm Sĩ 43%, Phù Thủy 71%, Tiên Nữ 55%,
Đấu Sĩ 31% — chờ anh chọn cách cân mốc cuối (OPEN_QUESTIONS DS-7).

### Mốc 10 chỉnh trên nhân vật tối đa (2026-10-25, anh duyệt DS-7 phương án A)

Mốc 10 là mốc cuối: người chơi ở lâu, lên dần tới đồ tối đa. `tier_profile.json` mốc 10 có `"max": true` →
`Max.tier/2` dùng nhân vật tối đa (`Max.build/2`: +11 full Excellent, cánh 3, Long Vương); `profile.exs` tự đặt cờ này
(`MAX_LAST=0` để tắt). Dòng r10 chỉnh lại: Kiếm Sĩ 1.07, Phù Thủy 0.86, Tiên Nữ 1.04, Đấu Sĩ 0.78 (trước 1.12 / 0.75 /
1.00 / 0.88). Kiểm: r10 lệch 4%; `run.exs` (nhân vật tối đa, 60 trận mỗi cặp) 47 / 58 / 47 / 48%. r0–r9 không đổi.

## Sửa: nhân vật lưu giữa trận không vào được game (2026-10-26)

Lỗi: `Characters.atomize/1` (nạp `battle` từ database) chỉ nhận khóa trong danh sách `@battle_keys`, gặp khóa khác thì
crash (`badkey`) → Session không mở được, người chơi không vào game. Gặp ở nhân vật lưu khi đang đánh người: bản sao đối
thủ có `look.aura` (hào quang, đợt FX), `rebirths` (hệ số lớp theo mốc), trận có `pots_used` / `pot_at` (bình máu đánh
người) — các khóa này chưa được thêm vào danh sách. Sửa: thêm các khóa đó, và khóa ngoài danh sách dùng atom nếu đã có
sẵn (`String.to_existing_atom`), không thì giữ chuỗi — không tạo atom mới từ dữ liệu, không crash với khóa thêm về sau.
Test `side_save_test` "nhân vật lưu giữa trận đánh người … nạp lại được".

## Đấu trường công bằng cho người thách đấu và đối thủ máy (2026-10-26, anh yêu cầu "làm 1")

Đo trước khi sửa (`PVP=arena`, đồ giống nhau theo mốc): người thách đấu thắng 100 / 97 / 99 / 68% ở r0 / r3 / r6 / r10.
Nguyên nhân: đối thủ máy (`battle.mirror`, chạy chế độ `live`) (1) không uống bình máu; (2) không nhận độc / suy yếu
của người thách đấu; (3) khiên của nó không đỡ đòn; (4) buff vừa bật bị trừ lượt ngay trong lượt bật (chế độ `live`
đếm lượt liền) nên khiên / thủ thế của máy ngắn hơn người một lượt — nguyên nhân chính ở Kiếm Sĩ: sát thương thô hai
bên ngang nhau nhưng khiên người thách đấu đỡ 63.8k so với 43.5k của máy. Sửa trong `Engine.mirror_strike/…` và
`mirror_guard`: máy uống bình dưới 50% máu (cùng luật bình đánh người), nhận debuff, khiên đỡ đòn, buff mới +1 lượt.
Thêm đòn mở màn `RULES.arena.first_strike_mult` = 0.5 (như đồ sát). Sau sửa: 44 / 58 / 54 / 69%.

Bảng hệ số lớp riêng cho Đấu trường `RULES.pvp.class_taken_arena_by_rebirth` (đối thủ có `arena: true`; đồ sát dùng
`class_taken_by_rebirth`), tự chỉnh như đồ sát: `PVP=arena TUNE=1 WRITE=1 mix run --no-start scripts/pvp/tune.exs`;
test `mix test --only balance` kiểm cả hai chế độ.

## Tỉ lệ ô đồ rơi (2026-10-26, anh yêu cầu "làm 3")

`RULES.loot.gear_slots`: vũ khí 38 → 25%, giáp (bộ) 43 → 55%, khiên 13 → 7%, trang sức 6 → 13%. Lý do (audit
`docs/archive/BALANCE_AUDIT_2026-10-26.md`): giáp lên rất chậm (cấp 1 → 12 → 17 qua 10 lần chuyển sinh) trong khi vũ khí đã cấp
47 từ r0; trang sức gần như không rơi.

## Đấu trường / chiến bang: nói rõ kết quả (2026-10-26, anh duyệt)

Người chơi thua trận Đấu trường mà đối thủ cũng 0 máu tưởng là lỗi, và không biết vì sao chiến bang không lên điểm.
Không đổi luật, chỉ thêm thông báo:
- Cả hai cùng gục (đối thủ máy ra đòn cuối cùng lúc): nhật ký ghi "⚖ Cả hai cùng gục: bạn bị đánh lố X% máu, <đối thủ>
  lố Y% → … thắng" (bên bị đánh lố ít hơn, so với máu tối đa, thắng — luật cũ).
- Đấu với thành viên bang địch mà không được điểm: dòng kết quả thêm lý do ("chỉ thắng mới được điểm" / "đã thắng
  người này N lần"). `GuildWars.record/2` trả `{:error, :limit}` khi quá `same_target_max`; thêm `war_between/2`.
- Danh sách Đấu trường (gợi ý, tìm theo tên) hiện [ký hiệu bang], bang địch đang chiến tô đỏ như trên bản đồ.
Test `test/hac_long_web/guild_war_arena_test.exs` đi hết đường thật (lệnh `pvp_challenge` qua kênh).
- Nhật ký trận đánh người: dòng khiên / phản sát thương / đòn mở màn ghi **sau** dòng "Bạn gây N sát thương" (trước đây
  ghi trước nên đọc như bị phản đòn khi chưa đánh); phản đòn ghi rõ "… phản lại N sát thương cho bạn". Đấu trường không
  hồi máu trước trận: dòng đầu "❤ Bạn vào trận với X / Y máu" (người chơi vào trận còn ít máu, một lần phản đòn đã gục).

## Kho Đồ lên GitHub Pages (2026-10-26, anh duyệt cách 1)

Workflow `.github/workflows/kho-do-pages.yml` dựng `scripts/kho_do/build.sh` trên `main` (khi đổi dữ liệu game / lib /
hình Pixel / scripts/kho_do) và đăng GitHub Pages. Trang là phần thân của artifact nên bước đăng thêm doctype, charset
UTF-8, viewport; đổi tên thành `index.html`, bỏ `data.json`. Chỉ có hình Pixel CC0, không asset MU (CLAUDE.md §7).

## Sự kiện đánh chung theo phòng (2026-10-26, anh "A làm cả 3 mục")

Kiểu MU: mọi người trong cùng một sự kiện đánh chung quái. Trước đây Quảng Trường Quỷ / Lâu Đài Máu / Kalima là bản đồ riêng của
từng người và quái mạnh theo chuyển sinh của **người đánh** (tổ đội lách bằng người chuyển sinh ít đánh). Hệ số
`RULES.event_scale` (máu / thủ × (1 + 0,4k), công × (1 + 0,15k), thưởng × (1 + 0,2k)) giữ nguyên, chỉ đổi `k`
(`Engine.scale_event/2` nhận `k`, `event_scale.version` 2). Trùm sự kiện vẫn "máu trâu" (anh: "mục đích là để máu trâu").

**Phòng theo mốc chuyển sinh** `RULES.event_rooms.bands` [0–1], [2–3], [4–5], [6–7], [8–9], [10+] (`HacLong.Game.EventRooms`):
quái của phòng mạnh theo mốc **cao nhất** của khoảng (`k = min(đến, max_rebirths)`), người chuyển sinh ít trong phòng không làm
quái yếu đi.

1. **Hỗn Chiến Thành**: mỗi khoảng một bản đồ `chaos_castle`, `chaos_castle_1..5` (`scripts/gen_cc_rooms.py`), thả quái /
   kết thúc / thưởng theo từng phòng. **Vương Miện** Công Thành Chiến cố định `event_scale.crown_rebirths` = 10. **Quái vàng**
   Golden Invasion mạnh theo vùng như quái thường (không nhân).
2. **Quảng Trường Quỷ, Lâu Đài Máu**: phòng = đợt mở + khoảng chuyển sinh + bậc cấp (`tiers`), mỗi phòng một tiến trình
   `HacLong.EventRoom` (Registry + DynamicSupervisor): chung bản đồ, chung quái, **chung máu quái**, thấy nhau trên bản đồ (kênh
   `event_room:<id>` đẩy sự kiện `map` như bản đồ chung). Giờ kết thúc là của phòng (người vào sau còn ít giờ hơn).
   - Đánh: chạm quái lấy máu chung (`engage`), mỗi đòn trừ máu chung (`hit`). **Người hạ** nhận thưởng trận theo phần sát
     thương mình gây lên con đó (một mình hạ: đủ) và **điểm** Quảng Trường / số quân canh Lâu Đài; **người cùng đánh** con đó
     thắng trận, vàng / kinh nghiệm theo phần sát thương (không điểm, không rơi đồ).
   - Quảng Trường: hạ hết quái, một người lên cầu thang là cả phòng sang đợt sau (về chỗ vào bãi mới). Qua hết đợt / hết giờ:
     mỗi người nhận thưởng theo **điểm của mình** (`DevilSquare.finish/3`, bảng xếp hạng ngày như cũ).
   - Lâu Đài: bước (quân canh → cổng → trùm) là của phòng. Hạ Hiệp Sĩ Máu: người gây **nhiều sát thương nhất lên trùm** nhận
     `reward.success` đầy đủ (Lông Vũ Kền Kền); người khác vàng / kinh nghiệm `success` × phần sát thương lên trùm cộng thưởng
     `partial` theo số quân canh **mình** hạ (`BloodCastle.room_reward/4`). Hết giờ: `partial` theo quân canh mình hạ.
3. **Kalima theo tổ đội**: phòng `kal:p<tổ đội>` (một mình: `kal:u<người>`). Một người dùng Bản Đồ Thất Lạc mở phòng; đồng đội
   bấm Vào Kalima ở Người Gác Tháp lúc phòng còn mở thì vào cùng, **không tốn bản đồ**. Quái mạnh theo người chuyển sinh
   **nhiều nhất** trong tổ đội (đọc database lúc mở). Hạ Kundun: **cả phòng cùng thắng** (`reward.success` mỗi người).

Quyết định nhỏ tự chọn: quái phòng chung đứng yên (không đi lang thang); người rời (cổng `<`, gục ngã) chỉ mình kết thúc lượt;
phòng hết người thì đóng; người offline lúc phòng kết thúc thì kết thúc ở bước đi sau (phòng không còn → thưởng như hết giờ);
lượt riêng cũ (không có `room`) vẫn chạy như trước. Test: `test/hac_long_web/event_room_test.exs`, e2e `e2e/eventroom.mjs`.
- Máu chung hiện ngay trên màn trận (2026-10-26, anh "có làm đi"): ai trong phòng đánh trúng con quái thì mọi người đang
  đánh con đó nhận máu mới ngay (sự kiện kênh `shared` như đánh chung tổ đội, khóa `encounter.room_key`), màn trận ghi
  "N người cùng đánh". Session của từng người cũng giữ máu mới (`{:room_hp, ...}`) để lần đẩy nhân vật sau không trả máu cũ.

## Bot chơi như người thật (2026-10-26, anh "làm tất cả, như người chơi thật")

Bot chuyển sinh 10 lần mà không có cánh, không leo tháp, không có thú. `HacLong.Bots.Brain` thêm (số ở `RULES.bots.play`):
- **Cánh:** lỗi chính là bot ghép cánh xong **không bao giờ mặc** (bước "mặc đồ tốt hơn" chỉ xét `Engine.gear_slots/0`, không
  có ô cánh) nên ghép mãi; nay mặc cánh trong túi khi chưa có / bậc cao hơn / cùng bậc ép cao hơn. Chưa có cánh thì làm cánh
  trước khi ép đồ đang mặc (ép sẵn món làm cánh lên +5 kể cả khi chưa có Ngọc Hỗn Nguyên); có cánh rồi ép cánh như đồ khác.
- **Thú cưng:** như mô phỏng `Journey` (hàm sức thú chung `Pets.power/3`): mua / thuần phục con mạnh hơn hẳn khi giá ≤ 30 %
  vàng dư, dắt con mạnh nhất, dư nhiều vàng thì cho ăn.
- **Tháp Vô Tận:** từ cấp 30, tiến trình bot hẹn 30–60 phút một lần: hồi máu rồi vào từ tầng bắt đầu cao nhất, hạ hết quái,
  lên tầng; xong chặng 10 tầng, máu < 50 % sau một tầng, hoặc hết bình mà máu < 30 % thì ra cổng.
- **Sự kiện:** Quảng Trường Quỷ / Lâu Đài Máu đang mở → hồi máu rồi vào (ghép vé từ mảnh hoặc mua); Kalima: ghép Bản Đồ
  Thất Lạc từ 5 Dấu Ấn rồi vào. Trong phòng đánh quái gần nhất, hết quái thì lên đợt sau / bước ra như người chơi.
- Sửa lỗi cũ: bot chưa cầm gì tay trái nhặt được khiên thì lỗi `not nil` mỗi nhịp, đứng im.
Chạy thử 4 bot CS 10 trên máy: sau ~6 phút cả 4 có thú, 3 bot mặc cánh +2/+3 (1 bot ghép hỏng, đang ép món mới), kỷ lục tháp
4–9, đã vào Quảng Trường, Lâu Đài, ghép Bản Đồ Thất Lạc. Test `test/hac_long/bots/brain_play_test.exs`.

## Màn kết quả trận: nút Tiếp tục trước danh sách đồ rơi (2026-10-26, anh báo)
Trùm rơi nhiều đồ thì danh sách dài đẩy nút "Tiếp tục" / "Về nhà" ra khỏi màn hình điện thoại. Nút nay nằm ngay dưới dòng
kinh nghiệm / vàng, trước danh sách đồ.

## Đồ sát: bỏ giới hạn mỗi giờ, bảo vệ 30 giây (2026-10-26, anh "bỏ mỗi giờ đi, giảm xuống bảo vệ 30s thôi")
- Bỏ `RULES.slay.per_target_hour` (đồ sát cùng một người tối đa 3 lần / giờ): không còn giới hạn số lần đồ sát.
- `RULES.slay.protect_s` 120 → 30: người vừa gục trong đồ sát được bảo vệ 30 giây (tự đi đồ sát thì mất bảo vệ như cũ).
- Tên đỏ, mất vàng gấp đôi khi tên đỏ gục, vùng an toàn giữ nguyên.

## Ép từ khung đồ (2026-10-26, anh "ok làm 1 và 2")
> Đã bỏ (2026-10-26, anh: "bỏ phần gợi ý và cả phần di chuyển tới NPC luôn"): khung đồ không còn xem trước ép và nút "Ép
> ở …"; ép như cũ ở Thợ Rèn / Lão Hỗn Nguyên (thẻ Đang mặc / Trong túi). Giữ phần khung đồ cuộn bên trong (dưới đây).
Nút "Ép" trong khung đồ trước chỉ nhắc "mang tới Thợ Rèn" (và đồ đang mặc không có nút). Nay:
- Khung đồ (đang mặc lẫn trong túi) xem trước bước ép kế tiếp: "Ép +L → +L+1 ở Thợ Rèn / Lão Hỗn Nguyên", tỉ lệ (đã tính
  May mắn) hoặc "chắc chắn", thất bại thế nào, từng loại ngọc (đủ xanh, thiếu đỏ), vàng; tối đa thì "Đã ép tối đa +11".
- Nút "Ép ở Thợ Rèn" (+0…+9) / "Ép ở Lão Hỗn Nguyên" (+10, +11): chọn sẵn món (thẻ Đang mặc / Trong túi, đứng đầu "đã
  chọn"), ở bản đồ khác thì dịch chuyển về Làng (tốn vàng như bảng chọn bản đồ), đi bộ tới NPC, mở bảng ép. Luật không đổi
  (vẫn phải đứng cạnh NPC). Đang trong trận / Tháp / phòng sự kiện thì nút khóa, ghi lý do. e2e `e2e/forgego.mjs`.
- Bổ sung (anh: "item nhiều dòng sẽ lố màn hình"): khung đồ cao tối đa bằng màn hình; phần thông tin cuộn bên trong (mờ ở mép
  dưới khi còn dòng), hàng nút (Trang bị / Ép / Vứt…) luôn ở dưới cùng. Xem trước ép gọn: ngọc + vàng chung một dòng.
  e2e `e2e/longtip.mjs` (360 × 640, đồ 6 dòng Excellent + May mắn + Bộ Thần + 9).

## Hình nhân vật không kẹt "hình trần" khi một lớp ảnh tải hỏng (2026-10-27, anh hỏi "tại sao nhân vật là k có đồ")
- Server gửi đủ ngoại hình (`look`) của người khác — kiểm toàn bộ nhân vật trong DB, mọi lớp ảnh đều có trong `assets/doll`. Lỗi nằm ở `doll.js`: một lớp ảnh tải hỏng (mạng chập chờn, điện thoại vừa mở lại app) thì ảnh đó hỏng vĩnh viễn trong phiên, và **mọi** nhân vật dùng lớp đó bị thay bằng hình trần mặc định (`hero.png`) tới khi tải lại trang.
- Sửa: lớp hỏng tự tải lại sau 1 s / 3 s / 8 s; vẫn hỏng thì bỏ riêng lớp đó khi ghép (vẫn thấy giáp, tóc, vũ khí còn lại). e2e `doll.mjs`.

## Khung NPC gọn: Thợ Rèn, Lão Hỗn Nguyên (2026-10-27, anh "làm hết")
- **Tab** đầu khung NPC, dính trên đầu khi cuộn, nhớ tab đã mở theo NPC (trình duyệt): Thợ Rèn `Mua · Bán · Ép đồ · Rèn · Rương` (mặc định Mua); Lão Hỗn Nguyên `Ép +10/+11 · Cánh · Pha dòng · Ngọc & vé` (mặc định Ép +10/+11). Nhóm công thức tính theo dữ liệu: ra cánh (`out` là cánh), có `mode` (pha dòng), còn lại.
- **Chấm báo** trên tab: số món ép được ngay (cả đang mặc lẫn trong túi) / số công thức đủ nguyên liệu.
- **Hàng ép gọn**: tên + ô; dòng dưới "Lên +N · tỉ lệ · ⚠ (có rủi ro) · ngọc cần dạng chip". Chạm vào món mở chi tiết (chỉ số tăng, rủi ro đầy đủ, nguyên liệu). Nút ép và nút Ngọc Sinh Mệnh xếp dọc bên phải.
- **Sắp xếp + gập**: món ép được lên đầu, rồi món thiếu nguyên liệu; món đã tối đa / phải ép ở Lão Hỗn Nguyên gập dưới "Đã tối đa / ép tiếp ở Lão Hỗn Nguyên (n)" (tự mở khi món vừa ép rơi vào đó). Máy Hỗn Nguyên: công thức chưa đủ nguyên liệu gập dưới "Chưa đủ nguyên liệu (n)". Phần gập giữ trạng thái mở khi server đẩy cập nhật.
- Chỉ đổi giao diện; luật, tỉ lệ, lệnh gửi server không đổi (bot gửi lệnh thẳng, không ảnh hưởng). e2e `npctabs.mjs`.

## Bot cuối game: tránh chỗ gục nhiều, luyện vùng chuyển sinh, dọn túi, cho thú ăn từ từ (2026-10-27, anh "ok làm hết")
Kiểm 20 bot (đều CS10 cấp 50): 11 bot chưa hạ được Kim Long / Hắc Long, gục 10–27 lần mà vẫn quay lại phòng trùm; CS10 cấp tối đa thì luyện mãi bản đồ cấp ≤ 51 (kinh nghiệm bỏ phí); 2 bot đầy túi 40/40; vừa mua thú là cho ăn dồn 34 lần trong 30 giây (≈ 1,1 triệu vàng).
- **Tránh chỗ gục nhiều**: gục `bots.play.avoid.deaths` (3) lần trong `window_min` (30) phút ở cùng một bản đồ (phòng trùm, bản đồ vùng chuyển sinh) thì tránh bản đồ đó `hours` (2) giờ rồi thử lại; trong lúc tránh đi luyện / ép đồ. Tiến trình bot nhớ (không lưu DB; khởi động lại server thì quên).
- **CS tối đa + cấp tối đa**: luyện ở vùng chuyển sinh đã mở, khó dần (vùng 1 bản đồ 1 → …): hạ đủ `forge.realm_kills` (30) quái ở bản đồ trước mới sang bản đồ sau; bản đồ đang tránh thì đứng ở bản đồ trước nó; bản đồ đầu tiên cũng đang tránh thì về bản đồ thường. Vùng chuyển sinh khi cần hạ chúa tể (chưa CS tối đa) dùng cùng cách tránh.
- **Dọn túi**: túi trang bị ≥ `bots.sell.full_at` (35) món thì về Làng bán đồ thừa ở Thợ Rèn; đang ở Làng thì bán tới còn `down_to` (20) món. Đồ thừa: chưa khóa, chưa ép, không Excellent / May mắn / đồ Thần, không phải cánh, và lớp mình không mặc được hoặc không hơn món đang mặc ở ô đó. Chưa có cánh thì giữ một món làm cánh.
- **Cho thú ăn từ từ**: mỗi lần cách `bots.play.feed_every_min` ([2, 5]) phút, ngẫu nhiên; điều kiện vàng (`feed_mult`) giữ nguyên.
- Số liệu ở `RULES.bots` (version 5). Test `brain_endgame_test.exs`.

## Bot dùng ngọc khôn hơn (2026-11-06, anh "ko tăng tỉ lệ rơi ngọc, nhưng có cách nào chỉnh bot để bot thông minh hơn")
Không đổi tỉ lệ rơi. Hai chỗ bot phí Ngọc Ước Nguyện:
- **Thay đồ bỏ mất cấp ép**: trước đây so món mới với món đang mặc chỉ theo chỉ số gốc, nên món +5 bị thay bằng món +0 nhỉnh hơn chút và mất trắng 5 viên ngọc. Nay so cả phần cộng từ cấp ép (`Engine.upgrade_bonus/2`).
- **Rải ngọc đều 9 ô**: trước đây ép món cấp thấp nhất trước (mũ, giày, nhẫn… ngang vũ khí). Nay dồn vào `bots.forge.focus_slots` (vũ khí, giáp, cánh, khiên) trước; ô khác chỉ ép khi kém món đáng giá thấp nhất `focus_lead` (3) cấp.

## Bot không kẹt trong tháp (2026-11-06, anh báo "tất cả bot bị kẹt ở tháp vô tận")
"Tháp Vô Tận" trong danh sách online là bản đồ riêng `tower`, dùng chung cho Tháp, Quảng Trường Quỷ, Lâu Đài Máu, Kalima. Nguyên nhân: ở Lâu Đài / Kalima khi hết quái mà chưa xong (chờ trùm), bot đứng im không gửi lệnh; không có đường tới quái / cầu thang thì cũng đứng im. Server chỉ xét "hết giờ" và "phòng đã đóng" (vd. sau khi khởi động lại server lúc bot đang trong phòng) khi người chơi bước đi, nên bot đứng im thì kẹt mãi.
- Chờ trong tháp: bot đi qua lại ô trống (không bước vào cổng / cầu thang), mỗi 3–5 giây một bước; hết giờ / phòng đóng thì bước đó đưa về Làng như người chơi.
- Chốt an toàn: ở bản đồ tháp quá `bots.play.tower_max_min` (40) phút liền thì đi ra cổng.

## Câu hỏi bảo mật (2026-11-06, anh "ở mục đăng kí thêm mục 1 câu hỏi bảo mật, lúc bấm quên mật khẩu thì người dùng có thể khôi phục bằng câu hỏi bảo mật")
- **Đăng ký:** chọn một câu trong `RULES.account.security_questions` (6 câu, sửa trong rules.json) và nhập câu trả lời 2–60 ký tự. Câu trả lời lưu dạng băm PBKDF2 như mật khẩu (`users.security_answer_hash`), chuẩn hóa trước khi băm: không phân biệt hoa thường, bỏ khoảng trắng thừa (giữ dấu tiếng Việt). Giao diện bắt buộc; API `/api/register` vẫn nhận đăng ký không có câu hỏi (công cụ, test, tài khoản bot).
- **Quên mật khẩu:** nhập tên đăng nhập → hiện câu hỏi → trả lời đúng + mật khẩu mới thì đổi mật khẩu, thu hồi mọi token cũ, đăng nhập luôn. Chống dò: sai `recover_per_user` (5) lần trong `recover_window_min` (60) phút theo tên đăng nhập thì phải đợi; theo IP 20 lần / giờ; xem câu hỏi 30 lần / giờ / IP. Xem câu hỏi cho biết tài khoản có tồn tại hay không (chấp nhận, có giới hạn tần suất).
- **Tài khoản cũ / quên câu trả lời:** gửi yêu cầu cho quản trị như trước ("Quên mật khẩu" ở tab Quản trị). Cài đặt nhắc đặt câu hỏi nếu chưa có; đổi câu hỏi cần mật khẩu hiện tại.
- Schema: thêm `users.security_question`, `users.security_answer_hash` (migration `20261113000000_add_security_question`, CHANGE_REASON trong file). API mới: `POST /api/question`, `/api/recover`, `/api/security`; `/api/me` trả thêm `question`. e2e `secq.mjs`.

## Thú cưng 3 nhóm, chỉ cộng chỉ số (2026-11-06, anh "ko cho thú cưng tham gia trực tiếp trận đánh… chia 3 nhóm, nhưng bỏ kĩ năng")
Kiểu MU: thú là món đi theo cộng chỉ số, không ra đòn.
- **Bỏ:** cú cắn trong trận (`Pets.bite`), mọi kỹ năng thú (Liếm Vết Thương, Húc Ngã, Móc Túi, Phấn Độc, Cắn Xé; Long Vương: Thủy Long Ba, Long Lân Hộ Thể, Long Vương Hồi Sinh). Nhật ký trận không còn dòng "🐾 … cắn thêm". Đấu trường / đồ sát cũng vậy.
- **Ba nhóm** (`PETS.group`): `war` ⚔️ Chiến (tấn công, chí mạng), `guard` 🛡️ Hộ vệ (máu, phòng thủ, **giảm sát thương nhận** `reduce`, tối đa 50 %), `luck` 🍀 Tài lộc (kinh nghiệm, vàng rơi). Long Vương `all` (Thần thú) cộng cả ba. Thú thuần thuộc nhóm Chiến: công `tame_bonus` + `tame_realm_bonus` × k, chí mạng `tame_crit`.
- **Giữ sức mạnh:** phần sát thương trung bình cú cắn cũ quy đổi vào % tấn công / chí mạng; `bonus_per_level` 0,05 → 0,08 (cấp 20 ×2,52) vì cú cắn cũ tăng mạnh theo cấp. So sức tấn công cấp 1 / cấp 20 (cũ → mới, chí mạng tính nửa): Ác Quỷ 0,17 → 0,18 / 0,44 → 0,45; Satan 0,15 → 0,16 / 0,40 → 0,39; Chó Săn 0,09 → 0,09 / 0,29 → 0,21.
- Dữ liệu: `pets.json` version 3, `RULES.pets` version 3 (bỏ `bite_*`, `skill*_level`, `skills`). Thành tựu "Thầy Dạy Thú" giữ (nuôi thú lên cấp 5), bỏ chữ "học kỹ năng".

## Nhật ký trận: tên, dùng gì, gây bao nhiêu (2026-11-06, anh "trong khung thông tin đánh quái… chú ý ko xài từ bạn")
- Dòng đánh: "`Tên`, `Đòn thường | tên kỹ năng`, gây `N` sát thương" (+ "(CHÍ MẠNG!)", nhiều đòn, khắc hệ); trượt: "`Tên`, `dùng gì`, đánh trượt" (thay "Trượt! X tránh được…" / "Bạn né được…"); phản đòn: "`Tên người bị phản`, bị phản `N` sát thương". Quái / đối thủ ghi cùng cách (chiêu đặc biệt của quái là tên chiêu).
- Mọi dòng khác trong nhật ký trận đổi "Bạn / bạn" thành tên nhân vật (uống bình, choáng, độc, hạ quái…), kể cả đồ sát. Đối thủ đọc nhật ký của nhau (đồ sát, đấu trường) không cần đổi góc nhìn nữa (`BattleText.mirror` chỉ thêm tên ở đầu dòng không nhắc tên).

## Quà mọi người: tick dòng như tặng người cụ thể (2026-11-06)
Form quà qua hộp thư (mọi người lẫn một người) có thêm ô tick May mắn, Kỹ năng, Đồ Thần, các dòng Excellent và dòng phụ cánh như "Chỉnh nhân vật → Trang bị". Món có tick gửi bằng khóa `gearx:<base64 JSON>` (đã có cho đồ tràn túi), nay nhận thêm `up` (+N); server kiểm Kỹ năng chỉ vũ khí, Đồ Thần chỉ món bộ giáp, cánh không có Excellent.

## Chỉ số thú cưng ghi rõ theo cấp (2026-11-06, anh hỏi Long Vương +10% / +8% nhưng hồ sơ hiện +20% / +16%)
Không phải lỗi: số trong mô tả thú là ở cấp 1, chỉ số thật nhân `1 + bonus_per_level × (cấp − 1)` (Long Vương cấp 20 ×1,95 với hệ số cũ). Cửa hàng / thẻ Long Vương ghi "(cấp 1)" và hệ số theo cấp; hồ sơ ghi cấp thú, rê chuột vào % thấy cách tính.

## Bỏ Nhà: Thủ Kho ở Làng (2026-11-06, anh yêu cầu)
Nhà riêng không cần thiết: bỏ bản đồ `home`, đồ trang trí (`furniture.json`, Thợ Mộc, lệnh `decor_*`, điểm tiện nghi +% EXP, thăm / khen nhà, thành tựu "cozy", gói trang trí lễ hội). Tủ Đồ (gửi / lấy đồ, vàng) chuyển về NPC **Thủ Kho** giữa Làng, cạnh **Rương Gia Truyền** và giếng hồi máu; gục ngã / điểm hồi sinh về Đá Dịch Chuyển ở Làng. Dữ liệu cũ của nhân vật (đồ trang trí đã đặt) bỏ qua khi nạp, đồ trong tủ giữ nguyên. Hướng dẫn tân thủ giữ 5 bước trong dữ liệu (bước 0 "ra Làng" tự xong) để nhân vật đang làm dở không lệch; hiển thị 4 bước.
Làng vẽ lại: hồ sen có cầu, đèn lồng, nhà quanh quảng trường, giếng ở giữa; vị trí các NPC cũ giữ nguyên.

## Thú cưng: máu / MP cộng số (2026-11-06, anh duyệt đề xuất)
Máu tối đa của thú không còn cộng %, mà cộng **số cố định × cấp thú** (`PETS.flat`): Cừu Bông +15, Thiên Thần Hộ Mệnh +25, Tinh Linh Hộ Vệ +35, Bằng Mã Lửa +8, Long Vương +30 máu mỗi cấp; thêm MP: Quạ Đen, Quỷ Satan +5, Long Vương +10 MP mỗi cấp (cấp 20: Tinh Linh +700 máu, Long Vương +600 máu / +200 MP). Phòng thủ, tấn công, giảm sát thương, kinh nghiệm, vàng vẫn %. Cộng sau mọi phần nhân (Excellent, món ăn), nên không phình theo cấp nhân vật. So sức thú (bot, mô phỏng) đổi máu / MP cộng số ra % theo `RULES.pets.power_ref`.

## Quản trị: bật / tắt quái di chuyển (2026-11-06)
Quái trên bản đồ do server điều khiển, mọi người thấy chung, nên công tắc là của cả server (Quản trị → Bản đồ), không phải cài đặt riêng từng người. Tắt: quái đứng yên trên mọi bản đồ (vẫn đánh, hồi sinh như thường; trùm vốn đã đứng yên). Không thêm bảng: trạng thái là dòng `admin_log` op `mob_move` mới nhất (`params.on`), đệm trong `:persistent_term`; khởi động lại vẫn giữ, chưa đặt bao giờ thì bật. Chỉ quản trị viên (không phải điều hành viên).

## Bình máu / mana hồi số (2026-11-06, anh yêu cầu; anh chọn "cách A")
Như thú cưng: bình không còn hồi % máu / MP tối đa mà hồi số cố định (`heal` / `mana` trong `items.json`). Một con số không vừa cả đầu lẫn cuối game (bản thử 150 / 500 / 1 500: bình nhỏ hồi 50–75 % máu lúc mới chơi), nên bình mở theo cấp (`buy_level`, kiểu MU):

| Bình | Máu | MP | Mua từ | Giá |
|---|---|---|---|---|
| Nhỏ | 60 | 25 | cấp 1 | 10 |
| Vừa | 400 | 120 | cấp 10 | 60 |
| Lớn | 1 800 | 400 | cấp 25 | 200 |

Đã chuyển sinh (cấp về 1, máu vẫn cao) thì mua được cả ba. Giá cố định (`potion_price_per_level` 0.1 → 0: trước tăng theo cấp vì lượng hồi tăng theo máu). Quái rơi bình Vừa từ cấp 10, Lớn từ cấp 25 (`loot.potions`, trước 9 / 20). Đánh người vẫn × `RULES.pvp.potion_mult`.

Số chốt bằng mô phỏng hành trình (4 lớp, 6 lần chuyển sinh, seed 1 / 2; bản % cũ chết 33 / 30): bộ anh duyệt đầu 50 / 300 / 1 200 (cấp 15 / 30) chết 45 / 65 — thiếu bình đủ mạnh ở cấp 11–30 lần chơi đầu (bản cũ mua được bình Lớn 70 % từ đầu) và bình Lớn hồi chỉ ~45 % cuối game; bộ trên chết 34 / 29.
Bot (`Brain.restock`): chỉ đếm loại bình còn hồi ≥ `potion_heal_min` máu tối đa khi quyết định đi mua — trước đó bot giữ hàng trăm bình nhỏ nhặt từ đầu game nên không bao giờ mua bình Lớn và chết liên tục cuối game.

## Nhật ký trận dễ đọc (2026-11-06, anh duyệt: chỉ máu quái, giữ icon)
Mỗi dòng đánh / trượt / phản / uống bình / hồi máu có thêm các phần (`who`, `name`, `act`, `dmg`, `crit`, `miss`, `reflect`, `heal`, `mp`, `potion`, `hits`, `note`, `left`, `turn`); client vẽ câu ngắn kiểu: **Tên** dùng <u>Kỹ năng</u>. ⚔ **146** (máu còn lại: 1 930) / **Tên** gây ra ⚔ **35** 💥 chí mạng / **Tên** đánh trượt. / **Quái** bị phản ⚔ **8** / **Tên** uống Bình Máu Lớn, hồi ❤ **1 800**. Tên nhân vật màu vàng, quái / đối thủ màu đỏ, kỹ năng gạch dưới; chỉ hiện máu còn lại của quái; mỗi lượt một khối (cách dòng). `text` giữ câu đầy đủ như cũ (bot, test, dòng không có phần thì hiện chữ như trước).

## Đưa về Làng (2026-11-07, anh duyệt)
Gỡ kẹt: Quản trị có nút 🏠 Về Làng ở từng người (danh sách online, tra cứu; bot cũng là tài khoản) và "Đưa mọi bot về Làng" (thẻ Bản đồ). `Session.to_village/2`: đang trong trận thì kết thúc như bỏ chạy (quái nhả ra, không mất gì), rời tháp / phòng sự kiện, về Đá Dịch Chuyển ở Làng; ghi `admin_log` như lệnh quản trị khác. Chỉ quản trị viên. Bot tự gỡ kẹt: không nghỉ mà vị trí, máu, kinh nghiệm, vàng, cấp, lượt trận không đổi quá `RULES.bots.play.stuck_min` (10) phút thì tự về Làng (log `bot … kẹt ở …`), chặn cả kiểu kẹt chưa biết.

## Logo app vector (2026-11-07)
Logo cũ là hình rồng pixel 32×32 phóng to nên vỡ hạt. Thay bằng `priv/static/app/logo.svg` tự vẽ (CC0): rồng đen viền vàng trong vòng vàng, nền đỏ tím đậm; `node e2e/app_icons.mjs` xuất PNG 512 / 192 / 180 / 32, bản maskable (thu vào vùng an toàn) và favicon.ico; đổi `?v=4` để máy tải lại.

## Chuyển sinh vô hạn (2026-11-07, anh duyệt)
Quá `max_rebirths` (10) vẫn chuyển sinh được, nhưng không phình sức: mỗi lần sau mốc 10 chỉ thêm `character.endless_points` (10) điểm tiềm năng (điểm sau lần n = 10 × 25 + (n − 10) × 10; trước đó n × 25), kinh nghiệm lên cấp như mốc 10; muốn chuyển sinh lần n + 1 (n ≥ 10) phải đã hạ chúa tể vùng chuyển sinh 10 tổng cộng n − 9 lần (Sổ quái), nên mỗi lần phải hạ lại. Không thêm vùng mới; quái sự kiện, đồ sát, đấu trường vẫn tính như mốc 10 (bảng hệ số dùng dòng cuối, phòng sự kiện chặn ở 10). Bảng xếp hạng đã sắp theo số lần chuyển sinh trước. Bot (và mô phỏng hành trình) dừng ở mốc 10. Quản trị đặt số lần chuyển sinh tới 999.

## Nhiều nhân vật (2026-11-07, anh duyệt; xóa nhân vật thì đồ mất hẳn)
Mỗi tài khoản tối đa `RULES.account.max_characters` (5) nhân vật, một nhân vật online một lúc.
- **Mô hình** (CHANGE_REASON schema, migration `multi_characters`): mỗi nhân vật là một dòng `users` riêng (mã người chơi); nhân vật thêm có `account_id` = tài khoản đăng nhập, tên đăng nhập nội bộ `~<tài khoản>~…`, mật khẩu ngẫu nhiên, không đăng nhập được. Dòng của tài khoản cũ vừa là tài khoản vừa giữ nhân vật đầu, nên dữ liệu cũ không phải chuyển và mọi bảng gắn theo mã người chơi (bạn bè, bang, thư, chợ, đồ sát, đấu trường, Long Vương, xếp hạng…) tự thành theo nhân vật.
- **Protocol** (CHANGE_REASON): `GET /api/me` thêm `characters`, `max_characters`; `POST /api/characters` → `{cid}` (chỗ tạo nhân vật: dòng chưa có nhân vật hoặc dòng mới); `POST /api/characters/delete {cid, name, password}`; `POST /api/ws-ticket {cid}` (chỉ nhân vật của tài khoản). WebSocket: `user_id` là mã nhân vật, tên đăng nhập / vai trò lấy từ tài khoản. Vào nhân vật này thì kênh của nhân vật khác cùng tài khoản nhận `kicked` (client về màn chọn nhân vật, không tự nối lại) và Session của nó tắt.
- **Theo nhân vật**: bạn bè, bang, tổ đội, giao dịch, chợ, thư riêng, đồ sát, đấu trường, chiến bang, xếp hạng, thành tựu, thú cưng, nhiệm vụ, việc hằng ngày.
- **Theo tài khoản**: đăng nhập, mật khẩu, câu hỏi bảo mật; cấm chat / khóa (ghi mọi dòng của tài khoản, nhân vật tạo sau cũng nhận); chặn chat (nhân vật nào chặn thì cả tài khoản không thấy chat mọi nhân vật của tài khoản bị chặn); **Thủ Kho dùng chung** (bảng `account_storage`: đồ thường, đồ hiếm kèm cấp ép, vàng, số lần mở rộng; Tủ Đồ riêng kiểu cũ tự chuyển vào thùng chung lần đầu vào game; đồ hiếm vào / ra thùng ghi `gear_log` lý do `SHARED` với mã tài khoản, `HacLong.Audit` đối soát cả thùng); **Rương Gia Truyền** mỗi tài khoản một lần mỗi ngày; **quà quản trị gửi mọi người** mỗi tài khoản một thư, vào nhân vật chơi gần nhất (trong các nhân vật khớp bộ lọc).
- **Xóa nhân vật**: gõ lại tên và mật khẩu tài khoản; chủ bang phải nhường trước; đồ, vàng, bạn bè, bang, thư, hàng trên chợ của nhân vật mất hẳn (không chuyển vào thùng chung); thùng chung giữ nguyên. Nhân vật thêm: xóa dòng `users` (bảng gắn theo xóa kèm); nhân vật trên dòng tài khoản: xóa nhân vật và dữ liệu người chơi gắn theo mã đó, giữ những gì của tài khoản.
- **Quản trị**: tra cứu hiện tài khoản và mọi nhân vật (bấm để xem nhân vật khác); lệnh sửa nhân vật áp nhân vật đang xem; danh sách online ghi kèm `@tài khoản`.
- Bot: mỗi bot vẫn một tài khoản một nhân vật.
- **Màn chọn nhân vật** (anh chốt 2026-11-07, như MU): hiện mỗi lần mở game (tab / ứng dụng mới) và sau khi đăng nhập, kể cả tài khoản một nhân vật; danh sách theo thứ tự tạo, không đánh dấu nhân vật gần nhất, mỗi dòng là hình nhân vật mặc đồ đang mặc (`look` như hồ sơ, `/api/me` gửi kèm). F5, trang tự tải lại (server cập nhật, đổi ngôn ngữ), mất mạng nối lại thì vào thẳng nhân vật đang chơi của tab (nhớ trong `sessionStorage`, mất khi đóng tab). Chưa có nhân vật thì vào thẳng màn tạo nhân vật.

## Quản trị tới chỗ người chơi, hình nhân vật, Thủ Kho (2026-11-07)
- Quản trị: `goto_player` dịch chuyển nhân vật của quản trị tới bản đồ + ô của người chơi (bản đồ chung; `Session.teleport/2`, chung đường với "Đưa về Làng"). Ô "Số lần chuyển sinh" của Chỉnh nhân vật cho tới 999.
- Hình nhân vật hiện "không mặc gì" (bot, người khác) ở Quanh đây / hồ sơ / bảng người chơi: lúc ảnh các lớp đồ chưa tải xong `Doll.url` trả hình mặc định và những chỗ đó không vẽ lại. Nay `Doll.src` đánh dấu ảnh tạm (`data-doll`), tải xong `Doll.fix` thay đúng hình (dữ liệu `look` ở server vẫn đúng: kiểm 226 nhân vật không thiếu lớp nào).
- NPC Thủ Kho dùng hình người (hình Thợ Mộc cũ, CC0) thay hình cái tủ.

## Thú cưng: giảm tấn công (2026-11-07, anh duyệt)
Thú nhóm Chiến cấp 20 cộng tới +40% tấn công (bằng 8 dòng Excellent +5%). Giảm một nửa phần tấn công: Chó Săn 4%, Quạ Đen 5,5%, Bằng Mã Lửa 6%, Quỷ Satan 7%, Ác Quỷ Daemon 8%, Long Vương 8% (cấp 20 ×2,52: mạnh nhất khoảng +20%); thú thuần `tame_bonus` 0.05 → 0.025, `tame_realm_bonus` 0.012 → 0.006 (vùng 10, cấp 20 khoảng +21%). Chí mạng và các nhóm khác giữ nguyên.

## Lễ hội: nâng phần thưởng (2026-11-07, anh duyệt)
Trước: 3 kẹo đổi 60 + 12 × cấp vàng bất kể chuyển sinh (chuyển sinh 6 lần: mỗi kẹo ≈ 5% vàng của 5 trận đánh ra nó), Túi Quà đồ thường, bình máu. Nay (`RULES.events` version 2):
- Vàng: (60 + 12 × cấp) × (1 + số lần chuyển sinh) (CS 6, cấp 50: 4 620).
- Thêm ngọc: 15 kẹo → Ngọc Ước Nguyện, 25 → Ngọc Tâm Linh, 40 → Ngọc Sinh Mệnh.
- Túi Quà (12 kẹo): chắc chắn dòng cộng thêm từ +8 (+8 75%, +12 25%), 10% thêm một dòng Excellent.
- 3 Bình Máu Lớn (6 kẹo) giữ nguyên.

## Long Vương: thần thú độc nhất (2026-11-07, anh duyệt bản đầy đủ)
Sau khi giảm tấn công thú, Long Vương (câu 1/2 000 mỗi lần thả, mỗi giờ nổi một lần) chỉ ngang Ác Quỷ Daemon mua được. Thêm những gì chỉ Ngài có (`PETS.long_vuong`: `max_level`, `traits`; vẫn chỉ cộng chỉ số, không kỹ năng):
- **Cấp tối đa 30** (thú khác 20; `Pets.max_level/1`): % nhân ×3,32 (tấn công ≈ +27%, phòng thủ +33%, giảm sát thương nhận +20%; sau khi giảm tăng theo cấp: ×2,45), máu +900, MP +300. Cấp 21–30 cần thêm ≈ 2 450 trận (cho ăn được tới cấp 30).
- **Long Uy** (`traits.ward` 0.5): kháng một nửa choáng, độc / bỏng / chảy máu, suy yếu từ quái và người (nhật ký "🐉 Long Uy: … kháng được …").
- **Long Ân**: quái rơi ngọc ×1,25 (`traits.jewel`), thưởng trùm thế giới (vàng, kinh nghiệm) ×1,1 (`traits.boss`).
- Giao diện: tên vàng, nhãn "✨ Thần thú – Độc nhất", cấp hiện "x/30"; trên bản đồ vầng vàng và vảy rồng quanh chân khi dắt Ngài.
- Cân bằng đồ sát / đấu trường: nhân vật mẫu mốc 10 (`scripts/pvp/build.exs`, nhân vật tối đa) dắt Long Vương cấp tối đa (30); chỉnh lại hệ số lớp mốc 10.

## Thú cưng: tăng theo cấp thấp hơn (2026-11-07, anh duyệt)
`RULES.pets.bonus_per_level` 0.08 → 0.05: phần trăm cộng của thú nhân (1 + 0,05 × (cấp − 1)) — cấp 20 ×1,95 (trước ×2,52), Long Vương cấp 30 ×2,45 (trước ×3,32). Thú mạnh nhất cấp 20 (Ác Quỷ Daemon) tấn công ≈ +16%; Long Vương cấp 30 ≈ +20% tấn công, +25% phòng thủ, +15% giảm sát thương nhận. Máu / MP cộng số không đổi. Kiểm cân bằng mốc 10: đồ sát lệch 10%, đấu trường 3% — giữ hệ số.

## Long Vương mạnh hơn (2026-11-07, anh yêu cầu)
Sau khi giảm tăng theo cấp của mọi thú xuống 5%, Long Vương giữ mức riêng `PETS.long_vuong.per_level` 0.08 (`Pets.bonus_mult/2`): cấp 30 ×3,32 → tấn công ≈ +27%, chí mạng +10%, phòng thủ +33%, giảm sát thương nhận +20%, kinh nghiệm / vàng rơi +20%, cùng máu +900, MP +300, Long Uy, Long Ân. Hồ sơ hiện hệ số thật của thú (`pet_mult`). Cân bằng mốc 10: đồ sát lệch 6%, đấu trường 9% — giữ hệ số.

## Đấu trường: chỉ thách cùng hạng hoặc hạng trên (2026-11-07, anh chốt)
Hạng theo số lần chuyển sinh, dùng chung khoảng của phòng sự kiện (`RULES.event_rooms.bands`: CS 0–1, 2–3, 4–5, 6–7, 8–9, 10+). Chỉ thách đấu được người **cùng hạng hoặc hạng cao hơn** (`Arena.min_rebirths/1`: từ mốc đầu hạng mình trở lên); người hạng dưới không bị người hạng trên thách (không còn bị trừ điểm oan). Không thách nhân vật cùng tài khoản (chống nuôi điểm bằng nhân vật phụ). Gợi ý đối thủ và tìm theo tên chỉ ra người trong phạm vi được đánh (cùng hạng trước). Tab Đấu trường ghi hạng của mình. Đồ sát không đổi.

## Đồ sát: sửa nhật ký và bot không đánh trả (2026-11-07)
- Nhật ký người đánh hiện "máu còn lại: 9.999.548": máy tính trận đồ sát cộng tạm `@slay_pad` (10 triệu) vào máu bản sao đối thủ trong lượt. Nay `fix_slay_log` thay bằng máu thật của đối thủ, và sát thương ghi đúng phần đối thủ thật sự mất (sau đòn mở màn ×`first_strike_mult`, thủ thế / khiên / thú của họ) — trước ghi số trước khi giảm.
- Bot bị đồ sát đứng im: máu thấp thì bot chọn uống bình, nhưng đánh người giới hạn `potion_max` bình mỗi trận và `potion_cd` lượt chờ → lệnh bị từ chối, bot không làm gì tới hết giờ lượt. Nay `Engine.potion_ready?/1`: hết lượt uống thì bot đánh / dùng kỹ năng.
- Thẻ đối thủ trong trận đánh người (đồ sát, đấu trường) ghi thêm lớp và số lần chuyển sinh ("Kiếm Sĩ · CS 0 · Cấp 20 · …").
- Đòn mở màn ghi ngay trong dòng đánh đầu của người tấn công ("… gây ra ⚔ 544 💥 chí mạng (đòn mở màn ×0.5) (máu còn lại: 92)"), bỏ dòng "⚔ Đòn mở màn…" riêng ở nhật ký người tấn công; người bị đánh vẫn thấy dòng "kịp phòng bị" của mình.

## Thùng đồ chung: không lẫn vào túi đồ (2026-11-07, lỗi anh báo)
Đồ trong thùng chung (của nhân vật khác cất) hiện cả ở túi đồ / Thủ Kho phần "Túi đồ" của nhân vật vừa vào: `Engine.view.gear` bị gộp thêm đồ trong thùng để giao diện vẽ. Nay `view.gear` chỉ là đồ của nhân vật; đồ trong thùng có thông tin riêng ở `view.storage.items` (`Storage.view/1`), client `itemOf` tra cả hai.


## Bot câu cá, bot try hard (2026-11-07, anh yêu cầu)
- **Câu cá:** từ cấp vào được Hồ Long Vương, mỗi `RULES.bots.fish.every_min` phút (ngẫu nhiên trong khoảng) bot ra hồ câu
  `stay_min` phút. Có Đàn Cá Vàng thì đứng trong tầm và thả trúng ô đàn cá, không thì thả ô nước cạnh bên. Câu đủ cá trong ngày thì
  nhận việc Ông Lão. Thả câu xong, bot giật cần sau khi cá cắn `react_ms` mili giây (ngẫu nhiên). Bot thường giật chậm quá cửa sổ 1
  giây khoảng 1/9 số lần thì trượt, như người. Đứng câu lâu một chỗ không bị coi là kẹt: số cá, Long Khí cũng là tiến triển.
- **Săn Long Vương:** Ngài nổi thì bot "săn rồng" bỏ việc rảnh ra hồ, đứng trong tầm `fishing.dragon.reach` và thả trúng ô
  Ngài. Bot săn rồng là bot try hard hoặc seed chia hết cho `fish.chase_every` (khoảng 1/3 số bot), và chưa có Long Vương. Đang
  leo Tháp Vô Tận thì ra cổng đi luôn; đang ở Quảng Trường / Lâu Đài / Kalima thì đánh xong sự kiện. Có Mồi Rồng thì dùng như người.
  Cơ hội vẫn theo luật chung (`fishing.dragon.chance` × Long Khí × mồi), bot không được ưu tiên gì.
- **Bot câu được Long Vương:** ghi Bia Long Vương và **báo cả server** như người thật. Đây là ngoại lệ duy nhất của luật "bot
  không báo cả server"; Long Vương rất hiếm nên không làm loãng dải thông báo.
- **Bot try hard** (`RULES.bots.tryhard`, seed chia hết cho `every` = 5, khoảng 1/5 số bot):
  - luôn săn Long Vương và luôn ép liều +10 / +11;
  - nghỉ sau khi gục `rest_mult` × thời gian thường;
  - leo Tháp mỗi `tower_every_min` phút, ra hồ mỗi `fish_every_min` phút, câu `fish_stay_min` phút;
  - giật cần nhanh hơn (`react_ms`).
- Nếu bot câu được Long Vương nhiều quá so với người chơi thật: giảm `fish.chase_every` (ít bot săn hơn) hoặc thời gian câu.

## Nén hệ số kỹ năng tháp (2026-11-07, anh chọn phương án 1)
- **Vì sao:** kỹ năng gây 93–100% sát thương (5 kỹ năng, lượt nào cũng có chiêu sẵn), mỗi đòn ×2–4,4 đòn thường. Công thức
  trừ giáp còn khuếch đại hệ số cao, nên chúa tể vùng chuyển sinh chỉ trụ được 5–7 lượt.
- **Đổi:** hệ số `mult` của 10 kỹ năng tháp mỗi lớp (`CLASSES[lớp].tower_skills`) từ 1,45 / 1,7 / … / 3,7 thành
  1,27 / 1,42 / … / 2,62, tức `1 + (cũ − 1) × 0,6`. Tầng cao vẫn mạnh nhất, mỗi tầng vẫn +0,15. Tác dụng phụ (xuyên giáp, chí
  mạng, nhiều đòn, buff…), MP, hồi chiêu giữ nguyên.
- **Đo (mô phỏng 12 trận mỗi ô):**
  - quái vùng chuyển sinh chết chậm hơn khoảng 20–40%;
  - chúa tể vùng mốc 3–6 từ 4,6–6,7 lượt lên 6,2–8,3 lượt;
  - kỹ năng còn ×1,6–3,0 đòn thường.
- **Hành trình tới 6 lần chuyển sinh (3 seed):** tổng lượt đánh tăng dk +19%, dw +15%, elf +12%, mg +11%, số trận gần
  như không đổi, không lớp nào kẹt.
- Chỉnh lại `pvp.class_taken_by_rebirth` và `class_taken_arena_by_rebirth` bằng `scripts/pvp/tune.exs` (mọi mốc).
  - đồ sát: đổi mốc 0, 2–8, còn lệch ≤ 13%;
  - đấu trường: đổi mốc 2–8, còn lệch ≤ 10%; mốc 0, 1 giữ (lệch 11%, 13%, trong mức test 15%).

## Bộ tên thay cho tên MU (2026-11-07, anh yêu cầu)
- **Hai bộ tên cho cả server:**
  - `mu`: tên gốc, mặc định;
  - `alt`: tên mới trong `priv/static/i18n/names_alt.json`, 372 tên chia nhóm (sự kiện / hệ thống, ngọc, nguyên liệu, quái,
    thú, cánh, vũ khí, khiên, bộ giáp). Mỗi tên có bản tiếng Việt và tiếng Anh.
- **Chuyển bộ tên:** quản trị viên bấm ở Quản trị → Bộ tên. Người đang chơi tự tải lại trang.
- **Lưu trạng thái:** không thêm bảng. Trạng thái là dòng `admin_log` op `name_pack` mới nhất, giống công tắc quái di
  chuyển (`HacLong.NamePack`).
- **Cách đổi:** chỉ đổi chữ hiện ra, ở trình duyệt (`i18n.js`). Mọi chữ đều đi qua lớp dịch: giao diện, dữ liệu, tin server,
  nhật ký trận, chữ trên bản đồ.
  - Khớp nguyên cụm, khóa dài trước, không khớp giữa chữ, đổi một lượt (test kiểm tên mới không chứa khóa khác).
  - Tiếng Anh: đổi tên tiếng Anh gốc lấy từ `en.json`, cộng bảng `en_terms`.
  - Dữ liệu game, database, giao thức giữ tên gốc, nên đổi qua lại không mất gì.
- **Chọn tên để đổi:**
  - danh từ riêng và tên đặc trưng MU: Kalima, Kundun, Quảng Trường Quỷ, Lâu Đài Máu, Hỗn Chiến Thành, Golden Invasion, Máy
    Hỗn Nguyên, các loại Ngọc, Excellent, đồ Thần, Tổng Lãnh Thiên Thần, vé, nguyên liệu sự kiện, thú, cánh;
  - đồ mang tên riêng hoặc tên bộ của MU: Kris, Gladius, Air Lyn, Merlin, Beuroba, Balrog…;
  - 45 bộ giáp, đổi đủ tên từng món (Mũ / Giáp / Quần / Găng / Giày).
- **Giữ nguyên:**
  - tên loại chung (Kiếm Mảnh, Rìu Nhỏ, Cung Ngắn, Khiên Tháp, bộ Đồng / Da / Vảy / Lụa…);
  - tên lớp (Kiếm Sĩ…), kỹ năng, quái tự đặt (vùng chuyển sinh);
  - tên game Hắc Long (chỉ bộ giáp "Hắc Long" đổi).
- **Không đổi:** chat của người chơi, ô nhập, danh sách chọn trong Quản trị, Kho Đồ (tài liệu ngoài game). Câu chat của bot
  có "Golden Invasion" đổi thành câu chung.

## Kỹ năng tháp chia nhóm: thường / cao / đỉnh (2026-11-07, anh chọn phương án B)
- **Tầng 10–60 giữ nguyên:** 1,27 → 2,02, mỗi tầng +0,15.
- **Nhóm cao (tầng 70–80):** 2,24 / 2,28, tức nhảy +0,22 so với tầng 60.
- **Nhóm đỉnh (tầng 90–100):** 2,55 / 2,62, tức nhảy +0,27 so với tầng 80. Trần 2,62 giữ nguyên.
- **Chênh lệch:** nhóm cao mạnh hơn tầng 60 khoảng 12%, nhóm đỉnh mạnh hơn nhóm cao khoảng 13%. Trong cùng nhóm chỉ tăng nhẹ.
- **Không đổi:** MP, hồi chiêu, tác dụng phụ.
- **Vì sao chọn B:** mô phỏng sức leo tháp (đồ theo hồ sơ chơi thật) cho thấy người chơi mốc 0–9 chỉ tới tầng 54–59. Tầng
  60–100 chỉ đạt khi đồ gần tối đa, nên người chơi thường không bị ảnh hưởng, và cân bằng PvP chỉ cần chỉnh mốc 10.
- Chỉnh lại `pvp.class_taken_by_rebirth` mốc 10 (lệch 14% → 7%); đấu trường mốc 10 giữ (lệch 7%). `mix test --only balance` xanh.

## Bản đồ đẹp hơn (2026-11-07, anh chọn làm hết nhóm B)
- Mọi hiệu ứng chỉ là hình ở client, tôn trọng công tắc hiệu ứng (`hl-fx`) và chế độ "giảm chuyển động"; không đổi luật chơi,
  trừ phần bản đồ mới ở dưới.
- **B4 Bảng tên bản đồ:** vào bản đồ thì tên và cấp quái hiện giữa màn 2,6 giây. Sang bản đồ thì màn mở dần từ tối, kèm xoáy
  sáng quanh nhân vật.
- **B8 Trùm xuất hiện:** vào trận với trùm vùng, trùm thế giới, chúa tể vùng, trùm Quảng Trường / Lâu Đài / Kalima (không tính
  trùm tầng tháp, không tính đánh người) thì màn tối sầm, chớp đỏ, rung, có tiếng gầm, hiện "⚠ TRÙM XUẤT HIỆN" và tên trùm.
  Hạ trùm thì có thêm 4 chùm pháo sáng.
- **B7 Chuyển động nhỏ:**
  - cỏ lay theo gió trên khoảng 1/3 số ô cỏ ở rừng, đầm lầy, làng;
  - dấu chân trên núi và trại mờ dần trong 5 giây;
  - cỏ bắn lên khi bước qua bụi cỏ;
  - đứng ven nước thì có gợn lan ra.
- **B6 Ánh sáng:**
  - độ tối đổi dần lúc bình minh (5–7 giờ) và hoàng hôn (18–20 giờ), kèm ánh cam hồng;
  - mốc giờ vẫn theo server (`HacLong.World.Clock`); đồng hồ máy lệch buổi thì dùng mức cố định như cũ;
  - ban đêm: đom đóm dày ở rừng và đầm lầy, đuốc ở hang và nghĩa địa, cực quang trên núi, trăng lấp lánh trên nước.
- **B5 Thời tiết chung server:** `HacLong.World.Weather` là hàm thuần của mốc giờ (mỗi `RULES.weather.slot_min` = 60 phút,
  giờ Việt Nam) và vùng, nên không cần trạng thái. Mỗi vùng bốc theo trọng số `RULES.weather.regions`.
  - Loại mới: trời quang, giông (mưa xiên, chớp 9 giây một lần, sấm xa), bão tuyết. Làng luôn có khói bếp.
  - Biểu tượng thời tiết hiện cạnh tên bản đồ. Ép một loại để thử bằng biến `WEATHER`.
  - **Thời tiết ảnh hưởng chỉ số** (anh duyệt): đánh quái, không tính đánh người. Kỹ năng cùng hệ với thời tiết gây thêm
    sát thương theo `RULES.weather.bonus`:

    | Thời tiết | Hệ | Cộng |
    |---|---|---|
    | quang | Ánh Sáng | +5% |
    | mưa / giông | Sét | +5% / +10% |
    | tuyết / bão tuyết | Băng | +5% / +10% |
    | sương | Bóng Tối | +5% |
    | lá bay | Gió | +5% |
    | gió cát | Đất | +5% |
    | tàn lửa | Lửa | +5% |

    - Session ghi mức cộng vào trận lúc bắt đầu (`battle.wx`), cả trận dùng một mức; Engine đọc ở `weather_mult/2`.
    - Màn đánh hiện biểu tượng thời tiết và mức cộng; nút kỹ năng cùng hệ có viền sáng xanh.
    - Mô phỏng cân bằng PvP không đổi, vì đánh người không có thời tiết.
- **B10 Làng sống động:**
  - 2 dân làng (hình Thợ Mộc, Thợ Săn vốn không còn dùng) đi dạo theo vòng đường đất, một chú chó chạy theo;
  - 2 con cừu, 3 con gà, cờ bay trên các cột đá;
  - hoạt cảnh mới cho Người Nuôi Thú, Chủ Chợ, Bà Chủ Sòng, Bảng Tin, Người Tổ Chức Hội, Tủ Quần Áo, Người Gác Tháp, Cô Bé;
  - chỉ là hình: không chắn đường, không bấm được.
- **B9 Mép ô và trang trí:**
  - đường đất lấn mép mềm vào cỏ; bờ nước có dải bọt sáng;
  - tường, đá, cây đổ bóng xuống ô dưới;
  - trang trí rải trên khoảng 12% ô nền và ô cỏ, cố định theo vị trí, theo vùng: sỏi, hoa dại, nấm, sậy, xương, vết nứt.
- **B11 Bản đồ thế giới:** tab Chọn map → 🌐 Thế giới.
  - Bản đồ xếp cột theo số bước đi từ Làng (BFS qua cổng); màu theo độ khó so với cấp mình; bấm bản đồ mở được để dịch chuyển.
  - Bản đồ thu nhỏ ở góc khung bản đồ, bấm để mở bản đồ thế giới, tắt ở Cài đặt (`hl-minimap`).
- **B1, B3 Bản đồ mới** (`scripts/gen_vn_maps.py`, mỗi bản đồ ghi `sourceType: DESIGN`), 26 quái mới (`SIDE_MONSTERS` `vn_…`,
  chỉ số theo cấp như quái bản đồ phụ khác, đồ rơi theo bảng chung):

  | Bản đồ | Cấp quái | Cỡ | Vào từ | Ghi chú |
  |---|---|---|---|---|
  | Làng Chài Ven Biển | 8–10 | 30×20 | Trại Goblin 1 | câu cá bảng "vùng sâu" |
  | Chợ Nổi | không quái, cần cấp 8 | 30×20 | Làng Chài | câu cá bảng "vùng sâu" |
  | Rừng Tre | 14–16 | 30×20 | Nghĩa Địa Cổ 1 | vẽ bụi tre (`style: bamboo`) |
  | Ruộng Bậc Thang | 20–24 | 50×35 | Núi Khổng Lồ 1 | vẽ mạ lúa trên ruộng (`style: paddy`) |
  | Đồng Bằng Sông Nước | 26–30 | 50×35 | Đầm Lầy Rồng 1 | sông có cầu, câu cá bảng "vùng sâu" |
  | Đền Cổ Trên Núi | 34–38 | 30×20 | Hang Hắc Long 2 | khói hương ở tượng rồng (`style: temple`) |

  - Hai bản đồ 50×35 (B3) có tối đa 7 con mỗi loại quái, các bản đồ khác 4 con.
  - NPC mới ở các bản đồ khác chỉ nói chuyện (`talk`).
  - **Thương Nhân Phương Xa ở Chợ Nổi** (anh duyệt, vai `trader`, `HacLong.Game.Trader`, `RULES.trader`): mỗi ngày (giờ Việt
    Nam) bày 4 trong 8 món, chọn cố định theo ngày. Mỗi nhân vật mua mỗi món tối đa vài lần mỗi ngày, đếm ở `daily.trader`:

    | Món | Giá | Lần / ngày |
    |---|---|---|
    | Mồi Rồng ×10 | 400 | 2 |
    | Linh Chi | 150 | 5 |
    | Quặng Mithril | 250 | 5 |
    | Cá Chép Vàng | 1.500 | 1 |
    | Chìa Khóa Quỷ | 8.000 | 1 |
    | Cuộn Giấy Tổng Lãnh Thiên Thần | 12.000 | 1 |
    | Dấu Ấn Kundun | 6.000 | 1 |
    | Bình Máu Lớn ×5 | 900 | 2 |
- **B2 Động Bí Ẩn** (`secret: "night"`): cổng ẩn ở bức tường sau Đền Cổ, quái cấp 40–44.
  - Chỉ vào được ban đêm (20–5 giờ). Đã ở trong thì trời sáng vẫn ở và ra được.
  - Không dịch chuyển tới được; không có trong Thư viện, Chọn map, bản đồ thế giới; bot không chọn làm chỗ luyện.
  - Điểm thu thập: Quặng Mithril và Linh Chi, mỗi loại 4 điểm, hồi sau 45 giây (bản đồ phụ thường: 2 điểm, 70 giây).
  - Người đầu tiên vào mỗi đêm được báo cả server, một lần mỗi đêm, không tính bot (`HacLong.World.Secret`).
  - Số điểm thu thập: anh duyệt.

## Động Bí Ẩn hoàn thiện (2026-11-07, anh chọn làm hết D1–D9)
Số ở `RULES.secret`, `HacLong.World.Secret`, `HacLong.World.SecretWatch` (canh mỗi 20 giây).
- **D6 Đêm mở:** cửa mở khoảng 60% số đêm (`open_chance`), chọn cố định theo đêm. Đêm tính theo giờ Việt Nam lùi 12 tiếng.
  Lão Từ Giữ Đền nói đêm nay mở hay đóng. Biến `SECRET_OPEN` = 1 / 0 ép mở / đóng để thử.
- **D5 Chặn cấp:** cần cấp 38 (`min_level` của bản đồ).
- **D8 Cửa động:** đóng thì ô cổng vẽ như vách đá, không nhãn; bước vào chỉ báo "Chỉ là vách đá lạnh ngắt". Mở thì thành "Khe
  Đá Phát Sáng": vết nứt tím, hạt sáng bay ra.
- **D1 Trùm đêm Thạch Long Ẩn** (`vn_thach_long_than`):
  - cấp 46, chỉ số ×1,4, tính như trùm (máu, thưởng theo `RULES.monster.boss`);
  - không có trong Thư viện, không hồi sinh;
  - mỗi đêm mở thức giấc một lần, lúc ngẫu nhiên cố định theo đêm trong khung 21–3 giờ, báo cả server;
  - hạ được thì chắc chắn rơi 1 ngọc (`jewel_chance` 1), thêm 1 Bí Kíp (`boss_items`), ghi Bia, báo cả server;
  - lần đầu hạ được thêm như trùm khác: ghi vào `bosses`, Bí Kíp lần đầu.
- **D2 Quái Tinh Anh:** quái sinh ra trong động có 10% là Tinh Anh: chỉ số ×1,6, vàng và kinh nghiệm ×2, tỉ lệ rơi ngọc ×1,5.
  Trên bản đồ có viền và tên tím ("Tinh Anh ·"). Không hiện màn "TRÙM XUẤT HIỆN".
- **D4 Động sụp:** 4 giờ 50 người trong động nhận cảnh báo "đá bắt đầu rơi". Cửa đóng (5 giờ, hoặc đêm không mở) thì
  `SecretWatch` đưa người trong động ra cổng Đền Cổ (`exit`), như quản trị dịch chuyển: đang đánh thì kết thúc như bỏ chạy,
  không mất gì. Vào lại game khi động đã đóng thì cũng ra Đền Cổ.
- **D3 Thành tựu:**
  - "Kẻ Đi Đêm": vào động 10 đêm khác nhau, danh hiệu cùng tên;
  - "Diệt Thạch Long": hạ trùm đêm, danh hiệu cùng tên.
- **D7 Không khí:**
  - trong động tối hẳn, chỉ sáng một vòng nhỏ quanh nhân vật;
  - pha lê tím / xanh lấp lánh trên vách đá, sương tím trôi;
  - tiếng nước nhỏ giọt vài giây một lần; đuốc của nền hang.
- **D9 Bia Động Bí Ẩn** (NPC vai `secret_board` ở Đền Cổ): 30 dòng gần nhất, gồm người tìm ra động đầu tiên mỗi đêm và
  người hạ trùm.
- **Schema** (CHANGE_REASON: lưu số đêm cho thành tựu, bảng tên cho Bia):
  - cột `characters.secret` (map `nights`, `last`);
  - bảng `secret_records` (`user_id`, `name`, `kind` found | boss, `night`), mỗi người mỗi loại mỗi đêm một dòng.
- (2026-11-07, anh duyệt) Màn "TRÙM XUẤT HIỆN" và pháo sáng khi hạ trùm (B8) theo công tắc "Hiệu ứng động" ở Cài đặt; chữ
  "TRÙM ĐÃ GỤC" vốn có giữ như cũ. B9 (mép ô, bóng đổ, trang trí) là phần làm đẹp tĩnh, luôn vẽ. B6 sáng tối theo nút Sáng /
  Tối / Tự động.
- (2026-11-07, anh yêu cầu) **Quản trị mở động:** thẻ "Động Bí Ẩn" ở tab Quản trị, chỉ quản trị viên.
  - Nút: Mở ngay, Đóng, Theo lịch. Mở / Đóng có hiệu lực tới 5 giờ sáng kế tiếp; đóng thì người trong động bị đưa ra Đền Cổ.
  - Nút "Gọi Thạch Long Ẩn": thức giấc ngay, đêm nay không tự thả nữa.
  - Không thêm bảng: trạng thái là dòng `admin_log` op `secret` mới nhất, khởi động lại vẫn giữ.
  - Biến `SECRET_OPEN` vẫn thắng nếu có đặt.

## Trùm mạnh hơn quái thường (2026-11-07, anh chọn "như em đề xuất")
- Trước: trùm (cờ trùm: trùm vùng, trùm đêm Thạch Long Ẩn, trùm vàng…) chỉ có máu ×2,4; công / thủ bằng quái thường cùng cấp, chỉ nguy hiểm ở chiêu đặc biệt mỗi 3 lượt.
- Nay: `RULES.monster.boss.atk` = 1,15, `def` = 1,2 (máu / EXP / vàng giữ nguyên ×2,4 / ×5 / ×6). Trùm thế giới, trùm tầng tháp, Kundun, trùm Lâu Đài Máu dựng quái không cờ trùm nên không đổi.
- Chọn mức qua `mix hac_long.simulate 5 --seed 42` (đánh từ cấp 1 tới Hắc Long, 4 lớp × 5 cách chơi):
  - mức 1,25 / 1,3: vẫn thắng 5/5, nhưng chết 4–13 lần (trước 0–2), số trận +10–25%, Hắc Long bị hạ ở cấp 35–41 → gắt quá;
  - mức 1,15 / 1,2: thắng 5/5, chết 1–6 lần, số trận +2–10%, Hắc Long vẫn bị hạ quanh cấp 35 → chọn.
- Quái Bóng Đêm: hệ số ×1,5 trước viết cứng trong `world.ex` (`night_variant`) chuyển sang `RULES.world.night_rare_mult` (giá trị không đổi).

## Bản đồ thu nhỏ kéo được (2026-11-07, anh hỏi "giữ và kéo đi")
- Giữ và kéo (chuột hoặc ngón tay, ngưỡng 6px) để dời bản đồ thu nhỏ trong khung bản đồ; bấm nhẹ vẫn mở bản đồ thế giới, kéo xong không mở.
- Vị trí lưu ở trình duyệt (`localStorage` `hl-minimap-pos`) theo tỉ lệ khoảng trống trong khung (0..1), nên đổi cỡ màn / xoay máy / bật "vừa màn hình" vẫn đúng góc và không lọt ra ngoài khung. Chỉ là tùy chọn giao diện, không gửi server.
- Nút chat (góc phải dưới) và nút vừa màn hình (góc phải trên) vẫn nằm trên bản đồ thu nhỏ để không bị che.
- e2e `minimap` (máy tính, điện thoại, cảm ứng thật).

## Đồ sát: dòng của đối thủ chi tiết như dòng của mình (2026-11-07, anh báo qua ảnh)
- Lỗi: lượt của đối thủ chạy ở phiên của họ, chỉ gửi sang chữ (`& &1.text`) nên mất tên / chiêu / sát thương / máu còn lại → hiện "Phong Vũ, Kiếm Độc Hỏa, gây 246 sát thương." thay vì "Phong Vũ dùng Kiếm Độc Hỏa. ⚔ 246 (máu còn lại: …)".
- Nay gửi nguyên dòng nhật ký (`Slay.acted` → `Session.slay_sync`), đổi bên `who` (me ↔ foe); lấy sau khi đã tính sát thương / máu còn lại thật (`fix_slay_log`). Mỗi lượt đối thủ là một khối (cách dòng).
- Thêm chi tiết cho dòng hiệu ứng: "X trúng độc ☠ (−N máu mỗi lượt, K lượt)" (bỏng 🔥, chảy máu 🩸) và "X mất ⚔ N vì trúng độc (máu còn lại: …)" — cả đánh quái lẫn đánh người.

## Máu không vượt máu tối đa khi tháo đồ (2026-11-08, anh báo 3.106 / 2.020 sau khi tháo đồ)
- Lỗi: mặc / ép đồ đã giữ tỉ lệ máu, nhưng tháo đồ giữ nguyên số máu → máu vượt máu tối đa.
- Nay tháo đồ giữ tỉ lệ máu như mặc đồ (đầy máu thì vẫn đầy theo máu tối đa mới; mặc lại cũng đầy), không vượt máu tối đa; mana cũng không vượt.
- Thêm chốt chung ngoài trận (`Engine.cap_vitals/1` sau mỗi lệnh ở Session): máu / mana bị kéo về mức tối đa nếu vượt (đổi thú, cánh, điểm… hay nhân vật đang vượt từ trước). Trong trận không đụng tới.

## Đồ quá cấp sau chuyển sinh không có tác dụng (2026-11-08, anh chọn phương án C)
- Trước: chuyển sinh về cấp 1 / chỉ số gốc nhưng đồ đang mặc vẫn cộng đủ (chỉ kiểm cấp / chỉ số lúc mặc) → tháo ra thì không mặc lại được.
- Nay (kiểu MU): món đang mặc chưa đủ điều kiện `can_wear/2` (cấp, lớp, chỉ số yêu cầu) vẫn ở trên người nhưng không cộng gì — chỉ số, dòng Excellent, May mắn / Kỹ năng, thưởng bộ, Bộ Thần, cánh (`Engine.effective/1` trong `derived/1`, `view` `exc` / `setBonus` / `ancient`, vàng / kinh nghiệm Excellent khi thắng). Đủ điều kiện là có tác dụng lại. Ô đồ viền đỏ ⛔, ô thông tin món ghi rõ; thông báo chuyển sinh đếm số món bị vô hiệu (`view.inactive`).
- Bot mô phỏng (`Journey`): món xịn tháo ra vì chưa đủ điều kiện thì cất trong túi (không bán), đủ cấp mặc lại — như người chơi.
- Cân bằng (`mix hac_long.journey --cls all --rebirths 10 --seed 42`, trước → sau), anh duyệt "OK như hiện tại":
  - tổng trận: Kiếm Sĩ 12 412 → 12 664 (+2 %), Phù Thủy 12 208 → 13 027 (+7 %), Tiên Nữ 11 979 → 12 648 (+6 %), Đấu Sĩ 12 464 → 13 610 (+9 %);
  - chết: 17 → 24, 41 → 59, 8 → 30, 13 → 85 (phần lớn ở chúa tể vùng chuyển sinh cuối: bot dùng đồ tạm lâu, tốn vàng / ngọc vào đồ tạm nên tới cấp 50 đồ yếu hơn, Đấu Sĩ công 1 346 → 1 071);
  - đầu chặng sau chuyển sinh khó hơn rõ (Kiếm Sĩ chặng 1: 2,5 → 3,3 lượt / trận, máu bị đánh 7 % → 28 %); số trận chủ yếu do EXP nên chỉ tăng ít.

## Quản trị: nút Dựng nhân vật tối đa (2026-11-08, anh yêu cầu "như admin guide")
- Thẻ **⚡ Dựng nhân vật tối đa** ở tab Quản trị (người vừa tra cứu) chạy đúng công thức `docs/ADMIN_GUIDE.md` §6 bằng các lệnh quản trị có sẵn (mỗi lệnh ghi `admin_log`), tiến trình ✓ / ✗ từng bước. Tùy chọn: số lần chuyển sinh, Excellent / Đồ Thần, tay trái vũ khí / khiên, mặc luôn, vàng, vật phẩm, Long Vương.
- Bộ đồ / số liệu chuyển từ đoạn JS trong tài liệu sang `RULES.admin_max_build` (không viết cứng trong code).
- `give_gear` thêm `equip` (mặc luôn như bấm Trang bị, `hand: "left"` cầm tay trái; không mặc được thì giữ trong túi, thông báo "chưa mặc: lý do"); `give_pet` nhận `level: "max"` (Long Vương 30).
- Chia điểm: đủ chỉ số yêu cầu của mọi món trước, phần còn lại theo tỉ lệ lớp → mọi món có tác dụng theo luật mới (không viền đỏ). Vũ khí 2 tay (cung Tiên Nữ) thì bỏ khiên / tay trái.
- Kiểm: `test/hac_long/admin_max_test.exs` (4 lớp, mặc hết, không món nào vô hiệu), e2e `maxbuild` (4 lớp qua tab Quản trị).
- (bổ sung) Chọn **cấp** (1–50) cạnh số lần chuyển sinh; điểm tiềm năng tự tính `(cấp − 1) × điểm mỗi cấp + điểm chuyển sinh` (`reset_stats`) và tự cộng hết. Đồ cần cấp cao hơn thì ⚠ "chưa mặc" (không tính lỗi).
- (bổ sung) Túi đầy: `give_gear` `equip: true` không cần chỗ trống trước; món bị thay ra / chưa mặc được mà túi vượt `max_bag` thì gửi Hộp thư (`mail_out`), giữ +N (`gearx` thêm khóa `up`) và mọi dòng. Không mặc luôn thì túi đầy vẫn báo lỗi.
- (bổ sung) Ô chuyển sinh là ô nhập số 0–999 (game cho chuyển sinh vô hạn; quá 10 lần mỗi lần +`endless_points` điểm), điểm vẫn tự tính theo `Engine.rebirth_bonus/1`.
- (cập nhật 2026-11-09, anh yêu cầu) Theo các tính năng mới: tick **Thần thú cấp tối đa** tặng `admin_max_build.pets` (Long Vương, Chim Lạc, Hắc Long Chân Thân), dắt con cuối (`give_pet` thêm `lead: false` để chỉ tặng); tick **Đầy Long Khí, Phong Khí** (lệnh mới `set_qi`, cũng có dòng riêng ở Chỉnh nhân vật); chọn **Nhẫn 1 / Nhẫn 2 / Dây chuyền** (mặc định như cũ, danh sách ghi hệ kháng `RULES.monster_skills.resist`); vật phẩm thêm đồ thả diều (Sáo Đồng, Mảnh Sao, Lông Hạc, Mảnh Mây). Ô Đặt cấp ở Chỉnh nhân vật lấy tối đa theo `RULES.maxLevel` (bỏ số 50 viết cứng).

## Quái dùng kỹ năng theo hệ, kháng hệ kiểu MU (2026-11-08, anh chọn A, thời tiết có, kháng hệ làm luôn "càng giống MU càng tốt")
- `RULES.monster_skills`: mỗi hệ 2 kỹ năng (Lửa: Phun Lửa bỏng / Hỏa Ngục; Băng: Băng Tiễn suy yếu / Đóng Băng choáng 30 %; Sét: Lôi Kích choáng 20 % / Liên Hoàn Sét 3 đòn; Đất: Địa Chấn / Giáp Đá −30 % sát thương nhận; Gió: Cuồng Phong 2 đòn / Gió Lốc né thêm 30 %; Ánh Sáng: Thánh Quang / Hồi Phục 15 % máu; Bóng Tối: Hút Hồn hồi 30 % sát thương / Nguyền Rủa độc). Kỹ năng luôn trúng, hồi chiêu 3 lượt, thời tiết cùng hệ cộng như người.
- Bậc: quái thường cấp 10+ 1 kỹ năng 20 % / lượt; Tinh Anh, Bóng Đêm, quái vàng 2 kỹ năng 30 %; trùm 2 kỹ năng 30 % (giữ chiêu đặc biệt); chúa tể 2 kỹ năng 25 %. Dưới cấp 10 chỉ đánh thường. Đồ sát / đấu trường không áp (bản sao người dùng kỹ năng người, khóa `skills`; quái dùng `mskills`).
- Chiêu riêng chúa tể (× 2,2 mỗi 3 lượt) đã thử rồi **tắt** (`lord_special.every` 0): mô phỏng hành trình 10 lần chuyển sinh cho thấy chúa tể gần như không hạ được (Đấu Sĩ chết 85 → 1 231, Phù Thủy 59 → 935, Cốt Long Thần Ma thắng 525 / 526 trận); tỉ lệ dùng kỹ năng chúa tể 35 % → 25 %.
- Kháng hệ kiểu MU (Item.txt có cột kháng ở nhẫn / dây chuyền): Nhẫn Băng / Dây Chuyền Băng → Băng, Nhẫn Độc → Bóng Tối (game không có hệ Độc), Nhẫn Lửa / Dây Chuyền Lửa → Lửa, Nhẫn Đất → Đất, Nhẫn Gió / Dây Chuyền Gió → Gió, Dây Chuyền Sét → Sét, Dây Chuyền Nước → Ánh Sáng (game không có hệ Nước); Nhẫn Phép không có kháng (như MU). Mỗi món có tác dụng 10 % + 1 % mỗi cấp ép, cộng dồn, tối đa 50 %; giảm sát thương kỹ năng quái cùng hệ đúng tỉ lệ và là tỉ lệ kháng hiệu ứng xấu của kỹ năng đó. Ô thông tin món ghi "Kháng <hệ> N %".
- Hiển thị: nhật ký "<quái> dùng <biểu tượng hệ> <kỹ năng>. ⚔ N (kháng …)", hiệu ứng hạt màu hệ bay từ quái sang người, Thư viện ghi kỹ năng quái, Kho Đồ mục "Quái dùng kỹ năng theo hệ" và "Kháng hệ".
- Cân bằng (`mix hac_long.simulate 5 --seed 42` tới Hắc Long; `mix hac_long.journey --cls all --rebirths 10 --seed 42`), trước → sau: xem báo cáo trong phiên; hành trình 10 lần chuyển sinh: Kiếm Sĩ 12 664 → 12 895 trận (chết 24 → 38), Phù Thủy 13 027 → 12 958 (59 → 62), Tiên Nữ 12 648 → 12 667 (30 → 35), Đấu Sĩ 13 610 → 12 718 (85 → 48).

## Đánh nhanh theo combo (2026-11-08, anh chọn: danh sách ưu tiên, ở lại bản đồ, nút bật / tắt)
- Nút **⚡ Đánh nhanh** dưới bản đồ (cạnh 🤖 Tự đánh). Bật: tự bấm quái nào thì đi tới, server tự đánh hết trận theo combo (`HacLong.Game.QuickFight`, nhịp `RULES.quick.tick_ms` qua đúng đường lệnh + giới hạn tốc độ như Tự đánh), xong trận tự rời màn trận, đứng yên chờ (không tự tìm quái).
- Combo: danh sách ưu tiên tối đa `RULES.quick.max_steps` (6) bước gồm đòn thường và kỹ năng đang mang; mỗi lượt bước đầu tiên dùng được; bước buff có "chỉ khi chưa có hiệu ứng" (`Engine.buff_active?/2`); trống thì như Tự đánh "all". Tự uống bình theo ngưỡng % của Tự đánh. Lưu trong `auto_cfg` ("quick", "combo"), Tự đánh lưu cài đặt không xóa hai khóa này.
- Hiển thị (b): vẫn ở màn bản đồ, thanh máu dưới chân quái (máu quái trên bản đồ chung vốn cập nhật mỗi lượt), số sát thương / máu hồi bay lên (`MapView.floatText`), thanh "⚡ Đang đánh … ❤ %", xong trận thông báo EXP / vàng / số món rơi, nút 📜 xem nhật ký trận vừa xong. ✋ Đánh tay (`quick_manual`, `battle.manual`) cầm lại trận ở màn trận như thường.
- Không áp: đồ sát, đấu trường, đang bật Tự đánh. Không đổi cân bằng (cùng lệnh như bấm tay).
- Sửa kèm: lệnh di chuyển (`run_move`) giờ cũng hẹn nhịp (bước vào quái là trận bắt đầu ở đường này).
- Kiểm: `test/hac_long/game/quick_fight_test.exs`, e2e `quick` (11 bước).
- (bổ sung) "Tự hủy đồ rơi" (Menu → Cài đặt) vốn áp cho mọi trận (lúc rơi đồ), kể cả Đánh nhanh. Thêm: `reward.trashed` (số món đã hủy) → thông báo xong trận "🗑 hủy N món"; nút 🗑 trên thanh ⚡ sáng khi đang bật, bấm mở thẳng phần cài đặt.
- (bổ sung, anh báo "chiếm diện tích, nhật ký không cuộn được") Nút ⚡ / 🗑 / 📜 gộp chung một hàng với 🤖 Tự đánh (hàng không xuống dòng, chữ tóm tắt rút gọn "…"); đang đánh nhanh thì cả hàng thành "⚡ Đang đánh … ✋ Đánh tay"; combo xem / sửa trong ⚙. Nhật ký trận vừa xong thành cửa sổ nổi (position fixed) có khung cuộn riêng (màn bản đồ cố định chiều cao nên khung nằm dưới bản đồ không cuộn được).
- (bổ sung, anh yêu cầu) Nút 🤖 là công tắc như ⚡ (sáng khi bật, tối khi tắt; bật theo cài đặt đã lưu). ⚙ gồm cài đặt của cả hai: "🤖 Tự đánh", "Chung cho cả hai" (ngưỡng % máu / mana), "⚡ Đánh nhanh" (combo); mỗi tính năng một nút 💾 Lưu (lệnh mới `auto_save`: lưu `auto_cfg` không bắt đầu; đang tự đánh thì áp luôn), bỏ nút "Bắt đầu tự đánh".
- (bổ sung) Bật cả 🤖 và ⚡: `AutoHunt` đánh theo combo (`QuickFight.decide/1`) và client ở lại bản đồ (`mapFight`), không mở bảng đánh quái; ✋ chỉ hiện khi chỉ bật ⚡.
- (sửa) Đánh nhanh trong Tháp / sự kiện không thấy hiệu ứng: con đang đánh bị bỏ khỏi danh sách quái tầng suốt trận và mã quái ở `encounter.tower` (không phải `mid`). Client báo bản đồ con đang đánh (`MapView.setFight`, mã `mid` hoặc `t<mã>`), bản đồ nhớ chỗ đứng cuối của quái tầng để vẽ tiếp con đó với máu theo lượt, dấu ⚔, số sát thương; con mình đang đánh không bị vẽ mờ như quái người khác đang đánh. Đang đánh thì ẩn 🗑 / 📜 cho dòng trạng thái đủ chỗ.
- (bổ sung) Đánh nhanh có hiệu ứng trận như màn trận (kỹ năng theo hệ, đòn thường, trượt, buff, quái đánh trúng, quái gục, cột sáng đồ rơi): `BattleFx.run(events, at)` nhận hàm vị trí, `MapView.fightSpots()` trả tọa độ màn hình của con đang đánh và của mình trên bản đồ; client dựng sự kiện từ các dòng nhật ký mới mỗi lượt (`quickFx`). Theo công tắc Hiệu ứng động.

## Người chơi trên bản đồ, Đồ sát nhanh (2026-11-08, anh chọn làm hết theo đề xuất)
- Vẽ người chơi khác trên bản đồ (bỏ quyết định 13-A "không vẽ"): hình mặc đồ (`look`), tên, tag bang, 🛡 (`safe`: `Slay.protected_s/1`), ⚔ + máu (`duel` trong `World.info/1`: đối thủ, % máu, khi đang đồ sát). Ưu tiên: đang đồ sát với mình / đồng đội / vừa 📍 (luôn vẽ) → tổ đội & bang → tên đỏ → gần nhất; tối đa theo vùng thấy (8–30). Cùng ô: quạt tối đa 3, còn lại "+N"; tên đè thì thành chấm (trừ người đang đồ sát với mình / 📍).
- Bấm người: một người → menu (Hồ sơ, Giao dịch, Mời tổ đội, Đồ sát); nhiều người / có quái → bảng chọn (dòng quái "⚔ Đánh …" + từng người). Không bấm là đánh ngay (tránh đồ sát nhầm → tên đỏ, mất vàng).
- Cài đặt (máy này) "Người chơi khác trên bản đồ": Tất cả / Tổ đội & bang / Tắt (`hl-players`); chỉ đổi màn hình của mình. Quanh đây giữ danh sách đầy đủ, thêm 📍 (nhấp nháy 4,5 giây, vẽ tạm cả khi bị ẩn).
- ⚡ Đồ sát nhanh: nút trong menu khi bật ⚡; chạy tới cạnh người đó rồi mở trận (luật cũ). `QuickFight.active?/1` có nhánh đồ sát: lượt của mình (`encounter.mine`) hoặc trận xong → server ra đòn theo combo / rời; Session hẹn nhịp khi mở trận, khi tới lượt (`slay_sync`), khi chốt trận (`release`). Bên bị đánh bật ⚡ cũng tự đánh; không bật thì bảng trận như cũ. Client ở lại bản đồ (`slayFight`), đối thủ luôn vẽ với máu theo lượt, hiệu ứng / số sát thương bám vào người đó; ✋ cầm lại lượt.
- Kiểm: test "⚡ Đồ sát nhanh: hai bên bật ⚡…" (slay_test), e2e `mapplayers` (3 người, 12 bước), `people`, `pk`, `quick`, `features`.

## Sự kiện, đấu trường, chiến bang trực quan (2026-11-08, anh duyệt "làm 1 và 2")
Đợt 1 (hiển thị, không đổi cân bằng):
- **Thanh sự kiện** ở mép trên khung bản đồ (`MapView` `hudLines` / `eventHud`; bản đồ nhỏ tự dời xuống dưới thanh, không đè). Một dòng mỗi việc, có thanh tiến độ + đồng hồ đếm ngược (vẽ lại mỗi giây):
  Quảng Trường Quỷ "🌊 Đợt n/5 · điểm · còn quái"; Lâu Đài Máu "🛡 Quân canh k/8" → "🚪 Phá Cổng Thành" (máu cổng) → "🩸 Hạ Hiệp Sĩ Máu"; Kalima "👹 Quái k/n" → "👹 Hạ Kundun"; phòng đánh chung thêm "👥 N"; Hỗn Chiến Thành chờ / "⚔ Còn N người · M quái"; Công Thành Chiến "👑 [TAG] giữ Vương Miện" (bang mình: "bảo vệ nó!", Vương Miện chưa hiện: "đang hiện lại"); Tế Đàn "🐉 Cổ Long n% · N người · còn" + dòng top 3 sát thương (mình ★, hạng 4–5 thêm "★ #4"), chưa xuất hiện thì "xuất hiện sau".
- **A2 băng rôn** (`Celebrate.banner`) khi sang đợt / bước mới của sự kiện phòng và khi Hỗn Chiến Thành bắt đầu (Công Thành, trùm thế giới đã có tin hệ thống → băng rôn sẵn).
- **A1**: người cùng phòng sự kiện vốn đã vẽ (snapshot phòng); thêm "👥 N" trên thanh.
- **C1 trùm thế giới**: quầng đỏ nhấp nháy, thanh máu to có %, "⚔" khi mình đang đánh. **C2**: ⚡ Đánh nhanh đánh trùm ngay trên bản đồ (`fightTarget` = "boss"); số sát thương bay lên chỉ là của mình (máu chung tụt cả khi người khác đánh).
- **D1 Vương Miện**: quầng vàng + 👑 trên đầu; khuất khỏi khung thì mũi tên vàng ở mép (dưới thanh sự kiện) chỉ hướng. `RULES.castleSiege` (crownKind, crownAt) gửi client. **D2**: vòng dưới chân mỗi bang một màu (theo ký hiệu), bang đang giữ màu vàng và 👑 trước tên.
- **F1 chiến bang**: người bang địch có vòng đỏ nhấp nháy + ⚔ trước tên (mọi bản đồ); thanh "⚔ [MÌNH] a – b [ĐỊCH] · còn" (thanh chia đôi xanh / đỏ, không hiện trong Tháp).
- **G2 bản đồ nhỏ**: trùm thế giới (đỏ, to, nhấp nháy), Vương Miện (vàng), người bang mình (xanh dương); đồng đội / bang địch / người khác: xem mục "Quanh đây: tab Đang online…" bên dưới.
- Quản trị: nút "🕊 Cổ Long bay đi" (`admin world_boss_off`, không ai được thưởng).

Đợt 2 (gameplay, anh đã duyệt trong danh sách):
- **B1 / D3**: đang hỗn chiến ở Hỗn Chiến Thành (ai cũng là đối thủ) hoặc Công Thành Chiến (người bang khác) thì chạm người là đồ sát ngay, không mở menu (Công Thành ưu tiên người bang đang giữ Vương Miện); bật ⚡ thì là ⚡ Đồ sát nhanh (ở lại bản đồ). Luật đồ sát không đổi (server vẫn kiểm `Slay.check`).
- **F2**: hai bang đang chiến nhau, đồ sát thành viên bang địch trên bản đồ (không phải Hỗn Chiến / Công Thành): người thắng (bên nào cũng được) **không bị tên đỏ**, bang người thắng **+1 điểm** (chung giới hạn `same_target_max` lần một cặp với đấu trường); vàng mất / nhận và bảo vệ người thua như đồ sát thường. Ghi điểm trước khi thả Session (thông báo "⚔ Chiến bang: bang bạn +1 điểm, không bị tên đỏ").
- **E1 đấu trường trực quan**: vào trận đánh người (đấu trường, đồ sát, đấu trực tiếp) có màn **VS** (hai hình trượt vào, tên, cấp); xong thắng / thua có **K.O.** (`Celebrate.vs` / `Celebrate.ko`, tắt theo Hiệu ứng động). Bật ⚡ thì đấu trường (bản sao, `monster.arena`) cũng được server tự đánh lượt theo combo (`QuickFight.active?/1`), ở màn trận với thanh "⚡ Đang đánh theo combo · ✋ Đánh tay".
- **E2 đấu trường trực tiếp**: nút "⚔ Đấu trực tiếp" (menu người trên bản đồ, hộp người chơi, hồ sơ) → kênh `duel` (`invite` / `accept` / `decline`), người kia nhận trong `RULES.arena.duel_invite_s` (30) giây ở hộp thoại. Điều kiện: cả hai online, rảnh tay, còn máu, khác tài khoản, người mời chưa hết `per_day` trận; **bản đồ nào cũng được**. Chạy trên `HacLong.Slay` (`mode: :duel`): luân phiên lượt, hết giờ server đánh thay, ⚡ tự đánh lượt (ở màn trận, không ở bản đồ vì đối thủ có thể ở nơi khác). Vào trận **đầy máu**; xong trận cả hai **trả lại máu trước trận**, không chết, không mất / nhận vàng, không tên đỏ / bảo vệ; bỏ chạy = thua. Đổi Elo như đấu trường (`Arena.finish/3`, người mời là người thách đấu, tính vào số trận hôm nay của người mời); chiến bang: thắng thành viên bang địch +1 điểm. Báo kênh thế giới.
- Kiểm: e2e `eventviz` (trùm thế giới + ⚡, chiến bang, Công Thành, chạm đánh ngay, 8 bước), e2e `duel` (VS, ⚡ đấu trường, đấu trực tiếp khác bản đồ, 8 bước), test "chiến bang: hạ thành viên bang địch…", "đấu trường trực tiếp…" (slay_test), "đấu trường (bản sao, arena) cũng tự đánh lượt…" (quick_fight_test).

## Quanh đây: tab Đang online; bản đồ nhỏ chấm người chơi; sửa hiệu ứng lệch (2026-11-08, anh yêu cầu)
- Quanh đây có 2 tab: "Quanh đây (N)" như cũ và "🟢 Đang online (N)": kênh `online` (giới hạn 30 lần / phút) trả mọi nhân vật đang mở game (`Session.online/1`, bỏ tên đăng nhập), thêm hình, ký hiệu bang, tên đỏ, tên bản đồ (Tháp / phòng sự kiện: "Tháp / sự kiện"). Chạm tên mở hồ sơ như Quanh đây; 📍 chỉ hiện khi người đó cùng bản đồ. Tải khi mở tab (giữ 15 giây), nút ↻.
- Bản đồ nhỏ: mọi người chơi khác cùng bản đồ là chấm **hồng** (#ff6ad5, viền tối) — khác quái (đỏ), NPC (xanh lá), cổng (tím); đồng đội vàng chanh, bang mình xanh dương, bang địch cam viền trắng (đổi màu đồng đội từ xanh lá để khỏi trùng NPC). Mình vẽ sau cùng.
- Hiệu ứng kỹ năng lệch xuống: lớp hiệu ứng `#bfx` đặt `height: 100vh` nhưng nét vẽ theo `innerHeight`; trên điện thoại (thanh địa chỉ) 100vh cao hơn → canvas bị kéo giãn dọc, hiệu ứng trôi xuống (càng xuống càng lệch). Sửa: cỡ CSS đặt bằng đúng `innerWidth × innerHeight` (cập nhật cả khi `visualViewport` đổi). Trên trình duyệt thử (không có thanh địa chỉ) điểm neo đúng tâm ô quái / nhân vật (đã đo).
- Kiểm: e2e `people` (16 bước: tab online, bấm mở hồ sơ, chấm hồng trên bản đồ nhỏ).

## Sửa: bảng nổi bị cuộn về đầu; danh sách bước combo (2026-11-08, anh báo)
- Menu → Kỹ năng → ⚙ Chọn bộ kỹ năng: bảng tự cuộn bên trong, mỗi lần màn vẽ lại (server đẩy trạng thái) thì về đầu. `render()` giờ giữ chỗ cuộn của các bảng nổi (`.skill-dialog`, nhật ký ⚡, bảng chọn người, hộp thoại bản đồ).
- Bước combo ⚡ chỉ chọn được đòn thường + kỹ năng **đang mang** (bộ kỹ năng tối đa `RULES.tower_skills.loadout` = 4, server chỉ đánh được kỹ năng đang mang) — nên thấy 5 mục là đúng luật. Thêm nhóm mờ "Chưa mang (đổi ở ⚙ Bộ kỹ năng)" liệt kê kỹ năng đã mở chưa mang và dòng hướng dẫn. Không đổi luật.
- Kiểm: e2e `quick` (25 bước).

## Sửa: bot kẹt kỷ lục Tháp ở tầng 9 (2026-11-08, anh báo "mọi bot cao nhất tầng 9")
- Nguyên nhân: kỷ lục `tower_best` chỉ ghi khi **lên cầu thang** (`Tower.climb/1`). Bot hạ hết quái tầng 10 thì quy tắc "xong chặng 10 tầng → ra cổng" (`Brain.tower_play`) cho ra cổng ngay, không lên cầu thang → kỷ lục mãi 9, lần sau `Tower.starts(9)` chỉ có tầng 1 → leo lại 1–10 rồi ra, lặp mãi. (Bản sửa kẹt trước chỉ xử lý đứng im trong tháp, không đụng điểm này.)
- Sửa: tầng 10, 20… xong thì lên cầu thang như mọi tầng (ghi kỷ lục, nhận thưởng mốc 10 tầng); sang tầng 11, 21… (không phải tầng vào lượt này) thì ra cổng. Tiến trình bot nhớ tầng lúc vào (`tower_from`) để vào ở tầng 11 không ra ngay. Máu < `play.tower_hp` sau một tầng vẫn ra như cũ.
- Bot đang kẹt tự hết: lượt leo sau vượt tầng 10 → kỷ lục 10 → lượt sau nữa vào từ tầng 11. Mô phỏng hành trình (`Journey`) không bị (luôn lên cầu thang trước khi dừng).
- Kiểm: `brain_play_test` "trong tháp…" (tầng 10 → lên cầu thang, kỷ lục ≥ 10, tầng 11 ra; vào ở tầng 11 thì đánh tiếp).

## Bot câu cá mỗi con một chỗ (2026-11-08, anh báo "bot ở Hồ Long Vương dồn một ô")
- Trước: bot đi tới ô câu **gần nhất** (từ cổng vào) nên con nào cũng về cùng một ô.
- Nay (`Brain.spread/5`, câu thường): đang câu ở ô hợp lệ mà không ai khác đứng thì ở lại; không thì chọn trong các ô câu **còn trống** (bỏ ô có người chơi / bot khác đứng theo ảnh bản đồ) một ô theo seed của bot, đổi mỗi giờ (lượt sau ra hồ đứng chỗ khác); hết ô trống thì chọn trong tất cả. Đi qua ô câu khác trên đường không dừng lại.
- Long Vương nổi / Đàn Cá Vàng: giữ như cũ (ô gần nhất trong tầm câu, cần nhanh).
- Không đổi cân bằng (ô nào cũng câu như nhau). Kiểm: `brain_fish_test` (6 seed ra ≥ 3 chỗ khác nhau, ô có người thì đổi, đang câu thì ở lại).

## Đồi Sáo Diều, Chim Lạc, Hắc Long (2026-11-08, anh duyệt "làm mọi thứ như em đề xuất": hướng A + C, kiểu Kết duyên, Long Phượng Hội)
- **Đồi Sáo Diều** (`priv/maps/doi_sao_dieu.json`, cấp 30, cổng mép phải Hồ Long Vương ↔ mép trái đồi): ô `^` là trời (`Maps.sky?/3`). Thả diều đối xứng câu cá (`HacLong.Game.Kite`, số ở `RULES.sky`): đứng chỗ thoáng (xem dòng sửa dưới), thả vào ô trời trong `reach`, gió giật sau 3–8 giây, giữ dây trong 1 giây → quà gió (`pool`: Lông Hạc, Mảnh Mây, Dây Diều Đứt, ngọc), +1 Phong Khí (cột mới `characters.sky`: `phong_khi`, `egg`, `lucky`).
- **Chim Lạc** (thú `chim_lac`, Thần điểu độc nhất cấp 30, mỗi cấp 8 %): chí mạng 4 %, né 2,5 %, máu 8 %, kinh nghiệm / vàng 8 %, MP +20 mỗi cấp, Phong Ân ngọc +25 %. Lượn mỗi giờ 3 phút (`HacLong.SkyEvent`), cơ hội 1/2.000 × (1 + Phong Khí / 100) × 2 nếu có Sáo Đồng (chỉ tốn khi trúng); đã có thì 5 Mảnh Sao. Bia Chim Lạc (`rare_pets`).
- **Đàn Hạc** (15 phút / 2 phút, quà theo `flock.pool`, +3 Phong Khí), **mưa sao băng** ban đêm (`meteor`: 4 Mảnh Sao mỗi 10 phút, ở 2 phút, đứng trên / cạnh nhặt, lệnh `star_pick`), **Ông Lão Làm Diều** (việc 20 lần / ngày `daily.kite_n`, ghép Sáo Đồng = 2 Mảnh Sao + 5 Lông Hạc).
- **Hắc Long** (kiểu "Kết duyên"): **Long Phượng Hội** khi Long Vương đang nổi và Chim Lạc đang lượn cùng lúc (SkyEvent kiểm mỗi 5 giây; sau mỗi hội chờ 30 phút): vòng sáng ở Tế Đàn (10, 10) bán kính 2 ô, 5 phút, báo cả server. Đủ điều kiện (`DragonEgg.missing/1`: hai thú cấp 30, Long Khí 200, Phong Khí 200, đã hạ Hắc Long, chưa có Hắc Long / trứng) → lễ: mất Long Khí / Phong Khí, nhận Bọc Trăm Trứng; không đủ → hưởng lộc +10 Long Khí / Phong Khí mỗi hội một lần. Trứng nở (`egg_hatch`) khi hạ 500 quái hoặc 3 ngày hoặc hạ Hắc Long thêm một lần; 10 % Chân Thân. Người đầu tiên của server có Hắc Long được báo riêng.
- **Hắc Long** (`hac_long`): công 9 %, chí mạng 4 %, thủ 11 %, giảm nhận 7 %, né 1,5 %, kinh nghiệm / vàng 8 %, máu +35 / MP +15 mỗi cấp, Long Uy / Long Ân như Long Vương, **Long Huyết** (`traits.slayer`: đánh trùm cuối và quái hệ Bóng Tối +10 %; Chân Thân +15 %, chỉ số nhỉnh hơn). Thú cưng có thêm chỉ số **né** (`bonus.dodge`, cộng vào né trong giới hạn `max_total`).
- Cân bằng (thú cấp 30, nhân vật Kiếm Sĩ hành trình 10 lần chuyển sinh, seed 42): không thú 3 170 máu / 1 376 công / 106 thủ / 11 % chí mạng / 7 % né; Long Vương 4 070 / 1 741 / 141 / 21 % / 7 %; Chim Lạc 4 012 / 1 376 / 106 / 24,3 % / 15,3 %; Hắc Long 4 220 / 1 787 / 144 / 24,3 % / 12 %; Chân Thân 4 370 / 1 833 / 148 / 27,6 % / 13,6 %. Ban đầu né Chim Lạc 4 % (cấp 30: +13 %, tổng 20 %) — giảm còn 2,5 %.
- Hiển thị: mây trôi trên trời, Chim Lạc 6 khung bay lượn vòng, đàn hạc trắng, Mảnh Sao lấp lánh, diều đỏ vàng có đuôi + dây võng (gió giật: rung, "!"), vòng Long Phượng Hội (rồng + chim bay quấn), thú Hắc Long / Chim Lạc bay quanh nhân vật, màn "Con Rồng Cháu Tiên" khi nở; thanh sự kiện và bản đồ nhỏ có Chim Lạc / Đàn Hạc / Mảnh Sao / vòng hội. Hình: tìm trên OpenGameArt (CC0) + game-icons.net (CC BY 3.0), xem CREDITS.md.
- Bot: seed lẻ dùng lượt "ra hồ" để ra đồi thả diều (mỗi con một chỗ, nhắm Chim Lạc nếu chưa có, không thì Đàn Hạc), giữ dây theo phản xạ như giật cần, nhận việc Ông Lão.
- Quản trị: 🐦 Gọi Chim Lạc, 🕊 Gọi Đàn Hạc, 🌠 Mưa sao băng, 🐉🐦 Mở Long Phượng Hội.
- Ý phụ đã làm: dắt Hắc Long (thường / Chân Thân) vào trận trùm cuối thì nhật ký có thoại riêng ("Đồng tộc phản bội!…", ghi % Long Huyết); màn đăng nhập ghi tên **người đầu tiên của server thuần phục Hắc Long** dưới hình rồng (`window.HAC_FIRST`, đọc `rare_pets` mỗi lần tải trang). Chưa làm: chuỗi nhiệm vụ "Truyền thuyết Rồng Tiên" (cần NPC kể chuyện, phần thưởng từng bước — chờ anh duyệt nội dung).
- Kiểm: `test/hac_long/game/kite_test.exs`, `test/hac_long/sky_event_test.exs`, `brain_fish_test` (bot thả diều), e2e `kite` (12 bước), `hac_long` (7 bước; cần `HL_PREP`).
- (sửa, anh báo "mây xấu, cứng") Trời Đồi Sáo Diều không vẽ từng ô nữa (lộ lưới): một dải chuyển màu liền (xanh đậm → xanh nhạt chân trời) + ánh nắng, 3 lớp mây mềm (Cloud Set của Sam, CC0) trôi với tốc độ và thị sai khác nhau, sương mỏng ở chân trời; mép đồi giáp trời có bóng mềm và cỏ lún phún lay theo gió. Chỉ vẽ trong các ô trời (mỏm đồi vẫn che).
- (sửa, anh duyệt "không cần đứng sát mép trời") Thả diều ở bất kỳ chỗ thoáng nào trên đồi (`Kite.check_spot/1`): không sát cây (8 ô quanh không có `T`/`Y`/`K`: "Vướng cây rồi, ra chỗ thoáng"), có ô trời trong tầm dây diều `reach` = 6 ô (trước 3); không chạm ô thì diều bay thẳng lên ô trời gần nhất phía trên (`sky_near/2`, server trả `at` cho client vẽ). Client kiểm giống server (`MapView.kiteCheck`), dây dài võng theo khoảng cách, diều nhỏ dần khi bay xa. Chim Lạc / Đàn Hạc hiện ở ô trời trong tầm của một chỗ thoáng (`Kite.stands/1`); bot rải đều các chỗ thoáng.
- (sửa, anh yêu cầu "thả diều xa hơn, không giới hạn; bấm nút thì thả sát người, không thật; chỗ giao trời đất chưa đẹp") Bỏ giới hạn dây diều (`reach`): chạm ô trời nào cũng thả được, chỉ cần đứng chỗ thoáng. Bấm 🪁 Thả diều không chạm ô: `Kite.aim/3` chọn ô giữa trời: cột lệch ngẫu nhiên ≤ `aim.spread` (2) quanh mình, cao hơn mép trời `aim.rise` (2–4) ô, không cách người quá `aim.view` (8) hàng (ngẫu nhiên theo băm thời gian, không tốn `Rng`). Chim Lạc / Đàn Hạc hiện trong `spot_depth` (5) hàng trên mép đồi (`Kite.edge/2`) để đứng trên đồi vẫn thấy. Khi diều bay, khung nhìn nâng dần lên (chừa thanh sự kiện trên, khung 🪁 dưới) và thu nhỏ nhẹ (tối đa 0,7) nếu diều quá xa, cho thấy cả diều lẫn người; diều xong thì hạ về.
- (sửa) Chỗ giao trời / đất: trời không cắt theo cạnh ô nữa mà theo đường chân trời cong liền (mặt đất từng cột, giữa các cột dốc mềm, gợn nhỏ như mô đất); ô trời lót nền cỏ để mặt đồi lấn vào được. Sau trời: 3 lớp đồi xa (càng xa càng nhạt ngả lam, thị sai), sương mỏng chân trời; dọc mép: bóng mềm phía đất, viền nắng, cỏ lay theo gió.

## Bản tiếng Anh: dịch phần mới, sửa lớp dịch (2026-11-09, anh yêu cầu)
- **I-4** Dịch 640 câu mẫu + 108 tên còn thiếu (Đồi Sáo Diều, Chim Lạc, Hắc Long linh vật, Long Phượng Hội, Bọc Trăm Trứng, Hỗn Chiến Thành, đấu trường trực tiếp, đánh nhanh theo combo, nhiều nhân vật, Động Bí Ẩn, dựng tối đa…). Thuật ngữ: Long Khí = Dragon Aura, Phong Khí = Wind Aura, Chim Lạc = Lac Bird, Đàn Hạc = Crane Flock, cảm hóa = tame, Long Phượng Hội = Dragon-Phoenix Rite; giữ Âu Cơ / Lạc Long Quân.
- **I-5** `scripts/i18n_extract.py` bỏ chữ người chơi không thấy: khóa `_doc` / `_…` trong dữ liệu, `@doc "…"` một dòng, mảnh code (chú thích `//`, `const` / `let`, regex, nội suy `#{…}`). 3404 → 3082 mẫu.
- **I-6** `en.json` bỏ 95 "tên" cũ không còn trong dữ liệu mà lại nằm trong câu mẫu ("Da", "Gió", "trùm", "vũ khí"…), chuyển sang khóa câu: chúng làm câu lúc chạy không khớp mẫu ("Danh hiệu" thành "Leathernh hiệu"). Tên chỉ khớp khi đứng riêng (không khớp giữa chữ), ở cả `i18n.js` và script trích.
- **I-7** `i18n.js`: câu trong ngoặc kép “…” (lời NPC) dịch phần trong; mẫu thiếu / thừa dấu chấm cuối vẫn khớp; danh sách "A, B, C." mà mỗi mục có khóa thì dịch từng mục.
- **I-8** e2e `lang.mjs` soát thêm Đấu trường, Thú cưng, Kỹ năng, Thành tựu, Thư viện, Chọn map, Quanh đây, Đồi Sáo Diều và Ông Lão Làm Diều; mẫu lỗi in nguyên đoạn chữ còn tiếng Việt.

## Icon ứng dụng mới (2026-11-09, anh yêu cầu)
- Bỏ khung viền vàng; đầu rồng to tràn khung. Hình cũ (đầu rồng nhỏ cắt từ sprite 458×291 của Cethiel) phóng to bị mờ, nên đổi sang
  "Dragon Portrait" của MetaShinryu (OpenGameArt, CC BY 3.0, 1712×2288), tô đen thép, mắt đỏ rực, nền đỏ thẫm (`scripts/app_logo.py`).
- Bản maskable (Android) dùng cùng hình tràn khung (trước thu 78% nên lộ cạnh vuông): mắt và mõm nằm trong vùng an toàn 80%.
- Đổi `?v=5` → `?v=6` ở `index.html` / `manifest.json` để trình duyệt lấy icon mới. Icon đã thêm ra màn hình chính có thể cần
  gỡ rồi "Thêm vào màn hình chính" lại mới đổi (Android giữ icon cũ).

## Đồ sát trong tầm, bỏ màn VS / K.O. (2026-11-09, anh yêu cầu)
- Đồ sát và đấu trường trực tiếp không còn màn VS / K.O.; đấu trường đánh đối thủ máy vẫn giữ.
- Đồ sát trong tầm `RULES.slay.reach` (8 ô, Chebyshev): bấm người trên bản đồ → 🗡 Đồ sát / 🗡⚡ Đồ sát nhanh là đánh ngay, không
  cần chạy sát bên; xa hơn thì chạy lại gần cho vào tầm rồi mới mở trận. Server kiểm tầm (`Slay.check`, lỗi "… ở xa quá, lại gần
  trong 8 ô để đồ sát.").
- Tab Quanh đây: nút 🗡 (hoặc 🗡⚡ khi bật đánh nhanh) cạnh nút 📍 cho người cùng bản đồ, như Đồ sát trên bản đồ.

## Đấu trực tiếp ở bản đồ riêng (2026-11-09, anh yêu cầu)
- Nhận lời mời đấu trực tiếp thì cả hai được đưa vào bản đồ riêng `duel_arena` ("Đấu Trường Trực Tiếp", `event: "duel"`, không cổng,
  không quái, không có trong Chọn map): người mời ô a, người nhận ô b (`RULES.arena.duel_map`), rồi đánh luân phiên như đồ sát
  (đánh tay hoặc ⚡ theo combo), không màn VS / K.O.
- Xong trận (thắng, thua, bỏ chạy) hoặc trận bị hủy: cả hai về đúng ô cũ (`encounter.back`), máu cũ như trước. Vào lại game mà
  còn đứng ở `duel_arena` không có trận thì về Làng (`cc_back`).
- Đấu trực tiếp nhiều cặp cùng lúc dùng chung bản đồ này (thấy nhau nhưng không đánh nhau được: đồ sát cần đối thủ rảnh tay).

## Đấu trường: VS rồi mới đánh, K.O. sau trận (2026-11-09, anh yêu cầu)
- Màn VS (2 giây) chiếu xong trận mới bắt đầu: lệnh đánh / kỹ năng / bình / bỏ chạy bấm trong lúc VS đang chiếu chờ tới hết màn
  rồi mới gửi (client, `vsHold`).
- K.O. hiện sau đòn cuối 1,3 giây (máu tụt, chữ sát thương xong) và không bao giờ đè lên màn VS.

## Đánh người: bình theo % máu / MP tối đa (2026-11-09, anh duyệt B + C)
- Bình máu hồi số cố định nên "3 bình" lệch theo cấp (cấp thấp 1 Bình Lớn đầy máu, máu cao chỉ ~25%). Đổi: khi đánh người (đồ sát,
  đấu trường cả đối thủ máy, đấu trực tiếp, Hỗn Chiến Thành, Công Thành Chiến) mỗi bình máu hồi × `potion_mult` (0,5) nhưng tối đa
  `potion_cap_pct` (35%) máu tối đa; tối đa `potion_max` 10 bình mỗi trận (trước 3), giữ hồi chiêu 3 lượt.
- Bình mana khi đánh người cũng vậy (đếm riêng): × `mana_mult` (1), tối đa `mana_cap_pct` 35% MP tối đa mỗi bình, 3 lượt một bình,
  tối đa `mana_max` 10 bình. Bot và ⚡ đánh nhanh không gửi lệnh mana khi chưa được uống (`Engine.mana_ready?/1`).
- Đánh quái giữ nguyên (không trần, không giới hạn).
- Màn trận: cuộn được khi nhiều kỹ năng, hàng Máu / Mana / Chạy ghim ở đáy màn hình (trước bị khuất).
- (2026-11-09, anh duyệt) Đổi `potion_mult` 0,5 → 1, `potion_cap_pct` / `mana_cap_pct` 35% → 25%: với ×0,5 người máu trên ~2.570 không
  chạm trần (Bình Lớn chỉ 25% với 3.652 máu, 18% với 5.000); nay mỗi Bình Lớn hồi đúng 25% máu tối đa ở mọi cấp (máu ≤ ~7.200),
  hồi trung bình ~8% / lượt nên trận không dài thêm. Mana như vậy.

## Đợt sửa lỗi nhỏ — Phase 1 (2026-11-11, anh duyệt kế hoạch 7 phase)
- ⚡ Đánh nhanh, combo chưa lưu: đánh đúng thứ tự bộ kỹ năng ô 1 → ô 5 (buff đang còn thì bỏ qua), không còn "buff trước, rồi mạnh
  nhất" (trước đánh ô 5 → 1). Màn combo điền sẵn theo bộ kỹ năng để người chơi tự sửa, nút "Theo bộ kỹ năng" chỉ điền lại, Lưu mới lưu.
- Đổi tài khoản / nhân vật trên cùng tab: bỏ dữ liệu chợ, danh sách online, quản trị của người cũ (trước vẫn thấy hàng của tài khoản cũ).
- Bộ tên / tiếng Anh: chữ vẽ trên bản đồ (canvas) và chữ trong ô chọn cũng qua lớp đổi tên.
- Dấu X khi đánh nhanh: con quái mình đang đánh không vẽ tia chém giả nữa (chỉ hiệu ứng đòn thật); quái người khác đánh vẫn có.
  Server gửi thêm `by` (ai đang đánh) trong thông tin quái trên bản đồ.
- Quản trị → Đang online: tự cập nhật mỗi 5 giây khi đang mở tab, bỏ nút Tải lại.
- Kiểm 12 dòng Excellent (vũ khí: atk_pct, crit, heal_kill, mp_kill, atk_lvl, ar_pct; giáp: hp_pct, dmg_red, gold_pct, mp_pct,
  reflect, def_rate): đều có tác dụng; thêm `test/hac_long/game/exc_lines_test.exs`.

## Tầm đánh theo cánh; đồ sát ở Hồ / Đồi theo giờ sự kiện — Phase 2 (2026-11-11, anh duyệt)
- Đánh quái và đồ sát dùng chung tầm `RULES.slay.reach_by_wing` theo bậc cánh đang mặc (`Gear.reach/1`, gửi client ở
  `view.reach`): không cánh 1 ô (đứng sát bên), cánh cấp 1 / 2 / 3 = 3 / 5 / 8 ô (Chebyshev). Thay số cố định 8 ô trước đó.
- Đánh quái từ xa: lệnh mới `engage {x, y}` (`World.engage/5`, `MapServer.engage/4`): trong tầm thì khóa con quái và vào trận,
  người không di chuyển; ô không còn quái thì báo "Không còn quái ở đó." Chỉ bản đồ chung (tháp / phòng sự kiện vẫn bước vào ô
  quái). Bấm quái ngoài tầm: chạy lại gần, vào tầm thì đánh.
- Đồ sát từ tab Quanh đây: bấm là đánh; người kia ở xa (chưa hiện trong khung bản đồ) thì tự chạy lại gần cho vào tầm cánh rồi đánh
  (chờ tối đa ~40 giây).
- Hồ Long Vương và Đồi Sáo Diều: mặc định không được đồ sát. `RULES.slay.event_pk.warn_min` (10) phút trước khi Long Vương nổi /
  Chim Lạc tới thì báo cả server và mở đồ sát trên bản đồ đó; lúc xuất hiện thì đóng (`LakeEvent.pk_open?/0`,
  `SkyEvent.pk_open?/0`), tránh người mạnh đứng đồ sát cả bản đồ không cho ai câu / thả diều.

## Hồ Tỷ Thí (đấu trực tiếp) và Biển Long Vương — Phase 3 (2026-11-11, anh duyệt)
- Bố cục Hồ Long Vương cũ thành bản đồ **Hồ Tỷ Thí** (`ho_ty_thi`, `event: "duel"`, không cổng / NPC / câu cá), thay bản đồ
  Đấu Trường Trực Tiếp. Nhận lời mời đấu trực tiếp: hai người được đưa tới hai đầu hồ (`RULES.arena.duel_map` a / b), **chưa vào
  trận**; tự đi lại gần trong tầm đánh theo cánh rồi bấm Đồ sát nhau (`Slay.duel_attack/2`) thì vào trận đấu trực tiếp (không
  chết, không mất vàng, đổi Elo). `wait_s` (180) giây không đánh thì cả hai về chỗ cũ. Ở hồ chỉ đánh được đối thủ của mình.
  Xong trận / hủy: về đúng chỗ cũ, máu cũ (chỗ và máu lưu lúc nhận lời mời).
- **Biển Long Vương** thay Hồ Long Vương, giữ mã bản đồ `long_vuong_lake` (cổng, Ông Lão Câu Cá, Bia, sự kiện, bot không đổi):
  làng chài phía bắc, bãi cát (`s`, đi được), dừa (`P`), ba cầu tàu ra biển, nước nông rồi nước sâu tới chân trời. Vẽ bằng code
  (`style: "sea"`): cát có vân / hạt, dừa lay theo gió, nước chuyển màu theo độ sâu (trung bình cột cạnh nhau, chuyển dần trong ô),
  gợn sóng và đốm nắng, sóng bọt trắng dạt lên bờ rồi rút để lại vệt cát ướt (lệch nhịp theo cột), thuyền dập dềnh, hải âu bay.

## Trùm mạnh theo chuyển sinh; chuyển sinh tối đa mỗi ngày — Phase 4 (2026-11-11, anh duyệt)
- Trùm vùng (kể cả trùm ở bản đồ riêng như Cổ Long Ba Đầu, giữ bản đồ riêng) và trùm đêm Động Bí Ẩn (Thạch Long Ẩn, trước cấp 46
  ×1,4 nên rất yếu với nhân vật đã chuyển sinh) mạnh lên theo số lần chuyển sinh của người đánh, cùng công thức quái sự kiện
  (`Engine.scale_event/2`: máu / thủ × (1 + hp_per_rebirth × k), công × (1 + atk_per_rebirth × k), thưởng × (1 + reward_per_rebirth
  × k)). Vùng chuyển sinh không áp (đã có chúa tể theo mốc).
- Chuyển sinh tối đa `RULES.character.rebirth_per_day` (2) lần mỗi ngày (giờ Việt Nam), đếm trong `daily.rebirths`.

## Thú thành vật phẩm; bỏ Long Phượng Hội, Rương Gia Truyền, Đài Phúc Lành — Phase 5 (2026-11-11, anh duyệt)
- Mỗi thú có món **Ấn** (`seal_<id>`, slot `petcard`, đồ riêng từng món giữ `xp` của thú; tên hiện "Ấn <thú> · cấp N"). Tab Thú cưng:
  📦 Đóng ấn (thú rời danh sách, đang dắt thì cho ở nhà). Túi đồ: 🐾 Mở ấn (chưa có con cùng loại). Ấn bán chợ / giao dịch như đồ
  riêng (`Gear.load` giữ `xp`). Nên một nhân vật có thể có nhiều Long Vương / Chim Lạc / Hắc Long (dạng Ấn).
- Câu được Long Vương / thả diều được Chim Lạc khi đã có: con mới vào túi dạng Ấn (cấp 1), bỏ đền bù Cá Chép Vàng / Mảnh Sao;
  vẫn ghi Bia (chủ thứ n).
- **Bỏ Long Phượng Hội** (`RULES.sky.hoi.enabled: false`). Hắc Long ghép ở **Lão Hỗn Nguyên** (`hac_combine`,
  `DragonEgg.combine/1`): có Long Vương và Chim Lạc cấp tối đa → 100%, mất cả hai, nhận Hắc Long (`egg.rare_chance` ra Chân Thân);
  đã có Hắc Long thì con mới vào túi dạng Ấn. Trứng đang ấp vẫn nở như cũ.
- **Bỏ Rương Gia Truyền** (NPC ở Làng; `chest_open` báo đã bỏ). Rương Gỗ / Bạc / Vàng bán ở Thợ Rèn là món khác, giữ.
- **Bỏ Đài Phúc Lành**: ô W là Đá Dịch Chuyển, chạm chỉ ghi nhận (không ban phúc, không còn điểm hồi sinh cạnh đài: gục về Làng).

## Quản trị là bạn mặc định; Tiến Lên: quản trị xem bài — Phase 6 (2026-11-11, anh duyệt)
- Mọi nhân vật có tài khoản vai trò `admin` là bạn mặc định (không lưu dòng `friends`; `Friends.friends?/2` coi Quản trị là bạn
  của mọi người): đứng đầu danh sách bạn với huy hiệu 👑 Quản trị, nhắn riêng hai chiều được, **không xóa được**.
- Bên Quản trị: mục Bạn bè tách 2 tab **Bạn bè** (bạn thật) và **Người chơi nhắn** (người đã nhắn tin, không phải bạn thật; số tin
  mới; danh sách cuộn). Tin chưa đọc của Quản trị tính mọi người nhắn tới.
- Tin riêng: nút ✕ xóa từng tin, 🗑 xóa cả cuộc trò chuyện (xóa cho cả hai; `dm` op `delete` / `clear`).
- Tiến Lên: chỉ tài khoản `admin`, đang ngồi trong bàn, có nút 👁 mờ ở góc bàn: bật thì server gửi riêng bài trên tay của các ghế
  khác (`RoomServer.peek/2`, op `peek`), lật ngửa ở chỗ ghế đó, tự cập nhật mỗi lượt; bấm lần nữa thì úp lại. Không đổi trạng thái
  bàn, người khác không thấy và không biết. Người xem bàn (không ngồi) không dùng được.

## Hiệu ứng kỹ năng theo nguyên tố — Phase 7 (2026-11-11, anh duyệt)
Lấy Sét làm chuẩn (nhiều lớp, chớp màn, rung), làm lại các hệ khác (`fx.js` `EV.skill`, hạt mới `flame`, `shard`, `frost`,
`tornado`, `tendril`, `twinkle`):
- **Lửa**: cầu lửa kéo đuôi tàn lửa → nổ, vòng nhiệt, 7 lưỡi lửa bốc lên, tàn lửa bay, chớp cam, rung khi chí mạng.
- **Băng** (trước chưa có, dùng cầu mặc định): ba mũi băng bay tới → 10 mảnh băng tỏa tròn, bông tuyết sáu cánh, vòng sương, chớp xanh nhạt.
- **Gió**: ba lưỡi gió → lốc xoáy dựng đứng nhiều vòng xoay quanh mục tiêu, cuốn hạt.
- **Đất**: 5 tảng đá rơi → đất nứt tỏa dưới chân, vòng bụi, đá vụn bắn lên, rung mạnh.
- **Bóng Tối**: cầu tối → 6 xúc tu tím quấn vào tâm, hút, chớp tím.
- **Ánh Sáng**: cột sáng + tia tỏa, vòng vàng, sao bốn cánh lấp lánh.

## Sửa sau 7 phase (2026-11-11, anh báo)
- Tầm đánh theo cánh áp dụng cả ở Tháp và phòng sự kiện (Quảng Trường Quỷ, Lâu Đài Máu, Kalima): `World.engage/5` đánh quái
  của tầng từ xa (dùng đường bước-vào-ô-quái của tầng rồi trả người về chỗ cũ).
- Đánh nhanh: quái bị xóa khỏi bản đồ trước khi hiệu ứng kỹ năng bay tới → `MapView.fightSpots` nhớ vị trí con đang đánh ~1,5 giây;
  hình quái gục chờ 0,35 giây (đứng nguyên) rồi mới mờ dần, để đòn trúng trước.
- Tab Thú cưng: nút Dắt theo / Đóng ấn xếp dọc (trước tràn ngang trên điện thoại).
- Biển Long Vương vẽ liền một mảng như chân trời Đồi Sáo Diều (`seaWorld`), không còn chia ô: mép cỏ → cát và đường bờ là
  đường cong mềm (mép theo cột, nối smoothstep + gợn sin); cát là một tấm vân lặp liền mạch; biển một mảng màu theo khoảng cách
  ra khơi, dải nước nông ôm bờ, gợn / nắng rải theo tọa độ thế giới; sóng dạt bờ chạy liền dọc đường bờ. Cầu tàu, dừa vẽ đè lên;
  thuyền thành thuyền thúng tròn vẽ bằng code (hình cũ có nền vuông). Hai cột mép bản đồ ở bãi cát / biển bỏ cây cho bờ liền.
- Biển Long Vương mở rộng 29×20 → **44×26** (ô đi được 208 → 419, hơn Đồi Sáo Diều 285): làng rộng có đền nhỏ + tượng rồng ở giữa,
  hàng dừa, đèn lồng; bờ biển có vịnh lõm và mũi cát nhô ra (ghềnh đá ở mũi); 5 cầu tàu dài ngắn khác nhau; 5 thuyền thúng.
  Cổng giữ hai đầu đường làng (Rừng Mê 1 bên trái, Đồi Sáo Diều bên phải; ô xuất hiện của hai bản đồ kia cập nhật).
- Phần làng liền mạch: đường đất vẽ thành dải liền (mỗi ô một đốm tròn nối sang ô bên cạnh, viền tối mềm, vân đất lặp liền);
  đá vẽ bằng code thành ghềnh tròn có rêu, bọt sóng quanh chân khi đứng trong nước (hình đá vuông cũ lộ ô).
- Sửa: đấu trực tiếp xong, người chơi (nhất là người thua) mất khỏi danh sách người trên bản đồ (không thấy ai trong Quanh đây).
  Nguyên nhân: (1) về chỗ cũ gọi `World.warp` trong tiến trình chốt trận, mà bản đồ theo dõi tiến trình gọi vào → tiến trình đó
  xong là bị xóa; (2) đóng màn kết quả, người thua bị `finish_encounter` tính như gục ngã (rời bản đồ, về chỗ hồi sinh). Nay chốt
  trận chỉ đổi `pos`, Session đổi bản đồ khi nhận lại nhân vật (`release`); thua đấu trực tiếp không tính gục ngã.
- Sửa: hết giờ bảo vệ (🛡 sau khi gục) / tên đỏ mà nút Đồ sát (bản đồ, Quanh đây) vẫn mờ. Bản đồ chỉ gửi lại danh sách người khi
  có thay đổi nên cờ `safe` / `red` bị giữ cũ; nay gửi kèm số giây còn lại (`safe_s`, `red_s`), client tự đếm ngược, hết giờ thì
  bỏ cờ và vẽ lại tab Quanh đây / bảng chọn.
- Đồ sát người ở xa từ Quanh đây: tự sang tab Bản đồ, báo "🏃 Đang chạy tới …", bám theo người kia (họ đi thì đổi đích), vào tầm
  cánh thì đánh; không có đường / người kia rời bản đồ / quá ~40 giây thì báo rõ (trước chạy ngầm không báo gì, nhắm ô cũ).

- Tiến Lên: mức cược tối đa `RULES.tienlen.stake_max` 100.000 → 10.000.000 vàng (anh yêu cầu, 2026-11-11).
- Đồ sát / đấu trực tiếp: đối thủ dùng kỹ năng thì hiệu ứng theo hệ bay **từ đối thủ về mình** rồi mới trúng (`EV.skill` với `rev`;
  tên kỹ năng tra trong mọi lớp), cả ở màn trận lẫn ⚡ trên bản đồ.
- Đấu trực tiếp bật ⚡: đánh ngay trên bản đồ như đồ sát nhanh (trước luôn mở màn trận riêng), hiệu ứng như đồ sát.
- Hồ Tỷ Thí thu nhỏ 29×20 → 19×13: hồ sen nhỏ giữa có cầu gỗ bắc ngang, lối đi vòng quanh; hai người xuất hiện hai đầu cầu (1, 6) / (17, 6), cách 16 ô.
- ⚡ Đánh nhanh: (vốn đã) mỗi lượt duyệt combo từ bước 1, dùng bước đầu tiên dùng được, nên hết vòng tự quay lại kỹ năng đầu khi
  hồi chiêu xong; chỉ đánh thường khi mọi bước đang hồi chiêu / thiếu MP. Thêm: còn kỹ năng hồi chiêu xong mà chỉ thiếu MP và có bình
  mana uống được thì uống mana (kể cả MP còn trên ngưỡng %), không đánh thường. Màn combo nhắc đặt Đòn thường cuối danh sách.

## Nhịp đánh người (2026-11-12, anh yêu cầu: "người 1 vừa xuất chiêu đã thấy người 2 đánh trả, làm thật hơn")
- ⚡ khi đánh người (đồ sát, đấu trực tiếp): server ra lệnh mỗi `quick.pvp_tick_ms` = 1100 ms thay vì `tick_ms` 600 ms (`QuickFight.tick_ms/1`).
  Hai bên cùng nhịp nên vẫn công bằng; trận dài hơn khoảng gấp đôi. Đánh quái giữ nguyên 600 ms.
- Phía trình duyệt: hiệu ứng của mình trúng hẳn (650 ms) rồi đối thủ mới vung chiêu (480 ms) và trúng mình. Lượt mới tới
  khi hiệu ứng lượt trước chưa xong thì xếp hàng phía sau, trễ tối đa ~1,5 s (quá thì bỏ phần trễ để hình không lệch xa máu thật).
- Môi trường test dùng 600 ms (`config :hac_long, :quick_pvp_tick_ms`): chạy cả bộ với 1100 ms thì bài đấu trực tiếp trong
  `slay_test` hay lỗi (chạy riêng thì qua). Chưa tìm ra gốc; có thể là trận ⚡ của bài test trước còn chạy dở.

## Bỏ hẳn Long Phượng Hội; báo Cổ Long khi gọi (2026-11-12, anh yêu cầu)
- Long Phượng Hội gỡ khỏi code: lệnh `le_long_phuong`, `DragonEgg.ritual/3`, hội trong `SkyEvent` (`summon(:hoi)`, nhịp kiểm),
  `RULES.sky.hoi`, nút quản trị "Mở Long Phượng Hội", nút làm lễ và vòng sáng ở Tế Đàn. Hắc Long chỉ ghép ở Lão Hỗn Nguyên.
  Bọc Trăm Trứng ai còn giữ vẫn ấp / nở như cũ (`sky.egg`).
- Gọi Cổ Long trong quản trị trả lời rõ (đã gọi / đang có rồi, còn bao nhiêu phút). Trùm thế giới vừa xuất hiện thì mọi
  người thấy dải thông báo + âm thanh ở bất kỳ màn hình nào (trước chỉ hiện khi đang ở tab Bản đồ, ngoài trận).

## Bot đi sự kiện (2026-11-12, anh yêu cầu "sửa luôn")
- `RULES.bots.events`: Cổ Long còn sống → bot từ cấp 25, máu ≥ 60% về Tế Đàn bước vào trùm đánh (đánh xong, hồi máu rồi quay lại tới khi trùm gục / bay đi).
  Mảnh Sao: bot đang ở Đồi Sáo Diều thì nhặt. Golden Invasion: bot hợp cấp sang bản đồ còn quái vàng (chọn bản đồ quái cao nhất), đánh quái vàng trước.
- Chưa làm: Hỗn Chiến Thành, Công Thành, đồ sát trong giờ PK. Những việc này cần bot đánh người thật (Công Thành còn cần bang), phải bàn luật trước.
- `view.hacMissing` đổi sang điều kiện ghép (`DragonEgg.combine_missing/1`). e2e Hắc Long chuẩn bị nhân vật bằng `scripts/hacprep.exs` (rpc vào server `--sname mu`).

## Máu theo chuyển sinh (2026-11-12, anh chọn hướng A)
- Vấn đề: cấp tối đa 50, mỗi lần chuyển sinh chỉ +25 điểm (dồn hết Thể lực mới +250 máu), trong khi quái vùng chuyển
  sinh mỗi vùng mạnh thêm ~12% công → càng chuyển sinh nhân vật càng mỏng so với vùng của mình.
- Máu tối đa × (1 + `character.rebirth_hp_pct` × n), `rebirth_hp_pct` = 0.08 (CS10: +80%); quá 10 lần mỗi lần thêm
  `endless_hp_pct` = 0.02. Nhân sau mọi phần cộng (đồ, cánh, thú, Excellent), trước máu cộng thẳng của thú.
- Bot cộng điểm: khoảng `bots.vit_share` = 30% vào Thể lực (trước: dồn hết vào chỉ số chính).
- Màn chuyển sinh ghi "+8% máu tối đa". Bảng hệ số đồ sát (`pvp.class_taken_by_rebirth`) chạy lại sau thay đổi này.
- Chạy lại cân bằng PvP (`scripts/pvp/tune.exs`): trước thay đổi bảng đã lệch 16–38% từ CS1, sau +8% máu Elf thắng
  91–99%. `TUNE=1 WRITE=1` cho cả đồ sát và Đấu trường (`PVP=arena`); chỉnh tay đồ sát CS2 (MG 0.77) và CS6 (Elf 1.05).
  Kết quả: đồ sát lệch ≤10% mọi mốc, Đấu trường ≤10% mọi mốc (test `--only balance` cho phép 15%).
- Mô phỏng hành trình (`mix hac_long.journey`) bị treo từ Phase 4 ("chuyển sinh tối đa mỗi ngày"): lần thứ 3 bị từ
  chối, vòng lặp gọi chuyển sinh mãi không qua trận nào. Sửa: hành trình coi mỗi lần chuyển sinh là ngày mới
  (`daily.rebirths` về 0), chuyển sinh thất bại thì dừng hẳn. 10 lần chuyển sinh × 2 lớp × trước/sau: ~5 phút.
- Kết quả (seed 1, 10 lần chuyển sinh): DK chết 28 → 6, DW chết 261 → 31 (trước đây DW kẹt ở CS8–CS9: 154 + 78 lần
  chết, máu mất 52% / trận); số trận cả hành trình DW 15119 → 12651, DK 12891 → 12427. Máu mất mỗi trận thắng sau
  CS2 còn 5–11%: quái vùng chuyển sinh không còn nguy hiểm nhiều nhưng chưa tới mức vô hại.
  Elf chết 39 → 18 (máu mất / trận sau CS5 còn 2–4%), MG chết 117 → 17 (trước kẹt CS8–CS9: 22 + 61 lần chết; sau
  CS4 còn 5–7%). Không tăng công quái.
- Chạy lại sau sửa mặc đồ hành trình (giáp cấp 40 từ CS1; seed 1, 10 lần chuyển sinh, chưa → có +8% máu):
  DK chết 14 → 2, DW 27 → 23, Elf 33 → 10, MG 30 → 19; cả 4 lớp đủ CS10. Không còn lớp nào kẹt; số chết trước đây
  cao chủ yếu vì hành trình mặc giáp đồng. Vẫn không tăng công quái.

## Mô phỏng hành trình: mặc lại đồ xịn sau chuyển sinh, đồ cấp cao hơn thì mặc (2026-11-13)
- Lỗi: hồ sơ đồ PvP tạo lại (`scripts/pvp/profile.exs`) cho giáp cấp 3–7 tới CS10 (hồ sơ 26/10: 7 → 17).
- Nguyên nhân 1 (từ "Đồ quá cấp sau chuyển sinh không có tác dụng"): sau chuyển sinh hành trình tạm mặc đồ thấp, món xịn
  cất trong `st.keep`; đủ cấp thì món xịn phải vượt ngưỡng thay đồ (`swap_margin` 5% + 2%/cấp ép) mới mặc lại, không vượt
  → bị bán. Sửa: món trong `st.keep` hơn là mặc lại.
- Nguyên nhân 2: điểm `Journey.score/1` tính giáp rất nhẹ (giáp cấp 7 → cấp 48 chỉ +2–5%), không bao giờ vượt ngưỡng.
  Sửa: món mới cấp cao hơn món bị tháo thì hơn là mặc (như người chơi, ép lại sau); ngưỡng chỉ áp dụng khi cùng / thấp cấp.
- Chỉ đổi công cụ mô phỏng, không đổi luật game.
- Sau sửa: tạo lại `scripts/pvp/tier_profile.json` (`FRESH=1 SEEDS=3`): giáp cấp 40 từ CS1 (trước 7–17), CS0 cấp 12.
  Bảng `pvp.class_taken_by_rebirth` và `class_taken_arena_by_rebirth` lệch 30–50% với hồ sơ mới → chỉnh lại bằng
  `scripts/pvp/tune.exs` (TUNE=1 WRITE=1; Đấu trường r0–r8 lấy gợi ý của lượt chỉnh bị ngắt, r9 chỉnh riêng `KS=9`,
  r1 chỉnh tay). Kiểm N=48: đồ sát lệch ≤ 9% trừ r0 12%, r8 13%; Đấu trường ≤ 9% trừ r3 11%, r7/r9 13% (test cho 15%).
  Elf rất nhạy: đổi 0.05 hệ số Elf làm tỉ lệ thắng lệch tới 30%.


## Hiệu ứng: quái gục sau khi đòn trúng (2026-11-13)
- Lỗi (người chơi báo, kiểm bằng `e2e/killfx.mjs`): lượt hạ quái, hiệu ứng "gục" (`fx-dying`, mờ dần) cố định ở 320 ms,
  trong khi đòn kỹ năng trúng muộn hơn: Hỏa Cầu / Kiếm Lửa ~400 ms, lưỡi gió cuối / băng ~420 ms, Bóng Tối ~640 ms
  → quái biến mất khi đòn còn đang bay. Trên bản đồ (⚡ đánh nhanh), hình quái chờ gục vẽ mờ 80% kèm hạt tan ngay.
- Sửa (chỉ client): `BattleFx.run` tính thời điểm đòn cuối của lượt trúng theo loại đòn / hệ (bảng `IMPACT` khớp
  `EV.attack` / `EV.skill`), `kill` chờ tới đó + 160 ms, `loot` sau `kill` 330 ms như cũ. Bản đồ: quái chờ gục vẽ nguyên
  vẹn, bắt đầu tan ở max(0,35 giây, đòn cuối trúng + 160 ms), tối đa 2 giây.

## Pháp Trường Huyết Nguyệt (Phase 8, 2026-11-13)
- Người dùng yêu cầu trực tiếp (ngoài danh sách phase trong KB, coi là Phase 8), duyệt đề xuất: bản đồ đẹp rộng không quái;
  sự kiện ~10 phút đồ sát người chơi; hạ người có xác suất rơi ngọc (mọi ngọc có sẵn: Ước Nguyện, Tâm Linh, Hỗn Nguyên,
  Sinh Mệnh); bảng xếp hạng, top 3 được tặng ngọc; tab Quản trị mở sự kiện và gọi tất cả bot vào.
- Bản đồ `phap_truong` (60×40, sinh bằng `scripts/gen_phap_truong.py`, seed cố định, kiểm mọi ô đi được nối với cổng):
  rừng tre bao quanh, sân đấu tròn có vòng cột, 4 tượng rồng, đèn lồng, 4 miếu đổ ở 4 góc, suối cạn có cầu gỗ. Kiểu vẽ
  `style: "arena"` (cây vẽ thành tre như `bamboo`, khói hương ở tượng rồng như `temple`); lúc sự kiện mở: trăng máu, màn đỏ,
  sương đỏ, đèn lồng rực (`map.js bloodMoonFx`). Cổng ở mép dưới Làng (ô 12,16). NPC Quan Giám Trảm, Bảng Huyết Nguyệt
  (vai `blood_moon`: luật, bảng xếp hạng đang diễn ra / lần trước). Không phải bản đồ `event` (đi tới bằng Chọn map được,
  vào lại game vẫn đứng đó).
- `HacLong.BloodMoon` (số ở `RULES.blood_moon`): ngày thường an toàn (`Slay.check`); mở (quản trị 1..`minutes_max` phút,
  hoặc lịch `daily_at` HH:MM giờ Việt Nam, báo trước `warn_min` phút) thì đồ sát tự do kể cả cùng tổ đội. Gục: không mất
  vàng (`Engine.lose` như bản đồ sự kiện), không tên đỏ / không bảo vệ / không chuyển vàng, về Làng, khóa vào lại
  `relock_s` giây (cổng và Chọn map). Hạ người: +1 mạng; rơi ngọc `drop_pct` × (1 + `rebirth_step` × (CS người gục − CS người
  hạ)) chặn [0, `rebirth_max`] × `repeat_decay`^(số lần đã hạ người đó), ngọc vào túi trong cùng transaction chốt trận. Bot
  không rơi / không làm rơi ngọc (chống nuôi bot lấy ngọc), chỉ tính điểm. Hết giờ: xếp hạng theo mạng (bằng nhau ai đạt
  trước đứng trên); `top_rewards` gửi thư cho người thật đứng đầu, bot bị bỏ qua và người sau đôn lên, cần ≥ `min_kills`.
- Quyết định nhỏ: thưởng top (`top_rewards`): hạng 1 mỗi loại ngọc 3 viên, hạng 2: 2, hạng 3: 1 (người dùng chỉ nói "top 3
  được tặng ngọc"). Bot gọi vào bỏ ngang trận đánh quái / lượt Tháp (Session.teleport kết thúc như bỏ chạy), không bỏ trận
  đồ sát đang dở; bỏ nghỉ sau khi chết, chỉ chờ hết khóa. Trạng thái sự kiện chỉ trong bộ nhớ (như Long Vương); lịch hằng
  ngày lưu ở dòng `admin_log` op `blood_moon_daily` mới nhất (như Động Bí Ẩn).
- Client: dải 🩸 (`#bm-chip`) cuối bản đồ ở tab Bản đồ khi sắp mọc / đang mở (ẩn ở màn trận, NPC, Menu để không đè nút);
  thẻ quản trị 🩸 Huyết Nguyệt. Test: `test/hac_long_web/blood_moon_test.exs`, e2e `e2e/bloodmoon.mjs`.
- Sửa sau (người dùng duyệt đề xuất): quà top 1 / 2 / 3 chỉnh ở Quản trị (bảng hạng × ngọc, 0..`reward_max`, lệnh
  `blood_moon_rewards`, lưu ở `admin_log`; lần lưu sai bị từ chối nên khi nạp lại bỏ qua dòng sai; hạng toàn 0 không có
  quà). Dải 🩸 hai hàng rộng gần hết màn hình: hàng 1 giờ còn / mạng / hạng của mình (ở Pháp Trường bỏ chữ "Huyết Nguyệt"
  cho gọn) + 🏆 (top 10 ngay trên bản đồ); hàng 2 top 3 mỗi người một ô, điểm không bao giờ bị cắt (tên dài cắt tên). Dải
  ẩn cả lúc còn bảng kết quả trận (trước chỉ ẩn khi trận chưa xong, đè nút Về Làng).

## Review sự kiện theo chuyển sinh (2026-11-13)
- Đo bằng `scripts/kho_do/event_monsters.exs` (quái sự kiện mạnh nhất so với nhân vật cùng mốc, đồ theo hồ sơ hành trình;
  CS10 = đồ tối đa). Người dùng chọn A, C, D:
- **A. `event_scale` version 3:** máu / thủ 0.4 → 0.28, công 0.15 → 0.2 mỗi mốc chuyển sinh. CS9 trước: trùm Quảng Trường
  Quỷ 65–96 đòn thường, Kundun 170–255 (trâu mà không nguy hiểm hơn); sau: 46–67, 120–173; quái đánh 24–45% máu / đòn
  (trước 20–38%). Áp cho mọi chỗ dùng `Engine.scale_event/2`: phòng sự kiện, Hỗn Chiến Thành, Vương Miện (k cố định 10:
  máu thấp hơn, công cao hơn), trùm vùng / trùm Động Bí Ẩn theo chuyển sinh người đánh.
- **C. `RULES.starter_events`:** Golden Invasion và xâm lăng mỗi đợt thêm `realm_pick` bản đồ đầu vùng chuyển sinh ngẫu nhiên
  (`realm_maps`): quái vàng là quái của bản đồ đó (`invasion_count` con, không có trùm vàng: hết là xong); đầu đàn / lính
  xâm lăng dựng từ quái mạnh nhất bản đồ (`Raids.spec/3` nhận bản đồ: cấp, `stat_level`, hệ số + `level_bonus`, × `mult`).
  Ở bản đồ không phải vùng chuyển sinh, trùm vàng và đầu đàn xâm lăng chỉ rơi ngọc / đồ thêm cho người chuyển sinh dưới
  `jewel_max_rebirths` (3) lần (`World.starter_guard`, quái mang `no_drops`; nhật ký trận ghi một dòng giải thích); vàng,
  kinh nghiệm vẫn nhận.
- **D. `RULES.world_boss`:** Cổ Long máu gốc (config, 20000) + `hp_per_fighter` (15000) cho mỗi người mới vào đánh trong
  `grow_minutes` (2) phút đầu, tối đa `hp_cap` (400000) (`WorldBoss.grown/5`; quản trị / test `spawn_now(grow: false)` tắt).
  Ai gây ≥ `join_min_share` (1%) máu tối đa nhận thêm `join_items` (1 Ngọc Ước Nguyện), ngoài vàng / kinh nghiệm theo phần
  sát thương và quà top 3 như cũ.
- Không làm B (mốc "Ác mộng" cho người đồ tối đa).

## Hiệu ứng kỹ năng trên mặt đất (2026-11-13)
- Người dùng duyệt đề xuất: cả 3 lớp, ở cả màn trận và bản đồ, dấu để lâu ở Pháp Trường / Hỗn Chiến Thành. Chỉ client.
- `GroundFx` (fx.js) vẽ dẹt theo phối cảnh mặt đất: **cast** vòng niệm chú (vòng ký tự + sao sáu cánh xoay) dưới người ra
  chiêu lúc phát; **wave** hai vòng sóng + bụi loang từ chân mục tiêu lúc trúng; **mark** dấu theo hệ, hiện 1,8 giây rồi mờ:
  lửa cháy sém + than + lửa nhỏ, băng mảng băng + vết rạn + gai, sét vết cháy ngoằn ngoèo + tia điện, gió vệt xoáy + lá,
  đất vết nứt + đá vụn bật lên, bóng tối vũng tím viền gợn + xúc tu, ánh sáng hai vòng + ký tự vàng; đòn thường: vết chém
  (Kiếm Sĩ, Đấu Sĩ), mũi tên cắm đất (Tiên Nữ), vết cháy nhỏ (Pháp Sư). Chí mạng: dấu to ×1,4. Kỹ năng quái theo hệ trúng
  mình: sóng + dấu dưới chân mình (bản đồ). Thời điểm trúng theo bảng `IMPACT` đã có.
- Màn trận: canvas `.stage canvas.bfx-ground` chèn đầu sân đấu (trên nền tối, dưới hình quái và chữ), chèn lại khi sân vẽ lại
  mỗi lượt; cỡ dấu theo chiều rộng sân (1/8, 30–72px) vì hình quái có khi chỉ 32px; nền sân tối nên dấu cộng sáng thêm một lớp
  màu hệ (`dark`). Dưới chân mình (hàng `.me`) chỉ vòng niệm chú / sóng trên canvas phủ. Bản đồ (⚡): `MapView.groundMark`
  lưu dấu theo tọa độ thế giới, vẽ sau ô đất trước nhân vật; Pháp Trường (`style: arena`) / Hỗn Chiến Thành dấu 5 giây.
  Tối đa 14 dấu. Tắt "Hiệu ứng động" / giảm chuyển động: không vẽ (như hiệu ứng trận).
- e2e `e2e/groundfx.mjs`: mặt đất sân có vẽ lúc trúng và còn dấu sau ~1,3 giây (6 kỹ năng 3 lớp), ⚡ bản đồ có dấu, bảng mẫu
  8 kiểu (ảnh).
- Sửa (người dùng báo): (1) trăng lặn khi còn đang đồ sát → kẹt. Nguyên nhân: đóng sự kiện / Rút bot về / quản trị đưa về
  Làng dịch chuyển người đang đồ sát (`Session.relocate`) chỉ xóa trận phía họ, `HacLong.Slay` vẫn giữ trận, đối thủ chờ mãi.
  Sửa: dịch chuyển giữa trận đồ sát / đấu trực tiếp thì báo `Slay.flee` (tính bỏ chạy, trận chốt như thường); đóng sự kiện
  không kéo bot đang đánh dở (bot đánh xong tự về Làng vì trăng đã lặn). (2) Trận bắt đầu lúc trăng mọc mà chốt sau khi trăng
  lặn từng tính luật thường (mất vàng, tên đỏ): trận ghi `blood` lúc bắt đầu, chốt theo luật sự kiện (không mất vàng, không
  tên đỏ, về Làng); sau khi trăng lặn không tính mạng / ngọc. (3) Trang Quản trị tự vẽ lại (danh sách online mỗi 5 giây,
  trạng thái sự kiện) trả ô đang nhập về số cũ: `render()` giữ các ô có id đã sửa / đang gõ (cả con trỏ) và trả lại sau khi
  vẽ, cho mọi ô nhập của game; lệnh đặt lại (quà top về mặc định, tắt lịch) thì lấy giá trị mới.

## Huyết Nguyệt: săn người, điểm, bàn thờ (2026-11-13)
- Người dùng thấy Hỗn Chiến Thành (sinh tồn, gục là loại) và Pháp Trường na ná nhau; chọn a + b + c cho Pháp Trường thành
  "săn người, tranh điểm nóng". Số ở `RULES.blood_moon.points / streak / altar`.
- **b. Điểm:** mỗi mạng `base` + `step` × (CS người gục − CS người hạ), chặn [`min`, `max`] (1 + 0,5/CS, 0,5–3). Xếp hạng và
  quà top theo điểm (bằng điểm: ai đạt trước); vẫn ghi số mạng; quà top cần ≥ `min_kills` mạng.
- **a. Huyết Sát:** hạ `streak.min` (3) người liên tiếp không gục → Huyết Sát: báo kênh thế giới, trên bản đồ cột sáng đỏ +
  chữ "🩸 HUYẾT SÁT" dưới / trên người đó (cả chính mình), dải 🩸 ghi tên. Ai hạ Huyết Sát: +`bounty_points` điểm, cơ hội
  ngọc × `bounty_drop_mult`; người gục chuỗi về 0.
- **c. Bàn thờ Huyết Ngọc:** các ô đi được quanh cột giữa sân (bán kính 1). Mỗi `every_s` (120) giây sáng `window_s` (40)
  giây (báo kênh thế giới; quản trị có nút 🔥 Thắp Bàn thờ). Mỗi giây: đúng một người rảnh tay (không đồ sát) đứng trên
  bàn thờ thì +1 giây (`altar_step/3`, hàm thuần), đủ `hold_s` (10) giây nhận 1 ngọc ngẫu nhiên vào túi (bot giữ: bàn thờ
  tắt, không ngọc); hai người trở lên: tạm dừng; người giữ rời / vào trận: đếm lại. Bản đồ: ô đỏ rực, cột sáng, vòng tiến
  độ và tên người giữ. Bot được gọi: không ai trong tầm thì kéo ra giữ bàn thờ.

## Thang vùng co giãn theo server (2026-11-13)
- Vấn đề (người dùng): server lâu năm, người chơi hầu hết quá chuyển sinh 10 thì chỉ còn Thiên Giới Hỗn Mang 5 hợp sức, 49
  bản đồ vùng chuyển sinh còn lại bỏ trống. Người dùng chọn "bản đồ tự điều chỉnh theo công thức của người chơi", cách 1:
  thang vùng co giãn theo phân bố chuyển sinh cả server, duyệt chi tiết (tính lại mỗi ngày, ±2 mỗi lần, đỡ đòn người tụt
  hậu, phân vị 10%…97%).
- `HacLong.RealmLadder` (số ở `RULES.realms.ladder`): mẫu = nhân vật chơi trong `sample_days` (7) ngày, cấp ≥ 40, không bot /
  quản trị / mod, mỗi tài khoản nhân vật nhiều chuyển sinh nhất. Vùng r: `k_hl(r) = max(r, CS ở phân vị percentiles[r−1],
  k_hl(r−1) + 1)`, mỗi lần đổi tối đa ±`max_step` (2) so với thang tự động lần trước, không dưới r; mẫu dưới `min_sample` (20)
  thì giữ. Tính lại mỗi ngày `recompute_at` (05:00 giờ Việt Nam); quản trị: Tính lại ngay, Đóng băng, Đặt tay từng vùng (đè lên
  thang tự động, bỏ đặt tay thì về thang tự động). Thang lưu ở dòng `admin_log` op `realm_ladder` mới nhất, đọc nhanh qua
  `:persistent_term`; đổi thang thì báo kênh thế giới và đẩy `realm_ladder` cho client.
- Quái: `RealmLadder.adjust/5` lúc vào trận (`World.spec_of`, cả quái xâm lăng / quái vàng ở vùng chuyển sinh) dời mức bản đồ
  `ke` (trường `rich` đã có) thêm `k_hl − r`; máu / thủ, công, kinh nghiệm theo đường cong hai đoạn (`curve/3`: tới 10 như
  `mult_per_realm` cũ, sau 10 dốc `hp_after` 0,025 / `atk_after` 0,0375 / `xp_after` 0,05); cấp hiện + 10 mỗi mức; rơi đồ, ngọc
  theo mức mới (ngọc ≤ `jewel_max` 25%); chúa tể như cũ × `boss_mult`. Thang gốc thì dữ liệu quái không đổi.
- Dốc sau 10 chỉnh bằng `scripts/realm_ladder/tune.exs` (SEARCH=1): người chơi sau 10 mạnh lên rất chậm (+10 điểm, +2% máu
  mỗi lần), đồ tối đa CS 10 → 30 đánh vùng cùng mức đều ~7 đòn thường, ~3% máu / đòn quái (lệch ≤ 5%). Nghĩa là thang chủ yếu
  kéo vùng thấp lên ngang mức người chơi (mọi vùng có nhóm hợp sức), không làm cuối game khó dần. `scripts/pvp/build.exs`:
  `Max.build(cls, rebirths: k)`.
- Người tụt hậu: điều kiện vào vùng vẫn theo mức gốc; người chuyển sinh thấp hơn mức bản đồ thì công quái chỉ tính tới CS + 
  `underdog_margin` (2), máu quái giữ.
- Không áp: sự kiện theo phòng, đồ sát, đấu trường. Client: tên bản đồ "Vùng chuyển sinh r · ≈ CS k", Chọn bản đồ ghi ≈ CS k,
  thẻ quản trị 🗺 Thang vùng chuyển sinh. Test `test/hac_long/realm_ladder_test.exs`, e2e `e2e/ladder.mjs`.

## Bot chuyển sinh quá 10, chọn vùng theo thang (2026-11-13)
- Người dùng: cho bot cày tới CS 20–25 (trước đây bot dừng ở CS 10), bot tự chọn bản đồ theo thang vùng co giãn.
- `RULES.bots.max_rebirths` (25): bot chuyển sinh tới trần này như người (quá 10: hạ lại chúa tể vùng cuối đủ số lần,
  tối đa `rebirth_per_day` lần / ngày; `rebirth_ready?` kiểm cả lượt trong ngày).
- `Brain.ladder_realm/2`: vùng cao nhất đã mở (chuyển sinh ≥ số vùng) có mức thang hiện tại ≤ CS + `bots.ladder_margin` (1).
  `realm_target/2` ở cấp tối đa: (1) cần hạ chúa tể → các bản đồ vùng đó; vùng đó đang tránh (gục nhiều, thang dời quá mạnh)
  thì luyện vùng hợp sức; (2) không chuyển sinh được lúc này (tới trần, hết lượt hôm nay) hoặc đã quá 10 → vùng hợp sức; vùng
  hợp sức đang tránh thì lùi vùng thấp hơn (không về bản đồ thường như trước).

## Bot ưu tiên rèn đồ, săn Hắc Long (2026-11-13, anh yêu cầu)
Trước đây bước rèn (`Brain.forge_job/2`) nằm sau chuyển sinh, câu cá, sự kiện, bán đồ, thú nuôi nên bot ít khi rèn; bot chỉ
săn Long Vương / Chim Lạc tình cờ (bot săn rồng 1/3, bot thả diều chỉ trong lượt ra đồi) và không bao giờ ghép Hắc Long.
- **Rèn trước**: `forge_job` chạy ngay sau mua bình / hồi máu, trước chuyển sinh và mọi sự kiện (có ngọc, dư vàng quá
  `gold_keep_per_level` × cấp là về Làng ép). Từ `bots.forge.chaos_from_rebirths` (5) lần chuyển sinh, bot nào cũng ép
  +10 / +11 ở Máy Hỗn Nguyên (vẫn cần dư `spare` viên mỗi loại ngọc); dưới mốc giữ luật bot liều như cũ.
- **Săn Hắc Long** (`RULES.bots.hac`): bot từ `min_rebirths` (1) lần chuyển sinh, chưa có Hắc Long / Hắc Long Chân Thân:
  - Long Vương nổi → ra Biển Long Vương thả trúng ô Ngài (như bot săn rồng); Chim Lạc lượn → ra Đồi Sáo Diều thả trúng ô
    chim (`Brain.bird_chasing?/2`), không chờ lượt ra hồ / ra đồi;
  - có Long Vương / Chim Lạc chưa cấp tối đa → dắt con đó thay con mạnh nhất (Long Vương trước, `Brain.hac_lead/1`), cho ăn
    khi vàng dư > `hac.feed_mult` (3) × giá (thú thường: `play.feed_mult` 20);
  - đủ hai con cấp tối đa → về Lão Hỗn Nguyên `hac_combine` (`Brain.hac_job/1`), xong dắt Hắc Long (bước chọn thú mạnh nhất).

## Cánh: bay lơ lửng, cánh ánh sáng (2026-11-14, anh duyệt đề xuất)
Cánh rồng ghép vào hình 32px trông xấu, che giáp / khiên. Nay không ghép hình cánh: `Doll.fly` (doll.js) vẽ trên bản đồ, mượt
ở độ phân giải màn hình, màu theo lớp (Kiếm Sĩ đỏ, Phù Thủy xanh, Tiên Nữ vàng, Đấu Sĩ tím):
- cấp 1: nhân vật bay lơ lửng (nhấp nhô 0–3 điểm ảnh) + vòng sáng dưới chân + vài hạt sáng bay lên;
- cấp 2: thêm đôi cánh ánh sáng trong suốt sau lưng, vỗ nhẹ;
- cấp 3: cánh to, sáng hơn, nhiều hạt sáng hơn.
Tắt hiệu ứng (giảm chuyển động) thì đứng yên, không hạt. Hình tĩnh 32px (hồ sơ, chọn nhân vật, màn trận): một khung cố
định (vòng chân, cấp 2+ cánh nhỏ). Bỏ ảnh `doll/wing/`, hạt cánh cũ ở `heroAura`.

## Bot chọn bãi theo sức thật (2026-11-14, anh duyệt mục A)
Quan sát 8 bot 10 phút: Phù Thủy CS 12 (công 790, thủ 114, 2.024 máu, đồ +0) chết 94 lần, còn 4 vàng — bot chọn vùng chuyển
sinh theo CS (thang vùng, ≈ vùng 10) chứ không theo sức; gục rải rác ở vùng 1–4 nên luật "3 lần ở một bản đồ" không bắt.
- `Brain.fit?/2`: với con quái mạnh nhất bản đồ vùng chuyển sinh (chỉ số sau thang vùng theo CS của bot), số đòn quái cần
  để hạ bot ≥ `bots.fit.margin` (3) × số đòn bot cần để hạ quái (đòn bot × `skill_mult` 1,5; công thức `Engine.damage` bỏ
  phần ngẫu nhiên). Bản đồ quá sức coi như đang tránh: dừng ở bản đồ trước, hết thì lùi vùng thấp hơn, tới bản đồ thường
  (chọn theo cấp như cũ) — bot cày vàng / đồ ở đó.
- Gục `play.avoid.deaths` lần trong `window_min` phút ở cùng một vùng (khác bản đồ cũng tính, khóa `realm:<số>`) thì tránh
  cả vùng `hours` giờ.
- Kèm sửa lỗi: bot cộng điểm mỗi lần tối đa 99 (vừa chuyển sinh bot gửi mãi lệnh 102 điểm bị từ chối, kẹt ở Làng).

## Bot chơi theo phiên (2026-11-14, anh duyệt mục B)
Bot trước online 24/24, gửi lệnh đều mỗi 0,4–1 giây. Nay (`RULES.bots.schedule`): mỗi phiên online 2–6 giờ rồi thoát hẳn 1–4
giờ (tắt tiến trình "tab" gắn vào Session như người đóng trình duyệt: biến khỏi bản đồ, danh sách online); chỉ thoát lúc
rảnh (không trận, không ở tháp / phòng sự kiện, không đồ sát, không bị gọi vào Huyết Nguyệt). Khởi động server thì 30 % bot
đang offline, vào lại sau một quãng ngẫu nhiên. Trong phiên mỗi 20–60 phút đứng treo 2–6 phút ở chỗ không có trận. Quản trị
gọi bot vào Huyết Nguyệt thì bot offline vào lại ngay (kiểm mỗi phút).

## Tiến Lên: bot dễ biết chặt 2 (2026-11-14, anh báo)
Bot "dễ" trước đây không bao giờ chặt (gặp 2 là bỏ lượt dù cầm tứ quý), trông như bot không biết luật. Nay tới lượt mà
trên bàn là 2 (hoặc bộ vừa chặt 2) và có bom (tứ quý, ba / bốn đôi thông hợp lệ) thì chặt bằng bom yếu nhất; còn lại vẫn
"dễ": đánh lá yếu nhất, không giữ bài, không chặt ngoài lượt. Bot "thường" như cũ (đã chặt).

## Tiến Lên: nút Đánh không ghi lý do (2026-11-14, anh báo)
Nút Đánh khi chưa đánh được trước đây đổi chữ thành lý do ("Hãy chọn lá bài", "Bộ bài không hợp lệ"…) nên trông như một nút
riêng, vô nghĩa. Nay nút luôn ghi "Đánh" (mờ khi chưa đánh được); lý do hiện thành dòng chữ nhỏ dưới các nút, chỉ khi đã
chọn bài mà bộ đó không đánh được.

## Hình nhân vật Dungeon Crawl đủ lớp (2026-11-14, anh duyệt bảng gán)
> Đã thay bằng "Hình nhân vật LPC" (2026-11-15): bỏ `doll.json`, `assets/doll/`, `scripts/doll_map.py`.

Hình nhân vật vẫn ghép lớp 32px từ bộ tile Dungeon Crawl Stone Soup (CC0) nhưng dùng đủ kho `player/` (bản Full +
Supplemental trên OpenGameArt) thay vì vài hình: anh chọn hướng này thay LPC (64px, CC-BY-SA, phải sửa cách vẽ bản đồ).
- Bảng gán ở `scripts/doll_map.py` → `priv/game_data/doll.json` (khóa `DOLL`, sinh ra, không sửa tay) và chép đúng 301
  hình dùng tới vào `priv/static/assets/doll/` (hình trùng tên mà khác ảnh đặt `…_dc`). Bản duyệt: artifact "Bảng gán
  hình nhân vật". Không đụng `items_mu.json` (sinh bằng `mix hac_long.items.build`).
- 54 bộ giáp: mỗi bộ gán mũ / giáp / quần / găng / giày; `Engine.look` lấy theo **món đang mặc ở từng ô** (bộ của món),
  mặc lẫn bộ thì hiện lẫn. Áo choàng không phải ô đồ: theo bộ của giáp đang mặc (bộ từ cấp 22). Mũ kín ẩn tóc (băng đô,
  lông vũ, vương miện: `open`). Thân, tóc, râu theo lớp (`classes`). 127 vũ khí, 25 khiên theo mã món; giáp cửa hàng cũ
  theo `basic_armor`; món không có trong bảng dùng `doll` cũ của món.
- `doll.js`: lớp (dưới lên trên) cánh, áo choàng, thân, giày, quần, giáp, găng, tóc, râu, mũ, vũ khí, khiên; quần, giày
  trống dùng mặc định. Hào quang đồ +7/+9/+11, đồ Thần giữ như cũ.
- **Cánh**: xem "Cánh: bay lơ lửng, cánh ánh sáng" (cánh rồng của bộ tile dùng thử rồi bỏ: anh thấy xấu).

## Thang vùng: tính cả bot (2026-11-14, anh yêu cầu)
Thẻ 🗺 Thang vùng chuyển sinh (Quản trị) có nút **🤖 Tính cả bot** (mặc định tắt, lưu cùng trạng thái thang trong `admin_log`
op `realm_ladder`). Bật: mẫu gồm cả nhân vật bot (mỗi bot một tài khoản; vẫn bỏ quản trị, vẫn cấp ≥ `min_level`, chơi
trong `sample_days` ngày) và chỉ cần `realms.ladder.min_sample_bots` (1) nhân vật thay vì `min_sample` (20) người thật;
bấm là tính lại ngay. Tắt: như cũ (chỉ người thật, đủ 20 người).

## Bot leo Tháp, đột phá, bộ kỹ năng (2026-11-14, anh báo: người gần max ⚡ luôn thắng bot)
Kiểm tra bot trên server: **mọi bot kỷ lục Tháp 0** (không có kỹ năng Tháp nào, người chơi tối đa có thêm 10 kỹ năng Tháp,
mang 5), **thông thạo kẹt cấp 4** (mốc 5 cần đột phá, bot không bao giờ đột phá; Kiếm Sĩ CS 18 dư 892 điểm, có 80 Ngọc Tâm
Linh), bộ kỹ năng để mặc định.
- **Leo Tháp**: `tower_job` trước đây đứng cuối `decide` (sau bán đồ, thú nuôi, câu cá lúc rảnh) nên tới lượt cũng không
  bao giờ đi. Nay ngay sau sự kiện. Lượt leo như cũ (`play.tower_every_min`, mỗi lượt một chặng 10 tầng).
- **Đột phá** (`Brain.skill_job/1`, ngay sau bước mặc đồ, không cần NPC): kỹ năng đang mang đủ điểm mà kẹt ở mốc đột phá
  thì đột phá — có Bí Kíp dùng Bí Kíp, không thì Ngọc Tâm Linh khi còn dư `forge.spare` viên.
- **Bộ kỹ năng**: khác `Brain.loadout/2` (giữ một kỹ năng hồi máu / hút máu, còn lại hệ số cao nhất; vd vừa mở kỹ năng
  Tháp) thì đổi (`skill_set`).
Chạy bot thật: đột phá ngay (Kiếm Sĩ CS 18 cấp 4 → 8 / 9, Phù Thủy CS 12 → 6 / 7); Phù Thủy vào Tháp, leo tầng 1 → 10, mở
kỹ năng Tháp đầu tiên. Lên đủ 100 tầng cần ~10 lượt (vài giờ chơi), như người.

## Hiệu ứng kỹ năng đối thủ ở đấu trường (2026-11-14, anh báo)
Đấu trường (đánh bản sao người chơi khác, `monster.pvp`, đối thủ máy `battle.mirror`): chiêu của đối thủ không có hiệu ứng
(chỉ rung "bị đánh"), không như đồ sát. Hai nguyên nhân:
- server: `Engine.mirror_strike` chép nhật ký của đối thủ máy sang trận mình chỉ lấy chữ, bỏ phần cấu trúc (`who`, `act`,
  `dmg`, `crit`…). Nay giữ, đổi sang góc nhìn của mình (`who` "foe", `name` tên đối thủ; `foe_parts/2`); nhật ký dễ đọc
  cũng hiện "X dùng Cầu Lửa ⚔ 388" như quái;
- client: `battleEvents` chỉ dựng chiêu đối thủ (hạt theo hệ bay về mình, vòng niệm chú, sóng + dấu dưới chân mình) khi
  đồ sát / đấu trực tiếp; nay cả đấu trường (`m.pvp`).
e2e `arenafx`.

## Đấu trực tiếp: giữ màn kết quả sau khi về chỗ cũ (2026-11-14)
Chốt trận đấu trực tiếp (`Slay.settle_duel`): `duel_end` đặt chỗ cũ, `Session.release` đổi bản đồ, rồi còn gọi
`Session.teleport` về chỗ cũ, mà `relocate` coi như bị gián đoạn trận nên xóa luôn màn kết quả của cả hai (người chơi
không kịp xem thắng / thua; test `slay_test` chập chờn vì chỉ đọc được trong khe vài mili giây). Nay chỉ dịch chuyển khi
chưa về đúng chỗ cũ (dự phòng lúc giữ quá giờ, lần nhả bị bỏ qua); test kiểm màn kết quả còn sau khi về chỗ cũ.

## Bot chỉ liều ép khi dư ngọc (2026-11-14, anh duyệt phương án a)
Chạy bot thật (Kiếm Sĩ CS 18, 60 Ngọc Ước Nguyện): bot cứ có ngọc là ép, tới +7 (50 %) hỏng về +0, ép lại, hỏng tiếp: hết 60
viên trong ~1 phút, món vẫn +1 / +2. Bot CS 12–18 trên server toàn đồ +0. Lên +9 từ +6 trung bình ~40 Ngọc Ước Nguyện.
- Bước có thể hỏng về +0 (+7 … +11, `fail` trong upgrade.json) bot chỉ thử khi còn dư `bots.forge.risk_reserve` (12)
  Ngọc Ước Nguyện ngoài số bước đó tốn (đủ ép lại từ +0 lên +6 hai lần), cùng điều kiện dư `spare` viên như cũ; +10 / +11
  vẫn chỉ bot liều / từ `chaos_from_rebirths`.
- Chưa đủ dư: giữ +6 (luôn thành công, mỗi cấp +8 % chỉ số gốc), ngọc dùng đưa các món khác lên +6.
- Luật ép cho người chơi không đổi (kiểu MU, B-13).

## Hiệu ứng đòn cuối trên bản đồ (2026-11-14, anh báo lỗi)
Nhân vật rất mạnh (CS 10, đồ, thú tối đa) ⚡ đánh trên bản đồ: hiệu ứng đòn cuối tới sau khi đối phương đã biến mất, hoặc
không có hiệu ứng khi đối phương bị hạ ngay. Nguyên nhân và cách sửa (chỉ là hình, server không đổi):
- **Bản đồ xóa đối phương trước khi kết quả đòn tới** (gói bản đồ đến trước gói trận): hình gục (`mobFx` 'die') tính lúc bắt
  đầu mờ ngay khi quái biến mất, lúc đó đòn chưa xếp lịch. Nay tính lại mỗi khung theo `BattleFx.hitUntil()` (tối đa 2,5
  giây kể từ lúc biến mất), hình giữ đứng tới lúc đòn cuối trúng; trong lúc đó vị trí vẫn ghi vào `mpos` nên đòn, số sát
  thương bám đúng chỗ.
- **Người bị hạ biến mất ngay** (server đưa về Làng): trước không có hình gục cho người. Nay người mình vừa đánh
  (`lastFoe`) biến khỏi bản đồ thì giữ hình (hình nhân vật) rồi mờ như quái.
- **Hạ ngay lần trả đầu tiên**: `quickTrack` chỉ dựng hiệu ứng khi đã thấy trận ở lần vẽ trước. Nay lần đầu thấy trận
  dựng từ tối đa `FRESH_MAX` (6) dòng nhật ký cuối, có số sát thương; trận vừa xử lý (`quickSeen`, 5 giây) thì nối tiếp,
  không phát lại.
- **Mỗi đòn / lần gục phát hai lần**: đường "server đẩy trạng thái trận" (dành cho màn trận) cũng chạy khi đánh ⚡ trên bản
  đồ, phát thêm một lần không bám chỗ. Nay bỏ qua khi là trận trên bản đồ.
- Vị trí dự phòng của con đang đánh (`fightSpots`) gắn theo mã con đó: sang con khác không bay về chỗ con cũ.
e2e `mapkill`: CS 10, chỉ số rất cao hạ quái rừng một đòn (3 con) và đồ sát người cấp 20; code cũ trượt 4 kiểm tra.
- **Trận dài mất hiệu ứng** (2026-11-14, anh báo: đồ sát nhanh hai người ngang nhau): nhật ký server chỉ giữ 60 dòng; dòng
  mới tính theo số dòng nên nhật ký đầy là số dòng đứng yên, mọi lượt sau không có hiệu ứng. Nay tìm vị trí 3 dòng cuối
  của lần trước trong nhật ký mới (`freshLines`, ui.js; cả màn trận thường). e2e `slaylong` (code cũ: 0 hiệu ứng sau khi đầy).

## Bot ép món dự bị, để dành ngọc ghép cánh (2026-11-14, anh duyệt)
Trước đây bot chỉ ép món **đang mặc** và chỉ thay đồ khi món mới hơn kể cả cấp ép. +11 cộng 180 % chỉ số gốc nên món cũ
+11 (≈ 2,8 × gốc) gần như không bao giờ bị thay; món mới tốt hơn nằm trong túi mãi, không ép, làm đầy túi. Cánh: bước ép
đi trước bước ghép nên Ngọc Ước Nguyện / Tâm Linh bị đổ vào ép cánh cũ lên +10 / +11, ghép xong cánh mới về +0.
- **Món dự bị** (`Brain.spares/1`): món trong túi mặc được, chưa khóa, chỉ số gốc ≥ (1 + `bots.forge.spare_better` 0,3) ×
  món đang mặc ở ô đó nhưng chưa hơn kể cả cấp ép; vũ khí cùng kiểu 1 tay / 2 tay với vũ khí đang cầm; nhẫn so với ô nhẫn
  yếu hơn. Mỗi ô lấy món mạnh nhất kể cả cấp ép (chạy bot thật: rơi món gốc nhỉnh hơn thì bot bỏ món đang ép +2 dở, ép lại từ +0).
- **Ép món dự bị trước** (`spare_job/3`, trong `forge_job/2` trước bước ép món đang mặc): cùng luật ép như món đang mặc
  (Thợ Rèn +1…+9, dư `spare` viên khi bước có thể hỏng; +10 / +11 ở Máy Hỗn Nguyên chỉ bot liều / từ
  `chaos_from_rebirths`). Ô có món dự bị thì không ép món đang mặc. Món dự bị hơn món đang mặc kể cả cấp ép thì bước mặc
  đồ thay ngay.
- **Để dành ngọc ghép cánh**: cánh đang mặc đã đủ `min_up` để ghép bậc kế (cánh 1 → 2: +5, cánh 2 → 3: +9) thì thôi ép;
  cánh bậc cuối (cánh 3) ép tiếp tới +11.
- **Dọn túi** (`sell_job/1`): món dự bị kém hơn món dự bị tốt nhất cùng ô là đồ thừa; đồ đã ép mà chỉ số gốc lẫn sức kể cả
  cấp ép đều kém món đang mặc (đồ cũ vừa thay) cũng bán. Chưa có cánh: món làm cánh đầu tiên ưu tiên món không phải dự bị.

## Quái vùng chuyển sinh: bớt máu, đánh đau hơn (2026-11-13, anh duyệt phương án B)
Đo bằng nhân vật chơi thật (`HacLong.Game.Journey`, 4 lớp) đánh vùng cùng số chuyển sinh: số đòn để hạ tăng 6,7 → 16,2 (vùng 1 →
10) mà mỗi đòn quái chỉ mất ~14% máu ở mọi vùng (quái ×k ở Quảng Trường: ~26–30%) — máu tăng 40% / vùng, công chỉ 15%.
Theo công thức ×k của tháp / sự kiện (máu 0,28, công 0,2), đánh đau hơn chút vì quái vùng gốc yếu hơn:
- `RULES.realms.mult_per_realm` 0.4 → **0.28**, `atk_mult_per_realm` 0.15 → **0.25** (chạy lại `scripts/gen_realms.py`; bản đồ
  không đổi, chỉ `realms.json`). Vùng 10: máu ×3,8 (trước ×5), công ×3,5 (trước ×2,5); chúa tể vẫn × `boss_mult`.
- Thang vùng sau mức 10: dò lại bằng `scripts/realm_ladder/tune.exs` (SEARCH=1) → `ladder.atk_after` 0.0375 → **0.05**
  (`hp_after` giữ 0.025). Đồ tối đa CS 10 → 30: ~5,2 đòn thường, ~4,9% máu / đòn quái (trước ~7 đòn, ~3%), lệch ≤ 1%.
- Đo lại bằng nhân vật chơi thật (vùng 1 / 3 / 5 / 7 / 10): quái thường 5,6 / 7,6 / 7,8 / 9,8 / 11,4 đòn, mỗi đòn quái mất
  16,0 / 17,8 / 18,4 / 18,5 / 17,7% máu (trước 6,7 → 16,2 đòn, ~14%); chúa tể 9,7 → 23,3 đòn, 29–35% máu / đòn.
- **Chúa tể** (2026-11-14, anh cho tự chỉnh): công × `boss_mult` 1,8 làm chúa tể khó hẳn (`scripts/pvp/lords.exs`, đồ theo hồ sơ
  mốc: Phù Thủy thắng vùng 7 / 9 từ 95% còn 55% / 45%). Thêm `RULES.realms.lord_atk_mult` **1.5** (công chúa tể; máu, thủ, kinh
  nghiệm vẫn × `boss_mult`), cả `gen_realms.py` và `RealmLadder.adjust/5`. Tỉ lệ thắng (dk / dw / elf / mg), trước → nay:
  vùng 1 80/70/75/90 → 95/80/90/90; vùng 3 80/30/90/85 → 85/45/95/90; vùng 5 100 → 100; vùng 7 100/95/100/85 → 100/85/100/90;
  vùng 9 95/95/100/100 → 100/80/100/85. Trận ngắn hơn (vùng 9: 9–12 lượt → 5–7).

## Thạch Long Ẩn: sửa lỗi đánh như quái thường, mạnh lên; quái thường đổi tên (2026-11-14, anh duyệt "đổi tên quái thường, trùm làm B")
- **Lỗi:** chạm trùm đêm trên bản đồ, `MapServer.public/1` bỏ mất cờ `night_boss` nên trận dựng Thạch Long Ẩn như quái thường
  (không máu ×2,4 / công ×1,15 / thủ ×1,2 của trùm), chỉ còn phần mạnh theo chuyển sinh. Anh thấy ở CS 10: máu 14.022, công 1.278,
  thủ 494 thay vì 33.653 / 1.470 / 593. Nay giữ cờ; test `secret_test` bước vào trùm và kiểm chỉ số.
- **Quái thường trong động** `vn_thach_long` (cấp 44) trùng tên trùm, đổi tên "Thạch Long Non" (chỉ số không đổi).
- **Trùm đêm** `vn_thach_long_than`: cấp 46 ×1,4 → cấp 54 ×2,0 (phương án B). Ở CS 10: máu 60.621, công 2.454, thủ 996
  (Kundun 116.793 / 1.956 / 760, Hiệp Sĩ Máu 78.630 / 1.677 / 650). Thưởng không đổi.
- Đo bằng trận thật (bot tự đánh, `Brain.fight`), 16 nhân vật CS 10 máu 4.650–6.905 × 3 trận: thắng 100% mọi trùm; Thạch Long Ẩn
  mới ~3 lượt (cũ ~2), Hiệp Sĩ Máu ~4, Kundun ~5 — kỹ năng Tháp ở CS 10 gây 12–31 nghìn mỗi đòn nên mọi trùm sự kiện đều chết nhanh.
  Ước tính "số lượt" ban đầu (đòn thường × 1,5) sai lệch; cân bằng trùm sự kiện so với kỹ năng CS 10 là việc riêng, chưa làm.

## Cân bằng trùm sự kiện theo trận thật (2026-11-14, anh chọn "Thạch Long theo cuối game")
- **Cách đo** (`scripts/balance/event_bosses.exs`): nhân vật chơi thật từ `Journey` (`tmp/journey_tiers`, 4 lớp × 3 seed, mốc
  CS 0–10) và nhân vật cuối game CS 10 (tháp 100, đồ ép cao, giống nhân vật anh; `tmp/endgame_cs10.bin` xuất từ DB dev), đánh
  một mình từng trùm dựng bằng đúng hàm của game; bot tự đánh, uống bình khi máu dưới 50%.
- **Phát hiện:** người vừa CS 10 và nhân vật cuối game chênh ~14 lần sát thương mỗi lượt (cánh +70%, chí mạng 67%, công ×1,7,
  kỹ năng tháp 100). Với người thường trùm sự kiện đã khó (Kundun 19–81%, Hiệp Sĩ Máu ~97% nhưng ~50 lượt); cuối game hạ mọi
  trùm trong 2–5 lượt.
- **Trùm Quảng Trường Quỷ** lệch hẳn: người thường thắng 0–22% ở mọi mốc. `devil_square.boss_mult` 1,4 → 1,0, `boss_hp` 3 → 4:
  thắng 78–97%, 20–32 lượt.

## Cánh nhân vật nam sẫm màu (2026-11-14, anh yêu cầu)
- Kiếm Sĩ, Phù Thủy, Đấu Sĩ (nhân vật nam): cánh cấp 2–3 thân sẫm gần đặc (đỏ sẫm / xanh đêm / tím than, đầu cánh ngả màu
  lớp), viền phát sáng màu lớp, gân cánh tối (`DARK` trong `doll.js`). Tiên Nữ giữ cánh ánh sáng trong suốt. Vòng chân, hạt sáng
  không đổi.

## Trùm Thức Tỉnh theo sức người đánh (2026-11-14, anh duyệt "như em đề xuất")
- Lý do: nhân vật cuối game gây sát thương ~14 lần người vừa CS 10; chỉ tăng trùm theo chuyển sinh thì hoặc cuối game hạ
  trong 3 lượt, hoặc người thường cần ~39 người mới hạ được.
- `HacLong.Game.Awaken`: lúc vào trận (sau khi nhân theo chuyển sinh) ước tính số lượt người đánh cần để hạ bản thường
  (kỹ năng mạnh nhất đang mang × thông thạo × cánh × sát thương kỹ năng × kỳ vọng chí mạng, trừ thủ như `Engine.damage/4`).
  ≤ `RULES.awaken.trigger_turns` (6) thì gặp bản **Thức Tỉnh**: tên thêm " Thức Tỉnh", máu ×3, thủ ×2, công ×3,2, kinh nghiệm / vàng ×2,
  hạ được thêm 2 Ngọc Ước Nguyện + 1 Ngọc Tâm Linh (ngoài thưởng thường). Một dòng nhật ký báo trùm thức tỉnh.
- Ước tính tách rõ hai nhóm: người chơi Journey cần 9,9–37,5 lượt ở mọi mốc CS; nhân vật cuối game CS 10 cần 2,3–2,8 lượt.
- Bật cho trùm đêm Thạch Long Ẩn (`bosses.secret`). Đo trận thật: cuối game CS 10 thắng ~79%, ~16 lượt, ~4 bình
  (trước 100%, 3 lượt, 0 bình); người thường không đổi.
- (2026-11-14, anh: "đó là cái đặc biệt của kẻ mạnh, không đổi; cho máu quái, phòng thủ tăng lên cho phù hợp") Bật thêm cho
  trùm phòng sự kiện: trùm Quảng Trường Quỷ (quái `elite`), Hiệp Sĩ Máu, Kundun (`bosses.ds / bc / kal`, cùng mức, không thêm vật
  phẩm; kinh nghiệm / vàng trận ×2). Thêm thủ ×2 (máu ×3, công ×3,2 giữ). Sức đánh người mạnh không bị giảm.
  - **Máu chung** (phòng sự kiện `EventRoom`, tổ đội `Party`): máu gốc do người chạm đầu đặt; mỗi người mạnh vào trận cộng thêm
    phần Thức Tỉnh của mình (máu gốc × 2) **một lần** (`Awaken.shared_max/4`); mọi người thấy cùng máu tối đa (tin
    `shared_hp` / `room_hp` mang thêm máu tối đa). Trước đây Thạch Long Ẩn đánh chung tổ đội bị lệch (máu chung theo người mở).
  - **Công, thủ, tên "Thức Tỉnh", dòng nhật ký** chỉ trong trận của người mạnh; người thường bị trùm đánh như cũ.
  - Đo trận thật (một mình, cuối game CS 10): Thạch Long Ẩn 77% / 17 lượt / 4 bình; trùm Quảng Trường Quỷ 88% / 9 / 2;
    Hiệp Sĩ Máu 100% / 15 / 2; Kundun 100% / 24 / 6 (trước 2 / 4 / 5 lượt). Người thường (Journey CS 0–10) không đổi.

## Mô phỏng trùm sự kiện nhiều người (2026-11-15, anh yêu cầu "test tất cả trường hợp")
- `HacLong.Game.EventSim`: nhiều người cùng đánh một trùm như server — trận riêng mỗi người (bản trùm của mình, Thức
  Tỉnh nếu đủ mạnh), một thanh máu chung (`Awaken.shared_max/4`), mỗi vòng mỗi người một lệnh (`Brain.fight/2`, uống bình
  dưới 50% máu), gục thì ra; có vào trễ. Một vòng ≈ 0,6 giây với ⚡, ~1,5 giây bấm tay.
- Nhân vật: `yếu` = vừa đạt mốc (`Max.tier(cls, k, max: false)`, hồ sơ chơi thật), `khá` = cày thêm (+7, 2 dòng, 2
  Excellent, cánh 2 +7, tháp +30, May mắn), `mạnh` = đồ tối đa ở mốc đó (`Max.build(cls, rebirths: k)`); lớp xoay vòng.
- Đội hình (`scripts/balance/event_cases.exs`): 1–3 yếu, 1/3 khá, 1–3 mạnh, mạnh + yếu (hai thứ tự), mạnh + 2 yếu,
  mạnh + khá + yếu, 2 yếu + mạnh vào vòng 5; phòng (Quảng Trường Quỷ, Lâu Đài Máu) thêm 6 yếu, mạnh + 5 yếu, 3 mạnh +
  3 yếu. Tổ đội (Thạch Long Ẩn, Kalima) tối đa 3 người.
- 8 tiêu chí "hấp dẫn" (`EventCases.violations/1`): không chết dưới 6 vòng; không quá 60 vòng; người mạnh có thử thách
  (Thức Tỉnh, ≥ 8 vòng, có uống bình); tổ 3 người thường có đường thắng; không "vách đá" ở ngưỡng Thức Tỉnh; thêm người
  không tệ đi; xen kẽ công bằng (người yếu góp ≥ 3%, gục ≤ 50%); thứ tự vào không đổi kết quả nhiều.
- Chạy: `mix run --no-start scripts/balance/event_sim.exs` (báo cáo, ~40 giây, tmp/event_sim/report.md);
  `mix test --only balance test/balance/event_boss_balance_test.exs` (kiểm tiêu chí). Test nhanh cơ chế:
  `test/hac_long/game/event_sim_test.exs` (chạy cùng `mix test`).
- Lần chạy đầu (N = 12): 103 tiêu chí không đạt (vách đá Thức Tỉnh ở người "khá", nhóm đông hạ trùm quá nhanh, người
  mạnh ở CS thấp vẫn hạ trong 3–6 vòng) → sửa ở mục dưới, nay đạt hết.
- So sánh tương đối giữa hai đội hình chỉ tính khi chênh quá 15% (20 trận mỗi ô: sai số tỉ lệ thắng ~±11%; với 12 trận
  test đỏ ngẫu nhiên). Tiêu chí 7: người yếu gục ≤ 50%, hoặc không nhiều hơn tổ toàn người yếu cùng cỡ quá 15% (Thạch Long
  Ẩn CS 10 vốn làm người yếu gục 85% khi đánh một mình).

## Thức Tỉnh theo mức chênh, máu chung theo số người (2026-11-15, anh duyệt "làm cả hai")
- Thay hệ số cố định (máu ×3, thủ ×2, công ×3,2 khi ước tính ≤ 6 lượt) bằng mức chênh (`HacLong.Game.Awaken`,
  `RULES.awaken` version 2):
  - **Máu:** trùm luôn chịu được ít nhất `min_turns` (9) lượt ước tính của người đánh: hệ số = 9 / số lượt ước tính, trong
    [1, `hp_cap` 30]. Người cần ≥ 9 lượt gặp bản thường; vừa dưới thì nhích nhẹ (hết "vách đá"); càng mạnh càng trâu, nên
    người mạnh ở CS 0 cũng có thử thách như ở CS 10.
  - **Mức thức tỉnh** w = 1 − lượt / 9: công nhích về mức hạ người đó trong `die_turns` (3) lượt ước tính, nhưng đòn lớn
    nhất (chiêu đặc biệt hoặc chí mạng) không quá `burst` × máu tối đa người đó (0,5; Hiệp Sĩ Máu / Kundun không có chiêu
    đặc biệt nên 0,65) — không bị hạ một phát. Thủ × (1 + w), thưởng kinh nghiệm / vàng × (1 + w).
  - **Máu chung** (`Awaken.join/3`, phòng sự kiện và tổ đội): người vào đầu đặt máu (máu gốc + phần thức tỉnh); mỗi người
    vào sau cộng `per_player` × máu gốc (0,35; Thạch Long Ẩn 0,2 vì người yếu gục nhanh) + phần thức tỉnh; mỗi người một
    lần. Tin `shared_hp` / `room_hp` mang máu tối đa mới.
- Trùm Quảng Trường Quỷ ×0,9, máu ×4,5 (trước ×1,0 / ×4): phòng CS 0–1 dùng mốc 1 nên người CS 0 gặp trùm như CS 1,
  tổ 3 người yếu CS 0 thua hết.
- Kết quả (`mix run --no-start scripts/balance/event_sim.exs`, 20 trận mỗi ô): người mạnh một mình ~10–13 vòng ở mọi sự
  kiện và mọi mốc CS, thắng ~100%, dùng 1–2 bình; người "khá" không còn kém người yếu; nhóm đông ≥ 6 vòng; đạt cả 8 tiêu chí.

## Quản trị: cập nhật online không làm mất form đang nhập (2026-11-15, anh báo)
- Lỗi: thẻ "Đang online" tự cập nhật mỗi 5 giây bằng `render()` cả trang; cơ chế giữ ô nhập khi vẽ lại (`keepInputs`)
  chỉ áp cho ô có `id`, mà phần lớn ô quản trị (ô chọn, ô tick, ô số trong Dựng tối đa, Chỉnh nhân vật…) chỉ có `name`
  → về mặc định.
- Nay: cập nhật online chỉ thay đúng thẻ `#adm-online` (`viewAdmOnline`); ở trang Quản trị, mọi lần vẽ lại giữ cả ô chỉ
  có `name` / không tên (khóa = phần tử cha gần nhất có id + name + thứ tự). Màn khác giữ như cũ (chỉ ô có id).
- e2e `adminkeep`: chỉnh dở ô chọn / ô số / ô tick không id và ô chữ, người mới vào game (danh sách online đổi) + một lần vẽ
  lại cả trang → giữ nguyên (mã cũ: 3 ô bị trả về mặc định).

## Pháp Trường: Bàn thờ không đếm lại khi người giữ vào trận đồ sát (2026-11-15, anh báo)
- Trước: người đang đồ sát bị loại khỏi danh sách đứng trên Bàn thờ → người giữ vừa vào trận là coi như rời, đếm lại từ 0.
- Nay (`BloodMoon.altar_step/4`, thêm `busy` = người đang đồ sát mà vẫn đứng trên ô Bàn thờ): người giữ vào trận đồ sát
  trên Bàn thờ thì đồng hồ tạm dừng, đánh xong còn đứng đó thì đếm tiếp. Người khác lên trong lúc đó tính như hai người
  (tạm dừng, không cướp lượt). Rời khỏi ô Bàn thờ thì vẫn đếm lại. Người khác đang đánh trên Bàn thờ không giữ chỗ cho ai.

## Bản đồ mượt khi đông người (2026-11-15, anh báo "giật giật kể cả khi tắt hiện người khác")
- Đo (Playwright, 40 người giả đi lại ở Làng, nhân vật đi qua lại, CPU chậm ×4 như điện thoại):
  trước ~7 fps (cả "tắt" lẫn "tất cả"); bản đồ vẽ ~132 lần / giây ở màn 60 Hz = ~2,2 lần / khung — mỗi ảnh bản đồ từ server
  (tới 20 lần / giây, mỗi khi ai bước một ô) vẽ ngay, hoạt ảnh đi vẽ mỗi khung, vòng hiệu ứng vẽ ~30 lần / giây, chồng nhau.
  Tắt hiện người khác không đỡ vì ảnh bản đồ vẫn tới và mỗi lần vẫn vẽ lại.
- Sửa (`map.js`, chỉ phía trình duyệt): mọi nơi gọi `draw()` chỉ đánh dấu cần vẽ, vẽ một lần ở khung kế tiếp
  (requestAnimationFrame), tối đa ~60 lần / giây kể cả màn 90–120 Hz; canvas tối đa 2× điểm ảnh (màn 3× tô bớt ~2,25 lần);
  cài đặt (hiệu ứng, người khác, tên quái, thu nhỏ…) đọc qua bộ nhớ đệm 0,5 giây thay vì localStorage + matchMedia mỗi
  khung (`setPref` báo bản đồ đọc lại ngay); `ui.js` chỉ thay HTML HUD / thanh tên bản đồ khi khác lần trước.
- Sau: 60 lần vẽ / giây; CPU ×4: ~40 fps có 40 người (không người: ~44 fps). `MapView.stats()` (số lần vẽ, ms). e2e
  `mapperf`: đi lại ở cả "tắt" và "tất cả" thì số lần vẽ ≤ số khung và vẫn vẽ đều.

## Tổ đội trên bản đồ gọn một hàng (2026-11-15, anh yêu cầu "gom lại 1 hàng như Pháp Trường, nút nhỏ để rời / xem thành viên")
- Trước: thẻ "Tổ đội (n/3)" dưới thanh 🤖 ⚡, mỗi thành viên một dòng + thanh máu + dòng hướng dẫn → chiếm ~1/4 màn điện
  thoại, bản đồ (vừa khít phần còn lại) nhỏ đi.
- Nay: một hàng `👥 n/max`, mỗi thành viên một ô (★ đội trưởng, tên cắt gọn, vạch máu 3px; ô của mình viền vàng), nút
  👁 (xem thành viên) và 🚪 (rời). 👁 mở bảng nổi ngay trên hàng, đè lên bản đồ (không đẩy bố cục): tên, cấp, bản đồ, thanh
  máu, "Mời ra" (đội trưởng), dòng hướng dẫn; bấm lại thì đóng.
- e2e `partybar` (điện thoại 412×915): hàng ≤ 48px, bản đồ không nhỏ đi quá 48px, bảng nổi không đổi chiều cao bản đồ, 🚪 rời.

## Hình nhân vật LPC (2026-11-15, anh duyệt bản xem thử, chọn 75%; sau đó thấy hơi to → 65%)
Hình nhân vật đổi từ ô 32px Dungeon Crawl sang **Universal LPC Spritesheet** (khung 64px, có hoạt ảnh đi 4 hướng, chém,
đâm, bắn). Anh xem bản thử, chọn vẽ 75% (48px); chơi thử thấy hơi to nên nay vẽ **65%** (42px, `HERO` trong `map.js`,
chân ở đáy ô).
- Bảng gán ở `scripts/lpc/mapping.py` (lớp, 54 bộ, 127 vũ khí, 25 khiên, giáp cửa hàng cũ, bộ đặc trưng, 17 NPC);
  `scripts/lpc/build.py <kho LPC>` đọc dữ liệu kho LPC (chỉ json / png / csv, không chạy mã của kho), đổi màu theo bảng
  màu, xuất mỗi mảnh thành một tấm PNG (các hoạt ảnh xếp dọc, 4 hướng) vào `priv/static/assets/lpc/` (~4 MB, 663 tấm)
  + `parts.json` (lớp, z, vị trí hoạt ảnh), và `priv/game_data/lpc.json` (khóa `LPC`, sinh ra, không sửa tay) cho server.
  `scripts/lpc/preview.py` vẽ ảnh duyệt (bộ đồ, vũ khí, khiên, NPC).
- `Engine.look`: thân, đầu, tóc, râu theo lớp (Kiếm Sĩ tóc nâu, Phù Thủy già tóc + râu trắng, Tiên Nữ thân nữ tai nhọn tóc
  vàng, Đấu Sĩ da ngăm đầu đinh đỏ); mũ / giáp (+ giáp vai) / quần / găng / giày theo bộ của món ở từng ô, ô trống mặc đồ
  lót của lớp; áo choàng theo bộ của giáp; mũ kín ẩn tóc (`open`: mũ hở); vũ khí, khiên theo mã món (thân nam / nữ) và
  `attack` (kiểu ra đòn theo loại vũ khí: kiếm, rìu, chùy chém; giáo, kiếm mảnh, nỏ, gậy phép đâm; cung bắn). Gậy phép
  của LPC không có khung niệm phép (gậy đứng yên khi tay giơ) nên Phù Thủy ra đòn đâm gậy; hiệu ứng phép theo nguyên tố vẫn có. Găng
  của bộ áo choàng (Phù Thủy, Tiên Nữ) không vẽ (tay trần). Trường `doll` cũ trong dữ liệu món không còn dùng.
- Bản đồ (`map.js`): quay theo hướng đi, bước chân khi đi, ra đòn đúng kiểu vũ khí khi ⚡ đánh (theo nhịp hiệu ứng trận,
  cả đòn hạ một phát) và khi người khác đánh quái (máu quái tụt). Đồ sát: mình và đối thủ đều quay về phía nhau và vung
  đòn theo từng dòng nhật ký trận (`heroSwing` / `foeSwing`); người đứng xem thấy hai bên vung khi % máu đồ sát tụt. NPC người vẽ bằng LPC đứng nhìn xuống, cả ở bảng NPC khi bấm vào; hai người dân đi dạo ở Làng (Thợ Mộc, Thợ Săn)
  đi đúng hướng, có bước chân (bảng tin, rương
  giữ hình cũ). Hình tĩnh (hồ sơ, Quanh đây, chọn nhân vật, màn trận, VS): khung nhìn xuống cắt sát 48×48.
- **Cài đặt** (máy này): "Hình nhân vật theo đồ đang mặc" (`hl-doll-gear`; tắt: mọi người hiện bộ đặc trưng cuối game
  của lớp: Vinh Quang, Đại Linh Hồn, Thần Thánh, Cuồng Phong, cầm vũ khí đặc trưng) và "Nhân vật chuyển động"
  (`hl-doll-anim`; tắt: đứng yên nhìn xuống). Cánh, thú, hào quang giữ nguyên.
- Ảnh lớp tải hỏng: tải lại 1 / 3 / 8 s, hỏng hẳn thì bỏ lớp đó; các lớp tải song song.
- Hiệu năng (anh báo đi ở Làng bị giật): vẽ 8–12 lớp mỗi nhân vật / NPC mỗi khung chiếm ~3/4 thời gian vẽ bản đồ ở Làng
  (CPU chậm ×4: 20 ms / lần vẽ). `doll.js` ghép sẵn mỗi khung (khóa: mảnh, hoạt ảnh, hướng, khung, cỡ, độ nét canvas)
  thành một tấm, giữ 400 tấm gần nhất; look cùng đối tượng thì khỏi ghép khóa lại. Còn ~7–9 ms / lần vẽ (e2e `mapperf`).
- Giấy phép: ảnh LPC theo OGA-BY / CC-BY-SA / GPL (tùy file), ghi công từng nhóm file ở `priv/static/assets/lpc/CREDITS.txt`
  (sinh từ `CREDITS.csv` của kho LPC); ảnh đã đổi màu / cắt vẫn theo giấy phép gốc (CC-BY-SA: chia sẻ tương tự).
- Test `doll_test.exs` (mọi mảnh trong bảng có ảnh, mọi món có hình, mặc đủ bộ, mũ kín / hở, đồ lót); e2e `lpc.mjs`.

## Đi bộ đi trước ở máy (2026-11-15, anh báo đi vẫn giật)
Đo: khung hình bản đồ đã nhẹ (xem "Hình nhân vật LPC"), cái giật còn lại là **nhịp bước**: mỗi bước chờ server trả lời
rồi mới đi bước sau, hoạt ảnh một bước 130 ms nhưng một bước thật = độ trễ mạng + xử lý trả lời (~11 KB trạng thái) →
mạng trễ 150 ms thì bước 160–270 ms, nhân vật đi – khựng – đi.
- `walkTo` (ui.js): nhân vật đi đều nhịp `WALK_MS` = 140 ms ở máy (ô kế tiếp theo bản đồ), gửi lệnh `move` ngay không
  chờ, tối đa `WALK_AHEAD` = 2 lệnh chưa có trả lời; hoạt ảnh bước `DUR.me` = 140 ms khớp nhịp. Không đổi giao thức:
  server vẫn nhận từng lệnh `move`, vẫn giới hạn tốc độ (`@step_ms` 90) và quyết định mọi thứ.
- Trả lời về: còn lệnh chưa trả lời và server ở đúng ô máy đã tính thì giữ chỗ đi trước; bị từ chối, gặp quái / NPC / cổng
  / hội thoại trùm, hay server đặt chỗ khác thì dừng ngay, lấy đúng chỗ server. Trả lời của lệnh gửi sau khi đã dừng (vd
  vừa vào trận) chỉ lấy trạng thái, không báo lỗi. Trạng thái server đẩy về bị bỏ qua khi còn lệnh đi chưa trả lời.
- Tốc độ đi gần như cũ (trước ~135 ms / bước khi mạng nhanh).
- e2e `walksmooth`: giả lập mạng trễ 75–225 ms, khoảng cách giữa hai bước p90 ≤ 180 ms (code cũ: 236 ms); đi xong chỗ máy
  = chỗ server; vào NPC, vào quái như cũ.

## Gộp bản đồ phụ: 2 bản mỗi nhóm (2026-11-15, anh duyệt)
Anh thấy bản đồ rải rác quá nhiều, cấp sát nhau (bản đồ phụ: 10 nhóm × 5 bản, mỗi bản hơn bản trước 1 cấp). Bước 1 của kế
hoạch gom bản đồ (bước 2: quái co giãn theo chuyển sinh người đánh; bước 3: bỏ bản đồ chuyển sinh, giữ 10 bản đẹp cấp 45–50,
chúa tể vào phòng trùm vùng chính — làm sau, mỗi bước anh duyệt).
- `scripts/gen_side_maps.py`: mỗi nhóm 2 bản, cỡ giữ 24×16. Nhóm g có 7 loài cấp b..b+6 (b = 5g + 1): bản 1 (mã `side_b`,
  bố cục như bản 1 cũ) 4 loài cấp b..b+3, bản 2 (mã `side_{b+4}`, bố cục như bản 5 cũ) 4 loài cấp b+3..b+6; mỗi loài 3 con
  (12 quái mỗi bản, bằng mật độ cũ). Không bỏ loài nào; cấp 1..52 đều có quái đúng cấp ở bản đồ phụ.
- 30 mã cũ bỏ ghi ở `side.json` `SIDE_MAP_MOVED` (bản 2, 3 cũ → bản 1; bản 4 cũ → bản 2), `Data.map_moved/1`: vị trí lưu ở
  mã cũ về điểm vào bản đồ mới (`World.valid_pos/1`), danh sách đã ghé đổi sang mã mới (`Characters`).
- Bot chọn bản đồ luyện có quái cao nhất ≤ cấp mình + 2 (trước + 1; bản đồ gộp có 4 mức cấp).
- Bản đồ phụ: 50 → 20; tổng bản đồ đánh quái ~125 → ~95 (chưa tính bước 3).
- Test `world_test` (20 bản, cấp nối liền 1..52, cổng hai chiều, mã cũ chuyển đúng), e2e `sidemaps`.

## Quái co giãn theo chuyển sinh người đánh (2026-11-15, anh duyệt; bước 2 gom bản đồ)
Trước đây quái bản đồ thường cố định theo cấp: người chuyển sinh về cấp 1 (giữ điểm cộng chuyển sinh, quen đồ ép / dòng /
cánh) đánh quá dễ (mô phỏng: CS 10 cấp 5 hạ quái trong 0,5 lượt, quái cần 118 lượt mới hạ được họ), còn bản đồ chuyển sinh
cần cấp 40. Nay (`HacLong.Game.CsScale`, `RULES.cs_scale`):
- Quái thường ở bản đồ thường (vùng chính, bản đồ phụ, bản đồ chất Việt, kể cả quái vàng / tinh anh) đánh với người chuyển
  sinh k gặp "bản CS k": mức e = k_hl(k) (thang vùng co giãn theo server, quá 10 thì tiếp tục tăng); máu / thủ / công /
  kinh nghiệm × đường cong thang vùng ở mức e, rơi đồ / ngọc như vùng chuyển sinh mức e. Cấp hiện không đổi. Trùm vùng,
  trùm đêm (đã mạnh theo chuyển sinh), sự kiện, đột kích, bản đồ chuyển sinh: giữ cách cũ.
- `full_level` = 1 (đủ mức ngay từ cấp 1): mô phỏng `scripts/balance/cs_scale.exs` (4 lớp, đồ đúng cấp theo hồ sơ chơi
  thật của mốc CS): mọi mốc CS 0–10, mọi cấp 5–50 cần ~2–6 lượt hạ quái, bị hạ sau ~5–19 lượt, ngang người thường. Thử
  `full_level` 40 (tăng dần theo cấp) thì cấp thấp người CS vẫn quá mạnh.
- Cấp 50: quái bản đồ thường bản CS k khớp đúng quái vùng chuyển sinh k (lượt hạ, lượt bị hạ, kinh nghiệm), để bước 3 bỏ
  bản đồ chuyển sinh không lệch.
- Đánh chung tổ đội: mỗi người có bản quái của mình (công / thủ / thưởng theo CS mình), máu chung; người vào sau có bản máu
  cao hơn thì máu chung nâng lên tới máu bản đó (`Awaken.join/3`, chỉ quái thường) — người CS cao không hạ nhanh con "bản
  người thường" để lấy thưởng bản CS cao; người thường đi cùng không nhận thưởng bản CS cao.
- Giao diện: đầu bản đồ "✦ CS k", số cấp quái có ✦, màn trận "Cấp L ✦ CS k".
- Test `cs_scale_test.exs`, e2e `csscale`.

## Bỏ bản đồ chuyển sinh: 10 bản đồ thường cấp 46–50 (2026-11-15, anh duyệt; bước 3 gom bản đồ)
Sau bước 2 (quái co giãn theo chuyển sinh người đánh), bản đồ riêng cho người chuyển sinh không cần nữa.
- `scripts/realms_to_normal.py` (gọi ở cuối `gen_realms.py`): giữ bản đồ 1 mỗi vùng (`realm_01…10`, anh chọn "giữ 10 bản
  đẹp") làm bản đồ thường: bỏ `realm` / `min_rebirths` / `min_level`, thêm `endgame: k`, bỏ cổng vào nhánh sâu; 3 loài quái
  của bản đồ thành quái thường cấp 46 / 48 / 50 (bỏ hệ số chuyển sinh, mạnh theo CS người đánh như mọi bản đồ thường). Cổng
  Làng → vùng 1 → … → vùng 10 giữ nguyên; ai đủ cấp 46 đều vào được. Xóa 40 bản đồ `realm_KK_2…5`, mã cũ → `realm_KK`
  (`REALM_MAP_MOVED`, `Data.map_moved/1`). Quái bản đồ sâu cũ và chúa tể giữ dữ liệu (Sổ quái, thú đã thuần, tháp 61+).
- **Chúa tể** (anh duyệt "chuyển" vào phòng trùm vùng chính): `RULES.cs_scale.lord_rooms` — Rừng Mê 1, 7 · Trại Goblin 2, 8 ·
  Nghĩa Địa Cổ 3, 9 · Núi Khổng Lồ 4, 10 · Đầm Lầy Rồng 5 · Hang Hắc Long 6. Người chuyển sinh c bước vào trùm của phòng gặp
  chúa tể k lớn nhất ≤ c (`CsScale.lord_spec/2`, mạnh theo thang vùng như cũ, không nhân hệ số trùm / chuyển sinh lần nữa);
  chưa chuyển sinh hoặc phòng không có chúa tể ≤ c: trùm vùng như cũ. Hộp hỏi "đánh trùm?" ghi tên chúa tể. Điều kiện chuyển
  sinh (hạ chúa tể k) giữ nguyên, thông báo ghi phòng cần tới. Hạ chúa tể vẫn chắc rơi Bí Kíp lần đầu.
- Sự kiện trên 10 bản đồ cuối game (xâm lăng, quái vàng) giữ luật vùng chuyển sinh cũ: quái dựng từ quái mạnh nhất của bản đồ
  rồi mạnh theo CS người đánh, đầu đàn không nhân thêm hệ số trùm, ngọc cho mọi người, không có trùm vàng.
- Bot: cần hạ chúa tể thì tới phòng trùm có chúa tể đó (gục nhiều ở đó thì tạm tránh, luyện bản đồ thường); bỏ chọn vùng chuyển
  sinh theo thang (`ladder_realm`, `fit?` theo vùng). Mô phỏng hành trình (`Journey`) cũng vậy, quái thường theo CsScale.
- Giao diện: Chọn bản đồ ẩn nhóm "Cần chuyển sinh" khi không còn bản đồ nào; đầu bản đồ "✦ CS k ≈ m" khi thang vùng dời.
- Tổng bản đồ đánh quái: ~125 (đầu ngày) → ~54 (20 phụ + 18 vùng chính + 6 chất Việt + 10 cuối game).
- Còn lại: trang Kho Đồ vẫn mô tả vùng chuyển sinh cũ, cần viết lại phần đó.

## Vùng tự do: quái theo cấp người đánh (2026-11-15, anh duyệt)
Anh thấy 10 bản đồ cuối game cấp 46 mới vào là trễ (và đi bộ qua cổng từ Làng thì không bị chặn cấp, người cấp thấp bước vào
gặp quái 46–50). Nay 10 bản đồ này (`endgame`) là **vùng tự do**: không yêu cầu cấp (`World.min_level/1` = nil, giá dịch
chuyển cơ bản); loài cấp dữ liệu d (46 / 48 / 50) gặp ở cấp người đánh + (d − `free_mid` 48), trong 1..cấp tối đa
(`RULES.cs_scale.free_mid`, `free_spread`), rồi mạnh theo CS như mọi bản đồ thường; quái xâm lăng lấy mốc loài mạnh nhất. Kinh
nghiệm theo cấp quái đã đổi (không bị phạt chênh cấp). Giao diện: đầu bản đồ "Vùng tự do · quái theo cấp bạn", Chọn bản đồ ghi
như vậy và xếp cuối danh sách, số cấp trên đầu quái tính theo người xem. Bot vẫn chọn bản đồ cố định cấp. Test `realms_test`
(cấp 5 gặp 3 / 5 / 7, cấp 45 gặp 43 / 45 / 47, mép 1 và 50).

## Bản đồ thường theo dải 5 cấp (2026-11-15, anh duyệt)
Cấp bản đồ chồng chéo (bản đồ phụ mỗi nhóm 7 cấp tràn sang nhóm sau, bản đồ chất Việt rải lệch). Nay chia 10 dải 5 cấp
(1–5, …, 46–50):
- Bản đồ phụ (`gen_side_maps.py`): nhóm g gọn trong dải 5g+1..5g+5; bản 1 ba loài cấp b..b+2, bản 2 ba loài b+2..b+4, mỗi loài
  4 con (12 quái như cũ). Loài cấp 51, 52 không còn mọc (giữ dữ liệu).
- Bản đồ chất Việt (`gen_vn_maps.py`, side.json): Rừng Tre 13–15, Ruộng Bậc Thang 21–25, Đền Cổ 36–40, Động Bí Ẩn 41–45 (cần
  cấp 41, trước 38); Làng Chài 8–10, Đồng Bằng Sông Nước 26–30 giữ. Bố cục, cổng không đổi.
- Vùng chính giữ nguyên (gắn trùm, mở vùng, nhiệm vụ).
- Chọn bản đồ: tiêu đề từng dải, dải hợp cấp mình làm nổi ("hợp cấp bạn"), nhãn loại bản đồ (Vùng chính / Phụ / Chất Việt /
  Phòng trùm / Tự do); bản đồ không quái ở đầu, vùng tự do ở cuối.
- Test `world_test` (bản đồ phụ gọn trong dải, phủ 1..50; chất Việt gọn trong một dải), e2e `sidemaps`, `secret` (cấp 41).

## Quái thường: công cao hơn ở cấp thấp; quái tinh anh trên bản đồ thường (2026-11-15, anh duyệt)
Mô phỏng (`scripts/balance/cs_scale.exs FULL=1`, đồ +0 đúng cấp, 4 lớp): hạ quái cùng cấp 2,6–3,5 lượt (hợp lý), nhưng cấp
thấp quá hiền (cấp 5: quái cần 16,7 lượt mới hạ được mình, cấp 15: 9,5) và đồ ép (+7, 2 dòng Excellent, cánh 1) thì quái hết
đe dọa (12–33 lượt).
- **Công cấp thấp** (`CsScale.low_atk/1`, `RULES.monster.low_atk`: ×1,6 ở cấp ≤ 5, giảm dần tới ×1 ở cấp 16): chỉ quái thường
  bản đồ thường (trước khi nhân bản CS), máu / thủ / thưởng giữ. Sau: cấp 5 bị hạ sau 8,6 lượt, cấp 15 sau 8,8; cấp 25–50
  không đổi (6–7,5). Thử ×1,8 thì cấp 5 còn 7,2 lượt (hơi gắt).
- **Quái tinh anh trên bản đồ thường** (`RULES.elite`): quái mọc ở bản đồ thường (không phòng trùm / sự kiện; Động Bí Ẩn giữ
  `RULES.secret`) có 7% là Tinh Anh: máu / thủ / công ×1,6, thưởng ×2, ngọc ×1,5, tên "… Tinh Anh", viền tím (như Động Bí Ẩn).
- Sửa kèm: quái tinh anh / vàng / đêm chỉ nhân hệ số vào máu; với bản quái có hệ số công riêng (bản CS, công cấp thấp) thì
  công không mạnh thêm. Nay `boost/2` nhân cả `mult`, `atk_mult`, `xp_mult`.
- Sửa kèm: `gen_side_maps.py` chọn loài theo cấp trong cả quái chất Việt (cùng file, trùng cấp) → 12/20 bản đồ phụ mọc quái
  chất Việt từ bước gộp bản đồ. Nay chỉ chọn quái bản đồ phụ; test chặn.
- Không làm quái mạnh theo độ xịn của đồ (giữ cảm giác ép đồ là mạnh lên).
- Test `cs_scale_test` (công cấp thấp, tinh anh cả bản CS), `world_test` (bản đồ phụ không lẫn quái chất Việt).

## Bỏ phòng trùm: trùm đứng cuối bản đồ 2 của vùng (2026-11-15, anh: "phòng trùm để chi, không cần thì xóa")
Phòng trùm (6 bản đồ 15×11 chỉ có trùm) không cần: mở vùng theo cấp, không theo trùm. Trùm vùng (thưởng hạ lần đầu, thưởng mỗi
ngày, nhiệm vụ hạ trùm, thành tựu, Hắc Long) và chúa tể chuyển sinh vẫn cần nên chuyển ra bản đồ 2 của vùng.
- `scripts/boss_rooms_merge.py`: cổng mép trên `<vùng>_2` thành tường; trùm đứng ngay ô dưới chỗ cổng cũ (`boss`: at,
  respawn như phòng); xóa `<vùng>_boss.json`; mã cũ → `<vùng>_2` (zones.json `BOSS_ROOM_MOVED`, `Data.map_moved/1`).
- `RULES.cs_scale.lord_rooms` đổi khóa sang `<vùng>_2`. Bot: tới bản đồ có trùm, đánh trùm trước (`hunt_boss`), trùm chưa hồi
  sinh thì đánh quái thường chờ. Hướng dẫn tân thủ bỏ `forest_boss`. Chọn bản đồ: nhãn "Vùng chính · 👑 trùm".
- Tổng bản đồ đánh quái: 54 → 48.

## Tăng số quái bản đồ thường (2026-11-15, anh: "tăng số quái, thấy hơi ít")
Trước: vùng chính 9–10 con / bản đồ 26×18, bản đồ phụ và vùng tự do 12 con, chất Việt 12–35 (≈1 con / 25–30 ô đi được). Nay
số quái mỗi loài × `RULES.world.spawn_mult` = 1,6 (làm tròn) trên bản đồ thường (`MapServer.spawn_max/2`): vùng chính
14–16, bản đồ phụ / vùng tự do ~19–20, Đồng Bằng / Ruộng Bậc Thang ~56. Sự kiện, Động Bí Ẩn, bản đồ riêng giữ đúng số. Thời
gian hồi quái giữ 25 s. Vẽ Rừng Mê 1 (16 con) với CPU chậm ×4: ~6 ms / lần.

## Chúa tể ở vùng tự do (2026-11-15, anh chọn "b")
Trước ("Bỏ bản đồ chuyển sinh", "Bỏ phòng trùm"): chúa tể vùng chuyển sinh k thay trùm vùng chính (cuối bản đồ 2 của vùng,
`RULES.cs_scale.lord_rooms`), người chuyển sinh c gặp chúa tể k lớn nhất ≤ c của vùng đó; chúa tể 7–10 ở chung vùng với 1–4.
Nay chúa tể k đứng trên vùng tự do thứ k (`realm_KK`, `boss.monster` trong bản đồ, ô đi được xa cổng / Đài Phúc Lành nhất,
hồi sau 60 s; `scripts/realms_to_normal.py`). Chỉ người chuyển sinh ≥ k đánh được (chưa đủ: báo, không vào trận); chúa tể
mạnh theo thang vùng như cũ (`CsScale.lord_spec`, không theo cấp người đánh, không nhân hệ số trùm lần nữa). Trùm vùng chính
chỉ là trùm vùng cho mọi người (người chuyển sinh gặp bản CS như trước). Bỏ `RULES.cs_scale.lord_rooms`.

## Bỏ nhãn chính / phụ / tự do (2026-11-15, anh duyệt, giữ "Chất Việt")
Bản đồ thường nào cũng là chỗ luyện theo dải cấp, nhãn "Vùng chính" / "Phụ" / "Tự do" là cách chia trong mã, người chơi
không cần. Chọn bản đồ chỉ ghi 👑 trùm (vùng tự do: 👑 chúa tể) và Chất Việt; dải cuối vẫn là "Vùng tự do · quái theo cấp
bạn" (khác thật: quái theo cấp người đánh). Dòng dưới tên bản đồ đang đứng: "Quái cấp a–b" cho mọi bản đồ thường (bỏ "Bản đồ
phụ ·"); vùng tự do giữ "Vùng tự do · quái theo cấp bạn". Thư viện không ghi "Bản đồ phụ" / "Vùng tự do" ở dòng phụ (đã có cấp).
Làm tiếp (anh: "sửa hết"): Sổ tay quái vật chia theo dải 5 cấp (cấp loài), rồi 👑 Trùm vùng, 👑 Chúa tể (thay "Vùng chính" /
"Bản đồ phụ"); bỏ khỏi sổ (và thành tựu "đủ mọi loài", `Bestiary.species`) 90 loài bản đồ sâu vùng chuyển sinh cũ (`depth`)
vì không còn xuất hiện ở đâu, nếu không thành tựu này không thể đạt. Thư viện: quái không ghi "Bản đồ phụ". Bảng Thuần phục:
"quái thường (trừ trùm, chúa tể); quái vùng tự do cho thú thuần mạnh hơn". Câu chat bot "Bản đồ phụ vui phết" đổi.

## Bot và mô phỏng hành trình dùng vùng tự do (2026-11-15, anh: "bot chưa chọn vùng tự do, chỉnh lại")
Trước: `Brain.target_map` bỏ qua vùng tự do (không có cấp tối thiểu); bot lạc vào vùng tự do bỏ qua mọi quái vì so cấp dữ
liệu 46–50; Tự đánh "quái hợp cấp" cũng vậy; mô phỏng hành trình coi quái vùng tự do là cấp 46–50 (chỉ dùng từ cấp 48) và
quên công cao ở cấp thấp (`low_atk`). Nay: cấp gặp ở vùng tự do tính một chỗ (`CsScale.free_level/3`, World dùng lại); bot
thêm một vùng tự do (theo `seed`, rải đều 10 vùng) vào danh sách chọn như bản đồ quái cấp mình − 2 … cấp mình (khoảng 1/3
bot ở vùng tự do, mọi cấp); săn quái và Tự đánh "hợp cấp" so theo cấp gặp; hành trình dùng cấp gặp, `low_atk` như bản đồ
thật, ghi trận chúa tể theo `boss.monster` của vùng tự do.

## Quái theo chuyển sinh: thêm máu (2026-11-15, anh chọn A; công, thủ giữ)
Anh: CS 10 cấp 50 không đồ hạ quái thích ứng sau 2–3 đòn. Mô phỏng `scripts/balance/cs_scale.exs` trước đây bỏ sót kỹ năng
Tháp (mạnh ~2× kỹ năng lớp); tính kỷ lục tháp theo hồ sơ mốc chuyển sinh (CS 0: 29 … CS 10: 58) thì CS 10 cấp 50 có đồ hạ
quái trong ~4 lượt, cấp 15–25 ~2–3 lượt. Nay quái thường co giãn (`CsScale.adjust`) máu thêm × (1 + `RULES.cs_scale.hp_extra`
× e), hp_extra = 0,05 (CS 10 ×1,5), qua trường `hp_mult` của quái (chỉ máu). Không tăng công: trận dài hơn đã làm người
đánh mất máu nhiều hơn (tăng công 2% / mức thì CS 10 có đồ chỉ chịu ~3,8 đòn mà cần 6 đòn để hạ); không tăng thủ: thủ phạt
người yếu nặng hơn người mạnh (sát thương = đòn² / (đòn + thủ)), kết quả gần như máu mà khó đoán hơn. Sau đổi (trung bình 4
lớp, có đồ + tháp theo hồ sơ): CS 10 cấp 15 / 25 / 50 cần 3,4 / 4,2 / 6,0 lượt (trước 2,3 / 2,8 / 4,0); không đồ 4,3 / 6,4 /
11,3. CS 0 không đổi. Hành trình 4 lớp tới CS 3: số trận mỗi chặng gần như cũ (~650–750), chết 2–16 cả hành trình.

## Bỏ thang vùng, thay bằng quái thích ứng (2026-11-15, anh: "ok làm tất cả như e đề xuất")
Thang vùng co giãn theo server (DECISIONS "Thang vùng co giãn theo server") sinh ra để rải người chơi ra 10 bản đồ vùng chuyển
sinh. Bản đồ chuyển sinh đã bỏ; thang chỉ còn đẩy mức quái của người chuyển sinh thấp lên theo phân bố cả server (người đi sau
bị làm khó, chúa tể mạnh lên), không làm khó riêng người đầu tư mạnh. Nay:
- **Bỏ thang:** mức hiệu lực của chuyển sinh k luôn là k (`RealmLadder.ks/0` = thang gốc, chỉ còn hàm thuần `curve`,
  `adjust`); bỏ GenServer, lịch 5 giờ sáng, đặt tay / đóng băng / tính cả bot, thông báo đổi thang, dấu "≈ CS" trên bản đồ và
  Chọn bản đồ, thẻ quản trị Thang vùng. `RULES.realms.ladder` giữ các hệ số đường cong (`*_after`, `jewel_max`).
- **Quái thích ứng (`HacLong.Adaptive`, `RULES.adaptive`):** quái thường trên bản đồ thường (không trùm, chúa tể, quái vàng, đột
  kích, trùm đêm; không sự kiện, Động Bí Ẩn, bản đồ riêng), lúc vào trận ước tính số lượt người đánh cần (`Awaken.turns`) là t;
  t < `target` (5) thì máu × f = min(target / t, `hp_cap` 2), công × min(√f, `atk_cap` 1,3), kinh nghiệm và vàng × f; thẻ quái
  ghi ⚡ ×f, nhật ký ghi dòng "thích ứng sức bạn". Quản trị chỉnh ở thẻ ⚡ Quái thích ứng (lưu admin_log `adaptive_set`). Hành
  trình mô phỏng áp như bản đồ thật.
- **Mô phỏng** (`scripts/balance/cs_fight.exs`, đánh thật 30 trận mỗi lớp, quái cấp 50 bản CS k): CS 10 điển hình (tháp 58,
  cánh 1) không đổi: 6,6–8,1 lượt, mất 43–81% máu / con. CS 10 đầu tư mạnh (tháp 100, cánh 2, đồ +9, 2 dòng Excellent): trước
  3,3–3,7 lượt, 6–31% máu; nay 5,9–6,8 lượt, 44–72% máu, 0,2–0,8 bình / con. Trần công 1,15 thì 5,8–6,8 lượt, 37–69%; 1,0 thì
  29–54%. Người CS 3 đầu tư mạnh (tháp 80): 3,1–4,0 lượt (chạm trần máu ×2; ước tính `Awaken.turns` cao hơn thực tế ở mức này).
Làm tiếp: hành trình mô phỏng 4 lớp tới CS 3 cho thấy người chưa chuyển sinh cũng bị quái thích ứng (ước tính
`Awaken.turns` lạc quan với nhân vật cấp thấp: ít MP, kỹ năng hồi chiêu), chết 40–64 lần / hành trình (trước 2–16), Phù Thủy cấp
1–20 thua 50/205 trận. Nay chỉ áp cho người đã chuyển sinh ít nhất `RULES.adaptive.min_rebirths` = 1 lần. Hành trình (seed 1)
với 5 / ×2 / ×1,3: chặng chưa chuyển sinh như cũ; sau chuyển sinh số trận mỗi chặng ~350–530 (trước ~650–750, kinh nghiệm ×f),
máu mất mỗi trận thắng: Kiếm Sĩ ~45–60%, Phù Thủy ~60–80% (trước 21–27%), chết cả hành trình 0 / 30 / 18 / 16. Thử khác: trần công
×1,0 → Phù Thủy ~55–60%, chết 19; ×1,15 → ~60%, chết 25; mục tiêu 4 lượt (×1,3) → ~40–50%, chết 20. Giữ 5 / ×2 / ×1,3 như anh
duyệt, chỉnh được ngay ở thẻ ⚡ Quái thích ứng.

## Trùm vùng, chúa tể Thức Tỉnh; quái lính đột kích theo chuyển sinh (2026-11-15, anh: "ok làm hết")
Mô phỏng (Kiếm Sĩ cấp 50): trùm 6 vùng chính cấp cố định 6–36 nên người CS 10 hạ trong 0,6–3,2 lượt (điển hình 1,1–6,4);
chúa tể đúng mốc người đầu tư mạnh hạ trong 2–4 lượt; quái lính đột kích ở vùng chính giữ số gốc. Nay:
- **Trùm vùng Thức Tỉnh** (`RULES.awaken.bosses.zone`, cơ chế như trùm đêm Động Bí Ẩn): chỉ khi **đánh lại** trùm đã từng hạ
  (lần đầu là cửa mở vùng / thắng game: giữ nguyên; test "hạ Hắc Long lần đầu" bắt được) và người đã chuyển sinh ≥ 1 hoặc cao
  hơn trùm ≥ 10 cấp. Mục tiêu 9 lượt, máu tới ×20, thủ tới ×1,5, thưởng tới ×2, công để chịu ~3 đòn, đòn lớn nhất ≤ 50% máu.
- **Chúa tể Thức Tỉnh** (`RULES.awaken.bosses.lord`): mục tiêu 6 lượt, máu tới ×3, thủ tới ×1,3, thưởng tới ×1,5.
- `Awaken` nhận mục tiêu lượt riêng mỗi trùm (`min_turns`) và đè từ quản trị; thẻ ⚡ Quái thích ứng thêm ô "Mục tiêu lượt trùm
  vùng" (9), "Mục tiêu lượt chúa tể" (6), 0 = tắt (`HacLong.Adaptive` `boss_target`, `lord_target`).
- **Quái lính đột kích ở vùng chính** (Lính Orc của Phù Thủy Trắng) mạnh theo chuyển sinh người đánh (`CsScale.adjust`); đầu đàn
  vẫn theo chuyển sinh như trùm; luật ngọc "giữ cho người mới" giữ nguyên.
- Giữ: sự kiện theo phòng (đã có Thức Tỉnh), Hỗn Chiến Thành, Công Thành, trùm thế giới, quái vàng, tháp.
Sau đổi (ước tính): CS 10 điển hình / mạnh đánh lại trùm vùng ~9 lượt, chịu 4–7 đòn; chúa tể 10: điển hình 8,4 lượt (không đổi),
mạnh 6,0 (trước 3,9). Hành trình 4 lớp tới CS 3: chết 0 / 36 / 14 / 16, số trận như trước; có trận "chúa tể … Thức Tỉnh".

## Bản đồ khựng, Tự đánh có cánh, nút trong trận chậm (2026-11-16, anh báo)
Đo bằng `e2e/perf_walk.mjs` / `e2e/perf_battle.mjs` (CPU chậm ×4 như điện thoại, giả độ trễ mạng RTT): vẽ bản đồ 4–7 ms / khung
cả ở bản đồ 55 quái, không có lần vẽ lại DOM khi đi, gói vị trí quái ~4 KB/giây: **không phải do quái nhiều**. Tìm ra:
- **Gửi nhân vật theo phần đổi:** mỗi bước đi (~7 bước / giây) server trả về cả nhân vật, 11 KB (mới tạo) tới 20–37 KB
  (nhân vật bot đã chơi lâu), ~200 KB/giây chỉ để đi; mạng di động chậm trả lời làm nhân vật đứng chờ. Nay client xin `patch`
  lúc vào kênh, server nhớ bản đã gửi trên kết nối đó và chỉ gửi khóa cấp 1 đã đổi (với `view`: khóa cấp 2), `gone` /
  `view_gone` là khóa bỏ; net.js ghép vào bản đầy đủ đúng thứ tự nhận, giao diện nhận bản sao riêng. Một bước đi giờ chỉ
  gửi `{pos}`. Test / công cụ không xin `patch` vẫn nhận bản đầy đủ.
- **Trượt theo nhịp bước thực tế:** hoạt ảnh nhân vật mình trượt 140 ms đúng bằng nhịp bước; bước tới trễ (máy bận, mạng
  giật) là đứng rồi giật. Nay thời gian trượt bám nhịp thực tế (140–260 ms). Đi trước tối đa 3 lệnh chưa trả lời (trước 2).
  RTT 150 ms: nhịp bước trung vị 140–160 ms (trước, RTT 250: 175–190).
- **Tự đánh mang cánh** (`Brain.hunt`, dùng chung bot): quái gần nhất đã trong tầm cánh thì `engage` từ xa, không đi tới sát.
- **Nút trong trận khi không bật ⚡:** bấm lúc lượt trước còn chờ server bị bỏ qua (phải bấm lại). Nay giữ lần bấm mới nhất
  (nút sáng viền vàng `.queued`), chạy ngay khi trả lời về. Bấm 2 lần cách 120 ms: lần 2 được tính 2/2 (trước 0).
- Đo: `__hl.mapStats`, `walkStats`, `renderStats`, `refreshStats`; e2e `autowing.mjs` (Tự đánh có cánh).

## Quái chính xác theo chuyển sinh (2026-11-16, anh duyệt đề xuất 1 + 3)
Anh: Tiên Nữ CS 10 (né 40%) đánh quái cấp 48–50 thấy quái trượt rất nhiều. Né của người chỉ theo Nhanh nhẹn (trần 40%, Excellent
60%) cộng buff né (Tăng Sức Mạnh +60%, Tinh Linh Hộ Vệ +100%, trần 85%), không phụ thuộc cấp / mức chuyển sinh của quái; kỹ năng
quái thường chỉ 20% mỗi lượt. Mô phỏng 40 trận / lớp, CS 10, quái cấp 50: Tiên Nữ tháp 100 quái trượt 46%, kỹ năng 12%.
- **Chính xác:** khi bị quái đánh (không PvP), né × (1 − `RULES.combat.dodge.monster_acc_per_cs` (3%) × mức CS của quái
  (`cs_level`; không có, vd trùm / sự kiện, thì số lần chuyển sinh người đánh)), không dưới 1 − `monster_acc_max` (50%)
  (`Engine.monster_acc/2`). Giữ trần buff né 85%.
- **Kỹ năng:** quái co giãn theo CS (mức ≥ 1) dùng kỹ năng `RULES.cs_scale.skill_chance` (30%) mỗi lượt, từ cấp `skill_two_from`
  (40) có 2 kỹ năng (`mskill_chance` / `mskill_count` của spec).
Sau đổi: Tiên Nữ tháp 100 quái trượt 26%, kỹ năng 29%; các lớp khác trượt 10–21%, kỹ năng 20–32%. Hành trình 4 lớp tới CS 3 chết
9 / 49 / 33 / 12 (trước 0 / 36 / 14 / 16); có thể giảm trần công quái thích ứng (thẻ ⚡) nếu thấy gắt.

## Võ Đường: sân tập đánh thử (2026-11-16, anh: "như e đề xuất hết")

- **Chỗ:** NPC **Võ Sư** (`vo_su`, role `training`) ở Làng (17,14), không làm bản đồ riêng: màn trận chính là phòng tập (đỡ một bản
  đồ, không phải đồng bộ người khác). Mở từ `RULES.training.minLevel` (20), không giới hạn lượt.
- **Đối thủ:** 4 hình nhân theo lớp dựng bằng `Training.dummy(cls, k, mode)` từ hồ sơ đồ `priv/game_data/profiles/tier_profile.json`
  (chuyển từ `scripts/pvp/`, cùng cách dựng của `scripts/pvp/build.exs`); mức `typical` / `strong` / `max`; lưu `:persistent_term`.
  **Bao cát** (`Training.bag/1`): máu 99.999.999, không đánh lại (`passive`), thủ theo hình nhân Kiếm Sĩ mốc đó. **Bản sao mình**.
  Quản trị thêm "nhân vật đã chọn" (`training_vs`).
- **Luật:** như Đấu trường (máy điều khiển bằng `Engine.mirror`, kỹ năng, buff, thú), không theo luật đồ sát lượt 10 giây.
  Bỏ "đánh lại" → đối thủ `passive`. Bỏ chạy luôn thành công.
- **Không mất, không được:** giữ bản nhân vật trước trận (`encounter.pre`), xong trận trả lại y nguyên, phần thưởng 0; chỉ giữ trận
  đã xong kèm `encounter.report` (lượt, sát thương, đòn lớn nhất, tỉ lệ trúng, chí mạng, nhận, trượt, bình).
- **Vòng tròn** (`Training.round_robin/3`, admin `training_rr`): 4 lớp đánh nhau từng cặp n trận, ra tỉ lệ thắng.
- Test: `test/hac_long_web/training_test.exs`, e2e `e2e/training.mjs` (12 kiểm).

## Võ Đường: phòng riêng, luật đồ sát (2026-11-16, anh: "chỉnh lại theo luật đồ sát, tạo bản đồ riêng…")

Thay hai điểm của "Võ Đường: sân tập đánh thử" (bảng NPC ở Làng, luật Đấu trường):
- **Bản đồ riêng** `vo_duong` (`private: true`, mỗi người một phòng, 15×11): Võ Sư ở Làng (`train_enter`, đứng cạnh, cấp ≥ 20)
  đưa vào chỗ `RULES.training.spawn`; ra bằng cổng phía nam về cạnh Võ Sư. 4 hình nhân là NPC `training_dummy` (`cls`) đứng so le,
  client vẽ như nhân vật mặc đồ (`look` của bộ Tối đa, gửi kèm `WORLD`, có cánh). Chạm vào → bảng chọn mốc / mức / đánh lại →
  **🗡 Đồ sát**. Võ Sư trong phòng (`training_hall`): bao cát, bản sao mình, nhân vật quản trị chọn. `train_start` chỉ chạy trong
  phòng. Test "cổng hai chiều" bỏ qua chiều ngược cho bản đồ riêng (vào bằng NPC).
- **Luật đồ sát:** đối thủ `arena: false` → bảng hệ số lớp `class_taken_by_rebirth` của đồ sát; đòn mở màn ×0,5 như đồ sát.
  Vẫn là đối thủ máy chạy như người (`Engine.mirror`): không cần lượt 10 giây vì không có người thật ở bên kia (em tự quyết).
  Vòng tròn quản trị cũng theo luật này.
- **⚡ Đánh nhanh:** `QuickFight.active?` nhận trận Võ Đường, nhịp `pvp_tick_ms` như đồ sát; client đánh ngay trên bản đồ (mục
  tiêu `'n' + mã NPC`), hình nhân vung đòn về phía mình, máu trên đầu, xong trận báo tóm tắt (📜 xem lại).
- **Tối đa:** mọi món +11, đủ 6 dòng Excellent, dòng cộng thêm tối đa (`Gear.max_opt`), May mắn, Kỹ năng (vũ khí): vũ khí (2 tay với
  lớp cầm 2 vũ khí), bộ giáp, 2 nhẫn, dây chuyền, cánh 3 (+11, bỏ qua thủ); thú `RULES.training.max_pet` (Hắc Long Chân Thân) cấp
  tối đa; tháp 100; thông thạo tối đa.
- **Mốc cao hơn:** CS 0..`Training.max_k/0`, quản trị đặt ở tab Quản trị (op `training_cfg`, tới `max_k_limit` 100). Quá mốc
  10 của hồ sơ đồ thì dùng đồ mốc 10, số lần chuyển sinh (điểm cộng, hệ số lớp) theo k.
- Test: `training_test.exs` (4 test), e2e `e2e/training.mjs` (21 kiểm).

### Võ Đường: cài ở Võ Sư, chạm là đánh (2026-11-16, anh: "cài đặt các nhân vật ở võ sư luôn, click vô nhân vật…")

- **Sửa hình:** đối thủ hình nhân trước đây mang mã người `pvp: 0`, client coi 0 là "không phải người" nên vẽ hình quái mặc định
  (`monsters/hero.png`, người trần) và tiêu đề vùng ("Trại Goblin"). Nay `pvp: -1`; tiêu đề màn trận "🥋 Võ Đường · luật đồ sát".
- **Bao cát có hình** (tự vẽ, `scripts/gen_bao_cat.py`): đứng trong phòng (NPC `bao_cat`, `training_dummy` lớp `bag`), màn trận
  dùng `monsters/training_bag.png`.
- **Cài ở Võ Sư trong phòng:** mỗi hình nhân một dòng (mốc, mức, đánh lại), bao cát một dòng (mốc); lưu `localStorage`
  `hl-train` (chỉ là tiện ích theo máy; server vẫn kiểm mốc / mức). Hình nhân không còn bảng riêng.
- **Chạm là đánh:** chạm (hoặc đi đụng) hình nhân / bao cát: bật ⚡ thì đi tới khi vào tầm cánh (`P.view.reach`) rồi đánh ngay
  trên bản đồ; tắt ⚡ thì lại sát bên (1 ô) rồi vào màn trận. Server kiểm tầm: ngoài `Gear.reach` thì từ chối ("Lại gần hơn").

## Kỹ năng thú: Hắc Long Hỏa Chưởng (2026-11-16, anh: "mặc định ×2.5, cho admin chỉnh")

- **Có khi dắt Hắc Long Chân Thân** (`RULES.pet_skill`, `HacLong.Game.PetSkill`): mọi lớp có thêm kỹ năng
  `p_hac_long_hoa_chuong` (`Engine.available_skills/1` thêm vào, dạng kỹ năng tháp `floor: 0`). Bỏ dắt / đổi thú là mất khỏi
  danh sách, bộ kỹ năng mang vào trận, combo ⚡, tự đánh (mọi nơi đều lấy từ `available_skills`). Chưa tự chọn bộ thì tự vào bộ.
  Client nhận định nghĩa qua `view.petSkills` (không có trong `CLASSES`).
- **Chỉ số:** hệ Lửa, hệ số tổng ×2,5 (mặc định, quản trị chỉnh 0,5–5 ở tab Quản trị, op `pet_skill_set`, dòng `admin_log` mới
  nhất là trạng thái lưu), chia 3 đòn = 3 con rồng, 45 MP gốc (tăng theo cấp, theo lớp, theo thông thạo như mọi kỹ năng), **không
  hồi chiêu** (`skill_cd` = 0, thông thạo thấp cũng không thêm). Đánh người: như mọi kỹ năng (hệ số lớp, chí mạng PvP).
- Mô phỏng (bộ CS 10, dùng kỹ năng mạnh nhất đang sẵn mỗi lượt, rồng thay kỹ năng yếu nhất): ×2,0 → +7–14% sát thương trung
  bình, ×2,4 → +14–25%; ×2,5 mạnh hơn hầu hết kỹ năng khác nên rồng thành đòn chính, MP là giới hạn (anh chọn).
- **Hiệu ứng** (`fx.js` kiểu `dragon`, em tự vẽ bằng canvas, không lấy hình ngoài): 3 rồng lửa vàng cam (lõi vàng nhạt, viền cam
  đỏ) thân uốn sóng, vảy lửa, đầu có sừng lửa và hàm phun lửa, lao theo hình quạt, cách nhau 130 ms, mỗi con trúng nổ bùng lửa;
  chạy ở màn trận, ⚡ trên bản đồ, và khi đối thủ (hình nhân Võ Đường, người) dùng.
- Test `test/hac_long/pet_skill_test.exs`, e2e `e2e/pet_skill.mjs`.
- 2026-11-16 (anh: "lag, rồng quá to; trong kỹ năng không hiện"): thân rồng vẽ bằng một ảnh đốm sáng dựng sẵn (`dragonGlow`, không
  tạo gradient / bóng mờ mỗi khung), 16 đốm thay 34, cỡ bằng ~60% cũ, ít tia lửa khi trúng. Tab Kỹ năng có mục "Kỹ năng thú"
  (đang dắt: dùng được; không: ghi "dắt Hắc Long Chân Thân để dùng").
- 2026-11-17 (anh: "hiệu ứng rồng xấu, không cần rồng, tự nghĩ hiệu ứng đẹp"): bỏ rồng. Hiệu ứng mới (`fx.js` kiểu `seal` +
  hiệu ứng có sẵn): ấn lửa vàng dưới đối thủ (2 vòng, 8 tia, 2 tam giác lồng xoay ngược), 3 chưởng lửa giáng từ trên xuống liên
  tiếp (mỗi chưởng một đòn: nổ, vòng sóng), chưởng cuối dựng cột sáng + lưỡi lửa, chớp cam, rung. Chỉ vẽ nét, nhẹ máy.

## Quản trị: danh sách tài khoản, xóa tài khoản; sửa nút trên cùng; bot đánh trùm vàng (2026-11-20, anh báo)

- **Tài khoản đã đăng ký** (tab Quản trị, op `accounts`, chỉ đọc): tài khoản (không tính dòng nhân vật thêm), mới đăng ký trước,
  30 / trang, tìm theo tên đăng nhập hoặc tên nhân vật, ẩn bot (tick "Hiện cả bot"); mỗi dòng: ngày đăng ký, các nhân vật (CS, cấp),
  Tra cứu, 🗑 Xóa. **Xóa** (op `delete_account`, ghi `admin_log`): phải gõ đúng tên đăng nhập; tắt Session + ngắt kết nối mọi nhân
  vật, ghi nhật ký vàng / đồ (`DELETE`), xóa dòng `users` (bạn bè, thư, chợ, bang… xóa dây chuyền). Không xóa quản trị viên, chính
  mình; có nhân vật là chủ bang thì phải nhường / giải tán trước (`Accounts.admin_delete_account/2`).
- Bạn bè (quản trị): nút tab "Bạn bè / Người chơi nhắn" dùng `data-tab` trùng nút tab dưới đáy → bị bắt nhầm, mở Menu. Đổi `data-ftab`.
- 3 nút trên cùng (Bạn bè, Thông báo, Hộp thư): mở bảng này thì đóng hai bảng kia (trước đây bảng ưu tiên cao hơn che bảng vừa mở).
- Bot: khi chọn quái, bỏ qua trùm thường của bản đồ có quái hồi sinh nhưng **đánh trùm vàng Golden Invasion** (`gold`); trước đây bỏ
  qua cả trùm vàng nên bot tới bản đồ có rồng vàng mà không đánh.

## Tiến Lên: cóng, chặt heo người đã tới, bỏ chạy, cửa hàng (2026-11-20, anh báo)

- **Cóng (nhốt 13 lá)**: port luật C11 / T24a của repo Tiến Lên Miền Nam (`Payout.cong/2`): ván kết thúc bình thường (không tới
  trắng), người cuối còn bài mà còn nguyên 13 lá trả thêm **1×S cho Nhất** (cộng tiền hạng và thối heo), lý do `cong`. Người bị loại
  không cóng.
- **Chặt heo người đã tới**: đánh 2 về nhất (hết bài) rồi bị chặt thì người đã tới **không trả** tiền chặt (`Game.close_chain`: chuỗi
  chặt có người trả đã tới thì bỏ). Chặt chồng tiếp sau đó thì người bị chặt cuối (còn bài) vẫn trả như cũ.
- **Bỏ chạy**: kiểm lại bằng test (bàn 2 và 3 người, cược 100): người rời bàn giữa ván bị loại, xếp bét, **trả tiền hạng khi ván kết
  thúc** (bàn 2 người: kết thúc ngay). Không thêm phạt riêng (chờ anh quyết nếu muốn trừ ngay lúc rời).
- **Cửa hàng** (port `TienLen.Shop`, SH1): 9 mặt sau lá bài (cả bàn thấy, gửi kèm ghế khi ngồi) + 9 bàn chơi (chỉ mình thấy), chỉ là
  CSS (chép từ repo gốc). Giá = giá xu repo gốc × `RULES.tienlen.shop_price_mult` (1000 → 400.000–1.500.000 vàng), mua bằng vàng
  nhân vật (`Gold.spend`, nhật ký `TIENLEN`). Bảng mới `tienlen_items` (CHANGE_REASON trong migration). Sảnh → 🛍 Cửa hàng.
- **Làm nổi lượt** (anh duyệt đề xuất): ghế đang tới lượt có vòng sáng nhấp nháy, ▶ trước tên, thanh thời gian chạy lùi dưới ghế
  (≤ 5 giây đỏ, nhấp nháy nhanh); tới lượt mình: dải "🎯 Tới lượt bạn!" trên tay bài, viền bàn chơi sáng, kêu + rung nhẹ (nếu máy
  cho); lượt người khác: "⏳ Lượt của X" trên tay bài. Chỉ là giao diện (`tienlen.js`, `style.css`); tắt chuyển động khi máy chọn
  giảm chuyển động.

## Xóa tài khoản chủ bang; Bot pha Excellent (2026-11-20, anh duyệt)

- **Xóa tài khoản có nhân vật là chủ bang** (`Guilds.handover/1`, gọi từ `Accounts.admin_delete_account/2`): không còn chặn. Tự
  nhường chủ bang cho phó bang góp nhiều nhất (không có phó: thành viên góp nhiều nhất; bằng nhau: vào trước), bang ghi tin hệ
  thống; bang chỉ còn mình người đó thì giải tán. Xóa nhân vật do người chơi tự làm vẫn phải nhường trước như cũ.
- **Bot pha Excellent** (`Brain.exc_job/2`, `RULES.bots.forge.exc_line_worth`): sau ép đồ và thêm dòng cộng thêm, đủ nguyên liệu
  (1 Ngọc Hỗn Nguyên + 2 Ngọc Sinh Mệnh) và vàng thì bot pha thêm 1 dòng Excellent (công thức `add_exc`) cho món đang mặc ép từ
  +5, chưa đủ dòng: món đáng giá (vũ khí, giáp, cánh, khiên) trước, món ít dòng trước; luôn giữ đủ Ngọc Hỗn Nguyên cho lần ghép cánh
  kế tiếp. **So đồ**: mỗi dòng Excellent tính bằng 3 dòng cộng thêm (`exc_line_worth`), nên bot không thay món Excellent bằng món
  thường nhỉnh hơn chút.

## Bot nâng đồ đủ kiểu (2026-11-20, anh: "ok làm hết 1-5")

Thêm vào `Brain.forge_job/2` (thứ tự khi đã có cánh: làm Ngọc Hỗn Nguyên → món dự bị → ép → Ngọc Sinh Mệnh → Pha Excellent → Pha May
mắn → nâng cánh → rèn):
1. **Ngọc Sinh Mệnh cho mọi món đang mặc** (trước chỉ vũ khí, giáp): `life_slots` trước, rồi `focus_slots`, rồi mũ, quần, găng,
   giày, nhẫn, dây chuyền; món ít dòng trước.
2. **Pha May mắn** (`add_luck`): món đang mặc ép từ +3 chưa có May mắn, món đáng giá trước; giữ Ngọc Hỗn Nguyên cho cánh kế tiếp
   (chung `chaos_line_job` với Pha Excellent).
3. **Làm Ngọc Hỗn Nguyên** (`make_chaos`): đủ 10 Quặng Mithril + 1 Vảy Cổ Long + vàng thì làm luôn.
4. **So đồ**: May mắn tính bằng 1 dòng cộng thêm (`Brain.power/1`).
5. **Rèn đồ** ở Thợ Rèn (nghề Rèn): đủ quặng, vàng, túi còn ≥ 3 chỗ: vũ khí trước, rồi giáp, khiên; có Vảy Cổ Long thì giữ đủ Quặng
   Mithril làm Ngọc Hỗn Nguyên. Món rèn ra so như đồ nhặt được (`better_armor`).

## Tiến Lên: mặt bàn do quản trị đặt, nút sáng / tối, đối chiếu luật với repo (2026-11-20, anh yêu cầu)

- **Mặt bàn** không bán nữa: quản trị chọn một mặt bàn chung cho mọi bàn (tab Quản trị → thẻ "🃏 Tiến Lên: mặt bàn", op
  `tienlen_table`, dòng `admin_log` mới nhất là trạng thái lưu; `Shop.table/0`). Ai vào sảnh cũng tải lại. Bàn đã mua trước đó
  (`tienlen_items`) không còn dùng.
- **Mặt sau lá bài**: giữ trong cửa hàng; "Cổ điển" ai cũng có sẵn, dùng mặc định (ghi "Có sẵn, mặc định").
- **Nút sáng / tối** trong sòng bài như repo Tiến Lên (🖥 Theo máy → ☀️ Sáng → 🌙 Tối), lưu `localStorage` `hl-tl-theme`; chỉ đổi màu
  trong màn Tiến Lên (`#tl-root[data-tl-theme=light]`).
- **Đối chiếu luật** (so mã): `Card`, `Combination`, `Deck`, `Rules`, `InstantWin`, `Hint` giống hệt repo; `Game`, `Payout`, `Bot`
  chỉ khác ở các chỗ đã cố ý đổi (người đã tới không trả tiền chặt, cóng, bot dễ biết chặt heo); `Room` khác ở hệ số vàng tối
  thiểu (`min_balance_mult`) và ván có bot vẫn lưu xem lại. Không thiếu luật đánh bài nào (T1–T25). Phần **không mang sang** (không
  phải luật): tiền thưởng hằng ngày / cứu trợ (T19, game dùng vàng Hắc Long), lì xì Tết / đèn Trung thu theo mùa, nhiệm vụ, mùa giải,
  danh hiệu xấu hổ tuần, thống kê, bùa may.

## Xì Dách: luật (2026-11-20, anh chốt)

Đặt ngang Tiến Lên trong sòng Bà Chủ Sòng (không thêm NPC; sảnh có tab 🃏 Tiến Lên / 🂡 Xì Dách). Luật thuần ở
`HacLong.XiDach.Game` (test `test/hac_long/xi_dach/game_test.exs`):

- 1 bộ 52 lá, 1 nhà cái + 1–14 nhà con (2–15 người), mỗi người 2 lá.
- Điểm: 2–10 theo số, J/Q/K = 10; **Át = 1, 10 hoặc 11** (chọn có lợi nhất, không quá 21 nếu được); **từ 4 lá Át chỉ tính 1**.
- Lật ngay lúc chia: **Xì bàng** (2 Át) ăn ×2 > **Xì dách** (Át + 10/J/Q/K) ăn ×1. Cái có bài đặc biệt thì xử cả bàn
  ngay (cùng loại hòa, nhà con mạnh hơn thắng theo bài mình, còn lại thua theo bài cái).
- Nhà con rút tối đa 5 lá; **non (< 16) mà dằn thì thua ×2**. **Ngũ linh** (5 lá ≤ 21) thắng ×1, không tự lật, chờ cái
  xét; cái cũng ngũ linh thì **ít điểm hơn thắng**.
- **Quắc** (> 21) của nhà con: thua ×1, **trên 27 thua ×2**; cái cũng quắc thì **hòa**. Quắc nặng chỉ áp cho nhà con.
- Nhà cái được **xét bài** khi 2 lá đủ **15**, từ 3 lá đủ **16** (đã quắc / ngũ linh thì xét được luôn). Xét từng người hoặc
  xét hết; **kết quả tính ngay lúc xét**, cái rút thêm sau đó (kể cả quắc) không đổi kết quả đã xét.
- Bài thường so điểm, bằng nhau hòa; cái quắc thì nhà con chưa quắc thắng ×1.

## Xì Dách: bàn, nhà cái, tiền (2026-11-20)

- Mỗi bàn một tiến trình `HacLong.XiDach.Room` (Registry `HacLong.XiDach.Registry`, `HacLong.XiDach.RoomSupervisor`), kênh
  `"xd"` (`HacLongWeb.XiDachHandler`), client `priv/static/js/xidach.js`. Số ở `RULES.xidach`.
- Nhà cái: người mở bàn chọn **Tôi làm cái** (cố định) hoặc **Xoay vòng** (mỗi ván người ngồi sau cái ván trước làm cái).
  Trong bàn, chủ phòng bấm **🔄 Cái xoay vòng** hoặc **🎩 Đề xuất làm cái** một người; người đó phải bấm Đồng ý (máy thì nhận
  luôn). Chỉ đổi giữa hai ván.
- Cược S mỗi nhà con, trả bằng vàng nhân vật qua `HacLong.TienLen.Gold.settle/3` một lần khi ván xong (khóa
  `xd:<bàn>:<lúc mở>:<ván>`, nhật ký vàng lý do `TIENLEN`, ref `XIDACH <bàn>`). Nhà con cần `min_balance_mult`×S để ngồi và
  được chia; nhà cái cần `min_balance_mult`×S×số nhà con (thiếu thì không chia). Nhà con thiếu vàng ngồi ngoài ván đó.
- Thời gian lượt `turn_ms` (20 giây). Hết giờ: nhà con non thì rút, đủ thì dằn; nhà cái chưa đủ điểm thì rút, đủ thì xét hết.
- Rời bàn / mất kết nối quá `disconnect_ms` giữa ván: nhà con thua ×1; nhà cái thì mọi nhà con chưa xét thắng ×1.
- Máy chơi chỉ ở bàn cược 0 (nhà con rút dưới 16; nhà cái rút tới `bot_dealer_stop` rồi xét hết).
- Bài người khác chỉ gửi xuống khi đã lật (đã xét / bài đặc biệt / ván xong); nhà con thấy bài cái khi mình đã được xét.
  Quản trị ngồi bàn bấm 👁 xem bài cả bàn (chỉ mình thấy), ⛔ đóng bàn (ván đang chơi hủy, không trả tiền). Dùng chung mặt sau
  lá bài đã mua ở cửa hàng Tiến Lên và nút sáng / tối.

## Lần đăng nhập gần nhất, Tiến Lên lật bài cuối ván, Xì Dách khoe bài (2026-11-21, anh yêu cầu)

- **Tài khoản đã đăng ký** (quản trị): thêm "Đăng nhập gần nhất". Cột mới `users.last_login_at` (migration
  `20261121000000_users_last_login`), ghi ở dòng tài khoản mỗi lần vào game (kết nối kênh, `Accounts.touch_login/1`).
  Tài khoản chưa vào lại từ khi có cột hiện "chưa ghi nhận".
- **Tiến Lên**: ván xong, bài còn lại của mọi người lật lên cho cả bàn (cả người xem), hiện ở ghế như ô 👁 của quản trị
  (`Game.view/2` trả `revealed`).
- **Xì Dách khoe bài**: trong ván, bấm chọn một hoặc vài lá của mình rồi bấm "👀 Khoe … lá cho cả bàn"; cả bàn thấy các lá
  đó ngửa, lá còn lại vẫn úp (lệnh `show`). Khoe chỉ là để vui, không đổi kết quả. Ván mới thì hết khoe.
- **Xì Dách quản trị xem bài**: đã có từ bản đầu (nút 👁 mờ ở góc trên khi quản trị ngồi bàn, như Tiến Lên).

## Mặt sau lá bài mặc định Heo đất (2026-11-21, anh yêu cầu)

Tiến Lên và Xì Dách: mặt sau mặc định là **Heo đất** (trước là Cổ điển), có sẵn miễn phí cho mọi người (trước bán 400 × hệ số).
Cổ điển vẫn miễn phí; chọn món miễn phí giờ cũng ghi một dòng `tienlen_items` để nhớ lựa chọn. Máy chơi và người chưa chọn
hiện Heo đất. Ai đã mua và đang dùng mặt sau khác thì giữ nguyên.

## Sòng bài: Bà Chủ Sòng "Vào sòng", cửa hàng chung, bàn Xì Dách thật (2026-11-21, anh yêu cầu)

- Bà Chủ Sòng: nút **Vào sòng** (sảnh có tab 🃏 Tiến Lên / 🂡 Xì Dách / 🛍 Cửa hàng) và **🛍 Cửa hàng**; Menu đổi tên **Sòng bài**.
  Cửa hàng mặt sau lá bài là chung cho cả hai trò (`TL.shop()`), tiêu đề "Cửa hàng sòng bài".
- Xì Dách: bàn bầu dục ở giữa (mặt bàn chung quản trị đặt), bộ bài úp giữa bàn (số lá còn lại), ghế xếp quanh bàn, mình luôn
  ở dưới; 🎩 CÁI trên ghế nhà cái; lá bay từ bộ bài tới ghế khi chia / rút; tem Thắng / Thua / Hòa đóng dấu khi bị xét; tiền
  +/- nổi trên ghế khi ván xong; bài mình hiện to ở dưới bàn (bấm chọn lá để khoe). Trên 7 người thì ghế thu nhỏ.

## Xì Dách: Dằn / Dừng, chia bài theo vòng (2026-11-21, anh yêu cầu)

- 2 lá gọi **Dằn**, từ 3 lá gọi **Dừng** (nút, nhãn ghế, lý do phạt "Dằn non" / "Dừng non").
- Chia bài: lá bay theo vòng như chia thật (mỗi người 1 lá, 2 vòng, bắt đầu từ người ngồi sau nhà cái). Lớp lá bay nằm
  ngoài nội dung bàn nên máy chơi đánh nhanh (bàn vẽ lại) cũng không cắt ngang hiệu ứng.

## Xì Dách: giờ lượt nhà cái (2026-11-21, anh chọn A)

Lượt nhà cái = `dealer_turn_ms` (30 giây) + `dealer_per_player_ms` (3 giây) × số nhà con chưa xét, tối đa
`dealer_turn_max_ms` (60 giây); đặt lại sau mỗi lần cái rút / xét (`Room.turn_length/1`). Nhà con vẫn 20 giây. Hết giờ như cũ:
cái chưa đủ điểm thì server rút, đủ thì xét hết. Thanh thời gian theo độ dài lượt server gửi (`turn_ms_total`).

## Tiến Lên: bàn như thật, chia bài, đánh bài bay vào giữa (2026-11-21, anh yêu cầu)

- Bàn bầu dục (mặt bàn quản trị đặt), 4 ghế quanh bàn: mình dưới, phải / trên / trái theo thứ tự ngồi. Ghế hiện mặt sau bài xòe
  theo số lá còn lại.
- Giữa bàn: bộ vừa đánh ở trên, tối đa 4 bộ trước trong vòng nằm chồng lệch mờ dần bên dưới; hết vòng dọn bàn. Tới trắng: lật
  bài người tới trắng ở giữa bàn.
- Hiệu ứng: ván mới chia theo vòng từng lá tới mọi ghế (≈ 2 giây), bài mình lật ngửa dần; đánh thì các lá bay từ ghế (tay mình)
  vào giữa, chặt thì xoay mạnh + bàn rung. Lá bay ở lớp riêng nên bàn vẽ lại không cắt ngang. Chỉ là giao diện, luật không đổi;
  màn xem lại ván giữ kiểu cũ.

## Xì Dách: nhận làm cái thì thành chủ phòng; ghế tới lượt không bị đẩy lên trên iPad (2026-11-21, anh yêu cầu)

- Đồng ý đề xuất làm cái (cố định) thì nhận luôn chủ phòng (chia bài, thêm máy, đổi cách làm cái). Máy được chỉ định làm cái
  thì chủ phòng giữ nguyên (máy không làm chủ phòng).
- Lỗi iPad: luật `.tl-seat.current` (làm sáng ghế tới lượt của Tiến Lên) đặt `position: relative`, đè lên ghế Xì Dách nên ghế
  tới lượt rời chỗ. Ghế Xì Dách giữ `position: absolute`; e2e kiểm mọi ghế.

## Sòng bài: mất kết nối 30 giây vẫn còn trong ván, tự vào lại; Xì Dách có đủ nút chủ phòng như Tiến Lên (2026-11-21, anh yêu cầu)

- Tiến Lên và Xì Dách: mất kết nối / ra app khác giữa ván, vào lại trong `disconnect_ms` (30 giây, `RULES.tienlen` và
  `RULES.xidach`) thì vẫn còn trong ván; quá thì bị loại như cũ. Trong lúc vắng, tới lượt mà hết giờ thì server đánh thay như cũ.
- Tự vào lại, không cần bấm: kênh nối lại thì client ngồi lại bàn (`TL.rejoin` / `XD.rejoin`); trang bị tải lại thì lúc vào game
  client hỏi `resume` (server tìm bàn người chơi đang ngồi) và tự mở lại bàn. Quay lại app (trang hiện lại / có mạng lại) thì
  nối lại ngay, không đợi lượt chờ thử lại.
- Xì Dách bàn chờ: + Máy dễ / + Máy thường (máy dễ hay rút thêm ở 16–17, làm cái đủ điểm là xét luôn), 🔒 Ẩn khỏi sảnh,
  👥 Mời bạn (tin riêng `🂡 … [mã]`, người nhận có nút 🂡 Vào bàn), đổi mức cược (bàn có máy chỉ cược 0), mã bàn.

Đổi 2026-11-21 (anh yêu cầu): thời gian chờ vào lại bàn bài tăng từ 30 lên **60 giây** (`disconnect_ms` = 60000 ở `RULES.tienlen`, `RULES.xidach`).

## Xì Dách: ván đã chơi; thanh trên cùng sòng bài gọn trên điện thoại (2026-11-21, anh yêu cầu)

- Mỗi ván Xì Dách xong (có người thật) lưu ở bảng `xidach_games` (migration `20261121010000_xidach_games`, `HacLong.XiDach.Records`):
  bài cả bàn, điểm, kết quả, tiền +/-. Sảnh → 📜 Ván đã chơi (30 ván gần nhất) → Xem: đủ bài và kết quả cả bàn. Chỉ người đã ngồi
  trong ván xem được. Không có xem lại từng bước như Tiến Lên (Xì Dách ít nước, xem bài cuối là đủ).
- Thanh trên cùng (cả hai trò, mọi màn): hàng 1 luôn một dòng (‹ Bản đồ, tên, nút sáng / tối), hàng 2 các nút (📜 Ván đã chơi,
  Sảnh, Rời bàn…) canh phải; màn rộng gộp một dòng. Sảnh chung tên "🎴 Sòng bài"; tab Tiến Lên / Xì Dách / Cửa hàng chia đều.

## Tiến Lên: bỏ thổi bài, ném đồ bay giữa hai ghế, sửa lố khung trên điện thoại (2026-11-21, anh yêu cầu)

- Bỏ nút Thổi bài (lệnh `blow` ở server vẫn còn nhưng không còn nút gọi).
- Ném đồ: món bay theo đường cong (xoay vòng) từ ghế người ném tới ghế người nhận, tới nơi mới hiện dấu trên ghế (cả bàn thấy).
- Ghế xòe tối đa 7 mặt sau + số lá (không lố khung ghế); ghế đang mở menu ném đồ nằm trên các ghế khác.

## Xì Dách đồng bộ Tiến Lên: thanh trên, âm thanh, biểu cảm, ném đồ, chat bàn (2026-11-21, anh yêu cầu)

- Tiêu đề bàn chỉ "🂡 Xì Dách"; mã bàn, ván, cược ở dòng thông tin bên dưới (như Tiến Lên). Nút: 👁 (quản trị), ⛔ (quản trị),
  🔊 / 🔇 âm thanh, Sảnh / Rời bàn (đang xem: Thôi xem).
- Hàng biểu cảm, 💬 Chat bàn (câu có sẵn + gõ chữ, cấm chat thì không gửi được), bấm ghế người khác để ném đồ: dùng chung
  `HacLong.TienLen.Chat` / `Throws`, tốn vàng như Tiến Lên (`Gold.spend`, lý do `throw`); món bay từ ghế người ném tới ghế người nhận.

- 2026-11-21: lời mời làm cái hiện ngay dưới thanh tiêu đề (khung vàng nhấp nháy, dính trên cùng khi cuộn), kêu + rung lúc tới; người
  mời thấy dòng "Đang chờ … trả lời".

## Mặt sau lá bài, mặt bàn giống repo Tiến Lên (2026-11-21, anh yêu cầu)

- Mặt sau mua ở cửa hàng có biểu tượng của món nằm giữa lá như repo (🐷 Heo đất, 🐱 Mèo ú, 🧧 Bao lì xì, 🐉 Rồng vàng…; `RULES.tlBackIcons`
  lấy từ `TienLen.Shop.items/0`), co theo cỡ lá. Mặt bàn quản trị đặt: hình trang trí (🧧 🌸, 🏮 🐇…) nằm trong bàn bầu dục (trước
  bị đẩy ra góc ngoài bàn), ở cả Tiến Lên và Xì Dách.

## Sòng bài: chế độ Tết (2026-11-21, anh duyệt A + B + C2)

- **Bật / tắt** (`HacLong.TienLen.Tet`, `RULES.tet`): quản trị → "🧧 Sòng bài: chế độ Tết" chọn Tự động / Bật ngay / Tắt (lệnh
  `tet_mode`, dòng `admin_log` cuối là trạng thái lưu lại). Tự động: `auto_from`–`auto_to` theo ngày Việt Nam (2027-01-30 → 2027-02-15,
  23 tháng Chạp → mùng 10 Tết Đinh Mùi). Năm sau chỉ cần sửa hai ngày này.
- **A. Giao diện** (chỉ lúc Tết): sảnh / bàn đổi màu Tết (tối: đỏ son viền vàng; sáng: hồng điều nhạt), dải chúc chạy chữ ở sảnh,
  câu đối hai bên (màn rộng), đèn lồng lắc lư (màn rộng), hoa mai / đào rơi (nút 🌸 bật tắt, lưu ở máy; máy chọn giảm chuyển động thì
  không rơi). Mặt bàn mặc định (nỉ xanh) tự thành **Chiếu hoa ngày Tết**; quản trị chọn mặt bàn khác thì giữ. Cửa hàng thêm mặt bàn
  Chiếu hoa, Mâm ngũ quả và mặt sau 🐐 Dê vàng Đinh Mùi, 🎍 Bánh chưng, 🧧 Câu đối đỏ, 🧨 Pháo tép (bán quanh năm). Bà Chủ Sòng chào
  Tết. Biểu cảm thêm 🧧 🎆 🐐 🌸, câu chat có sẵn thêm câu chúc Tết.
- **B. Hiệu ứng** (`priv/static/js/tetfx.js`, chỉ hình / tiếng, không đụng vàng, chỉ lúc Tết): hết ván Tiến Lên / tới trắng → pháo
  hoa + pháo giấy + trống lân; chặt heo → heo đất vỡ, xu văng; Xì Dách xì bàng / xì dách / ngũ linh thắng → bao lì xì bung + "Phát
  tài!", mình thắng lớn → pháo hoa; chia bài có vệt hoa mai; đồ ném Tết 🧨 Pháo tép (nổ lép bép), 🍊 Quýt Tết, 🧧 Bao rỗng (chọc). Tiếng
  pháo hoa / pháo tép / trống lân tự tổng hợp bằng Web Audio (`sound.js`), không dùng file nhạc.
- **C2. Lì xì thật trong ván** (`HacLong.TienLen.Lixi`, bảng `lixi_log`): bấm ghế người thật trong bàn → hàng 🧧 Lì xì 10.000 /
  50.000 / 200.000 → xác nhận → người gửi mất, người nhận được (một lần, `Gold.settle`, ref `LIXI`), cả bàn thấy bao lì xì bay sang
  và "+số vàng"; người nhận có thông báo. Chỉ lúc Tết, không lì xì máy / chính mình. Mỗi ngày (giờ Việt Nam) gửi tối đa 500.000, nhận
  tối đa 1.000.000; 3 giây một lần. Các số ở `RULES.tet.lixi`.

- 2026-11-21: menu ném đồ / lì xì thành khung nổi cố định giữa dưới màn hình (tên người nhận, nút ✕, món tự xuống dòng), không còn
  nằm dưới ghế nên không tràn ngang khi ghế ở mép (Tiến Lên + Xì Dách).

## Sòng bài: chat như trên bản đồ, bong bóng trên ghế; mặt sau xòe chỉ lá trên cùng có hình (2026-11-21, anh yêu cầu)

- Bỏ mục chat dưới cùng bàn. Nút tròn 💬 nổi ở góc dưới phải (như bản đồ): khung biểu cảm, câu có sẵn, ô gõ; gửi xong tự đóng.
  Tin của người (như máy chơi) hiện bong bóng trên ghế người nói ~5 giây (server gắn `seat` vào tin chat). Tiến Lên + Xì Dách.
- Mặt sau xòe trên ghế / bộ bài giữa bàn: chỉ lá trên cùng hiện biểu tượng (trước mỗi lá một con heo, chồng lên nhau).

## Tết: Làng trang trí, giao thừa, máy chơi nói câu Tết, quản trị bật / tắt từng mục (2026-11-21, anh duyệt 2 + 3 + 5)

- Ba mục chạy khi đang Tết, quản trị bật / tắt từng mục ở ô "🧧 Sòng bài: chế độ Tết" (lệnh `tet_features`, mặc định bật); đổi
  chế độ / mục thì phát ngay cho mọi người đang online (`Tet.broadcast/0`, kênh `tet`), không cần tải lại.
- **Làng trang trí Tết** (`village`): cây nêu giữa quảng trường, đèn lồng lắc lư trên 4 cột đèn, chậu mai / đào quanh đài phun nước,
  câu đối hai bên cửa nhà, mâm ngũ quả (`RULES.tet.village_decor`: ô, hình); chỉ vẽ, không chắn đường. NPC ở Làng chào Tết nửa số lần
  (`npc_greetings`).
- **Giao thừa** (`countdown`): trước `giao_thua` (2027-02-05T17:00Z = 0h mùng 1 giờ Việt Nam) `countdown_hours` giờ, đồng hồ đếm ngược
  hiện trên đầu màn hình (theo giờ server); 0h pháo hoa khắp màn hình `fireworks_seconds` giây + "Chúc mừng năm mới". Vào game lúc
  đang bắn vẫn xem phần còn lại. Quản trị có nút 🎆 Bắn pháo hoa thử (mọi người đang online thấy, lệnh `tet_fireworks`).
- **Máy chơi Tiến Lên nói câu Tết** (`bots`): nửa số câu là câu Tết theo tình huống (`RULES.tet.bot_lines`).

## Bầu Cua Tôm Cá (2026-11-21, anh yêu cầu)

- Trò thứ ba trong sòng Bà Chủ Sòng (tab 🦀 Bầu Cua). Mở khi quản trị chọn **Mở**, hoặc **Tự động** theo lịch Tết (mặc định); **Đóng**
  thì ẩn tab (lệnh `baucua_mode`, `Tet.baucua_open?/0`).
- Luật (`HacLong.BauCua.Game`): nhà cái lắc 3 hột; đặt X vào ô, ô ra N hột ăn X × N, không ra mất X. Nhà cái là chủ bàn.
- Bàn (`HacLong.BauCua.Room`, `RULES.baucua`): **cược vàng** (người thật; mỗi người đủ vàng cho tiền mình đặt; nhà cái đủ vàng cho
  3 × tổng ô bị đặt nhiều nhất; trả một lần mỗi ván qua `Gold.settle`, ref `BAUCUA`) hoặc **chơi vui** (xu ảo 10.000 mỗi người,
  hết xu xin lại; có máy chơi tự đặt). Đặt cược 20 giây từ chip đầu tiên, nhà cái bấm Lắc sớm được; lắc 2,6 giây; xem kết quả 6 giây.
  Mỗi ván đặt tối đa 1.000.000. Chip vàng 1k / 5k / 10k / 50k / 100k; xu 10 / 50 / 100 / 500 / 1k.
- Giao diện (`baucua.js`): chiếu đỏ viền vàng, 6 ô có hình vẽ SVG riêng (bầu, cua, tôm, cá, gà, nai), đĩa sứ men lam + bát úp,
  chip theo mệnh giá; chip bay từ ghế lên ô, bát lắc lạch cạch, mở bát hột bật ra, ô ra hột sáng + ×N, ô trượt tối, tiền bay về ghế,
  ba hột giống nhau bắn pháo hoa; dải các lần lắc gần đây; màu Tết + hoa rơi.

## Tết: chọn ngày, máy chơi nói câu Tết cả ba trò, ô quản trị không tràn (2026-11-21, anh yêu cầu)

- Ô quản trị Tết thêm **Từ ngày / Tới ngày** (chế độ Tự động) và **Mùng 1 Tết** (giao thừa = 0h ngày đó giờ Việt Nam), lưu cùng
  lệnh `tet_mode` (`Tet.range/0`; chưa đặt thì theo `RULES.tet`).
- Mục "máy chơi nói câu Tết" áp cho Tiến Lên, **Xì Dách** (lúc chia, lúc bị xét, xì bàng / xì dách / ngũ linh; `bot_lines_xd`) và
  **Bầu Cua** (lúc đặt, lúc mở bát; `bot_lines_bc`), hiện bong bóng trên ghế.
- Ô quản trị Tết sắp lại cho điện thoại: nút tự xuống dòng, chữ ngắn, không tràn ngang.

- 2026-11-21: khung chat sòng bài (Tiến Lên, Xì Dách) nằm ở lớp riêng gắn vào body, chỉ tạo khi mở / xóa khi đóng: bàn vẽ lại (có người
  đánh, rút bài) không còn làm mất ô đang gõ hay bật tắt bàn phím điện thoại.

- 2026-11-21 (anh yêu cầu): Bầu Cua đặt cược **40 giây**; xong ván dừng ở màn kết quả, **nhà cái bấm 🎲 Ván mới** mới sang ván (`Room.next_round/2`);
  thanh thời gian nền sáng, vàng → xanh, 10 giây cuối nhấp nháy (trước trùng màu chiếu đỏ).

- 2026-11-21 (anh yêu cầu, thay luật trên): **nhà cái lắc trước** (úp bát) rồi mới cho đặt. Đặt xong bấm **✅ Sẵn sàng** (không đặt
  thêm / bỏ cược được nữa); hết `bet_ms` (**30 giây**) thì ai chưa bấm cũng tự sẵn sàng, kể cả chưa đặt. Cả bàn sẵn sàng thì nhà cái
  bấm **🔓 Mở bát**; xong nhà cái bấm **Lắc ván mới**. Cả bàn sẵn sàng mà nhà cái không bấm sau `open_ms` (**20 giây**, anh chốt
  2026-11-21) thì tự mở bát, tránh bàn đứng khi nhà cái treo máy. Nhà cái rời trước khi mở bát: bỏ ván, chưa ai
  mất gì. Máy chơi đặt rồi tự sẵn sàng. Bỏ `result_ms` và `Room.next_round/2`.

- 2026-11-21 (anh chọn 2, 3, 5 trong đề xuất):
  - **Giới hạn từng ô** thay mức trần 1M mỗi ván: mỗi người mỗi ô `cell_min`..`cell_max` = **1k–1M vàng** (chơi vui
    `fun_cell_*` = 10–10.000 xu, em tự chọn theo xu đầu 10.000). Bỏ `max_bet_total`.
  - **Nhà cái cố định / xoay vòng** (chọn lúc mở bàn, nhà cái đổi giữa hai ván). Xoay vòng: mở bát xong chuyển cái (và chủ bàn)
    cho người thật kế tiếp theo thứ tự ngồi; máy không làm cái. **Bán cái / 🎩 Đề xuất làm cái** như Xì Dách: giữa hai ván nhà cái
    mời một người thật, người đó **Đồng ý** mới thành nhà cái (cố định); dải mời nằm trên cùng, có chuông + rung. Lắc ván mới hay
    người mời / được mời rời bàn thì bỏ lời mời.
  - **Mở hé bát** (chỉ hiển thị, server không đổi): bát hé dần, hột lộ từng con mỗi 0,8 giây ("lên lên!"); lộ đủ 3 hột mới sáng ô,
    hiện ăn / thua và lịch sử.

## Bầu Cua: ván đã chơi; cửa hàng có tab Bầu Cua (2026-11-21, anh yêu cầu)

- Mỗi lần mở bát (có người thật) lưu ở bảng `baucua_games` (migration `20261121030000_baucua_games`, `HacLong.BauCua.Records`): 3 hột,
  tiền đặt từng ô, ăn / thua của cả bàn, loại bàn. Sảnh Bầu Cua → 📜 Ván đã chơi (30 ván gần nhất) → Xem. Chỉ người đã ngồi trong ván
  (kể cả nhà cái) xem được.
- Màn cửa hàng dùng chung dải tab sảnh (Tiến Lên / Xì Dách / Bầu Cua khi đang mở / Cửa hàng).

## Sòng bài: bỏ NPC Bà Chủ Sòng, chỉ mở khi quản trị mở (2026-11-21, anh yêu cầu)

- Bỏ NPC **Bà Chủ Sòng** khỏi Làng (`priv/maps/village.json`, id `dealer`); vào sòng chỉ qua **Menu → Sòng bài**.
- Quản trị → ô "Sòng bài: chế độ Tết" → **🎴 Sòng bài: Mở / Đóng** (lệnh `casino_mode`, lưu ở `admin_log`; mặc định **Đóng**).
  Đóng: nút Sòng bài trong Menu ẩn (đổi ngay cho người đang online), server từ chối `tl` / `xd` / `bc` (sảnh, mở bàn, vào bàn).
  Người đang ngồi / đang xem bàn vẫn chơi tiếp, rời bàn, xem lại ván được; quản trị luôn vào được để quản lý bàn.
- 2026-11-21 (anh yêu cầu): Bầu Cua có nút **👁 xem ẩn** của quản trị như Tiến Lên / Xì Dách (nút mờ trên thanh bàn, chỉ quản trị
  đang ngồi bàn): thấy 3 hột dưới bát lúc đang lắc / đặt cược (`Room.peek/1`, op `peek`); chưa lắc hoặc đã mở thì không có gì.
- Câu đối Tết: chữ luôn một cột (không rớt sang cột hai trên laptop màn thấp), cỡ chữ co theo chiều cao màn; màn thấp hơn 520px thì ẩn.

## Rà bản dịch tiếng Anh và bộ tên mới (2026-11-21, anh yêu cầu)

- Chạy lại `scripts/i18n_extract.py` (source.json đã cũ: 3124 → 3825 mẫu câu); dịch thêm 720 câu + 33 tên cho các tính năng mới.
- `i18n.js` khớp thêm: emoji đầu / cuối câu, giờ / phân số ("16:00", "0/1") là một chỗ trống, chú thích ngoặc cuối câu
  ("(cấp 1)") tách riêng, mẫu lỏng một chỗ trống chỉ cần 4 chữ cố định. Chữ ghép lúc chạy có khóa riêng trong en.json.
- Kiểm: `e2e/i18n_sweep.mjs` đi mọi tab, mục Menu, NPC ở Làng (từng thẻ), sòng bài, Quản trị; gom chuỗi tiếng Việt gốc
  (`tmp/e2e/i18n_vi_strings.json`) rồi `node scripts/i18n_check.cjs` dịch thử từng chuỗi. Kết quả: 1699 chuỗi, còn sót 0.
  Giữ tiếng Việt trong bản tiếng Anh: tên trò chơi (Tiến Lên, Xì Dách, Bầu Cua), Tết, địa danh, tên người (Bà Tư…).
- Bộ tên mới: thêm `en_terms` đổi tên lớp tiếng Anh gốc MU (Dark Knight / Dark Wizard / Fairy Elf / Magic Gladiator →
  Swordsman / Sorcerer / Fairy / Gladiator), Dark Raven, Berdysh, Guardian Spirit; sửa 4 tên mới tiếng Anh trùng tên MU
  (Skull / Serpent Shield, Serpent Crossbow, Tiger Bow); thêm nhóm "Tên bộ giáp" (46 bộ, dòng "Bộ X 3/5"). Quét bộ tên
  mới ở cả tiếng Việt và tiếng Anh: không còn tên MU gốc.

## Sửa lỗi: bot đứng ở Lão Hỗn Nguyên cả ngày (2026-11-22, anh báo)

- Nguyên nhân (từ "Bot pha Excellent" / "Bot nâng đồ đủ kiểu" 2026-11-20): bot gửi **món đang mặc** vào Máy Hỗn Nguyên
  (Pha Excellent, Pha May mắn), nhưng máy chỉ nhận món trong túi (`Chaos.gear_input`: "Tháo … ra trước đã"). Server từ
  chối, không tốn gì, điều kiện vẫn đúng nên nhịp sau bot làm lại. Việc rèn đứng trước chuyển sinh và mọi việc khác, nên bot
  có món +5 trở lên thiếu dòng (đa số bot +11) đứng ở Lão Hỗn Nguyên mãi, không chuyển sinh, không đi đánh. Gỡ kẹt chỉ đưa
  về Làng nên không gỡ được.
- Sửa (chỉ bot, luật game không đổi): ở Lão Hỗn Nguyên bot **tháo** món ra (`chaos_line_job`), bước `line_combine/2`
  (đứng trước bước mặc đồ, như `wing_combine`) pha Excellent rồi May mắn khi đủ nguyên liệu; hết nguyên liệu / đủ dòng thì
  bước mặc đồ mặc lại. Test đi trọn luồng qua `Chaos.combine`.

## Bot rèn có giới hạn thời gian; sửa vòng tháo / mặc vũ khí tay trái (2026-11-22, anh yêu cầu)

- Vẫn còn ~6 bot đứng ở Lão Hỗn Nguyên sau bản sửa trước: lớp cầm 2 vũ khí (dk, dw, mg) có vũ khí tay trái ở ô khiên; bot
  tháo ra để pha dòng nhưng `line_combine/2` chỉ xét ô vũ khí (đang có đồ) nên không pha, bước mặc đồ mặc lại tay trái,
  rồi lại tháo… Mọi lệnh đều thành công nên gỡ kẹt không bắt được. Sửa: xét đúng ô sẽ mặc lại (`"hand" => "left"` → ô khiên).
- Thêm giới hạn (anh yêu cầu): `bots.forge.session_max_min` = 10 — rèn liên tục (ép, pha dòng, ghép cánh…) quá 10 phút
  thì nghỉ rèn `cooldown_min` = 30 phút (`Brain.decide` nhận `no_forge`, bước mặc đồ mặc lại món đang tháo), đi luyện /
  sự kiện / chuyển sinh rồi mới quay lại. Hết ngọc, vàng thì tự hết việc rèn.
- Mô phỏng: `MIX_ENV=test mix run --no-start scripts/balance/bot_forge_loop.exs [số bot] [số bước]` chạy việc rèn của
  Brain qua chính `Commands` của server, in lệnh bị từ chối và vòng tháo / mặc (40 bot: 0 / 0; rèn xong trong 3–81 bước).

## Giới hạn ván đã chơi (2026-11-22, anh chọn A)

- Bảng \`tienlen_games\`, \`xidach_games\`, \`baucua_games\`. \`HacLong.GameHistory\` dọn mỗi đêm lúc \`game_history.prune_hour\`
  (4 giờ) giờ Việt Nam: xóa ván cũ hơn \`keep_days\` (30) ngày, hoặc không còn trong \`keep_per_player\` (50) ván gần nhất của
  bất kỳ người chơi thật nào trong ván đó (ván chung chỉ mất khi người cuối cùng còn giữ nó đã chơi thêm đủ 50 ván).
- Danh sách "Ván đã chơi" mỗi trò hiện đúng 50 ván gần nhất (trước: Tiến Lên 20, Xì Dách / Bầu Cua 30).
- Dọn tay: \`bin/hac_long eval 'HacLong.Release.prune_games()'\`. Tắt khi chạy test (\`config :hac_long, :game_history, auto: false\`).
- Cùng đợt: ngày giờ ván đã chơi gửi dạng UTC ("…Z"); Tiến Lên hết "Invalid Date", Xì Dách / Bầu Cua hết lệch 7 tiếng.

## Bot chuyển sinh tới 100 lần (2026-11-22, anh yêu cầu)

- `bots.max_rebirths`: 25 → 100. Luật chuyển sinh của bot không đổi (như người: hạ lại chúa tể vùng cuối, tối đa
  `rebirth_per_day` lần / ngày), chỉ nâng trần.

## Xì Dách: 👁 quản trị thấy lá sắp bốc (2026-11-22, anh yêu cầu)

- Nút 👁 xem ẩn của quản trị (đang ngồi bàn) thấy thêm 5 lá trên cùng của bộ bài giữa bàn, đánh số 1–5 theo thứ tự rút,
  hiện ngay trên bộ bài; cập nhật sau mỗi lần rút. Chỉ máy quản trị thấy (`Room.peek/2` → `%{hands, deck}`).

## Bật / tắt bot (2026-11-22, anh yêu cầu)

- Quản trị → Bản đồ → 🤖 Bot: **Tắt bot** thì mọi bot thoát game như người đóng trình duyệt (tắt tab, phiên tự lưu rồi
  đóng) và dừng hẳn; không bot nào chạy cho tới khi **Bật bot** (khởi động lại đủ `HL_BOTS` bot). Tài khoản, nhân vật,
  đồ, vàng của bot giữ nguyên trong database.
- Trạng thái là dòng `admin_log` op `bots_on` mới nhất (`params.on`), giữ qua khởi động lại server (`HacLong.Bots.on?/0`).


## Đánh người: khiên kỹ năng (anh chọn A, 2026-11-22)
- Đo bằng `scripts/pvp/rebirth_matrix.exs` (4 lớp tối đa, CS 10/20/30/50): Tiên Nữ thắng 54–61% nhờ khiên Phúc Lành.
  Hồi máu kỹ năng khi đánh người đã × `pvp.heal_mult` 0.5, hút máu theo sát thương (đã nhỏ theo `dmg_mult`), nhưng khiên
  vẫn đỡ đủ 30% máu tối đa trong khi sát thương lên người chỉ × 0.2 → khiên mạnh gấp ~5 lần so với đánh quái.
- Khi đánh người, lượng khiên của kỹ năng × `pvp.shield_mult` 0.5 (bằng `heal_mult`); đánh quái giữ nguyên.
- Thử 0.2 / 0.35 / 0.5: Tiên Nữ còn 20% / 24–35% / 36–44%. Chọn 0.5. Lệch còn lại (Phù Thủy mạnh nhất, Đấu Sĩ yếu ở CS 50)
  do bảng `class_taken_by_rebirth` chỉ chỉnh tới CS 10 — việc của đề xuất B.

## Đánh người: hệ số lớp tới CS 100 (anh chọn B, 2026-11-22)
- `pvp.class_taken_by_rebirth` thêm mốc 15, 20, 30, 50, 100 (giữa hai mốc dùng mốc dưới, quá 100 dùng dòng 100);
  `scripts/pvp/build.exs` `Max.tier` dựng nhân vật tối đa đúng số chuyển sinh ở mốc quá hồ sơ (trước đây mọi mốc > 10 là CS 10).
- Sau khiên × 0.5 cả bảng cũ lệch 16–50% ở mọi mốc → chỉnh lại cả 16 mốc bằng `TUNE=1 ITERS=10 scripts/pvp/tune.exs`
  (kiểm lại seed 1: lệch còn 3–15%, chỉ CS 1 / 9 / 50 hơi quá 10%). Đấu trường (`class_taken_arena_by_rebirth`) giữ nguyên.

## Võ Đường: vòng tròn hình nhân chạy nền (2026-11-22)
- Lỗi: trang Quản trị gọi `training_rr` rồi chờ trả lời, trình duyệt chỉ chờ 10 giây; vòng tròn mặc định (CS 10, Điển hình,
  6 trận) mất ~10,5 giây, 20 trận ~35 giây → "Mất kết nối, thử lại." dù server vẫn chạy.
- Sửa: server trả lời ngay "đang chạy", chạy nền (`Training.start_round_robin/1`, mỗi lúc một vòng trên server, vòng thứ hai bị
  từ chối), xong gửi kết quả về thành thông báo. 12 cặp lớp đánh song song (`Task.async_stream`): nhanh hơn ~3 lần.
  e2e `e2e/training_rr.mjs`.

## Võ Đường / Đấu trường: đối thủ máy (`battle.mirror`) sửa 3 lỗi lệch (2026-11-22)
- Đo `scripts/pvp/vo_duong_vs_slay.exs` (cùng bộ nhân vật, đánh kiểu Võ Đường và kiểu đồ sát): hai nhân vật giống hệt,
  người thách đấu thắng 90–100% (đồ sát ~50%).
- Lỗi 1, chính: phản sát thương (Excellent) của người thách đấu đánh lại đối thủ máy 2 lần (bản sao trong trận riêng của đối
  thủ máy phản, rồi `mirror_strike` phản thêm). Sửa: `Engine.mirror` đặt `reflect: 0` cho bản sao, chỉ phản 1 lần theo sát
  thương thật. Sau sửa: người thách đấu thắng 40–80% (20 trận mỗi lớp), vòng tròn 51–61%.
- Lỗi 2: Võ Đường, bản sao người thách đấu (hình nhân đánh vào) dùng bảng hệ số lớp Đấu trường. Sửa: `Training.copy/2`
  (luật đồ sát cả hai chiều), dùng ở `Session` và vòng tròn.
- Lỗi 3: ảnh bộ (buff né, Tinh Linh Hộ Vệ) không làm bản sao né thêm trong trận với đối thủ máy (đồ sát có `pvp_aim`).
  Sửa: `aim_dodge` hai chiều trong `mirror_strike`.
- Lỗi 1 và 3 cũng có ở Đấu trường (cùng `battle.mirror`): Đấu trường đổi theo, bảng `class_taken_arena_by_rebirth` có thể cần
  chỉnh lại (`PVP=arena scripts/pvp/tune.exs`).
- Còn khác do luật trận: Võ Đường / Đấu trường hai bên ra đòn cùng vòng (mình trước, máy sau), đồ sát luân phiên lượt; và bộ
  hình nhân Võ Đường khác bộ chỉnh bảng (mức Tối đa dắt Hắc Long Chân Thân, bộ chỉnh bảng dắt Long Vương; mức Điển hình CS 10
  theo hồ sơ, bộ chỉnh bảng CS 10 là đồ tối đa).

## Võ Đường: vòng tròn theo luật đồ sát; bộ chỉnh bảng dắt Hắc Long Chân Thân (anh chọn A + B, 2026-11-22)
- B: vòng tròn hình nhân ở trang Quản trị đánh bằng `HacLong.Game.SlayDuel` (đúng đường đồ sát: hai bên đều đánh như
  người, luân phiên lượt, đòn mở màn, hiệu ứng chéo, bình máu dưới 50%, bình mana khi hết MP) — cùng cách với
  `scripts/pvp/sim.exs` `SlaySim` (`POT=1`) mà `tune.exs` dùng. Trận Võ Đường người chơi tự đánh vẫn là đối thủ máy.
  Mốc CS mô phỏng 0..`training.max_k_limit` (100), không phụ thuộc mốc chọn được ở Võ Đường; ô chọn nhanh các mốc của bảng
  + ô gõ số. Số trận mỗi chiều tới 50 (mặc định 20; 20 trận còn dao động ~±10%).
- A: `scripts/pvp/build.exs` `Max.build` dắt `training.max_pet` (Hắc Long Chân Thân cấp tối đa) như hình nhân Tối đa
  (trước Long Vương). Với thú này bảng cũ lệch 47–50% ở CS ≥ 10 (Tiên Nữ gần như không thắng) → chỉnh lại các mốc 10, 15,
  20, 30, 50, 100: lệch còn 3–10%. Mốc 0–9 (đồ theo hồ sơ người chơi) giữ nguyên.
- Kiểm bằng vòng tròn ở trang Quản trị (Tối đa, 20 trận): CS 10/15/20/30/50/100 mỗi lớp 33–63%, khớp `tune.exs` trong
  phạm vi dao động.

## Đấu trường: chỉnh lại hệ số lớp tới CS 100 (anh duyệt C, 2026-11-22)
- Sau khi sửa đối thủ máy (phản sát thương 2 lần, ảnh bộ), bảng `pvp.class_taken_arena_by_rebirth` cũ lệch 18–50% → chỉnh
  lại cả 11 mốc 0–10 và thêm 15, 20, 30, 50, 100 như bảng đồ sát (`PVP=arena TUNE=1 ITERS=10 scripts/pvp/tune.exs`):
  lệch còn 2–11% (kiểm lại seed 1). Mốc ≥ 10 đo với bộ dắt Hắc Long Chân Thân.

## Quản trị: quái thích ứng không mức trần; thẻ Sòng bài riêng (anh yêu cầu 2026-11-24)
- Quái thích ứng: bỏ mức trần ở các ô (trước: mục tiêu 0–20, trần máu 1–5, trần công 1–3, trùm vùng / chúa tể 0–30). Chỉ giữ
  mức sàn: số lượt ≥ 0 (0 = tắt), trần máu / công ≥ 1 (dưới 1 quái yếu đi, ngược ý "thích ứng"). `Adaptive.limits/0`.
- Trang Quản trị: thẻ mới "🎴 Sòng bài" gồm nút Sòng bài trong Menu (mở / đóng) và mặt bàn Tiến Lên, Xì Dách (trước là
  thẻ riêng "🃏 Sòng bài: mặt bàn"). Thẻ "🧧 Sòng bài: chế độ Tết" còn chế độ Tết và Bầu Cua (mở theo lịch Tết).
  e2e `e2e/admin_casino_adapt.mjs`.

## Bộ tên mới: tên ngọc bị cắt, tên mới chứa tên MU (anh yêu cầu 2026-11-24)
- Bộ tên mới đổi theo nguyên tên, nên chỗ nào cắt / rút gọn tên thì tên MU lọt ra. Sửa: bảng quà Huyết Nguyệt (Quản trị) bỏ
  cắt "Ngọc "; mô tả công thức `chaos.json`, mô tả Ngọc Hỗn Nguyên (`items.json`), câu thoại NPC (`village.json`) ghi đủ tên
  ngọc; bản tiếng Anh dùng "Jewel of …" đầy đủ, `en_terms` thêm số nhiều "Jewels of …"; bản đồ thế giới dịch / đổi tên
  trước rồi mới cắt cho vừa ô.
- Tên mới không được chứa tên MU khác: "Fierce Tiger Bow" → "Tigerclaw Bow" (chứa "Tiger Bow"), "Shifting Thunder Staff" →
  "Shifting Storm Staff" (chứa "Thunder Staff"), thêm "Nỏ Tổng Lãnh Thiên Thần" → "Nỏ Sứ Giả" / "Herald's Crossbow" (trước
  thành "Nỏ Thánh Sứ", chứa "Nỏ Thánh"). Kiểm toàn bộ 1363 tên dữ liệu: không tên mới nào còn chứa tên MU.
- `e2e/i18n_sweep.mjs`: lượt bộ tên mới rà cả trang Quản trị và mảnh tên ngọc bị cắt.

## Bỏ dòng "Người đầu tiên thuần phục Hắc Long" ở màn đăng nhập (anh yêu cầu 2026-11-24)
- Màn đăng nhập / tạo / chọn nhân vật chỉ còn hình Hắc Long; bỏ `window.HAC_FIRST` (trang chủ không đọc `rare_pets` nữa) và
  CSS `.hac-first`. Bia Hắc Long ở đồi và thông báo cả server khi thuần phục vẫn giữ.

## Cấp tối đa 100 (anh chọn B, 2026-11-24)
- `character.max_level` 50 → 100: chuyển sinh khi đạt cấp 100. Bản đồ, quái thường, đồ giữ nguyên (quái tới cấp 50, đồ
  yêu cầu tới cấp 45, anh: "để mặc item giữ như hiện tại"). Công thức kinh nghiệm giữ nguyên, điểm mỗi cấp giữ nguyên, thưởng
  chuyển sinh giữ nguyên, vẫn 2 lần / ngày.
- Cấp 51–100 luyện ở vùng tự do (quái theo cấp người đánh, `CsScale.free_level` chặn ở cấp tối đa), Tháp, sự kiện (sự kiện
  chia tầng theo cấp: quá 50 dùng tầng cuối). Bot quá cấp quái bản đồ thường chỉ chọn vùng tự do (`Brain.target_map`), mỗi
  bot một bản đồ.
- Mô phỏng hành trình (`mix hac_long.journey --cls dk --rebirths 3 --seed 1`): một vòng chuyển sinh 382–676 trận → 826–1487
  trận (≈ 2,2 lần; quái vùng tự do cấp cao cho nhiều kinh nghiệm hơn), gần như không chết thêm.
- Hình nhân Võ Đường, bộ đo đồ sát (`scripts/pvp/build.exs`), nhân vật tối đa của quản trị (`admin_max_build.level`) dựng ở
  cấp tối đa. Báo cáo hành trình: nhóm cấp 51–100 đúng nhãn (nhóm "cày" tách riêng `:farm`).
- Sau khi lên cấp 100 (anh duyệt chỉnh lại, 2026-11-24): nhân vật cấp 100 nhiều điểm hơn (Đấu Sĩ 7 điểm / cấp so với 5),
  bảng cũ lệch tới 36% (đồ sát) / 37% (Đấu trường), Đấu Sĩ mạnh, Tiên Nữ yếu → chỉnh lại cả 16 mốc hai bảng với nhân vật
  cấp 100: Đấu trường lệch còn 2–11%, đồ sát 3–14% (chỉnh thêm lượt 2: CS 4 → 6%, CS 7 → 8%; CS 1, 2, 5, 6, 20 còn 11–14%, chỉnh một hệ số mỗi lớp không giảm thêm được).

## Cấp tối đa 100: quái vùng tự do (anh chọn giữ ×1, chỉnh được ở Quản trị, 2026-11-25)
- Mô phỏng hành trình 10 lần chuyển sinh: chỉ số quái tính theo cấp (máu 170 + 26L + 0,6L², công 10 + 6,4L) nên quái vùng
  tự do cấp 71–100 vượt sức người chơi (đồ dừng ở cấp yêu cầu 50): Kiếm Sĩ chết 11 (cấp tối đa 50) → ~300 lần.
- Hệ số `free_stat_slope`: quái vùng tự do cấp L > `free_stat_from` (50) tính máu / công / thủ ở cấp 50 + hệ số × (L − 50)
  (`stat_level`); cấp hiện, kinh nghiệm (`xp_level`), vàng giữ theo L. Kiếm Sĩ, trung bình 3 seed: ×1 → 15 317 trận / 297
  chết; ×0,5 → 14 046 / 71; ×0,3 → 13 353 / 16; ×0 → 12 338 / 33.
- Anh chọn giữ ×1 (mặc định `rules.json`), quản trị chỉnh được trong thẻ Quái thích ứng, không giới hạn trên / dưới (lưu ở
  `admin_log` op `free_stat_slope`, giữ qua khởi động lại; cấp tính chỉ số tối thiểu 1 khi hệ số âm).

## Đồ sát: đo bằng nhân vật chơi thật (2026-11-25, anh chọn "làm 1"; bảng giữ nguyên, chờ anh chọn hướng)
- Hành trình tới CS 100 (`scripts/balance/journey_cs100.exs`, 4 lớp, seed 1): đồ sát giữa 4 nhân vật đồ thật cùng mốc lệch
  hẳn — Kiếm Sĩ thua gần 100% từ CS 10 (`scripts/balance/pvp_from_journey.exs`), trong khi bảng hệ số lớp (chỉnh theo nhân
  vật tối đa) vẫn cân với nhân vật tối đa.
- Bộ đo: `scripts/pvp/journey_snapshot.exs` lưu nhân vật đồ thật ở 16 mốc vào `scripts/pvp/journey_chars.bin`;
  `PvpBalance` / `tune.exs` / test cân bằng nhận `SET=tier|journey|mix` (mặc định `tier` như trước), đủ 16 mốc.
- Thử chỉnh theo `mix` (cộng chung hai bộ): cộng chung lệch ≤ 10% nhưng tách riêng thì đồ tối đa Kiếm Sĩ thắng ~90%, đồ thật
  ~0% → không dùng, **giữ bảng cũ**. Nguyên nhân chính: chí mạng (theo Nhanh nhẹn + dòng Excellent). Kiếm Sĩ đồ thật (cộng
  Sức / Thể, không Nhanh) chí mạng 11%, nhân vật tối đa 89,6%; thay riêng chỉ số bằng của nhân vật tối đa: Kiếm Sĩ đồ thật
  thắng 0% → 56%, riêng đồ → 14%, riêng thú → 28%, cả ba → 100%. Một hệ số mỗi lớp không sửa được cả hai bộ.
- Test `pvp_balance_test` "× dmg_mult": đối thủ là bản sao Đấu trường nên so với `pvp_taken(cls, 0, true)`.

## Chí mạng chủ yếu từ đồ (anh duyệt 2026-11-25)
- Lý do: chí mạng theo Nhanh nhẹn (+0,35 % / điểm tới 60 %, hệ số +0,4 % / điểm tới ×2,5) làm cách cộng điểm quyết định đồ
  sát (Kiếm Sĩ cộng Sức / Thể 11 % chí mạng, cộng 250 Nhanh 60 %), Tiên Nữ được chí mạng miễn phí từ chỉ số chính, và bảng hệ
  số lớp không cân được cùng lúc người đồ tối đa lẫn người đồ thật (mục "Đồ sát: đo bằng nhân vật chơi thật").
- `RULES.combat.crit`: per_agi 0,0035 → 0,001, max 0,6 → 0,1 (4 % + 0,1 % / Nhanh, tối đa 10 %); `crit_mult`: per_agi 0,004 →
  0,001, max 2,5 → 1,8. Chí mạng từ đồ giữ nguyên: Excellent vũ khí, May mắn, thú cưng (đồ tối đa ~30 %). Né, trúng, phòng thủ
  theo Nhanh giữ nguyên.
- Đặt lại điểm miễn phí một lần: cột mới `characters.respec_v` (migration `20261125000000_add_respec_v_to_characters`,
  CHANGE_REASON trong file), `RULES.character.free_respec` = 1. Nhân vật cũ (`respec_v` 0) thấy nút ở tab Nhân vật (lệnh
  `respec`: chỉ số về gốc, trả lại mọi điểm đã cộng — giữ nguyên tổng, kể cả điểm thưởng ngoài công thức cấp / chuyển sinh);
  nhân vật mới tạo không có. Quản trị cho thêm lượt: `grant_respec`. Tăng `free_respec` để cho mọi nhân vật thêm một lượt.
- Hành trình 10 lần chuyển sinh (seed 1), trước → sau: Kiếm Sĩ 14 778 → 15 102 trận (chết 340 → 176), Phù Thủy 12 723 →
  14 848 (172 → 397), Tiên Nữ 12 257 → 15 170 (200 → 226), Đấu Sĩ 14 949 → 15 371 (135 → 139); giờ Tự đánh tới CS 10:
  38,4 / 33,7 / 26,0 / 34,9 → 38,9 / 42,3 / 38,2 / 39,1 (4 lớp đều nhau hơn; Tiên Nữ, Phù Thủy chậm hơn).
- Test: `respec_test.exs`; e2e `e2e/respec.mjs` (7/7).
- Bảng hệ số lớp sau khi đổi chí mạng (2026-11-25): chỉnh lại cả 16 mốc hai bảng theo nhân vật đồ tối đa (`SET=tier`,
  cách chuẩn): đồ sát lệch 7–45 % → 3–10 % (CS 0 14 %, CS 100 15 % giữ dòng cũ); Đấu trường 10–29 % → 3–12 %.
- Bộ đồ thật (`SET=journey`, hành trình CS 100 với chí mạng mới) chỉ để tham khảo: mỗi lớp một nhân vật nên trận gần như
  tất định theo món đồ cụ thể (cặp 0 % / 100 %), lệch ngược chiều bộ tối đa (Tiên Nữ tối đa 90–100 %, đồ thật 0–15 %; Đấu Sĩ
  ngược lại) — chỉnh theo `SET=mix` cho cộng chung 1–11 % nhưng từng bộ lệch nặng, đã bỏ. Muốn dùng bộ đồ thật để chỉnh cần
  nhiều seed mỗi lớp.
- Hành trình tới CS 100 với chí mạng mới (seed 1): Kiếm Sĩ 108 192 trận / chết 3 854 / ≈ 368 giờ Tự đánh (trước 113 150 /
  4 972 / 377), Phù Thủy 96 761 / 3 014 / 271 (95 546 / 2 242 / 282), Tiên Nữ 111 665 / 4 925 / 380 (77 730 / 2 689 / 210),
  Đấu Sĩ 170 326 / 12 527 / 536 (125 318 / 6 857 / 386). Đấu Sĩ từ ~CS 60 mỗi vòng 7–9 giờ: thua chúa tể cuối (Hỗn Mang Chi
  Chủ Thức Tỉnh, cấp 150) 80 % và quái vùng tự do cấp 100 — chưa chỉnh, chờ anh.

## Chúa tể hạ lại (anh duyệt 2026-11-26)
- Từ chuyển sinh 10, mỗi lần chuyển sinh phải hạ lại chúa tể vùng cuối (cấp 150, Thức Tỉnh theo sức người đánh). Hành trình
  tới CS 100 (seed 1, sau khi đổi chí mạng): Đấu Sĩ thua chúa tể này 80 %, Kiếm Sĩ 60 %, Phù Thủy 51 %; Đấu Sĩ từ ~CS 60
  mỗi vòng 7–9 giờ Tự đánh.
- `RULES.awaken.bosses.lord.rematch_mult` (0,9, xem dưới): người đã chuyển sinh ≥ `max_rebirths` đánh chúa tể mình đã từng hạ thì máu,
  công chúa tể (sau Thức Tỉnh, kể cả máu gốc / phần thức tỉnh của máu chung) × hệ số (`Awaken.rematch/1`, gọi trong
  `Awaken.maybe(p, "lord", …)` nên áp cả bản đồ thật lẫn mô phỏng). Lần hạ đầu giữ nguyên. Không đổi chỉ số lớp nên bảng hệ
  số lớp đồ sát / Đấu trường không bị ảnh hưởng.
- Quản trị chỉnh (Quái thích ứng → Chúa tể đánh lại), lưu `admin_log` op `lord_rematch_mult`. Test `lord_rematch_test.exs`.
- Đo (seed 1, tới CS 100), trước → sau ×0,8: thua chúa tể hạ lại Kiếm Sĩ 134 → 3, Phù Thủy 94 → 1, Tiên Nữ 11 → 0, Đấu Sĩ
  351 → 0; giờ Tự đánh Kiếm Sĩ 368 → 347, Phù Thủy 271 → 287, Tiên Nữ 380 → 379, Đấu Sĩ 536 → 433 (chết 12 527 → 8 157).
  Đấu Sĩ trước khi đổi, 3 seed: 536 / 672 / 564 giờ, thua chúa tể 80 / 74 / 84 % (Kiếm Sĩ 368 / 296 / 329 giờ, 60 / 46 / 51 %)
  — yếu thật, không do một seed. Đấu Sĩ vẫn chậm nhất (vòng cuối ~6,5 giờ): thua quái vùng tự do cấp 100 (Điểu Nữ Lôi Phong,
  Song Đầu Dung Nham ~84 %) và quái thích ứng sau chuyển sinh.
- Anh chọn (2026-11-26): mặc định **×0,9** (×0,8 gần như không còn ai thua chúa tể hạ lại); Đấu Sĩ giữ nguyên, không cộng
  thêm sát thương đánh quái.

## Bot giữ ít vàng hơn để ép đồ (anh chọn A + B, 2026-11-26)
- Bot nghèo nên gần như không ép giáp / mũ / quần / găng / giày (+0): vàng < `gold_keep_per_level` × cấp (400) thì không rèn
  (vd Hắc Phong cấp 61: 1 680 vàng, 87 Ngọc Ước Nguyện). `RULES.bots.forge.gold_keep_per_level` 400 → 100.
- Dữ liệu dev: bot 09–12 (đặt lại chỉ số trước đó, không chạy khi `HL_BOTS=8`) còn 320–418 điểm chưa cộng → cộng theo
  `Brain.alloc` (máu ~950 → ~2 100–2 350). Phương án C (bot mua giáp khi món đang mặc quá thấp cấp) chưa làm.

## Bot giữ vàng ép đồ (anh chọn A + B, 2026-11-26)
- Bot phòng thủ thấp vì hết vàng (vd Gia Huy CS 32: 0 vàng, thủ 130; Bảo Ngọc CS 33: 98 nghìn vàng, thủ 786): nhật ký vàng
  7 ngày (dev) — mất khi gục (10 % vàng mỗi lần) ~1,6–1,9 triệu, cho thú ăn 0,35–0,55 triệu mỗi bot → không còn vàng ép giáp,
  giáp +0 thì gục nhiều hơn.
- A: `Brain.pet_job/2` — còn việc ép đồ làm được bằng vàng dư (`forge_job/2` ≠ nil) thì chưa mua / thuần / cho thú ăn
  (vẫn dắt con mạnh nhất).
- B: gục `play.avoid.deaths` (3) lần trong `window_min` (30) phút ở bất cứ đâu (`Brain.note_death` khóa `:any`,
  `struggling?/2`) thì `avoid.hours` (2) giờ luyện bản đồ thường quái thấp hơn mình ít nhất `play.struggle_gap` (5) cấp, bỏ
  vùng tự do (`target_map/3`); không có bản đồ nào như vậy thì chọn như cũ.
- Test `brain_gold_test.exs`.

## Bot cất vàng vào Thủ Kho (anh yêu cầu 2026-11-27)
- Vàng mang theo bị mất 10 % mỗi lần gục; vàng trong Thủ Kho không mất. Bot mang quá `bots.bank.deposit_mult` (3) ×
  `carry_per_level` (300) × cấp vàng, và không còn việc ép đồ / nuôi thú cần vàng, thì về Thủ Kho cất, giữ 300 × cấp
  (`Brain.bank_job/1`).
- Vàng trong tủ tính vào vàng dư (`Brain.spare_gold/1`) khi chọn việc ép đồ, pha dòng, ghép cánh, thú; có việc thì về Thủ Kho
  rút hết ra trước (`with_cash`), xong việc vàng dư lại được cất. Mua bình: tính cả vàng trong tủ, túi thiếu thì rút đúng số thiếu.
- Test `brain_bank_test.exs`.

## Quản trị: tách thẻ Tết khỏi Sòng bài (anh yêu cầu 2026-11-27)
- Thẻ "🧧 Tết": lịch Tết dùng chung (chế độ, từ / tới ngày, Mùng 1), 🎋 Làng trang trí + NPC chào Tết, 🧨 đếm ngược + pháo hoa
  giao thừa, 🎆 bắn pháo hoa thử — không liên quan sòng bài.
- Thẻ "🎴 Sòng bài": nút Sòng bài trong Menu, chế độ Tết của sòng bài (theo lịch Tết; 🤖 máy chơi nói câu Tết), 🦀 Bầu Cua, mặt bàn.
  Lưu các mục Tết gửi đủ hộp chọn ở cả hai thẻ (`tet_features`). Không đổi luật / dữ liệu.

## Tết: không khí, hiệu ứng, giao diện (anh duyệt "làm hết", 2026-11-27)
- Chỉ hình / tiếng, không đổi luật (trừ danh hiệu). Hình vẽ bằng canvas / CSS / emoji, tiếng tổng hợp Web Audio — không dùng
  ảnh, nhạc ngoài. Chạy khi đang Tết (lịch ở thẻ 🧧 Tết); quản trị bật / tắt từng mục (`tet_features`, mặc định bật):
  - `map_fx` (`priv/static/js/tetmap.js`): hoa rơi theo vùng — hoa mai vàng ở vùng nóng (sa mạc, núi lửa, đầm, biển, trại),
    hoa đào hồng ở vùng còn lại; đèn lồng đỏ hai bên mỗi cổng và Đá Dịch Chuyển (tỏa sáng ban đêm); ở Làng thêm câu đối đỏ ở
    cổng, bánh chưng cạnh người dân, đoàn múa lân (mỗi 2 giờ từ 8h tới 22h giờ Việt Nam, 4 phút, vòng quanh Đá Dịch Chuyển,
    trống); mưa xuân lất phất 6h–9h. Không ở Tháp, Động Bí Ẩn.
  - `player_fx`: lên cấp / chuyển sinh / hạ trùm → pháo giấy, chữ Phúc / Lộc / Xuân…, tiếng pháo tép; tên người chơi trên bản đồ
    nền đỏ son viền vàng; qua cổng sang bản đồ khác → đèn lồng / lì xì lướt ngang màn hình; thành tựu "Đón Xuân" (vào game lúc
    Tết, danh hiệu "Đón " + `tet.year_name`).
  - `screens`: màn đăng nhập / chọn / tạo nhân vật nền đỏ, con giáp năm 2027 (Đinh Mùi — 🐐), câu đối, lời chúc; lời chúc có tên
    người chơi khi vào game (mỗi ngày một lần, lưu ở máy); hàng biểu tượng Tết bấm chèn vào ô chat.
  - `cards` (`HacLong.TetCard`, lệnh kênh `tet_card`): thiệp chúc Tết cho bạn bè qua Hộp thư — mẫu thiệp `tet.cards` + một câu
    trong `tet.greetings` (không gõ tự do), không kèm vàng / đồ, tối đa `tet.cards_daily_max` (10) thiệp mỗi người mỗi ngày.
    Nút 🧧 cạnh mỗi bạn ở trang Bạn bè.
  - `music`: nhạc nền Tết ở Làng (ngũ cung trưởng, có trống, `Sound` mood `tet`), đoạn nhạc ngắn `tet_jingle` khi vào game và
    lúc giao thừa, kèm tràng pháo tép.
- Test `tet_card_test.exs`; e2e `e2e/tet_extra.mjs` (9/9).

## Quản trị: thẻ "⚡ Độ mạnh của quái" (anh chọn A, 2026-11-27)
- Thẻ "Quái thích ứng" có các mục chồng chéo (quái vùng tự do vs quái thích ứng; mục tiêu lượt chúa tể vs hệ số chúa tể đánh
  lại). Không đổi luật; sắp lại thành 3 nhóm theo thứ tự áp, mỗi ô ghi 🔽 làm quái yếu đi / 🔼 làm quái mạnh lên:
  1. Quái thường: bước 1 hệ số vùng tự do (bớt khó, mọi người) → bước 2 quái theo số lần chuyển sinh (chỉ xem, `cs_scale`) →
     bước 3 quái thích ứng (bớt dễ, chỉ người đã chuyển sinh). Ghi chú: với người mạnh, hạ bước 1 gần như không có tác dụng
     vì bước 3 kéo quái mạnh lại.
  2. Trùm 6 vùng: mục tiêu lượt Thức Tỉnh.
  3. Chúa tể: bước 1 mục tiêu lượt Thức Tỉnh (mọi lần, cả lần hạ đầu) → bước 2 hệ số đánh lại (chỉ từ lần hạ lại).
- Cùng ô nhập, cùng lệnh lưu như trước; nút "↺ Mục tiêu lượt, trần về mặc định" (không đụng hệ số vùng tự do, đánh lại).

## Quản trị: 13 tính năng (anh duyệt "làm hết", 2026-11-27)
Tab Quản trị thêm các thẻ công cụ (`HacLong.AdminTools`, op đọc nằm trong `@read_ops` nên không ghi `admin_log`). Mỗi thẻ có nút
**Xem / ↻**, chỉ tải và vẽ lại thẻ đó (🛠 Bảo trì, 📢 Thông báo hẹn giờ tự tải). Chỉ vai trò quản trị thấy.
1. **🤖 Bảng bot** (`bots_status`): mỗi bot: lớp, CS · cấp, bản đồ, vàng túi / Thủ Kho, ngọc, số lần gục, đang làm gì (đọc trạng thái
   tiến trình bot; bot tắt thì đọc database). Nút 🏠 về Làng, Tra.
2. **📊 Kinh tế toàn server** (`economy`, 1 / 7 / 30 ngày): tổng vàng túi + Thủ Kho, ngọc đang có, vàng thu / chi theo nguồn
   (`Audit.stats`), cảnh báo nhân vật tăng ròng hơn `RULES.admin_tools.anomaly_gold_day` (20 triệu) trong 24 giờ. Không tính bot.
3. **🩺 Sức khỏe server** (`health`): online, bộ nhớ, tiến trình, hàng đợi CPU, thời gian chạy, độ trễ database, 30 lỗi gần nhất
   (`HacLong.ErrorLog`, handler `:logger` giữ trong bộ nhớ, khởi động lại thì mất).
4. **🛠 Bảo trì** (`maintenance` action `schedule` / `end`): hẹn N phút (0 = ngay, ≤ 240) + lời nhắn; `HacLong.AdminTools.Clock`
   (20 giây) báo 10 / 5 / 3 / 1 phút rồi bật: ngắt kết nối người không phải quản trị, chặn đăng nhập (`/api/login` trả 503 kèm lời
   nhắn), chặn vé WebSocket và `UserSocket.connect`. Mở lại / hủy hẹn: tùy chọn vàng đền bù gửi thư mọi nhân vật. Trạng thái lưu ở
   `admin_log` op `maintenance_state` (cả khi đồng hồ tự bật), khởi động lại vẫn giữ.
5. **📅 Lịch sự kiện**: sự kiện đang mở / sắp mở (Quảng Trường Quỷ, Lâu Đài Máu, Hỗn Chiến Thành, Công Thành Chiến, Golden
   Invasion, trùm thế giới, Huyết Nguyệt, các đợt xâm lăng, múa lân / giao thừa khi Tết), giờ và còn bao lâu.
6. **📈 Thống kê người chơi** (`stats`, không tính bot): số nhân vật theo lớp (kèm số lần gục trung bình), theo mốc CS, theo khoảng
   20 cấp; đồ sát thật theo lớp (`pk_matches`, tỉ lệ thắng). Chưa có: thời gian lên CS, số lần gục theo bản đồ (chưa ghi lại).
7. **🧪 Chạy mô phỏng** (chạy nền, xong báo bằng thông báo, mỗi lần một mô phỏng): ma trận đồ sát 16 cặp lớp (bên A / B: mốc CS,
   mức Điển hình / Chăm / Tối đa, số trận ≤ 30, `Training.matrix`), hành trình một lớp tới CS ≤ 10 (`Journey`, ra số trận, số lần
   gục, giờ Tự đánh ước tính).
8. **🔁 Lịch sử đồ, vàng (khôi phục)** ở thẻ tra cứu: 60 dòng `gear_log` + 60 dòng `gold_log`. **↩ Trả lại** đồ: `gear_log` chỉ lưu
   loại đồ và độ hiếm, không lưu cấp ép / dòng / Excellent → quản trị nhập cấp ép, cần đủ dòng thì dùng "Tặng trang bị". Trả lại
   vàng: `add_gold` đúng số đã mất (hỏi xác nhận). Cả hai đi qua lệnh có sẵn, ghi `admin_log` như thường.
9. **👥 Nghi nhiều nick**: cột mới `users.last_ip` (migration `20261127000000`, ghi lúc đăng nhập và lúc lấy vé WebSocket, IP thật
   qua `TRUSTED_PROXIES`); nhóm tài khoản (không tính bot) cùng IP gần nhất, IP che bớt (`a.b.*.d`), kèm số lì xì qua lại trong nhóm
   30 ngày. Cùng IP chưa chắc là một người — chỉ để xem, không tự xử lý.
10. **📢 Thông báo hẹn giờ** (`announce_schedule`): danh sách chữ + lặp mỗi N phút (≥ 10) hoặc mỗi ngày lúc HH:MM (giờ Việt Nam),
    gửi kênh hệ thống. Lưu cả danh sách đã kiểm ở `admin_log` op `announce_state` (danh sách sai bị từ chối, không lưu).
11. **📝 Ghi chú quản trị** ở thẻ tra cứu (op `note`; chính dòng `admin_log` là ghi chú, kèm người viết, giờ). Chỉ quản trị thấy.
12. **🧧 Xem trước Tết**: công tắc chỉ trên máy quản trị (`localStorage hl_tet_preview`): `TetFx` coi như đang Tết, mọi mục bật.
    Không đổi gì trên server, người khác không thấy.
13. **🔍 Tìm nhanh + mục lục** đầu tab: lọc thẻ theo tiêu đề (gõ không dấu được), mục lục bấm để cuộn tới thẻ.

## Chúa tể: trần máu Thức Tỉnh 20 (anh chọn A, 2026-11-27)
- Vấn đề: ở CS 100 chúa tể (Hỗn Mang Chi Chủ, máu gốc 20 315) chỉ còn 54 851 máu (Thức Tỉnh ×3 chạm trần `hp_cap` 3, đánh lại
  ×0,9), trong khi quái thường cùng vùng (Pháp Sư Thiên Giới, gốc 8 480) lên 307 839: quái thường nhân theo CS người đánh
  (`CsScale`: thang vùng ×6,05 và thêm máu 1 + 0,05 × 100 = ×6), chúa tể chỉ theo vùng của nó (vùng 10: ×3,8 × trùm 1,8).
  Người CS cao hạ chúa tể 1–2 lượt.
- Đổi `RULES.awaken.bosses.lord.hp_cap` 3 → 20. Không đổi công thức: Thức Tỉnh vốn muốn chúa tể chịu `min_turns` (6) lượt của
  người đánh, trước bị trần 3 chặn. Công không đổi (mức thức tỉnh không phụ thuộc trần máu).
- Đo (nhân vật theo hồ sơ mốc, cấp 100, đã từng hạ chúa tể): số lượt ước tính để hạ chúa tể
  | | CS 10 | CS 30 | CS 100 |
  |---|---|---|---|
  | trần 3 (cũ) | 2,4–3,1 | 2,1–2,8 | 1,5–2,0 |
  | trần 20 (mới) | 5,4 | 5,4 | 5,4 |
  Máu chúa tể mới: ~96k–123k (CS 10), ~108k–141k (CS 30), ~148k–198k (CS 100), tùy lớp. 5,4 = 6 lượt × hệ số đánh lại 0,9.
- Trùm 6 vùng chính (Thức Tỉnh `zone`, trần 20, mục tiêu 9 lượt) không đổi: theo công thức, người CS 100 đánh lại Hắc Long gặp bản
  Thức Tỉnh ~250k–330k máu (~9 lượt). Trùm vùng chỉ Thức Tỉnh khi đã từng hạ trùm đó và mục tiêu lượt trùm vùng (thẻ ⚡ Độ mạnh của
  quái) khác 0.

## Trùm bản đồ phụ cấp 40–50 (anh chọn A2, 2026-11-28)
- Trước: 6 trùm vùng dừng ở cấp 36 (Hắc Long); cấp 37–50 chỉ có bản đồ phụ (không thuộc vùng) nên không có trùm, trừ trùm đêm
  Động Bí Ẩn.
- Thêm 3 trùm ở bản đồ thứ 2 của nhóm (ô `boss` trong `priv/maps/side_40|45|50.json`, hồi sinh 60 giây), dữ liệu
  `side.json → SIDE_BOSSES` (giữ `sourceType`, `version`, `verified`), hình tô lại từ hình CC0 sẵn có (`SIDE_BOSS_TINTS`,
  `node e2e/tint_sprites.mjs sb_`):
  | Trùm | Cấp | Bản đồ | Chiêu (mỗi 3 lượt) | Hình gốc |
  |---|---|---|---|---|
  | Lò Chủ Nguyên Tố | 41 | Lò Nguyên Tố 2 | Lò Lửa Bùng Cháy ×2,5, bỏng | iron_golem |
  | Vua Khổng Lồ Đỉnh Mây | 46 | Đỉnh Khổng Lồ 2 | Đạp Núi ×2,6, choáng | fire_giant |
  | Quỷ Vương Vực Sâu | 51 | Vực Quỷ 2 | Lửa Vực Thẳm ×2,7, bỏng | balrug |
  Chiêu theo cùng nhịp với 6 trùm vùng (×1,8 … ×2,5, tăng dần).
- Luật như trùm vùng: chỉ số theo cấp × hệ số trùm (`RULES.monster.boss`), mạnh theo chuyển sinh người đánh (`Engine.scale_event`,
  như trùm vùng, không nhân theo CsScale của quái thường), lần đầu hạ: Bí Kíp, một món đồ có dòng đúng lớp, danh hiệu; mỗi ngày
  lần đầu hạ lại: ngọc như trùm vùng cuối (`boss_rewards.daily`); đánh lại khi đã hạ và quá mạnh: Thức Tỉnh `zone` (trần ×20,
  mục tiêu lượt trùm vùng quản trị chỉnh). Không mở vùng. Bot vẫn bỏ qua trùm bản đồ khi luyện quái như cũ.

## Bản đồ thế giới hai phía (anh chọn B2, 2026-11-28)
- Trước: cột = số bước đi từ Làng, mọi nhánh vẽ bên phải; chuỗi 10 bản đồ vùng tự do làm hình dài gấp đôi.
- Nay (`worldGraph` trong `ui.js`, chỉ đổi cách vẽ, không đổi cổng): nhánh có cổng ở mép trái Làng (Nghĩa Địa Cổ, Núi Khổng
  Lồ, Tế Đàn, vùng tự do) vẽ bên trái Làng, cổng mép phải / trên / dưới vẽ bên phải, đúng hướng đi trong game; các nhánh mỗi
  phía xếp theo thứ tự cổng ở Làng, cách nhau một khoảng. Vùng tự do gập hai hàng (01–05 đi ra, 06–10 quay về) trong khung tím
  "🌀 Vùng tự do". Hai phía 5 / 4 cột. e2e `world_map_sides.mjs`.

## Bình Máu Lớn theo % máu khi đánh quái (anh chọn A, 2026-11-28)
- Vấn đề: bình Lớn hồi cố định 1 800 (chốt khi game tới ~CS 6, lúc đó ~40 % máu). Máu tối đa (đồ theo mốc, cấp 100): CS 10
  7 200–8 800 (bình 20–25 %), CS 30 9 300–11 900 (15–19 %), CS 100 18 600–26 800 (7–10 %). Ở vùng tự do CS 100 một trận
  mất ~20 % máu, uống bình tốn một lượt → máu tụt dần.
- Đổi: `items.json potion_l.heal_pct` 0,25. Đánh quái và uống ngoài trận: hồi max(`heal`, `heal_pct` × máu tối đa) — đầu game
  giữ nguyên (25 % máu < 1 800 tới khoảng CS 10), CS 30 ~2 300–3 000, CS 100 ~4 700–6 700. **Đánh người** (thách đấu, đồ sát,
  Hỗn Chiến…) không áp: vẫn `heal` 1 800 × `RULES.pvp.potion_mult`, trần `potion_cap_pct` như cũ (`Engine.potion_amount/3`
  `pvp?`), nên cân bằng đồ sát không đổi. Bình Nhỏ / Vừa, bình mana giữ số cố định.

## Ô Mũ của Đấu Sĩ (anh yêu cầu, 2026-11-28)
- Đấu Sĩ không đội mũ (bộ giáp đủ 4 món, `Data.set_size/2`). Ô Mũ trống của Đấu Sĩ (Túi đồ, Hồ sơ) thành ô ngôi sao tím lấp lánh,
  nhãn "Đấu Sĩ"; bấm (hoặc rê chuột) ra giải thích "Đấu Sĩ không đội mũ: ô này để trống, bộ giáp chỉ cần 4 món là đủ bộ". Lớp
  khác giữ ô Mũ thường. Tắt chuyển động khi máy bật giảm chuyển động.

## Menu Sự kiện (anh yêu cầu, 2026-11-28)
- Menu → **Sự kiện**: lịch sự kiện đang mở / sắp mở, cùng dữ liệu và cách ghi với thẻ quản trị 📅 Lịch sự kiện
  (`HacLong.AdminTools.events/0`; kênh `events_schedule`, 20 lần / phút / người). Tự tải lại sau 60 giây khi mở lại, nút ↻.

## Quản trị: tỉ lệ rơi (anh yêu cầu, 2026-11-28)
- Thẻ **💎 Tỉ lệ rơi ngọc, đồ quý** (`HacLong.DropRates`, op `drop_rates` / `drop_rates_set`): mỗi dòng ghi rõ món rơi (tên
  ngọc, tên mảnh vé, Bí Kíp, Dấu Ấn Kundun…), số mặc định (từ rules.json / upgrade.json) và số đang dùng; ô đã đổi có ●.
  - Ngọc: quái thường cấp ≥ 12 rơi ngọc, trùm rơi ngọc, trọng số từng loại ngọc (kèm % mỗi loại).
  - Trang bị rơi theo loại quái (thường, Tinh Anh, Bóng Đêm, trùm); tỉ lệ Excellent; tỉ lệ đồ Thần.
  - Bí Kíp (trùm hạ lại, Tinh Anh), mảnh vé Quảng Trường Quỷ / Lâu Đài Máu, vé Hỗn Chiến Thành, Dấu Ấn Kundun, bình máu, vật
    phẩm lễ hội.
- Số đổi giữ trong `persistent_term`, lưu `admin_log` op `drop_rates_state` (dòng mới nhất), giữ qua khởi động lại; số bằng
  mặc định thì bỏ khỏi phần đã đổi; nút ↺ về mặc định. Chỗ rơi đồ đọc `DropRates.rate/2` (chưa đổi = đúng số trong dữ liệu).
  Không thêm luật mới, không đổi số mặc định.

## Menu Sự kiện: hướng dẫn (anh yêu cầu, 2026-11-28)
- Mỗi sự kiện trong Menu → Sự kiện có nút ⓘ (như ô chỉ số ở tab Nhân vật): bấm mở / đóng hướng dẫn ngay dưới dòng — khi
  nào, điều kiện, vé, cách vào, cách chơi, thưởng (top ngày, quà Chủ Thành…).
- Nội dung dựng trên server (`HacLong.EventGuide`, gửi kèm lịch trong `events_schedule` → `guides`), số lấy từ dữ liệu game
  (`RULES.devil_square`, `blood_castle`, `chaos_castle`, `castle_siege`, `invasion`, `raids`, `blood_moon`, thưởng Cổ Long
  `WorldBoss.guide_info/0`, tỉ lệ rơi mảnh vé đang dùng `DropRates`) nên luôn khớp khi dữ liệu / quản trị đổi; lời theo
  docs/EVENTS.md (docs không vào bản build nên không đọc trực tiếp).
- Sửa kèm: lịch thiếu Rồng Đỏ / Phù Thủy Trắng xâm lăng (truyền mã sai kiểu cho `Raids.next_start/2`); xâm lăng hiện đúng biểu
  tượng. Mỗi dòng lịch có `id`, `guide`.

## Lịch sự kiện: giờ đóng (anh báo 2026-11-28)
- Trước: sự kiện đang mở vẫn ghi cột "Lúc" là lần mở **sau** (vd Lâu Đài Máu mở theo lịch 16:30–16:40 nhưng ghi 18:30 · "đang
  mở"), dễ tưởng lần quản trị mở buổi trưa chưa đóng. Lần quản trị mở chỉ cho vào `entry_minutes` (10) phút rồi tự đóng; dòng
  "đang mở" lúc 16:36 là lượt theo lịch 16:30.
- Nay mỗi dòng lịch có `until` (giờ đóng, unix) khi đang mở: Quảng Trường Quỷ / Lâu Đài Máu (hết giờ cho vào), Hỗn Chiến
  Thành (hết giờ cho vào / hết hỗn chiến), Công Thành Chiến, Golden Invasion, trùm thế giới, Huyết Nguyệt. Cột "Lúc" ghi "tới
  HH:MM", trạng thái ghi "đang mở … · còn N phút" (Menu → Sự kiện và thẻ quản trị 📅). Sửa kèm: Hỗn Chiến Thành hiện "đang
  cho vào" / "đang hỗn chiến" (trước lộ chữ "đang entry" / "đang fight").

## Lô tô (anh duyệt đề xuất "làm tất cả và theo e đề xuất", 2026-11-28)
- Trò thứ tư trong sòng (tab 🎱 Lô tô ở sảnh Tiến Lên / Xì Dách / Bầu Cua). Mở theo `Tet.loto_mode/0` như Bầu Cua: Tự động theo
  lịch Tết (mặc định) / Mở / Đóng (lệnh `loto_mode`, thẻ 🎴 Sòng bài).
- Luật (`HacLong.Loto.Game`, hàm thuần): tờ dò 9 hàng × 9 cột, mỗi hàng 5 số; cột 1: 1–9, cột 2: 10–19 … cột 9: 80–90; không
  trùng, mỗi cột tăng dần từ trên xuống. Hô lần lượt 1..90 ngẫu nhiên. **Kinh** = đủ 5 số một hàng ngang; **Chờ** = hàng thiếu
  đúng 1 số. Chỉ người kinh đầu tiên (cùng một số hô thì chia đều) thắng ván.
- Bàn (`HacLong.Loto.Room`, `RULES.loto`): chủ bàn Mở bán (`sell_ms` 30 giây) → mỗi người mua 0–3 tờ, Sẵn sàng (hết giờ tự chốt)
  → hô mỗi `call_ms` (5 giây) một số kèm câu hô (`loto.json → LOTO_CALLS`, bộ câu hát lô tô sân khấu Sài Gòn anh cung cấp 2026-11-29, đủ 1–99, ván dùng 1–90) → có người kinh thì chờ `claim_ms`
  (3 giây) cho người dò tay cùng kinh → kết quả → chủ bàn mở bán ván mới. Tự dò (mặc định): máy kinh hộ ngay; Dò tay: tự bấm ô
  (lưu trên máy), bấm KINH!, server kiểm theo số đã hô, kinh sai chỉ báo "chưa đủ", không phạt. Rời lúc bán thì bỏ tờ; rời
  lúc hô thì tờ vẫn tự dò tới hết ván. Chủ bàn rời: người thật kế tiếp làm chủ, ván vẫn chạy.
- Tiền (`Game.payout/3`): người thua mất tiền tờ; 5% (`house_cut`) vào hệ thống, còn lại chia đều cho người kinh; tiền tờ của
  người kinh giữ nguyên. Bàn vàng trả một lần mỗi ván qua `Gold.settle` (ref `LOTO`; thêm hỗ trợ `to: :house` = vàng rời khỏi
  game, trong cùng giao dịch). Bàn chơi vui: xu ảo 10.000, xin thêm xu khi hết; có máy chơi (mua 1–3 tờ, nói câu `bot_lines_lt`).
- Quản trị chỉnh được (`HacLong.Loto.Settings`, thẻ "🎱 Lô tô: cài đặt", lưu `admin_log` op `loto_state`): giây mỗi số hô, thời
  gian bán, số tờ tối đa, phần nhà cái, giá tờ.
- Giao diện (`loto.js`): lồng cầu + quả số lăn ra, câu hô (giữ tiếng Việt cả khi chơi tiếng Anh, `data-notr`), bảng 90 số, tờ dò
  (tab Tờ 1–3), dải "⏳ Chờ: …", nhãn Chờ trên ghế, nút KINH!, pháo hoa khi kinh, tiền bay; 🗣 đọc to số vừa hô bằng giọng
  tiếng Việt của trình duyệt (mặc định tắt, lưu trên máy). Ván đã chơi: bảng `loto_games` (migration `20261128000000`), dọn
  theo `game_history`. Bàn chỉ còn máy không hiện ở sảnh, xong ván thì đóng. Giọng đọc: chỉ dùng giọng có `lang` vi (hoặc tên có "Vietnam"), nạp lại khi `voiceschanged`; không có thì im và báo cách cài — giọng mặc định (tiếng Anh) đọc chữ Việt sai hết.

## Sòng bài: Cửa hàng lên đầu trang · Lô tô lồng cầu quay
- Hàng tab sòng (Tiến Lên / Xì Dách / Bầu Cua / Lô tô) chỉ còn các trò, chia đều bề ngang (flex) nên không còn bị cắt chữ
  trên điện thoại; nút 🛍 Cửa hàng chuyển lên đầu trang, cạnh 📜 Ván đã chơi, ở sảnh cả 4 trò.
- Lô tô: lồng cầu quay vẽ bằng HTML/CSS (`globeHtml` trong `loto.js`), không ảnh ngoài: vỏ cầu viền vàng, nan quay (scaleX),
  11 bi màu xoay quanh tâm với tốc độ/chiều khác nhau, tay quay, máng, chân đế. Quay khi đang bán / đang hô; nghỉ thì bi nằm
  đáy. Mỗi số mới: lồng rung, bi số lăn ra từ máng. Pha hoạt ảnh tính theo đồng hồ (animation-delay âm) để vẽ lại màn
  không làm giật. Sảnh: lồng lớn quay chậm + khay bi. `prefers-reduced-motion` tắt hết hoạt ảnh.
- Bảng 90 số thu gọn mặc định sau nút "🔢 Xem bảng 90 số · đã hô N/90" (nhớ theo máy `hl-lt-board`) vì chiếm nửa màn
  điện thoại; tờ dò đã tự tô số nên bảng chỉ để tra. Bi số vừa hô đổi sang màu ngà viền vàng, số đỏ đậm, vệt sáng nhỏ ở
  góc (không đè số) cho nổi trên khung đỏ; lòng lồng cầu đổi sang xanh đêm để bi đỏ không chìm.

## Tứ Cực: bản đồ 4 hướng (Đợt 1, anh duyệt "tất cả như e đề xuất, làm hết", 2026-11-29)
- `scripts/four_poles.py` (chạy lại được, chạy SAU `gen_realms.py` / `realms_to_normal.py` / `gen_side_maps.py`): đổi đích cổng
  Làng theo hướng, nối lại vùng tự do, sinh 4 bản đồ cực, kiểm đường đi (BFS) từ cổng vào tới Thiên Môn, đài canh, bia.
- **Vòng trong** (bản đồ thường, cấp tăng theo chiều kim đồng hồ): Đông = Rừng Mê (24,5) + Trại Goblin (24,11); Nam = Nghĩa Địa
  Cổ (12,16), Pháp Trường dời sang (18,16); Tây = Núi Khổng Lồ (0,5) + Đầm Lầy Rồng (0,11), Tế Đàn giữ (0,14); Bắc = Hang Hắc
  Long (6,0). Bỏ cổng (18,0) và cổng vùng tự do (0,8) (thành cây). Cổng về Làng đặt người ngay trong cổng mới.
- **Vòng ngoài** (vùng tự do, xếp theo hệ, trong mỗi hướng cõi nhỏ trước): Đông `realm_03 → realm_05`; Nam `realm_01 → realm_08`;
  Tây `realm_04 → realm_06 → realm_09`; Bắc `realm_02 → realm_07`. Cổng vào ở mép trên bản đồ 2 vùng cuối mỗi hướng (ô 16, cạnh
  chỗ trùm vùng đứng ô 13). Quái vùng tự do mạnh theo cấp người đánh nên đổi thứ tự cõi không lệch đường lên cấp; đi bộ tới cõi
  giờ phải qua vùng thường (khóa theo cấp), dịch chuyển tới thẳng vẫn được như cũ.
- **Bản đồ cực** `dong_cuc` / `nam_cuc` / `tay_cuc` / `bac_cuc` (26×18, `pole: <hướng>`): không quái; đài canh giữa (vòng đá, NPC
  `pole_guard`), Bia Ghi Danh (`pole_stele`), Đài Phúc Lành, Thiên Môn (mép phải) sang Trung Cực. Nền / nền trận lấy theo cõi
  cùng hệ (Lôi Phong, Núi Lửa, Hoàng Kim, Băng Nguyên).
- **Trung Cực** = cõi 10 (`realm_10`, đổi tên "Trung Cực Hỗn Mang", `pole: center`): 4 cổng tới 4 cực. **Không khóa** (đề xuất
  ban đầu: chỉ chủ cực / lúc sự kiện) vì chúa tể cõi 10 là điều kiện chuyển sinh từ lần 11 trở đi (`CsScale.lord_room/1` =
  `realm_KK`); khóa sẽ chặn chuyển sinh.
- **Thời tiết riêng** (`RULES.weather.regions.pole_<hướng>`, `Weather.region/1`): Đông giông / mưa, Nam tàn lửa, Tây gió cát,
  Bắc bão tuyết; cộng sát thương hệ như thời tiết thường.
- **Bản đồ thế giới la bàn** (`worldGraph` trong `ui.js`): Làng giữa; Đông / Tây theo cột (bước từ Làng), Bắc / Nam theo hàng,
  con nối thẳng hàng với cha khi còn chỗ; ô vùng tự do tím, ô cực viền vàng; Trung Cực ở góc trên trái (không kẻ đường dài).
  e2e `world_map_sides.mjs` kiểm hướng từng nhánh và không ô nào chồng nhau. Hướng dẫn tân thủ chỉ cổng Rừng Mê mới (phía đông).

## Tứ Cực: canh cực bằng hình nhân (Đợt 2, 2026-11-29)
- `HacLong.Poles` (GenServer, bảng `pole_seats` / `pole_history`, migration `20261129000000`), số ở `RULES.poles`, cực ở
  `poles.json → POLES` (tên, bản đồ, hệ, thần thú, danh hiệu, ấn, màu). Ghế: chủ cực (mã nhân vật, tài khoản, bot?, tên, lớp,
  cấp, CS, ngoại hình, từ khi, khiên, lời thách, phó tướng, gia cố, số lần thủ thắng) + **bản nhân vật** lúc đoạt / gia cố /
  cập nhật (`term_to_binary`, chỉ server đọc); chuỗi thắng / lượt của từng người khiêu chiến (theo ngày giờ VN); Linh Khí,
  chiếm đóng, ngày phát lộc, Cực Ấn dồn.
- **Khiêu chiến** (`pole_challenge`, đứng cạnh Đài Canh): chuyển sinh ≥ 1, 1 **Phân Thân Phù** trong túi (100 000 vàng ở Đài
  Canh, `pole_charm`; đoạt cực thì trừ 1 lá — bùa thành hình nhân), mỗi cực 10 lượt mỗi ngày (tính lúc vào trận), mỗi tài
  khoản giữ 1 cực (đang giữ thì không khiêu chiến cực khác). Trận như Võ Đường: luật đồ sát, đối thủ máy đánh như người
  (`battle.mirror`), vào trận đầy máu, xong trận trả lại nhân vật trước trận rồi cộng thưởng.
  - Ghế trống: **thần thú Hộ Cực** (Thanh Long / Chu Tước / Bạch Hổ / Huyền Vũ) = hình nhân Võ Đường lớp riêng mỗi cực, mức
    `strong`, ở CS người khiêu chiến (mạnh theo người đánh, không quá dễ / quá khó); trận vẽ hình thần thú (`monster.beast`,
    hình tô màu từ hình CC0 có sẵn, `POLE_TINTS`). Thắng 1 trận là lên.
  - Có chủ: hình nhân chủ cực (bản nhân vật lúc đặt), máu đầy mỗi trận; thắng **5 trận liên tiếp** (cực đang bị chiếm đóng: 3),
    thua là chuỗi về 0. Chủ cực đổi giữa trận thì trận không tính.
- **Khiên** 120 phút sau khi lên ghế. Chuỗi của ai đạt 3: thư "⚠ … đang bị công" cho chủ cực (người thật). **Gia cố** (chủ cực ở
  cực mình, 1 lần mỗi ngày): xóa chuỗi mọi người, hình nhân theo nhân vật hiện tại; **Cập nhật hình nhân** bất cứ lúc nào ở cực;
  **lời thách** (≤ 60 ký tự, lọc từ cấm như tên); **rời cực** (thần thú về giữ).
- **Thưởng** (qua thư, không phải người thật thì không nhận):
  - Chủ cực mỗi ngày lúc 21 giờ (giờ VN): 30 000 vàng, 5 Cực Ấn (× (1 + 0,2 × bậc Linh Khí)), 1 Ngọc Ước Nguyện (Linh Khí ≥ 3
    thêm 1 Ngọc Tâm Linh), cộng 1 Cực Ấn mỗi trận hình nhân thủ thắng (tối đa 10 mỗi ngày). Cực đang bị chiếm đóng: không phát.
  - Người khiêu chiến: thắng 3 000 vàng + 1 Cực Ấn, thua 500 vàng; đoạt cực: 50 000 vàng, 10 Cực Ấn, 2 Ngọc Ước Nguyện, 1
    Ngọc Hỗn Nguyên.
  - Mất cực / tự rời: **lộc truyền thừa** 5 000 vàng + 2 Cực Ấn mỗi ngày đã giữ (tối đa 30 ngày).
  - Số chọn nhỏ hơn thưởng Công Thành Chiến (sự kiện bang hằng tuần) vì phát mỗi ngày.
- **Buff chủ cực** khi đánh quái: kỹ năng hệ của cực +10 % sát thương, kháng đòn kỹ năng quái cùng hệ +10 % (`battle.pb`,
  `Engine.pole_mult/2`, `pole_res/2`; không áp khi đánh người). Đông = Lôi, Nam = Hỏa, Tây = Thổ (game không có hệ Kim), Bắc =
  Băng. Danh hiệu "✦ Đông Cực Chủ"… hiện trên tên người giữ cực ở bản đồ (màu của cực; `pole` trong ảnh chụp bản đồ).
- **Cửa hàng Cực Ấn** (Đài Canh, `pole_shop`): 4 Ấn Thanh Long / Chu Tước / Bạch Hổ / Huyền Vũ (60 Cực Ấn) và Ấn Tứ Tượng (100,
  cần đủ bốn ấn). Có ấn trong túi là đạt thành tựu mở danh hiệu "Thanh Long Hộ Pháp"… "Tứ Tượng Chí Tôn". Chỉ là danh hiệu,
  không thêm sức mạnh (đề xuất ban đầu có khung tên / hiệu ứng cánh: game chưa có hệ đồ trang trí đó, dùng danh hiệu).
- **Bot**: được giữ cực, không nhận thưởng. Mỗi 20 phút, xác suất 60 %, một bot đã chuyển sinh khiêu chiến một cực ngẫu nhiên
  theo đúng luật (khiên, lượt, chuỗi), trận mô phỏng luật đồ sát thật (`SlayDuel.fight/2`), không cần bùa.
- **Bia Ghi Danh** (`pole_history`): người đang giữ + các đời chủ cực (từ – tới, số trận thủ thắng, lý do: bị đoạt / tự rời /
  quản trị / Tiên nhân phá).
- Giao diện: Đài Canh (`poleCard`: chủ cực / thần thú, chuỗi, lượt, khiêu chiến, mua bùa, gia cố, cập nhật, lời thách, rời, cửa
  hàng Cực Ấn), Bia (`steleCard`), bảng kết quả riêng (`poleResult`, "⚔ Khiêu chiến tiếp"), màn VS "✦ Tứ Cực" vẽ thần thú;
  hình nhân chủ cực đứng ở Đài Canh vẽ như nhân vật mặc đồ (tải `pole_view` mỗi 15 giây khi đứng ở cực).
- Quản trị: `poles` (xem 4 ghế), `pole_reset` (đưa ghế về thần thú, ghi sổ). Test `test/hac_long_web/poles_test.exs`, e2e
  `tu_cuc.mjs`. Hình: `scripts/gen_tu_cuc_assets.py` (bia, Cực Ấn, Phân Thân Phù, 5 ấn, vẽ bằng mã), thần thú
  `node e2e/tint_sprites.mjs pole_`.

## Tứ Cực: Tiên nhân ngoại lục xâm chiếm (Đợt 3, 2026-11-29)
- Lịch (`RULES.poles.invasion`): thứ 3 và thứ 6, 20:30 giờ VN, 15 phút; báo trước 10 phút (chat cả server + thư cho chủ cực, phó
  tướng). Chỉ các cực **đang có chủ** bị xâm chiếm (cực trống: thần thú giữ, Tiên nhân bỏ qua). `Poles.next_invasion/2` hàm thuần.
- Quân: mỗi cực một loài khắc / đối với hệ của cực (`POLES.<cực>.invader`, `POLE_INVADERS`): Đông ← Thạch Tiên Nhân (Thổ), Nam ←
  Băng Tiên Nhân, Tây ← Phong Tiên Nhân, Bắc ← Hỏa Tiên Nhân; trùm Tiên Tôn cùng hệ (đòn đặc biệt Tiên Ấn). Hình tô màu từ hình
  CC0 có sẵn (Phù Thủy Trắng, Cổ Vu Lich). Thả lên bản đồ cực như quái thật (`MapServer.put_monster` kèm `tien`), không hồi sinh.
  Bản đồ cực thành `side: true` nên quân **mạnh theo chuyển sinh người đánh** như quái bản đồ phụ; Tiên Tôn là trùm (mạnh theo
  CS ở `scale_encounter`). Ai cũng đánh được (tổ đội, bang).
- Đợt 4 / 5 / 6 con; hạ hết đợt này (MapServer báo `Poles.tien_killed/5`) mới ra đợt sau, xong 3 đợt thì Tiên Tôn giáng xuống.
- **Giữ được** (hạ Tiên Tôn): Linh Khí +1 (lộc ngày × (1 + 0,2 × bậc), tối đa 5), hết chiếm đóng, **cả hướng +20 % kinh nghiệm
  24 giờ** khi đánh quái (bản đồ cực, cõi vùng tự do của hướng, vùng thường theo `zone_dirs`; `battle.px`, Engine cộng vào hệ số
  kinh nghiệm). Thư: chủ cực 40 000 vàng + 8 Cực Ấn + 1 Ngọc Tâm Linh; phó tướng 20 000 + 4 Cực Ấn; ai hạ ≥ 1 con 5 000 + 2 Cực
  Ấn; 3 người nhiều điểm nhất thêm 1 Ngọc Ước Nguyện (mỗi con 1 điểm, Tiên Tôn 3). Bot không nhận.
- **Thất thủ** (hết 15 phút chưa hạ Tiên Tôn): chiếm đóng 24 giờ: không lộc ngày, khiêu chiến chỉ cần 3 trận liên tiếp; Tiên nhân
  còn lại biến mất (`MapServer.end_tien/1`). Không mất ghế ngay (chủ cực có thể đang offline — đề xuất đã chọn).
- **Phó tướng** (`pole_deputy`, chủ cực đặt bằng tên nhân vật): nhận thư báo trước và phần thưởng phó tướng.
- Menu → Sự kiện: dòng "🌫 Tiên nhân xâm chiếm Tứ Cực" (giờ lần tới / đang xâm chiếm tới mấy giờ) và ⓘ hướng dẫn
  (`EventGuide.guide("tien_nhan")`, số lấy từ rules). Đài Canh hiện dải trạng thái (đợt, số con còn, giờ còn, người góp sức nhiều
  nhất). Quản trị: `tien_start`, `tien_end`. Test chế độ `config :hac_long, :poles, auto: false`.

## Tứ Cực: Tranh Bá, Bang Tứ Tượng (Đợt 4, 2026-11-29)
- **Tranh Bá** (`RULES.poles.tranh_ba`): chủ nhật 20:00 giờ VN (cần ≥ 2 cực có chủ, thiếu thì báo hoãn). Hình nhân các chủ cực
  đánh vòng tròn bằng trận mô phỏng luật đồ sát thật (`SlayDuel.fight/2`), mỗi cặp 3 trận mỗi bên ra đòn trước. Bảng xếp theo
  số trận thắng; hòa thì xét đối đầu, rồi ai lên cực trước. Vô địch: "👑 Thiên Hạ Đệ Nhất" 7 ngày (hiện trên tên ở bản đồ,
  `champ` trong ảnh chụp bản đồ; `Poles.champion?/1`), người thật nhận thư 100 000 vàng, 20 Cực Ấn, 2 Ngọc Hỗn Nguyên, 1 Ngọc
  Sinh Mệnh. Kết quả từng cặp báo cả server; bảng gần nhất lưu ở dòng `pole_seats` "tranh_ba", hiện ở Đài Canh. Menu → Sự kiện có
  dòng "🏆 Tứ Cực Tranh Bá" và ⓘ. Quản trị `tranh_ba_run`.
- **Bang Tứ Tượng** (`RULES.poles.guild`): bang có thành viên giữ ≥ 3 cực thì mọi thành viên +10 % kinh nghiệm khi đánh quái
  (`battle.px`, cộng chung với kinh nghiệm hướng Tiên nhân). Bang của chủ cực ghi lúc lên ghế / gia cố / cập nhật hình nhân.
  Đài Canh hiện bang nào đang giữ bao nhiêu cực.
- Chưa làm từ đề xuất: không có. Khác đề xuất: Trung Cực không khóa (chúa tể cõi 10 cần cho chuyển sinh); Cực Ấn đổi danh hiệu
  thay cho khung tên / hiệu ứng cánh (game chưa có hệ đồ trang trí đó); Tây Cực hệ Thổ (game không có hệ Kim).

## Tứ Cực: điều kiện cánh cấp 3 (anh yêu cầu, 2026-11-29)
- Thay điều kiện "chuyển sinh ≥ 1": **vào bản đồ cực** (Đông / Nam / Tây / Bắc Cực) phải đang mặc cánh bậc ≥
  `RULES.poles.min_wing_tier` (3) — chặn ở cổng (`World.use_portal`), dịch chuyển (`World.can_travel?/2`, `travel/3`), đường đi
  của bot (`Brain.open?/2`); khiêu chiến cũng kiểm cánh (bot mô phỏng cũng vậy). Trung Cực không cần (chúa tể cõi 10 cần cho
  chuyển sinh).
- **Trong cực không tháo cánh**: lệnh tháo cánh / mặc cánh khác làm bậc cánh xuống dưới 3 bị từ chối (`Poles.keep_wing/2` bọc
  `equip` / `unequip` trong `Commands`); ra khỏi cực thì tháo bình thường. Đổi sang cánh bậc 3 khác vẫn được.
- Giao diện: Chọn bản đồ / bản đồ thế giới khóa cực "🔒 Cánh cấp 3" khi chưa mặc (`view.wingTier`), Đài Canh ghi điều kiện mới.

## Sòng bài: âm thanh (anh yêu cầu, 2026-11-29)
- 19 tiếng mới tổng hợp bằng Web Audio trong `sound.js` (như mọi tiếng khác, không dùng file âm thanh, tắt / bật / âm lượng
  chung ở Cài đặt): `shuffle` (xào bài), `deal` (phẩy lá khi chia / rút), `card` / `card_big` (đánh lá / đập bộ lớn — trước đây
  các trò gọi `card` mà bộ âm không có nên im lặng), `pass` (gõ bàn bỏ lượt / dằn), `sweep` (gạt bài hết vòng), `chop` (chặt
  heo: đập bàn + chiêng), `pig` (heo kêu "ụt ịt" khi thối heo / bị chặt), `instant` (tới trắng: pháo tép + kèn), `xi_bang`
  (mưa vàng lấp lánh), `xi_dach` (hợp âm sáng), `ngu_linh` (năm nốt đi lên), `quac` (kèn xìu), `chips` (phỉnh chạm nhau), `turn`
  (tới lượt mình), `coins` (mưa xu khi ăn), `roll` (bi lăn trong lồng lô tô), `gong` (chiêng khi có người kinh), `lid` (mở bát
  Bầu Cua).
- Gắn: Tiến Lên — chia (xào + phẩy theo nhịp lá bay), đánh, bỏ lượt / hết giờ, hết vòng, chặt / heo / pháo giấy (lần lượt cách
  nhau), tới trắng, tới lượt. Xì Dách — xào khi chia, phẩy mỗi lá bay, dằn gõ bàn, bài đặc biệt vừa lộ (ưu tiên bài mình), ván xong
  mình ăn mưa xu / thua xìu, tới lượt. Bầu Cua — đặt phỉnh, chọn phỉnh, mở bát, ăn tiền. Lô tô — bi lăn mỗi số, chiêng khi kinh,
  mua tờ, ăn tiền. e2e `casino_sounds.mjs`: mọi tiếng mới phát được, các trò chỉ gọi tiếng có trong bộ âm.

## Tứ Cực: bản đồ đẹp (anh yêu cầu, 2026-11-29)
- Bản đồ cực làm lại (`scripts/four_poles.py`): 34×24, 6 hàng trời phía trên, đài canh tròn ở giữa (hình nhân ô 17,12; bia
  17,8), 6 cột đá quanh đài, 4 tượng thần thú, 6 đèn đá, vật cảnh hai rìa, cổng vào mép trái / Thiên Môn mép phải hàng 15;
  `style: "pole"`.
- Client vẽ cảnh bằng code như Biển Long Vương / Đồi Sáo Diều (`poleLayer` / `poleBack` / `poleObj` / `poleAltar` /
  `poleOver` trong `map.js`, không cần hình mới):
  - **Bắc Cực**: trời đêm có sao và cực quang lượn, núi tuyết xa; đất tuyết lấp lánh, thông phủ tuyết, cụm tinh thể băng; viền
    sương lạnh.
  - **Nam Cực**: trời đỏ khói, núi lửa xa rực miệng và nhả khói; đất đá bazan với vết nứt dung nham phát sáng, vũng dung nham
    sủi bọt, cây cháy đầu cành than đỏ; ánh lửa hắt từ dưới.
  - **Tây Cực**: hoàng hôn, mặt trời lặn sau đồi cát, chim bay xa; cát gợn sóng, gió cát lướt, đá cát, dừa.
  - **Đông Cực**: trời giông, mây trôi, núi đá vôi dựng đứng mờ sương, chớp giật ngẫu nhiên (có tiếng sấm); cỏ ngọc, tre, đá
    ngọc lấp lánh.
  - Chung: đường đá lát, bệ đài tròn có bát quái, vòng 8 quẻ quay chậm quanh đài, cột sáng và hạt sáng bay lên theo màu cực, cột
    đá có phù văn sáng, tượng thần thú có quầng sáng, đèn đá. Lớp tĩnh dựng một lần vào canvas riêng (nhẹ khi vẽ mỗi khung).

## Tứ Cực: Sứ Giả (2026-11-29)

- Mỗi cực thêm NPC **Sứ Giả <Cực>** (role `pole_keeper`, hình `tower_guard`, ô (11,14) bên trái đài, `scripts/four_poles.py`).
  Bảng Sứ Giả là bảng Đài Canh cũ (`poleCard`: chủ cực / thần thú, chuỗi, lượt, luật, mua bùa, thao tác chủ cực, Cực Ấn, Tranh
  Bá, Tiên nhân).
- Hình nhân Đài Canh (`pole_guard`) không mở bảng nữa: chạm / đi đụng là khiêu chiến như Võ Đường (`poleHit`: đi vào tầm đánh của
  cánh, gửi `pole_challenge`). Chưa có Phân Thân Phù trong túi: toast chỉ tới Sứ Giả, không gửi lệnh. Nút ⚔ ở bảng Sứ Giả gọi
  `poleHit` (tự đi tới đài); sau đó anh bỏ nút này (2026-11-29): bảng chỉ ghi "chạm vào hình nhân trên Đài Canh". Server không đổi luật; trận mang `encounter.pole.npc` để ⚡ đánh trên bản đồ bám hiệu ứng vào hình nhân.

## Tứ Cực: bỏ Trung Cực, hình thần thú mới (2026-11-29, anh duyệt)

- **Bỏ Trung Cực**: cõi 10 trở lại vùng tự do **Thiên Giới Hỗn Mang** (tên, ô, cổng như trước Tứ Cực; khôi phục từ commit trước
  `2dd5832`), gắn vào **cuối nhánh Bắc**: Băng Nguyên Vĩnh Cửu → Vực Hư Không → Thiên Giới Hỗn Mang → Bắc Cực (Bắc vốn chỉ 2 cõi;
  Hư Không rồi Hỗn Mang hợp với phương Bắc tối). Bỏ Thiên Môn ở 4 cực (ô mép phải thành cây), bỏ `pole: center`, bỏ ô Trung Cực
  ở góc bản đồ thế giới. Chúa tể cõi 10 vẫn ở đó nên chuyển sinh từ lần 11 không đổi; vào cõi 10 không cần cánh (chỉ bản đồ cực).
- **Hình thần thú Hộ Cực** (`scripts/pole_beasts.py`, ảnh gốc ở `assets_src/pole_beasts/`, nguồn ở CREDITS): thay 4 hình DCSS tô
  màu bằng ảnh có giấy phép: Thanh Long = rồng xanh thân rắn (Redshrike, CC-BY 3.0), Chu Tước = phượng hoàng (ChasersGaming, CC0),
  Bạch Hổ = sư tử tuyết trắng sơn thêm vằn (Tracy, CC-BY 3.0; không tìm được hổ trắng pixel có giấy phép dùng được), Huyền Vũ =
  rùa gai "Snappa Kappa" tô mai đen huyền (crisisworks, CC-BY 4.0). Hình 96×96 (khung trận 96 px), phóng to số nguyên, nền trong.
  Bỏ 8 dòng `pole_*` khỏi `POLE_TINTS` để `e2e/tint_sprites.mjs` không ghi đè.

## Tứ Cực: quản trị, Chọn bản đồ (2026-11-29)

- **Quản trị**: thẻ "✦ Tứ Cực" (admin) cạnh thẻ Sự kiện: Tiên nhân xâm chiếm / kết thúc, chạy Tranh Bá, đưa từng cực về thần thú.
  Trước đây các lệnh này (`tien_start`, `tien_end`, `tranh_ba_run`, `pole_reset`) chỉ gọi được ở console. Lịch sự kiện (thẻ Lịch)
  đã có sẵn 2 dòng Tranh Bá / Tiên nhân.
- **Chọn bản đồ**: nút "Bản đồ thường" đổi thành "Bản đồ". 4 bản đồ cực (trước nằm lẫn trong nhóm "Không có quái") tách thành nhóm
  cuối "✦ Tứ Cực · cần đang mặc cánh cấp 3" (Đông, Nam, Tây, Bắc), nhãn "✦ đài canh". Thư viện thêm trường `pole`.

## Tứ Cực: Tiên Tôn mạnh theo CS (2026-11-29, anh báo "Tiên Tôn quá yếu so với lính")

- Nguyên nhân: lính Tiên nhân đi đường quái thường bản đồ phụ (`CsScale.adjust`, tăng theo chuyển sinh không giới hạn), còn Tiên
  Tôn đi đường trùm (`Engine.scale_event`, chỉ tính tới chuyển sinh `max_rebirths` = 10). Đo ở CS 99: lính 127 765 máu / 3 148
  công, Tiên Tôn 71 691 máu / 2 958 công (yếu hơn lính).
- Sửa (`World.spec_of` / `encounter`): Tiên Tôn (quái có `tien`) đi cùng đường với lính (`low_atk` + `CsScale.adjust`), không
  qua `scale_event`. Tỉ lệ giữ như thiết kế ở mọi mức CS: ≈ 5,3 lần máu, 2,5 lần công của lính (CS 99: 676 359 máu / 7 835 công),
  cộng đòn Tiên Ấn mỗi 3 lượt. Không đổi số trong `poles.json`. Test trong `poles_test.exs` (người CS 99 đánh lính và Tiên Tôn).

## Tứ Cực: đánh trên bản đồ (2026-11-29, anh yêu cầu "không mở bảng kỹ năng, đánh có hiệu ứng ở bản đồ")
- Trận khiêu chiến cực luôn đánh ngay trên bản đồ như Võ Đường bật ⚡, **kể cả khi chưa bật ⚡**: `QuickFight.active?/1` có
  mệnh đề riêng cho `encounter.pole` (trừ khi bấm ✋ Đánh tay hay đang 🤖 Tự đánh), nhịp như đánh người (`pvp_tick_ms`); client
  `trainFight` gồm trận cực (`encounter.pole.npc`), hiệu ứng kỹ năng / số sát thương bám vào hình nhân, không màn VS.
- Xong trận server tự rời (như ⚡); kết quả (thắng / thua / đoạt cực, thưởng) hiện ở thông báo, tải lại ghế. Bảng kết quả
  `poleResult` chỉ còn dùng khi đánh tay ở màn trận. e2e `tu_cuc`: vào trận mà vẫn ở bản đồ, tự rời, có thông báo ✦.
- (sửa 2026-11-29) Tải lại trang ở bản đồ cực: trước chỉ lấy ghế sau 15 giây nên Đài Canh hiện hình thần thú mặc định; nay đứng ở
  bản đồ cực mà chưa có ghế thì tải ngay (thử lại mỗi 2 giây nếu lỗi), đổi sang cực khác thì gắn lại hình nhân. e2e `tu_cuc`
  kiểm hình nhân hiện trong 3 giây sau khi tải lại.

## Tứ Cực: quản trị bỏ miễn khiêu chiến (2026-11-29, anh yêu cầu)
- Thẻ ✦ Tứ Cực: mỗi cực thêm nút **🛡 Bỏ miễn (N phút)** (sáng khi chủ cực đang miễn): lệnh `pole_unshield {dir}` →
  `Poles.admin_unshield/1` đặt `shield_until` của chủ cực về nil, khiêu chiến được ngay; ghi nhật ký quản trị. Không đổi
  `RULES.poles.shield_min` (người đoạt cực sau vẫn được miễn như thường). Test `poles_test.exs`, e2e `tu_cuc`.

## Ba chế độ đánh; Tứ Cực: hiệu ứng thần thú, lời thách trên đầu (2026-11-29, anh yêu cầu)
- **Ba chế độ** thay nút bật / tắt ⚡: bấm nút (cạnh 🤖) mở menu chọn ⚡ Đánh nhanh / 🎮 Đánh tay trên bản đồ / 📋 Mở bảng kỹ năng
  (lệnh `fight_mode` → `QuickFight.set_mode/2`, lưu `auto_cfg.quick` / `auto_cfg.hand`; lệnh `quick` cũ vẫn chạy, bật ⚡ thì tắt 🎮).
- **🎮 Đánh tay trên bản đồ**: trận với quái, đồ sát, Võ Đường, Tứ Cực ở lại bản đồ (`mapFight` gồm `handOn`), server **không**
  tự đánh (`QuickFight.active?` chỉ theo ⚡; Tứ Cực thì bỏ qua khi `hand`). Cột nút tròn 36 px sát mép phải bản đồ (`viewHandBar`,
  `#hand-bar`): tấn công, tối đa 5 kỹ năng đang mang (kiểm MP / hồi chiêu / khắc hệ như màn trận), máu, mana, chạy; gửi đúng lệnh
  như màn trận (`attack` / `skill` / `potion` / `mana` / `flee`), hiệu ứng vẽ trên bản đồ qua `quickTrack` (bỏ hiệu ứng màn trận).
  Vào trận tự dùng kỹ năng 1 (`handTick`; không đủ MP / hồi chiêu thì đòn thường; đồ sát chờ tới lượt mình). Trận xong tự `leave`
  sau 0,9 giây, thông báo như ⚡. Đánh từ tầm cánh như ⚡. e2e `fight_modes.mjs`; các e2e cũ bấm ⚡ dùng `fightMode()` trong `lib.mjs`.
- **Tứ Cực, ghế trống**: thần thú ở Đài Canh (NPC không `look`) trước không ghi vị trí vào `mpos` nên đòn của mình không bám vào
  thú, đòn của thú bay từ chỗ khác; nay `pole_guard` ghi vị trí như bao cát Võ Đường.
- **Lời thách**: chủ cực đặt lời thách thì luôn hiện như bong bóng chat trên đầu hình nhân Đài Canh (`g.motto`, vẽ ở `map.js`).

## Tứ Cực: Cực Ấn riêng từng cực, đổi ngọc; nút tấn công 🎮 (2026-11-29, anh yêu cầu)
- 4 vật phẩm `cuc_an_dong` / `cuc_an_nam` / `cuc_an_tay` / `cuc_an_bac` (hình con dấu màu thần thú, `gen_tu_cuc_assets.py`).
  Mọi thưởng Cực Ấn (`RULES.poles` vẫn ghi khóa `cuc_an`) quy về Cực Ấn của cực đó: `Poles.chest/2`, `cuc/2`, lộc ngày, lộc truyền
  thừa, thủ thắng, Tiên nhân; Tranh Bá theo cực vô địch đang giữ (`top.dir`). `Poles.cuc_id/1`.
- Cửa hàng (`RULES.poles.shop`): dòng có `pole` chỉ đổi ở cực đó (4 ấn thần thú), dòng không có `pole` đổi ở cả 4 cực (Ấn Tứ Tượng
  cần đủ 4 ấn; ngọc `stack`: Ước Nguyện 5, Hỗn Nguyên 6, Sinh Mệnh 6, Tâm Linh 8 Cực Ấn, nhận `n` món mỗi lần, tối đa 99). Giá
  ngọc tự đặt (DESIGN): thu nhập ≈ 10–20 Cực Ấn mỗi ngày (thắng khiêu chiến +1, lộc ngày 5 × Linh Khí, thủ thắng tối đa 10).
- Cực Ấn chung cũ (`cuc_an`) đổi tên "Cực Ấn Cũ", lệnh `pole_convert` đổi hết 1:1 sang Cực Ấn của cực đang đứng (không mất).
- Nút ⚔ tấn công ở cột 🎮: nền đỏ thẫm viền vàng, to hơn nút khác (nền vàng cũ làm chìm hình kiếm vàng).

## Tứ Cực: bot tranh cực theo giờ, bot đi Tiên nhân (2026-11-29, anh duyệt "tùy e đề xuất")
- Trước: mỗi 20 phút, 60 % một bot ngẫu nhiên đánh **1 trận**; muốn đoạt cực có chủ phải thắng 5 trận liên tiếp của **cùng**
  một người nên bot gần như không đoạt được (và bot không đủ cánh thì không đánh). Giữ cơ chế này.
- **Giờ tranh cực** (`RULES.poles.bot_waves`): 12:10, 18:40, 22:10 giờ VN (né Tiên nhân 20:30 thứ 3/6 và Tranh Bá 20:00 chủ
  nhật); mỗi cực tối đa `per_pole` = 2 bot đủ điều kiện (cánh cấp `min_wing_tier`, đã chuyển sinh; ngẫu nhiên, mỗi bot một cực
  mỗi lượt) lên đài đánh **liền một chuỗi** (`bot_streak`): thắng thì đánh tiếp tới khi thua, hết lượt trong ngày, đoạt cực hoặc
  không vào được (khiên miễn, đang giữ cực khác). Theo đúng luật người chơi (`do_start` / `do_finish`, trận `SlayDuel`), tranh
  cả thần thú, chủ cực người thật lẫn bot khác. Báo kênh hệ thống lúc bắt đầu; đoạt cực báo như thường.
  Quản trị: nút "⚔ Giờ tranh cực (bot)" (`pole_bot_wave`, `Poles.run_bot_wave/1`), báo số bot đủ điều kiện / số trận.
- **Bot đi Tiên nhân** (`Brain.tien_job/4`, đặt ngay sau Cổ Long): lúc xâm chiếm, bot vào được bản đồ cực (cánh cấp 3), đã
  chuyển sinh, máu ≥ 50 % → tới một cực đang bị đánh (chia theo tên bot), săn quái có `tien` (Tiên nhân, Tiên Tôn). Danh sách
  cực đang bị đánh đọc nhanh qua `Poles.tien_maps/0` (`persistent_term`, cập nhật mỗi lần trạng thái xâm chiếm đổi). Bot hạ
  quân được tính góp sức nhưng không nhận thư thưởng (như trước).
- Tranh Bá: bot đang giữ cực vẫn dự như trước (hình nhân tự đánh).

## Kiểu đánh chung: Tiên Tôn đánh chung, quản trị chỉnh theo sự kiện (2026-11-29, anh duyệt, "phần 3 như phòng sự kiện")
- Ba kiểu đánh chung một con quái (+ một mình), số ở `RULES.fight_styles.params`, kiểu từng sự kiện ở `events`, kiểu chọn được ở
  `allowed` (`HacLong.FightStyles`):
  | Kiểu | Ai vào | Máu | Công / thủ quái | Thưởng |
  |---|---|---|---|---|
  | Cổ Long (`world`) | cả server | +15 000 / người mới trong 2 phút đầu, trần 400 000 | cố định | theo phần sát thương (≥ 1 % máu mới nhận quà tham gia) |
  | Phòng sự kiện (`room`) | ai cũng vào | người vào sau +0,35 × máu gốc, chỉ 120 giây đầu, trần × 6 máu gốc | theo **chuyển sinh cao nhất** người đã vào | theo sự kiện |
  | Tổ đội (`party`) | cùng tổ đội | cộng theo người (như trước) | theo chuyển sinh từng người | mỗi người × 1,2 / số người |
  | Một mình (`solo`) | người chạm trước | — | theo người đánh | một người |
- Mặc định: Cổ Long = world, phòng sự kiện = room (cố định), **Tiên Tôn = room** (đổi từ tổ đội), lính Tiên nhân = solo,
  quái vàng / quái thường = party.
- Tiên Tôn kiểu room: bấm vào Tiên Tôn đang giao chiến → `World.join_room` dựng trận với số chuyển sinh = max(CS mình, `k` của
  trận), `Party.join_fight` nhánh room cộng máu (`Awaken.join` + `FightStyles.room_cap`) và nâng `k`. Mỗi người bị quái đánh
  riêng (sát thương lên người tính riêng). Điểm góp sức Tiên nhân theo phần sát thương (`Poles.tien_assist`: 10 % máu tối đa
  = 1 điểm, tối thiểu 1, tối đa bằng điểm trùm). Bot đang săn Tiên nhân thấy Tiên Tôn đang đánh thì vào đánh chung.
- **Thay đổi kèm theo**: trần × 6 và 120 giây đầu nay cũng áp cho phòng sự kiện thật (trước đây cộng máu không giới hạn).
- Quản trị: thẻ "⚔ Kiểu đánh chung" (ADMIN_GUIDE), lệnh `fight_styles` / `fight_styles_set`; lưu `persistent_term` + nhật ký
  quản trị op `fight_styles_state` (dòng mới nhất là trạng thái, kiểm lại khi nạp; ô không hợp lệ bị bỏ). Giới hạn từng thông
  số ghi ở `@limits` trong `FightStyles`.

## Tứ Cực: quản trị chỉnh sức Tiên nhân (2026-11-30, anh yêu cầu)
- 6 hệ số `RULES.fight_styles.params`: `tien.soldier_hp / _atk / _def` (lính Tiên nhân) và `tien.boss_hp / _atk / _def`
  (Tiên Tôn), mặc định 1 (như công thức), giới hạn 0,1–20. Nhân vào quái trận **sau** mọi phép tính mạnh theo chuyển sinh
  (`World.encounter` → `FightStyles.tien_scale/2`), nên áp cả lúc vào đánh chung kiểu phòng (máu gốc đã nhân, phần cộng máu
  theo người cũng tính trên máu đã nhân).
- Chỉnh ở Quản trị → thẻ "⚔ Kiểu đánh chung" → mục "👑 Sức Tiên nhân (Tứ Cực)", lưu chung trạng thái `fight_styles_state`;
  có hiệu lực với trận mở sau khi lưu. Kho Đồ (bảng Tiên nhân theo CS) tính theo hệ số đang dùng khi dựng.

## Tứ Cực: bot đi tới Đài Canh thật khi tranh cực (2026-11-30, anh báo "bấm Giờ tranh cực không thấy bot đi tới cực")
- Trước: lượt giờ tranh cực đánh **ngầm** ngay ở server (trận mô phỏng), bot vẫn ở chỗ cũ nên không thấy ai lên đài.
- Giờ: lượt chỉ **gọi** bot (`Poles.bot_wave` ghi `visits`, đọc nhanh qua `Poles.wave_visits/0`); bot (`Brain.pole_wave_job/4`,
  đặt ngay sau Cổ Long) bay / đi cổng tới bản đồ cực, đi tới cạnh Đài Canh rồi báo `Poles.bot_arrived/1` → khiêu chiến liền
  một chuỗi như trước (luật, khiên, lượt không đổi); đánh xong đứng lại `RULES.poles.bot_waves.linger_s` = 120 giây. Quá
  `visit_s` = 600 giây chưa tới (máu thấp, kẹt) thì vẫn đánh như cũ. Bot đang giữ cực không bị gọi.
- Quản trị "⚔ Giờ tranh cực (bot)" giờ báo "n bot đủ điều kiện, m bot đang đi tới Đài Canh" (trận đánh khi bot tới nơi).
- Ghi chú: bot chỉ chạy khi máy chủ bật bot (`HL_BOTS` / `RULES.bots.count` > 0) và có bot cánh cấp 3 + đã chuyển sinh.

## Khung game rộng; tên và danh hiệu của mình trên bản đồ; danh hiệu Tứ Cực trong hồ sơ (2026-11-30, anh yêu cầu)
- **Khung rộng**: màn hình từ 700px (iPad, máy tính) khung game rộng tới 1180px thay vì 520px (lớp `html.wide-ui`, CSS).
  Cài đặt → "Khung game rộng trên màn hình lớn", mặc định bật, lưu ở trình duyệt (`hl-wide`); tắt thì về khung hẹp như cũ.
  Điện thoại (< 700px) không đổi.
- **Tên mình trên bản đồ**: trước đây nhân vật của mình không có tên trên đầu. Giờ vẽ "[bang] tên" và danh hiệu như người
  chơi khác (✦ chủ cực, 👑 Thiên Hạ Đệ Nhất). Cài đặt → "Tên và danh hiệu của mình trên bản đồ", mặc định bật (`hl-selfname`).
- **Hồ sơ**: lệnh `inspect` gửi thêm `pole` (cực đang giữ) và `champ` (vô địch Tranh Bá); hồ sơ hiện ô "👑 Thiên Hạ Đệ Nhất",
  "✦ <danh hiệu cực>" (màu của cực) trước danh hiệu thành tựu.

## Bảng Tin theo cấp người chơi; nút "📍 Đi tới"; chấm báo nhiệm vụ (2026-11-30, anh duyệt A1–3, C8–10)
- Trước: 4 việc hằng ngày lấy ở 2 vùng gốc cao nhất đã mở (chỉ 6 vùng, cấp quái ≤ 35), thưởng theo cấp quái của vùng → từ
  cấp 30 ai cũng bị kéo về Đầm Lầy / Hang Hắc Long; cấp 90 cả 4 việc chỉ ≈ 2–3 con quái cùng cấp (~10 % một cấp).
- **Việc theo cấp** (`Daily.hunt_maps/1`): bản đồ chung có quái, không sự kiện / bí mật, tới được bằng bảng chọn bản đồ,
  cấp quái cao nhất trong [cấp − 8, cấp + 2] (`RULES.daily.level_window`), gần cấp nhất trước, tối đa 4 bản (`maps`);
  vượt mọi bản đồ (cấp > 52) thì cả 10 vùng tự do (quái theo cấp người đánh). Việc: hạ N một loại quái của một bản,
  hạ N quái bất kỳ **ở một bản đồ** (kiểu mới `map`, đếm theo bản đồ đang đứng; việc cũ kiểu `zone` vẫn đếm), hái / đào
  nguyên liệu có ở các bản đó (không có thì bản có điểm thu thập gần cấp nhất), câu cá. Mỗi việc ghi bản đồ (`map`).
- **Thưởng theo cấp người chơi** lúc sinh việc: kinh nghiệm = `reward.level_pct` × kinh nghiệm cần lên cấp (hạ quái 9 %,
  hạ quái ở bản đồ 11 %, hái 7 %, câu 7 % → cả 4 việc ≈ 34 % một cấp, mọi mốc cấp); vàng = vàng một quái cùng cấp ×
  `reward.gold_kills` (hạ quái × số con). Đo: cấp 50 ≈ 8 000 kn + 4 700 vàng; cấp 100 CS 2 ≈ 40 000 kn + 9 300 vàng.
- **Làm đủ 4 việc** (`RULES.daily.bonus`, một lần mỗi ngày, `daily.bonus`): +1 ngọc (Ước Nguyện / Tâm Linh / Sinh Mệnh,
  chọn theo tên + ngày), +3 Bình Máu Lớn; từ cấp 50 hoặc đã chuyển sinh thêm 2 Cực Ấn của một cực (chọn theo tên + ngày).
  Báo cùng thông báo nhận việc thứ 4; dưới danh sách việc ghi phần thưởng này.
- **📍 Đi tới**: việc hằng ngày (chưa xong) và nhiệm vụ Trưởng Làng đang làm có nút dịch chuyển tới bản đồ của việc (như
  bảng Chọn bản đồ: đủ cấp, tốn vàng như thường; ẩn khi đã ở đó / không tới được). Bản đồ của nhiệm vụ Trưởng Làng:
  `Quests.map_of/1` (bản đồ của vùng có quái / trùm / điểm thu thập cần), gửi kèm `QUESTS[].map`.
- **Chấm báo**: tab Menu và ô Nhiệm vụ hiện số việc đã xong chờ nhận thưởng (Bảng Tin + Trưởng Làng).
- **Trưởng Làng hết việc**: ghi "Việc tiếp theo mở ở cấp X (vùng)" / "Làm xong việc đang nhận…" / "Đã xong mọi việc của
  Trưởng Làng. Mỗi ngày xem việc mới ở Bảng Tin." thay câu chung chung.

## Sòng bài: chờ chia bài xong; quản trị 👁 Xì Dách thấy điểm (2026-12-01, anh yêu cầu)
- **Tiến Lên**: ván mới, server ghi `deal_until` = lúc hiệu ứng chia bài ở client xong (mỗi ghế tối đa 13 lá × 38 ms + 700 ms,
  khớp `tienlen.js trackTable`). Máy chơi chờ tới lúc đó mới đánh (`schedule_bot`: max(bot_delay, phần còn lại)); đồng hồ
  lượt đầu ván cộng thêm phần chờ này.
- **Xì Dách**: tương tự, 2 lá × số người × 90 ms + 700 ms (khớp `xidach.js runFlights`). Máy chưa rút, đồng hồ lượt cộng
  thêm; client khóa nút 🂠 Rút bài / Dằn tới khi lá cuối bay tới.
- Tắt trong test (`config :hac_long, :tienlen_deal_wait / :xidach_deal_wait, false`).
- **Xì Dách, 👁 của quản trị**: `peek` trả thêm `values` (`%{id => %{points, kind}}`, `Game.value/1`); dưới bài mỗi tay hiện
  "👁 điểm" (hoặc Xì Bàng / Xì Dách / Ngũ Linh / Quắc) như lúc lật bài, viền đứt, chỉ quản trị thấy.

## 5 kỹ năng mạnh nhất mỗi lớp khác hệ; hiệu ứng kỹ năng đa dạng (2026-12-01, anh yêu cầu)
- **Hệ của 5 kỹ năng tháp mạnh nhất (tầng 60–100) mỗi lớp nay khác nhau** (trước bị trùng: Kiếm Sĩ 2 ánh sáng + 2 bóng tối,
  Phù Thủy 2 băng, Tiên Nữ 3 ánh sáng + 2 gió, Đấu Sĩ 2 bóng tối). Đổi 7 kỹ năng, giữ hợp tên, không đổi số:
  | Lớp | Kỹ năng | Hệ cũ → mới |
  |---|---|---|
  | Kiếm Sĩ | Long Huyết | bóng tối → lửa |
  | Kiếm Sĩ | Bất Tử | ánh sáng → đất |
  | Phù Thủy | Bão Tuyết | băng → gió |
  | Tiên Nữ | Mũi Tên Thần | ánh sáng → sét |
  | Tiên Nữ | Tinh Linh Hộ Vệ | gió → đất |
  | Tiên Nữ | Thiên Tiễn Vũ | ánh sáng → băng |
  | Đấu Sĩ | Huyết Kiếm | bóng tối → lửa |
  Kết quả: Kiếm Sĩ gió / lửa / ánh sáng / đất / bóng tối; Phù Thủy gió / sét / lửa / băng / ánh sáng; Tiên Nữ gió / ánh sáng /
  sét / đất / băng; Đấu Sĩ sét / lửa / gió / ánh sáng / bóng tối. Chỉ ảnh hưởng khắc / bị khắc hệ với quái.
- **Hiệu ứng đa dạng** (`fx.js VARIANTS`): mỗi hệ 3 kiểu (kiểu gốc Phase 7 + 2 kiểu mới):
  lửa: cầu lửa / Cột Lửa (ấn + 3 cột phun) / Mưa Thiên Thạch; băng: mũi băng / Gai Băng trồi từ đất / Bão Tuyết;
  sét: tia sét / Sét Xích (nhảy 3 điểm) / Lôi Trận (ấn + 6 tia); gió: lưỡi gió + lốc / Phong Nhận (2 lưỡi lớn) / Cuồng Phong
  (3 lốc); đất: đá rơi / Gai Đá trồi / Địa Chấn (3 sóng); bóng tối: cầu + xúc tu / Hắc Trảo (3 vuốt) / Hư Không (ấn + xoáy hút);
  ánh sáng: cột sáng / Thánh Thương (3 giáo) / Thánh Quang Bùng (3 vòng + tia).
  Kiểu của kỹ năng (`ui.js fxVariant`): trong lớp, các kỹ năng cùng hệ xếp theo cấp mở lần lượt nhận kiểu 0, 1, 2, lệch theo
  lớp + hệ, nên kỹ năng cùng hệ trong một lớp không trùng hình và mọi lớp đều có đủ 3 kiểu. Chỉ là hình, không đổi luật.
- **Điểm xuất phát rõ** (anh góp ý 2026-12-01): kiểu mới nào chỉ hiện tại mục tiêu (Cột Lửa, Gai Băng, Bão Tuyết, Phong Nhận,
  Cuồng Phong, Gai Đá, Địa Chấn, Hắc Trảo, Hư Không, Thánh Quang Bùng) nay có vật bay theo hệ từ người ra chiêu tới mục
  tiêu trước (`PROJ`, 260 ms, kèm vệt hạt) rồi mới bùng. Kiểu đã có điểm xuất phát giữ nguyên: Mưa Thiên Thạch, Sét Xích,
  Lôi Trận (từ trời), Thánh Thương (bay từ người đánh). Thời điểm trúng (`impactMs`) tính cả đoạn bay để quái gục đúng lúc.
- **Xì Dách, 👁 trên điện thoại** (anh báo 2026-12-01, bàn đông thì ô người chơi đè lên hàng 5 lá sắp bốc): không đổi bố
  cục; sau mỗi lần vẽ (và khi đổi cỡ màn hình) ô nào đè lên hàng lá thì mờ 30 % (`peek-veil`) để thấy lá bên dưới; chạm /
  rê vào ô thì hiện rõ lại, vẫn bấm được.

## Tứ Cực: bot cập nhật hình nhân lúc mạnh nhất; bot online cho Tiên nhân (2026-12-01, anh yêu cầu)
- **Cập nhật hình nhân** (`Brain.effigy_job/2`, đặt ngay trước chuyển sinh): bot giữ cực đủ điều kiện chuyển sinh (cấp tối
  đa) mà hình nhân dựng lúc cấp thấp hơn hoặc ở lần chuyển sinh khác (`Poles.effigy_of/1`, đọc nhanh `persistent_term`, cập
  nhật mỗi lần ghế đổi) thì bay / đi tới bản đồ cực của mình, gửi `pole_refresh` (như người chơi), rồi mới về Làng chuyển
  sinh. Vì vậy hình nhân bot luôn là bản cấp tối đa của lần chuyển sinh gần nhất.
- **Bot online cho Tiên nhân** (`Poles.bots_call?/0`): từ lúc báo trước (`invasion.warn_min` = 10 phút) tới hết giờ xâm chiếm
  theo lịch (khi có cực có chủ), hoặc khi đang có cực bị đánh (kể cả quản trị mở): mọi bot đang offline vào game (kiểm mỗi
  phút như Huyết Nguyệt), bot đang online không thoát (`Bot.leave_ok?`). Bot đủ điều kiện thì đi đánh Tiên nhân như trước
  (`Brain.tien_job`), chủ cực bot cũng vậy.
- **Bot cấp tối đa tranh cực** (anh yêu cầu 2026-12-02, `Brain.contest_job/4`, ngay sau cập nhật hình nhân, trước chuyển
  sinh): bot đủ điều kiện chuyển sinh, chưa giữ cực, có cánh cấp 3 và đã chuyển sinh: xin lên đài (`Poles.volunteer/2`,
  mỗi bot mỗi ngày giờ VN một lần). Chọn cực: ghế thần thú trước, rồi ghế chủ có ít lần chuyển sinh nhất; bỏ ghế đang có
  khiên và ghế của mình. Sau đó y như giờ tranh cực: bay / đi tới Đài Canh, tới nơi khiêu chiến liền một chuỗi (luật, lượt
  không đổi), đứng lại 2 phút, rồi mới về chuyển sinh. Không có ghế nào mở / đã thử hôm nay: chuyển sinh luôn.
- Test Tứ Cực: `setup` bỏ cả chiếm đóng (test kết thúc Tiên nhân để lại cực bị chiếm đóng, làm test khác lệch số trận cần
  thắng tùy thứ tự chạy).
- **Chủ cực bot giữ cực mình trước khi Tiên nhân xâm chiếm** (anh yêu cầu 2026-12-02, `Brain.tien_job` qua
  `own_pole_only`): bot đang giữ cực chỉ tới cực của mình khi cực đó đang bị đánh; cực mình đẩy lùi xong thì sang giúp các
  cực khác đang bị đánh (anh chỉnh lại cùng ngày). Bot không giữ cực vẫn chia đi giúp các cực như trước.

## Tứ Cực: Tiên nhân được ưu tiên (2026-12-03, anh báo "quản trị gọi Tiên nhân mà bot chủ cực vẫn treo ở Làng")
- Nguyên nhân (rà mọi nhánh): việc đánh Tiên nhân (`Brain.tien_job`) đứng sau rèn đồ, ghép cánh / pha dòng, mua bình (có
  khi đi Thủ Kho rút vàng), chuyển sinh, câu cá đuổi Long Vương, Cổ Long; tiến trình bot còn **đứng nghỉ sau khi gục** và
  **treo máy** (đứng yên vài phút) trước cả khi hỏi Brain; ngưỡng máu của Tiên nhân (50 %) khác ngưỡng hồi máu (45 %) nên
  máu 45–50 % bot đi làm việc khác.
- Sửa (`Brain.invasion_for?/2`: có cực đang bị đánh, bot đã chuyển sinh, vào được bản đồ cực):
  - không treo máy, không đứng nghỉ sau khi gục khi đang có Tiên nhân (`bot.ex invading?/0`);
  - không tháo cánh ra ghép / tháo đồ pha dòng (tháo cánh thì không vào được cực);
  - đang ở Tháp Vô Tận thì ra cổng đi giữ cực (như săn Long Vương; Quảng Trường Quỷ / Lâu Đài Máu / Kalima đang dở thì
    đánh nốt);
  - đi đánh Tiên nhân ngay sau uống bình / xử lý tháp, trước mua bình (chỉ mua khi hết sạch bình), rèn đồ, chuyển sinh,
    tranh cực, câu cá, Cổ Long; máu dưới 45 % thì hồi trước rồi mới đi (cùng ngưỡng);
  - vẫn trước Tiên nhân: trận đang đánh dở (đánh xong), Huyết Nguyệt khi bot bị gọi vào Pháp Trường, phòng sự kiện đang dở.
- Bot offline: vào game trong vòng 1 phút (kiểm mỗi phút, `Poles.bots_call?/0`).
- Chạy thử 16 bot, 2 bot chủ cực: cả hai tới cực mình ngay, đánh liên tục; Tây Cực đẩy lùi xong thì chủ Tây sang giúp Nam
  Cực. Bot chủ Nam (cấp 16, 20 lần chuyển sinh) yếu so với Tiên nhân (mạnh theo số lần chuyển sinh), gục nhiều lần, hồi
  sinh ở Làng rồi quay lại.

## Tứ Cực: chủ cực mượn sức hình nhân lúc Tiên nhân (2026-12-03, anh yêu cầu)
- Lúc Tiên nhân đang xâm chiếm, chủ cực đứng ở bản đồ cực **bất kỳ** (không cần cực mình) gặp Sứ Giả thấy thêm lựa chọn:
  **💪 Dùng sức hình nhân** (toàn bộ chỉ số hình nhân cực mình: bản dựng lúc gia cố / cập nhật hình nhân) hoặc **Giữ sức
  hiện tại**. Đang mượn thì Sứ Giả có nút **↩ Trả sức**.
- `HacLong.Game.Effigy` (hàm thuần): thay cấp, số lần chuyển sinh, điểm chỉ số, đồ đang mặc, kỹ năng (bộ, thông thạo), thú,
  ban phước / món ăn / đồ uống, Long Khí bằng của hình nhân; đồ đang mặc của mình cất đi, đồ của hình nhân thay vào
  (`gear`); máu / MP giữ tỉ lệ. Lệnh `pole_borrow` / `pole_unborrow` (Session).
- **Tự trả**: hết Tiên nhân (Poles gọi `Session.effigy_end/1` cho các chủ cực; đang trận thì trả ngay sau trận), rời khỏi
  4 bản đồ cực, hoặc bấm Trả sức.
- **An toàn dữ liệu**: lưu database luôn lưu nhân vật thật (`Characters.save!` gọi `Effigy.real/1`), server khởi động lại
  giữa chừng nhân vật vẫn nguyên; kinh nghiệm kiếm được lúc mượn cộng dồn riêng (`effigy_swap.xp`) rồi cộng vào nhân vật
  thật khi trả; đồ nhặt / nhận thêm lúc mượn giữ lại.
- Lúc mượn **khóa**: mặc / tháo / khóa đồ, ép / pha / rèn / bán / hủy đồ, Thủ Kho, chuyển sinh, cộng / đặt lại điểm, bộ kỹ
  năng, thú, danh hiệu, cập nhật / gia cố hình nhân, khiêu chiến Đài Canh, đồ sát / thách đấu, Võ Đường, vào Tháp / sự kiện;
  giao dịch trực tiếp cũng chặn (`Session.hold`). Sức mượn chỉ để đánh Tiên nhân.
- **Bot** (anh yêu cầu cùng ngày, `Brain.borrow_job/2`): bot chủ cực lúc Tiên nhân, đứng ở bản đồ cực, hình nhân mạnh hơn
  mình (cấp hoặc số lần chuyển sinh cao hơn) thì gửi `pole_borrow` trước khi đánh. Đang mượn thì Brain chỉ hồi máu và đánh
  Tiên nhân (không làm việc có lệnh bị khóa, không thì lặp lỗi mãi); hết Tiên nhân / rời bản đồ cực mà còn mượn (lúc đó đang
  trận nên Session chưa trả được) thì gửi `pole_unborrow`. Chạy thử 16 bot: 2 chủ cực vào cực là mượn (cấp 21 · CS 20 →
  cấp 100 · CS 22), gục về Làng thì tự trả, quay lại mượn tiếp, hết sự kiện cả hai về như cũ.

## Tứ Cực: quản trị kiểm tra mượn sức hình nhân (2026-12-03, anh yêu cầu)
- Thẻ ✦ Tứ Cực (Quản trị) thêm mục **💪 Mượn sức hình nhân**: mọi người đang mượn (Session đang chạy, cả bot), mỗi dòng:
  tên, hình nhân cực nào, sức đang dùng (cấp / CS) và sức thật, đang ở bản đồ nào, có đang trận không, kinh nghiệm chờ
  cộng; ⚠ ca bất thường (đã hết Tiên nhân / không ở bản đồ cực mà còn mượn).
- Nút: **↩ Trả sức** từng người, **🩹 Sửa ca bất thường**, **↩ Trả sức tất cả** (hỏi lại), **🔄 Kiểm tra lại**. Trả sức
  chạy cả khi đang trận (`Session.effigy_force/1`); người chơi nhận thông báo. Lệnh `effigy_list`, `effigy_fix {uid | all |
  stale}` (ghi nhật ký quản trị).

## Đồ sát: gỡ kẹt khi chốt trận lỗi (2026-12-03, anh báo "bị treo, không làm được gì": máu đối thủ 0, "Lượt của đối thủ · 0s")
- Nguyên nhân: lỗi em gây ra cùng ngày: lúc thêm mượn sức hình nhân em chặn `Session.hold` với người đang mượn (để chặn
  giao dịch), nhưng `hold` còn dùng để chốt trận đồ sát / đấu trực tiếp (giữ hai nhân vật ghi kết quả) và trả vàng sòng
  bài. Đối thủ (bot chủ cực đang mượn sức) không giữ được → `Slay.settle` bỏ dở: trận đã xóa khỏi `Slay` nhưng hai nhân
  vật vẫn "đang trận", giao diện khóa nút trong lượt đối thủ → kẹt.
- Sửa: bỏ chặn `hold`; chặn đúng chỗ giao dịch trực tiếp (`Trade.settle`: "Có người đang mượn sức hình nhân").
- Chốt trận không xong vì bất kỳ lý do gì (không giữ được ai, lỗi giữa chừng): `Slay.unstick/1` → `Session.slay_unstick/1`
  cho cả hai: trận kết thúc như bỏ chạy, không mất gì (cả đồ sát lẫn đấu trực tiếp), ghi lỗi.
- Lớp an toàn phía người chơi: "Lượt của đối thủ" quá giờ 15 giây (không có giờ thì 45 giây) mà không có gì đổi → client
  gửi `slay_check` (mỗi 10 giây tối đa một lần); trận không còn ở `Slay` thì thoát trận. Gỡ được cả các ca kẹt cũ.
- Lúc nạp nhân vật (`Session.init`, `stale_slay/2`): trận đồ sát / đấu trực tiếp đã lưu mà không còn ở `Slay` (server
  vừa khởi động lại sau deploy, chốt trận lỗi) → kết thúc ngay như bỏ chạy, không mất gì; vào game (F5) là hết kẹt.
- Gỡ ngay một ca đang kẹt: Quản trị → tìm người → 🏠 Về Làng (như trước).

## Quản trị: bật / tắt bot chat (2026-12-04, anh yêu cầu)
- Quản trị → khung Bot (cạnh "Bật / tắt bot") thêm công tắc **Bot chat**: tắt thì bot không nói trên kênh chat bản đồ
  (`Bot.say`) và máy chơi không nói trong sòng bài (Tiến Lên `BotTalk` qua `RoomServer.bot_talk`; Xì Dách, Bầu Cua, Lô tô qua
  `Tet.bot_lines`). Bot vẫn chạy, chơi bình thường; chỉ im lặng.
- `HacLong.Bots.chat_on?/0` (`persistent_term`), lưu ở nhật ký quản trị (op `bots_chat`, dòng mới nhất), giữ qua khởi động
  lại; chưa đặt bao giờ: bật. Lệnh `bots_chat {on}`; `flags` trả `bots_chat`.


## Bỏ hẳn Đài Phúc Lành / Đá Dịch Chuyển (2026-12-04, anh chọn phương án A)
- Đài Phúc Lành đã bỏ phúc lành từ trước, ô `W` chỉ còn "ghi nhận" cho thành tựu, đi lại đã có Chọn bản đồ. Bỏ hẳn: xóa
  ô `W` trên 21 bản đồ (thay bằng ô nền của chỗ đứng cạnh đó), bỏ ký tự `W` khỏi bảng ô, bỏ `HacLong.Game.Blessing`,
  `RULES.blessing`, cột `waystones` / `blessing` khỏi schema (cột trong database giữ nguyên, không đọc nữa).
- Chỗ đứng cạnh đài cũ thành trường `entry: [x, y]` của bản đồ: Làng dùng làm chỗ xuất hiện / về Làng / gục ngã;
  bản đồ khác dùng khi vị trí lưu không còn đi được (`Maps.entry/1`). Tết: lân múa quanh ô trên `entry` như cũ.
- Sửa lỗi sót: gục ngã ở bản đồ thường trước đây còn hồi sinh cạnh đài đã chạm (`Blessing.respawn`); nay luôn về Làng.
- Thành tựu "Lữ Khách": "Ghé mọi bản đồ phụ (trừ bản đồ bí mật)" (`Maps.travel_ids/0`: bản đồ phụ, không bí mật, không
  sự kiện; đếm theo `visited` có sẵn). Ai đã nhận thành tựu cũ vẫn giữ (danh sách `achievements` không bị thu lại).

## Tết: quản trị mở múa lân ngay (2026-12-04, anh yêu cầu)
- Thẻ 🧧 Tết có nút 🦁 Múa lân ngay (lệnh `tet_lion`): `Tet.lion_now/0` ghi giờ hết buổi (`persistent_term`, 4 phút, bằng
  `LION_MIN` trong tetmap.js) và phát `tet_lion` cho mọi người đang online; người vào game giữa buổi nhận phần còn lại
  qua `Tet.client().lion_left`. Client (`TetFx.lion`, `TetMap` `lionPhase`) chạy hết buổi rồi về lịch thường mỗi 2 giờ.
- Chỉ là hình: vẫn cần đang Tết và mục `map_fx` bật (hoặc máy đang xem trước Tết); không thì quản trị được báo.

## Huyết Nguyệt: bot tự vào (2026-12-04, anh báo "không thấy bot đi sự kiện Pháp Trường")
- Trước đây bot chỉ vào Pháp Trường khi quản trị bấm Gọi bot, và chỉ gọi bot đang online (bot đang nghỉ không bao giờ
  tới, trái với ghi chú cũ "bot offline vào lại ngay"). Nay trăng mọc (quản trị mở hay lịch hằng ngày) là mọi bot được
  gọi (`RULES.blood_moon.bots_auto`, mặc định true); bot đang offline thấy mình được gọi thì vào lại (kiểm mỗi phút).
  Nút Gọi bot vẫn còn (gọi lại cả bot đang offline), Cho bot về vẫn như cũ.

## Bot đi sự kiện: Rồng Đỏ, Phù Thủy Trắng (2026-12-04, rà soát cùng lúc)
- Xâm lăng (`HacLong.Raids`) trước đây bot không đi. Nay bản đồ còn quái xâm lăng được gộp vào `opts.invasion` như
  Golden Invasion: bot hợp cấp sang bản đồ đó, đánh lính xâm lăng trước; con đầu đàn chỉ đánh khi cấp ≤ cấp bot +
  `RULES.bots.events.raids.leader_over` (3). Bỏ `raids` khỏi `RULES.bots.events` thì tắt.
- Chưa làm (cần anh chọn): bot vào Hỗn Chiến Thành (mua vé, vào lúc mở cửa, hỗn chiến), bot dự Công Thành Chiến (theo bang).

## Bảng xếp hạng gọn lại (2026-12-04, anh chọn)
- Bỏ 4 bảng cũ: Săn nhiều (tổng quái hạ, gần trùng Cấp cao), Diệt rồng (ai hạ Hắc Long trước, từ khi có cấp 100 + chuyển
  sinh ai cũng qua), Bang diệt Cổ Long (sát thương cộng dồn mãi), Đấu trường (Elo). Còn: Cấp cao (lọc theo lớp), Tháp, Bang.
- Chỉ bỏ bảng: số liệu vẫn ghi như cũ (`kills`, `victory_at`, `guilds.boss_damage`, điểm đấu trường trong hồ sơ), thành
  tựu dùng các số đó không đổi.

## Thành tựu gọn lại (2026-12-04, anh chọn)
- Bỏ 16 thành tựu (49 → 33):
  - quá dễ từ khi có cấp 100 + chuyển sinh: Chiến Công Đầu, Có Nghề, Lão Luyện, Trùm Đầu Tiên, Đại Gia, Thần Binh,
    Buông Cần, Chăm Chỉ, Thầy Dạy Thú;
  - trùm vùng cũ: 5 "Diệt <trùm vùng>" + Diệt Rồng;
  - Lì Đòn.
- Nhân vật nạp từ database: id thành tựu không còn thì bỏ (`Achievements.known/1`); danh hiệu đang đeo không còn thì về
  không danh hiệu (`known_title/1`). Số liệu (số quái hạ, trùm đã hạ, lần hạ Hắc Long…) vẫn ghi như cũ.

## Hồ sơ: hiện danh hiệu Tứ Cực (2026-12-04, anh yêu cầu)

- Trước: 👑 Thiên Hạ Đệ Nhất và ✦ <Cực> Chủ chỉ hiện trên đầu nhân vật ở bản đồ.
- Nay đầu trang Hồ sơ (của mình và của người khác) và bảng người chơi bấm trên bản đồ cùng hiện 3 thẻ, chung một hàm
  `honorTags` (`ui.js`): 👑 Thiên Hạ Đệ Nhất (`champ`), ✦ danh hiệu cực đang giữ (`pole`, màu theo `GAME_DATA.POLES`),
  danh hiệu thành tựu (`title`). Server vốn đã gửi `pole`/`champ` trong trả lời "profile"; chỉ đổi giao diện.

## Tranh Bá: ghi số trận hòa (2026-12-04, anh chọn cách 1)

- Mỗi cặp vẫn đánh 2 × `rounds` trận. Trận quá 200 lượt (SlayDuel `:draw`) hoặc lỗi thì không bên nào thắng; trước đây
  thông báo chỉ ghi số trận thắng nên "4–0" trông như chỉ đánh 4 trận.
- Nay mỗi trận đấu có thêm `dr` (số trận hòa), thông báo ghi "Nam Cực 4–0 Bắc Cực (2 hòa)"; bảng xếp hạng thêm `draws`,
  giao diện hiện "· N hòa". Luật thắng/thua, xếp hạng không đổi.

## Bang của bot (2026-12-04, anh chọn "Bang riêng của bot")

- Công Thành Chiến chỉ cho bang đã đăng ký vào, bot trước đây không ở bang nào. Nay khởi động bot (`HacLong.Bots.Guilds.ensure/1`)
  thì có sẵn các bang `RULES.bots.guilds.list` (Long Hổ Môn [LHM], Thiên Ưng Bảo [TUB]): chưa có thì lập, **không tốn vàng**
  (người thật lập bang tốn `guild.create_cost`); bang chủ là bot đầu tiên chưa có bang.
- Bot chưa ở bang nào được chia đều (vào bang bot đang ít người nhất còn chỗ, sức chứa theo cấp bang như người thật). Bot đã ở bang
  giữ nguyên; không đụng tới bang người thật. Tên / ký hiệu trùng bang người thật (bang chủ không phải bot) thì bỏ bang đó.
- Bang bot hiện như bang thường (danh sách bang, tag trên tên, bảng Bang, Chủ Thành). Quỹ 0 nên cấp 1, không ai góp.

## Bot vào Hỗn Chiến Thành, Công Thành Chiến (2026-12-04, anh đồng ý)

- **Hỗn Chiến Thành:** lúc cho vào, bot đủ cấp được chọn (`bots.events.chaos_castle.join` = 0.6, chọn theo tên + giờ mở nên mỗi
  lượt một nhóm khác, `Brain.cc_pick?/2`) tới Người Gác Tháp: có vé thì vào, không thì mua (vàng dư). Việc này đứng trước rèn
  đồ / chuyển sinh vì chỉ cho vào 5 phút.
- **Công Thành Chiến** (`bots.events.castle_siege`): bot bang chủ / phó bang đăng ký lúc chưa đánh khi vàng dư đủ
  `register_gold` (rút Thủ Kho nếu thiếu); lúc đánh, bot trong bang đủ cấp vào thành; gục thì vào lại ngay (không nghỉ sau khi
  gục, không treo máy); bot đang offline của bang được gọi online (như Tiên nhân).
- **Trong thành** (`Brain.arena_play/4`, đứng trước mọi việc khác vì rời bản đồ là bị loại): chỉ uống bình và đánh. Chưa tới
  lúc hỗn chiến thì đứng chờ. Công Thành Chiến: Vương Miện trong tầm, chưa ai đánh, bang mình không giữ thì đánh nó trước
  (thử thật: không ưu tiên thì bot đồ sát nhau mãi, 5 phút không bang nào giữ được); rồi đồ sát người trong tầm (khác bang;
  bỏ người đang được bảo vệ / đang đồ sát / dưới cấp đồ sát); không ai trong tầm thì đi tới Vương Miện (bang mình giữ: đi về
  phía người bang khác). Hỗn Chiến Thành: đồ sát người trong tầm, không thì đánh quái gần nhất, hết quái thì đi tới người.
- Bot không thoát game khi đang trong thành / bang đang Công Thành. Lượt xong (hoặc bot bị loại) mà bot còn đứng trong thành vì
  đang dở trận lúc kết thúc thì đánh xong tự về Làng.
- Thử thật 16 bot: Hỗn Chiến Thành 4 bot vào trong 90 giây, hạ 74/76 quái, có bot đồ sát bot khác; Công Thành Chiến 2 bang bot
  tự đăng ký, 6–9 bot đánh trong thành, Long Hổ Môn hạ Vương Miện sau ~1 phút và thành Chủ Thành.

## Lọc đồ: nhẫn, dây chuyền, nguyên liệu (2026-12-04, anh yêu cầu)

- Trước: Tự đánh (lọc đồ) và Tự hủy đồ rơi luôn giữ nhẫn, dây chuyền, cánh, ngọc, nguyên liệu. Nay thêm 3 ô "Giữ lại":
  **Nhẫn** (`ring`), **Dây chuyền** (`pendant`), **Nguyên liệu** (`mat`) trong `RULES.auto.keep`, mặc định đã tích
  (`keep_default`).
- Nhẫn / dây chuyền: giữ khi tích ô của nó, hoặc khớp ô khác (vd nhẫn Excellent khi tích Excellent). Bỏ hết thì hủy như
  trang bị khác.
- Nguyên liệu = vật phẩm `slot: "material"` rơi từ quái (mảnh vé / vé Quảng Trường, Lâu Đài, Hỗn Chiến Thành, Dấu Ấn
  Kundun, Bí Kíp, đồ lễ hội, đồ xâm lăng), **trừ ngọc** (luôn giữ). Không tích thì hủy ngay lúc rơi (`Engine.loot_item/6`,
  `AutoHunt.trash_item?/2`), đếm vào "đã hủy" của Đánh nhanh, ghi "🗑 Tự hủy …". Áp khi Tự hủy đồ rơi đang bật, hoặc Tự đánh
  đang chạy kiểu lọc đồ.
- Cài đặt lưu trước đó (`auto_cfg` không có `keep_v`): lúc nạp nhân vật thêm 3 ô mới vào danh sách giữ (tự đánh lẫn tự hủy)
  để không ai bị hủy nhẫn bất ngờ (`AutoHunt.migrate/1`); lưu mới đánh dấu `keep_v: 2`.
- Cánh không rơi từ quái (chỉ ghép ở Máy Hỗn Nguyên, `chaos.json`), nên bỏ chữ "cánh" khỏi ghi chú; trong mã cánh vẫn luôn giữ.
  Đồ trùm rơi lần đầu vẫn luôn giữ khi Tự hủy đồ rơi.

## Hồ sơ: bỏ Trùm đã hạ, Đấu trường thắng / thua (2026-12-04, anh yêu cầu)

- Bỏ 2 dòng trong hồ sơ và 2 trường `counts.bosses`, `arena` ở server (`HacLong.Profile`). Số liệu vẫn lưu như cũ.

## Sự kiện: ghi lý do không vào được (2026-12-05)
Người chơi có vé nhưng nút vào Loạn Chiến Đài bị khóa mà không biết vì sao (lúc đó đã qua `entry_minutes` phút cho vào, đang hỗn chiến). Quyết định: mọi thẻ sự kiện (Quảng Trường Quỷ, Lâu Đài Máu, Loạn Chiến Đài, Công Thành Chiến, Kalima) khi nút vào bị khóa hiện thêm một dòng "🔒 lý do" dưới nút — lấy điều kiện đầu tiên chưa đạt theo thứ tự: chưa mở / hết giờ vào (kèm giờ mở lượt sau), đã vào đợt này, thiếu vé (kèm cách có vé), bang chưa đăng ký (Công Thành), hết máu. Thiếu cấp đã có dòng riêng nên không lặp. Chỉ là hiển thị: server vẫn kiểm như cũ, không đổi luật.

## Dọn dẹp sau rà soát (2026-12-05)

Rà soát toàn bộ game tìm phần thừa của các phase trước (anh duyệt danh sách A1–A12; giữ ứng dụng MU gốc ở thư mục gốc repo).

- **Rương Gia Truyền** (đã bỏ ở Phase 5): xóa `Chests.open_daily`, `Accounts.sibling_chest?`, cờ `chestReady`, lệnh
  `chest_open`, `RULES.chests.daily`, NPC role `chest`, hình rương gỗ / bạc / vàng và `npcs/home_chest.png`.
- **Nhà / Đài Phúc Lành** (đã bỏ): migration `drop_removed_feature_columns` xóa cột `characters.chest_day`, `furniture`,
  `decor`, `blessing` và bảng `home_likes` (down tạo lại cột rỗng). Xóa `assets/decor/`, `tiles/waystone.png`,
  `tiles/blessing.png`, mục tương ứng trong `CREDITS.md`, chữ còn sót trong mã / trợ giúp chỉ số.
- **Thang vùng**: bỏ khóa không còn đọc (`realms.ladder.sample_days`, `min_sample`, `min_sample_bots`, `max_step`,
  `recompute_at`, `_bots_doc`) và hàm `RealmLadder.k/1`; viết lại `_doc`. Giữ `maps_per_realm`, `depth_step` (script
  `gen_realms.py` dùng).
- **Khóa rules không đọc**: `daily.rare_gather_zone`, `bots.ladder_margin`, `bots.fit.skill_mult`, `bots.forge.realm_kills`.
- **Hàm chết**: `Engine.worn_slot/2`, `Maps.water_tiles`, `Gear.ancient_rules`, `TienLen.Shop.default_back`,
  `TienLen.Room.bot_level`, JS `canKite`, `pc0`, `wearLines`, `seaTile`. CSS: bỏ ~30 lớp không còn phần tử nào dùng.
- **Hình không dùng**: `icons/sword-clash.svg`.
- **Từ điển EN**: bỏ 269 câu và 109 tên không còn trong mã / dữ liệu (câu có đoạn chữ ≥ 4 từ không tìm thấy). Giữ tên
  quái Tháp ghép tiền tố ("… Cổ Đại", "… Hắc Ám"…) và "Đón …" (thành tựu Tết theo năm). `i18n_check` còn báo 5 câu cũ
  có trong file quét cũ (`tmp/e2e/i18n_vi_strings.json`), không còn trong game; quét lại là hết.
- **Tài liệu**: sửa chỗ cũ trong USER_GUIDE (Hắc Long ghép ở Lão Hỗn Nguyên, bỏ Rương Gia Truyền), ADMIN_GUIDE, EVENTS;
  chuyển kế hoạch / báo cáo phase cũ vào `docs/archive/`.
- **e2e mồ côi**: script chạy được thì thêm vào `e2e/run.mjs`; script cần tham số riêng (rpc elixir) hoặc là công cụ thì ghi
  rõ trong `e2e/README.md`.

## Giao diện B1–B8 (2026-12-05)

Theo đợt rà soát (anh duyệt B1–B8). Chỉ là giao diện, không đổi gameplay / protocol.

- **B1 Hướng dẫn:** thông báo "Hướng dẫn x/4" (server `notice`) không bật toast khi thẻ hướng dẫn đang hiện ở tab Bản đồ; thẻ nháy
  sáng (`.card.tut.flash`) và vẫn có tiếng. Ở tab khác vẫn toast như cũ.
- **B2:** Menu → Cài đặt dùng icon bánh răng `icons/gear.svg` (tự vẽ, CC0).
- **B3:** công tắc gạt `toggle(act, on)`: vẫn là `<button aria-pressed>` (giữ tương thích e2e / bàn phím), chữ Bật / Tắt bên cạnh.
  Bảng quản trị giữ nút cũ.
- **B4:** Thành tựu: 8 cái chưa đạt gần xong nhất, phần còn lại và phần đã đạt trong `<details>`. Kỹ năng: chưa mở thì bỏ mô tả,
  phần hướng dẫn + Tháp Vô Tận thu gọn. Cài đặt: 4 thẻ **Hiển thị / Âm thanh / Đánh quái / Tài khoản** (đề xuất ghi "Bang", nhưng
  Cài đặt không có mục bang; Tự hủy đồ rơi tách thành thẻ Đánh quái). Thẻ đang chọn lưu `localStorage` `hl-setgrp`.
- **B5:** lịch sự kiện (Menu và quản trị) có dòng tiêu đề ngày; sự kiện đang diễn ra xếp vào hôm nay; ô giờ chỉ ghi HH:MM.
- **B6:** ẩn thanh tự đánh khi bản đồ không có quái **và** là vùng an toàn (`RULES.slay.safe_maps`, hiện chỉ Làng). Bản đồ đồ sát
  được mà không có quái vẫn giữ thanh (chọn kiểu đánh khi đồ sát).
- **B7:** lớp phủ sòng bài (`.tl-overlay`) chừa chiều cao thanh tab (`--tabs-h`, tính sau mỗi render và khi đổi cỡ cửa sổ); bấm
  tab đóng mọi lớp phủ sòng (TL / XD / BC / LT `close()`), ván vẫn chạy ở server.
- **B8:** Menu 4 nhóm (Chiến đấu / Xã hội / Sưu tầm / Hệ thống; mục mới chưa xếp nhóm vào Hệ thống). Điện thoại 4 cột;
  máy tính ≥ 900px có mô tả ngắn dưới mỗi ô.


## Tính năng C1–C6 (2026-12-05)

Kèm hiệu ứng E1–E3.

Theo đợt rà soát (anh duyệt). Số liệu ở `rules.json` `ui_prefs`, `event_nav`. Không đổi gameplay (thưởng, xác suất).

- **C1 Báo trước sự kiện:** client tải ngầm lịch sự kiện (`events_schedule`, như Menu → Sự kiện) mỗi 60 giây khi tab đang mở;
  sắp mở thì báo một lần ở mỗi mốc `event_nav.alert_min` (5, 1 phút), lúc mở báo một lần nếu lần tải trước còn chưa mở (vào game
  giữa lúc sự kiện đang mở thì không báo dồn). Dải báo trên cùng, tự tắt sau 25 giây, có **Đi ngay** (nếu có đường đi) hoặc
  **Xem**. Công tắc trong Cài đặt → Hiển thị (`hl-ev-alert`, mặc định bật); tắt thì cũng ẩn đếm ngược E1. Giờ theo đồng hồ server
  (`now` trong trả lời) để máy lệch giờ vẫn đúng.
- **C2 Đi tới:** `event_nav.go` = `{id sự kiện: {map, npc?}}` (Quảng Trường Quỷ / Lâu Đài Máu / Hỗn Chiến Thành / Công Thành
  Chiến → Người Gác Tháp; Trùm thế giới → Tế Đàn; Huyết Nguyệt → Quan Giám Trảm; Múa lân / Giao thừa → Người Tổ Chức Hội).
  Bấm thì `travel` (luật dịch chuyển của server như thường, thiếu vàng / cấp thì báo lỗi) rồi đi tới NPC bằng đường đi thường,
  bước vào NPC là mở thẻ. Golden Invasion, Tứ Cực, xâm lăng không có chỗ cố định nên không có nút.
- **C3 Cài đặt theo tài khoản:** cột `users.ui_prefs` (map) trên dòng tài khoản; chỉ nhận khóa trong `ui_prefs.keys`, giá trị
  chuỗi dài ≤ `max_len` (còn lại bỏ). Vào game (`join` trả `prefs`, `prefs_keys`): server có thì chép đè về máy (đổi ngôn ngữ /
  âm thanh thì tải lại trang một lần, chặn lặp bằng `sessionStorage`), server chưa có thì gửi bản của máy lên. Đổi cài đặt thì gửi
  `prefs_save` sau 3 giây, thêm mỗi 30 giây / khi rời tab nếu khác bản đã gửi. Giới hạn 12 lần / phút.
  Không đồng bộ: vị trí cài đặt tự đánh (`hl-auto`, server đã lưu theo nhân vật), mã nhân vật / token.
- **C4 So sánh đồ:** bảng chi tiết và dòng đồ ở cửa hàng ghi riêng ⚔↑/↓ tấn công và 🛡↑/↓ phòng thủ so với món đang mặc cùng ô
  (nhẫn: so với nhẫn yếu hơn). Ô túi đồ có dấu ▲ xanh khi món mặc được mạnh hơn (tổng). Chỉ tính chỉ số món + phần cộng thêm
  server gửi (`view.bonus`), không tính bộ / dòng hoàn hảo.
- **C5 Hồ sơ Nổi bật:** thẻ Nổi bật: tối đa 3 thành tựu đã đạt khó nhất (có danh hiệu trước, rồi đứng sau trong danh sách), số đạt
  / tổng, bang, điểm đấu trường. Ngoại hình đã có ở đầu hồ sơ. Không thêm chọn thành tựu tay (cần lưu thêm, để sau nếu anh muốn).
- **C6 Thưởng của tôi:** bảng `event_rewards` (nhân vật, sự kiện, hạng, vàng, đồ, ghi chú), giữ `event_nav.history_keep` (30)
  dòng mới nhất mỗi nhân vật. Ghi khi gửi thư thưởng có khóa `event` (`Mailbox.send`): Quảng Trường Quỷ (hạng), Hỗn Chiến Thành
  (người trụ cuối là hạng 1), Huyết Nguyệt (hạng), Công Thành Chiến, Tứ Cực Tranh Bá, đẩy lùi Tiên nhân; và khi hạ Trùm thế giới
  (hạng theo sát thương, chỉ top 3 có hạng). Lâu Đài Máu trả thưởng thẳng trong trận (không qua thư) nên chưa ghi.
  Menu → Sự kiện → **🎁 Thưởng của tôi** (bấm Xem mới tải, lệnh `event_history`, 20 lần / phút).
- **E1 Đếm ngược:** dưới thanh máu / MP / EXP: sự kiện đang cho vào (đóng sau mm:ss) hoặc sắp mở trong 60 phút; bấm mở Menu → Sự
  kiện. Cập nhật mỗi giây, chỉ thay đúng ô đó.
- **E2 Đồ hiếm rơi:** ngoài cột sáng trong trận (đã có), bản đồ vẽ cột sáng + vòng lan ở chỗ nhân vật, màu theo độ hiếm (Thần /
  hoàn hảo); âm thanh riêng `drop_anc` / `drop_exc` thay tiếng `rare` chung.
- **E3 Lên cấp / chuyển sinh:** cột vàng cũ thêm 2 vòng sáng lan; chuyển sinh: cột tím cao + 3 vòng, âm `rebirth` riêng (hợp âm đi
  lên + cồng). Tắt Hiệu ứng động thì không vẽ.

## Quản trị D1–D4 (2026-12-05)

Theo đợt rà soát (anh duyệt). Số liệu ở `rules.json` `admin_tools` (`alert_*`, `log_search_max`). Không đổi gameplay.

- **D1 Tab quản trị:** tab Quản trị chia thẻ theo nhóm 👤 Người chơi / 🖥 Server / 📅 Sự kiện / 💰 Kinh tế / 🧩 Nội dung / 📜 Nhật
  ký / 📋 Tất cả (`T_GROUP` cho thẻ công cụ, `admSec` cho thẻ cũ). Điều hành viên (mod) chỉ thấy Người chơi, Server, Tất cả. Tab
  đang chọn nhớ ở máy (`hl-admtab`). Ô 🔍 tìm mục quản trị gõ chữ thì tìm trên mọi tab. Thẻ "Cờ" cũ tách 3: Bản đồ (Nội dung),
  Bật / tắt bot (Server), Bộ tên (Nội dung).
- **D2 Lọc nhật ký:** tab Nhật ký lọc theo quản trị, lệnh, từ ngày, đến ngày (giờ Việt Nam), tối đa `log_search_max` (500) dòng,
  xuất CSV (UTF-8 có BOM, mở được bằng Excel). Lệnh `admin_log_search` (chỉ đọc, không ghi nhật ký). Tên khóa lệnh là `cmd` vì
  `op` đã là tên lệnh quản trị. Chuỗi lọc thoát `%`, `_`, `\` (LIKE).
- **D3 Tắt / bật sự kiện:** Lịch sự kiện có cột ⏸ Tắt / ▶ Bật cho 6 sự kiện tự chạy (`HacLong.EventSwitch.ids`: Quảng Trường Quỷ,
  Lâu Đài Máu, Hỗn Chiến Thành, Công Thành Chiến, Golden Invasion, Trùm thế giới). Tắt: không mở lượt mới (trận đang chạy vẫn chạy
  hết), lịch ghi "tạm nghỉ"; bật lại thì vào lượt kế tiếp theo lịch. Lưu như bảo trì (dòng `event_switch_state` trong nhật ký quản
  trị), giữ qua khởi động lại. Các sự kiện khác (Huyết Nguyệt, Tứ Cực, Tết…) đã có công tắc riêng nên không gộp.
- **D4 Cảnh báo:** chấm đỏ Menu → Quản trị hiện số cảnh báo: báo cáo chưa xử lý, người tăng vàng bất thường (như thẻ Kinh tế), lỗi
  server trong giờ qua ≥ `alert_errors_hour` (5). Server tính và giữ `alert_cache_s` (60 giây); client hỏi mỗi `alert_poll_s`
  (300 giây) và khi vào game. Khung 🔴 Cảnh báo ở đầu tab Quản trị liệt kê từng dòng và chỉ thẻ cần xem.

## Kỹ thuật F1–F3 (2026-12-05)

- **F1 Phiên bản file:** js / css đã có `?v=` (FEATURE_CATALOG I3). Thêm: từ điển `i18n/en.json`, `i18n/names_alt.json` và
  `assets/lpc/parts.json` tải kèm `?v=CLIENT_VERSION` (mã phiên bản tính cả các file này); `/vendor/phoenix.js` kèm phiên bản gói
  phoenix.
- **F2 Nén sẵn:** `mix hac_long.gzip_static` ghi `.gz` cho js / css / từ điển / parts.json (~2,1 MB → ~0,6 MB); Plug.Static gửi bản
  nén khi `config :hac_long, :static_gzip, true` (chỉ `prod.exs`). Dockerfile chạy lệnh sau `mix compile`. `.gz` bị git / Docker
  bỏ qua nên không có bản nén cũ lệch file gốc; dev không bật.
- **F3 Tách admin.js:** khối Quản trị (~1.060 dòng) chuyển từ `ui.js` sang `js/admin.js` (nạp trước `ui.js`), dạng
  `window.HLAdmin = function (C) {…}`. `C` là đối tượng getter (và setter cho `freshInputs`) tới biến / hàm của ui.js, đọc trễ nên
  không vướng thứ tự khai báo; ui.js dùng hàm admin qua `A = window.HLAdmin(C)` (`A.viewAdmin`, `A.onAdmin`, `A.admQ` có setter…).
  Tách bằng script phân tích phạm vi (eslint-scope): chỉ đổi tên tham chiếu, không đổi logic. Vài hàm dùng chung còn nằm ở
  admin.js (`itName`, `wmName`, `atkSlot`, `isAdminRole`, `evRows`, `evCells`) vì nằm trong khối cũ; ui.js gọi qua `A.`.

## Lượt đánh người 5 giây (2026-12-05, anh yêu cầu)

`slay.turn_s` 10 → **5** giây cho mọi trận đánh người theo lượt (đồ sát, ⚔ đấu trực tiếp, Huyết Nguyệt, Công Thành Chiến,
Hỗn Chiến Thành, Chiến trường bang). Server chờ thêm `slay.fx_grace_ms` (1,5 giây) để hiệu ứng đòn trước chạy xong; client chỉ hiện
tối đa 5 giây. Hết giờ server vẫn ra đòn thay (kỹ năng mạnh nhất dùng được). Đánh quái, thách đấu bản sao, Võ Đường không giới hạn
giờ nên không đổi; sòng bài giữ lượt riêng.

## Đấu trường: thua không mất vàng, thưởng theo CS (2026-12-05, anh duyệt A3 A4 A6)

- **A3:** thách đấu bản sao thua (gục) hay bỏ chạy đều **không mất vàng**, không tính chết, máu như trước trận, đứng nguyên chỗ
  (trước: gục tính như chết thường, mất vàng, về Làng).
- **A4:** thắng được `arena.win_gold`: `base` 500 + `per_rebirth` 300 × CS (tối đa `cap_rebirths` 30) + `per_point` 20 × điểm
  tăng (trước: 30 + 5 × điểm). Tối đa 15 trận/ngày nên CS 20 khoảng ≤ 100.000 vàng/ngày từ đấu trường.
- **A6:** người bị thách đấu (bản sao do máy đánh) thua chỉ mất `clone_loss_mult` (½) số điểm. ⚔ Đấu trực tiếp (hai người tự
  đánh) đổi điểm đủ như cũ.

## Chiến trường bang (2026-12-05, anh duyệt Đợt 1)

Thay **chiến bang cũ** (thắng ở đấu trường / đồ sát lẻ tẻ +1 điểm trong 1 giờ): ít gặp nhau thật, điểm phụ thuộc may mắn gặp người.
Module `HacLong.GuildWars` bỏ hẳn; bảng `guild_wars` giữ lại chỉ để xem lịch sử (Bang hội → Chiến Trường → Lịch sử, "chiến bang cũ").
Số liệu ở `RULES.battlefield`.

- **Bản đồ:** `chien_truong` (+ `_1`…`_3`, tổng `rooms` = 4 phòng giống nhau), 41×31 đối xứng tâm, sinh bằng
  `scripts/gen_chien_truong.py`. Trại **a** bên trái, **b** bên phải (tường, cổng 3 ô); sông giữa có chỗ lội và 2 cầu. 3 trụ: Tây
  (gần trại a), Trung, Đông (gần trại b). Mỗi trại một Linh Thạch.
- **Tuyên chiến** (bang chủ / phó): **Hẹn giờ** — trước ≥ `lead_min_s` (1 giờ), ≤ `lead_max_s` (48 giờ); bang kia nhận trong
  `answer_s` (6 giờ) và chậm nhất `answer_before_s` trước giờ đánh. **Đánh ngay** — mỗi bang ≥ `now.min_online` (3) người online,
  nhận trong `now.answer_s` (5 phút), vào trận `now.prep_s` (3 phút) sau khi nhận, thưởng × `now.reward_mult` (0,5). Hai bang
  không có 2 lời mời / trận cùng lúc; đánh xong `rematch_hours` (6) giờ mới tuyên lại. Nhận chiến bị từ chối nếu giờ đó đã kín
  `rooms` phòng. Bang tuyên chiến là bên **a**. Quy mô `size` 5 hoặc 10: tối đa bấy nhiêu người mỗi bang **cùng lúc** trên bản đồ
  (người ra thì người khác vào được).
- **Trận** `minutes` (25) phút hoặc bang đầu tiên tới `target` (300) điểm. Vào bằng nút **Vào chiến trường** (Bang hội), xuất hiện
  ở trại bang mình; **Rời** về Làng (vào lại được).
  - **Trụ:** đứng trong vòng `radius` (2 ô) quanh trụ mà không có người bang kia → sau `capture_s` (10) giây trụ đổi chủ; trụ gần
    trại địch chiếm chậm × `enemy_home_mult` (½). Hai bang cùng đứng: dừng. Chủ trụ đứng một mình: tiến độ chiếm của bên kia tụt dần.
    Mỗi trụ đang giữ +`hold_points` (1) điểm mỗi `hold_every_s` (10) giây.
  - **Hạ người:** +`kill_points` (2), +`band_bonus` mỗi mốc chuyển sinh (`event_rooms.bands`) người bị hạ cao hơn mình, tối đa
    × `max_mult` (2); hạ lại cùng một người điểm × `repeat_decay` (½) mỗi lần. Không mất / nhận vàng, không tên đỏ, không thông báo
    kênh chung (đã có dòng sự kiện của trận).
  - **Linh Thạch** (quái `crystal_guardian` mạnh cố định như Vương Miện): phá Linh Thạch trại **địch** +`stone.points` (50), hồi lại
    sau `stone.respawn_s` (180) giây. Không đánh được Linh Thạch bang mình.
  - **Trại:** người đứng **trong trại bang mình** không bị đồ sát (người bang địch lẻn vào trại thì bị đánh được). Gục (người hay
    Linh Thạch): đầy máu ở trại, chờ `respawn_s` (15) giây không đánh / không chiếm trụ, rồi được bảo vệ thêm `protect_s` (5) giây.
  - **Trận đánh người quá `max_turns` (12) lượt**: ai còn **% máu** cao hơn thắng (bằng nhau: người vừa đánh) — trận không kéo dài
    làm cả bản đồ chờ.
- **Thưởng** (thư, sự kiện `bf`): quỹ bang `win_fund` / `draw_fund` / `lose_fund`; mỗi người đã vào trận vàng
  `gold_base` + `gold_per_rebirth` × CS (tối đa `cap_rebirths`) × 1 / `draw_mult` / `lose_mult`; bang thắng thêm `win_items`;
  **MVP** (nhiều điểm nhất bên thắng — hòa thì cả trận —, bằng điểm thì giữ trụ lâu hơn) thêm `mvp_items`. Người **đứng trại liền
  quá `idle_camp_s` (3 phút)** lúc nào đó trong trận không nhận thưởng cá nhân (chống treo máy ăn thưởng).
- **Khởi động lại server:** trận đang đánh (chỉ có trong bộ nhớ) bị hủy, không thưởng; trận đã hẹn / lời mời vẫn giữ.
- Mỗi bang chỉ một trận đang đánh; trận hẹn tới giờ mà kín phòng thì hủy và báo hai bang.

## Chiến trường: hiển thị (2026-12-05, anh duyệt Đợt 2)

- Server đẩy trạng thái trận **mỗi giây** tới kênh bang của hai bên (`bf`: điểm, trụ, chủ / tiến độ chiếm, 8 dòng sự kiện
  mới nhất, ai đang chờ hồi sinh — kênh chỉ gửi số giây của chính người đó). Hết trận đẩy `bf_end` (tỉ số, MVP, 5 người nhiều
  điểm nhất mỗi bang: điểm, hạ / gục, giây giữ trụ, Linh Thạch, 💤 nếu không được thưởng vì đứng trại).
- Thanh trên bản đồ (mọi bản đồ trừ Tháp): `[TAG] điểm – điểm [TAG] · 300 điểm · còn mm:ss`, dòng dưới là dòng sự kiện mới
  (8 giây) hoặc chủ các trụ (🔵 bang mình, 🔴 địch, ⚪ chưa ai); đang chờ hồi sinh có thêm thanh đếm ngược.
- Trên bản đồ chiến trường: viền đứt quanh hai trại (xanh: trại mình, đỏ: địch), vòng chiếm quanh mỗi trụ theo màu chủ, cung
  tiến độ khi đang bị chiếm, mũi tên ở mép khung chỉ về trụ khuất; Linh Thạch có quầng sáng 💎. Bản đồ nhỏ có chấm trụ.
- Bang hội → Chiến Trường hiện bảng tổng kết trận vừa xong (30 phút) và **xếp hạng mùa**.

## Đấu trường: mùa, xếp hạng theo CS, Phục thù (2026-12-05, anh duyệt A1 A2 A5)

Số ở `RULES.arena.season`, `revenge_hours`, `revenge_gold_mult`.

- **A1 Mùa** 4 tuần, tính từ thứ Hai 30/11/2026 (giờ Việt Nam). `pvp` thêm `season`, `s_wins`, `s_losses` (số trận trong mùa;
  khác mùa thì coi như 0). Hết mùa, lần đầu có người mở / đánh đấu trường thì **chốt mùa** (một lần, khóa bằng bảng
  `arena_seasons`): mỗi dải CS (`event_rooms.bands`) xếp theo điểm những người đánh ≥ `min_games` (5) trận trong mùa — kể cả trận
  bản sao mình bị thách —; hạng 1/2/3 nhận vàng 100k / 60k / 30k × `band_gold_mult` của dải + 3 / 2 / 1 Ngọc Hỗn Nguyên, người còn lại
  đủ trận nhận 5.000 × hệ số dải. Rồi mọi điểm kéo về 1000 một nửa: `1000 + (điểm − 1000) × 0,5`.
- **A2 Xếp hạng theo dải CS:** Đấu trường hiện bảng xếp hạng dải của mình, bấm dải khác để xem.
- **A5 Phòng thủ + Phục thù:** mỗi lần bản sao bị thách ghi `arena_log` (người thách, thắng / thua, điểm mình đổi). Người thắng
  bản sao của mình trong 24 giờ thì có nút **Phục thù** một lần: không tính vào 15 trận / ngày, thắng được vàng × 1,5, người kia nhận
  thông báo. Không Phục thù lại một lần Phục thù (tránh vòng lặp).
- **Xếp hạng Chiến Trường theo mùa** dùng chung lịch mùa: thắng 3, hòa 1, thua 0; bằng nhau xếp theo tổng điểm trận. Chỉ để xem (chưa
  có thưởng mùa cho bang).

## Bot vào Chiến Trường, xem trận (2026-12-05, anh duyệt Đợt 3)

Bật / tắt ở `RULES.bots.events.battlefield`; `RULES.bots.battlefield.raid`.

- **Bang bot nhận lời:** lời tuyên chiến tới bang có bang chủ là bot (`users.role = "bot"`, bang bot `RULES.bots.guilds`) được
  nhận ngay trong cùng lần gọi (vẫn qua kiểm kín phòng như người nhận). Đánh ngay vẫn cần bang bot có đủ người online.
- **Vào trận:** bang bot có trận đang đánh thì bot đủ `min_level`, đủ máu (`bots.play.event_hp`) bấm Vào chiến trường như người;
  bang đã đủ người trong bản đồ thì thôi (đếm người đang đứng trong đó, không xin vào mãi). Bot offline được gọi online như
  Công Thành Chiến. Hết trận / trận không phải của bang mình thì về Làng.
- **Đánh:** chờ hồi sinh thì đứng; máu < 45% uống bình; người bang địch trong tầm (không ở trại họ, không đang được bảo vệ) →
  đồ sát; khoảng `raid` (30%) số bot đi phá Linh Thạch trại địch (xem bổ sung dưới); còn lại tới trụ gần nhất chưa thuộc
  bang mình (giữ cả ba thì trụ gần nhất), đứng trong vòng chiếm.
- **Xem trận:** Bang hội có thẻ **👁 Xem trận Chiến Trường** (cả người chưa vào bang): mọi trận đang đánh (trừ trận của bang mình,
  đã có thẻ riêng) với tỉ số, chủ ba trụ, 3 dòng diễn biến; tự làm mới mỗi 5 giây khi đang mở Bang hội (kênh `bf_watch`, giới hạn
  40 lần / phút). Không có xem bản đồ trực tiếp (không vào bản đồ trận).
- (bổ sung 2026-12-05, anh duyệt "làm hết trừ 2") **Bot phá Linh Thạch thật:** trước đây chọn người phá theo tên trên toàn bộ bot
  nên trận 5 bot thường không ai đi. Nay xếp hạng trong số bot bang mình đang đứng trên bản đồ trận (thứ tự `phash2({tên, id trận})`,
  chỉ bot cấp ≥ `RULES.bots.battlefield.raid_min_level` = 40): k = `round(n × raid)`, có ≥ 3 bot thì ít nhất 1. Giữ đủ ba trụ thì
  mọi bot đi phá. Thử trên máy dev (`HL_BOTS=20`, 5 bot LHM đánh bang trống): phá Linh Thạch sau ~50 giây.
- **Gợi ý bang khi tuyên chiến:** lệnh bang `bf_targets` trả tới 12 bang (trừ bang mình): bang có người đang online, bang bot,
  thêm 20 bang quỹ cao; xếp theo số người online rồi bang bot. Form hiện chip `[TAG] 🤖 🟢n`, bấm thì điền ký hiệu.
- **Thẻ quản trị ⚔ Chiến Trường:** `bf_list` (chờ / hẹn / đang đánh, 30 dòng), `bf_start {id}`, `bf_finish {id}` (=
  `finish_now`, thưởng theo tỉ số như hết giờ).
- **Hộp thư:** bộ lọc một hàng (3 nút chia đều, không xuống dòng), nút thao tác hàng riêng (📥 / 🗑) — trước đây chung một hàng nên
  trên điện thoại "Có quà" rớt dòng và nút lọc đang chọn trông như nút "Nhận tất cả".
- **Đấu trường, thẻ Mùa:** nút dải CS xếp lưới 3 cột (6 dải → 2 hàng đều); trước đây 5 + 1, nút "CS 10+" kéo dài hết hàng.

## Bỏ Đấu trường, Võ Đường đánh bản sao người khác (2026-12-05, anh duyệt "bỏ đấu trường + cách A")

Đấu trường chồng chéo với Võ Đường (đánh bản sao) và Chiến Trường (xếp hạng mùa), lại ít người chơi thật → bỏ hẳn.

- **Bỏ:** Elo, 15 trận/ngày, thưởng vàng, mùa đấu trường + thưởng mùa, hạng theo CS, 🛡 Phòng thủ / Phục thù, thách đấu bản sao
  (`pvp_challenge`), màn VS / K.O. (`Fx.vs`, `Fx.ko`, CSS), thẻ Đấu trường, kênh `arena` / `arena_top` / `arena_find`,
  `HacLong.Arena`, bảng `class_taken_arena_by_rebirth` (đánh người chỉ còn một bảng `pvp.class_taken_by_rebirth`;
  `Engine.pvp_taken/2`), e2e / test riêng của Đấu trường, `scripts/pvp/arena.exs`.
- **Giữ làm lịch sử:** bảng `pvp`, `arena_log`, `arena_seasons` (không ghi thêm, không xóa migration).
- **Tách ra:** `HacLong.Clone.opponent/2` (dựng bản sao người chơi, dùng cho Võ Đường, Tứ Cực, đồ sát, đấu trực tiếp);
  `HacLong.Season` (`RULES.season`: `weeks` 4, `anchor`) cho xếp hạng mùa Chiến Trường — số mùa giữ như cũ.
- **Đấu trực tiếp** (`RULES.duel`: `invite_s`, `map`): còn nguyên, thành **giao hữu**: không điểm, không giới hạn số trận.
- **Đòn mở màn** của trận bản sao chơi như người (`battle.mirror`: Võ Đường, Tứ Cực) dùng `RULES.slay.first_strike_mult`
  (cùng 0,5 như trước).
- **Võ Đường → Bản sao người khác** (cách A): Võ Sư trong phòng có ô tìm theo tên (`train_find`, ≤ 30 lần / phút, 10 kết quả,
  không gồm mình), bấm 🥋 Đánh → `train_start {foe: "player", uid}`; bản sao đủ đồ / kỹ năng / thú / bình như người đó, đầy máu;
  luật Võ Đường (không thưởng, xong trận trả lại như cũ). Hồ sơ / danh sách người chơi: nút "Thách đấu" đổi thành
  **🥋 Đánh bản sao** (đang ở Võ Đường thì đánh luôn, chưa thì nhớ người đó cho Võ Sư).
- **Menu:** bỏ mục "Đấu trường"; lịch sử đồ sát chuyển về Menu → Thành tựu (dưới Thành tích).

## Bỏ mục Đồ sát khỏi Menu (2026-12-05, anh: "nút đồ sát trong menu có vẻ ko cần thiết")

- Mục **🗡 Đồ sát** (vừa tách từ thẻ Đấu trường) chỉ có 2 câu luật + lịch sử: luật đã có ở menu chạm người chơi (nút Đồ sát có
  lý do khi bị khóa) và Hướng dẫn; còn lịch sử đồ sát chuyển xuống **Menu → Thành tựu**, ngay dưới thẻ Thành tích (`#pk-history`).
- Lịch sử tải tối đa một lần / 30 giây (trước đây gọi `slay_history` mỗi lần vẽ lại khi đang mở mục).

## Quản trị: Hủy đồ trong túi hủy hết (2026-12-05, anh: "hủy tất cả đồ trong túi k riêng trang bị")

- `clear_bag` (nút đổi tên **Hủy đồ trong túi**) xóa cả đồ xếp chồng (`p.inv`: bình, ngọc, nguyên liệu, vé, thú dạng vật phẩm…)
  ngoài trang bị. Đồ đang mặc và Tủ Đồ (`storage`) giữ nguyên như cũ. Thay mục "bình, ngọc, nguyên liệu không đụng" ở
  "Quản trị `clear_bag`" (2026-10-18).

## Túi mở rộng (2026-12-05, anh: "thêm 1 túi đồ mở rộng của túi đồ hiện tại, bạn đề xuất và làm sao cho hợp lý nhất")

- **Cách làm:** nới sức chứa trang bị của chính túi hiện tại (một lưới, không tách thành túi thứ hai riêng). Lý do: đồ xếp chồng
  (bình, ngọc, nguyên liệu, vé) vốn không giới hạn, chỉ trang bị bị chặn 40 món; hai túi riêng phải chuyển đồ qua lại, lọc /
  tự nhặt / bán / ép phải chọn túi — rối mà không thêm gì. Dưới Túi đồ ghi rõ "Túi chính 40 + 🎒 Túi mở rộng N".
- **Giá:** `RULES.loot.bag_expand` = 2 bậc: +20 chỗ / 20.000 vàng, +20 chỗ / 50.000 vàng (tối đa 80). Rẻ hơn tủ không
  đáng kể ở bậc đầu (Tủ Đồ 5k / 15k / 40k cho +10 mỗi bậc) vì túi dùng mọi lúc; bậc hai đắt để còn mục tiêu tiêu vàng.
- **Mua ở đâu:** nút ở cuối Túi đồ (hỏi xác nhận), không cần NPC, ngoài trận (`bag_expand`, khóa khi mượn sức hình nhân).
  Theo từng nhân vật (cột `characters.bag_extra`, migration `20261207000000`), không chung tài khoản như Tủ Đồ.
- **Server:** `Gear.max_bag/1` (túi chính + bậc đã mua) thay `Gear.max_bag/0` ở mọi chỗ kiểm túi đầy (rơi đồ, mua, rèn,
  rương, chợ, giao dịch, thư, quản trị, bot); `view.bag = %{max, base, next}` cho client.
- Kèm: **Xếp hạng** — danh hiệu dài ("Đón Xuân Đinh Mùi 2027") đè lên cột "CS · Cấp": danh hiệu một dòng riêng trên tên,
  quá dài thì "…"; lưới bảng không nở theo chữ dài (`grid-template-columns: minmax(0, 1fr)`), cột giá trị không co.

## Giao diện: công tắc Quản trị, thanh kinh nghiệm cam, bỏ thẻ Thú cưng/Đang bán (2026-12-05, anh yêu cầu)
- Ô tick trong Quản trị (và các dòng Excellent khi tặng trang bị) hiển thị như công tắc ở Cài đặt (CSS thuần, vẫn là `<input type=checkbox>` nên form không đổi).
- Thanh kinh nghiệm đổi sang màu cam (`--xp`).
- Hồ sơ nhân vật bỏ thẻ "🐾 Thú cưng" (túi đồ đã hiện) và "🏪 Đang bán ở chợ".

## Bạn bè: Quản trị kết bạn thật, chấm online tự cập nhật, khung nhắn riêng vừa màn (2026-12-05, anh báo lỗi)
- `Friends.request`: kiểm tra "đã là bạn" theo bạn thật (dòng `friends` đã nhận), chỉ coi Quản trị là bạn sẵn khi
  người mời là người chơi thường. Trước đây Quản trị mời ai cũng bị báo "Hai người đã là bạn" mà danh sách vẫn trống.
- Bảng Bạn bè đang mở thì tải lại danh sách 10 giây/lần (chỉ vẽ lại khi đổi) để chấm online đổi ngay.
- Khung nhắn riêng lấp đầy màn hình, chỉ phần tin cuộn; ô nhập luôn hiện trên thanh dưới (trên điện thoại trước đây
  khung tin 50vh nuốt thao tác vuốt nên không cuộn tới ô nhập).

## Ngôn ngữ, bản đồ thu nhỏ đổi cỡ, màn chờ (2026-12-05, anh yêu cầu)
- Đổi ngôn ngữ: gửi cài đặt (C3) lên server rồi mới tải lại trang. Trước đây tải lại ngay, vào lại game server chép
  `hl-lang` cũ đè lên nên chọn English không ăn (cũng là lỗi bước "đổi về Tiếng Việt" của e2e `lang`).
- Bản đồ thu nhỏ: kéo góc dưới phải (dấu kéo) để phóng to / thu nhỏ, 0,6 lần đến vừa khung bản đồ, giữ góc trên trái;
  lưu ở `hl-minimap-scale` (thêm vào `RULES.ui_prefs.keys` để theo tài khoản).
- Màn chờ: màn "Hắc Long" (rồng, chữ vàng, thanh tải) nằm sẵn trong index.html nên hiện ngay khi mở trang, cùng kiểu
  màn chọn nhân vật. Màn khởi động của Android (biểu tượng nhỏ giữa nền tối) do hệ điều hành dựng từ manifest, web
  không vẽ thêm được; nó chỉ hiện chốc lát rồi tới màn chờ này.
- Thêm bản dịch tiếng Anh còn thiếu: tên sự kiện trên thanh đếm giờ, "đóng sau", nút túi mở rộng.
- (bổ sung) Bản tiếng Anh: "Quản trị" → "Admin", tab "Chọn map" → "Travel" cho khỏi tràn ô; chữ trong ô Menu tự xuống
  dòng. Banner báo sự kiện tách tên / câu để dịch được. Dòng túi mở rộng ghi rõ chỉ thêm chỗ trang bị (bình, ngọc,
  nguyên liệu không giới hạn).
- (bổ sung) Quản trị: các mục bật / tắt dạng nút chữ (Quái di chuyển, Bot, Bot chat, từng sự kiện trong Lịch sự kiện,
  Xem trước Tết) thành công tắc `.switch` như Cài đặt (`admSwitch` trong admin.js, giữ `data-adm` / `data-on` nên
  server không đổi). Các nút hành động một lần (Bảo trì, Tắt bước 3, Mở ngay…) giữ là nút.
- (bổ sung) Hủy kết bạn: `friendBtn(uid)` chọn nút theo quan hệ (Kết bạn / Rút lời mời / 💔 Hủy kết bạn, bấm lần hai
  mới hủy) ở bảng người chơi trên bản đồ, hồ sơ, đầu khung nhắn riêng; danh sách bạn đổi "Xóa bạn" thành "Hủy kết bạn".
  Quản trị ghim sẵn vẫn không hủy được. Hủy trong khung nhắn thì về danh sách bạn.
- (bổ sung) Số "Trang bị x/y" trong túi: vàng khi ≥ `loot.bag_warn_at` (0,9) số chỗ, đỏ khi đầy (chỉ giao diện).
- (bổ sung) Quản trị nhắn người chưa kết bạn: server vốn cho (Friends.friends? coi Quản trị là bạn); thêm nút 💬 Nhắn ở
  bảng người chơi / hồ sơ (bạn bè hoặc mình là Quản trị), 💬 ở danh sách online và "💬 Nhắn riêng" ở tra cứu trong
  Quản trị. Mở chat thì đóng hồ sơ / bảng người chơi.
- (bổ sung) Cảnh báo vàng bất thường (thẻ 📊 Kinh tế + chấm đỏ Quản trị) không tính vàng lý do "ADMIN" (quản trị tự
  cộng / tặng). Cảnh báo cũ tự hết sau 24 giờ hoặc ngay khi server cập nhật bản này.
- (bổ sung) Bản đồ thế giới: dây nối đậm hơn, có viền tối bên dưới, chấm hai đầu; dây của bản đồ đang đứng sáng vàng
  và nằm trên cùng.
- (bổ sung) Cảnh báo quản trị: nút Đã xem (từng dòng) / Ẩn tất cả / Hiện lại. Mỗi cảnh báo có mã `key` theo chuyện
  (số báo cáo, mức vàng theo bội ngưỡng, giờ lỗi), lưu danh sách đã ẩn (10 mã gần nhất) ở `hl-adm-hide` theo tài khoản
  (gửi lên server ngay). Số đỏ trên Menu / tab Người chơi chỉ đếm cảnh báo chưa ẩn; có chuyện mới thì mã đổi nên hiện lại.
- (bổ sung) Tra cứu người chơi (quản trị) tìm gần đúng: đúng tên thì mở luôn; không thì tìm tên nhân vật / tên đăng nhập
  chứa chữ gõ vào (không phân biệt hoa thường, khớp đầu tên xếp trước, tối đa 10). Một người khớp thì mở luôn, nhiều thì
  liệt kê để bấm Xem. Ô "Tài khoản đã đăng ký" vốn đã tìm theo chữ chứa trong tên.
- (bổ sung) Rà soát toàn bộ e2e (2026-12-05): sửa 4 lỗi giao diện — (1) thanh tab Quản trị dính sát mép trên vùng cuộn
  (`top: -14px`, bù đệm), không còn khe để chữ bên dưới lọt qua; (2) Tìm nhanh trong Quản trị tìm qua mọi tab (ô tìm chuyển
  trống ↔ có chữ thì vẽ lại, giữ con trỏ); (3) nút 🗑 trên thanh ⚡ mở thẳng nhóm "⚔ Đánh quái" của Cài đặt (trước đó nhóm
  đang chọn khác thì không thấy phần Tự hủy đồ rơi); (4) mở Quản trị từ Menu thì không lặp tiêu đề "Quản trị". Thêm bản
  dịch tiếng Anh còn thiếu ở Quản trị và tên bang bot.
- (bổ sung) Chọn map: dây bẻ vuông — sơ đồ thế giới nối ô bằng đường gấp khúc vuông góc thay đường cong: đoạn dọc chạy trong khe giữa hai cột ô, đoạn ngang trong khe giữa hai hàng (nối hai lớp kề nhau thì bẻ ở khe sát ô con), nên dây không đi xuyên ô tên; dây cùng xuất phát một ô dùng chung thân, dây khác chồng đoạn thì tách làn (`WM.lane` px). Khe giữa các cột / hàng nới rộng (dx 146, dy 44, dyv 54) để đủ chỗ chia làn. e2e world_map_sides kiểm không dây cong, không đoạn nào cắt ô.
- (bổ sung) Quản trị: đặt cấp / chuyển sinh tự chia điểm — ô "Đặt cấp" và "Số lần chuyển sinh" ở thẻ Chỉnh nhân vật có ô tick "Tự chia điểm" (mặc định bật): chỉ số về gốc, điểm tiềm năng tính đúng theo cấp + chuyển sinh (như Đặt lại chỉ số) rồi chia hết như Dựng nhân vật tối đa — đủ chỉ số yêu cầu của đồ đang mặc trước, còn lại theo `admin_max_build.share` của lớp (`HacLong.Admin.auto_stats/1`; lệnh riêng `auto_stats`). Bỏ tick thì như cũ (đặt cấp cộng điểm tự do chưa chia, chuyển sinh không đổi điểm).
- (bổ sung) Danh sách thú ở Quản trị: mỗi thần thú một ký hiệu riêng (`emoji` trong pets.json: Long Vương 🐉, Chim Lạc 🐦, Hắc Long 🖤, Hắc Long Chân Thân 💜) thay vì chung 🐉 — ô chọn của trình duyệt không hiện được ảnh thú.
- (bổ sung) Huyết Nguyệt gọi bot chỉ tính khi server đang chạy bot (`Bots.running/0` > 0; bot đang nghỉ vẫn có tiến trình nên vẫn được gọi): `HL_BOTS` = 0 thì báo gọi 0 bot thay vì đếm tài khoản bot trong DB. e2e bloodmoon tạm tắt bot trong các bước đồ sát A / B rồi bật lại ở bước gọi bot.
- (bổ sung) Tiên nhân không thả đè lên quái đang đứng (Tiên Tôn đè lính thì bấm Tiên Tôn lại đánh trúng lính) — sửa test chập chờn "Tiên nhân" (poles_test); setup test Tứ Cực xóa `paid_on` (thưởng ngày theo ghế, test khác gọi payout trước thì ghế đã "trả hôm nay"); test D2 nhật ký quản trị lấy "hôm nay" theo giờ VN.
- (bổ sung) e2e effigy: chủ Đông Cực + Tiên nhân đặt qua `scripts/effigy_holder.exs` (rpc vào server `elixir --sname mu --cookie hl -S mix phx.server`).
- (bổ sung) Sức khỏe server, dòng "Đang online": trước ghi "11 (bot 20)" — 11 là mọi nhân vật online kể cả bot, 20 là số tài khoản bot trong DB (không phải bot đang online), dễ hiểu nhầm. Nay ghi "tổng · người N · bot đang online / tổng tài khoản bot" (`AdminTools.health/0`: `humans`, `bots_online`, `bots`).
- (bổ sung) Kinh nghiệm lên cấp tăng tiếp sau chuyển sinh 10 (anh duyệt phương án A, 2026-12-06): trước đây EXP cần lên cấp dừng ở hệ số CS 10 (× 3,5) trong khi EXP quái co giãn theo CS vẫn tăng (realm_ladder xp_after 0,05 / CS) → CS 101 cấp 90 chỉ ~6 quái / cấp (CS 10: ~15), cộng thưởng thú / đồ ăn / sự kiện còn 2–3 con. Nay × (1 + rebirth_xp_pct × min(n, 10) + rebirth_xp_after × (n − 10)), `rebirth_xp_after` = 0,06 (rules.json character): số quái mỗi cấp ~ như CS 10 ở mọi mức CS. Việc hằng ngày tính EXP thưởng theo `xp_to_next` nên cũng theo công thức này (trước dùng số CS không chặn nên thưởng ngày CS cao lệch).
- (bổ sung) Bản đồ thế giới thu phóng: nút − / + (bước ×1.25), "Vừa khung", "100%"; chụm hai ngón (điện thoại), Ctrl/⌘ + lăn chuột hoặc chụm touchpad (máy tính); giới hạn 30%–250%; giữ điểm dưới ngón tay / con trỏ đứng yên; chỉ đổi cỡ SVG (viewBox giữ nguyên). Mức zoom nhớ theo máy (localStorage `hl-wm-zoom`), không đồng bộ tài khoản vì mỗi máy cỡ màn hình khác nhau.
- (bổ sung) Quản trị → Tặng thú: thêm ảnh thật của thú cạnh ô chọn (ô chọn của hệ thống chỉ hiện chữ / emoji), đổi theo lựa chọn.
- (bổ sung) Bản đồ thu phóng (bản đồ thật, canvas): hàng nút ngang ở mép trên, góc phải (không chồng thanh kỹ năng đánh tay ở cột phải) ⤢ Vừa màn hình / + / − / mức % (bấm về 100%); Ctrl/⌘ + lăn chuột, chụm hai ngón; 50%–200%, bước ×1.25; tâm phóng là nhân vật (camera theo nhân vật như cũ). Nhớ theo máy (localStorage `hl-map-zoom`, không đồng bộ tài khoản). Bấm + / − khi đang "Vừa màn hình" thì tắt nó. Ngón thứ hai khi chụm không tính là bấm ô.
- (bổ sung) Tranh Bá chạy nền: lệnh quản trị "Chạy Tranh Bá" mô phỏng nhiều trận, có thể quá 10 giây chờ của lệnh nên client báo "mất kết nối" dù server vẫn chạy xong. Nay trả lời ngay "Đang chạy…", chạy trong Task, xong đẩy sự kiện `admin_done` {op, ok, msg} về đúng người bấm (thông báo + tải lại Tứ Cực); chờ Tứ Cực tối đa 2 phút.
- (bổ sung) Ba chế độ đánh: đổi ở màn trận: màn trận 📋 thêm nút "Kiểu đánh" (hàng Máu / Mana / Chạy, chỉ trận đánh quái) mở cùng menu ⚡ / 🎮 / 📋 — trước đây chỉ có ở thanh dưới bản đồ, đang ở màn trận thì không đổi được. Đổi giữa trận: 🎮 → trận đang đánh chuyển ra bản đồ với cột nút; ⚡ → ra bản đồ, đánh nhanh đánh tiếp; từ bản đồ đổi lại 📋 thì trận về màn trận.
- (bổ sung) Tranh Bá chạy nền (sửa tiếp): vẫn báo "mất kết nối" vì các trận mô phỏng chạy BÊN TRONG tiến trình Tứ Cực (vài giây trên máy nhanh, lâu hơn nhiều trên máy yếu), mọi lời gọi Tứ Cực khác (xem cực, cập nhật hình nhân của người chơi…) phải chờ, kênh người chơi đứng theo. Nay tách: lấy danh sách chủ cực (`:tranh_ba_fighters`), đánh ở tiến trình gọi (`tb_matches`), rồi ghi kết quả (`:tranh_ba_commit`; chủ cực đổi trong lúc đánh thì bỏ, báo chạy lại). Tranh Bá tự động chủ nhật cũng chạy trong Task. Test: trong lúc đánh, `Poles.view` trả lời < 0,5 giây.
- (bổ sung) Nguyên tố cạnh tên bản đồ: sau biểu tượng ngày/đêm, thời tiết là biểu tượng nguyên tố của quái trên bản đồ (rê chuột/nhấn giữ: "Quái ở đây hệ …"). Nguyên tố quái = nguyên tố riêng của loài (vùng tự do, vùng chuyển sinh) hoặc theo cấp quái (`RULES.elements.by_level`), nên phần lớn bản đồ một hệ, 7 bản đồ có cấp quái vắt qua mốc đổi hệ thì hiện hai (vd. Gò Kiến Đỏ 1 🔥🌑). Thư viện gửi thêm `element`, `el_fixed` mỗi loài để client tính (vùng tự do theo cấp người xem như số cấp trên đầu quái). Bản đồ sự kiện / tháp không hiện.
- (bổ sung) Cân bằng vàng: trần mất vàng khi chết (anh duyệt phương án A, 2026-12-06): rà kinh tế (mô phỏng DK 10 lần chuyển sinh) thấy vàng dồn tới ~3,8M ở CS 4 rồi tụt về ~24k ở CS 10 chủ yếu vì gục mất 10% vàng đang có (3M → 300k/lần, bằng thu nhập ~600 trận). Nay `Engine.death_loss/1`: mất `death_gold_loss` × vàng nhưng tối đa `death_gold_cap_kills` (50) × vàng gốc quái cùng cấp × hệ số máu co giãn chuyển sinh (= vàng trung bình 50 con quái thường nhân vật đang đánh). Tên đỏ mất thêm (đồ sát) tính trên số đã chặn. Sự kiện không mất vàng giữ nguyên.
- (bổ sung) Cân bằng vàng: thưởng cố định theo chuyển sinh (anh duyệt phương án B, 2026-12-06): vàng quái tăng theo CS (cấp 90: CS 0 ~200, CS 10 ~760, CS 101 ~1.200/con) nhưng thưởng cố định thì không, nên CS cao gần như vô nghĩa. Nay `Engine.cs_gold/2` = vàng × (1 + `RULES.reward_cs.per_cs` 0,2 × min(CS, `cap` 20)), áp cho: Tứ Cực (thắng / thua hình nhân, rương đoạt cực — qua `Poles.finish/5`; lộc ngày, lộc truyền thừa, Tiên nhân, Tranh Bá — thư `Mailbox.send_cs/2`, CS người nhận đọc từ DB lúc gửi), Quảng Trường Quỷ (thưởng lượt + hạng ngày), Lâu Đài Máu, Kalima, Hỗn Chiến Thành, Công Thành Chiến. Không áp cho Chiến trường bang (đã có `gold_per_rebirth`), giá vé / phí (chỗ tiêu giữ nguyên). Hướng dẫn sự kiện (ⓘ) thêm dòng hệ số.
- (bổ sung) Đồ sát: bấm là đánh (anh yêu cầu 2026-12-06): dòng báo sự kiện ⏰ trên HUD (dưới thanh máu / MP / kinh nghiệm, cùng dòng với chữ đếm ngược sự kiện, nút ở mép phải; anh chỉnh 2026-12-06: không đặt ở dòng tên bản đồ) có nút 🗡 Đồ sát Tắt / Bật — chỉ biểu tượng hai kiếm chéo (SVG tự vẽ, không dùng emoji), Tắt thì xám, Bật thì trắng trên nền đỏ phát sáng (anh chỉnh 2026-12-06, không hiện chữ) (cài đặt `hl-slay-tap`, lưu theo tài khoản; mặc định Tắt). Tắt: bấm người mở menu như cũ (Hồ sơ, Giao dịch, Đấu trực tiếp, Đồ sát). Bật: bấm người đánh được (không vùng an toàn, đủ cấp, không được bảo vệ, không đang đồ sát người khác, không cùng tổ đội) là đồ sát ngay (ô có từ 2 người đánh được thì hiện bảng nhanh "🗡 Đồ sát ai?" chỉ gồm người đánh được — tên, lớp, CS, cấp, 🔴 tên đỏ — bấm tên là đồ sát, anh chọn 2026-12-06; xa thì chạy lại gần như 🗡 ở menu); không ai đánh được thì mở menu. Nút không hiện ở vùng an toàn (Làng), bản đồ riêng (Tháp / phòng sự kiện, Võ Đường), Hồ Tỷ Thí, dưới cấp đồ sát. Người bị đánh đang đánh quái vẫn bị lôi vào trận đồ sát (server vốn cắt ngang trận đánh quái — DECISIONS "Đồ sát cắt ngang trận đánh quái"). Rà các sự kiện: đang khiêu chiến Tứ Cực (máu đầy, xong trả lại) mà bị đồ sát thì trước đây giữ nguyên máu đầy của trận khiêu chiến và bỏ qua bước trả lại → nay trả nhân vật trước trận rồi mới vào trận đồ sát (lượt khiêu chiến đã tính, chuỗi giữ nguyên). Sự kiện ở bản đồ riêng (Quảng Trường Quỷ, Lâu Đài Máu, Kalima, Tháp, Võ Đường) không ai khác vào được nên không đồ sát; Hỗn Chiến Thành / Công Thành Chiến / Chiến trường bang / Pháp Trường / Biển Long Vương / Đồi Sáo Diều giữ luật giờ / phe riêng như cũ.
- (bổ sung) Quản trị chỉnh sức quái sự kiện (anh yêu cầu 2026-12-06): thẻ "⚔ Kiểu đánh chung" thêm bảng "💪 Sức quái sự kiện", mỗi sự kiện ba hệ số máu / công / thủ `RULES.fight_styles.params` `ev.<id>.hp|atk|def` (mặc định 1, 0,1–20), lưu chung `fight_styles_state`. Sự kiện: Quảng Trường Quỷ `ds`, Lâu Đài Máu `bc`, Kalima `kalima` (quái thường lẫn trùm, cả lúc vào bằng ô bản đồ lẫn đánh chung phòng), Hỗn Chiến Thành `cc`, Công Thành Chiến (Vương Miện) `cs`, Chiến trường bang (Linh Thạch) `bf`, Cổ Long `world_boss`, Golden Invasion (quái vàng) `invasion`, Xâm lăng (Rồng Đỏ, Phù Thủy Trắng) `raid`. Nhân **sau** phần mạnh theo chuyển sinh (`Engine.scale_event`), trước máu chung phòng / tiếp máu dở (`FightStyles.tune_battle/3`). Hiệu lực với trận mở sau khi lưu; con quái phòng sự kiện đã có máu chung (đang bị đánh) giữ máu cũ, công / thủ theo số mới. Cổ Long: máu chung cả server nên hệ số máu nhân lúc Cổ Long xuất hiện lần sau (`WorldBoss.spawn_boss`; quản trị gọi kèm số máu thì giữ số đó), công / thủ nhân mỗi trận. Tiên nhân / Tiên Tôn giữ mục "👑 Sức Tiên nhân" riêng. Biển Long Vương, Đồi Sáo Diều, Pháp Trường, Múa lân không đánh quái nên không có hệ số.
- (bổ sung) Làng vẽ lại bằng code (anh duyệt hình 2026-12-06): `priv/maps/village.json` có `"style": "village"`; client (`map.js` `villageLayer`) vẽ một lần lên canvas phụ rồi dùng lại: cỏ loang + ngọn cỏ, đường đất có viền / sỏi / cỏ mép, quảng trường lát đá quanh đài phun nước, hồ bờ nhiều lớp + lá sen / hoa sen, cầu ván gỗ, khóm hoa, đá rêu, bóng đổ, nhà kiểu Việt (tường vôi, móng đá, cột gỗ, cửa sổ song, mái đầu đao — ngói đỏ / ngói nâu / mái tranh xen nhau, chum nước, đống rơm). Các ô nền (cỏ, đất, hoa, gạch, cửa, nước, sen, cầu, đá) không vẽ hình ô nữa; cây, cổng, cột, đài phun, tượng, đèn vẫn dùng hình ô. Không thêm hình ngoài; bố cục / NPC giữ nguyên; trang trí Tết vẫn vẽ chồng lên như cũ.
- (bổ sung) Vùng tự do vẽ lại bằng code (anh duyệt hình 2026-12-06): 10 bản `realm_01..10` có `"style": "wild"`; client (`map.js` `wildLayer`, bảng màu `WILD_THEME` theo mã bản đồ) vẽ một lần lên canvas phụ: nền theo chất đất (cát gợn, tuyết lấp lánh, cỏ, đầm, cỏ khô, tro có khe nứt đỏ, tinh vân), đường liền mạch bo góc (lát đá ở Thánh Địa), hồ bờ méo tự nhiên theo loại (dung nham phát sáng, băng nứt, nước, bùn có bèo + cỏ nến, tinh vân), đá (tảng rêu / pha lê / than hồng), tường đá có mặt trên + mạch vữa + bóng, bia (mộ bia ở Mộ Địa, cột phù văn nơi khác). Cây, cột, cổng vẫn dùng hình ô. Không thêm hình ngoài; bố cục giữ nguyên.
- (bổ sung) Mọi bản đồ vẽ lại bằng code (anh duyệt hình 2026-12-06): mọi bản đồ có bảng màu trong `WILD_THEME` (map.js; nhóm `WILD_FAM`: green, meadow, deep, camp, ant, swamp, mist, rocky, snow, temple, grave, ghost, cave, furnace, abyss, castle, dojo) vẽ nền bằng `wildLayer` như vùng tự do, trừ Làng / Tứ Cực / Biển Long Vương (đã vẽ riêng) và Tháp. Thêm: nền sỏi / hang (nấm phát sáng) / sàn đá tảng / sàn gỗ; nước sâu, sen, cầu ván, cây đước, thuyền thúng (nhấp nhô như Biển Long Vương), khóm hoa vẽ bằng code; ô đá S ở mép bản đồ hoặc liền ô S khác là tường, đứng lẻ là bia / cột đá; Làng Chài: khối # là nhà dân kiểu Làng; Ruộng Bậc Thang giữ ô ruộng nước cũ (`keep`). Không đổi bố cục, không thêm hình ngoài.
- (bổ sung) Thanh dưới bản đồ: dòng trạng thái (vd "🗡 Đồ sát <tên> · ❤ … · lượt …") dài hơn chỗ thì chạy chữ từ phải sang trái, 45 px/giây (anh yêu cầu 2026-12-06; `ui.js` `runAutoStat`). Thanh vẽ lại liên tục nên vị trí tính theo đồng hồ (animation-delay âm) để không giật về đầu; vừa chỗ thì đứng yên; máy bật giảm chuyển động thì giữ cắt "…".
- (bổ sung) Quốc kỳ cạnh tên (anh đồng ý thiết kế 2026-12-06): mỗi tài khoản một cờ (`users.country`, mã ISO 3166-1 alpha-2 chữ thường; `users.country_at` = lúc đổi gần nhất), mọi nhân vật dùng chung. Hình: flag-icons (MIT, CREDITS.md) ở `/assets/flags/<mã>.svg`; mã hợp lệ = tệp có sẵn. Người chơi đổi ở Hồ sơ (chạm lá cờ cạnh tên; tìm tên nước không dấu, tên nước tiếng Việt theo `Intl.DisplayNames`, Việt Nam ghim đầu, có "Không hiện cờ"). `RULES.flags.change_days` (7) ngày một lần; lần chọn đầu (chưa từng đặt) không tính, bỏ cờ rồi chọn lại vẫn tính. Lần đầu vào game chưa có cờ: hộp nhỏ không bắt buộc gợi ý theo ngôn ngữ trình duyệt (vi → vn), "Để sau" thì không hỏi nữa (`hl-flag-asked`). Cờ hiện ở hồ sơ, chat, xếp hạng, Quanh đây, bạn bè, chọn người (Đồ sát ai?) và trên bản đồ cạnh tên (Cài đặt "Hiện cờ trên bản đồ", `hl-flags`, mặc định bật). Server gửi bảng tên → cờ lúc vào game, phần đổi qua sự kiện `flags`; tên lạ hỏi `flags_lookup`. Bot chưa đặt cờ: `bot_default` (vn), khoảng `bot_other_pct` (10%) lấy nước trong `bot_others`, cố định theo id. Quản trị (không phải điều hành viên): xem cờ, lọc theo mã (`none` = chưa có), đặt cờ cho bất kỳ ai, không giới hạn, có ghi nhật ký.
- (bổ sung) Tìm bạn theo vài ký tự (anh yêu cầu 2026-12-06): mục Bạn bè thay ô "gõ đủ tên rồi Kết bạn" bằng ô tìm + nút 🔍 Tìm; từ 2 ký tự, tìm mọi nhân vật có tên chứa chuỗi đó (không phân biệt hoa thường, `Friends.search/2`, lệnh `friends` op `search`, 30 lần/phút), trừ chính mình, tối đa 20 người: tên bắt đầu bằng chuỗi tìm lên trước, rồi người đang online, rồi CS/cấp cao. Mỗi dòng: chấm online, cờ, tên (chạm mở hồ sơ, Quay lại về đúng danh sách tìm), lớp · CS · cấp, và nút theo quan hệ: ➕ Kết bạn / Đã mời / Nhận lời / ✓ Bạn bè.
- (bổ sung) Menu → Thú cưng dùng icon dấu chân thú tự vẽ (`icons/paw.svg`) thay hình cây (`forest`) (anh yêu cầu 2026-12-06).
- (bổ sung) Cẩm nang người chơi: trang HTML một file `priv/static/camnang/index.html` + ảnh `img/` (chụp từ game, không có asset MU), phục vụ tĩnh ở `/camnang/` (đường `/camnang` chuyển hướng tới). Mở từ Menu → Hệ thống → Cẩm nang, sang tab mới để không rời game. Soạn từ `USER_GUIDE.md` + `EVENTS.md`; đổi luật thì sửa cả hai.
- (bổ sung) Đài Vinh Danh (anh duyệt thiết kế 2026-12-06): 5 bệ tượng ở Làng hàng y=4 (x 4/7/10/13/16, NPC `role: "statue"`, id `hof_<bệ>`, hình bệ `npcs/plinth.png`): Chinh Phục Tháp (tầng Tháp cao nhất), Bá Chủ Vương Miện (bang chủ bang giữ Vương Miện Công Thành), Đệ Nhất Cao Thủ (hạng 1 bảng cấp), Thiên Hạ Đệ Nhất (Tranh Bá), Thợ Săn Tiền Thưởng (nhận nhiều vàng truy nã nhất 7 ngày). Dựng lại mỗi Chủ nhật 21:00 giờ VN (`RULES.hall_of_fame`), chỉ người thật (bot không có tượng), bệ không ai thì "Chờ anh hùng". Tượng là ngoại hình nhân vật lúc dựng (`Engine.look`) tô màu đá; bảng `hall_of_fame` giữ mọi tuần (dựng lại cùng tuần thì thay). Trên bản đồ: danh hiệu (tên bệ, chữ vàng) ngay trên tên người, mọi bệ cùng hàng; bệ cách nhau 3 ô để chữ không đè (anh yêu cầu ghi danh hiệu trên đầu tượng). Server tắt đúng giờ thì dựng khi bật lại. Quản trị: lệnh `hof_rebuild`.
- (bổ sung) Bảng Truy Nã (anh duyệt thiết kế 2026-12-06): NPC "Bảng Truy Nã" ở Làng (20,9), hình `npcs/wanted.png`. Chỉ treo thưởng lên người đã đồ sát mình (ngoài sự kiện) trong 24 giờ qua; 5.000–500.000 vàng, phí 10% không hoàn, tối đa 10 lệnh đang treo mỗi người, 48 giờ (`RULES.bounty`). Người gục được hỏi ngay sau trận ("💀 Bị đồ sát… Treo thưởng?"), treo được ở bất cứ đâu (không cần đứng cạnh bảng). Từ 50.000 báo kênh thế giới. Ai đồ sát được kẻ bị truy nã (theo tên nhân vật) nhận hết các lệnh đang treo lên người đó và không bị tên đỏ; không ăn khi cùng tài khoản / cùng tổ đội; bot không ăn. Bảng hiện bản đồ kẻ bị truy nã đang đứng; nhãn "💀 Truy nã 60k" trên đầu ở bản đồ. Hết hạn: trả tiền thưởng (không gồm phí) qua thư. Danh sách "ai đã hạ mình" giữ trong bộ nhớ (ETS, mất khi khởi động lại server, như tên đỏ).
- (bổ sung) Đài Vinh Danh dựng bổ sung (anh báo: đang là Thiên Hạ Đệ Nhất mà bệ trống): mỗi phút, bệ còn trống của tuần đang đứng mà giờ đã có người đủ điều kiện thì dựng thêm tượng (báo kênh chung); tượng đã đứng giữ tới lần dựng tuần sau. Lần dựng đầu sau khi bật server chờ 60 giây cho các tiến trình khác nạp xong. Tứ Cực: đọc trạng thái cực / Tranh Bá lúc khởi động bị lỗi (hết kết nối database lúc server vừa bật) thì thử lại tới ~30 giây thay vì coi như trống (trước đây có thể mất chủ cực và Thiên Hạ Đệ Nhất sau khi khởi động lại).
- (bổ sung) Làng: dời Trưởng Làng (10,7) và Bảng Tin (14,7) xuống quảng trường cạnh đài phun nước để nhãn không đè danh hiệu tượng; 5 tượng Đài Vinh Danh xếp đều cách nhau 4 ô, đối xứng giữa Làng ở hàng y=4: Chinh Phục Tháp (4), Đệ Nhất Cao Thủ (8), Thiên Hạ Đệ Nhất ở giữa (12), Bá Chủ Vương Miện (16), Thợ Săn Tiền Thưởng (20) (anh yêu cầu). Gợi ý hướng dẫn tìm Trưởng Làng đổi theo ("ở quảng trường giữa Làng, cạnh đài phun nước").
- (bổ sung) Công Thành Chiến tính điểm (anh chọn "phương án 2" 2026-12-06, `RULES.castle_siege.points/overtime/respawn_wait_s/reward_min_inside_s/reward_second`, `crown.min_k..atk_per_cs`): (A) bang giữ Vương Miện được 1 điểm/giây; hết giờ bang nhiều điểm nhất là Chủ Thành (bằng điểm: Chủ Thành cũ, rồi bang đang giữ Vương Miện); không bang nào có điểm thì Chủ Thành cũ giữ nguyên. Chủ Thành cũ coi như giữ Vương Miện từ đầu trận (thủ thành). (C) hết giờ mà Vương Miện đang bị đánh thì đánh thêm từng 5 giây, tối đa 60 giây. (D) thưởng chỉ cho người ở trong thành tổng ≥ 5 phút (đếm mỗi 5 giây theo người có mặt trên bản đồ thành); bang nhì nhận `reward_second` (~nửa). (E) Vương Miện mạnh theo chuyển sinh cao nhất trong số người đang ở trong thành (k từ 10 tới 100): máu × 11 × (1 + 0,0074 × (k − 10)), công × 1,3 × (1 + 0,005 × (k − 10)); đo (`Max.tier` đồ tối đa, engine thật): DK/DW/Elf/MG một mình 15–21 lượt ở CS 10/50/100; đồ thường mỗi lần vào gây 4–20% máu (cả bang phải góp). (F) Vương Miện luôn kiểu phòng (`FightStyles.style_of` cờ `crown`): mọi bang đánh chung một máu, người vào sau không cộng máu (`grow: false`), bỏ dở không hồi (MapServer `cur_hp` bỏ qua quái `crown`); bang của người ra đòn kết liễu chiếm (`encounter.killer`, không phải bang người mở trận). (G) gục trong thành (thua Vương Miện / bị đồ sát) chờ 30 giây mới vào lại (ETS `{:dead, uid}`; giao diện báo số giây theo tên); hạ người bang khác +10 điểm. Bảng điểm: dòng phụ thanh sự kiện trên bản đồ (3 bang đầu, ★ bang mình) và thẻ Người Gác Tháp. Bot: đang có người đánh Vương Miện thì vào đánh chung.
- (bổ sung) Sửa kèm: (1) máu quái lúc trận dừng (gục / bỏ chạy cùng lượt với đòn cuối) giờ được ghi lên bản đồ trước khi nhả quái (`World.last_hp`), trước đây mất đòn cuối. (2) Bấm quái ở xa: đường đi tránh ô cổng chỉ khi ở đó thật có cổng dịch chuyển; cổng vòm trang trí (cổng nội thành Công Thành Chiến) đi qua được — trước đây bấm Vương Miện nhân vật đứng im.
- (bổ sung) **Sự kiện: luật đồ sát / gục / quái** (anh yêu cầu 2026-12-06): Menu → Sự kiện có hàng luật nhanh dưới tên mỗi sự kiện (`HacLong.EventGuide.rules/1`, gửi kèm `guides[id].rules`): 🗡 được đồ sát (khi nào, với ai) / 🛡 không; 💀 gục là xong (Quảng Trường Quỷ, Lâu Đài Máu, Hỗn Chiến Thành) / ↻ gục vào lại được (Công Thành chờ `respawn_wait_s`, Huyết Nguyệt chờ `relock_s`, sự kiện trên bản đồ thường); 📈 quái mạnh theo gì (mốc chuyển sinh của phòng, chuyển sinh cao nhất trong thành cho Vương Miện, theo kiểu đánh chung đang dùng của `HacLong.FightStyles` nên quản trị đổi kiểu là câu đổi theo). Luật đồ sát theo bản đồ / giờ sự kiện tách thành `HacLong.Slay.map_closed/1` (`check/2` gọi lại); `Engine.view` gửi `slayMap` (nil = cho, chuỗi = lý do) để nút 🗡 trên bản đồ và danh sách "Đồ sát ai?" ẩn / mờ đúng giờ (Biển Long Vương / Đồi Sáo Diều ngoài khung báo, Pháp Trường ngoài Huyết Nguyệt, Hỗn Chiến / Công Thành chưa đánh). Hướng dẫn ⓘ Công Thành Chiến viết lại theo luật tính điểm.
- (bổ sung) Sửa nhỏ giao diện cùng đợt: nút phóng to / thu nhỏ bản đồ dời xuống dưới thanh sự kiện (không che bảng điểm Công Thành); Cài đặt → "Người chơi khác trên bản đồ" thêm lựa chọn "Trừ tổ đội & bang" (`hl-players` = `others`); quản trị thẻ Tài khoản: hàng lọc (ô cờ, công tắc bot) xuống dòng được, ô "Cờ" không đè công tắc.
- (bổ sung) **Sự kiện khó theo CS thật** (anh yêu cầu 2026-12-06, "vài bot vô là sự kiện kết thúc rất nhanh"): (A) quái sự kiện không còn trần CS 10: sau mốc 10 máu / thủ ×(1 + 0,016·(k−10)) tối đa ×1,6, công ×(1 + 0,008·(k−10)) tối đa ×1,3, thưởng ×(1 + 0,01·(k−10)) tối đa ×1,5, k tối đa `event_scale.max_k` = 100 (`Engine.event_after/1`); trùm vùng / bí mật / hành trình giữ min(k, 10). (B) phòng sự kiện chia mỗi 10 mốc từ CS 10 (10–19 … 80–89, 90+), quái theo mốc cao nhất của phòng; Hỗn Chiến Thành thêm bản đồ `chaos_castle_6..13`. (C) Cổ Long: người mới vào cộng máu ×(1 + `hp_per_cs`·CS), trần 2 triệu, cộng trong 5 phút đầu; giáp: máu không xuống dưới max·(1 − t/`min_minutes`) nên sống ít nhất 10 phút (quản trị đổi được, 0 = tắt). (D) Golden Invasion / xâm lăng: hạ hết thì ra đợt mới, tối đa `waves` = 3. (E) bot đi Cổ Long / Invasion / xâm lăng sau `bots.events.delay_s` = 300 giây, Cổ Long tối đa 6 bot, sát thương bot ×0,5, bot không vào top 3 / không nhận thưởng đòn cuối. (F) Hỗn Chiến Thành theo phòng CS (B); Linh Thạch Chiến trường theo max(crown_k, CS người đánh). (G) quản trị: hệ số "🌐 Mọi sự kiện" (`ev.all.*`) nhân thêm mọi sự kiện; thẻ Mô phỏng thêm "Trùm sự kiện (độ khó)" (Quảng Trường / Lâu Đài Máu / Kalima, CS, 1–3 người, đồ thường / tối đa). Đo (3 người đồ thường vs trùm Quảng Trường): CS10 10,5 → 12,3 vòng, CS45 6,8 → 12,5, CS100 6,5 → 7,8 (chạm trần ×1,6 khoảng CS 47); đồ tối đa gần như không đổi (Thức Tỉnh đã bù).
- (bổ sung) **Sự kiện khó theo CS thật: nâng trần máu** (anh "nâng trần máu lên đi, khó cũng đc"): `event_scale.after.hp` 0,016 → 0,02, `after_max.hp` 1,6 → 2,5 (chạm ở CS 85). Đo lại (Quảng Trường, 3 người đồ thường): CS10 / 45 / 100 = 13,3 / 13,8 / 13,0 vòng (trước 12,3 / 12,5 / 7,8); Lâu Đài Máu 24,8 / 25,5 / 22,8; Kalima 34,5 / 44 / 36,3. Đồ tối đa gần như không đổi.
- (bổ sung) **Menu Sự kiện: Long Vương, Chim Lạc, Chiến trường** (anh yêu cầu 2026-12-06): lịch sự kiện (Menu → Sự kiện, thẻ quản trị 📅) thêm 3 dòng có ⓘ hướng dẫn + luật nhanh, số lấy từ `fishing.dragon`, `sky.bird`, `battlefield`. Long Vương / Chim Lạc nổi vào giờ ngẫu nhiên mỗi giờ (cố ý bất ngờ) nên cột Lúc chỉ có giờ khi đã báo trước trên kênh chung (`LakeEvent.menu/0`, `SkyEvent.menu/0`: từ lúc mở đồ sát tới lúc hiện), đang hiện thì "đang nổi / đang lượn" + giờ đi; còn lại ghi "mỗi giờ, giờ ngẫu nhiên". Chiến trường: trận hẹn gần nhất của cả server (`Battlefield.menu/0`), đang đánh thì "N trận đang đánh"; không có trận thì "theo lời tuyên chiến". Nút 📍 Đi tới: Biển Long Vương, Đồi Sáo Diều (`event_nav.go`); Chiến trường không có (vào qua Bang). Lịch xếp: đang mở (có giờ đóng) trước, rồi theo giờ mở, không có giờ cuối (trước: trạng thái khác rỗng lên đầu).
- (bổ sung) **Sự kiện: luật nhanh vào ⓘ** (anh "đưa các thông tin về đồ sát, gục… vào chữ i luôn để gọn"): Menu → Sự kiện không còn hàng luật dưới tên mỗi sự kiện; luật (🗡/🛡 đồ sát, 💀/↻ gục, 📈 quái, 🤖 bot) nằm đầu khung ⓘ, trên các dòng hướng dẫn. Dòng "Bot" của Cổ Long chỉ còn ở phần luật (bỏ dòng lặp trong hướng dẫn).
- (bổ sung) **Công Thành Chiến: Vương Miện hiện thì ngưng đồ sát** (anh duyệt đề xuất 2026-12-06, "các bang khác dồn đánh tôi, không có cơ hội đánh Vương Miện"; `RULES.castle_siege.points.crown_pct/crown_kill/per_second`): (1) Vương Miện đang hiện (gần như cả trận) thì không mở trận đồ sát mới trong thành (`Slay.map_closed`: "Vương Miện đang hiện…"), trận đồ sát đang dở đánh tới xong; chỉ trong `crown.respawn_s` (60) giây chờ Vương Miện hiện lại mới đồ sát người bang khác (+`points.kill` = 10). (2) Điểm theo bang: mỗi 1% máu Vương Miện bang gây ra +`crown_pct` (1) điểm (tính lúc đòn trúng, máu chung `Party.hit`; `CastleSiege.crown_hit/3`), đòn kết liễu +`crown_kill` (30) và giữ Vương Miện; giữ Vương Miện +`per_second` giảm 1 → 0,2 điểm/giây (điểm lưu số thực, bảng điểm làm tròn). (3) Bang đang giữ vẫn đánh được Vương Miện (bỏ chặn "bảo vệ nó!"); tự hạ thì vẫn giữ và +30. (4) Thanh sự kiện: "👑 [TAG] giữ · 🛡 không đồ sát · giờ" hoặc "⚔ đồ sát · VM hiện sau Ns"; Vương Miện hiện / bị hạ thì server gửi lại trạng thái cho người trong thành (`Session.refresh_view/1`) để nút 🗡 / chạm-là-đồ-sát đổi ngay. (5) Bot: Vương Miện hiện thì đi tới / đánh nó (kể cả bang đang giữ), không đồ sát; lúc Vương Miện vắng thì đồ sát người bang khác trong tầm. (6) Quản trị: lệnh `cs_take` (bang của người chọn hạ Vương Miện ngay) để thử luật đồ sát. Luật nhanh ⓘ, hướng dẫn, thẻ Người Gác Tháp, Cẩm nang, Kho Đồ viết lại theo luật mới.
- (bổ sung) **Công Thành Chiến: chủ động đồ sát mà thua bị trừ điểm** (anh chọn 2026-12-06, `RULES.castle_siege.points.attack_lose` = 5): trong trận đồ sát ở thành, người ra tay trước (`f.a`) mà thua thì bang người đó − 5 điểm (không xuống dưới 0; `CastleSiege.attack_lost/1`); bên thắng vẫn + `points.kill`. Người bị đánh mà thua không bị trừ (họ không chọn được trận). Đặt 0 là tắt. Bot không đổi cách đánh.
- (bổ sung) **Lượt đánh người 3 giây** (anh yêu cầu 2026-12-06, "5s thời gian chờ chọn kỹ năng ở tất cả mọi nơi thành 3s"): `RULES.slay.turn_s` 5 → 3. Áp cho mọi trận đánh người theo lượt (đồ sát, đấu trực tiếp, Huyết Nguyệt, Công Thành, Hỗn Chiến, Chiến trường, Võ Đường đánh người); server vẫn chờ thêm `fx_grace_ms` cho hiệu ứng đòn trước, quá giờ server đánh thay như cũ. Đánh quái không có giờ chờ nên không đổi.
- (bổ sung) **Sửa lỗi phiên sập lặp lại vì trận dở trên bản đồ đã gộp** (anh báo log 2026-12-06: `{HacLong.Game.Registry, 11} terminating … GenServer.call(… "realm_02_4" …, {:defeat, 11, 2}) no process` mỗi 3 giây): nhân vật lưu trận đánh quái chưa chốt trên bản đồ đã gộp (`realm_02_4` → `realm_02`, `REALM_MAP_MOVED`); chốt trận gọi `MapServer.defeat` vào bản đồ không còn tiến trình → phiên sập, nạp lại, sập tiếp. `MapServer.leave/defeat/release/reassign` (dọn dẹp) giờ bỏ qua bản đồ không còn chạy (trả `:ok`). Vị trí người chơi vẫn được `World.valid_pos` đưa về bản đồ mới khi vào game.
