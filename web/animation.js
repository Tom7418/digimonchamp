'use strict';
// 원본 NANR의 유지 시간을 사용한다. 상태 전환 시 0부터 시작하고 일시정지는 dt=0으로 유지한다.
(function(root) {
  function create(data) {
    const actors = new WeakMap();
    const movementActors = new WeakMap();
    function sequence(id, state) {
      return data.banks[data.sprites[id]]?.[data.states[state]] || { frames: [[0, 1]], loop: true, start: 0 };
    }
    // 추가 시트에는 준비 컷이 여러 장일 수 있다. 명중 시각이 없는 원본은 첫 변화로 판단한다.
    function attackTiming(id,state) {
      const {frames,hitTick,hitCell}=sequence(id,state);
      if (hitTick != null && hitCell != null) {
        let start=0;
        for (const [cell,hold] of frames) {
          if (start===hitTick && cell===hitCell) {
            return {windup:start/data.tickRate,activeEnd:(start+hold)/data.tickRate};
          }
          start+=hold;
        }
      }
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
      const seq = sequence(id, state);
      return seq.frames.reduce((n, f) => n + f[1], 0) / (seq.tickRate ?? data.tickRate);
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
    function trainingClip(id, cageNo, elapsed, running) {
      if(cageNo===10||cageNo===37)return mountainTrainingClip(id,elapsed,running);
      const key = `cm${String(cageNo).padStart(2,'0')}`;
      const phases = data.trainingActions[key] ?? [[32]];
      const seconds = ([seq, ticks]) => ticks === undefined ? duration(id, `seq_${seq}`) : ticks / data.tickRate;
      const action = phases.reduce((sum, phase) => sum + seconds(phase), 0);
      // 대기 자세를 사이에 넣어 정지 셀로 된 동작도 세 번 구분되어 보이게 한다.
      const rest = running ? 0.55 : 0.28;
      const cycle = action + rest;
      if (elapsed + 1e-8 >= 2 * cycle + action) return { done: true };
      let time = elapsed % cycle;
      for (const phase of phases) {
        const length = seconds(phase), [seq] = phase;
        if (time < length) return { frame: sample(id, `seq_${seq}`, time), moving: seq === 3 || seq === 11 };
        time -= length;
      }
      return { recovery: true, moving: running, frame: sample(id, running ? 'run' : 'idle', time) };
    }
    function sample(id, state, elapsed) {
      const seq = sequence(id, state), rate = seq.tickRate ?? data.tickRate;
      const total = duration(id, state) * rate;
      let tick = Math.max(0, elapsed) * rate;
      if (tick >= total) {
        if (!seq.loop) return seq.frames[seq.frames.length - 1][0];
        const intro = seq.frames.slice(0, seq.start).reduce((n, f) => n + f[1], 0);
        tick = intro + (tick - total) % (total - intro);
      }
      for (const [cell, hold] of seq.frames) { if (tick < hold) return cell; tick -= hold; }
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
