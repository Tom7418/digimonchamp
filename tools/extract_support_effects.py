"""원본 SP(지원 기술) 30종의 대상 효과 그림을 변환한다. ROM은 저장하지 않는다.
python tools/extract_support_effects.py <원본 root> [--check]

원본 확인 (2026-12-25):
- SP 기록(arm9 0x020D02CC + 번호 × 0x68, 번호 1~30)의 +0x44 = 대상 효과 그림(높은 바이트 뱅크, 낮은 바이트 − 1 = NANR 시퀀스).
  공격 기술의 '명중 그림'(impact)과 같은 칸이다. +0x54 = 대상 수(0 없음, 1 하나, 2 아군 전체).
- 효과 배우 상태 0(overlay19 0x02120518 → 0x0211FF8C)이 대상마다(+0x54가 2면 목록 전체) 이 그림을 대상 위치에 하나씩 놓는다
  (0x02120024~0x021200C4: 기록 +0x44 → 0x0211EA38 배우 만들기 → 0x02046D98 시퀀스).
- 뱅크 이름 표 overlay19 0x02134AD4(번호 − 1): 뱅크 1 = e003_battle(상태 효과와 같은 파일).
- 도발·부활α·부활β·용기(30)는 +0x44가 0이라 대상 그림이 없다.

웹판 추가 (형규 지정 2026-12-25): 회복·전원 회복(상태이상을 지움)은 원작 자료가 화염 내성과 같은 칸(0x10D)이라 '열 내성 업'이 뜬다.
원작에 '상태 회복' 글 그림이 없으므로(시퀀스 11 = 빈 칸) 원작 글꼴로 '상태이상회복'을 만들어 뱅크 'w' 시퀀스 0에 넣고 두 기술에 붙인다.
  - '회·복'은 원작 'HP회복'(셀 44) 글자를 그대로 쓰고, '상·태·이'는 같은 글꼴(획 2px, 테두리 = 채움의 8방향 1px, 7번 줄까지 연두·아래는 초록,
    원작 셀 전체에서 이 규칙이 맞는지 아래에서 검사)로 원작 '성·내·티'의 자모를 옮겨 그렸다.
"""
import argparse, contextlib, hashlib, io, json, struct
from pathlib import Path
import extract_title as art

p = argparse.ArgumentParser(description=__doc__)
p.add_argument('root', type=Path)
p.add_argument('--check', action='store_true')
a = p.parse_args()
R = Path(__file__).resolve().parents[1]
out = R / 'web/assets/battle'
arm = (a.root / 'ftc/arm9.bin').read_bytes()
ov = (a.root / 'ftc/overlay9_19').read_bytes()
base = 0x210e8a0

checks = {}
for addr, word in {0x2120024: None, 0x212002c: None}.items():
    checks[addr] = struct.unpack_from('<I', ov, addr - base)[0]
# 0x2120024 ldr r0,[sl,#0x20] / 0x212002c ldrh fp,[r0,#0x44]
assert checks[0x2120024] == 0xe59a0020, hex(checks[0x2120024])
assert checks[0x212002c] == 0xe1d0b4b4, hex(checks[0x212002c])
# 0x2120534 영역: 상태 0 → 0x211FF8C 호출
assert struct.unpack_from('<I', ov, 0x212053c - base)[0] >> 24 == 0xeb


def bank(n):
    q = struct.unpack_from('<I', ov, 0x2134ad4 - base + (n - 1) * 4)[0] - base
    return ov[q:ov.index(b'\0', q)].decode('ascii')


def decode(path, cell_count):
    b = path.read_bytes()
    count, _, seq, frames, cells = struct.unpack_from('<HHIII', b, 24)
    result = []
    for i in range(count):
        n, start, kind, mode, off = struct.unpack_from('<HHIII', b, 24 + seq + i * 16)
        values = []
        new_start = 0
        for j in range(n):
            element, ticks = struct.unpack_from('<IH', b, 24 + frames + off + j * 8)
            cell = struct.unpack_from('<H', b, 24 + cells + element)[0]
            assert cell < cell_count
            if ticks:
                if j < start:
                    new_start += 1
                values.append([cell, ticks])
        result.append({'frames': values, 'loop': mode == 2, 'start': new_start})
    return result


skills = {}
needed = {}
for sid in range(1, 31):
    off = 0xd02cc + sid * 0x68
    assert struct.unpack_from('<I', arm, off + 0x50)[0] in (2, 3)  # 지원 기록
    ref = struct.unpack_from('<H', arm, off + 0x44)[0]
    targets = struct.unpack_from('<I', arm, off + 0x54)[0]
    if not ref:
        skills[str(sid)] = {'impact': None, 'targets': targets}
        continue
    bid, seq = ref >> 8, (ref & 0xff) - 1
    needed.setdefault(bid, set()).add(seq)
    skills[str(sid)] = {'impact': [bid, seq], 'targets': targets}

entries = {}
images = []
hashes = {}
for bid, seqs in sorted(needed.items()):
    stem = bank(bid)
    path = a.root / 'common' / stem
    raw = path.with_suffix('.ncer').read_bytes()
    count, kind, off = struct.unpack_from('<HHI', raw, 24)
    stride = 16 if kind else 8
    start = 24 + off
    oams = start + stride * count
    sequences = decode(path.with_suffix('.nanr'), count)
    picks = sorted({cell for s in seqs for cell, _ in sequences[s]['frames']})
    cells = {}
    for ci in picks:
        n, _, o = struct.unpack_from('<HHI', raw, start + ci * stride)
        xy = []
        for j in range(n):
            aa, bb, _ = struct.unpack_from('<HHH', raw, oams + o + j * 6)
            if aa >> 14 != 3:
                x, y = bb & 511, aa & 255
                xy.append((x - 512 if x >= 256 else x, y - 256 if y >= 128 else y))
        cap = []
        write = art.png
        art.png = lambda _p, w, h, b: cap.append((w, h, b))
        try:
            with contextlib.redirect_stdout(io.StringIO()):
                art.cells(path, {ci: 'unused'})
        finally:
            art.png = write
        w, h, b = cap[0]
        meta = {'w': w, 'h': h, 'left': min(x for x, _ in xy), 'top': min(y for _, y in xy)}
        cells[str(ci)] = meta
        images.append((meta, b))
    entries[str(bid)] = {'name': stem, 'sequences': {str(s): sequences[s] for s in sorted(seqs)}, 'cells': cells}
    hashes[stem] = {ext: hashlib.sha256(path.with_suffix(ext).read_bytes()).hexdigest() for ext in ['.ncbr', '.ncer', '.nclr', '.nanr']}

# ---------- 웹판 추가 글 '상태이상회복' ----------
OUTLINE, LIGHT, GREEN = (0, 74, 57, 255), (230, 255, 131, 255), (139, 255, 0, 255)


def grid(meta, rgba):
    return [''.join('.' if rgba[(y * meta['w'] + x) * 4 + 3] == 0 else '#' if tuple(rgba[(y * meta['w'] + x) * 4:(y * meta['w'] + x) * 4 + 3]) == OUTLINE[:3] else 'X'
                    for x in range(meta['w'])) for y in range(meta['h'])]


def outline(fill):
    h, w = len(fill), len(fill[0])
    return [''.join('X' if fill[y][x] == 'X' else '#' if any(0 <= y + dy < h and 0 <= x + dx < w and fill[y + dy][x + dx] == 'X' for dy in (-1, 0, 1) for dx in (-1, 0, 1)) else '.'
                    for x in range(w)) for y in range(h)]


cell_grids = {ci: grid(m, b) for (m, b), ci in zip(images, [c for e in entries.values() for c in e['cells']])}
# 원작 글꼴 규칙 검사: 테두리 = 채움 8방향 1px (셀 51의 한 칸만 예외), 색은 줄 7까지 연두·8부터 초록
for ci, g in cell_grids.items():
    fill = [r.replace('#', '.') for r in g]
    assert sum(a != b for ra, rb in zip(g, outline(fill)) for a, b in zip(ra, rb)) <= 1, ci
SANG = ['........XX..', '..XX....XX..', '..XX....XX..', '.XXXX...XXXX', '.XX.XX..XX..', 'XX...XX.XX..', '............', '..XXXXXXXX..', '.XX......XX.', '.XX......XX.', '..XXXXXXXX..']
TAE = ['XXXXXX....XX', 'XX.....XX.XX', 'XX.....XX.XX', 'XX.....XX.XX', 'XXXXXX.XX.XX', 'XX.....XXXXX', 'XX.....XX.XX', 'XX.....XX.XX', 'XX.....XX.XX', 'XX.....XX.XX', 'XXXXXX.XX.XX']
I = ['.........XX', '..XXXXX..XX', '.XX...XX.XX', '.XX...XX.XX', '.XX...XX.XX', '.XX...XX.XX', '.XX...XX.XX', '.XX...XX.XX', '.XX...XX.XX', '..XXXXX..XX', '.........XX']
hp = [r.replace('#', '.') for r in cell_grids['44']]
HOE = [hp[y][27:38] for y in range(3, 14)]  # 원작 '회' (그 셀은 한 줄 아래에 있어 2~12줄로 올림)
BOK = [hp[y][42:54] for y in range(3, 14)]  # 원작 '복'
word = [SANG, TAE, I, SANG, HOE, BOK]
WW, WH, GAP = 88, 16, 3
canvas = [['.'] * WW for _ in range(WH)]
x0 = (WW - (sum(len(gl[0]) for gl in word) + GAP * (len(word) - 1))) // 2
for gl in word:
    for i, row in enumerate(gl):
        for j, ch in enumerate(row):
            if ch == 'X':
                canvas[2 + i][x0 + j] = 'X'
    x0 += len(gl[0]) + GAP
label = outline([''.join(r) for r in canvas])
rgba = bytearray(WW * WH * 4)
for y, row in enumerate(label):
    for x, ch in enumerate(row):
        if ch != '.':
            rgba[(y * WW + x) * 4:(y * WW + x) * 4 + 4] = bytes(OUTLINE if ch == '#' else LIGHT if y <= 7 else GREEN)
meta = {'w': WW, 'h': WH, 'left': -WW // 2, 'top': -15}
images.append((meta, rgba))
entries['w'] = {'name': '웹판 추가: 상태이상회복', 'sequences': {'0': {'frames': [[0, 31]], 'loop': False, 'start': 0}}, 'cells': {'0': meta}}
for sid in ('8', '9'):  # 회복·전원 회복
    skills[sid] = {**skills[sid], 'originalImpact': skills[sid]['impact'], 'impact': ['w', 0]}

W = 512
x = y = row = 0
for m, _ in images:
    if x + m['w'] + 2 > W:
        y += row + 2
        x = row = 0
    m['x'], m['y'] = x, y
    x += m['w'] + 2
    row = max(row, m['h'])
H = y + row
buf = bytearray(W * H * 4)
for m, b in images:
    for yy in range(m['h']):
        d = ((m['y'] + yy) * W + m['x']) * 4
        s = yy * m['w'] * 4
        buf[d:d + m['w'] * 4] = b[s:s + m['w'] * 4]

data = {'tickRate': 60, 'image': 'assets/battle/support-effects.png', 'skills': skills, 'banks': entries}
js = '// tools/extract_support_effects.py가 만든 파일. 손으로 고치지 말 것.\nwindow.BATTLE_SUPPORT_EFFECTS=' + json.dumps(data, separators=(',', ':')) + ';\n'
audit = {'arm9Sha256': hashlib.sha256(arm).hexdigest(), 'overlay19Sha256': hashlib.sha256(ov).hexdigest(), 'files': hashes,
         'evidence': ['SP record +0x44 = target effect (bank<<8 | seq+1), +0x54 = target count (0 none, 1 one, 2 all allies)',
                      'overlay19 0x02120518 state 0 -> 0x0211FF8C spawns the effect at each target (0x02120024..0x021200C4)',
                      'bank name table overlay19 0x02134AD4 (index-1): bank 1 = e003_battle'],
         'skills': skills}
if a.check:
    assert (out / 'support-effects.js').read_text(encoding='utf-8') == js
    print('support effects: 일치')
else:
    art.png(out / 'support-effects.png', W, H, buf)
    (out / 'support-effects.js').write_text(js, encoding='utf-8')
    (R / 'docs/support-effects-audit.json').write_text(json.dumps(audit, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print('support effects:', {k: v['impact'] for k, v in skills.items()}, 'cells', len(images), 'atlas', W, H)
