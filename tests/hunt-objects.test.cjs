// 사냥터 위 물체 (원본 field_hmNN_MM_obj → tools/extract_hunt_objects.py, 2026-12-16)
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
test('16개 사냥터 모두 물체 자료가 있고, 시퀀스·그림 파일이 맞으며, 나무 줄기 같은 물체 발밑은 지형 벽이다',()=>{
 const ctx={window:{}};vm.createContext(ctx);vm.runInContext(fs.readFileSync('web/assets/fields/objects.js','utf8'),ctx);
 const O=ctx.window.HUNT_OBJECTS,T=JSON.parse(fs.readFileSync('src/data/hunt-terrain.json','utf8'));
 let feet=0,walls=0;
 for(const no of Object.keys(T.maps)){
  const d=O[`${no}_01`];assert.ok(d,no);assert.ok(fs.existsSync('web/assets/fields/'+d.sheet),d.sheet);
  for(const [x,y,seq] of d.objs){assert.ok(d.seqs[seq]?.length,`${no} seq ${seq}`);
   const m=T.maps[no],cells=[];for(let i=0;i<m.runs.length;i+=2)for(let k=0;k<m.runs[i+1];k++)cells.push(m.runs[i]);
   const near=[[-8,-10],[0,-10],[8,-10],[-8,-4],[0,-4],[8,-4],[0,0]].some(([dx,dy])=>{const X=Math.floor((x+dx)/8),Y=Math.floor((y+dy)/8);return X>=0&&Y>=0&&X<m.width&&Y<m.height&&cells[Y*m.width+X]&1;});
   feet++;if(near)walls++;}
  for(let i=1;i<d.objs.length;i++)assert.ok(d.objs[i][1]>=d.objs[i-1][1],'y 순');
 }
 // 원본도 걷기는 지형 ATR로만 정한다 — 대부분 물체 발밑이 이미 벽(늪 거품·깡통처럼 밟고 지나가는 장식은 벽이 아님)
 assert.ok(walls/feet>0.85,`${walls}/${feet}`);
});
