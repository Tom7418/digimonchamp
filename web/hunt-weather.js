// 사냥터 날씨 그리기 (규칙은 src/core/hunt-weather.ts: 원본 arm9 0x020C9FBC 계절 표, 사냥 시작 때 한 번 정함)
// 원본은 common/<이름>.nsbmd·.nsbta(화면을 덮는 판에 흐르는 텍스처)를 정사영으로 사냥 화면 맨 앞에 그린다(overlay0 0x02121754).
// 2026-12-03부터 그 원본 모델을 그대로 그린다(tools/extract_hunt_weather_models.py → assets/hunt/weather/models.js):
// DS 화면 256×192 판의 삼각형마다 텍스처를 아핀으로 붙이고, nsbta의 텍스처 이동(60fps 프레임마다)·nsbma의 재질 알파(spark)를 따른다.
// 웹 화면(960×560)에는 DS 화면을 가로에 맞춰 3.75배로 키워 가운데에 덮는다(웹판 배치). 모델이 없거나 그림을 못 읽으면 아래 입자 근사로 그린다.
(function (root) {
  const H = 560;
  let W = 960; // 보이는 폭은 화면 비율에 따라 넓어진다 (game.js fitHuntWidth)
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

  // ---------- 원본 모델 ----------
  const images = {};
  function texture(model) {
    if (typeof Image === 'undefined') return null;
    let im = images[model.tex];
    if (!im) { im = images[model.tex] = new Image(); im.src = model.tex; }
    return im.complete && im.naturalWidth ? im : null;
  }
  /** 프레임 f에서 재질 알파(0~1). nsbma 런 길이 [[프레임 수, 0~31]] 또는 기본 알파 */
  function matAlpha(mat, f) {
    if (!mat.alpha) return mat.baseAlpha ?? 1;
    let k = f % mat.alpha.reduce((n, r) => n + r[0], 0);
    for (const [n, v] of mat.alpha) { if (k < n) return v / 31; k -= n; }
    return 0;
  }
  /** 세 점의 (텍스처 픽셀 → 화면) 아핀 변환 [a,b,c,d,e,f] */
  function affine(tri, tw, th, ou, ov, s, x0, y0) {
    const [p, q, r] = tri;
    const u0 = (p[2] + ou) * tw, v0 = (p[3] + ov) * th, u1 = (q[2] + ou) * tw, v1 = (q[3] + ov) * th, u2 = (r[2] + ou) * tw, v2 = (r[3] + ov) * th;
    const X0 = x0 + p[0] * s, Y0 = y0 + p[1] * s, X1 = x0 + q[0] * s, Y1 = y0 + q[1] * s, X2 = x0 + r[0] * s, Y2 = y0 + r[1] * s;
    const du1 = u1 - u0, dv1 = v1 - v0, du2 = u2 - u0, dv2 = v2 - v0, det = du1 * dv2 - du2 * dv1;
    if (!det) return null;
    const a = ((X1 - X0) * dv2 - (X2 - X0) * dv1) / det, c = ((X2 - X0) * du1 - (X1 - X0) * du2) / det;
    const b = ((Y1 - Y0) * dv2 - (Y2 - Y0) * dv1) / det, d = ((Y2 - Y0) * du1 - (Y1 - Y0) * du2) / det;
    return [a, b, c, d, X0 - a * u0 - c * v0, Y0 - b * u0 - d * v0];
  }
  function drawModel(ctx, model, t) {
    const img = texture(model);
    if (!img || typeof ctx.createPattern !== 'function') return false;
    const pattern = ctx.createPattern(img, 'repeat');
    if (!pattern?.setTransform || typeof DOMMatrix === 'undefined') return false;
    const f = Math.floor(t * 60), s = W / 256, x0 = 0, y0 = (H - 192 * s) / 2;
    const tw = img.naturalWidth, th = img.naturalHeight;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    for (const prim of model.prims) {
      const mat = model.mats[prim.mat], alpha = matAlpha(mat, f);
      if (alpha <= 0) continue;
      const [ou, ov] = mat.offset[f % mat.offset.length];
      ctx.globalAlpha = alpha;
      for (const tri of prim.tris) {
        const m = affine(tri, tw, th, ou, ov, s, x0, y0);
        if (!m) continue;
        pattern.setTransform(new DOMMatrix(m));
        ctx.fillStyle = pattern;
        // 이웃 삼각형 사이에 가는 틈이 보이지 않게 무게중심에서 0.6px 바깥으로 넓혀 그린다
        const cx = (tri[0][0] + tri[1][0] + tri[2][0]) / 3, cy = (tri[0][1] + tri[1][1] + tri[2][1]) / 3;
        ctx.beginPath();
        tri.forEach((v, i) => {
          const dx = v[0] - cx, dy = v[1] - cy, len = Math.hypot(dx, dy) || 1, k = 0.6 / s / len;
          const X = x0 + (v[0] + dx * k) * s, Y = y0 + (v[1] + dy * k) * s;
          i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y);
        });
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
    return true;
  }

  /** o: {kind, t(초), cam:{x,y}, zoom, night} — 화면 좌표(w×560, 기본 960)로 그린다 */
  function draw(ctx, o) {
    const kind = o?.kind;
    W = o?.w || 960;
    const model = root.HUNT_WEATHER_MODELS?.[kind];
    if (model && drawModel(ctx, model, o.t || 0)) return true;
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

  root.HuntWeather = { draw, particles, KINDS, matAlpha, affine };
})(typeof window !== 'undefined' ? window : globalThis);
