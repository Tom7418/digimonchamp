// 배틀 윗화면 (형규 지정 2026-12-03: 원작처럼 배틀 화면을 메인으로, 위에 팀 발판·HP/TP 막대).
// 그림은 원작 battle_bg_sub의 발판 부분, battle_obj_sub 숫자, battle_sub_bar 막대(tools/extract_battle_hud.py → assets/battle/hud/).
// 형규 지정(2026-12-03 2차): 배틀 화면이 메인이라 위쪽은 디지몬 모습과 체력만 — 원작 화면 256×192 가운데 발판이 있는
// 아래 64줄(128~191)만 잘라 낮은 띠로 그리고, 두 발판 사이에 남은 시간 숫자를 둔다. 타이틀 띠·이름 VS 칸은 쓰지 않는다.
// 3마리는 가운데 디지몬을 조금 앞(아래)에, 양옆 두 마리를 비스듬히 뒤에 두어 좌우 대칭으로(형규 지정). 배치는 웹판.
(function (root) {
  const SRC_W = 256, SRC_TOP = 128, SRC_H = 64;
  const images = {};
  function image(name) {
    let im = images[name];
    if (!im && typeof Image !== 'undefined') { im = images[name] = new Image(); im.src = `assets/battle/hud/${name}.png`; }
    return im && im.complete && im.naturalWidth ? im : null;
  }
  // 자른 띠 좌표 — 발판 가운데, 남은 시간, 발끝 줄(3마리면 양옆 뒤·가운데 앞), 막대 줄
  const LAYOUT = {
    timer: { x: 128, y: 32 },
    pedestals: [50, 206],
    feet: 41,
    feetBack: 35,
    feetFront: 45,
    bar: 52,
    slot: 32,
  };
  /** 막대 칸 안에 채울 너비 (원작 띠 25px) */
  const fill = (v, max) => (max > 0 ? Math.max(0, Math.min(25, Math.round((25 * v) / max))) : 0);
  /**
   * 빨간 띠 = 깎인 HP의 잔상 (원본 overlay19 막대 0x2122E80~0x2122F68, 2026-12-24 확인 — 예전 웹판 'HP 1/4 아래면 빨강'은 없앰).
   *  막대 셀 1(초록, 앞) = 지금 HP, 셀 2(빨강, 뒤) = 잔상. HP가 줄면 초록은 바로 줄고, 잔상은 150프레임(2.5초) 멈췄다가
   *  매 프레임 최대 HP의 1/100씩 줄어 초록에 닿는다(이미 줄어드는 중이면 다시 멈추지 않는다). HP가 늘면 둘 다 바로 그 값.
   *  비율이 8/4096 미만인 칸은 그리지 않는다(0x2122F44).
   */
  const TRAIL_DELAY = 150;
  function trailStep(s, hp, max, frames) {
    if (!s) return { cur: hp, trail: hp, delay: 0 };
    if (hp < s.cur) { if (s.delay || s.trail === s.cur) s.delay = TRAIL_DELAY; s.cur = hp; }
    else if (hp > s.cur) { s.delay = 0; s.cur = s.trail = hp; }
    for (let f = 0; f < frames && s.trail !== s.cur; f++) {
      if (s.delay > 0) s.delay -= 1;
      else if (s.cur < s.trail) s.trail = Math.max(s.cur, s.trail - max / 100);
      else s.trail = s.cur;
    }
    return s;
  }
  /** n마리일 때 i번째 자리 (발판 가운데 기준) */
  const slotX = (center, i, n) => center + (i - (n - 1) / 2) * LAYOUT.slot;
  /** 막대 줄 — 3마리면 양옆 디지몬이 뒤로 올라간 만큼 막대도 같이 올린다(형규 지정) */
  const barY = (i, n) => (n === 3 && i !== 1 ? LAYOUT.bar - (LAYOUT.feetFront - LAYOUT.feetBack) : LAYOUT.bar);

  function text(ctx, s, x, y, k, o) {
    ctx.save();
    ctx.font = `bold ${o.size * k}px "Noto Sans KR",sans-serif`;
    ctx.textAlign = o.align || 'center';
    ctx.textBaseline = 'middle';
    let str = String(s ?? '');
    if (o.w) while (str.length > 1 && ctx.measureText(str).width > o.w * k) str = str.slice(0, -2) + '…';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3 * k / 2;
    ctx.strokeStyle = o.stroke || '#1b0a08';
    ctx.strokeText(str, x * k, y * k);
    ctx.fillStyle = o.color;
    ctx.fillText(str, x * k, y * k);
    ctx.restore();
  }

  /**
   * o: { seconds, noTimer?, teams:[[unit...],[unit...]], drawUnit(ctx, unit, x, y, scale, flip, maxHeight) }
   * unit: { hp, maxHp, tp, maxTp, alive } — 캔버스 너비가 원작 256의 몇 배인지(k)로 그린다
   */
  function draw(ctx, o) {
    const W = ctx.canvas.width, k = W / SRC_W;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    const bg = image('bg');
    if (bg) {
      ctx.drawImage(bg, 0, SRC_TOP, SRC_W, SRC_H, 0, 0, W, SRC_H * k);
      // 잘라 낸 위쪽 가운데에 남는 시간 칸 틀의 아랫단(청록)을 같은 줄 왼쪽의 파란 바탕으로 덮는다
      ctx.drawImage(bg, 0, SRC_TOP, 84, 10, 86 * k, 0, 84 * k, 10 * k);
    }
    else { ctx.fillStyle = '#1265c8'; ctx.fillRect(0, 0, W, SRC_H * k); }
    // 남은 시간: 원작 빨간 숫자(16×24)를 가운데 맞춤
    const digits = image('digits'), sec = String(Math.max(0, Math.min(999, Math.ceil(o.seconds ?? 0))));
    // noTimer: 가로 폰에서 띠를 좌우로 나눠 그릴 때는 가운데 숫자가 잘리므로 시간은 조작 줄 글로만 보인다
    if (o.noTimer) { /* 그리지 않음 */ } else if (digits) {
      const step = 15, x0 = LAYOUT.timer.x - (sec.length * step + 1) / 2;
      [...sec].forEach((d, i) => ctx.drawImage(digits, +d * 16, 0, 16, 24, (x0 + i * step) * k, (LAYOUT.timer.y - 12) * k, 16 * k, 24 * k));
    } else text(ctx, sec, LAYOUT.timer.x, LAYOUT.timer.y, k, { size: 18, color: '#e02020', stroke: '#fff' });
    const bar = image('bar');
    (o.teams || []).forEach((team, t) => {
      const n = team.length, scale = n > 1 ? 0.8 : 1;
      // 3마리: 양옆(0·2번)은 뒤쪽 줄에 먼저, 가운데(1번)는 앞쪽 줄에 나중에 그려 앞에 보이게
      const order = n === 3 ? [0, 2, 1] : team.map((_, i) => i);
      for (const i of order) {
        const x = slotX(LAYOUT.pedestals[t], i, n);
        const feet = n === 3 ? (i === 1 ? LAYOUT.feetFront : LAYOUT.feetBack) : LAYOUT.feet;
        // 우리 편은 오른쪽(상대 쪽)을 본다
        // 띠 위로 넘치지 않게 그림 높이를 발끝에서 띠 위까지(−2px)로 제한한다
        o.drawUnit?.(ctx, team[i], x * k, feet * k, k * scale, t === 0, (feet - 2) * k);
      }
      team.forEach((u, i) => {
        const x = slotX(LAYOUT.pedestals[t], i, n);
        if (!bar) return;
        const bx = Math.round(x - 16), by = barY(i, n);
        ctx.drawImage(bar, 0, 0, 32, 10, bx * k, by * k, 32 * k, 10 * k);
        const hp = fill(u.alive === false ? 0 : u.hp, u.maxHp), tp = fill(u.tp, u.maxTp);
        // 잔상(빨강, 셀 2)을 먼저, 지금 HP(초록, 셀 1)를 앞에
        const trail = fill(u.alive === false ? 0 : (u.trail ?? u.hp), u.maxHp);
        if (trail > hp) ctx.drawImage(bar, 0, 18, trail, 2, (bx + 2) * k, (by + 2) * k, trail * k, 2 * k);
        if (hp) ctx.drawImage(bar, 0, 16, hp, 2, (bx + 2) * k, (by + 2) * k, hp * k, 2 * k);
        if (tp) ctx.drawImage(bar, 0, 20, tp, 2, (bx + 2) * k, (by + 5) * k, tp * k, 2 * k);
      });
    });
    ctx.restore();
  }

  // 배경·숫자·막대가 아직 불러오는 중이면 이번 화면을 재사용하지 않는다.
  const ready = () => !!(image('bg') && image('digits') && image('bar'));
  root.BattleHud = { ready, draw, LAYOUT, fill, slotX, barY, trailStep, TRAIL_DELAY, SRC_W, SRC_H };
})(typeof window !== 'undefined' ? window : globalThis);
