"""원작 배틀 윗화면(타이틀 띠·테이머 이름 VS·남은 시간·발판과 HP/TP 막대) 그림을 웹 PNG로 바꾼다.

원본 (형규 PC root/battle, 2026-12-03 확인):
  - battle_bg_sub (NCGR+NSCR, 256×192): 위 정보 띠, 붉은 타이틀 띠, 이름 두 칸과 VS, 시간 칸, 노란 발판 두 개가 한 장에 그려진 배경
  - battle_obj_sub 셀 0~9: 시간 숫자(16×24, 빨간 숫자)
  - battle_sub_bar 셀 0: 막대 틀(32×16), 1 초록(HP), 2 빨강, 3 분홍(TP) 띠(25×2)
결과: web/assets/battle/hud/bg.png(256×192), digits.png(160×24), bar.png(32×22: 0~15줄 틀, 16·18·20줄 초록·빨강·분홍 띠)
사용: python tools/extract_battle_hud.py [root 폴더]. 원본 파일은 저장소에 넣지 않는다.
"""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import extract_title as art  # noqa: E402

REPO = Path(__file__).resolve().parents[1]
ROOT = Path(sys.argv[1]) if len(sys.argv) > 1 else REPO.parent / 'root'
OUT = REPO / 'web/assets/battle/hud'
OUT.mkdir(parents=True, exist_ok=True)

art.OUT = OUT
art.screen(ROOT / 'battle/battle_bg_sub', 'bg')


def cells(base, picks, gfx):
    got, write = {}, art.png
    art.png = lambda p, w, h, b: got.update({int(p.stem): (w, h, b)})
    try:
        art.cells(base, {c: str(c) for c in picks}, gfx=gfx)
    finally:
        art.png = write
    return got


def paste(dst, W, src, x, y):
    w, h, b = src
    for row in range(h):
        o = ((y + row) * W + x) * 4
        dst[o:o + w * 4] = b[row * w * 4:(row + 1) * w * 4]


digits = cells(ROOT / 'battle/battle_obj_sub', range(10), '.ncgr')
assert all(digits[i][:2] == (16, 24) for i in range(10))
rgba = bytearray(160 * 24 * 4)
for i in range(10):
    paste(rgba, 160, digits[i], i * 16, 0)
art.png(OUT / 'digits.png', 160, 24, rgba)

bar = cells(ROOT / 'battle/battle_sub_bar', range(4), '.ncgr')
assert bar[0][:2] == (32, 16)
rgba = bytearray(32 * 22 * 4)
paste(rgba, 32, bar[0], 0, 0)
for k in (1, 2, 3):
    w, h, b = bar[k]
    paste(rgba, 32, (w, 2, b[:w * 2 * 4]), 0, 14 + 2 * k)
art.png(OUT / 'bar.png', 32, 22, rgba)
print('battle HUD →', OUT)
