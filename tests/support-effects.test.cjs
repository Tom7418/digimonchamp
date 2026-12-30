const test=require('node:test'),assert=require('node:assert'),fs=require('fs'),vm=require('vm');
function setup(){
 const c=vm.createContext({window:{},Image:function(){this.complete=true;this.naturalWidth=100;}});
 for(const f of ['web/assets/battle/effects.js','web/assets/battle/support-effects.js','web/battle-effects.js'])vm.runInContext(fs.readFileSync(f,'utf8'),c);
 return {c,fx:c.window.createBattleEffects()};
}
test('원본 SP 기록 +0x44 대상 그림: 치료는 HP회복, 강화는 각 글, 도발·부활·용기는 없음',()=>{
 const d=JSON.parse(fs.readFileSync('web/assets/battle/support-effects.js','utf8').replace(/^\/\/.*\r?\n/,'').replace('window.BATTLE_SUPPORT_EFFECTS=','').replace(/;\s*$/,''));
 assert.deepEqual(d.skills['2'].impact,[1,10]);
 assert.deepEqual(d.skills['10'].impact,[1,17]);
 assert.deepEqual(d.skills['16'].impact,[1,46]);
 for(const id of ['1','28','29','30'])assert.equal(d.skills[id].impact,null);
 assert.equal(d.skills['5'].targets,2);
 // 회복·전원 회복: 원작은 화염 내성 칸('열 내성 업')이지만 웹판 '상태이상회복' 글(뱅크 w, 형규 지정 2026-12-25)
 for(const id of ['8','9']){assert.deepEqual(d.skills[id].impact,['w',0]);assert.deepEqual(d.skills[id].originalImpact,[1,12]);}
 assert.equal(d.banks.w.cells['0'].w,88);
});
test('SP를 쓰면 대상마다 글 그림이 31틱(약 0.52초) 떠 있다가 사라진다',()=>{
 const {fx}=setup();
 const units=[{id:0,x:10,y:20,alive:true},{id:1,x:40,y:20,alive:true}];
 fx.add({type:'support',from:0,targets:[0,1],skill:{id:11,name:'전원 공격업'}},units);
 assert.equal(fx.count,2);
 fx.add({type:'heal',from:0,to:1,amount:300,support:{id:2,name:'치료α'}},units);
 assert.equal(fx.count,3);
 const calls=[];const ctx={drawImage:(...a)=>calls.push(a)};
 fx.draw(ctx,1);assert.equal(calls.length,3);
 fx.tick(30/60,units);assert.equal(fx.count,3);
 fx.tick(2/60,units);assert.equal(fx.count,0);
});
test('그림이 없는 SP(도발)는 글 그림을 만들지 않는다',()=>{
 const {fx}=setup();
 fx.add({type:'support',from:0,targets:[1],skill:{id:1,name:'도발'}},[{id:0,x:0,y:0},{id:1,x:9,y:0}]);
 assert.equal(fx.count,0);
});
