"""사냥터 계절 날씨 표를 원본 arm9에서 뽑는다 → src/data/hunt-weather.txt

원본 (2026-12-03 Claude 해석):
- arm9 0x020C9FBC: 사냥 지도 기록 33개, 0x58바이트씩. +0 이름(HUNT_GRASS·HUNT_GRASS_NIGHT…), +4 지도 파일(field_hmNN_0x),
  +0x14부터 계절(봄·여름·가을·겨울)마다 0x10바이트: 날씨 모델 이름, 확률(바이트), 추가 애니메이션 이름(모두 0), 3D 빛 색(RGB555)
- 출발할 때 사냥터 표(arm9 0x020C8A78, 0x24바이트씩 낮 기록·밤 기록 번호)에서 밤이면 밤 기록을 고른다(overlay12 0x02111E98)
- 사냥 시작(overlay0 0x0211E32C): 계절(0x0207B0CC)로 칸을 골라, 0~102 난수(0x02042668)가 확률보다 작으면
  common/<이름>.nsbmd·.nsbta를 읽어 화면 앞에 정사영으로 덮어 그린다(0x02121754). 빛 색은 날씨와 관계없이 3D 빛 0번에 쓴다
- 날씨는 그림만 바꾼다. 출현·포획 판정은 읽지 않는다(+0xD8은 그리기 여부에만 쓰임, 0x02120EAC)

사용: python tools/extract_hunt_weather.py [root 폴더]
"""
import struct
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
ROOT = Path(sys.argv[1]) if len(sys.argv) > 1 else REPO.parent / 'root'
BASE = 0x02000000
TABLE = 0x020C9FBC
COUNT = 33  # 0x02122A68 디버그 목록도 0x21개를 돈다

arm9 = (ROOT / 'ftc/arm9.bin').read_bytes()


def text(addr):
    off = addr - BASE
    return arm9[off:arm9.index(b'\0', off)].decode('ascii')


lines = [
    '# 사냥터 계절 날씨 (원본 arm9 0x020C9FBC, tools/extract_hunt_weather.py가 만든다 — 직접 고치지 않는다)',
    '# 지도 번호|밤(0/1)|봄|여름|가을|겨울. 칸 = 날씨 이름,확률(0~102 난수가 이보다 작으면),3D 빛 색(RGB555 16진). 이름이 비면 날씨 없음',
]
for i in range(COUNT):
    rec = arm9[TABLE - BASE + i * 0x58: TABLE - BASE + (i + 1) * 0x58]
    name, mapfile = text(struct.unpack_from('<I', rec, 0)[0]), text(struct.unpack_from('<I', rec, 4)[0])
    if name == 'HUNT_TUTORIAL':
        continue
    seasons = []
    for s in range(4):
        model, chance, extra, light = struct.unpack_from('<IBxxxIH', rec, 0x14 + s * 0x10)
        assert extra == 0, (name, s)
        seasons.append(f'{text(model)},{chance},{light:04x}')
    no = mapfile[len('field_hm'):len('field_hm') + 2]
    lines.append('|'.join([no, '1' if name.endswith('_NIGHT') else '0', *seasons]))

out = REPO / 'src/data/hunt-weather.txt'
out.write_text('\n'.join(lines) + '\n', encoding='utf-8')
print(out, len(lines) - 2)
