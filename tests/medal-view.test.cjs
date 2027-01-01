const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function setup(){const c=vm.createContext({window:{}});for(const f of ['core.js','assets/title-text.js','assets/prize-layout.js','day-result-view.js','medal-view.js'])vm.runInContext(fs.readFileSync('web/'+f,'utf8'),c);
 const C=c.ChampCore,save=C.freshSave(0);return {C,save,w:c.window,html:n=>c.window.medalViewHtml(C,save,n,String)};}
test('원작 배치표: 11줄 엇갈린 칸에 메달 61개가 한 번씩',()=>{
 const s=setup(),cells=s.w.medalCells(s.C,s.save);
 assert.equal(s.w.PRIZE_ROWS.length,11);assert.deepEqual([...cells].map(c=>c.n).sort((a,b)=>a-b),Array.from({length:61},(_,i)=>i+1));
 assert.deepEqual([cells[0].x,cells[0].y,cells[6].x,cells[6].y],[32,0,48,32]);
 for(const c of cells){assert.equal(c.t.id,`m${c.n-1}`);assert.ok(fs.existsSync('web/'+s.w.titleMedalSrc(c.t)));}
});
test('딴 메달만 밝고, 열리지 않은 타이틀 이름은 숨긴다',()=>{
 const s=setup();assert.match(s.html(null),/아직 타이틀을/);assert.match(s.html(null),/0\/61/);
 const before=JSON.stringify(s.save),big=s.C.TITLES.find(t=>t.grade===4),low=s.C.TITLES.filter(t=>t.grade===0),n=t=>+t.id.slice(1)+1;
 s.save.titles=[low[0].id];
 assert.equal((s.html(null).match(/class="won/g)||[]).length,1);assert.match(s.html(null),/보고싶은 타이틀을/);
 const won=s.html(n(low[0]));assert.ok(won.includes(`mv-name">${low[0].name}`));assert.match(won,/<em>/);assert.match(won,/class="won active"/);
 assert.match(s.html(n(low[1])),/아직 획득하지/);assert.ok(s.html(n(low[1])).includes(low[1].name));
 const hid=s.html(n(big));assert.match(hid,/mv-name">\?\?\?/);assert.ok(!hid.includes(big.name));assert.doesNotMatch(hid,/★/);
 s.save.titles=[];assert.equal(JSON.stringify(s.save),before);
});
