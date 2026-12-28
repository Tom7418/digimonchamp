'use strict';
// 원작 타이틀 설명 글 (tools/extract_title_text.py, 형규 지정 2026-12-29: 스케줄에서 누르면 설명)
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('타이틀 설명 글: 61개 모두 있고 색 코드는 ⎋ 한 쌍으로만 남는다', () => {
  const ctx = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../web/assets/title-text.js'), 'utf8'), ctx);
  const t = ctx.window.TITLE_TEXT;
  const ids = fs.readFileSync(path.join(__dirname, '../src/data/titles.txt'), 'utf8').split(/\r?\n/).filter((l) => l.trim() && !l.startsWith('#')).map((l) => 'm' + l.split('|')[0]);
  assert.strictEqual(ids.length, 61);
  for (const id of ids) {
    assert.ok(t[id] && t[id].length > 5, id);
    assert.ok(!/[\x00-\x09\x0b-\x1f]/.test(t[id]), id + ' 제어 문자');
    assert.strictEqual((t[id].match(/⎋/g) || []).length % 2, 0, id + ' ⎋ 짝');
  }
  // 이름이 아니라 번호로 짝지으면 틀어지는 두 타이틀 (titles.txt 12 = 천의 영혼, 51 = 100 대 1 전쟁)
  assert.match(t.m12, /디지에그화/);
  assert.match(t.m51, /1 VS 3/);
});

test('육성 화면 스케줄: 타이틀을 누르면 설명이 펼쳐지고 체크 단추는 펼치지 않는다', () => {
  const src = fs.readFileSync(path.join(__dirname, '../web/game.js'), 'utf8');
  assert.match(src, /data-sched-open/);
  assert.match(src, /function titleDetailHtml/);
  // 상대 팀은 원작처럼 로비에서야 보인다 (형규 지적 2026-12-29)
  assert.doesNotMatch(src.slice(src.indexOf('function titleDetailHtml'), src.indexOf('function render(')), /titleHolder|'상대'|'날짜'/);
  assert.match(src, /if \(e\.target\.closest\('\[data-title-check\]'\)\) return;/);
  assert.match(fs.readFileSync(path.join(__dirname, '../web/index.html'), 'utf8'), /assets\/title-text\.js/);
});
