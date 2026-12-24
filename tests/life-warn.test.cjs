const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
test('상태창에 수명 끝 경고 자리가 있고, 렌더가 lifeEndWarning으로 글을 채운다 (형규 지정 2026-12-25)',()=>{
 const html=fs.readFileSync('web/index.html','utf8'),game=fs.readFileSync('web/game.js','utf8');
 assert.match(html,/<p id="life-warn" class="life-warn" role="status" hidden><\/p>/);
 assert.match(game,/C\.lifeEndWarning\?\.\(save, d\.uid\)/);
 assert.match(game,/배틀을 \$\{warn\.battlesNeeded\}회 더 하면/);
});
test('타이틀·프리 배틀 목록에 별 설명이 붙는다',()=>{
 const html=fs.readFileSync('web/index.html','utf8');
 assert.match(html,/class="star-legend">RANK ★ = 상대 팀 난이도/);
 const ctx={};ctx.globalThis=ctx;ctx.window=ctx;vm.runInNewContext(fs.readFileSync('web/battle-entry.js','utf8'),ctx);
 assert.match(ctx.STAR_LEGEND,/별이 많을수록 상대가 셉니다/);
 assert.match(ctx.difficultyStarsHtml(3),/title="상대 난이도 ★3/);
});
