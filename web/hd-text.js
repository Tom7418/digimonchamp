'use strict';
// 도트 배경/디지몬은 원래 캔버스를 유지하고 글자만 표시 크기×DPR 해상도에서 그린다.
(function(root){
 const layers=new WeakMap(),family='"Championship HD","Malgun Gothic",sans-serif';
 const properties=['textAlign','textBaseline','direction','fillStyle','strokeStyle','lineWidth','lineJoin','miterLimit','globalAlpha','shadowColor','shadowBlur','shadowOffsetX','shadowOffsetY'];
 function font(value){return value.replace(/(\d+(?:\.\d+)?)px.*/,`$1px ${family}`);}
 function create(ctx){
  const canvas=ctx.canvas,parent=canvas?.parentElement;
  if(!parent||!ctx.getTransform||typeof document==='undefined')return null;
  const overlay=document.createElement('canvas');overlay.className='hd-text-layer';overlay.setAttribute('aria-hidden','true');
  Object.assign(overlay.style,{position:'absolute',pointerEvents:'none',zIndex:'1',imageRendering:'auto',border:'0',margin:'0',padding:'0'});
  if(getComputedStyle(parent).position==='static')parent.style.position='relative';
  parent.appendChild(overlay);
  const layer={canvas,parent,overlay,ctx:overlay.getContext('2d'),commands:[],active:false};
  for(const method of ['fillText','strokeText']){
   const native=ctx[method].bind(ctx);
   ctx[method]=function(...args){
    if(!layer.active)return native(...args);
    const styles=Object.fromEntries(properties.map(p=>[p,ctx[p]]));
    layer.commands.push({method,args,styles,font:font(ctx.font),matrix:ctx.getTransform()});
   };
  }
  const fillRect=ctx.fillRect.bind(ctx);
  ctx.fillRect=function(...args){
   fillRect(...args);
   // HUD 덮개가 그려질 때 그 아래에 기록된 월드 글자도 지운다.
   // 앞에 글자가 없으면 지울 내용도 없으므로 변환 행렬을 복사하지 않는다.
   if(layer.active&&layer.commands.length&&ctx.globalAlpha>0)layer.commands.push({method:'clearRect',args,matrix:ctx.getTransform()});
  };
  const measure=ctx.measureText.bind(ctx);
  ctx.measureText=function(text){
   if(!layer.active)return measure(text);
   const old=ctx.font;ctx.font=font(old);try{return measure(text);}finally{ctx.font=old;}
  };
  return layer;
 }
 function begin(ctx){
  let layer=layers.get(ctx);if(!layer){layer=create(ctx);if(layer)layers.set(ctx,layer);}
  if(layer){layer.commands.length=0;layer.active=true;}
 }
 // 같은 개체의 여러 줄을 한 묶음으로 기록한다. 외곽선·본문마다 스타일과 변환을 복사하지 않는다.
 function group(ctx,cssFont,paint){
  const layer=layers.get(ctx);
  if(!layer?.active)return false;
  layer.commands.push({matrix:ctx.getTransform(),font:font(cssFont),paint});
  return true;
 }
 function end(ctx){
  const layer=layers.get(ctx);if(!layer||!layer.active)return;
  layer.active=false;
  // 글자가 사라진 첫 프레임에만 잔상을 지운다. 빈 레이어의 크기 계산은 다음 글자까지 미룬다.
  if((layer.canvas.id==='arena'||layer.canvas.id==='world')&&!layer.commands.length){
   if(!layer.overlay.hidden)layer.overlay.hidden=true;
   if(layer.hasText){
    layer.ctx.setTransform(1,0,0,1,0,0);
    layer.ctx.clearRect(0,0,layer.overlay.width,layer.overlay.height);
    layer.hasText=false;
   }
   return;
  }
  layer.hasText=true;
  const {canvas,parent,overlay}=layer,r=canvas.getBoundingClientRect(),pr=parent.getBoundingClientRect(),css=getComputedStyle(canvas);
  const left=parseFloat(css.borderLeftWidth)||0,right=parseFloat(css.borderRightWidth)||0,top=parseFloat(css.borderTopWidth)||0,bottom=parseFloat(css.borderBottomWidth)||0;
  const width=r.width-left-right,height=r.height-top-bottom,dpr=Math.min(3,Math.max(1,root.devicePixelRatio||1));
  if(width<=0||height<=0){overlay.hidden=true;return;}
  overlay.hidden=false;
  Object.assign(overlay.style,{left:`${r.left-pr.left-parent.clientLeft+parent.scrollLeft+left}px`,top:`${r.top-pr.top-parent.clientTop+parent.scrollTop+top}px`,width:`${width}px`,height:`${height}px`});
  const w=Math.max(1,Math.round(width*dpr)),h=Math.max(1,Math.round(height*dpr));
  if(overlay.width!==w)overlay.width=w;if(overlay.height!==h)overlay.height=h;
  const dst=layer.ctx,sx=w/canvas.width,sy=h/canvas.height;
  dst.setTransform(1,0,0,1,0,0);dst.clearRect(0,0,w,h);
  for(const command of layer.commands){
   const m=command.matrix;
   dst.setTransform(sx*m.a,sy*m.b,sx*m.c,sy*m.d,sx*m.e,sy*m.f);
   if(command.paint){
    dst.save();
    dst.font=command.font;
    command.paint(dst);
    dst.restore();
    continue;
   }
   if(command.styles){for(const p of properties)dst[p]=command.styles[p];dst.font=command.font;}
   dst[command.method](...command.args);
  }
 }
 root.HDText={begin,group,end};
})(window);
