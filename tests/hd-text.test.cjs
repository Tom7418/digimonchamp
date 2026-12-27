const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function setup(dpr=2,env={}){
 const rendered=[],baseCalls=[],overlay={style:{},setAttribute(){},getContext:()=>dst};
 const dst={setTransform:(...x)=>rendered.push(['matrix',...x]),clearRect:(...x)=>rendered.push(['clear',...x]),fillText:(...x)=>rendered.push(['fill',...x]),strokeText:(...x)=>rendered.push(['stroke',...x])};
 const parent={style:{},clientLeft:0,clientTop:0,scrollLeft:0,scrollTop:0,appendChild(c){this.child=c;},getBoundingClientRect:()=>({left:10,top:20})};
 const canvas={width:416,height:272,parentElement:parent,getBoundingClientRect:()=>({left:10,top:60,width:832,height:544})};
 const ctx={canvas,font:'bold 10px sans-serif',globalAlpha:1,textAlign:'center',textBaseline:'alphabetic',fillStyle:'#fff',strokeStyle:'#123',lineWidth:2,
  getTransform:()=>({a:2,b:0,c:0,d:2,e:-40,f:10}),fillText:(...x)=>baseCalls.push(x),strokeText:(...x)=>baseCalls.push(x),fillRect(){},measureText(text){return {width:text.length*10,font:this.font};}};
 const c=vm.createContext({window:{devicePixelRatio:dpr,requestIdleCallback:env.idle},OffscreenCanvas:env.Canvas,document:{createElement:()=>overlay,fonts:env.fonts},getComputedStyle:el=>el===parent?{position:'static'}:{borderLeftWidth:'0',borderRightWidth:'0',borderTopWidth:'0',borderBottomWidth:'0'}});
 vm.runInContext(fs.readFileSync('web/hd-text.js','utf8'),c);return {api:c.window.HDText,ctx,overlay,rendered,baseCalls,dst};
}
test('HD 글자는 화면 크기와 DPR에 맞추고 원래 게임 좌표·캔버스 크기를 바꾸지 않는다',()=>{
 const s=setup();s.api.begin(s.ctx);s.ctx.fillText('헤비 버너',70,100);s.api.end(s.ctx);
 assert.equal(s.ctx.canvas.width,416);assert.equal(s.ctx.canvas.height,272);assert.equal(s.overlay.width,1664);assert.equal(s.overlay.height,1088);assert.equal(s.overlay.style.pointerEvents,'none');
 assert.ok(s.rendered.some(x=>JSON.stringify(x)===JSON.stringify(['matrix',8,0,0,8,-160,40])));assert.equal(s.baseCalls.length,0);assert.match(s.dst.font,/Championship HD/);
});
test('다음 프레임에 남은 글자를 지우고 HUD 덮개의 순서와 외곽선을 유지한다',()=>{
 const s=setup();s.api.begin(s.ctx);s.ctx.fillText('이전 이름',10,10);s.ctx.fillRect(0,0,416,30);s.ctx.strokeText('현재 이름',20,20);s.ctx.fillText('현재 이름',20,20);s.api.end(s.ctx);
 assert.deepEqual(s.rendered.filter(x=>['fill','stroke','clear'].includes(x[0])).map(x=>x[0]),['clear','fill','clear','stroke','fill']);
 s.rendered.length=0;s.api.begin(s.ctx);s.ctx.fillText('다음',1,2);s.api.end(s.ctx);assert.equal(s.rendered.filter(x=>x[0]==='fill').length,1);assert.equal(s.rendered.find(x=>x[0]==='fill')[1],'다음');
 s.ctx.fillText('프레임 밖',0,0);assert.equal(s.baseCalls.length,1);
});
test('글자 폭도 같은 HD 글꼴로 측정하며 보이지 않는 캔버스는 레이어를 숨긴다',()=>{
 const s=setup(1);s.api.begin(s.ctx);const before=s.ctx.font,result=s.ctx.measureText('디지몬');assert.match(result.font,/Championship HD/);assert.equal(s.ctx.font,before);
 s.ctx.canvas.getBoundingClientRect=()=>({left:0,top:0,width:0,height:0});s.api.end(s.ctx);assert.equal(s.overlay.hidden,true);
});

for(const id of ['arena','world'])test(id+' 글자가 사라지면 한 번만 지우고 다음 표시 때 HD 레이어를 복구한다',()=>{
 const s=setup();s.ctx.canvas.id=id;
 const draw=text=>{s.api.begin(s.ctx);s.ctx.fillRect(0,0,20,20);if(text)s.ctx.fillText(text,10,10);s.api.end(s.ctx);};
 draw('12');draw();assert.equal(s.overlay.hidden,true);
 const n=s.rendered.length;draw();assert.equal(s.rendered.length,n);
 draw('34');assert.equal(s.overlay.hidden,false);assert.equal(s.rendered.at(-1)[1],'34');
});

test('훈련 묶음은 한 번만 변환하고 외곽선·본문·HUD 순서와 이전 스타일을 지킨다',()=>{
 const s=setup(),{ctx,api,dst,rendered}=s;
 let transforms=0;
 const old=ctx.getTransform;
 ctx.getTransform=()=>{transforms++;return old();};
 dst.save=()=>rendered.push(['save']);dst.restore=()=>rendered.push(['restore']);
 const paint=d=>{
   assert.match(d.font,/Championship HD/);
   for(const line of ['공격 +1','방어 -1']){d.strokeText(line,7,8);d.fillText(line,7,8);}
 };
 assert.equal(api.group(ctx,'900 18px sans-serif',paint),false);
 api.begin(ctx);
 assert.equal(api.group(ctx,'900 18px sans-serif',paint),true);
 assert.equal(transforms,1);
 ctx.fillRect(0,0,20,20);api.end(ctx);
 assert.deepEqual(rendered.filter(x=>x[0]!=='matrix').map(x=>x[0]),['clear','save','stroke','fill','stroke','fill','restore','clear']);
});

test('연속된 훈련 결과만 변환을 공유하고 HUD 뒤에서는 카메라를 다시 적용한다',()=>{
 const {ctx,api,dst,rendered}=setup();
 dst.save=dst.restore=()=>{};
 const paint=d=>d.fillText('증가',7,8);
 api.begin(ctx);
 const camera=ctx.getTransform();
 api.group(ctx,null,paint,camera);
 api.group(ctx,null,paint,camera);
 ctx.getTransform=()=>({a:1,b:0,c:0,d:1,e:0,f:0});
 ctx.fillRect(0,0,30,40);
 api.group(ctx,null,paint,camera);
 api.end(ctx);
 assert.deepEqual(rendered.map(x=>x[0]),['matrix','clear','matrix','fill','fill','matrix','clear','matrix','fill']);
 assert.deepEqual(rendered[2],rendered[7]);
 assert.notDeepEqual(rendered[2],rendered[5]);
});

test('훈련 결과는 같은 문구만 재사용하며 글꼴 준비 전과 미등록 문자는 기존 글자로 표시한다',async()=>{
 const copies=[];
 class OffscreenCanvas {
  transferToImageBitmap(){return {bitmap:true,close(){this.closed=(this.closed||0)+1;}};}
  getContext(){
   return {measureText:()=>({width:30}),strokeText(){},fillText(){},drawImage(...args){copies.push(args);}};
  }
 }
 const window={},document={fonts:{load:async()=>[{}]}};
 vm.runInNewContext(fs.readFileSync('web/hd-text.js','utf8'),{window,document,OffscreenCanvas});
 const api=window.HDText;
 assert.equal(api.trainingLines(['HP +3']),null);
 await new Promise(resolve=>setImmediate(resolve));
 const [gain,loss]=api.trainingLines(['HP +3','HP -3']);
 assert.ok(gain.image.bitmap&&loss.image.bitmap);
 assert.equal(gain.image,loss.image); // 새 두 줄을 그림 한 장에 모은다.
 assert.equal(gain.top,0);
 assert.equal(loss.top,gain.height);
 assert.ok(gain.width>0&&gain.height>0);
 const n=copies.length;
 assert.ok(n>0);
 assert.equal(api.trainingLines(['HP +3'])[0],gain);
 assert.equal(copies.length,n);
 assert.notEqual(loss,gain);
 assert.ok(copies.at(-1)[2]>copies[n/2-1][2]); // 감소는 주황색 자형을 쓴다
 const [cached,newLine,repeat]=api.trainingLines(['HP +3','방어 +1','방어 +1']);
 assert.equal(cached,gain);
 assert.notEqual(newLine.image,gain.image);
 assert.equal(newLine,repeat);
 assert.equal(api.trainingLines(['HP +3','신규 +1']),null);
 assert.ok(api.trainingLines(['변화 없음','포만감 -1칸','바이러스 수치 +1','공격 +0 (상한)','추위 내성 -1','현재 HP -144']));
 assert.equal(gain.image.closed,undefined);
 api.clearTraining();
 api.clearTraining();
 assert.equal(gain.image.closed,1);
 assert.equal(newLine.image.closed,1);
 assert.notEqual(api.trainingLines(['HP +3'])[0],gain);
 assert.equal(setup().api.trainingLines(['HP +3']),null);
});

test('훈련 글자 레이어는 한 번만 미리 준비하며 늦은 준비 작업이 표시 중인 수치를 지우지 않는다',async()=>{
 class Canvas {
  getContext(){return {measureText:()=>({width:30}),strokeText(){},fillText(){}};}
  transferToImageBitmap(){return 'sheet';}
 }
 for(const late of [false,true]){
  const queue=[],calls=[];
  const {ctx,api,dst,overlay,rendered}=setup(2,{idle:cb=>queue.push(cb),Canvas,fonts:{load:async()=>[{}]}});
  ctx.canvas.id='world';ctx.canvas.isConnected=true;dst.drawImage=img=>calls.push(img);
  await new Promise(resolve=>setImmediate(resolve));
  api.begin(ctx);api.prepareTraining(ctx);api.prepareTraining(ctx);api.end(ctx);
  assert.equal(overlay.hidden,true);
  assert.equal(queue.length,1);
  if(late){api.begin(ctx);ctx.fillText('공격 +1',1,1);api.end(ctx);}
  const before=rendered.length;
  queue.shift()();
  assert.equal(overlay.hidden,!late);
  assert.deepEqual(calls,late?[]:['sheet']);
  assert.equal(rendered.length-before,late?0:1);
  assert.equal(overlay.width,1664);
  ctx.canvas.getBoundingClientRect=()=>({left:40,top:50,width:310,height:210});
  api.begin(ctx);ctx.fillText('방어 +2',1,1);api.end(ctx);
  assert.equal(overlay.style.left,'30px');assert.equal(overlay.width,620);
  assert.equal(overlay.hidden,false);
 }
});

test('훈련 그림의 투명도만 바꿀 때 다른 개체나 HUD에 투명도가 남지 않는다',()=>{
 const {ctx,api,dst}=setup();
 dst.globalAlpha=.8;
 const camera=ctx.getTransform(),seen=[];
 api.begin(ctx);
 for(const opacity of [.2,.5])api.group(ctx,null,d=>{seen.push(d.globalAlpha);d.globalAlpha=opacity;},camera,true);
 api.end(ctx);
 assert.deepEqual(seen,[.8,.8]);assert.equal(dst.globalAlpha,.8);
});
