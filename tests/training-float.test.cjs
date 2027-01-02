const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
test('훈련 변화량은 마리별로 독립 저장하며 엔진의 증감 문자열을 보존한다',()=>{
 const source=fs.readFileSync('web/game.js','utf8'),a=source.indexOf('  function logEvent(e)'),b=source.indexOf("    if (e.type === 'poop')",a);
 const ctx=vm.createContext({C:{getSpecies(){},sceneMailOf:()=>undefined},sceneMails:new Set(),trainingFloats:new Map(),forecastReady:new Set(),log(){}});
 vm.runInContext(source.slice(a,b)+'}',ctx);
 ctx.logEvent({type:'trained',uid:1,name:'a',changes:'HP +2, TP -1'});
 ctx.logEvent({type:'trained',uid:2,name:'b',changes:'공격 +1'});
 assert.equal(ctx.trainingFloats.size,2);
 assert.deepEqual(Array.from(ctx.trainingFloats.get(1).lines),['HP +2','TP -1']);
 assert.equal(ctx.trainingFloats.get(2).elapsed,0);
});

test('두 종의 실제 훈련 결과를 머리 위 표시까지 전달하며 상한 차이를 보존한다',()=>{
 const source=fs.readFileSync('web/game.js','utf8'),a=source.indexOf('  function logEvent(e)'),b=source.indexOf("    if (e.type === 'poop')",a);
 const ctx=vm.createContext({window:{},trainingFloats:new Map(),forecastReady:new Set(),log(){}});
 vm.runInContext(fs.readFileSync('web/core.js','utf8'),ctx);
 vm.runInContext('const C=ChampCore;'+source.slice(a,b)+'}',ctx);
 vm.runInContext(`
   for(const [i,name] of ['아구몬','피요몬'].entries()){
     const d=C.newDigimon(i+1,name);delete d.potential;d.stats.atk=52;d.stats.def=40; // 잠재력 없는 종 범위로 상한 비교
     d.cage='체육관';d.trainMinutes=14;d.hunger=100;
     const s={...C.freshSave(0),digimon:[d]};
     const r=C.tickFarm(s,()=>0.5);
     r.events.filter(e=>e.type==='trained').forEach(logEvent);
     globalThis['result'+i]=r.save.digimon[0];
   }
 `,ctx);
 assert.equal(ctx.result0.stats.atk,53);assert.equal(ctx.result1.stats.atk,52);
 assert.equal(ctx.trainingFloats.get(1).lines[0],'공격 +1');
 assert.equal(ctx.trainingFloats.get(2).lines[0],'공격 +0 (상한)');
 assert.equal(ctx.trainingFloats.get(1).lines[1],`방어 ${ctx.result0.stats.def-40}`);
});

test('육성과 사냥은 현실 4초마다 게임 10분(원작 400ms/분) 진행하고 일시 정지와 하루 마감(22:00)에는 멈춘다',()=>{
 const source=fs.readFileSync('web/game.js','utf8');
 const a=source.indexOf('  function frame(now)'),b=source.indexOf("  document.addEventListener('visibilitychange'",a);
 const ctx=vm.createContext({window:{},document:{hidden:false},titleOpen:false,selectedItem:null,pendingNames:[],askCaughtName(){},
   lastTime:1,battle:null,paused:false,board:{editing:false},mailOpen:false,dayEnding:false,hunt:null,huntPractice:null,
   clock:0,speed:1,view:{foods:[]},drawTitleArt(){},farmInputBlocked(){return false},syncTeam(){},pettingNow(){return new Set()},logEvent(){},
   fitFarmWidth(){},spoilFoods(){},checkSchedule(){},render(){},persist(){},tickPersistAt:0,tickPersistDirty:false,TICK_PERSIST_MS:5000,poopReady(){return true},autoCareCtx(){return {screen:false,reservedMeat:0}},drawFarm(){},drawHunt(){},huntTick(){},farmSounds(){},farmPan(){},drawPortrait(){},requestAnimationFrame(){}});
 ctx.$=id=>({open:id==='#options-dialog'?!!ctx.optionsOpen:!!ctx.menuOpen});
 vm.runInContext(fs.readFileSync('web/core.js','utf8'),ctx);
 vm.runInContext('const C=ChampCore;globalThis.save={...C.freshSave(0),clock:510};const MINUTES_PER_SECOND=C.MINUTES_PER_SECOND;'+source.slice(a,b),ctx);
 for(let i=1;i<=47;i++)ctx.frame(1+i*1000/60);
 assert.equal(ctx.save.clock,510); // 첫 육성 틱은 0.8초 뒤
 for(let i=48;i<240;i++)ctx.frame(1+i*1000/60);
 assert.equal(ctx.save.clock,518); // 화면 표시 시간은 08:30
 ctx.frame(4001);
 assert.equal(ctx.save.clock,520); // 4초 시점의 화면 표시 시간은 08:40
 ctx.paused=true;for(let i=1;i<=480;i++)ctx.frame(4001+i*1000/60);
 assert.equal(ctx.save.clock,520);
 ctx.paused=false;
 // 메뉴 창(상점·도감·사냥터 고르기 등)이 열린 동안에도 멈춘다 (형규 지정 2026-12-14, 원작은 이 장면들에서 시계를 끔)
 let huntTicks=0;ctx.huntTick=()=>huntTicks++;
 ctx.menuOpen=true;for(let i=1;i<=480;i++)ctx.frame(8001+i*1000/60);
 assert.equal(ctx.save.clock,520);
 ctx.hunt={};for(let i=1;i<=80;i++)ctx.frame(16001+i*100);assert.equal(ctx.save.clock,520);assert.equal(huntTicks,0);
 ctx.menuOpen=false;ctx.hunt=null;ctx.lastTime=16001;
 ctx.hunt={};
 for(let i=1;i<=40;i++)ctx.frame(16001+i*100); // 10fps에서도 사냥 시간은 4초에 10분
 assert.equal(ctx.save.clock,530);
 // 옵션은 일반 메뉴와 독립적이다. 사냥 중에도 배틀 창 위에서도 시간을 쌓지 않는다.
 ctx.optionsOpen=true;
 const ticks=huntTicks;
 ctx.frame(32001);
 assert.equal(huntTicks,ticks);
 assert.equal(ctx.save.clock,530);
 ctx.hunt=null;
 let battleTicks=0;
 ctx.menuOpen=true;ctx.battle={paused:false};ctx.battleTick=()=>battleTicks++;
 const before=ctx.clock;
 ctx.frame(40001);
 assert.equal(battleTicks,0);assert.equal(ctx.clock,before);
 ctx.optionsOpen=false;ctx.frame(40101);
 assert.equal(battleTicks,1);assert.ok(Math.abs(ctx.clock-before-.25)<1e-6);
 ctx.menuOpen=false;ctx.battle=null;ctx.lastTime=24001;
 ctx.save.clock=21*60+50;ctx.clock=0;
 ctx.checkSchedule=()=>{if(ctx.ChampCore.isNight(ctx.save))ctx.dayEnding=true;};
 for(let i=1;i<=480;i++)ctx.frame(24001+i*1000/60);
 assert.equal(ctx.save.clock,1320);assert.equal(ctx.dayEnding,true);assert.equal(ctx.clock,0);
});
