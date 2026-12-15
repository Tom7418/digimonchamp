"""웹판 시설의 바닥 지형(못 가는 곳)을 만든다 — 원본 .atr/.col이 없는 시설용.

원본 시설은 tools/extract_farm_terrain.py가 원본 ATR·COL에서 web/assets/facilities/terrain.js를 만든다.
이 도구는 같은 형식(window.FARM_TERRAIN[kind] = { w, h, runs, depth })으로 웹판 시설 값을 더한다.
  - runs: bit0 벽(못 감), bit1 물. 그림 바깥(투명)과 tools/web-cage-terrain.json의 도형은 벽.
  - depth: 원본 COL과 같은 규칙 — 벽 0, 벽(또는 판 가장자리)에 붙은 칸 1, 한 칸씩 멀어질수록 2·3·4…(8방향 거리).
    원본 32개 시설의 COL을 이 규칙으로 다시 계산하면 모두 같다(2026-12-16 확인). 걷기·똥 자리는 깊이 2 이상(web/cage-editor.js).
  - 웹판: 장애물에 막혀 따로 떨어진 작은 걷기 영역(섬)은 깊이 1로 낮춰 디지몬이 갇히지 않게 한다.
사용: python tools/make_web_cage_terrain.py  → web/assets/facilities/terrain-web.js, docs/web-cage-terrain-preview/<kind>.png
"""
import json
from collections import deque
from itertools import groupby
from pathlib import Path

from PIL import Image, ImageDraw

PROJECT = Path(__file__).resolve().parents[1]
SPEC = PROJECT / 'tools/web-cage-terrain.json'
OUT = PROJECT / 'web/assets/facilities/terrain-web.js'
PREVIEW = PROJECT / 'docs/web-cage-terrain-preview'


def encode(cells):
    runs = []
    for value, group in groupby(cells):
        runs.extend([value, sum(1 for _ in group)])
    return runs


def inside(shape, x, y):
    if 'ellipse' in shape:
        cx, cy, rx, ry = shape['ellipse']
        return ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1
    x0, y0, x1, y1 = shape['rect']
    return x0 <= x <= x1 and y0 <= y <= y1


def build(kind, spec):
    image = Image.open(PROJECT / spec['image']).convert('RGBA')
    width, height = image.size
    w, h = spec['grid']
    alpha = image.getchannel('A')
    cells = []
    for v in range(h):
        for u in range(w):
            # 칸 안 3×3 점: 그림 바깥은 절반 넘게, 도형은 3점 이상 걸리면 그 값
            samples = [((u + (i + .5) / 3) * width / w, (v + (j + .5) / 3) * height / h) for i in range(3) for j in range(3)]
            outside = sum(alpha.getpixel((min(width - 1, int(x)), min(height - 1, int(y)))) < 128 for x, y in samples)
            bits = 1 if outside > 4 else 0
            for shape in spec['shapes']:
                if sum(inside(shape, x, y) for x, y in samples) >= 3:  # 작은 바위도 놓치지 않게 3/9만 걸쳐도
                    bits |= shape['bits']
            cells.append(bits)
    depth = [None] * (w * h)
    queue = deque()
    for i, bits in enumerate(cells):
        if bits & 1:
            depth[i] = 0
            queue.append(i)
    while queue:
        i = queue.popleft()
        x, y = i % w, i // w
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                X, Y = x + dx, y + dy
                if 0 <= X < w and 0 <= Y < h and depth[Y * w + X] is None:
                    depth[Y * w + X] = depth[i] + 1
                    queue.append(Y * w + X)
    depth = [min(7, d if d is not None else 99, min(i % w, i // w, w - 1 - i % w, h - 1 - i // w) + 1) for i, d in enumerate(depth)]
    # 걸을 수 있는 곳(깊이 2 이상)이 장애물에 막혀 따로 떨어진 작은 섬은 깊이 1로 낮춘다(들어가면 갇히므로). 가장 큰 영역만 남긴다
    walk = [d >= 2 for d in depth]
    label = [None] * (w * h)
    groups = []
    for start in range(w * h):
        if walk[start] and label[start] is None:
            stack, members = [start], []
            label[start] = len(groups)
            while stack:
                i = stack.pop()
                members.append(i)
                x, y = i % w, i // w
                for dx in (-1, 0, 1):
                    for dy in (-1, 0, 1):
                        X, Y = x + dx, y + dy
                        if 0 <= X < w and 0 <= Y < h and walk[Y * w + X] and label[Y * w + X] is None:
                            label[Y * w + X] = len(groups)
                            stack.append(Y * w + X)
            groups.append(members)
    if groups:
        main = max(groups, key=len)
        for members in groups:
            if members is not main:
                for i in members:
                    depth[i] = 1
    # 미리보기: 빨강 = 벽(못 감), 파랑 = 물, 주황 = 깊이 1(벽에 붙어 들어가지 않음), 그 밖 = 걸을 수 있음
    over = Image.new('RGBA', image.size)
    draw = ImageDraw.Draw(over)
    for i, bits in enumerate(cells):
        u, v = i % w, i // w
        box = [u * width / w, v * height / h, (u + 1) * width / w - 1, (v + 1) * height / h - 1]
        color = (40, 90, 255, 130) if bits & 2 and bits & 1 else (220, 30, 30, 120) if bits & 1 else (255, 150, 0, 90) if depth[i] < 2 else None
        if color:
            draw.rectangle(box, fill=color)
    PREVIEW.mkdir(parents=True, exist_ok=True)
    Image.alpha_composite(image, over).save(PREVIEW / f'{kind}.png')
    return {'w': w, 'h': h, 'runs': encode(cells), 'depth': encode(depth)}


def main():
    spec = json.loads(SPEC.read_text(encoding='utf-8'))
    out = {kind: build(kind, value) for kind, value in spec.items() if not kind.startswith('_')}
    OUT.write_text("'use strict';\n// tools/make_web_cage_terrain.py가 tools/web-cage-terrain.json에서 만든다. 웹판 시설(원본 지형 자료 없음)의 못 가는 곳.\n"
                   "// 형식은 terrain.js와 같다: runs bit0 벽·bit1 물, depth 벽 0·붙은 칸 1·안쪽 2~(8방향 거리, 원본 COL 규칙).\n"
                   f"window.FARM_TERRAIN = Object.assign(window.FARM_TERRAIN || {{}}, {json.dumps(out, separators=(',', ':'))});\n", encoding='utf-8')
    print('wrote', OUT.relative_to(PROJECT), ', '.join(out))


if __name__ == '__main__':
    main()
