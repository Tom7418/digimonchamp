'use strict';
// 타이틀 접속자 수(web/online-count.js): Firebase REST를 흉내 낸 가짜 서버로 흐름을 확인한다
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
// 웹 파일은 브라우저 스크립트라 vm으로 읽는다 (package.json type: module이라 require로는 못 읽음)
const ctx = vm.createContext({window: {fetch: () => { throw new Error('실제 네트워크 금지'); }}, setInterval, clearInterval, setTimeout, Date, URLSearchParams, JSON, Promise});
vm.runInContext(fs.readFileSync(path.join(__dirname, '../web/online-count.js'), 'utf8'), ctx);
const OnlineCount = ctx.window.OnlineCount;

const CFG = {apiKey: 'test-key', projectId: 'demo'};
const MIN = 60 * 1000;

/** 익명 가입·토큰 갱신·commit·집계를 흉내 내고 규칙(본인 문서, 서버 시각, 1분 간격)도 같이 검사한다 */
function fakeFirebase(clock) {
  const presence = new Map(); // uid -> at(ms)
  const tokens = new Map();   // idToken -> uid
  const calls = [];
  let n = 0, limitHit = false, signUpAllowed = true;
  const reply = (status, body) => ({ok: status < 400, status, json: async () => body});
  async function fetch(url, init = {}) {
    calls.push(url.replace(/\?.*/, ''));
    if (limitHit) return reply(429, {error: {status: 'RESOURCE_EXHAUSTED'}});
    if (url.includes('accounts:signUp')) {
      if (!signUpAllowed) return reply(400, {error: {message: 'ADMIN_ONLY_OPERATION'}});
      const uid = `u${++n}`, id = `id-${uid}-${n}`;
      tokens.set(id, uid);
      return reply(200, {localId: uid, idToken: id, refreshToken: `rt-${uid}`, expiresIn: '3600'});
    }
    if (url.includes('securetoken')) {
      const rt = new URLSearchParams(init.body).get('refresh_token');
      const uid = rt.replace(/^rt-/, ''), id = `id-${uid}-r${++n}`;
      tokens.set(id, uid);
      return reply(200, {user_id: uid, id_token: id, refresh_token: rt, expires_in: '3600'});
    }
    const uid = tokens.get(String(init.headers?.Authorization || '').replace('Bearer ', ''));
    if (!uid) return reply(401, {error: {status: 'UNAUTHENTICATED'}});
    const body = JSON.parse(init.body);
    if (url.endsWith(':commit')) {
      const w = body.writes[0];
      const target = w.update.name.split('/').pop();
      const okShape = Object.keys(w.update.fields).length === 0 && w.updateTransforms[0].fieldPath === 'at' && w.updateTransforms[0].setToServerValue === 'REQUEST_TIME';
      const prev = presence.get(target);
      if (target !== uid || !okShape || (prev != null && prev >= clock.t - MIN)) return reply(403, {error: {status: 'PERMISSION_DENIED'}});
      presence.set(target, clock.t);
      return reply(200, {writeResults: [{}]});
    }
    if (url.endsWith(':runAggregationQuery')) {
      const since = Date.parse(body.structuredAggregationQuery.structuredQuery.where.fieldFilter.value.timestampValue);
      const c = [...presence.values()].filter((at) => at > since).length;
      return reply(200, [{result: {aggregateFields: {n: {integerValue: String(c)}}}, readTime: new Date(clock.t).toISOString()}]);
    }
    return reply(404, {});
  }
  return {fetch, presence, calls, tokens, exhaust: () => { limitHit = true; }, closeSignUp: () => { signUpAllowed = false; }};
}

function memoryStorage() {
  const m = new Map();
  return {getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), map: m};
}

test('설정이 없으면 아무 요청도 하지 않는다', () => {
  assert.equal(OnlineCount.create({config: null}), null);
  assert.equal(OnlineCount.create({config: {apiKey: '', projectId: 'x'}}), null);
  assert.equal(OnlineCount.start({config: null, el: {}, titleVisible: () => true}), null);
});

/** 게임 로그인 계정(CloudSave 클라이언트 흉내): user·token(). verified가 아니면 접속자 수에 쓰지 않는다 */
function fakeAccount(fb, uid, {verified = true} = {}) {
  const id = `id-${uid}`;
  fb.tokens.set(id, uid);
  return {user: {uid, email: `${uid}@x.test`, verified}, tokenCalls: 0, async token() { this.tokenCalls++; return id; }};
}

test('로그인 계정으로 presence에 서버 시각을 남기고, 최근 61분 안의 사람만 센다 (익명 가입 없음)', async () => {
  const clock = {t: Date.parse('2026-12-01T12:00:00Z')};
  const fb = fakeFirebase(clock);
  const a = OnlineCount.create({config: CFG, fetch: fb.fetch, storage: memoryStorage(), now: () => clock.t, account: fakeAccount(fb, 'ua')});
  const b = OnlineCount.create({config: CFG, fetch: fb.fetch, storage: memoryStorage(), now: () => clock.t, account: () => fakeAccount(fb, 'ub')});
  assert.equal(await a.touch(), true);
  assert.equal(await b.touch(), true);
  assert.deepEqual([...fb.presence.keys()].sort(), ['ua', 'ub']);
  assert.equal(await a.count(), 2);
  clock.t += 45 * MIN;
  assert.equal(await a.touch(), true, '30분이 지나면 다시 기록');
  clock.t += 20 * MIN; // b는 65분 전 기록
  assert.equal(await a.count(), 1);
  assert.equal(OnlineCount.label(1234), '최근 1시간 접속 1,234명');
  assert.equal(fb.calls.filter((u) => u.includes('accounts:signUp')).length, 0, '익명 계정을 만들지 않는다');
});

test('로그인 전·메일 인증 전에는 아무 요청도 하지 않는다', async () => {
  const clock = {t: 0};
  const fb = fakeFirebase(clock);
  const none = OnlineCount.create({config: CFG, fetch: fb.fetch, storage: memoryStorage(), now: () => clock.t, account: () => undefined});
  assert.equal(await none.touch(), false);
  assert.equal(await none.count(), null);
  const unverified = OnlineCount.create({config: CFG, fetch: fb.fetch, storage: memoryStorage(), now: () => clock.t, account: fakeAccount(fb, 'uv', {verified: false})});
  assert.equal(await unverified.touch(), false);
  assert.equal(fb.calls.length, 0);
  assert.equal(none.stopped, false, '로그인하면 다시 시도한다');
});

test('30분 안에는 다시 기록하지 않아 무료 쓰기 한도를 아낀다', async () => {
  const clock = {t: 0};
  const fb = fakeFirebase(clock);
  const c = OnlineCount.create({config: CFG, fetch: fb.fetch, storage: memoryStorage(), now: () => clock.t, account: fakeAccount(fb, 'u1')});
  assert.equal(await c.touch(), true);
  for (const m of [1, 10, 29]) { clock.t = m * MIN; assert.equal(await c.touch(), false); }
  assert.equal(fb.calls.filter((u) => u.endsWith(':commit')).length, 1);
  clock.t = 30 * MIN;
  assert.equal(await c.touch(), true);
});

test('예전 익명 계정 토큰은 지우고, 세이브 키는 건드리지 않는다', async () => {
  const clock = {t: 0};
  const fb = fakeFirebase(clock);
  const storage = memoryStorage();
  storage.setItem(OnlineCount.STORE, JSON.stringify({uid: 'anon', idToken: 'old', refreshToken: 'rt-anon', exp: 1, touchedAt: 0}));
  const c = OnlineCount.create({config: CFG, fetch: fb.fetch, storage, now: () => clock.t, account: fakeAccount(fb, 'u2')});
  const kept = JSON.parse(storage.map.get(OnlineCount.STORE));
  assert.equal(kept.refreshToken, undefined);
  assert.equal(kept.idToken, undefined);
  assert.equal(await c.touch(), true);
  assert.equal(c.uid, 'u2');
  assert.equal(fb.calls.filter((u) => u.includes('securetoken') || u.includes('accounts:signUp')).length, 0);
  assert.ok(!storage.map.has('champion-web-v2'), '세이브 키는 건드리지 않는다');
});

test('무료 한도 초과면 멈추고 숫자를 숨긴다', async () => {
  const clock = {t: 0};
  const fb = fakeFirebase(clock);
  const c = OnlineCount.create({config: CFG, fetch: fb.fetch, storage: memoryStorage(), now: () => clock.t, account: fakeAccount(fb, 'u3')});
  fb.exhaust();
  assert.equal(await c.count(), null);
  assert.equal(c.stopped, true);
  const before = fb.calls.length;
  assert.equal(await c.touch(true), false);
  assert.equal(fb.calls.length, before, '멈춘 뒤에는 요청하지 않는다');
});

test('start: 로그인하면 타이틀에 숫자를 보이고, 로그인 전·실패하면 숨긴 채로 둔다', async () => {
  const clock = {t: Date.now()};
  const fb = fakeFirebase(clock);
  const el = {hidden: true, textContent: ''};
  const s = OnlineCount.start({config: CFG, fetch: fb.fetch, storage: memoryStorage(), el, titleVisible: () => true, account: fakeAccount(fb, 'u4')});
  await new Promise((r) => setTimeout(r, 20));
  s.stop();
  assert.equal(el.hidden, false);
  assert.equal(el.textContent, '최근 1시간 접속 1명');

  const elOut = {hidden: true, textContent: ''};
  const out = OnlineCount.start({config: CFG, fetch: fb.fetch, storage: memoryStorage(), el: elOut, titleVisible: () => true, account: () => null});
  await new Promise((r) => setTimeout(r, 20));
  out.stop();
  assert.equal(elOut.hidden, true);

  const fb2 = fakeFirebase(clock); fb2.exhaust();
  const el2 = {hidden: true, textContent: ''};
  const s2 = OnlineCount.start({config: CFG, fetch: fb2.fetch, storage: memoryStorage(), el: el2, titleVisible: () => true, account: fakeAccount(fb2, 'u5')});
  await new Promise((r) => setTimeout(r, 20));
  s2.stop();
  assert.equal(el2.hidden, true);
});

test('로그인 전에는 최근 1시간 안에 센 값을 먼저 보이고, kick()으로 로그인 직후 바로 센다', async () => {
  const clock = {t: Date.now()};
  const fb = fakeFirebase(clock);
  const storage = memoryStorage();
  const acc = fakeAccount(fb, 'k1');
  let who = null;
  const el = {hidden: true, textContent: ''};
  const s = OnlineCount.start({config: CFG, fetch: fb.fetch, storage, el, titleVisible: () => true, account: () => who, now: () => clock.t});
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(el.hidden, true, '처음이고 로그인 전이면 숨김');
  who = acc;
  await s.kick();
  assert.equal(el.textContent, '최근 1시간 접속 1명');
  s.stop();
  // 다음 접속: 로그인 전이라도 저장해 둔 최근 값을 보인다
  const el2 = {hidden: true, textContent: ''};
  const s2 = OnlineCount.start({config: CFG, fetch: fb.fetch, storage, el: el2, titleVisible: () => true, account: () => null, now: () => clock.t});
  assert.equal(el2.hidden, false);
  assert.equal(el2.textContent, '최근 1시간 접속 1명');
  s2.stop();
  // 1시간이 지난 값은 보이지 않는다
  clock.t += 61 * MIN;
  const el3 = {hidden: true, textContent: ''};
  const s3 = OnlineCount.start({config: CFG, fetch: fb.fetch, storage, el: el3, titleVisible: () => true, account: () => null, now: () => clock.t});
  assert.equal(el3.hidden, true);
  s3.stop();
});

test('보안 규칙과 화면 연결: presence 본인·서버 시각·1분 간격, 나머지는 막힘, 타이틀 자리와 스크립트', () => {
  const root = path.join(__dirname, '..');
  const rules = fs.readFileSync(path.join(root, 'firebase/firestore.rules'), 'utf8');
  assert.match(rules, /match \/presence\/\{uid\}/);
  assert.match(rules, /request\.auth\.uid == uid/);
  assert.match(rules, /hasOnly\(\['at'\]\)/);
  assert.match(rules, /request\.resource\.data\.at == request\.time/);
  assert.match(rules, /duration\.value\(60, 's'\)/);
  assert.match(rules, /match \/\{document=\*\*\} \{\s*allow read, write: if false;/);
  assert.doesNotMatch(rules, /'anonymous'/, '익명 로그인을 허용하지 않는다');
  assert.match(rules, /allow create, update: if member\(\) && request\.auth\.uid == uid/);
  assert.doesNotMatch(fs.readFileSync(path.join(root, 'web/online-count.js'), 'utf8'), /accounts:signUp/, '익명 가입 요청이 없다');
  const html = fs.readFileSync(path.join(root, 'web/index.html'), 'utf8');
  assert.match(html, /id="title-online"[^>]*hidden/);
  assert.ok(html.indexOf('online-config.js') < html.indexOf('online-count.js') && html.indexOf('online-count.js') < html.indexOf('game.js'));
  const game = fs.readFileSync(path.join(root, 'web/game.js'), 'utf8');
  assert.match(fs.readFileSync(path.join(root, 'web/account-view.js'), 'utf8'), /ChampOnline\?\.kick\?\.\(\)/);
  assert.match(game, /window\.ChampOnline = window\.OnlineCount\?\.start\(\{el: \$\('#title-online'\), config: window\.ONLINE_CONFIG, titleVisible: \(\) => titleOpen, account: \(\) => window\.AccountView\?\.instance\?\.client\}\)/);
});
