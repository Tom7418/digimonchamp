const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function setup(saved,rng,limit){
 const noop=()=>{},nodes={},toolbar={classList:{toggle:noop},scrollIntoView:noop,querySelector:k=>nodes[k]??=( {} ),querySelectorAll:()=>[]};
 const math=Object.create(Math);if(rng)math.random=rng;
 const window={},ctx=vm.createContext({Math:math,window,document:{createElement:()=>toolbar},Image:function(){},crypto:{randomUUID:()=> 'new'}});
 for(const f of ['assets/facilities/terrain.js','cage-layout.js','cage-editor.js'])vm.runInContext(fs.readFileSync('web/'+f,'utf8'),ctx);
 const events={},box={left:80,top:40,width:480,height:280};
 const canvas={style:{},closest:()=>({after:noop}),addEventListener:(k,f)=>events[k]=f,getBoundingClientRect:()=>box,setPointerCapture:noop};
 const state=saved??{layoutVersion:6,layout:[{id:'clinic',kind:'clinic',q:1,r:1,rotation:0},{id:'field',kind:'cm02',q:2,r:2,rotation:0}],team:[],selected:0};
 if(limit!==undefined)window.CageLayout.space=limit;
 const board=window.createCageEditor(canvas,()=>state,noop,noop,()=>false);
 if(!saved){const p=board.center(0,0);state.team=[{uid:1,...p,target:p.x,cage:'free',cageId:null}];}
 const drawCtx=new Proxy({}, {get:()=>noop});
 const draw=()=>board.draw(drawCtx);
 const event=p=>({pointerId:1,clientX:box.left+(p.x-board.cam.x)*board.zoom*box.width/960,clientY:box.top+(p.y-board.cam.y)*board.zoom*box.height/560});
 // 놓으면 들어 올린 높이(board.THROW_DROP)만큼 떨어지므로 그만큼 위에서 놓고, 떨어지기가 끝날 때까지 진행한다
 const land=()=>{for(let i=0;i<400&&board.isThrown(state.team[0].uid);i++){board.advance(1/60);draw();}};
 const drop=point=>{const p=state.team[0],h=board.THROW_DROP;canvas.onpointerdown(event({x:p.x,y:p.y-25}));canvas.onpointermove(event({x:point.x,y:point.y-25-h}));draw();canvas.onpointerup(event({x:point.x,y:point.y-25-h}));draw();land();};
 return {state,board,canvas,events,draw,event,drop,land,nodes};
}
const settle=s=>{for(let i=0;i<1000&&s.board.isBouncing(s.state.team[0].uid);i++){s.board.advance(.05);s.draw();}assert.equal(s.board.isBouncing(s.state.team[0].uid),false);};
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);
test('케이지의 매 프레임 위치 복원 뒤에도 자율 이동 목표가 유지되어 계속 걷는다',()=>{
 const s=setup(undefined,()=>.25),c=s.board.center(1,1);s.drop(c);const p=s.state.team[0];
 for(let i=0;i<20;i++){s.draw();s.board.roamPet(p,.1);}
 assert.ok(Math.abs(p.y-c.y)>20);assert.equal(p.cageId,'clinic');assert.ok(s.board.canMove(p,p));
 const saved=setup(JSON.parse(JSON.stringify(s.state)));saved.draw();near(p.x,saved.state.team[0].x);near(p.y,saved.state.team[0].y);
});
test('자율 이동은 단일/여러 칸 케이지와 회전 후에도 벽과 이웃 시설을 넘지 않는다',()=>{
 let seed=42;const rng=()=>((seed=(seed*1664525+1013904223)>>>0)/2**32);
 for(const [q,r,id] of [[1,1,'clinic'],[2,2,'field']]){
  const s=setup(undefined,rng);s.drop(s.board.center(q,r));const p=s.state.team[0],start={x:p.x,y:p.y};
  for(let i=0;i<900;i++){s.draw();s.board.roamPet(p,.1);assert.equal(p.cageId,id);assert.ok(s.board.canMove(p,p));}
  assert.ok(Math.hypot(p.x-start.x,p.y-start.y)>5);
  s.state.layout.find(c=>c.id===id).rotation=1;
  for(let i=0;i<50;i++){s.draw();s.board.roamPet(p,.1);assert.ok(s.board.canMove(p,p));}
 }
});
test('일시정지·편집·드래그·튕기는 중에는 자율 이동이 위치를 덮어쓰지 않는다',()=>{
 const s=setup(undefined,()=>.25),c=s.board.center(1,1);s.drop(c);const p=s.state.team[0];
 const unchanged=dt=>{const old={x:p.x,y:p.y};assert.equal(s.board.roamPet(p,dt),false);near(p.x,old.x);near(p.y,old.y);};
 unchanged(0);s.nodes['#edit-cages'].onclick();unchanged(.1);s.nodes['#edit-cages'].onclick();
 s.canvas.onpointerdown(s.event({x:p.x,y:p.y-25}));unchanged(.1);s.canvas.onpointercancel();
 s.drop({x:c.x-400,y:c.y});unchanged(.1);settle(s);assert.equal(s.board.roamPet(p,.1),true);
});
// 바닥 높이가 같은 수평 경로에서 실제 그린 좌표의 착지 극점을 찾는다.
function hops(s,origin){
 s.drop(origin);const p=s.state.team[0],samples=[{x:p.x,y:p.y}];
 for(let i=0;i<4000&&s.board.isBouncing(p.uid);i++){s.board.advance(.005);s.draw();samples.push({x:p.x,y:p.y});}
 assert.equal(s.board.isBouncing(p.uid),false);
 const landings=[samples[0]];
 for(let i=1;i<samples.length-1;i++)if(samples[i].y>samples[i-1].y&&samples[i].y>=samples[i+1].y)landings.push(samples[i]);
 landings.push(samples.at(-1));return landings;
}
test('먼 공터는 여러 번 착지하며 한 번의 이동 거리가 제한되고 난수에 따라 달라진다',()=>{
 const runs=[0,1].map(random=>{const s=setup(undefined,()=>random),c=s.board.center(1,1),landings=hops(s,{x:c.x-550,y:c.y});
  assert.equal(s.state.team[0].cageId,'clinic');assert.ok(landings.length>=4);
  for(let i=1;i<landings.length;i++)assert.ok(landings[i].x-landings[i-1].x<=94,'한 번에 먼 거리를 건너뛰지 않는다');
  assert.ok(s.board.canMove(s.state.team[0],s.state.team[0]));return landings;
 });
 assert.ok(Math.abs(runs[0][1].x-runs[0][0].x-(runs[1][1].x-runs[1][0].x))>20);
});
test('케이지 바로 옆에 놓아도 최소 세 번 튕기고 일시정지는 중간 점프를 보존한다',()=>{
 const s=setup(undefined,()=>.5),c=s.board.center(1,1),landings=hops(s,{x:c.x-130,y:c.y});assert.ok(landings.length>=4);
 s.drop({x:c.x-400,y:c.y});s.board.advance(.1);s.draw();const p=s.state.team[0],point={x:p.x,y:p.y};
 for(let i=0;i<10;i++){s.board.advance(0);s.draw();near(p.x,point.x);near(p.y,point.y);}
 settle(s);
});
test('튀는 중 목적 케이지를 옮겨도 새 위치로 들어가고 큰 시간 간격도 안전하게 마친다',()=>{
 const s=setup(undefined,()=>.5),c=s.board.center(1,1);s.drop({x:c.x-450,y:c.y});s.board.advance(.15);s.draw();
 const cage=s.state.layout[0];cage.q=2;cage.rotation=1;
 s.board.advance(30);s.draw();assert.equal(s.board.isBouncing(1),false);
 assert.equal(s.state.team[0].cageId,'clinic');assert.ok(s.board.canMove(s.state.team[0],s.state.team[0]));
 const p=s.state.team[0],reload=setup(JSON.parse(JSON.stringify(s.state)));reload.draw();near(p.x,reload.state.team[0].x);near(p.y,reload.state.team[0].y);
});
test('케이지 중앙 밖에 놓은 실제 발 위치를 매 프레임 보존한다',()=>{
 const s=setup(),c=s.board.center(1,1),point={x:c.x+65,y:c.y+35};s.drop(point);
 const p=s.state.team[0];assert.equal(p.cageId,'clinic');assert.equal(p.cage,'clinic');
 for(let i=0;i<5;i++)s.draw();near(p.x,point.x);near(p.y,point.y);near(p.target,point.x);
 // 같은 시설 안에서 다시 옮겨도 소속은 유지한다.
 s.drop({x:c.x-65,y:c.y+30});near(p.x,c.x-65);near(p.y,c.y+30);assert.equal(p.cageId,'clinic');
});
test('여러 칸 시설 안의 원하는 위치와 확대·이동된 화면 좌표를 보존한다',()=>{
 const s=setup();s.board.centerOn(900,600);
 s.events.wheel({...s.event(s.board.center(2,2)),deltaY:-600,preventDefault(){}});
 const c=s.board.center(2,3),point={x:c.x-70,y:c.y+20};s.drop(point);
 const p=s.state.team[0];assert.equal(p.cageId,'field');near(p.x,point.x);near(p.y,point.y);
 const reload=setup(JSON.parse(JSON.stringify(s.state)));reload.draw();near(reload.state.team[0].x,point.x);near(reload.state.team[0].y,point.y);
});
test('케이지 이동·회전 때 내부 위치를 따라가며 다른 디지몬에 의해 재정렬되지 않는다',()=>{
 const s=setup(),c=s.board.center(1,1);s.drop({x:c.x+40,y:c.y+20});
 s.state.team.push({uid:2,x:c.x-30,y:c.y+10,target:c.x-30,cage:'clinic',cageId:'clinic'});s.draw();
 const cage=s.state.layout[0];cage.q=2;cage.rotation=1;s.draw();const next=s.board.center(2,1),p=s.state.team[0];
 near(p.x,next.x+40*0.5-20*Math.sqrt(3)/2);near(p.y,next.y+40*Math.sqrt(3)/2+20*0.5);
});
test('드래그 취소는 원래 좌표를 복구하고 사육장 밖 드롭은 케이지로 튕긴다',()=>{
 const s=setup(),c=s.board.center(1,1);s.drop({x:c.x+50,y:c.y});
 const p=s.state.team[0],old={x:p.x,y:p.y};
 s.canvas.onpointerdown(s.event({x:p.x,y:p.y-25}));s.canvas.onpointermove(s.event({x:-500,y:-500}));s.draw();
 s.canvas.onpointercancel();s.draw();near(p.x,old.x);near(p.y,old.y);assert.equal(p.cageId,'clinic');
 s.drop({x:-500,y:-500});assert.equal(s.board.isBouncing(p.uid),true);assert.ok(p.cageId);
 settle(s);assert.ok(p.x>0);assert.ok(p.y>0);
});

test('케이지가 없는 옛 저장은 기본 케이지를 복원하고 내부의 자유로운 위치는 보존한다',()=>{
 const s=setup({layoutVersion:6,layout:[],team:[{uid:1,x:80,y:80,cageId:null,cage:'free'}],selected:0});
 assert.equal(s.state.layout.length,1);s.draw();const p=s.state.team[0];assert.equal(p.cageId,'start-basic');
 settle(s);const old={x:p.x,y:p.y};
 const reload=setup(JSON.parse(JSON.stringify(s.state)));reload.draw();near(reload.state.team[0].x,old.x);near(reload.state.team[0].y,old.y);
 const c=s.state.layout[0];p.cageId=c.id;p.cagePosition=null;p.x=s.board.center(c.q,c.r).x-55;p.y=s.board.center(c.q,c.r).y+40;
 s.draw();near(p.x,s.board.center(c.q,c.r).x-55);near(p.y,s.board.center(c.q,c.r).y+40);
});

test('고르지 않은 디지몬은 바닥을 눌러도 움직이지 않고, 다시 누르면 선택이 풀린다',()=>{
 const s=setup(),c=s.board.center(1,1),p=s.state.team[0],start={x:p.x,y:p.y},point={x:c.x+60,y:c.y};
 s.canvas.onpointerdown(s.event(point));s.canvas.onpointerup(s.event(point));
 near(p.x,start.x);near(p.y,start.y);assert.equal(p.cageId,null);assert.equal(s.state.pickedUid,null);
 const tap=()=>{s.canvas.onpointerdown(s.event({x:p.x,y:p.y-25}));s.canvas.onpointerup(s.event({x:p.x,y:p.y-25}));};
 tap();assert.equal(s.state.pickedUid,p.uid);
 tap();assert.equal(s.state.pickedUid,null);
 s.canvas.onpointerdown(s.event(point));s.canvas.onpointerup(s.event(point));near(p.x,start.x);assert.equal(p.cageId,null);
});
test('선택 후 바닥 클릭은 선택만 해제하고 실제 드래그만 마지막 좌표로 이동한다',()=>{
 const s=setup(),c=s.board.center(1,1),p=s.state.team[0],point={x:c.x+60,y:c.y};
 const original={x:p.x,y:p.y};s.state.pickedUid=p.uid;
 s.canvas.onpointerdown(s.event(point));s.canvas.onpointerup(s.event(point));s.draw();
 near(p.x,original.x);near(p.y,original.y);assert.equal(s.state.pickedUid,null);
 s.drop(point);
 const end={x:c.x-60,y:c.y+20};
 s.canvas.onpointerdown(s.event({x:p.x,y:p.y-25}));
 // 마지막 move 이벤트가 생략되어도 실제 놓은 위치를 사용한다(그 아래로 떨어져 착지).
 s.canvas.onpointerup(s.event({x:end.x,y:end.y-25-s.board.THROW_DROP}));s.draw();s.land();near(p.x,end.x);near(p.y,end.y);
 const free=s.board.center(0,0),empty={x:free.x+50,y:free.y};
 s.canvas.onpointerdown(s.event(empty));s.canvas.onpointerup(s.event(empty));s.draw();
 near(p.x,end.x);near(p.y,end.y);assert.equal(p.cageId,'clinic');assert.equal(s.board.isBouncing(p.uid),false);assert.equal(s.state.pickedUid,null);
});

test('다른 디지몬 클릭은 그 개체를 선택하며 이전 선택 개체를 이동시키지 않는다',()=>{
 const s=setup(),c=s.board.center(1,1);s.drop({x:c.x-50,y:c.y});const first=s.state.team[0];
 s.state.team.push({uid:2,x:c.x+50,y:c.y,cageId:'clinic',cage:'clinic'});s.draw();s.state.pickedUid=first.uid;
 const old={x:first.x,y:first.y},second=s.state.team[1],point={x:second.x,y:second.y-25};
 s.canvas.onpointerdown(s.event(point));s.canvas.onpointerup(s.event(point));s.draw();
 assert.equal(s.state.pickedUid,2);assert.equal(s.state.selected,1);near(first.x,old.x);near(first.y,old.y);near(second.x,c.x+50);
 const blank=s.board.center(0,0);s.canvas.onpointerdown(s.event(blank));s.canvas.onpointerup(s.event(blank));s.draw();
 assert.equal(s.state.pickedUid,null);near(first.x,old.x);near(second.x,c.x+50);
});

test('틈에 놓으면 가까운 케이지 내부로 튕기고 일시정지·재접속·착지를 보존한다',()=>{
 const s=setup(),c=s.board.center(0,0),gap={x:c.x+60,y:c.y+20};s.drop(gap);const p=s.state.team[0];
 assert.equal(p.cageId,'clinic');assert.equal(s.board.isBouncing(p.uid),true);near(p.x,gap.x);
 s.board.advance(0);s.draw();near(p.x,gap.x);
 const reload=setup(JSON.parse(JSON.stringify(s.state)));reload.draw();assert.equal(reload.state.team[0].cageId,'clinic');
 s.board.advance(0.2);s.draw();assert.notEqual(p.x,gap.x);
 s.board.advance(0.2);s.draw();assert.equal(s.board.isBouncing(p.uid),true);settle(s);
 assert.ok(Math.hypot(p.x-s.board.center(1,1).x,p.y-s.board.center(1,1).y)<140);
 near(p.x,reload.state.team[0].x);near(p.y,reload.state.team[0].y);
});
test('자율 이동은 케이지 밖·다른 케이지 관통을 막고 내부 여러 칸 이동은 허용한다',()=>{
 const s=setup(),inside=s.board.center(2,2);s.drop(inside);const p=s.state.team[0];
 assert.equal(s.board.movePet(p,s.board.center(2,3)),true);
 assert.equal(s.board.canMove(p,s.board.center(0,0)),false);
 const old={x:p.x,y:p.y};assert.equal(s.board.movePet(p,s.board.center(0,0)),false);near(p.x,old.x);near(p.y,old.y);
 p.cageId=null;p.cage='free';p.x=s.board.center(1,1).x-180;p.y=s.board.center(1,1).y;
 assert.equal(s.board.canMove(p,{x:p.x+360,y:p.y}),false); // 끝점만 보면 통과 가능한 선분도 차단
});

test('시설 안에 생성되거나 옛 저장의 소속이 비어 있는 개체는 내부 이동과 먹기가 가능하도록 복구한다',()=>{
 const s=setup(),p=s.state.team[0],c=s.board.center(1,1);p.x=c.x;p.y=c.y;
 s.draw();assert.equal(p.cageId,'clinic');assert.equal(s.board.movePet(p,{x:c.x+30,y:c.y}),true);
 assert.equal(s.board.canMove(p,s.board.center(0,0)),false);
});

test('케이지 이동·회전에 고기·상한 고기·프로틴·똥·추가 물건이 따라가고 재접속 뒤에도 유지한다',()=>{
 const s=setup(),c=s.board.center(1,1),other=s.board.center(2,2);
 const meat={kind:'meat',x:c.x+25,y:c.y+20,remaining:70},pill={kind:'pill',x:c.x-20,y:c.y},poop={uid:1,x:c.x,y:c.y+30};
 const rotten={kind:'rotten',x:c.x+15,y:c.y-20},placed={kind:'future-item',x:c.x-10,y:c.y-15};
 const unmoved={kind:'meat',x:other.x,y:other.y};s.state.foods=[meat,pill,rotten,unmoved];s.state.poops=[poop];s.state.floorItems=[placed];
 s.board.attachFloorItem(rotten);assert.equal(rotten.cageId,'clinic');
 s.nodes['#edit-cages'].onclick();
 s.canvas.onpointerdown(s.event(c));const next=s.board.center(2,1);s.canvas.onpointermove(s.event(next));s.canvas.onpointerup(s.event(next));
 near(meat.x,next.x+25);near(meat.y,next.y+20);assert.equal(meat.remaining,70);near(pill.x,next.x-20);near(poop.y,next.y+30);
 near(unmoved.x,other.x);near(unmoved.y,other.y);near(rotten.x,next.x+15);near(rotten.y,next.y-20);near(placed.x,next.x-10);near(placed.y,next.y-15);
 s.nodes['#rotate-cage'].onclick();near(meat.x,next.x+25*0.5-20*Math.sqrt(3)/2);near(meat.y,next.y+25*Math.sqrt(3)/2+20*0.5);
 near(rotten.x,next.x+15*0.5+20*Math.sqrt(3)/2);near(placed.y,next.y-10*Math.sqrt(3)/2-15*0.5);
 const reload=setup(JSON.parse(JSON.stringify(s.state)));reload.draw();near(reload.state.foods[0].x,meat.x);near(reload.state.foods[2].x,rotten.x);
 reload.nodes['#edit-cages'].onclick();reload.canvas.onpointerdown(reload.event(next));const end=reload.board.center(1,1);reload.canvas.onpointermove(reload.event(end));reload.canvas.onpointerup(reload.event(end));near(reload.state.foods[2].x,rotten.x+end.x-next.x);
});

test('케이지 밖 자유 개체는 가까운 시설로 튕기며 이동 명령으로 빈 곳을 돌아다니지 않는다',()=>{
 const s=setup(),p=s.state.team[0],nearField=s.board.center(2,2);p.x=nearField.x+600;p.y=nearField.y;
 assert.equal(s.board.canMove(p,{x:p.x+10,y:p.y}),false);
 s.draw();assert.equal(p.cageId,'field');assert.equal(s.board.isBouncing(p.uid),true);near(p.x,nearField.x+600);
 settle(s);assert.equal(s.board.canMove(p,{x:p.x,y:p.y}),true);
});
test('철거한 케이지의 디지몬은 다른 케이지로 이동하고 마지막 케이지는 철거되지 않는다',()=>{
 const s=setup();s.drop(s.board.center(1,1));s.nodes['#edit-cages'].onclick();
 s.canvas.onpointerdown(s.event(s.board.center(1,1)));s.canvas.onpointerup(s.event(s.board.center(1,1)));
 s.nodes['#remove-cage'].onclick();s.draw();const p=s.state.team[0];assert.equal(s.state.layout.length,1);assert.equal(p.cageId,'field');assert.equal(s.board.isBouncing(p.uid),true);
 s.canvas.onpointerdown(s.event(s.board.center(2,2)));s.canvas.onpointerup(s.event(s.board.center(2,2)));
 s.nodes['#remove-cage'].onclick();assert.equal(s.state.layout.length,1);
});


test('옛시작배치이전은기본왼쪽위·양호실옆으로옮기고디지몬과먹이를같이이동한다',()=>{
 const ref=setup(),old=ref.board.center(1,2);
 const raw={layoutVersion:6,layout:[{id:'start-basic',kind:'free',q:1,r:2,rotation:0},{id:'start-clinic',kind:'clinic',q:0,r:0,rotation:0},{id:'start-field',kind:'cm02',q:2,r:1,rotation:0}],team:[{uid:1,x:old.x,y:old.y,cageId:'start-basic',cage:'free'}],foods:[{x:old.x+10,y:old.y,cageId:'start-basic'}],poops:[]};
 const s=setup(raw,undefined,14),basic=s.state.layout.find(c=>c.id==='start-basic'),clinic=s.state.layout.find(c=>c.id==='start-clinic'),point=s.board.center(0,0);
 assert.equal(basic.q,0);assert.equal(basic.r,0);assert.equal(clinic.q,2);assert.equal(clinic.r,0);
 near(s.state.team[0].x,point.x);near(s.state.team[0].y,point.y);near(s.state.foods[0].x,point.x+10);
 const copy=JSON.stringify(s.state.layout);s.board.reset();assert.equal(JSON.stringify(s.state.layout),copy);assert.ok(s.state.rankAreaBackup);
});

test('한도초과배치는시설과바닥물품을잃지않고보관한다',()=>{
 const ref=setup(),p=ref.board.center(4,4),layout=[{id:'basic',kind:'free',q:0,r:0,rotation:0}];
 for(let i=0;i<15;i++)layout.push({id:'c'+i,kind:'clinic',q:4,r:4,rotation:0});
 const raw={layoutVersion:6,layout,team:[],foods:[{...p,cageId:'c14'}],poops:[]},s=setup(raw,undefined,14);
 assert.equal(s.state.layout.length+s.state.storedCages.length,16);assert.equal(s.state.foods.length,1);
 assert.ok(s.state.layout.reduce((n,c)=>n+(c.kind==='free'?4:1),0)<=14);
});

test('던지기: 들고 움직인 속도로 날아가 원작처럼 떨어지고 튕기며, 땅에 닿을 때마다 착지 알림을 준다',()=>{
 const s=setup(),c=s.board.center(2,2);s.drop(c);const p=s.state.team[0];
 const lands=[],throwsUp=[];s.board.onLand=(uid,up)=>lands.push(up);s.board.onThrow=(uid,up)=>throwsUp.push(up);
 // 집고 오른쪽 위로 빠르게 휘두른 뒤 놓는다(손끝 이동은 1/60초 프레임마다 반영)
 s.canvas.onpointerdown(s.event({x:p.x,y:p.y-25}));
 let x=p.x,y=p.y-25-s.board.THROW_DROP;
 for(let i=0;i<4;i++){x+=24;y-=10;s.canvas.onpointermove(s.event({x,y}));s.board.advance(1/60);s.draw();}
 const release={x:p.x,y:p.y};s.canvas.onpointerup(s.event({x,y}));
 assert.equal(s.board.isThrown(p.uid),true);assert.deepEqual(throwsUp,[true]);assert.equal(s.board.throwPose(p.uid),'hurt');
 s.land();
 assert.equal(s.board.isThrown(p.uid),false);assert.ok(lands.length>=2);assert.ok(lands.every(up=>up===true));
 assert.ok(p.x>release.x+10,'오른쪽으로 날아감');
 assert.ok(p.cageId);
 // 그냥 놓으면 세로 속도 0 → 떨어짐(자세 15, 착지 092_2 쪽)
 const before=throwsUp.length;s.canvas.onpointerdown(s.event({x:p.x,y:p.y-25}));s.canvas.onpointermove(s.event({x:p.x+20,y:p.y-25}));s.canvas.onpointerup(s.event({x:p.x+20,y:p.y-25}));
 assert.equal(throwsUp[before],false);assert.equal(s.board.throwPose(p.uid),'seq_15');s.land();
});

test('육성 시설 지형: 원본 ATR을 시설 그림 비율로 대응해 해변의 바다 칸은 물(bit1)로 읽는다',()=>{
 const s=setup({layoutVersion:6,layout:[{id:'b',kind:'cm09',q:1,r:1,rotation:0},{id:'h',kind:'cm19',q:0,r:3,rotation:0}],team:[],selected:0});
 const count=(id,q,r)=>{const out={};const c=s.board.center(q,r);for(let dx=-120;dx<=120;dx+=6)for(let dy=-120;dy<=120;dy+=6){const v=s.board.terrainAt({x:c.x+dx,y:c.y+dy,cageId:id});out[v]=(out[v]||0)+1;}return out;};
 // 해변 오른쪽 위 칸(1,0 방향)은 바다, 왼쪽 첫 칸은 모래
 const sea=count('b',3,1),sand=count('b',1,1);
 assert.ok((sea[2]||0)>(sea[0]||0),JSON.stringify(sea));assert.ok((sand[0]||0)>(sand[2]||0),JSON.stringify(sand));
 // 온천 가운데 칸은 물(값 6: bit1+bit2 → 물 분류)
 const spring=count('h',1,3);assert.ok((spring[6]||0)>0,JSON.stringify(spring));
 // 케이지가 없거나 지형 자료가 없는 시설은 0
 assert.equal(s.board.terrainAt({x:0,y:0,cageId:'none'}),0);
});

test('케이지 편집 효과음: 놓인 시설을 집으면 lift, 놓이면(원래 자리로 돌아가도) set (원본 overlay15)',()=>{
 const s=setup(),sounds=[];s.board.onEditSound=k=>sounds.push(k);s.board.open();
 const c=s.board.center(1,1);
 s.canvas.onpointerdown(s.event(c));s.canvas.onpointerup(s.event(c));
 assert.deepEqual(sounds,['lift','set']);
 // 못 놓는 자리(잠긴 칸 밖)로 끌어도 원래 자리로 돌아가며 set
 s.canvas.onpointerdown(s.event(c));s.canvas.onpointerup(s.event({x:-900,y:-900}));
 assert.deepEqual(sounds,['lift','set','lift','set']);
});

test('배틀에서 돌아온 디지몬은 기본 케이지 가운데로 가고, 기본 케이지가 없으면 있던 자리에 남는다',()=>{
 const raw={layoutVersion:6,layout:[{id:'b',kind:'free',q:0,r:0,rotation:0},{id:'t',kind:'cm02',q:3,r:0,rotation:0}],team:[{uid:1,x:900,y:250,cageId:'t',cage:'cm02',training:{}},{uid:2,x:900,y:250,cageId:'t',cage:'cm02'}],foods:[],poops:[]};
 const s=setup(raw,undefined,16);assert.equal(s.board.sendHome(new Set([1])),1);
 const [a,b]=s.state.team;assert.equal(a.cageId,'b');assert.equal(a.cage,'free');assert.equal(a.training,undefined);assert.equal(s.board.cageAt(a).id,'b');assert.equal(b.cageId,'t');
 s.state.layout=s.state.layout.filter(c=>c.id!=='b');assert.equal(s.board.sendHome(new Set([2])),0);assert.equal(b.cageId,'t');
});
