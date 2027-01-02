import { getSpecies, LIFESPAN, STAGE_LABEL } from './data';
import type { ApKey, Cond, Digimon, Stage } from './types';

export interface Check {
  label: string;
  met: boolean;
  /** '진화 조건 가림'에서 아직 못 채웠을 때 보이는 글 (형규 지정 2027-01-02): 대부분 ???, 시간은 그대로, 페널티는 횟수만 ??? */
  mask: string;
  /** 지금 수치 ÷ 필요한 수치 (0~1). 가림에서 EVO_NEAR부터 노란색. 시간은 글이 보이므로 0 */
  progress: number;
}
export const EVO_MASK = '???';
export const EVO_NEAR = 0.5;
const ratio = (now: number, need: number) => (need > 0 ? Math.max(0, Math.min(1, now / need)) : 1);

/**
 * 요구 수치 배율. 예전에는 위키 설명대로 디지에그화마다 5%씩 줄였지만, 원본 진화 판정(overlay18 0x2115E70~)은
 * 속성·종족 수치를 진화표 값과 그대로 비교한다. 디지에그화 횟수는 능력치 재탄생 보정(ARM9 0x2062684)에만 쓰인다.
 */
export const reqScale = (_d: Digimon) => 1;

export function explain(d: Digimon, cond: Cond): Check[] {
  const out: Check[] = [];
  checkConditions(d, cond, out);
  return out;
}

// 사육 중에는 첫 미달 조건에서 끝낸다. 설명을 요청한 화면에서만 모든 문장을 만든다.
function checkConditions(d: Digimon, cond: Cond, out?: Check[]): boolean {
  const k = reqScale(d);
  for (const name in cond.ap) {
    if (!Object.prototype.hasOwnProperty.call(cond.ap, name)) continue;
    const key = name as ApKey;
    const v = cond.ap[key]!;
    const need = Math.ceil(v * k);
    const met = d.ap[key] >= need;
    if (out) out.push({ label: `${key} ${need} 이상 (현재 ${Math.floor(d.ap[key])})`, met, mask: EVO_MASK, progress: ratio(d.ap[key], need) });
    else if (!met) return false;
  }
  for (const name in cond.resist) {
    if (!Object.prototype.hasOwnProperty.call(cond.resist, name)) continue;
    const key = name as keyof NonNullable<Cond['resist']>;
    const need = cond.resist[key]!, now = Math.floor(d.resistTrained?.[key] ?? 0);
    const met = now >= need;
    if (out) out.push({ label: `${key} 내성 훈련 ${need} 이상 (이번 세대 ${now})`, met, mask: EVO_MASK, progress: ratio(now, need) });
    else if (!met) return false;
  }
  if (cond.battles !== undefined) {
    const enough = d.battles >= cond.battles;
    // 웹판(2027-01-01): 전적은 진화해도 이어지므로, 물려받은 전적만으로 열리는 갈래는 이번 세대에 배틀을 한 번은 해야 한다.
    // 속성·내성을 함께 보는 갈래는 그 수치가 진화할 때 0이 되어 이미 새로 키운 것이라 그대로 둔다. 기록이 없는 옛 저장은 예전처럼 판정한다.
    const waiting = enough && !cond.ap && !cond.resist && d.battles <= (d.evolvedAtBattles ?? -1);
    const met = enough && !waiting;
    if (out) out.push({ label: `배틀 ${cond.battles}회 이상 (현재 ${d.battles}${waiting ? ', 진화한 뒤 1회 더 필요' : ''})`, met, mask: EVO_MASK, progress: ratio(d.battles, cond.battles) });
    else if (!met) return false;
  }
  if (cond.winRate !== undefined) {
    const rate = d.battles ? Math.round((d.wins / d.battles) * 100) : 0;
    const met = rate >= cond.winRate;
    if (out) out.push({ label: `승률 ${cond.winRate}% 이상 (현재 ${rate}%)`, met, mask: EVO_MASK, progress: ratio(rate, cond.winRate) });
    else if (!met) return false;
  }
  if (cond.penalties !== undefined) {
    const met = d.penalties >= cond.penalties;
    if (out) out.push({ label: `페널티(발병) ${cond.penalties}회 이상 (현재 ${d.penalties})`, met, mask: `페널티(발병) ${EVO_MASK}회 이상 (현재 ${d.penalties})`, progress: ratio(d.penalties, cond.penalties) });
    else if (!met) return false;
  }
  if (cond.eggs !== undefined) {
    const met = d.eggs >= cond.eggs;
    if (out) out.push({ label: `디지에그화 ${cond.eggs}회 이상 (현재 ${d.eggs})`, met, mask: EVO_MASK, progress: ratio(d.eggs, cond.eggs) });
    else if (!met) return false;
  }
  if (cond.time) {
    const life = lifespanOf(d);
    const met = d.stageAge >= life;
    const label = '수명이 다할 때까지 다른 조건을 채우지 않음';
    if (out) out.push({ label, met, mask: label, progress: 0 });
    else if (!met) return false;
  }
  // 별도의 최소 성장 나이는 붙이지 않는다. 시간 경로는 위 cond.time 자체만 검사한다.
  return true;
}

/**
 * 이번 세대의 수명(게임 분). 원본 배우 +0x428: 평소에는 종 표 +0x28(세대마다 같은 값, LIFESPAN)이고,
 * 수명 연장 표시(디지몬 칸 +0x4C)가 서면 0x212B9BC 표[세대] = 다음 세대의 수명이 된다(overlay18 0x2114DEC, 표는 0x212B2B8이 채움).
 * 궁극체는 진화 판정이 바로 끝나(0x2115D9C) 연장되지 않는다.
 */
export function lifespanOf(d: Digimon): number {
  const stage = getSpecies(d.speciesId).stage;
  // 단위는 사육 틱(게임 2분, data.ts CARE_TICK_MINUTES). 나이(stageAge)도 틱으로 센다
  return d.lifeExtended && stage < 6 ? LIFESPAN[(stage + 1) as Stage] : LIFESPAN[stage];
}

export const meets = (d: Digimon, cond: Cond) => checkConditions(d, cond);

/** 테이머 랭크로 진화 가능한 최대 세대 */
export function maxStageForRank(rank: number): Stage {
  // 원본 랭크 표(arm9 0x020E213C, 랭크마다 36바이트) +24 = 3·3·4·4·5·5·6·6·6·6.
  // 사육장 진화 판정(overlay18 0x02116484)은 이 값이 진화 대상 세대(0부터: 성장기 2, 성숙기 3…)보다 클 때만 진화시킨다.
  if (rank >= 7) return 6;
  if (rank >= 5) return 5;
  if (rank >= 3) return 4;
  return 3;
}

export type EvoResult = { kind: 'evolve'; to: string } | { kind: 'blocked'; to: string; reason: 'rank' | 'capacity' } | null;

/** 지금 진화할 대상. freeCapacity는 사육 용량의 남은 G */
export function findEvolution(d: Digimon, rank: number, freeCapacity: number): EvoResult {
  if (d.isEgg) return null;
  const sp = getSpecies(d.speciesId);
  for (const evo of sp.evos) {
    if (!meets(d, evo.cond)) continue;
    const to = getSpecies(evo.to);
    if (to.stage > maxStageForRank(rank)) return { kind: 'blocked', to: evo.to, reason: 'rank' };
    if (to.cap - sp.cap > freeCapacity) return { kind: 'blocked', to: evo.to, reason: 'capacity' };
    return { kind: 'evolve', to: evo.to };
  }
  return null;
}

/**
 * 진화 예고: 훈련을 마친 디지몬을 만졌을 때 알려 줄 진화체 (원본 overlay18 0x21169DC).
 * 지금 세대가 랭크 한도 이상이거나 궁극체면 없음. 조건을 다 채운 후보만 나오고, 수명 끝 후보(시간)는 수명의 80%가 지나야 통과한다.
 * 화면은 '진화 조건 가림'을 켰을 때만 부른다 (형규 지정 2027-01-02).
 */
export const FORECAST_LIFE_RATIO = 0.8;
export function evolutionForecast(d: Digimon, rank: number): string[] {
  if (d.isEgg) return [];
  const sp = getSpecies(d.speciesId);
  if (sp.stage >= 6 || sp.stage >= maxStageForRank(rank)) return [];
  const late = d.stageAge > lifespanOf(d) * FORECAST_LIFE_RATIO;
  return sp.evos.filter(({ cond }) => {
    if (cond.time && !late) return false;
    const { time: _t, ...rest } = cond;
    return checkConditions(d, rest);
  }).map((e) => e.to);
}

/** 수명이 다했는데 진화하지 못한 경우: 완전체 이상이거나 배틀 10회 이상이면 디지에그화, 아니면 로스트 */
export function endOfLife(d: Digimon): 'egg' | 'lost' {
  return getSpecies(d.speciesId).stage >= 5 || d.battles >= 10 ? 'egg' : 'lost';
}

export interface Hint {
  /** 진화할 종. 아직 못 본 종이면 화면은 이름 대신 '???'와 실루엣을 보여 준다(원작 진화 조건표) */
  id: string;
  seen: boolean;
  name: string;
  stage: string;
  checks: Check[];
  ready: boolean;
}

export function hints(d: Digimon, seen: Set<string>): Hint[] {
  return getSpecies(d.speciesId).evos.map((evo) => {
    const to = getSpecies(evo.to);
    const checks = explain(d, evo.cond);
    return { id: to.id, seen: seen.has(to.id), name: seen.has(to.id) ? to.name : '???', stage: STAGE_LABEL[to.stage], checks, ready: checks.every((c) => c.met) };
  });
}
