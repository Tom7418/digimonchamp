'use strict';
// 사냥 지도 칸 해석(NBSR): 아래 14비트 타일 번호, bit14 좌우·bit15 상하 반전.
// 예전 도구는 16비트 전체를 타일 번호로 읽어 반전된 칸이 8x8 검은 구멍으로 빠졌다(기계 공장 291칸, 하수도 1504칸, 용암지대 밤 660칸 등).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { readPng } = require('./png-read.cjs');
const ROOT = path.join(__dirname, '..');

function blackTiles(file) {
  const png = readPng(path.join(ROOT, 'web/assets/fields', file));
  let n = 0;
  for (let ty = 0; ty < png.height / 8; ty++) for (let tx = 0; tx < png.width / 8; tx++) {
    let black = true;
    for (let y = 0; y < 8 && black; y++) for (let x = 0; x < 8; x++) {
      const [r, g, b] = png.rgba(tx * 8 + x, ty * 8 + y);
      if (r || g || b) { black = false; break; }
    }
    if (black) n++;
  }
  return n;
}

test('반전 칸이 빠진 검은 구멍이 없다 (기계 공장)', () => {
  assert.equal(blackTiles('10_01.png'), 0);
});

test('다른 지상 지도에 남은 검은 칸은 원작 동굴 입구 안쪽뿐이다 (예전 135~660칸 → 50칸 이하)', () => {
  for (const f of ['02_01.png', '02_02.png', '03_02.png', '15_01.png', '15_02.png', '16_02.png', '18_02.png']) assert.ok(blackTiles(f) <= 50, f);
});

test('지하 지도의 검은 칸은 원작의 막힌 곳 표현으로 남는다 (크롬 광산·하수도)', () => {
  assert.ok(blackTiles('09_01.png') > 3000);
  assert.ok(blackTiles('11_01.png') > 3000);
});

test('지도·물·케이지 변환 도구가 NBSR 칸을 같은 방식으로 읽는다', () => {
  const tool = (f) => fs.readFileSync(path.join(ROOT, 'tools', f), 'utf8');
  assert.match(tool('extract_hunt_maps.py'), /e & 0x3fff, e & 0x4000, e & 0x8000/);
  assert.match(tool('extract_hunt_liquid.py'), /\(e & 0x3fff\)\*64/);
  assert.match(tool('extract_cage_fields.py'), /entry & 0x4000[\s\S]*entry & 0x8000[\s\S]*\(entry & 0x3fff\)/);
  assert.match(tool('extract_battle_maps.py'), /entry&0x3fff/);
});
