const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const src=fs.readFileSync('web/tutorial.js','utf8'),html=fs.readFileSync('web/index.html','utf8'),game=fs.readFileSync('web/game.js','utf8');
function load(store={}){
 const ls={getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=String(v);}};
 const timers=[];const w={localStorage:ls,setTimeout:(f)=>{timers.push(f);return timers.length;},clearInterval(){},setInterval:()=>0};
 const c=vm.createContext({window:w});vm.runInContext(src,c);return {T:w.ChampTutorial,store,timers,w};
}
const text=T=>T.CHAPTERS.map(c=>c.title+c.html).join('\n')+T.STEPS.map(s=>s.title+s.text).join('\n');

test('가이드북은 형규가 고른 내용(사육·훈련·진화·타이틀·배틀·사냥·계정·로스트·내성)을 장으로 가진다',()=>{
 const {T}=load();const titles=T.CHAPTERS.map(c=>c.title).join('|');
 for(const k of ['사육','훈련','케이지','진화','타이틀','랭크','배틀','사냥','계정','로스트','내성'])assert.match(titles,new RegExp(k),k);
 assert.equal(new Set(T.CHAPTERS.map(c=>c.id)).size,T.CHAPTERS.length);
});
test('안내 글의 수치는 지금 규칙(core)과 맞는다',()=>{
 const {T}=load();const all=text(T);const data=fs.readFileSync('src/core/data.ts','utf8'),care=fs.readFileSync('src/core/care.ts','utf8');
 assert.match(data,/EGG_MINUTES = 60/);assert.match(data,/CARE_TICK_MINUTES = 2/);assert.match(data,/EGG_TAPS = 3/);assert.match(all,/2시간이 지나거나/);assert.match(all,/세 번/);
 assert.match(care,/HP_REGEN_EVERY = 11/);assert.match(all,/22분마다/);
 assert.match(all,/48시간 넘게/);assert.match(all,/완전체 이상/);assert.match(all,/10번 이상/);
 assert.match(all,/7시~15시/);assert.match(all,/8시~21시/);assert.match(all,/13시~18시/);assert.match(all,/동작을 세 번/);assert.match(all,/결과 없이 취소/);assert.doesNotMatch(all,/피로/);
 assert.match(all,/1\.2배/);assert.match(all,/1\.1배/);assert.doesNotMatch(all,/에이스 오브 링|사냥은 아직/);
});
test('단계별 안내가 가리키는 요소는 화면에 있다',()=>{
 const {T}=load();
 for(const s of T.STEPS.filter(s=>s.target)){
  const t=s.target;let ok;
  if(t.startsWith('#'))ok=html.includes(`id="${t.slice(1)}"`)||game.includes(`id = '${t.slice(1)}'`);
  else if(t.startsWith('.'))ok=html.includes(t.slice(1));
  else {const m=t.match(/\[data-(\w+)="(\w+)"\]/);ok=html.includes(`data-${m[1]}="${m[2]}"`)||game.includes(`data-${m[1]}="${m[2]}"`)||game.includes(`kind: '${m[2]}'`)&&game.includes(`data-${m[1]}="\${it.kind}"`);}
  assert.ok(ok,t);
 }
 for(const s of T.STEPS.filter(s=>s.pane))assert.match(html,new RegExp(`data-pane="${s.pane}"`));
});
test('먹이를 놓으면 game.js가 안내에 알린다',()=>{
 assert.match(game,/view\.foods\.push\(item\);window\.ChampTutorial\?\.notePlaced\?\.\(\)/);
 const {T}=load();const step=T.STEPS.find(s=>s.wait);const h={placedCount:()=>0};
 assert.equal(step.wait({placedCount:()=>0},0),false);assert.equal(step.wait({placedCount:()=>1},0),true);
});
test('도움말 단추와 타이틀 화면이 튜토리얼에 연결되고, tutorial.js는 game.js보다 먼저 읽힌다',()=>{
 assert.ok(html.indexOf('tutorial.js?v=')>0&&html.indexOf('tutorial.js?v=')<html.indexOf('game.js?v='));
 assert.match(game,/\[data-open-guide\]'\)\.forEach\(\(b\) => \(b\.onclick = \(\) => tutorial\?\.openGuide\(\)\)\)/);
 assert.match(game,/tutorial\?\.startForNewGame\(\)/);assert.match(game,/tutorial\?\.offerOnce\(\)/);
});
function fakeHooks(open=false){
 const btns={};const body={querySelector:(q)=>(btns[q]??={onclick:null})};const calls=[];
 return {calls,btns,hooks:{showModal:(...a)=>calls.push(a),$:(q)=>q==='#modal-body'?body:{close(){}},placedCount:()=>0,modalOpen:()=>open}};
}
test('기존 저장은 한 번만 묻고, 다시 열어도 묻지 않는다',()=>{
 const L=load();const f=fakeHooks();const t=L.T.create(f.hooks);
 t.offerOnce();assert.equal(f.calls.length,1);assert.match(f.calls[0][0],/튜토리얼/);assert.ok(f.btns['[data-offer="tour"]'].onclick);
 assert.equal(JSON.parse(L.store['champion-tutorial-v1']).asked,true);
 const t2=L.T.create(f.hooks);t2.offerOnce();assert.equal(f.calls.length,1);
});
test('다른 창이 열려 있으면 기다렸다가 묻는다 (저장 형식은 건드리지 않음)',()=>{
 const L=load();const f=fakeHooks(true);const t=L.T.create(f.hooks);
 t.offerOnce();assert.equal(f.calls.length,0);assert.equal(L.timers.length,1);assert.equal(L.store['champion-tutorial-v1'],undefined);
 assert.equal(Object.keys(L.store).filter(k=>k.startsWith('champion-web')).length,0);
});
test('가이드북은 장 목록과 다시 보기 단추를 그린다',()=>{
 const L=load();const f=fakeHooks();const body={querySelectorAll:()=>[],querySelector:()=>null};f.hooks.$=(q)=>body;
 const t=L.T.create(f.hooks);t.openGuide('lost');const [title,h]=f.calls[0];
 assert.equal(title,'플레이 가이드');assert.match(h,/data-guide="lost" aria-pressed="true"/);assert.match(h,/빈사/);assert.match(h,/data-guide-tour/);
});

test('패널의 ? 단추는 있는 장을 가리킨다',()=>{
 const {T}=load();const ids=new Set(T.CHAPTERS.map(c=>c.id));const refs=[...html.matchAll(/data-guide-open="(\w+)"/g)].map(m=>m[1]);
 assert.ok(refs.length>=3);for(const r of refs)assert.ok(ids.has(r),r);
 for(const k of ['egg','mood','faq','more'])assert.ok(ids.has(k),k);
});
test('가이드는 마지막에 본 장부터 다시 연다',()=>{
 const L=load();const f=fakeHooks();const body={querySelectorAll:()=>[],querySelector:()=>null};f.hooks.$=()=>body;
 const t=L.T.create(f.hooks);t.openGuide('hunt');t.openGuide();assert.match(f.calls[1][1],/data-guide="hunt" aria-pressed="true"/);
 t.openGuide('없는장');assert.match(f.calls[2][1],/data-guide="start" aria-pressed="true"/);
});
test('안내를 보다 닫았으면 다음 접속 때 한 번 이어 볼지 묻는다',()=>{
 const L=load({'champion-tutorial-v1':JSON.stringify({asked:true,state:'started',index:6})});const f=fakeHooks();const t=L.T.create(f.hooks);
 t.offerOnce();assert.equal(f.calls.length,1);assert.match(f.calls[0][0],/이어서/);assert.match(f.calls[0][1],/7단계까지/);
 assert.ok(f.btns['[data-offer="resume"]'].onclick);
 L.T.create(f.hooks).offerOnce();assert.equal(f.calls.length,1);
});

test('휴대폰 세로·가로 화면은 그 화면의 단추와 글로 안내한다',()=>{
 const css=fs.readFileSync('web/championship.css','utf8'),editor=fs.readFileSync('web/cage-editor.js','utf8');
 // 화면 판정은 CSS의 세로 폰·가로 폰 미디어 쿼리와 같은 조건이어야 한다
 assert.match(css,/@media \(orientation:portrait\) and \(max-width:700px\)/);assert.match(css,/@media \(orientation:landscape\) and \(max-height:540px\)/);
 const mk=(kind,touch)=>{const L=load();L.w.matchMedia=(q)=>({matches:q.includes('pointer:coarse')?touch:kind==='portrait'?q.includes('portrait'):kind==='landscape'?q.includes('landscape'):false});return L.T;};
 const P=mk('portrait',true),LS=mk('landscape',true),PC=mk('pc',false);
 assert.equal(P.layoutKind(),'portrait');assert.equal(LS.layoutKind(),'landscape');assert.equal(PC.layoutKind(),'pc');
 // 케이지 편집은 '메뉴' 안으로 옮겼다(0.69.0): 모든 화면에서 메뉴 단추를 짚고, 편집 화면의 '편집 완료' 단추는 그대로 있다
 const cage=P.STEPS.find(s=>s.title==='훈련은 케이지에서');
 assert.equal(cage.target,'#more-btn');assert.match(editor,/id="edit-cages"/);
 assert.match(P.textFor(cage),/'메뉴'에서 '케이지 편집'/);assert.equal(P.textFor(cage),PC.textFor(cage));
 // 손가락 기기에는 '포인터를 올리면' 대신 케이지 효과 단추를 안내한다
 const info=P.STEPS.find(s=>s.target==='#training-info');assert.match(PC.textFor(info),/포인터/);assert.doesNotMatch(P.textFor(info),/포인터/);assert.doesNotMatch(LS.textFor(info),/포인터/);
 // 정보 칸 접기 단계는 가로 폰에만
 assert.ok(LS.stepsFor().some(s=>s.target==='#side-fold'));assert.ok(!P.stepsFor().some(s=>s.target==='#side-fold'));assert.ok(!PC.stepsFor().some(s=>s.target==='#side-fold'));
 assert.equal(PC.stepsFor().length,P.stepsFor().length);assert.equal(LS.stepsFor().length,PC.stepsFor().length+1);
 // 세로 폰은 머리말 가이드를 숨기고 아래 줄 단추를 보인다 → 마지막 단계의 alt가 그 단추
 assert.match(css,/@media \(orientation:portrait\) and \(max-width:700px\)\{header \.build,header #mailbox,header #help\{display:none\}\.world-bottom \.phone-only\{display:inline-block\}/);
 assert.ok(P.STEPS.find(s=>s.target==='#help').alt.endsWith('.phone-only'));
 assert.equal(P.STEPS.find(s=>s.title==='메일함').target,'#more-btn'); // 머리말 메일함은 없앴다(0.69.0)
 // 화면별 글에 '가로 폰은'처럼 다른 화면을 가리키는 옛 문구가 남지 않는다
 assert.doesNotMatch(src,/가로 폰은 아래/);
});
test('새로 시작하면 튜토리얼 육성 → 사냥 → 배틀이 먼저고 화면 안내는 그 뒤다 (형규 지정 2027-01-02)',()=>{
 const L=load();const f=fakeHooks();let chain=0,started=0;
 const t=L.T.create({...f.hooks,practice:{start:()=>started++},beginChain:()=>chain++});t.startForNewGame();
 assert.equal(chain,1);assert.equal(t.active,false,'화면 안내는 아직 시작하지 않는다');assert.equal(f.calls[0][0],'튜토리얼');
 assert.ok(f.calls[0][1].indexOf('육성')<f.calls[0][1].indexOf('사냥')&&f.calls[0][1].indexOf('사냥')<f.calls[0][1].indexOf('배틀'));
 f.btns['[data-offer="start"]'].onclick();assert.equal(started,1);
 assert.match(game,/if \(!tutorialChain \|\| huntPractice \|\| hunt \|\| battle \|\| \$\('#modal'\)\.open\) return;\n    tutorialChain = false;\n    tutorial\?\.startTour\(\);/);
});
