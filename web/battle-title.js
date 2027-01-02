// 대회 이름 글자 그림 (원작 ui/battle_title_obj_main 82개, 붉은 판은 battle_bg_sub — tools/extract_tutorial.py, 형규 지정 2027-01-02)
// 셀 번호: 0~60 타이틀(m0~m60), 61 튜토리얼 매치, 62~64 예선 1·2시합·결승, 65~69 본선 1~3시합·준결승·결승, 70 연습, 71 프리, 73 통신, 74 타이틀 매치
(function (root) {
  'use strict';
  const CELL = { tutorial: 61, prelim: 62, final: 65, practice: 70, free: 71, link: 73, title: 74 };
  const ROW = 16;
  /** 배틀 준비 정보(setup)에 맞는 글자 셀. 원작에 글자가 없는 것(도전장)은 -1 */
  function battleTitleCell(setup) {
    if (!setup) return -1;
    if (setup.tutorial) return CELL.tutorial;
    if (setup.practice) return CELL.practice;
    if (setup.link) return CELL.link;
    if (setup.free) return CELL.free;
    const id = setup.match?.id, no = /^m(\d+)$/.exec(id || '')?.[1];
    if (no !== undefined) return +no <= 60 ? +no : -1;
    if (id === 'prelim') return CELL.prelim + Math.max(0, Math.min(2, setup.match.round ?? 0));
    if (id === 'final') return CELL.final + Math.max(0, Math.min(4, setup.match.round ?? 0));
    return -1;
  }
  /** 글자만. label은 읽어 주는 이름 */
  function battleTitleName(cell, label) {
    const w = root.BATTLE_TITLE_WIDTHS?.[cell];
    return w ? `<span class="title-name" role="img" aria-label="${label}" style="--w:${w};--i:${cell}"></span>` : label;
  }
  /** 붉은 판에 얹은 글자. 프리·통신처럼 상대 이름이 따로 있으면 아래에 글로 붙인다 */
  function battleTitleHtml(setup, label) {
    const cell = battleTitleCell(setup);
    if (cell < 0 || !root.BATTLE_TITLE_WIDTHS) return `<p class="entry-match">${label}</p>`;
    const own = !!(setup.free || setup.link);
    return `<div class="title-plate">${battleTitleName(cell, own ? { [CELL.free]: '프리 배틀', [CELL.link]: '통신 배틀' }[cell] : label)}</div>${own ? `<p class="entry-match">${label}</p>` : ''}`;
  }
  let sheet = null;
  /** 캔버스에 글자를 가운데 맞춰 그린다. 아직 못 읽었으면 false */
  function drawBattleTitle(ctx, cell, cx, cy, k) {
    sheet ??= Object.assign(new root.Image(), { src: 'assets/battle/title-names.png' });
    const w = root.BATTLE_TITLE_WIDTHS?.[cell];
    if (!w || !sheet.complete || !sheet.naturalWidth) return false;
    ctx.drawImage(sheet, 0, cell * ROW, w, ROW, Math.round(cx - w / 2) * k, Math.round(cy - ROW / 2) * k, w * k, ROW * k);
    return true;
  }
  Object.assign(root, { battleTitleCell, battleTitleName, battleTitleHtml, drawBattleTitle, BATTLE_TITLE_CELL: CELL });
})(typeof window !== 'undefined' ? window : globalThis);
