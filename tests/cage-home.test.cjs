const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
// 새 디지몬은 기본 케이지 가운데, 먹이는 배치된 케이지 안에만 (형규 지정 2026-12-04)
function setup(layout){
 const noop=()=>{},node={classList:{toggle:noop},querySelector:()=>({}),querySelectorAll:()=>[]};
 const window={};const ctx=vm.createContext({window,document:{createElement:()=>node},Image:function(){}});
 for(const f of ['cage-layout.js','cage-editor.js'])vm.runInContext(fs.readFileSync('web/'+f,'utf8'),ctx);
 const state={layoutVersion:6,layout,team:[],foods:[],poops:[]};
 const canvas={style:{},closest:()=>({after:noop}),addEventListener:noop,setPointerCapture:noop,getBoundingClientRect:()=>({left:0,top:0,width:960,height:560})};
 return {board:window.createCageEditor(canvas,()=>state,noop,noop,()=>false),state};
}
test('첫 알·사냥으로 잡은 디지몬은 기본 케이지 가운데에 놓이고 여러 마리면 둘레로 벌어진다',()=>{
 const {board}=setup([{id:'clinic',kind:'clinic',q:2,r:0,rotation:0},{id:'start-basic',kind:'free',q:0,r:0,rotation:0}]);
 const a=board.homePoint(0),b=board.homePoint(1),c=board.homePoint(5);
 assert.equal(a.cageId,'start-basic');assert.equal(a.cage,'free');
 assert.ok(board.cageAt(a)?.id==='start-basic'&&board.cageAt(b)?.id==='start-basic'&&board.cageAt(c)?.id==='start-basic');
 assert.ok(Math.hypot(b.x-a.x,b.y-a.y)>10);
 assert.equal(a.cagePosition.id,'start-basic');
});
test('기본 케이지가 없으면 첫 케이지에 놓는다 (빈 배치는 편집기가 기본 케이지를 만든다)',()=>{
 assert.equal(setup([{id:'clinic',kind:'clinic',q:2,r:0,rotation:0}]).board.homePoint(0).cageId,'clinic');
 assert.equal(setup([]).board.homePoint(0).cage,'free');
});
test('먹이 놓을 자리: 배치된 케이지 안(벽에서 12px 안쪽)만, 빈 칸·잠긴 칸은 null',()=>{
 const {board}=setup([{id:'start-basic',kind:'free',q:0,r:0,rotation:0}]);
 const home=board.homePoint(0);
 assert.equal(board.cageAt(home).id,'start-basic');
 assert.equal(board.cageAt({x:home.x+1500,y:home.y+600}),null);
 assert.equal(board.cageAt({x:-50,y:-50}),null);
});
test('게임: 먹이는 케이지 밖이면 재고를 쓰지 않고, 새 디지몬은 homePoint로, 케이지 밖 옛 먹이는 거둬들인다',()=>{
 const src=fs.readFileSync('web/game.js','utf8');
 assert.match(src,/const cage = board\.cageAt \? board\.cageAt\(pt\) : true;\s*if \(!cage\) return toast/);
 assert.match(src,/const home = board\.homePoint\?\.\(n\);/);
 assert.match(src,/view\.foods = view\.foods\.filter\(\(f\) => board\.cageAt\(f\)\)/);
});
