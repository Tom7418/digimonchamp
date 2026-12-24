'use strict';
// 계정 저장(web/cloud-save.js): Firebase REST를 흉내 낸 가짜 서버로 가입·저장·불러오기·충돌·탈퇴 흐름을 확인한다
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ChampCore = vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../web/core.js'), 'utf8')+';ChampCore');
function loadCloudSave(extra = {}) {
  const window = {
    fetch: () => { throw new Error('실제 네트워크 금지'); },
    ChampCore, Blob, Response, CompressionStream, DecompressionStream, btoa, atob, ...extra,
  };
  const ctx = vm.createContext({window, Date, JSON, Promise, Uint8Array, String, Math, Number, Object, Error});
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../web/cloud-save.js'), 'utf8'), ctx);
  return ctx.window.CloudSave;
}
const CloudSave = loadCloudSave();
const CFG = {apiKey: 'test-key', projectId: 'demo'};
const SEC = 1000;

/** 이메일 가입·로그인·토큰 갱신·문서 읽기/commit/삭제·탈퇴를 흉내 내고 firestore.rules의 saves 규칙도 같이 검사한다 */
function fakeFirebase(clock) {
  const users = new Map();  // email -> {uid, password}
  const tokens = new Map(); // idToken -> {uid, provider}
  const saves = new Map();  // uid -> {fields, updateTime, savedAt}
  const calls = [];
  let n = 0, t = 0;
  const reply = (status, body) => ({ok: status < 400, status, json: async () => body});
  const err = (status, s, message = s) => reply(status, {error: {status: s, message}});
  const mails = []; // 보낸 인증 메일 (이메일 주소)
  const codes = new Map(); // 메일 링크 코드 -> {email, type} (한 번 쓰면 지운다)
  const links = []; // 보낸 메일 링크 {email, type, code, continueUrl}
  const userOf = (uid) => [...users.entries()].find(([, u]) => u.uid === uid);
  const issue = (uid, provider = 'password') => {
    const id = `id-${uid}-${++n}`;
    // ID 토큰의 email_verified는 발급할 때의 값으로 굳는다(진짜 Firebase와 같음)
    tokens.set(id, {uid, provider, verified: provider === 'google.com' || !!userOf(uid)?.[1].verified});
    return id;
  };
  const stamp = () => new Date(clock.t).toISOString().replace('Z', `${String(++t).padStart(6, '0')}Z`);
  async function fetch(url, init = {}) {
    calls.push(`${init.method || 'GET'} ${url.replace(/\?.*/, '')}`);
    const body = init.body && !String(init.body).includes('grant_type') ? JSON.parse(init.body) : null;
    if (url.includes('accounts:signUp')) {
      if (users.has(body.email)) return err(400, 'INVALID_ARGUMENT', 'EMAIL_EXISTS');
      if (String(body.password).length < 6) return err(400, 'INVALID_ARGUMENT', 'WEAK_PASSWORD : Password should be at least 6 characters');
      const uid = `u${++n}`;
      users.set(body.email, {uid, password: body.password, verified: false});
      return reply(200, {localId: uid, email: body.email, idToken: issue(uid), refreshToken: `rt-${uid}`, expiresIn: '3600'});
    }
    if (url.includes('accounts:signInWithPassword')) {
      const u = users.get(body.email);
      if (!u || u.password !== body.password) return err(400, 'INVALID_ARGUMENT', 'INVALID_LOGIN_CREDENTIALS');
      return reply(200, {localId: u.uid, email: body.email, idToken: issue(u.uid), refreshToken: `rt-${u.uid}`, expiresIn: '3600'});
    }
    if (url.includes('accounts:sendOobCode')) {
      if (body.requestType === 'VERIFY_EMAIL') {
        const who = tokens.get(body.idToken);
        if (!who) return err(400, 'INVALID_ARGUMENT', 'INVALID_ID_TOKEN');
        mails.push(userOf(who.uid)[0]);
        const code = `oob-${++n}`;
        codes.set(code, {email: userOf(who.uid)[0], type: 'VERIFY_EMAIL'});
        links.push({email: userOf(who.uid)[0], type: 'VERIFY_EMAIL', code, continueUrl: body.continueUrl});
        return reply(200, {email: userOf(who.uid)[0]});
      }
      if (users.has(body.email)) {
        const code = `oob-${++n}`;
        codes.set(code, {email: body.email, type: 'PASSWORD_RESET'});
        links.push({email: body.email, type: 'PASSWORD_RESET', code, continueUrl: body.continueUrl});
      }
      return reply(200, {email: body.email});
    }
    if (url.includes('accounts:update') && body?.oobCode) {
      const c = codes.get(body.oobCode);
      if (!c || c.type !== 'VERIFY_EMAIL') return err(400, 'INVALID_ARGUMENT', 'INVALID_OOB_CODE');
      codes.delete(body.oobCode);
      users.get(c.email).verified = true;
      return reply(200, {email: c.email, emailVerified: true});
    }
    if (url.includes('accounts:resetPassword')) {
      const c = codes.get(body.oobCode);
      if (!c || (body.newPassword && c.type !== 'PASSWORD_RESET')) return err(400, 'INVALID_ARGUMENT', 'INVALID_OOB_CODE');
      if (body.newPassword) {
        if (String(body.newPassword).length < 6) return err(400, 'INVALID_ARGUMENT', 'WEAK_PASSWORD : Password should be at least 6 characters');
        codes.delete(body.oobCode);
        users.get(c.email).password = body.newPassword;
      }
      return reply(200, {email: c.email, requestType: c.type});
    }
    if (url.includes('accounts:lookup')) {
      const who = tokens.get(body.idToken);
      if (!who) return err(400, 'INVALID_ARGUMENT', 'INVALID_ID_TOKEN');
      const [email, u] = userOf(who.uid);
      return reply(200, {users: [{localId: u.uid, email, emailVerified: u.provider === 'google.com' || !!u.verified}]});
    }
    if (url.includes('accounts:signInWithIdp')) {
      // 가짜 구글 ID 토큰: google-<sub>-<email>
      const tok = decodeURIComponent(new URLSearchParams(body.postBody).get('id_token') || '');
      const m = tok.match(/^google-(\w+)-(.+)$/);
      if (!m || new URLSearchParams(body.postBody).get('providerId') !== 'google.com' || !body.requestUri) return err(400, 'INVALID_ARGUMENT', 'INVALID_IDP_RESPONSE');
      const email = m[2];
      if (users.has(email) && users.get(email).provider !== 'google.com') return reply(200, {needConfirmation: true, email});
      if (!users.has(email) && body.autoCreate === false) return err(400, 'INVALID_ARGUMENT', 'USER_NOT_FOUND');
      if (!users.has(email)) users.set(email, {uid: `g${m[1]}`, provider: 'google.com'});
      const u = users.get(email);
      return reply(200, {localId: u.uid, email, idToken: issue(u.uid, 'google.com'), refreshToken: `rt-${u.uid}`, expiresIn: '3600'});
    }
    if (url.includes('securetoken')) {
      const uid = new URLSearchParams(init.body).get('refresh_token').replace(/^rt-/, '');
      if (![...users.values()].some((u) => u.uid === uid)) return err(400, 'INVALID_ARGUMENT', 'USER_NOT_FOUND');
      return reply(200, {user_id: uid, id_token: issue(uid, userOf(uid)[1].provider || 'password'), refresh_token: `rt-${uid}`, expires_in: '3600'});
    }
    if (url.includes('accounts:delete')) {
      const who = tokens.get(body.idToken);
      for (const [email, u] of users) if (u.uid === who?.uid) users.delete(email);
      return reply(200, {});
    }
    const who = tokens.get(String(init.headers?.Authorization || '').replace('Bearer ', ''));
    if (!who) return err(401, 'UNAUTHENTICATED');
    const owner = (uid) => who.uid === uid && (who.provider === 'google.com' || (who.provider === 'password' && who.verified));
    const m = url.match(/documents\/saves\/([^/?]+)$/);
    if (m && (init.method || 'GET') === 'GET') {
      const uid = decodeURIComponent(m[1]);
      if (!owner(uid)) return err(403, 'PERMISSION_DENIED');
      const doc = saves.get(uid);
      if (!doc) return err(404, 'NOT_FOUND');
      return reply(200, {name: `x/saves/${uid}`, fields: {...doc.fields, savedAt: {timestampValue: new Date(doc.savedAt).toISOString()}}, updateTime: doc.updateTime});
    }
    if (m && init.method === 'DELETE') {
      const uid = decodeURIComponent(m[1]);
      if (!owner(uid)) return err(403, 'PERMISSION_DENIED');
      saves.delete(uid);
      return reply(200, {});
    }
    if (url.endsWith(':commit')) {
      const w = body.writes[0];
      const uid = w.update.name.split('/').pop();
      const prev = saves.get(uid);
      const pre = w.currentDocument || {};
      if (pre.exists === false && prev) return err(400, 'FAILED_PRECONDITION');
      if (pre.updateTime && (!prev || prev.updateTime !== pre.updateTime)) return err(400, 'FAILED_PRECONDITION');
      // firestore.rules의 saves 규칙
      const f = w.update.fields;
      const keys = Object.keys(f).sort().join(',');
      const rev = Number(f.rev?.integerValue);
      const ok = owner(uid)
        && keys === 'bytes,data,fmt,guard,hash,rev,summary'
        && w.updateTransforms?.[0]?.fieldPath === 'savedAt' && w.updateTransforms[0].setToServerValue === 'REQUEST_TIME'
        && typeof f.data.stringValue === 'string' && f.data.stringValue.length <= 900000
        && ['g1', 'j1'].includes(f.fmt.stringValue)
        && f.hash.stringValue.length <= 40
        && Object.keys(f.summary.mapValue.fields).every((k) => ['digimon', 'eggs', 'bits', 'titles'].includes(k))
        && (prev ? rev === Number(prev.fields.rev.integerValue) + 1 && prev.savedAt < clock.t - 20 * SEC : rev === 1);
      if (!ok) return err(403, 'PERMISSION_DENIED');
      const updateTime = stamp();
      saves.set(uid, {fields: f, updateTime, savedAt: clock.t});
      return reply(200, {writeResults: [{updateTime}], commitTime: updateTime});
    }
    return err(404, 'NOT_FOUND');
  }
  /** 인증 메일의 링크를 누른 것처럼 */
  const verify = (email) => { users.get(email).verified = true; };
  return {fetch, users, saves, tokens, calls, issue, mails, verify, links, codes};
}

function memoryStorage() {
  const m = new Map();
  return {getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), map: m};
}
/** 기록 백업 스냅샷 data와 같은 모양 */
function snapshot({bits = 100, digimon = 1, at = 1, sound = '{"vol":1}'} = {}) {
  const save = {version: 2, clock:480, bits, titles:[], champion:false, qualifiedYear:null, lastSavedAt: at,
    digimon: Array.from({length: digimon}, (_, i) => ({uid: i+1, speciesId: '깜몬', isEgg: false, eggs:0,
      stats:{hp:200,tp:10,atk:10,def:10,int:10,spd:10}}))};
  return {'champion-web-v2': JSON.stringify({save, view: {logs: [{text: '가브몬이 훈련했습니다'}]}}), 'champion-sound-v1': sound};
}
const SM = {digimon: 1, eggs: 0, bits: 100, titles: 0};
/** 가입하고 인증 메일 링크까지 누른 상태로 만든다 */
async function signUpVerified(fb, d, email, pw) {
  await d.c.signUp(email, pw);
  fb.verify(email.trim());
  assert.equal(await d.c.checkVerified(), true);
}
function device(fb, clock) {
  const storage = memoryStorage();
  return {storage, c: CloudSave.create({config: CFG, fetch: fb.fetch, storage, now: () => clock.t})};
}

test('설정이 없으면 만들지 않는다', () => {
  assert.equal(CloudSave.create({config: null}), null);
  assert.equal(CloudSave.create({config: {apiKey: '', projectId: 'x'}}), null);
});

test('decide: 이 기기·계정 중 바뀐 쪽을 따르고, 둘 다 바뀌면 고르게 한다', () => {
  const d = CloudSave.decide;
  const sync = {updateTime: 't1', hash: 'A'};
  assert.equal(d({local: null, sync: null, cloud: null}), 'none');
  assert.equal(d({local: 'A', sync: null, cloud: null}), 'upload', '계정이 비었으면 올린다(처음 가입)');
  assert.equal(d({local: null, sync: null, cloud: {updateTime: 't1', hash: 'A'}}), 'download', '새 기기는 계정 기록을 받는다');
  assert.equal(d({local: 'A', sync, cloud: {updateTime: 't1', hash: 'A'}}), 'none');
  assert.equal(d({local: 'B', sync, cloud: {updateTime: 't1', hash: 'A'}}), 'upload', '이 기기만 바뀜');
  assert.equal(d({local: 'A', sync, cloud: {updateTime: 't2', hash: 'C'}}), 'download', '계정만 바뀜(다른 기기에서 진행)');
  assert.equal(d({local: 'B', sync, cloud: {updateTime: 't2', hash: 'C'}}), 'conflict', '둘 다 바뀜');
  assert.equal(d({local: 'C', sync, cloud: {updateTime: 't2', hash: 'C'}}), 'same', '내용이 같으면 기준만 맞춘다');
  assert.equal(d({local: 'B', sync: null, cloud: {updateTime: 't2', hash: 'C'}}), 'conflict', '처음 로그인한 기기에 다른 기록이 있으면 고르게 한다');
});

test('지문은 저장 시각만 바뀐 기록을 같게, 내용이 바뀌면 다르게 본다', () => {
  const f = CloudSave.fingerprint;
  assert.equal(f(snapshot({at: 1})), f(snapshot({at: 999})));
  assert.notEqual(f(snapshot({bits: 100})), f(snapshot({bits: 101})));
  assert.notEqual(f(snapshot({sound: 'a'})), f(snapshot({sound: 'b'})));
  assert.equal(f(null), null);
  assert.equal(f({other: 'x'}), null);
});

test('압축해 올리고 그대로 풀린다. 압축이 없는 브라우저는 JSON 그대로', async () => {
  const data = snapshot({digimon: 300});
  const p = await CloudSave.pack(data);
  assert.equal(p.fmt, 'gz64');
  assert.ok(p.body.length < data['champion-web-v2'].length / 3, `압축 ${p.body.length}`);
  assert.deepEqual({...await CloudSave.unpack(p.fmt, p.body)}, data);
  const plain = loadCloudSave({CompressionStream: undefined});
  const q = await plain.pack(data);
  assert.equal(q.fmt, 'json');
  assert.deepEqual({...await CloudSave.unpack(q.fmt, q.body)}, data);
  await assert.rejects(CloudSave.unpack('gz64', 'not-base64!!'), /BROKEN/);
  await assert.rejects(CloudSave.unpack('json', '{"x":1}'), /BROKEN/);
});

test('가입하면 이 기기 기록을 올리고, 다른 기기에서 로그인하면 그 기록을 받는다', async () => {
  const clock = {t: Date.parse('2026-12-19T12:00:00Z')};
  const fb = fakeFirebase(clock);
  const pc = device(fb, clock), phone = device(fb, clock);
  const mine = snapshot({bits: 5000, digimon: 3});

  await signUpVerified(fb, pc, ' hk@example.com ', 'secret1');
  assert.equal(pc.c.user.email, 'hk@example.com');
  let r = await pc.c.check(mine);
  assert.equal(r.action, 'upload');
  assert.equal((await pc.c.push(mine, {...SM, digimon: 3, bits: 5000})).ok, true);
  assert.equal(pc.c.dirty(mine), false);
  assert.equal(pc.c.dirty(snapshot({bits: 5001, digimon: 3})), true);

  await phone.c.signIn('hk@example.com', 'secret1');
  r = await phone.c.check(null); // 새 기기, 아직 기록 없음
  assert.equal(r.action, 'download');
  assert.equal(r.cloud.rev, 1);
  assert.equal(r.cloud.summary.digimon, 3);
  assert.equal(r.cloud.summary.bits, 5000);
  assert.deepEqual({...await phone.c.cloudData(r.cloud)}, mine);
  phone.c.markSynced(r.cloud);
  assert.equal((await phone.c.check(mine)).action, 'none');
  assert.ok(!pc.storage.map.has('champion-web-v2'), '세이브 키는 건드리지 않는다');
  assert.ok(pc.storage.map.has(CloudSave.STORE));
});

test('다른 기기가 그 사이 올렸으면 덮어쓰지 않고 충돌로 알린다. 이 기기를 고르면 그 위에 올린다', async () => {
  const clock = {t: Date.parse('2026-12-19T12:00:00Z')};
  const fb = fakeFirebase(clock);
  const a = device(fb, clock), b = device(fb, clock);
  await signUpVerified(fb, a, 'hk@example.com', 'secret1');
  await a.c.push(snapshot({bits: 1}), SM);
  await b.c.signIn('hk@example.com', 'secret1');
  b.c.markSynced((await b.c.check(null)).cloud);

  clock.t += 60 * SEC;
  assert.equal((await a.c.push(snapshot({bits: 2}), SM)).ok, true, 'A에서 진행');
  clock.t += 60 * SEC;
  const bLocal = snapshot({bits: 3});
  assert.deepEqual({...await b.c.push(bLocal, SM)}, {ok: false, conflict: true}, 'B는 A 기록을 모르고 덮어쓰지 못한다');
  const r = await b.c.check(bLocal);
  assert.equal(r.action, 'conflict');
  b.c.markSynced(r.cloud); // B에서 '이 기기 기록'을 고름
  assert.equal((await b.c.push(bLocal, SM)).ok, true);
  const doc = fb.saves.get(b.c.user.uid);
  assert.equal(doc.fields.rev.integerValue, '3');
  assert.equal(doc.fields.hash.stringValue, CloudSave.fingerprint(bLocal));
  clock.t += 60 * SEC;
  const back = await a.c.check(snapshot({bits: 2}));
  assert.equal(back.action, 'download', 'A는 바뀐 것이 없으니 B 기록을 받는다');
});

test('20초 안 재저장은 규칙이 막아 나중에 다시 하게 한다', async () => {
  const clock = {t: 0};
  const fb = fakeFirebase(clock);
  const a = device(fb, clock);
  await signUpVerified(fb, a, 'hk@example.com', 'secret1');
  assert.equal((await a.c.push(snapshot({bits: 1}), SM)).ok, true);
  clock.t += 5 * SEC;
  assert.deepEqual({...await a.c.push(snapshot({bits: 2}), SM)}, {ok: false, retry: true});
  clock.t += 30 * SEC;
  assert.equal((await a.c.push(snapshot({bits: 2}), SM)).ok, true, '실패한 뒤에도 기준이 그대로라 이어서 올린다');
});

test('규칙: 익명 로그인 번호로는 계정 저장을 읽거나 쓸 수 없다', async () => {
  const clock = {t: 0};
  const fb = fakeFirebase(clock);
  const a = device(fb, clock);
  await signUpVerified(fb, a, 'hk@example.com', 'secret1');
  const uid = a.c.user.uid;
  const anon = fb.issue(uid, 'anonymous');
  const r = await fb.fetch(`https://firestore.googleapis.com/v1/projects/demo/databases/(default)/documents/saves/${uid}`, {headers: {Authorization: `Bearer ${anon}`}});
  assert.equal(r.status, 403);
});

test('토큰이 만료되면 갱신하고, 계정이 사라졌으면 로그인을 푼다', async () => {
  const clock = {t: 0};
  const fb = fakeFirebase(clock);
  const a = device(fb, clock);
  await signUpVerified(fb, a, 'hk@example.com', 'secret1');
  const before = fb.calls.filter((c) => c.includes('securetoken')).length; // 인증 확인 때 한 번 갱신했다
  clock.t += 2 * 3600 * SEC;
  assert.equal(await a.c.pull(), null);
  assert.equal(fb.calls.filter((c) => c.includes('securetoken')).length, before + 1);
  fb.users.clear();
  clock.t += 2 * 3600 * SEC;
  await assert.rejects(a.c.pull(), /SIGNED_OUT/);
  assert.equal(a.c.user, null);
});

test('창을 닫을 때(keepalive)는 토큰 갱신 없이 남은 토큰으로만 보낸다', async () => {
  const clock = {t: 0};
  const fb = fakeFirebase(clock);
  const a = device(fb, clock);
  await signUpVerified(fb, a, 'hk@example.com', 'secret1');
  const before = fb.calls.filter((c) => c.includes('securetoken')).length;
  clock.t += 2 * 3600 * SEC;
  await assert.rejects(a.c.push(snapshot(), SM, {keepalive: true}), /TOKEN_STALE/);
  assert.equal(fb.calls.filter((c) => c.includes('securetoken')).length, before);
});

test('오류는 플레이어가 읽는 말로 바꾼다', async () => {
  const clock = {t: 0};
  const fb = fakeFirebase(clock);
  const a = device(fb, clock), b = device(fb, clock);
  await signUpVerified(fb, a, 'hk@example.com', 'secret1');
  const msg = async (p) => { try { await p; } catch (e) { return CloudSave.message(e); } return 'ok'; };
  assert.equal(await msg(b.c.signUp('hk@example.com', 'secret1')), '이미 가입된 이메일입니다. 로그인해 주세요.');
  assert.equal(await msg(b.c.signUp('new@example.com', '123')), '비밀번호는 6자 이상이어야 합니다.');
  assert.equal(await msg(b.c.signIn('hk@example.com', 'wrong')), '이메일 또는 비밀번호가 맞지 않습니다.');
  assert.equal(await msg(b.c.signIn('', 'x')), '이메일을 넣어 주세요.');
  assert.equal(await msg(b.c.resetPassword('hk@example.com')), 'ok');
  assert.equal(CloudSave.message({network: true, code: 'NETWORK'}), '인터넷 연결을 확인해 주세요.');
  assert.equal(CloudSave.message({status: 429}), '오늘 무료 사용량이 다 찼습니다. 내일 다시 해 주세요.');
  assert.equal(CloudSave.message({code: 'OPERATION_NOT_ALLOWED'}), '계정 기능이 아직 준비되지 않았습니다.');
});

test('계정 삭제는 비밀번호를 다시 확인하고 계정 기록과 계정을 지운다', async () => {
  const clock = {t: 0};
  const fb = fakeFirebase(clock);
  const a = device(fb, clock);
  await signUpVerified(fb, a, 'hk@example.com', 'secret1');
  await a.c.push(snapshot(), SM);
  const uid = a.c.user.uid;
  await assert.rejects(a.c.deleteAccount('wrong'), /INVALID_LOGIN_CREDENTIALS/);
  assert.ok(fb.saves.has(uid));
  await a.c.deleteAccount('secret1');
  assert.ok(!fb.saves.has(uid));
  assert.equal(fb.users.size, 0);
  assert.equal(a.c.user, null);
});

test('보안 규칙과 화면 연결: saves 본인·이메일 로그인·크기·rev·서버 시각·20초, 스크립트 순서, game.js 연결', () => {
  const root = path.join(__dirname, '..');
  const rules = fs.readFileSync(path.join(root, 'firebase/firestore.rules'), 'utf8');
  assert.match(rules, /match \/saves\/\{uid\}/);
  assert.match(rules, /sign_in_provider == 'google\.com'/);
  assert.match(rules, /sign_in_provider == 'password' && request\.auth\.token\.email_verified == true/);
  assert.match(rules, /d\.data\.size\(\) <= 900000/);
  assert.match(rules, /request\.resource\.data\.rev == resource\.data\.rev \+ 1/);
  assert.match(rules, /d\.savedAt == request\.time/);
  assert.match(rules, /duration\.value\(20, 's'\)/);
  assert.match(rules, /match \/\{document=\*\*\} \{\s*allow read, write: if false;/);
  const html = fs.readFileSync(path.join(root, 'web/index.html'), 'utf8');
  const at = (s) => html.indexOf(s);
  assert.ok(at('save-backup.js') < at('game.js') && at('online-config.js') < at('game.js'));
  assert.ok(at('game.js') < at('cloud-save.js') && at('cloud-save.js') < at('account-view.js'), 'game.js가 연결 고리를 연 뒤에 계정 화면을 붙인다');
  const game = fs.readFileSync(path.join(root, 'web/game.js'), 'utf8');
  assert.match(game, /window\.ChampSaveHooks = \{ persist, beginReplace: \(\) => \{ skipPersist = true; \}, hadSave, get titleOpen\(\) \{ return titleOpen; \} \};/);
});

test('구글 계정은 같은 계정으로 재인증해야 탈퇴하고 잘못 선택한 계정은 건드리지 않는다', async () => {
  const clock = {t: Date.parse('2026-12-19T12:00:00Z')};
  const fb = fakeFirebase(clock);
  const pc = device(fb, clock), phone = device(fb, clock);
  await pc.c.signInWithGoogle('google-123-hk@gmail.com', 'https://tom7418.github.io');
  assert.equal(pc.c.user.provider, 'google.com');
  assert.equal(pc.c.user.email, 'hk@gmail.com');
  const mine = snapshot({bits: 42});
  assert.equal((await pc.c.check(mine)).action, 'upload');
  assert.equal((await pc.c.push(mine, SM)).ok, true);
  await phone.c.signInWithGoogle('google-123-hk@gmail.com', 'https://tom7418.github.io');
  assert.equal(phone.c.user.uid, pc.c.user.uid, '같은 구글 계정이면 같은 번호');
  const r = await phone.c.check(null);
  assert.equal(r.action, 'download');
  assert.deepEqual({...await phone.c.cloudData(r.cloud)}, mine);
  clock.t += 2 * 3600 * SEC; // 토큰 갱신 뒤에도 구글 계정으로 남는다
  assert.ok(await phone.c.pull());
  assert.equal(phone.c.user.provider, 'google.com');
  await assert.rejects(phone.c.deleteAccount(''), /INVALID_IDP_RESPONSE/);
  await assert.rejects(phone.c.deleteAccount('', 'google-321-new@example.com'), /USER_NOT_FOUND/);
  assert.equal(fb.users.size,1);
  const other = device(fb,clock);
  await other.c.signInWithGoogle('google-456-other@example.com');
  await assert.rejects(phone.c.deleteAccount('', 'google-456-other@example.com'), /WRONG_ACCOUNT/);
  assert.equal(phone.c.user.uid, pc.c.user.uid);
  assert.equal(fb.calls.filter(c=>c.startsWith('DELETE')).length,0);
  assert.ok(fb.saves.has(pc.c.user.uid));
  await phone.c.deleteAccount('', 'google-123-hk@gmail.com');
  assert.equal(fb.saves.size, 0);
  assert.equal(phone.c.user, null);
});

test('구글 로그인 오류: 빈 토큰, 같은 이메일의 이메일·비밀번호 계정', async () => {
  const clock = {t: 0};
  const fb = fakeFirebase(clock);
  const a = device(fb, clock);
  await assert.rejects(a.c.signInWithGoogle(''), /INVALID_IDP_RESPONSE/);
  await signUpVerified(fb, a, 'hk@example.com', 'secret1');
  a.c.signOut();
  let e;
  try { await a.c.signInWithGoogle('google-9-hk@example.com', 'https://tom7418.github.io'); } catch (x) { e = x; }
  assert.equal(CloudSave.message(e), '이 이메일은 이메일·비밀번호로 가입되어 있어요. 이메일로 로그인해 주세요.');
  assert.equal(a.c.user, null);
});

test('이메일 가입은 인증 메일을 보내고, 링크를 누르기 전에는 계정 기록을 쓰지 못한다', async () => {
  const clock = {t: Date.parse('2026-12-19T12:00:00Z')};
  const fb = fakeFirebase(clock);
  const a = device(fb, clock), b = device(fb, clock);
  const u = await a.c.signUp('new@example.com', 'secret1');
  assert.equal(u.verified, false);
  assert.deepEqual([...fb.mails], ['new@example.com'], '가입하면 인증 메일이 간다');
  await assert.rejects(a.c.push(snapshot(), SM), /NOT_VERIFIED/);
  await assert.rejects(a.c.check(snapshot()), /NOT_VERIFIED/);
  assert.equal(await a.c.checkVerified(), false);
  await assert.rejects(a.c.sendVerification(), e => e.code === 'RESEND_WAIT' && e.seconds === 60);
  clock.t += 60000;
  await a.c.sendVerification();
  assert.equal(fb.mails.length, 2, '다시 보내기');
  // 규칙도 막는다: 인증 전 토큰으로 직접 쓰기
  const raw = fb.issue(a.c.user.uid, 'password');
  const w = await fb.fetch('https://firestore.googleapis.com/v1/projects/demo/databases/(default)/documents:commit', {method: 'POST', headers: {Authorization: `Bearer ${raw}`}, body: JSON.stringify({writes: [{update: {name: `x/saves/${a.c.user.uid}`, fields: {data: {stringValue: 'x'}, fmt: {stringValue: 'json'}, rev: {integerValue: '1'}, hash: {stringValue: 'h'}, bytes: {integerValue: '1'}, summary: {mapValue: {fields: {}}}}}, updateTransforms: [{fieldPath: 'savedAt', setToServerValue: 'REQUEST_TIME'}], currentDocument: {exists: false}}]})});
  assert.equal(w.status, 403);
  // 같은 이메일로 다시 가입은 안 된다(인증 전이어도)
  await assert.rejects(b.c.signUp('new@example.com', 'secret2'), /EMAIL_EXISTS/);
  // 링크를 누른 뒤
  fb.verify('new@example.com');
  assert.equal(await a.c.checkVerified(), true);
  assert.equal(a.c.user.verified, true);
  assert.equal((await a.c.push(snapshot(), SM)).ok, true, '새 토큰에는 인증 표시가 들어 있다');
  // 다른 기기에서 로그인하면 인증된 계정으로 바로 쓴다
  const r = await b.c.signIn('new@example.com', 'secret1');
  assert.equal(r.verified, true);
  assert.equal((await b.c.check(null)).action, 'download');
});

test('메일 링크를 게임에서 처리: 인증 코드는 한 번만, 이미 쓴 코드는 만료로 알리고 인증 여부로 다시 확인', async () => {
  const clock = {t: 0};
  const fb = fakeFirebase(clock);
  const a = device(fb, clock), other = device(fb, clock);
  await a.c.signUp('link@example.com', 'secret1');
  const first = fb.links.at(-1);
  assert.equal(first.type, 'VERIFY_EMAIL');
  // 다른 기기(메일을 연 휴대폰)에서 링크로 들어와 처리해도 된다 — 로그인 없이 코드만으로
  assert.equal(JSON.stringify(await other.c.applyEmailCode(first.code)), JSON.stringify({email: 'link@example.com', verified: true}));
  // 같은 코드를 다시 쓰면(메일 검사기·두 번 누름) 쓸 수 없다고 나오지만, 가입한 기기에서는 이미 인증된 것으로 확인된다
  await assert.rejects(other.c.applyEmailCode(first.code), (e) => e.code === 'INVALID_OOB_CODE');
  assert.equal(await a.c.checkVerified(), true);
  assert.match(CloudSave.message({code: 'INVALID_OOB_CODE'}), /이미 인증했을 수 있으니/);
  assert.match(CloudSave.message({code: 'EXPIRED_OOB_CODE'}), /만료/);
  await assert.rejects(a.c.applyEmailCode(''), (e) => e.code === 'INVALID_OOB_CODE');
});

test('비밀번호 재설정 링크를 게임에서 처리: 코드로 이메일을 확인하고 새 비밀번호로 바꾼다', async () => {
  const clock = {t: 0};
  const fb = fakeFirebase(clock);
  const a = device(fb, clock);
  await a.c.signUp('pw@example.com', 'secret1');
  a.c.signOut();
  await a.c.resetPassword('pw@example.com');
  const link = fb.links.at(-1);
  assert.equal(link.type, 'PASSWORD_RESET');
  assert.equal((await a.c.checkResetCode(link.code)).email, 'pw@example.com');
  await assert.rejects(a.c.confirmReset(link.code, ''), /MISSING_PASSWORD/);
  await a.c.confirmReset(link.code, 'newpass9');
  await assert.rejects(a.c.confirmReset(link.code, 'again99'), (e) => e.code === 'INVALID_OOB_CODE');
  await assert.rejects(a.c.signIn('pw@example.com', 'secret1'), /INVALID_LOGIN_CREDENTIALS/);
  assert.equal((await a.c.signIn('pw@example.com', 'newpass9')).email, 'pw@example.com');
});

test('인증 전 계정으로 로그인하면 인증 전으로 알려 주고, 탈퇴는 계정만 지운다', async () => {
  const clock = {t: 0};
  const fb = fakeFirebase(clock);
  const a = device(fb, clock), b = device(fb, clock);
  await a.c.signUp('late@example.com', 'secret1');
  a.c.signOut();
  const u = await b.c.signIn('late@example.com', 'secret1');
  assert.equal(u.verified, false);
  await b.c.deleteAccount('secret1');
  assert.equal(fb.users.size, 0);
  assert.equal(CloudSave.message({code: 'NOT_VERIFIED'}), '아직 이메일 인증 전입니다. 메일의 링크를 누른 뒤 다시 해 주세요.');
});

test('다른 탭에서 로그아웃하면 예전 탭의 자동 저장과 토큰 갱신을 막는다', async () => {
  const clock = {t:0}, fb=fakeFirebase(clock), a=device(fb,clock);
  await signUpVerified(fb,a,'user@example.org','test-password');
  const b=CloudSave.create({config:CFG,fetch:fb.fetch,storage:a.storage,now:()=>clock.t});
  b.signOut();
  const n=fb.calls.length;
  await assert.rejects(a.c.push(snapshot(),SM),/SIGNED_OUT/);
  clock.t+=7200*SEC;
  await assert.rejects(a.c.pull(),/SIGNED_OUT/);
  assert.equal(fb.calls.length,n);
  assert.equal(fb.saves.size,0);
});

test('내려받은 본문과 지문이 다르면 기기 기록 교체 전에 멈춘다', async () => {
  const clock={t:0}, fb=fakeFirebase(clock), a=device(fb,clock);
  await signUpVerified(fb,a,'user@example.org','test-password');
  await a.c.push(snapshot(),SM);
  const cloud=await a.c.pull();
  await assert.rejects(a.c.cloudData({...cloud,hash:'000000000'}),/BROKEN/);
});

test('서버 검증 필드로 알과 전 종 능력치를 분리하고 조작한 요약은 사용하지 않는다',async()=>{
  const clock={t:0}, fb=fakeFirebase(clock), a=device(fb,clock);
  await signUpVerified(fb,a,'guard@example.test','test-password');
  const C=ChampCore, save=C.freshSave(42);
  save.digimon.push(...Object.keys(C.SPECIES).map((id,i)=>C.newDigimon(i+2,id,()=>0.99)));
  save.titles=['m8','m3'];
  const data={'champion-web-v2':JSON.stringify({save,view:{}})};
  await a.c.push(data,{...SM,bits:999999999});
  const cloud=await a.c.pull(), body=await CloudSave.unpack('gz64',cloud.body);
  const s=JSON.parse(body['champion-web-v2']).save;
  assert.equal(s.bits,null);
  assert.equal(s.titles,null);
  assert.equal(s.digimon[1].stats.atk,null);
  assert.equal(cloud.summary.bits,500);
  assert.equal(cloud.summary.eggs,1);
  assert.equal(cloud.summary.digimon,Object.keys(C.SPECIES).length);
  assert.deepEqual({...await a.c.cloudData(cloud)},data);
  const guard={...cloud.guard,team:{stringValue:'6'+cloud.guard.team.stringValue.slice(1)}};
  await assert.rejects(a.c.cloudData({...cloud,guard}),/BROKEN/);
  s.bits=999999999;
  const tampered=await CloudSave.pack({'champion-web-v2':JSON.stringify({save:s,view:{}})});
  await assert.rejects(a.c.cloudData({...cloud,body:tampered.body}),/BROKEN/);
});

test('변경한 능력치·중복 개체·허위 메달은 기존 계정 기록을 덮지 않는다',async()=>{
  const clock={t:0}, fb=fakeFirebase(clock), a=device(fb,clock);
  await signUpVerified(fb,a,'guard@example.test','test-password');
  await assert.rejects(a.c.push(snapshot({bits:5000001}),SM),/IMPORT_LIMIT/);
  assert.equal(fb.saves.size,0);
  await a.c.push(snapshot(),SM);
  clock.t+=60000;
  for(const change of [s=>s.bits=-1,s=>s.bits=1000000000,s=>s.titles=['m61'],s=>s.titles=['m0','m0'],
    s=>s.digimon.push(s.digimon[0]),s=>s.digimon[0].stats.atk=400,s=>s.digimon[0].eggs=101,
    s=>s.digimon[0].potential={atk:2},s=>s.digimon[0].speciesId='unknown']){
    const data=snapshot(), raw=JSON.parse(data['champion-web-v2']);
    change(raw.save);
    data['champion-web-v2']=JSON.stringify(raw);
    await assert.rejects(a.c.push(data,SM),/INVALID_PROGRESS/);
  }
  assert.equal((await a.c.pull()).rev,1);
});

test('구버전 본문은 읽을 수 있고 압축 없는 브라우저도 새 형식으로 복원한다',async()=>{
  const fb=fakeFirebase({t:0}), plain=loadCloudSave({CompressionStream:undefined});
  const c=plain.create({config:CFG,fetch:fb.fetch,storage:memoryStorage()});
  const data=snapshot(), hash=plain.fingerprint(data);
  for(const codec of [CloudSave,plain]){
    const {fmt,body}=await codec.pack(data);
    assert.deepEqual({...await c.cloudData({fmt,body,hash})},data);
  }
  await signUpVerified(fb,{c},'backup@example.test','test-password');
  await c.push(data,SM);
  const cloud=await c.pull();
  assert.equal(cloud.fmt,'j1');
  assert.deepEqual({...await c.cloudData(cloud)},data);
});

test('가입 직후부터 재발송 제한은 같은 계정의 새 탭에도 적용하며 다른 계정과 구분한다', async () => {
  const clock = {t: 0}, fb = fakeFirebase(clock), a = device(fb, clock);
  await a.c.signUp('first@test.com', 'secret1');
  clock.t += 59999;
  const tab = CloudSave.create({config: CFG, fetch: fb.fetch, storage: a.storage, now: () => clock.t});
  await assert.rejects(tab.sendVerification(), e => CloudSave.message(e).includes('1초 뒤'));
  assert.equal(fb.mails.length, 1);
  clock.t++;
  await tab.sendVerification();
  tab.signOut();
  await tab.signUp('second@test.com', 'secret2');
  assert.deepEqual(fb.mails, ['first@test.com', 'first@test.com', 'second@test.com']);
});

test('다른 계정 또는 다른 종류의 메일은 인증·비밀번호 변경 코드를 소비하지 않는다', async () => {
  const clock = {t: 0}, fb = fakeFirebase(clock), a = device(fb, clock), b = device(fb, clock);
  await a.c.signUp('a@test.com', 'secret1');
  const verify = fb.links.at(-1).code;
  await a.c.resetPassword('a@test.com');
  const reset = fb.links.at(-1).code;
  await b.c.signUp('b@test.com', 'secret2');
  await assert.rejects(b.c.applyEmailCode(verify), /LINK_ACCOUNT/);
  await assert.rejects(b.c.checkResetCode(reset), /LINK_ACCOUNT/);
  await assert.rejects(b.c.confirmReset(reset, 'wrongpw'), /LINK_ACCOUNT/);
  await assert.rejects(a.c.applyEmailCode(reset), /LINK_TYPE/);
  await assert.rejects(a.c.confirmReset(verify, 'wrongpw'), /LINK_TYPE/);
  assert.equal(await a.c.checkVerified(), false);
  assert.equal(b.c.user.email, 'b@test.com');
  assert.equal((await a.c.applyEmailCode(verify)).verified, true);
  await a.c.confirmReset(reset, 'changed');
});

test('자동·수동 확인이 겹치면 조회는 한 번, 토큰 갱신 실패 시 미인증 유지 후 재시도', async () => {
  const clock = {t: 0}, fb = fakeFirebase(clock), storage = memoryStorage();
  let fail = true, lookups = 0;
  const c = CloudSave.create({config: CFG, storage, now: () => clock.t, fetch: async (url, init) => {
    if (url.includes('accounts:lookup')) lookups++;
    if (url.includes('securetoken') && fail) throw Error('offline');
    return fb.fetch(url, init);
  }});
  await c.signUp('retry@test.com', 'secret1');
  fb.verify('retry@test.com');
  await Promise.all([assert.rejects(c.checkVerified(), /NETWORK/), assert.rejects(c.checkVerified(), /NETWORK/)]);
  assert.equal(lookups, 1);
  assert.equal(c.user.verified, false);
  assert.equal(JSON.parse(storage.getItem(CloudSave.STORE)).verified, false);
  fail = false;
  assert.equal(await c.checkVerified(), true);
  assert.equal(c.user.verified, true);
});

// 계정 창과 실제 CloudSave를 연결해 verified 변경 뒤의 화면 전환까지 확인한다.
test('미인증 로그인 후 20초 확인과 화면 복귀가 겹쳐도 자동으로 한 번만 기록을 맞추고 메뉴를 연다', async () => {
  const clock = {t: Date.now()}, fb = fakeFirebase(clock), {c} = device(fb, clock);
  await c.signUp('auto@test.com', 'secret1');
  const events = {}, timers = {};
  let syncs = 0;
  const client = {get user() { return c.user; }, checkVerified: c.checkVerified,
    async check() { syncs++; return {action: 'none'}; }};
  const menu = {append() {}, after() {}, hidden: false};
  const panel = {classList: {toggle() {}, contains: () => false}, addEventListener() {},
    querySelector: () => ({}), querySelectorAll: () => []};
  const elements = [{focus() {}}, panel];
  const window = {
    CloudSave: {...CloudSave, create: () => client},
    SaveBackup: {bindAccount: uid => uid === c.user.uid}, ChampSaveHooks: {titleOpen: true},
    addEventListener(name, fn) { events[name] = fn; },
    document: {
      head: {append() {}}, visibilityState: 'visible',
      addEventListener(name, fn) { events[name] = fn; },
      getElementById: () => menu,
      createElement: tag => tag === 'template' ? {content: {firstElementChild: elements.shift()}} : {},
    },
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../web/account-view.js'), 'utf8'),
    {window, URLSearchParams, setInterval(fn, ms) { timers[ms] = fn; }});
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(menu.hidden, true);
  fb.verify('auto@test.com');
  window.document.visibilityState = 'hidden';
  timers[20000]();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(c.user.verified, false);
  window.document.visibilityState = 'visible';
  timers[20000]();
  events.visibilitychange();
  events.focus();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(c.user.verified, true);
  assert.equal(syncs, 1);
  assert.equal(panel.hidden, true);
  assert.equal(menu.hidden, false);
});
