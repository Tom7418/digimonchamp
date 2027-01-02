// 튜토리얼 사냥 (원작 튜토리얼 사냥터를 직접 실행해 확인한 순서 — docs/design.md '튜토리얼 사냥·매치', 형규 지정 2027-01-02)
// 펜이 먼저 푸니몬을 잡아 보이고(둘러싸기 → 당기기 → 누르기) → 똑같이 해 본다 → 코로몬은 로프로 묶자마자 동굴로 달아난다
// → 돌아오면 고기로 유인하고 → 샷으로 마비시켜 → 로프로 잡는다. 안내 글은 웹판 조작에 맞춰 새로 썼다(원작 글을 옮기지 않음).
// 실제 로프·고기·샷은 사냥 엔진(game.js huntTick)을 그대로 쓰고, 여기서는 순서와 말풍선·손가락·펜만 맡는다.
(function (root) {
  'use strict';
  const TYPE_MS = 28;
  // 손가락: 원작 그림 8장 중 편 손(0)과 누른 손(3)을 번갈아 보인다. 넘기는 빠르기는 웹판 값(원작 표를 못 찾음)
  const HAND = [0, 3], HAND_MS = 320;

  /** 사냥·육성이 함께 쓰는 말풍선(글이 한 글자씩 나온다)과 손가락. 그만두기는 o.end(false) */
  function createStage(o, quitLabel, className = '') {
    const doc = o.doc, box = doc.createElement('section');
    box.className = `practice-box ${className}`.trim();
    box.setAttribute('role', 'status');
    box.innerHTML = `<p></p><button type="button" class="practice-next">다음 ▼</button><button type="button" class="practice-quit quiet">${quitLabel}</button>`;
    const hand = doc.createElement('div'); hand.className = 'practice-hand'; hand.setAttribute('aria-hidden', 'true');
    o.host.append(box); doc.body.append(hand);
    const line = box.querySelector('p'), next = box.querySelector('.practice-next');
    let text = '', shown = 0, time = 0, pressed = false, aim = null;
    const typed = () => shown >= text.length;
    next.onclick = () => { if (!typed()) shown = text.length; else pressed = true; };
    box.querySelector('.practice-quit').onclick = () => o.end(false);
    const DRAG_S = 1.8; // 끌어 옮기기를 보여 주는 손: 이 시간에 한 번 오간다(웹판)
    function placeHand() {
      let p = null, frame = HAND[Math.floor(time * 1000 / HAND_MS) % HAND.length];
      if (typeof aim === 'string') { const r = doc.querySelector(aim)?.getBoundingClientRect(); if (r?.width) p = { x: r.left + r.width / 2, y: r.top + Math.min(8, r.height / 3) }; }
      else if (aim?.to) { const k = Math.min(1, (time % DRAG_S) / DRAG_S * 1.35), a = aim.from, b = aim.to; frame = HAND[1]; p = o.toClient({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }); }
      else if (aim) p = o.toClient(aim);
      hand.hidden = !p;
      if (!p) return;
      hand.classList.toggle('below', p.y < 48); // 화면 맨 위 단추는 아래에서 가리킨다
      hand.style.left = `${Math.round(p.x)}px`; hand.style.top = `${Math.round(p.y)}px`;
      hand.style.backgroundPosition = `${-frame * 48}px 0`;
    }
    return {
      /** wait: 직접 해 봐야 넘어가므로 '다음' 단추를 감춘다 */
      say(t, { wait = false } = {}) { text = t; shown = 0; line.textContent = ''; line.setAttribute('aria-label', t); next.hidden = wait; pressed = false; },
      /** 손가락이 가리킬 곳: 단추(선택자), 지도 좌표, 끌어 옮기기 {from, to}. null이면 감춘다 */
      point(target) { aim = target; },
      tick(dt) {
        time += dt;
        if (!typed()) { shown = Math.min(text.length, shown + dt * 1000 / TYPE_MS); line.textContent = text.slice(0, Math.floor(shown)); }
        next.classList.toggle('ready', typed());
        placeHand();
      },
      box, get pressed() { return pressed; },
      remove() { box.remove(); hand.remove(); },
    };
  }

  /**
   * o = { C, doc, host(지도 칸), hunt(), setTool(name), pickGear(id), pointer(type, 지도 좌표), toClient(지도 좌표) → 화면 좌표,
   *       spawn(종, 자리) → 야생, center(x, y), sound(name), end(끝까지 했는지) }
   * 돌려준 tick(dt)을 사냥 프레임마다 부른다. stop()은 말풍선을 거둔다.
   */
  function createHuntPractice(o) {
    const touch = !!root.matchMedia?.('(pointer:coarse)')?.matches; // 휴대폰에는 글쇠 안내를 하지 않는다
    const { C } = o, S = C.TUTORIAL_SPOTS, W = C.TUTORIAL_HUNT, doc = o.doc;
    const stage = createStage(o, '연습 그만두기'), { say, point } = stage;
    const pen = doc.createElement('div'); pen.className = 'practice-pen'; pen.setAttribute('aria-hidden', 'true'); pen.hidden = true;
    const cover = doc.createElement('div'); cover.className = 'practice-cover'; cover.hidden = true;
    o.host.append(cover); doc.body.append(pen);
    let age = 0, at = 0, mon = null, done = false, scene = null;

    /** 디지몬을 말풍선 아래 가운데에 보이게 */
    const look = (p) => o.center(p.x, p.y - 45);
    const spawn = (kind, p) => { mon = Object.assign(o.spawn(W[kind], p), { x: p.x, y: p.y, still: true, home: p }); return mon; };
    /** 묶인 디지몬이 달아나도 화면 밖으로 나가지 않게, 놓은 자리에서 멀리 못 가게 한다 */
    const LEASH = 50;
    function leash() {
      if (!mon || mon.gone || mon.script) return;
      const dx = mon.x - mon.home.x, dy = mon.y - mon.home.y, d = Math.hypot(dx, dy);
      if (d > LEASH) { mon.x = mon.home.x + dx / d * LEASH; mon.y = mon.home.y + dy / d * LEASH; }
    }
    /** 야생을 지도 위에서 곧게 옮긴다. 다 가면 참 */
    function walk(w, to, speed, dt) {
      const dx = to.x - w.x, dy = to.y - w.y, d = Math.hypot(dx, dy), s = Math.min(d, speed * dt);
      if (d < 1) return true;
      w.x += dx / d * s; w.y += dy / d * s; w.movedX = dx / d * s; w.movedY = dy / d * s; w.vx = dx;
      return false;
    }

    // ---- 로프로 잡는 세 단계: 지금 상태를 보고 할 일을 고른다 (로프가 끊어지거나 깨어나면 앞 단계로 돌아간다) ----
    const CATCH = {
      rope: ['로프를 고르고, 디지몬을 빙 둘러 선을 그리세요. 끝을 처음과 이으면 묶입니다.', '#tool-rope'],
      pull: ['묶은 디지몬을 누른 채 바깥으로 당기세요. 당기는 동안 HP가 줄어듭니다. 너무 멀리 당기면 로프가 끊어져요.'],
      touch: ['쓰러졌습니다! 디지몬을 눌러 잡으세요.'],
    };
    let phase = '';
    function catchScene(note) {
      return {
        enter() { phase = ''; },
        tick() {
          if (mon.gone) return true;
          const now = mon.ko ? 'touch' : mon.bound > 0 ? 'pull' : 'rope';
          if (now !== phase) { if (phase === 'pull' && now === 'rope') note = '로프가 끊어졌습니다. 줄어든 HP는 그대로이니 다시 감으면 됩니다.'; phase = now; say((now === 'rope' && note ? note + '\n' : '') + CATCH[now][0], { wait: true }); note = ''; }
          point(now === 'rope' ? (o.hunt().tool === 'rope' ? (o.hunt().drawing ? null : mon) : CATCH.rope[1]) : o.hunt().pull ? null : mon);
          return false;
        },
      };
    }
    const talk = (t, before) => ({ enter() { before?.(); say(t); point(null); }, tick: () => stage.pressed });
    const pause = (s) => ({ enter() {}, tick: () => age > s });

    // ---- 펜이 보여 주는 시범: 진짜 입력과 같은 길로 로프를 그리고 당기고 누른다 ----
    function penAt(p) { const c = o.toClient(p); pen.hidden = false; pen.style.left = `${Math.round(c.x)}px`; pen.style.top = `${Math.round(c.y)}px`; }
    const ring = (k) => ({ x: mon.x + Math.cos(k * Math.PI * 2 - Math.PI / 2) * 30, y: mon.y - 8 + Math.sin(k * Math.PI * 2 - Math.PI / 2) * 24 });
    const demo = [
      { enter() { cover.hidden = false; o.setTool('rope'); say('먼저 보여 드릴게요. 첫째, 로프로 디지몬을 둘러쌉니다.', { wait: true }); at = 0; },
        tick(dt) {
          if (age < 1.2) { penAt(ring(0)); return false; }
          if (!at) o.pointer('down', ring(0));
          at = Math.min(1.06, at + dt / 1.6);
          const p = ring(at); penAt(p); o.pointer('move', p);
          if (at < 1.06) return false;
          o.pointer('up', p);
          return true;
        } },
      { enter() { at = 0; say('둘째, 디지몬을 누른 채 당겨 HP를 줄입니다.', { wait: true }); },
        tick(dt) {
          if (mon.ko) { o.pointer('up', { x: mon.x, y: mon.y }); return true; }
          if (age < 1) { penAt({ x: mon.x, y: mon.y - 8 }); return false; }
          // 로프가 끊기거나 너무 오래 걸리면 쓰러진 것으로 하고 넘어간다 (시범이 멈추지 않게)
          if (!(mon.bound > 0) || age > 9) { o.pointer('up', { x: mon.x, y: mon.y }); o.faint(mon); return true; }
          if (!at) o.pointer('down', { x: mon.x, y: mon.y - 8 });
          at = Math.min(1, at + dt / 0.8);
          const p = { x: mon.x + 62 * at, y: mon.y - 8 + 30 * at };
          penAt(p); o.pointer('move', p);
          return false;
        } },
      { enter() { say('셋째, 쓰러진 디지몬을 눌러 잡습니다.', { wait: true }); at = 0; },
        tick() {
          penAt({ x: mon.x, y: mon.y - 6 });
          if (age > 1.4 && !at) { at = 1; if (!mon.ko && !mon.gone) o.faint(mon); o.pointer('down', { x: mon.x, y: mon.y - 6 }); o.pointer('up', { x: mon.x, y: mon.y - 6 }); }
          return age > 2.2;
        } },
    ];

    const SCENES = [
      talk('사냥 연습입니다. 여기서 한 일은 기록에 남지 않고, 시간도 흐르지 않습니다. 마음껏 해 보세요.', () => { o.setTool('move'); o.center(S.start.x, S.start.y); spawn('baby', S.baby); }),
      { enter() { say(`지도를 둘러보며 디지몬을 찾아봅시다. '이동' 도구로 화면을 끌${touch ? '면' : '거나, 방향키·WASD를 쓰면'} 됩니다. 디지몬은 왼쪽 위에 있어요.`, { wait: true }); },
        tick() { point(o.hunt().tool === 'move' ? null : '#tool-move'); return o.visible(S.baby); } },
      talk('디지몬을 찾았습니다!\n잡는 방법은 세 가지만 기억하세요. 둘러싸기 → 당기기 → 누르기.', () => look(S.baby)),
      ...demo,
      talk('잡았습니다. 이제 직접 해 봅시다.', () => { pen.hidden = true; cover.hidden = true; o.setTool('move'); spawn('baby', S.baby); look(S.baby); }),
      catchScene(),
      talk('잘했습니다! 다음으로 넘어갑시다.'),
      talk('코로몬이 있습니다. 같은 방법으로 잡아 봅시다.', () => { look(S.koromon); spawn('koromon', S.koromon); }),
      { enter() { say('로프를 고르고 코로몬을 둘러싸세요.', { wait: true }); }, tick() { point(o.hunt().tool === 'rope' ? (o.hunt().drawing ? null : mon) : '#tool-rope'); return mon.bound > 0; } },
      { enter() { point(null); say('앗!', { wait: true }); mon.script = true; o.release(); },
        tick(dt) { if (!walk(mon, S.cave, 130, dt)) return false; mon.gone = true; return true; } },
      talk('동굴로 달아났습니다. 로프로 묶인 디지몬은 동굴이나 지도 끝 같은 출구로 달아나려고 합니다. 묶으면 바로 당기세요.'),
      talk('달아난 디지몬도 시간이 지나면 다시 나타납니다.'),
      pause(0.8),
      talk('코로몬이 돌아왔네요. 이번에는 고기로 꾀어냅시다.', () => { spawn('koromon', S.back); look(S.back); }),
      { enter() { say('고기를 고르고, 코로몬 가까운 땅을 눌러 놓으세요.', { wait: true }); },
        tick() { point(o.gear() === W.bait ? S.meat : `[data-hunt-gear="${W.bait}"]`); return o.hunt().baits.length > 0; } },
      { enter() { point(null); say('냄새를 맡고 다가옵니다.', { wait: true }); mon.script = true; },
        tick(dt) {
          const b = o.hunt().baits[0], to = b ? { x: b.x - 13, y: b.y } : S.meat;
          if (!walk(mon, to, 55, dt) && age < 12) return false;
          mon.script = false; mon.home = { x: mon.x, y: mon.y }; mon.feast = true; mon.vx = 1;
          return true;
        } },
      { enter() { say('먹는 동안 샷으로 움직임을 막을 수 있습니다. 스턴 라이플을 고르고 코로몬을 누르세요.', { wait: true }); at = mon.hp; },
        tick() {
          point(o.gear() === W.shot ? mon : `[data-hunt-gear="${W.shot}"]`);
          // 진짜 사냥에서는 샷이 안 듣는 때도 있다. 연습에서는 맞으면 반드시 마비된다
          if (!(mon.hp < at || mon.stun > 0 || mon.flash > 0)) return false;
          Object.assign(mon, { feast: false, ko: false, hp: Math.max(40, Math.min(mon.hp, 110)), stun: 600, stunKind: '마비' });
          return true;
        } },
      catchScene('마비되었습니다! 움직이지 못할 때 잡으세요.'),
      talk("훌륭합니다! 진짜 사냥은 밤 10시까지 할 수 있고, '사냥 종료'를 누르면 언제든 돌아옵니다."),
    ];

    function go(i) {
      age = 0;
      if (i >= SCENES.length) { done = true; o.end(true); return; }
      scene = i; SCENES[i].enter();
    }
    go(0);
    return {
      tick(dt) {
        if (done) return;
        age += dt;
        leash();
        stage.tick(dt);
        if (SCENES[scene].tick(dt)) go(scene + 1);
      },
      stop() { done = true; stage.remove(); for (const el of [pen, cover]) el.remove(); },
      get scene() { return scene; }, get count() { return SCENES.length; }, get mon() { return mon; },
    };
  }

  /**
   * 튜토리얼 육성 (형규 지정 2027-01-02). 원작 순서(알 → 먹이 → 청소 → 약 → 케이지 → 훈련 → 회복 → 상처약 → 잠)를 우리 사육장과 도구 줄에서 한다.
   * 먹이·빗자루·약·훈련은 사육장이 하던 대로 움직이고, 여기서는 순서와 필요한 상태(배고픔·병 등)만 만든다. 글은 새로 썼다.
   * o = { C, doc, host, toClient(사육장 좌표), mon() → {d, p}, patch(바꿀 값), view(), tool() → 고른 도구(null = 선택), minutes(n) 게임 n분,
   *       poop() 똥 하나, cage(이름) → {id, x, y}, showCages(), camera() → {x, y}, hatching(), end(끝까지 했는지) }
   */
  function createRaisingPractice(o) {
    const stage = createStage(o, '그만두기', 'raising'), { say, point } = stage, W = o.C.TUTORIAL_RAISING;
    let age = 0, at = 0, done = false, scene = 0;
    const tray = (kind) => `#tray [data-item="${kind}"]`;
    const head = () => { const { p } = o.mon(); return { x: p.x, y: p.y - 14 }; };
    const talk = (t, before, aim) => ({ enter() { before?.(); say(t); point(null); }, tick() { if (aim) point(aim()); return stage.pressed; } });
    /** 도구를 고르게 하고, 골랐으면 쓸 곳을 가리킨다 */
    const use = (kind, t, ready, where = head, before) => ({
      enter() { before?.(); say(t, { wait: true }); },
      tick() { if (ready()) return true; point(o.tool() === kind ? where() : tray(kind ?? 'select')); return false; },
    });
    const wait = (t, ready, max = Infinity, step) => ({ enter() { say(t, { wait: true }); point(null); at = 0; }, tick(dt) { step?.(dt); return ready() || age > max; } });
    /** 디지몬을 끌어 케이지로 옮긴다 */
    const carry = (name, t) => ({
      enter() { o.showCages(); say(t, { wait: true }); },
      tick() {
        const { p } = o.mon(), to = o.cage(name);
        if (p.cageId === to.id && !o.moving()) return true;
        point(o.tool() === null ? (o.moving() ? null : { from: head(), to }) : tray('select'));
        return false;
      },
    });
    const beside = () => { const { p } = o.mon(); return { x: p.x + (p.x < o.cage('기본 케이지').x ? 70 : -70), y: p.y + 4 }; };

    const SCENES = [
      talk('튜토리얼 육성입니다. 연습용 디지에그를 하나 빌려 드릴게요.\n여기서 한 일은 기록에 남지 않고, 시간도 흐르지 않습니다.'),
      talk('이 화면이 사육장입니다. 디지몬은 여기서 먹고, 훈련하고, 쉽니다. 가운데 있는 것이 디지몬의 알, 디지에그예요.', null, head),
      use(null, '알은 게임 시간으로 2시간을 기다리면 태어납니다. \'선택\'(손) 도구로 두드리면 바로 태어나요. 알을 톡, 톡, 톡 세 번 눌러 보세요.', () => (o.mon().d.eggTaps ?? 0) >= o.C.EGG_TAPS || !o.mon().d.isEgg),
      { enter() { say('알이 흔들립니다!', { wait: true }); point(null); at = 0; }, tick() { if (!at && age > 0.6) { at = 1; o.minutes(1); } return at === 1 && !o.hatching() && age > 1.6; } },
      talk('깜몬이 태어났습니다! 잘 돌봐 줍시다.', null, head),
      talk('머리 위에 고기 그림이 뜨면 배가 고프다는 뜻입니다.', () => o.patch({ hunger: W.hungry }), head),
      { enter() { say('먹이를 줍시다. 아래 도구 줄에서 \'고기\'를 고르고, 디지몬 옆 바닥을 누르세요.', { wait: true }); at = 0; },
        tick() {
          const { foods } = o.view(), { p } = o.mon();
          if (foods.some((f) => f.kind === 'meat' && f.cageId === p.cageId)) return true;
          if (foods.length) { foods.length = 0; say('디지몬이 있는 케이지 안에 \'고기\'를 놓아야 먹으러 옵니다. 디지몬 옆 바닥을 눌러 주세요.', { wait: true }); }
          point(o.tool() === 'meat' ? beside() : tray('meat'));
          return false;
        } },
      wait('냄새를 맡고 먹으러 옵니다. 한 입 먹을 때마다 포만감이 차올라요.', () => age > 2 && (o.mon().d.hunger >= 75 || !o.view().foods.length), 15),
      talk('배가 부릅니다. 디지몬은 먹고 나면 똥을 눕니다. 먹다 남긴 고기도 오래 두면 상해요.', () => { o.view().foods.length = 0; o.patch({ hunger: 100 }); o.poop(); }, () => o.view().poops[0] ?? null),
      use('broom', '똥과 남은 먹이는 자주 치워 줍시다. \'빗자루\'를 고르고 똥을 누르거나 문지르세요.', () => !o.view().poops.length, () => { const q = o.view().poops[0]; return { x: q.x, y: q.y - 10 }; }),
      talk('치우지 않고 오래 두면 병에 걸립니다. 이렇게요.', () => o.patch({ sick: true }), head),
      use('shot', '병은 \'약\'으로 고칩니다. \'약\'을 고르고 디지몬을 누르세요.', () => !o.mon().d.sick),
      wait('나았습니다! 약으로 돌봐 주면 유대도 올라요.', () => false, 2.6),
      talk('이제 훈련입니다. 디지몬이 지내는 방을 케이지라고 합니다. 지금 있는 곳은 기본 케이지, 옆에 미니 양호실과 운동장이 있어요.', () => o.showCages()),
      carry('운동장', '운동장에 넣어 봅시다. \'선택\' 도구로 디지몬을 누른 채 끌어서 운동장에 놓으세요.'),
      wait('케이지에 넣으면 바로 훈련을 시작합니다. 동작을 세 번 하면 능력치가 올라요.', () => !!o.mon().d.trainDone, 25),
      wait('능력치가 올랐습니다!', () => false, 2.4),
      talk('어떤 능력치가 오르는지는 케이지마다 다릅니다. 다시 훈련하려면 다른 케이지에 옮겼다가 넣으면 됩니다.\n훈련하면 배가 고파지고 HP가 줄기도 해요.', () => { const { d } = o.mon(); o.patch({ hpNow: Math.max(1, Math.min(o.C.hpOf(d), d.stats.hp - W.tired)), hunger: 70, sick: false, injured: false }); }),
      carry('미니 양호실', 'HP가 줄면 쉬게 해 줍시다. 이번에는 미니 양호실로 옮기세요.'),
      wait('쉬는 시설에서는 HP가 빨리 찹니다. 시간을 조금 빨리 돌려 볼게요.', () => age > 2.5 && o.C.hpOf(o.mon().d) >= o.mon().d.stats.hp, 8, (dt) => { at += dt; if (age > 1 && at > 0.1) { at = 0; o.minutes(2); } }),
      talk('훈련이나 배틀을 하다 보면 다칠 때도 있습니다.', () => o.patch({ injured: true, sick: false }), head),
      use('heal', '다치면 \'상처약\'입니다. \'상처약\'을 고르고 디지몬을 누르세요.', () => !o.mon().d.injured),
      wait('상처가 나았습니다!', () => false, 2.4),
      talk('디지몬이 잠들었습니다. 낮에도 가끔 낮잠을 자요. 밤 10시에 하루가 끝나면, 다음 날 아침에는 HP가 가득 찹니다.', () => { o.clearTool(); o.nap(); }, head),
      talk('\'진화\' 칸에는 어떤 조건으로 어떤 디지몬이 되는지 나옵니다. 능력치를 올리고 배틀을 하면서 조건을 채우면 진화합니다.', () => o.pane('evo'), () => '.side-tabs [data-pane="evo"]'),
      talk('수고했습니다! 디지몬이 쉬는 동안에는 사냥으로 새 친구를 데려올 수 있어요.'),
    ];
    function go(i) {
      age = 0;
      if (i >= SCENES.length) { done = true; o.end(true); return; }
      scene = i; SCENES[i].enter();
    }
    go(0);
    return {
      tick(dt) { if (done) return; age += dt; o.reveal?.(stage.box.getBoundingClientRect()); stage.tick(dt); if (SCENES[scene].tick(dt)) go(scene + 1); },
      stop() { done = true; stage.remove(); },
      get scene() { return scene; }, get count() { return SCENES.length; },
    };
  }

  /** 튜토리얼 매치 준비 창: 빌려 주는 세 마리와 상대 팀 */
  function battleLobbyHtml({ C, esc, loans, foes, portrait, title }) {
    const MODES = ['일반', '지원', '특수'];
    const own = loans.map((d, i) => `<li>${portrait(d.speciesId)}<div><b>${esc(d.nick)}</b><small>${esc(C.getSpecies(d.speciesId).name)}</small>
<small>HP ${d.stats.hp} · TP ${d.stats.tp} · 공격 ${d.stats.atk} · 방어 ${d.stats.def}</small>
<span class="practice-modes" role="group" aria-label="${esc(d.nick)} 작전">${MODES.map((m) => `<button type="button" data-practice-mode="${i}:${m}" aria-pressed="${d.tactic === m}">${m}</button>`).join('')}</span></div></li>`).join('');
    const rival = foes.members.map((m) => `<li>${portrait(m.speciesId)}<div><b>${esc(m.nick ?? m.name ?? '')}</b><small>${esc(C.getSpecies(m.speciesId).name)}</small></div></li>`).join('');
    return `${title}<p class="practice-lead">져도 괜찮은 연습 경기입니다. 강한 디지몬 세 마리를 빌려 드립니다. 배틀 횟수·승률·상금은 남지 않습니다.</p>
<ul class="practice-tips"><li>배틀은 <b>자동</b>으로 진행됩니다. 디지몬은 고른 <b>작전</b>대로 움직입니다.</li>
<li><b>일반</b>은 기본 공격, <b>특수</b>는 TP를 쓰는 강한 기술, <b>지원</b>은 팀을 돕는 기술을 앞세웁니다.</li>
<li>상대 팀과 경기장은 출전하기 전에 미리 볼 수 있습니다.</li></ul>
<div class="practice-teams"><section><h3>우리 팀</h3><ul>${own}</ul></section><section class="foe"><h3>${esc(foes.name)}</h3><ul>${rival}</ul></section></div>`;
  }
  root.TutorialPractice = { createHuntPractice, createRaisingPractice, battleLobbyHtml };
})(typeof window !== 'undefined' ? window : globalThis);
