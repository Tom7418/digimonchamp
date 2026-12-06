"""사냥 출현 표를 원본 arm9에서 뽑는다 → src/data/hunt-spawns.txt

사용: python tools/extract_hunt_spawns.py <원본 root 폴더>   (root/ftc/arm9.bin을 읽는다. 원본은 저장소에 올리지 않는다)

원본 구조 (overlay9_0 0x0211DAE0~0x0211DD60에서 쓰는 방식 확인):
- 0x020CBA20: 레코드 주소 128개 = 사냥터 16 × (낮 0·밤 1) × 계절 4. 번호 = 사냥터×8 + 밤×4 + 계절(봄·여름·가을·겨울)
- 레코드: u16 마릿수(사냥을 시작할 때 지도에 놓는 야생 디지몬 수, [0x212E1A4+0x68]) · u16 칸 수 · u16 칸 × n
  칸 = 디지몬 코드(아래 12비트, 디지몬 표 번호 + 8) | 가중치(12~14비트, 1~4)
- 고르기: 칸마다 가중치만큼 늘어놓은 목록에서 난수로 하나(0x0211EEA4 → 0x0211DD18). 사냥터 번호의 지도는 0x020C9FBC 사냥터 표의 낮 지도 이름
- 이 도구가 다루지 않는 것(웹판에 없음): 가중치에서 빼는 사냥터별 바이트 표(램 0x0210E4EC~, 0x020CB9E0의 주소 — 뜻 미확인),
  저장 +0x28의 특별 출현 3칸(이벤트로 보임)
"""
from pathlib import Path
import json, struct, sys

REPO = Path(__file__).resolve().parents[1]
root = Path(sys.argv[1]) if len(sys.argv) > 1 else REPO.parent
arm9 = (root / 'ftc' / 'arm9.bin').read_bytes()
BASE = 0x02000000
u16 = lambda a: struct.unpack_from('<H', arm9, a - BASE)[0]
u32 = lambda a: struct.unpack_from('<I', arm9, a - BASE)[0]

species = [l.split('|')[0] for l in (REPO / 'src/data/species.txt').read_text(encoding='utf-8').splitlines() if l.strip() and not l.startswith('#')]
map_to_field = {no: name for name, no in json.loads((REPO / 'src/data/hunt-terrain.json').read_text(encoding='utf-8'))['fields'].items()}

FIELD_TABLE, FIELD_STRIDE, RECORDS = 0x020C9FBC, 0x58, 0x020CBA20
fields = []
for i in range(16):
    name_ptr = u32(FIELD_TABLE + i * 2 * FIELD_STRIDE + 4)  # 낮 지도 이름 'field_hmNN_01'
    map_name = arm9[name_ptr - BASE:name_ptr - BASE + 16].split(b'\0')[0].decode()
    fields.append(map_to_field[map_name[len('field_hm'):len('field_hm') + 2]])
assert len(set(fields)) == 16, fields

SEASONS = ['봄', '여름', '가을', '겨울']
lines = ['# 사냥 출현 표 (원본 arm9 0x020CBA20, tools/extract_hunt_spawns.py — 손으로 고치지 말 것)',
         '# 사냥터|밤(0 낮·1 밤)|계절|마릿수|디지몬:가중치(1~4), …  — 고를 때는 가중치만큼 늘어놓고 하나를 뽑는다']
for f, field in enumerate(fields):
    for night in (0, 1):
        for s, season in enumerate(SEASONS):
            rec = u32(RECORDS + 4 * (f * 8 + night * 4 + s))
            count, n = u16(rec), u16(rec + 2)
            entries = []
            for j in range(n):
                v = u16(rec + 4 + 2 * j)
                code, weight = v & 0xFFF, (v >> 12) & 7
                entries.append(f'{species[code - 8]}:{weight}')
            lines.append(f'{field}|{night}|{season}|{count}|' + ','.join(entries))
out = REPO / 'src/data/hunt-spawns.txt'
out.write_text('\n'.join(lines) + '\n', encoding='utf-8')
print(out, len(lines) - 2, 'records')
