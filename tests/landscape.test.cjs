const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
// 모바일은 가로 화면 기준 (형규 지정 2026-12-04)
const css=fs.readFileSync('web/championship.css','utf8'),game=fs.readFileSync('web/game.js','utf8'),html=fs.readFileSync('web/index.html','utf8');
test('가로 폰 배치 조건은 CSS와 game.js가 같다',()=>{
 const q=game.match(/const LANDSCAPE_PHONE = '([^']+)'/)[1];
 assert.equal(q,'(orientation: landscape) and (max-height: 540px)');
 assert.ok(css.includes('@media (orientation:landscape) and (max-height:540px){'));
});
test('배틀: 가로 폰에서는 띠를 반으로 나눠 배틀 화면 양옆에, 가운데 숫자는 그리지 않는다',()=>{
 assert.match(game,/<canvas id="battle-hud-l" class="battle-hud-half" width="416" height="208"/);
 assert.match(game,/<canvas id="battle-hud-r" class="battle-hud-half" width="416" height="208"/);
 assert.match(game,/noTimer: split,/);
 const ctx={window:{},Image:function(){}};vm.createContext(ctx);vm.runInContext(fs.readFileSync('web/battle-hud.js','utf8'),ctx);
 const calls=[];const fake=new Proxy({},{get:(t,k)=>k==='canvas'?{width:832,height:208}:(...a)=>calls.push([k,...a]),set:()=>true});
 ctx.window.BattleHud.draw(fake,{seconds:108,noTimer:true,teams:[[],[]]});
 assert.ok(!calls.some(c=>c[0]==='fillText'&&String(c[1])==='108'));
});
test('세로 폰: 가로로 돌리기 안내와 건너뛰기',()=>{
 assert.match(html,/id="rotate-hint"/);assert.match(html,/id="rotate-skip"/);assert.match(html,/rotate-hint\.js\?v=/);
 assert.match(css,/@media \(orientation:portrait\) and \(pointer:coarse\) and \(max-width:900px\)\{\s*html:not\(\.portrait-ok\) \.rotate-hint\{position:fixed/);
 const el={},cls=new Set(),store={};
 const doc={getElementById:id=>id==='rotate-lock'?{hidden:true,addEventListener(){}}:id==='rotate-hint'?el:{addEventListener:(k,f)=>{el.skip=f;}},documentElement:{classList:{add:c=>cls.add(c)}}};
 vm.runInNewContext(fs.readFileSync('web/rotate-hint.js','utf8'),{document:doc,screen:{},sessionStorage:{getItem:k=>store[k],setItem:(k,v)=>store[k]=v}});
 el.skip();assert.ok(cls.has('portrait-ok'));assert.equal(store['champion-rotate-skip'],'1');
});
test('배틀 중에도 게임 시간이 1:75로 흐르고(일시 정지·결과 화면 제외), 끝난 뒤 한꺼번에 처리한다 (형규 지정 2026-12-04)',()=>{
 const g=fs.readFileSync('web/game.js','utf8');
 // 0.70.2: 배틀 배속(1.5배)만큼 게임 시간도 빨리 흐른다(형규 지정 2026-12-29)
 assert.match(g,/if \(battle && !battle\.paused && !battle\.state\?\.over && !battle\.setup\?\.tutorial && !titleOpen && !dayEnding\) clock \+= elapsed \* speed \* MINUTES_PER_SECOND \* \(globalThis\.ChampBattleSpeed \?\? 1\);/);
});
