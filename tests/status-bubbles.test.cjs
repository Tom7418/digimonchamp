// 머리 위 상태 표시: 이모지 대신 원작 말풍선과 원작 Zzz를 쓴다 (0.78.4)
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm');
const source = fs.readFileSync('web/game.js', 'utf8');
const start = source.indexOf('  function bubbleOf(d) {'), end = source.indexOf('  // ---------- 돌보기 ----------', start);
function setup(reduced = false) {
  const calls = [];
  const g = { save() {}, restore() {}, translate: (...a) => calls.push(['translate', ...a]), scale: (...a) => calls.push(['scale', ...a]), drawImage: (im, ...a) => calls.push([im.key, ...a]) };
  const c = vm.createContext({ C: { isSleeping: (d) => !!d.sleeping, STRESS: { show: 70 } }, window: { matchMedia: () => ({ matches: reduced }) }, fxImage: (key) => ({ key, complete: true, naturalWidth: 16, naturalHeight: 16 }) });
  vm.runInContext(source.slice(start, end) + ';globalThis.api={bubbleOf,drawSleep}', c);
  return { ...c.api, calls, g };
}
test('상태마다 쓰는 그림 파일이 모두 있다', () => {
  const { bubbleOf } = setup(), ok = { hunger: 90, poop: 0 };
  const cases = { bubble_sick: { sick: true }, bubble_injured: { injured: true }, bubble_stress: { stress: 70 }, bubble_hungry: { hunger: 20 } };
  for (const [name, d] of Object.entries(cases)) {
    assert.equal(bubbleOf({ ...ok, ...d }), name);
    assert.ok(fs.existsSync(`web/assets/ui/${name}.png`), name);
  }
  assert.equal(bubbleOf({ ...ok, sleeping: true, sick: true }), 'sleep');
  for (const i of [1, 2, 3]) assert.ok(fs.existsSync(`web/assets/ui/sleep_${i}.png`));
  assert.equal(bubbleOf(ok), null);
  assert.equal(bubbleOf({ ...ok, poop: 5, protein: 3 }), null); // 똥·프로틴 말풍선은 원작에 없다
  assert.equal(bubbleOf({ isEgg: true }), null);
});
test('Zzz는 원작처럼 10틱마다 세 장을 돌고, 오른쪽을 보면 뒤집힌다', () => {
  const { drawSleep, calls, g } = setup(), at = { cx: 100, top: 50 };
  for (const tick of [0, 10, 20, 30]) drawSleep(g, at, 2, false, (tick + 1) / 60);
  assert.deepEqual(calls.filter((c) => String(c[0]).startsWith('sleep_')).map((c) => c[0]), ['sleep_1', 'sleep_2', 'sleep_3', 'sleep_1']);
  assert.deepEqual([...calls[1]], ['sleep_1', -30, -26, 32, 32]); // 그림의 (15,13)이 머리 위 가운데
  assert.ok(!calls.some((c) => c[0] === 'scale'));
  drawSleep(g, at, 2, true, 0);
  assert.deepEqual([...calls.at(-2)], ['scale', -1, 1]);
});
test('움직임 줄이기 설정이면 첫 장에 멈춘다', () => {
  const { drawSleep, calls, g } = setup(true);
  drawSleep(g, { cx: 0, top: 0 }, 1, false, 0.4);
  assert.equal(calls.at(-1)[0], 'sleep_1');
});
