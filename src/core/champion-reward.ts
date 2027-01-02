/**
 * 챔피언십 본선 우승 보상 (웹판, 형규 지정 2027-01-01). 원작에는 상금만 있다.
 *  - 능력치: 첫 우승 뒤부터 우승마다 모든 능력치 +1%, 11번째 우승에 최대 10%. 디지에그화 보너스 %와 더해 계산한다(곱하지 않음).
 *  - 개체값: 첫 우승을 포함해 우승마다 디지몬 한 마리의 개체값(잠재력) 하나를 골라 한 단계 올린다. 횟수 제한 없이 계속 받고, 안 쓰면 쌓인다.
 * 우승은 해마다 한 번만 센다(SaveData.championYears). 옛 저장의 우승은 1번으로 본다.
 */
import { megaPicksLeft } from './mega-log';
import { potentialGrade } from './stats';
import type { Digimon, SaveData, StatKey } from './types';

export const CHAMPION_BONUS = { perWin: 1, maxPercent: 10 } as const;
type WinSource = Pick<SaveData, 'championYears' | 'championPicks'>;
/** 본선 우승 횟수 (올해 우승 포함) */
export const championWins = (save: Pick<SaveData, 'championYears'>) => new Set(save.championYears ?? []).size;
/** 우승으로 모든 디지몬에게 붙는 능력치 보너스 % (1번째 0, 2번째 1 … 11번째 10) */
export const championBonusPercent = (save: Pick<SaveData, 'championYears'>) =>
  Math.min(CHAMPION_BONUS.maxPercent, Math.max(0, championWins(save) - 1) * CHAMPION_BONUS.perWin);
/** 아직 쓰지 않은 개체값 올리기 횟수 */
export const championPicksLeft = (save: WinSource) => Math.max(0, championWins(save) - (save.championPicks ?? 0));

const GRADE_FLOOR = [0, 0.1, 0.4, 0.7, 0.9, 1] as const;
/**
 * 한 단계 올린 잠재력. 등급 안의 자리를 그대로 옮긴다(B의 가운데 → A의 가운데). 등급 맨 아래로만 옮기면
 * 높은 B가 낮은 B보다 훨씬 적게 오르기 때문이다. S는 더 올릴 수 없다(null)
 */
export function raisedPotential(p: number | undefined): number | null {
  if (p === undefined || !Number.isFinite(p)) return null;
  const q = Math.max(0, Math.min(1, p)), i = 'DCBAS'.indexOf(potentialGrade(q));
  if (i >= 4) return null;
  // 소수 오차로 두 단계를 오르지 않게 등급 안의 자리를 0.999까지로 둔다
  const rate = Math.min(0.999, (q - GRADE_FLOOR[i]) / (GRADE_FLOOR[i + 1] - GRADE_FLOOR[i]));
  return GRADE_FLOOR[i + 1] + rate * (GRADE_FLOOR[i + 2] - GRADE_FLOOR[i + 1]);
}
/** 궁극체 이력(5종·10종)으로 받은 횟수로 이 디지몬의 개체값 하나를 한 단계 올린다. 올릴 수 없으면 저장을 그대로 돌려준다 */
export function raiseMegaPotential(save: SaveData, uid: number, key: StatKey): SaveData {
  const d = save.digimon.find((x) => x.uid === uid), next = raisedPotential(d?.potential?.[key]);
  if (!d || d.isEgg || next === null || !megaPicksLeft(d)) return save;
  return { ...save, digimon: save.digimon.map((x) => (x.uid === uid ? { ...x, megaPicks: (x.megaPicks ?? 0) + 1, potential: { ...x.potential, [key]: next } } : x)) };
}
/** 이 디지몬에서 올릴 수 있는 개체값인가 (알·S·남은 횟수 없음은 안 됨) */
export const canRaisePotential = (save: WinSource, d: Digimon | undefined, key: StatKey) =>
  championPicksLeft(save) > 0 && !!d && !d.isEgg && raisedPotential(d.potential?.[key]) !== null;
/** 개체값 하나를 한 단계 올리고 횟수를 하나 쓴다. 올릴 수 없으면 저장을 그대로 돌려준다 */
export function raisePotential(save: SaveData, uid: number, key: StatKey): SaveData {
  const d = save.digimon.find((x) => x.uid === uid);
  if (!d || !canRaisePotential(save, d, key)) return save;
  const next = raisedPotential(d.potential![key])!;
  return { ...save, championPicks: (save.championPicks ?? 0) + 1,
    digimon: save.digimon.map((x) => (x.uid === uid ? { ...x, potential: { ...x.potential, [key]: next } } : x)) };
}
