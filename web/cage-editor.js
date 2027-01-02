'use strict';
// 화면 입력과 그리기는 이 모듈이, 충돌/회전 판정은 CageLayout이 담당한다.
// pointer 이벤트와 capture를 사용하여 마우스 및 터치 드래그를 함께 지원한다.
window.createCageEditor=function(canvas,getState,changed,notify,isBlocked){
 // 원작처럼 육각 한 칸을 크게 그린다(디지몬 여러 마리가 들어가는 방 크기). 사육장 전체는 화면보다 커서
 // 카메라로 끌어 이동한다. 디지몬·먹이·똥 좌표는 모두 이 월드 좌표를 쓴다.
 const L=window.CageLayout, R=140, facilities={};
 const VIEW={w:960,h:560}, MARGIN=60, OX=MARGIN+Math.sqrt(3)*R/2, OY=MARGIN+R;
 const WORLD={w:Math.ceil(Math.sqrt(3)*R*8+MARGIN*2),h:Math.ceil(R*8+MARGIN*2)};
 const cam={x:0,y:0};
 let zoom=1; // 휠은 커서 아래 월드 위치를 유지하며 확대·축소한다.
 const clampCam=()=>{const over=WORLD.w-VIEW.w/zoom;cam.x=over<0?over/2:Math.max(0,Math.min(over,cam.x)); /* 화면이 사육장보다 넓으면 가운데에 */cam.y=Math.max(0,Math.min(WORLD.h-VIEW.h/zoom,cam.y));};
 // 원본 시설 그림 중 위쪽이 투명하게 비어 있는 것(미니 운동장 등)은 그대로 늘리면 육각 윗부분이 빈 채로 잘려 보인다.
 // 불러올 때 투명 여백을 제외한 그림 범위를 구한다. 새 육각 전용 그림은 점유 경계에 맞춘다.
 const contentBox=im=>{try{const c=document.createElement('canvas');c.width=im.naturalWidth;c.height=im.naturalHeight;const x=c.getContext('2d');x.drawImage(im,0,0);const d=x.getImageData(0,0,c.width,c.height).data;let top=c.height,bottom=0,left=c.width,right=0;for(let y=0;y<c.height;y++)for(let i=0;i<c.width;i++)if(d[(y*c.width+i)*4+3]>8){if(y<top)top=y;if(y>bottom)bottom=y;if(i<left)left=i;if(i>right)right=i;}return bottom>=top?{x:left,y:top,w:right-left+1,h:bottom-top+1}:null;}catch{return null;}};
 // 배치한 시설만 읽고, 이미지가 준비되면 이전 배경을 버린다.
 let artVersion=0;
 function facility(kind){
   if(facilities[kind])return facilities[kind];
   const t=L.types[kind],im=new Image();
   im.onload=()=>{im.content=contentBox(im);artVersion++;};;// 무손실 WebP를 우선 읽고 지원/로딩 실패 시 원본 PNG로 한 번 대체한다.
 const asset=`assets/facilities/${t.img||kind}`;im.onerror=()=>{if(t.webp&&!im.triedPng){im.triedPng=true;im.src=asset+'.png';}};im.src=asset+(t.webp?'.webp':'.png');facilities[kind]=im;
   return im;
 }
 let editing=false,tool=null,rotation=0,selected=null,drag=null,hover=null;
 // 케이지 편집은 사육장과 따로 된 화면(형규 지정 2026-12-05): 켜면 body에 cage-editing을 달아 화면을 바꾸고, 바뀔 때 게임 쪽에 알린다
 let onEditChange=null,wasEditing=false;
 // 해금할 칸 고르기(형규 지정 2026-12-05): 잠긴 칸을 누르면 고르고, '이 칸 해금'을 눌러야 연다(잘못 눌러 여는 일을 막는다)
 let pendingUnlock=null;
 const center=(q,r)=>({x:OX+Math.sqrt(3)*R*(q+r/2),y:OY+R*1.5*r});
 const polygon=(ctx,q,r,append=false)=>{const c=center(q,r);if(!append)ctx.beginPath();for(let i=0;i<6;i++){const a=(i*60-30)*Math.PI/180;const x=c.x+R*Math.cos(a),y=c.y+R*Math.sin(a);i?ctx.lineTo(x,y):ctx.moveTo(x,y);}ctx.closePath();};
 const screenPoint=e=>{const box=canvas.getBoundingClientRect();return {x:(e.clientX-box.left)*VIEW.w/box.width,y:(e.clientY-box.top)*VIEW.h/box.height};};
 const coordinate=e=>{const p=screenPoint(e);return {x:p.x/zoom+cam.x,y:p.y/zoom+cam.y};};
 // 원 안 거리 대신 실제 육각 경계로 판정하여 모서리에서도 이웃 칸으로 잘못 들어가지 않는다.
 const inHex=(p,c)=>inHexXY(p.x,p.y,c);
 const inHexXY=(px,py,c)=>{const x=Math.abs(px-c.x),y=Math.abs(py-c.y);return x<=Math.sqrt(3)*R/2+1e-6&&y+x/Math.sqrt(3)<=R+1e-6;};
 const tile=p=>{for(let r=0;r<5;r++)for(let q=-Math.floor(r/2);q<5+(r%2===0?1:0)-Math.floor(r/2);q++)if(L.available(q,r)&&inHex(p,center(q,r)))return {q,r};return null;};
 // 잠긴 칸까지 포함한 칸 찾기(해금할 칸 고르기용)
 const boardTile=p=>{for(let r=0;r<5;r++)for(let q=-Math.floor(r/2);q<5+(r%2===0?1:0)-Math.floor(r/2);q++)if(inHex(p,center(q,r)))return {q,r};return null;};
 // 같은 케이지의 개체가 공유하는 기하 정보. 편집기는 배치 객체를 직접 바꾸므로
 // 객체와 함께 종류·좌표·회전도 검사한다. 철거한 케이지는 WeakMap이 붙잡지 않는다.
 const shapes=new WeakMap();
 function shape(c){
   const cached=shapes.get(c);
   if(cached&&cached.kind===c.kind&&cached.q===c.q&&cached.r===c.r&&cached.rotation===c.rotation)return cached;
   const angle=(c.rotation||0)*Math.PI/3;
   const result={kind:c.kind,q:c.q,r:c.r,rotation:c.rotation,origin:center(c.q,c.r),
     sin:Math.sin(angle),cos:Math.cos(angle),centers:L.cells(c).map(([q,r])=>center(q,r))};
   shapes.set(c,result);
   return result;
 }
 // 배치가 프레임 사이에 달라질 수 있으므로 현재 목록을 확인하고, 개체마다 검색 함수를 만들지 않는다.
 function cageById(id,layout=getState().layout){
   for(let i=0;i<layout.length;i++)if(layout[i].id===id)return layout[i];
 }
 function inCage(p,c){return inCells(p.x,p.y,shape(c).centers);}
 function inCells(x,y,cells){
   for(let i=0;i<cells.length;i++)if(inHexXY(x,y,cells[i]))return true;
   return false;
 }
 // 공유 변은 제거하고 바깥쪽 선분만 보관한다. 합쳐진 칸 사이를 걸을 수 있다.
 function edges(c){
   const g=shape(c);
   if(g.edges)return g.edges;
   const map=new Map();
   for(const o of g.centers){
     const v=Array.from({length:6},(_,i)=>({x:o.x+R*Math.cos((i*60-30)*Math.PI/180),y:o.y+R*Math.sin((i*60-30)*Math.PI/180)}));
     for(let i=0;i<6;i++){
       const a=v[i],b=v[(i+1)%6],k=[a,b].map(p=>`${Math.round(p.x)},${Math.round(p.y)}`).sort().join('/');
       if(map.has(k))map.delete(k);else map.set(k,[a,b]);
     }
   }
   g.edges=[...map.values()];
   return g.edges;
 }
 const onSegment=(p,a,b)=>{const dx=b.x-a.x,dy=b.y-a.y,t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy)));return {x:a.x+t*dx,y:a.y+t*dy};};
 // 모든 변마다 투영점 객체와 거리 배열을 만들지 않는다. 안전 반경 안으로 들어오면 즉시 종료한다.
 function wallDistance2(p,c,stop=0){
   let best=Infinity;
   const walls=edges(c);
   for(let i=0;i<walls.length;i++){
     const a=walls[i][0],b=walls[i][1];
     const dx=b.x-a.x,dy=b.y-a.y;
     const t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy)));
     const x=a.x+t*dx-p.x,y=a.y+t*dy-p.y;
     best=Math.min(best,x*x+y*y);
     if(best<stop)break;
   }
   return best;
 }
 const safeInCage=(p,c)=>inCage(p,c)&&wallDistance2(p,c,144)>=144;
 // 바닥 깊이(원본 field_cmNN_01.col): 벽 0, 벽·가장자리에 붙은 칸 1, 안쪽으로 2·3·4… 원본 자료가 없는 웹판 시설은 바깥 벽까지 거리로 셈.
 // 케이지가 없는 자리는 null. 똥 자리(2 이상)와 걷기(아래)에 쓴다
 function floorDepth(p,c=cageById(p.cageId)){const at=terrainCell(p,c);if(at?.T.depth)return at.inside?layer(at.T,'depth','depthCells')[at.index]:0;
   if(!c)return null;if(!inCage(p,c))return 0;
   const wall=Math.sqrt(wallDistance2(p,c));
   return Math.min(7,1+Math.floor(wall/DEPTH_TILE));}
 // 원작 걷기 규칙(overlay9_18 0x02115170, 형규 지정 2026-12-06): 다음 칸 깊이가 2 이상이고 걷기 시작한 칸 깊이 이상이어야 들어간다.
 // 그래서 벽·장애물(0)과 그에 붙은 칸(1)에는 들어가지 않는다. 웹판 해석: 깊이 2 이상끼리는 자유롭게 오가고(원작의 '시작 칸 이상'은
 // 깊이 2 미만에서 걷기 시작했을 때만 적용 — 놓인 자리가 벽 위라도 더 얕은 쪽으로는 안 가고 안쪽으로 빠져나온다)
 const WALK_DEPTH=2;
 function depthOk(v,from){return v==null||v>=WALK_DEPTH||(from!=null&&from<WALK_DEPTH&&v>=from);}
 function canWalk(p,to,c){
   if(!insidePath(p,to,c))return false;
   // 시작점과 끝점이 같으면 깊이도 같으므로 depthOk(v,v)는 항상 참이다.
   if(p.x===to.x&&p.y===to.y)return true;
   const from=floorDepth(p,c);
   // 원본 칸(약 20px)의 모서리를 비스듬히 스치는 짧은 구간도 놓치지 않게 1px마다 본다
   const n=Math.max(1,Math.ceil(Math.hypot(to.x-p.x,to.y-p.y)));
   const point={x:0,y:0};
   for(let i=1;i<=n;i++){
     point.x=p.x+(to.x-p.x)*i/n;point.y=p.y+(to.y-p.y)*i/n;
     if(!depthOk(floorDepth(point,c),from))return false;
   }
   return true;
 }
 // 몸이 케이지 안에 서는지(형규 지정 2026-12-06): 발(p)만 보면 위쪽 벽 바로 밑에 설 때 몸 전체가 케이지 위로 튀어나온다.
 // 발이 안전 영역이고 머리 쪽(발에서 몸 높이의 85% 위)도 케이지 안이어야 선다(형규 지정 2026-12-06).
 // 몸 폭(형규 지정 2026-12-16): 머리 한 점만 보면 날개·꼬리가 넓은 디지몬이 옆벽에 붙을 때 테두리 밖으로 나가므로
 // 몸 왼쪽·오른쪽(반폭의 85%)도 아래·가운데·위 높이에서 케이지 안이어야 한다. 다만 그 시설에 몸 폭까지 들어가는 자리가
 // 하나도 없으면(작은 시설의 큰 디지몬) 예전처럼 높이만 본다 — 갇혀 못 움직이지 않게.
 // 몸 높이·반폭은 화면(game.js)이 bodyHeight·bodyHalfWidth로 알려 준다
 let bodyHeight=()=>0,bodyHalfWidth=()=>0;const HEAD_INSIDE=0.85,SIDE_INSIDE=0.85,SIDE_LEVELS=[0.15,0.5,0.85];
 const headInside=(p,c,h)=>h<=0||inCells(p.x,p.y-h*HEAD_INSIDE,shape(c).centers);
 // 같은 몸의 좌우 6점을 검사할 때 좌표 객체나 방향 배열은 필요 없다.
 function sidesInside(p,c,h,half){
   if(half<=0)return true;
   const cells=shape(c).centers,dx=half*SIDE_INSIDE;
   for(let i=0;i<SIDE_LEVELS.length;i++){
     const y=p.y-Math.max(h,1)*SIDE_LEVELS[i];
     if(!inCells(p.x-dx,y,cells)||!inCells(p.x+dx,y,cells))return false;
   }
   return true;
 }
 const widthFits=new Map();
 // 그 시설 안에 몸 폭까지 들어가는 자리가 있는지(시설 칸 모양·몸 크기마다 한 번 계산)
 function anyWideSpot(c,h,half){const key=`${c.kind}|${c.rotation||0}|${Math.round(h)}|${Math.round(half)}`;if(widthFits.has(key))return widthFits.get(key);
   const local=L.cells(c).map(([q,r])=>center(q,r));let found=false;
   for(const o of local){for(let dx=-R;dx<=R&&!found;dx+=10)for(let dy=-R;dy<=R&&!found;dy+=10){const q={x:o.x+dx,y:o.y+dy};if(safeInCage(q,c)&&headInside(q,c,h)&&sidesInside(q,c,h,half))found=true;}if(found)break;}
   widthFits.set(key,found);return found;}
 // 정지한 개체의 마지막 검사만 기억한다. 그림 로딩·진화로 크기가 바뀌거나 시설을 편집하면 다시 검사한다.
 const lastStand=new WeakMap();
 function standable(p,c,pet){
   const g=shape(c),h=pet?Number(bodyHeight(pet))||0:0,half=pet?Number(bodyHalfWidth(pet))||0:0;
   let prev=lastStand.get(pet);
   if(prev&&prev.g===g&&prev.x===p.x&&prev.y===p.y&&prev.h===h&&prev.half===half)return prev.ok;
   const ok=safeInCage(p,c)&&headInside(p,c,h)&&(half<=0||sidesInside(p,c,h,half)||!anyWideSpot(c,h,half));
   if(pet){
     if(!prev){prev={};lastStand.set(pet,prev);}
     prev.g=g;prev.x=p.x;prev.y=p.y;prev.h=h;prev.half=half;prev.ok=ok;
   }
   return ok;
 }
 // 설 수 없는 자리면 아래로 내려 가며 처음으로 설 수 있는 자리를 찾는다. 못 찾으면 가장 가까운 칸 중앙
 function standPoint(p,c,pet){if(standable(p,c,pet))return p;
   for(let dy=4;dy<=2*R;dy+=4){const q={x:p.x,y:p.y+dy};if(standable(q,c,pet))return q;}
   return L.cells(c).map(([q,r])=>center(q,r)).sort((a,b)=>Math.hypot(a.x-p.x,a.y-p.y)-Math.hypot(b.x-p.x,b.y-p.y))[0]||p;}
 // 각 육각의 안쪽 다각형에 가장 가까운 지점을 찾아 안전하게 착지한다(중앙 스냅 아님).
 function nearestCage(p){let best=null;for(const c of getState().layout)for(const [q,r] of L.cells(c)){
   const o=center(q,r),radius=R-24,v=Array.from({length:6},(_,i)=>({x:o.x+radius*Math.cos((i*60-30)*Math.PI/180),y:o.y+radius*Math.sin((i*60-30)*Math.PI/180)}));
   const x=Math.abs(p.x-o.x),y=Math.abs(p.y-o.y),inside=x<=Math.sqrt(3)*radius/2&&y+x/Math.sqrt(3)<=radius;
   const candidates=inside?[p]:v.map((a,i)=>onSegment(p,a,v[(i+1)%6]));
   for(const point of candidates){const distance=Math.hypot(point.x-p.x,point.y-p.y);if(!best||distance<best.distance)best={cage:c,point,distance};}
 }return best;}
 // 종류와 무관하게 배치 물건의 소속과 내부 위치를 기록한다(고기/상한 고기/약 등).
 function attachFloorItem(item){const s=getState(),id=item.cageId||item.cagePosition?.id;const c=s.layout.find(c=>c.id===id)||s.layout.find(c=>inCage(item,c));item.cageId=c?.id||null;item.cagePosition=c?localPoint(item,c):null;return item;}
 // 바닥 아이템은 같은 객체를 옮겨 먹기/청소 예약 참조도 유지한다.
 function moveContents(c,next){const s=getState();for(const item of [...(s.foods||[]),...(s.poops||[]),...(s.floorItems||[])]){
   const owner=item.cageId||item.cagePosition?.id;
   if(owner===c.id||(!owner&&inCage(item,c))){const local=localPoint(item,c),point=worldPoint(local,next);item.x=point.x;item.y=point.y;item.cageId=c.id;item.cagePosition=local;}
 }}
 const bounces=new Map();
 // ---- 던지기 (원본 overlay9_18 육성 디지몬 상태6 집힘 → 상태7 떨어짐) ----
 // 단위는 원작 화면 px/프레임(60fps), 웹판 월드는 디지몬을 2배로 그리므로 THROW_K=2를 곱한다(웹판 환산).
 const throws=new Map(),THROW_K=2,THROW_LIFT=20;
 // 집힌 동안(0x0211C134): 손끝 이동량/4를 속도에 더하고, 2px/프레임씩 줄이고, 10을 넘으면 10, 1보다 작으면 가로 속도만 0
 function carryStep(){
   const foot=draggedPoint(drag.point),prev=drag.prevFoot||foot,v=drag.vel||(drag.vel={x:0,y:0});
   drag.prevFoot=foot;
   v.x+=(foot.x-prev.x)/THROW_K/4;v.y+=(foot.y-prev.y)/THROW_K/4;
   let n=Math.hypot(v.x,v.y);
   if(n>0){v.x-=v.x/n*2;v.y-=v.y/n*2;n=Math.hypot(v.x,v.y);if(n>10){v.x=v.x/n*10;v.y=v.y/n*10;}if(n<1)v.x=0;}
 }
 // 놓으면(0x0211CAE4): 세로 속도 ≥0이면 up=false(원작 스트레스 +1·자세15·착지음 092_2), 위로 던지면 up=true(자세5·092_3).
 // 원작처럼 들고 있던 높이 20px에서 떨어지므로 땅 위치는 손끝 발 위치보다 20px 아래다.
 function startThrow(pet,foot,original,vel){
   const v=vel||{x:0,y:0},up=v.y<0;
   const t={x:foot.x,y:foot.y+THROW_LIFT*THROW_K,z:THROW_LIFT,vx:v.x,vy:v.y,vz:0,up,acc:0,original};
   throws.set(pet.uid,t);roaming.delete(pet);onThrow?.(pet.uid,up);return true;
 }
 // 떨어짐 한 프레임(0x0211C264~0x0211C76C): 공중이면 가로 0.25 감속, 중력 0.5, 땅에 닿으면 세로 속도 반으로 튕기고 가로 0.5 감속.
 // 가로·세로 0.5, 높이 속도 0.3 미만은 0. 모두 0이면 끝. 원작은 바닥에 닿은 프레임마다 착지음을 내지만 웹판은 공중→땅 순간에만 낸다.
 function throwStep(uid,t){
   let n=Math.hypot(t.vx,t.vy);
   if(n>0&&t.z>0){t.vx-=t.vx/n/4;t.vy-=t.vy/n/4;}
   t.vz-=.5;const wasAir=t.z>0;
   t.x+=t.vx*THROW_K;t.y+=t.vy*THROW_K;t.z+=t.vz;
   t.x=Math.max(0,Math.min(WORLD.w,t.x));t.y=Math.max(0,Math.min(WORLD.h,t.y));
   if(t.z<=0){
     t.z=0;t.vz=-t.vz/2;n=Math.hypot(t.vx,t.vy);
     if(n>0){t.vx-=t.vx/n/2;t.vy-=t.vy/n/2;}
     if(wasAir)onLand?.(uid,t.up);
   }
   if(Math.abs(t.vx)<.5)t.vx=0;if(Math.abs(t.vy)<.5)t.vy=0;if(Math.abs(t.vz)<.3)t.vz=0;
   return t.z===0&&!t.vx&&!t.vy&&!t.vz;
 }
 // 멈춘 자리에서 놓기 처리(케이지 밖이면 가까운 케이지로 튕겨 들어감 — 원작도 영역 밖이면 안쪽으로 다시 뛴다 0x0211C514)
 function settleThrow(pet,t){
   const s=getState(),point={x:t.x,y:t.y},c=tile(point),cage=c&&L.at(s.layout,c.q,c.r);
   if(!cage||!safeInCage(point,cage)){
     if(bouncePet(pet,point,true)){changed('케이지 안으로 튕겨 들어갔습니다.');return;}
     Object.assign(pet,t.original);notify('디지몬을 배치하려면 케이지가 필요합니다.');changed();return;
   }
   if(L.assign(s,pet,cage.id)){landPet(pet,point,cage);changed(L.over(s,cage.id)?`${L.types[cage.kind].name}의 정원을 넘었습니다. 이대로 하루가 지나면 스트레스를 받습니다.`:`${L.types[cage.kind].name}에 입장했습니다.`);}
   else{const own=s.layout.find(c=>c.id===pet.cageId);if(own&&bouncePet(pet,point,true))changed();else Object.assign(pet,t.original);}
 }
 let roaming=new WeakMap(); // 자율 이동 목표는 저장 좌표와 분리해 매 프레임 초기화되지 않도록 한다.
 // 사용자 지정 연출: 한 번49~91월드px를 기준으로 최소3회 튕겨 돌아온다.
 // 저장하는 내부 좌표는 최종 착지점으로 유지해 도중에 닫아도 케이지 밖에 남지 않는다.
 function nextBounce(b,p){
   const cage=cageById(p.cageId);if(!cage||!p.cagePosition)return false;
   const goal=worldPoint(p.cagePosition,cage),dx=goal.x-b.from.x,dy=goal.y-b.from.y,distance=Math.hypot(dx,dy);
   if(b.completed>=3&&distance<1e-6)return false;
   const reach=R*(0.35+Math.random()*0.3),remaining=Math.max(1,3-b.completed);
   // 입구 바로 밖에서도 여러 번 튕긴다. 가까우면 남은 거리를 짧게 나눈다.
   const step=remaining>1?Math.min(reach,distance*(0.35+Math.random()*0.2)):Math.min(reach,distance);
   const ratio=distance>0?step/distance:1;
   b.to={x:b.from.x+dx*ratio,y:b.from.y+dy*ratio};
   b.duration=0.2+step/500;b.height=Math.min(35,12+step*0.25);return true;
 }
 // sound: 사용자가 놓은 디지몬만 튕길 때 착지음을 낸다(불러오기 때 자동으로 넣는 튕김은 소리 없음)
 function bouncePet(p,from,sound=false){const origin={x:from.x,y:from.y},landing=nearestCage(origin);if(!landing)return false;L.assign(getState(),p,landing.cage.id);placePet(p,standPoint(landing.point,landing.cage,p),landing.cage);const b={from:origin,elapsed:0,completed:0,sound};if(nextBounce(b,p))bounces.set(p.uid,b);return true;}
 // 케이지 안에 놓았는데 몸이 위로 튀어나오는 자리면 설 수 있는 자리까지 튕겨 내려간다
 function landPet(p,point,cage){const stand=standPoint(point,cage,p);placePet(p,stand,cage);if(stand!==point){const b={from:{x:point.x,y:point.y},elapsed:0,completed:0,sound:false};if(nextBounce(b,p))bounces.set(p.uid,b);}}
 // 이동 선분을 작은 간격으로 검사해 프레임이 커도 다른 시설을 관통하지 않는다.
 function insidePath(p,to,c){
   const cells=shape(c).centers;
   // 한 육각형은 볼록하므로 두 끝점이 같은 칸이면 선분 전체가 칸 안이다.
   for(let i=0;i<cells.length;i++)if(inHex(p,cells[i])&&inHex(to,cells[i]))return true;
   const dx=to.x-p.x,dy=to.y-p.y,n=Math.max(1,Math.ceil(Math.hypot(dx,dy)/6));
   for(let i=1;i<=n;i++)if(!inCells(p.x+dx*i/n,p.y+dy*i/n,cells))return false;
   return true;
 }
 const canMove=(p,to)=>{const c=cageById(p.cageId);return !!c&&insidePath(p,to,c);};
 const movePet=(p,to)=>{const c=cageById(p.cageId);if(!c||!insidePath(p,to,c))return false;placePet(p,to,c);return true;};
 // 자율 이동 = 원작 걷기(overlay9_18, 형규 지정 2026-12-06): 방향 하나를 정해 180프레임(3초) 걷는다(걷기 시작 0x0211721C, 길이 0xB4).
 // 한 걸음마다 다음 칸 깊이를 보고(0x02115170) 2 이상이면 간다. 원작은 '걷기 시작한 칸 깊이 이상'도 요구하지만, 그러면 디지몬이 시설에서
 // 가장 깊은 가운데로 모여 떠나지 않아(10분 시험: 바닥 4~50%만 다님) 형규 결정(2026-12-06)으로 뺐다. 막히면 둘레 8칸 중 가장 깊은 칸 쪽으로
 // 돌아선다(동북·동·동남·남·남서·서·북서·북 순서로 처음 나온 최댓값). 다만 처음 방향에서 이미 90°(한 단계 얕은 칸) 또는 180°(두 단계 이상
 // 얕은 칸) 넘게 돌았으면 그 걷기를 끝낸다. 웹판: 몸이 케이지 위로 튀어나오는 걸음(standable)과 다른 시설로 넘어가는 걸음도 막힌 것으로 본다.
 // 사람이 벽 위·가장자리(깊이 2 미만)나 위쪽 벽 밑에 놓은 디지몬은 가장 가까운 설 수 있는 안쪽 자리로 곧장 빠져나온다(원작에 없는 상황, 웹판).
 const WALK_FRAMES=0xB4,TURN_DIRS=[[1,-1],[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1]];
 const angleGap=(a,b)=>{let d=Math.abs(a-b)%360;return d>180?360-d:d;};
 function stepOk(p,next,cage){if(!insidePath(p,next,cage)||!standable(next,cage,p))return false;const v=floorDepth(next,cage);return v==null||v>=WALK_DEPTH;}
 function escapeGoal(p,cage){let best=null;const cells=L.cells(cage).map(([q,r])=>center(q,r));
   for(let i=0;i<80;i++){const o=cells[i%cells.length],point={x:o.x+(Math.random()-.5)*Math.sqrt(3)*R,y:o.y+(Math.random()-.5)*2*R};
     if(!standable(point,cage,p)||!depthOk(floorDepth(point,cage),null)||!insidePath(p,point,cage))continue;
     const d=Math.hypot(point.x-p.x,point.y-p.y);if(!best||d<best.d)best={point,d};}
   return best?localPoint(best.point,cage):null;}
 // 원작 사육장 행동(형규 지정 2026-12-17, ChampCore.pickFarmPlan): decide(p,cage)가 서 있기가 끝날 때 다음 행동을 고른다.
 //  walk = 목표 지점(원본 32~128px)까지 걷기(상태 2, 5px 안이면 도착 0x02115918), run = 지금 방향으로 N프레임 달리기(상태 3·0x10, ×2),
 //  follow = 다른 디지몬을 향해 달리기(+0x150 = 2), pause = 동작 재생 등으로 그 시간만큼 서 있기, again = 다음 프레임에 다시 고르기.
 // 방향은 목표 방향으로 매 프레임 20%씩, 최대 10° 돈다(0x02115450). decide가 없으면(훈련 중) 예전처럼 아무 방향 180프레임 걷기.
 const ORIG_PX=()=>DEPTH_TILE/8,turnTo=(h,want,dt)=>{for(let f=Math.max(1,Math.round(dt*60));f>0;f--){let d=((want-h)%360+540)%360-180;d=Math.max(-10,Math.min(10,d*.2));h=(h+d+360)%360;}return h;};
 function roamPet(p,dt,speed=16,restScale=1,decide=null){
   if(!(dt>0)||!Number.isFinite(dt)||editing||bounces.has(p.uid)||throws.has(p.uid)||getState().team[drag?.pet]===p)return false;
   const cage=cageById(p.cageId);if(!cage||!inCage(p,cage))return false;
   let walk=roaming.get(p);
   if(!walk||walk.owner!==cage.id)walk={owner:cage.id,wait:0,frames:0,goal:null};
   const rest=(seconds)=>{walk.frames=0;walk.goal=null;walk.follow=null;walk.run=false;walk.wait=seconds??(decide?0:(0.7+Math.random()*1.6)*restScale);walk.idle=!!decide;roaming.set(p,walk);return false;};
   if(walk.wait>0){walk.wait=Math.max(0,walk.wait-dt);roaming.set(p,walk);return false;}
   if(!walk.goal&&!(walk.frames>0)){
     const from=floorDepth(p,cage);
     // 벽 위·가장자리(깊이 2 미만)나 몸이 케이지 위로 튀어나온 자리에 있으면 먼저 안쪽으로 빠져나온다
     if((from!=null&&from<WALK_DEPTH)||!standable({x:p.x,y:p.y},cage,p)){walk.goal=escapeGoal(p,cage);walk.escape=true;walk.run=false;if(!walk.goal){walk.wait=0.7;roaming.set(p,walk);return false;}}
     else if(decide){
       // 서 있기(원본 rand(60)프레임)가 끝난 뒤 고른다. 막 걷기를 마쳤으면 먼저 서 있는다
       if(!walk.idle)return rest(decide.idleSeconds?.()??0);
       const plan=decide(p,cage)||{kind:'again'};
       if(plan.kind==='again'){roaming.set(p,walk);return false;}
       if(plan.kind==='rest')return rest(decide.idleSeconds?.()??0);
       if(plan.kind==='pause'){walk.idle=false;walk.wait=plan.seconds;roaming.set(p,walk);return false;}
       walk.idle=false;
       if(plan.kind==='walk'){
         const r=plan.angle*Math.PI/180,len=plan.distance*ORIG_PX();
         walk.goal=localPoint({x:p.x+Math.cos(r)*len,y:p.y+Math.sin(r)*len},cage);walk.escape=false;walk.run=false;
       }else{
         if(walk.heading==null)walk.heading=p.direction>0?0:180;
         walk.want=plan.follow?Math.atan2(plan.follow.y-p.y,plan.follow.x-p.x)*180/Math.PI:walk.heading;
         walk.origin=walk.want;walk.frames=plan.frames;walk.start=from;walk.run=true;walk.follow=plan.follow??null;
       }
     }else{walk.heading=Math.random()*360;walk.want=walk.heading;walk.origin=walk.heading;walk.frames=WALK_FRAMES;walk.start=from;walk.run=false;}
   }
   const v=Math.max(0,speed)*(walk.run?2:1);
   if(walk.goal){
     const goal=worldPoint(walk.goal,cage),dx=goal.x-p.x,dy=goal.y-p.y,distance=Math.hypot(dx,dy);
     if(distance<(decide?5*ORIG_PX():1))return rest(decide?.idleSeconds?.());
     const step=Math.min(distance,v*dt),point={x:p.x+dx/distance*step,y:p.y+dy/distance*step};
     // 목표 걷기도 몸 전체가 케이지 안(standable)이고 벽 위가 아닌 칸으로만 간다(형규 제보 2026-12-18: 걷다가 몸이 케이지 밖으로 나감).
     // 몸이 이미 밖에 걸친 자리에서 빠져나오는 길(escape)만 발 위치로 본다
     if(!(walk.escape||stepOk(p,point,cage))||!movePet(p,point)){walk.goal=null;walk.wait=decide?0:0.3;if(decide)return rest(decide.idleSeconds?.());roaming.set(p,walk);return false;}
     if(Math.abs(dx)>0.01)p.direction=dx>0?1:-1;
     walk.heading=Math.atan2(dy,dx)*180/Math.PI;
     roaming.set(p,walk);return step>0;
   }
   walk.frames-=dt*60;
   if(walk.follow)walk.want=Math.atan2(walk.follow.y-p.y,walk.follow.x-p.x)*180/Math.PI;
   walk.heading=turnTo(walk.heading??walk.want,walk.want??walk.heading,dt);
   const step=v*dt;
   for(let turn=0;turn<2;turn++){
     const r=walk.heading*Math.PI/180,next={x:p.x+Math.cos(r)*step,y:p.y+Math.sin(r)*step};
     if(stepOk(p,next,cage)){placePet(p,next,cage);if(Math.abs(Math.cos(r))>0.01)p.direction=Math.cos(r)>0?1:-1;if(walk.frames<=0)return rest(decide?.idleSeconds?.());roaming.set(p,walk);return step>0;}
     if(turn)break;
     // 막힘: 처음 방향에서 너무 돌았으면 끝, 아니면 가장 깊은 둘레 칸 쪽으로(원본은 그쪽으로 천천히 돈다)
     const v=floorDepth(next,cage),limit=v!=null&&walk.start!=null&&v<walk.start-1?180:90;
     if(angleGap(walk.want??walk.heading,walk.origin)>=limit)break;
     let best=-1,dir=null;for(const [ux,uy] of TURN_DIRS){const d=floorDepth({x:p.x+ux*DEPTH_TILE,y:p.y+uy*DEPTH_TILE},cage)??0;if(d>best){best=d;dir=[ux,uy];}}
     walk.want=(Math.atan2(dir[1],dir[0])*180/Math.PI+360)%360;walk.follow=null;
     if(decide){roaming.set(p,walk);return false;} // 원작: 이번 프레임은 돌기만 한다
     walk.heading=walk.want;
   }
   return rest(decide?.idleSeconds?.());
 }
 /** 걷는 중인가(원본 상태 2·3·0x10): 친구가 따라 할 행동을 고를 때 쓴다 */
 function petMoving(p){const w=roaming.get(p);return !!w&&!(w.wait>0)&&(!!w.goal||w.frames>0);}

 // 원본 바닥 칸(8px)의 웹판 크기: 한 칸짜리 시설 자료가 가로 12칸이라 육각 너비/12
 const DEPTH_TILE=Math.sqrt(3)*R/12;
 // 케이지 안 위치 → 원본 8px 칸 (그림 칸 비율로 대응). 케이지·자료가 없으면 null, 그림 상자 밖이면 inside false
 function terrainCell(p,c=cageById(p.cageId)){if(!c)return null;const T=window.FARM_TERRAIN?.[L.rename(c.kind)],type=L.types[c.kind];if(!T||!type)return null;
   const local=localPoint(p,c),g=shape(c);
   // 이동 경로를 1px 단위로 검사할 때 같은 시설의 지형 범위를 반복 계산하지 않는다.
   if(!g.bounds){
     const cells=type.cells.map(([q,r])=>({x:Math.sqrt(3)*R*(q+r/2),y:R*1.5*r}));
     const left=Math.min(...cells.map(p=>p.x))-Math.sqrt(3)*R/2,top=Math.min(...cells.map(p=>p.y))-R;
     const width=Math.max(...cells.map(p=>p.x))-left+Math.sqrt(3)*R/2,height=Math.max(...cells.map(p=>p.y))-top+R;
     g.bounds={left,top,width,height};
   }
   const {left,top,width,height}=g.bounds;
   const u=Math.floor((local.x-left)/width*T.w),v=Math.floor((local.y-top)/height*T.h);
   return {T,inside:u>=0&&v>=0&&u<T.w&&v<T.h,index:v*T.w+u};}
 // [값, 개수, …]로 줄인 칸 값을 한 번만 펼쳐 둔다
 function layer(T,key,cache){if(!T[cache]){T[cache]=new Uint8Array(T.w*T.h);let at=0;const runs=T[key];for(let i=0;i<runs.length;i+=2){T[cache].fill(runs[i],at,at+runs[i+1]);at+=runs[i+1];}}return T[cache];}
 // 케이지를 옮기거나 회전해도 같은 바닥 위치를 따라가도록 내부 좌표를 저장한다.
 const localPoint=(p,c)=>{
   const {origin:o,sin,cos}=shape(c),x=p.x-o.x,y=p.y-o.y;
   return {id:c.id,x:x*cos+y*sin,y:-x*sin+y*cos};
 };
 const worldPoint=(p,c,out={})=>{
   const {origin:o,sin,cos}=shape(c);
   const x=p.x,y=p.y;out.x=o.x+x*cos-y*sin;out.y=o.y+x*sin+y*cos;return out;
 };
 const placePet=(pet,point,cage)=>{roaming.delete(pet);pet.x=point.x;pet.y=point.y;pet.target=point.x;pet.cagePosition=cage?localPoint(point,cage):null;};
 const draggedPoint=point=>({x:point.x+(drag.offset?.x||0),y:point.y+(drag.offset?.y||0)});
 const beyondPetDragThreshold=point=>Math.hypot(point.x-drag.start.x,point.y-drag.start.y)>=8;
 const restoreDrag=()=>{if(drag?.pet!==undefined){const pet=getState().team[drag.pet];if(pet)Object.assign(pet,drag.original);}};
 // 팔레트의 작은 모양 미리보기도 실제 배치 좌표에서 생성한다.
 function footprint(kind){const points=L.cells({kind,q:0,r:0,rotation:0}).map(([q,r])=>{const c=center(q,r);return Array.from({length:6},(_,i)=>{const a=(i*60-30)*Math.PI/180;return [c.x+R*Math.cos(a),c.y+R*Math.sin(a)];});});const flat=points.flat(),xs=flat.map(p=>p[0]),ys=flat.map(p=>p[1]);return `<svg class="footprint" viewBox="${Math.min(...xs)-3} ${Math.min(...ys)-3} ${Math.max(...xs)-Math.min(...xs)+6} ${Math.max(...ys)-Math.min(...ys)+6}" aria-label="${L.types[kind].cells.length}칸 점유 모양">${points.map(ps=>`<polygon points="${ps.map(p=>p.join(',')).join(' ')}"/>`).join('')}</svg>`;}
 // 맞닿은 변은 제거하여 여러 칸 시설을 하나의 방처럼 표시한다.
 function outerBorder(ctx,c){const edges=new Map();for(const [q,r] of L.cells(c)){const p=center(q,r),v=Array.from({length:6},(_,i)=>{const a=(i*60-30)*Math.PI/180;return [p.x+R*Math.cos(a),p.y+R*Math.sin(a)];});for(let i=0;i<6;i++){const a=v[i],b=v[(i+1)%6],key=[a.map(Math.round).join(','),b.map(Math.round).join(',')].sort().join('/');if(edges.has(key))edges.delete(key);else edges.set(key,[a,b]);}}ctx.beginPath();for(const [a,b] of edges.values()){ctx.moveTo(...a);ctx.lineTo(...b);}ctx.stroke();return [...edges.values()];}
 const toolbar=document.createElement('section');toolbar.className='cage-toolbar';
 toolbar.innerHTML='<div class="cage-toolbar-head"><button id="edit-cages">케이지 편집</button><button id="rotate-cage">↻ 회전</button><button id="remove-cage">선택 케이지 철거</button><button id="unlock-cell" hidden>🔓 해금</button></div><div class="cage-palette">'+Object.entries(L.types).map(([k,t])=>`<button data-build="${k}" draggable="false"><img loading="lazy" src="assets/facilities/${t.img||k}.png" alt="${t.name} 시설">${footprint(k)}${t.name}<small>${t.cells.length}칸 · 정원 ${t.capacity}</small></button>`).join('')+'</div><p id="cage-instruction"></p>';
 canvas.closest('.canvas-wrap').after(toolbar);
 const instruction=toolbar.querySelector('#cage-instruction');
 // 배틀 중 쌓인 시간이 반영돼도 같은 안내 글을 다시 쓰면 캔버스를 그릴 때 강제 배치가 일어난다.
 function status(){
   toolbar.classList.toggle('editing',editing);
   document.body?.classList?.toggle('cage-editing',editing);
   if(editing!==wasEditing){wasEditing=editing;onEditChange?.(editing);}
   const credits=L.unlockCredits?.()??0;
   if(!credits||!editing)pendingUnlock=null;
   const edit=toolbar.querySelector('#edit-cages'),unlock=toolbar.querySelector('#unlock-cell');
   const label=editing?'✓ 편집 완료':credits?`케이지 편집 · 해금 ${credits}칸`:'케이지 편집';
   if(edit.textContent!==label)edit.textContent=label;
   unlock.hidden=!editing||!credits;
   unlock.disabled=!pendingUnlock;
   const prompt=pendingUnlock?`🔓 이 칸 해금 (남은 ${credits}칸)`:`🔓 해금할 잠긴 칸을 고르세요 (${credits}칸)`;
   if(unlock.textContent!==prompt)unlock.textContent=prompt;
   let hint=editing?'종류 선택 → 빈 칸에 배치 · 설치된 케이지는 끌어서 이동 · 회전 후 배치 · 빈 곳을 눌러 선택 해제':'디지몬을 케이지로 끌어 넣으세요. 디지몬을 누르면 선택하고, 끌어 놓으면 이동합니다. 빈 바닥을 누르면 선택이 풀립니다. 빈 곳에 놓으면 가까운 케이지로 튕겨 이동합니다. 휠: 확대/축소 · 빈 바닥 드래그: 화면 이동.';
   if(editing&&credits)hint=`잠긴 칸을 눌러 해금할 칸을 고르세요(남은 ${credits}칸) · `+hint;
   const stored=getState().storedCages?.length;
   if(stored)hint+=` · 보관 시설 ${stored}개: 해당 종류를 선택해 다시 설치하세요.`;
   if(instruction.textContent!==hint)instruction.textContent=hint;
   toolbar.querySelector('#rotate-cage').disabled=!editing;
   toolbar.querySelector('#remove-cage').disabled=!editing||!selected;
   toolbar.querySelectorAll('[data-build]').forEach(b=>b.classList.toggle('active',b.dataset.build===tool));
 }
 function migrateRankArea(s){
   if(L.space==null||s.rankAreaVersion===1)return;
   const originals=(s.layout||[]).map(c=>({...c}));s.rankAreaBackup=JSON.parse(JSON.stringify({layout:s.layout,team:s.team,foods:s.foods,poops:s.poops,floorItems:s.floorItems}));
   const defaults=originals.length===3&&originals.every(c=>!(c.rotation||0))&&originals.every(c=>['start-basic','start-clinic','start-field'].includes(c.id))&&originals.some(c=>c.id==='start-basic'&&c.q===1&&c.r===2)&&originals.some(c=>c.id==='start-clinic'&&c.q===0&&c.r===0)&&originals.some(c=>c.id==='start-field'&&c.q===2&&c.r===1);
   const desired=originals.map(c=>defaults?({...c,...({ 'start-basic':{q:0,r:0},'start-clinic':{q:2,r:0},'start-field':{q:3,r:0}})[c.id]}):c);
   const result=L.migrate(desired);s.layout=result.placed;s.storedCages=[...(s.storedCages||[]),...result.stored];
   for(const next of s.layout){const old=originals.find(c=>c.id===next.id);if(!old||old.q===next.q&&old.r===next.r&&old.rotation===next.rotation)continue;
    moveContents(old,next);
    for(const pet of s.team||[])if(pet.cageId===next.id){const point=worldPoint(localPoint(pet,old),next);placePet(pet,point,next);}
   }
   // 공간 초과 시설은 보관하고 물품은 기본 케이지로 옮겨 잠긴 바닥에 남지 않게 한다.
   const basic=s.layout.find(c=>c.kind==='free')||s.layout[0];
   if(basic)for(const old of result.stored){
    for(const item of [...(s.foods||[]),...(s.poops||[]),...(s.floorItems||[])])if((item.cageId||item.cagePosition?.id)===old.id){
     const point=center(basic.q,basic.r);item.x=point.x;item.y=point.y;item.cageId=basic.id;item.cagePosition=localPoint(point,basic);
    }
   }
   s.rankAreaVersion=1;
 }
 function init(){const s=getState();migrateRankArea(s);if(s.layoutVersion!==6){s.layoutBackup=JSON.parse(JSON.stringify(s.layout||[]));const renamed=c=>c&&({...c,kind:L.rename(c.kind)});const old=(s.layout||[]).map(renamed);if(!old.some(c=>c.kind==='free')&&!(s.storedCages||[]).some(c=>L.rename(c.kind)==='free'))old.push({id:'start-basic',kind:'free',q:1,r:2,rotation:0});const migrated=L.migrate(old);s.layout=migrated.placed;s.storedCages=[...(s.storedCages||[]).map(renamed).filter(c=>c&&L.types[c.kind]),...migrated.stored];for(const p of s.team||[])if(p.cage)p.cage=L.rename(p.cage);s.layoutVersion=6;}s.layout=L.restore(s.layout);s.storedCages=(s.storedCages||[]).filter(c=>c&&L.types[L.rename(c.kind)]); /* 원작에 없어 뺀 시설(미니 숲·미니 공장)은 배치·보관에서 지운다 */if(!s.layout.length&&L.types.free)s.layout.push({id:'start-basic',kind:'free',q:1,r:2,rotation:0});for(const p of s.team){if(!s.layout.some(c=>c.id===p.cageId)){p.cageId=null;p.cage='free';p.cageSeconds=0;}}}
 init();status();
 // 시작 화면이 열려 있는 동안 현재 배치만 미리 준비한다.
 for(const c of getState().layout)facility(c.kind);
 toolbar.querySelector('#edit-cages').onclick=()=>{if(isBlocked())return;editing=!editing;tool=null;selected=null;drag=null;pendingUnlock=null;status();};
 toolbar.querySelector('#unlock-cell').onclick=()=>{if(isBlocked()||!editing||!pendingUnlock||!(L.unlockCredits?.()>0))return;const {q,r}=pendingUnlock;if(!L.isBoardCell(q,r)||L.available(q,r)){pendingUnlock=null;status();return;}
   L.open().push(`${q},${r}`);pendingUnlock=null;onEditSound?.('set');const left=L.unlockCredits();changed(`케이지 칸을 해금했습니다.${left?` 남은 해금 ${left}칸`:''}`);status();};
 toolbar.querySelectorAll('[data-build]').forEach(b=>{
   b.onclick=()=>{if(isBlocked())return;editing=true;tool=tool===b.dataset.build?null:b.dataset.build;selected=null;rotation=0;if(tool)onEditSound?.('pick');status();}; // 원작 목록에서 시설을 집으면 UI_SE_026_2 (overlay15 0x02110668)
   // 아래 시설 목록에 포인터를 올려도 그 시설 효과를 보여 준다
   b.onpointermove=e=>{if(e.pointerType!=='touch')onHoverCage?.({kind:b.dataset.build,palette:true},e.clientX,e.clientY);};
   b.onpointerleave=()=>onHoverCage?.(null);
 });
 function rotate(){if(isBlocked()||!editing)return;rotation=(rotation+1)%6;if(selected){const s=getState(),c=s.layout.find(c=>c.id===selected),next={...c,rotation:(c.rotation+1)%6};if(L.valid(s.layout,next)){moveContents(c,next);Object.assign(c,next);changed('케이지 방향을 바꿨습니다.');}else notify('회전할 공간이 부족합니다.');}status();}
 toolbar.querySelector('#rotate-cage').onclick=rotate;
 toolbar.querySelector('#remove-cage').onclick=()=>{if(isBlocked()||!selected)return;const s=getState();if(s.layout.length<=1){notify('디지몬이 지낼 케이지를 최소 하나 남겨 주세요.');return;}for(const item of [...(s.foods||[]),...(s.poops||[]),...(s.floorItems||[])])if((item.cageId||item.cagePosition?.id)===selected){item.cageId=null;item.cagePosition=null;}s.layout=s.layout.filter(c=>c.id!==selected);for(const p of s.team)if(p.cageId===selected){p.cageId=null;p.cage='free';p.cageSeconds=0;}selected=null;changed('케이지를 철거하고 디지몬을 가까운 케이지로 옮겼습니다.');status();};
 function candidate(t){if(!t)return null;const s=getState();if(drag?.cage){const c=s.layout.find(c=>c.id===drag.cage);return {...c,q:t.q-drag.offsetQ,r:t.r-drag.offsetR};}if(tool)return {id:'new',kind:tool,q:t.q,r:t.r,rotation};return null;}
 canvas.style.touchAction='none';canvas.onclick=null;
 canvas.onpointerdown=e=>{if(isBlocked())return;const s=getState(),p=coordinate(e),t=tile(p);hover=t;canvas.setPointerCapture(e.pointerId);
   if(editing){const cage=t&&L.at(s.layout,t.q,t.r);if(cage&&!tool){selected=cage.id;pendingUnlock=null;drag={cage:cage.id,offsetQ:t.q-cage.q,offsetR:t.r-cage.r};onEditSound?.('lift');/* 놓인 시설을 집으면 MENU_SE_018_2 (0x02110650) */}else if(!tool){selected=null;}status();}
   else{const picked=hitTest?hitTest(p):s.team.find(pet=>Math.abs(p.x-pet.x)<=22&&p.y>=pet.y-50&&p.y<=pet.y+3);const best=s.team.indexOf(picked);if(best>=0){s.selected=best;drag={pet:best,start:p,point:p,offset:{x:s.team[best].x-p.x,y:s.team[best].y-p.y},original:{x:s.team[best].x,y:s.team[best].y,target:s.team[best].target}};bounces.delete(s.team[best].uid);onGrab?.(s.team[best].uid);changed();}else drag={click:true};}
   // 디지몬·케이지를 잡지 않았으면 끌어서 사육장을 둘러본다
   if(drag?.click||(editing&&!tool&&!drag)){drag={...(drag||{}),pan:{x:e.clientX,y:e.clientY,cx:cam.x,cy:cam.y,moved:false}};}
 };
 canvas.onpointermove=e=>{if(drag?.pan){const box=canvas.getBoundingClientRect(),k=VIEW.w/box.width/zoom,dx=(e.clientX-drag.pan.x)*k,dy=(e.clientY-drag.pan.y)*k;if(Math.hypot(dx,dy)>6)drag.pan.moved=true;if(drag.pan.moved){cam.x=drag.pan.cx-dx;cam.y=drag.pan.cy-dy;clampCam();}}const point=coordinate(e);hover=tile(point);if(drag?.pet!==undefined){drag.point=point;drag.lifted ||= beyondPetDragThreshold(point);}hoverCage(e,point);};
 // 편집 화면에서 배치된 케이지 위에 포인터를 올리면 그 케이지 효과를 보여 준다(형규 지정 2026-12-17). 끄는 동안·도구를 든 동안은 숨긴다
 function hoverCage(e,point){if(!onHoverCage)return;const c=editing&&!drag&&!tool&&e.pointerType!=='touch'?getState().layout.find(c=>inCage(point,c)):null;onHoverCage(c?{kind:c.kind,id:c.id}:null,e.clientX,e.clientY);}
 canvas.addEventListener('pointerleave',()=>onHoverCage?.(null));
 // 두 손가락으로 확대·축소 (웹판, 2026-12-19 모바일 피드백: 휴대폰에서 디지몬이 너무 작다)
 // 손가락 두 개가 닿으면 끌기·클릭을 멈추고, 두 손가락 가운데의 월드 위치를 고정한 채 배율만 바꾼다.
 // 부모 요소의 capture 단계에서 먼저 받아 game.js 도구 입력보다 앞선다. 도구를 든 동안은 쓰지 않는다(api.canPinch).
 const touches=new Map();let pinch=null,canPinchFn=null;
 const pinchMid=()=>{const [a,b]=[...touches.values()],box=canvas.getBoundingClientRect();return {d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)),x:((a.x+b.x)/2-box.left)*VIEW.w/box.width,y:((a.y+b.y)/2-box.top)*VIEW.h/box.height};};
 const touchRoot=canvas.parentElement||canvas;
 touchRoot.addEventListener('pointerdown',e=>{if(e.target!==canvas||e.pointerType!=='touch')return;touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
   if(pinch){e.stopImmediatePropagation();e.preventDefault();return;}
   if(touches.size===2&&!isBlocked()&&drag?.pet===undefined&&!drag?.cage&&!tool&&(canPinchFn?.()??true)){const m=pinchMid();pinch={d0:m.d,z0:zoom,wx:m.x/zoom+cam.x,wy:m.y/zoom+cam.y};drag=null;e.stopImmediatePropagation();e.preventDefault();}
 },true);
 touchRoot.addEventListener('pointermove',e=>{if(!touches.has(e.pointerId))return;touches.set(e.pointerId,{x:e.clientX,y:e.clientY});if(!pinch)return;e.stopImmediatePropagation();e.preventDefault();if(touches.size<2)return;const m=pinchMid();zoom=Math.max(0.5,Math.min(2.5,pinch.z0*m.d/pinch.d0));cam.x=pinch.wx-m.x/zoom;cam.y=pinch.wy-m.y/zoom;clampCam();},true);
 const touchEnd=e=>{if(!touches.delete(e.pointerId))return;if(pinch){e.stopImmediatePropagation();if(!touches.size)pinch=null;}};
 touchRoot.addEventListener('pointerup',touchEnd,true);touchRoot.addEventListener('pointercancel',touchEnd,true);
 // 휴대폰처럼 사육장이 작게 그려지는 터치 화면에서는 육각 한 칸이 화면에서 약 150px은 되도록 처음 배율을 키운다(웹판 정책)
 const touchZoom=()=>{if(!window.matchMedia?.('(pointer: coarse)').matches)return 0;const w=canvas.getBoundingClientRect?.().width||0;if(!w)return 0;return Math.min(2.5,150/(Math.sqrt(3)*R*w/VIEW.w));};
 canvas.addEventListener('wheel',e=>{if(isBlocked())return;e.preventDefault();const before=coordinate(e),p=screenPoint(e);zoom=Math.max(0.5,Math.min(2.5,zoom*Math.exp(-e.deltaY*0.001)));cam.x=before.x-p.x/zoom;cam.y=before.y-p.y/zoom;clampCam();},{passive:false});
 canvas.onpointerup=e=>{if(isBlocked()){restoreDrag();drag=null;return;}if(drag?.pan?.moved){drag=null;status();return;}const s=getState(),point=coordinate(e),foot=drag?.pet!==undefined?draggedPoint(point):point,t=tile(editing?point:foot);
   // 원작: 제자리에 놓이면(새 자리든 원래 자리로 돌아가든) MENU_SE_018_1 (0x02110948·0x02110908). 목록에서 가져온 것을 못 놓으면 소리 없음
   if(editing){const next=candidate(t);if(drag?.cage&&!(next&&L.valid(s.layout,next)))onEditSound?.('set');if(next){if(L.valid(s.layout,next)){onEditSound?.('set');if(drag?.cage){const c=s.layout.find(c=>c.id===drag.cage);moveContents(c,next);Object.assign(c,next);}else{const stored=(s.storedCages||[]).findIndex(c=>c.kind===next.kind);const id=stored>=0?s.storedCages.splice(stored,1)[0].id:crypto.randomUUID();s.layout.push({...next,id});}changed('케이지 배치를 저장했습니다.');}else notify('다른 케이지와 겹치거나 잠긴 칸입니다. 테이머 랭크가 오르면 사용 가능한 칸이 늘어납니다.');}
     else if(!tool&&!drag?.cage){const lt=t?null:boardTile(point);if(lt&&!L.available(lt.q,lt.r)){if(L.unlockCredits?.()>0){pendingUnlock={q:lt.q,r:lt.r};onEditSound?.('pick');}else notify('잠긴 칸입니다. 테이머 랭크가 오르면 원하는 칸을 골라 해금할 수 있습니다.');}else pendingUnlock=null;status();}}
   // 디지몬 클릭은 선택/쓰다듬기만 한다. 수동 이동은 실제로 잡아 끈 개체만 허용한다.
   else if(drag?.pet!==undefined&&!drag.lifted&&!beyondPetDragThreshold(point)){restoreDrag();const uid=s.team[drag.pet].uid;s.pickedUid=s.pickedUid===uid?null:uid;onPet?.(drag.pet);changed();}
   else if(drag?.pet!==undefined&&(drag.lifted||beyondPetDragThreshold(point))&&s.team[drag.pet]&&startThrow(s.team[drag.pet],foot,drag.original,drag.vel)){changed();} // 놓으면 던지기 물리(웹판도 원작처럼 떨어지고 튕긴다)
   else if(drag?.pet!==undefined){
     const cage=t&&L.at(s.layout,t.q,t.r),pet=s.team[drag.pet];
     if(pet&&(!cage||!safeInCage(foot,cage))&&bouncePet(pet,foot,true)){changed('케이지 안으로 튕겨 들어갔습니다.');}
     else if(pet&&cage){
       if(L.assign(s,pet,cage.id)){placePet(pet,foot,cage);changed(L.over(s,cage.id)?`${L.types[cage.kind].name}의 정원을 넘었습니다. 이대로 하루가 지나면 스트레스를 받습니다.`:`${L.types[cage.kind].name}에 입장했습니다.`);}
     }else if(pet&&(drag?.pet!==undefined||drag?.click)){
       restoreDrag();notify('디지몬을 배치하려면 케이지가 필요합니다.');
     }
   }else if(drag?.click){s.pickedUid=null;changed();} // 빈 바닥 클릭은 이동 명령 대신 선택을 해제한다.
   else restoreDrag(); // 취소된 드래그는 원래 위치/소속을 유지한다.
   drag=null;status();
 };
 canvas.onpointercancel=()=>{restoreDrag();drag=null;hover=null;};
 let onPet=null,onGrab=null,hitTest=null,onLand=null,onThrow=null,onEditSound=null,onHoverCage=null; // 잡기/단순 터치의 게임 쪽 처리를 연결한다.
 // 디지몬·바닥 물건·편집 미리보기는 캐시에 넣지 않는다. 한 화면만, RGBA 기준 최대 16 MiB.
 const tiles=[];
 for(let r=0;r<5;r++)for(let q=-Math.floor(r/2);q<5+(r%2===0?1:0)-Math.floor(r/2);q++)tiles.push({q,r});
 let terrainLayer=null, previousKey=null, cachedKey=null;
 function drawBackdrop(ctx,s){
   let mask=0;
   for(const cell of tiles){
     cell.open=L.available(cell.q,cell.r);
     mask=mask*2+Number(cell.open);
   }
   const {width:w,height:h}=canvas;
   const m=!editing&&w>0&&h>0&&w*h<=4194304&&ctx.getTransform?.();
   // 끌기·확대 중에는 직접 그린다. 같은 위치가 두 프레임 이어질 때만 배경을 만든다.
   // 매 프레임 JSON으로 바꾸지 않고 문자열을 이어 붙인다(형규 지정 2026-12-26 최적화)
   let key=null;
   if(m){key=`${w},${h},${m.a},${m.b},${m.c},${m.d},${m.e},${m.f},${mask},${artVersion},${selected}`;for(const c of s.layout)key+=`|${c.id},${c.kind},${c.q},${c.r},${c.rotation}`;}
   if(key&&key===previousKey){
     if(!terrainLayer){
       terrainLayer=document.createElement('canvas');
       terrainLayer.addEventListener?.('contextrestored',()=>{cachedKey=null;});
     }
     if(terrainLayer.width!==w)terrainLayer.width=w;
     if(terrainLayer.height!==h)terrainLayer.height=h;
     const bg=terrainLayer.getContext('2d');
     if(bg&&!bg.isContextLost?.()){
       if(cachedKey!==key){
         bg.setTransform(1,0,0,1,0,0);
         bg.clearRect(0,0,w,h);
         bg.setTransform(m);
         drawTerrain(bg,s);
         cachedKey=key;
       }
       ctx.save();
       ctx.setTransform(1,0,0,1,0,0);
       ctx.drawImage(terrainLayer,0,0);
       ctx.restore();
     }else{cachedKey=null;drawTerrain(ctx,s);}
   }else{
     if(!key){terrainLayer=null;cachedKey=null;}
     drawTerrain(ctx,s);
   }
   previousKey=key;
   // 글자는 HDText가 실제 표시 배율로 별도 캔버스에 그린다.
   for(const {q,r,open} of tiles)if(!open){
     const c=center(q,r),choosable=editing&&(L.unlockCredits?.()??0)>0;
     // 바깥쪽 글자는 HD 글자 레이어에도 명령을 보내지 않는다.
     if(c.x+R<cam.x||c.y+R<cam.y||c.x-R>cam.x+VIEW.w/zoom||c.y-R>cam.y+VIEW.h/zoom)continue;
     const picked=pendingUnlock&&pendingUnlock.q===q&&pendingUnlock.r===r;
     ctx.fillStyle=picked?'#ffe374':choosable?'#d8c98a':'#63818a';
     ctx.font=picked||choosable?'bold 18px sans-serif':'18px sans-serif';
     ctx.textAlign='center';
     ctx.fillText(picked?'해금할 칸':choosable?'해금 가능':'잠김',c.x,c.y+6);
   }
 }
 function drawTerrain(ctx,s){
     ctx.fillStyle='#214b50';ctx.fillRect(0,0,WORLD.w,WORLD.h);
     for(const {q,r,open} of tiles){
       polygon(ctx,q,r);
       const choosable=!open&&editing&&(L.unlockCredits?.()??0)>0;
       const picked=pendingUnlock&&pendingUnlock.q===q&&pendingUnlock.r===r;
       ctx.fillStyle=open?'#407675':picked?'#5b5a2c':choosable?'#24453f':'#193a40';
       ctx.fill();
       ctx.strokeStyle=open?'#8eaaa1':picked?'#ffe374':choosable?'#c9b45f':'#35505a';
       ctx.lineWidth=picked?4:choosable?2:1;
       ctx.stroke();
     }
     for(const c of s.layout){
       const type=L.types[c.kind],cells=L.cells(c),anchor=center(c.q,c.r),im=facility(c.kind);
       // 전체 점유 영역을 합집합으로 잘라 원본 시설 배경을 딱 한 번 그린다.
       ctx.save();ctx.beginPath();for(const [q,r] of cells)polygon(ctx,q,r,true);ctx.clip();ctx.fillStyle=type.color||'#a5a883';ctx.fill();
       // 시설 그림도 회전된 실제 점유 칸 합집합 안에서만 표시한다.
       // clinic/field는 내부 가구·트랙까지 이 모양에 맞춰 다시 구성한 전용 이미지다.
       const local=type.cells.map(([q,r])=>({x:Math.sqrt(3)*R*(q+r/2),y:R*1.5*r}));
       const left=Math.min(...local.map(p=>p.x))-Math.sqrt(3)*R/2,top=Math.min(...local.map(p=>p.y))-R;
       const width=Math.max(...local.map(p=>p.x))-left+Math.sqrt(3)*R/2,height=Math.max(...local.map(p=>p.y))-top+R;
       ctx.translate(anchor.x,anchor.y);ctx.rotate((c.rotation||0)*Math.PI/3);
       if(im.complete&&im.naturalWidth){
         const b=im.content||{x:0,y:0,w:im.naturalWidth,h:im.naturalHeight};
         const k=Math.min(width/b.w,height/b.h);
         const fitted=!!type.fit;
         const dw=fitted?width:b.w*k,dh=fitted?height:b.h*k;
         ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality="high";
         ctx.drawImage(im,b.x,b.y,b.w,b.h,left+(width-dw)/2,top+(height-dh)/2,dw,dh);
       }
       // 파일에 구워진 펜스 대신 모든 케이지를 같은 월드 좌표 펜스로 마무리한다.
       window.CageFence?.draw(ctx,type.cells,R);ctx.restore();
       // 기본 케이지 울타리는 이미지 실루엣 대신 실제 네 칸의 외곽 변에 맞춘다.
       if(c.kind==='free'&&!type.polished){
         ctx.save();ctx.lineJoin='round';ctx.strokeStyle='#173b66';ctx.lineWidth=9;
         const edges=outerBorder(ctx,c);ctx.strokeStyle='#39b9df';ctx.lineWidth=5;outerBorder(ctx,c);
         for(const [a,b] of edges)for(let i=0,n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/65);i<=n;i++){
           const x=a[0]+(b[0]-a[0])*i/n,y=a[1]+(b[1]-a[1])*i/n;
           ctx.fillStyle='#173b66';ctx.fillRect(x-5,y-7,10,13);
           ctx.fillStyle='#65d5ee';ctx.fillRect(x-3,y-5,6,8);
           ctx.fillStyle='#ddfaff';ctx.fillRect(x-3,y-5,6,3);
         }ctx.restore();
       }
       // 개선본에는 난간이 이미 들어 있으므로 평상시 중복 테두리를 덧그리지 않는다.
       if(editing||!type.polished){ctx.strokeStyle=selected===c.id?'#ffe374':'#8ed3e6';ctx.lineWidth=selected===c.id?4:2;outerBorder(ctx,c);}
       // 시설 이름·칸 수는 케이지 편집 중에만 보인다 (플레이 화면에는 숨김)
     }
 }
 return {
   set canPinch(f){canPinchFn=f;},
   set hitTest(f){hitTest=f;},
   set onPet(f){onPet=f;},
   set onGrab(f){onGrab=f;},
   set onLand(f){onLand=f;},
   set onThrow(f){onThrow=f;},
   set onEditSound(f){onEditSound=f;},
   set onEditChange(f){onEditChange=f;},
   set onHoverCage(f){onHoverCage=f;},
   // 몸 높이(발에서 머리 끝까지 화면 px). 몸이 케이지 위로 튀어나오지 않게 설 자리를 고를 때 쓴다
   set bodyHeight(f){bodyHeight=typeof f==='function'?f:()=>0;},
   set bodyHalfWidth(f){bodyHalfWidth=typeof f==='function'?f:()=>0;},
   bodyHeightOf(p){return Number(bodyHeight(p))||0;},
   standable(p,point){const c=cageById(p.cageId);return !!c&&standable(point,c,p);},
   isThrown(uid){return throws.has(uid);},
   THROW_DROP:THROW_LIFT*THROW_K, // 놓은 발 위치에서 땅까지(원작 들어 올린 높이 20px × 2)
   // 던져진 동안 자세: 원작 위로 던지면 5, 아니면 15 (0x0211CAE4)
   throwPose(uid){const t=throws.get(uid);return t?(t.up?'hurt':'seq_15'):null;},
   // 육성 시설 지형(원본 ATR, assets/facilities/terrain.js). 케이지 그림 칸 비율로 원본 칸에 대응한다. 없으면 0
   terrainAt(p){const at=terrainCell(p);if(!at)return 0;if(!at.inside)return 1;return layer(at.T,'runs','cells')[at.index];},
   // 바닥 깊이(원본 field_cmNN_01.col): 벽 0, 벽·가장자리에 붙은 칸 1, 안쪽으로 2·3·4… 똥은 2 이상인 칸에서만 눈다(원본 0x02119AC4).
   // 원본 자료가 없는 웹판 시설(기본 케이지·미니 양호실·미니 체육관·조그레스 케이지)은 바깥 벽까지 거리로 같은 깊이를 셈한다
   // (원본 칸 8px = 육각 한 칸 너비의 1/12 ≈ 20px). 케이지가 없는 자리는 null — 부르는 쪽이 막지 않는다
   floorDepthAt(p){return floorDepth(p);},
   walkable(p,to){const c=cageById(p.cageId);return !!c&&canWalk(p,to,c);},
   canMove,movePet,roamPet,petMoving,attachFloorItem,
   // 발을 at에 두었을 때 윤곽 점이 모두 그 디지몬의 케이지 안에 있는지 (먹는 자리용, game.js eatOutline)
  outlineInside(p,at,points){const c=cageById(p.cageId);if(!c)return true;const cells=shape(c).centers;
    for(let i=0;i<points.length;i++)if(!inCells(at.x+points[i].x,at.y+points[i].y,cells))return false;
    return true;},
  // 그 점을 담은 배치된 케이지(벽에서 12px 안쪽). 먹이·알약은 여기에만 놓는다 (잠긴 칸·빈 칸 금지, 2026-12-04)
   cageAt(p){return getState().layout.find(c=>safeInCage(p,c))||null;},
   // 동물원·목장 자동 돌봄이 고기를 놓을 자리: 그 케이지 안 아무 자리(원본 0x02110EE8 무작위 → 0x02111544 바닥 확인). 벽에 붙은 칸(깊이 1 이하)은 피한다
   randomFloorPoint(cageId,rand=Math.random){const c=getState().layout.find(c=>c.id===cageId);if(!c)return null;const cells=L.cells(c).map(([q,r])=>center(q,r));
     for(let i=0;i<40;i++){const b=cells[Math.floor(rand()*cells.length)],p={x:b.x+(rand()-0.5)*R*1.4,y:b.y+(rand()-0.5)*R};const depth=floorDepth(p);if(safeInCage(p,c)&&(depth==null||depth>=2))return p;}
     return cells.find(p=>safeInCage(p,c))||null;},
   // 새로 들어온 디지몬(첫 알·사냥으로 잡은 디지몬)은 기본 케이지 가운데에 둔다(형규 지정 2026-12-04). 여러 마리면 가운데 둘레로 조금씩 벌린다.
   // 기본 케이지가 없으면 첫 케이지, 케이지가 하나도 없으면 null(예전처럼 가까운 케이지로 튕겨 들어감)
   // 디지몬들을 기본 케이지로 돌려보낸다(배틀 뒤, 형규 지정 2027-01-02). 기본 케이지를 철거해 둔 사람은 있던 자리에 그대로 둔다
   sendHome(uids){const s=getState(),c=s.layout.find(c=>c.kind==='free');if(!c)return 0;let n=0;
     s.team.forEach((p,i)=>{if(!uids.has(p.uid))return;const at=this.homePoint(i);if(p.cageId!==c.id){L.assign(s,p,c.id);delete p.training;}
       placePet(p,at,c);bounces.delete(p.uid);n++;});
     return n;},
   homePoint(i=0){const s=getState(),c=s.layout.find(c=>c.kind==='free')||s.layout[0];if(!c)return null;
     const cells=L.cells(c).map(([q,r])=>center(q,r)),mid={x:cells.reduce((n,p)=>n+p.x,0)/cells.length,y:cells.reduce((n,p)=>n+p.y,0)/cells.length};
     const o=i?{x:mid.x+Math.cos(i*2.4)*Math.min(70,22*Math.sqrt(i)),y:mid.y+Math.sin(i*2.4)*Math.min(50,16*Math.sqrt(i))}:mid;
     const point=safeInCage(o,c)?o:safeInCage(mid,c)?mid:cells[0];
     return {x:point.x,y:point.y,cageId:c.id,cage:c.kind,cagePosition:localPoint(point,c)};},
   isBouncing(uid){return bounces.has(uid)||throws.has(uid);},
   advance(dt){
     // 집힌 동안 손끝 속도와 던진 뒤 떨어짐은 원작처럼 1/60초 프레임 단위로 진행한다
     const frames=Number.isFinite(dt)?Math.max(0,dt)*60:0;
     if(drag?.pet!==undefined&&drag.lifted){drag.carryAcc=(drag.carryAcc||0)+frames;while(drag.carryAcc>=1){drag.carryAcc--;carryStep();}}
     for(const [uid,b] of bounces){
     const p=getState().team.find(p=>p.uid===uid);if(!p){bounces.delete(uid);continue;}
     b.elapsed+=Number.isFinite(dt)?Math.max(0,dt):0;
     // 긴 프레임도 착지를 순서대로 처리하고 남은 시간을 다음 점프로 넘긴다.
     // 원작도 케이지 밖에 떨어지면 안쪽으로 다시 뛰며(0x0211C514) 땅에 닿을 때마다 착지음을 낸다
     while(b.elapsed>=b.duration){b.elapsed-=b.duration;b.from=b.to;b.completed++;if(b.sound)onLand?.(uid,false);if(!nextBounce(b,p)){bounces.delete(uid);break;}}
     }
     // 던지기가 끝나 새로 튕기기(케이지 밖)가 시작되면 다음 프레임부터 진행한다
     for(const [uid,t] of throws){
       const p=getState().team.find(p=>p.uid===uid);if(!p){throws.delete(uid);continue;}
       t.acc+=frames;let done=false;
       while(t.acc>=1&&!done){t.acc--;done=throwStep(uid,t);}
       if(done){throws.delete(uid);settleThrow(p,t);}
     }
   },
   isDragging(uid){return drag?.pet!==undefined&&getState().team[drag.pet]?.uid===uid;},
   // 한 번 집으면 처음 위치로 돌아와도 놓을 때까지 쓰다듬기로 돌아가지 않는다.
   carryingUid(){return drag?.lifted&&!isBlocked()?getState().team[drag.pet]?.uid??null:null;},
   pressingUid(){return drag?.pet!==undefined&&!drag.lifted&&!isBlocked()?getState().team[drag.pet]?.uid??null:null;},
   reset(){selected=null;drag=null;tool=null;bounces.clear();throws.clear();roaming=new WeakMap();init();status();},
   world:WORLD, view:VIEW, cam, center, R, get zoom(){return zoom;},
   // 화면(캔버스) 좌표 이벤트 → 월드 좌표
   toWorld:e=>coordinate(e),
   // 화면이 가로로 넓으면 보이는 폭을 늘려 양옆을 채운다(형규 지정 2027-01-02). 높이 560은 그대로라 디지몬 크기는 변하지 않는다. 보던 가운데를 지킨다
   setViewWidth(w){w=Math.max(960,Math.round(w));if(!Number.isFinite(w)||w===VIEW.w)return;cam.x-=(w-VIEW.w)/(2*zoom);VIEW.w=w;clampCam();},
   centerOn(x,y){cam.x=x-VIEW.w/(2*zoom);cam.y=y-VIEW.h/(2*zoom);clampCam();},
   // 월드 좌표 → 화면(브라우저) 좌표. 튜토리얼 손가락이 쓴다
   toClient(p){const box=canvas.getBoundingClientRect();return {x:box.left+(p.x-cam.x)*zoom*box.width/VIEW.w,y:box.top+(p.y-cam.y)*zoom*box.height/VIEW.h};},
   cageCenter(c){const cells=L.cells(c).map(([q,r])=>center(q,r));return {x:cells.reduce((n,p)=>n+p.x,0)/cells.length,y:cells.reduce((n,p)=>n+p.y,0)/cells.length};},
   // 놓인 시설이 모두 보이게 한다(휴대폰은 centerLayout이 디지몬 쪽으로 확대하므로 따로 둔다)
   showAll(){const points=getState().layout.flatMap(c=>L.cells(c).map(([q,r])=>center(q,r)));if(!points.length)return;
     const xs=points.map(p=>p.x),ys=points.map(p=>p.y),left=Math.min(...xs)-R,right=Math.max(...xs)+R,top=Math.min(...ys)-R,bottom=Math.max(...ys)+R;
     zoom=Math.max(0.5,Math.min(1,VIEW.w/(right-left+40),VIEW.h/(bottom-top+40)));cam.x=(left+right)/2-VIEW.w/(2*zoom);cam.y=(top+bottom)/2-VIEW.h/(2*zoom);clampCam();},
   cameraState(next){if(next){zoom=next.zoom;cam.x=next.x;cam.y=next.y;clampCam();}return {zoom,x:cam.x,y:cam.y};},
   // 키보드로 둘러보기(웹판, 형규 지정 2026-12-25): 화면 픽셀 단위로 옮긴다
   panBy(dx,dy){cam.x+=dx/zoom;cam.y+=dy/zoom;clampCam();},
   // 배치된 시설의 실제 범위를 기준으로 화면 중심과 배율을 맞춘다.
   centerLayout(){
     const points=getState().layout.flatMap(c=>L.cells(c).map(([q,r])=>center(q,r)));
     if(!points.length){cam.x=(WORLD.w-VIEW.w/zoom)/2;cam.y=(WORLD.h-VIEW.h/zoom)/2;clampCam();return;}
     const left=Math.min(...points.map(p=>p.x))-R, right=Math.max(...points.map(p=>p.x))+R;
     const top=Math.min(...points.map(p=>p.y))-R, bottom=Math.max(...points.map(p=>p.y))+R;
     zoom=Math.max(0.5,Math.min(1,VIEW.w/(right-left+100),VIEW.h/(bottom-top+100)));
     let fx=(left+right)/2,fy=(top+bottom)/2;
     const tz=touchZoom();
     if(tz>zoom){zoom=tz;const st=getState(),pet=st.team?.[st.selected];if(pet&&Number.isFinite(pet.x)){fx=pet.x;fy=pet.y-30;}}
     cam.x=fx-VIEW.w/(2*zoom);cam.y=fy-VIEW.h/(2*zoom);clampCam();
   },
   // 자유 활동 디지몬이 돌아다닐 수 있는 범위
   roam:{x0:OX-R*0.6,x1:OX+Math.sqrt(3)*R*7-R*0.4,y0:OY-R*0.5,y1:OY+R*6.5},
   open(){if(isBlocked())return;editing=true;status();toolbar.scrollIntoView({block:'nearest',behavior:'smooth'});},
   // 배틀·사냥처럼 다른 장면으로 갈 때 편집을 끝낸다. 배치는 놓을 때마다 이미 저장돼 있다 (원작도 케이지 편집은 따로 나가는 장면, 형규 제보 2026-12-05)
   close(){if(!editing)return;editing=false;tool=null;selected=null;drag=null;pendingUnlock=null;status();},
   // 랭크가 올라 해금 칸 수가 바뀌었을 때 단추 글자를 다시 맞춘다
   refresh(){status();},
   get pendingUnlock(){return pendingUnlock&&{...pendingUnlock};},
   get editing(){return editing;},
   draw(ctx){const s=getState();
     drawBackdrop(ctx,s);
     const next=editing&&candidate(hover);if(next){const valid=L.valid(s.layout,next);for(const [q,r] of L.cells(next)){polygon(ctx,q,r);ctx.fillStyle=valid?'#79efa588':'#ff5a6e99';ctx.fill();}}
     // 중앙 정렬은 최초의 잘못된 옛 좌표에만 사용한다. 이후에는 놓은 위치를 매 프레임 보존한다.
     for(const p of s.team){
       let c=cageById(p.cageId,s.layout);
       // 새 개체·옛 저장·철거 후에도 케이지 밖에 정착하지 않는다. 드래그 중에는 놓을 때 판정한다.
       if(!c&&s.team[drag?.pet]!==p){
         c=s.layout.find(c=>safeInCage(p,c));
         if(c){L.assign(s,p,c.id);p.cagePosition=localPoint(p,c);}
         else if(bouncePet(p,Number.isFinite(p.x)&&Number.isFinite(p.y)?p:center(0,0)))c=cageById(p.cageId,s.layout);
       }
       if(c){
         if(p.cagePosition?.id!==c.id||!Number.isFinite(p.cagePosition.x)||!Number.isFinite(p.cagePosition.y)){
           const point=Number.isFinite(p.x)&&Number.isFinite(p.y)&&inCage(p,c)?p:center(...L.cells(c)[0]);
           p.cagePosition=localPoint(point,c);
         }
         let point=worldPoint(p.cagePosition,c,p); // 바로 이 개체에 적용하므로 임시 좌표를 만들지 않는다.
         if(!inCage(point,c)){point=center(...L.cells(c)[0]);p.cagePosition=localPoint(point,c);}
         p.x=point.x;p.y=point.y;p.target=p.x;p.cage=c.kind;
       }else if(p.cageId||p.cage!=='free'){p.cage='free';p.cageId=null;p.cagePosition=null;}
     }
     for(const p of s.team){const t=throws.get(p.uid);if(t){p.x=t.x;p.y=t.y-t.z*THROW_K;p.target=p.x;}}
     for(const p of s.team){const b=bounces.get(p.uid);if(b){const cage=cageById(p.cageId,s.layout);if(!cage||!p.cagePosition){bounces.delete(p.uid);continue;}const t=b.elapsed/b.duration,e=1-(1-t)**2;p.x=b.from.x+(b.to.x-b.from.x)*e;p.y=b.from.y+(b.to.y-b.from.y)*e-b.height*Math.sin(Math.PI*t);}}
     if(drag?.pet!==undefined){const p=s.team[drag.pet],point=draggedPoint(drag.point);p.x=point.x;p.y=point.y;p.target=p.x;}
   }
 };
};
