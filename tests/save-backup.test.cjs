const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm');
function setup(store=new Map()){
 const storage={getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)};
 const c=vm.createContext({window:{localStorage:storage}});
 vm.runInContext(fs.readFileSync('web/save-backup.js','utf8'),c);
 return {B:c.window.SaveBackup,store,storage};
}
const raw=(n=2)=>JSON.stringify({save:{version:2,bits:1234,titles:['m0'],digimon:[{uid:1,speciesId:'아구몬'},{uid:2,isEgg:true}].slice(0,n)},view:{layout:[]}});

test('기록 백업: 저장 기록과 소리 설정을 함께 담고, 다른 브라우저에 그대로 옮긴다',()=>{
 const a=setup();a.storage.setItem('champion-web-v2',raw());a.storage.setItem('champion-sound-v1','{"footsteps":false}');a.storage.setItem('other','x');
 const snap=a.B.snapshot();
 assert.equal(snap.format,'digimonchamp-backup');assert.deepEqual(Object.keys(snap.data),['champion-web-v2','champion-sound-v1']);
 const r=a.B.parse(JSON.stringify(snap));
 assert.equal(r.ok,true);assert.deepEqual({...r.summary,exportedAt:''},{exportedAt:'',digimon:1,eggs:1,bits:1234,titles:1});
 const b=setup();b.storage.setItem('champion-web-v2','old');b.storage.setItem('champion-sound-v1','old');
 b.B.apply(r.backup);
 assert.equal(b.storage.getItem('champion-web-v2'),raw());assert.equal(b.storage.getItem('champion-sound-v1'),'{"footsteps":false}');
 // 소리 설정이 없는 백업이면 받는 쪽 설정을 지운다(기본값)
 const c=setup();c.storage.setItem('champion-sound-v1','old');c.B.apply({...r.backup,data:{'champion-web-v2':raw()}});assert.equal(c.storage.getItem('champion-sound-v1'),null);
});

test('기록 백업: 기록이 없으면 저장하지 않고, 다른 파일·깨진 기록은 거절한다',()=>{
 const {B}=setup();
 assert.equal(B.snapshot(),null);
 assert.equal(B.parse('not json').ok,false);
 assert.equal(B.parse(JSON.stringify({format:'x',data:{}})).ok,false);
 assert.equal(B.parse(JSON.stringify({format:B.FORMAT,data:{'champion-web-v2':'{broken'}})).ok,false);
 assert.equal(B.parse(JSON.stringify({format:B.FORMAT,data:{'champion-web-v2':JSON.stringify({save:{version:1,digimon:[]},view:{}})}})).ok,false);
 assert.match(B.describe({exportedAt:'2026-11-30T15:00:00',digimon:3,eggs:0,bits:5000,titles:2}),/디지몬 3마리, 5,000 ฿, 타이틀 2개 \(2026-11-30 15:00 저장\)/);
});

test('한 기기의 계정 두 개와 로그아웃 상태는 서로의 기록을 백업하거나 덮어쓰지 않는다',()=>{
 const first=setup(),{store}=first;
 store.set('champion-web-v2',raw(1));
 const login=uid=>{
  store.set('champion-account-v1',JSON.stringify({uid,verified:true}));
  return setup(store).B;
 };
 const a=login('a');
 assert.ok(a.bindAccount('a',()=>true));
 assert.equal(a.snapshot().data['champion-web-v2'],raw(1));
 store.delete('champion-account-v1');
 const guest=setup(store).B;
 assert.equal(guest.snapshot(),null);
 assert.equal(guest.bindAccount('b'),false);
 const b=login('b');
 assert.ok(b.bindAccount('b'));
 assert.equal(b.snapshot(),null);
 b.apply({data:{'champion-web-v2':raw(2)}});
 assert.equal(b.snapshot().data['champion-web-v2'],raw(2));
 assert.equal(a.snapshot().data['champion-web-v2'],raw(1));
 assert.equal(login('a').snapshot().data['champion-web-v2'],raw(1));
 assert.equal(login('b').snapshot().data['champion-web-v2'],raw(2));
 assert.equal(guest.snapshot(),null);
});

test('소유자가 불분명한 기존 기록을 거절한 계정은 빈 칸으로 시작하고 원래 기록을 보존한다',()=>{
 const store=new Map([['champion-web-v2',raw(1)]]);
 const login=uid=>{
  store.set('champion-account-v1',JSON.stringify({uid,verified:true}));
  return setup(store).B;
 };
 assert.equal(login('b').bindAccount('b',()=>false),false);
 const b=login('b');
 assert.ok(b.bindAccount('b'));
 assert.equal(b.snapshot(),null);
 b.apply({data:{'champion-web-v2':raw(2)}});
 const a=login('a');
 assert.ok(a.bindAccount('a',()=>true));
 assert.equal(a.snapshot().data['champion-web-v2'],raw(1));
 assert.equal(login('b').snapshot().data['champion-web-v2'],raw(2));
});

test('자동 백업 간격과 최근 세 건, 손상 기록과 용량 초과 보호',()=>{
 const {B,storage}=setup();
 storage.setItem(B.slot,raw());
 assert.equal(B.checkpoint(false,1000),true);
 assert.equal(B.checkpoint(false,600999),undefined);
 for(const n of [601000,1201000,1801000]) assert.equal(B.checkpoint(false,n),true);
 assert.deepEqual(Array.from(B.recent(),r=>Date.parse(r.summary.exportedAt)),[1801000,1201000,601000]);
 storage.setItem(B.slot,'bad');
 assert.equal(B.checkpoint(true),false);
 storage.setItem(B.slot,raw());
 storage.setItem=()=>{throw Error('quota')};
 assert.equal(B.checkpoint(true),false);
 assert.equal(B.recent().length,3);
});
