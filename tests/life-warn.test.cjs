const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
test('상태창에 수명 끝 경고 자리가 있고, 렌더가 lifeEndWarning으로 글을 채운다 (형규 지정 2026-12-25)',()=>{
 const html=fs.readFileSync('web/index.html','utf8'),game=fs.readFileSync('web/game.js','utf8');
 assert.match(html,/<p id="life-warn" class="life-warn" role="status" hidden><\/p>/);
 assert.match(game,/C\.lifeEndWarning\?\.\(save, d\.uid\)/);
 assert.match(game,/배틀을 \$\{warn\.battlesNeeded\}회 더 하면/);
});
test('타이틀·프리 배틀 목록에 별 설명이 붙는다',()=>{
 const html=fs.readFileSync('web/index.html','utf8');
 assert.match(html,/class="star-legend">RANK ★ = 상대 팀의 레벨\(★ 1개 = Lv1/);
 assert.match(html,/내 디지몬과 비교한 값이 아니라 고정된 눈금/);
 const ctx={};ctx.globalThis=ctx;ctx.window=ctx;vm.runInNewContext(fs.readFileSync('web/battle-entry.js','utf8'),ctx);
 assert.match(ctx.STAR_LEGEND,/고정된 눈금/);
 assert.match(ctx.difficultyStarsHtml(3),/title="상대 팀 레벨 Lv3 \(★3\) — 내 팀과 비교한 값이 아닌 고정 눈금/);
});
