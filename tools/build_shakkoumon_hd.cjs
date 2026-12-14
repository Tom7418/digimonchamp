'use strict';
/**
 * Build Shakkoumon's (토우몬) 4x HD display sheet and 1x collision/base sheet
 * from tools/shakkoumon-hd-poses.png (15 authored 288x224 poses).
 * 원본: 제미나이 작업(PixelLab + Shakkoumon.png 조합), 2026-12-14 Claude가 번호를 x121로 옮김 (x015는 도도몬)
 * Zero external dependencies — uses built-in Node fs/zlib.
 * 빌드한 뒤 진화 칸(12)을 원작 규칙대로 흰 실루엣으로: python tools/evolve_cells.py (docs/sprite-spec.md 3장)
 */
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const TOOLS = __dirname;
const ASSETS = path.join(TOOLS, '..', 'web', 'assets');
const CW = 288;
const CH = 224;
const BW = 72;
const BH = 56;

const crcTable = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const b = Buffer.alloc(12 + data.length);
  b.writeUInt32BE(data.length, 0);
  b.write(type, 4, 4, 'latin1');
  data.copy(b, 8);
  b.writeUInt32BE(crc32(b.subarray(4, 8 + data.length)), 8 + data.length);
  return b;
}
function readPng(file) {
  const buf = fs.readFileSync(file);
  let off = 8;
  let ihdr;
  const idat = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('latin1', off + 4, off + 8);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === 'IHDR') ihdr = { width: data.readUInt32BE(0), height: data.readUInt32BE(4), depth: data[8], color: data[9] };
    else if (type === 'IDAT') idat.push(data);
    off += 12 + len;
  }
  const { width, height } = ihdr;
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = width * 4;
  const rgba = Buffer.alloc(width * height * 4);
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)];
    const line = Buffer.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    for (let i = 0; i < stride; i++) {
      const a = i >= 4 ? line[i - 4] : 0;
      const b = prev[i];
      const c = i >= 4 ? prev[i - 4] : 0;
      const p = a + b - c;
      const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      line[i] = (line[i] + [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][f]) & 255;
    }
    line.copy(rgba, y * stride);
    prev = line;
  }
  return { width, height, rgba };
}
function writePng(file, w, h, rgba) {
  const raw = Buffer.alloc(h * (w * 4 + 1));
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  fs.writeFileSync(file, Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}
function bbox(cell) {
  let minx = CW, maxx = 0, miny = CH, maxy = 0, found = false;
  for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
    if (cell[(y * CW + x) * 4 + 3] > 0) {
      found = true;
      if (x < minx) minx = x;
      if (x > maxx) maxx = x;
      if (y < miny) miny = y;
      if (y > maxy) maxy = y;
    }
  }
  return found ? { minx, miny, maxx: maxx + 1, maxy: maxy + 1 } : null;
}
function hexRgb(hex) {
  const v = parseInt(hex.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}
function tint(source, darkHex, lightHex) {
  const [dr, dg, db] = hexRgb(darkHex);
  const [lr, lg, lb] = hexRgb(lightHex);
  const out = Buffer.from(source);
  for (let i = 0; i < out.length; i += 4) {
    if (out[i + 3] === 0) continue;
    const lum = (0.299 * out[i] + 0.587 * out[i + 1] + 0.114 * out[i + 2]) / 255;
    out[i] = Math.round(dr + (lr - dr) * lum);
    out[i + 1] = Math.round(dg + (lg - dg) * lum);
    out[i + 2] = Math.round(db + (lb - db) * lum);
  }
  return out;
}
function drawSegment(buf, x0, y0, x1, y1, color, halfWidth) {
  const [cr, cg, cb] = hexRgb(color);
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1) * 2;
  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    const cx = x0 + (x1 - x0) * t;
    const cy = y0 + (y1 - y0) * t;
    const xStart = Math.max(0, Math.floor(cx - halfWidth));
    const xEnd = Math.min(CW - 1, Math.ceil(cx + halfWidth));
    const yStart = Math.max(0, Math.floor(cy - halfWidth));
    const yEnd = Math.min(CH - 1, Math.ceil(cy + halfWidth));
    for (let y = yStart; y <= yEnd; y++) for (let x = xStart; x <= xEnd; x++) {
      if (Math.hypot(x - cx, y - cy) <= halfWidth) {
        const i = (y * CW + x) * 4;
        buf[i] = cr; buf[i + 1] = cg; buf[i + 2] = cb; buf[i + 3] = 255;
      }
    }
  }
}
function bound(source) {
  const b = bbox(source);
  const out = Buffer.from(source);
  const y = b.maxy - Math.max(8, Math.round((b.maxy - b.miny) * 0.38));
  const cord = Buffer.alloc(CW * CH * 4);
  drawSegment(cord, b.minx, y, b.maxx, y + 4, '#56415a', 2);
  drawSegment(cord, b.minx, y - 1, b.maxx, y + 3, '#dfb87b', 1);
  for (let i = 0; i < out.length; i += 4) {
    if (out[i + 3] === 0 || cord[i + 3] === 0) continue;
    out[i] = cord[i]; out[i + 1] = cord[i + 1]; out[i + 2] = cord[i + 2];
  }
  return out;
}
function makeBlink(idle) {
  const out = Buffer.from(idle);
  for (let y = 65; y < 92; y++) for (let x = 96; x < 164; x++) {
    const i = (y * CW + x) * 4;
    if (out[i + 3] === 0) continue;
    if (out[i] > 185 && out[i + 1] > 165 && out[i + 2] < 105) {
      out[i] = 70; out[i + 1] = 74; out[i + 2] = 84;
    }
  }
  return out;
}
function makeBow(source, px, py, angleDeg, dipPx) {
  const top = bbox(source).miny;
  const shoulder = py - Math.max(8, (py - top) * 0.40);
  const out = Buffer.alloc(CW * CH * 4);
  for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
    const t = Math.min(1, Math.max(0, (py - y) / (py - shoulder)));
    const weight = t * t * (3 - 2 * t);
    const a = (angleDeg * weight * Math.PI) / 180;
    const dx = x - px;
    const dy = y - py - dipPx * weight;
    const sx = Math.round(px + Math.cos(a) * dx - Math.sin(a) * dy);
    const sy = Math.round(py + Math.sin(a) * dx + Math.cos(a) * dy);
    if (sx < 0 || sx >= CW || sy < 0 || sy >= CH) continue;
    const si = (sy * CW + sx) * 4;
    if (source[si + 3] === 0) continue;
    source.copy(out, (y * CW + x) * 4, si, si + 4);
  }
  return out;
}
function downsample4x(cell) {
  const out = Buffer.alloc(BW * BH * 4);
  for (let by = 0; by < BH; by++) for (let bx = 0; bx < BW; bx++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let dy = 0; dy < 4; dy++) for (let dx = 0; dx < 4; dx++) {
      const si = ((by * 4 + dy) * CW + (bx * 4 + dx)) * 4;
      const sa = cell[si + 3];
      r += cell[si] * sa;
      g += cell[si + 1] * sa;
      b += cell[si + 2] * sa;
      a += sa;
    }
    const di = (by * BW + bx) * 4;
    if (a > 0) {
      out[di] = Math.round(r / a);
      out[di + 1] = Math.round(g / a);
      out[di + 2] = Math.round(b / a);
      out[di + 3] = Math.round(a / 16);
    }
  }
  return out;
}

function build() {
  const strip = readPng(path.join(TOOLS, 'shakkoumon-hd-poses.png'));
  const nPoses = strip.width / CW;
  if (nPoses !== 15 || strip.height !== CH) {
    throw new Error(`Expected 15 poses (${15 * CW}x${CH}), got ${strip.width}x${strip.height}`);
  }
  const poses = Array.from({ length: nPoses }, (_, i) => {
    const cell = Buffer.alloc(CW * CH * 4);
    for (let y = 0; y < CH; y++) {
      strip.rgba.copy(cell, y * CW * 4, (y * strip.width + i * CW) * 4, (y * strip.width + (i + 1) * CW) * 4);
    }
    return cell;
  });

  const [
    idle1, idle2, walk1, walk2, walk3, strike, hurt, down,
    sleep, ready, nigimitama, aramitamaCharge, aramitama, cheer, eatBite,
  ] = poses;

  const blink = makeBlink(idle1);
  const eatChew = makeBow(idle1, 148, 128, 10, 3);

  const cells = [
    idle1, walk1, strike, hurt, down, blink, sleep, ready, cheer, nigimitama,
    tint(hurt, '#70323d', '#ffd9ad'),
    tint(hurt, '#1f2432', '#323948'),
    tint(idle1, '#deded0', '#fffff1'),
  ];
  for (const idx of [0, 1, 3, 6, 5]) cells.push(bound(cells[idx]));
  cells.push(idle2, aramitama, walk2, walk3, aramitamaCharge);
  cells.push(eatBite, eatChew, bound(eatBite), bound(eatChew));

  const hdSheet = Buffer.alloc(CW * cells.length * CH * 4);
  const baseSheet = Buffer.alloc(BW * cells.length * BH * 4);
  cells.forEach((cell, i) => {
    if (!bbox(cell)) throw new Error(`Empty cell ${i}`);
    for (let y = 0; y < CH; y++) {
      cell.copy(hdSheet, (y * CW * cells.length + i * CW) * 4, y * CW * 4, (y + 1) * CW * 4);
    }
    const low = downsample4x(cell);
    for (let y = 0; y < BH; y++) {
      low.copy(baseSheet, (y * BW * cells.length + i * BW) * 4, y * BW * 4, (y + 1) * BW * 4);
    }
  });

  writePng(path.join(ASSETS, 'hd', 'x121_shakkoumon.png'), CW * cells.length, CH, hdSheet);
  writePng(path.join(ASSETS, 'x121_shakkoumon.png'), BW * cells.length, BH, baseSheet);

  // Measure 1x idle bounds for portrait metadata
  const first = downsample4x(idle1);
  let minx = BW, maxx = 0, miny = BH, maxy = 0;
  for (let y = 0; y < BH; y++) for (let x = 0; x < BW; x++) {
    if (first[(y * BW + x) * 4 + 3] > 0) {
      if (x < minx) minx = x; if (x > maxx) maxx = x;
      if (y < miny) miny = y; if (y > maxy) maxy = y;
    }
  }
  console.log('x121_shakkoumon built:', cells.length, 'cells. 1x idle bounds:', { x: minx, y: miny, width: maxx - minx + 1, height: maxy - miny + 1 });
}

build();
