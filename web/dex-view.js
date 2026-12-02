 'use strict';
(function(root){
 // 도감 그림 한 칸(96×80). silhouette: 아직 등록하지 않은 디지몬은 원작처럼 그 디지몬 모양의 검은 실루엣으로 보여 준다
 // (도감 목록·진화 조건표 공통, 형규 지정 2026-12-02). 웹판 추가 디지몬은 도감 전용 그림이 없어 도트 대기 칸을 쓴다(web/assets/added-sprites.js)
 // met: 만나기만 한 디지몬(웹판, 형규 지정 2026-12-02)은 원래 그림을 밝기 65%로 어둡게
 root.dexPortraitHtml=function(id,{large=false,silhouette=false,met=false}={}){
  const cls=`dex-portrait${large?' large':''}${silhouette?' silhouette':met?' met':''}`,m=root.DEX_ART?.entries?.[id];
  if(!m){const st=root.addedPortraitStyle?.(id);return st?`<span class="${cls}" aria-hidden="true" style="${st}"></span>`:'<span class="dex-unknown" aria-hidden="true"></span>';}
  const x=m.index%root.DEX_ART.columns*96,y=Math.floor(m.index/root.DEX_ART.columns)*80;
  return `<span class="${cls}" aria-hidden="true" style="background-position:-${x}px -${y}px"></span>`;
 };
 root.dexViewHtml=function(C,save,selectedNo,esc){
  const entries=C.dexEntries(save),pick=entries.find(e=>e.no===selectedNo&&e.registered)||(!selectedNo?entries.find(e=>e.registered):null);
  const portrait=(e,large=false)=>root.dexPortraitHtml(e.id,{large});
  const detail=pick?`<div class="dex-detail"><div class="dex-original-stage"><b class="dex-stage-title">${esc(pick.name)}</b>${portrait(pick,true)}</div><div><small>No.${String(pick.no).padStart(3,'0')}</small><h3>${esc(pick.name)}</h3><p>${esc(pick.stage)} · ${esc(pick.attr)} · ${esc(pick.family)}</p><p>용량 ${pick.size}G${C.eraLabel(pick.id)?' · '+esc(C.eraLabel(pick.id)):''}</p><h4>필살기</h4><p>${pick.skills.map(esc).join(' · ')||'없음'}</p></div></div>`:'<p class="hint">디지몬을 손에 넣거나 진화시키면 도감에 등록됩니다.</p>';
  return `<section class="dex-browser"><p class="dex-count">등록 ${C.dexCount(save)} / ${entries.length}</p>${detail}<div class="dex-grid">${entries.map(e=>`<button type="button" data-dex="${e.no}" class="${pick?.no===e.no?'active':''}"${e.registered?'':' disabled'} aria-pressed="${pick?.no===e.no}"><small>No.${String(e.no).padStart(3,'0')}</small>${e.registered?portrait(e):root.dexPortraitHtml(e.id,e.met?{met:true}:{silhouette:true})}<span>${e.registered||e.met?esc(e.name):'???'}</span></button>`).join('')}</div></section>`;
 };
})(typeof window!=='undefined'?window:globalThis);
