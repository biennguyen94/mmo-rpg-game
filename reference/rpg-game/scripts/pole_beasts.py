# Tứ Cực (DECISIONS "Tứ Cực: hình thần thú"): dựng hình 4 thần thú Hộ Cực từ ảnh gốc có giấy phép ở assets_src/pole_beasts/
# (nguồn, giấy phép: CREDITS.md mục "Thần thú Tứ Cực"). Mỗi hình 96×96 (vừa khung trận 96 px), phóng to theo bội số
# nguyên (pixel giữ sắc), nền trong suốt; ghi cả monsters/pole_<hướng>.png (màn trận) và npcs/pole_<hướng>.png (bản đồ).
# - Đông, Thanh Long: rồng xanh thân rắn trong "RPG Enemies: 11 Dragons" (Redshrike, CC-BY 3.0), giữ nguyên màu.
# - Nam, Chu Tước: khung bay cánh dựng của "Phoenix Reborn" (ChasersGaming, CC0), bỏ đường kẻ ô.
# - Tây, Bạch Hổ: "Snow Lion" (Tracy, CC-BY 3.0), bỏ nền đen, sơn thêm vằn hổ xám chàm lên thân.
# - Bắc, Huyền Vũ: "Snappa Kappa" (crisisworks, CC-BY 4.0), tô mai sang đen huyền ánh lam, da sang lục rêu sẫm.
# Dùng: python3 scripts/pole_beasts.py
import colorsys
import os
from PIL import Image

ROOT = os.path.join(os.path.dirname(__file__), '..')
SRC = os.path.join(ROOT, 'assets_src', 'pole_beasts')
OUT = os.path.join(ROOT, 'priv', 'static', 'assets')
SIZE = 96


def load(name):
    return Image.open(os.path.join(SRC, name)).convert('RGBA')


def fit(im):
    im = im.crop(im.getbbox())
    k = max(1, min(SIZE // im.width, SIZE // im.height))
    im = im.resize((im.width * k, im.height * k), Image.NEAREST)
    if im.width > SIZE or im.height > SIZE:
        im.thumbnail((SIZE, SIZE), Image.LANCZOS)
    out = Image.new('RGBA', (SIZE, SIZE), (0, 0, 0, 0))
    # đứng sát đáy khung (chân chạm đất), giữa theo chiều ngang
    out.paste(im, ((SIZE - im.width) // 2, SIZE - im.height - 2), im)
    return out


def clear_bg(im, test):
    """Xóa nền nối với mép ảnh (loang từ 4 góc) theo hàm test(màu)."""
    px = im.load()
    w, h = im.size
    seen = set()
    stack = [(x, y) for x in range(w) for y in (0, h - 1)] + [(x, y) for y in range(h) for x in (0, w - 1)]
    while stack:
        x, y = stack.pop()
        if (x, y) in seen or not (0 <= x < w and 0 <= y < h):
            continue
        seen.add((x, y))
        if not test(px[x, y]):
            continue
        px[x, y] = (0, 0, 0, 0)
        stack += [(x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)]
    return im


def recolor(im, fn):
    px = im.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = px[x, y]
            if a:
                px[x, y] = fn(r, g, b) + (a,)
    return im


def save(im, d):
    for kind in ('monsters', 'npcs'):
        im.save(os.path.join(OUT, kind, f'pole_{d}.png'))


# Đông: rồng xanh thân rắn (khung 300..428 × 150..260 của tấm 11 rồng)
save(fit(load('redshrike_dragons.png').crop((300, 150, 428, 260))), 'dong')

# Nam: phượng hoàng, hàng "FLY" khung 3 (ô 32 px), bỏ màu đường kẻ ô (64,64,64)
ph = load('chasersgaming_phoenix.png').crop((64, 0, 96, 32))
ph = recolor(ph, lambda r, g, b: (r, g, b))
px = ph.load()
for y in range(ph.height):
    for x in range(ph.width):
        if px[x, y][:3] == (64, 64, 64):
            px[x, y] = (0, 0, 0, 0)
save(fit(ph), 'nam')

# Tây: sư tử tuyết trắng → Bạch Hổ: bỏ nền đen, vằn xám chàm chéo trên thân sau (chỉ ô sáng, tránh bờm và mặt)
li = clear_bg(load('tracy_snow_lion.png'), lambda p: p[0] < 24 and p[1] < 24 and p[2] < 40)
lp = li.load()
for y in range(li.height):
    for x in range(li.width):
        r, g, b, a = lp[x, y]
        if not a or x < 36 or y > 62:
            continue
        # vằn: dải chéo hẹp, chỉ phủ lên lông sáng (giữ viền / bóng của hình gốc)
        if (x + y // 2) % 8 in (0, 1) and r + g + b > 330:
            lp[x, y] = (58, 62, 96, a)
save(fit(li), 'tay')


# Bắc: rùa gai → Huyền Vũ: mai cam nâu → đen huyền ánh lam, da lục → lục rêu sẫm, răng / gai trắng giữ nguyên
def huyen(r, g, b):
    h, l, s = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
    if s < 0.12 or l > 0.86:  # gai, răng trắng
        return (r, g, b)
    if 0.0 <= h < 0.14 or h > 0.92:  # mai (cam / đỏ / nâu)
        nr, ng, nb = colorsys.hls_to_rgb(0.62, max(0.16, l * 0.8), min(1, s * 0.75))
    else:  # da, chân (lục)
        nr, ng, nb = colorsys.hls_to_rgb(0.42, max(0.14, l * 0.9), min(1, s * 0.8))
    return (int(nr * 255), int(ng * 255), int(nb * 255))


def drop_specks(im, keep=12):
    """Bỏ các chấm rời (vùng điểm nối nhau nhỏ hơn `keep` điểm) của ảnh gốc."""
    px = im.load()
    w, h = im.size
    seen = set()
    for sy in range(h):
        for sx in range(w):
            if (sx, sy) in seen or not px[sx, sy][3]:
                continue
            comp, stack = [], [(sx, sy)]
            while stack:
                x, y = stack.pop()
                if (x, y) in seen or not (0 <= x < w and 0 <= y < h) or not px[x, y][3]:
                    continue
                seen.add((x, y))
                comp.append((x, y))
                stack += [(x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)]
            if len(comp) < keep:
                for q in comp:
                    px[q] = (0, 0, 0, 0)
    return im


save(fit(drop_specks(recolor(load('crisisworks_snappa_kappa.png'), huyen))), 'bac')
print('ok')
