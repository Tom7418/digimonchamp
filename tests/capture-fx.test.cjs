const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=f=>fs.readFileSync(f,'utf8'),game=read('web/game.js');
function load(extra={}){const w={...extra};vm.runInNewContext(read('web/capture-fx.js'),{window:w});return w;}
test('포획 연출은 원작 프레임대로: 40프레임 깜박임 → 30프레임 비행 → 10프레임 뒤 터짐',()=>{
 const {stageAt,LAND,END}=load().playCaptureFx;
 assert.deepEqual([0,4,5,11,12,39].map(f=>stageAt(f).orb),[0,0,1,1,0,0],'5프레임 크고 7프레임 작다');
 assert.equal(stageAt(39).spark,-1);assert.equal(stageAt(40).spark,0);assert.equal(stageAt(55).spark,4);assert.equal(stageAt(57).spark,-1);
 assert.equal(LAND,70);assert.equal(stageAt(55).t,.5);assert.equal(stageAt(70).orb,-1);assert.equal(stageAt(79).burst,-1);assert.equal(stageAt(80).burst,0);assert.equal(END,97);
});
test('구슬의 길은 원작 화면에서 잰 자리와 1.5px 안에서 맞는다',()=>{
 const {pathAt}=load().playCaptureFx,r={left:0,top:0,width:256,height:192};
 // 실행 화면에서 잰 값: 떠난 뒤 10·20·29프레임
 for(const [f,x,y] of [[10,74,78],[20,120,16],[29,189,149]]){const p=pathAt({x:128,y:96},{x:195,y:185},r,f/30);assert.ok(Math.hypot(p.x-x,p.y-y)<1.5,`${f}: ${p.x.toFixed(1)},${p.y.toFixed(1)}`);}
});
test('연출을 못 쓰는 환경에서는 바로 도착 처리하고, 도착 전에는 카드 숫자를 올리지 않는다',()=>{
 let n=0;load().playCaptureFx({onLand:()=>n++});assert.equal(n,1);
 assert.match(read('web/hunt-item-view.js'),/\(hunt\.carried\?\?0\)-\(hunt\.flying\?\?0\)/);
 assert.ok(read('web/index.html').indexOf('capture-fx.js')<read('web/index.html').indexOf('game.js?v='));
});
test('사냥 중에 야생을 다시 채우지 않는다 (원작은 시작할 때 놓은 수가 전부)',()=>{
 assert.doesNotMatch(game,/hunt\.respawn/);assert.match(read('web/championship.css'),/body:not\(\.hunting\) #world\{width:100cqw!important/);
});
test('화면 안내가 떠 있는 동안만 touring이고, 그동안 육성 시간과 훈련이 멈춘다',()=>{
 assert.match(game,/const trainingDt = window\.ChampTutorial\?\.touring \? 0 : animDt/);
 const w={localStorage:{getItem:()=>null,setItem(){}},setTimeout(){},setInterval:()=>1,clearInterval(){},innerWidth:900,innerHeight:600};
 const el=()=>({style:{},classList:{toggle(){},contains:()=>false},append(){},remove(){},hidden:false,offsetWidth:10,offsetHeight:10,_q:{},querySelector(q){return this._q[q]??=el();}});
 w.document={createElement:()=>el(),body:el(),querySelector:()=>null,addEventListener(){},removeEventListener(){}};
 vm.runInNewContext(read('web/tutorial.js'),{window:w});
 const t=w.ChampTutorial.create({modalOpen:()=>false,$:()=>null,showModal(){}});
 assert.equal(w.ChampTutorial.touring,false);t.startTour();assert.equal(w.ChampTutorial.touring,true);t.endTour(true);assert.equal(w.ChampTutorial.touring,false);
});
