"""육성 시설(케이지) 지형 속성을 원본 ATR에서 웹판 데이터로 변환한다.

원본: training/field_cmNN_01.atr (DATR v2, 8px 칸, 너비×높이 바이트). 칸 값 bit0 벽, bit1 물, bit2 눈 계열
(분류 함수 ARM9 0x0207BEA4: bit0 → 1, bit1 → 2, bit2 → 3). 육성 발소리(overlay9_18 0x021157CC)는
분류 2(물)일 때 DIGI_SE_038_2를 낸다.
웹판 시설 그림(web/assets/facilities/polished)은 원본 배경을 같은 비율(약 2.17배)로 다시 그린 것이라,
케이지 안 위치를 그림 칸 비율로 원본 ATR 칸에 대응시킨다(web/cage-editor.js terrainAt).

사용: python tools/extract_farm_terrain.py [원본 루트(기본: 저장소의 상위 폴더)]
결과: web/assets/facilities/terrain.js (window.FARM_TERRAIN = { cmNN: { w, h, runs } })
원본 ATR은 저장소에 올리지 않는다(값만 변환).
"""
import json, re, struct, sys
from itertools import groupby
from pathlib import Path

PROJECT = Path(__file__).resolve().parents[1]
ROOT = Path(sys.argv[1]) if len(sys.argv) > 1 else PROJECT.parent


def main():
    layout = (PROJECT / 'web/cage-layout.js').read_text(encoding='utf-8')
    kinds = sorted(set(re.findall(r"\b(cm\d\d):\s*\{name:", layout)))
    out = {}
    for kind in kinds:
        path = ROOT / 'training' / f'field_{kind}_01.atr'
        raw = path.read_bytes()
        assert raw[:4] == b'DATR'
        version, w, h = struct.unpack_from('<3I', raw, 4)
        assert version == 2 and len(raw) == 16 + w * h, kind
        cells = raw[16:]
        runs = []
        for value, group in groupby(cells):
            runs.extend([value, sum(1 for _ in group)])
        out[kind] = {'w': w, 'h': h, 'runs': runs}
    target = PROJECT / 'web/assets/facilities/terrain.js'
    target.write_text("'use strict';\n"
                      '// tools/extract_farm_terrain.py가 원본 field_cmNN_01.atr에서 만든다. 칸 8px, 값 bit0 벽·bit1 물·bit2 눈 계열.\n'
                      'window.FARM_TERRAIN = ' + json.dumps(out, separators=(',', ':')) + ';\n', encoding='utf-8')
    water = [k for k, v in out.items() if any(v['runs'][i] & 2 and not v['runs'][i] & 1 for i in range(0, len(v['runs']), 2))]
    print(f'{len(out)}종, 물 칸이 있는 시설: {", ".join(water)}')


if __name__ == '__main__':
    main()
