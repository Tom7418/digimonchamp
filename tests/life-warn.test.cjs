const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
test('상태창에 수명 끝 경고 자리가 있고, 렌더가 lifeEndWarning으로 글을 채운다 (형규 지정 2026-12-25)',()=>{
 const html=fs.readFileSync('web/index.html','utf8'),game=fs.readFileSync('web/game.js','utf8');
 assert.match(html,/<p id="life-warn" class="life-warn" role="status" hidden><\/p>/);
 assert.match(game,/C\.lifeEndWarning\?\.\(save, d\.uid\)/);
 assert.match(game,/배틀을 \$\{warn\.battlesNeeded\}회 더 하면/);
});
test('별 설명은 가이드에만 둔다: 상대 팀 자체의 강함(레벨), 내 팀과 비교한 값이 아님 (형규 지정 2026-12-25)',()=>{
 const html=fs.readFileSync('web/index.html','utf8'),guide=fs.readFileSync('web/tutorial.js','utf8'),entry=fs.readFileSync('web/battle-entry.js','utf8');
 assert.doesNotMatch(html,/star-legend/);assert.doesNotMatch(entry,/STAR_LEGEND|고정 눈금/);
 assert.match(guide,/그 상대 팀의 강함<\/b>을 레벨로 나타낸 것/);
 assert.match(guide,/내 팀보다 얼마나 센지<\/b>를 뜻하지 않습니다/);
 const ctx={};ctx.globalThis=ctx;ctx.window=ctx;vm.runInNewContext(entry,ctx);
 assert.match(ctx.difficultyStarsHtml(3),/title="상대 팀 레벨 Lv3"/);
});
