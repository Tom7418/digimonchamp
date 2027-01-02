'use strict';
// 튜토리얼 사냥·매치, 대회 이름 글자, 소리 대응 (2027-01-02, 0.78.0)
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=p=>fs.readFileSync(p,'utf8');
const core=()=>{const c=vm.createContext({window:{},console});vm.runInContext(read('web/core.js'),c);return c.window.ChampCore??c.ChampCore;};
const C=core(),game=read('web/game.js');

test('빌려 주는 세 마리와 상대 팀은 원작 값이고 저장에 섞이지 않는다',()=>{
 const loans=C.tutorialLoans(()=>.5);
 assert.deepEqual([...loans].map(d=>C.getSpecies(d.speciesId).name),['워그레이몬','메탈가루몬','헤라크레스캅테리몬'].map(n=>C.getSpecies(n).name));
 assert.ok(loans.every(d=>d.uid<0));assert.equal(loans[0].stats.hp,4380);assert.equal(loans[2].stats.def,236);
 assert.equal(C.tutorialFoeTeam().name,'튜터리얼즈');assert.equal(C.tutorialFoes(()=>.5).length,3);
 assert.equal(C.tutorialMap().name,'스타디움');
});
test('사냥 연습 저장은 진짜 저장을 바꾸지 않고, 연습 사냥터는 목록에 없다',()=>{
 const save=C.freshSave(0),before=JSON.stringify(save),p=C.tutorialHuntSave(save);
 assert.equal(JSON.stringify(save),before);assert.equal(C.dateOf(p.clock).hour,10);assert.ok(C.gearCount(p,'stun1')>0&&C.gearCount(p,'bait1')>0);
 assert.ok(!C.huntFields(save).some(f=>f.id==='튜토리얼'));
 const t=C.huntTerrain('튜토리얼');
 for(const k of ['baby','koromon','back','meat'])assert.ok(C.canStandOnHuntTerrain(t,C.TUTORIAL_SPOTS[k],4),k+' 자리는 설 수 있는 바닥');
});
test('연습 중에는 저장하지 않고 시간도 흐르지 않으며, 끝나면 시작하기 전 저장으로 돌아간다',()=>{
 assert.match(game,/if \(skipPersist \|\| huntPractice \|\|/);assert.match(game,/if \(!huntPractice && \(hunt \|\| !window\.ChampTutorial\?\.touring\)\) clock \+=/);
 assert.match(game,/save = p\.save; view\.logs = p\.logs;/);assert.match(game,/if \(huntPractice\) leaveHuntPractice\(\);/);
 assert.ok(game.indexOf('if (b.setup.tutorial) return finishBattleTutorial')<game.indexOf('C.applyBattleResult('),'튜토리얼 매치는 기록보다 먼저 끝난다');
});
test('사냥 연습은 시범 → 푸니몬 → 달아나는 코로몬 → 고기·샷 → 로프 순서로 끝까지 간다',()=>{
 const el=()=>({style:{},classList:{toggle(){}},dataset:{},hidden:false,append(){},remove(){this.gone=true;},setAttribute(){},getBoundingClientRect:()=>({left:0,top:0,width:10,height:10}),_q:{},querySelector(q){return this._q[q]??=el();}});
 const win={};vm.runInNewContext(read('web/tutorial-practice.js'),{window:win});
 const hunt={tool:'move',baits:[],drawing:false,pull:null},log=[];let gear='',mon=null,seen=false,ended=null;
 const body=el(),doc={createElement:()=>el(),body,querySelector:()=>el()};
 const faint=w=>{w.ko=true;w.hp=0;w.bound=0;};
 const host=el();let box;host.append=(...x)=>{box??=x[0];};
 const d=win.TutorialPractice.createHuntPractice({C,doc,host,hunt:()=>hunt,setTool:t=>hunt.tool=t,center(){},toClient:p=>p,faint,gear:()=>gear,visible:()=>seen,release(){},
  spawn:id=>{log.push(id);return mon={id,x:0,y:0,hp:100,max:100,bound:0};},
  pointer:(type,p)=>{if(type==='up'&&!mon.ko&&!mon.bound)mon.bound=5;else if(type==='move'&&mon.bound){mon.hp-=10;if(mon.hp<=0)faint(mon);}else if(type==='down'&&mon.ko)mon.gone=true;},end:x=>ended=x});
 const next=box.querySelector('.practice-next');
 for(let i=0;i<6000&&ended===null;i++){
  d.tick(.05);
  if(!next.hidden){next.onclick();continue;}
  const t=box.querySelector('p').textContent;
  if(t.startsWith('지도를'))seen=true;
  else if(t.startsWith('고기를')&&!hunt.baits.length)hunt.baits.push({x:mon.x+5,y:mon.y+60});
  else if(t.startsWith('먹는'))mon.hp-=1;
  else if(/둘러싸세요|선을 그리세요/.test(t))mon.bound=5;
  else if(t.includes('바깥으로'))faint(mon);
  else if(t.startsWith('쓰러졌'))mon.gone=true;
 }
 assert.equal(ended,true);assert.deepEqual(log,['푸니몬','푸니몬','코로몬','코로몬']);assert.equal(mon.stunKind,'마비');
});
test('튜토리얼 육성은 부화 → 먹이 → 청소 → 약 → 훈련 → 회복 → 상처약 → 잠 순서로 끝까지 간다',()=>{
 const el=()=>({style:{},classList:{toggle(){}},hidden:false,append(){},remove(){this.gone=true;},setAttribute(){},getBoundingClientRect:()=>({left:0,top:0,width:10,height:10}),_q:{},querySelector(q){return this._q[q]??=el();}});
 const win={};vm.runInNewContext(read('web/tutorial-practice.js'),{window:win});
 const host=el();let box;host.append=x=>{box??=x;};const doc={createElement:()=>el(),body:el(),querySelector:()=>el()};
 let save=C.tutorialRaisingSave(C.freshSave(0)),tool=null,ended=null,pane='';
 assert.equal(save.digimon.length,1);assert.equal(save.digimon[0].isEgg,true);assert.ok(save.digimon[0].uid<0);
 const v={foods:[],poops:[]},p={x:100,y:100,cageId:'b'},ids={'기본 케이지':'b','운동장':'t','미니 양호실':'c'},log=[];
 const patch=x=>{save={...save,digimon:save.digimon.map(d=>({...d,...x}))};};
 const d=win.TutorialPractice.createRaisingPractice({C,doc,host,toClient:q=>q,patch,mon:()=>({d:save.digimon[0],p}),view:()=>v,tool:()=>tool,clearTool(){tool=null;},moving:()=>false,hatching:()=>save.digimon[0].isEgg,
  minutes:n=>{for(let i=0;i<n;i++)save=C.tickFarm(save,()=>.5,false,[],new Set(),'animation',()=>false).save;},poop:()=>v.poops.push({x:0,y:0}),nap(){log.push('잠');},cage:n=>({id:ids[n],x:50,y:50}),showCages(){},pane:n=>pane=n,end:x=>ended=x});
 const next=box.querySelector('.practice-next');
 for(let i=0;i<9000&&ended===null;i++){
  d.tick(.05);const m=save.digimon[0];
  if(!next.hidden){next.onclick();continue;}
  const t=box.querySelector('p').textContent;
  if(t.includes('세 번 눌러'))patch({eggTaps:3});
  else if(/'고기'를 (고르고|놓아야)/.test(t)&&!v.foods.length){log.push('고기');v.foods.push({kind:'meat',cageId:log.length>1?'b':'t'});}
  else if(t.startsWith('냄새'))patch({hunger:100});
  else if(t.includes("'빗자루'를 고르고")){log.push('빗자루');v.poops.length=0;}
  else if(t.includes("'약'을 고르고")){assert.equal(m.sick,true);log.push('약');save=C.cure(save,m.uid).save;}
  else if(t.includes('운동장에 놓으세요')){log.push('훈련');p.cageId='t';}
  else if(t.startsWith('케이지에 넣으면'))patch({trainDone:true});
  else if(t.includes('양호실로 옮기세요')){assert.ok(C.hpOf(m)<m.stats.hp);log.push('회복');p.cageId='c';patch({cage:'미니 양호실',cageInstance:'c'});}
  else if(t.includes("'상처약'을 고르고")){assert.equal(m.injured,true);log.push('상처약');save=C.treat(save,m.uid).save;}
 }
 assert.equal(ended,true,'멈춘 장면 '+d.scene);assert.equal(pane,'evo');
 assert.deepEqual(log.filter((x,i)=>x!==log[i-1]),['고기','빗자루','약','훈련','회복','상처약','잠'],'다른 케이지에 놓은 고기는 다시 놓게 한다');
});
test('튜토리얼 육성은 진짜 저장과 사육장을 통째로 바꿔 두었다가 되돌린다',()=>{
 assert.match(game,/huntPractice = \{ save, view, logs: view\.logs, director: null, raising: true/);
 assert.match(game,/save = p\.save; view = p\.view; paused = p\.paused;/);
 assert.match(game,/document\.addEventListener\('click', huntPractice\.guard, true\)/);assert.match(game,/document\.removeEventListener\('click', p\.guard, true\)/);
});
test('대회 이름 글자는 82개이고 경기 종류마다 맞는 칸을 쓴다',()=>{
 const w={};vm.runInNewContext(read('web/assets/battle/title-names.js')+read('web/battle-title.js'),{window:w});
 assert.equal(w.BATTLE_TITLE_WIDTHS.length,82);
 const cell=w.battleTitleCell;
 assert.deepEqual([cell({match:{id:'m0'}}),cell({match:{id:'m60'}}),cell({tutorial:{}}),cell({match:{id:'prelim',round:2}}),cell({match:{id:'final',round:4}}),cell({practice:{}}),cell({free:{}}),cell({link:{}}),cell({rival:111})],[0,60,61,64,69,70,71,73,-1]);
 assert.match(w.battleTitleHtml({match:{id:'m3'}},'이름'),/aria-label="이름"/);assert.match(w.battleTitleHtml({rival:1},'도전'),/entry-match">도전/);
});
test('새로 연결한 원작 소리는 음원 목록에 있고 화면에서 부른다',()=>{
 const w={};vm.runInNewContext(read('web/sound-cues.js')+read('web/assets/audio/manifest.js'),{window:w});
 const {effects,loops}=w.ORIGINAL_SOUND_CUES,files=w.ORIGINAL_SOUND_FILES;
 for(const [k,v] of [...Object.entries(effects),...Object.entries(loops)])assert.ok(files[v],`${k} → ${v}`);
 const all=game+read('web/medal-fx-view.js')+read('web/game-audio.js');
 for(const k of ['popup','back','keyType','keySpecial','skillReady','ko','ropePull','snap','medalFly','quantity','cursor'])assert.ok(all.includes(`'${k}'`),k);
});
test('첫 우승 소리는 장면 순서대로: 다 내려오면 배경곡, 그다음 타이틀 징글, 랭크 업 화면에서 랭크 업 징글',()=>{
 const run=(rankAfter,act)=>{const raf=[],log=[],loops=[];
  const ctx=new Proxy({},{get:(_,k)=>k==='measureText'?()=>({width:10}):()=>{},set:()=>true});
  const w={Image:class{},ChampSound:{setLoop:(k,on)=>loops.push(on),play:n=>log.push(n)}};
  const env={window:w,Image:class{},requestAnimationFrame:f=>{raf.push(f);return 1;},cancelAnimationFrame(){},getComputedStyle:()=>({getPropertyValue:()=>''})};
  vm.runInNewContext(read('web/assets/day-result/medal-fx.js')+read('web/medal-fx-view.js'),env);
  const p=w.playTitleMedalFx({getContext:()=>ctx,isConnected:true},{medal:'m.png',title:'t',slots:{rankBefore:2,rankAfter,need:3,filled:1,counts:true},onCue:c=>log.push(c)});
  act?.(p);for(let now=16;raf.length&&now<30000;now+=16.7)raf.shift()(now);return {log,loops};};
 const a=run(3);assert.deepEqual(a.log.filter(x=>x!=='medalFly'),['land','title','rankUp']);assert.equal(a.loops[0],true);assert.equal(a.loops.at(-1),false);
 assert.deepEqual(run(2).log,['land','medalFly','title']);
 assert.deepEqual(run(3,p=>p.skipAll()).log,['land','rankUp'],'건너뛰면 마지막 징글 하나만');
});
test('첫 우승: 메달 장면 뒤 전적 화면에 차례를 넘기고, 이어서 부르면 랭크 업부터 잇는다',()=>{
 const run=(rankAfter,messages,act)=>{const raf=[],orb=[];let handed=null,done=0;const log=[];
  const ctx=new Proxy({},{get:(_,k)=>k==='measureText'?()=>({width:10}):()=>{},set:()=>true});
  const w={Image:class{}};const env={window:w,Image:class{},requestAnimationFrame:f=>{raf.push(f);return 1;},cancelAnimationFrame(){raf.length=0;},getComputedStyle:()=>({getPropertyValue:()=>''})};
  vm.runInNewContext(read('web/assets/day-result/medal-fx.js')+read('web/medal-fx-view.js'),env);
  const p=w.playTitleMedalFx({getContext:()=>ctx,isConnected:true},{medal:'m.png',title:'t',slots:{rankBefore:2,rankAfter,need:3,filled:1,counts:true},messages,onCue:c=>log.push(c),onDone:()=>done++,between:(resume,more)=>handed={resume,more}});
  let now=16;const go=()=>{for(;raf.length&&now<60000;now+=16.7)raf.shift()(now);};act?.(p);go();
  return {p,go,log,get handed(){return handed;},get done(){return done;}};};
 const a=run(3,['가']);assert.ok(a.handed&&a.handed.more);assert.equal(a.done,0);assert.deepEqual(a.log,['land','title']);
 a.p.skip();assert.equal(a.p.done,false,'전적 화면 동안 누름은 메달 연출을 건드리지 않는다');a.handed.resume();a.go();assert.equal(a.done,1);assert.deepEqual(a.log,['land','title','rankUp']);
 assert.equal(run(2,[]).handed.more,false);
 const s=run(2,[],p=>p.skip());assert.ok(s.handed,'누르면 바로 전적 화면으로');
 assert.equal(a.p.timeline.land,150,'2.5초 동안 내려온다');assert.equal(a.p.timeline.hit-a.p.timeline.fly,30);
});
test('전적 화면은 첫 우승이면 획득한 타이틀을 적고, 다 보이면 한 번 알린다',()=>{
 const w={Image:class{}};vm.runInNewContext(read('web/battle-result-view.js'),{window:w});
 const ctx=()=>new Proxy({},{get:(_,k)=>k==='measureText'?()=>({width:1}):()=>{},set:()=>true});
 const mk=(o)=>{let n=0;const el={querySelectorAll:()=>[{getContext:ctx},{getContext:ctx}],addEventListener(){}};const v=w.BattleResult.play(el,{result:'win',foe:'카피',team:[],format:1,battles:1,rate:1,titles:1,money:10,drawMon(){},onEnd:()=>n++,...o});return {v,get n(){return n;}};};
 const a=mk({prize:10,title:'최고의 용사'});for(let i=0;i<2000;i++)a.v.step();assert.equal(a.n,1);assert.equal(a.v.state.left,0);
 const b=mk({prize:0,title:'최고의 용사'});for(let i=0;i<8;i++)b.v.skip();assert.equal(b.n,1);
 assert.match(read('web/battle-result-view.js'),/의 타이틀을 획득!/);
});
