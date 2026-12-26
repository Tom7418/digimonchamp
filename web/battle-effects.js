'use strict';
// 원본 NCER/NCBR 타격광과 NANR 셀 유지 시간을 재생한다.
(function(root){
 function createBattleEffects(){
  let effects=[];const arrivals=[],pending=new Map();
  const skills=root.createBattleSkillEffects?.();
  const data=root.BATTLE_EFFECT_DATA;
  const hitImage=new Image();hitImage.src='assets/battle/effects.png';
  const healImages=Array.from({length:6},(_,i)=>{const im=new Image();im.src='assets/ui/fx_ring_'+(i+1)+'.png';return im;});
  // 원작 3D 타격 효과(구운 프레임, tools/extract_battle_3d_effects.py). 종 번호 0x48(성숙기 첫 종) 이상이면 큰 쪽(overlay19 0x0211E700·0x0211E740)
  const fx=root.BATTLE_FX3D,fxImage=fx?Object.assign(new Image(),{src:'assets/battle/fx3d.png?v=20261202-buff'}):null;let fx3d=[];
  // SP 대상 글 그림(tools/extract_support_effects.py, 원본 SP 기록 +0x44 → 0x0211FF8C가 대상마다 하나): 'HP회복'·'공격업'·'열 내성 업' 등.
  // 회복·전원 회복은 웹판이 원작 글꼴로 만든 '상태이상회복'(뱅크 'w', 형규 지정 2026-12-25 — 원작은 '열 내성 업')
  const sp=root.BATTLE_SUPPORT_EFFECTS,spImage=sp?Object.assign(new Image(),{src:sp.image+'?v=0.42.1'}):null;let labels=[];
  function addSupportLabel(skill,units,ids){
   const ref=sp?.skills[skill?.id]?.impact;if(!ref)return false;
   for(const id of ids){const t=units.find(u=>u.id===id);if(t)labels.push({ref,id,x:t.x,y:t.y-10,age:0});}
   return true;
  }
  function labelTicks(ref){return sp.banks[ref[0]].sequences[ref[1]].frames.reduce((n,f)=>n+f[1],0);}
  const grown=u=>(root.ChampCore?.getSpecies?.(u.speciesId)?.stage??0)>=4;
  // 형규 지정(2026-12-02): 일반 공격 타격광은 원작 크기보다 작게(65%)
  const FX_SIZE={hitspark_small:.65,hitspark_big:.65};
  // 시전자 쪽에 붙는 효과와 그 높이(발 u.y+14, 몸 가운데 u.y-10). 나머지는 맞은 쪽 몸 가운데
  // earth_hit는 원본에서 바닥에 깔리는 3D 고리라 발밑(u.y+14)에 두고, 몸 가운데 노란 구슬 hypereffect(디지몬만 한 크기)와 함께
  // 디지몬보다 먼저 그리는 층(drawGround)에 그린다(형규 확인 2026-12-09: 효과 층에 있어 디지몬을 가림). 모여드는 파란 선은 디지몬 둘레로 보인다
  const ON_CASTER={earth_hit:14,hypereffect:-10,hypereffect_ring:14},GROUND=new Set(['earth_hit','hypereffect_ring']),FLOOR=new Set(['earth_hit','hypereffect']);
  function add3d(name,x,y,delay,event){
   if(!fx?.effects[name])return;
   // 여러 대상에게 맞는 필살기도 시전자 쪽 효과는 한 번만
   if(name in ON_CASTER&&fx3d.some(e=>e.name===name&&e.event?.from===event?.from&&e.age<.2))return;
   fx3d.push({name,x,y,age:-Math.max(0,delay),event});
  }
  // 능력 강화 표시(0x02117FB0): 강화 번호 1 공격 atkup, 2 방어 defup, 3 민첩 speedup, 4 명중 hitup, 5~9 속성 내성 toleup
  const BUFF_FX={atk:'atkup',def:'defup',spd:'speedup',int:'hitup','열':'toleup','추위':'toleup','천둥':'toleup','빛':'toleup','어둠':'toleup'};
  const ready=()=>fxImage?.complete&&fxImage.naturalWidth>0;
  // 큰 그림 묶음에서 칸을 그때그때 잘라 그리지 않는다(형규 지정 2026-12-26 최적화). fx3d.png는 2048×4973(해독하면 약 41MB),
  // effects.png는 가로 7552라 브라우저 해독 캐시·휴대폰 GPU 한계(한 변 4096)를 넘어, 발밑 고리처럼 매 프레임 그리는 칸마다
  // 큰 그림을 다시 다뤘다(배틀 캔버스 호출 시간의 대부분). 쓰는 칸만 작은 캔버스로 한 번 잘라 기억해 두고 그 조각을 그린다.
  // 화면 없는 테스트(document 없음)에서는 예전처럼 원본에서 바로 그린다
  const slices=new WeakMap(),SLICE_LIMIT=600;
  function slice(img,sx,sy,sw,sh){
   if(typeof document==='undefined'||!document.createElement||!(sw>0&&sh>0))return null;
   let m=slices.get(img);if(!m){m=new Map();slices.set(img,m);}
   const key=sx+','+sy+','+sw+','+sh;let c=m.get(key);
   if(c)return c;
   c=document.createElement('canvas');c.width=sw;c.height=sh;
   const g=c.getContext('2d');if(!g)return null;
   g.drawImage(img,sx,sy,sw,sh,0,0,sw,sh);
   m.set(key,c);if(m.size>SLICE_LIMIT)m.delete(m.keys().next().value);
   return c;
  }
  function drawCell(ctx,img,sx,sy,sw,sh,dx,dy,dw,dh){
   const c=slice(img,sx,sy,sw,sh);
   if(c)ctx.drawImage(c,0,0,sw,sh,dx,dy,dw,dh);else ctx.drawImage(img,sx,sy,sw,sh,dx,dy,dw,dh);
  }
  function cell(ctx,name,i,x,y,k,part){
   const m=fx.effects[name];if(!m)return;i=m.loop?((i%m.frames)+m.frames)%m.frames:i;if(i<0||i>=m.frames)return;
   // part: 'back' 위 절반(디지몬 뒤), 'front' 아래 절반(디지몬 앞)
   const top=part==='front'?Math.round(m.h/2):0,h=part==='back'?Math.round(m.h/2):m.h-top;
   drawCell(ctx,fxImage,(i%m.cols)*m.w,m.y+Math.floor(i/m.cols)*m.h+top,m.w,h,x-m.ox*k,y+(top-m.oy)*k,m.w*k,h*k);
  }
  // 발밑 고리(0x02112274): 모든 디지몬 밑에 늘 돌아간다. 우리 편 circle_my(파랑), 상대 circle(빨강)
  function drawRing(ctx,u,scale,time){
   if(!ready())return false;
   const name=u.team===0?'circle_my':'circle';if(!fx.effects[name])return false;
   cell(ctx,name,Math.floor(time*fx.tickRate),u.x,u.y+14,scale/fx.effects[name].px);return true;
  }
  // 강화 중인 동안(15초) 몸을 도는 고리. 뒤쪽 절반은 디지몬보다 먼저, 앞쪽 절반은 나중에 그린다
  function drawBuff(ctx,u,scale,time,battleTime,part){
   if(!ready()||!u.alive)return;
   const key=Object.entries(u.buffs??{}).find(([,until])=>until>battleTime)?.[0],name=BUFF_FX[key];
   // 원본은 배우 위치에 (s,-s,-s)로 그려 고리가 위치 아래로 약 30단위 걸친다. 웹판 발(u.y+14)에 고리 아래끝이 오게 24단위 올린다
   if(name&&fx.effects[name])cell(ctx,name,Math.floor(time*fx.tickRate),u.x,u.y+14-24*scale,scale/fx.effects[name].px,part);
  }
  function add(event,units,before,actorScale,windup,shownLoss,state){
   // 직선 탄: 쏠 때 시전자 하이퍼 연출과 날아가는 탄, 빗나가면 끝 그림만 (맞으면 아래 'hit'에서 대상 쪽 효과)
   if(event.type==='shot'){
    const a=units.find(u=>u.id===event.from);
    if(a){add3d('hypereffect_ring',a.x,a.y+14,0,event);add3d('earth_hit',a.x,a.y+14,0,event);add3d('hypereffect',a.x,a.y-10,0,event);}
    return skills?.addShot?.(event,units,state?.shots?.find(s=>s.id===event.id),actorScale)??null;
   }
   if(event.type==='shotEnd')return skills?.endShot?.(event.id,{x:event.x,y:event.y},false)??null;
   if(event.type==='support'){addSupportLabel(event.skill,units,event.targets??[]);return null;}
   if(event.type==='heal'&&event.support&&addSupportLabel(event.support,units,[event.to]))return null;
   const timing=addEffect(event,units,before,actorScale,windup);
   if(timing?.lead)pending.set(event,{shownLoss,before:before?.get(event.to)});
   if(event.type==='hit'){
    const a=units.find(u=>u.id===event.from),t=units.find(u=>u.id===event.to);
    // 필살기: 발동 순간 하이퍼 연출(0x0211EABC: 몸 가운데 hypereffect, 발밑 hypereffect_ring)과 시전자 발밑 고리(earth_hit, 0x02121CA4),
    // 명중하면 대상에 s_impact(공격한 쪽 크기). 일반 공격 명중은 hitspark(맞은 쪽 크기)
    if(event.special&&a&&!event.shot){
     add3d('hypereffect_ring',a.x,a.y+14,0,event);
     add3d('earth_hit',a.x,a.y+14,0,event);
     add3d('hypereffect',a.x,a.y-10,0,event);
    }
    if(t&&event.damage!==0){
     const delay=timing?.lead??(event.special?0:windup);
     if(event.special)add3d(a&&grown(a)?'s_impact_b':'s_impact_s',t.x,t.y-10,delay,event);
     else add3d(grown(t)?'hitspark_big':'hitspark_small',t.x,t.y-10,delay,event);
    }
   }
   return timing;
  }
  function addEffect(event,units,before,actorScale,windup=0){
   const skill=skills?.add(event,units,before,actorScale,windup);if(skill)return skill;
   if(!['hit','heal'].includes(event.type))return;
   const target=units.find(u=>u.id===event.to);if(!target)return;
   const delay=event.type==='hit'?windup:0;
   const blocked=event.type==='hit'&&event.damage===0;
   if(blocked&&!delay)return;
   const duration=blocked?0:event.type==='heal'?1:data.hit.frames.reduce((s,f)=>s+f[1],0)/data.tickRate;
   // 일반 공격 타격광은 원작 3D hitspark로 그린다(위 add). e000 시퀀스11은 3D 그림이 없을 때만
   effects.push({kind:blocked?'guard':event.type==='hit'&&fx?'spark3d':event.type,x:target.x,y:target.y-10,age:-delay,duration,pending:delay>0,event});
   if(delay)return {lead:delay,hold:delay+duration};
  }
  function tick(dt,units,allows){
   skills?.tick(dt,units,allows);
   for(const e of effects){
    if(allows&&!allows(e.event))continue;
    e.age+=Math.max(0,dt);
    if(e.pending&&e.age>=0){
     const target=units?.find(u=>u.id===e.event.to);
     if(target){e.x=target.x;e.y=target.y-10;}
     e.pending=false;arrivals.push(e.event);
    }
   }
   effects=effects.filter(e=>e.age<e.duration);
   for(const e of fx3d){
    if(allows&&!allows(e.event))continue;
    const caster=e.name in ON_CASTER,t=e.event&&units?.find(u=>u.id===(caster?e.event.from:e.event.to));
    if(e.age<0&&t){e.x=t.x;e.y=t.y+(caster?ON_CASTER[e.name]:-10);}
    e.age+=Math.max(0,dt);
   }
   fx3d=fx3d.filter(e=>e.age*fx.tickRate<fx.effects[e.name].frames);
   for(const l of labels){const t=units?.find(u=>u.id===l.id);if(t){l.x=t.x;l.y=t.y-10;}l.age+=Math.max(0,dt);}
   labels=labels.filter(l=>l.age*sp.tickRate<labelTicks(l.ref));
   arrivals.push(...(skills?.drain()||[]));
   for(const event of arrivals)pending.delete(event);
  }
  // 경직으로 끊긴 공격 (형규 확인 2026-12-09, 원작: 상대가 먼저 맞히면 준비 중인 공격은 피격 동작으로 끊긴다. overlay19 0x02118A88).
  // 아직 때리는 칸에 닿지 않은(대기 중인) 일반 공격만 지운다. 이미 닿았으면 서로 때린다
  function cancelFrom(id){
   const gone=effects.filter(e=>e.pending&&e.event?.type==='hit'&&!e.event.special&&e.event.from===id).map(e=>e.event);
   if(!gone.length)return [];
   const set=new Set(gone);
   effects=effects.filter(e=>!set.has(e.event));
   fx3d=fx3d.filter(e=>!set.has(e.event));
   for(const event of gone)pending.delete(event);
   return gone;
  }
  function visualUnit(u){
   let hp=u.hp;
   for(const [event,hit] of pending){
    if(event.to!==u.id)continue;
    if(Number.isFinite(hit.shownLoss))hp+=hit.shownLoss;
    else if(hit.before)hp=Math.max(hp,hit.before.hp);
   }
   hp=Math.min(u.maxHp??Infinity,hp);
   return hp>u.hp?{...u,hp,alive:true,riseAt:undefined}:u;
  }
  // 디지몬보다 먼저 그리는 효과(바닥 고리·하이퍼 구슬)
  function drawGround(ctx,scale=1){
   if(!ready())return;
   for(const e of fx3d){
    if(e.age<0||!FLOOR.has(e.name))continue;
    cell(ctx,e.name,Math.floor(e.age*fx.tickRate),e.x,e.y,scale/fx.effects[e.name].px*(FX_SIZE[e.name]??1));
   }
  }
  function draw(ctx,scale=1){
   // 발밑 고리는 디지몬 뒤가 아니라 효과 층 맨 아래에 먼저 그린다
   if(ready())for(const e of [...fx3d].sort((a,b)=>(GROUND.has(a.name)?0:1)-(GROUND.has(b.name)?0:1))){
    if(e.age<0||FLOOR.has(e.name))continue;
    cell(ctx,e.name,Math.floor(e.age*fx.tickRate),e.x,e.y,scale/fx.effects[e.name].px*(FX_SIZE[e.name]??1));
   }
   skills?.draw(ctx,scale);
   if(spImage?.complete&&spImage.naturalWidth)for(const l of labels){
    // 한 칸짜리 시퀀스(31틱). 원본 셀 원점 그대로
    const s=sp.banks[l.ref[0]],seq=s.sequences[l.ref[1]];let t=l.age*sp.tickRate,ci=seq.frames[0][0];
    for(const [c,h] of seq.frames){ci=c;if(t<h)break;t-=h;}
    const c=s.cells[ci];ctx.drawImage(spImage,c.x,c.y,c.w,c.h,l.x+c.left*scale,l.y+c.top*scale,c.w*scale,c.h*scale);
   }
   for(const e of effects){
    if(e.age<0||e.kind==='guard'||e.kind==='spark3d')continue;
    if(e.kind==='hit'){
     let t=e.age*data.tickRate,cell=data.hit.frames[0][0];
     for(const f of data.hit.frames){cell=f[0];if(t<f[1])break;t-=f[1];}
     if(hitImage.complete&&hitImage.naturalWidth)drawCell(ctx,hitImage,cell*data.width,0,data.width,data.height,e.x-data.width*scale/2,e.y-data.height*scale/2,data.width*scale,data.height*scale);
    }else{
     const image=healImages[Math.min(5,Math.floor(e.age*6))];
     if(image.complete&&image.naturalWidth)ctx.drawImage(image,e.x-16*scale,e.y-16*scale,32*scale,32*scale);
    }
   }
  }
  return {sliceStats:()=>[...[fxImage,hitImage]].map(i=>slices.get(i)?.size??0),add,tick,draw,drawGround,drawRing,drawBuff,cancelFrom,drain:()=>arrivals.splice(0),visualUnit,get busy(){return effects.some(e=>e.pending)||skills?.busy||false;},get ready(){return skills?.ready??true;},get count(){return effects.length+fx3d.length+labels.length+(skills?.count||0);}};
 }
 root.createBattleEffects=createBattleEffects;
 if(typeof module!=='undefined')module.exports={createBattleEffects};
})(typeof window!=='undefined'?window:globalThis);
