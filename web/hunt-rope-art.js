// 사냥 로프 원본 그림 (형규 지정 2026-12-24: 단색 선 → 원작 로프 시트).
// 시트·색·배치는 원본 overlay9_0을 따른다 (tools/extract_hunt_ropes.py, docs/hunt-rope-art-audit.json).
//  - 시트: α = nomalrope, β = hardrope, γ = digirope (arm9 로프 표 0x020C8DCC)
//  - 색: 팔레트 줄 = 로프 번호 ÷ 3 → 디지 파랑, 하드 초록, 클론 노랑, 알테마 빨강 (0x2118BB4, 0x2117B7C)
//  - 궤적: 그린 길을 따라 20px마다 입자(시퀀스 0·1 중 무작위) 하나, 동시에 20개까지 (0x2117660~0x2117728)
//  - 고리: 디지몬을 감으면 궤적을 지우고 그 디지몬 자리에 시퀀스 2 (0x2117F80, 0x2118000)
//  - 줄: 펜을 누르고 있는 동안 디지몬에서 펜까지 마디(시퀀스 3, 빨간 깜빡임 때 6)를 16px마다,
//    min(5, 거리/16 + 1)개. 5개면 거리/5 길이로 늘인다. 세로 굵기 = 남은 게이지 비율(최소 0.3). 양 끝에 점(시퀀스 4) (0x2118810~)
(function (root) {
  'use strict';
  const GRADE_SHEET = ['nomalrope', 'hardrope', 'digirope'];
  const FAMILY_ROW = { digi: 0, hard: 1, clone: 2, ultima: 3 };
  const TRAIL_STEP = 20, TRAIL_MAX = 20, LINK = 16, LINK_MAX = 5, MIN_THICK = 0.3;

  /** 로프 id(digi1·hard2·clone3·ultima1 …) → 시트 이름·팔레트 줄 */
  function ropeLook(id) {
    const s = String(id || 'digi1'), family = s.replace(/[0-9]+$/, ''), tier = Math.max(1, Math.min(3, Number(s.match(/[0-9]+$/)?.[0]) || 1));
    return { sheet: GRADE_SHEET[tier - 1], row: FAMILY_ROW[family] ?? 0 };
  }
  /** 빨간 줄 깜빡임 (원본 로프 상태 4·5): 40~80px는 32프레임마다 2프레임, 80px 이상은 7프레임마다 1프레임 */
  function redFlash(zone, frame) {
    if (zone === 'tense') return frame % 32 >= 30;
    if (zone === 'pull' || zone === 'snap') return frame % 7 === 6;
    return false;
  }

  root.createHuntRopeArt = function (data = root.HUNT_ROPE_ART, loadImage) {
    const images = new Map();
    const imageOf = (key) => {
      if (!images.has(key)) {
        const im = loadImage ? loadImage(key) : Object.assign(new Image(), { src: `assets/hunt/${key}.png` });
        images.set(key, im);
      }
      return images.get(key);
    };
    const ready = (im) => im && im.complete !== false && (im.naturalWidth ?? 1) > 0;
    const seqLength = (meta, s) => meta.sequences[s].frames.reduce((n, f) => n + f[1], 0);
    /** 시퀀스 s의 age초 때 칸 번호 (반복 안 하는 시퀀스는 끝나면 null) */
    function cellAt(meta, s, age) {
      const seq = meta.sequences[s]; if (!seq) return null;
      let tick = age * 60; const total = seqLength(meta, s);
      if (seq.loop) tick %= total; else if (tick >= total) return null;
      for (const [cell, hold] of seq.frames) { if (tick < hold) return cell; tick -= hold; }
      return seq.frames.at(-1)[0];
    }
    /** 칸 하나를 원점(x, y)에 그린다. angle·sx·sy는 원점 기준 회전·늘이기 (원본 OAM 아핀) */
    function drawCell(ctx, look, cell, x, y, angle = 0, sx = 1, sy = 1) {
      const meta = data?.[look.sheet]; if (!meta || cell == null) return false;
      const im = imageOf(look.sheet); if (!ready(im)) return false;
      ctx.save(); ctx.translate(x, y);
      if (angle) ctx.rotate(angle);
      if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);
      ctx.drawImage(im, cell * meta.width, look.row * meta.height, meta.width, meta.height, meta.left, meta.top, meta.width, meta.height);
      ctx.restore();
      return true;
    }
    const duration = (look, s) => { const meta = data?.[look.sheet]; return meta?.sequences[s] ? seqLength(meta, s) / 60 : 0; };

    /** 궤적 입자 모음. add(점들)로 그린 길을 넘기면 20px마다 입자를 놓는다 */
    function createTrail(rng = Math.random) {
      const parts = []; let last = null, carry = 0;
      return {
        parts,
        start(p) { last = { x: p.x, y: p.y }; carry = 0; },
        to(p, look) {
          if (!last) return this.start(p);
          let dx = p.x - last.x, dy = p.y - last.y, len = Math.hypot(dx, dy);
          if (!len) return;
          let walked = TRAIL_STEP - carry;
          while (walked <= len) {
            const t = walked / len;
            parts.push({ x: last.x + dx * t, y: last.y + dy * t, seq: rng() < 0.5 ? 0 : 1, age: 0, look });
            if (parts.length > TRAIL_MAX) parts.shift(); // 원본은 20칸을 돌려 쓴다 → 가장 오래된 것이 바뀐다
            walked += TRAIL_STEP;
          }
          carry = (carry + len) % TRAIL_STEP;
          last = { x: p.x, y: p.y };
        },
        end() { last = null; carry = 0; },
        clear() { parts.length = 0; last = null; carry = 0; },
        update(dt) { for (const q of parts) q.age += dt; for (let i = parts.length - 1; i >= 0; i--) if (parts[i].age >= duration(parts[i].look, parts[i].seq)) parts.splice(i, 1); },
        draw(ctx) { for (const q of parts) drawCell(ctx, q.look, cellAt(data[q.look.sheet], q.seq, q.age), q.x, q.y); },
      };
    }
    /** 고리 닫힘 연출 (시퀀스 2) */
    function ring(x, y, look) { return { x, y, look, age: 0, left: duration(look, 2) }; }
    function drawRing(ctx, r) { return drawCell(ctx, r.look, cellAt(data[r.look.sheet], 2, r.age), r.x, r.y); }

    /** 디지몬(a)에서 펜(b)까지의 로프 줄. ratio = 남은 게이지 비율, red = 빨간 깜빡임 */
    function drawTether(ctx, a, b, look, ratio = 1, red = false) {
      const meta = data?.[look.sheet]; if (!meta) return false;
      const dx = b.x - a.x, dy = b.y - a.y, dist = Math.hypot(dx, dy);
      const dot = meta.sequences[4].frames[0][0], link = meta.sequences[red ? 6 : 3].frames[0][0];
      if (dist > 11) {
        const angle = Math.atan2(dy, dx), ux = dx / dist, uy = dy / dist;
        const n = Math.min(LINK_MAX, Math.floor(dist / LINK) % 16 + 1);
        const thick = Math.max(MIN_THICK, Math.min(1, ratio));
        const stretch = n === LINK_MAX ? dist / LINK_MAX / LINK : 1;
        let x = a.x, y = a.y;
        for (let i = 0; i < n; i++) {
          drawCell(ctx, look, link, x, y, angle, stretch, thick);
          if (n === LINK_MAX) { x += ux * LINK * stretch; y += uy * LINK * stretch; }
          else if (i !== n - 2) { x += ux * LINK; y += uy * LINK; }
          else { x = b.x - ux * LINK; y = b.y - uy * LINK; }
        }
      }
      drawCell(ctx, look, dot, a.x, a.y);
      drawCell(ctx, look, dot, b.x, b.y);
      return true;
    }
    return { ropeLook, redFlash, cellAt, drawCell, duration, createTrail, ring, drawRing, drawTether, imageOf };
  };
  root.createHuntRopeArt.ropeLook = ropeLook;
  root.createHuntRopeArt.redFlash = redFlash;
})(typeof window !== 'undefined' ? window : globalThis);
