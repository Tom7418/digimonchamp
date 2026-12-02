const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
// 원작 3D 타격 효과(구운 프레임): 일반 공격 명중 = hitspark, 필살기 = 시전자 발밑 earth_hit + 명중 s_impact (overlay19 0x0211E700·0x0211E740·0x02121CA4)
function setup(stage=5){
 const draws=[];const c=vm.createContext({window:{ChampCore:{getSpecies:()=>({stage})}},Image:function(){return {complete:true,naturalWidth:1};}});
 for(const f of ['assets/battle/effects.js','assets/battle/fx3d.js','battle-effects.js'])vm.runInContext(fs.readFileSync('web/'+f,'utf8'),c);
 const fx=c.window.createBattleEffects();
 const ctx={drawImage:(im,sx,sy,sw,sh,dx,dy,dw,dh)=>draws.push({sy,sw,sh,dx,dy,dw}),save(){},restore(){},translate(){},scale(){},rotate(){}};
 return {fx,ctx,draws,meta:c.window.BATTLE_FX3D.effects};
}
const units=[{id:0,x:100,y:120,speciesId:'a'},{id:1,x:220,y:120,speciesId:'b'}];
test('효과 표: 원작 5종을 구운 프레임으로 가진다',()=>{
 const {meta}=setup();
 assert.deepEqual(Object.keys(meta),['hitspark_small','hitspark_big','s_impact_s','s_impact_b','earth_hit']);
 for(const m of Object.values(meta))assert.ok(m.frames>0&&m.w>0&&m.h>0&&m.cols>0);
});
test('일반 공격 명중은 맞은 쪽 크기의 hitspark를 그리고 e000 타격광은 그리지 않는다',()=>{
 for(const [stage,name] of [[5,'hitspark_big'],[2,'hitspark_small']]){
  const {fx,ctx,draws,meta}=setup(stage);
  fx.add({type:'hit',from:0,to:1,special:false,damage:30},units,new Map(),1,0,30);
  fx.tick(1/60,units);fx.draw(ctx,1);
  assert.equal(draws.length,1);assert.equal(draws[0].sy,meta[name].y);
 }
});
test('막힌 공격(피해 0)은 타격광이 없고, 필살기는 시전자 발밑 고리와 명중 별빛을 그린다',()=>{
 let s=setup();s.fx.add({type:'hit',from:0,to:1,special:false,damage:0},units,new Map(),1,0,0);s.fx.tick(1/60,units);s.fx.draw(s.ctx,1);assert.equal(s.draws.length,0);
 s=setup(5);s.fx.add({type:'hit',from:0,to:1,special:true,damage:80,skill:{}},units,new Map(),1,0,80);s.fx.tick(1/60,units);s.fx.draw(s.ctx,1);
 const ys=s.draws.map(d=>d.sy);assert.ok(ys.includes(s.meta.earth_hit.y));assert.ok(ys.includes(s.meta.s_impact_b.y));
});
test('일반 공격 타격광은 원작 크기의 65%로 그린다 (형규 지정)',()=>{
 const {fx,ctx,draws,meta}=setup(5);
 fx.add({type:'hit',from:0,to:1,special:false,damage:30},units,new Map(),1,0,30);fx.tick(1/60,units);fx.draw(ctx,2);
 assert.ok(Math.abs(draws[0].dw-meta.hitspark_big.w/meta.hitspark_big.px*2*.65)<1e-9);
});
