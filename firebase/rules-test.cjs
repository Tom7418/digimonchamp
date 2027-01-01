// Firebase 로컬 에뮬레이터 전용. 운영 프로젝트와 플레이어 문서는 사용하지 않는다.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {initializeTestEnvironment, assertFails: deny, assertSucceeds: allow} = require('@firebase/rules-unit-testing');
const {doc, collection, getDoc, setDoc, updateDoc, deleteDoc, getDocs, getCountFromServer,
  query, where, Timestamp, serverTimestamp, setLogLevel} = require('firebase/firestore');

async function run() {
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8786');
  setLogLevel('silent');
  const env = await initializeTestEnvironment({
    projectId: 'demo-champ-security',
    firestore: {rules: fs.readFileSync(path.join(__dirname, 'firestore.rules'), 'utf8')},
  });
  try {
    const login = (uid, provider, verified = true, age = 0) => env.authenticatedContext(uid, {
      email_verified: verified, auth_time: Math.floor(Date.now()/1000) - age,
      firebase: {sign_in_provider: provider},
    }).firestore();
    const a = login('a','password'), b = login('b','google.com'), anon = login('online','anonymous');
    const guest = env.unauthenticatedContext().firestore();
    const own = db => doc(db,'saves/a');
    const guard = {clock:480, medals:[], champion:false, qualified:0, team:'1:200,10,10,10,10,10,0'};
    const save = {guard, data:'abc',fmt:'g1',bytes:3,hash:'123456789a',rev:1,
      summary:{bits:1, eggs:0, titles:0, digimon:1},savedAt:serverTimestamp()};
    const update = {rev:2,savedAt:serverTimestamp()};
    const before = Timestamp.fromMillis(Date.now()-120000);
    await allow(setDoc(own(a),save));
    await allow(getDoc(own(a)));
    await allow(setDoc(doc(b,'saves/b'),save));
    await deny(getDocs(collection(a,'saves')));
    await deny(updateDoc(own(a),update));
    await env.withSecurityRulesDisabled(async ctx => {
      await updateDoc(own(ctx.firestore()),{savedAt:before});
    });
    for (const db of [guest, anon, login('a','anonymous'), login('a','password',false), b]) {
      await deny(getDoc(own(db)));
      await deny(updateDoc(own(db),update));
      await deny(deleteDoc(own(db)));
    }
    await deny(setDoc(doc(b,'saves/someone'),save));
    await deny(setDoc(doc(a,'saves/a/extra/doc'),save));
    for (const bad of [{rev:5},{extra:true},{bytes:8},{summary:{}},{hash:'X'},{data:''},
        {summary:{...save.summary,bits:-1}},{summary:{...save.summary,titles:'1'}},{savedAt:before}]) {
      await deny(updateDoc(own(a),{...update,...bad}));
    }
    const attempt = (g={},s={}) => updateDoc(own(a),{...update,guard:{...guard,...g},summary:{...save.summary,...s}});
    for (const [g,s] of [
      [{team:'1:561,10,10,10,10,10,0'}], [{team:'2:820,41,35,35,35,35,0'}],
      [{team:'6:8120,405,405,405,405,405,101'}], [{team:'7:1,1,1,1,1,1,0'}],
      [{team:'0:0,0,0,0,0,0,1'}], [{team:''}], [{clock:100000000}],
      [{medals:['m1','m1']},{titles:2}], [{medals:['m61']},{titles:1}],
      [{medals:['m0']}], [{champion:true}], [{qualified:1}], [{},{bits:999999999}],
      [{medals:Array.from({length:20},(_,i)=>'m'+i)},{titles:20}],
    ]) await deny(attempt(g,s));
    await deny(updateDoc(own(a),{...update,fmt:'gz64'}));
    await allow(attempt({medals:['m0'], team:'0:0,0,0,0,0,0,0;6:8120,383,405,405,383,383,100'}, {titles:1,eggs:1,bits:880500}));
    await deny(deleteDoc(own(login('a','password',true,360))));
    await deny(deleteDoc(doc(login('b','google.com',true,360),'saves/b')));
    await allow(deleteDoc(own(a)));
    await allow(deleteDoc(doc(b,'saves/b')));
    // 실제 웹 저장 모듈의 REST 필드를 에뮬레이터에서 검사한다. 네트워크는 로컬 SDK에만 연결한다.
    const vm = require('node:vm');
    const script = file => fs.readFileSync(path.join(__dirname,'../web',file),'utf8');
    const core = vm.runInNewContext(script('core.js')+';ChampCore');
    const window = {ChampCore:core, Blob, Response, CompressionStream, DecompressionStream, btoa, atob};
    vm.runInNewContext(script('cloud-save.js'),{window});
    const decode = v => {
      if (v.mapValue) return Object.fromEntries(Object.entries(v.mapValue.fields).map(([k,x])=>[k,decode(x)]));
      if (v.arrayValue) return v.arrayValue.values.map(decode);
      if (v.integerValue !== undefined) return Number(v.integerValue);
      return v.stringValue ?? v.booleanValue;
    };
    const legacy = doc(login('legacy','password'),'saves/legacy');
    const {guard:unused,...old} = save;
    await deny(setDoc(legacy,{...old,fmt:'gz64'}));
    await env.withSecurityRulesDisabled(async ctx => {
      await setDoc(doc(ctx.firestore(),'saves/legacy'),{...old,fmt:'gz64',savedAt:before});
    });
    await allow(setDoc(legacy,{...save,...update}));
    await deny(setDoc(legacy,{...old,fmt:'gz64',rev:3}));
    const full = doc(login('roundtrip','google.com'),'saves/roundtrip');
    await deny(setDoc(full,{...save,summary:{...save.summary,bits:999999999}}));
    const fetch = async (url,init) => {
      assert.ok(url.endsWith('/documents:commit'));
      const write=JSON.parse(init.body).writes[0];
      assert.equal(write.update.name,'projects/demo-champ-security/databases/(default)/documents/saves/roundtrip');
      const payload=decode({mapValue:write.update});
      await allow(setDoc(full,{...payload,savedAt:serverTimestamp()}));
      return {ok:true,json:async()=>({writeResults:[{updateTime:before.toDate().toISOString()}]})};
    };
    const storage={getItem:()=>JSON.stringify({uid:'roundtrip',provider:'google.com',idToken:'local-only',exp:Date.now()+3600000}),setItem:()=>{}};
    const client=window.CloudSave.create({config:{apiKey:'demo',projectId:'demo-champ-security'},storage,fetch});
    const progress=core.freshSave(42);
    progress.digimon.push(...Object.keys(core.SPECIES).map((id,i)=>{
      const d=core.newDigimon(i+2,id,()=>0.99);
      for (const key of core.STAT_KEYS) {
        d.potential[key]=1;
        d.stats[key]=core.digimonBounds(d,id,key).max;
      }
      return d;
    }));
    progress.titles=core.TITLES.map(t=>t.id);
    progress.clock=167040; progress.qualifiedYear=1; progress.champion=true;
    assert.ok((await client.push({'champion-web-v2':JSON.stringify({save:progress,view:{}})})).ok);
    assert.equal((await getDoc(full)).data().summary.titles,61);
    const presence = db => doc(db,'presence/online');
    await allow(setDoc(presence(anon),{at:serverTimestamp()}));
    await deny(setDoc(presence(anon),{at:serverTimestamp()}));
    await deny(setDoc(doc(a,'presence/a'),{at:serverTimestamp()}));
    await deny(getDoc(presence(anon)));
    await deny(getDocs(collection(anon,'presence')));
    const active = db => query(collection(db,'presence'),where('at','>',Timestamp.fromMillis(Date.now()-61*60000)));
    await deny(getCountFromServer(active(guest)));
    await deny(getCountFromServer(active(a)));
    const count = await allow(getCountFromServer(active(anon)));
    assert.equal(count.data().count,1);
    // 테이머 코드·친구 (0.77.1): 실제 통신 모듈 tamer-net.js를 에뮬레이터 REST에 연결한다. 자세한 거부 사례는 tests/tamer-net.test.cjs
    const friendWindow = {crypto: globalThis.crypto};
    vm.runInNewContext(script('tamer-net.js'), {window: friendWindow, Uint32Array});
    const jwt = (uid) => [{alg:'none'}, {sub:uid,user_id:uid,iss:'https://securetoken.google.com/demo-champ-security',aud:'demo-champ-security',iat:0,exp:4102444800,auth_time:0,
      firebase:{sign_in_provider:'google.com',identities:{}}}].map(x=>Buffer.from(JSON.stringify(x)).toString('base64url')).join('.') + '.';
    const tamer = (uid) => { const store = new Map(); return friendWindow.TamerNet.create({config:{apiKey:'k',projectId:'demo-champ-security'}, account:()=>({user:{uid,verified:true},token:async()=>jwt(uid)}),
      storage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)}, fetch:(u,i)=>fetch(u.replace('https://firestore.googleapis.com','http://127.0.0.1:8786'),i)}); };
    const ta = tamer('fa'), tb = tamer('fb'), tc = tamer('fc');
    const ca = await ta.join('태일'), cb = await tb.join('매튜'); await tc.join('한솔');
    await assert.rejects(tb.accept(ca), /ACCEPT_DENIED/);
    await ta.ask(await ta.lookup(cb), '태일'); await tb.accept(ca);
    assert.equal((await ta.home()).friends[0].card.name, '매튜');
    await ta.record(cb, 'w'); assert.equal((await tb.home()).friends[0].from.w, 1);
    await assert.rejects(tc.record(cb, 'w')); await assert.rejects(ta.record(cb, 'w'));
    await ta.remove(cb); assert.equal((await tb.home()).friends.length, 0);
    await ta.wipe(); assert.equal(await tamer('fa').myCode(), null);
    console.log('Firestore 저장·소유자·최근 인증·접속 집계·친구 검증 통과');
  } finally { await env.cleanup(); }
}
run().catch(err=>{console.error(err);process.exitCode=1;});
