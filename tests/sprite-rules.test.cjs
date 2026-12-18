'use strict';
// 도트 그림 규칙 검사 (docs/roadmap.md 'HD 도트 기준', 형규 결정 2026-12-01).
// 예전 기준(프레임마다 15색 이하·반투명 없음, 2026-11-30)은 원작 2008년 화질에 맞춘 것이라 폐지했다.
// 지금은 HD 그림(web/assets/hd/, 원래 칸의 4배)이 원래 시트와 칸 배치가 맞는지, 추가 디지몬 시트가 제대로 있는지 본다.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const zlib = require('node:zlib');

const ASSETS = path.join(__dirname, '..', 'web', 'assets');
// 원작 변환 스프라이트는 DS 4비트 팔레트라 프레임마다 불투명 15색 이하·반투명 0 (PNG 해석기 점검용)
const ORIGINAL_MAX_COLORS = 15;
const HD_SCALE = 4;

/** 작은 PNG 해석기: 8비트 RGBA/RGB/회색, 1~8비트 팔레트(tRNS 포함). 비월(interlace) PNG는 받지 않는다. */
function readPng(file) {
  const buf = fs.readFileSync(file);
  assert.equal(buf.readUInt32BE(0), 0x89504e47, `${path.basename(file)}: PNG가 아님`);
  let off = 8, ihdr, palette, trns;
  const idat = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off), type = buf.toString('latin1', off + 4, off + 8), data = buf.subarray(off + 8, off + 8 + len);
    if (type === 'IHDR') ihdr = { width: data.readUInt32BE(0), height: data.readUInt32BE(4), depth: data[8], color: data[9], interlace: data[12] };
    else if (type === 'PLTE') palette = data;
    else if (type === 'tRNS') trns = data;
    else if (type === 'IDAT') idat.push(data);
    off += 12 + len;
  }
  const { width, height, depth, color, interlace } = ihdr;
  assert.equal(interlace, 0, `${path.basename(file)}: 비월 PNG는 지원하지 않음`);
  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[color];
  assert.ok(channels && (color === 3 ? depth <= 8 : depth === 8), `${path.basename(file)}: 지원하지 않는 PNG 형식(색 ${color}, ${depth}비트)`);
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = Math.ceil(width * channels * depth / 8), bpp = Math.max(1, channels * depth / 8);
  const rows = [];
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)], line = Buffer.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? line[i - bpp] : 0, b = prev[i], c = i >= bpp ? prev[i - bpp] : 0;
      const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      line[i] = (line[i] + [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][f]) & 255;
    }
    rows.push(line); prev = line;
  }
  const rgba = (x, y) => {
    const line = rows[y];
    if (color === 3) {
      const bit = x * depth, idx = (line[bit >> 3] >> (8 - depth - (bit & 7))) & ((1 << depth) - 1);
      return [palette[idx * 3], palette[idx * 3 + 1], palette[idx * 3 + 2], trns && idx < trns.length ? trns[idx] : 255];
    }
    const i = x * channels;
    if (color === 6) return [line[i], line[i + 1], line[i + 2], line[i + 3]];
    if (color === 2) return [line[i], line[i + 1], line[i + 2], 255];
    if (color === 4) return [line[i], line[i], line[i], line[i + 1]];
    return [line[i], line[i], line[i], 255];
  };
  return { width, height, rgba };
}

function inspect(png, x0, y0, w, h) {
  const colors = new Set();
  let semi = 0;
  for (let y = y0; y < Math.min(png.height, y0 + h); y++) for (let x = x0; x < Math.min(png.width, x0 + w); x++) {
    const [r, g, b, a] = png.rgba(x, y);
    if (a === 0) continue;
    if (a < 255) semi++;
    colors.add((r << 16) | (g << 8) | b);
  }
  return { colors: colors.size, semi };
}

/** added-sprites.js를 실행해 추가 종 목록(meta)과 따로 쓰는 초상 그림 파일을 모은다. */
function addedSheets() {
  const metas = [];
  const window = { SPRITES: { some: () => false, push: (m) => metas.push(m) }, DIGIMON_ANIMATIONS: { sprites: {}, banks: [] } };
  const src = fs.readFileSync(path.join(ASSETS, 'added-sprites.js'), 'utf8');
  vm.runInNewContext(src, { window });
  const portraits = [...src.matchAll(/image:\s*'([^']+\.png)'/g)].map((m) => m[1]);
  return { metas, portraits, animations: window.DIGIMON_ANIMATIONS };
}

const { metas, portraits, animations } = addedSheets();

test('게임에 등록한 종과 추가 시트·초상·판정표만 배포 폴더에 둔다', () => {
  const species = require('../src/data/added-digimon.json');
  const ids = metas.map(m => m.id).sort();
  assert.deepEqual(metas.map(m => m.name).sort(), Object.keys(species).filter(k => k !== '_note').sort());
  assert.equal(new Set(ids).size, ids.length);
  const hd = path.join(ASSETS, 'hd');
  const files = (dir, pattern) => fs.readdirSync(dir).filter(f => pattern.test(f)).sort();
  assert.deepEqual(Object.keys(hdList()).filter(id => /^x\d+_/.test(id)).sort(), ids);
  assert.deepEqual(files(hd, /^x\d+_.*[.]png$/i), ids.map(id => id + '.png'));
  assert.deepEqual(files(path.join(hd, 'masks'), /[.]js$/i), ids.map(id => id + '.js'));
  // 기존 4종의 별도 초상은 첫 칸을 사용하는 경우에도 보존한다.
  const allowed = new Set(ids.map(id => id + '-portrait.png'));
  for (const file of files(ASSETS, /^x\d+_.*[.]png$/i)) assert.ok(allowed.has(file), file);
});


function visibleCell(png, w, h, cell) {
  const buf = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const rgba = png.rgba(cell * w + x, y);
    if (rgba[3]) buf.set(rgba, (y * w + x) * 4);
  }
  return buf;
}

test('엑스브이몬 보행의 네 자세가 구분되고 피격 시 뿔 위에 여백이 있다', () => {
  const meta = metas.find(m => m.id === 'x001_xvmon');
  const bank = animations.banks[animations.sprites[meta.id]];
  for (const [folder, scale] of [['hd', 4]]) {
    const png = readPng(path.join(ASSETS, folder, meta.id + '.png'));
    const w = meta.width * scale, h = meta.height * scale;
    for (const seq of [2, 3, 18, 19]) {
      const poses = bank[seq].frames.map(([i]) => visibleCell(png, w, h, i).toString('base64'));
      assert.equal(new Set(poses).size, 4);
    }
    for (const i of [7, 18, 33, 40, 41, 57]) {
      assert.equal(inspect(png, i * w, 0, w, 1).colors, 0, '셀 ' + i);
    }
  }
});

test('원작 기준 확인용: 추가 디지몬 목록을 읽을 수 있다', () => {
  assert.ok(metas.length >= 1);
  for (const m of metas) assert.ok(m.name && m.id && m.width && m.height && m.frames, JSON.stringify(m));
});

// Compare visible pixels as well as indices. A separately numbered copy of idle
// used to pass validation even though nothing in the face or body moved.
function checkMeals(meta, png, scale) {
  const bank = animations.banks[animations.sprites[meta.id]];
  const other = new Set(bank.flatMap((clip, i) => i === 14 || i === 24 ? [] : clip.frames.map(([f]) => f)));
  const w = meta.width * scale, h = meta.height * scale;
  const pixels = (cell) => {
    const buf = visibleCell(png, w, h, cell);
    assert.ok(buf.some(v => v), meta.id + ' empty cell ' + cell);
    return buf;
  };
  const seen = [pixels(bank[0].frames[0][0]), pixels(bank[16].frames[0][0])];
  for (const i of [14, 24]) {
    const clip = bank[i];
    assert.ok(clip.loop);
    assert.deepEqual(Array.from(clip.frames, ([, ticks]) => ticks), [25, 31]);
    for (const [cell] of clip.frames) {
      assert.ok(cell >= 0 && cell < meta.frames && !other.has(cell), meta.id + ' shared meal cell ' + cell);
      const pose = pixels(cell);
      assert.ok(seen.every(old => !old.equals(pose)), meta.id + ' duplicate meal pose ' + cell);
      seen.push(pose);
    }
  }
}

const hdBox = {window:{}, atob};
vm.runInNewContext(fs.readFileSync(path.join(ASSETS, '../hd-sheet.js'),'utf8'),hdBox);
for (const meta of metas) {
  test(`HD 단일 시트: ${meta.name} — 판정표의 모든 비트와 경계가 HD 원화와 같다`, () => {
    assert.ok(meta.hdOnly);
    assert.ok(!fs.existsSync(path.join(ASSETS, meta.id+'.png')));
    const png = readPng(path.join(ASSETS, 'hd', meta.id+'.png'));
    const script = fs.readFileSync(path.join(ASSETS,'hd','masks',meta.id+'.js'),'utf8');
    const encoded = script.match(/^document\.currentScript\.mask="([A-Za-z0-9+/=]+)";\s*$/);
    assert.ok(encoded);
    const read = hdBox.window.HdSheet.openMask(encoded[1],meta);
    const {width:w,height:h,sheetScale:k}=meta;
    assert.equal(png.width,w*meta.frames*k);
    assert.equal(png.height,h*k);
    for (let i=0; i<meta.frames; i++) {
      const box=read(i);
      assert.equal(read(i),box);
      let l=w,t=h,r=0,b=0;
      for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
        let alpha=0;
        for(let v=0;v<k;v++) for(let u=0;u<k;u++) alpha+=png.rgba((i*w+x)*k+u,y*k+v)[3];
        const bit=Number(alpha>16*k*k);
        if(box.alpha[y*w+x]!==bit)assert.fail(meta.id+' 판정 오류 '+i+' @ '+x+','+y);
        if(bit){l=Math.min(l,x);t=Math.min(t,y);r=Math.max(r,x+1);b=Math.max(b,y+1);}
      }
      assert.deepEqual([box.left,box.top,box.right,box.bottom],[l,t,r,b]);
    }
  });
}

for (const file of portraits) {
  test(`추가 디지몬 초상: ${file} — 파일이 있다`, () => {
    assert.ok(fs.existsSync(path.join(ASSETS, file)), file);
  });
}

/** HD 목록(web/assets/hd/hd-sprites.js)과 원래 시트 정보(sprites.js + added-sprites.js) */
function hdList() {
  const window = {};
  vm.runInNewContext(fs.readFileSync(path.join(ASSETS, 'hd', 'hd-sprites.js'), 'utf8'), { window });
  return window.HD_SPRITES || {};
}
const allMeta = (() => {
  const window = {};
  vm.runInNewContext(fs.readFileSync(path.join(ASSETS, 'sprites.js'), 'utf8'), { window });
  return new Map([...window.SPRITES, ...metas].map((m) => [m.id, m]));
})();

test('HD 목록을 읽을 수 있다', () => { assert.equal(typeof hdList(), 'object'); });

for (const [id, scale] of Object.entries(hdList())) {
  test(`HD 도트: ${id} — 원래 칸의 ${scale}배, 칸 배치가 같다`, () => {
    const meta = allMeta.get(id);
    assert.ok(meta, `${id}: 원래 시트 정보(sprites.js·added-sprites.js)에 없음`);
    assert.equal(scale, HD_SCALE, `${id}: HD 배율은 ${HD_SCALE}배로 맞춘다`);
    const file = path.join(ASSETS, 'hd', `${id}.png`);
    assert.ok(fs.existsSync(file), `web/assets/hd/${id}.png 없음`);
    const png = readPng(file);
    if (Object.hasOwn(animations.sprites, id)) checkMeals(meta, png, scale);
    assert.equal(png.height, meta.height * scale, `${id}: 높이 ${png.height}, 필요 ${meta.height * scale}`);
    assert.ok(png.width >= meta.width * meta.frames * scale, `${id}: 너비 ${png.width}, 필요 ${meta.width * meta.frames * scale} 이상`);
  });
}

test('PNG 해석기 점검: 원작 스프라이트는 기준을 지킨다', () => {
  const window = {};
  vm.runInNewContext(fs.readFileSync(path.join(ASSETS, 'sprites.js'), 'utf8'), { window });
  for (const meta of window.SPRITES.filter((m) => /^[a-z]\d{3}_/.test(m.id) && fs.existsSync(path.join(ASSETS, `${m.id}.png`))).slice(0, 30)) {
    const png = readPng(path.join(ASSETS, `${meta.id}.png`));
    for (let i = 0; i < Math.min(meta.frames, Math.floor(png.width / meta.width)); i++) {
      const r = inspect(png, i * meta.width, 0, meta.width, meta.height);
      assert.ok(r.colors <= ORIGINAL_MAX_COLORS && !r.semi, `${meta.name} 칸 ${i}: ${r.colors}색`);
    }
  }
});

/**
 * 진화 칸(동작 39가 쓰는 칸)은 원작처럼 불투명한 흰색 실루엣이다 (형규 지정 2026-12-09, docs/sprite-spec.md 3장).
 * 원작 216종: 진화 칸이 흰색 (255,255,255) 한 색·반투명 없음. 추가 디지몬 HD는 가장자리 안티에일리어싱만 허용.
 */
function checkEvolveCell(meta, png, scale) {
  const bank = animations.banks[animations.sprites[meta.id]];
  const w = meta.width * scale, h = meta.height * scale;
  for (const [cell] of bank[39].frames) {
    let visible = 0, opaque = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const [r, g, b, a] = png.rgba(cell * w + x, y);
      if (!a) continue;
      visible++;
      if (a === 255) opaque++;
      assert.ok(r === 255 && g === 255 && b === 255, `${meta.id} 진화 칸 ${cell}: 흰색이 아닌 픽셀 (${r},${g},${b}) @${x},${y}`);
    }
    assert.ok(visible > 0, `${meta.id} 진화 칸 ${cell}: 비어 있음`);
    if (scale === 1) assert.equal(opaque, visible, `${meta.id} 진화 칸 ${cell}: 1배는 반투명 없이`);
    else assert.ok(opaque / visible >= 0.8, `${meta.id} 진화 칸 ${cell}: HD 불투명 비율 ${(opaque / visible).toFixed(2)} (가장자리 말고는 불투명)`);
  }
}
for (const meta of metas) {
  test(`추가 디지몬 진화 칸: ${meta.name} — 원작처럼 불투명 흰색 실루엣`, () => {
    const hd = path.join(ASSETS, 'hd', `${meta.id}.png`);
    checkEvolveCell(meta, readPng(hd), HD_SCALE);
  });
}
