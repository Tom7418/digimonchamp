"""원본 실행 코드(root/ftc/arm9.bin)의 디지몬 표에서 속성·종족을 뽑아 src/data/species.txt로 만든다.

사용법 (Windows PowerShell):
    python tools/extract_species.py "C:\\Users\\TEST OS\\OneDrive\\Desktop\\root"

표 위치와 형식 (확인한 것만):
  - arm9.bin 0xC0CB0부터 132바이트씩 216종. 순서는 root/ui/txt/db_txt_list_txt.dat의 이름 순서와 같다.
  - +0  u32  (미확인)
  - +4  포인터 3개: 영문 이름(AGUMON), 그림 파일 이름(m201_agumon), 일본어 이름. 주소 - 0x02000000 = 파일 위치
  - +16 u32 세대 (1 유년기1 ~ 6 궁극체)
  - +20 u32 속성: 0 없음(유년기), 1 백신, 2 바이러스, 3 데이터, 4 프리
  - +28 u32 종족 비트: 1 짐승, 2 기계, 4 벌레풀, 8 새, 16 용, 32 물, 64 성, 128 암흑 (0은 유년기1)
  아래는 값은 확인했지만 뜻은 추정이다 (형규 지시로 추정한 역할대로 쓴다):
  - +32 u8  배 크기(포만감 칸 수): 세대별 고정 6·8·10·14·18·24. 배고픔 판정 overlay18 0x211A3C8(포만감 < 이 값÷2), 새 개체 포만감 = 이 값÷5×4(arm9 0x02061608)
  - +33 u8  사육 용량 G (+34 체중도 같은 값): 진화(overlay18 0x2116438)·배틀 후 받기(overlay19 0x21117F4)·사냥 포획(overlay0 0x21105C0)이
            '다른 디지몬 합 + 이 디지몬 ≤ 랭크 용량'으로 검사. +34는 개체 +0x10(체중, arm9 0x02061638)으로 들어가 타이틀 체중 조건과 비교 (2026-12-25 확인)
  - +44 u32 세대 지속 시간(분): 1440·5760·11520·17280·24480·30240 (1·4·8·12·17·21일)
  - +48 f32 이동 속도 배율 0.8~1.1
  - +52 u16×4, +60 u8×2 능력치 곡선 인덱스 6개 (HP·TP·공격·방어·지능·민첩, 코드 추적으로 확인)
  +36~43 각성·수면 범위는 overlay18 수면 진입/종료에서 확인(tools/audit_life_cycle.py).
  - +116 u8 로프 크기 등급 1~3 (궁극체·알은 0 = 로프로 못 잡음), +117 u8 로프 힘 등급 1~2.
    overlay9_0 0xA4E4(체력 감소 속도 표 열 선택), 0x9D88(힘 2면 로프 게이지가 더 빨리 준다)에서 확인. 뜻(크기·힘)은 추정.
  - +108 u8 시대: 1 초기에 발견된 디지몬, 2 펜듀럼 시절, 3 둘 다, 0 그 밖. 타이틀 참가 조건 표 +36과 비교한다
    (arm9 0x02091A2C: 조건이 0이면 통과, 같거나 종이 3이면 통과). 실행 코드 오프셋은 +0x68
  - +118~+129 u8×12 사냥 아이템 내성 등급 0~3. overlay9_0 0x2112618(야생 디지몬, 번호 n)이 n=1~12를 +118~+129로 읽는다
    (n=0은 +116 로프 크기). 확인한 번호: 2 폭탄 대미지, 4 고기 먹기, 5 라이트, 6 미끼, 7 마인 대미지, 8 수면, 9 독, 10 마비, 11 눈가리기, 12 마그넷.
    1 샷 멈춤은 overlay9_0 0x2125E60이 직접 읽고, 3번(+120)은 원작 어디에서도 읽지 않는다(2026-12-25 확인).
    등급 1(0도 1로 친다)이 가장 잘 듣고 3이 가장 안 듣는다. 자세한 값은 src/core/hunt.ts 'ITEM_RESIST'.
  나머지 칸(+0, +33~34, +62~, +84~, +130~)은 아직 쓰지 않는다.
원본 글은 저장소에 옮기지 않는다. 이 파일에는 이름과 분류 값만 쓴다.
"""
import struct, sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
ROOT = Path(sys.argv[1]) if len(sys.argv) > 1 else REPO.parent / 'root'
TABLE, SIZE, COUNT, BASE = 0xC0CB0, 132, 216, 0x02000000
ATTR = {0: '없음', 1: '백신', 2: '바이러스', 3: '데이터', 4: '프리'}
FAMILY = {0: '없음', 1: '짐승', 2: '기계', 4: '벌레풀', 8: '새', 16: '용', 32: '물', 64: '성', 128: '암흑'}
# 같은 이름이 둘인 종과 표기가 다른 종 → 이 저장소(src/data/evolutions.txt)의 이름
RENAME = {
    'GARURUMON_VI': '가루몬(흑)', 'WEREGARURUMON_VI': '워가루몬(흑)', 'METALGARURUMON_VI': '메탈가루몬(흑)',
    'METALGREYMON_VI': '메탈그레이몬(청)', 'COREDRAMON_TEN': '코어드라몬(청)', 'COREDRAMON_TI': '코어드라몬(녹)',
    'DELUMON': '뿌띠몬', 'HOUOUMON': '페닉스몬',
}

arm9 = (ROOT / 'ftc/arm9.bin').read_bytes()
# 글 파일 형식: 'utf-16<>\n' + 개수 + '<>\n' 뒤에 UTF-16LE 문자열이 1바이트 '<>\n'으로 이어진다 (tools/extract_text.py)
parts = (ROOT / 'ui/txt/db_txt_list_txt.dat').read_bytes().split(b'<>\n')
names = [p.decode('utf-16-le', 'replace').rstrip('\0').strip() for p in parts[2:2 + COUNT]]

def cstr(pointer):
    o = pointer - BASE
    return arm9[o:arm9.index(b'\0', o)].decode('ascii')


lines = ['# 원본 실행 코드의 디지몬 표에서 뽑은 속성·종족 (tools/extract_species.py). 손으로 고치지 말 것',
         '# 이름|속성|종족|세대|원본 영문 이름|배 크기(+32)|세대 지속 분|능력치 곡선 인덱스(HP,TP,공격,방어,지능,민첩)|속도 배율|각성 범위|수면 범위|타입 번호(+24, 타이틀 참가 조건에 쓰임)|로프 크기 등급(+116)|로프 힘 등급(+117)|내성 곡선 인덱스(+64~68: 열,추위,빛,어둠,천둥 — 피해 계산의 속성 1~5 순서)|시대(+108: 0 그 밖, 1 초기, 2 펜듀럼, 3 둘 다 — 타이틀 참가 조건 0x02091A2C)|기본 가격(실행 코드 레코드 +0x80 = 이 표의 다음 132바이트 +0. NPC 매입 제안 overlay9_18 0x21290BC)|사냥 아이템 내성 등급(+118~+129, 12칸)|사육 용량·체중 G(+33)']
for i in range(COUNT):
    rec = arm9[TABLE + i*SIZE: TABLE + (i+1)*SIZE]
    english = cstr(struct.unpack_from('<I', rec, 4)[0])
    stage, attr, kind, family = struct.unpack_from('<4I', rec, 16)
    stats = list(struct.unpack_from('<4H', rec, 52)) + list(rec[60:62])
    speed = round(struct.unpack_from('<f', rec, 48)[0], 2)
    # overlay18 b888에서 수면 동작13과 +40/+42 범위, b984에서 +36/+38 범위를 사용.
    # 배우 객체의 표 포인터는 이 rec의 +4를 가리키므로 실행 코드의 오프셋은 각각 -4다.
    awake = struct.unpack_from('<2H', rec, 36)
    sleep = struct.unpack_from('<2H', rec, 40)
    lines.append('|'.join([RENAME.get(english, names[i]), ATTR[attr], FAMILY[family], str(stage), english,
                           str(rec[32]), str(struct.unpack_from('<I', rec, 44)[0]), ','.join(map(str, stats)), str(speed),
                           ','.join(map(str, awake)), ','.join(map(str, sleep)), str(kind), str(rec[116]), str(rec[117]), ','.join(map(str, rec[64:69])), str(rec[108]), str(struct.unpack_from('<I', arm9, TABLE + (i + 1) * SIZE)[0]), ','.join(map(str, rec[118:130])), str(rec[33])]))
out = REPO / 'src/data/species.txt'
out.write_text('\n'.join(lines) + '\n', encoding='utf-8', newline='\n')
print(len(lines) - 2, '종 →', out)
