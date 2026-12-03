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

test('원본 날씨 모델: 변환 자료가 있고 재질 알파 런·아핀 변환이 맞다', () => {
  const box = {};
  vm.runInNewContext(fs.readFileSync('web/assets/hunt/weather/models.js', 'utf8'), { window: box });
  const M = box.HUNT_WEATHER_MODELS;
  for (const k of ['rain', 'wind', 'mist', 'sandstome', 'snowstome', 'spark']) {
    assert.ok(M[k]?.prims.length && M[k].mats.length, k);
    assert.ok(fs.existsSync('web/' + M[k].tex), k);
  }
  // spark: nsbma 알파 — 번개 세 겹이 2초씩 번갈아 보인다
  assert.equal(JSON.stringify(M.spark.mats.map((m) => m.alpha.reduce((n, r) => n + r[0], 0))), '[480,480,480,480]');
  const W = load();
  assert.equal(W.matAlpha({ alpha: [[60, 31], [120, 0]] }, 10), 1);
  assert.equal(W.matAlpha({ alpha: [[60, 31], [120, 0]] }, 100), 0);
  assert.equal(W.matAlpha({ baseAlpha: 0.5 }, 3), 0.5);
  // 텍스처 (0,0)·(64,0)·(0,64) 픽셀 → 화면 (0,0)·(10,0)·(0,10) 이면 [10/64, 0, 0, 10/64, 0, 0]
  const m = W.affine([[0, 0, 0, 0], [10, 0, 1, 0], [0, 10, 0, 1]], 64, 64, 0, 0, 1, 0, 0);
  assert.equal(JSON.stringify(m.map((v) => +v.toFixed(5))), '[0.15625,0,0,0.15625,0,0]');
});
