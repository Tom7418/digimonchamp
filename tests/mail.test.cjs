const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

// 실제 안내 큐와 일정 점검 코드를 연결해 저장·재접속 경계의 중복과 유실을 확인한다.
function setup(readKey = null) {
  const source = fs.readFileSync(path.join(__dirname, '../web/game.js'), 'utf8');
  const start = source.indexOf('  let mailOpen = false;');
  const end = source.indexOf('  function matchDays(', start);
  assert.ok(start > 0 && end > start);
  const box = { hidden: true, querySelector: () => ({ textContent: '' }) };
  const view = { tips: {}, entryNoticeRead: readKey };
  const saved = [];
  const context = vm.createContext({ view, save: {}, battle: null, hunt: null, titleOpen: false,
    $: () => box, persist: () => saved.push(view.entryNoticeRead),
    C: { isNight: () => false, eventText: () => '배틀의 엔트리 시간이 왔습니다.', rollTutorialMail: (s) => s, matchEntryNotice: (_, read) => read === '1:0:3' ? null : { key: '1:0:3', names: ['에이스 오브 링'] } },
  });
  vm.runInContext(source.slice(start, end) + '\nglobalThis.api = { mail, nextMail, checkSchedule, pending: () => mailQueue.length, active: () => activeMail };', context);
  return { ...context.api, view, saved, box };
}

test('재접속 안내는 읽기 전에는 다시 표시하고 닫은 뒤에는 중복하지 않는다', () => {
  const first = setup();
  first.checkSchedule();
  first.checkSchedule();
  assert.equal(first.pending(), 0);
  assert.equal(first.view.entryNoticeRead, null);
  const reloaded = setup(first.view.entryNoticeRead);
  reloaded.checkSchedule();
  assert.equal(reloaded.active().entryKey, '1:0:3');
  reloaded.nextMail();
  assert.deepEqual(reloaded.saved, ['1:0:3']);
  const read = setup(reloaded.view.entryNoticeRead);
  read.checkSchedule();
  assert.equal(read.active(), null);
});

test('다른 편지 뒤에 대기 중인 경기 안내도 한 번만 추가하고 실제로 닫을 때 저장한다', () => {
  const s = setup();
  s.mail('부화 안내');
  s.checkSchedule();
  s.checkSchedule();
  assert.equal(s.pending(), 1);
  s.nextMail();
  assert.equal(s.active().entryKey, '1:0:3');
  assert.equal(s.saved.length, 0);
  s.nextMail();
  assert.deepEqual(s.saved, ['1:0:3']);
  assert.equal(s.box.hidden, true);
});

test('랭크 업 사장 메일은 한 번만 띄우고, 닫을 때 선물 먹이를 케이지에 놓는다', () => {
  const source = fs.readFileSync(path.join(__dirname, '../web/game.js'), 'utf8');
  const start = source.indexOf('  let mailOpen = false;');
  const end = source.indexOf('  function matchDays(', start);
  const core = vm.createContext({ window: {} });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../web/core.js'), 'utf8') + ';this.C=ChampCore', core);
  const C = core.C;
  const box = { hidden: true, querySelector: () => ({ textContent: '' }) };
  const view = { tips: {}, entryNoticeRead: null, team: [{ x: 300, y: 300 }], selected: 0, foods: [] };
  const logs = [];
  const context = vm.createContext({ view, save: C.queueMails({ ...C.freshSave(0), meat: 0 }, [0x77]), battle: null, hunt: null, titleOpen: false,
    $: () => box, persist: () => {}, renderTray: () => {}, log: (t) => logs.push(t),
    board: { roam: { x0: 0, x1: 1000, y0: 0, y1: 1000 }, attachFloorItem: (i) => i }, nearestFoodSpot: (q) => q,
    C: { ...C, isNight: () => false, matchEntryNotice: () => null },
  });
  vm.runInContext(source.slice(start, end) + '\nglobalThis.api = { nextMail, checkSchedule, pending: () => mailQueue.length, active: () => activeMail, save: () => save };', context);
  const api = context.api;
  api.checkSchedule();
  api.checkSchedule();
  assert.equal(api.active()?.eventId, 0x77);
  assert.equal(api.pending(), 0);
  api.nextMail();
  assert.equal(view.foods.length, 3);
  assert.deepEqual(view.foods.map((f) => f.gift), ['big', 'big', 'big']);
  assert.deepEqual(view.foods.map((f) => f.x), [250, 300, 350]);
  assert.equal(api.save().meat, 6);
  assert.equal(api.save().pendingMails.length, 0);
  api.checkSchedule();
  assert.equal(api.active(), null);
});

test('NPC 매입 제안 메일을 닫으면 건넬지 묻고, 건네면 디지몬과 값이 바뀐다', async () => {
  const source = fs.readFileSync(path.join(__dirname, '../web/game.js'), 'utf8');
  const start = source.indexOf('  let mailOpen = false;');
  const end = source.indexOf('  function matchDays(', start);
  const core = vm.createContext({ window: {} });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../web/core.js'), 'utf8') + ';this.C=ChampCore', core);
  const C = core.C;
  const buttons = {};
  const modal = { open: false, close() { this.open = false; } };
  const body = { set innerHTML(v) { this.html = v; }, querySelectorAll: () => ['yes', 'no'].map((k) => (buttons[k] = { dataset: { offer: k } })) };
  const box = { hidden: true, querySelector: () => ({ textContent: '' }) };
  const $ = (q) => (q === '#modal' ? modal : q === '#modal-body' ? body : box);
  const save0 = { ...C.freshSave(0), bits: 0, digimon: [{ ...C.newDigimon(9, '아구몬'), isEgg: false }], npcOffer: { id: 0x5e, uid: 9, price: 5000, from: '철수' } };
  const context = vm.createContext({ view: { tips: {}, team: [], foods: [] }, save: save0, battle: null, hunt: null, titleOpen: false,
    $, persist: () => {}, renderTray: () => {}, log: () => {}, syncTeam: () => {}, esc: (t) => String(t), nameOf: () => '아구몬',
    showModal: (title, html) => { modal.open = true; body.innerHTML = html; }, setTimeout: (f) => f(),
    board: { roam: { x0: 0, x1: 1000, y0: 0, y1: 1000 }, attachFloorItem: (i) => i }, nearestFoodSpot: (q) => q,
    C: { ...C, isNight: () => false, matchEntryNotice: () => null },
  });
  vm.runInContext(source.slice(start, end) + '\nglobalThis.api = { nextMail, checkSchedule, active: () => activeMail, save: () => save };', context);
  const api = context.api;
  api.checkSchedule();
  assert.equal(api.active()?.offer, true);
  api.nextMail();
  assert.equal(modal.open, true);
  assert.match(body.html, /5,000/);
  buttons.yes.onclick();
  assert.equal(api.save().digimon.length, 0);
  assert.equal(api.save().bits, 5000);
  assert.equal(api.save().npcOffer, undefined);
  assert.equal(modal.open, false);
});

test('라이벌 배틀 신청 메일을 닫고 받으면 도전장이 저장되고 배틀 메뉴가 열린다', () => {
  const source = fs.readFileSync(path.join(__dirname, '../web/game.js'), 'utf8');
  const start = source.indexOf('  let mailOpen = false;');
  const end = source.indexOf('  function matchDays(', start);
  const core = vm.createContext({ window: {} });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../web/core.js'), 'utf8') + ';this.C=ChampCore', core);
  const C = core.C;
  const buttons = {};
  const modal = { open: false, close() { this.open = false; } };
  const body = { set innerHTML(v) { this.html = v; }, querySelectorAll: () => ['yes', 'no'].map((k) => (buttons[k] = { dataset: { challenge: k } })) };
  const box = { hidden: true, querySelector: () => ({ textContent: '' }) };
  const $ = (q) => (q === '#modal' ? modal : q === '#modal-body' ? body : box);
  let menu = 0;
  const context = vm.createContext({ view: { tips: {}, team: [], foods: [] }, save: C.queueMails({ ...C.freshSave(0), digimon: [] }, [0x85]), battle: null, hunt: null, titleOpen: false,
    $, persist: () => {}, renderTray: () => {}, log: () => {}, esc: (t) => String(t), nameOf: () => '',
    showModal: (title, html) => { modal.open = true; body.innerHTML = html; }, setTimeout: (f) => f(), battleMenu: (only) => { menu++; context.only = only; },
    board: { roam: { x0: 0, x1: 1000, y0: 0, y1: 1000 }, attachFloorItem: (i) => i }, nearestFoodSpot: (q) => q,
    C: { ...C, isNight: () => false, matchEntryNotice: () => null },
  });
  vm.runInContext(source.slice(start, end) + '\nglobalThis.api = { nextMail, checkSchedule, active: () => activeMail, save: () => save };', context);
  const api = context.api;
  api.checkSchedule();
  assert.equal(api.active()?.eventId, 0x85);
  api.nextMail();
  assert.match(body.html, /트리오 더 케이코 A/);
  buttons.yes.onclick();
  assert.equal(api.save().challenge.team, 111);
  assert.equal(api.save().challenge.prize, 4500);
  assert.equal(menu, 1);
  assert.equal(context.only, true); // 원작처럼 그 도전의 배틀 준비로 바로 (도전장이 메뉴에 남지 않음)
  assert.equal(modal.open, true, '창을 닫지 않고 배틀 준비로 바꾼다 (닫으면 늦은 close 이벤트가 도전을 지웠다)');
});

test('도전 받은 배틀 준비: 앞 창의 늦은 close 이벤트로는 도전을 지우지 않고, 정말 닫으면 포기 (2026-12-24 제보)', () => {
  const source = fs.readFileSync(path.join(__dirname, '../web/game.js'), 'utf8');
  const start = source.indexOf('  function battleMenu(challengeOnly = false, friend = null) {');
  const end = source.indexOf('  function startBattle(', start);
  const listeners = [];
  const modal = { open: true, addEventListener: (type, f) => listeners.push(f) };
  const logs = [];
  const context = vm.createContext({ friends: null, leaveFarm: () => {}, save: { challenge: { id: 0x85, team: 111, from: '영희' } }, battle: null, persist: () => {}, log: (m) => logs.push(m),
    $: () => modal, setTimeout: (f) => f(), window: { openBattleEntry: () => {} }, C: {}, showModal: () => {}, esc: String, nameOf: () => '', canFight: () => true, prepareBattle: () => ({}), startBattle: () => {}, startBattleTutorial: () => {} });
  vm.runInContext(source.slice(start, end) + '\nglobalThis.api = { battleMenu, save: () => save };', context);
  context.api.battleMenu(true);
  listeners[0](); // 창이 다시 열린 채로 앞 창의 close 이벤트가 온 경우
  assert.equal(context.api.save().challenge?.team, 111);
  modal.open = false;
  context.api.battleMenu(true);
  listeners[1](); // 정말 창을 닫은 경우
  assert.equal(context.api.save().challenge, undefined);
  assert.match(logs.at(-1), /영희의 도전을 포기/);
});

test('도전을 받은 직후 배틀 준비는 형식·상대 고르기 없이 출전 디지몬 고르기부터, 이전 단추 없음', () => {
  const ctx = vm.createContext({ window: {} });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../web/core.js'), 'utf8') + ';this.C=ChampCore', ctx);
  const C = ctx.C;
  const el = () => ({ classList: { add() {}, toggle() {} }, focus() {}, setAttribute() {}, querySelector: () => el(), querySelectorAll: () => [], textContent: '', disabled: false });
  const nodes = { '#modal': el(), '#modal-title': el(), '#modal-ok': el(), '#modal-body': el() };
  const shown = [];
  const w = { DEX_ART: null };
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../web/battle-entry.js'), 'utf8'), vm.createContext({ window: w }));
  const save = { ...C.freshSave(0), digimon: [], challenge: { id: 0x85, team: 111, prize: 4500, name: '트리오 더 케이코 A', from: '영희' } };
  w.openBattleEntry({ C, getSave: () => save, showModal: (title, html) => shown.push({ title, html }), $: (q) => nodes[q] ?? el(), esc: String, nameOf: () => '',
    canFight: () => true, prepare: () => ({}), start: () => {}, persist: () => {}, challengeOnly: true });
  assert.equal(shown.at(-1).title, '출전 디지몬 선택');
  assert.match(shown.at(-1).html, /영희의 도전/);
  assert.doesNotMatch(shown.at(-1).html, /data-entry-back/);
  shown.length = 0;
  w.openBattleEntry({ C, getSave: () => save, showModal: (title, html) => shown.push({ title, html }), $: (q) => nodes[q] ?? el(), esc: String, nameOf: () => '',
    canFight: () => true, prepare: () => ({}), start: () => {}, persist: () => {} });
  assert.notEqual(shown.at(-1).title, '출전 디지몬 선택'); // 평소 배틀 메뉴는 형식 고르기부터
  // 평소 배틀 메뉴의 상대 목록(opponents)은 도전장을 넣지 않는다 — 도전장은 받는다로 연 창에서만
  const src = fs.readFileSync(path.join(__dirname, '../web/battle-entry.js'), 'utf8');
  const opp = src.slice(src.indexOf('    function opponents(save, date) {'), src.indexOf('    // 이미 딴 타이틀의 반복 상금'));
  assert.doesNotMatch(opp, /challengeChoice/);
  assert.match(src, /\['프리 배틀'\]\)\.map\(group/);
});

test('도전 받은 배틀 준비에서 도전이 사라지면 프리 배틀 목록으로 빠지지 않는다', () => {
  const ctx = vm.createContext({ window: {} });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../web/core.js'), 'utf8') + ';this.C=ChampCore', ctx);
  const C = ctx.C;
  const el = () => ({ classList: { add() {}, toggle() {} }, focus() {}, setAttribute() {}, querySelector: () => el(), querySelectorAll: () => [], textContent: '', disabled: false });
  const nodes = { '#modal': el(), '#modal-title': el(), '#modal-ok': el(), '#modal-body': el() };
  const shown = [];
  const w = { DEX_ART: null };
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../web/battle-entry.js'), 'utf8'), vm.createContext({ window: w }));
  const d = (uid) => ({ ...C.newDigimon(uid, '아구몬'), uid });
  let save = { ...C.freshSave(0), clock: 15 * 60, digimon: [d(1), d(2), d(3)], challenge: { id: 0x85, team: 111, prize: 4500, name: '트리오 더 케이코 A', from: '영희' } };
  w.openBattleEntry({ C, getSave: () => save, showModal: (title, html) => shown.push({ title, html }), $: (q) => nodes[q] ?? el(), esc: String, nameOf: () => '',
    canFight: () => true, prepare: () => ({ foes: [], map: null }), start: () => {}, persist: () => {}, challengeOnly: true });
  save = { ...save }; delete save.challenge;
  nodes['#modal-ok'].onclick(); // '로비로 이동' (출전 디지몬은 못 골랐어도 도전이 먼저 확인된다)
  assert.doesNotMatch(shown.at(-1).title, /상대 선택/);
  assert.match(shown.at(-1).html, /더 이상 받을 수 없습니다/);
});

test("'다음 날로'로 넘기는 동안은 배틀 신청·매입 제안을 굴리지 않고, 평소에는 정각마다 굴린다", () => {
  const source = fs.readFileSync(path.join(__dirname, '../web/game.js'), 'utf8');
  const start = source.indexOf('  let mailOpen = false;');
  const end = source.indexOf('  function matchDays(', start);
  const rolls = [];
  const box = { hidden: true, querySelector: () => ({ textContent: '' }) };
  const context = vm.createContext({ view: { tips: {}, entryNoticeRead: null }, save: { clock: 13 * 60, digimon: [], pendingMails: [] },
    battle: null, hunt: null, titleOpen: false, $: () => ({ ...box, open: false }), persist: () => {},
    C: { isNight: () => false, matchEntryNotice: () => null, rollTutorialMail: (s) => s, sceneMail: (s) => s, rollBossMail: (s) => s,
      rollNpcOffer: (s, h) => (rolls.push(['offer', h]), { save: s }), rollRivalChallenge: (s, h) => (rolls.push(['rival', h]), s) },
  });
  vm.runInContext(source.slice(start, end) + '\nglobalThis.api = { checkSchedule, setClock: (c) => { save = { ...save, clock: c }; } };', context);
  context.api.checkSchedule({ skipping: true });
  assert.deepEqual(rolls, []);
  context.api.setClock(14 * 60);
  context.api.checkSchedule();
  assert.deepEqual(rolls, [['offer', 14], ['rival', 14]]);
});
