"""원본 사육장 디지몬 행동 표를 뽑는다 (overlay9_18 서 있기 → 행동 선택, 2026-12-17 형규 지정 '원작대로').
python tools/extract_farm_behavior.py [원본 root]
  - 시설 표(arm9 0x020C81DC, 40바이트 × 37) +0x0C·+0x10 = 그 시설에서 고르는 행동 둘, +0x14·+0x18 = 종족 비트 마스크
    (0x021191D4: rand%90 < 30 첫째, < 60 둘째, 그 밖에 종족이 +0x14에 들면 행동 9, +0x18에 들면 행동 22, 아니면 반반)
  - 성격 표(overlay9_18 0x0212B9F0, 8바이트 × 8): 반반으로 고르는 행동 둘(0x02119320), −1은 행동 없음
  - 종 표(arm9 0x020C0894, 132바이트) +0x3A 바이트: 같은 종족·속성·세대끼리 '따르는 쪽'을 가르는 값(0x021194D4)
원본 파일은 저장소에 두지 않는다.
"""
import json
import re
import struct
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
root = Path(sys.argv[1] if len(sys.argv) > 1 else '/mnt/user-data/uploads/root')
arm = (root / 'ftc/arm9.bin').read_bytes()
farm = (root / 'ftc/overlay9_18').read_bytes()
FARM_BASE = 0x0210E8A0
PERSONALITY = ['솔직', '제멋대로', '성급한', '게으름', '열혈', '쿨', '대담', '겁쟁이']

facilities = {}
for index in range(37):
    off = 0xC81DC + 40 * index
    ptr = struct.unpack_from('<I', arm, off + 4)[0] - 0x2000000
    name = arm[ptr:arm.index(b'\0', ptr)].decode('ascii')
    no = int(re.search(r'cm(\d+)', name)[1])
    facilities[str(no)] = list(struct.unpack_from('<4i', arm, off + 0x0C))
personalities = {PERSONALITY[i]: list(struct.unpack_from('<2i', farm, 0x0212B9F0 - FARM_BASE + 8 * i)) for i in range(8)}
names = [l.split('|')[0] for l in (REPO / 'src/data/species.txt').read_text(encoding='utf-8').splitlines() if l and not l.startswith('#')]
rank = {n: arm[0xC0894 + (i + 8) * 132 + 0x3A] for i, n in enumerate(names)}
out = {'source': 'arm9 0x020C81DC(+0x0C~+0x18)·0x020C0894(+0x3A), overlay9_18 0x0212B9F0', 'facilities': facilities,
       'personalities': personalities, 'speciesRank': rank}
path = REPO / 'src/data/farm-behavior.json'
path.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
print(path, path.stat().st_size)
