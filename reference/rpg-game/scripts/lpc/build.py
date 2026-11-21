#!/usr/bin/env python3
"""Dựng hình nhân vật LPC cho game (DECISIONS "Hình nhân vật LPC"): đọc bảng gán scripts/lpc/mapping.py và kho
Universal LPC Spritesheet Character Generator (chỉ đọc dữ liệu: sheet_definitions, palette_definitions, spritesheets,
CREDITS.csv), đổi màu theo bảng màu, xuất mỗi mảnh thành tấm hình (các hoạt ảnh × 4 hướng) và:

  priv/static/assets/lpc/<mảnh>.<lớp>.png   tấm hình từng lớp của mảnh
  priv/static/assets/lpc/parts.json         cho trình duyệt: lớp (zPos, file, hoạt ảnh), bộ đặc trưng, NPC
  priv/game_data/lpc.json                   cho server (Engine.look): mảnh theo lớp nhân vật, bộ, vũ khí, khiên
  priv/static/assets/lpc/CREDITS.txt        ghi công tác giả từng file dùng tới (giấy phép LPC bắt buộc)

Chạy: python3 scripts/lpc/build.py <thư_mục_kho_LPC>   (kho clone sparse; script tự `git sparse-checkout add` các thư
mục ảnh cần). Xem scripts/lpc/README.md.
"""
import csv, json, os, subprocess, sys
from collections import defaultdict
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
sys.path.insert(0, HERE)
import mapping as M  # noqa: E402

REPO = sys.argv[1]
OUT = os.path.join(ROOT, 'priv', 'static', 'assets', 'lpc')
METAL_TO_CLOTH = {'gold': 'yellow', 'silver': 'white', 'iron': 'charcoal', 'steel': 'gray', 'copper': 'orange',
                  'bronze': 'tan', 'brass': 'yellow', 'ceramic': 'white'}
SIZE = {'oversize': 192}


def load_defs():
    defs = {}
    for dp, _, fs in os.walk(os.path.join(REPO, 'sheet_definitions')):
        for f in fs:
            if f.endswith('.json') and not f.startswith('meta'):
                try:
                    defs[f[:-5]] = json.load(open(os.path.join(dp, f)))
                except Exception:
                    pass
    return defs


def load_pals():
    pals = {}
    base = os.path.join(REPO, 'palette_definitions')
    for mat in os.listdir(base):
        p = os.path.join(base, mat)
        if not os.path.isdir(p):
            continue
        meta = json.load(open(os.path.join(p, f'meta_{mat}.json')))
        f = os.path.join(p, f'{mat}_ulpc.json')
        if not os.path.exists(f):
            f = next((os.path.join(p, x) for x in os.listdir(p) if x.endswith('.json') and not x.startswith('meta')), None)
        pals[mat] = (meta.get('base'), json.load(open(f)))
    return pals


DEFS = load_defs()
PALS = load_pals()


def hexrgb(s):
    return tuple(int(s[i:i + 2], 16) for i in (1, 3, 5))


def recolor(im, mat, base, target):
    if mat not in PALS or not target:
        return im
    b0, pal = PALS[mat]
    if target not in pal and mat == 'cloth':
        target = METAL_TO_CLOTH.get(target, target)
    src, dst = pal.get(base or b0), pal.get(target)
    if not src or not dst or src == dst:
        if target not in pal:
            ERRORS.append(f'màu {target} không có trong bảng {mat}')
        return im
    m = {hexrgb(a): hexrgb(b) for a, b in zip(src, dst)}
    px = im.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = px[x, y]
            if a and (r, g, b) in m:
                px[x, y] = m[(r, g, b)] + (a,)
    return im


def mat_of(d):
    rc = d.get('recolors') or {}
    if 'color_1' in rc:
        rc = rc['color_1']
    return rc.get('material'), rc.get('base')


def layer_path(lay, body):
    p = lay.get(body) or lay.get('male') or lay.get('female')
    return p if not p or p.endswith('/') else p + '/'


def used_dirs(parts):
    dirs = set()
    for (name, _c, _t), body in parts:
        for k, lay in DEFS[name].items():
            if k.startswith('layer_'):
                p = layer_path(lay, body)
                if p:
                    dirs.add('/spritesheets/' + p)
    return dirs


SRC_USED = set()


def img(path):
    f = os.path.join(REPO, 'spritesheets', path)
    if not os.path.exists(f):
        return None
    SRC_USED.add(path)
    return Image.open(f).convert('RGBA')


def build_part(name, color, tint, body):
    """Các lớp của mảnh: [(zPos, {hoạt ảnh: (ảnh, cỡ khung, số khung)})]."""
    d = DEFS[name]
    mat, base = mat_of(d)
    var = color.replace(' ', '_')
    tail = name.split('_')[-1]
    customs = {}
    lays = sorted((k, v) for k, v in d.items() if k.startswith('layer_'))
    for k, lay in lays:
        if lay.get('custom_animation'):
            customs.setdefault(lay['custom_animation'].rpartition('_')[0], []).append(k)
    out = []
    for k, lay in lays:
        p = layer_path(lay, body)
        if not p:
            continue
        anims = {}
        custom = lay.get('custom_animation')
        for anim, n in M.ANIMS:
            if custom:
                ca, _, cs = custom.rpartition('_')
                if ca != anim:
                    continue
                size = SIZE.get(cs) or int(cs)
                cands = [p + f'{var}.png', p + f'{tail}.png']
            else:
                if anim in customs:
                    continue  # hoạt ảnh này dùng khung lớn ở lớp riêng
                size = 64
                cands = [p + f'{anim}/{var}.png', p + f'{anim}/{tail}.png', p + f'{anim}.png']
            for c in cands:
                im = img(c)
                if im is None:
                    continue
                if c.endswith(f'/{anim}.png') and mat:
                    im = recolor(im, mat, base, color)
                if tint:
                    im = recolor(im, 'metal', None, tint)
                cols = min(n, im.width // size)
                rows = min(4, im.height // size)
                if cols and rows:
                    anims[anim] = (im.crop((0, 0, cols * size, rows * size)), size, cols)
                break
        if anims:
            out.append((lay['zPos'], anims))
    return out


PARTS = {}  # id → [(z, file, {anim: [y, size, n]})]
ERRORS = []


def part_id(item, body):
    name, color = item[0], item[1]
    tint = item[2] if len(item) > 2 else None
    d = DEFS.get(name)
    if d is None:
        raise SystemExit(f'không có định nghĩa {name}')
    # mảnh khác nhau theo thân (nam / nữ) thì ghi rõ
    split = any(k.startswith('layer_') and v.get('female') and v.get('female') != v.get('male') for k, v in d.items())
    pid = f'{name}.{color.replace(" ", "_")}' + (f'.{tint}' if tint else '') + ('.f' if split and body == 'female' else '')
    return pid, (name, color, tint), body


def ensure(item, body):
    pid, (name, color, tint), body = part_id(item, body)
    if pid in PARTS:
        return pid
    layers = build_part(name, color, tint, body)
    if not any('walk' in a for _, a in layers):
        ERRORS.append(f'mảnh {pid} ({body}) không có hoạt ảnh đi')
        PARTS[pid] = []
        return pid
    meta = []
    for i, (z, anims) in enumerate(layers):
        w = max(im.width for im, _, _ in anims.values())
        h = sum(im.height for im, _, _ in anims.values())
        sheet = Image.new('RGBA', (w, h))
        y, a = 0, {}
        for anim, (im, size, n) in anims.items():
            sheet.paste(im, (0, y))
            a[anim] = [y, size, n]
            y += im.height
        fn = f'{pid}.{i}.png'
        save_small(sheet, os.path.join(OUT, fn))
        meta.append({'z': z, 'f': fn, 'a': a})
    PARTS[pid] = meta
    return pid


def save_small(im, path):
    """PNG bảng màu khi ảnh ≤ 255 màu và trong suốt chỉ 0 / 255 (không mất điểm ảnh nào), không thì RGBA."""
    alphas = set(im.getchannel('A').getdata())
    cols = im.getcolors(256)
    if cols is not None and alphas <= {0, 255}:
        opaque = sorted({c[:3] for _, c in cols if c[3] == 255})
        if len(opaque) <= 255:
            idx = {c: i + 1 for i, c in enumerate(opaque)}
            p = Image.new('P', im.size, 0)
            p.putpalette([0, 0, 0] + [v for c in opaque for v in c])
            p.putdata([idx[(r, g, b)] if a == 255 else 0 for r, g, b, a in im.getdata()])
            p.save(path, optimize=True, transparency=0)
            return
    im.save(path, optimize=True)


def attack_of(item):
    name = item[0] if item else ''
    return next(a for pre, a in M.ATTACK if name.startswith(pre))


def all_requests():
    """(mảnh, thân) cần dựng — để sparse checkout trước."""
    req = []
    bodies = {c: v['body'] for c, v in M.CLASS.items()}
    for c, v in M.CLASS.items():
        b = v['body']
        req += [((x[0], x[1], None), b) for x in v['base'] + [v['hair']] + ([v['beard']] if v['beard'] else [])]
        u = v['under']
        req += [((x[0], x[1], None), b) for x in u['armor'] + [u['pants'], u['boots']]]
    for s in M.SETS:
        b = bodies[s[2]]
        for x in [s[3], *s[4], s[5], s[6], s[7], s[8]]:
            if x:
                req.append(((x[0], x[1], None), b))
    for x in list(M.WEAPONS.values()) + list(M.SHIELDS.values()):
        for b in ('male', 'female'):
            req.append(((x[0], x[1], None), b))
    for arm in M.BASIC_ARMOR.values():
        for x in arm:
            for b in ('male', 'female'):
                req.append(((x[0], x[1], None), b))
    for n in M.NPCS.values():
        for x in n['parts'] + ([n['weapon']] if n['weapon'] else []):
            req.append(((x[0], x[1], None), n['body']))
    return req


def main():
    os.makedirs(OUT, exist_ok=True)
    for f in os.listdir(OUT):
        if f.endswith('.png'):
            os.remove(os.path.join(OUT, f))
    dirs = sorted(used_dirs(all_requests()))
    subprocess.run(['git', '-C', REPO, 'sparse-checkout', 'add', '--no-cone'] + dirs, check=True)

    bodies = {c: v['body'] for c, v in M.CLASS.items()}
    tag = lambda b: 'f' if b == 'female' else 'm'
    classes = {}
    for c, v in M.CLASS.items():
        b = v['body']
        u = v['under']
        classes[c] = {
            'body': tag(b),
            'base': [ensure(x, b) for x in v['base']],
            'hair': ensure(v['hair'], b),
            'beard': v['beard'] and ensure(v['beard'], b),
            'under': {'armor': [ensure(x, b) for x in u['armor']], 'pants': ensure(u['pants'], b), 'boots': ensure(u['boots'], b)},
        }
    sets = {}
    for name, _lv, cls, helm, armor, pants, gloves, boots, cloak in M.SETS:
        b = bodies[cls]
        s = {'body': tag(b)}
        if helm:
            s['helm'] = ensure(helm, b)
            s['open'] = helm[0].startswith(M.OPEN_HATS)
        s['armor'] = [ensure(x, b) for x in armor]
        for k, x in (('pants', pants), ('gloves', gloves), ('boots', boots), ('cloak', cloak)):
            if x:
                s[k] = ensure(x, b)
        sets[name] = s
    weapons = {k: {'m': ensure(x, 'male'), 'f': ensure(x, 'female'), 'attack': attack_of(x)} for k, x in M.WEAPONS.items()}
    shields = {k: {'m': ensure(x, 'male'), 'f': ensure(x, 'female')} for k, x in M.SHIELDS.items()}
    basic = {k: {'m': [ensure(x, 'male') for x in a], 'f': [ensure(x, 'female') for x in a]} for k, a in M.BASIC_ARMOR.items()}
    npcs = {}
    for k, n in M.NPCS.items():
        npcs[k] = {'parts': [ensure(x, n['body']) for x in n['parts']],
                   'weapon': n['weapon'] and ensure(n['weapon'], n['body']), 'attack': n['attack']}
    signature = {}
    for c, (sname, w, sh) in M.SIGNATURE.items():
        s, cl = sets[sname], classes[c]
        hair = None if s.get('helm') and not s.get('open') else cl['hair']
        bt = cl['body']
        signature[c] = {'cls': c, 'body': bt, 'base': cl['base'], 'hair': hair, 'beard': cl['beard'], 'helm': s.get('helm'),
                        'armor': s['armor'], 'pants': s.get('pants'), 'gloves': s.get('gloves'), 'boots': s.get('boots'),
                        'cloak': s.get('cloak'), 'weapon': w and weapons[w][bt], 'shield': sh and shields[sh][bt],
                        'attack': (w and weapons[w]['attack']) or 'slash'}

    if ERRORS:
        raise SystemExit('\n'.join(sorted(set(ERRORS))))
    doc = ('DECISIONS "Hình nhân vật LPC": ngoại hình theo đồ đang mặc (Engine.look). classes: thân (m / f), base (thân, '
           'đầu, tai), tóc, râu, under (đồ lót khi ô trống); sets.<tên bộ>: helm (open: mũ không che tóc), armor (danh sách: '
           'giáp + vai giáp), pants, gloves, boots, cloak; weapons / shields theo mã món: mảnh theo thân m / f, attack: kiểu '
           'ra đòn; basic_armor: giáp cửa hàng cũ. Mảnh = file trong priv/static/assets/lpc (parts.json). Sinh bằng '
           'scripts/lpc/build.py từ scripts/lpc/mapping.py, không sửa tay.')
    server = {'_doc': doc, 'sourceType': 'DESIGN', 'version': 1, 'verified': False, 'classes': classes, 'sets': sets,
              'weapons': weapons, 'shields': shields, 'basic_armor': basic}
    with open(os.path.join(ROOT, 'priv', 'game_data', 'lpc.json'), 'w', encoding='utf-8') as f:
        json.dump({'LPC': server}, f, ensure_ascii=False, indent=1)
        f.write('\n')
    with open(os.path.join(OUT, 'parts.json'), 'w', encoding='utf-8') as f:
        json.dump({'parts': PARTS, 'signature': signature, 'npcs': npcs}, f, ensure_ascii=False, separators=(',', ':'))

    # ghi công: tác giả / giấy phép / nguồn theo từng file dùng tới (CREDITS.csv của kho LPC)
    credits = {}
    with open(os.path.join(REPO, 'CREDITS.csv'), newline='', encoding='utf-8') as f:
        for row in csv.DictReader(f):
            credits[row['filename'].strip()] = row
    by_dir = defaultdict(list)
    for k, v in sorted(credits.items()):
        dd = os.path.dirname(k)
        while dd:
            by_dir[dd].append((k, v))
            dd = os.path.dirname(dd)
    groups = defaultdict(set)
    for p in sorted(SRC_USED):
        row = credits.get(p)
        # CREDITS.csv ghi theo tấm gốc (vd ".../walk.png"), file biến thể màu cùng thư mục; không có thì lấy dòng đầu
        # cùng thư mục, rồi thư mục cha (vd "attack_slash/longsword.png" ↔ "attack_slash/walk.png")
        d = os.path.dirname(p)
        while row is None and d.count("/") >= 2:
            row = credits.get(d + '.png') or next((v for k, v in by_dir.get(d, [])), None)
            d = os.path.dirname(d)
        key = (row['authors'].strip(), row['licenses'].strip(), row['urls'].strip()) if row else ('(không rõ)', '', '')
        groups[key].add(p.split('/')[0] + '/' + p.split('/')[1] if '/' in p else p)
    with open(os.path.join(OUT, 'CREDITS.txt'), 'w', encoding='utf-8') as f:
        f.write('Hình nhân vật: Universal LPC Spritesheet Character Generator — https://github.com/LiberatedPixelCup/'
                'Universal-LPC-Spritesheet-Character-Generator (đã đổi màu, cắt hoạt ảnh). Tác giả theo từng nhóm file:\n\n')
        for (authors, lic, urls), items in sorted(groups.items()):
            f.write(f'- {", ".join(sorted(items))}: {authors} — {lic}' + (f' — {urls}' if urls else '') + '\n')
    size = sum(os.path.getsize(os.path.join(OUT, x)) for x in os.listdir(OUT))
    print(f'{len(PARTS)} mảnh, {len([x for x in os.listdir(OUT) if x.endswith(".png")])} tấm, {size // 1024} KB; '
          f'{len(sets)} bộ, {len(weapons)} vũ khí, {len(shields)} khiên, {len(npcs)} NPC; {len(SRC_USED)} file nguồn')


if __name__ == '__main__':
    main()
