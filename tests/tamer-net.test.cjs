const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {createServer}=require('./firestore-sim.cjs');
const rules=fs.readFileSync('firebase/firestore.rules','utf8'),source=fs.readFileSync('web/tamer-net.js','utf8');
const TEAM='DCT1-abc_-9.0a1z2';
function world(){
 let t=Date.parse('2027-01-02T00:00:00Z');const server=createServer(rules,{now:()=>t});
 const window={crypto:globalThis.crypto};vm.runInNewContext(source,{window,Uint32Array,URL});
 const player=(uid,opt={})=>{const store=new Map(),token='t-'+uid;server.users.set(token,{uid,provider:'google.com',...opt});
  const user={uid,verified:true};
  const net=window.TamerNet.create({config:{apiKey:'k',projectId:'p'},account:()=>({user,token:async()=>token}),fetch:server.fetch,now:()=>t,storage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)}});
  return {net,store,token,uid};};
 return {server,window,player,pass:s=>{t+=s*1000;},commit:(writes,who)=>server.commit(writes.map(w=>({...w,...(w.update&&{update:{...w.update,name:'x/documents/'+w.update.name}}),...(w.delete&&{delete:'x/documents/'+w.delete})})),{uid:who.uid,provider:'google.com'})};
}
const code=async f=>{try{await f;return 'ok';}catch(e){return e.code;}};
async function friends(w,a,b){const A=await a.net.join('태일',TEAM),B=await b.net.join('매튜',TEAM);await a.net.ask(await b.net.home().then(()=>a.net.lookup(B)),'태일');await b.net.accept(A);return [A,B];}

test('코드는 계정마다 하나, 다시 받아도 같고 다른 기기에서도 찾는다',async()=>{
 const w=world(),a=w.player('uid-a');
 assert.equal(await a.net.myCode(),null);assert.equal(await a.net.news(),null);
 const c=await a.net.join('태일');assert.match(c,w.window.TamerNet.CODE);assert.equal(await a.net.join('딴이름'),c);
 const other=w.player('uid-a');assert.equal(await other.net.myCode(),c);
 assert.equal(w.server.data(`tamers/${c}`).name,'태일');
 assert.equal(w.window.TamerNet.normalize(' k7m2-qx9d\n'),'K7M2QX9D');assert.equal(w.window.TamerNet.show('K7M2QX9D'),'K7M2-QX9D');
});
test('상대에게 보이는 것은 이름·팀·시각뿐이고, 계정 번호는 어느 공개 문서에도 없다. 남의 목록·신청·기록은 읽을 수 없다',async()=>{
 const w=world(),a=w.player('uid-a'),b=w.player('uid-b');const [A,B]=await friends(w,a,b);
 const card=await a.net.lookup(B);assert.deepEqual(Object.keys(card).sort(),['at','code','name','team']);
 for(const [k,d] of w.server.docs)if(!k.startsWith('accounts/'))assert.ok(!JSON.stringify(d).includes('uid-'),k);
 const get=(path,who)=>w.server.handle('GET',`https://x/v1/p/documents/${path}`,null,who?.token).status;
 for(const k of ['friends','asks','logs'])assert.deepEqual([get(`${k}/${B}`,b),get(`${k}/${B}`,a),get(`${k}/${B}`)],[200,403,403]);
 assert.deepEqual([get('accounts/uid-b',b),get('accounts/uid-b',a)],[200,403]);assert.deepEqual([get(`tamers/${B}`,a),get(`tamers/${B}`)],[200,403]);
 const anon=w.player('anon',{provider:'anonymous'}),mail=w.player('mail',{provider:'password',verified:false});
 assert.equal(get(`tamers/${B}`,anon),403);assert.equal(get(`tamers/${B}`,mail),403);assert.equal(A.length,8);
});
test('신청 → 수락해야 친구가 되고, 거절·취소·지우기는 양쪽에 반영된다',async()=>{
 const w=world(),a=w.player('a'),b=w.player('b');const A=await a.net.join('태일',TEAM),B=await b.net.join('매튜');
 const T=await a.net.lookup(w.window.TamerNet.show(B));
 assert.equal(await a.net.ask(T,'태일'),'sent');assert.equal((await a.net.home()).friends.length,0);assert.equal((await a.net.home()).sent[0].name,'매튜');
 assert.equal((await b.net.news()).asks[0].name,'태일');
 let h=await b.net.home();assert.equal(h.asks[0].code,A);await b.net.decline(A);assert.equal((await b.net.home()).asks.length,0);
 assert.equal(await code(b.net.accept(A)),'ACCEPT_DENIED');
 w.pass(61);await a.net.ask(T,'태일');await a.net.cancel(B);assert.equal((await b.net.home()).asks.length,0);assert.equal((await a.net.home()).sent.length,0);
 w.pass(61);await a.net.ask(T,'태일');await b.net.accept(A);
 assert.equal((await a.net.home()).friends[0].card.name,'매튜');assert.equal((await b.net.home()).friends[0].card.team,TEAM);assert.equal((await a.net.home()).sent.length,0);
 assert.equal(await code(a.net.ask(T,'태일')),'ALREADY');
 await b.net.remove(A);assert.equal((await a.net.home()).friends.length,0);assert.equal((await b.net.home()).friends.length,0);
});
test('서로 신청하면 바로 친구가 된다. 내 코드·없는 코드·틀린 글자는 알려 준다',async()=>{
 const w=world(),a=w.player('a'),b=w.player('b');const A=await a.net.join('태일'),B=await b.net.join('매튜');
 await a.net.ask(await a.net.lookup(B),'태일');assert.equal(await b.net.ask(await b.net.lookup(A),'매튜'),'friend');assert.equal((await a.net.home()).friends.length,1);
 assert.equal(await code(a.net.lookup(A)),'SELF');assert.equal(await code(a.net.lookup('123')),'BAD_CODE');assert.equal(await code(a.net.lookup('ZZZZZZZZ')),'NO_TAMER');
 assert.match(w.window.TamerNet.message({code:'NO_TAMER'}),/찾을 수 없/);
});
test('친구는 10명까지. 내가 찼거나 상대가 찼으면 더 되지 않는다',async()=>{
 const w=world(),a=w.player('a');const A=await a.net.join('태일');const others=[];
 for(let i=0;i<11;i++){const p=w.player('p'+i);p.code=await p.net.join('친구'+i);others.push(p);await p.net.ask(await p.net.lookup(A),'친구'+i);}
 for(let i=0;i<10;i++)await a.net.accept(others[i].code);
 assert.equal(await code(a.net.accept(others[10].code)),'FULL');
 const z=w.player('z');await z.net.join('열한째');assert.equal(await code(a.net.ask(await a.net.lookup(await z.net.myCode()),'태일')),'FULL');
 // 화면 검사를 건너뛰고 바로 써도 서버가 막는다
 const list=w.server.data(`friends/${A}`).list;assert.equal(list.length,10);
 const r=w.commit([{update:{name:`asks/${A}`},updateMask:{fieldPaths:['from.`'+others[10].code+'`']}},...[[A,others[10].code],[others[10].code,A]].map(([x,y])=>({update:{name:`friends/${x}`},updateMask:{fieldPaths:[]},updateTransforms:[{fieldPath:'list',appendMissingElements:{values:[{stringValue:y}]}}]}))],a);
 assert.equal(r.status,403);
 await a.net.remove(others[0].code);await a.net.accept(others[10].code);assert.equal((await a.net.home()).friends.length,10);
});
test('도전 결과는 두 사람에게 한 판씩 쌓이고, 친구가 새 기록을 소식으로 본다. 친구가 아니면 남길 수 없다',async()=>{
 const w=world(),a=w.player('a'),b=w.player('b'),c=w.player('c');const [A,B]=await friends(w,a,b);await c.net.join('나그네');
 await a.net.record(B,'w');assert.equal(await code(a.net.record(B,'w')),'PERMISSION_DENIED','20초 안에는 한 판');
 w.pass(21);await a.net.record(B,'l');
 let f=(await b.net.home()).friends[0];assert.deepEqual([f.from.w,f.from.l,f.from.d,f.from.last,f.fresh],[1,1,0,'l',true]);
 assert.equal((await b.net.news()).fights[0].code,A);b.net.markSeen();assert.equal((await b.net.news()).fights.length,0);assert.equal((await b.net.home()).friends[0].fresh,false);
 f=(await a.net.home()).friends[0];assert.deepEqual([f.to.w,f.to.l,f.from],[1,1,null]);
 assert.equal(await code(c.net.record(B,'w')),'PERMISSION_DENIED');
 w.pass(30);await a.net.remove(B);assert.equal(await code(b.net.record(A,'w')),'PERMISSION_DENIED');
});
test('규칙을 어기는 쓰기는 모두 막힌다',async()=>{
 const w=world(),a=w.player('a'),b=w.player('b'),x=w.player('x');const [A,B]=await friends(w,a,b);const s=v=>({stringValue:v}),ts=f=>({fieldPath:f,setToServerValue:'REQUEST_TIME'});
 const no=(writes,who,why)=>assert.equal(w.commit(writes,who).status,403,why);
 const card=(c,name,team,extra={})=>({update:{name:`tamers/${c}`,fields:{name:s(name),team:s(team),...extra}},updateTransforms:[ts('at')]});
 w.pass(30);
 no([card(B,'가짜','')],a,'남의 이름');no([card(A,'<b>','')],a,'이름 글자');no([card(A,'열일곱글자가넘는아주아주아주긴이름입니다','')],a,'긴 이름');no([card(A,'태일','그냥 글')],a,'팀 형식');no([card(A,'태일','',{email:s('e')})],a,'다른 칸');
 assert.equal(w.commit([card(A,'태일','')],a).status,200);no([card(A,'태일','')],a,'5초 간격');
 no([{update:{name:'accounts/x',fields:{code:s(A)}}}],x,'남의 코드로 계정 만들기');no([{update:{name:'accounts/a',fields:{code:s('ABCDEFGH')}}}],a,'코드 바꾸기');
 no([{update:{name:'accounts/x',fields:{code:s('ABCDEFGH')}}},card('ABCDEFGH','x','')],x,'문서 일부만 만들기');
 const X=await x.net.join('나쁜이');
 const list=(c,v)=>({update:{name:`friends/${c}`,fields:{list:{arrayValue:{values:v.map(s)}}}}});
 no([list(X,[A])],x,'신청 없이 내 목록에');no([list(A,[B,X])],x,'신청 없이 남의 목록에');no([list(X,[A]),list(A,[B,X])],x,'신청 없이 둘 다');no([list(A,[])],x,'남의 친구 지우기');
 await x.net.ask(await x.net.lookup(A),'나쁜이');no([list(X,[A]),list(A,[B,X])],x,'보낸 쪽이 스스로 수락');
 const asks=(c,who,name)=>({update:{name:`asks/${c}`,fields:{from:{mapValue:{fields:{[who]:{mapValue:{fields:{name:s(name)}}}}}}}},updateMask:{fieldPaths:['from.'+who+'.name']},updateTransforms:[ts('from.'+who+'.at')]});
 no([asks(B,X,'매튜인척')],x,'다른 이름으로 신청');no([asks(B,A,'태일')],x,'남의 이름으로 신청');no([asks(B,A,'태일')],a,'이미 친구');
 const log=(c,side,who,f)=>({update:{name:`logs/${c}`,fields:{[side]:{mapValue:{fields:{[who]:{mapValue:{fields:{last:s('w'),...Object.fromEntries(Object.entries(f).map(([k,v])=>[k,{integerValue:String(v)}]))}}}}}}}},updateMask:{fieldPaths:['last','w','l','d'].map(k=>`${side}.${who}.${k}`)},updateTransforms:[ts(`${side}.${who}.at`)]});
 no([log(B,'from',A,{w:100,l:0,d:0})],a,'한 번에 여러 승');no([log(B,'to',A,{w:1,l:0,d:0})],a,'남이 도전한 기록');no([log(A,'from',B,{w:0,l:1,d:0})],a,'내가 받은 도전을 지어내기');
 for(const k of ['tamers','friends','asks','logs']){no([{delete:`${k}/${B}`}],a,'남의 문서 지우기');no([{delete:`${k}/${A}`}],a,'계정은 두고 일부만 지우기');}
 no([{delete:'accounts/a'}],a,'계정 짝만 지우기');
});
test('계정을 지우면 내 문서가 모두 없어지고 친구 목록에서도 빠진다. 규칙 게시 전에는 준비 중으로 알린다',async()=>{
 const w=world(),a=w.player('a'),b=w.player('b');const [A]=await friends(w,a,b);
 await a.net.wipe();assert.equal([...w.server.docs.keys()].filter(k=>k.includes(A)||k==='accounts/a').length,0);
 assert.equal((await b.net.home()).friends.length,0);assert.equal(a.net.cachedCode,null);assert.notEqual(await a.net.join('새로'),null);
 const old=createServer(rules.slice(0,rules.indexOf('    // ---------- 테이머 코드'))+rules.slice(rules.indexOf('    match /{document=**}')));old.users.set('t',{uid:'q',provider:'google.com'});
 const net=w.window.TamerNet.create({config:{apiKey:'k',projectId:'p'},account:()=>({user:{uid:'q',verified:true},token:async()=>'t'}),fetch:old.fetch,storage:{getItem:()=>null,setItem(){}}});
 assert.equal(await code(net.myCode()),'NOT_READY');await net.wipe();
});
