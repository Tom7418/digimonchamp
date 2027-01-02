const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function setup(){const c=vm.createContext({window:{}});for(const f of ['core.js','assets/dex/portraits.js','dex-view.js','registry-view.js'])vm.runInContext(fs.readFileSync('web/'+f,'utf8'),c);
 const C=c.ChampCore,save=C.freshSave(0);save.champion=true;save.seen=['아구몬','워그레이몬','그레이몬'];save.met=['가루몬'];save.registry={그레이몬:1};save.digimon=[C.newDigimon(1,'아구몬'),C.newDigimon(2,'워그레이몬')].map(d=>({...d,eggs:1}));
 return {C,save,w:c.window,html:(...a)=>c.window.registryViewHtml(C,save,a[0]??null,String,a[1],a[2])};}
test('목록은 도감과 같은 순서이고 완료·등록 가능·아는 종·모르는 종을 구분한다',()=>{
 const s=setup(),rows=s.w.registryRows(s.C,s.save),st=n=>rows.find(r=>r.id===n).state;
 assert.equal(rows.length,s.C.DEX_ORDER.length);assert.deepEqual(['그레이몬','아구몬','가루몬','깜몬'].map(st),['done','can','known','unknown']);
});
test('등록 탭은 고른 종의 개체마다 등록 단추를 보이고 완료한 종에는 보이지 않는다',()=>{
 const s=setup(),before=JSON.stringify(s.save),no=n=>s.C.DEX_ORDER.indexOf(n)+1;
 assert.match(s.html(),/data-register="1"/);// 고르지 않으면 등록할 수 있는 첫 종
 assert.match(s.html(no('워그레이몬')),/data-register="2">등록하기 \+5점/);
 const done=s.html(no('그레이몬'));assert.match(done,/등록을 마친 디지몬/);assert.doesNotMatch(done,/data-register/);
 assert.match(s.html(no('가루몬')),/지금 사육장에 없습니다/);
 assert.equal(JSON.stringify(s.save),before);
});
test('거르기와 보상 탭',()=>{
 const s=setup(),count=h=>(h.match(/data-reg-no=/g)||[]).length;
 assert.equal(count(s.html(null,'register','can')),2);assert.equal(count(s.html(null,'register','done')),1);assert.equal(count(s.html(null,'register','left')),s.C.DEX_ORDER.length-1);
 const r=s.html(null,'reward');assert.equal((r.match(/<li class="(stat|capacity|prize)/g)||[]).length,s.C.REGISTRY_REWARDS.length);assert.match(r,/47점 남음/);
});
test('마지막 한 마리는 단추가 잠기고 까닭이 보인다',()=>{
 const s=setup();s.save.digimon=[s.save.digimon[0]];assert.match(s.html(s.C.DEX_ORDER.indexOf('아구몬')+1),/마지막 디지몬은 등록할 수 없습니다[\s\S]*data-register="1" disabled/);
});
test('등록 전에는 키우고 있어도 어둡게, 등록하면 밝은 칸과 도장이 보인다',()=>{
 const s=setup(),no=n=>s.C.DEX_ORDER.indexOf(n)+1;
 const can=s.html(no('워그레이몬'));assert.match(can,/dex-original-stage reg-off/);assert.doesNotMatch(can,/reg-stamp/);
 const done=s.html(no('그레이몬'));assert.match(done,/dex-original-stage reg-on"/);assert.match(done,/reg-stamp/);
 assert.match(s.w.registryViewHtml(s.C,s.save,no('그레이몬'),String,'register','all',true),/reg-on reg-just/);
});
test('디지에그화를 거치지 않은 디지몬은 단추가 잠기고 까닭이 보인다 (형규 지정 2027-01-02)',()=>{
 const s=setup();s.save.digimon[1].eggs=0;const html=s.html(s.C.DEX_ORDER.indexOf('워그레이몬')+1);
 assert.match(html,/data-register="2" disabled/);assert.match(html,/디지에그화를 한 번 이상/);
 assert.equal(s.w.registryRows(s.C,s.save).find(r=>r.id==='워그레이몬').state,'known');
});
