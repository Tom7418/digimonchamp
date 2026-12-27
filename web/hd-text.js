'use strict';
// 도트 배경/디지몬은 원래 캔버스를 유지하고 글자만 표시 크기×DPR 해상도에서 그린다.
(function(root){
 const layers=new WeakMap(),family='"Championship HD","Malgun Gothic",sans-serif';
 const properties=['textAlign','textBaseline','direction','fillStyle','strokeStyle','lineWidth','lineJoin','miterLimit','globalAlpha','shadowColor','shadowBlur','shadowOffsetX','shadowOffsetY'];
 // 같은 글꼴 문자열을 프레임마다 정규식으로 바꾸지 않는다(형규 지정 2026-12-26 최적화)
 const fonts=new Map();
 function font(value){let f=fonts.get(value);if(f===undefined){f=value.replace(/(\d+(?:\.\d+)?)px.*/,`$1px ${family}`);if(fonts.size>200)fonts.clear();fonts.set(value,f);}return f;}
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
    const styles={};for(const p of properties)styles[p]=ctx[p];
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
 function group(ctx,cssFont,paint,matrix,alphaOnly=false){
  const layer=layers.get(ctx);
  if(!layer?.active)return false;
  layer.commands.push({matrix:matrix??ctx.getTransform(),font:cssFont&&font(cssFont),paint,alphaOnly});
  return true;
 }
 // 위치는 PixelScale.rect 캐시(0.25초·크기 변화 때 갱신)를 쓰고, 테두리 두께는 위치를 새로 잴 때만 읽는다(형규 지정 2026-12-26 최적화)
 const borders=new WeakMap();
 const rectOf=(el)=>root.PixelScale?.rect?.(el)??el.getBoundingClientRect();
 function textBounds(canvas){
  const r=rectOf(canvas);let b=borders.get(canvas);
  if(!b||b.r!==r){const css=getComputedStyle(canvas);b={r,left:parseFloat(css.borderLeftWidth)||0,right:parseFloat(css.borderRightWidth)||0,top:parseFloat(css.borderTopWidth)||0,bottom:parseFloat(css.borderBottomWidth)||0};borders.set(canvas,b);}
  const {left,right,top,bottom}=b;
  const width=r.width-left-right,height=r.height-top-bottom,dpr=Math.min(3,Math.max(1,root.devicePixelRatio||1));
  return {r,left,top,width,height,dpr};
 }
 // 훈련 중 여유 시간에 투명 레이어의 첫 그리기 비용을 처리한다. 실제 문구가
 // 이미 표시됐거나 탭을 닫은 경우에는 아무것도 바꾸지 않는다.
 function prepareTraining(ctx){
  const layer=layers.get(ctx);
  if(!layer||layer.prepared||!root.requestIdleCallback)return;
  layer.prepared=true;
  root.requestIdleCallback(()=>{
   if(layer.hasText||layer.active||!layer.overlay.hidden||!glyphs||!layer.canvas.isConnected)return;
   const {width,height,dpr}=textBounds(layer.canvas);
   if(width<=0||height<=0)return;
   layer.overlay.width=Math.max(1,Math.round(width*dpr));
   layer.overlay.height=Math.max(1,Math.round(height*dpr));
   layer.ctx.drawImage(glyphs.sheet,0,0,tile,tile,0,0,tile,tile);
   layer.ctx.clearRect(0,0,tile,tile);
  });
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
  const {canvas,parent,overlay}=layer,{r,left,top,width,height,dpr}=textBounds(canvas);
  const pr=rectOf(parent);
  if(width<=0||height<=0){overlay.hidden=true;return;}
  // 숨긴 레이어를 다시 보이기 전에 좌표를 모두 읽어 첫 프레임의 추가 레이아웃 계산을 피한다.
  // clientLeft·scrollLeft를 읽어도 레이아웃이 강제되므로 위치를 새로 잰 때만 다시 계산한다
  if(layer.posR!==r||layer.posPr!==pr){
   layer.posR=r;layer.posPr=pr;
   layer.posX=r.left-pr.left-parent.clientLeft+parent.scrollLeft+left;
   layer.posY=r.top-pr.top-parent.clientTop+parent.scrollTop+top;
  }
  const x=layer.posX,y=layer.posY;
  if(overlay.hidden)overlay.hidden=false;
  if(layer.x!==x||layer.y!==y||layer.width!==width||layer.height!==height){
   Object.assign(overlay.style,{left:`${x}px`,top:`${y}px`,width:`${width}px`,height:`${height}px`});
   layer.x=x;layer.y=y;layer.width=width;layer.height=height;
  }
  const w=Math.max(1,Math.round(width*dpr)),h=Math.max(1,Math.round(height*dpr));
  if(overlay.width!==w)overlay.width=w;if(overlay.height!==h)overlay.height=h;
  const dst=layer.ctx,sx=w/canvas.width,sy=h/canvas.height;
  dst.setTransform(1,0,0,1,0,0);dst.clearRect(0,0,w,h);
  // 연속한 훈련 문구가 같은 카메라 행렬을 공유할 때만 중복 설정을 건너뛴다.
  let previous;
  // 앞 글자와 같은 스타일·글꼴은 다시 넣지 않는다(글꼴 설정은 매번 글꼴 문자열을 해석해 무겁다). 프레임마다 처음부터 센다
  const last={};let lastFont;
  for(const command of layer.commands){
   const m=command.matrix;
   if(m!==previous)dst.setTransform(sx*m.a,sy*m.b,sx*m.c,sy*m.d,sx*m.e,sy*m.f);
   previous=m;
   if(command.paint){
    // 조합된 훈련 그림은 투명도만 바꾼다. 글꼴·클립 등 캔버스 전체 상태를 개체마다 복사하지 않는다.
    if(command.alphaOnly){
     const alpha=dst.globalAlpha;
     try{command.paint(dst);}finally{dst.globalAlpha=alpha;}
     continue;
    }
    dst.save();
    if(command.font)dst.font=command.font;
    command.paint(dst);
    dst.restore();
    for(const p in last)delete last[p];lastFont=undefined;
    continue;
   }
   if(command.styles){
    for(const p of properties){const v=command.styles[p];if(last[p]!==v){dst[p]=v;last[p]=v;}}
    if(lastFont!==command.font){dst.font=command.font;lastFont=command.font;}
   }
   dst[command.method](...command.args);
  }
 }
 // 훈련 때 쓰는 자형을 두 배 해상도로 준비한다. 본문이 이웃 글자의 테두리에
 // 덮이지 않도록 외곽선, 증가, 감소를 따로 그리고 조합할 때도 이 순서를 지킨다.
 // 18px 글꼴의 2배 크기. 자형 바깥선이 잘리지 않게 칸마다 좌우 여백을 둔다.
 const glyphSize=36, tile=56, columns=12, inset=9, baseline=39;
 let glyphs=null;
 function buildGlyphs(){
  const chars=[...new Set('0123456789 +-.()HP TP 공격 방어 지능 민첩 포만감 칸 현재 스트레스 상한 하한 수치 배틀 변화 없음 '+
    '바이러스 백신 데이터 용 짐승 물 새 기계 성 벌레풀 암흑 열 추위 천둥 어둠 빛 내성')];
  const band=Math.ceil(chars.length/columns)*tile;
  const sheet=new OffscreenCanvas(columns*tile,band*3),cells=new Map();
  const c=sheet.getContext('2d',{willReadFrequently:true});
  if(!c)return;
  c.font=font(`900 ${glyphSize}px sans-serif`);
  c.lineJoin='round';c.lineWidth=10;c.strokeStyle='#071512';
  chars.forEach((ch,i)=>{
   const x=(i%columns)*tile,y=Math.floor(i/columns)*tile;
   cells.set(ch,{x,y,width:c.measureText(ch).width});
   c.strokeText(ch,x+inset,y+baseline);
   c.fillStyle='#7dff6e';c.fillText(ch,x+inset,y+baseline+band);
   c.fillStyle='#ff9d6b';c.fillText(ch,x+inset,y+baseline+band*2);
  });
  // 완성된 자형은 수정하지 않는다. 여러 결과 줄이 같은 비트맵을 바로 읽는다.
  glyphs={sheet:sheet.transferToImageBitmap?.() ?? sheet,cells,band};
 }
 if(typeof OffscreenCanvas==='function'&&typeof document!=='undefined'&&document.fonts?.load){
  document.fonts.load('900 36px "Championship HD"').then(faces=>{
   if(faces.length)buildGlyphs();
  }).catch(()=>{}); // 글꼴이 준비되지 않은 경우 기존 벡터 표시를 그대로 쓴다.
 }
 // 같은 문구는 한 번만 조합한다. 계속 훈련시켜도 보관량을 제한하고 표시가 끝나면 비운다.
 const labels=new Map();
 // 한 개체에서 새로 필요한 줄만 세로로 모은다. 줄마다 캔버스와 비트맵을 만들지 않는다.
 // 기존 문구는 원래 그림을 계속 사용하고, 줄마다 폭과 중심을 따로 유지한다.
 function trainingLines(lines){
  if(!glyphs)return null;
  const {sheet,cells,band}=glyphs;
  const missing=new Map(),result=[];
  let maxWidth=0;
  for(const text of lines){
   let label=labels.get(text)??missing.get(text)?.label;
   if(!label){
    const parts=Array.from(text,ch=>cells.get(ch));
    if(!parts.length||parts.some(g=>!g))return null;
    const width=parts.reduce((n,g)=>n+g.width,0);
    label={center:inset+width/2,baseline,glyphSize,width:Math.ceil(width)+tile,height:tile,top:missing.size*tile};
    maxWidth=Math.max(maxWidth,label.width);
    missing.set(text,{parts,label});
   }
   result.push(label);
  }
  if(!missing.size)return result;
  const image=new OffscreenCanvas(maxWidth,tile*missing.size);
  const c=image.getContext('2d');
  if(!c)return null;
  for(const [text,{parts,label}] of missing){
   for(const offset of [0,text.includes('-')?2*band:band]){
    let x=0;
    for(const g of parts){
     c.drawImage(sheet,g.x,g.y+offset,tile,tile,Math.round(x),label.top,tile,tile);
     x+=g.width;
    }
   }
  }
  const bitmap=image.transferToImageBitmap?.()??image;
  for(const [text,{label}] of missing){
   label.image=bitmap;
   if(labels.size>=96)labels.delete(labels.keys().next().value);
   labels.set(text,label);
  }
  return result;
 }
 // 모든 개체의 표시가 끝난 시점에만 해제한다. 한 그림을 공유하는 여러 줄이 있어도 한 번만 닫는다.
 function clearTraining(){
  const images=new Set();
  for(const label of labels.values())images.add(label.image);
  labels.clear();
  for(const image of images)image.close?.();
 }
 root.HDText={begin,group,end,prepareTraining,trainingLines,clearTraining};
})(window);
