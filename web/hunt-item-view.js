// 그림/반응형 배치만 담당한다. 장비 칸·보유 수량·사용 효과는 기존 엔진을 따른다.
(function(root){
 const labels={2:'샷',3:'와이어',4:'고기',5:'미끼',6:'라이트',7:'폭탄',8:'마인',9:'함정'};
 root.huntItemLoadoutHtml=function(C,save,esc){
  const now=C.huntItems(save),all=[...C.SHOTS,...C.BAITS,...C.GEARS],art=root.HUNT_ITEM_UI.icons;
  const owned=all.filter(x=>C.gearCount(save,x.id)>0||now.includes(x.id));
  function icon(id){const a=art[id];return a?`<span class="hunt-item-icon" aria-hidden="true" style="background-position:-${a.x*2}px -${a.y*2}px"></span>`:'';}
  function button(x,slot=null){
   const on=now.includes(x.id),count=C.gearCount(save,x.id),disabled=!on&&(now.length>=C.HUNT_ITEM_SLOTS||count<=0);
   const label=`${x.name} · ${count}개 · ${on?'눌러서 해제':'장착하기'}`;
   return `<button type="button" data-hunt-item="${esc(x.id)}" class="hunt-item-card${slot!==null?' hunt-item-slot':''}${on?' active':''}${count===0?' depleted':''}" aria-label="${esc(label)}" aria-pressed="${on}"${disabled?' disabled':''}>${slot!==null?`<span class="hunt-slot-number">${slot+1}</span>`:''}<span class="hunt-item-art">${icon(x.id)}</span><span class="hunt-item-copy"><b>${esc(x.name)}</b><small>${count===0?'소진':`×${count}`}</small></span>${slot===null?`<em>${on?'장착 중':'장착'}</em>`:''}</button>`;
  }
  const rack=Array.from({length:C.HUNT_ITEM_SLOTS},(_,i)=>{
   const x=all.find(x=>x.id===now[i]);
   return x?button(x,i):`<div class="hunt-item-slot hunt-item-empty" aria-label="${i+1}번 빈 장비 칸"><span class="hunt-slot-number">${i+1}</span><span class="hunt-item-art"></span><b>빈 칸</b></div>`;
  }).join('');
  const groups=Object.entries(labels).map(([category,label])=>{
   const items=owned.filter(x=>art[x.id]?.category===+category);
   return items.length?`<section class="hunt-item-group"><h4>${label}</h4><div class="hunt-item-cards">${items.map(x=>button(x)).join('')}</div></section>`:'';
  }).join('');
  return `<section class="hunt-items" aria-label="사냥 아이템 장비"><h3>사냥 아이템 <span>${now.length}/${C.HUNT_ITEM_SLOTS}칸</span></h3><div class="hunt-item-rack">${rack}</div><p class="hint">${now.length>=C.HUNT_ITEM_SLOTS?'5칸을 모두 장비했습니다. 위 아이템을 눌러 빼고 다른 아이템을 골라 주세요.':'아래 보유 목록에서 아이템을 골라 장비하세요. 위 아이템을 누르면 해제됩니다.'}</p>${groups||'<p class="hint">가진 사냥 아이템이 없습니다. 상점에서 구입할 수 있어요.</p>'}<p class="hint">장비한 아이템만 사냥터에서 사용할 수 있습니다. 로프와 기본 와이어는 별도로 가져갑니다.</p></section>`;
 };

 // 사냥 중에는 출발할 때의 5칸 순서를 유지한다. 체커가 없는 수량은 툴팁/접근성 이름에도 노출하지 않는다.
 root.huntItemHudHtml=function(C,save,hunt,selected,esc){
  if(!hunt)return '';
  const all=[...C.SHOTS,...C.BAITS,...C.GEARS],art=root.HUNT_ITEM_UI.icons;
  const buttons=Array.from({length:C.HUNT_ITEM_SLOTS},(_,i)=>{
   const id=hunt.items[i],x=all.find(x=>x.id===id),a=art[id],count=x?C.gearCount(save,id):0;
   const active=hunt.tool==='gear'&&selected===id&&!!x;
   const kind=a?.category===2?'shot':a?.category===3?'wire':[7,8].includes(a?.category)?'damage':'entrap';
   const checked=!!hunt.plug?.check.has(kind),available=!!x&&count>0;
   const description=x?`${x.name}${available?(checked?` · ${count}개`:''):' · 소진'}`:'빈 칸';
   const icon=available&&a?`<span class="hunt-item-icon${a.height>16?' tall':''}" aria-hidden="true" style="background-position:-${a.x*2}px -${a.y*2}px"></span>`:'';
   return `<button type="button" class="hunt-hud-slot${active?' active':''}" data-hunt-gear="${esc(id||'')}" aria-pressed="${active}" aria-keyshortcuts="${i+1}" aria-label="${i+1}번 ${esc(description)}" title="${i+1} · ${esc(description)}"${available?'':' disabled'}><kbd>${i+1}</kbd><span class="hunt-hud-icon" data-closed="${!!x&&!available}"><span class="hunt-hud-window">${icon}<span class="hunt-shutter" aria-hidden="true"${x&&!available?'':' hidden'}></span></span></span><span class="hunt-hud-name">${x?esc(x.name):'빈 칸'}</span>${x&&!available?'<small>소진</small>':available&&checked?`<small>×${count}</small>`:''}</button>`;
  }).join('');
  const x=all.find(x=>x.id===selected),using=hunt.tool==='gear'&&x;
  // 메모리카드 단추: 원작 사냥 아래 도구 줄은 장비 칸 메시지(0x25~0x29·0x6E) 바로 다음이 메모리카드(0x2A, overlay9_0 0x0211A4A4)라
  // 장비 칸 옆에 둔다. 그림은 원작 그 칸의 단추(평소 회색, 열면 색이 든다), 용량은 원작 위 화면(hunt_sub_scene mc_cur/mc_max)처럼 함께 보인다
  const open=!!hunt.cardOpen,card=`<button type="button" class="hunt-hud-card${open?' active':''}" data-hunt-card aria-pressed="${open}" aria-keyshortcuts="M" title="메모리카드 (M) · 잡은 디지몬을 보고 다시 놓아줄 수 있습니다"><img src="assets/ui/icon_memory_card${open?'_on':''}.png" alt="" width="64" height="48"><span><b>메모리카드</b><small>${(hunt.carried??0)-(hunt.flying??0)}G / ${save.memoryCard}G</small></span></button>`;
  return `<div class="hunt-hud-rack" role="group" aria-label="사냥 장비 5칸">${buttons}</div>${card}<p class="hunt-hud-help">${using?`<b>${esc(x.name)}</b> · ${C.gearCount(save,x.id)<=0?'모두 사용했습니다. 다른 칸을 선택하세요.':x.rapid?'지도를 누른 채 조준하면 연사합니다.':x.kind==='wire'?'지도를 끌어 와이어를 설치하세요.':'지도에서 사용할 곳을 누르세요.'}`:'아이콘 또는 숫자키 1~5로 장비 선택'}</p>`;
 };

 const hudCache=new WeakMap(),closing=new WeakMap();
 root.playHuntShutter=function(icon){
  if(closing.has(icon))return;
  const shutter=icon.querySelector('.hunt-shutter'),item=icon.querySelector('.hunt-item-icon');
  icon.dataset.closed='true';shutter.hidden=false;
  if(!shutter.animate||root.matchMedia?.('(prefers-reduced-motion: reduce)').matches){item?.remove();return;}
  const {cells,frameWidth,durationMs}=root.HUNT_ITEM_UI.shutter,n=cells.length;
  const keyframes=cells.map((_,i)=>({offset:i/n,backgroundPosition:`-${i*frameWidth*2}px 0px`}));
  keyframes.push({offset:1,backgroundPosition:`-${(n-1)*frameWidth*2}px 0px`});
  const animation=shutter.animate(keyframes,{duration:durationMs,easing:'steps(1, end)'});
  closing.set(icon,animation);
  animation.finished.then(()=>{item?.remove();closing.delete(icon);},()=>closing.delete(icon));
 };
 root.renderHuntItemHud=function(target,html){
  if(hudCache.get(target)===html)return;
  const previous=new Map([...target.querySelectorAll('[data-hunt-gear]')].map(b=>[b.dataset.huntGear,b]));
  const focus=target.contains(document.activeElement)?document.activeElement.dataset.huntGear:null;
  const staging=document.createElement('div'),toClose=[];staging.innerHTML=html;
  for(const button of staging.querySelectorAll('[data-hunt-gear]')){
   const old=previous.get(button.dataset.huntGear);
   if(!button.dataset.huntGear||!old)continue;
   const icon=old.querySelector('.hunt-hud-icon');
   // 같은 칸의 노드를 옮겨 진행 중인 셔터를 유지한다. 선택/수량 갱신으로 처음부터 재생하지 않는다.
   if(icon&&(old.disabled===button.disabled||!old.disabled&&button.disabled)){
    button.querySelector('.hunt-hud-icon').replaceWith(icon);
    if(!old.disabled&&button.disabled)toClose.push(icon);
   }
  }
  target.replaceChildren(...staging.childNodes);hudCache.set(target,html);
  for(const icon of toClose)root.playHuntShutter(icon);
  if(focus)target.querySelector(`[data-hunt-gear="${focus}"]`)?.focus({preventScroll:true});
 };
 root.resetHuntItemHud=function(target){
  for(const animation of target.getAnimations?.({subtree:true})||[])animation.cancel();
  target.replaceChildren();hudCache.delete(target);
 };
})(typeof window!=='undefined'?window:globalThis);
