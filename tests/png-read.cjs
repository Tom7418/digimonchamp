'use strict';
// 테스트용 작은 PNG 해석기 (tests/sprite-rules.test.cjs의 것과 같음)
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const assert = require('node:assert/strict');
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

module.exports = { readPng };
