 'use strict';
(function(root){
 // 도감 그림 한 칸(96×80). silhouette: 아직 등록하지 않은 디지몬은 원작처럼 그 디지몬 모양의 검은 실루엣으로 보여 준다
 // (도감 목록·진화 조건표 공통, 형규 지정 2026-12-02). 웹판 추가 디지몬은 도감 전용 그림이 없어 도트 대기 칸을 쓴다(web/assets/added-sprites.js)
 // met: 만나기만 한 디지몬(웹판, 형규 지정 2026-12-02)은 원래 그림을 밝기 65%로 어둡게
 root.dexPortraitHtml=function(id,{large=false,silhouette=false,met=false,fit=null}={}){
  const cls=`dex-portrait${large?' large':''}${silhouette?' silhouette':met?' met':''}`,m=root.DEX_ART?.entries?.[id];
  if(fit)return fittedPortrait(id,cls,m,fit);
  if(!m){const st=root.addedPortraitStyle?.(id);return st?`<span class="${cls}" aria-hidden="true" style="${st}"></span>`:'<span class="dex-unknown" aria-hidden="true"></span>';}
  const x=m.index%root.DEX_ART.columns*96,y=Math.floor(m.index/root.DEX_ART.columns)*80;
  return `<span class="${cls}" aria-hidden="true" style="background-position:-${x}px -${y}px"></span>`;
 };
 // fit=[너비, 높이, 최대 배율]: 칸의 빈 여백을 빼고 그림 영역만 그 상자 안에서 키운다(형규 지정 2026-12-03 '도감 디지몬을 더 크게').
 // 점이 고르게 보이게 정수 배율(2배 이상)을 쓰고, 2배도 안 들어가는 큰 그림만 상자에 맞춘 배율로 그린다. 발끝은 상자 아래 가운데
 root.dexFitScale=function(w,h,[W,H,max]){const f=Math.min(W/w,H/h),n=Math.min(max,Math.floor(f));return n>=2?n:Math.min(f,2);};
 function fittedPortrait(id,cls,m,fit){
  let w,h,style;
  if(m){
   const [bx,by,bw,bh]=m.box||[0,0,96,80],x=m.index%root.DEX_ART.columns*96+bx,y=Math.floor(m.index/root.DEX_ART.columns)*80+by;
   w=bw;h=bh;style=`width:${w}px;height:${h}px;background-position:-${x}px -${y}px`;
  }else{
   style=root.addedPortraitStyle?.(id,true);const size=style?.match(/width:(\d+)px;height:(\d+)px/);
   if(!size)return '<span class="dex-unknown" aria-hidden="true"></span>';
   w=+size[1];h=+size[2];
  }
  const k=root.dexFitScale(w,h,fit);
  return `<span class="dex-fit" style="width:${fit[0]}px;height:${fit[1]}px" aria-hidden="true"><span class="${cls}" style="${style};zoom:${+k.toFixed(3)}"></span></span>`;
 }
 root.dexViewHtml=function(C,save,selectedNo,esc){
  const entries=C.dexEntries(save),pick=entries.find(e=>e.no===selectedNo&&e.registered)||(!selectedNo?entries.find(e=>e.registered):null);
  // 목록 칸 96×80 안 최대 3배, 위 큰 화면은 제목 띠 아래 236×122 안 최대 4배
  const GRID=[96,80,3],STAGE=[236,122,4];
  const portrait=(e,large=false)=>root.dexPortraitHtml(e.id,{fit:large?STAGE:GRID});
  const detail=pick?`<div class="dex-detail"><div class="dex-original-stage"><b class="dex-stage-title">${esc(pick.name)}</b>${portrait(pick,true)}</div><div><small>No.${String(pick.no).padStart(3,'0')}</small><h3>${esc(pick.name)}</h3><p>${esc(pick.stage)} · ${esc(pick.attr)} · ${esc(pick.family)}</p><p>용량 ${pick.size}G${C.eraLabel(pick.id)?' · '+esc(C.eraLabel(pick.id)):''}</p><h4>필살기</h4><p>${pick.skills.map(esc).join(' · ')||'없음'}</p></div></div>`:'<p class="hint">디지몬을 손에 넣거나 진화시키면 도감에 등록됩니다.</p>';
  return `<section class="dex-browser"><p class="dex-count">등록 ${C.dexCount(save)} / ${entries.length}</p>${detail}<div class="dex-grid">${entries.map(e=>`<button type="button" data-dex="${e.no}" class="${pick?.no===e.no?'active':''}"${e.registered?'':' disabled'} aria-pressed="${pick?.no===e.no}"><small>No.${String(e.no).padStart(3,'0')}</small>${e.registered?portrait(e):root.dexPortraitHtml(e.id,e.met?{met:true,fit:GRID}:{silhouette:true,fit:GRID})}<span>${e.registered||e.met?esc(e.name):'???'}</span></button>`).join('')}</div></section>`;
 };
})(typeof window!=='undefined'?window:globalThis);
