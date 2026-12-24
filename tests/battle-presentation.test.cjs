const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function setup(){const c=vm.createContext({window:{}});for(const f of ['assets/battle/presentation.js','battle-presentation.js'])vm.runInContext(fs.readFileSync('web/'+f,'utf8'),c);return {c,p:c.window.createBattlePresentation()};}
test('原本325개 기술만 확대하고 일반공격·SP는 확대하지 않는다',()=>{
 const {c,p}=setup(),records=c.window.BATTLE_PRESENTATION_DATA.records;assert.equal(Object.keys(records).length,325);
 const units=[{id:0,x:10,y:30}];
 for(const e of [{type:'hit',from:0,special:false},{type:'support',from:0,skill:{id:1}},{type:'hit',from:0,special:true,skill:{record:60}}])p.add(e,units,.5);
 assert.equal(p.busy,false);
 p.add({type:'hit',from:0,special:true,skill:{record:61,name:'헤비 버너'}},units,.5);assert.equal(p.busy,true);
 assert.equal(p.snapshot().zoom,1);p.tick(p.snapshot().transition);assert.equal(p.snapshot().zoom,2);assert.ok(Math.abs(p.snapshot().dim-2/3)<1e-9);
 const held=p.snapshot();p.tick(0);assert.deepEqual(p.snapshot(),held);
 p.tick(.5/p.slow);p.tick(held.transition/4);assert.ok(Math.abs(p.snapshot().zoom-1.5)<1e-8);
 p.tick(10);assert.equal(p.busy,false);assert.equal(p.snapshot(),null);
});
test('광역 중복 강조를 막고 서로 다른 시전자는 차례대로 처리한다',()=>{
 const {c,p}=setup(),record=+Object.keys(c.window.BATTLE_PRESENTATION_DATA.records)[0],units=[{id:0,x:0,y:0},{id:1,x:100,y:100}];
 const event={type:'hit',special:true,from:0,skill:{record,name:'기술'}};p.add(event,units,.1);p.add(event,units,.1);p.add({...event,from:1},units,.1);
 p.tick(10);assert.equal(p.snapshot().from,1);p.tick(10);assert.equal(p.busy,false);
});
test('실제 배틀 틱은 강조 중 엔진·효과·시간을 진행하지 않고 정지 프레임을 그린다',()=>{
 const src=fs.readFileSync('web/game.js','utf8');let ticks=0,draws=0;
 const c=vm.createContext({C:{},battle:{presentation:{busy:true,snapshot:()=>({age:0,transition:1,hold:1}),tick(){ticks++;}},state:{}},drawArena:dt=>{assert.equal(dt,0);draws++;}});
 vm.runInContext(src.slice(src.indexOf('  function battleTick('),src.indexOf('  function battleLog(')),c);c.battleTick(.1);assert.equal(ticks,1);assert.equal(draws,1);
});

test('사용자 요청으로 필살기 확대 중에도 디지털 띠를 읽거나 그리지 않는다',()=>{
 let images=0,draws=0;const c=vm.createContext({window:{},Image:function(){images++;}});
 for(const f of ['assets/battle/presentation.js','assets/battle/speedlines.js','battle-presentation.js'])vm.runInContext(fs.readFileSync('web/'+f,'utf8'),c);
 const p=c.window.createBattlePresentation(),record=+Object.keys(c.window.BATTLE_PRESENTATION_DATA.records)[0];
 p.add({type:'hit',from:0,special:true,skill:{record,name:'검증'}},[{id:0,x:0,y:0}],1);p.tick(.3);
 p.draw({drawImage(){draws++;}},416,272);assert.equal(images,0);assert.equal(draws,0);assert.ok(p.snapshot().zoom>1);assert.ok(p.snapshot().dim>0);
 assert.doesNotMatch(fs.readFileSync('web/index.html','utf8'),/src="assets\/battle\/speedlines.js/);
});


test('배틀 이동·효과·피격과 확대는 모두 실시간 1배속으로 진행한다',()=>{
 const src=fs.readFileSync('web/game.js','utf8'),part=src.slice(src.indexOf('  function battleTick('),src.indexOf('  function battleLog('));
 for(const mode of ['normal','effect','done','focus']){
  let elapsed=0,focusTime=0,engine=0;
  const cutIn={from:0,special:true,skill:{record:61}};
  const action={left:1,event:cutIn},c=vm.createContext({drawArena:()=>{},finishBattle:()=>{},C:{stepBattle:()=>{engine++;return [];}},
   battle:{done:mode==='done',acc:0,state:{over:false,units:[]},motion:new Map(),actions:new Map([[0,action]]),effects:{busy:mode==='effect',tick:t=>elapsed+=t},
    presentation:{busy:mode==='focus',snapshot:()=>({age:1,transition:0,hold:5,from:0,record:61}),tick:t=>focusTime+=t}}});
  vm.runInContext(part,c);c.battleTick(.05);
  assert.ok(Math.abs(elapsed-.05)<1e-9,mode);assert.ok(Math.abs(action.left-.95)<1e-9,mode);assert.equal(engine,0);
  c.battleTick(.05);
  assert.equal(engine,mode==='normal'||mode==='effect'?1:0,mode);
  if(mode==='focus'){assert.equal(focusTime,.1);assert.equal(c.battle.acc,0);}
 }
});

test('투사체 필살기는 카메라가 발사 전 시전자 → 비행 중 투사체 → 명중 뒤 대상을 따라간다 (형규 요청)',()=>{
 const {c,p}=setup(),units=[{id:0,x:0,y:50},{id:1,x:200,y:90}],pos=id=>units.find(u=>u.id===id),fit=()=>9;
 p.add({type:'hit',from:0,to:1,special:true,skill:{record:61,name:'투사체'}},units,2,null,{windup:.2,lead:1.2,kind:'projectile'});
 const at=t=>{const f=p.snapshot();return p.focusPoint(f,pos,fit);};
 const tr=p.snapshot().transition;
 const s=p.slow; // 유지 구간은 연출 시간 1초에 실제 1/s초 (형규 요청 2026-12-24 슬로우)
 p.tick(tr+.1/s);assert.deepEqual([at().x,at().y],[0,50]); // 발사 전
 p.tick(.6/s);const mid=at();assert.ok(mid.x>60&&mid.x<140,'비행 중에는 가운데쯤'); // 연출 0.7초: 비행의 절반
 p.tick(.6/s);assert.deepEqual([at().x,at().y],[200,90]); // 명중 뒤 대상
 units[1].x=220;assert.equal(at().x,220); // 대상이 움직이면 따라간다
 assert.equal(at().zoom,2);
});
test('빔·근접 필살기는 시전자와 대상의 가운데를 비추고 둘 다 들어오게 배율을 줄인다',()=>{
 const {p}=setup(),units=[{id:0,x:0,y:50},{id:1,x:300,y:50}],pos=id=>units.find(u=>u.id===id);
 p.add({type:'hit',from:0,to:1,special:true,skill:{record:61,name:'빔'}},units,1,null,{windup:.1,lead:.4,kind:'beam'});
 p.tick(p.snapshot().transition+.1);
 const f=p.focusPoint(p.snapshot(),pos,()=>1.4);
 assert.deepEqual([f.x,f.y],[150,50]);assert.ok(Math.abs(f.zoom-1.4)<1e-9);
 assert.equal(p.focusPoint(p.snapshot(),pos,()=>5).zoom,2); // 가까우면 원래 2배
});

test('필살기 2배 유지 구간만 느리게 재생하고 확대·복귀는 원본 프레임 그대로다 (형규 요청 2026-12-24)',()=>{
 const {p}=setup(),units=[{id:0,x:0,y:0}];
 assert.ok(p.slow>0&&p.slow<1);
 p.add({type:'hit',from:0,special:true,skill:{record:61,name:'느리게'}},units,1);
 const tr=p.snapshot().transition;
 assert.equal(p.tick(tr),0);assert.equal(p.snapshot().zoom,2); // 확대는 원본 속도, 재생할 연출 없음
 const played=p.tick(.5);assert.ok(Math.abs(played-.5*p.slow)<1e-9); // 유지 구간은 느리게
 assert.ok(Math.abs(p.snapshot().age-(tr+.5*p.slow))<1e-9);
 const rest=(1-.5*p.slow)/p.slow;assert.ok(Math.abs(p.tick(rest+tr/4)-(1-.5*p.slow))<1e-9); // 유지 끝 + 복귀 시작을 한 번에
 assert.ok(Math.abs(p.snapshot().zoom-1.5)<1e-8);
 p.tick(tr);assert.equal(p.busy,false);
});
test('배틀 루프는 유지 구간에서 tick이 돌려준 연출 시간만큼만 컷인을 재생한다',()=>{
 const src=fs.readFileSync('web/game.js','utf8'),part=src.slice(src.indexOf('  function battleTick('),src.indexOf('  function battleLog('));
 let elapsed=0;const cutIn={from:0,special:true,skill:{record:61}},action={left:1,event:cutIn};
 const c=vm.createContext({drawArena:()=>{},C:{},battle:{acc:0,state:{over:false,units:[]},actions:new Map([[0,action]]),effects:{tick:t=>elapsed+=t},
  presentation:{busy:true,snapshot:()=>({age:1,transition:0,hold:5,from:0,record:61}),tick:t=>t*.6}}});
 vm.runInContext(part,c);c.battleTick(.1);
 assert.ok(Math.abs(elapsed-.06)<1e-9);assert.ok(Math.abs(action.left-.94)<1e-9);
});
