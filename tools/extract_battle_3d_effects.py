"""원작 배틀의 3D 타격 효과(root/battle/*.nsbmd + .nsbca)를 프레임 그림으로 구워 웹 배틀에 쓴다.
→ web/assets/battle/fx3d.png(아틀라스), web/assets/battle/fx3d.js(BATTLE_FX3D: 효과별 칸 크기·프레임 수·원점)

원본에서 확인한 쓰임 (overlay9_19):
- 효과 이름 표 0x02134D78: 0 hitspark_small, 1 hitspark_big, 2 s_impact_s, 3 s_impact_b, 4 earth_hit (0x0211DA2C에서 16개씩 미리 읽음)
- 0x0211E700: 타격광 hitspark — 맞은 디지몬의 종 번호가 0x48(성숙기 첫 종) 이상이면 big, 아니면 small
- 0x0211E740: s_impact — 공격한 디지몬 종 번호가 0x48 이상이면 b, 아니면 s
- 명중 처리(0x021212E8): 명중 결과 2이고 공격 기록 +0x1C가 0x0212416C(필살기 스크립트)면 s_impact, 그 밖(일반 공격 0x02123EE0)은
  기술 타격 그림(+0x44)과 hitspark(0x02121600~0x02121718)
- 0x02121CA4(필살기 스크립트의 VM 함수): 필살기면 시전자 발밑에 earth_hit 고리
- 0x02112274: circle_my(우리 편 k<3)·circle(상대) 발밑 고리를 모든 디지몬 밑에 매 프레임 그리고 돌린다
- 0x02117FB0(디지몬, 종류): 능력 강화 표시 — 2 atkup, 3 defup, 4 speedup, 5 hitup, 6~9 toleup, 900프레임(15초) 동안 몸에 그린다.
  크기는 (s, -s, -s)라 위아래가 뒤집혀 그려진다. 텍스처는 nsbta로 120프레임에 가로 4칸 흐른다(30프레임마다 같은 그림)
- 0x0211EABC/0x0211ED18: 필살기 발동(TP를 쓰는 순간) 하이퍼 연출 — 시전자 몸 가운데 hypereffect(nsbva로 마디가 차례로 보임),
  발밑 hypereffect_ring
3D는 웹에서 그리지 않으므로 정면 정사영(모델 단위 1 = 원본 화면 1px)으로 60fps 프레임을 미리 그려 둔다. 그리는 배율은 2(웹에서 반으로 줄여 씀).

사용: python tools/extract_battle_3d_effects.py [root 폴더] [apicula 실행 파일]
  apicula: https://github.com/scurest/apicula (cargo build --release)
"""
import json, struct, subprocess, sys, tempfile
from pathlib import Path
import numpy as np
from PIL import Image
sys.path.insert(0, str(Path(__file__).resolve().parent))
from render_nitro_glb import Scene, render  # noqa: E402

REPO = Path(__file__).resolve().parents[1]
ROOT = Path(sys.argv[1]) if len(sys.argv) > 1 else REPO.parent / 'root'
APICULA = sys.argv[2] if len(sys.argv) > 2 else 'apicula'
NAMES = ['hitspark_small', 'hitspark_big', 's_impact_s', 's_impact_b', 'earth_hit']
BUFFS = ['atkup', 'defup', 'speedup', 'hitup', 'toleup']
PX = 2  # 모델 단위 1 = 2px로 그림
OUT = REPO / 'web/assets/battle'
CAM = np.eye(3)
FLIP = np.diag([1.0, -1.0, -1.0])  # 강화 표시는 (s,-s,-s)로 그린다
# 이름: (뼈 애니메이션, 카메라, 배율, 반복, 텍스처 흐름 프레임 수, 보임 애니메이션)
SPEC = {n: (True, CAM, PX, False, 0, False) for n in NAMES}
SPEC.update({'circle_my': (True, CAM, PX, True, 0, False), 'circle': (True, CAM, PX, True, 0, False)})
SPEC.update({n: (False, FLIP, PX, True, 30, False) for n in BUFFS})
SPEC.update({'hypereffect': (True, CAM, 1, False, 0, True), 'hypereffect_ring': (True, CAM, PX, False, 0, False)})


def visibility(path):
    """nsbva(VIS0): 프레임마다 마디 수만큼의 비트. 0이면 그 마디를 숨긴다"""
    b = path.read_bytes()
    nf, nb = struct.unpack_from('<HH', b, 0x48)
    bits = b[0x50:]
    def hidden(f):
        f = min(f, nf - 1)
        return {k for k in range(nb) if not (bits[(f * nb + k) >> 3] >> ((f * nb + k) & 7)) & 1}
    return hidden

meta, strips = {}, []
with tempfile.TemporaryDirectory() as tmp:
    for name, (bones, cam, px, loop, scroll, vis) in SPEC.items():
        d = Path(tmp) / name
        files = [str(ROOT / 'battle' / f'{name}.nsbmd')] + ([str(ROOT / 'battle' / f'{name}.nsbca')] if bones else [])
        subprocess.run([APICULA, 'convert', '-f', 'glb', '-o', str(d), *files], check=True, capture_output=True)
        sc = Scene(d / f'{name}.glb')
        n = scroll or int(round(sc.duration * 60)) + (0 if loop else 1)
        hidden = visibility(ROOT / 'battle' / f'{name}.nsbva') if vis else None
        big = 512
        frames = []
        for f in range(n):
            if scroll: sc.uv_shift = (f / scroll, 0.0)
            if hidden: sc.hidden = hidden(f)
            frames.append(render(sc, f / 60, cam, (big, big), px, (big / 2, big / 2)))
        alpha = np.stack([f[..., 3] for f in frames]).max(axis=0)
        ys, xs = np.nonzero(alpha)
        x0, x1, y0, y1 = xs.min() - 1, xs.max() + 2, ys.min() - 1, ys.max() + 2
        cells = [f[y0:y1, x0:x1] for f in frames]
        while len(cells) > 1 and not cells[-1][..., 3].any():
            cells.pop()  # 끝의 빈 프레임은 그리지 않는다 (효과 끝)
        w, h = int(x1 - x0), int(y1 - y0)
        cols = max(1, min(len(cells), 2048 // w))
        rows = -(-len(cells) // cols)
        block = np.zeros((rows * h, cols * w, 4), np.uint8)
        for i, c in enumerate(cells):
            block[(i // cols) * h:(i // cols + 1) * h, (i % cols) * w:(i % cols + 1) * w] = c
        meta[name] = {'w': w, 'h': h, 'frames': len(cells), 'cols': cols, 'ox': float(big / 2 - x0), 'oy': float(big / 2 - y0), 'px': px}
        if loop: meta[name]['loop'] = True
        strips.append(block)
        print(name, len(cells), 'frames', w, 'x', h)
W = max(s.shape[1] for s in strips)
H = sum(s.shape[0] for s in strips)
atlas = np.zeros((H, W, 4), np.uint8)
y = 0
for name, s in zip(SPEC, strips):
    atlas[y:y + s.shape[0], :s.shape[1]] = s
    meta[name]['y'] = y
    y += s.shape[0]
Image.fromarray(atlas).save(OUT / 'fx3d.png', optimize=True)
(OUT / 'fx3d.js').write_text('// tools/extract_battle_3d_effects.py가 만든 파일. 원작 3D 타격 효과를 구운 프레임(60fps). 칸 (i % cols, i // cols), 원점 (ox, oy), 그린 배율 px\nwindow.BATTLE_FX3D=' + json.dumps({'tickRate': 60, 'effects': meta}, separators=(',', ':')) + ';\n', encoding='utf-8')
print('atlas', W, 'x', H)
