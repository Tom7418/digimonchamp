// 사냥 화면 전환 (원작을 직접 실행해 프레임마다 확인 — docs/design.md '사냥 화면 전환', 그림은 tools/extract_scene_fx.py)
// 들어갈 때: 고른 표식에서 흰 육각형(녹색 테두리)이 한 겹씩 퍼져 화면을 덮고, 하얘진 뒤 사냥터가 16단계로 나타난다.
// 시간이 다 됐을 때: 양쪽 셔터가 점점 빨라지며 16프레임 만에 닫히고 어두워진다. '사냥 종료'를 눌러 나올 때는 원작도 셔터가 없다.
(function (root) {
  'use strict';
  const HEX = { dx: 25, dy: 28, odd: -14, ring: 3, first: 3, size: 32, cell: 14 };
  const WHITE = { from: 7, tick: 5, steps: 16 }, REVEAL = 48, HOLD = 60;
  const SHUT = { frames: 16, dark: 96 };

  /** 가운데에서 몇 겹째 육각형인지 (홀수 열은 반 칸 위) */
  function ringOf(col, row) {
    const dx = Math.abs(col), dy = Math.abs(row * 2 + (col % 2 ? HEX.odd / 14 : 0));
    return Math.max(dx, (dx + dy) / 2);
  }
  /** w×h 화면을 (cx, cy)에서 덮는 육각형들: {x, y, ring} */
  function hexGrid(w, h, cx, cy) {
    const out = [], half = HEX.size / 2;
    for (let c = -Math.ceil((cx + half) / HEX.dx); c <= Math.ceil((w - cx + half) / HEX.dx); c++)
      for (let r = -Math.ceil((cy + half) / HEX.dy); r <= Math.ceil((h - cy + half) / HEX.dy) + 1; r++)
        out.push({ x: cx + c * HEX.dx, y: cy + r * HEX.dy + (c % 2 ? HEX.odd : 0), ring: ringOf(c, r) });
    return out;
  }
  const whiteAt = (t) => Math.max(0, Math.min(1, (Math.floor((t - WHITE.from) / WHITE.tick) + 1) / WHITE.steps));
  /** 셔터 반쪽이 가운데에서 떨어진 거리: 1, 2, 3…px씩 빨라진다 (넓은 화면은 비율로 늘림) */
  const shutterGap = (t, start) => Math.max(0, start * (1 - (t * (t + 1)) / (SHUT.frames * (SHUT.frames + 1))));

  const images = {};
  const img = (src) => images[src] ??= Object.assign(new root.Image(), { src });
  const ready = (im) => im.complete && im.naturalWidth > 0;
  const reduced = () => !!root.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  /** 60프레임 기준으로 step(프레임 수)을 부른다. 멈추는 함수를 돌려준다 */
  function clock(step) {
    let last = 0, rest = 0, alive = true;
    const frame = (now) => {
      if (!alive) return;
      rest += last ? Math.min(0.1, (now - last) / 1000) * 60 : 1;
      last = now;
      const n = Math.floor(rest); rest -= n;
      if (n) step(n);
      if (alive) root.requestAnimationFrame(frame);
    };
    root.requestAnimationFrame(frame);
    return () => { alive = false; };
  }

  /**
   * 사냥터로 들어가기. at = 표식의 화면 좌표. 화면이 하얘지면 onCovered()를 한 번 부르고, loaded()가 참이 되면 걷어 낸다.
   * 누르거나 Esc로 바로 넘어간다. 모달 위에 그려야 해서 따로 dialog를 쓴다.
   */
  function enter({ at, onCovered, loaded = () => true }) {
    if (reduced() || typeof root.HTMLDialogElement !== 'function') return void onCovered();
    const doc = root.document, el = doc.createElement('dialog');
    el.className = 'hunt-transition';
    el.setAttribute('aria-label', '사냥터로 이동하는 중');
    const canvas = doc.createElement('canvas');
    el.append(canvas);
    const vw = root.innerWidth, vh = root.innerHeight, S = Math.max(2, Math.round(Math.min(vw / 256, vh / 192)));
    const w = canvas.width = Math.ceil(vw / S), h = canvas.height = Math.ceil(vh / S);
    canvas.style.cssText = `width:${w * S}px;height:${h * S}px`;
    const ctx = canvas.getContext('2d'), sheet = img('assets/hunt/globe-icons.png');
    const grid = hexGrid(w, h, Math.round((at?.x ?? vw / 2) / S), Math.round((at?.y ?? vh / 2) / S));
    const covered = Math.max(HEX.first + HEX.ring * Math.max(...grid.map((g) => g.ring)), WHITE.from + WHITE.tick * (WHITE.steps - 1));
    let t = 0, out = -1, wait = 0, called = false;
    const close = () => { stop(); el.close(); el.remove(); };
    const cover = () => { if (!called) { called = true; onCovered(); } };
    function draw() {
      ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, w, h);
      if (out >= 0) { ctx.globalAlpha = 1 - Math.floor(out / (REVEAL / 16)) / 16; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); return; }
      for (const g of grid) {
        if (t < HEX.first + HEX.ring * g.ring) continue;
        if (ready(sheet)) ctx.drawImage(sheet, HEX.cell * 32, 0, 32, 32, g.x - 16, g.y - 16, 32, 32);
        else { ctx.fillStyle = '#fff'; ctx.fillRect(g.x - 13, g.y - 14, 26, 28); }
      }
      ctx.globalAlpha = whiteAt(t); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
    }
    const stop = clock((n) => {
      if (out >= 0) out += n;
      else if ((t += n) >= covered) { cover(); if (loaded() || (wait += n) >= HOLD) out = 0; }
      if (out >= REVEAL) return close();
      draw();
    });
    const skip = () => { cover(); close(); };
    el.addEventListener('click', skip);
    el.addEventListener('cancel', (e) => { e.preventDefault(); skip(); });
    doc.body.append(el);
    el.showModal();
  }

  /** 시간이 다 된 사냥 화면 위에서 셔터를 닫는다. 다 어두워지면 onDone. 돌려준 stop()은 바로 거둔다 */
  function shutter(host, onDone) {
    if (reduced() || !host) { onDone(); return { stop() {} }; }
    const doc = root.document, canvas = doc.createElement('canvas');
    canvas.className = 'hunt-timeup';
    canvas.setAttribute('aria-hidden', 'true');
    const box = host.getBoundingClientRect(), S = Math.max(0.5, box.height / 192), w = canvas.width = Math.max(2, Math.ceil(box.width / S));
    canvas.height = 192;
    const ctx = canvas.getContext('2d'), left = img('assets/hunt/shutter-left.png'), right = img('assets/hunt/shutter-right.png');
    const mid = Math.round(w / 2), start = mid + 8;
    let t = 0, done = false;
    function draw() {
      ctx.globalAlpha = 1; ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, w, 192);
      const gap = Math.round(shutterGap(Math.min(t, SHUT.frames), start)), lx = mid - 128 - gap, rx = mid - 16 + gap;
      // 그림(반쪽 128칸)보다 넓은 화면은 바깥쪽 한 줄을 늘여 잇는다
      if (ready(left)) { if (lx > 0) ctx.drawImage(left, 0, 0, 1, 192, 0, 0, lx, 192); ctx.drawImage(left, lx, 0); }
      if (ready(right)) { if (rx + 144 < w) ctx.drawImage(right, 143, 0, 1, 192, rx + 144, 0, w - rx - 144, 192); ctx.drawImage(right, rx, 0); }
      const dark = Math.max(0, Math.min(1, (t - SHUT.frames) / SHUT.dark));
      if (dark) { ctx.globalAlpha = dark; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, 192); }
    }
    const stop = () => { if (done) return; done = true; halt(); canvas.remove(); };
    const halt = clock((n) => { t += n; draw(); if (t >= SHUT.frames + SHUT.dark) { onDone(); stop(); } });
    canvas.addEventListener('click', () => { if (t >= SHUT.frames) { onDone(); stop(); } });
    host.append(canvas);
    return { stop };
  }
  // 셔터 그림은 사냥 중에 미리 읽어 둔다 (닫히는 시간이 0.3초라 그때 읽으면 늦다)
  const preload = () => { img('assets/hunt/shutter-left.png'); img('assets/hunt/shutter-right.png'); };
  root.HuntTransition = { enter, shutter, preload, ringOf, hexGrid, whiteAt, shutterGap };
})(typeof window !== 'undefined' ? window : globalThis);
