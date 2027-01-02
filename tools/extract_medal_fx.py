"""타이틀 메달 획득 연출 부품을 원본 battle_result 그림에서 뽑는다 (web/assets/day-result/medal-fx.*).

사용법 (Windows PowerShell):
    python tools/extract_medal_fx.py "C:\\Users\\TEST OS\\OneDrive\\Desktop\\root"

원본 근거
- result_sub_titleget.nxr: 메달 획득 아래 화면 장면. 노드 이름·위치를 그대로 읽는다
  (title_name 128,32 / medal 120,52 / title_medal_get 56,88 / 테이머 랭크 0,90 / 랭크 숫자 87,93 /
  number_brake 96,101 / 바 28번 y113 32칸 간격 / 메달 칸 29번 y115 40칸 간격 / 금색 창 0~8번).
- result_sub_rankup_scene.nxr: 랭크 업 장면 (랭크 이름 40,18 / '(으)로 랭크 업!' 64,48 / 글 30,77).
- result_obj_main.nanr: 시퀀스 → 셀 (24 테이머 랭크=41, 25 숫자=42~51, 26 숫자 깨짐=52~54 각 7틱,
  28 바=63, 29 메달 칸=64, 30 '타이틀 메달을 획득!'=65, 18 랭크 이름=18~26, 17 '(으)로 랭크 업!'=17).
- result_medal_eff.nanr: 0 터짐(셀 0~6, 3·3·3·2·2·2·2틱), 1 빛 구슬 반복(셀 7 5틱·셀 8 2틱).
- result_medallight.nanr: 0 반짝임(셀 0~6, 각 2틱).
- result_win_palette: 이겼을 때 아래 화면 회로 배경.
움직임 경로·속도·장면 전환 순서는 웹판 재구성이다(docs/design.md '타이틀 메달 획득 연출').
"""
import colorsys
import contextlib
import hashlib
import io
import json
import re
import struct
import sys
from pathlib import Path

import extract_title as art

REPO = Path(__file__).resolve().parents[1]
ROOT = Path(sys.argv[1]) if len(sys.argv) > 1 else REPO.parent
SRC = ROOT / 'battle_result'
OUT = REPO / 'web/assets/day-result'
hashes = {}


def sha(p):
    hashes[f'battle_result/{p.name}'] = hashlib.sha256(p.read_bytes()).hexdigest()
    return p.read_bytes()


def grab(stem, idx, gfx, box=None):
    """셀 하나를 (w, h, rgba, left, top)로. box를 주면 원점 기준 같은 틀."""
    base = SRC / stem
    for ext in ['.ncer', gfx, '.nclr', '.nanr']:
        if base.with_suffix(ext).exists():
            sha(base.with_suffix(ext))
    cap = []
    write = art.png
    art.png = lambda p, w, h, b: cap.append((w, h, bytes(b)))
    try:
        with contextlib.redirect_stdout(io.StringIO()):
            art.cells(base, {idx: 'x'}, gfx=gfx, box=box)
    finally:
        art.png = write
    w, h, b = cap[0]
    return w, h, b, (box[0] if box else 0), (box[1] if box else 0)


def nodes(name):
    b = sha(SRC / name)
    out = {}
    for m in re.finditer(rb'[a-z_][a-z0-9_]{2,}', b):
        p = (m.end() + 3) // 4 * 4
        if p + 36 > len(b):
            continue
        res, seq, x, y, z, rot, sx, sy, parent = struct.unpack_from('<II6fi', b, p)
        if parent == -1:
            out.setdefault(m.group().decode(), []).append({'seq': seq, 'x': x, 'y': y, 'z': z, 'sx': sx, 'sy': sy, 'res': res})
    return out


def blit(dst, dw, dh, src, sw, sh, ox, oy, sx=1, sy=1):
    for y in range(sh * sy):
        for x in range(sw * sx):
            k = ((y // sy) * sw + x // sx) * 4
            if not src[k + 3]:
                continue
            X, Y = ox + x, oy + y
            if 0 <= X < dw and 0 <= Y < dh:
                i = (Y * dw + X) * 4
                dst[i:i + 4] = src[k:k + 4]


def screen(scene_nodes):
    """회로 배경 + 금색 창(시퀀스 0~8, z 큰 것부터)."""
    cap = []
    write = art.png
    art.png = lambda p, w, h, b: cap.append((w, h, bytearray(b)))
    try:
        with contextlib.redirect_stdout(io.StringIO()):
            art.screen(SRC / 'result_win_palette', 'x')
    finally:
        art.png = write
    for ext in ['.ncgr', '.nclr', '.nscr']:
        sha((SRC / 'result_win_palette').with_suffix(ext))
    w, h, buf = cap[0]
    # 눈이 편하게 회로 색만 낮춘다: 채도 72%, 밝기 10~40% (배틀 결과 화면과 같음, 형규 지정 2027-01-02). 금색 창은 원본 그대로
    for i in range(0, len(buf), 4):
        hue, sat, val = colorsys.rgb_to_hsv(*[x / 255 for x in buf[i:i + 3]])
        buf[i:i + 3] = bytes(round(x * 255) for x in colorsys.hsv_to_rgb(hue, sat * .72, .10 + val * .30))
    frame = sorted((n for v in scene_nodes.values() for n in v if n['res'] == 0 and n['seq'] <= 8), key=lambda n: -n['z'])
    for n in frame:
        cw, ch, b, _, _ = grab('result_obj_main', n['seq'], '.ncbr')  # 시퀀스 0~8 = 셀 0~8
        blit(buf, w, h, b, cw, ch, int(n['x']), int(n['y']), int(n['sx']), int(n['sy']))
    return w, h, buf


get = nodes('result_sub_titleget.nxr')
w, h, buf = screen({})  # 창 없이 회로 배경만: 위 화면 WIN 뒤에 깐다
art.png(OUT / 'result-win-bg.png', w, h, buf)
rank = nodes('result_sub_rankup_scene.nxr')
w, h, buf = screen(get)
art.png(OUT / 'medal-screen.png', w, h, buf)
w, h, buf = screen(rank)
art.png(OUT / 'rankup-screen.png', w, h, buf)

# 움직이는 부품을 한 장(atlas)에 모은다. [이름, 원본 이름, 셀, 그림 파일 종류, 원점 틀]
pieces = [('rank-label', 'result_obj_main', 41, '.ncbr', None), ('bar', 'result_obj_main', 63, '.ncbr', None),
          ('case', 'result_obj_main', 64, '.ncbr', None), ('medal-get', 'result_obj_main', 65, '.ncbr', None),
          ('rank-up', 'result_obj_main', 17, '.ncbr', None)]
pieces += [(f'rank-{n}', 'result_obj_main', 41 + n, '.ncbr', None) for n in range(1, 11)]
pieces += [(f'rank-name-{n + 2}', 'result_obj_main', 18 + n, '.ncbr', None) for n in range(9)]
pieces += [(f'break-{n}', 'result_obj_main', 52 + n, '.ncbr', (-20, -16, 42, 34)) for n in range(3)]
pieces += [(f'burst-{n}', 'result_medal_eff', n, '.ncbr', (-24, -24, 48, 48)) for n in range(7)]
pieces += [(f'orb-{n}', 'result_medal_eff', 7 + n, '.ncbr', (-16, -16, 32, 32)) for n in range(2)]
pieces += [(f'spark-{n}', 'result_medallight', n, '.ncbr', (-8, -8, 16, 16)) for n in range(7)]
grabbed = [(name, *grab(stem, idx, gfx, box)) for name, stem, idx, gfx, box in pieces]
AW = 256
x = y = row = 0
frames = {}
for name, cw, ch, b, left, top in grabbed:
    if x + cw > AW:
        x, y, row = 0, y + row + 1, 0
    frames[name] = [x, y, cw, ch, left, top]
    x += cw + 1
    row = max(row, ch)
AH = y + row
atlas = bytearray(AW * AH * 4)
for name, cw, ch, b, left, top in grabbed:
    fx, fy = frames[name][:2]
    blit(atlas, AW, AH, b, cw, ch, fx, fy)
art.png(OUT / 'medal-fx.png', AW, AH, atlas)

pos = lambda n: [int(n['x']), int(n['y'])]
layout = {
    'titleName': pos(get['title_name'][0]), 'medal': pos(get['medal'][0]), 'medalGet': pos(get['title_medal_get'][0]),
    'rankLabel': pos(next(n for n in get['unnamed0009'])), 'rankNum': pos(get['tamer_rank_num'][0]),
    'numberBreak': pos(get['number_brake'][0]), 'barY': int(get['bar_start'][0]['y']), 'caseY': int(get['case_start'][0]['y']),
    'caseStep': 40, 'barStep': 32, 'rankName': pos(rank['tamer_rank'][0]), 'rankUp': pos(rank['unnamed0010'][0]),
    'rankText': pos(rank['text'][0]),
}
ticks = {'burst': [3, 3, 3, 2, 2, 2, 2], 'orb': [5, 2], 'spark': [2] * 7, 'break': [7, 7, 7]}
(OUT / 'medal-fx.js').write_text(
    '// tools/extract_medal_fx.py가 만든 파일. 원본 battle_result 셀 위치(atlas)와 장면 배치·애니메이션 틱.\n'
    f'window.MEDAL_FX = {json.dumps({"frames": frames, "layout": layout, "ticks": ticks}, ensure_ascii=False, separators=(",", ":"))};\n',
    encoding='utf-8')
(REPO / 'docs/medal-fx-audit.json').write_text(json.dumps({
    'source_sha256': hashes, 'layout': layout, 'ticks': ticks,
    'policy': 'Original pixels, scene coordinates and NANR ticks. Fall path, orb flight, phase order and durations between phases are web reconstruction.'},
    indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
print('medal fx:', len(frames), 'pieces, atlas', AW, 'x', AH)
