/**
 * 챔피언십 상대의 성장 (웹판, 형규 지정 2027-01-01). 원작에는 없다 — 원작 팀은 몇 번을 우승해도 늘 같다.
 *  - 기준은 본선 우승 횟수 L(올해 전까지 우승한 해의 수). 첫 우승 전(L = 0)은 원작 그대로이고, 우승한 해에 다시 나가도 그해는 그대로다.
 *  - 주된 변화는 진화: 팀의 완전체가 진화표(evolutions.txt)에 있는 궁극체로 한 마리씩 바뀐다. 본선은 결승 팀부터, 예선은 2번 우승마다 팀당 한 마리.
 *  - 훈련·개체값(잠재력)·디지에그화는 플레이어와 같은 규칙으로 조금씩 오른다. TP만은 종 최고치를 넘지 않는다.
 *  - 본선을 5번 우승하면 결승에 조그레스가 든 새 팀이 절반 확률로 나온다(훈련 0%). 조그레스가 없어도 이길 수 있게 맞춘 값이다.
 * 값의 근거(시뮬레이션)는 docs/design.md '챔피언십 상대 성장'.
 */
import { baseResist, dateOf, getSpecies, statBounds } from './data';
import { championshipTeam, foePersonality, npcTeam, npcTeamFoes, randomFoeTactic, type Entrant } from './battle';
import { ceilingBonusAmount, potentialCap } from './stats';
import type { Rng } from './rng';
import { STAT_KEYS, type SaveData, type Stats } from './types';

export type ChampId = 'prelim' | 'final';
/** 올해 전까지의 본선 우승 횟수 */
export const championshipLevel = (save: Pick<SaveData, 'clock' | 'championYears'>) => {
  const year = dateOf(save.clock).year;
  return new Set((save.championYears ?? []).filter((y) => y < year)).size;
};

/** 팀 번호 → 세 자리의 진화 대상 (null = 이미 궁극체). 모두 진화표의 완전체 → 궁극체 갈래다(tests에서 검사) */
export const CHAMP_EVOLUTIONS: Readonly<Record<number, readonly (string | null)[]>> = {
  // 예선 1회전
  71: ['피노키몬', '프린스콩알몬', '헤라크레스캅테리몬'], 72: ['미러지가오몬', '스컬맘모스몬', '다이아나몬'], 73: ['샤벨레오몬', '그랜쿠가몬', '로제몬'],
  74: ['세인트가르고몬', '세인트가르고몬', '스컬맘모스몬'], 75: ['그리폰몬', '파라오몬', '파라오몬'], 76: ['푸쿠몬', '프린스콩알몬', '프레시오몬'],
  // 예선 2회전
  77: [null, '헤라크레스캅테리몬', null], 78: [null, '피노키몬', '프린스콩알몬'], 79: ['메탈시드라몬', '바이킹몬', '세인트가르고몬'],
  80: ['미러지가오몬', null, '스컬맘모스몬'], 81: ['피에몬', '발키리몬', '페닉스몬'], 82: ['푸쿠몬', '메탈에테몬', '기가시드라몬'],
  // 예선 결승
  83: ['로제몬', '발키리몬', '피노키몬'], 84: [null, '이글몬', '이글몬'], 85: ['워그레이몬', '그랜쿠가몬', '세인트가르고몬'], 86: ['워그레이몬', '블랙워그레이몬', '파워드라몬'],
  // 본선
  87: [null, null, '피에몬'], 88: [null, '피에몬', '파라오몬'], 89: [null, '세인트가르고몬', '지드가루몬'], 90: [null, null, null],
  91: [null, null, null], 92: [null, '푸쿠몬', null], 93: ['메탈에테몬', null, null],
  94: [null, null, '헤라크레스캅테리몬'], 95: [null, null, '로제몬'],
  96: [null, null, null], 97: [null, '샤잉레이몬', '파워드라몬'],
  98: [null, '스컬맘모스몬', null],
};

/** 본선 5번 우승 뒤 결승에 나오는 웹판 추가 팀 (조그레스 1 + 궁극체 2). 훈련하지 않은 종 최저 능력치 */
export const CHAMP_JOGRESS_LEVEL = 5;
export const CHAMP_JOGRESS_CHANCE = 0.5;
export const CHAMP_JOGRESS_TEAMS: readonly { name: string; members: readonly (readonly [speciesId: string, nick: string])[] }[] = [
  { name: '하얀 기사단', members: [['오메가몬', '갤러해드'], ['워그레이몬', '브레이브'], ['메탈가루몬', '펜리르']] },
  { name: '하늘의 지배자', members: [['엑자몬', '와이번'], ['그리폰몬', '제피로스'], ['이글몬', '썬더버드']] },
];

export interface ChampPlan { /** 훈련 % */ training: number; /** 잠재력 0~1 */ potential: number; eggs: number; /** 진화하는 마릿수 */ evolved: number }
const upTo = (v: number, max: number) => Math.max(0, Math.min(max, v));
/** 우승 횟수와 라운드(0부터)의 성장 값. 첫 우승 전은 null(원작 그대로) */
export function championshipPlan(id: ChampId, level: number, round: number): ChampPlan | null {
  if (!(level > 0)) return null;
  const n = level - 1;
  return id === 'final'
    ? { training: upTo(4 * round + 7 * n, 75), potential: upTo(0.1 + 0.07 * n, 0.8), eggs: upTo(2 * level, 20), evolved: Math.max(0, level + round - 4) }
    : { training: upTo(3 * round + 3 * n, 40), potential: upTo(0.05 * n, 0.5), eggs: upTo(level, 10), evolved: Math.floor(level / 2) };
}

/** 원작 능력치에서 시작해 훈련·잠재력·디지에그화 몫을 올린다. 원작보다 낮아지지 않는다 */
export function raisedStats(speciesId: string, stats: Stats, plan: Pick<ChampPlan, 'training' | 'potential' | 'eggs'>): Stats {
  const out = { ...stats };
  for (const k of STAT_KEYS) {
    const b = statBounds(speciesId, k), cap = potentialCap(b.max, plan.potential, k);
    const trained = Math.max(stats[k], b.min + (Math.max(0, cap - b.min) * plan.training) / 100);
    const base = k === 'hp' ? Math.floor(trained / 10) * 10 : Math.round(trained);
    const value = base + ceilingBonusAmount({ eggs: plan.eggs }, speciesId, k, base);
    out[k] = k === 'tp' ? Math.min(value, Math.max(b.max, stats.tp)) : value;
  }
  return out;
}
const lowestStats = (id: string) => Object.fromEntries(STAT_KEYS.map((k) => [k, statBounds(id, k).min])) as Stats;

export interface ChampLineup { name: string; /** 로비에 보일 종과 별명 */ members: { speciesId: string; nick: string }[]; foes: Entrant[] }
/** 이 라운드의 상대 팀을 정하고, 우승 횟수만큼 키운다 */
export function championshipLineup(id: string, round: number, level: number, rng: Rng): ChampLineup | null {
  const no = championshipTeam(id, round, rng), team = no === null ? null : npcTeam(no);
  const original = no === null ? null : npcTeamFoes(no, rng);
  if (no === null || !team || !original) return null;
  const plan = championshipPlan(id as ChampId, level, round);
  const lastRound = championshipTeam(id, round + 1, () => 0) === null;
  if (id === 'final' && lastRound && level >= CHAMP_JOGRESS_LEVEL && rng() < CHAMP_JOGRESS_CHANCE) {
    const t = CHAMP_JOGRESS_TEAMS[Math.floor(rng() * CHAMP_JOGRESS_TEAMS.length)];
    const members = t.members.map(([speciesId, nick]) => ({ speciesId, nick }));
    // 성격·작전은 프리 배틀처럼 난수, 내성은 종 내성, 능력치는 종 최저치
    const foes = members.map(({ speciesId }) => {
      const personality = foePersonality(speciesId, rng);
      return { speciesId, stats: lowestStats(speciesId), resist: { ...baseResist(speciesId) }, personality, mode: randomFoeTactic(personality, rng) };
    });
    return { name: t.name, members, foes };
  }
  let left = plan?.evolved ?? 0;
  const members = team.members.map((m) => ({ speciesId: m.speciesId, nick: m.nick }));
  const foes = original.map((f, i) => {
    const to = left > 0 ? CHAMP_EVOLUTIONS[no]?.[i] : null;
    if (!to || getSpecies(f.speciesId).stage >= 6) return plan ? { ...f, stats: raisedStats(f.speciesId, f.stats, plan) } : f;
    left -= 1;
    members[i].speciesId = to;
    return { ...f, speciesId: to, resist: { ...baseResist(to) }, stats: raisedStats(to, lowestStats(to), plan!) };
  });
  return { name: team.name, members, foes };
}
