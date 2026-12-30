'use strict';
// 원본 NANR의 유지 시간을 사용한다. 상태 전환 시 0부터 시작하고 일시정지는 dt=0으로 유지한다.
(function(root) {
  function create(data) {
    const actors = new WeakMap();
    const movementActors = new WeakMap();
    // 같은 동작 표를 공유하는 개체는 길이와 반복 시작점을 한 번만 계산한다.
    const fallback = { frames: [[0, 1]], loop: true, start: 0 };
    const timings = new WeakMap();
    function sequence(id, state) {
      return data.banks[data.sprites[id]]?.[data.states[state]] || fallback;
    }
    function timing(seq) {
      let t = timings.get(seq);
      if (!t) {
        let ticks=0, intro=0;
        for(let i=0;i<seq.frames.length;i++){
          ticks+=seq.frames[i][1];
          if(i<seq.start)intro=ticks;
        }
        const seconds=ticks/data.tickRate;
        t = { seconds, total: seconds * data.tickRate, intro };
        timings.set(seq,t);
      }
      return t;
    }
    // 준비 자세가 여러 셀로 반복되면 실제 그림이 바뀌는 순간까지 기다린다.
    function attackTiming(id,state) {
      const {frames}=sequence(id,state);
      const first=frames.findIndex(([cell])=>cell!==frames[0][0]);
      if(first<0)return {windup:0,activeEnd:0};
      const ticks=frames.slice(0,first).reduce((n,f)=>n+f[1],0);
      return {windup:ticks/data.tickRate,activeEnd:(ticks+frames[first][1])/data.tickRate};
    }
    function windup(id,state) {return attackTiming(id,state).windup;}
    function castDuration(id,state,holdUntil=0) {
      const {activeEnd}=attackTiming(id,state);
      return duration(id,state)+(activeEnd?Math.max(0,holdUntil-activeEnd):0);
    }
    function sampleCast(id,state,elapsed,holdUntil=0) {
      const {activeEnd}=attackTiming(id,state);
      const extension=activeEnd?Math.max(0,holdUntil-activeEnd):0;
      // 빔이 길면 발사 프레임을 늘리고, 복귀 프레임은 빔 종료 뒤 원래 순서대로 재생한다.
      const played=elapsed<activeEnd?elapsed:elapsed<activeEnd+extension?activeEnd-1e-6:elapsed-extension;
      return sample(id,state,played);
    }
    function duration(id, state) {
      return timing(sequence(id,state)).seconds;
    }
    function mountainTrainingClip(id, elapsed, running) {
      // overlay18 상태13: 30을 넘으면 도약하고 속도는 첫 갱신부터 0.5씩 감소한다.
      // 31프레임 대기 + 19프레임 도약/착지 + 다음 프레임에 상태를 넘긴다.
      const wait=31,air=19,action=(wait+air+1)/60;
      const cycle=action+(running ? .55 : .28);
      const index=Math.min(2,Math.floor(elapsed/cycle));
      const time=elapsed-index*cycle;
      const frames=Math.max(0,Math.min(air,time*60-wait));
      const whole=Math.floor(frames),part=frames-whole;
      const height=(whole*(19-whole)/4+part*(4.5-whole*.5))*2;
      const hop={cycle:index,distance:frames*2,height};
      if(index===2&&time+1e-8>=action)return {done:true,hop};
      if(time<action)return {frame:sample(id,'seq_0',0),moving:false,hop};
      return {frame:sample(id,running?'run':'idle',time-action),moving:running,recovery:true,hop};
    }
    // 공통 동작 순서와 고정 시간을 시설별로 한 번만 준비한다. 개체마다 첫 훈련 때
    // 동작표를 만들지 않고, 길이가 종마다 다른 구간만 해당 종의 재생 시간을 쓴다.
    function phasesOf(actions) {
      return actions.map(([seq,ticks])=>({
        state:`seq_${seq}`, moving:seq===3||seq===11,
        seconds:ticks===undefined ? null : ticks/data.tickRate,
      }));
    }
    const defaultPhases=phasesOf([[32]]);
    const facilities=new Map();
    for(const [key,actions] of Object.entries(data.trainingActions??{})){
      facilities.set(Number(key.slice(2)),phasesOf(actions));
    }
    // 달리기 시설(운동장·경기장·초원·해변: 원작 명령1 = 3번 자세로 180프레임 달리기)은 한 번만 달린다.
    // 세 번 반복하면 9.6초로 다른 시설(2~4초)의 3배가 걸렸다(형규 지정 2026-12-26, 피드백 '초원만 훈련이 오래 걸림')
    const runOnce=(phases)=>phases.length===1&&phases[0].moving&&phases[0].seconds!=null;
    // 연구소(명령29: 31번 60프레임 → 0번 50프레임, 한 번에 1.83초)도 한 번만 한다. 세 번이면 6.1초였다(형규 지정 2026-12-26)
    const ONCE_FACILITIES=new Set([6]);
    function trainingClip(id, cageNo, elapsed, running) {
      if(cageNo===10||cageNo===37)return mountainTrainingClip(id,elapsed,running);
      const phases=facilities.get(Number(cageNo))??defaultPhases;
      // 시작 자세는 첫 구간의 첫 셀이다. 30마리가 함께 시작해도 이때는
      // 뒤 구간의 길이와 반복 횟수를 계산하지 않는다. 재생 시간은 그대로 0부터 센다.
      if(elapsed===0){
        const first=phases[0], seq=sequence(id,first.state);
        return {frame:seq.frames[0][0],moving:first.moving};
      }
      let action=0;
      for (const phase of phases) action+=phase.seconds??duration(id,phase.state);
      // 대기 자세를 사이에 넣어 정지 셀로 된 동작도 세 번 구분되어 보이게 한다(달리기 시설·연구소는 한 번).
      const rest = running ? 0.55 : 0.28;
      const cycle = action + rest;
      const repeats = runOnce(phases) || ONCE_FACILITIES.has(Number(cageNo)) ? 1 : 3;
      if (elapsed + 1e-8 >= (repeats - 1) * cycle + action) return { done: true };
      let time = elapsed % cycle;
      for (const {state,seconds,moving} of phases) {
        const length=phases.length===1 ? action : seconds??duration(id,state);
        if (time < length) return { frame: sample(id,state,time), moving };
        time -= length;
      }
      return { recovery: true, moving: running, frame: sample(id, running ? 'run' : 'idle', time) };
    }
    function sample(id, state, elapsed) {
      const seq = sequence(id, state), {total,intro} = timing(seq);
      let tick = Math.max(0, elapsed) * data.tickRate;
      if (tick >= total) {
        if (!seq.loop) return seq.frames[seq.frames.length - 1][0];
        tick = intro + (tick - total) % (total - intro);
      }
      // 매 프레임 개체마다 셀 배열을 풀어 읽을 때 반복자를 새로 만들지 않는다.
      for (let i=0;i<seq.frames.length;i++) {
        const pair=seq.frames[i];
        if(tick<pair[1])return pair[0];
        tick-=pair[1];
      }
      return seq.frames[seq.frames.length - 1][0];
    }
    function pose(actor, id, state, dt) {
      let a = actors.get(actor);
      if (!a || a.id !== id || a.state !== state) { a = { id, state, elapsed: 0 }; actors.set(actor, a); }
      else a.elapsed += Math.max(0, dt);
      return sample(id, state, a.elapsed);
    }
    // 속도 예정값 대신 실제 변위를 사용한다. 로프·벽에 막혔거나 수직으로만
    // 움직일 때 방향이 튀지 않도록 마지막 수평 방향을 기억한다(원본은 왼쪽).
    function movement(actor, id, dx, dy, dt, stopped = false, stateOverride = null) {
      let m = movementActors.get(actor);
      if (!m || m.id !== id) {
        m = {id, state: 'idle', flip: false};
        movementActors.set(actor, m);
      }
      // 정지 중에는 상태와 프레임 모두 유지한다.
      if (dt > 0) {
        m.state = stateOverride || (!stopped && Math.hypot(dx, dy) > 0.0001 ? 'walk' : 'idle');
        if (!stopped && Math.abs(dx) > 0.0001) m.flip = dx > 0;
      }
      return {state: m.state, flip: m.flip, frame: pose(actor, id, m.state, dt)};
    }
    function face(actor,id,dx) {
      let m=movementActors.get(actor);
      if(!m||m.id!==id){m={id,state:'idle',flip:false};movementActors.set(actor,m);}
      // 원본 개체 도트는 왼쪽을 본다. 공격 시 이동 여부와 관계없이 목표를 바라본다.
      if(Math.abs(dx)>0.0001)m.flip=dx>0;
      return m.flip;
    }
    return { duration, sample, pose, movement, face, windup, castDuration, sampleCast, trainingClip };
  }
  root.createAnimationPlayer = create;
  if (typeof module !== 'undefined') module.exports = { createAnimationPlayer: create };
})(typeof window !== 'undefined' ? window : globalThis);
