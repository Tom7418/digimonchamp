'use strict';
// 테이머 코드·친구·친선 배틀 기록의 통신 (0.77.1, 형규 지정 2027-01-02). 화면은 friends-view.js, 보안 규칙은 firebase/firestore.rules.
// cloud-save.js처럼 SDK 없이 Firestore REST만 쓰고, 게임 로그인 계정의 토큰을 빌린다.
// 문서: accounts/{계정}={code}(본인만) · tamers/{코드}={name,team,at}(상대에게 보이는 것 전부) · friends/{코드}={list} ·
//       asks/{코드}={from:{상대 코드:{name,at}}} · logs/{코드}={from:{친구:전적}, to:{친구:전적}} (뒤의 셋은 본인만 읽음)
// 보낸 신청 목록은 서버에서 읽을 수 없으므로(상대의 문서) 이 기기에만 적어 둔다.
(function (root) {
  const STORE = 'champion-friends-v1';
  const ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ', CHARS = ALPHA + '23456789'; // 헷갈리는 I·L·O·0·1은 뺀다
  const CODE = /^[A-HJKMNP-Z][A-HJKMNP-Z2-9]{7}$/;
  const FRIEND_MAX = 10, CARD_MIN = 5 * 60 * 1000;
  const MESSAGES = {
    SIGNED_OUT: '로그인한 뒤 쓸 수 있습니다. 시작 화면의 계정 저장에서 로그인해 주세요.',
    NOT_READY: '친구 기능이 아직 준비 중입니다. 잠시 뒤 다시 해 주세요.',
    BAD_CODE: '테이머 코드는 영문과 숫자 8글자입니다. 다시 확인해 주세요.',
    SELF: '내 코드입니다. 친구의 코드를 넣어 주세요.',
    NO_TAMER: '이 코드의 테이머를 찾을 수 없습니다.',
    ALREADY: '이미 친구입니다.',
    FULL: `친구는 ${FRIEND_MAX}명까지입니다. 한 명을 지운 뒤 다시 해 주세요.`,
    ASK_DENIED: '신청을 보낼 수 없습니다. 방금 보냈거나, 상대가 받은 신청이 가득 찼을 수 있습니다.',
    ACCEPT_DENIED: '친구가 될 수 없습니다. 상대가 신청을 취소했거나 친구가 이미 10명일 수 있습니다.',
    CARD_DENIED: '방금 바꿨습니다. 잠시 뒤 다시 해 주세요.',
  };
  const message = (e) => MESSAGES[e?.code] || root.CloudSave?.message?.(e) || '잠시 뒤 다시 해 주세요.';
  const fail = (code) => Object.assign(new Error(code), { code });
  const normalize = (t) => String(t ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const show = (code) => (code ? `${code.slice(0, 4)}-${code.slice(4)}` : '');
  function newCode(random = (n) => { const a = new Uint32Array(1); root.crypto.getRandomValues(a); return a[0] % n; }) {
    return ALPHA[random(ALPHA.length)] + Array.from({ length: 7 }, () => CHARS[random(CHARS.length)]).join('');
  }
  const str = (v) => ({ stringValue: String(v) }), int = (v) => ({ integerValue: String(v) }), map = (fields) => ({ mapValue: { fields } });
  const plain = (v) => ('mapValue' in v ? Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, plain(x)])) : 'arrayValue' in v ? (v.arrayValue.values || []).map(plain)
    : 'integerValue' in v ? Number(v.integerValue) : v.stringValue ?? v.booleanValue ?? (v.timestampValue ? Date.parse(v.timestampValue) : null));

  /** @param {{config:object, account:Function, fetch?:Function, storage?:Storage, now?:Function, random?:Function}} o account() = CloudSave 클라이언트 */
  function create(o) {
    const cfg = o.config;
    if (!cfg?.apiKey || !cfg.projectId) return null;
    const fetchFn = o.fetch || root.fetch.bind(root), now = o.now || Date.now;
    const storage = o.storage || (() => { try { return root.localStorage; } catch { return null; } })();
    const docs = `projects/${cfg.projectId}/databases/(default)/documents`, url = `https://firestore.googleapis.com/v1/${docs}`;
    const cards = new Map(); // 코드 → {at, card}: 5분 동안 다시 읽지 않는다
    const loadAll = () => { try { return JSON.parse(storage?.getItem(STORE) || '{}') || {}; } catch { return {}; } };
    /** 이 기기 기록(계정마다 따로): code, team(대표 팀 uid), sent{코드:{name,at}}, seen(기록을 마지막으로 본 때) */
    const local = () => { const uid = o.account()?.user?.uid; return (uid && loadAll()[uid]) || {}; };
    function remember(patch) {
      const uid = o.account()?.user?.uid; if (!uid) return;
      const all = loadAll(); all[uid] = { ...all[uid], ...patch };
      try { storage?.setItem(STORE, JSON.stringify(all)); } catch { /* 이번 접속만 */ }
    }
    async function request(path, init = {}) {
      const a = o.account(), u = a?.user;
      if (!u?.uid || !u.verified) throw fail('SIGNED_OUT');
      const token = await a.token();
      let r;
      try { r = await fetchFn(`${url}${path}`, { ...init, headers: { Authorization: `Bearer ${token}`, ...(init.body && { 'Content-Type': 'application/json' }) } }); } catch (e) { throw Object.assign(fail('NETWORK'), { network: true, cause: e }); }
      const body = await r.json().catch(() => null);
      if (r.ok) return body;
      const err = (Array.isArray(body) ? body[0] : body)?.error;
      throw Object.assign(fail(err?.status || `HTTP_${r.status}`), { status: r.status, state: err?.status || '' });
    }
    const denied = (e) => e?.state === 'PERMISSION_DENIED';
    const name = (path) => `${docs}/${path}`;
    const commit = (writes) => request(':commit', { method: 'POST', body: JSON.stringify({ writes }) });
    /** 여러 문서를 한 번에. 없는 문서는 null */
    async function read(paths) {
      const rows = await request(':batchGet', { method: 'POST', body: JSON.stringify({ documents: paths.map(name) }) });
      const out = new Map(rows.map((r) => [r.found?.name || r.missing, r.found ? plain(map(r.found.fields || {})) : null]));
      return paths.map((p) => out.get(name(p)) ?? null);
    }
    // 다른 계정의 문서를 읽지 않고 한 칸만 바꾸는 쓰기 (코드는 숫자가 섞여 `로 감싼다)
    const patch = (path, { fields = {}, mask = [], transforms = [] }) => ({ update: { name: name(path), fields }, updateMask: { fieldPaths: mask }, updateTransforms: transforms, currentDocument: { exists: true } });
    const stamp = (fieldPath) => ({ fieldPath, setToServerValue: 'REQUEST_TIME' });

    /** 내 코드. 아직 없으면 null. 규칙이 게시되지 않았으면 NOT_READY */
    async function myCode() {
      const saved = local().code;
      if (saved) return saved;
      const uid = o.account()?.user?.uid;
      if (!uid) throw fail('SIGNED_OUT');
      try {
        const r = await request(`/accounts/${encodeURIComponent(uid)}`);
        const code = plain(map(r.fields || {})).code || null;
        if (code) remember({ code });
        return code;
      } catch (e) {
        if (e.status === 404) return null;
        throw denied(e) ? fail('NOT_READY') : e;
      }
    }
    /** 코드 발급. 겹치면 다른 코드로 다시 (31^7 × 23가지라 거의 없다) */
    async function join(tamer, team = '') {
      const uid = o.account()?.user?.uid;
      for (let i = 0; i < 4; i++) {
        const had = await myCode();
        if (had) return had;
        const code = newCode(o.random), fresh = (path, fields, updateTransforms = []) => ({ update: { name: name(path), fields }, updateTransforms, currentDocument: { exists: false } });
        try {
          await commit([fresh(`accounts/${uid}`, { code: str(code) }), fresh(`tamers/${code}`, { name: str(tamer), team: str(team) }, [stamp('at')]),
            fresh(`friends/${code}`, { list: { arrayValue: { values: [] } } }), fresh(`asks/${code}`, { from: map({}) }), fresh(`logs/${code}`, { from: map({}), to: map({}) })]);
          remember({ code });
          return code;
        } catch (e) { if (e.state !== 'ALREADY_EXISTS' && e.status !== 409) throw denied(e) ? fail('NOT_READY') : e; }
      }
      throw fail('NOT_READY');
    }
    const need = async () => { const c = await myCode(); if (!c) throw fail('NO_CODE'); return c; };
    /** 내 이름·대표 팀 바꾸기 (상대에게 보이는 전부) */
    async function setCard({ name: tamer, team }) {
      const me = await need();
      const fields = { ...(tamer !== undefined && { name: str(tamer) }), ...(team !== undefined && { team: str(team) }) };
      try { await commit([patch(`tamers/${me}`, { fields, mask: Object.keys(fields), transforms: [stamp('at')] })]); } catch (e) { throw denied(e) ? fail('CARD_DENIED') : e; }
      cards.delete(me);
    }
    async function getCards(codes, fresh = false) {
      const want = codes.filter((c) => fresh || !(now() - (cards.get(c)?.at ?? -Infinity) < CARD_MIN));
      if (want.length) (await read(want.map((c) => `tamers/${c}`))).forEach((card, i) => cards.set(want[i], { at: now(), card }));
      return Object.fromEntries(codes.map((c) => [c, cards.get(c)?.card ?? null]));
    }
    async function lookup(text) {
      const code = normalize(text);
      if (!CODE.test(code)) throw fail('BAD_CODE');
      if (code === await need()) throw fail('SELF');
      const card = (await getCards([code], true))[code];
      if (!card) throw fail('NO_TAMER');
      return { code, ...card };
    }
    /** 친구 화면에 쓰는 것 전부 */
    async function home() {
      const me = await need();
      const [friends, asks, logs] = await read([`friends/${me}`, `asks/${me}`, `logs/${me}`]);
      const list = friends?.list || [], got = await getCards([me, ...list]);
      const sent = { ...local().sent };
      for (const c of list) delete sent[c];
      if (Object.keys(sent).length !== Object.keys(local().sent || {}).length) remember({ sent });
      const byTime = (o2) => Object.entries(o2 || {}).map(([code, v]) => ({ code, ...v })).sort((a, b) => b.at - a.at);
      const seen = local().seen || 0;
      return { code: me, card: got[me], asks: byTime(asks?.from), sent: byTime(sent),
        friends: list.map((code) => ({ code, card: got[code], from: logs?.from?.[code] || null, to: logs?.to?.[code] || null, fresh: (logs?.from?.[code]?.at || 0) > seen })) };
    }
    const markSeen = () => remember({ seen: now() });
    /** 접속했을 때 볼 소식: 받은 신청과 내가 없는 사이의 도전. 코드가 없는 사람은 서버에 묻지 않는다 */
    async function news() {
      const me = local().code;
      if (!me) return null;
      const [asks, logs] = await read([`asks/${me}`, `logs/${me}`]), seen = local().seen || 0;
      return { asks: Object.values(asks?.from || {}), fights: Object.entries(logs?.from || {}).filter(([, v]) => v.at > seen).map(([code, v]) => ({ code, ...v })) };
    }
    async function ask(target, tamer) {
      const me = await need(), { code } = target;
      const [friends, asks] = await read([`friends/${me}`, `asks/${me}`]);
      if (friends?.list?.includes(code)) throw fail('ALREADY');
      if ((friends?.list?.length || 0) >= FRIEND_MAX) throw fail('FULL');
      if (asks?.from?.[code]) { await accept(code); return 'friend'; } // 상대가 먼저 신청했으면 바로 친구
      try {
        await commit([patch(`asks/${code}`, { fields: { from: map({ [me]: map({ name: str(tamer) }) }) }, mask: [`from.\`${me}\`.name`], transforms: [stamp(`from.\`${me}\`.at`)] })]);
      } catch (e) { throw denied(e) ? fail('ASK_DENIED') : e; }
      remember({ sent: { ...local().sent, [code]: { name: target.name, at: now() } } });
      return 'sent';
    }
    async function cancel(code) {
      const me = await need();
      await commit([patch(`asks/${code}`, { mask: [`from.\`${me}\``] })]).catch((e) => { if (e.status !== 404) throw e; });
      const sent = { ...local().sent }; delete sent[code]; remember({ sent });
    }
    async function decline(code) { const me = await need(); await commit([patch(`asks/${me}`, { mask: [`from.\`${code}\``] })]); }
    async function accept(code) {
      const me = await need(), add = (who, c) => patch(`friends/${who}`, { transforms: [{ fieldPath: 'list', appendMissingElements: { values: [str(c)] } }] });
      const [friends] = await read([`friends/${me}`]);
      if ((friends?.list?.length || 0) >= FRIEND_MAX) throw fail('FULL');
      try { await commit([patch(`asks/${me}`, { mask: [`from.\`${code}\``] }), add(me, code), add(code, me)]); } catch (e) { throw denied(e) || e.status === 404 ? fail('ACCEPT_DENIED') : e; }
      const sent = { ...local().sent }; if (sent[code]) { delete sent[code]; remember({ sent }); }
    }
    const drop = (who, c) => patch(`friends/${who}`, { transforms: [{ fieldPath: 'list', removeAllFromArray: { values: [str(c)] } }] });
    /** 친구 지우기: 내 목록과 상대 목록 모두에서 빠진다. 전적도 지운다 */
    async function remove(code) {
      const me = await need();
      await commit([drop(me, code), patch(`logs/${me}`, { mask: [`from.\`${code}\``, `to.\`${code}\``] })]);
      await commit([drop(code, me)]).catch((e) => { if (e.status !== 404 && !denied(e)) throw e; }); // 탈퇴했거나 상대가 먼저 지웠다
      cards.delete(code);
    }
    /** 친선 배틀 결과 한 판을 두 사람 기록에 (result: w 내가 이김, l 짐, d 무승부 — 도전한 쪽 기준) */
    async function record(code, result) {
      const me = await need();
      const write = (who, side, other) => { const base = `${side}.\`${other}\``; return patch(`logs/${who}`, { fields: { [side]: map({ [other]: map({ last: str(result) }) }) }, mask: [`${base}.last`],
        transforms: [...['w', 'l', 'd'].map((k) => ({ fieldPath: `${base}.${k}`, increment: int(k === result ? 1 : 0) })), stamp(`${base}.at`)] }); };
      await commit([write(code, 'from', me), write(me, 'to', code)]);
    }
    /** 계정 삭제: 친구들의 목록에서 빠지고 내 문서를 모두 지운다. cloud-save.js deleteAccount가 새로 인증한 토큰으로 부른다 */
    async function wipe() {
      const me = await myCode().catch((e) => { if (e.code === 'NOT_READY') return null; throw e; });
      if (!me) return;
      const uid = o.account().user.uid, [friends] = await read([`friends/${me}`]);
      for (const c of friends?.list || []) await commit([drop(c, me)]).catch((e) => { if (e.status !== 404 && !denied(e)) throw e; });
      await commit([...['tamers', 'friends', 'asks', 'logs'].map((k) => ({ delete: name(`${k}/${me}`) })), { delete: name(`accounts/${uid}`) }]);
      const all = loadAll(); delete all[uid]; try { storage?.setItem(STORE, JSON.stringify(all)); } catch { /* 남아도 쓰이지 않는다 */ }
    }
    return { myCode, join, setCard, lookup, home, news, markSeen, ask, cancel, decline, accept, remove, record, wipe, local, remember, get cachedCode() { return local().code || null; } };
  }
  root.TamerNet = { create, message, normalize, show, newCode, CODE, FRIEND_MAX, STORE };
})(typeof window !== 'undefined' ? window : globalThis);
