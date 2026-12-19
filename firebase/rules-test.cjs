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
    const save = {data:'abc',fmt:'gz64',bytes:3,hash:'123456789a',rev:1,
      summary:{bits:1, eggs:1, titles:0, digimon:0},savedAt:serverTimestamp()};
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
    await allow(updateDoc(own(a),update));
    await deny(deleteDoc(own(login('a','password',true,360))));
    await deny(deleteDoc(doc(login('b','google.com',true,360),'saves/b')));
    await allow(deleteDoc(own(a)));
    await allow(deleteDoc(doc(b,'saves/b')));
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
    console.log('Firestore 저장·소유자·최근 인증·접속 집계 검증 통과');
  } finally { await env.cleanup(); }
}
run().catch(err=>{console.error(err);process.exitCode=1;});
