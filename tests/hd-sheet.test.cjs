'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const read=name=>fs.readFileSync('web/'+name,'utf8');

function setup(){
  let now=0, timer, draws=0;
  const scripts=[], images=[];
  class Image {
    constructor(){images.push(this);this.complete=true;this.naturalWidth=100;}
  }
  const ctx=vm.createContext({
    window:{}, Image, atob, console,
    setTimeout(callback){timer=callback;return 1;},
    performance:{now:()=>now},
    document:{
      head:{append(el){scripts.push(el);}},
      createElement(tag){
        if(tag==='script')return {remove(){}};
        return {getContext(){return {
          drawImage(im,x,y,w,h,dx,dy,dw,dh){
            draws++;
            assert.deepEqual([x,y,w,h,dx,dy,dw,dh],[256,0,256,180,0,0,64,45]);
          },
          getImageData(){return {data:new Uint8Array(64*45*4).fill(255)};}
        };}};
      }
    }
  });
  for(const file of ['assets/sprites.js','assets/animations.js','assets/hd/hd-sprites.js','assets/added-sprites.js','hd-sheet.js'])
    vm.runInContext(read(file),ctx);
  const src=read('game.js');
  const loader=src.slice(src.indexOf('  const meta = new Map(window.SPRITES'),src.indexOf('  let save,'));
  const geometry=src.slice(src.indexOf('  const spriteGeometryCache='),src.indexOf('  function spriteVisualBounds'));
  vm.runInContext(loader+geometry+';globalThis.api={asset,spriteFrameGeometry,assets}',ctx);
  return {...ctx.api,images,scripts,get draws(){return draws;},tick(t){now=t;timer();}};
}

test('원작 216종·알 8종은 기존 시트 하나만 사용하고 추가종은 요청할 때 HD와 판정표만 읽는다',()=>{
  const s=setup();
  const originals=JSON.parse(read('assets/sprites.json'));
  assert.equal(originals.length,224);
  for(const m of originals){
    const entry=s.asset(m.id);
    assert.equal(entry.image.src,'assets/'+m.id+'.png');
    assert.equal(entry.sheetScale,undefined);
    assert.equal(s.asset(m.id),entry);
  }
  assert.equal(s.images.length,224);
  assert.equal(s.scripts.length,0);
  const id='x001_xvmon', a=s.asset(id);
  assert.equal(s.images.length,225);
  assert.ok(a.image.src.startsWith('assets/hd/'+id+'.png'));
  assert.equal(s.scripts.length,1);
  assert.ok(s.scripts[0].src.startsWith('assets/hd/masks/'+id+'.js'));
  s.tick(31000);
  assert.equal(s.assets.size,224);
  assert.notEqual(s.asset(id),a);
});

test('판정표가 늦으면 해당 HD 칸만 축소해 캐시하고 도착 즉시 정확한 판정으로 바꾼다',()=>{
  const s=setup(), id='x001_xvmon', a=s.asset(id);
  assert.equal(s.spriteFrameGeometry(a,1).width,64);
  s.spriteFrameGeometry(a,1);
  assert.equal(s.draws,1);
  const script=s.scripts[0];
  vm.runInNewContext(read(script.src.split('?')[0]),{document:{currentScript:script}});
  script.onload();
  assert.ok(s.spriteFrameGeometry(a,1).width<64);
  for(let i=0;i<a.frames;i++)assert.ok(!s.spriteFrameGeometry(a,i).empty);
  assert.equal(s.draws,1);
  a.image.onerror();
  assert.ok(a.image.src.includes('retry=1'));
  a.image.onerror();
  assert.ok(a.failed);
});
