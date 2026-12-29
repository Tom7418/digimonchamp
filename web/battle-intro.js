'use strict';
// 배틀 시작·끝 연출 (원본 overlay9_19 배틀 단계 0x2111498).
// 시작: 1단계 0x21132f0(창 열림) → 2단계 0x21136dc(카메라가 우리 편 → 상대 → 가운데, 한 마리씩 빛 소환) → READY! → FIGHT!(전투 시작).
// 끝: 4단계 0x2114004(FINISH!/TIME UP!) → 5단계(WIN!/LOSE!). 전광판 상태는 0x211b624, 중계 줄은 0x211bb6c.
// 시간은 원본 프레임(60분의 1초). 웹판 조정(형규 지정 2026-12-29): 중계는 경기장 위 기록 글상자(#battle-announce)에 최대 3줄로 보이고,
// 한 줄을 읽을 시간을 주며, 중계가 끝난 뒤 READY!, 「배틀 스타트!」와 함께 FIGHT!가 나온다. 점 전광판에는 READY!·FIGHT!·FINISH! 같은 단어만.
(function(root){
  const F=60;
  const teamLabel=(n)=>/팀$/.test(n||'')?n:`${n||'우리'}팀`;
  /** 한 줄을 보이는 프레임: 원본 값과 읽는 시간(75 + 글자당 4프레임) 중 긴 쪽 (웹판, 형규 지적 '후딱 넘어간다') */
  const readFrames=(text,n)=>Math.max(n,75+4*[...String(text)].length);

  /** 전광판. 점 글씨 53×9(원본 0x211b0b4 줄 단위 복사) 또는 중계 글 3줄. 판 높이는 남은 차이의 1/3씩 따라간다(0x211af40). */
  function createBoard(data){
    let word=null,rows=0,cols=0,open=0,target=0,flash=0,lines=null;
    return {
      show(key,{instant=false}={}){word=data.words[key]||null;lines=null;rows=0;cols=0;target=1;if(instant)open=1;},
      text(list){word=null;lines=list;target=1;},
      reveal(r,c){rows=Math.min(9,r);cols=Math.min(27,c);},
      clear(){word=null;lines=null;target=0;},
      set flash(v){flash=v;}, get flash(){return flash;},
      tick(frames){for(let i=0;i<frames;i++){const d=target-open;open=Math.abs(d)<=0.1?target:open+d/3;}},
      get visible(){return open>0.01;},
      get lines(){return lines;},
      draw(ctx,img,cx,cy,scale,font){
        if(open<=0.01)return;
        const b=data.board,h=b.h*open*scale,w=b.w*scale;
        ctx.save();ctx.imageSmoothingEnabled=false;
        if(img?.complete&&img.naturalWidth)ctx.drawImage(img,b.x,b.y,b.w,b.h,Math.round(cx-w/2),Math.round(cy-h/2),Math.round(w),Math.max(1,Math.round(h)));
        else{ctx.fillStyle='#000';ctx.fillRect(cx-w/2,cy-h/2,w,h);}
        if(word&&open>0.6){
          // 원본 점 간격 4픽셀(0x4000), 점 3×3(obj_battle_001~006), 격자 가운데 맞춤(0x211aa90: 화면 가운데 −0x6a)
          ctx.fillStyle=data.colors[word.color];
          const gx=cx-106*scale,gy=cy-18*scale;
          for(let r=0;r<rows;r++)for(let c=0;c<53;c++){
            if(word.rows[r][c]!=='1')continue;
            if(cols<27&&Math.abs(c-26)>cols)continue; // FIGHT!는 가운데에서 좌우로 펼쳐진다(0x211ba08)
            ctx.fillRect(Math.round(gx+c*4*scale),Math.round(gy+r*4*scale),Math.ceil(3*scale),Math.ceil(3*scale));
          }
        }else if(lines&&open>0.6){
          // 중계 글 (웹판): 판 안쪽 검은 칸에 최근 3줄, 새 줄이 아래. 우리 팀 줄은 파랑, 상대 줄은 빨강, 그 밖은 전광판 노랑
          const lh=Math.round(14.5*scale),size=Math.round(11.5*scale);
          ctx.font=`bold ${size}px ${font||'sans-serif'}`;ctx.textAlign='center';ctx.textBaseline='middle';
          const top=cy-lh;
          const off=3-lines.length;
          lines.forEach((l,i)=>{
            const newest=i===lines.length-1;
            ctx.globalAlpha=newest?1:.5;
            ctx.fillStyle=l.team===0?'#8fd8ff':l.team===1?'#ff9a8a':'#ffe36a';
            ctx.fillText(l.text,cx,Math.round(top+(i+off)*lh),w*0.84);
          });
          ctx.globalAlpha=1;
        }
        ctx.restore();
      },
    };
  }
  /** 중계 줄 목록 → 프레임 f에 보일 최근 3줄 */
  function recent(lines,f){
    const shown=lines.filter(l=>f>=l.at);
    return shown.length?shown.slice(-3):null;
  }

  /**
   * opts: {mode:'full'|'short', mapId, teams:[{name, ids:[unitId], names:[string]}×2]}
   * 상태: hidden(id) 아직 소환 전 / popups() 빛 소환 효과 / camera() 카메라 목표 / started(FIGHT 시작=전투 진행) / done
   */
  /** 시작 연출 재생 배율 (형규 지정 2026-12-29: 지금 속도의 1.2배). 소환·카메라·중계·READY/FIGHT가 모두 같은 배율로 빨라진다 */
  root.BATTLE_INTRO_SPEED=1.2;
  root.createBattleIntro=function(opts){
    const data=opts.data||root.BATTLE_INTRO_DATA;
    const full=opts.mode!=='short';
    const board=createBoard(data);
    const [own,foe]=opts.teams;
    const P=data.popup,popupLen=P.frames*P.ticks,appearAt=P.appear*P.ticks;
    // 1단계: 12프레임 대기 → 창 열림(0x2112ab8) → 8프레임. 2단계 시작 프레임
    const P2=full?40:0;
    const spawn=new Map(),lines=[];
    let cams=[],ready=0;
    if(full){
      let t=P2+8;
      own.ids.forEach((id)=>{t+=12;spawn.set(id,t);});
      const foeCam=t+70;t=foeCam;
      foe.ids.forEach((id)=>{t+=12;spawn.set(id,t);});
      // 중계 줄 (0x211beb0: 팀 이름 30 · 디지몬 90 · 상대 팀 40 · 상대 디지몬 150 → 맵별 표). 상대 팀 줄은 카메라가 상대로 갈 때 시작
      let at=P2;
      const add=(text,n,team)=>{lines.push({at,text,team});at+=readFrames(text,n);};
      add(teamLabel(own.name),30,0);add(own.names.join(', '),90,0);
      const foeLine=Math.max(at,foeCam);
      // 우리 편 줄이 길어 상대 차례가 늦어지면 상대 소환도 그만큼 늦춘다
      const delay=foeLine-foeCam;
      if(delay>0)for(const id of foe.ids)spawn.set(id,spawn.get(id)+delay);
      t+=delay;at=foeLine;
      cams=[[P2+8,0],[foeCam+delay,1],[t+70,null]];
      add(teamLabel(foe.name),40,1);add(foe.names.join(', '),150,1);
      for(const [text,n] of data.maps[String(opts.mapId)]||[])add(text,n,null);
      // READY!는 카메라가 가운데로 돌아와 110프레임 지난 뒤, 그리고 중계가 다 끝난 뒤
      ready=Math.max(t+70+110,at);
    }
    const fight=ready+8+9+30, end=fight+10+16+8;
    let f=0,skipped=false,startedOnce=false;
    const api={
      board,
      get frame(){return f;},
      get started(){return f>=fight;},
      get done(){return f>=end&&!board.visible;},
      get curtain(){return full&&!skipped?Math.max(0,Math.min(1,(f-12)/20)):1;},
      hidden(id){const s=spawn.get(id);return s!==undefined&&!skipped&&f<s+appearAt;},
      popups(){
        if(skipped)return [];
        const out=[];
        for(const [id,s] of spawn)if(f>=s&&f<s+popupLen)out.push({id,frame:Math.floor((f-s)/P.ticks)});
        return out;
      },
      /** 카메라 목표 팀(0 우리 편, 1 상대, null 전체). 원본 0x2133610 화면 중심 표 */
      camera(){
        if(!full||skipped)return null;
        let team=null;for(const [at,k] of cams)if(f>=at)team=k;
        return team;
      },
      /** 지금 전광판에 보이는 중계 줄 (시험·기록용) */
      get lines(){return full&&!skipped&&f<fight?recent(lines,f):null;},
      /** FIGHT!가 시작된 첫 프레임에만 true (「배틀 스타트!」 기록용, 원본 txt_list 1850) */
      takeStart(){if(f>=fight&&!startedOnce){startedOnce=true;return true;}return false;},
      skip(){if(f>=fight)return;skipped=true;f=fight;board.show('FIGHT',{instant:true});},
      tick(dt){
        const before=f;f+=dt*F*(f<fight?(opts.speed??root.BATTLE_INTRO_SPEED):1);
        const n=Math.floor(f)-Math.floor(before);
        // READY! (상태 1~3): 8프레임 뒤 한 줄씩(0x2133780=1) 9줄, 30프레임 유지
        if(f>=ready&&f<fight){
          if(before<ready)board.show('READY');
          board.reveal(Math.max(0,Math.floor(f-ready-8)),27);
        }
        // FIGHT! (상태 4~7): 프레임마다 3칸씩(0x213378c) 가운데에서 펼침, 16프레임 동안 화면 번쩍, 지우고 8프레임
        if(f>=fight&&f<end){
          if(before<fight)board.show('FIGHT');
          const k=f-fight;
          board.reveal(9,Math.floor(k*3));
          const fk=Math.floor(k-10);
          board.flash=fk>=0&&fk<8&&(fk===1||fk===2||fk===5||fk===6)?1:0;
          if(k>=10+16)board.clear();
        }
        if(f>=end)board.flash=0;
        board.tick(Math.max(0,n));
      },
    };
    if(!full)board.show('READY');
    return api;
  };

  /**
   * 끝 연출. opts: {timeUp, winner(0|1|null), teams, elapsed(초)}
   * 원본 4단계: FINISH!/TIME UP!(상태 10~13: 바로 열림, 프레임마다 2줄, 45프레임 유지) → 5단계 WIN!/LOSE!.
   * 중계 0x211c234: 시간 초과면 판정 줄, 쓰러뜨렸으면 경과 시간 15초 단위(+0xf70 = 프레임÷900, 최대 7)로 문장이 다르다.
   * 웹판: 글자 단어 → 중계 3줄 → WIN!/LOSE! 순서로 같은 전광판에 보인다.
   */
  root.createBattleOutro=function(opts){
    const data=opts.data||root.BATTLE_INTRO_DATA;
    const board=createBoard(data);
    const own=opts.teams[0],foe=opts.teams[1];
    const w=opts.winner, W=w===1?teamLabel(foe.name):teamLabel(own.name), L=w===1?teamLabel(own.name):teamLabel(foe.name);
    const multi=(w===1?foe:own).ids.length>1;
    const bucket=Math.min(7,Math.floor((opts.elapsed||0)*F/900));
    let script;
    if(opts.timeUp)script=[['이런! 여기서 시간초과!',90],['서로 쓰러뜨릴 수가 없었습니다.',110],['판정 결과는…',140],...(w===null?[]:[[`${W}의 승리!`,30]])];
    else if(bucket<2)script=multi?[['아앗!',30],['허무한 게임입니다!',30],[`승자는 ${W}!`,30]]:[['끝났습니다!',30],['압도적인 힘!',30],[`${W.replace(/팀$/,'')}는 앞으로 주목받을 것입니다!`,30]];
    else if(bucket<4)script=[['이것이 마지막입니다!',30],[`승자는 ${W}!`,30]];
    else if(bucket<6)script=multi?[[`${L} 다운!`,30],[`${W}의 승리!`,30],['훌륭한 팀웍이었습니다!',30]]:[[`${W}의 승리!`,30],['멋진 시합이었습니다!',30]];
    else script=[['최후의 일격이 들어갔습니다!',30],['드디어 결판이 났습니다.',30],[`${W}의 승리!`,30]];
    const wordEnd=5+45, lines=[];
    let at=20; // 중계는 FINISH!가 뜨고 곧 시작해 WIN!/LOSE!까지 이어진다
    for(const [text,n] of script){lines.push({at,text,team:w!==null&&text.includes(W)?w:w!==null&&text.includes(L)?1-w:null});at+=readFrames(text,n);}
    const resultAt=Math.max(at,120+9), resultWord=w===0?'WIN':w===1?'LOSE':null;
    const end=(resultWord?resultAt+9+60:resultAt)+30;
    let f=0;
    board.show(opts.timeUp?'TIMEUP':'FINISH',{instant:true});
    return {
      board,
      get done(){return f>=end;},
      get lines(){return recent(lines,f);},
      skip(){f=end;},
      tick(dt){
        const before=f;f+=dt*F;const n=Math.floor(f)-Math.floor(before);
        if(f<wordEnd)board.reveal(Math.floor(f*2),27);
        else if(f<wordEnd+1)board.clear();
        else if(f<resultAt){if(board.visible&&f>=wordEnd)board.clear();}
        else if(resultWord){
          if(before<resultAt)board.show(resultWord);
          board.reveal(Math.floor((f-resultAt)*2),27);
        }
        board.tick(Math.max(0,n));
      },
    };
  };
})(typeof window!=='undefined'?window:globalThis);
