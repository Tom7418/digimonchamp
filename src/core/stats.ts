import table from '../data/training.json';
import { baseResist, initialResistance, initialStats, ORIGINAL_INITIAL_STAT_SPREAD, resistBounds, RESIST_ORDER, statBounds, type ResistKey } from './data';
import { megaBonusPercent } from './mega-log';
import { STAT_KEYS, type Digimon, type StatKey, type Stats } from './types';
import type { Rng } from './rng';

/** 원본 재탄생 횟수 보정표. 99의 별도 분기 공백도 임의로 보정하지 않는다. */
export function rebirthPercent(eggs: number): number {
  const count = Math.max(0, Math.min(100, Math.trunc(eggs)));
  if (!count) return 0;
  if (count < 20) return table.rebirthBonus[count];
  if (count < 99) return 25;
  return count === 99 ? 99 : 50;
}

/**
 * 디지에그화 보너스 (웹판 규칙, 원작에 없음). 2026-12-03 형규 지정:
 * 디지에그화 1번마다 지금 능력치(훈련한 값)의 0.25%를 늘 더한다 — 100번이면 +25%. 디지에그화 횟수(오래 한 노력)와
 * 이번 생의 훈련(키운 노력)이 곱해진다. 훈련은 원작 범위(statBounds) 안에서만 하고, 배틀·상태창에서만 더한 값을 쓴다.
 * 조그레스 몸은 몸과 짝의 디지에그화 횟수 중 큰 쪽. 디지에그(알 프로필)에는 붙지 않는다. HP는 10 단위로 내림.
 * (예전 규칙: '생마다 훈련 진행도 × 10%, 최대 50%로 상한 올리기' → '횟수 × 1% × 본래 폭' → 지금)
 */
export const CEILING_BONUS = { perEgg: 0.25, maxEggs: 100 } as const;

/**
 * 개체 잠재력의 최대값 폭 (웹판). 잠재력 0 → 종 최대값의 90%, 0.5 → 100%(원작 최대), 1 → 110%.
 * 2026-12-18 처음에는 100~110%였으나 낮은 개체와 중간 개체가 다 키우면 거의 같아져 변별력이 없어(형규 지적 2026-12-29) 아래로도 넓혔다.
 */
export const POTENTIAL_MIN = -0.1;
export const POTENTIAL_MAX = 0.1;
/** 잠재력 p(0~1)를 받은 개체의 최대값. HP는 10 단위로 내림 */
export function potentialCap(max: number, p: number | undefined, key: StatKey): number {
  const q = Math.max(0, Math.min(1, Number.isFinite(p) ? (p as number) : 0.5));
  const raw = max * (1 + POTENTIAL_MIN + (POTENTIAL_MAX - POTENTIAL_MIN) * q);
  return key === 'hp' ? Math.floor(raw / 10) * 10 : Math.floor(raw + 1e-9);
}
/** 이 종 개체가 가질 수 있는 가장 높은 최대값 (잠재력 1). 통신·클라우드 검사와 옛 규칙 자르기에 쓴다 */
export const bestCap = (max: number, key: StatKey) => potentialCap(max, 1, key);
/** 잠재력 등급: S 0.9 이상(최대 +8% 이상), A 0.7, B 0.4, C 0.1 이상, D 그 아래 */
export function potentialGrade(p: number | undefined): 'S' | 'A' | 'B' | 'C' | 'D' {
  const q = Math.max(0, Math.min(1, p ?? 0));
  return q >= 0.9 ? 'S' : q >= 0.7 ? 'A' : q >= 0.4 ? 'B' : q >= 0.1 ? 'C' : 'D';
}
/** 예전 저장의 디지몬: 지금 능력치가 종 범위(최저~최대)에서 어디쯤인지로 잠재력을 정한다 */
export function potentialFromStats(d: Pick<Digimon, 'speciesId' | 'stats'>): Record<StatKey, number> {
  return Object.fromEntries(STAT_KEYS.map((k) => {
    const b = statBounds(d.speciesId, k), w = b.max - b.min;
    return [k, w > 0 ? Math.max(0, Math.min(1, (d.stats[k] - b.min) / w)) : 0.5];
  })) as Record<StatKey, number>;
}

/** 훈련 범위 = 원작 범위, 최대값만 개체 잠재력만큼 올린다(웹판). 디지에그화 보너스는 범위가 아니라 effectiveStats로 더한다 */
export function digimonBounds(d: object | null | undefined, id: string | number, key: StatKey): { min: number; max: number } {
  const b = statBounds(id, key), p = (d as { potential?: Digimon['potential'] } | null | undefined)?.potential?.[key];
  if (typeof id !== 'string' || p === undefined) return b;
  return { min: b.min, max: Math.max(b.min, potentialCap(b.max, p, key)) };
}

type BonusSource = { eggs?: number; megas?: string[]; jogress?: { partner?: { eggs?: number; megas?: string[] } } } | null | undefined;
/** 이 개체의 디지에그화 보너스 %: 디지에그화 횟수 × 0.25% (100번 = 25%). 조그레스 몸은 짝과 큰 쪽 */
export function eggBonusPercent(d: BonusSource): number {
  const eggs = Math.max(0, Math.min(CEILING_BONUS.maxEggs, Math.max(d?.eggs ?? 0, d?.jogress?.partner?.eggs ?? 0)));
  return eggs * CEILING_BONUS.perEgg;
}

/** 이 개체가 그 종일 때 늘 더해지는 보너스 값: 지금 능력치 × 보너스% (HP는 10 단위로 내림). tamerPercent = 챔피언십 우승 보너스(champion-reward.ts), 디지에그화 %와 더한다 */
export function ceilingBonusAmount(d: BonusSource, id: string | number, key: StatKey, value: number, tamerPercent = 0): number {
  const pct = typeof id === 'number' ? 0 : eggBonusPercent(d) + megaBonusPercent(d) + tamerPercent;
  if (!(pct > 0) || !(value > 0)) return 0;
  const raw = Math.floor((value * pct) / 100);
  return key === 'hp' ? Math.floor(raw / 10) * 10 : raw;
}

/** 배틀·화면에 쓰는 능력치 = 훈련한 능력치 + 디지에그화 보너스 + 궁극체 이력 보너스 + 챔피언십 우승 보너스(tamerPercent) */
export function effectiveStats(d: Pick<Digimon, 'stats' | 'speciesId' | 'isEgg' | 'eggs' | 'jogress' | 'megas'>, tamerPercent = 0): Stats {
  if (d.isEgg) return { ...d.stats };
  return Object.fromEntries(STAT_KEYS.map((k) => [k, d.stats[k] + ceilingBonusAmount(d, d.speciesId, k, d.stats[k], tamerPercent)])) as Stats;
}

/** 새 종 초기값 + 재탄생 보정 + 이전 종에서 훈련한 몫의 일부, 마지막으로 새 범위 제한.
 * ARM9 0x02062698~0x02062e7c의 정수 나눗셈·HP 절사를 따른다.
 * 내부 데이터가 없는 옛 알은 HP의 원본 최소 이월량을 받는다.
 */
export function evolvedStats(from: Digimon | null, to: string | number, eggs: number, rng: Rng): Stats {
  const stats = initialStats(to, rng), percent = rebirthPercent(eggs);
  const oldSpecies = from?.isEgg ? from.eggTraining?.kind : from?.speciesId;
  const oldStats = from?.isEgg ? from.eggTraining?.stats : from?.stats;
  for (const key of STAT_KEYS) {
    // 재탄생 보정·이월 계산과 자르기 모두 원작 범위 (디지에그화 보너스는 effectiveStats가 따로 더한다)
    // 새 범위의 최대값은 개체 잠재력만큼 올린 값 (재탄생 보정 폭은 원작 범위로)
    const bounds = statBounds(to, key), span = bounds.max - bounds.min, cap = digimonBounds(from, to, key).max;
    const rebirth = key === 'hp' ? Math.trunc(span / 100) * percent
      : Math.trunc(Math.trunc(span * 10 / 100) * percent / 10);
    let carried = 0;
    if (oldSpecies !== undefined && oldStats) {
      const old = digimonBounds(from, oldSpecies, key), width = old.max - old.min;
      const trained = width > 0 ? Math.trunc(100 * (oldStats[key] - old.min) / width) : 0;
      carried = Math.trunc(width * Math.trunc(trained / 4) / 100);
    }
    // 부화도 공통 이월 경로를 지나고 HP 이월량은 최소 10이다(0x020629C0).
    if (key === 'hp' && from) carried = Math.max(10, Math.trunc(carried / 10) * 10);
    stats[key] = Math.max(bounds.min, Math.min(cap, stats[key] + rebirth + carried));
  }
  return stats;
}

/**
 * 내성도 능력치와 같은 계산을 거친다: 원본 이월 함수(arm9 0x02062258)는 능력치 5개와 내성 5개(+0x70~+0x80)를
 * 같은 줄로 처리한다 — 새 종 첫 값 + 재탄생 보정(범위의 10% × 보정%/10) + 이전 종 훈련 몫(범위 × 진행%의 1/4) → 새 범위로 자름.
 * 웹판 저장은 종 기본값에서의 차이(resistance)이다.
 */
export function evolvedResistance(from: Digimon | null, to: string | number, eggs: number, rng: Rng): Record<ResistKey, number> {
  const start = initialResistance(to, rng), base = baseResist(to), percent = rebirthPercent(eggs);
  const oldSpecies = from?.isEgg ? from.eggTraining?.kind : from?.speciesId;
  const oldResistance = from?.isEgg ? from.eggTraining?.resistance : from?.resistance;
  const fromBase = oldSpecies === undefined ? null : baseResist(oldSpecies);
  return Object.fromEntries(RESIST_ORDER.map((k) => {
    const bounds = resistBounds(to, k), span = bounds.max - bounds.min;
    let value = base[k] + start[k] + Math.trunc(Math.trunc(span * 10 / 100) * percent / 10);
    if (oldSpecies !== undefined && fromBase) {
      const old = resistBounds(oldSpecies, k), width = old.max - old.min;
      const now = fromBase[k] + (oldResistance?.[k] ?? 0);
      const trained = width > 0 ? Math.trunc(100 * (now - old.min) / width) : 0;
      value += Math.trunc(width * Math.trunc(trained / 4) / 100);
    }
    return [k, Math.max(bounds.min, Math.min(bounds.max, value)) - base[k]];
  })) as Record<ResistKey, number>;
}

/** 구버전의 단위·진화 경로를 복원할 수 없으므로 결정적으로 이전한다(웹판 정책).
 * 원래 수치는 별도 보존하고, 새 초기 중앙값보다 낮으면 올리며 새 상한을 넘으면 제한한다.
 * 시각·재고·훈련/진화 조건·배치·저장 버전2는 그대로 유지한다.
 */
export function upgradeStats(d: Digimon): Digimon {
  if (d.statVersion === 1) return d;
  const baseline = initialStats(d.speciesId, () => 0.5, ORIGINAL_INITIAL_STAT_SPREAD);
  const stats = Object.fromEntries(STAT_KEYS.map(key => {
    const old = Number.isFinite(d.stats[key]) ? d.stats[key] : baseline[key];
    const bounds = statBounds(d.speciesId, key);
    return [key, d.isEgg ? 0 : Math.max(bounds.min, Math.min(bounds.max, Math.round(Math.max(old, baseline[key]))))];
  })) as Stats;
  return { ...d, stats, statVersion: 1, legacyStats: d.legacyStats ?? { ...d.stats } };
}
