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
