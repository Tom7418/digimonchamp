// 타이틀 메달 획득 연출 (원작 battle_result 장면을 웹에서 다시 짠 것).
// 원본: 부품 그림·장면 배치·애니메이션 틱 (assets/day-result/medal-fx.js, tools/extract_medal_fx.py).
// 웹판 재구성: 떨어지는 경로·속도, 빛 구슬이 칸으로 날아가는 시간, 장면 사이 쉬는 시간 (docs/design.md '타이틀 메달 획득 연출').
(function (root) {
  const ART = 'assets/day-result/';
  // 웹판 배치 (형규 지정 2026-12-04: DS처럼 위아래로 나누지 않음): 가로 한 화면.
  // 왼쪽 SX칸 = WIN·상금, 오른쪽 256×192 = 원작 아래 화면(금색 창, 좌표는 원본 장면 그대로). 랭크 띠는 화면 끝까지 잇는다.
  const SX = 192, SW = 256, W = SX + SW, H = 192, K = 3; // 글자를 또렷하게 쓰려고 3배로 그린다
  const T = { fall: 46, land: 46, textIn: 54, phaseB: 140, orb: 160, fly: 24, rankUp: 40, rankScreen: 80, end: 40 };
  const images = {};
  const img = (name) => {
    if (!images[name]) { images[name] = new Image(); images[name].src = ART + name; }
    return images[name];
  };
  const ready = (im) => im && im.complete && im.naturalWidth > 0;
  const ease = (x) => x * x; // 떨어질 때 점점 빨라짐
  const easeInOut = (x) => (x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2);

  /** NANR 틱 표에서 지금 칸 번호. loop면 반복, 아니면 끝나면 -1 */
  function frameAt(ticks, t, loop) {
    const total = ticks.reduce((a, b) => a + b, 0);
    if (t < 0) return -1;
    if (!loop && t >= total) return -1;
    let r = loop ? t % total : t;
    for (let i = 0; i < ticks.length; i++) { if (r < ticks[i]) return i; r -= ticks[i]; }
    return -1;
  }

  /**
   * 메달 연출을 canvas에 그린다. o = { medal: 메달 그림 경로, title, slots: medalSlots 결과, rankNames, rankText }
   * 돌려준 skip()을 부르면 끝 장면으로 바로 간다. 화면을 닫으면 stop().
   */
  root.playTitleMedalFx = function (canvas, o) {
    const fx = root.MEDAL_FX;
    if (!canvas?.getContext || !fx) return { skip() {}, stop() {} };
    const ctx = canvas.getContext('2d');
    canvas.width = W * K; canvas.height = H * K;
    const L = fx.layout, slots = o.slots || { need: 0, filled: 0, counts: false };
    const atlas = img('medal-fx.png'), medal = img(o.medal), screens = { get: img('medal-screen.png'), up: img('rankup-screen.png') };
    const side = { bg: img('result-win-bg.png'), win: img('win.png') };
    const rankUp = slots.rankAfter > slots.rankBefore;
    const ownedImgs = (o.ownedMedals || []).map((name) => img(name)); // 이미 채운 칸의 메달 그림 (o.ownedMedals[i] = i번 칸)
    // 칸 자리: 원본 40칸 간격을 가운데 맞춤, 7칸이면 화면에 들어가게 간격을 줄인다
    const step = Math.min(L.caseStep, (SW - 8) / Math.max(1, slots.need));
    const caseX = (i) => Math.round(SW / 2 - (step * slots.need) / 2 + i * step + (step - 40) / 2);
    const target = slots.counts ? slots.filled : -1;
    const tl = {};
    tl.land = T.fall; tl.text = tl.land + 8; tl.b = tl.land + T.phaseB;
    tl.orb = tl.b + (target >= 0 ? 20 : 0); tl.hit = tl.orb + T.fly;
    tl.break = tl.hit + T.rankUp; tl.newNum = tl.break + 7; tl.upScreen = tl.break + T.rankScreen;
    tl.end = (rankUp ? tl.upScreen : target >= 0 ? tl.hit : slots.need ? tl.b : tl.text) + T.end;
    const sparks = [];
    let t = 0, last = 0, raf = 0, stopped = false;
    const reduce = root.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce) t = tl.end;

    const piece = (name, x, y) => {
      const f = fx.frames[name];
      if (!f || !ready(atlas)) return;
      ctx.drawImage(atlas, f[0], f[1], f[2], f[3], (x + f[4]) * K, (y + f[5]) * K, f[2] * K, f[3] * K);
    };
    const anim = (kind, prefix, x, y, at, loop) => {
      const i = frameAt(fx.ticks[kind], at, loop);
      if (i >= 0) piece(prefix + i, x, y);
      return i >= 0;
    };
    const drawMedal = (x, y, size = 32, im = medal) => { if (ready(im)) ctx.drawImage(im, x * K, y * K, size * K, size * K); };
    const text = (s, x, y, { size = 13, color = '#fff', align = 'center', shadow = '#000' } = {}) => {
      ctx.font = `${size * K}px ${getComputedStyle(canvas).getPropertyValue('--game-display-font') || "'Championship HD','Malgun Gothic',sans-serif"}`;
      ctx.textAlign = align; ctx.textBaseline = 'middle';
      ctx.fillStyle = shadow; ctx.fillText(s, (x + 1) * K, (y + 1) * K);
      ctx.fillStyle = color; ctx.fillText(s, x * K, y * K);
    };
    const medalPos = { x: L.medal[0], y: L.medal[1] };
    const slotCenter = (i) => ({ x: caseX(i) + 20, y: L.caseY + 20 });

    function drawSide() {
      // 회로 배경을 오른쪽 창 배경과 이어지게 SX에서 한 장이 시작하도록 깐다
      for (let x = SX - SW; x < W; x += SW) {
        if (ready(side.bg)) ctx.drawImage(side.bg, x * K, 0, SW * K, H * K);
        else { ctx.fillStyle = '#a20019'; ctx.fillRect(x * K, 0, SW * K, H * K); }
      }
      if (ready(side.win)) ctx.drawImage(side.win, (SX - 176) / 2 * K, 34 * K, 176 * K, 49 * K);
      if (o.prize > 0) text(`상금 ${o.prize.toLocaleString('ko-KR')} ฿`, SX / 2, 100, { size: 12, color: '#ffe9a8', shadow: '#5a0010' });
    }
    function darken() {
      // 처음에는 화면이 어둡고 메달이 위에서 내려온다 (원작 화면 사진). 메달이 닿으면 밝아진다.
      const dark = t < tl.land ? 0.85 : Math.max(0, 0.85 - (t - tl.land) / 24);
      if (dark > 0) { ctx.fillStyle = `rgba(0,0,0,${dark})`; ctx.fillRect(0, 0, W * K, H * K); }
    }
    function drawRankBar(number) {
      piece('rank-label', L.rankLabel[0], L.rankLabel[1]);
      piece('rank-' + Math.min(10, number), L.rankNum[0], L.rankNum[1]);
      for (let x = -SX; x < SW; x += L.barStep) piece('bar', x, L.barY); // 왼쪽 칸까지 잇는다
      for (let i = 0; i < slots.need; i++) {
        piece('case', caseX(i), L.caseY);
        // 이미 채운 칸은 그 칸을 채운 타이틀의 메달, 새 칸만 이번 메달
        const c = slotCenter(i);
        if (i < slots.filled) drawMedal(c.x - 16, c.y - 16, 32, ownedImgs[i]);
        else if (i === target && t >= tl.hit) drawMedal(c.x - 16, c.y - 16);
      }
    }
    function draw() {
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, W * K, H * K);
      drawSide();
      const upScreen = rankUp && t >= tl.upScreen;
      const scr = upScreen ? screens.up : screens.get;
      if (ready(scr)) ctx.drawImage(scr, SX * K, 0, SW * K, H * K);
      if (t < tl.land) darken();
      ctx.save();
      ctx.translate(SX * K, 0); // 여기부터 원작 아래 화면 좌표
      if (upScreen) {
        piece('rank-name-' + slots.rankAfter, L.rankName[0], L.rankName[1]);
        piece('rank-up', L.rankUp[0], L.rankUp[1]);
        (o.rankText || []).forEach((line, i) => text(line, L.rankText[0], L.rankText[1] + 8 + i * 16, { size: 10, align: 'left' }));
      } else {
        if (t >= tl.land) text(o.title, L.titleName[0], L.titleName[1], { size: 15, color: '#ffe153', shadow: '#775a1a' });
        // 떨어지는 메달
        if (t < tl.land) {
          const p = ease(t / T.fall), y = -40 + (medalPos.y + 40) * p;
          drawMedal(medalPos.x, y);
        } else if (t < tl.orb || target < 0) drawMedal(medalPos.x, medalPos.y);
        if (t >= tl.text && t < tl.b) piece('medal-get', L.medalGet[0], L.medalGet[1]);
        if (t >= tl.b && slots.need) drawRankBar(rankUp && t >= tl.newNum ? slots.rankAfter : slots.rankBefore);
        // 메달이 빛 구슬이 되어 칸으로 날아간다
        if (target >= 0 && t >= tl.orb && t < tl.hit) {
          const a = { x: medalPos.x + 16, y: medalPos.y + 16 }, b = slotCenter(target), p = easeInOut((t - tl.orb) / T.fly);
          anim('orb', 'orb-', a.x + (b.x - a.x) * p, a.y + (b.y - a.y) * p, t - tl.orb, true);
        }
        if (target >= 0) { const c = slotCenter(target); anim('burst', 'burst-', c.x, c.y, t - tl.hit, false); }
        if (rankUp) anim('break', 'break-', L.numberBreak[0], L.numberBreak[1], t - tl.break, false);
        anim('burst', 'burst-', medalPos.x + 16, medalPos.y + 16, t - tl.land, false);
      }
      for (const s of sparks) anim('spark', 'spark-', s.x, s.y, t - s.t, false);
      ctx.restore();
      if (t >= tl.land) darken();
    }
    function spawn() {
      // 떨어지는 메달과 날아가는 구슬 뒤에 반짝임을 남긴다 (원본 result_medallight)
      const falling = t < tl.land && t % 3 === 0;
      const flying = target >= 0 && t >= tl.orb && t < tl.hit && t % 2 === 0;
      if (falling) {
        const y = -40 + (medalPos.y + 40) * ease(t / T.fall);
        sparks.push({ x: medalPos.x + 16 + (Math.random() * 24 - 12), y: y + 4 + Math.random() * 8, t });
      } else if (flying) {
        const a = { x: medalPos.x + 16, y: medalPos.y + 16 }, b = slotCenter(target), p = easeInOut((t - tl.orb) / T.fly);
        sparks.push({ x: a.x + (b.x - a.x) * p + (Math.random() * 10 - 5), y: a.y + (b.y - a.y) * p + (Math.random() * 10 - 5), t });
      }
      while (sparks.length && t - sparks[0].t > 14) sparks.shift();
    }
    function frame(now) {
      if (stopped || canvas.isConnected === false) return; // 결과 창을 닫으면 멈춘다
      if (!last) last = now;
      const ticks = Math.min(6, Math.floor((now - last) / (1000 / 60)));
      for (let i = 0; i < ticks && t < tl.end; i++) { t += 1; spawn(); }
      if (ticks) last += ticks * (1000 / 60);
      draw();
      if (t < tl.end) raf = requestAnimationFrame(frame);
      else { draw(); o.onDone?.(); }
    }
    raf = requestAnimationFrame(frame);
    for (const im of [atlas, medal, screens.get, screens.up, side.bg, side.win, ...ownedImgs]) im.onload = () => { if (t >= tl.end) draw(); };
    return {
      skip() { if (t < tl.end) { t = tl.end; sparks.length = 0; } },
      stop() { stopped = true; cancelAnimationFrame(raf); },
      get done() { return t >= tl.end; },
      timeline: tl,
    };
  };
})(window);
