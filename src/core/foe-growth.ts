/**
 * 상대 디지몬의 연차 상승 (웹판, 형규 지정 2026-12-31 ~ 2027-01-01). 원작에는 없다 — 원작 NPC는 능력치가 늘 같다.
 *  - 능력치마다 종 범위(최저 0% ~ 최고 100%) 안의 원작 위치에 '단계 × %p'를 더한다. 원작이 최저보다 낮은 팀(공격 −16% 등)은 그 차이를 그대로 안고 오른다.
 *  - 종 최고치를 넘으면 오르는 폭이 절반이 되고 멈추지 않는다. TP만은 종 최고치에서 멈춘다(형규 지정 2027-01-01).
 *  - 프리 배틀: 1년차는 원작 그대로, 2년차부터 해마다 한 단계.
 *  - 타이틀 매치: 처음 딸 때까지 원작 그대로, 딴 해부터 지난 해만큼.
 *  - 챔피언십은 따로 정한다(championship-growth.ts). 우승한 해는 SaveData.championYears.
 * 값의 근거는 docs/design.md '상대 연차 상승'.
 */
import { dateOf, statBounds } from './data';
import { STAT_KEYS, type SaveData, type StatKey, type Stats } from './types';

/** 한 단계(1년)에 오르는 %p (종 최저~최고 폭 기준) */
export const FOE_GROWTH: Record<StatKey, number> = { hp: 10, tp: 4, atk: 2, def: 2, int: 2, spd: 2 };
/** 종 최고치를 넘은 몫에 곱하는 배율 */
export const FOE_OVER_RATE = 0.5;
/** 종 최고치를 넘지 못하는 능력치 */
export const FOE_CAPPED: readonly StatKey[] = ['tp'];

/** steps단계 오른 능력치. 0단계 이하면 원작 값 그대로 */
export function grownStats(speciesId: string, stats: Stats, steps: number): Stats {
  const n = Math.max(0, Math.floor(steps));
  if (!n) return { ...stats };
  const out = { ...stats };
  for (const k of STAT_KEYS) {
    const b = statBounds(speciesId, k), width = b.max - b.min;
    if (!(width > 0)) continue;
    const gain = (width * FOE_GROWTH[k] * n) / 100, cap = Math.max(b.max, stats[k]);
    const full = Math.min(gain, cap - stats[k]);
    const value = stats[k] + full + (gain - full) * (FOE_CAPPED.includes(k) ? 0 : FOE_OVER_RATE);
    out[k] = k === 'hp' ? Math.floor(value / 10) * 10 : Math.round(value);
  }
  return out;
}
export const growFoes = <T extends { speciesId: string; stats: Stats }>(foes: T[], steps: number): T[] =>
  (steps > 0 ? foes.map((f) => ({ ...f, stats: grownStats(f.speciesId, f.stats, steps) })) : foes);

/** 프리 배틀 상대의 단계: 2년차 1, 3년차 2 … */
export const freeGrowthSteps = (save: Pick<SaveData, 'clock'>) => Math.max(0, dateOf(save.clock).year - 1);
/** 타이틀 홀더의 단계: 아직 못 딴 타이틀은 0, 딴 타이틀은 처음 딴 해부터 지난 해 수 */
export function titleGrowthSteps(save: Pick<SaveData, 'clock' | 'titles' | 'titleYears'>, id: string): number {
  if (!save.titles?.includes(id)) return 0;
  const year = dateOf(save.clock).year;
  return Math.max(0, year - (save.titleYears?.[id] ?? year));
}
