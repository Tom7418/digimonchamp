// 타이틀 화면 접속자 수 (웹판 기능, 형규 결정 2026-12-01)
// 포켓몬 미궁탐험대(pmd-fan-web)와 같은 방식: 접속한 사람이 30분마다 Firestore presence/{uid}에 서버 시각을 남기고,
// 최근 61분 안에 남긴 사람 수를 집계(count) 요청 한 번으로 센다. 실시간 연결을 쓰지 않아 동시 접속 100명 같은 한도가 없다.
// 2026-12-24(형규 지정: 익명 로그인 폐지): 예전에는 Firebase 익명 계정을 따로 받았지만, 이제 게임 로그인 계정(구글·인증한 이메일, cloud-save.js)의
// 토큰으로 presence/{계정 uid}에 시각만 남긴다. 로그인 전에는 기록·집계하지 않고 숫자를 숨긴다. 이메일·세이브는 보내지 않는다.
// SDK 없이 REST만 쓴다(Firestore commit·runAggregationQuery).
// 무료(Spark) 요금제는 결제 수단이 없어 한도를 넘으면 요청만 거절된다. 그때는 숫자를 숨기고 게임은 그대로 둔다.
// 설정은 web/online-config.js(ONLINE_CONFIG), 보안 규칙은 firebase/firestore.rules, 순서는 docs/online-count.md.
(function (root) {
  'use strict';
  const STORE = 'champion-online-v1'; // 세이브(champion-web-v2)와 따로 둔다. 기록 백업에는 넣지 않는다
  const TOUCH_MIN = 30;   // 접속 기록 간격(분)
  const WINDOW_MIN = 61;  // 이 시간 안에 기록한 사람을 센다(기록 간격 두 배 + 1분)
  const REFRESH_MIN = 10; // 타이틀을 띄워 둔 동안 숫자를 다시 세는 간격(분)
  const TICK_MS = 60 * 1000;
  const MIN = 60 * 1000;

  function label(n) { return `최근 1시간 접속 ${n.toLocaleString('ko-KR')}명`; }

  /**
   * @param {object} o
   * @param {{apiKey:string, projectId:string}|null} o.config
   * @param {object|Function} o.account 로그인 계정(CloudSave 클라이언트: user·token()) 또는 그것을 돌려주는 함수
   * @param {Function} [o.fetch] @param {Storage} [o.storage] @param {Function} [o.now]
   */
  function create(o) {
    const cfg = o.config;
    if (!cfg || !cfg.apiKey || !cfg.projectId) return null;
    const fetchFn = o.fetch || root.fetch.bind(root);
    const storage = o.storage || (() => { try { return root.localStorage; } catch { return null; } })();
    const now = o.now || Date.now;
    const docs = `projects/${cfg.projectId}/databases/(default)/documents`;
    const fsUrl = `https://firestore.googleapis.com/v1/${docs}`;
    let auth = load();
    if (auth.refreshToken || auth.idToken) { auth = {touchedAt: null}; keep(); } // 예전 익명 계정 토큰은 버린다(기록 시각도 계정별로 새로)
    const account = typeof o.account === 'function' ? o.account : () => o.account;
    let stopped = false; // 한도 초과·설정 오류면 이번 접속 동안은 더 요청하지 않는다
    let lastCount = 0;

    function load() {
      try { return JSON.parse(storage?.getItem(STORE) || 'null') || {}; } catch { return {}; }
    }
    function keep() {
      try { storage?.setItem(STORE, JSON.stringify(auth)); } catch { /* 저장 공간이 막혀도 숫자만 못 볼 뿐 */ }
    }
    async function json(url, init) {
      const r = await fetchFn(url, init);
      const body = await r.json().catch(() => null);
      if (!r.ok) {
        const err = new Error(`online ${r.status}`);
        err.status = r.status;
        err.code = body?.error?.status || body?.error?.message || '';
        throw err;
      }
      return body;
    }
    function fatal(e) {
      // 429·RESOURCE_EXHAUSTED: 무료 한도 초과, 400·403 설정/규칙 문제(규칙 미게시). 로그인이 풀린 것(SIGNED_OUT)은 멈추지 않고 다음 로그인 때 다시 한다
      return e && e.code !== 'SIGNED_OUT' && (e.status === 429 || e.status === 403 || e.status === 400 || /EXHAUSTED|PERMISSION|OPERATION_NOT_ALLOWED|ADMIN_ONLY/.test(e.code));
    }

    /** 로그인(구글·인증한 이메일)한 계정의 uid와 토큰. 로그인 전이면 null — 요청하지 않는다 */
    async function token() {
      const c = account();
      const u = c?.user;
      if (!u?.uid || !u.verified || typeof c.token !== 'function') return null;
      const t = await c.token();
      if (auth.uid !== u.uid) { auth = {uid: u.uid, touchedAt: null, lastCount: auth.lastCount, countedAt: auth.countedAt}; keep(); } // 계정을 바꾸면 기록 간격도 새로
      return t;
    }

    /** 30분이 지났으면 presence/{uid}.at = 서버 시각. 규칙이 다른 값·1분 안 재기록을 막는다 */
    async function touch(force = false) {
      if (stopped) return false;
      if (!force && auth.touchedAt != null && now() - auth.touchedAt < TOUCH_MIN * MIN) return false;
      try {
        const t = await token();
        if (!t) return false;
        await json(`${fsUrl}:commit`, {
          method: 'POST',
          headers: {'Content-Type': 'application/json', Authorization: `Bearer ${t}`},
          body: JSON.stringify({writes: [{
            update: {name: `${docs}/presence/${auth.uid}`, fields: {}},
            updateTransforms: [{fieldPath: 'at', setToServerValue: 'REQUEST_TIME'}],
          }]}),
        });
        auth.touchedAt = now();
        keep();
        return true;
      } catch (e) {
        if (fatal(e) && e.status !== 403) stopped = true; // 403은 1분 안 재기록 거절일 수 있어 멈추지 않는다
        return false;
      }
    }

    /** 최근 WINDOW_MIN분 안에 기록한 사람 수. 집계 요청은 1,000명마다 읽기 1번으로 계산된다 */
    async function count() {
      if (stopped) return null;
      try {
        const t = await token();
        if (!t) return null;
        const since = new Date(now() - WINDOW_MIN * MIN).toISOString();
        const res = await json(`${fsUrl}:runAggregationQuery`, {
          method: 'POST',
          headers: {'Content-Type': 'application/json', Authorization: `Bearer ${t}`},
          body: JSON.stringify({structuredAggregationQuery: {
            structuredQuery: {from: [{collectionId: 'presence'}], where: {fieldFilter: {field: {fieldPath: 'at'}, op: 'GREATER_THAN', value: {timestampValue: since}}}},
            aggregations: [{alias: 'n', count: {}}],
          }}),
        });
        const row = (Array.isArray(res) ? res : [res]).find((x) => x?.result);
        const n = Number(row?.result?.aggregateFields?.n?.integerValue);
        if (!Number.isFinite(n)) return null;
        lastCount = n;
        auth.lastCount = n; auth.countedAt = now(); keep(); // 다음 접속 때 로그인 전에도 보여 줄 최근 값
        return n;
      } catch (e) {
        if (fatal(e)) stopped = true;
        return null;
      }
    }

    /** 최근(WINDOW_MIN분 안)에 센 값. 로그인 전 타이틀에 먼저 보여 준다 */
    function cached() {
      return auth.countedAt != null && now() - auth.countedAt < WINDOW_MIN * MIN && auth.lastCount > 0 ? auth.lastCount : null;
    }

    return {touch, count, token, cached, get stopped() { return stopped; }, get uid() { return auth.uid; }, get lastCount() { return lastCount; }};
  }

  /**
   * 화면 연결: 접속 기록은 게임 내내(창이 보일 때만) 30분마다, 숫자는 타이틀이 보이는 동안만 센다.
   * @param {{el:HTMLElement, config:object, titleVisible:()=>boolean}} o
   */
  function start(o) {
    const el = o.el;
    const client = create(o);
    if (!client || !el) return null;
    const visible = () => typeof document === 'undefined' || document.visibilityState !== 'hidden';
    let countedAt = 0;
    const show = (n) => { if (n > 0) { el.textContent = label(n); el.hidden = false; } else el.hidden = true; };
    show(client.cached()); // 로그인 전에는 최근 1시간 안에 센 값을 먼저 보인다
    async function refresh() {
      if (!o.titleVisible()) return;
      const n = await client.count();
      if (n == null && !client.stopped) { show(client.cached()); return; } // 로그인 전: 로그인하면 kick()으로 바로 센다
      countedAt = Date.now();
      show(n == null ? 0 : n);
    }
    /** 로그인 직후·로그인 상태로 시작할 때 부른다(account-view.js): 바로 기록하고 센다 */
    async function kick() {
      if (client.stopped) return;
      await client.touch();
      await refresh();
    }
    async function tick() {
      if (client.stopped) { el.hidden = true; return; }
      if (visible()) await client.touch();
      if (visible() && o.titleVisible() && (Date.now() - countedAt >= REFRESH_MIN * MIN || client.lastCount === 0)) await refresh();
    }
    (async () => { await client.touch(); await refresh(); })();
    const timer = setInterval(tick, TICK_MS);
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (visible()) tick(); });
    return {client, refresh, tick, kick, stop: () => clearInterval(timer)};
  }

  root.OnlineCount = {create, start, label, STORE, TOUCH_MIN, WINDOW_MIN, REFRESH_MIN};
})(typeof window !== 'undefined' ? window : globalThis);
