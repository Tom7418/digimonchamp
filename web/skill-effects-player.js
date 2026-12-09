'use strict';
(function(root){
 // 원본 0x21285ee/0x2129611: 발사/비행/명중 NANR, 속도, 오프셋·배율. 대상 이동/충돌은 확정된 웹 이벤트를 따른다.
 root.createBattleSkillEffects=function(data=root.BATTLE_SKILL_EFFECTS,lobEffects=root.BATTLE_LOB_EFFECTS,throwEffects=root.BATTLE_THROW_EFFECTS){
  const image=new Image();image.src='assets/battle/skill-effects.png';let jobs=[];const arrivals=[];
  // 투척 기술 7종(tools/extract_throw_effects.py): 따로 변환한 아틀라스. 뱅크 키는 't'+원본 뱅크 번호라 기존 뱅크와 겹치지 않는다.
  const throwImage=throwEffects?Object.assign(new Image(),{src:throwEffects.image}):null;
  const bank=ref=>throwEffects?.banks[ref[0]]??data.banks[ref[0]];
  const throwRecord=record=>{const t=throwEffects?.records[record];return t&&{...t,impact:data?.records[record]?.impact??null};};
  const sequence=ref=>bank(ref).sequences[ref[1]];
  const duration=(ref,frameTicks)=>ref?sequence(ref).frames.reduce((n,f)=>n+(frameTicks??f[1]),0)/data.tickRate:0;
  // 직선 탄(엔진이 위치·충돌을 정함, 2026-12-10 원본 0x21285EE): 쏜 자리에서 엔진과 같은 속도로 곧게 날아가고,
  // 엔진이 맞힘('hit' e.shot)이나 빗나감('shotEnd')을 알리면 그 자리에서 끝 그림을 보여 준다.
  const shots=new Map();
  function addShot(event,units,shot,actorScale=1){
   const d=data?.records[event.skill?.record],a=units.find(u=>u.id===event.from),t=units.find(u=>u.id===event.to);
   if(!d||!a||!t||!shot)return null;
   const flip=t.x>a.x,o=d.muzzleOffset||d.flightOffset||[0,0,1];
   const job={shot:shot.id,d,event,flip,actorScale,from:{x:a.x,y:a.y+14},muzzle:{x:a.x+(flip?1:-1)*o[0]*actorScale,y:a.y+14+o[1]*actorScale},
    x:shot.x,y:shot.y,vx:shot.vx,vy:shot.vy,wait:shot.wait,age:0,lead:Infinity,tail:0,arrived:true};
   shots.set(shot.id,job);jobs.push(job);
   return {lead:0,hold:0,kind:d.kind};
  }
  function endShot(id,at,hit,event){
   const j=shots.get(id);shots.delete(id);
   if(!j)return null;
   jobs=jobs.filter(x=>x!==j);
   const tail=Math.max(duration(j.d.finish,j.d.finishFrameTicks),hit?duration(j.d.impact):0);
   if(!tail)return {lead:0,hold:0};
   jobs.push({d:j.d,event:event||j.event,flip:j.flip,start:at,end:at,from:j.from,actorScale:j.actorScale,age:0,lead:0,tail,arrived:true,missed:!hit});
   return {lead:0,hold:tail};
  }
  function add(event,units,before,actorScale=1,windup=0){
   if(event.type==='hit'&&event.shot)return endShot(event.shot,event.at||{x:units.find(u=>u.id===event.to)?.x??0,y:(units.find(u=>u.id===event.to)?.y??0)-10},event.damage!==0,event);
   if(event.type!=='hit'||!event.special)return null;
   const record=event.skill?.record;
   const d=throwRecord(record)??lobEffects?.[record]??data?.records[record],a=units.find(u=>u.id===event.from),t=units.find(u=>u.id===event.to);
   if(!d||!a||!t)return null;
   // 미해석 스크립트는 이미 확인한 대상 타격 그림만 사용한다. 비행 궤적을 임의로 만들지 않는다.
   const travels=d.kind==='projectile'||d.kind==='beam'||d.kind==='lob';
   if(!travels&&(!(d.impact||d.finish)||event.damage===0))return null;
   // 투사체 원본도 왼쪽을 본다. 그림 반전과 좌표 진행 부호를 분리한다.
   const flip=t.x>a.x,sign=flip?1:-1,off=d.flightOffset||[0,0,1];
   const sourceOrigin=data.actorOrigins?.[a.speciesId];
   const from=sourceOrigin?{x:a.x+(flip?-1:1)*sourceOrigin[0]*actorScale,y:a.y+14+sourceOrigin[1]*actorScale}:{x:a.x,y:a.y};
   const start={x:from.x+sign*off[0]*actorScale,y:from.y+off[1]*actorScale},end={x:t.x,y:t.y-10};
   const lead=travels?Math.hypot(end.x-start.x,end.y-start.y)/(d.speed*data.tickRate):0;
   const beam=d.kind==='beam'?data.beam:null;
   const activeEnd=beam?Math.max(lead,(beam.growDelayFrames+Math.ceil(1/beam.widthStep)-1)/data.tickRate):0;
   const tail=beam?Math.max(activeEnd-lead+Math.ceil(1/beam.widthStep)/data.tickRate,duration(d.impact)):Math.max(duration(d.finish,d.finishFrameTicks),duration(d.impact));
   jobs.push({d,event,from,actorScale,start,end,flip,age:-windup,lead,tail,activeEnd,arrived:windup+lead===0,before:before?.get(t.id)});
   return {lead:windup+lead,hold:windup+lead+tail,lockActor:d.kind==='beam',kind:d.kind,windup};
  }
  function tick(dt,units,allows){
   for(const j of jobs){
    if(allows&&!allows(j.event))continue;
    if(j.shot){
     // 엔진과 같은 준비 시간(SHOT_WINDUP) 뒤 같은 속도로 곧게 (경기장 밖은 엔진이 끝을 알릴 때까지 계속)
     let step=Math.max(0,dt);const w=Math.min(step,Math.max(0,j.wait-j.age));j.age+=step;step-=w;
     j.x+=j.vx*step;j.y+=j.vy*step;continue;
    }
    j.age+=Math.max(0,dt);
    if(j.arrived)continue;
    const target=units?.find(u=>u.id===j.event.to);
    if(target&&j.d.kind!=='beam')j.end={x:target.x,y:target.y-10};
    if(j.age>=j.lead){j.arrived=true;arrivals.push(j.event);}
   }
   jobs=jobs.filter(j=>j.age<j.lead+j.tail);
  }
  function drawRef(ctx,ref,x,y,age,scale=1,flip=false,options={}){
   if(!ref)return;
   const art=bank(ref),source=throwEffects?.banks[ref[0]]?throwImage:image;
   if(!source.complete||!source.naturalWidth)return;
   const {frameTicks}=options;
   const s=sequence(ref),total=duration(ref,frameTicks)*data.tickRate;let tick=Math.max(0,age)*data.tickRate;
   if(tick>=total){if(!s.loop&&!options.hold)return;if(!s.loop)tick=total-1e-6;else {const intro=s.frames.slice(0,s.start).reduce((n,f)=>n+(frameTicks??f[1]),0);tick=intro+(tick-total)%(total-intro);}}
   let ci=s.frames.at(-1)[0];for(const [cell,hold] of s.frames){const ticks=frameTicks??hold;ci=cell;if(tick<ticks)break;tick-=ticks;}
   const c=art.cells[ci];ctx.save();ctx.translate(x,y);if(options.angle)ctx.rotate(options.angle);ctx.scale((flip?-1:1)*(options.x??scale),options.y??scale);
   ctx.drawImage(source,c.x,c.y,c.w,c.h,c.left,c.top,c.w,c.h);ctx.restore();
  }
  function draw(ctx,scale=1){
   for(const j of jobs){
    const age=j.age,d=j.d;
    if(j.shot){
     if(age<j.wait)continue; // 준비 동작 중에는 그리지 않는다
     const fly=age-j.wait;
     if(d.muzzle&&fly<duration(d.muzzle)){const o=d.muzzleOffset;drawRef(ctx,d.muzzle,j.from.x+(j.flip?1:-1)*o[0]*j.actorScale,j.from.y+o[1]*j.actorScale,fly,o[2]*scale,j.flip);}
     drawRef(ctx,d.flight,j.x,j.y,fly,(d.flightOffset?.[2]||1)*scale,j.flip);
     continue;
    }
    if(age<0)continue; // 준비 동작 중에는 발사광·투사체·빔을 그리지 않는다.
    if(d.kind==='beam'){
     const b=data.beam,dx=j.end.x-j.start.x,dy=j.end.y-j.start.y,distance=Math.hypot(dx,dy)||1;
     const frame=Math.floor(age*data.tickRate+1e-7),endFrame=Math.ceil(j.activeEnd*data.tickRate);
     // VM의 길이 변수는8에서 시작하지만 몸통 배율은(길이-8)/8이다.
     const length=Math.min(b.maxLength,b.initialLength+d.speed*Math.min(frame,endFrame))-b.initialLength;
     const width=age<j.activeEnd?Math.min(1,b.widthStep*(1+Math.max(0,frame-b.growDelayFrames))):Math.max(0,1-b.widthStep*Math.floor((age-j.activeEnd)*data.tickRate+1e-7));
     const thickness=Math.sqrt(width),angle=Math.atan2(dy,dx),head=j.event.damage!==0&&age>=j.lead&&age<j.lead+b.hitHeadFrames/data.tickRate?d.hitHead:d.head;
     // 원본 빔은 +X 축 그림을 회전한다. 투사체용 좌우 반전을 중복하지 않는다.
     drawRef(ctx,d.flight,j.start.x,j.start.y,age,scale,false,{angle,x:length/b.axisPixels,y:thickness*scale,hold:true});
     drawRef(ctx,head,j.start.x+dx/distance*length,j.start.y+dy/distance*length,age,scale,false,{angle,y:thickness*scale,hold:true});
     drawRef(ctx,d.origin,j.start.x,j.start.y,age,scale,false,{y:thickness*scale,hold:true});
     if(age>=j.lead&&j.event.damage!==0)drawRef(ctx,d.impact,j.end.x,j.end.y,age-j.lead,scale,j.flip);
    }else if(age<j.lead){
     if(d.muzzle){
      const o=d.muzzleOffset;
      drawRef(ctx,d.muzzle,j.from.x+(j.flip?1:-1)*o[0]*j.actorScale,j.from.y+o[1]*j.actorScale,age,o[2]*scale,j.flip);
     }
     const p=age/j.lead;
     let y=j.start.y+(j.end.y-j.start.y)*p;
     if(d.kind==='lob'){
      // 원작 투척 계열의 속도와 비행 시간으로 상승량을 계산하고 웹의 확정 명중점에 맞춘다.
      const ticks=j.lead*data.tickRate;
      const gravity=10*d.speed/(data.tickRate*Math.sqrt(Math.max(1,ticks)));
      y-=gravity*ticks*ticks*p*(1-p)/2;
     }
     drawRef(ctx,d.flight,j.start.x+(j.end.x-j.start.x)*p,y,age,d.flightOffset[2]*scale,j.flip,{hold:d.kind==='lob'});
    }else{
     drawRef(ctx,d.finish,j.end.x,j.end.y,age-j.lead,(d.flightOffset?.[2]||1)*scale,j.flip,{frameTicks:d.finishFrameTicks});
     if(!j.missed&&j.event.damage!==0)drawRef(ctx,d.impact,j.end.x,j.end.y,age-j.lead,scale,j.flip);
    }
   }
  }
  return {add,addShot,endShot,tick,draw,duration,drain:()=>arrivals.splice(0),visualUnit:u=>jobs.find(j=>!j.arrived&&j.event.to===u.id&&j.before)?.before||u,
   get busy(){return jobs.some(j=>!j.arrived||j.d.kind==='beam');},get count(){return jobs.length;},get ready(){return image.complete&&!!image.naturalWidth;}};
 };
})(window);
