'use strict';
// 상점 상품 그림·설명 (형규 지정 2026-12-03: 원작 상점처럼 상품을 누르면 그 물건 그림이 보이게).
// 원작 상점(overlay9_17)은 shop/ 폴더의 큰 아이템 그림 itemiconL·케이지 그림 itemcage를 쓴다(문자열 확인).
// 원본 그림은 아이템 표의 그림 이름(itemcage·itemiconL·cage_shop_icon·setting_obj_plug)과 분류·순서로 고른다
// (tools/extract_shop_icons.py → web/assets/shop/, 좌표는 window.SHOP_ICONS). 원본 그림이 없는 상품만 예전 아이콘을 쓴다.
// 설명 글은 원작 글을 옮기지 않고 웹판 규칙으로 새로 썼다.
(function (root) {
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const FOOD = {
    meat: { src: 'assets/items/meat.png', text: '사육장에 놓아 주는 기본 먹이. 디지몬이 다가와 먹으면 포만감이 차고 HP도 조금 회복된다.' },
    bigmeat: { src: 'assets/items/big_0.png', text: '고기 2개분의 큰 고기. 도구 줄의 ‘큰 고기’로 사육장에 놓는다.' },
    pill: { src: 'assets/items/pill.png', text: '알약(프로틴). 먹은 디지몬은 다음 배틀을 분노 상태로 시작한다. 대신 부상 위험이 조금 쌓인다.' },
    medicine: { src: 'assets/ui/tool_shot.png', text: '병에 걸린 디지몬(정보에 ‘병’ 표시)에게 놓는 주사. 병을 고치고 스트레스도 풀린다. 부상에는 듣지 않는다.' },
    salve: { src: 'assets/ui/tool_heal.png', text: '다친 디지몬(정보에 ‘부상’ 표시)에게 바르는 상처약. 부상과 부상 위험을 없앤다. 병에는 듣지 않는다.' },
    wire: { icon: 'wire2', text: '사냥터에 쳐서 디지몬이 지나가지 못하게 막는 와이어.' },
  };
  const GEAR_TEXT = {
    shot: (g) => `사냥에서 쏘는 샷. 맞은 디지몬은 잠시 멈춘다${g.effect ? `. ${g.effect} 효과가 있다` : ''}${g.spread ? '. 한 번에 여러 발이 퍼진다' : ''}${g.rapid ? '. 누르고 있으면 연사한다' : ''}.`,
    wire: (g) => `사냥터에 쳐서 디지몬의 길을 막는 와이어(길이 ${g.length}).${g.sticky ? ' 닿은 디지몬을 붙잡아 둔다.' : ''}${g.power ? ' 닿으면 전기로 체력을 깎는다.' : ''}`,
    bait: (g) => `사냥터에 놓으면 근처 디지몬이 모여드는 고기.${g.effect ? ` 먹은 디지몬은 ${g.effect}에 걸리기도 한다.` : ''}`,
    toy: () => '움직이는 미끼. 근처 디지몬이 따라다닌다.',
    light: () => '밤 사냥에서 근처 디지몬을 불러 모으는 라이트. 밤에만 쓸 수 있다.',
    bomb: (g) => `던지면 터져 둘레 디지몬의 체력을 깎는 폭탄.${g.effect ? ` ${g.effect} 효과도 있다.` : ''}`,
    mine: () => '설치해 두면 밟은 디지몬 둘레가 터지는 마인.',
    trap: () => '설치해 두면 지나가는 디지몬을 잠시 가두는 함정.',
  };
  const PLUGIN_TEXT = {
    1: '사냥 중 디지몬을 조사하면 정보를 알려 주는 플러그인. 사면 빈 장비 칸에 바로 꽂힌다.',
    2: '사냥 중 장비의 남은 수를 보여 주는 플러그인. 사면 빈 장비 칸에 바로 꽂힌다.',
    3: '사냥터에서 디지몬의 위치를 미니맵에 보여 주는 플러그인. 사면 빈 장비 칸에 바로 꽂힌다.',
    4: '메모리 카드의 남은 용량을 보여 주는 플러그인. 사면 빈 장비 칸에 바로 꽂힌다.',
  };
  /** 케이지 그림: 케이지 편집과 같은 시설 그림 */
  function cageArt(L, name) {
    const k = Object.keys(L?.types ?? {}).find((key) => L.types[key].name === name || L.types[key].core === name);
    return k ? `<img src="assets/facilities/${L.types[k].img || k}.png" alt="">` : '';
  }
  /** 사냥 아이콘 묶음 그림에서 한 칸을 잘라 쓴다 (fitShopArt가 잘라 키움) */
  function sheetIcon(id) {
    const a = root.HUNT_ITEM_UI?.icons?.[id];
    return a ? `<img src="assets/hunt/item-icons.png" data-crop="${a.x},${a.y},${a.width},${a.height}" alt="">` : '';
  }
  /** 원본 상점 그림 (아이템 표의 이름으로 찾는다) */
  const ORIGINAL_NAME = { meat: '먹이', pill: '프로틴', medicine: '약', salve: '상처약', bigmeat: '큰 고기', wire: '노멀 와이어α' };
  function originalArt(C, kind, key) {
    const icons = root.SHOP_ICONS;
    if (!icons) return '';
    const crop = (src, r) => (r ? `<img src="${src}" data-crop="${r.join(',')}" alt="">` : '');
    if (kind === 'plugin') return crop('assets/shop/plugins.png', icons.plugins[C.PLUGINS.find((x) => x.id === key)?.name]);
    if (kind === 'cage' || kind === 'cagelv') {
      const no = icons.cages[key], [w, h] = icons.cageFrame;
      return no === undefined ? '' : crop('assets/cage_shop_icon.png', [no * w, 0, w, h]);
    }
    const name = ORIGINAL_NAME[kind]
      ?? (kind === 'gear' ? (C.shotOf(key) ?? C.baitOf(key) ?? C.gearOf(key))?.name
        : kind === 'rope' ? C.ROPES.find((x) => x.id === key)?.name
          : kind === 'card' ? C.MEMORY_CARDS.find((x) => x.id === key)?.name : undefined);
    return crop('assets/shop/items.png', icons.items[name]);
  }
  /** 상품 그림(HTML)과 설명 */
  root.shopItemInfo = function (C, save, item) {
    const [kind, key] = item.id.includes(':') ? item.id.split(/:(.*)/s) : [item.id, ''];
    let art = originalArt(C, kind, key), text = '';
    if (FOOD[kind]) {
      const f = FOOD[kind];
      art ||= f.src ? `<img src="${f.src}" alt="">` : sheetIcon(f.icon);
      text = f.text;
    } else if (kind === 'gear') {
      const g = C.shotOf(key) ?? C.baitOf(key) ?? C.gearOf(key);
      art ||= sheetIcon(key);
      text = g ? (GEAR_TEXT[C.shotOf(key) ? 'shot' : C.baitOf(key) ? 'bait' : g.kind]?.(g) ?? '') : '';
    } else if (kind === 'rope') {
      const r = C.ROPES.find((x) => x.id === key);
      text = r ? `디지몬을 둘러 감아 붙잡는 로프. 내구력 ${r.durability}. 높을수록 잘 끊어지지 않는다. 사면 가진 것 가운데 가장 좋은 로프를 든다.` : '';
    } else if (kind === 'plugin') {
      const p = C.PLUGINS.find((x) => x.id === key);
      text = p ? PLUGIN_TEXT[p.category] : '';
    } else if (kind === 'card') {
      const c = C.MEMORY_CARDS.find((x) => x.id === key);
      text = c ? `사냥에서 잡은 디지몬을 담아 오는 메모리 카드. 용량 ${c.size}G까지 담을 수 있다.` : '';
    } else if (kind === 'cage' || kind === 'cagelv') {
      art ||= cageArt(root.CageLayout, key);
      text = kind === 'cage' ? '새 케이지. 사육장 아래 ‘케이지 편집’에서 설치하고 디지몬을 넣으면 이 시설의 훈련을 한다.' : '가진 케이지의 레벨을 올린다. 레벨이 오를수록 훈련 효과가 커진다.';
    }
    // 원본 그림이 없는 상품(웹판에만 있는 조그레스 케이지 등): 종류 글자만
    const tag = { rope: 'ROPE', plugin: 'PLUG-IN', card: 'MEMORY' }[kind] ?? 'ITEM';
    return { art: art || `<span class="shop-art-none" aria-hidden="true">${tag}</span>`, text };
  };
  // 목록과 설명에서 같은 그림을 쓴다. 시트의 칸별로 불투명 영역 숫자만 남기고
  // 이미지·캔버스·닫힌 창은 보관하지 않는다. 배율은 실제 표시 칸에 맞춰 매번 정한다.
  const boundsCache = new Map();
  function cropCanvas(img, left, top, width, height) {
    const src = document.createElement('canvas');
    src.width = width; src.height = height;
    src.getContext('2d').drawImage(img, left, top, width, height, 0, 0, width, height);
    return src;
  }
  function iconBounds(img) {
    const w = img.naturalWidth, h = img.naturalHeight;
    if (!w || !h) return null;
    const key = `${img.currentSrc || img.src}|${w}x${h}|${img.dataset.crop ?? ''}`;
    if (boundsCache.has(key)) return boundsCache.get(key);
    const [left, top, width, height] = img.dataset.crop?.split(',').map(Number) ?? [0, 0, w, h];
    const ctx = cropCanvas(img, left, top, width, height).getContext('2d');
    let x0 = width, y0 = height, x1 = -1, y1 = -1;
    try {
      const data = ctx.getImageData(0, 0, width, height).data;
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
        if (data[(y * width + x) * 4 + 3] <= 8) continue;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    } catch {
      // 일시적인 읽기 실패는 저장하지 않는다.
      return { x: left, y: top, cw: width, ch: height, left, top, width, height };
    }
    const bounds = x1 < 0 ? null : { x: left + x0, y: top + y0, cw: x1 - x0 + 1, ch: y1 - y0 + 1, left, top, width, height };
    if (boundsCache.size >= 128) boundsCache.delete(boundsCache.keys().next().value);
    boundsCache.set(key, bounds);
    return bounds;
  }

  /** 그림의 투명한 여백을 잘라 내고 칸에 맞게 정수 배로 키운다 (작은 아이콘도 또렷하게) */
  root.fitShopArt = function (box) {
    const img = box?.querySelector('.shop-art img');
    if (!img) return;
    const fit = () => {
      // 상품을 바꾸거나 상점을 닫은 뒤 늦게 도착한 그림은 캔버스를 만들 필요가 없다.
      if (!img.isConnected || !box.contains(img)) return;
      const bounds = iconBounds(img);
      if (!bounds) return;
      const { x, y, cw, ch } = bounds;
      const max = box.querySelector('.shop-art').clientWidth > 100 ? [128, 108] : [88, 88];
      const k = Math.max(1, Math.floor(Math.min(max[0] / cw, max[1] / ch)));
      const out = document.createElement('canvas');
      out.width = cw * k; out.height = ch * k; out.className = 'shop-art-canvas';
      const ox = out.getContext('2d');
      ox.imageSmoothingEnabled = false;
      ox.drawImage(img, x, y, cw, ch, 0, 0, cw * k, ch * k);
      img.replaceWith(out);
    };
    if (img.complete) fit(); else img.addEventListener('load', fit, { once: true });
  };
  /** 고른 상품의 그림·설명·값·구매 버튼 */
  // 개수 조절 (형규 지정 2026-12-27): 육성 용품은 1·5·10 단추와 원하는 개수 칸. 살 수 있는 최대를 넘으면 그만큼으로 맞춘다
  root.shopBuyLabel = function (C, save, sel, qty) {
    const full = !!C.shopItemFull?.(save, sel), short = save.bits < sel.price;
    if (full) return '더 가질 수 없습니다';
    if (short) return 'bit가 모자랍니다';
    if (!sel.stock) return '구매';
    const add = sel.stock.add || 1;
    // 고기 ×5처럼 묶음 상품은 '10묶음 구매 (50개)'로 실제 들어오는 수를 함께 보인다
    return add > 1
      ? `${qty}묶음 구매 (${qty * add}개) · ${(qty * sel.price).toLocaleString('ko-KR')} ฿`
      : `${qty}개 구매 · ${(qty * sel.price).toLocaleString('ko-KR')} ฿`;
  };
  root.shopDetailHtml = function (C, save, items, selected, qty = 1) {
    const sel = items[selected];
    if (!sel) return '<p class="hint">상품을 누르면 그림과 설명이 나옵니다.</p>';
    const info = root.shopItemInfo(C, save, sel), short = save.bits < sel.price;
    // 육성 용품은 가진 수를 보이고, 사면 최대 수를 넘을 때는 살 수 없다 (원작 최대 99, 웹판 300)
    const full = !!C.shopItemFull?.(save, sel), max = C.CARE_ITEM_MAX ?? 300;
    const held = sel.stock ? `<p class="shop-held">가진 수 ${sel.stock.have(save).toLocaleString('ko-KR')} / ${max}</p>` : '';
    const most = C.shopMaxBuy ? C.shopMaxBuy(save, sel) : 1;
    const n = Math.max(1, Math.min(most || 1, Math.floor(qty) || 1));
    const qtyRow = sel.stock && most > 0
      ? `<div class="shop-qty" role="group" aria-label="개수"><button type="button" class="shop-step" data-shop-step="-1" aria-label="하나 줄이기 (길게 누르면 계속)">−</button><button type="button" class="shop-step" data-shop-step="1" aria-label="하나 늘리기 (길게 누르면 계속)">＋</button>${[1, 5, 10].map((v) => `<button type="button" data-shop-qty="${v}" aria-pressed="${n === v}"${v > most ? ' disabled' : ''}>${v}</button>`).join('')}<label>개수 <input type="number" inputmode="numeric" min="1" max="${most}" step="1" value="${n}" data-shop-qty-input aria-label="원하는 개수"></label><small>최대 ${most}${(sel.stock.add || 1) > 1 ? '묶음' : '개'}</small></div>`
      : '';
    return `<div class="shop-art">${info.art}</div><div class="shop-copy"><b>${esc(sel.name)}</b>${useTag(useOf(sel))}<p>${esc(info.text)}</p>${held}<p class="shop-price">${sel.price.toLocaleString('ko-KR')} ฿${sel.stock ? ` <small>/ ${(sel.stock.add || 1) > 1 ? `1묶음(${sel.stock.add}개)` : '1개'}</small>` : ''}</p>${qtyRow}<button type="button" class="primary" data-shop-buy="${selected}"${short || full ? ' disabled' : ''}>${root.shopBuyLabel(C, save, sel, n)}</button></div>`;
  };
  // 약과 상처약 구별 (형규 지정 2026-12-29): 목록과 설명에 작은 그림과 쓰는 곳 꼬리표(병 치료 보라, 부상 치료 주황)를 단다
  const USE_TAG = {
    medicine: { cls: 'sick', label: '병 치료', icon: 'assets/ui/tool_shot.png' },
    salve: { cls: 'hurt', label: '부상 치료', icon: 'assets/ui/tool_heal.png' },
  };
  const useOf = (it) => USE_TAG[it.id.split(':')[0]];
  // 목록 그림 (형규 지정 2026-12-29): 모든 상품 줄 앞에 작은 그림. 육성 용품은 도구 줄과 같은 그림, 그 밖은 설명 칸과 같은 원작 상점 그림
  const ROW_ICON = { meat: 'assets/items/meat.png', bigmeat: 'assets/items/big_0.png', pill: 'assets/items/pill.png' };
  // 상품 순서는 보유 상태·랭크에 따라 달라진다. 같은 케이지의 레벨 업도 구매와 같은 칸을 쓴다.
  function rowIcon(C, save, it, used, priority) {
    const sheet = root.SHOP_ROWS;
    const cell = sheet?.cells[it.id.replace(/^cagelv:/, 'cage:')];
    if (!Number.isInteger(cell) || !sheet.pages) return individualIcon(C, save, it);
    // 묶음별 좌표는 0부터 시작한다. 첫 줄은 목록 정보에 들어 있어 다른 요청을 기다리지 않는다.
    let page = sheet.pages[0];
    for (const group of sheet.pages) if (group.start <= cell) page = group;
    used.add(page);
    priority?.add(page);
    const local = cell - page.start;
    // 장비 묶음 앞쪽은 CSS 배경, 뒤쪽 플러그인은 원래 비율로 저장된 그림이다.
    const box = local - (page.boxStart ?? 0);
    if (page.boxes && box >= 0) {
      return `<canvas class="shop-row-art shop-tile" width="0" height="0" data-sheet="${page.key}" data-cell="${box}" aria-hidden="true"></canvas>`;
    }
    const x = local % sheet.columns, y = Math.floor(local / sheet.columns);
    return `<span class="shop-row-art shop-tile" data-sheet="${page.key}" aria-hidden="true" style="background-image:var(--shop-${page.key});background-position:${-24*x}px ${-24*y}px"></span>`;
  }
  function individualIcon(C, save, it) {
    const kind = it.id.split(':')[0];
    const src = useOf(it)?.icon ?? ROW_ICON[kind];
    if (src) return `<img class="shop-row-art" data-src="${src}" alt="">`;
    const m = /<img ([^>]*)>/.exec(root.shopItemInfo(C, save, it).art);
    return m ? `<img class="shop-row-art" ${m[1].replace('src=', 'data-src=')}>` : '<span class="shop-row-art" aria-hidden="true"></span>';
  }
  /** 목록 그림: 잘라 쓸 칸(data-crop)과 투명 여백을 잘라 24px 칸에 맞춘다 */
  function loadRowIcon(img) {
    // 다른 묶음의 복구로 관찰을 다시 시작해도 이미 요청한 그림은 그대로 기다린다.
    if (img.dataset.src) {
      if (img.src) return;
      img.src = img.dataset.src;
    }
    const fit = () => {
      if (!img.isConnected) return;
      const bounds = iconBounds(img);
      if (!bounds) return;
      const { x, y, cw, ch } = bounds;
      const side = Math.max(cw, ch);
      // 작은 그림은 정수 배로 키우고, 큰 그림은 칸에 맞게 줄인다 (화면에는 CSS 24px로 보인다)
      const k = side <= 48 ? Math.max(1, Math.floor(48 / side)) : 48 / side;
      const out = document.createElement('canvas');
      out.width = 48; out.height = 48; out.className = 'shop-row-art';
      const ox = out.getContext('2d');
      ox.imageSmoothingEnabled = k < 1;
      // 축소 보간은 같은 시트의 옆 칸을 섞을 수 있어 먼저 원래 칸을 분리한다.
      const { left, top, width, height } = bounds;
      const source = k < 1 ? cropCanvas(img, left, top, width, height) : img;
      ox.drawImage(source, k < 1 ? x - left : x, k < 1 ? y - top : y, cw, ch,
        Math.round((48 - cw * k) / 2), Math.round((48 - ch * k) / 2), cw * k, ch * k);
      img.replaceWith(out);
    };
    if (img.complete) fit(); else img.addEventListener('load', fit, { once: true });
  }

  // 상품명과 가격은 모두 남겨 키보드 탐색과 검색을 유지한다. 그림은 목록의 위아래
  // 약 세 줄까지 미리 준비하고, 한 번 그린 칸은 더 이상 관찰하지 않는다.
  let rowObserver, cancelSheets;
  root.releaseShopRows = function () {
    cancelSheets?.();
    rowObserver?.disconnect();
    rowObserver = null;
  };
  // 케이지와 플러그인의 원래 색으로 전송하고 빌드 때 계산한 좌표로만 그린다.
  // 브라우저에서 여백을 찾기 위해 픽셀을 다시 읽거나 상품마다 파일을 요청하지 않는다.
  function paintRowBoxes(list, source) {
    if (!source.isConnected) return;
    const key = source.dataset.sheet;
    const page = root.SHOP_ROWS.pages.find(p => p.key === key);
    for (const canvas of list.querySelectorAll(`canvas.shop-tile[data-sheet="${key}"]`)) {
      const [x, y, w, h] = page.boxes[+canvas.dataset.cell];
      const k = 48 / Math.max(w, h);
      canvas.width = canvas.height = 48;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = k < 1;
      ctx.drawImage(source, x, y, w, h,
        Math.round((48 - w * k) / 2), Math.round((48 - h * k) / 2), w * k, h * k);
    }
  }
  root.fitShopRowIcons = function (list, C, save, items) {
    root.releaseShopRows();
    if (!list) return;
    // 일부 파일이 실패해도 이미 표시 중인 다른 묶음은 건드리지 않는다.
    const sources = items ? list.querySelectorAll('.shop-source') : [];
    for (const source of sources) {
      const recover = () => {
        if (!source.isConnected) return;
        source.remove();
        list.querySelectorAll(`.shop-tile[data-sheet="${source.dataset.sheet}"]`).forEach((tile) => {
          const item = items[+tile.closest('[data-shop-pick]').dataset.shopPick];
          tile.outerHTML = individualIcon(C, save, item);
        });
      };
      if (!source.dataset?.pending && source.complete) {
        if (!source.naturalWidth) recover();
        else if (source.dataset?.raw) paintRowBoxes(list, source);
      } else {
        if (source.dataset?.raw) source.addEventListener('load', () => paintRowBoxes(list, source), { once: true });
        source.addEventListener('error', () => {
          if (!source.isConnected) return;
          recover();
          observeIndividualIcons(list);
        }, { once: true });
      }
    }
    // 작은 끝 묶음과 장비가 먼저 대역폭을 쓴다. 210ms 안에 큰 묶음도 요청해
    // 느린 망에서 왕복 지연을 겹치고, 캐시 적중 시에는 기다리지 않는다.
    const later = Array.from(sources).filter(s => s.dataset?.pending);
    if (later.length) {
      const lead = Array.from(sources).find(s => s.dataset?.raw && s.dataset.sheet !== 'gear' && !s.dataset.pending);
      const start = () => {
        cancelSheets?.();
        if (!list.isConnected) return;
        for (const img of later) {
          if (!img.dataset.pending) continue;
          img.src = img.dataset.pending;
          delete img.dataset.pending;
        }
      };
      if (!lead || lead.complete) start();
      else {
        const timer = root.setTimeout(start, 210);
        cancelSheets = () => {
          root.clearTimeout(timer);
          lead.removeEventListener('load', start);
          lead.removeEventListener('error', start);
          cancelSheets = null;
        };
        lead.addEventListener('load', start, { once: true });
        lead.addEventListener('error', start, { once: true });
      }
    }
    observeIndividualIcons(list);
  };
  function observeIndividualIcons(list) {
    rowObserver?.disconnect();
    rowObserver = null;
    // 묶음에 아직 없는 신규 상품만 스크롤 위치에 맞춰 읽는다.
    const icons = list.querySelectorAll('img.shop-row-art');
    if (!root.IntersectionObserver || icons.length <= 10) {
      icons.forEach(loadRowIcon);
      return;
    }
    rowObserver = new root.IntersectionObserver((entries, observer) => {
      if (observer !== rowObserver) return;
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer.unobserve(entry.target);
        if (entry.target.isConnected) loadRowIcon(entry.target);
      }
    }, { root: list, rootMargin: '180px 0px' });
    // 처음 보일 줄은 관찰 콜백을 기다리지 않는다. 구매 후에는 복원한 스크롤 위치를 따른다.
    const first = list.scrollTop ? 0 : Math.ceil(list.clientHeight / 48) + 2;
    icons.forEach((img, i) => {
      if (i < first) loadRowIcon(img);
      else rowObserver.observe(img);
    });
  }
  const useTag = (u) => (u ? `<em class="shop-use ${u.cls}">${u.label}</em>` : '');
  /** 상점 창 본문 */
  root.shopViewHtml = function (C, save, items, selected) {
    const used = new Set(), priority = new Set();
    // PC 한 화면에 들어가는 여섯 줄을 기준으로 현재 진열된 양 끝 상품을 먼저 요청한다.
    const edge = 6;
    const rows = items.map((it, i) => `<button type="button" data-shop-pick="${i}" aria-pressed="${i === selected}"${save.bits < it.price ? ' class="short"' : ''}><b>${rowIcon(C, save, it, used, i < edge || i >= items.length - edge ? priority : null)}${esc(it.name)}${useTag(useOf(it))}</b><small>${it.price.toLocaleString('ko-KR')} ฿</small></button>`);
    // 한 묶음에 8줄. 모든 상품 단추는 문서에 두되 먼 묶음의 배치는 브라우저가 미룬다.
    // 그날 파는 상품에 해당하는 묶음만 한 번씩 요청한다.
    // 현재 목록의 양 끝을 먼저 요청한다. 장비는 케이지보다 앞에 있어서 바로 불러온다.
    const pages = [...used].sort((a, b) => Number(priority.has(b)) - Number(priority.has(a)));
    const urls = pages.filter(p => !p.boxes || p.boxStart).map(p => `--shop-${p.key}:url('${p.src}')`).join(';');
    const background = pages.length ? ` style="${urls};--sheet-width:${root.SHOP_ROWS.columns * 24}px"` : '';
    let list = pages.map(p => `<img class="shop-source" data-sheet="${p.key}" hidden ${p.boxes ? 'data-raw="1" ' : ''}fetchpriority="${priority.has(p) ? 'high' : 'auto'}" ${p.key.startsWith('cage') && !priority.has(p) ? 'data-pending' : 'src'}="${p.src}" alt="">`).join('');
    for (let i = 0; i < rows.length; i += 8) {
      const block = rows.slice(i, i + 8);
      list += `<div class="shop-rows" style="--rows:${block.length}">${block.join('')}</div>`;
    }
    return `<p data-shop-bits>소지 비트 ${save.bits.toLocaleString('ko-KR')} ฿</p><div class="shop-detail" aria-live="polite">${root.shopDetailHtml(C, save, items, selected, root.shopQty ?? 1)}</div><div class="menu-list shop-list"${background}>${list}</div><p class="hint">케이지를 사면 사육장 아래 \u2018케이지 편집\u2019에서 설치할 수 있습니다. 랭크가 오르면 상품이 늘어납니다.</p>`;
  };
})(globalThis);
