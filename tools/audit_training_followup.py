"""훈련 배수·부가 명령 표·AP 저장 폭을 검증한다. 원본 코드/원문은 출력하지 않는다.
사용: python tools/audit_training_followup.py <원본 root>
"""
import hashlib
import json
import struct
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
ROOT = Path(sys.argv[1]) if len(sys.argv) > 1 else REPO.parent
arm = (ROOT / 'ftc/arm9.bin').read_bytes()
farm = (ROOT / 'ftc/overlay9_18').read_bytes()
BASE = 0x0210e8a0

def word(data, address, base):
    return struct.unpack_from('<I', data, address-base)[0]

def branch(address):
    op = word(farm, address, BASE)
    assert op >> 24 == 0xeb
    n = op & 0xffffff
    return address + 8 + (n-0x1000000 if n & 0x800000 else n)*4

# 11개 AP 필드가 공통 훈련 결과에서 가산된다. 저장은 같은 필드의 하위 7비트를 쓴다.
ap_pack_loads = [0x0206AAAC, 0x0206AAC0, 0x0206AAD4, 0x0206AAE8, 0x0206AAFC,
                 0x0206AB10, 0x0206AB24, 0x0206AB38, 0x0206AB50, 0x0206AB64, 0x0206AB78]
for i, store in enumerate(ap_pack_loads):
    offset = 0x100 + i * 4
    entry = 0x021173B8 + i * 0x28
    assert word(farm, entry + 8, BASE) == (0xe5932000 | offset)
    assert word(farm, entry + 16, BASE) == 0xe0822005
    assert word(farm, entry + 20, BASE) == (0xe5832000 | offset)
    assert word(arm, store, 0x02000000) == (0xe5903000 | offset)
    if i % 2:
        assert word(arm, store + 8, 0x02000000) == 0xe1a03c83 # 왼쪽으로 25
        assert word(arm, store + 12, 0x02000000) in (0xe18443a3, 0xe18433a3) # 오른쪽으로 7
    else:
        assert word(arm, store + 8, 0x02000000) == 0xe1843c83
    load = 0x0206B254 + (i // 2) * 0x1c + (0x0c if i % 2 else 0)
    if i % 2:
        assert word(arm, load + 4, 0x02000000) == 0xe1a03383
    assert word(arm, load + (8 if i % 2 else 4), 0x02000000) == 0xe1a03ca3
    assert word(arm, load + (12 if i % 2 else 8), 0x02000000) == (0xe5813000 | offset)

assert word(arm, 0x0204f6b8, 0x02000000) == 0xe5c01061
assert word(arm, 0x0204f6c0, 0x02000000) == 0xe5d00061
assert branch(0x021172dc) == 0x0204f6c0
assert branch(0x02117c6c) == 0x0204f6c0
assert word(farm, 0x021172e0, BASE) == 0xe3500001
assert word(farm, 0x021172fc, BASE) == 0xe3500002
# 계절 보정 뒤, 난수 보정 전에22개 항목에 같은 배수를 적용한다.
multipliers = []
for literal, factor in [(0x02117bcc, 2), (0x02117bd0, 3)]:
    pointer = word(farm, literal, BASE)
    values = list(struct.unpack_from('<22i', arm, pointer-0x02000000))
    assert values == [factor]*22
    multipliers.append({'mode':factor-1,'factor':factor,'tableAddress':hex(pointer)})

supplementary = {}
for i in range(37):
    resource = word(arm, 0x020c81e0+i*40, 0x02000000)-0x02000000
    name = arm[resource:arm.index(b'\0', resource)].decode('ascii')
    no = int(name.split('cm')[1].split('_')[0])
    pointer = word(arm, 0x020c87a4+i*16+12, 0x02000000)
    count = word(arm, pointer, 0x02000000)
    assert count <= 16
    pos = pointer+4
    commands = []
    for _ in range(count):
        command = word(arm, pos, 0x02000000)
        assert command <= 6
        # 명령6은4워드, 나머지는2워드. 인자의 뜻은 미확정이므로 수치로만 보관한다.
        width = 4 if command == 6 else 2
        values = list(struct.unpack_from(f'<{width}i', arm, pos-0x02000000))
        commands.append({'command':values[0],'args':values[1:]})
        pos += width*4
    supplementary[str(no)] = commands

report = {
    'hashes':{'arm9':hashlib.sha256(arm).hexdigest(),'overlay18':hashlib.sha256(farm).hexdigest()},
    'modeField':'facility+0x61', 'multipliers':multipliers,
    'supplementaryTable':'0x020c87a4+12 (16-byte records)',
    'supplementary':supplementary,
    'ap':{'count':11, 'liveOffsets':['0x100','0x128'], 'bitsPerSavedValue':7,
          'apply':'0x021173b8~0x0211755c', 'pack':'0x0206aaac~0x0206ab84', 'unpack':'0x0206b254~0x0206b2e8'},
    'limits':[
        '모드 필드의 실제 변경 조건/화면 대응은 미확인: 배수를 게임에 적용하지 않음',
        '부가 명령6은4워드, 나머지0~5는2워드임을 확인. 인자의 의미와 시간 단위는 미확정',
        'AP 훈련은 32비트 가산, 저장·불러오기는 항목마다 하위 7비트. 확인한 훈련 경로에는 실시간 AP 상한 분기가 없음',
        '웹판은 훈련 뒤 AP를 0~127에 고정한다. 7비트 저장 범위는 원본이며 고정 처리는 웹판 정책'
    ]
}
(REPO/'docs/training-followup-audit.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
# 게임에서 쓰는 사본. 명령 뜻(overlay18 0x2117BE4 훈련 부가 명령 / 0x2117F54 시설 상시 효과로 확인, Claude 2026-11-19):
#  0 포만감, 1 현재 HP(최소 1), 2 피로(0~100), 3 +0x20 값(0~100, 뜻 미확정), 4 배틀 횟수, 5 +0x40 값(0~100, 뜻 미확정)
#  6 시설 상시 효과 [간격(게임 분), 종류(0~4는 위 0~4와 같음), 값] — 간격마다 한 번 적용
(REPO/'src/data/facility-effects.json').write_text(json.dumps(supplementary,ensure_ascii=False,indent=1)+'\n',encoding='utf-8')
print(f'{len(supplementary)} supplementary tables; modes1/2 factors2/3; 11 AP fields stored as 7 bits each')
