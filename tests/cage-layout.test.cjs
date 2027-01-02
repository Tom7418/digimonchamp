const {test}=require('node:test');const assert=require('node:assert/strict');global.window={};require('../web/cage-layout.js');const L=window.CageLayout;
const cage=(id,kind,q,r,rotation=0)=>({id,kind,q,r,rotation});
test('설치 시 겹침과 경계 이탈을 거부한다',()=>{const a=cage('a','clinic',0,0);assert.ok(L.valid([],a));assert.equal(L.valid([a],cage('b','cm04',0,0)),false);assert.equal(L.valid([],cage('b','cm02',5,0)),false);});
test('자기 칸을 제외하고 이동과 회전을 판정한다',()=>{const a=cage('a','cm04',0,2);assert.ok(L.valid([a],{...a,q:1}));for(let rotation=0;rotation<6;rotation++){const cells=L.cells({...a,rotation});assert.equal(new Set(cells.map(x=>x.join(','))).size,3);}});
test('정원을 넘겨도 들어가고, 넘긴 케이지의 디지몬을 알려 준다',()=>{const a=cage('a','gym',1,1),p={uid:3,cage:'free'},s={layout:[a],team:[{uid:1,cageId:'a'},{uid:2,cageId:'a'},p]};assert.deepEqual(L.crowded(s),[]);assert.ok(L.assign(s,p,'a'));assert.equal(p.cage,'gym');assert.ok(L.over(s,'a'));assert.deepEqual(L.crowded(s),[1,2,3]);});
test('저장된 겹침과 유효하지 않은 시설을 복원하지 않는다',()=>{const a=cage('a','clinic',0,0);assert.deepEqual(L.restore([a,cage('b','cm04',0,0),cage('c','missing',2,2),null]),[a]);});
test('배치 데이터의 JSON 저장 후 좌표와 회전이 유지된다',()=>{const a=cage('a','cm02',2,2,2);assert.deepEqual(L.restore(JSON.parse(JSON.stringify([a]))),[a]);});
test('양호실은 회전해도 한 칸만 점유한다',()=>{for(let rotation=0;rotation<6;rotation++)assert.deepEqual(L.cells(cage('a','clinic',2,3,rotation)),[[2,3]]);});
test('공터와 미니 시설은 원작 한 칸으로 복원한다',()=>{for(const k of ['cm01','gym','cm32','cm35','cm37','cm39','clinic','cm40'])assert.deepEqual(L.types[k].cells,[[0,0]]);assert.equal(L.types.cm02.cells.length,3);});
test('예전 임시 시설 이름은 원작 시설로 바뀐다',()=>{assert.equal(L.rename('grave'),'cm14');assert.equal(L.rename('gym'),'gym');for(const k of Object.values(L.aliases))assert.ok(L.types[k]);});
test('모양 변경 마이그레이션은 시설을 잃지 않는다',()=>{const old=[cage('a','cm04',5,4),cage('b','clinic',1,1),cage('c','cm02',1,1)];const result=L.migrate(old);assert.equal(result.placed.length+result.stored.length,old.length);result.placed.forEach(c=>assert.ok(L.valid(result.placed,c)));});

test('사용자 확인 크기: 기본 케이지 4칸, 운동장 3칸 (미니 운동장은 뺐다)',()=>{assert.equal(L.types.free.cells.length,4);assert.equal(L.types.cm02.cells.length,3);assert.equal(L.types.field,undefined);});
test('미니 운동장 정리: 운동장이 없으면 그 자리를 운동장으로 바꾸고, 있으면 뺀다. 안의 디지몬은 기본 케이지로',()=>{
 const base=()=>({layout:[{id:'b',kind:'free',q:0,r:0,rotation:0},{id:'f',kind:'field',q:3,r:0,rotation:0}],storedCages:[],team:[{uid:1,cageId:'f',cage:'field',training:{}},{uid:2,cageId:'b',cage:'free'}],foods:[],poops:[{cageId:'f'}]});
 const plain=o=>JSON.parse(JSON.stringify(o));
 const one=base();one.storedCages=[{id:'s',kind:'cm02'}];const r1=plain(L.retireField(one));
 assert.equal(r1.swapped,true);assert.deepEqual(r1.moved,[1]);assert.equal(r1.items.length,0);
 assert.deepEqual(plain(one.layout[1]),{id:'f',kind:'cm02',q:3,r:0,rotation:0});assert.equal(one.storedCages.length,0,'보관한 운동장과 둘이 되지 않는다');
 assert.equal(one.team[0].cageId,'b');assert.equal(one.team[0].cage,'free');assert.equal(one.team[0].training,undefined);
 const two=base();two.layout.push({id:'t',kind:'cm02',q:0,r:2,rotation:0});const r2=plain(L.retireField(two));
 assert.equal(r2.swapped,false);assert.equal(r2.removed,true);assert.equal(r2.items.length,1);assert.deepEqual(two.layout.map(c=>c.id),['b','t']);assert.equal(two.team[0].cageId,'b');
 const kept={layout:[{id:'b',kind:'free',q:0,r:0,rotation:0}],storedCages:[{id:'f',kind:'field'}],team:[]};assert.equal(L.retireField(kept).swapped,false);assert.equal(kept.storedCages.length,0);
 assert.equal(L.retireField(kept),null,'두 번째부터는 할 일이 없다');
});

test('5행 격자는 3/4행 왼쪽1칸, 5행 왼쪽2칸 경계로 판정한다',()=>{for(let r=0;r<5;r++){const left=-Math.floor(r/2);assert.ok(L.valid([],cage('a','clinic',left,r)));assert.ok(L.valid([],cage('a','clinic',left+4+(r%2===0?1:0),r)));assert.equal(L.valid([],cage('a','clinic',left-1,r)),false);assert.equal(L.valid([],cage('a','clinic',left+5+(r%2===0?1:0),r)),false);}});

test('홀수번째 줄은 여섯 칸, 짝수번째 줄은 다섯 칸이다',()=>{for(let r=0;r<5;r++){let n=0;for(let q=-5;q<8;q++)if(L.valid([],cage('x','clinic',q,r)))n++;assert.equal(n,r%2===0?6:5);}});


test('랭크별 열린칸만 설치 가능하며 승급하면 실제 설치 범위가 늘어난다',()=>{
 const old=L.space;try{
  for(const n of [14,16,18,20,22,24,26,28]){L.space=n;assert.equal(L.boardCells().filter(([q,r])=>L.available(q,r)).length,n);}
  L.space=14;const p=L.boardCells()[15];assert.equal(L.valid([],cage('a','clinic',...p)),false);
  L.space=16;assert.equal(L.valid([],cage('a','clinic',...p)),true);
 }finally{L.space=old;}
});
