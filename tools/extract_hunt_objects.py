"""원본 사냥터 위 물체(field_hmNN_MM_obj: 나무 윗부분·가로등·건널목 표지·울타리·간판 등)를 웹판 자료로 변환한다.

원본 구성 (육성 시설 tools/extract_cage_objects.py와 같은 형식):
  - _obj.ncbr/.ncer/.nclr: 물체 그림 칸, .nanr: 칸 순서(움직이는 물체는 여러 프레임), .opm(OPMD): 배치.
  - OPM 기록 16바이트: flags u16(아래 14비트 = 시퀀스 번호, bit14 좌우 반전, bit15 상하 반전), x·y·z s16, 배율·회전 f32.
    x·y는 지도 픽셀 좌표의 발 위치. 그림 칸은 셀 OAM 원점(가장 왼쪽·위)만큼 옮겨 그린다.
  - _01 낮, _02 밤(같은 배치, 어두운 팔레트). 밤 파일이 없는 지도는 낮 그림을 쓴다.
걷는 판정은 원본도 이 물체가 아니라 지형 ATR(src/data/hunt-terrain.json, bit0 벽)로 한다 — 나무 줄기·가로등 발밑은 이미 벽이다.
웹판은 이 물체를 야생 디지몬과 발 위치(y) 순서로 섞어 그려, 디지몬이 나무 뒤로 지나가면 가려지게 한다(web/game.js drawHunt).

사용 (Windows PowerShell):
    python tools/extract_hunt_objects.py "C:\\Users\\TEST OS\\OneDrive\\Desktop\\root"
결과: web/assets/fields/objects/<지도>_<낮밤>.png, web/assets/fields/objects.js. 원본 파일은 저장소에 올리지 않는다.
"""
import json
import struct
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import extract_sprites as decoder
from extract_animations import decode
from PIL import Image

REPO = Path(__file__).resolve().parents[1]
ROOT = Path(sys.argv[1]) if len(sys.argv) > 1 else REPO.parent / 'root'
OUT = REPO / 'web/assets/fields/objects'


def build(stem):
    base = ROOT / 'field' / (stem + '_obj')
    with tempfile.TemporaryDirectory() as tmp:
        decoder.ROOT, decoder.OUT = ROOT, Path(tmp)
        meta = decoder.extract(stem + '_obj', 'field', '')
        sheet = Image.open(Path(tmp) / (stem + '_obj.png')).convert('RGBA')
        sheet.load()
    c = base.with_suffix('.ncer').read_bytes()
    count, kind, offset, _ = struct.unpack_from('<HHII', c, 24)
    stride = 16 if kind else 8
    bank, oams = 24 + offset, 24 + offset + count * stride
    origins = []
    for i in range(count):
        size, _, off = struct.unpack_from('<HHI', c, bank + i * stride)
        for j in range(size):
            a, b, _ = struct.unpack_from('<HHH', c, oams + off + j * 6)
            if a >> 14 == 3:
                continue
            x, y = b & 511, a & 255
            origins.append((x - (512 if x >= 256 else 0), y - (256 if y >= 128 else 0)))
    left, top = min(p[0] for p in origins), min(p[1] for p in origins)
    sequences = decode(base.with_suffix('.nanr'), count)
    opm = base.with_suffix('.opm').read_bytes()
    assert opm[:4] == b'OPMD'
    start = (9 + opm[8] + 3) & ~3
    number = struct.unpack_from('<I', opm, start)[0]
    assert len(opm) == start + 4 + number * 16
    objects = []
    for i in range(number):
        flags, x, y, _z, scale, rotation = struct.unpack_from('<Hhhhff', opm, start + 4 + i * 16)
        seq = flags & 0x3fff
        assert seq < len(sequences) and scale == 1 and rotation == 0 and not flags & 0x8000
        objects.append([x, y, seq, 1 if flags & 0x4000 else 0])
    objects.sort(key=lambda o: (o[1], o[0]))
    # 시퀀스마다 [칸, 프레임 수(1/60초)] 목록
    seqs = [[[f[0], f[1]] for f in s['frames']] for s in sequences]
    return sheet, dict(w=meta['width'], h=meta['height'], ox=left, oy=top, seqs=seqs, objs=objects)


def main():
    terrain = json.loads((REPO / 'src/data/hunt-terrain.json').read_text(encoding='utf-8'))
    OUT.mkdir(parents=True, exist_ok=True)
    data = {}
    for no in sorted(terrain['maps']):
        for time in ('01', '02'):
            stem = f'field_hm{no}_{time}'
            if not (ROOT / 'field' / (stem + '_obj.opm')).exists():
                continue
            sheet, info = build(stem)
            name = f'{no}_{time}'
            sheet.save(OUT / f'{name}.png')
            info['sheet'] = f'objects/{name}.png'
            data[name] = info
            print(name, len(info['objs']), 'objects')
    text = ("'use strict';\n// tools/extract_hunt_objects.py가 원본 field_hmNN_MM_obj(OPMD 배치·NANR·셀)에서 만든다. 사냥터 위 물체.\n"
            "// 키 '<지도>_<01 낮|02 밤>'. w·h 칸 크기, ox·oy 칸 안 발 원점, seqs[시퀀스] = [[칸, 프레임]…], objs = [[x, y, 시퀀스, 좌우 반전]…] (y 순)\n"
            f"window.HUNT_OBJECTS = {json.dumps(data, separators=(',', ':'), ensure_ascii=False)};\n")
    (REPO / 'web/assets/fields/objects.js').write_text(text, encoding='utf-8')


if __name__ == '__main__':
    main()
