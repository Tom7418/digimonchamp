'use strict';
// web/sw.js: 어떤 요청을 보관하고 어떤 요청은 그대로 두는지 (형규 지정 2026-12-26)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const box = { __SW_TEST__: true, URL };
box.globalThis = box;
vm.runInNewContext(fs.readFileSync('web/sw.js', 'utf8'), box);
const { strategyFor, sameFileOtherVersion } = box.__SW_TEST__;
const O = 'https://tom7418.github.io';
const req = (url, o = {}) => ({ url, method: o.method || 'GET', mode: o.mode || 'no-cors', headers: { get: (k) => (o.headers || {})[k] } });

test('첫 화면은 인터넷 먼저, 같은 사이트 파일은 보관본, 다른 사이트·POST·Range·sw.js는 그대로', () => {
  assert.equal(strategyFor(req(`${O}/digimonchamp/`, { mode: 'navigate' }), O), 'page');
  assert.equal(strategyFor(req(`${O}/digimonchamp/index.html`), O), 'page');
  assert.equal(strategyFor(req(`${O}/digimonchamp/core.js?v=0.53.0`), O), 'asset');
  assert.equal(strategyFor(req(`${O}/digimonchamp/assets/audio/bgm.mp3`), O), 'asset');
  assert.equal(strategyFor(req(`${O}/digimonchamp/assets/audio/bgm.mp3`, { headers: { range: 'bytes=0-' } }), O), 'skip');
  assert.equal(strategyFor(req('https://accounts.google.com/x'), O), 'skip');
  assert.equal(strategyFor(req(`${O}/digimonchamp/save`, { method: 'POST' }), O), 'skip');
  assert.equal(strategyFor(req(`${O}/digimonchamp/sw.js`), O), 'skip');
});
test('같은 파일의 옛 판(?v=)만 지울 대상', () => {
  assert.equal(sameFileOtherVersion(`${O}/a/game.js?v=1`, `${O}/a/game.js?v=2`), true);
  assert.equal(sameFileOtherVersion(`${O}/a/game.js?v=2`, `${O}/a/game.js?v=2`), false);
  assert.equal(sameFileOtherVersion(`${O}/a/core.js?v=1`, `${O}/a/game.js?v=2`), false);
});
test('게임이 http(s)에서 서비스 워커를 등록한다', () => {
  const src = fs.readFileSync('web/game.js', 'utf8');
  assert.match(src, /navigator\.serviceWorker\.register\('sw\.js'\)/);
});
