'use strict';
// 계정 저장 화면 (웹판 기능, 형규 결정 2026-12-19). 규칙·통신은 cloud-save.js, 기록 형식은 save-backup.js.
// 구글 로그인: window.GOOGLE_CLIENT_ID가 있으면 Google Identity Services 단추를 이메일 칸 위에 띄운다(스크립트는 창을 열 때 불러옴).
//   카카오톡 등 앱 안 브라우저는 구글이 로그인을 막으므로 단추 대신 다른 브라우저로 열라는 안내를 보인다.
// 타이틀 메뉴에 '계정 저장' 단추와 창을 스스로 만들어 붙인다(index.html 마크업·style.css는 건드리지 않음, 모바일 화면 작업과 겹치지 않게).
// game.js에는 window.ChampSaveHooks(저장·기록 교체 준비·타이틀 상태)만 열어 두었다.
// 흐름
// - 로그인이 먼저다(형규 지정 2026-12-19): 로그인(이메일 계정은 메일 인증까지)을 마치기 전에는 이어하기·처음부터 메뉴를 숨기고 이 창만 보인다.
//   로그인 서버에 닿지 못하거나 무료 사용량이 다 찼을 때만 '로그인 없이 이 기기에서 하기'를 보여 게임을 막지 않는다.
// - 로그인하면 이 기기 기록과 계정 기록을 비교한다(CloudSave.decide).
//   올리기·같음은 조용히, 내려받기는 타이틀에서만 바로 바꾸고 다시 연다, 충돌은 두 기록 요약을 보여 주고 고르게 한다(고르지 않은 쪽은 백업 파일로 받음).
// - 로그인해 있으면 15분마다, 창을 숨길·닫을 때(1분 간격 이상), '지금 저장'을 누를 때 바뀐 기록만 올린다(무료 쓰기 한도를 접속자 수와 나눠 씀).
(function (root) {
  const doc = root.document;
  const AUTO_MIN = 15;
  const HIDE_GAP_MIN = 1;
  const MIN = 60 * 1000;
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]);
  const CSS = `
.title-account .account-text,.title-account .account-note{overflow-wrap:anywhere}
.title-account .tbtn-row{flex-wrap:wrap}
.title-account .account-note+.tbtn-row{margin-top:10px}
@media(max-width:820px),(max-height:520px){
  .title-screen:has(.title-account:not([hidden])){grid-template-columns:minmax(0,1fr)!important;align-content:safe center!important;overflow:auto}
  .title-screen:has(.title-account:not([hidden])) .title-art{display:none}
  .title-side:has(.title-account:not([hidden])){min-width:0;gap:6px}
  .title-side:has(.title-account:not([hidden])) .title-kicker{letter-spacing:.18em;font-size:9px}
  .title-side:has(.title-account:not([hidden])) .title-logo{max-height:14vh}
  .title-account .account-text{font-size:14px;line-height:1.4;padding:8px}
  .title-account .account-form label,.title-account .account-body{min-width:0}
}
@media(max-height:520px){
  .title-side:has(.title-account:not([hidden])) :is(.title-logo,.title-kicker,.title-pill){display:none}
}
.title-account .account-form{display:flex;flex-direction:column;gap:6px;margin:6px 0}
.title-account .account-form label{display:flex;flex-direction:column;gap:2px;font-size:13px;text-align:left}
.title-account .account-form input{font:inherit;font-size:16px;padding:6px 8px;border-radius:6px;border:1px solid #6b7aa8;background:#fff;color:#14204a;width:100%;box-sizing:border-box}
.title-account .account-note,.title-account .account-or{background:none;border:0;border-radius:0;padding:0!important;font-weight:400;font-size:12px;line-height:1.5;opacity:.85;margin:6px 0 0}
.title-account .account-pick{display:flex;flex-direction:column;gap:6px;margin:6px 0}
.title-account .account-pick .tbtn{white-space:normal;height:auto;min-height:36px;line-height:1.3}
.title-account .quiet{margin-top:4px}
.title-account .account-google{display:flex;justify-content:center;min-height:44px;margin:6px 0 2px}
.title-account .account-or{margin:4px 0 0}
.title-account.floating{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:1000;max-width:min(92vw,420px);max-height:90vh;overflow:auto;background:#1b2a5c;color:#fff;padding:14px;border-radius:10px;box-shadow:0 6px 24px rgba(0,0,0,.5)}`;

  const GIS_SRC = 'https://accounts.google.com/gsi/client';
  let gisPromise = null;
  /** 구글 로그인 스크립트를 한 번만 불러온다 */
  function loadGis() {
    if (root.google?.accounts?.id) return Promise.resolve(root.google.accounts.id);
    gisPromise ??= new Promise((resolve, reject) => {
      const s = doc.createElement('script');
      s.src = GIS_SRC;
      s.async = true;
      s.onload = () => (root.google?.accounts?.id ? resolve(root.google.accounts.id) : reject(new Error('gis')));
      s.onerror = () => { gisPromise = null; reject(new Error('gis')); };
      doc.head.append(s);
    });
    return gisPromise;
  }
  // 구글은 앱 안 브라우저(웹뷰)에서 로그인을 막는다(disallowed_useragent)
  const inAppBrowser = () => /KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV|Line\/|; wv\)/i.test(root.navigator?.userAgent || '');

  function el(html) {
    const t = doc.createElement('template');
    t.innerHTML = html.trim();
    return t.content.firstElementChild;
  }

  function start() {
    const CS = root.CloudSave, B = root.SaveBackup, H = root.ChampSaveHooks;
    const client = CS?.create({config: root.ONLINE_CONFIG});
    const menu = doc.getElementById('title-menu');
    if (!client || !B || !H || !menu) return null;

    doc.head.append(Object.assign(doc.createElement('style'), {textContent: CSS}));
    const btn = el('<button class="tbtn small navy" id="title-account" type="button"><span class="ico">☁</span>계정 저장</button>');
    menu.append(btn);
    const panel = el('<div class="title-confirm title-account" id="title-account-panel" hidden><p class="account-text" aria-live="polite"></p><div class="account-body"></div><button class="tbtn small navy" type="button" data-close>돌아가기</button></div>');
    (doc.getElementById('title-backup-panel') || menu).after(panel);
    const text = panel.querySelector('.account-text'), body = panel.querySelector('.account-body');

    let mode = 'out', busy = false, conflict = null, checked = false, lastPush = 0, gisReady = false;
    let skipped = false, serviceDown = false; // 로그인 없이 하기를 골랐는지, 로그인 서버 문제를 겪었는지
    // 메일 링크로 들어온 경우(?mode=verifyEmail|resetPassword&oobCode=…, 메일 템플릿 작업 URL을 게임 주소로 바꿨을 때). 주소창에서는 바로 지운다
    const linkAction = (() => {
      try {
        const q = new URLSearchParams(root.location?.search || '');
        const m = q.get('mode'), code = q.get('oobCode');
        if (!m || !code) return null;
        root.history?.replaceState?.(null, '', `${root.location.pathname}${root.location.hash || ''}`);
        return {mode: m, code, email: '', step: 'ask'};
      } catch { return null; }
    })();
    let verifySince = 0;
    const ready = () => !!client.user?.verified;
    const locked = () => !ready() && !skipped;
    const clientId = root.GOOGLE_CLIENT_ID;
    // 이전 탭에서 로그아웃·계정 전환 뒤 저장하거나 기존 토큰을 되살리지 않게 한다.
    let leaving = false;
    let saveNotice = '';
    const rejected = e => ['INVALID_PROGRESS', 'IMPORT_LIMIT', 'SAVE_DENIED'].includes(e?.code);
    function bindSlot() {
      const uid = client.user?.uid;
      return B.bindAccount(uid, () => (client.sync?.uid === uid && !!client.sync.updateTime) ||
        root.confirm('이 기기에 계정 연결 전의 육성 기록이 있습니다. 본인 기록이라면 확인을 눌러 현재 계정에 연결하세요. 취소하면 기존 기록을 보존하고 이 계정은 별도로 시작합니다.'));
    }
    function reloadSlot() {
      leaving = true;
      checked = false;
      H.beginReplace();
      root.location.reload();
    }
    root.addEventListener('storage', (e) => {
      if (e.key !== CS.STORE && e.key !== null) return;
      let next;
      try { next = JSON.parse(e.newValue || 'null'); } catch { next = null; }
      if (next?.uid !== client.user?.uid || !!next?.verified !== ready()) reloadSlot();
    });

    // ---------- 구글 단추 ----------
    function mountGoogle(state = 'login') {
      const box = body.querySelector('.account-google');
      if (!box) return;
      if (inAppBrowser()) {
        box.outerHTML = '<p class="account-note">이 앱 안에서는 구글 로그인이 안 돼요. 크롬·삼성 인터넷 같은 브라우저로 열거나 이메일로 로그인해 주세요.</p>';
        return;
      }
      loadGis().then((gid) => {
        if (!gisReady) {
          gid.initialize({client_id: clientId, callback: onGoogle, ux_mode: 'popup', auto_select: false, cancel_on_tap_outside: true});
          gisReady = true;
        }
        if (box.isConnected) gid.renderButton(box, {state, type: 'standard', theme: 'outline', size: 'large', text: 'continue_with', shape: 'rectangular', locale: 'ko', width: 260});
      }).catch(() => {
        if (box.isConnected) box.outerHTML = '<p class="account-note">구글 로그인을 불러오지 못했습니다. 이메일로 로그인하거나 잠시 뒤 다시 열어 주세요.</p>';
      });
    }
    function onGoogle(resp) {
      if (resp?.state === 'delete') {
        if (mode === 'delete' && !panel.hidden && client.user?.provider === 'google.com') {
          run(() => removeAccount('', resp.credential));
        }
        return;
      }
      if (mode !== 'out' || panel.hidden) return;
      run(async () => {
        await client.signInWithGoogle(resp?.credential);
        await afterLogin('구글로 로그인했습니다. 기록을 맞추는 중…');
      });
    }
    /** 로그인(인증까지)을 마친 뒤: 기록을 맞추고, 고를 일이 없으면 창을 닫아 타이틀 메뉴를 보인다 */
    async function afterLogin(msg) {
      if (!bindSlot()) { reloadSlot(); return; }
      show('in', msg);
      await runCheck();
      if (mode === 'in' && !conflict && H.titleOpen) close();
    }

    // ---------- 기록 ----------
    /** 이 기기 기록 data. 처음 열었고(저장 없음) 아직 시작하지 않았으면 쓸 만한 기록이 없는 것으로 본다 */
    function localData() {
      if (leaving || !ready() || !B.bindAccount(client.user.uid) || (!H.hadSave && H.titleOpen)) return null;
      if (H.persist() === false) return null;
      return B.snapshot()?.data || null;
    }
    const asBackup = (data) => ({format: B.FORMAT, version: 1, exportedAt: new Date().toISOString(), data});
    const summaryOf = (data) => B.parse(JSON.stringify(asBackup(data))).summary;
    const pad = (n) => String(n).padStart(2, '0');
    const when = (ms) => { const d = new Date(ms); return `${d.getMonth() + 1}월 ${d.getDate()}일 ${pad(d.getHours())}:${pad(d.getMinutes())}`; };

    async function applyCloud(cloud, data) {
      const backup = asBackup(data || await client.cloudData(cloud));
      const r = B.parse(JSON.stringify(backup));
      if (!r.ok) throw Object.assign(new Error('BROKEN'), {code: 'BROKEN'});
      if (leaving || !B.bindAccount(client.user?.uid)) return;
      B.apply(backup);
      client.markSynced(cloud);
      reloadSlot();
    }

    async function upload({keepalive = false, quiet = false} = {}) {
      const data = localData();
      if (!data) return false;
      const r = await client.push(data, summaryOf(data), {keepalive});
      lastPush = Date.now();
      if (r.ok) {
        saveNotice = '';
        if (!quiet) show('in', '계정에 저장했습니다.');
        else if (mode === 'in' && !panel.hidden) show('in');
        return true;
      }
      if (r.conflict) { await runCheck(); return false; }
      if (!quiet) show('in', '방금 저장해서 잠시 뒤에 다시 저장할 수 있어요.');
      return false;
    }

    /** 이 기기와 계정을 비교해 맞춘다 */
    async function runCheck({auto = false} = {}) {
      const data = localData();
      const {action, cloud} = await client.check(data);
      if (leaving) return;
      checked = true;
      if (action === 'none' || action === 'same') {
        if (action === 'same') client.markSynced(cloud);
        if (!auto) show('in', '계정 기록과 이 기기 기록이 같습니다.');
        return;
      }
      if (action === 'upload') {
        await client.push(data, summaryOf(data)).then((r) => {
          lastPush = Date.now();
          if (r.conflict) return runCheck({auto});
          if (r.ok) saveNotice = '';
          if (!auto) show('in', r.ok ? '이 기기 기록을 계정에 저장했습니다.' : '잠시 뒤에 다시 저장할 수 있어요.');
        });
        return;
      }
      if (action === 'download') {
        if (!H.titleOpen) { // 이미 게임을 시작했으면 마음대로 바꾸지 않고 고르게 한다
          conflict = {cloud, local: data};
          open('conflict');
          return;
        }
        show('in', '계정 기록을 불러오는 중…');
        await applyCloud(cloud);
        return;
      }
      conflict = {cloud, local: data};
      open('conflict');
    }

    // ---------- 화면 ----------
    // 타이틀이 닫힌 뒤(게임 중)에 고를 일이 생기면 창을 화면 가운데에 띄운다
    function open(m) {
      const floating = !H.titleOpen;
      panel.classList.toggle('floating', floating);
      if (floating) doc.body.append(panel);
      else { menu.hidden = true; (doc.getElementById('title-backup-panel') || menu).after(panel); }
      panel.hidden = false;
      show(m);
    }
    function close() {
      if (locked() || (conflict && !panel.classList.contains('floating'))) return; // 로그인 전·고르기 전에는 닫지 않는다
      panel.hidden = true;
      if (panel.classList.contains('floating')) return;
      menu.hidden = false;
      btn.focus();
    }
    function show(m, msg) {
      const previous = mode;
      mode = m;
      const u = client.user;
      if (!u && m !== 'out' && m !== 'link') mode = 'out';
      if (u && !u.verified && mode !== 'verify' && mode !== 'link') mode = 'verify';
      if (mode === 'verify' && previous !== 'verify') verifySince = Date.now();
      if (mode === 'conflict' && !conflict) mode = 'in';
      panel.querySelector('[data-close]').hidden = locked() || mode === 'conflict' || mode === 'link';
      if (mode === 'out') {
        text.textContent = msg || '로그인하고 시작해 주세요. 육성 기록이 계정에 저장되어 다른 기기에서도 이어서 할 수 있어요.';
        body.innerHTML = `${clientId ? '<div class="account-google"></div><p class="account-or">또는 이메일로</p>' : ''}<form class="account-form" novalidate>
<label>이메일<input type="email" name="email" autocomplete="username" inputmode="email" required></label>
<label>비밀번호 (6자 이상)<input type="password" name="password" autocomplete="current-password" minlength="6" required></label>
<div class="tbtn-row"><button class="tbtn small blue" type="submit" data-act="signin">로그인</button><button class="tbtn small navy" type="button" data-act="signup">회원가입</button></div>
<button type="button" class="quiet" data-act="reset">비밀번호를 잊었어요</button>
<p class="account-note">이메일로 가입하면 인증 메일이 갑니다. 메일의 링크를 눌러야 가입이 끝나요. 이메일은 로그인과 비밀번호 찾기에만 씁니다. 육성 기록은 Google Firebase에 저장되고, 계정을 삭제하면 함께 지워집니다.</p>
</form>${serviceDown && !skipped ? '<button type="button" class="quiet" data-act="skip">로그인 없이 이 기기에서 하기</button>' : ''}`;
        if (clientId) mountGoogle();
      } else if (mode === 'link') {
        const a = linkAction;
        if (a.step === 'error') {
          text.textContent = msg;
          body.innerHTML = '';
        } else if (a.mode === 'verifyEmail') {
          text.textContent = msg || '이메일 인증을 마치려면 아래 단추를 눌러 주세요.';
          body.innerHTML = `<div class="tbtn-row"><button class="tbtn small blue" type="button" data-act="link-verify">이메일 인증 완료하기</button></div>
<p class="account-note">메일 프로그램이 링크를 미리 열어 보는 경우가 있어, 단추를 눌러야 인증을 처리합니다.</p>`;
        } else if (a.mode === 'resetPassword' && a.step === 'form') {
          text.textContent = msg || `${a.email} 계정의 새 비밀번호를 정해 주세요.`;
          body.innerHTML = `<form class="account-form" novalidate>
<label>새 비밀번호 (6자 이상)<input type="password" name="password" autocomplete="new-password" minlength="6" required></label>
<div class="tbtn-row"><button class="tbtn small blue" type="submit" data-act="link-reset">비밀번호 바꾸기</button></div></form>`;
        } else {
          text.textContent = msg || '메일 링크를 확인하는 중…';
          body.innerHTML = '';
        }
        body.insertAdjacentHTML('beforeend', '<button type="button" class="quiet" data-act="resume">게임으로 돌아가기</button>');
      } else if (mode === 'verify') {
        text.textContent = msg || `${u.email}로 받은 최신 인증 메일의 링크를 눌러 주세요.`;
        body.innerHTML = `<p class="account-note">‘만료’나 ‘이미 사용’이 떠도 게임으로 돌아오세요. 돌아올 때와 20초마다(15분간) 확인해요. 바로 확인하려면 ‘인증했어요’를 누르세요.</p>
<p class="account-note">메일이 없으면 스팸함을 확인하고 1분 뒤 다시 보내세요. 403 오류는 링크 없이 오류 문구만 운영자에게 알려 주세요. 인증 전에는 계정에 저장되지 않아요.</p>
<div class="tbtn-row"><button class="tbtn small blue" type="button" data-act="verified">인증했어요</button><button class="tbtn small navy" type="button" data-act="resend">메일 다시 보내기</button></div>
<button type="button" class="quiet" data-act="signout">다른 계정으로 로그인</button>`;
      } else if (mode === 'in') {
        const s = client.sync;
        text.textContent = msg || saveNotice || `${u.email}${u.provider === 'google.com' ? '(구글)' : ''}로 로그인했습니다.`;
        body.innerHTML = `<p class="account-note">${s?.at ? `마지막으로 맞춘 때: ${esc(when(s.at))}` : '아직 계정에 저장하지 않았습니다.'}<br>로그인해 있으면 15분마다, 창을 닫을 때 자동으로 저장합니다.</p>
<div class="tbtn-row"><button class="tbtn small blue" type="button" data-act="save">지금 저장</button><button class="tbtn small navy" type="button" data-act="check">계정 기록 확인</button></div>
<div class="tbtn-row"><button class="tbtn small navy" type="button" data-act="signout">로그아웃</button><button class="tbtn small red" type="button" data-act="delete">계정 삭제</button></div>`;
      } else if (mode === 'conflict') {
        const loc = conflict?.local ? summaryOf(conflict.local) : null;
        text.textContent = msg || '이 기기와 계정에 서로 다른 기록이 있어요. 어느 쪽으로 이어서 할까요?';
        body.innerHTML = `<div class="account-pick">
${loc ? `<button class="tbtn small blue" type="button" data-act="keep-local">이 기기 기록: ${esc(B.describe({...loc, exportedAt: ''}))}</button>` : ''}
<button class="tbtn small yellow" type="button" data-act="keep-cloud">계정 기록: ${esc(B.describe(conflict.cloud.summary))}</button>
</div><p class="account-note">고르지 않은 기록은 백업 파일로 내려받아 둡니다.</p>`;
      } else if (mode === 'delete') {
        const google = u.provider === 'google.com';
        text.textContent = msg || `계정과 서버에 저장된 육성 기록을 삭제하면 되돌릴 수 없습니다. ${google ? '삭제하려면 같은 구글 계정으로 다시 인증해 주세요.' : '비밀번호를 한 번 더 넣어 주세요.'}`;
        body.innerHTML = `<p class="account-note">필요한 육성 기록은 탈퇴 전에 파일로 백업해 주세요.</p>
<form class="account-form" novalidate>
${google ? '<div class="account-google"></div>' : '<label>비밀번호<input type="password" name="password" autocomplete="current-password" required></label>'}
<div class="tbtn-row">${google ? '' : '<button class="tbtn small red" type="submit" data-act="delete-yes">계정 삭제</button>'}<button class="tbtn small navy" type="button" data-act="back">취소</button></div>
</form>`;
        if (google) mountGoogle('delete');
      }
      btn.innerHTML = `<span class="ico">☁</span>${client.user ? '계정 저장 · 로그인됨' : '계정 저장'}`;
      for (const b of panel.querySelectorAll('button')) b.disabled = busy;
    }

    async function run(fn) {
      if (busy) return;
      busy = true;
      for (const b of panel.querySelectorAll('button')) b.disabled = true;
      try {
        await fn();
      } catch (e) {
        busy = false;
        if (e?.network || e?.status === 429 || e?.state === 'RESOURCE_EXHAUSTED' || /OPERATION_NOT_ALLOWED|EXHAUSTED/.test(String(e?.code))) serviceDown = true;
        if (e.code === 'SIGNED_OUT') { reloadSlot(); return; }
        if (mode === 'link') {
          const expired = ['INVALID_OOB_CODE', 'EXPIRED_OOB_CODE'].includes(e.code);
          if (expired || ['LINK_TYPE', 'LINK_ACCOUNT'].includes(e.code)) linkAction.step = 'error';
          if (linkAction.mode === 'resetPassword' && linkAction.step === 'ask') {
            linkAction.step = 'error';
            show('link', `${CS.message(e)} 연결을 확인하고 메일의 링크를 다시 열어 주세요.`);
            return;
          }
          show('link', expired && linkAction.mode === 'resetPassword'
            ? '비밀번호 재설정 링크가 만료됐거나 이미 쓰였어요. 로그인 화면에서 새 메일을 받아 주세요.' : CS.message(e));
        } else show(client.user ? (mode === 'out' ? 'in' : mode) : 'out', CS.message(e));
        return;
      }
      busy = false;
      for (const b of panel.querySelectorAll('button')) b.disabled = false;
    }

    const form = () => body.querySelector('form');
    const field = (name) => form()?.elements[name]?.value ?? '';
    async function removeAccount(password, credential) {
      if (mode !== 'delete' || !client.user) return;
      if (!root.confirm('현재 계정과 서버의 육성 기록을 영구 삭제할까요?')) return;
      await client.deleteAccount(password, credential);
      reloadSlot();
    }
    const actions = {
      resume: reloadSlot,
      signin: () => run(async () => {
        const u = await client.signIn(field('email'), field('password'));
        if (!u.verified) { show('verify'); return; }
        await afterLogin('로그인했습니다. 기록을 맞추는 중…');
      }),
      signup: () => run(async () => { await client.signUp(field('email'), field('password')); show('verify'); }),
      verified: () => run(async () => {
        if (!(await client.checkVerified())) { show('verify', '아직 인증이 확인되지 않았어요. 가장 최근 메일의 링크를 누른 뒤 게임으로 돌아와 주세요.'); return; }
        await afterLogin('인증을 마쳤습니다. 기록을 맞추는 중…');
      }),
      resend: () => run(async () => {
        // 이미 인증했는데 다시 보내 앞 메일 링크를 헷갈리게 하지 않도록 먼저 확인한다
        if (await client.checkVerified()) { await afterLogin('이미 인증된 계정입니다. 기록을 맞추는 중…'); return; }
        await client.sendVerification();
        verifySince = Date.now();
        show('verify', '인증 메일을 다시 보냈어요. 가장 최근 메일의 링크를 누른 뒤 게임으로 돌아와 주세요.');
      }),
      'link-verify': () => run(async () => {
        const a = linkAction;
        let r;
        try { r = await client.applyEmailCode(a.code); } catch (e) {
          if (e?.code !== 'EXPIRED_OOB_CODE' && e?.code !== 'INVALID_OOB_CODE') throw e;
          // 사용된 코드만으로 인증을 단정하지 않고 현재 계정의 상태를 따로 확인한다.
          if (client.user && await client.checkVerified()) { await afterLogin('현재 계정은 이미 인증되었습니다. 기록을 맞추는 중…'); return; }
          show(client.user ? 'verify' : 'out', `${CS.message(e)} 가입한 이메일로 인증 여부를 확인해 주세요.`);
          return;
        }
        const same = client.user && r.email && client.user.email?.toLowerCase() === r.email.toLowerCase();
        if (client.user && !same) { reloadSlot(); return; }
        if (same && !(await client.checkVerified())) { show('verify'); return; }
        if (same) { await afterLogin('이메일 인증을 마쳤습니다. 기록을 맞추는 중…'); return; }
        show('out', `${r.email || '이메일'} 인증을 마쳤어요. 가입할 때 쓴 이메일과 비밀번호로 로그인해 주세요.`);
        const input = form()?.elements.email;
        if (input && r.email) input.value = r.email;
      }),
      'link-reset': () => run(async () => {
        await client.confirmReset(linkAction.code, field('password'));
        const email = linkAction.email;
        if (client.user) client.signOut();
        show('out', '비밀번호를 바꿨어요. 새 비밀번호로 로그인해 주세요.');
        const input = form()?.elements.email;
        if (input && email) input.value = email;
      }),
      skip: () => { skipped = true; close(); },
      reset: () => run(async () => { await client.resetPassword(field('email')); show('out', '가입한 이메일이면 비밀번호 재설정 메일이 곧 도착합니다. 링크에 403이 뜨면 운영자에게 오류 문구만 알려 주세요.'); }),
      save: () => run(async () => { if (!localData()) { show('in', '아직 저장할 육성 기록이 없습니다.'); return; } await upload(); }),
      check: () => run(() => runCheck()),
      signout: () => { client.signOut(); reloadSlot(); },
      delete: () => show('delete'),
      back: () => show('in'),
      'delete-yes': () => run(() => removeAccount(field('password'))),
      'keep-local': () => run(async () => {
        const {cloud} = conflict;
        B.download(asBackup(await client.cloudData(cloud))); // 계정 기록을 파일로 남긴다
        client.markSynced(cloud); // 계정 기록을 기준으로 삼은 뒤 이 기기 기록을 그 위에 올린다
        if (await upload()) {
          conflict = null;
          show('in', '이 기기 기록으로 계정을 바꿨습니다. 계정 기록은 파일로 받아 두었습니다.');
          if (H.titleOpen) setTimeout(close, 1200);
        }
      }),
      'keep-cloud': () => run(async () => {
        const {cloud, local} = conflict;
        const data = await client.cloudData(cloud);
        if (local) B.download(asBackup(local)); // 이 기기 기록을 파일로 남긴다
        await applyCloud(cloud, data);
      }),
    };
    panel.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b || b.disabled) return;
      if (b.hasAttribute('data-close')) { close(); return; }
      const act = b.getAttribute('data-act');
      if (act && b.type !== 'submit') actions[act]?.();
    });
    panel.addEventListener('submit', (e) => {
      e.preventDefault();
      const act = e.submitter?.getAttribute('data-act') || (mode === 'delete' ? 'delete-yes' : mode === 'link' ? 'link-reset' : 'signin');
      actions[act]?.();
    });
    btn.onclick = () => open(conflict ? 'conflict' : client.user ? 'in' : 'out');

    // ---------- 자동 저장 ----------
    const canAuto = () => !leaving && ready() && checked && !conflict && !busy;
    async function autoSave(keepalive) {
      if (!canAuto()) return;
      const data = localData();
      if (!data || !client.dirty(data)) return;
      busy = true;
      try { await upload({keepalive, quiet: true}); } catch (e) {
        // 전투·사냥을 가로막지 않고 다음 계정 화면에서 실패 사유를 알린다.
        if (rejected(e)) {
          saveNotice = CS.message(e);
          if (mode === 'in' && !panel.hidden) show('in');
        }
      }
      busy = false;
      for (const b of panel.querySelectorAll('button')) b.disabled = false; // 저장 중에 다시 그린 단추를 풀어 준다
    }
    // 재접속 때도 계정 확인과 충돌 방지 절차를 그대로 거친다.
    root.addEventListener?.('online', () => {
      if (canAuto()) void autoSave(false);
    });
    setInterval(() => { if (Date.now() - lastPush >= AUTO_MIN * MIN) autoSave(false); }, MIN);
    // game.js가 먼저 persist()한 뒤 불린다(리스너 등록 순서)
    doc.addEventListener('visibilitychange', () => {
      if (doc.visibilityState === 'hidden' && Date.now() - lastPush >= HIDE_GAP_MIN * MIN) autoSave(true);
    });

    // 인증 대기 중에는 저절로 다시 확인한다: 메일 앱에서 돌아올 때, 그리고 창이 보이는 동안 20초마다(15분까지).
    // Firebase가 이 프로젝트의 메일 작업 URL 변경을 막아(EMAIL_TEMPLATE_UPDATE_NOT_ALLOWED, 2026-12-24) 링크는 Firebase 기본 페이지로 간다.
    const waitingVerify = () => !leaving && !busy && mode === 'verify' && !panel.hidden && client.user?.uid;
    let checking = false;
    async function quietVerifyCheck() {
      const uid = waitingVerify();
      if (!uid || checking || doc.visibilityState === 'hidden') return;
      checking = true;
      try {
        // checkVerified가 성공하면 이미 verified=true다. 창과 계정만 다시 비교한다.
        if (await client.checkVerified() && waitingVerify() === uid && ready()) {
          await run(() => afterLogin('인증을 마쳤습니다. 기록을 맞추는 중…'));
        }
      } catch (e) {
        if (e.code === 'SIGNED_OUT' && !leaving && mode === 'verify' && (!client.user || client.user.uid === uid)) reloadSlot();
      } finally { checking = false; }
    }
    doc.addEventListener('visibilitychange', quietVerifyCheck);
    root.addEventListener('focus', quietVerifyCheck);
    root.addEventListener('pageshow', quietVerifyCheck);
    setInterval(() => {
      if (Date.now() - verifySince <= 15 * MIN) quietVerifyCheck();
    }, 20 * 1000);

    if (linkAction) {
      open('link');
      if (linkAction.mode === 'resetPassword') {
        run(async () => {
          linkAction.email = (await client.checkResetCode(linkAction.code)).email;
          linkAction.step = 'form';
          show('link');
        });
      } else if (linkAction.mode !== 'verifyEmail') {
        linkAction.step = 'error';
        show('link', '이 메일 링크는 게임에서 처리하지 않는 종류입니다.');
      }
    } else if (!client.user) {
      open('out'); // 로그인 먼저
    } else if (!client.user.verified) {
      // 지난번에 가입만 하고 인증 전이었다면, 그 사이 인증했는지 먼저 확인한다
      open('verify');
      run(async () => { if (await client.checkVerified()) await afterLogin('인증을 마쳤습니다. 기록을 맞추는 중…'); else show('verify'); });
    } else {
      if (!bindSlot()) { reloadSlot(); return null; }
      show('in');
      // 열 때 한 번 맞춘다. 실패하면 조용히 두고 다음 확인 때 다시
      busy = true;
      runCheck({auto: true}).catch((e) => {
        if (e.code === 'SIGNED_OUT') reloadSlot();
        if (e.code === 'BROKEN' || rejected(e)) {
          checked = false;
          saveNotice = CS.message(e);
          open('in');
        }
      }).finally(() => {
        busy = false;
        if (!panel.hidden) for (const b of panel.querySelectorAll('button')) b.disabled = false;
        else btn.innerHTML = `<span class="ico">☁</span>${client.user ? '계정 저장 · 로그인됨' : '계정 저장'}`;
      });
    }
    return {client, runCheck, open, close};
  }

  root.AccountView = {start, instance: start()};
})(window);
