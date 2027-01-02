// 사냥 포획 연출 (원작을 실행해 프레임마다 확인 2027-01-02, docs/design.md '포획 연출').
// 잡는 순간 디지몬이 빛 구슬로 바뀌어 커졌다 작아졌다 하고(40프레임), 그 자리에 반짝임을 남기며 떠나
// 타이틀 메달과 같은 길(3차 베지어, 30프레임)로 크게 돌아 아래 도구 줄의 메모리카드 칸에 들어가고, 10프레임 뒤 터진다.
// 구슬·터짐 그림은 원본 battle_result(medal-fx.png), 떠날 때 반짝임은 원작 실행 화면에서 뽑았다(capture-spark.png).
(function (root) {
  'use strict';
  const T = { wait: 40, fly: 30, hide: 10 }, PULSE = [5, 7], SPARK = [4, 3, 3, 3, 3], BURST = [3, 3, 3, 2, 2, 2, 2];
  const LAND = T.wait + T.fly, END = LAND + T.hide + BURST.reduce((a, b) => a + b, 0);
  let atlas = null, spark = null;
  const load = () => { if (atlas || !root.Image) return; atlas = new root.Image(); atlas.src = 'assets/day-result/medal-fx.png'; spark = new root.Image(); spark.src = 'assets/hunt/capture-spark.png'; };
  const frameOf = (ticks, f) => { for (let i = 0; i < ticks.length; i++) { if (f < ticks[i]) return i; f -= ticks[i]; } return -1; };
  /** 구슬 자리. 조절점은 원작 화면(256×192) 기준 (0,192)·(128,−192) = 왼쪽 아래로 내려갔다가 위로 크게 돈다. rect에 맞춰 늘린다 */
  function pathAt(a, b, rect, t) {
    const u = 1 - t, X = (x) => rect.left + x * rect.width / 256, Y = (y) => rect.top + y * rect.height / 192;
    const mix = (p0, p1, p2, p3) => u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3;
    return { x: mix(a.x, X(0), X(128), b.x), y: mix(a.y, Y(192), Y(-192), b.y) };
  }
  /** 지금 프레임(1/60초)에 그릴 것: orb 크기(0 큼·1 작음)와 자리 비율, spark·burst 칸 번호 (없으면 -1) */
  function stageAt(f) {
    return { orb: f >= LAND ? -1 : f < T.wait ? (f % (PULSE[0] + PULSE[1]) < PULSE[0] ? 0 : 1) : 1, t: Math.max(0, Math.min(1, (f - T.wait) / T.fly)),
      spark: f < T.wait ? -1 : frameOf(SPARK, f - T.wait), burst: f < LAND + T.hide ? -1 : frameOf(BURST, f - LAND - T.hide) };
  }
  /** o = { rect: 사냥 화면, scale: 원작 1픽셀의 화면 크기, from: 잡은 자리, target(): 메모리카드 단추 상자, onLand } */
  root.playCaptureFx = function (o) {
    load();
    const doc = root.document, fx = root.MEDAL_FX, still = root.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    if (!doc || !fx || still || !root.requestAnimationFrame) { o.onLand?.(); return null; }
    const cv = doc.createElement('canvas'), dpr = Math.min(2, root.devicePixelRatio || 1);
    cv.className = 'capture-fx'; cv.setAttribute('aria-hidden', 'true');
    cv.width = Math.round(root.innerWidth * dpr); cv.height = Math.round(root.innerHeight * dpr);
    doc.body.append(cv);
    const ctx = cv.getContext('2d'), k = Math.max(1, o.scale);
    let start = 0, landed = false, to = null;
    const draw = (im, sx, sy, w, h, x, y, s) => { if (im?.complete && im.naturalWidth) ctx.drawImage(im, sx, sy, w, h, Math.round(x - w * s / 2), Math.round(y - h * s / 2), w * s, h * s); };
    const piece = (name, p, s) => { const f = fx.frames[name]; draw(atlas, f[0], f[1], f[2], f[3], p.x + (f[4] + f[2] / 2) * s, p.y + (f[5] + f[3] / 2) * s, s); };
    function step(now) {
      start ||= now;
      const f = (now - start) * 60 / 1000, s = stageAt(f), box = o.target?.();
      if (box?.width) to = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
      if (!to) to = { x: o.rect.left + o.rect.width * .76, y: o.rect.top + o.rect.height }; // 단추가 없는 화면: 원작 칸 자리(195,185)
      if (f >= LAND && !landed) { landed = true; o.onLand?.(); }
      if (f >= END) { cv.remove(); return; }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, root.innerWidth, root.innerHeight); ctx.imageSmoothingEnabled = false;
      if (s.spark >= 0) draw(spark, s.spark * 40, 0, 40, 48, o.from.x, o.from.y + 2 * k, k);
      if (s.orb >= 0) piece(`orb-${s.orb}`, pathAt(o.from, to, o.rect, s.t), k);
      if (s.burst >= 0) piece(`burst-${s.burst}`, to, Math.min(k, 2));
      root.requestAnimationFrame(step);
    }
    root.requestAnimationFrame(step);
    return cv;
  };
  Object.assign(root.playCaptureFx, { stageAt, pathAt, END, LAND });
})(typeof window !== 'undefined' ? window : globalThis);
