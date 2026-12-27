const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
// 실제 화면 입력·먹이 이동 코드와 배포 엔진을 연결한다.
function setup() {
  const target = () => ({ handlers: {}, addEventListener(t,f) { (this.handlers[t]??=[]).push(f); }, fire(t,e={}) { for(const f of this.handlers[t]??[]) f(e); } });
  const tray=target(), window=target(), document=Object.assign(target(),{hidden:false});
  const canvas=Object.assign(target(),{setPointerCapture(){},getBoundingClientRect:()=>({left:0,right:960,top:0,bottom:560,width:960,height:560})});
  const modal={open:false},board={attachFloorItem:x=>x,canMove:()=>true,movePet(p,to){Object.assign(p,to);return true;},editing:false,cam:{x:0,y:0},roam:{x0:60,x1:1900,y0:120,y1:1150},toWorld(e){return {x:e.clientX+this.cam.x,y:e.clientY+this.cam.y};}},mail={};
  const ctx=vm.createContext({window,document,canvas,board,FARM_SCALE:2.75,CARE_SCALE:2.75,titleOpen:false,battle:null,hunt:null,mailOpen:false,dayEnding:false,
    $:id=>({'#tray':tray,'#modal':modal,'#mail':mail})[id],renderTray(){},persist(){},nextMail(){},toast(){},render(){},log(){},syncTeam(){},nameOf:()=> '깜몬',logEvent(){},digi(uid){return ctx.save.digimon.find(d=>d.uid===uid);},performance:{now:()=>0},effect:null});
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../web/core.js'),'utf8'),ctx);
  for (const file of ['assets/sprites.js', 'assets/animations.js', 'animation.js']) vm.runInContext(fs.readFileSync(path.join(__dirname,'../web',file),'utf8'),ctx);
  vm.runInContext('const meta=new Map(window.SPRITES.map(m=>[m.id,m])); const animations=window.createAnimationPlayer(window.DIGIMON_ANIMATIONS); const SPRITE_BY_NAME=Object.fromEntries(window.SPRITES.map(s=>[s.name,s.id]));',ctx);
  vm.runInContext(`globalThis.C=ChampCore; globalThis.save=C.freshSave(0); save.meat=2; save.digimon=[C.newDigimon(1,'깜몬')];save.digimon[0].hunger=0;
    globalThis.view={foods:[],poops:[],team:[{uid:1,x:200,y:300,cageId:'cage',cage:'field'}],selected:0};
    let selectedItem=null; const ITEMS=[{kind:'meat',count:()=>C.availableFood(save,view.foods,'meat')},{kind:'pill',count:()=>C.availableFood(save,view.foods,'pill')}];
    function petAt(){return {p:view.team[0],d:save.digimon[0]};} function apply(r){if(r.ok)save=r.save;return r.ok;}`,ctx);
  const source=fs.readFileSync(path.join(__dirname,'../web/game.js'),'utf8');
  const a=source.indexOf('  function dropItem('),b=source.indexOf('  // 머리 위 상태',a);
  assert.ok(a>0&&b>a);
  const sa=source.indexOf('  function foodUnderPoop('),sb=source.indexOf('  function drawSweeps(',sa);
  vm.runInContext('const sweeps=[],SWEEP_FRAME=0.3,SWEEP_HIT=20/60,SWEEP_END=41/60,SPARKLE_FRAME=0.15;'+source.slice(sa,sb),ctx);
  vm.runInContext(source.slice(a,b)+'\ninitFarmInput();globalThis.api={seekFood,feeding};',ctx);
  const event=(patch={})=>({pointerId:1,button:0,isPrimary:true,clientX:200,clientY:300,preventDefault(){},stopImmediatePropagation(){this.stopped=true;},...patch});
  const choose=kind=>tray.fire('click',{target:{closest:()=>({dataset:{item:kind}})}});
  const tap=()=>{canvas.fire('pointerdown',event());const up=event();canvas.fire('pointerup',up);return up;};
  return {ctx,canvas,window,document,board,event,choose,tap,...ctx.api};
}
test('디지몬 위 터치도 직접 급여하지 않고 바닥에 놓으며 재고 이상 배치하지 않는다',()=>{
  const s=setup();s.choose('meat');assert.equal(s.tap().stopped,true);
  assert.equal(s.ctx.save.digimon[0].hunger,0);assert.equal(s.ctx.view.foods.length,1);assert.equal(s.ctx.save.meat,2);
  s.tap();s.tap();assert.equal(s.ctx.view.foods.length,2);
});
test('케이지 안에서 걸어와 한 입씩 먹고 배가 차면 남은 고기를 보존한다',()=>{
  const s=setup();s.choose('meat');s.tap();const p=s.ctx.view.team[0],d=s.ctx.save.digimon[0];p.x=100;
  s.seekFood(p,d,1);assert.equal(p.cageId,'cage');assert.ok(p.x>100);
  s.seekFood(p,d,10);assert.ok(p.x<200);assert.equal(p.direction,1);
  assert.equal(s.ctx.view.foods.length,1);assert.equal(s.ctx.save.meat,2);
  s.seekFood(p,d,0); // 일시정지에서는 씹기 시간도 흐르지 않는다.
  assert.equal(s.ctx.save.meat,2);
  s.seekFood(p,d,10);
  // 원본: 유년기는 한 입에 고기 1(16 중), 4입마다 배 한 칸(깜몬 용량 6 → 포만감 100/6)
  // 먹이로 걷는 속도 2.5배(형규 지정 2026-12-27)라 같은 시간에 일찍 도착해 두 입을 먹는다
  assert.equal(s.ctx.view.foods[0].remaining,100-2*100/16);assert.equal(s.ctx.save.meat,2);
  assert.equal(s.ctx.save.digimon[0].hunger,0);assert.equal(s.ctx.save.digimon[0].mealCarry,2);
  s.ctx.save.digimon[0].hunger=100-100/6;
  for(let i=0;i<3;i++) s.seekFood(p,s.ctx.save.digimon[0],10);
  assert.equal(s.ctx.save.digimon[0].hunger,100);assert.equal(s.ctx.view.foods[0].remaining,75);
  assert.equal(s.seekFood(p,s.ctx.save.digimon[0],1),false);
});
test('먹다가 잠들면 예약을 풀고 깰 때까지 음식과 위치를 보존한다',()=>{
  const s=setup();s.choose('meat');s.tap();
  const p=s.ctx.view.team[0],d=s.ctx.save.digimon[0];p.cageId=null;
  s.seekFood(p,d,10);const startX=p.x; // 옆에 도착하여 씹기 시작
  d.restCycle={species:d.speciesId,awakeLeft:0,sleepLeft:30};
  s.seekFood(p,d,10);
  assert.equal(s.ctx.view.foods[0].remaining,undefined);
  assert.equal(s.ctx.save.meat,2);assert.equal(d.hunger,0);assert.equal(p.x,startX);
  d.restCycle.sleepLeft=0;
  s.seekFood(p,d,10); // 새 씹기 예약만 생긴다
  assert.equal(d.hunger,0);
  s.seekFood(p,d,10);
  assert.equal(s.ctx.save.digimon[0].mealCarry,1);assert.equal(s.ctx.view.foods[0].remaining,100-100/16);
});

test('케이지 이동 후 원래 먹이의 뒤늦은 소비를 막는다',()=>{
  const s=setup();s.choose('meat');s.tap();const p=s.ctx.view.team[0],d=s.ctx.save.digimon[0];p.cageId=null;
  s.seekFood(p,d,10);
  p.cageId='new-cage';s.seekFood(p,d,10);
  assert.equal(s.ctx.save.meat,2);assert.equal(s.ctx.view.foods.length,1);
});
test('약(주사기)은 디지몬 터치로 병을 고치고 먹이를 만들지 않는다',()=>{
  const s=setup();vm.runInContext('Math.random=()=>0',s.ctx);s.ctx.save.medicine=2;s.ctx.save.digimon[0].sick=true;s.choose('shot');s.tap();
  assert.equal(s.ctx.save.digimon[0].sick,false);assert.equal(s.ctx.save.medicine,1);assert.equal(s.ctx.view.foods.length,0);
});
test('알약(프로틴)은 고기처럼 바닥에 놓이고 배가 불러도 먹는다',()=>{
  const s=setup();s.ctx.save.pills=2;s.ctx.save.digimon[0].hunger=100;s.choose('pill');s.tap();
  assert.equal(s.ctx.view.foods.length,1);assert.equal(s.ctx.view.foods[0].kind,'pill');assert.equal(s.ctx.save.pills,2);
  const p=s.ctx.view.team[0];p.x=200;p.y=300;
  s.seekFood(p,s.ctx.save.digimon[0],10);
  for(let i=0;i<4;i++) s.seekFood(p,s.ctx.save.digimon[0],10);
  assert.equal(s.ctx.view.foods.length,0);assert.equal(s.ctx.save.pills,1);assert.equal(s.ctx.save.digimon[0].protein,1);
});
test('카메라 이동 후에는 화면 좌표가 아닌 월드 좌표에 고기를 놓는다',()=>{
  const s=setup();s.board.cam={x:1000,y:500};s.choose('meat');s.tap();
  assert.equal(s.ctx.view.foods[0].x,1200);assert.equal(s.ctx.view.foods[0].y,800);
});
test('타이틀 화면에서는 아이템을 사용하지 않는다',()=>{
  const s=setup();s.ctx.titleOpen=true;s.choose('meat');s.tap();assert.equal(s.ctx.view.foods.length,0);
});
for(const cancel of ['pointercancel','Escape','blur','hidden','outside']) test(cancel+' 취소는 소비와 케이지 클릭을 막는다',()=>{
  const s=setup();s.choose('meat');s.canvas.fire('pointerdown',s.event());
  if(cancel==='pointercancel')s.canvas.fire(cancel,s.event());
  if(cancel==='Escape')s.window.fire('keydown',s.event({key:'Escape'}));
  if(cancel==='blur')s.window.fire('blur');
  if(cancel==='hidden'){s.document.hidden=true;s.document.fire('visibilitychange');}
  const up=s.event(cancel==='outside'?{clientX:-10}:{});s.canvas.fire('pointerup',up);
  assert.equal(up.stopped,true);assert.equal(s.ctx.view.foods.length,0);assert.equal(s.ctx.save.meat,2);
});
test('다른 손가락·중복 이벤트·편집 모드에서는 추가 배치하지 않는다',()=>{
  const s=setup();s.choose('meat');s.canvas.fire('pointerdown',s.event());s.canvas.fire('pointerup',s.event({pointerId:2}));
  assert.equal(s.ctx.view.foods.length,0);s.canvas.fire('pointerup',s.event());s.canvas.fire('pointerup',s.event());
  assert.equal(s.ctx.view.foods.length,1);s.board.editing=true;s.tap();assert.equal(s.ctx.view.foods.length,1);
});

 test('울타리 너머의 먹이는 찾아가지 않으며 재고도 소비하지 않는다',()=>{
 const s=setup();s.choose('meat');s.tap();s.board.canMove=()=>false;
 const p=s.ctx.view.team[0],d=s.ctx.save.digimon[0];p.x=100;
 assert.equal(s.seekFood(p,d,1),false);assert.equal(p.x,100);assert.equal(p.cageId,'cage');assert.equal(s.ctx.save.meat,2);
 });

test('빗자루 클릭·빠른 드래그로 경로의 똥을 한 번씩 모두 청소한다',()=>{
 const s=setup();s.ctx.save.digimon[0].poop=4;
 s.ctx.view.poops=[{uid:1,x:100,y:314},{uid:1,x:100,y:314},{uid:1,x:250,y:314},{uid:1,x:400,y:314}];
 s.choose('broom');s.canvas.fire('pointerdown',s.event({clientX:100}));
 assert.equal(s.ctx.view.poops.filter(p=>p.sweeping).length,2);
 s.canvas.fire('pointermove',s.event({clientX:400}));s.canvas.fire('pointerup',s.event({clientX:400}));
 assert.equal(s.ctx.view.poops.filter(p=>p.sweeping).length,4);
 s.ctx.updateSweeps(1200);assert.equal(s.ctx.view.poops.length,0);assert.equal(s.ctx.save.digimon[0].poop,0);
 s.ctx.updateSweeps(1300);assert.equal(s.ctx.save.digimon[0].poop,0);
});

// 중앙을 거쳐 식사하지 않고 접근 방향에 가까운 옆자리를 사용한다.
// 먹이 하나에 왼쪽 2·오른쪽 2 자리(형규 지정 2026-12-05): 옆자리는 먹이보다 위(뒤 줄) 또는 아래(앞 줄)로 9×CARE_SCALE 비켜 있다
for(const right of [false,true]) test((right?'오른쪽':'왼쪽')+' 옆에서 먹이를 바라보며 먹고 중앙에는 서지 않는다',()=>{
 const s=setup();s.choose('meat');s.tap();const p=s.ctx.view.team[0];p.x=right?300:100;
 s.seekFood(p,s.ctx.save.digimon[0],10);
 assert.equal(Math.abs(p.y-300),9*s.ctx.FARM_SCALE);assert.ok(right?p.x>200:p.x<200);assert.equal(p.direction,right?-1:1);
 s.seekFood(p,s.ctx.save.digimon[0],10);assert.equal(s.ctx.save.digimon[0].mealCarry,1);
});
test('한쪽이 울타리에 막히면 다른 옆자리를 고르고 두 쪽 모두 막히면 먹지 않는다',()=>{
 const s=setup();s.choose('meat');s.tap();const p=s.ctx.view.team[0];
 s.board.canMove=(_,to)=>to.x>=200;s.seekFood(p,s.ctx.save.digimon[0],10);assert.ok(p.x>200);assert.equal(p.direction,-1);
 s.board.canMove=(_,to)=>to.x===200;s.seekFood(p,s.ctx.save.digimon[0],10);
 assert.equal(s.ctx.save.digimon[0].hunger,0);assert.equal(s.ctx.view.foods[0].remaining,undefined);
});
test('식사 중 먹이가 이동하면 새 옆자리로 걸어간 뒤에만 다음 입을 먹는다',()=>{
 const s=setup();s.choose('meat');s.tap();const p=s.ctx.view.team[0];s.seekFood(p,s.ctx.save.digimon[0],10);
 s.ctx.view.foods[0].x+=150;s.seekFood(p,s.ctx.save.digimon[0],10);
 assert.equal(s.ctx.save.digimon[0].hunger,0);assert.ok(p.x<350);
 s.seekFood(p,s.ctx.save.digimon[0],10);assert.equal(s.ctx.save.digimon[0].mealCarry,1);
});

test('빗자루는 겹친 똥을 먼저 치우고 먹이는 다음 청소 동작에서 치운다',()=>{
 const s=setup();Object.assign(s.ctx.save,{meat:2,pills:2,rotten:1});s.ctx.save.digimon[0].poop=1;
 s.ctx.view.foods=[{kind:'meat',x:100,y:320,remaining:30},{kind:'pill',x:250,y:320,remaining:75},{kind:'rotten',x:400,y:320},{kind:'meat',x:700,y:320}];
 s.ctx.view.poops=[{uid:1,x:100,y:314}];
 s.choose('broom');s.canvas.fire('pointerdown',s.event({clientX:100}));s.canvas.fire('pointermove',s.event({clientX:400}));s.canvas.fire('pointerup',s.event({clientX:400}));
 assert.equal(s.ctx.view.foods.filter(f=>f.sweeping).length,2);
 s.ctx.updateSweeps(1200);assert.equal(s.ctx.view.foods.length,2);assert.equal(s.ctx.view.foods[0].x,100);assert.equal(s.ctx.view.poops.length,0);
 assert.equal(s.ctx.save.meat,2);assert.equal(s.ctx.save.pills,1);assert.equal(s.ctx.save.rotten,0);assert.equal(s.ctx.save.digimon[0].poop,0);
 s.canvas.fire('pointerdown',s.event({clientX:100}));s.canvas.fire('pointerup',s.event({clientX:100}));s.ctx.updateSweeps(1300);
 assert.equal(s.ctx.view.foods.length,1);assert.equal(s.ctx.view.foods[0].x,700);assert.equal(s.ctx.save.meat,1);assert.equal(s.ctx.save.pills,1);
});
test('식사 중 청소하면 씹기를 취소하고 청소가 끝날 때까지 재섭취하지 않는다',()=>{
 const s=setup();s.choose('meat');s.tap();const p=s.ctx.view.team[0];s.seekFood(p,s.ctx.save.digimon[0],10);
 s.choose('broom');s.tap();assert.equal(s.seekFood(p,s.ctx.save.digimon[0],10),false);
 assert.equal(s.ctx.save.digimon[0].hunger,0);s.ctx.updateSweeps(1200);
 assert.equal(s.ctx.view.foods.length,0);assert.equal(s.ctx.save.meat,1);assert.equal(s.ctx.save.digimon[0].hunger,0);
});

test('긴 빗자루 드래그 중 똥이 먼저 사라져도 겹친 먹이는 손을 뗄 때까지 보호한다',()=>{
 const s=setup();s.ctx.save.digimon[0].poop=2;
 s.ctx.view.foods=[{kind:'meat',x:200,y:320,remaining:50}];s.ctx.view.poops=[{uid:1,x:200,y:314},{uid:1,x:400,y:314}];
 s.choose('broom');s.canvas.fire('pointerdown',s.event());s.ctx.updateSweeps(1200);
 assert.equal(s.ctx.view.poops.length,1);assert.equal(s.ctx.view.foods[0].sweeping,undefined);
 // 식사로 먹이 객체가 교체되어도 같은 청소 동작에서는 중복 제거하지 않는다.
 s.ctx.view.foods[0]={...s.ctx.view.foods[0],remaining:45};
 s.canvas.fire('pointermove',s.event({clientX:400}));s.canvas.fire('pointermove',s.event());s.canvas.fire('pointerup',s.event());
 s.ctx.updateSweeps(1300);assert.equal(s.ctx.view.poops.length,0);assert.equal(s.ctx.view.foods.length,1);assert.equal(s.ctx.save.meat,2);
 s.tap();s.ctx.updateSweeps(1400);assert.equal(s.ctx.view.foods.length,0);assert.equal(s.ctx.save.meat,1);
});

function sharedTable(s,remaining=100){
 const xs=[100,300,350,120,320];
 s.ctx.save.digimon=xs.map((_,i)=>({...s.ctx.C.newDigimon(i+1,'깜몬'),hunger:0}));
 s.ctx.view.team=xs.map((x,i)=>({uid:i+1,x,y:300,cageId:'cage',cage:'field'}));
 s.ctx.view.foods=[{kind:'meat',x:200,y:300,remaining}];
 return uid=>s.seekFood(s.ctx.view.team[uid-1],s.ctx.save.digimon.find(d=>d.uid===uid),10);
}
test('먹이 둘레 네 자리(왼쪽 2·오른쪽 2)까지 예약하고 서로 마주 보며 실제로 한 입씩 나누어 먹는다',()=>{
 const s=setup(),eat=sharedTable(s);for(const uid of [1,2,3,4])assert.equal(eat(uid),true);
 assert.equal(eat(5),false);assert.equal(s.feeding.size,4);
 // 왼뒤 -3 · 왼앞 -1 · 오른뒤 1 · 오른앞 3: 가까운 자리부터 차고, 뒤 줄은 먹이보다 위·앞 줄은 아래
 assert.deepEqual([1,2,3,4].map(uid=>s.feeding.get(uid).side),[-3,1,3,-1]);
 const t=s.ctx.view.team;
 assert.ok(t[0].x<200&&t[3].x<200&&t[1].x>200&&t[2].x>200);
 assert.ok(t[0].y<300&&t[1].y<300&&t[2].y>300&&t[3].y>300);
 assert.deepEqual([0,1,2,3].map(i=>t[i].direction),[1,-1,-1,1]);
 eat(1);for(const uid of [2,3,4])assert.equal(s.feeding.get(uid).food,s.ctx.view.foods[0]);
 eat(2);eat(3);eat(4);assert.equal(s.ctx.view.foods[0].remaining,100-400/16);
 assert.deepEqual([0,1,2,3].map(i=>s.ctx.save.digimon[i].mealCarry),[1,1,1,1]);assert.equal(s.ctx.save.meat,2);
});
test('마지막 한 조각은 한 번만 소비하고 양쪽 예약을 정리해 중복 재고 차감을 막는다',()=>{
 const s=setup(),eat=sharedTable(s,5);eat(1);eat(2);eat(1);
 assert.equal(s.ctx.view.foods.length,0);assert.equal(s.feeding.size,0);assert.equal(s.ctx.save.meat,1);
 assert.equal(eat(2),false);assert.equal(s.ctx.save.digimon[1].hunger,0);assert.equal(s.ctx.save.meat,1);
});
test('접근 중에도 네 자리만 예약하고 한 마리가 이동/수면으로 떠나면 빈 자리를 다시 사용한다',()=>{
 const s=setup(),eat=sharedTable(s);const p=s.ctx.view.team;
 for(const i of [0,1,2,3])s.seekFood(p[i],s.ctx.save.digimon[i],.01);assert.equal(eat(5),false);
 // 다섯째(먹이 오른쪽)는 오른쪽 자리가 비면 쓴다. 왼쪽 위(대각선 반대편)는 고르지 않는다(원작 0x0210F2FC)
 const freed=s.feeding.get(2).side;assert.equal(freed,1);
 s.ctx.save.digimon[1].restCycle={species:'깜몬',sleepLeft:10};eat(2);assert.equal(s.feeding.has(2),false);
 eat(5);assert.equal(s.feeding.get(5).side,freed);assert.equal(s.feeding.size,4);
});
test('동물원 자동 돌봄: 41프레임마다 먹이를 원하는 디지몬에게 고기를 놓고, 똥에 빗자루를 보낸다 (원본 0x0211165C)',()=>{
  const s=setup();
  vm.runInContext(`globalThis.L={types:{zoo:{core:'동물원'},field:{core:'기본 케이지'}}};view.layout=[{id:'cage',kind:'zoo'}];
    board.randomFloorPoint=()=>({x:150,y:320});board.attachFloorItem=x=>{x.cageId='cage';return x;};view.team[0].motion='idle';`,s.ctx);
  s.ctx.autoCareStep(0.5);assert.equal(s.ctx.view.foods.length,0); // 30프레임: 아직
  s.ctx.autoCareStep(0.3);assert.equal(s.ctx.view.foods.length,1);assert.equal(s.ctx.view.foods[0].x,150);
  assert.equal(s.ctx.save.meat,2);assert.equal(C(s).availableFood(s.ctx.save,s.ctx.view.foods,'meat'),1);
  // 1마리면 바닥 먹이 1개가 한계
  s.ctx.autoCareStep(1);assert.equal(s.ctx.view.foods.length,1);
  // 똥은 다음 확인에서 빗자루가 치운다
  s.ctx.save.digimon[0].poop=1;s.ctx.view.poops.push({uid:1,cageId:'cage',x:120,y:300});
  s.ctx.autoCareStep(1);s.ctx.updateSweeps(1200);
  assert.equal(s.ctx.view.poops.length,0);assert.equal(s.ctx.save.digimon[0].poop,0);
  // 일반 케이지는 돌보지 않는다
  const t=setup();vm.runInContext(`globalThis.L={types:{field:{core:'기본 케이지'}}};view.layout=[{id:'cage',kind:'field'}];board.randomFloorPoint=()=>({x:1,y:1});`,t.ctx);
  t.ctx.autoCareStep(2);assert.equal(t.ctx.view.foods.length,0);
});
function C(s){return s.ctx.ChampCore;}
test('빗자루는 원본처럼 20프레임째에 치우고 41프레임에 끝난다 (overlay18 0x0210EA34)',()=>{
  const src=fs.readFileSync(path.join(__dirname,'../web/game.js'),'utf8');
  assert.match(src,/SWEEP_HIT = 20 \/ 60, SWEEP_END = 41 \/ 60/);
  const s=setup();s.ctx.save.digimon[0].poop=1;const poop={uid:1,cageId:'cage',x:120,y:300};s.ctx.view.poops.push(poop);
  s.ctx.__poop=poop;vm.runInContext('sweeps.push({poop:__poop,start:1000,done:false})',s.ctx);
  const left=()=>vm.runInContext('sweeps.length',s.ctx);
  s.ctx.updateSweeps(1000+300);assert.equal(s.ctx.view.poops.length,1); // 18프레임: 아직
  s.ctx.updateSweeps(1000+340);assert.equal(s.ctx.view.poops.length,0); // 20프레임 넘음: 치움
  assert.equal(left(),1); // 빗자루·반짝임은 남아 있다
  s.ctx.updateSweeps(1000+340+1100);assert.equal(left(),0);
});
