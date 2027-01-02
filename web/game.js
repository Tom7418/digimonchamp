'use strict';
// 디지몬 챔피언십 웹판 화면.
// 게임 규칙(사육·진화·배틀·타이틀·상점)은 web/core.js(ChampCore, src/core에서 빌드)를 그대로 쓰고,
// 이 파일은 화면 그리기, 입력, 저장만 담당한다. 시간: 현실 4초 = 게임 10분(원작 400ms/분, 2026-12-28).
(() => {
  const C = window.ChampCore;
  const animations = window.createAnimationPlayer(window.DIGIMON_ANIMATIONS);
  const battleBackdrop = window.createBattleMapRenderer();
  const L = window.CageLayout;
  // '#id' 하나로 찾는 요소는 기억해 둔다(형규 지정 2026-12-26 최적화: 프레임마다 #modal 등을 수십 번 찾았다).
  // 다시 그려져 문서에서 빠진 요소면 새로 찾는다
  const byId = new Map();
  const $ = (s) => {
    if (s.charCodeAt(0) === 35 && /^#[\w-]+$/.test(s)) {
      const hit = byId.get(s);
      if (hit?.isConnected) return hit;
      const el = document.querySelector(s);
      if (el) byId.set(s, el); else byId.delete(s);
      return el;
    }
    return document.querySelector(s);
  };
  const KEY = window.SaveBackup.slot;
  let cageEditing = false; // 케이지 편집 화면인지 (board.onEditChange가 바꾼다. board가 만들어지기 전에도 render가 읽을 수 있게 따로 둔다)
  let boardRef = null, lastUnlockCredits = null; // render가 케이지 편집 단추(해금 칸 수)를 다시 맞출 때 쓴다
  let capacityWarned = false; // 사육 용량 초과 토스트를 한 번만
  let schedSeason = null; // 오른쪽 타이틀 칸 스케줄에서 보고 있는 계절 (null = 이번 계절, 저장하지 않음)
  let schedOpen = null; // 스케줄에서 눌러 설명을 펼친 타이틀 id
  const pendingNames = []; // 사냥에서 잡아 와 이름을 지을 디지몬 uid
  // 예전 '원본 투척 효과 불러오기'가 브라우저에 담아 둔 원본 파일 사본. 이제 변환한 그림을 함께 배포하므로 지운다.
  try { localStorage.removeItem('champion-battle-lob-files-v1'); } catch { /* 저장소를 쓸 수 없는 환경 */ }
  // 타이틀 화면의 '이어서'용: 페이지를 열 때 저장이 있었는가
  const hadSave = (() => {
    try {
      return !!localStorage.getItem(KEY);
    } catch {
      return false;
    }
  })();
  // 육성과 사냥의 게임 시계는 같은 엔진 배율을 사용한다.
  const huntEquipmentArt=window.createHuntEquipmentRenderer();
  // 사냥 로프 원본 그림 (궤적 입자·고리 닫힘·줄 마디, web/hunt-rope-art.js). 없으면 예전 단색 선으로 그린다
  const ropeArt=window.createHuntRopeArt?.();
  const ropeLook=()=>ropeArt?.ropeLook(save?.rope||'digi1');
  const ropeTrail=()=>(hunt.ropeTrail??=ropeArt?.createTrail());
  const MINUTES_PER_SECOND = C.MINUTES_PER_SECOND;
  const pad = (n) => String(n).padStart(2, '0');
  const clamp = (n, a = 0, b = 100) => Math.min(b, Math.max(a, n));
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  // 원본에서 변환한 스프라이트(assets/sprites.js, 이름은 tools/sprite_names.json)를 진화표 한글 이름으로 찾는다.
  // 그림이 없는 종은 종족 색 원 + 이름 첫 글자로 그린다.
  const SPRITE_BY_NAME = Object.fromEntries(window.SPRITES.filter((m) => m.name).map((m) => [m.name, m.id]));
  const FAMILY_COLOR = { 용: '#d9774b', 짐승: '#c9a35b', 물: '#5b9fd9', 새: '#8fc7e8', 벌레풀: '#7fb35a', 기계: '#9aa3ad', 성: '#f0dc8a', 암흑: '#7a5a9a' };
  const START_LAYOUT = [
    { id: 'start-basic', kind: 'free', q: 0, r: 0, rotation: 0 },
    { id: 'start-clinic', kind: 'clinic', q: 2, r: 0, rotation: 0 },
    { id: 'start-field', kind: 'cm02', q: 3, r: 0, rotation: 0 }, // 운동장 (예전 미니 운동장 자리, 형규 지정 2027-01-02)
  ];

  // 217장을 한 번에 받지 않도록 처음 그릴 때 불러온다
  const meta = new Map(window.SPRITES.map((m) => [m.id, m]));
  const assets = new Map();
  let sweepTimer = null;
  function sweepHdSheets() {
    const now = performance.now();
    let active = false;
    for (const [key, item] of assets) {
      if (!item.hdOnly) continue;
      if (now - item.lastUse >= 30000) assets.delete(key);
      else active = true;
    }
    sweepTimer = active ? setTimeout(sweepHdSheets, 10000) : null;
  }
  function asset(id) {
    if (meta.get(id)?.hdOnly) {
      let entry = assets.get(id);
      if (!entry) {
        entry = window.HdSheet.load(meta.get(id));
        assets.set(id, entry);
        if (sweepTimer === null) sweepTimer = setTimeout(sweepHdSheets, 30000);
      }
      entry.lastUse = performance.now();
      return entry;
    }
    if (!assets.has(id) && meta.has(id)) {
      const image = new Image();
      image.src = `assets/${id}.png`;
      const entry = { ...meta.get(id), image };
      // HD 그림(원작 칸의 N배, web/assets/hd/hd-sprites.js 목록)이 있으면 그리기에만 쓴다. 판정·몸 크기는 원래 그림으로 잰다
      const hdScale = window.HD_SPRITES?.[id];
      if (hdScale > 1) {
        const hdImage = window.PixelScale?.markHD(new Image()) ?? new Image();
        hdImage.onerror = () => { entry.hdImage = null; };
        hdImage.src = `assets/hd/${id}.png`;
        Object.assign(entry, { hdImage, hdScale });
      }
      assets.set(id, entry);
    }
    return assets.get(id);
  }

  let save,
    view,
    battle = null,
    paused = false,
    speed = 1,
    lastTime = 0,
    clock = 0,
    huntPrep = null,
    toastTimer,
    effect = null;
  // 진화 결과는 엔진이 먼저 확정한다. 연출은 원본 그림을 재생하는 화면 전용 큐다.
  let evolutionMusic=null;
  const evolutionScene=window.createEvolutionPlayer({
    data:window.EVOLUTION_DATA,dialog:$('#evolution-dialog'),canvas:$('#evolution-canvas'),skipButton:$('#evolution-skip'),
    loadSpecies:id=>spriteOf(id,false),
    valid:uid=>!!digi(uid)&&!digi(uid).isEgg,
    canStart:uid=>!hatching.has(uid), // 오프라인 중 부화→진화했어도 부화부터 보여 준다.
    drawSpecies:(context,id,x,y,scale,white,elapsed,flip=false)=>{
      const spriteId=SPRITE_BY_NAME[C.getSpecies(id).id];
      sprite(context,spriteId,x,y,scale,animations.sample(spriteId,white?'evolving':'idle',elapsed),flip);
    },
    // 진화 음악은 원작처럼 연출이 시작될 때 튼다(예전엔 연출이 끝난 뒤에 틀어 밀려 들렸다). 건너뛰면 끊는다
    onStart:()=>{evolutionMusic?.stop?.();evolutionMusic=globalThis.ChampSound?.play('evolution');},
    onComplete:(event,skipped)=>{
      if(skipped){evolutionMusic?.stop?.();}
      evolutionMusic=null;
      toast(`${C.getSpecies(event.from).name} → ${C.getSpecies(event.to).name} ${event.jogress ? '조그레스' : '진화'}!`);
    },
    onDrain:event=>{
      if(!event)return;
      // 다음 단계까지 이미 충족했다면 그 연출부터 이어간다. 모든 진화가 끝난 뒤 안내를 연다.
      render();
      if(!evolutionScene.busy)save=C.sceneMail(save,C.SCENE_MAIL.evolved); // 원작 진화 안내 0x57 (overlay9_18 0x211A9D0, 처음 한 번)
      persist();
    },
  });
  window.evolutionScene=evolutionScene;
  const trainingFloats = new Map();
  const cageReactions = new WeakMap();
  const farmHealth=window.createHpBars?.({hideFullAfter:5000});

  // ---------- 저장 ----------
  function freshView() {
    return { layout: START_LAYOUT.map((c) => ({ ...c })), storedCages: [], layoutVersion: 6, team: [], selected: 0, logs: [], poops: [], foods: [], tips: {}, entryNoticeRead: null, farmWorld: 2 };
  }
  let retiredField = null; // 옛 저장에서 미니 운동장을 뺐으면 옮길 디지몬·바닥 물건 (사육장을 만든 뒤 자리를 정한다)
  function load() {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY));
      if (raw && raw.save && raw.save.version === 2 && Array.isArray(raw.save.digimon) && raw.save.digimon.length && raw.view) {
        save = C.upgradeSave(raw.save);
        view = { ...freshView(), ...raw.view };
        view.poops=(view.poops||[]).map(({sweeping,...poop})=>poop);
        const removed = (raw.save.cages || []).filter((c) => c in C.REMOVED_CAGES);
        retiredField = L.retireField(view);
        if (removed.length) {
          const refund = C.removedCageRefund(raw.save);
          view.logs.unshift({ time: stamp(), text: `없어진 케이지: ${removed.join('·')}.${retiredField?.swapped ? ' 그 자리에 운동장을 놓았습니다.' : ''}${retiredField?.moved.length ? ' 안에 있던 디지몬은 기본 케이지로 옮겼습니다.' : ''}${refund ? ` 들인 값 ${refund.toLocaleString('ko-KR')} ฿을 돌려드렸습니다.` : ''}` });
        }
        if (raw.save.digimon.some(d => d.statVersion !== 1))
          view.logs.unshift({ time: stamp(), text: '디지몬 능력치를 원작 수치 기준으로 갱신했습니다.' });
        view.farmWorld = raw.view.farmWorld; // 없으면 옛 좌표 → 시작할 때 새 월드 크기로 옮긴다
        // 먹이 좌표 복원은 board 생성과 옛 월드 좌표 변환을 마친 뒤 수행한다.
        // 창을 닫아 둔 동안에는 게임 시간이 흐르지 않는다(형규 지정). 저장한 게임 시간의 누적분을 이어받는다.
        // 예전에는 닫아 둔 시간을 최대 12게임시간까지 반영해, 15시에 닫고 9분 넘게 지나면 켜자마자 하루가 끝났다.
        clock = Math.max(0, Math.min(9.999, Number(view.timeRemainder) || 0));
        return;
      }
    } catch {}
    save = C.freshSave(Date.now());
    view = freshView();
    view.logs.push({ time: stamp(), text: '디지몬 챔피언십 참가 메일이 도착했습니다. 디지에그를 잘 돌봐 주세요.' });
  }
  let hunt = null;
  let huntPractice = null; // 튜토리얼 사냥·육성 중이면 { save: 진짜 저장, logs, director }. 육성은 raising과 진짜 view도 함께
  let skipPersist = false; // 백업 파일을 불러와 다시 여는 동안 지금 상태로 덮어쓰지 않는다
  const TICK_PERSIST_MS = 5000;
  let tickPersistAt = 0, tickPersistDirty = false;
  function persist() { tickPersistDirty = false; return writeLocal(false); }
  function writeLocal(manual) {
    // 로그인 전 타이틀의 임시 알을 새 계정의 실제 기록으로 만들지 않는다.
    if (skipPersist || huntPractice || (!hadSave && titleOpen)) return false; // 사냥 연습 중의 save는 연습용이라 저장하지 않는다
    try {
      save = { ...save, lastSavedAt: Date.now() };
      localStorage.setItem(
        KEY,
        JSON.stringify({
          save,
          view: {
            layout: view.layout,
            storedCages: view.storedCages,
            layoutVersion: view.layoutVersion,
            rankAreaVersion: view.rankAreaVersion,
            rankAreaBackup: view.rankAreaBackup,
            floorItems: view.floorItems,
            openCells: view.openCells,
            team: view.team,
            selected: view.selected,
            logs: view.logs.slice(0, 40),
            poops: view.poops,
            foods: view.foods,
            tips: view.tips,
            entryNoticeRead: view.entryNoticeRead,
            farmWorld: view.farmWorld,
            timeRemainder: clock,
          },
        }),
      );
      $('#save-status').textContent = '브라우저에 자동 저장됨';
      if (!manual && !titleOpen && !hunt && !battle) window.SaveBackup.checkpoint?.();
      return true;
    } catch {
      $('#save-status').textContent = '저장 불가 · 브라우저 저장 설정 확인'; return false;
    }
  }

  // ---------- 상태 도우미 ----------
  // 테이머가 붙인 이름이 있으면 그 이름 (0.51.0), 없으면 종 이름
  const nameOf = (d) => (d.isEgg ? '디지에그' : d.nick || C.getSpecies(d.speciesId).name);
  // 디지에그 그림: 원본처럼 디지에그화 횟수에 따라 e000(처음 흰 알)~e007
  const eggName = (d) => { const i = C.eggSpriteIndex(d.eggs); return i ? '디지에그' + i : '디지에그'; };
  // 위치만 기억하고 개체는 매번 최신 저장에서 읽는다. 진화·부화·팀 재정렬 후에도 UID를 확인한다.
  const teamIndices = new Map();
  function digi(uid) {
    const list = save.digimon;
    const found = list[teamIndices.get(uid)];
    if (found && found.uid === uid) return found;
    teamIndices.clear();
    for (let i = 0; i < list.length; i++) teamIndices.set(list[i].uid, i);
    return list[teamIndices.get(uid)];
  }
  const current = () => digi(view.team[view.selected]?.uid) || save.digimon[0];
  function stamp() {
    if (!save) return '';
    const d = C.dateOf(save.clock);
    return `${d.seasonName} ${d.day}일 ${pad(d.hour)}:${pad(d.minute - d.minute % 10)}`;
  }
  function log(text) {
    view.logs.unshift({ time: stamp(), text });
    view.logs = view.logs.slice(0, 30);
  }
  function toast(t) {
    $('#toast').textContent = t;
    $('#toast').classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $('#toast').classList.remove('show'), 3000);
  }
  function showCageReaction(uid, state, frames) {
    const pet = view.team.find(p => p.uid === uid);
    const digimon = digi(uid);
    if (pet && digimon && !digimon.isEgg) {
      cageReactions.set(pet, { speciesId: digimon.speciesId, state, left: frames / 60 });
    }
  }
  // ---------- 원작 사육장 행동 (overlay9_18 서 있기 → 행동, 2026-12-17 형규 지정) ----------
  // 고른 행동 번호는 그 동작이 끝날 때까지 기억해 두었다가, 가까이 온 친구 디지몬이 따라 한다(0x0211A00C)
  const farmActions = new WeakMap(), farmJumps = new WeakMap();
  function farmActionOf(q) { const a = farmActions.get(q); return a && a.until > performance.now() ? a.action : null; }
  // 개체 상태가 새 객체로 바뀌면 새 판단 함수를 쓴다. 행동이나 난수 결과는 기억하지 않는다.
  const farmDeciders = new WeakMap();
  function farmDecider(d) {
    const cached = farmDeciders.get(d);
    if (cached) return cached;
    const decide = (p, cage) => {
      const mates = view.team.filter(q => q !== p && q.cageId === p.cageId).map(q => {
        const o = digi(q.uid);
        return o && !o.isEgg && !o.dying && !board.isDragging(o.uid) ? { speciesId: o.speciesId, x: q.x, y: q.y, action: farmActionOf(q), moving: board.petMoving(q), reach: 3 * bodySize(q).half, pet: q } : null;
      }).filter(Boolean);
      const core = C.getCage(d.cage);
      const plan = C.pickFarmPlan(Math.random, d, core && C.hasOriginalCapacity(core) ? core.no : null, p, mates);
      if (plan.kind === 'run' && plan.follow) return { ...plan, follow: plan.follow.pet };
      if (plan.kind !== 'action') return plan;
      const a = C.FARM_ACTIONS[plan.action];
      if (plan.face) p.direction = plan.face.x > p.x ? 1 : -1;
      if (a.kind === 'jump') {
        // 행동 5 = 상태 13 제자리 뛰기(고산 시설 명령). 웹판 훈련의 고산 뛰기 그림을 한 번 재생한다
        farmJumps.set(p, { elapsed: 0, speciesId: d.speciesId });
        farmActions.set(p, { action: plan.action, until: performance.now() + 1000 });
        return { kind: 'pause', seconds: (31 + 19 + 1) / 60 + 0.28 };
      }
      const id = animationId(d), state = a.seq == null ? 'idle' : `seq_${a.seq}`;
      const seconds = a.frames > 0 ? a.frames / 60 : Math.max(0.2, animations.duration?.(id, state) ?? 1);
      if (a.seq != null) showCageReaction(d.uid, state, seconds * 60);
      farmActions.set(p, { action: plan.action, until: performance.now() + seconds * 1000 });
      if (C.farmActionStress(plan.action)) save = C.applyFarmActionStress(save, d.uid, plan.action);
      return { kind: 'pause', seconds };
    };
    decide.idleSeconds = () => C.farmIdleSeconds(Math.random);
    farmDeciders.set(d,decide);
    return decide;
  }
  const forecastReady = new Set(); // 훈련을 마치고 아직 만지지 않은 디지몬
  function logEvent(e) {
    const n = (id) => C.getSpecies(id).name;
    // 로스트·디지에그화·용량 오버 장면의 처음 한 번 안내(원작 0x58·0x59·0x5C)는 육성 화면이 메일을 볼 때 보낸다
    const scene = C.sceneMailOf(e); if (scene !== undefined) sceneMails.add(scene);
    if (e.type === 'trained') {
      forecastReady.add(e.uid); // 훈련 직후 만지면 진화 예고 (원작 배우 +0x454)
      // 엔진이 확정한 실제 변화량을 마리별로 표시해 동시 훈련도 서로 덮어쓰지 않는다.
      trainingFloats.set(e.uid, {lines:e.changes.split(', '),elapsed:0});
      return log(`${e.name}(은)는 ${e.changes}`);
    }
    // 화면이 멈춘 동안 동물원·목장 똥은 엔진이 바로 치우므로(autoCareFallback) 그림을 놓지 않는다
    if (e.type === 'poop') { if (!(digi(e.uid)?.poop > 0)) return; globalThis.ChampSound?.play('poop'); return dropPoop(e.uid); } // 원작 TRAINING_SE_037_2
    if (e.type === 'hatched') {
      // 원본 디지에그 그림의 두 번째 동작(금이 가고 갈라지며 빛이 퍼지는 9칸)을 재생한 뒤 새 디지몬을 보여 준다
      hatching.set(e.uid, 0);
      globalThis.ChampSound?.play('hatch');
      asset(SPRITE_BY_NAME[n(e.to)]);
      log(`디지에그가 부화해 ${n(e.to)}이(가) 태어났습니다!`);
    }
    else if (e.type === 'routes') {
      routeMedalNews(e.species);
    }
    else if (e.type === 'evolved') {
      log(e.memory ? `✦ 기억 진화! ${n(e.from)}이(가) 예전 생의 모습 ${n(e.to)}(으)로 진화했습니다!` : `✦ ${n(e.from)}이(가) ${n(e.to)}(으)로 진화했습니다!`);
      if (e.mega) megaLogNews(n(e.to), e.mega);
      evolutionScene.enqueue(e);
    } else if (e.type === 'egg' && e.reason === 'manual') {
      log(e.partner ? '조그레스 짝도 디지에그로 돌아갔습니다.' : `${n(e.from)} → 디지에그 (직접 선택)`);
    } else if (e.type === 'egg' && e.reason === 'sick') {
      log(`${n(e.from)}이(가) 빈사 상태로 방치되어 쓰러졌습니다… 디지에그로 돌아갔습니다.`);
      toast(`${n(e.from)} → 디지에그`);
    } else if (e.type === 'egg') log(`${n(e.from)}이(가) 수명을 다해 디지에그로 돌아갔습니다.`);
    else if (e.type === 'lost') {
      log(`${e.name}을(를) 잃었습니다… (${e.reason})`);
      toast(`${e.name} 로스트…`);
    }
    else if (e.type === 'sick') {
      log(`${e.name}이(가) 병에 걸렸습니다. 약(주사기)을 선택하고 디지몬을 터치하세요. (페널티 +1)`);
      toast(`${e.name} 발병!`);
      globalThis.ChampSound?.play('sick'); // 원작 DIGI_SE_032_4 (음원이 있을 때만)
    } else if (e.type === 'injured') {
      log(`${e.name}이(가) 훈련하다 다쳤습니다. 상처약을 선택하고 디지몬을 터치하세요.`);
      toast(`${e.name} 부상!`);
      globalThis.ChampSound?.play('sick');
    } else if (e.type === 'dying') {
      const fix = e.cause === 'sick' ? '약(주사기)으로 병을' : e.cause === 'injured' ? '상처약으로 부상을' : e.cause === 'hp' ? '양호실에서 쉬게 해 HP를' : '먹이로 배고픔을';
      log(`${e.name}이(가) 빈사 상태가 되었습니다! 움직이지 못합니다. ${fix} 고치세요. 계속 내버려두면 로스트됩니다.`);
      toast(`${e.name} 빈사!`);
    } else if (e.type === 'revived') {
      log(`${e.name}이(가) 빈사 상태에서 회복했습니다.`);
      toast(`${e.name} 회복`);
    } else if (e.type === 'grumble') {
      // 원본 불만 반응 18(스트레스 +1). 문구는 웹판
      showCageReaction(e.uid, 'eyesClosed', 30); // overlay18 0x2118FF4: NANR 1, 30프레임
      const why = { dirty: '케이지가 더러워', crowded: '케이지 정원이 넘쳐', lonely: '혼자 있는 게 무서워', cramped: '케이지가 비좁아' }[e.reason];
      log(`${e.name}: ${why} 스트레스를 받고 있습니다.`);
    } else if (e.type === 'relieved') {
      // 원본 반응 9(스트레스 -1). 문구는 웹판
      for (const uid of e.uids) showCageReaction(uid, 'cheering', 70); // 0x2118EB0: NANR 30, 70프레임
      log(`케이지가 깨끗해져 ${e.uids.map((u) => digi(u) ? C.getSpecies(digi(u).speciesId).name : '').filter(Boolean).join('·')}(이)가 기뻐합니다.`);
    } else if (e.type === 'petted') {
      const p = view.team.find((x) => x.uid === e.uid);
      if (p) startCareFx('pet', p, true);
      log(`${e.name}(은)는 쓰다듬어 주자 마음이 편해졌다.`);
    } else if (e.type === 'extended') {
      if (e.reason === 'bond') hintMails.add(e.uid); // 궁극체 힌트 편지 (원본 0x2116914). 메일함이 비면 checkSchedule이 보낸다
      // 원본 +0x4C 수명 연장 (랭크 때문에 못 한 진화, 또는 수명이 다할 때 유대·배틀 조건 — 웹판 유대 70 + 세대별 배틀). 알림·기록은 띄우지 않는다 (형규 지정 2026-12-19)
    } else if (e.type === 'blocked')
      log(
        e.reason === 'rank'
          ? `${e.name}: 진화하지 못했습니다. 테이머 랭크가 부족합니다.`
          : `${e.name}: 사육 용량이 부족해 진화하지 못했습니다.`,
      );
  }

  // 화면용 목록(view.team)을 규칙 엔진의 디지몬 목록과 맞추고, 들어간 시설을 엔진의 케이지로 반영한다.
  // 새 디지몬은 사육장 가운데쯤에 나타난다 (월드 좌표, cage-editor.js)
  // 새로 들어온 디지몬(첫 알·사냥 포획·저장에 위치가 없는 개체)은 기본 케이지 가운데에 바로 둔다 (형규 지정 2026-12-04).
  // 예전에는 사육장 한가운데에 놓았다가 가까운 케이지로 튕겨 들어가 '떨어져 튕기는' 것처럼 보였다.
  function spawnPet(uid, n) {
    const home = board.homePoint?.(n);
    if (home) return { uid, x: home.x, y: home.y, target: home.x, direction: 1, cageId: home.cageId, cage: home.cage, cagePosition: home.cagePosition };
    const r = board.roam, cx = (r.x0 + r.x1) / 2, cy = (r.y0 + r.y1) / 2;
    const x = cx - 220 + ((n * 97) % 440), y = cy - 60 + ((n * 53) % 140);
    return { uid, x, y, target: x, direction: 1, cageId: null, cage: 'free' };
  }
  function syncTeam() {
    // 대개 매 분 같은 순서다. 포획·로스트·재정렬 때만 UID로 자리를 다시 맞춘다.
    const team = save.digimon;
    if (view.team.length !== team.length || team.some((d, i) => view.team[i].uid !== d.uid)) {
      const old = new Map(view.team.map(p => [p.uid, p]));
      let fresh = old.size;
      view.team = team.map(d => old.get(d.uid) || spawnPet(d.uid, fresh++));
    }
    view.selected = clamp(view.selected, 0, view.team.length - 1);
    if (view.pickedUid != null && !view.team.some(p => p.uid === view.pickedUid)) view.pickedUid = null;
    // 케이지 이동은 순서가 그대로여도 확인한다. 변경이 생겨야만 저장 배열을 복사한다.
    let moved;
    for (let i = 0; i < team.length; i++) {
      const d = team[i], pet = view.team[i];
      const next = C.relocate(d, (pet.cageId && L.types[pet.cage]?.core) || '기본 케이지', pet.cageId ?? null);
      if (next === d) continue;
      (moved ??= team.slice())[i] = next;
      if (next.cageInstance === d.cageInstance) continue;
      pet.enteredAt = Date.now(); // 조그레스 케이지에 먼저 넣은 쪽이 몸
      if (d.cageInstance !== undefined) {
        delete pet.training;
        const why = C.trainingBlocker(next);
        if (why) toast(`${nameOf(next)}: ${why}`);
      }
    }
    if (moved) save = { ...save, digimon: moved };
  }

  // ---------- 케이지 규칙 연결 ----------
  // 케이지 공간은 테이머 랭크에 따라 늘어나고(레드 테이머 16칸), 새 시설은 상점에서 산 것만 한 개씩 설치할 수 있다.
  L.space = () => C.cageSpaceOf(save);
  // 해금한 칸(형규 지정 2026-12-05): 랭크가 올라 늘어난 칸 수만큼 유저가 케이지 편집에서 잠긴 칸을 골라 연다.
  // 목록이 없는 저장(예전 저장·새 게임·백업 복원)은 지금 랭크 칸 수만큼 예전 순서(왼쪽 위부터)로 채워 보이는 모습이 그대로다
  L.open = () => (Array.isArray(view.openCells) ? view.openCells : (view.openCells = L.firstCells(C.cageSpaceOf(save))));
  // 정원 표시와 과밀 판정이 같은 엔진 값을 사용하도록 연결한다.
  for(const type of Object.values(L.types))type.capacity=C.getCage(type.core).capacity;
  L.canPlace = (item, items) => {
    const t = L.types[item.kind];
    if (item.kind === 'free') return true;
    return save.cages.includes(t.core) && !items.some((c) => c.kind === item.kind);
  };
  const usedCells = () => view.layout.reduce((n, c) => n + L.cells(c).length, 0);

  // ---------- 그리기 (DOM) ----------
  // 매 게임 분마다 다시 그리므로, 내용이 바뀐 경우에만 교체해 누르는 중인 버튼이 사라지지 않게 한다
  const htmlCache = new Map();
  function setHtml(sel, html) {
    if (htmlCache.get(sel) === html) return;
    htmlCache.set(sel, html);
    $(sel).innerHTML = html;
    return true;
  }
  // 훈련 완료와 시계 갱신 때 값이 같은 텍스트 노드까지 교체하면 레이아웃이 다시 계산된다.
  function setText(sel, text) {
    const node = $(sel);
    if (node.textContent !== text) node.textContent = text;
  }
  // 최근 여덟 줄만 보관한다. 같은 배열 안에서 문구가 바뀌어도 감지하도록 값만 비교한다.
  const journalRows = [];
  function renderJournal(logs) {
    const count = Math.min(8, logs.length);
    while (journalRows.length > count) journalRows.pop().row.remove();
    for (let i = 0; i < count; i++) {
      const log = logs[i];
      let line = journalRows[i];
      if (!line) {
        const row = document.createElement('li');
        const time = document.createElement('time'), message = document.createElement('span');
        row.append(time, message);
        $('#journal').append(row);
        line = { row, time, message };
        journalRows.push(line);
      }
      if (line.stamp !== log.time) line.time.textContent = line.stamp = log.time;
      if (line.text !== log.text) line.message.textContent = line.text = log.text;
    }
  }
  function checkReadyEvolutions() {
    const result=C.evaluateEvolutions(save);
    save=result.save;
    result.events.forEach(logEvent);
  }
  // ---------- 조그레스 (웹판, docs/jogress.md) ----------
  // 조그레스 케이지에 짝이 맞는 두 마리가 함께 있으면 묻는다. '나중에'면 둘 중 하나를 뺄 때까지 다시 묻지 않는다
  const jogressKey = (p) => `${p.cage}:${[...p.uids].sort((a, b) => a - b).join(',')}`;
  function checkJogress() {
    if (!C.jogressPairs || farmInputBlocked()) return;
    const pairs = C.jogressPairs(save), keys = new Set(pairs.map(jogressKey));
    view.jogressDeclined = (view.jogressDeclined ?? []).filter((k) => keys.has(k));
    view.jogressNotified = (view.jogressNotified ?? []).filter((k) => keys.has(k));
    for (const p of pairs.filter((x) => x.blocked && !view.jogressNotified.includes(jogressKey(x)))) {
      view.jogressNotified.push(jogressKey(p));
      toast(p.blocked === 'rank' ? `조그레스하려면 테이머 랭크가 더 높아야 합니다 (${C.STAGE_LABEL[C.getSpecies(p.result).stage]} 진화 한도)`
        : p.blocked === 'bond' ? `조그레스하려면 둘 다 유대가 ${C.JOGRESS_BOND} 이상이어야 합니다 (지금 ${p.bond[0]} · ${p.bond[1]})`
        : '용량이 부족해 조그레스할 수 없습니다');
    }
    const pair = pairs.find((x) => !x.blocked && !view.jogressDeclined.includes(jogressKey(x)));
    if (!pair) return;
    // 먼저 넣은 쪽이 몸(이름·성격·유대)
    const [bodyUid, partnerUid] = [...pair.uids].sort((a, b) => (view.team.find((t) => t.uid === a)?.enteredAt ?? 0) - (view.team.find((t) => t.uid === b)?.enteredAt ?? 0));
    const body = digi(bodyUid), partner = digi(partnerUid), result = C.getSpecies(pair.result);
    let answered = false;
    showModal('조그레스할까요?', `<div class="jogress-ask">${window.dexPortraitHtml?.(body.speciesId) ?? ''}<b>+</b>${window.dexPortraitHtml?.(partner.speciesId) ?? ''}<b>→</b>${window.dexPortraitHtml?.(result.id) ?? ''}</div>
      <p><b>${esc(nameOf(body))}</b>와(과) <b>${esc(nameOf(partner))}</b>가 조그레스해 <b>${esc(result.name)}</b>(${esc(C.STAGE_LABEL[result.stage])})이(가) 될 수 있습니다.</p>
      <p class="hint">먼저 케이지에 들어온 ${esc(nameOf(body))}이(가) 몸이 되고(이름·성격·유대), ${esc(nameOf(partner))}은(는) 몸 안에서 함께 지냅니다. 되돌릴 수 없으며, 수명이 다하면 둘 다 각자 디지에그로 돌아갑니다.</p>
      <div class="tbtn-row"><button type="button" class="tbtn small yellow" data-jogress="yes">조그레스</button></div>`, 'JOGRESS', '나중에');
    const decline = () => { if (!answered) { answered = true; view.jogressDeclined.push(jogressKey(pair)); persist(); } };
    $('#modal').addEventListener('close', decline, { once: true });
    $('#modal-body').querySelectorAll('[data-jogress]').forEach((btn) => (btn.onclick = () => {
      if (btn.dataset.jogress === 'no') { decline(); $('#modal').close(); return; }
      answered = true;
      const from = body.speciesId, mega = C.newMegaCount(body, result.id), r = C.jogress(save, bodyUid, partnerUid, Math.random);
      $('#modal').close();
      if (!r.ok) { toast(r.reason); return; }
      save = r.save;
      view.team = view.team.filter((t) => t.uid !== partnerUid);
      feeding.delete(partnerUid);
      log(`✦ 조그레스! ${nameOf(body)}와(과) ${nameOf(partner)}이(가) 합쳐져 ${result.name}이(가) 되었습니다!`);
      if (mega) megaLogNews(result.name, mega);
      for (const id of r.medals) routeMedalNews(id);
      evolutionScene.enqueue({ uid: bodyUid, from, to: result.id, jogress: true, partner: partner.speciesId });
      render();
      persist();
    }));
  }
  // 화면에는 한 계절만 남긴다. 날짜·랭크 외에도 획득/참가 체크, 본선 자격,
  // 펼쳐 둔 대회의 반복 상금이 바뀌면 즉시 새로 만든다. 시각만 바뀌면 재사용한다.
  let scheduleKey;
  function renderSchedule(date, rank) {
    const key = JSON.stringify([date.year, date.season, date.day, rank, save.titles, save.titleChecks,
      save.qualifiedYear, save.champion, schedSeason, schedOpen,
      schedOpen ? C.titleRepeatPrizesLeft(save, schedOpen) : null]);
    if (key === scheduleKey) return;
    // 다가오는 타이틀 매치: 원작 타이틀 표의 별(목록 칸과 같은 그림)과 참가 체크(원작 +0xBC — 체크한 못 딴 타이틀만 경기 날 아침 안내·달력 체크)
    const next = C.upcomingMatches(save);
    const first = next.find((m) => !m.won) ?? next[0];
    setHtml('#milestone', first ? `${esc(first.name)} · <span class="season-${first.season}">${['봄', '여름', '가을', '겨울'][first.season]} ${first.day}일</span>` : '모든 타이틀 획득!');
    // 스케줄 (원작 txt_list #1810 '올해 열리는 대회의 스케줄입니다. 옆으로 이동하여 계절을 변경할 수 있습니다.', 형규 지정 2026-12-28):
    // ◀ ▶로 계절을 바꿔 그 계절 대회를 날짜 순으로 모두 본다. 현재 랭크로 열리는 대회만 보인다
    const nowSeason = date.season, shownSeason = schedSeason ?? nowSeason;
    const SEASONS = ['봄', '여름', '가을', '겨울'];
    { const ahead = (shownSeason - nowSeason + 4) % 4; setHtml('#sched-season-name', `<span class="season-${shownSeason}">${SEASONS[shownSeason]}</span> 스케줄<small>${['이번 계절', '다음 계절', '2계절 뒤', '3계절 뒤'][ahead]}</small>`); }
    // 테이머 랭크가 모자라 아직 열리지 않은 대회는 보이지 않는다 (형규 지정 2026-12-28)
    const sched = C.seasonSchedule(save, shownSeason).filter((m) => m.open);
    setHtml('#schedule', sched.length ? sched.map((m) => {
      // 원작 목록 칸(배틀 → 타이틀 매치와 같은 판) + 아래에 계절 색 날짜·형식, 참가 조건 노란 꼬리표 (형규 지정 2026-12-28)
      const entry = { ...(C.titleListEntry(m.id) ?? { stars: 1, grade: 0, prize: 0 }), day: m.day };
      const when = `<span class="season-${m.season}">${SEASONS[m.season]} ${m.day}일</span>${m.today ? ' (오늘)' : m.past ? ' (지남)' : ''}`;
      const limits = m.limits ? `<span class="title-limits">${m.limits.split(' · ').map((x) => `<i>${esc(x)}</i>`).join('')}</span>` : '';
      const plate = window.titleScheduleHtml?.({ entry, name: esc(m.name), id: esc(m.id), won: m.won, checked: C.isTitleChecked(save, m.id), checkable: m.checkable }) ?? `<b>${esc(m.name)}</b>`;
      const open = schedOpen === m.id;
      return `<li class="title-sched${m.today ? ' today' : ''}${m.won ? ' won' : ''}${m.past ? ' past' : ''}${open ? ' open' : ''}" data-sched-open="${esc(m.id)}" role="button" tabindex="0" aria-expanded="${open}" title="눌러서 설명 보기">${plate}<div class="sched-info"><small class="entry-title-meta">${when} · ${esc(m.note ?? `${m.format} VS ${m.foes ?? m.format}`)}</small>${limits}</div>${open ? titleDetailHtml(m) : ''}</li>`;
    }).join('') : '<li class="hint">이 계절에는 지금 랭크로 나갈 수 있는 대회가 없습니다.</li>');
    scheduleKey = key;
  }

  // 스케줄에서 누른 타이틀의 설명 (형규 지정 2026-12-29): 원작 설명 글(⎋…⎋는 원작처럼 노란 글자) + 접수 시간·형식·상금·참가비·조건.
  // 상대 팀 이름·디지몬은 원작 목록·스케줄에 없고 경기 로비에서야 나오므로 넣지 않는다(형규 지적 2026-12-29, overlay9_10 0x2113B14가 로비를 꾸릴 때 팀 표 0x020EC0B4를 읽음)
  function titleDetailHtml(m) {
    const text = window.TITLE_TEXT?.[m.id] ?? (m.id === 'prelim' || m.id === 'final' ? '최고의 디지몬을 결정하는 가을의 특별한 대회. 본선은 4년에 1번, 예선은 1년마다 열린다.' : '');
    const lines = text.split('\n');
    const story = lines.filter((l) => !l.includes('⎋')).join(' ');
    const rules = lines.filter((l) => l.includes('⎋')).map((l) => `<span>${esc(l).replace(/⎋([^⎋]*)⎋/g, '<em>$1</em>')}</span>`).join('');
    const t = C.TITLES.find((x) => x.id === m.id);
    const left = C.titleRepeatPrizesLeft(save, m.id);
    const rows = [
      // 날짜는 판과 아래 줄에 이미 있어 빼고 접수 시간만 (형규 지정 2026-12-29)
      ['접수', `${String(C.ENTRY_OPEN_HOUR).padStart(2, '0')}:00~${C.ENTRY_CLOSE_HOUR}:00`],
      ['형식', esc(m.note ?? `${m.format} VS ${m.foes ?? m.format}`)],
      ['상금', `${(t?.prize ?? C.titleListEntry(m.id)?.prize ?? 0).toLocaleString('ko-KR')} bit`],
      t?.fee ? ['참가비', `${t.fee.toLocaleString('ko-KR')} bit`] : null,
      ['참가 조건', m.limits ? esc(m.limits) : '없음'],
      m.won ? ['획득', left === null ? '이미 딴 타이틀' : `이미 딴 타이틀 · 오늘 반복 상금 ${left}회 남음`] : null,
      m.won && C.titleGrowthSteps(save, m.id) > 0 ? ['난이도', `딴 뒤 ${C.titleGrowthSteps(save, m.id)}년이 지나 더 강해짐`] : null,
      (m.id === 'prelim' || m.id === 'final') && C.championshipLevel(save) > 0 ? ['난이도', `본선 ${C.championshipLevel(save)}회 우승 · 우승할수록 진화하고 강해짐`] : null,
    ].filter(Boolean);
    return `<div class="sched-detail">${story ? `<p>${esc(story)}</p>` : ''}${rules ? `<p class="sched-rules">${rules}</p>` : ''}<dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl></div>`;
  }

  // 순서와 선택은 syncTeam에서 맞춘다. 이름·상태 표시만 고쳐 가로 스크롤과 포커스를 유지한다.
  const partnerTabs = [];
  function renderPartnerTabs() {
    const team = save.digimon;
    while (partnerTabs.length > team.length) partnerTabs.pop().button.remove();
    for (let i = 0; i < team.length; i++) {
      const d = team[i], active = i === view.selected;
      const label = nameOf(d) + (d.sick || d.injured ? ' ✚' : d.poop >= 3 ? ' ●' : '');
      let tab = partnerTabs[i];
      if (!tab) {
        const button = document.createElement('button');
        button.dataset.partner = String(i);
        $('#partner-tabs').append(button);
        tab = { button };
        partnerTabs.push(tab);
      }
      if (tab.label !== label) tab.button.textContent = tab.label = label;
      if (tab.active !== active) {
        tab.active = active;
        tab.button.classList.toggle('active', active);
        tab.button.setAttribute('aria-pressed', String(active));
      }
    }
  }

  // HP와 포만감이 변해도 움직이는 HP 막대를 새로 만들지 않는다.
  let lastVitals;
  function renderVitals(d) {
    const max = d.isEgg ? 0 : C.effectiveStats(d, C.tamerBonusPercent(save)).hp;
    const hp = d.isEgg ? 0 : Math.round(C.hpOf(d) * max / Math.max(1, d.stats.hp));
    const hunger = d.hunger;
    let v = lastVitals;
    if (!v || v.uid !== d.uid) {
      const bar = window.hpBarHtml?.(hp, max, farmHealth?.sample(d.uid, hp, max) ?? hp)
        ?? '<div class="track"><i></i></div>';
      setHtml('#vitals', `<div class="vital" data-pet-hp="${d.uid}"><span>HP</span>${bar}<span class="hp-number"></span></div>`
        + '<div class="vital"><span>포만감</span><div class="track"><i></i></div><span></span></div>');
      const [health, food] = $('#vitals').children;
      v = lastVitals = { uid: d.uid, hpText: health.lastElementChild, fallback: health.querySelector('.track i'),
        foodText: food.lastElementChild, fill: food.querySelector('i') };
    }
    if (v.hp !== hp || v.max !== max) {
      v.hp = hp;
      v.max = max;
      v.hpText.textContent = `${hp} / ${max}`;
      if (v.fallback) v.fallback.style.width = `${max ? clamp(hp / max * 100, 0, 100) : 0}%`;
    }
    if (v.hunger !== hunger) {
      v.hunger = hunger;
      v.foodText.textContent = `${Math.round(hunger)} / 100`;
      v.fill.style.width = `${clamp(hunger, 0, 100)}%`;
    }
  }

  // 초상 칸 테두리: 궁극체 이력 단계 (형규 지정 2027-01-02, core MEGA_TIERS). 알도 이력이 이어지므로 그대로 보인다
  let frameKey;
  function portraitFrame(d) {
    const kinds = C.megaCount(d), tier = C.megaTier(kinds), key = `${tier.id}:${kinds}`;
    if (frameKey === key) return;
    frameKey = key;
    const el = $('#portrait-frame');
    if (!el) return;
    el.dataset.megaTier = tier.id;
    if (tier.from) { el.dataset.megaLabel = `${tier.name} ${kinds}종`; el.title = `궁극체 이력 ${kinds}종 · ${tier.name} 테두리`; }
    else { delete el.dataset.megaLabel; el.removeAttribute('title'); }
  }
  let statsKey;
  function renderStats(d) {
    // 엔진은 매 분 객체를 복사한다. 화면에 쓰는 값만 비교하고 이전 저장 객체는 붙잡지 않는다.
    const champPct = C.championBonusPercent(save), regPct = C.registryBonus(save).stat, picks = d.isEgg ? 0 : C.championPicksLeft(save);
    const megas = d.isEgg ? 0 : C.megaCount(d), megaPct = C.megaBonusPercent(d), megaPicks = d.isEgg ? 0 : C.megaPicksLeft(d);
    const key = JSON.stringify([megas, megaPct, megaPicks, d.uid, d.speciesId, d.isEgg, C.eggBonusPercent(d), champPct, regPct, picks, d.stats, d.potential, d.ap, d.resistance, d.protein]);
    if (statsKey === key) return;
    // 최대치 보너스(디지에그화로 쌓임, 웹판 규칙)가 있으면 능력치 옆에 작게 보인다
    // 디지에그화 보너스(웹판 규칙)는 훈련 값에 늘 더해진다: '훈련 값 +보너스' 로 보인다
    // 개체 잠재력 등급(형규 지정 2026-12-18): 능력치마다 S~D, 마우스를 올리면 이 개체의 최대값
    const potentialTag = (k) => {
      if (d.isEgg || d.potential?.[k] === undefined) return '';
      const g = C.potentialGrade(d.potential[k]), cap = C.digimonBounds(d, d.speciesId, k).max, base = C.statBounds(d.speciesId, k).max;
      const tip = `${C.STAT_LABEL[k]} 개체값 ${g} — 최대 ${cap}${cap !== base ? ` (보통 ${base}보다 ${cap > base ? '+' : ''}${cap - base})` : ' (보통과 같음)'}`;
      // 휴대폰은 title이 안 보여 눌러서 알림으로 보여 준다 (형규 지정 2026-12-25)
      return `<em class="potential potential-${g}" role="button" tabindex="0" data-potential-tip="${esc(tip)}" title="${esc(tip)}" aria-label="${esc(tip)}">${g}</em>`;
    };
    // 먹은 프로틴이 다음 배틀에서 올려 주는 공격 (형규 지정 2027-01-02, 웹판 표시). 배틀과 같은 값을 엔진이 계산한다
    const protein = C.proteinBoost(d, champPct + regPct);
    setHtml('#stats', C.STAT_KEYS.map((k) => { const plus = d.isEgg ? 0 : C.ceilingBonusAmount(d, d.speciesId, k, d.stats[k], champPct + regPct); return `<div><span>${C.STAT_LABEL[k]}${potentialTag(k)}</span><strong>${d.stats[k] + plus}</strong>${plus > 0 ? `<small title="훈련 ${d.stats[k]} + 보너스 ${plus} (디지에그화 ${Math.round(C.eggBonusPercent(d) / 0.25)}번 × 0.25% = ${C.eggBonusPercent(d)}%${champPct ? `, 챔피언십 우승 +${champPct}%` : ''}${regPct ? `, 디지몬 등록 +${regPct}%` : ''}${megaPct ? `, 궁극체 이력 +${megaPct}%` : ''})"> (+${plus})</small>` : ''}</div>`; }).join('')
      + (protein ? `<p class="protein-boost" title="배틀을 시작하면 분노 상태가 되어 ${protein.seconds}초 동안 일반 공격만 하며, 공격이 ${protein.attack} 오릅니다.">프로틴으로 인한 공격 <b>+${protein.attack}</b> <small>배틀 시작 뒤 ${protein.seconds}초 동안</small></p>` : '')
      + (megas ? `<button type="button" class="mega-log" data-mega-log><span>궁극체 이력 <b>${megas}종</b>${megaPct ? ` · 능력치 <b>+${megaPct}%</b>` : ''}</span><small>${esc(megaNextText(megas))}</small></button>` : '')
      + (megaPicks > 0 ? `<button type="button" class="potential-pick" data-potential-pick="mega">궁극체 이력 · 이 디지몬의 개체값 올리기 <b>${megaPicks}회</b></button>` : '')
      + (picks > 0 ? `<button type="button" class="potential-pick" data-potential-pick>우승 보상 · 개체값 올리기 <b>${picks}회</b></button>` : ''));
    const ap = Object.entries(d.ap).filter(([, v]) => v >= 1);
    // 종족·속성 수치와 내성을 두 칸으로 나눠 보이기 (형규 지정 2026-12-25). 내성은 열·추위·빛·어둠·천둥 5칸 격자
    const RESIST_CLASS = { 열: 'heat', 추위: 'cold', 빛: 'light', 어둠: 'dark', 천둥: 'thunder' };
    setHtml(
      '#ap',
      `<div class="ap-block"><h4>종족·속성 수치</h4><div class="ap-chips">${ap.length
        ? ap.map(([k, v]) => `<span>${esc(k)} <b>${Math.floor(v)}</b></span>`).join('')
        : '<span class="muted">아직 없음 — 훈련 케이지에 넣어 올리세요</span>'}</div></div>`
      + (d.isEgg ? '' : `<div class="resist-block"><h4>내성 <small>그 속성 필살기를 맞을 때 방어 대신 쓰임</small></h4><div class="resist-grid">${Object.entries(C.digimonResist(d))
        .map(([k, v]) => `<div class="resist-cell resist-${RESIST_CLASS[k] ?? 'etc'}" title="${esc(k)} 내성: 종 기본값 + 훈련으로 얻은 값. ${esc(k)} 속성 필살기를 맞을 때 방어 대신 쓰입니다."><span>${esc(k)}</span><b>${v}</b></div>`).join('')}</div></div>`),
    );
    statsKey = key;
  }

  // 한 화면분만 기억한다. 저장 객체나 케이지 목록을 캐시에 붙잡아 두지 않는다.
  // 첫 진입 때 조건 목록과 사육장 훈련을 한꺼번에 준비하지 않는다.
  // 선택 개체를 붙잡지 않고, 실제로 여유가 생겼을 때의 개체만 한 번 준비한다.
  let evoWarmPending = false, evoOpened = false;
  function prepareEvolutionTab(retries = 8) {
    if (evoOpened || evoWarmPending || !window.requestIdleCallback) return;
    evoWarmPending = true;
    window.requestIdleCallback((idle) => {
      evoWarmPending = false;
      if (evoOpened || titleOpen || document.hidden || hunt || battle || $('#modal').open) return;
      // 첫 로딩 중에는 유휴 시간이 짧을 수 있다. 시간 갱신까지 기다리지 않고
      // 다음 유휴 구간을 시도하되, 바쁜 기기에서는 클릭 시 직접 그릴 수 있게 둔다.
      if (idle.timeRemaining() < 2) {
        if (retries > 0) prepareEvolutionTab(retries - 1);
        return;
      }
      const d = current();
      if (!d || d.isEgg) return;
      renderEvolutionHints(d, C.tamerRank(save));
      aside.classList.add('evo-prepared');
      evoOpened = true;
    });
  }
  let evolutionPanel;
  function renderEvolutionHints(d, rank) {
    const sp = C.getSpecies(d.speciesId);
    // 진화 힌트: 위에서부터 먼저 충족한 쪽으로 진화
    if (d.isEgg) {
      evolutionPanel = null;
      setHtml('#evo', '<p class="hint">부화하면 진화 조건이 표시됩니다.</p>');
      return;
    }
    if (evolutionPanel?.species !== sp.id) {
      const pairs = C.jogressPartnersOf?.(sp.id) ?? [];
      evolutionPanel = { species: sp.id, pairs, targets: [...sp.evos.map(e => e.to), ...pairs.map(p => p.result)] };
    }
    const panel = evolutionPanel;
    const maxStage = C.maxStageForRank(rank);
    const hideEvo = evoHidden();
    // 현재 후보의 도감 상태만 확인한다. 만난 종과 등록한 종은 초상화 밝기가 다르다.
    const discovery = panel.targets.map(id => save.seen.includes(id) ? 2 : save.met?.includes(id) ? 1 : 0);
    const mates = panel.pairs.map(({partner}) => save.digimon.find(o =>
      o.uid !== d.uid && o.speciesId === partner && !o.isEgg && o.cageInstance &&
      o.cageInstance === d.cageInstance && C.getCage(o.cage).jogress));
    const together = mates.map(Boolean);
    // 조그레스 조건 (형규 지정 2026-12-30): 둘 다 유대 90 이상. 짝이 없으면 자기 유대만 본다
    const bondOk = mates.map(m => (d.bond ?? 0) >= C.JOGRESS_BOND && (!m || (m.bond ?? 0) >= C.JOGRESS_BOND));
    // evolution.ts의 explain이 표시하는 값. 시간 조건은 수명 도달 여부만 표시한다.
    // 진화 판정과 보상은 엔진이 그대로 진행하며 이 비교는 탭 표시만 생략한다.
    // 같은 전적이라도 이번 세대에 배틀을 했는지에 따라 연속 진화 안내가 달라진다.
    const learned = hideEvo ? sp.evos.map(e => !!save.evoRoutes?.includes(C.evoRoute(sp.id, e.to))) : [];
    const key = JSON.stringify([maxStage, hideEvo, learned, discovery, together, bondOk, d.ap, d.resistTrained, d.battles, d.evolvedAtBattles, d.wins,
      d.penalties, d.eggs, d.stageAge >= C.lifespanOf(d)]);
    if (panel.key === key) return;
    const seen = new Set(panel.targets.filter((_, i) => discovery[i]));
    const hs = C.hints(d, seen);
    // 진화 조건 가림 (형규 지정 2027-01-02): 절반 미만 회색 ???, 절반부터 노란색, 채우면 녹색과 함께 글이 열린다.
    // 시간은 처음부터, 페널티는 횟수만 가리고, 직접 진화해 본 길은 계속 보인다 (core evolution.ts mask·progress, save.evoRoutes)
    const condHtml = (c, open) => (c.met || open || c.mask === c.label ? `<li class="${c.met ? 'met' : ''}">${esc(c.label)}</li>`
      : `<li class="evo-hidden${c.progress >= C.EVO_NEAR ? ' near' : ''}">${esc(c.mask)}</li>`);
    // 진화 칸 그림 (형규 지정 2026-12-29 '실루엣이 너무 작다'): 빈 여백을 빼고 80×64 칸에 2배로(큰 종은 칸에 맞춰 줄임)
    const EVO_FIT = [80, 64, 2];
    setHtml(
      '#evo',
      (sp.stage + 1 > maxStage && hs.length
        ? `<p class="warn">${C.STAGE_LABEL[sp.stage + 1]}로 진화할 수 없습니다. 테이머 랭크가 부족합니다.</p>`
        : '') +
        (hideEvo && hs.length ? '<p class="hint evo-legend"><span>??? 절반 미만</span><span class="near">??? 절반 이상</span><span class="met">조건 도달</span></p>' : '') +
        (hs.length
          ? hs
              .map(
                (h, i) =>
                  // 진화할 디지몬 그림: 본 적 있으면 도감 그림, 아직 못 봤으면 원작처럼 그 모양의 검은 실루엣
                  `<div class="evo-row${h.ready ? ' ready' : ''}">${window.dexPortraitHtml?.(h.id, { silhouette: !h.seen, met: h.seen && !save.seen.includes(h.id), fit: EVO_FIT }) ?? ''}<div><b>${esc(h.name)}</b><small>${h.stage}</small><ul>${h.checks.map((c) => condHtml(c, !hideEvo || learned[i])).join('')}</ul></div></div>`,
              )
              .join('')
          : '<p class="hint">더 이상 진화하지 않습니다.</p>') +
        // 조그레스 (웹판): 짝과 함께 조그레스 케이지에 넣으면 합쳐진다
        panel.pairs.map(({ partner, result }, i) => {
          const r = C.getSpecies(result), known = seen.has(result), mate = C.getSpecies(partner);
          const ready = together[i] && bondOk[i] && r.stage <= maxStage;
          return `<div class="evo-row jogress${ready ? ' ready' : ''}">${window.dexPortraitHtml?.(result, { silhouette: !known, met: known && !save.seen.includes(result), fit: EVO_FIT }) ?? ''}<div><b>${esc(known ? r.name : '???')}</b><small>${C.STAGE_LABEL[r.stage]} · 조그레스</small><ul><li class="${together[i] ? 'met' : ''}">${esc(mate.name)}와(과) 조그레스 케이지에 함께</li><li class="${bondOk[i] ? 'met' : ''}">둘 다 유대 ${C.JOGRESS_BOND} 이상</li><li class="${r.stage <= maxStage ? 'met' : ''}">테이머 랭크 진화 한도</li></ul></div></div>`;
        }).join(''),
    );
    panel.key = key;
  }

  function render({evolutionChecked = false, journalOnly = false} = {}) {
    // 선택하지 않은 개체의 훈련 수치만 달라졌다. 머리 위 문구·HP는 drawFarm에서 갱신한다.
    if (journalOnly) {
      renderJournal(view.logs);
      globalThis.setTimeout?.(checkJogress, 0);
      return;
    }
    syncTeam();
    if (!evolutionChecked) checkReadyEvolutions();
    syncPoops();
    renderTray();
    globalThis.setTimeout?.(checkJogress, 0);
    const d = current();
    // 결과창은 모달이라 뒤쪽 사육장을 조작할 수 없다. 결과 반영과 함께 복귀 상태를 준비해
    // 닫는 순간 정보 띠와 조작부를 다시 배치하지 않는다. 배틀 객체는 닫을 때까지 유지한다.
    // 가로 폰의 경기장은 화면 전체를 덮는다(championship.css의 .battle-modal).
    // 모달과 farmInputBlocked가 입력을 막으므로 뒤쪽 정보 띠·단추는 육성 상태 그대로 둔다.
    const arenaActive = !!battle && !battle.done &&
      !mediaMatches(LANDSCAPE_PHONE);
    const date = C.dateOf(save.clock);
    huntPrep?.refresh(date);
    const rank = C.tamerRank(save);
    const capacity = C.capacityOf(save);
    const usedCap = C.usedCapacity(save), overCap = usedCap - capacity;
    setText('#coins', save.bits.toLocaleString('ko-KR'));
    setHtml(
      '#band',
      [
        // 계절 · 년차 · 일 순서 (형규 지정 2026-12-29). '육성/배틀/사냥' 칸은 장면 제목과 겹쳐 없앴고,
        // 케이지 칸 수는 케이지 편집 화면에서만 보인다 (테이머 정보에도 있음)
        `<b>${date.seasonName}</b>`,
        `${date.year}년차`,
        `${date.day}일`,
        `${pad(date.hour)}:${pad(date.minute - date.minute % 10)}`,
        `${esc(C.rankName(rank))}`,
        overCap > 0 ? `<b class="cap-over" title="사육 용량 초과">용량 ${usedCap} / ${capacity}G ⚠</b>` : `용량 ${usedCap} / ${capacity}G`,
        ...(cageEditing ? [`케이지 ${usedCells()} / ${C.cageSpaceOf(save)}칸`] : []),
      ]
        .map((x) => `<span>${x}</span>`)
        .join(''),
    );
    setText('#scene-title', arenaActive ? '배틀 아레나' : hunt ? `사냥터 · ${hunt.field.id}` : cageEditing ? '케이지 편집' : '사육장');
    // 사육 용량 초과 안내 (형규 지정 2026-12-26). 0.49에서 용량이 원작 값(+33, 알 12G)으로 바뀌어 옛 저장이 넘칠 수 있다.
    // 넘친 디지몬은 그대로 두고 진화·사냥 포획·조그레스만 막히므로, 사육장에서 눈에 띄게 알리고 한 번 토스트로도 알린다
    const capWarn = $('#capacity-warning');
    if (capWarn) {
      capWarn.hidden = !(overCap > 0) || arenaActive || !!hunt || cageEditing;
      if (overCap > 0) setText('#capacity-warning-text', `사육 용량을 ${overCap}G 넘었습니다 (${usedCap} / ${capacity}G). 넘친 만큼 비울 때까지 진화·사냥 포획·조그레스가 막힙니다.`);
    }
    if (overCap > 0 && !capacityWarned) { capacityWarned = true; toast(`사육 용량 ${overCap}G 초과 · 진화·포획이 막혀요`); }
    if (overCap <= 0) capacityWarned = false;
    $('#next-day').disabled = arenaActive || titleOpen || dayEnding;
    $('#training-info').disabled = !d || arenaActive || !!hunt;
    const locked = arenaActive || !!hunt;
    const regBtn = $('#more-registry'); if (regBtn && regBtn.hidden === !!save.champion) regBtn.hidden = !save.champion;
    document.querySelectorAll('[data-action]').forEach((b) => {
      if (b.disabled !== locked) b.disabled = locked;
    });
    const relBtn = $('#release-btn');
    if (relBtn) { relBtn.hidden = !d; relBtn.disabled = locked; }
    const moreBtnEl = $('#more-btn');
    if (moreBtnEl) { moreBtnEl.disabled = locked; if (locked) { const mm = $('#more-menu'); if (mm) mm.hidden = true; moreBtnEl.setAttribute?.('aria-expanded', 'false'); } }

    // 랭크가 올라 해금할 칸이 생기면 한 번 알리고, 케이지 편집 단추에 남은 칸 수를 보인다
    const unlockCredits = L.unlockCredits();
    if (lastUnlockCredits !== null && unlockCredits > lastUnlockCredits) {
      log(`케이지 칸을 ${unlockCredits}칸 해금할 수 있습니다. 케이지 편집에서 원하는 잠긴 칸을 골라 해금하세요.`);
      toast(`케이지 칸 ${unlockCredits}칸 해금 가능 · 케이지 편집에서 고르세요`);
    }
    lastUnlockCredits = unlockCredits;
    // 해금할 칸이 있으면 메뉴의 케이지 편집과 메뉴 단추에 알린다 (케이지 편집 단추가 메뉴 안으로 들어가서)
    const cageItem = $('#more-cage .action-label');
    if (cageItem) { const t = unlockCredits ? `케이지 편집 · 해금 ${unlockCredits}칸` : '케이지 편집'; if (cageItem.textContent !== t) cageItem.textContent = t; }
    $('#more-btn')?.classList?.toggle('has-news', unlockCredits > 0);
    boardRef?.refresh?.();
    if(hunt)refreshGear();

    renderPartnerTabs();
    renderEggChoice(d, locked);

    // 디지몬이 한 마리도 없을 때 (원작처럼 마지막 한 마리도 로스트 — 형규 지정 2026-12-25): 사냥에서 다시 잡아 이어 간다
    if (!d) {
      setText('#name', '디지몬 없음');
      const renameBtn = $('#rename'); if (renameBtn) renameBtn.hidden = true;
      bondView(null);
      setText('#level', '');
      setText('#stage', '');
      portraitFrame(null);
      setText('#xp-heading', '');
      htmlCache.delete('#mood');
      setText('#mood', '키우는 디지몬이 없습니다. 사냥터에서 디지몬을 잡아 다시 시작하세요.');
      setText('#xp-label', '');
      $('#xp-bar').style.transform = 'scaleX(0)';
      const warnEl = $('#life-warn');
      if (warnEl) warnEl.hidden = true;
      setText('#cage-status', '');
      lastVitals = null;
      statsKey = null;
      setHtml('#vitals', '');
      setHtml('#stats', '');
      setHtml('#ap', '');
      evolutionPanel = null;
      setHtml('#evo', '<p class="hint">사냥에서 디지몬을 잡으면 진화 조건이 표시됩니다.</p>');
    } else {
      const sp = C.getSpecies(d.speciesId);
      setText('#name', nameOf(d));
      setText('#level', d.isEgg ? '부화 대기' : d.nick ? `${sp.name} · ${C.STAGE_LABEL[sp.stage]}` : C.STAGE_LABEL[sp.stage]);
      const renameBtn = $('#rename'); if (renameBtn) renameBtn.hidden = !!d.isEgg;
      bondView(d.isEgg ? null : d);
      portraitFrame(d);
      setText('#stage', d.isEgg ? `디지에그화 ${d.eggs}회` : `${sp.family} · ${sp.attr} · ${sp.cap}G`);
      const life = d.isEgg ? C.EGG_MINUTES : C.lifespanOf(d);
      setText('#xp-heading', d.isEgg ? '부화 진행' : '이 세대에서 지난 시간 (수명)');
      if (d.isEgg) {
        const taps = clamp(d.eggTaps ?? 0, 0, C.EGG_TAPS);
        // 나이·수명은 사육 틱(게임 2분) 단위 → 화면에는 게임 분·시간으로
        const tm = C.CARE_TICK_MINUTES, remaining = Math.max(0, life - d.stageAge) * tm;
        htmlCache.delete('#mood');
        setText('#mood', !remaining || taps === C.EGG_TAPS
          ? '부화 준비 완료'
          : `부화까지 게임 ${remaining}분 · 알 두드리기 ${taps}/${C.EGG_TAPS}회`);
        setText('#xp-label', `${Math.min(d.stageAge, life) * tm}분 / ${life * tm}분`);
      } else {
        // 성격·배틀·페널티를 칸으로 나눠 잘 보이게 (형규 지정 2026-12-25). 빈사·병·부상은 빨간 칸. 유대는 이름 옆 하트 단추로 따로 본다
        const moodChip = (label, value, cls = '') => `<span class="mood-chip${cls}"><small>${label}</small><b>${value}</b></span>`;
        const flags = [d.dying && '빈사', d.sick && '병', d.injured && '부상'].filter(Boolean);
        setHtml('#mood', moodChip('성격', esc(d.personality)) + moodChip('배틀', `${d.battles}회`) + moodChip('승리', `${d.wins}회`)
          + moodChip('페널티', d.penalties, d.penalties ? ' warn' : '') + flags.map((f) => `<span class="mood-chip bad"><b>${f}</b></span>`).join(''));
        setText('#xp-label', `${Math.floor((d.stageAge * C.CARE_TICK_MINUTES) / 60)}시간 / ${Math.floor((life * C.CARE_TICK_MINUTES) / 60)}시간`);
      }
      $('#xp-bar').style.transform = `scaleX(${clamp(d.stageAge / life, 0, 1)})`;
      // 수명 끝 경고 (형규 지정 2026-12-25): 수명 90%가 지났는데 이대로면 진화도 디지에그화도 못 하고 사라질 때
      const warn = d.isEgg ? null : C.lifeEndWarning?.(save, d.uid);
      const warnEl = $('#life-warn');
      if (warnEl) {
        const why = warn?.blocked === 'rank' ? '테이머 랭크가 낮아 다음 세대로 진화할 수 없고' : warn?.blocked === 'capacity' ? '사육 용량이 모자라 진화할 수 없고' : '진화할 곳이 없고';
        warnEl.hidden = !warn;
        if (warn) warnEl.textContent = `⚠ 수명이 얼마 남지 않았어요. ${why}, 이대로 수명이 다하면 사라집니다. 배틀을 ${warn.battlesNeeded}회 더 하면(배틀 10회) 디지에그로 돌아갑니다.`;
      }
      const where = view.team[view.selected];
      const cageStatus = where?.cageId ? `${L.types[where.cage]?.name} 안에서 지내는 중` : '자유 활동 (훈련 없음)';
      const eggTrainingNote = d.isEgg && where?.cageId ? C.trainingBlocker(d) : null;
      setText('#cage-status', eggTrainingNote ? `${cageStatus} · ${eggTrainingNote}` : cageStatus);
      renderVitals(d);
      // 최대치 보너스와 능력치 설명은 관련 값이 바뀔 때만 만든다.
      renderStats(d);
      // 진화 힌트: 첫 진입만 미리 준비한다. 클릭 시점에 도감·개체·조건 변화는 다시 확인한다.
      if ($('aside')?.dataset.pane === 'evo') renderEvolutionHints(d, rank);
      else if (!d.isEgg && !titleOpen) prepareEvolutionTab();
    }

    setText('#inventory', `고기 ${save.meat} · 알약 ${save.pills} · 약 ${save.medicine} · 상처약 ${save.salve} · ${C.ropeOf(save.rope).name} · 메모리카드 ${save.memoryCard}G`);
    renderSchedule(date, rank);

    renderJournal(view.logs);
    // 상점에서 사지 않은 시설은 설치 목록에서 잠근다
    document.querySelectorAll('[data-build]').forEach((b) => {
      const t = L.types[b.dataset.build];
      const owned = b.dataset.build === 'free' || save.cages.includes(t.core);
      // 원작 시설이 40종 가까이 되므로 가진 것만 보여 준다
      if (b.hidden !== !owned) b.hidden = !owned;
      if (b.disabled !== !owned) b.disabled = !owned;
    });
  }


  // ---------- 안내 편지 (원작: 'From: 안내' 창) ----------
  // 편지가 열려 있는 동안은 시간이 멈춘다. 같은 안내(tip)는 한 번만 보낸다.
  let mailOpen = false;
  let activeMail = null;
  const mailQueue = [];
  function mail(text, from = '안내', entryKey = null, eventId = null, offer = false) {
    mailQueue.push({ text, from, entryKey, eventId, offer });
    if (!mailOpen) nextMail();
  }
  // 장면 안내 대기 (원작은 장면이 끝날 때 보내고, 메일함이 차 있으면 그냥 넘어간다)
  const sceneMails = new Set();
  const hintMails = new Set(); // 수명이 늘어 궁극체 힌트 편지를 기다리는 완전체
  function tipMail(key, text) {
    if (view.tips[key]) return;
    view.tips[key] = true;
    mail(text);
  }
  function nextMail() {
    // 경기 안내는 실제로 닫은 뒤에만 읽음 처리한다. 큐에 넣기만 하고 저장하면 안내가 유실된다.
    if (activeMail?.entryKey) {
      view.entryNoticeRead = activeMail.entryKey;
      persist();
    }
    // 원본 이벤트 메일은 읽어야 선물을 받는다 (메일을 열 때 선물 처리, arm9 0x0208C2D8)
    if (activeMail?.eventId != null) giveEventMail(activeMail.eventId);
    if (activeMail?.offer) setTimeout(offerPrompt, 0);
    const m = mailQueue.shift();
    activeMail = m || null;
    const box = $('#mail');
    if (!m) {
      if (mailOpen) globalThis.ChampSound?.play('back'); // 편지 닫기 (원작 0x0208C790)
      mailOpen = false;
      box.hidden = true;
      globalThis.ChampMailView?.hide(box);
      return;
    }
    if (!mailOpen) globalThis.ChampSound?.play('popup'); // 편지 도착 (원작 0x0208BE78)
    mailOpen = true;
    box.hidden = false;
    (box.querySelector('#mail-sender')||box.querySelector('.mail-from')).textContent = `From: ${m.from}`;
    box.querySelector('.mail-text').textContent = m.text;
    globalThis.ChampMailView?.open(box);
  }
  // 닫힘 연출이 끝난 뒤 기존 큐를 한 번만 진행한다. 선물/읽음 처리는 nextMail에 남긴다.
  function advanceMail(){
    if(!mailOpen)return;
    if(globalThis.getSelection?.()?.toString())return;
    if(globalThis.ChampMailView)globalThis.ChampMailView.advance($('#mail'),nextMail);
    else nextMail();
  }

  // 랭크 업 사장 메일 등 예약된 원본 이벤트를 메일함에 띄운다
  let lastEventHour = null;
  function deliverEventMails() {
    // NPC 매입 제안 (원본 0x2129064): 답할 때까지 다시 띄운다
    const o = save.npcOffer, od = o && save.digimon.find((d) => d.uid === o.uid);
    if (o && !od) { save = C.answerNpcOffer(save, false); persist(); }
    else if (o && !activeMail?.offer && !mailQueue.some((m) => m.offer) && !$('#modal').open) mail(C.offerText(o, nameOf(od)), o.from, null, null, true);
    for (const id of save.pendingMails ?? []) {
      const e = C.mailEvent(id, save);
      if (!e || activeMail?.eventId === id || mailQueue.some((m) => m.eventId === id)) continue;
      mail(e.text, e.from, null, id);
    }
  }
  function offerPrompt() {
    const o = save.npcOffer, d = o && save.digimon.find((x) => x.uid === o.uid);
    if (!d) return;
    showModal('디지몬을 건네겠습니까?', `<p>${esc(o.from)}에게 <b>${esc(nameOf(d))}</b>(을)를 ${o.price.toLocaleString('ko-KR')} ฿에 건넵니다. 건넨 디지몬은 돌아오지 않습니다.</p><div class="tbtn-row"><button type="button" class="tbtn small yellow" data-offer="yes">건넨다</button><button type="button" class="tbtn small blue" data-offer="no">거절한다</button></div>`, 'MAIL', '나중에 답하기');
    $('#modal-body').querySelectorAll('[data-offer]').forEach((b) => (b.onclick = () => {
      const yes = b.dataset.offer === 'yes';
      save = C.answerNpcOffer(save, yes);
      log(yes ? `${nameOf(d)}(을)를 ${o.from}에게 건네고 ${o.price.toLocaleString('ko-KR')} ฿를 받았습니다.` : `${o.from}의 매입 제안을 거절했습니다.`);
      syncTeam();
      persist();
      $('#modal').close();
    }));
  }
  function giveEventMail(id) {
    const r = C.openMail(save, id);
    save = r.save;
    if (!r.event) return persist();
    // 배틀 신청: 원본 '도전을 받겠습니까?' (선물 종류 1, arm9 0x0208B8A8)
    if (r.event.battle) {
      persist();
      const e = r.event;
      setTimeout(() => {
        showModal('도전을 받겠습니까?', `<p>${esc(e.from)}의 팀 「${esc(e.battle.name)}」(${C.npcTeam(e.battle.team).members.length}마리)와 배틀합니다. 이기면 ${e.battle.prize.toLocaleString('ko-KR')} ฿.</p><div class="tbtn-row"><button type="button" class="tbtn small yellow" data-challenge="yes">받는다</button><button type="button" class="tbtn small blue" data-challenge="no">거절한다</button></div>`, 'CHALLENGE', '닫기');
        $('#modal-body').querySelectorAll('[data-challenge]').forEach((b) => (b.onclick = () => {
          if (b.dataset.challenge === 'no') { log(`${e.from}의 도전을 거절했습니다.`); $('#modal').close(); return; }
          save = { ...save, challenge: { id: e.id, ...e.battle, from: e.from } };
          persist();
          // 창을 닫지 않고 그대로 배틀 준비로 바꾼다. 닫았다 다시 열면 늦게 오는 close 이벤트가 방금 단 '도전 포기' 처리를 불러
          // 도전장이 지워지고, 로비에서 '신청할 수 없습니다'와 함께 프리 배틀 화면으로 빠졌다(2026-12-24 제보)
          battleMenu(true);
        }));
      }, 0);
      return;
    }
    // 원본은 지금 케이지 x=100~300에 50 간격으로 놓는다. 웹판은 선택한 디지몬 근처에 같은 간격으로 놓는다
    const p = view.team[view.selected] ?? view.team[0], ro = board.roam;
    const cx = p ? p.x : (ro.x0 + ro.x1) / 2, cy = p ? p.y + 30 : (ro.y0 + ro.y1) / 2;
    r.event.foods.forEach((gift, i) => {
      const x = cx + (i - (r.event.foods.length - 1) / 2) * 50;
      const item = { kind: 'meat', gift, ...nearestFoodSpot({ x: Math.min(ro.x1, Math.max(ro.x0, x)), y: Math.min(ro.y1, Math.max(ro.y0, cy)) }) };
      board.attachFloorItem(item);
      view.foods.push(item);
      globalThis.ChampSound?.play('foodDrop');
    });
    if (r.event.foods.length) log(`${r.event.from}의 선물: ${r.event.foods.map((f) => (f === 'big' ? '큰 고기' : '케이크')).join(', ')}`);
    const g = r.event.gift;
    if (g?.bits) log(`디지몬이 ${g.bits.toLocaleString('ko-KR')} ฿를 찾아냈습니다.`);
    if (g?.item) log(`디지몬이 ${g.item.name} ${g.item.count}개를 찾아냈습니다.`);
    renderTray();
    persist();
  }

  // ---------- 하루 흐름 ----------
  // 하루 마감(C.DAY_END_MINUTE, 22:00 — 원작)이 되면 하루가 끝나고 달력 화면을 거쳐 다음 날 아침 7시로 넘어간다 (밤에는 잔다).
  // 엔트리 시간 내 재접속에도 안내한다. 이미 읽었거나 대기 중인 같은 날 안내는 중복하지 않는다.
  let dayEnding = false;
  // skipping: '다음 날로'로 남은 시간을 한꺼번에 넘기는 중. 그동안은 답해야 하는 신청(배틀 신청·매입 제안)을 굴리지 않는다
  // (넘긴 시간에는 답할 수 없어 다음 날 아침에 뒤늦게 뜨므로 — 형규 지정 2026-12-21)
  function checkSchedule({ skipping = false } = {}) {
    if (titleOpen) return; // 타이틀 화면(이어하기·새로하기)을 먼저 보여 준다
    const notice = C.matchEntryNotice(save, view.entryNoticeRead);
    if (notice && activeMail?.entryKey !== notice.key && !mailQueue.some((m) => m.entryKey === notice.key)) {
      mail(`${C.eventText(2)}\n오늘은 ${notice.names.join(', ')}이(가) 열립니다.\n엔트리는 15시 전까지. 아래 '배틀'에서 출전하세요.`, '안내', notice.key);
    }
    if (!battle && !hunt) {
      // 정각마다 원본 메일 이벤트를 굴린다: 10·15·20시 NPC 매입(0x2129064), 13~18시 라이벌 배틀 신청(0x2129450)
      const minute = ((save.clock % 1440) + 1440) % 1440;
      if (minute % 60 === 0 && lastEventHour !== save.clock) {
        lastEventHour = save.clock;
        if (!skipping) {
          const r = C.rollNpcOffer(save, minute / 60, Math.random);
          if (r) save = r.save;
          save = C.rollRivalChallenge(save, minute / 60, Math.random);
        }
        // 사장 배틀: 챔피언이 되면 첫 신청(0xAD), 이기기 전까지 계절 첫날 12시 재도전(0xAE)
        save = C.rollBossMail(save);
        persist();
      }
      // 프리 배틀 활약 매입: 후보가 있으면 육성 화면에 돌아와 50%로 제안 (원본 0x2129084)
      if (save.offerCandidate !== undefined && !save.npcOffer) { save = C.rollBattleOffer(save, Math.random); persist(); }
      // 처음 한 번만 오는 안내(원본 0x212961C): 배고픔·스트레스·병·부상·빈사를 처음 보면 한 통씩
      if (!mailOpen) { let t = C.rollTutorialMail(save); for (const id of sceneMails) t = C.sceneMail(t, id); sceneMails.clear(); if (t !== save) { save = t; persist(); } }
      // 궁극체 힌트 편지: '진화 조건 가림'을 켰을 때만, 메일함이 빈 때 한 통씩 (형규 지정 2027-01-02)
      if (!mailOpen && hintMails.size && !(save.pendingMails ?? []).length) {
        const [uid] = hintMails; hintMails.delete(uid);
        const t = evoHidden() ? C.queueHintMail(save, uid) : save;
        if (t !== save) { save = t; persist(); }
      }
      deliverEventMails();
    }
    if (C.isNight(save) && !battle) { if (hunt) huntTimeUp('22시 하루 마감'); else openDayEnd(); }
  }
  function matchDays(season, year) {
    // 이번 계절 달력에 표시할 경기 날짜: 체크했고 못 딴 경기 = 체크, 체크하지 않은 경기 = 빈 체크, 딴 타이틀은 빠진다 (원본 overlay9_1 0x210F1C4)
    return C.calendarMarks(save, season, year);
  }
  function openDayEnd() {
    if (dayEnding) return;
    if (hunt) endHunt('22시 하루 마감');
    dayEnding = true;
    clock = 0;
    const morning = C.dateOf(C.nextMorningClock(save));
    const nextSeason = morning.season;
    const nextYear = morning.year;
    const marks = matchDays(nextSeason, nextYear);
    showModal(
      '하루가 끝났습니다',
      `<p>디지몬들이 잠들었습니다. 내일 아침 7시에 다시 시작합니다.</p>
       ${window.dayResultCalendarHtml(C,morning,marks,esc,save,C.nextMorningClock(save))}`,
      'END OF DAY',
      '다음 날로',
    );
    $('#close-modal').disabled = true;
    $('#modal').classList.add('day-change-modal');
    // 원작 하루 결과 창: 육성 곡을 멈추고 징글(STRM_JINGLE_ME_S_003_MIX)을 튼다
    globalThis.ChampSound?.setMenu?.(globalThis.ChampSound.SILENCE);
    globalThis.ChampSound?.play('dayEnd');
  }
  function finishDay() {
    leaveFarm();
    const r = C.endDay(save, Math.random, L.crowded(view));
    save = r.save;
    r.events.forEach(logEvent);
    dayEnding = false;
    const d = C.dateOf(save.clock);
    // 원본 아침 메일(overlay9_18 0x21120E4): 계절 첫날은 계절 메일, 그 밖엔 4%로 어머니 소식·찾아낸 것, 아니면 차례대로 도움말
    save = C.rollMorningMail(save, d.day, Math.random, d);
    log(`${d.seasonName} ${d.day}일 아침이 밝았습니다.`);
    toast(`${d.seasonName} ${d.day}일`);
    render();
    persist();
  }

  // ---------- 사육장 바닥: 똥·먹이 ----------
  // 똥과 남은 먹이는 빗자루 클릭·드래그로 치운다. 고기 도구를 선택하면 터치 위치에 바닥 먹이를 놓는다.
  // 똥 누는 자리 (원본 쉬는 상태 + 바닥 깊이, 2026-12-06 — src/core/care.ts poopDue 설명).
  // poopChance: 디지몬이 쉬기 시작할 때 얻는 기회(uid → true). 발밑이 가장자리라 못 누면 false로 바꿔 다음 쉬기까지 기다린다.
  const poopChance = new Map();
  const POOP_DEPTH = 2;
  let farmLiveAt = -Infinity, skippingDay = false;
  // 발밑 바닥 깊이 2 이상(원본 0x02119AC4). 시설 밖(자유 구역)·깊이 자료가 없는 시설은 막지 않는다
  function poopSpotOk(p) {
    const depth = typeof board === 'undefined' ? null : board.floorDepthAt?.(p);
    return depth == null || depth >= POOP_DEPTH;
  }
  // 육성 화면이 돌고 있는지(이번 0.5초 안에 디지몬을 움직였는지). 다음 날로 넘기는 동안은 아니다
  const farmLive = () => !skippingDay && performance.now() - farmLiveAt < 500;
  // tickFarm에 넘기는 판정: 육성 화면이 돌면 화면이 매 프레임 쉬는 디지몬을 보고 누게 하므로 여기서는 누지 않는다.
  // 사냥·배틀·다음 날로 넘기기처럼 화면이 멈춰 있을 때는 지금 서 있는 칸만 본다
  // 동물원·목장 자동 돌봄: 육성 화면이 돌면 화면(autoCareStep)이, 멈춰 있으면 엔진이 처리한다. 바닥에 예약된 고기는 엔진이 쓰지 않는다
  const autoCareCtx = () => ({ screen: farmLive(), reservedMeat: save.meat - C.availableFood(save, view.foods, 'meat') });
  function poopReady(uid) {
    const p = view.team.find((x) => x.uid === uid);
    if (!p) return true;
    if (farmLive()) return false;
    return poopSpotOk(p);
  }
  // 원본은 디지몬 발밑(1px 뒤)에 똥을 놓는다(0x0211ED54 → 0x02111944). 화면이 멈춰 있던 동안 눈 똥과
  // 다시 불러온 똥은 겹치지 않게 발 근처의 안쪽 칸(깊이 2 이상)에 흩어 놓는다(웹판)
  function dropPoop(uid, atFeet = farmLive()) {
    const p = view.team.find((x) => x.uid === uid);
    if (!p) return;
    let spot = { x: p.x, y: p.y - 1 };
    if (!atFeet) {
      for (let i = 0; i < 8; i++) {
        const near = { cageId: p.cageId, x: p.x + (Math.random() - 0.5) * 50, y: p.y + 4 + Math.random() * 14 };
        if (poopSpotOk(near)) { spot = near; break; }
      }
    }
    view.poops.push({ uid, cageId: p.cageId, x: spot.x, y: spot.y });
  }
  function syncPoops() {
    for (const d of save.digimon) {
      const mine = view.poops.filter((x) => x.uid === d.uid);
      for (let k = mine.length; k < d.poop; k++) dropPoop(d.uid, false);
      if (mine.length > d.poop) {
        const extra = new Set(mine.slice(0, mine.length - d.poop));
        view.poops = view.poops.filter((x) => !extra.has(x));
      }
    }
    const alive = new Set(save.digimon.map((d) => d.uid));
    view.poops = view.poops.filter((x) => alive.has(x.uid));
  }
  /** 육성 용품(고기·프로틴·큰 고기·케이크·똥) 배율: 디지몬(FARM_SCALE)과 같게 해 원작의 크기 비율을 지킨다 (형규 지정 2026-12-04, 2026-12-19 디지몬과 함께 2.75배) */
  const CARE_SCALE = 2.75;
  function drawPoop(x, y) {
    // 원작 똥 2프레임 (18틱씩 반복), 원점 (14,19)
    const im = careImages[`poop_${(Math.floor(performance.now() / 300) % 2) + 1}`];
    if (im.complete && im.naturalWidth) {
      ctx.drawImage(im, x - 14 * CARE_SCALE, y - 19 * CARE_SCALE + 8, im.naturalWidth * CARE_SCALE, im.naturalHeight * CARE_SCALE);
      return;
    }
    ctx.fillStyle = '#e57aa9';
    ctx.strokeStyle = '#7a2f52';
    ctx.lineWidth = 1.5;
    for (const [w, dy] of [[9, 0], [6.5, -5], [4, -9]]) {
      ctx.beginPath();
      ctx.ellipse(x, y + dy, w, 3.8, 0, 0, 7);
      ctx.fill();
      ctx.stroke();
    }
  }
  const itemImages = Object.fromEntries(['meat', 'meat_1', 'meat_2', 'meat_3', 'pill', 'pill_1', 'pill_2', 'pill_3', 'rotten', ...['big','cake'].flatMap(k=>[0,1,2,3].map(n=>`${k}_${n}`))].map((kind) => {
    const image = new Image();
    image.src = `assets/items/${kind}.png`;
    return [kind, image];
  }));
  function drawFood(f) {
    const full = 100 * C.foodUnits(f);
    const stage = Math.min(3, Math.floor((full - (f.remaining ?? full)) / (full / 4)));
    // 원본 사육 NANR: 큰 고기36~39, 케이크41~44. 같은 원점으로 먹는 단계만 바꾼다.
    if(f.kind==='meat'&&['big','cake'].includes(f.gift)){
      const image=itemImages[`${f.gift}_${stage}`];
      // 원본 칸 64×56, 원점 (32,48)
      if(image?.complete&&image.naturalWidth)ctx.drawImage(image,f.x-32*CARE_SCALE,f.y-48*CARE_SCALE,64*CARE_SCALE,56*CARE_SCALE);
      return;
    }
    const image = itemImages[(f.kind === 'meat' || f.kind === 'pill') && stage ? `${f.kind}_${stage}` : f.kind];
    // 원본 칸 32×35, 원점 (16,30)
    if (image?.complete && image.naturalWidth) ctx.drawImage(image, f.x - 16 * CARE_SCALE, f.y - 30 * CARE_SCALE, 32 * CARE_SCALE, 35 * CARE_SCALE);
  }
  // 선택형 도구: 고기·알약(프로틴)은 바닥에 놓아 먹이고, 약(주사기)·상처약은 디지몬을 터치해 쓴다.
  let selectedItem = null;
  let handCursorNow = null, handGrabTicks = 0; // 사육장 손 커서 상태 (handCursor)
  const TOOL_ICON = { meat: 'assets/items/meat.png', big: 'assets/items/big_0.png', pill: 'assets/items/pill.png', shot: 'assets/ui/tool_shot.png', heal: 'assets/ui/tool_heal.png' };
  const ITEMS = [
    { kind: 'meat', label: '고기', count: () => C.availableFood(save, view.foods, 'meat') },
    { kind: 'big', label: '큰 고기', count: () => save.bigMeat ?? 0 }, // 웹판 상점 큰 고기: 놓으면 고기 2개분 선물 큰 고기와 같다
    { kind: 'pill', label: '알약', count: () => C.availableFood(save, view.foods, 'pill') },
    { kind: 'shot', label: '약', count: () => save.medicine, target: true },
    { kind: 'heal', label: '상처약', count: () => save.salve, target: true },
  ];
  function renderTray() {
    // 빗자루를 든 동안은 마우스 커서도 원작 빗자루 그림
    canvas.style.cursor = selectedItem === 'broom' ? 'url(assets/ui/broom_1.png) 6 26, pointer' : '';
    handCursorNow = null; // 손 도구 커서는 farmSounds가 매 프레임 다시 고른다
    const rebuilt = setHtml(
      '#tray',
      // 도구 줄 그림은 원작의 실제 도트: 손 커서, 고기, 알약, 말풍선 속 주사기·반창고, 빗자루, 공터 (tools/extract_ui.py·extract_items.py)
      '<button class="tray-item tool" data-item="select" aria-pressed="' + (selectedItem === null) + '" title="선택 / 이동 / 쓰다듬기"><img src="assets/ui/tool_hand.png" alt=""><b>선택</b></button>' +
        ITEMS.map((it) => `<button class="tray-item tool" data-item="${it.kind}" aria-pressed="${selectedItem === it.kind}"${it.count() > 0 ? '' : ' disabled'} title="${it.label}"><img src="${TOOL_ICON[it.kind]}" alt=""><b>${it.label}</b><small>×${Math.max(0, it.count())}</small></button>`).join('') +
        '<button class="tray-item tool" data-item="broom" aria-pressed="' + (selectedItem === 'broom') + '" title="빗자루: 똥·남은 먹이를 클릭하거나 드래그해 치우기"><img src="assets/ui/broom_1.png" alt=""><b>빗자루</b>' + (view.poops.length ? `<small>${view.poops.length}</small>` : '') + '</button>' +
        '<span class="tray-hint">' + (selectedItem === 'broom' ? '똥부터 치우세요 · 겹친 먹이는 다음 청소에서 치워집니다 · Esc로 취소' : selectedItem === 'meat' ? '사육장 바닥을 터치해 고기를 놓으세요 · Esc로 취소' : selectedItem === 'big' ? '사육장 바닥을 터치해 큰 고기(고기 2개분)를 놓으세요 · Esc로 취소' : selectedItem === 'pill' ? '바닥에 알약(프로틴)을 놓으면 디지몬이 먹고 다음 배틀을 분노 상태(공격↑)로 시작합니다 · 1개 10초·2개 20초·3개 30초 · 과식 주의' : selectedItem === 'shot' ? '병에 걸린 디지몬을 터치해 주사를 놓으세요 · Esc로 취소' : selectedItem === 'heal' ? '다친 디지몬을 터치해 상처약을 바르세요 · Esc로 취소' : '고기·알약 → 바닥 터치 · 약·상처약 → 디지몬 터치') + '</span>',
    );
    if (!rebuilt) return;
    $('#tray').querySelectorAll('button').forEach((button,i)=>{
      if(i>=9)return;
      button.setAttribute('aria-keyshortcuts',String(i+1));
      // setHtml이 같은 내용이면 다시 그리지 않으므로, 이미 붙은 숫자 표시가 있으면 또 붙이지 않는다 (렌더마다 쌓이던 문제)
      if(!button.querySelector(':scope>.tool-key'))button.insertAdjacentHTML('afterbegin',`<kbd class="tool-key">${i+1}</kbd>`);
    });
  }
  // 스프라이트 셀 전체에는 공격/점프용 투명 여백이 있다. 실제 그린 프레임의 알파만 한 번 읽어 캐시한다.
  const spriteGeometryCache=new WeakMap(),spriteFrames=new WeakMap();
  function spriteFrameGeometry(a,frame=0){
    if(!a?.image?.complete||!a.image.naturalWidth)return null;
    frame=((Math.floor(frame)%(a.frames||1))+(a.frames||1))%(a.frames||1);
    if(a.maskFrame)return a.maskFrame(frame);
    let cache=spriteGeometryCache.get(a.image);
    // 같은 이미지·칸 크기의 프레임은 숫자로 찾는다. 시트 규격이 바뀌면 이전 판정을 버린다.
    if(!cache||cache.width!==a.width||cache.height!==a.height){
      cache={width:a.width,height:a.height,frames:new Map()};
      spriteGeometryCache.set(a.image,cache);
    }
    const cached=cache.frames.get(frame);
    if(cached)return cached;
    try{
      const c=document.createElement('canvas');c.width=a.width;c.height=a.height;
      const g=c.getContext('2d',{willReadFrequently:true});
      // 판정표가 늦거나 누락된 경우에도 해당 HD 칸만 논리 크기로 축소한다.
      const k=a.sheetScale??1;
      g.drawImage(a.image,frame*a.width*k,0,a.width*k,a.height*k,0,0,a.width,a.height);
      const rgba=g.getImageData(0,0,a.width,a.height).data,alpha=new Uint8Array(a.width*a.height);
      let left=a.width,top=a.height,right=0,bottom=0;
      for(let y=0;y<a.height;y++)for(let x=0;x<a.width;x++)if(rgba[(y*a.width+x)*4+3]>16){
        alpha[y*a.width+x]=1;left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x+1);bottom=Math.max(bottom,y+1);
      }
      const box={left,top,right,bottom,width:right-left,height:bottom-top,alpha,empty:right<=left};cache.frames.set(frame,box);return box;
    }catch{return null;} // 이미지가 아직 없거나 읽을 수 없으면 표시 중인 대체 그림 크기로 판정한다.
  }
  function spriteVisualBounds(a,pose,out={}){
    const box=spriteFrameGeometry(a,pose.frame),x=Math.round(pose.x),y=Math.round(pose.y),scale=pose.scale;
    if(!box){const r=pose.radius??16;return {left:x-r,right:x+r,top:y-2*r,bottom:y,cx:x,cy:y-r,width:2*r,height:2*r};}
    if(box.empty)return {left:x,right:x,top:y,bottom:y,cx:x,cy:y,width:0,height:0};
    const cx=a.cx??a.width/2,base=a.baseline??a.height;
    const left=x+(pose.flip?cx-box.right:box.left-cx)*scale,right=x+(pose.flip?cx-box.left:box.right-cx)*scale;
    const top=y+(box.top-base)*scale,bottom=y+(box.bottom-base)*scale;
    out.left=left;out.right=right;out.top=top;out.bottom=bottom;
    out.cx=(left+right)/2;out.cy=(top+bottom)/2;out.width=right-left;out.height=bottom-top;
    return out;
  }
  // 투명 여백·날개 사이를 제외하고, 실제 그리기와 같은 프레임·좌우 반전·좌표 반올림을 사용한다.
  function spriteHit(a,pose,pt,padding=3){
    const box=spriteFrameGeometry(a,pose.frame);
    if(!box){const b=spriteVisualBounds(a,pose),r=b.width/2+padding;return Math.hypot(pt.x-b.cx,pt.y-b.cy)<=r;}
    if(box.empty)return false;
    const x=(pt.x-Math.round(pose.x))/pose.scale*(pose.flip?-1:1)+(a.cx??a.width/2);
    const y=(pt.y-Math.round(pose.y))/pose.scale+(a.baseline??a.height),r=padding/pose.scale;
    if(x<box.left-r||x>=box.right+r||y<box.top-r||y>=box.bottom+r)return false;
    if(box.alpha[Math.floor(y)*a.width+Math.floor(x)]&&x>=0&&x<a.width&&y>=0&&y<a.height)return true;
    for(let yy=Math.max(0,Math.floor(y-r));yy<Math.min(a.height,Math.ceil(y+r));yy++)
      for(let xx=Math.max(0,Math.floor(x-r));xx<Math.min(a.width,Math.ceil(x+r));xx++)
        if(box.alpha[yy*a.width+xx]&&Math.hypot(xx+0.5-x,yy+0.5-y)<=r)return true;
    return false;
  }
  // 사육장 디지몬 배율: 케이지 그림은 원래 96px 폭에서 약 2.53배(육각 R=140)로 그려지므로 2.5배가 원작과 같은 케이지 대비 크기.
  // 형규 지정 2026-12-19: 유년기도 케이지를 너무 차지해 3배 → 2.5배(원작 비율)로 줄였다가 2.75배로 정함(예전 3배·3.5배·2.5배·2배).
  // 모든 종 같은 배율이라 세대 사이 크기 차이는 원작 비율 그대로. 알은 같은 비율로 2.2배(3배일 때 2.4배).
  const FARM_SCALE=2.75,FARM_EGG_SCALE=2.2;
  function petSpritePose(p,d,out={}){
    const scale=d.isEgg?FARM_EGG_SCALE:FARM_SCALE,drawn=spriteFrames.get(p);
    const visible=drawn?.speciesId===d.speciesId&&drawn.isEgg===!!d.isEgg ? drawn : null;
    out.x=p.x;out.y=p.y-(visible?.lift??0);out.scale=scale;
    out.flip=p.direction>0;out.frame=visible?.frame??0;
    out.radius=(6+C.getSpecies(d.speciesId).stage*3)*scale*0.8;
    return out;
  }
  const petVisualBounds=(p,d,scratch)=>spriteVisualBounds(spriteOf(d.speciesId,d.isEgg),petSpritePose(p,d,scratch?.pose),scratch?.bounds);
  function petAt(pt) {
    // 앞쪽(나중에 그린) 개체를 먼저 검사하고 투명한 픽셀 사이로 보이는 뒤쪽 개체도 고를 수 있다.
    const order=view.team.map((p,i)=>({p,i})).sort((a,b)=>b.p.y-a.p.y||b.i-a.i);
    for (const {p} of order) {
      const d=digi(p.uid);if(!d)continue;
      const a=spriteOf(d.speciesId,d.isEgg),pose=petSpritePose(p,d);
      if(spriteHit(a,pose,pt)){const bounds=spriteVisualBounds(a,pose);return {p,d,dist:Math.hypot(pt.x-bounds.cx,pt.y-bounds.cy)};}
    }
    return null;
  }
  function wildSpritePose(w){
    const drawn=spriteFrames.get(w);
    return {x:w.x,y:w.y,scale:HUNT_SPRITE_SCALE,frame:drawn?.speciesId===w.id?drawn.frame:0,flip:drawn?.flip??w.vx>0,
      radius:(6+C.getSpecies(w.id).stage*3)*0.8*HUNT_SPRITE_SCALE};
  }
  function wildSpriteHit(w,pt){
    return spriteHit(spriteOf(w.id,false),wildSpritePose(w),pt);
  }
  function wildRopePoint(w){
    const bounds=spriteVisualBounds(spriteOf(w.id,false),wildSpritePose(w));
    return {x:bounds.cx,y:bounds.cy};
  }
  function drawPetNote(im,p){
    const d=digi(p.uid);if(!d||!im.complete||!im.naturalWidth)return;
    const b=petVisualBounds(p,d),box=spriteFrameGeometry({image:im,width:im.naturalWidth,height:im.naturalHeight,frames:1},0);
    if(box?.empty||b.height<=0)return;
    const src=box||{left:0,top:0,width:im.naturalWidth,height:im.naturalHeight};
    const height=Math.max(14,Math.min(28,b.height*0.45)),width=src.width*height/src.height;
    ctx.drawImage(im,src.left,src.top,src.width,src.height,b.cx+Math.min(12,b.width*0.2),b.top-4-height,width,height);
  }
  // ---------- 빗자루: 원작 쓸기 2프레임(18틱씩) + 반짝임 7프레임(9틱씩), common/e001_ikusei ----------
  // 원본 빗자루(overlay18 0x0210EA34·0x0210EA78): 쓸기 그림(애니메이션 27)을 틀고 20프레임째에 대상에 치움 메시지(0x82)를 보내며
  // 40프레임이 넘으면 빗자루가 끝난다. 치운 순간부터 반짝임이 나온다(2026-12-08 원본으로, 예전 웹판은 72틱 뒤에 치움)
  const SWEEP_FRAME = 18 / 60, SWEEP_HIT = 20 / 60, SWEEP_END = 41 / 60, SPARKLE_FRAME = 9 / 60;
  const sweeps = [];
  const careImages = Object.fromEntries(['poop_1', 'poop_2', 'broom_1', 'broom_2', ...[1, 2, 3, 4, 5, 6, 7].map((i) => `sparkle_${i}`)].map((k) => [k, Object.assign(new Image(), { src: `assets/ui/${k}.png` })]));
  // 바닥에 오래 둔 고기·프로틴은 상한다. 먹는 중인 먹이를 가리키는 참조가 끊기지 않게 같은 객체를 고친다
  function spoilFoods() {
    // 원본 신선도는 사육 틱(게임 2분)마다 준다. tickFarm으로 시계를 한 분 넘긴 뒤 부른다
    if (!view.foods.length || !C.isCareTick(save.clock)) return;
    const r = C.ageFloorFood(save, view.foods);
    save = r.save;
    r.foods.forEach((f, i) => {
      const o = view.foods[i];
      if (f.kind !== o.kind) delete o.remaining, delete o.ticks, delete o.gift;
      Object.assign(o, f);
    });
    if (r.spoiled) {
      log('바닥에 둔 먹이가 상했습니다. 빗자루로 치우세요. 디지몬이 먹으면 병에 걸립니다. (바닥에 둔 지 이틀)');
      toast('먹이가 상했습니다!');
      renderTray();
    }
  }
  // 고기·상한 고기·프로틴 모두 청소한다. 씹기 예약을 먼저 풀어 중복 섭취를 막는다.
  function foodUnderPoop(food) {
    return view.poops.some(p=>Math.hypot(p.x-food.x,(p.y-7*CARE_SCALE)-(food.y-10*CARE_SCALE))<=20*CARE_SCALE);
  }
  function sweepFoods(pt,protectedFoods=itemPress?.protectedFoods) {
    for (const food of view.foods) {
      if (food.sweeping || Math.hypot(pt.x-food.x,pt.y-(food.y-10*CARE_SCALE))>20*CARE_SCALE) continue;
      // 겹친 똥을 먼저 청소한다. 같은 드래그 도중 똥이 사라져도 먹이를 함께 지우지 않는다.
      if(foodUnderPoop(food)){protectedFoods?.add(food);continue;}
      // 한 입 먹어 새 객체로 바뀐 먹이도 같은 자리에 있으면 이번 드래그의 보호를 이어간다.
      if(protectedFoods&&[...protectedFoods].some(f=>f===food||(f.x===food.x&&f.y===food.y)))continue;
      food.sweeping=true;
      for (const [uid,eating] of feeding) if(eating.food===food) feeding.delete(uid);
      sweeps.push({food,start:performance.now(),done:false});
    }
  }
  function sweepAt(pt,protectedFoods=itemPress?.protectedFoods) {
    const hits=view.poops.filter(x=>Math.hypot(pt.x-x.x,pt.y-(x.y-7*CARE_SCALE))<=20*CARE_SCALE);
    for(const hit of hits)if(!hit.sweeping){hit.sweeping=true;sweeps.push({poop:hit,start:performance.now(),done:false});}
    if(!hits.length)sweepFoods(pt,protectedFoods);
  }
  // 빠른 드래그에서도 포인터 사이 구간의 똥과 먹이를 놓치지 않는다.
  function sweepStroke(from,to,protectedFoods=itemPress?.protectedFoods){const n=Math.max(1,Math.ceil(Math.hypot(to.x-from.x,to.y-from.y)/12));for(let i=0;i<=n;i++)sweepAt({x:from.x+(to.x-from.x)*i/n,y:from.y+(to.y-from.y)*i/n},protectedFoods);}
  function updateSweeps(now) {
    for (const sw of sweeps) {
      if (!sw.done && now - sw.start >= SWEEP_HIT * 1000) {
        sw.done = true;
        sw.cleanedAt = now;
        let cleanedKey = null;
        if (sw.food) {
          // 음식 종류가 청소 도중 상해 바뀌어도 현재 종류의 재고를 한 번만 차감한다.
          const res=C.discardFloorFood(save,view.foods,view.foods.indexOf(sw.food));
          if(res.ok){save=res.save;view.foods=res.foods;cleanedKey=sw.food.cageId??'';}
        } else {
          const owner = digi(sw.poop.uid);
          const res = C.cleanOne(save, sw.poop.uid);
          if (res.ok) { save = res.save; if (owner) cleanedKey = C.dirtKey(owner); }
          view.poops = view.poops.filter((x) => x !== sw.poop);
        }
        // 치운 뒤 그 케이지에 더러운 것이 없으면 기뻐하며 스트레스 -1 (원본 0x8D 메시지·반응 9)
        if (cleanedKey !== null) {
          globalThis.ChampSound?.play('clean');
          const rotten = view.foods.filter((f) => f.kind === 'rotten' && (f.cageId ?? '') === cleanedKey).length;
          const relief = C.cleanRelief(save, cleanedKey, rotten);
          save = relief.save;
          relief.events.forEach(logEvent);
        }
        renderTray();
        render();
        persist();
      }
    }
    for (let i = sweeps.length - 1; i >= 0; i--) if (sweeps[i].done && now - sweeps[i].cleanedAt > SPARKLE_FRAME * 7 * 1000 && now - sweeps[i].start > SWEEP_END * 1000) sweeps.splice(i, 1);
  }
  // ---------- 동물원·목장 자동 돌봄 (원본 overlay9_18 0x0211165C, C.AUTO_CARE 주석 참고) ----------
  // 케이지마다 41프레임(약 0.68초)마다: 바닥 먹이가 한계(1마리 1개·2마리 이상 2개)보다 적으면 먹이를 원하는(쉬기·걷기 중이고 배 < 용량 ÷ 2)
  // 디지몬마다 고기 1개를 케이지 안 아무 자리에 놓는다(재고는 바닥 예약으로 잡히고 다 먹으면 줄어든다).
  // 그다음 똥 하나에 빗자루를 보내고, 똥이 없으면 상하기 4시간 전이 된 먹이나 상한 먹이 하나를 치운다
  const autoCareFrames = new Map();
  function autoCareStep(dt) {
    for (const c of view.layout) {
      const core = L.types[c.kind]?.core;
      if (!core || !C.getCage(core).autoCare) { autoCareFrames.delete(c.id); continue; }
      const frames = (autoCareFrames.get(c.id) ?? 0) + dt * 60;
      if (frames <= C.AUTO_CARE.frames) { autoCareFrames.set(c.id, frames); continue; }
      autoCareFrames.set(c.id, 0);
      const members = view.team.filter((p) => p.cageId === c.id);
      // 바닥 먹이 수는 확인을 시작할 때 한 번만 센다(원본도 같은 확인에서 원하는 디지몬마다 하나씩 놓는다)
      let placed = false;
      if (view.foods.filter((f) => f.cageId === c.id).length < C.autoCareFoodLimit(members.length)) {
        for (const p of members) {
          const d = digi(p.uid);
          if (!d || feeding.has(p.uid) || !['idle', 'walk'].includes(p.motion || 'idle') || !C.wantsFood(d)) continue;
          if (C.availableFood(save, view.foods, 'meat') <= 0) break;
          let pt = null;
          for (let i = 0; i < 20 && !(pt && foodSpotOk(pt)); i++) pt = board.randomFloorPoint?.(c.id) ?? null;
          if (!pt) break;
          const item = { kind: 'meat', x: pt.x, y: pt.y };
          board.attachFloorItem(item);
          view.foods.push(item);
          globalThis.ChampSound?.play('foodDrop');
          placed = true;
        }
      }
      const poop = view.poops.find((x) => x.cageId === c.id && !x.sweeping);
      if (poop) {
        poop.sweeping = true;
        sweeps.push({ poop, start: performance.now(), done: false });
      } else {
        const old = view.foods.find((f) => f.cageId === c.id && !f.sweeping && (f.kind === 'rotten' || (f.ticks ?? 0) > C.SPOIL_TICKS - C.AUTO_CARE.sweepFoodBefore));
        if (old) {
          old.sweeping = true;
          for (const [uid, eating] of feeding) if (eating.food === old) feeding.delete(uid);
          sweeps.push({ food: old, start: performance.now(), done: false });
        }
      }
      if (placed) { renderTray(); persist(); }
    }
  }
  function drawSweeps(now) {
    const put = (key, x, y, ox, oy) => {
      const im = careImages[key];
      if (im.complete && im.naturalWidth) ctx.drawImage(im, x - ox * CARE_SCALE, y - oy * CARE_SCALE, im.naturalWidth * CARE_SCALE, im.naturalHeight * CARE_SCALE);
    };
    for (const sw of sweeps) {
      const { x, y } = sw.food || sw.poop;
      if (sw.done) put(`sparkle_${Math.min(7, Math.floor((now - sw.cleanedAt) / 1000 / SPARKLE_FRAME) + 1)}`, x, y, 16, 44);
      if (now - sw.start < SWEEP_END * 1000) put(`broom_${(Math.floor((now - sw.start) / 1000 / SWEEP_FRAME) % 2) + 1}`, x + 5 * CARE_SCALE, y, 16, 28);
    }
  }
  // ---------- 치료·강화 연출: 원작 common/e001_ikusei 회복 고리(2번)·회복 빛(4번)·강화 기운(15번) ----------
  const fxImages = {};
  const fxImage = (k) => fxImages[k] || (fxImages[k] = Object.assign(new Image(), { src: `assets/ui/${k}.png` }));
  const careFx = [];
  const TOOL_TIME = 0, HEAL_SEQ = [1, 2, 3, 0, 4, 5, 6, 0];
  function startCareFx(kind, pet, success) {
    careFx.push({ kind, pet, success, start: performance.now() });
    // 치료 성공음(DIGI_SE_102)은 약에만. 쓰다듬기는 시작할 때 TRAINING_SE_015_1(farmSounds)이고 6분마다의 효과에는 소리가 없다
    if (success && kind !== 'pet') globalThis.ChampSound?.play('care');
  }
  function drawCareFx(now) {
    const put = (key, x, y, ox, oy) => {
      const im = fxImage(key);
      if (im.complete && im.naturalWidth) ctx.drawImage(im, x - ox * CARE_SCALE, y - oy * CARE_SCALE, im.naturalWidth * CARE_SCALE, im.naturalHeight * CARE_SCALE);
    };
    for (let i = careFx.length - 1; i >= 0; i--) {
      const fx = careFx[i], t = (now - fx.start) / 1000, { x, y } = fx.pet;
      if (fx.kind === 'aura') {
        // 강화 기운: 3틱씩 10프레임, 네 번 반복
        if (t > 2) careFx.splice(i, 1);
        else put(`fx_aura_${(Math.floor(t / 0.05) % 10) + 1}`, x, y + 6, 20, 67);
        continue;
      }
      if (fx.kind === 'pet') {
        // 쓰다듬기: 원작의 빨간 음표 (common/e001_ikusei 시퀀스 31 = 셀 144~147 각 15틱 반복).
        // 원작은 쓰다듬기 진입(overlay18 0x02126530)에서 음표를 켜고 57틱 뒤 끈다(0x021264E4)
        if (t >= 57 / 60) careFx.splice(i, 1);
        else {
          const im = fxImage(`note_${(Math.floor(t * 60 / 15) % 4) + 1}`);
          drawPetNote(im,fx.pet);
        }
        continue;
      }
      const u = t - TOOL_TIME;
      if (!fx.success || u > 1.6) {
        if (!fx.success && u < 0.8) {
          ctx.font = 'bold 18px sans-serif';
          ctx.fillStyle = '#ffe36a';
          ctx.textAlign = 'center';
          ctx.fillText('…', x, y - 80);
        } else careFx.splice(i, 1);
        continue;
      }
      // 회복 고리 10틱씩 6프레임 + 회복 빛 6틱씩 8프레임 두 번
      if (u < 1) put(`fx_ring_${Math.floor(u / (10 / 60)) + 1}`, x, y + 4, 15, 29);
      put(`fx_heal_${HEAL_SEQ[Math.floor(u / 0.1) % 8]}`, x, y, 16, 43);
    }
  }
  function dropItem(kind, pt) {
    if (farmInputBlocked()) return;
    if (kind === 'broom') return sweepAt(pt);
    const hit = petAt(pt);
    if (kind === 'shot' || kind === 'heal') {
      if (!hit) return toast(kind === 'shot' ? '주사를 놓을 디지몬을 터치하세요.' : '상처약을 바를 디지몬을 터치하세요.');
      view.selected = view.team.indexOf(hit.p);
      const res = kind === 'shot' ? C.cure(save, hit.d.uid, Math.random) : C.treat(save, hit.d.uid, Math.random);
      if (res.ok && typeof startCareFx === 'function') startCareFx(kind, hit.p, kind === 'shot' ? !res.save.digimon.find((x) => x.uid === hit.d.uid)?.sick : !res.save.digimon.find((x) => x.uid === hit.d.uid)?.injured);
      apply(res);
      renderTray();
      return;
    }
    const it = ITEMS.find((x) => x.kind === kind);
    if (!it || it.count() <= 0) return toast('사용 가능한 아이템이 없어요. 상점에서 사세요.');
    // 먹이는 배치된 케이지 안에만 놓는다. 잠긴 칸·케이지가 없는 칸을 누르면 재고를 쓰지 않는다 (2026-12-04 버그 수정)
    const cage = board.cageAt ? board.cageAt(pt) : true;
    if (!cage) return toast('먹이는 케이지 안에 놓아 주세요.');
    if (!foodSpotOk(pt)) return toast('테두리에 너무 가까워 놓을 수 없습니다. 조금 더 안쪽에 놓아 주세요.');
    const item={ kind, x: pt.x, y: pt.y };
    if (kind === 'big') { // 큰 고기 재고 → 고기 2개분을 예약한 바닥 큰 고기
      const res = C.placeBigMeat(save);
      if (!res.ok) return toast(res.message);
      save = res.save;
      Object.assign(item, { kind: 'meat', gift: 'big' });
    }
    board.attachFloorItem(item);view.foods.push(item);window.ChampTutorial?.notePlaced?.();
    globalThis.ChampSound?.play('foodDrop'); // 원작: 먹이 물체가 바닥에 생기면 UI_SE_026_2 (overlay9_18 0x0210EFDC)
    renderTray();
    persist();
  }
  // 아이템 터치 배치. 같은 포인터의 누르기/떼기를 한 번만 처리하고 케이지 입력은 막는다.
  let itemPress = null;
  let canceledPress = null;
  let swallowUp = false;
  function farmInputBlocked() {
    return titleOpen || !!battle || !!hunt || board.editing || mailOpen || dayEnding || $('#modal').open || document.hidden || !!window.evolutionScene?.busy;
  }
  function clearItemTool() {
    canceledPress = itemPress?.id ?? canceledPress;
    itemPress = null;
    selectedItem = null;
    renderTray();
  }
  function farmPoint(e) {
    const r = canvas.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return null;
    return board.toWorld(e);
  }
  function initFarmInput() {
    $('#tray').addEventListener('click', (e) => {
      const b = e.target.closest('[data-item]');
      if (!b || b.disabled || farmInputBlocked()) return;
      selectedItem = b.dataset.item === 'select' || selectedItem === b.dataset.item ? null : b.dataset.item;
      itemPress = null;
      renderTray();
    });
    canvas.addEventListener('pointerdown', (e) => {
      if (farmInputBlocked()) return;
      if (selectedItem) {
        e.stopImmediatePropagation();
        e.preventDefault();
        if (e.button !== 0 || e.isPrimary === false || itemPress) return;
        itemPress = { id: e.pointerId, kind: selectedItem, last: farmPoint(e),protectedFoods:selectedItem==='broom'?new Set(view.foods.filter(foodUnderPoop)):null };
        if(selectedItem==='broom'&&itemPress.last)sweepAt(itemPress.last);
        canceledPress = null;
        canvas.setPointerCapture?.(e.pointerId);
        return;
      }
      // 똥은 빗자루 도구로만 치운다 (형규 요청)
    }, true);
    canvas.addEventListener('pointermove',e=>{
      if(itemPress?.kind!=='broom'||itemPress.id!==e.pointerId)return;
      e.stopImmediatePropagation();e.preventDefault();
      if(farmInputBlocked())return;
      const pt=farmPoint(e);if(pt&&itemPress.last)sweepStroke(itemPress.last,pt);if(pt)itemPress.last=pt;
    },true);
    canvas.addEventListener('pointerup', (e) => {
      if (e.pointerId === canceledPress) {
        canceledPress = null;
        e.stopImmediatePropagation();
        return;
      }
      if (selectedItem || itemPress || swallowUp) {
        e.stopImmediatePropagation();
        e.preventDefault();
        swallowUp = false;
        if (itemPress?.id !== e.pointerId) return;
        const kind = itemPress.kind, last = itemPress.last,protectedFoods=itemPress.protectedFoods;
        itemPress = null;
        const pt = farmPoint(e);
        if (pt && !farmInputBlocked()) {if(kind==='broom'&&last)sweepStroke(last,pt,protectedFoods);else dropItem(kind, pt);}
      }
    }, true);
    canvas.addEventListener('pointercancel', (e) => {
      if (itemPress?.id === e.pointerId) itemPress = null;
    });
    canvas.addEventListener('lostpointercapture', (e) => {
      if (itemPress?.id === e.pointerId) itemPress = null;
    });
    window.addEventListener('blur', clearItemTool);
    document.addEventListener('visibilitychange', () => { if (document.hidden) clearItemTool(); });
    window.addEventListener('keydown', (e) => {
      // 입력 중·모달·사냥에서는 사육장 숫자 도구 단축키를 사용하지 않는다.
      if(/^[1-9]$/.test(e.key)&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&!e.repeat
        &&!e.target?.closest?.('input,textarea,select,[contenteditable="true"]')
        &&!farmInputBlocked()){
        const button=$('#tray').querySelectorAll('button')[Number(e.key)-1];
        if(button&&!button.disabled){e.preventDefault();button.click();}
        return;
      }

      // [ · ] 로 디지몬 정보 칸의 디지몬을 왼쪽·오른쪽으로 한 칸씩 바꾼다 (형규 지정 2026-12-29). 끝에서는 반대쪽 끝으로 돈다
      if ((e.key === '[' || e.key === ']' || e.code === 'BracketLeft' || e.code === 'BracketRight') && !e.ctrlKey && !e.altKey && !e.metaKey
        && !e.target?.closest?.('input,textarea,select,[contenteditable="true"]') && !document.querySelector('dialog[open]')) {
        const tabs = [...document.querySelectorAll('#partner-tabs [data-partner]')];
        if (tabs.length > 1) {
          e.preventDefault();
          const step = (e.key === '[' || e.code === 'BracketLeft') ? -1 : 1;
          const at = tabs.findIndex((t) => +t.dataset.partner === view.selected);
          tabs[((at < 0 ? 0 : at) + step + tabs.length) % tabs.length].click();
          tabs[0].closest('#partner-tabs')?.querySelector('.active')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
        }
        return;
      }

      if (e.key === 'Escape' && selectedItem) { e.preventDefault(); clearItemTool(); }
    });
    $('#mail').onclick = () => advanceMail();
    $('#mail').onkeydown = e => {
      if((e.key==='Enter'||e.key===' ')&&!e.repeat){e.preventDefault();e.stopPropagation();advanceMail();}
    };
  }
  // 먹는 동안의 예약은 화면에서만 유지한다. 저장 후 재접속하면 바닥 먹이는 남고 다시 접근한다.
  const feeding = new Map();
  const animationId = (d) => SPRITE_BY_NAME[d.isEgg ? eggName(d) : C.getSpecies(d.speciesId).id];
  /** 부화 연출 중인 디지몬: uid → 지난 초 */
  const hatching = new Map();
  const HATCH = { id: 'e000_digitama', state: 'seq_1' };
  // 먹이 하나에 왼쪽 2·오른쪽 2, 최대 4마리가 함께 먹는다(형규 지정 2026-12-05, 예전 좌/우 1자리씩 최대 2마리).
  // 예전 양옆 자리에서 뒤 줄은 위로만, 앞 줄은 아래로만 옮긴 네 자리(옆으로는 비키지 않음). 네 마리가 함께 먹는 모습을 보이려는 배치다.
  // (원작 자리는 원작 px (±16, ±4) 고정이지만, 웹판은 형규 지정으로 몸 크기에 맞춘 옆 간격·위아래 ±27을 쓴다. 2026-12-05)
  // side 값: 왼뒤 -3 · 왼앞 -1 · 오른뒤 1 · 오른앞 3 (dir 왼쪽 -1·오른쪽 1, row 뒤 -1·앞 1)
  const EAT_SLOTS=[-1,1].flatMap(dir=>[-1,1].map(row=>({dir,row,side:dir*2+row})));
  const EAT_ROW_DY=9*CARE_SCALE; // 예전 양옆 자리에서 위·아래로 옮기는 거리(용품 도트 9px)
  // 식사 자리: 디지몬 몸 절반(사육장 배율) + 먹이 그림 가장자리(용품 배율). 입이 먹이 가장자리에 닿는다 (2026-12-04 용품 3배에 맞춤)
  const eatGap=d=>Math.max(26,(meta.get(animationId(d))?.body??24)*FARM_SCALE/2+6*CARE_SCALE);
  function eatSpot(d,f,side,gap=eatGap(d)){const dir=side<0?-1:1,row=side-dir*2;return {x:f.x+dir*gap,y:f.y+row*EAT_ROW_DY,side};}
  // 먹이를 케이지 테두리 가까이 놓으면 몸을 밖으로 내밀고 먹던 것(형규 제보 2027-01-02)을 막는다.
  // 원작: 벽 칸(0x207BD60이 0)에는 먹이를 놓지 못하고(0x2120ACC), 디지몬이 있는 쪽 자리를 골라(0x210F2FC) 안쪽에서 먹는다. 먹이로 걷는 동안의 칸 검사는 없다.
  // 웹판은 몸과 먹이 자리가 원작보다 커서 몸이 케이지 안에 드는 자리(standable)에만 앉고, 그런 자리가 하나도 없으면 먹이가 안쪽으로 조금 굴러온다.
  // 서 있는 그림이 아니라 먹는 동작 그림의 실제 윤곽 전체가 케이지 안이어야 한다 (형규 제보 2027-01-02 19:06, 0.78.3).
  // 먹는 그림은 서 있는 그림보다 넓고 standable은 몸의 85%만 보므로, 그것만으로는 거의 모든 종이 10~25px 나갔다.
  const roughInside=(p,spot)=>board.standable?.(p,spot)!==false;
  const seatInside=(p,spot)=>{
    if(!roughInside(p,spot))return false;
    const outline=typeof eatOutline==='function'?eatOutline(p,spot.side<0):null;
    return !outline||board.outlineInside(p,spot,outline);
  };
  const FOOD_ROLL_SPEED=260, FOOD_ROLL_MAX=360, rollMemo=new WeakMap();
  const insideSeats=(p,d,f,gap,test)=>EAT_SLOTS.filter(s=>test(p,eatSpot(d,f,s.side,gap)));
  /**
   * 먹이가 굴러갈 가장 가까운 위치: 그림이 케이지 안에 드는 자리가 두 곳(없으면 한 곳) 이상 나오는 곳.
   * 옮길 필요가 없거나 그런 곳이 없으면 null. 그런 곳은 있지만 지금 선 자리에서 곧장 갈 수 없으면 blocked(걸어 다니다가 길이 트이면 먹는다).
   */
  function foodRollTarget(p,d,f){
    const gap=eatGap(d);
    if(!board.cageAt||insideSeats(p,d,f,gap,seatInside).length)return null;
    // 결과가 없던 디지몬은 먹이나 몸이 24px 넘게 옮긴 뒤에만 다시 찾는다 (매 프레임 찾지 않게)
    let memo=rollMemo.get(f);if(!memo)rollMemo.set(f,memo=new Map());
    const key=`${d.uid}|${d.speciesId}`,was=memo.get(key);
    if(was&&Math.hypot(was.fx-f.x,was.fy-f.y)<1&&(!was.to||Math.hypot(was.x-p.x,was.y-p.y)<24))return was.to;
    // 그림 전체가 들어가는 곳이 먼저, 없으면(작은 케이지의 큰 디지몬) 몸 85%가 들어가는 곳
    const to=searchRoll(p,d,f,gap,seatInside)??(insideSeats(p,d,f,gap,roughInside).length?null:searchRoll(p,d,f,gap,roughInside));
    if(!to||to.blocked)memo.set(key,{to,x:p.x,y:p.y,fx:f.x,fy:f.y});
    return to;
  }
  function searchRoll(p,d,f,gap,test){
    let one=null,blocked=0;
    for(let r=8;r<=FOOD_ROLL_MAX;r+=8){
      const n=Math.max(8,Math.ceil(r/5));
      for(let i=0;i<n;i++){
        const a=i/n*Math.PI*2,q={x:f.x+Math.cos(a)*r,y:f.y+Math.sin(a)*r};
        if(board.cageAt(q)?.id!==(f.cageId??p.cageId))continue;
        const inside=insideSeats(p,d,q,gap,test);
        if(!inside.length||(inside.length<2&&one))continue;
        const open=board.canMove(p,q)?inside.filter(s=>board.canMove(p,s)).length:0;
        if(open>=2)return q;
        if(open)one??=q;
        else if(++blocked>=60)return one??{blocked:true};
      }
      if(one&&r>=Math.hypot(one.x-f.x,one.y-f.y)+64)return one;
    }
    return one??(blocked?{blocked:true}:null);
  }
  // 먹이를 놓을 수 있는 자리 (형규 지정 2027-01-02, 0.78.3): 원작이 벽 칸에 먹이를 놓지 못하게 하듯(0x2120ACC → 0x207BD60)
  // 테두리에 바짝 붙은 곳에는 놓지 못한다. 먹이 그림이 케이지 안에 들고, 그 케이지의 모든 디지몬이 몸을 내밀지 않고 먹을 자리가 있어야 한다.
  // 케이지에 견주어 몸집이 너무 커서 그런 자리가 바닥의 30%도 안 되는 디지몬은 따지지 않는다(놓을 곳 찾기가 힘들어지므로).
  // 굴러오는 것은 그런 디지몬과, 먹이를 놓은 뒤에 큰 디지몬이 들어오거나 진화했을 때만 남는다.
  const FOOD_OUTLINE=Array.from({length:12},(_,i)=>({x:Math.cos(i/6*Math.PI)*8*CARE_SCALE,y:Math.sin(i/6*Math.PI)*8*CARE_SCALE}));
  const eatRoom=new Map(), FOOD_ROOM_MIN=0.3;
  function hasEatRoom(p,d,cage){
    const key=`${d.speciesId}|${cage.kind}|${cage.rotation||0}`;
    if(eatRoom.has(key))return eatRoom.get(key);
    const gap=eatGap(d),o=board.cageCenter(cage);let all=0,open=0;
    for(let x=-720;x<=720;x+=24)for(let y=-480;y<=480;y+=24){
      const q={x:o.x+x,y:o.y+y};if(board.cageAt(q)?.id!==cage.id)continue;
      all++;if(insideSeats(p,d,q,gap,seatInside).length)open++;
    }
    const found=open>=all*FOOD_ROOM_MIN&&open>0;
    if(typeof eatOutline!=='function'||eatOutline(p,true))eatRoom.set(key,found); // 그림을 읽은 뒤의 결과만 기억한다
    return found;
  }
  function foodSpotOk(pt){
    if(!board.cageAt)return true;
    const cage=board.cageAt(pt);if(!cage)return false;
    if(board.outlineInside?.({cageId:cage.id},pt,FOOD_OUTLINE)===false)return false;
    return view.team.every(p=>{
      const d=p.cageId===cage.id?digi(p.uid):null;
      return !d||d.isEgg||insideSeats(p,d,pt,eatGap(d),seatInside).length>0||!hasEatRoom(p,d,cage);
    });
  }
  /** 저절로 놓이는 먹이(선물)를 놓을 수 있는 가장 가까운 자리로 옮긴다. 없으면 그대로 */
  function nearestFoodSpot(pt){
    if(foodSpotOk(pt))return pt;
    for(let r=10;r<=FOOD_ROLL_MAX;r+=10)for(let i=0,n=Math.ceil(r/3);i<n;i++){
      const a=i/n*Math.PI*2,q={x:pt.x+Math.cos(a)*r,y:pt.y+Math.sin(a)*r};
      if(foodSpotOk(q))return q;
    }
    return pt;
  }
  function rollFood(d,f,dt){
    const to=f.roll;if(!to)return;
    if(feeding.get(to.uid)?.food!==f)to.uid=d.uid; // 굴리던 디지몬이 떠나면 다음 디지몬이 이어서 굴린다
    if(to.uid!==d.uid)return;
    const dist=Math.hypot(to.x-f.x,to.y-f.y),step=Math.min(dist,FOOD_ROLL_SPEED*Math.max(0,dt));
    if(dist>0.01){f.x+=(to.x-f.x)*step/dist;f.y+=(to.y-f.y)*step/dist;}
    if(step>=dist){f.x=to.x;f.y=to.y;delete f.roll;board.attachFloorItem?.(f);}
  }
  const seatPenalty=(p,spot)=>(seatInside(p,spot)?0:roughInside(p,spot)?0.5:1)+Number(board.walkable?.(p,spot)===false);
  // 먹이 중앙을 밟지 않고 식사 자리 중 비어 있고 도달 가능한 곳을 고른다.
  // 먼저 자리를 잡은 디지몬이 그 자리를 지킨다. 나중에 온 디지몬은 남은 자리 중 가까운 곳으로 간다(크기 순서 없음, 형규 지정 2026-12-05)
  // 새로 자리를 잡을 때는 원작처럼 디지몬이 서 있는 쪽(먹이 기준 왼/오른쪽 두 자리 + 위/아래 두 자리)에서만 고르고
  // 대각선 반대편 자리는 고르지 않는다(원작 0x0210F2FC: x·y가 먹이보다 작으면 왼쪽·위쪽, 같거나 크면 오른쪽·아래쪽). 형규 지정 2026-12-05.
  // 이미 자리를 잡은 디지몬(preferred)은 원작처럼 다시 고르지 않고 그 자리를 지킨다.
  function foodSide(p,d,food,preferred){
    const f=food.roll??food; // 굴러가는 중이면 멈출 자리를 기준으로 앉는다
    if(food.cageId && p.cageId && food.cageId!==p.cageId)return null;
    if(!board.canMove(p,f))return null;
    // 네 자리(-3,-1,1,3)의 예약을 비트로 표시한다. 다른 개체가 먼저 옮긴 경우도 매번 확인한다.
    let occupied=0;
    const own=feeding.get(d.uid);
    for(const e of feeding.values())if(e.food===food&&e!==own)occupied|=1<<(e.side+3);
    const gap=eatGap(d);
    let fallback=null, penalty=Infinity;
    // 예약이 유효하면 후보 배열과 거리 정렬을 생략한다. 불편한 자리도 대안이 없으면 유지한다.
    if(preferred!==undefined&&!(occupied & (1<<(preferred+3)))){
      const spot=eatSpot(d,f,preferred,gap);
      if(board.canMove(p,spot)){
        penalty=seatPenalty(p,spot);
        if(!penalty)return spot;
        fallback=spot;
      }
    }
    const myDir=p.x<f.x?-1:1,myRow=p.y<f.y?-1:1;
    // 기존 자리 → 거리 순으로 검사한다. 안전한 자리가 나오면 다른 경로를 1px씩 검사할 필요가 없다.
    const candidates=EAT_SLOTS
      .filter(s=>s.side!==preferred&&!(occupied & (1<<(s.side+3)))&&(preferred!==undefined||s.dir===myDir||s.row===myRow))
      .map(s=>eatSpot(d,f,s.side,gap))
      .sort((a,b)=>Math.hypot(a.x-p.x,a.y-p.y)-Math.hypot(b.x-p.x,b.y-p.y));
    // 안전한 자리가 없으면 예전처럼 몸·바닥 조건을 가장 적게 어기는 자리를 고른다.
    for(const spot of candidates){
      if(!board.canMove(p,spot))continue;
      const out=seatPenalty(p,spot);
      if(!out)return spot;
      if(out<penalty){fallback=spot;penalty=out;}
    }
    if(!fallback||seatInside(p,fallback))return fallback;
    // 남은 자리가 모두 케이지 밖이면 대각선 반대편이라도 안쪽 자리를 찾고, 안쪽 자리가 다 찼으면 기다린다
    const all=EAT_SLOTS.map(s=>eatSpot(d,f,s.side,gap)).filter(s=>seatInside(p,s)&&board.canMove(p,s));
    return all.find(s=>!(occupied&(1<<(s.side+3))))??(all.length?null:fallback);
  }
  function approachFood(p,f,spot,dt){
    // 먹이로 가는 속도: 평소 걷기의 2.5배(초당 100, 원작 걷기와 거의 같음 — 형규 지정 2026-12-27), 배고픔·스트레스 등 기운 없는 상태면 ×1.5로 서두른다(원본 +0x184, C.farmWalkSpeed)
    const d=digi(p.uid),latched=d&&C.latchFarmLife(p,d);
    if(p.x===spot.x&&p.y===spot.y){p.target=p.x;p.direction=f.x>=p.x?1:-1;return true;}
    const speed=d?C.farmWalkSpeed(d,false,true,latched):C.FARM_WALK_SPEED*C.FARM_FOOD_WALK_MULT;
    const dist=Math.hypot(spot.x-p.x,spot.y-p.y),step=Math.min(dist,speed*Math.max(0,dt));
    if(dist>0.01)board.movePet(p,{x:p.x+(spot.x-p.x)*step/dist,y:p.y+(spot.y-p.y)*step/dist});
    const arrived=dist<1||Math.hypot(spot.x-p.x,spot.y-p.y)<1;
    p.target=p.x;p.direction=(arrived?f.x-p.x:spot.x-p.x)>=0?1:-1;
    return arrived;
  }
  // 배고픈 디지몬은 접근 → 정지 → 씹기 → 소비 순서로 행동한다.
  function seekFood(p, d, dt, changes) {
    // 잠들면 씹기 예약만 풀고, 바닥의 먹이와 재고는 그대로 둔다.
    if (C.isSleeping(d)) { feeding.delete(d.uid); return true; }
    const eating = feeding.get(d.uid);
    if (eating) {
      if (!view.foods.includes(eating.food) || eating.food.sweeping || d.isEgg || eating.cageId !== p.cageId || eating.species !== d.speciesId) {
        feeding.delete(d.uid);
        return false;
      }
      rollFood(d,eating.food,dt);
      const spot=foodSide(p,d,eating.food,eating.side);
      if(!spot){feeding.delete(d.uid);return false;}
      eating.side=spot.side;
      // 케이지 회전으로 식사 자리가 옮겨지면 다시 도착한 다음 주기부터 씹는다.
      if(Math.hypot(spot.x-p.x,spot.y-p.y)>=1){approachFood(p,eating.food,spot,dt);eating.elapsed=0;return true;}
      approachFood(p,eating.food,spot,0);
      eating.elapsed += dt;
      // 입 벌림 → 깨물기 한 주기마다 엔진에서 잔량과 포만감을 함께 갱신한다.
      if (eating.elapsed < animations.duration(animationId(d), 'eat')) return true;
      const food=eating.food,foodIndex = view.foods.indexOf(food), oldCount = view.foods.length;
      const r = C.biteFloorFood(save, view.foods, d.uid, foodIndex);
      feeding.delete(d.uid);
      if (r.ok) {
        view.foods = r.foods;
        save = r.save;
        // 원작 섭취음: 프로틴 027_3, 고기는 세대 3 이하 027_4 · 4 이상 027_2 (overlay9_18 0x0211BC04)
        globalThis.ChampSound?.play(food.kind === 'pill' ? 'protein' : C.getSpecies(d.speciesId).stage <= 3 ? 'feed' : 'feedLarge');
        // 한 입마다 엔진이 새 객체를 돌려주므로 반대편 디지몬의 자리/씹기 시간도 함께 이어준다.
        const left = r.foods[foodIndex], eater = save.digimon.find(x => x.uid === d.uid);
        const remains=r.foods.length===oldCount&&left&&left.x===food.x&&left.y===food.y&&left.remaining>0;
        for(const [uid,other] of feeding)if(other.food===food){if(remains)other.food=left;else feeding.delete(uid);}
        if (remains && (eater.hunger < 100 || left.kind === 'pill'))
          feeding.set(d.uid, {food: left, elapsed: 0, species: d.speciesId,cageId:p.cageId,side:eating.side});
        log(`${nameOf(d)}: ${r.message}`);
        effect = eating.food.kind === 'meat' ? null : { text: r.boosted ? '힘이 솟는다!' : eating.food.kind === 'pill' ? '오독오독' : '우웩…', color: r.boosted ? '#9dff8a' : '#ffe4a0', until: performance.now() + 1500, uid: d.uid };
        if (r.boosted && typeof startCareFx === 'function') startCareFx('aura', p, true);
      }
      // 잔량·포만감·섭취음은 한 입씩 반영하고, 화면 갱신과 저장만 프레임 끝에 모은다.
      if (r.ok && changes) changes.dirty = true;
      return true;
    }
    if (!view.foods.length || d.isEgg) return false;
    let best = null;
    for (const f of view.foods) {
      if(f.sweeping)continue; // 청소 중인 먹이는 새 식사 대상으로 고르지 않는다.
      // 고기는 배가 덜 찼으면 언제든(원작: 먹이가 0.5초마다 0x95를 보내고 배 < 용량이면 찾아감, 0x0210F6F4·0x02118B40).
      // 웹판은 매 프레임 살펴 바로 반응한다(형규 지정 2026-12-05, 예전 웹판 '포만감 60 미만' 기준은 원작에 없어 없앰).
      // 알약(프로틴)은 배와 상관없이 먹는다 (하루 5개까지)
      if (f.kind === 'pill' ? (d.protein ?? 0) >= 5 : d.hunger >= 100) continue;
      // 병든 디지몬은 썩은 먹이를 거부한다. 먹지 못하는 먹이 앞에서 계속 멈추지 않는다.
      if (f.kind === 'rotten' && d.sick) continue;
      // 몸집이 커서 구석 먹이 옆에는 발 디딜 자리조차 없을 때도(spot 없음) 먹이가 안쪽으로 굴러온다
      let spot=foodSide(p,d,f);if(f.roll&&(!spot||!seatInside(p,spot)))continue;
      if(!f.roll&&(!spot||!seatInside(p,spot))){
        // 먹고 있는 디지몬이 있으면 굴리지 않고 기다린다
        if([...feeding.values()].some(e=>e.food===f))continue;
        else{
          const to=foodRollTarget(p,d,f);
          if(to?.blocked||(!to&&!spot))continue;
          if(to){const next=foodSide(p,d,{...f,roll:to});if(next){spot=next;best=best&&best.dist<=Math.hypot(spot.x-p.x,spot.y-p.y)?best:{f,spot,dist:Math.hypot(spot.x-p.x,spot.y-p.y),roll:to};continue;}}
        }
        if(!spot)continue;
      }
      const dist=Math.hypot(spot.x-p.x,spot.y-p.y);
      if(!best||dist<best.dist)best={f,spot,dist};
      if(dist===0)break;
    }
    if(!best)return false;
    const {f,spot}=best;
    if(best.roll)f.roll={x:best.roll.x,y:best.roll.y,uid:d.uid};
    // 접근할 때부터 자리를 예약해 다섯째 개체가 같은 자리에 겹쳐 들어오지 않게 한다.
    feeding.set(d.uid,{food:f,elapsed:0,species:d.speciesId,cageId:p.cageId,side:spot.side});
    approachFood(p,f,spot,dt);
    return true;
  }
  // 머리 위 상태 말풍선. 이름 = web/assets/ui 그림. 잠든 동안은 말풍선 대신 원작 'Zzz'(sleep)만 띄운다.
  // 똥·프로틴 말풍선은 원작에 없어 쓰지 않는다 (형규 확인 2027-01-02)
  function bubbleOf(d) {
    if (d.isEgg) return null;
    if (C.isSleeping(d)) return 'sleep';
    if (d.sick) return 'bubble_sick';
    if (d.injured) return 'bubble_injured';
    if ((d.stress ?? 0) >= C.STRESS.show) return 'bubble_stress';
    if (d.hunger < 30) return 'bubble_hungry';
    return null;
  }
  // 원작 Zzz (common/e001_ikusei 애니메이션 9번: 셀 48~50, 10틱씩 반복). 원점은 그림의 (15,13)이고 몸이 보는 쪽으로 떠오른다
  const SLEEP_FX = { frames: 3, ticks: 10, ox: 15, oy: 13 };
  function drawSleep(g, at, scale, facingRight, t) {
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    const im = fxImage(`sleep_${still ? 1 : Math.floor(t * 60 / SLEEP_FX.ticks) % SLEEP_FX.frames + 1}`);
    if (!im.complete || !im.naturalWidth) return;
    g.save();
    g.imageSmoothingEnabled = false;
    g.translate(at.cx, at.top);
    if (facingRight) g.scale(-1, 1);
    g.drawImage(im, -SLEEP_FX.ox * scale, -SLEEP_FX.oy * scale, im.naturalWidth * scale, im.naturalHeight * scale);
    g.restore();
  }

  // ---------- 돌보기 ----------
  function apply(result) {
    if (result.ok) {
      save = result.save;
      const who = current();
      log(who ? `${nameOf(who)}: ${result.message}` : result.message);
      render();
      persist();
    } else toast(result.message);
    return result.ok;
  }
  function act(action) {
    if (battle || board.editing) return; // 케이지 편집 화면에서는 메뉴가 감춰져 있다(혹시 눌려도 무시)
    globalThis.ChampSound?.play('menu');
    const d = current();
    if (!d && ['clean', 'heal', 'release'].includes(action)) return toast('키우는 디지몬이 없습니다.');
    if (action === 'clean') apply(C.clean(save, d.uid));
    if (action === 'heal') apply(C.heal(save, d.uid));
    if (action === 'battle') battleMenu();
    if (action === 'shop') shopMenu();
    if (action === 'tamer') tamerInfo();
    if (action === 'dex') dexMenu();
    if (action === 'registry') registryMenu();
    if (action === 'medals') medalMenu();
    if (action === 'friends') { leaveFarm(); friends ? friends.open() : toast('지금은 친구 기능을 쓸 수 없습니다.'); }
    if (action === 'release') releaseMenu();
    if (action === 'hunt') huntMenu();
  }
  function fx(text, color = '#fff') {
    const who = current(); if (!who) return;
    effect = { text, color, until: performance.now() + 1500, uid: who.uid };
  }

  // ---------- 모달 ----------
  // 원작 '테이머 정보'·'달성률' 화면 (tamer_info 그림 위에 값을 얹는다)
  /**
   * 사육장 화면을 떠날 때 하던 훈련을 취소한다 (원작: 훈련 진행은 사육장 배우에만 있어 화면이 바뀌면 결과 없이 끝남, C.cancelTraining).
   * 다시 훈련하려면 디지몬을 시설에 옮겨 놓아야 한다.
   */
  function leaveFarm() {
    // 원작 육성 종료(arm9 0x205EB74): 먹은 프로틴을 다음 배틀의 분노 초로 정해 두고, 다녀오면 최대 2개로 남는다
    const before = save;
    save = C.leaveFarmProtein(save);
    if (save !== before) persist();
    const r = C.cancelTraining(save);
    if (!r.canceled.length) return;
    save = r.save;
    for (const p of view.team) if (r.canceled.includes(p.uid)) delete p.training;
    const names = r.canceled.map((uid) => nameOf(save.digimon.find((x) => x.uid === uid))).join(', ');
    log(`사육장을 떠나 ${names}의 훈련이 취소되었다. 다시 훈련하려면 시설에 옮겨 놓자.`);
    persist();
  }
  /** 사육장 디지몬 전적의 합 (테이머 정보·배틀 결과 화면) */
  function tamerRecord() {
    const sum = (k) => save.digimon.reduce((n, x) => n + (x[k] || 0), 0);
    return { battles: sum('battles'), wins: sum('wins') };
  }
  function tamerInfo() {
    leaveFarm();
    const d = C.dateOf(save.clock), rank = C.tamerRank(save);
    const { battles, wins } = tamerRecord();
    const open = C.huntFields(save).filter((f) => f.minRank <= rank && (!f.needTitle || save.titles.includes(f.needTitle))).length;
    const field = (x, y, w, text, cls = '', h = 0) => `<span class="info-field ${cls}" style="left:${(x / 256) * 100}%;top:${(y / 192) * 100}%;width:${(w / 256) * 100}%${h ? `;height:${(h / 192) * 100}%` : ''}">${esc(String(text))}</span>`;
    const body =
      `<div class="info-screen" style="background-image:url(assets/ui/tamer_info.png)">` +
      field(10, 40, 112, save.tamerName || '테이머', 'name') +
      field(134, 52, 112, C.rankName(rank)) +
      field(44, 75, 92, `${save.bits.toLocaleString()} bit`) +
      field(44, 117, 92, `${d.year}년차 ${d.seasonName} ${d.day}일`) +
      field(154, 117, 94, `${C.STAGE_LABEL[C.maxStageForRank(rank)]}까지`) +
      field(44, 157, 92, `${C.usedCapacity(save)} / ${C.capacityOf(save)}G`) +
      field(154, 157, 94, `${C.cageSpaceOf(save)}칸`) +
      // 달성률·배틀 데이터 칸: 그림의 짙은 초록 칸(y 26~37·48~59·70~81·113~124·135~146) 한가운데에 맞춘다 (형규 지적 2026-12-29 '숫자가 살짝 떠 있다')
      `</div><div class="info-screen" style="background-image:url(assets/ui/achievement.png)">` +
      field(118, 26, 100, `${save.titles.length} / ${C.TITLES.length}`, '', 12) +
      field(118, 48, 100, `${C.dexCount(save)} / ${C.DEX_ORDER.length}`, '', 12) +
      field(118, 70, 100, `${open} / ${C.FIELDS.length}`, '', 12) +
      field(118, 113, 100, `${battles}회`, '', 12) +
      field(118, 135, 100, battles ? `${Math.round((wins / battles) * 100)}%` : '-', '', 12) +
      `</div>${C.championWins(save) ? `<p class="hint">챔피언십 본선 우승 <b>${C.championWins(save)}회</b> · 모든 디지몬 능력치 <b>+${C.championBonusPercent(save)}%</b>${C.championPicksLeft(save) ? ` · 개체값 올리기 ${C.championPicksLeft(save)}회 남음` : ''}</p>` : ''}<p class="hint backup-hint">육성 기록은 이 브라우저에만 저장됩니다. <button type="button" class="quiet" data-backup-save>기록을 파일로 저장</button> (불러오기는 타이틀 화면 '기록 백업')</p>`;
    showModal('테이머 정보', body, 'TAMER INFO');
    $('#modal-body').querySelector('[data-backup-save]').onclick = () => { if (!persist()) return; const snap = window.SaveBackup.snapshot(); if (snap) { window.SaveBackup.download(snap); log('육성 기록을 파일로 저장했습니다.'); } };
  }
  // 타이틀 메달: 원작 데이터베이스의 메달 보기 화면 (medal-view.js, 형규 지정 2027-01-01)
  function medalMenu(selected = null) {
    leaveFarm();
    const scroll = $('#modal-body').querySelector('.mv-scroll')?.scrollTop || 0;
    showModal('타이틀 메달', window.medalViewHtml(C, save, selected, esc), 'TITLE MEDALS');
    $('#modal').classList.add('medal-modal');
    const body = $('#modal-body');
    body.querySelector('.mv-scroll').scrollTop = scroll;
    for (const b of body.querySelectorAll('[data-medal]')) b.onclick = () => {
      globalThis.ChampSound?.play('menu'); medalMenu(+b.dataset.medal);
      $('#modal-body').querySelector(`[data-medal="${b.dataset.medal}"]`)?.focus({ preventScroll: true });
    };
  }
  // 도감: 원작 도감 순서(arm9 0x020EDE78). 손에 넣거나 진화한 종만 내용이 보인다. 원작 설명 글은 옮기지 않는다
  // 도감 상세 쪽(스테이터스·프로필·필살기·진화형태)은 다른 디지몬을 골라도 유지한다 (형규 지적 2026-12-28)
  let dexTab = 'status';
  function dexMenu(selectedNo = null, tab = dexTab) {
    leaveFarm();
    dexTab = tab;
    const oldGrid=$('#modal-body').querySelector('.dex-grid'),scroll=oldGrid?.scrollTop||0;
    showModal('디지몬 도감',window.dexViewHtml(C,save,selectedNo,esc,dexTab),'DIGIMON DEX');
    const body=$('#modal-body'),grid=body.querySelector('.dex-grid');if(grid)grid.scrollTop=scroll;
    body.querySelectorAll('[data-dex]').forEach(b=>b.onclick=()=>{dexMenu(+b.dataset.dex);$('#modal-body').querySelector(`[data-dex="${b.dataset.dex}"]`)?.focus({preventScroll:true});});
    body.querySelectorAll('[data-dex-tab]').forEach(b=>b.onclick=()=>{globalThis.ChampSound?.play('menu');dexMenu(selectedNo,b.dataset.dexTab);$('#modal-body').querySelector(`[data-dex-tab="${b.dataset.dexTab}"]`)?.focus({preventScroll:true});});
    // 진화형태 쪽에서 등록한 디지몬을 누르면 그 디지몬으로 넘어가고 목록에서도 보이게 한다
    body.querySelectorAll('[data-dex-go]').forEach(b=>b.onclick=()=>{const no=+b.dataset.dexGo;dexMenu(no);$('#modal-body').querySelector(`[data-dex="${no}"]`)?.scrollIntoView({block:'nearest'});});
    body.querySelectorAll('[data-dex-unknown]').forEach(b=>b.onclick=()=>toast('아직 도감에 등록하지 않은 디지몬입니다.'));
  }
  function showModal(title, body, kicker = 'TAMER GUIDE', ok = '사육장으로 돌아가기') {
    if (huntPrep && kicker !== 'HUNT') {
      huntPrep.destroy();
      huntPrep=null;
    }
    $('#modal').classList.remove('battle-modal','battle-result-modal','day-change-modal','title-result-modal','battle-entry-modal','patch-modal','medal-modal','tamer-name-modal','friends-modal');
    $('#modal-title').textContent = title;
    $('#modal-body').innerHTML = body;
    $('#modal-kicker').textContent = kicker;
    $('#modal-ok').textContent = ok;
    $('#modal-ok').onclick = closeModal;
    $('#modal-ok').disabled = false;
    $('#close-modal').disabled = false;
    if (!$('#modal').open) {
      $('#modal').showModal();
      // 원작: 안내·확인 창이 열리는 소리는 누름 소리보다 3프레임 늦다. 상점·도감·사냥·배틀 접수는 창이 아니라 장면이라 나지 않는다
      if (!SCENE_MODAL.has(kicker)) setTimeout(() => globalThis.ChampSound?.play('popup'), 50);
    }
    $('#modal-ok').dataset.sound = SCENE_MODAL.has(kicker) && /닫기|취소|돌아/.test(ok) ? 'back' : '';
    // 메뉴 창의 원작 장면 배경곡 (sound-cues.js sceneBgm)
    const menu = { SHOP: 'shop', 'DIGIMON DEX': 'dex', HUNT: 'huntSelect', 'BATTLE ENTRY': 'battleEntry' }[kicker];
    globalThis.ChampSound?.setMenu?.(menu ? globalThis.ChampSound.cues?.sceneBgm?.[menu] : null);
  }
  // 원작에서 창이 아니라 따로 된 장면인 메뉴
  const SCENE_MODAL = new Set(['SHOP', 'DIGIMON DEX', 'HUNT', 'BATTLE ENTRY', 'AUTO BATTLE', 'BATTLE RESULT', 'TITLE MATCH RESULT']);
  function closeModal() {
    if (battle && !battle.done) return;
    $('#modal').close();
    if (dayEnding) return finishDay();
    if (battle) {
      battle = null;
      globalThis.ChampSound?.setMusic?.(null);
      globalThis.setTimeout?.(checkJogress, 0); // 모달이 닫힌 뒤에만 조그레스 안내를 열 수 있다.
      persist();
    }
  }

  // 케이지 편집 화면 효과 말풍선 (형규 지정 2026-12-17): 배치된 케이지나 아래 시설 목록에 포인터를 올리면
  // '케이지 효과' 창의 내용을 줄여 보여 준다. 훈련 결과·칸 수·케이지 레벨은 빼고 이름·정원·부가·상시 효과만(형규 지정 2026-12-17).
  let cageTipKey = '';
  function cageTipHtml(kind) {
    const type = L.types[kind];
    if (!type) return '';
    const cage = C.getCage(type.core), date = C.dateOf(save.clock), level = C.cageLevelOf(save, cage.id);
    const signed = (n) => (n > 0 ? `+${n}` : String(n));
    const range = ({ min, max, unit = '' }) => (min === max ? `${signed(min)}${unit}` : `${signed(min)}~${signed(max)}${unit}`);
    // 훈련 1회당: 오르는 능력치(훈련 결과 모든 경우를 합친 범위, 그 경우에 없으면 0) + 부가 효과(스트레스·배 등)
    // 형규 제보 2026-12-18: 예전에는 부가 효과(대부분 하락)만 보여 줬다
    const gains = [];
    if (C.isTrainingCage(cage)) {
      const outs = C.trainingPreview(cage, date.season, undefined, C.CAGE_LEVEL_FACTOR[level] ?? 1).outcomes;
      const labels = [...new Set(outs.flatMap((o) => o.changes.map((c) => c.label)))];
      for (const label of labels) {
        const hits = outs.map((o) => o.changes.find((c) => c.label === label));
        const min = Math.min(...hits.map((c) => c?.min ?? 0)), max = Math.max(...hits.map((c) => c?.max ?? 0));
        const unit = hits.find((c) => c?.unit)?.unit ?? '';
        if (min || max) gains.push({ label, min, max, unit });
      }
    }
    const side = [...gains, ...C.trainingSidePreview(cage.no, date.season, level)];
    if (cage.battleUp) side.push({ label: '배틀 수', min: cage.battleUp, max: cage.battleUp });
    const care = C.facilityCareEffects(cage.no, level);
    const careLabel = { hp: '현재 HP', stress: '스트레스', bond: '유대' };
    // 간격은 원본 사육 틱 → 게임 분 (C.CARE_TICK_MINUTES = 2)
    const interval = (t) => { const m = t * C.CARE_TICK_MINUTES; return m % 60 === 0 ? `${m / 60}시간` : `${m}분`; };
    const parts = [`<b>${esc(type.name)}</b> <small>정원 ${type.capacity}</small>`];
    if (side.length) parts.push(`<div class="tip-head">훈련 1회당</div><p>${side.map((c) => `${esc(c.label)} ${range(c)}`).join(', ')}</p>`);
    if (care.length) parts.push(`<div class="tip-head">상시 효과</div><p>${care.map((c) => `${careLabel[c.kind]} ${signed(c.amount)} / ${interval(c.every)}`).join(', ')}</p>`);
    if (cage.autoCare) parts.push('<div class="tip-head">자동 돌봄</div><p>포만감이 절반 아래면 고기를 놓아 주고, 배설물·오래된 먹이를 치웁니다.</p>');
    if (!side.length && !care.length && !cage.autoCare) parts.push(C.isTrainingCage(cage) ? '<p>훈련 시설입니다.</p>' : '<p>기본 사육용 케이지입니다.</p>');
    return parts.join('');
  }
  function showCageTip(info, x, y) {
    let tip = document.getElementById('cage-tip');
    if (!info || !cageEditing) { if (tip) tip.hidden = true; cageTipKey = ''; return; }
    if (!tip) { tip = document.createElement('div'); tip.id = 'cage-tip'; tip.className = 'cage-tip'; tip.setAttribute('role', 'tooltip'); document.body.appendChild(tip); }
    const key = `${info.kind}|${C.dateOf(save.clock).season}`;
    if (key !== cageTipKey) { tip.innerHTML = cageTipHtml(info.kind); cageTipKey = key; }
    tip.hidden = false;
    // 포인터 오른쪽 아래에 두되 화면 밖으로 나가면 반대쪽으로 넘긴다
    const w = tip.offsetWidth, h = tip.offsetHeight, pad = 14;
    let left = x + pad, top = y + pad;
    if (left + w > innerWidth - 4) left = x - w - pad;
    if (top + h > innerHeight - 4) top = y - h - pad;
    tip.style.left = `${Math.max(4, left)}px`;
    tip.style.top = `${Math.max(4, top)}px`;
  }

  // 설치 시설의 훈련과 상시 돌봄을 같은 창에서 조회한다.
  // 보기 개선 (형규 지정 2026-12-26, 로드맵 79): 맨 위 한 줄 요약, 결과 비율 막대, 좋아지는 값은 초록·나빠지는 값은 빨강 칩,
  // 안내는 짧은 목록으로. 색은 부호가 아니라 디지몬에게 좋은지로 정한다(스트레스는 오르면 빨강)
  function trainingMenu(cageId=view.team[view.selected]?.cageId) {
    const cages=view.layout,chosen=cages.find(c=>c.id===cageId)||cages[0];
    if(!chosen)return toast('설치된 케이지가 없습니다.');
    const type=L.types[chosen.kind];
    const cage=C.getCage(type.core),date=C.dateOf(save.clock),learner=current(),level=C.cageLevelOf(save,cage.id);
    const factor=C.CAGE_LEVEL_FACTOR[level]??1;
    const preview=C.isTrainingCage(cage)?C.trainingPreview(cage,date.season,learner?.personality,factor):null;
    const signed=n=>n>0?`+${n}`:String(n);
    const range=({min,max,unit=''})=>min===max?`${signed(min)}${unit}`:`${signed(min)}${unit} ~ ${signed(max)}${unit}`;
    const badWhenUp=new Set(['스트레스','부상 위험도']);
    const tone=(label,min,max)=>{const flip=badWhenUp.has(label)?-1:1;const lo=Math.min(min*flip,max*flip),hi=Math.max(min*flip,max*flip);return lo>=0&&hi>0?'up':hi<=0&&lo<0?'down':'mixed';};
    const chip=(label,c)=>`<span class="cfx-chip ${tone(label,c.min,c.max)}"><b>${esc(label)}</b> ${range(c)}</span>`;
    // 각 결과에 공통으로 붙는 효과는 결과 아래에서 한 번만 표시한다.
    const side=C.trainingSidePreview(cage.no,date.season,level);
    if(cage.battleUp)side.push({label:'배틀 수',min:cage.battleUp,max:cage.battleUp});
    const care=C.facilityCareEffects(cage.no,level);
    const careLabel={hp:'현재 HP',stress:'스트레스',bond:'유대'};
    const interval=t=>{const minutes=t*C.CARE_TICK_MINUTES;return minutes%60===0?`${minutes/60}시간`:`${minutes}분`;}; // 원본 사육 틱 → 게임 분
    // 한 줄 요약: 가장 자주 나오는 결과에서 좋아지는 값·나빠지는 값, 휴식 시설은 상시 효과
    let summary='';
    if(preview?.outcomes.length){
      const main=[...preview.outcomes].sort((x,y)=>y.weight-x.weight)[0];
      const ups=main.changes.filter(c=>tone(c.label,c.min,c.max)==='up').map(c=>c.label),downs=main.changes.filter(c=>tone(c.label,c.min,c.max)==='down').map(c=>c.label);
      const jong=w=>{const c=w.charCodeAt(w.length-1)-0xac00;return c>=0&&c<11172&&c%28!==0;}; // 받침 있음
      summary=ups.length?`주로 <b class="up">${ups.map(esc).join('·')}</b>${jong(ups.at(-1))?'을':'를'} 올리는 시설${downs.length?` · 대신 <b class="down">${downs.map(esc).join('·')}</b>${jong(downs.at(-1))?'이':'가'} 내려갈 수 있어요`:''}`:'훈련 결과는 아래를 보세요';
    }else if(care.length){
      const words=care.filter(c=>tone(careLabel[c.kind],c.amount,c.amount)==='up').map(c=>({hp:'HP 회복',stress:'스트레스 감소',bond:'유대 상승'})[c.kind]);
      const worse=care.filter(c=>tone(careLabel[c.kind],c.amount,c.amount)==='down').map(c=>({hp:'HP 감소',stress:'스트레스 상승',bond:'유대 감소'})[c.kind]);
      summary=words.length?`머무는 동안 <b class="up">${words.join('·')}</b>${worse.length?` · 대신 <b class="down">${worse.join('·')}</b>`:''}`:worse.length?`머무는 동안 <b class="down">${worse.join('·')}</b>`:'머무는 동안 상태가 조금씩 바뀌는 시설';
    }
    const tags=[`Lv${level+1}`];
    if(type.capacity)tags.push(`정원 ${type.capacity}`);
    if(preview){tags.push(`${esc(date.seasonName)} 기준`);if(level)tags.push(`훈련 결과 기본값 ×${factor}`);tags.push(preview.source==='original'?'원본 시설 결과표':'웹판 임시 효과');if(learner?.personality==='솔직')tags.push('솔직: 증가량1.15배(정수 반올림)');}
    const outcomes=preview?preview.outcomes.map(row=>`<div class="cfx-row"><div class="cfx-rate"><b>${row.weight}%</b><i style="width:${Math.max(4,Math.min(100,row.weight))}%"></i></div><div class="cfx-chips">${row.changes.length?row.changes.map(c=>chip(c.label,c)).join(''):'<span class="cfx-chip mixed">능력치·종족·속성·내성 변화 없음</span>'}</div></div>`).join(''):'';
    const notes=[];
    if(preview){
      notes.push(`시설 동작을 세 번(운동장·경기장·초원·해변의 달리기와 연구소는 한 번) 마치면 위 결과 중 하나가 적용됩니다${side.length?'(부가 효과 포함)':''}.`);
      notes.push('실제 증감은 개체의 상·하한에 따라 달라질 수 있습니다.');
      notes.push('포만감이 바닥나거나 스트레스가 높으면 부상 위험도가 더 오릅니다.');
      notes.push('훈련은 배치당 한 번이며, 잠들거나 먹는 동안에는 진행되지 않습니다.');
    }
    showModal('케이지 효과',`<div class="cfx">
      <div class="cfx-top"><label class="cfx-pick">시설 <select id="training-cage">${cages.map(c=>`<option value="${esc(c.id)}"${c.id===chosen.id?' selected':''}>${esc(L.types[c.kind].name)}</option>`).join('')}</select></label>
      <div class="cfx-tags">${tags.map(t=>`<span>${t}</span>`).join('')}</div></div>
      ${summary?`<p class="cfx-summary">${summary}</p>`:''}
      ${preview?`<section class="cfx-sec"><h4>훈련 결과 <small>발생 비율 · 한 번 훈련하면 이 중 하나</small></h4>${outcomes}</section>`:''}
      ${side.length?`<section class="cfx-sec"><h4>훈련 1회당 부가 효과</h4><div class="cfx-chips">${side.map(c=>chip(c.label,c)).join('')}</div></section>`:''}
      ${care.length?`<section class="cfx-sec"><h4>케이지 상시 효과</h4>${care.map(c=>`<div class="cfx-care"><b>${careLabel[c.kind]}</b><span>게임 ${interval(c.every)}마다</span>${chip(careLabel[c.kind],{min:c.amount,max:c.amount}).replace(`<b>${careLabel[c.kind]}</b> `,'')}</div>`).join('')}</section>`:''}
      ${cage.autoCare?`<section class="cfx-sec"><h4>자동 돌봄</h4><p class="cfx-text">포만감이 절반 아래로 내려간 디지몬이 있으면 가진 고기를 바닥에 놓아 주고, 배설물과 오래된 먹이를 빗자루로 치웁니다.</p></section>`:''}
      ${!preview&&!side.length&&!care.length&&!cage.autoCare?'<p class="cfx-summary">기본 사육용 케이지입니다.</p>':''}
      ${notes.length?`<ul class="cfx-notes">${notes.map(n=>`<li>${n}</li>`).join('')}</ul>`:''}
    </div>`,'TRAINING');
    $('#training-cage').onchange=e=>trainingMenu(e.target.value);
  }

  // 상점: 상품을 누르면 위에 그 물건 그림·설명·값이 나오고 '구매'로 산다 (원작 상점 overlay9_17처럼, 형규 지정 2026-12-03)
  let shopPick = -1;
  function shopMenu(keepId) {
    leaveFarm();
    if (keepId === undefined) globalThis.shopQty = 1; // 상점을 새로 열면 개수 1
    const catalog = () => C.shopItems(save).filter(item => item.id !== 'rotten');
    let items = catalog();
    if (keepId !== undefined) shopPick = items.findIndex((it) => it.id === keepId);
    if (!(shopPick < items.length)) shopPick = -1;
    const listTop = $('#modal-body .shop-list')?.scrollTop ?? 0, pageTop = $('#modal-body')?.scrollTop ?? 0;
    showModal('상점', globalThis.shopViewHtml(C, save, items, shopPick), 'SHOP');
    const body = $('#modal-body');
    globalThis.fitShopArt?.(body.querySelector('.shop-detail'));
    // 다시 그려도 목록 스크롤 위치를 지킨다
    if (keepId !== undefined) { body.scrollTop = pageTop; const list = body.querySelector('.shop-list'); if (list) list.scrollTop = listTop; }
    const shopList = body.querySelector('.shop-list');
    globalThis.fitShopRowIcons?.(shopList, C, save, items);
    const refreshDetail = () => {
      const detail = body.querySelector('.shop-detail');
      detail.innerHTML = globalThis.shopDetailHtml(C, save, items, shopPick, globalThis.shopQty);
      globalThis.fitShopArt?.(detail);
      wireBuy();
    };
    const wireBuy = () => {
      const buyButton = body.querySelector('[data-shop-buy]');
      if (!buyButton) return;
      // 개수 조절 (형규 지정 2026-12-27): 1·5·10 단추와 원하는 개수 칸. 살 수 있는 최대로 맞추고 구매 단추에 합계를 보인다
      const item0 = items[+buyButton.dataset.shopBuy];
      const input = body.querySelector('[data-shop-qty-input]');
      const setQty = (v) => {
        const most = Math.max(1, C.shopMaxBuy(save, item0));
        const n = Math.max(1, Math.min(most, Math.floor(Number(v)) || 1));
        globalThis.shopQty = n;
        if (input && document.activeElement !== input) input.value = String(n);
        body.querySelectorAll('[data-shop-qty]').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.shopQty === n)));
        buyButton.textContent = globalThis.shopBuyLabel(C, save, item0, n);
        return n;
      };
      body.querySelectorAll('[data-shop-qty]').forEach((b) => { b.onclick = () => { setQty(+b.dataset.shopQty); if (input) input.value = b.dataset.shopQty; globalThis.ChampSound?.play('menu'); }; });
      // −/＋ (원작 상점 개수 단추, overlay9_17 0x02111748~): 짧게 누르면 1개, 40프레임 넘게 누르고 있으면 프레임마다 1개, 60프레임부터 2개
      body.querySelectorAll('[data-shop-step]').forEach((b) => {
        const step = +b.dataset.shopStep, qty = () => Number(globalThis.shopQty) || 1;
        let raf = 0, from = 0, done = 0, held = false, pressed = false;
        const put = (n) => { const before = qty(), now = setQty(before + n); if (input) input.value = String(now); return now !== before; };
        const tick = (now) => {
          const frames = Math.floor((now - from) / (1000 / 60));
          if (!b.isConnected || !pressed) return stop();
          for (; done < frames; done++) if (done >= 40 && !put(step * (done >= 60 ? 2 : 1))) break;
          done = frames;
          if (frames >= 40 && !held) { held = true; globalThis.ChampSound?.setLoop?.('quantity', true); }
          raf = requestAnimationFrame(tick);
        };
        const stop = () => { pressed = false; cancelAnimationFrame(raf); globalThis.ChampSound?.setLoop?.('quantity', false); };
        b.onpointerdown = (e) => { if (e.button) return; pressed = true; held = false; done = 0; from = performance.now(); b.setPointerCapture?.(e.pointerId); raf = requestAnimationFrame(tick); };
        b.onpointerup = b.onpointercancel = b.onlostpointercapture = stop;
        b.onclick = () => { if (held) { held = false; return; } put(step); globalThis.ChampSound?.play('quantity'); };
      });
      if (input) {
        input.oninput = () => { if (input.value !== '') setQty(input.value); };
        input.onchange = input.onblur = () => { input.value = String(setQty(input.value)); };
        input.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); input.value = String(setQty(input.value)); buyButton.click(); } };
      }
      buyButton.onclick = () => {
        const item = items[+buyButton.dataset.shopBuy];
        const previousBits = save.bits;
        const r = item.stock ? C.buyMany(save, item, setQty(input?.value ?? globalThis.shopQty ?? 1)) : C.buy(save, item);
        if (r.ok) {
          save = r.save;
          globalThis.ChampSound?.play('buy'); // 원작: 값을 치르면 MENU_SE_078 (overlay9_17 0x02111A60·0x0211222C)
          log(r.message);
          render();
          persist();
          toast(r.message);
          // 장비가 품절되거나 케이지가 레벨 업 상품으로 바뀔 때만 목록을 다시 만든다.
          // 같은 진열이면 내려받는 중인 그림과 스크롤을 보존하고 바뀐 가격 표시만 고친다.
          const next = catalog();
          if (next.length !== items.length || next.some((it, i) =>
              it.id !== items[i].id || it.name !== items[i].name || it.price !== items[i].price)) {
            shopMenu(item.id);
            return;
          }
          items = next;
          body.querySelector('[data-shop-bits]').textContent = `소지 비트 ${save.bits.toLocaleString('ko-KR')} ฿`;
          for (const row of shopList.querySelectorAll('[data-shop-pick]')) {
            const price = items[+row.dataset.shopPick].price;
            if ((previousBits < price) !== (save.bits < price)) row.classList.toggle('short', save.bits < price);
          }
          refreshDetail();
        } else toast(r.message);
      };
    };
    let picked = body.querySelector('[data-shop-pick][aria-pressed="true"]');
    // 상품마다 클릭 함수를 만들지 않고 목록에서 한 번만 처리한다.
    shopList.onclick = (event) => {
      const b = event.target.closest('[data-shop-pick]');
      if (!b || !shopList.contains(b)) return;
      // 고르면 위의 그림·설명만 바꾼다(목록은 그대로)
      shopPick = +b.dataset.shopPick;
      globalThis.shopQty = 1; // 다른 상품을 고르면 개수는 1부터
      // 상품을 고를 때 목록 전체를 다시 꾸미지 않고 바뀐 두 단추만 갱신한다.
      if (picked !== b) {
        picked?.setAttribute('aria-pressed', 'false');
        b.setAttribute('aria-pressed', 'true');
        picked = b;
      }
      refreshDetail();
      globalThis.ChampSound?.play('menu');
    };
    wireBuy();
  }

  $('#capacity-release')?.addEventListener('click', () => releaseMenu());
  // 사육장과 정보 칸 사이를 끌어 정보 칸 넓이를 바꾼다 (형규 지정 2026-12-29, PC 화면만). 이 기기에 기억한다.
  // 최소 넓이는 정보 칸 글이 깨지지 않는 넓이(SIDE_MIN), 최대는 화면 절반
  const SIDE_KEY = 'champion-side-width', SIDE_MIN = 300;
  (function initSideResizer() {
    const handle = $('#side-resizer'), layout = document.querySelector('.layout');
    if (!handle || !layout) return;
    const maxW = () => Math.max(SIDE_MIN, Math.floor(layout.getBoundingClientRect().width / 2));
    const apply = (w, save) => {
      if (!Number.isFinite(w)) { layout.style.removeProperty('--side-w'); try { localStorage.removeItem(SIDE_KEY); } catch { /* 무시 */ } return; }
      const v = Math.round(Math.max(SIDE_MIN, Math.min(maxW(), w)));
      layout.style.setProperty('--side-w', `${v}px`);
      handle.setAttribute('aria-valuenow', String(v));
      if (save) { try { localStorage.setItem(SIDE_KEY, String(v)); } catch { /* 무시 */ } }
    };
    try { const saved = Number(localStorage.getItem(SIDE_KEY)); if (saved) apply(saved, false); } catch { /* 무시 */ }
    handle.setAttribute('aria-valuemin', String(SIDE_MIN));
    handle.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      handle.setPointerCapture?.(e.pointerId);
      document.body.classList.add('side-resizing');
      const right = layout.getBoundingClientRect().right;
      const move = (ev) => apply(right - ev.clientX - 5, false);
      const up = (ev) => {
        handle.removeEventListener('pointermove', move);
        handle.removeEventListener('pointerup', up);
        handle.removeEventListener('pointercancel', up);
        document.body.classList.remove('side-resizing');
        apply(right - ev.clientX - 5, true);
      };
      handle.addEventListener('pointermove', move);
      handle.addEventListener('pointerup', up);
      handle.addEventListener('pointercancel', up);
    });
    handle.addEventListener('dblclick', () => apply(NaN));
    handle.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      const now = document.querySelector('aside')?.getBoundingClientRect().width || SIDE_MIN;
      apply(now + (e.key === 'ArrowLeft' ? 20 : -20), true);
    });
    // 창 크기가 바뀌어 기억한 넓이가 화면 절반을 넘으면 다시 맞춘다
    window.addEventListener('resize', () => { const w = parseFloat(layout.style.getPropertyValue('--side-w')); if (w > maxW()) apply(w, false); });
  })();
  // 놓아주기는 디지몬 정보의 이름 줄로 옮겼다(형규 지정 2026-12-29). 누르면 경고 창에서 '놓아준다'를 눌러야 놓아준다
  $('#release-btn')?.addEventListener('click', () => act('release'));
  // 아래 단추 줄 줄이기(형규 지정 2026-12-29): 배틀·사냥·상점은 그대로 두고 도감·테이머 정보·메일함·플레이 가이드는 '메뉴'에 묶는다
  const moreBtn = $('#more-btn'), moreMenu = $('#more-menu');
  const setMore = (open) => {
    if (!moreBtn || !moreMenu) return;
    moreMenu.hidden = !open;
    moreBtn.setAttribute('aria-expanded', String(open));
  };
  moreBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    setMore(moreMenu.hidden);
    globalThis.ChampSound?.play('menu');
    if (!moreMenu.hidden) moreMenu.querySelector('button')?.focus({ preventScroll: true });
  });
  moreMenu?.addEventListener('click', (e) => { if (e.target.closest('button')) setMore(false); });
  // 케이지 편집도 메뉴로 옮겼다(형규 지정 2026-12-29, 도구 줄의 '케이지'와 숫자 단축키는 없앰). 편집 중에는 사육장 아래 '✓ 편집 완료'로 끝낸다
  $('#more-cage')?.addEventListener('click', () => { if (!farmInputBlocked() && !board.editing) $('#edit-cages')?.click(); });
  document.addEventListener('click', (e) => { if (moreMenu && !moreMenu.hidden && !e.target.closest?.('#more-menu,#more-btn')) setMore(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && moreMenu && !moreMenu.hidden) { setMore(false); moreBtn?.focus(); } });
  function renderEggChoice(d, locked) {
    const btn = $('#return-egg');
    if (!btn) return;
    const ticks = d ? C.manualEggRemaining(d) : null;
    if (btn.hidden !== (ticks === null)) btn.hidden = ticks === null;
    if (ticks === null) return;
    btn.disabled = locked || ticks !== 0;
    if (!ticks) return setText('#return-egg', '디지에그로 돌아가기');
    const total = ticks * C.CARE_TICK_MINUTES, hours = Math.floor(total / 60), minutes = total % 60;
    const left = [hours && `${hours}시간`, minutes && `${minutes}분`].filter(Boolean).join(' ');
    setText('#return-egg', `디지에그화 · 수명 ${C.MANUAL_EGG_PERCENT}%까지 ${left}`);
  }

  // 사육장 안에서의 선택이다. 취소해도 다른 개체의 훈련이 중단되지 않게 leaveFarm은 부르지 않는다.
  function manualEggMenu() {
    const d = current();
    if (farmInputBlocked() || !d || C.manualEggRemaining(d) !== 0) return;
    const target = d.jogress ? '조그레스가 풀리고 두 마리가 각각 디지에그로 돌아갑니다.' : '지금 디지에그로 돌아갑니다.';
    showModal('디지에그로 돌아갈까요?',
      `<p><b>${esc(nameOf(d))}</b> · ${target}</p><p>수명이 다했을 때처럼 디지에그화 횟수와 보너스가 적용됩니다. 이번 생의 배틀 기록은 초기화되며 되돌릴 수 없어요.</p><div class="tbtn-row"><button type="button" class="tbtn small" id="confirm-egg">디지에그로 돌아간다</button></div>`,
      'DIGI-EGG', '계속 키운다');
    $('#modal-ok').focus?.();
    $('#confirm-egg').onclick = () => {
      if (!$('#modal').open || current()?.uid !== d.uid) return;
      const result = C.returnToEgg(save, d.uid);
      closeModal();
      if (!result.ok) return toast(result.message);
      save = result.save;
      feeding.delete(d.uid);
      trainingFloats.delete(d.uid);
      result.events.forEach(logEvent);
      render(); // 비워진 용량으로 다른 디지몬의 진화 조건도 즉시 다시 확인한다.
      persist();
      toast(result.message);
    };
  }
  $('#return-egg')?.addEventListener('click', manualEggMenu);

  // 디지몬 등록 (2회차 도감 보상, 형규 지정 2027-01-01, core registry.ts). 본선에서 우승한 뒤에만 메뉴에 보인다
  // 화면은 도감과 같은 틀(registry-view.js, 형규 지정). 고른 탭과 목록 거르기는 다시 열어도 유지한다
  let registryTab = 'register', registryFilter = 'all';
  function registryMenu(selectedNo = null, just = false) {
    leaveFarm();
    const scroll = $('#modal-body').querySelector('.registry-browser .dex-grid')?.scrollTop || 0;
    showModal('디지몬 등록', window.registryViewHtml(C, save, selectedNo, esc, registryTab, registryFilter, just), 'REGISTRY');
    const body = $('#modal-body'), grid = body.querySelector('.dex-grid');
    if (grid) grid.scrollTop = scroll;
    const redraw = (focus, no = selectedNo) => { registryMenu(no); $('#modal-body').querySelector(focus)?.focus({ preventScroll: true }); };
    for (const b of body.querySelectorAll('[data-reg-no]')) b.onclick = () => { registryTab = 'register'; redraw(`[data-reg-no="${b.dataset.regNo}"]`, +b.dataset.regNo); };
    for (const b of body.querySelectorAll('[data-reg-tab]')) b.onclick = () => { globalThis.ChampSound?.play('menu'); registryTab = b.dataset.regTab; redraw(`[data-reg-tab="${registryTab}"]`); };
    for (const b of body.querySelectorAll('[data-reg-filter]')) b.onclick = () => { registryFilter = b.dataset.regFilter; if (grid) grid.scrollTop = 0; redraw(`[data-reg-filter="${registryFilter}"]`); };
    for (const b of body.querySelectorAll('[data-register]')) b.onclick = () => registerConfirm(+b.dataset.register);
  }
  function registerConfirm(uid) {
    const d = save.digimon.find((x) => x.uid === uid);
    if (!d || C.registerReason(save, d)) return;
    const name = nameOf(d), no = C.DEX_ORDER.indexOf(d.speciesId) + 1;
    showModal('이 디지몬을 등록할까요?', `<div class="reg-confirm-art">${window.dexPortraitHtml(d.speciesId, { fit: [200, 130, 3] })}</div><p class="release-warn">⚠ <b>${esc(name)}</b>을(를) 등록하면 <b>사육장을 떠나고 되돌릴 수 없습니다.</b> 사냥터에서도 다시 만날 수 없습니다.</p><p class="hint">${esc(C.getSpecies(d.speciesId).name)} · +${C.registryPoint(d.speciesId)}점</p>${d.jogress?.partner ? `<p class="warn">조그레스한 디지몬이라 함께 지내는 ${esc(C.getSpecies(d.jogress.partner.speciesId).name)}도 같이 떠납니다.</p>` : ''}<div class="tbtn-row"><button type="button" class="tbtn small red" id="confirm-register">등록한다</button></div>`, 'REGISTRY', '그만둔다');
    $('#modal-ok').onclick = () => registryMenu(no);
    $('#confirm-register').onclick = () => {
      const r = C.registerDigimon(save, uid);
      if (!r.ok) return toast(r.message);
      save = r.save;
      feeding.delete(uid);
      view.selected = 0;
      log(`${name}: ${r.message}`);
      for (const g of r.gained) log(`등록 보상: ${C.REGISTRY_LABEL[g.kind](g.value)}`);
      registryTab = 'register';
      render(); persist(); registryMenu(no, true);
      toast(r.gained.length ? `등록 보상! ${r.gained.map((g) => C.REGISTRY_LABEL[g.kind](g.value)).join(', ')}` : r.message);
    };
  }
  function releaseMenu() {
    leaveFarm();
    const d = current();
    if (!d) return toast('키우는 디지몬이 없습니다.');
    showModal(
      '디지몬을 놓아줄까요?',
      `<p class="release-warn">⚠ <b>${esc(nameOf(d))}</b>을(를) 놓아주면 <b>되돌릴 수 없습니다.</b> 키운 능력치와 진행이 함께 사라지고, 사육 용량이 그만큼 비워집니다.</p>${d.isEgg?'':'<p class="hint">놓아준 디지몬은 가끔 사냥터에서 다시 만날 수 있습니다. 최근에 놓아준 3마리까지 기억합니다.</p>'}${d.jogress ? `<p class="warn">조그레스한 디지몬이라 함께 지내는 ${esc(C.getSpecies(d.jogress.partner.speciesId).name)}도 같이 떠납니다.</p>` : ''}<div class="tbtn-row"><button type="button" class="tbtn small red" id="confirm-release">놓아준다</button></div>`,
      'RELEASE', '그만둔다',
    );
    $('#confirm-release').onclick = () => {
      const r = C.release(save, d.uid);
      if (r.ok) {
        save = r.save;
        feeding.delete(d.uid); // 놓아준 개체의 식사 예약만 해제한다. 먹이 결과/인덱스는 존재하지 않는다.
        log(`${nameOf(d)}을(를) 놓아주었습니다.`);
        view.selected = 0;
        render();
        persist();
      } else toast(r.message);
      closeModal();
    };
  }

  // ---------- 배틀 ----------
  const canFight = (d) => !d.isEgg && !d.sick && !d.injured && !d.dying && C.hpOf(d) > 0;
  function members(format,selection) {
    if(Array.isArray(selection))return selection.slice(0,format).map(uid=>save.digimon.find(d=>d.uid===uid)).filter(Boolean);
    const first = current();
    if (!first) return [];
    const rest = save.digimon.filter((d) => d.uid !== first.uid && canFight(d));
    return [first, ...rest].slice(0, format);
  }
  function battleMenu(challengeOnly = false, friend = null) {
    leaveFarm();
    window.openBattleEntry({C,getSave:()=>save,showModal,$,esc,nameOf,canFight,prepare:prepareBattle,start:startBattle,persist,challengeOnly,friend,tutorial:startBattleTutorial,openFriends:friends&&(()=>friends.open()),toggleTitleCheck:(id)=>{save=C.toggleTitleCheck(save,id);globalThis.ChampSound?.play('menu');persist();},renameTeam:(name)=>{const r=C.renameTeam(save,name);if(r.ok){save=r.save;persist();}return r;}});
    // 원작은 도전을 받으면 바로 그 배틀로 넘어가고 도전장이 따로 남지 않는다(arm9 0x0208B8A8). 배틀을 시작하지 않고 창을 닫으면 도전은 사라진다
    if (challengeOnly) $('#modal').addEventListener('close', () => setTimeout(() => {
      if ($('#modal').open || !save.challenge || battle) return; // 다시 열린 창(앞 창의 늦은 close 이벤트)이면 포기가 아니다
      const from = save.challenge.from;
      save = { ...save }; delete save.challenge; persist();
      log(`${from}의 도전을 포기했습니다.`);
    }, 0), { once: true });
  }
  function startBattle(setup, selection, prepared) {
    const team = setup.tutorial ? setup.tutorial.team : members(setup.format,selection);
    if (!team.length || team.some(d=>!canFight(d))) return toast('출전할 수 있는 디지몬이 없어요. (알·병·부상은 출전 불가)');
    // 원작처럼 3:3도 1~3마리로 출전할 수 있다(형규 확인 2026-12-25). 고른 디지몬이 사라졌으면 다른 디지몬으로 채우지 않고 거부한다
    if (!setup.tutorial && Array.isArray(selection) && team.length !== Math.min(selection.length, setup.format)) return toast('고른 디지몬을 찾을 수 없어요. 다시 골라 주세요.');
    if(new Set(team.map(d=>d.uid)).size!==team.length)return toast('같은 디지몬을 중복 출전시킬 수 없어요.');
    if(setup.match){const problems=C.entryProblems(setup.match,team);if(problems.length)return toast(problems.join(', '));}
    // 원본: 타이틀 참가비는 출전을 정할 때 내고, 모자라면 출전할 수 없다 (overlay9_10 0x2115DE8)
    if(setup.match?.fee){const paid=C.payEntryFee(save,setup.match);if(!paid.ok)return toast('소지금이 부족합니다.');save=paid.save;persist();log(`참가비 ${setup.match.fee.toLocaleString('ko-KR')} ฿ 지불`);}
    const red = setup.practice ? setup.practice.red.map((uid) => save.digimon.find((d) => d.uid === uid)) : null;
    if (red && (red.some((d) => !d || !canFight(d)) || C.practiceProblem(team.map((d) => d.uid), setup.practice.red))) return toast('연습 배틀 팀을 다시 정해 주세요.');
    const {foes,map}=red?{foes:C.practiceEntrants(red,C.tamerBonusPercent(save)),map:prepared.map}:prepared??prepareBattle(setup);
    // 도전장은 로비 진입이 아닌 실제 출전 시 소모한다.
    if (setup.rival) { save = { ...save, challenge: undefined }; delete save.challenge; persist(); }
    const state = C.createBattle(
      red ? C.practiceEntrants(team, C.tamerBonusPercent(save)) : team.map((d) => (setup.link ? C.linkOwnEntrant(d, C.tamerBonusPercent(save)) : C.entrantOf(d, undefined, C.tamerBonusPercent(save)))), // 통신 대전은 친선 경기라 HP 가득으로
      foes,
      map?.id ?? 0,
      Math.random, // 이동 속도 난수 배율 (원본 0x0211795C)
    );
    if (!red && !setup.tutorial) save = C.markMet(save, foes.map((f) => f.speciesId)); // 배틀 상대는 만난 종(도감에서 어둡게)
    battleBackdrop.preload(map);
    globalThis.ChampSound?.setMusic?.(globalThis.ChampSound.cues?.battleBgm?.[map?.id ?? 0]); // 맵 번호별 원작 배경곡
    for(const u of state.units)spriteOf(u.speciesId,false); // 배경과 출전 그림을 함께 미리 읽는다.
    // 윗화면 이름 칸: 왼쪽은 테이머 이름(없으면 통신 대전에 쓴 이름·'나'), 오른쪽은 상대 테이머·팀 이름
    let tamer = save.tamerName || ''; if (!tamer) { try { tamer = JSON.parse(localStorage.getItem('champion-link-v1') || '{}')?.tamer || ''; } catch { /* 이름 없음 */ } }
    const foeName = (setup.tutorial && C.tutorialFoeTeam().name) || prepared?.opponent || (setup.match && C.titleHolder(setup.match.id)?.name) || (setup.rival && C.npcTeam(setup.rival)?.name)
      || setup.link?.tamer || (setup.free && setup.free.label.replace(/^Lv\d+ /, '')) || '상대';
    // 케이지 편집 중에 배틀을 열었으면 편집을 끝낸다. 편집 중에는 육성 시간과 진화 연출이 멈춰 있어서, 그대로 두면 배틀 뒤 시간이 흐르지 않고
    // 배틀로 생긴 진화 연출이 끝나지 않아 화면이 멈췄다(형규 제보 2026-12-05). (board가 없는 화면 시험 환경에서도 돌도록 typeof로 확인)
    if (typeof board !== 'undefined') board.close?.();
    battle = { names: setup.practice ? [...C.PRACTICE_TEAMS] : [tamer || '나', foeName], setup, state, map, statusEffects:window.createBattleStatusEffects?.(), health:window.createHpBars?.(), assetWait:0, visualTime:0, paused:false, presentation:window.createBattlePresentation(), acc: 0, flashes: [], done: false, motion:new Map(), actions:new Map(), effects:window.createBattleEffects() };
    // 배틀 시작·끝 연출 (원본 overlay9_19 배틀 단계, battle-intro.js). '짧게'는 READY!·FIGHT!만 (웹판 옵션)
    // 연습 배틀: 두 팀 이름은 원작처럼 블루·레드 (txt_list 667·668)
    battle.teams=[0,1].map(t=>{const us=state.units.filter(u=>u.team===t);return {name:t===0&&!setup.practice?(save.teamName||tamer||'우리'):battle.names[t],ids:us.map(u=>u.id),names:us.map(u=>u.name)};});
    battle.intro=window.createBattleIntro?.({mode:battleIntroMode(),mapId:map?.id??0,teams:battle.teams})??null;
    const holder=setup.match&&C.titleHolder(setup.match.id);
    if(holder)log(`${setup.title} 홀더 「${holder.name}」 등장`);
    log(`${setup.title} 출전: ${team.map(nameOf).join(', ')}`);
    showModal(
      setup.title,
      // 위에 낮은 띠로 팀 발판·HP/TP(battle-hud.js), 아래 배틀 화면을 크게(메인). 전체 기록은 '전투 기록' 버튼으로 펼친다 (형규 지정 2026-12-03)
      '<div class="battle-layout ds"><div class="battle-hud-wrap"><canvas id="battle-hud" width="832" height="208" aria-label="두 팀의 발판과 HP·TP"></canvas><button type="button" id="battle-speed-hud" class="battle-speed-hud" aria-controls="arena" aria-pressed="false" title="배틀을 1.5배 빠르게 진행합니다 (웹판 편의 기능)">▶▶ 1.5배속</button></div><canvas id="battle-hud-l" class="battle-hud-half" width="416" height="208" aria-hidden="true"></canvas><div class="battle-stage"><canvas id="arena" width="416" height="272" aria-label="배틀 경기장"></canvas><div class="battle-announce" id="battle-announce" aria-hidden="true"></div><button type="button" id="battle-skip" class="battle-skip" hidden>건너뛰기 ▶▶</button></div><canvas id="battle-hud-r" class="battle-hud-half" width="416" height="208" aria-hidden="true"></canvas><div class="battle-map-info"><span class="battle-title-line"><b id="battle-title-label"></b> · <b id="battle-map-name"></b></span><div class="battle-controls"><span id="battle-time"></span><button type="button" id="battle-speed" aria-controls="arena" aria-pressed="false" title="배틀을 1.5배 빠르게 진행합니다 (웹판 편의 기능)">1.5배속</button><button type="button" id="battle-pause" aria-controls="arena">일시 정지</button><button type="button" id="battle-log-toggle" aria-controls="battle-record" aria-expanded="false">전투 기록</button></div></div><div class="battle-side" id="battle-record" hidden><div class="battle-health" id="battle-hp"></div><div class="battle-log-panel"><div class="battle-log-controls"><b id="battle-log-label">전투 기록</b><div class="battle-log-buttons"><button type="button" id="battle-log-filter" aria-controls="battle-log" aria-pressed="false">주요 기록만</button><button type="button" id="battle-log-latest" aria-controls="battle-log">최신 기록 ↓</button></div></div><div class="battle-log" id="battle-log" role="region" aria-labelledby="battle-log-label" tabindex="0"></div></div></div></div>',
      'AUTO BATTLE',
      '결과 확인',
    );
    $('#modal').classList?.add('battle-modal');
    bindBattleLogControls($('#battle-log'), $('#battle-log-filter'), $('#battle-log-latest'));
    const logToggle = $('#battle-log-toggle');
    if (logToggle) logToggle.onclick = () => {
      const panel = $('#battle-record'), open = panel.hidden;
      panel.hidden = !open;
      // 일시 정지 상태에서도 마지막으로 표시한 HP와 기상 시간을 바로 보여 준다.
      if (open) battle?.updateRecord?.();
      logToggle.setAttribute?.('aria-expanded', String(open));
      logToggle.classList?.toggle?.('on', open);
    };
    // 배틀 속도(웹판 편의): 1배 ↔ 1.5배. 이 브라우저에 기억하고 저장 데이터에는 넣지 않는다
    // 배속 단추는 둘: 위 띠의 남은 시간 바로 밑(가운데, 형규 지정 2026-12-25 — 잘 보이게)과 가로 폰용 조작 줄. 같은 상태를 보인다
    const speedButtons = [$('#battle-speed'), $('#battle-speed-hud')].filter(Boolean);
    const showSpeed = () => { const fast = battleSpeed() > 1; for (const b of speedButtons) { b.setAttribute?.('aria-pressed', String(fast)); b.classList?.toggle?.('on', fast); b.textContent = (b.id === 'battle-speed-hud' ? '▶▶ ' : '') + (fast ? '1.5배속 ON' : '1.5배속'); } };
    showSpeed();
    for (const b of speedButtons) b.onclick = () => { setBattleSpeed(battleSpeed() > 1 ? 1 : 1.5); showSpeed(); };
    const pauseButton = $('#battle-pause');
    pauseButton.onclick = () => {
      if (!battle || battle.done || battle.state.over) return;
      battle.paused = !battle.paused;
      pauseButton.textContent = battle.paused ? '계속 진행' : '일시 정지';
    };
    // 시작·끝 연출 건너뛰기: 단추나 경기장을 누르면 바로 전투(또는 결과)로 넘어간다 (웹판 편의)
    const skipShow = () => { const b = battle; if (!b) return; if (b.outro && !b.outro.done) b.outro.skip(); else if (b.intro && !b.intro.started) b.intro.skip(); };
    const skipButton = $('#battle-skip');
    if (skipButton) skipButton.onclick = skipShow;
    const arenaEl = $('#arena');
    if (arenaEl) arenaEl.onclick = skipShow;
    $('#modal-ok').disabled = true;
    $('#close-modal').disabled = true;
    render();
  }
  const BATTLE_INTRO_KEY = 'champion-battle-intro';
  function battleIntroMode() { try { return localStorage.getItem(BATTLE_INTRO_KEY) === 'short' ? 'short' : 'full'; } catch { return 'full'; } }
  function syncBattleIntroToggle() {
    const short = battleIntroMode() === 'short';
    globalThis.document?.querySelectorAll?.('[data-battle-intro-toggle]').forEach((b) => { b.textContent = short ? '배틀 시작 연출: 짧게' : '배틀 시작 연출: 전체'; b.setAttribute('aria-pressed', String(short)); });
  }
  globalThis.document?.addEventListener?.('click', (e) => {
    if (!e.target?.closest?.('[data-battle-intro-toggle]')) return;
    try { localStorage.setItem(BATTLE_INTRO_KEY, battleIntroMode() === 'short' ? 'full' : 'short'); } catch { /* 저장 못 하면 그대로 */ }
    syncBattleIntroToggle();
    globalThis.ChampSound?.play('menu');
  });
  // 중계 줄을 위쪽 기록 글상자에 최대 3줄로 보인다(형규 지정: 맵 설명·배틀 로그가 나오는 곳). 끝나면 최근 전투 기록으로 돌아간다
  function showBattleLines(b, lines) {
    const box = $('#battle-announce');
    const key = lines ? lines.map((l) => l.text).join('\n') : null;
    if (!box || b.linesKey === key) return;
    b.linesKey = key;
    if (lines) box.innerHTML = lines.map((l, i) => `<p class="ticker${l.team === 0 ? ' ticker-own' : l.team === 1 ? ' ticker-foe' : ''}${i < lines.length - 1 ? ' old' : ''}">${esc(l.text)}</p>`).join('');
    else box.innerHTML = (b.announce ?? []).map((a) => `<p${a.routine ? ' class="routine"' : ''}>${esc(a.t)}</p>`).join('');
  }
  function syncBattleSkip(b) {
    const btn = $('#battle-skip');
    if (!btn) return;
    const show = !!((b.intro && !b.intro.started) || (b.outro && !b.outro.done));
    if (btn.hidden === show) btn.hidden = !show;
  }
  const BATTLE_SPEED_KEY = 'champion-web-battle-speed';
  function battleSpeed() {
    if (globalThis.ChampBattleSpeed == null) { try { globalThis.ChampBattleSpeed = Number(localStorage.getItem(BATTLE_SPEED_KEY)) === 1.5 ? 1.5 : 1; } catch { globalThis.ChampBattleSpeed = 1; } }
    return globalThis.ChampBattleSpeed;
  }
  function setBattleSpeed(v) {
    globalThis.ChampBattleSpeed = v;
    try { localStorage.setItem(BATTLE_SPEED_KEY, String(v)); } catch {}
  }
  function prepareBattle(setup) {
    // 대진의 원본 홀더·도전장·프리 배틀 조회 방식을 공유한다.
    // 통신 대전: 친구 팀 코드의 디지몬, 경기장은 무작위
    if(setup.link)return {foes:C.linkEntrants(setup.link),map:C.battleMapFor(undefined,Math.random)};
    // 챔피언십: 라운드마다 원본 팀 중 하나를 무작위로 (overlay9_10 0x2114054). 로비에 팀 이름과 별명을 보인다
    // 본선을 우승한 다음 해부터 상대가 진화하고 강해진다 (core championship-growth.ts, 형규 지정 2027-01-01)
    const champ=setup.match?C.championshipLineup(setup.match.id,setup.match.round??0,C.championshipLevel(save),Math.random):null;
    if(champ)return {foes:champ.foes,map:C.battleMapFor(setup.match.id,Math.random),opponent:champ.name,members:champ.members};
    const holder=setup.match&&C.titleHolderFoes(setup.match.id,Math.random);
    const rival=setup.rival&&C.npcTeamFoes(setup.rival,Math.random);
    // 상대 연차 상승: 프리는 2년차부터, 타이틀은 처음 딴 뒤 지난 해만큼 (도전장은 그대로)
    const foes=rival||(holder&&C.growFoes(holder,C.titleGrowthSteps(save,setup.match.id)))||(setup.free?C.growFoes(C.freeBattleFoes(setup.free,Math.random),C.freeGrowthSteps(save)):
      C.makeEnemies(setup.stage,setup.foes??setup.format,setup.scale,Math.random));
    const map=C.battleMapFor(setup.match?.id,Math.random);
    return {foes,map};
  }
  function bindBattleLogControls(record, filter, latest) {
    const scrollToLatest = () => { record.scrollTop = record.scrollHeight; };
    latest.onclick = scrollToLatest;
    filter.onclick = () => {
      const enabled = record.classList.toggle('battle-log-key-only');
      filter.setAttribute('aria-pressed', String(enabled));
      scrollToLatest();
    };
  }
  function battleTick(dt) {
    // 배틀 속도 옵션: 이동·공격·피격·연출·제한 시간을 모두 같은 배율로 빠르게 (웹판 편의, 기본 1배)
    dt *= globalThis.ChampBattleSpeed ?? 1;
    // 맞은 쪽 반응 동작: 엔진의 원본 반응 계획(core reactionPlan = overlay19 0x02116890을 프레임마다 돌린 결과)을 그대로 재생한다.
    // 보통 피격의 5·6번은 원본처럼 난수로 고르고, 감전·불탐(26번)은 그 종의 26번 동작이 끝날 때까지.
    function battleHitPlan(id,reaction,speciesId) {
      const hurt=Math.random()<0.5?5:6,rs=C.reactionSpecies?.(speciesId)??{burn:Math.round(animations.duration(id,'seq_26')*60),spinHeight:32};
      return C.reactionPlan(reaction,hurt,rs.burn,rs.spinHeight);
    }
    function battleHitVisual(b,e) {
      const impact=e.deferred?C.resolveBattleHit(b.state,e):[];
      if(!impact)return;
      const attacker=b.state.units.find(u=>u.id===e.from);
      const target=b.state.units.find(u=>u.id===e.to);
      const id=SPRITE_BY_NAME[C.getSpecies(target.speciesId).id];
      const plan=battleHitPlan(id,e.damage===0?13:e.reaction??0,target.speciesId);
      const state=`seq_${plan[0].seq}`;
      // 피해음은 엔진 판정 순간이 아니라 화면의 피격·방어 전환과 함께 난다.
      // 원작 명중음은 기술 레코드 +0x64(overlay9_19 0x02118540), 막기·회피는 BATTLE_SE_067_2
      globalThis.ChampSound?.play(e.damage===0?'guard':e.critical?'critical':'hit',{record:e.skill?.record??(attacker&&C.basicRecordOf?C.basicRecordOf(attacker.speciesId):null)});
      const duration=plan.length/60;
      // 원작 overlay19 0x02118a88: 명중하면 기존 행동을 끝내고 반응 상태로 바로 전환한다.
      b.actions.set(e.to,{kind:'hit',left:duration,duration,state,plan,event:e});
      // 먼저 맞은 쪽의 준비 중인 일반 공격은 경직으로 끊긴다(원작). 때리는 칸에 이미 닿은 공격은 그대로 들어가 서로 때린다
      for(const lost of b.effects.cancelFrom?.(e.to)??[]){
        C.cancelBattleHit?.(b.state,lost);
        b.pendingHitFeedback?.delete(lost);
      }
      const text=e.damage===0?'막음':`-${e.damage}${e.critical?' 크리티컬!':e.special?'!':''}`;
      b.flashes.push({id:e.to,text,until:b.visualTime+700,color:e.critical?'#ff9a6a':e.special?'#ffd36a':'#fff'});
      const attack=e.skill?.name ?? (e.special ? '필살기' : '일반 공격');
      const outcome=e.damage===0 ? '막음 · 피해 0' : e.critical ? `크리티컬 · ${e.damage}` : String(e.damage);
      const cost=Number.isFinite(e.skill?.tpCost) ? ` · TP ${e.skill.tpCost}` : '';
      battleLog(`${attacker.name} · ${attack} → ${target.name} (${outcome}${cost})`, !e.special && !e.critical);
      for (const notify of b.pendingHitFeedback?.get(e) ?? []) notify();
      b.pendingHitFeedback?.delete(e);
      for(const event of impact)showBattleStateEvent(b,event);
    }
    function showBattleStateEvent(b,e,hitFeedbackByTarget) {
      if (e.type === 'status') {
        const notify = () => {
          b.flashes.push({ id: e.id, text: e.status, until: b.visualTime + 900, color: '#c79bff' });
          battleLog(`${b.state.units[e.id].name}${C.STATUS_TEXT?.[e.status] ?? `: ${e.status} 상태`}`); // 원작 배틀 글 #1830~#1842
        };
        const pending = hitFeedbackByTarget?.get(e.id);
        if (pending) pending.push(notify);
        else notify();
      }
      if (e.type === 'statusDamage') {
        hitFeedbackByTarget?.delete(e.id);
        b.flashes.push({ id: e.id, text: `-${e.damage} ${e.status}`, until: b.visualTime + 700, color: '#a6e36b' });
        battleLog(`${b.state.units[e.id].name}: ${e.status} 피해 ${e.damage}`, true);
      }
      if (e.type === 'heal') {
        b.flashes.push({ id: e.to, text: `+${e.amount}`, until: b.visualTime + 700, color: '#8ef0a0' });
        if(e.support)battleLog(`${b.state.units[e.from].name} · ${e.support.name} → ${b.state.units[e.to].name} +${e.amount}`);
      }
      if(e.type==='support'){
        b.flashes.push({id:e.from,text:e.skill.name,until:b.visualTime+700,color:'#a3efdf',skill:true});
        battleLog(`${b.state.units[e.from].name} · ${e.skill.name} (${e.skill.tpCost}TP)`);

      }
      if(e.type==='revive'){
        const actor=b.state.units.find(u=>u.id===e.id);
        const duration=animations.duration(SPRITE_BY_NAME[C.getSpecies(actor.speciesId).id],'shout');
        b.actions.set(e.id,{kind:'attack',left:duration,duration,state:'shout'});
        b.flashes.push({id:e.id,text:`+${e.amount}`,until:b.visualTime+900,color:'#8ef0a0'});
        battleLog(`${actor.name} 다시 일어났다!`);
      }
      // 치료도 지원 시전자 동작을 재생한다. 전원 치료의 대상별 이벤트는 같은 틱에 시작한다.
      // 원본 지원 행동0x211a6c0 → 배우12 → NANR35. 부활 배우20 → NANR33.
      const support=e.type==='heal'?e.support:e.type==='support'?e.skill:null;
      if(support){
        const actor=b.state.units.find(u=>u.id===e.from);
        if(actor?.alive&&([28,29].includes(support.id)||b.actions.get(e.from)?.kind!=='hit')){
          const state=[28,29].includes(support.id)?'shout':'shoutFrame2';
          const id=SPRITE_BY_NAME[C.getSpecies(actor.speciesId).id];
          const duration=animations.duration(id,state);
          b.actions.set(e.from,{kind:'attack',left:duration,duration,state});
        }
      }
      if (e.type === 'ko') {
        const message = `${b.state.units[e.id].name} 쓰러짐!`;
        const pending = hitFeedbackByTarget?.get(e.id);
        const down = () => { battleLog(message); globalThis.ChampSound?.play('ko'); }; // 원작 BATTLE_SE_066_5
        if (pending) pending.push(down);
        else down();
      }
    }
    function tickBattleArt(b,dt,allows,focus) {
      // 같은 턴에 다른 공격이 들어와도 컷인은 자기 시전 자세를 재생한다.
      if(focus?.action&&b.actions.get(focus.from)!==focus.action)focus.action.left-=dt;
      for(const [id,action] of b.actions){
        if(allows&&!allows(action.event))continue;
        action.left-=dt;
        if(action.left<=0)b.actions.delete(id);
      }
      b.effects.tick(dt,b.state.units,allows);
      if(!allows)b.statusEffects?.tick(dt);
      for(const e of b.effects.drain?.()||[])battleHitVisual(b,e);
    }
    const b = battle;
    if (!b || b.paused) return;
    const stepSeconds=C.BATTLE_STEP_SECONDS ?? 0.1;
    const finishReady=()=>b.state.over&&!b.effects.busy&&!b.presentation?.busy&&!b.actions.size&&!b.health?.busy(b.visualTime);
    // 표시용 시간도 멈춰 HP와 피해 숫자가 재개 시 건너뛰지 않게 한다.
    b.visualTime = (b.visualTime ?? 0) + dt * 1000;
    // 그림을 읽는 동안 보이지 않는 전투가 먼저 진행되지 않는다. 실패/지연은 최대4초만 기다린다.
    if(!b.done&&b.map&&(b.assetWait??0)<4&&
      (b.effects.ready===false||b.statusEffects?.ready===false||battleBackdrop.status(b.map)==='loading'||b.state.units.some(u=>{const a=spriteOf(u.speciesId,false);return a&&!a.image.complete;}))){
      b.assetWait=(b.assetWait??0)+dt;drawArena(0);return;
    }
    // 끝 연출(FINISH!/TIME UP! → WIN!/LOSE!)이 끝나면 결과로 넘어간다
    if(b.outro&&!b.done){
      b.outro.tick(dt);showBattleLines(b,b.outro.lines);syncBattleSkip(b);
      tickBattleArt(b,dt);drawArena(dt);
      if(b.outro.done){showBattleLines(b,null);finishBattle();}
      return;
    }
    // 시작 연출: FIGHT!가 뜰 때까지 전투 틱을 멈춘다. FIGHT! 뒤 번쩍임·판 닫힘은 전투와 함께 흐른다
    if(b.intro&&!b.intro.done){
      b.intro.tick(dt);
      showBattleLines(b,b.intro.lines);
      if(b.intro.takeStart())battleLog('배틀 스타트!'); // 원작 txt_list 1850
      syncBattleSkip(b);
      if(!b.intro.started){tickBattleArt(b,dt);drawArena(dt);return;}
    }
    // 강조 중에는 다음 전투 틱을 보류하고 컷인 공격의 명중만 처리한다.
    if(b.presentation?.busy){
      const focus=b.presentation.snapshot(),step=dt;
      // 유지 구간은 느리게 재생한다(battle-presentation.js HOLD_SLOW). tick이 재생할 연출 시간을 돌려준다.
      const played=b.presentation.tick(step);
      const play=typeof played==='number'?played:Math.max(0,Math.min(focus.age+step,focus.transition+focus.hold)-Math.max(focus.age,focus.transition));
      // 컷인 기술의 동작과 효과만 재생하고 먼저 발사된 기술은 복귀 후 이어 간다.
      if(play)tickBattleArt(b,play,event=>event?.special&&event.from===focus.from&&event.skill?.record===focus.record,focus);
      drawArena(0);return;
    }
    b.motionAge = Math.min(stepSeconds,(b.motionAge ?? stepSeconds) + dt);
    if(b.done){
      tickBattleArt(b,dt);
      drawArena(dt);return;
    }
    tickBattleArt(b,dt);
    b.acc += dt; // 사용자 요청: 이동·공격·피격·기술 연출 모두 실시간 1배속으로 진행
    while (b.acc >= stepSeconds && !b.state.over && !b.presentation?.busy) {
      b.acc -= stepSeconds;
      const before=new Map(b.state.units.map(u=>[u.id,{...u}]));
      const events=C.stepBattle(b.state, Math.random, {deferHits:true});
      for(const u of b.state.units){
        const p=before.get(u.id);
        b.motion.set(u.id,{dx:u.x-p.x,dy:u.y-p.y});
      }
      b.motionAge=Math.min(stepSeconds,b.acc);
      // 지연된 공격의 상태 문구와 기록은 해당 명중에서 함께 표시한다.
      const hitFeedbackByTarget = new Map();
      const hitThisStep = new Set();
      // 이미 계산한 피해 중 아직 화면에 닿지 않은 양만 HP 표시에서 되돌린다.
      const hpBeforeHit = new Map([...before].map(([id,unit])=>[id,unit.hp]));
      for (const e of events) {
        const hp = hpBeforeHit.get(e.to ?? e.id);
        const shownLoss = e.type==='hit'&&!e.deferred ? Math.min(hp,e.damage) : 0;
        if(e.type==='hit')hpBeforeHit.set(e.to,hp-shownLoss);
        if(e.type==='statusDamage')hpBeforeHit.set(e.id,Math.max(0,hp-e.damage));
        if(e.type==='heal')hpBeforeHit.set(e.to,hp+e.amount);
        if(e.type==='revive')hpBeforeHit.set(e.id,e.amount);
        const caster=b.state.units.find(u=>u.id===e.from);
        // 직선 탄(2026-12-10, 원본 0x21285EE): 쏠 때 'shot'으로 시전 동작, 닿으면 'hit'(e.shot)으로 맞는 쪽만 — 시전 동작을 다시 하지 않는다
        const cast=e.type==='shot'||e.type==='swing'||(e.type==='hit'&&!e.shot),castSpecial=e.type==='shot'||!!e.special;
        const attackState=cast?(castSpecial?(e.skill?.animation??'attack1'):'attack4'):null;
        const attackId=attackState&&caster?SPRITE_BY_NAME[C.getSpecies(caster.speciesId).id]:null;
        const attackDuration=attackState?animations.duration(attackId,attackState):0;
        const poseWindup=attackState?(animations.windup?.(attackId,attackState)||0):0;
        // 짧은 필살기는 원본 프레임 순서대로 더 오래 보여 주고 발사 시점도 준비 동작과 맞춘다.
        // 일반 공격도 준비 자세가 짧으면(원본 15틱) 눈에 안 보여 BASIC_WINDUP초까지 천천히 보여 준다(형규 지정 2026-12-04, 웹판 연출).
        // 피해·다음 행동 시각은 엔진 그대로이고, 늘어난 자세(최대 BASIC_SLOW배)는 원본 행동 시간 150프레임 안에 들어간다.
        const BASIC_WINDUP=.4,BASIC_SLOW=1.8,basicPose=poseWindup||attackDuration/2;
        const playback=attackDuration>0?(castSpecial?Math.max(1,.68/attackDuration):e.type==='hit'||e.type==='swing'?Math.min(BASIC_SLOW,Math.max(1,BASIC_WINDUP/basicPose)):1):1;
        const leadIn=castSpecial&&cast?Math.max(0,.16-poseWindup*playback):0;
        const windup=e.type==='hit'&&!e.special?basicPose*playback:poseWindup*playback+leadIn;
        // 헛손질 (원본 0x2120FB8: 판정 상자에 아무도 닿지 않음, 2026-12-30): 일반 공격 동작만 하고 피해는 없다
        if(e.type==='swing'){
          const target=b.state.units.find(u=>u.id===e.to);
          if(caster&&target&&!hitThisStep.has(e.from)){
            animations.face?.(caster,attackId,target.x-caster.x);
            const duration=attackDuration*playback;
            b.actions.set(e.from,{kind:'attack',left:duration,duration,state:attackState,holdUntil:0,playback,leadIn:0,flip:target.x>caster.x,event:e});
          }
          if(caster&&target)battleLog(`${caster.name} · 일반 공격 → ${target.name} (빗나감)`,true);
          continue;
        }
        const effect=b.effects.add(e,b.state.units,before,caster?battleBackdrop.spriteScale(spriteOf(caster.speciesId,false)):1,windup,shownLoss,b.state);
        // 실제 적중 이벤트로 공격/피격을 연결하고 각 종 NANR 유지 시간을 사용한다.
        if(e.type==='shot'){
          const attacker=caster,target=b.state.units.find(u=>u.id===e.to);
          if(attacker&&target&&!hitThisStep.has(e.from)){
            animations.face?.(attacker,attackId,target.x-attacker.x);
            const duration=leadIn+attackDuration*playback;
            b.actions.set(e.from,{kind:'attack',left:duration,duration,state:attackState,holdUntil:0,playback,leadIn,flip:target.x>attacker.x,event:e});
          }
          globalThis.ChampSound?.play('skillReady'); // 원작: 필살기를 쓰기 시작할 때
          globalThis.ChampSound?.play('cast',{record:e.skill.record});
          b.flashes.push({id:e.from,text:e.skill.name,until:b.visualTime+1000,color:'#a9e7ff',skill:true});
        }
        if(e.type==='hit'){
          const attacker=b.state.units.find(u=>u.id===e.from),target=b.state.units.find(u=>u.id===e.to);
          // 필살기는원본 표+16에서 확인한7~10.기본 공격10은 사용자 지정 정책을 유지한다.
          if(cast&&!hitThisStep.has(e.from)){
            animations.face?.(attacker,attackId,target.x-attacker.x);
            // 원본 빔은 0x212073c로 시전자를 잠근다. 빔이 끝날 때까지 공격 자세를 유지한다.
            const holdUntil=effect?.lockActor?effect.hold:0;
            const clipHold=holdUntil?Math.max(0,(holdUntil-leadIn)/playback):0;
            const frames=clipHold?(animations.castDuration?.(attackId,attackState,clipHold)||Math.max(attackDuration,clipHold)):attackDuration;
            const duration=leadIn+frames*playback;
            const action={kind:'attack',left:duration,duration,state:attackState,holdUntil:clipHold,playback,leadIn,flip:target.x>attacker.x,event:e};
            b.actions.set(e.from,action);
            b.presentation?.add(e,b.state.units,Math.max(duration,effect?.hold||0),action,{windup:effect?.windup??windup,lead:effect?.lead??windup,kind:effect?.kind});
          }
          hitFeedbackByTarget.delete(e.to);
          if (effect?.lead) {
            const feedback = [];
            (b.pendingHitFeedback ??= new Map()).set(e, feedback);
            hitFeedbackByTarget.set(e.to, feedback);
          } else {
            battleHitVisual(b,e);
            hitThisStep.add(e.to);
          }
          if(e.special&&e.skill&&!e.shot){
            globalThis.ChampSound?.play('skillReady');
            globalThis.ChampSound?.play('cast',{record:e.skill.record}); // 원작 연출음은 레코드 +0x60(0x02121D40)
            b.flashes.push({id:e.from,text:e.skill.name,until:b.visualTime+1000,color:'#a9e7ff',skill:true});
          }
        }
        showBattleStateEvent(b,e,hitFeedbackByTarget);
      }
    }
    drawArena(dt);
    // 마지막 명중의 HP 감소를 보여 준 뒤 결과로 넘어간다. 대기 중 엔진 틱은 진행하지 않는다.
    if (finishReady()) {
      const outro=globalThis.createBattleOutro?.({timeUp:b.state.reason==='timeout',winner:b.state.winner,teams:b.teams??[],elapsed:b.state.t});
      if(outro&&b.teams){b.outro=outro;syncBattleSkip(b);}
      else finishBattle();
    }
  }
  function battleLog(t, routine = false) {
    const el = $('#battle-log');
    if (!el) return;
    // 바닥에 있을 때만 새 기록을 따라간다. 배틀 창을 닫을 때까지 이전 기록도 보존한다.
    const atEnd = el.scrollHeight - el.scrollTop - el.clientHeight <= 2;
    el.insertAdjacentHTML('beforeend', `<p${routine ? ' class="battle-log-routine"' : ''}>${esc(t)}</p>`);
    if (atEnd) el.scrollTop = el.scrollHeight;
    // 원작처럼 배틀 화면 위쪽 글상자에 최근 글 두 줄 (웹판: 전체 기록은 '전투 기록'에서)
    const box = $('#battle-announce');
    if (box && typeof battle !== 'undefined' && battle) {
      battle.announce = [...(battle.announce ?? []), { t, routine }].slice(-3);
      if (battle.linesKey) return; // 중계 줄이 나오는 동안은 기록만 쌓는다
      box.innerHTML = battle.announce.map((a) => `<p${a.routine ? ' class="routine"' : ''}>${esc(a.t)}</p>`).join('');
    }
  }
  function finishBattle() {
    if (!battle || battle.done) return; // 같은 결과를 두 번 반영해 배틀 횟수/진화가 중복되지 않게 한다.
    const b = battle;
    b.done = true;
    const won = b.state.winner === 0;
    // 원본 판정 0x021115FC: 남은 수·HP 비율까지 같으면 무승부(이긴 것으로 치지 않음)
    const draw = b.state.winner === null;
    // 통신 대전은 친선 경기: 배틀 수·승수·HP·상금·랭크·진화에 반영하지 않는다(웹판 결정)
    // 연습 배틀도 같다 (원작은 횟수·승률에 들어가지만 웹판은 남기지 않음, 형규 지정 2027-01-02)
    if (b.setup.tutorial) return finishBattleTutorial(b, won, draw);
    if (b.setup.link || b.setup.practice) {
      if (b.setup.friend) friends?.result(b.setup.friend, won ? 'w' : draw ? 'd' : 'l'); // 친구 사이 전적만 남긴다
      const resultSong = globalThis.ChampSound?.cues?.resultBgm?.[won || b.setup.practice ? 'won' : 'lost'];
      if (!globalThis.ChampSound?.hasFile?.(resultSong)) globalThis.ChampSound?.play(won ? 'win' : 'lose');
      globalThis.ChampSound?.setMusic?.(resultSong);
      const why = b.state.reason === 'timeout' ? ' (시간 종료 판정)' : '';
      const winner = b.setup.practice && !draw ? `${b.names[won ? 0 : 1]}팀` : '';
      if (b.setup.practice) battleLog(`${winner ? `${winner} 승리!` : '무승부'}${why} (연습 배틀 · 기록에 남지 않음)`);
      else battleLog(won ? `승리!${why} (친선 경기)` : draw ? `무승부${why} (친선 경기)` : `패배…${why} (친선 경기)`);
      log(`${b.setup.title} ${winner ? `${winner} 승리` : won ? '승리' : draw ? '무승부' : '패배'}`);
      $('#modal-title').textContent = winner ? `${winner} WIN!` : won ? 'WIN!' : draw ? 'DRAW' : 'LOSE';
      $('#modal-ok').disabled = false;
      $('#close-modal').disabled = false;
      battleTeamHome(b);
      render();
      persist();
      return;
    }
    const ko = new Set(b.state.units.filter((u) => u.team === 0 && !u.alive).map((u) => u.uid));
    const uids = new Set(b.state.units.filter((u) => u.team === 0).map((u) => u.uid));
    const before = C.tamerRank(save);
    // 원본: 배틀에서 남은 HP가 그대로 현재 HP가 된다
    const endHp = new Map(b.state.units.filter((u) => u.team === 0).map((u) => [u.uid, u.alive ? u.hp : 0]));
    const m = b.setup.match;
    // 원본: 이기면 배틀 종류별로 유대가 오르고(예선·타이틀 +3, 본선 +10, 도전장 +1), 챔피언십 연속전(예선·본선) 중간 경기를 이기면 다음 경기 전에 HP 30% 회복
    const kind = m?.id === 'prelim' ? 'prelim' : m?.id === 'final' ? 'final' : m ? 'title' : b.setup.rival ? 'rival' : 'free';
    const champRounds = m?.id === 'prelim' ? C.PRELIM_ROUNDS : m?.id === 'final' ? C.FINAL_ROUNDS : null;
    // 우승 화면에는 배틀한 모습 그대로 선다 (이 배틀로 진화해도 연출은 결과 창을 닫은 뒤)
    const champTeam = save.digimon.filter((d) => uids.has(d.uid));
    const nextRound = !!champRounds && won && (m.round ?? 0) + 1 < champRounds.length;
    save = { ...save, digimon: save.digimon.map((d) => (uids.has(d.uid) ? C.applyBattleResult(d, won, ko.has(d.uid), Math.random, C.dateOf(save.clock).season === C.WINTER, endHp.get(d.uid), { kind, nextRound, tamerPercent: C.tamerBonusPercent(save) }) : d)) };
    const firstTitleWin=won && /^m\d+$/.test(m?.id||'') && !save.titles.includes(m.id);
    // 결과 화면 배경곡: 이번 경기를 이겼으면 SEQ_N_15, 졌으면 SEQ_N_14 (overlay9_8 0x021106F4)
    const resultSong = globalThis.ChampSound?.cues?.resultBgm?.[won ? 'won' : 'lost'];
    // 승패 합성음은 원작 결과곡 음원이 없을 때만 (원작에는 따로 없다)
    // 첫 우승은 메달 연출이 장면에 맞춰 소리를 낸다 (원작: 메달이 다 내려온 뒤 배경곡, 징글은 그다음)
    const fxSound = firstTitleWin && !!window.playTitleMedalFx && !!window.MEDAL_FX;
    if (firstTitleWin) { if (!fxSound) globalThis.ChampSound?.play('medal'); }
    else if (!globalThis.ChampSound?.hasFile?.(resultSong)) globalThis.ChampSound?.play(won ? 'win' : 'lose');
    globalThis.ChampSound?.setMusic?.(fxSound ? globalThis.ChampSound.SILENCE : resultSong);
    // 타이틀은 이겼을 때만, 챔피언십 예선·본선은 진 것도 기록한다
    const bitsBefore = save.bits;
    const titlesBefore = save.titles;
    const saveBeforeMatch = save;
    if (m) save = C.applyMatch(save, m, won);
    else if (won) save = C.addBits(save, b.setup.prize);
    if (won && b.setup.rival) save = C.rivalBeaten(save, b.setup.rival);
    // 원본: 프리 배틀에서 상대 첫 디지몬을 쓰러뜨린 디지몬은 매입 제안 후보가 된다 (overlay9_19 0x2111A0C)
    if (won && b.setup.free) save = C.pickOfferCandidate(save, b.state.units, Math.random);
    // 원본: 챔피언십 본선 마지막 경기를 이기면 사장 배틀 신청 메일 (overlay9_19 0x21120AC)
    save = C.rollBossMail(save);
    const after = C.tamerRank(save);
    // 원본 결과 화면: 레드·브론즈·골드·챔프로 오르면 사장 메일 예약 (overlay9_8 0x2111978)
    save = C.queueMails(save, C.rankUpMails(before, after));
    const why = b.state.reason === 'timeout' ? ' (시간 종료 판정)' : '';
    // 디지몬 등록 보상: 이번 배틀로 번 돈에 %를 더 붙인다
    const extraPrize = C.prizeBonus(save, save.bits - bitsBefore);
    if (extraPrize > 0) save = C.addBits(save, extraPrize);
    const gained = save.bits - bitsBefore;
    // 이미 딴 타이틀을 오늘 5번 넘게 다시 이기면 상금이 없다 (웹판 임시, 형규 지정 2026-12-25)
    let repeatNote = '';
    if (won && m && /^m\d+$/.test(m.id) && !gained && titlesBefore.includes(m.id)) { const t = `오늘은 이 타이틀의 반복 상금(${C.TITLE_REPEAT_PRIZE_LIMIT}회)을 모두 받았습니다.`; battleLog(t); log(t); repeatNote = t; }
    battleLog(won ? `승리!${why}${gained ? ` 상금 ${gained.toLocaleString('ko-KR')} ฿` : ''}` : draw ? `무승부${why}` : `패배…${why}`);
    log(`${b.setup.title} ${won ? '승리' : draw ? '무승부' : '패배'}${gained ? ` · ${gained.toLocaleString('ko-KR')} ฿` : ''}`);
    const notes = []; // 결과 화면 아래에 함께 보일 안내
    const champLine = (t) => {
      notes.push(t);
      battleLog(t);
      log(t);
    };
    if (champRounds) {
      const last = (m.round ?? 0) + 1 >= champRounds.length;
      if (won && !last) champLine(`다음 경기가 열렸습니다: ${champRounds[(m.round ?? 0) + 1].name} (배틀에서 이어서 출전 · HP 30% 회복)`);
      else if (won && m.id === 'prelim') {
        champLine(`챔피언십 예선 우승! 본선 참가권을 얻었습니다. 본선은 4년마다(${Math.ceil((C.dateOf(save.clock).year + 1) / 4) * 4}년차) 가을 ${C.CHAMP_DAY}일입니다.`);
        toast('챔피언십 예선 우승!');
      } else if (won) {
        champLine('🏆 디지몬 챔피언십 우승! 진정한 디지몬 테이머가 되었습니다.');
        globalThis.ChampSound?.setMusic?.(globalThis.ChampSound.cues?.sceneBgm?.champion); // 원작 우승 장면(overlay2) SEQ_N_16
        toast('챔피언십 우승!');
        // 우승 보상 (core champion-reward.ts): 그해 첫 우승에만. 같은 날 다시 이기면 상금만 받는다
        if (C.championWins(save) > C.championWins(saveBeforeMatch)) {
          const pct = C.championBonusPercent(save);
          if (pct > C.championBonusPercent(saveBeforeMatch)) champLine(`우승 ${C.championWins(save)}회 보상: 모든 디지몬의 능력치 보너스가 +${pct}%가 되었습니다.`);
          champLine('우승 보상: 디지몬 한 마리의 개체값 하나를 한 단계 올릴 수 있습니다. 디지몬 정보의 능력치 아래 단추에서 고르세요.');
        }
      } else champLine(`${m.id === 'prelim' ? '예선' : '본선'} 탈락… 오늘 다시 1회전부터 출전할 수 있습니다.`);
    } else if (firstTitleWin) log(`타이틀 메달 획득: ${m.name}`);
    if (after > before) {
      const msg = `${C.rankName(after)}(으)로 랭크 업!`;
      notes.push(msg);
      battleLog(msg);
      log(msg);
      // 원작 결과 화면처럼 바뀐 갈래(용량·공간·케이지 레벨·플러그인 칸·라이센스)를 한 줄씩 (C.rankUpLines)
      for (const line of C.rankUpLines(before, after)) { const plain = line.split(C.MSG_HL).join('').replace(/\n/g, ' '); battleLog(plain); log(plain); }
      toast('랭크 업!');
      if (!fxSound) globalThis.ChampSound?.play('rankUp'); // 원작 STRM_JINGLE_ME_S_010 (음원이 있을 때만)
    }
    // 새로 열린 상점 물건·케이지·사냥터 (형규 지정 2026-12-09). 랭크 업뿐 아니라 타이틀 획득으로 열리는 것도 알린다
    const unlocked = won ? C.newUnlocks(saveBeforeMatch, save) : null;
    const unlockLines = unlocked ? C.unlockLines(unlocked) : [];
    for (const line of unlockLines) { battleLog(`새로 열림 · ${line}`); log(`새로 열림 · ${line}`); }
    for (const d of save.digimon) if (uids.has(d.uid) && d.injured) log(`${nameOf(d)}이(가) 다쳤습니다. 양호실에 넣거나 상처약으로 치료하세요.`);
    // 첫 타이틀 승리는 메달 연출, 나머지는 원작 결과 화면 (battle-result-view.js, 형규 지정 2027-01-02)
    let resultView = null;
    if (window.BattleResult && !firstTitleWin) {
      if (won && /^m\d+$/.test(m?.id || '')) notes.unshift(`${m.name} 타이틀 방어 성공!`);
      if (repeatNote) notes.push(repeatNote);
      resultView = showBattleResult(b, { result: won ? 'win' : draw ? 'draw' : 'lose', team: champTeam, prize: gained, notes, unlockLines });
    }
    // mN corresponds to original item_badge(N+1); prelim/final have no title medal.
    else if(won && /^m\d+$/.test(m?.id||'')){
      // 경기장 위에 끼워 넣지 않고 NDS 두 화면을 위아래로 쌓은 별도 결과 화면으로 전환한다.
      const modalBody = $('#modal-body');
      const recordPanel = modalBody.querySelector?.('.battle-log-panel');
      modalBody.innerHTML=window.titleMedalHtml(m,esc,{firstWin:firstTitleWin,prize:gained});
      // 타이틀 매치 결과 아래 '새로 열림' 목록 (상점·케이지·케이지 레벨 업·사냥터)
      // 메달 연출 canvas가 있으면 목록은 그 안(랭크 업 화면·'새로 열림' 화면)에 보여 준다 (형규 지정 2026-12-13)
      const unlocksInFx = firstTitleWin && !!modalBody.querySelector?.('.medal-fx') && !!window.playTitleMedalFx && !!window.MEDAL_FX;
      if (unlockLines.length && !unlocksInFx) modalBody.insertAdjacentHTML?.('beforeend', unlockListHtml(unlockLines));
      if (recordPanel) modalBody.append(recordDetails(recordPanel));
      // 첫 메달: 원작처럼 위 화면에서 메달이 내려오고, 빛 구슬이 되어 '테이머 랭크' 칸에 들어간다 (medal-fx-view.js)
      const fxCanvas = firstTitleWin ? modalBody.querySelector?.('.medal-fx') : null;
      if (fxCanvas && window.playTitleMedalFx && window.MEDAL_FX) {
        const slots = C.medalSlots(titlesBefore, m.id, !!save.champion);
        const messages = C.resultMessages(before, after, unlocked);
        const medalFile = (id) => window.titleMedalSrc({ id }).replace('assets/day-result/', '');
        const player = window.playTitleMedalFx(fxCanvas, { medal: medalFile(m.id), ownedMedals: slots.owned.map(medalFile), title: m.name, titleCell: window.battleTitleCell?.({ match: m }) ?? -1, slots, messages, prize: window.BattleResult ? 0 : gained,
          between: window.BattleResult && ((resume, more) => { // 원작 순서: 메달 다음에 전적·상금 화면
            const host = fxCanvas.closest('.title-medal-result'), { battles, wins } = tamerRecord();
            host.classList.add('show-result');
            host.insertAdjacentHTML('beforeend', window.BattleResult.html(esc(`${m.name} 타이틀 획득. 획득상금 ${gained}bit`)));
            const el = host.querySelector('.battle-result');
            window.BattleResult.play(el, resultOptions(b, { result: 'win', team: champTeam, prize: gained, battles, rate: battles ? Math.floor(wins / battles * 100) : 0, titles: save.titles.length, title: m.name,
              onEnd: more ? () => { el.remove(); host.classList.remove('show-result'); resume(); } : undefined })).start();
          }),
          onCue: (cue) => (cue === 'land' ? globalThis.ChampSound?.setMusic?.(resultSong) : globalThis.ChampSound?.play(cue === 'rankUp' ? 'rankUp' : 'medal')) });
        fxCanvas.closest?.('.title-medal-result')?.classList.add('has-fx');
        fxCanvas.addEventListener?.('click', () => player.skip());
      }
      $('#modal').classList?.remove('battle-modal');
      $('#modal').classList?.add('title-result-modal');
      $('#modal-kicker').textContent='TITLE MATCH RESULT';
      $('#modal').scrollTop=0;
    }
    $('#modal-title').textContent = won ? 'WIN!' : draw ? 'DRAW' : 'LOSE';
    $('#modal-ok').disabled = false;
    $('#close-modal').disabled = false;
    // 결과/타이틀에 따른 횟수·랭크를 먼저 반영하고 즉시 진화한다. 연출은 결과창을 닫은 뒤 재생한다.
    const evolution = C.evaluateEvolutions(save, Math.random);
    save = evolution.save;
    evolution.events.forEach(logEvent);
    battleTeamHome(b);
    render();
    persist();
    if (won && m?.id === 'final' && !nextRound) showWinnerScene(champTeam);
    if (resultView) { if (typeof winnerScene !== 'undefined' && winnerScene) afterWinnerScene = () => resultView.start(); else resultView.start(); }
  }
  // 배틀에 나간 내 디지몬은 배틀이 끝나면 기본 케이지로 돌아온다 (형규 지정 2027-01-02). 케이지를 떠났으므로 다시 넣으면 새로 훈련한다
  function battleTeamHome(b) {
    if (b.setup.tutorial) return; // 빌린 디지몬
    const mine = new Set(b.state.units.filter((u) => u.team === 0 || b.setup.practice).map((u) => u.uid));
    if (boardRef?.sendHome?.(mine)) syncTeam();
  }
  // 배틀 결과 화면 (battle-result-view.js): 전적 → 상금 세기. 아래에 안내·새로 열림·전투 기록을 붙인다
  const drawResultMon = (ctx, d, x, y, state, age, flip) => body(ctx, d.speciesId, false, x, y, 1, animations.sample(SPRITE_BY_NAME[C.getSpecies(d.speciesId).id], state, age), flip);
  function showBattleResult(b, { result, team, prize, notes, unlockLines, blank = false }) {
    // blank: 튜토리얼 매치. 원작처럼 횟수·승률·타이틀을 0으로 보인다
    const box = $('#modal-body'), record = box.querySelector?.('.battle-log-panel'), { battles, wins } = blank ? { battles: 0, wins: 0 } : tamerRecord(), foe = b.names[1], titles = blank ? 0 : save.titles.length;
    const rate = battles ? Math.floor(wins / battles * 100) : 0, word = { win: '승리', lose: '패배', draw: '무승부' }[result];
    box.innerHTML = window.BattleResult.html(esc(`${foe}팀과의 배틀 ${word}. 배틀 횟수 ${battles}회, 승률 ${rate}%, 타이틀 ${titles}개${prize ? `, 획득상금 ${prize}bit, 소지금 ${save.bits}bit` : ''}`))
      + (notes.length ? `<ul class="battle-result-notes">${notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : '') + unlockListHtml(unlockLines);
    if (record) box.append(recordDetails(record));
    $('#modal').classList?.remove('battle-modal');
    $('#modal').classList?.add('battle-result-modal');
    $('#modal-kicker').textContent = 'BATTLE RESULT';
    $('#modal').scrollTop = 0;
    return window.BattleResult.play(box.querySelector('.battle-result'), resultOptions(b, { result, team, prize, battles, rate, titles }));
  }
  const resultOptions = (b, more) => ({ foe: b.names[1], format: b.setup.format, money: save.bits,
    drawMon: drawResultMon, reduced: !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
    sound: { loop: (on) => globalThis.ChampSound?.setLoop?.('prize', on), end: () => globalThis.ChampSound?.play('prizeEnd') }, ...more });
  // ---- 튜토리얼 매치·튜토리얼 사냥 (core tutorial.ts, tutorial-practice.js, 형규 지정 2027-01-02). 아무 기록도 남기지 않는다 ----
  function startBattleTutorial() {
    const P = window.TutorialPractice; if (!P || battle || hunt) return;
    const loans = C.tutorialLoans(), foes = C.tutorialFoeTeam(), map = C.tutorialMap();
    const portrait = (id) => `<span class="practice-portrait">${window.dexPortraitHtml?.(id, { fit: [72, 60, 1] }) ?? ''}</span>`;
    const show = () => {
      showModal('튜토리얼 매치', P.battleLobbyHtml({ C, esc, loans, foes, portrait, title: window.battleTitleHtml?.({ tutorial: true }, '튜토리얼 매치') ?? '' }), 'BATTLE ENTRY', '배틀 시작');
      $('#modal-body').querySelectorAll('[data-practice-mode]').forEach((b) => (b.onclick = () => { const [i, mode] = b.dataset.practiceMode.split(':'); loans[i].tactic = mode; show(); }));
      $('#modal-ok').onclick = () => startBattle({ title: '튜토리얼 매치', format: 3, prize: 0, tutorial: { team: loans } }, loans.map((d) => d.uid), { foes: C.tutorialFoes(Math.random), map });
    };
    show();
  }
  function finishBattleTutorial(b, won, draw) {
    globalThis.ChampSound?.setMusic?.(globalThis.ChampSound?.cues?.resultBgm?.[won ? 'won' : 'lost']);
    const view = showBattleResult(b, { result: won ? 'win' : draw ? 'draw' : 'lose', team: b.setup.tutorial.team, prize: 0, unlockLines: [], blank: true,
      notes: ['배틀에서 이기려면 훈련으로 능력치를 올리고, 디지몬을 진화시켜야 합니다.', '배틀 → 프리 배틀에서 상대를 골라 시작해 보세요. 이 경기는 기록에 남지 않았습니다.'] });
    $('#modal-title').textContent = won ? 'WIN!' : draw ? 'DRAW' : 'LOSE';
    $('#modal-ok').disabled = false;
    $('#close-modal').disabled = false;
    render();
    view.start();
  }
  function startHuntPractice() {
    if (!window.TutorialPractice || battle || hunt || huntPractice) return;
    persist();
    huntPractice = { save, logs: view.logs.slice(), director: null };
    save = C.tutorialHuntSave(save);
    const begin = () => {
      if (!startHunt(C.TUTORIAL_FIELD)) { leaveHuntPractice(); return; }
      const rectOf = () => canvas.getBoundingClientRect();
      const toScreen = (p) => ({ x: (p.x - hunt.cam.x) * hunt.zoom, y: (p.y - hunt.cam.y) * hunt.zoom });
      const toClient = (p) => { const s = toScreen(p), r = rectOf(); return { x: r.left + s.x * r.width / (hunt?.vw||960), y: r.top + s.y * r.height / 560 }; };
      huntPractice.director = window.TutorialPractice.createHuntPractice({ C, doc: document, host: $('.canvas-wrap'), hunt: () => hunt, setTool, center: huntCenter, toClient, faint,
        gear: () => (hunt.tool === 'gear' ? $('#gear-select').value : ''),
        spawn: (id) => { const w = spawnWild(C.TUTORIAL_FIELD, id); hunt.wilds = hunt.wilds.filter((x) => !x.gone); hunt.wilds.push(w); return w; },
        visible: (p) => { const s = toScreen(p); return s.x > 120 && s.x < (hunt?.vw||960) - 120 && s.y > 110 && s.y < 480; },
        release: () => { hunt.pull = null; hunt.drawing = false; hunt.trail = []; },
        pointer: (type, p) => { // 펜 시범: 진짜 포인터가 아니라서 포인터 붙잡기만 잠시 끈다
          const c = toClient(p); canvas.setPointerCapture = undefined;
          try { huntPointer(type, { type, clientX: c.x, clientY: c.y, pointerId: -1, pointerType: 'mouse', button: 0, preventDefault() {} }); } finally { delete canvas.setPointerCapture; }
        },
        end: (all) => { endHunt(); if (all) huntPracticeDone(); } });
    };
    if (window.HuntTransition) window.HuntTransition.enter({ loaded: () => !hunt || hunt.map?.complete !== false, onCovered: begin }); else begin();
  }
  // 새로 시작한 사람의 차례 (형규 지정 2027-01-02): 튜토리얼 육성 → 사냥 → 배틀 → 화면 안내. 도중에 그만두거나 창을 닫으면 바로 화면 안내로 간다
  let tutorialChain = false;
  function checkTutorialChain() {
    if (!tutorialChain || huntPractice || hunt || battle || $('#modal').open) return;
    tutorialChain = false;
    tutorial?.startTour();
  }
  /** 튜토리얼 육성 (형규 지정 2027-01-02): 사육장을 처음 시작할 때 모습으로 잠시 바꿔 두고, 우리 도구 줄·케이지로 직접 해 본다 */
  function startRaisingPractice() {
    if (!window.TutorialPractice || battle || hunt || huntPractice || dayEnding || mailOpen) return;
    persist();
    if ($('#modal').open) closeModal();
    board.close?.();
    huntPractice = { save, view, logs: view.logs, director: null, raising: true, camera: board.cameraState(), paused };
    paused = false;
    save = C.tutorialRaisingSave(save); view = freshView();
    clearItemTool(); board.reset(); syncTeam(); board.centerLayout();
    const uid = C.TUTORIAL_EGG_UID, patch = (x) => { save = { ...save, digimon: save.digimon.map((d) => (d.uid === uid ? { ...d, ...x } : d)) }; render(); };
    // 연습 중에는 사육장과 도구 줄만 쓴다. 상점·배틀·메뉴는 막아 연습용 상태로 다른 화면에 들어가지 않게 한다
    huntPractice.guard = (e) => {
      const el = e.target;
      if (!el?.closest || el === canvas || el.closest('.practice-box,#tray,.side-tabs,#side-open,dialog,[role="dialog"]') || !el.closest('button,a,summary,[role="button"],[data-action]')) return;
      e.preventDefault(); e.stopImmediatePropagation();
      toast("튜토리얼 중에는 쓸 수 없습니다. '그만두기'를 누르면 내 사육장으로 돌아갑니다.");
    };
    document.addEventListener('click', huntPractice.guard, true);
    document.body.classList.add('raising-practice');
    huntPractice.director = window.TutorialPractice.createRaisingPractice({ C, doc: document, host: $('.canvas-wrap'), toClient: (p) => board.toClient(p), patch,
      mon: () => ({ d: digi(uid), p: view.team.find((p) => p.uid === uid) }), view: () => view, tool: () => selectedItem, clearTool: clearItemTool,
      moving: () => board.isDragging(uid) || board.isBouncing(uid), hatching: () => hatching.has(uid) || digi(uid).isEgg,
      minutes: (n) => { for (let i = 0; i < n; i++) { const r = C.tickFarm(save, undefined, false, [], new Set(), 'animation', () => false, { screen: true, reservedMeat: 0 }); save = r.save; r.events.forEach(logEvent); } render(); },
      poop: () => { dropPoop(uid, true); patch({ poop: 1 }); },
      nap: () => { const d = digi(uid); patch({ restCycle: { species: d.speciesId, sleepLeft: 999, awakeLeft: 0 } }); },
      cage: (name) => { const c = view.layout.find((c) => L.types[c.kind].core === name); return { id: c.id, ...board.cageCenter(c) }; },
      // 말풍선이 사육장 위에 떠 있는 화면(가로 폰)에서 디지몬·똥이 그 뒤에 숨지 않게 사육장을 조금씩 민다
      reveal: (box) => {
        const r = canvas.getBoundingClientRect(), p = view.poops[0] ?? view.team.find((x) => x.uid === uid);
        if (!p || board.isDragging(uid) || box.top > r.bottom || box.bottom < r.top) return;
        const y = board.toClient(p).y, over = y - (box.top - 16), under = r.top + 60 - y;
        if (over > 0) board.panBy(0, Math.min(over, 6) * 560 / r.height); else if (under > 0) board.panBy(0, -Math.min(under, 6) * 560 / r.height);
      },
      showCages: () => board.showAll(), pane: (name) => $(`.side-tabs [data-pane="${name}"]`)?.click(),
      end: (all) => { leaveHuntPractice(); render(); if (all) raisingPracticeDone(); } });
    render();
  }
  function raisingPracticeDone() {
    showModal('튜토리얼 육성 끝!', `<p>먹이기 → 치우기 → 훈련하기 → 쉬게 하기. 이것만 챙기면 디지몬은 잘 자랍니다.</p><p>내 사육장으로 돌아왔습니다. 이어서 <b>사냥</b>도 배워 볼까요?</p>
<div class="tbtn-row"><button type="button" class="tbtn small yellow" data-practice-hunt>사냥 연습하기</button></div>`, 'TAMER GUIDE', tutorialChain ? '건너뛰기' : '닫기');
    $('#modal-body').querySelector('[data-practice-hunt]').onclick = () => { closeModal(); startHuntPractice(); };
  }
  /** 연습용 저장을 버리고 시작하기 전으로 돌아간다 */
  function leaveHuntPractice() {
    const p = huntPractice; huntPractice = null;
    if (tutorialChain) setTimeout(checkTutorialChain, 0); // 그만뒀으면 화면 안내로, 끝까지 했으면 다음 창이 열려 있다
    p.director?.stop();
    if (p.raising) {
      document.removeEventListener('click', p.guard, true);
      document.body.classList.remove('raising-practice');
      $('.side-tabs [data-pane="digimon"]')?.click();
      for (const m of [feeding, hatching, trainingFloats]) m.delete(C.TUTORIAL_EGG_UID);
      forecastReady.delete(C.TUTORIAL_EGG_UID);
      window.HDText?.clearTraining?.();
      save = p.save; view = p.view; paused = p.paused;
      clearItemTool(); board.reset(); board.cameraState(p.camera);
      return;
    }
    save = p.save; view.logs = p.logs;
  }
  function huntPracticeDone() {
    showModal('사냥 연습 끝!', `<p>둘러싸기 → 당기기 → 누르기. 이 세 가지면 충분합니다.</p><p>이어서 <b>튜토리얼 매치</b>로 배틀도 배워 볼까요? 강한 디지몬 세 마리를 빌려 드립니다.</p>
<div class="tbtn-row"><button type="button" class="tbtn small yellow" data-practice-battle>튜토리얼 매치</button></div>`, 'TAMER GUIDE', tutorialChain ? '건너뛰기' : '닫기');
    $('#modal-body').querySelector('[data-practice-battle]').onclick = startBattleTutorial;
  }
  const unlockListHtml = (lines) => (lines.length ? `<section class="unlock-list"><h3>새로 열림</h3><ul>${lines.map((l) => { const [head, ...rest] = l.split(': '); return `<li><b>${esc(head)}</b> ${esc(rest.join(': '))}</li>`; }).join('')}</ul></section>` : '');
  function recordDetails(panel) {
    const details = document.createElement('details');
    details.className = 'battle-result-record';
    const summary = document.createElement('summary');
    summary.textContent = '전투 기록 보기';
    details.append(summary, panel);
    return details;
  }
  // 챔피언십 우승 축하 화면 (winner-scene.js, 원작 overlay9_2): 배틀이 끝난 바로 뒤, 결과 창 위에. 끝나거나 건너뛰면 결과 창이 보인다
  let winnerScene = null, afterWinnerScene = null;
  function showWinnerScene(own, others = save.digimon.filter((d) => !d.isEgg && !own.some((o) => o.uid === d.uid))) {
    if (!window.WinnerScene) return;
    winnerScene = window.WinnerScene.play({ host: $('#modal'), own, others, drawMon: drawResultMon, reduced: !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
      onDone: () => { winnerScene = null; afterWinnerScene?.(); afterWinnerScene = null; $('#modal-ok').focus?.(); } });
  }
  function drawArena(dt = 0) {
    const el = $('#arena');
    if (!el || !battle) return;
    if(battle.done && $('#modal').classList?.contains('title-result-modal'))return;
    const ctx = el.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    window.HDText?.begin(ctx);
    const s = battle.state;
    const now = battle.visualTime ?? 0;
    const stepSeconds=C.BATTLE_STEP_SECONDS ?? .1;
    const remaining=1-(battle.motionAge ?? stepSeconds)/stepSeconds;
    const units=s.units.map(actor=>{
      const u=battle.effects.visualUnit?.(actor)||actor, m=battle.motion.get(actor.id);
      // 판정과 효과의 좌표는 그대로 두고 화면에서만 틱 사이를 보간한다.
      return m&&remaining>0?{...u,x:actor.x-m.dx*remaining,y:actor.y-m.dy*remaining}:u;
    });
    const downLabel = (u) => {
      if (u.alive) return '';
      return '전투 불능';
    };
    // 동작 플레이어가 개체 객체를 추적하므로 복제하지 않고 표시 HP를 별도 맵에 둔다.
    const shownHp=new Map(units.map(u=>[u.id,battle.health?.sample(u.id,u.hp,u.maxHp,now)??u.hp]));
    const focus=battle.presentation?.snapshot();
    let camera=null;
    // 기상 대기 (원본 배우 상태 19 = 0x2117174, 310프레임): 쓰러진 뒤 지난 프레임. 190프레임에 몸을 일으키려 하고(동작 32) 카메라가 180프레임 동안
    // 그 디지몬을 잡는다(0x2115018). 210·250에 다시 눕고 230·270에 또 시도, 295부터 2프레임마다 떨다가 310에 일어나거나(동작 33) 그대로 쓰러져 있다.
    const simNow=s.t-stepSeconds*Math.max(0,Math.min(1,remaining));
    const riseFrame=u=>s.over||u.alive||u.riseAt===undefined?-1:310-(u.riseAt-simNow)*60;
    for(const u of units)if(riseFrame(u)>=190&&battle.riseShot?.until!==u.riseAt+1)battle.riseShot={id:u.id,until:u.riseAt+1};
    const riser=battle.riseShot&&!s.over&&simNow<battle.riseShot.until?units.find(u=>u.id===battle.riseShot.id):null;
    const shotClock=globalThis.performance?.now?.()??0,shotDt=Math.min(.05,Math.max(0,(shotClock-(battle.shotClock??shotClock))/1000));
    battle.shotClock=shotClock;
    // 카메라를 목표로 부드럽게 옮긴다 (시작 연출과 같은 빠르기). 웹판은 경기장 전체가 보이므로 다가가서 비춘다
    const follow=(cam,goal,step)=>{const k=1-Math.pow(0.9,Math.max(0,step)*60);for(const key of ['x','y','zoom'])cam[key]+=(goal[key]-cam[key])*k;
      const zoom=cam.zoom;return {zoom,tx:Math.max(el.width*(1-zoom),Math.min(0,el.width/2-cam.x*zoom)),ty:Math.max(el.height*(1-zoom),Math.min(0,el.height/2-cam.y*zoom))};};
    ctx.save();
    if(focus){
      const v=battleBackdrop.viewport;
      // 투사체를 따라가거나 시전자·대상을 함께 비춘다 (battle-presentation.js focusPoint)
      const live=id=>s.units.find(u=>u.id===id);
      const fit=(dx,dy)=>Math.min(el.width/(Math.abs(dx)*v.scale+120),el.height/(Math.abs(dy)*v.scale+110));
      const f=battle.presentation.focusPoint?battle.presentation.focusPoint(focus,live,fit):focus;
      const px=v.x+f.x*v.scale,py=v.y+(f.y-15)*v.scale;
      // 원작 줌 값을 현재 경기장에 투영. 가장자리 시전자도 확대 중 화면 안에 유지한다.
      const pan=f.progress,zoom=f.zoom;
      const tx=Math.max(el.width*(1-zoom),Math.min(0,(el.width/2-px)*pan+px*(1-zoom)));
      const ty=Math.max(el.height*(1-zoom),Math.min(0,(el.height/2-py)*pan+py*(1-zoom)));
      camera={tx,ty,zoom};
      // 일어나는 디지몬을 비추던 중에 필살기 강조가 시작되면 그 자리에서 이어서 옮긴다
      if(battle.riseCam){camera=follow(battle.riseCam,{x:px,y:py,zoom},shotDt*2);if(Math.abs(battle.riseCam.zoom-zoom)<.03||focus.progress<=0)battle.riseCam=null;}
      ctx.translate(camera.tx,camera.ty);ctx.scale(camera.zoom,camera.zoom);
    } else if(battle.intro&&!battle.intro.started){
      // 시작 연출 카메라 (원본 0x2111f..: 우리 편 → 상대 → 가운데로 부드럽게 이동). 웹판은 경기장 전체가 보이므로 1.6배로 다가가서 비춘다
      const v=battleBackdrop.viewport,team=battle.intro.camera();
      const us=team===null?[]:units.filter(u=>u.team===team);
      const goal=us.length?{x:v.x+us.reduce((a,u)=>a+u.x,0)/us.length*v.scale,y:v.y+(us.reduce((a,u)=>a+u.y,0)/us.length-15)*v.scale,zoom:1.6}:{x:el.width/2,y:el.height/2,zoom:1};
      camera=follow(battle.introCam??={...goal},goal,dt);
      ctx.translate(camera.tx,camera.ty);ctx.scale(camera.zoom,camera.zoom);
    } else if(riser||battle.riseCam){
      const v=battleBackdrop.viewport,mid={x:el.width/2,y:el.height/2,zoom:1};
      const goal=riser?{x:v.x+riser.x*v.scale,y:v.y+(riser.y-15)*v.scale,zoom:1.6}:mid;
      camera=follow(battle.riseCam??={...mid},goal,shotDt);
      if(!riser&&battle.riseCam.zoom<1.005){battle.riseCam=null;camera=null;}
      else {ctx.translate(camera.tx,camera.ty);ctx.scale(camera.zoom,camera.zoom);}
    }
    const backgroundReady=battleBackdrop.draw(ctx,battle.map,el.width,el.height);
    if(focus){ctx.fillStyle=`rgba(0,0,0,${focus.dim})`;ctx.fillRect(0,0,el.width,el.height);}
    // 원본 띠는 화면 좌표의 배경층. 줌으로 다시 확대하거나 개체 위에 덮지 않는다.
    ctx.restore();
    battle.presentation?.draw?.(ctx,el.width,el.height);
    ctx.save();
    if(camera){ctx.translate(camera.tx,camera.ty);ctx.scale(camera.zoom,camera.zoom);}
    ctx.save();
    const viewport=battleBackdrop.viewport;
    ctx.translate(viewport.x,viewport.y);ctx.scale(viewport.scale,viewport.scale);
    // 필살기 발동 효과 가운데 바닥 고리(earth_hit)와 몸 가운데 노란 구슬(hypereffect)은 디지몬보다 먼저 그린다(형규 확인 2026-12-09: 디지몬을 가렸다)
    battle.effects.drawGround?.(ctx,1/viewport.scale);
    // 아래쪽 개체를 나중에 그려 뒤쪽 디지몬이 앞쪽을 덮지 않게 한다.
    for (const u of [...units].sort((a,b)=>a.y-b.y||a.id-b.id)) {
      if (battle.intro?.hidden(u.id)) continue; // 시작 연출: 빛 소환 3번째 그림(원본 0x2133788)에서 나타난다
      // 형규 지정: 쓰러진 디지몬도 반투명하게 하지 않는다(원래 그림 그대로)
      ctx.globalAlpha = focus&&u.id!==focus.from&&u.id!==focus.to?1-focus.dim:1;
      const moved=battle.motion.get(u.id),m=battle.done||!moved?{dx:0,dy:0}:moved;
      const spriteId=SPRITE_BY_NAME[C.getSpecies(u.speciesId).id];
      // 첫 전투 틱 전(소환 뒤 READY!까지)에는 상대를 보고 서 있는다 — 원본 배우 상태 0(0x2116524)은 대기 동작 0번이고 걷기 2번이 아니다
      if(!moved&&!battle.done)animations.face?.(s.units[u.id],spriteId,u.team===0?1:-1);
      // 원본 반응12의 착지 후 자세(0x2116e38..0x2116e78).
      // 명중 시 피격 자세를 먼저 보여 준 뒤 행동 불능 상태의 지속 자세로 넘어간다.
      const status=u.status?.until>s.t?u.status.id:0;
      const statusPose=({8:'sleep2',9:'sleep',10:'eyesClosed',12:'sleep2'})[status];
      const action=focus?.from===u.id&&focus.action?.left>0?focus.action:battle.actions.get(u.id);
      const reacting = action?.kind==='hit';
      const pose=animations.movement(s.units[u.id],spriteId,reacting||!u.alive?0:m.dx,reacting||!u.alive?0:m.dy,reacting&&statusPose?0:dt,!u.alive||!!statusPose,statusPose);
      // 피격 시 해당 종의 원본 셀을 원본 유지 시간으로 재생한다. 인위적 흔들림/점멸 없음.
      const actionAge=action?Math.max(0,action.duration-action.left-(action.leadIn??0))/(action.playback??1):0;
      // 반응 계획의 지금 프레임: 같은 동작 번호가 시작된 프레임부터 그 동작을 재생한다
      let phase=null,phaseAge=0;
      if(reacting&&action.plan){
        const i=Math.min(action.plan.length-1,Math.floor(actionAge*60));let start=i;
        while(start>0&&action.plan[start-1].seq===action.plan[i].seq)start--;
        phase={...action.plan[i],state:`seq_${action.plan[i].seq}`};phaseAge=(i-start)/60;
      }
      const actionFrame=phase?animations.sample(spriteId,phase.state,phaseAge):action?.holdUntil&&animations.sampleCast?animations.sampleCast(spriteId,action.state,actionAge,action.holdUntil):action?animations.sample(spriteId,action.state,actionAge):pose.frame;
      // 원본: 쓰러진 디지몬은 누운 동작 15번(배우 상태 0x12 = 0x02117088, HP 0 대기 0x02116558)
      const rf=riseFrame(u),trying=rf>=190&&(rf<210||rf>=230&&rf<250||rf>=270);
      const frame=!u.alive?(reacting&&phase?actionFrame:trying?animations.sample(spriteId,'seq_32',(rf-(rf>=270?270:rf>=230?230:190))/60):animations.sample(spriteId,'sleep2',now/1000)):statusPose&&!reacting&&action?.kind!=='attack'?pose.frame:actionFrame;
      // 흔들림(2프레임마다 ±1)과 뜬 높이는 원본 단위라 경기장 배율(480/256)을 곱한다. 밀려나는 거리는 엔진 위치에 들어 있다
      const hop=u.alive&&u.shoutUntil!==undefined&&!s.over?C.RISE_HOP[Math.floor((simNow-u.shoutUntil+C.RISE_SHOUT_SECONDS)*60)]??0:0;
      const reactDx=((phase?.shake??0)+(rf>=295?[1,2,1,0][Math.floor(rf)&3]:0))*480/256, reactDy=-((phase?.h??0)+hop)*480/256;
      const art=spriteOf(u.speciesId,false),scale=battleBackdrop.spriteScale(art);
      // 원작 발밑 고리(우리 편 파랑 circle_my, 상대 빨강 circle). 3D 그림이 없을 때만 그림자 타원
      if(!battle.effects.drawRing?.(ctx,u,1/viewport.scale,now/1000)){ctx.fillStyle='#081c3044';ctx.beginPath();ctx.ellipse(u.x,u.y+14,Math.max(10,(art?.body||24)*scale*.4),5,0,0,Math.PI*2);ctx.fill();}
      battle.effects.drawBuff?.(ctx,u,1/viewport.scale,now/1000,s.t,'back');
      // 반응 6은 발 기준으로 돈다(원본 회전값 0x90, 65536 = 한 바퀴, 보는 방향이면 반대로)
      const flip=action?.flip??pose.flip;
      if(phase?.rot){ctx.save();ctx.translate(u.x+reactDx,u.y+14+reactDy);ctx.rotate((flip?-1:1)*phase.rot/65536*Math.PI*2);body(ctx,u.speciesId,false,0,0,scale,frame,flip);ctx.restore();}
      else body(ctx,u.speciesId,false,u.x+reactDx,u.y+14+reactDy,scale,frame,flip);
      battle.effects.drawBuff?.(ctx,u,1/viewport.scale,now/1000,s.t,'front');
      if(!u.alive) ctx.globalAlpha = 1;
      if(battle.statusEffects){
        const bounds=spriteVisualBounds(art,{x:u.x,y:u.y+14,scale,frame,flip:action?.flip??pose.flip});
        battle.statusEffects.draw(ctx,u,s.t,bounds);
      }
      ctx.globalAlpha = 1;
      // 쓰러진 디지몬 머리 위에는 글을 띄우지 않는다. '전투 불능'(형규 지정 2026-12-29), 기상 대기 초(2027-01-02, 원작은 글 대신 동작과 카메라)
      // 체력은 위쪽 HUD에 있으므로 경기장 디지몬 아래 체력 바는 그리지 않는다(형규 지정 2026-12-09)
    }
    battle.effects.draw(ctx,1/viewport.scale);
    drawIntroPopups(ctx,units,viewport);
    battle.flashes = battle.flashes.filter((f) => f.until > now);
    for (const f of battle.flashes) {
      const u = units[f.id];
      ctx.font = f.skill ? 'bold 10px sans-serif' : 'bold 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = f.color;
      ctx.strokeStyle = '#203040';
      ctx.lineWidth = 3;
      const y = f.skill ? u.y - 44 : u.y - 40 - (700 - (f.until - now)) / 25;
      const half=f.skill?Math.min(110,ctx.measureText(f.text).width/2):0;
      const x=f.skill?Math.max(half+5,Math.min(475-half,u.x)):u.x;
      ctx.strokeText(f.text, x, y, f.skill?220:480);
      ctx.fillText(f.text, x, y, f.skill?220:480);
    }
    ctx.restore();
    ctx.restore();
    drawBattleBoard(ctx,el);
    if(focus){
      ctx.fillStyle='#071a2ddd';ctx.fillRect(0,0,el.width,30);
      ctx.font='bold 14px sans-serif';ctx.textAlign='center';ctx.fillStyle='#fff0b5';
      ctx.fillText(focus.name,el.width/2,21,el.width-20);
    }
    if(!backgroundReady){
      ctx.fillStyle='#e1f5ff';ctx.font='12px sans-serif';ctx.textAlign='center';
      ctx.fillText(battleBackdrop.status(battle.map)==='failed'?'배경을 불러오지 못했습니다.':'경기장을 불러오는 중…',el.width/2,18);
    }
    // 같은 문자열을 다시 쓰면 브라우저가 매 프레임 글자를 다시 배치한다.
    const label = (selector, value) => {
      const el = $(selector);
      if (el && el.textContent !== value) el.textContent = value;
    };
    label('#battle-map-name', battle.map.name);
    const titleLabel = $('#battle-title-label'), titleText = battle.setup?.title ?? '';
    if (titleLabel && titleLabel.dataset?.title !== titleText) { // 대회 이름은 원작 글자 그림으로 (battle-title.js). 프리 배틀·통신은 상대 이름을 글로
      const cell = window.battleTitleCell?.(battle.setup) ?? -1, own = battle.setup?.free || battle.setup?.link;
      if (cell >= 0 && !own && titleLabel.dataset) titleLabel.innerHTML = window.battleTitleName(cell, esc(titleText)); else titleLabel.textContent = titleText;
      if (titleLabel.dataset) titleLabel.dataset.title = titleText;
    }
    const pauseButton = $('#battle-pause');
    if (pauseButton && pauseButton.disabled !== s.over) pauseButton.disabled = s.over;
    label('#battle-time', `TIME ${Math.max(0,Math.ceil(C.TIME_LIMIT-s.t))}`);
    drawBattleHud(units, shownHp, now);
    // 기록을 닫아 두었을 때는 HP 목록의 HTML 생성·파싱을 생략한다.
    battle.updateRecord = () => drawBattleRecord(units, shownHp, downLabel);
    if (!$('#battle-record')?.hidden) battle.updateRecord();
    window.HDText?.end(ctx);
  }
  const introSheet = (() => { let img = null; return () => { const src = window.BATTLE_INTRO_DATA?.sheet; if (!img && src && typeof Image !== 'undefined') { img = new Image(); img.src = src; } return img; }; })();
  // 빛 소환 효과 (원본 common/e003_battle_popup, 7그림 × 7프레임). 크기는 웹판 경기장에 맞춰 1.5배(임시)
  function drawIntroPopups(ctx, units, viewport) {
    const pops = battle.intro?.popups?.() ?? [];
    if (!pops.length) return;
    const P = window.BATTLE_INTRO_DATA.popup, img = introSheet();
    if (!img?.complete || !img.naturalWidth) return;
    const sc = 1.5 / viewport.scale;
    for (const p of pops) {
      const u = units.find((x) => x.id === p.id);
      if (!u || p.frame >= P.frames) continue;
      ctx.drawImage(img, p.frame * P.w, 0, P.w, P.h, u.x - P.ox * sc, u.y + 14 - P.oy * sc, P.w * sc, P.h * sc);
    }
  }
  // 전광판(READY!·FIGHT!·FINISH!·TIME UP!·WIN!·LOSE!), 창 열림, 화면 번쩍임 — 화면 좌표
  let boardFont = null;
  function drawBattleBoard(ctx, el) {
    const intro = battle.intro, outro = battle.outro;
    if (intro && intro.curtain < 1) {
      // 원본 WIN0 창이 가운데에서 위아래로 열린다(0x2112ab8)
      const h = el.height * (1 - intro.curtain) / 2;
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, el.width, Math.ceil(h)); ctx.fillRect(0, el.height - Math.ceil(h), el.width, Math.ceil(h));
    }
    const board = outro?.board ?? intro?.board;
    if (!board) return;
    board.draw(ctx, introSheet(), el.width / 2, el.height * 0.47, 1.4, boardFont ??= (globalThis.getComputedStyle?.(document.body)?.fontFamily || 'sans-serif'));
    if (board.flash) { ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.fillRect(0, 0, el.width, el.height); }
  }
  function drawBattleRecord(units, shownHp, downLabel) {
    const team = (t) => units.filter((u) => u.team === t);
    const hpHtml = [0, 1]
      .map(
        (t) =>
          `<div>${t === 0 ? '내 팀' : '상대'}${team(t)
            .map(
              (u) =>
                `<div class="hp-row"><span>${esc(u.name)}</span>${window.hpBarHtml?.(u.hp,u.maxHp,shownHp.get(u.id),!!t)||'<div class="track"></div>'}<span>${Math.max(0, Math.round(u.hp))}</span></div>${downLabel(u) ? `<small>${downLabel(u)}</small>` : ''}`,
            )
            .join('')}</div>`,
      )
      .join('');
    if(battle.hpHtml!==hpHtml){$('#battle-hp').innerHTML=hpHtml;battle.hpHtml=hpHtml;}
  }

  // 배틀 윗화면: 원작 발판 위에 팀 디지몬(쓰러지면 누운 동작 15)과 HP/TP 막대 (battle-hud.js)
  /** 가로 폰 배치 조건 — championship.css의 '가로 폰' 블록과 같아야 한다 */
  const LANDSCAPE_PHONE = '(orientation: landscape) and (max-height: 540px)';
  // 화면 조건 객체는 한 번 만들어 두고 .matches만 읽는다(매 프레임 matchMedia를 새로 부르지 않게, 형규 지정 2026-12-26 최적화)
  const mediaLists = new Map();
  const mediaMatches = (q) => { let m = mediaLists.get(q); if (m === undefined) { m = window.matchMedia?.(q) ?? null; mediaLists.set(q, m); } return !!m?.matches; };
  function drawBattleHud(units, shownHp, now) {
    const el = $('#battle-hud');
    if (!el?.getContext || !window.BattleHud || !battle) return;
    const hud = el.getContext('2d');
    // 가로 폰(높이 540px 이하)은 띠를 반으로 나눠 배틀 화면 양옆에 둔다 — 배틀 화면을 화면 높이만큼 크게 (형규 지정 2026-12-04)
    const split = mediaMatches(LANDSCAPE_PHONE);
    // 경기장은 매 프레임 갱신한다. 상태창은 막대 길이·색·초상 동작·초가 같으면 그대로 쓴다.
    const H = window.BattleHud, seconds = C.TIME_LIMIT - battle.state.t;
    const teams = [[], []];
    // 빨간 잔상(원본 막대): 60프레임 기준으로 흐른 프레임만큼 진행
    const trails = battle.hpTrails ??= new Map();
    const frames = battle.trailAt == null ? 0 : Math.max(0, Math.min(600, Math.round((now - battle.trailAt) * 60 / 1000)));
    battle.trailAt = now;
    let key = split ? 'split' : String(Math.ceil(seconds));
    let ready = H.ready();
    for (const u of units) {
      const spriteId = SPRITE_BY_NAME[C.getSpecies(u.speciesId).id];
      const frame = animations.sample(spriteId, u.alive ? 'idle' : 'sleep2', now / 1000);
      const a = asset(spriteId), hp = shownHp.get(u.id) ?? u.hp;
      // 로딩 중 임시 그림이 남지 않도록 일반·HD 시트가 준비될 때까지 다시 그린다.
      if (a && (!a.image.complete || (a.hdImage && !a.hdImage.complete))) ready = false;
      const tall = a ? (a.baseline ?? a.height) : 0;
      const tr = H.trailStep ? H.trailStep(trails.get(u.id), hp, u.maxHp, frames) : { trail: hp };
      trails.set(u.id, tr);
      teams[u.team].push({ hp, trail: tr.trail, maxHp:u.maxHp, tp:u.tp, maxTp:u.maxTp, alive:u.alive, speciesId:u.speciesId, frame, tall });
      key += `|${u.team},${u.speciesId},${frame},${u.alive},${H.fill(hp,u.maxHp)},${H.fill(tr.trail,u.maxHp)},${H.fill(u.tp,u.maxTp)}`;
    }
    if (ready && battle.hudCanvas === el && battle.hudKey === key) return;
    battle.hudCanvas = el;
    battle.hudKey = ready ? key : null;
    window.BattleHud.draw(hud, {
      seconds,
      noTimer: split,
      teams,
      drawUnit(c, u, x, y, scale, flip, maxHeight) {
        // 큰 디지몬은 발판 띠 안에 들어가게 줄인다.
        body(c, u.speciesId, false, x, y, u.tall ? Math.min(scale, maxHeight / u.tall) : scale, u.frame, flip);
      },
    });
    if (split) for (const [id, sx] of [['#battle-hud-l', 0], ['#battle-hud-r', el.width / 2]]) {
      const half = $(id)?.getContext?.('2d');
      if (!half) continue;
      half.imageSmoothingEnabled = false;
      half.clearRect(0, 0, el.width / 2, el.height);
      half.drawImage(el, sx, 0, el.width / 2, el.height, 0, 0, el.width / 2, el.height);
    }
  }

  // ---------- 그리기 (캔버스) ----------
  function sprite(context, id, x, y, scale, frame, flip, batch) {
    const a = asset(id);
    if (!a || !a.image.complete || !a.image.naturalWidth) return false;
    // save/restore 대신 옮긴 만큼 되돌린다(바꾸는 것은 변환뿐이고, 정수 이동·±1 반전이라 정확히 돌아온다). 30마리면 프레임마다 30번 줄어든다 (형규 지정 2026-12-26 최적화)
    const X = Math.round(x), Y = Math.round(y);
    context.translate(X, Y);
    if (flip) context.scale(-1, 1);
    // 실제 배율이 정수에 가까우면(12% 안) 정수로 맞춰 점이 고르게 찍히게 한다. 원점이 발끝이라 위치는 그대로
    if (window.PixelScale && !a.hdOnly && !(a.hdImage?.complete && a.hdImage.naturalWidth)) scale = batch ? batch.snapScale(scale) : window.PixelScale.snapScale(context, scale);
    // HD 그림이 다 불러와졌으면 그것을, 아니면 원래 그림을 쓴다 (같은 칸 배치, 크기만 hdScale배)
    const hd = a.hdImage?.complete && a.hdImage.naturalWidth ? a.hdScale : 0;
    const k = a.sheetScale ?? (hd || 1);
    (batch || context).drawImage(
      hd ? a.hdImage : a.image,
      (frame % a.frames) * a.width * k,
      0,
      a.width * k,
      a.height * k,
      // 칸 가운데가 아니라 몸의 가로 중심(cx)을 x에 맞춘다
      -(a.cx ?? a.width / 2) * scale,
      // 칸 맨 아래가 아니라 발끝 줄(baseline)을 y에 맞춰 땅에 붙인다
      -(a.baseline ?? a.height) * scale,
      a.width * scale,
      a.height * scale,
    );
    if (flip) context.scale(-1, 1);
    context.translate(-X, -Y);
    return true;
  }
  // 원본 그림이 아예 없는 종만 종족 색 원과 이름 첫 글자로 표시한다.
  // 그림은 있는데 아직 불러오는 중이면 아무것도 그리지 않는다 (부화·진화 직후 임시 원이 번쩍이지 않게).
  function body(context, speciesId, isEgg, x, y, scale, frame, flip, batch) {
    const key = isEgg ? (typeof isEgg === 'string' ? isEgg : '디지에그') : C.getSpecies(speciesId).id; // 그림은 종 ID로 찾는다
    const name = isEgg ? '디지에그' : C.getSpecies(speciesId).name;
    if (sprite(context, SPRITE_BY_NAME[key], x, y, scale, frame, flip, batch)) return;
    const waiting = SPRITE_BY_NAME[key] && asset(SPRITE_BY_NAME[key]);
    if (waiting && !waiting.failed) return;
    const sp = C.getSpecies(speciesId);
    const r = (6 + sp.stage * 3) * scale * 0.8;
    context.fillStyle = FAMILY_COLOR[sp.family] || '#ccc';
    context.strokeStyle = '#203040';
    context.lineWidth = 2;
    context.beginPath();
    context.arc(x, y - r, r, 0, 7);
    context.fill();
    context.stroke();
    context.fillStyle = '#203040';
    context.font = `bold ${Math.round(r)}px sans-serif`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(name[0], x, y - r);
    context.textBaseline = 'alphabetic';
  }

  // 그림자(발밑 하이라이트) 가로 반지름: 서 있는 몸 폭에 맞춘다
  function spriteOf(speciesId, isEgg) {
    return asset(SPRITE_BY_NAME[isEgg ? (typeof isEgg === 'string' ? isEgg : '디지에그') : C.getSpecies(speciesId).id]);
  }
  function footprint(speciesId, isEgg, scale) {
    const a = spriteOf(speciesId, isEgg);
    const width = a?.body ?? (6 + C.getSpecies(speciesId).stage * 3) * 1.6;
    return Math.max(9, width * scale * 0.55);
  }

  const canvas = $('#world');
  const ctx = canvas.getContext('2d');
  const portrait = $('#portrait').getContext('2d');
  // 소수 배율에서도 도트가 고르게 보이도록 drawImage를 감싼다 (web/pixel-scale.js, 실제 배율 2 이상에서만)
  // 사육장·사냥 캔버스만 적용한다. 초상·진화·배틀 캔버스는 크기가 고정이라 CSS로 늘어나므로 원작 그리기 그대로(후속: 캔버스 해상도 정리)
  window.PixelScale?.install(ctx);
  ctx.imageSmoothingEnabled = false;
  portrait.imageSmoothingEnabled = false;

  // 그림을 lift만큼 올려도 몸 전체가 케이지 안에 있도록 높이를 줄인다(4px씩)
  function cageLift(p, lift) {
    for (let h = lift; h > 0; h -= 4) if (board.standable(p, { x: p.x, y: p.y - h })) return h;
    return 0;
  }
  function applyTrainingHop(p,hop,training=p.training) {
    if(training.hopCycle!==hop.cycle) {
      training.hopCycle=hop.cycle;
      training.hopDistance=0;
      globalThis.ChampSound?.play('hop'); // 원본 상태13 진입음
    }
    // 점프 높이는 그림에만 얹고 바닥 좌표는 케이지 벽·ATR 지형을 통과하지 않는다.
    let distance=hop.distance-(training.hopDistance??0);
    training.hopDistance=hop.distance;
    while(distance>1e-6) {
      const step=Math.min(2,distance);
      const point={x:p.x+(p.direction>0?step:-step),y:p.y};
      if(board.terrainAt?.({...point,cageId:p.cageId})===1||!board.standable(p,point)||!board.movePet(p,point))break;
      distance-=step;
    }
  }

  /** 사육장이 차지한 칸의 가로세로 비율에 맞춰 보이는 폭을 정한다 (높이 560 기준) */
  function fitFarmWidth() {
    const r = globalThis.PixelScale?.rect?.(canvas);
    if (r?.width > 0 && r.height > 0) board.setViewWidth?.(560 * r.width / r.height);
  }
  function drawFarm(t, dt) {
    farmHealth?.begin();
    window.HDText?.begin(ctx);
    // 메뉴 창(상점·도감·사냥터 고르기·배틀 엔트리·테이머 정보·옵션 등)이 열린 동안은 사육장 움직임도 멈춘다 — 원작은 이 화면들이 따로 된 장면이라 사육장이 돌지 않는다
    const animDt = !titleOpen && !battle && !hunt && !paused && !mailOpen && !dayEnding && !board.editing && !$('#modal').open && !window.evolutionScene?.busy ? dt : 0;
    const trainingDt = window.ChampTutorial?.touring ? 0 : animDt; // 화면 안내 중에는 시간이 멈추므로 훈련도 멈춘다 (형규 지정 2027-01-02)
    const changes = { dirty: false, evolutionChecked: false };
    const finishedTraining = new Set();
    // 보상과 저장은 즉시 처리한다. 문구 조합에 이미 3ms를 썼으면 다음 개체의 표시만 다음 프레임으로 넘긴다.
    let newTrainingLabels = 0, labelBuildMs = 0;
    let trainingMatrix; // 한 프레임의 훈련 결과는 모두 같은 카메라 변환을 사용한다.
    // 로스트·놓아주기·새 게임으로 사라진 개체의 먹이 예약을 해제한다.
    for (const uid of feeding.keys()) if (!digi(uid)) feeding.delete(uid);
    // 첫 프레임에는 HP 막대와 글자 레이어도 함께 나타난다. 처음 두 마리만 시작하고,
    // 레이어 준비 후에는 한 프레임에 최대 일곱 마리까지 추가한다.
    let labelLimit = 2, trainingPrepared = false;
    for (const [uid, entry] of trainingFloats) {
      if (!digi(uid)) {
        trainingFloats.delete(uid);
        if (!trainingFloats.size) window.HDText?.clearTraining?.();
      } else if (entry.elapsed > 0) labelLimit = 7;
    }
    const viewW = board.view?.w ?? 960;
    ctx.fillStyle = '#163a40';
    ctx.fillRect(0, 0, viewW, 560);
    ctx.save();
    ctx.scale(board.zoom, board.zoom);
    ctx.translate(-board.cam.x, -board.cam.y);
    board.advance(animDt);
    board.draw(ctx);
    for (const f of view.foods) drawFood(f);
    for (const pp of view.poops) drawPoop(pp.x, pp.y);
    updateSweeps(performance.now());
    drawSweeps(performance.now());
    const carryingUid = board.carryingUid();
    const order = view.team.slice().sort((a, b) => a.y - b.y);
    const poopsNow = [];
    // 그리는 동안만 재사용한다. 지연 실행하는 훈련 글자에는 숫자만 넘기고, 클릭 판정은 별도 결과를 받는다.
    const scratch={pose:{},bounds:{}};
    // 사육장 전체에 적용된 카메라 배율을 공유한다.
    const sprites = window.PixelScale?.spriteBatch?.(ctx);
    if (animDt > 0) { farmLiveAt = performance.now(); autoCareStep(animDt); }
    for (const p of order) {
      const d = digi(p.uid);
      if (!d) continue;
      // 케이지 편집 화면에서는 디지몬(알 포함)과 HP 막대·말풍선·효과를 그리지 않는다(형규 지정 2026-12-05). 편집 중에는 시간도 멈춰 있다
      if (board.editing) continue;
      const oldX = p.x, oldY = p.y;
      const dragging = board.isDragging(d.uid);
      const bouncing = board.isBouncing(d.uid);
      const sleeping = C.isSleeping(d);
      const reaction = cageReactions.get(p);
      let reactionState = null;
      if (reaction) {
        if (!dragging && !bouncing && !sleeping && !d.dying && !d.isEgg &&
            !hatching.has(d.uid) && reaction.speciesId === d.speciesId && !feeding.has(d.uid)) {
          reactionState = reaction.state;
        }
        reaction.left -= animDt;
        if (reaction.left <= 1e-8 || reaction.speciesId !== d.speciesId || d.isEgg) cageReactions.delete(p);
      }
      if (p.training && (p.training.cageId !== p.cageId || p.training.speciesId !== d.speciesId ||
          !Number.isFinite(p.training.elapsed) || p.training.elapsed < 0 || d.trainDone || d.isEgg)) delete p.training;
      const trainingActive = !dragging && !bouncing && !hatching.has(d.uid) && !!p.cageId && C.isTraining(d);
      const trainingRun = trainingActive && d.personality === '성급한';
      let trainingFrame;
      let trainingLift=0;
      let trainingMove = false;
      // 잡고 옮기는 동안에는 자율 이동·먹기 예약이 드롭 위치를 덮어쓰지 않는다.
      if (dragging) feeding.delete(d.uid);
      // 빈사: 돌아다니지 못한다 (help #124). 굶주려 빈사가 된 개체만 놓아 준 먹이까지 기어가 먹을 수 있다 (웹판 정책)
      if (d.dying && d.hunger > 0) feeding.delete(d.uid);
      if (!dragging && !bouncing && !d.isEgg && !hatching.has(d.uid)) {
        const eating = animDt > 0 ? (!d.dying || d.hunger <= 0) && seekFood(p, d, animDt, changes) : feeding.has(d.uid);
        if (eating) reactionState = null;
        if (trainingActive && !eating && !reactionState) {
          if (trainingDt > 0 && !p.training) {
            p.training = { cageId: p.cageId, speciesId: d.speciesId, elapsed: 0 };
            // 훈련 결과를 그릴 레이어는 모든 개체가 공유한다.
            if (!trainingPrepared) {
              window.HDText?.prepareTraining?.(ctx);
              trainingPrepared = true;
            }
          }
          if (p.training) {
            // 시설 그림 파일명과 무관하게 엔진의 원본 시설 번호로 시퀀스를 고른다.
            const pose = animations.trainingClip(animationId(d), C.getCage(d.cage).no, p.training.elapsed, trainingRun);
            if(pose.hop) {
              trainingLift=pose.hop.height;
              if(trainingDt>0)applyTrainingHop(p,pose.hop);
            }
            if (pose.done && trainingDt > 0) finishedTraining.add(d.uid);
            else {
              trainingFrame = pose.frame;
              trainingMove = !!pose.moving;
              p.training.elapsed += trainingDt;
            }
          }
        }
        // 평소 행동 5(고산 제자리 뛰기, 원본 상태 13): 웹판 훈련의 고산 뛰기 한 번(31프레임 대기 + 19프레임 도약)
        const jump = farmJumps.get(p);
        if (jump && !trainingActive && !eating) {
          if (jump.speciesId !== d.speciesId || jump.elapsed >= (31 + 19 + 1) / 60) farmJumps.delete(p);
          else {
            const pose = animations.trainingClip(animationId(d), 10, jump.elapsed, false);
            trainingFrame = pose.frame;
            if (pose.hop) { trainingLift = pose.hop.height; if (animDt > 0) applyTrainingHop(p, pose.hop, jump); }
            jump.elapsed += animDt;
          }
        }
        // 케이지 안에서도 목표를 유지하며 걷는다. 식사/수면/드래그/튕기기가 우선한다.
        if (!eating && !reactionState && !d.dying && (!trainingActive || (trainingMove && trainingDt > 0))) {
          // 평소에는 원작 사육장 행동(C.pickFarmPlan, 걷는 속도만 웹판 C.FARM_WALK_SPEED)
          // 훈련 이동(운동장 등 시설 명령 1 = 상태 3 달리기 180프레임)도 원작대로 달리기 속도(걷기 ×2)와 쇠약·기운 없음 배율
          if (trainingMove) board.roamPet(p,animDt,C.farmWalkSpeed(d,true,false,C.latchFarmLife(p,d)),0);
          else board.roamPet(p,animDt,C.farmWalkSpeed(d,false,false,C.latchFarmLife(p,d)),1,farmDecider(d));
        }
      }
      const selected = p.uid === view.pickedUid; // 고른 디지몬만 발밑 테두리를 표시
      const scale = d.isEgg ? FARM_EGG_SCALE : FARM_SCALE;
      const rx = footprint(d.speciesId, d.isEgg, scale) + (selected ? 4 : 0);
      ctx.fillStyle = selected ? '#ffffff33' : '#00000022';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 1, rx, Math.max(5, rx * 0.3), 0, 0, 7);
      ctx.fill();
      if (selected) {
        ctx.strokeStyle = '#f8f3d0';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      // 행동별 원본 셀을 재생한다. 인위적인 상하 흔들림은 사용하지 않는다.
      if (animDt > 0) p.motion = Math.hypot(p.x - oldX, p.y - oldY) > 0.01 ? (trainingMove?'run':'walk') : feeding.has(d.uid) ? 'eat' : 'idle';
      // 원작 똥: 쉬기 시작할 때 기회 한 번, 쉬는 동안 똥 시간이 되면 발밑이 안쪽 칸일 때만 눈다. 가장자리면 이번 쉬기는 넘긴다
      if (animDt > 0) {
        const resting = p.motion === 'idle' && !dragging && !bouncing && !sleeping && !reactionState && !trainingActive &&
          !d.dying && !d.isEgg && !hatching.has(d.uid) && !feeding.has(d.uid) && carryingUid !== d.uid && !board.throwPose?.(d.uid);
        if (!resting) poopChance.delete(d.uid);
        else if (!poopChance.has(d.uid)) poopChance.set(d.uid, true);
        if (resting && poopChance.get(d.uid) && C.poopDue(d)) {
          if (poopSpotOk(p)) poopsNow.push(d.uid);
          else poopChance.set(d.uid, false);
        }
      }
      // 원작에서 집힌 개체는 육성 상태 6의 시퀀스 11로 매달린 동안 버둥거린다.
      const state=carryingUid===d.uid && !d.isEgg ? 'runScared' : (!d.isEgg && board.throwPose?.(d.uid)) || (bouncing ? 'hurtAlt' : d.dying ? (d.hunger<=0&&['walk','eat'].includes(p.motion)?p.motion:'ko') : sleeping ? 'seq_13' : reactionState || p.motion || 'idle');
      if (d.isEgg) asset(SPRITE_BY_NAME[C.getSpecies(d.memory?.first?.[1] || d.originBaby || d.speciesId).id]); // 부화 전에 미리 불러 둔다 (기억 없는 알은 부화 때 무작위)
      // 안내 편지/다른 창 때문에 연출이 대기 중이어도 진화 후 모습을 먼저 보여 주지 않는다.
      const evolutionFrom=window.evolutionScene?.appearance(d.uid);
      if (hatching.has(d.uid)) {
        const hatchDt=!titleOpen&&!battle&&!hunt&&!paused&&!mailOpen&&!dayEnding&&!board.editing&&!$('#modal').open&&!window.evolutionScene?.snapshot()?dt:0;
        const elapsed = hatching.get(d.uid) + hatchDt;
        hatching.set(d.uid, elapsed);
        const born = asset(SPRITE_BY_NAME[C.getSpecies(evolutionFrom||d.speciesId).id]);
        const hatchId = SPRITE_BY_NAME[eggName(d)] || HATCH.id; // 깨어나는 알도 그 디지몬의 알 그림
        if (elapsed < animations.duration(HATCH.id, HATCH.state) || (born && !born.image.complete)) {
          const hatchFrame = animations.sample(HATCH.id, HATCH.state, elapsed);
          spriteFrames.set(p, { frame: hatchFrame, speciesId: d.speciesId, isEgg: true });
          sprite(ctx, hatchId, p.x, p.y, FARM_EGG_SCALE, hatchFrame, false); // 알 크기 그대로 깨어난다 (예전 1.6배 고정이라 부화할 때 알이 작아졌다)
          continue;
        }
        hatching.delete(d.uid);
      }
      if(evolutionFrom){
        const spriteId=SPRITE_BY_NAME[C.getSpecies(evolutionFrom).id],frame=animations.sample(spriteId,'idle',0);
        spriteFrames.set(p,{frame,speciesId:evolutionFrom,isEgg:false});
        body(ctx,evolutionFrom,false,p.x,p.y,scale,frame,p.direction>0);
        continue;
      }
      const frame = trainingFrame ?? animations.pose(p, animationId(d), state, animDt);
      // 뛰어오른 높이도 몸이 케이지 위로 튀어나오지 않는 만큼만 (형규 제보 2026-12-18)
      if (trainingLift > 0) trainingLift = cageLift(p, trainingLift);
      let drawn=spriteFrames.get(p);
      if(!drawn){drawn={};spriteFrames.set(p,drawn);}
      drawn.frame=frame;drawn.speciesId=d.speciesId;drawn.isEgg=!!d.isEgg;drawn.lift=trainingLift;
      body(ctx, d.speciesId, d.isEgg && eggName(d), p.x, p.y-trainingLift, scale, frame, p.direction > 0, sprites); // 원본 도트는 왼쪽을 향하므로 오른쪽 이동에서만 반전
      if(!d.isEgg)farmHealth?.draw(ctx,d.uid,C.hpOf(d),d.stats.hp,p.x-32,p.y+12,64,9,false,undefined,sprites??ctx);
      // 머리 위 상태 말풍선 (병·부상·스트레스·배고픔, 수면)
      const bub = bubbleOf(d);
      // 같은 자세에서 말풍선, 선택 표식, 훈련 결과의 머리 위치를 공유한다.
      let visual;
      // 웹판 빈사 표시. 현재 몸 경계를 기준으로 배치하고 육성 애니메이션 시계를 공유한다.
      if (d.dying && !d.isEgg) {
        const period = 1.2;
        // 빈사 12시간이 넘으면 원작처럼 효과가 두 배 빨라진다 (C.dyingCueSpeed, 원본 +0x444 0x1000 → 0x2000)
        p.dyingCueTime = ((p.dyingCueTime ?? 0) + animDt * (C.dyingCueSpeed?.(d) ?? 1)) % period;
        const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
        const angle = reducedMotion ? 0 : p.dyingCueTime / period * Math.PI * 2;
        const bounds = (visual ??= petVisualBounds(p,d,scratch));
        const radius = Math.max(9,Math.min(22,bounds.width*.28));
        const centerY = bounds.top - (bub ? 39 : 26);
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = 'bold 13px sans-serif';
        ctx.fillStyle = '#ffac8b';
        ctx.fillText('!',bounds.cx,centerY);
        for (const [offset, color] of [[0,'#abefff'],[Math.PI,'#ecf6fc']]) {
          const phase = angle + offset;
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(bounds.cx+Math.cos(phase)*radius,centerY+Math.sin(phase)*4,2,0,Math.PI*2);
          ctx.fill();
        }
        ctx.restore();
      } else {
        p.dyingCueTime = 0;
      }
      // 병·부상·스트레스·배고픔은 원작 말풍선 그림(common/e001_ikusei 30·31·34·36)
      if (bub === 'sleep') {
        p.sleepTime = (p.sleepTime ?? 0) + animDt;
        drawSleep(ctx, visual ??= petVisualBounds(p,d,scratch), scale, p.direction > 0, p.sleepTime);
      } else {
        p.sleepTime = 0;
        const bubImage = bub && fxImage(bub);
        if (bubImage && bubImage.complete && bubImage.naturalWidth) {
          const top = (visual ??= petVisualBounds(p,d,scratch)).top - 6;
          (sprites || ctx).drawImage(bubImage, p.x + 2, top - 26, 40, 40);
        }
      }
      // 육성 화면의 발밑 이름은 숨긴다. 이름/상태는 선택 시 오른쪽 정보창에서 확인한다.
      ctx.textAlign = 'center';
      if (selected) {
        ctx.fillStyle = '#fff3c2';
        ctx.beginPath();
        const top=(visual ??= petVisualBounds(p,d,scratch)).top;
        ctx.moveTo(p.x, top - 8);
        ctx.lineTo(p.x - 5, top - 16);
        ctx.lineTo(p.x + 5, top - 16);
        ctx.fill();
      }
      const training = trainingFloats.get(p.uid);
      if(training && (training.elapsed > 0 || (animDt > 0 && labelBuildMs < 3 && newTrainingLabels++ < labelLimit))){
        training.elapsed += animDt;
        if(training.elapsed>=3){
          trainingFloats.delete(p.uid);
          if (!trainingFloats.size) window.HDText?.clearTraining?.();
        } else {
          // 선명하게(형규 지정 2026-12-02): 사육장 확대·축소와 상관없이 화면에서 같은 크기로, 굵은 검은 테두리와 진한 글자색.
          // 글자는 hd-text.js가 화면 해상도(DPR)로 따로 그린다
          const z=1/Math.max(0.35,board.zoom||1),size=Math.round(18*z),top=(visual ??= petVisualBounds(p,d,scratch)).top;
          const x = p.x, {elapsed, lines} = training;
          const bottom = top - (10 + elapsed * 12) * z;
          // 한 개체의 여러 줄이 같은 좌표 변환과 투명도를 공유한다. 표시 순서는 기존 HUD와 같다.
          // 글꼴이 아직 준비되지 않았거나 새 문자가 있으면 기존 벡터 글자를 사용한다.
          if(!training.labels){
            const start=performance.now();
            training.labels=window.HDText?.trainingLines?.(lines);
            labelBuildMs+=performance.now()-start;
          }
          training.x=x;training.bottom=bottom;training.z=z;training.size=size;
          const paint=training.paint??=paintTraining.bind(null,training);
          const font=training.labels?null:`900 ${size}px sans-serif`;
          if(!window.HDText?.group?.(ctx,font,paint,trainingMatrix??=ctx.getTransform?.(),!!training.labels)){
            ctx.save();if(!training.labels)ctx.font=font;paint(ctx);ctx.restore();
          }
        }
      }
      if (effect && effect.uid === p.uid && performance.now() < effect.until) {
        ctx.font = 'bold 17px sans-serif';
        ctx.fillStyle = effect.color;
        ctx.fillText(effect.text, p.x, (visual ??= petVisualBounds(p,d,scratch)).top - 18 - (1500 - (effect.until - performance.now())) / 80);
      }
    }
    if (!board.editing) drawCareFx(performance.now());
    ctx.restore();
    for (const uid of poopsNow) {
      const r = C.poopNow(save, uid);
      if (!r.events.length && r.save === save) continue;
      save = r.save;
      r.events.forEach(logEvent);
    }
    // 사육장에는 미니맵을 표시하지 않는다.
    if (paused) {
      ctx.fillStyle = '#00000066';
      ctx.fillRect(0, 0, viewW, 560);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 22px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('일시 정지', viewW / 2, 280);
    }
    if(farmHealth&&current()){
      const partner=current(),hp=partner.isEgg?0:C.hpOf(partner),maxHp=partner.isEgg?0:partner.stats.hp;
      window.updateHpBar?.($('#vitals .original-hp'),hp,maxHp,farmHealth.sample(partner.uid,hp,maxHp));
    }
    farmHealth?.end();
    window.HDText?.end(ctx);
    if (finishedTraining.size) {
      const result = C.completeTraining(save, finishedTraining);
      save = result.save;
      for (const p of view.team) if (finishedTraining.has(p.uid)) delete p.training;
      result.events.forEach(logEvent);
      if (result.events.length) {
        // 식사·배설·부상·진화가 겹치거나 선택한 개체의 정보가 바뀌면 전체 갱신한다.
        const selectedUid = view.team[view.selected]?.uid;
        changes.journalOnly = !changes.dirty && !poopsNow.length && selectedUid != null &&
          !finishedTraining.has(selectedUid) && result.events.every(e => e.type === 'trained');
        changes.dirty = true;
        // completeTraining은 식사까지 반영된 팀 전체의 진화 조건을 이미 검사했다.
        // 진화로 종이 바뀐 경우에만 새 종의 조건을 다시 확인한다.
        changes.evolutionChecked = !result.events.some(e => e.type === 'evolved');
      }
    }
    if (changes.dirty) {
      render(changes);
      persist();
    }
  }
  // 표시 중인 3초 동안 개체별 그리기 함수를 재사용한다. 좌표와 배율은 매 프레임 갱신한다.
  function paintTraining(training,dst){
    const {x,z,size,bottom,lines,elapsed}=training, gap=size*1.25;
    dst.globalAlpha=Math.min(1,(3-elapsed)*2);
    // 준비된 그림에는 글꼴, 획, 정렬을 다시 설정할 필요가 없다.
    if(!training.labels){
      dst.textAlign='center';dst.textBaseline='alphabetic';
      dst.lineJoin='round';dst.miterLimit=2;
      dst.lineWidth=5*z;dst.strokeStyle='#071512';
    }
    for(let i=0;i<lines.length;i++){
      const line=lines[i], y=bottom-(lines.length-1-i)*gap;
      const label=training.labels?.[i];
      if(label){
        const {image,center,baseline,top,width,height}=label, scale=size/label.glyphSize;
        dst.drawImage(image,0,top,width,height,x-center*scale,y-baseline*scale,width*scale,height*scale);
        continue;
      }
      dst.strokeText(line,x,y);
      dst.fillStyle=line.includes('-')?'#ff9d6b':'#7dff6e';
      dst.fillText(line,x,y);
    }
  }
  // 오른쪽 아래 작은 지도: 사육장 전체와 지금 보는 범위
  function drawMinimap() {
    const W = board.world.w, H = board.world.h, k = 150 / W, w = 150, h = H * k, x0 = 960 - w - 12, y0 = 12; // 아래쪽은 도구 줄이 차지하므로 오른쪽 위
    ctx.fillStyle = '#081a24c0';
    ctx.fillRect(x0 - 3, y0 - 3, w + 6, h + 6);
    for (const c of view.layout) {
      ctx.fillStyle = L.types[c.kind]?.color || '#c9b98a';
      for (const [q, r] of L.cells(c)) {
        const m = board.center(q, r);
        ctx.beginPath();
        ctx.arc(x0 + m.x * k, y0 + m.y * k, board.R * k * 0.9, 0, 7);
        ctx.fill();
      }
    }
    for (const p of view.team) {
      ctx.fillStyle = p.uid === view.pickedUid ? '#ffe36e' : '#9fe6ff';
      ctx.fillRect(x0 + p.x * k - 2, y0 + p.y * k - 2, 4, 4);
    }
    ctx.strokeStyle = '#ffffffcc';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x0 + board.cam.x * k, y0 + board.cam.y * k, 960 / board.zoom * k, 560 / board.zoom * k);
  }
  const portraitActor = {};
  function drawPortrait(dt) {
    const d = current();
    portrait.clearRect(0, 0, 240, 150);
    if (!d) return;
    const evolutionFrom=window.evolutionScene?.appearance(d.uid);
    if(evolutionFrom){
      const a=spriteOf(evolutionFrom,false),scale=a?Math.min(2.4,100/a.baseline,200/a.body):2.4;
      body(portrait,evolutionFrom,false,120,120,scale,0,false);return;
    }
    // 큰 디지몬도 액자(240x150) 안에 들어오도록 배율을 줄인다
    const a = spriteOf(d.speciesId, d.isEgg);
    const scale = a ? Math.min(2.4, 100 / a.baseline, 200 / a.body) : 2.4;
    const rx = footprint(d.speciesId, d.isEgg, scale);
    portrait.fillStyle = '#b5c99955';
    portrait.beginPath();
    portrait.ellipse(120, 119, rx, Math.max(5, rx * 0.28), 0, 0, 7);
    portrait.fill();
    // 빈사/식사 회복 중 자세는 사육장과 일치시킨다. 정상 초상화는 기존 대기/수면 유지.
    const pet=view.team.find(p=>p.uid===d.uid);
    const state=d.dying?(d.hunger<=0&&['walk','eat'].includes(pet?.motion)?pet.motion:'ko'):C.isSleeping(d)?'seq_13':'idle';
    const frame = animations.pose(portraitActor, animationId(d), state, dt);
    body(portrait, d.speciesId, d.isEgg && eggName(d), 120, 120, scale, frame, false);
  }


  // ---------- 사냥 ----------
  // 규칙(출현표, HP, 로프 단계, 시간 제한)은 core의 hunt.ts. 여기서는 움직임·입력·그리기만 한다.
  // 로프 모드 (원작: 둘러싸고 → 당긴다)
  //  1) 드래그로 디지몬을 둘러싸 고리를 닫으면 로프가 감긴다. 로프 끝은 고리를 다 그린 곳에 남는다.
  //  2) 감긴 디지몬은 로프 끝 반대쪽으로 도망친다. 화면 어디든 누른 채 끌면 로프 끝이 따라온다(원본).
  //     거리(원본 overlay9_0 0x9C28): 40px 안은 로프 게이지 회복, 그 밖은 게이지가 줄고 체력이 깎인다.
  //     80px 넘으면 디지몬이 끌려오고 체력이 2배로 깎인다. 160px를 넘거나(모든 로프 같음, 원본 0x021187C0) 게이지가 다 닳으면 끊긴다.
  //  3) 체력이 0이면 그 자리에서 기절 → 눌러서 포획.
  // 와이어 모드: 드래그한 선분에 와이어를 깔아 길을 막는다 (와이어 1개 소모).
  // 사냥은 원본 지도(1024×1024) 전체를 무대로 쓴다. AREA는 지도 좌표의 활동 범위, 화면은 카메라로 움직인다.
  const AREA = { x0: 40, y0: 70, x1: 920, y1: 530 };
  /** 사냥 화면 배율. 원작처럼 지도 1배·디지몬 1배 비율을 유지하고 화면 전체를 이만큼 키워 보여 준다 (휠로 조절) */
  const HUNT_ZOOM = { start: 1.5, min: 1, max: 3 };
  /** 사냥터 디지몬 그림 배율 (지도 픽셀 기준). 원작처럼 지도와 같은 1배 */
  const HUNT_SPRITE_SCALE = 1;
  const FIELD_LOOK = {
    '다이나 초원': ['#7fb069', '#6a9a57'], '미끌미끌 늪': ['#6f8f6a', '#4f6d55'], '모쥬라의 숲': ['#4f7f4a', '#3b6438'],
    하수도: ['#6d7378', '#545a5e'], '이글이글 사막': ['#d9b46a', '#c49a52'], 대초원: ['#9cc46e', '#86ad5c'],
    용암지대: ['#8a4e3a', '#6e3a2b'], '부츠 정글': ['#3f7a4d', '#2f5f3b'], '눈의 왕국': ['#e4eef2', '#c7d8df'], '잉카 유적': ['#b8a27a', '#9a855f'],
  };
  // 원본 사냥 지도(tools/extract_hunt_maps.py로 변환한 root/field/field_hmNN). 사냥터와 번호의 짝은
  // 형규가 원작 기준으로 확인(2026-11-12, docs/design.md). _01=낮, _02=밤. 실내(크롬 광산·기계 공장·하수도)는 밤 지도가 없다.
  const HUNT_MAP = C.HUNT_MAP; // 배경과 충돌 지형의 사냥터 번호를 공유한다.
  const HUNT_NO_NIGHT = ['00', '09', '10', '11']; // 00 = 튜토리얼 사냥터
  const huntMaps = {};
  function huntUsesNightMap(field) {
    return huntIsNight() && !HUNT_NO_NIGHT.includes(HUNT_MAP[field.id]);
  }
  function huntMapKey(field) {
    const no = HUNT_MAP[field.id];
    return no ? `${no}_${huntUsesNightMap(field) ? '02' : '01'}` : null;
  }
  // 사냥터 위 물체(원본 field_hmNN_MM_obj, tools/extract_hunt_objects.py → assets/fields/objects.js): 나무 윗부분·가로등·표지·울타리 등.
  // 걷는 판정은 원본처럼 지형 ATR(벽)로 하고, 그림만 야생 디지몬과 발 위치(y) 순서로 섞어 그린다(디지몬이 나무 뒤로 가면 가려짐)
  const huntObjectSheets = {};
  function huntObjectsFor(key) {
    const all = window.HUNT_OBJECTS;
    if (!all || !key) return null;
    const data = all[key] ?? all[key.replace(/_02$/, '_01')];
    if (!data) return null;
    if (!huntObjectSheets[data.sheet]) { const img = new Image(); img.src = `assets/fields/${data.sheet}`; huntObjectSheets[data.sheet] = img; }
    return { data, img: huntObjectSheets[data.sheet] };
  }
  function drawHuntObject(layer, o, t) {
    const { data, img } = layer;
    if (!img.complete || !img.naturalWidth) return;
    // 반전된 물체의 왼쪽 끝은 기준점을 중심으로 뒤집은 뒤의 좌표다.
    const x = o[0] + data.ox, y = o[1] + data.oy;
    const left = o[3] ? 2 * o[0] - x - data.w : x;
    const cx = hunt.cam?.x ?? 0, cy = hunt.cam?.y ?? 0, zoom = hunt.zoom || 1;
    if (left + data.w < cx || y + data.h < cy || left > cx + 960 / zoom || y > cy + 560 / zoom) return;
    const frames = data.seqs[o[2]] || [[0, 1]];
    let cell = frames[0][0];
    if (frames.length > 1) {
      // 움직이는 물체(늪 거품·공장 기계 등): NANR 프레임 길이(1/60초)대로 돈다
      const total = frames.reduce((n, f) => n + Math.max(1, f[1]), 0);
      let at = Math.floor(t * 60) % total;
      for (const f of frames) { if (at < Math.max(1, f[1])) { cell = f[0]; break; } at -= Math.max(1, f[1]); }
    }
    if (o[3]) {
      ctx.save(); ctx.translate(o[0] * 2, 0); ctx.scale(-1, 1);
      ctx.drawImage(img, cell * data.w, 0, data.w, data.h, x, y, data.w, data.h);
      ctx.restore();
    } else ctx.drawImage(img, cell * data.w, 0, data.w, data.h, x, y, data.w, data.h);
  }
  function huntMapImage(field) {
    const key = huntMapKey(field);
    if (!key) return null;
    if (!huntMaps[key]) {
      const img = new Image();
      img.src = `assets/fields/${key}.png`;
      huntMaps[key] = img;
    }
    return huntMaps[key];
  }

  /** 로프 끝에서 디지몬 몸 가운데까지 잴 때 발밑에서 올리는 높이 */
  const ROPE_BODY_Y = 15;
  // 원본 로프 시트 팔레트 줄(디지 0 파랑·하드 1 초록·클론 2 노랑·알테마 3 빨강)의 밝은 칸. 그림이 없을 때만 쓰는 선 색
  // (예전 웹판 '하드 노랑·클론 초록'은 원작과 반대였다 — 형규 확인 2026-12-24)
  const ROPE_COLORS = {
    digi: ['#4adeff', '#009cff', '#007bee'],
    hard: ['#52ff9c', '#00cd00', '#008320'],
    clone: ['#ffee00', '#eebd00', '#b48300'],
    ultima: ['#ffb400', '#ff0000', '#de0000'],
  };
  function ropeColor() {
    const id = save?.rope || 'digi1';
    const family = id.replace(/[0-9]+$/, ''), tier = Math.max(1, Math.min(3, Number(id.match(/[0-9]+$/)?.[0]) || 1));
    return (ROPE_COLORS[family] || ROPE_COLORS.digi)[tier - 1];
  }

  function huntMenu(selected = null) {
    leaveFarm();
    const date = C.dateOf(save.clock);
    const fields = C.huntFields(save);
    showModal(
      '사냥',
      `<div class="hunt-prep-head"><p><span id="hunt-prep-clock">${huntClockLabel(date)}</span> · ${C.ropeOf(save.rope).name} · 와이어 ${save.wires}개 · 메모리카드 ${save.memoryCard}G · 용량 ${C.usedCapacity(save)}/${C.capacityOf(save)}G</p>${window.TutorialPractice ? '<button type="button" class="tbtn small navy practice-link" data-hunt-practice>사냥 연습하기</button>' : ''}</div>
       <div class="hunt-globe-wrap">${window.HuntGlobe ? '<div id="hunt-globe" class="hunt-globe"></div>' : ''}<section id="hunt-globe-info" class="hunt-globe-info" aria-label="사냥터 정보" aria-live="polite" tabindex="-1"></section></div>
       <div class="menu-list hunt-field-list">${fields
         .map((f, i) => {
           return `<button type="button" data-field="${i}" aria-pressed="false"${f.unlocked ? '' : ' disabled'}><b>${esc(f.id)}</b><small>${f.unlocked ? huntFee(f.fee) : esc(f.reason)}</small></button>`;
         })
         .join('')}</div>
       ${huntItemsHtml()}
       ${loadoutHtml()}
       <p class="hint">드래그로 디지몬을 둘러싸고 선을 닫은 뒤 손을 떼면 로프가 감깁니다. 감긴 동안에는 화면 어디든 누른 채 끌면 그곳이 로프 끝이 되니 로프를 팽팽하게 유지하세요. 가까우면 로프 게이지가 회복되고, 멀어지면 체력이 줄지만 너무 멀거나 게이지가 다 닳으면 끊어집니다. 체력이 0이 되어 기절하면 눌러서 포획하세요. 성장기 이상은 해당 세대를 잡을 수 있는 로프가 필요합니다. 휠로 확대·축소하고, 이동 도구·오른쪽 드래그·방향키로 화면을 움직일 수 있습니다.</p>`,
      'HUNT',
      '취소',
    );
    mountHuntGlobe(fields, date, selected);
    { const b = $('#modal-body').querySelector?.('[data-hunt-practice]'); if (b) b.onclick = () => startHuntPractice(); }
    $('#modal-body').querySelectorAll('[data-plugin]').forEach((b) => (b.onclick = () => {
      const scroll=$('#modal').scrollTop,id=b.dataset.plugin;
      save = C.togglePlugin(save, id); persist(); huntMenu(huntPrep?.selected());
      $('#modal-body').querySelector(`[data-plugin="${id}"]`)?.focus({preventScroll:true});
      $('#modal').scrollTop=scroll;
    }));
    $('#modal-body').querySelectorAll('[data-hunt-item]').forEach((b) => (b.onclick = () => {
      const scroll=$('#modal').scrollTop,id=b.dataset.huntItem;
      const was=C.huntItems(save).includes(id),next=C.toggleHuntItem(save,id),now=C.huntItems(next).includes(id);
      // 원작 사냥 준비(overlay12): 칸에서 빼면 MENU_SE_018_2(0x02115CA0), 칸에 넣으면 MENU_SE_018_1(0x02116040). 웹판은 누르기 한 번이 집기+놓기라 결과음만 낸다
      if(was!==now)globalThis.ChampSound?.play(now?'equipSet':'equipLift');
      save=next;persist();huntMenu(huntPrep?.selected());
      $('#modal-body').querySelector(`[data-hunt-item="${id}"]`)?.focus({preventScroll:true});
      $('#modal').scrollTop=scroll;
    }));
  }
  function huntFee(fee) {
    return fee ? `${fee.toLocaleString('ko-KR')} ฿` : '무료';
  }
  function huntClockLabel(date) {
    return `${date.seasonName} ${date.day}일 ${pad(date.hour)}:${pad(date.minute - date.minute % 10)}`;
  }

  // 맵에 데려갈 디지몬 고르기 (원작 사냥 준비, txt #1823 '맵에 데려갈 디지몬을 선택합니다', #1825, 확인 #638 '이 디지몬을 놓아줄까요?')
  function huntTakeHtml(uid){
    const list=save.digimon.filter(d=>!d.isEgg);
    if(!list.length)return '';
    const chosen=uid!=null&&save.digimon.find(d=>d.uid===uid);
    const options=list.map(d=>{const why=C.takeToHuntReason(save,d);
      return `<option value="${d.uid}"${why?' disabled':''}${chosen&&chosen.uid===d.uid?' selected':''}>${esc(nameOf(d))}${why?` — ${esc(why)}`:''}</option>`;}).join('');
    return `<div class="hunt-take"><label>맵에 데려갈 디지몬 <select data-hunt-take><option value="">데려가지 않음</option>${options}</select></label>
      ${chosen?`<p class="warn">이 디지몬을 놓아줄까요? 출발하면 ${esc(nameOf(chosen))}은(는) 사육장을 떠나 이 사냥터에 풀려납니다. 사냥 중에 다시 잡을 수 있고, 못 잡으면 이곳에 남아 살아갑니다.</p>`:'<p class="hint">디지몬을 1마리 선택해 주십시오. 데려간 맵에 놓아줄 수 있습니다.</p>'}</div>`;
  }
  // 지구본과 목록에서 고른 사냥터는 같은 정보창과 출발 판정을 사용한다.
  function mountHuntGlobe(fields, date, initialSelection) {
    huntPrep?.destroy();
    const info=$('#hunt-globe-info');
    const clockLabel=$('#hunt-prep-clock');
    const buttons=$('#modal-body').querySelectorAll('[data-field]');
    let selected=null, hour=date.hour, season=date.season;
    // 맵에 데려갈 디지몬(원작 txt #1823·#1825, 형규 지정 2026-12-16). 고른 디지몬은 출발할 때 사육장을 떠나 그 사냥터에 풀려난다(core takeToHunt)
    let takeUid=null;
    const reason=(f)=>{
      const can=C.canHuntNow(save);
      return !f?.open ? f?.reason || '지금은 출발할 수 없어요.' : !can.ok ? can.reason : save.bits<f.fee ? '비트가 부족해요.' : '';
    };
    const show=(index)=>{
      selected=index;
      for(const button of buttons)button.setAttribute('aria-pressed',String(Number(button.dataset.field)===index));
      const field=fields[index];
      if(!field){
        const can=C.canHuntNow(save);
        info.innerHTML=`<p>지구본의 표식이나 목록에서 사냥터를 고르세요.</p>${can.ok?'':`<p class="warn">${esc(can.reason)}</p>`}`;
        return;
      }
      const liveField=C.huntFields(save)[index];
      const night=C.huntNightAt(field.id,hour);
      const pool=C.huntPool(field,save.clock,night);
      const groups=[['유년기',pool.babies],['성장기',pool.rookies],['성숙기 이상',pool.strong]]
        .filter(([,names])=>names.length);
      const why=reason(liveField);
      const focused=info.contains(document.activeElement);
      info.innerHTML=`<h3>${esc(field.id)}</h3>
        <dl class="hunt-gate-facts"><div><dt>시간대</dt><dd>${night?'밤':'낮'}</dd></div><div><dt>입장료</dt><dd>${huntFee(field.fee)}</dd></div></dl>
        ${groups.length ? `<dl class="hunt-gate-spawns" aria-label="지금 출현하는 디지몬">${groups.map(([label,names])=>
          `<div><dt>${label}</dt><dd>${names.map(name=>esc(name)+(pool.rare.includes(name)?' <small>(드묾)</small>':'')).join(', ')}</dd></div>`
        ).join('')}</dl>` : '<p>지금 출현하는 디지몬이 없어요.</p>'}
        ${why?`<p class="warn">${esc(why)}</p>`:''}
        ${huntTakeHtml(takeUid)}
        <button type="button" data-globe-go${why?' disabled':''}>이 사냥터로 출발</button>`;
      const pick=info.querySelector('[data-hunt-take]');
      if(pick)pick.onchange=()=>{takeUid=pick.value?Number(pick.value):null;show(index);info.querySelector('[data-hunt-take]')?.focus({preventScroll:true});};
      const go=info.querySelector('[data-globe-go]');
      go.onclick=()=>{if(globe?.selected()===index)globe.confirm();else depart(index);};
      if(focused)(go.disabled?info:go).focus({preventScroll:true});
    };
    const allowed=(i)=>{
      const why=reason(C.huntFields(save)[i]);
      if(why)show(i);
      return !why;
    };
    const depart=(i)=>{
      if(!info.isConnected || !$('#modal').open)return false;
      const field=C.huntFields(save)[i];
      if(reason(field)){show(i);return false;}
      if(!window.HuntTransition)return startHunt(field,takeUid);
      // 원작: 표식에서 흰 육각형이 퍼져 화면을 덮은 뒤 사냥터가 나타난다 (hunt-transition.js). 덮는 동안 조건이 바뀌면 지구본으로 돌아온다
      const box=$('#hunt-globe')?.getBoundingClientRect();
      window.HuntTransition.enter({at:box?.width?{x:box.left+box.width/2,y:box.top+box.height/2}:null,
        loaded:()=>!hunt||hunt.map?.complete!==false,
        onCovered:()=>{
          const live=C.huntFields(save)[i];
          if(info.isConnected&&$('#modal').open&&!reason(live)&&startHunt(live,takeUid))return;
          globe?.cancel?.();
          if(info.isConnected)show(i);
        }});
      return true;
    };
    const globe=window.HuntGlobe?.mount($('#hunt-globe'),{fields,hour,
      onPick:show,
      // 원작 0x02112F08: 입장료를 낼 수 없으면 출발하지 않고 안내(0xA3)만 띄운다
      canGo:allowed,onGo:depart});
    huntPrep={
      selected:()=>selected,
      destroy:()=>globe?.destroy(),
      refresh(nextDate){
        const label=huntClockLabel(nextDate);
        if(clockLabel.textContent!==label)clockLabel.textContent=label;
        if(hour===nextDate.hour && season===nextDate.season)return;
        hour=nextDate.hour;
        season=nextDate.season;
        globe?.setHour(hour);
        show(selected);
      },
    };
    for(const button of buttons)button.onclick=()=>{
      const index=Number(button.dataset.field);
      if(globe)globe.pick(index);
      else show(index);
      info.focus();
    };
    show(null);
    if(initialSelection!=null && fields[initialSelection]?.unlocked){
      if(globe)globe.pick(initialSelection);
      else show(initialSelection);
    }
  }
  // 원본 아이콘을 사용한 준비 화면. 5칸/보유 수량 판정은 기존 엔진을 그대로 호출한다.
  function huntItemsHtml() {
    return window.huntItemLoadoutHtml(C,save,esc);
  }
  // 원작처럼 사냥 전에 플러그인을 장비한다. 칸 수는 랭크에 따라 2·3·4칸 (원본 랭크 표 +20)
  function loadoutHtml() {
    return window.pluginLoadoutHtml(C,save,esc);
  }

  // 화면의 잘라낸 좌표를 ATR의 원본 지도 좌표로 바꾼다. 사육장 카메라/줌은 쓰지 않는다.
  function huntMapPoint(p){return {x:p.x+hunt.view.x,y:p.y+hunt.view.y};}
  // ---- 사냥 카메라: 지도 좌표 ↔ 화면(960×560) ----
  /** 사냥 캔버스가 차지한 칸의 비율에 맞춰 보이는 폭을 정한다(높이 560 기준, 960 이상). 폭이 바뀌어도 보던 가운데는 그대로 (형규 지정 2027-01-02) */
  function fitHuntWidth(){
    const r=globalThis.PixelScale?.rect?.(canvas),now=hunt.vw||960;
    const w=r?.width>0&&r.height>0?Math.max(960,Math.round(560*r.width/r.height)):now;
    if(w!==now){if(hunt.cam)hunt.cam.x-=(w-now)/2/hunt.zoom;hunt.vw=w;}
    const low=w>1200&&r.height<400; // 가로로 든 휴대폰: 디지몬과 글자가 너무 작지 않게 처음 배율과 정보 글자를 키운다
    hunt.hudK=low?Math.min(1.7,1.7*261/r.height):1;
    const zoom=low&&!hunt.lowFit?Math.max(hunt.zoom,Math.min(HUNT_ZOOM.max,1.05*560/r.height)):Math.max(hunt.zoom,huntMinZoom());
    hunt.lowFit=low;
    if(zoom!==hunt.zoom&&hunt.cam){const cx=hunt.cam.x+w/2/hunt.zoom,cy=hunt.cam.y+280/hunt.zoom;hunt.zoom=zoom;hunt.cam.x=cx-w/2/zoom;hunt.cam.y=cy-280/zoom;}
    huntClampCam();
    return w;
  }
  /** 가장 많이 줄여도 지도 밖 빈 곳이 보이지 않는 배율 */
  function huntMinZoom(){return Math.max(HUNT_ZOOM.min,Math.min(HUNT_ZOOM.max,(hunt.vw||960)/(hunt.size?.w||960)));}
  function huntClampCam(){
    if(!hunt?.cam)return;
    const vw=(hunt.vw||960)/hunt.zoom,vh=560/hunt.zoom;
    hunt.cam.x=Math.max(0,Math.min(Math.max(0,hunt.size.w-vw),hunt.cam.x));
    hunt.cam.y=Math.max(0,Math.min(Math.max(0,hunt.size.h-vh),hunt.cam.y));
  }
  function huntCenter(x,y){if(!hunt?.cam)return;hunt.cam.x=x-(hunt.vw||960)/2/hunt.zoom;hunt.cam.y=y-280/hunt.zoom;huntClampCam();}
  function huntToWorld(s){return hunt?.cam?{x:s.x/hunt.zoom+hunt.cam.x,y:s.y/hunt.zoom+hunt.cam.y}:s;}
  function huntGroundClear(p,radius=4){
    return p.x>=AREA.x0&&p.x<=AREA.x1&&p.y>=AREA.y0&&p.y<=AREA.y1&&C.canStandOnHuntTerrain(hunt.terrain,huntMapPoint(p),radius);
  }
  function huntGroundLine(a,b,radius=4){return C.huntTerrainLineClear(hunt.terrain,huntMapPoint(a),huntMapPoint(b),radius);}
  // ---- 사육장 손 커서 (원작 손 배우, tools/extract_hand_cursor.py — 형규 지정 2026-12-25) ----
  // 시퀀스 29 손가락(디지몬을 톡 누름, 0x0210FBE0), 28 편 손(쓰다듬기, 0x02110100), 30 집기(셀 143부터 141·143·141 각 18틱 반복, 0x0210FD1C).
  // 원작은 터치 지점에 그리고, 웹판은 마우스 커서로 보인다(2배 크기, 터치 화면에는 커서가 없음)
  const HAND_CURSOR = {
    open: 'url(assets/ui/cursor_hand_open.png) 16 16, grab',
    point: 'url(assets/ui/cursor_hand_point.png) 16 16, pointer',
    grab: 'url(assets/ui/cursor_hand_grab.png) 16 16, grabbing',
  };
  function handCursor(dt, active, press, carry) {
    if (selectedItem === 'broom') return; // 빗자루 커서는 renderTray가 정한다
    let want = '';
    if (active && selectedItem === null && !hunt) {
      if (carry != null) {
        handGrabTicks += dt * 60;
        const t = (18 + handGrabTicks) % 54;
        want = t >= 18 && t < 36 ? HAND_CURSOR.grab : HAND_CURSOR.open;
      } else {
        handGrabTicks = 0;
        want = press != null && !farmSound.petted ? HAND_CURSOR.point : HAND_CURSOR.open;
      }
    } else handGrabTicks = 0;
    if (want !== handCursorNow) { handCursorNow = want; canvas.style.cursor = want; }
  }
  // ---- 육성 화면 효과음: 쓰다듬기·집기·놓기(원작 상태8·6·7)와 발소리(0x02115710~0x021157F8) ----
  const farmSound={press:null,pressFor:0,petted:false,carry:null,last:new WeakMap(),hungry:new Set()};
  function farmSounds(dt){
    const S=globalThis.ChampSound,active=!titleOpen&&!paused&&!mailOpen&&!dayEnding&&!board.editing&&!battle&&!$('#modal').open;
    const press=active?board.pressingUid?.():null,carry=active?board.carryingUid?.():null;
    // 원작은 문지르기가 이어질 때 상태8로 간다. 웹판은 누른 채 0.15초가 지나도록 집지 않으면 쓰다듬기 시작으로 본다
    if(press!==farmSound.press){farmSound.press=press;farmSound.pressFor=0;farmSound.petted=false;}
    else if(press!=null&&!farmSound.petted&&(farmSound.pressFor+=dt)>=.15&&digi(press)&&!digi(press).isEgg){
      farmSound.petted=true;S?.play('pet');
      save=C.petStart(save,press);persist(); // 원작 상태8 진입: 스트레스 -1 (0x0211CBCC)
    }
    // 착지음은 던지기 물리(board.onLand)에서 땅에 닿을 때마다 낸다
    if(carry!==farmSound.carry){if(carry!=null)S?.play('pickUp');farmSound.carry=carry;}
    handCursor(dt,active,press,carry);
    // 배고픔 알림(원작 0x021188C0): 배가 원본 2칸(종 용량 G분의 2) 이하가 되는 순간 한 번, 다시 그 위로 차면 다시 울릴 수 있다
    for(const d of save.digimon){
      const hungry=!d.isEgg&&d.hunger<=200/Math.max(1,C.getSpecies(d.speciesId).size);
      if(hungry&&!farmSound.hungry.has(d.uid)){farmSound.hungry.add(d.uid);if(active)S?.play('hungry');}
      else if(!hungry)farmSound.hungry.delete(d.uid);
    }
    const H=window.HuntSound,cam=board.cam,zoom=board.zoom||1,vw=board.view.w/zoom,vh=board.view.h/zoom;
    for(const p of view.team){
      // 이전 위치는 화면 개체와 수명을 같이한다. 멈춰 있는 동안에도 일시 정지 전 좌표를 남기지 않는다.
      const was=farmSound.last.get(p);
      if(!was){farmSound.last.set(p,{x:p.x,y:p.y});continue;}
      const dx=p.x-was.x,dy=p.y-was.y;
      was.x=p.x;was.y=p.y;
      if((!dx&&!dy)||!H||!active||p.uid===carry||board.isBouncing?.(p.uid)||spriteFrames.get(p)?.lift>0)continue;
      const d=digi(p.uid);
      if(!d||d.isEgg)continue;
      const moved=Math.hypot(dx,dy);if(!moved||moved>40)continue;
      const o=H.toDs(p.x-(cam.x+vw/2),p.y-(cam.y+vh/2),vw,vh),place=H.footstep(o.dx,o.dy,true);if(!place)continue;
      p.stepDist=(p.stepDist||0)+moved;if(p.stepDist<=H.STEP)continue;
      p.stepDist=0;
      // 발밑 시설 지형(원본 ATR): 해변·온천·동물원 연못·미니 해변의 물 칸이면 물 발소리
      S?.play('footstep',{...place,sound:H.footstepSound(SPRITE_BY_NAME[C.getSpecies(d.speciesId).id],board.terrainAt?.(p)??0)});
    }
  }
  // 사냥 위치 효과음: 화면 중앙에서의 거리로 원작 음량·좌우를 정한다 (web/hunt-sound.js, overlay9_0 0x021214D8)
  // 웹판 화면(960×560 ÷ 확대)을 원작 256×192 화면 비율로 환산해, 확대해도 화면 끝 = 원작 화면 끝이 되게 한다.
  function huntSoundOffset(x,y){
    const cam=hunt?.cam,zoom=hunt?.zoom||1,vw=(hunt?.vw||960)/zoom,vh=560/zoom;
    if(!cam)return {dx:0,dy:0};
    const dx=x-(cam.x+vw/2),dy=y-(cam.y+vh/2);
    return window.HuntSound?.toDs?window.HuntSound.toDs(dx,dy,vw,vh):{dx,dy};
  }
  function huntPlaceSound(name,x,y,pick='area'){
    const S=window.HuntSound,o=huntSoundOffset(x,y),place=S?.[pick]?.(o.dx,o.dy);
    if(S&&!place)return;
    globalThis.ChampSound?.play(name,place||undefined);
  }
  // 야생 발소리: 화면 밖 80px 안에서 움직인 거리가 12px을 넘을 때마다 한 걸음 (원본 0x021116F0~0x021117AC)
  function huntFootstep(w,moved){
    const S=window.HuntSound;if(!S||!moved||w.gone)return;
    const o=huntSoundOffset(w.x,w.y),place=S.footstep(o.dx,o.dy);if(!place)return;
    w.stepDist=(w.stepDist||0)+moved;
    if(w.stepDist<=S.STEP)return;
    w.stepDist=0;
    const bits=C.huntTerrainAt(hunt.terrain,huntMapPoint(w));
    globalThis.ChampSound?.play('footstep',{...place,sound:S.footstepSound(SPRITE_BY_NAME[C.getSpecies(w.id).id],bits)});
  }
  function huntGroundMove(from,to){
    const result=C.moveOnHuntTerrain(hunt.terrain,huntMapPoint(from),huntMapPoint(to));
    return {...result,x:result.x-hunt.view.x,y:result.y-hunt.view.y,
      path:result.path.map(p=>({x:p.x-hunt.view.x,y:p.y-hunt.view.y}))};
  }
  // 로프에 묶여 출구로 도망친 디지몬 (원본 overlay9_0 0x02114568·몸 상태 4): 로프가 풀리고 hunt.away에서 숨어 있다가 다시 나타날 곳에 돌아온다
  function escapeWild(w){
    if (hunt.pull?.w === w) hunt.pull = null;
    const target = hunt.escape ? C.escapeWarpTarget(hunt.escape, Math.random, huntMapPoint(w)) : null;
    Object.assign(w, { bound: 0, anchor: null, escV: null, resist: 0, ropeZone: null, wander: null, wanderRun: false, vx: 0, vy: 0, flee: 0, tumble: 0 });
    hunt.wilds = hunt.wilds.filter(o => o !== w);
    hunt.away.push({ w, left: C.escapeHideSeconds(w.id), x: target ? target.x - hunt.view.x : w.x, y: target ? target.y - hunt.view.y : w.y });
    huntNote(`${C.getSpecies(w.id).name}이(가) 로프를 풀고 도망쳤다!`);
  }
  function tickHuntAway(dt){
    if (!hunt.away?.length) return;
    for (const a of hunt.away) a.left -= dt;
    const back = hunt.away.filter(a => a.left <= 0);
    if (!back.length) return;
    hunt.away = hunt.away.filter(a => a.left > 0);
    for (const a of back) { a.w.x = a.x; a.w.y = a.y; hunt.wilds.push(a.w); }
  }
  // 잡은 횟수 보정(원본 0x0211EEA4): 이 사냥터에서 많이 잡은 종일수록 덜 나온다
  const huntCatchesOf = (field) => save.huntCatches?.[field.id] ?? {};
  function spawnWild(field, chosen) {
    const id = chosen ?? C.pickWild(field, save.clock, Math.random, hunt?.night, huntCatchesOf(field));
    if (!id) return null;
    const spot=C.pickHuntSpawn(hunt.spawnPoints,Math.random);if(!spot)return null;
    const side = Math.random();
    // 원본처럼 출현할 때 개체를 만든다(overlay9_0 0x211DDA0). 체력 = 그 개체의 HP, 잡으면 이 개체가 그대로 온다
    const wild = C.newDigimon(0, id, Math.random, true);
    return {
      id, x:spot.x-hunt.view.x, y:spot.y-hunt.view.y,
      vx: (side < 0.5 ? -1 : 1) * (15 + Math.random() * 20), vy: (Math.random() - 0.5) * 30,
      hp: C.wildHp(wild), max: C.wildHp(wild), personality: wild.personality, wild, flee: 0, flash: 0, turn: 1 + Math.random() * 3,
      // 원본 생성 함수: 배 = ⌊크기 ÷ 5⌋ × 4, 졸음 0
      belly: C.wildBellyStart(id), sleepy: 0, hungerTick: C.WILD_HUNGER_TICK,
    };
  }
  function startHunt(field, takeUid = null) {
    const terrain=C.huntTerrain(field.id);
    if(!terrain){toast('사냥터 지형을 찾을 수 없습니다.');return false;}
    // 지도 전체를 쓴다 (예전에는 화면 크기만큼 잘라 썼다). 지도 좌표 = 사냥 좌표
    const W=terrain.width*terrain.tileSize,H=terrain.height*terrain.tileSize;
    const viewport={x:0,y:0};
    Object.assign(AREA,{x0:24,y0:24,x1:W-24,y1:H-24});
    const spawnPoints=C.huntSpawnPoints(terrain,{x0:AREA.x0+24,y0:AREA.y0+24,x1:AREA.x1-24,y1:AREA.y1-24});
    if(!spawnPoints.length){toast('이 구역에 출현 가능한 바닥이 없습니다. 다시 선택해 주세요.');return false;}
    // 데려갈 디지몬: 출발할 때 사육장에서 빼서 이 사냥터에 풀어 준다(원작 arm9 0x02057F78 → overlay9_0 0x0211DC1C)
    let taken = null;
    if (takeUid != null) {
      const t = C.takeToHunt(save, takeUid);
      if (!t.ok) { toast(t.message); return false; }
      taken = t.taken;
      save = t.save;
    }
    if (typeof board !== 'undefined') board.close?.(); // 케이지 편집 중에 사냥을 나가면 편집을 끝낸다(편집 중에는 사냥 시간도 멈춘다)
    save = { ...save, bits: save.bits - field.fee };
    hunt = { field,night:C.huntNightAt(field.id,C.dateOf(save.clock).hour),terrain,escape:C.huntEscape(field.id),away:[],view:viewport,spawnPoints,health:window.createHpBars?.({hideFullAfter:5000}), pluginHud:window.createHuntPluginHud?.(), plug: C.pluginView(save), items: C.huntItems(save), wilds: [], wires: [], baits: [], traps: [], fx: [], trail: [], drawing: false, tool: 'rope', notes: [], carried: 0,
      size:{w:W,h:H}, zoom:HUNT_ZOOM.start, cam:{x:0,y:0}, pan:null };
    // 첫 화면은 출현 가능한 바닥 아무 곳을 가운데에 둔다
    const first=C.pickHuntSpawn(spawnPoints,Math.random)||{x:W/2,y:H/2};
    huntCenter(first.x,first.y);
    window.resetHuntItemHud($('#hunt-item-hud'));
    hunt.map = huntMapImage(field);
    window.HuntTransition?.preload?.();
    hunt.mapKey = huntMapKey(field);
    // 원작: 사냥을 시작할 때 사냥터·밤낮·계절 칸의 확률로 날씨를 한 번 정한다 (core rollHuntWeather, arm9 0x020C9FBC)
    hunt.weather = C.rollHuntWeather?.(field.id, C.dateOf(save.clock).season, hunt.night, Math.random) ?? null;
    // 원작: 사냥터·밤낮·계절 출현 표의 마릿수(6~12)만큼 놓는다 (arm9 0x020CBA20). 고른 칸은 다시 안 고르고,
    // 3번에 1번은 같은 종이 한 마리 더 나온다(무리, 마릿수 +1). 놓아준 디지몬과 이 사냥터의 특별 출현도 여기서 놓는다
    // (core startHuntSpawns, 원본 0x0211DAE0)
    const roll = huntPractice ? { save, count: 0, released: [], names: [] } : C.startHuntSpawns(save, field, save.clock, Math.random, hunt.night, taken);
    save = roll.save;
    hunt.wildCount = roll.count;
    hunt.released = roll.released;
    hunt.caught = [];
    // 데려간 디지몬은 사냥 동안 메모리 카드 용량을 차지한다(원본 포획 때 카드 목록 용량을 합침, 0x02114F84~)
    if (taken) hunt.carried += C.getSpecies(taken.speciesId).cap;
    for (const d of roll.released) {
      const w = spawnWild(field, d.speciesId);
      if (w) { w.released = d; w.taken = d === taken; w.personality = d.personality; w.hp = w.max = C.wildHp(d); hunt.wilds.push(w); }
    }
    if (taken) log(`${nameOf(taken)}을(를) ${field.id}에 놓아주었습니다.`);
    roll.names.forEach((id, i) => {
      const w = spawnWild(field, id);
      if (!w) return;
      if (roll.special?.at === i) w.special = roll.special.slot;
      hunt.wilds.push(w);
    });
    $('#modal').close();
    document.body.classList.add('hunting');
    setTool('rope');
    log(`${field.id}에서 사냥을 시작했습니다.`);
    render();
    persist();
    return true;
  }
  /** 사냥 시간이 다 됨: 원작처럼 셔터가 닫히고 어두워진 뒤 사육장으로 (hunt-transition.js). '사냥 종료'로 나올 때는 셔터가 없다 */
  function huntTimeUp(reason) {
    if (!hunt || hunt.ending) return;
    hunt.ending = true;
    globalThis.ChampSound?.setLoop?.('draw', false);
    if (!window.HuntTransition) return endHunt(reason);
    closeHuntCard();
    document.body.classList.add('hunt-closing');
    globalThis.ChampSound?.play('huntShutter');
    const shutter = window.HuntTransition.shutter($('.canvas-wrap'), () => endHunt(reason));
    if (hunt) hunt.shutter = shutter;
  }
  function endHunt(reason) {
    if (!hunt) return;
    hunt.shutter?.stop();
    document.body.classList.remove('hunt-closing');
    globalThis.ChampSound?.setHunt?.(null);
    globalThis.ChampSound?.setLoop?.('draw', false);
    closeHuntCard();
    window.resetHuntItemHud($('#hunt-item-hud'));
    log(`${hunt.field.id} 사냥 종료${reason ? ` (${reason})` : ''}`);
    // 사냥을 마칠 때: 잡은 횟수 +1, 특별 출현을 잡았으면 칸 비우기, 놓아준 디지몬을 못 잡았으면 이 사냥터에 자리 잡기 (원본 0x0211C060~)
    save = C.finishHunt(save, hunt.field.id, hunt.caught ?? [], hunt.released ?? null);
    // 이번 사냥에서 새로 잡은 디지몬(놓아줬다 다시 잡은 개체는 빼고)은 사육장으로 돌아와 이름을 짓는다
    for (const c of hunt.caught ?? []) if (c.kind !== 'released' && save.digimon.some((d) => d.uid === c.cardUid && !d.nick)) pendingNames.push(c.cardUid);
    hunt = null;
    $('#hunt-analyzer').hidden = true;
    document.body.classList.remove('hunting');
    if (huntPractice) leaveHuntPractice();
    render();
    persist();
  }
  function huntNote(text) {
    hunt.notes.unshift({ text, until: performance.now() + 3500 });
    hunt.notes = hunt.notes.slice(0, 4);
  }
  function setTool(tool) {
    if (hunt) {
      // 도구를 바꾸기 전 그리던 선은 취소한다. 다음 손 떼기로 와이어가 설치되면 안 된다.
      if (hunt.tool !== tool) { hunt.drawing = false; hunt.trail = []; hunt.pull = null; hunt.pan = null; hunt.lastScreen = null; hunt.rapidShot = null; }
      hunt.tool = tool;
    }
    $('#tool-rope').classList.toggle('active', tool === 'rope');
    $('#tool-wire').classList.toggle('active', tool === 'wire');
    $('#tool-move').classList.toggle('active', tool === 'move');
    $('#tool-gear').classList.toggle('active', tool === 'gear');
    refreshGear();
  }
  // 사냥 장비(샷·고기) 선택값은 내부 select와 원본 아이콘 HUD가 공유한다
  const GEAR = [...C.SHOTS, ...C.BAITS, ...C.GEARS];
  // 장비 목록에서 고른 것이 와이어 종류면 그 장비 (끌어서 설치한다)
  const wireGear = () => (hunt && hunt.tool === 'gear' ? [C.gearOf($('#gear-select').value)].find((x) => x && x.kind === 'wire') : null);
  const wireMode = () => hunt.tool === 'wire' || !!wireGear();
  // 원작: 출발할 때 사냥터의 지구본 위치와 시각(해 방향)으로 밤낮을 한 번 정한다(core huntNightAt)
  const huntIsNight = () => !!hunt?.night;
  // 미끼·라이트·고기에 끌리는지 디지몬마다 판정한다 (원본 확률). 끌리지 않으면 미끼·라이트는 그 미끼를 무시하고,
  // 고기는 1초마다 다시 판정한다
  const isMeatBait = (b) => !b.kind || b.kind === 'bait';
  // 함정에서 디지몬을 풀어 준다 (함정을 옮기거나 포획했을 때)
  function releaseTrap(t) {
    const w = t.heldWild;
    if (w && w.trapped === t) { w.trapped = null; w.stun = 0; w.stunKind = ''; }
    t.heldWild = null; t.held = 0;
  }
  function lureTakes(w, b, dt) {
    if (!b.uid) b.uid = hunt.lureSeq = (hunt.lureSeq || 0) + 1;
    const memo = (w.lureMemo ??= {});
    const m = memo[b.uid];
    // 고기는 배가 차면(종 크기 이상) 그만 먹고 떠난다
    if (m === true) return !(isMeatBait(b) && (w.belly ?? 0) >= C.wildBellyMax(w.id));
    const isMeat = isMeatBait(b);
    if (typeof m === 'number' && (memo[b.uid] = m - dt) > 0) return false;
    const ok = C.attracted(w.id, b.gearId || (b.big ? 'bait2' : 'bait1'), Math.random, C.wildHungry(w.id, w.belly ?? 0));
    // 원본: 고기는 1초(61프레임), 미끼는 부를 때(55~64프레임), 라이트는 25~34프레임마다 다시 판정한다
    memo[b.uid] = ok ? true : isMeat ? 1 : b.kind === 'toy' ? C.decoyPulse() : C.lightPulse();
    return ok;
  }
  // 효과(수면·마비·눈가리기·독)를 디지몬에게 건다. 걸리는지는 그 종의 아이템 내성 등급(원본)으로 정한다
  function applyEffect(w, effect) {
    if (!effect || !C.effectLands(w.id, effect)) return false;
    if (effect === '독') { w.poisonWait = C.POISON_DELAY; w.poisonLeft = 0; return true; }
    // 수면: 바로 재우지 않고 졸음을 최대치의 80%로 맞춘다. 남은 20%가 차면 잠든다 (원본 0x2111DE4)
    if (effect === '수면') { w.sleepy = wildSleepMax(w) * C.SLEEP_DROWSY_RATIO; return true; }
    w.stun = Math.max(w.stun || 0, effect === '눈가리기' ? C.flashSeconds() : C.paralysisSeconds());
    w.scatter = null;
    w.stunKind = effect;
    w.flee = 0;
    return true;
  }
  // 먹기 동작(원본 동작 14번) 한 바퀴 초. 원본은 이 동작이 한 바퀴 돌 때마다 한 입 먹는다(0x2113BB8)
  function eatLoopSeconds(w) { return (w.eatLoop ??= Math.max(0.2, animations.duration(SPRITE_BY_NAME[C.getSpecies(w.id).id], 'eat') || 1)); }
  // 야생 디지몬의 졸음 최대치(초, 원본 종 표 +38 ÷ 10)
  function wildSleepMax(w) { return (w.sleepMax ??= C.wildSleepMax(w.id)); }
  // 자는 동안 무언가에 맞으면 깬다. 졸음은 최대치의 70%까지 내려간다 (원본 0x21138C0 등)
  function wakeFromSleep(w) {
    if (w.stunKind !== '수면') return;
    w.sleepy = Math.min(w.sleepy || 0, wildSleepMax(w) * C.SLEEP_HIT_RATIO);
    w.stun = 0; w.stunKind = '';
  }
  // 로프가 감기면 자던·마비된·감전된·달라붙은·먹던 디지몬도 바로 깨어 잠깐 튀어 오른 뒤 달아난다 (원본 두뇌 상태 6 → 8, core ROPE_STARTLE_*).
  // 함정에 붙잡힌 디지몬만 함정이 놓아줄 때까지 제자리에 있다.
  function freeForRope(w) {
    w.startle = C.ROPE_STARTLE_SECONDS;
    w.spark = false; w.scatter = null; w.stuckWire = null; w.drowsy = false; w.eatTime = 0;
    if (w.trapped && hunt.traps.includes(w.trapped)) return;
    w.stun = 0; w.stunKind = '';
  }
  // 아이템 대미지(HP 최대치의 %, 원본). 0이 되면 기절한다
  function itemHit(w, id) {
    const dmg = C.itemDamage(w.id, id, w.max);
    if (!(dmg > 0)) return false;
    w.hp = Math.max(0, w.hp - dmg);
    w.flash = 0.4;
    if (w.hp <= 0 && !w.ko) faint(w);
    return true;
  }
  // 폭발: 범위 안 디지몬에게 대미지와 효과
  function blast(x, y, g) {
    // 원본 입자 풀의 시퀀스·생성 간격을 재생한다. 피해/효과 판정은 아래에서 한 번만 한다.
    hunt.fx.push(huntEquipmentArt.explosion(x,y,g));
    // 원작: 플래시 폭탄만 039_8(위치와 상관없이 127), 나머지 폭탄·마인은 061_1을 거리 음량으로 (0x02124B1C·0x02124B44·0x02128120)
    if (g.id === 'bomb4') globalThis.ChampSound?.play('flash'); else huntPlaceSound('explosion', x, y);
    const hits = hunt.wilds.filter((w) => !w.gone && Math.hypot(x - w.x, y - (w.y - 15)) < g.range);
    for (const w of hits) {
      wakeFromSleep(w);
      itemHit(w, g.id);
      if (w.ko) continue;
      applyEffect(w, g.effect);
      if (!g.effect) w.stun = Math.max(w.stun || 0, 1.5);
    }
    huntNote(hits.length ? `${g.name} 폭발! ${hits.length}마리에게 명중${g.effect ? ` · ${g.effect}` : ''}` : `${g.name}이(가) 터졌지만 아무도 없었다.`);
  }
  // 체커 묶음: 샷 / 와이어 / 엔트랩(고기·미끼·라이트·캐치·프리즌) / 대미지 트랩(폭탄·마인). 묶는 방법은 웹판 해석
  function checkKind(x) {
    if (C.shotOf(x.id)) return 'shot';
    if (C.baitOf(x.id)) return 'entrap';
    return x.kind === 'wire' ? 'wire' : x.kind === 'bomb' || x.kind === 'mine' ? 'damage' : 'entrap';
  }
  function refreshGear() {
    const sel=$('#gear-select'),keep=sel.value;
    // 출발할 때 정한 순서와 소진한 칸도 유지한다. 마지막 하나를 썼다고 다음 종류로 바꾸지 않는다.
    const equipped=(hunt?.items??C.huntItems(save)).map(id=>GEAR.find(x=>x.id===id)).filter(Boolean);
    const html=equipped.map(x=>`<option value="${x.id}"${C.gearCount(save,x.id)>0?'':' disabled'}>${esc(x.name)}${hunt?.plug?.check.has(checkKind(x))?` ×${C.gearCount(save,x.id)}`:''}</option>`).join('')||'<option value="">가져온 아이템 없음</option>';
    if(sel.innerHTML!==html)sel.innerHTML=html;
    sel.value=equipped.some(x=>x.id===keep)?keep:(equipped.find(x=>C.gearCount(save,x.id)>0)?.id||'');
    window.renderHuntItemHud($('#hunt-item-hud'),window.huntItemHudHtml(C,save,hunt,sel.value,esc));
  }
  function selectHuntGear(id) {
    if(!hunt||!hunt.items.includes(id)||C.gearCount(save,id)<=0)return false;
    const sel=$('#gear-select');
    if(sel.value!==id){
      // 와이어/로프를 그리는 중 장비를 바꾸면 이전 선이 설치되지 않게 취소한다.
      hunt.drawing=false;hunt.trail=[];hunt.pull=null;hunt.pan=null;hunt.lastScreen=null;hunt.rapidShot=null;
    }
    sel.value=id;setTool('gear');return true;
  }
  // 장비 사용: 샷은 맞은 디지몬을 멈추고, 고기는 기존 엔진 확률대로 근처 개체를 끌어들인다
  function useGearAt(p) {
    const id = $('#gear-select').value, shot = C.shotOf(id), bait = C.baitOf(id), gear = C.gearOf(id);
    if (!shot && !bait && !gear) return huntNote('쓸 장비가 없습니다. 상점에서 사세요.');
    if (!(hunt.items ?? C.huntItems(save)).includes(id)) return huntNote('장비해 오지 않은 아이템입니다.');
    if (gear && gear.nightOnly && !huntIsNight()) return huntNote(`${gear.name}는 밤에만 쓸 수 있습니다.`);
    // 바닥에 놓는 장비는 차단된 칸에 설치하거나 재고를 소비하지 않는다. 샷/투척 폭탄의 범위 판정은 유지한다.
    if((bait||(gear&&gear.kind!=='bomb'))&&!huntGroundClear(p))return huntNote('이곳에는 장비를 놓을 수 없습니다.');
    // 원본: 고기·마인은 동시에 10개까지
    if ((bait || gear?.kind === 'bait') && hunt.baits.filter((b) => b.amount !== undefined).length >= C.MEAT_MAX) return huntNote('고기를 더 놓을 수 없습니다.');
    if (gear?.kind === 'mine' && hunt.traps.filter((t) => t.g.kind === 'mine').length >= C.MINE_MAX) return huntNote('마인을 더 놓을 수 없습니다.');
    const now = performance.now() / 1000;
    if (shot && now + 1e-6 < (hunt.shotReady || 0)) return;
    const next = C.useGear(save, id);
    if (!next) return huntNote('남은 수량이 없습니다.');
    save = next;
    refreshGear();
    if (bait) {
      // 원본: 고기는 다 먹힐 때까지 남는다(큰 고기 32, 일반 16)
      hunt.baits.push({ x: p.x, y: p.y, range: bait.range, left: Infinity, big: bait.id === 'bait2', amount: bait.id === 'bait2' ? C.MEAT_AMOUNT.big : C.MEAT_AMOUNT.normal });
      return huntNote(`${bait.name}를 놓았다. 냄새에 디지몬이 모여든다.`);
    }
    if (gear) {
      if (gear.kind === 'bomb') {
        // 원본: 놓고 약 4초 뒤 터진다
        hunt.traps.push({ x: p.x, y: p.y, g: gear, left: 1e9, held: 0, fuse: C.BOMB_FUSE });
        return huntNote(`${gear.name}을(를) 놓았다. 곧 터진다!`);
      }
      if (gear.kind === 'trap') {
        // 원본: 함정은 종류마다 하나. 다시 쓰면 새 자리로 옮기고, 붙잡던 디지몬은 풀린다
        const old = hunt.traps.find((t) => t.g.id === gear.id);
        if (old) { releaseTrap(old); old.left = 0; }
        hunt.traps.push({ x: p.x, y: p.y, g: gear, left: Infinity, held: 0 });
        return huntNote(`${gear.name}을(를) ${old ? '옮겨 ' : ''}설치했다.`);
      }
      if (gear.kind === 'mine') {
        hunt.traps.push({ x: p.x, y: p.y, g: gear, left: Infinity, held: 0 });
        return huntNote(`${gear.name}을(를) 설치했다.`);
      }
      // 특수 고기·미끼 장난감·라이트: 디지몬을 끌어들인다. 원본: 미끼와 라이트는 하나만 놓이고 다시 쓰면 옮긴다
      if (gear.kind === 'toy' || gear.kind === 'light') hunt.baits = hunt.baits.filter((b) => b.kind !== gear.kind);
      hunt.baits.push({ x: p.x, y: p.y, range: gear.range, left: gear.kind === 'bait' ? Infinity : gear.seconds, gearId:gear.id, kind: gear.kind, effect: gear.effect, name: gear.name,
        amount: gear.kind === 'bait' ? C.MEAT_AMOUNT.normal : undefined,
        // 미끼는 3초 서 있다가 보이는 화면 안 아무 곳 쪽으로 걸어간다
        idle: gear.kind === 'toy' ? C.DECOY_IDLE : 0, vx: 0, vy: 0 });
      return huntNote(`${gear.name}을(를) 놓았다.`);
    }
    hunt.shotReady = now + C.shotCooldown(shot);
    globalThis.ChampSound?.play(shot.spread ? 'spread' : 'shot');
    // 원본: 산탄은 누른 곳 ±16px 안에 7발이 떨어지고 발마다 따로 맞는다. 보통 샷은 한 발
    const points = shot.spread ? Array.from({ length: C.SHOT_PELLETS }, () => ({ x: p.x + Math.floor(Math.random() * 32) - C.SHOT_JITTER, y: p.y + Math.floor(Math.random() * 32) - C.SHOT_JITTER })) : [p];
    const pellets = [];
    for (const pt of points) {
      // 원본 그림: 탄마다 그 자리에 탄 시트 0번 불꽃, 맞으면 같은 자리에 명중 파편(맞은 디지몬이 크면 큰 쪽)
      hunt.fx.push(huntEquipmentArt.shotSpark(pt.x, pt.y, shot));
      const w = hunt.wilds.filter((x) => !x.gone && wildSpriteHit(x, pt)).sort((a, b) => Math.hypot(pt.x - a.x, pt.y - a.y) - Math.hypot(pt.x - b.x, pt.y - b.y))[0];
      if (w) {
        pellets.push(w);
        const box = spriteVisualBounds(spriteOf(w.id, false), wildSpritePose(w));
        hunt.fx.push(huntEquipmentArt.shotHit(pt.x, pt.y, box.width * box.height));
      }
    }
    const hits = [...new Set(pellets)];
    if (!hits.length) return huntNote('빗나갔다!');
    let landed = 0;
    for (const w of pellets) {
      // 원본: 샷은 HP를 깎지 않고 멈추게만 한다. 멈춤은 쌓이며 15초까지. 효과 없는 샷은 풀린 뒤 근처로 달아난다
      wakeFromSleep(w);
      w.stun = Math.min(C.SHOT_STOP_MAX, (w.stun > 0 && !w.stunKind ? w.stun : 0) + C.shotStun(shot, w.id));
      w.stunKind = '';
      w.flee = 0;
      w.scatter = shot.effect ? null : { x: w.x + (Math.random() * 2 - 1) * C.SHOT_SCATTER, y: w.y + (Math.random() * 2 - 1) * C.SHOT_SCATTER };
      if (applyEffect(w, shot.effect)) landed += 1;
      w.flash = 0.4;
    }
    huntNote(`${shot.name} 명중${pellets.length > 1 ? ` ×${pellets.length}` : ''}! ${hits.map((w) => C.getSpecies(w.id).name).join(', ')}${shot.effect ? (landed ? ` ${shot.effect}` : ` (${shot.effect}에 걸리지 않았다)`) : ' 멈춤'}`);
  }

  // 선분 교차 (와이어 충돌)
  function crosses(a, b, c, d) {
    const o = (p, q, r) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
    return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b);
  }
  function inside(pt, poly) {
    let hit = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i], b = poly[j];
      if (a.y > pt.y !== b.y > pt.y && pt.x < ((b.x - a.x) * (pt.y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
    }
    return hit;
  }

  function huntTick(dt) {
    if (!hunt || hunt.ending) return;
    const now = performance.now();
    for (const w of hunt.wilds) {
      if (w.gone) continue;
      // 이번 틱의 실제 변위. 로프·와이어로 이동하지 못하면 걷기를 재생하지 않는다.
      w.movedX = 0; w.movedY = 0;
      w.eating = false;
      w.drowsyProgress = 0;
      const oldX = w.x, oldY = w.y;
      w.flash = Math.max(0, w.flash - dt);
      if (w.script) continue; // 사냥 연습이 직접 옮기는 동안 (tutorial-practice.js)
      // 넘어지며 밀려나기 (원본 상태 10 갱신 0x2114D74): 60프레임 기준으로 속도만큼 옮기고 매 프레임 절반
      if (w.knock) {
        w.knockAcc = (w.knockAcc ?? 0) + dt;
        while (w.knock && w.knockAcc >= 1 / 60) {
          w.knockAcc -= 1 / 60;
          const to = { x: w.x + w.knock.vx, y: w.y + w.knock.vy }, m = hunt.terrain ? huntGroundMove(w, to) : to;
          if (Math.hypot(m.x - (w.x + w.knock.vx), m.y - (w.y + w.knock.vy)) < 0.01) { w.x = m.x; w.y = m.y; } // 갈 수 있는 땅일 때만 (0x207BD60)
          w.knock.vx /= 2; w.knock.vy /= 2;
          if (Math.hypot(w.knock.vx, w.knock.vy) < 1 / 4096) w.knock = null;
        }
      }
      if (w.ko) {
        // 기절(원본 두뇌 상태 11): 5초(형규 지정 2027-01-02) 뒤 회복을 시작해 체력이 50%가 되면 깨어나 평소처럼 돌아다닌다(0x021153B8, 기다림은 원작 플레이 확인).
        // 깨어난 뒤에도 80%까지는 회복이 이어진다(0x0210FD3C). core FAINT_RECOVER_DELAY·WILD_WAKE_RATIO 참고
        w.koTime = (w.koTime || 0) + dt;
        if (w.koTime >= C.FAINT_RECOVER_DELAY) {
          w.hp = C.wildRegen(w.id, w.hp, w.max, dt);
          if (w.hp >= w.max * C.WILD_WAKE_RATIO - 1e-9) {
            w.ko = false;
            w.koTime = 0;
            w.recovering = true;
            huntNote(`${C.getSpecies(w.id).name}이(가) 정신을 차렸다!`);
          }
        }
        continue;
      }
      if (w.recovering) {
        w.hp = C.wildRegen(w.id, w.hp, w.max, dt);
        if (w.hp >= w.max * C.WILD_RUN_RATIO - 1e-9) w.recovering = false;
      }
      if (w.bound > 0) {
        // 로프에 묶이면 로프 끝(테이머가 쥔 곳) 반대쪽으로 끌고 도망친다. 원작 로프 표대로 거리에 따라 게이지·체력이 준다
        const a = w.anchor || { x: w.x, y: w.y - ROPE_BODY_Y + 1 };
        // 로프를 놓아 넘어진 동안(원본 상태 10)은 도망치지 않는다
        if (w.tumble > 0) { w.tumble = Math.max(0, w.tumble - dt); if (hunt.pull?.w === w) w.tumble = 0; }
        // 원본: 도주 속도는 종 속도 배율·성격으로 정해지고(성격이 맞으면 ×1.43·×2.0), 로프를 쥐고 있는 동안은 절반이며, 매 프레임 1/80 확률로 0.5~1.5초 버틴다(C.boundRunSpeed·C.ropeResistRoll)
        const holding = hunt.pull?.w === w;
        if (w.startle > 0) w.startle = Math.max(0, w.startle - dt);
        // 사격·폭탄으로 멈춘 동안은 달아나지 못하지만, 시간이 지나면 다시 달아난다 (함정은 붙잡고 있는 동안 계속)
        else if (w.stun > 0 && !(w.trapped && hunt.traps.includes(w.trapped))) { w.stun = Math.max(0, w.stun - dt); if (!w.stun) w.stunKind = ''; }
        if (w.resist > 0) w.resist = Math.max(0, w.resist - dt);
        else if (holding) w.resist = C.ropeResistRoll(Math.random, dt);
        if (!(w.stun > 0) && !(w.tumble > 0) && !(w.startle > 0)) {
          const runSpeed = C.boundRunSpeed(w.id, holding, w.personality);
          // 원본: 달아날 방향은 로프와 상관없이 사냥터 도주 지도(.esc) 발밑 칸의 방향을 따른다(C.steerEscape).
          // 시작 방향은 원본처럼 직전에 움직이던 방향(+0x60, 멈춰 있었으면 마지막으로 움직인 방향, 움직인 적 없으면 0 → 칸 방향 그대로)
          if (!w.escV) w.escV = w.lastDir ? { ...w.lastDir } : { x: 0, y: 0 };
          if (hunt.escape) w.escV = C.steerEscape(hunt.escape, huntMapPoint(w), w.escV, dt);
          else if (!w.escV.x && !w.escV.y) { const dx = w.x - a.x, dy = w.y - ROPE_BODY_Y - a.y, len = Math.hypot(dx, dy) || 1; w.escV = { x: dx / len, y: dy / len }; }
          const move = huntGroundMove(w, { x: w.x + w.escV.x * runSpeed * dt, y: w.y + w.escV.y * runSpeed * dt });
          w.x = move.x; w.y = move.y;
        }
        const dist = Math.hypot(w.x - a.x, w.y - ROPE_BODY_Y - a.y);
        // 원본(overlay0 로프 객체 상태 11~13, 0x02119128·0x02119310·0x0211949C): 터치펜을 누르고 있을 때만 거리 판정(0x021184C8 —
        // 게이지·체력·끌어오기·끊김)을 돌린다. 펜을 떼면 로프 객체가 끝나고 디지몬에 메시지 0x12(넘어짐, ropeReleased)를 보낸다 →
        // 게이지·체력이 그대로이고 끌려오지도 끊기지도 않는다. (2026-12-03 모바일 제보 '감기만 했는데 저절로 끌려옴'의 원인이 이것과 다르게 짠 웹판 판정이었다)
        const r = holding ? C.ropeTick(save, w.id, { gauge: w.bound, hp: w.hp, max: w.max, resisting: w.resist > 0 }, dist, dt) : { gauge: w.bound, hp: w.hp, zone: 'slack' };
        w.bound = r.gauge; w.hp = r.hp; w.ropeZone = r.zone;
        if (r.drag && dist > 1) {
          // 80px 넘게 당기면 디지몬이 로프 끝(펜 끝) 쪽으로 끌려온다(버티는 중이면 끌려오지 않는다)
          const step = Math.min(dist - C.ROPE_PULL_DISTANCE + 1, C.ROPE_DRAG_SPEED * dt);
          const move = huntGroundMove(w, { x: w.x + ((a.x - w.x) / dist) * step, y: w.y + ((a.y + ROPE_BODY_Y - w.y) / dist) * step });
          w.x = move.x; w.y = move.y;
          // 원본: 끌려가는 동안(이동 방식 2)은 움직임 방향(+0x60)이 끌려가는 쪽이 되고, 다시 달아날 때 거기서부터 도주 지도 방향으로 섞인다
          w.escV = { x: (a.x - w.x) / dist, y: (a.y + ROPE_BODY_Y - w.y) / dist };
        }
        w.movedX = w.x - oldX; w.movedY = w.y - oldY;
        if (w.movedX) w.vx = w.movedX; // 그림 방향
        // 원본: 출구 칸(지도 가장자리·동굴 입구 등)에 닿으면 로프가 풀리고 사라졌다가, 세대에 따라 3~53초 뒤 다른 곳에서 나타난다
        if (hunt.escape ? C.isEscapeExit(hunt.escape, huntMapPoint(w)) : (w.x <= AREA.x0 || w.x >= AREA.x1 || w.y <= AREA.y0 + 20 || w.y >= AREA.y1)) {
          escapeWild(w);
          continue;
        }
        if (w.hp <= 0) { knockWild(w); faint(w); continue; } // 묶인 채 체력 0도 넘어짐(상태 10)을 거친다 (0x2114424)
        if (w.bound <= 0) {
          // 원작 도움말: 끊어져도 몇 번이고 다시 쓸 수 있다. 끊기면 넘어지며 밀려난다(메시지 0x14 → 상태 10)
          knockWild(w);
          globalThis.ChampSound?.play('snap');
          w.bound = 0;
          if (hunt.pull?.w === w) hunt.pull = null;
          w.flee = 3;
          w.vx = (w.x - AREA.x0 < AREA.x1 - w.x ? -1 : 1) * 95;
          w.vy = (Math.random() - 0.5) * 40;
          huntNote(r.zone === 'snap' ? `너무 멀리 당겨 로프가 끊어졌다! ${C.getSpecies(w.id).name}이(가) 달아난다` : `로프가 버티지 못하고 끊어졌다! ${C.getSpecies(w.id).name}이(가) 달아난다`);
        }
        continue;
      }
      if (w.poisonWait > 0) {
        // 독 고기를 먹고 4초 뒤 독이 돌기 시작한다 (원본)
        w.poisonWait -= dt;
        if (w.poisonWait <= 0) { w.poisonWait = 0; w.poisonLeft = C.poisonSeconds(); w.poisonTick = C.POISON_TICK; }
      }
      if (w.poisonLeft > 0) {
        // 독: 3초마다 HP 최대치의 3% (원본). 0이 되면 기절한다
        w.poisonLeft -= dt;
        w.poisonTick -= dt;
        if (w.poisonTick <= 0) {
          w.poisonTick += C.POISON_TICK;
          w.hp = Math.max(0, w.hp - (w.max * C.POISON_TICK_PERCENT) / 100);
          w.flash = 0.3;
          if (w.hp <= 0) { faint(w); continue; }
        }
      }
      if (w.paraWait > 0) {
        // 마비 고기: 먹고 2초 뒤 마비 (원본)
        w.paraWait -= dt;
        if (w.paraWait <= 0) { w.paraWait = 0; w.stun = Math.max(w.stun || 0, C.paralysisSeconds()); w.stunKind = '마비'; w.flee = 0; }
      }
      w.wireCd = Math.max(0, (w.wireCd || 0) - dt);
      // 6초마다 배 −1, 독이 아니면 HP 최대치의 5% 회복 (원본 0x2110AFC)
      if (!w.ko && (w.hungerTick = (w.hungerTick ?? C.WILD_HUNGER_TICK) - dt) <= 0) {
        w.hungerTick += C.WILD_HUNGER_TICK;
        w.belly = Math.max(0, (w.belly ?? 0) - 1);
        if (!(w.poisonLeft > 0)) w.hp = Math.min(w.max, w.hp + (w.max * C.WILD_HP_REGEN_PERCENT) / 100);
      }
      if (w.trapped) {
        // 함정에 걸린 디지몬은 포획하거나 함정을 옮길 때까지 빠져나가지 못한다 (원본)
        if (hunt.traps.includes(w.trapped)) { w.stun = Math.max(w.stun || 0, 0.1); w.stunKind = '포획'; continue; }
        w.trapped = null; w.stun = 0; w.stunKind = '';
      }
      if (w.stuckWire) {
        // 마그넷 와이어: 그 와이어가 없어질 때까지 붙어 있다 (원본 상태 13)
        if (hunt.wires.includes(w.stuckWire)) continue;
        w.stuckWire = null; w.stun = 0; w.stunKind = '';
      }
      if (w.stun > 0) {
        // 샷·폭탄·함정에 걸려 멈춘 동안은 움직이지 않는다
        w.stun -= dt;
        if (w.stun <= 0 && w.stunKind === '수면') {
          // 잠은 10 + rand(20)초 뒤 졸음 0으로 깬다 (원본 0x2113AD4)
          w.sleepy = 0; w.stunKind = '';
        } else if (w.stun <= 0 && w.spark) {
          // 스파크 감전 0.5초 뒤 마비 (원본 상태 14 → 17)
          w.spark = false; w.stun = C.paralysisSeconds(); w.stunKind = '마비';
        } else if (w.stun <= 0 && w.scatter) {
          // 효과 없는 샷에서 풀리면 근처 아무 곳으로 달아난다 (원본)
          const dx = w.scatter.x - w.x, dy = w.scatter.y - w.y, d = Math.hypot(dx, dy) || 1;
          w.vx = (dx / d) * 95; w.vy = (dy / d) * 95; w.flee = d / 95; w.scatter = null;
        }
        continue;
      }
      if (w.feast) { w.eating = true; continue; } // 사냥 연습: 고기를 먹으며 기다린다
      if (w.still) continue; // 사냥 연습: 제자리에 선다
      // 졸음: 깨어 있는 동안 1초에 1씩 오르고(배가 가득이면 2씩), 최대치에 닿으면 그 자리에서 잠든다 (원본 상태 1·2 → 4)
      if (!w.recovering) {
        w.sleepy = (w.sleepy || 0) + dt * ((w.belly ?? 0) >= C.wildBellyMax(w.id) ? 2 : 1);
        if (!(w.flee > 0) && w.sleepy >= wildSleepMax(w)) { // 로프를 끊고 달아나는 동안에는 잠들지 않는다
          w.stun = C.wildSleepSeconds(); w.stunKind = '수면'; w.flee = 0; w.vx = 0; w.vy = 0; w.scatter = null;
          continue;
        }
      }
      const sleepyRatio = !w.recovering ? w.sleepy / wildSleepMax(w) : 0;
      // 원본 졸림 표시: 80% 이상에서 켜고 50% 이하에서 끈다(hunt.ts SLEEP_DROWSY_OFF_RATIO)
      if (w.recovering || sleepyRatio <= C.SLEEP_DROWSY_OFF_RATIO) w.drowsy = false;
      else if (sleepyRatio >= C.SLEEP_DROWSY_RATIO) w.drowsy = true;
      const drowsiness = w.drowsy ? 1 : 0;
      // 마인은 밟으면 터지고, 함정은 밟은 디지몬을 붙잡는다
      // 원본: 마인·함정 그림 첫 셀 크기의 절반 상자 안에 들어오면 발동
      const trap = hunt.traps.find((t) => t.g.kind !== 'bomb' && C.inBox(w.x - t.x, w.y - t.y, (t.g.kind === 'mine' ? C.MINE_BOX : C.TRAP_BOX)[t.g.id] || [16, 12]) && huntGroundLine(w,t));
      if (trap && trap.g.kind === 'mine') {
        trap.left = 0;
        blast(trap.x, trap.y, trap.g);
        continue;
      }
      if (trap && trap.heldWild && trap.heldWild !== w) {
        // 다른 디지몬을 붙잡은 함정은 벽처럼 지나가지 못한다 (원본 0x2112510)
        w.vx = -w.vx; w.vy = -w.vy; w.x -= Math.sign(w.x - trap.x || 1) * -2; w.turn = Math.min(w.turn, 0.3); w.wander = null;
      }
      if (trap && trap.g.kind === 'trap' && !trap.heldWild) {
        trap.held = 1; trap.heldWild = w; w.trapped = trap;
        // 원본 여러 층의 포획 그림은 heldWild를 따라 시작하고 붙잡고 있는 동안 유지한다.
        w.stun = 0.1;
        w.stunKind = '포획';
        w.flee = 0;
        huntNote(`${C.getSpecies(w.id).name}이(가) ${trap.g.name}에 걸렸다! 로프로 감으세요.`);
        continue;
      }
      if (w.runAway > 0) w.runAway -= dt;
      const lure = !(w.flee > 0) && hunt.baits.find((b) => Math.hypot(b.x - w.x, b.y - w.y) < b.range && lureTakes(w, b, dt));
      if (lure) {
        // 고기 냄새를 따라간다. 다 오면 그 자리에 머문다
        const dist = Math.hypot(lure.x - w.x, lure.y - w.y);
        w.vx = dist > 14 ? ((lure.x - w.x) / dist) * 45 : 0;
        w.vy = dist > 14 ? ((lure.y - w.y) / dist) * 45 : 0;
        w.turn = 1; w.wander = null; w.wanderRun = false;
        // 고기에 닿으면 먹는다: 먹기 동작이 한 바퀴 돌 때마다 세대별 한 입(원본). 독·마비 고기는 한 입마다 효과 판정
        if (dist <= 14 && lure.amount !== undefined && huntGroundLine(w,lure)) {
          w.eating = true;
          w.eatTime = (w.eatTime || 0) + dt;
          const loop = eatLoopSeconds(w);
          if (w.eatTime >= loop) {
            w.eatTime -= loop;
            const bite = Math.min(lure.amount, C.meatBite(w.id));
            lure.amount -= bite;
            w.belly = (w.belly ?? 0) + bite;
            if (lure.amount <= 0) lure.left = 0;
            if (lure.effect === '독' && !(w.poisonWait > 0) && !(w.poisonLeft > 0) && applyEffect(w, '독')) huntNote(`${C.getSpecies(w.id).name}이(가) ${lure.name}를 먹었다! 독`);
            if (lure.effect === '마비' && !(w.paraWait > 0) && w.stunKind !== '마비' && C.itemResist(w.id, 'paralysis') < 3) {
              w.paraWait = C.PARALYSIS_MEAT_DELAY;
              huntNote(`${C.getSpecies(w.id).name}이(가) ${lure.name}를 먹었다! 곧 마비된다`);
            }
          }
        } else w.eatTime = 0;
      } else if (w.flee > 0) {
        w.flee -= dt;
      } else {
        // 평소 돌아다니기 (원본 두뇌 1·2·3, C.wildWanderStarts·C.planWildWander): 서 있다가 1/50프레임 확률로 목표를 정하고
        // 기본 속도로 걷거나(4/5) 2배로 달린다(1/5, 졸리면 걷기). 목표 5px 안이면 다시 선다
        const plan = w.wander;
        if (plan) {
          let tx = plan.x, ty = plan.y, done = false;
          if (plan.follow) {
            plan.left -= dt;
            const o = plan.follow;
            if (plan.left <= 0 || o.gone || o.ko || !hunt.wilds.includes(o)) done = true;
            else { tx = o.x; ty = o.y; }
          }
          const dx = tx - w.x, dy = ty - w.y, d = Math.hypot(dx, dy);
          if (!plan.follow && d < 5) done = true;
          if (done) { w.wander = null; w.wanderRun = false; w.vx = 0; w.vy = 0; }
          else {
            const run = plan.run && !(w.drowsyProgress > 0);
            const v = Math.min(C.wildBaseSpeed(w.id, w.personality) * (run ? 2 : 1), d / Math.max(dt, 1e-3));
            const k = plan.follow && d < 16 ? 0 : v / (d || 1);
            w.vx = dx * k; w.vy = dy * k; w.wanderRun = run;
          }
        } else {
          w.vx = 0; w.vy = 0; w.wanderRun = false;
          if (C.wildWanderStarts(Math.random, dt)) w.wander = C.planWildWander(Math.random, w, hunt.wilds.filter(o => o !== w && !o.gone && !o.ko && !(o.bound > 0)));
        }
      }
      // 졸린 동안 걷기는 1/3 속도(원본 0x2111568). 달리기·도주·회복·먹이 접근은 그대로.
      w.drowsyProgress = lure || w.flee>0 || w.recovering || w.runAway>0 ? 0 : drowsiness;
      w.drowsyAge = w.drowsyProgress ? (w.drowsyAge ?? 0)+dt : 0;
      const stride = w.drowsyProgress > 0 && !w.wanderRun ? 1 / C.DROWSY_WALK_DIVISOR : 1;
      const target={x:w.x+w.vx*dt*stride,y:w.y+w.vy*dt*stride},edgeX=!(w.flee>0)&&((target.x<AREA.x0&&target.x<w.x)||(target.x>AREA.x1&&target.x>w.x)),edgeY=!(w.flee>0)&&((target.y<AREA.y0+20&&target.y<w.y)||(target.y>AREA.y1&&target.y>w.y)); // 바깥쪽으로 나갈 때만(가장자리에 다시 나타난 디지몬은 안으로 들어온다)
      // 화면 경계 보정도 지형 검사 전에 수행해, 나중에 좌표를 잘라 벽 안으로 넣지 않는다.
      if(!(w.flee>0)){target.x=Math.min(AREA.x1,Math.max(AREA.x0,target.x));target.y=Math.min(AREA.y1,Math.max(AREA.y0+20,target.y));}
      const next = huntGroundMove(w,target);
      const wire = hunt.wires.find(l=>next.path.some((p,i)=>i>0&&crosses(next.path[i-1],p,l.a,l.b)));
      if (wire) {
        w.vx = -w.vx;
        w.vy = -w.vy;
        if (wire.g && !w.wireCd) {
          wakeFromSleep(w);
          // 마그넷은 달라붙고, 스파크는 전격 대미지
          // 원본: 마그넷은 내성 등급 1·2면 와이어가 없어질 때까지 달라붙고(3은 튕김),
          // 스파크는 HP 최대치의 %만큼 전격 후 0.5초 감전 → 마비
          w.wireCd = C.WIRE_COOLDOWN;
          if (wire.g.sticky && C.magnetSticks(w.id)) { w.stuckWire = wire; w.stun = 0.1; w.stunKind = '달라붙음'; w.flee = 0; w.vx = 0; w.vy = 0; }
          else if (wire.g.power && itemHit(w, wire.g.id)) { hunt.fx.push(huntEquipmentArt.sparkShock(w.x, w.y)); if (w.ko) continue; w.stun = C.SPARK_SHOCK; w.stunKind = '감전'; w.spark = true; w.scatter = null; }
        }
        continue;
      }
      if(next.blockedX||edgeX)w.vx=-w.vx;
      if(next.blockedY||edgeY)w.vy=-w.vy;
      if(next.blockedX||next.blockedY)w.turn=Math.min(w.turn,0.3);
      if(next.blockedX||next.blockedY||edgeX||edgeY){w.wander=null;w.wanderRun=false;} // 벽·지도 끝에 막히면 걷기를 끝내고 선다
      { const mx = next.x - w.x, my = next.y - w.y, ml = Math.hypot(mx, my); if (ml > 1e-6) w.lastDir = { x: mx / ml, y: my / ml }; } // 원본 +0x60: 묶였을 때 달아나기 시작하는 방향
      w.x = next.x;
      w.y = next.y;
      // 도망치다 사냥 지도 끝(바깥)에 닿으면 놓친다. 테이머가 보고 있는 화면 밖으로 나가는 것은 상관없다
      const out = w.x < AREA.x0 || w.x > AREA.x1 || w.y < AREA.y0 + 20 || w.y > AREA.y1;
      if (out && w.flee > 0) {
        w.gone = true;
        huntNote(`${C.getSpecies(w.id).name}이(가) 도망쳤다!`);
      }
      w.movedX = w.x - oldX;
      w.movedY = w.y - oldY;
      huntFootstep(w, Math.hypot(w.movedX, w.movedY));
    }
    for (const b of hunt.baits) {
      b.left -= dt;
      if (b.kind === 'toy' && b.idle > 0 && (b.idle -= dt) <= 0) {
        // 원본: 3초 뒤 지금 보이는 화면 안 아무 곳 쪽으로 걷기 시작한다
        const vw = (hunt.vw||960) / hunt.zoom, vh = 560 / hunt.zoom, cam = hunt.cam || { x: AREA.x0, y: AREA.y0 };
        const tx = cam.x + Math.random() * vw, ty = cam.y + Math.random() * vh, d = Math.hypot(tx - b.x, ty - b.y) || 1;
        b.vx = ((tx - b.x) / d) * C.DECOY_SPEED; b.vy = ((ty - b.y) / d) * C.DECOY_SPEED;
      }
      if (b.vx || b.vy) {
        // 원본: 지형이나 끝에 막히거나 마인을 밟으면(마인은 터진다) 사라진다
        const x=b.x+b.vx*dt,y=b.y+b.vy*dt,target={x:Math.min(AREA.x1-20,Math.max(AREA.x0+20,x)),y:Math.min(AREA.y1-10,Math.max(AREA.y0+40,y))};
        const move=huntGroundMove(b,target);
        b.x=move.x;b.y=move.y;
        if(move.blockedX||move.blockedY||target.x!==x||target.y!==y){b.left=0;huntNote(`${b.name}이(가) 막혀 사라졌다.`);}
        const mine=hunt.traps.find((t)=>t.g.kind==='mine'&&C.inBox(b.x-t.x,b.y-t.y,C.MINE_BOX[t.g.id]||[16,12]));
        if(mine){mine.left=0;blast(mine.x,mine.y,mine.g);b.left=0;}
      }
      // 판정에서는 즉시 제거하되 원본 미끼 소멸 동작과 가속 점멸은 끝까지 그린다.
      if(b.kind==='toy'&&b.left<=0)hunt.fx.push(huntEquipmentArt.retirement(b));
    }
    for (const t of hunt.traps) {
      t.left -= dt;
      // 붙잡은 디지몬을 포획하면 함정도 거둔다 (원본 0x21155C0 → 0x212906C)
      if (t.heldWild?.gone) { t.heldWild = null; t.left = 0; }
      if (t.fuse > 0 && (t.fuse -= dt) <= 0) { t.left = 0; blast(t.x, t.y, t.g); }
    }
    hunt.traps = hunt.traps.filter((t) => t.left > 0);
    hunt.baits = hunt.baits.filter((b) => b.left > 0);
    for (const f of hunt.fx) f.left -= dt;
    hunt.fx = hunt.fx.filter((f) => f.left > 0);
    hunt.wilds = hunt.wilds.filter((w) => !w.gone || now < 0);
    tickHuntAway(dt);
    if (huntPractice) { huntPractice.director?.tick(dt); return; } // 연습: 새로 나타나지 않고 시간도 끝나지 않는다
    // 야생은 사냥을 시작할 때 놓은 수가 전부다. 잡으면 그만큼 준다 (원본에서 야생을 만드는 곳은 시작 함수 0x211D8C8뿐 — 형규 지정 2027-01-02, 예전 웹판은 6초마다 다시 채웠다)
    const can = C.canHuntNow(save);
    if (!can.ok) huntTimeUp(can.reason);
  }

  // 로프를 감는다: 닫힌 고리 안의 디지몬을 묶는다. 로프 끝은 고리를 다 그린 곳
  function* ropeLoops(trail,tolerance){
    const cross=(ax,ay,bx,by)=>ax*by-ay*bx;
    const hasArea=poly=>{
      const first=poly[0];
      let area=0;
      for(let i=2;i<poly.length;i++){
        const a=poly[i-1],b=poly[i];
        area+=cross(a.x-first.x,a.y-first.y,b.x-first.x,b.y-first.y);
      }
      return Math.abs(area)>1e-5;
    };
    for(let end=3;end<trail.length;end++){
      const a=trail[end-1],b=trail[end],dx=b.x-a.x,dy=b.y-a.y;
      for(let start=0;start<end-2;start++){
        const c=trail[start],d=trail[start+1],ux=d.x-c.x,uy=d.y-c.y;
        const den=cross(dx,dy,ux,uy);
        if(Math.abs(den)<1e-8)continue;
        const x=c.x-a.x,y=c.y-a.y,t=cross(x,y,ux,uy)/den,u=cross(x,y,dx,dy)/den;
        if(t<0||t>1||u<0||u>1)continue;
        const at={x:a.x+dx*t,y:a.y+dy*t};
        const loop=[at,...trail.slice(start+1,end)];
        if(hasArea(loop))yield loop;
      }
    }
    // 점 개수나 모양을 검사하지 않는다. 시작점에서 손을 떼는 오차만 경로 길이에 비례해 좁힌다.
    if(trail.length<3)return;
    let length=0;
    const first=trail[0],last=trail.at(-1);
    for(let i=1;i<trail.length;i++){
      const a=trail[i-1],b=trail[i];
      length+=Math.hypot(b.x-a.x,b.y-a.y);
    }
    if(hasArea(trail)&&Math.hypot(last.x-first.x,last.y-first.y)<=Math.min(tolerance,length*.15))yield trail;
  }

  function wrapRope(trail,tolerance) {
    const enclosed=new Set();
    const targets=hunt.wilds.filter(w=>!w.gone&&!w.ko).map(w=>[w,wildRopePoint(w)]);
    let closed=false;
    for(const loop of ropeLoops(trail,tolerance)){
      closed=true;
      for(const [w,point] of targets)if(!enclosed.has(w)&&inside(point,loop))enclosed.add(w);
      if(enclosed.size===targets.length)break;
    }
    if(!closed)return false;
    globalThis.ChampSound?.play('ropeClose'); // 원작: 고리가 닫히면 안에 디지몬이 없어도 울린다
    const end=trail.at(-1);
    for (const w of enclosed) {
      const name = C.getSpecies(w.id).name;
      if (!C.ropeDamage(save, w.id)) {
        const need = C.ropeFor(w.id);
        huntNote(`${name}: 로프가 약해 감기지 않는다 (${need ? need.name + ' 필요' : '로프로는 잡을 수 없다'})`);
        w.flee = 2;
        w.vx = (w.x - AREA.x0 < AREA.x1 - w.x ? -1 : 1) * 80;
        continue;
      }
      w.bound = w.boundMax = C.ropeHoldSeconds(save);
      freeForRope(w);
      w.wander = null; w.wanderRun = false; w.escV = null;
      w.resist = 0; // 원본: 묶일 때(두뇌 8 진입 0x02114874) 버티기를 지운다
      globalThis.ChampSound?.play('rope');
      w.recovering = false;
      w.runAway = 0;
      w.anchor = { x: end.x, y: end.y };
      // 원본(0x2117F80·0x2118000): 디지몬을 감으면 궤적 입자를 모두 지우고 그 자리에 고리 닫힘(시퀀스 2)
      if (ropeArt) { ropeTrail()?.clear(); (hunt.ropeRings ??= []).push(ropeArt.ring(w.x, w.y, ropeLook())); }
      huntNote(`${name}에게 로프를 감았다! 화면을 누른 채 끌어 로프를 팽팽하게 당기세요 (너무 멀면 끊어져요)`);
    }
    if (!enclosed.size) huntNote('둘러싼 디지몬이 없습니다.');
    return true;
  }

  // 원본(overlay0 로프 객체 상태 11~13, 0x02119128 등): 당기던 펜을 떼면 로프 객체가 끝나며 묶인 디지몬에 메시지 0x12를 보낸다.
  // 디지몬(상태 8 판정 0x02114388)은 상태 10으로 — 동작 15를 한 번 재생하며 넘어지고 HUNT_SE_002(0x02114CB8), 끝나면
  // 체력이 남았으면 다시 묶인 상태 8로, 0이면 기절 0xB로 간다. 넘어질 때 약 10px 밀려난다(C.tumbleKnock — 원본 기준점이 지도 원점이라 왼쪽 위에서 멀어지는 쪽).
  function knockWild(w) {
    const p = huntMapPoint(w);
    w.knock = C.tumbleKnock(p.x, p.y); w.knockAcc = 0;
  }
  function ropeReleased(w) {
    if (!w || w.gone || w.ko || !(w.bound > 0)) return;
    knockWild(w);
    const spriteId = SPRITE_BY_NAME[C.getSpecies(w.id).id];
    w.tumble = Math.max(0.2, animations.duration(spriteId, 'sleep2') || 0.6);
    w.tumbleSince = null;
    globalThis.ChampSound?.play('faint');
  }

  // 체력이 0이 되면 그 자리에서 기절한다. 테이머가 누르면 포획
  function faint(w) {
    w.ko = true;
    w.koTime = 0;
    w.bound = 0;
    w.hp = 0;
    w.stun = 0;
    w.vx = 0; w.vy = 0;
    if (hunt.pull?.w === w) hunt.pull = null;
    globalThis.ChampSound?.play('faint'); // 원작 HUNT_SE_002 (음원이 있을 때만)
    huntNote(`${C.getSpecies(w.id).name}이(가) 기절했다! 눌러서 포획하세요 (${C.FAINT_RECOVER_DELAY}초가 지나면 회복하기 시작해요)`);
  }
  /** 잡은 디지몬이 빛 구슬이 되어 메모리카드 단추로 날아 들어간다 (capture-fx.js, 원작 순서·궤적) */
  function flyToCard(w, added) {
    const r = canvas.getBoundingClientRect(), k = r.width / (hunt.vw||960) * hunt.zoom, h = hunt;
    h.flying = (h.flying ?? 0) + added; // 도착하기 전에는 카드 용량 숫자를 올리지 않는다
    const done = () => { h.flying -= added; if (hunt === h) render(); };
    if (!window.playCaptureFx) return done();
    window.playCaptureFx({ rect: r, scale: k, from: { x: r.left + (w.x - h.cam.x) * k, y: r.top + (w.y - h.cam.y) * r.height / 560 * h.zoom - 8 * k },
      target: () => (hunt === h ? $('#hunt-item-hud [data-hunt-card] img')?.getBoundingClientRect() : null), onLand: done });
  }
  function captureFainted(w) {
    if (huntPractice) { // 연습에서는 데려오지 않는다
      globalThis.ChampSound?.play('capture');
      flyToCard(w, 0);
      w.gone = true;
      return huntNote(`${C.getSpecies(w.id).name}을(를) 잡았습니다!`);
    }
    // 데려간 개체는 이미 카드 용량을 차지하고 있으니 다시 잡아도 더하지 않는다
    const own = w.taken ? C.getSpecies(w.id).cap : 0;
    // 메모리 카드에서 놓아준 개체(w.stored)는 다시 잡으면 같은 디지몬으로 돌아온다(원작은 같은 배우를 다시 야생으로 돌림)
    const stored = w.stored ?? w.released ?? w.wild;
    const r = stored ? C.captureReleased(save, stored, Math.random, hunt.carried - own) : C.capture(save, w.id, Math.random, hunt.carried, w.personality);
    if (r.ok) {
      globalThis.ChampSound?.play('capture');
      save = r.save;
      // 잡은 횟수는 사냥을 마칠 때 센다(원본 0x0211CAD4). 놓아준 개체·특별 출현은 세지 않는다
      // cardUid = 사육장 목록에 들어간 번호, added = 이번에 카드에 더한 용량(데려간 개체는 처음부터 차지하고 있어 0)
      const added = w.taken ? 0 : C.getSpecies(w.id).size;
      (hunt.caught ??= []).push({ speciesId: w.id, kind: w.released ? 'released' : w.special !== undefined ? 'special' : 'normal', slot: w.special, uid: w.released?.uid, cardUid: save.nextUid - 1, added, taken: !!w.taken, released: w.released, personality: w.personality });
      hunt.carried += added;
      flyToCard(w, added);
      renderHuntCard();
      w.gone = true;
      huntNote(r.message);
      log(r.message);
      toast(r.message);
      render();
      persist();
    } else {
      // 데려갈 수 없으면 깨어나 달아난다
      w.ko = false;
      w.hp = 1;
      w.flee = 3;
      w.vx = (w.x - AREA.x0 < AREA.x1 - w.x ? -1 : 1) * 95;
      huntNote(r.message);
      toast(r.message);
    }
  }

  // ---- 사냥 중 메모리 카드 (원본 overlay9_0 상태 4, memorycard_plate_scene): 잡은 디지몬을 보고 다시 놓아주기 ----
  function huntCardList() {
    return (hunt?.caught ?? []).filter((c) => c.cardUid != null && digi(c.cardUid));
  }
  // 원작은 메모리 카드를 여는 동안(사냥 장면 상태 4)에도 시간이 흐르고, 카드 안 디지몬을 끌어 땅에 놓아야 풀린다.
  // 웹판도 창(모달)이 아닌 화면 옆 판으로 열어 시간을 멈추지 않고, 판의 디지몬을 끌어 사냥터에 놓는다.
  function openHuntMemory() {
    if (!hunt) return;
    hunt.cardOpen = !hunt.cardOpen;
    if (hunt.cardOpen) { hunt.drawing = false; hunt.trail = []; hunt.pull = null; hunt.rapidShot = null; }
    renderHuntCard();
  }
  function closeHuntCard() {
    if (hunt) hunt.cardOpen = false;
    huntCardDragEnd(null);
    renderHuntCard();
  }
  function renderHuntCard() {
    const el = $('#hunt-card');
    if (!el) return;
    if (!hunt?.cardOpen) { el.hidden = true; el.innerHTML = ''; return; }
    const list = huntCardList();
    const items = list.map((c, i) => {
      const d = digi(c.cardUid), sp = C.getSpecies(d.speciesId);
      return `<li class="hunt-card-mon" data-card="${i}" title="끌어서 사냥터에 놓으면 풀어 줍니다">${window.dexPortraitHtml?.(d.speciesId, { fit: [48, 40, 1] }) ?? ''}<span><b>${esc(nameOf(d))}</b><small>${esc(C.STAGE_LABEL[sp.stage] ?? '')} · ${sp.cap}G</small></span></li>`;
    }).join('');
    el.innerHTML = `<header><b>메모리카드</b><small>${hunt.carried}G / ${save.memoryCard}G</small><button type="button" data-card-close>닫기</button></header>${list.length ? `<ul>${items}</ul><p>디지몬을 끌어 사냥터의 땅에 놓으면 풀어 줍니다.</p>` : '<p>아직 잡은 디지몬이 없습니다.</p>'}`;
    el.hidden = false;
    el.querySelector('[data-card-close]').onclick = closeHuntCard;
    el.querySelectorAll('[data-card]').forEach((li) => (li.onpointerdown = (e) => huntCardDragStart(list[Number(li.dataset.card)], li, e)));
  }
  // 집기(원본 메시지 0x69 → 배우 +0x4F4) — 판에서 끌어 나온 그림이 손가락을 따라온다
  function huntCardDragStart(entry, li, e) {
    if (!hunt?.cardOpen || !entry) return;
    e.preventDefault();
    huntCardDragEnd(null);
    const ghost = document.createElement('div');
    ghost.className = 'hunt-card-ghost';
    ghost.innerHTML = li.querySelector('.dex-portrait, img, canvas, svg')?.outerHTML ?? esc(C.getSpecies(entry.speciesId).name);
    document.body.appendChild(ghost);
    hunt.cardDrag = { entry, pointerId: e.pointerId, ghost };
    huntCardDragMove(e);
    window.addEventListener('pointermove', huntCardDragMove);
    window.addEventListener('pointerup', huntCardDragEnd);
    window.addEventListener('pointercancel', huntCardDragEnd);
  }
  function huntCardDragMove(e) {
    const g = hunt?.cardDrag;
    if (!g || e.pointerId !== g.pointerId) return;
    g.ghost.style.left = `${e.clientX}px`;
    g.ghost.style.top = `${e.clientY}px`;
  }
  // 놓기(원본 0x0210FDB4): 설 수 있는 땅(0x0207BD60)이면 카드에서 빼고 다시 야생으로, 아니면 판으로 돌아간다
  function huntCardDragEnd(e) {
    const g = hunt?.cardDrag;
    window.removeEventListener('pointermove', huntCardDragMove);
    window.removeEventListener('pointerup', huntCardDragEnd);
    window.removeEventListener('pointercancel', huntCardDragEnd);
    if (!g) return;
    g.ghost.remove();
    hunt.cardDrag = null;
    if (!e || e.type !== 'pointerup' || e.pointerId !== g.pointerId) return;
    if (document.elementFromPoint?.(e.clientX, e.clientY) !== canvas) return;
    const p = canvasPoint(e);
    if (huntGroundClear(p)) releaseHuntCard(g.entry, p);
    else huntNote('그곳에는 놓아줄 수 없습니다. 설 수 있는 땅에 놓으세요');
  }
  function releaseHuntCard(entry, p) {
    const r = C.releaseFromCard(save, entry.cardUid);
    if (!r.ok) return huntNote(r.message);
    save = r.save;
    hunt.caught = hunt.caught.filter((c) => c !== entry);
    hunt.carried = Math.max(0, hunt.carried - entry.added);
    const w = spawnWild(hunt.field, entry.speciesId);
    if (w) {
      w.x = p.x - hunt.view.x; w.y = p.y - hunt.view.y;
      w.stored = r.digimon; w.personality = r.digimon.personality; w.hp = w.max = C.wildHp(r.digimon);
      if (entry.released) w.released = entry.released;
      if (entry.taken) w.taken = true;
      if (entry.kind === 'special') w.special = entry.slot;
      hunt.wilds.push(w);
    }
    huntNote(r.message); log(r.message);
    renderHuntCard();
    render(); persist();
  }
  function canvasPoint(e) {
    // 사냥은 화면 좌표로 그린다. 사육장 카메라/줌을 적용하면 로프가 포인터에서 벗어난다.
    // 사냥 카메라가 있으면 지도 좌표로 바꾼다.
    return huntToWorld(screenPoint(e));
  }
  function screenPoint(e) {
    const r = canvas.getBoundingClientRect();
    // 캔버스 실제 픽셀은 화면 크기를 따라가므로(PixelScale.fit) 논리 크기 960×560으로 바꾼다
    return { x: (e.clientX - r.left) * (hunt?.vw||960) / r.width,
      y: (e.clientY - r.top) * 560 / r.height };
  }
  function huntPointer(type, e) {
    if (!hunt) return;
    e.preventDefault();
    if(hunt.rapidShot&&hunt.rapidShot.pointerId!==e.pointerId)return;
    if(type==='up'||type==='cancel')hunt.rapidShot=null;
    // OS/브라우저의 터치 취소는 설치/로프 완성과 다르다. 좌표가 없어도 안전하게 정리한다.
    if (type === 'cancel') {
      hunt.drawing = false; hunt.trail = []; hunt.pull = null; hunt.pan = null; hunt.lastScreen = null; hunt.inspectScreen = null;
      return;
    }
    if (huntPanPointer(type, e)) { hunt.inspectScreen = null; return; }
    if (canvas.getBoundingClientRect) {
      const screen=screenPoint(e);
      hunt.lastScreen = type === 'up' ? null : screen;
      if(e.pointerType!=='touch')hunt.inspectScreen=screen;
    }
    const p = canvasPoint(e);
    // 메모리카드를 연 동안(원작 상태 4)은 사냥 조작을 받지 않는다. 화면 이동만 된다
    if (hunt.cardOpen) return;
    // 분석 대상만 바꾼다. 클릭/드래그의 로프·장비 조작은 아래 경로를 그대로 따른다.
    if(type==='down'){
      hunt.inspectWild=[...hunt.wilds].sort((a,b)=>b.y-a.y).find(w=>!w.gone&&wildSpriteHit(w,p));
    }
    if (type === 'down') {
      const ko = [...hunt.wilds].sort((a,b)=>b.y-a.y).find((w) => !w.gone && w.ko && (wildSpriteHit(w,p) || Math.hypot(p.x - w.x, p.y - (w.y - 6)) < 18)); // 쓰러진 그림은 작아서 넉넉히 잡는다
      if (ko) return captureFainted(ko);
    }
    if (type === 'down' && hunt.tool === 'gear' && !wireGear()) {
      const id=$('#gear-select').value;
      if(C.shotOf(id)?.rapid){
        if(paused||mailOpen||dayEnding||document.hidden||$('#modal').open)return;
        if(C.gearCount(save,id)>0){
          hunt.rapidShot={id,pointerId:e.pointerId};
          canvas.setPointerCapture?.(e.pointerId);
        }
      }
      return useGearAt(p);
    }
    if (hunt.tool === 'gear' && !wireGear()) return;
    if (type === 'down') {
      // 원본(overlay0 0x02119128 등): 로프로 묶은 동안에는 화면 어디를 눌러도 그 터치 지점이 로프 끝이 된다
      // (0x0210DCB0 터치 좌표 + 스크롤). 여럿 묶였으면 누른 디지몬, 아니면 누른 곳에서 가장 가까운 디지몬(웹판)
      const roped = hunt.tool === 'rope' ? hunt.wilds.filter((w) => !w.gone && !w.ko && w.bound > 0) : [];
      const target = roped.length ? ([...roped].sort((a,b)=>b.y-a.y).find((w) => wildSpriteHit(w,p))
        || roped.reduce((b, w) => Math.hypot(w.x - p.x, w.y - p.y) < Math.hypot(b.x - p.x, b.y - p.y) ? w : b)) : null;
      hunt.pull = target ? { w: target, to: p, pointerId: e.pointerId } : null;
      if (target) { target.anchor = { x: p.x, y: p.y }; globalThis.ChampSound?.play('ropePull'); } // 원작 HUNT_SE_019_3
      hunt.drawing = !target;
      hunt.trail = target ? [] : [p];
      if (!target && !wireMode()) ropeTrail()?.start(p);
      canvas.setPointerCapture?.(e.pointerId);
    } else if (type === 'move' && hunt.pull) {
      // 누르고 있는 동안 로프 끝이 포인터를 따라온다
      hunt.pull.to = p;
      hunt.pull.w.anchor = { x: p.x, y: p.y };
    } else if (type === 'up' && hunt.pull) {
      // 손을 떼도 로프 끝은 그 자리에 남는다
      const w = hunt.pull.w;
      w.anchor = { x: p.x, y: p.y };
      hunt.pull = null;
      ropeReleased(w);
    } else if (type === 'move' && hunt.drawing) {
      const last = hunt.trail[hunt.trail.length - 1];
      if (Math.hypot(p.x - last.x, p.y - last.y) > 3) hunt.trail.push(p);
      if (!wireMode()) ropeTrail()?.to(p, ropeLook());
      // 긴 선에서도 첫 점을 보존해 고리를 닫을 수 있게 한다.
      if (hunt.trail.length > 400) hunt.trail = hunt.trail.filter((_,i) => i % 2 === 0);
      if (wireMode() && hunt.trail.length > 2) hunt.trail = [hunt.trail[0], p];
    } else if (type === 'up' && hunt.drawing) {
      hunt.drawing = false;
      ropeTrail()?.end();
      const t = hunt.trail;
      hunt.trail = [];
      if (wireMode()) {
        const g = wireGear();
        if (t.length < 2) return;
        if (!g && save.wires <= 0) return huntNote('와이어가 없습니다. 상점에서 사세요.');
        // 원본: 끈 거리가 32px 이하면 놓지 않는다(0x2127334). 길이는 원작 수치(노멀α 24) × WIRE_UNIT까지
        const b = C.wireEnd(t[0], t[t.length - 1], g);
        if (!(Math.hypot(b.x - t[0].x, b.y - t[0].y) > C.WIRE_MIN_LENGTH)) return;
        if(!huntGroundClear(t[0])||!huntGroundClear(b)||!huntGroundLine(t[0],b))return huntNote('와이어는 이동 가능한 바닥에만 설치할 수 있습니다.');
        if (g) {
          const next = C.useGear(save, g.id);
          if (!next) return huntNote('남은 수량이 없습니다.');
          save = next;
          refreshGear();
          hunt.wires.push({ a: t[0], b, g });
        } else {
          hunt.wires.push({ a: t[0], b });
          save = { ...save, wires: save.wires - 1 };
        }
        // 원본은 와이어를 2개까지 놓는다. 새로 놓으면 가장 오래된 것이 없어진다
        if (hunt.wires.length > C.HUNT_WIRE_MAX) hunt.wires = hunt.wires.slice(-C.HUNT_WIRE_MAX);
        render();
        return;
      }
      const last=t.at(-1);
      if(last&&(last.x!==p.x||last.y!==p.y))t.push(p);
      const zoom=hunt.zoom||1;
      const scale=canvas.getBoundingClientRect ? (hunt.vw||960)/canvas.getBoundingClientRect().width : 1;
      const tolerance=Math.min(24,(e.pointerType==='touch'?10:6)*scale)/zoom;
      if(!wrapRope(t,tolerance)&&t.length>=4)huntNote('선을 이어 닫힌 고리로 둘러싸세요.');
    }
  }

  // 미니맵: 지도 전체, 지금 보이는 범위, 야생 디지몬 위치
  // 로프를 당기는 개체, 지금 포인터 아래의 개체, 마지막에 누른 개체 순으로 확인한다.
  function huntAnalysisTarget(){
    const cam=hunt.cam||{x:0,y:0},zoom=hunt.zoom||1;
    const visible=w=>w&&!w.gone&&w.x>=cam.x&&w.x<=cam.x+(hunt.vw||960)/zoom&&w.y>=cam.y&&w.y<=cam.y+560/zoom;
    const live=hunt.wilds.filter(visible);
    if(live.includes(hunt.pull?.w))return hunt.pull.w;
    if(hunt.inspectScreen){
      const p=huntToWorld(hunt.inspectScreen);
      const pointed=live.filter(w=>wildSpriteHit(w,p)).sort((a,b)=>b.y-a.y)[0];
      if(pointed)return pointed;
    }
    if(live.includes(hunt.inspectWild))return hunt.inspectWild;
    const x=cam.x+(hunt.vw||960)/2/zoom,y=cam.y+280/zoom;
    return live.sort((a,b)=>Math.hypot(a.x-x,a.y-y)-Math.hypot(b.x-x,b.y-y))[0]||null;
  }
  function drawHuntMinimap() {
    const mm = huntMinimapBox();
    if (!mm) return;
    hunt.pluginHud?.radar(ctx,hunt,mm,C.getSpecies);
  }
  // 사냥 화면 이동: '이동' 도구 왼쪽 끌기, 오른쪽·가운데 버튼 끌기, 미니맵 누르기. 처리했으면 true
  function huntPanPointer(type, e) {
    if (!hunt.cam || !canvas.getBoundingClientRect) return false;
    const s = screenPoint(e), mm = huntMinimapBox();
    if (type === 'down' && hunt.pan?.minimap) return true;
    if (type === 'down' && mm && s.x >= mm.x && s.x <= mm.x + mm.w && s.y >= mm.y && s.y <= mm.y + mm.h) {
      huntCenter((s.x - mm.x) / mm.k, (s.y - mm.y) / mm.k);
      hunt.pan = { minimap: true, start: s, pointerId: e.pointerId, dragged: false };
      canvas.setPointerCapture?.(e.pointerId);
      return true;
    }
    if (type === 'down' && (hunt.tool === 'move' || e.button === 1 || e.button === 2)) {
      hunt.pan = { x: s.x, y: s.y, cx: hunt.cam.x, cy: hunt.cam.y };
      canvas.setPointerCapture?.(e.pointerId);
      return true;
    }
    if (!hunt.pan) return false;
    if(hunt.pan.minimap){
      const pan=hunt.pan;
      if(e.pointerId!==pan.pointerId)return true;
      if(!mm){hunt.pan=null;return true;}
      // 터치와 마우스 모두 짧은 누름만 탐지점 선택으로 처리한다.
      if(Math.hypot(s.x-pan.start.x,s.y-pan.start.y)>6)pan.dragged=true;
      if(type==='move'&&pan.dragged){
        const x=Math.max(0,Math.min(mm.w,s.x-mm.x)),y=Math.max(0,Math.min(mm.h,s.y-mm.y));
        huntCenter(x/mm.k,y/mm.k);
      }
      if(type==='up'){
        if(!pan.dragged){
          const radius=e.pointerType==='touch'?14:8;
          const target=hunt.pluginHud?.radarHit(hunt,mm,s,C.getSpecies,radius);
          if(target){hunt.inspectWild=target;huntCenter(target.x,target.y);}
        }
        hunt.pan=null;
      }
      return true;
    }
    if (type === 'move') {
      hunt.cam.x = hunt.pan.cx - (s.x - hunt.pan.x) / hunt.zoom;
      hunt.cam.y = hunt.pan.cy - (s.y - hunt.pan.y) / hunt.zoom;
      huntClampCam();
    }
    if (type === 'up') hunt.pan = null;
    return true;
  }
  /** 레이더류를 장착한 사냥에서만 지도 표시. 기존 엔진 장착/탐지 규칙을 사용한다. */
  function huntMinimapBox() {
    if (!hunt?.size || !C.equippedPlugins(save).some(p=>p.category===3)) return null;
    const k = 150 / Math.max(hunt.size.w, hunt.size.h);
    return { x: (hunt.vw||960) - hunt.size.w * k - 24, y: 560 - hunt.size.h * k - 12, w: hunt.size.w * k, h: hunt.size.h * k, k };
  }
  function huntWheel(e) {
    if (!hunt?.cam) return;
    e.preventDefault();
    const s = screenPoint(e), before = huntToWorld(s);
    hunt.zoom = Math.max(huntMinZoom(), Math.min(HUNT_ZOOM.max, hunt.zoom * Math.exp(-e.deltaY * 0.0015)));
    hunt.cam.x = before.x - s.x / hunt.zoom;
    hunt.cam.y = before.y - s.y / hunt.zoom;
    huntClampCam();
    // 카메라 배율이 바뀌어도 잡고 있는 로프 끝은 화면의 포인터 아래에 남는다.
    followHuntPointer();
  }
  function followHuntPointer() {
    if (hunt?.pull && hunt.lastScreen) hunt.pull.w.anchor = huntToWorld(hunt.lastScreen);
  }
  // 방향키·WASD로 화면 이동, 로프를 그리다 화면 가장자리에 닿으면 그쪽으로 흘러간다
  const huntKeys = new Set();
  function huntScroll(dt) {
    if (!hunt?.cam) return;
    const v = 520 / hunt.zoom * dt;
    let dx = 0, dy = 0;
    if (huntKeys.has('ArrowLeft') || huntKeys.has('a')) dx -= v;
    if (huntKeys.has('ArrowRight') || huntKeys.has('d')) dx += v;
    if (huntKeys.has('ArrowUp') || huntKeys.has('w')) dy -= v;
    if (huntKeys.has('ArrowDown') || huntKeys.has('s')) dy += v;
    if ((hunt.drawing || hunt.pull) && hunt.lastScreen) {
      const m = 36, e = hunt.lastScreen, k = 360 / hunt.zoom * dt;
      if (e.x < m) dx -= k; else if (e.x > (hunt.vw||960) - m) dx += k;
      if (e.y < m) dy -= k; else if (e.y > 560 - m) dy += k;
    }
    hunt.cam.x += dx;
    hunt.cam.y += dy;
    huntClampCam();
    // 가장자리 자동 스크롤/방향키 이동 중에는 pointermove가 없어도 월드 좌표를 갱신한다.
    followHuntPointer();
  }

  function wildPose(w) {
    if (w.ko) return 'ko';
    if (w.tumble > 0) return 'sleep2'; // 로프를 놓아 넘어짐 (원본 상태 10, 동작 15)
    const bound = w.bound > 0;
    const moving = !!(w.movedX || w.movedY);
    if (bound && w.startle > 0) return 'boundSurprised'; // 로프가 감긴 순간 놀람 (원본 동작 4 → 묶인 20)
    if (w.stun > 0 && w.stunKind === '수면') return bound ? 'boundSleep' : 'sleep';
    if (w.stun > 0 && w.stunKind === '감전') return 'zapped';
    if (bound) return moving ? 'boundRunScared' : 'boundIdle'; // 원본 상태 8 진입 0x021148A4: 동작 11 → 묶인 21
    if (w.eating) return 'eat';
    if (w.runAway > 0) return moving ? 'run' : 'idle';
    if (w.wanderRun && moving) return 'run'; // 원본 두뇌 3 달리기
    if (w.stun > 0 && w.stunKind === '마비') return 'eyesClosed';
    // 졸린 동안은 눈 감고 걷기(12)·눈 감음(1) (원본 0x210F5E8)
    if (w.drowsyProgress > 0) {
      return moving ? 'walkEyesClosed' : 'eyesClosed';
    }
    return null;
  }

  function tickRapidShot(active) {
    const hold=hunt.rapidShot,screen=hunt.lastScreen;
    if(!hold)return;
    if(!active||hunt.tool!=='gear'||$('#gear-select').value!==hold.id||C.gearCount(save,hold.id)<=0){
      hunt.rapidShot=null;
      return;
    }
    if(!screen||screen.x<0||screen.x>(hunt.vw||960)||screen.y<0||screen.y>560)return;
    const mm=huntMinimapBox();
    if(mm&&screen.x>=mm.x&&screen.x<=mm.x+mm.w&&screen.y>=mm.y&&screen.y<=mm.y+mm.h)return;
    useGearAt(huntToWorld(screen));
  }

  // 날씨 이름(원작에는 글자가 없고 웹판 안내)
  const HUNT_WEATHER_NAME = { wind: '바람', rain: '비', mist: '안개', sandstome: '모래바람', snowstome: '눈보라', spark: '불티' };
  function drawHunt(t, dt) {
    hunt.health?.begin();
    window.HDText?.begin(ctx);
    huntScroll(dt);
    if(hunt.rapidShot)tickRapidShot(dt>0&&!$('#modal').open);
    const [c1, c2] = FIELD_LOOK[hunt.field.id] || ['#7fb069', '#6a9a57'];
    const map = hunt.map;
    ctx.fillStyle = '#0b1d2a';
    ctx.fillRect(0, 0, hunt.vw || 960, 560);
    // 지도 좌표로 그린다 (카메라 이동·확대)
    ctx.save();
    ctx.scale(hunt.zoom || 1, hunt.zoom || 1);
    ctx.translate(-(hunt.cam?.x || 0), -(hunt.cam?.y || 0));
    if (map && map.complete && map.naturalWidth) {
      // 원본 지도는 도트 그대로 그린다
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(map, hunt.view.x, hunt.view.y, hunt.size?.w ?? 960, hunt.size?.h ?? 560, 0, 0, hunt.size?.w ?? 960, hunt.size?.h ?? 560);
      // 물·용암 움직임(원본 움직이는 칸 + 웹판 물결·반짝임·불티, web/hunt-liquid.js)
      window.HuntLiquid?.draw(ctx, { key: hunt.mapKey, t, dt, view: hunt.view, size: hunt.size, cam: hunt.cam, zoom: hunt.zoom, w: hunt.vw, night: huntUsesNightMap(hunt.field) });
    } else {
      ctx.fillStyle = c2;
      ctx.fillRect(0, 0, hunt.size?.w ?? 960, hunt.size?.h ?? 560);
      ctx.fillStyle = c1;
      ctx.fillRect(AREA.x0, AREA.y0, AREA.x1 - AREA.x0, AREA.y1 - AREA.y0);
    }
    // 가장자리 = 출구
    ctx.strokeStyle = '#00000044';
    ctx.setLineDash([10, 8]);
    ctx.lineWidth = 2;
    ctx.strokeRect(AREA.x0, AREA.y0, AREA.x1 - AREA.x0, AREA.y1 - AREA.y0);
    ctx.setLineDash([]);
    for (const t of hunt.traps) {
      if(t.g.kind==='trap')huntEquipmentArt.drawTrap(ctx,t,dt,'back');
      else huntEquipmentArt.draw(ctx,t,dt);
    }
    // 와이어: 원본 말뚝·줄 그림(노멀 guidewire·마그넷 magnetwire·스파크 sparkwire)
    for (const l of hunt.wires) huntEquipmentArt.drawWire(ctx, l.a, l.b, l.g);
    for (const b of hunt.baits) {
      huntEquipmentArt.draw(ctx,b,dt);
    }
    const left = hunt.cam?.x ?? 0, top = hunt.cam?.y ?? 0;
    const right = left + (hunt.vw||960) / (hunt.zoom || 1), bottom = top + 560 / (hunt.zoom || 1);
    const order = [...hunt.wilds].sort((a, b) => a.y - b.y);
    const objectLayer = huntObjectsFor(hunt.mapKey);
    const objects = objectLayer?.data.objs ?? [];
    let nextObject = 0;
    for (const w of order) {
      // 발이 이 디지몬보다 위(뒤)에 있는 물체를 먼저 그린다
      while (nextObject < objects.length && objects[nextObject][1] <= w.y) drawHuntObject(objectLayer, objects[nextObject++], t);
      const sp = C.getSpecies(w.id), spriteId = SPRITE_BY_NAME[sp.id];
      const pose = wildPose(w);
      const motion = animations.movement(w, spriteId, w.movedX || 0, w.movedY || 0,
        dt, !w.movedX&&!w.movedY, pose);
      spriteFrames.set(w,{frame:motion.frame,speciesId:w.id,flip:motion.flip});
      // 화면 밖에서도 자세·히트박스와 HP 보간은 계속 갱신한다. 덫 앞면과 로프는 따로 튀어나올 수 있다.
      const sheet = meta.get(spriteId);
      const margin = Math.max(128, (sheet?.width ?? 0) * HUNT_SPRITE_SCALE * 1.15,
        (sheet?.height ?? 0) * HUNT_SPRITE_SCALE * 1.15);
      if (!w.trapped && !(w.bound > 0) &&
          (w.x < left - margin || w.x > right + margin || w.y < top - margin || w.y > bottom + margin)) {
        hunt.health?.sample(w,w.hp,w.max);
        continue;
      }
      const rx = footprint(w.id, false, HUNT_SPRITE_SCALE);
      ctx.fillStyle = '#00000033';
      ctx.beginPath();
      ctx.ellipse(w.x, w.y + 1, rx, Math.max(5, rx * 0.3), 0, 0, 7);
      ctx.fill();
      if (w.bound > 0 && !ropeArt) {
        // 그림이 없을 때만: 감긴 로프 (남은 시간만큼 고리가 줄어든다). 원작은 디지몬 그림의 묶인 자세가 로프를 보여 준다
        ctx.strokeStyle = ropeColor();
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(w.x, w.y - 7, rx + 5, rx * 0.55 + 6, 0, 0, Math.PI * 2 * (w.bound / (w.boundMax || 1)));
        ctx.stroke();
      }
      if (w.flash > 0 && Math.floor(w.flash * 20) % 2) ctx.globalAlpha = 0.4;
      body(ctx, w.id, false, w.x, w.y - (w.bound > 0 ? C.ropeStartleLift(w.startle) : 0), HUNT_SPRITE_SCALE, motion.frame, motion.flip);
      ctx.globalAlpha = 1;
      // 앞쪽 고리는 해당 디지몬 위, 이름·HP 안내 아래에 그려 갇힌 모습을 유지한다.
      if(w.trapped&&hunt.traps.includes(w.trapped))huntEquipmentArt.drawTrap(ctx,w.trapped,0,'front');
      // 실제 화면에 들어온 종만 도감에 등록하고 같은 사냥에서 중복 조회하지 않는다.
      if (hunt.cam && w.x >= left && w.x <= right && w.y >= top && w.y <= bottom) {
        const observed = hunt.observed ??= new Set();
        if (!observed.has(sp.id)) {
          save = C.markMet(save, [w.id]);
          observed.add(sp.id);
        }
      }
      const weak = !C.ropeDamage(save, w.id);
      ctx.font = 'bold 8px "Noto Sans KR",sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = weak ? '#ffd0c0' : '#ffffff';
      // 종 이름과 정보는 애널라이저 플러그인이 있어야 보인다 (원작 설명: 디지몬의 종류와 ○○를 알 수 있다)
      ctx.fillText((hunt.plug?.species ? sp.name : '???') + (w.ko ? ' (기절 · 눌러서 포획)' : weak ? ` (${C.ropeFor(w.id)?.name ?? '포획 불가'} 필요)` : ''), w.x, w.y + 11);
      hunt.health?.draw(ctx,w,w.hp,w.max,w.x-27,w.y+14,54,8);
      if (w.stun > 0) {
        ctx.font = 'bold 10px "Noto Sans KR",sans-serif';
        ctx.fillStyle = w.stunKind === '수면' ? '#bfe3ff' : '#ffe36a';
        ctx.fillText(w.stunKind === '수면' ? 'Zzz' : w.stunKind || '멈춤', w.x, w.y - 34);
      }
    }
    while (nextObject < objects.length) drawHuntObject(objectLayer, objects[nextObject++], t);
    for (const f of hunt.fx) {
      if(f.explosion){huntEquipmentArt.drawExplosion(ctx,f,dt);continue;}
      if(f.retiring){huntEquipmentArt.drawRetiring(ctx,f,dt);continue;}
      if(f.artSequence!==undefined){huntEquipmentArt.draw(ctx,f,dt,f.artSequence);continue;}
      ctx.strokeStyle = '#fff4b0';
      ctx.lineWidth = 3;
      ctx.globalAlpha = Math.max(0, f.left / 0.25);
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    for (const w of hunt.wilds) {
      // 묶인 디지몬과 로프 끝을 잇는 줄
      if (w.gone || !(w.bound > 0) || !w.anchor) continue;
      if (ropeArt) {
        // 원본: 펜을 누르고 있는 동안(로프 객체가 있을 때)만 줄을 그린다. 마디 굵기 = 남은 게이지, 당기는 거리에 따라 빨간 깜빡임
        if (hunt.pull?.w !== w) continue;
        const frame = Math.floor(t * 60); // t는 초
        ropeArt.drawTether(ctx, { x: w.x, y: w.y - ROPE_BODY_Y }, w.anchor, ropeLook(), w.bound / (w.boundMax || 1), ropeArt.redFlash(w.ropeZone, frame));
        continue;
      }
      const zone = w.ropeZone || 'safe';
      if (zone === 'pull' && w.bound < 2 && Math.floor(performance.now() / 120) % 2) continue;
      ctx.strokeStyle = ropeColor();
      ctx.lineWidth = zone === 'safe' || zone === 'slack' ? 1.5 : zone === 'tense' ? 2.5 : 4;
      // 손을 떼 느슨한 로프는 점선 (웹판 표시)
      if (zone === 'slack') ctx.setLineDash?.([4, 4]);
      ctx.beginPath();
      ctx.moveTo(w.x, w.y - ROPE_BODY_Y);
      ctx.lineTo(w.anchor.x, w.anchor.y);
      ctx.stroke();
      if (zone === 'slack') ctx.setLineDash?.([]);
    }
    if (hunt.trail.length > 1 && wireMode()) {
      // 그리는 중인 와이어: 최대 길이까지만, 놓을 수 있는 길이가 되기 전엔 흐리게(원본 반투명 8/31 → 23/31, 0x2127334)
      const a = hunt.trail[0], b = C.wireEnd(a, hunt.trail.at(-1), wireGear());
      huntEquipmentArt.drawWire(ctx, a, b, wireGear(), Math.hypot(b.x - a.x, b.y - a.y) > C.WIRE_MIN_LENGTH ? 23 / 31 : 8 / 31);
    } else if (ropeArt) {
      // 원본 궤적 입자(20px마다)와 고리 닫힘 연출
      const trail = ropeTrail();
      trail.update(dt); trail.draw(ctx);
      hunt.ropeRings = (hunt.ropeRings ?? []).filter((r) => { r.age += dt; return r.age < r.left && (ropeArt.drawRing(ctx, r), true); });
    } else if (hunt.trail.length > 1) {
      ctx.strokeStyle = ropeColor();
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(hunt.trail[0].x, hunt.trail[0].y);
      for (const p of hunt.trail) ctx.lineTo(p.x, p.y);
      ctx.stroke();

    }
    ctx.restore();
    // 날씨는 원작처럼 사냥 화면 맨 앞(지도·디지몬 위, 미니맵·정보 아래)에 덮는다
    if (hunt.weather) window.HuntWeather?.draw(ctx, { kind: hunt.weather, t, cam: hunt.cam, zoom: hunt.zoom, w: hunt.vw, night: hunt.night });
    drawHuntMinimap();
    const analyzer=$('#hunt-analyzer');
    if (analyzer.hidden !== !hunt.plug?.species) analyzer.hidden = !hunt.plug?.species;
    if(!analyzer.hidden)hunt.pluginHud?.analysis(analyzer,huntAnalysisTarget(),hunt.plug.analyze,C,esc);
    // 카메라 이동/줌과 관계없이 플래시는 사냥 캔버스 안에서만 밝힌다. 정보 글자는 뒤에 그린다.
    const flash=Math.max(0,...hunt.fx.map(f=>huntEquipmentArt.flashAlpha(f)));
    if(flash){ctx.save();ctx.globalAlpha=flash;ctx.fillStyle='#fff';ctx.fillRect(0,0,hunt.vw||960,560);ctx.restore();}
    // 상단 정보
    const d = C.dateOf(save.clock);
    // 가로로 든 휴대폰은 화면이 낮아 글자가 작아지므로 정보 줄과 알림 글을 키운다
    const hudK = hunt.hudK || 1, hudW = (hunt.vw || 960) / hudK, hudH = 560 / hudK, hudY = hudK > 1 ? 9 : 0;
    ctx.save();
    ctx.scale(hudK, hudK);
    ctx.fillStyle = '#0b1d2acc';
    ctx.fillRect(0, 0, hudW, 52 - hudY * 2);
    ctx.fillStyle = '#ffd36a';
    ctx.font = 'bold 16px "Noto Sans KR",sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`사냥 · ${hunt.field.id}`, 16, 32 - hudY);
    ctx.fillStyle = '#e6f2f5';
    ctx.font = '13px "Noto Sans KR",sans-serif';
    const memory=hunt.plug?.memory?hunt.pluginHud?.memory(ctx,hunt.carried,save.memoryCard,hudW,hudY):null;
    ctx.fillText(`${d.seasonName} ${d.day}일 ${pad(d.hour)}:${pad(d.minute - d.minute % 10)} (22:00 종료)${hunt.weather ? ` · ${HUNT_WEATHER_NAME[hunt.weather] ?? ''}` : ''} · ${C.ropeOf(save.rope).name}${hunt.plug?.check.has('wire') ? ` · 와이어 ${save.wires}개` : ''}`,230,31-hudY,memory?memory.x-240:hudW-250);
    const now = performance.now();
    hunt.notes = hunt.notes.filter((n) => n.until > now);
    ctx.textAlign = 'left';
    hunt.notes.forEach((n, i) => {
      ctx.fillStyle = '#0b1d2abb';
      const w = ctx.measureText(n.text).width + 20;
      ctx.fillRect(16, hudH - 40 - i * 26 - 18, w, 22);
      ctx.fillStyle = '#fff';
      ctx.fillText(n.text, 26, hudH - 40 - i * 26 - 2);
    });
    ctx.restore();
    hunt.health?.end();
    window.HDText?.end(ctx);
  }

  // ---------- 시작 ----------
  load();
  // 이전 저장의 모든 조건 충족 개체도 시간 진행 없이 진화한다(배틀 횟수와 무관).
  const restoredEvolution = C.evaluateEvolutions(save, Math.random);
  save = restoredEvolution.save;
  restoredEvolution.events.forEach(logEvent);
  const board = createCageEditor(
    canvas,
    () => view,
    (message) => {
      if (message) log(message);
      render();
      persist();
    },
    toast,
    () => !!battle || !!hunt || mailOpen || dayEnding || !!window.evolutionScene?.busy,
  );
  // 손으로 디지몬을 움직이지 않고 누르고 있으면 쓰다듬는다 (원작 도움말 help #143, 효과는 원본 0x21185C0)
  // 누르고 있는 동안 지난 사육 분은 tickFarm이 세었으니, 뗄 때는 그 사이 시간이 흐르지 않은 짧은 터치만 1분으로 센다
  const petTicked = new Set();
  board.hitTest = pt=>petAt(pt)?.p; // 끌기·쓰다듬기·치료 도구가 같은 실제 몸 판정을 사용한다.
  // 던진 디지몬이 땅에 닿을 때마다 원작 착지음: 위로 던졌으면 092_3, 아니면 092_2 (overlay9_18 0x0211C38C)
  board.onEditSound = (kind) => globalThis.ChampSound?.play({ pick: 'cagePick', lift: 'cageLift', set: 'cageSet' }[kind]);
  // 케이지 편집 화면으로 넘어가고 돌아올 때(형규 지정 2026-12-05): 들고 있던 도구(고기 등)를 내려놓고 제목·화면을 다시 그린다.
  // 편집 화면에서는 아이템 칸·메뉴 단추·오른쪽 창이 감춰지고(championship.css .cage-editing) 육성 시간·진화 연출은 멈춘다
  board.onEditChange = (editing) => { cageEditing = editing; clearItemTool(); showCageTip(null); render(); };
  board.onHoverCage = (info, x, y) => showCageTip(info, x, y);
  boardRef = board;
  // 몸 크기: 그 종 대기 첫 칸의 실제 도트 높이(발끝 위)와 발 기준 반폭(좌우 중 넓은 쪽, 뒤집어도 같게) × 사육장 배율. 종마다 한 번만 잰다
  const bodySizes = new Map();
  const bodySize = (p) => {
    const d = digi(p.uid);
    if (!d) return { height: 0, half: 0 };
    const key = d.isEgg ? `${d.speciesId}|egg` : d.speciesId;
    if (!bodySizes.has(key)) {
      const a = spriteOf(d.speciesId, d.isEgg), scale = d.isEgg ? FARM_EGG_SCALE : FARM_SCALE;
      // 그림을 아직 못 읽었으면 시트 발끝 줄 높이로 넉넉히 잡고(폭은 보지 않음) 저장하지 않는다
      if (!spriteFrameGeometry(a, 0)) return { height: (a?.baseline ?? a?.height ?? 24) * scale, half: 0 };
      const b = spriteVisualBounds(a, { x: 0, y: 0, scale, flip: false, frame: 0, radius: 16 });
      bodySizes.set(key, { height: Math.max(0, -b.top), half: Math.max(0, -b.left, b.right) });
    }
    return bodySizes.get(key);
  };
  // 먹는 동작 전체의 윤곽(발 기준 좌우 끝 점들, 사육장 배율). 그림을 아직 못 읽었으면 null
  const eatOutlines = new Map();
  let outlineCanvas = null;
  function eatOutline(p, flip) {
    const d = digi(p.uid);
    if (!d || d.isEgg) return null;
    const key = `${d.speciesId}|${flip}`;
    if (eatOutlines.has(key)) return eatOutlines.get(key);
    const a = spriteOf(d.speciesId, false);
    if (!spriteFrameGeometry(a, 0)) return null;
    const id = animationId(d), length = animations.duration(id, 'eat') || 0.1;
    const frames = [...new Set(Array.from({ length: 24 }, (_, i) => animations.sample(id, 'eat', length * i / 24)))];
    const S = 200, FOOT = 150, rows = new Map(), cols = new Map(); // 원본 도트 크기로 그려 가로줄마다 좌우 끝, 세로줄마다 위아래 끝만 남긴다
    const widen = (map, k, v) => { const e = map.get(k); if (!e) map.set(k, [v, v + 1]); else { e[0] = Math.min(e[0], v); e[1] = Math.max(e[1], v + 1); } };
    outlineCanvas ??= Object.assign(document.createElement('canvas'), { width: S, height: S });
    const g = outlineCanvas.getContext('2d', { willReadFrequently: true });
    for (const frame of frames) {
      g.clearRect(0, 0, S, S);
      body(g, d.speciesId, false, S / 2, FOOT, 1, frame, flip);
      const { data } = g.getImageData(0, 0, S, S);
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (data[(y * S + x) * 4 + 3] > 100) { widen(rows, y, x); widen(cols, x, y); }
    }
    const k = FARM_SCALE * 1.12; // 화면에서 도트를 정수 배율로 맞추며 최대 12%까지 커진다 (pixel-scale.js snapScale)
    const at = (x, y) => ({ x: (x - S / 2) * k, y: (y - FOOT) * k });
    // 도트 두 칸마다 한 점이면 충분하다(위 여유가 더 크다)
    const points = [...rows].filter(([y]) => y % 2 === 0).flatMap(([y, [l, r]]) => [at(l, y), at(r, y)])
      .concat([...cols].filter(([x]) => x % 2 === 0).flatMap(([x, [t, b]]) => [at(x, t), at(x, b)]));
    points.sort((m, n) => Math.hypot(n.x, n.y) - Math.hypot(m.x, m.y)); // 먼 점부터 보면 벗어난 자리를 빨리 걸러낸다
    eatOutlines.set(key, points);
    return points;
  }
  board.bodyHeight = (p) => bodySize(p).height;
  board.bodyHalfWidth = (p) => bodySize(p).half;
  board.onLand = (uid, up) => globalThis.ChampSound?.play(up ? 'landUp' : 'land');
  // 원작 상태7 진입: 놓거나 던지면 스트레스 +1, 위로 던졌으면 그대로 (0x0211CAE4)
  board.onThrow = (uid, up) => { if (!digi(uid)) return; save = C.dropped(save, uid, up); persist(); };
  board.onGrab = (uid) => { feeding.delete(uid); petTicked.clear(); }; // 프레임 사이에 빠르게 드롭해도 먼 먹이를 소비하지 않는다. 새로 누르면 쓰다듬은 시간 기록을 비운다
  const pettingNow = () => { const uid = board.pressingUid?.(); if (uid == null) return new Set(); petTicked.add(uid); return new Set([uid]); };
  board.onPet = (index) => {
    const p = view.team[index];
    const credit = !!p && !petTicked.has(p.uid);
    petTicked.clear();
    const r = p && C.pet(save, p.uid, Math.random, credit);
    if (!r) return;
    save = r.save;
    // 알은 손으로 톡톡 두드린다. 세 번이면 다음 분에 부화 (원본 탭 메시지 0x7E)
    if (r.ok&&digi(p.uid)?.isEgg) toast(r.message);
    // 깨우기는 쓰다듬기가 아니다(원본 두드림 0x7E). 덜 자고 깨면 기분이 나쁘다는 글도 이 안내로 보인다
    else if (r.awakened) { toast(r.message); log(r.message); }
    else if (r.ok&&!C.isSleeping(digi(p.uid))) startCareFx('pet', p, true);
    else if(r.ok)toast(r.message);
    if (r.soothed) log(r.message);
    showForecast(digi(p.uid));
    render();
    persist();
  };
  // 진화 예고 (원작 txt_list 13 '[이름](은)는 [진화체]으로 진화할 듯 하다.'): 훈련한 뒤 처음 만질 때, '진화 조건 가림'을 켠 때만
  function showForecast(d) {
    if (!d || d.isEgg || C.isSleeping(d) || !forecastReady.delete(d.uid) || !evoHidden()) return;
    for (const to of C.evolutionForecast(d, C.tamerRank(save))) {
      const name = C.getSpecies(to).name, c = (name.charCodeAt(name.length - 1) - 0xac00) % 28;
      const t = `${nameOf(d)}(은)는 ${name}${c && c !== 8 ? '으로' : '로'} 진화할 듯 하다.`;
      toast(t); log(t);
    }
  }
  // 육각 칸을 키우기 전(사육장 960x560)의 저장 좌표를 새 월드 크기로 옮긴다
  if (view.farmWorld !== 2) {
    const kx = board.world.w / 960, ky = board.world.h / 560;
    for (const o of [...view.team, ...view.foods, ...view.poops]) {
      o.x *= kx;
      o.y *= ky;
      if ('target' in o) o.target = o.x;
    }
    view.farmWorld = 2;
  }
  if (retiredField) {
    board.sendHome(new Set(retiredField.moved));
    const home = board.homePoint();
    if (home) for (const o of retiredField.items) Object.assign(o, { x: home.x, y: home.y, cageId: home.cageId, cagePosition: home.cagePosition });
    retiredField = null;
  }
  // 카메라보다 큰 월드의 좌표를 옛 960x560 범위로 잘라내지 않는다.
  view.foods = C.restoreFloorFood(save, view.foods, board.roam);
  // 예전 버그로 케이지 밖(잠긴 칸·빈 칸)에 놓인 먹이는 아무도 먹지 못하니 거둬서 재고로 돌린다 (바닥 먹이는 재고에서 예약된 몫)
  const strayFood = view.foods.filter((f) => !board.cageAt(f)).length;
  if (strayFood) { view.foods = view.foods.filter((f) => board.cageAt(f)); log(`케이지 밖에 놓였던 먹이 ${strayFood}개를 가방으로 돌려놓았습니다.`); }
  syncTeam();
  board.canPinch = () => !selectedItem; // 도구를 든 동안은 두 손가락 확대를 쓰지 않는다
  // 휴대폰을 돌리면 사육장 크기가 바뀌므로 터치 화면 처음 배율을 다시 맞춘다
  window.matchMedia?.('(orientation: portrait)')?.addEventListener?.('change', () => setTimeout(() => board.centerLayout(), 300));
  fitFarmWidth();
  board.centerLayout();
  // 도구 줄은 원작처럼 사육장 화면 안 아래쪽에 겹쳐 둔다 (휠이 확대·축소라 화면 밖 버튼은 쓰기 불편하다)
  document.querySelector('.canvas-wrap').append($('#tray'));
  // 오른쪽 정보 패널은 탭으로 한 번에 한 묶음만 보여 준다 (세로 스크롤을 줄이려고)
  const aside = document.querySelector('aside');
  document.querySelectorAll('.side-tabs button').forEach((b) => {
    b.onclick = () => {
      // 패널을 교체한 뒤 scrollTop을 쓰면 새 조건 목록이 들어오기 전에
      // 빈 패널의 레이아웃부터 강제로 계산한다. 이전 목록에서 먼저 초기화한다.
      aside.querySelector('.side-body').scrollTop = 0;
      aside.dataset.pane = b.dataset.pane;
      document.querySelectorAll('.side-tabs button').forEach((x) => x.classList.toggle('on', x === b));
      if (b.dataset.pane === 'evo') {
        evoOpened = true;
        aside.classList.remove('evo-prepared');
        const d = current();
        if (d) renderEvolutionHints(d, C.tamerRank(save));
      }
      if (b.dataset.pane === 'log') {
        const j = $('#journal');
        j.scrollTop = j.scrollHeight;
      }
    };
  });
  // 가로 휴대폰: 오른쪽 정보 칸을 접고 펼 수 있게 (형규 지정 2026-12-20). 보이는 것은 CSS가 가로 휴대폰에서만 보여 준다
  {
    const SIDE_KEY = 'champion-side-collapsed';
    const setSide = (on) => { document.body.classList.toggle('side-collapsed', on); try { localStorage.setItem(SIDE_KEY, on ? '1' : ''); } catch {} };
    try { if (localStorage.getItem(SIDE_KEY)) document.body.classList.add('side-collapsed'); } catch {}
    const fold = document.createElement('button');
    fold.type = 'button'; fold.id = 'side-fold'; fold.className = 'side-fold'; fold.textContent = '▶'; fold.title = '정보 칸 접기'; fold.setAttribute('aria-label', '정보 칸 접기');
    fold.onclick = () => setSide(true);
    document.querySelector('.side-tabs')?.append(fold);
    const open = document.createElement('button');
    open.type = 'button'; open.id = 'side-open'; open.className = 'side-open quiet'; open.textContent = '◀ 정보'; open.title = '정보 칸 펼치기';
    open.onclick = () => setSide(false);
    document.querySelector('.world-top')?.append(open);
  }
  initFarmInput();
  tipMail('welcome', '디지몬 챔피언십에 참가하게 된 것을 환영합니다!\n디지에그가 곧 부화합니다. 고기를 선택한 뒤 바닥을 터치해 놓고, 똥은 눌러서 치워 주세요.\n22시가 되면 하루가 끝납니다.');

  $('#training-info').onclick=()=>{if(!battle&&!hunt)trainingMenu();};
  document.querySelectorAll('[data-action]').forEach((b) => (b.onclick = () => act(b.dataset.action)));
  // 디지몬 이름 붙이기 (형규 지정 2026-12-25, 최대 C.DIGIMON_NAME_MAX글자 — 원작 이름 입력 자판 8글자). 빈 칸이면 종 이름으로
  // opts.caught: 사냥에서 막 잡아 온 디지몬 (형규 지정 2026-12-26). 창이 열린 동안 게임 시간은 멈춘다(#modal 열림 = 시계 정지)
  function renameMenu(target, opts = {}) {
    const d = target?.uid !== undefined ? target : current();
    if (!d || d.isEgg) return;
    const species = C.getSpecies(d.speciesId).name;
    // 받침이 있으면 '을', 없으면 '를'
    const obj = (w) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return c >= 0 && c < 11172 && c % 28 ? '을' : '를'; };
    const intro = opts.caught
      ? `사냥에서 ${esc(species)}${obj(species)} 데려왔습니다!${opts.left ? ` (이름 지을 디지몬 ${opts.left}마리 남음)` : ''} 이름을 ${C.DIGIMON_NAME_MAX}글자까지 적어 주세요. 그냥 닫거나 비워 두면 종 이름 그대로입니다. 이름 짓는 동안 시간은 멈춥니다.`
      : `${esc(species)}에게 붙일 이름을 ${C.DIGIMON_NAME_MAX}글자까지 적어 주세요. 비워 두면 종 이름으로 돌아갑니다. 진화해도 이름은 그대로입니다.`;
    showModal(opts.caught ? '새 디지몬 이름 짓기' : '이름 붙이기', `<p class="hint">${intro}</p>
      <label class="rename-field">이름 <input id="rename-input" maxlength="${C.DIGIMON_NAME_MAX * 2}" value="${esc(d.nick ?? '')}" placeholder="${esc(species)}" autocomplete="off" spellcheck="false"></label>
      <p id="rename-count" class="hint" role="status"></p>`, 'DIGIMON', '이름 정하기');
    const input = $('#rename-input'), count = $('#rename-count');
    const show = () => { const n = [...input.value.trim()].length; count.textContent = `${n}/${C.DIGIMON_NAME_MAX}글자${n > C.DIGIMON_NAME_MAX ? ' · 너무 깁니다' : ''}`; $('#modal-ok').disabled = n > C.DIGIMON_NAME_MAX; };
    input.oninput = show; show();
    const apply = () => {
      const r = C.renameDigimon(save, d.uid, input.value);
      if (!r.ok) { toast(r.message); return; }
      save = r.save; persist(); log(r.message); closeModal(); render();
    };
    input.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); if (!$('#modal-ok').disabled) apply(); } };
    $('#modal-ok').onclick = apply;
    setTimeout(() => { input.focus(); input.select(); }, 0);
  }
  // 챔피언십 우승 보상: 지금 보고 있는 디지몬의 개체값 하나를 한 단계 올린다 (형규 지정 2027-01-01, core champion-reward.ts)
  // mega: 궁극체 이력(5종·10종)으로 받은 횟수로, 그 디지몬에게만 쓴다 (형규 지정 2027-01-02, core mega-log.ts)
  function potentialPickMenu(mega = false) {
    const d = current(), left = mega ? C.megaPicksLeft(d) : C.championPicksLeft(save);
    if (!d || d.isEgg || !left) return;
    const rows = C.STAT_KEYS.map((k) => {
      const p = d.potential?.[k], next = C.raisedPotential(p), base = C.statBounds(d.speciesId, k).max, cap = C.digimonBounds(d, d.speciesId, k).max;
      const tag = (g) => `<em class="potential potential-${g}">${g}</em>`;
      return `<button type="button" data-pick-stat="${k}" aria-pressed="false" ${next === null ? 'disabled' : ''}><b>${C.STAT_LABEL[k]} ${tag(C.potentialGrade(p))}${next === null ? '' : ` → ${tag(C.potentialGrade(next))}`}</b><small>${next === null ? '이미 가장 높은 등급입니다' : `훈련 최대치 ${cap} → ${C.potentialCap(base, next, k)}`}</small></button>`;
    }).join('');
    showModal('개체값 올리기', `<p class="hint"><b>${esc(nameOf(d))}</b>의 개체값 하나를 골라 한 단계 올립니다. 남은 횟수 ${left}회. 훈련으로 올릴 수 있는 최대치가 늘고, 진화하거나 디지에그가 되어도 남습니다.</p>
      <div class="menu-list two">${rows}</div><p class="hint">올린 뒤에는 되돌릴 수 없습니다. ${mega ? '이 횟수는 여러 궁극체를 거친 이 디지몬에게만 쓸 수 있습니다.' : '다른 디지몬을 올리려면 창을 닫고 그 디지몬을 고르세요.'}</p>`, mega ? 'MEGA LOG' : 'CHAMPION', '올리기');
    let key = null;
    const ok = $('#modal-ok');
    ok.disabled = true;
    for (const b of $('#modal-body').querySelectorAll('[data-pick-stat]')) b.onclick = () => {
      key = b.dataset.pickStat;
      for (const x of $('#modal-body').querySelectorAll('[data-pick-stat]')) x.setAttribute('aria-pressed', String(x === b));
      ok.disabled = false;
    };
    ok.onclick = () => {
      const after = key && (mega ? C.raiseMegaPotential : C.raisePotential)(save, d.uid, key);
      if (!after || after === save) return;
      save = after; persist();
      const text = `${nameOf(d)}의 ${C.STAT_LABEL[key]} 개체값이 ${C.potentialGrade(save.digimon.find((x) => x.uid === d.uid).potential[key])}(으)로 올랐다!`;
      log(text); toast(text); closeModal(); render();
    };
  }
  $('#stats')?.addEventListener('click', (e) => { 
    const pick = e.target.closest?.('[data-potential-pick]');
    if (pick) potentialPickMenu(pick.dataset.potentialPick === 'mega');
    else if (e.target.closest?.('[data-mega-log]')) megaLogMenu();
  });
  const megaRewardText = (r) => [r.percent ? `능력치 +${r.percent}%` : '', r.pick ? '개체값 올리기 1회' : ''].filter(Boolean).join(', ');
  function megaNextText(kinds) { const next = C.nextMegaReward(kinds); return next ? `${next.at}종: ${megaRewardText(next)}` : '보상을 모두 받았습니다'; }
  function megaLogNews(name, kinds) {
    const got = C.nextMegaReward(kinds - 1), reward = got?.at === kinds ? megaRewardText(got) : '';
    log(`궁극체 이력 ${kinds}종째: ${name}${reward ? ` · ${reward}!` : ''}`);
    if (reward) toast(`궁극체 이력 ${kinds}종 · ${reward}`);
  }
  function routeMedalNews(id) {
    const name = C.getSpecies(id).name;
    log(`✦ ${name}의 진화 루트를 모두 채웠습니다! 도감에 문장이 붙습니다.`);
    toast(`${name} · 진화 루트 완성!`);
  }
  // 궁극체 이력 창: 이 디지몬이 거친 궁극체와 보상 표 (형규 지정 2027-01-02, 웹판)
  function megaLogMenu() {
    const d = current(), kinds = d ? C.megaCount(d) : 0;
    if (!kinds) return;
    const rows = [];
    for (let r = C.nextMegaReward(0); r; r = C.nextMegaReward(r.at)) rows.push(r);
    showModal('궁극체 이력', `<p class="hint"><b>${esc(nameOf(d))}</b>이(가) 지금까지 거친 궁극체 <b>${kinds}종</b>입니다. 디지에그로 돌아가 다른 궁극체로 키우면 늘어납니다. 보상은 이 디지몬에게만 적용됩니다.</p>
      <div class="mega-log-list">${d.megas.map((id) => `<figure>${window.dexPortraitHtml?.(id, { fit: [88, 72, 2] }) ?? ''}<figcaption>${esc(C.getSpecies(id).name)}</figcaption></figure>`).join('')}</div>
      <div class="mega-tiers" aria-label="테두리 단계">${C.MEGA_TIERS.map((t, i) => { const last = (C.MEGA_TIERS[i + 1]?.from ?? 0) - 1; return `<span data-mega-tier="${t.id}"${t === C.megaTier(kinds) ? ' aria-current="true"' : ''}><b>${t.name}</b><small>${last < 0 ? `${t.from}종~` : last === t.from ? `${t.from}종` : `${t.from}~${last}종`}</small></span>`; }).join('')}</div>
      <ol class="mega-log-rewards">${rows.map((r) => `<li class="${kinds >= r.at ? 'done' : ''}"><b>${r.at}종</b><span>${megaRewardText(r)}</span><em>${kinds >= r.at ? '✓ 받음' : `${r.at - kinds}종 남음`}</em></li>`).join('')}</ol>
      <p class="hint">조그레스한 디지몬은 함께 있는 동안 몸과 짝 가운데 이력이 많은 쪽의 능력치 보상을 받습니다.</p>`, 'MEGA LOG', '닫기');
  }
  $('#rename')?.addEventListener('click', () => renameMenu());
  // 유대 (형규 지정 2026-12-29): 늘 보이지 않고 이름 옆 하트를 누르면 수치를 보인다. 원작은 유대를 화면에 보이지 않는다(웹판 표시)
  let bondOpenUid = null;
  function bondView(d) {
    const btn = $('#bond-btn'), pop = $('#bond-pop');
    if (!btn || !pop) return;
    btn.hidden = !d;
    const open = !!d && bondOpenUid === d.uid;
    btn.setAttribute('aria-expanded', String(open));
    pop.hidden = !open;
    if (!open) return;
    // 웹판 연장 조건: 유대 70 + 세대별 배틀 수 (형규 지정 2026-12-30, 규칙은 C.canExtendByBond)
    const v = d.bond ?? 0, needB = C.EXTEND_BATTLES[C.getSpecies(d.speciesId).stage] ?? 0, ok = C.canExtendByBond(d);
    const need = `유대 ${C.BOND.extend}${needB ? ` · 배틀 ${needB}회` : ''}`;
    setHtml('#bond-pop', `<b>유대 ${v}</b><small> / ${C.BOND.max}</small><span class="bond-bar"><i style="width:${v}%"></i><em style="left:${C.BOND.extend}%"></em></span>`
      + `<small class="bond-note">${d.lifeExtended ? '이번 세대는 이미 수명이 늘어났습니다.' : ok ? '수명이 다할 때 한 번 늘어날 수 있습니다.' : `${need} 이상이면 수명이 다할 때 한 번 늘어납니다${needB ? ` (지금 배틀 ${d.battles}회)` : ''}.`}</small>`);
  }
  $('#bond-btn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    const d = current();
    bondOpenUid = d && bondOpenUid !== d.uid ? d.uid : null;
    bondView(d && !d.isEgg ? d : null);
    globalThis.ChampSound?.play('menu');
  });
  document.addEventListener('click', (e) => {
    if (bondOpenUid === null || e.target.closest?.('#bond-pop,#bond-btn')) return;
    bondOpenUid = null;
    const pop = $('#bond-pop'); if (pop) pop.hidden = true;
    $('#bond-btn')?.setAttribute('aria-expanded', 'false');
  });
  // 사냥에서 잡아 온 디지몬 이름 짓기 (형규 지정 2026-12-26): 사냥을 마치면 목록에 넣고, 사육장이 한가할 때(창·메일·하루 마감·
  // 진화 연출·케이지 편집이 없을 때) 한 마리씩 이름 창을 띄운다. 창이 열린 동안만 게임 시간이 멈춘다
  function askCaughtName() {
    if (!pendingNames.length || titleOpen || battle || hunt || mailOpen || dayEnding || board.editing || $('#modal').open || window.evolutionScene?.busy) return;
    while (pendingNames.length) {
      const uid = pendingNames.shift();
      const d = save.digimon.find((x) => x.uid === uid);
      if (!d || d.isEgg || d.nick) continue;
      renameMenu(d, { caught: true, left: pendingNames.length });
      return;
    }
  }
  // 능력치 옆 개체값 글자를 누르면(PC 클릭·휴대폰 터치) 실제 최대치를 알림으로 보여 준다
  const potentialTip = (e) => {
    const tag = e.target.closest?.('[data-potential-tip]');
    if (!tag || (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    toast(tag.dataset.potentialTip);
  };
  $('#stats')?.addEventListener('click', potentialTip);
  $('#stats')?.addEventListener('keydown', potentialTip);
  // 육성 화면 오른쪽 '타이틀' 칸의 참가 체크 (형규 지정 2026-12-21: 배틀 메뉴가 아니라 여기서 체크)
  $('#sched-season').addEventListener('click', (e) => {
    const b = e.target.closest('[data-sched-step]');
    if (!b) return;
    const now = C.dateOf(save.clock).season;
    schedSeason = (((schedSeason ?? now) + +b.dataset.schedStep) % 4 + 4) % 4;
    globalThis.ChampSound?.play('menu');
    render();
  });
  const toggleSchedDetail = (e) => {
    if (e.target.closest('[data-title-check]')) return;
    const li = e.target.closest('[data-sched-open]');
    if (!li) return;
    schedOpen = schedOpen === li.dataset.schedOpen ? null : li.dataset.schedOpen;
    globalThis.ChampSound?.play('menu');
    render();
  };
  $('#schedule').addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleSchedDetail(e); } });
  $('#schedule').addEventListener('click', (e) => {
    const b = e.target.closest('[data-title-check]');
    if (!b) return toggleSchedDetail(e);
    save = C.toggleTitleCheck(save, b.dataset.titleCheck);
    globalThis.ChampSound?.play('menu');
    persist();
    render();
  });
  $('#partner-tabs').onclick = (e) => {
    const b = e.target.closest('[data-partner]');
    if (b) {
      view.selected = +b.dataset.partner;
      const p = view.team[view.selected];
      board.centerLayout();
      render();
      persist();
    }
  };
  $('#modal-ok').onclick = closeModal;
  $('#close-modal').onclick = () => { globalThis.ChampSound?.play(SCENE_MODAL.has($('#modal-kicker').textContent) ? 'back' : 'cancel'); closeModal(); }; // 원작 닫기 UI_SE_015_2, 장면의 '돌아간다' UI_SE_006_2
  $('#modal').addEventListener('cancel', (e) => {
    e.preventDefault();
    if (winnerScene) return winnerScene.skip(); // 우승 화면이 떠 있으면 그것만 넘긴다
    if ($('#modal').classList.contains('tamer-name-modal')) return; // 테이머 이름은 꼭 정한다
    closeModal();
  });
  // 세 화면은 열 때마다 본문을 새로 만든다. 닫힌 뒤에도 마지막 캔버스와 버튼의
  // 이벤트 함수가 본문·ID 캐시·공용 확인 버튼을 통해 남지 않도록 한다.
  function releaseSceneModal() {
    const kind = $('#modal-kicker').textContent;
    if (!['HUNT', 'SHOP', 'BATTLE ENTRY', 'AUTO BATTLE', 'TITLE MATCH RESULT'].includes(kind)) return;
    $('#modal-ok').onclick = closeModal;
    globalThis.releaseShopRows?.();
    $('#modal-body').replaceChildren();
    for (const [id, node] of byId) if (!node.isConnected) byId.delete(id);
  }
  // 창이 닫히면 메뉴 창의 배경곡을 내리고 기본 화면 곡으로 돌아간다
  $('#modal').addEventListener('close', () => { if (tutorialChain) setTimeout(checkTutorialChain, 0); });
  $('#modal').addEventListener('close', () => {
    if ($('#modal').open) return;
    huntPrep?.destroy();
    huntPrep=null;
    releaseSceneModal();
    globalThis.ChampSound?.setMenu?.(null);
  });
  $('#pause').onclick = () => {
    paused = !paused;
    $('#pause').textContent = paused ? '▶ 다시 진행' : 'Ⅱ 일시 정지';
  };
  // 다음 날로: 남은 낮 시간을 1분씩 한꺼번에 처리하고(배고픔·진화·안내 편지 등은 그대로 일어나고, 배틀 신청·매입 제안은 굴리지 않는다) 하루 마감을 연다
  $('#next-day').onclick = () => {
    if (battle || titleOpen || dayEnding || board.editing || huntPractice) return;
    if (hunt) endHunt('다음 날로 넘김');
    leaveFarm(); // 원작은 하루가 끝나면 사육장 장면이 바뀌어 훈련이 끝난다
    // 넘기는 동안은 디지몬이 움직이지 않으므로 똥 자리는 지금 서 있는 칸만 본다(poopReady)
    skippingDay = true;
    try {
    for (let i = 0; i < 2 * 1440 && !dayEnding; i++) {
      syncTeam();
      const dirtyCages = view.foods.filter((f) => f.kind === 'rotten').map((f) => f.cageId ?? '');
      const r = C.tickFarm(save, undefined, false, dirtyCages, undefined, 'animation', poopReady, autoCareCtx());
      save = r.save;
      r.events.forEach(logEvent);
      spoilFoods();
      checkSchedule({ skipping: true });
    }
    } finally { skippingDay = false; }
    clock = 0;
    render();
    persist();
  };
  // 진화 조건 가리기 (임시 옵션, 형규 지정 2026-12-29): 이 기기에만 저장. 켜면 진화 칸의 조건이 ???로 보인다.
  // 경로별 공개 규칙(docs/roadmap.md '진화 조건 숨기기')이 정해지기 전 시험용이다.
  const HIDE_EVO_KEY = 'champion-hide-evo';
  function evoHidden() { try { return localStorage.getItem(HIDE_EVO_KEY) === '1'; } catch { return false; } }
  function syncEvoToggle() {
    const on = evoHidden();
    globalThis.document?.querySelectorAll?.('[data-evo-hide-toggle]').forEach((b) => { b.textContent = on ? '진화 조건 가림' : '진화 조건 보임'; b.setAttribute('aria-pressed', String(on)); });
  }
  document.addEventListener('click', (e) => {
    if (!e.target?.closest?.('[data-evo-hide-toggle]')) return;
    try { localStorage.setItem(HIDE_EVO_KEY, evoHidden() ? '0' : '1'); } catch { /* 저장 못 하면 그대로 */ }
    syncEvoToggle();
    globalThis.ChampSound?.play('menu');
    render();
  });
  // 진화 조건 가리기를 한 번 묻는다 (형규 지정 2026-12-29, 튜토리얼 안내를 기존 유저에게 한 번 물은 것처럼).
  // 새 게임·기존 저장 모두, 이 기기에서 아직 고른 적이 없으면 다른 창(패치·메일·튜토리얼 안내)이 끝난 뒤 묻는다.
  // 닫기(기본)는 '보임'으로 정한 것으로 본다. 다음 접속까지 기회가 없으면 그때 다시 묻는다.
  const HIDE_EVO_ASKED = 'champion-hide-evo-asked';
  function askEvoHideOnce(tries = 0) {
    let asked = false;
    try { asked = localStorage.getItem(HIDE_EVO_ASKED) === '1' || localStorage.getItem(HIDE_EVO_KEY) !== null; } catch { return; }
    if (asked) return;
    const busy = !!document.querySelector('dialog[open]') || !$('#title-screen').hidden || !$('#mail').hidden || tutorial?.active || !!hunt || !!battle || !!huntPractice || tutorialChain;
    if (busy) { if (tries < 300) setTimeout(() => askEvoHideOnce(tries + 1), 2000); return; }
    const choose = (hide) => {
      try { localStorage.setItem(HIDE_EVO_KEY, hide ? '1' : '0'); localStorage.setItem(HIDE_EVO_ASKED, '1'); } catch { /* 저장 못 하면 다음에 다시 */ }
      syncEvoToggle();
      render();
    };
    showModal('진화 조건을 보여 줄까요?', `<p>디지몬이 어떤 조건으로 진화하는지 진화 칸에 모두 보여 드릴 수 있습니다.</p>
<p>원작처럼 조건을 가리고 직접 찾아가며 키울 수도 있습니다. 가리면 진화 칸의 조건이 <b>???</b>로 보입니다. 절반을 채우면 노란색, 다 채우면 녹색으로 바뀌며 내용이 열립니다. 진화 예고와 궁극체 힌트 편지도 받을 수 있습니다.</p>
<p class="hint">옵션 → 게임에서 언제든 바꿀 수 있습니다.</p>
<div class="tbtn-row"><button type="button" class="tbtn small yellow" data-evo-ask="show">조건 보기</button><button type="button" class="tbtn small blue" data-evo-ask="hide">조건 가리기 (원작처럼)</button></div>`, 'TAMER GUIDE', '나중에 옵션에서 정하기');
    const body = $('#modal-body');
    body.querySelector('[data-evo-ask="show"]').onclick = () => { choose(false); closeModal(); };
    body.querySelector('[data-evo-ask="hide"]').onclick = () => { choose(true); closeModal(); };
    $('#modal-ok').onclick = () => { choose(false); closeModal(); };
  }
  // 테이머 이름 (형규 지정 2027-01-02): 새 게임은 시작할 때, 이름이 없는 기존 저장은 이어할 때 한 번 꼭 정한다. 정한 뒤 after를 부른다.
  // 묻는 글은 원작 첫 편지(mail_text 92). 다른 창(하루 마감 등)이 열려 있으면 닫힐 때까지 기다린다
  function askTamerName(after) {
    if (save.tamerName) return after?.();
    if (titleOpen) return; // 기다리는 사이 시작 화면으로 돌아갔다
    if (document.querySelector('dialog[open]') || dayEnding) return void setTimeout(() => askTamerName(after), 500);
    let old = ''; try { old = JSON.parse(localStorage.getItem('champion-link-v1') || '{}')?.tamer || ''; } catch { /* 없음 */ }
    showModal('테이머 등록', `<p>${esc(C.mailText(92)).replace(/\n/g, ' ')}</p>
      <label class="rename-field">이름 <input id="tamer-input" maxlength="${C.TAMER_NAME_MAX * 2}" value="${esc([...old].slice(0, C.TAMER_NAME_MAX).join(''))}" autocomplete="off" spellcheck="false"></label>
      <p id="tamer-count" class="hint" role="status"></p>
      <p class="hint">나중에 옵션 → 테이머 정보에서 <b>한 번</b> 바꿀 수 있습니다.</p>`, 'TAMER', '이름 정하기');
    $('#modal').classList.add('tamer-name-modal');
    $('#close-modal').disabled = true;
    const input = $('#tamer-input'), count = $('#tamer-count');
    const show = () => { const n = [...input.value.trim()].length; count.textContent = `${n}/${C.TAMER_NAME_MAX}글자${n > C.TAMER_NAME_MAX ? ' · 너무 깁니다' : ''}`; $('#modal-ok').disabled = !n || n > C.TAMER_NAME_MAX; };
    input.oninput = show; show();
    const apply = () => {
      const r = C.setTamerName(save, input.value);
      if (!r.ok) return toast(r.message);
      save = r.save; persist(); log(r.message);
      $('#modal').classList.remove('tamer-name-modal');
      closeModal(); render();
      after?.();
    };
    input.onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); if (!$('#modal-ok').disabled) apply(); } };
    $('#modal-ok').onclick = apply;
    setTimeout(() => { input.focus(); input.select(); }, 0);
  }
  // 옵션 → 테이머 정보: 이름과 변경권. 바꾸기를 누르면 입력 칸이 열리고, 저장하면 변경권 한 장을 쓴다
  function renderTamerOptions(box, message = '') {
    const left = save.tamerRenames ?? 0;
    box.hidden = titleOpen || !!hunt || !!battle || !save.tamerName;
    if (box.hidden) return;
    box.innerHTML = `<h3>테이머 정보</h3>
      <div class="opt-line"><b>${esc(save.tamerName)}</b><button type="button" class="opt-btn" data-tamer-edit ${left > 0 ? '' : 'disabled'}>이름 바꾸기</button><span class="opt-note">이름 변경권 ${left}장${left > 0 ? '' : ' · 이미 썼습니다'}</span></div>
      <div class="tamer-rename" hidden><input type="text" maxlength="${C.TAMER_NAME_MAX * 2}" value="${esc(save.tamerName)}" aria-label="새 테이머 이름" autocomplete="off" spellcheck="false"><button type="button" class="opt-btn" data-tamer-save>변경권 쓰고 바꾸기</button><button type="button" class="opt-btn" data-tamer-cancel>취소</button></div>
      <div class="opt-line"><span>테이머 코드 <b>${friends?.code ? window.TamerNet.show(friends.code) : '없음'}</b></span><span class="opt-note">${friends?.code ? '친구에게 알려 주면 메뉴 → 친구에서 추가할 수 있습니다' : '메뉴 → 친구에서 받을 수 있습니다'}</span></div>
      <p class="opt-note" role="status">${esc(message)}</p>`;
    const row = box.querySelector('.tamer-rename'), input = row.querySelector('input'), status = box.querySelector('[role=status]');
    box.querySelector('[data-tamer-edit]').onclick = () => { row.hidden = false; status.textContent = `${C.TAMER_NAME_MAX}글자까지. 바꾸면 변경권을 써서 다시 바꿀 수 없습니다.`; input.focus(); input.select(); };
    box.querySelector('[data-tamer-cancel]').onclick = () => renderTamerOptions(box);
    const apply = () => {
      const r = C.setTamerName(save, input.value);
      if (!r.ok) { status.textContent = r.message; return; }
      save = r.save; persist(); log(r.message); renderTamerOptions(box, r.message); friends?.sync();
    };
    box.querySelector('[data-tamer-save]').onclick = apply;
    input.onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); apply(); } };
  }
  // 상점 선택·사냥 지구본·배틀을 그대로 둔 채 그 위에 옵션만 연다.
  // 공용 창을 다시 그리거나 장면의 배경곡을 바꾸지 않는다. 음량 저장과 적용은 game-audio.js가 맡는다.
  const optionsDialog = $('#options-dialog');
  // Esc는 맨 위 창만 닫고 숫자·방향키는 뒤쪽 게임 도구에 전달하지 않는다.
  optionsDialog.addEventListener('keydown', (e) => e.stopPropagation());
  const OPTION_SOUNDS=[['volume','전체','모든 소리'],['music','배경음','배경곡·징글'],['sfx','효과음','육성·사냥·배틀'],['ui','시스템음','메뉴·버튼']];
  function openOptions(){
    const row=([key,name,hint])=>`<label class="opt-row"><span class="opt-name">${name}<small>${hint}</small></span><input type="range" min="0" max="100" step="1" data-volume="${key}" aria-label="${name} 음량"><output data-volume-out="${key}"></output></label>`;
    if (optionsDialog.open) return;
    const panel = optionsDialog.querySelector('.options');
    if (!panel.childElementCount) panel.innerHTML = `
      <section data-tamer-options hidden></section>
      <section data-local-records hidden></section>
      <h3>소리</h3>
      <div class="opt-line"><button type="button" class="opt-btn" data-sound-toggle aria-label="게임 소리">소리 켜짐</button><button type="button" class="opt-btn" data-sound-reset>소리 기본값</button></div>
      ${OPTION_SOUNDS.map(row).join('')}
      <div class="opt-line opt-steps"><button type="button" class="opt-btn" data-footstep-toggle aria-label="사냥 발소리"></button><span class="opt-note">사냥터 야생 디지몬 발소리 (켜면 효과음 음량을 따름)</span></div>
      <h3>화면</h3>
      <div class="opt-line"><button type="button" class="opt-btn" data-liquid-toggle></button><span class="opt-note">사냥터 물·용암 표현</span></div>
      <h3>게임</h3>
      <div class="opt-line"><button type="button" class="opt-btn" data-evo-hide-toggle></button><span class="opt-note">켜면 진화 조건이 ???로 가려지고, 키우면서 채운 만큼 색이 바뀌며 열립니다. 진화 예고와 힌트 편지도 옵니다</span></div>
      <div class="opt-line"><button type="button" class="opt-btn" data-battle-intro-toggle></button><span class="opt-note">짧게: 소환·중계 없이 READY!·FIGHT!만 (배틀 중 화면을 누르면 언제든 건너뜀)</span></div>
    `;
    if (typeof syncBattleIntroToggle === 'function') syncBattleIntroToggle();
    if (typeof syncEvoToggle === 'function') syncEvoToggle(); // 옵션 창만 떼어 시험할 때는 없음
    if (hunt) {
      hunt.rapidShot = null;
      globalThis.ChampSound?.setLoop?.('draw', false);
      globalThis.ChampSound?.setHunt?.(hunt.field.id, huntUsesNightMap(hunt.field), true);
    }
    globalThis.ChampSound?.refresh?.();
    window.HuntLiquid?.sync?.();
    const tamerBox = panel.querySelector('[data-tamer-options]');
    if (tamerBox && typeof renderTamerOptions === 'function') renderTamerOptions(tamerBox); // 옵션 창만 떼어 시험할 때는 없음
    const records = panel.querySelector('[data-local-records]');
    if (records) {
      records.hidden = !!(hunt || battle);
      const B = window.SaveBackup;
      const renderRecords = (message = '') => {
        records.innerHTML = '<h3>이 기기 저장</h3><div role="status"></div>';
        records.querySelector('[role=status]').textContent = message;
        function button(label, click) {
          const line = document.createElement('div'), btn = document.createElement('button');
          line.className = 'opt-line';
          btn.type = 'button';
          btn.className = 'opt-btn';
          btn.textContent = label;
          btn.onclick = click;
          line.append(btn);
          records.append(line);
          return line;
        }
        if (!titleOpen) button('지금 저장', () => {
          if (!writeLocal(true)) return renderRecords('저장 실패 · 브라우저 저장 공간을 확인하세요.');
          renderRecords(B.checkpoint(true) ? '이 기기에 저장하고 백업했습니다.' : '저장 완료 · 추가 백업 공간이 부족합니다.');
        });
        for (const r of B.recent()) {
          const line = button('내려받기', () => B.download(r.backup));
          line.append(B.describe(r.summary));
        }
        const note = document.createElement('p');
        note.className = 'opt-note';
        note.textContent = '육성 중 10분마다 최근 3개 보관 · 복구는 시작 화면에서 백업 파일을 불러오세요.';
        records.append(note);
      };
      if (!records.hidden) renderRecords();
    }
    optionsDialog.showModal();
    optionsDialog.scrollTop = 0;
  }
  document.addEventListener('click',(e)=>{
    if(!e.target?.closest?.('[data-open-options]'))return;
    globalThis.ChampSound?.play('menu');
    openOptions();
  });
  // ---------- 패치 내역 (웹판 기능, 형규 지정 2026-12-16) ----------
  // 내용은 web/patch-notes.js(PATCH_NOTES, 새 것이 위). 마지막으로 본 버전은 육성 기록과 따로 localStorage에 둔다(저장 형식 변경 없음)
  const PATCH_SEEN_KEY = 'champion-web-patch-seen';
  const latestPatch = window.PATCH_NOTES?.[0]?.version ?? '';
  function patchUnseen() {
    if (!latestPatch) return false;
    try { return localStorage.getItem(PATCH_SEEN_KEY) !== latestPatch; } catch { return false; }
  }
  function refreshPatchButtons() {
    const fresh = patchUnseen();
    document.querySelectorAll('[data-patch-notes]').forEach(b => {
      b.classList.toggle('patch-new', fresh);
      const v = b.querySelector('[data-patch-version]');
      if (v) v.textContent = latestPatch ? `v${latestPatch}` : '';
    });
  }
  function openPatchNotes() {
    const notes = window.PATCH_NOTES ?? [];
    const body = notes.length ? notes.map((n, i) => patchEntryHtml(n, i === 0)).join('') : '<p>아직 패치 내역이 없습니다.</p>';
    showModal('패치 내역', `<div class="patch-list">${body}</div>`, 'PATCH NOTES', '닫기');
    $('#modal').classList.add('patch-modal');
    try { localStorage.setItem(PATCH_SEEN_KEY, latestPatch); } catch {}
    refreshPatchButtons();
  }
  document.addEventListener('click', e => {
    if (!e.target?.closest?.('[data-patch-notes]')) return;
    globalThis.ChampSound?.play('menu');
    openPatchNotes();
  });
  refreshPatchButtons();
  // 접속 팝업 (형규 지정 2026-12-16, 새 방문자 포함): 올린 지 PATCH_POPUP_DAYS일 안의 패치가 있으면 접속할 때마다 띄운다.
  // 「닫기」는 이번 접속만 닫고, 「오늘 하루 보지 않기」는 오늘(이 기기 날짜) 같은 최신 버전이면 다시 띄우지 않는다. 새 버전이 나오면 다시 뜬다
  const PATCH_POPUP_DAYS = 7, PATCH_SNOOZE_KEY = 'champion-web-patch-snooze';
  const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  // 팝업에는 올린 지 PATCH_POPUP_DAYS일이 안 된 패치를 모두 새 것부터 보여 주고, 오래된 것부터 기간이 지나면 빠진다
  function recentPatchNotes(today = localDay()) {
    return (window.PATCH_NOTES ?? []).filter(n => {
      const age = (Date.parse(today) - Date.parse(n.date)) / 864e5;
      return age >= 0 && age < PATCH_POPUP_DAYS;
    });
  }
  function patchPopupDue(today = localDay()) {
    const recent = recentPatchNotes(today);
    if (!recent.length) return false;
    try { return localStorage.getItem(PATCH_SNOOZE_KEY) !== `${today}|${recent[0].version}`; } catch { return true; }
  }
  // 패치 글 강조 (형규 지정 2026-12-31): **핵심 단어**는 노란색, !!주의할 점!!은 붉은색. 글은 먼저 escape한다
  const patchItemHtml = (item) => esc(item)
    .replace(/\*\*(.+?)\*\*/g, '<b class="pn-key">$1</b>')
    .replace(/!!(.+?)!!/g, '<b class="pn-warn">$1</b>');
  const patchEntryHtml = (n, latest) => `<section class="patch-entry${latest ? ' latest' : ''}"><h3>v${esc(n.version)}${n.title ? ` · ${esc(n.title)}` : ''}<small>${esc(n.date)}${n.time ? ` ${esc(n.time)}` : ''}</small></h3><ul>${(n.items ?? []).map(item => `<li>${patchItemHtml(item)}</li>`).join('')}</ul></section>`;
  function showPatchPopup() {
    const recent = recentPatchNotes(), dlg = $('#patch-popup');
    $('#patch-popup-date').textContent = `최근 ${PATCH_POPUP_DAYS}일 · ${recent.length}개`;
    $('#patch-popup-list').innerHTML = recent.map((n, i) => patchEntryHtml(n, i === 0)).join('');
    const close = (snooze) => {
      if (snooze) { try { localStorage.setItem(PATCH_SNOOZE_KEY, `${localDay()}|${recent[0].version}`); } catch {} }
      if (dlg.open) dlg.close();
    };
    $('#patch-popup-close').onclick = () => close(false);
    $('#patch-popup-snooze').onclick = () => close(true);
    $('#patch-popup-all').onclick = () => { close(false); openPatchNotes(); };
    dlg.showModal();
    $('#patch-popup-list').scrollTop = 0;
    $('#patch-popup-close').focus();
    try { localStorage.setItem(PATCH_SEEN_KEY, latestPatch); } catch {}
    refreshPatchButtons();
  }
  if (patchPopupDue()) setTimeout(showPatchPopup, 0);
  // 플레이 가이드·단계별 안내 (tutorial.js, 형규 지정 2026-12-24). 예전 한 장짜리 도움말을 대신한다
  const tutorial = window.ChampTutorial?.create({
    showModal, $,
    modalOpen: () => !!document.querySelector('dialog[open]') || !$('#title-screen').hidden || !$('#mail').hidden || !!huntPractice,
    practice: window.TutorialPractice && { start: startRaisingPractice, care: startRaisingPractice, hunt: startHuntPractice, battle: startBattleTutorial },
    beginChain: () => { tutorialChain = true; },
  });
  document.querySelectorAll('[data-open-guide]').forEach((b) => (b.onclick = () => tutorial?.openGuide()));
  // 패널 곳곳의 '?' 단추: 그 내용을 다룬 가이드 장을 바로 연다 (다른 창이 열려 있을 때는 열지 않는다)
  document.addEventListener('click', (e) => {
    const b = e.target.closest?.('[data-guide-open]');
    if (!b || (farmInputBlocked() && !$('#modal').open)) return;
    e.preventDefault();
    tutorial?.openGuide(b.dataset.guideOpen);
  });
  // 메일함 (웹판, 형규 지정 2026-12-24): 읽은 원작 메일을 종류별로 다시 본다 (core mailArchive, 화면 mailbox-view.js)
  function openMailbox(kind = 'all') {
    if (farmInputBlocked() && !$('#modal').open) return toast('지금은 메일함을 열 수 없어요.');
    const html = window.mailboxHtml(C.mailArchive(save), { kind, dateOf: C.dateOf, totals: C.MAIL_KIND_TOTAL, esc });
    showModal('메일함', html, 'MAIL BOX', '닫기');
    $('#modal-body').querySelectorAll('[data-mail-kind]').forEach((b) => (b.onclick = () => openMailbox(b.dataset.mailKind)));
  }
  document.querySelectorAll('[data-open-mailbox]').forEach((b) => (b.onclick = () => openMailbox()));
  // 친구·친선 배틀 (friends-view.js, 0.77.1). 계정은 account-view.js가 game.js 뒤에 실행되므로 쓸 때 찾는다
  const friends = window.FriendsView?.create({ C, getSave: () => save, showModal, $, esc, nameOf, toast, log, battle: (friend) => battleMenu(false, friend), blocked: () => !!battle || !!hunt || titleOpen || board.editing });
  if (friends) window.ChampFriends = friends;
  // ---------- 타이틀 화면 (원작 title_menu 그림) ----------
  // 페이지를 열면 먼저 보인다. 닫기 전에는 게임 시간이 흐르지 않는다.
  let titleOpen = true;
  function closeTitle() {
    const el = $('#title-screen');
    globalThis.ChampSound?.play('start');
    el.classList.add('closing');
    setTimeout(() => (el.hidden = true), 350);
    titleOpen = false;
    lastTime = 0;
    leaveFarm(); // 이어하기: 지난번에 하던 훈련은 이어지지 않는다(원작도 사육장을 다시 열면 처음부터)
    checkSchedule(); // 하루 마감·경기 안내는 이어하기를 누른 뒤에 띄운다
    friends?.start(); // 친구 신청·도전 소식
  }
  function startNewGame() {
    farmHealth?.clear();
    endHunt();
    evolutionScene.clear();
    save = C.freshSave(Date.now());
    view = freshView();
    log('새 테이머 생활을 시작했습니다.');
    board.reset();
    render();
    persist();
  }
  (function initTitle() {
    const menu = $('#title-menu'), confirm = $('#title-confirm');
    if (!hadSave) {
      // 저장이 없으면 '이어하기' 자리에 바로 시작
      $('#title-continue').innerHTML = '<span class="ico">▶</span>시작하기';
      $('#title-new').hidden = true;
    }
    $('#title-continue').onclick = () => {
      const fresh = !hadSave;
      closeTitle();
      // 테이머 이름부터 정하고, 처음이면 안내 시작, 기존 저장이면 한 번만 묻는다
      askTamerName(() => { if (fresh) tutorial?.startForNewGame(); else tutorial?.offerOnce(); });
      setTimeout(askEvoHideOnce, 1500); // 진화 조건 가리기: 안내·튜토리얼이 끝난 뒤 한 번
    };
    $('#title-new').onclick = () => {
      menu.hidden = true;
      confirm.hidden = false;
      $('#title-no').focus();
    };
    $('#title-no').onclick = () => {
      confirm.hidden = true;
      menu.hidden = false;
    };
    $('#title-yes').onclick = () => {
      startNewGame();
      closeTitle();
      askTamerName(() => tutorial?.startForNewGame());
      setTimeout(askEvoHideOnce, 1500);
    };
    $('#title-help').onclick = () => $('#help').click();
    // 접속자 수(웹판 기능): 설정이 있을 때만 30분마다 접속 기록, 타이틀에 '최근 1시간 접속 n명'. 실패하면 표시만 숨긴다
    // 접속자 수는 게임 로그인 계정(구글·인증한 이메일)으로 센다 — 익명 로그인 폐지(형규 지정 2026-12-24). account-view.js는 game.js 뒤에 실행되므로 함수로 넘긴다
    window.ChampOnline = window.OnlineCount?.start({el: $('#title-online'), config: window.ONLINE_CONFIG, titleVisible: () => titleOpen, account: () => window.AccountView?.instance?.client});
    // 기록 백업(웹판 편의): 파일로 저장하거나, 백업 파일을 확인한 뒤 이 브라우저 기록을 바꾸고 다시 연다
    const B = window.SaveBackup, panel = $('#title-backup-panel'), text = $('#title-backup-text'), file = $('#title-backup-file');
    const backupDefault = text.innerHTML;
    let pending = null;
    const showMenu = () => { panel.hidden = true; menu.hidden = false; $('#title-backup').focus(); };
    $('#title-backup').onclick = () => {
      pending = null;
      text.innerHTML = backupDefault;
      $('#title-backup-confirm').hidden = true;
      $('#title-backup-save').disabled = !hadSave;
      menu.hidden = true; panel.hidden = false;
      $(hadSave ? '#title-backup-save' : '#title-backup-load').focus();
    };
    $('#title-backup-close').onclick = $('#title-backup-cancel').onclick = showMenu;
    $('#title-backup-save').onclick = () => {
      persist();
      const snap = B.snapshot();
      if (!snap) { text.textContent = '저장할 육성 기록이 없습니다.'; return; }
      B.download(snap);
      const sm = B.parse(JSON.stringify(snap)).summary;
      text.textContent = `파일로 저장했습니다: ${B.describe(sm)}`;
    };
    $('#title-backup-load').onclick = () => { file.value = ''; file.click(); };
    file.onchange = async () => {
      const f = file.files?.[0];
      if (!f) return;
      const r = B.parse(await f.text());
      if (!r.ok) { pending = null; $('#title-backup-confirm').hidden = true; text.textContent = r.reason; return; }
      pending = r.backup;
      text.innerHTML = `${esc(B.describe(r.summary))}<br>${hadSave ? '지금 이 브라우저의 기록은 지워지고 이 기록으로 바뀝니다.' : '이 기록으로 시작합니다.'}`;
      $('#title-backup-confirm').hidden = false;
      $('#title-backup-apply').focus();
    };
    $('#title-backup-apply').onclick = () => {
      if (!pending) return;
      skipPersist = true;
      B.apply(pending);
      location.reload();
    };
    $('#title-continue').focus();
  })();
  // 타이틀 왼쪽 그림: 원작 시설 그림을 떠 있는 육각 섬으로, 그 위에 디지몬, 앞에 오프닝의 구슬
  const titleArt = $('#title-art').getContext('2d');
  titleArt.imageSmoothingEnabled = false;
  const titleImages = Object.fromEntries(['field', 'gym', 'clinic', 'free'].map((k) => [k, Object.assign(new Image(), { src: `assets/facilities/${k}.png` })]));
  titleImages.orb = Object.assign(new Image(), { src: 'assets/ui/title_orb.png' });
  const ISLANDS = [
    { x: 175, y: 175, r: 105, img: 'field', mon: '아구몬', phase: 0 },
    { x: 470, y: 150, r: 95, img: 'gym', mon: '가오몬', phase: 1.7 },
    { x: 330, y: 330, r: 125, img: 'free', mon: '파피몬', phase: 3.1 },
  ];
  function hexPath(c, x, y, r, squash = 0.62) {
    c.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i * 60 + 30) * (Math.PI / 180);
      c[i ? 'lineTo' : 'moveTo'](x + r * Math.cos(a), y + r * Math.sin(a) * squash);
    }
    c.closePath();
  }
  function drawTitleArt(t) {
    const c = titleArt;
    c.clearRect(0, 0, 640, 560);
    for (const is of ISLANDS) {
      const y = is.y + Math.sin(t * 1.2 + is.phase) * 6;
      // 섬의 옆면(흙)
      for (let k = 34; k > 0; k -= 2) {
        hexPath(c, is.x, y + k, is.r);
        c.fillStyle = k > 20 ? '#5a3a22' : '#7a5230';
        c.fill();
      }
      // 윗면: 원작 시설 그림
      c.save();
      hexPath(c, is.x, y, is.r);
      c.clip();
      const im = titleImages[is.img];
      c.fillStyle = '#6aa04a';
      c.fill();
      if (im.complete && im.naturalWidth) c.drawImage(im, is.x - is.r * 1.1, y - is.r * 0.8, is.r * 2.2, is.r * 1.6);
      c.restore();
      hexPath(c, is.x, y, is.r);
      c.strokeStyle = '#ffffff88';
      c.lineWidth = 2;
      c.stroke();
      // 디지몬
      c.fillStyle = '#0005';
      c.beginPath();
      c.ellipse(is.x, y + 12, 26, 7, 0, 0, 7);
      c.fill();
      body(c, is.mon, false, is.x, y + 10 + Math.sin(t * 3 + is.phase) * 2, 2.6, Math.floor(t * 3 + is.phase) % 2, is.x > 320);
    }
    // 앞쪽 구슬 + 빛
    const orb = titleImages.orb, ox = 330, oy = 470, pulse = 1 + Math.sin(t * 2) * 0.05;
    const g = c.createRadialGradient(ox, oy, 10, ox, oy, 120 * pulse);
    g.addColorStop(0, '#9fe8ff88');
    g.addColorStop(1, '#9fe8ff00');
    c.fillStyle = g;
    c.beginPath();
    c.arc(ox, oy, 120 * pulse, 0, 7);
    c.fill();
    if (orb.complete && orb.naturalWidth) {
      const w = orb.naturalWidth * 1.3, h = orb.naturalHeight * 1.3;
      c.save();
      c.beginPath();
      c.ellipse(ox, oy, w * 0.36, h * 0.42, 0, 0, 7);
      c.clip();
      c.drawImage(orb, ox - w / 2, oy - h / 2, w, h);
      c.restore();
    }
  }

  $('#reset').onclick = () => {
    if (battle) return;
    showModal(
      '새로 시작할까요?',
      '<p>이 브라우저의 육성 기록이 모두 지워집니다.</p><button class="primary" id="confirm-reset" style="background:#ad654d">기록을 지우고 다시 시작</button>',
      'NEW GAME',
    );
    $('#confirm-reset').onclick = () => {
      startNewGame();
      closeModal();
    };
  };

  canvas.addEventListener('pointerdown', (e) => huntPointer('down', e));
  canvas.addEventListener('pointermove', (e) => huntPointer('move', e));
  canvas.addEventListener('pointerup', (e) => huntPointer('up', e));
  canvas.addEventListener('pointercancel', (e) => huntPointer('cancel', e));
  // 모바일에서 손가락이 캔버스 밖(장비 칸·안내창 등)에서 떨어져 캔버스가 'up'을 못 받아도 로프 잡기가 남지 않게 한다
  for (const type of ['pointerup', 'pointercancel']) {
    window.addEventListener(type, (e) => {
      if (hunt?.pull && (hunt.pull.pointerId === undefined || hunt.pull.pointerId === e.pointerId)) { const w = hunt.pull.w; hunt.pull = null; ropeReleased(w); }
    });
  }
  canvas.addEventListener('lostpointercapture', (e) => {
    if(hunt?.rapidShot && hunt.rapidShot.pointerId===e.pointerId)hunt.rapidShot=null;
  });
  canvas.addEventListener('pointerleave', () => { if(hunt)hunt.inspectScreen=null; });
  canvas.addEventListener('wheel', (e) => { if (hunt) huntWheel(e); }, { passive: false });
  // 게임 화면에서 우클릭해도 브라우저 메뉴가 뜨지 않게 (외부 피드백 2026-12-25 — 우클릭 끌기로 화면을 옮길 때 메뉴가 떴다)
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  // 사육장·케이지 편집 화면 키보드 이동 (웹판, 형규 지정 2026-12-25): WASD·방향키. 사냥은 아래 huntKeys가 따로 맡는다
  const farmKeys = new Set(), FARM_PAN_SPEED = 480; // 초당 화면 픽셀 (화면 너비 960의 절반)
  const farmPanBlocked = () => titleOpen || !!battle || !!hunt || mailOpen || dayEnding || $('#modal').open || document.hidden || !!window.evolutionScene?.busy || $('#options-dialog').open;
  function farmPan(dt) {
    if (!farmKeys.size) return;
    if (farmPanBlocked()) { farmKeys.clear(); return; }
    const has = (...k) => k.some((x) => farmKeys.has(x));
    const dx = (has('d', 'ArrowRight') ? 1 : 0) - (has('a', 'ArrowLeft') ? 1 : 0), dy = (has('s', 'ArrowDown') ? 1 : 0) - (has('w', 'ArrowUp') ? 1 : 0);
    if (!dx && !dy) return;
    const len = Math.hypot(dx, dy);
    board.panBy?.((dx / len) * FARM_PAN_SPEED * dt, (dy / len) * FARM_PAN_SPEED * dt);
  }
  window.addEventListener('keydown', (e) => {
    if (hunt || e.ctrlKey || e.metaKey || e.altKey || e.target?.closest?.('input,textarea,select,[contenteditable="true"]') || farmPanBlocked()) return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'w', 'a', 's', 'd'].includes(k)) { farmKeys.add(k); e.preventDefault(); }
  });
  window.addEventListener('keyup', (e) => farmKeys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key));
  window.addEventListener('blur', () => farmKeys.clear());
  window.addEventListener('keydown', (e) => {
    if (!hunt || e.ctrlKey || e.metaKey || e.altKey || e.target?.closest?.('input,textarea,select') || $('#modal').open) return;
    if(e.key==='Escape'&&hunt.cardOpen){closeHuntCard();e.preventDefault();return;}
    if(/^[1-5]$/.test(e.key)){selectHuntGear(hunt.items[Number(e.key)-1]);e.preventDefault();return;}
    if(e.key==='m'||e.key==='M'){openHuntMemory();e.preventDefault();return;}
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'w', 'a', 's', 'd'].includes(k)) { huntKeys.add(k); e.preventDefault(); }
  });
  window.addEventListener('keyup', (e) => huntKeys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key));
  window.addEventListener('blur', () => { huntKeys.clear(); if(hunt)hunt.rapidShot=null; });
  $('#tool-rope').onclick = () => setTool('rope');
  $('#tool-wire').onclick = () => setTool('wire');
  $('#tool-move').onclick = () => setTool('move');
  $('#tool-gear').onclick = () => setTool('gear');
  $('#gear-select').onchange = () => setTool('gear');
  $('#hunt-item-hud').onclick = e => {
    if(e.target.closest('[data-hunt-card]')){openHuntMemory();return;}
    const button=e.target.closest('[data-hunt-gear]');
    if(button&&!button.disabled)selectHuntGear(button.dataset.huntGear);
  };
  $('#hunt-leave').onclick = () => endHunt();

  function frame(now) {
    if (titleOpen) drawTitleArt(now / 1000);
    // 기본 화면 곡: 타이틀 SEQ_N_00, 케이지 편집·육성 SEQ_U_06 (ARM9 장면 표 0x020BD710)
    globalThis.ChampSound?.setBase?.(globalThis.ChampSound.cues?.sceneBgm?.[titleOpen ? 'title' : board.editing ? 'cageEdit' : 'farm']);
    if (selectedItem && farmInputBlocked()) clearItemTool();
    if (pendingNames.length) askCaughtName();
    // 화면이 느려도 게임 시계는 실제 경과 시간을 따른다. 움직임만 큰 프레임 간격을 제한한다.
    const elapsed = lastTime ? Math.min(C.OFFLINE_CAP_MINUTES / MINUTES_PER_SECOND, Math.max(0, (now - lastTime) / 1000)) : 0;
    const dt = Math.min(0.05, elapsed);
    lastTime = now;
    // 옵션을 보는 시간은 쌓지 않는다. 닫으면 배틀을 포함해 열기 전의 일시 정지 상태로 이어진다.
    // 타이틀이 화면을 모두 덮고 있다. 닫기 시작하는 첫 프레임부터 사육장을 그린다.
    if (!titleOpen && !document.hidden && !$('#options-dialog').open) {
      if (battle) {
        battleTick(dt);
        // 배틀 중에도 게임 시간은 육성과 같은 속도(원작 400ms/분)로 흐른다(형규 지정 2026-12-04, 예전에는 배틀 동안 멈춤).
        // 1.5배속이면 게임 시간도 1.5배로 흐른다(형규 지정 2026-12-29: 배속이 시간상 유리하지 않게, 한 배틀에 드는 게임 시간은 배속과 같다).
        // 일시 정지·결과 화면에서는 멈춘다. 사육장 변화(배고픔·똥 등)는
        // 배틀 화면이 닫힌 뒤 첫 프레임에 쌓인 분만큼 한꺼번에 처리한다(아래 while, '다음 날'과 같은 방식)
        if (battle && !battle.paused && !battle.state?.over && !battle.setup?.tutorial && !titleOpen && !dayEnding) clock += elapsed * speed * MINUTES_PER_SECOND * (globalThis.ChampBattleSpeed ?? 1);
      }
      // 메뉴 창이 열린 동안 게임 시간은 멈춘다(형규 지정 2026-12-14). 원작: 장면을 들어가고 나갈 때 시계를 멈추고(arm9 0x0207A2A4·0x0207A380 → 0x0207B004)
      // 다시 켜는 곳은 육성(overlay9_18)·사냥(overlay9_0 0x0211A21C)·배틀(overlay9_19 0x021136A0)뿐이다. 상점·도감·사냥터 지구본(overlay12)·케이지 편집(overlay15) 등은 시계가 멈춘 채로 돈다
      else if (!titleOpen && !paused && !board.editing && !mailOpen && !dayEnding && !$('#modal').open && (!window.evolutionScene?.busy || !!hunt)) {
        if (hunt) huntTick(dt);
        if (!huntPractice && (hunt || !window.ChampTutorial?.touring)) clock += elapsed * speed * MINUTES_PER_SECOND; // 튜토리얼과 화면 안내 중에는 시간이 흐르지 않는다
        let changed = false;
        while (clock+1e-8 >= C.CLOCK_STEP_MINUTES && !dayEnding && (!window.evolutionScene?.busy || !!hunt)) {
          clock = Math.max(0,clock-C.CLOCK_STEP_MINUTES);
          for(let minute=0;minute<C.CLOCK_STEP_MINUTES&&!dayEnding;minute++){
          syncTeam();
          // 상한 먹이 한 개마다 그 케이지 ID(자유 활동 구역은 ''): 더러움 스트레스(원본 0x211AE00)에 똥과 함께 센다
          const dirtyCages = view.foods.filter((f) => f.kind === 'rotten').map((f) => f.cageId ?? '');
          const r = C.tickFarm(save, undefined, false, dirtyCages, pettingNow(), 'animation', poopReady, autoCareCtx());
          save = r.save;
          r.events.forEach(logEvent);
          spoilFoods();
          changed = true;
          checkSchedule();
          }
        }
        if(dayEnding)clock=0;
        if (changed) {
          render();
          // 시간이 흘러 바뀐 값은 5초에 한 번만 저장한다(30마리면 저장 한 번이 무겁다). 손으로 한 행동은 그 자리에서 저장하고,
          // 창을 숨기거나 닫을 때(pagehide·visibilitychange)도 바로 저장한다 (형규 지정 2026-12-26 최적화)
          if (now - tickPersistAt >= TICK_PERSIST_MS) { tickPersistAt = now; persist(); } else tickPersistDirty = true;
        }
      }
      // 안전장치: 진화 연출이 기다리는데 케이지 편집이 켜져 있으면 연출이 끝나지 않으므로 편집을 끝낸다
      if(window.evolutionScene?.busy&&board.editing&&!battle&&!$('#modal').open)board.close?.();
      if(window.evolutionScene?.busy&&!titleOpen&&!battle&&!hunt&&!mailOpen&&!dayEnding&&!board.editing&&!$('#modal').open)
        window.evolutionScene.update(paused?0:dt);
      const paintFarm = !battle && !($('#modal').open && $('#modal-kicker').textContent === 'SHOP');
      if (hunt) {
        const active = !titleOpen && !paused && !board.editing && !mailOpen && !dayEnding && !$('#modal').open;
        // 입장 후 시간이 18시를 지나면 같은 사냥 세션 안에서도 야간 환경음으로 바꾼다.
        // 멈춘 동안(메일·일시정지)은 합성 환경음만 멈추고 사냥터 곡은 유지한다(전에는 육성 곡이 대신 나왔다).
        globalThis.ChampSound?.setHunt?.(hunt.field.id, huntUsesNightMap(hunt.field), !active);
        globalThis.ChampSound?.setLoop?.('draw', active && hunt.drawing); // 선을 긋는 동안 원작 반복음
        // 사육장·사냥 캔버스: 논리 높이 560, 폭은 화면 비율대로(960 이상) 그리고, 실제 픽셀은 화면 크기 × DPR (web/pixel-scale.js)
        globalThis.PixelScale?.begin(ctx, globalThis.PixelScale.fit(canvas, fitHuntWidth(), 560));
        drawHunt(now / 1000, active ? dt : 0);
      } else {
        if (huntPractice?.raising && !$('#modal').open) huntPractice.director?.tick(dt);
        farmSounds(dt);
        farmPan(dt);
        // 배틀과 상점 뒤의 사육장은 일시 정지 상태다. 닫힌 첫 프레임부터 다시 그린다.
        if (paintFarm) {
          fitFarmWidth();
          globalThis.PixelScale?.begin(ctx, globalThis.PixelScale.fit(canvas, board.view?.w ?? 960, 560));
          drawFarm(now / 1000, dt);
        }
      }
      if (paintFarm) drawPortrait(!titleOpen && !paused && !mailOpen && !dayEnding && !board.editing && !$('#modal').open && !window.evolutionScene?.busy ? dt : 0);
    }
    requestAnimationFrame(frame);
  }
  document.addEventListener('visibilitychange', () => {
    if(hunt)hunt.rapidShot=null;
    lastTime = 0;
    persist();
  });
  window.addEventListener('pagehide', persist);
  document.addEventListener('visibilitychange', () => { if (document.hidden && tickPersistDirty) persist(); });
  // 계정 저장(account-view.js)용: 지금 저장, 계정 기록으로 바꾸기 전 덮어쓰기 막기, 페이지를 열 때 기록이 있었는지, 타이틀이 열려 있는지
  window.ChampSaveHooks = { persist, beginReplace: () => { skipPersist = true; }, hadSave, get titleOpen() { return titleOpen; } };
  // 브라우저 콘솔·자동 테스트에서 상태를 확인할 수 있게 열어 둔다 (읽기용)
  window.ChampGame = {
    get board() {
      return board;
    },
    get save() {
      return save;
    },
    get view() {
      return view;
    },
    get hunt() {
      return hunt;
    },
    get debugState() {
      return { titleOpen, paused, mailOpen, dayEnding, editing: board.editing, speed, clock, battle: !!battle };
    },
  };
  render();
  // 저장된 밤에는 첫 tick 전에 달력을 연다. 재접속으로 야간 훈련이 발생하지 않는다.
  checkSchedule();
  persist();
  requestAnimationFrame(frame);
  // 서비스 워커(sw.js): 받은 파일을 보관해 다음 접속을 빠르게, 오프라인에서도 열리게 (형규 지정 2026-12-26). http(s)에서만
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => { /* 막힌 브라우저는 그냥 인터넷으로 */ }), { once: true });
  }
})();
