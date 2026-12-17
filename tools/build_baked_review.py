"""디지몬 UP baked PNG로 docs/baked-review 264종 검토 페이지 자료를 다시 만든다.

사용(Windows PowerShell 예):
  python tools/build_baked_review.py `
    --zip266 "C:\\Users\\TEST OS\\OneDrive\\Desktop\\디지몬챔피언쉽 소스\\디지몬UP스프라이트(266개).zip" `
    --zip14  "C:\\Users\\TEST OS\\OneDrive\\Desktop\\디지몬챔피언쉽 소스\\digimonUP(샤우트몬등14종).zip"

- 압축을 푼 폴더가 아니라 ZIP 내부 목록을 기준으로 읽는다(인수인계서 지시).
- 대상과 순서는 기존 docs/baked-review/data.js의 roster(id·이름·source·capture)를 유지한다.
  ZIP에만 있는 폴더(agumon_adventure 등 17개)는 넣지 않는다.
- 각 동작 PNG는 f_000부터 숫자 순서로 읽는다. 같은 컷이 이어지면 [셀, 유지 틱]으로 묶는다(16fps).
- 종마다 네 동작이 같은 잘라낸 영역(원본 공통 원점)을 쓰므로 발 기준점이 흔들리지 않는다.
- 공격: CLEAN은 원본 그대로 seq_10 기본 공격, DETACH는 본체와 떨어진 이펙트 성분만 지워 seq_10에 쓴다.
  이펙트가 있는 공격(CLEAN 외 전부)은 이펙트를 포함한 원본 그대로 seq_7 기술1에 연결한다(형규 결정
  2026-12-18). 이때 시트는 <id>_skill.png로 따로 두고 잘라낸 영역도 따로 잡는다(이펙트가 넓어서).
  이펙트가 몸에 겹친 종의 seq_10은 추가 예정이다(263종 공격 컷을 사람이 모두 보고 정한 목록).
- 쓰러짐: 끝에서 사라지는 페이드 컷은 뺀다. 페이드가 마지막 자세 도중에 시작한 종은 그 컷의 알파만
  페이드 배율로 되돌려 마지막 유효 컷으로 쓴다.
- 기존 build16.py·finish16.py는 이전 방식이므로 이 스크립트와 섞어 쓰지 않는다.
"""
import argparse, csv, hashlib, io, json, os, re, zipfile
import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'docs', 'baked-review')
S8 = np.ones((3, 3), int)
MAXW = 4096
GAME = ["대기","눈감기","걷기","달리기","놀람","피격","피격2","기술1","기술2","기술3","기본공격","도주","졸며걷기","수면","식사","깊은잠","포획대기","포획눈감기","포획걷기","포획달리기","포획놀람","포획도주","포획졸음","포획수면","포획식사","포획깊은잠","감전","그을림","기쁨","화남","응원","방어","훈련","외침","방어2","외침2","쓰러짐","전투불능","공중피격","진화"]
SEQ = {0: 'idle', 2: 'walking', 7: 'skill', 10: 'attack', 37: 'faint'}
LABEL = {'idle': '대기', 'walking': '이동', 'attack': '공격', 'faint': '쓰러짐', 'skill': '기술(이펙트 포함)'}
BASE = ('idle', 'walking', 'attack', 'faint')
CLEAN = {'leafmon','minomon','tsubumon','zerimon','gummymon','jyarimon','flarerizamon','jagamon','putimon','roachmon',
         'tumblemon','vilemon','bukamon','digmon','koromon','motimon','numemon','nyokimon','pururumon','terriermon',
         'tsunomon','yukimibotamon','yuramon','kiwimon'}
DETACH = {'garbagemon': '총구 섬광(본체와 떨어짐) 제거', 'pumpkinmon': '머리 위 호박·연기(본체와 떨어짐) 제거'}


class Source:
    def __init__(self, label, path):
        self.label, self.z = label, zipfile.ZipFile(path)
        self.index = {}
        for n in self.z.namelist():
            m = re.match(r'baked/([^/]+)/([^/]+)/f_(\d+)\.png$', n)
            if m: self.index.setdefault((m[1], m[2]), []).append((int(m[3]), n))

    def has(self, src): return (src, 'idle') in self.index

    def frames(self, src, anim):
        items = sorted(self.index.get((src, anim), []))
        nums = [i for i, _ in items]
        if nums != list(range(len(nums))): raise SystemExit(f'{src}/{anim} 번호 누락: {nums}')
        return [np.asarray(Image.open(io.BytesIO(self.z.read(n))).convert('RGBA')).copy() for _, n in items]


def tracked_clean(frames):
    """첫 컷의 가장 큰 성분을 본체로 보고 컷마다 따라간다. 본체와 떨어진 성분만 지운다(그림자 제외)."""
    out, prev = [], None
    for A in frames:
        A = A.copy(); al = A[..., 3]; rgb = A[..., :3]
        shadow = (al > 0) & (al < 255) & (rgb.max(-1) <= 24); vis = (al > 0) & ~shadow
        lab, n = ndimage.label(vis, S8)
        if n == 0: out.append(A); continue
        sz = np.asarray(ndimage.sum(vis, lab, range(1, n + 1)))
        if prev is None: keep = {int(np.argmax(sz)) + 1}
        else:
            ov = np.asarray(ndimage.sum(ndimage.binary_dilation(prev, iterations=2), lab, range(1, n + 1)))
            keep = {int(np.argmax(ov)) + 1} if ov.max() > 0 else {int(np.argmax(sz)) + 1}
            keep |= {i + 1 for i in range(n) if ov[i] / sz[i] > 0.5}
        body = np.isin(lab, list(keep)); rem = vis & ~body
        sd = ndimage.binary_dilation(shadow, iterations=1)
        for i in range(1, n + 1):
            c = lab == i
            if i not in keep and c.sum() <= 6 and (c & sd).any(): rem &= ~c
        A[rem] = 0; out.append(A); prev = body
    return out


def faint_plan(frames):
    """(마지막으로 쓸 컷, 알파를 되돌릴 컷 목록)."""
    def iou(a, b):
        u = (a | b).sum(); return (a & b).sum() / u if u else 1
    info = []
    for A in frames:
        al = A[..., 3]; rgb = A[..., :3]
        sh = (al > 0) & (al < 255) & (rgb.max(-1) <= 24); vis = (al > 0) & ~sh
        info.append((al > 0, (vis & (al == 255)).sum() / vis.sum() if vis.sum() else 0))
    lo = max(i for i, (m, r) in enumerate(info) if m.sum() and r >= 0.9)
    end, fix = lo, []
    if lo + 1 < len(info) and info[lo + 1][0].sum() and iou(info[lo][0], info[lo + 1][0]) < 0.8:
        f = lo + 1
        while f + 1 < len(info) and info[f + 1][0].sum() and iou(info[f][0], info[f + 1][0]) < 0.8: f += 1
        end, fix = f, list(range(lo + 1, f + 1))
    return end, fix


def pack(frames, path):
    """한 동작만 따로 잘라 시트로 만든다. [셀, 틱] 목록과 크기 정보를 돌려준다."""
    m = np.zeros(frames[0].shape[:2], bool)
    for A in frames: m |= A[..., 3] > 0
    ys, xs = np.where(m)
    x0, y0 = max(0, xs.min() - 1), max(0, ys.min() - 1)
    x1, y1 = min(m.shape[1], xs.max() + 2), min(m.shape[0], ys.max() + 2)
    cw, ch = int(x1 - x0), int(y1 - y0); cells, idx, seq = [], {}, []
    for A in frames:
        c = np.ascontiguousarray(A[y0:y1, x0:x1]); h = hashlib.md5(c.tobytes()).hexdigest()
        if h not in idx: idx[h] = len(cells); cells.append(c)
        i = idx[h]
        if seq and seq[-1][0] == i: seq[-1][1] += 1
        else: seq.append([i, 1])
    cols = max(1, min(len(cells), MAXW // cw)); rows = -(-len(cells) // cols)
    sheet = np.zeros((rows * ch, cols * cw, 4), np.uint8)
    for i, c in enumerate(cells):
        sheet[(i // cols) * ch:(i // cols + 1) * ch, (i % cols) * cw:(i % cols + 1) * cw] = c
    Image.fromarray(sheet).save(path)
    return seq, {'cw': cw, 'ch': ch, 'cols': cols, 'cells': len(cells), 'crop': [int(x0), int(y0), int(x1), int(y1)]}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--zip266', required=True); ap.add_argument('--zip14', required=True)
    ap.add_argument('--out', default=OUT)
    a = ap.parse_args()
    old = open(os.path.join(OUT, 'data.js'), encoding='utf-8').read()
    roster = json.loads(re.search(r'const roster=(\[.*?\]);\n', old, re.S).group(1))
    sources = [Source('266 ZIP', a.zip266), Source('14종', a.zip14)]
    os.makedirs(os.path.join(a.out, 'sheets'), exist_ok=True)
    entries, models, mapping, needed = [], [], [], []
    for r in roster:
        src = r['source']; s = next((x for x in sources if x.has(src)), None)
        e = {'id': r['id'], 'name': r['name'], 'source': src, 'origin': s.label if s else '원본 미확보',
             'capture': r.get('capture', True), 'clips': {}, 'ref': {}, 'note': {}}
        if not s:
            for k in LABEL: e['ref'][k] = 0; e['note'][k] = 'UP baked 폴더 없음(원본 저장소 sprites/jijimon에 개별 셀 14장만 있고 동작 정보 없음)'
        else:
            motion = {}
            skill = None
            for k in BASE:
                fr = s.frames(src, k); e['ref'][k] = len(fr)
                if k == 'attack':
                    if src not in CLEAN:
                        skill = fr; e['ref']['skill'] = len(fr)
                        e['note']['skill'] = 'attack 원본 그대로(이펙트 포함), 이펙트가 있어 기술로 분류'
                    if src in CLEAN: motion[k] = fr; e['note'][k] = '원본 그대로(이펙트 없음)'
                    elif src in DETACH: motion[k] = tracked_clean(fr); e['note'][k] = DETACH[src]
                    else: e['note'][k] = '이펙트가 본체에 겹치거나 붙어 있어 분리하지 않음, 이펙트 포함 원본은 seq_7 기술1에 연결'
                elif k == 'faint':
                    end, fix = faint_plan(fr); keep = fr[:end + 1]
                    for i in fix:
                        A = keep[i]; m = int(A[..., 3].max())
                        A[..., 3] = np.minimum(255, np.round(A[..., 3].astype(np.float32) * 255 / m)).astype(np.uint8)
                    motion[k] = keep
                    e['note'][k] = f"f_000~f_{end:03d} 사용, 이후 {len(fr) - len(keep)}컷은 사라지는 페이드라 제외" + \
                        (f", f_{fix[0]:03d}~f_{fix[-1]:03d} 페이드 알파 보정" if fix else '')
                else: motion[k] = fr; e['note'][k] = '원본 그대로'
            allf = [A for v in motion.values() for A in v]
            m = np.zeros(allf[0].shape[:2], bool)
            for A in allf: m |= A[..., 3] > 0
            ys, xs = np.where(m)
            x0, y0 = max(0, xs.min() - 1), max(0, ys.min() - 1)
            x1, y1 = min(m.shape[1], xs.max() + 2), min(m.shape[0], ys.max() + 2)
            cw, ch = int(x1 - x0), int(y1 - y0); cells, idx = [], {}
            for k, v in motion.items():
                seq = []
                for A in v:
                    c = np.ascontiguousarray(A[y0:y1, x0:x1]); h = hashlib.md5(c.tobytes()).hexdigest()
                    if h not in idx: idx[h] = len(cells); cells.append(c)
                    i = idx[h]
                    if seq and seq[-1][0] == i: seq[-1][1] += 1
                    else: seq.append([i, 1])
                e['clips'][k] = seq
            cols = max(1, min(len(cells), MAXW // cw)); rows = -(-len(cells) // cols)
            sheet = np.zeros((rows * ch, cols * cw, 4), np.uint8)
            for i, c in enumerate(cells):
                sheet[(i // cols) * ch:(i // cols + 1) * ch, (i % cols) * cw:(i % cols + 1) * cw] = c
            Image.fromarray(sheet).save(os.path.join(a.out, 'sheets', r['id'] + '.png'))
            e.update(cw=cw, ch=ch, cols=cols, cells=len(cells), canvas=list(allf[0].shape[1::-1]),
                     crop=[int(x0), int(y0), int(x1), int(y1)])
            if skill:
                e['clips']['skill'], e['skill'] = pack(skill, os.path.join(a.out, 'sheets', r['id'] + '_skill.png'))
        for k in ('skill',):
            if s and k not in e['clips']: e['ref'].setdefault(k, 0); e['note'].setdefault(k, '이펙트 없는 공격이라 기술로 쓰지 않음(seq_10 기본 공격)')
        e['map'] = [SEQ[i] if i in SEQ and SEQ[i] in e['clips'] else ('미사용' if 16 <= i <= 25 and not e['capture'] else '추가 예정')
                    for i in range(len(GAME))]
        entries.append(e)
        for k, lab in LABEL.items():
            clip = e['clips'].get(k)
            if k == 'skill' and not clip and s:
                models.append([e['id'], e['name'], src, e['origin'], k, lab, 0, 0, 0, '해당 없음', e['note'][k]]); continue
            models.append([e['id'], e['name'], src, e['origin'], k, lab, e['ref'].get(k, 0),
                           sum(d for _, d in clip) if clip else 0, len(clip) if clip else 0,
                           '검토 연결' if clip else ('원본 미확보' if not s else '추가 예정'), e['note'].get(k, '')])
        for i, g in enumerate(GAME):
            v = e['map'][i]; note = ''
            if i == 3: note = 'walking은 seq_2 걷기에 연결, 별도 달리기 원본 없음'
            if i == 36: note = '전투불능(seq_37)과 구분, 쓰러지는 도중 컷 원본 없음'
            if i == 10 and v == '추가 예정' and s: note = e['note']['attack']
            if i in (8, 9) and 'skill' in e['clips']: note = 'UP 원본 공격은 하나뿐이라 seq_7에만 연결'
            if i in SEQ and not s: note = '원본 미확보'
            row = [e['id'], e['name'], f'seq_{i}', g, v if v in ('추가 예정', '미사용') else f'{v} ({LABEL[v]})', note]
            mapping.append(row)
            if v == '추가 예정': needed.append(row)

    def wcsv(name, head, rows):
        with open(os.path.join(a.out, name), 'w', encoding='utf-8-sig', newline='') as f:
            w = csv.writer(f); w.writerow(head); w.writerows(rows)
    wcsv('models.csv', ['ID','이름','source','원본','동작','한글','원본 PNG 수','검토 프레임(16fps 틱)','고유 컷 수','상태','비고'], models)
    wcsv('mapping.csv', ['ID','이름','시퀀스','동작','연결 또는 상태','비고'], mapping)
    wcsv('needed.csv', ['ID','이름','시퀀스','동작','연결 또는 상태','비고'], needed)
    with open(os.path.join(a.out, 'data.js'), 'w', encoding='utf-8') as f:
        f.write('// tools/build_baked_review.py로 생성. 직접 고치지 말 것\nconst roster=' +
                json.dumps(entries, ensure_ascii=False, separators=(',', ':')) + ';\nconst game=' +
                json.dumps(GAME, ensure_ascii=False) + ';\n')
    print(f'{len(entries)}종, 시트 {sum(1 for e in entries if e["clips"])}장')


if __name__ == '__main__':
    main()
