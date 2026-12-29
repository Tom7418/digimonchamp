'use strict';
// 동적으로 만든 사냥·배틀·상점 요소가 닫힌 뒤에도 공용 캐시에 남는 경우를 검사한다.
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const read=file=>fs.readFileSync('web/'+file,'utf8');

test('경기장 크기는 재사용하되 일반 Map이 캔버스를 강하게 참조하지 않는다',()=>{
 const arena={getBoundingClientRect(){return {width:++reads};}};
 let reads=0,resize;
 // GC가 언제 실행되는지에 의존하지 않고 캐시의 참조 방식을 검사한다.
 class StrongMap extends Map{
  set(key,value){assert.notEqual(key,arena);return super.set(key,value);}
 }
 const window={performance:{now:()=>1}};
 vm.runInNewContext(read('pixel-scale.js'),{window,Map:StrongMap,ResizeObserver:class{
  constructor(fn){resize=fn;}observe(node){assert.equal(node,arena);}
 }});
 const {rect}=window.PixelScale;
 assert.equal(rect(arena),rect(arena));
 assert.equal(reads,1);
 resize();
 assert.equal(rect(arena).width,2);
});

function dialog(kind){
 const src=read('game.js');
 let close,destroyed=0;
 const arena={isConnected:true},popup={open:false,addEventListener(event,fn){assert.equal(event,'close');close=fn;}};
 const ok={onclick:'previous'},body={replaceChildren(){arena.isConnected=false;}};
 const entries={'#modal':popup,'#modal-body':body,'#modal-kicker':{textContent:kind},'#modal-ok':ok};
 const byId=new Map([['#arena',arena],['#modal',{isConnected:true}],['#hunt-globe',{isConnected:false}]]);
 const context={$:key=>entries[key],closeModal(){},byId,huntPrep:{destroy(){destroyed++;}}};
 vm.runInNewContext(src.slice(src.indexOf('  function releaseSceneModal()'),src.indexOf("  $('#pause').onclick",src.indexOf('  function releaseSceneModal()'))),context);
 return {close,context,ok,popup,arena,byId,destroyed:()=>destroyed};
}
test('닫힌 화면의 본문과 버튼, 분리된 ID만 정리한다',()=>{
 for(const kind of ['HUNT','BATTLE ENTRY','AUTO BATTLE','TITLE MATCH RESULT','SHOP']){
  const d=dialog(kind);d.close();
  assert.equal(d.destroyed(),1);assert.equal(d.context.huntPrep,null);
  assert.equal(d.ok.onclick,d.context.closeModal);
  assert.equal(d.arena.isConnected,false);
  assert.deepEqual([...d.byId.keys()],['#modal']);
 }
});
test('앞 창의 늦은 닫기 이벤트는 다시 열린 장면에 영향을 주지 않는다',()=>{
 const d=dialog('HUNT');d.popup.open=true;d.close();
 assert.equal(d.destroyed(),0);assert.equal(d.ok.onclick,'previous');assert.equal(d.arena.isConnected,true);
 const other=dialog('JOGRESS');other.close();
 assert.equal(other.arena.isConnected,true);assert.equal(other.ok.onclick,'previous');
});
test('상점을 닫거나 다른 상품을 고른 뒤에 로드된 그림을 다시 그리지 않는다',()=>{
 const context={document:{createElement(){assert.fail('이전 상품 그림을 처리함');}}};
 vm.runInNewContext(read('shop-view.js'),context);
 for(const connected of [false,true]){
  let loaded;
  const img={naturalWidth:32,naturalHeight:32,isConnected:connected,addEventListener(event,fn){loaded=fn;}};
  context.fitShopArt({querySelector:()=>img,contains:()=>false});
  loaded();
 }
});

test('배틀 결과가 나오면 복귀 표시를 준비하고 닫을 때 재계산 없이 저장·조그레스 확인만 한다',()=>{
 const src=read('game.js'),nodes={},actions=[{}],noop=()=>{};
 const $=key=>nodes[key]??={};
 $('#modal').open=true;
 $('#modal').close=()=>{$('#modal').open=false;};
 let writes=0,checks=0,evaluated=0;
 const context={$,LANDSCAPE_PHONE:'phone',mediaMatches:()=>false,battle:{done:false},hunt:null,titleOpen:false,dayEnding:false,cageEditing:false,
  document:{querySelectorAll:key=>{assert.equal(key,'[data-action]');return actions;}},
  save:{bits:0},huntPrep:null,current:()=>({}),usedCells:()=>1,
  C:{dateOf:()=>({minute:0}),tamerRank:()=>1,capacityOf:()=>100,usedCapacity:()=>101,rankName:()=>'',cageSpaceOf:()=>14},
  capacityWarned:true,setText:(k,v)=>$(k).textContent=v,setHtml:(k,v)=>$(k).innerHTML=v,esc:String,pad:String,
  syncTeam:noop,syncPoops:noop,renderTray:noop,checkReadyEvolutions(){evaluated++;},
  persist(){writes++;},checkJogress(){if(!$('#modal').open)checks++;},setTimeout:fn=>fn(),
 };
 // 실제 render에서 장면 표시와 입력 갱신까지만 실행한다.
 const r=src.indexOf('  function render('),c=src.indexOf('  function closeModal()');
 vm.runInNewContext(src.slice(r,src.indexOf('    const unlockCredits',r))+'}',context);
 vm.runInNewContext(src.slice(c,src.indexOf('\n  }',c)+4),context);
 context.render();context.closeModal();
 assert.ok($('#modal').open);assert.equal(writes,0);assert.ok(actions[0].disabled);
 assert.equal($('#scene-title').textContent,'배틀 아레나');
 assert.equal($('#capacity-warning').hidden,true);
 context.battle.done=true;context.render();
 assert.ok($('#modal').open);assert.equal(checks,0);
 assert.doesNotMatch($('#band').innerHTML,/육성/);assert.equal($('#scene-title').textContent,'사육장');
 for(const button of [...actions,$('#next-day'),$('#training-info')])assert.equal(button.disabled,false);
 assert.equal($('#capacity-warning').hidden,false);
 context.closeModal();assert.equal(context.battle,null);assert.equal(writes,1);assert.equal(checks,1);
 assert.equal(evaluated,2);
 // 가로 폰의 전체 화면 모달 뒤에서는 배틀을 시작해도 사육장 표시가 바뀌지 않는다.
 context.mediaMatches=q=>q==='phone';
 $('#modal').open=true;context.battle={done:false};context.render();
 assert.equal($('#scene-title').textContent,'사육장');
 context.closeModal();assert.ok($('#modal').open);assert.equal(writes,1);
 context.battle.done=true;context.render();context.closeModal();
 assert.equal(writes,2);assert.equal(checks,2);
});

test('스케줄은 표시 조건이 같으면 재사용하고 날짜·랭크·참가·획득·상금·계절을 반영한다',()=>{
 const src=read('game.js'),out={},save={titles:[],titleChecks:[]};
 let calls=0,left=4;
 const date={year:1,season:0,day:1};
 const C={
  upcomingMatches:()=>[],seasonSchedule:()=>{calls++;return [{id:'t',open:true,season:0,day:2,name:'대회',won:save.titles.includes('t')}];},
  titleListEntry:()=>null,isTitleChecked:()=>save.titleChecks.includes('t'),titleRepeatPrizesLeft:()=>left,
 };
 const ctx={save,C,schedSeason:null,schedOpen:null,esc:String,setHtml:(key,value)=>out[key]=value,
  window:{titleScheduleHtml:x=>x.checked?'체크':'해제'},titleDetailHtml:()=>String(left)+'회'};
 vm.runInNewContext(src.slice(src.indexOf('  let scheduleKey;'),src.indexOf('  function titleDetailHtml')),ctx);
 const render=(rank=0)=>ctx.renderSchedule(date,rank);
 render();date.hour=10;render();assert.equal(calls,1);
 save.titleChecks.push('t');render();assert.match(out['#schedule'],/체크/);
 save.titles.push('t');render();assert.match(out['#schedule'],/ won/);
 ctx.schedOpen='t';render();assert.match(out['#schedule'],/4회/);
 left--;render();assert.match(out['#schedule'],/3회/);
 ctx.schedSeason=1;render();assert.match(out['#sched-season-name'],/여름/);
 date.day++;render();render(1);save.qualifiedYear=1;render(1);assert.equal(calls,9);
});

test('상점 아이콘은 같은 시트의 칸을 구분하고 재방문 때 투명 여백을 다시 읽지 않는다',()=>{
 let reads=0;
 const drawn=[];
 const ctx={document:{createElement(){return {getContext:()=>({
  drawImage(...args){drawn.push(args.slice(1,5));},
  getImageData(){reads++;return {data:new Uint8Array([0,0,0,0,0,0,0,255])};},
 })};}}};
 vm.runInNewContext(read('shop-view.js'),ctx);
 const icon=(left,src='a')=>({complete:true,isConnected:true,src,naturalWidth:4,naturalHeight:1,
  dataset:{crop:left+',0,2,1'},replaceWith(){}});
 const list=()=>ctx.fitShopRowIcons({querySelectorAll:()=>[icon(0),icon(2),icon(0,'b') ]});
 list();list();assert.equal(reads,3);
 assert.deepEqual(drawn.slice(-3),[[1,0,1,1],[3,0,1,1],[1,0,1,1]]);
 const img=icon(2);
 ctx.fitShopArt({querySelector:q=>q==='.shop-art'?{clientWidth:120}:img,contains:x=>x===img});
 assert.equal(reads,3);assert.deepEqual(drawn.at(-1),[3,0,1,1]);
});

test('상점에서 큰 아이콘을 줄일 때는 옆 그림의 색이 섞이지 않게 시트의 한 칸만 분리한다',()=>{
 let reads=0;
 const calls=[],ctx={document:{createElement(){return {getContext:()=>({
  drawImage(...args){calls.push(args);},
  getImageData(){reads++;return {data:new Uint8Array(64*64*4).fill(255)};},
 })};}}};
 vm.runInNewContext(read('shop-view.js'),ctx);
 for(let i=0;i<2;i++){
  const img={complete:true,isConnected:true,src:'sheet',naturalWidth:128,naturalHeight:64,
   dataset:{crop:'64,0,64,64'},replaceWith(){}};
  ctx.fitShopRowIcons({querySelectorAll:()=>[img]});
  assert.equal(calls.at(-2)[0],img);assert.deepEqual(calls.at(-2).slice(1,5),[64,0,64,64]);
  assert.notEqual(calls.at(-1)[0],img);assert.deepEqual(calls.at(-1).slice(1),[0,0,64,64,0,0,48,48]);
 }
 assert.equal(reads,1);
});

test('상점은 가까운 상품부터 읽고 구매·닫기 뒤에 예전 목록의 알림을 무시한다',()=>{
 let watch;
 const ctx={IntersectionObserver:class{
  constructor(fn,opt){this.fn=fn;this.targets=new Set();this.root=opt.root;watch=this;}
  observe(el){this.targets.add(el);}
  unobserve(el){this.targets.delete(el);}
  disconnect(){this.targets.clear();}
  notify(target,isIntersecting=true){this.fn([{target,isIntersecting}],this);}
 }};
 vm.runInNewContext(read('shop-view.js'),ctx);
 const icons=()=>Array.from({length:25},(_,i)=>({dataset:{src:'item'+i},isConnected:true,complete:false,addEventListener(){}}));
 const imgs=icons(),list={scrollTop:0,clientHeight:144,querySelectorAll:()=>imgs};
 ctx.fitShopRowIcons(list);
 assert.equal(watch.root,list);
 assert.equal(imgs.filter(x=>x.src).length,5);
 const prev=watch;
 prev.notify(imgs[24],false);assert.equal(imgs[24].src,undefined);
 prev.notify(imgs[24]);assert.equal(imgs[24].src,'item24');assert.equal(prev.targets.size,19);
 const next=icons();
 ctx.fitShopRowIcons({...list,scrollTop:900,querySelectorAll:()=>next});
 assert.equal(prev.targets.size,0);
 prev.notify(imgs[15]);assert.equal(imgs[15].src,undefined);
 watch.notify(next[15]);assert.equal(next[15].src,'item15');assert.equal(next[0].src,undefined);
 ctx.releaseShopRows();assert.equal(watch.targets.size,0);
 watch.notify(next[16]);assert.equal(next[16].src,undefined);
 delete ctx.IntersectionObserver;
 ctx.fitShopRowIcons(list);assert.ok(imgs.every(x=>x.src));
});
