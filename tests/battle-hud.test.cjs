'use strict';
// 배틀 윗화면 (원작 발판·HP/TP 막대, 형규 지정 2026-12-03)
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), vm = require('vm');
function load() { const ctx = {}; ctx.globalThis = ctx; vm.runInNewContext(fs.readFileSync('web/battle-hud.js', 'utf8'), ctx); return ctx.BattleHud; }
function fakeCtx(width = 832) {
  const calls = [];
  return { calls, canvas: { width }, save() {}, restore() {}, drawImage(...a) { calls.push(['img', ...a]); }, fillRect() {}, strokeText(t) { calls.push(['stroke', t]); }, fillText(t) { calls.push(['text', t]); }, measureText: (t) => ({ width: t.length * 10 }), set fillStyle(v) {}, set strokeStyle(v) {}, set font(v) {}, set textAlign(v) {}, set textBaseline(v) {}, set lineWidth(v) {}, set lineJoin(v) {}, set imageSmoothingEnabled(v) {} };
}
test('막대 너비는 원작 띠 25px 비율, 자리는 발판 가운데에서 32px 간격', () => {
  const H = load();
  assert.equal(H.fill(50, 100), 13);
  assert.equal(H.fill(0, 100), 0);
  assert.equal(H.fill(150, 100), 25);
  assert.equal(H.slotX(50, 0, 1), 50);
  assert.equal(H.slotX(50, 0, 3), 18);
  assert.equal(H.slotX(50, 2, 3), 82);
});
test('두 팀 디지몬을 발판 띠에 그리고 쓰러진 디지몬도 넘겨 준다 (위쪽은 디지몬·체력·시간만)', () => {
  const H = load(), ctx = fakeCtx(), drawn = [];
  H.draw(ctx, { seconds: 107.2, teams: [[{ hp: 10, maxHp: 100, tp: 5, maxTp: 10, alive: true }], [{ hp: 0, maxHp: 100, tp: 10, maxTp: 10, alive: false }]],
    drawUnit: (c, u, x, y, scale, flip, maxH) => drawn.push({ alive: u.alive, x, y, scale, flip, maxH }) });
  assert.deepEqual(ctx.calls.filter((c) => c[0] === 'text').map((c) => c[1]), ['108']);
  assert.equal(drawn.length, 2);
  assert.equal(drawn[0].flip, true); // 우리 편은 상대 쪽을 본다
  assert.equal(drawn[1].alive, false);
  assert.equal(drawn[0].x, 50 * 832 / 256);
});
test('배틀 창은 윗화면 캔버스·글상자·전투 기록 버튼을 둔다 (game.js)', () => {
  const src = fs.readFileSync('web/game.js', 'utf8');
  assert.match(src, /<canvas id="battle-hud"/);
  assert.match(src, /id="battle-announce"/);
  assert.match(src, /id="battle-log-toggle"/);
  assert.match(src, /drawBattleHud\(units, shownHp, now\)/);
  assert.match(fs.readFileSync('web/index.html', 'utf8'), /battle-hud\.js/);
  for (const f of ['bg', 'digits', 'bar']) assert.ok(fs.existsSync(`web/assets/battle/hud/${f}.png`), f);
});

test('3마리는 가운데가 앞(아래), 양옆이 뒤로 대칭 — 양옆을 먼저 그려 가운데가 앞에 보인다', () => {
  const H = load(), ctx = fakeCtx(256), drawn = [];
  const u = { hp: 1, maxHp: 1, tp: 1, maxTp: 1, alive: true };
  H.draw(ctx, { seconds: 1, teams: [[u, u, u], []], drawUnit: (c, unit, x, y) => drawn.push([x, y]) });
  assert.deepEqual(JSON.parse(JSON.stringify(drawn)), [[18, 35], [82, 35], [50, 45]]);
});

test('3마리면 양옆 막대도 디지몬이 올라간 만큼 위로', () => {
  const H = load(), up = H.LAYOUT.feetFront - H.LAYOUT.feetBack;
  assert.equal(H.barY(1, 3), H.LAYOUT.bar);
  assert.equal(H.barY(0, 3), H.LAYOUT.bar - up);
  assert.equal(H.barY(2, 3), H.LAYOUT.bar - up);
  assert.equal(H.barY(0, 2), H.LAYOUT.bar);
  assert.equal(H.barY(0, 1), H.LAYOUT.bar);
});

test('상태창 재사용은 막대·색·초상·기상·화면 방향·이미지 로드 변화를 반영한다',()=>{
 const src=fs.readFileSync('web/game.js','utf8');
 const hud=fakeCtx(),el={width:832,height:208,getContext:()=>hud},images=[];
 let split=false,draws=0,frame=0;
 const half={getContext:()=>({clearRect(){},drawImage(){draws++;}})};
 const sheet={image:{complete:true},hdImage:{complete:false},height:32};
 const unit={team:0,id:1,speciesId:'test',maxHp:100,maxTp:100,tp:80,alive:true};
 const state={t:0},hp=new Map([[1,26]]);
 const env=vm.createContext({window:{matchMedia:()=>({get matches(){return split;}})},Image:function(){images.push(this);},
  $:id=>id==='#battle-hud'?el:half,battle:{state},C:{TIME_LIMIT:90,getSpecies:id=>({id})},
  SPRITE_BY_NAME:{test:'test'},animations:{sample:()=>frame},asset:()=>sheet,body(){draws++;}});
 vm.runInContext(fs.readFileSync('web/battle-hud.js','utf8'),env);
 vm.runInContext(src.slice(src.indexOf('  const LANDSCAPE_PHONE ='),src.indexOf('  // ---------- 그리기 (캔버스) ----------')),env);
 const draw=()=>env.drawBattleHud([unit],hp,0);
 draw();draw();assert.equal(draws,2);
 for(const im of images)Object.assign(im,{complete:true,naturalWidth:32});
 draw();draw();assert.equal(draws,4);
 sheet.hdImage.complete=true;
 draw();draw();assert.equal(draws,5);
 for(const change of [()=>hp.set(1,25),()=>hp.set(1,13),()=>unit.tp=50,()=>frame++,()=>unit.alive=false,()=>unit.alive=true,()=>state.t++]){
  const before=draws;change();draw();draw();assert.equal(draws,before+1);
 }
 split=true;const before=draws;
 draw();state.t++;draw();assert.equal(draws,before+3);
 split=false;draw();assert.equal(draws,before+4);
});

test('빨간 띠는 깎인 HP의 잔상: 2.5초(150프레임) 멈췄다가 매 프레임 최대 HP의 1/100씩 준다 (원본 overlay19 0x2122E80)', () => {
  const H = load();
  let s = H.trailStep(null, 100, 100, 0);
  s = H.trailStep(s, 60, 100, 1);
  assert.equal(s.cur, 60); assert.equal(s.trail, 100); assert.equal(s.delay, 149);
  s = H.trailStep(s, 60, 100, 149); assert.equal(s.trail, 100); assert.equal(s.delay, 0);
  s = H.trailStep(s, 60, 100, 10); assert.equal(s.trail, 90);
  // 줄어드는 중에 또 맞으면 다시 멈추지 않는다
  s = H.trailStep(s, 50, 100, 1); assert.equal(s.delay, 0); assert.equal(s.trail, 89);
  s = H.trailStep(s, 50, 100, 100); assert.equal(s.trail, 50);
  // 회복하면 둘 다 바로
  s = H.trailStep(s, 80, 100, 0); assert.equal(s.trail, 80); assert.equal(s.cur, 80);
});

