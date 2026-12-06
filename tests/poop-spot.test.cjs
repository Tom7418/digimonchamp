// 똥 누는 자리 (원본 쉬는 상태 + 바닥 깊이 field_cmNN_01.col, 2026-12-06)
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const noop=()=>{};
function editor(layout){
 const window={},ctx=vm.createContext({window,Math,document:{createElement:()=>({classList:{toggle:noop},querySelector:()=>({}),querySelectorAll:()=>[],scrollIntoView:noop})},Image:function(){},performance:{now:()=>0}});
 for(const f of ['core.js','cage-layout.js','assets/facilities/terrain.js','cage-editor.js'])vm.runInContext(fs.readFileSync('web/'+f,'utf8'),ctx);
 const view={layoutVersion:6,layout,team:[],foods:[],poops:[]};
 const canvas={style:{},closest:()=>({after:noop}),addEventListener:noop,setPointerCapture:noop,getBoundingClientRect:()=>({left:0,top:0,width:960,height:560})};
 return {window,view,board:window.createCageEditor(canvas,()=>view,noop,noop,()=>false)};
}
test('원본 시설은 field_cmNN_01.col 깊이를 쓰고, 벽(ATR bit0)은 깊이 0과 같다',()=>{
 const {window,board}=editor([{id:'a',kind:'cm02',q:1,r:1,rotation:0}]);
 const T=window.FARM_TERRAIN.cm02;assert.equal(T.w,24);assert.equal(T.h,25);assert.ok(Array.isArray(T.depth));
 const o=board.center(1,1),seen=new Set();let checked=0;
 for(let x=-300;x<=300;x+=7)for(let y=-300;y<=300;y+=7){
  const p={x:o.x+x,y:o.y+y,cageId:'a'},depth=board.floorDepthAt(p),wall=board.terrainAt(p)&1;
  seen.add(depth);checked++;
  assert.equal(depth===0,wall===1,`${x},${y}`);
 }
 assert.ok(checked>1000);for(const v of [0,1,2,3,4])assert.ok(seen.has(v),'깊이 '+v);
 assert.equal(board.floorDepthAt({x:o.x,y:o.y,cageId:'없음'}),null);
});
test('원본 자료가 없는 웹판 시설은 바깥 벽까지 거리(원본 칸 ≈ 20px)로 깊이를 센다',()=>{
 const {board}=editor([{id:'f',kind:'free',q:1,r:1,rotation:0}]);
 const o=board.center(1,1),tile=Math.sqrt(3)*140/12;
 // 육각 왼쪽 변(x = 중심 − √3R/2)에서 안쪽으로
 const edge=o.x-Math.sqrt(3)*140/2;
 assert.equal(board.floorDepthAt({x:edge+tile*0.5,y:o.y,cageId:'f'}),1);
 assert.equal(board.floorDepthAt({x:edge+tile*1.5,y:o.y,cageId:'f'}),2);
 assert.equal(board.floorDepthAt({x:edge-10,y:o.y,cageId:'f'}),0);
 assert.ok(board.floorDepthAt({...o,cageId:'f'})>=2);
});
function helpers(depthAt,{now=1000,live=-Infinity}={}){
 const src=fs.readFileSync('web/game.js','utf8'),a=src.indexOf('  // 똥 누는 자리 (원본 쉬는 상태'),b=src.indexOf('  function syncPoops()',a);
 const ctx=vm.createContext({Math:Object.assign(Object.create(Math),{random:()=>0.9}),performance:{now:()=>now},board:{floorDepthAt:depthAt},
  view:{team:[{uid:1,x:100,y:200,cageId:'c'}],poops:[]}});
 vm.runInContext(src.slice(a,b)+';globalThis.api={poopReady,dropPoop,poopSpotOk,farmLive,set live(v){farmLiveAt=v},set skip(v){skippingDay=v}};',ctx);
 ctx.api.live=live;return ctx;
}
test('tickFarm 판정: 육성 화면이 돌면 화면이 맡고(누지 않음), 멈춰 있으면 지금 칸만 본다',()=>{
 let depth=1;const c=helpers(()=>depth,{now:1000,live:900});
 assert.equal(c.api.farmLive(),true);assert.equal(c.api.poopReady(1),false);
 c.api.skip=true;assert.equal(c.api.farmLive(),false);assert.equal(c.api.poopReady(1),false);depth=2;assert.equal(c.api.poopReady(1),true);
 c.api.skip=false;c.api.live=-Infinity;depth=0;assert.equal(c.api.poopReady(1),false);depth=null;assert.equal(c.api.poopReady(1),true);
 assert.equal(c.api.poopReady(99),true);
});
test('똥은 발밑(원본 1px 뒤)에 놓고, 화면이 멈춰 있던 동안 눈 똥은 발 근처 안쪽 칸에 흩는다',()=>{
 const c=helpers(p=>p.x===100&&p.y===199?2:(p.x>100?2:1));
 c.api.dropPoop(1,true);assert.deepEqual({...c.view.poops[0]},{uid:1,cageId:'c',x:100,y:199});
 c.api.dropPoop(1,false);const q=c.view.poops[1];assert.ok(q.x>100&&q.y>=204);
 // 근처가 모두 가장자리면 발밑
 const d=helpers(()=>1);d.api.dropPoop(1,false);assert.deepEqual({x:d.view.poops[0].x,y:d.view.poops[0].y},{x:100,y:199});
});
test('육성 화면: 쉬기 시작할 때 기회 한 번, 가장자리면 이번 쉬기는 넘기고 안쪽에서 쉬면 눈다',()=>{
 const src=fs.readFileSync('web/game.js','utf8'),a=src.indexOf('  function drawFarm('),b=src.indexOf('  // 오른쪽 아래 작은 지도:',a);
 const loop=src.slice(a,b);
 // 판정 조건과 순서
 assert.match(loop,/const resting = p\.motion === 'idle' && !dragging && !bouncing && !sleeping && !reactionState && !trainingActive &&/);
 assert.match(loop,/!d\.dying && !d\.isEgg && !hatching\.has\(d\.uid\) && !feeding\.has\(d\.uid\)/);
 assert.match(loop,/if \(!resting\) poopChance\.delete\(d\.uid\);\s*else if \(!poopChance\.has\(d\.uid\)\) poopChance\.set\(d\.uid, true\);/);
 assert.match(loop,/if \(poopSpotOk\(p\)\) poopsNow\.push\(d\.uid\);\s*else poopChance\.set\(d\.uid, false\);/);
 assert.match(loop,/const r = C\.poopNow\(save, uid\);/);
 assert.equal((src.match(/C\.tickFarm\([^;]*'animation', poopReady, autoCareCtx\(\)\)/g)||[]).length,2);
});
