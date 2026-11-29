# Kho Đồ Hắc Long (trang tra cứu)

Sinh trang tra cứu đồ, kỹ năng, nguyên tố, chỉ số chiến đấu, chuyển sinh, vùng tự do, bản đồ từ dữ liệu game (`priv/game_data/`).
Đổi số trong game (rules.json, classes.json, đồ…) rồi chạy lại là trang tự đúng theo.

## Một lệnh, xem ngay ở máy

```bash
scripts/kho_do/build.sh              # ghi vào tmp/kho_do/ (đã gitignore)
scripts/kho_do/build.sh ~/kho        # hoặc thư mục khác
```

Ra `kho_do.html` kèm thư mục `pixel/` (hình trang dùng). Mở `kho_do.html` bằng trình duyệt, không cần chạy server.
Cần: Elixir (để đọc dữ liệu game, `MIX_ENV=test`, không cần Postgres) và Python 3.

## Từng bước (nếu cần)

```bash
MIX_ENV=test mix run --no-start scripts/kho_do/export.exs /tmp/kho/data.json
python3 scripts/kho_do/build.py /tmp/kho/data.json priv/static/assets/pixel_icons.json /tmp/kho/kho_do.html
```

- `export.exs`: xuất dữ liệu game ra JSON.
- `event_monsters.exs`: bảng "Sức mạnh quái sự kiện theo chuyển sinh" (máu / công / thủ quái mạnh nhất mỗi sự kiện ở CS 0 / 3 / 6 / 9 / 10, đúng như game dựng, và số đòn thường để hạ / % máu mất của nhân vật cùng mốc theo `scripts/pvp/tier_profile.json`). Xem nhanh: `MIX_ENV=test mix run --no-start scripts/kho_do/event_monsters.exs print`.
- Mục Chuyển sinh, vùng tự do: bảng hệ số quái theo chuyển sinh người đánh (`cs_rows`, tính bằng `HacLong.Game.CsScale`), 10 vùng tự do kèm chúa tể (`free_zones`), và phần "Quái thích ứng theo sức người đánh" (`RULES.adaptive`, bảng hệ số tính như `HacLong.Adaptive.factors/2`, bản Python trong `build.py`); độ dốc đường cong sau mức 10 chỉnh bằng `scripts/realm_ladder/tune.exs`.
- Mục **Tứ Cực** (`POLES_HTML` trong `build.py`): đọc `RULES.poles`, `poles.json`, đường đi Làng → cực (tìm theo cổng trong Thư viện), hình thần thú `monsters/pole_*.png`, bảng lính Tiên nhân / Tiên Tôn theo CS (`tien_rows` trong `export.exs`, dựng như `World.spec_of`). Mục **Lô tô** (`LOTO_HTML`): `RULES.loto`, số câu hô trong `loto.json`.
- `build.py` + `tpl.html`: dựng trang; ghi `kho_do.html` và `kho_do.html.files.json` (danh sách hình, đường dẫn tương đối
  với `priv/static/assets/`).

Bản đã đăng: artifact "Kho Đồ Hắc Long" (https://claude.ai/artifact/MV44xJnJYHZ6qiVTRd2xKh). Đăng lại sau khi build: nhờ Claude cập nhật artifact đó từ `tmp/kho_do/kho_do.html`.

## GitHub Pages

Workflow `.github/workflows/kho-do-pages.yml` (gốc repo) tự dựng lại trang mỗi lần push lên `main` có đổi dữ liệu game,
`lib/`, hình Pixel hoặc `scripts/kho_do/`, rồi đăng lên `https://<user>.github.io/<repo>/` (chạy tay: tab Actions →
"Kho Đồ (GitHub Pages)" → Run workflow). Bật một lần: Settings → Pages → Source: **GitHub Actions**. Trang công khai;
hình là bộ Pixel CC0 (`CREDITS.md`), không có asset MU.
