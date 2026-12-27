// 원본 HP 게이지 그림과 표시용 보간. 엔진 HP/최대 HP는 수정하지 않는다.
(function(root){
 const images=Object.fromEntries(['frame','green','red'].map(name=>{const image=new Image();image.src=`assets/ui/hp-${name}.png`;return [name,image];}));
 const clamp=(value,max)=>Math.max(0,Math.min(max,Number.isFinite(value)?value:0));
 root.createHpBars=function({hideFullAfter=0}={}){
  const states=new Map();
  // 매 프레임 새 Set에 30마리를 담는 대신, 마지막으로 표시한 회차를 상태에 기록한다.
  let generation=0,tracking=false;
  const now=()=>performance.now();
  function displayed(s,time){const p=Math.max(0,Math.min(1,(time-s.start)/350));return s.from+(s.target-s.from)*(1-(1-p)**3);}
  function sample(key,value,max,time=now()){
   max=Math.max(0,Number.isFinite(max)?max:0);value=clamp(value,max);
   let s=states.get(key);
   const wasDamaged=s&&s.target<s.max;
   const hideAt=s?.hideAt??0;
   if(!s||s.max!==max){s={from:value,target:value,max,start:time};states.set(key,s);}
   else if(s.target!==value){s.from=displayed(s,time);s.target=value;s.start=time;}
   if(tracking)s.seen=generation;
   // 육성 케이지는 현재 HP가 가득 찬 순간부터 실제 시간으로 숨김을 센다.
   if(hideFullAfter)s.hideAt=value<max?Infinity:wasDamaged?time+hideFullAfter:hideAt;
   return displayed(s,time);
  }
  return {
   sample,
   begin(){generation++;tracking=true;},
   end(){
    if(!tracking)return;
    for(const key of states.keys())if(states.get(key).seen!==generation)states.delete(key);
    tracking=false;
   },
   clear(){states.clear();tracking=false;},
   busy(time=now()){return [...states.values()].some(s=>Math.abs(displayed(s,time)-s.target)>.01);},
   draw(ctx,key,value,max,x,y,width=58,height=8,red=false,time=now(),batch=ctx){
    const shown=sample(key,value,max,time);
    if(hideFullAfter&&time>=states.get(key).hideAt)return shown;
    const ratio=max>0?shown/max:0,fill=red?images.red:images.green;
    // 사육장에서는 몸 그림과 같은 배율로 그린다. 막대 테두리와 채움마다 DOMMatrix를 새로 읽지 않는다.
    if(images.frame.complete&&images.frame.naturalWidth&&fill.complete&&fill.naturalWidth){
     const smooth=ctx.imageSmoothingEnabled;
     if(smooth)ctx.imageSmoothingEnabled=false;
     try{
      batch.drawImage(images.frame,x,y,width,height);
      if(ratio>0)batch.drawImage(fill,0,0,50*ratio,3,x+width*4/58,y+height*2/8,width*50/58*ratio,height*3/8);
     }finally{if(smooth)ctx.imageSmoothingEnabled=true;}
    }else{
     ctx.save();
     ctx.fillStyle='#393939';ctx.fillRect(x,y,width,height);
     ctx.fillStyle=red?'#ff2020':'#42eb21';ctx.fillRect(x+1,y+1,Math.max(0,(width-2)*ratio),Math.max(1,height-2));
     ctx.restore();
    }
    return shown;
   },
  };
 };
 root.hpBarHtml=function(value,max,shown=value,red=false){
  const ratio=max>0?clamp(shown,max)/max:0;
  return `<span class="original-hp${red?' enemy-hp':''}" role="progressbar" aria-label="HP" aria-valuemin="0" aria-valuemax="${Math.max(1,max)}" aria-valuenow="${clamp(value,Math.max(0,max))}"><i class="hp-fill" style="transform:scaleX(${ratio})"></i></span>`;
 };
 // 육성 정보창은 매 프레임 호출된다. HP가 움직일 때만 접근성 속성과 막대 너비를 갱신한다.
 const displayedBars=new WeakMap();
 root.updateHpBar=function(node,value,max,shown=value){
  if(!node)return;
  const last=displayedBars.get(node);
  if(last&&last.value===value&&last.max===max&&last.shown===shown)return;
  displayedBars.set(node,{value,max,shown});
  node.setAttribute('aria-valuemax',Math.max(1,max));node.setAttribute('aria-valuenow',clamp(value,Math.max(0,max)));
  node.querySelector('.hp-fill').style.transform=`scaleX(${max>0?clamp(shown,max)/max:0})`;
 };
})(window);
