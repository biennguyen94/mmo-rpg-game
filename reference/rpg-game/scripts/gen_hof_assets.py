# Đài Vinh Danh, Bảng Truy Nã (DECISIONS "Đài Vinh Danh", "Bảng Truy Nã"): tự vẽ cho game này (CC0).
# - npcs/plinth.png: bệ đá đặt tượng (32x32)
# - npcs/wanted.png: bảng gỗ dán tờ truy nã có đầu lâu (32x32)
# Chạy: python3 scripts/gen_hof_assets.py
import os
from PIL import Image, ImageDraw

OUT = os.path.join(os.path.dirname(__file__), '..', 'priv', 'static', 'assets', 'npcs')


def save(im, name):
    im.save(os.path.join(OUT, name + '.png'))


def plinth():
    im = Image.new('RGBA', (32, 32), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    # bóng dưới chân
    d.ellipse([3, 27, 28, 31], fill=(0, 0, 0, 70))
    # đế dưới
    d.rectangle([4, 23, 27, 28], fill=(112, 104, 98), outline=(54, 48, 46))
    d.line([5, 24, 26, 24], fill=(150, 142, 134))
    # thân bệ
    d.rectangle([7, 15, 24, 23], fill=(128, 120, 112), outline=(54, 48, 46))
    d.line([8, 16, 23, 16], fill=(166, 158, 148))
    # biển đồng khắc tên
    d.rectangle([10, 18, 21, 21], fill=(176, 132, 58), outline=(92, 64, 26))
    d.line([12, 19, 19, 19], fill=(232, 196, 106))
    # mặt trên
    d.rectangle([5, 12, 26, 15], fill=(140, 132, 124), outline=(54, 48, 46))
    d.line([6, 13, 25, 13], fill=(178, 170, 160))
    # rêu nhỏ
    for x, y in [(6, 27), (25, 22), (8, 22)]:
        d.point((x, y), fill=(92, 120, 70))
    return im


def wanted():
    im = Image.new('RGBA', (32, 32), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.ellipse([4, 27, 28, 31], fill=(0, 0, 0, 70))
    # hai cọc gỗ
    d.rectangle([6, 10, 8, 29], fill=(104, 70, 40), outline=(58, 36, 20))
    d.rectangle([23, 10, 25, 29], fill=(104, 70, 40), outline=(58, 36, 20))
    # tấm bảng
    d.rectangle([3, 4, 28, 21], fill=(138, 94, 54), outline=(58, 36, 20))
    for y in (9, 14, 19):
        d.line([4, y, 27, y], fill=(116, 78, 44))
    # mái nhỏ
    d.polygon([(1, 5), (16, 0), (30, 5)], fill=(150, 46, 36), outline=(70, 20, 16))
    # tờ truy nã (giấy cũ) có đầu lâu đỏ
    d.rectangle([9, 6, 22, 20], fill=(232, 214, 170), outline=(120, 96, 60))
    d.ellipse([12, 8, 19, 14], fill=(200, 52, 40))
    d.rectangle([13, 13, 18, 15], fill=(200, 52, 40))
    d.point((14, 11), fill=(232, 214, 170))
    d.point((17, 11), fill=(232, 214, 170))
    d.line([11, 17, 20, 17], fill=(90, 70, 40))
    d.line([12, 19, 19, 19], fill=(90, 70, 40))
    # đinh
    for x in (10, 21):
        d.point((x, 7), fill=(60, 60, 64))
    return im


if __name__ == '__main__':
    save(plinth(), 'plinth')
    save(wanted(), 'wanted')
    print('ok')
