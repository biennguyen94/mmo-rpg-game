#!/usr/bin/env python3
"""Sinh bản đồ Chiến trường bang (priv/maps/chien_truong*.json), DECISIONS "Chiến trường bang".

41 x 31 ô, không quái, **đối xứng tâm** (ô (x, y) giống ô (40 - x, 30 - y)) để hai bang công bằng.
Trại bang A ở mép trái, trại bang B ở mép phải (rào gạch, cổng quay vào giữa, đèn lồng); Linh Thạch đặt sát mép
ngoài mỗi trại (quái do HacLong.Battlefield đặt, không có trong bản đồ). Sông dọc giữa bản đồ: bãi cạn rộng ở giữa
(chỗ Trụ Trung), hai cầu gỗ hẹp ở trên / dưới. Ba trụ (tượng rồng): Tây gần trại A, Đông gần trại B, Trung giữa.
Rừng tre bao quanh (style "arena"). Mỗi phòng một file (cùng ô, khác id) để nhiều trận chạy cùng lúc.

Chạy: python3 scripts/gen_chien_truong.py   (kiểm mọi ô cần đến nối với hai trại)
"""
import json
import random
from collections import deque
from pathlib import Path

W, H = 41, 31
ROOMS = 4
random.seed(20261205)
g = [["," for _ in range(W)] for _ in range(H)]

CAMP_A = (5, 15)
PILLARS = {"tay": (12, 22), "trung": (20, 15), "dong": (28, 8)}
STONE_A = (2, 15)


def put(x, y, c):
    if 0 <= x < W and 0 <= y < H:
        g[y][x] = c


# chỉ vẽ nửa trái (x <= 20); nửa phải lấy đối xứng tâm ở cuối
for y in range(H):
    for x in range(W):
        if random.random() < 0.3:
            g[y][x] = "."

# rừng tre bao quanh
for y in range(H):
    for x in range(W):
        d = min(x, y, W - 1 - x, H - 1 - y)
        if d < 1 or (d == 1 and random.random() < 0.6) or (d == 2 and random.random() < 0.15):
            g[y][x] = "T" if random.random() < 0.85 else "Y"

# sông dọc giữa (x 19..21), bãi cạn giữa (y 12..18) đi được
for y in range(H):
    for x in (19, 20, 21):
        if 12 <= y <= 18:
            g[y][x] = ":"
        elif min(y, H - 1 - y) >= 1:
            g[y][x] = "~"
# cầu gỗ trên (y 5) và dưới (y 25)
for x in (19, 20, 21):
    g[5][x] = "E"
    g[25][x] = "E"


def path(a, b):
    (x, y), (tx, ty) = a, b
    while (x, y) != (tx, ty):
        if x != tx and (y == ty or random.random() < 0.5):
            x += 1 if tx > x else -1
        else:
            y += 1 if ty > y else -1
        c = g[y][x]
        if c == "~":
            g[y][x] = "E"
        elif c in ",.TYRK*":
            g[y][x] = ":"


# đường đất: cổng trại A → Trụ Tây, Trụ Trung, cầu trên; Trụ Tây → cầu dưới
path((9, 15), PILLARS["tay"])
path((9, 15), (18, 15))
path((9, 14), (18, 5))
path(PILLARS["tay"], (18, 25))

# vòng trụ: nền đất bán kính 2 quanh tượng
for name, (px, py) in PILLARS.items():
    for y in range(py - 2, py + 3):
        for x in range(px - 2, px + 3):
            if g[y][x] not in "~E":
                g[y][x] = ":"
    put(px, py, "G")

# trại A: rào gạch x 1..8, y 11..19, cổng 3 ô ở mặt đông, trong nền đất, đèn lồng 2 bên cổng
for y in range(11, 20):
    for x in range(1, 9):
        edge = y in (11, 19) or x in (1, 8)
        g[y][x] = "#" if edge else ":"
for y in (14, 15, 16):
    g[y][8] = "D"
put(9, 13, "J")
put(9, 17, "J")
put(4, 12, "J")
put(4, 18, "J")

# đá, cây khô, hoa rải rác nửa trái (không chắn đường đất / vòng trụ / trại)
for _ in range(45):
    x, y = random.randrange(2, 19), random.randrange(2, H - 2)
    if g[y][x] in ",." and not (1 <= x <= 9 and 10 <= y <= 20):
        g[y][x] = random.choice("RRK**T")

# đối xứng tâm: nửa phải = nửa trái xoay 180°
for y in range(H):
    for x in range(W):
        if x > 20 or (x == 20 and y > 15):
            g[y][x] = g[H - 1 - y][W - 1 - x]

rows = ["".join(r) for r in g]

WALK = set(".,:*DAOEBs")


def ok(x, y):
    return 0 <= x < W and 0 <= y < H and rows[y][x] in WALK


def reach(start):
    seen, q = {start}, deque([start])
    while q:
        x, y = q.popleft()
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            n = (x + dx, y + dy)
            if n not in seen and ok(*n):
                seen.add(n)
                q.append(n)
    return seen


camp_b = (W - 1 - CAMP_A[0], H - 1 - CAMP_A[1])
stone_b = (W - 1 - STONE_A[0], H - 1 - STONE_A[1])
ra = reach(CAMP_A)
assert camp_b in ra, "hai trại không nối nhau"
for name, (px, py) in PILLARS.items():
    ring = [(px + dx, py + dy) for dx in (-1, 0, 1) for dy in (-1, 0, 1) if (dx, dy) != (0, 0)]
    assert any(c in ra for c in ring), f"không tới được trụ {name}"
for sx, sy in (STONE_A, stone_b):
    assert rows[sy][sx] in WALK and (sx, sy) in ra, "Linh Thạch phải ở ô đi được trong trại"

out = Path(__file__).resolve().parent.parent / "priv" / "maps"
for i in range(ROOMS):
    mid = "chien_truong" if i == 0 else f"chien_truong_{i}"
    m = {
        "id": mid,
        "name": "Chiến Trường",
        "zone": None,
        "floor": "tiles/grass",
        "style": "arena",
        "event": "battlefield",
        "_doc": "DECISIONS \"Chiến trường bang\": phòng chiến trường (HacLong.Battlefield); trại, trụ, Linh Thạch ở "
        "RULES.battlefield. Sinh bằng scripts/gen_chien_truong.py.",
        "sourceType": "DESIGN",
        "version": 1,
        "verified": False,
        "tiles": rows,
        "portals": [],
        "spawns": [],
    }
    (out / f"{mid}.json").write_text(json.dumps(m, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print("\n".join(rows))
print("trại B", camp_b, "Linh Thạch B", stone_b)
