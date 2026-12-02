"""apicula(https://github.com/scurest/apicula)가 Nitro 3D 모델(NSBMD+NSBCA)을 바꾼 glb를 정사영 카메라로 그려 프레임을 만든다.
뼈대 애니메이션·스킨·텍스처 알파 섞기만 다룬다(조명·안개 없음). numpy 래스터라이저. tools/extract_battle_3d_effects.py가 쓴다."""
import json, struct, math, sys
import numpy as np
from PIL import Image
from pathlib import Path

CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}

def load(path):
    b = Path(path).read_bytes()
    jl = struct.unpack_from('<I', b, 12)[0]
    j = json.loads(b[20:20 + jl])
    o = 20 + jl
    bl = struct.unpack_from('<I', b, o)[0]
    binb = b[o + 8:o + 8 + bl]
    def acc(i):
        a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]
        dt = CT[a['componentType']]; n = NC[a['type']]
        off = v.get('byteOffset', 0) + a.get('byteOffset', 0)
        stride = v.get('byteStride')
        cnt = a['count']
        if stride and stride != np.dtype(dt).itemsize * n:
            raw = np.frombuffer(binb, dtype=np.uint8, count=stride * cnt, offset=off).reshape(cnt, stride)
            arr = raw[:, :np.dtype(dt).itemsize * n].copy().view(dt).reshape(cnt, n)
        else:
            arr = np.frombuffer(binb, dtype=dt, count=cnt * n, offset=off).reshape(cnt, n)
        arr = arr.astype(np.float64)
        if a.get('normalized'):
            arr = arr / np.iinfo(dt).max
        return arr
    return j, acc

def quat_mat(q):
    x, y, z, w = q
    return np.array([[1-2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w)], [2*(x*y+z*w), 1-2*(x*x+z*z), 2*(y*z-x*w)], [2*(x*z-y*w), 2*(y*z+x*w), 1-2*(x*x+y*y)]])

def trs(t, r, s):
    m = np.eye(4)
    m[:3, :3] = quat_mat(r) @ np.diag(s)
    m[:3, 3] = t
    return m

def sample(times, values, t, path, interp):
    if t <= times[0]: return values[0]
    if t >= times[-1]: return values[-1]
    i = np.searchsorted(times, t) - 1
    if interp == 'STEP': return values[i]
    a = (t - times[i]) / (times[i+1] - times[i])
    v = values[i] * (1 - a) + values[i+1] * a
    if path == 'rotation':
        if np.dot(values[i], values[i+1]) < 0: v = values[i] * (1 - a) - values[i+1] * a
        v = v / np.linalg.norm(v)
    return v

class Scene:
    def __init__(self, path):
        self.dir = Path(path).parent
        self.j, self.acc = load(path)
        j = self.j
        self.anim = []
        self.duration = 0
        for an in j.get('animations', [])[:1]:
            for ch in an['channels']:
                sm = an['samplers'][ch['sampler']]
                times = self.acc(sm['input'])[:, 0]; vals = self.acc(sm['output'])
                self.anim.append((ch['target']['node'], ch['target']['path'], times, vals, sm.get('interpolation', 'LINEAR')))
                self.duration = max(self.duration, times[-1])
        self.parent = {}
        for i, n in enumerate(j['nodes']):
            for c in n.get('children', []): self.parent[c] = i
        self.uv_shift = (0.0, 0.0)  # 재질 텍스처 이동(nsbta SRT의 trans s,t) — 구울 때 바꿔 넣는다
        self.hidden = set()  # 보이지 않는 마디(nsbva) 번호 — 그 마디에 붙은 면은 그리지 않는다
        self.images = [np.asarray(Image.open(self.dir / im['uri']).convert('RGBA')).astype(np.float64) / 255 for im in j.get('images', [])]
    def world(self, t):
        j = self.j; local = []
        over = {}
        for node, path, times, vals, interp in self.anim:
            over[(node, path)] = sample(times, vals, t, path, interp)
        for i, n in enumerate(j['nodes']):
            if 'matrix' in n:
                local.append(np.array(n['matrix']).reshape(4, 4).T); continue
            T = over.get((i, 'translation'), n.get('translation', [0, 0, 0]))
            R = over.get((i, 'rotation'), n.get('rotation', [0, 0, 0, 1]))
            S = over.get((i, 'scale'), n.get('scale', [1, 1, 1]))
            local.append(trs(np.array(T), np.array(R), np.array(S)))
        W = [None] * len(local)
        def get(i):
            if W[i] is None:
                W[i] = local[i] if i not in self.parent else get(self.parent[i]) @ local[i]
            return W[i]
        return [get(i) for i in range(len(local))]
    def triangles(self, t):
        """(화면 전 월드 좌표 삼각형, uv, 재질) 목록"""
        j = self.j; W = self.world(t); out = []
        for ni, n in enumerate(j['nodes']):
            if 'mesh' not in n: continue
            mesh = j['meshes'][n['mesh']]
            skin = j['skins'][n['skin']] if 'skin' in n else None
            if skin:
                ib = self.acc(skin['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1)
                jm = np.array([W[jn] @ ib[k] for k, jn in enumerate(skin['joints'])])
            for p in mesh['primitives']:
                at = p['attributes']
                pos = self.acc(at['POSITION'])
                uv = self.acc(at['TEXCOORD_0']) + np.array(self.uv_shift) if 'TEXCOORD_0' in at else np.zeros((len(pos), 2))
                col = self.acc(at['COLOR_0']) if 'COLOR_0' in at else np.ones((len(pos), 4))
                if col.shape[1] == 3: col = np.hstack([col, np.ones((len(col), 1))])
                ph = np.hstack([pos, np.ones((len(pos), 1))])
                if skin:
                    J = self.acc(at['JOINTS_0']).astype(int); Wt = self.acc(at['WEIGHTS_0'])
                    v = np.zeros((len(pos), 4))
                    for k in range(J.shape[1]):
                        v += Wt[:, k:k+1] * np.einsum('nij,nj->ni', jm[J[:, k]], ph)
                else:
                    v = (W[ni] @ ph.T).T
                idx = self.acc(p['indices'])[:, 0].astype(int) if 'indices' in p else np.arange(len(pos))
                if skin and self.hidden:
                    main = np.array(skin['joints'])[J[np.arange(len(pos)), Wt.argmax(axis=1)]]
                    off = np.isin(main, list(self.hidden))
                    tri = idx.reshape(-1, 3); idx = tri[~off[tri].any(axis=1)].reshape(-1)
                elif self.hidden and ni in self.hidden:
                    continue
                mat = j['materials'][p['material']] if 'material' in p else {}
                out.append((v[:, :3], uv, col, idx.reshape(-1, 3), mat))
        return out

def render(scene, t, cam, size, scale, center):
    """cam: 3x3 회전(월드→카메라). 정사영. scale: 월드 1 = 몇 픽셀. center: 화면 좌표 원점"""
    W, H = size
    img = np.zeros((H, W, 4))
    tris = []
    for v, uv, col, idx, mat in scene.triangles(t):
        c = (cam @ v.T).T
        sx = center[0] + c[:, 0] * scale; sy = center[1] - c[:, 1] * scale; z = c[:, 2]
        pbr = mat.get('pbrMetallicRoughness', {})
        tex = pbr.get('baseColorTexture', {}).get('index')
        im = scene.images[scene.j['textures'][tex]['source']] if tex is not None else None
        fac = np.array(pbr.get('baseColorFactor', [1, 1, 1, 1]))
        for a, b, cc in idx:
            tris.append(((z[a] + z[b] + z[cc]) / 3, [sx[[a, b, cc]], sy[[a, b, cc]]], uv[[a, b, cc]], col[[a, b, cc]], im, fac))
    tris.sort(key=lambda x: x[0])  # 먼 것부터 (카메라는 +z를 본다고 둠 → z 작은 쪽이 먼 쪽)
    ys, xs = np.mgrid[0:H, 0:W] + 0.5
    for _, (X, Y), UV, C, im, fac in tris:
        x0, x1 = int(max(0, math.floor(X.min()))), int(min(W, math.ceil(X.max())))
        y0, y1 = int(max(0, math.floor(Y.min()))), int(min(H, math.ceil(Y.max())))
        if x1 <= x0 or y1 <= y0: continue
        px = xs[y0:y1, x0:x1]; py = ys[y0:y1, x0:x1]
        d = (Y[1]-Y[2])*(X[0]-X[2]) + (X[2]-X[1])*(Y[0]-Y[2])
        if abs(d) < 1e-9: continue
        l0 = ((Y[1]-Y[2])*(px-X[2]) + (X[2]-X[1])*(py-Y[2])) / d
        l1 = ((Y[2]-Y[0])*(px-X[2]) + (X[0]-X[2])*(py-Y[2])) / d
        l2 = 1 - l0 - l1
        m = (l0 >= 0) & (l1 >= 0) & (l2 >= 0)
        if not m.any(): continue
        u = l0*UV[0, 0] + l1*UV[1, 0] + l2*UV[2, 0]; v = l0*UV[0, 1] + l1*UV[1, 1] + l2*UV[2, 1]
        col = l0[..., None]*C[0] + l1[..., None]*C[1] + l2[..., None]*C[2]
        if im is not None:
            th, tw = im.shape[:2]
            ti = np.mod(np.floor(v * th).astype(int), th); tj = np.mod(np.floor(u * tw).astype(int), tw)
            texel = im[ti, tj]
        else:
            texel = np.ones(u.shape + (4,))
        src = texel * col * fac
        a = src[..., 3:4] * m[..., None]
        dst = img[y0:y1, x0:x1]
        out_a = a + dst[..., 3:4] * (1 - a)
        rgb = np.where(out_a > 0, (src[..., :3] * a + dst[..., :3] * dst[..., 3:4] * (1 - a)) / np.maximum(out_a, 1e-9), 0)
        img[y0:y1, x0:x1, :3] = rgb; img[y0:y1, x0:x1, 3:4] = out_a
    return (np.clip(img, 0, 1) * 255).astype(np.uint8)

def rot_x(deg):
    a = math.radians(deg); c, s = math.cos(a), math.sin(a)
    return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])

