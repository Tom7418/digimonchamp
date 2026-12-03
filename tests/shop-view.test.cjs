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

test('변환한 원본 상점 그림 좌표가 실제 웹판 상품 이름을 모두 덮는다', () => {
  const box = {}; vm.runInNewContext(fs.readFileSync('web/assets/shop/shop-art.js', 'utf8'), { window: box });
  const icons = box.SHOP_ICONS, names = fs.readFileSync('src/data/shop.txt', 'utf8').split('\n').filter((l) => l && !l.startsWith('#')).map((l) => l.split('|')[0]);
  for (const n of names) assert.ok(icons.items[n] || icons.plugins[n], n);
  for (const n of ['먹이', '프로틴', '약', '상처약']) assert.ok(icons.items[n], n);
  assert.ok(fs.existsSync('web/assets/shop/items.png') && fs.existsSync('web/assets/shop/plugins.png'));
});
