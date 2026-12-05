const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
// 먹이 하나에 왼쪽 2·오른쪽 2, 최대 4마리가 함께 먹는다 (형규 지정 2026-12-05)
// 뒤 줄은 예전 양옆 자리에서 위로만, 앞 줄은 아래로만 옮긴다. 같은 쪽 두 마리 중 큰 쪽이 뒤 줄에 선다.
function setup(species,around){
 const noop=()=>{},window={};
 const ctx=vm.createContext({window,Math,document:{createElement:()=>({classList:{toggle:noop},querySelector:()=>({}),querySelectorAll:()=>[]})},Image:function(){},performance:{now:()=>0},
  FARM_SCALE:3,CARE_SCALE:3,feeding:new Map(),log:noop,render:noop,persist:noop,effect:null,startCareFx:noop,nameOf:()=>'',
  spriteOf:()=>null,spriteFrameGeometry:()=>null}); // 그림 픽셀 대신 칸 정보(baseline·body)로 크기를 비교한다
 for(const file of ['core.js','cage-layout.js','cage-editor.js','assets/sprites.js','assets/animations.js','animation.js'])vm.runInContext(fs.readFileSync('web/'+file,'utf8'),ctx);
 // 한 입 주기를 끝없이 길게 해 자리 배치만 본다 (먹어서 먹이가 사라지지 않게)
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
 // 예전 양옆 자리(같은 높이)에서 위·아래로 27(9×3)만 옮긴다. 옆으로는 몸 크기만큼의 예전 간격 그대로
 // (도착 판정은 자리에서 1px 안쪽이다)
 const near=(a,b,what)=>assert.ok(Math.abs(a-b)<1,`${what}: ${a} ≠ ${b}`);
 for(const [side,dy] of [[-3,-27],[-1,27],[1,-27],[3,27]])near(at[side].y-food.y,dy,`자리 ${side} 높이`);
 for(const [side,p] of Object.entries(at)){const gap=Math.max(26,ctx.window.SPRITES.find(s=>s.id===ctx.animationId(ctx.digi(p.uid))).body*3/2+18);near(Math.abs(p.x-food.x),gap,`자리 ${side} 옆 간격`);}
 // 같은 쪽에서는 뒤 줄이 앞 줄보다 작지 않다
 for(const dir of [-1,1])assert.ok(ctx.eatSizeCmp(ctx.digi(at[dir*2+1].uid),ctx.digi(at[dir*2-1].uid))<=0,`${dir<0?'왼':'오른'}쪽 크기 순서`);
 // 모두 고기 쪽을 본다 (원본 도트는 왼쪽을 보므로 오른쪽을 볼 때 direction 1)
 assert.deepEqual([at[-3].direction,at[-1].direction,at[1].direction,at[3].direction],[1,1,-1,-1]);
 assert.equal(ctx.feeding.has(5),false);
});
test('같은 쪽에서는 큰 디지몬이 뒤 줄, 작은 디지몬이 앞 줄에 선다 (나중에 온 큰 개체와 자리를 바꾼다)',()=>{
 // 왼쪽 위에서 작은 아구몬이 먼저 와 뒤 줄을 잡고, 왼쪽 아래에서 큰 캅테리몬이 나중에 와 앞 줄에 들어온다
 const {ctx,food,step,walk,seats,meta}=setup(['아구몬','캅테리몬'],[[-60,-30],[-60,30]]);
 assert.ok(meta(2).baseline>meta(1).baseline);
 step(0.016,[1]);assert.equal(ctx.feeding.get(1).side,-3);
 step(0.016,[2]);
 assert.equal(ctx.feeding.get(2).side,-3);assert.equal(ctx.feeding.get(1).side,-1); // 바로 맞바꾼다
 walk();
 const at=seats();
 assert.equal(at[-3].uid,2);assert.equal(at[-1].uid,1);
 assert.ok(at[-3].y<food.y&&at[-1].y>food.y);
});
test('크기가 같으면 먼저 선 자리를 지키고, 한 마리가 떠나면 기다리던 다섯째가 빈 자리를 쓴다',()=>{
 const {ctx,step}=setup(['아구몬','아구몬','아구몬','아구몬','아구몬']);
 step(0.016);
 const before=new Map([...ctx.feeding].map(([uid,e])=>[uid,e.side]));
 step(0.016);
 assert.deepEqual([...ctx.feeding].map(([uid,e])=>[uid,e.side]),[...before]);
 const freed=ctx.feeding.get(2).side;
 ctx.feeding.delete(2);ctx.save.digimon[1]={...ctx.save.digimon[1],hunger:100};
 step(0.016);
 assert.equal(ctx.feeding.get(5)?.side,freed);
 assert.equal(new Set([...ctx.feeding.values()].map((e)=>e.side)).size,4);
});
test('큰 개체가 뒤 줄 자리에 갈 수 없으면(울타리) 자리를 바꾸지 않는다',()=>{
 const {ctx,step,food}=setup(['아구몬','캅테리몬'],[[-60,-30],[-60,30]]);
 step(0.016,[1]);
 const canMove=ctx.board.canMove;ctx.board.canMove=(p,to)=>!(p.uid===2&&to.y<food.y)&&canMove(p,to);
 step(0.016,[2]);
 assert.equal(ctx.feeding.get(1).side,-3);assert.equal(ctx.feeding.get(2).side,-1);
});
