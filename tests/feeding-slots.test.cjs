const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
// 먹이 하나에 왼쪽 2·오른쪽 2, 최대 4마리가 함께 먹는다 (형규 지정 2026-12-05)
function setup(species){
 const noop=()=>{},window={};
 const ctx=vm.createContext({window,Math,document:{createElement:()=>({classList:{toggle:noop},querySelector:()=>({}),querySelectorAll:()=>[]})},Image:function(){},performance:{now:()=>0},
  FARM_SCALE:3,CARE_SCALE:3,feeding:new Map(),log:noop,render:noop,persist:noop,effect:null,startCareFx:noop,nameOf:()=>'',animationId:()=>'m201_agumon'});
 for(const file of ['core.js','cage-layout.js','cage-editor.js','assets/animations.js','animation.js'])vm.runInContext(fs.readFileSync('web/'+file,'utf8'),ctx);
 // 한 입 주기를 끝없이 길게 해 자리 배치만 본다 (먹어서 먹이가 사라지지 않게)
 ctx.animations={...window.createAnimationPlayer(window.DIGIMON_ANIMATIONS),duration:()=>Infinity};
 window.SPRITES=[{id:'m201_agumon',body:24}];
 vm.runInContext(`globalThis.C=ChampCore;globalThis.save=C.freshSave(0);
  save.digimon=${JSON.stringify(species)}.map((id,i)=>({...C.newDigimon(i+1,id,()=>.5),hunger:0}));save.meat=10;
  globalThis.view={layoutVersion:6,layout:[{id:'b',kind:'free',q:1,r:1,rotation:0}],team:[],foods:[],poops:[]};`,ctx);
 ctx.board=window.createCageEditor({style:{},closest:()=>({after:noop}),addEventListener:noop,setPointerCapture:noop,getBoundingClientRect:()=>({left:0,top:0,width:960,height:560})},()=>ctx.view,noop,noop,()=>false);
 const source=fs.readFileSync('web/game.js','utf8'),a=source.indexOf('  // 먹이 하나에 왼쪽 2·오른쪽 2'),b=source.indexOf('  // 머리 위 상태 말풍선',a);
 assert.ok(a>0&&b>a,'game.js 식사 자리 코드 위치');
 vm.runInContext(source.slice(a,b),ctx);
 // 케이지 가운데 고기 하나, 디지몬은 고기 둘레 여러 방향에서 다가온다
 const home=ctx.board.homePoint(0),food={kind:'meat',x:home.x,y:home.y,cageId:home.cageId};
 ctx.view.foods=[food];
 const around=[[-60,-30],[-60,30],[60,-30],[60,30],[0,-60]];
 ctx.view.team=ctx.save.digimon.map((d,i)=>({uid:d.uid,x:home.x+around[i][0],y:home.y+around[i][1],cageId:home.cageId,cage:'free',direction:1}));
 const step=(dt)=>ctx.view.team.map((p)=>ctx.seekFood(p,ctx.save.digimon.find((d)=>d.uid===p.uid),dt));
 return {ctx,food,step};
}
test('먹이 하나에 네 마리가 왼쪽 2·오른쪽 2 대각선 자리로 모이고 다섯째는 기다린다',()=>{
 const {ctx,food,step}=setup(['아구몬','가오몬','파닥몬','텐타몬','길몬']);
 const first=[...step(0.016)]; // vm 안 배열을 바깥 배열로
 assert.deepEqual(first,[true,true,true,true,false]);
 const sides=[...ctx.feeding.values()].map((e)=>e.side).sort((a,b)=>a-b);
 assert.deepEqual(sides,[-3,-1,1,3]); // 왼뒤·왼앞·오른뒤·오른앞
 for(let i=0;i<200;i++)step(0.05); // 도착할 때까지 걷는다
 const at=Object.fromEntries([...ctx.feeding].map(([uid,e])=>[e.side,ctx.view.team.find((p)=>p.uid===uid)]));
 assert.equal(Object.keys(at).length,4);
 // 왼쪽 둘은 고기 왼쪽, 오른쪽 둘은 오른쪽. 뒤 줄은 고기보다 위, 앞 줄은 아래
 assert.ok(at[-3].x<food.x&&at[-1].x<food.x&&at[1].x>food.x&&at[3].x>food.x);
 assert.ok(at[-3].y<food.y&&at[1].y<food.y&&at[-1].y>food.y&&at[3].y>food.y);
 // 같은 몸 크기면 뒤 줄이 앞 줄보다 더 바깥 → 같은 쪽 두 마리가 대각선으로 늘어선다
 assert.ok(food.x-at[-3].x>food.x-at[-1].x&&at[1].x-food.x>at[3].x-food.x);
 // 모두 고기 쪽을 본다 (원본 도트는 왼쪽을 보므로 오른쪽을 볼 때 direction 1)
 assert.deepEqual([at[-3].direction,at[-1].direction,at[1].direction,at[3].direction],[1,1,-1,-1]);
 assert.equal(ctx.feeding.has(5),false);
});
test('한 마리가 떠나면 기다리던 다섯째가 빈 자리를 쓴다',()=>{
 const {ctx,step}=setup(['아구몬','가오몬','파닥몬','텐타몬','길몬']);
 step(0.016);
 const freed=ctx.feeding.get(2).side;
 ctx.feeding.delete(2);ctx.save.digimon[1]={...ctx.save.digimon[1],hunger:100};
 step(0.016);
 assert.equal(ctx.feeding.get(5)?.side,freed);
 assert.equal(new Set([...ctx.feeding.values()].map((e)=>e.side)).size,4);
});
