import table from '../data/training.json';
import { baseResist, initialResistance, initialStats, naturalStatWidth, ORIGINAL_INITIAL_STAT_SPREAD, resistBounds, RESIST_ORDER, statBounds, type ResistKey } from './data';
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
 * 디지에그화 보너스 (웹판 규칙, 원작에 없음). 2026-12-03 형규 지정으로 공식을 바꿈:
 * 디지에그화 횟수 1번마다 1%, 100번이면 100% (원작 디지에그화 최대 100번과 같은 끝). 훈련 정도와는 상관없다.
 * 훈련은 원작 범위(statBounds) 안에서만 하고, 배틀·화면에서 그 종의 본래 곡선 폭(naturalStatWidth) × 보너스%를 늘 더한다.
 * 본래 폭은 곡선 24번 칸에서 잘리기 전의 폭이라 출발이 높은 상위 궁극체가 적게 받는 뒤집힘이 없다.
 * 조그레스 몸은 몸과 짝의 디지에그화 횟수 중 큰 쪽. 디지에그(알 프로필)에는 붙지 않는다.
 * (예전 규칙 '생마다 훈련 진행도 × 10%, 최대 50%'와 저장 칸 ceilingBonus는 없앰)
 */
export const CEILING_BONUS = { perEgg: 1, max: 100 } as const;

/** 훈련 범위 = 원작 범위. (예전 '상한 올리기' 규칙의 이름을 유지한다 — 보너스는 범위가 아니라 effectiveStats로 더한다) */
export function digimonBounds(_d: unknown, id: string | number, key: StatKey): { min: number; max: number } {
  return statBounds(id, key);
}

type BonusSource = { eggs?: number; jogress?: { partner?: { eggs?: number } } } | null | undefined;
/** 이 개체의 디지에그화 보너스 %: 디지에그화 횟수 × 1% (최대 100%). 조그레스 몸은 짝과 큰 쪽 */
export function eggBonusPercent(d: BonusSource): number {
  const eggs = Math.max(d?.eggs ?? 0, d?.jogress?.partner?.eggs ?? 0);
  return Math.max(0, Math.min(CEILING_BONUS.max, eggs * CEILING_BONUS.perEgg));
}

/** 이 개체가 그 종일 때 늘 더해지는 보너스 값: 본래 곡선 폭 × 보너스% (HP는 10 단위로 내림) */
export function ceilingBonusAmount(d: BonusSource, id: string | number, key: StatKey): number {
  const pct = typeof id === 'number' ? 0 : eggBonusPercent(d);
  if (!(pct > 0)) return 0;
  const raw = Math.floor((naturalStatWidth(id, key) * pct) / 100);
  return key === 'hp' ? Math.floor(raw / 10) * 10 : raw;
}

/** 배틀·화면에 쓰는 능력치 = 훈련한 능력치 + 디지에그화 보너스 */
export function effectiveStats(d: Pick<Digimon, 'stats' | 'speciesId' | 'isEgg' | 'eggs' | 'jogress'>): Stats {
  if (d.isEgg) return { ...d.stats };
  return Object.fromEntries(STAT_KEYS.map((k) => [k, d.stats[k] + ceilingBonusAmount(d, d.speciesId, k)])) as Stats;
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
    const bounds = statBounds(to, key), span = bounds.max - bounds.min, cap = bounds.max;
    const rebirth = key === 'hp' ? Math.trunc(span / 100) * percent
      : Math.trunc(Math.trunc(span * 10 / 100) * percent / 10);
    let carried = 0;
    if (oldSpecies !== undefined && oldStats) {
      const old = statBounds(oldSpecies, key), width = old.max - old.min;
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
