const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
// 사육장 손 커서·쓰다듬기 음표 (원작 손 배우·e001_ikusei, 형규 지정 2026-12-25)
test('손 커서 원본 그림 3장(편 손·손가락·쥔 손)이 32×32로 있고, 집는 동안은 원작 시퀀스 30(셀 143부터 18틱씩)으로 바뀐다',()=>{
 for(const n of ['open','point','grab']){const b=fs.readFileSync(`web/assets/ui/cursor_hand_${n}.png`);assert.equal(b.readUInt32BE(16),32);assert.equal(b.readUInt32BE(20),32);}
 const g=fs.readFileSync('web/game.js','utf8');
 assert.match(g,/const t = \(18 \+ handGrabTicks\) % 54;\s*want = t >= 18 && t < 36 \? HAND_CURSOR\.grab : HAND_CURSOR\.open;/);
 assert.match(g,/want = press != null && !farmSound\.petted \? HAND_CURSOR\.point : HAND_CURSOR\.open;/);
 assert.match(g,/if \(selectedItem === 'broom'\) return;/);
 // let 선언은 renderTray보다 앞(초기화 전 참조 방지)
 assert.ok(g.indexOf('let handCursorNow')<g.indexOf('function renderTray'));
});
test('쓰다듬기 음표는 원작처럼 셀 144~147을 15틱씩 돌리고 57틱 뒤 사라진다',()=>{
 const g=fs.readFileSync('web/game.js','utf8');
 assert.match(g,/if \(t >= 57 \/ 60\) careFx\.splice\(i, 1\);/);
 assert.match(g,/note_\$\{\(Math\.floor\(t \* 60 \/ 15\) % 4\) \+ 1\}/);
});
