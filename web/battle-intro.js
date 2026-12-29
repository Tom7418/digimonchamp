'use strict';
// 배틀 시작·끝 연출 (원본 overlay9_19 배틀 단계 0x2111498).
// 시작: 1단계 0x21132f0(창 열림) → 2단계 0x21136dc(카메라가 우리 편 → 상대 → 가운데, 한 마리씩 빛 소환) → READY! → FIGHT!(전투 시작).
// 끝: 4단계 0x2114004(FINISH!/TIME UP!) → 5단계(WIN!/LOSE!). 전광판 상태는 0x211b624, 중계 줄은 0x211bb6c.
// 시간은 모두 원본 프레임(60분의 1초). 화면 위치·크기는 웹판에 맞춘 값이다.
(function(root){
  const F=60;
  const teamLabel=(n)=>/팀$/.test(n||'')?n:`${n||'상대'}팀`;

  /** 53×9 점 전광판. 원본 0x211b0b4(줄 단위로 비트맵을 옮김)·0x211af40(판 높이를 1/3씩 따라감). */
  function createBoard(data){
    let word=null,rows=0,cols=0,open=0,target=0,flash=0;
    return {
      show(key,{instant=false}={}){word=data.words[key]||null;rows=0;cols=0;target=1;if(instant)open=1;},
      reveal(r,c){rows=Math.min(9,r);cols=Math.min(27,c);},
      clear(){word=null;target=0;},
      set flash(v){flash=v;}, get flash(){return flash;},
      tick(frames){for(let i=0;i<frames;i++){const d=target-open;open=Math.abs(d)<=0.1?target:open+d/3;}},
      get visible(){return open>0.01;},
      draw(ctx,img,cx,cy,scale){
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
        }
        ctx.restore();
      },
    };
  }

  /**
   * opts: {mode:'full'|'short', mapId, teams:[{name, ids:[unitId], names:[string]}×2]}
   * 상태: hidden(id) 아직 소환 전 / popups() 빛 소환 효과 / camera() 카메라 목표 / ticker 중계 줄 / started(FIGHT 시작=전투 진행) / done
   */
  root.createBattleIntro=function(opts){
    const data=opts.data||root.BATTLE_INTRO_DATA;
    const full=opts.mode!=='short';
    const board=createBoard(data);
    const [own,foe]=opts.teams;
    const P=data.popup,popupLen=P.frames*P.ticks,appearAt=P.appear*P.ticks;
    // 1단계: 12프레임 대기 → 창 열림(0x2112ab8) → 8프레임. 2단계 시작 프레임
    const P2=full?40:0;
    const spawn=new Map();
    let t=P2+8;
    if(full){
      own.ids.forEach((id)=>{t+=12;spawn.set(id,t);});
      const foeCam=t+70;t=foeCam;
      foe.ids.forEach((id)=>{t+=12;spawn.set(id,t);});
      var cams=[[P2+8,0],[foeCam,1],[t+70,null]];
      t+=70+110;
    }
    const ready=full?t:0, fight=ready+8+9+30;
    const end=fight+10+16+8;
    // 중계 줄 (0x211beb0: 팀 이름 30 · 디지몬 90 · 상대 팀 40 · 상대 디지몬 150 → 맵별 표)
    const lines=[];
    if(full){
      let at=P2;
      const add=(text,n,team)=>{lines.push({at,text,team});at+=n;};
      add(teamLabel(own.name),30,0);add(own.names.join(', '),90,0);
      add(teamLabel(foe.name),40,1);add(foe.names.join(', '),150,1);
      for(const [text,n] of data.maps[String(opts.mapId)]||[])add(text,n,null);
      lines.push({at,text:null});
    }
    let f=0,skipped=false,lastFlash=-1,startedOnce=false;
    const api={
      board,
      get frame(){return f;},
      get started(){return f>=fight;},
      get done(){return f>=end&&!board.visible&&!api.ticker;},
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
        let team=undefined;for(const [at,k] of cams)if(f>=at)team=k;
        return team===undefined?null:team;
      },
      get ticker(){
        if(skipped||!lines.length)return null;
        let cur=null;for(const l of lines)if(f>=l.at)cur=l;
        return cur?.text?cur:null;
      },
      /** 맨 처음 FIGHT!가 시작된 프레임에만 true (배틀 스타트! 기록용) */
      takeStart(){if(f>=fight&&!startedOnce){startedOnce=true;return true;}return false;},
      skip(){if(f>=fight)return;skipped=true;f=fight;board.show('FIGHT',{instant:true});},
      tick(dt){
        const before=f;f+=dt*F;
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
        return lastFlash;
      },
    };
    if(!full)board.show('READY');
    return api;
  };

  /**
   * 끝 연출. opts: {timeUp, winner(0|1|null), teams, elapsed(초), mode}
   * 원본 4단계: FINISH!/TIME UP!(상태 10~13: 바로 열림, 프레임마다 2줄, 45프레임 유지) → 120프레임 뒤 5단계 WIN!/LOSE!.
   * 중계 0x211c234: 시간 초과면 판정 줄, 쓰러뜨렸으면 경과 시간 15초 단위(+0xf70 = 프레임÷900, 최대 7)로 문장이 다르다.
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
    const lines=[];let at=0;for(const [text,n] of script){lines.push({at,text,team:text.includes(W)?w:text.includes(L)?1-w:null});at+=n;}
    const resultAt=120, resultWord=w===0?'WIN':w===1?'LOSE':null;
    const end=Math.max(resultWord?resultAt+9+60:resultAt,opts.timeUp?Math.min(at,resultAt+9+60+120):0);
    let f=0;
    board.show(opts.timeUp?'TIMEUP':'FINISH',{instant:true});
    return {
      board,
      get done(){return f>=end;},
      get ticker(){let cur=null;for(const l of lines)if(f>=l.at)cur=l;return cur;},
      skip(){f=end;},
      tick(dt){
        const before=f;f+=dt*F;const n=Math.floor(f)-Math.floor(before);
        if(f<resultAt){
          board.reveal(Math.floor(f*2),27);
          if(f>=5+45)board.clear();
        }else if(resultWord){
          if(before<resultAt)board.show(resultWord);
          board.reveal(Math.floor((f-resultAt)*2),27);
        }
        board.tick(Math.max(0,n));
      },
    };
  };
})(typeof window!=='undefined'?window:globalThis);
