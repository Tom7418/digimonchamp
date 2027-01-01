"""원작 타이틀 메달 보기 화면(데이터베이스 → 타이틀)을 웹판 그림과 배치표로 변환한다. ROM은 저장하지 않는다.

사용법 (Windows PowerShell):
    python tools/extract_prize.py "C:\\Users\\TEST OS\\OneDrive\\Desktop\\root"

원본 근거 (overlay9_16, 2027-01-01 확인)
- 0x21106A4 화면 준비: 목록 화면 database/prize_bg_main, 정보 화면 database/prize_bg_sub.
- 배치표 0x2112EDC: 11줄 × 6칸 u32, 값은 메달 번호(1~61, item_badge 번호), 0xFFFFFFFF는 빈 칸.
- 0x210F980 그리기: 메달 왼쪽 위 x = 32 + 칸 × 32 (홀수 줄은 +16), y = 스크롤 + 줄 × 32.
  테이머 +0xC0 + 8 × (번호 - 1)이 0이 아닌 것, 곧 딴 메달만 그린다.
- 0x2110C6C: 끌어서 세로로 움직이고 놓으면 미끄러진다(최대 32, 4틱마다 1씩 줄어듦).
- 커서 prize_icon_cursol.ncer 셀 0~3(40×40, 메달보다 사방 4칸 큼), nanr 순서 0·1·2·3·2·1 각 9틱.
- 정보 화면 prize_sub_scene.nxr: 이름 (128,50) 가운데, 설명 (72,94), 안내 (40,107), 메달 (48,122) 가운데.
- 글: txt_list #648 아직 타이틀을 획득하지 못했습니다 / #1808 보고싶은 타이틀을 선택하십시오.
"""
import contextlib
import hashlib
import io
import json
import struct
import sys
from pathlib import Path

import extract_title as art

REPO = Path(__file__).resolve().parents[1]
ROOT = Path(sys.argv[1]) if len(sys.argv) > 1 else REPO.parent / 'root'
DB, OUT = ROOT / 'database', REPO / 'web/assets/ui/prize'
OVERLAY, BASE, TABLE, ROWS, COLS = ROOT / 'ftc/overlay9_16', 0x210E8A0, 0x2112EDC, 11, 6


def grab(fn):
    """extract_title의 그리기 함수를 파일로 쓰지 않고 그림 목록으로 받는다"""
    got, write = [], art.png
    art.png = lambda p, w, h, b: got.append((w, h, bytes(b)))
    try:
        with contextlib.redirect_stdout(io.StringIO()):
            fn()
    finally:
        art.png = write
    return got


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for stem, name in (('prize_bg_main', 'list'), ('prize_bg_sub', 'info')):
        art.png(OUT / f'{name}.png', *grab(lambda: art.screen(DB / stem, 'x'))[0])
    frames = grab(lambda: art.cells(DB / 'prize_icon_cursol', {n: str(n) for n in range(4)}))
    assert len(frames) == 4 and all(f[:2] == (40, 40) for f in frames)
    order = [0, 1, 2, 3, 2, 1]
    strip = b''.join(b''.join(frames[n][2][y * 160:(y + 1) * 160] for n in order) for y in range(40))
    art.png(OUT / 'cursor.png', 240, 40, strip)
    table = struct.unpack_from(f'<{ROWS * COLS}I', OVERLAY.read_bytes(), TABLE - BASE)
    rows = [[0 if v == 0xFFFFFFFF else v for v in table[r * COLS:(r + 1) * COLS]] for r in range(ROWS)]
    assert sorted(v for r in rows for v in r if v) == list(range(1, 62)), '메달 61개가 한 번씩 나오지 않는다'
    (REPO / 'web/assets/prize-layout.js').write_text(
        '// 원작 타이틀 메달 화면의 배치표 (tools/extract_prize.py가 overlay9_16 0x2112EDC에서 뽑음 — 손으로 고치지 않는다). 0은 빈 칸\n'
        'window.PRIZE_ROWS=' + json.dumps(rows, separators=(',', ':')) + ';\n', encoding='utf-8', newline='\n')
    files = [DB / f'{s}{e}' for s, es in (('prize_bg_main', ('.nscr', '.ncgr', '.nclr')), ('prize_bg_sub', ('.nscr', '.ncgr', '.nclr')),
                                          ('prize_icon_cursol', ('.ncer', '.ncbr', '.nclr', '.nanr')), ('prize_sub_scene', ('.nxr',))) for e in es] + [OVERLAY]
    (REPO / 'docs/prize-art-audit.json').write_text(json.dumps({'source_sha256': {p.relative_to(ROOT).as_posix(): hashlib.sha256(p.read_bytes()).hexdigest() for p in files}}, indent=2) + '\n', encoding='utf-8', newline='\n')
    print('메달 화면 그림 3장, 배치표 61칸')


if __name__ == '__main__':
    main()
