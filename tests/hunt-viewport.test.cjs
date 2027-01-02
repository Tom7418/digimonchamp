'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
test('사냥터 카메라 밖의 물체만 생략하고 반전된 가장자리 물체는 그린다',()=>{
  const src=fs.readFileSync('web/game.js','utf8');
  const noop=()=>{};let count=0;
  const env=vm.createContext({hunt:{zoom:2,cam:{x:100,y:100}},ctx:{save:noop,restore:noop,translate:noop,scale:noop,drawImage(){count++}}});
  vm.runInContext(src.slice(src.indexOf('  function drawHuntObject('),src.indexOf('  function huntMapImage(')),env);
  const layer={img:{complete:true,naturalWidth:20},data:{ox:0,oy:0,w:20,h:20,seqs:{}}};
  for(const o of [[79,120],[120,79],[581,120],[120,381],[99,120,0,true]])env.drawHuntObject(layer,o,0);
  assert.equal(count,0);
  for(const o of [[81,120],[120,81],[581,120,0,true],[120,379]])env.drawHuntObject(layer,o,0);
  assert.equal(count,4);
});

test('화면 밖에서도 자세·HP 보간을 유지하고 카메라 안으로 들어온 종만 한 번 등록한다',()=>{
 const src=fs.readFileSync('web/game.js','utf8');
 const begin=src.indexOf('    const left = hunt.cam?.x',src.indexOf('  function drawHunt(t, dt)'));
 const end=src.indexOf('    for (const f of hunt.fx)',begin);
 const w={id:'A',x:900,y:100,hp:4,max:7};
 const hunt={cam:{x:0,y:0},zoom:2,wilds:[w],traps:[],health:{sample(){samples++},draw(){}}};
 let samples=0,draws=0,met=0,frames=0;
 const noop=()=>{};
 const env=vm.createContext({hunt,dt:1/60,t:0,save:{},HUNT_SPRITE_SCALE:1,meta:new Map(),spriteFrames:new Map(),
  C:{getSpecies:id=>({id}),markMet:s=>{met++;return s},ropeDamage:()=>1,ropeStartleLift:()=>0},SPRITE_BY_NAME:{A:'a'},
  animations:{movement(){return {frame:++frames}}},wildPose:noop,huntObjectsFor:noop,footprint:()=>10,
  ctx:new Proxy({},{get:()=>noop}),body(){draws++},ropeColor:noop,ropeArt:null,ropeTrail:()=>null,ropeLook:()=>null,huntEquipmentArt:{drawTrap:noop}});
 vm.runInContext('function draw(){'+src.slice(begin,end)+'}',env);
 env.draw();
 assert.deepEqual([draws,samples,met,env.spriteFrames.get(w).frame],[0,1,0,1]);
 w.bound=1;env.draw();w.bound=0;w.trapped={};hunt.traps.push(w.trapped);env.draw();w.trapped=null;
 assert.equal(draws,2);
 w.x=481;env.draw();assert.equal(draws,3);assert.equal(met,0);
 hunt.cam.x=300;env.draw();env.draw();
 assert.deepEqual([draws,samples,met,frames],[5,1,1,6]);
});
