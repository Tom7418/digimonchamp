const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
// 외부 피드백 대응 (형규 지정 2026-12-25)
test('배속 단추는 위 띠의 남은 시간 밑 가운데에도 있고, 두 단추가 같은 상태를 보인다',()=>{
 const g=fs.readFileSync('web/game.js','utf8'),css=fs.readFileSync('web/championship.css','utf8');
 assert.match(g,/<div class="battle-hud-wrap"><canvas id="battle-hud"[^>]*><\/canvas><button type="button" id="battle-speed-hud"/);
 assert.match(g,/const speedButtons = \[\$\('#battle-speed'\), \$\('#battle-speed-hud'\)\]/);
 assert.match(css,/\.battle-speed-hud\{position:absolute;left:50%;top:71%/);
 assert.match(css,/\.battle-layout\.ds \.battle-hud-wrap\{display:none\}/); // 가로 폰은 조작 줄 단추
});
test('사육장 WASD·방향키 이동과 우클릭 메뉴 막기',()=>{
 const g=fs.readFileSync('web/game.js','utf8'),ed=fs.readFileSync('web/cage-editor.js','utf8');
 assert.match(g,/canvas\.addEventListener\('contextmenu', \(e\) => e\.preventDefault\(\)\);/);
 assert.match(g,/farmSounds\(dt\);\n\s*farmPan\(dt\);/);
 assert.match(ed,/panBy\(dx,dy\)\{cam\.x\+=dx\/zoom;cam\.y\+=dy\/zoom;clampCam\(\);\}/);
});
