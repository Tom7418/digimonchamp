/**
 * 조그레스 진화 (웹판 규칙, 원작 디지몬 챔피언십에는 없음 — docs/jogress.md '한눈에 보기'가 기준).
 * 정해진 짝 두 마리가 조그레스 케이지에 함께 있고 결과 세대가 랭크 진화 한도 안이면 합칠 수 있다.
 * 먼저 넣은 쪽이 몸(uid·이름·성격·유대), 나중 쪽은 몸 안 jogress.partner에 통째로 보관한다. 직접 나누는 기능은 없다.
 * 수명 끝에 몸과 짝이 각자 알로 돌아간다(care.ts toEgg). 조그레스 계열이 아닌 종으로 진화하면 그때 짝이 알로 풀린다(isJogressLine).
 */
import jogressRaw from '../data/jogress.txt?raw';
import { baseResist, getCage, getSpecies, resistBounds, RESIST_ORDER, SPECIES, type ResistKey } from './data';
import { maxStageForRank } from './evolution';
import { digimonBounds, evolvedResistance, evolvedStats } from './stats';
import { capacityOf, tamerRank } from './titles';
import { STAT_KEYS, type ApKey, type Digimon, type SaveData, type Stats } from './types';
import type { Rng } from './rng';
import { remember } from './care';

export interface JogressRecipe { result: string; parts: [string, string] }
export const JOGRESS: JogressRecipe[] = jogressRaw.split(/\r?\n/).filter((l) => l.trim() && !l.startsWith('#')).map((l) => {
  const [result, parts] = l.split('|');
  const [a, b] = parts.split(',');
  return { result: result.trim(), parts: [a.trim(), b.trim()] };
});
/** 시작 능력치 보너스: 두 부모 평균 × 1.15 (형규 2026-11-30) */
export const JOGRESS_BONUS = 0.15;

export const isJogressSpecies = (id: string) => JOGRESS.some((r) => r.result === id);
/**
 * 조그레스 계열 종 (형규 지정 2026-12-14): 조그레스 결과 종, 그리고 조그레스 계열 종에서만 진화해 오는 종(파일드라몬 → 황제드라몬).
 * 조그레스한 몸이 이 계열로 진화하면 짝을 계속 품고, 계열이 아닌 종(토우몬 → 바이킹몬, 실피드몬 → 발키리몬처럼
 * 다른 종에서도 오는 일반 궁극체)으로 진화하면 그 순간 짝이 자기 알로 돌아간다(care.ts evolveDigimon).
 */
let jogressLine: Set<string> | null = null;
export function isJogressLine(id: string): boolean {
  if (!jogressLine) {
    const all = Object.values(SPECIES), line = new Set(JOGRESS.map((r) => r.result));
    for (let grew = true; grew;) {
      grew = false;
      for (const s of all) {
        if (line.has(s.id)) continue;
        const from = all.filter((o) => o.evos.some((e) => e.to === s.id));
        if (from.length && from.every((o) => line.has(o.id))) { line.add(s.id); grew = true; }
      }
    }
    jogressLine = line;
  }
  return jogressLine.has(id);
}
/** 두 종이 짝이면 결과 종 */
export function jogressResult(a: string, b: string): string | null {
  return JOGRESS.find((r) => (r.parts[0] === a && r.parts[1] === b) || (r.parts[0] === b && r.parts[1] === a))?.result ?? null;
}
/** 이 종이 재료인 조합들 (진화 조건창의 '조그레스' 줄) */
export const jogressPartnersOf = (id: string) => JOGRESS.flatMap((r) => (r.parts[0] === id ? [{ partner: r.parts[1], result: r.result }] : r.parts[1] === id ? [{ partner: r.parts[0], result: r.result }] : []));

export interface JogressPair { cage: string; uids: [number, number]; result: string; blocked?: 'rank' | 'capacity' }
/** 조그레스 케이지마다 짝이 맞는 두 마리. blocked가 있으면 지금은 할 수 없음 */
export function jogressPairs(save: SaveData): JogressPair[] {
  const groups = new Map<string, Digimon[]>();
  for (const d of save.digimon) {
    if (!d.cageInstance || !getCage(d.cage).jogress) continue;
    groups.set(d.cageInstance, [...(groups.get(d.cageInstance) ?? []), d]);
  }
  const out: JogressPair[] = [];
  const rank = tamerRank(save);
  const used = save.digimon.reduce((n, d) => n + (d.isEgg ? 0 : getSpecies(d.speciesId).size), 0);
  for (const [cage, list] of groups) {
    if (list.length !== 2 || list.some((d) => d.isEgg || d.jogress)) continue;
    const [a, b] = list;
    const result = jogressResult(a.speciesId, b.speciesId);
    if (!result) continue;
    const after = used - getSpecies(a.speciesId).size - getSpecies(b.speciesId).size + getSpecies(result).size;
    const blocked = getSpecies(result).stage > maxStageForRank(rank) ? 'rank' : after > capacityOf(save) ? 'capacity' : undefined;
    out.push({ cage, uids: [a.uid, b.uid], result, ...(blocked ? { blocked } : {}) });
  }
  return out;
}

const absResist = (d: Digimon, species: string, rel?: Partial<Record<ResistKey, number>>) =>
  Object.fromEntries(RESIST_ORDER.map((k) => [k, baseResist(species)[k] + (rel?.[k] ?? 0)])) as Record<ResistKey, number>;

/**
 * 조그레스 실행. body = 먼저 케이지에 넣은 쪽. 능력치마다 부모별로 '결과 종으로 평범하게 진화한 값'과 '지금 값' 중 큰 쪽을 잡고,
 * 두 값의 평균 × 1.15와 큰 부모 값 중 큰 쪽을 결과 종 범위(개체 최대치 보너스 포함)로 자른다. 내성도 같은 식.
 * 최대치 보너스는 능력치마다 두 부모 중 높은 쪽. 부모 훈련 1/4 이월은 evolvedStats(원작 진화 규칙) 안에 들어 있다.
 */
export function jogress(save: SaveData, bodyUid: number, partnerUid: number, rng: Rng): { ok: true; save: SaveData; result: string } | { ok: false; reason: string } {
  const body = save.digimon.find((d) => d.uid === bodyUid), partner = save.digimon.find((d) => d.uid === partnerUid);
  if (!body || !partner) return { ok: false, reason: '디지몬을 찾을 수 없습니다.' };
  const pair = jogressPairs(save).find((p) => p.uids.includes(bodyUid) && p.uids.includes(partnerUid));
  if (!pair) return { ok: false, reason: '조그레스 케이지에 짝이 맞는 두 마리가 있어야 합니다.' };
  if (pair.blocked === 'rank') return { ok: false, reason: '테이머 랭크가 낮아 아직 조그레스할 수 없습니다.' };
  if (pair.blocked === 'capacity') return { ok: false, reason: '용량이 부족해 조그레스할 수 없습니다.' };
  const to = pair.result;
  const parents = [body, partner].map((p) => ({ p, evolved: evolvedStats(p, to, p.eggs, rng), resist: evolvedResistance(p, to, p.eggs, rng) }));
  const stats = {} as Stats;
  for (const k of STAT_KEYS) {
    const v = parents.map(({ p, evolved }) => Math.max(evolved[k], p.stats[k]));
    const raw = Math.max(((v[0] + v[1]) / 2) * (1 + JOGRESS_BONUS), Math.max(...v));
    const b = digimonBounds(null, to, k); // 원작 범위로 자른다 (보너스는 effectiveStats가 따로 더함)
    const n = Math.max(b.min, Math.min(b.max, k === 'hp' ? Math.round(raw / 10) * 10 : Math.round(raw)));
    stats[k] = n;
  }
  const base = baseResist(to);
  const resistance = {} as Record<ResistKey, number>;
  for (const k of RESIST_ORDER) {
    const v = parents.map(({ p, resist }) => Math.max(base[k] + (resist[k] ?? 0), absResist(p, p.speciesId, p.resistance)[k]));
    const raw = Math.max(((v[0] + v[1]) / 2) * (1 + JOGRESS_BONUS), Math.max(...v));
    const b = resistBounds(to, k);
    resistance[k] = Math.max(b.min, Math.min(b.max, Math.round(raw))) - base[k];
  }
  const ap = Object.fromEntries(Object.keys(body.ap).map((k) => [k, 0])) as Record<ApKey, number>;
  const kept: Digimon = { ...partner };
  const next: Digimon = {
    ...body, speciesId: to, stageAge: 0, stats, resistance, statVersion: 1, ap, hpNow: stats.hp, rottenEaten: 0,
    memory: remember(body), injuryRisk: 0, lifeExtended: false, mateMinutes: 0, contagionMinutes: 0, lonelyMinutes: 0, crampedMinutes: 0,
    jogress: { partner: kept },
  };
  const digimon = save.digimon.filter((d) => d.uid !== partnerUid).map((d) => (d.uid === bodyUid ? next : d));
  return { ok: true, result: to, save: { ...save, digimon, seen: save.seen.includes(to) ? save.seen : [...save.seen, to] } };
}
