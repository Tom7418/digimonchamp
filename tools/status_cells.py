"""추가 디지몬의 상태 칸(전기·불에 맞은 깜빡임)을 원작 디지몬과 같은 방식으로 다시 만든다.

원작 216종 시트를 비교해 정한 규칙 (Claude, 2026-12-08):
- 동작 26 'zapped' = [빨강, 평소, 빨강, 검정], 동작 27 = [검정]. 네 칸은 모두 같은 자세다.
- 빨강 칸: 평소 칸의 색을 밝기에 따라 원작 빨강 8단계로 바꾼다(원작 216종에서 밝기 구간마다 가장 많이 쓰인 색).
- 검정 칸: 보이는 픽셀을 모두 (32,32,32)로 칠하고, 작은 흰 점(눈 하이라이트)만 (255,255,230)으로 남긴다.
- 동작 38 'jumpHit'은 원작에서 평소 색의 전용 자세다. 추가 디지몬에 그 자세가 없으면 평소 색의 맞는 자세를 쓴다
  (예전 반투명 흰 칸 대신). 전용 자세 그림은 Codex(PixelLab) 몫.

사용: python tools/status_cells.py   (web/assets와 web/assets/hd의 추가 디지몬 시트를 고쳐 쓴다)
"""
import re
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
RED = [(56, (90, 0, 24)), (76, (139, 41, 0)), (100, (156, 41, 0)), (136, (189, 57, 0)),
       (168, (222, 106, 0)), (196, (255, 131, 0)), (224, (255, 172, 41)), (999, (255, 255, 106))]
BLACK, EYE = (32, 32, 32), (255, 255, 230)

# 종마다 (바탕 자세, 빨강 칸, 검정 칸, 공중 피격 칸 또는 None). 추추몬 계열 표를 쓰는 종은 3 → 10·11, 12
LINE = (3, 10, 11, 12)
CELLS = {'x001_xvmon': (6, 40, (41, 42), None)}  # 엑스브이몬: 깜빡임 넷째 칸 41·동작 27 칸 42가 검정


def lum(r, g, b):
    return 0.299 * r + 0.587 * g + 0.114 * b


def red(px):
    r, g, b, a = px
    if not a:
        return px
    L = lum(r, g, b)
    return next(c for t, c in RED if L < t) + (a,)


def eye_mask(cell, scale):
    """밝은 흰 점 가운데 작은 덩어리(눈 하이라이트)만 고른다."""
    w, h = cell.size
    px = cell.load()
    bright = {(x, y) for y in range(h) for x in range(w)
              if px[x, y][3] > 200 and lum(*px[x, y][:3]) > 230}
    keep, seen, blobs = set(), set(), []
    for p in bright:
        if p in seen:
            continue
        stack, blob = [p], []
        seen.add(p)
        while stack:
            x, y = stack.pop()
            blob.append((x, y))
            for q in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                if q in bright and q not in seen:
                    seen.add(q)
                    stack.append(q)
        if len(blob) <= 6 * scale * scale:
            blobs.append(blob)
    # 원작은 눈만 남는다: 몸 위쪽 40% 안의 덩어리 가운데 얼굴 쪽(왼쪽을 봄) 2개까지
    opaque = [(x, y) for y in range(h) for x in range(w) if px[x, y][3] > 0]
    if not opaque:
        return keep
    top = min(y for _, y in opaque)
    bottom = max(y for _, y in opaque)
    limit = top + (bottom - top) * 0.4
    head = [b for b in blobs if min(y for _, y in b) <= limit]
    for b in sorted(head, key=lambda b: min(x for x, _ in b))[:2]:
        keep.update(b)
    return keep


def remake(sheet_path, w, h, cells, scale):
    base, red_at, black_at, jump_at = cells
    sheet = Image.open(sheet_path).convert('RGBA')
    W, H = w * scale, h * scale
    src = sheet.crop((base * W, 0, base * W + W, H))
    r = Image.new('RGBA', (W, H))
    r.putdata([red(p) for p in src.getdata()])
    eyes = eye_mask(src, scale)
    k = Image.new('RGBA', (W, H))
    kp, sp = k.load(), src.load()
    for y in range(H):
        for x in range(W):
            a = sp[x, y][3]
            if a:
                kp[x, y] = (EYE if (x, y) in eyes else BLACK) + (a,)
    blacks = black_at if isinstance(black_at, tuple) else (black_at,)
    for at, im in ((red_at, r), *((b, k) for b in blacks), (jump_at, src)):
        if at is None:
            continue
        sheet.paste(Image.new('RGBA', (W, H)), (at * W, 0))
        sheet.paste(im, (at * W, 0))
    sheet.save(sheet_path)


def main():
    js = (ROOT / 'web/assets/added-sprites.js').read_text(encoding='utf-8')
    metas = re.findall(r"id: '(x\d+_\w+)', width: (\d+), height: (\d+)", js)
    hd = (ROOT / 'web/assets/hd/hd-sprites.js').read_text(encoding='utf-8')
    for sid, w, h in metas:
        cells = CELLS.get(sid, LINE)
        remake(ROOT / f'web/assets/{sid}.png', int(w), int(h), cells, 1)
        m = re.search(rf"HD_SPRITES(?:\.{sid}|\['{sid}'\])\s*=\s*(\d+)", hd)
        if m:
            remake(ROOT / f'web/assets/hd/{sid}.png', int(w), int(h), cells, int(m.group(1)))
        print(sid, cells, 'HD' if m else '')


if __name__ == '__main__':
    sys.exit(main())
