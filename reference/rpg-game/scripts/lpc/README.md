# Hình nhân vật LPC

DECISIONS "Hình nhân vật LPC". Dựng hình nhân vật / NPC từ kho **Universal LPC Spritesheet Character Generator**
(https://github.com/LiberatedPixelCup/Universal-LPC-Spritesheet-Character-Generator).

- `mapping.py`: bảng gán (lớp, 54 bộ, vũ khí, khiên, giáp cửa hàng cũ, bộ đặc trưng của lớp, NPC). Sửa hình thì sửa ở đây.
- `build.py <thư mục kho LPC>`: đọc `sheet_definitions/`, `palette_definitions/`, `spritesheets/`, `CREDITS.csv` (chỉ đọc
  dữ liệu json / png / csv, không chạy mã của kho), đổi màu, ghi:
  - `priv/static/assets/lpc/<mảnh>.<i>.png` + `parts.json` (client, `doll.js`),
  - `priv/game_data/lpc.json` (khóa `LPC`, server, `Engine.look`),
  - `priv/static/assets/lpc/CREDITS.txt` (ghi công từng nhóm file — bắt buộc theo giấy phép LPC).
  Mất ~2–3 phút. Lỗi (mảnh không có hoạt ảnh đi, màu không có…) được gom lại, in một lần rồi thoát mã 1.
- `preview.py <thư mục ra>`: ảnh duyệt `bo_do.png`, `vu_khi.png`, `khien.png`, `npc.png` từ hình đã dựng.

```sh
git clone --depth 1 --filter=blob:none --sparse https://github.com/LiberatedPixelCup/Universal-LPC-Spritesheet-Character-Generator /tmp/lpc
python3 -I scripts/lpc/build.py /tmp/lpc     # build.py tự thêm các thư mục spritesheets cần vào sparse-checkout
python3 scripts/lpc/preview.py /tmp/lpc_preview
mix test test/hac_long/game/doll_test.exs
```
