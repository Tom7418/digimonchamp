"""임시 조그레스 케이지 그림(가로 2칸 육각)을 만든다 → web/assets/facilities/jogress-temp.png
원작에 없는 웹판 시설이라 원작 그림이 없다. Codex가 정식 그림을 그릴 때까지 쓰는 자리 표시용.
사용: python tools/make_jogress_cage.py
"""
import math
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

W, H = 416, 240
R = W / (2 * math.sqrt(3))
OUT = Path(__file__).resolve().parents[1] / 'web/assets/facilities/jogress-temp.png'


def hex_points(cx, cy, r):
    return [(cx + r * math.cos(math.radians(i * 60 - 30)), cy + r * math.sin(math.radians(i * 60 - 30))) for i in range(6)]


centers = [(math.sqrt(3) * R / 2, H / 2), (math.sqrt(3) * R * 1.5, H / 2)]
S = 4  # 4배로 그린 뒤 줄여 가장자리를 부드럽게
big = Image.new('RGBA', (W * S, H * S), (0, 0, 0, 0))
d = ImageDraw.Draw(big)
mask = Image.new('L', big.size, 0)
md = ImageDraw.Draw(mask)
for cx, cy in centers:
    md.polygon([(x * S, y * S) for x, y in hex_points(cx, cy, R - 1)], fill=255)
# 바닥: 짙은 보라 타일(마름모 격자)
floor = Image.new('RGBA', big.size, (58, 44, 92, 255))
fd = ImageDraw.Draw(floor)
step = 26 * S
for gx in range(-W * S, 2 * W * S, step):
    for gy in range(-H * S, 2 * H * S, step // 2):
        ox = gx + (step // 2 if (gy // (step // 2)) % 2 else 0)
        pts = [(ox, gy - step // 4), (ox + step // 2, gy), (ox, gy + step // 4), (ox - step // 2, gy)]
        shade = 70 + ((gx // step + gy // (step // 2)) % 2) * 10
        fd.polygon(pts, fill=(shade - 4, shade - 20, shade + 34, 255), outline=(40, 30, 66, 255))
big.paste(floor, (0, 0), mask)
# 테두리: 두 육각의 바깥 변만 (가운데 이음선은 바닥으로 다시 덮는다)
outline = Image.new('L', big.size, 0)
od = ImageDraw.Draw(outline)
for cx2, cy2 in centers:
    od.polygon([(x * S, y * S) for x, y in hex_points(cx2, cy2, R - 1)], outline=255, width=6 * S)
big.paste(Image.new('RGBA', big.size, (80, 200, 255, 255)), (0, 0), outline)
seam = Image.new('L', big.size, 0)
ImageDraw.Draw(seam).rectangle([(W / 2 - 9) * S, (H / 2 - R / 2 + 4) * S, (W / 2 + 9) * S, (H / 2 + R / 2 - 2) * S], fill=255)
big.paste(floor, (0, 0), seam)
# 뒤쪽 울타리: 위쪽 두 변(꼭짓점 4→5→0)
for cx2, cy2 in centers:
    p = hex_points(cx2, cy2, R - 4)
    for a, b in ((p[4], p[5]), (p[5], p[0])):
        for t in [i / 8 for i in range(9)]:
            x, y = a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t
            d.line([(x * S, y * S), (x * S, (y + 20) * S)], fill=(28, 22, 42, 255), width=3 * S)
        d.line([(a[0] * S, (a[1] + 3) * S), (b[0] * S, (b[1] + 3) * S)], fill=(36, 28, 54, 255), width=3 * S)
# 가운데 문양: 파랑·초록 두 고리가 겹친 조그레스 표시
cx, cy = W / 2 * S, (H / 2 + 10) * S
glow = Image.new('RGBA', big.size, (0, 0, 0, 0))
gd = ImageDraw.Draw(glow)
for dx, col in ((-30, (90, 170, 255, 255)), (30, (120, 230, 120, 255))):
    gd.ellipse([cx + dx * S - 46 * S, cy - 30 * S, cx + dx * S + 46 * S, cy + 30 * S], outline=col, width=7 * S)
big.alpha_composite(glow.filter(ImageFilter.GaussianBlur(3 * S)))
for dx, col in ((-30, (150, 205, 255, 255)), (30, (170, 245, 160, 255))):
    d.ellipse([cx + dx * S - 46 * S, cy - 30 * S, cx + dx * S + 46 * S, cy + 30 * S], outline=col, width=3 * S)
img = big.resize((W, H), Image.LANCZOS)
img.save(OUT)
img.save(OUT.with_suffix('.webp'), lossless=True)
print(OUT)
