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
test('두 팀 디지몬을 발판에 그리고 쓰러진 디지몬도 넘겨 준다 (그림을 못 읽어도 글자는 그림)', () => {
  const H = load(), ctx = fakeCtx(), drawn = [];
  H.draw(ctx, { title: '봄의 시작', names: ['tom', '산고양이'], seconds: 107.2, teams: [[{ hp: 10, maxHp: 100, tp: 5, maxTp: 10, alive: true }], [{ hp: 0, maxHp: 100, tp: 10, maxTp: 10, alive: false }]],
    drawUnit: (c, u, x, y, scale, flip) => drawn.push({ alive: u.alive, x, y, scale, flip }) });
  assert.deepEqual(ctx.calls.filter((c) => c[0] === 'text').map((c) => c[1]), ['봄의 시작', 'tom', '산고양이', '108']);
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
