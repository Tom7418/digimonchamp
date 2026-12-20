'use strict';
// 사냥터 물·용암 움직임(web/hunt-liquid.js)과 원본 움직이는 칸 추출 결과(web/assets/fields/liquid)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const WEB = path.join(__dirname, '..', 'web');
const store = new Map();
const ctx = vm.createContext({ window: { localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) } }, Math, JSON });
vm.runInContext(fs.readFileSync(path.join(WEB, 'assets/fields/liquid/liquid.js'), 'utf8'), ctx);
vm.runInContext(fs.readFileSync(path.join(WEB, 'hunt-liquid.js'), 'utf8'), ctx);
const L = ctx.window.HuntLiquid, META = ctx.window.HUNT_LIQUID;

test('원본 움직이는 칸: 지도 7곳(낮·밤 12장), 프레임 수·유지 시간, 프레임 PNG가 모두 있다', () => {
  assert.deepEqual(Object.keys(META).sort(), ['01_01', '01_02', '05_01', '05_02', '06_01', '06_02', '10_01', '11_01', '15_01', '15_02', '17_01', '17_02']);
  assert.deepEqual([META['06_01'].frames, ...META['06_01'].ticks], [2, 20, 20]);
  assert.deepEqual([META['10_01'].frames, ...META['10_01'].ticks], [3, 13, 12, 12]);
  assert.equal(META['15_01'].kind, 'lava');
  assert.equal(META['05_01'].kind, 'swamp');
  for (const [key, m] of Object.entries(META)) for (let i = 0; i < m.frames; i++) assert.ok(fs.existsSync(path.join(WEB, `assets/fields/liquid/${key}_${i}.png`)), `${key}_${i}`);
});

test('프레임 시간: 원작 모드는 원본 유지 시간대로 딱 바뀌고, 새 효과는 뒤쪽 절반에서 서서히 섞는다', () => {
  const m = { frames: 3, ticks: [13, 12, 12] };
  assert.deepEqual({ ...L.frameAt(m, 0, false) }, { i: 0, j: 1, f: 0 });
  assert.equal(L.frameAt(m, 13 / 60, false).i, 1);
  assert.equal(L.frameAt(m, 25 / 60, false).i, 2);
  assert.equal(L.frameAt(m, 37 / 60, false).i, 0);
  const w = { frames: 2, ticks: [20, 20] };
  assert.equal(L.frameAt(w, 5 / 60, true).f, 0);
  const mid = L.frameAt(w, 15 / 60, true);
  assert.ok(mid.f > 0 && mid.f < 1 && mid.j === 1);
  assert.ok(L.frameAt(w, 19.9 / 60, true).f > 0.99);
});

test('물결은 정수 px(도트가 번지지 않음)이고 폭이 작다. 원작 모드·멈춘 칸은 0', () => {
  for (let y = 0; y < 300; y += 7) for (const t of [0, 1.3, 7.7]) {
    const d = L.waveOffset(y, t, L.LOOK.water);
    assert.ok(Number.isInteger(d) && Math.abs(d) <= 2);
  }
  assert.equal(L.waveOffset(50, 3, L.LOOK.still), 0);
});

test('반짝임·불티 자리는 물(알파 있는 픽셀)에서만 고른다', () => {
  const w = 64, h = 64, a = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 32; x < w; x++) a[(y * w + x) * 4 + 3] = 255;
  let s = 1;
  const rng = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const pts = L.samplePoints(a, w, h, 1 / 20, rng);
  assert.ok(pts.length > 10);
  for (const p of pts) assert.ok(p.x >= 32 && p.x < w + 4);
  assert.deepEqual([...L.samplePoints(a, w, h, 0)], []);
});

test('원작 그대로 설정은 따로 저장되고 세이브 키를 건드리지 않는다', () => {
  L.setClassic(true);
  assert.equal(L.classic, true);
  assert.equal(JSON.parse(store.get(L.STORE)).liquid, 'classic');
  L.setClassic(false);
  assert.equal(JSON.parse(store.get(L.STORE)).liquid, 'modern');
  assert.ok(!store.has('champion-web-v2'));
});

test('화면 연결: 지도 바로 뒤에 그리고, 스크립트 순서·설정 버튼', () => {
  const game = fs.readFileSync(path.join(WEB, 'game.js'), 'utf8');
  assert.match(game, /hunt\.mapKey = huntMapKey\(field\)/);
  assert.match(game, /window\.HuntLiquid\?\.draw\(ctx, \{ key: hunt\.mapKey/);
  const html = fs.readFileSync(path.join(WEB, 'index.html'), 'utf8');
  assert.ok(html.indexOf('fields/liquid/liquid.js') < html.indexOf('hunt-liquid.js') && html.indexOf('hunt-liquid.js') < html.indexOf('game.js?'));
  assert.match(game, /data-liquid-toggle/); // 물결 효과 단추는 옵션 창 안 (형규 지정 2026-12-05)
  assert.match(html, /data-open-options/);
});

test('물·늪·용암의 묶음 복사는 한 줄씩 그릴 때와 좌표·혼합 비율이 같다',()=>{
 const calls=[];
 const off={setTransform(){},clearRect(){},drawImage(...args){calls.push([this.globalAlpha,...args]);}};
 const env=vm.createContext({window:{HUNT_LIQUID:META},Image:function(){this.complete=true;this.naturalWidth=800;},
   document:{createElement:()=>({width:0,height:0,getContext:()=>off})}});
 vm.runInContext(fs.readFileSync(path.join(WEB,'hunt-liquid.js'),'utf8'),env);
 const api=env.window.HuntLiquid;
 for(const key of ['01_01','05_01','15_01']){
  const m=api.load(key);m.points=[];
  for(const tick of [0,15,32,44,79]){
   const t=tick/60;
   calls.length=0;
   api.draw({drawImage(){}},{key,t,cam:{x:15.5,y:26},view:{x:5,y:6},size:{w:700,h:263},zoom:1.5});
   const {i,j,f}=api.frameAt(m.meta,t,true);
   const tiles=calls.filter(c=>m.frames.includes(c[1])&&c[3]>=30);
   const rows=Array.from({length:239},()=>[]);
   // 마스크는 물결 복사가 끝난 뒤 한 번 적용한다.
   tiles.pop();
   assert.ok(tiles.length<rows.length);
   for(const [alpha,im,sx,sy,sw,sh,dx,dy,dw,dh] of tiles){
    assert.deepEqual([sx,sy,sw,sh],[18,30+dy,dw,dh]);
    for(let y=dy;y<dy+dh;y++)rows[y].push([m.frames.indexOf(im),alpha,dx || 0]);
   }
   rows.forEach((row,y)=>{
    const dx=api.waveOffset(30+y,t,m.look) || 0; // 캔버스에서 -0과 0은 같은 칸이다.
    assert.deepEqual(row,f>0?[[i,1,dx],[j,f,dx]]:[[i,1,dx]]);
   });
  }
 }
});
