// 디지몬 몸이 케이지 위로 튀어나오지 않게 (형규 지정 2026-12-06): 발만이 아니라 머리 쪽(몸 높이 85% 위)도 케이지 안이어야 선다
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const noop=()=>{},R=140;
function editor(){
 const window={},ctx=vm.createContext({window,Math:Object.create(Math),document:{createElement:()=>({classList:{toggle:noop},querySelector:()=>({}),querySelectorAll:()=>[],scrollIntoView:noop})},Image:function(){},performance:{now:()=>0}});
 for(const f of ['core.js','cage-layout.js','assets/facilities/terrain.js','cage-editor.js'])vm.runInContext(fs.readFileSync('web/'+f,'utf8'),ctx);
 const view={layoutVersion:6,layout:[{id:'b',kind:'free',q:0,r:0,rotation:0}],team:[],foods:[],poops:[]};
 const canvas={style:{},closest:()=>({after:noop}),addEventListener:noop,setPointerCapture:noop,getBoundingClientRect:()=>({left:0,top:0,width:960,height:560})};
 const board=window.createCageEditor(canvas,()=>view,noop,noop,()=>false);
 return {ctx,window,view,board,cells:window.CageLayout.cells(view.layout[0]).map(([q,r])=>board.center(q,r))};
}
const inHex=(p,cells)=>cells.some(o=>{const x=Math.abs(p.x-o.x),y=Math.abs(p.y-o.y);return y<=R&&x<=Math.sqrt(3)*R/2&&y+x/Math.sqrt(3)<=R;});
test('위쪽 벽 바로 밑은 발이 안이어도 몸이 튀어나오면 설 수 없다',()=>{
 const {board,cells}=editor(),o=cells[0],pet={uid:1,cageId:'b'};
 board.bodyHeight=()=>90;
 const nearTop={x:o.x,y:o.y-R+30};
 assert.equal(board.standable(pet,nearTop),false);
 assert.equal(board.standable(pet,{x:o.x,y:o.y}),true);
 board.bodyHeight=()=>0;assert.equal(board.standable(pet,nearTop),true);
 assert.equal(board.bodyHeightOf(pet),0);
});
test('자율 이동은 몸이 케이지 안에 들어오는 자리로만 간다: 위쪽 벽 밑에서 시작해도 내려오고 다시 올라가지 않는다',()=>{
 const {ctx,view,board,cells}=editor();let seed=7;ctx.Math.random=()=>((seed=seed*16807%2147483647)/2147483647);
 const h=100;board.bodyHeight=()=>h;
 const o=cells[0],pet={uid:1,cageId:'b',cage:'free',x:o.x,y:o.y-R+30,direction:1};view.team.push(pet);
 assert.equal(inHex({x:pet.x,y:pet.y-h*0.85},cells),false);
 let out=0,frames=0;
 for(let i=0;i<60*120;i++){board.roamPet(pet,1/60);if(i>60*15){frames++;if(!inHex({x:pet.x,y:pet.y-h*0.85},cells))out++;}}
 assert.equal(out,0,`${out}/${frames} 프레임에서 머리 쪽이 케이지 밖`);
});
test('사육장 화면이 종마다 몸 높이·반폭을 알려 준다(대기 첫 칸 실제 도트 × 3, 그림을 못 읽었으면 시트 높이로 넉넉히·폭은 안 봄)',()=>{
 const src=fs.readFileSync('web/game.js','utf8');
 assert.match(src,/board\.bodyHeight = \(p\) => bodySize\(p\)\.height;/);
 assert.match(src,/board\.bodyHalfWidth = \(p\) => bodySize\(p\)\.half;/);
 assert.match(src,/if \(!spriteFrameGeometry\(a, 0\)\) return \{ height: \(a\?\.baseline \?\? a\?\.height \?\? 24\) \* scale, half: 0 \};/);
 // 식사 자리에서 두 조건을 함께 검사하는지는 feeding-slots.test.cjs에서 실제 위치로 검증한다.
});

function cageEditor(kind){
 const window={},ctx=vm.createContext({window,Math:Object.create(Math),document:{createElement:()=>({classList:{toggle:noop},querySelector:()=>({}),querySelectorAll:()=>[],scrollIntoView:noop})},Image:function(){},performance:{now:()=>0}});
 for(const f of ['core.js','cage-layout.js','assets/facilities/terrain.js','cage-editor.js'])vm.runInContext(fs.readFileSync('web/'+f,'utf8'),ctx);
 const view={layoutVersion:6,layout:[{id:'k',kind,q:1,r:1,rotation:0}],team:[],foods:[],poops:[]};
 const canvas={style:{},closest:()=>({after:noop}),addEventListener:noop,setPointerCapture:noop,getBoundingClientRect:()=>({left:0,top:0,width:960,height:560})};
 const board=window.createCageEditor(canvas,()=>view,noop,noop,()=>false);
 return {ctx,view,board,cells:window.CageLayout.cells(view.layout[0]).map(([q,r])=>board.center(q,r))};
}
test('원작 걷기 규칙: 벽·장애물(깊이 0)과 그에 붙은 칸(1)에는 들어가지 않는다 (overlay9_18 0x02115170, 2026-12-06)',()=>{
 for(const kind of ['cm13','cm11','cm02','cm09']){
  const {ctx,view,board,cells}=cageEditor(kind);let seed=11;ctx.Math.random=()=>((seed=seed*16807%2147483647)/2147483647);
  board.bodyHeight=()=>60;
  // 벽 위(신전 위쪽 발코니 등)에 놓여도 안쪽으로 빠져나온 뒤에는 얕은 칸에 서지 않는다
  const pet={uid:1,cageId:'k',cage:kind,x:cells[0].x,y:cells[0].y+40,direction:1};view.team.push(pet);
  let shallow=0,moving=0,last={x:pet.x,y:pet.y};
  for(let i=0;i<60*90;i++){board.roamPet(pet,1/60);if(i>60*20){const d=board.floorDepthAt(pet);if(d!=null&&d<2)shallow++;if(pet.x!==last.x||pet.y!==last.y)moving++;}last={x:pet.x,y:pet.y};}
  assert.ok(shallow<=3,`${kind}: 얕은 칸 ${shallow}프레임`);
  assert.ok(moving>60*70*0.2,`${kind}: 거의 못 움직임 ${moving}`);
 }
});
test('walkable: 깊이 2 이상끼리는 갈 수 있고, 가는 길에 벽이 있으면 못 간다',()=>{
 const {board,cells}=cageEditor('cm02');const o=cells[0];
 const pts=[];for(let x=-200;x<=200;x+=4)for(let y=-200;y<=200;y+=4){const p={x:o.x+x,y:o.y+y,cageId:'k'};pts.push({...p,d:board.floorDepthAt(p)});}
 const deep=pts.filter(p=>p.d>=3),wall=pts.filter(p=>p.d===0);
 assert.ok(deep.length&&wall.length);
 const a=deep[0],pet={uid:1,cageId:'k',x:a.x,y:a.y};
 assert.equal(board.walkable(pet,{x:a.x,y:a.y}),true);
 assert.equal(board.walkable(pet,wall.find(w=>w.d===0&&board.cageAt?.(w)!==undefined)),false);
});
test('원작 걷기: 방향 하나로 180프레임(3초) 걷고 쉰다, 막히면 둘레 8칸 중 가장 깊은 쪽으로 돌아선다 (0x0211721C·0x02115170)',()=>{
 const src=fs.readFileSync('web/cage-editor.js','utf8');
 assert.match(src,/const WALK_FRAMES=0xB4,TURN_DIRS=\[\[1,-1\],\[1,0\],\[1,1\],\[0,1\],\[-1,1\],\[-1,0\],\[-1,-1\],\[0,-1\]\];/);
 assert.match(src,/limit=v!=null&&walk\.start!=null&&v<walk\.start-1\?180:90/);
 // 넓은 기본 케이지 가운데에서 서쪽(180°)으로 걷기: 16px/초 × 3초 = 48px 간 뒤 멈춘다
 const {ctx,view,board,cells}=cageEditor('free');ctx.Math.random=()=>0.5;board.bodyHeight=()=>40;
 const mid={x:(cells[0].x+cells[1].x)/2,y:(cells[0].y+cells[2].y)/2},pet={uid:1,cageId:'k',cage:'free',x:mid.x,y:mid.y,direction:1};view.team.push(pet);
 for(let i=0;i<200;i++)board.roamPet(pet,1/60);
 assert.ok(Math.abs(pet.x-(mid.x-48))<1,`x ${pet.x-mid.x}`);assert.ok(Math.abs(pet.y-mid.y)<0.5);assert.equal(pet.direction,-1);
 // 벽 쪽으로 걸어도 벽(깊이 0)·붙은 칸(1)으로는 들어가지 않는다
 const c2=cageEditor('cm02');let seed=3;c2.ctx.Math.random=()=>((seed=seed*16807%2147483647)/2147483647);c2.board.bodyHeight=()=>40;
 const p2={uid:2,cageId:'k',cage:'cm02',x:c2.cells[0].x,y:c2.cells[0].y,direction:1};c2.view.team.push(p2);
 for(let i=0;i<60*5;i++)c2.board.roamPet(p2,1/60);
 let bad=0;for(let i=0;i<60*120;i++){c2.board.roamPet(p2,1/60);const d=c2.board.floorDepthAt(p2);if(d!=null&&d<2)bad++;}
 assert.equal(bad,0);
});

// 몸 폭 (형규 지정 2026-12-16): 넓은 디지몬이 옆벽에 붙어 날개·꼬리가 테두리 밖으로 나가지 않게
test('옆벽 바로 안쪽은 발이 안이어도 몸 폭이 나가면 설 수 없고, 폭을 모르면(0) 예전처럼 선다',()=>{
 const {board,cells}=editor(),pet={uid:1,cageId:'b'};
 board.bodyHeight=()=>60;board.bodyHalfWidth=()=>50;
 const xs=cells.map(c=>c.x),left=Math.min(...xs)-Math.sqrt(3)*R/2,o=cells.find(c=>c.x===Math.min(...xs));
 const nearLeft={x:left+20,y:o.y};
 assert.equal(board.standable(pet,nearLeft),false);
 assert.equal(board.standable(pet,{x:o.x,y:o.y+20}),true);
 board.bodyHalfWidth=()=>0;assert.equal(board.standable(pet,nearLeft),true);
});
test('자율 이동: 몸 폭이 넓어도 몸 양옆이 케이지 밖으로 나가지 않는다',()=>{
 const {ctx,view,board,cells}=editor();let seed=3;ctx.Math.random=()=>((seed=seed*16807%2147483647)/2147483647);
 const h=70,half=55;board.bodyHeight=()=>h;board.bodyHalfWidth=()=>half;
 const xs=cells.map(c=>c.x),o=cells.find(c=>c.x===Math.min(...xs)),pet={uid:1,cageId:'b',cage:'free',x:o.x-Math.sqrt(3)*R/2+25,y:o.y,direction:1};view.team.push(pet);
 let out=0,frames=0;
 for(let i=0;i<60*120;i++){board.roamPet(pet,1/60);if(i>60*15){frames++;for(const k of [0.15,0.5,0.85])for(const s of [-1,1])if(!inHex({x:pet.x+s*half*0.85,y:pet.y-h*k},cells))out++;}}
 assert.equal(out,0,`${out}/${frames} 몸 옆이 케이지 밖`);
});
test('작은 시설에 몸 폭이 들어갈 자리가 아예 없으면 폭은 보지 않는다(갇히지 않게)',()=>{
 const {board,cells}=cageEditor('cm01');const pet={uid:1,cageId:'k'};
 board.bodyHeight=()=>60;board.bodyHalfWidth=()=>400;
 assert.equal(board.standable(pet,{x:cells[0].x,y:cells[0].y+20}),true);
});

test('같은 발 위치여도 스프라이트 크기와 케이지 편집을 즉시 반영한다',()=>{
 const {view,board,cells}=editor(),pet={uid:1,cageId:'b'};
 const point={x:cells[0].x,y:cells[0].y-R+36};
 const ok=()=>board.standable(pet,point);
 assert.equal(ok(),true);assert.equal(ok(),true);
 board.bodyHeight=()=>90;assert.equal(ok(),false);
 board.bodyHeight=()=>0;assert.equal(ok(),true);
 board.bodyHalfWidth=()=>100;assert.equal(ok(),false);
 board.bodyHalfWidth=()=>0;assert.equal(ok(),true);
 view.layout[0].q+=3;assert.equal(ok(),false);
 view.layout[0].q-=3;assert.equal(ok(),true);
 point.y-=35;assert.equal(ok(),false);
});
test('한 육각 칸 안에서도 원본 바닥 깊이가 막힌 길은 걸을 수 없다',()=>{
 const {board,cells}=cageEditor('cm02'),o=cells[0];
 const at=dx=>({cageId:'k',x:o.x+dx,y:o.y-58});
 const p=at(-58),q=at(82);
 assert.ok(board.floorDepthAt(p)>=2&&board.floorDepthAt(q)>=2);
 assert.ok(board.floorDepthAt(at(78))<2);
 assert.equal(board.canMove(p,q),true);
 assert.equal(board.walkable(p,q),false);
 assert.equal(board.walkable(p,p),true);
});
