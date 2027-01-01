const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const c=vm.createContext({window:{}});vm.runInContext(fs.readFileSync('web/mailbox-view.js','utf8'),c);
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
const dateOf=()=>({year:1,seasonName:'봄',day:3,hour:7,minute:5});
const list=[{id:0x75,from:'사장',text:'축하\n선물',at:600,kind:'gift'},{id:5,from:'베테랑 테이머',text:'둘째',at:null,kind:'tip'},{id:3,from:'베테랑 테이머',text:'<첫째>',at:90,kind:'tip'}];
test('종류별 탭과 모은 수(도움말 n/63)를 보여 주고, 글은 안전하게 줄바꿈 그대로 표시한다',()=>{
 const h=c.window.mailboxHtml(list,{dateOf,totals:{tip:63,season:16},esc});
 assert.match(h,/data-mail-kind="all" aria-pressed="true">전체<small> 3/);assert.match(h,/테이머 도움말<small> 2\/63/);assert.match(h,/계절 소식<small> 0\/16/);
 assert.match(h,/선물<small> 1/);assert.doesNotMatch(h,/data-mail-kind="battle"/);
 assert.match(h,/&lt;첫째>/);assert.match(h,/1년차 봄 3일 07:05/);assert.match(h,/이전 기록/);
 assert.ok(h.indexOf('축하')<h.indexOf('둘째'),'전체는 최근 것부터');
});
test('도움말 탭은 원작 차례(번호 순)로 모은다',()=>{
 const h=c.window.mailboxHtml(list,{kind:'tip',dateOf,totals:{tip:63},esc});
 assert.ok(h.indexOf('첫째')<h.indexOf('둘째'));assert.doesNotMatch(h,/축하/);
 assert.match(c.window.mailboxHtml([],{dateOf,esc}),/아직 받은 메일이 없습니다/);
 assert.match(c.window.mailboxHtml(list,{kind:'season',dateOf,totals:{season:16},esc}),/아직 받지 않았습니다/);
});
test('메일함 단추는 폰 아래 줄·메뉴에 있고 game.js가 연결한다',()=>{
 const html=fs.readFileSync('web/index.html','utf8'),game=fs.readFileSync('web/game.js','utf8');
 // 폰 아래 줄·아래 '메뉴' 펼침 (0.69.0, 머리말 메일함은 없앰)
 assert.equal((html.match(/data-open-mailbox/g)||[]).length,2);assert.equal((html.match(/data-open-guide/g)||[]).length,3);
 assert.ok(html.indexOf('mailbox-view.js?v=')<html.indexOf('game.js?v='));
 assert.match(game,/C\.mailArchive\(save\)/);
});

test('사육장을 떠나는 메뉴·다음 날·하루 마감·이어하기에서 훈련을 취소한다 (C.cancelTraining)',()=>{
 const game=fs.readFileSync('web/game.js','utf8');
 for(const fn of ['tamerInfo()','battleMenu(challengeOnly = false, friend = null)','huntMenu(selected = null)','shopMenu(keepId)','dexMenu(selectedNo = null, tab = dexTab)','releaseMenu()','finishDay()'])
  assert.match(game,new RegExp('function '+fn.replace(/[()=]/g,m=>'\\'+m)+' \\{\\n\\s+leaveFarm\\(\\);'),fn);
 assert.match(game,/endHunt\('다음 날로 넘김'\);\n\s+leaveFarm\(\);/);
 assert.match(game,/const r = C\.cancelTraining\(save\);/);
 assert.doesNotMatch(game,/fatigue|'피로'/);
});
