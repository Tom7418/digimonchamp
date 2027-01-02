const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const ctx=vm.createContext({window:{}});
for(const file of ['assets/sprites.js','assets/animations.js','animation.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../web',file),'utf8'),ctx);
const data=ctx.window.DIGIMON_ANIMATIONS;
const player=ctx.window.createAnimationPlayer(data);
test('224개(216종+디지에그 8종) 모든 연결 프레임은 실제 스프라이트 범위 안이고 유지 시간이 양수다',()=>{
  assert.equal(Object.keys(data.sprites).length,224);
  for(const sp of ctx.window.SPRITES)for(const seq of data.banks[data.sprites[sp.id]]){
    assert.ok(seq.frames.length>0);
    for(const [cell,ticks] of seq.frames){assert.ok(cell>=0&&cell<sp.frames);assert.ok(ticks>0);}
  }
});
test('NANR의 서로 다른 유지 시간과 반복 경계를 따른다',()=>{
  const id='m201_agumon',seq=data.banks[data.sprites[id]][0],first=seq.frames[0][1]/60;
  assert.equal(player.sample(id,'idle',first-0.001),seq.frames[0][0]);
  assert.equal(player.sample(id,'idle',first+0.001),seq.frames[1][0]);
  assert.equal(player.sample(id,'idle',player.duration(id,'idle')+0.001),seq.frames[0][0]);
});
test('훈련 클립은 원본 시퀀스를 처음부터 세 번 재생하고 그 사이에만 쉬는 동작을 넣는다',()=>{
  const id='m201_agumon',action=player.duration(id,'seq_29'),cycle=action+.28;
  const first=player.sample(id,'seq_29',0),second=player.sample(id,'seq_29',.2);
  for(let n=0;n<3;n++){
    assert.equal(player.trainingClip(id,35,n*cycle+.001,false).frame,first);
    assert.equal(player.trainingClip(id,35,n*cycle+.2,false).frame,second);
  }
  assert.equal(player.trainingClip(id,35,action+.01,false).recovery,true);
  assert.equal(player.trainingClip(id,35,action+.01,true).frame,player.sample(id,'run',.01));
  assert.equal(player.trainingClip(id,35,2*cycle+action-.001,false).done,undefined);
  assert.equal(player.trainingClip(id,35,2*cycle+action,false).done,true);
});
test('상태 전환은 처음부터 시작하며 dt=0은 정지 프레임을 유지한다',()=>{
  const actor={},id='m201_agumon';player.pose(actor,id,'walk',0);
  const frame=player.pose(actor,id,'walk',0.3);
  assert.equal(player.pose(actor,id,'walk',0),frame);
  assert.equal(player.pose(actor,id,'eat',0.3),player.sample(id,'eat',0));
});
test('단발 재생은 마지막 셀을 유지하고 없는 종은 안전하게 첫 셀을 쓴다',()=>{
  const p=ctx.window.createAnimationPlayer({tickRate:60,states:{idle:0},sprites:{a:0},banks:[[{frames:[[2,3],[7,5]],loop:false,start:0}]]});
  assert.equal(p.sample('a','idle',10),7);assert.equal(p.sample('missing','idle',10),0);
});

test('사냥 실제 이동·로프 정지·수직 이동에서 동작과 방향을 구분한다',()=>{
  const p=ctx.window.createAnimationPlayer(data), a={}, id='m201_agumon';
  let m=p.movement(a,id,2,0,0.1);
  assert.equal(m.state,'walk');assert.equal(m.flip,true);
  m=p.movement(a,id,0,3,0.1);assert.equal(m.flip,true);
  m=p.movement(a,id,-2,0,0.1);assert.equal(m.flip,false);
  m=p.movement(a,id,0,0,0.1);assert.equal(m.state,'idle');
  m=p.movement(a,id,3,0,0.1,true);assert.equal(m.state,'idle');assert.equal(m.flip,false);
});
test('사냥 일시정지는 방향·상태·프레임을 유지하고 재개 시 걷기를 다시 시작한다',()=>{
  const p=ctx.window.createAnimationPlayer(data), a={}, id='m201_agumon';
  p.movement(a,id,2,0,0.1);
  const moving=p.movement(a,id,2,0,0.3);
  const paused=p.movement(a,id,-2,0,0,true);
  assert.deepEqual(paused,moving);
  assert.equal(p.movement(a,id,0,0,0.1,true).state,'idle');
  assert.equal(p.movement(a,id,2,0,0.1).frame,p.sample(id,'walk',0));
});

test('먹기·피격·로프 코드와 사용자 GIF 전투 불능37 분류를 따른다',()=>{
 assert.equal(data.states.eat,14);assert.equal(data.states.hurt,5);assert.equal(data.states.hurtAlt,6);
 assert.equal(data.states.ko,37);assert.equal(data.states.boundIdle,16);
 assert.deepEqual(Array.from(data.banks[data.sprites.m201_agumon][14].frames,f=>f[0]),[24,25]);
 assert.equal(data.trainingActions.cm07[0][0],29);assert.equal(data.trainingActions.cm05[0][0],8);assert.equal(data.trainingActions.cm04[0][0],33);
});

test('설치 가능한 모든 훈련 시설에 원본 동작이 연결되어 있다',()=>{
 for(const file of ['core.js','cage-layout.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../web',file),'utf8'),ctx);
 const cages=vm.runInContext('Object.values(window.CageLayout.types).map(type=>ChampCore.getCage(type.core)).filter(c=>c.up||c.apUp||c.battleUp)',ctx);
 assert.ok(cages.length>20);
 for(const cage of cages){
  const phases=data.trainingActions['cm'+String(cage.no).padStart(2,'0')];
  assert.ok(phases?.length,cage.id);
  for(const [seq] of phases)assert.equal(data.states['seq_'+seq],seq);
 }
});

test('시설의 복합 자세, 달리는 시설과 두 미니 시설의 원본 대응을 재생한다',()=>{
 const id='m201_agumon';
 assert.equal(player.trainingClip(id,30,.25,false).frame,player.sample(id,'seq_32',.25));
 assert.equal(player.trainingClip(id,30,.51,false).frame,player.sample(id,'seq_15',.01));
 assert.equal(player.trainingClip(id,6,.9,false).frame,player.sample(id,'seq_31',.9));
 assert.equal(player.trainingClip(id,6,1.01,false).frame,player.sample(id,'seq_0',.01));
 // 연구소는 두 자세(60+50프레임)를 한 번만 하고 끝 (형규 지정 2026-12-26)
 assert.equal(player.trainingClip(id,6,110/60-.01,false).done,undefined);
 assert.equal(player.trainingClip(id,6,110/60,false).done,true);
 for(const no of [2,3,8,9]){
  assert.equal(player.trainingClip(id,no,2,false).moving,true);
  // 달리기 시설은 3초(180프레임) 한 번 달리면 끝 (형규 지정 2026-12-26)
  assert.equal(player.trainingClip(id,no,3-.01,false).done,undefined);
  assert.equal(player.trainingClip(id,no,3,false).done,true);
 }
 for(const [mini,normal] of [[33,11],[38,15]]){
  for(const t of [.1,.7,1.5])assert.deepEqual(player.trainingClip(id,mini,t,false),player.trainingClip(id,normal,t,false));
 }
});

test('216종의 필수 동작은 모두 존재하고 디지에그는 별도 구조를 유지한다',()=>{
 const required=['idle','walk','eat','hurt','hurtAlt','ko','boundIdle','boundRun'];
 for(const sp of ctx.window.SPRITES){
  const bank=data.banks[data.sprites[sp.id]];
  if(sp.id.endsWith('_digitama')){assert.equal(bank.length,2);continue;}
  assert.equal(bank.length,40,sp.id);
  for(const state of required)assert.ok(bank[data.states[state]]?.frames.length,sp.id+':'+state);
 }
});
test('아구몬 셀 번호를 다른 종에 복사하지 않는다',()=>{
 for(const [id,cells] of [['m208_gabumon',[22,23]],['m205_gaomon',[29,30]],['m102_koromon',[23,24]]]){
  const seq=data.banks[data.sprites[id]][data.states.eat];
  assert.deepEqual(Array.from(seq.frames,f=>f[0]),cells);
 }
});

test('제공된 GIF 역할은40개 슬롯을 유지하고 미확인27/36과 코드로 확인한 진화39를 구분한다',()=>{
 for(const [name,n] of Object.entries({run:3,surprised:4,attack1:7,attack2:8,attack3:9,attack4:10,sleep:13,sleep2:15,boundEat:24,happy:28,angry:29,cheering:30,guard:31,train:32,shout:33,guard2:34,jumpHit:38}))assert.equal(data.states[name],n);
 for(const n of [27,36])assert.equal(data.states['seq_'+n],n);
 assert.equal(data.states.evolving,39);
 assert.notDeepEqual(data.banks[data.sprites.m201_agumon][data.states.ko].frames,data.banks[data.sprites.m201_agumon][data.states.sleep2].frames);
});

test('실제 적중 이벤트는 공격과 피격을 분리하며 결과 화면에서도 재생을 마친다',()=>{
 const source=fs.readFileSync('web/game.js','utf8');
 const a=source.indexOf('  function battleTick(dt)'),b=source.indexOf('  function battleLog(',a);
 for(const special of [false,true]){
  const sandbox=vm.createContext({window:{},performance:{now:()=>0},battleBackdrop:{spriteScale:()=>1},spriteOf:()=>({}),drawArena(){},finishBattle(){},battleLog(){}});
  for(const f of ['core.js','assets/sprites.js','assets/animations.js','animation.js'])vm.runInContext(fs.readFileSync('web/'+f,'utf8'),sandbox);
  vm.runInContext(`const animations=window.createAnimationPlayer(window.DIGIMON_ANIMATIONS);
    const SPRITE_BY_NAME=Object.fromEntries(window.SPRITES.map(s=>[s.name,s.id]));
    const C={getSpecies:ChampCore.getSpecies,reactionPlan:ChampCore.reactionPlan,stepBattle:()=>[{type:'hit',from:0,to:1,damage:10,special:${special}}]};
    let battle={done:false,acc:0.1,state:{over:false,units:[{id:0,speciesId:'아구몬',x:0,y:0},{id:1,speciesId:'토이아구몬',x:50,y:0}]},actions:new Map(),motion:new Map(),flashes:[],effects:{tick(){},add(){}}};
    globalThis.current=battle;
  `+source.slice(a,b),sandbox);
  sandbox.battleTick(0.01);
  assert.equal(sandbox.current.actions.get(0).state,special?'attack1':'attack4');
  assert.ok(['seq_5','seq_6'].includes(sandbox.current.actions.get(1).state));
  sandbox.current.done=true;sandbox.battleTick(10);
  assert.equal(sandbox.current.actions.size,0);
 }
});

test('실제 기술 레코드의7~10 동작·한글 이름·소비TP를 화면에 전달한다',()=>{
 const source=fs.readFileSync('web/game.js','utf8');
 const start=source.indexOf('  function battleTick(dt)'),end=source.indexOf('  function battleLog(',start);
 for(const [speciesId,slot,animation,name,cost] of [
  ['가루다몬',0,'attack3','쉐도우 윙',30],['가루다몬',1,'attack1','파이어 허리케인',20],
  ['코로몬',0,'attack2','물방울',4],['드라코몬',1,'attack4','테일 스매시',10],
 ]){
  const logs=[];
  const sandbox=vm.createContext({window:{},performance:{now:()=>0},battleBackdrop:{spriteScale:()=>1},spriteOf:()=>({}),drawArena(){},finishBattle(){},battleLog:t=>logs.push(t)});
  for(const file of ['core.js','assets/sprites.js','assets/animations.js','animation.js'])vm.runInContext(fs.readFileSync('web/'+file,'utf8'),sandbox);
  vm.runInContext(`const animations=window.createAnimationPlayer(window.DIGIMON_ANIMATIONS);
   const SPRITE_BY_NAME=Object.fromEntries(window.SPRITES.map(s=>[s.name,s.id]));
   const skill=ChampCore.battleSkills('${speciesId}')[${slot}];
   const C={getSpecies:ChampCore.getSpecies,reactionPlan:ChampCore.reactionPlan,stepBattle:()=>[{type:'hit',from:0,to:1,damage:12,special:true,skill}]};
   let battle={done:false,acc:0.1,state:{over:false,units:[{id:0,name:'${speciesId}',speciesId:'${speciesId}',x:0,y:0},{id:1,name:'토이아구몬',speciesId:'토이아구몬',x:50,y:0}]},actions:new Map(),motion:new Map(),flashes:[],effects:{tick(){},add(){}}};
   globalThis.current=battle;
  `+source.slice(start,end),sandbox);
  sandbox.battleTick(0.01);
  assert.equal(sandbox.current.actions.get(0).state,animation);
  assert.ok(sandbox.current.flashes.some(f=>f.id===0&&f.text===name&&f.skill));
  assert.deepEqual(logs,[`${speciesId} · ${name} → 토이아구몬 (12 · TP ${cost})`]);
 }
});


test('피해0은 원본 막음 동작34(반응 13: 밀린 뒤 30프레임), 치료/강화는35, 부활은33을 종별 원본 길이로 재생한다',()=>{
 const source=fs.readFileSync('web/game.js','utf8'),a=source.indexOf('  function battleTick('),b=source.indexOf('  function battleLog(',a);
 for(const [events,actor,state] of [
  [[{type:'revive',id:0,amount:25}],0,'shout'],
  [[{type:'hit',from:0,to:1,damage:0}],1,'seq_34'],
  [[{type:'heal',from:0,to:1,amount:300,support:{id:1,name:'치료α'}}],0,'shoutFrame2'],
  [[{type:'support',from:0,targets:[0],skill:{id:9,name:'공격업'}}],0,'shoutFrame2'],
  [[{type:'hit',from:1,to:0,damage:10},{type:'support',from:0,targets:[0],skill:{id:28,name:'부활α'}}],0,'shout'],
 ]){
  const c=vm.createContext({window:{},events,performance:{now:()=>0},battleBackdrop:{spriteScale:()=>1},spriteOf:()=>({}),drawArena(){},finishBattle(){},battleLog(){}});
  for(const f of ['core.js','assets/sprites.js','assets/animations.js','animation.js'])vm.runInContext(fs.readFileSync('web/'+f,'utf8'),c);
  vm.runInContext(`const animations=window.createAnimationPlayer(window.DIGIMON_ANIMATIONS),SPRITE_BY_NAME=Object.fromEntries(window.SPRITES.map(s=>[s.name,s.id]));
   const C={getSpecies:ChampCore.getSpecies,reactionPlan:ChampCore.reactionPlan,stepBattle:()=>events};
   const battle={done:false,acc:.1,state:{over:false,units:[{id:0,speciesId:'아구몬',alive:true,x:0,y:0},{id:1,speciesId:'토이아구몬',alive:true,x:50,y:0}]},actions:new Map(),motion:new Map(),flashes:[],effects:{tick(){},add(){}}};globalThis.b=battle;`+source.slice(a,b),c);
  c.battleTick(.001);const action=c.b.actions.get(actor);
  assert.equal(action.state,state);assert.equal(action.duration,state==='seq_34'?32/60:player.duration(actor===0?'m201_agumon':ctx.window.SPRITES.find(s=>s.name==='토이아구몬').id,state));
 }
});

test('교차 공격은 명중 전 준비 자세를 표시하고 명중 즉시 막기·피격으로 전환한다',()=>{
 const source=fs.readFileSync('web/game.js','utf8'),logs=[];
 const c=vm.createContext({window:{},Image:function(){},battleLog:line=>logs.push(line),drawArena(){},finishBattle(){}});
 for(const f of ['assets/battle/effects.js','battle-effects.js'])vm.runInContext(fs.readFileSync('web/'+f,'utf8'),c);
 vm.runInContext(`
  const units=[{id:0,name:'A',speciesId:'a',x:70,y:80},{id:1,name:'B',speciesId:'b',x:110,y:80}];
  const events=[{type:'hit',from:0,to:1,damage:0},{type:'hit',from:1,to:0,damage:12}];
  const C={getSpecies:id=>({id}),reactionPlan:(t,h)=>Array.from({length:Math.round(animations.duration()*60)},()=>({seq:t===13?34:h,h:0,shake:0,move:0})),stepBattle:()=>events.splice(0)};
  const SPRITE_BY_NAME={},animations={duration:()=>.5,windup:()=>.2},battleBackdrop={spriteScale:()=>1},spriteOf=()=>({});
  const battle={acc:0,state:{units,over:false},motion:new Map(),actions:new Map(),flashes:[],effects:window.createBattleEffects()};
  globalThis.b=battle;
 `+source.slice(source.indexOf('  function battleTick('),source.indexOf('  function battleLog(')),c);
 c.battleTick(.1);
 assert.equal(c.b.actions.get(0).state,'attack4');assert.equal(c.b.actions.get(1).state,'attack4');
 // 일반 공격 준비 자세 .2초는 0.4초 목표로 1.8배까지 늘린다(형규 지정 2026-12-04) → 명중은 .36초
 c.battleTick(.35);assert.equal(logs.length,0);
 assert.equal(c.b.actions.get(1).state,'attack4');
 c.battleTick(.02);assert.equal(logs.length,2);
 assert.equal(c.b.actions.get(1).state,'seq_34');
 assert.ok(['seq_5','seq_6'].includes(c.b.actions.get(0).state));
 assert.equal(c.b.actions.get(1).left,.5);
 c.battleTick(.51);assert.equal(c.b.actions.size,0);
 // 지연이 없는 공격도 같은 틱의 이후 공격 이벤트가 막기를 덮지 않는다.
 c.b.effects.add=()=>undefined;
 vm.runInContext("events.push({type:'hit',from:0,to:1,damage:0},{type:'hit',from:1,to:0,damage:12})",c);
 c.battleTick(.1);
 assert.equal(c.b.actions.get(1).state,'seq_34');
 assert.ok(['seq_5','seq_6'].includes(c.b.actions.get(0).state));
});

test('실제 경기장은 상태이상 지속·해제·KO·정지에서 올바른 원본 자세를 그린다',()=>{
 const source=fs.readFileSync('web/game.js','utf8'),frames=[],drawXs=[],labels=[],els={};
 const paint={save(){},restore(){},translate(){},scale(){},beginPath(){},ellipse(){},fill(){},fillRect(){},fillText(text){labels.push(text);},strokeText(){}};
 els['#arena']={width:416,height:272,getContext:()=>paint};
 const c=vm.createContext({window:{},performance:{now:()=>0},body:(...args)=>{frames.push(args[6]);drawXs.push(args[3]);},$:sel=>els[sel]??(els[sel]={}),esc:String,clamp:n=>Math.max(0,Math.min(100,n))});
 for(const f of ['core.js','assets/sprites.js','assets/animations.js','animation.js'])vm.runInContext(fs.readFileSync('web/'+f,'utf8'),c);
 vm.runInContext(`const C=ChampCore,animations=window.createAnimationPlayer(window.DIGIMON_ANIMATIONS),SPRITE_BY_NAME=Object.fromEntries(window.SPRITES.map(s=>[s.name,s.id]));
 const battleBackdrop={draw:()=>true,viewport:{x:0,y:0,scale:1},spriteScale:()=>1},spriteOf=()=>({body:24});
 const d=C.newDigimon(1,'아구몬',()=>.5);let battle={state:C.createBattle([C.entrantOf(d,'일반')],[C.entrantOf({...d,uid:2},'일반')]),map:{name:'검사'},motion:new Map(),actions:new Map(),effects:{draw(){}},flashes:[],done:false};battle.state.t=1;
 battle.state.units.forEach(u=>battle.motion.set(u.id,{dx:0,dy:0}));globalThis.b=battle;`,c);
 vm.runInContext(source.slice(source.indexOf('  function drawArena('),source.indexOf('  // ---------- 그리기 (캔버스) ----------')),c);
 const u=c.b.state.units[0],id='m201_agumon';
 // 소환 뒤 첫 전투 틱 전에는 상대를 보고 서 있는다 (원본 배우 상태 0 = 대기 동작 0번, 예전에는 제자리에서 걸었다)
 {const kept=c.b.motion;c.b.motion=new Map();frames.length=0;for(let i=0;i<3;i++)c.drawArena(.1);
  assert.deepEqual(frames.filter((_,i)=>i%2===0),[0,.1,.2].map(t=>player.sample(id,'idle',t)));c.b.motion=kept;}
 for(const [status,state] of [[8,'sleep2'],[9,'sleep'],[10,'eyesClosed'],[12,'sleep2']]){
  u.status={id:status,until:10};c.b.actions.set(0,{state:'attack4',duration:1,left:1});
  frames.length=0;c.drawArena(.1);assert.equal(frames[0],player.sample(id,state,0));
  c.drawArena(0);assert.equal(frames[2],frames[0]);
  c.b.actions.clear();u.status.until=1;frames.length=0;c.drawArena(.1);assert.equal(frames[0],player.sample(id,'idle',0));
 }
 // 원본: 쓰러진 디지몬은 누운 동작 15번(배우 상태 0x12)
 u.status={id:9,until:10};u.alive=false;frames.length=0;c.drawArena(.1);assert.equal(frames[0],player.sample(id,'sleep2',0));
 u.alive=true;u.status=undefined;c.b.motion.set(0,{dx:2,dy:0});frames.length=0;c.drawArena(.1);assert.equal(frames[0],player.sample(id,'walk',0));
 // 기상 대기(원본 배우 상태 19): 글 대신 190·230·270프레임에 몸을 일으키는 동작 32, 사이에는 누운 동작 15
 u.alive=false;u.hp=0;u.riseAt=6.17;
 c.b.effects.visualUnit=actor=>actor.id===u.id?{...actor,alive:true,hp:10,riseAt:undefined}:actor;
 c.drawArena(.1);assert.doesNotMatch(els['#battle-hp'].innerHTML,/기상 판정/);
 delete c.b.effects.visualUnit;
 labels.length=0;c.drawArena(.1);
 assert.equal(labels.length,0);assert.match(els['#battle-hp'].innerHTML,/전투 불능/);assert.equal(c.b.riseShot,undefined);
 for(const [f,state] of [[100,'sleep2'],[195,'seq_32'],[220,'sleep2'],[240,'seq_32'],[260,'sleep2'],[300,'seq_32']]){
  c.b.state.t=u.riseAt-(310-f)/60;frames.length=0;c.drawArena(.1);assert.equal(frames[0],player.sample(id,state,0),`${f}프레임`);
 }
 assert.equal(c.b.riseShot.id,u.id);assert.equal(c.b.riseShot.until,u.riseAt+1,'190프레임부터 180프레임 동안 카메라가 잡는다');
 c.b.state.over=true;c.drawArena(.1);
 assert.match(els['#battle-hp'].innerHTML,/전투 불능/);
 assert.doesNotMatch(els['#battle-hp'].innerHTML,/기상 판정/);
 c.b.state.over=false;u.riseAt=undefined;c.drawArena(.1);
 assert.match(els['#battle-hp'].innerHTML,/전투 불능/);
 u.alive=true;u.hp=5;c.drawArena(.1);
 assert.doesNotMatch(els['#battle-hp'].innerHTML,/전투 불능|기상 판정/);

 u.status={id:9,until:10};
 c.b.actions.set(0,{kind:'hit',state:'hurt',duration:1,left:1});
 frames.length=0;c.drawArena(0);
 assert.equal(frames[0],player.sample(id,'hurt',0));
 c.b.actions.set(0,{kind:'hit',state:'guard2',duration:1,left:1});
 frames.length=0;c.drawArena(0);
 assert.equal(frames[0],player.sample(id,'guard2',0));
 c.b.actions.clear();
 frames.length=0;c.drawArena(.1);
 assert.equal(frames[0],player.sample(id,'sleep',0));
 c.b.motion.set(0,{dx:10,dy:0});
 for(const [age,x] of [[0,u.x-10],[.03,u.x-7],[.07,u.x-3],[.1,u.x]]){
  c.b.motionAge=age;drawXs.length=0;c.drawArena(0);
  assert.ok(Math.abs(drawXs[0]-x)<1e-8);
 }

});

test('공격 대상 바라보기는 정지·일시정지에서도 유지되고 다음 이동 때만 방향을 바꾼다',()=>{
 const c=vm.createContext({window:{}});for(const f of ['web/assets/animations.js','web/animation.js'])vm.runInContext(fs.readFileSync(f,'utf8'),c);
 const p=c.window.createAnimationPlayer(c.window.DIGIMON_ANIMATIONS),actor={},id=Object.keys(c.window.DIGIMON_ANIMATIONS.sprites)[0];
 p.movement(actor,id,-1,0,.1);assert.equal(p.face(actor,id,100),true);
 assert.equal(p.movement(actor,id,0,0,.1).flip,true);assert.equal(p.movement(actor,id,-1,0,0).flip,true);
 assert.equal(p.movement(actor,id,-1,0,.1).flip,false);assert.equal(p.face(actor,id,-100),false);
});

test('아구몬은 원본 준비15프레임이 지난 순간 입을 벌린12번 셀로 전환하고 빔 동안 유지한다',()=>{
 const id='m201_agumon',wait=player.windup(id,'attack1');assert.equal(wait,15/60);
 assert.equal(player.sample(id,'attack1',wait-.001),11);assert.equal(player.sample(id,'attack1',wait),12);assert.equal(player.sample(id,'attack1',4),12);
});
test('전체 종의 스킬 준비 시간은 그림이 바뀔 때까지이며 복합 공격 순서를 보존한다',()=>{
 for(const [id,bank] of Object.entries(data.sprites)){
  if(id.endsWith('_digitama'))continue;
  for(const [n,state] of [[7,'attack1'],[8,'attack2'],[9,'attack3'],[10,'attack4']]){
   const seq=data.banks[bank][n],wait=player.windup(id,state);
   const active=seq.frames.findIndex(([cell])=>cell!==seq.frames[0][0]);
   assert.equal(wait,active<0?0:seq.frames.slice(0,active).reduce((ticks,[,hold])=>ticks+hold,0)/60);
   if(active>=0)assert.equal(player.sample(id,state,wait+1e-6),seq.frames[active][0]);
  }
 }
 const id='m205_gaomon',q=data.banks[data.sprites[id]][9];assert.ok(q.frames.length>2);
 let t=0;for(const [cell,ticks] of q.frames){assert.equal(player.sample(id,'attack3',t+1e-6),cell);t+=ticks/60;}
});

test('복합 빔은 발사 프레임을 연장하고 기술이 끝나기 전 복귀 자세로 넘어가지 않는다',()=>{
 const id=Object.keys(data.sprites).find(x=>x.includes('victorygreymon')),q=data.banks[data.sprites[id]][9];assert.equal(q.frames.length,3);
 const activeEnd=(q.frames[0][1]+q.frames[1][1])/60,holdUntil=activeEnd+.5;
 assert.equal(player.sampleCast(id,'attack3',holdUntil-.001,holdUntil),q.frames[1][0]);
 assert.equal(player.sampleCast(id,'attack3',holdUntil+.001,holdUntil),q.frames[2][0]);
 assert.equal(player.castDuration(id,'attack3',holdUntil),player.duration(id,'attack3')+.5);
});


test('공격 결과는 명중 때 한 번 기록하고 상태 피해로 인한 쓰러짐도 빠뜨리지 않는다',()=>{
 const source=fs.readFileSync('web/game.js','utf8');
 const logs=[],routineFlags=[],sounds=[];
 const c=vm.createContext({ChampSound:{play:name=>sounds.push(name)},battleLog:(text,routine=false)=>{logs.push(text);routineFlags.push(routine);},drawArena(){},finishBattle(){}});
 vm.runInContext(`
  const units=[
   {id:0,name:'공격자',speciesId:'a',x:0,y:0},
   {id:1,name:'대상',speciesId:'b',x:10,y:0},
   {id:2,name:'동료',speciesId:'c',x:15,y:0},
  ];
  const delayed={type:'hit',from:0,to:1,damage:12,special:true,skill:{name:'필살기 A',tpCost:4}};
  const C={getSpecies:id=>({id}),reactionPlan:(t,h)=>Array.from({length:Math.round(animations.duration()*60)},()=>({seq:t===13?34:h,h:0,shake:0,move:0})),stepBattle:()=>[
   {type:'hit',from:0,to:2,damage:3},
   {type:'hit',from:2,to:0,damage:0},
   {type:'hit',from:0,to:2,damage:6,critical:true},
   delayed,{type:'status',id:1,status:'수면'},{type:'ko',id:1},
   {type:'statusDamage',id:2,status:'독',damage:2},{type:'ko',id:2},
  ]};
  const SPRITE_BY_NAME={},animations={duration:()=>1},battleBackdrop={spriteScale:()=>1},spriteOf=()=>({});
  const effects={busy:false,add(e){if(e===delayed){this.busy=true;return {lead:1};}},tick(){},drain(){if(!this.busy)return [];this.busy=false;return [delayed];}};
  const battle={acc:0,state:{units,over:false},motion:new Map(),actions:new Map(),flashes:[],effects};
  globalThis.current=battle;
 `+source.slice(source.indexOf('  function battleTick('),source.indexOf('  function battleLog(')),c);
 c.battleTick(.1);
 assert.deepEqual(logs,[
  '공격자 · 일반 공격 → 동료 (3)',
  '동료 · 일반 공격 → 공격자 (막음 · 피해 0)',
  '공격자 · 일반 공격 → 동료 (크리티컬 · 6)',
  '동료: 독 피해 2','동료 쓰러짐!',
 ]);
 assert.equal(c.current.flashes.some(f=>f.text==='수면'),false);
 assert.deepEqual(sounds,['hit','guard','critical','skillReady','cast','ko']); // 필살기 시작음·KO음은 원작 034_2·066_5 (2027-01-02)
 c.battleTick(.02);
 assert.deepEqual(logs.slice(5),['공격자 · 필살기 A → 대상 (12 · TP 4)','대상: 수면 상태','대상 쓰러짐!']);
 assert.equal(c.current.flashes.find(f=>f.text==='수면').until,c.current.visualTime+900);
 c.battleTick(.02);
 assert.equal(logs.length,8);
 assert.deepEqual(sounds,['hit','guard','critical','skillReady','cast','ko','hit','ko']);
 assert.deepEqual(routineFlags,[true,true,false,true,false,false,false,false]);
});

test('짧은 필살기는 준비와 발사를 함께 늦추고 컷인은 피격과 별개로 원래 공격 자세를 재생한다',()=>{
 const source=fs.readFileSync('web/game.js','utf8');
 const c=vm.createContext({window:{},drawArena(){},finishBattle(){},battleLog(){}});
 for(const file of ['assets/battle/presentation.js','battle-presentation.js'])vm.runInContext(fs.readFileSync('web/'+file,'utf8'),c);
 vm.runInContext(`
 const hero={id:0,speciesId:'a',hp:100,x:80,y:80},foe={id:1,speciesId:'b',hp:100,x:120,y:80};
 const cast={type:'hit',from:0,to:1,damage:10,special:true,skill:{record:61,name:'헤비 버너',animation:'attack1'}};
 const hit={type:'hit',from:1,to:0,damage:10,special:false};
 const events=[cast,hit],windups=[];
 const C={getSpecies:id=>({id}),reactionPlan:(t,h)=>Array.from({length:Math.round(animations.duration()*60)},()=>({seq:t===13?34:h,h:0,shake:0,move:0})),stepBattle:()=>events.splice(0)};
 const SPRITE_BY_NAME={},spriteOf=()=>null,battleBackdrop={spriteScale:()=>1};
 const animations={duration:()=>.2,windup:()=>.04};
 const battle={acc:0,state:{units:[hero,foe]},motion:new Map(),actions:new Map(),flashes:[],
  effects:{add(e,units,before,scale,windup){windups.push(windup);if(e===cast)return {lead:windup,hold:windup+.1};},tick(){}},
  presentation:window.createBattlePresentation()};
 globalThis.result={battle,windups};
 `+source.slice(source.indexOf('  function battleTick('),source.indexOf('  function battleLog(')),c);
 c.battleTick(.1);
 const {battle,windups}=c.result, focus=battle.presentation.snapshot();
 assert.equal(battle.actions.get(0).kind,'hit');
 assert.equal(focus.action.state,'attack1');
 assert.ok(focus.action.duration>=.68);
 assert.ok(Math.abs(windups[0]-.16)<1e-9);
 assert.ok(Math.abs(windups[1]-.04*1.8)<1e-9); // 일반 공격 준비 자세는 최대 1.8배까지 늘려 보여 준다
 c.battleTick(focus.transition+.1);
 assert.ok(Math.abs(focus.action.left-(focus.action.duration-.1*battle.presentation.slow))<1e-9); // 유지 구간은 느리게 재생
 assert.equal(battle.actions.get(0).left,.2);
});

test('긴 기본 공격은 실제 타격 셀이 시작될 때까지 엔진 HP와 피격 자세를 유지한다',()=>{
 const source=fs.readFileSync('web/game.js','utf8');
 const c=vm.createContext({window:{},Image:function(){},drawArena(){},finishBattle(){},battleLog(){}});
 for(const file of ['core.js','assets/sprites.js','assets/animations.js','animation.js','assets/battle/effects.js','battle-effects.js'])
  vm.runInContext(fs.readFileSync('web/'+file,'utf8'),c);
 vm.runInContext(`
  const C=ChampCore, animations=window.createAnimationPlayer(window.DIGIMON_ANIMATIONS);
  const SPRITE_BY_NAME=Object.fromEntries(window.SPRITES.map(s=>[s.name,s.id]));
  const active=C.newDigimon(1,'캔들몬',()=>.5), other=C.newDigimon(2,'아구몬',()=>.5);
  active.stats.atk=2500;other.stats.hp=1000;
  const state=C.createBattle([C.entrantOf(active)],[C.entrantOf(other)]);
  state.units[0].x=state.units[1].x-20;state.units[0].intent={kind:'basic'};state.units[1].cd=100;
  const battleBackdrop={spriteScale:()=>1},spriteOf=()=>null;
  const battle={acc:0,state,motion:new Map(),actions:new Map(),flashes:[],effects:window.createBattleEffects()};
  globalThis.b=battle;globalThis.windup=animations.windup(SPRITE_BY_NAME.캔들몬,'attack4');
 `+source.slice(source.indexOf('  function battleTick('),source.indexOf('  function battleLog(')),c);
 assert.ok(c.windup>.25);
 c.battleTick(.1);assert.equal(c.b.state.units[1].hp,1000);
 c.battleTick(c.windup-.001);
 assert.equal(c.b.state.units[1].hp,1000);
 assert.equal(c.b.actions.has(1),false);
 c.battleTick(.002);
 assert.ok(c.b.state.units[1].hp<1000);
 assert.equal(c.b.actions.get(1).kind,'hit');
});

test('훈련 시작 셀과 이동 여부는 모든 종과 시설에서 첫 구간의 일반 재생 결과와 일치한다',()=>{
  for (const id of Object.keys(data.sprites)) {
    for (const key of [...Object.keys(data.trainingActions), 'cm99']) {
      const no = Number(key.slice(2));
      for (const running of [false, true]) {
        const first = player.trainingClip(id,no,0,running);
        const next = player.trainingClip(id,no,1e-6,running);
        assert.equal(first.frame,next.frame);
        assert.equal(first.moving,next.moving);
        assert.equal(first.done,undefined);
      }
    }
  }
});

test('고산과 미니 고산은 31프레임 대기와 19프레임 도약을 세 번 반복한다',()=>{
 const id='m201_agumon',action=51/60,cycle=action+.28;
 for(const facility of [10,37]){
  for(let i=0;i<3;i++){
   const sample=t=>player.trainingClip(id,facility,i*cycle+t,false);
   assert.equal(sample(.5).hop.height,0);
   assert.ok(Math.abs(sample(32/60).hop.height-9)<1e-7);
   assert.ok(Math.abs(sample(40/60).hop.height-45)<1e-7);
   assert.ok(Math.abs(sample(50/60).hop.distance-38)<1e-7);
   assert.ok(sample(50/60).hop.height<1e-7);
   assert.equal(sample(.73).hop.cycle,i);
   assert.equal(sample(.73).frame,player.sample(id,'seq_0',0));
  }
  assert.equal(player.trainingClip(id,facility,2*cycle+action,false).done,true);
  assert.equal(player.trainingClip(id,facility,action+.1,true).moving,true);
 }
});

test('훈련 점프는 케이지 바닥 좌표에서 벽을 멈추고 원본 효과음은 매 도약에 한 번만 호출한다',()=>{
 const calls=[],source=fs.readFileSync('web/game.js','utf8');
 const c=vm.createContext({window:{},ChampSound:{play:key=>calls.push(key)},
  board:{terrainAt:p=>p.x>6?1:0,standable:()=>true,movePet:(p,to)=>{Object.assign(p,to);return true;}}});
 for(const file of ['sound-cues.js','assets/audio/manifest.js'])vm.runInContext(fs.readFileSync('web/'+file,'utf8'),c);
 assert.equal(c.window.ORIGINAL_SOUND_CUES.effects.hop,'TRAINING_SE_036_2');
 const a=source.indexOf('  function applyTrainingHop('),b=source.indexOf('  function drawFarm(',a);
 vm.runInContext(source.slice(a,b),c);
 const pet={x:0,y:10,direction:1,cageId:'cm10',training:{}};
 c.applyTrainingHop(pet,{cycle:0,distance:0,height:0});
 c.applyTrainingHop(pet,{cycle:0,distance:12,height:20});
 assert.equal(pet.x,6);assert.equal(pet.y,10);
 c.applyTrainingHop(pet,{cycle:0,distance:38,height:0});
 assert.equal(pet.x,6);
 pet.direction=-1;
 c.applyTrainingHop(pet,{cycle:1,distance:2,height:9});
 assert.equal(pet.x,4);assert.deepEqual(calls,['hop','hop']);
});

test('맞은 쪽 반응은 엔진의 원본 반응 계획을 재생한다: 막음34, 감전26은 그 종 26번 길이까지, 보통은 5·6번',()=>{
 const source=fs.readFileSync('web/game.js','utf8'),a=source.indexOf('  function battleTick('),b=source.indexOf('  function battleLog(',a);
 for(const [reaction,damage,first,last] of [[13,0,34,34],[7,10,26,26],[3,10,37,15],[9,10,6,15],[0,10,null,null]]){
  const events=[{type:'hit',from:0,to:1,damage,reaction}];
  const c=vm.createContext({window:{},events,performance:{now:()=>0},battleBackdrop:{spriteScale:()=>1},spriteOf:()=>({}),drawArena(){},finishBattle(){},battleLog(){}});
  for(const f of ['core.js','assets/sprites.js','assets/animations.js','animation.js'])vm.runInContext(fs.readFileSync('web/'+f,'utf8'),c);
  vm.runInContext(`const animations=window.createAnimationPlayer(window.DIGIMON_ANIMATIONS),SPRITE_BY_NAME=Object.fromEntries(window.SPRITES.map(s=>[s.name,s.id]));
   const C={getSpecies:ChampCore.getSpecies,reactionPlan:ChampCore.reactionPlan,stepBattle:()=>events};
   const battle={done:false,acc:.1,state:{over:false,units:[{id:0,speciesId:'아구몬',alive:true,x:0,y:0},{id:1,speciesId:'토이아구몬',alive:true,x:50,y:0}]},actions:new Map(),motion:new Map(),flashes:[],effects:{tick(){},add(){}}};globalThis.b=battle;`+source.slice(a,b),c);
  c.battleTick(.001);const action=c.b.actions.get(1);
  assert.equal(action.duration,action.plan.length/60);
  if(first===null){assert.ok([5,6].includes(action.plan[0].seq));continue;}
  assert.equal(action.plan[0].seq,first,String(reaction));assert.equal(action.plan.at(-1).seq,last,String(reaction));
  if(reaction===7){const id=c.window.SPRITES.find(s=>s.name==='토이아구몬').id;/* 끝난 프레임 뒤 바닥 한 프레임 */assert.equal(action.plan.length,Math.round(player.duration(id,'seq_26')*60)+1);}
 }
});

test('배틀 1.5배속 옵션은 배틀 진행 시간 전체를 1.5배로 흐르게 한다',()=>{
 const source=fs.readFileSync('web/game.js','utf8'),a=source.indexOf('  function battleTick('),b=source.indexOf('  function battleLog(',a);
 const ticks=[];
 for(const speed of [1,1.5]){
  const c=vm.createContext({window:{},performance:{now:()=>0},drawArena(){},finishBattle(){},battleLog(){}});
  c.ChampBattleSpeed=speed;
  vm.runInContext(`const C={BATTLE_STEP_SECONDS:.1,stepBattle:s=>{s.t+=.1;return [];}};const animations={duration:()=>.5};
   const battle={done:false,acc:0,state:{over:false,t:0,units:[]},actions:new Map(),motion:new Map(),flashes:[],effects:{tick(){},add(){}}};globalThis.b=battle;`+source.slice(a,b),c);
  for(let i=0;i<20;i++)c.battleTick(.05);
  ticks.push(Math.round(c.b.state.t*10)/10);
 }
 assert.deepEqual(ticks,[1,1.5]);
 assert.match(source,/id="battle-speed"[^>]*>1\.5배속</);
});

test('훈련 길이를 재사용해도 종마다 다른 동작·시설별 고정 시간·휴식과 반복 시작점이 섞이지 않는다',()=>{
 const loop=(n)=>({frames:[[3,2],[4,n]],loop:true,start:1});
 const p=ctx.window.createAnimationPlayer({
   tickRate:10,states:{seq_3:0,idle:1,run:0},sprites:{a:0,b:1,c:0},banks:[[loop(2),loop(1)],[loop(8),loop(1)]],
   trainingActions:{cm01:[[3]],cm02:[[3,12]]}
 });
 assert.equal(p.trainingClip('a',1,.41,false).recovery,true);
 assert.equal(p.trainingClip('b',1,.41,false).moving,true);
 assert.equal(p.trainingClip('a',2,.41,false).moving,true);
 assert.equal(p.trainingClip('c',1,.71,true).recovery,true);
 assert.equal(p.trainingClip('a',1,.71,false).frame,3);
 assert.equal(p.trainingClip('a',1,1.76,false).done,true);
 assert.equal(p.trainingClip('a',1,1.76,true).done,undefined);
 assert.equal(p.sample('c','seq_3',.41),4);
 assert.equal(p.duration('b','seq_3'),1);
});
