'use strict';
// 디지몬 등록 화면 (형규 지정 2027-01-01 '현재 도감 화면처럼'). 도감과 같은 틀: 점수 줄 → 큰 그림 칸 → 탭(등록·보상) → 전체 목록.
// 점수·보상·등록 가능 여부는 모두 core(registry.ts)에서 받고 여기서는 그리기만 한다. 그림 함수는 dex-view.js 것을 쓴다
(function(root){
 root.REGISTRY_TABS=[['register','등록'],['reward','보상']];
 root.REGISTRY_FILTERS=[['all','전체'],['can','등록 가능'],['done','등록 완료'],['left','남은 디지몬']];
 const no3=n=>`No.${String(n).padStart(3,'0')}`;
 // 목록 한 칸의 상태: done 등록 완료 · can 지금 키우고 있어 등록할 수 있음 · known 이름은 알지만 지금 없음 · unknown 아직 모름
 root.registryRows=function(C,save){
  return C.dexEntries(save).map(e=>{
   const mine=save.digimon.filter(d=>!d.isEgg&&d.speciesId===e.id),done=save.registry?.[e.id]!==undefined;
   return {...e,mine,point:C.registryPoint(e.id),state:done?'done':mine.some(d=>!C.registerReason(save,d))?'can':e.registered||e.met||mine.length?'known':'unknown'};
  });
 };
 const inFilter=(r,f)=>f==='can'?r.state==='can':f==='done'?r.state==='done':f==='left'?r.state!=='done':true;
 function registerTab(C,save,pick,esc){
  if(!pick)return '<p class="reg-state">아래 목록에서 디지몬을 고르세요. 노란 테두리가 지금 등록할 수 있는 디지몬입니다.</p>';
  const info=`<dl class="dex-stats"><dt>세대</dt><dd>${esc(pick.stage)}</dd><dt>점수</dt><dd>${pick.point}점</dd></dl>`;
  if(pick.state==='done')return `${info}<p class="reg-state done">✦ 등록을 마친 디지몬입니다. 점수는 종마다 한 번만 받습니다.</p>`;
  if(!pick.mine.length)return `${info}<p class="reg-state">지금 사육장에 없습니다. 키운 뒤에 등록할 수 있습니다.</p>`;
  return `${info}<div class="reg-mine">${pick.mine.map(d=>{const why=C.registerReason(save,d);
   return `<div><span><b>${esc(d.nick||pick.name)}</b>${d.nick?`<small>${esc(pick.name)}</small>`:''}${why?`<small>${esc(why)}</small>`:''}</span><button type="button" class="tbtn small yellow" data-register="${d.uid}"${why?' disabled':''}>등록하기 +${pick.point}점</button></div>`;}).join('')}</div>
   <p class="reg-state">⚠ 등록한 디지몬은 사육장을 떠나고 돌아오지 않습니다.</p>`;
 }
 function rewardTab(C,save){
  const score=C.registryScore(save),max=C.registryMaxScore(),next=C.nextRegistryReward(save);
  const now=Object.entries(C.registryBonus(save)).filter(([,v])=>v>0).map(([k,v])=>`<span>${C.REGISTRY_LABEL[k](v)}</span>`).join('');
  return `<div class="reg-now"><small>받는 중</small>${now||'<small>아직 없습니다</small>'}</div><p class="reg-state">같은 종류의 보상은 더 큰 값으로 바뀝니다. '추후 개방'은 새 디지몬이 추가되면 닿을 수 있습니다.</p><ol class="reg-rewards">${C.REGISTRY_REWARDS.map(r=>{const got=score>=r.at;
   return `<li class="${r.kind} ${got?'done':r===next?'next':r.at>max?'later':''}"><b>${r.at}점</b><span>${C.REGISTRY_LABEL[r.kind](r.value)}</span><em>${got?'✓ 받음':r===next?`${r.at-score}점 남음`:r.at>max?'추후 개방':''}</em></li>`;}).join('')}</ol>`;
 }
 function scoreBar(C,save,rows){
  const score=C.registryScore(save),next=C.nextRegistryReward(save),prev=[...C.REGISTRY_REWARDS].reverse().find(r=>score>=r.at)?.at??0;
  const pct=next?Math.round((score-prev)/(next.at-prev)*100):100;
  return `<div class="reg-score"><div class="reg-score-top"><b>${score}점</b><span>등록 ${rows.filter(r=>r.state==='done').length} / ${rows.length}</span></div>
   <div class="reg-bar" role="progressbar" aria-label="다음 보상까지" aria-valuemin="${prev}" aria-valuemax="${next?.at??score}" aria-valuenow="${score}"><i style="width:${pct}%"></i></div>
   <p>${next?`다음 보상 <b>${next.at}점</b> · ${C.REGISTRY_LABEL[next.kind](next.value)}`:'모든 보상을 받았습니다.'}</p></div>`;
 }
 root.registryViewHtml=function(C,save,selectedNo,esc,tab='register',filter='all',just=false){
  const rows=root.registryRows(C,save),GRID=[96,80,2],STAGE=[354,183,4.5];
  if(!root.REGISTRY_TABS.some(([k])=>k===tab))tab='register';
  if(!root.REGISTRY_FILTERS.some(([k])=>k===filter))filter='all';
  // 고른 종이 없으면 지금 등록할 수 있는 첫 디지몬, 그것도 없으면 등록을 마친 첫 디지몬
  const pick=rows.find(r=>r.no===selectedNo&&r.state!=='unknown')??rows.find(r=>r.state==='can')??rows.find(r=>r.state==='done')??null;
  // 등록 전에는 지금 키우고 있어도 어둡게, 등록하면 원래 색 (형규 지정 2027-01-01). 밝기는 CSS .reg-off/.reg-known/.reg-can
  const art=(r,fit)=>root.dexPortraitHtml(r.id,r.state==='unknown'?{silhouette:true,fit}:{fit});
  const stage=`<div class="dex-original-stage${pick?pick.state==='done'?` reg-on${just?' reg-just':''}`:' reg-off':''}">${pick?`<b class="dex-stage-title"><small>${no3(pick.no)}</small> ${esc(pick.name)}</b>${art(pick,STAGE)}${pick.state==='done'?'<i class="reg-stamp">✦ 등록 완료</i>':''}`:'<b class="dex-stage-title">디지몬 등록</b>'}</div>`;
  const tabs=`<div class="dex-tabs reg-tabs" role="tablist">${root.REGISTRY_TABS.map(([k,l])=>`<button type="button" role="tab" data-reg-tab="${k}" aria-selected="${k===tab}">${l}</button>`).join('')}</div>`;
  const shown=rows.filter(r=>inFilter(r,filter));
  const filters=`<div class="reg-filters">${root.REGISTRY_FILTERS.map(([k,l])=>`<button type="button" data-reg-filter="${k}" aria-pressed="${k===filter}">${l} <small>${rows.filter(r=>inFilter(r,k)).length}</small></button>`).join('')}</div>`;
  const TAG={done:'✦ 등록 완료',can:'등록 가능'};
  const grid=shown.length?`<div class="dex-grid">${shown.map(r=>`<button type="button" data-reg-no="${r.no}" class="reg-${r.state}${pick?.no===r.no?' active':''}"${r.state==='unknown'?' disabled':''} aria-pressed="${pick?.no===r.no}"><small>${no3(r.no)}</small>${art(r,GRID)}<em>${TAG[r.state]??`${r.point}점`}</em><span>${r.state==='unknown'?'???':esc(r.name)}</span></button>`).join('')}</div>`:`<p class="hint reg-empty">${filter==='can'?'지금 등록할 수 있는 디지몬이 없습니다. 아직 등록하지 않은 종을 키워 보세요.':'해당하는 디지몬이 없습니다.'}</p>`;
  return `<section class="dex-browser registry-browser">${scoreBar(C,save,rows)}<div class="dex-detail dex-detail-tabs">${stage}<div class="dex-panel">${tabs}<div class="dex-tab-body" role="tabpanel">${tab==='reward'?rewardTab(C,save):registerTab(C,save,pick,esc)}</div></div></div>${filters}${grid}</section>`;
 };
})(typeof window!=='undefined'?window:globalThis);
