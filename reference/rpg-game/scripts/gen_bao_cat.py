# Bao cát Võ Đường: giá gỗ, dây, bao vải buộc dây (pixel art 32×32, vẽ tay bằng mã)
from PIL import Image, ImageDraw
import sys
W = 32
im = Image.new('RGBA', (W, W), (0, 0, 0, 0))
d = ImageDraw.Draw(im)
wood, wood_d, rope = (122, 84, 48, 255), (86, 56, 30, 255), (196, 170, 120, 255)
# giá: cột + xà
d.rectangle([3, 3, 5, 30], fill=wood); d.line([5, 3, 5, 30], fill=wood_d)
d.rectangle([3, 2, 22, 4], fill=wood); d.line([3, 4, 22, 4], fill=wood_d)
d.rectangle([1, 29, 8, 31], fill=wood_d)
# dây treo
d.line([17, 5, 17, 9], fill=rope)
# bao: thân bo tròn, vải màu đỏ nâu, có bóng
body, shade, light = (168, 70, 52, 255), (120, 46, 36, 255), (206, 108, 82, 255)
d.rounded_rectangle([11, 9, 23, 29], radius=5, fill=body, outline=(70, 28, 22, 255))
d.rectangle([20, 12, 22, 27], fill=shade)
d.rectangle([13, 12, 14, 24], fill=light)
# đai buộc
for y in (13, 24):
    d.line([12, y, 22, y], fill=rope); d.line([12, y + 1, 22, y + 1], fill=(150, 126, 84, 255))
# miếng vá + đường khâu
d.rectangle([15, 17, 18, 20], fill=(190, 160, 110, 255))
for x in (15, 17):
    d.point((x, 16), fill=(70, 28, 22, 255)); d.point((x + 1, 21), fill=(70, 28, 22, 255))
for out in sys.argv[1:]:
    im.save(out)
