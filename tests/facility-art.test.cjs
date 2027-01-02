const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
test('facility art uses hex assets and remains clipped at every rotation',()=>{
 // 미니 숲(C33)·미니 공장(C38)은 원작 시설 표에 없어 게임에서 뺐다(2026-11-29). 그림 파일은 펜스 기준으로 남아 있다
 const cases=Object.values(JSON.parse(fs.readFileSync('docs/cage-art-refresh.json','utf8')).facilities).filter(a=>!['cm33','cm38','field'].includes(a.kind));
 assert.equal(cases.length,30); // 미니 운동장은 0.78.1에 뺐다
 for(const art of cases)for(let rotation=0;rotation<6;rotation++){
  const kind=art.kind;
  const noop=()=>{}, toolbar={classList:{toggle:noop},querySelector:()=>({}),querySelectorAll:()=>[]};
  const window={},images=[];
  function Image(){this.complete=true;this.naturalWidth=kind==='cm02'?208:104;this.naturalHeight=kind==='cm02'?210:120;images.push(this);}
  const sandbox=vm.createContext({window,Image,document:{createElement:()=>toolbar}});
  for(const name of ['cage-layout.js','cage-fence.js','cage-editor.js'])vm.runInContext(fs.readFileSync('web/'+name,'utf8'),sandbox);
  const canvas={style:{},closest:()=>({after:noop}),addEventListener:noop};
  const state={layoutVersion:6,layout:[{id:'a',kind,q:2,r:2,rotation}],team:[]};
  state.layout=window.CageLayout.migrate(state.layout).placed;
  const board=window.createCageEditor(canvas,()=>state,noop,noop,()=>false);
  let clipped=false;const stack=[],draws=[];
  const ctx=new Proxy({save(){stack.push(clipped);},restore(){clipped=stack.pop();},clip(){clipped=true;},
    drawImage(im,...args){draws.push({src:im.src,args,clipped});}}, {get:(t,p)=>p in t?t[p]:noop});
  board.draw(ctx);
  assert.equal(draws.length,1);assert.equal(draws[0].clipped,true);
  assert.equal(clipped,false);
  assert.equal(draws[0].src,art.webpAsset);
  const image=images.find(im=>im.src===art.webpAsset);image.onerror();assert.equal(image.src,art.asset);image.onerror();assert.equal(image.src,art.asset);
  assert.ok(draws[0].args[6]>0&&draws[0].args[7]>0);
 }
});

test('내성 시설(신전·사막·얼음·발전소·동굴)은 원본 맞춤 육각 그림을 잘라서 그린다',()=>{
 for(const kind of ['cm13','cm20','cm21','cm22','cm40']){
  const noop=()=>{}, toolbar={classList:{toggle:noop},querySelector:()=>({}),querySelectorAll:()=>[]};
  const window={},images=[];
  function Image(){this.complete=true;this.naturalWidth=192;this.naturalHeight=200;images.push(this);}
  const sandbox=vm.createContext({window,Image,document:{createElement:()=>toolbar}});
  for(const name of ['cage-layout.js','cage-fence.js','cage-editor.js'])vm.runInContext(fs.readFileSync('web/'+name,'utf8'),sandbox);
  assert.ok(fs.existsSync(`web/assets/facilities/${kind}-hex.png`),kind);
  const state={layoutVersion:6,layout:window.CageLayout.migrate([{id:'a',kind,q:2,r:2,rotation:0}]).placed,team:[]};
  assert.equal(state.layout.length,1,kind);
  const board=window.createCageEditor({style:{},closest:()=>({after:noop}),addEventListener:noop},()=>state,noop,noop,()=>false);
  let clipped=false;const stack=[],draws=[];
  const ctx=new Proxy({save(){stack.push(clipped);},restore(){clipped=stack.pop();},clip(){clipped=true;},
    drawImage(im,...args){draws.push({src:im.src,clipped});}}, {get:(t,p)=>p in t?t[p]:noop});
  board.draw(ctx);
  assert.equal(draws.length,1,kind);assert.equal(draws[0].clipped,true);assert.equal(draws[0].src,`assets/facilities/${kind}-hex.png`);
 }
});

test('배치된 시설만 읽고 정지 배경은 재사용하며 좌표·회전·해금·해상도 변경을 반영한다',()=>{
  const noop=()=>{}, images=[],window={};
  const toolbar={classList:{toggle:noop},querySelector:()=>({}),querySelectorAll:()=>[],scrollIntoView:noop};
  const fake=extra=>new Proxy(extra,{get:(t,k)=>k in t?t[k]:noop});
  let builds=0,copies=0,x=0;
  const bg=fake({clearRect(){builds++}});
  const layer={getContext:()=>bg};
  const ctx=fake({getTransform:()=>({a:1,d:1,e:x}),drawImage(im){if(im===layer)copies++}});
  const canvas={width:960,height:560,style:{},closest:()=>({after:noop}),addEventListener:noop};
  const env=vm.createContext({window,Image:function(){images.push(this);this.complete=true;this.naturalWidth=this.naturalHeight=128;},
    document:{createElement:tag=>tag==='canvas'?layer:toolbar}});
  for(const file of ['cage-layout','cage-editor'])vm.runInContext(fs.readFileSync('web/'+file+'.js','utf8'),env);
  const s={layoutVersion:6,team:[],layout:[{id:'a',kind:'free',q:1,r:1,rotation:0}]};
  const board=window.createCageEditor(canvas,()=>s,noop,noop,()=>false);
  assert.equal(images.length,1);
  const draw=()=>board.draw(ctx);
  draw();draw();draw();
  assert.deepEqual([builds,copies],[1,2]);
  for(const change of [()=>x++,()=>s.layout[0].rotation++,()=>s.layout[0].q++,()=>canvas.width++,()=>window.CageLayout.available=()=>false,()=>images[0].onload()]){
    const before=builds;change();draw();draw();draw();assert.equal(builds,before+1);
  }
  const before=copies;
  board.open();draw();draw();assert.equal(copies,before);
  board.close();draw();draw();assert.equal(copies,before+1);
  canvas.width=9000;draw();draw();assert.equal(copies,before+1);
});
