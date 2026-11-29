const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm');
const ctx=vm.createContext({window:{},Math});
for(const f of ['assets/hunt/globe.js','hunt-globe.js'])vm.runInContext(fs.readFileSync('web/'+f,'utf8'),ctx);
const {HUNT_GLOBE:G,HuntGlobe:H}=ctx.window;

test('사냥터 지구본 자료: 원본 노드 16곳이 웹판 사냥터 16곳과 하나씩 대응한다',()=>{
 assert.equal(G.gates.length,16);
 assert.equal(new Set(G.gates.map(g=>g.field)).size,16);
 for(const g of G.gates)assert.ok(Math.abs(Math.hypot(...g.v)-1)<1e-3,g.gate);
 // 질감 위치는 방향에서 계산한 위경도와 같다(u = U0 + 경도/360, v = (90-위도)/180)
 for(const g of G.gates){
  const lon=Math.atan2(g.v[0],g.v[2])*180/Math.PI,lat=Math.asin(g.v[1])*180/Math.PI;
  const u=((G.U0+lon/360)%1+1)%1;
  assert.ok(Math.abs(u-g.uv[0])<2e-3&&Math.abs((90-lat)/180-g.uv[1])<2e-3,g.gate);
 }
});

test('고른 사냥터를 정면으로 돌리는 각도: 돌린 뒤 그 사냥터가 화면 가운데(0,0,1)에 온다',()=>{
 for(const g of G.gates){
  const f=H.facing(g.v),p=H.toView(g.v,f.yaw,f.pitch);
  assert.ok(Math.abs(p[0])<1e-9&&Math.abs(p[1])<1e-9&&Math.abs(p[2]-Math.hypot(...g.v))<1e-9,g.gate);
 }
});
