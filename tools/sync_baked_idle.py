"""Verify every review idle against the ZIPs; build only matching web add-ons.

python tools/sync_baked_idle.py path/to/266.zip path/to/14.zip [--write]
Requires Node.js, Pillow and NumPy. Default is a read-only audit.
"""
import argparse
import io
import json
from pathlib import Path
import re
import subprocess
import zipfile

import numpy as np
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / 'web/assets'
REVIEW = ROOT / 'docs/baked-review'
JS = ASSETS / 'added-sprites.js'
START = '  // BEGIN baked idle'
END = '  // END baked idle'


def web_metas():
    # Evaluate the actual game definitions so custom clip banks stay intact.
    code = """
    global.window = { SPRITES: [], DIGIMON_ANIMATIONS: { sprites: {}, banks: [] } };
    require('./web/assets/added-sprites.js');
    console.log(JSON.stringify(window.SPRITES.map((m,i) => ({
        ...m, idle: window.DIGIMON_ANIMATIONS.banks[i][0]
    }))));
    """
    return json.loads(subprocess.check_output(['node', '-e', code], cwd=ROOT))


def roster():
    text = (REVIEW / 'data.js').read_text(encoding='utf8')
    return json.JSONDecoder().raw_decode(text.split('const roster=')[1])[0]


def load_sources(paths):
    files = {}
    for path in paths:
        with zipfile.ZipFile(path) as archive:
            for name in archive.namelist():
                match = re.fullmatch(r'baked/([^/]+)/idle/f_(\d+)\.png', name)
                if match:
                    frames = files.setdefault(match[1], {})
                    index = int(match[2])
                    assert index not in frames, name
                    frames[index] = archive.read(name)
    return files


def verify_review(row, originals):
    """Move the packed frame back to the original canvas, including transparent margins."""
    frames = [i for i, ticks in row['clips']['idle'] for _ in range(ticks)]
    assert row['map'][0] == 'idle' and len(frames) == len(originals) == row['ref']['idle'], row['id']
    sheet = Image.open(REVIEW / 'sheets' / (row['id'] + '.png')).convert('RGBA')
    w, h, cols = row['cw'], row['ch'], row['cols']
    for index, (cell, im) in enumerate(zip(frames, originals)):
        x, y = cell % cols * w, cell // cols * h
        restored = Image.new('RGBA', im.size)
        restored.paste(sheet.crop((x, y, x+w, y+h)), tuple(row['crop'][:2]))
        assert restored.tobytes() == im.tobytes(), (row['id'], index)


def body(im):
    # Remove only the translucent black floor ellipse, not opaque black outlines.
    rgba = np.array(im)
    a = rgba[:, :, 3]
    shadow = (rgba[:, :, :3].max(2) <= 24) & (a > 0) & (a <= 200)
    ys = np.where(shadow.sum(1) >= 3)[0]
    if len(ys):
        bottom = int(ys[-1])
        top = bottom
        while top and shadow[top-1].any():
            top -= 1
        shadow[:top] = False
        rgba[shadow] = 0
        # Low-alpha colour spill around the ellipse is not part of the body.
        h, w = a.shape
        solid = np.pad(a > 200, 1)
        nearby = np.logical_or.reduce([solid[j:j+h, i:i+w] for i in range(3) for j in range(3)])
        rgba[top:][~nearby[top:]] = 0
    return ImageOps.mirror(Image.fromarray(rgba))


def fitted_frames(meta, base, originals, row, bounds):
    # One transform per species. Preserve relative displacement and the first foot line.
    frames = [body(im) for im in originals]
    boxes = np.array([im.getbbox() for im in frames])
    l, t = boxes[:, :2].min(0).tolist()
    r, b = boxes[:, 2:].max(0).tolist()
    x0, y0, x1, y1 = boxes[0].tolist()
    left, top, right, bottom = base.getbbox()
    w, h = base.size
    scale = min(((right-left)*(bottom-top)/((x1-x0)*(y1-y0)))**.5,
                (w-4)/(r-l), (h-4)/(b-t), (meta['baseline']*4-2)/(y1-t))
    width, height = round((r-l)*scale), round((b-t)*scale)
    x = round(meta['cx']*4 - ((x0+x1)/2-l)*width/(r-l))
    y = round(meta['baseline']*4 - (y1-t)*height/(b-t))
    pos = (max(2, min(w-width-2, x)), max(2, min(h-height-2, y)))
    # Fixed preview windows for the entire idle cycle. Convert the mirrored
    # bounds back to the unmirrored review sheet before drawing in the browser.
    bounds[meta['id']] = [
        [frames[0].width-r-row['crop'][0], t-row['crop'][1], r-l, b-t],
        [*pos, width, height],
    ]
    for im in frames:
        target = Image.new('RGBA', base.size)
        target.paste(im.crop((l,t,r,b)).resize((width,height), Image.Resampling.NEAREST), pos)
        yield target


def sync(meta, originals, write, row, bounds):
    name = meta['id']
    # The last four cells hold meals, except for XV-mon's fixed indices.
    tail = 0 if name == 'x001_xvmon' else 4
    old = meta['idle']
    first = old['frames'][0][0] if old.get('tickRate') == 16 else meta['frames'] - tail
    seq, unique, seen = [], [], {}
    for scale, folder in [(4, ASSETS / 'hd'), (1, ASSETS)]:
        path = folder / (name + '.png')
        sheet = Image.open(path).convert('RGBA')
        w, h = meta['width']*scale, meta['height']*scale
        assert sheet.size == (w*meta['frames'], h), name
        if scale == 4:
            base = sheet.crop((0, 0, w, h))
            for im in fitted_frames(meta, base, originals, row, bounds):
                key = im.tobytes()
                if key not in seen:
                    seen[key] = len(unique)
                    unique.append(im)
                cell = first + seen[key]
                if seq and seq[-1][0] == cell:
                    seq[-1][1] += 1
                else:
                    seq.append([cell, 1])
        new = Image.new('RGBA', ((first+len(unique)+tail)*w, h))
        new.paste(sheet.crop((0, 0, first*w, h)))
        if tail:
            new.paste(sheet.crop((sheet.width-tail*w, 0, sheet.width, h)), ((first+len(unique))*w, 0))
        for index, im in enumerate(unique):
            cell = im if scale == 4 else im.resize((w,h), Image.Resampling.BOX)
            assert cell.getbbox(), (name, index)
            new.paste(cell, ((first+index)*w, 0))
        if write:
            new.save(path)
        else:
            assert sheet.size == new.size and sheet.tobytes() == new.tobytes(), name
    if not write:
        assert old['loop'] and old.get('tickRate') == 16 and old['frames'] == seq, name
    return seq


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('zips', nargs='+')
    parser.add_argument('--write', action='store_true')
    args = parser.parse_args()
    files = load_sources(args.zips)
    rows = roster()
    sources = {r['id']: r['source'] for r in rows}
    targets = {}
    missing = []
    for m in web_metas():
        name = m['id']
        source = sources.get(name, 'exveemon' if name == 'x001_xvmon' else name[5:])
        if source in files:
            assert source not in targets
            targets[source] = m
        else:
            missing.append(name)
    table, bounds = {}, {}
    checked = total = web_frames = 0
    for row in rows:
        src = row['source']
        if src not in files:
            assert src == 'jijimon' and not row['clips'].get('idle')
            continue
        frames = files[src]
        originals = [Image.open(io.BytesIO(frames[i])).convert('RGBA') for i in range(len(frames))]
        verify_review(row, originals)
        checked += 1
        total += len(frames)
        if src in targets:
            m = targets[src]
            table[m['id']] = sync(m, originals, args.write, row, bounds)
            web_frames += len(frames)
    assert len(table) == len(targets) and checked == len(rows)-1
    preview = REVIEW / 'idle-bounds.js'
    script = 'const idleBounds = ' + json.dumps(bounds, sort_keys=True, indent=0).replace('\n', '') + ';\n'
    if args.write:
        preview.write_text(script, encoding='utf8')
        text = JS.read_text(encoding='utf8')
        lines = [f"    '{k}': {json.dumps(v, separators=(',', ':'))}," for k, v in sorted(table.items())]
        block = START + '\n  const bakedIdle = {\n' + '\n'.join(lines) + '\n  };\n' + END
        JS.write_text(text[:text.index(START)] + block + text[text.index(END)+len(END):], encoding='utf8')
    else:
        assert preview.read_text(encoding='utf8') == script
    print(f'Review: {checked} species, {total} frames. Web: {len(table)} species, {web_frames} frames.')
    print('No baked idle:', ', '.join(missing))


if __name__ == '__main__':
    main()
