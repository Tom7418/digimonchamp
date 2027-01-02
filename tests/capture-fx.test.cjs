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
 assert.doesNotMatch(game,/hunt\.respawn/);
});
test('사육장과 사냥터는 양옆까지 채우고, 사냥 중에는 다음 날 단추를 숨긴다 (형규 지정 2027-01-02)',()=>{
 const css=read('web/championship.css');
 assert.equal(css.match(/\n #world\{width:100cqw!important;height:min\(100cqh,calc\(100cqw \* 560 \/ 960\)\)!important\}/g).length,2);
 assert.match(css,/\.hunting #next-day\{display:none!important\}/);
 // 보이는 폭: 화면 비율대로 넓어지고, 보던 가운데는 그대로, 지도 밖이 보이지 않게 배율을 맞춘다
 const a=game.indexOf('  function fitHuntWidth(){'),b=game.indexOf('  function huntToWorld(',a);
 const box={width:1400,height:700},hunt={zoom:1.5,size:{w:1024,h:1024},cam:{x:200,y:300}};
 const c={HUNT_ZOOM:{start:1.5,min:1,max:3},hunt,canvas:{}};vm.createContext(c);vm.runInContext(game.slice(a,b).replace(/globalThis\.PixelScale/g,'PixelScale'),Object.assign(c,{PixelScale:{rect:()=>box}}));
 const mid=()=>hunt.cam.x+(hunt.vw||960)/2/hunt.zoom,m=mid();
 assert.equal(c.fitHuntWidth(),1120);assert.ok(Math.abs(mid()-m)<1e-9);assert.equal(hunt.hudK,1);
 Object.assign(box,{width:828,height:261});hunt.cam.x=150;
 assert.equal(c.fitHuntWidth(),1777);assert.ok(hunt.zoom>2&&hunt.zoom<=3);assert.ok(hunt.hudK>1.5);
 assert.ok(hunt.cam.x>=0&&hunt.cam.x+hunt.vw/hunt.zoom<=1024+1e-9);
 Object.assign(box,{width:380,height:222});assert.equal(c.fitHuntWidth(),960);assert.equal(hunt.hudK,1);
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
