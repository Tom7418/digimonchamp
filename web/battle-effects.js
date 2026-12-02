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
  const fx=root.BATTLE_FX3D,fxImage=fx?Object.assign(new Image(),{src:'assets/battle/fx3d.png'}):null;let fx3d=[];
  const grown=u=>(root.ChampCore?.getSpecies?.(u.speciesId)?.stage??0)>=4;
  // 형규 지정(2026-12-02): 일반 공격 타격광은 원작 크기보다 작게(65%)
  const FX_SIZE={hitspark_small:.65,hitspark_big:.65};
  function add3d(name,x,y,delay,event){if(fx?.effects[name])fx3d.push({name,x,y,age:-Math.max(0,delay),event});}
  function add(event,units,before,actorScale,windup,shownLoss){
   const timing=addEffect(event,units,before,actorScale,windup);
   if(timing?.lead)pending.set(event,{shownLoss,before:before?.get(event.to)});
   if(event.type==='hit'){
    const a=units.find(u=>u.id===event.from),t=units.find(u=>u.id===event.to);
    // 필살기: 시전자 발밑 고리(earth_hit, 0x02121CA4), 명중하면 대상에 s_impact(공격한 쪽 크기). 일반 공격 명중은 hitspark(맞은 쪽 크기)
    if(event.special&&a)add3d('earth_hit',a.x,a.y,0,event);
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
    const t=e.event&&units?.find(u=>u.id===(e.name==='earth_hit'?e.event.from:e.event.to));
    if(e.age<0&&t){e.x=t.x;e.y=e.name==='earth_hit'?t.y:t.y-10;}
    e.age+=Math.max(0,dt);
   }
   fx3d=fx3d.filter(e=>e.age*fx.tickRate<fx.effects[e.name].frames);
   arrivals.push(...(skills?.drain()||[]));
   for(const event of arrivals)pending.delete(event);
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
  function draw(ctx,scale=1){
   // 발밑 고리는 디지몬 뒤가 아니라 효과 층 맨 아래에 먼저 그린다
   if(fxImage?.complete&&fxImage.naturalWidth)for(const e of [...fx3d].sort((a,b)=>(a.name==='earth_hit'?0:1)-(b.name==='earth_hit'?0:1))){
    if(e.age<0)continue;
    const m=fx.effects[e.name],i=Math.floor(e.age*fx.tickRate);if(i>=m.frames)continue;
    const k=scale/m.px*(FX_SIZE[e.name]??1);
    ctx.drawImage(fxImage,(i%m.cols)*m.w,m.y+Math.floor(i/m.cols)*m.h,m.w,m.h,e.x-m.ox*k,e.y-m.oy*k,m.w*k,m.h*k);
   }
   skills?.draw(ctx,scale);
   for(const e of effects){
    if(e.age<0||e.kind==='guard'||e.kind==='spark3d')continue;
    if(e.kind==='hit'){
     let t=e.age*data.tickRate,cell=data.hit.frames[0][0];
     for(const f of data.hit.frames){cell=f[0];if(t<f[1])break;t-=f[1];}
     if(hitImage.complete&&hitImage.naturalWidth)ctx.drawImage(hitImage,cell*data.width,0,data.width,data.height,e.x-data.width*scale/2,e.y-data.height*scale/2,data.width*scale,data.height*scale);
    }else{
     const image=healImages[Math.min(5,Math.floor(e.age*6))];
     if(image.complete&&image.naturalWidth)ctx.drawImage(image,e.x-16*scale,e.y-16*scale,32*scale,32*scale);
    }
   }
  }
  return {add,tick,draw,drain:()=>arrivals.splice(0),visualUnit,get busy(){return effects.some(e=>e.pending)||skills?.busy||false;},get ready(){return skills?.ready??true;},get count(){return effects.length+fx3d.length+(skills?.count||0);}};
 }
 root.createBattleEffects=createBattleEffects;
 if(typeof module!=='undefined')module.exports={createBattleEffects};
})(typeof window!=='undefined'?window:globalThis);
