const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
// 옵션 창 소리 종류별 음량(형규 지정 2026-12-05): 종류별 음량(bus) → 전체 음량(master) → 스피커.
// 배경음 music · 효과음 sfx · 시스템음 ui. 발소리는 켜짐/꺼짐(켜면 효과음 음량). 단추·막대는 옵션 창처럼 나중에 그려져도 문서에서 받는다.
function setup(saved){
 const node=(kind)=>({kind,outs:[],gain:{value:1,cancelScheduledValues(){},setTargetAtTime(v){this.value=v;}},connect(n){this.outs.push(n);return n;},disconnect(){}});
 const sources=[];
 function AudioContext(){
  Object.assign(this,{state:'running',currentTime:0,sampleRate:32000,destination:node('destination')});
  this.createGain=()=>node('gain');
  this.createBufferSource=()=>{const s=Object.assign(node('source'),{playbackRate:{value:1},start(){this.started=true;},stop(){}});sources.push(s);return s;};
  this.createOscillator=()=>Object.assign(node('osc'),{frequency:{setValueAtTime(){},exponentialRampToValueAtTime(){}},start(){this.started=true;sources.push(this);},stop(){}});
  this.createStereoPanner=()=>Object.assign(node('pan'),{pan:{value:0}});
  this.decodeAudioData=async()=>({duration:1});
  this.resume=async()=>{};this.addEventListener=()=>{};
 }
 // 옵션 창에 그려지는 단추·막대 흉내: data-* 속성으로 찾는다
 const els=[];
 const el=(attrs)=>{const e={dataset:{},value:'',title:'',disabled:false,textContent:'',attrs,setAttribute(){},
  matches(q){return q.split(',').some(one=>{const m=/^\[data-([a-z-]+)\]$/.exec(one.trim());return !!m&&m[1] in this.attrs;});},closest(q){return this.matches(q)?this:null;}};
  for(const [k,v] of Object.entries(attrs))e.dataset[k.replace(/-([a-z])/g,(_,c)=>c.toUpperCase())]=v;els.push(e);return e;};
 const listeners={};
 const document={hidden:false,querySelector:()=>null,querySelectorAll:(q)=>els.filter(e=>e.matches(q)),addEventListener(t,f){(listeners[t]??=[]).push(f);}};
 const fire=(t,target)=>{for(const f of listeners[t]??[])f({target});};
 const store=new Map(saved===undefined?[]:[['champion-sound-v1',JSON.stringify(saved)]]);
 const files={SEQ_N_01:{src:'a',dur:42.6921,loop:[23.4,42.4]},UI_SE_005_1:{src:'b',dur:.2},TRAINING_SE_027_4:{src:'c',dur:.3},DIGI_SE_036_3:{src:'d',dur:.2},STRM_JINGLE_ME_S_011:{src:'e',dur:2}};
 const window={document,AudioContext,localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)},setTimeout:()=>0,ORIGINAL_SOUND_FILES:files,
  ORIGINAL_SOUND_CUES:{effects:{menu:'UI_SE_005_1',feed:'TRAINING_SE_027_4',medal:'STRM_JINGLE_ME_S_011'},sceneBgm:{title:'SEQ_N_01'}}};
 const ctx=vm.createContext({window,fetch:async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(8)}),Promise,Math,Number,JSON,Map,Set,Object,String});
 vm.runInContext(fs.readFileSync('web/game-audio.js','utf8'),ctx);
 const S=window.ChampSound;
 const unlock=()=>{for(const f of listeners.pointerdown??[])f({});};
 const flush=async()=>{for(let i=0;i<4;i++)await new Promise(r=>setImmediate(r));};
 // 옵션 창을 그린 것처럼 막대·글자·단추를 만들고 지금 설정을 채운다
 const panel=()=>{const p={};for(const k of ['volume','music','sfx','ui']){p[k]=el({'volume':k});p[k+'Out']=el({'volume-out':k});}
  p.toggle=el({'sound-toggle':''});p.reset=el({'sound-reset':''});p.steps=el({'footstep-toggle':''});S.refresh();return p;};
 const started=()=>sources.filter(s=>s.started);
 return {S,store,unlock,flush,started,panel,fire,el};
}
const pct=(p)=>[...['volume','music','sfx','ui'].map(k=>p[k].value),p.steps.textContent];
test('기본값과 예전 저장: 전체 40·배경음 50·효과음 100·시스템음 100·발소리 켜짐',()=>{
 assert.deepEqual(pct(setup().panel()),['40','50','100','100','발소리 켜짐']);
 assert.deepEqual(pct(setup({enabled:true,volume:.4,footsteps:false}).panel()),['40','50','100','100','발소리 꺼짐']);
 assert.deepEqual(pct(setup({volume:.7,music:.2,sfx:.6,ui:.3,footsteps:true}).panel()),['70','20','60','30','발소리 켜짐']);
 // 잠깐 있던 발소리 음량(steps): 0이면 꺼짐, 그 밖은 켜짐
 assert.deepEqual(pct(setup({volume:.4,music:.5,sfx:1,ui:1,steps:0}).panel()).at(-1),'발소리 꺼짐');
 assert.deepEqual(pct(setup({volume:.4,music:.5,sfx:1,ui:1,steps:.5}).panel()).at(-1),'발소리 켜짐');
});
test('원작 소리 이름으로 종류를 나눈다',()=>{
 const {S}=setup();
 assert.equal(S.kindOf('SEQ_N_01'),'music');assert.equal(S.kindOf('STRM_JINGLE_ME_S_011'),'music');
 assert.equal(S.kindOf('UI_SE_005_1'),'ui');assert.equal(S.kindOf('MENU_SE_078'),'ui');assert.equal(S.kindOf('MENU_LOOP_SE_012_2'),'ui');
 assert.equal(S.kindOf('TRAINING_SE_027_4'),'sfx');assert.equal(S.kindOf('HUNT_LOOP_DRAW_LOOP'),'sfx');assert.equal(S.kindOf('STRM_BATTLE_001'),'sfx');assert.equal(S.kindOf('DIGI_SE_102'),'sfx');
 assert.equal(S.kindOf('DIGI_SE_036_3','footstep'),'sfx'); // 발소리는 효과음 음량
 assert.equal(S.kindOf(null,'menu'),'ui');assert.equal(S.kindOf(null,'hit'),'sfx');
});
test('소리마다 자기 종류 음량을 거쳐 전체 음량으로 나간다',async()=>{
 const {S,unlock,flush,started}=setup({volume:.4,music:.5,sfx:.6,ui:.3});
 unlock();
 const via=async(go)=>{const before=started().length;go();await flush();const s=started()[before];assert.ok(s,'재생됨');const bus=s.outs[0];assert.equal(bus.outs[0].outs[0].kind,'destination');return bus.gain.value;};
 assert.equal(await via(()=>S.setBase('SEQ_N_01')),.5);
 assert.equal(await via(()=>S.play('feed')),.6);
 assert.equal(await via(()=>S.play('menu')),.3);
 assert.equal(await via(()=>S.play('footstep',{sound:'DIGI_SE_036_3'})),.6,'발소리는 효과음 음량');
 assert.equal(await via(()=>S.play('medal')),.5,'징글은 배경음');
});
test('옵션 막대를 움직이면 같은 종류 막대·글자가 맞춰지고 저장되며, 0이면 그 종류는 울리지 않고, 기본값 단추로 되돌린다',async()=>{
 const {S,store,unlock,flush,started,panel,fire}=setup();
 const a=panel(),b=panel(); // 같은 막대가 두 곳에 있어도
 unlock();
 a.sfx.value='25';fire('input',a.sfx);
 assert.equal(b.sfx.value,'25');assert.equal(a.sfxOut.textContent,'25%');assert.equal(b.sfx.title,'효과음 음량 25%');
 assert.equal(JSON.parse(store.get('champion-sound-v1')).sfx,.25);
 a.ui.value='0';fire('input',a.ui);
 S.play('menu');await flush();
 assert.equal(started().length,0,'시스템음 0');
 a.music.value='0';fire('input',a.music);
 S.setBase('SEQ_N_01');await flush();
 assert.equal(started().length,0,'배경음 0이면 곡을 틀지 않음');
 fire('click',a.steps);assert.equal(b.steps.textContent,'발소리 꺼짐');assert.equal(JSON.parse(store.get('champion-sound-v1')).footsteps,false);
 const n=started().length;S.play('footstep',{sound:'DIGI_SE_036_3'});await flush();assert.equal(started().length,n,'발소리 꺼짐');
 fire('click',a.reset);await flush();
 assert.deepEqual(pct(b),['40','50','100','100','발소리 켜짐']);
 assert.equal(started().length>=1,true,'기본값으로 돌아오면 곡이 다시 나온다');
 fire('click',a.toggle);assert.equal(a.toggle.textContent,'소리 꺼짐');assert.equal(JSON.parse(store.get('champion-sound-v1')).enabled,false);
});
test('옵션 창은 네 종류 음량과 소리 켜기·기본값·발소리 켜짐/꺼짐·물결 효과를 그린다',()=>{
 const game=fs.readFileSync('web/game.js','utf8'),html=fs.readFileSync('web/index.html','utf8');
 const a=game.indexOf('  function openOptions(){'),b=game.indexOf('\n  }\n',a);
 const src=game.slice(game.indexOf('  const OPTION_SOUNDS='),b);
 for(const k of ['volume','music','sfx','ui'])assert.match(src,new RegExp(`\\['${k}',`));
 assert.ok(!src.includes("['steps',"),'발소리는 막대가 아니라 켜짐/꺼짐');
 for(const attr of ['data-sound-toggle','data-sound-reset','data-footstep-toggle','data-liquid-toggle','data-volume=','data-volume-out='])assert.ok(src.includes(attr),attr);
 // 타이틀, 사육장·사냥 하단, 상점·배틀 등 공용 창에서 같은 옵션 창을 연다.
 for (const host of ['id="title-options"', 'class="world-bottom"', '<dialog id="modal"']) {
  assert.ok(html.split('\n').some(line=>line.includes(host)&&line.includes('data-open-options')),host);
 }
 assert.ok(!html.includes('data-sound-toggle'),'장면별 음소거 단추 없음');
 assert.equal((game.match(/data-sound-toggle/g)||[]).length,1);
 assert.ok(!/type="range"[^>]*data-(sound|music)-volume|data-(sound|music)-volume/.test(html));
});

test('옵션은 기존 메뉴와 배경곡을 유지하고 열 때마다 같은 창에 저장된 설정을 채운다',()=>{
 const game=fs.readFileSync('web/game.js','utf8');
 const src=game.slice(game.indexOf('  const optionsDialog ='),game.indexOf("  document.addEventListener('click'",game.indexOf('  function openOptions(){')));
 const panel={childElementCount:0,querySelector:()=>null}, dialog={
  open:false,addEventListener(){},querySelector:()=>panel,showModal(){this.open=true;}
 };
 let refresh=0, sync=0;
 // #modal, showModal, 음악 변경 함수에는 접근할 필요가 없다.
 const ctx=vm.createContext({$:id=>{assert.equal(id,'#options-dialog');return dialog;},hunt:null,
  window:{HuntLiquid:{sync(){sync++;}}},ChampSound:{refresh(){refresh++;}}});
 vm.runInContext(src,ctx);
 ctx.openOptions();
 assert.equal(dialog.open,true);
 assert.equal((panel.innerHTML.match(/data-volume="/g)||[]).length,4);
 panel.childElementCount=1;
 dialog.open=false;
 ctx.openOptions();
 assert.equal(dialog.open,true);
 assert.equal(refresh,2);
 assert.equal(sync,2);
});
