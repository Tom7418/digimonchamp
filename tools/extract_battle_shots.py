"""배틀 직선 탄(피할 수 있는 기술) 값과 디지몬 몸 상자를 뽑아 src/data/battle-shots.json으로 만든다.

확인한 원본 코드 (2026-12-10)
- 기술 기록 arm9 0x020D02CC(104바이트): +0x1C 연출 스크립트(0x2123EE0 연출 없음, 0x212416C 필살기 확대 연출),
  +0x28 움직임 스크립트. 스크립트는 arm9 스택 VM(실행 0x2053E48, 명령 표 0x20BD528)이 돌린다.
- 움직임 스크립트 시작 overlay19 0x211FF8C: 인자 14개 — 탄 그림 2장, 시전자, 공격 물체, +0x08 속도(÷100 px/프레임),
  +0x38, +0x2C·+0x2D 발사광 위치, +0x2E 발사광 배율(÷100), +0x32·+0x33 탄 위치, +0x34 탄 배율(÷100), 겨눈 점(대상 몸 상자 가운데).
- 공용 직선 탄 0x21285EE: 시전자 위치 + 탄 위치(보는 방향으로 뒤집음)에서 겨눈 점으로 방향을 정해 속도만큼 곧게 날아간다.
  매 프레임 상대편 배우 전체와 상자가 겹치는지 본다(0x2120F84 → 0x2120FB8, 같은 편 제외·혼란이면 편을 가리지 않음, 상자 0x211F16C).
  겹치면 그 배우가 맞고(0x2118170) 탄이 사라진다. 화면(416×272) 밖으로 나가면(0x21219D8) 빗나감.
- 몸 상자는 원본에서 지금 그림 칸의 OAM 크기다. 웹판은 대기 자세(동작 0 첫 칸)의 불투명 상자로 대신한다(웹판 근사).
- 탄 상자는 탄 그림 칸 크기 × 탄 배율 (web/assets/battle/skill-effects.js, tools/extract_battle_skill_effects.py가 만든 값).

사용: python tools/extract_battle_shots.py [root 폴더]
"""
import json
import struct
import subprocess
import sys
from pathlib import Path

from PIL import Image

REPO = Path(__file__).resolve().parents[1]
ROOT = Path(sys.argv[1]) if len(sys.argv) > 1 else REPO.parent / 'root'
arm9 = (ROOT / 'ftc/arm9.bin').read_bytes()
REC, SIZE = 0xD02CC, 104
PLAIN, STRAIGHT = 0x2123EE0, 0x21285EE

skills = json.loads((REPO / 'src/data/battle-skills.json').read_text(encoding='utf-8'))
added = json.loads((REPO / 'src/data/added-digimon.json').read_text(encoding='utf-8'))
records = sorted({s['record'] for v in skills.values() for s in v['skills']}
                 | {s['record'] for k, v in added.items() if k != '_note' for s in v['skills']['skills']})

# 탄 그림 칸 크기 (웹 효과 자료)
node = r"""
const fs=require('fs'),vm=require('vm');const c={window:{}};c.self=c.window;
for(const f of ['assets/battle/skill-effects.js','assets/sprites.js','assets/animations.js','assets/hd/hd-sprites.js','assets/added-sprites.js'])vm.runInNewContext(fs.readFileSync('web/'+f,'utf8'),c);
const D=c.window.BATTLE_SKILL_EFFECTS,A=c.window.DIGIMON_ANIMATIONS;
const cells={};for(const [r,d] of Object.entries(D.records)){if(!d.flight)continue;const b=D.banks[d.flight[0]],s=b.sequences[d.flight[1]];
 cells[r]=s.frames.map(f=>b.cells[f[0]]).reduce((m,c)=>({w:Math.max(m.w,c.w),h:Math.max(m.h,c.h)}),{w:0,h:0});}
const sprites=c.window.SPRITES.filter(m=>m.name&&A.sprites[m.id]!==undefined).map(m=>({id:m.id,scale:m.sheetScale??1,name:m.name,width:m.width,height:m.height,cx:m.cx??m.width/2,baseline:m.baseline??m.height,body:m.body,cell:A.banks[A.sprites[m.id]][0].frames[0][0]}));
process.stdout.write(JSON.stringify({cells,sprites}));
"""
web = json.loads(subprocess.run(['node', '-e', node], cwd=REPO, capture_output=True, encoding="utf-8", check=True).stdout)

shots = {}
for r in records:
    rec = arm9[REC + r * SIZE: REC + (r + 1) * SIZE]
    if struct.unpack_from('<I', rec, 0x1C)[0] != PLAIN or struct.unpack_from('<I', rec, 0x28)[0] != STRAIGHT:
        continue
    speed = struct.unpack_from('<H', rec, 0x08)[0] / 100
    ox, oy = struct.unpack_from('<bb', rec, 0x32)
    scale = struct.unpack_from('<H', rec, 0x34)[0] / 100
    cell = web['cells'].get(str(r), {'w': 8, 'h': 8})
    shots[str(r)] = {'speed': speed, 'offset': [ox, oy], 'half': [cell['w'] * scale / 2, cell['h'] * scale / 2]}

# 몸 상자: 대기 자세 첫 칸의 불투명 영역 → [왼쪽, 오른쪽, 위, 배율] (cx·발끝 줄 기준 도트 px, 그림은 왼쪽을 본다).
# 배율은 배틀 화면이 그 종을 그리는 크기(web/battle-map.js spriteScale, 도트 1px = 경기장 몇 단위)와 같다
VIEW = 0.75
boxes = {}
for m in web['sprites']:
    png = REPO / 'web/assets' / ('hd' if m['scale'] > 1 else '') / f"{m['id']}.png"
    if not png.exists() or m['name'] in boxes:
        continue
    scale = m['scale']
    w, h = m['width'], m['height']
    x0 = m['cell'] * w * scale
    with Image.open(png) as im:
        alpha = im.crop((x0, 0, x0 + w*scale, h*scale)).convert('RGBA').getchannel('A')
    if scale > 1:
        alpha = alpha.resize((w, h), Image.Resampling.BOX)
    box = alpha.point(lambda a: 255 if a >= 128 else 0).getbbox()
    if not box:
        continue
    l, t, rr, _ = box
    k = min(1 / VIEW, 80 / (max(1, m['baseline'] or 60) * VIEW), 80 / (max(1, m['body'] or 40) * VIEW))
    boxes[m['name']] = [round(l - m['cx'], 1), round(rr - m['cx'], 1), round(t - m['baseline'], 1), round(k, 4)]

out = REPO / 'src/data/battle-shots.json'
out.write_text(json.dumps({'_note': '직선 탄 기술(연출 없음 + 공용 직선 탄 스크립트 0x21285EE)과 몸 상자. tools/extract_battle_shots.py',
                           'arena': [416, 272], 'view': VIEW, 'shots': shots, 'boxes': dict(sorted(boxes.items()))},
                          ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
print(out, len(shots), 'shots', len(boxes), 'boxes')
