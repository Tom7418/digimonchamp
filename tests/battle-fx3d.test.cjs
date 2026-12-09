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
test('효과 표: 원작 3D 효과 14종을 구운 프레임으로 가진다',()=>{
 const {meta}=setup();
 assert.deepEqual(Object.keys(meta),['hitspark_small','hitspark_big','s_impact_s','s_impact_b','earth_hit','circle_my','circle','atkup','defup','speedup','hitup','toleup','hypereffect','hypereffect_ring']);
 for(const n of ['circle_my','circle','atkup','defup','speedup','hitup','toleup'])assert.equal(meta[n].loop,true,n);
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
test('막힌 공격(피해 0)은 타격광이 없고, 필살기는 시전자 발밑 고리(바닥 층)와 명중 별빛을 그린다',()=>{
 let s=setup();s.fx.add({type:'hit',from:0,to:1,special:false,damage:0},units,new Map(),1,0,0);s.fx.tick(1/60,units);s.fx.draw(s.ctx,1);assert.equal(s.draws.length,0);
 s=setup(5);s.fx.add({type:'hit',from:0,to:1,special:true,damage:80,skill:{}},units,new Map(),1,0,80);s.fx.tick(1/60,units);s.fx.drawGround(s.ctx,1);s.fx.draw(s.ctx,1);
 const ys=s.draws.map(d=>d.sy);assert.ok(ys.includes(s.meta.earth_hit.y));assert.ok(ys.includes(s.meta.s_impact_b.y));
});
test('일반 공격 타격광은 원작 크기의 65%로 그린다 (형규 지정)',()=>{
 const {fx,ctx,draws,meta}=setup(5);
 fx.add({type:'hit',from:0,to:1,special:false,damage:30},units,new Map(),1,0,30);fx.tick(1/60,units);fx.draw(ctx,2);
 assert.ok(Math.abs(draws[0].dw-meta.hitspark_big.w/meta.hitspark_big.px*2*.65)<1e-9);
});
test('필살기 발동은 시전자에게 하이퍼 연출(hypereffect·hypereffect_ring)을 한 번만 그린다',()=>{
 const s=setup(5),hit={type:'hit',from:0,to:1,special:true,damage:80,skill:{}};
 s.fx.add(hit,units,new Map(),1,0,80);s.fx.add({...hit,to:1},units,new Map(),1,0,80);s.fx.tick(1/60,units);s.fx.drawGround(s.ctx,1);s.fx.draw(s.ctx,1);
 const count=n=>s.draws.filter(d=>d.sy>=s.meta[n].y&&d.sy<s.meta[n].y+s.meta[n].h*Math.ceil(s.meta[n].frames/s.meta[n].cols)).length;
 assert.equal(count('hypereffect'),1);assert.equal(count('hypereffect_ring'),1);assert.equal(count('earth_hit'),1);
});
test('발밑 고리는 우리 편 circle_my, 상대 circle을 반복해서 그린다',()=>{
 const {fx,ctx,draws,meta}=setup();
 assert.equal(fx.drawRing(ctx,{team:0,x:10,y:20},1,0),true);assert.equal(draws[0].sy,meta.circle_my.y);
 fx.drawRing(ctx,{team:1,x:10,y:20},1,meta.circle.frames/60+0.001);assert.equal(draws[1].sy,meta.circle.y);
});
test('강화 중(15초)에만 강화 고리를 뒤·앞 절반으로 나눠 그린다 (0x02117FB0 종류별 모델)',()=>{
 const {fx,ctx,draws,meta}=setup();
 const u={team:0,x:10,y:20,alive:true,buffs:{spd:15}};
 fx.drawBuff(ctx,u,1,0,3,'back');fx.drawBuff(ctx,u,1,0,3,'front');
 assert.equal(draws.length,2);assert.equal(draws[0].sy,meta.speedup.y);assert.equal(draws[0].sh+draws[1].sh,meta.speedup.h);
 fx.drawBuff(ctx,u,1,0,16,'back');fx.drawBuff(ctx,{...u,alive:false},1,0,3,'back');assert.equal(draws.length,2);
 for(const [key,name] of [['atk','atkup'],['def','defup'],['int','hitup'],['천둥','toleup']]){fx.drawBuff(ctx,{...u,buffs:{[key]:9}},1,0,0,'back');assert.equal(draws.at(-1).sy,meta[name].y,key);}
});

test('필살기 바닥 고리(earth_hit)는 효과 층이 아니라 디지몬보다 먼저 그리는 바닥 층에, 발밑 높이로 그린다 (2026-12-09)',()=>{
 const s=setup(5);s.fx.add({type:'hit',from:0,to:1,special:true,damage:80,skill:{}},units,new Map(),1,0,80);s.fx.tick(1/60,units);
 s.fx.draw(s.ctx,1);assert.ok(!s.draws.some(d=>d.sy===s.meta.earth_hit.y));
 s.fx.drawGround(s.ctx,1);const g=s.draws.filter(d=>d.sy===s.meta.earth_hit.y);assert.equal(g.length,1);
});
test('필살기 노란 구슬(hypereffect)도 디지몬보다 먼저 그리고, 경기장에는 체력 바를 그리지 않는다 (형규 지정 2026-12-09)',()=>{
 const s=setup(5),hit={type:'hit',from:0,to:1,special:true,damage:80,skill:{}};
 s.fx.add(hit,units,new Map(),1,0,80);s.fx.tick(1/60,units);
 const inRange=(d,n)=>d.sy>=s.meta[n].y&&d.sy<s.meta[n].y+s.meta[n].h*Math.ceil(s.meta[n].frames/s.meta[n].cols);
 s.fx.draw(s.ctx,1);assert.equal(s.draws.filter(d=>inRange(d,'hypereffect')).length,0);
 s.fx.drawGround(s.ctx,1);assert.equal(s.draws.filter(d=>inRange(d,'hypereffect')).length,1);
 const src=require('node:fs').readFileSync(require('node:path').join(__dirname,'../web/game.js'),'utf8');
 assert.ok(!/battle\.health\?\.draw\(/.test(src));
});
