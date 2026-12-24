"""사육장 손 커서 원본 그림(common/e001_ikusei 셀 141·142·143)을 마우스 커서용으로 변환한다. ROM은 저장하지 않는다.
python tools/extract_hand_cursor.py <원본 root>

원본 확인 (2026-12-25, overlay18 사육장 손 배우):
- 시퀀스 28 = 셀 141 편 손(쓰다듬기 상태 진입 0x02110100 → 0x02110130), 29 = 셀 142 손가락(디지몬을 톡 누름, 0x0210FBE0 → 0x0210FC08, 메시지 0x7E),
  30 = 셀 141·143·141 각 18틱 반복(디지몬을 집음, 메시지 0x80 → 0x0210FF18; 잡는 동안 셀 143부터 0x0210FD1C).
- 세 셀 모두 원점(-8,-8) = 16×16의 가운데가 터치 지점.
웹판: 브라우저 커서 크기에 맞춰 2배(32×32, 핫스팟 16,16)로 늘린다.
"""
import struct, sys
from pathlib import Path
import extract_title as art

root = Path(sys.argv[1])
repo = Path(__file__).resolve().parents[1]
base = root / 'common/e001_ikusei'
c = base.with_suffix('.ncer').read_bytes()
n, kind, off = struct.unpack_from('<HHI', c, 24)
stride = 16 if kind else 8
for i in (141, 142, 143):
    k, _, o = struct.unpack_from('<HHI', c, 24 + off + i * stride)
    a, b, _ = struct.unpack_from('<HHH', c, 24 + off + n * stride + o)
    assert (k, b & 511, a & 255) == (1, 512 - 8, 256 - 8), i
cap = {}
write = art.png
art.png = lambda p, w, h, b: cap.__setitem__(p.stem, (w, h, bytes(b)))
try:
    art.cells(base, {141: 'open', 142: 'point', 143: 'grab'}, box=(-8, -8, 16, 16))
finally:
    art.png = write
for name, (w, h, b) in cap.items():
    big = bytearray(w * h * 16)
    for y in range(h * 2):
        for x in range(w * 2):
            s = ((y // 2) * w + x // 2) * 4
            big[(y * w * 2 + x) * 4:(y * w * 2 + x) * 4 + 4] = b[s:s + 4]
    write(repo / f'web/assets/ui/cursor_hand_{name}.png', w * 2, h * 2, big)
print('hand cursors:', list(cap))
