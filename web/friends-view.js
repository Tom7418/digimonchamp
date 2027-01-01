'use strict';
// 친구 화면 (0.77.1, 형규 지정 2027-01-02): 테이머 코드 · 대표 팀 · 친구 신청과 수락 · 친선 배틀. 통신은 tamer-net.js, 배틀은 battle-entry.js(통신 대전과 같은 친선 경기).
// 상대에게 보이는 것은 테이머 이름·코드·대표 팀뿐이다. 보상·순위는 없다.
(function (root) {
  const MIN = 60 * 1000, NEWS_MIN = 20;
  const portrait = (id) => root.dexPortraitHtml?.(id, { fit: [64, 54, 2] }) ?? '';
  const when = (ms) => { const d = new Date(ms), p = (n) => String(n).padStart(2, '0'); return `${d.getMonth() + 1}월 ${d.getDate()}일 ${p(d.getHours())}:${p(d.getMinutes())}`; };
  const tally = (t) => `${t.w}승 ${t.l}패${t.d ? ` ${t.d}무` : ''}`;
  const RESULT = { w: '이겼습니다', l: '졌습니다', d: '비겼습니다' };

  /** h: {C, getSave, showModal, $, esc, nameOf, toast, log, battle(friend), blocked()} */
  function create(h) {
    const { C, $, esc } = h, N = root.TamerNet;
    const net = N?.create({ config: root.ONLINE_CONFIG, account: () => root.AccountView?.instance?.client });
    if (!net) return null;
    let view = null, found = null, confirmDrop = null, lastNews = 0;
    const told = new Set(); // 이번 접속에서 이미 알린 신청·도전
    const body = () => $('#modal-body');
    const isOpen = () => $('#modal').open && !!body().querySelector('.friends');
    const members = (team) => { const r = team ? C.decodeLinkTeam(team) : null; return r?.ok ? r.team : null; };
    const teamHtml = (team, empty = '대표 팀 없음') => { const t = members(team); return t ? `<span class="fr-team">${t.members.map((m) => `<span title="${esc(C.getSpecies(m.speciesId).name)}">${portrait(m.speciesId)}</span>`).join('')}</span>` : `<small class="fr-none">${empty}</small>`; };
    const myTeam = () => (net.local().team || []).map((uid) => h.getSave().digimon.find((d) => d.uid === uid)).filter((d) => d && !d.isEgg);
    const encode = (team) => C.encodeLinkTeam(team, h.getSave().tamerName, C.tamerBonusPercent(h.getSave()));

    function shell(html, { back } = {}) {
      h.showModal('친구', `<section class="friends">${back ? '<button type="button" class="quiet entry-back" data-fr="back">‹ 이전</button>' : ''}${html}<p class="fr-status" role="status"></p></section>`, 'FRIENDS', '닫기');
      $('#modal').classList.add('friends-modal');
      for (const b of body().querySelectorAll('[data-fr]')) b.onclick = () => actions[b.dataset.fr]?.(b.dataset.code, b);
      const form = body().querySelector('.fr-add');
      if (form) form.onsubmit = (e) => { e.preventDefault(); actions.find(); };
    }
    const status = (text, bad = false) => { const el = body().querySelector('.fr-status'); if (el) { el.textContent = text; el.classList.toggle('bad', bad); } };
    /** 서버 일을 하는 동안 단추를 막고, 실패하면 이유를 그 자리에 보인다. 창을 닫았으면 화면을 다시 그리지 않는다 */
    async function run(fn, done = '') {
      const buttons = [...body().querySelectorAll('.friends button, .friends input')];
      for (const b of buttons) b.disabled = true;
      status('서버에 연결하는 중…');
      try { await fn(); if (!isOpen()) return; if (done) status(done); } catch (e) {
        if (!isOpen()) return h.toast(N.message(e));
        status(N.message(e), true);
      }
      for (const b of buttons) if (b.isConnected) b.disabled = b.hasAttribute('data-off');
    }

    async function open() {
      if (h.blocked()) return;
      found = confirmDrop = null;
      shell('<p class="hint">불러오는 중…</p>');
      await run(async () => {
        if (!(await net.myCode())) { if (isOpen()) joinView(); return; }
        await refreshTeam();
        await load();
        net.markSeen(); mark(0);
      });
    }
    async function load(text = '') { view = await net.home(); net.remember({ names: Object.fromEntries(view.friends.map((f) => [f.code, f.card?.name])) }); if (isOpen()) { render(); if (text) status(text); } }
    /** 대표 팀이 자랐거나 이름을 바꿨으면 서버의 것도 지금 값으로. 팀 디지몬이 떠났으면 예전에 등록한 팀을 그대로 둔다 */
    async function refreshTeam() {
      const save = h.getSave(), uids = net.local().team || [], team = myTeam();
      if (!save.tamerName) return;
      const next = { name: save.tamerName, ...(uids.length && team.length === uids.length && { team: encode(team) }) }, was = net.local().card || {};
      if (was.name === next.name && (next.team === undefined || was.team === next.team)) return;
      try { await net.setCard(next); net.remember({ card: { ...was, ...next } }); } catch (e) { if (e.code !== 'CARD_DENIED') throw e; } // 방금 바꿨으면 다음에 열 때
    }
    /** 이름을 바꾼 뒤 (옵션 → 테이머 정보). 코드가 없으면 할 일이 없다 */
    const sync = () => { if (net.cachedCode) refreshTeam().catch(() => { /* 다음에 친구 화면을 열 때 다시 */ }); };

    function joinView() {
      const name = h.getSave().tamerName;
      shell(`<p>내 <b>테이머 코드</b>를 받으면 친구와 서로 추가하고 친선 배틀을 할 수 있습니다.</p>
        <p class="hint">코드를 아는 사람에게는 <b>테이머 이름·코드·대표 팀</b>만 보입니다. 이메일이나 육성 기록은 보이지 않습니다.</p>
        ${name ? `<div class="tbtn-row"><button type="button" class="tbtn small yellow" data-fr="join">${esc(name)}의 코드 받기</button></div>` : '<p class="hint">먼저 테이머 이름을 정해 주세요. 게임을 다시 열면 이름을 묻습니다.</p>'}`);
    }
    function friendRow(f) {
      const name = f.card?.name ?? '떠난 테이머', can = !!members(f.card?.team), drop = confirmDrop === f.code;
      return `<li class="fr-row${f.fresh ? ' fresh' : ''}"><div class="fr-who"><b>${esc(name)}</b><code>${N.show(f.code)}</code>${f.card ? teamHtml(f.card.team) : ''}</div>
        <div class="fr-log">${f.from ? `<small>${f.fresh ? '<em>새 소식</em> ' : ''}${when(f.from.at)} 나에게 도전해 <b>${RESULT[f.from.last]}</b> · 도전 전적 ${tally(f.from)}</small>` : ''}${f.to ? `<small>내가 도전한 전적 ${tally(f.to)}</small>` : ''}</div>
        <div class="fr-btns">${drop ? `<span>친구에서 지울까요?</span><button type="button" class="tbtn small red" data-fr="drop" data-code="${f.code}">지우기</button><button type="button" class="tbtn small navy" data-fr="keep">취소</button>`
          : `<button type="button" class="tbtn small yellow" data-fr="fight" data-code="${f.code}"${can ? '' : ' data-off disabled'}>배틀</button><button type="button" class="tbtn small navy" data-fr="askdrop" data-code="${f.code}">지우기</button>`}</div></li>`;
    }
    function render() {
      const v = view, full = v.friends.length >= N.FRIEND_MAX;
      shell(`<div class="fr-me"><div><small>내 테이머 코드</small><b>${esc(v.card?.name ?? h.getSave().tamerName ?? '')}</b><code class="fr-code">${N.show(v.code)}</code><button type="button" class="tbtn small blue" data-fr="copy">코드 복사</button></div>
          <div><small>대표 팀 (친구가 도전하면 이 팀이 싸웁니다)</small>${teamHtml(v.card?.team, '아직 정하지 않았습니다')}<button type="button" class="tbtn small ${v.card?.team ? 'navy' : 'yellow'}" data-fr="team">대표 팀 ${v.card?.team ? '바꾸기' : '정하기'}</button></div></div>
        <h3>친구 추가</h3><form class="fr-add"><input name="code" maxlength="12" value="${esc(found?.text ?? '')}" placeholder="친구의 코드 (예: K7M2-QX9D)" aria-label="친구의 테이머 코드" autocomplete="off" autocapitalize="characters" spellcheck="false"><button class="tbtn small blue">찾기</button></form>
        ${found?.code ? `<div class="fr-row"><div class="fr-who"><b>${esc(found.name)}</b><code>${N.show(found.code)}</code>${teamHtml(found.team)}</div><div class="fr-btns"><button type="button" class="tbtn small yellow" data-fr="ask">친구 신청</button></div></div>` : ''}
        ${v.asks.length ? `<h3>받은 신청 ${v.asks.length}</h3><ul class="fr-list">${v.asks.map((a) => `<li class="fr-row fresh"><div class="fr-who"><b>${esc(a.name)}</b><code>${N.show(a.code)}</code><small>${when(a.at)}</small></div><div class="fr-btns"><button type="button" class="tbtn small yellow" data-fr="accept" data-code="${a.code}"${full ? ' data-off disabled' : ''}>수락</button><button type="button" class="tbtn small navy" data-fr="decline" data-code="${a.code}">거절</button></div></li>`).join('')}</ul>` : ''}
        <h3>친구 ${v.friends.length} / ${N.FRIEND_MAX}</h3>${v.friends.length ? `<ul class="fr-list">${v.friends.map(friendRow).join('')}</ul>` : '<p class="hint">아직 친구가 없습니다. 코드를 서로 알려 주고 신청해 보세요.</p>'}
        ${v.sent.length ? `<h3>보낸 신청</h3><ul class="fr-list">${v.sent.map((a) => `<li class="fr-row"><div class="fr-who"><b>${esc(a.name)}</b><code>${N.show(a.code)}</code><small>수락을 기다리는 중 · ${when(a.at)}</small></div><div class="fr-btns"><button type="button" class="tbtn small navy" data-fr="cancel" data-code="${a.code}">신청 취소</button></div></li>`).join('')}</ul>` : ''}
        <p class="hint">친선 배틀은 친구가 접속해 있지 않아도 됩니다. 배틀 횟수·승률·HP·상금은 바뀌지 않고 친구 사이 전적만 남습니다.</p>`);
    }
    function teamView() {
      const picked = myTeam().map((d) => d.uid), mons = h.getSave().digimon.filter((d) => !d.isEgg);
      shell(`<p class="hint">친구에게 보이고, 친구가 도전하면 대신 싸울 디지몬을 3마리까지 고르세요. 고른 순서대로 나갑니다. 디지몬이 자라면 이 화면을 열 때 새 능력치로 바뀝니다.</p>
        <div class="battle-roster">${mons.map((d) => `<button type="button" data-pick="${d.uid}"><b><span class="roster-order"></span>${esc(h.nameOf(d))}</b><small>${C.STAGE_LABEL[C.getSpecies(d.speciesId).stage]} · ${d.personality} · 작전 ${d.tactic ?? '일반'}</small></button>`).join('') || '<p class="hint">키우는 디지몬이 없습니다.</p>'}</div>
        <div class="tbtn-row"><button type="button" class="tbtn small yellow" data-fr="saveteam">대표 팀으로 정하기</button></div>`, { back: true });
      const show = () => {
        for (const b of body().querySelectorAll('[data-pick]')) { const n = picked.indexOf(Number(b.dataset.pick)); b.classList.toggle('active', n >= 0); b.setAttribute('aria-pressed', String(n >= 0)); b.querySelector('.roster-order').textContent = n >= 0 ? `${n + 1}. ` : ''; }
        body().querySelector('[data-fr="saveteam"]').disabled = !picked.length;
      };
      for (const b of body().querySelectorAll('[data-pick]')) b.onclick = () => { const uid = Number(b.dataset.pick), n = picked.indexOf(uid); if (n >= 0) picked.splice(n, 1); else if (picked.length < 3) picked.push(uid); show(); };
      body().querySelector('[data-fr="saveteam"]').onclick = () => run(async () => {
        const team = encode(picked.map((uid) => h.getSave().digimon.find((d) => d.uid === uid)));
        await net.setCard({ name: h.getSave().tamerName, team });
        net.remember({ team: [...picked], card: { name: h.getSave().tamerName, team } });
        await load('대표 팀을 정했습니다.');
      });
      show();
    }
    const actions = {
      back: () => render(),
      join: () => run(async () => {
        const save = h.getSave(), best = save.digimon.filter((d) => !d.isEgg).slice(0, 3); // 처음에는 지금 디지몬 앞 세 마리
        const team = best.length ? encode(best) : '';
        await net.join(save.tamerName, team);
        net.remember({ team: best.map((d) => d.uid), card: { name: save.tamerName, team }, seen: Date.now() });
        await load('코드를 받았습니다. 친구에게 알려 주세요.');
      }),
      copy: async () => { try { await root.navigator.clipboard.writeText(N.show(view.code)); status('코드를 복사했습니다.'); } catch { status(`내 코드는 ${N.show(view.code)}입니다. 길게 눌러 복사해 주세요.`); } },
      team: teamView,
      find: () => { const text = body().querySelector('.fr-add input').value; found = { text }; run(async () => { found = { text, ...(await net.lookup(text)) }; if (isOpen()) render(); }); },
      ask: () => run(async () => { const t = found, r = await net.ask(t, h.getSave().tamerName); found = null; await load(r === 'friend' ? `${t.name} 님과 친구가 되었습니다.` : `${t.name} 님에게 친구 신청을 보냈습니다.`); }),
      accept: (code) => run(async () => { await net.accept(code); await load('친구가 되었습니다.'); }),
      decline: (code) => run(async () => { await net.decline(code); await load('신청을 거절했습니다.'); }),
      cancel: (code) => run(async () => { await net.cancel(code); await load('신청을 취소했습니다.'); }),
      askdrop: (code) => { confirmDrop = code; render(); },
      keep: () => { confirmDrop = null; render(); },
      drop: (code) => run(async () => { await net.remove(code); confirmDrop = null; await load('친구에서 지웠습니다.'); }),
      fight: (code) => { const f = view.friends.find((x) => x.code === code), t = members(f?.card?.team); if (t) h.battle({ code, name: f.card.name, team: { ...t, tamer: f.card.name } }); },
    };

    /** 친선 배틀이 끝났을 때 (w 이김·l 짐·d 무승부). 못 남겨도 배틀 결과는 그대로다 */
    function result(code, r) { net.record(code, r).then(() => h.log('친구 전적에 결과를 남겼습니다.'), (e) => h.toast(e.state === 'PERMISSION_DENIED' ? '전적을 남기지 못했습니다. (친구가 아니거나 20초 안에 다시 배틀했습니다)' : `전적을 남기지 못했습니다. ${N.message(e)}`)); }
    function mark(n) { $('#more-btn')?.classList?.toggle('has-friend-news', n > 0); const el = $('#more-friends .action-label'); if (el) el.textContent = n ? `친구 · 새 소식 ${n}` : '친구'; }
    /** 접속한 뒤와 20분마다: 받은 신청·없는 사이의 도전을 한 번씩 알린다 */
    async function news() {
      if (!net.cachedCode || h.blocked() || isOpen() || root.document?.visibilityState === 'hidden' || Date.now() - lastNews < NEWS_MIN * MIN) return;
      lastNews = Date.now();
      let n; try { n = await net.news(); } catch { return; } // 다음 확인 때 다시
      if (!n) return;
      mark(n.asks.length + n.fights.length);
      const lines = [...n.asks.map((a) => [`a${a.at}`, `${a.name} 님이 친구 신청을 보냈습니다.`]), ...n.fights.map((f) => [`f${f.code}${f.at}`, `${net.local().names?.[f.code] ?? '친구'} 님이 나에게 도전해 ${RESULT[f.last]}.`])].filter(([k]) => !told.has(k));
      for (const [k, t] of lines) { told.add(k); h.log(t); }
      if (lines.length) h.toast(lines.length === 1 ? lines[0][1] : `친구 소식 ${lines.length}건이 있습니다. 메뉴 → 친구`);
    }
    function start() { lastNews = 0; setTimeout(news, 4000); root.setInterval(news, MIN); }
    return { open, sync, result, start, news, net, get code() { return net.cachedCode; } };
  }
  root.FriendsView = { create };
})(window);
