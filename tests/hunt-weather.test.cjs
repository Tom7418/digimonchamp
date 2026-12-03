const test=require('node:test');const assert=require('node:assert/strict');const fs=require('fs');const vm=require('vm');
function load(){const ctx={};ctx.globalThis=ctx;vm.runInNewContext(fs.readFileSync('web/hunt-weather.js','utf8'),ctx);return ctx.HuntWeather;}
function fakeCtx(){const calls=[];const g={addColorStop(){}};return {calls,save(){},restore(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},quadraticCurveTo(){},fillRect(...a){calls.push(a);},createRadialGradient:()=>g,createLinearGradient:()=>g,set fillStyle(v){},set strokeStyle(v){},set lineWidth(v){},set lineCap(v){},set imageSmoothingEnabled(v){}};}
test('원본 날씨 6종(wind·rain·mist·sandstome·snowstome·spark)을 그리고 모르는 이름은 그리지 않는다',()=>{
 const W=load();
 for(const k of ['wind','rain','mist','sandstome','snowstome','spark']){const c=fakeCtx();assert.equal(W.draw(c,{kind:k,t:1.5,cam:{x:10,y:20},zoom:1}),true,k);assert.ok(c.calls.length>0,k);}
 const c=fakeCtx();assert.equal(W.draw(c,{kind:null}),false);assert.equal(W.draw(c,{kind:'storm'}),false);assert.equal(c.calls.length,0);
});
test('입자 위치는 시각만으로 정해져 같은 시각이면 같은 그림',()=>{
 const W=load();const a=fakeCtx(),b=fakeCtx();W.draw(a,{kind:'snowstome',t:2});W.draw(b,{kind:'snowstome',t:2});assert.deepEqual(a.calls,b.calls);
 for(const [x,y] of a.calls.slice(1))assert.ok(x>=-5&&x<=965&&y>=-5&&y<=565);
});
