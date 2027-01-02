const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function setup(){
 const noop=()=>{},notes=[],canvas={width:960,height:560,setPointerCapture:noop,getBoundingClientRect:()=>({left:100,top:50,width:480,height:280})};
 const ctx=vm.createContext({window:{},ropeArt:null,ropeTrail:()=>null,ropeLook:()=>null,hunt:null,huntPractice:null,AREA:{x0:24,y0:24,x1:1000,y1:1000},HUNT_ZOOM:{min:1,max:3},ROPE_BODY_Y:15,BOUND_RUN_SPEED:38,
  canvas,document:{hidden:false},paused:false,mailOpen:false,dayEnding:false,performance:{now:()=>0},$:()=>({classList:{toggle:noop}}),refreshGear:noop,render:noop,persist:noop,log:noop,toast:noop,huntNote:s=>notes.push(s),
  wildRopePoint:w=>({x:w.x,y:w.y-15}),huntMinimapBox:()=>null,wireGear:()=>null,wireMode:()=>ctx.hunt.tool==='wire',wildSpriteHit:(w,p)=>Math.hypot(p.x-w.x,p.y-(w.y-15))<30,SPRITE_BY_NAME:{},animations:{duration:()=>0.6}});
 vm.runInContext(fs.readFileSync('web/core.js','utf8'),ctx);
 vm.runInContext('globalThis.C=ChampCore;globalThis.save=C.freshSave(0);save.clock=540;globalThis.huntKeys=new Set();',ctx);
 const src=fs.readFileSync('web/game.js','utf8');
 for(const [start,end] of [['  // 로프가 감기면 자던','  // 아이템 대미지('],['  function huntMapPoint(','  function spawnWild('],['  function setTool(','  // 사냥 장비'],['  function crosses(','  // 로프를 감는다'],['  // 로프를 감는다','  // 미니맵:'],['  function huntPanPointer(','  function huntMinimapBox('],['  function huntWheel(','  function drawHunt(']]){
  const a=src.indexOf(start),b=src.indexOf(end,a);assert.ok(a>0&&b>a,start);vm.runInContext(src.slice(a,b),ctx);
 }
 ctx.hunt={tool:'rope',cam:{x:200,y:300},size:{w:1024,h:1024},zoom:2,view:{x:0,y:0},trail:[],wilds:[],wires:[],baits:[],traps:[],fx:[],respawn:1000,notes:[],carried:0};
 const event=(x,y,extra={})=>({clientX:100+x/2,clientY:50+y/2,pointerId:1,button:0,buttons:1,preventDefault:noop,...extra});
 return {ctx,notes,event};
}
test('손 떼기 마지막 좌표를 카메라/축소 화면에 맞춰 로프 끝에 적용한다',()=>{
 const {ctx:c,event:e}=setup(),w={id:'깜몬',x:300,y:415,bound:6};c.hunt.wilds=[w];
 c.huntPointer('down',e(200,200));assert.equal(c.hunt.pull.w,w);
 c.huntPointer('up',e(360,280));assert.equal(w.anchor.x,380);assert.equal(w.anchor.y,440);assert.equal(c.hunt.pull,null);
});
test('잡은 로프 끝은 포인터 이동 없이 확대/가장자리 스크롤 중에도 같은 화면 위치를 따른다',()=>{
 const {ctx:c,event:e}=setup(),w={id:'깜몬',x:300,y:415,bound:6};c.hunt.wilds=[w];c.huntPointer('down',e(200,200));
 c.huntWheel({...e(400,280),deltaY:-200});
 const check=()=>{const p=c.huntToWorld(c.hunt.lastScreen);assert.ok(Math.abs(w.anchor.x-p.x)<1e-8);assert.ok(Math.abs(w.anchor.y-p.y)<1e-8);};check();
 c.hunt.lastScreen={x:950,y:280};const before=c.hunt.cam.x;c.huntScroll(.1);assert.ok(c.hunt.cam.x>before);check();
 c.huntKeys.add('ArrowDown');c.huntScroll(.1);check();
});
test('취소된 닫힌 로프/와이어는 감거나 설치하지 않고 재고도 보존한다',()=>{
 for(const tool of ['rope','wire']){
  const {ctx:c,event:e}=setup();c.hunt.tool=tool;const before=c.save.wires;
  c.huntPointer('down',e(100,100));for(let i=0;i<12;i++)c.huntPointer('move',e(100+50*Math.cos(i/11*Math.PI*2),100+50*Math.sin(i/11*Math.PI*2)));
  c.huntPointer('cancel',{preventDefault(){}});
  assert.equal(c.hunt.drawing,false);assert.equal(c.hunt.trail.length,0);assert.equal(c.hunt.lastScreen,null);assert.equal(c.hunt.wires.length,0);assert.equal(c.save.wires,before);
 }
});
test('도구 전환은 그리던 선·당기기·화면 끌기를 취소하며 이미 감은 로프는 유지한다',()=>{
 const {ctx:c}=setup(),w={bound:6,anchor:{x:320,y:420}};
 Object.assign(c.hunt,{drawing:true,trail:[{x:10,y:10}],pull:{w},pan:{x:1},lastScreen:{x:20,y:30}});
 c.setTool('wire');assert.equal(c.hunt.trail.length,0);assert.equal(c.hunt.pull,null);assert.equal(c.hunt.pan,null);assert.equal(w.bound,6);assert.equal(w.anchor.x,320);
});
test('실제 로프 체력 감소→기절→클릭 포획은 한 번만 등록되고 카드 용량 실패도 소비하지 않는다',()=>{
 const {ctx:c,event:e}=setup();c.hunt.cam=null;c.hunt.terrain={width:128,height:128,tileSize:8,cells:new Uint8Array(128*128)};
 const w={id:'깜몬',x:350,y:400,hp:.001,max:1,bound:6,boundMax:6,anchor:{x:290,y:385},vx:0,vy:0,stun:10,flash:0};c.hunt.wilds=[w];
 // 원본: 펜을 떼면 로프 판정이 멈춘다(느슨함) → 체력 그대로
 c.huntTick(.1);assert.equal(w.ko,undefined);assert.equal(w.hp,.001);assert.equal(w.ropeZone,'slack');
 // 로프를 누르고 있으면(당기기) 거리 판정으로 체력이 깎여 기절
 c.hunt.pull={w,to:w.anchor};
 c.huntTick(.1);assert.equal(w.ko,true);assert.equal(w.hp,0);assert.equal(w.bound,0);c.hunt.pull=null;
 const count=c.save.digimon.length;c.huntPointer('down',e(w.x,w.y-15));assert.equal(c.save.digimon.length,count+1);const carried=c.hunt.carried;assert.ok(carried>0);
 c.huntPointer('down',e(w.x,w.y-15));assert.equal(c.save.digimon.length,count+1);assert.equal(c.hunt.carried,carried);
 const rejected={...w,gone:false,ko:true};c.hunt.wilds=[rejected];c.hunt.carried=c.save.memoryCard;
 c.huntPointer('down',e(rejected.x,rejected.y-15));assert.equal(c.save.digimon.length,count+1);assert.equal(c.hunt.carried,c.save.memoryCard);assert.equal(rejected.ko,false);
});

test('원본처럼 로프로 묶은 동안에는 화면 어디를 눌러도 그 지점이 로프 끝이 되고 새 고리를 그리지 않는다',()=>{
 const {ctx:c,event:e}=setup();
 const w={id:'깜몬',x:350,y:400,hp:5,max:5,bound:6,boundMax:6,anchor:{x:300,y:380},vx:0,vy:0};c.hunt.wilds=[w];
 c.huntPointer('down',e(100,100));
 assert.equal(c.hunt.pull?.w,w);assert.equal(c.hunt.drawing,false);
 const a0={...w.anchor};
 c.huntPointer('move',e(120,110));assert.notDeepEqual({...w.anchor},a0);
 c.huntPointer('up',e(120,110));assert.equal(c.hunt.pull,null);
 // 원본: 당기던 펜을 떼면 디지몬이 넘어진다(메시지 0x12 → 상태 10, 동작 15) — 그동안 도망치지 않는다
 assert.equal(w.tumble,0.6);
 // 넘어지며 약 10px 밀려난다 — 원본 기준점(+0x6C)이 지도 원점이라 원점에서 멀어지는 쪽 (0x2114CB8·0x2114D74). 도망치지는 않는다
 const x0=w.x,y0=w.y;c.huntTick(.1);
 const d=Math.hypot(w.x-x0,w.y-y0);assert.ok(d>9.5&&d<10.1,'약 10px');
 assert.ok(Math.abs((w.x-x0)/d-350/Math.hypot(350,400))<1e-6,'원점에서 멀어지는 방향');
 assert.ok(Math.abs(w.tumble-.5)<1e-9);
 // 묶인 디지몬이 없으면 보통처럼 고리를 그린다
 w.bound=0;c.huntPointer('down',e(100,100));assert.equal(c.hunt.pull,null);assert.equal(c.hunt.drawing,true);
});

test('원·삼각형·교차 고리는 점 개수에 관계없이 닫힌 내부만 묶고 손을 뗀 곳에 로프 끝을 남긴다',()=>{
 for(const trail of [
  Array.from({length:13},(_,i)=>[300+80*Math.cos(i*Math.PI/6),240+70*Math.sin(i*Math.PI/6)]),
  [[230,310],[300,150],[385,310],[230,310]],
  [[200,180],[400,180],[400,320],[240,320],[240,140]],
 ]){
  const {ctx:c,event:e}=setup(),w={id:'깜몬',x:350,y:435},outside={id:'깜몬',x:310,y:414};
  c.hunt.wilds=[w,outside];
  c.huntPointer('down',e(...trail[0]));
  for(const p of trail.slice(1,-1))c.huntPointer('move',e(...p));
  c.huntPointer('up',e(...trail.at(-1)));
  assert.ok(w.bound>0,JSON.stringify(trail));
  assert.equal(outside.bound,undefined);
  assert.ok(Math.abs(w.anchor.x-(200+trail.at(-1)[0]/2))<1e-7);
  assert.ok(Math.abs(w.anchor.y-(300+trail.at(-1)[1]/2))<1e-7);
 }
});

test('열린 선은 묶지 않고 시작점에서 조금 어긋난 닫힌 고리는 허용한다',()=>{
 for(const [end,bound] of [[[268,288],false],[[236,314],true]]){
  const {ctx:c,event:e}=setup(),w={id:'깜몬',x:350,y:435};
  c.hunt.wilds=[w];
  c.huntPointer('down',e(230,310));
  c.huntPointer('move',e(300,150));
  c.huntPointer('move',e(385,310));
  c.huntPointer('up',e(...end,{pointerType:'mouse'}));
  assert.equal(!!w.bound,bound,JSON.stringify(end));
 }
});

test('래피드 건은 누른 포인터만 따라가고 손을 떼거나 취소하면 연사를 멈춘다',()=>{
 const {ctx:c,event:e}=setup(),select={value:'rapid1'},fires=[];
 c.$=id=>id==='#gear-select'?select:{open:false};
 c.save.gear.rapid1=5;
 c.hunt.tool='gear';
 c.useGearAt=p=>{fires.push(p);c.save.gear.rapid1--;};
 c.huntPointer('down',e(160,180));
 assert.equal(fires.length,1);
 c.huntPointer('move',e(200,220,{pointerId:3}));
 c.tickRapidShot(true);
 assert.equal(fires[1].x,280);
 c.huntPointer('move',e(260,240));
 c.tickRapidShot(true);
 assert.equal(fires[2].x,330);
 c.huntPointer('up',e(260,240));c.tickRapidShot(true);
 assert.equal(fires.length,3);
 c.huntPointer('down',e(260,240));c.huntPointer('cancel',e(260,240));c.tickRapidShot(true);
 assert.equal(fires.length,4);
 c.huntPointer('down',e(260,240));c.tickRapidShot(true);
 assert.equal(fires.length,5);assert.equal(c.hunt.rapidShot,null);
});
// 원본 기절 회복 (형규 지정 2026-12-16): 5초(2027-01-02, 예전 2.5초 0x02115474) 뒤 회복 시작, 50%에서 깨어나 평소처럼(0x021153B8), 80%까지 회복(0x0210FD8C)
test('기절한 야생 디지몬은 5초 기다린 뒤 회복해 50%에서 깨어나고, 깨어난 뒤에도 80%까지 회복한다',()=>{
 const {ctx:c,notes}=setup();c.hunt.cam=null;c.hunt.terrain={width:128,height:128,tileSize:8,cells:new Uint8Array(128*128)};
 const noop=()=>{};Object.assign(c,{wildSleepMax:()=>10,lureTakes:()=>false,eatLoopSeconds:()=>1,itemHit:()=>false,huntGroundLine:()=>true});
 const w={id:'깜몬',x:350,y:400,hp:0,max:120,ko:true,koTime:0,vx:0,vy:0,stun:0,flash:0,bound:0};c.hunt.wilds=[w];
 for(let i=0;i<49;i++)c.huntTick(.1);assert.equal(w.hp,0);assert.equal(w.ko,true);
 let t=0;while(w.ko&&t<600){c.huntTick(.1);t++;}
 assert.equal(w.ko,false);assert.equal(w.recovering,true);assert.ok(w.hp>=60-1e-9&&w.hp<61.3,'실제 HP 단위로 초당 12씩 회복해 50%(60)에서 깨어난다');assert.ok(notes.some(n=>n.includes('정신을 차렸다')));
 assert.ok(!w.runAway,'예전 웹판처럼 뛰어 달아나지 않는다');
 t=0;while(w.recovering&&t<600){c.huntTick(.1);t++;}
 assert.equal(w.recovering,false);assert.ok(Math.abs(w.hp-96)<1e-9);
});

test('야생 디지몬은 출현 때 만든 개체의 HP를 체력으로 쓰고, 잡으면 그 개체가 그대로 온다 (원본 overlay9_0 0x211DDA0)',()=>{
 const noop=()=>{};
 const ctx=vm.createContext({window:{},Math,globalThis:null,huntPractice:null});ctx.globalThis=ctx;
 vm.runInContext(fs.readFileSync('web/core.js','utf8'),ctx);
 vm.runInContext('globalThis.C=ChampCore;globalThis.save={...C.freshSave(0),memoryCard:99};',ctx);
 Object.assign(ctx,{AREA:{x0:0,y0:0,x1:1000,y1:1000},renderHuntCard:noop,huntNote:noop,log:noop,toast:noop,render:noop,persist:noop,digi:()=>null,
  hunt:{view:{x:0,y:0},spawnPoints:[{x:100,y:100}],carried:0,caught:[],night:false}});
 const src=fs.readFileSync('web/game.js','utf8');
 ctx.flyToCard=()=>{}; for(const [a,b] of [['  function spawnWild(','  function startHunt('],['  function captureFainted(','  // ---- 사냥 중 메모리 카드']])vm.runInContext(src.slice(src.indexOf(a),src.indexOf(b)),ctx);
 const w=vm.runInContext("spawnWild({id:'다이나 초원'},'아구몬')",ctx);
 assert.equal(w.max,w.wild.stats.hp);assert.equal(w.hp,w.max);assert.ok(w.max>5,'예전 세대별 1~5칸이 아니다');
 assert.equal(w.personality,w.wild.personality);
 ctx.w=w;vm.runInContext('captureFainted(w)',ctx);
 const got=vm.runInContext('save.digimon[save.digimon.length-1]',ctx);
 assert.equal(JSON.stringify(got.stats),JSON.stringify(w.wild.stats));assert.equal(got.personality,w.wild.personality);
});

// 형규 제보 2027-01-02: 자는 디지몬에 로프를 감으면 '도망간다'고 나오면서 그대로 자고 있었다.
// 원본은 어떤 상태든 판정 맨 앞에서 로프 메시지 0x23을 받아 잠깐 튀어 오르고(상태 6) 바로 달아난다(상태 8).
function roped(patch){
 const s=setup(),c=s.ctx,w={id:'깜몬',x:350,y:435,hp:100,max:100,vx:0,vy:0,flash:0,bound:0,stun:0,stunKind:'',...patch};
 c.hunt.cam=null;c.hunt.terrain={width:128,height:128,tileSize:8,cells:new Uint8Array(128*128)};c.hunt.wilds=[w];c.hunt.escape=null;
 Object.assign(c,{huntGroundMove:(from,to)=>({x:to.x,y:to.y,path:[from,to]}),escapeWild(){}});
 if(patch.trapped)c.hunt.traps=[patch.trapped];if(patch.stuckWire)c.hunt.wires=[patch.stuckWire];
 const loop=Array.from({length:25},(_,i)=>({x:350+60*Math.cos(i/24*Math.PI*2),y:420+60*Math.sin(i/24*Math.PI*2)}));
 assert.ok(c.wrapRope(loop,20));assert.ok(w.bound>0);
 return {c,w,...s};
}
for(const [name,patch] of Object.entries({
 '자던':{stun:15,stunKind:'수면'},'마비된':{stun:25,stunKind:'마비'},'감전된':{stun:.4,stunKind:'감전',spark:true},
 '마그넷 와이어에 붙은':{stun:.1,stunKind:'달라붙음',stuckWire:{a:{},b:{}}},'샷에 멈춘':{stun:3},'눈가리기에 걸린':{stun:12,stunKind:'눈가리기'}}))
 test(`${name} 디지몬도 로프가 감기면 바로 깨어 달아난다`,()=>{
  const {c,w}=roped(patch),x0=w.x,y0=w.y;
  assert.equal(w.stun,0);assert.equal(w.stunKind,'');assert.ok(w.startle>0&&w.startle<.2);
  for(let i=0;i<30;i++)c.huntTick(1/60);
  assert.equal(w.startle,0);assert.equal(w.stun,0);
  assert.ok(Math.hypot(w.x-x0,w.y-y0)>5,'0.5초 안에 달아나기 시작');
 });
test('함정에 붙잡힌 디지몬은 로프를 감아도 함정 안에 그대로 있다',()=>{
 const trap={g:{kind:'trap'},x:350,y:435,left:Infinity},{c,w}=roped({stun:.1,stunKind:'포획',trapped:trap}),x0=w.x;
 for(let i=0;i<30;i++)c.huntTick(1/60);
 assert.equal(w.x,x0);assert.equal(w.stunKind,'포획');
});
test('묶인 디지몬을 샷으로 멈추면 그 시간만 멈췄다가 다시 달아난다',()=>{
 const {c,w}=roped({});for(let i=0;i<12;i++)c.huntTick(1/60);
 w.stun=.3;const x0=w.x,y0=w.y;for(let i=0;i<10;i++)c.huntTick(1/60);
 assert.equal(Math.hypot(w.x-x0,w.y-y0),0);
 for(let i=0;i<40;i++)c.huntTick(1/60);
 assert.equal(w.stun,0);assert.ok(Math.hypot(w.x-x0,w.y-y0)>3);
});
