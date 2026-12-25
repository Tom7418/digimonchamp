"""프리 배틀 상대 목록 판(원작 training/schedule_obj_main + team_list_plate_scene.nxr)을 웹판 그림으로 변환한다. ROM은 저장하지 않는다.
python tools/extract_battle_plate.py <원본 root>

원본 확인 (2026-12-25):
- 판 배치 training/team_list_plate_scene.nxr: 판(base, 시퀀스 10 = 셀 23, 200×48, 원점 가운데), 팀 이름 글(0, −14, 가운데 맞춤 0x020882A4),
  RANK(시퀀스 12, −78, 0), 동전(14, 4, 0), 돈 다섯 자리(4, 19·28·37·46·55, −1), bit(11, 65, −1),
  별 10개(13): n번째 별 x = −50 + 4n, 홀수 번째 y = 1, 짝수 번째 y = 6.
- 그리는 코드 arm9 0x02088380: 별 수 = 팀 레벨, n번째 별 색 = 시퀀스 13의 (n−1)÷2번째 칸(0x020884B8: 파랑·하늘·연두·노랑·빨강 둘씩),
  판 팔레트 = 4 + (별 수 − 1)÷2(0x02088504 → 0x02046790: 초록·파랑·보라·빨강·금색), 돈은 다섯 자리 앞 0을 숨김(0x0207ED84).
"""
import json, struct, sys
from pathlib import Path
import extract_title as art

root = Path(sys.argv[1])
repo = Path(__file__).resolve().parents[1]
out = repo / 'web/assets/ui/battle-plate'
out.mkdir(parents=True, exist_ok=True)
base = root / 'training/schedule_obj_main'
nxr = (root / 'training/team_list_plate_scene.nxr').read_bytes()
assert b'schedule_obj_main' in nxr and b'star_10' in nxr
orig_palette = art.palette


def grab(cell, row=None, name='x'):
    cap = {}
    write = art.png
    art.png = lambda p, w, h, b: cap.__setitem__('img', (w, h, bytes(b)))
    if row is not None:
        art.palette = lambda path: (lambda p: [p[row * 16 + (i % 16)] for i in range(len(p))])(orig_palette(path))
    try:
        art.cells(base, {cell: name})
    finally:
        art.png = write
        art.palette = orig_palette
    return cap['img']


def save(name, img):
    w, h, b = img
    write = art.png
    write(out / f'{name}.png', w, h, bytearray(b))


for band in range(5):  # 판 팔레트 4~8
    save(f'plate_{band + 1}', grab(23, 4 + band))
for color in range(5):  # 별 셀 26~30
    save(f'star_{color + 1}', grab(26 + color))
for digit in range(10):  # 숫자 셀 5~14
    save(f'digit_{digit}', grab(5 + digit))
save('rank', grab(25))
save('bit', grab(24))
save('coin', grab(31))
layout = {'plate': {'w': 200, 'h': 48, 'cx': 99, 'cy': 24}, 'name': {'y': -14}, 'rank': [-78, 0, 32, 16], 'coin': [4, 0, 16, 16],
          'digits': [[19 + 9 * i, -1, 16, 16] for i in range(5)], 'bit': [65, -1, 24, 16],
          'stars': [[-50 + 4 * n, 1 if n % 2 else 6, 8, 8] for n in range(1, 11)]}
(out / 'layout.json').write_text(json.dumps(layout) + '\n', encoding='utf-8')
print('battle plate:', sorted(p.name for p in out.glob('*.png')))
