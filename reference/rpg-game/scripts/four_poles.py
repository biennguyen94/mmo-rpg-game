# Tứ Cực (DECISIONS "Tứ Cực: bản đồ 4 hướng"): chia bản đồ theo 4 hướng quanh Làng và dựng 4 bản đồ cực.
#
# - Vòng trong (bản đồ thường, cấp tăng theo chiều kim đồng hồ): Đông = Rừng Mê + Trại Goblin, Nam = Nghĩa Địa Cổ,
#   Tây = Núi Khổng Lồ + Đầm Lầy Rồng, Bắc = Hang Hắc Long. Cổng Làng đổi đích theo hướng (mép phải = Đông, …).
# - Vòng ngoài (vùng tự do): 9 cõi chia về 4 hướng theo hệ; cổng mới ở mép trên bản đồ 2 của vùng cao nhất mỗi hướng.
# - Cuối mỗi chuỗi là bản đồ cực (dong_cuc, nam_cuc, tay_cuc, bac_cuc); cõi 10 (realm_10) thành Trung Cực, nối 4 cực.
#
# Chạy lại được nhiều lần (đặt cổng theo vị trí). Chạy SAU gen_realms.py / realms_to_normal.py / gen_side_maps.py.
# Dùng: python3 scripts/four_poles.py
import json
import os
from collections import deque

ROOT = os.path.join(os.path.dirname(__file__), '..', 'priv', 'maps')
WALK = set('.,:*DAO><BEs')


def load(mid):
    with open(os.path.join(ROOT, mid + '.json'), encoding='utf-8') as f:
        return json.load(f)


def save(m):
    with open(os.path.join(ROOT, m['id'] + '.json'), 'w', encoding='utf-8') as f:
        json.dump(m, f, ensure_ascii=False, indent=2)
        f.write('\n')


def set_tile(m, x, y, ch):
    row = m['tiles'][y]
    m['tiles'][y] = row[:x] + ch + row[x + 1:]


def put_portal(m, at, to, spawn, tile=None):
    m['portals'] = [p for p in m['portals'] if p['at'] != list(at)]
    m['portals'].append({'at': list(at), 'to': to, 'spawn': list(spawn)})
    if tile:
        set_tile(m, at[0], at[1], tile)


def drop_portal(m, at, tile):
    m['portals'] = [p for p in m['portals'] if p['at'] != list(at)]
    set_tile(m, at[0], at[1], tile)


def back_spawn(m, to, spawn):
    for p in m['portals']:
        if p['to'] == to:
            p['spawn'] = list(spawn)


# ---------- 1. Làng: cổng theo hướng ----------
V = load('village')
GATES = {
    (24, 5): ('forest_1', 'A'), (24, 11): ('camp_1', 'O'),       # Đông
    (12, 16): ('graveyard_1', 'O'), (18, 16): ('phap_truong', 'A'),  # Nam
    (0, 5): ('mountain_1', 'A'), (0, 11): ('swamp_1', 'A'),      # Tây
    (6, 0): ('lair_1', 'A'),                                     # Bắc
}
for at, (to, tile) in GATES.items():
    put_portal(V, at, to, [30, 37] if to == 'phap_truong' else [13, 16], tile)
# cổng cũ không còn dùng: mép trên phải, cổng vùng tự do ở mép trái
for at in [(18, 0), (0, 8)]:
    drop_portal(V, at, 'T')
# chỗ đứng trong Làng khi quay về (ô ngay trong cổng)
BACK = {'forest_1': [23, 5], 'camp_1': [23, 11], 'graveyard_1': [12, 15], 'phap_truong': [18, 15],
        'mountain_1': [1, 5], 'swamp_1': [1, 11], 'lair_1': [6, 1]}
for mid, sp in BACK.items():
    m = load(mid)
    back_spawn(m, 'village', sp)
    save(m)
save(V)

# ---------- 2. Vùng tự do theo hướng, 3. bản đồ cực ----------
POLES = {
    # hướng: (bản đồ 2 vùng cao nhất, chuỗi cõi, mã cực, tên, hệ, nền, tường, trang trí)
    'dong': ('camp_2', ['realm_03', 'realm_05'], 'dong_cuc', 'Đông Cực', 'realm_03', 'T', 'Y'),
    'nam': ('graveyard_2', ['realm_01', 'realm_08'], 'nam_cuc', 'Nam Cực', 'realm_08', 'R', 'K'),
    'tay': ('swamp_2', ['realm_04', 'realm_06', 'realm_09'], 'tay_cuc', 'Tây Cực', 'realm_06', '#', 'I'),
    'bac': ('lair_2', ['realm_02', 'realm_07'], 'bac_cuc', 'Bắc Cực', 'realm_02', 'R', '~'),
}
GATE_X = 16  # cổng mép trên bản đồ 2 (ô 13 là chỗ trùm vùng đứng)
CENTER = 'realm_10'
# Trung Cực: cổng 4 mép tới 4 cực
CENTER_GATES = {'bac': (13, 0), 'dong': (25, 8), 'nam': (13, 15), 'tay': (0, 8)}
CENTER_SPAWN = {'bac': [13, 1], 'dong': [24, 8], 'nam': [13, 14], 'tay': [1, 8]}

# Bản đồ cực (DECISIONS "Tứ Cực: bản đồ đẹp"): 34×24, 6 hàng trời phía trên (`^`, client vẽ bầu trời riêng từng cực), đất
# phía dưới; đài canh tròn ở giữa (cột đá `S` quanh, client vẽ bệ đá + vòng phù văn), 4 tượng thần thú (`G`), đèn (`J`); `R` /
# `T` là vật cảnh theo cực (client vẽ: băng / dung nham / đá cát / đá ngọc; thông tuyết / cây cháy / dừa / tre).
W, H, SKY = 34, 24, 6
ENTRY, HEAVEN = (0, 15), (33, 15)
GUARD, STELE, WAY = (17, 12), (17, 8), (5, 9)
KEEPER = (11, 14)
ALTAR = (17, 13)


def pole_tiles(wall, deco):
    g = [['.'] * W for _ in range(H)]
    for y in range(SKY):
        g[y] = ['^'] * W
    for x in range(W):
        g[H - 1][x] = 'T'
    for y in range(SKY, H):
        g[y][0] = g[y][W - 1] = 'T'
    # chân trời gồ ghề: vài ô cây / đá sát trời
    for x in (1, 2, 3, 7, 8, 12, 22, 26, 27, 30, 31, 32):
        g[SKY][x] = 'T' if x % 3 else 'R'
    # đường chính ngang qua đài, nhánh lên bia, nhánh xuống
    for x in range(1, W - 1):
        g[15][x] = ':'
    for y in range(9, 15):
        g[y][17] = ':'
    for y in range(16, H - 1):
        g[y][17] = ':'
    # cột đá quanh đài (không chắn đường)
    for (x, y) in [(14, 10), (20, 10), (12, 13), (22, 13), (14, 17), (20, 17)]:
        g[y][x] = 'S'
    # tượng thần thú bốn góc, đèn đá
    for (x, y) in [(8, 10), (26, 10), (8, 19), (26, 19)]:
        g[y][x] = 'G'
    for (x, y) in [(13, 8), (21, 8), (6, 14), (28, 14), (6, 17), (28, 17)]:
        g[y][x] = 'J'
    g[WAY[1]][WAY[0]] = 'W'
    # vật cảnh theo cực: cụm R (băng / dung nham / đá) và T (cây) ở rìa, chừa lối đi
    for (x, y) in [(2, 9), (3, 10), (2, 20), (3, 21), (10, 21), (11, 20), (23, 21), (24, 20), (30, 9), (31, 10),
                   (30, 20), (31, 21), (11, 7), (23, 7), (4, 18), (29, 12)]:
        g[y][x] = 'R'
    for (x, y) in [(1, 7), (1, 12), (1, 18), (4, 7), (9, 7), (25, 7), (29, 7), (32, 12), (32, 18), (13, 21),
                   (21, 21), (15, 22), (19, 22), (6, 21), (28, 21), (10, 11), (24, 11)]:
        g[y][x] = 'T'
    g[ENTRY[1]][ENTRY[0]] = 'O'
    g[HEAVEN[1]][HEAVEN[0]] = 'O'
    return [''.join(r) for r in g]


def reach(tiles, start, blocked):
    seen, q = {start}, deque([start])
    while q:
        x, y = q.popleft()
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nx, ny = x + dx, y + dy
            if 0 <= nx < len(tiles[0]) and 0 <= ny < len(tiles) and (nx, ny) not in seen \
                    and tiles[ny][nx] in WALK and (nx, ny) not in blocked:
                seen.add((nx, ny))
                q.append((nx, ny))
    return seen


C = load(CENTER)
C['name'] = 'Trung Cực Hỗn Mang'
C['pole'] = 'center'
for d, (zone2, chain, pid, name, floor_src, wall, deco) in POLES.items():
    z = load(zone2)
    first = chain[0]
    put_portal(z, (GATE_X, 0), first, [1, 8], 'A')
    save(z)
    ids = [zone2] + chain + [pid]
    for i, rid in enumerate(chain):
        r = load(rid)
        prev, nxt = ids[i], ids[i + 2]
        r['portals'] = []
        put_portal(r, (0, 8), prev, [GATE_X, 1] if i == 0 else [24, 8], 'O')
        put_portal(r, (25, 8), nxt, [1, ENTRY[1]] if nxt == pid else [1, 8], 'O')
        r['pole_dir'] = d
        save(r)
    src = load(floor_src)
    tiles = pole_tiles(wall, deco)
    pm = {
        'id': pid, 'name': name, 'zone': None, 'floor': src['floor'], 'theme': src.get('theme'),
        'pole': d,
        # đánh như bản đồ phụ (Tiên nhân xâm chiếm mạnh theo chuyển sinh người đánh, DECISIONS "Tứ Cực: Tiên nhân")
        'side': True,
        # client vẽ cảnh riêng (trời, đất, đài canh, vật cảnh) theo `pole` (DECISIONS "Tứ Cực: bản đồ đẹp")
        'style': 'pole',
        '_doc': 'DECISIONS "Tứ Cực": bản đồ cực ở cuối hướng, đài canh giữa (hình nhân chủ cực hoặc thần thú), bia ghi danh,'
                ' Thiên Môn sang Trung Cực. Sinh bằng scripts/four_poles.py.',
        'tiles': tiles,
        'portals': [
            {'at': list(ENTRY), 'to': chain[-1], 'spawn': [24, 8]},
            {'at': list(HEAVEN), 'to': CENTER, 'spawn': CENTER_SPAWN[d]},
        ],
        'spawns': [],
        'npcs': [
            {'id': pid + '_guard', 'name': 'Đài Canh ' + name, 'sprite': 'pole_' + d, 'at': list(GUARD),
             'role': 'pole_guard', 'lines': ['Ai thắng hình nhân đủ chuỗi sẽ làm chủ cực.', 'Hình nhân không biết mỏi, cứ thử sức.']},
            # Sứ Giả (DECISIONS "Tứ Cực: Sứ Giả"): mọi thông tin / thao tác của cực (bùa, chủ cực, Cực Ấn, Tranh Bá); hình nhân ở
            # đài chỉ để chạm vào là đánh
            {'id': pid + '_keeper', 'name': 'Sứ Giả ' + name, 'sprite': 'tower_guard', 'at': list(KEEPER),
             'role': 'pole_keeper', 'lines': ['Muốn khiêu chiến đài canh thì mang theo Phân Thân Phù.', 'Chủ cực giữ được bao lâu, Tứ Tượng ghi nhớ bấy lâu.']},
            {'id': pid + '_stele', 'name': 'Bia Ghi Danh', 'sprite': 'bia_da', 'at': list(STELE),
             'role': 'pole_stele', 'lines': ['Đá khắc tên những người từng giữ ' + name + '.']},
        ],
        'waystone': {'at': list(WAY), 'spawn': [WAY[0], WAY[1] + 1]},
        'sourceType': 'DESIGN', 'version': 1, 'verified': False,
    }
    # kiểm tra đi được: từ cổng vào tới Thiên Môn, đài phúc lành, cạnh đài canh, cạnh bia
    npcs = {GUARD, STELE, KEEPER}
    seen = reach(tiles, (1, ENTRY[1]), npcs)
    need = [(HEAVEN[0] - 1, HEAVEN[1]), (WAY[0], WAY[1] + 1), (GUARD[0], GUARD[1] + 1), (STELE[0], STELE[1] + 1), (KEEPER[0], KEEPER[1] + 1)]
    miss = [t for t in need if t not in seen]
    assert not miss, (pid, miss)
    save(pm)
    gx, gy = CENTER_GATES[d]
    put_portal(C, (gx, gy), pid, [W - 2, HEAVEN[1]], 'O')
save(C)

# kiểm tra: cổng mới ở bản đồ 2 đi tới được từ cổng về bản đồ 1
for d, (zone2, *_r) in POLES.items():
    z = load(zone2)
    seen = reach(z['tiles'], (13, 16), {tuple(z['boss']['at'])} if z.get('boss') else set())
    assert (GATE_X, 1) in seen, (zone2, 'không tới được cổng trên')
c = load(CENTER)
seen = reach(c['tiles'], (CENTER_SPAWN['tay'][0], CENTER_SPAWN['tay'][1]), set())
for d, sp in CENTER_SPAWN.items():
    assert tuple(sp) in seen, ('Trung Cực', d)
print('ok')
