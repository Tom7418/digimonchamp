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
 const context={$,battle:{done:false},hunt:null,titleOpen:false,dayEnding:false,cageEditing:false,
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
 assert.match($('#band').innerHTML,/육성/);assert.equal($('#scene-title').textContent,'사육장');
 for(const button of [...actions,$('#next-day'),$('#training-info')])assert.equal(button.disabled,false);
 assert.equal($('#capacity-warning').hidden,false);
 context.closeModal();assert.equal(context.battle,null);assert.equal(writes,1);assert.equal(checks,1);
 assert.equal(evaluated,2);
});
