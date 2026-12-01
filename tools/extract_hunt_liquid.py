"""원본 사냥 지도의 움직이는 칸(물·용암 등, root/field/field_hmNN_MM_anim.*)을 프레임별 투명 PNG로 뽑는다.

사용법 (Windows PowerShell):
    python tools/extract_hunt_liquid.py "C:\\Users\\TEST OS\\OneDrive\\Desktop\\root"

- BSAR(.bsa) 헤더: +12 프레임 수 n, +20부터 프레임마다 유지 시간(4바이트, 60분의 1초 단위로 보임) n개,
  그 뒤 칸 가로·세로(각 4바이트), 그 뒤 가로×세로개의 16비트 칸 번호, 칸 수(4바이트), 칸마다 프레임별 타일 번호 표.
  (예전 extract_hunt_maps.py는 2프레임 기준 위치(+28·+36)로 읽어 3프레임 지도 10·11의 물이 어긋났다)
- 바탕(.nbs) 팔레트 0(투명)인 픽셀에만 보이므로, 그 자리만 남긴 프레임을 만든다(나머지는 투명).
결과: web/assets/fields/liquid/<번호>_<낮밤>_<프레임>.png, web/assets/fields/liquid/liquid.js (프레임 수·시간·종류)
원본 파일은 저장소에 올리지 않는다.
"""
import json, struct, sys, zlib
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
ROOT = Path(sys.argv[1]) if len(sys.argv) > 1 else REPO.parent / 'root'
SRC = ROOT / 'field'
OUT = REPO / 'web/assets/fields/liquid'
OUT.mkdir(parents=True, exist_ok=True)
# 지도 번호 → 종류(웹판 효과 선택용). 15 용암지대 = 용암, 10 기계 공장·11 하수도 = 작은 배수구·불빛(출렁임 없이 프레임만), 나머지는 물
KIND = {'15': 'lava', '05': 'swamp', '10': 'still', '11': 'still'}


def rgba_png(path, w, h, px):
    def chunk(t, b):
        return struct.pack('>I', len(b)) + t + b + struct.pack('>I', zlib.crc32(t + b))
    raw = b''.join(b'\0' + bytes(px[y*w*4:(y+1)*w*4]) for y in range(h))
    path.write_bytes(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 6, 0, 0, 0))
                     + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b''))


def palette(path):
    return [(((v & 31)*255//31), (((v >> 5) & 31)*255//31), (((v >> 10) & 31)*255//31))
            for v, in struct.iter_unpack('<H', path.read_bytes()[40:])]


def tiles(path):
    g = path.read_bytes()
    assert struct.unpack_from('<I', g, 28)[0] == 4, '8bpp만 지원'
    return g[48:]


def read_bsar(path):
    b = path.read_bytes()
    assert b[:4] == b'BSAR'
    n = struct.unpack_from('<I', b, 12)[0]
    ticks = list(struct.unpack_from('<%dI' % n, b, 20))
    p = 20 + 4*n
    aw, ah = struct.unpack_from('<II', b, p)
    cells = struct.unpack_from('<%dH' % (aw*ah), b, p + 8)
    q = p + 8 + aw*ah*2
    count = struct.unpack_from('<I', b, q)[0]
    table = struct.unpack_from('<%dH' % (count*n), b, q + 4)
    return n, ticks, aw, ah, cells, count, table


def convert(stem, meta):
    anim = SRC/(stem+'_anim.bsa')
    if not anim.exists():
        return
    screen = (SRC/(stem+'.nbs')).read_bytes()
    tw, th = struct.unpack_from('<II', screen, 8)
    w, h = tw*8, th*8
    base = tiles(SRC/(stem+'.ncgr'))
    hole = bytearray(w*h)  # 바탕이 투명(팔레트 0)인 픽셀
    for ty in range(th):
        for tx in range(tw):
            e = struct.unpack_from('<H', screen, 20+(ty*tw+tx)*2)[0]
            t = (e & 0x3fff)*64  # NBSR 칸: 아래 14비트 타일, bit14 좌우·bit15 상하 반전
            for y in range(8):
                for x in range(8):
                    sx, sy = (7-x if e & 0x4000 else x), (7-y if e & 0x8000 else y)
                    if t + 64 > len(base) or not base[t + sy*8 + sx]:
                        hole[(ty*8+y)*w + tx*8+x] = 1
    n, ticks, aw, ah, cells, count, table = read_bsar(anim)
    data = tiles(SRC/(stem+'_anim.ncgr'))
    col = palette(SRC/(stem+'_anim.nclr'))
    covered = 0
    for f in range(n):
        px = bytearray(w*h*4)
        for ty in range(min(ah, th)):
            for tx in range(min(aw, tw)):
                e = cells[ty*aw+tx]
                if e >= count:
                    continue
                t = table[e*n+f]*64
                if t + 64 > len(data):
                    continue
                for y in range(8):
                    for x in range(8):
                        i = (ty*8+y)*w + tx*8+x
                        v = data[t + y*8 + x]
                        if hole[i] and v:  # 팔레트 0은 키 색(투명)
                            r, g, b_ = col[v]
                            px[i*4:i*4+4] = bytes((r, g, b_, 255))
                            if f == 0:
                                covered += 1
        name = stem.replace('field_hm', '')
        rgba_png(OUT/f'{name}_{f}.png', w, h, px)
    no = stem[8:10]
    meta[stem.replace('field_hm', '')] = {'frames': n, 'ticks': ticks, 'kind': KIND.get(no, 'water'), 'pixels': covered}
    print(stem, n, ticks, KIND.get(no, 'water'), covered)


USED = ['01', '02', '03', '04', '05', '06', '08', '09', '10', '11', '13', '14', '15', '16', '17', '18']
meta = {}
for nbs in sorted(SRC.glob('field_hm*.nbs')):
    if nbs.stem[8:10] in USED:
        convert(nbs.stem, meta)
(OUT/'liquid.js').write_text('// tools/extract_hunt_liquid.py가 만든다. 원본 사냥 지도의 움직이는 칸: 프레임 수, 프레임 유지 시간(60분의 1초), 종류\n'
                             'window.HUNT_LIQUID = ' + json.dumps(meta, ensure_ascii=False) + ';\n', encoding='utf-8')
