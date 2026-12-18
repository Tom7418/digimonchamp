"""추가 디지몬 HD PNG에서 논리 좌표용 1비트 판정표를 만든다.

python tools/build_hd_masks.py          # 생성
python tools/build_hd_masks.py --check  # 원화와 일치하는지 확인
"""
import argparse
import base64
import json
from pathlib import Path
import struct
import subprocess

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
HD = ROOT / 'web/assets/hd'


def entries():
    code = """
    global.window = { SPRITES: [], DIGIMON_ANIMATIONS: { sprites: {}, banks: [] } };
    require('./web/assets/hd/hd-sprites.js');
    require('./web/assets/added-sprites.js');
    console.log(JSON.stringify(window.SPRITES.filter(m => m.hdOnly)));
    """
    return json.loads(subprocess.check_output(['node', '-e', code], cwd=ROOT))


def encode(meta):
    w, h, n, scale = (meta[k] for k in ('width', 'height', 'frames', 'sheetScale'))
    with Image.open(HD / (meta['id'] + '.png')) as im:
        if im.size != (w*n*scale, h*scale):
            raise ValueError((meta['id'], im.size, w*n*scale, h*scale))
        alpha = np.asarray(im.convert('RGBA').getchannel('A'))
    # 픽셀 하나가 덮는 HD 영역의 평균 알파. 이전 게임의 임계값(16)을 유지한다.
    visible = alpha.reshape(h, scale, n, w, scale).sum(axis=(1, 4)) > 16*scale*scale
    packed = bytearray(struct.pack('<4sHHH', b'HDM1', w, h, n))
    for frame in range(n):
        mask = visible[:, frame, :]
        ys, xs = np.where(mask)
        if not len(xs):
            raise ValueError(f"{meta['id']} 빈 칸 {frame}")
        l, t, r, b = xs.min(), ys.min(), xs.max()+1, ys.max()+1
        packed.extend(struct.pack('4B', l, t, r, b))
        packed.extend(np.packbits(mask[t:b, l:r], bitorder='little').tobytes())
    # 로컬 file://에서도 fetch나 서버 없이 종별로 읽을 수 있는 고정 형식이다.
    return b'document.currentScript.mask="' + base64.b64encode(packed) + b'";\n'


def build(check=False):
    folder = HD / 'masks'
    if not check:
        folder.mkdir(exist_ok=True)
    total = cells = 0
    metas = entries()
    for m in metas:
        payload = encode(m)
        target = folder / (m['id'] + '.js')
        if check:
            if target.read_bytes() != payload:
                raise ValueError(f'{target} 판정표 갱신 필요')
        else:
            target.write_bytes(payload)
        total += len(payload)
        cells += m['frames']
    print(f'{len(metas)}종 / {cells}칸 / {total:,} bytes')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    build(parser.parse_args().check)
