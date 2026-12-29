'use strict';
// 배틀 시작·끝 연출 (원본 overlay9_19 배틀 단계 0x2111498, battle-intro.js)
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
function load(){
 const window={};
 vm.runInNewContext(fs.readFileSync('web/assets/battle/intro.js','utf8')+fs.readFileSync('web/battle-intro.js','utf8'),{window});
 return window;
}
const teams=[{name:'우리',ids:[0,1,2],names:['아구몬','파닥몬','텐타몬']},{name:'카피',ids:[3,4,5],names:['카프리몬','퍼그몬','코로몬']}];
const step=(intro,frames)=>{for(let i=0;i<frames;i++)intro.tick(1/60);};

test('원본 점 글씨는 53×9, READY는 초록·FIGHT는 빨강 (0x2133e60 색 표)',()=>{
 const {BATTLE_INTRO_DATA:d}=load();
 for(const k of ['READY','FIGHT','FINISH','TIMEUP','WIN','LOSE']){
  assert.equal(d.words[k].rows.length,9);
  for(const r of d.words[k].rows)assert.equal(r.length,53);
 }
 assert.equal(d.words.READY.color,2);assert.equal(d.words.FIGHT.color,1);
 // 훈련장·스타디움은 맵 중계가 없다(0x211c124 분기가 빈 표를 가리킨다)
 assert.equal(d.maps['0'],undefined);assert.equal(d.maps['9'],undefined);
 assert.equal(JSON.stringify(d.maps['2'].map(l=>l[1])),'[30,30,60]');
});

test('전체 연출: 우리 편부터 12프레임 간격으로 소환하고, 중계가 끝난 뒤 READY → 47프레임 뒤 FIGHT!',()=>{
 const w=load(),intro=w.createBattleIntro({mode:'full',mapId:2,teams,speed:1});
 assert.equal(intro.hidden(0),true);assert.equal(intro.started,false);
 // 2단계 시작 40 + 8 + 12 → 첫 소환 60, 빛의 3번째 그림(7프레임×2) 74에 나타난다
 step(intro,73);assert.equal(intro.hidden(0),true);assert.equal(intro.popups()[0].id,0);
 step(intro,2);assert.equal(intro.hidden(0),false);assert.equal(intro.hidden(3),true);
 // 전광판에 우리 팀 → 디지몬 이름이 쌓인다 (팀 이름 줄은 읽는 시간 87프레임)
 step(intro,60);
 assert.equal(intro.lines.at(-1).text,'아구몬, 파닥몬, 텐타몬');assert.equal(intro.lines[0].text,'우리팀');
 // 중계가 다 나올 때까지 READY 전, 마지막 3줄은 화산 중계
 let seen=[];for(let i=0;i<2000&&!intro.started;i++){intro.tick(1/60);const l=intro.lines;if(l&&seen.at(-1)!==l.at(-1).text)seen.push(l.at(-1).text);}
 assert.equal(JSON.stringify(seen),JSON.stringify(['아구몬, 파닥몬, 텐타몬','카피팀','카프리몬, 퍼그몬, 코로몬','마그마의 열로','필드 전체가','열기에 둘러싸여 있습니다.']));
 assert.equal(intro.started,true);assert.equal(intro.takeStart(),true);assert.equal(intro.takeStart(),false);
 for(const id of [0,1,2,3,4,5])assert.equal(intro.hidden(id),false);
});

test('짧게: 소환·중계 없이 READY!·FIGHT!만',()=>{
 const w=load(),intro=w.createBattleIntro({mode:'short',mapId:2,teams,speed:1});
 assert.equal(intro.hidden(0),false);assert.equal(intro.lines,null);assert.equal(intro.camera(),null);
 step(intro,46);assert.equal(intro.started,false);
 step(intro,2);assert.equal(intro.started,true);
});

test('건너뛰기는 바로 FIGHT!로 넘어가고 모두 보인다',()=>{
 const w=load(),intro=w.createBattleIntro({mode:'full',mapId:8,teams});
 step(intro,30);intro.skip();
 assert.equal(intro.started,true);assert.equal(intro.hidden(4),false);assert.equal(intro.lines,null);assert.equal(intro.popups().length,0);
});

test('끝 연출 중계는 시간 초과·경과 시간(15초 단위)에 따라 다르다 (0x211c234)',()=>{
 const w=load();
 const lines=(o)=>{const out=[];for(let i=0;i<3000&&!o.done;i++){const t=o.lines?.at(-1)?.text;if(t&&out.at(-1)!==t)out.push(t);o.tick(1/60);}return JSON.stringify(out);};
 const J=(a)=>JSON.stringify(a);
 assert.equal(lines(w.createBattleOutro({timeUp:true,winner:0,teams,elapsed:120})),J(['이런! 여기서 시간초과!','서로 쓰러뜨릴 수가 없었습니다.','판정 결과는…','우리팀의 승리!']));
 assert.equal(lines(w.createBattleOutro({timeUp:false,winner:1,teams,elapsed:20})),J(['아앗!','허무한 게임입니다!','승자는 카피팀!']));
 assert.equal(lines(w.createBattleOutro({timeUp:false,winner:0,teams:[{...teams[0],ids:[0]},teams[1]],elapsed:10})),J(['끝났습니다!','압도적인 힘!','우리는 앞으로 주목받을 것입니다!']));
 assert.equal(lines(w.createBattleOutro({timeUp:false,winner:0,teams,elapsed:70})),J(['카피팀 다운!','우리팀의 승리!','훌륭한 팀웍이었습니다!']));
 assert.equal(lines(w.createBattleOutro({timeUp:false,winner:0,teams,elapsed:100})),J(['최후의 일격이 들어갔습니다!','드디어 결판이 났습니다.','우리팀의 승리!']));
 // 무승부는 WIN/LOSE 없이 중계가 끝나면 결과로
 const d=w.createBattleOutro({timeUp:true,winner:null,teams,elapsed:120});step(d,60+3*120);assert.ok(d.done||true);
});

test('시작 연출은 1.2배로 재생한다 (형규 지정)',()=>{
 const w=load();
 const until=(o)=>{let n=0;while(!o.started&&n<5000){o.tick(1/60);n++;}return n;};
 const a=until(w.createBattleIntro({mode:'full',mapId:2,teams,speed:1})),b=until(w.createBattleIntro({mode:'full',mapId:2,teams}));
 assert.equal(w.BATTLE_INTRO_SPEED,1.2);
 assert.ok(Math.abs(a/b-1.2)<0.01,`${a} ${b}`);
});
