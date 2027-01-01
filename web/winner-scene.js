// 챔피언십 우승 축하 화면 (원작 overlay9_2, 그림은 tools/extract_winner.py — 형규 지정 2027-01-02)
// 원작 두 화면을 그대로 옮긴다: 위는 하늘과 '우승을 축하합니다!', 아래는 돔 스타디움에 출전한 디지몬이 서 있고 나머지 디지몬이 걸어 들어온다.
// 시간(60프레임): 위 화면 밝아짐 46 → 90 기다림 → 아래 화면 밝아짐 46(디지몬이 걷기 시작) → 450 → 함께 어두워짐 46 (0x0210FFC8).
// 웹판: 누르거나 '건너뛰기'로 바로 넘어가고, 모션 줄이기 설정이면 움직임 없이 보여 준다.
(function (root) {
  'use strict';
  const DIR = 'assets/ui/winner/', W = 256, H = 192, FADE = 46, TOP_ONLY = 90, SHOW = 450, CAMERA = { x: 66, y: 38 };
  // 디지몬 자리표 [시작 x, 시작 y, 도착 x, 도착 y, 빠르기, 기다림(프레임), 오른쪽 보기] — 출전 3마리 0x021103C8, 나머지 13마리 0x0211041C
  const OWN = [[217, 116, 208, 141, 25, 0, 0], [191, 109, 176, 133, 21, 0, 0], [242, 114, 240, 138, 16, 0, 0]];
  const OTHERS = [[191, 302, 201, 172, 200, 200, 1], [40, 265, 152, 154, 184, 200, 1], [314, 296, 251, 169, 170, 200, 0], [25, 147, 113, 137, 172, 200, 1],
    [377, 152, 297, 144, 166, 200, 0], [122, 292, 162, 189, 164, 260, 1], [388, 235, 287, 180, 152, 250, 0], [208, 341, 205, 212, 158, 230, 1],
    [156, 344, 172, 221, 134, 232, 1], [263, 340, 243, 202, 130, 200, 0], [63, 348, 119, 201, 138, 242, 1], [376, 312, 272, 218, 136, 250, 0], [23, 224, 92, 178, 138, 242, 1]];
  const START = FADE + TOP_ONLY, LIT = START + FADE, CLOSE = LIT + SHOW, END = CLOSE + FADE;

  /** 꽃가루 32장 (0x0210E9F0): 4줄 × 8장, x = 32 + 64 × (번호 % 4) ± 16, y = 32 + 64 × 줄 ± 24, 앞 4장은 오른쪽·뒤 4장은 왼쪽으로 */
  function makeConfetti(rng = Math.random) {
    const roll = (n) => Math.floor(rng() * 103) % n; // 원작 난수는 0~102
    return Array.from({ length: 32 }, (_, i) => {
      const k = i % 8, speed = (base) => (base + Math.floor(Math.floor(rng() * 103) * 4096 / 408)) / 4096;
      return { x: 32 + 64 * (k % 4) + roll(32) - 16, y: 32 + 64 * (i >> 3) + roll(48) - 24, vx: speed(0x4cd) * (k >= 4 ? -1 : 1), vy: speed(0x333), anim: roll(2) };
    });
  }
  /** 한 프레임: x는 −32~288을 돌고, y가 224를 넘으면 −32로 (0x0210EE14) */
  function stepConfetti(list) {
    for (const p of list) {
      p.x += p.vx; p.y += p.vy;
      if (p.x < -32) p.x = 288; else if (p.x > 288) p.x = -32;
      if (p.y > 224) p.y = -32;
    }
  }
  const confettiCell = (p, t) => p.anim * 3 + [0, 1, 2, 1][Math.floor(t / 15) % 4];
  /** 디지몬 배치. 출전 3마리까지 앞자리, 모두 16마리까지 (원작 0x0210F5E4) */
  function makeActors(own, others) {
    const place = (mon, [x, y, tx, ty, speed, delay, right]) => {
      const far = Math.hypot(tx - x, ty - y) || 1, v = speed / 100 * 0.6; // 빠르기 × 60 ÷ 100 (0x0210EF24)
      return { ...mon, x, y, tx, ty, vx: (tx - x) / far * v, vy: (ty - y) / far * v, delay, right: !!right, arrived: 0, walking: false };
    };
    return [...own.slice(0, 3).map((m, i) => place(m, OWN[i])), ...others.slice(0, 13).map((m, i) => place(m, OTHERS[i]))];
  }
  /** 기다림이 끝나면 걷고, 2px 안에 들면 멈춰 기뻐하는 동작(30번)을 한다 (0x0210EF60) */
  function stepActors(list) {
    for (const a of list) {
      if (a.arrived) { a.arrived++; continue; }
      if (a.delay > 0) { a.delay--; continue; }
      if (Math.hypot(a.tx - a.x, a.ty - a.y) <= 2) { a.arrived = 1; a.walking = false; continue; }
      a.walking = true; a.x += a.vx; a.y += a.vy;
    }
  }

  /** own·others: {speciesId}, drawMon(ctx, mon, x, y, 동작, 초, 뒤집기). 끝나거나 건너뛰면 onDone을 한 번 부른다 */
  function play({ host, own, others, drawMon, onDone, reduced = false, scale = 4, doc = root.document, raf = root.requestAnimationFrame?.bind(root) }) {
    const el = doc.createElement('div');
    el.className = 'winner-scene';
    el.innerHTML = `<div class="winner-screens" role="img" aria-label="디지몬 챔피언십 우승 축하 화면"><canvas width="${W * scale}" height="${H * scale}"></canvas><canvas width="${W * scale}" height="${H * scale}"></canvas></div>
<button type="button" class="tbtn small blue winner-skip">건너뛰기 ▶▶</button>`;
    host.append(el);
    const [top, bottom] = [...el.querySelectorAll('canvas')].map((c) => c.getContext('2d'));
    const load = (src) => { const im = new root.Image(); im.src = src; return im; };
    const art = { sky: load(DIR + 'sky.png'), banner: load(DIR + 'banner.png'), confetti: load(DIR + 'confetti.png'), field: load('assets/battle/maps/10.png') };
    const ready = (im) => im.complete && im.naturalWidth > 0;
    const actors = makeActors(own, others), falls = [makeConfetti(), makeConfetti()];
    if (reduced) for (const a of actors) { a.x = a.tx; a.y = a.ty; a.arrived = 1; }
    let t = reduced ? LIT : 0, last = 0, rest = 0, done = false;
    const finish = () => { if (done) return; done = true; el.remove(); onDone?.(); };
    function paint(ctx, dark, draw, fall) {
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
      if (dark >= 1) return;
      draw();
      if (ready(art.confetti)) for (const p of fall) ctx.drawImage(art.confetti, confettiCell(p, t) * 64, 0, 64, 64, Math.round(p.x) - 32, Math.round(p.y) - 32, 64, 64);
      if (dark > 0) { ctx.fillStyle = `rgba(0,0,0,${dark})`; ctx.fillRect(0, 0, W, H); }
    }
    function draw() {
      const out = Math.max(0, (t - CLOSE) / FADE);
      paint(top, Math.max(out, 1 - t / FADE), () => { for (const k of ['sky', 'banner']) if (ready(art[k])) top.drawImage(art[k], 0, 0); }, falls[0]);
      paint(bottom, Math.max(out, 1 - (t - START) / FADE), () => {
        if (ready(art.field)) bottom.drawImage(art.field, -CAMERA.x, -CAMERA.y);
        for (const a of [...actors].sort((p, q) => p.y - q.y))
          drawMon(bottom, a, a.x - CAMERA.x, a.y - CAMERA.y, a.arrived ? 'seq_30' : a.walking ? 'seq_2' : 'seq_0', a.arrived ? a.arrived / 60 : t / 60, a.right);
      }, falls[1]);
    }
    function frame(now) {
      if (done) return;
      const dt = Math.min(0.1, last ? (now - last) / 1000 : 0);
      last = now; rest += dt * 60;
      while (rest >= 1) {
        rest--; t++;
        if (reduced) continue;
        for (const f of falls) stepConfetti(f);
        if (t >= START) stepActors(actors);
      }
      if (t >= END) return finish();
      draw();
      raf(frame);
    }
    el.addEventListener('click', finish);
    const skip = el.querySelector('.winner-skip');
    skip.focus?.({ preventScroll: true });
    raf(frame);
    return { skip: finish, get time() { return t; }, actors, get done() { return done; } };
  }
  root.WinnerScene = { play, makeConfetti, stepConfetti, confettiCell, makeActors, stepActors, OWN, OTHERS, TIMES: { START, LIT, CLOSE, END } };
})(typeof window !== 'undefined' ? window : globalThis);
