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

test('UP 대기는 원본 순서와 16fps를 두 주기 유지하고 다른 동작과 셀을 공유하지 않는다', () => {
  const box = {};
  vm.runInNewContext(fs.readFileSync(path.join(ASSETS, '../animation.js'), 'utf8'), {window:box});
  vm.runInNewContext(fs.readFileSync(path.join(ASSETS, 'animations.js'), 'utf8'), {window:box});
  const player = box.createAnimationPlayer({...box.DIGIMON_ANIMATIONS, ...animations});
  const source = fs.readFileSync(path.join(__dirname, '../docs/baked-review/data.js'), 'utf8');
  const rows = vm.runInNewContext(source + '\nroster');
  const sourceById = new Map(rows.map(r => [r.id, r.source]));
  const rowsBySource = new Map(rows.map(r => [r.source, r]));
  let count = 0;
  for (const m of metas) {
    const key = sourceById.get(m.id) ?? (m.id === 'x001_xvmon' ? 'exveemon' : m.id.slice(5));
    const reference = rowsBySource.get(key)?.clips.idle;
    if (!reference) { assert.ok(!m.bakedIdle, m.id); continue; }
    count++;
    const bank = animations.banks[animations.sprites[m.id]];
    const shared = new Set(bank.slice(1).flatMap(c => c.frames.map(f => f[0])));
    const ticks = reference.flatMap(([cell, n]) => Array(n).fill(cell));
    assert.ok(m.bakedIdle && bank[0].loop, m.id);
    assert.equal(player.duration(m.id, 'idle'), ticks.length / 16, m.id);
    assert.equal(player.duration(m.id, 'seq_14'), 56 / 60, m.id);
    const map = new Map();
    for (let i=0; i<2*ticks.length; i++) {
      const cell = player.sample(m.id, i%2 ? 'idle' : 'seq_0', i / 16);
      const ref = ticks[i%ticks.length];
      if (!map.has(ref)) map.set(ref, cell);
      assert.equal(cell, map.get(ref), m.id);
      assert.ok(!shared.has(cell), m.id);
    }
    assert.ok(map.size > 0 && new Set(map.values()).size > 1, m.id);
  }
  assert.equal(count, 109);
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
const fixedMealOutline = new Set([37,46,69,38,63,101,33,49,54,76,78,84,85,90,103,106,118,120,26,48,52,56,57,67,107,109,110]);
const fixedRope = new Set([19, 21, 23, 28, 29, 30, 31, 51, 59, 66, 71, 83, 86, 87, 93, 94, 96, 104, 105, 114, 116]);
const fixedBlinkOutline = new Set([17, 19, 20, 21, 22, 23, 24, 29, 31, 34, 40, 64, 66, 87, 88, 93, 94, 105, 112, 113]);

function checkMeals(meta, png, scale) {
  const bank = animations.banks[animations.sprites[meta.id]];
  const other = new Set(bank.flatMap((clip, i) => i === 14 || i === 24 ? [] : clip.frames.map(([f]) => f)));
  const w = meta.width * scale, h = meta.height * scale;
  const pixels = (cell) => {
    const buf = visibleCell(png, w, h, cell);
    assert.ok(buf.some(v => v), meta.id + ' empty cell ' + cell);
    return buf;
  };
  // 표정만 바뀌는 종은 손, 무기, 몸통, 포획 로프까지 윤곽을 유지한다.
  const id = Number(meta.id.slice(1, 4));
  if (fixedMealOutline.has(id) || fixedBlinkOutline.has(id)) {
    for (const base of [0, 16]) {
      // 눈감기·식사의 원화는 0번 칸이다. UP 전용 대기는 다른 자세로 시작할 수 있다.
      const idle = pixels(base ? bank[base].frames[0][0] : 0);
      for (const i of fixedMealOutline.has(id) ? [base + 1, base ? 24 : 14] : [base + 1]) {
        for (const [k] of bank[i].frames) {
          const frame = pixels(k);
          for (let j = 3; j < idle.length; j += 4) {
            if (idle[j] !== frame[j]) assert.fail(meta.id + ' 윤곽 변경 seq_' + i + ' 셀 ' + k);
          }
        }
      }
    }
  }
  // 해바라기몬은 식사 때 양손을 가리지 않도록 로프를 허리로 내린다.
  if (fixedRope.has(id)) {
    const idle = pixels(0), bound = pixels(13);
    for (const [i, [k]] of bank[14].frames.entries()) {
      const meal = pixels(k), tied = pixels(bank[24].frames[i][0]);
      for (let j = 0; j < idle.length; j += 4) {
        const from = id === 104 ? j - 4 * scale * w * 4 : j;
        const rope = from >= 0 && idle.readUInt32LE(from) !== bound.readUInt32LE(from);
        const expected = rope ? bound.readUInt32LE(from) : meal.readUInt32LE(j);
        if (tied.readUInt32LE(j) !== expected) assert.fail(meta.id + ' 식사 로프 이동 @' + j / 4);
      }
    }
  }
  // 위치만 달라진 그림도 같은 자세로 비교한다.
  const cache = new Map();
  function trimmed(cell) {
    if (cache.has(cell)) return cache.get(cell);
    const buf = pixels(cell);
    let left = w, right = 0, top = h, bottom = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (!buf[(y * w + x) * 4 + 3]) continue;
      left = Math.min(left, x);
      right = Math.max(right, x + 1);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y + 1);
    }
    const lines = [Buffer.from((right - left) + 'x' + (bottom - top) + ':')];
    for (let y = top; y < bottom; y++) {
      lines.push(buf.subarray((y * w + left) * 4, (y * w + right) * 4));
    }
    const result = Buffer.concat(lines);
    cache.set(cell, result);
    return result;
  }
  const poses = ids => ids.flatMap(i => bank[i].frames.map(([k]) => trimmed(k)));
  // 셀 번호가 달라도 투명 여백을 제외한 그림이 같으면 동작이 섞여 보인다.
  const hurtArt = poses([5, 6]).filter(p => !p.equals(trimmed(0)));
  const restingArt = poses([0, 13, 15]).concat(trimmed(bank[37].frames.at(-1)[0]));
  for (const i of [7, 8, 9, 10]) {
    const attack = bank[i];
    if (i !== 10) {
      assert.ok(!trimmed(attack.hitCell).equals(trimmed(bank[10].hitCell)),
        meta.id + ' 기본 공격과 기술의 명중 그림 중복 seq_' + i);
    }
    for (const [k] of attack.frames) {
      assert.ok(!hurtArt.some(p => p.equals(trimmed(k))), meta.id + ' 공격 중 피격 그림 ' + i + '/' + k);
    }
    assert.ok(!restingArt.some(p => p.equals(trimmed(attack.hitCell))), meta.id + ' 명중 시 대기·수면·쓰러짐 ' + i);
  }
  const movement = {14: poses([0, 2, 3]), 24: poses([16, 18, 19])};
  if (id === 1 || id >= 13) {
    for (const i of [7, 8, 9, 10]) {
      const impact = trimmed(bank[i].hitCell);
      assert.ok(!movement[14].some(p => p.equals(impact)), meta.id + ' 이동과 명중 중복 ' + i);
    }
    const fallen = trimmed(bank[37].frames.at(-1)[0]);
    const asleep = trimmed(bank[13].frames[0][0]);
    assert.ok(hurtArt.every(p => !p.equals(fallen) && !p.equals(asleep)), meta.id + ' 피격과 쓰러짐·수면 중복');
  }
  // HD 좌표. 입, 팔, 투구 이외의 부분은 대기 자세를 유지한다.
  const mealArea = {
    x018: [60, 59, 98, 83], x041: [89, 95, 117, 135],
    x042: [97, 119, 115, 137], x058: [150, 139, 190, 163],
    x064: [78, 69, 110, 91], x079: [113, 51, 125, 61],
    x080: [134, 103, 152, 115], x097: [178, 71, 188, 85],
    x098: [98, 69, 112, 79], x099: [116, 63, 130, 73],
    x111: [135, 53, 149, 71], x112: [87, 69, 125, 93],
    x113: [74, 75, 98, 89],
    x021: [56, 96, 84, 112],
    x028: [72, 104, 96, 120], x031: [72, 84, 92, 100],
    x037: [118, 61, 138, 83], x034: [114, 90, 144, 110],
    x046: [109, 81, 141, 101], x069: [136, 47, 154, 55],
  }[meta.id.slice(0, 4)];
  // 왼쪽을 본 구미몬의 식사 표정은 양 눈과 입 세 영역에서만 바뀐다.
  const areas = id === 22 ? [[68,59,82,73], [92,61,110,73], [74,71,98,85]] : [mealArea];
  if (areas[0] && scale === 4) {
    const idle = pixels(0);
    for (const [k] of bank[14].frames) {
      const pose = pixels(k);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        if (areas.some(([l,t,r,b]) => x >= l && x < r && y >= t && y < b)) continue;
        const offset = (y * w + x) * 4;
        assert.equal(pose.readUInt32LE(offset), idle.readUInt32LE(offset),
          meta.id + ' 식사 중 고정 부위 변경 ' + k + ' @' + x + ',' + y);
      }
    }
  }
  if (/^x(061|074)_/.test(meta.id)) {
    const hit = trimmed(bank[5].frames[0][0]);
    assert.ok(movement[14].every(p => !hit.equals(p)), meta.id + ' 피격과 이동 중복');
    for (const k of [10, 11]) {
      const normal = pixels(bank[5].frames[0][0]), effect = pixels(k);
      for (let j = 3; j < normal.length; j += 4) {
        assert.equal(normal[j], effect[j], meta.id + ' 피격 효과 실루엣 ' + k);
      }
    }
  }
  const seen = [pixels(bank[0].frames[0][0]), pixels(bank[16].frames[0][0])];
  if ([17,18,19,20,21,22,23,24,28,53].includes(id)) {
    const rest = poses([0]);
    assert.ok(bank[0].loop && rest.some(p => !p.equals(rest[0])), meta.id + ' 대기 자세 누락');
    assert.equal(new Set([7,8,9,10].map(i => trimmed(bank[i].hitCell).toString('base64'))).size, 4,
      meta.id + ' 기술·기본 공격 명중 자세 중복');
    if (id === 53) {
      assert.ok(poses([2,3]).every(p => !rest.some(q => q.equals(p))), '황제드라몬 지상 대기와 비행 분리');
    }
  }
  if (meta.capture === false) {
    // 궁극체의 예약 칸은 일반 자세를 그대로 보관한다.
    for (const [normal, reserved] of [[0, 13], [1, 14], [3, 15], [6, 16], [5, 17],
      ...bank[18].frames.filter(([cell]) => cell > 17).map(([cell]) => [cell === 19 ? 18 : 20, cell]),
      [meta.frames - 4, meta.frames - 2], [meta.frames - 3, meta.frames - 1]]) {
      assert.ok(pixels(normal).equals(pixels(reserved)), meta.id + ' unexpected capture art ' + reserved);
    }
  }
  for (const i of [14, 24]) {
    const clip = bank[i];
    assert.ok(clip.loop);
    assert.deepEqual(Array.from(clip.frames, ([, ticks]) => ticks), [25, 31]);
    for (const [cell] of clip.frames) {
      assert.ok(cell >= 0 && cell < meta.frames && !other.has(cell), meta.id + ' shared meal cell ' + cell);
      const pose = pixels(cell);
      const art = trimmed(cell);
      for (const walk of movement[i]) {
        assert.ok(!art.equals(walk), meta.id + ' 식사와 이동 중복 ' + cell);
      }
      if (meta.capture !== false || i === 14) {
        assert.ok(seen.every(old => !old.equals(pose)), meta.id + ' duplicate meal pose ' + cell);
      }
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

test('후보 시트의 포획 칸은 일반 동작과 겹치지 않는다', () => {
  for (const m of metas.filter(m => /^x\d{3}_/.test(m.id) && Number(m.id.slice(1, 4)) >= 17)) {
    const bank = animations.banks[animations.sprites[m.id]];
    const free = new Set(bank.flatMap((clip, i) =>
      i >= 16 && i <= 25 ? [] : clip.frames.map(([cell]) => cell)));
    for (const [index, clip] of bank.slice(16, 26).entries()) {
      for (const [cell] of clip.frames) {
        assert.ok(!free.has(cell), m.id + ' seq_' + (index + 16) + ' shares cell ' + cell);
      }
    }
  }
});

test('추가 디지몬의 40개 시퀀스와 명중 시점은 실제 셀에 대응한다', () => {
  for (const meta of metas) {
    const bank = animations.banks[animations.sprites[meta.id]];
    assert.equal(bank.length, 40, meta.id);
    for (const [i, clip] of bank.entries()) {
      const label = meta.id + ' seq_' + i;
      assert.ok(clip.frames.length, label);
      let elapsed = 0, hit = false;
      for (const [k, ticks] of clip.frames) {
        assert.ok(Number.isInteger(k) && k >= 0 && k < meta.frames, label);
        assert.ok(Number.isInteger(ticks) && ticks > 0, label);
        if (elapsed === clip.hitTick && k === clip.hitCell) hit = true;
        elapsed += ticks;
      }
      if (clip.hitTick != null || clip.hitCell != null) assert.ok(hit, label);
    }
  }
});
