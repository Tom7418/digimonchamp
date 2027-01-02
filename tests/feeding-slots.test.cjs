const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
// 먹이 하나에 왼쪽 2·오른쪽 2, 최대 4마리가 함께 먹는다 (형규 지정 2026-12-05)
// 뒤 줄은 예전 양옆 자리에서 위로만, 앞 줄은 아래로만 옮긴다. 먼저 자리 잡은 디지몬이 그 자리를 지킨다(크기 순서 없음).
// 새로 자리를 잡을 때는 원작처럼 서 있는 쪽의 대각선 반대편 자리는 고르지 않는다(0x0210F2FC).
function setup(species,around){
 const noop=()=>{},window={};
 const ctx=vm.createContext({window,Math,document:{createElement:()=>({classList:{toggle:noop},querySelector:()=>({}),querySelectorAll:()=>[]})},Image:function(){},performance:{now:()=>0},
  FARM_SCALE:2.75,CARE_SCALE:2.75,feeding:new Map(),log:noop,render:noop,persist:noop,effect:null,startCareFx:noop,nameOf:()=>'',
  });
 for(const file of ['core.js','cage-layout.js','cage-editor.js','assets/sprites.js','assets/animations.js','animation.js'])vm.runInContext(fs.readFileSync('web/'+file,'utf8'),ctx);
 // 한 입 주기를 끝없이 길게 해 자리 배치만 본다 (먹어서 먹이가 사라지지 않게)
 ctx.meta=new Map(window.SPRITES.map(m=>[m.id,m]));
 ctx.animations={...window.createAnimationPlayer(window.DIGIMON_ANIMATIONS),duration:()=>Infinity};
 vm.runInContext(`globalThis.C=ChampCore;globalThis.save=C.freshSave(0);
  save.digimon=${JSON.stringify(species)}.map((id,i)=>({...C.newDigimon(i+1,id,()=>.5),hunger:0}));save.meat=10;
  globalThis.view={layoutVersion:6,layout:[{id:'b',kind:'free',q:1,r:1,rotation:0}],team:[],foods:[],poops:[]};
  globalThis.digi=uid=>save.digimon.find(d=>d.uid===uid);
  globalThis.animationId=d=>window.SPRITES.find(s=>s.name===C.getSpecies(d.speciesId).id)?.id;`,ctx);
 ctx.board=window.createCageEditor({style:{},closest:()=>({after:noop}),addEventListener:noop,setPointerCapture:noop,getBoundingClientRect:()=>({left:0,top:0,width:960,height:560})},()=>ctx.view,noop,noop,()=>false);
 const source=fs.readFileSync('web/game.js','utf8'),a=source.indexOf('  // 먹이 하나에 왼쪽 2·오른쪽 2'),b=source.indexOf('  // 머리 위 상태 말풍선',a);
 assert.ok(a>0&&b>a,'game.js 식사 자리 코드 위치');
 vm.runInContext(source.slice(a,b),ctx);
 // 케이지 가운데 고기 하나, 디지몬은 고기 둘레 여러 방향에서 다가온다
 const home=ctx.board.homePoint(0),food={kind:'meat',x:home.x,y:home.y,cageId:home.cageId};
 ctx.view.foods=[food];
 around??=[[-60,-30],[-60,30],[60,-30],[60,30],[0,-60]];
 ctx.view.team=ctx.save.digimon.map((d,i)=>({uid:d.uid,x:home.x+around[i][0],y:home.y+around[i][1],cageId:home.cageId,cage:'free',direction:1}));
 const step=(dt,uids)=>ctx.view.team.filter(p=>!uids||uids.includes(p.uid)).map((p)=>ctx.seekFood(p,ctx.save.digimon.find((d)=>d.uid===p.uid),dt));
 const walk=()=>{for(let i=0;i<200;i++)step(0.05);}; // 도착할 때까지 걷는다
 const seats=()=>Object.fromEntries([...ctx.feeding].map(([uid,e])=>[e.side,ctx.view.team.find((p)=>p.uid===uid)]));
 const meta=uid=>ctx.window.SPRITES.find(s=>s.id===ctx.animationId(ctx.digi(uid)));
 return {ctx,food,step,walk,seats,meta};
}
test('먹이 하나에 네 마리가 왼쪽 2·오른쪽 2 자리로 모이고 다섯째는 기다린다 (뒤 줄은 위로만, 앞 줄은 아래로만)',()=>{
 const {ctx,food,step,walk,seats}=setup(['아구몬','가오몬','파닥몬','텐타몬','길몬']);
 const first=[...step(0.016)]; // vm 안 배열을 바깥 배열로
 assert.deepEqual(first,[true,true,true,true,false]);
 assert.deepEqual([...ctx.feeding.values()].map((e)=>e.side).sort((a,b)=>a-b),[-3,-1,1,3]); // 왼뒤·왼앞·오른뒤·오른앞
 walk();
 const at=seats();
 assert.equal(Object.keys(at).length,4);
 assert.ok(at[-3].x<food.x&&at[-1].x<food.x&&at[1].x>food.x&&at[3].x>food.x);
 // 예전 양옆 자리(같은 높이)에서 위·아래로 9×배율(2.5배면 22.5)만 옮긴다. 옆으로는 몸 크기만큼의 예전 간격 그대로
 // (도착 판정은 자리에서 1px 안쪽이다)
 const near=(a,b,what)=>assert.ok(Math.abs(a-b)<1,`${what}: ${a} ≠ ${b}`);
 const k=ctx.FARM_SCALE;
 for(const [side,dy] of [[-3,-9*k],[-1,9*k],[1,-9*k],[3,9*k]])near(at[side].y-food.y,dy,`자리 ${side} 높이`);
 for(const [side,p] of Object.entries(at)){const gap=Math.max(26,ctx.window.SPRITES.find(s=>s.id===ctx.animationId(ctx.digi(p.uid))).body*k/2+6*ctx.CARE_SCALE);near(Math.abs(p.x-food.x),gap,`자리 ${side} 옆 간격`);}
 // 모두 고기 쪽을 본다 (원본 도트는 왼쪽을 보므로 오른쪽을 볼 때 direction 1)
 assert.deepEqual([at[-3].direction,at[-1].direction,at[1].direction,at[3].direction],[1,1,-1,-1]);
 assert.equal(ctx.feeding.has(5),false);
});
test('먼저 자리 잡은 디지몬이 그 자리를 지킨다: 나중에 온 큰 디지몬과 자리를 바꾸지 않는다',()=>{
 // 왼쪽 위에서 작은 아구몬이 먼저 와 뒤 줄을 잡고, 왼쪽 아래에서 큰 캅테리몬이 나중에 와 앞 줄에 들어온다
 const {ctx,food,step,walk,seats,meta}=setup(['아구몬','캅테리몬'],[[-60,-30],[-60,30]]);
 assert.ok(meta(2).baseline>meta(1).baseline);
 step(0.016,[1]);assert.equal(ctx.feeding.get(1).side,-3);
 step(0.016,[2]);
 assert.equal(ctx.feeding.get(1).side,-3);assert.equal(ctx.feeding.get(2).side,-1);
 walk();
 const at=seats();
 assert.equal(at[-3].uid,1);assert.equal(at[-1].uid,2);
 assert.ok(at[-3].y<food.y&&at[-1].y>food.y);
});
test('자리를 잡은 뒤에는 그대로 있고, 한 마리가 떠나면 기다리던 다섯째가 빈 자리를 쓴다',()=>{
 const {ctx,step}=setup(['아구몬','아구몬','아구몬','아구몬','아구몬']);
 step(0.016);
 const before=new Map([...ctx.feeding].map(([uid,e])=>[uid,e.side]));
 step(0.016);
 assert.deepEqual([...ctx.feeding].map(([uid,e])=>[uid,e.side]),[...before]);
 // 다섯째는 먹이 위쪽에 있으므로 왼쪽 위(첫째) 자리가 비면 그 자리를 쓴다
 const freed=ctx.feeding.get(1).side;assert.equal(freed,-3);
 ctx.feeding.delete(1);ctx.save.digimon[0]={...ctx.save.digimon[0],hunger:100};
 step(0.016);
 assert.equal(ctx.feeding.get(5)?.side,freed);
 assert.equal(new Set([...ctx.feeding.values()].map((e)=>e.side)).size,4);
});
test('배가 덜 찼으면 언제든 바로 먹으러 간다 (원작: 배 < 용량, 웹판은 매 프레임) · 가득 차면 가지 않는다',()=>{
 const {ctx,step}=setup(['아구몬','아구몬']);
 ctx.save.digimon[0].hunger=99;ctx.save.digimon[1].hunger=100;
 assert.deepEqual([...step(0.016)],[true,false]);
 assert.equal(ctx.feeding.has(1),true);assert.equal(ctx.feeding.has(2),false);
});
test('새로 자리를 잡을 때 서 있는 쪽의 대각선 반대편 자리는 고르지 않는다 (원작 0x0210F2FC)',()=>{
 // 오른쪽 아래(오른앞 3) 자리만 비었을 때: 왼쪽 위에 있는 디지몬은 가지 않고, 오른쪽이나 아래쪽에 있는 디지몬은 간다
 for(const [pos,goes] of [[[-60,-30],false],[[60,-30],true],[[-60,30],true],[[60,30],true]]){
  const {ctx,step,food}=setup(['아구몬'],[pos]);
  for(const [uid,side] of [[91,-3],[92,-1],[93,1]])ctx.feeding.set(uid,{food,elapsed:0,species:'아구몬',cageId:'x',side});
  assert.equal(step(0.016)[0],goes,`위치 ${pos}`);
  if(goes)assert.equal(ctx.feeding.get(1).side,3);
 }
 // 대각선 반대편만 빼고 나머지 셋 중에서는 가까운 곳: 왼쪽 위 디지몬은 왼뒤·왼앞·오른뒤 중 왼뒤
 const {ctx,step}=setup(['아구몬'],[[-60,-30]]);
 step(0.016);assert.equal(ctx.feeding.get(1).side,-3);
});
test('이미 자리를 잡은 디지몬은 쪽이 바뀌어도 자기 자리를 지킨다',()=>{
 const {ctx,step,food}=setup(['아구몬'],[[-60,-30]]);
 step(0.016);assert.equal(ctx.feeding.get(1).side,-3);
 const p=ctx.view.team[0];p.x=food.x+60;p.y=food.y+30; // 대각선 반대편으로 옮겨져도
 step(0.016);assert.equal(ctx.feeding.get(1).side,-3);
});

test('먹이 자리의 몸 경계와 이동 경로를 함께 확인하고 안전한 예약 자리를 찾으면 검사를 끝낸다',()=>{
 const {ctx,food}=setup(['아구몬']);
 const p=ctx.view.team[0], d=ctx.digi(1), checks=[];
 ctx.board.canMove=()=>true;
 ctx.board.standable=(_,spot)=>spot.side!==-3;
 ctx.board.walkable=(_,spot)=>{checks.push(spot.side);return spot.side!==-1;};
 // 왼쪽 위는 몸이 벽을 넘고 왼쪽 아래는 경로가 막혀 있다.
 const chosen=ctx.foodSide(p,d,food,-3);
 assert.ok(chosen.side>0);
 checks.length=0;
 assert.equal(ctx.foodSide(p,d,food,chosen.side).side,chosen.side);
 assert.deepEqual(checks,[chosen.side]);
 // 안전한 자리가 없으면 두 조건 모두 막힌 기존 자리보다 하나만 막힌 자리를 택한다.
 ctx.board.walkable=()=>false;
 assert.notEqual(ctx.foodSide(p,d,food,-3).side,-3);
});

test('먼저 찬 자리는 건너뛰고 빈자리가 없으면 대기한다',()=>{
 const {ctx,food}=setup(['아구몬']);
 const p=ctx.view.team[0],d=ctx.digi(1);
 ctx.board.canMove=ctx.board.walkable=ctx.board.standable=()=>true;
 for(const [i,side] of [-3,-1,1,3].entries())ctx.feeding.set(i+2,{food,side});
 assert.equal(ctx.foodSide(p,d,food,-3),null);
 ctx.feeding.delete(5);
 assert.equal(ctx.foodSide(p,d,food,-3).side,3);
 ctx.feeding.delete(2);
 assert.equal(ctx.foodSide(p,d,food,-3).side,-3);
});

// 형규 제보 2027-01-02: 먹이를 케이지 테두리 가까이 두면 몸을 케이지 밖으로 내밀고 먹었다
function edgeSetup(species,h,half){
 const s=setup(species);
 s.ctx.board.bodyHeight=()=>h;s.ctx.board.bodyHalfWidth=()=>half;
 const c=s.ctx.view.layout[0],o=s.ctx.board.homePoint(0);
 const edge=(dx,dy)=>{let q={x:o.x,y:o.y};for(;;){const n={x:q.x+dx,y:q.y+dy};if(s.ctx.board.cageAt(n)?.id!==c.id)return q;q=n;}};
 return {...s,o,edge};
}
for(const [name,dx,dy] of [['위',0,-1],['아래',0,1],['왼쪽',-1,0],['오른쪽',1,0]])
 test(`케이지 ${name} 테두리 가까이 놓은 먹이도 몸이 케이지 안에 드는 자리에서 먹는다`,()=>{
  const {ctx,food,step,edge,o}=edgeSetup(['아구몬'],90,45);
  const q=edge(dx,dy);food.x=q.x;food.y=q.y;
  const p=ctx.view.team[0];p.x=o.x;p.y=o.y+20;
  assert.ok(ctx.board.standable(p,p));
  for(let i=0;i<200;i++)step(0.05);
  const spot=ctx.foodSide(p,ctx.digi(1),food,ctx.feeding.get(1).side);
  assert.ok(Math.hypot(spot.x-p.x,spot.y-p.y)<1,'자리에 도착');
  assert.ok(ctx.board.standable(p,p),'몸이 케이지 안');
  assert.equal(food.roll,undefined);
  assert.equal(ctx.board.cageAt(food).id,ctx.view.layout[0].id);
 });
test('케이지 한가운데 먹이는 굴러가지 않는다',()=>{
 const {ctx,food,step}=edgeSetup(['아구몬'],60,30),at={x:food.x,y:food.y};
 for(let i=0;i<100;i++)step(0.05);
 assert.deepEqual({x:food.x,y:food.y},at);
});
test('안쪽 자리가 다 차 있으면 케이지 밖 자리로 가지 않고 기다린다',()=>{
 const {ctx,food}=setup(['아구몬']);
 const p=ctx.view.team[0],d=ctx.digi(1);
 ctx.board.canMove=ctx.board.walkable=()=>true;
 ctx.board.standable=(_,spot)=>!(spot.side<0);
 ctx.feeding.set(2,{food,side:1});ctx.feeding.set(3,{food,side:3});
 assert.equal(ctx.foodSide(p,d,food),null);
 ctx.feeding.delete(2);
 assert.equal(ctx.foodSide(p,d,food).side,1); // 대각선 반대편이라도 안쪽이면 간다
});

// 형규 제보 2027-01-02 19:06: 먹는 동작은 서 있는 그림보다 넓어서, 몸 85%만 보는 검사로는 테두리 밖으로 나갔다 (0.78.3)
const box=(half,h)=>[[-half,0],[half,0],[-half,-h],[half,-h],[0,-h],[-half,-h/2],[half,-h/2]].map(([x,y])=>({x,y}));
for(const [name,dx,dy] of [['위',0,-1],['아래',0,1],['왼쪽',-1,0],['오른쪽',1,0],['왼쪽 위',-.8,-.6],['오른쪽 아래',.8,.6]])
 test(`먹는 그림의 윤곽 전체가 케이지 안에 든다: ${name} 테두리`,()=>{
  const {ctx,food,step,edge,o}=edgeSetup(['아구몬'],60,25),outline=box(70,100); // 서 있는 몸보다 먹는 동작이 훨씬 넓다
  ctx.eatOutline=()=>outline;
  const q=edge(dx,dy);food.x=q.x;food.y=q.y;
  const p=ctx.view.team[0];p.x=o.x;p.y=o.y+30;
  for(let i=0;i<300&&!(ctx.feeding.get(1)?.elapsed>0);i++)step(0.05);
  assert.ok(ctx.feeding.get(1)?.elapsed>0,'먹기 시작');
  assert.ok(ctx.board.outlineInside(p,p,outline));
 });
test('윤곽이 들어갈 곳이 없는 큰 디지몬은 몸 85%가 들어가는 자리에서라도 먹는다',()=>{
 const {ctx,food,step}=edgeSetup(['아구몬'],40,20);ctx.eatOutline=()=>box(3000,3000);
 for(let i=0;i<200&&!(ctx.feeding.get(1)?.elapsed>0);i++)step(0.05);
 assert.ok(ctx.feeding.get(1)?.elapsed>0);assert.ok(ctx.board.standable(ctx.view.team[0],ctx.view.team[0]));
});
test('길이 막혀 굴릴 곳을 못 찾은 디지몬은 24px 넘게 옮기기 전까지 다시 찾지 않는다',()=>{
 const {ctx,food,edge,o}=edgeSetup(['아구몬'],60,25),outline=box(70,100);ctx.eatOutline=()=>outline;
 const q=edge(0,-1);food.x=q.x;food.y=q.y;
 const p=ctx.view.team[0],d=ctx.digi(1);p.x=o.x;p.y=o.y+30;
 let n=0;ctx.board.canMove=()=>{n++;return false;};
 assert.equal(ctx.foodRollTarget(p,d,food).blocked,true);const first=n;assert.ok(first>0);
 assert.equal(ctx.foodRollTarget(p,d,food).blocked,true);assert.equal(n,first);
 p.x+=30;ctx.foodRollTarget(p,d,food);assert.ok(n>first);
});

// 형규 지정 2027-01-02 19:29: 원작이 벽 칸에 먹이를 놓지 못하게 하듯, 테두리에 바짝 붙은 곳에는 먹이를 놓지 못한다 (0.78.3)
for(const [name,dx,dy] of [['위',0,-1],['아래',0,1],['왼쪽',-1,0],['오른쪽',1,0]])
 test(`케이지 ${name} 테두리에는 먹이를 놓지 못하고, 놓인 곳에서는 먹이가 굴러가지 않는다`,()=>{
  const {ctx,food,step,edge,o}=edgeSetup(['아구몬'],60,25),outline=box(60,80);ctx.eatOutline=()=>outline;
  let q=edge(dx,dy);assert.equal(ctx.foodSpotOk(q),false);
  let n=0;while(!ctx.foodSpotOk(q)){q={x:q.x-dx*2,y:q.y-dy*2};assert.ok(++n<200);}
  food.x=q.x;food.y=q.y;const p=ctx.view.team[0];p.x=o.x;p.y=o.y+30;
  for(let i=0;i<300&&!(ctx.feeding.get(1)?.elapsed>0);i++)step(0.05);
  assert.ok(ctx.feeding.get(1)?.elapsed>0);assert.deepEqual({x:food.x,y:food.y},{x:q.x,y:q.y});
  assert.ok(ctx.board.outlineInside(p,p,outline));
 });
test('먹이 자리: 가운데는 되고 케이지 밖은 안 되며, 몸이 너무 커서 들어갈 곳이 없는 디지몬 때문에 막히지는 않는다',()=>{
 const {ctx,o,edge}=edgeSetup(['아구몬'],60,25);ctx.eatOutline=()=>box(50,70);
 assert.equal(ctx.foodSpotOk(o),true);assert.equal(ctx.foodSpotOk({x:-500,y:-500}),false);
 ctx.eatRoom?.clear();
 const near=ctx.nearestFoodSpot(edge(0,-1));assert.equal(ctx.foodSpotOk(near),true); // 선물은 가까운 안쪽으로
 const big=edgeSetup(['아구몬'],60,25);big.ctx.eatOutline=()=>box(3000,3000);assert.equal(big.ctx.foodSpotOk(big.o),true);
});
