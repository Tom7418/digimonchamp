"""배틀 결과 화면·사냥 끝 셔터·사냥터 표식 색(사냥터 진입 육각형)을 원본 그림에서 뽑는다 (2027-01-02, 0.77.3).

사용법 (Windows PowerShell, Pillow 필요):
    python tools/extract_scene_fx.py "C:\\Users\\TEST OS\\OneDrive\\Desktop\\root"

원본 근거 (docs/design.md '배틀 결과 화면'·'사냥 화면 전환')
- battle_result/result_bg_sub(위)·result_bg_main(아래): 회로 배경. 색은 result_win_palette·result_lose_palette의 0번 줄.
- result_sub_status_scene.nxr(전적)·result_sub_prize_scene.nxr(상금): 금색 창·이름표·칸 배치.
- result_obj_sub: WIN!·LOSE!. nclr 0~13번 줄을 3프레임마다 바꿔 글자 색이 흐른다(overlay9_8 0x2110ABC).
- ui/hunt/hunting/hunt_shutter_scene.nxr + hunting_obj_main: 사냥 시간이 다 됐을 때 닫히는 셔터.
- ui/hunt/world/world_obj_main: 사냥터 표식. 색 줄은 사냥터 표(arm9 0x020C8A80 + 번호 × 0x24) 10번째 반워드(2~9).
웹판 결정: 원작 배경은 눈이 아파 회로·발판 색만 어둡게 낮춘다(형규 지정 2027-01-02). 금색 창·글자 색은 원본 그대로다.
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

from PIL import Image

REPO = Path(__file__).resolve().parents[1]
ROOT = Path(sys.argv[1]) if len(sys.argv) > 1 else REPO.parent
sys.path.insert(0, str(Path(__file__).resolve().parent))
import extract_title as art  # noqa: E402

RES, OUT, HUNT = ROOT / 'battle_result', REPO / 'web/assets/battle/result', REPO / 'web/assets/hunt'
OUT.mkdir(parents=True, exist_ok=True)
hashes = {}


def read(p):
    b = p.read_bytes()
    hashes[p.relative_to(ROOT).as_posix()] = hashlib.sha256(b).hexdigest()
    return b


def calm(c):
    """눈이 편한 색: 채도 72%, 밝기 10~40%"""
    h, s, v = colorsys.rgb_to_hsv(*[x / 255 for x in c])
    return tuple(round(x * 255) for x in colorsys.hsv_to_rgb(h, s * .72, .10 + v * .30))


def palette(path):
    read(path)
    return art.palette(path)


def scroll(name, kind):
    """512폭 8비트 화면. 처음 16색이 회로 색이다."""
    base = RES / name
    sc, g = read(base.with_suffix('.nscr')), read(base.with_suffix('.ncgr'))[48:]
    pal = palette(base.with_suffix('.nclr'))
    row = palette(RES / f'result_{kind}_palette.nclr')[:16]
    pal = [pal[0]] + [calm(c) for c in row[1:]] + list(pal[16:])
    w, h = struct.unpack_from('<HH', sc, 0x18)
    size = struct.unpack_from('<I', sc, 0x20)[0]
    im = Image.new('RGB', (w, h))
    px = im.load()
    for i, e in enumerate(struct.unpack_from('<%dH' % (size // 2), sc, 0x24)):
        block, j = divmod(i, 1024)
        tx, ty = (j % 32) * 8 + block % (w // 256) * 256, (j // 32) * 8 + block // (w // 256) * 256
        for y in range(8):
            for x in range(8):
                n = (e & 1023) * 64 + (7 - y if e & 2048 else y) * 8 + (7 - x if e & 1024 else x)
                if n < len(g):
                    px[tx + x, ty + y] = pal[g[n]]
    return im


def cell(base, k, gfx='.ncbr', row=None):
    """셀 하나를 원점 기준으로: (그림, 왼쪽, 위). row를 주면 그 색 줄로 칠한다."""
    for ext in ('.ncer', gfx, '.nclr'):
        read(base.with_suffix(ext))
    cap, write, pal = [], art.png, art.palette
    art.png = lambda p, w, h, b: cap.append((w, h, bytes(b)))
    if row is not None:
        art.palette = lambda p: [pal(p)[row * 16 + i % 16] for i in range(256)]
    try:
        with contextlib.redirect_stdout(io.StringIO()):
            art.cells(base, {k: 'x'}, gfx=gfx, box=(-130, -130, 390, 260))
    finally:
        art.png, art.palette = write, pal
    w, h, b = cap[0]
    im = Image.frombytes('RGBA', (w, h), b)
    box = im.getbbox() or (0, 0, 1, 1)
    return im.crop(box), box[0] - 130, box[1] - 130


def nodes(path):
    """NXSR 노드: 이름, 길이 맞춤, 그림 번호, 시퀀스, x, y, z, 회전, 가로·세로 배율, 부모(-1)"""
    b = read(path)
    out = []
    for m in re.finditer(rb'[a-z][a-z0-9_]{2,}', b):
        for q in sorted({(m.end() + 3) // 4 * 4, (m.end() + 4) // 4 * 4}):
            if q + 36 > len(b):
                continue
            res, seq, x, y, z, _, sx, sy, parent = struct.unpack_from('<II6fi', b, q)
            if parent == -1 and res < 8 and seq < 200:
                out.append((m.group().decode(), seq, x, y, z, sx, sy))
                break
    return out


def paste(im, part, x, y, sx=1, sy=1):
    a, left, top = part
    if (sx, sy) != (1, 1):
        a = a.resize((max(1, int(a.width * sx)), max(1, int(a.height * sy))), Image.NEAREST)
        left, top = int(left * sx), int(top * sy)
    im.paste(a, (int(x + left), int(y + top)), a)


OBJ, SUB = RES / 'result_obj_main', RES / 'result_obj_sub'
SEQ_CELL = {**{i: i for i in range(18)}, 19: 27, 20: 28, 21: 29, 23: 40}  # result_obj_main.nanr 첫 셀


def panel(scene, name):
    im = Image.new('RGBA', (256, 192), (0, 0, 0, 0))
    for _, seq, x, y, _, sx, sy in sorted(nodes(RES / scene), key=lambda n: -n[4]):
        if seq in SEQ_CELL:  # 22(숫자)는 화면에서 그린다
            paste(im, cell(OBJ, SEQ_CELL[seq]), x, y, sx, sy)
    im.save(OUT / name, optimize=True)


def main():
    for kind, y0 in (('win', 0), ('lose', 256)):
        top, low = scroll('result_bg_sub', kind), scroll('result_bg_main', kind)
        for x0, name in ((0, 3), (256, 1)):  # 왼쪽 반은 발판 셋, 오른쪽 반은 하나
            t = top.crop((x0, y0, x0 + 256, y0 + 192))
            px = t.load()
            for y in range(136, 192):  # 발판은 회로와 다른 색 칸이라 따로 낮춘다
                for x in range(256):
                    px[x, y] = calm(px[x, y])
            t.save(OUT / f'top-{kind}-{name}.png', optimize=True)
        low.crop((0, 0, 256, 192)).save(OUT / f'low-{kind}.png', optimize=True)
        frames = [cell(SUB, 0 if kind == 'win' else 1, '.ncgr', r)[0] for r in range(14)]
        w, h = frames[0].size
        strip = Image.new('RGBA', (w, h * 14), (0, 0, 0, 0))
        for i, f in enumerate(frames):
            strip.paste(f, (0, h * i))
        strip.save(OUT / f'word-{kind}.png', optimize=True)
        print(kind, 'word', w, h, cell(SUB, 0 if kind == 'win' else 1, '.ncgr')[1:])
    panel('result_sub_status_scene.nxr', 'panel-status.png')
    panel('result_sub_prize_scene.nxr', 'panel-prize.png')
    digits = Image.new('RGBA', (80, 10), (0, 0, 0, 0))  # 숫자 하나 8×10. 원점에서 (4, 5) 떨어져 있다
    for i in range(10):
        paste(digits, cell(OBJ, 30 + i), i * 8 - 4, -5)
    digits.save(OUT / 'digits.png', optimize=True)
    # 셔터: 왼쪽·오른쪽 반. 세로 192, 이음매 쪽 이빨까지
    hunt = ROOT / 'ui/hunt/hunting/hunting_obj_main'
    for side, x0, x1 in (('left', 0, 144), ('right', 112, 256)):
        im = Image.new('RGBA', (256, 192), (0, 0, 0, 0))
        for name, seq, x, y, _, sx, sy in sorted(nodes(ROOT / 'ui/hunt/hunting/hunt_shutter_scene.nxr'), key=lambda n: -n[4]):
            if name.startswith(side):
                paste(im, cell(hunt, seq), x, y, sx, sy)
        box = im.getbbox()
        print('shutter', side, box)
        im.crop((x0, 0, x1, 192)).save(HUNT / f'shutter-{side}.png', optimize=True)
    # 표식: 셀 15칸 × 색 8줄(색 줄 2~9)
    sheet = Image.new('RGBA', (32 * 15, 32 * 8), (0, 0, 0, 0))
    for row in range(8):
        for i in range(15):
            a, _, _ = cell(ROOT / 'ui/hunt/world/world_obj_main', i, row=row + 2)
            sheet.paste(a, (i * 32 + (32 - a.width) // 2, row * 32 + (32 - a.height) // 2))
    sheet.save(HUNT / 'globe-icons.png', optimize=True)
    (REPO / 'docs/scene-fx-audit.json').write_text(json.dumps({'source_sha256': hashes,
        'policy': 'Original pixels and scene coordinates. Circuit and stage colours of the result screen are darkened by user decision (2027-01-02).'}, indent=2) + '\n', encoding='utf-8')


main()
