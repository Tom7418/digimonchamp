/**
 * 궁극체 이력 (웹판, 형규 지정 2027-01-02). 원작에 없다.
 * 한 디지몬이 키워지는 동안 거친 '서로 다른 궁극체'를 적어 두고, 그 디지몬에게만 보상한다.
 *  - 2종마다 능력치 +1%, 10종에 최대 5%. 디지에그화·챔피언십·등록 보너스 %와 더한다(곱하지 않음).
 *  - 5종·10종에 이 디지몬의 개체값 하나를 한 단계 올릴 기회 1번씩. 안 쓰면 남아 있고 다른 디지몬에게 쓸 수 없다(챔피언십 보상과 다른 점).
 *  - 진화하거나 조그레스해서 된 궁극체만 센다. 사냥으로 잡은 궁극체의 지금 모습은 세지 않는다.
 *  - 조그레스하면 몸과 짝이 저마다 결과 종을 적는다. 함께 있는 동안 능력치 보너스는 둘 중 큰 쪽(디지에그화 보너스와 같은 방식).
 * 이력은 디지에그가 되고 다시 태어나도 남는다.
 */
import { getSpecies, SPECIES } from './data';
import type { Digimon, SaveData } from './types';

export const MEGA_LOG = { kindsPerPercent: 2, maxPercent: 5, pickAt: [5, 10] } as const;
type LogSource = { megas?: readonly string[]; jogress?: { partner?: { megas?: readonly string[] } } } | null | undefined;
const isMega = (id: string | undefined): id is string => !!id && !!SPECIES[id] && getSpecies(id).stage === 6;

/** 이 디지몬이 거친 서로 다른 궁극체 수 */
export const megaCount = (d: LogSource) => new Set(d?.megas ?? []).size;
const percentOf = (kinds: number) => Math.min(MEGA_LOG.maxPercent, Math.floor(kinds / MEGA_LOG.kindsPerPercent));
/** 이력으로 붙는 능력치 보너스 %. 조그레스 몸은 짝과 큰 쪽 */
export const megaBonusPercent = (d: LogSource) => percentOf(Math.max(megaCount(d), megaCount(d?.jogress?.partner)));
/** 아직 쓰지 않은 이 디지몬 전용 개체값 올리기 횟수 */
export const megaPicksLeft = (d: Pick<Digimon, 'megas' | 'megaPicks'> | undefined) =>
  Math.max(0, MEGA_LOG.pickAt.filter((n) => megaCount(d) >= n).length - (d?.megaPicks ?? 0));
/** 다음 보상까지: 몇 종이 되면 무엇을 받는가. 다 받았으면 null */
export function nextMegaReward(kinds: number): { at: number; percent?: number; pick?: boolean } | null {
  for (let n = kinds + 1; n <= Math.max(MEGA_LOG.maxPercent * MEGA_LOG.kindsPerPercent, ...MEGA_LOG.pickAt); n++) {
    const percent = percentOf(n) > percentOf(n - 1) ? percentOf(n) : undefined, pick = MEGA_LOG.pickAt.some((p) => p === n);
    if (percent || pick) return { at: n, ...(percent ? { percent } : {}), ...(pick ? { pick } : {}) };
  }
  return null;
}
/**
 * 육성 화면 초상 칸의 테두리 단계 (형규 지정 2027-01-02). from = 그 단계가 시작되는 종 수.
 * 0~1 회색 · 2~3 브론즈 · 4~5 실버 · 6~7 골드 · 8~9 플래티넘 · 10 이상 다이아
 */
export const MEGA_TIERS = [
  { id: 'gray', name: '회색', from: 0 }, { id: 'bronze', name: '브론즈', from: 2 }, { id: 'silver', name: '실버', from: 4 },
  { id: 'gold', name: '골드', from: 6 }, { id: 'platinum', name: '플래티넘', from: 8 }, { id: 'diamond', name: '다이아', from: 10 },
] as const;
export const megaTier = (kinds: number) => [...MEGA_TIERS].reverse().find((t) => kinds >= t.from) ?? MEGA_TIERS[0];

/** to로 진화하면 이력이 몇 종이 되는가. 새 궁극체가 아니면 undefined (진화 알림용) */
export const newMegaCount = (d: LogSource, to: string) => (isMega(to) && !d?.megas?.includes(to) ? megaCount(d) + 1 : undefined);

/** 진화한 종을 이력에 더한다. 궁극체가 아니거나 이미 있으면 그대로 */
export function withMega<T extends Pick<Digimon, 'megas'>>(d: T, to: string): T {
  return newMegaCount(d, to) === undefined ? d : { ...d, megas: [...(d.megas ?? []), to] };
}
/** 진화로 바뀐 몸에 이력을 적는다. 조그레스한 몸이 일반 궁극체로 진화하면 짝도 함께 거친 것으로 본다 */
export function logMega(d: Digimon, to: string): Digimon {
  const own = withMega(d, to);
  return own.jogress && isMega(to) ? { ...own, jogress: { ...own.jogress, partner: withMega(own.jogress.partner, to) } } : own;
}
/**
 * 이력이 없던 저장: 지금 모습과 기억에 남은 궁극체(최대 2종)로 한 번만 채운다. 그보다 전에 거친 궁극체는 기록이 없어 알 수 없다.
 * 사냥으로 잡았는지도 옛 저장에는 남아 있지 않아 지금 모습은 모두 센다.
 */
export function upgradeMegaLog(save: SaveData): SaveData {
  if (save.megaLog || !Array.isArray(save.digimon)) return save;
  const fill = (d: Digimon): Digimon => {
    const found = [d.memory?.second?.[6], d.memory?.first?.[6], d.isEgg ? undefined : d.speciesId].filter(isMega);
    const own = found.reduce((x, id) => withMega(x, id), d);
    return own.jogress?.partner ? { ...own, jogress: { ...own.jogress, partner: withMega(fill({ ...own.jogress.partner, jogress: undefined }), d.speciesId) } } : own;
  };
  return { ...save, megaLog: 1, digimon: save.digimon.map(fill) };
}
