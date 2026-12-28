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
