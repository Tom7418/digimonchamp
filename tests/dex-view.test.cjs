const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function setup(){const c=vm.createContext({window:{}});for(const f of ['core.js','assets/dex/portraits.js','dex-view.js'])vm.runInContext(fs.readFileSync('web/'+f,'utf8'),c);const C=c.ChampCore,save=C.freshSave(0);return {c,C,save,render:n=>c.window.dexViewHtml(C,save,n,String)};}
test('원본216종 전용도감그림이실제도감의각종ID와맞고범위를벗어나지않는다',()=>{
 const s=setup(),art=s.c.window.DEX_ART;assert.equal(Object.keys(art.entries).length,216);
 // 웹판 추가 디지몬(엑스브이몬 등)은 도감 전용 그림 대신 도트를 쓴다
 for(const e of s.C.dexEntries(s.save).filter(e=>!s.C.isAddedDigimon(e.id))){const m=art.entries[e.id];assert.ok(m,e.id);assert.ok(m.index>=0&&m.index<216);assert.ok(m.width<=96&&m.height<=80);}
});
test('등록한종만원본도트·이름·기술을표시하고미등록정보를숨긴다',()=>{
 const s=setup();s.save.seen=['아구몬'];const html=s.render(null);assert.match(html,/아구몬/);assert.match(s.c.window.dexViewHtml(s.C,s.save,null,String,'skill'),/헤비 플레임/);// 기술 이름은 필살기 쪽(2026-12-28)
assert.doesNotMatch(html,/토이아구몬/);
 const total=s.C.DEX_ORDER.length;assert.equal((html.match(/data-dex=/g)||[]).length,total);assert.equal((html.match(/ disabled/g)||[]).length,total-1);// (이 시험은 웹판 추가 그림 목록을 읽지 않아 추가 6종은 대체 모양으로 나온다)
 const added=s.C.dexEntries(s.save).filter(e=>s.C.isAddedDigimon(e.id)).length;
 assert.equal((html.match(/class="dex-portrait silhouette"/g)||[]).length,total-1-added);
 // 미등록은 원작처럼 그 디지몬 모양의 실루엣과 '???' (이름은 숨김, 형규 지정 2026-12-02)
 assert.equal((html.match(/<span>\?\?\?<\/span>/g)||[]).length,total-1);
});
test('등록종선택으로상세정보를바꾸며열람은등록상태를변경하지않는다',()=>{
 const s=setup();s.save.seen=['아구몬','가루다몬'];const row=s.C.dexEntries(s.save).find(e=>e.id==='가루다몬'),before=JSON.stringify(s.save),html=s.render(row.no);
 assert.match(s.c.window.dexViewHtml(s.C,s.save,row.no,String,'skill'),/쉐도우 윙/);assert.match(html,/dex-original-stage/);assert.equal(JSON.stringify(s.save),before);
});

test('웹판 추가 디지몬은 도감에 원본 뒤 번호로 나오고 도트 대기 칸을 초상으로 쓴다',()=>{
 const c=vm.createContext({window:{SPRITES:[],DIGIMON_ANIMATIONS:{sprites:{},banks:[]}}});
 for(const f of ['core.js','assets/dex/portraits.js','assets/added-sprites.js','dex-view.js'])vm.runInContext(fs.readFileSync('web/'+f,'utf8'),c);
 const C=c.ChampCore,save=C.freshSave(0);save.seen=['엑스브이몬'];
 const row=C.dexEntries(save).find(e=>e.id==='엑스브이몬');assert.equal(row.no,217);
 const html=c.window.dexViewHtml(C,save,row.no,String);
 assert.match(c.window.dexViewHtml(C,save,row.no,String,'skill'),/X 레이저/);assert.match(html,/assets\/hd\/x001_xvmon\.png/);
 // 도감 화면은 그림 영역(26×27)만 키운다: 위 큰 화면 3배, 목록 칸 2배 (형규 지정 2026-12-03)
 assert.match(html,/width:26px;height:27px;[^"]*zoom:4.5"/);// 위 큰 화면 4.5배(2026-12-28)
assert.match(html,/width:26px;height:27px;[^"]*zoom:2"/);
 assert.match(html,/background-origin:content-box;background-clip:content-box/);
 const fitted=c.window.addedPortraitStyle('엑스브이몬',true);
 assert.match(fitted,/^width:26px;height:27px;/);
 assert.match(fitted,/background-position:-22px -4px$/);
 assert.equal(c.window.SPRITES[0].name,'엑스브이몬');assert.equal(c.window.DIGIMON_ANIMATIONS.banks[0].length,40);
 const names=['잎새몬','데롱몬','추추몬','스팅몬','주엘비몬'];
 for(const [i,name] of names.entries()){
   save.seen.push(name);
   const added=C.dexEntries(save).find(e=>e.id===name);
   assert.equal(added.no,218+i);
   const meta=c.window.SPRITES.find(m=>m.name===name);
   const image=fs.readFileSync('web/assets/hd/'+meta.id+'.png');
   assert.equal(image.readUInt32BE(16),meta.width*meta.frames*4);
   assert.equal(image.readUInt32BE(20),meta.height*4);
   const art=c.window.addedPortraitStyle(name,true);
   const filename=art.match(/url\((assets\/[^)]+)\)/)[1];
   assert.ok(fs.existsSync('web/'+filename.split('?')[0]));
   assert.ok(c.window.dexViewHtml(C,save,added.no,String).includes(filename));
   const bank=c.window.DIGIMON_ANIMATIONS.banks[i+1];
   assert.equal(bank.length,40);
   const used=new Set();
   for(const clip of bank)for(const [cell,ticks] of clip.frames){
     assert.ok(cell>=0&&cell<meta.frames&&ticks>0);
     used.add(cell);
   }
   assert.equal(used.size,meta.frames);
   assert.equal(bank[7].hitCell,bank[7].frames[1][0]);
   assert.equal(bank[7].hitTick,bank[7].frames[0][1]);
   assert.equal(bank[10].hitCell,bank[10].frames[1][0]);
   assert.equal(bank[10].hitTick,bank[10].frames[0][1]);
 }
});

test('미등록 웹판 추가 디지몬도 도트 대기 칸으로 실루엣을 만든다',()=>{
 const c=vm.createContext({window:{SPRITES:[],DIGIMON_ANIMATIONS:{sprites:{},banks:[]}}});
 for(const f of ['core.js','assets/dex/portraits.js','assets/added-sprites.js','dex-view.js'])vm.runInContext(fs.readFileSync('web/'+f,'utf8'),c);
 const html=c.window.dexPortraitHtml('추추몬',{silhouette:true});
 assert.match(html,/class="dex-portrait silhouette"/);assert.match(html,/x004_wormmon/);
});


test('만나기만 한 디지몬은 어둡게 이름과 함께, 등록하면 원래 색, 못 만난 종은 실루엣 (웹판)',()=>{
 const s=setup();s.save.seen=['아구몬'];
 let next=s.C.markMet(s.save,['그레이몬','아구몬','없는몬']);
 assert.deepEqual([...next.met],['그레이몬']);assert.equal(s.C.markMet(next,['그레이몬']),next); // 이미 있으면 같은 저장
 const html=s.c.window.dexViewHtml(s.C,next,null,String);
 assert.match(html,/class="dex-portrait met"[^>]*><\/span><\/span><span>그레이몬<\/span>/);
 assert.equal((html.match(/class="dex-portrait met"/g)||[]).length,1);
 const row=s.C.dexEntries(next).find(e=>e.id==='그레이몬');assert.equal(row.met,true);assert.equal(row.registered,false);
 assert.equal(s.C.dexCount(next),1); // 등록 수에는 안 들어간다
 next={...next,seen:[...next.seen,'그레이몬']};
 assert.equal(s.C.dexEntries(next).find(e=>e.id==='그레이몬').met,false);
});

test('호크몬 계열 다섯 종(실피드몬 포함)과 오메가몬·엑자몬은 도감 224번부터 도트 초상·40개 동작으로 나온다',()=>{
 const c=vm.createContext({window:{SPRITES:[],DIGIMON_ANIMATIONS:{sprites:{},banks:[]}}});
 for(const f of ['core.js','assets/dex/portraits.js','assets/added-sprites.js','assets/hd/hd-sprites.js','dex-view.js'])vm.runInContext(fs.readFileSync('web/'+f,'utf8'),c);
 const C=c.ChampCore,save=C.freshSave(0);
 for(const [i,name] of ['푸르르몬','포로몬','호크몬','아큐라몬','실피드몬','오메가몬','엑자몬'].entries()){
   save.seen.push(name);
   const row=C.dexEntries(save).find(e=>e.id===name);
   assert.equal(row.no,224+i,name);assert.ok(C.isAddedDigimon(name));
   const meta=c.window.SPRITES.find(m=>m.name===name);
   const hd=fs.readFileSync('web/assets/hd/'+meta.id+'.png');
   assert.equal(c.window.HD_SPRITES[meta.id],4);
   assert.equal(hd.readUInt32BE(16),meta.width*meta.frames*4);
   assert.equal(hd.readUInt32BE(20),meta.height*4);
   const html=c.window.dexViewHtml(C,save,row.no,String);
   assert.ok(html.includes('assets/hd/'+meta.id+'.png'),name);
   const bank=c.window.DIGIMON_ANIMATIONS.banks[c.window.DIGIMON_ANIMATIONS.sprites[meta.id]];
   assert.equal(bank.length,40);
   for(const clip of bank)for(const [cell,ticks] of clip.frames)assert.ok(cell>=0&&cell<meta.frames&&ticks>0,name);
 }
});

test('도감 그림 배율: 모든 종 같은 배율(세대 크기 차이 유지), 상자를 넘는 큰 그림만 줄임, 원본 칸마다 실제 그림 영역',()=>{
 const s=setup(),f=s.c.window.dexFitScale;
 assert.equal(f(16,16,[96,80,2]),2);assert.equal(f(40,40,[96,80,2]),2);assert.equal(f(80,64,[96,80,2]),1.2);assert.equal(f(24,24,[236,122,3]),3);assert.equal(f(40,61,[236,122,3]),2);
 for(const [id,m] of Object.entries(s.c.window.DEX_ART.entries)){const [x,y,w,h]=m.box;assert.ok(w>0&&h>0&&x+w<=96&&y+h<=80,id);}
 s.save.seen=s.C.dexEntries(s.save).map(e=>e.id);assert.match(s.render(150),/class="dex-fit" style="width:354px;height:183px"/);
});

test('도감 상세는 원작처럼 스테이터스·프로필·필살기·진화형태 네 쪽, 원작에 적힌 것만 (형규 지적 2026-12-28)',()=>{
 const {c,C,save}=setup();save.seen=[...C.ORIGINAL_DEX];
 const no=C.dexEntries(save).find(e=>e.id==='그레이몬').no,view=tab=>{const h=c.window.dexViewHtml(C,save,no,String,tab);return h.slice(h.indexOf('dex-panel'),h.indexOf('dex-grid'));}; // 탭 부분만
 const status=view('status');
 for(const t of ['스테이터스','프로필','필살기','진화형태'])assert.match(status,new RegExp(`data-dex-tab="\\w+" aria-selected="(true|false)">${t}<`));
 // 스테이터스: 원작과 같은 네 줄(이름·속성·세대·종족). 용량·시대·능력치는 원작 도감에 없다
 assert.match(status,/<dt>이름<\/dt><dd>그레이몬<\/dd><dt>속성<\/dt><dd>백신<\/dd><dt>세대<\/dt><dd>성숙기<\/dd><dt>종족<\/dt><dd>용<\/dd>/);
 assert.doesNotMatch(status,/용량|시대|능력치/);
 // 원작 글 파일이 있으면 프로필·기술 설명(줄바꿈은 띄어쓰기로)
 for(const f of ['assets/dex-text.js'])vm.runInContext(fs.readFileSync('web/'+f,'utf8'),c);
 const profile=view('profile');assert.match(profile,/dex-profile-text/);assert.doesNotMatch(profile,/\\n|사냥/);
 const skill=view('skill');assert.match(skill,/메가 프레임/);assert.match(skill,/<p>[^<]+<\/p>/);assert.doesNotMatch(skill,/위력|TP /);
 // 진화형태: 원작처럼 고른 종(뿌리)에서 진화 후 종들로 가지(arm9 0x20DF528 = 진화 후 목록). 진화 전(아구몬)은 나오지 않는다
 const evo=view('evo');assert.match(evo,/dex-tree-root/);assert.match(evo,/dex-tree-branches/);assert.match(evo,/메탈그레이몬/);assert.match(evo,/스컬그레이몬/);assert.doesNotMatch(evo,/아구몬/);
 assert.match(evo,/data-dex-go="\d+"/);
});
test('진화형태: 모르는 종은 ???, 웹판 조그레스는 재료 종의 가지 끝에 결과와 짝 표시, 궁극체는 더 진화하지 않음',()=>{
 const {c,C,save}=setup();save.seen=['엑스브이몬','오메가몬','파일드라몬'];save.met=[];
 const ev=id=>{const h=c.window.dexViewHtml(C,save,C.dexEntries(save).find(e=>e.id===id).no,String,'evo');return h.slice(h.indexOf('dex-panel'),h.indexOf('dex-grid'));};
 const xv=ev('엑스브이몬');
 assert.match(xv,/\?\?\?/);assert.match(xv,/data-dex-unknown/);assert.match(xv,/조그레스 · 함께 필요<\/small>/);
 // 조그레스 가지에는 짝(스팅몬) 카드가 작게 붙는다 (형규 지정 2026-12-28)
 assert.match(xv,/dex-jog-need[\s\S]*dex-evo-card mini/);
 assert.equal((xv.match(/<li[ >]/g)||[]).length,C.dexDetail('엑스브이몬').next.length+1);
 // 조그레스 디지몬은 재료 두 마리 + → 결과 칸을 위에 보인다. 재료가 아닌 종엔 없다
 const pd=ev('파일드라몬');assert.match(pd,/조그레스 재료/);assert.match(pd,/dex-jog-from[\s\S]*<b>\+<\/b>[\s\S]*<b>→<\/b>/);
 assert.doesNotMatch(xv,/dex-jog-from/);
 // 웹판 추가 디지몬 프로필: 공식 도감을 참고해 새로 쓴 글 + 안내 (형규 지정 2026-12-28)
 const pf=c.window.dexViewHtml(C,save,C.dexEntries(save).find(e=>e.id==='엑스브이몬').no,String,'profile');
 assert.match(pf,/환룡형 디지몬/);assert.doesNotMatch(pf,/웹판 추가|공식 도감/);assert.doesNotMatch(pf,/원작 설명이 없습니다/);
 assert.match(ev('오메가몬'),/더 이상 진화하지 않습니다/);
 assert.match(fs.readFileSync('web/game.js','utf8'),/data-dex-tab/);assert.match(fs.readFileSync('web/game.js','utf8'),/data-dex-unknown/);
 assert.match(fs.readFileSync('web/index.html','utf8'),/assets\/dex-text\.js/);
});

test('진화 루트를 모두 채운 종은 도감 목록과 큰 그림에 문장이 붙는다 (형규 지정 2027-01-02)',()=>{
 const c=vm.createContext({window:{}});
 for(const f of ['core.js','assets/dex/portraits.js','dex-view.js'])vm.runInContext(fs.readFileSync('web/'+f,'utf8'),c);
 const C=c.ChampCore,save=C.freshSave(0),no=C.DEX_ORDER.indexOf('아구몬')+1,all=C.routeTargets('아구몬').map(x=>C.evoRoute('아구몬',x));
 save.seen=['아구몬','그레이몬'];save.evoRoutes=all.slice(0,3);save.routeMedals=[];
 let html=c.window.dexViewHtml(C,save,no,String,'evo');
 assert.match(html,/진화 루트 3 \/ 8/);assert.equal((html.match(/<li class=" went"/g)||[]).length,3);assert.doesNotMatch(html,/dex-route-medal|dex-route-mini/);
 save.evoRoutes=all;save.routeMedals=['아구몬'];html=c.window.dexViewHtml(C,save,no,String,'status');
 assert.match(html,/dex-route-medal/);assert.match(html,/루트 완성 1 \/ 198/);assert.equal((html.match(/dex-route-mini/g)||[]).length,1);
 assert.match(html,/<b>루트 완성<\/b>/);assert.doesNotMatch(html,/새 루트/);
 // 받은 뒤 루트가 늘면 문장은 남고 새 루트 수를 알린다
 save.evoRoutes=all.slice(2);html=c.window.dexViewHtml(C,save,no,String,'evo');
 assert.match(html,/dex-route-medal/);assert.match(html,/새 루트 2개/);assert.match(html,/dex-route-mini fresh/);assert.match(html,/루트 완성 1 \/ 198/);assert.match(html,/새 루트가 2개 생겼습니다/);
 assert.ok(fs.existsSync('web/assets/ui/route-emblem.svg'));
});
