'use strict';
// 사냥터 선택 지구본 (원작 장면 9 = overlay12, gate_select). 근거는 docs/design.md '사냥터 선택 지구본'.
// 자료: tools/extract_hunt_globe.py → assets/hunt/globe.js·globe-day.png·globe-night.png·globe-icons.png·globe-space.png
// 원작은 DS 3D(정사영, 1단위 = 1px, 낮 구 반지름 100)로 그리고, 웹판은 2D 캔버스에서 화소마다 구 표면의 위경도를 계산한다.
(function (root) {
  const SIZE = 240;
  const DS_R = 100;            // 원본 world_day 배율 100. 정사영 ±128×±96이라 화면 px와 같다
  const UNIT = 65536;          // 원본 각도 단위(한 바퀴)
  const DRAG_K = 0.61 * 128;   // 0x021101F8: 이동 px × (244/400) × 128 = 회전 각도(원본 단위)
  const SPIN_MAX = 0x800;      // 손을 뗀 뒤 매 프레임 회전 상한(11.25°)
  const TURN_FRAMES = 15;      // 고른 사냥터를 앞으로 돌리는 프레임(0x02112D24)
  const ICON_TICK = 5;         // 표식 동작 한 칸 5프레임(obj_world_GateIcon.nanr)
  const GO_TICK = 2.5;         // 출발할 때 표식 동작은 두 배로 빠르다(칸 10~14가 약 12프레임, 원작을 실행해 확인 2027-01-02)
  const HIT = 16;              // 표식 셀 32×32의 반(원본 px)

  // 표식 색(globe-icons.png 줄): 원본 사냥터 표(arm9 0x020C8A80 + 번호 × 0x24)의 10번째 값 − 2. 없으면 0(녹색)
  const GATE_ROW = { '미끌미끌 늪': 4, '파도치는 해변': 1, '암반 계곡': 2, '크롬 광산': 3, '기계 공장': 3, '하수도': 4, '눈의 왕국': 5, '바위산': 2, '용암지대': 7, '이글이글 사막': 6, '오아시스': 6, '잉카 유적': 6 };

  const textures = {};
  function withTexture(name) {
    if (textures[name] || typeof Image !== 'function') return;
    const t = textures[name] = { data: null };
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = c.height = 256;
      const x = c.getContext('2d');
      x.drawImage(img, 0, 0);
      t.data = x.getImageData(0, 0, 256, 256).data;
    };
    img.src = `assets/hunt/${name}.png`;
  }
  const icons = typeof Image === 'function' ? Object.assign(new Image(), { src: 'assets/hunt/globe-icons.png' }) : null;

  // 3×3 행렬(행 우선). M은 원본 좌표 → 화면 좌표(x 오른쪽, y 위, z 보는 사람 쪽)
  const mul = (a, b) => [0, 1, 2].map((r) => [0, 1, 2].map((c) => a[r][0] * b[0][c] + a[r][1] * b[1][c] + a[r][2] * b[2][c]));
  const apply = (m, v) => [0, 1, 2].map((r) => m[r][0] * v[0] + m[r][1] * v[1] + m[r][2] * v[2]);
  function axisAngle(a, t) {
    const [x, y, z] = a, c = Math.cos(t), s = Math.sin(t), k = 1 - c;
    return [[c + x * x * k, x * y * k - z * s, x * z * k + y * s],
      [y * x * k + z * s, c + y * y * k, y * z * k - x * s],
      [z * x * k - y * s, z * y * k + x * s, c + z * z * k]];
  }
  function orthonormal(m) {
    const n = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
    const a = n(m[0]), b0 = m[1], d = a[0] * b0[0] + a[1] * b0[1] + a[2] * b0[2];
    const b = n(b0.map((x, i) => x - d * a[i]));
    return [a, b, [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]];
  }
  // 첫 방향: Y축 180°(0x0210FB90). 경도 180°(다이나 초원 부근)가 정면
  const START = [[-1, 0, 0], [0, 1, 0], [0, 0, -1]];
  /** 화면에서 끈 만큼(원본 px, 화면 y 아래) 돌리는 회전. 축 (dy, dx, 0), 각도 = |이동| × DRAG_K(limit > 0이면 그 값까지) */
  function dragRotation(dx, dy, limit = 0) {
    const d = Math.hypot(dx, dy);
    if (!d) return { axis: null, angle: 0, matrix: null };
    let angle = d * DRAG_K;
    if (limit > 0 && angle > limit) angle = limit;
    const axis = [dy / d, dx / d, 0];
    return { axis, angle, matrix: axisAngle(axis, (angle / UNIT) * Math.PI * 2) };
  }
  /** 회전음 음높이: SND 트랙 음높이 = 0.75 × 각도 − 768(1/64 반음, 0x02110360~0x02110388) → 재생 속도 */
  const spinRate = (angle) => Math.pow(2, (0.75 * angle - 768) / 768);
  /** 밤 질감 알파(0~7): 해 방향 열부터 128열. 0x0210FD8C가 시각이 바뀌면 다시 쓴다 */
  function nightAlpha(col, sunAngle) {
    const lr = (col - (sunAngle >> 8)) & 255;
    if (lr >= 128) return 0;
    if (lr < 8) return lr;
    if (lr <= 120) return 7;
    return ((-120 - lr) & 0xff) & 7;
  }
  // A3I5 알파 3비트 → 5비트(a×4 + a÷2) → 0~1
  const ALPHA5 = [0, 1, 2, 3, 4, 5, 6, 7].map((a) => (a * 4 + (a >> 1)) / 31);

  // 재입장용으로 기본 자세의 지표면 한 장만 보관한다. 캔버스·표식·이벤트는 창마다 새로 만든다.
  let initialSurface = null;
  function mount(host, opt) {
    const G = root.HUNT_GLOBE;
    if (!G || !host) return null;
    const fields = opt.fields || [];
    // 표식은 랭크·타이틀 조건을 채운 사냥터에만 만든다(0x021126F4)
    const gates = G.gates.map((g) => ({ ...g, index: fields.findIndex((f) => f.id === g.field) }))
      .filter((g) => g.index >= 0 && fields[g.index].unlocked !== false);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE;
    canvas.className = 'hunt-globe-canvas';
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', '사냥터 지구본: 끌어서 돌리고, 표식을 눌러 고른 뒤 한 번 더 누르면 출발');
    host.replaceChildren(canvas);
    const ctx = canvas.getContext('2d');
    let workingImage = null, lastSurface = null;
    const R = SIZE / 2 - 6, K = DS_R / R; // 캔버스 px × K = 원본 px
    const sunAt = (hour) => root.ChampCore?.globeSunAngle?.(hour) ?? 0x6000;
    let sun = sunAt(opt.hour ?? 12);
    const initialMatrix = START.map((r) => r.slice());
    let M = initialMatrix;
    let selected = null, turn = null, spin = null, drag = null, go = null, alive = true, raf = 0, last = 0, clock = 0, iconAt = 0;

    function setSpin(next) {
      spin = next;
      root.ChampSound?.setLoop?.('globe', !!spin);
      if (spin) root.ChampSound?.setLoopRate?.('globe', spinRate(spin.angle));
    }
    const rotate = (r) => { if (r) M = orthonormal(mul(r, M)); };

    function step(frames) {
      if (turn) {
        turn.frame = Math.min(TURN_FRAMES, turn.frame + frames);
        const t = turn.frame / TURN_FRAMES;
        M = orthonormal(mul(axisAngle(turn.axis, turn.angle * (t >= 1 ? 1 : Math.sin(t * Math.PI / 2))), turn.from));
        if (turn.frame >= TURN_FRAMES) turn = null;
      } else if (spin && !drag) rotate(axisAngle(spin.axis, (spin.angle * frames / UNIT) * Math.PI * 2));
      if (!go) return;
      go.frame += frames;
      if (go.stage === 'icon' && go.frame >= 5 * GO_TICK) {
        Object.assign(go, { stage: 'zoom', frame: 0, spinAngle: 0 });
        root.ChampSound?.play?.('globeGo');
      } else if (go.stage === 'zoom') {
        // 0x02112014: 배율을 프레임마다 0x20/0x1000씩 줄여(최소 0x400) 확대하고, 화면 z축 회전 각도를 프레임마다 0x20씩 키운다
        go.scale = Math.max(0.25, 1 - go.frame / 128);
        go.spinAngle += 0x20 * frames;
        rotate(axisAngle([0, 0, 1], (go.spinAngle * frames / UNIT) * Math.PI * 2));
        if (!go.done) { // 원작은 확대를 시작할 때 육각형이 함께 퍼진다 (hunt-transition.js가 덮는다)
          go.done = true;
          // 확대 중 날짜·시간이나 입장 조건이 바뀔 수 있다.
          if (opt.onGo?.(go.index) === false) go = null;
        }
      }
    }

    function frame(now) {
      if (!alive) return;
      const dt = Math.min(0.1, last ? (now - last) / 1000 : 0);
      last = now;
      clock += dt * 60;
      step(dt * 60);
      if (!alive) return; // 출발 콜백에서 창을 닫았으면 다음 프레임도 예약하지 않는다.
      draw();
      raf = requestAnimationFrame(frame);
    }

    function project(out, day, night, r) {
      const U0 = G.U0, light = [-0.35, 0.45, 0.82], [m0, m1, m2] = M;
      for (let py = 0; py < SIZE; py++) {
        const ny = -(py + 0.5 - SIZE / 2) / r;
        for (let px = 0; px < SIZE; px++) {
          const o = (py * SIZE + px) * 4, nx = (px + 0.5 - SIZE / 2) / r, rr = nx * nx + ny * ny;
          if (rr > 1) { out[o + 3] = 0; continue; }
          const nz = Math.sqrt(1 - rr);
          // 화면 → 원본: Mᵀ
          const wx = m0[0] * nx + m1[0] * ny + m2[0] * nz, wy = m0[1] * nx + m1[1] * ny + m2[1] * nz, wz = m0[2] * nx + m1[2] * ny + m2[2] * nz;
          let u = U0 + Math.atan2(wx, wz) / (2 * Math.PI); u -= Math.floor(u);
          const v = Math.acos(Math.max(-1, Math.min(1, wy))) / Math.PI;
          const col = Math.min(255, u * 256 | 0), ti = ((Math.min(255, v * 256 | 0) * 256) + col) * 4;
          let rC = day[ti], gC = day[ti + 1], bC = day[ti + 2];
          const a = night ? ALPHA5[nightAlpha(col, sun)] : 0;
          if (a) { rC += (night[ti] - rC) * a; gC += (night[ti + 1] - gC) * a; bC += (night[ti + 2] - bC) * a; }
          // 음영은 웹판 값(원본 빛 설정은 design.md에 기록. 화면 확인 전이라 쓰지 않음)
          const shade = (0.6 + 0.45 * Math.max(0, nx * light[0] + ny * light[1] + nz * light[2])) * (0.85 + 0.15 * nz);
          out[o] = Math.min(255, rC * shade); out[o + 1] = Math.min(255, gC * shade); out[o + 2] = Math.min(255, bC * shade);
          out[o + 3] = rr > 0.985 ? 200 : 255;
        }
      }
    }

    function surface(day, night, r) {
      // 회전은 M을 새 행렬로 교체한다. 시각·확대율·늦게 도착한 야간 그림도 바뀔 때만 다시 투영한다.
      const initial = M === initialMatrix && r === R;
      const prev = initial ? initialSurface : lastSurface;
      if (prev && (initial || prev.matrix === M) && prev.r === r && prev.sun === sun &&
          prev.day === day && prev.night === night && prev.u0 === G.U0) return prev.img;
      // 회전할 때 공용 지표면을 덮어쓰지 않도록 작업용 한 장을 재사용한다.
      const img = initial ? ctx.createImageData(SIZE, SIZE) : (workingImage ??= ctx.createImageData(SIZE, SIZE));
      project(img.data, day, night, r);
      const next = { img, day, night, sun, r, u0: G.U0, matrix: M };
      if (initial) initialSurface = next;
      else lastSurface = next;
      return img;
    }

    function draw() {
      const day = textures['globe-day']?.data, night = textures['globe-night']?.data;
      const r = R / (go?.scale ?? 1);
      if (day) ctx.putImageData(surface(day, night, r), 0, 0);
      else ctx.clearRect(0, 0, SIZE, SIZE);
      if (!go || go.stage === 'icon') {
        ctx.strokeStyle = 'rgba(150,200,255,.55)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(SIZE / 2, SIZE / 2, r + 1, 0, Math.PI * 2); ctx.stroke();
      }
      // 표식: 보통 셀 0, 고르면 0~9 반복(시퀀스 0), 출발하면 10~14 한 번(시퀀스 1). 지구본 뒤쪽(z ≤ 0)은 그리지 않는다
      ctx.imageSmoothingEnabled = false;
      const t = Math.floor((clock - iconAt) / ICON_TICK), size = Math.round(32 / K);
      for (const g of gates) g.screen = null;
      const shown = gates.map((g) => ({ g, p: apply(M, g.v) })).filter((x) => x.p[2] > 0).sort((a, b) => a.p[2] - b.p[2]);
      for (const { g, p } of shown) {
        const sx = SIZE / 2 + p[0] * r, sy = SIZE / 2 - p[1] * r;
        g.screen = { x: sx, y: sy, z: p[2] };
        const sel = selected === g.index;
        const cell = sel && go ? 10 + Math.min(4, Math.floor(go.frame / GO_TICK)) : sel ? t % 10 : 0;
        if (icons?.complete && icons.naturalWidth) ctx.drawImage(icons, cell * 32, (GATE_ROW[g.field] ?? 0) * 32, 32, 32, Math.round(sx - size / 2), Math.round(sy - size / 2), size, size);
        else { ctx.fillStyle = '#6aff00'; ctx.fillRect(sx - 3, sy - 3, 6, 6); }
      }
    }

    function local(e) {
      const b = canvas.getBoundingClientRect();
      return { x: (e.clientX - b.left) * SIZE / b.width, y: (e.clientY - b.top) * SIZE / b.height };
    }
    /** 누른 자리의 표식. 여럿이면 가장 앞(z가 큰) 것(0x021128BC) */
    const gateAt = (p) => gates.filter((g) => g.screen && Math.abs(g.screen.x - p.x) * K <= HIT && Math.abs(g.screen.y - p.y) * K <= HIT)
      .sort((a, b) => b.screen.z - a.screen.z)[0];
    const onGlobe = (p) => Math.hypot(p.x - SIZE / 2, p.y - SIZE / 2) <= R;

    canvas.addEventListener('pointerdown', (e) => {
      if (go) return;
      const p = local(e), hit = gateAt(p);
      if (hit) {
        // 표식을 누르면 회전·회전음을 멈추고 MENU_SE_010_2B. 고른 표식을 다시 누르면 출발(입장료가 모자라면 그대로)
        setSpin(null);
        root.ChampSound?.play?.('globeGate');
        if (hit.index === selected && !turn) confirm();
        else pick(hit.index, true);
        return;
      }
      if (!onGlobe(p)) return;
      // 지구본을 누르면 회전·회전음을 멈추고 고른 표식을 푼다(0x02110110, 0x0211301C)
      setSpin(null); turn = null;
      if (selected != null) { selected = null; opt.onPick?.(null, true); }
      drag = { x: p.x, y: p.y, t: e.timeStamp || performance.now(), last: null };
      canvas.setPointerCapture?.(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const p = local(e), now = e.timeStamp || performance.now();
      const dx = (p.x - drag.x) * K, dy = (p.y - drag.y) * K;
      rotate(dragRotation(dx, dy).matrix);
      drag.last = { dx, dy, dt: Math.max(1, now - drag.t) };
      Object.assign(drag, { x: p.x, y: p.y, t: now });
    });
    canvas.addEventListener('pointerup', (e) => {
      if (!drag) return;
      const l = drag.last, still = (e.timeStamp || performance.now()) - drag.t;
      drag = null;
      // 손을 뗄 때 마지막 프레임 이동이 가로나 세로로 1px을 넘으면 그 회전을 매 프레임 계속한다(감속 없음, 상한 0x800, 0x02110160)
      if (!l || still > 50) return;
      const f = (1000 / 60) / l.dt, fx = l.dx * f, fy = l.dy * f;
      if (Math.abs(fx) > 1 || Math.abs(fy) > 1) {
        const r = dragRotation(fx, fy, SPIN_MAX);
        setSpin({ axis: r.axis, angle: r.angle });
      }
    });
    canvas.addEventListener('pointercancel', () => { drag = null; });

    function pick(index, fromGlobe = false) {
      const g = gates.find((x) => x.index === index);
      if (!g || go) return;
      setSpin(null);
      selected = index;
      iconAt = clock;
      // 0x02112990: 지금 방향에서 정면(0,0,1)까지 가장 짧은 호로, 15프레임 동안 각도 × sin(진행 × 90°)
      const p = apply(M, g.v), n = Math.hypot(p[0], p[1]);
      const angle = Math.acos(Math.max(-1, Math.min(1, p[2] / Math.hypot(...p))));
      turn = n > 1e-6 ? { axis: [p[1] / n, -p[0] / n, 0], angle, from: M, frame: 0 } : null;
      opt.onPick?.(index, fromGlobe);
    }
    function confirm() {
      if (selected == null || go) return;
      if (opt.canGo && !opt.canGo(selected)) return;
      go = { index: selected, stage: 'icon', frame: 0, scale: 1 };
      iconAt = clock;
    }
    withTexture('globe-day');
    withTexture('globe-night');
    raf = requestAnimationFrame(frame);
    const api = {
      pick,
      confirm,
      cancel() { go = null; },
      setHour: (hour) => { sun = sunAt(hour); },
      selected: () => selected,
      // 지금 보이는 표식의 캔버스 좌표(점검·테스트용)
      visible: () => gates.filter((g) => g.screen).map((g) => ({ index: g.index, field: g.field, ...g.screen })),
      destroy() { alive = false; setSpin(null); if (raf) cancelAnimationFrame(raf); },
    };
    canvas.globe = api;
    return api;
  }
  root.HuntGlobe = { mount, dragRotation, spinRate, nightAlpha, axisAngle, apply, START, DRAG_K, SPIN_MAX };
})(typeof window !== 'undefined' ? window : globalThis);
