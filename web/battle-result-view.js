// 배틀 결과 화면 (원작 overlay9_8, 그림은 tools/extract_scene_fx.py — 형규 지정 2027-01-02)
// 1쪽: WIN!·LOSE!와 출전 디지몬, 배틀 횟수·승률·타이틀 수, '○○팀에게 승리!'가 한 글자씩. 2쪽(상금이 있을 때): 획득상금이 소지금으로 옮겨 가며 세어진다.
// 원작 그대로: 칸 자리, 창이 8프레임에 걸쳐 나타남, 글자 색이 3프레임마다 흐름, 상금은 한 프레임에 100·10·1씩, 세는 동안 0x902·끝나면 0x508 소리.
// 웹판 결정: 배경은 어둡게(눈이 아프다는 의견), 두 화면은 가로로 나란히(세로 폰은 위아래), 누르지 않아도 다음 쪽으로 넘어감, 무승부 글자.
(function (root) {
  'use strict';
  const DIR = 'assets/battle/result/', W = 256, H = 192;
  const FADE = 8, TYPE = 2, NEXT = 90, WAIT = 90, WORD_TICK = 3, WORD_H = 54;
  const WORD = { win: [33, 52], lose: [13, 58] };
  // 첫 번째 선수가 가운데, 두 번째가 왼쪽, 세 번째가 오른쪽 (원작 튜토리얼 매치 결과 화면에서 확인 2027-01-02)
  const STAND = { 3: [[127, 172], [46, 151], [210, 154]], 1: [[127, 172]] }; // 발판 셋 / 하나
  // 무승부: 원작은 LOSE! 화면뿐이라 같은 8칸 네모로 짠다 (웹판)
  const DRAW = ['####. ####. .###. #...#', '#...# #...# #...# #...#', '#...# #...# #...# #...#', '#...# ####. ##### #.#.#', '#...# #.#.. #...# #.#.#', '#...# #..#. #...# ##.##', '####. #...# #...# #...#'];

  /** 한 프레임에 옮기는 상금: 100보다 많으면 100, 10보다 많으면 10, 아니면 1 (overlay9_8) */
  const countStep = (left) => (left <= 0 ? 0 : left > 100 ? 100 : left > 10 ? 10 : 1);
  /** 결과 글. 팀 이름만 강조한다: [[글, 강조]…]. 원작처럼 한 줄에 잇고, 팀 이름이 길면 두 줄로 */
  function resultLines(result, foe) {
    const team = /팀$/.test(foe) ? foe : `${foe}팀`;
    const link = result === 'draw' ? '과' : '에게', tail = { win: '승리!', draw: '비겼습니다.', lose: '패배하였습니다.' }[result];
    return [...team].length + tail.length <= 13 ? [[[team, true], [`${link} ${tail}`, false]]] : [[[team, true], [link, false]], [[tail, false]]];
  }
  /** 첫 타이틀 우승이면 '「이름」의 타이틀을 획득!'을 잇는다 (원작 글 1662). 길면 두 줄로 */
  const titleLines = (title) => (!title ? [] : [...title].length <= 8 ? [[[`「${title}」의 타이틀을 획득!`, false]]] : [[[`「${title}」의`, false]], [['타이틀을 획득!', false]]]);
  /** 앞에서부터 n글자만 */
  function typed(lines, n) {
    return lines.map((line) => line.map(([t, hot]) => { const cut = [...t].slice(0, Math.max(0, n)).join(''); n -= [...t].length; return [cut, hot]; }));
  }
  const length = (lines) => lines.flat().reduce((n, [t]) => n + [...t].length, 0);

  const images = {};
  const img = (name) => images[name] ??= Object.assign(new root.Image(), { src: `${DIR}${name}.png` });
  const ready = (im) => im.complete && im.naturalWidth > 0;

  const html = (label) => `<div class="battle-result" role="img" aria-label="${label}"><canvas width="${W * 3}" height="${H * 3}"></canvas><canvas width="${W * 3}" height="${H * 3}"></canvas></div>`;

  /**
   * o = { result: 'win'|'lose'|'draw', foe, team: [디지몬], format, battles, rate, titles, prize, money(상금을 받은 뒤), drawMon, reduced, sound }
   * 돌려준 skip()은 한 단계씩 넘긴다. 화면을 닫으면 stop(). start()를 부르기 전에는 첫 장면으로 멈춰 있다.
   */
  function play(el, o) {
    const K = 3, raf = root.requestAnimationFrame?.bind(root);
    const [top, low] = [...el.querySelectorAll('canvas')].map((c) => c.getContext('2d'));
    const kind = o.result === 'win' ? 'win' : 'lose', wide = o.format === 3 || o.team.length > 1 ? 3 : 1;
    const art = { top: img(`top-${kind}-${wide}`), low: img(`low-${kind}`), word: img(`word-${kind}`), status: img('panel-status'), prize: img('panel-prize'), digits: img('digits') };
    const lines = [...resultLines(o.result, o.foe), ...titleLines(o.title)], total = length(lines);
    const prizeLines = [[[`${o.prize}bit를 획득했습니다!`, false]]], prizeTotal = length(prizeLines);
    const sound = o.sound ?? {};
    let t = 0, page = 1, at = 0, left = o.prize, counting = false, over = false, last = 0, rest = 0, on = false, stopped = false;
    const font = root.getComputedStyle?.(el).getPropertyValue('--game-display-font') || "'Championship HD','Malgun Gothic',sans-serif";

    const setCounting = (v) => { if (counting !== v) { counting = v; sound.loop?.(v); } };
    const finishCount = () => { left = 0; setCounting(false); sound.end?.(); };
    function step() {
      t++; at++;
      if (page === 1) { if (at >= FADE + total * TYPE + NEXT) { if (o.prize > 0) turn(); else end(); } return; }
      if (!left) { if (--hold <= 0) end(); return; }
      if (!counting) { if (at >= WAIT) { if (o.reduced) finishCount(); else setCounting(true); } return; }
      left -= countStep(left);
      if (left <= 0) finishCount();
    }
    function turn() { page = 2; at = 0; }
    // 다 보였으면 한 번 알린다 (첫 우승: 랭크 업·새로 열림으로 이어짐)
    let hold = WAIT;
    function end() { if (over) return; over = true; o.onEnd?.(); }
    /** 누르면 한 단계: 글을 다 보임 → 다음 쪽 → 세기 시작 → 세기 끝 */
    function skip() {
      if (stopped) return;
      if (page === 1) { if (at < FADE + total * TYPE) at = FADE + total * TYPE; else if (o.prize > 0) turn(); else end(); }
      else if (left) { if (counting) finishCount(); else setCounting(true); }
      else end();
      draw();
    }

    const begin = (c) => { c.setTransform(K, 0, 0, K, 0, 0); c.globalAlpha = 1; c.imageSmoothingEnabled = false; };
    const put = (c, im, x = 0, y = 0) => { if (ready(im)) c.drawImage(im, x, y); };
    function number(value, x, y) { // x = 마지막 자리의 원본 노드 (그림은 거기서 +4, +5)
      [...String(Math.max(0, Math.floor(value)))].reverse().forEach((d, i) => { if (ready(art.digits)) low.drawImage(art.digits, d * 8, 0, 8, 10, x + 4 - i * 9, y + 5, 8, 10); });
    }
    function write(rows, x, y, center) {
      low.font = `13px ${font}`; low.textBaseline = 'middle'; low.textAlign = 'left';
      rows.forEach((row, i) => {
        let cx = center ? x - low.measureText(center[i]).width / 2 : x;
        for (const [text, hot] of row) {
          low.fillStyle = '#000'; low.fillText(text, cx + 1, y + i * 18 + 1);
          low.fillStyle = hot ? '#ff7b6b' : '#fff'; low.fillText(text, cx, y + i * 18);
          cx += low.measureText(text).width;
        }
      });
    }
    function draw() {
      begin(top); put(top, art.top);
      const row = o.reduced ? 0 : Math.floor(t / WORD_TICK) % 14, [wx, wy] = WORD[kind];
      if (ready(art.word)) {
        if (o.result !== 'draw') top.drawImage(art.word, 0, row * WORD_H, art.word.naturalWidth, WORD_H, wx, wy, art.word.naturalWidth, WORD_H);
        else DRAW.forEach((line, r) => [...line].forEach((ch, c) => { if (ch === '#') top.drawImage(art.word, 0, row * WORD_H + r * 8, 8, 6, 36 + c * 8, wy + r * 8, 8, 6); }));
      }
      // 원작 결과 화면은 동작 13개짜리 _sub 그림 묶음의 9·5번을 쓴다. 우리 그림(_main 40개)에서는 30번(기뻐하기 10·37틱 반복)·15번(엎드려 잠)
      const seq = o.result === 'win' ? 'seq_30' : o.result === 'draw' ? 'seq_0' : 'seq_15';
      o.team.slice(0, 3).forEach((d, i) => { const [x, y] = STAND[wide][i] ?? STAND[3][i]; o.drawMon(top, d, x, y, seq, o.reduced ? 0 : t / 60, false); });
      begin(low); put(low, art.low);
      low.globalAlpha = page === 1 ? Math.min(1, at / FADE) : 1;
      put(low, page === 1 ? art.status : art.prize);
      if (page === 1) {
        number(o.battles, 171, 20); number(o.rate, 171, 45); number(o.titles, 171, 70);
        write(typed(lines, Math.floor((at - FADE) / TYPE)), 34, 106);
      } else {
        write(typed(prizeLines, Math.floor(at / TYPE)), 128, 54, [prizeLines[0][0][0]]);
        number(left, 192, 86); number(o.money - left, 192, 109);
      }
      low.globalAlpha = 1;
    }
    function frame(now) {
      if (stopped) return;
      if (el.isConnected === false || el.closest?.('dialog')?.open === false) return stop(); // 창이 닫히거나 바뀌면 세는 소리도 멈춘다
      rest += on && last ? Math.min(0.1, (now - last) / 1000) * 60 : 0;
      last = now;
      while (rest >= 1) { rest--; step(); }
      draw();
      raf(frame);
    }
    function stop() { stopped = true; setCounting(false); }
    if (o.reduced) { at = FADE + total * TYPE; }
    el.addEventListener('click', skip);
    raf?.(frame);
    return { skip, stop, start() { on = true; }, step, get state() { return { page, left, counting, money: o.money - left }; } };
  }
  root.BattleResult = { html, play, countStep, resultLines, typed, TIMES: { FADE, TYPE, NEXT, WAIT } };
})(typeof window !== 'undefined' ? window : globalThis);
