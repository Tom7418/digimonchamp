const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
// 케이지 편집 중 배틀·사냥(형규 제보 2026-12-05): 편집 중에는 육성 시간과 진화 연출이 멈춰 있어,
// 편집을 켠 채 배틀을 하면 배틀 뒤 시간이 흐르지 않고 배틀로 생긴 진화 연출이 끝나지 않아 클릭이 먹히지 않았다.
function editor(blocked=false){
 const noop=()=>{},window={},nodes={},el=()=>({classList:{toggle:noop},querySelector:k=>nodes[k]??=el(),querySelectorAll:()=>[],textContent:'',disabled:false,onclick:null,scrollIntoView:noop,after:noop,addEventListener:noop});
 const ctx=vm.createContext({window,Math,document:{createElement:el},Image:function(){},performance:{now:()=>0}});
 for(const f of ['cage-layout.js','cage-editor.js'])vm.runInContext(fs.readFileSync('web/'+f,'utf8'),ctx);
 const view={layoutVersion:6,layout:[{id:'b',kind:'free',q:1,r:1,rotation:0}],team:[],foods:[],poops:[]};
 const canvas={style:{},closest:()=>({after:noop}),addEventListener:noop,setPointerCapture:noop,getBoundingClientRect:()=>({left:0,top:0,width:960,height:560})};
 return {board:window.createCageEditor(canvas,()=>view,noop,noop,()=>blocked),nodes};
}
test('케이지 편집기 close(): 켜져 있으면 끄고 단추 글자를 되돌린다, 꺼져 있으면 그대로',()=>{
 const {board,nodes}=editor();
 board.open();assert.equal(board.editing,true);assert.equal(nodes['#edit-cages'].textContent,'✓ 편집 완료');
 board.close();assert.equal(board.editing,false);assert.equal(nodes['#edit-cages'].textContent,'케이지 편집');
 board.close();assert.equal(board.editing,false);
});
test('배틀·사냥을 시작하면 케이지 편집을 끝내고, 진화 연출이 기다리면 편집을 끝낸다',()=>{
 const src=fs.readFileSync('web/game.js','utf8');
 const battle=src.slice(src.indexOf('  function startBattle('),src.indexOf('    battle = { names:'));
 assert.match(battle,/if \(typeof board !== 'undefined'\) board\.close\?\.\(\);\s*$/,'startBattle: battle을 만들기 직전에 편집 종료');
 const hunt=src.slice(src.indexOf('  function startHunt('),src.indexOf('    hunt = { field'));
 assert.ok(hunt.includes('board.close?.()'),'startHunt: 사냥을 만들기 전에 편집 종료');
 // 참가비·지형 같은 확인에서 돌아가면 편집은 그대로다(확인을 다 통과한 뒤에 끝낸다)
 assert.ok(battle.lastIndexOf('return toast')<battle.indexOf('board.close?.()'));
 assert.ok(hunt.lastIndexOf('return false')<hunt.indexOf('board.close?.()'));
 assert.match(src,/if\(window\.evolutionScene\?\.busy&&board\.editing&&!battle&&!\$\('#modal'\)\.open\)board\.close\?\.\(\);/);
});
