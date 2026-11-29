"""원작 사냥터 선택 지구본(gate_select)을 웹판 자료로 변환한다.

원본(저장소에 올리지 않음, 루트 폴더 기준):
- gate_select/3D_worldMap_model.nsbmd: 반지름 약 102의 구(1716 꼭짓점)와 지도 질감 Map_fix_day(256×256, 256색),
  그리고 사냥터 16곳의 위치 노드(<이름>parent 회전 × <이름> 이동). 질감은 위경도 지도라
  u = 0.7022 + 경도/360 (경도 = atan2(x, z)), v = (90 - 위도)/180 (위도 = asin(y)) 이다(꼭짓점 UV로 확인).
- gate_select/obj_world_GateIcon.*: 사냥터 표식 셀 0~14 (반짝이는 고리 0~5, 육각 판 10~14).
- gate_select/bg_earth.*: 뒤 배경(우주).
NSBMD 읽기는 apicula(https://github.com/scurest/apicula)의 MDL0 객체·TEX0 구조를 따랐다.

사용: python tools/extract_hunt_globe.py [원본 루트(기본: 저장소의 상위 폴더)]
결과: web/assets/hunt/globe-day.png, globe-night.png, globe-icons.png, globe-space.png, globe.js, src/data/hunt-gates.json
"""
import json, math, struct, sys
from pathlib import Path

import extract_title as art

PROJECT = Path(__file__).resolve().parents[1]
ROOT = Path(sys.argv[1]) if len(sys.argv) > 1 else PROJECT.parent
OUT = PROJECT / 'web/assets/hunt'
U0 = 0.7022  # 경도 0의 u (꼭짓점 UV 회귀값)

# 원본 노드 이름 → 웹판 사냥터 이름 (지도 질감 위 위치로 대조: 화산=용암지대, 눈 덮인 섬=눈의 왕국, 모래땅=사막 등)
FIELD_OF = {
    'Grass': '다이나 초원', 'Savanna': '대초원', 'Forest': '모쥬라의 숲', 'Jungle': '부츠 정글',
    'Damp': '미끌미끌 늪', 'Seaside': '파도치는 해변', 'Canyon': '암반 계곡', 'Mine': '크롬 광산',
    'Factory': '기계 공장', 'Sewer': '하수도', 'Ice': '눈의 왕국', 'Crag': '바위산',
    'Volcano': '용암지대', 'Desert': '이글이글 사막', 'Oasis': '오아시스', 'Ruins': '잉카 유적',
}


def fx16(v):
    v = v - 0x10000 if v & 0x8000 else v
    return v / 4096


def fx32(v):
    v = v - 0x100000000 if v & 0x80000000 else v
    return v / 4096


def info_block(b, off, elem):
    count = b[off + 1]
    # dummy u8, 개수 u8, 머리 크기 u16, 보조 머리(u16 크기, u16 구역 크기, u32 상수, u32×개수), 자료 크기 u16, 구역 크기 u16, 자료, 이름 16바이트×개수
    p = off + 4 + 8 + 4 * count
    size, _ = struct.unpack_from('<HH', b, p)
    assert size == elem
    data = [b[p + 4 + i * elem:p + 4 + (i + 1) * elem] for i in range(count)]
    names_at = p + 4 + count * elem
    names = [b[names_at + i * 16:names_at + (i + 1) * 16].rstrip(b'\0').decode() for i in range(count)]
    return list(zip(data, names))


def objects(b):
    mdl = b.find(b'MDL0')
    (model_off, _), = [(struct.unpack('<I', d)[0], n) for d, n in info_block(b, mdl + 8, 4)][:1]
    model = mdl + model_off
    obj_info = model + 0x40
    out = {}
    for d, name in info_block(b, obj_info, 4):
        p = obj_info + struct.unpack('<I', d)[0]
        flags, m0 = struct.unpack_from('<HH', b, p)
        p += 4
        trans = rot = None
        if not flags & 1:
            trans = [fx32(v) for v in struct.unpack_from('<3I', b, p)]
            p += 12
        if flags & 8:
            p += 4  # 압축(pivot) 회전: 사냥터 표식 노드 자신의 회전이라 위치 계산에 쓰지 않는다
        elif not flags & 2:
            m = struct.unpack_from('<8H', b, p)
            p += 16
            vals = [fx16(m0)] + [fx16(v) for v in m]
            rot = [vals[0:3], vals[3:6], vals[6:9]]  # 열(column) 0·1·2
        out[name] = (trans, rot)
    return out


def texture(b, night=False):
    """낮: Map_fix_day(TEX0 질감 자료 0, 256색 팔레트 0). 밤: Map_fix_night(질감 자료 +0x10000, A3I5, 32색 팔레트 +0x200).
    원본 밤 질감은 알파가 모두 0이고 실행 중 overlay12 0x0210FD8C가 시각에 따라 알파를 다시 쓴다.
    그래서 밤 그림은 색(하위 5비트)만 불투명으로 내보내고 알파는 웹판이 같은 계산으로 정한다."""
    t = b.find(b'TEX0')
    tex = t + struct.unpack_from('<I', b, t + 0x14)[0] + (0x10000 if night else 0)
    pal = t + struct.unpack_from('<I', b, t + 0x38)[0] + (0x200 if night else 0)
    colors = []
    for i in range(32 if night else 256):
        c = struct.unpack_from('<H', b, pal + i * 2)[0]
        colors.append(((c & 31) * 255 // 31, (c >> 5 & 31) * 255 // 31, (c >> 10 & 31) * 255 // 31))
    rgba = bytearray()
    for i in range(256 * 256):
        rgba += bytes(colors[b[tex + i] & 0x1F if night else b[tex + i]]) + b'\xff'
    return rgba


def main():
    b = (ROOT / 'gate_select/3D_worldMap_model.nsbmd').read_bytes()
    objs = objects(b)
    gates = []
    for name, field in FIELD_OF.items():
        _, rot = objs[name + 'parent']
        assert rot, name
        trans, _ = objs[name]
        cols = rot
        v = [sum(cols[c][r] * trans[c] for c in range(3)) for r in range(3)]
        n = math.sqrt(sum(x * x for x in v))
        lon = math.degrees(math.atan2(v[0], v[2]))
        lat = math.degrees(math.asin(v[1] / n))
        gates.append({'gate': name, 'field': field, 'v': [round(x / n, 4) for x in v],
                      'uv': [round((U0 + lon / 360) % 1, 4), round((90 - lat) / 180, 4)]})
    OUT.mkdir(parents=True, exist_ok=True)
    art.png(OUT / 'globe-day.png', 256, 256, texture(b))
    art.png(OUT / 'globe-night.png', 256, 256, texture(b, night=True))
    # 표식 셀을 32×32 칸에 가운데 맞춰 한 줄로
    captured = {}
    write = art.png
    art.png = lambda p, w, h, data: captured.update({int(p.stem): (w, h, data)})
    try:
        art.cells(ROOT / 'gate_select/obj_world_GateIcon', {i: str(i) for i in range(15)})
    finally:
        art.png = write
    sheet = bytearray(32 * 15 * 32 * 4)
    for i, (w, h, data) in captured.items():
        ox, oy = (32 - w) // 2, (32 - h) // 2
        for row in range(h):
            dst = ((oy + row) * 32 * 15 + i * 32 + ox) * 4
            sheet[dst:dst + w * 4] = data[row * w * 4:(row + 1) * w * 4]
    art.png(OUT / 'globe-icons.png', 32 * 15, 32, sheet)
    art.OUT = OUT
    art.screen(ROOT / 'gate_select/bg_earth', 'globe-space')
    (OUT / 'globe.js').write_text(
        "'use strict';\n// tools/extract_hunt_globe.py가 만든다. 원작 사냥터 선택 지구본(gate_select/3D_worldMap_model.nsbmd)\n"
        '// v: 지구본 중심에서 본 사냥터 방향(원본 좌표, y 위), uv: 지도 질감 위치. u = U0 + 경도/360, v = (90-위도)/180\n'
        'window.HUNT_GLOBE = ' + json.dumps({'U0': U0, 'gates': gates}, ensure_ascii=False, separators=(',', ':')) + ';\n',
        encoding='utf-8')
    # 규칙 엔진(src/core/hunt-gate.ts)이 사냥터 밤낮을 정할 때 쓰는 사냥터 방향
    (PROJECT / 'src/data/hunt-gates.json').write_text(
        json.dumps({g['field']: g['v'] for g in gates}, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    print(f'사냥터 {len(gates)}곳, 질감 256×256, 표식 셀 {len(captured)}개')


if __name__ == '__main__':
    main()
