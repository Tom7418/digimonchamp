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
 // fit=[너비, 높이, 배율]: 칸의 빈 여백을 빼고 그림 영역만 그 상자 안에서 키운다(형규 지정 2026-12-03 '도감 디지몬을 더 크게').
 // 세대 사이 크기 차이가 남게 모든 종을 같은 정수 배율로 그리고(형규 지정), 그 배율로 상자를 넘는 큰 그림만 상자에 맞춰 줄인다. 발끝은 상자 아래 가운데
 root.dexFitScale=function(w,h,[W,H,scale]){return Math.min(scale,W/w,H/h);};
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
 // 도감 상세 4쪽 (원작 도감 overlay9_16과 같은 구성: 스테이터스·프로필·필살기·진화형태 — 형규 지적 2026-12-28)
 // 원작 프로필·기술 설명 글은 window.DEX_TEXT(tools/extract_dex_text.py)가 있을 때만 보인다. 없으면 게임 자료에서 뽑은 정보만
 root.DEX_TABS=[['status','스테이터스'],['profile','프로필'],['skill','필살기'],['evo','진화형태']];
 // 원작 글은 DS 화면 폭에 맞춘 줄바꿈이 박혀 있어 띄어쓰기로 바꿔 화면 폭대로 흐르게 한다
 const lines=(t,esc)=>esc(t.replace(/\s*\n\s*/g,' ').trim());
 // 원작 도감 overlay9_16 확인(2026-12-28): 탭 0 진화형태 · 1 필살기 · 2 프로필 · 3 스테이터스. 원작에 적힌 것만 보인다(형규 지정 '원작판')
 //  스테이터스 = 이름·속성·세대·종족(0x2112880~0x2112B10, 글 1154+속성·1168+세대·1159+종족)
 //  프로필 = 종 설명 글(db 216+종, 0x2112444) · 필살기 = 기술 이름(db 432~)과 설명(db 793~, 0x21120D0)
 //  진화형태 = 고른 종(왼쪽 가운데)과 그 종이 진화해 가는 종들(진화 후 목록 표 arm9 0x20DF528 — 롬 기록 0x20A1378~를 복사, 종마다 개수·60바이트 진화 항목, 0x2112634~0x21126B8)
 //  처음에 '진화 전'으로 잘못 읽었다가 형규 지적으로 표를 직접 읽어 바로잡음(2026-12-28)
 function tabBody(C,save,pick,tab,esc,entries){
  const T=root.DEX_TEXT,info=C.dexDetail(pick.id);
  if(tab==='profile'){
   const text=T?.profile?.[pick.id];
   if(text)return `<p class="dex-profile-text">${lines(text,esc)}</p>`;
   // 웹판 추가 디지몬: 공식 도감을 참고해 새로 쓴 글 (src/data/added-digimon.json profile, 형규 지정 2026-12-28). 화면에는 원작 글과 똑같이 보이고 따로 표시하지 않는다
   return info.addedProfile?`<p class="dex-profile-text">${lines(info.addedProfile,esc)}</p>`:'<p class="hint">설명이 없습니다.</p>';
  }
  if(tab==='skill'){
   if(!info.skills.length)return '<p class="hint">필살기가 없습니다.</p>';
   return info.skills.map(s=>{const d=s.dbTextIndex>=0?T?.skill?.[s.dbTextIndex]:null;
    return `<div class="dex-skill"><b>${esc(s.name)}</b>${d?`<p>${lines(d,esc)}</p>`:''}</div>`;}).join('');
  }
  if(tab==='evo'){
   const byId=new Map(entries.map(e=>[e.id,e]));
   // 원작은 그 길로 진화시켜 본 종만 그림을 보이고 나머지는 실루엣(테이머 +0x5C6). 웹판은 그 종을 등록했으면 보인다
   const card=(id,root_=false,mini=false)=>{const e=byId.get(id);let sp;try{sp=C.getSpecies(id);}catch{return '';}
    const known=root_||e?.registered,name=known||e?.met?esc(sp.name):'???',fit=mini?[44,38,1.5]:[72,60,2];
    const art=root.dexPortraitHtml(id,known?{fit}:e?.met?{met:true,fit}:{silhouette:true,fit});
    if(mini)return known&&e&&!root_?`<button type="button" class="dex-evo-card mini" data-dex-go="${e.no}" title="눌러서 ${name}(으)로 이동">${art}<span>${name}</span></button>`:`<button type="button" class="dex-evo-card mini${known?'':' unknown'}"${known?'':' data-dex-unknown'}>${art}<span>${name}</span></button>`;
    // 등록한 종은 눌러서 그 종으로 넘어간다. 등록하지 않은 종은 누르면 안내만 (형규 지정 2026-12-28)
    if(root_)return `<div class="dex-evo-card root">${art}<span>${name}</span></div>`;
    return known&&e?`<button type="button" class="dex-evo-card" data-dex-go="${e.no}" title="눌러서 ${name}(으)로 이동">${art}<span>${name}</span></button>`:`<button type="button" class="dex-evo-card unknown" data-dex-unknown title="아직 등록하지 않은 디지몬">${art}<span>${name}</span></button>`;};
   // 가지: 진화 후 종들. 웹판 조그레스(원작에 없음)는 결과 종을 '짝 이름 + 조그레스' 표시와 함께 가지 끝에 덧붙인다
   const items=[...info.next.map(id=>({id})),...info.jogressAs.map(j=>({id:j.result,jog:j.partner}))];
   // 조그레스 가지: 이 디지몬 혼자서는 안 되고 짝이 같은 조그레스 케이지에 함께 있어야 한다는 것을 짝 카드로 보인다 (형규 지정 2026-12-28)
   const jogTag=it=>it.jog?`<div class="dex-jog-need"><small>조그레스 · 함께 필요</small><div class="pair"><b>+</b>${card(it.jog,false,true)}</div></div>`:'';
   const branches=items.length?`<ul class="dex-tree-branches">${items.map(it=>`<li class="${it.jog?'jog':''}${save.evoRoutes?.includes(C.evoRoute(pick.id,it.id))?' went':''}">${card(it.id)}${jogTag(it)}</li>`).join('')}</ul>`:'';
   // 조그레스로 태어나는 디지몬: 재료 두 마리가 모두 있어야 함을 위에 따로 보인다
   const from=info.jogressFrom?`<div class="dex-jog-from"><h4>조그레스 재료 <small>두 마리가 조그레스 케이지에 함께 있어야 합니다</small></h4><div class="row">${card(info.jogressFrom[0],false,true)}<b>+</b>${card(info.jogressFrom[1],false,true)}<b>→</b>${card(pick.id,true,true)}</div></div>`:'';
   // 진화 루트: 직접 진화시켜 본 길의 수와 ✓ (형규 지정 2027-01-02, core route-log.ts). 조그레스도 세고 기억 진화는 세지 않는다
   const route=C.routeProgress(save,pick.id),got=C.hasRouteMedal(save,pick.id);
   const routeLine=route.total?`<p class="dex-route${got?' done':''}"><b>진화 루트 ${route.done.length} / ${route.total}</b><span>${got?(route.complete?'모든 길로 진화시켜 문장을 받았습니다.':`업데이트로 새 루트가 ${route.total-route.done.length}개 생겼습니다. 받은 문장은 그대로 남습니다.`):'직접 진화시킨 길을 모두 채우면 문장을 받습니다. 조그레스도 세고, 기억 진화는 세지 않습니다.'}</span></p>`:'';
   return `${routeLine}${from}<div class="dex-tree${items.length?'':' leaf'}"><div class="dex-tree-root">${card(pick.id,true)}</div>${branches}</div>${items.length?'':'<p class="hint">더 이상 진화하지 않습니다.</p>'}`;
  }
  // 스테이터스: 원작과 같은 네 줄
  return `<dl class="dex-stats"><dt>이름</dt><dd>${esc(pick.name)}</dd><dt>속성</dt><dd>${esc(pick.attr)}</dd><dt>세대</dt><dd>${esc(pick.stage)}</dd><dt>종족</dt><dd>${esc(pick.family)}</dd></dl>`;
 }
 root.dexViewHtml=function(C,save,selectedNo,esc,tab='status'){
  const entries=C.dexEntries(save),pick=entries.find(e=>e.no===selectedNo&&e.registered)||(!selectedNo?entries.find(e=>e.registered):null);
  // 목록 칸은 96×80 안 2배, 위 큰 화면은 제목 띠 아래 236×122 안 3배 (예전 원본 배치는 1배·2배)
  // 위 큰 화면은 원작 배경 256×192를 1.5배(384×288)로 키우고 그림은 이름 띠 아래 354×183 안 최대 4.5배 (형규 지정 2026-12-28)
  const GRID=[96,80,2],STAGE=[354,183,4.5];
  const portrait=(e,large=false)=>root.dexPortraitHtml(e.id,{fit:large?STAGE:GRID});
  if(!root.DEX_TABS.some(([k])=>k===tab))tab='status';
  const tabs=`<div class="dex-tabs" role="tablist">${root.DEX_TABS.map(([k,l])=>`<button type="button" role="tab" data-dex-tab="${k}" aria-selected="${k===tab}">${l}</button>`).join('')}</div>`;
  // 위: 원작 그림 칸 + 번호·이름·짧은 정보, 아래: 네 쪽 탭과 내용(전체 폭)
  // 번호와 이름은 그림 위 이름 띠에 함께 (따로 있던 이름·번호 칸은 없앰, 형규 지정 2026-12-28)
  const medal=e=>C.hasRouteMedal(save,e.id),fresh=e=>C.newRouteCount(save,e.id),count=C.routeMedalCount(save);
  const crest=pick&&medal(pick)?`<span class="dex-route-medal"><img src="assets/ui/route-emblem.svg" width="96" height="102" alt="">${fresh(pick)?`<b class="fresh">새 루트 ${fresh(pick)}개</b>`:'<b>루트 완성</b>'}</span>`:'';
  const detail=pick?`<div class="dex-detail dex-detail-tabs"><div class="dex-original-stage${crest?' route-done':''}"><b class="dex-stage-title"><small>No.${String(pick.no).padStart(3,'0')}</small> ${esc(pick.name)}</b>${portrait(pick,true)}${crest}</div><div class="dex-panel">${tabs}<div class="dex-tab-body" role="tabpanel">${tabBody(C,save,pick,tab,esc,entries)}</div></div></div>`:'<p class="hint">디지몬을 손에 넣거나 진화시키면 도감에 등록됩니다.</p>';
  return `<section class="dex-browser"><p class="dex-count">등록 ${C.dexCount(save)} / ${entries.length} <span>· 루트 완성 ${count.done} / ${count.total}</span></p>${detail}<div class="dex-grid">${entries.map(e=>`<button type="button" data-dex="${e.no}" class="${pick?.no===e.no?'active':''}${medal(e)?' route-done':''}"${e.registered?'':' disabled'} aria-pressed="${pick?.no===e.no}"><small>No.${String(e.no).padStart(3,'0')}</small>${save.registry?.[e.id]!==undefined?'<i class="dex-reg" title="디지몬 등록 완료">✦</i>':''}${medal(e)?`<i class="dex-route-mini${fresh(e)?' fresh':''}" title="${fresh(e)?`새 루트 ${fresh(e)}개`:'진화 루트 완성'}"><img src="assets/ui/route-emblem.svg" width="30" height="32" alt="${fresh(e)?`진화 루트 완성, 새 루트 ${fresh(e)}개`:'진화 루트 완성'}"></i>`:''}${e.registered?portrait(e):root.dexPortraitHtml(e.id,e.met?{met:true,fit:GRID}:{silhouette:true,fit:GRID})}<span>${e.registered||e.met?esc(e.name):'???'}</span></button>`).join('')}</div></section>`;
 };
})(typeof window!=='undefined'?window:globalThis);
