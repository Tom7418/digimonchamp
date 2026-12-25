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
test('타이틀 목록 칸: 원작 schedule_item 배치 (256×40, 날짜 숫자, 여섯 자리 돈, 동전 −4, 별 x −56 + 4n, 바탕 = 등급)',()=>{
 const ctx={};vm.createContext(ctx);ctx.window=ctx;vm.runInContext(fs.readFileSync('web/battle-entry.js','utf8'),ctx);
 const html=ctx.titlePlateHtml({stars:8,grade:4,day:2,prize:880000});
 assert.match(html,/title_5\.png/);
 const pct=(x,w)=>((128+x)/w*100).toFixed(3);
 const digits=[...html.matchAll(/digit_(\d)\.png[^>]*left:([\d.]+)%/g)].map(m=>[m[1],m[2]]);
 assert.deepEqual(digits.map(d=>d[0]),['2','8','8','0','0','0','0']); // 날짜 2 + 상금 880000
 assert.equal(digits[1][1],pct(10,256));
 assert.match(html,new RegExp(`coin\\.png[^>]*left:${pct(-4,256)}%`));
 const stars=[...html.matchAll(/star_(\d)\.png[^>]*left:([\d.]+)%/g)].map(m=>[+m[1],m[2]]);
 assert.deepEqual(stars.map(s=>s[0]),[1,1,2,2,3,3,4,4]);
 assert.equal(stars[0][1],pct(-52,256));
 for(const f of ['title_1','title_5','check_on','check_off','medal','day'])assert.ok(fs.existsSync(`web/assets/ui/battle-plate/${f}.png`));
});
test('타이틀 매치 목록은 원작 칸 + 체크(딴 타이틀은 메달), 별 그림은 원작 그림',()=>{
 const src=fs.readFileSync('web/battle-entry.js','utf8');
 assert.match(src,/class="entry-title-plate"/);
 assert.match(src,/C\.titleListEntry\(id\)/);
 assert.match(src,/data-title-check="\$\{esc\(id\)\}"/);
 assert.match(src,/medal\.png/);
 const ctx={};vm.createContext(ctx);ctx.window=ctx;vm.runInContext(src,ctx);
 const stars=ctx.difficultyStarsHtml(5);
 assert.match(stars,/rank\.png/);
 assert.deepEqual([...stars.matchAll(/star_(\d)\.png/g)].map(m=>+m[1]),[1,1,2,2,3]);
 assert.doesNotMatch(stars,/★/);
});
