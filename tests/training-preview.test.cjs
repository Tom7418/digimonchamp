const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function setup(){
 const window={},node={},messages=[];
 const ctx=vm.createContext({window,toast:x=>messages.push(x),$:()=>node,esc:s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;'),showModal:(title,html)=>messages.push({title,html})});
 vm.runInContext(fs.readFileSync('web/core.js','utf8'),ctx);
 vm.runInContext(`const C=ChampCore;const save=C.freshSave(0);save.clock=10*1440+8*60;
 const current=()=>save.digimon[0];
 const L={types:{gym:{core:'체육관',name:'체육관'},volcano:{core:'화산',name:'화산'},spa:{core:'온천',name:'온천'},zoo:{core:'동물원',name:'동물원'}}};
 const view={selected:0,team:[{cageId:'gym'}],layout:[{id:'gym',kind:'gym'},{id:'volcano',kind:'volcano'},{id:'spa',kind:'spa'},{id:'zoo',kind:'zoo'}]};`,ctx);
 const source=fs.readFileSync('web/game.js','utf8'),a=source.indexOf('  function trainingMenu('),b=source.indexOf('  function shopMenu(',a);
 assert.ok(a>0&&b>a);vm.runInContext(source.slice(a,b)+';globalThis.openTraining=trainingMenu',ctx);
 return {ctx,node,messages};
}
test('선택 디지몬의 시설부터 안내를 열고 다른 시설로 바꿔도 게임 저장은 변경되지 않는다',()=>{
 const s=setup(),before=vm.runInContext('JSON.stringify({save,view})',s.ctx);s.ctx.openTraining();
 assert.match(s.messages[0].html,/<option value="gym" selected>/);assert.match(s.messages[0].html,/원본 시설 결과표/);assert.match(s.messages[0].html,/발생 비율/);assert.match(s.messages[0].html,/class="cfx-summary">주로 /);
 assert.match(s.messages[0].html,/훈련 1회당 부가 효과/);assert.match(s.messages[0].html,/cfx-chip down"><b>현재 HP<\/b> -250 ~ -152/);
 assert.match(s.messages[0].html,/cfx-chip down"><b>부상 위험도<\/b> \+/); // 오르면 나쁜 값은 빨강
 assert.match(s.messages[0].html,/여름/);s.node.onchange({target:{value:'volcano'}});
 assert.match(s.messages[1].html,/<option value="volcano" selected>/);assert.match(s.messages[1].html,/용 수치/);
 assert.equal(vm.runInContext('JSON.stringify({save,view})',s.ctx),before);
});
test('설치 시설이 없으면 빈 표를 열지 않으며 훈련 안내 버튼이 실제 화면에 연결된다',()=>{
 const s=setup();vm.runInContext('view.layout=[]',s.ctx);s.ctx.openTraining();assert.equal(s.messages[0],'설치된 케이지가 없습니다.');
 assert.match(fs.readFileSync('web/index.html','utf8'),/id="training-info"/);
 assert.match(fs.readFileSync('web/game.js','utf8'),/training-info.*onclick=.*trainingMenu/);
});

test('솔직 개체의 훈련 안내는 실제1.15배 범위를 보여 주며 조회로 능력치를 바꾸지 않는다',()=>{
 const s=setup();vm.runInContext("save.digimon[0].personality='솔직'",s.ctx);const before=vm.runInContext('JSON.stringify(save)',s.ctx);s.ctx.openTraining();assert.match(s.messages[0].html,/솔직: 증가량1.15배/);assert.equal(vm.runInContext('JSON.stringify(save)',s.ctx),before);
});

test('휴식 시설의 간격(원본 사육 틱 × 게임 2분)과 적용량을 보여 주고 동물원의 자동 돌봄도 안내한다',()=>{
 const s=setup();
 vm.runInContext('save.cageLevels={온천:2}',s.ctx);
 s.ctx.openTraining('spa');
 const spa=s.messages[0].html;
 assert.match(spa,/케이지 상시 효과/);
 assert.match(spa,/<b>현재 HP<\/b><span>게임 4분마다<\/span><span class="cfx-chip up">\+60/);
 assert.match(spa,/<b>스트레스<\/b><span>게임 6분마다<\/span><span class="cfx-chip up">-1/); // 스트레스 감소는 좋은 쪽(초록)
 assert.match(spa,/<b>유대<\/b><span>게임 4시간마다<\/span><span class="cfx-chip up">\+1/);
 assert.doesNotMatch(spa,/발생 비율|자동 돌봄/);
 s.node.onchange({target:{value:'zoo'}});
 assert.match(s.messages[1].html,/<b>스트레스<\/b><span>게임 8시간마다<\/span><span class="cfx-chip down">\+1/);assert.match(s.messages[1].html,/대신 <b class="down">스트레스 상승/);
 assert.match(s.messages[1].html,/<h4>자동 돌봄<\/h4><p class="cfx-text">포만감이 절반 아래로 내려간 디지몬이 있으면 가진 고기를 바닥에 놓아/);
});
