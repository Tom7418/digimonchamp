const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm');
// 기본 케이지(웹판 시설) 못 가는 곳: tools/make_web_cage_terrain.py → terrain-web.js (형규 지정 2026-12-16)
test('기본 케이지 지형: 원본과 같은 형식, 장애물은 벽, 걷는 곳은 한 덩어리',()=>{
 const ctx={window:{FARM_TERRAIN:{cm01:{w:1}}}};vm.createContext(ctx);
 vm.runInContext(fs.readFileSync('web/assets/facilities/terrain-web.js','utf8'),ctx);
 const T=ctx.window.FARM_TERRAIN.free;assert.ok(ctx.window.FARM_TERRAIN.cm01,'원본 시설 지형은 그대로');
 const expand=r=>{const a=[];for(let i=0;i<r.length;i+=2)for(let k=0;k<r[i+1];k++)a.push(r[i]);return a;};
 const runs=expand(T.runs),depth=expand(T.depth);
 assert.equal(runs.length,T.w*T.h);assert.equal(depth.length,T.w*T.h);
 // 연못(그림 202,318)은 깊은 물(벽+물), 나무 줄기(311,124)는 벽, 가운데 흙길(300,200)은 걸을 수 있다
 const at=(x,y)=>Math.floor(y/420*T.h)*T.w+Math.floor(x/520*T.w);
 assert.equal(runs[at(202,318)],3);assert.equal(runs[at(311,124)]&1,1);assert.ok(depth[at(300,200)]>=2);
 runs.forEach((v,i)=>{if(v&1)assert.equal(depth[i],0);});
 // 깊이 2 이상(걷기·똥 자리)은 8방향으로 모두 이어진다
 const ok=depth.map(d=>d>=2),seen=new Set(),start=ok.indexOf(true),stack=[start];seen.add(start);
 while(stack.length){const i=stack.pop(),x=i%T.w,y=Math.floor(i/T.w);for(const dx of[-1,0,1])for(const dy of[-1,0,1]){const X=x+dx,Y=y+dy,j=Y*T.w+X;if(X>=0&&Y>=0&&X<T.w&&Y<T.h&&ok[j]&&!seen.has(j)){seen.add(j);stack.push(j);}}}
 assert.equal(seen.size,ok.filter(Boolean).length);assert.ok(seen.size>150);
});
