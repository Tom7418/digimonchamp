 'use strict';
(function(root){
 // 확대 대상/전환 시간은 원본 표. 카메라 중심 보간과 유지 시간은 웹 화면 정책.
 root.createBattlePresentation=function(data=root.BATTLE_PRESENTATION_DATA){
  const queue=[];let active=null;
  // 웹판 임시(형규 요청 2026-12-24): 필살기 2배 유지 구간을 0.6배속으로 보여 준다. 원본 확대 스크립트
  // 0x0212416C에서는 속도를 바꾸는 명령을 찾지 못했다(확대·유지·복귀만). 확대·복귀 프레임 수는 원본 그대로.
  const HOLD_SLOW=0.6;
  // track: {windup, lead, kind} — 발사까지·명중까지 시간(초)과 효과 종류. 카메라가 투사체를 따라 대상까지 간다(웹판)
  function add(event,units,duration,action,track={}){
   const frames=event.type==='hit'&&event.special&&data?.records[event.skill?.record];
   const actor=units.find(u=>u.id===event.from);
   if(!frames||!actor)return;
   // 같은 틱의 광역 적중은 시전자/기술 한 번만 강조한다.
   if([active,...queue].some(a=>a&&a.from===event.from&&a.record===event.skill.record))return;
   queue.push({from:event.from,to:event.to,record:event.skill.record,name:event.skill.name,x:actor.x,y:actor.y,
    transition:frames/data.tickRate,hold:Math.max(0,duration),age:0,action,
    windup:Math.max(0,track.windup||0),lead:Math.max(0,track.lead||0),kind:track.kind||null});
   if(!active)active=queue.shift();
  }
  /**
   * dt는 실제로 흐른 시간. 확대·복귀(원본 전환 프레임)는 1배속으로, 2배 유지 구간은 HOLD_SLOW배로 느리게 진행한다.
   * age는 '연출 시간'이라 발사·명중 시점(windup/lead)과 효과 길이는 그대로다. 돌려주는 값은 이번에 재생할 컷인 연출 시간.
   */
  function tick(dt){
   if(!active)return 0;
   const a=active,t=a.transition,peak=t+a.hold,end=peak+t;let left=Math.max(0,dt),played=0;
   while(left>1e-12){
    if(a.age<t){const r=t-a.age;if(left>=r){a.age=t;left-=r;}else{a.age+=left;left=0;}}
    else if(a.age<peak){const r=(peak-a.age)/HOLD_SLOW;if(left>=r){played+=peak-a.age;a.age=peak;left-=r;}else{a.age+=left*HOLD_SLOW;played+=left*HOLD_SLOW;left=0;}}
    else{const r=end-a.age;if(left>=r){a.age=end;left=0;}else{a.age+=left;left=0;}}
   }
   if(a.age>=end)active=queue.shift()||null;
   return played;
  }
  function snapshot(){
   if(!active)return null;
   const a=active,t=a.transition;
   // 원본 VM: 1+sqrt((i+1)/n)로 확대, 2-sqrt((i+1)/n)로 복귀.
   const z=a.age<t?1+Math.sqrt(a.age/t):a.age<t+a.hold?2:2-Math.sqrt(Math.min(1,(a.age-t-a.hold)/t));
   return {...a,zoom:z,dim:(z-1)*data.dimFraction,progress:z-1};
  }
  /**
   * 카메라가 볼 곳 (웹판, 형규 요청 2026-12-02): 원작은 시전자만 확대하지만 투사체가 화면 밖으로 날아가 밋밋해서
   * 투사체·투척은 발사 전까지 시전자, 날아가는 동안 투사체를 따라가고, 명중 뒤에는 대상을 비춘다(2배 유지).
   * 빔과 그 밖의 필살기는 시전자와 대상의 가운데를 비추고 둘 다 들어오도록 확대를 줄인다.
   * pos(id)는 개체의 지금 좌표, fit(dx,dy)는 그 간격이 화면에 들어오는 최대 배율.
   */
  function focusPoint(f,pos,fit){
   const a={x:f.x,y:f.y},t=f.to===undefined?null:pos(f.to);
   if(!t)return {x:a.x,y:a.y,zoom:f.zoom,progress:f.progress};
   const h=f.age-f.transition;
   if(f.kind==='projectile'||f.kind==='lob'){
    const flight=f.lead-f.windup;
    const p=flight>0?Math.min(1,Math.max(0,(h-f.windup)/flight)):(h>=f.lead?1:0);
    const e=p*p*(3-2*p);
    return {x:a.x+(t.x-a.x)*e,y:a.y+(t.y-a.y)*e,zoom:f.zoom,progress:f.progress};
   }
   const top=Math.max(1,Math.min(data?.maxZoom||2,fit(t.x-a.x,t.y-a.y)));
   const zoom=1+(f.zoom-1)*(top-1)/((data?.maxZoom||2)-1);
   return {x:(a.x+t.x)/2,y:(a.y+t.y)/2,zoom,progress:f.progress};
  }
  // 사용자 요청: 0/1 디지털 띠는 표시하지 않는다. 확대와 암전만 유지한다.
  function draw(){}
  return {add,tick,snapshot,draw,focusPoint,slow:HOLD_SLOW,get busy(){return !!active;}};
 };
})(typeof window!=='undefined'?window:globalThis);
