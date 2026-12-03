// 사냥터 날씨 그리기 (규칙은 src/core/hunt-weather.ts: 원본 arm9 0x020C9FBC 계절 표, 사냥 시작 때 한 번 정함)
// 원본은 common/<이름>.nsbmd·.nsbta(화면을 덮는 판에 흐르는 텍스처)를 정사영으로 사냥 화면 맨 앞에 그린다(overlay0 0x02121754).
// 그 모델 파일을 아직 받지 못해(형규 PC의 root/common), 웹판은 같은 종류의 날씨를 입자로 근사해 그린다(웹판 근사).
// 입자 위치는 번호와 시각만으로 정해서 따로 상태를 들고 다니지 않는다.
(function (root) {
  const W = 960, H = 560;
  // 번호별 0~1 고정 난수
  const hash = (i, k) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
  const wrap = (v, m) => ((v % m) + m) % m;

  // 종류별 입자 수·색 (웹판 근사 값)
  const KINDS = {
    rain: { count: 150 },
    wind: { count: 46 },
    mist: { count: 9 },
    sandstome: { count: 170 },
    snowstome: { count: 190 },
    spark: { count: 120 },
  };

  function particles(kind) { return KINDS[kind]?.count ?? 0; }

  /** o: {kind, t(초), cam:{x,y}, zoom, night} — 화면 좌표(960×560)로 그린다 */
  function draw(ctx, o) {
    const kind = o?.kind;
    if (!KINDS[kind]) return false;
    const t = o.t || 0, zoom = o.zoom || 1;
    // 지도를 따라 조금 움직여 화면에 붙은 느낌을 줄인다
    const px = -(o.cam?.x || 0) * zoom * 0.6, py = -(o.cam?.y || 0) * zoom * 0.6;
    const dim = o.night ? 0.72 : 1;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    const n = particles(kind);
    if (kind === 'rain') {
      ctx.fillStyle = `rgba(40,70,110,${0.10 * dim})`; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = `rgba(205,225,255,${0.55 * dim})`; ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const sp = 520 + hash(i, 1) * 260, len = 12 + hash(i, 2) * 10;
        const x = wrap(hash(i, 3) * W + px - t * sp * 0.28, W), y = wrap(hash(i, 4) * H + py + t * sp, H + 40) - 20;
        ctx.moveTo(x, y); ctx.lineTo(x - len * 0.28, y + len);
      }
      ctx.stroke();
      // 땅에 튀는 물방울
      ctx.fillStyle = `rgba(220,235,255,${0.5 * dim})`;
      for (let i = 0; i < 24; i++) {
        const cycle = 0.45 + hash(i, 5) * 0.3, age = wrap(t + hash(i, 6) * cycle, cycle) / cycle;
        if (age > 0.35) continue;
        const x = wrap(hash(i, 7) * W + px, W), y = wrap(hash(i, 8) * H + py, H), r = 2 + age * 10;
        ctx.fillRect(Math.round(x - r), Math.round(y), 2, 1); ctx.fillRect(Math.round(x + r), Math.round(y), 2, 1);
      }
    } else if (kind === 'wind') {
      ctx.strokeStyle = `rgba(255,255,255,${0.38 * dim})`; ctx.lineWidth = 2; ctx.lineCap = 'round';
      for (let i = 0; i < n; i++) {
        const sp = 420 + hash(i, 1) * 320, len = 50 + hash(i, 2) * 90;
        const x = wrap(hash(i, 3) * (W + 300) + px + t * sp, W + 300) - 150, y0 = wrap(hash(i, 4) * H + py, H);
        const wave = Math.sin(t * 3 + i) * 6;
        ctx.beginPath(); ctx.moveTo(x - len, y0 + wave); ctx.quadraticCurveTo(x - len / 2, y0 + wave - 7, x, y0 + wave); ctx.stroke();
      }
      // 날리는 잎
      for (let i = 0; i < 14; i++) {
        const sp = 260 + hash(i, 9) * 160;
        const x = wrap(hash(i, 10) * W + px + t * sp, W), y = wrap(hash(i, 11) * H + py + Math.sin(t * 4 + i) * 14, H);
        ctx.fillStyle = i % 2 ? `rgba(120,170,70,${0.8 * dim})` : `rgba(170,190,80,${0.8 * dim})`;
        ctx.fillRect(Math.round(x), Math.round(y), 3, 2);
      }
    } else if (kind === 'mist') {
      for (let i = 0; i < n; i++) {
        const r = 170 + hash(i, 1) * 160, sp = 10 + hash(i, 2) * 18;
        const x = wrap(hash(i, 3) * (W + 2 * r) + px * 0.5 + t * sp, W + 2 * r) - r, y = wrap(hash(i, 4) * H + py * 0.5, H + r) - r / 2;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, `rgba(235,240,245,${0.34 * dim})`); g.addColorStop(1, 'rgba(235,240,245,0)');
        ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
      }
      ctx.fillStyle = `rgba(225,232,238,${0.16 * dim})`; ctx.fillRect(0, 0, W, H);
    } else if (kind === 'sandstome') {
      ctx.fillStyle = `rgba(196,150,82,${0.30 * dim})`; ctx.fillRect(0, 0, W, H);
      for (let i = 0; i < n; i++) {
        const sp = 380 + hash(i, 1) * 420, len = 4 + Math.round(hash(i, 5) * 8);
        const x = wrap(hash(i, 3) * W + px + t * sp, W), y = wrap(hash(i, 4) * H + py + Math.sin(t * 5 + i) * 4 + t * 40, H);
        ctx.fillStyle = i % 3 ? `rgba(232,196,128,${0.85 * dim})` : `rgba(150,108,56,${0.85 * dim})`;
        ctx.fillRect(Math.round(x), Math.round(y), len, 2);
      }
    } else if (kind === 'snowstome') {
      ctx.fillStyle = `rgba(235,242,250,${0.14 * dim})`; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = `rgba(255,255,255,${0.95 * dim})`;
      for (let i = 0; i < n; i++) {
        const sp = 70 + hash(i, 1) * 110, s = hash(i, 2) < 0.3 ? 4 : hash(i, 2) < 0.7 ? 3 : 2;
        const x = wrap(hash(i, 3) * W + px + t * (90 + sp * 0.8) + Math.sin(t * 1.8 + i) * 10, W);
        const y = wrap(hash(i, 4) * H + py + t * sp, H);
        ctx.fillRect(Math.round(x), Math.round(y), s, s);
      }
    } else if (kind === 'spark') {
      for (let i = 0; i < n; i++) {
        const life = 1.6 + hash(i, 1) * 1.6, age = wrap(t + hash(i, 2) * life, life) / life;
        const x = wrap(hash(i, 3) * W + px + Math.sin(t * 2 + i) * 12 + age * 30, W), y = wrap(hash(i, 4) * H + py, H) - age * 120;
        const a = (1 - age) * dim;
        // 어두운 테두리를 먼저 깔아 용암 위에서도 보이게
        ctx.fillStyle = `rgba(60,16,0,${a * 0.6})`; ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 5, 5);
        ctx.fillStyle = age < 0.45 ? `rgba(255,248,190,${a})` : `rgba(255,170,60,${a})`;
        const sz = hash(i, 5) < 0.3 ? 4 : 3;
        ctx.fillRect(Math.round(x), Math.round(y), sz, sz);
      }
    }
    ctx.restore();
    return true;
  }

  root.HuntWeather = { draw, particles, KINDS };
})(typeof window !== 'undefined' ? window : globalThis);
