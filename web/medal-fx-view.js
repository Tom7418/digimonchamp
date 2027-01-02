// 타이틀 메달 획득 연출 (원작 battle_result 장면을 웹에서 다시 짠 것).
// 원본: 부품 그림·장면 배치·애니메이션 틱 (assets/day-result/medal-fx.js, tools/extract_medal_fx.py).
// 웹판 재구성: 떨어지는 경로·속도, 빛 구슬이 칸으로 날아가는 시간, 장면 사이 쉬는 시간 (docs/design.md '타이틀 메달 획득 연출').
(function (root) {
  const ART = 'assets/day-result/';
  // 웹판 배치 (형규 지정 2026-12-04: DS처럼 위아래로 나누지 않음): 가로 한 화면.
  // 왼쪽 SX칸 = WIN·상금, 오른쪽 256×192 = 원작 아래 화면(금색 창, 좌표는 원본 장면 그대로). 랭크 띠는 화면 끝까지 잇는다.
  const SX = 192, SW = 256, W = SX + SW, H = 192, K = 3; // 글자를 또렷하게 쓰려고 3배로 그린다
  // fall 150틱(2.5초)은 형규 지정 2027-01-02 (원작은 두 화면을 지나며 약 250프레임). orbWait 40·orbHold 10·fly 30·stay 60은 원본 0x02112728의 프레임 수
  const T = { fall: 150, phaseB: 140, orbWait: 40, orbHold: 10, fly: 30, stay: 60, rankUp: 40, rankScreen: 80, unlockScreen: 60, end: 40 };
  const images = {};
  const img = (name) => {
    if (!images[name]) { images[name] = new Image(); images[name].src = ART + name; }
    return images[name];
  };
  const ready = (im) => im && im.complete && im.naturalWidth > 0;
  const ease = (x) => x; // 원작은 프레임마다 1px씩 일정하게 내려온다
  // 빛 구슬이 칸으로 가는 길: 3차 베지어 (원본 0x02065E34, 조절점 (0,192)·(128,−192)). 왼쪽 아래로 내려갔다가 위로 크게 돌아 칸에 떨어진다
  const ORB = [[0, 192], [128, -192]];
  function orbAt(a, b, t) {
    const u = 1 - t, mix = (p0, p1, p2, p3) => u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3;
    return { x: mix(a.x, ORB[0][0], ORB[1][0], b.x), y: mix(a.y, ORB[0][1], ORB[1][1], b.y) };
  }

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
   * 메달 연출을 canvas에 그린다. o = { medal: 메달 그림 경로, title, slots: medalSlots 결과, messages }
   * messages: 결과 메시지(C.resultMessages — 원작 글, 강조 칸은 \u001b로 감쌈). 랭크 업이면 랭크 업 화면에서,
   * 아니면 메달 뒤 '새로 열림' 화면에서 원작처럼 한 메시지씩 띄우고(형규 지정 2026-12-14), 다 띄우면 전부를
   * 스크롤 목록으로 남긴다. 목록 칸만 휠·끌기로 스크롤한다 (형규 지정 2026-12-13, 테스터 의견)
   * 돌려준 skip()은 한 단계씩(첫 메시지 → 다음 메시지 → 목록), skipAll()은 끝으로. 화면을 닫으면 stop().
   */
  root.playTitleMedalFx = function (canvas, o) {
    const fx = root.MEDAL_FX;
    if (!canvas?.getContext || !fx) return { skip() {}, stop() {} };
    const ctx = canvas.getContext('2d');
    canvas.width = W * K; canvas.height = H * K;
    const L = fx.layout, given = o.slots || { need: 0, filled: 0, counts: false };
    // 원작: 딴 타이틀의 등급이 지금 랭크 업에 필요한 등급이 아니면 메달 칸 장면을 건너뛴다 (overlay9_8 0x2112620, 형규 지정 2027-01-02)
    const slots = given.counts ? given : { ...given, need: 0, filled: 0 };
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
    tl.orb = tl.b + (target >= 0 ? T.orbWait : 0); tl.fly = tl.orb + T.orbHold; tl.hit = tl.fly + T.fly;
    tl.break = tl.hit + T.rankUp; tl.newNum = tl.break + 7; tl.upScreen = tl.break + T.rankScreen;
    // 결과 메시지 (C.resultMessages — 원작 결과 화면의 랭크 업 안내·상점 추가·게이트 오픈 글). 예전 호출(rankText·unlocks)도 받는다
    const msgs = (o.messages || [...(o.rankText || []), ...(o.unlocks || [])]).filter(Boolean);
    // 원작처럼 한 메시지씩 띄운다: 120프레임(원본 0x78) 또는 누를 때까지. 다 띄우면 전부를 스크롤 목록으로 다시 보인다
    const MSG = 120;
    const before = target >= 0 ? tl.hit : tl.text + 60; // 칸이 없으면 '타이틀 메달을 획득!'을 120프레임 보여 준다(원본 0x78)
    tl.unlockScreen = !rankUp && msgs.length ? before + T.unlockScreen : Infinity;
    tl.seq = rankUp ? tl.upScreen : tl.unlockScreen;
    // 메달 장면이 끝나는 때. o.between이 있으면 여기서 멈추고 전적·상금 화면에 넘긴다 (원작 순서: 메달 → 전적 → 상금 → 랭크 업·새로 열림)
    tl.mid = rankUp ? tl.newNum + 40 : before + T.stay;
    tl.end = msgs.length ? tl.seq + msgs.length * MSG : (rankUp ? tl.upScreen : before) + T.end;
    const msgIndex = () => (t < tl.seq ? -1 : t >= tl.end ? msgs.length : Math.floor((t - tl.seq) / MSG));
    const sparks = [];
    let t = 0, last = 0, raf = 0, stopped = false;
    const reduce = root.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let waiting = false, passed = !o.between;
    if (reduce) t = passed ? tl.end : tl.mid;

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
    // ---- 원작 '(으)로 랭크 업!' 글자 느낌 (형규 지정 2026-12-14) ----
    // 그 글자(원본 result_obj_main 17번)는 원작 11px 글꼴(획 1px)에 짙은 테두리 1px(대각선 포함)를 두른 도트 글자다.
    // 같은 원작 글꼴에서 만든 Championship HD를 11px로 찍어 반투명을 없애고 테두리를 둘러 3배로 키운다(번지지 않게 nearest).
    const PX = { size: 11, h: 13 };
    const STYLE = {
      pink: ['#ffa4cd', '#8b005a'], // (으)로 랭크 업! 과 같은 색 (원본 255,164,205 / 139,0,90)
      gold: ['#ffcd00', '#5a1800'], // 랭크 이름 글자 색 (원본 255,205,0 / 90,24,0)
      white: ['#ffffff', '#202020'],
    };
    const glyphCache = new Map();
    let pixelOk = !!root.document?.createElement;
    function pixelGlyph(str, style) {
      const key = style + '|' + str;
      if (glyphCache.has(key)) return glyphCache.get(key);
      try {
        const doc = root.document, src = doc.createElement('canvas'), g = src.getContext('2d', { willReadFrequently: true });
        const family = getComputedStyle(canvas).getPropertyValue('--game-display-font') || "'Championship HD','Malgun Gothic',sans-serif";
        g.font = `${PX.size}px ${family}`;
        const w = Math.ceil(g.measureText(str).width) + 3, h = PX.h;
        src.width = w; src.height = h;
        g.font = `${PX.size}px ${family}`; g.textBaseline = 'top'; g.fillStyle = '#fff'; g.fillText(str, 1, 1);
        const a = g.getImageData(0, 0, w, h).data, ink = new Uint8Array(w * h), fill = new Uint8Array(w * h);
        for (let i = 0; i < w * h; i++) ink[i] = a[i * 4 + 3] >= 128 ? 1 : 0;
        fill.set(ink);
        const out = g.createImageData(w, h), [fc, lc] = STYLE[style].map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)));
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          const i = y * w + x;
          let col = fill[i] ? fc : null;
          if (!col) for (let dy = -1; dy <= 1 && !col; dy++) for (let dx = -1; dx <= 1; dx++) {
            const xx = x + dx, yy = y + dy;
            if (xx >= 0 && yy >= 0 && xx < w && yy < h && fill[yy * w + xx]) { col = lc; break; }
          }
          if (col) { out.data.set(col, i * 4); out.data[i * 4 + 3] = 255; }
        }
        g.clearRect(0, 0, w, h); g.putImageData(out, 0, 0);
        const r = { canvas: src, w, h };
        glyphCache.set(key, r);
        return r;
      } catch { pixelOk = false; return null; }
    }
    /** 도트 글자. y는 글자 윗변(원작 화면 좌표) */
    function ptext(str, x, y, style = 'white', align = 'left') {
      const gl = pixelOk && pixelGlyph(str, style);
      if (!gl) return text(str, x, y + PX.h / 2, { size: 10, color: STYLE[style][0], shadow: STYLE[style][1], align });
      const left = align === 'center' ? x - gl.w / 2 : align === 'right' ? x - gl.w + 3 : x;
      ctx.drawImage(gl.canvas, Math.round(left) * K, Math.round(y) * K, gl.w * K, gl.h * K);
    }
    const pwidth = (str) => { const gl = pixelOk && pixelGlyph(str, 'white'); return gl ? gl.w - 3 : str.length * 11; };
    // 글꼴을 다 받은 뒤 다시 찍는다 (받기 전 글자는 다른 글꼴로 찍혔을 수 있다)
    root.document?.fonts?.load?.(`${PX.size}px 'Championship HD'`).then(() => { glyphCache.clear(); rows = null; draw(); }).catch(() => {});
    const medalPos = { x: L.medal[0], y: L.medal[1] };
    // ---- 결과 메시지 칸 (금색 창 안쪽 어두운 칸: x 18~240, y 16~150) ----
    const LH = PX.h;
    // 랭크 업 화면: 랭크 이름·RANK UP 아래 5줄 칸. '새로 열림' 화면: 머리말 아래 8줄 칸 (줄 높이 13 = 11px 글자 + 테두리)
    const listBox = () => (rankUp ? { x: 26, y: 78, w: 204, h: LH * 5, head: 0 } : { x: 26, y: 42, w: 204, h: LH * 8, head: 24 });
    const listVisible = () => msgs.length > 0 && t >= tl.end;
    let scroll = 0, rows = null;
    const fontOf = (size) => `${size * K}px ${getComputedStyle(canvas).getPropertyValue('--game-display-font') || "'Championship HD','Malgun Gothic',sans-serif"}`;
    const measure = (str) => { if (pixelOk) return pwidth(str); ctx.font = fontOf(10); const m = ctx.measureText?.(str); return (typeof m?.width === 'number' ? m.width : str.length * 10 * K * 0.9) / K; };
    const HL = '\u001b';
    /** 강조 칸(원작 0x1B 자리)을 나눈 글을 폭 w에 맞춰 줄로. 줄 = [{ text, hl }], '\n'은 원작 줄바꿈 */
    function wrapRich(str, w) {
      const lines = [];
      for (const para of str.split('\n')) {
        const chars = [];
        let on = false;
        for (const ch of para) { if (ch === HL) on = !on; else chars.push({ ch, hl: on }); }
        if (!chars.length) { lines.push([]); continue; }
        let start = 0;
        while (start < chars.length) {
          let end = start, lastSpace = -1;
          while (end < chars.length && measure(chars.slice(start, end + 1).map((c) => c.ch).join('')) <= w) { if (chars[end].ch === ' ') lastSpace = end; end++; }
          if (end < chars.length && lastSpace > start) end = lastSpace + 1;
          if (end === start) end = start + 1;
          const segs = [];
          for (const c of chars.slice(start, end)) { const lastSeg = segs[segs.length - 1]; if (lastSeg && lastSeg.hl === c.hl) lastSeg.text += c.ch; else segs.push({ text: c.ch, hl: c.hl }); }
          if (segs.length) segs[segs.length - 1].text = segs[segs.length - 1].text.replace(/ +$/, '');
          lines.push(segs);
          start = end;
          while (start < chars.length && chars[start].ch === ' ') start++;
        }
      }
      return lines;
    }
    function drawRich(segs, x, y) {
      let cx = x;
      for (const sg of segs) { if (!sg.text) continue; ptext(sg.text, cx, y, sg.hl ? 'gold' : 'white'); cx += measure(sg.text) + (sg.hl ? 1 : 0); } // 강조 칸 뒤 1px (테두리가 겹치지 않게)
    }
    // 목록: 메시지마다 첫 줄은 칸 왼쪽, 넘친 줄은 8px 들여 쓴다
    const layoutRows = (w) => msgs.flatMap((m) => wrapRich(m, w - 8).map((segs, k) => ({ segs, x: k ? 8 : 0 })));
    const maxScroll = () => Math.max(0, (rows?.length || 0) * LH - listBox().h); // 칸 높이가 줄 높이의 배수라 끝까지 내리면 줄이 딱 맞는다
    function drawMessages() {
      const b = listBox();
      if (!rankUp) ptext('새로 열림', 128, b.head, 'pink', 'center');
      const i = msgIndex();
      if (i < msgs.length) { // 지금 메시지 하나 + 몇 번째인지
        wrapRich(msgs[i], b.w).forEach((segs, k) => drawRich(segs, b.x, b.y + k * LH));
        ptext(`${i + 1}/${msgs.length}`, b.x + b.w, b.y + b.h - LH, 'pink', 'right');
        return;
      }
      rows ??= layoutRows(b.w - 6);
      ctx.save();
      ctx.beginPath(); ctx.rect(b.x * K, b.y * K, b.w * K, b.h * K); ctx.clip();
      rows.forEach((r, k) => {
        const y = b.y + k * LH - scroll;
        if (y < b.y - LH || y > b.y + b.h) return;
        drawRich(r.segs, b.x + r.x, y);
      });
      ctx.restore();
      const max = maxScroll();
      if (max > 0) { // 스크롤 막대
        const bar = Math.max(8, b.h * b.h / (b.h + max)), y = b.y + (b.h - bar) * (scroll / max);
        ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fillRect((b.x + b.w + 2) * K, b.y * K, 2 * K, b.h * K);
        ctx.fillStyle = '#ffe153'; ctx.fillRect((b.x + b.w + 2) * K, y * K, 2 * K, bar * K);
      }
    }
    // 휠·끌기: 목록 칸 위에서만 목록을 스크롤한다 (창 전체는 움직이지 않는다)
    const toScene = (e) => { const r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) * W / r.width - SX, y: (e.clientY - r.top) * H / r.height }; };
    const inList = (e) => { if (!listVisible()) return false; const p = toScene(e), b = listBox(); return p.x >= b.x && p.x <= b.x + b.w + 6 && p.y >= b.y && p.y <= b.y + b.h; };
    const scrollBy = (dy) => { const next = Math.max(0, Math.min(maxScroll(), scroll + dy)); if (next !== scroll) { scroll = next; draw(); } };
    let drag = null, dragged = false;
    canvas.addEventListener?.('wheel', (e) => {
      if (!inList(e) || maxScroll() <= 0) return;
      e.preventDefault();
      // 휠은 한 칸에 한 줄씩 (줄이 잘려 보이지 않게)
      scrollBy(Math.sign(e.deltaY) * LH * Math.max(1, Math.round(Math.abs(e.deltaMode === 1 ? e.deltaY : e.deltaY / 100))) - (scroll % LH));
    }, { passive: false });
    canvas.addEventListener?.('pointerdown', (e) => { dragged = false; if (inList(e) && maxScroll() > 0) drag = { y: toScene(e).y, moved: 0 }; });
    canvas.addEventListener?.('pointermove', (e) => {
      if (!drag) return;
      const y = toScene(e).y, dy = drag.y - y; drag.y = y; drag.moved += Math.abs(dy);
      if (drag.moved > 2) dragged = true;
      scrollBy(dy);
    });
    const endDrag = () => { if (drag) { drag = null; scrollBy(Math.round(scroll / LH) * LH - scroll); } }; // 놓으면 줄에 맞춘다
    canvas.addEventListener?.('pointerup', endDrag); canvas.addEventListener?.('pointercancel', endDrag); canvas.addEventListener?.('pointerleave', endDrag);
    // 끌어서 스크롤한 뒤의 클릭은 '건너뛰기'로 받지 않는다
    canvas.addEventListener?.('click', (e) => { if (dragged) { e.stopImmediatePropagation(); dragged = false; } }, true);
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
      const upScreen = rankUp && t >= tl.upScreen, unlockScreen = !rankUp && t >= tl.seq;
      const scr = upScreen || unlockScreen ? screens.up : screens.get;
      if (ready(scr)) ctx.drawImage(scr, SX * K, 0, SW * K, H * K);
      if (t < tl.land) darken();
      ctx.save();
      ctx.translate(SX * K, 0); // 여기부터 원작 아래 화면 좌표
      if (upScreen) {
        piece('rank-name-' + slots.rankAfter, L.rankName[0], L.rankName[1]);
        piece('rank-up', L.rankUp[0], L.rankUp[1]);
        if (msgs.length) drawMessages();
      } else if (unlockScreen) {
        drawMessages();
      } else {
        if (t >= tl.land && !(o.titleCell >= 0 && root.drawBattleTitle?.(ctx, o.titleCell, L.titleName[0], L.titleName[1], K))) text(o.title, L.titleName[0], L.titleName[1], { size: 15, color: '#ffe153', shadow: '#775a1a' });
        // 떨어지는 메달
        if (t < tl.land) {
          const p = ease(t / T.fall), y = -30 + (medalPos.y + 30) * p;
          drawMedal(medalPos.x, y);
        } else if (t < tl.orb || target < 0) drawMedal(medalPos.x, medalPos.y);
        if (t >= tl.text && (t < tl.b || !slots.need)) piece('medal-get', L.medalGet[0], L.medalGet[1]);
        if (t >= tl.b && slots.need) drawRankBar(rankUp && t >= tl.newNum ? slots.rankAfter : slots.rankBefore);
        // 메달이 빛 구슬이 되어 칸으로 날아간다
        if (target >= 0 && t >= tl.orb && t < tl.hit) {
          const p = orbAt({ x: medalPos.x + 16, y: medalPos.y + 16 }, slotCenter(target), Math.max(0, t - tl.fly) / T.fly);
          piece(t - tl.orb < fx.ticks.orb[0] ? 'orb-0' : 'orb-1', p.x, p.y); // 처음 5틱만 크고 그 뒤로는 작은 구슬 (실행 확인)
        }
        if (target >= 0) { const c = slotCenter(target); anim('burst', 'burst-', medalPos.x + 16, medalPos.y + 16, t - tl.fly, false); anim('burst', 'burst-', c.x, c.y, t - tl.hit, false); }
        if (rankUp) anim('break', 'break-', L.numberBreak[0], L.numberBreak[1], t - tl.break, false);
        anim('burst', 'burst-', medalPos.x + 16, medalPos.y + 16, t - tl.land, false);
      }
      for (const s of sparks) anim('spark', 'spark-', s.x, s.y, t - s.t, false);
      ctx.restore();
      if (t >= tl.land) darken();
    }
    function spawn() {
      // 떨어지는 메달 뒤에 반짝임을 남긴다 (원본 result_medallight)
      const falling = t < tl.land && t % 3 === 0;
      if (falling) {
        const y = -30 + (medalPos.y + 30) * ease(t / T.fall);
        sparks.push({ x: medalPos.x + 16 + (Math.random() * 24 - 12), y: y + 4 + Math.random() * 8, t });
      }
      while (sparks.length && t - sparks[0].t > 14) sparks.shift();
    }
    // 소리 순서 (원작을 실행해 확인 2027-01-02): 메달이 내려오는 동안 0x901 → 다 내려오면 결과 배경곡 → 칸에 들어간 뒤 타이틀 징글 → 랭크 업 화면에서 랭크 업 징글.
    // 누르거나 움직임 줄이기로 여러 장면을 건너뛰면 징글은 마지막 것 하나만 낸다
    const cues = [[tl.land, 'land'], [o.between ? tl.mid : before, 'title'], [rankUp ? tl.upScreen : Infinity, 'rankUp']];
    const fallSound = () => {
      root.ChampSound?.setLoop?.('medal', !stopped && t < tl.land);
      if (stopped) return;
      const due = [];
      while (cues.length && t >= cues[0][0]) due.push(cues.shift()[1]);
      if (due[0] === 'land') { o.onCue?.('land'); due.shift(); }
      if (due.length) o.onCue?.(due.at(-1));
    };
    // 전적·상금 화면에 차례를 넘긴다. resume()을 부르면 랭크 업·새로 열림 화면부터 잇는다 (뒤에 보일 것이 없으면 more = false)
    const more = rankUp || msgs.length > 0;
    function pause() {
      if (waiting) return;
      waiting = true;
      cancelAnimationFrame(raf);
      o.between(() => {
        if (passed || stopped) return;
        passed = true; waiting = false; last = 0; sparks.length = 0;
        t = !more || reduce ? tl.end : rankUp ? tl.upScreen : tl.seq;
        raf = requestAnimationFrame(frame);
      }, more);
    }
    function frame(now) {
      if (stopped || canvas.isConnected === false) { stopped = true; fallSound(); return; } // 결과 창을 닫으면 멈춘다
      if (!last) last = now;
      const ticks = Math.min(6, Math.floor((now - last) / (1000 / 60)));
      for (let i = 0; i < ticks && t < (passed ? tl.end : tl.mid); i++) { t += 1; spawn(); if (t === tl.fly && target >= 0) root.ChampSound?.play?.('medalFly'); }
      fallSound();
      if (ticks) last += ticks * (1000 / 60);
      draw();
      if (!passed && t >= tl.mid) return pause();
      if (t < tl.end || !passed) raf = requestAnimationFrame(frame);
      else { draw(); o.onDone?.(); }
    }
    raf = requestAnimationFrame(frame);
    for (const im of [atlas, medal, screens.get, screens.up, side.bg, side.win, ...ownedImgs]) im.onload = () => { if (t >= tl.end) draw(); };
    return {
      // 누르면 한 단계씩: 메시지 앞이면 첫 메시지로, 메시지 중이면 다음 메시지로, 마지막 뒤면 목록(끝)으로
      skip() {
        if (t >= tl.end || waiting) return;
        sparks.length = 0;
        if (!passed) { t = tl.mid; fallSound(); draw(); pause(); return; }
        if (!msgs.length) t = tl.end;
        else if (t < tl.seq) t = tl.seq;
        else t = Math.min(tl.end, tl.seq + (msgIndex() + 1) * MSG);
        fallSound();
        draw();
      },
      skipAll() { passed = true; if (t < tl.end) { t = tl.end; sparks.length = 0; fallSound(); draw(); } },
      stop() { stopped = true; fallSound(); cancelAnimationFrame(raf); },
      get done() { return t >= tl.end; },
      timeline: tl,
    };
  };
})(window);
