"""Bỏ bản đồ chuyển sinh (DECISIONS "Bỏ bản đồ chuyển sinh: 10 bản đồ thường cấp 46–50"), chạy sau scripts/gen_realms.py.

- Giữ bản đồ 1 mỗi vùng (`realm_KK`, k = 1..10) làm bản đồ thường (`endgame`: k): bỏ `realm`, `min_rebirths`, `min_level`; bỏ cổng mép
  dưới vào nhánh `realm_KK_2…5` (ô cổng thành tường như ô bên cạnh); cổng Làng ↔ vùng 1 ↔ … ↔ vùng 10 giữ nguyên.
- Quái bản đồ 1 (3 loài `r<k>_<loài>`, không `depth`, không `lord`) thành quái thường cấp 46 / 48 / 50: bỏ `stat_level`,
  `mult`, `atk_mult`, `xp_mult`, `rich`, `jewel_chance` (sức mạnh theo chuyển sinh người đánh: `HacLong.Game.CsScale`).
  Quái bản đồ sâu (`depth`) giữ dữ liệu (Sổ quái, thú đã thuần). Chúa tể vùng k đứng trên bản đồ `realm_KK` (`boss` có
  `monster`, ô đi được xa cổng nhất; DECISIONS "Chúa tể ở vùng tự do"), chỉ người chuyển sinh ≥ k đánh được.
- Xóa `realm_KK_2…5`; ghi `REALM_MAP_MOVED` (mã cũ → `realm_KK`) vào realms.json.
Chạy lại nhiều lần vẫn ra như nhau. Chạy: python3 scripts/realms_to_normal.py
"""
import json, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MAPS = os.path.join(ROOT, "priv/maps")
DATA = os.path.join(ROOT, "priv/game_data/realms.json")
LEVELS = [46, 48, 50]
LORD_RESPAWN = 60
DROP = ("stat_level", "mult", "atk_mult", "xp_mult", "rich", "jewel_chance")


def mid(k, n=1):
    return "realm_%02d" % k if n == 1 else "realm_%02d_%d" % (k, n)


def main():
    data = json.load(open(DATA, encoding="utf-8"))
    by_id = {m["id"]: m for m in data["REALM_MONSTERS"]}
    moved = {}
    for k in range(1, 11):
        path = os.path.join(MAPS, mid(k) + ".json")
        m = json.load(open(path, encoding="utf-8"))
        for key in ("realm", "min_rebirths", "min_level"):
            m.pop(key, None)
        # bản đồ cuối game (vùng chuyển sinh k cũ): sự kiện trên đó giữ luật vùng chuyển sinh (ngọc cho mọi người, đầu đàn
        # không nhân thêm như trùm)
        m["endgame"] = k
        rows = [list(r) for r in m["tiles"]]
        keep = []
        for p in m["portals"]:
            if p["to"].startswith(mid(k) + "_"):
                x, y = p["at"]
                rows[y][x] = rows[y][x - 1]
            else:
                keep.append(p)
        m["portals"] = keep
        m["tiles"] = ["".join(r) for r in rows]
        # chúa tể vùng k đứng trên bản đồ (DECISIONS "Chúa tể ở vùng tự do"): ô đi được xa cổng / Đài Phúc Lành nhất
        lord = next(x for x in data["REALM_MONSTERS"] if x["id"].startswith(f"r{k}_") and x.get("lord"))
        marks = [tuple(p["at"]) for p in m["portals"]] + ([tuple(m["waystone"]["at"])] if m.get("waystone") else [])
        open_ = [(x, y) for y in range(1, len(rows) - 1) for x in range(1, len(rows[0]) - 1)
                 if rows[y][x] in ".,:*" and all(rows[y + dy][x + dx] in ".,:*" for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)))]
        at = max(open_, key=lambda t: (min(abs(t[0] - a) + abs(t[1] - b) for a, b in marks), -t[1], -t[0]))
        m["boss"] = {"at": list(at), "respawn": LORD_RESPAWN, "monster": lord["id"]}
        for i, sp in enumerate(m["spawns"]):
            mon = by_id[sp["monster"]]
            for key in DROP:
                mon.pop(key, None)
            mon["level"] = LEVELS[i % len(LEVELS)]
        with open(path, "w", encoding="utf-8") as f:
            json.dump(m, f, ensure_ascii=False, indent=2)
            f.write("\n")
        for n in range(2, 6):
            moved[mid(k, n)] = mid(k)
            old = os.path.join(MAPS, mid(k, n) + ".json")
            if os.path.exists(old):
                os.remove(old)
    data["REALM_MAP_MOVED"] = moved
    with open(DATA, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write("\n")
    print("10 bản đồ thường cấp 46–50,", len(moved), "mã cũ chuyển")


if __name__ == "__main__":
    main()
