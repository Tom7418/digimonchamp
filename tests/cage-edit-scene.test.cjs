const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
// 케이지 편집 중 배틀·사냥(형규 제보 2026-12-05): 편집 중에는 육성 시간과 진화 연출이 멈춰 있어,
// 편집을 켠 채 배틀을 하면 배틀 뒤 시간이 흐르지 않고 배틀로 생긴 진화 연출이 끝나지 않아 클릭이 먹히지 않았다.
function editor(blocked=false){
 const noop=()=>{},window={},nodes={},el=()=>({classList:{toggle:noop},querySelector:k=>nodes[k]??=el(),querySelectorAll:()=>[],textContent:'',disabled:false,onclick:null,scrollIntoView:noop,after:noop,addEventListener:noop});
 const bodyClasses=new Set(),body={classList:{toggle:(c,on)=>on?bodyClasses.add(c):bodyClasses.delete(c)}};
 const ctx=vm.createContext({window,Math,document:{createElement:el,body},Image:function(){},performance:{now:()=>0}});
 for(const f of ['cage-layout.js','cage-editor.js'])vm.runInContext(fs.readFileSync('web/'+f,'utf8'),ctx);
 const view={layoutVersion:6,layout:[{id:'b',kind:'free',q:1,r:1,rotation:0}],team:[],foods:[],poops:[]};
 const canvas={style:{},closest:()=>({after:noop}),addEventListener:noop,setPointerCapture:noop,getBoundingClientRect:()=>({left:0,top:0,width:960,height:560})};
 return {view,layout:window.CageLayout,board:window.createCageEditor(canvas,()=>view,noop,noop,()=>blocked),nodes,bodyClasses};
}
test('사육장 갱신은 바뀌지 않은 케이지 단추의 글자 노드를 다시 만들지 않는다',()=>{
 const {board,nodes}=editor();
 let writes=0;
 for(const key of ['#edit-cages','#unlock-cell']){
  const el=nodes[key];let value=el.textContent;
  Object.defineProperty(el,'textContent',{get:()=>value,set:next=>{value=next;writes++;}});
 }
 board.refresh();board.refresh();assert.equal(writes,0);
 board.open();assert.equal(nodes['#edit-cages'].textContent,'✓ 편집 완료');assert.equal(writes,1);
});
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
test('케이지 편집은 따로 된 화면: 켜면 body에 cage-editing, 끄면 뗀다. 바뀔 때만 게임 쪽에 한 번 알린다',()=>{
 const {board,nodes,bodyClasses}=editor(),calls=[];board.onEditChange=e=>calls.push(e);
 board.open();assert.ok(bodyClasses.has('cage-editing'));
 board.open();
 nodes['#edit-cages'].onclick();assert.ok(!bodyClasses.has('cage-editing'));assert.equal(board.editing,false);
 nodes['#edit-cages'].onclick();assert.ok(bodyClasses.has('cage-editing'));
 board.close();assert.ok(!bodyClasses.has('cage-editing'));
 assert.deepEqual(calls,[true,false,true,false]);
});
test('편집 화면에서는 메뉴·아이템·오른쪽 창·다음 날·일시 정지를 감추고 제목을 바꾸며, 메뉴 명령은 무시한다',()=>{
 const css=fs.readFileSync('web/championship.css','utf8'),src=fs.readFileSync('web/game.js','utf8');
 assert.match(css,/\.cage-editing aside,\.cage-editing \.canvas-wrap>\.tray,\.cage-editing \.dock \.actions,\.cage-editing #next-day,\.cage-editing #pause\{display:none!important\}/);
 assert.match(src,/cageEditing \? '케이지 편집' : '사육장'/);
 assert.match(src,/board\.onEditChange = \(editing\) => \{ cageEditing = editing; clearItemTool\(\); showCageTip\(null\); render\(\); \};/);
 assert.match(src,/function act\(action\) \{\n    if \(battle \|\| board\.editing\) return;/);
});
// 해금할 칸 고르기(형규 지정 2026-12-05): 랭크가 올라 늘어난 칸 수만큼 잠긴 칸 중 유저가 고른 칸을 연다
test('칸 규칙: 해금한 칸 목록이 있으면 그 칸만 열리고, 남은 해금 칸 = 랭크 칸 수 − 해금한 칸 수',()=>{
 const ctx=vm.createContext({window:{}});vm.runInContext(fs.readFileSync('web/cage-layout.js','utf8'),ctx);const L=ctx.window.CageLayout;
 assert.equal(L.available(4,4),true); // 제한 없음(테스트 기본값)
 L.space=()=>16;assert.equal(L.available(0,0),true);assert.equal(L.available(1,3),false); // 목록이 없으면 예전처럼 왼쪽 위부터 16칸
 const open=L.firstCells(14);L.open=()=>open;
 assert.equal(open.length,14);assert.equal(L.unlockCredits(),2);
 assert.equal(L.available(1,3),false);open.push('1,3');assert.equal(L.available(1,3),true);assert.equal(L.unlockCredits(),1);
 assert.equal(L.isBoardCell(1,3),true);assert.equal(L.isBoardCell(9,9),false);
 // 시설은 해금한 칸에만 놓는다
 assert.equal(L.valid([],{id:'n',kind:'cm01',q:1,r:3,rotation:0}),true);
 assert.equal(L.valid([],{id:'n',kind:'cm01',q:2,r:3,rotation:0}),false);
});
test('편집 화면: 잠긴 칸을 누르면 고르고 "이 칸 해금"으로 연다. 해금할 칸이 없으면 열지 않고 안내한다',()=>{
 const noop=()=>{},window={},nodes={},notes=[],el=()=>({classList:{toggle:noop},querySelector:k=>nodes[k]??=el(),querySelectorAll:()=>[],textContent:'',disabled:false,hidden:false,onclick:null,scrollIntoView:noop,after:noop,addEventListener:noop});
 const ctx=vm.createContext({window,Math,document:{createElement:el},Image:function(){},performance:{now:()=>0},crypto:{randomUUID:()=>'id'}});
 for(const f of ['cage-layout.js','cage-editor.js'])vm.runInContext(fs.readFileSync('web/'+f,'utf8'),ctx);
 const L=window.CageLayout,view={layoutVersion:6,rankAreaVersion:1,layout:[{id:'b',kind:'free',q:0,r:0,rotation:0}],team:[],foods:[],poops:[],openCells:null};
 let space=16;L.space=()=>space;view.openCells=L.firstCells(14);L.open=()=>view.openCells;
 const canvas={style:{},closest:()=>({after:noop}),addEventListener:noop,setPointerCapture:noop,getBoundingClientRect:()=>({left:0,top:0,width:960,height:560})};
 const changes=[];const board=window.createCageEditor(canvas,()=>view,m=>changes.push(m),m=>notes.push(m),()=>false);
 const tap=(q,r)=>{const c=board.center(q,r),e={pointerId:1,clientX:(c.x-board.cam.x)*board.zoom,clientY:(c.y-board.cam.y)*board.zoom};canvas.onpointerdown(e);canvas.onpointerup(e);};
 board.open();
 assert.equal(nodes['#unlock-cell'].hidden,false);assert.equal(nodes['#unlock-cell'].disabled,true);
 // 보이는 잠긴 칸 하나(2,2)
 assert.equal(L.available(2,2),false);
 tap(2,2);assert.deepEqual({...board.pendingUnlock},{q:2,r:2});assert.equal(nodes['#unlock-cell'].disabled,false);
 nodes['#unlock-cell'].onclick();
 assert.ok(view.openCells.includes('2,2'));assert.equal(L.unlockCredits(),1);assert.equal(board.pendingUnlock,null);
 assert.match(changes.at(-1),/해금했습니다\. 남은 해금 1칸/);
 // 열린 칸을 누르면 고른 칸을 비운다
 tap(3,2);assert.notEqual(board.pendingUnlock,null);tap(0,0);assert.equal(board.pendingUnlock,null);
 // 남은 칸을 다 쓰면 잠긴 칸을 눌러도 고르지 않고 안내한다
 tap(3,2);nodes['#unlock-cell'].onclick();assert.equal(L.unlockCredits(),0);
 tap(4,2);assert.equal(board.pendingUnlock,null);assert.match(notes.at(-1),/랭크가 오르면 원하는 칸을 골라 해금/);
 assert.equal(nodes['#unlock-cell'].hidden,true);
 // 랭크가 오르면(칸 수 증가) 단추가 다시 보이고 편집 단추에 남은 칸 수
 space=18;board.refresh();assert.equal(nodes['#unlock-cell'].hidden,false);
 board.close();assert.equal(nodes['#edit-cages'].textContent,'케이지 편집 · 해금 2칸');
});
test('게임 쪽: 해금한 칸을 저장하고, 예전 저장은 지금 칸 수만큼 예전 순서로 채우며, 해금할 칸이 생기면 알린다',()=>{
 const src=fs.readFileSync('web/game.js','utf8');
 assert.ok(src.includes('            openCells: view.openCells,'));
 assert.match(src,/L\.open = \(\) => \(Array\.isArray\(view\.openCells\) \? view\.openCells : \(view\.openCells = L\.firstCells\(C\.cageSpaceOf\(save\)\)\)\);/);
 assert.match(src,/if \(lastUnlockCredits !== null && unlockCredits > lastUnlockCredits\)/);
});

// 편집 화면 효과 말풍선 (형규 지정 2026-12-17): 배치된 케이지 위·시설 목록에 포인터를 올리면 효과를 보여 준다
test('편집 중 케이지·시설 목록에 포인터를 올리면 효과 말풍선을 띄우고, 편집이 아니면 숨긴다',()=>{
 const src=fs.readFileSync('web/cage-editor.js','utf8');
 assert.match(src,/function hoverCage\(e,point\)\{if\(!onHoverCage\)return;const c=editing&&!drag&&!tool&&e\.pointerType!=='touch'/);
 assert.match(src,/b\.onpointermove=e=>\{if\(e\.pointerType!=='touch'\)onHoverCage\?\.\(\{kind:b\.dataset\.build,palette:true\}/);
 const {board}=editor();
 assert.doesNotThrow(()=>{board.onHoverCage=()=>{};});
 const game=fs.readFileSync('web/game.js','utf8');
 assert.match(game,/board\.onHoverCage = \(info, x, y\) => showCageTip\(info, x, y\);/);
 assert.match(game,/if \(!info \|\| !cageEditing\) \{ if \(tip\) tip\.hidden = true;/);
});
test('같은 케이지의 경계를 공유하고 이동·회전·종류 변경 즉시 다시 계산한다',()=>{
 const {board,layout,view}=editor(),c=view.layout[0],pet={cageId:c.id};
 const cells=layout.cells.bind(layout);
 let calls=0;
 layout.cells=item=>{calls++;return cells(item);};
 const at=(q,r)=>board.standable(pet,board.center(q,r));
 for(let i=0;i<30;i++)assert.ok(at(1,1)&&at(2,1));
 assert.equal(calls,1);
 c.q=3;
 assert.equal(at(1,1),false);assert.ok(at(4,1));
 c.rotation=3;
 assert.equal(at(4,1),false);assert.ok(at(2,1));
 c.r=2;
 assert.equal(at(2,0),false);assert.ok(at(2,2));
 c.kind='clinic';
 assert.equal(at(2,2),false);assert.ok(at(3,2));
 assert.equal(calls,5);
});
test('육성 개체 조회는 순서 변경·진화·삭제·저장 교체 뒤에도 최신 개체를 반환한다',()=>{
 const source=fs.readFileSync('web/game.js','utf8');
 const a={uid:1},b={uid:2},grown={uid:2},save={digimon:[a,b]};
 const digi=vm.runInNewContext(source.slice(source.indexOf('  const teamIndices ='),source.indexOf('  const current ='))+'\ndigi',{save});
 assert.equal(digi(2),b);
 save.digimon.reverse();assert.equal(digi(2),b);
 save.digimon[0]=grown;assert.equal(digi(2),grown);
 save.digimon.shift();assert.equal(digi(2),undefined);
 save.digimon=[b];assert.equal(digi(2),b);assert.equal(digi(1),undefined);
});
