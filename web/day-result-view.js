// 원본 도트만 사용한다. 반응형 배치와 경기 집계 표시는 웹판 정책이다.
(function(root){
 const art='assets/day-result/';
 // mN = 원본 item_badge(N+1)
 root.titleMedalSrc=function(match){const n=/^m(\d+)$/.exec(match?.id||'');return n&&+n[1]<=60?`${art}medal-${String(+n[1]+1).padStart(2,'0')}.png`:'';};
 root.titleMedalHtml=function(match,esc,{firstWin=true,prize=0}={}){
  const src=root.titleMedalSrc(match);if(!src)return '';
  // 첫 우승만 메달을 보여 준다. 재우승은 상금만 받고 같은 세로 결과 화면으로 확인한다.
  // 첫 우승은 원작처럼 메달이 내려와 랭크 칸에 들어가는 연출(medal-fx-view.js)을 가로 한 화면 canvas에 그리고, 정지 화면은 연출을 못 그릴 때 쓴다.
  const medal=firstWin?`<div class="medal-reveal"><img class="title-medal" src="${src}" alt="${esc(match.name)} 메달"></div>`:'';
  const fx=firstWin?`<canvas class="medal-fx" width="1344" height="576" role="img" aria-label="${esc(match.name)} 타이틀 메달 획득 연출 (누르면 건너뜀)"></canvas>`:'';
  return `<section class="title-medal-result" aria-label="${firstWin?'타이틀 메달 획득':'타이틀 매치 승리'}">${fx}<div class="result-win"><img src="${art}win.png" alt="WIN!"></div><div class="medal-panel"><h3>${esc(match.name)}</h3>${medal}<p${firstWin?' class="medal-award-message"':''}>${firstWin?'타이틀 메달을 획득!':'타이틀 방어 성공!'}</p>${prize>0?`<small>상금 ${prize.toLocaleString('ko-KR')} ฿</small>`:''}</div></section>`;
 };
 root.dayResultCalendarHtml=function(C,morning,marks,esc,save,clock){
  const seasons=['spring','summer','autumn','winter'],names=['봄','여름','가을','겨울'];
  const season=seasons[morning.season],name=names[morning.season];
  const cells=Array.from({length:C.DAYS_PER_SEASON},(_,i)=>{
   // 원본 overlay9_1 0x210F1C4: 체크 표시 = 참가 체크했고 못 딴 경기 수, 빈 체크 = 체크하지 않았고 못 딴 경기 수 (딴 타이틀은 marks에 없음)
   const day=i+1,entries=marks[day]||[],checked=entries.filter(x=>x.checked).length,unchecked=entries.length-checked;
   const label=`${day}일${entries.length?': '+entries.map(x=>x.name+(x.checked?' (참가 체크)':'')).join(', '):': 예정 경기 없음'}`;
   return `<div class="original-cal-cell${day===morning.day?' today':''}"${day===morning.day?' aria-current="date"':''} title="${esc(label)}" aria-label="${esc(label)}"><div class="cal-date">${day===morning.day?`<img src="${art}day-${day}.png" alt="">`:''}</div>${entries.length?`<div class="cal-counts"><span><img src="${art}checked.png" alt="참가 체크">${checked}</span><span><img src="${art}unchecked.png" alt="체크 안 함">${unchecked}</span></div>`:''}</div>`;
  }).join('');
  // 챔피언십까지 남은 날 (원본 today_window_ext_scene: 참가권이 있을 때만 큰 날짜 판에 한 줄 더)
  const left=C.championshipCountdown&&save?C.championshipCountdown(save,clock):null,cup=left?(left.kind==='final'?'본선':'예선'):'';
  const until=!left?'':left.days?`<div class="cup-until"><img src="${art}until-${left.kind}.png" alt="챔피언십 ${cup}까지"><span><b>${left.days}</b> 일</span></div>`:`<div class="cup-until today"><span>오늘은 챔피언십 ${cup}!</span></div>`;
  return `<div class="original-day-change"><div class="original-date-card${left?' with-cup':''}"><div class="date-line"><img src="${art}${season}.png" alt="${name}"><span><b>${morning.day}</b> 일</span></div>${until}</div><div class="original-calendar" style="background-image:url('${art}calendar-${season}.png')" aria-label="${name} 경기 달력"><div class="original-cal-grid">${cells}</div></div></div><p class="calendar-help">체크 표시는 참가 체크한 경기, 빈 체크는 체크하지 않은 경기 수입니다. 이미 딴 타이틀은 나오지 않습니다. 날짜 위에 포인터를 올리면 경기 이름을 볼 수 있습니다.</p>`;
 };
})(window);
