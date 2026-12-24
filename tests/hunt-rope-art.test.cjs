const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),zlib=require('node:zlib');
const c=vm.createContext({window:{}});
vm.runInContext(fs.readFileSync('web/assets/hunt/ropes.js','utf8'),c);
vm.runInContext(fs.readFileSync('web/hunt-rope-art.js','utf8'),c);
const data=c.window.HUNT_ROPE_ART;
const art=()=>c.window.createHuntRopeArt(data,()=>({complete:true,naturalWidth:1}));
function recorder(){const calls=[];let stack=[],cur={x:0,y:0,a:0,sx:1,sy:1};
 return {calls,save(){stack.push({...cur})},restore(){cur=stack.pop()},translate(x,y){cur.x=x;cur.y=y},rotate(a){cur.a=a},scale(x,y){cur.sx=x;cur.sy=y},
  drawImage(im,sx,sy,sw,sh){calls.push({cell:sx/96,row:sy/36,...cur})}};}

test('로프 등급은 원본 시트(α nomal·β hard·γ digi), 계열은 팔레트 줄(디지 0·하드 1·클론 2·알테마 3)',()=>{
 const look=c.window.createHuntRopeArt.ropeLook;
 assert.deepEqual({...look('digi1')},{sheet:'nomalrope',row:0});assert.deepEqual({...look('hard2')},{sheet:'hardrope',row:1});
 assert.deepEqual({...look('clone3')},{sheet:'digirope',row:2});assert.deepEqual({...look('ultima1')},{sheet:'nomalrope',row:3});
 for(const k of ['nomalrope','hardrope','digirope']){assert.equal(data[k].rows,4);assert.equal(data[k].sequences.length,7);assert.equal(data[k].width,96);}
});
test('변환한 시트는 줄마다 원작 계열 색이다 (고리 칸의 가장 많은 색)',()=>{
 // PNG를 직접 풀어 23번 칸(다 닫힌 고리)의 색을 줄마다 센다
 const buf=fs.readFileSync('web/assets/hunt/digirope.png');let p=8,w,h,idat=[];
 while(p<buf.length){const len=buf.readUInt32BE(p),type=buf.toString('ascii',p+4,p+8);if(type==='IHDR'){w=buf.readUInt32BE(p+8);h=buf.readUInt32BE(p+12);}if(type==='IDAT')idat.push(buf.subarray(p+8,p+8+len));p+=12+len;}
 const raw=zlib.inflateSync(Buffer.concat(idat)),stride=w*4+1;
 const hue=row=>{let r=0,g=0,b=0;for(let y=row*36;y<row*36+36;y++)for(let x=23*96;x<24*96;x++){const o=y*stride+1+x*4;if(raw[o+3]){r+=raw[o];g+=raw[o+1];b+=raw[o+2];}}return [r,g,b];};
 const [b0,g1,y2,r3]=[0,1,2,3].map(hue);
 assert.ok(b0[2]>b0[0]&&b0[2]>b0[1]*0.8,'디지 파랑');assert.ok(g1[1]>g1[0]&&g1[1]>g1[2],'하드 초록');
 assert.ok(y2[0]>y2[2]*2&&y2[1]>y2[2]*2,'클론 노랑');assert.ok(r3[0]>r3[1]&&r3[0]>r3[2]*2,'알테마 빨강');
});
test('궤적 입자는 20px마다 하나, 20개까지만 남고 시퀀스(20프레임)가 끝나면 사라진다',()=>{
 const a=art(),look=a.ropeLook('digi1');let n=0;const t=a.createTrail(()=>(n++%2)/2);
 t.start({x:0,y:0});t.to({x:59,y:0},look);assert.equal(t.parts.length,2);assert.equal(JSON.stringify(t.parts.map(q=>q.x)),'[20,40]');
 t.to({x:61,y:0},look);assert.equal(t.parts.length,3);assert.equal(JSON.stringify(t.parts.map(q=>q.seq)),'[0,1,0]');
 t.to({x:1000,y:0},look);assert.equal(t.parts.length,20);
 t.update(19/60);assert.equal(t.parts.length,20);t.update(2/60);assert.equal(t.parts.length,0);
 t.start({x:0,y:0});t.to({x:45,y:0},look);t.clear();assert.equal(t.parts.length,0);
});
test('고리 닫힘은 시퀀스 2(9칸×2프레임)를 한 번 재생한다',()=>{
 const a=art(),r=a.ring(10,20,a.ropeLook('hard1'));assert.equal(Math.round(r.left*60),18);
 assert.equal(a.cellAt(data.nomalrope,2,0),20);assert.equal(a.cellAt(data.nomalrope,2,17/60),28);assert.equal(a.cellAt(data.nomalrope,2,0.4),null);
});
test('줄: 마디 수 min(5, 거리/16+1), 16px 간격, 마지막 마디는 펜에 붙고, 5개면 거리/5로 늘이며 굵기는 게이지 비율(최소 0.3)',()=>{
 const a=art(),look=a.ropeLook('digi1');
 let ctx=recorder();a.drawTether(ctx,{x:0,y:0},{x:40,y:0},look,0.5,false);
 const links=ctx.calls.filter(k=>k.cell===29),dots=ctx.calls.filter(k=>k.cell===30);
 assert.equal(links.length,3);assert.deepEqual(links.map(k=>k.x),[0,16,24]);assert.ok(links.every(k=>k.sy===0.5&&k.sx===1));assert.equal(dots.length,2);
 ctx=recorder();a.drawTether(ctx,{x:0,y:0},{x:0,y:100},look,0.1,true);
 const red=ctx.calls.filter(k=>k.cell===33);assert.equal(red.length,5);assert.ok(red.every(k=>Math.abs(k.sx-1.25)<1e-9&&k.sy===0.3));
 assert.ok(Math.abs(red[0].a-Math.PI/2)<1e-9);assert.deepEqual(red.map(k=>Math.round(k.y)),[0,20,40,60,80]);
 ctx=recorder();a.drawTether(ctx,{x:0,y:0},{x:8,y:0},look);assert.equal(ctx.calls.filter(k=>k.cell===29).length,0);
});
test('빨간 깜빡임: 40~80px 32프레임마다 2프레임, 80px 이상 7프레임마다 1프레임, 가까우면 없음',()=>{
 const f=c.window.createHuntRopeArt.redFlash,count=(z,n)=>Array.from({length:n},(_,i)=>f(z,i)).filter(Boolean).length;
 assert.equal(count('safe',64),0);assert.equal(count('tense',64),4);assert.equal(count('pull',70),10);
});
test('game.js가 원본 로프 그림을 쓰고, 펜을 누르는 동안만 줄을 그린다',()=>{
 const game=fs.readFileSync('web/game.js','utf8'),html=fs.readFileSync('web/index.html','utf8');
 assert.match(game,/window\.createHuntRopeArt\?\.\(\)/);assert.match(game,/if \(hunt\.pull\?\.w !== w\) continue;/);
 assert.match(game,/ropeTrail\(\)\?\.clear\(\); \(hunt\.ropeRings \?\?= \[\]\)\.push\(ropeArt\.ring/);
 assert.ok(html.indexOf('assets/hunt/ropes.js')<html.indexOf('hunt-rope-art.js')&&html.indexOf('hunt-rope-art.js')<html.indexOf('game.js?v='));
 assert.match(game,/hard: \['#52ff9c'/);assert.match(game,/clone: \['#ffee00'/);
});
