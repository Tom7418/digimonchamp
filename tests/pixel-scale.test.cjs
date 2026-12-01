'use strict';
// web/pixel-scale.js: 소수 배율에서 도트를 그리는 방식 선택과 디지몬 배율 맞춤 (docs/design.md 'HD 도트')
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ctx = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'web', 'pixel-scale.js'), 'utf8'), ctx);
const P = ctx.window.PixelScale;
const small = { smoothing: false, isHD: false, pixels: 64 * 45 };

test('정수 배율·4배 이상은 그대로(가장 가까운 점), 부드럽게 켠 그림도 그대로', () => {
  assert.equal(P.plan(2, small), 'native');
  assert.equal(P.plan(3.02, small), 'native');
  assert.equal(P.plan(4.7, small), 'native');
  assert.equal(P.plan(1.5, { ...small, smoothing: true }), 'native');
});
test('절충안: 실제 배율 2 미만은 원작처럼 가장 가까운 점으로 (형규 2026-12-01)', () => {
  assert.equal(P.MIN_SHARP, 2);
  assert.equal(P.plan(1.37, small), 'native');
  assert.equal(P.plan(1.6, small), 'native');
  assert.equal(P.plan(0.7, small), 'native');
});
test('2~4배 사이는 내림 정수배로 키운 뒤 부드럽게 늘린다 (sharp-bilinear)', () => {
  assert.equal(P.plan(2.4, small), 2);
  assert.equal(P.plan(3.6, small), 3);
});
test('HD 그림은 부드럽게 줄인다', () => {
  assert.equal(P.plan(2.5, { ...small, isHD: true }), 'smooth');
  assert.equal(P.plan(0.7, { ...small, isHD: true }), 'smooth');
});
test('디지몬 배율 맞춤: 실제 배율이 정수에서 12% 안이면 정수로, 아니면 그대로', () => {
  const at = (k) => ({ getTransform: () => ({ a: k, b: 0, c: 0, d: k }) });
  assert.equal(P.snapScale(at(0.945), 2) * 0.945, 2); // 1.89 → 2
  assert.equal(P.snapScale(at(-1), 1.95), 2); // 좌우 뒤집기(음수)도 크기로 본다
  assert.equal(P.snapScale(at(1), 1.5), 1.5); // 1.5는 그대로
  assert.equal(P.snapScale(at(2), 2.5), 2.5); // 실제 5배 이상은 손대지 않음
});
