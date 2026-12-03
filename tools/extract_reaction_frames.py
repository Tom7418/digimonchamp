"""배틀 맞은 쪽 반응에 쓰는 종별 값 → src/data/reaction-frames.json

원본 반응 상태(overlay19 0x02116890)가 종마다 다르게 쓰는 두 값:
- burn: 반응 7(불탐·감전)은 그 종의 26번 동작이 끝날 때(0x020470DC: 배우 +0x7C == 0) 바닥으로 돌아간다 → 26번 동작 길이(1/60초 프레임)
- spin: 반응 6(돌며 날아감)은 시작할 때 높이를 지금 셀 높이 ÷ 3(반올림)으로 띄우고(0x02116A20),
  매 프레임 (48 − min(셀 높이, 48) × 2 / 3) × 256씩 돈다(0x02116BC0, 65536 = 한 바퀴). 셀 높이 = NCER 셀 테두리 최대 Y − 최소 Y(0x0204722C)
  → 38번 동작 첫 셀의 높이

원작 종은 root/digimon/<시트>_main.ncer의 셀 테두리, 웹판 추가 종(xNNN)은 1배 시트에서 그 칸의 불투명 범위 높이(웹판 근사).
26번 길이와 38번 첫 셀은 web/assets/animations.js·added-sprites.js를 node로 읽어 얻는다.

사용: python tools/extract_reaction_frames.py [root 폴더]
"""
import json
import struct
import subprocess
import sys
from pathlib import Path

from PIL import Image

REPO = Path(__file__).resolve().parents[1]
ROOT = Path(sys.argv[1]) if len(sys.argv) > 1 else REPO.parent / 'root'

NODE = r"""
const fs=require('fs'),vm=require('vm');const c={window:{}};vm.createContext(c);
for(const f of ['assets/sprites.js','assets/animations.js','assets/added-sprites.js','animation.js'])vm.runInContext(fs.readFileSync('web/'+f,'utf8'),c);
vm.runInContext('globalThis.P=window.createAnimationPlayer(window.DIGIMON_ANIMATIONS)',c);
const out={};
for(const s of c.window.SPRITES){
  if(!/^[mx]\d/.test(s.id))continue;
  const seq=c.window.DIGIMON_ANIMATIONS.banks[c.window.DIGIMON_ANIMATIONS.sprites[s.id]]?.[38];
  out[s.id]={name:s.name,width:s.width,height:s.height,burn:Math.round(c.P.duration(s.id,'seq_26')*60),spinCell:seq?seq.frames[0][0]:0};
}
console.log(JSON.stringify(out));
"""


def ncer_heights(path):
    c = path.read_bytes()
    count, kind, offset = struct.unpack_from('<HHI', c, 24)
    if not kind:
        return None
    bank = 24 + offset
    return [struct.unpack_from('<h', c, bank + i * 16 + 10)[0] - struct.unpack_from('<h', c, bank + i * 16 + 14)[0] for i in range(count)]


def png_height(sheet, w, h, cell):
    im = Image.open(sheet).convert('RGBA').crop((cell * w, 0, cell * w + w, h))
    box = im.getchannel('A').getbbox()
    return box[3] - box[1] if box else h


sprites = json.loads(subprocess.run(['node', '-e', NODE], cwd=REPO, capture_output=True, text=True, check=True).stdout)
result = {}
for sid, s in sprites.items():
    ncer = ROOT / 'digimon' / f'{sid}_main.ncer'
    heights = ncer_heights(ncer) if ncer.exists() else None
    if heights:
        cell_h = heights[s['spinCell']]
    else:
        cell_h = png_height(REPO / 'web/assets' / f'{sid}.png', s['width'], s['height'], s['spinCell'])
    result[s['name']] = {'burn': s['burn'], 'spinHeight': cell_h}

out = REPO / 'src/data/reaction-frames.json'
out.write_text(json.dumps(dict(sorted(result.items())), ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
print(out, len(result))
