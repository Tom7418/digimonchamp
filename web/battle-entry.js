'use strict';

(function (root) {
  // 원작 목록 판 그림 (training/schedule_obj_main 셀, tools/extract_battle_plate.py — 형규 지정 2026-12-25).
  // 별 n번째는 홀수 y 1·짝수 y 6으로 지그재그, 색 = (n−1)÷2 (파랑·하늘·연두·노랑·빨강 둘씩, arm9 0x020884B8·0x02088E34)
  const PLATE = 'assets/ui/battle-plate/', PV = '?v=0.47.0';
  const part = (g, src, x, y, w, h, cls = 'entry-plate-part') => `<img class="${cls}" src="${PLATE}${src}.png${PV}" alt="" style="left:${((g.cx + x) / g.w * 100).toFixed(3)}%;top:${((g.cy + y) / g.h * 100).toFixed(3)}%;width:${(w / g.w * 100).toFixed(3)}%">`;
  const starParts = (g, count, x0) => Array.from({ length: Math.max(0, Math.min(10, count)) }, (_, i) => part(g, `star_${(i >> 1) + 1}`, x0 + 4 * (i + 1), i % 2 ? 6 : 1, 8, 8));
  const moneyParts = (g, prize, slots) => [...String(Math.max(0, Math.min(10 ** slots - 1, Math.round(prize ?? 0)))).padStart(slots, ' ')]
    .map((ch, i) => (ch === ' ' ? '' : part(g, `digit_${ch}`, 55 - 9 * (slots - 1 - i), -1, 16, 16)));

  // RANK 글자와 별 (원작 판과 같은 그림·자리). 프리 배틀 미리보기와 육성 화면 '타이틀' 칸이 쓴다
  root.difficultyStarsHtml = function (level, label = `상대 팀 레벨 ${level} (별 ${level}개)`, tip = `상대 팀 레벨 Lv${level}`) {
    const n = Math.max(1, Math.min(10, level)), w = 36 + 4 * n, g = { w, h: 16, cx: 78, cy: 0 };
    return `<span class="entry-free-rank" role="img" aria-label="${label}" title="${tip}"><span class="rank-stars" aria-hidden="true" style="aspect-ratio:${w} / 16">${part(g, 'rank', -78, 0, 32, 16, 'rank-part')}${starParts(g, n, -50).join('').replaceAll('entry-plate-part', 'rank-part')}</span></span>`;
  };

  // 프리 배틀 상대 판 (team_list_plate_scene.nxr): 200×48, 가운데(99, 24) 기준. 별 x = −50 + 4n, 판 색 = (별 수 − 1)÷2, 돈 다섯 자리 앞 0 없이 (arm9 0x02088380)
  const TEAM = { w: 200, h: 48, cx: 99, cy: 24 };
  root.battlePlateHtml = function (band, level, prize) {
    return `<img class="entry-plate-bg" src="${PLATE}plate_${band}.png${PV}" alt=""><span class="entry-plate-parts" aria-hidden="true">${part(TEAM, 'rank', -78, 0, 32, 16)}${starParts(TEAM, level, -50).join('')}${part(TEAM, 'coin', 4, 0, 16, 16)}${moneyParts(TEAM, prize, 5).join('')}${part(TEAM, 'bit', 65, -1, 24, 16)}</span>`;
  };

  // 타이틀 매치 목록 칸 (schedule_item.nxr): 256×40, (128, 19) 기준. 왼쪽 달력에 날짜 숫자·'일', 별 x = −56 + 4n, 동전 −4, 돈 여섯 자리,
  // 바탕 색 = 4 + 등급, 오른쪽 체크(딴 타이틀은 메달) (arm9 0x02088B94). entry = core titleListEntry
  const TITLE = { w: 256, h: 40, cx: 128, cy: 19 };
  root.titlePlateHtml = function (entry) {
    const band = Math.max(0, Math.min(4, entry.grade)) + 1;
    return `<img class="entry-plate-bg" src="${PLATE}title_${band}.png${PV}" alt=""><span class="entry-plate-parts" aria-hidden="true">${part(TITLE, `digit_${entry.day % 10}`, -109, -6, 16, 16)}${part(TITLE, 'day', -99, -5, 16, 16)}${part(TITLE, 'rank', -82, 0, 32, 16)}${starParts(TITLE, entry.stars, -56).join('')}${part(TITLE, 'coin', -4, 0, 16, 16)}${moneyParts(TITLE, entry.prize, 6).join('')}${part(TITLE, 'bit', 65, -1, 24, 16)}</span>`;
  };
  // 육성 화면 '타이틀' 칸 스케줄도 배틀 → 타이틀 매치와 같은 원작 목록 칸으로 그린다 (형규 지정 2026-12-28).
  // 판은 누르는 단추가 아니고, 오른쪽 체크(딴 타이틀은 메달)만 누른다. 체크는 육성 화면의 [data-title-check] 처리를 그대로 쓴다
  root.titleScheduleHtml = function ({ entry, name, id, won, checked, checkable }) {
    const mark = won ? `<img class="entry-title-medal" src="${PLATE}medal.png${PV}" alt="획득" title="이미 딴 타이틀" style="${root.titleCheckStyle}">`
      : checkable ? `<button type="button" class="entry-title-check" data-title-check="${id}" aria-pressed="${checked}" aria-label="${name} 참가 체크" title="참가 체크: 딸 때까지 경기 날 아침에 엔트리 안내가 오고 하루 결과 달력에 체크로 표시됩니다" style="${root.titleCheckStyle}"><img src="${PLATE}${checked ? 'check_on' : 'check_off'}.png${PV}" alt=""></button>` : '';
    return `<div class="entry-title-plate"><div class="entry-plate" role="img" aria-label="${name} · ${entry.day}일 · 별 ${entry.stars}개 · 상금 ${entry.prize}">${root.titlePlateHtml(entry)}<b class="entry-plate-name">${name}</b></div>${mark}</div>`;
  };
  root.titleCheckStyle = `left:${((TITLE.cx + 99 - 12) / TITLE.w * 100).toFixed(3)}%;top:${((TITLE.cy - 12) / TITLE.h * 100).toFixed(3)}%;width:${(24 / TITLE.w * 100).toFixed(3)}%`;

  root.openBattleEntry = function ({ C, getSave, showModal, $, esc, nameOf, canFight, prepare, start, persist, toggleTitleCheck, renameTeam, openFriends, friend = null, challengeOnly = false, tutorial = null }) {
    const FREE_MAP_KEY = 'champion-free-map';
    const freeMapChoice = () => { try { const v = localStorage.getItem(FREE_MAP_KEY); return v === null || v === '' ? null : Number(v); } catch { return null; } };
    // 내 팀 이름 '○○팀' (원작 로비에서 바꾼다). 없으면 테이머 이름, 그것도 없으면 통신 대전에 쓴 이름·'우리'
    const teamLabel = () => { let n = getSave().teamName || getSave().tamerName; if (!n) { try { n = JSON.parse(localStorage.getItem('champion-link-v1') || '{}')?.tamer; } catch { n = ''; } } return `${n || '우리'}팀`; };
    const tactics = ['일반', '지원', '특수'];
    const roster = [];
    let format, offer, prepared, titleRoute = false;
    const bits = n => n.toLocaleString('ko-KR') + ' ฿';
    const dateKey = d => [d.year, d.season, d.day].join(':');
    const freeOpen = d => d.hour >= 8 && d.hour < 21;
    const body = () => $('#modal-body');
    const primary = () => $('#modal-ok');
    const team = () => roster.map(uid => getSave().digimon.find(d => d.uid === uid));

    function step(title, content, { back, next, label = '취소' } = {}) {
      showModal(title, `<section class="battle-entry">
        ${back ? '<button type="button" class="quiet entry-back" data-entry-back>‹ 이전</button>' : ''}
        ${content}</section>`, 'BATTLE ENTRY', label);
      const modal = $('#modal');
      modal.classList.add('battle-entry-modal');
      modal.scrollTop = 0;
      if (back) body().querySelector('[data-entry-back]').onclick = () => back();
      if (next) primary().onclick = next;
      const heading = $('#modal-title');
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }

    function formatCard(count, left, right) {
      const side = (species, direction) => `<span class="entry-format-team ${direction}">${species.map(speciesId => portrait({ speciesId }, true)).join('')}</span>`;
      return `<button type="button" data-format="${count}">
        <span class="entry-format-field" aria-hidden="true">${side(left, 'inward')}
          <span class="entry-format-versus">VS</span>${side(right, 'opponents')}</span>
        <b>${count} vs ${count}</b>
      </button>`;
    }

    // 라이벌 도전장 (원본 arm9 0x0208B8A8: '받는다'를 고르면 바로 그 배틀 준비로 넘어간다)
    function challengeChoice(save) {
      const challenge = save.challenge, challenger = challenge && C.npcTeam(challenge.team);
      if (!challenger) return undefined;
      const format = challenger.members.length;
      return { group: '도전장', name: `${challenge.from}의 도전 「${challenge.name}」`,
        members: challenger.members, key: `rival:${challenge.id}:${challenge.team}`, challengeId: challenge.id,
        setup: { title: `${challenge.from}의 도전 「${challenge.name}」`, format, stage: 3, scale: 1, prize: challenge.prize, rival: challenge.team } };
    }
    // 대회 이름은 원작 글자 그림으로 (battle-title.js). 화면 시험처럼 그림 자료가 없으면 글로
    const titlePlate = (setup, label) => root.battleTitleHtml?.(setup, label) ?? `<p class="entry-match">${label}</p>`;
    const titleName = (kind, label) => (root.battleTitleName ? root.battleTitleName(root.BATTLE_TITLE_CELL[kind], label) : label);
    function formatStep(notice = '') {
      if (titleRoute) resetSelection();
      titleRoute = false;
      step('배틀 형식 선택', `${noticeHtml(notice)}<div class="battle-format-options">
        ${formatCard(1, ['아구몬'], ['파닥몬'])}
        ${formatCard(3, ['가오몬', '아구몬', '파닥몬'], ['브이몬', '팔몬', '피요몬'])}
        <button type="button" class="entry-title-option" data-title-route><b>${titleName('title', '타이틀 매치')}</b><span>경기 규정에 맞춰 출전</span></button>
        <button type="button" class="entry-title-option" data-link-route><b>${titleName('link', '통신 배틀')}</b><span>친구와 친선 배틀</span></button>
        <button type="button" class="entry-title-option" data-practice-route><b>${titleName('practice', '연습 배틀')}</b><span>내 디지몬을 두 팀으로 나누어 배틀 (기록에 남지 않음)</span></button>
        ${tutorial ? `<button type="button" class="entry-title-option" data-tutorial-route><b>${titleName('tutorial', '튜토리얼 매치')}</b><span>강한 디지몬을 빌려 배틀을 배웁니다 (기록에 남지 않음)</span></button>` : ''}</div>`);
      const tutorialButton = body().querySelector('[data-tutorial-route]');
      if (tutorialButton) tutorialButton.onclick = () => tutorial();
      body().querySelector('[data-practice-route]').onclick = () => { resetSelection(); practiceStep(); };
      body().querySelector('[data-link-route]').onclick = () => { resetSelection(); linkStep(); };
      body().querySelector('[data-title-route]').onclick = () => {
        resetSelection();
        titleRoute = true;
        opponentStep();
      };
      for (const button of body().querySelectorAll('[data-format]')) {
        button.onclick = () => {
          const chosen = Number(button.dataset.format);
          if (format !== chosen) resetSelection();
          format = chosen;
          opponentStep();
        };
      }
    }

    function resetSelection() {
      roster.length = 0;
      format = offer = prepared = undefined;
    }

    function opponents(save, date) {
      const day = dateKey(date);
      if (titleRoute) return C.todaysMatches(save).map(match => {
        const holder = C.titleHolder(match.id);
        return { group: '타이틀 매치', name: match.name, members: holder?.members, day,
          key: `title:${day}:${match.id}:${match.name}`, opponent: holder?.name ?? (C.CHAMP_TEAMS?.[match.id]?.[match.round ?? 0] ? `후보 ${C.CHAMP_TEAMS[match.id][match.round ?? 0].length}팀 중 하나` : undefined), limits: C.entryLimits(match),
          reward: match.id === 'prelim' ? `${C.PRELIM_ROUNDS.length}연승하면 예선 우승 상금 ${bits(C.PRELIM_PRIZE)}·본선 참가권` : match.id === 'final' ? `${C.FINAL_ROUNDS.length}연승하면 챔피언십 우승 상금 ${bits(C.CHAMP_PRIZE)}` : titleReward(save, match),
          setup: { title: match.name, match, format: match.format, foes: match.foes, stage: match.stage, scale: match.scale, prize: match.prize } };
      });
      const choices = []; // 도전장은 '받는다'로 연 배틀 준비(challengeOnly)에서만 다룬다. 일반 배틀 메뉴에는 넣지 않는다
      for (const free of C.dailyFreeBattleLineup(date.year, date.season, date.day, format)) {
        choices.push({ group: '프리 배틀', name: free.label.replace(/^Lv\d+ /, ''), members: free.foes, day,
          key: `free:${day}:${free.label}:${free.foes.map(f => f.no).join(',')}`, closed: !freeOpen(date),
          setup: { title: `프리 배틀 ${free.label}`, format, stage: free.stage, scale: 1, prize: free.prize, free } });
      }
      return choices;
    }

    // 이미 딴 타이틀의 반복 상금은 하루 C.TITLE_REPEAT_PRIZE_LIMIT번까지 (웹판 임시, 형규 지정 2026-12-25)
    function titleReward(save, match) {
      const left = C.titleRepeatPrizesLeft?.(save, match.id);
      if (left == null) return '';
      return left > 0 ? `상금 ${bits(match.prize)} · 오늘 반복 상금 ${left}/${C.TITLE_REPEAT_PRIZE_LIMIT}회 남음` : `오늘 반복 상금 ${C.TITLE_REPEAT_PRIZE_LIMIT}회를 모두 받아 상금 없음`;
    }

    function offerProblem(choice) {
      const save = getSave(), date = C.dateOf(save.clock), setup = choice.setup;
      if ((choice.day && choice.day !== dateKey(date)) ||
          (setup.free && !freeOpen(date)) ||
          (setup.match && !C.todaysMatches(save).some(m => m.id === setup.match.id && m.name === setup.match.name)) ||
          (setup.rival && (save.challenge?.id !== choice.challengeId || save.challenge?.team !== setup.rival))) return '이 경기는 지금 신청할 수 없습니다.';
      return save.bits < (setup.match?.fee ?? 0) ? '참가비가 부족합니다.' : '';
    }

    const speciesList = members => members?.map(d => C.getSpecies(d.speciesId).name).join(' · ');
    const reward = choice => choice.reward || `상금 ${bits(choice.setup.prize)}`;
    const noticeHtml = message => message ? `<p class="entry-issue" role="status">${esc(message)}</p>` : '';
    function difficultyStars(level) { return root.difficultyStarsHtml(level); }

    function freeOpponentGroup(choices, date) {
      const cards = choices.flatMap((choice, index) => {
        const free = choice.setup.free;
        if (!free) return [];
        const rankBand = Math.min(5, Math.ceil(free.level / 2));
        return [`<button type="button" class="entry-plate" data-opponent="${index}" data-rank-band="${rankBand}" aria-pressed="false"${choice.closed ? ' disabled' : ''}
          aria-label="${esc(`${choice.name} · 상대 팀 레벨 ${free.level} (별 ${free.level}개) · ${reward(choice)}`)}" title="상대 팀 레벨 Lv${free.level}">
          ${root.battlePlateHtml(rankBand, free.level, choice.setup.prize)}<b class="entry-plate-name">${esc(choice.name)}</b></button>`];
      }).join('');
      return `<section class="battle-opponent-group entry-free">
        <h3 id="entry-free-heading">${titleName('free', '프리 배틀')}</h3>
        ${freeOpen(date) ? `<div class="entry-free-preview" aria-live="polite"></div>`
          : '<p class="hint">프리 배틀은 08:00~21:00에 신청할 수 있습니다.</p>'}
        <div class="entry-free-list entry-free-cards" role="region" aria-labelledby="entry-free-heading" tabindex="0">${cards}</div>
      </section>`;
    }

    function renderFreePreview(choice) {
      const preview = body().querySelector('.entry-free-preview');
      if (!preview) return;
      preview.innerHTML = choice ? `<div class="entry-free-preview-head"><b>${esc(choice.name)}</b>
        <span class="entry-free-card-meta">${difficultyStars(choice.setup.free.level)} <small>${esc(reward(choice))}</small></span></div>
        <ol class="entry-free-shadows" aria-label="상대 디지몬 실루엣">
          ${choice.members.map((d, i) => `<li aria-label="상대 ${i + 1}">${portrait(d)}</li>`).join('')}
        </ol>` : '<p class="hint">상대를 선택하면 디지몬의 실루엣이 표시됩니다.</p>';
    }

    function opponentStep(error = '') {
      const save = getSave(), date = C.dateOf(save.clock), choices = opponents(save, date);
      if (titleRoute && !choices.length && !C.todaysMatches(save, { ignoreEntryHours: true }).length)
        return formatStep('오늘은 타이틀매치가 열리지 않는 날 입니다.');
      const sections = (titleRoute ? ['타이틀 매치'] : ['프리 배틀']).map(group => {
        if (group === '프리 배틀') return freeOpponentGroup(choices, date);
        const save = getSave();
        const matches = choices.flatMap((choice, i) => {
          if (choice.group !== group) return [];
          const { setup } = choice, id = setup.match.id, entry = C.titleListEntry(id) ?? { stars: 1, grade: 0, day: 1, prize: setup.prize };
          const won = id !== 'prelim' && id !== 'final' && save.titles.includes(id), checked = C.isTitleChecked(save, id);
          const meta = [`${setup.format} vs ${choice.members?.length ?? setup.foes ?? setup.format}`, choice.opponent, speciesList(choice.members) || '상대 편성은 로비에서 공개', reward(choice),
            setup.match?.fee ? `참가비 ${bits(setup.match.fee)}` : '', choice.limits].filter(Boolean).map(esc).join(' · ');
          const mark = won ? `<img class="entry-title-medal" src="${PLATE}medal.png${PV}" alt="획득" title="이미 딴 타이틀" style="${root.titleCheckStyle}">`
            : `<button type="button" class="entry-title-check" data-title-check="${esc(id)}" aria-pressed="${checked}" aria-label="${esc(choice.name)} 참가 체크" title="참가 체크: 딸 때까지 경기 날 아침에 엔트리 안내가 오고 하루 결과 달력에 체크로 표시됩니다" style="${root.titleCheckStyle}"><img src="${PLATE}${checked ? 'check_on' : 'check_off'}.png${PV}" alt=""></button>`;
          return [`<div class="entry-title-item"><div class="entry-title-plate"><button type="button" class="entry-plate" data-opponent="${i}"${choice.closed ? ' disabled' : ''}
            aria-label="${esc(`${choice.name} · 별 ${entry.stars}개 · ${reward(choice)}`)}">${root.titlePlateHtml(entry)}<b class="entry-plate-name">${esc(choice.name)}</b></button>${mark}</div>
            <small class="entry-title-meta">${meta}</small></div>`];
        });
        if (!matches.length && group === '도전장') return '';
        const note = titleRoute && !matches.length ? '현재 신청할 수 있는 타이틀 매치가 없습니다. (07:00~15:00)' : '';
        const schedule = titleRoute && !matches.length ? C.upcoming(save)[0] : '';
        return `<section class="battle-opponent-group">${titleRoute ? '' : `<h3>${group}</h3>`}${note ? `<p class="hint">${note}</p>` : ''}
          ${schedule ? `<p class="hint">다음 일정 · ${esc(schedule)}</p>` : ''}<div class="entry-title-plates">${matches.join('')}</div></section>`;
      }).join('');
      const canPreview = !titleRoute && freeOpen(date);
      let selectedFree = canPreview ? choices.find(choice => choice.setup.free && choice.key === offer?.key) : undefined;
      const freeButtons = () => body().querySelectorAll('.entry-free-cards [data-opponent]');
      const confirmFree = () => {
        if (!selectedFree) return;
        const problem = offerProblem(selectedFree);
        if (problem) return opponentStep(problem);
        rosterStep();
      };
      step(titleRoute ? '타이틀 매치' : `${format} vs ${format} 상대 선택`, noticeHtml(error) + sections,
        { back: formatStep, ...(canPreview && { label: '출전 디지몬 선택', next: confirmFree }) });
      function showSelection() {
        renderFreePreview(selectedFree);
        primary().disabled = !selectedFree;
        for (const button of freeButtons())
          button.setAttribute('aria-pressed', String(choices[Number(button.dataset.opponent)] === selectedFree));
      }
      if (canPreview) showSelection();
      // 원작처럼 목록 칸의 체크를 눌러 참가 체크를 켜고 끈다 (arm9 0x020889F0, 형규 지정 2026-12-25 — 육성 화면 '타이틀' 칸과 같은 저장 값)
      for (const button of body().querySelectorAll('[data-title-check]'))
        button.onclick = () => { toggleTitleCheck?.(button.dataset.titleCheck); opponentStep(); };
      for (const button of body().querySelectorAll('[data-opponent]')) {
        button.onclick = () => {
          const choice = choices[Number(button.dataset.opponent)];
          const problem = offerProblem(choice);
          if (problem) return opponentStep(problem);
          if (offer?.key !== choice.key) {
            prepared = undefined;
            if (format !== choice.setup.format) roster.length = 0;
          }
          offer = choice;
          format = choice.setup.format;
          if (choice.setup.free) {
            selectedFree = choice;
            showSelection();
          } else rosterStep();
        };
      }
    }

    function eligibility(d) {
      if (!d) return '사육 중인 디지몬을 선택해 주세요.';
      if (!canFight(d)) return d.isEgg ? '부화 전' : d.dying ? '빈사 상태' : d.sick ? '병에 걸림' : d.injured ? '부상 상태' : 'HP 부족';
      return offer.setup.match ? C.entryProblems(offer.setup.match, [d]).join(' · ') : '';
    }

    function rosterStep(error = '') {
      const save = getSave();
      const selected = team();
      for (let i = roster.length - 1; i >= 0; i--) if (eligibility(selected[i])) roster.splice(i, 1);
      const cards = save.digimon.map(d => {
        const problem = eligibility(d);
        const detail = problem || `${C.STAGE_LABEL[C.getSpecies(d.speciesId).stage]} · ${d.personality} · 배틀 ${d.battles}회`;
        const sp = d.isEgg ? '' : C.supportSkills(d.speciesId, d.personality).map(s => `${s.name} (${s.tpCost}TP)`).join(' · ');
        return `<button type="button" data-entrant="${d.uid}" aria-pressed="false"${problem ? ' disabled' : ''}><b><span class="roster-order"></span>${esc(nameOf(d))}</b>
          <small>${esc(detail)}</small>${sp ? `<small>SP · ${esc(sp)}</small>` : ''}</button>`;
      }).join('');
      step('출전 디지몬 선택', `${titlePlate(offer.setup, esc(offer.name))}
        <p class="hint">${format === 1 || exactTeam() ? `디지몬 ${format}마리를 골라 주세요.${format === 3 ? ' 선택한 순서대로 출전합니다.' : ''}` : `디지몬을 ${format}마리까지 골라 주세요. 다 채우지 않아도 출전할 수 있고, 선택한 순서대로 출전합니다.`}</p>
        ${error ? `<p class="entry-issue" role="status">${esc(error)}</p>` : ''}
        <div class="battle-roster">${cards || '<p class="hint">사육 중인 디지몬이 없습니다.</p>'}</div>
        <p id="entry-roster-status" class="hint" role="status"></p>`,
      offer.setup.exportCode ? { back: linkStep, next: exportStep, label: '팀 코드 만들기' } : { back: challengeOnly && offer.setup.rival ? undefined : offer.setup.friend ? openFriends : offer.setup.link ? linkStep : opponentStep, next: lobbyStep, label: '로비로 이동' });

      const buttons = [...body().querySelectorAll('[data-entrant]')];
      function updateSelection() {
        for (const b of buttons) {
          const order = roster.indexOf(Number(b.dataset.entrant));
          b.classList.toggle('active', order >= 0);
          b.setAttribute('aria-pressed', String(order >= 0));
          b.querySelector('.roster-order').textContent = order >= 0 ? `${order + 1}. ` : '';
        }
        primary().disabled = exactTeam() ? roster.length !== format : roster.length === 0; // 원작처럼 3:3도 1~3마리로 출전 (형규 확인 2026-12-25)
        const names = team().filter(Boolean).map(nameOf).join(' → ');
        body().querySelector('#entry-roster-status').textContent = `선택 ${roster.length}/${format}${names ? ' · ' + names : ''}`;
      }
      for (const b of buttons) b.onclick = () => {
        const uid = Number(b.dataset.entrant), index = roster.indexOf(uid);
        if (index >= 0) roster.splice(index, 1);
        else if (!eligibility(getSave().digimon.find(d => d.uid === uid))) {
          if (format === 1) roster[0] = uid;
          else if (roster.length < format) roster.push(uid);
        }
        updateSelection();
      };
      updateSelection();
    }

    function portrait(d, fitted = false) {
      const art = root.DEX_ART, entry = art?.entries[d.speciesId];
      if (!entry) { const st = root.addedPortraitStyle?.(d.speciesId, fitted); return st ? `<span class="dex-portrait" aria-hidden="true" style="${st}"></span>` : ''; } // 웹판 추가 디지몬
      const { cellWidth, cellHeight, columns } = art;
      const { index, width, height } = entry;
      const x = index % columns * cellWidth + (fitted ? Math.floor((cellWidth - width) / 2) : 0);
      const y = Math.floor(index / columns) * cellHeight + (fitted ? cellHeight - height - 4 : 0);
      const size = fitted ? `width:${width}px;height:${height}px;` : '';
      return `<span class="dex-portrait" aria-hidden="true" style="${size}background-position:-${x}px -${y}px"></span>`;
    }

    // 통신 대전 팀 코드는 1마리 또는 3마리 형식이라 그대로 꽉 채운다. 프리 배틀·타이틀·도전장은 1마리부터 출전할 수 있다(원작)
    function exactTeam() { return !!((offer?.setup?.link && !offer.setup.friend) || offer?.setup?.exportCode); }
    function teamProblem() {
      if (exactTeam() && roster.length !== format) return `디지몬 ${format}마리를 선택해 주세요.`;
      return !roster.length ? '디지몬을 1마리 이상 선택해 주세요.' : roster.length > format ? `디지몬은 ${format}마리까지 출전할 수 있어요.` : team().map(eligibility).find(Boolean) || '';
    }

    // 도전을 받아 들어온 창에서 도전이 사라졌으면 프리 배틀 목록으로 빠지지 않고 알리고 끝낸다
    function rivalGone() {
      step('출전 디지몬 선택', noticeHtml('이 도전은 더 이상 받을 수 없습니다. 배틀 메뉴에서 다른 배틀을 골라 주세요.'), { label: '닫기' });
    }
    function lobbyStep() {
      const problem = offerProblem(offer);
      if (problem && challengeOnly && offer.setup.rival) return rivalGone();
      if (problem) return opponentStep(problem);
      const issue = teamProblem();
      if (issue) return rosterStep(issue);
      // 로비에 표시한 상대와 경기장을 출전 시에도 그대로 사용한다.
      prepared ??= prepare(offer.setup);
      // 프리 배틀 경기장 고르기 (형규 지정 2026-12-29, 웹판 — 원작은 '연습 배틀'에서 필드를 자유롭게 바꾼다 txt_list 1814).
      // 마지막으로 고른 경기장을 이 기기에 기억한다. '무작위'면 원작처럼 일반 배틀 후보에서 뽑는다
      const freeMap = !!offer.setup.free && !!C.BATTLE_MAPS;
      if (freeMap && !prepared.mapPicked) {
        const id = freeMapChoice();
        if (id !== null && C.BATTLE_MAPS[id]) prepared = { ...prepared, map: C.BATTLE_MAPS[id] };
        prepared.mapPicked = true;
      }
      const { map, foes } = prepared, fee = offer.setup.match?.fee ?? 0;
      // 맵 속성·지형 안내 (형규 지정 2026-12-15): 불리한 지형이면 맵 속성 내성을 훈련한 정도와 받는 피해 배율
      const fieldId = map?.id ?? 0, element = C.MAP_ELEMENT?.[fieldId];
      const fieldTag = (d, mine) => {
        const n = C.fieldNote?.(d, fieldId);
        if (!n || !n.terrain) return '';
        if (n.terrain > 0) return '<small class="entry-field good">유리한 지형 · 주는 피해 ×1.2</small>';
        const taken = `받는 피해 ×${n.taken.toFixed(2).replace(/0$/, '')}`;
        return `<small class="entry-field bad">불리한 지형 · ${mine && n.element ? `${n.element} 내성 ${Math.round(n.ratio * 100)}% → ` : ''}${mine || !n.element ? taken : '내성으로 줄어듦'}</small>`;
      };
      const allies = team().map((d, i) => `<li>${portrait(d)}<b>${i + 1}. ${esc(nameOf(d))}</b>${fieldTag(d, true)}
        <div class="entry-tactics" role="group" aria-label="${esc(nameOf(d))} 작전">${tactics.map(t =>
          `<button type="button" data-tactic="${d.uid}" data-mode="${t}" aria-pressed="${(d.tactic ?? '일반') === t}">${t}</button>`).join('')}</div></li>`).join('');
      const enemies = foes.map((f, i) => {
        const species = C.getSpecies(f.speciesId).name, nick = (prepared.members ?? offer.members)?.[i]?.nick;
        return `<li>${portrait(f)}<b>${i + 1}. ${esc(nick || species)}</b>${nick && nick !== species ? `<small>${esc(species)}</small>` : ''}${fieldTag(f, false)}</li>`;
      }).join('');
      step('배틀 로비', `${titlePlate(offer.setup, esc(offer.name))}<p class="hint">${roster.length} vs ${foes.length} · ${esc(map?.name ?? '훈련장')}${element ? ` <span class="entry-field-element">${esc(element)} 필드</span>` : ''} · ${fee ? '참가비 ' + bits(fee) : '무료 출전'} · ${esc(reward(offer))}</p>
        ${freeMap ? `<div class="entry-map-pick" role="group" aria-label="경기장 고르기"><b>경기장</b>${[['', '무작위'], ...C.BATTLE_MAPS.map((m) => [String(m.id), m.name])].map(([id, name]) => `<button type="button" data-free-map="${id}" aria-pressed="${(freeMapChoice() === null ? '' : String(freeMapChoice())) === id}">${esc(name)}</button>`).join('')}</div>` : ''}
        <div class="entry-teams"><section><h3 class="entry-team-head"><span data-team-label>${esc(teamLabel())}</span><button type="button" class="entry-team-rename" data-team-rename title="팀 이름을 바꿉니다 (배틀 중계에 쓰입니다)">팀 이름</button></h3><div class="entry-team-edit" data-team-edit hidden><input type="text" maxlength="9" data-team-input aria-label="팀 이름" placeholder="우리"><button type="button" data-team-save>정하기</button><small data-team-msg></small></div><ol>${allies}</ol></section><section><h3>${esc(prepared.opponent || offer.opponent || '상대 팀')}</h3><ol>${enemies}</ol></section></div>`,
      { back: () => rosterStep(), label: '배틀 시작', next: () => {
        const unavailable = offerProblem(offer);
        if (unavailable && challengeOnly && offer.setup.rival) return rivalGone();
        if (unavailable) return opponentStep(unavailable);
        const invalid = teamProblem();
        if (invalid) return rosterStep(invalid);
        start(offer.setup, [...roster], prepared);
      } });
      for (const b of body().querySelectorAll('[data-free-map]')) b.onclick = () => {
        const id = b.dataset.freeMap === '' ? null : Number(b.dataset.freeMap);
        try { localStorage.setItem(FREE_MAP_KEY, id === null ? '' : String(id)); } catch { /* 이번만 */ }
        prepared = { ...prepared, map: id === null ? C.battleMapFor(undefined, Math.random) : C.BATTLE_MAPS[id], mapPicked: true };
        lobbyStep();
      };
      // 팀 이름 (원작 로비 txt_list 1819 '팀 명·작전을 바꿀 수도 있습니다')
      const edit = body().querySelector('[data-team-edit]'), input = body().querySelector('[data-team-input]');
      const msg = body().querySelector('[data-team-msg]');
      body().querySelector('[data-team-rename]').onclick = () => { edit.hidden = !edit.hidden; if (!edit.hidden) { input.value = getSave().teamName ?? ''; input.focus(); } };
      const saveName = () => {
        const r = renameTeam?.(input.value);
        if (!r) return;
        msg.textContent = r.message;
        if (r.ok) { body().querySelector('[data-team-label]').textContent = teamLabel(); edit.hidden = true; }
      };
      body().querySelector('[data-team-save]').onclick = saveName;
      input.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); saveName(); } };
      bindTactics();
    }

    function bindTactics() {
      const buttons = [...body().querySelectorAll('[data-tactic]')];
      for (const button of buttons) button.onclick = () => {
        const d = getSave().digimon.find(mon => mon.uid === Number(button.dataset.tactic));
        if (!d) return;
        d.tactic = button.dataset.mode;
        persist();
        for (const other of buttons) if (other.dataset.tactic === button.dataset.tactic)
          other.setAttribute('aria-pressed', String(other.dataset.mode === d.tactic));
      };
    }

    // ---------- 연습 배틀 (원작 배틀 모드 5, src/core/practice.ts — 형규 지정 2027-01-02) ----------
    // 내 디지몬을 블루·레드 두 팀(txt_list 667·668)으로 나누고 경기장을 골라 싸운다(txt_list 1815). 횟수·승률·HP·상금에 남지 않는다
    const practice = { sides: [[], []], map: null };
    const practiceOut = d => d.isEgg ? '부화 전' : canFight(d) ? '' : d.dying ? '빈사 상태' : d.sick ? '병에 걸림' : d.injured ? '부상 상태' : 'HP 부족';
    function practiceStep() {
      const save = getSave(), names = C.PRACTICE_TEAMS;
      const usable = new Set(save.digimon.filter(d => !practiceOut(d)).map(d => d.uid));
      practice.sides = practice.sides.map(list => list.filter(uid => usable.has(uid)));
      const rows = save.digimon.map(d => {
        const out = practiceOut(d);
        return `<div class="practice-row"><div><b>${esc(nameOf(d))}</b><small>${esc(out || `${C.STAGE_LABEL[C.getSpecies(d.speciesId).stage]} · ${d.personality}`)}</small></div>
          ${names.map((n, side) => `<button type="button" data-practice="${d.uid}" data-side="${side}" aria-pressed="false" aria-label="${esc(`${nameOf(d)} ${n}팀`)}"${out ? ' disabled' : ''}>${n}</button>`).join('')}</div>`;
      }).join('');
      step('연습 배틀', `<p class="hint">두 팀에 디지몬을 나누어 넣으세요. 한 팀은 ${C.PRACTICE_MAX}마리까지, 수가 달라도 됩니다. 누른 순서대로 출전합니다.</p>
        <p class="hint">배틀 횟수·승률·HP·상금에는 아무것도 남지 않습니다.</p>
        <div class="practice-list">${rows}</div><p id="practice-status" class="hint" role="status"></p>`, { back: formatStep, next: practiceLobby, label: '로비로 이동' });
      const buttons = [...body().querySelectorAll('[data-practice]')];
      const show = () => {
        for (const b of buttons) {
          const side = Number(b.dataset.side), order = practice.sides[side].indexOf(Number(b.dataset.practice));
          b.setAttribute('aria-pressed', String(order >= 0));
          b.textContent = order >= 0 ? `${names[side]} ${order + 1}` : names[side];
        }
        const problem = C.practiceProblem(...practice.sides);
        primary().disabled = !!problem;
        body().querySelector('#practice-status').textContent = problem || `${names[0]} ${practice.sides[0].length}마리 vs ${names[1]} ${practice.sides[1].length}마리`;
      };
      for (const b of buttons) b.onclick = () => {
        const uid = Number(b.dataset.practice), mine = practice.sides[Number(b.dataset.side)], had = mine.includes(uid);
        if (!had && mine.length >= C.PRACTICE_MAX) return;
        practice.sides = practice.sides.map(list => list.filter(x => x !== uid));
        if (!had) practice.sides[Number(b.dataset.side)].push(uid);
        show();
      };
      show();
    }
    function practiceLobby() {
      const teams = practice.sides.map(list => list.map(uid => getSave().digimon.find(d => d.uid === uid)).filter(Boolean));
      const card = (d, i) => `<li>${portrait(d)}<b>${i + 1}. ${esc(nameOf(d))}</b><div class="entry-tactics" role="group" aria-label="${esc(nameOf(d))} 작전">${tactics.map(t =>
        `<button type="button" data-tactic="${d.uid}" data-mode="${t}" aria-pressed="${(d.tactic ?? '일반') === t}">${t}</button>`).join('')}</div></li>`;
      const picked = practice.map === null ? '' : String(practice.map);
      step('연습 배틀 로비', `${titlePlate({ practice: true }, '연습 배틀')}<p class="hint">${teams[0].length} vs ${teams[1].length} · ${practice.map === null ? '경기장 무작위' : esc(C.BATTLE_MAPS[practice.map].name)} · 기록에 남지 않음</p>
        <div class="entry-map-pick" role="group" aria-label="경기장 고르기"><b>경기장</b>${[['', '무작위'], ...C.BATTLE_MAPS.map(m => [String(m.id), m.name])].map(([id, name]) => `<button type="button" data-practice-map="${id}" aria-pressed="${picked === id}">${esc(name)}</button>`).join('')}</div>
        <div class="entry-teams">${teams.map((list, side) => `<section><h3>${C.PRACTICE_TEAMS[side]}팀</h3><ol>${list.map(card).join('')}</ol></section>`).join('')}</div>`,
      { back: practiceStep, label: '배틀 시작', next: () => {
        const [blue, red] = practice.sides;
        if (C.practiceProblem(blue, red) || [...blue, ...red].some(uid => { const d = getSave().digimon.find(x => x.uid === uid); return !d || practiceOut(d); })) return practiceStep();
        const map = practice.map === null ? C.battleMapFor(undefined, Math.random) : C.BATTLE_MAPS[practice.map];
        start({ title: '연습 배틀', format: C.PRACTICE_MAX, prize: 0, practice: { red: [...red] } }, [...blue], { map });
      } });
      for (const b of body().querySelectorAll('[data-practice-map]')) b.onclick = () => { practice.map = b.dataset.practiceMap === '' ? null : Number(b.dataset.practiceMap); practiceLobby(); };
      bindTactics();
    }

    // ---------- 통신 대전 (팀 코드 교환, src/core/link-battle.ts) ----------
    const LINK_STORE = 'champion-link-v1'; // 테이머 이름·마지막 코드 (저장 데이터와 따로 둔다)
    const linkPrefs = () => { try { return JSON.parse(localStorage.getItem(LINK_STORE) || '{}') || {}; } catch { return {}; } };
    const saveLinkPrefs = patch => { try { localStorage.setItem(LINK_STORE, JSON.stringify({ ...linkPrefs(), ...patch })); } catch { /* 이번 접속만 */ } };
    const linkReward = '친선 경기 · 배틀 수·승수·HP·상금 변화 없음';

    function linkStep(error = '') {
      const last = linkPrefs().lastCode || '';
      step('통신 대전', `${noticeHtml(error)}
        ${openFriends ? '<div class="menu-list"><button type="button" data-open-friends><b>친구와 배틀</b><small>테이머 코드로 친구를 추가하고 대표 팀과 겨룹니다 (로그인 필요)</small></button></div>' : ''}
        <section class="battle-opponent-group"><h3>상대 팀 코드로 배틀</h3>
          <p class="hint">친구가 보낸 코드(DCT1-로 시작)를 붙여넣어 주세요. 친구 팀은 작전대로 자동으로 싸웁니다.</p>
          <textarea id="link-code" rows="3" spellcheck="false" autocomplete="off" placeholder="DCT1-…" style="width:100%;font-family:monospace">${esc(last)}</textarea>
          <div class="menu-list"><button type="button" data-link-read><b>상대 팀 확인</b><small>팀 인원에 맞춰 내 디지몬을 고릅니다</small></button></div></section>
        <section class="battle-opponent-group"><h3>내 팀 코드 만들기</h3>
          <p class="hint">출전할 디지몬을 골라 코드를 만들고, 메신저로 친구에게 보내 주세요.</p>
          <div class="menu-list"><button type="button" data-link-export="1"><b>1마리 팀</b><small>1 vs 1</small></button>
          <button type="button" data-link-export="3"><b>3마리 팀</b><small>3 vs 3 · 고른 순서대로 출전</small></button></div></section>
        <p class="hint">${linkReward}. 코드에는 디지몬의 종·성격·작전·능력치·내성만 담깁니다.</p>`, { back: formatStep });
      if (openFriends) body().querySelector('[data-open-friends]').onclick = () => openFriends();
      body().querySelector('[data-link-read]').onclick = () => {
        const code = body().querySelector('#link-code').value;
        const read = C.decodeLinkTeam(code);
        if (!read.ok) return linkStep(read.error);
        saveLinkPrefs({ lastCode: code.trim() });
        const { team: rival } = read, size = rival.members.length;
        if (format !== size || offer?.setup?.exportCode) roster.length = 0; // 코드 만들 때 고른 팀이 배틀 출전으로 넘어가지 않게
        format = size;
        prepared = undefined;
        offer = { group: '통신 대전', name: `${rival.tamer}의 팀`, opponent: rival.tamer, members: rival.members, reward: linkReward,
          key: `link:${code.trim()}`, setup: { title: `통신 대전 · ${rival.tamer}`, format: size, prize: 0, link: rival } };
        rosterStep();
      };
      for (const button of body().querySelectorAll('[data-link-export]')) button.onclick = () => {
        const size = Number(button.dataset.linkExport);
        if (format !== size) roster.length = 0;
        format = size;
        offer = { name: `내 팀 코드 (${size}마리)`, key: `export:${size}`, reward: linkReward, setup: { title: '내 팀 코드', format: size, prize: 0, exportCode: true } };
        rosterStep();
      };
    }

    function exportStep() {
      const issue = teamProblem();
      if (issue) return rosterStep(issue);
      const name = linkPrefs().tamer || getSave().tamerName || '';
      const codeOf = tamer => C.encodeLinkTeam(team(), tamer, C.tamerBonusPercent(getSave()));
      step('내 팀 코드', `<p class="entry-match">${esc(team().map(nameOf).join(' → '))}</p>
        <label>테이머 이름 <input id="link-tamer" maxlength="${C.LINK_NAME_MAX}" value="${esc(name)}" placeholder="친구에게 보일 이름"></label>
        <textarea id="link-out" rows="4" readonly spellcheck="false" style="width:100%;font-family:monospace">${esc(codeOf(name))}</textarea>
        <div class="menu-list"><button type="button" data-link-copy><b>코드 복사</b><small>메신저에 붙여넣어 보내 주세요</small></button></div>
        <p id="link-copy-status" class="hint" role="status"></p>
        <p class="hint">지금 작전·능력치가 담깁니다. 훈련으로 강해지면 코드를 다시 만들어 보내 주세요.</p>`,
      { back: () => rosterStep(), label: '닫기', next: () => linkStep() });
      const input = body().querySelector('#link-tamer'), out = body().querySelector('#link-out'), status = body().querySelector('#link-copy-status');
      input.oninput = () => { saveLinkPrefs({ tamer: input.value }); out.value = codeOf(input.value); };
      body().querySelector('[data-link-copy]').onclick = async () => {
        try { await navigator.clipboard.writeText(out.value); status.textContent = '복사했습니다.'; }
        catch { out.select(); status.textContent = '코드를 선택해 두었습니다. Ctrl+C(길게 눌러 복사)로 복사해 주세요.'; }
      };
    }

    // 도전을 받은 직후: 형식·상대 고르기 없이 그 도전의 출전 디지몬 고르기부터 (닫으면 도전은 사라진다 — game.js)
    const rival = challengeOnly && challengeChoice(getSave());
    if (rival) { format = rival.setup.format; offer = rival; rosterStep(); }
    else if (friend) { // 친구 화면에서 고른 친구의 대표 팀 (friends-view.js). 상대 수까지 1마리부터 나갈 수 있다
      format = friend.team.members.length;
      offer = { group: '통신 대전', name: `${friend.name}의 대표 팀`, opponent: friend.name, members: friend.team.members, reward: linkReward, key: `friend:${friend.code}`,
        setup: { title: `친선 배틀 · ${friend.name}`, format, prize: 0, link: friend.team, friend: friend.code } };
      rosterStep();
    } else formatStep();
  };
})(window);
