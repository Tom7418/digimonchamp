'use strict';
// 도트 그림이 소수 배율에서 깨지지 않게 그리는 도구 (형규 지정 2026-12-01 '도트 깨짐 해결', docs/design.md 'HD 도트').
//  1) fit: 캔버스의 실제 픽셀 수를 화면에 보이는 크기 × 기기 배율(DPR)로 맞춘다. 브라우저가 캔버스를 통째로 늘리지 않는다.
//     게임 코드는 그대로 논리 좌표(예: 960×560)로 그리고, 프레임마다 setTransform(k)으로 실제 픽셀에 옮긴다.
//  2) install: 그 컨텍스트의 drawImage를 감싸, 부드럽게 끄기(imageSmoothingEnabled=false)로 그릴 때
//     실제 배율이 정수가 아니면 'sharp-bilinear'로 그린다 — 원본을 배율보다 작은 가장 큰 정수배(내림)로 또렷하게 키운
//     중간 그림을 만들어 두고, 남은 1~2배만 부드럽게 늘린다. 점 크기가 고르고 점 경계만 1px 안쪽으로 섞인다.
//     절충안(형규 결정 2026-12-01): 실제 배율이 2 미만이면 원작처럼 가장 가까운 점으로 그린다(작은 창에서 흐려지지 않게).
//     2 이상이면서 정수가 아닐 때만 sharp-bilinear, 정수에 가깝거나 4 이상이면(점 하나가 4px 이상) 원래대로 그린다.
//     디지몬은 game.js sprite()가 정수 배율에 가까우면 정수로 맞춰(snap) 아예 또렷하게 그린다.
//  3) markHD: 고해상도(HD) 그림은 늘 부드럽게 줄여 그린다.
(function(root){
 const MIN_SHARP=2,MAX_PRESCALE=4,CACHE_LIMIT=160,EPS=0.05;
 const cache=new Map(),ids=new WeakMap(),hd=new WeakSet(),dynamic=new WeakMap(),scratch=new WeakMap();let nextId=1;
 const idOf=img=>{let id=ids.get(img);if(!id){id=nextId++;ids.set(img,id);}return id;};
 const normalMode={smoothing:false,isHD:false};
 function makeCanvas(w,h){
  if(typeof OffscreenCanvas==='function')return new OffscreenCanvas(w,h);
  if(typeof document!=='undefined'){const c=document.createElement('canvas');c.width=w;c.height=h;return c;}
  return null;
 }
 /** 원본의 (sx,sy,sw,sh) 조각을 n배(정수)로 또렷하게 키운 그림. 최근 것 CACHE_LIMIT개만 남긴다 */
 // 매 프레임 내용이 바뀌는 캔버스(markDynamic, 예: 사냥터 물결)는 캐시하지 않고 그 그림 전용 작업 캔버스 하나를 다시 쓴다.
 // 예전에는 같은 키로 캐시해 카메라가 멈추면 첫 프레임이 굳고, 움직이면 프레임마다 큰 캔버스를 새로 만들었다(0.52.1 최적화).
 // 내용이 바뀌면 그 쪽에서 touch(img)로 판을 올린다. 판·조각·배율이 같으면 지난 결과를 그대로 쓴다.
 function prescaledDynamic(img,sx,sy,sw,sh,n){
  const w=Math.ceil(sw*n),h=Math.ceil(sh*n),version=dynamic.get(img),key=`${version}:${sx},${sy},${sw},${sh}@${n}`;
  let s=scratch.get(img);
  if(!s){const c=makeCanvas(w,h);if(!c)return null;s={canvas:c,key:null};scratch.set(img,s);}
  if(s.key!==key){
   const c=s.canvas;
   if(c.width<w||c.height<h){c.width=Math.max(c.width,w);c.height=Math.max(c.height,h);}
   const g=c.getContext('2d');g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,w,h);g.imageSmoothingEnabled=false;g.drawImage(img,sx,sy,sw,sh,0,0,w,h);
   s.key=key;
  }
  return {canvas:s.canvas,w,h};
 }
 // HD 그림 크기 맞춤 캐시 (형규 지정 2026-12-26 최적화): HD 시트(4배)를 프레임마다 고품질로 줄이면 디지몬 30마리에 프레임당 수십 ms가 든다
 // (헤드리스·CPU 4배 제한 측정 23ms → 4ms). 화면에 보일 실제 픽셀 크기로 한 번 줄여 두고 그대로 붙인다.
 // 확대·축소 중처럼 크기가 매 프레임 바뀌면 만들지 않는다 — 같은 그림이 같은 크기로 두 번 이어 요청될 때만 만든다
 // 메모리 상한은 장 수가 아니라 픽셀 수(1600만 = 약 64MB). 밀려나는 일이 잦으면(1초에 40장 넘게) 2초 동안 캐시를 쉬고 바로 그린다
 const HD_PIXEL_LIMIT=16e6,hdCache=new Map(),hdLastSize=new WeakMap();
 let hdPixels=0,hdEvicted=0,hdWindow=0,hdPausedUntil=0;
 function downscaledHD(img,sx,sy,sw,sh,W,H){
  const key=`${idOf(img)}:${sx},${sy},${sw},${sh}>${W}x${H}`;
  let c=hdCache.get(key);
  if(c){hdCache.delete(key);hdCache.set(key,c);return c;}
  const size=`${W}x${H}`,stable=hdLastSize.get(img)===size;hdLastSize.set(img,size);
  const now=clock();
  if(!stable||now<hdPausedUntil||W*H>HD_PIXEL_LIMIT/8)return null;
  c=makeCanvas(W,H);if(!c)return null;
  const g=c.getContext('2d');g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';g.drawImage(img,sx,sy,sw,sh,0,0,W,H);
  hdCache.set(key,c);hdPixels+=W*H;
  if(now-hdWindow>1000){hdWindow=now;hdEvicted=0;}
  while(hdPixels>HD_PIXEL_LIMIT&&hdCache.size>1){
   const [k,old]=hdCache.entries().next().value;hdCache.delete(k);hdPixels-=old.width*old.height;
   if(++hdEvicted>40){hdPausedUntil=now+2000;hdEvicted=0;}
  }
  return c;
 }
 function prescaled(img,sx,sy,sw,sh,n){
  const key=`${idOf(img)}:${sx},${sy},${sw},${sh}@${n}`;
  let c=cache.get(key);
  if(c){cache.delete(key);cache.set(key,c);return c;}
  c=makeCanvas(Math.ceil(sw*n),Math.ceil(sh*n));if(!c)return null;
  const g=c.getContext('2d');g.imageSmoothingEnabled=false;g.drawImage(img,sx,sy,sw,sh,0,0,sw*n,sh*n);
  cache.set(key,c);
  if(cache.size>CACHE_LIMIT)cache.delete(cache.keys().next().value);
  return c;
 }
 // 화면 위치·크기 캐시 (형규 지정 2026-12-26 최적화, 30마리 기준): 매 프레임 getBoundingClientRect를 부르면 그 프레임에 바뀐
 // 글자(시계·상태 칸) 때문에 브라우저가 레이아웃을 그 자리에서 다시 계산한다. 창 크기·스크롤·요소 크기가 바뀌면 바로,
 // 그 밖에는 0.25초마다 다시 잰다(위쪽 요소 높이가 바뀌어 위치만 밀린 경우)
 // 경기장과 문자 레이어는 배틀마다 교체된다. 수명이 끝난 요소를 크기 캐시가 붙잡지 않도록 한다.
 const rects=new WeakMap(),RECT_TTL=250;let rectEpoch=0;
 const bump=()=>{rectEpoch++;};
 const resizeObs=typeof ResizeObserver!=='undefined'?new ResizeObserver(bump):null;
 if(root.addEventListener){
  root.addEventListener('resize',bump);root.addEventListener('orientationchange',bump);
  root.addEventListener('scroll',bump,{capture:true,passive:true});
  root.visualViewport?.addEventListener?.('resize',bump);
 }
 const clock=()=>(root.performance?.now?.()??Date.now());
 function rect(el){
  if(!el?.getBoundingClientRect)return null;
  const now=clock();let e=rects.get(el);
  if(e&&e.epoch===rectEpoch&&now-e.at<RECT_TTL)return e.r;
  if(!e){e={};rects.set(el,e);try{resizeObs?.observe(el);}catch{}}
  e.r=el.getBoundingClientRect();e.at=now;e.epoch=rectEpoch;
  return e.r;
 }
 /** 캔버스 실제 픽셀을 보이는 크기 × DPR로 맞추고 논리 → 실제 배율 k를 돌려준다 */
 function fit(canvas,w,h){
  const r=rect(canvas);
  if(!r||!(r.width>0))return canvas.width/w;
  const dpr=Math.min(3,Math.max(1,root.devicePixelRatio||1));
  const k=Math.max(0.25,Math.round(r.width*dpr)/w),W=Math.round(w*k),H=Math.round(h*k);
  if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H;}
  return W/w;
 }
 /** 프레임 시작: 논리 좌표로 그리도록 배율을 걸고 도트용 설정으로 되돌린다 */
 function begin(ctx,k){ctx.setTransform(k,0,0,k,0,0);ctx.imageSmoothingEnabled=false;}
 /** 그리기 방식 결정 (시험용으로 따로 뺌): 'native' | 'smooth' | n(정수배 중간 그림) */
 function plan(scale,{smoothing,isHD}){
  if(isHD)return 'smooth';
  if(smoothing||!(scale>=MIN_SHARP))return 'native';
  if(Math.abs(scale-Math.round(scale))<EPS||scale>=MAX_PRESCALE)return 'native';
  return Math.floor(scale);
 }
 // 한 프레임에서 평행 이동·좌우 반전만 다른 그림은 두 축의 배율이 같다.
 // 확대, 창 크기, DPR은 다음 프레임에서 새로 읽는다.
 const drawWithAxes=new WeakMap();
 function axesOf(ctx){
  const m=ctx.getTransform();
  return {x:Math.hypot(m.a,m.b),y:Math.hypot(m.c,m.d)};
 }
 function spriteBatch(ctx){
  const draw=drawWithAxes.get(ctx);
  if(!draw||!ctx.getTransform)return null;
  const axes=axesOf(ctx);
  return {
   snapScale:scale=>snapAt(axes.x,scale,0.12),
   drawImage:draw.bind(null,axes)
  };
 }
 function install(ctx){
  if(!ctx||ctx.__pixelScale)return ctx;
  const native=ctx.drawImage.bind(ctx);
  ctx.__pixelScale=true;
  // drawImage의 세 가지 호출 형식을 유지한다. 개체와 말풍선마다 인수 배열을 만들지 않는다.
  function direct(count,img,x,y,w,h,dx,dy,dw,dh){
   if(count===3)return native(img,x,y);
   if(count===5)return native(img,x,y,w,h);
   return native(img,x,y,w,h,dx,dy,dw,dh);
  }
  function draw(axes,img,x0,y0,w0,h0,x1,y1,w1,h1){
   const count=arguments.length-1; // 묶음 배율 제외
   if(count!==3&&count!==5&&count!==9)return native.apply(null,Array.prototype.slice.call(arguments,1));
   const iw=img&&(img.naturalWidth||img.videoWidth||img.width),ih=img&&(img.naturalHeight||img.videoHeight||img.height);
   const crop=count===9;
   const sx=crop?x0:0,sy=crop?y0:0,sw=crop?w0:iw,sh=crop?h0:ih;
   const dx=crop?x1:x0,dy=crop?y1:y0,dw=crop?w1:count===5?w0:iw,dh=crop?h1:count===5?h0:ih;
   if(!iw||!ih||!ctx.getTransform||!(sw>0&&sh>0&&dw!==0&&dh!==0))
    return direct(count,img,x0,y0,w0,h0,x1,y1,w1,h1);
   let how='smooth';
   if(!hd.has(img)){
    if(ctx.imageSmoothingEnabled)return direct(count,img,x0,y0,w0,h0,x1,y1,w1,h1);
    const {x,y}=axes||axesOf(ctx);
    const scale=Math.max(x*Math.abs(dw/sw),y*Math.abs(dh/sh));
    how=plan(scale,normalMode);
   }
   if(how==='native')return direct(count,img,x0,y0,w0,h0,x1,y1,w1,h1);
   const before=ctx.imageSmoothingEnabled,quality=ctx.imageSmoothingQuality;
   // HD 그림을 줄일 때만 'high'. 정수배로 키운 중간 그림의 남은 1~2배 확대(sharp-bilinear)는 'low'(양선형)이면 충분하고
   // 'high'는 화면 전체 크기 그림에서 아주 느리다(사냥터 물결: 0.52.1 최적화)
   ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality=how==='smooth'?'high':'low';
   try{
    if(how==='smooth'){
     // 실제 픽셀 크기로 한 번 다시 그려 둔다(화면 배율이 높으면 HD 시트도 키워서 그리므로 줄일 때·키울 때 모두)
     const {x:ax,y:ay}=axes||axesOf(ctx),W=Math.round(Math.abs(dw)*ax),H=Math.round(Math.abs(dh)*ay);
     const c=W>0&&H>0?downscaledHD(img,sx,sy,sw,sh,W,H):null;
     if(c){ctx.imageSmoothingQuality='low';native(c,0,0,W,H,dx,dy,dw,dh);}
     else native(img,sx,sy,sw,sh,dx,dy,dw,dh);
    }
    else{
     const d=dynamic.has(img)?prescaledDynamic(img,sx,sy,sw,sh,how):null;
     const c=d?d.canvas:dynamic.has(img)?null:prescaled(img,sx,sy,sw,sh,how);
     if(c)native(c,0,0,d?d.w:c.width,d?d.h:c.height,dx,dy,dw,dh);else{ctx.imageSmoothingEnabled=before;direct(count,img,x0,y0,w0,h0,x1,y1,w1,h1);}
    }
   }finally{ctx.imageSmoothingEnabled=before;ctx.imageSmoothingQuality=quality;}
  }
  drawWithAxes.set(ctx,draw);
  ctx.drawImage=draw.bind(null,null);
  return ctx;
 }
 /** 디지몬처럼 기준점(발끝)을 원점으로 그리는 그림의 배율을 정수 실제 배율에 맞춘다. 차이가 tolerance(비율) 안일 때만 */
 function snapScale(ctx,scale,tolerance=0.12){
  if(!ctx?.getTransform||!(scale>0))return scale;
  return snapAt(axesOf(ctx).x,scale,tolerance);
 }
 function snapAt(k,scale,tolerance){
  const s=k*scale;
  if(!(k>0)||s>=MAX_PRESCALE)return scale;
  const n=Math.max(1,Math.round(s));
  return Math.abs(s-n)/s<=tolerance?n/k:scale;
 }
 root.PixelScale={fit,rect,begin,hdStats:()=>({entries:hdCache.size,pixels:hdPixels,paused:hdPausedUntil>clock()}),install,snapScale,spriteBatch,markHD:img=>{if(img)hd.add(img);return img;},markDynamic:img=>{if(img&&!dynamic.has(img))dynamic.set(img,0);return img;},touch:img=>{if(img&&dynamic.has(img))dynamic.set(img,dynamic.get(img)+1);},plan,MIN_SHARP,MAX_PRESCALE};
})(typeof window!=='undefined'?window:globalThis);
