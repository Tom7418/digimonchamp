"""사냥 로프 원본 시트 3종을 계열 색 4줄로 변환한다. 원본은 배포하지 않는다.

사용: python tools/extract_hunt_ropes.py [원본 root(기본: 저장소의 상위 폴더)]

원본 근거 (overlay9_0, arm9):
- 로프 표 arm9 0x020C8DCC(0x28바이트 × 12, 디지 α·β·γ → 하드 → 클론 → 알테마 순)의 그림 이름 칸:
  α = e002_hunt_nomalrope, β = e002_hunt_hardrope, γ = e002_hunt_digirope (게이지 6·12·17초 칸과 같은 줄).
- 색: 시트 팔레트(4bpp) 16색 줄 0 파랑·1 초록·2 노랑·3 빨강. 로프 객체(0x2118BB4~0x2118C64)와 궤적 객체
  (0x2117B7C~0x2117BD8)가 로프 번호 ÷ 3(= 계열)을 팔레트 줄로 건다 → 디지 파랑, 하드 초록, 클론 노랑, 알테마 빨강.
  원작 상점 아이콘(shop/items.png)의 로프 색과도 같다.
- 시퀀스: 0·1 궤적 입자, 2 고리 닫힘, 3 줄 마디, 4 끝 점, 5 빛(쓰임 미확인), 6 빨간 줄 마디.
결과: web/assets/hunt/<시트>.png (가로 = 칸, 세로 = 팔레트 줄 0~3), web/assets/hunt/ropes.js (window.HUNT_ROPE_ART)
"""
from pathlib import Path
import json, struct, hashlib, sys, shutil, tempfile
import extract_sprites as sprites
from extract_animations import decode

repo = Path(__file__).resolve().parents[1]
out = repo / 'web/assets/hunt'
if len(sys.argv) > 1:
    sprites.ROOT = Path(sys.argv[1]).resolve()
SHEETS = ['nomalrope', 'hardrope', 'digirope']  # α·β·γ
ROWS = 4


def decode_with_row(base, row):
    """팔레트 줄 row를 0번 줄 자리에 옮긴 사본으로 디코드한다 (OAM은 모두 0번 줄을 쓴다)."""
    with tempfile.TemporaryDirectory() as tmp:
        t = Path(tmp) / base.name
        for ext in ['.ncer', '.ncbr', '.nanr']:
            shutil.copyfile(base.with_suffix(ext), t.with_suffix(ext))
        pal = bytearray(base.with_suffix('.nclr').read_bytes())
        body = pal[40:]
        body[0:32] = body[row * 32:row * 32 + 32]
        pal[40:] = body
        t.with_suffix('.nclr').write_bytes(bytes(pal))
        return sprites.decode_cells(t)


data, audit = {}, {}
for name in SHEETS:
    base = sprites.ROOT / 'common' / ('e002_hunt_' + name)
    strips = []
    for row in range(ROWS):
        px, w, h, count, left, top = decode_with_row(base, row)
        strips.append(bytes(px))
    sprites.png(out / (name + '.png'), w * count, h * ROWS, b''.join(strips))
    data[name] = {'width': w, 'height': h, 'left': left, 'top': top, 'rows': ROWS,
                  'sequences': decode(base.with_suffix('.nanr'), count)}
    audit[name] = {ext: hashlib.sha256(base.with_suffix(ext).read_bytes()).hexdigest() for ext in ['.ncer', '.ncbr', '.nclr', '.nanr']}

(out / 'ropes.js').write_text('window.HUNT_ROPE_ART=' + json.dumps(data, separators=(',', ':')) + ';\n', encoding='utf-8')
(repo / 'docs/hunt-rope-art-audit.json').write_text(json.dumps({
    'source': 'common/e002_hunt_{nomal,hard,digi}rope',
    'sha256': audit,
    'policy': ('grade α/β/γ → nomal/hard/digi sheet (arm9 rope table 0x020C8DCC). palette row = rope index / 3 '
               '(overlay9_0 0x2118BB4, 0x2117B7C). trail: seq 0/1 random every 20px, 20 particles max (0x2117660~0x2117728). '
               'close: seq 2 at the bound digimon, trail cleared (0x2117F80, 0x2118000). tether while pen held: '
               'links seq 3 (seq 6 while red flag) from digimon toward pen, count min(5, dist/16+1), 16px apart, '
               '5 links stretched to dist/5, y-scale = gauge ratio min 0.3, end dots seq 4 at both ends (0x2118810~0x2118B18). '
               'red flag: 40-80px 2 frames per 32, 80px+ 1 frame per 7 (0x21193BC, 0x2119548).'),
}, indent=2) + '\n', encoding='utf-8')
print(len(data), 'rope sheets')
