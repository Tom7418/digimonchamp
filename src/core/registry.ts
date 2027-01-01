/**
 * 디지몬 등록 (2회차 도감 보상, 웹판 — 원작에 없음. 형규 지정 2026-12-15 ~ 2027-01-01).
 *  - 챔피언십 본선에서 처음 우승하면 열린다. 키운 디지몬을 등록하면 사육장에서 떠나고(되돌릴 수 없음) 그 종의 점수를 한 번 받는다.
 *  - 유년기Ⅰ부터 등록할 수 있다. 점수: 1·1·2·3·4·5, 조그레스 완전체 5·조그레스 궁극체 6. 조그레스한 디지몬은 짝도 함께 떠난다.
 *  - 보상은 점수마다가 아니라 정해진 점수에 닿을 때 받는다. 능력치 합계는 10%까지.
 * 단계는 앞으로 늘어날 종까지 보고 잡았다: 지금 233종 734점, 추가 예정 123종을 모두 넣으면 약 1,098점.
 * 그래서 마지막 두 단계의 능력치(+9%·+10%)는 종이 더 늘어야 닿는다.
 */
import { getSpecies, isJogressCurve, SPECIES } from './data';
import { championBonusPercent } from './champion-reward';
import type { Digimon, SaveData } from './types';

/** 세대별 점수 (번호 = 세대) */
export const REGISTRY_POINTS = [0, 1, 1, 2, 3, 4, 5] as const;
/** 조그레스 종의 점수 (세대 5·6) */
export const REGISTRY_JOGRESS_POINTS: Readonly<Record<number, number>> = { 5: 5, 6: 6 };
export type RegistryKind = 'stat' | 'capacity' | 'prize' | 'card';
/** 점수에 닿으면 그 종류의 보상이 value로 바뀐다 (더하지 않는 합계 값) */
export const REGISTRY_REWARDS: readonly { at: number; kind: RegistryKind; value: number }[] = [
  { at: 10, kind: 'capacity', value: 10 }, { at: 30, kind: 'stat', value: 1 }, { at: 50, kind: 'prize', value: 10 }, { at: 70, kind: 'stat', value: 2 },
  { at: 100, kind: 'capacity', value: 20 }, { at: 130, kind: 'stat', value: 3 }, { at: 160, kind: 'card', value: 16 }, { at: 200, kind: 'stat', value: 4 },
  { at: 240, kind: 'capacity', value: 40 }, { at: 280, kind: 'stat', value: 5 }, { at: 340, kind: 'prize', value: 20 }, { at: 400, kind: 'stat', value: 6 },
  { at: 460, kind: 'capacity', value: 60 }, { at: 530, kind: 'stat', value: 7 }, { at: 600, kind: 'card', value: 32 }, { at: 680, kind: 'stat', value: 8 },
  { at: 760, kind: 'capacity', value: 80 }, { at: 850, kind: 'stat', value: 9 }, { at: 930, kind: 'capacity', value: 100 }, { at: 1000, kind: 'stat', value: 10 },
];
export const REGISTRY_STAT_MAX = 10;
export const REGISTRY_LABEL: Record<RegistryKind, (v: number) => string> = {
  stat: (v) => `모든 능력치 +${v}%`, capacity: (v) => `사육 용량 +${v}G`, prize: (v) => `배틀 상금 +${v}%`, card: (v) => `메모리카드 +${v}G`,
};
type Source = Partial<Pick<SaveData, 'registry'>>;

export function registryPoint(speciesId: string): number {
  if (!SPECIES[speciesId]) return 0;
  const stage = getSpecies(speciesId).stage;
  return (isJogressCurve(speciesId) ? REGISTRY_JOGRESS_POINTS[stage] : undefined) ?? REGISTRY_POINTS[stage] ?? 0;
}
export const registryCount = (save: Source) => Object.keys(save.registry ?? {}).filter((id) => SPECIES[id]).length;
export const registryScore = (save: Source) => Object.keys(save.registry ?? {}).reduce((n, id) => n + registryPoint(id), 0);
/** 지금 있는 종을 모두 등록했을 때의 점수 */
export const registryMaxScore = () => Object.keys(SPECIES).reduce((n, id) => n + registryPoint(id), 0);
/** 지금 점수로 받는 보상 합계 */
export function registryBonus(save: Source): Record<RegistryKind, number> {
  const out = { stat: 0, capacity: 0, prize: 0, card: 0 };
  if (!save.registry) return out;
  const score = registryScore(save);
  for (const r of REGISTRY_REWARDS) if (score >= r.at) out[r.kind] = r.value;
  return out;
}
export const nextRegistryReward = (save: Source) => { const score = registryScore(save); return REGISTRY_REWARDS.find((r) => r.at > score) ?? null; };

/** 테이머가 모든 디지몬에게 주는 능력치 % = 챔피언십 우승 + 디지몬 등록. 디지에그화 보너스와 더해 쓴다 */
export const tamerBonusPercent = (save: Pick<SaveData, 'championYears' | 'registry'>) => championBonusPercent(save) + registryBonus(save).stat;
/** 사냥에 들고 가는 메모리카드 용량 = 산 카드 + 등록 보상 */
export const memoryCapacityOf = (save: Pick<SaveData, 'memoryCard' | 'registry'>) => save.memoryCard + registryBonus(save).card;
/** 배틀로 번 돈에 등록 보상만큼 더 붙는 돈 */
export const prizeBonus = (save: Source, gained: number) => Math.floor((Math.max(0, gained) * registryBonus(save).prize) / 100);

/** 등록할 수 없는 까닭. 할 수 있으면 null */
export function registerReason(save: SaveData, d: Digimon | undefined): string | null {
  if (!save.champion) return '챔피언십 본선에서 우승하면 등록할 수 있습니다.';
  if (!d) return '디지몬을 찾을 수 없습니다.';
  if (d.isEgg) return '디지에그는 등록할 수 없습니다.';
  if (save.registry?.[d.speciesId] !== undefined) return '이미 등록한 종입니다.';
  if (save.digimon.length <= 1) return '마지막 디지몬은 등록할 수 없습니다.';
  return null;
}
/** 디지몬을 등록한다. 사육장에서 떠나고(짝도 함께) 사냥터에도 다시 나오지 않는다. gained = 새로 받은 단계 */
export function registerDigimon(save: SaveData, uid: number): { ok: boolean; save: SaveData; message: string; gained: typeof REGISTRY_REWARDS } {
  const d = save.digimon.find((x) => x.uid === uid), why = registerReason(save, d);
  if (why || !d) return { ok: false, save, message: why ?? '', gained: [] };
  const before = registryScore(save);
  const next: SaveData = { ...save, registry: { ...save.registry, [d.speciesId]: save.clock }, digimon: save.digimon.filter((x) => x.uid !== uid) };
  const after = registryScore(next);
  return { ok: true, save: next, message: `${getSpecies(d.speciesId).name} 등록! +${after - before}점 (합계 ${after}점)`, gained: REGISTRY_REWARDS.filter((r) => r.at > before && r.at <= after) };
}
