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

test('사육장 30마리의 행렬은 한 번만 읽고 다음 프레임의 줌과 HD 보간을 반영한다',()=>{
 let reads=0,k=.945;
 const draws=[],img={width:20,height:20};
 const ctx={getTransform(){reads++;return {a:-k,b:0,c:0,d:k};},
   drawImage(...args){draws.push([this.imageSmoothingEnabled,...args]);},imageSmoothingEnabled:false};
 assert.equal(P.spriteBatch(ctx),null);
 P.install(ctx);
 const frame=P.spriteBatch(ctx);
 for(let i=0;i<30;i++){
   const size=frame.snapScale(2)*20;
   frame.drawImage(img,0,0,20,20,i,0,size,size);
 }
 assert.equal(draws.length,30);
 assert.ok(Math.abs(draws[0].at(-1)*k-40)<1e-8);
 assert.equal(reads,1);
 k=1.5;
 const next=P.spriteBatch(ctx);
 assert.equal(next.snapScale(2),2);
 assert.equal(reads,2);
 next.drawImage(P.markHD(img),0,0,20,20,0,0,10,10);
 assert.equal(draws.at(-1)[0],true);
 assert.equal(ctx.imageSmoothingEnabled,false);
 assert.equal(reads,2);
});
test('매 프레임 바뀌는 캔버스(markDynamic)는 판(touch)이 바뀔 때만 다시 키우고, 키운 그림은 양선형(low)으로 늘린다 (0.52.1 최적화)', () => {
  const calls = [];
  const mkCtx = (name) => { const c = { name, imageSmoothingEnabled: false, imageSmoothingQuality: 'low', setTransform() {}, clearRect() {}, drawImage(img, ...a) { calls.push({ on: name, img: img.name ?? img, a, q: c.imageSmoothingQuality, s: c.imageSmoothingEnabled }); } }; return c; };
  const sandbox = { window: {}, OffscreenCanvas: class { constructor(w, h) { this.width = w; this.height = h; this.name = 'scratch'; this.ctx = mkCtx('scratch'); } getContext() { return this.ctx; } } };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'web', 'pixel-scale.js'), 'utf8'), sandbox);
  const PS = sandbox.window.PixelScale;
  const dest = mkCtx('dest'); dest.getTransform = () => ({ a: 2.4, b: 0, c: 0, d: 2.4 });
  PS.install(dest);
  const water = { name: 'water', width: 100, height: 50 };
  PS.markDynamic(water);
  dest.drawImage(water, 0, 0, 100, 50, 0, 0, 100, 50);
  dest.drawImage(water, 0, 0, 100, 50, 0, 0, 100, 50); // 판이 같으면 다시 키우지 않음
  assert.equal(calls.filter((c) => c.on === 'scratch').length, 1);
  PS.touch(water);
  dest.drawImage(water, 0, 0, 100, 50, 0, 0, 100, 50);
  assert.equal(calls.filter((c) => c.on === 'scratch').length, 2);
  const finals = calls.filter((c) => c.on === 'dest');
  assert.ok(finals.length === 3 && finals.every((c) => c.img === 'scratch' && c.q === 'low' && c.s === true));
});
test('HD 그림 축소 캐시: 같은 크기로 두 번 이어 요청되면 한 번만 고품질로 줄이고, 그 뒤로는 줄인 그림을 붙인다 (형규 지정 2026-12-26 최적화)', () => {
  const calls = [];
  const mkCtx = (name) => { const c = { name, imageSmoothingEnabled: false, imageSmoothingQuality: 'low', setTransform() {}, clearRect() {}, drawImage(img, ...a) { calls.push({ on: name, img: img.name ?? img, a, q: c.imageSmoothingQuality }); } }; return c; };
  const sandbox = { window: {}, performance: { now: () => 0 }, OffscreenCanvas: class { constructor(w, h) { this.width = w; this.height = h; this.name = 'hdcache'; this.ctx = mkCtx('hdcache'); } getContext() { return this.ctx; } } };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'web', 'pixel-scale.js'), 'utf8'), sandbox);
  const PS = sandbox.window.PixelScale;
  const dest = mkCtx('dest'); let k = 1; dest.getTransform = () => ({ a: k, b: 0, c: 0, d: k });
  PS.install(dest);
  const sheet = PS.markHD({ name: 'sheet', width: 1024, height: 180 });
  const draw = () => dest.drawImage(sheet, 256, 0, 256, 180, 10, 10, 176, 124);
  draw(); // 처음: 크기를 기억만 하고 바로 그린다
  assert.equal(calls.at(-1).img, 'sheet');
  draw(); draw(); draw(); // 두 번째에 한 번 줄여 두고, 그 뒤로는 줄인 그림
  assert.equal(calls.filter((c) => c.on === 'hdcache').length, 1);
  assert.equal(calls.filter((c) => c.on === 'hdcache')[0].q, 'high');
  const finals = calls.filter((c) => c.on === 'dest');
  assert.deepEqual(finals.slice(1).map((c) => c.img), ['hdcache', 'hdcache', 'hdcache']);
  k = 1.3; draw(); // 확대가 바뀐 첫 프레임은 바로 그린다
  assert.equal(calls.at(-1).img, 'sheet');
});

test('일반 그리기와 묶음 그리기는 원래 캔버스의 인수 개수와 순서를 유지한다',()=>{
 const draws=[],img={width:32,height:32};
 const canvas={getTransform:()=>({a:1,b:0,c:0,d:1}),imageSmoothingEnabled:false,
   drawImage(...args){assert.equal(this,canvas);draws.push(args);}};
 P.install(canvas);
 const cases=[[img,5,-2],[img,1,2,32,32],[img,1,2,0,32],[img,1,2,10,11,3,4,10,11]];
 for(const dst of [canvas,P.spriteBatch(canvas)]){
   for(const args of cases)dst.drawImage(...args);
   assert.deepEqual(draws.splice(0),cases);
 }
});
