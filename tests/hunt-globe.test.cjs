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

test('끌기 회전: 원본 0x021101F8 각도(1px = 0.61×128 단위)와 손가락 방향',()=>{
 const {dragRotation:d,apply,START}=H;
 const r=d(10,0);
 assert.ok(Math.abs(r.angle-781)<1); // 10px → 약 4.29°
 // 오른쪽으로 끌면 정면 점이 오른쪽(+x), 아래로 끌면 아래(−y)로 간다
 assert.ok(apply(r.matrix,[0,0,1])[0]>0);
 assert.ok(apply(d(0,10).matrix,[0,0,1])[1]<0);
 assert.equal(d(100,0,H.SPIN_MAX).angle,0x800); // 튕김 상한
 // 첫 방향(Y축 180°)에서는 다이나 초원이 정면 가까이 있다
 const g=G.gates.find(x=>x.field==='다이나 초원'),p=apply(START,g.v);
 assert.ok(p[2]>0.6);
});

test('회전음 음높이와 밤 질감 띠: 원본 식 그대로',()=>{
 assert.equal(H.spinRate(1024),1);   // 각도 1024 → 음높이 0
 assert.equal(H.spinRate(0x800),2);  // 상한 → 한 옥타브 위
 assert.equal(H.spinRate(0),0.5);
 const sun=0x6000,off=sun>>8,row=[...Array(256)].map((_,c)=>H.nightAlpha(c,sun));
 assert.equal(row.filter(a=>a>0).length,127);
 assert.deepEqual(row.slice(off,off+9),[0,1,2,3,4,5,6,7,7]);
 assert.deepEqual(row.slice(off+120,off+129),[7,7,6,5,4,3,2,1,0]);
});

test('확대 중 입장이 막히면 표식이 돌아오고 다시 출발할 수 있다',()=>{
 const frames=new Map();
 let nextId=0, now=0, allowed=true, attempts=0;
 const canvas={
  setAttribute(){},addEventListener(){},
  getContext:()=>({createImageData:()=>({}),clearRect(){},beginPath(){},arc(){},stroke(){},fillRect(){}}),
 };
 const sandbox=vm.createContext({
  window:{HUNT_GLOBE:G},
  document:{createElement:()=>canvas},
  requestAnimationFrame(cb){frames.set(++nextId,cb);return nextId;},
  cancelAnimationFrame(id){frames.delete(id);},
 });
 vm.runInContext(fs.readFileSync('web/hunt-globe.js','utf8'),sandbox);
 const gate=sandbox.window.HuntGlobe.mount({replaceChildren(){}},{
  fields:[{id:'다이나 초원'}], onGo(){attempts++;return allowed;},
 });
 const tick=()=>{
  const [[id,cb]]=frames;
  frames.delete(id);
  cb(now+=1000/60);
 };
 gate.pick(0);
 gate.confirm();
 allowed=false;
 for(let i=0;i<45;i++)tick();
 assert.equal(attempts,1);
 assert.equal(gate.selected(),0);
 assert.equal(gate.visible().length,1);
 allowed=true;
 gate.confirm();
 for(let i=0;i<45;i++)tick();
 assert.equal(attempts,2);
 gate.destroy();
 assert.equal(frames.size,0);
});
