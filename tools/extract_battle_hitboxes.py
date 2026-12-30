"""배틀 일반 공격의 판정 상자를 뽑아 src/data/battle-hitboxes.json으로 만든다.

확인한 원본 코드 (2026-12-30)
- 공격 판정 overlay19 0x2120FB8: 공격하는 배우의 '지금 그림 칸' 상자(arm9 0x20472EC(셀, 1) — NCER 셀 기록의
  경계 사각형 +8 maxX, +0xA maxY, +0xC minX, +0xE minY. 좌우 뒤집기·배율을 반영)를 가져와
  · 보는 쪽으로 폭/4만큼 옮기고 (+0x6DC == 1이면 +, 아니면 −)
  · 위아래를 높이/8씩 늘린 뒤 (top -= (bottom-top)/8, bottom += (bottom-top')/8)
  여섯 배우의 지금 그림 칸 상자와 겹치는지 본다(0x211F16C: 위치 + 상자, 세로는 y − 높이 z).
  맞힌 뒤에도 다음 배우를 계속 검사한다(맞은 배우 목록). 같은 편은 건너뛰고, 혼란이면 편을 가리지 않는다.
- NCER 경계 사각형은 OAM 조각(8픽셀 단위 크기)을 감싸므로 실제 그림보다 몇 픽셀 크다.

웹판 근사
- 원작 216종: 원본 NCER 셀 기록의 경계 사각형을 그대로 쓴다(이 도구가 원본 폴더의 digimon/*_main.ncer를 읽는다).
- 웹판 추가 디지몬(원본 셀 없음): HD 시트를 1배로 줄인 불투명 상자에 원작 216종의 '셀 상자 − 그림 상자' 여유분
  가운데값(왼 2·오른 2·위 3·아래 1px, 이 도구가 원작 종으로 다시 잰다)을 더한다. (형규 지적 2026-12-30: 8px 올림은 공격 상자가 너무 길었다)
- 공격 상자 = 일반 공격(동작 10번)의 때리는 칸(첫 칸과 그림이 달라지는 첫 칸, 추가 디지몬은 hitCell) — strike.
- 맞는 쪽 상자 = 그 순간 자세의 칸(원본과 같음). 엔진이 자세를 고를 수 있게 배틀에서 쓰는 동작(SEQS)의 칸 순서·유지 틱과
  칸마다 상자를 함께 넣는다 — c(칸 상자 목록), s(동작 번호 → [반복 여부, [[칸 상자 번호, 틱], ...]]).
- 값은 도트 px, (cx, 발끝 줄) 기준, 그림이 왼쪽을 볼 때의 [왼쪽, 오른쪽, 위, 아래].

사용: python tools/extract_battle_hitboxes.py [root 폴더]
"""
import json
import math
import struct
import subprocess
import sys
from pathlib import Path

from PIL import Image

REPO = Path(__file__).resolve().parents[1]
ROOT = Path(sys.argv[1]) if len(sys.argv) > 1 else REPO.parent / 'root'
SIZES = (((8, 8), (16, 16), (32, 32), (64, 64)),
         ((16, 8), (32, 8), (32, 16), (64, 32)),
         ((8, 16), (8, 32), (16, 32), (32, 64)))

node = r"""
const fs=require('fs'),vm=require('vm');const c={window:{}};c.self=c.window;
for(const f of ['assets/sprites.js','assets/animations.js','assets/hd/hd-sprites.js','assets/added-sprites.js'])vm.runInNewContext(fs.readFileSync('web/'+f,'utf8'),c);
const S=c.window.SPRITES,A=c.window.DIGIMON_ANIMATIONS;
const hitFrame=(seq)=>{if(!seq)return null;if(seq.hitCell!=null)return seq.hitCell;const f=seq.frames;const i=f.findIndex(([x])=>x!==f[0][0]);return f[i<0?0:i][0];};
const SEQS=[0,1,2,5,6,7,8,9,10,13,15,26,34,37,38];
process.stdout.write(JSON.stringify(S.filter(m=>m.name&&A.sprites[m.id]!==undefined&&!/^e0/.test(m.id)).map(m=>{const b=A.banks[A.sprites[m.id]];
 return {id:m.id,name:m.name,width:m.width,height:m.height,cx:m.cx??m.width/2,baseline:m.baseline??m.height,scale:m.sheetScale??1,hdOnly:!!m.hdOnly,
  strike:hitFrame(b[10]),seqs:Object.fromEntries(SEQS.filter(i=>b[i]).map(i=>[i,[b[i].loop?1:0,b[i].frames.map(([c,t])=>[c,t])]]))};})));
"""
sprites = json.loads(subprocess.run(['node', '-e', node], cwd=REPO, capture_output=True, encoding='utf-8', check=True).stdout)


def ncer_rects(path):
    """셀마다 경계 사각형 (minX, minY, maxX, maxY)와 시트 원점(OAM 전체의 왼쪽 위)."""
    c = path.read_bytes()
    count, kind, offset, _ = struct.unpack_from('<HHII', c, 24)
    stride = 16 if kind else 8
    bank = 24 + offset
    oams = bank + count * stride
    rects, union = [], []
    for i in range(count):
        n, _, off = struct.unpack_from('<HHI', c, bank + i * stride)
        objs = []
        for j in range(n):
            a, b, _d = struct.unpack_from('<HHH', c, oams + off + j * 6)
            shape = a >> 14
            if shape == 3:
                continue
            w, h = SIZES[shape][b >> 14]
            x = b & 511
            y = a & 255
            if x >= 256: x -= 512
            if y >= 128: y -= 256
            objs.append((x, y, x + w, y + h))
        u = (min(o[0] for o in objs), min(o[1] for o in objs), max(o[2] for o in objs), max(o[3] for o in objs)) if objs else (0, 0, 0, 0)
        union.append(u)
        if kind:
            mx, my, nx, ny = struct.unpack_from('<hhhh', c, bank + i * stride + 8)
            rects.append((nx, ny, mx, my))
        else:
            rects.append(u)
    left = min(u[0] for u in union if u[2] > u[0])
    top = min(u[1] for u in union if u[3] > u[1])
    return rects, left, top


def rel(rect, left, top, m):
    l, t, r, b = rect
    return [l - left - m['cx'], r - left - m['cx'], t - top - m['baseline'], b - top - m['baseline']]


def tight(m, cell):
    png = REPO / 'web/assets' / ('hd' if m['scale'] > 1 else '') / f"{m['id']}.png"
    sc, w, h = m['scale'], m['width'], m['height']
    with Image.open(png) as im:
        alpha = im.crop((cell * w * sc, 0, (cell + 1) * w * sc, h * sc)).convert('RGBA').getchannel('A')
    if sc > 1:
        alpha = alpha.resize((w, h), Image.Resampling.BOX)
    box = alpha.point(lambda a: 255 if a >= 128 else 0).getbbox()
    if not box:
        return None
    l, t, r, b = box
    return [l - m['cx'], r - m['cx'], t - m['baseline'], b - m['baseline']]


def cells_of(m):
    return sorted({c for _loop, frames in m['seqs'].values() for c, _t in frames} | {m['strike']})


# 1) 원작 종: 원본 셀 상자, 그리고 셀 상자와 그림 상자의 차이(여유분)를 모은다
pads = {k: [] for k in 'lrtb'}
out, missing, added = {}, [], []
for m in sprites:
    if m['name'] in out or m['name'] in [a['name'] for a in added]:
        continue
    ncer = ROOT / 'digimon' / f"{m['id']}_main.ncer"
    if m['hdOnly']:
        added.append(m)
        continue
    if not ncer.exists():
        missing.append(m['id'])
        continue
    rects, left, top = ncer_rects(ncer)
    boxes = {c: rel(rects[c], left, top, m) for c in cells_of(m)}
    for c, n in boxes.items():
        t = tight(m, c)
        if t:
            pads['l'].append(t[0] - n[0]); pads['r'].append(n[1] - t[1]); pads['t'].append(t[2] - n[2]); pads['b'].append(n[3] - t[3])
    out[m['name']] = (m, boxes, 'ncer')
med = {k: sorted(v)[len(v) // 2] for k, v in pads.items()}
# 2) 추가 종: 그림 상자 + 원작 여유분 가운데값
for m in added:
    boxes = {}
    for c in cells_of(m):
        t = tight(m, c) or [-8, 8, -16, 0]
        boxes[c] = [t[0] - med['l'], t[1] + med['r'], t[2] - med['t'], t[3] + med['b']]
    out[m['name']] = (m, boxes, 'hd')


def pack(m, boxes, src):
    order = sorted(boxes)
    idx = {c: i for i, c in enumerate(order)}
    num = lambda v: int(v) if float(v).is_integer() else round(v, 1)
    return {'from': src, 'c': [[num(v) for v in boxes[c]] for c in order], 'hit': idx[m['strike']],
            's': {k: [loop, [[idx[c], t] for c, t in frames]] for k, (loop, frames) in m['seqs'].items()}}


dest = REPO / 'src/data/battle-hitboxes.json'
dest.write_text(json.dumps({'_note': '배틀 판정 상자 (원본 0x2120FB8·0x211F16C). c: 칸 상자 [왼쪽, 오른쪽, 위, 아래] 도트 px, (cx, 발끝) 기준, 왼쪽을 볼 때. '
                                     'hit: 일반 공격 때리는 칸, s: 동작 번호 → [반복, [[칸, 틱]...]]. from: ncer = 원본 셀 경계 사각형, hd = 웹판 추가(그림 상자 + 원작 여유분). '
                                     'tools/extract_battle_hitboxes.py',
                            'pad': med, 'boxes': {k: pack(*v) for k, v in sorted(out.items())}}, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
print(dest, len(out), '종', '여유분', med, '원본 없음:', missing, dest.stat().st_size, 'bytes')
