const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
// 프리 배틀 상대 판 (원작 schedule_obj_main·team_list_plate_scene, arm9 0x02088380 — 형규 지정 2026-12-25)
test('판 그림 5색·별 5색·숫자 10개가 원본 크기로 있다',()=>{
 const size=f=>{const b=fs.readFileSync(`web/assets/ui/battle-plate/${f}.png`);return [b.readUInt32BE(16),b.readUInt32BE(20)];};
 for(let i=1;i<=5;i++){assert.deepEqual(size(`plate_${i}`),[200,48]);assert.deepEqual(size(`star_${i}`),[8,8]);}
 for(let d=0;d<10;d++)assert.deepEqual(size(`digit_${d}`),[16,16]);
 assert.deepEqual(size('rank'),[32,16]);assert.deepEqual(size('bit'),[24,16]);assert.deepEqual(size('coin'),[16,16]);
});
test('별은 둘씩 같은 색, 지그재그 자리, 돈은 앞 0 없이 다섯 자리 칸에 오른쪽 맞춤',()=>{
 const ctx={};vm.createContext(ctx);ctx.window=ctx;vm.runInContext(fs.readFileSync('web/battle-entry.js','utf8'),ctx);
 const html=ctx.battlePlateHtml(3,5,1640);
 assert.match(html,/plate_3\.png/);
 const stars=[...html.matchAll(/star_(\d)\.png[^>]*left:([\d.]+)%;top:([\d.]+)%/g)].map(m=>[+m[1],+m[2],+m[3]]);
 assert.deepEqual(stars.map(s=>s[0]),[1,1,2,2,3]);
 assert.ok(Math.abs(stars[0][1]-(99-46)/2)<1e-3&&Math.abs(stars[0][2]-(25/48*100))<1e-3); // 1번째 별 (−46, 1)
 assert.ok(Math.abs(stars[1][2]-(30/48*100))<1e-3); // 2번째 별 y 6
 const digits=[...html.matchAll(/digit_(\d)\.png[^>]*left:([\d.]+)%/g)].map(m=>[m[1],+m[2]]);
 assert.deepEqual(digits.map(d=>d[0]),['1','6','4','0']);
 assert.ok(Math.abs(digits[0][1]-(99+28)/2)<1e-3); // 네 자리면 두 번째 칸(x 28)부터
});
test('타이틀 상금처럼 여섯 자리면 한 칸 왼쪽으로 늘리고 동전도 옮긴다',()=>{
 const ctx={};vm.createContext(ctx);ctx.window=ctx;vm.runInContext(fs.readFileSync('web/battle-entry.js','utf8'),ctx);
 const html=ctx.battlePlateHtml(5,10,880000);
 const digits=[...html.matchAll(/digit_(\d)\.png[^>]*left:([\d.]+)%/g)].map(m=>[m[1],+m[2]]);
 assert.deepEqual(digits.map(d=>d[0]),['8','8','0','0','0','0']);
 assert.ok(Math.abs(digits[0][1]-(99+10)/2)<1e-3);
 assert.match(html,new RegExp(`coin\\.png[^>]*left:${((99-1)/2).toFixed(3)}%`));
});
test('타이틀 매치 목록도 같은 판을 쓴다',()=>{
 const src=fs.readFileSync('web/battle-entry.js','utf8');
 assert.match(src,/class="entry-title-plates"/);
 assert.match(src,/entry-title-item"><button type="button" class="entry-plate"/);
 assert.doesNotMatch(src,/entry-title-row/);
});
