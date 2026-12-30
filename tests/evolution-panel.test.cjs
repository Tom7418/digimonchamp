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
