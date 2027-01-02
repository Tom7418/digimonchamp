// 사냥터 물·용암 움직임 (웹판 현대식 연출, 형규 요청 2026-12-01)
// 원본은 움직이는 칸(field_hmNN_anim.bsa)을 2장(지도 10·11은 3장) 번갈아 바꾼다(유지 시간은 liquid.js ticks, 60분의 1초).
// 웹판은 같은 원본 프레임을 쓰되
//  - 다음 프레임으로 서서히 섞어 넘기고
//  - 줄마다 1px 단위로 좌우 물결(도트가 번지지 않게 정수 이동)을 주고, 원본 물 자리(마스크) 밖으로는 넘치지 않게 자른다
//  - 물: 햇빛 반짝임(밤에는 약하게), 늪: 느리고 탁하게, 용암: 느린 흐름·밝기 맥동·불티
// '원작 그대로'를 고르면 원본처럼 프레임만 바꾼다(설정 champion-fx-v1, 화면 아래 버튼).
(function (root) {
  'use strict';
  const STORE = 'champion-fx-v1';
  /** 종류별 연출 값 (웹판 임의 값) */
  const LOOK = {
    water: { amp: 1, wave: 34, speed: 1.4, blend: true, sparkle: 1 / 420, glow: 0, embers: 0 },
    swamp: { amp: 1, wave: 48, speed: 0.7, blend: true, sparkle: 1 / 2400, glow: 0, embers: 0 },
    lava: { amp: 1, wave: 52, speed: 0.55, blend: true, sparkle: 0, glow: 0.16, embers: 36 },
    still: { amp: 0, wave: 1, speed: 0, blend: false, sparkle: 0, glow: 0, embers: 0 },
  };
  let classic = false;
  try { classic = JSON.parse(root.localStorage?.getItem(STORE) || '{}').liquid === 'classic'; } catch { /* 저장이 막혀도 기본값 */ }

  /** 원본 프레임 순서와 유지 시간으로 t초의 프레임 i, 다음 프레임 j, 섞는 비율 f(원작 모드는 0) */
  function frameAt(meta, t, smooth) {
    const ticks = meta.ticks?.length ? meta.ticks : [20];
    const total = ticks.reduce((a, b) => a + b, 0);
    let x = ((t * 60) % total + total) % total;
    let i = 0;
    while (i < ticks.length - 1 && x >= ticks[i]) x -= ticks[i++];
    const j = (i + 1) % meta.frames;
    if (!smooth) return { i, j, f: 0 };
    const p = x / ticks[i];
    // 유지 시간의 뒤쪽 절반 동안 부드럽게 다음 프레임으로 (smoothstep)
    const q = Math.max(0, Math.min(1, (p - 0.5) * 2));
    return { i, j, f: q * q * (3 - 2 * q) };
  }
  /** 지도 y줄의 좌우 물결(정수 px). 두 물결을 겹쳐 반복이 덜 보이게 */
  function waveOffset(y, t, look) {
    if (!look.amp) return 0;
    const a = Math.sin((y / look.wave) * Math.PI * 2 + t * look.speed);
    const b = Math.sin((y / (look.wave * 0.41)) * Math.PI * 2 - t * look.speed * 1.63);
    return Math.round(look.amp * (a * 0.8 + b * 0.5));
  }
  /** 마스크(알파 배열)에서 반짝임·불티 자리를 고른다. rng를 넣으면 같은 결과 */
  function samplePoints(alpha, w, h, every, rng = Math.random, cap = 2400) {
    const out = [];
    if (!every) return out;
    const step = 4;
    for (let y = 0; y < h; y += step) for (let x = 0; x < w; x += step) {
      if (!alpha[(y * w + x) * 4 + 3]) continue;
      if (rng() < every * step * step) out.push({ x: x + Math.floor(rng() * step), y: y + Math.floor(rng() * step), phase: rng() * Math.PI * 2, rate: 0.6 + rng() * 1.4 });
      if (out.length >= cap) return out;
    }
    return out;
  }

  const maps = new Map();
  function load(key) {
    const meta = root.HUNT_LIQUID?.[key];
    if (!meta) return null;
    if (!maps.has(key)) {
      const frames = Array.from({ length: meta.frames }, (_, i) => {
        const img = new Image();
        img.src = `assets/fields/liquid/${key}_${i}.png`;
        return img;
      });
      maps.set(key, { key, meta, look: LOOK[meta.kind] || LOOK.water, frames, points: null, embers: [] });
    }
    return maps.get(key);
  }
  const ready = (m) => m.frames.every((f) => f.complete && f.naturalWidth);
  function points(m) {
    if (m.points) return m.points;
    const every = m.look.sparkle || (m.look.embers ? 1 / 900 : 0);
    if (!every) return (m.points = []);
    try {
      const c = document.createElement('canvas');
      c.width = m.frames[0].naturalWidth;
      c.height = m.frames[0].naturalHeight;
      const x = c.getContext('2d');
      x.drawImage(m.frames[0], 0, 0);
      m.points = samplePoints(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height, every);
    } catch { m.points = []; }
    return m.points;
  }

  /** 원본 물 자리(첫 프레임의 불투명 픽셀)를 감싸는 사각형 + 물결 여유 2px. 화면 중 이 사각형만 그린다(0.52.1 최적화) */
  function bounds(m) {
    if (m.bounds !== undefined) return m.bounds;
    try {
      const w = m.frames[0].naturalWidth, h = m.frames[0].naturalHeight;
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(m.frames[0], 0, 0);
      const a = x.getImageData(0, 0, w, h).data;
      let x0 = w, y0 = h, x1 = -1, y1 = -1;
      for (let y = 0; y < h; y++) for (let i = y * w * 4 + 3, xx = 0; xx < w; xx++, i += 4) if (a[i]) { if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (y < y0) y0 = y; y1 = y; }
      m.bounds = x1 < 0 ? null : { x0: Math.max(0, x0 - 2), y0: Math.max(0, y0 - 2), x1: Math.min(w, x1 + 3), y1: Math.min(h, y1 + 3) };
    } catch { m.bounds = false; }
    return m.bounds;
  }
  let off = null, offCtx = null, lastSig = '', lastT = -1;
  function surface(w, h) {
    // 매 프레임 그리는 작업 캔버스라 도트 배율 캐시를 쓰지 않게 표시한다 (pixel-scale.js markDynamic)
    if (!off) { off = document.createElement('canvas'); offCtx = off.getContext('2d'); root.PixelScale?.markDynamic?.(off); }
    if (off.width < w || off.height < h) { off.width = Math.max(off.width, w); off.height = Math.max(off.height, h); }
    offCtx.setTransform(1, 0, 0, 1, 0, 0);
    offCtx.globalAlpha = 1;
    offCtx.globalCompositeOperation = 'source-over';
    offCtx.clearRect(0, 0, w, h);
    offCtx.imageSmoothingEnabled = false;
    return offCtx;
  }

  /**
   * 사냥 화면 그리기에서 지도 바로 뒤에 부른다. ctx는 이미 사냥 좌표(카메라·확대)로 바뀐 상태.
   * @param o {key, t(초), dt, view:{x,y}(지도에서 사냥 영역의 시작), size:{w,h}, cam:{x,y}, zoom, night}
   */
  function draw(ctx, o) {
    const m = load(o.key);
    if (!m || !ready(m)) return;
    const look = m.look, smooth = !classic && look.blend;
    const { i, j, f } = frameAt(m.meta, o.t, smooth);
    const zoom = o.zoom || 1;
    // 화면에 보이는 사냥 좌표 범위(1px 여유) → 원본 지도 좌표
    let hx = Math.max(0, Math.floor(o.cam?.x || 0) - 2), hy = Math.max(0, Math.floor(o.cam?.y || 0) - 2);
    let vw = Math.min((o.size?.w ?? 960) - hx, Math.ceil((o.w || 960) / zoom) + 4);
    let vh = Math.min((o.size?.h ?? 560) - hy, Math.ceil(560 / zoom) + 4);
    if (vw <= 0 || vh <= 0) return;
    let sx = (o.view?.x || 0) + hx, sy = (o.view?.y || 0) + hy;
    // 보이는 범위를 물 자리 사각형으로 줄인다 (물이 없는 곳은 그리지 않음)
    const b = bounds(m);
    if (b === null) return;
    if (b) {
      const nx0 = Math.max(sx, b.x0), ny0 = Math.max(sy, b.y0), nx1 = Math.min(sx + vw, b.x1), ny1 = Math.min(sy + vh, b.y1);
      if (nx1 <= nx0 || ny1 <= ny0) return;
      hx += nx0 - sx; hy += ny0 - sy; vw = nx1 - nx0; vh = ny1 - ny0; sx = nx0; sy = ny0;
    }
    if (classic || !look.amp) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(m.frames[i], sx, sy, vw, vh, hx, hy, vw, vh);
      if (f > 0) { ctx.globalAlpha = f; ctx.drawImage(m.frames[j], sx, sy, vw, vh, hx, hy, vw, vh); ctx.globalAlpha = 1; }
      return;
    }
    // 물결 작업 그림은 초당 24번만 새로 만든다(0.52.1 최적화). 그 사이 프레임은 지난 그림을 그대로 붙인다.
    // 카메라·확대·보이는 범위가 바뀌면 바로 새로 만든다
    const sig = `${o.key}:${sx},${sy},${vw},${vh}:${hx},${hy}`;
    const fresh = sig !== lastSig || Math.abs(o.t - lastT) >= 1 / 24 || o.t < lastT;
    if (!fresh) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(off, 0, 0, vw, vh, hx, hy, vw, vh);
      if (look.embers) drawEmbers(ctx, m, o, hx, hy, vw, vh);
      return;
    }
    lastSig = sig; lastT = o.t;
    root.PixelScale?.touch?.(off);
    const c = surface(vw, vh);
    // 물결의 정수 이동량이 같은 연속 행은 한 번에 복사한다. 혼합 비율과 원본 좌표는 그대로 둔다.
    let start = 0, dx = waveOffset(sy, o.t, look);
    for (let end = 1; end <= vh; end++) {
      const next = end < vh ? waveOffset(sy + end, o.t, look) : null;
      if (next === dx) continue;
      const rows = end - start;
      c.globalAlpha = 1;
      c.drawImage(m.frames[i], sx, sy + start, vw, rows, dx, start, vw, rows);
      if (f > 0) {
        c.globalAlpha = f;
        c.drawImage(m.frames[j], sx, sy + start, vw, rows, dx, start, vw, rows);
      }
      start = end;
      dx = next;
    }
    c.globalAlpha = 1;
    // 원본 물 자리 밖으로 넘친 픽셀은 자른다 (바닥은 원본 그대로)
    c.globalCompositeOperation = 'destination-in';
    c.drawImage(m.frames[0], sx, sy, vw, vh, 0, 0, vw, vh);
    c.globalCompositeOperation = 'source-over';
    if (look.glow) {
      // 용암 밝기 맥동: 같은 그림을 더하기로 한 번 더
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = look.glow * (0.55 + 0.45 * Math.sin(o.t * 1.1));
      c.drawImage(off, 0, 0, vw, vh, 0, 0, vw, vh);
      c.globalAlpha = 1;
      c.globalCompositeOperation = 'source-over';
    }
    if (look.sparkle) {
      // 햇빛 반짝임: 짧게 반짝였다 사라진다(sin^12). 밤에는 약하게
      const strength = o.night ? 0.35 : 1;
      for (const p of points(m)) {
        const x = p.x - (o.view?.x || 0) - hx, y = p.y - (o.view?.y || 0) - hy;
        if (x < 0 || y < 0 || x >= vw || y >= vh) continue;
        const s = Math.sin(o.t * p.rate + p.phase);
        if (s <= 0.86) continue;
        const a = Math.pow((s - 0.86) / 0.14, 2) * strength;
        c.fillStyle = `rgba(255,255,255,${a.toFixed(3)})`;
        c.fillRect(x, y, 1, 1);
        if (a > 0.6) { c.fillStyle = `rgba(255,255,255,${(a * 0.45).toFixed(3)})`; c.fillRect(x - 1, y, 3, 1); c.fillRect(x, y - 1, 1, 3); }
      }
    }
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(off, 0, 0, vw, vh, hx, hy, vw, vh);
    if (look.embers) drawEmbers(ctx, m, o, hx, hy, vw, vh);
  }

  /** 용암 불티: 보이는 용암 자리에서 생겨 흔들리며 올라가다 사라진다 */
  function drawEmbers(ctx, m, o, hx, hy, vw, vh) {
    const pts = points(m).filter((p) => {
      const x = p.x - (o.view?.x || 0), y = p.y - (o.view?.y || 0);
      return x >= hx && y >= hy && x < hx + vw && y < hy + vh;
    });
    const dt = Math.min(0.1, Math.max(0, o.dt || 0));
    if (pts.length && m.embers.length < m.look.embers && Math.random() < dt * 14) {
      const p = pts[Math.floor(Math.random() * pts.length)];
      m.embers.push({ x: p.x - (o.view?.x || 0), y: p.y - (o.view?.y || 0), vy: -(6 + Math.random() * 10), life: 0, max: 1.4 + Math.random() * 1.6, sway: Math.random() * 6.28 });
    }
    for (const e of m.embers) {
      e.life += dt;
      e.y += e.vy * dt;
      e.x += Math.sin(e.sway + e.life * 3) * 4 * dt;
    }
    m.embers = m.embers.filter((e) => e.life < e.max);
    for (const e of m.embers) {
      const k = 1 - e.life / e.max;
      ctx.fillStyle = k > 0.5 ? `rgba(255,214,107,${k.toFixed(3)})` : `rgba(255,106,42,${(k * 1.6).toFixed(3)})`;
      ctx.fillRect(Math.round(e.x), Math.round(e.y), 1, 1);
    }
  }

  function setClassic(v) {
    classic = !!v;
    try { root.localStorage?.setItem(STORE, JSON.stringify({ liquid: classic ? 'classic' : 'modern' })); } catch { /* 이번 접속만 */ }
    sync();
  }
  function sync() {
    for (const b of root.document?.querySelectorAll?.('[data-liquid-toggle]') || []) {
      b.textContent = classic ? '물결 원작' : '물결 효과';
      b.setAttribute('aria-pressed', String(!classic));
      b.title = classic ? '사냥터 물·용암을 원작처럼 2장 번갈아 보여 줍니다 (누르면 현대식 효과)' : '사냥터 물·용암에 부드러운 물결·반짝임·불티를 더합니다 (누르면 원작 그대로)';
    }
  }
  // 단추는 옵션 창처럼 나중에 그려질 수 있어 누름은 문서에서 받고, 새로 그린 뒤에는 sync()로 글자를 채운다
  if (root.document?.addEventListener) {
    root.document.addEventListener('click', (e) => { if (e.target?.closest?.('[data-liquid-toggle]')) setClassic(!classic); });
    sync();
  }

  root.HuntLiquid = { draw, load, frameAt, waveOffset, samplePoints, LOOK, STORE, get classic() { return classic; }, setClassic, sync };
})(typeof window !== 'undefined' ? window : globalThis);
