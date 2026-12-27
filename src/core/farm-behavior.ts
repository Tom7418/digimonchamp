import table from '../data/farm-behavior.json';
import type { Digimon, Personality } from './types';
import { getSpecies, originalSpecies } from './data';
import { lifespanOf } from './evolution';

/**
 * 사육장 디지몬의 평소 행동 (원본 overlay9_18, 2026-12-17 형규 지정 '걷는 속도만 웹판에 맞추고 나머지는 원작대로').
 * 상태 표 0x0212BC90: 1 서 있기, 2 걷기(목표 지점까지, 동작 2), 3 달리기(동작 3, ×2), 9 동작 재생, 0x10 빠른 걷기(×2).
 *  - 서 있기(시작 0x0211B294): rand(60)프레임 서 있다가(0x0211B1D8) rand(4)로 고른다. 쇠약하면 4 = 걷기만.
 *      0 시설 행동(0x021191D4) · 1 성격 행동(0x02119320) · 2·3 다른 디지몬 쪽(0x0211937C)
 *  - 행동 번호 0~30 → 0x02118CFC (아래 FARM_ACTIONS). −1이면 고르지 않고 다음 프레임에 다시 고른다.
 * 원본 rand(n)(0x02115098)은 난수 흐름(arm9 0x02042668, 0~102)으로 (n − 1) × r ÷ 102.
 */
export const farmRand = (rng: () => number, n: number) => Math.floor(((n - 1) * Math.floor(rng() * 103)) / 102);
const stream = (rng: () => number) => Math.floor(rng() * 103);

export type FarmAction =
  | { kind: 'anim'; seq: number | null; frames: number; stress?: 1 | -1 }
  | { kind: 'run'; frames: number }
  | { kind: 'dash'; frames: number }
  | { kind: 'idle' }
  | { kind: 'jump' };
/** 0x02118CFC 행동 표. anim: 원본 시퀀스(seq)·프레임(0 = 한 번, 0x02118A10), seq null = 지금 동작 그대로(소리만).
 *  run: 상태 3 달리기를 정한 프레임만큼 지금 방향으로(0x0211721C), dash: 상태 0x10(×2 걷기). stress: 스트레스(+0x1C) ±1.
 *  jump: 행동 5 → 상태 13(0x0211D70C) = 고산·미니 고산 시설 명령의 제자리 뛰기(낮잠이 아님 — 2026-12-17 바로잡음).
 *  시설 표의 행동은 원작에서 곧 그 시설의 훈련 동작이다(design.md '시설 명령 재검증'). 웹판 훈련(isTraining)은 따로 시간 단위로
 *  보상하므로, 훈련 중이 아닐 때 여기서 고른 시설 행동은 동작만 보이고 보상은 없다. */
export const FARM_ACTIONS: readonly FarmAction[] = [
  { kind: 'anim', seq: 8, frames: 0 }, { kind: 'run', frames: 180 }, { kind: 'anim', seq: 33, frames: 0 },
  { kind: 'anim', seq: 0, frames: 60 }, { kind: 'anim', seq: 29, frames: 60, stress: 1 }, { kind: 'jump' },
  { kind: 'anim', seq: 0, frames: 60 }, { kind: 'anim', seq: 35, frames: 60 }, { kind: 'anim', seq: 31, frames: 60, stress: 1 },
  { kind: 'anim', seq: 30, frames: 70, stress: -1 }, { kind: 'anim', seq: 1, frames: 60 }, { kind: 'anim', seq: 1, frames: 60 },
  { kind: 'anim', seq: 13, frames: 300 }, { kind: 'anim', seq: 1, frames: 60 }, { kind: 'anim', seq: null, frames: 60 },
  { kind: 'anim', seq: null, frames: 30 }, { kind: 'anim', seq: 4, frames: 60 }, { kind: 'anim', seq: 4, frames: 0 },
  { kind: 'anim', seq: 1, frames: 30, stress: 1 }, { kind: 'anim', seq: 4, frames: 60 }, { kind: 'anim', seq: 6, frames: 60 },
  { kind: 'anim', seq: 14, frames: 60 }, { kind: 'anim', seq: 31, frames: 60 }, { kind: 'run', frames: 60 },
  { kind: 'dash', frames: 180 }, { kind: 'anim', seq: 32, frames: 0 }, { kind: 'idle' },
  { kind: 'anim', seq: 28, frames: 60 }, { kind: 'anim', seq: 14, frames: 240, stress: -1 }, { kind: 'anim', seq: 31, frames: 0 },
  { kind: 'anim', seq: 34, frames: 60 },
];
/** 서 있는 시간(초): rand(60)프레임 (0x0211B2B0) */
export const farmIdleSeconds = (rng: () => number) => farmRand(rng, 60) / 60;
/** 걷는 속도(원본 0x0B33 = 0.7px/프레임, 0x02115530)는 웹판 사육장에 맞춘 값을 쓴다(형규 지정). 아래 배율은 원본 */
export const FARM_WALK_SPEED = 40; // 웹판 월드px/초 (원본 그대로면 약 106)
export const FARM_RUN_MULT = 2; // 상태 3·0x10 (0x02115590)
export const FARM_WEAK_DIV = 3; // 쇠약 (0x021155B8)
export const FARM_STRESS_SLOW = 0.3; // 기운 없는 상태 (0x02115664, farmListless)
/** 먹이로 걸어갈 때만 2.5배(초당 100 — 원작 걷기 약 106과 거의 같음). 평소 걷기 40은 그대로 (형규 지정 2026-12-27, 피드백 '밥으로 걸어가는 게 너무 느림') */
export const FARM_FOOD_WALK_MULT = 2.5;
/** 쇠약(+0x17C, 0x02114348): 병·부상이거나 수명의 90% 이상 지났거나 HP가 최대의 20% 이하 */
export function farmWeak(d: Digimon): boolean {
  if (d.isEgg) return false;
  if (d.sick || d.injured) return true;
  const life = lifespanOf(d);
  if (life > 0 && d.stageAge >= Math.floor(life / 10) * 9) return true;
  const max = d.stats?.hp ?? 0;
  return max > 0 && (d.hpNow ?? max) <= Math.floor(max / 10) * 2;
}
/**
 * 기운 없는 상태(0x021155EC): 스트레스 90 이상(+0x404, 0x02118738), 배고픔(+0x418 — 배 칸(+8)이 2 이하, 0x021188C0, 꼬르륵 소리 0x603),
 * 수명 마지막 2일(+0x41C — 나이(+0x18C)가 수명(+0x428) − 48시간을 넘음, 0x021189A8). 이때 보통은 ×0.3이지만
 * 먹이를 향해 갈 때(+0x184 = 찾아 둔 먹이, 0x02118B40)는 ×1.5로 서두른다.
 */
export const FARM_FOOD_HURRY = 1.5;
/** 수명 마지막 48시간(+0x41C). 원본은 한 번 켜지면 사육장 배우가 새로 만들어질 때(사육장에 다시 들어올 때·진화)까지 꺼지지 않으므로
 *  화면 쪽에서 켜진 것을 기억해 lifeLatched로 넘긴다(수명이 연장돼도 그대로 느림) */
/** 배고픔(원본 배우 +0x418 = 배 칸 2 이하, 0x021188C0) */
export function farmHungry(d: Digimon): boolean {
  if (d.isEgg) return false;
  const size = Math.max(1, getSpecies(d.speciesId).size);
  return Math.round((d.hunger * size) / 100) <= 2;
}
export function farmLifeEnding(d: Digimon): boolean {
  if (d.isEgg) return false;
  // 원본 '수명 − 48×60'(사육 틱 = 게임 2분 단위, 낮 시간 96시간)
  const life = lifespanOf(d), last = 48 * 60;
  return life > last && d.stageAge > life - last;
}
/** 사육장 배우(웹판: 케이지 위 디지몬 객체)에 수명 표시를 붙여 둔다. 진화하면(종이 바뀌면) 새 배우처럼 다시 계산 */
export function latchFarmLife(actor: { lifeLatch?: string }, d: Digimon): boolean {
  if (farmLifeEnding(d)) actor.lifeLatch = d.speciesId;
  return actor.lifeLatch === d.speciesId;
}
export function farmListless(d: Digimon, lifeLatched = false): boolean {
  if (d.isEgg) return false;
  if ((d.stress ?? 0) >= 90) return true;
  if (farmHungry(d)) return true;
  return lifeLatched || farmLifeEnding(d);
}
export function farmWalkSpeed(d: Digimon, run: boolean, toFood = false, lifeLatched = false): number {
  let v = FARM_WALK_SPEED * (run ? FARM_RUN_MULT : 1) * (toFood ? FARM_FOOD_WALK_MULT : 1);
  if (farmWeak(d)) v /= FARM_WEAK_DIV;
  else if (farmListless(d, lifeLatched)) v *= toFood ? FARM_FOOD_HURRY : FARM_STRESS_SLOW;
  return v;
}
/** 방향 돌리기 (0x02115450~0x02115494): 목표 방향과의 차이의 20%씩, 한 프레임에 10°까지 */
export function turnHeading(heading: number, want: number, dt: number): number {
  let h = heading;
  for (let f = Math.max(1, Math.round(dt * 60)); f > 0; f--) {
    let diff = ((want - h) % 360 + 540) % 360 - 180;
    diff = Math.max(-10, Math.min(10, diff * 0.2));
    h = (h + diff + 360) % 360;
  }
  return h;
}

const FAMILY_BIT: Record<string, number> = { 짐승: 1, 기계: 2, 벌레풀: 4, 새: 8, 용: 16, 물: 32, 성: 64, 암흑: 128 };
const ATTR_NO: Record<string, number> = { 백신: 1, 바이러스: 2, 데이터: 3, 프리: 4 };
/** 서로 맞서는 종족(0x02119C48)·속성(0x02119D44): 짐승↔용, 기계↔벌레풀, 새↔물, 성↔암흑, 백신↔바이러스 */
const RIVAL_FAMILY: Record<number, number> = { 1: 16, 16: 1, 2: 4, 4: 2, 8: 32, 32: 8, 64: 128, 128: 64 };
const familyBit = (id: string) => FAMILY_BIT[originalSpecies(id)?.family ?? ''] ?? 0;
const attrNo = (id: string) => ATTR_NO[originalSpecies(id)?.attr ?? ''] ?? 0;
const rank = (id: string) => (table.speciesRank as Record<string, number>)[id] ?? 0;

export interface FarmMate { speciesId: string; x: number; y: number; action?: number | null; moving?: boolean; reach: number }
export type FarmPlan =
  | { kind: 'action'; action: number; face?: FarmMate }
  | { kind: 'walk'; angle: number; distance: number }
  | { kind: 'run'; frames: number; dash?: boolean; follow?: FarmMate; heading?: number }
  | { kind: 'again' } // 고른 행동이 없음 → 다음 프레임에 다시 고른다
  | { kind: 'rest' }; // 서 있기를 처음부터 (0x0211937C가 1을 돌려줄 때)

function actionPlan(action: number, face?: FarmMate): FarmPlan {
  const a = FARM_ACTIONS[action];
  if (!a) return { kind: 'again' };
  if (a.kind === 'run') return { kind: 'run', frames: a.frames };
  if (a.kind === 'dash') return { kind: 'run', frames: a.frames, dash: true };
  if (a.kind === 'idle') return { kind: 'rest' };
  return { kind: 'action', action, face };
}
/** 32~128px 아무 방향 걷기 (0x0211713C(0x20, 0x80)) */
const randomWalk = (rng: () => number): FarmPlan => {
  const distance = 0x20 + farmRand(rng, 0x80 - 0x20);
  return { kind: 'walk', angle: farmRand(rng, 360), distance };
};

/**
 * 서 있기가 끝났을 때 고르는 행동. facilityNo = 원본 시설 번호(기본 케이지 0은 원본 시설 표에 없어 시설 행동 없음),
 * mates = 같은 케이지의 다른 디지몬(reach = 가까움 기준 거리, 원본 3 × 상대 +0x174 ÷ 2).
 */
export function pickFarmPlan(rng: () => number, d: Digimon, facilityNo: number | null, self: { x: number; y: number }, mates: FarmMate[]): FarmPlan {
  const choice = farmWeak(d) ? 4 : farmRand(rng, 4);
  if (choice === 4) return randomWalk(rng);
  if (choice === 0) {
    const row = facilityNo == null ? undefined : (table.facilities as Record<string, number[]>)[String(facilityNo)];
    if (!row) return { kind: 'again' };
    const r = stream(rng) % 90, bit = familyBit(d.speciesId);
    const action = r < 30 ? row[0] : r < 60 ? row[1] : bit & row[2] ? 9 : bit & row[3] ? 22 : stream(rng) % 100 < 50 ? row[0] : row[1];
    return action < 0 ? { kind: 'again' } : actionPlan(action);
  }
  if (choice === 1) {
    const pair = (table.personalities as Record<string, number[]>)[d.personality as Personality] ?? [-1, -1];
    const action = stream(rng) % 100 < 50 ? pair[0] : pair[1];
    return action < 0 ? { kind: 'again' } : actionPlan(action);
  }
  // 2·3: 다른 디지몬이 있으면 반반(rand(3) ≠ 0)으로 가장 가까운 디지몬 쪽, 아니면 아무 방향 걷기
  if (!mates.length || farmRand(rng, 3) === 0) return randomWalk(rng);
  let near = mates[0], best = Infinity;
  for (const m of mates) { const dd = Math.hypot(m.x - self.x, m.y - self.y); if (dd < best) { best = dd; near = m; } }
  const me = getSpecies(d.speciesId), them = getSpecies(near.speciesId);
  const lower = me.stage < them.stage || (me.stage === them.stage && rank(d.speciesId) < rank(near.speciesId));
  let friend = false, rival = false;
  if (d.speciesId === near.speciesId) friend = true;
  else if (familyBit(d.speciesId) === familyBit(near.speciesId)) friend = lower;
  else if (attrNo(d.speciesId) === attrNo(near.speciesId)) friend = lower;
  else {
    const mine = familyBit(d.speciesId), a = attrNo(d.speciesId), b = attrNo(near.speciesId);
    rival = RIVAL_FAMILY[mine] === familyBit(near.speciesId) || (a === 1 && b === 2) || (a === 2 && b === 1);
  }
  const close = best <= near.reach;
  if (friend) {
    if (!close) return { kind: 'run', frames: 180, follow: near };
    // 가까우면 상대가 하던 행동을 따라 한다. 상대가 걷거나 달리는 중이면 행동 12(0x0211A00C)
    const action = near.action != null && near.action >= 0 ? near.action : near.moving ? 12 : -1;
    return action < 0 ? { kind: 'again' } : actionPlan(action, near);
  }
  if (rival) {
    if (!close) return { kind: 'rest' };
    return farmRand(rng, 100) < 50 ? actionPlan(0, near) : { kind: 'run', frames: 180 };
  }
  return randomWalk(rng);
}
/** 행동이 바꾸는 스트레스(0~100) */
export function farmActionStress(action: number): number {
  const a = FARM_ACTIONS[action];
  return a?.kind === 'anim' ? a.stress ?? 0 : 0;
}
/** 행동의 스트레스 변화를 저장에 반영 (0~100) */
export function applyFarmActionStress<S extends { digimon: Digimon[] }>(save: S, uid: number, action: number): S {
  const delta = farmActionStress(action);
  if (!delta) return save;
  return { ...save, digimon: save.digimon.map((d) => d.uid === uid ? { ...d, stress: Math.max(0, Math.min(100, (d.stress ?? 0) + delta)) } : d) };
}
