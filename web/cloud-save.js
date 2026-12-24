'use strict';
// 계정 저장 (웹판 기능, 형규 결정 2026-12-19: 기존 Firebase 프로젝트 사용).
// 이메일 계정으로 로그인하면 육성 기록을 Firestore saves/{uid} 문서 하나에 올려 다른 기기에서도 이어서 한다.
// online-count.js처럼 SDK 없이 REST만 쓴다: Identity Toolkit(이메일 가입·로그인·비밀번호 재설정·탈퇴, 구글 로그인), Firestore(get·commit·delete).
// 이메일 가입은 인증 메일의 링크를 눌러 확인한 뒤에만 쓸 수 있다(형규 지정 2026-12-19: 실제 이메일만. 무료 요금제는 숫자 인증번호를 보낼 수 없어 링크 방식).
//   가입하면 accounts:sendOobCode(VERIFY_EMAIL)로 메일을 보내고, accounts:lookup으로 확인 여부를 본다. 규칙도 email_verified가 아니면 저장을 막는다.
// 구글 로그인(형규 결정 2026-12-19, 이메일과 함께): 구글 단추(Google Identity Services)가 준 ID 토큰을 accounts:signInWithIdp로 Firebase 계정에 바꾼다.
// 계정 저장은 서버 검사 대상과 나머지 압축 본문으로 나눈다. 기기와 백업 파일은 기존 형식을 그대로 쓴다.
// 충돌 처리: 마지막으로 맞춘 클라우드 문서의 updateTime·rev와 기록 지문(hash)을 이 브라우저에 기억해 두고 decide()로 판단한다.
// 올릴 때는 그 updateTime을 전제 조건으로 붙여, 다른 기기가 그 사이 올린 기록을 모르고 덮어쓰지 못하게 한다.
// 화면은 account-view.js, 보안 규칙은 firebase/firestore.rules, 설정 순서는 docs/cloud-save.md.
(function (root) {
  const STORE = 'champion-account-v1'; // 로그인 정보와 동기화 기준. 세이브·기록 백업과 따로 둔다
  const SAVE_KEY = 'champion-web-v2';
  const MAX_CHARS = 900000; // Firestore 문서 한도 1MiB 안쪽 (규칙도 같은 값으로 막는다)
  const KEEPALIVE_MAX = 60000; // 창을 닫을 때 보내는 요청(keepalive)은 64KB까지만 된다
  const MIN = 60 * 1000;

  const MESSAGES = {
    EMAIL_EXISTS: '이미 가입된 이메일입니다. 로그인해 주세요.',
    INVALID_EMAIL: '이메일 주소 형식이 맞지 않습니다.',
    MISSING_EMAIL: '이메일을 넣어 주세요.',
    MISSING_PASSWORD: '비밀번호를 넣어 주세요.',
    WEAK_PASSWORD: '비밀번호는 6자 이상이어야 합니다.',
    INVALID_LOGIN_CREDENTIALS: '이메일 또는 비밀번호가 맞지 않습니다.',
    EMAIL_NOT_FOUND: '이메일 또는 비밀번호가 맞지 않습니다.',
    INVALID_PASSWORD: '이메일 또는 비밀번호가 맞지 않습니다.',
    USER_DISABLED: '사용이 중지된 계정입니다.',
    TOO_MANY_ATTEMPTS_TRY_LATER: '시도가 너무 많습니다. 잠시 뒤 다시 해 주세요.',
    OPERATION_NOT_ALLOWED: '계정 기능이 아직 준비되지 않았습니다.',
    RESOURCE_EXHAUSTED: '오늘 무료 사용량이 다 찼습니다. 내일 다시 해 주세요.',
    SIGNED_OUT: '로그인이 풀렸습니다. 다시 로그인해 주세요.',
    TOO_BIG: '육성 기록이 너무 커서 계정에 올릴 수 없습니다. 파일 백업을 써 주세요.',
    NO_DECOMPRESS: '이 브라우저는 계정 기록을 풀 수 없습니다. 브라우저를 업데이트해 주세요.',
    BROKEN: '계정에 저장된 기록을 읽을 수 없습니다.',
    INVALID_PROGRESS: '육성 기록 검증을 통과하지 못했습니다. 계정 기록은 바뀌지 않았습니다. 기기 기록을 파일로 백업한 뒤 확인해 주세요.',
    SAVE_DENIED: '서버가 저장을 거절했습니다. 최근 저장 후 20초가 지났다면 진행 기록을 확인해 주세요. 기기 기록은 그대로입니다.',
    IMPORT_LIMIT: '처음 연결하는 계정의 소지금 한도(500만 비트 + 메달당 200만)를 넘었습니다. 기기 기록은 그대로입니다. 기록 백업에서 파일로 보관해 주세요.',
    CREDENTIAL_TOO_OLD_LOGIN_AGAIN: '보안을 위해 로그아웃했다가 다시 로그인한 뒤 해 주세요.',
    WRONG_ACCOUNT: '현재 로그인한 계정과 같은 계정으로 다시 인증해 주세요.',
    LINK_ACCOUNT: '현재 로그인한 계정과 다른 이메일의 링크입니다. 원래 계정은 그대로 두고 새 시크릿 창에서 링크를 열어 주세요.',
    LINK_TYPE: '메일 링크의 종류가 맞지 않습니다. 원래 메일에서 링크를 다시 열어 주세요.',
    EXPIRED_OOB_CODE: '이 메일 링크는 만료됐습니다. 새 메일을 받아 가장 최근 메일의 링크를 눌러 주세요.',
    INVALID_OOB_CODE: '이 메일 링크는 이미 쓰였거나 더 이상 쓸 수 없습니다. 이미 인증했을 수 있으니 로그인해 확인해 주세요.',
    RESET_PASSWORD_EXCEED_LIMIT: '비밀번호 재설정 요청이 너무 많습니다. 잠시 뒤 다시 해 주세요.',
    INVALID_IDP_RESPONSE: '구글 로그인에 실패했습니다. 다시 해 주세요.',
    NEED_CONFIRMATION: '이 이메일은 이메일·비밀번호로 가입되어 있어요. 이메일로 로그인해 주세요.',
    FEDERATED_USER_ID_ALREADY_LINKED: '이 구글 계정은 이미 다른 계정에 연결되어 있습니다.',
    NOT_VERIFIED: '아직 이메일 인증 전입니다. 메일의 링크를 누른 뒤 다시 해 주세요.',
  };
  /** 오류를 플레이어에게 보여 줄 한 줄로 */
  function message(e) {
    const code = String(e?.code || '').split(/[ :]/)[0];
    if (code === 'RESEND_WAIT') return `방금 보냈어요. ${e.seconds}초 뒤에 다시 보낼 수 있어요. 받은편지함과 스팸함을 확인해 주세요.`;
    if (MESSAGES[code]) return MESSAGES[code];
    if (e?.status === 429 || e?.state === 'RESOURCE_EXHAUSTED') return MESSAGES.RESOURCE_EXHAUSTED;
    if (e?.network) return '인터넷 연결을 확인해 주세요.';
    return '잠시 뒤 다시 해 주세요.';
  }
  function fail(code, extra = {}) {
    return Object.assign(new Error(code), {code, ...extra});
  }

  function fnv(str) {
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return (h >>> 0).toString(16).padStart(8, '0');
  }
  /** 스냅샷 data의 지문. 저장 시각(lastSavedAt)은 창을 열기만 해도 바뀌므로 뺀다. 기록이 없으면 null */
  function fingerprint(data) {
    if (!data || typeof data[SAVE_KEY] !== 'string') return null;
    let main = data[SAVE_KEY];
    try {
      const raw = JSON.parse(main);
      if (raw && raw.save) {
        const {lastSavedAt, ...save} = raw.save;
        main = JSON.stringify({...raw, save});
      }
    } catch { /* 깨진 기록이면 글자 그대로 */ }
    const rest = Object.keys(data).filter((k) => k !== SAVE_KEY).sort().map((k) => `${k}=${data[k]}`).join('\n');
    return fnv(`${main}\n${rest}`) + main.length.toString(16);
  }

  function toB64(u8) {
    let s = '';
    for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return root.btoa(s);
  }
  function fromB64(b) {
    const s = root.atob(b), u = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    return u;
  }
  // 서버가 검사하는 값은 압축 본문에 중복 저장하지 않는다. null 자리로 순서를 보존해 기존 지문과 호환한다.
  // team 한 줄은 세대(알 0), HP·TP·공격·방어·지능·민첩, 디지에그화 횟수다.
  function splitSave(data) {
    const C = root.ChampCore;
    const reject = () => { throw fail('INVALID_PROGRESS'); };
    const uint = (n, max) => Number.isSafeInteger(n) && n >= 0 && n <= max;
    let raw;
    try { raw = JSON.parse(data[SAVE_KEY]); } catch { reject(); }
    const s = raw?.save;
    if (s?.version !== 2 || !Array.isArray(s.digimon) || !Array.isArray(s.titles)
        || !uint(s.bits, 999999999) || !uint(s.clock, 2147483647) || typeof s.champion !== 'boolean'
        || !(s.qualifiedYear === null || (uint(s.qualifiedYear, C.dateOf(s.clock).year) && s.qualifiedYear > 0))
        || new Set(s.titles).size !== s.titles.length || s.titles.some(id => !C.TITLES.some(t => t.id === id))) reject();
    const ids = new Set();
    let eggs = 0;
    const team = s.digimon.map(d => {
      if (!d || !Number.isSafeInteger(d.uid) || ids.has(d.uid) || typeof d.isEgg !== 'boolean'
          || typeof d.speciesId !== 'string' || !Object.hasOwn(C.SPECIES, d.speciesId)
          || !uint(d.eggs, 100) || !d.stats || typeof d.stats !== 'object' || Array.isArray(d.stats)) reject();
      ids.add(d.uid);
      if (d.isEgg) eggs++;
      const stage = d.isEgg ? 0 : C.SPECIES[d.speciesId].stage;
      const values = C.STAT_KEYS.map(k => {
        const p = d.potential?.[k], n = d.stats[k];
        if (p !== undefined && (!Number.isFinite(p) || p < 0 || p > 1)) reject();
        if (!uint(n, d.isEgg ? 0 : C.digimonBounds(d, d.speciesId, k).max)) reject();
        d.stats[k] = null;
        return n;
      });
      const row = stage + ':' + [...values, d.eggs].join(',');
      d.eggs = null;
      return row;
    }).join(';');
    const guard = {clock: int(s.clock), medals: {arrayValue: {values: s.titles.map(stringValue => ({stringValue}))}},
      champion: {booleanValue: s.champion}, qualified: int(s.qualifiedYear || 0), team: {stringValue: team}};
    const summary = {digimon: int(ids.size - eggs), eggs: int(eggs), bits: int(s.bits), titles: int(s.titles.length)};
    s.bits = s.clock = s.titles = s.champion = s.qualifiedYear = null;
    return {guard, summary, body: {...data, [SAVE_KEY]: JSON.stringify(raw)}};
  }

  function restoreProgress(data, cloud) {
    try {
      const g = cloud.guard, sm = cloud.summary, raw = JSON.parse(data[SAVE_KEY]), s = raw.save;
      const rows = g.team.stringValue ? g.team.stringValue.split(';') : [];
      if (s.digimon.length !== rows.length || [s.bits,s.clock,s.titles,s.champion,s.qualifiedYear].some(v => v !== null)) throw fail('BROKEN');
      s.bits = sm.bits;
      s.clock = num(g.clock);
      s.titles = (g.medals.arrayValue.values || []).map(v => v.stringValue);
      s.champion = g.champion.booleanValue;
      s.qualifiedYear = num(g.qualified) || null;
      s.digimon.forEach((d,i) => {
        const values = rows[i].slice(2).split(',').map(Number);
        if (d.eggs !== null || root.ChampCore.STAT_KEYS.some(k => d.stats[k] !== null)) throw fail('BROKEN');
        root.ChampCore.STAT_KEYS.forEach((k,j) => { d.stats[k] = values[j]; });
        d.eggs = values[6];
      });
      const restored = {...data, [SAVE_KEY]: JSON.stringify(raw)};
      // 세대를 다른 값으로 신고하거나 본문에 다른 능력치를 넣은 문서는 복원하지 않는다.
      const check = splitSave(restored);
      if (check.guard.team.stringValue !== g.team.stringValue || ['digimon','eggs','titles'].some(k => num(check.summary[k]) !== sm[k])) throw fail('BROKEN');
      return restored;
    } catch { throw fail('BROKEN'); }
  }

  /** data → {fmt, body}. 압축을 못 쓰는 브라우저는 JSON 그대로 */
  async function pack(data) {
    const text = JSON.stringify(data);
    if (typeof root.CompressionStream !== 'function') return {fmt: 'json', body: text};
    const stream = new root.Blob([text]).stream().pipeThrough(new root.CompressionStream('gzip'));
    return {fmt: 'gz64', body: toB64(new Uint8Array(await new root.Response(stream).arrayBuffer()))};
  }
  async function unpack(fmt, body) {
    let text = body;
    if (fmt === 'gz64') {
      if (typeof root.DecompressionStream !== 'function') throw fail('NO_DECOMPRESS');
      try {
        const stream = new root.Blob([fromB64(body)]).stream().pipeThrough(new root.DecompressionStream('gzip'));
        text = await new root.Response(stream).text();
      } catch { throw fail('BROKEN'); }
    } else if (fmt !== 'json') throw fail('BROKEN');
    let data;
    try { data = JSON.parse(text); } catch { throw fail('BROKEN'); }
    if (!data || typeof data[SAVE_KEY] !== 'string') throw fail('BROKEN');
    return data;
  }

  /**
   * 이 기기 기록과 계정 기록을 어떻게 맞출지.
   * @param {{local:string|null, sync:{updateTime?:string, hash?:string}|null, cloud:{updateTime:string, hash:string}|null}} o
   *   local: 이 기기 기록의 지문(쓸 만한 기록이 없으면 null), sync: 마지막으로 맞춘 기준, cloud: 계정 문서
   * @returns {'none'|'same'|'upload'|'download'|'conflict'}
   *   same: 내용이 같으니 기준만 맞춘다. conflict: 양쪽 다 마지막 기준 뒤에 바뀌었으니 플레이어가 고른다.
   */
  function decide({local, sync, cloud}) {
    if (!cloud) return local ? 'upload' : 'none';
    if (!local) return 'download';
    if (cloud.hash === local) return sync?.updateTime === cloud.updateTime ? 'none' : 'same';
    const cloudSame = !!sync?.updateTime && sync.updateTime === cloud.updateTime;
    const localSame = !!sync?.hash && sync.hash === local;
    if (cloudSame) return localSame ? 'none' : 'upload';
    if (localSame) return 'download';
    return 'conflict';
  }

  const int = (v) => ({integerValue: String(Math.max(0, Math.floor(Number(v) || 0)))});
  const num = (v) => Number(v?.integerValue ?? v?.doubleValue ?? 0);

  /**
   * @param {object} o
   * @param {{apiKey:string, projectId:string}|null} o.config
   * @param {Function} [o.fetch] @param {Storage} [o.storage] @param {Function} [o.now]
   */
  function create(o) {
    const cfg = o.config;
    if (!cfg || !cfg.apiKey || !cfg.projectId) return null;
    const fetchFn = o.fetch || root.fetch.bind(root);
    const storage = o.storage || (() => { try { return root.localStorage; } catch { return null; } })();
    const now = o.now || Date.now;
    const key = encodeURIComponent(cfg.apiKey);
    const idt = 'https://identitytoolkit.googleapis.com/v1/accounts';
    const docs = `projects/${cfg.projectId}/databases/(default)/documents`;
    const fsUrl = `https://firestore.googleapis.com/v1/${docs}`;
    let st = load();

    function load() {
      try { return JSON.parse(storage?.getItem(STORE) || 'null') || {}; } catch { return {}; }
    }
    function keep() {
      try { storage?.setItem(STORE, JSON.stringify(st)); } catch { /* 저장 공간이 막히면 이번 접속만 */ }
    }
    // 다른 탭에서 로그아웃하거나 계정을 바꾼 뒤 늦게 도착한 응답으로 이전 세션을 되살리지 않는다.
    function checkSession(uid) {
      if (!uid || st.uid !== uid || (storage && load().uid !== uid)) throw fail('SIGNED_OUT');
    }
    async function json(url, init) {
      let r;
      try { r = await fetchFn(url, init); } catch (e) { throw fail('NETWORK', {network: true, cause: e}); }
      const body = await r.json().catch(() => null);
      if (!r.ok) throw fail(body?.error?.message || body?.error?.status || `HTTP_${r.status}`, {status: r.status, state: body?.error?.status || ''});
      return body;
    }
    const post = (url, body, extra = {}) => json(url, {method: 'POST', headers: {'Content-Type': 'application/json', ...extra.headers}, body: JSON.stringify(body), keepalive: !!extra.keepalive});

    function setAuth(r, email, provider) {
      const uid = r.localId || r.user_id;
      st = {
        ...st,
        uid,
        email: r.email || email || st.email,
        provider: provider || st.provider || 'password',
        verified: provider === 'google.com' ? true : (st.uid === uid ? !!st.verified : false),
        idToken: r.idToken || r.id_token,
        refreshToken: r.refreshToken || r.refresh_token,
        exp: now() + Number(r.expiresIn || r.expires_in) * 1000,
        sync: st.sync?.uid === uid ? st.sync : {uid},
      };
      keep();
    }
    function clear() {
      st = {};
      keep();
    }
    function need(email, password) {
      if (!String(email || '').trim()) throw fail('MISSING_EMAIL');
      if (password !== undefined && !password) throw fail('MISSING_PASSWORD');
    }

    async function signUp(email, password) {
      need(email, password);
      const r = await post(`${idt}:signUp?key=${key}`, {email: email.trim(), password, returnSecureToken: true});
      setAuth(r, email.trim(), 'password');
      await sendVerification();
      return user();
    }
    async function signIn(email, password) {
      need(email, password);
      const r = await post(`${idt}:signInWithPassword?key=${key}`, {email: email.trim(), password, returnSecureToken: true});
      setAuth(r, email.trim(), 'password');
      await checkVerified();
      return user();
    }
    // 메일 링크를 마친 뒤 돌아올 게임 주소(승인된 도메인일 때만 Firebase가 받아 준다). 테스트·로컬 파일에서는 붙이지 않는다
    const continueUrl = () => (/^https:/.test(root.location?.protocol || '') ? `${root.location.origin}${root.location.pathname}` : undefined);
    // 로그인 세션과 분리해 같은 기기의 새로고침·재로그인에도 첫 발송부터 1분을 센다.
    let lastMail;
    async function sendVerification() {
      const uid = st.uid;
      const t = await token();
      checkSession(uid);
      const mailKey = `${STORE}:verification:${uid}`;
      let sent = lastMail?.uid === uid ? lastMail.time : undefined;
      try {
        const stored = storage?.getItem(mailKey);
        if (stored != null) sent = Math.max(sent ?? 0, Number(stored));
      } catch { /* 저장소가 막히면 현재 창의 발송 시각만 사용 */ }
      const elapsed = now() - sent;
      if (elapsed >= 0 && elapsed < MIN) throw fail('RESEND_WAIT', {seconds: Math.ceil((MIN - elapsed) / 1000)});
      await post(`${idt}:sendOobCode?key=${key}`, {requestType: 'VERIFY_EMAIL', idToken: t, continueUrl: continueUrl()});
      lastMail = {uid, time: now()};
      try { storage?.setItem(mailKey, String(lastMail.time)); } catch { /* 현재 창에서만 제한 */ }
      checkSession(uid);
    }
    // ---------- 메일 링크 처리 (2026-12-21, '이메일 인증 만료' 제보) ----------
    // Firebase 메일 템플릿의 작업 URL을 게임 주소로 바꾸면 링크가 ?mode=…&oobCode=…로 게임에 돌아온다.
    // 링크를 여는 것만으로 처리하지 않고 사용자가 단추를 눌러야 처리한다: 메일 보안 검사기가 링크를 먼저 열어 한 번뿐인 코드를 써 버리는 일을 막는다.
    // Firebase checkActionCode와 같은 조회. 새 비밀번호 없이 종류와 대상만 확인하고 코드는 쓰지 않는다.
    async function inspectCode(oobCode, type) {
      if (!oobCode) throw fail('INVALID_OOB_CODE');
      const uid = st.uid;
      const r = await post(`${idt}:resetPassword?key=${key}`, {oobCode});
      if (!r?.email || r.requestType !== type) throw fail('LINK_TYPE');
      if (uid !== st.uid || (storage && load().uid !== uid)) throw fail('SIGNED_OUT');
      if (uid && st.email?.toLowerCase() !== r.email.toLowerCase()) throw fail('LINK_ACCOUNT');
      return {email: r.email};
    }
    async function applyEmailCode(oobCode) {
      const {email} = await inspectCode(oobCode, 'VERIFY_EMAIL');
      const r = await post(`${idt}:update?key=${key}`, {oobCode});
      if (r.emailVerified === false || (r.email && r.email.toLowerCase() !== email.toLowerCase())) throw fail('INVALID_OOB_CODE');
      return {email, verified: true};
    }
    const checkResetCode = oobCode => inspectCode(oobCode, 'PASSWORD_RESET');
    async function confirmReset(oobCode, newPassword) {
      if (!newPassword) throw fail('MISSING_PASSWORD');
      const uid = st.uid;
      await checkResetCode(oobCode);
      await post(`${idt}:resetPassword?key=${key}`, {oobCode, newPassword});
      if (uid) checkSession(uid);
    }
    // 자동 확인과 수동 확인이 겹쳐도 같은 계정의 요청 한 건만 사용한다.
    let pending;
    function checkVerified() {
      const uid = st.uid;
      if (pending && pending.uid === uid) return pending.promise;
      const promise = lookupVerified(uid).finally(() => { if (pending?.promise === promise) pending = null; });
      pending = {uid, promise};
      return promise;
    }
    async function lookupVerified(uid) {
      if (!st.uid) throw fail('SIGNED_OUT');
      if (st.provider === 'google.com') return true;
      const t = await token();
      const r = await post(`${idt}:lookup?key=${key}`, {idToken: t});
      checkSession(uid);
      const account = r?.users?.[0];
      if (account?.localId !== uid) throw fail('SIGNED_OUT');
      const ok = account.emailVerified === true;
      if (ok && !st.verified) {
        // 갱신에 실패하면 미인증으로 남겨 다음 확인 때 재시도한다.
        st = {...st, exp: 0};
        await token();
        checkSession(uid);
        st = {...st, verified: true};
        keep();
      } else if (!ok && st.verified) {
        st = {...st, verified: false};
        keep();
      }
      return ok;
    }
    /** 구글 단추가 준 ID 토큰(credential)으로 로그인. 처음이면 계정이 새로 만들어진다 */
    async function googleLogin(googleIdToken, requestUri = root.location?.origin || 'http://localhost', autoCreate = true) {
      if (!googleIdToken) throw fail('INVALID_IDP_RESPONSE');
      const r = await post(`${idt}:signInWithIdp?key=${key}`, {
        postBody: `id_token=${encodeURIComponent(googleIdToken)}&providerId=google.com`,
        requestUri, autoCreate,
        returnSecureToken: true,
      });
      if (r.needConfirmation || !r.idToken) throw fail('NEED_CONFIRMATION');
      return r;
    }
    async function signInWithGoogle(googleIdToken, requestUri) {
      const r = await googleLogin(googleIdToken, requestUri);
      setAuth(r, r.email, 'google.com');
      return user();
    }
    async function resetPassword(email) {
      need(email);
      await post(`${idt}:sendOobCode?key=${key}`, {requestType: 'PASSWORD_RESET', email: email.trim(), continueUrl: continueUrl()});
    }
    function signOut() { clear(); }

    /** 유효한 ID 토큰. 창을 닫는 중(quick)이면 갱신 요청 없이 남은 토큰만 쓴다 */
    async function token(quick = false) {
      const uid = st.uid;
      checkSession(uid);
      if (st.idToken && st.exp > now() + MIN) return st.idToken;
      if (quick) throw fail('TOKEN_STALE');
      try {
        const r = await json(`https://securetoken.googleapis.com/v1/token?key=${key}`, {
          method: 'POST',
          headers: {'Content-Type': 'application/x-www-form-urlencoded'},
          body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(st.refreshToken || '')}`,
        });
        checkSession(uid);
        if (r.user_id !== uid) throw fail('SIGNED_OUT');
        setAuth(r);
        return st.idToken;
      } catch (e) {
        if (e.status === 400) { checkSession(uid); clear(); throw fail('SIGNED_OUT'); } // 비밀번호 변경·탈퇴 등으로 토큰이 끊김
        throw e;
      }
    }
    const docName = () => `${docs}/saves/${st.uid}`;
    const auth = (t) => ({Authorization: `Bearer ${t}`});

    /** 계정 문서 (없으면 null). 기록 본문은 cloudData()로 푼다 */
    async function pull() {
      if (st.uid && !st.verified && st.provider !== 'google.com') throw fail('NOT_VERIFIED');
      const t = await token();
      let r;
      try {
        r = await json(`${fsUrl}/saves/${encodeURIComponent(st.uid)}`, {headers: auth(t)});
      } catch (e) {
        if (e.status === 404) return null;
        throw e;
      }
      checkSession(st.uid);
      const f = r.fields || {};
      const sm = f.summary?.mapValue?.fields || {};
      return {
        updateTime: r.updateTime,
        rev: num(f.rev),
        hash: f.hash?.stringValue || '',
        fmt: f.fmt?.stringValue || '',
        body: f.data?.stringValue || '',
        guard: f.guard?.mapValue?.fields,
        savedAt: f.savedAt?.timestampValue || r.updateTime,
        summary: {digimon: num(sm.digimon), eggs: num(sm.eggs), bits: num(sm.bits), titles: num(sm.titles), exportedAt: f.savedAt?.timestampValue || r.updateTime},
      };
    }
    async function cloudData(cloud) {
      // 옛 문서는 읽기만 지원한다. 다음 저장부터 보호 필드 없이 쓰는 요청은 서버가 거절한다.
      const guarded = cloud.fmt === 'g1' || cloud.fmt === 'j1';
      if (guarded !== !!cloud.guard) throw fail('BROKEN');
      const fmt = guarded ? (cloud.fmt === 'g1' ? 'gz64' : 'json') : cloud.fmt;
      const body = await unpack(fmt, cloud.body);
      const data = guarded ? restoreProgress(body, cloud) : body;
      // 지문은 전송·저장 오류 확인용이다. 계정 권한은 Firestore 규칙이 검사한다.
      if (fingerprint(data) !== cloud.hash) throw fail('BROKEN');
      return data;
    }

    /** 이 기기 기록(data)과 계정 문서를 비교해 할 일을 정한다 */
    async function check(data) {
      const cloud = await pull();
      return {action: decide({local: fingerprint(data), sync: st.sync, cloud}), cloud};
    }
    /** 계정 문서를 새 기준으로 삼는다 (불러온 뒤, 같은 내용 확인 뒤, 충돌에서 이 기기를 고른 뒤) */
    function markSynced(cloud) {
      checkSession(st.uid);
      st = {...st, sync: {uid: st.uid, updateTime: cloud?.updateTime, rev: cloud?.rev || 0, hash: cloud?.hash, at: now()}};
      keep();
    }
    /** 마지막 기준 뒤에 이 기기 기록이 바뀌었는가 */
    const dirty = (data) => { const h = fingerprint(data); return !!h && h !== st.sync?.hash; };

    /**
     * 올리기. 마지막 기준(updateTime)을 전제 조건으로 붙인다.
     * @returns {Promise<{ok:true}|{ok:false, conflict?:true, retry?:true}>}
     */
    async function push(data, _summary, {keepalive = false} = {}) {
      if (st.uid && !st.verified && st.provider !== 'google.com') throw fail('NOT_VERIFIED');
      const hash = fingerprint(data);
      if (!hash) throw fail('BROKEN');
      const t = await token(keepalive);
      const uid = st.uid;
      const split = splitSave(data);
      if (!st.sync?.updateTime && num(split.summary.bits) > 5000000 + 2000000 * num(split.summary.titles)) throw fail('IMPORT_LIMIT');
      const p = await pack(split.body);
      checkSession(uid);
      if (p.body.length > MAX_CHARS) throw fail('TOO_BIG');
      const rev = (st.sync?.updateTime ? st.sync.rev || 0 : 0) + 1;
      const fields = {
        data: {stringValue: p.body},
        fmt: {stringValue: p.fmt === 'gz64' ? 'g1' : 'j1'},
        guard: {mapValue: {fields: split.guard}},
        rev: int(rev),
        hash: {stringValue: hash},
        bytes: int(p.body.length),
        summary: {mapValue: {fields: split.summary}},
      };
      const currentDocument = st.sync?.updateTime ? {updateTime: st.sync.updateTime} : {exists: false};
      let r;
      try {
        r = await post(`${fsUrl}:commit`, {writes: [{
          update: {name: docName(), fields},
          updateTransforms: [{fieldPath: 'savedAt', setToServerValue: 'REQUEST_TIME'}],
          currentDocument,
        }]}, {headers: auth(t), keepalive: keepalive && p.body.length + split.guard.team.stringValue.length + 2400 < KEEPALIVE_MAX});
      } catch (e) {
        // 전제 조건 실패 = 그 사이 다른 기기가 올렸다(또는 처음인데 이미 문서가 있다)
        if (e.state === 'FAILED_PRECONDITION' || e.state === 'ALREADY_EXISTS' || e.state === 'NOT_FOUND' || e.status === 409) return {ok: false, conflict: true};
        if (e.state === 'PERMISSION_DENIED') {
          if (st.sync?.updateTime && now() - st.sync.at < 20000) return {ok: false, retry: true};
          throw fail('SAVE_DENIED');
        }
        throw e;
      }
      checkSession(uid);
      const updateTime = r?.writeResults?.[0]?.updateTime || r?.commitTime;
      st = {...st, sync: {uid: st.uid, updateTime, rev, hash, at: now()}};
      keep();
      return {ok: true};
    }

    // 탈퇴용 인증은 기존 세션을 바꾸지 않는다. 잘못 고른 구글 계정을 새로 만들거나 지우지 않는다.
    async function deleteAccount(password, googleCredential) {
      const {uid, email, provider} = st;
      if (!uid) throw fail('SIGNED_OUT');
      const google = provider === 'google.com';
      if (!google && !password) throw fail('MISSING_PASSWORD');
      const fresh = google
        ? await googleLogin(googleCredential, undefined, false)
        : await post(`${idt}:signInWithPassword?key=${key}`, {email, password, returnSecureToken: true});
      if (!fresh.idToken || fresh.localId !== uid || st.uid !== uid) throw fail('WRONG_ACCOUNT');
      const t = fresh.idToken;
      const info = await post(`${idt}:lookup?key=${key}`, {idToken: t});
      const account = info?.users?.[0];
      if (account?.localId !== uid || st.uid !== uid) throw fail('WRONG_ACCOUNT');
      checkSession(uid);
      // 인증 전 이메일 계정은 계정 기록이 없고 규칙상 지울 수도 없다
      if (account.emailVerified || google) {
        try {
          await json(`${fsUrl}/saves/${encodeURIComponent(uid)}`, {method: 'DELETE', headers: auth(t)});
        } catch (e) {
          if (e.status === 403) throw fail('CREDENTIAL_TOO_OLD_LOGIN_AGAIN');
          if (e.status !== 404) throw e;
        }
      }
      await post(`${idt}:delete?key=${key}`, {idToken: t});
      if (st.uid === uid && (!storage || load().uid === uid)) clear();
    }

    function user() { return st.uid ? {uid: st.uid, email: st.email, provider: st.provider || 'password', verified: st.provider === 'google.com' || !!st.verified} : null; }

    return {
      signUp, signIn, signInWithGoogle, signOut, resetPassword, deleteAccount, sendVerification, checkVerified, applyEmailCode, checkResetCode, confirmReset,
      pull, check, cloudData, push, markSynced, dirty, token,
      get user() { return user(); },
      get sync() { return st.sync || null; },
    };
  }

  root.CloudSave = {create, decide, fingerprint, pack, unpack, message, STORE, MAX_CHARS};
})(typeof window !== 'undefined' ? window : globalThis);
