const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const load=()=>{const w={};vm.runInNewContext(fs.readFileSync('web/winner-scene.js','utf8'),{window:w,Math});return w;};
const src=fs.readFileSync('web/game.js','utf8');
const part=(from,to)=>{const a=src.indexOf(from),b=src.indexOf(to,a);assert.ok(a>=0&&b>a,from);return src.slice(a,b);};
test('꽃가루 32장은 원작 자리·속도 범위에서 시작해 화면 밖으로 나가면 돌아온다',()=>{
 const {WinnerScene:S}=load(),list=S.makeConfetti();
 assert.equal(list.length,32);
 for(const [i,p] of list.entries()){
  assert.ok(Math.abs(p.x-(32+64*(i%4)))<=16&&Math.abs(p.y-(32+64*(i>>3)))<=24);
  assert.ok(Math.abs(p.vx)>=.3&&Math.abs(p.vx)<.56&&Math.sign(p.vx)===(i%8>=4?-1:1)&&p.vy>=.19&&p.vy<.46);
 }
 for(let t=0;t<5000;t++){S.stepConfetti(list);if(t%500===0)for(const p of list)assert.ok(p.x>=-32&&p.x<=288&&p.y>=-32&&p.y<=224.5);}
 assert.deepEqual([0,15,30,45].map(t=>S.confettiCell({anim:1},t)),[3,4,5,4]);
});
test('출전 3마리는 앞자리에 서고 나머지는 기다렸다가 걸어와 모두 어두워지기 전에 도착한다',()=>{
 const {WinnerScene:S}=load(),mon=n=>Array.from({length:n},(_,i)=>({uid:i}));
 const a=S.makeActors(mon(3),mon(20));assert.equal(a.length,16);
 for(let t=S.TIMES.START;t<S.TIMES.CLOSE;t++)S.stepActors(a);
 for(const x of a){assert.ok(x.arrived,JSON.stringify(x));assert.ok(Math.hypot(x.tx-x.x,x.ty-x.y)<=2.01);}
 assert.equal(S.TIMES.END,46+90+46+450+46);
});
test('누르면 한 번만 끝나고 결과 창으로 돌아간다. 모션 줄이기면 걷지 않고 보여 준다',()=>{
 const {WinnerScene:S}=load();let ended=0,removed=0,cb,click;
 const ctx=()=>({setTransform(){},fillRect(){},drawImage(){}});
 const el={append(){},remove(){removed++;},addEventListener(_,f){click=f;},querySelectorAll:()=>[{getContext:ctx},{getContext:ctx}],querySelector:()=>({focus(){}})};
 const w={Image:class{}};const run=new vm.Script(fs.readFileSync('web/winner-scene.js','utf8'));run.runInNewContext({window:w,Math});
 const p=w.WinnerScene.play({host:{append(){}},own:[{}],others:[{}],drawMon(){},onDone:()=>ended++,reduced:true,doc:{createElement:()=>el},raf:f=>{cb=f;}});
 assert.ok(p.actors.every(a=>a.arrived&&a.x===a.tx));
 cb(0);click();click();p.skip();assert.equal(ended,1);assert.equal(removed,1);assert.equal(p.done,true);cb(16);assert.equal(ended,1);
});
test('원작 그림 3장이 있고 배너 바탕은 투명하다. 본선 마지막 경기를 이겼을 때만 보인다',()=>{
 for(const [f,w,h] of [['sky',256,192],['banner',256,192],['confetti',384,64]]){
  const b=fs.readFileSync(`web/assets/ui/winner/${f}.png`);assert.equal(b.readUInt32BE(16),w);assert.equal(b.readUInt32BE(20),h);
 }
 const fin=part('  function finishBattle()','  function drawArena(');
 assert.match(fin,/if \(won && m\?\.id === 'final' && !nextRound\) showWinnerScene\(champTeam\);/);
 assert.ok(fin.indexOf('const champTeam')<fin.indexOf('C.applyBattleResult'),'배틀 전 모습으로 선다');
 assert.ok(src.includes("if (winnerScene) return winnerScene.skip();"));
});
test('진화 예고는 훈련한 뒤 처음 만질 때, 진화 조건 가림을 켠 때만 나온다',()=>{
 const shown=[],ctx=vm.createContext({forecastReady:new Set([1,2]),hide:false,evoHidden:()=>ctx.hide,toast:t=>shown.push(t),log(){},nameOf:d=>d.n,save:{},
  C:{isSleeping:()=>false,tamerRank:()=>9,evolutionForecast:()=>['그레이몬','데블독'],getSpecies:n=>({name:n})}});
 vm.runInContext(part('  function showForecast(d)','  // 육각 칸을 키우기 전'),ctx);
 ctx.showForecast({uid:1,n:'아구몬'});assert.equal(shown.length,0);
 ctx.hide=true;ctx.showForecast({uid:2,n:'아구몬'});ctx.showForecast({uid:2,n:'아구몬'});
 assert.deepEqual(shown,['아구몬(은)는 그레이몬으로 진화할 듯 하다.','아구몬(은)는 데블독으로 진화할 듯 하다.']);
});
test('테이머 이름: 새 게임·이름 없는 저장은 안내보다 먼저 묻고, 배틀·테이머 정보에 쓴다',()=>{
 assert.match(src,/askTamerName\(\(\) => \{ if \(fresh\) tutorial\?\.startForNewGame\(\); else tutorial\?\.offerOnce\(\); \}\)/);
 assert.match(src,/askTamerName\(\(\) => tutorial\?\.startForNewGame\(\)\)/);
 assert.ok(src.includes("field(10, 40, 112, save.tamerName || '테이머', 'name')"));
 assert.ok(src.includes('data-tamer-options'));
});
