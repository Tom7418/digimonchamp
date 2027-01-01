"""원작 챔피언십 우승 축하 화면(overlay9_2)을 웹판 그림으로 변환한다. ROM은 저장하지 않는다.

사용법 (Windows PowerShell):
    python tools/extract_winner.py "C:\\Users\\TEST OS\\OneDrive\\Desktop\\root"

원본 근거 (overlay9_2, 2027-01-02 확인. 움직임은 web/winner-scene.js에 옮겼다)
- 위 화면: 하늘 ui/winner_top_bg2 위에 '우승을 축하합니다!' ui/winner_top_bg1(팔레트 0번 = 투명).
- 아래 화면: 경기장 field_bm11_01(돔 스타디움, 웹판 battle/maps/10.png), 카메라 왼쪽 위 (66, 38).
- 꽃가루 ui/winner_parts_main·sub: 셀 6개, 동작 0 = 셀 0·1·2·1, 동작 1 = 셀 3·4·5·4, 한 칸 15프레임(nanr).
  위·아래 화면 그림이 같아 confetti.png 한 장으로 쓴다.
"""
import hashlib
import json
import sys
from pathlib import Path

import extract_title as art
from extract_prize import grab

REPO = Path(__file__).resolve().parents[1]
ROOT = Path(sys.argv[1]) if len(sys.argv) > 1 else REPO.parent / 'root'
UI, OUT = ROOT / 'ui', REPO / 'web/assets/ui/winner'


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    art.png(OUT / 'sky.png', *grab(lambda: art.screen(UI / 'winner_top_bg2', 'x'))[0])
    w, h, banner = grab(lambda: art.screen(UI / 'winner_top_bg1', 'x'))[0]
    clear, out = banner[:3], bytearray(banner)
    for i in range(0, len(out), 4):
        if out[i:i + 3] == clear:
            out[i:i + 4] = b'\0\0\0\0'
    art.png(OUT / 'banner.png', w, h, out)
    strips = []
    for name, gfx in (('main', '.ncbr'), ('sub', '.ncgr')):
        cells = grab(lambda: art.cells(UI / f'winner_parts_{name}', {n: str(n) for n in range(6)}, gfx=gfx, box=(-32, -32, 64, 64)))
        assert len(cells) == 6 and all(c[:2] == (64, 64) and any(c[2]) for c in cells)
        strips.append(b''.join(b''.join(c[2][y * 256:(y + 1) * 256] for c in cells) for y in range(64)))
    assert strips[0] == strips[1], '위·아래 화면 꽃가루 그림이 같아야 한 장으로 쓴다'
    art.png(OUT / 'confetti.png', 384, 64, strips[0])
    files = [UI / f'{s}{e}' for s, es in (('winner_top_bg1', ('.nscr', '.ncgr', '.nclr')), ('winner_top_bg2', ('.nscr', '.ncgr', '.nclr')),
                                          ('winner_parts_main', ('.ncer', '.ncbr', '.nclr', '.nanr')), ('winner_parts_sub', ('.ncer', '.ncgr', '.nclr', '.nanr'))) for e in es] + [ROOT / 'ftc/overlay9_2']
    (REPO / 'docs/winner-art-audit.json').write_text(json.dumps({'source_sha256': {p.relative_to(ROOT).as_posix(): hashlib.sha256(p.read_bytes()).hexdigest() for p in files}}, indent=2) + '\n', encoding='utf-8', newline='\n')
    print('우승 화면 그림 3장')


if __name__ == '__main__':
    main()
