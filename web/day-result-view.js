// 원본 도트만 사용한다. 반응형 배치와 경기 집계 표시는 웹판 정책이다.
(function(root){
 const art='assets/day-result/';
 // mN = 원본 item_badge(N+1)
 root.titleMedalSrc=function(match){const n=/^m(\d+)$/.exec(match?.id||'');return n&&+n[1]<=60?`${art}medal-${String(+n[1]+1).padStart(2,'0')}.png`:'';};
 root.titleMedalHtml=function(match,esc,{firstWin=true,prize=0}={}){
  const src=root.titleMedalSrc(match);if(!src)return '';
  // 첫 우승만 메달을 보여 준다. 재우승은 상금만 받고 같은 세로 결과 화면으로 확인한다.
  // 첫 우승은 원작처럼 메달이 내려와 랭크 칸에 들어가는 연출(medal-fx-view.js)을 canvas에 그리고, 아래 정지 화면은 연출을 못 그릴 때 쓴다.
  const medal=firstWin?`<div class="medal-reveal"><img class="title-medal" src="${src}" alt="${esc(match.name)} 메달"></div>`:'';
  const fx=firstWin?`<canvas class="medal-fx" width="768" height="1152" role="img" aria-label="${esc(match.name)} 타이틀 메달 획득 연출 (누르면 건너뜀)"></canvas>`:'';
  return `<section class="title-medal-result" aria-label="${firstWin?'타이틀 메달 획득':'타이틀 매치 승리'}">${fx}<div class="result-win"><img src="${art}win.png" alt="WIN!"></div><div class="medal-panel"><h3>${esc(match.name)}</h3>${medal}<p${firstWin?' class="medal-award-message"':''}>${firstWin?'타이틀 메달을 획득!':'타이틀 방어 성공!'}</p>${prize>0?`<small>상금 ${prize.toLocaleString('ko-KR')} ฿</small>`:''}</div>${prize>0&&firstWin?`<small class="medal-fx-prize">상금 ${prize.toLocaleString('ko-KR')} ฿</small>`:''}</section>`;
 };
 root.dayResultCalendarHtml=function(C,morning,marks,esc){
  const seasons=['spring','summer','autumn','winter'],names=['봄','여름','가을','겨울'];
  const season=seasons[morning.season],name=names[morning.season];
  const cells=Array.from({length:C.DAYS_PER_SEASON},(_,i)=>{
   const day=i+1,entries=marks[day]||[],won=entries.filter(x=>x.won).length,remaining=entries.length-won;
   const label=`${day}일${entries.length?': '+entries.map(x=>x.name+(x.won?' (획득)':'')).join(', '):': 예정 경기 없음'}`;
   return `<div class="original-cal-cell${day===morning.day?' today':''}"${day===morning.day?' aria-current="date"':''} title="${esc(label)}" aria-label="${esc(label)}"><div class="cal-date">${day===morning.day?`<img src="${art}day-${day}.png" alt="">`:''}</div>${entries.length?`<div class="cal-counts"><span><img src="${art}checked.png" alt="획득">${won}</span><span><img src="${art}unchecked.png" alt="미획득">${remaining}</span></div>`:''}</div>`;
  }).join('');
  return `<div class="original-day-change"><div class="original-date-card"><img src="${art}${season}.png" alt="${name}"><span><b>${morning.day}</b> 일</span></div><div class="original-calendar" style="background-image:url('${art}calendar-${season}.png')" aria-label="${name} 경기 달력"><div class="original-cal-grid">${cells}</div></div></div><p class="calendar-help">체크 표시는 획득한 타이틀 수입니다. 날짜 위에 포인터를 올리면 경기 이름을 볼 수 있습니다.</p>`;
 };
})(window);
