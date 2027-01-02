const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const src=fs.readFileSync('web/game.js','utf8');
const part=(a,b)=>{const i=src.indexOf(a);assert.ok(i>=0,a);return src.slice(i,src.indexOf(b,i));};
const load=(file,w={})=>{const c=vm.createContext({window:w,Math});vm.runInContext(fs.readFileSync(file,'utf8'),c);return w;};
const png=f=>{const b=fs.readFileSync(f);return [b.readUInt32BE(16),b.readUInt32BE(20)];};
function result(o){
 const ctx=()=>new Proxy({},{get:(t,k)=>k in t?t[k]:k==='measureText'?()=>({width:10}):()=>{},set:(t,k,v)=>(t[k]=v,true)});
 const log=[];let click;const dialog={open:true};
 const el={isConnected:true,closest:()=>dialog,addEventListener:(_,f)=>{click=f;},querySelectorAll:()=>[{getContext:ctx},{getContext:ctx}]};
 let frame;const w=load('web/battle-result-view.js',{Image:class{},requestAnimationFrame:f=>{frame=f;}});
 const v=w.BattleResult.play(el,{result:'win',foe:'카피',team:[],format:3,battles:3,rate:66,titles:0,prize:0,money:0,drawMon(){},sound:{loop:x=>log.push(x),end:()=>log.push('end')},...o});
 return {v,log,T:w.BattleResult.TIMES,click:()=>click(),run:n=>{for(let i=0;i<n;i++)v.step();},frame:t=>frame(t),dialog,B:w.BattleResult};
}
test('상금은 원작처럼 한 프레임에 100·10·1씩 소지금으로 옮겨 간다',()=>{
 const r=result({prize:1234,money:5000});
 assert.deepEqual([1234,101,100,11,10,1,0].map(r.B.countStep),[100,100,10,10,1,1,0]);
 r.click();r.click();assert.equal(r.v.state.page,2);assert.equal(r.v.state.money,3766);
 r.run(r.T.WAIT);assert.equal(r.v.state.counting,true);
 r.run(1);assert.deepEqual([r.v.state.left,r.v.state.money],[1134,3866]);
 r.run(200);assert.deepEqual([r.v.state.left,r.v.state.money],[0,5000]);
 assert.deepEqual(r.log,[true,false,'end'],'세는 소리를 켜고 끄고 끝 소리를 한 번 낸다');
});
test('세는 중에 누르면 바로 끝나고, 창을 닫으면 세는 소리가 멈춘다',()=>{
 const r=result({prize:5000,money:5000});r.click();r.click();r.click();assert.equal(r.v.state.counting,true);r.click();
 assert.equal(r.v.state.left,0);assert.deepEqual(r.log,[true,false,'end']);
 const q=result({prize:5000,money:5000});q.click();q.click();q.click();q.dialog.open=false;q.frame(0);assert.deepEqual(q.log,[true,false]);
});
test('상금이 없으면 전적 한 쪽만, 상금이 있으면 누르지 않아도 넘어간다',()=>{
 const lose=result({result:'lose'});lose.run(2000);lose.click();lose.click();assert.equal(lose.v.state.page,1);assert.deepEqual(lose.log,[]);
 const win=result({prize:10,money:10});win.run(300);assert.equal(win.v.state.page,2);
});
test('결과 글은 팀 이름만 강조하고 앞에서부터 한 글자씩 나온다',()=>{
 const {B}=result({}),text=x=>x.map(l=>l.map(([t])=>t).join('')).join('/');
 assert.equal(text(B.resultLines('win','카피')),'카피팀에게 승리!');
 assert.equal(text(B.resultLines('lose','청팀')),'청팀에게 패배하였습니다.');
 assert.equal(text(B.resultLines('draw','카피')),'카피팀과 비겼습니다.');
 assert.equal(text(B.typed(B.resultLines('win','카피'),4)),'카피팀에');
 assert.equal(B.resultLines('win','카피')[0][0][1],true);
 assert.equal(text(B.resultLines('lose','아주아주긴팀이름')),'아주아주긴팀이름팀에게/패배하였습니다.','길면 두 줄');
});
test('첫 타이틀 승리만 메달 연출이고 나머지는 결과 화면이다. 우승 축하가 있으면 그 뒤에 시작한다',()=>{
 const fin=part('  function finishBattle()','  function drawArena(');
 assert.match(fin,/if \(window\.BattleResult && !firstTitleWin\)/);assert.match(fin,/else if\(won && \/\^m\\d\+\$\//);
 assert.match(fin,/afterWinnerScene = \(\) => resultView\.start\(\)/);
 assert.ok(fin.indexOf('if (b.setup.link || b.setup.practice)')<fin.indexOf('showBattleResult('),'연습·친선 경기는 그대로');
});
test('육각형은 고른 자리에서 한 겹씩 퍼져 화면을 빈틈없이 덮는다',()=>{
 const H=load('web/hunt-transition.js').HuntTransition;
 assert.deepEqual([[0,0],[0,1],[1,0],[1,1],[-1,0],[2,0],[2,1],[1,2]].map(([c,r])=>H.ringOf(c,r)),[0,1,1,1,1,2,2,2]);
 const g=H.hexGrid(200,150,60,40);assert.equal(g.filter(x=>x.ring===0).length,1);assert.equal(g.filter(x=>x.ring===1).length,6);
 for(let x=0;x<=200;x+=5)for(let y=0;y<=150;y+=5)assert.ok(g.some(h=>Math.abs(h.x-x)<=16&&Math.abs(h.y-y)<=14),`${x},${y}`);
 assert.equal(H.whiteAt(0),0);assert.equal(H.whiteAt(7),1/16);assert.equal(H.whiteAt(200),1);
});
test('셔터는 점점 빨라지며 16프레임에 닫힌다',()=>{
 const {shutterGap}=load('web/hunt-transition.js').HuntTransition;
 assert.deepEqual([0,1,2,3,16,17].map(t=>shutterGap(t,136)),[136,135,133,130,0,0]);
});
test('셔터는 사냥 시간이 다 됐을 때만 나오고, 도는 동안 사냥이 멈춘다',()=>{
 assert.equal((src.match(/huntTimeUp\(/g)||[]).length,3);
 assert.ok(src.includes("$('#hunt-leave').onclick = () => endHunt();"));
 assert.match(part('  function huntTick(dt)','const now'),/if \(!hunt \|\| hunt\.ending\) return;/);
 const calls=[];let done;const cls=new Set(),c=vm.createContext({hunt:{},calls,closeHuntCard(){},endHunt:r=>calls.push(r),$:()=>({}),document:{body:{classList:{add:x=>cls.add(x)}}},
  window:{HuntTransition:{shutter:(_,f)=>{done=f;return {stop(){}};}}}});
 vm.runInContext(part('  function huntTimeUp(reason)','  function endHunt(reason)'),c);
 c.huntTimeUp('끝');c.huntTimeUp('끝');assert.equal(c.hunt.ending,true);assert.deepEqual(calls,[]);done();assert.deepEqual(calls,['끝']);assert.ok(cls.has('hunt-closing'));
});
test('그림 크기: 결과 배경·글자 색 14줄·숫자·셔터·표식 여덟 색',()=>{
 for(const k of ['win','lose']){for(const n of [1,3])assert.deepEqual(png(`web/assets/battle/result/top-${k}-${n}.png`),[256,192]);assert.deepEqual(png(`web/assets/battle/result/low-${k}.png`),[256,192]);assert.equal(png(`web/assets/battle/result/word-${k}.png`)[1],54*14);}
 assert.deepEqual(png('web/assets/battle/result/digits.png'),[80,10]);assert.deepEqual(png('web/assets/hunt/globe-icons.png'),[480,256]);
 for(const s of ['left','right'])assert.deepEqual(png(`web/assets/hunt/shutter-${s}.png`),[144,192]);
 const cues=fs.readFileSync('web/sound-cues.js','utf8'),man=fs.readFileSync('web/assets/audio/manifest.js','utf8');
 for(const n of ['MENU_LOOP_SE_105_1M','MENU_SE_106M','HUNT_SE_014_1']){assert.ok(cues.includes(n));assert.ok(man.includes(n+':'));}
 const gates=JSON.parse(fs.readFileSync('src/data/hunt-gates.json','utf8'));
 const rows=vm.runInNewContext('('+fs.readFileSync('web/hunt-globe.js','utf8').match(/GATE_ROW = (\{[^}]*\})/)[1]+')');
 for(const k of Object.keys(rows))assert.ok(gates[k]&&rows[k]<8,k);
});
test('결과 화면의 디지몬은 이기면 기뻐하기(30번), 지면 엎드려 잠든 동작(15번)을 한다',()=>{
 for(const [r,seq] of [['win','seq_30'],['lose','seq_15']]){const seen=[];const v=result({result:r,team:[{}],drawMon:(c,d,x,y,s)=>seen.push(s)});v.frame(0);assert.deepEqual(seen,[seq]);}
 const w={};vm.runInNewContext(fs.readFileSync('web/assets/animations.js','utf8'),{window:w});const A=w.DIGIMON_ANIMATIONS,clip=A.banks[A.sprites.m102_koromon][30];
 assert.deepEqual(Array.from(clip.frames,f=>f[1]),[10,37],'원작 실행 화면의 되풀이 시간');assert.equal(clip.loop,true);
});
test('랭크 업에 들지 않는 타이틀은 첫 우승이라도 메달 칸 장면이 없다',()=>{
 const play=(counts)=>{const w={matchMedia:()=>({matches:false})},used=[];
  const ctx=new Proxy({},{get:(t,k)=>k in t?t[k]:k==='measureText'?()=>({width:9}):(...a)=>{used.push([k,...a]);},set:(t,k,v)=>(t[k]=v,true)});
  const c=vm.createContext({window:w,Math,Image:class{},requestAnimationFrame:()=>1,cancelAnimationFrame(){},getComputedStyle:()=>({getPropertyValue:()=>''})});
  for(const f of ['web/assets/day-result/medal-fx.js','web/medal-fx-view.js'])vm.runInContext(fs.readFileSync(f,'utf8'),c);
  return w.playTitleMedalFx({getContext:()=>ctx},{medal:'m.png',title:'t',slots:{rankBefore:2,rankAfter:2,need:3,filled:1,counts}}).timeline;};
 const yes=play(true),no=play(false);assert.ok(yes.end>yes.hit);assert.ok(no.end<yes.b+40,'칸 장면을 기다리지 않고 끝난다');
});
test('사냥: 야생 HP바는 줄었을 때만, 오른쪽 정보 칸은 감춘다',()=>{
 assert.match(src,/spawnPoints,health:window\.createHpBars\?\.\(\{hideFullAfter:5000\}\)/);
 const css=fs.readFileSync('web/championship.css','utf8');assert.match(css,/^\.hunting aside\{display:none!important\}$/m);assert.match(css,/^\.hunting \.dock \.actions\{display:none!important\}$/m);
});
