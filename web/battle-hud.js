// 배틀 윗화면 (형규 지정 2026-12-03: 원작처럼 배틀 화면을 메인으로, 위에 팀 발판·HP/TP 막대).
// 그림은 원작 battle_bg_sub(타이틀 띠·이름 VS·시간 칸·발판), battle_obj_sub 숫자, battle_sub_bar 막대
// (tools/extract_battle_hud.py → assets/battle/hud/). 원작 화면 256×192에서 맨 위 정보 띠(24줄)는 웹판 위 띠와 겹쳐 잘라 내고
// 256×168을 그린다. 글자·디지몬 자리는 원작 화면(플레이 영상)에 맞춘 웹판 배치다.
(function (root) {
  const SRC_W = 256, SRC_TOP = 24, SRC_H = 168;
  const images = {};
  function image(name) {
    let im = images[name];
    if (!im && typeof Image !== 'undefined') { im = images[name] = new Image(); im.src = `assets/battle/hud/${name}.png`; }
    return im && im.complete && im.naturalWidth ? im : null;
  }
  // 원작 화면 좌표(자른 뒤) — 붉은 타이틀 띠 가운데, 이름 칸 두 개, 시간 칸 가운데, 발판 가운데·발끝·막대 줄
  const LAYOUT = {
    title: { x: 128, y: 21, w: 196 },
    names: [{ x: 28, y: 51, w: 86 }, { x: 148, y: 51, w: 86 }],
    timer: { x: 128, y: 86 },
    pedestals: [50, 206],
    feet: 140,
    bar: 152,
    slot: 32,
  };
  /** 막대 칸 안에 채울 너비 (원작 띠 25px) */
  const fill = (v, max) => (max > 0 ? Math.max(0, Math.min(25, Math.round((25 * v) / max))) : 0);
  /** HP가 이만큼 아래면 빨간 띠 (원작 막대 그림의 빨강 칸 — 바꾸는 기준은 미확인이라 웹판 1/4) */
  const LOW_HP = 0.25;
  /** n마리일 때 i번째 자리 (발판 가운데 기준) */
  const slotX = (center, i, n) => center + (i - (n - 1) / 2) * LAYOUT.slot;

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
   * o: { title, names:[왼쪽, 오른쪽], seconds, teams:[[unit...],[unit...]], drawUnit(ctx, unit, x, y, scale, flip) }
   * unit: { hp, maxHp, tp, maxTp, alive } — 캔버스 너비가 원작 256의 몇 배인지(k)로 그린다
   */
  function draw(ctx, o) {
    const W = ctx.canvas.width, k = W / SRC_W;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    const bg = image('bg');
    if (bg) ctx.drawImage(bg, 0, SRC_TOP, SRC_W, SRC_H, 0, 0, W, SRC_H * k);
    else { ctx.fillStyle = '#1265c8'; ctx.fillRect(0, 0, W, SRC_H * k); }
    text(ctx, o.title, LAYOUT.title.x, LAYOUT.title.y, k, { size: 11, color: '#ffd84a', w: LAYOUT.title.w });
    LAYOUT.names.forEach((b, i) => text(ctx, o.names?.[i], b.x, b.y, k, { size: 10, color: '#ffffff', stroke: '#06283a', align: 'left', w: b.w }));
    // 남은 시간: 원작 빨간 숫자(16×24)를 가운데 맞춤
    const digits = image('digits'), sec = String(Math.max(0, Math.min(999, Math.ceil(o.seconds ?? 0))));
    if (digits) {
      const step = 15, x0 = LAYOUT.timer.x - (sec.length * step + 1) / 2;
      [...sec].forEach((d, i) => ctx.drawImage(digits, +d * 16, 0, 16, 24, (x0 + i * step) * k, (LAYOUT.timer.y - 12) * k, 16 * k, 24 * k));
    } else text(ctx, sec, LAYOUT.timer.x, LAYOUT.timer.y, k, { size: 18, color: '#e02020', stroke: '#fff' });
    const bar = image('bar');
    (o.teams || []).forEach((team, t) => {
      const n = team.length, scale = n > 1 ? 0.72 : 1;
      team.forEach((u, i) => {
        const x = slotX(LAYOUT.pedestals[t], i, n);
        // 우리 편은 오른쪽(상대 쪽)을 본다
        o.drawUnit?.(ctx, u, x * k, LAYOUT.feet * k, k * scale, t === 0);
        if (!bar) return;
        const bx = Math.round(x - 16), by = LAYOUT.bar;
        ctx.drawImage(bar, 0, 0, 32, 10, bx * k, by * k, 32 * k, 10 * k);
        const hp = fill(u.alive === false ? 0 : u.hp, u.maxHp), tp = fill(u.tp, u.maxTp);
        const low = u.maxHp > 0 && u.hp <= u.maxHp * LOW_HP;
        if (hp) ctx.drawImage(bar, 0, low ? 18 : 16, hp, 2, (bx + 2) * k, (by + 2) * k, hp * k, 2 * k);
        if (tp) ctx.drawImage(bar, 0, 20, tp, 2, (bx + 2) * k, (by + 5) * k, tp * k, 2 * k);
      });
    });
    ctx.restore();
  }

  root.BattleHud = { draw, LAYOUT, fill, slotX, LOW_HP, SRC_W, SRC_H };
})(typeof window !== 'undefined' ? window : globalThis);
