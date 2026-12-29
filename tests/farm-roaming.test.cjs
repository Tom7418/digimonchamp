const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function setup(){
 const noop=()=>{},texts=[],poses=[],orbits=[],nodes={},toolbar={classList:{toggle:noop},querySelector:k=>nodes[k]??={},querySelectorAll:()=>[],scrollIntoView:noop};
 const window={},math=Object.create(Math);math.random=()=>.25;
 const ctx=vm.createContext({farmHealth:undefined,window,Math:math,document:{createElement:()=>toolbar},Image:function(){},performance:{now:()=>0},eggName:()=>'디지에그',
  ctx:new Proxy({fillText(text){texts.push(text);},arc(x,y,r){if(r===2)orbits.push([x,y]);}}, {get:(t,k)=>k in t?t[k]:noop}),
  FARM_SCALE:2.75,FARM_EGG_SCALE:2.2,titleOpen:false,battle:null,hunt:null,paused:false,mailOpen:false,dayEnding:false,feeding:new Map(),hatching:new Map(),trainingFloats:new Map(),cageReactions:new WeakMap(),spriteFrames:new WeakMap(),effect:null,log:noop,
  drawFood:noop,drawPoop:noop,poopChance:new Map(),poopSpotOk:()=>true,farmLiveAt:-Infinity,updateSweeps:noop,autoCareStep:noop,drawSweeps:noop,drawCareFx:noop,bubbleOf:()=>null,footprint:()=>20,body:noop,asset:()=>null,
  $:()=>({open:false}),render:noop,persist:noop,animationId:()=> 'm201_agumon',SPRITE_BY_NAME:{},petVisualBounds:p=>({cx:p.x,top:p.y-40,width:36}),
 });
 for(const file of ['core.js','cage-layout.js','cage-editor.js','assets/animations.js','animation.js'])vm.runInContext(fs.readFileSync('web/'+file,'utf8'),ctx);
 const player=window.createAnimationPlayer(window.DIGIMON_ANIMATIONS);
 ctx.animations={...player,pose(p,id,state,dt){poses.push(state);return player.pose(p,id,state,dt);}};
 vm.runInContext(`globalThis.C=ChampCore;globalThis.L=window.CageLayout;globalThis.save=C.freshSave(0);save.digimon=[C.newDigimon(1,'아구몬',()=>.5)];
 globalThis.view={layoutVersion:6,layout:[{id:'c',kind:'clinic',q:1,r:1,rotation:0}],team:[],foods:[],poops:[]};globalThis.digi=()=>save.digimon[0];
 globalThis.seekFood=()=>!!globalThis.foodBusy||C.isSleeping(digi());`,ctx);
 const canvas={style:{},closest:()=>({after:noop}),addEventListener:noop,setPointerCapture:noop,
  getBoundingClientRect:()=>({left:0,top:0,width:960,height:560})};
 ctx.board=window.createCageEditor(canvas,()=>ctx.view,noop,noop,()=>false);
 const center=ctx.board.center(1,1);ctx.view.team=[{uid:1,...center,cageId:'c',cage:'clinic',direction:1}];
 const source=fs.readFileSync('web/game.js','utf8'),a=source.indexOf('  function drawFarm('),b=source.indexOf('  // 오른쪽 아래 작은 지도:',a);
 const before=source.indexOf('  function showCageReaction('),after=source.indexOf('  // 화면용 목록(view.team)',before);
 vm.runInContext(source.slice(before,after),ctx);
 vm.runInContext(source.slice(a,b),ctx);return {ctx,texts,poses,orbits,canvas,p:ctx.view.team[0]};
}
test('집어 든 개체는 원본 11번을 반복하고 드롭·취소 뒤 일반 자세로 돌아간다',()=>{
 const {ctx,poses,p,canvas}=setup(),board=ctx.board;
 const at=(x,y)=>({pointerId:1,clientX:(x-board.cam.x)*board.zoom,clientY:(y-board.cam.y)*board.zoom});
 let tap=at(p.x,p.y-20),lift=at(p.x+28,p.y-20);
 canvas.onpointerdown(tap);ctx.drawFarm(0,.02);
 assert.equal(board.pressingUid(),p.uid);
 assert.notEqual(poses.at(-1),'runScared');
 canvas.onpointermove(lift);
 const frames=new Set();
 for(let i=0;i<20;i++){ctx.drawFarm(0,.02);frames.add(ctx.spriteFrames.get(p).frame);}
 assert.equal(board.pressingUid(),null);assert.equal(poses.at(-1),'runScared');assert.equal(frames.size,2);
 ctx.paused=true;const held=ctx.spriteFrames.get(p).frame;ctx.drawFarm(0,1);
 assert.equal(ctx.spriteFrames.get(p).frame,held);
 ctx.paused=false;canvas.onpointermove(tap);ctx.drawFarm(0,.02);
 assert.equal(poses.at(-1),'runScared');
 canvas.onpointerup(tap);ctx.drawFarm(0,.02);
 assert.equal(board.carryingUid(),null);assert.equal(ctx.view.pickedUid,undefined);
 assert.notEqual(poses.at(-1),'runScared');
 // 놓으면 원작처럼 들어 올린 높이에서 떨어진다(던지기 물리). 착지한 뒤 다시 잡는다
 assert.equal(board.isThrown(p.uid),true);assert.equal(poses.at(-1),'seq_15');
 for(let i=0;i<200&&board.isThrown(p.uid);i++)ctx.drawFarm(0,.02);
 assert.equal(board.isThrown(p.uid),false);
 tap=at(p.x,p.y-20);lift=at(p.x+28,p.y-20);
 const origin={x:p.x,y:p.y};
 canvas.onpointerdown(tap);canvas.onpointermove(lift);ctx.drawFarm(0,.02);
 assert.equal(poses.at(-1),'runScared');
 canvas.onpointercancel();ctx.drawFarm(0,0);
 assert.equal(board.carryingUid(),null);assert.ok(Math.hypot(p.x-origin.x,p.y-origin.y)<1e-8);
 assert.notEqual(poses.at(-1),'runScared');
});
test('실제 육성 화면은 소속 케이지 안에서 걸으며 걷기 대신 훈련 동작을 덮어씌우지 않는다',()=>{
 // 원작 사육장 행동(2026-12-17): 0~1초 서 있다가 행동을 고르므로 걷기가 나올 때까지 길게 돌린다
 const s=setup(),y=s.p.y;let seed=7;s.ctx.Math.random=()=>((seed=seed*16807%2147483647)/2147483647);for(let i=0;i<400&&!(Math.abs(s.p.y-y)>20&&s.poses.includes('walk'));i++)s.ctx.drawFarm(0,.1);
 assert.ok(Math.abs(s.p.y-y)>20);assert.ok(s.poses.includes('walk'));assert.equal(s.p.cageId,'c');
 assert.equal(s.texts.some(text=>String(text).includes('아구몬')),false);
});
test('미니 화산은 원본 자세를 세 번 재생한 뒤 한 번만 보상하고 식사·정지·수면 중에는 진행하지 않는다',()=>{
 const {ctx,p}=setup(),d=ctx.save.digimon[0],trained=[];
 d.cage='미니 화산';d.cageInstance=p.cageId;d.hunger=100;
 p.cage='cm35';ctx.view.layout[0].kind='cm35';
 const id='m201_agumon',action=ctx.animations.duration(id,'seq_29');
 const expected=ctx.animations.sample(id,'seq_29',0);
 ctx.logEvent=e=>{if(e.type==='trained')trained.push(e);};
 ctx.drawFarm(0,.025);
 assert.equal(ctx.spriteFrames.get(p).frame,expected);
 for(const mode of ['paused','foodBusy','sleep']){
  const elapsed=p.training.elapsed;
  if(mode==='sleep')d.restCycle={species:d.speciesId,sleepLeft:10};
  else ctx[mode]=true;
  ctx.drawFarm(0,1);
  assert.equal(p.training.elapsed,elapsed,mode);assert.equal(trained.length,0);
  if(mode==='sleep')d.restCycle=undefined;
  else ctx[mode]=false;
 }
 const total=action*3+2*.28;
 while(p.training.elapsed+.025<total)ctx.drawFarm(0,.025);
 assert.equal(trained.length,0);
 ctx.drawFarm(0,.025);ctx.drawFarm(0,.025);
 assert.equal(trained.length,1);assert.equal(ctx.save.digimon[0].trainDone,true);
 for(let i=0;i<20;i++)ctx.drawFarm(0,.1);
 assert.equal(trained.length,1);
});
test('운동장에서는 성격과 상관없이 달리는 자세와 실제 이동을 함께 재생한다',()=>{
 const {ctx,p}=setup(),d=ctx.save.digimon[0];
 d.cage='운동장';d.cageInstance=p.cageId;d.personality='솔직';
 p.cage='cm02';ctx.view.layout[0].kind='cm02';
 const y=p.y;
 for(let i=0;i<10;i++)ctx.drawFarm(0,.05);
 assert.ok(Math.abs(p.y-y)>8);
 assert.equal(p.motion,'run');
 assert.equal(p.cageId,'c');
});
test('케이지 불만과 청소 이벤트가 원본 자세를 재생하고 정지 중에는 유지한다',()=>{
 const {ctx,p,poses}=setup();
 const d=ctx.save.digimon[0];
 const at={x:p.x,y:p.y};
 ctx.logEvent({type:'grumble',uid:1,name:'아구몬',reason:'dirty'});
 for(let i=0;i<5;i++)ctx.drawFarm(0,.1);
 assert.ok(poses.slice(-5).every(state=>state==='eyesClosed'));
 assert.deepEqual({x:p.x,y:p.y},at);
 ctx.drawFarm(0,.1);
 assert.notEqual(poses.at(-1),'eyesClosed');

 ctx.logEvent({type:'relieved',uids:[1]});
 ctx.drawFarm(0,.05);
 const left=ctx.cageReactions.get(p).left;
 assert.equal(poses.at(-1),'cheering');
 assert.ok(Math.abs(left+.05-70/60)<1e-8);
 ctx.paused=true;
 ctx.drawFarm(0,.1);
 assert.equal(ctx.cageReactions.get(p).left,left);
 assert.equal(poses.at(-1),'cheering');
 ctx.paused=false;
 d.restCycle={species:'아구몬',sleepLeft:10};
 ctx.drawFarm(0,.1);
 assert.equal(poses.at(-1),'seq_13');
});
test('실제 육성 화면은 수면·식사·정지 화면·알 상태에서는 자율 이동하지 않는다',()=>{
 for(const mode of ['paused','mailOpen','dayEnding','titleOpen','food','sleep','egg']){
  const s=setup(),old={x:s.p.x,y:s.p.y};
  if(mode==='food')s.ctx.foodBusy=true;
  else if(mode==='sleep')s.ctx.save.digimon[0].restCycle={species:'아구몬',sleepLeft:10};
  else if(mode==='egg')s.ctx.save.digimon[0].isEgg=true;
  else s.ctx[mode]=true;
  for(let i=0;i<10;i++)s.ctx.drawFarm(0,.1);
  assert.equal(s.p.x,old.x,mode);assert.equal(s.p.y,old.y,mode);
 }
});


test('빈사는 정지할 때KO, 굶주린 식사 접근 중 걷기, 도착하면 먹기이며 초상화도 같다',()=>{
 for(const mode of ['rest','walk','eat']){
  const s=setup(),d=s.ctx.save.digimon[0];d.dying={};d.hunger=mode==='rest'?50:0;
  s.ctx.seekFood=()=>{if(mode==='walk')s.p.x+=1;if(mode!=='rest')s.ctx.feeding.set(d.uid,{});return true;};
  s.ctx.drawFarm(0,.1);const expected={rest:'ko',walk:'walk',eat:'eat'}[mode];assert.equal(s.poses.at(-1),expected);
  assert.equal(s.texts.filter(text=>text==='!').length,1);
  const source=fs.readFileSync('web/game.js','utf8'),a=source.indexOf('  const portraitActor ='),b=source.indexOf('  // ---------- 사냥',a);
  s.ctx.current=()=>d;s.ctx.portrait=s.ctx.ctx;s.ctx.spriteOf=()=>({baseline:40,body:24});
  vm.runInContext(source.slice(a,b),s.ctx);s.ctx.drawPortrait(.1);assert.equal(s.poses.at(-1),expected);
 }
});

test('빈사 표식은 몸에 붙어 돌며 일시 정지와 모션 감소 때 멈춘다',()=>{
 const s=setup(),d=s.ctx.save.digimon[0];d.dying={};d.hunger=60;
 const frame=dt=>{s.orbits.length=0;s.ctx.drawFarm(0,dt);return s.orbits.slice();};
 const first=frame(.1),second=frame(.2);
 assert.equal(first.length,2);
 assert.notDeepEqual(second,first);
 s.ctx.paused=true;assert.deepEqual(frame(.5),second);
 s.ctx.paused=false;s.ctx.window.matchMedia=()=>({matches:true});
 const fixed=frame(.1);
 assert.deepEqual(frame(.5),fixed);
 s.ctx.petVisualBounds=p=>({cx:p.x+5,top:p.y-50,width:72});
 const large=frame(.1);
 assert.ok(Math.abs(large[0][0]-large[1][0])>Math.abs(fixed[0][0]-fixed[1][0]));
 assert.equal(large[0][1],fixed[0][1]-10);
 d.dying=undefined;assert.deepEqual(frame(.1),[]);
 assert.equal(s.p.dyingCueTime,0);
});
test('케이지 편집 화면에서는 디지몬(몸·HP 막대 포함)을 그리지 않고, 편집을 마치면 다시 그린다',()=>{
 const {ctx}=setup(),board=ctx.board;let bodies=0;ctx.body=()=>bodies++;
 ctx.drawFarm(0,.02);const shown=bodies;assert.ok(shown>0);
 board.open();bodies=0;ctx.drawFarm(0,.02);ctx.drawFarm(0,.02);assert.equal(bodies,0);
 board.close();bodies=0;ctx.drawFarm(0,.02);assert.equal(bodies,shown);
});
test('원작 똥 자리: 쉬기 시작할 때 기회 한 번, 가장자리면 그 쉬기는 넘기고 다시 걸었다 안쪽에서 쉬면 그 자리에 눈다 (2026-12-06)',()=>{
 const {ctx,p}=setup(),events=[];let ok=false,walk=false;
 ctx.logEvent=e=>events.push(e);ctx.poopSpotOk=()=>ok;
 ctx.board.roamPet=(pet,dt)=>{if(!walk)return false;pet.x+=1;return true;};
 vm.runInContext("save.digimon[0]={...save.digimon[0],poopTimer:9999,restCycle:{species:save.digimon[0].speciesId,awakeLeft:5000,sleepLeft:0}};",ctx);
 ctx.drawFarm(0,.02);
 assert.equal(p.motion,'idle');assert.equal(events.length,0);assert.equal(ctx.poopChance.get(p.uid),false);
 // 같은 쉬기 안에서는 안쪽이 돼도 다시 보지 않는다
 ok=true;ctx.drawFarm(0,.02);assert.equal(events.length,0);
 // 걸었다가 다시 쉬면 새 기회
 walk=true;ctx.drawFarm(0,.02);assert.equal(p.motion,'walk');assert.equal(ctx.poopChance.has(p.uid),false);
 walk=false;ctx.drawFarm(0,.02);
 assert.deepEqual(events.map(e=>e.type),['poop']);
 assert.equal(vm.runInContext('save.digimon[0].poop',ctx),1);assert.equal(vm.runInContext('save.digimon[0].poopTimer',ctx),0);
 // 일시 정지(시간 정지) 중에는 판정하지 않는다
 vm.runInContext("save.digimon[0]={...save.digimon[0],poopTimer:9999}",ctx);ctx.paused=true;ctx.drawFarm(0,.02);assert.equal(events.length,1);
});

// 형규 제보 2026-12-18: 평소 걷기(목표 걷기)에서 큰 디지몬의 몸이 케이지 위로 나갔다가 들어왔다
test('목표 걷기와 뛰기·점프 높이도 몸 전체가 케이지 안인 자리로만 (standable)',()=>{
 const editor=fs.readFileSync('web/cage-editor.js','utf8'),game=fs.readFileSync('web/game.js','utf8');
 assert.match(editor,/if\(!\(walk\.escape\|\|stepOk\(p,point,cage\)\)\|\|!movePet\(p,point\)\)\{walk\.goal=null;/);
 assert.match(editor,/walk\.goal=escapeGoal\(p,cage\);walk\.escape=true;/);
 assert.match(game,/!board\.standable\(p,point\)\|\|!board\.movePet\(p,point\)\)break;/);
 const a=game.indexOf('  function cageLift('),b=game.indexOf('  function applyTrainingHop(',a);
 const c=vm.createContext({board:{standable:(p,q)=>q.y>=40}});vm.runInContext(game.slice(a,b),c);
 assert.equal(c.cageLift({x:0,y:60},45),17); // 45에서 4px씩 줄여 처음 안에 드는 높이
 assert.equal(c.cageLift({x:0,y:30},45),0);
 assert.equal(c.cageLift({x:0,y:200},45),45);
});

test('같은 프레임의 두 입과 훈련 보상은 모두 반영하고 한 번만 갱신·저장한다',()=>{
 const {ctx,p}=setup(),src=fs.readFileSync('web/game.js','utf8');
 ctx.CARE_SCALE=3;ctx.window.SPRITES=[];ctx.meta=new Map();ctx.sceneMails=new Set();ctx.nameOf=d=>d.speciesId;
 vm.runInContext(src.slice(src.indexOf('  // 먹이 하나에 왼쪽 2·오른쪽 2'),src.indexOf('  // 머리 위 상태 말풍선')),ctx);
 const center=ctx.board.center(1,1),food={...center,cageId:'c',kind:'meat',remaining:100};
 ctx.view.foods=[food];ctx.save.meat=1;
 ctx.view.layout[0].kind='cm05';
 ctx.save.digimon=[1,2,3].map(uid=>({...ctx.C.newDigimon(uid,'아구몬',()=>.5),
   cage:'체육관',cageInstance:'c',hunger:uid===3?100:20,trainDone:uid!==3}));
 ctx.digi=uid=>ctx.save.digimon[uid-1];
 ctx.view.team=ctx.save.digimon.map(d=>{
   const pet={...p,uid:d.uid,cage:'cm05'};
   if(d.uid===3)pet.training={cageId:'c',speciesId:d.speciesId,elapsed:100};
   else{
     const side=d.uid===1?-1:3;
     Object.assign(pet,ctx.eatSpot(d,food,side));
     ctx.feeding.set(d.uid,{food,elapsed:100,side,cageId:'c',species:d.speciesId});
   }
   return pet;
 });
 const calls=[];
 ctx.view.selected=0;
 ctx.render=opts=>{assert.ok(!opts.journalOnly);calls.push(['render',opts.evolutionChecked]);};
 ctx.persist=()=>calls.push(['save',ctx.view.foods[0].remaining,ctx.digi(3).trainDone]);
 ctx.drawFarm(0,.02);
 assert.deepEqual(calls,[['render',true],['save',87.5,true]]);
 assert.equal(ctx.trainingFloats.size,1);
 assert.equal(ctx.digi(1).mealCarry,1);assert.equal(ctx.digi(2).mealCarry,1);
 ctx.drawFarm(0,.02);
 assert.equal(calls.length,2);
 for(const entry of ctx.feeding.values())entry.elapsed=100;
 ctx.drawFarm(0,.02);
 assert.deepEqual(calls.slice(2),[['render',false],['save',75,true]]);
});

test('훈련 문구는 3초 동안 같은 그림을 쓰고, 마지막 표시 종료 또는 개체 이탈 시 해제한다',()=>{
 const {ctx,p}=setup();
 let builds=0,clears=0,draws=0;
 ctx.window.HDText={begin(){},end(){},trainingLines(){
  builds++;return [{image:{width:144,height:112},top:56,width:104,height:56,center:50,baseline:39,glyphSize:36}];
 },clearTraining(){clears++;}};
 ctx.ctx.drawImage=(image,...args)=>{
  assert.deepEqual(args.slice(0,4),[0,56,104,56]);
  assert.deepEqual(args.slice(6),[52,28]);
  draws++;
 };
 ctx.trainingFloats.set(p.uid,{lines:['공격 +1'],elapsed:2.95});
 ctx.drawFarm(0,.01);ctx.drawFarm(0,.01);
 assert.equal(builds,1);assert.ok(draws>=2);assert.equal(clears,0);
 ctx.drawFarm(0,.04);assert.equal(clears,1);assert.equal(ctx.trainingFloats.size,0);
 ctx.digi=()=>null;ctx.view.team=[];
 ctx.trainingFloats.set(p.uid,{lines:['공격 +1'],elapsed:0});
 ctx.drawFarm(0,.01);assert.equal(clears,2);assert.equal(ctx.trainingFloats.size,0);
});

test('30마리 동시 훈련 문구는 처음 2마리, 이후 7마리씩 시작하고 대기·일시정지 시간은 표시 시간에 포함하지 않는다',()=>{
 const {ctx,p,texts}=setup();
 ctx.save.digimon=Array.from({length:30},(_,i)=>ctx.C.newDigimon(i+1,'아구몬',()=>.5));
 ctx.digi=(uid=1)=>ctx.save.digimon[uid-1];
 ctx.view.team=ctx.save.digimon.map(({uid})=>({...p,uid}));
 for(const {uid} of ctx.view.team)ctx.trainingFloats.set(uid,{lines:['공격 +'+uid],elapsed:0});
 const shown=()=>[...ctx.trainingFloats.values()].filter(t=>t.elapsed>0);
 for(let frame=1;frame<=5;frame++){
  texts.length=0;ctx.drawFarm(0,.02);
  const expected=[2,9,16,23,30][frame-1];
  assert.equal(shown().length,expected);
  assert.equal(new Set(texts.filter(t=>t.startsWith('공격 +'))).size,expected);
  const times=shown().map(t=>t.elapsed);
  ctx.paused=true;ctx.drawFarm(0,.02);ctx.paused=false;
  assert.deepEqual(shown().map(t=>t.elapsed),times);
 }
 assert.equal(shown().filter(t=>t.elapsed===.02).length,7);
});

test('문구 준비에 시간이 걸리면 다음 개체만 기다리며 표시된 결과는 3초를 유지한다',()=>{
 const {ctx,p}=setup();
 ctx.save.digimon=[1,2,3].map(uid=>ctx.C.newDigimon(uid,'아구몬',()=>.5));
 ctx.digi=(uid=1)=>ctx.save.digimon[uid-1];
 ctx.view.team=ctx.save.digimon.map(({uid})=>({...p,uid}));
 ctx.board.roamPet=()=>false; // 이동은 고정하고 표시 대기 시간만 검사한다.
 let now=0;
 ctx.performance.now=()=>now;
 ctx.window.HDText={begin(){},end(){},trainingLines(){now+=4;return [{image:{},top:0,width:80,height:56,center:40,baseline:39,glyphSize:36}];}};
 for(const {uid} of ctx.view.team)ctx.trainingFloats.set(uid,{lines:['공격 +1'],elapsed:0});
 const times=()=>[...ctx.trainingFloats.values()].map(t=>t.elapsed);
 ctx.drawFarm(0,.02);assert.deepEqual(times(),[.02,0,0]);
 ctx.paused=true;ctx.drawFarm(0,.02);ctx.paused=false;assert.deepEqual(times(),[.02,0,0]);
 ctx.drawFarm(0,.02);assert.deepEqual(times(),[.04,.02,0]);
 ctx.drawFarm(0,.02);assert.deepEqual(times(),[.06,.04,.02]);
 ctx.drawFarm(0,2.95);assert.equal(ctx.trainingFloats.size,2);
 ctx.drawFarm(0,.04);assert.equal(ctx.trainingFloats.size,0);
});

test('선택하지 않은 디지몬의 훈련만 끝나면 일지만 갱신하며 부상·진화는 전체 갱신한다',()=>{
 for(const kind of ['other','selected','injured','evolved']){
  const {ctx,p}=setup();
  ctx.view.selected=kind==='selected'?1:0;
  ctx.view.layout[0].kind='cm05';
  ctx.save.digimon=[1,2].map(uid=>({...ctx.C.newDigimon(uid,'아구몬',()=>.5),
    cage:'체육관',cageInstance:'c',hunger:100,trainDone:uid===1}));
  ctx.digi=(uid=1)=>ctx.save.digimon[uid-1];
  ctx.view.team=ctx.save.digimon.map(d=>({...p,uid:d.uid,cage:'cm05'}));
  ctx.view.team[1].training={cageId:'c',speciesId:ctx.digi(2).speciesId,elapsed:100};
  const events=[{type:'trained',uid:2}];
  if(kind==='injured'||kind==='evolved')events.push({type:kind,uid:2});
  ctx.C={...ctx.C,completeTraining:(save,uids)=>{assert.ok(uids.has(2));return {save,events};}};
  ctx.logEvent=()=>{};
  const calls=[];
  ctx.render=opts=>calls.push(opts.journalOnly);
  ctx.persist=()=>calls.push('save');
  ctx.drawFarm(0,.02);
  assert.deepEqual(calls,[kind==='other','save'],kind);
 }
});

test('사육장 정보와 최근 일지는 달라진 텍스트만 교체하며 새 게임에는 기록을 비운다',()=>{
 const source=fs.readFileSync('web/game.js','utf8');
 let writes=0,reads=0;
 class Node {
  children=[];
  get textContent(){reads++;return this.text;}
  set textContent(text){this.text=text;writes++;}
  get lastElementChild(){return this.children.at(-1);}
  append(...nodes){for(const n of nodes){this.children.push(n);n.remove=()=>this.children.splice(this.children.indexOf(n),1);}}
 }
 const journal=new Node(),name=new Node();
 const c=vm.createContext({$:id=>id==='#journal'?journal:name,document:{createElement:()=>new Node()}});
 vm.runInContext(source.slice(source.indexOf('  function setText('),source.indexOf('  function checkReadyEvolutions(')),c);
 const logs=Array.from({length:9},(_,i)=>({time:'08:00',text:'기록 '+i}));
 c.setText('#name','테스트');c.renderJournal(logs);
 assert.equal(journal.children.length,8);
 const first=journal.children[0],n=writes,oldReads=reads;
 c.setText('#name','테스트');c.renderJournal(logs);
 assert.equal(writes,n);
 assert.equal(reads,oldReads+1); // 이름 한 번만 읽고 일지의 16개 텍스트는 다시 읽지 않는다.
 logs[0].text='<b>변화</b>';c.renderJournal(logs);
 assert.equal(writes,n+1);assert.equal(journal.children[0],first);
 assert.equal(first.children[1].textContent,logs[0].text);
 c.renderJournal([]);assert.equal(journal.children.length,0);
});

test('디지몬 탭은 같은 단추의 이름·상태·선택을 고치고 팀이 줄면 남은 단추를 제거한다',()=>{
 const code=fs.readFileSync('web/game.js','utf8'),buttons=[];
 const c=vm.createContext({
  save:{digimon:[{nick:'첫째'},{nick:'둘째',poop:3}]},view:{selected:0},nameOf:d=>d.nick,
  $:()=>({append:b=>buttons.push(b)}),
  document:{createElement:()=>({dataset:{},classList:{toggle(k,v){this[k]=v;}},
   setAttribute(k,v){this[k]=v;},remove(){buttons.splice(buttons.indexOf(this),1);}})}
 });
 vm.runInContext(code.slice(code.indexOf('  const partnerTabs ='),code.indexOf('  let lastVitals;')),c);
 c.renderPartnerTabs();
 const [a,b]=buttons;
 assert.equal(b.textContent,'둘째 ●');
 c.view.selected=1;
 c.save.digimon[1]={nick:'<b>이름</b>',injured:true};
 c.renderPartnerTabs();
 assert.equal(buttons[1],b);
 assert.equal(b.textContent,'<b>이름</b> ✚');
 assert.equal(a['aria-pressed'],'false');
 assert.equal(b['aria-pressed'],'true');
 c.save.digimon=[];c.renderPartnerTabs();assert.equal(buttons.length,0);
});

test('훈련 문구는 그리기 함수를 재사용하면서 이동과 남은 시간에 따라 위치와 투명도를 갱신한다',()=>{
 const {ctx,p}=setup(),draws=[],paints=[];
 const dst={strokeText(){},fillText(text,x,y){draws.push({text,x,y,alpha:this.globalAlpha});}};
 ctx.window.HDText={begin(){},end(){},group(canvas,font,paint){paints.push(paint);paint(dst);return true;}};
 ctx.board.roamPet=()=>false;
 ctx.trainingFloats.set(p.uid,{lines:['방어 +3'],elapsed:2.45});
 ctx.drawFarm(0,.01);
 assert.ok(ctx.board.movePet(p,{x:p.x+5,y:p.y}));
 ctx.drawFarm(0,.1);
 assert.equal(draws.length,2);
 assert.equal(paints[0],paints[1]);
 assert.equal(draws[1].x,draws[0].x+5);
 assert.ok(draws[1].y<draws[0].y);
 assert.ok(draws[1].alpha<draws[0].alpha);
});

test('일시정지 중 이동이나 같은 번호의 새 개체가 이전 좌표에서 발소리를 이어받지 않는다',()=>{
 const {ctx,p}=setup(),sounds=[];
 const src=fs.readFileSync('web/game.js','utf8');
 vm.runInContext(src.slice(src.indexOf('  const farmSound='),src.indexOf('  function huntSoundOffset(')),ctx);
 ctx.handCursor=()=>{};
 ctx.ChampSound={play:name=>{if(name==='footstep')sounds.push(name);}};
 ctx.window.HuntSound={STEP:3,toDs:()=>({dx:0,dy:0}),footstep:()=>({}),footstepSound:()=>1};
 const tick=()=>ctx.farmSounds(.02);
 tick();ctx.paused=true;p.x+=5;tick();ctx.paused=false;tick();
 assert.equal(sounds.length,0);
 p.x+=6;tick();assert.equal(sounds.length,1);
 ctx.view.team=[{...p,x:p.x+10}];tick();
 assert.equal(sounds.length,1);
 ctx.view.team[0].x+=6;tick();assert.equal(sounds.length,2);
});
