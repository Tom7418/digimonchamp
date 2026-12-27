const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function setup(){let clock=0;const c=vm.createContext({window:{},performance:{now:()=>clock},Image:function(){this.complete=true;this.naturalWidth=58;}});vm.runInContext(fs.readFileSync('web/hp-bars.js','utf8'),c);return {c,bars:c.window.createHpBars(),time:t=>clock=t};}
test('처음은 실제 HP로 표시하고 피해·회복은 350ms 동안 단조롭게 따라간다',()=>{
 const {bars,time}=setup();assert.equal(bars.sample('a',100,100),100);assert.equal(bars.sample('a',40,100),100);assert.equal(bars.busy(),true);
 let last=100;for(const t of [50,100,175,250,350]){time(t);const value=bars.sample('a',40,100);assert.ok(value<=last&&value>=40);last=value;}assert.equal(last,40);assert.equal(bars.busy(),false);
 assert.equal(bars.sample('a',80,100),40);time(525);assert.ok(bars.sample('a',80,100)>40);time(700);assert.equal(bars.sample('a',80,100),80);
});
test('연속 피해는 현재 보이는 HP에서 이어가고 최대HP 변경은 즉시 새 비율로 맞춘다',()=>{
 const {bars,time}=setup();bars.sample(1,100,100);bars.sample(1,50,100);time(100);const shown=bars.sample(1,50,100);assert.equal(bars.sample(1,10,100),shown);time(450);assert.equal(bars.sample(1,10,100),10);assert.equal(bars.sample(1,180,200),180);
 assert.equal(bars.sample('egg',20,0),0);assert.equal(bars.sample('bad',NaN,100),0);assert.equal(bars.sample('high',120,100),100);
});
test('최대HP가 백만이어도 고정 폭의 원본 그림 두 번만 그리고 HP를 변경하지 않는다',()=>{
 const {bars}=setup(),draws=[],ctx={save(){},restore(){},drawImage(...args){draws.push(args);}},pet={hp:500000,maxHp:1000000};
 bars.draw(ctx,pet,pet.hp,pet.maxHp,10,20,58,8);assert.equal(draws.length,2);assert.equal(draws[1][3],25);assert.equal(draws[1][7],25);assert.equal(pet.hp,500000);assert.equal(pet.maxHp,1000000);
});
test('새 사냥 개체/새 게임으로 남은 표시 상태를 정리하며 사용하지 않는 개체는 보간을 막지 않는다',()=>{
 const {bars}=setup();bars.sample('old',100,100);bars.sample('old',0,100);assert.equal(bars.busy(),true);bars.begin();bars.sample('new',50,100);bars.end();assert.equal(bars.busy(),false);bars.sample('new',0,100);bars.clear();assert.equal(bars.busy(),false);assert.equal(bars.sample('new',100,100),100);
});
test('정보창 HP는 실제 수치와 표시 비율을 분리하고 같은 DOM 채움을 갱신한다',()=>{
 const {c}=setup(),html=c.window.hpBarHtml(40,100,75),fill={style:{}},attrs={},node={querySelector:()=>fill,setAttribute:(k,v)=>attrs[k]=v};assert.match(html,/aria-valuenow="40"/);assert.match(html,/scaleX\(0.75\)/);
 c.window.updateHpBar(node,30,100,50);assert.equal(attrs['aria-valuenow'],30);assert.equal(fill.style.transform,'scaleX(0.5)');assert.doesNotMatch(c.window.hpBarHtml(0,0),/NaN|Infinity/);
});
test('배틀 결과는 마지막 명중 후 HP바가 줄어드는 동안 기다리고 엔진을 다시 진행하지 않는다',()=>{
 let busy=true,finished=0,steps=0;const c=vm.createContext({performance:{now:()=>0},drawArena(){},finishBattle:()=>finished++,C:{stepBattle:()=>{steps++;return [];}},battle:{state:{over:true,units:[]},health:{busy:()=>busy},effects:{tick(){}},actions:new Map(),motion:new Map(),acc:0,done:false}});
 const s=fs.readFileSync('web/game.js','utf8');vm.runInContext(s.slice(s.indexOf('  function battleTick('),s.indexOf('  function battleLog(')),c);c.battleTick(.05);assert.equal(finished,0);busy=false;c.battleTick(.05);assert.equal(finished,1);assert.equal(steps,0);
});
test('필살기 명중 대기 중에는 원본 HP바도 아직 줄어들지 않는다',()=>{
 const {c,bars,time}=setup();for(const f of ['web/assets/battle/effects.js','web/battle-effects.js'])vm.runInContext(fs.readFileSync(f,'utf8'),c);const fx=c.window.createBattleEffects();
 const units=[{id:0,x:0,y:0,hp:100},{id:1,x:40,y:0,hp:60}],before=new Map([[1,{...units[1],hp:100}]]);bars.sample(1,100,100);
 fx.add({type:'hit',from:0,to:1,special:true},units,before,1,.25);fx.tick(.1);time(100);assert.equal(bars.sample(1,fx.visualUnit(units[1]).hp,100),100);assert.equal(bars.busy(),false);
 fx.tick(.151);time(251);assert.equal(bars.sample(1,fx.visualUnit(units[1]).hp,100),100);assert.equal(bars.busy(),true);time(601);assert.equal(bars.sample(1,fx.visualUnit(units[1]).hp,100),60);
});


test('배틀 정지는 효과·행동·HP 보간과 다음 전투 틱을 함께 멈춘다',()=>{
 const {c,bars,time}=setup();
 const visual=[];
 let steps=0;
 c.drawArena=()=>visual.push(bars.sample(0,20,100,c.battle.visualTime));
 c.finishBattle=()=>assert.fail('진행 중인 배틀이 종료됨');
 c.C={stepBattle:()=>{steps++;return [];}};
 const state={over:false,units:[]};
 const action={left:1};
 const effects={busy:true,elapsed:0,tick(dt){this.elapsed+=dt;}};
 c.battle={paused:false,done:false,visualTime:0,acc:0,state,effects,health:bars,actions:new Map([[0,action]]),motion:new Map(),flashes:[]};
 bars.sample(0,100,100,0);
 const s=fs.readFileSync('web/game.js','utf8');
 vm.runInContext(s.slice(s.indexOf('  function battleTick('),s.indexOf('  function battleLog(')),c);

 c.battleTick(.05);
 const hp=visual.at(-1);
 c.battle.paused=true;
 time(8000);
 c.battleTick(.05);
 assert.equal(visual.length,1);
 assert.equal(c.battle.visualTime,50);
 assert.equal(effects.elapsed,.05);
 assert.equal(action.left,.95);
 assert.equal(bars.sample(0,20,100,c.battle.visualTime),hp);
 assert.equal(steps,0);

 c.battle.paused=false;
 c.battleTick(.05);
 assert.equal(c.battle.visualTime,100);
 assert.ok(visual.at(-1)<hp&&visual.at(-1)>20);
 assert.equal(effects.elapsed,.1);
 assert.equal(steps,1);
 effects.busy=false;
 c.battleTick(.1);
 assert.equal(steps,2);
});

test('육성 발밑 HP바는 개체별로 피해부터 완전 회복 후 5초까지 표시한다',()=>{
 const {c,time}=setup(),bars=c.window.createHpBars({hideFullAfter:5000});
 let draws=0;
 const ctx={save(){},restore(){},drawImage(){draws++;}};
 function visible(id,hp){
  draws=0;
  bars.draw(ctx,id,hp,100,0,0);
  return draws>0;
 }
 assert.equal(visible('healthy',100),false);
 assert.equal(visible('patient',50),true);
 time(10000);
 assert.equal(visible('patient',90),true);
 assert.equal(visible('patient',100),true);
 time(14999);
 assert.equal(visible('patient',100),true);
 assert.equal(visible('healthy',100),false);
 assert.equal(visible('patient',70),true);
 time(15000);
 assert.equal(visible('patient',70),true);
 assert.equal(visible('patient',100),true);
 time(19999);
 assert.equal(visible('patient',100),true);
 time(20000);
 assert.equal(visible('patient',100),false);
 assert.equal(bars.sample('patient',100,100),100);
 assert.equal(visible('patient',99),true);
});
test('같은 HP 표시만 건너뛰며 보간값 또는 최대 HP가 바뀌면 갱신한다',()=>{
 const {c}=setup(),style={};
 let writes=0;
 const node={setAttribute(){writes++;},querySelector:()=>({style})};
 const update=c.window.updateHpBar;
 update(node,40,100,70);update(node,40,100,70);
 assert.equal(writes,2);assert.equal(style.transform,'scaleX(0.7)');
 update(node,40,100,50);assert.equal(style.transform,'scaleX(0.5)');
 update(node,40,200,50);assert.equal(style.transform,'scaleX(0.25)');
 update(node,30,200,50);assert.equal(writes,8);
});

test('30마리의 HP 그림은 한 프레임의 배율을 공유하고 보간 설정을 되돌린다',()=>{
 const {bars,c}=setup();
 vm.runInContext(fs.readFileSync('web/pixel-scale.js','utf8'),c);
 let reads=0,draws=0;
 const ctx={imageSmoothingEnabled:true,getTransform(){reads++;return {a:.6,b:0,c:0,d:.6};},
  drawImage(){draws++;assert.equal(this.imageSmoothingEnabled,false);}};
 const P=c.window.PixelScale;
 P.install(ctx);
 const batch=P.spriteBatch(ctx);
 bars.begin();
 for(let id=1;id<=30;id++)bars.draw(ctx,id,70,100,0,0,64,9,false,0,batch);
 bars.end();
 assert.equal(reads,1);assert.equal(draws,60);assert.equal(ctx.imageSmoothingEnabled,true);
 bars.begin();bars.sample(1,50,100,0);bars.end();
 assert.equal(bars.sample(1,50,100,0),70);
 assert.equal(bars.sample(2,50,100,0),50);
});
test('HP 그림을 그리지 못해도 캔버스의 보간 설정을 복원한다',()=>{
 const {bars}=setup();
 const ctx={imageSmoothingEnabled:true,drawImage(){throw new Error('그림 오류');}};
 assert.throws(()=>bars.draw(ctx,1,50,100,0,0),/그림 오류/);
 assert.equal(ctx.imageSmoothingEnabled,true);
});
