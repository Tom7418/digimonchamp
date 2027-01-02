const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const src = fs.readFileSync('web/game.js', 'utf8');
const core = vm.runInNewContext(fs.readFileSync('web/core.js', 'utf8') + ';ChampCore');
function panel(id) {
  const d = { uid: 1, speciesId: id, ap: {}, battles: 0, wins: 0, penalties: 0, eggs: 0, stageAge: 0 };
  const save = { seen: [], met: [], digimon: [d] };
  const state = {
    save, d, C: core, esc: String, hide: false, writes: 0,
    window: { dexPortraitHtml: (name, opt) => opt.silhouette ? 'silhouette' : opt.met ? 'met-only' : 'registered' },
    evoHidden: () => state.hide,
    setHtml: (_, html) => { state.writes++; state.html = html; },
  };
  vm.runInNewContext(src.slice(src.indexOf('  let evolutionPanel;'), src.indexOf('  function render({')), state);
  state.draw = (rank = 1) => state.renderEvolutionHints(d, rank);
  return state;
}

test('진화 탭은 시간만 흐르면 재사용하고 실제 조건과 도감 상태가 달라지면 바로 갱신한다', () => {
  const p = panel('아구몬');
  p.draw();
  for (let i = 1; i <= 100; i++) { p.d.stageAge = i; p.draw(); }
  assert.equal(p.writes, 1);
  const evo = core.getSpecies('아구몬').evos[0];
  Object.assign(p.d.ap, evo.cond.ap);
  p.d.battles = evo.cond.battles;
  p.draw();
  assert.match(p.html, /evo-row ready/);
  p.save.met.push(evo.to); p.draw();
  assert.match(p.html, /met-only/);
  p.save.seen.push(evo.to); p.draw();
  assert.match(p.html, /registered/);
  p.hide = true; p.draw();
  assert.match(p.html, /evo-hidden/);
  p.hide = false; p.draw(10);
  assert.doesNotMatch(p.html, /evo-hidden/);
  const last = p.writes;
  p.d.stageAge = core.lifespanOf(p.d); p.draw(10);
  p.d.lifeExtended = true; p.draw(10);
  assert.equal(p.writes, last + 2);
  p.d.isEgg = true; p.draw(10); assert.match(p.html, /부화/);
  p.d.isEgg = false; p.draw(10); assert.match(p.html, /registered/);
});

test('조그레스 짝의 위치와 알 상태가 바뀌면 탭이 열린 채로도 반영한다', () => {
  const p = panel('엑스브이몬');
  p.d.cageInstance = 'a'; p.d.bond = 95;
  const mate = { uid:2, speciesId:'스팅몬', cage:'조그레스 케이지', cageInstance:'b', bond: 89 };
  p.save.digimon.push(mate);
  p.draw(10); assert.doesNotMatch(p.html, /jogress ready/);
  mate.cageInstance = 'a'; p.draw(10); assert.doesNotMatch(p.html, /jogress ready/); // 유대 90 미만 (형규 지정 2026-12-30)
  mate.bond = 90; p.draw(10); assert.match(p.html, /jogress ready/);
  mate.isEgg = true; p.draw(10); assert.doesNotMatch(p.html, /jogress ready/);
});

test('같은 종의 다른 개체를 선택하면 그 개체의 배틀 기록과 랭크 제한을 표시한다', () => {
  const p = panel('아구몬');
  p.draw(1);
  const first = p.html;
  const other = { ...p.d, uid: 2, battles: 27, wins: 17 };
  p.save.digimon.push(other);
  p.renderEvolutionHints(other, 1);
  assert.match(p.html, /현재 27/);
  p.draw(1);
  assert.equal(p.html, first);
  p.draw(10);
  assert.doesNotMatch(p.html, /랭크가 부족합니다/);
});

test('전적이 같은 두 개체도 진화 후 배틀 여부에 따라 안내가 달라진다', () => {
  const p = panel('아구몬');
  p.d.battles = p.d.evolvedAtBattles = 11;
  p.draw(7);
  assert.match(p.html, /진화한 뒤 1회 더 필요/);
  p.renderEvolutionHints({ ...p.d, uid: 2, evolvedAtBattles: 10 }, 7);
  assert.doesNotMatch(p.html, /진화한 뒤 1회 더 필요/);
});

test('첫 진화 목록 준비는 유휴 시간에 한 번만 하고 그때 선택된 개체를 사용한다', () => {
  const jobs = [], draws = [], classes = [];
  let selected = { uid: 1 };
  const scope = {
    window: { requestIdleCallback: cb => jobs.push(cb) },
    titleOpen: false, document: { hidden: false }, hunt: null, battle: null,
    $: () => ({ open: false }), current: () => selected,
    C: { tamerRank: () => 2 }, save: {},
    aside: { classList: { add: name => classes.push(name) } },
    renderEvolutionHints: (d, rank) => draws.push([d.uid, rank]),
  };
  vm.runInNewContext(src.slice(src.indexOf('  let evoWarmPending'), src.indexOf('  let evolutionPanel;')), scope);
  scope.prepareEvolutionTab();
  scope.prepareEvolutionTab();
  assert.equal(jobs.length, 1);
  jobs.shift()({ timeRemaining: () => 0 });
  assert.equal(draws.length, 0);
  selected = { uid: 2 };
  jobs.shift()({ timeRemaining: () => 10 });
  scope.prepareEvolutionTab();
  assert.equal(jobs.length, 0);
  assert.deepEqual(draws, [[2, 2]]);
  assert.deepEqual(classes, ['evo-prepared']);
});

test('유휴 시간보다 먼저 탭을 열면 예약한 작업이 열린 목록을 덮지 않는다', () => {
  let job;
  const scope = { window: { requestIdleCallback: cb => { job = cb; } } };
  vm.runInNewContext(src.slice(src.indexOf('  let evoWarmPending'), src.indexOf('  let evolutionPanel;')), scope);
  scope.prepareEvolutionTab();
  vm.runInContext('evoOpened = true', scope);
  job({ timeRemaining: () => 10 });
  scope.window = {};
  scope.prepareEvolutionTab();
});

test('준비한 진화 목록은 이번 세대 내성 훈련 기록이 달라지면 다시 그린다', () => {
  const p = panel('아구몬');
  // 현재 종별 진화표에 내성 조건이 추가되기 전에도 표시 갱신을 점검한다.
  p.C = { ...core, hints: (d, seen) => core.hints(d, seen).map(h => ({
    ...h, checks: [{ label: '열 ' + d.resistTrained.열, met: d.resistTrained.열 >= 5 }],
  })) };
  p.d.resistTrained = { 열: 4 };
  p.draw();
  assert.match(p.html, /열 4/);
  p.d.resistTrained.열++;
  p.draw();
  assert.match(p.html, /class="met">열 5/);
});

test('진화 조건 가림: 회색 → 노란색 → 녹색 공개, 진화해 본 길은 계속 보인다', () => {
  const p = panel('아구몬'), sp = core.getSpecies('아구몬'), i = sp.evos.findIndex(e => Object.keys(e.cond.ap || {}).length && e.cond.battles), evo = sp.evos[i];
  assert.ok(evo, '속성과 배틀을 함께 보는 길');
  const row = () => p.html.split('<div class="evo-row').slice(1)[i], [k, need] = Object.entries(evo.cond.ap)[0];
  p.hide = true; p.draw();
  assert.ok(!row().includes('이상')); assert.ok(!row().includes('near'));
  p.d.ap = { [k]: need / 2 }; p.draw(); assert.match(row(), /evo-hidden near">\?\?\?/); assert.ok(!row().includes(`${k} ${need}`));
  p.d.ap = { [k]: need }; p.draw(); assert.ok(row().includes(`class="met">${k} ${need} 이상`)); assert.match(row(), /evo-hidden/);
  p.d.ap = {}; p.save.evoRoutes = [core.evoRoute('아구몬', evo.to)]; p.draw(); assert.ok(row().includes(`${k} ${need} 이상`)); assert.ok(!row().includes('evo-hidden'));
  p.hide = false; p.draw(); assert.ok(!p.html.includes('evo-legend'));
});
