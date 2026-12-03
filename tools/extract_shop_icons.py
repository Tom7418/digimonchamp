"""원본 상점 그림을 웹 PNG로 변환한다 (형규 지정 2026-12-03: 상품을 고르면 원작처럼 그 물건 그림).

사용법 (Windows PowerShell):
    python tools/extract_shop_icons.py "C:\\Users\\TEST OS\\OneDrive\\Desktop\\root"

근거 (arm9.bin 아이템 표, tools/extract_shop.py와 같은 표):
  - 레코드 = 분류, 분류 안 순서, 그림 이름 주소, 해금 종류, 해금 값, 처음 가진 수, 1, 최대, 이름 글, 설명 글, 가격 …
  - 그림 이름 주소가 가리키는 글: 'itemcage'(육성 상품 4), 'itemiconL'(로프~메모리카드 49),
    'cage_shop_icon'(케이지 36), 'setting_obj_plug'(플러그인 30) — 0x020DFE74~0x020E0564.
  - 그림은 ui/<이름>_main의 NANR 시퀀스 [분류 − 1](육성 상품은 시퀀스 0)의 [분류 안 순서]번 프레임 셀.
    케이지는 이미 변환한 web/assets/cage_shop_icon.png(64×48, 시설 종류 번호 순서)를 그대로 쓴다.
원본 파일은 저장소에 넣지 않는다. 결과: web/assets/shop/items.png·plugins.png·shop-art.js
"""
import json, struct, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import extract_title as art
from extract_animations import decode

REPO = Path(__file__).resolve().parents[1]
ROOT = Path(sys.argv[1]) if len(sys.argv) > 1 else REPO.parent / 'root'
OUT = REPO / 'web/assets/shop'
OUT.mkdir(parents=True, exist_ok=True)

arm = (ROOT / 'ftc/arm9.bin').read_bytes()
text = [p.decode('utf-16-le', 'replace').rstrip('\0').strip() for p in (ROOT / 'ui/txt/txt_list_txt.dat').read_bytes().split(b'<>\n')[2:]]
BASE = 0x02000000


def cstr(addr):
    off = addr - BASE
    return arm[off:arm.index(b'\0', off)].decode()


# 그림 이름 글 주소를 가리키는 아이템 레코드를 모두 찾는다
records = []
seen = set()
off = 0xDFE74
while off < 0xE0578:
    if arm[off:off + 4].isascii() and arm[off] >= 0x61:
        name = cstr(BASE + off)
        ptr = struct.pack('<I', BASE + off)
        at = arm.find(ptr)
        while at >= 0:
            cat, idx = struct.unpack_from('<2i', arm, at - 8)
            label = struct.unpack_from('<i', arm, at + 24)[0]
            if 0 <= label < len(text) and 0 <= cat <= 10 and 0 <= idx < 64 and (cat, idx, name) not in seen:
                seen.add((cat, idx, name))
                records.append({'art': name, 'category': cat, 'index': idx, 'name': text[label]})
            at = arm.find(ptr, at + 1)
        off += (len(name) + 4) & ~3
    else:
        off += 4
records.sort(key=lambda r: (r['art'], r['category'], r['index']))
by_art = {}
for r in records:
    by_art.setdefault(r['art'], []).append(r)
assert len(by_art['itemcage']) == 4 and len(by_art['itemiconL']) == 49 and len(by_art['setting_obj_plug']) == 30, {k: len(v) for k, v in by_art.items()}


def render(base, cells):
    """셀마다 RGBA (w, h, bytes)"""
    got, write = {}, art.png
    art.png = lambda p, w, h, b: got.update({int(p.stem): (w, h, b)})
    try:
        art.cells(base, {c: str(c) for c in cells})
    finally:
        art.png = write
    return got


def sheet(path, entries, tile_w, tile_h, cols):
    """entries: [(key, (w, h, rgba))] → 칸 가운데 정렬로 한 장에 모은다"""
    rows = (len(entries) + cols - 1) // cols
    W, H = tile_w * cols, tile_h * rows
    rgba = bytearray(W * H * 4)
    where = {}
    for k, (key, (w, h, b)) in enumerate(entries):
        x = k % cols * tile_w + (tile_w - w) // 2
        y = k // cols * tile_h + (tile_h - h) // 2
        for row in range(h):
            dst = ((y + row) * W + x) * 4
            rgba[dst:dst + w * 4] = b[row * w * 4:(row + 1) * w * 4]
        where[key] = [x, y, w, h]
    art.png(path, W, H, rgba)
    return where


items = []
for art_name, seq_of in [('itemcage', lambda r: 0), ('itemiconL', lambda r: r['category'] - 1)]:
    base = ROOT / 'ui' / f'{art_name}_main'
    seqs = decode(base.with_suffix('.nanr'), 64)
    picks = {r['name']: seqs[seq_of(r)]['frames'][r['index']][0] for r in by_art[art_name]}
    cells = render(base, set(picks.values()))
    items += [(name, cells[cell]) for name, cell in picks.items()]
for _, (w, h, _) in items:
    assert w <= 40 and h <= 48
item_where = sheet(OUT / 'items.png', items, 40, 48, 10)

base = ROOT / 'ui/setting_obj_plug_main'
seqs = decode(base.with_suffix('.nanr'), 64)
picks = {r['name']: seqs[r['category'] - 1]['frames'][r['index']][0] for r in by_art['setting_obj_plug']}
cells = render(base, set(picks.values()))
plug_where = sheet(OUT / 'plugins.png', [(n, cells[c]) for n, c in picks.items()], 64, 16, 5)

# 케이지: 시설 종류 번호 = cage_shop_icon 프레임 (src/data/cage-shop.txt)
cages = {}
for line in (REPO / 'src/data/cage-shop.txt').read_text(encoding='utf-8').splitlines():
    if line and not line.startswith('#'):
        f = line.split('|')
        cages[f[0]] = int(f[1])

(OUT / 'shop-art.js').write_text(
    '// 원본 상점 그림 좌표 (tools/extract_shop_icons.py가 만듦). 손으로 고치지 말 것\n'
    'window.SHOP_ICONS=' + json.dumps({'items': item_where, 'plugins': plug_where, 'cages': cages,
                                      'cageFrame': [64, 48]}, ensure_ascii=False, separators=(',', ':')) + ';\n',
    encoding='utf-8')
print(len(item_where), '개 상품 그림,', len(plug_where), '개 플러그인,', len(cages), '개 케이지 →', OUT)
