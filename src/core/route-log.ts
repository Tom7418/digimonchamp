/**
 * 진화 루트 완성 (웹판, 형규 지정 2027-01-02). 한 종에서 갈 수 있는 진화를 모두 직접 해 보면 도감에 금색 문장이 붙는다.
 *  - 원작 도감도 그 길로 진화시켜 본 종만 진화형태에 그림을 보인다(테이머 +0x5C6). 보상(문장)은 웹판 추가.
 *  - 세는 길은 save.evoRoutes: 진화표에 있는 진화(care.ts learnRoutes)와 조그레스(jogress.ts, 몸과 짝 둘 다). 기억 진화는 세지 않는다.
 *  - 갈래가 하나뿐인 종(완전체 39종 등)은 한 번만 진화해도 받고, 여럿이면 모두 채워야 받는다. 조그레스 재료가 되는 종은 조그레스까지 해야 한다.
 *    일반 진화가 없는 궁극체도 조그레스 재료면(워그레이몬 등) 대상이 된다.
 *  - 문장은 save.routeMedals에 따로 적는다. 나중에 그 종에 새 진화가 생겨 다시 덜 채운 상태가 되어도 받은 문장은 남는다.
 */
import { getSpecies, SPECIES } from './data';
import { isJogressSpecies, jogressPartnersOf, jogressResult } from './jogress';
import type { Digimon, SaveData } from './types';

type RouteSource = Partial<Pick<SaveData, 'evoRoutes' | 'routeMedals'>>;
export const evoRoute = (from: string, to: string) => `${from}>${to}`;
/** 이 종에서 진화표나 조그레스로 갈 수 있는 종 (같은 종으로 가는 조건이 여럿이면 한 번) */
export const routeTargets = (id: string): string[] => (SPECIES[id] ? [...new Set([...getSpecies(id).evos.map((e) => e.to), ...jogressPartnersOf(id).map((j) => j.result)])] : []);
export function routeProgress(save: RouteSource, id: string): { done: string[]; total: number; complete: boolean } {
  const known = new Set(save.evoRoutes ?? []), targets = routeTargets(id), done = targets.filter((to) => known.has(evoRoute(id, to)));
  return { done, total: targets.length, complete: targets.length > 0 && done.length === targets.length };
}
/** 문장을 받은 종인가 */
export const hasRouteMedal = (save: RouteSource, id: string) => !!save.routeMedals?.includes(id);
/** 문장을 받은 뒤 새로 생겨 아직 안 가 본 루트 수 (형규 지정 2027-01-02: 문장은 뺏지 않고 새 루트만 알린다) */
export function newRouteCount(save: RouteSource, id: string): number {
  if (!hasRouteMedal(save, id)) return 0;
  const { done, total } = routeProgress(save, id);
  return total - done.length;
}
/** 문장을 받을 수 있는 종 수와 받은 수 */
export const routeMedalCount = (save: RouteSource) => ({
  done: (save.routeMedals ?? []).filter((id) => SPECIES[id]).length,
  total: Object.keys(SPECIES).filter((id) => routeTargets(id).length).length,
});
/** 길을 모두 채웠는데 아직 문장이 없는 종 */
export const newRouteMedals = (save: RouteSource, ids: Iterable<string> = Object.keys(SPECIES)) =>
  [...new Set(ids)].filter((id) => !hasRouteMedal(save, id) && routeProgress(save, id).complete);

/** 조그레스한 길을 몸과 짝 둘 다에 적고, 새로 완성한 종을 돌려준다 */
export function learnJogress(save: SaveData, parts: readonly [string, string], result: string): { save: SaveData; medals: string[] } {
  const routes = [...new Set([...(save.evoRoutes ?? []), ...parts.map((id) => evoRoute(id, result))])];
  const next = { ...save, evoRoutes: routes }, medals = newRouteMedals(next, parts);
  return { save: medals.length ? { ...next, routeMedals: [...(save.routeMedals ?? []), ...medals] } : next, medals };
}
/** 조그레스를 길로 세기 전 저장: 지금 함께 있는 몸과 짝에서 조그레스한 길을 되살린다. 몸이 그 뒤 일반 궁극체로 진화했으면 기억에서 찾는다 */
export function jogressRoutesOf(digimon: readonly Digimon[]): string[] {
  return digimon.flatMap((d) => {
    const partner = d.jogress?.partner?.speciesId, result = [d.speciesId, d.memory?.first?.[5], d.memory?.first?.[6]].find((id) => id && isJogressSpecies(id));
    if (!partner || !result) return [];
    const mate = jogressPartnersOf(partner).find((j) => j.result === result)?.partner;
    return mate && jogressResult(partner, mate) === result ? [evoRoute(partner, result), evoRoute(mate, result)] : [];
  });
}
