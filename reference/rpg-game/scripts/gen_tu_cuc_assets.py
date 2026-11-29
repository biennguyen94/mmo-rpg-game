# Tứ Cực (DECISIONS "Tứ Cực: canh cực"): hình pixel 32×32 vẽ tay bằng mã (không lấy hình ngoài).
# - npcs/bia_da.png: Bia Ghi Danh (bia đá có mái, chữ khắc)
# - items/cuc_an.png: Cực Ấn cũ (con dấu ngọc bích, núm rồng tròn); items/cuc_an_<hướng>.png: Cực Ấn từng cực
# - items/phan_than_phu.png: Phân Thân Phù (lá bùa giấy vàng, chữ đỏ)
# - items/an_*.png: Ấn Tứ Tượng (con dấu bốn màu: xanh lục, đỏ, trắng, đen huyền) và Ấn Tứ Tượng (bốn màu)
# Dùng: python3 scripts/gen_tu_cuc_assets.py
import os
from PIL import Image, ImageDraw

A = os.path.join(os.path.dirname(__file__), '..', 'priv', 'static', 'assets')
W = 32


def new():
    im = Image.new('RGBA', (W, W), (0, 0, 0, 0))
    return im, ImageDraw.Draw(im)


def save(im, rel):
    im.save(os.path.join(A, rel + '.png'))


# ---------- bia đá ----------
im, d = new()
stone, dark, light, moss = (128, 128, 136, 255), (82, 82, 92, 255), (170, 170, 178, 255), (88, 120, 70, 255)
d.rectangle([4, 27, 27, 30], fill=dark)                      # bệ
d.rectangle([6, 25, 25, 27], fill=stone)
d.rectangle([8, 7, 23, 25], fill=stone, outline=dark)        # thân bia
d.rectangle([9, 8, 10, 24], fill=light)
d.polygon([(5, 8), (16, 2), (26, 8)], fill=(110, 60, 40, 255), outline=(70, 36, 24, 255))  # mái
d.line([5, 8, 26, 8], fill=(70, 36, 24, 255))
for y in range(11, 23, 3):                                    # chữ khắc
    d.line([12, y, 19, y], fill=dark)
    d.point((21, y), fill=dark)
d.point((8, 24), fill=moss); d.point((23, 23), fill=moss); d.point((24, 25), fill=moss)
save(im, 'npcs/bia_da')


def seal(rel, body, edge, knob):
    im, d = new()
    d.rectangle([7, 18, 24, 28], fill=body, outline=edge)        # thân ấn
    d.rectangle([8, 19, 10, 27], fill=tuple(min(255, c + 50) for c in body[:3]) + (255,))
    d.rectangle([7, 27, 24, 29], fill=edge)
    d.ellipse([10, 6, 21, 18], fill=knob, outline=edge)          # núm tròn
    d.arc([12, 8, 19, 15], 200, 340, fill=(255, 255, 255, 200))
    d.line([15, 17, 16, 17], fill=edge)
    for x in (12, 15, 18, 21):                                    # vân khắc
        d.point((x, 23), fill=edge)
    save(im, rel)


seal('items/cuc_an', (80, 170, 120, 255), (30, 80, 50, 255), (120, 210, 150, 255))
# Cực Ấn riêng từng cực (DECISIONS "Tứ Cực: Cực Ấn riêng từng cực"): màu thần thú của cực, núm vàng nhạt
seal('items/cuc_an_dong', (70, 180, 120, 255), (20, 80, 50, 255), (230, 220, 140, 255))
seal('items/cuc_an_nam', (210, 80, 50, 255), (110, 30, 15, 255), (240, 215, 120, 255))
seal('items/cuc_an_tay', (225, 225, 230, 255), (110, 110, 125, 255), (240, 205, 110, 255))
seal('items/cuc_an_bac', (55, 70, 110, 255), (15, 20, 40, 255), (220, 200, 120, 255))
seal('items/an_thanh_long', (60, 160, 110, 255), (20, 70, 50, 255), (90, 200, 160, 255))
seal('items/an_chu_tuoc', (200, 60, 40, 255), (100, 20, 10, 255), (250, 140, 60, 255))
seal('items/an_bach_ho', (220, 220, 225, 255), (110, 110, 120, 255), (250, 250, 250, 255))
seal('items/an_huyen_vu', (40, 50, 80, 255), (10, 15, 30, 255), (70, 90, 140, 255))

# Ấn Tứ Tượng: thân chia bốn màu
im, d = new()
cols = [(60, 160, 110, 255), (200, 60, 40, 255), (220, 220, 225, 255), (40, 50, 80, 255)]
for i, c in enumerate(cols):
    d.rectangle([7 + i * 4 + (1 if i else 0), 18, 7 + i * 4 + 4 + (1 if i == 3 else 0), 28], fill=c)
d.rectangle([7, 18, 24, 28], outline=(90, 70, 20, 255))
d.rectangle([7, 27, 24, 29], fill=(150, 110, 30, 255))
d.ellipse([10, 6, 21, 18], fill=(240, 200, 80, 255), outline=(120, 90, 20, 255))
d.arc([12, 8, 19, 15], 200, 340, fill=(255, 255, 255, 220))
save(im, 'items/an_tu_tuong')

# ---------- Phân Thân Phù ----------
im, d = new()
paper, pedge, ink = (238, 206, 92, 255), (170, 130, 40, 255), (190, 30, 30, 255)
d.rectangle([10, 3, 21, 29], fill=paper, outline=pedge)
d.rectangle([11, 4, 12, 28], fill=(250, 228, 140, 255))
d.rectangle([12, 6, 19, 8], fill=ink)                         # nét bùa
d.line([15, 9, 15, 24], fill=ink, width=2)
d.line([12, 13, 19, 13], fill=ink)
d.line([12, 17, 19, 19], fill=ink)
d.ellipse([12, 21, 19, 27], outline=ink)
d.point((15, 24), fill=ink)
# người nhỏ bóng mờ cạnh bùa (phân thân)
shadow = (120, 140, 200, 150)
d.ellipse([3, 8, 7, 12], fill=shadow); d.rectangle([4, 12, 6, 20], fill=shadow)
d.ellipse([24, 8, 28, 12], fill=shadow); d.rectangle([25, 12, 27, 20], fill=shadow)
save(im, 'items/phan_than_phu')
print('ok')
