'use strict';
// 사냥터 선택 지구본 (원작 gate_select: 3D 구에 위경도 지도 질감, 사냥터 16곳 표식).
// 자료는 tools/extract_hunt_globe.py → assets/hunt/globe.js·globe-day.png·globe-icons.png·globe-space.png.
// 원작은 DS 3D로 그리지만 웹판은 2D 캔버스에서 화소마다 구 표면의 위경도를 계산해 질감을 입힌다(웹판 방식).
// 끌어서 돌리고, 표식을 누르면 그 사냥터가 앞으로 오도록 돌며 고른다. 돌아가는 동안 원작 MENU_LOOP_SE_012_2.
(function (root) {
  const SIZE = 240;
  let texData = null, texWaiters = [];
  function withTexture(cb) {
    if (texData) return cb(texData);
    texWaiters.push(cb);
    if (texWaiters.length > 1) return;
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = c.height = 256;
      const x = c.getContext('2d');
      x.drawImage(img, 0, 0);
      texData = x.getImageData(0, 0, 256, 256).data;
      texWaiters.splice(0).forEach((f) => f(texData));
    };
    img.src = 'assets/hunt/globe-day.png';
  }
  const icons = typeof Image === 'function' ? Object.assign(new Image(), { src: 'assets/hunt/globe-icons.png' }) : null;

  // 원본 좌표(y 위)를 화면 쪽으로: 먼저 y축으로 yaw, 다음 x축으로 pitch. z가 보는 사람 쪽
  function toView(v, yaw, pitch) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const x = v[0] * cy + v[2] * sy, z0 = -v[0] * sy + v[2] * cy;
    return [x, v[1] * cp - z0 * sp, v[1] * sp + z0 * cp];
  }
  // 그 사냥터가 정면(0,0,1)에 오는 각도
  function facing(v) { return { yaw: -Math.atan2(v[0], v[2]), pitch: Math.atan2(v[1], Math.hypot(v[0], v[2])) }; }
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

  function mount(host, opt) {
    const G = root.HUNT_GLOBE;
    if (!G || !host) return null;
    const fields = opt.fields || [];
    const state = opt.state || (opt.state = { yaw: 0, pitch: 0.35, selected: null });
    const gates = G.gates.map((g) => ({ ...g, index: fields.findIndex((f) => f.id === g.field) })).filter((g) => g.index >= 0);
    if (state.selected == null) {
      const first = gates.find((g) => fields[g.index].open) || gates[0];
      if (first) Object.assign(state, facing(first.v), { selected: first.index });
    }
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE;
    canvas.className = 'hunt-globe-canvas';
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', '사냥터 지구본: 끌어서 돌리고 표식을 눌러 사냥터를 고르세요');
    host.replaceChildren(canvas);
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(SIZE, SIZE);
    let target = null, drag = null, spin = { yaw: 0, pitch: 0 }, raf = 0, alive = true, last = 0, moving = false;
    const R = SIZE / 2 - 6;

    function setMoving(on) {
      if (on === moving) return;
      moving = on;
      root.ChampSound?.setLoop?.('globe', on);
    }
    function render(now) {
      if (!alive) return;
      raf = 0;
      const dt = Math.min(0.05, last ? (now - last) / 1000 : 0);
      last = now;
      let busy = false;
      if (target) {
        const dy = wrap(target.yaw - state.yaw), dp = target.pitch - state.pitch, k = 1 - Math.pow(0.0015, dt);
        state.yaw += dy * k; state.pitch += dp * k;
        if (Math.abs(dy) < 0.002 && Math.abs(dp) < 0.002) { state.yaw = target.yaw; state.pitch = target.pitch; target = null; }
        busy = true;
      } else if (!drag && (Math.abs(spin.yaw) > 0.01 || Math.abs(spin.pitch) > 0.01)) {
        state.yaw += spin.yaw * dt; state.pitch = Math.max(-1.3, Math.min(1.3, state.pitch + spin.pitch * dt));
        const f = Math.pow(0.04, dt); spin.yaw *= f; spin.pitch *= f;
        busy = true;
      }
      setMoving(busy || !!drag?.moved);
      draw(now);
      if (busy || drag) raf = requestAnimationFrame(render);
      else raf = requestAnimationFrame(idle);
    }
    // 표식 반짝임만 다시 그린다(초당 약 10번)
    function idle(now) { if (!alive) return; raf = 0; setTimeout(() => { if (alive && !raf) raf = requestAnimationFrame(render); }, 90); }
    function kick() { if (!raf && alive) raf = requestAnimationFrame(render); }

    function draw(now) {
      const t = texData, out = img.data, night = opt.night;
      if (t) {
        const cy = Math.cos(-state.yaw), sy = Math.sin(-state.yaw), cp = Math.cos(-state.pitch), sp = Math.sin(-state.pitch);
        const U0 = G.U0, light = [-0.35, 0.45, 0.82];
        for (let py = 0; py < SIZE; py++) {
          const ny = -(py + 0.5 - SIZE / 2) / R;
          for (let px = 0; px < SIZE; px++) {
            const o = (py * SIZE + px) * 4, nx = (px + 0.5 - SIZE / 2) / R, rr = nx * nx + ny * ny;
            if (rr > 1) { out[o + 3] = 0; continue; }
            const nz = Math.sqrt(1 - rr);
            // 화면 → 원본 좌표: x축 -pitch, 다음 y축 -yaw
            const y1 = ny * cp - nz * sp, z1 = ny * sp + nz * cp;
            const wx = nx * cy + z1 * sy, wz = -nx * sy + z1 * cy;
            let u = U0 + Math.atan2(wx, wz) / (2 * Math.PI); u -= Math.floor(u);
            const v = Math.acos(Math.max(-1, Math.min(1, y1))) / Math.PI;
            const ti = ((Math.min(255, v * 256 | 0) * 256) + (u * 256 | 0)) * 4;
            let shade = 0.6 + 0.45 * Math.max(0, nx * light[0] + ny * light[1] + nz * light[2]);
            shade *= 0.85 + 0.15 * nz; // 가장자리 어둡게
            if (night) shade *= 0.55;
            out[o] = Math.min(255, t[ti] * shade * (night ? 0.8 : 1));
            out[o + 1] = Math.min(255, t[ti + 1] * shade * (night ? 0.85 : 1));
            out[o + 2] = Math.min(255, t[ti + 2] * shade);
            out[o + 3] = rr > 0.985 ? 200 : 255;
          }
        }
        ctx.putImageData(img, 0, 0);
      } else ctx.clearRect(0, 0, SIZE, SIZE);
      // 대기 테두리
      ctx.strokeStyle = 'rgba(150,200,255,.55)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(SIZE / 2, SIZE / 2, R + 1, 0, Math.PI * 2); ctx.stroke();
      // 사냥터 표식: 열린 곳은 원본 반짝임 셀 0~5, 닫힌 곳은 작은 셀 8, 고른 곳은 육각 판 10~14
      const frame = Math.floor(now / 110);
      ctx.imageSmoothingEnabled = false;
      for (const g of gates) {
        const p = toView(g.v, state.yaw, state.pitch);
        if (p[2] < 0.12) { g.screen = null; continue; }
        const sx = SIZE / 2 + p[0] * R, sy = SIZE / 2 - p[1] * R, f = fields[g.index];
        g.screen = { x: sx, y: sy };
        const sel = state.selected === g.index;
        const cell = sel ? 10 + (frame % 5) : f.open ? frame % 6 : 8;
        if (icons?.complete) ctx.drawImage(icons, cell * 32, 0, 32, 32, Math.round(sx - 16), Math.round(sy - 16), 32, 32);
        else { ctx.fillStyle = f.open ? '#b9a6ff' : '#555'; ctx.fillRect(sx - 3, sy - 3, 6, 6); }
      }
    }

    function local(e) {
      const r = canvas.getBoundingClientRect();
      return { x: (e.clientX - r.left) * SIZE / r.width, y: (e.clientY - r.top) * SIZE / r.height };
    }
    canvas.addEventListener('pointerdown', (e) => {
      const p = local(e);
      drag = { x: p.x, y: p.y, sx: p.x, sy: p.y, t: performance.now(), moved: false };
      target = null; spin = { yaw: 0, pitch: 0 };
      canvas.setPointerCapture?.(e.pointerId);
      kick();
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const p = local(e), now = performance.now(), dt = Math.max(0.008, (now - drag.t) / 1000);
      const dx = (p.x - drag.x) / R, dy = (p.y - drag.y) / R;
      state.yaw += dx; state.pitch = Math.max(-1.3, Math.min(1.3, state.pitch + dy));
      spin = { yaw: dx / dt, pitch: dy / dt };
      drag.x = p.x; drag.y = p.y; drag.t = now;
      if (Math.hypot(p.x - drag.sx, p.y - drag.sy) > 4) drag.moved = true;
      kick();
    });
    const end = (e) => {
      if (!drag) return;
      const p = local(e), wasDrag = drag.moved;
      drag = null;
      if (!wasDrag) {
        spin = { yaw: 0, pitch: 0 };
        const hit = gates.filter((g) => g.screen && Math.hypot(g.screen.x - p.x, g.screen.y - p.y) < 16)
          .sort((a, b) => Math.hypot(a.screen.x - p.x, a.screen.y - p.y) - Math.hypot(b.screen.x - p.x, b.screen.y - p.y))[0];
        if (hit) pick(hit.index, true);
      }
      kick();
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', () => { drag = null; kick(); });

    function pick(index, fromGlobe = false) {
      const g = gates.find((x) => x.index === index);
      if (!g) return;
      state.selected = index;
      const f = facing(g.v);
      target = { yaw: state.yaw + wrap(f.yaw - state.yaw), pitch: f.pitch };
      opt.onPick?.(index, fromGlobe);
      kick();
    }
    withTexture(() => kick());
    if (icons && !icons.complete) icons.addEventListener('load', kick, { once: true });
    kick();
    const api = {
      pick,
      // 지금 보이는 표식의 캔버스 좌표(점검·테스트용)
      visible: () => gates.filter((g) => g.screen).map((g) => ({ index: g.index, field: g.field, ...g.screen })),
      destroy() { alive = false; setMoving(false); if (raf) cancelAnimationFrame(raf); },
    };
    canvas.globe = api;
    return api;
  }
  root.HuntGlobe = { mount, facing, toView };
})(typeof window !== 'undefined' ? window : globalThis);
