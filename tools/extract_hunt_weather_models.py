"""원작 사냥터 날씨 모델(root/common/<이름>.nsbmd·.nsbta·.nsbma)을 웹에서 그릴 수 있게 바꾼다.

원본 쓰임 (src/core/hunt-weather.ts, overlay0 0x0211E32C·0x02121754): 사냥을 시작할 때 계절 날씨를 굴려, 정해지면
common/<이름>.nsbmd를 nsbta(텍스처 흐름)·nsbma(재질 알파, spark만)와 함께 정사영으로 화면 맨 앞에 그린다.
모델은 DS 화면(256×192)을 덮는 판이고, 텍스처가 반복되며 nsbta로 흐른다.

결과: web/assets/hunt/weather/<이름>.png(텍스처) + web/assets/hunt/weather/models.js(window.HUNT_WEATHER_MODELS):
  { 이름: { tex, frames, prims: [{ mat, tris: [[x, y, u, v] × 3]... }], mats: [{ offset: [[u, v] 프레임마다], alpha: 런 길이 [[프레임 수, 0~31]] | null }] } }
  x, y는 DS 화면 좌표(왼쪽 위 0,0, 아래로 +), u, v는 텍스처 반복 단위(1 = 텍스처 한 장). 그릴 때 u' = u + offset.

사용: python tools/extract_hunt_weather_models.py [root 폴더] [apicula 실행 파일]
  apicula: https://github.com/scurest/apicula (nsbmd+nsbta → glb). nsbma는 apicula가 읽지 못해 여기서 직접 읽는다.
원본 파일은 저장소에 넣지 않는다.
"""
import json, struct, subprocess, sys, tempfile, shutil
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from render_nitro_glb import load  # noqa: E402

REPO = Path(__file__).resolve().parents[1]
ROOT = Path(sys.argv[1]) if len(sys.argv) > 1 else REPO.parent / 'root'
APICULA = sys.argv[2] if len(sys.argv) > 2 else 'apicula'
NAMES = ['rain', 'wind', 'mist', 'sandstome', 'snow', 'snowstome', 'spark']
OUT = REPO / 'web/assets/hunt/weather'
OUT.mkdir(parents=True, exist_ok=True)


def nsbma_alpha(path):
    """BMA0 → MAT0 블록. 재질마다 5칸(디퓨즈·앰비언트·스펙큘러·이미션·알파) × 4바이트.
    알파 칸 = u16 데이터 위치(블록 기준), u16 플래그(아래 13비트가 프레임 수 — 상수면 0x2000 비트).
    데이터는 프레임마다 1바이트(0~31). 런 길이로 줄여 돌려준다."""
    b = path.read_bytes()
    assert b[:4] == b'BMA0'
    blk = struct.unpack_from('<I', b, 16)[0]
    assert b[blk:blk + 4] == b'MAT0'
    # 모델 이름 사전 다음의 애니메이션 블록 'M\0AM'
    anim = b.index(b'M\x00AM', blk)
    frames = struct.unpack_from('<H', b, anim + 4)[0]
    count = b[anim + 9]  # 사전 항목 수
    names_at = b.index(b'spark_a\x00', anim)
    names = [b[names_at + i * 16:names_at + i * 16 + 16].split(b'\0')[0].decode() for i in range(count)]
    # 재질 칸 시작: 이름 사전 앞의 값 목록 (재질마다 20바이트), 이름 목록 바로 앞에서 거꾸로 센다
    table = names_at - count * 20
    out = {}
    for i, name in enumerate(names):
        off, flags = struct.unpack_from('<HH', b, table + i * 20 + 16)
        if flags & 0x2000:
            out[name] = [[frames, off & 0x1F]]
            continue
        n = flags & 0x1FFF
        data = b[anim + off:anim + off + n]
        runs = []
        for v in data:
            if runs and runs[-1][1] == v:
                runs[-1][0] += 1
            else:
                runs.append([1, v])
        out[name] = runs
    return frames, out


models = {}
with tempfile.TemporaryDirectory() as tmp:
    for name in NAMES:
        src = [ROOT / f'common/{name}.nsbmd', ROOT / f'common/{name}.nsbta']
        dst = Path(tmp) / name
        subprocess.run([APICULA, 'convert', *map(str, src), '-o', str(dst), '-f', 'glb'], check=True, capture_output=True)
        j, acc = load(dst / f'{name}.glb')
        tex = next(dst.glob('*.png'))
        shutil.copy(tex, OUT / f'{name}.png')
        prims = []
        for mesh in j['meshes']:
            for p in mesh['primitives']:
                pos, uv = acc(p['attributes']['POSITION']), acc(p['attributes']['TEXCOORD_0'])
                idx = acc(p['indices'])[:, 0].astype(int)
                tris = [[[round(pos[k][0], 3), round(-pos[k][1], 3), round(uv[k][0], 4), round(uv[k][1], 4)] for k in idx[t:t + 3]] for t in range(0, len(idx), 3)]
                prims.append({'mat': p['material'], 'tris': tris})
        anim = j['animations'][0]
        offsets = {}
        for ch in anim['extensions']['EXT_property_animation']['channels']:
            mat = int(ch['target'].split('/')[2])
            sampler = anim['samplers'][ch['sampler']]
            offsets[mat] = [[round(v[0], 4), round(v[1], 4)] for v in acc(sampler['output'])]
        frames = max(len(v) for v in offsets.values())
        mats = [{'name': m['name'], 'offset': offsets.get(i, [[0, 0]]), 'alpha': None,
                 'baseAlpha': m['pbrMetallicRoughness'].get('baseColorFactor', [1, 1, 1, 1])[3]} for i, m in enumerate(j['materials'])]
        ma = ROOT / f'common/{name}.nsbma'
        if ma.exists():
            ma_frames, alpha = nsbma_alpha(ma)
            for m in mats:
                m['alpha'] = alpha.get(m['name'])
            frames = max(frames, ma_frames)
        models[name] = {'tex': f'assets/hunt/weather/{name}.png', 'frames': frames, 'prims': prims, 'mats': mats}

(OUT / 'models.js').write_text(
    '// 원작 사냥터 날씨 모델 (tools/extract_hunt_weather_models.py가 만듦). 손으로 고치지 말 것\n'
    'window.HUNT_WEATHER_MODELS=' + json.dumps(models, ensure_ascii=False, separators=(',', ':')) + ';\n', encoding='utf-8')
print({k: (v['frames'], len(v['prims']), [len(m['offset']) for m in v['mats']], [bool(m['alpha']) for m in v['mats']]) for k, v in models.items()})
