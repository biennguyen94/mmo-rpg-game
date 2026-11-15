#!/usr/bin/env python3
"""Ảnh duyệt bảng gán LPC (từ chính tấm hình đã dựng ở priv/static/assets/lpc, vẽ như doll.js): mỗi bộ đồ trên thân lớp
mẫu (nhìn xuống + nhìn phải), vũ khí trên tay, khiên, NPC. Ra thư mục cho trước: bo_do.png, vu_khi.png, khien.png, npc.png, dong.gif (bộ đặc trưng 4 lớp đi 4 hướng rồi ra đòn).
Chạy: python3 scripts/lpc/preview.py <thư_mục_ra>
"""
import json, os, sys
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
LPC = os.path.join(ROOT, 'priv', 'static', 'assets', 'lpc')
DATA = json.load(open(os.path.join(LPC, 'parts.json')))
SRV = json.load(open(os.path.join(ROOT, 'priv', 'game_data', 'lpc.json')))['LPC']
OUT = sys.argv[1]
DIRS = {'up': 0, 'left': 1, 'down': 2, 'right': 3}
CACHE = {}
try:
    FONT = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 11)
except Exception:
    FONT = None


def im(f):
    if f not in CACHE:
        CACHE[f] = Image.open(os.path.join(LPC, f)).convert('RGBA')
    return CACHE[f]


def frame(parts, anim='walk', d='down', col=0):
    lays = sorted(((p, lay) for p in parts if p for lay in DATA['parts'].get(p, [])), key=lambda t: t[1]['z'])
    own = {p for p, lay in lays if anim in lay['a']}
    c = Image.new('RGBA', (192, 192))
    for p, lay in lays:
        # như doll.js: mảnh có hoạt ảnh này thì bỏ các lớp khác của mảnh (không vẽ hai vũ khí)
        if anim not in lay['a'] and p in own:
            continue
        a = lay['a'].get(anim) or lay['a'].get('walk')
        if not a:
            continue
        fr = col if anim in lay['a'] else 0
        y0, fs, n = a
        src = im(lay['f']).crop((min(fr, n - 1) * fs, y0 + DIRS[d] * fs, min(fr, n - 1) * fs + fs, y0 + DIRS[d] * fs + fs))
        off = (192 - fs) // 2
        c.alpha_composite(src, (off, off))
    return c


def look_parts(cls, s=None, weapon=None, shield=None):
    c = SRV['classes'][cls]
    s = s or {}
    hair = None if s.get('helm') and not s.get('open') else c['hair']
    u = c['under']
    return [*c['base'], s.get('cloak'), s.get('boots') or u['boots'], s.get('pants') or u['pants'],
            *(s.get('armor') or u['armor']), s.get('gloves'), hair, c['beard'], s.get('helm'), weapon, shield]


def grid(items, cols, path, cell=(80, 96), scale=2):
    rows = (len(items) + cols - 1) // cols
    W, H = cell
    sheet = Image.new('RGBA', (cols * W, rows * H), (40, 70, 40, 255))
    d = ImageDraw.Draw(sheet)
    for i, (label, imgs) in enumerate(items):
        x, y = (i % cols) * W, (i // cols) * H
        for j, g in enumerate(imgs):
            sheet.alpha_composite(g.crop((64, 56, 128, 128)), (x + 4 + j * 36 - (len(imgs) - 1) * 0, y))
        d.rectangle((x, y + H - 16, x + W - 2, y + H - 2), fill=(0, 0, 0, 170))
        d.text((x + 3, y + H - 15), label[:14], fill='white', font=FONT)
    sheet = sheet.resize((sheet.width * scale, sheet.height * scale), Image.NEAREST)
    sheet.convert('RGB').save(path)


def main():
    os.makedirs(OUT, exist_ok=True)
    body = lambda cls: SRV['classes'][cls]['body']
    sample_w = {'dk': 'item_0_11', 'dw': 'item_5_10', 'elf': 'item_4_4', 'mg': 'item_0_16'}
    sets = []
    for name, s in SRV['sets'].items():
        cls = {'m': 'dk', 'f': 'elf'}[s['body']]
        # lớp mẫu theo bộ: Phù Thủy / Đấu Sĩ có bộ riêng
        for c in ('dw', 'mg'):
            if name in CLS_OF.get(c, ()):
                cls = c
        w = SRV['weapons'][sample_w[cls]][body(cls)]
        ps = look_parts(cls, s, w)
        sets.append((name, [frame(ps), frame(ps, 'walk', 'right', 0)]))
    grid(sets, 9, os.path.join(OUT, 'bo_do.png'), cell=(112, 96))
    ws = []
    for k, w in SRV['weapons'].items():
        cls = 'elf' if w['attack'] == 'shoot' else 'dw' if w['m'].startswith('weapon_magic') else 'dk'
        ps = look_parts(cls, None, w[body(cls)])
        ws.append((k.replace('item_', ''), [frame(ps), frame(ps, w['attack'], 'right', 3)]))
    grid(ws, 10, os.path.join(OUT, 'vu_khi.png'), cell=(112, 96))
    sh = [(k.replace('item_', ''), [frame(look_parts('dk', None, None, v['m']))]) for k, v in SRV['shields'].items()]
    grid(sh, 13, os.path.join(OUT, 'khien.png'))
    npcs = [(k, [frame([*n['parts'], n['weapon']])]) for k, n in DATA['npcs'].items()]
    grid(npcs, 9, os.path.join(OUT, 'npc.png'))
    anim_gif(os.path.join(OUT, 'dong.gif'))
    print('ok', len(sets), len(ws), len(sh), len(npcs))


def anim_gif(path, scale=3):
    """Bộ đặc trưng 4 lớp (Kiếm Sĩ, Phù Thủy, Tiên Nữ, Đấu Sĩ): đi xuống, trái, lên, phải rồi ra đòn đúng kiểu vũ khí."""
    sig = DATA['signature']
    order = [c for c in ('dk', 'dw', 'elf', 'mg') if c in sig]
    parts = {c: [*sig[c]['base'], sig[c]['cloak'], sig[c]['boots'], sig[c]['pants'], *sig[c]['armor'], sig[c]['gloves'],
                 sig[c]['hair'], sig[c]['beard'], sig[c]['helm'], sig[c]['weapon'], sig[c]['shield']] for c in order}
    steps = [('walk', d, f) for d in ('down', 'left', 'up', 'right') for f in range(1, 9)]
    frames = []
    for anim, d, f in steps:
        frames.append([frame(parts[c], anim, d, f) for c in order])
    # ra đòn: mỗi lớp theo kiểu vũ khí, nhìn phải; lớp có ít khung hơn thì giữ khung cuối
    n = max({'slash': 6, 'thrust': 8, 'shoot': 13}[sig[c]['attack']] for c in order)
    for k in range(n):
        frames.append([frame(parts[c], sig[c]['attack'], 'right', k) for c in order])
    out = []
    for fs in frames:
        c = Image.new('RGBA', (80 * len(fs), 80), (46, 74, 46, 255))
        for i, g in enumerate(fs):
            c.alpha_composite(g.crop((56, 56, 136, 136)), (i * 80, 0))
        out.append(c.resize((c.width * scale, c.height * scale), Image.NEAREST).convert('P', palette=Image.ADAPTIVE))
    dur = [95] * (len(out) - n) + [90] * n
    dur[-1] = 600
    out[0].save(path, save_all=True, append_images=out[1:], duration=dur, loop=0, disposal=2)


sys.path.insert(0, HERE)
import mapping as M  # noqa: E402
CLS_OF = {}
for n, _lv, c, *_ in M.SETS:
    CLS_OF.setdefault(c, set()).add(n)

if __name__ == '__main__':
    main()
