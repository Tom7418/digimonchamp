'use strict';
(function(root){
  /** 결과는 이미 엔진에 반영되어 있다. 이 큐는 저장/진화 규칙을 다시 실행하지 않는다. */
  root.createEvolutionPlayer=function(options){
    const {data,loadSpecies,drawSpecies,valid=()=>true,canStart=()=>true,onStart=()=>{},onComplete=()=>{},onDrain=()=>{},dialog,canvas,skipButton}=options;
    const queue=[],phases=Object.entries(data.phases),total=phases.reduce((n,[,ticks])=>n+ticks,0)/data.tickRate;
    // 조그레스 진화 연출 (웹판, 원작에 없음 — 형규 지정 2026-12-14): 두 디지몬이 마주 보고 → 흰 실루엣으로 다가가 → 이중나선을 그리며 돌다
    // 하나로 겹치고 → 결과 종 실루엣이 부풀어 오른 뒤 원작과 같은 흰 번쩍임으로 나타난다. 그림 칸(빛 구슬·발판)은 원본 effects.png를 쓴다
    const JOGRESS_TICKS={intro:30,approach:45,spiral:80,spin:54,gather:24,whiteout:4,flash:8,reveal:60};
    const JOGRESS_PHASES=Object.entries(JOGRESS_TICKS);
    // 나선은 점점 빨라지는 회전(각도 = SPIRAL_TURNS바퀴·p^K), 두 실루엣도 그 각도로 제자리에서 돈다. 다 겹치는 순간 멈추지 않고
    // 결과 종 실루엣으로 바뀌어 같은 속도로 이어 돌다가 고르게 느려져 RESULT_TURNS바퀴 뒤 정면에서 멈춘다.
    // 끝 속도가 같도록 K = 2·RESULT_TURNS·나선 틱 / (SPIRAL_TURNS·회전 틱) (형규 지정 2026-12-14, 회전 수는 처음 안의 약 2.5배)
    const SPIRAL_TURNS=5,RESULT_TURNS=3;
    const SPIRAL_K=2*RESULT_TURNS*JOGRESS_TICKS.spiral/(SPIRAL_TURNS*JOGRESS_TICKS.spin);
    const SPIRAL_SHRINK=.3; // 나선 끝에서 두 실루엣이 줄어드는 비율 — 결과 종은 이 크기에서 이어 부푼다
    const jogressTotal=JOGRESS_PHASES.reduce((n,[,ticks])=>n+ticks,0)/data.tickRate;
    const totalOf=event=>event?.jogress&&event.partner?jogressTotal:total;
    const JOGRESS_COLORS=['#5fd8ff','#ffb347']; // 몸 쪽·짝 쪽 나선 색 (웹판)
    let active=null,last=null,image=null;
    function artwork(){
      if(!image){image=new Image();image.src='assets/evolution/effects.png';}
      return image;
    }
    function enqueue(event){
      const copy={uid:event.uid,from:event.from,to:event.to,jogress:!!event.jogress,...(event.partner?{partner:event.partner}:{})};
      queue.push(copy);loadSpecies(copy.from);loadSpecies(copy.to);if(copy.partner)loadSpecies(copy.partner);artwork();
    }
    function finish(skipped=false){
      if(active){last={...active.event};active=null;onComplete(last,skipped);}
      if(!queue.length){if(dialog?.open)dialog.close();onDrain(last);last=null;}
    }
    function skip(){if(!active&&queue.length)active={event:queue.shift(),elapsed:0,waiting:0};finish(true);}
    function clear(){queue.length=0;active=null;last=null;if(dialog?.open)dialog.close();}
    function snapshot(){
      if(!active)return null;
      let tick=active.elapsed*data.tickRate,phase='reveal',progress=1;
      const jog=active.event.jogress&&!!active.event.partner;
      for(const [name,ticks] of (jog?JOGRESS_PHASES:phases)){if(tick<ticks){phase=name;progress=tick/ticks;break;}tick-=ticks;}
      if(jog){
        const speciesId=['intro','approach','spiral'].includes(phase)?active.event.from:active.event.to;
        const white=['approach','spiral','spin','gather'].includes(phase);
        return {...active.event,elapsed:active.elapsed,phase,progress,speciesId,white,loading:active.loading};
      }
      let speciesId=active.event.from;
      if(phase==='morph'){
        // 원본의20,18,…,2 틱 간격과 반주기 교대를 사용한다.
        let time=tick;
        for(let period=20;period>=2;period-=2){
          if(time<period){speciesId=time>=period/2?active.event.to:active.event.from;break;}
          time-=period;
        }
      }else if(['hold','whiteout','flash','reveal'].includes(phase))speciesId=active.event.to;
      const white=['gather','morph','hold'].includes(phase);
      return {...active.event,elapsed:active.elapsed,phase,progress,speciesId,white,loading:active.loading};
    }
    function ready(asset){return asset?.image?.complete&&asset.image.naturalWidth>0;}
    function failed(asset){return !asset || (asset.image.complete&&asset.image.naturalWidth===0);}
    function update(dt){
      if(!active){
        while(queue.length&&!valid(queue[0].uid))queue.shift();
        if(!queue.length){if(dialog?.open)dialog.close();if(last){onDrain(last);last=null;}return;}
        if(!canStart(queue[0].uid))return;
        active={event:queue.shift(),elapsed:0,waiting:0,loading:true};
      }
      if(!valid(active.event.uid)){finish(true);return;}
      if(dialog&&!dialog.open)dialog.showModal();
      const from=loadSpecies(active.event.from),to=loadSpecies(active.event.to),fx=artwork();
      const mate=active.event.partner?loadSpecies(active.event.partner):to;
      if(failed(from)||failed(to)||failed(mate)||(fx.complete&&!fx.naturalWidth)){finish(true);return;}
      active.loading=!(ready(from)&&ready(to)&&ready(mate)&&fx.complete&&fx.naturalWidth>0);
      // 그림을 다 불러와 연출이 실제로 시작되는 순간 (원작은 진화 연출 시작에 진화 음악을 튼다 — overlay9_18 0x0211E8AC)
      if(!active.loading&&!active.started){active.started=true;onStart(active.event);}
      const delta=Math.max(0,Number.isFinite(dt)?dt:0);
      if(active.loading){active.waiting+=delta;if(active.waiting>=8){finish(true);return;}}
      else active.elapsed+=delta;
      if(active.elapsed>=totalOf(active.event)){finish();return;}
      if(canvas)draw(canvas.getContext('2d'),canvas.width,canvas.height);
    }
    function cell(ctx,index,x,y,scale=1){
      if(!image?.complete||!image.naturalWidth)return;
      const [bx,by,bw,bh]=data.bounds[index];
      ctx.drawImage(image,index*data.width+bx,by,bw,bh,x-bw*scale/2,y-bh*scale/2,bw*scale,bh*scale);
    }
    /** 원본 빛 구슬 시퀀스(0번)의 지금 칸 */
    function orbCell(elapsed,offset){
      const seq=data.sequences[0],duration=seq.frames.reduce((n,f)=>n+f[1],0);
      let tick=(elapsed*data.tickRate+offset)%duration,index=seq.frames.at(-1)[0];
      for(const [frame,hold] of seq.frames){if(tick<hold){index=frame;break;}tick-=hold;}
      return index;
    }
    function fitScale(id,w,h,share){const a=loadSpecies(id);return Math.min(3.2,(h*.45)/Math.max(1,a.baseline),(w*share)/Math.max(1,a.body));}
    /** DNA 이중나선: 두 가닥(몸 쪽 파랑·짝 쪽 주황)과 가로대를 점으로 찍는다 */
    function helix(ctx,cx,top,bottom,radius,elapsed,alpha){
      if(alpha<=0||radius<1)return;
      ctx.save();ctx.globalAlpha=Math.min(1,alpha);
      const steps=18,dot=4;
      for(let i=0;i<=steps;i++){
        const y=top+(bottom-top)*i/steps,phi=i*.55+elapsed*5.5,sx=Math.sin(phi)*radius;
        const front=Math.cos(phi)>=0;
        if(i%3===0){ctx.fillStyle='rgba(230,252,255,.45)';for(let x=-Math.abs(sx);x<=Math.abs(sx);x+=4)ctx.fillRect(Math.round(cx+x),Math.round(y),2,2);}
        ctx.fillStyle=JOGRESS_COLORS[front?0:1];ctx.fillRect(Math.round(cx+sx-dot/2),Math.round(y-dot/2),dot,dot);
        ctx.fillStyle=JOGRESS_COLORS[front?1:0];ctx.fillRect(Math.round(cx-sx-dot/2),Math.round(y-dot/2),dot,dot);
      }
      ctx.restore();
    }
    /** 제자리 회전: 가로 폭을 cos(각도)로 줄이고 뒷면이면 좌우를 뒤집는다. angle이 없으면 그냥 그린다 */
    function spinDraw(ctx,id,x,y,scale,white,elapsed,flip,angle){
      if(angle==null){drawSpecies(ctx,id,x,y,scale,white,elapsed,flip);return;}
      const sx=Math.cos(angle);
      ctx.save();ctx.translate(x,0);ctx.scale(Math.sign(sx||1)*Math.max(.06,Math.abs(sx)),1);ctx.translate(-x,0);
      drawSpecies(ctx,id,x,y,scale,white,elapsed,flip);ctx.restore();
    }
    function drawJogress(ctx,w,h,state){
      const cx=w/2,foot=h*.72,{phase,progress:p,elapsed}=state,ease=t=>t*t*(3-2*t);
      cell(ctx,data.platformCell,cx,foot+2,1.5);
      // 머리글: 원본 '디지몬 진화!!' 글자와 같은 파랑 도트 글자로 '조그레스 진화!!'
      ctx.save();ctx.font=`bold ${Math.round(Math.min(24,w/18))}px 'Championship HD','Malgun Gothic',sans-serif`;ctx.fillStyle='#007bff';
      ctx.shadowColor='#00244d';ctx.shadowOffsetX=1;ctx.shadowOffsetY=1;ctx.fillText('조그레스 진화!!',cx,48,w-40);ctx.restore();
      const gap=w*.24;
      if(['intro','approach','spiral'].includes(phase)){
        const sa=fitScale(state.from,w,h,.3),sb=fitScale(state.partner,w,h,.3);
        let off=gap,lift=0,depth=0,spinAngle=null;
        if(phase==='approach')off=gap-(gap*.55)*ease(p);
        if(phase==='spiral'){
          const r=gap*.45*(1-ease(p));
          spinAngle=Math.PI*2*SPIRAL_TURNS*Math.pow(p,SPIRAL_K);
          off=r*Math.cos(spinAngle);depth=Math.sin(spinAngle);lift=-18*Math.sin(p*Math.PI);
        }
        const white=state.white,body={id:state.from,x:cx-off,s:sa,flip:true,z:-depth},mate={id:state.partner,x:cx+off,s:sb,flip:false,z:depth};
        // 마주 선 동안은 저마다 작은 발판 위에 (원본 발판 칸)
        if(phase!=='spiral'){const pad=phase==='intro'?1:1-p;ctx.save();ctx.globalAlpha=pad;cell(ctx,data.platformCell,cx-off,foot+2,.8);cell(ctx,data.platformCell,cx+off,foot+2,.8);ctx.restore();}
        if(phase!=='intro')helix(ctx,cx,foot-140,foot-10,phase==='approach'?gap*.3*p:gap*.3*(1-p*.6),elapsed,phase==='approach'?p:1);
        for(const d of [body,mate].sort((a,b)=>a.z-b.z))
          spinDraw(ctx,d.id,d.x,foot+lift,d.s*(phase==='spiral'?1-SPIRAL_SHRINK*p:1)*(1+.08*d.z),white,elapsed,d.flip,spinAngle);
        if(phase!=='intro')for(let i=0;i<8;i++){
          const owner=i%2?mate:body,angle=i*Math.PI/4+elapsed*3.2,rad=26+owner.s*6;
          cell(ctx,orbCell(elapsed,i*9),owner.x+Math.cos(angle)*rad,foot-30+Math.sin(angle)*20-i%3*14,1.2);
        }
      }else{
        const s=fitScale(state.to,w,h,.45);
        if(phase==='spin'){
          // 겹친 두 실루엣이 멈추지 않고 결과 종 실루엣으로 바뀌어 같은 속도로 이어 돈다(가로 폭 = cos 각도, 뒷면은 뒤집기).
          // 처음 크기는 나선 끝의 두 실루엣 키에 맞추고, 고르게 느려지며 부풀어 다 부푼 순간 정면에서 멈춘다
          const a=loadSpecies(state.from),t=loadSpecies(state.to);
          const start=Math.max(.35,Math.min(1,(1-SPIRAL_SHRINK)*fitScale(state.from,w,h,.3)*Math.max(1,a.baseline)/(s*Math.max(1,t.baseline))));
          const phi=Math.PI*2*RESULT_TURNS*(2*p-p*p),swell=start+(1-start)*ease(p);
          helix(ctx,cx,foot-140,foot-10,gap*.12*(1-p),elapsed,1-p);
          spinDraw(ctx,state.to,cx,foot,s*swell,true,elapsed,false,phi);
        }else{
          drawSpecies(ctx,state.to,cx,foot,s,state.white,elapsed,false);
          if(phase==='gather')for(let i=0;i<12;i++){
            // 멈춘 실루엣으로 빛 구슬이 모여든다
            const angle=i*Math.PI/6+elapsed*4,rad=(1-ease(p))*110+12;
            cell(ctx,orbCell(elapsed,i*9),cx+Math.cos(angle)*rad,foot-40+Math.sin(angle)*rad*.5,1.3);
          }
        }
      }
      ctx.font='bold 16px sans-serif';ctx.fillStyle='#c9f5ff';
      // 아래 글자는 조그레스가 끝난 뒤 결과 종 이름만 (형규 지정 2026-12-14 — 재료 두 종 이름은 쓰지 않음)
      if(phase==='reveal'||phase==='flash')ctx.fillText(state.to,cx,h-24,w-30);
      const flash=phase==='whiteout'?p:phase==='flash'?1-p:0;
      if(flash>0){ctx.fillStyle=`rgba(255,255,255,${flash})`;ctx.fillRect(0,0,w,h);}
    }
    function draw(ctx,w,h){
      const state=snapshot();if(!state)return;
      ctx.imageSmoothingEnabled=false;ctx.fillStyle='#071d2b';ctx.fillRect(0,0,w,h);
      ctx.textAlign='center';ctx.fillStyle='#e6fcff';ctx.font='16px sans-serif';
      if(state.loading){ctx.fillText(state.jogress?'조그레스 모습을 불러오는 중…':'진화 모습을 불러오는 중…',w/2,h/2);return;}
      if(state.jogress&&state.partner){drawJogress(ctx,w,h,state);return;}
      const cx=w/2,foot=h*.72;
      const a=loadSpecies(state.speciesId),scale=Math.min(3.2,(h*.45)/Math.max(1,a.baseline),(w*.45)/Math.max(1,a.body));
      cell(ctx,data.platformCell,cx,foot+2,1.5);
      drawSpecies(ctx,state.speciesId,cx,foot,scale,state.white,state.elapsed);
      if(['intro','gather','morph','hold'].includes(state.phase)){
        const seq=data.sequences[0],duration=seq.frames.reduce((n,f)=>n+f[1],0);
        for(let i=0;i<12;i++){
          let tick=(state.elapsed*data.tickRate+i*9)%duration,index=seq.frames.at(-1)[0];
          for(const [frame,hold] of seq.frames){if(tick<hold){index=frame;break;}tick-=hold;}
          // 배치·궤도는 웹판 정책. 그림/프레임/유지 시간은 원본 시퀀스 그대로다.
          const angle=i*Math.PI/6+state.elapsed*2.8,radius=48+Math.min(38,a.body*scale/2);
          cell(ctx,index,cx+Math.cos(angle)*radius,foot-30+Math.sin(angle)*32-i%3*18,1.4);
        }
      }
      cell(ctx,data.labelCell,cx,42,Math.min(1.8,(w-40)/data.bounds[data.labelCell][2]));
      ctx.font='bold 16px sans-serif';ctx.fillStyle='#c9f5ff';
      // 아래 글자는 진화가 끝난 뒤(번쩍임부터) 진화 후 이름만 (형규 지정 2026-12-14). 원작 연출 화면은 이름을 쓰지 않고 메시지 창에 'OO(은)는 △△으로 진화했다!'(txt_list #0)
      if(state.phase==='flash'||state.phase==='reveal')ctx.fillText(state.to,cx,h-24,w-30);
      const flash=state.phase==='whiteout'?state.progress:state.phase==='flash'?1-state.progress:0;
      if(flash>0){ctx.fillStyle=`rgba(255,255,255,${flash})`;ctx.fillRect(0,0,w,h);}
    }
    skipButton?.addEventListener('click',skip);
    dialog?.addEventListener('cancel',event=>{event.preventDefault();skip();});
    function appearance(uid){
      return active?.event.uid===uid?active.event.from:queue.find(event=>event.uid===uid)?.from;
    }
    return {enqueue,update,draw,skip,clear,snapshot,appearance,get busy(){return !!active||queue.length>0;},get total(){return totalOf(active?.event);},jogressTotal};
  };
})(window);
