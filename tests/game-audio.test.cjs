const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
// 배경음 음량(형규 지정 2026-12-05): 배경곡은 musicBus(배경음 음량)를 거쳐 master(전체 음량)로, 효과음은 master로 바로 간다.
function setup(saved){
 const node=(kind)=>({kind,outs:[],gain:{value:1,target:null,cancelScheduledValues(){},setTargetAtTime(v){this.target=v;this.value=v;}},connect(n){this.outs.push(n);return n;},disconnect(){}});
 const sources=[];
 function AudioContext(){
  Object.assign(this,{state:'running',currentTime:0,sampleRate:32000,destination:node('destination')});
  this.createGain=()=>node('gain');
  this.createBufferSource=()=>{const s=Object.assign(node('source'),{playbackRate:{value:1},start(){this.started=true;},stop(){}});sources.push(s);return s;};
  this.createStereoPanner=()=>Object.assign(node('pan'),{pan:{value:0}});
  this.decodeAudioData=async()=>({duration:42.7});
  this.resume=async()=>{};this.addEventListener=()=>{};
 }
 const listeners={},els={};
 const el=(attrs)=>({...attrs,value:'',title:'',disabled:false,textContent:'',handlers:{},setAttribute(){},addEventListener(t,f){(this.handlers[t]??=[]).push(f);},fire(t){for(const f of this.handlers[t]??[])f({});}});
 els.toggles=[el({}),el({})];els.volumes=[el({id:'sound-volume'}),el({})];els.music=[el({id:'music-volume'}),el({})];
 const store=new Map(saved===undefined?[]:[['champion-sound-v1',JSON.stringify(saved)]]);
 const document={hidden:false,querySelectorAll:(q)=>({'[data-sound-toggle]':els.toggles,'[data-sound-volume]':els.volumes,'[data-music-volume]':els.music,'[data-footstep-toggle]':[]})[q]??[],querySelector:()=>null,
  addEventListener(t,f){(listeners[t]??=[]).push(f);}};
 const window={document,AudioContext,localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)},setTimeout:()=>0,
  ORIGINAL_SOUND_FILES:{SEQ_N_01:{src:'assets/audio/SEQ_N_01.mp3',dur:42.6921,loop:[23.4,42.4]},SE_MENU:{src:'assets/audio/SE_MENU.mp3',dur:.2}},
  ORIGINAL_SOUND_CUES:{effects:{menu:'SE_MENU'},sceneBgm:{title:'SEQ_N_01'}}};
 const ctx=vm.createContext({window,fetch:async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(8)}),Promise,Math,Number,JSON,Map,Set,Object,String});
 vm.runInContext(fs.readFileSync('web/game-audio.js','utf8'),ctx);
 const unlock=()=>{for(const f of listeners.pointerdown??[])f({});};
 const flush=()=>new Promise(r=>setImmediate(r));
 return {S:window.ChampSound,els,store,unlock,flush,sources};
}
test('배경음 기본 50%: 처음 시작·예전 저장(music 없음)은 50%, 저장한 값은 그대로',()=>{
 assert.deepEqual(setup().els.music.map(e=>e.value),['50','50']);
 assert.deepEqual(setup({enabled:true,volume:.4,footsteps:true}).els.music.map(e=>e.value),['50','50']);
 const s=setup({volume:.7,music:.2});
 assert.deepEqual(s.els.music.map(e=>e.value),['20','20']);assert.deepEqual(s.els.volumes.map(e=>e.value),['70','70']);
});
test('배경곡은 배경음 음량을 거쳐 전체 음량으로, 효과음은 전체 음량으로 바로 나간다',async()=>{
 const {S,unlock,flush,sources}=setup();
 unlock();S.setBase('SEQ_N_01');await flush();await flush();
 const music=sources.find(s=>s.started);assert.ok(music,'타이틀 곡 재생');
 const bus=music.outs[0];assert.equal(bus.kind,'gain');assert.equal(bus.gain.value,.5);
 const master=bus.outs[0];assert.equal(master.outs[0].kind,'destination');
 S.play('menu');await flush();await flush();
 const effect=sources.filter(s=>s.started).at(-1);assert.notEqual(effect,music);
 assert.equal(effect.outs[0],master,'효과음은 배경음 음량을 거치지 않는다');
});
test('어느 막대를 움직여도 같은 종류 막대가 함께 맞춰지고 저장되며, 배경음 0이면 곡을 틀지 않는다',async()=>{
 const {S,els,store,unlock,flush,sources}=setup();
 unlock();
 els.music[1].value='30';els.music[1].fire('input'); // 타이틀 쪽 막대
 assert.equal(els.music[0].value,'30');assert.equal(els.music[0].title,'배경음 음량 30%');
 assert.equal(JSON.parse(store.get('champion-sound-v1')).music,.3);
 els.volumes[0].value='25';els.volumes[0].fire('input');
 assert.equal(els.volumes[1].value,'25');assert.equal(JSON.parse(store.get('champion-sound-v1')).volume,.25);
 els.music[0].value='0';els.music[0].fire('input');
 S.setBase('SEQ_N_01');await flush();await flush();
 assert.equal(sources.filter(s=>s.started).length,0);
 els.music[0].value='40';els.music[0].fire('input');await flush();await flush();
 assert.equal(sources.filter(s=>s.started).length,1,'배경음을 다시 올리면 곡이 다시 나온다');
});
