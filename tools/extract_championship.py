"""원본 실행 코드(root/ftc/arm9.bin)에서 챔피언십 예선·본선 라운드별 상대 팀을 뽑아 src/data/championship.txt로 만든다.

확인한 원본 코드
- 대회 표: 예선 arm9 0x020A914C, 본선 0x020A913C (16바이트: +0 라운드 수, +4 상금, +8 이름 글, +0xC 라운드 표 주소).
  배틀 준비 overlay9_10 0x21157E0: 4년 주기 칸(전역 +8)이 3이면 본선, 아니면 예선. +0xCA8 = 라운드 수, +0xC94 = 상금.
- 라운드 표(8바이트): +0 팀 수, +4 팀 배열 주소(20바이트 팀, 팀 표 0x020EC0B4와 같은 꼴).
  팀 배열은 arm9 bss(0x0210E6xx~)에 있고 초기화 함수 arm9 0x02098F94가 팀 표에서 복사해 채운다.
  그래서 이 도구는 그 함수를 unicorn으로 실행한 뒤 내용을 팀 표와 맞춰 팀 번호로 적는다.
- 상대 고르기 overlay9_10 0x2114054: 라운드(+0xCA4)의 팀 중 난수 % 팀 수로 하나. 멤버는 팀 표와 같은 NPC 표 레코드
  (능력치 0x02061DA8, 성격 +0x3C, 작전 +0x42) → 타이틀 홀더와 같은 src/data/title-holders.txt에 실린다.

사용: python tools/extract_championship.py [root 폴더]   (pip install unicorn 필요)
"""
import struct
import sys
from pathlib import Path

from unicorn import Uc, UC_ARCH_ARM, UC_MODE_ARM
from unicorn.arm_const import UC_ARM_REG_SP, UC_ARM_REG_LR

REPO = Path(__file__).resolve().parents[1]
ROOT = Path(sys.argv[1]) if len(sys.argv) > 1 else REPO.parent / 'root'
BASE, STATIC_END, BSS_END = 0x02000000, 0x020F53A0, 0x0210E8A0
TEAM, INIT = 0x020EC0B4, 0x02098F94
SERIES = [('prelim', 0x020A914C), ('final', 0x020A913C)]

arm9 = (ROOT / 'ftc/arm9.bin').read_bytes()
mu = Uc(UC_ARCH_ARM, UC_MODE_ARM)
mu.mem_map(BASE, 0x400000)
mu.mem_write(BASE, arm9[:STATIC_END - BASE])
mu.reg_write(UC_ARM_REG_SP, 0x023F0000)
mu.reg_write(UC_ARM_REG_LR, 0x02300000)
mu.emu_start(INIT, 0x02300000)
ram = bytes(mu.mem_read(BASE, BSS_END - BASE))
u32 = lambda a: struct.unpack_from('<I', ram, a - BASE)[0]
teams = {ram[TEAM - BASE + t * 20: TEAM - BASE + t * 20 + 20]: t for t in range(160)}

lines = ['# 원본 챔피언십 라운드 (tools/extract_championship.py). 손으로 고치지 말 것',
         '# series|예선 prelim·본선 final|라운드 수|상금',
         '# round|series|라운드 번호(0부터)|팀 번호들(src/data/title-holders.txt, 이 중 하나를 무작위)']
for name, at in SERIES:
    rounds, prize, _, table = (u32(at + i * 4) for i in range(4))
    lines.append(f'series|{name}|{rounds}|{prize}')
    for r in range(rounds):
        count, ptr = u32(table + r * 8), u32(table + r * 8 + 4)
        nos = [teams[ram[ptr - BASE + k * 20: ptr - BASE + k * 20 + 20]] for k in range(count)]
        lines.append(f'round|{name}|{r}|{",".join(map(str, nos))}')
out = REPO / 'src/data/championship.txt'
out.write_text('\n'.join(lines) + '\n', encoding='utf-8', newline='\n')
print(out.read_text(encoding='utf-8'))
