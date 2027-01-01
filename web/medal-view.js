'use strict';
// 타이틀 메달 화면 (형규 지정 2027-01-01): 원작 데이터베이스의 메달 보기 화면을 옮긴다.
// 배치·그림·글 자리는 원본(assets/prize-layout.js, assets/ui/prize, tools/extract_prize.py). 못 딴 메달의 그림자와 아래 정보 줄은 웹판이 더한 것이다.
(function(root){
 const ART='assets/ui/prize/',SEASONS=['봄','여름','가을','겨울'];
 // 원작 배치 순서대로 칸 정보를 만든다. open: 지금 랭크에서 열린 타이틀인지 (열리지 않은 것은 이름을 숨긴다)
 root.medalCells=function(C,save){
  const rank=C.tamerRank(save),won=new Set(save.titles);
  return root.PRIZE_ROWS.flatMap((row,y)=>row.map((n,x)=>{
   if(!n)return null;
   const t=C.TITLES.find(v=>v.id===`m${n-1}`);
   return {n,t,won:won.has(t.id),open:won.has(t.id)||rank>=C.titleOpenRank(t),x:32+x*32+(y%2)*16,y:y*32};
  })).filter(Boolean);
 };
 // 설명 글의 ⎋…⎋는 원작처럼 노란 글자
 const story=(id,esc)=>esc(root.TITLE_TEXT?.[id]??'').replace(/⎋([^⎋]*)⎋/g,'<em>$1</em>').replace(/\n/g,'<br>');
 root.medalViewHtml=function(C,save,selected,esc){
  const cells=root.medalCells(C,save),count=cells.filter(c=>c.won).length,pick=cells.find(c=>c.n===selected)??null;
  const src=c=>root.titleMedalSrc(c.t),name=c=>c.open?esc(c.t.name):'???';
  const text=pick?(pick.won?`<b class="mv-name">${name(pick)}</b><img class="mv-medal" src="${src(pick)}" alt=""><p class="mv-desc"><span>${story(pick.t.id,esc)}</span></p>`
    :`<b class="mv-name">${name(pick)}</b><img class="mv-medal off" src="${src(pick)}" alt=""><p class="mv-desc"><span>${pick.open?'아직 획득하지<br>못한 타이틀입니다.':'테이머 랭크가 오르면<br>열리는 타이틀입니다.'}</span></p>`)
   :`<p class="mv-help"><span>${count?'보고싶은 타이틀을<br>선택하십시오.':'아직 타이틀을<br>획득하지 못했습니다.'}</span></p>`;
  const entry=pick?.open?C.titleListEntry(pick.t.id):null;
  // 창 크기가 바뀌지 않게 고르기 전에도 칸을 둔다
  const stars=entry?.stars??pick?.t.minRank;
  const facts=`<dl class="mv-facts"><div><dt>열리는 날</dt><dd>${entry?`<span class="season-${pick.t.season}">${SEASONS[pick.t.season]} ${pick.t.day}일</span>`:'-'}</dd></div><div><dt>난이도</dt><dd>${entry?`<span class="mv-stars" role="img" aria-label="별 ${stars}개">${'★'.repeat(stars)}</span>`:'-'}</dd></div><div><dt>상금</dt><dd>${entry?`${pick.t.prize.toLocaleString('ko-KR')} bit`:'-'}</dd></div></dl>`;
  const grid=cells.map(c=>`<button type="button" data-medal="${c.n}" class="${c.won?'won':'off'}${pick===c?' active':''}" style="--x:${c.x};--y:${c.y}" aria-pressed="${pick===c}" aria-label="${c.won?`${name(c)} 메달`:c.open?`${name(c)} (아직 못 딴 메달)`:'아직 열리지 않은 타이틀'}"><img src="${src(c)}" alt="" draggable="false"></button>`).join('');
  return `<section class="medal-browser"><div class="mv-side"><div class="mv-info" style="background-image:url(${ART}info.png)"><b class="mv-title">타이틀 메달</b><span class="mv-count">${count}/${cells.length}</span>${text}</div>${facts}</div><div class="mv-list" style="background-image:url(${ART}list.png)"><div class="mv-scroll" tabindex="-1"><div class="mv-field">${grid}</div></div></div></section>`;
 };
})(typeof window!=='undefined'?window:globalThis);
