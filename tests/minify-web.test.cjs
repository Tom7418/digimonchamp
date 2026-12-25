'use strict';
// tools/minify_web.mjs: 배포용 복사본 축소가 일반 스크립트의 전역 이름을 지키는지 (형규 지정 2026-12-26 '처음 접속 속도')
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');

test('축소한 cage-layout.js도 window.CageLayout을 그대로 만든다', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'minify-'));
  fs.copyFileSync('web/cage-layout.js', path.join(dir, 'cage-layout.js'));
  fs.writeFileSync(path.join(dir, 'a.css'), '.a {\n  color: #ffffff;\n}\n');
  execFileSync(process.execPath, ['tools/minify_web.mjs', dir]);
  const out = fs.readFileSync(path.join(dir, 'cage-layout.js'), 'utf8');
  assert.ok(out.length < fs.readFileSync('web/cage-layout.js', 'utf8').length);
  const box = { window: {} };
  vm.runInNewContext(out, box);
  assert.equal(typeof box.window.CageLayout, 'object');
  assert.ok(fs.readFileSync(path.join(dir, 'a.css'), 'utf8').length < 20);
  fs.rmSync(dir, { recursive: true, force: true });
});
test('사냥에서 잡아 온 디지몬 이름 짓기: 사냥을 마칠 때 목록에 넣고 한가할 때 창을 띄운다', () => {
  const src = fs.readFileSync('web/game.js', 'utf8');
  assert.match(src, /pendingNames\.push\(c\.cardUid\)/);
  assert.match(src, /if \(pendingNames\.length\) askCaughtName\(\);/);
  assert.match(src, /renameMenu\(d, \{ caught: true/);
});
