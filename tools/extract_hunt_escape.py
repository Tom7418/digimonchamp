"""원본 사냥터 도주 지도(field_hmNN_01.esc)를 압축 수치 JSON으로 변환한다.
python tools/extract_hunt_escape.py [원본 root]
원본 파일은 저장소에 복사하지 않는다(변환한 수치만 src/data/hunt-escape.json).

형식(overlay9_0이 0x0212D6FC 문자열로 읽음): 머리 5바이트(01, 너비 u16, 높이 u16) + 칸(8px)마다 1바이트.
  아래 4비트 0~11 = 도주 방향(0x02110F48 표: 0 위, 3 오른쪽, 6 아래, 9 왼쪽, 사이는 40°/50° 기울기),
  14 = 방향 없음(벽·바깥), 15 = 출구. 0x20 = 그 방향으로 바로, 0x40 = 35%씩 섞기(둘 다 없으면 5%씩), 0x80 = 다시 나타날 곳.
묶인 디지몬(두뇌 8, 이동 방식 3)만 이 지도를 따른다. 낮(_01)·밤(_02)은 같은 지형이고 방향 몇 칸만 달라 _01만 쓴다(ATR과 같음).
"""
import json
import struct
import sys
from itertools import groupby
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO / 'tools'))
from extract_hunt_terrain import FIELDS  # noqa: E402


def extract(root: Path):
    maps = {}
    for no in sorted(FIELDS.values()):
        raw = (root / 'field' / f'field_hm{no}_01.esc').read_bytes()
        version, width, height = raw[0], *struct.unpack_from('<HH', raw, 1)
        assert version == 1 and (width, height) == (128, 128) and len(raw) == 5 + width * height, no
        cells = raw[5:]
        assert all((v & 0x0F) <= 11 or (v & 0x0F) in (14, 15) for v in cells), no
        runs = []
        for value, group in groupby(cells):
            runs += [value, len(list(group))]
        maps[no] = {'width': width, 'height': height, 'runs': runs}
    return {'tileSize': 8, 'source': 'field_hmNN_01.esc (overlay9_0 0x02110E54·0x02114568)', 'maps': maps}


if __name__ == '__main__':
    root = Path(sys.argv[1] if len(sys.argv) > 1 else '/mnt/user-data/uploads/root')
    out = REPO / 'src/data/hunt-escape.json'
    out.write_text(json.dumps(extract(root), ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    print(out, out.stat().st_size)
