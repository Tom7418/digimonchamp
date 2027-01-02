// 튜토리얼 사냥 (원작 튜토리얼 사냥터를 직접 실행해 확인한 순서 — docs/design.md '튜토리얼 사냥·매치', 형규 지정 2027-01-02)
// 펜이 먼저 푸니몬을 잡아 보이고(둘러싸기 → 당기기 → 누르기) → 똑같이 해 본다 → 코로몬은 로프로 묶자마자 동굴로 달아난다
// → 돌아오면 고기로 유인하고 → 샷으로 마비시켜 → 로프로 잡는다. 안내 글은 웹판 조작에 맞춰 새로 썼다(원작 글을 옮기지 않음).
// 실제 로프·고기·샷은 사냥 엔진(game.js huntTick)을 그대로 쓰고, 여기서는 순서와 말풍선·손가락·펜만 맡는다.
(function (root) {
  'use strict';
  const TYPE_MS = 28;
  // 손가락: 원작 그림 8장 중 편 손(0)과 누른 손(3)을 번갈아 보인다. 넘기는 빠르기는 웹판 값(원작 표를 못 찾음)
  const HAND = [0, 3], HAND_MS = 320;

  /**
   * o = { C, doc, host(지도 칸), hunt(), setTool(name), pickGear(id), pointer(type, 지도 좌표), toClient(지도 좌표) → 화면 좌표,
   *       spawn(종, 자리) → 야생, center(x, y), sound(name), end(끝까지 했는지) }
   * 돌려준 tick(dt)을 사냥 프레임마다 부른다. stop()은 말풍선을 거둔다.
   */
  function createHuntPractice(o) {
    const touch = !!root.matchMedia?.('(pointer:coarse)')?.matches; // 휴대폰에는 글쇠 안내를 하지 않는다
    const { C } = o, S = C.TUTORIAL_SPOTS, W = C.TUTORIAL_HUNT, doc = o.doc;
    const box = doc.createElement('section');
    box.className = 'practice-box';
    box.setAttribute('role', 'status');
    box.innerHTML = '<p></p><button type="button" class="practice-next">다음 ▼</button><button type="button" class="practice-quit quiet">연습 그만두기</button>';
    const hand = doc.createElement('div'); hand.className = 'practice-hand'; hand.setAttribute('aria-hidden', 'true');
    const pen = doc.createElement('div'); pen.className = 'practice-pen'; pen.setAttribute('aria-hidden', 'true'); pen.hidden = true;
    const cover = doc.createElement('div'); cover.className = 'practice-cover'; cover.hidden = true;
    o.host.append(cover, box); doc.body.append(hand, pen);
    const line = box.querySelector('p'), next = box.querySelector('.practice-next');
    let text = '', shown = 0, time = 0, age = 0, at = 0, mon = null, done = false, scene = null, pressed = false;

    const say = (t, { wait = false } = {}) => { text = t; shown = 0; line.textContent = ''; line.setAttribute('aria-label', t); next.hidden = wait; pressed = false; };
    const typed = () => shown >= text.length;
    next.onclick = () => { if (!typed()) shown = text.length; else pressed = true; };
    box.querySelector('.practice-quit').onclick = () => o.end(false);

    /** 손가락이 가리킬 곳: 단추(선택자) 또는 지도 좌표 */
    let aim = null;
    const point = (target) => { aim = target; };
    function placeHand() {
      let p = null;
      if (typeof aim === 'string') { const r = doc.querySelector(aim)?.getBoundingClientRect(); if (r?.width) p = { x: r.left + r.width / 2, y: r.top + Math.min(8, r.height / 3) }; }
      else if (aim) p = o.toClient(aim);
      hand.hidden = !p;
      if (!p) return;
      hand.classList.toggle('below', p.y < 48); // 화면 맨 위 단추는 아래에서 가리킨다
      hand.style.left = `${Math.round(p.x)}px`; hand.style.top = `${Math.round(p.y)}px`;
      hand.style.backgroundPosition = `${-HAND[Math.floor(time * 1000 / HAND_MS) % HAND.length] * 48}px 0`;
    }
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
    const talk = (t, before) => ({ enter() { before?.(); say(t); point(null); }, tick: () => pressed });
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
        time += dt; age += dt;
        leash();
        if (!typed()) { shown = Math.min(text.length, shown + dt * 1000 / TYPE_MS); line.textContent = text.slice(0, Math.floor(shown)); }
        next.classList.toggle('ready', typed());
        placeHand();
        if (SCENES[scene].tick(dt)) go(scene + 1);
      },
      key(e) { if ((e.key === 'Enter' || e.key === ' ') && !next.hidden) { e.preventDefault(); next.onclick(); } },
      stop() { done = true; for (const el of [box, hand, pen, cover]) el.remove(); },
      get scene() { return scene; }, get count() { return SCENES.length; }, get mon() { return mon; },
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
  root.TutorialPractice = { createHuntPractice, battleLobbyHtml };
})(typeof window !== 'undefined' ? window : globalThis);
