'use strict';
// 웹판 추가 디지몬 도트가 원작 스프라이트와 같은 규칙을 지키는지 본다 (docs/roadmap.md '추가 디지몬 도트 기준').
// 원작 근거: web/assets 원본 변환 스프라이트 13,246프레임 전체를 세어 보면 한 프레임의 불투명 색은 최대 15색
// (DS 4비트 팔레트 16색 중 1색이 투명), 반투명 픽셀은 0개다 (Claude 확인 2026-11-30).
// 큰 그림을 줄여 만든 도트는 경계에 중간색이 수백 개 생겨 흐릿하고 지글거려 보이므로 여기서 걸러낸다.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const zlib = require('node:zlib');

const ASSETS = path.join(__dirname, '..', 'web', 'assets');
const MAX_COLORS = 15;
const EFFECT_CELLS = { x001_xvmon: new Set([40, 41, 42, 58]) };
const LINE_EFFECT_CELLS = new Set([10, 11, 12]);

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
  return { colors, semi };
}

/** added-sprites.js를 실행해 추가 종 목록(meta)과 따로 쓰는 초상 그림 파일을 모은다. */
function addedSheets() {
  const metas = [];
  const window = { SPRITES: { some: () => false, push: (m) => metas.push(m) }, DIGIMON_ANIMATIONS: { sprites: {}, banks: [] } };
  const src = fs.readFileSync(path.join(ASSETS, 'added-sprites.js'), 'utf8');
  vm.runInNewContext(src, { window });
  const portraits = [...src.matchAll(/image:\s*'([^']+\.png)'/g)].map((m) => m[1]);
  return { metas, portraits };
}

const { metas, portraits } = addedSheets();

test('원작 기준 확인용: 추가 디지몬 목록을 읽을 수 있다', () => {
  assert.ok(metas.length >= 1);
  for (const m of metas) assert.ok(m.name && m.id && m.width && m.height && m.frames, JSON.stringify(m));
});

for (const meta of metas) {
  test(`추가 디지몬 도트 기준: ${meta.name} — 공통 15색 팔레트, 반투명 픽셀 없음`, () => {
    const png = readPng(path.join(ASSETS, `${meta.id}.png`));
    assert.equal(png.width, meta.width * meta.frames);
    assert.equal(png.height, meta.height);
    const palette = new Set();
    const effects = EFFECT_CELLS[meta.id] ?? (meta.id.match(/^x00[2-6]_/) ? LINE_EFFECT_CELLS : new Set());
    const bad = [];
    for (let i = 0; i < meta.frames; i++) {
      const r = inspect(png, i * meta.width, 0, meta.width, meta.height);
      assert.ok(r.colors.size > 0, `빈 칸: ${meta.name} ${i}`);
      if (r.colors.size > MAX_COLORS || r.semi) bad.push(`칸 ${i}: ${r.colors.size}색${r.semi ? `, 반투명 ${r.semi}px` : ''}`);
      if (!effects.has(i)) for (const color of r.colors) palette.add(color);
    }
    assert.ok(palette.size <= MAX_COLORS, `${meta.name} 공통 팔레트: ${palette.size}색`);
    assert.deepEqual(bad, [], `${meta.name} (${meta.id}.png)은 원작 도트 기준을 넘는다. 큰 그림을 줄이지 말고 16색 팔레트로 직접 찍어 주세요 (docs/roadmap.md '추가 디지몬 도트 기준')`);
  });
}

for (const file of portraits) {
  test(`추가 디지몬 초상 기준: ${file} — 불투명 ${MAX_COLORS}색 이하, 반투명 픽셀 없음`, () => {
    const png = readPng(path.join(ASSETS, file));
    const r = inspect(png, 0, 0, png.width, png.height);
    assert.ok(r.colors.size > 0 && r.colors.size <= MAX_COLORS && !r.semi, `${file}: ${r.colors.size}색, 반투명 ${r.semi}px`);
  });
}

test('PNG 해석기 점검: 원작 스프라이트는 기준을 지킨다', () => {
  const window = {};
  vm.runInNewContext(fs.readFileSync(path.join(ASSETS, 'sprites.js'), 'utf8'), { window });
  for (const meta of window.SPRITES.filter((m) => /^[a-z]\d{3}_/.test(m.id) && fs.existsSync(path.join(ASSETS, `${m.id}.png`))).slice(0, 30)) {
    const png = readPng(path.join(ASSETS, `${meta.id}.png`));
    for (let i = 0; i < Math.min(meta.frames, Math.floor(png.width / meta.width)); i++) {
      const r = inspect(png, i * meta.width, 0, meta.width, meta.height);
      assert.ok(r.colors.size <= MAX_COLORS && !r.semi, `${meta.name} 칸 ${i}: ${r.colors.size}색`);
    }
  }
});
