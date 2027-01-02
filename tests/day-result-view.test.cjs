const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const c=vm.createContext({window:{}});vm.runInContext(fs.readFileSync('web/day-result-view.js','utf8'),c);
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
test('첨부된 도전하는 사람 메달은 m55에서 원본 badge056을 고르고 예선은 표시하지 않는다',()=>{
 const html=c.window.titleMedalHtml({id:'m55',name:'도전하는 사람'},esc);assert.match(html,/medal-56.png/);assert.match(html,/도전하는 사람 메달/);
 for(const id of ['prelim','final','m61','m-1'])assert.equal(c.window.titleMedalHtml({id,name:'x'},esc),'');
});
test('달력은 다음 날 계절과 날짜를 사용하고 참가 체크·체크 안 한 경기를 각각 집계한다 (원본 overlay9_1)',()=>{
 const html=c.window.dayResultCalendarHtml({DAYS_PER_SEASON:8},{season:3,day:1},{1:[{name:'A',checked:true},{name:'B',checked:false},{name:'C',checked:false}]},esc);
 assert.match(html,/calendar-winter.png/);assert.equal((html.match(/original-cal-cell/g)||[]).length,8);assert.equal((html.match(/aria-current="date"/g)||[]).length,1);
 assert.match(html,/day-1.png/);assert.match(html,/checked.png" alt="참가 체크">1/);assert.match(html,/unchecked.png" alt="체크 안 함">2/);
 assert.match(html,/1일: A \(참가 체크\), B, C/);
});
test('경기 이름을 안전하게 표시하고 표시 중 저장·일정을 바꾸지 않는다',()=>{
 const morning={season:0,day:8},marks={8:[{name:'<"경기>',checked:false}]},before=JSON.stringify({morning,marks});
 const html=c.window.dayResultCalendarHtml({DAYS_PER_SEASON:8},morning,marks,esc);assert.match(html,/&lt;&quot;경기>/);assert.equal(JSON.stringify({morning,marks}),before);assert.match(html,/day-8.png/);
});


test('재우승 화면은 메달을 다시 획득했다고 표시하지 않는다',()=>{
 const html=c.window.titleMedalHtml({id:'m0',name:'봄의 시작'},esc,{firstWin:false,prize:5300});
 assert.doesNotMatch(html,/medal-01.png|메달을 획득/);assert.match(html,/타이틀 방어 성공/);assert.match(html,/5,300/);
});

test('첫 메달은 원작 낙하·랭크 칸 연출 canvas를 붙이고, 재우승은 붙이지 않는다',()=>{
 assert.match(c.window.titleMedalHtml({id:'m0',name:'봄의 시작'},esc,{prize:100}),/class="medal-fx"[^>]*aria-label="봄의 시작 타이틀 메달 획득 연출/);
 assert.doesNotMatch(c.window.titleMedalHtml({id:'m0',name:'봄의 시작'},esc,{firstWin:false}),/medal-fx/);
 assert.equal(c.window.titleMedalSrc({id:'m55'}),'assets/day-result/medal-56.png');
});
test('메달 연출 부품은 원본 장면 배치(result_sub_titleget)와 랭크 숫자·이름을 모두 가진다',()=>{
 const f=vm.createContext({window:{}});vm.runInContext(fs.readFileSync('web/assets/day-result/medal-fx.js','utf8'),f);
 const {frames,layout,ticks}=f.window.MEDAL_FX;
 assert.deepEqual([...layout.titleName,...layout.medal,...layout.rankLabel,...layout.rankNum],[128,32,120,52,0,90,87,93]);
 assert.equal(layout.barY,113);assert.equal(layout.caseY,115);assert.equal(layout.caseStep,40);
 for(let n=1;n<=10;n++)assert.ok(frames['rank-'+n],'rank-'+n);
 for(let n=2;n<=10;n++)assert.ok(frames['rank-name-'+n],'rank-name-'+n);
 assert.equal(JSON.stringify(ticks.burst),'[3,3,3,2,2,2,2]');assert.equal(JSON.stringify(ticks.orb),'[5,2]');
 for(const name of ['medal-screen.png','rankup-screen.png','medal-fx.png']){const b=fs.readFileSync('web/assets/day-result/'+name);if(name!=='medal-fx.png'){assert.equal(b.readUInt32BE(16),256);assert.equal(b.readUInt32BE(20),192);}}
});
test('메달 연출은 처음부터 끝까지 그리고, 누르면 끝 장면으로 건너뛴다',()=>{
 const calls=[];const ctx=new Proxy({},{get:(o,k)=>k in o?o[k]:(...a)=>calls.push(k),set:(o,k,v)=>(o[k]=v,true)});
 let rafs=[];const made=[];const w={MEDAL_FX:null,matchMedia:()=>({matches:false})};
 const g=vm.createContext({window:w,Image:class{constructor(){this.complete=true;this.naturalWidth=1;made.push(this);}},requestAnimationFrame:f=>rafs.push(f),cancelAnimationFrame:()=>{},getComputedStyle:()=>({getPropertyValue:()=>''})});
 vm.runInContext(fs.readFileSync('web/assets/day-result/medal-fx.js','utf8'),g);vm.runInContext(fs.readFileSync('web/medal-fx-view.js','utf8'),g);
 const canvas={getContext:()=>ctx,isConnected:true};let done=0;
 const p=w.playTitleMedalFx(canvas,{medal:'medal-01.png',ownedMedals:['medal-05.png'],title:'봄의 시작',slots:{rankBefore:1,rankAfter:2,need:2,filled:1,counts:true},rankText:['a'],onDone:()=>done++});
 // 이미 채운 칸은 그 타이틀의 메달(medal-05), 이번 메달(medal-01)과 따로 불러 같은 메달을 두 번 그리지 않는다
 assert.ok(made.some(i=>/medal-05\.png$/.test(i.src)));assert.equal(made.filter(i=>/medal-01\.png$/.test(i.src)).length,1);
 assert.equal(canvas.width,1344);assert.equal(canvas.height,576);assert.equal(p.done,false);
 const tl=p.timeline;assert.ok(tl.land<tl.b&&tl.b<tl.orb&&tl.orb<tl.hit&&tl.hit<tl.break&&tl.break<tl.upScreen&&tl.upScreen<tl.end);
 p.skip();assert.equal(p.done,false);p.skip();assert.equal(p.done,true);const f=rafs.shift();f(0);f&&rafs.length===0;assert.equal(done,1);assert.ok(calls.includes('drawImage'));
});
test('결과 메시지: 원작처럼 하나씩 띄우고, 다 띄우면 스크롤 목록 (형규 지정 2026-12-14)',()=>{
 const listeners={};let texts=[];
 const ctx=new Proxy({},{get:(o,k)=>k in o?o[k]:k==='fillText'?(s)=>texts.push(String(s)):k==='measureText'?(s)=>({width:String(s).length*27}):()=>{},set:(o,k,v)=>(o[k]=v,true)});
 const rafs=[];const w={MEDAL_FX:null,matchMedia:()=>({matches:false})};
 const g=vm.createContext({window:w,Image:class{constructor(){this.complete=true;this.naturalWidth=1;}},requestAnimationFrame:f=>rafs.push(f),cancelAnimationFrame:()=>{},getComputedStyle:()=>({getPropertyValue:()=>''})});
 vm.runInContext(fs.readFileSync('web/assets/day-result/medal-fx.js','utf8'),g);vm.runInContext(fs.readFileSync('web/medal-fx-view.js','utf8'),g);
 const canvas={getContext:()=>ctx,isConnected:true,addEventListener:(k,f)=>(listeners[k]=f),getBoundingClientRect:()=>({left:0,top:0,width:448,height:192})};
 const messages=['「고기 세트」(이)가 상점에 추가되었습니다!','「숲」(이)가 상점에 추가되었습니다!','「잉카 유적」의 게이트가 오픈!','최대용량이 \u001b96\u001bG로 상승!'];
 const p=w.playTitleMedalFx(canvas,{medal:'m.png',title:'t',slots:{rankBefore:2,rankAfter:2,need:3,filled:1,counts:true},messages});
 const tl=p.timeline;assert.ok(tl.hit<tl.unlockScreen&&tl.unlockScreen===tl.seq&&tl.seq<tl.end);
 assert.equal(tl.end-tl.seq,messages.length*120); // 한 메시지 120프레임 (원본 0x78)
 p.skip();texts=[];rafs.shift()(0); // 첫 메시지만
 assert.ok(texts.includes('새로 열림')&&texts.includes('1/4')&&texts.some(s=>s.includes('고기'))&&!texts.some(s=>s.includes('잉카')));
 p.skip();p.skip();p.skip();texts=[];rafs.shift()?.(0); // 마지막 메시지: 강조 칸은 따로 찍힌다
 assert.ok(texts.includes('96')&&texts.includes('4/4'));
 texts=[];p.skip();assert.equal(p.done,true); // 목록: 전부 다시 보인다 (번호 없이)
 assert.ok(texts.some(s=>s.includes('고기'))&&texts.some(s=>s.includes('잉카'))&&texts.includes('96')&&!texts.includes('4/4'));
 // 휠은 목록 칸 안에서만 막는다
 let prevented=0;listeners.wheel({clientX:192+60,clientY:20,deltaY:100,preventDefault:()=>prevented++});assert.equal(prevented,0);
 const none=w.playTitleMedalFx(canvas,{medal:'m.png',title:'t',slots:{rankBefore:2,rankAfter:2,need:3,filled:1,counts:true}});
 assert.equal(none.timeline.unlockScreen,Infinity);
});

test('챔피언십 참가권이 있으면 날짜 판에 남은 날이 나오고, 없으면 예전 그대로다',()=>{
 const run=(left)=>c.window.dayResultCalendarHtml({DAYS_PER_SEASON:8,championshipCountdown:(s,t)=>{assert.equal(t,99);return left;}},{season:2,day:3},{},esc,{},99);
 const p=run({kind:'prelim',days:2});assert.match(p,/with-cup/);assert.match(p,/until-prelim.png" alt="챔피언십 예선까지"/);assert.match(p,/<b>2<\/b> 일/);
 assert.match(run({kind:'final',days:34}),/until-final.png" alt="챔피언십 본선까지"/);
 assert.match(run({kind:'final',days:0}),/오늘은 챔피언십 본선!/);assert.doesNotMatch(run(null),/with-cup|cup-until/);
 for(const f of ['date-card-tall','until-final','until-prelim'])assert.ok(fs.existsSync(`web/assets/day-result/${f}.png`));
});
