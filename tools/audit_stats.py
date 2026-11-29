"""원본 초기화·진화 이월·재탄생 보정·전투 HP/TP 참조를 검증한다. 원본은 출력하지 않는다."""
import hashlib
import json
import struct
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
ROOT = Path(sys.argv[1]) if len(sys.argv) > 1 else REPO.parent
arm = (ROOT / 'ftc/arm9.bin').read_bytes()
farm = (ROOT / 'ftc/overlay9_18').read_bytes()
battle = (ROOT / 'ftc/overlay9_19').read_bytes()
def verify(data, base, checks):
    for address, expected in checks.items():
        assert struct.unpack_from('<I', data, address - base)[0] == expected, hex(address)

verify(arm, 0x02000000, {
    0x02061794: 0xe1dd23b0,  # HP curve index
    0x020617a0: 0xe19000f1,  # lookup
    0x020617f0: 0xe1a050c1,  # half next gap
    0x02061814: 0xe0202091,  # HP random steps *10 + baseline
    0x02062698: 0xe3590000,  # counter0 skips rebirth bonus
    0x0206299c: 0xebff2014,  # old training fraction division
    0x020629a8: 0xe1a00140,  # divide by4
    0x020629c0: 0xe353000a,  # compare inherited HP with 10
    0x020629c4: 0xb3a0200a,  # use 10 when below it
    0x020629e4: 0xe59d1080,  # new HP plus carry
    0x02062d14: 0xe59d20d0,  # new maximum
    0x02062d34: 0xe59d10d8,  # clamp series
    0x02062d3c: 0xe58d2080,  # final maximum HP
    0x02062d40: 0xe58d2078,  # final current HP is the same
})
verify(farm, 0x0210e8a0, {
    0x02119bd4: 0xe5d1003c, 0x02119bd8: 0xe3500064,
    0x02119bdc: 0x32800001,  # increase the rebirth count before changing species
    0x02119be0: 0x35c1003c,
    0x02128e40: 0xe59411e8,  # load the rebirth egg species number
    0x02128e48: 0xebffc6ee,  # rebirth -> same path as hatch (0x0211aa08)
    0x0211a488: 0xeb00015e,  # hatch -> 0x0211aa08
    0x0211aa8c: 0xebfd1ac2,  # initialize the new species
    0x0211aa94: 0xe5951114,  # argument r1 is the old egg
    0x0211aaa0: 0xebfd1dec,  # apply the common inheritance routine
    0x0211ab28: 0xe3500000,  # stage 0 -> return state 22
    0x0211ab2c: 0x03a00016,
    0x0211ab30: 0x08bd8008,
    0x0211ab90: 0xe3500008,  # egg species 0~7 -> return state 22 before choosing actions
    0x0211ab94: 0xb3a00016,
    0x0211ab98: 0xb8bd80f8,
    0x0212bf50: 0x0211fe0c,  # state 22 condition
    0x0212bf60: 0x0211fefc,  # state 22 exit
    0x0211fe58: 0xe3500003,  # the egg counts taps
    0x0211ff04: 0xebffe93d,  # state exit calls hatch (0x0211a400)
})
verify(battle, 0x0210e8a0, {
    0x021179e8: 0xe5910058, 0x021179ec: 0xe5810050,  # maximum HP -> current HP
    0x021179f4: 0xe591005c, 0x021179f8: 0xe5810054,  # maximum TP -> current TP
})
table = json.loads((REPO / 'src/data/training.json').read_text(encoding='utf-8'))
assert table['rebirthBonus'] == list(arm[0x9ee7c:0x9ee7c + 20])
for i, profile in enumerate(table['eggProfiles']):
    rec = 0xc0cb0 + i * 132
    assert profile['stats'] == list(struct.unpack_from('<4H2B', arm, rec + 52))
    assert profile['resist'] == list(arm[rec + 64:rec + 69])
assert len(table['eggProfiles']) == 8
assert struct.unpack_from('<I', arm, 0x63374)[0] == 0x0209ee7c
count = 0
for line in (REPO / 'src/data/species.txt').read_text(encoding='utf-8').splitlines():
    if not line or line.startswith('#'):
        continue
    fields = line.split('|')
    for column, index in enumerate(map(int, fields[7].split(','))):
        step = 10 if column == 0 else 1
        lo = table['curves'][index][column]
        hi = table['curves'][min(24, index + 3)][column] - step
        slots = (table['curves'][min(24, index + 1)][column] - lo) // 2 // step
        assert lo <= lo + max(0, slots - 1) * step <= hi, fields[0]
    count += 1
report = {'species': count, 'eggProfiles': 8, 'instructionChecks': 38,
          'hashes': {name: hashlib.sha256(data).hexdigest() for name, data in [('arm9', arm), ('overlay18', farm), ('overlay19', battle)]},
          'verified': {'initial': '0x0206159c', 'evolution': '0x02062258',
                       'rebirthTable': '0x0209ee7c', 'battleRefill': '0x021179e4',
                       'hatchInheritanceCall': '0x0211aaa0', 'rebirthEggCall': '0x02128e48', 'inheritedHpMinimum': 10,
                       'eggState': 22, 'eggDispatch': '0x0211ab8c', 'eggStateExit': '0x0211fefc'},
          'webPolicy': ['이전 저장 능력치는 별도 보관하고 초기 중앙값~상한으로 한 번만 이전',
                        '상대 배율·피해 공식·진화 조건/AP 이월은 기존 웹판 정책',
                        '알 내부 데이터를 별도 기록하고 재탄생·부화 양쪽에 공통 이월식을 적용. 옛 알에 기록이 없으면 기존 최소 HP 이월을 적용']}
(REPO / 'docs/stats-code-audit.json').write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print(f'{count} species ranges, 8 egg profiles and 38 instruction references verified')
