 'use strict';
(function(root){
 root.createHuntEquipmentRenderer=function(data=root.HUNT_EQUIPMENT_ART){
  const images=new Map(),ages=new WeakMap();
  const variants={bomb1:'bom_nomal',bomb2:'bom_sleep',bomb3:'bom_stun',bomb4:'bom_flash',mine1:'smallmine',mine2:'hugemine',trap1:'digicach',trap2:'digiprison',toy1:'decoy',toy2:'decoy2',light1:'digilight',light2:'digilight2'};
  // 샷·와이어 (원본 아이템 표: 샷 0x20C90CC 이름 칸, 와이어 0x20C9498 이름 칸). a.art가 있으면 그 시트를 바로 쓴다.
  const SHOT_ART={수면:'bullet_sleep',마비:'bullet_stun'};
  const shotArt=shot=>SHOT_ART[shot?.effect]||'bullet_nomal';
  const wireArt=g=>g?.sticky?'magnetwire':g?.power?'sparkwire':'guidewire';
  function resource(a){if(a.art)return a.art;return variants[a.g?.id||a.gearId]|| (a.kind==='toy'?'decoy':a.kind==='light'?(a.name?.startsWith('블루')?'digilight2':'digilight'):
   a.effect==='독'?'niku_poison':a.effect==='마비'?'niku_stun':a.effect==='수면'?'niku_sleep':a.big?'niku_big':'niku_nomal');}
  function duration(a,sequence=0){const m=data?.[resource(a)],s=m?.sequences[sequence];return s?s.frames.reduce((n,f)=>n+f[1],0)/60:0;}
  // 원본 overlay0 0x0212b754 → b688: 소멸1, 정지2, 20·18·…·2틱 깜빡임.
  // 설치물 복사본만 그려 유인 판정이나 마인 피해를 다시 발생시키지 않는다.
  const blinkPeriods=[20,18,16,14,12,10,8,6,4,2];
  function retirement(a){return {...a,retiring:true,left:duration(a,1)+blinkPeriods.reduce((n,x)=>n+x,0)/60};}
  function retirementFrame(a,age){
   const lead=duration(a,1);if(age<lead)return {sequence:1,visible:true};
   let ticks=Math.floor(Math.max(0,age-lead)*60+1e-7);
   for(const period of blinkPeriods){if(ticks<period)return {sequence:2,visible:ticks<period/2};ticks-=period;}
   return {sequence:2,visible:false};
  }
  const retireAges=new WeakMap();
  function drawRetiring(ctx,a,dt){
   const age=(retireAges.get(a)||0)+Math.max(0,dt);retireAges.set(a,age);
   const state=retirementFrame(a,age);if(!state.visible)return false;
   return draw(ctx,a,0,state.sequence,state.sequence===1?age:age-duration(a,1));
  }
  // overlay0의 화염5칸/불티3칸 풀과 5틱/3틱 간격, 40틱 생성 구간.
  // 입자 자리(2026-12-25 원본 확인, overlay0 0x021251C8·0x02124CC0): 난수는 원본 0x2042668처럼 0~102.
  //  - 화염(첫 칸 제외)·불티: 가로·세로 각각 16 + 난수%16 px, 부호는 난수가 짝수면 −(0x2125320~0x21253FC)
  //  - 연기 10개: 한 프레임에 하나, 방향 = 번호×36° + 난수×36°/102, 거리 = 10 + 난수%80 px, 놓인 뒤 움직이지 않음
  //    (0x2124CD8~0x2124E38: 각도 표 0x209942C 사인·코사인 × 거리를 위치에 한 번 더함)
  function explosion(x,y,g,rng=Math.random){
   const effect={x,y,g,explosion:true,particles:[]};
   if(g.id==='bomb4'){effect.flash=true;effect.left=.45;return effect;}
   const roll=()=>Math.min(102,Math.floor(rng()*103));
   const offset=()=>{const v=16+roll()%16;return roll()%2===0?-v:v;};
   function add(sequence,tick,dx=0,dy=0){effect.particles.push({x:x+dx,y:y+dy,g,sequence,delay:tick/60,life:duration(effect,sequence)});}
   add(3,0);
   // 원본은 풀의 각 칸에 좌표를 한 번 정하고 재활성화할 때 같은 좌표를 사용한다.
   const positions={3:[[0,0],...Array.from({length:4},()=>[offset(),offset()])],4:Array.from({length:3},()=>[offset(),offset()])};
   const fire=[duration(effect,3)*60,-Infinity,-Infinity,-Infinity,-Infinity],sparks=[-Infinity,-Infinity,-Infinity];
   for(let tick=0;tick<=40;tick++){
    for(const [pool,first,interval,seq] of [[fire,1,5,3],[sparks,0,3,4]]){
     if(tick%interval)continue;
     const index=pool.findIndex((until,i)=>i>=first&&until<tick);
     if(index>=0){add(seq,tick,...positions[seq][index]);pool[index]=tick+duration(effect,seq)*60;}
    }
    if(tick<10){
     const angle=(tick+roll()/102)*Math.PI/5,radius=10+roll()%80;
     add(2,tick,Math.cos(angle)*radius,Math.sin(angle)*radius);
    }
   }
   effect.left=Math.max(...effect.particles.map(p=>p.delay+p.life));return effect;
  }
  const explosionAges=new WeakMap();
  function drawExplosion(ctx,e,dt){
   const age=(explosionAges.get(e)||0)+Math.max(0,dt);explosionAges.set(e,age);
   if(e.flash)return;
   for(const p of e.particles){const t=age-p.delay;if(t>=0&&t<p.life)draw(ctx,p,0,p.sequence,t);}
  }
  function flashAlpha(e){
   if(!e.flash)return 0;const t=explosionAges.get(e)||0;
   // 원본 플래시 분기의 화면 밝기 변경을 사냥 화면에만 투영한다. 강도·완급은 웹판 표시 정책.
   return Math.max(0,Math.min(1,t/.08,(.45-t)/.25))*.55;
  }
  // 원본 overlay0 0x02129124: 디지캐치2층(1/2), 프리즌4층(1/2/3/7).
  // 캐치는 닫기2가 끝나면 앞쪽만4로 반복한다(0x021290ec). 3D 깊이는 앞뒤 그리기로 옮긴다.
  function trapLayers(a,age){
   if(!a.heldWild||a.heldWild.gone)return [{sequence:0,layer:'back',age:0}];
   if(resource(a)==='digiprison')return [{sequence:1,layer:'back',age},{sequence:3,layer:'back',age},{sequence:7,layer:'front',age},{sequence:2,layer:'front',age}];
   const closed=duration(a,2);
   return [{sequence:1,layer:'back',age},{sequence:age<closed?2:4,layer:'front',age:age<closed?age:age-closed}];
  }
  const trapAges=new WeakMap();
  function drawTrap(ctx,a,dt,layer='back'){
   const held=a.heldWild&&!a.heldWild.gone?a.heldWild:null;
   let state=trapAges.get(a);
   if(!state||state.held!==held){state={held,age:0};trapAges.set(a,state);}
   else if(layer==='back')state.age+=Math.max(0,dt);
   for(const p of trapLayers(a,state.age))if(p.layer===layer)draw(ctx,a,0,p.sequence,p.age);
  }
  function draw(ctx,a,dt,sequence=0,playbackAge){
   const key=resource(a),meta=data?.[key];if(!meta)return false;
   const image=imageOf(key);let state=ages.get(a);if(!state||state.sequence!==sequence)state={sequence,age:0};else state.age+=Math.max(0,dt);ages.set(a,state);const age=playbackAge??state.age;
   if(!image.complete||!image.naturalWidth)return false;
   // 원본 프레임/유지 시간. 이벤트→시퀀스 선택은 웹판 정책으로 분리한다.
   const seq=meta.sequences[sequence]||meta.sequences[0],total=seq.frames.reduce((n,f)=>n+f[1],0);
   let tick=age*60;if(seq.loop)tick%=total;else tick=Math.min(total-1e-6,tick);
   let frame=seq.frames.at(-1)[0];for(const [cell,hold] of seq.frames){if(tick<hold){frame=cell;break;}tick-=hold;}
   ctx.drawImage(image,frame*meta.width,0,meta.width,meta.height,a.x+meta.left,a.y+meta.top,meta.width,meta.height);
   return true;
  }
  function imageOf(key){if(!images.has(key)){const im=new Image();im.src=`assets/hunt/${key}.png`;images.set(key,im);}return images.get(key);}
  // 샷: 쏜 자리마다 탄 시트 0번(불꽃), 맞으면 그 자리에 공용 시트 16·17번(맞은 디지몬 그림 넓이 > 0x240이면 큰 쪽)
  // (원본 overlay9_0 0x212593C·0x2125AD4, 0x21259F4·0x2125A3C — 그림 넓이는 +0x508 = 높이×너비)
  const HIT_BIG_AREA=0x240;
  function shotSpark(x,y,shot){const art=shotArt(shot);return {x,y,art,artSequence:0,left:duration({art},0)};}
  function shotHit(x,y,area){const sequence=area>HIT_BIG_AREA?0:1;return {x,y,art:'hit',artSequence:sequence,left:duration({art:'hit'},sequence)};}
  // 스파크 와이어 감전: 디지몬 자리 10px 위에 스파크 시트 2번 (원본 0x2115A90)
  function sparkShock(x,y){return {x,y:y-10,art:'sparkwire',artSequence:2,left:duration({art:'sparkwire'},2)};}
  // 와이어: 양 끝에 말뚝(0번), 말뚝에서 가운데까지 줄(1번 칸의 8×8 OAM, 원점 (0,−4))을 늘여 회전해 그린다.
  // 원본은 줄 그림 두 장을 각 말뚝에서 가운데로 향하게(각도와 각도+180°) 길이의 절반만큼 늘인다 (0x2126120~0x2126158, 0x2127258~0x2127304).
  const SEGMENT={x:0,y:-4,w:8,h:8};
  function drawWire(ctx,a,b,g,alpha=1){
   const key=wireArt(g),meta=data?.[key];if(!meta)return false;
   const image=imageOf(key);if(!image.complete||!image.naturalWidth)return false;
   const len=Math.hypot(b.x-a.x,b.y-a.y),angle=Math.atan2(b.y-a.y,b.x-a.x),cell=f=>meta.sequences[f].frames[0][0]*meta.width;
   const prev=ctx.globalAlpha;ctx.globalAlpha=prev*alpha;
   if(len>0)for(const [p,turn] of [[a,angle],[b,angle+Math.PI]]){
    ctx.save();ctx.translate(p.x,p.y);ctx.rotate(turn);
    ctx.drawImage(image,cell(1)+SEGMENT.x-meta.left,SEGMENT.y-meta.top,SEGMENT.w,SEGMENT.h,0,SEGMENT.y,len/2,SEGMENT.h);
    ctx.restore();
   }
   for(const p of [a,b])ctx.drawImage(image,cell(0),0,meta.width,meta.height,p.x+meta.left,p.y+meta.top,meta.width,meta.height);
   ctx.globalAlpha=prev;return true;
  }
  return {draw,resource,duration,retirement,drawRetiring,retirementFrame,explosion,drawExplosion,flashAlpha,trapLayers,drawTrap,shotArt,wireArt,shotSpark,shotHit,sparkShock,drawWire,HIT_BIG_AREA};
 };
})(typeof window!=='undefined'?window:globalThis);
