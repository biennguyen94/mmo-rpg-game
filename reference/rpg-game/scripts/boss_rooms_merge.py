"""Bỏ phòng trùm (DECISIONS "Bỏ phòng trùm: trùm đứng cuối bản đồ 2 của vùng").

Mỗi vùng chính (forest, camp, graveyard, mountain, swamp, lair): cổng mép trên bản đồ `<vùng>_2` (vào phòng `<vùng>_boss`)
thành tường như ô bên cạnh; trùm vùng (và chúa tể chuyển sinh, RULES.cs_scale.lord_rooms) đứng ngay ô dưới chỗ cổng cũ
(`boss`: at, respawn như phòng cũ). Xóa `<vùng>_boss.json`; ghi `BOSS_ROOM_MOVED` (mã phòng → `<vùng>_2`) vào zones.json.
Chạy lại nhiều lần vẫn ra như nhau. Chạy: python3 scripts/boss_rooms_merge.py
"""
import json, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MAPS = os.path.join(ROOT, "priv/maps")
ZONES = os.path.join(ROOT, "priv/game_data/zones.json")


def main():
    zones = json.load(open(ZONES, encoding="utf-8"))
    moved = dict(zones.get("BOSS_ROOM_MOVED") or {})
    for z in zones["ZONES"]:
        zid = z["id"]
        room, m2 = f"{zid}_boss", f"{zid}_2"
        rpath, path = os.path.join(MAPS, room + ".json"), os.path.join(MAPS, m2 + ".json")
        m = json.load(open(path, encoding="utf-8"))
        if os.path.exists(rpath):
            r = json.load(open(rpath, encoding="utf-8"))
            rows = [list(t) for t in m["tiles"]]
            keep = []
            for p in m["portals"]:
                if p["to"] == room:
                    x, y = p["at"]
                    rows[y][x] = rows[y][x - 1]
                    m["boss"] = {"at": [x, y + 1], "respawn": r["boss"]["respawn"]}
                else:
                    keep.append(p)
            m["portals"] = keep
            m["tiles"] = ["".join(t) for t in rows]
            with open(path, "w", encoding="utf-8") as f:
                json.dump(m, f, ensure_ascii=False, indent=2)
                f.write("\n")
            os.remove(rpath)
        moved[room] = m2
    zones["BOSS_ROOM_MOVED"] = moved
    with open(ZONES, "w", encoding="utf-8") as f:
        json.dump(zones, f, ensure_ascii=False, indent=2)
        f.write("\n")
    print(len(moved), "phòng trùm gộp vào bản đồ 2 của vùng")


if __name__ == "__main__":
    main()
