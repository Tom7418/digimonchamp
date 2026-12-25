'use strict';

(function (root) {
  // 난이도 별: 레벨 수만큼 별을 그리고, 별이 많으면 두 줄로 나눈다(색은 1~5번째 별마다, 6번째부터 빨강). 육성 화면 타이틀 칸도 같이 쓴다
  root.difficultyStarsHtml = function (level) {
    const firstRow = level < 3 ? level : Math.ceil(level / 2);
    const stars = n => `<span class="entry-free-star-row">${Array.from({ length: n }, (_, i) =>
      `<span data-star-color="${Math.min(i + 1, 5)}">★</span>`).join('')}</span>`;
    return `<span class="entry-free-rank" role="img" aria-label="상대 팀 레벨 ${level} (별 ${level}개)" title="상대 팀 레벨 Lv${level}">
        <span aria-hidden="true">RANK</span>
        <span class="entry-free-stars" aria-hidden="true">${stars(firstRow)}${level > firstRow ? stars(level - firstRow) : ''}</span>
      </span>`;
  };
  // 프리 배틀 상대 판 (원작 training/schedule_obj_main 셀 + team_list_plate_scene.nxr 배치, tools/extract_battle_plate.py — 형규 지정 2026-12-25).
  // 판 200×48의 가운데(99, 24) 기준 좌표. 별 n번째 x = −50 + 4n, 홀수 y 1·짝수 y 6, 색 = (n−1)÷2 (arm9 0x02088380),
  // 판 색 = (별 수 − 1)÷2 (초록·파랑·보라·빨강·금색), 돈은 다섯 자리에 앞 0 없이
  const PLATE = 'assets/ui/battle-plate/', PW = 200, PH = 48, PCX = 99, PCY = 24;
  const platePart = (src, x, y, w, h) => `<img class="entry-plate-part" src="${PLATE}${src}.png?v=0.45.0" alt="" style="left:${((PCX + x) / PW * 100).toFixed(3)}%;top:${((PCY + y) / PH * 100).toFixed(3)}%;width:${(w / PW * 100).toFixed(3)}%">`;
  root.battlePlateHtml = function (band, level, prize) {
    const stars = Array.from({ length: Math.max(0, Math.min(10, level)) }, (_, i) => platePart(`star_${(i >> 1) + 1}`, -50 + 4 * (i + 1), i % 2 ? 6 : 1, 8, 8));
    // 원작 판은 다섯 자리. 타이틀 상금은 여섯 자리(최대 880,000)까지 있어 웹판은 한 칸 왼쪽으로 늘리고 동전을 붙여 옮긴다
    const money = String(Math.max(0, Math.min(999999, Math.round(prize ?? 0)))).padStart(5, ' ');
    const first = 55 - 9 * (money.length - 1), coinX = money.length > 5 ? -1 : 4;
    const digits = [...money].map((ch, i) => (ch === ' ' ? '' : platePart(`digit_${ch}`, first + 9 * i, -1, 16, 16)));
    return `<img class="entry-plate-bg" src="${PLATE}plate_${band}.png?v=0.45.0" alt=""><span class="entry-plate-parts" aria-hidden="true">${platePart('rank', -78, 0, 32, 16)}${stars.join('')}${platePart('coin', coinX, 0, 16, 16)}${digits.join('')}${platePart('bit', 65, -1, 24, 16)}</span>`;
  };

  root.openBattleEntry = function ({ C, getSave, showModal, $, esc, nameOf, canFight, prepare, start, persist, challengeOnly = false }) {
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
    function formatStep(notice = '') {
      if (titleRoute) resetSelection();
      titleRoute = false;
      step('배틀 형식 선택', `${noticeHtml(notice)}<div class="battle-format-options">
        ${formatCard(1, ['아구몬'], ['파닥몬'])}
        ${formatCard(3, ['가오몬', '아구몬', '파닥몬'], ['브이몬', '팔몬', '피요몬'])}
        <button type="button" class="entry-title-option" data-title-route><b>타이틀 매치</b><span>경기 규정에 맞춰 출전</span></button>
        <button type="button" class="entry-title-option" data-link-route><b>통신 대전</b><span>친구와 팀 코드를 주고받아 배틀</span></button></div>`);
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

    // 타이틀 매치 판: 프리 배틀과 같은 원작 판 그림 (별 개수 = core titleDifficulty, 웹판 표시 — 형규 지정 2026-12-25).
    // 판의 돈 = 이기면 받는 상금(예선·본선은 우승 상금, 오늘 반복 상금을 다 받았으면 0). 참가 체크는 육성 화면 오른쪽 '타이틀' 칸에서 한다
    function titlePlatePrize(save, match) {
      if (match.id === 'prelim') return C.PRELIM_PRIZE;
      if (match.id === 'final') return C.CHAMP_PRIZE;
      return C.titleRepeatPrizesLeft?.(save, match.id) === 0 ? 0 : match.prize;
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
        <h3 id="entry-free-heading">프리 배틀</h3>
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
        const matches = choices.flatMap((choice, i) => {
          if (choice.group !== group) return [];
          const { setup } = choice, level = Math.max(1, Math.min(10, C.titleDifficulty?.(setup.match.id, setup.match.format) ?? 1));
          const meta = [`${setup.format} vs ${choice.members?.length ?? setup.foes ?? setup.format}`, choice.opponent, speciesList(choice.members) || '상대 편성은 로비에서 공개', reward(choice),
            setup.match?.fee ? `참가비 ${bits(setup.match.fee)}` : '', choice.limits].filter(Boolean).map(esc).join(' · ');
          return [`<div class="entry-title-item"><button type="button" class="entry-plate" data-opponent="${i}" data-rank-band="${Math.ceil(level / 2)}"${choice.closed ? ' disabled' : ''}
            aria-label="${esc(`${choice.name} · 난이도 별 ${level}개 · ${reward(choice)}`)}">${root.battlePlateHtml(Math.ceil(level / 2), level, titlePlatePrize(getSave(), setup.match))}<b class="entry-plate-name">${esc(choice.name)}</b></button>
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
      step('출전 디지몬 선택', `<p class="entry-match">${esc(offer.name)}</p>
        <p class="hint">디지몬 ${format}마리를 골라 주세요.${format === 3 ? ' 선택한 순서대로 출전합니다.' : ''}</p>
        ${error ? `<p class="entry-issue" role="status">${esc(error)}</p>` : ''}
        <div class="battle-roster">${cards || '<p class="hint">사육 중인 디지몬이 없습니다.</p>'}</div>
        <p id="entry-roster-status" class="hint" role="status"></p>`,
      offer.setup.exportCode ? { back: linkStep, next: exportStep, label: '팀 코드 만들기' } : { back: challengeOnly && offer.setup.rival ? undefined : offer.setup.link ? linkStep : opponentStep, next: lobbyStep, label: '로비로 이동' });

      const buttons = [...body().querySelectorAll('[data-entrant]')];
      function updateSelection() {
        for (const b of buttons) {
          const order = roster.indexOf(Number(b.dataset.entrant));
          b.classList.toggle('active', order >= 0);
          b.setAttribute('aria-pressed', String(order >= 0));
          b.querySelector('.roster-order').textContent = order >= 0 ? `${order + 1}. ` : '';
        }
        primary().disabled = roster.length !== format;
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

    function teamProblem() {
      return roster.length !== format ? `디지몬 ${format}마리를 선택해 주세요.` : team().map(eligibility).find(Boolean) || '';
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
      step('배틀 로비', `<p class="entry-match">${esc(offer.name)}</p><p class="hint">${format} vs ${foes.length} · ${esc(map?.name ?? '훈련장')}${element ? ` <span class="entry-field-element">${esc(element)} 필드</span>` : ''} · ${fee ? '참가비 ' + bits(fee) : '무료 출전'} · ${esc(reward(offer))}</p>
        <div class="entry-teams"><section><h3>내 팀</h3><ol>${allies}</ol></section><section><h3>${esc(prepared.opponent || offer.opponent || '상대 팀')}</h3><ol>${enemies}</ol></section></div>`,
      { back: () => rosterStep(), label: '배틀 시작', next: () => {
        const unavailable = offerProblem(offer);
        if (unavailable && challengeOnly && offer.setup.rival) return rivalGone();
        if (unavailable) return opponentStep(unavailable);
        const invalid = teamProblem();
        if (invalid) return rosterStep(invalid);
        start(offer.setup, [...roster], prepared);
      } });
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

    // ---------- 통신 대전 (팀 코드 교환, src/core/link-battle.ts) ----------
    const LINK_STORE = 'champion-link-v1'; // 테이머 이름·마지막 코드 (저장 데이터와 따로 둔다)
    const linkPrefs = () => { try { return JSON.parse(localStorage.getItem(LINK_STORE) || '{}') || {}; } catch { return {}; } };
    const saveLinkPrefs = patch => { try { localStorage.setItem(LINK_STORE, JSON.stringify({ ...linkPrefs(), ...patch })); } catch { /* 이번 접속만 */ } };
    const linkReward = '친선 경기 · 배틀 수·승수·HP·상금 변화 없음';

    function linkStep(error = '') {
      const last = linkPrefs().lastCode || '';
      step('통신 대전', `${noticeHtml(error)}
        <section class="battle-opponent-group"><h3>상대 팀 코드로 배틀</h3>
          <p class="hint">친구가 보낸 코드(DCT1-로 시작)를 붙여넣어 주세요. 친구 팀은 작전대로 자동으로 싸웁니다.</p>
          <textarea id="link-code" rows="3" spellcheck="false" autocomplete="off" placeholder="DCT1-…" style="width:100%;font-family:monospace">${esc(last)}</textarea>
          <div class="menu-list"><button type="button" data-link-read><b>상대 팀 확인</b><small>팀 인원에 맞춰 내 디지몬을 고릅니다</small></button></div></section>
        <section class="battle-opponent-group"><h3>내 팀 코드 만들기</h3>
          <p class="hint">출전할 디지몬을 골라 코드를 만들고, 메신저로 친구에게 보내 주세요.</p>
          <div class="menu-list"><button type="button" data-link-export="1"><b>1마리 팀</b><small>1 vs 1</small></button>
          <button type="button" data-link-export="3"><b>3마리 팀</b><small>3 vs 3 · 고른 순서대로 출전</small></button></div></section>
        <p class="hint">${linkReward}. 코드에는 디지몬의 종·성격·작전·능력치·내성만 담깁니다.</p>`, { back: formatStep });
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
      const name = linkPrefs().tamer || '';
      const codeOf = tamer => C.encodeLinkTeam(team(), tamer);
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
    else formatStep();
  };
})(window);
