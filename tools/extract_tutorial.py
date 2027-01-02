"""원작 튜토리얼 자료(사냥 연습 지도 00, 손가락·펜 그림)와 대회 이름 글자 그림을 뽑는다 (2027-01-02, 0.78.0).

사용법 (Windows PowerShell, Pillow 필요):
    python tools/extract_tutorial.py "C:\\Users\\TEST OS\\OneDrive\\Desktop\\root"

- field/field_hm00_01*: 튜토리얼 사냥터(arm9 사냥터 표 0x020C8A80의 17번째 줄). 지도·물체·지형(ATR)·도주 지도(ESC)를 다른 사냥터와 같은 방법으로
  web/assets/fields/00_01.png, objects.js, src/data/hunt-terrain.json·hunt-escape.json에 '00'으로 더한다.
- tutorial/tutorial: 셀 0~7 손가락, 11 펜.
- ui/battle_title_obj_main: 셀 0~60 타이틀(웹판 id m0~m60), 61 튜토리얼 매치, 62~69 챔피언십 시합, 70~81 배틀 종류.
- battle/battle_bg_sub: 대회 이름이 들어가는 붉은 육각 판.
원본 파일은 저장소에 올리지 않는다.
"""
import contextlib
import hashlib
import io
import json
import re
import struct
import sys
from itertools import groupby
from pathlib import Path

from PIL import Image, ImageDraw

REPO = Path(__file__).resolve().parents[1]
ROOT = Path(sys.argv[1]) if len(sys.argv) > 1 else REPO.parent / 'root'
sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.argv = [sys.argv[0], str(ROOT)]
import extract_hunt_maps as maps  # noqa: E402
import extract_hunt_objects as objects  # noqa: E402
import extract_title as art  # noqa: E402


def dump(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8', newline='\n')


def runs(cells):
    out = []
    for value, group in groupby(cells):
        out += [value, len(list(group))]
    return out


def field():
    maps.convert('field_hm00_01')
    raw = (ROOT / 'field/field_hm00_01.atr').read_bytes()
    assert raw[:4] == b'DATR' and struct.unpack_from('<2I', raw, 8) == (128, 128)
    path = REPO / 'src/data/hunt-terrain.json'
    data = json.loads(path.read_text(encoding='utf-8'))
    data['fields']['튜토리얼'] = '00'
    data['maps']['00'] = {'width': 128, 'height': 128, 'runs': runs(raw[16:])}
    dump(path, data)
    raw = (ROOT / 'field/field_hm00_01.esc').read_bytes()
    assert raw[0] == 1 and struct.unpack_from('<HH', raw, 1) == (128, 128)
    path = REPO / 'src/data/hunt-escape.json'
    data = json.loads(path.read_text(encoding='utf-8'))
    data['maps']['00'] = {'width': 128, 'height': 128, 'runs': runs(raw[5:])}
    dump(path, data)
    sheet, info = objects.build('field_hm00_01')
    sheet.save(objects.OUT / '00_01.png')
    info['sheet'] = 'objects/00_01.png'
    path = REPO / 'web/assets/fields/objects.js'
    text = path.read_text(encoding='utf-8')
    head, body = re.match(r'(.*window\.HUNT_OBJECTS = )(.*);\n$', text, re.S).groups()
    data = {'00_01': info, **{k: v for k, v in json.loads(body).items() if k != '00_01'}}
    path.write_text(head + json.dumps(data, separators=(',', ':'), ensure_ascii=False) + ';\n', encoding='utf-8', newline='\n')


def cells(base, numbers, gfx='.ncbr'):
    """셀들을 (그림, 왼쪽, 위)로"""
    cap, write = [], art.png
    art.png = lambda p, w, h, b: cap.append((w, h, bytes(b)))
    try:
        with contextlib.redirect_stdout(io.StringIO()):
            for i in numbers:
                art.cells(base, {i: 'x'}, gfx=gfx, box=(-128, -64, 256, 128))
    finally:
        art.png = write
    out = []
    for w, h, b in cap:
        im = Image.frombytes('RGBA', (w, h), b)
        box = im.getbbox()
        out.append((im.crop(box), box[0] - 128, box[1] - 64))
    return out


def main():
    field()
    out = REPO / 'web/assets/tutorial'
    out.mkdir(parents=True, exist_ok=True)
    parts = cells(ROOT / 'tutorial/tutorial', range(12))
    hand = Image.new('RGBA', (24 * 8, 24), (0, 0, 0, 0))
    for i in range(8):
        hand.paste(parts[i][0], (i * 24 + 2, 0))
    hand.save(out / 'hand.png', optimize=True)
    parts[11][0].save(out / 'pen.png', optimize=True)
    # 글자: 한 줄에 하나, 높이 16. 너비는 JS에 적는다
    titles = cells(ROOT / 'ui/battle_title_obj_main', range(82))
    w = max(t[0].width for t in titles)
    sheet = Image.new('RGBA', (w, 16 * 82), (0, 0, 0, 0))
    for i, (im, _, top) in enumerate(titles):
        sheet.paste(im, (0, i * 16 + top + 8))
    sheet.save(REPO / 'web/assets/battle/title-names.png', optimize=True)
    cap, write = [], art.png
    art.png = lambda p, w, h, b: cap.append((w, h, bytes(b)))
    with contextlib.redirect_stdout(io.StringIO()):
        art.screen(ROOT / 'battle/battle_bg_sub', 'x')
    art.png = write
    plate = Image.frombytes('RGBA', cap[0][:2], cap[0][2]).crop((20, 25, 237, 60))
    mask = Image.new('L', plate.size, 0)
    ImageDraw.Draw(mask).polygon([(20, 0), (196, 0), (216, 21), (216, 23), (207, 34), (9, 34), (0, 23), (0, 21)], fill=255)
    plate.putalpha(mask)
    plate.save(REPO / 'web/assets/battle/title-plate.png', optimize=True)
    (REPO / 'web/assets/battle/title-names.js').write_text(
        "'use strict';\n// tools/extract_tutorial.py가 ui/battle_title_obj_main에서 만든다. title-names.png의 줄(16px)마다 글자 너비.\n"
        f'window.BATTLE_TITLE_WIDTHS = {json.dumps([t[0].width for t in titles], separators=(",", ":"))};\n', encoding='utf-8', newline='\n')
    used = sorted([*(ROOT / 'field').glob('field_hm00_01*'), *(ROOT / 'tutorial').glob('*'), *(ROOT / 'ui').glob('battle_title_obj_main.*'), *(ROOT / 'battle').glob('battle_bg_sub.*')])
    (REPO / 'docs/tutorial-art-audit.json').write_text(json.dumps({'source_sha256': {p.relative_to(ROOT).as_posix(): hashlib.sha256(p.read_bytes()).hexdigest() for p in used}}, indent=2) + '\n', encoding='utf-8')


main()
