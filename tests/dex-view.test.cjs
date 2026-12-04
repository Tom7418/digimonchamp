const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function setup(){const c=vm.createContext({window:{}});for(const f of ['core.js','assets/dex/portraits.js','dex-view.js'])vm.runInContext(fs.readFileSync('web/'+f,'utf8'),c);const C=c.ChampCore,save=C.freshSave(0);return {c,C,save,render:n=>c.window.dexViewHtml(C,save,n,String)};}
test('원본216종 전용도감그림이실제도감의각종ID와맞고범위를벗어나지않는다',()=>{
 const s=setup(),art=s.c.window.DEX_ART;assert.equal(Object.keys(art.entries).length,216);
 // 웹판 추가 디지몬(엑스브이몬 등)은 도감 전용 그림 대신 도트를 쓴다
 for(const e of s.C.dexEntries(s.save).filter(e=>!s.C.isAddedDigimon(e.id))){const m=art.entries[e.id];assert.ok(m,e.id);assert.ok(m.index>=0&&m.index<216);assert.ok(m.width<=96&&m.height<=80);}
});
test('등록한종만원본도트·이름·기술을표시하고미등록정보를숨긴다',()=>{
 const s=setup();s.save.seen=['아구몬'];const html=s.render(null);assert.match(html,/아구몬/);assert.match(html,/헤비 플레임/);assert.doesNotMatch(html,/토이아구몬/);
 const total=s.C.DEX_ORDER.length;assert.equal((html.match(/data-dex=/g)||[]).length,total);assert.equal((html.match(/ disabled/g)||[]).length,total-1);// (이 시험은 웹판 추가 그림 목록을 읽지 않아 추가 6종은 대체 모양으로 나온다)
 const added=s.C.dexEntries(s.save).filter(e=>s.C.isAddedDigimon(e.id)).length;
 assert.equal((html.match(/class="dex-portrait silhouette"/g)||[]).length,total-1-added);
 // 미등록은 원작처럼 그 디지몬 모양의 실루엣과 '???' (이름은 숨김, 형규 지정 2026-12-02)
 assert.equal((html.match(/<span>\?\?\?<\/span>/g)||[]).length,total-1);
});
test('등록종선택으로상세정보를바꾸며열람은등록상태를변경하지않는다',()=>{
 const s=setup();s.save.seen=['아구몬','가루다몬'];const row=s.C.dexEntries(s.save).find(e=>e.id==='가루다몬'),before=JSON.stringify(s.save),html=s.render(row.no);
 assert.match(html,/쉐도우 윙/);assert.match(html,/dex-original-stage/);assert.equal(JSON.stringify(s.save),before);
});

test('웹판 추가 디지몬은 도감에 원본 뒤 번호로 나오고 도트 대기 칸을 초상으로 쓴다',()=>{
 const c=vm.createContext({window:{SPRITES:[],DIGIMON_ANIMATIONS:{sprites:{},banks:[]}}});
 for(const f of ['core.js','assets/dex/portraits.js','assets/added-sprites.js','dex-view.js'])vm.runInContext(fs.readFileSync('web/'+f,'utf8'),c);
 const C=c.ChampCore,save=C.freshSave(0);save.seen=['엑스브이몬'];
 const row=C.dexEntries(save).find(e=>e.id==='엑스브이몬');assert.equal(row.no,217);
 const html=c.window.dexViewHtml(C,save,row.no,String);
 assert.match(html,/X 레이저/);assert.match(html,/assets\/x001_xvmon\.png/);
 // 도감 화면은 그림 영역(26×27)만 키운다: 위 큰 화면 3배, 목록 칸 2배 (형규 지정 2026-12-03)
 assert.match(html,/width:26px;height:27px;[^"]*zoom:3"/);assert.match(html,/width:26px;height:27px;[^"]*zoom:2"/);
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
   const image=fs.readFileSync('web/assets/'+meta.id+'.png');
   assert.equal(image.readUInt32BE(16),meta.width*meta.frames);
   assert.equal(image.readUInt32BE(20),meta.height);
   const art=c.window.addedPortraitStyle(name,true);
   const filename=art.match(/url\((assets\/[^)]+)\)/)[1];
   assert.ok(fs.existsSync('web/'+filename));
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
   const image=fs.readFileSync('web/assets/'+meta.id+'.png');
   assert.equal(image.readUInt32BE(16),meta.width*meta.frames);
   assert.equal(image.readUInt32BE(20),meta.height);
   const hd=fs.readFileSync('web/assets/hd/'+meta.id+'.png');
   assert.equal(c.window.HD_SPRITES[meta.id],4);
   assert.equal(hd.readUInt32BE(16),meta.width*meta.frames*4);
   assert.equal(hd.readUInt32BE(20),meta.height*4);
   const html=c.window.dexViewHtml(C,save,row.no,String);
   assert.ok(html.includes('assets/'+meta.id+'.png'),name);
   const bank=c.window.DIGIMON_ANIMATIONS.banks[c.window.DIGIMON_ANIMATIONS.sprites[meta.id]];
   assert.equal(bank.length,40);
   for(const clip of bank)for(const [cell,ticks] of clip.frames)assert.ok(cell>=0&&cell<meta.frames&&ticks>0,name);
 }
});

test('도감 그림 배율: 모든 종 같은 배율(세대 크기 차이 유지), 상자를 넘는 큰 그림만 줄임, 원본 칸마다 실제 그림 영역',()=>{
 const s=setup(),f=s.c.window.dexFitScale;
 assert.equal(f(16,16,[96,80,2]),2);assert.equal(f(40,40,[96,80,2]),2);assert.equal(f(80,64,[96,80,2]),1.2);assert.equal(f(24,24,[236,122,3]),3);assert.equal(f(40,61,[236,122,3]),2);
 for(const [id,m] of Object.entries(s.c.window.DEX_ART.entries)){const [x,y,w,h]=m.box;assert.ok(w>0&&h>0&&x+w<=96&&y+h<=80,id);}
 s.save.seen=s.C.dexEntries(s.save).map(e=>e.id);assert.match(s.render(150),/class="dex-fit" style="width:236px;height:122px"/);
});
