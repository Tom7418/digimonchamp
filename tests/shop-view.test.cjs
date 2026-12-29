'use strict';
// 상점 상품 그림·설명 (형규 지정 2026-12-03)
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), vm = require('vm');
const ctx = { globalThis: null, SHOP_ICONS: { items: { '먹이': [40, 4, 40, 40], '디지 로프β': [0, 48, 40, 40], '핸드 건α': [80, 0, 40, 48], '메모리카드 64': [0, 96, 32, 40] }, plugins: { '제네 애널라이저': [0, 0, 64, 16] }, cages: { '미니 체육관': 30 }, cageFrame: [64, 48] }, HUNT_ITEM_UI: { icons: { hand1: { x: 192, y: 0, width: 16, height: 16 } } }, CageLayout: { types: { gym: { name: '미니 체육관', img: 'polished/C34-fence3' } } } };
ctx.globalThis = ctx;
vm.runInNewContext(fs.readFileSync('web/shop-view.js', 'utf8'), ctx);
const C = {
  shotOf: (id) => (id === 'hand1' ? { id, name: '핸드 건α', effect: undefined } : undefined), baitOf: () => undefined, gearOf: () => undefined,
  ROPES: [{ id: 'digi2', name: '디지 로프β', durability: 15 }], PLUGINS: [{ id: 'an_stage', name: '제네 애널라이저', category: 1 }], MEMORY_CARDS: [{ id: 'card64', name: '메모리카드 64', size: 64 }],
};
test('상품마다 그림과 설명이 나온다 (그림이 없는 종류는 종류 글자)', () => {
  const info = (id) => ctx.shopItemInfo(C, { bits: 0 }, { id, name: id, price: 10 });
  // 원본 상점 그림(아이템 표 이름으로 찾음)
  assert.match(info('meat').art, /assets\/shop\/items\.png" data-crop="40,4,40,40"/);
  assert.match(info('gear:hand1').art, /items\.png" data-crop="80,0,40,48"/);
  assert.match(info('rope:digi2').art, /items\.png" data-crop="0,48,40,40"/);
  assert.match(info('card:card64').art, /items\.png" data-crop="0,96,32,40"/);
  assert.match(info('plugin:an_stage').art, /plugins\.png" data-crop="0,0,64,16"/);
  assert.match(info('cage:미니 체육관').art, /cage_shop_icon\.png" data-crop="1920,0,64,48"/);
  // 원본 그림이 없는 상품은 예전 그림
  assert.match(info('pill').art, /assets\/items\/pill\.png/);
  assert.match(info('rope:digi2').text, /내구력 15/);
  assert.match(info('card:card64').text, /64G/);
  for (const id of ['meat', 'bigmeat', 'pill', 'medicine', 'salve', 'gear:hand1', 'plugin:an_stage', 'cagelv:미니 체육관']) assert.ok(info(id).text.length > 5, id);
});
test('고르기 전에는 안내, 고르면 그림·값·구매 버튼, bit가 모자라면 막는다', () => {
  const items = [{ id: 'meat', name: '고기 ×5', price: 50 }];
  assert.match(ctx.shopViewHtml(C, { bits: 100 }, items, -1), /상품을 누르면 그림과 설명이 나옵니다/);
  const html = ctx.shopViewHtml(C, { bits: 100 }, items, 0);
  assert.match(html, /data-shop-buy="0"/);
  assert.match(html, /aria-pressed="true"/);
  assert.match(ctx.shopDetailHtml(C, { bits: 10 }, items, 0), /disabled>bit가 모자랍니다/);
});
test('상점 창은 고른 상품 그림을 보여 주고 구매 버튼으로 산다 (game.js)', () => {
  const src = fs.readFileSync('web/game.js', 'utf8');
  assert.match(src, /shopViewHtml\(C, save, items, shopPick\)/);
  assert.match(src, /data-shop-buy/);
  assert.match(fs.readFileSync('web/index.html', 'utf8'), /shop-view\.js/);
});

test('재구매는 목록을 유지하며 잔액·재고·부족 표시만 갱신하고 품절이면 다시 만든다', () => {
  const src = fs.readFileSync('web/game.js', 'utf8');
  const amount = {}, detail = {}, row = {dataset:{shopPick:'0'}, classList:{toggle(k,v){ this[k]=v; }}};
  const list = {querySelectorAll: () => [row]};
  const button = {dataset:{shopBuy:'0'}};
  const body = {querySelector: s => ({'.shop-list':list, '.shop-detail':detail,
    '[data-shop-buy]':button, '[data-shop-bits]':amount})[s], querySelectorAll:()=>[]};
  const item = {id:'a', price:50, name:'약'};
  let builds=0;
  const noop=()=>{};
  const game = {save:{bits:80, count:0}, $:()=>body, shopPick:0,
    C:{shopItems:s=>s.count===2?[]:[item], buy:s=>({ok:true,save:{bits:30,count:s.count+1}})},
    shopViewHtml:()=>{ builds++; }, shopDetailHtml:(_,s)=>String(s.count),
    leaveFarm:noop,showModal:noop,render:noop,persist:noop,log:noop,toast:noop};
  vm.runInNewContext(src.slice(src.indexOf('  function shopMenu('),src.indexOf("  $('#capacity-release')")) + '\nshopMenu();',game);
  button.onclick();
  assert.equal(builds,1);
  assert.equal(detail.innerHTML,'1');
  assert.match(amount.textContent,/30/);
  assert.equal(row.classList.short,true);
  game.save.bits=100;
  button.onclick();
  assert.equal(builds,2);
  assert.equal(game.shopPick,-1);
});

test('변환한 원본 상점 그림 좌표가 실제 웹판 상품 이름을 모두 덮는다', () => {
  const box = {}; vm.runInNewContext(fs.readFileSync('web/assets/shop/shop-art.js', 'utf8'), { window: box });
  const icons = box.SHOP_ICONS, names = fs.readFileSync('src/data/shop.txt', 'utf8').split('\n').filter((l) => l && !l.startsWith('#')).map((l) => l.split('|')[0]);
  for (const n of names) assert.ok(icons.items[n] || icons.plugins[n], n);
  for (const n of ['먹이', '프로틴', '약', '상처약']) assert.ok(icons.items[n], n);
  assert.ok(fs.existsSync('web/assets/shop/items.png') && fs.existsSync('web/assets/shop/plugins.png'));
});
test('육성 용품은 가진 수 / 300을 보이고, 사면 300을 넘으면 막는다 (2026-12-05)', () => {
  const C2 = { ...C, CARE_ITEM_MAX: 300, shopItemFull: (s, it) => !!it.stock && it.stock.have(s) + it.stock.add > 300 };
  const items = [{ id: 'meat', name: '고기 ×5', price: 50, stock: { have: (s) => s.meat, add: 5 } }];
  const ok = ctx.shopDetailHtml(C2, { bits: 100, meat: 120 }, items, 0);
  assert.match(ok, /가진 수 120 \/ 300/);
  assert.match(ok, /data-shop-buy="0">/); // 구매 단추는 켜져 있다(돈이 모자라면 5·10 단추만 꺼질 수 있음)
  assert.match(ctx.shopDetailHtml(C2, { bits: 100, meat: 296 }, items, 0), /disabled>더 가질 수 없습니다/);
  // 가진 수가 없는 상품(장비 등)은 줄을 보이지 않는다
  assert.doesNotMatch(ctx.shopDetailHtml(C2, { bits: 100 }, [{ id: 'gear:hand1', name: '핸드 건α', price: 10 }], 0), /가진 수/);
});

test('육성 용품은 1·5·10 단추와 원하는 개수 칸, 구매 단추에 합계 (형규 지정 2026-12-27)', () => {
  const C3 = { ...C, CARE_ITEM_MAX: 300, shopItemFull: () => false, shopMaxBuy: (s, it) => (it.stock ? Math.min(Math.floor(s.bits / it.price), 59) : 1) };
  const items = [{ id: 'meat', name: '고기 ×5', price: 50, stock: { have: (s) => s.meat, add: 5 } }, { id: 'gear:hand1', name: '핸드 건α', price: 10 }];
  const html = ctx.shopDetailHtml(C3, { bits: 300, meat: 0 }, items, 0, 5);
  assert.match(html, /data-shop-qty="1"/);
  assert.match(html, /data-shop-qty="5" aria-pressed="true"/);
  assert.match(html, /data-shop-qty="10" aria-pressed="false" disabled/); // 300฿로는 6개까지
  assert.match(html, /data-shop-qty-input/);
  assert.match(html, /max="6"/);
  assert.match(html, /5묶음 구매 \(25개\) · 250 ฿/);
  assert.match(ctx.shopDetailHtml(C3, { bits: 300, meat: 0 }, items, 0, 99), /6묶음 구매 \(30개\) · 300 ฿/); // 최대로 맞춤
  assert.doesNotMatch(ctx.shopDetailHtml(C3, { bits: 300 }, items, 1), /shop-qty/); // 한 번만 사는 상품은 개수 칸 없음
  const src = fs.readFileSync('web/game.js', 'utf8');
  assert.match(src, /C\.buyMany\(save, item,/);
});


test('목록 그림은 순서가 달라도 같은 상품과 케이지 레벨 업에 같은 칸을 쓴다', () => {
  const view = {};
  for (const path of ['assets/shop/rows.js', 'shop-view.js']) {
    vm.runInNewContext(fs.readFileSync('web/' + path, 'utf8'), Object.assign(view, { window: view }));
  }
  const sheet = view.SHOP_ROWS;
  const [first, ...rest] = sheet.pages;
  assert.equal(first.start, 0);
  assert.match(first.src, /^data:image\/webp;base64,/);
  for (const [i, page] of rest.entries()) {
    assert.ok(fs.existsSync('web/' + page.src.split('?')[0]));
    if (!page.key.startsWith('cage')) continue;
    // 각 원본 칸은 64×48이다. 잘못된 좌표로 옆 상품이 섞여 보이는 것을 막는다.
    const end = rest[i + 1]?.start ?? Object.keys(sheet.cells).length;
    assert.equal(page.boxes.length, end - page.start);
    page.boxes.forEach(([x, y, w, h], cell) => {
      assert.ok(w > 0 && x >= cell * 64 && x + w <= (cell + 1) * 64);
      assert.ok(h > 0 && y >= 0 && y + h <= 48);
    });
  }
  const numbers = Object.values(sheet.cells);
  assert.equal(new Set(numbers).size, numbers.length);
  const item = id => ({ id, name: id, price: 10 });
  const html = ids => view.shopViewHtml(C, { bits: 100 }, ids.map(item), -1);
  const positions = ids => Array.from(html(ids).matchAll(/class="shop-row-art shop-tile"[^>]+/g), m => {
    const key = m[0].match(/data-sheet="([^"]+)"/)[1];
    const cell = m[0].match(/data-cell="([^"]+)"/)?.[1] ?? m[0].match(/background-position:([^"]+)/)[1];
    return key + ':' + cell;
  });
  const opening = html(['meat', 'bigmeat', 'pill', 'medicine', 'salve', 'wire', 'gear:hand1', 'gear:bait1']);
  assert.equal((opening.match(/class="shop-source"/g) ?? []).length, 1);
  assert.doesNotMatch(opening, /rows-.*webp/);
  assert.equal(new Set(positions(Object.keys(sheet.cells))).size, numbers.length);
  const pair = positions(['meat', 'cage:미니 체육관']);
  assert.equal(pair.length, 2);
  assert.notEqual(pair[0], pair[1]);
  assert.deepEqual(positions(['cagelv:미니 체육관', 'meat']), pair.reverse());
  assert.equal(positions(Object.keys(sheet.cells)).length, numbers.length);
  delete sheet.cells.pill;
  assert.match(html(['meat', 'pill']), /shop-tile.*data-src="assets\/items\/pill.png"/);
});

test('묶음 그림을 읽지 못하면 해당 상품의 개별 그림으로 복구한다', () => {
  const tile = { closest: () => ({ dataset: { shopPick: '1' } }) };
  const source = { dataset: { sheet: 'first' }, complete: true, naturalWidth: 0, isConnected: true, remove() {} };
  const ready = { complete: true, naturalWidth: 576, isConnected: true };
  ctx.fitShopRowIcons({
    querySelectorAll: sel => sel === '.shop-source' ? [source, ready]
      : sel === '.shop-tile[data-sheet="first"]' ? [tile] : [],
  }, C, {}, [{ id: 'medicine' }, { id: 'salve' }]);
  assert.match(tile.outerHTML, /tool_heal\.png/);
});

test('상점은 실제로 진열한 마지막 여섯 상품에 맞게 우선 그림을 고른다', () => {
  const view = {};
  view.window = view;
  for (const path of ['assets/shop/rows.js', 'shop-view.js']) {
    vm.runInNewContext(fs.readFileSync('web/' + path, 'utf8'), view);
  }
  const ids = Object.keys(view.SHOP_ROWS.cells);
  const html = keys => view.shopViewHtml(C, { bits: 100 }, keys.map(id => ({id, name:id, price:1})), -1);
  const priority = keys => Array.from(html(keys).matchAll(/class="shop-source" data-sheet="([^"]+)"[^>]*fetchpriority="high" src=/g), m => m[1]);
  assert.deepEqual(priority(ids), ['first', 'cageEnd']);
  assert.deepEqual(priority(ids.slice(0, -6)), ['first', 'cages']);
  assert.deepEqual(priority(ids.slice(0, -1)), ['first', 'cages', 'cageEnd']);
  assert.deepEqual(priority(ids.slice(-4)), ['cageEnd']);
  assert.equal((html(ids).match(/class="shop-source"[^>]+ (?:src|data-pending)="assets/g) || []).length, 3);
  assert.equal((html(ids).match(/data-pending=/g) || []).length, 1);
});

test('장비 묶음은 일반 상품과 긴 플러그인을 한 번에 받고 다른 칸을 침범하지 않는다', () => {
  const view = {};
  view.window = view;
  for (const path of ['assets/shop/rows.js', 'shop-view.js']) {
    vm.runInNewContext(fs.readFileSync('web/' + path, 'utf8'), view);
  }
  const { cells, pages, columns } = view.SHOP_ROWS;
  const gear = pages.find(p => p.key === 'gear');
  const items = Object.keys(cells).map(id => ({id, name:id, price:1}));
  const html = view.shopViewHtml(C, {bits:100}, items, -1);
  assert.match(html, /--shop-gear:url/);
  assert.match(html, /data-sheet="gear" hidden data-raw="1" fetchpriority="auto" src=/);
  assert.equal(gear.boxes.length, items.filter(it => it.id.startsWith('plugin:')).length);
  assert.equal((html.match(/<canvas [^>]*data-sheet="gear"/g) || []).length, gear.boxes.length);
  assert.equal((html.match(/<span [^>]*data-sheet="gear"/g) || []).length, gear.boxStart);
  const top = Math.ceil(gear.boxStart / columns) * 48;
  for (const {id} of items.filter(it => it.id.startsWith('plugin:'))) {
    const i = cells[id] - gear.start - gear.boxStart;
    const [x, y, w, h] = gear.boxes[i];
    assert.ok(x >= 1 && y > top && x + w < columns * 48);
    assert.ok(w > 48 && w <= 64 && h > 0 && h <= 16);
    const row = view.shopViewHtml(C, {bits:100}, [{id, name:id, price:1}], -1);
    assert.ok(row.includes(`data-sheet="gear" data-cell="${i}"`));
  }
});

test('케이지 묶음은 저장된 좌표로 그리며 목록이 닫힌 뒤에는 그리지 않는다', () => {
  const view = {SHOP_ROWS:{pages:[{key:'cages',boxes:[[1,0,62,48],[64,0,48,48]]}]}};
  vm.runInNewContext(fs.readFileSync('web/shop-view.js','utf8'),view);
  const draws=[];
  const tiles = [0,1].map(cell=>({dataset:{cell},getContext:()=>({drawImage(...args){draws.push(args.slice(1));}})}));
  const source = {dataset:{sheet:'cages',raw:'1'},isConnected:true,complete:false,
    addEventListener(type, fn){this[type]=fn;}};
  const list={querySelectorAll:sel=>sel==='.shop-source'?[source]:sel.startsWith('canvas.')?tiles:[]};
  view.fitShopRowIcons(list,C,{},[]);
  source.isConnected=false;
  source.load();
  assert.equal(draws.length,0);
  source.isConnected=true;
  source.complete=true;
  source.naturalWidth=128;
  view.fitShopRowIcons(list,C,{},[]);
  assert.deepEqual(draws[0].slice(0,6),[1,0,62,48,0,5]);
  assert.deepEqual(draws[1],[64,0,48,48,0,0,48,48]);
  assert.ok(tiles.every(tile=>tile.width===48&&tile.height===48));
});

test('중간 묶음은 끝 그림을 받거나 210ms가 지나면 한 번만 요청하고 닫힌 화면은 취소한다', () => {
  let timer;
  const view = {
    SHOP_ROWS:{pages:[{key:"cageEnd"}]},
    setTimeout(fn, ms) { assert.equal(ms, 210); timer = fn; return 1; },
    clearTimeout() { timer = null; },
  };
  vm.runInNewContext(fs.readFileSync('web/shop-view.js','utf8'), view);
  function mount() {
    const events = new Map();
    const lead = {
      dataset: {sheet:'cageEnd', raw:'1'}, complete:false, isConnected:true,
      addEventListener(k,fn) { if(!events.has(k)) events.set(k,new Set()); events.get(k).add(fn); },
      removeEventListener(k,fn) { events.get(k).delete(fn); },
    };
    const later = {dataset:{sheet:'cages',raw:'1',pending:'middle.webp'},complete:true,addEventListener(){}};
    const list = {isConnected:true,querySelectorAll:sel=>sel==='.shop-source'?[lead,later]:[]};
    view.fitShopRowIcons(list,C,{},[]);
    return {later,events,list,lead};
  }
  const a=mount();
  assert.equal(a.later.src,undefined);
  timer();
  assert.equal(a.later.src,'middle.webp');
  assert.equal(timer,null);
  const b=mount();
  for(const fn of b.events.get('load')) fn();
  assert.equal(b.later.src,'middle.webp');
  assert.equal(timer,null);
  const c=mount();
  c.list.isConnected=false;
  view.releaseShopRows();
  assert.equal(timer,null);
  assert.equal(c.later.src,undefined);
});
