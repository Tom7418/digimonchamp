// 맵에 데려갈 디지몬 고르기 (원작 txt #1823·#1825·#638, 형규 지정 2026-12-16)
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
test('사냥터 정보창: 데려갈 디지몬 목록(디지에그 빼고, 궁극체는 이유와 함께 막음)과 고른 뒤 놓아주기 확인 문구',()=>{
 const ctx=vm.createContext({window:{}});vm.runInContext(fs.readFileSync('web/core.js','utf8'),ctx);
 vm.runInContext(`globalThis.C=ChampCore;globalThis.esc=s=>String(s);globalThis.nameOf=d=>d.isEgg?'디지에그':C.getSpecies(d.speciesId).name;
  globalThis.save={...C.freshSave(0),digimon:[C.newDigimon(1,'아구몬'),C.newDigimon(2,'워그레이몬'),{...C.newDigimon(3,'파닥몬'),isEgg:true}]};`,ctx);
 const src=fs.readFileSync('web/game.js','utf8'),a=src.indexOf('  function huntTakeHtml('),b=src.indexOf('  // 지구본과 목록에서 고른 사냥터는',a);
 assert.ok(a>0&&b>a);vm.runInContext(src.slice(a,b),ctx);
 const none=ctx.huntTakeHtml(null);
 assert.match(none,/데려가지 않음/);assert.match(none,/디지몬을 1마리 선택해 주십시오/);
 assert.match(none,/<option value="1">아구몬<\/option>/);assert.match(none,/<option value="2" disabled>워그레이몬 — 궁극체는 가져갈 수 없습니다\.<\/option>/);
 assert.doesNotMatch(none,/value="3"/);
 const one=ctx.huntTakeHtml(1);assert.match(one,/value="1" selected/);assert.match(one,/이 디지몬을 놓아줄까요\?/);
});
