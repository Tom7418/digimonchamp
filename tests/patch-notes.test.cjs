// 패치 내역 (웹판 기능, 형규 지정 2026-12-16): main에 올릴 때마다 web/patch-notes.js 맨 위에 새 버전을 더한다
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const load=()=>{const ctx={window:{}};vm.createContext(ctx);vm.runInContext(fs.readFileSync('web/patch-notes.js','utf8'),ctx);return ctx.window.PATCH_NOTES;};
const parse=v=>v.split('.').map(Number);
const cmp=(a,b)=>{for(let i=0;i<3;i++)if(a[i]!==b[i])return a[i]-b[i];return 0;};
test('패치 내역은 새 버전이 위, 0.x.y 형식, 날짜·항목이 있다',()=>{
  const notes=load();
  assert.ok(Array.isArray(notes)&&notes.length>0);
  const seen=new Set();
  notes.forEach((n,i)=>{
    assert.match(n.version,/^0\.\d+\.\d+$/,'정식 배포 전에는 0.x.y');
    assert.ok(!seen.has(n.version),`버전 중복 ${n.version}`);seen.add(n.version);
    assert.match(n.date,/^\d{4}-\d{2}-\d{2}$/);
    assert.ok(Array.isArray(n.items)&&n.items.length>0&&n.items.every(t=>typeof t==='string'&&t.trim().length>0));
    if(i)assert.ok(cmp(parse(notes[i-1].version),parse(n.version))>0,'위쪽이 더 새 버전');
    if(i)assert.ok(notes[i-1].date>=n.date,'위쪽이 더 늦은 날짜');
  });
});
test('화면에 패치 버튼이 있고 스크립트 버전이 최신 패치 번호와 같다',()=>{
  const html=fs.readFileSync('web/index.html','utf8'),latest=load()[0].version;
  assert.ok(html.includes(`patch-notes.js?v=${latest}"`),'index.html의 patch-notes.js?v=를 최신 버전으로');
  assert.ok((html.match(/data-patch-notes/g)||[]).length>=2,'타이틀·상단 버튼');
  const game=fs.readFileSync('web/game.js','utf8');
  assert.match(game,/function openPatchNotes/);
  assert.match(game,/champion-web-patch-seen/);
});
test('접속 팝업: 닫기·오늘 하루 보지 않기, 새 방문자 포함, 7일 안', () => {
  const html=fs.readFileSync('web/index.html','utf8'),game=fs.readFileSync('web/game.js','utf8');
  for(const id of ['patch-popup','patch-popup-close','patch-popup-snooze','patch-popup-all'])assert.ok(html.includes(`id="${id}"`),id);
  assert.match(game,/PATCH_POPUP_DAYS = 7/);
  assert.match(game,/champion-web-patch-snooze/);
  assert.doesNotMatch(game,/!hadSave\) return false/); // 새 방문자에게도 뜬다
});
test('0.76.0 패치 내역에 수명·우승 보상은 핵심 색으로, 등록 시 이탈은 경고 색으로 표시한다', () => {
  const game = fs.readFileSync('web/game.js', 'utf8');
  const block = game.slice(game.indexOf('  const patchItemHtml ='), game.indexOf('  function showPatchPopup()'));
  const entry = load().find(n => n.version === '0.76.0');
  const html = vm.runInNewContext(block + '\npatchEntryHtml(entry, true)', { entry, esc: String });
  assert.match(html, /class="pn-key">궁극체 수명 80%<\/b>/);
  assert.match(html, /class="pn-key">개체값 하나를 한 등급<\/b>/);
  assert.match(html, /class="pn-warn">등록한 디지몬은 사육장을 떠나며 되돌릴 수 없습니다\.<\/b>/);
  assert.doesNotMatch(html, /\*\*|!!/);
});

test('접속 팝업은 7일 안의 패치를 모두 보여 준다', () => {
  const game=fs.readFileSync('web/game.js','utf8');
  assert.match(game,/function recentPatchNotes/);
  assert.match(game,/age >= 0 && age < PATCH_POPUP_DAYS/);
  assert.match(game,/recent\.map\(\(n, i\) => patchEntryHtml/);
  for(const n of load())if(n.time!==undefined)assert.match(n.time,/^\d{2}:\d{2}$/);
});

