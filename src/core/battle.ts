import { effectiveStats } from './stats';
import reactionFrames from '../data/reaction-frames.json';
import { ADDED_DIGIMON, isJogressCurve, baseResist, resistBounds, getSpecies, originalSpecies, RESIST_CURVE, RESIST_CURVE_EXT, RESIST_ORDER, speciesByStage, STAT_CURVES, ORIGINAL_CURVE_TOP, typicalStats, type ResistKey } from './data';
import { basicRecordOf, battleSkills, type BattleSkill } from './battle-skills';
import formula from '../data/battle-formula.json';
import shotData from '../data/battle-shots.json';
import hitboxData from '../data/battle-hitboxes.json';
import { supportSkills, useSupport, reviveSupport, tickRevival, buffMultiplier, battleElement, revivalReserve, type BattleBuff, type SupportSkill } from './support-skills';
import { pick, range, roll103, seeded, type Rng } from './rng';
import freeRaw from '../data/free-battles.txt?raw';
import holderRaw from '../data/title-holders.txt?raw';
import { CHAMP_TEAMS } from './titles';
import { PERSONALITIES, type AttackMode, type SpeciesAttr, type Digimon, type Personality, type Stage, type Stats } from './types';

export const ARENA = { w: 480, h: 250 };
const ORIGINAL_ARENA = { w: 416, h: 272 };
/** 배틀 제한 시간(초): 원본은 7200프레임(120초)을 넘으면 시간 종료 (overlay19 0x2113FB4) */
export const TIME_LIMIT = 120;
const DT = 0.1;
export const BATTLE_STEP_SECONDS = DT;

// ---------- 프리 배틀 (원본 대진·상금, tools/extract_free_battles.py → free-battles.txt) ----------
export interface FreeFoe { no: number; nick: string; speciesId: string; level: number; prize: number; curves: number[]; resist: number[] }
export interface FreeBattle { label: string; format: 1 | 3; level: number; stage: Stage; foes: FreeFoe[]; prize: number }
export const FREE_FOES = new Map<number, FreeFoe>();
/** 후보표 [레벨 0~9][계절 0~3, 4=공통] (원본 0x020C7E24) */
export const FREE_POOLS: number[][][] = Array.from({ length: 10 }, () => Array.from({ length: 5 }, () => []));
for (const line of freeRaw.split(/\r?\n/)) {
  if (!line || line.startsWith('#')) continue;
  const f = line.split('|');
  if (f[0] === 'pool') FREE_POOLS[+f[1]][+f[2]] = f[3] ? f[3].split(',').map(Number) : [];
  else FREE_FOES.set(+f[0], { no: +f[0], nick: f[1], speciesId: f[2], level: +f[3], prize: +f[4], curves: (f[5] ?? '').split(',').filter(Boolean).map(Number), resist: (f[6] ?? '').split(',').filter(Boolean).map(Number) });
}
const candidates = (level: number, season: number) => [...FREE_POOLS[level][season], ...FREE_POOLS[level][4]];

/** 그날의 프리 배틀 대진 (원본 0x02067F04). 1:1·3:3 각각 레벨 슬롯 0·2·4·6·8 + 무작위 0~4칸.
 *  같은 날에는 같은 대진이 나오도록 날짜로 난수를 고정한다(웹판 정책: 원본은 하루 시작에 한 번 만들어 저장).
 *  계절 칸 번호는 원본 시계의 계절 번호(0 봄~3 겨울)와 같다: 대진(0x2067F64)과 챔피언십 날 판정(overlay9_10 0x21154C4, 계절 2·날 4 = 가을 5일)이 같은 계절 함수 0x207B0CC를 쓴다(2026-12-24 확인). 상금 = 상대 디지몬 상금의 합(0x02088334). */
export function freeBattleLineup(year: number, season: number, day: number): FreeBattle[] {
  const rng = seeded(((year * 4 + season) * 32 + day) * 2654435761);
  const int = (n: number) => Math.floor(rng() * n);
  const slots = () => {
    const extra = int(5);
    return [0, 2, 4, 6, 8, ...Array.from({ length: extra }, () => int(10))].sort((a, b) => a - b);
  };
  const make = (format: 1 | 3, level: number, ids: number[]): FreeBattle => {
    const foes = ids.map((id) => FREE_FOES.get(id)!);
    return { label: `Lv${level + 1} ${foes[0].nick}`, format, level: level + 1, stage: getSpecies(foes[0].speciesId).stage as Stage, foes, prize: foes.reduce((n, f) => n + f.prize, 0) };
  };
  const out: FreeBattle[] = [];
  const used1: number[] = [];
  for (const lv of slots()) {
    const list = candidates(lv, season).filter((id) => !used1.includes(id));
    if (!list.length) continue;
    const id = list[int(list.length)];
    used1.push(id);
    out.push(make(1, lv, [id]));
  }
  const leads: number[] = [];
  for (const lv of slots()) {
    const list = candidates(lv, season).filter((id) => !leads.includes(id));
    if (!list.length) continue;
    const lead = list[int(list.length)];
    leads.push(lead);
    // 나머지 둘은 한 단계 위 레벨(레벨 9는 8)의 후보에서, 다른 대진의 대표는 빼고 고른다
    const mates = candidates(lv < 9 ? lv + 1 : lv - 1, season).filter((id) => !leads.includes(id));
    const pickMate = () => (mates.length ? mates[int(mates.length)] : lead);
    out.push(make(3, lv, [lead, pickMate(), pickMate()]));
  }
  return out;
}

// 웹판 추가 팀 (형규 지정 2026-12-15·16). 원작 프리 배틀처럼 목록에는 팀 이름이 아니라 대표 디지몬의 별명이 나온다
// ("Lv5 골드러시"). 원작 NPC 120명은 모두 종 이름과 다른 별명을 갖고(가오몬 '가오거', 캔들몬 '플레임'), 이름 있는 원작 팀도
// 대표 디지몬과 별명으로 컨셉을 드러낸다(태양 계열 '샤인', 불꽃 '메라즈'). 그래서 추가 팀은 팀마다 컨셉(코드 안 이름)과
// 대표 후보 [종 ID, 별명]을 두고, 3대3이면 대표 1마리 + 같은 세대 무작위 2마리(형규 결정: 컨셉 디지몬은 1마리만).
// 종 ID는 원본 이름이다(화면 이름은 OFFICIAL_NAMES: 산몬 = 썬몬, 다이아나몬 = 디아나몬, 이글몬 = 영문 CROSSMON).
// 별명 짓는 법 (형규 지정 2026-12-17 '원작 별명을 학습해 비슷하게'): 원작 NPC 별명 370개는 고유어 낱말이 거의 없고
// ① 종 이름 음절 바꾸기·되풀이(가오몬 가오거, 레나몬 레나레나, 패롯몬 파로로) ② 짧은 영어 낱말(플레임·스파클·썬더·자이언트)
// ③ 외국 사람 이름(피터·케네디·피에르·세오도르) ④ 신화·별 이름(아폴론·크로노스·가이아·오리온)으로 2~4음절이다.
// 추가 팀 별명도 이 네 가지로 짓고, 원작 별명·종 이름과 겹치지 않게 했다(tests에서 검사).
type TeamFace = readonly [speciesId: string, nick: string];
export interface ExtraTeam { stage: Stage; concept: string; faces: readonly TeamFace[]; mixedTribes?: true; nick?: string }
export const EXTRA_TEAMS: readonly ExtraTeam[] = [
  { stage: 2, concept: '햇살 탐험대', faces: [['산몬', '솔라']] },
  { stage: 2, concept: '새싹 원정대', faces: [['시드몬', '그리니'], ['어니몬', '어니어니'], ['데롱몬', '데로로']] },
  { stage: 2, concept: '작은 발자국', faces: [['뿔몬', '호니'], ['야옹몬', '미유'], ['도리몬', '드리코']] },
  { stage: 3, concept: '여명 정찰대', faces: [['피요몬', '던'], ['팔코몬', '팔콘'], ['호크몬', '호키']] },
  { stage: 3, concept: '바람 도전자', faces: [['브이몬', '게일'], ['테리어몬', '스톰']] }, // 성장기 민첩 곡선 상위(브이몬 7)·작은 회오리 기술
  { stage: 3, concept: '별빛 선발대', faces: [['레나몬', '스텔라'], ['파닥몬', '트윙클']] },
  { stage: 4, concept: '푸른 방패단', faces: [['쉘몬', '쉘비'], ['프리지몬', '프로스트'], ['시드라몬', '마리너']] },
  { stage: 4, concept: '황금 돌격대', faces: [['황금아르마몬', '골디']] },
  { stage: 4, concept: '폭풍 수비대', faces: [['번개콩알몬', '볼트']] },
  { stage: 5, concept: '천공 기사단', faces: [['나이트몬', '랜슬롯'], ['패롯몬', '제트']] },
  { stage: 5, concept: '은하 파수대', faces: [['슈퍼스타몬', '코스모'], ['왕콩알몬', '가디언']] },
  { stage: 5, concept: '붉은 깃발', faces: [['플레어몬', '블레이즈']] },
  { stage: 6, concept: '별의 수호대', faces: [['아폴로몬', '헬리오스'], ['그리폰몬', '폴라리스'], ['이글몬', '이카로스']] },
  { stage: 6, concept: '황혼 연맹', faces: [['다이아나몬', '셀레네'], ['파라오몬', '람세스'], ['피에몬', '녹턴']] },
  // 대표 없이 세 마리 종족이 모두 다른 팀. 대표(첫째)의 별명을 '인피니티'로 보여 준다
  { stage: 6, concept: '무한 원정대', faces: [], mixedTribes: true, nick: '인피니티' },
];
const EXTRA_STAGES: readonly Stage[] = [2, 3, 4, 5, 6];
/** 웹판 추가 디지몬의 프리 배틀 별명 (원작 NPC처럼 종 이름과 다르게). 대표 후보인 종은 같은 별명을 쓴다 */
export const ADDED_FOE_NICKS: Record<string, string> = {
  엑스브이몬: '엑셀', 데롱몬: '데로로', 추추몬: '웜피', 스팅몬: '스팅거', 주엘비몬: '주엘', 포로몬: '포피', 호크몬: '호키', 아큐라몬: '아퀼라', 도리몬: '드리코',
};
export const FREE_TEAM_UPSET_CHANCE = 0.08;
/**
 * 웹판 추가 디지몬 상대 (형규 지정 2026-12-15). 원작 NPC 표 규칙을 따라 만든다:
 *  - 원작 프리 배틀 NPC 120명은 TP·공격·방어·지능·속도 곡선 칸이 거의 다 종 시작 칸 그대로다(세대별 590칸 중 541칸이 +0).
 *    그래서 추가 디지몬도 종 시작 칸(종 표 곡선 번호)을 그대로 쓴다. HP는 원작처럼 종 HP 곡선 시작 값(freeFoeStats), 내성도 종 내성 칸 그대로.
 *  - 레벨·상금은 같은 세대 원작 프리 배틀 NPC의 가운데 값(성장기 Lv3·150, 성숙기 Lv5·410, 완전체 Lv7·600, 궁극체 Lv10·1400, 유년기Ⅱ Lv1·50).
 *  - 성격·작전은 원작 프리 배틀처럼 배틀마다 난수(freeBattleFoes).
 *  - 조그레스 종(종 표 tops/span)은 아직 내보내지 않는다(형규 지정). 유년기Ⅰ은 프리 배틀 세대가 아니라 빠진다.
 *  - 원작 대진표(FREE_POOLS)에는 넣지 않고 웹판 추가 팀(EXTRA_TEAMS) 무작위 자리 후보에만 섞는다. 번호는 원작 NPC와 겹치지 않게 10000부터.
 */
const ADDED_FOE_LEVEL: Partial<Record<Stage, [number, number]>> = { 2: [1, 50], 3: [3, 150], 4: [5, 410], 5: [7, 600], 6: [10, 1400] };
export const ADDED_FREE_FOES: FreeFoe[] = Object.keys(ADDED_DIGIMON).filter((id) => !id.startsWith('_') && !isJogressCurve(id)).flatMap((id, i) => {
  const sp = originalSpecies(id), stage = getSpecies(id).stage as Stage, lv = ADDED_FOE_LEVEL[stage];
  if (!sp || !lv) return [];
  return [{ no: 10000 + i, nick: ADDED_FOE_NICKS[id] ?? getSpecies(id).name, speciesId: id, level: lv[0], prize: lv[1], curves: sp.stats.slice(1, 6), resist: sp.resist.slice(0, 5) }];
});
/**
 * 추가 팀 대표. 그 종의 원작 프리 배틀 NPC 줄이 있으면 능력치·레벨·상금을 그대로 쓰고 별명만 바꾼다(첫 줄).
 * 없으면(황금아르마몬·브이몬) 위 추가 디지몬과 같은 원작 NPC 규칙(종 시작 칸, 세대 가운데 레벨·상금).
 * 번호는 20000부터.
 */
export const TEAM_FACE_FOES: ReadonlyMap<string, FreeFoe> = new Map(EXTRA_TEAMS.flatMap((team) => team.faces).map(([id, nick], i) => {
  const base = [...FREE_FOES.values()].find((foe) => foe.speciesId === id) ?? ADDED_FREE_FOES.find((foe) => foe.speciesId === id);
  if (base) return [id, { ...base, no: 20000 + i, nick }] as const;
  const sp = originalSpecies(id)!, lv = ADDED_FOE_LEVEL[getSpecies(id).stage as Stage]!;
  return [id, { no: 20000 + i, nick, speciesId: id, level: lv[0], prize: lv[1], curves: sp.stats.slice(1, 6), resist: sp.resist.slice(0, 5) }] as const;
}));
const extraFoesByStage = new Map(EXTRA_STAGES.map((stage) =>
  [stage, [...FREE_FOES.values(), ...ADDED_FREE_FOES].filter(foe => getSpecies(foe.speciesId).stage === stage)] as const));

export function extraFreeBattleLineup(year: number, season: number, day: number, format: 1 | 3 = 3): FreeBattle[] {
  // 추가 팀의 멤버는 원본 대진과 다른 날짜 시드로 뽑는다.
  const salt = format === 3 ? 0x51c9a62d : 0x69d8ef4b;
  const rng = seeded(Math.imul((year * 4 + season) * 32 + day, 0x85ebca6b) ^ salt);
  const usedSpecies = new Set<string>();
  // 대표를 먼저 모두 정해 두어 다른 팀의 무작위 자리에 뽑히지 않게 한다
  const faces = EXTRA_TEAMS.map((team) => {
    if (!team.faces.length) return null;
    const [id] = pick(rng, team.faces);
    usedSpecies.add(id);
    return TEAM_FACE_FOES.get(id)!;
  });
  const tribe = (foe: FreeFoe) => originalSpecies(foe.speciesId)?.family;
  const drawFoe = (stage: Stage, avoidTribes?: Set<string | undefined>) => {
    const pool = extraFoesByStage.get(stage)!;
    const fresh = pool.filter(foe => !usedSpecies.has(foe.speciesId));
    const mixed = avoidTribes ? fresh.filter(foe => !avoidTribes.has(tribe(foe))) : fresh;
    const foe = pick(rng, mixed.length ? mixed : fresh.length ? fresh : pool);
    usedSpecies.add(foe.speciesId);
    return foe;
  };
  return EXTRA_TEAMS.map((team, t) => {
    const stage = team.stage;
    const upset = stage < 6 && rng() < FREE_TEAM_UPSET_CHANCE;
    const guestSeat = upset ? (format === 1 ? 0 : 1 + Math.floor(rng() * 2)) : -1;
    const tribes = team.mixedTribes ? new Set<string | undefined>() : undefined;
    const foes: FreeFoe[] = [];
    for (let seat = 0; seat < format; seat++) {
      let foe: FreeFoe;
      if (seat === guestSeat) foe = drawFoe((stage + 1) as Stage, tribes);
      else if (seat === 0 && faces[t]) foe = faces[t]!;
      else foe = drawFoe(stage, tribes);
      if (seat === 0 && team.nick) foe = { ...foe, nick: team.nick };
      tribes?.add(tribe(foe));
      foes.push(foe);
    }
    // 1대1에서 대표 자리에 윗세대 손님이 나오면 그 경기는 손님이 대표(별명도 손님 것)
    const lead = foes[0];
    const level = format === 1 ? lead.level + 1 : lead.level;
    return { label: `Lv${level} ${lead.nick}`, format, level, stage, foes, prize: foes.reduce((sum, foe) => sum + foe.prize, 0) };
  });
}

/**
 * 웹판 일일 대진 (형규 지정 2026-12-16 'C'). 원작 대진(freeBattleLineup, 하루 형식마다 5~9경기)을 모두 넣고,
 * 대표 세대마다 2경기가 안 되는 곳만 웹판 추가 팀으로 채운다(1대1 윗세대 편성으로 모자라면 같은 세대 NPC 후보).
 * 예전(~12-15)은 세대마다 원작 1·추가 1·아무거나 1로 11경기를 맞춰 원작 경기 일부가 빠지고 추가 팀이 54%였다. 지금은 원작 약 67%.
 */
export function dailyFreeBattleLineup(year: number, season: number, day: number, format: 1 | 3): FreeBattle[] {
  const rng = seeded(Math.imul((year * 4 + season) * 32 + day, 0x27d4eb2d) ^ format);
  const original = freeBattleLineup(year, season, day).filter(match => match.format === format);
  // 1대1에서 윗세대가 뽑혔다면 실제 출전 개체의 세대로 센다. 3대3은 대표 개체의 세대를 따른다.
  const extra = extraFreeBattleLineup(year, season, day, format).map(match => ({
    ...match, stage: getSpecies(match.foes[0].speciesId).stage as Stage,
  }));
  const line: FreeBattle[] = [];
  const key = (match: FreeBattle) => format === 1 ? match.foes[0].speciesId : match.label;
  const used = new Set<string>();
  const add = (match: FreeBattle) => {
    if (used.has(key(match))) return false;
    line.push(match);
    used.add(key(match));
    return true;
  };
  const take = (pool: FreeBattle[]) => {
    const available = pool.filter(match => !used.has(key(match)));
    return available.length ? add(pick(rng, available)) : false;
  };
  for (const match of original) add(match);
  for (const stage of EXTRA_STAGES) {
    const count = () => line.filter(match => match.stage === stage).length;
    while (count() < 2 && take(extra.filter(match => match.stage === stage)));
    while (count() < 2) {
      const candidates = extraFoesByStage.get(stage)!.map(foe => ({
        label: `Lv${foe.level + 1} ${foe.nick}`, format, level: foe.level + 1, stage, foes: [foe], prize: foe.prize,
      }));
      if (!take(candidates)) break;
    }
  }
  return line.sort((a, b) => a.stage - b.stage || a.level - b.level);
}

/** 프리 배틀 상대의 원본 능력치 (arm9 0x02061DA8): HP는 종 HP 곡선의 시작값, 나머지는 NPC 표의 곡선 번호 값. 난수 없음 */
export function freeFoeStats(f: FreeFoe): Stats {
  const hpIndex = originalSpecies(f.speciesId)?.stats[0] ?? 0;
  const [tp, atk, def, int, spd] = f.curves.map((lv, k) => STAT_CURVES[Math.min(24, lv)][k + 1]);
  return { hp: STAT_CURVES[Math.min(24, hpIndex)][0], tp, atk, def, int, spd };
}
/** 프리 배틀 상대의 내성 (NPC 표 +0x28~+0x38 곡선 번호 → 내성 곡선 값) */
export const freeFoeResist = (f: FreeFoe): Record<ResistKey, number> =>
  f.resist.length === 5 ? Object.fromEntries(RESIST_ORDER.map((k, i) => [k, RESIST_CURVE[Math.min(24, f.resist[i])]])) as Record<ResistKey, number> : baseResist(f.speciesId);
// ---------- 타이틀 홀더 팀 (원본 팀 표 0x020EC0B4, tools/extract_title_holders.py) ----------
export interface HolderFoe extends FreeFoe { personality: Personality; tacticNo: number }
const HOLDER_NPC = new Map<number, FreeFoe & { personalityNo: number; tacticNo: number }>();
const HOLDER_TEAM = new Map<number, { name: string; members: number[] }>();
for (const line of holderRaw.split(/\r?\n/)) {
  const f = line.split('|');
  if (f[0] === 'team') HOLDER_TEAM.set(+f[1], { name: f[2], members: f[3].split(',').filter(Boolean).map(Number) });
  else if (f[0] === 'npc') HOLDER_NPC.set(+f[1], { no: +f[1], nick: f[2], speciesId: f[3], level: +f[4], prize: +f[5], curves: f[6].split(',').map(Number), resist: f[7].split(',').map(Number), personalityNo: +f[8], tacticNo: +(f[9] ?? 1) });
}
/** 원본 팀 표의 팀 하나 (타이틀 홀더 0~60, 배틀 신청 상대 101~151) */
export function npcTeam(no: number): { name: string; members: HolderFoe[] } | null {
  const team = HOLDER_TEAM.get(no);
  return team ? { name: team.name, members: team.members.flatMap((m) => {
    const f = HOLDER_NPC.get(m);
    return f ? [{ ...f, personality: ORIGINAL_PERSONALITY[f.personalityNo] ?? '솔직' }] : [];
  }) } : null;
}
/** 타이틀 매치(id m번호)의 원본 홀더 팀. 없으면 null */
export function titleHolder(matchId: string): { name: string; members: HolderFoe[] } | null {
  const no = /^m(\d+)$/.exec(matchId)?.[1];
  // 타이틀 id의 번호가 곧 원본 타이틀 표 +8(홀더 팀 번호)이다 (tools/extract_titles.py)
  return no === undefined ? null : npcTeam(+no);
}
// ---------- 타이틀 매치 난이도 (웹판 표시, 형규 지정 2026-12-21) ----------
/**
 * 원본 팀 표의 NPC '레벨' 칸이 타이틀 홀더는 모두 0이라 쓸 수 없다. 그래서 NPC 능력치(곡선 값)로 세기를 재고,
 * 프리 배틀 상대(원본 레벨 1~10)의 레벨별 세기 가운데값 중 가장 가까운 레벨로 맞춘다.
 * 세기 = 공격+방어+지능+민첩 + TP/2 + HP/10 (원본 공식 아님, 비교용). 팀은 가장 센 한 마리로 본다(프리 3대3이 대표 개체 레벨을 쓰는 것과 같게).
 * 표시 레벨은 프리 배틀과 같은 규칙: 1대1은 원본 레벨 + 1, 3대3은 원본 레벨(battle-entry 별 개수와 같은 눈금).
 */
const foeStrength = (f: FreeFoe) => { const s = freeFoeStats(f); return s.atk + s.def + s.int + s.spd + s.tp / 2 + s.hp / 10; };
let levelMedians: number[] | undefined;
function strengthLevel(strength: number): number {
  if (!levelMedians) {
    const by: number[][] = [];
    for (const f of FREE_FOES.values()) (by[f.level] ??= []).push(foeStrength(f));
    levelMedians = by.map((list) => { const a = [...list].sort((x, y) => x - y); return a[a.length >> 1]; });
  }
  let best = 1, gap = Infinity;
  levelMedians.forEach((m, lv) => { if (m === undefined) return; const g = Math.abs(Math.log(strength / m)); if (g < gap) { gap = g; best = lv; } });
  return best;
}
/** NPC 팀의 난이도 레벨 (프리 배틀 별 개수와 같은 눈금) */
export function teamDifficulty(members: readonly FreeFoe[], format: number): number {
  if (!members.length) return 0;
  const lv = strengthLevel(Math.max(...members.map(foeStrength)));
  return format === 1 ? lv + 1 : lv;
}
/** 타이틀 매치(m번호)·챔피언십(prelim·final, 가장 어려운 라운드 후보 기준)의 난이도 레벨. 모르면 0 */
export function titleDifficulty(matchId: string, format = 3): number {
  if (matchId === 'prelim' || matchId === 'final') {
    const rounds = CHAMP_TEAMS[matchId];
    const last = rounds[rounds.length - 1] ?? [];
    return Math.max(0, ...last.map((no) => { const t = npcTeam(no); return t ? teamDifficulty(t.members, 3) : 0; }));
  }
  const holder = titleHolder(matchId);
  return holder ? teamDifficulty(holder.members, format) : 0;
}
/** 홀더 팀을 배틀 참가자로: 능력치·내성은 NPC 표 곡선, 성격은 NPC 표 +0x3C, 작전은 NPC 표 +0x42 그대로(원본 0x2113BDC·0x2113FE0) */
export function titleHolderFoes(matchId: string, rng: Rng): Entrant[] | null {
  const no = /^m(\d+)$/.exec(matchId)?.[1];
  return no === undefined ? null : npcTeamFoes(+no, rng);
}
/** 챔피언십 라운드의 상대: 그 라운드 팀 중 난수 % 팀 수로 하나 (원본 overlay9_10 0x2114054). 팀 번호도 돌려준다 */
export function championshipTeam(id: string, round: number, rng: Rng): number | null {
  const pool = id === 'prelim' || id === 'final' ? CHAMP_TEAMS[id][round] : undefined;
  return pool?.length ? pool[Math.floor(rng() * pool.length)] : null;
}
export function championshipFoes(id: string, round: number, rng: Rng): Entrant[] | null {
  const team = championshipTeam(id, round, rng);
  return team === null ? null : npcTeamFoes(team, rng);
}
/** 팀 표의 팀을 배틀 참가자로 (타이틀 홀더·배틀 신청 공용) */
export function npcTeamFoes(teamNo: number, rng: Rng): Entrant[] | null {
  const holder = npcTeam(teamNo);
  if (!holder) return null;
  return holder.members.map((f) => ({
    speciesId: f.speciesId,
    stats: f.curves.length === 5 ? freeFoeStats(f) : typicalStats(f.speciesId),
    resist: freeFoeResist(f),
    personality: f.personality,
    mode: originalTactic(f.tacticNo, f.personality),
  }));
}

/**
 * 원본 작전 번호 → 작전. 0 특수·1 일반·2 지원, 3은 '성격에 맡김': 배틀을 시작할 때 성격 표 0x0213386C로 바꾼다
 * (overlay19 0x02117BA8: 솔직·열혈·겁쟁이 일반, 제멋대로·성급한·대담 특수, 게으름·쿨 지원). 팀 상대의 NPC 표 +0x42는 0~2만 쓴다
 */
const ORIGINAL_TACTIC: AttackMode[] = ['특수', '일반', '지원'];
export const PERSONALITY_TACTIC: Record<Personality, AttackMode> = { 솔직: '일반', 제멋대로: '특수', 성급한: '특수', 게으름: '지원', 열혈: '일반', 쿨: '지원', 대담: '특수', 겁쟁이: '일반' };
export const originalTactic = (no: number, personality: Personality): AttackMode => ORIGINAL_TACTIC[no] ?? (no === 3 ? PERSONALITY_TACTIC[personality] : '일반');
/** 프리 배틀 상대의 작전: 원본 0x02113A90은 디지몬마다 난수 % 4 (0~2 그대로, 3 성격에 맡김) */
export const randomFoeTactic = (personality: Personality, rng: Rng) => originalTactic(Math.floor(rng() * 4), personality);

/** 프리 배틀 상대를 배틀 참가자로 만든다. 성격은 원본 규칙(foePersonality), 작전은 원본 난수(randomFoeTactic) */
export function freeBattleFoes(b: FreeBattle, rng: Rng): Entrant[] {
  return b.foes.map((f) => {
    const personality = foePersonality(f.speciesId, rng);
    return {
      speciesId: f.speciesId,
      resist: freeFoeResist(f),
      stats: f.curves.length === 5 ? freeFoeStats(f) : typicalStats(f.speciesId),
      personality,
      mode: randomFoeTactic(personality, rng),
    };
  });
}

export interface Unit {
  /** 이동 속도 난수 배율 (원본 배우 +0x3C = (원작 난수 0~102 + 300) ÷ 403 = 0.74~0.99, 0x0211795C). 배틀을 만들 때 정한다 */
  moveK?: number;
  id: number;
  team: 0 | 1;
  uid?: number;
  name: string;
  speciesId: string;
  attr: SpeciesAttr;
  stats: Stats;
  personality: Personality;
  mode: AttackMode;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  tp: number;
  maxTp: number;
  /** 다음 판단까지 기다리는 시간(초) — 원본 배우 +0x28(지능 대기). 매 프레임 줄어든다 */
  cd: number;
  /**
   * 행동 시간(초) — 원본 배우 +0x24(0x0211FE58에 기록 +0x4C + 민첩으로 줄어드는 +0x4E). 지능 대기와 같은 프레임에 함께 줄어든다
   * (0x02110F34~0x02110F58). 판단 때 이 값이 남아 있으면 공격·지원 대신 이동 행동을 한다(0x02119214 → 0x02119654).
   * 그래서 공격 사이 간격은 '행동 시간 + 대기'가 아니라 둘 중 긴 쪽에 가깝다 (2026-12-04 바로잡음)
   */
  act?: number;
  retreat: number;
  turn?: { period: number; side: number }; // 벽에서 바꾼 방향을 다음 선회까지 유지
  rangedRecovery?: boolean; // 원거리 공격의 행동 시간이 남아 있는 동안만 거리 보정
  wasHit: boolean;
  alive: boolean;
  buffs?: Partial<Record<BattleBuff,number>>;
  resist: Record<ResistKey, number>;
  taunt?: {from:number;until:number};
  /** 상태이상 (원본 배우 +0x158 번호, +0x15C 남은 프레임) */
  status?: { id: StatusId; until: number; nextTick?: number };
  /** 분노 게이지 (원본 +0x22): 맞으면 쌓이고 성격별 한도를 넘으면 분노 */
  rage?: number;
  /** 노리는 상대 (성격별 규칙으로 행동을 정할 때 고른다) */
  target?: number;
  /** 원본 배우 +0x1C: 시작 1, 일반 공격 +60·필살기 +120. 솔직·쿨의 대상 고르기에 쓴다 */
  aggro?: number;
  /** 이동 행동 때 유지할 상대와의 거리(px)와 허용 폭 (원본 0x2119654: 50·80·110, 폭 30 — DS 화면 256 → 웹 480으로 ×1.875) */
  keep?: { dist: number; tol: number };
  /** 정해 둔 다음 행동 (사거리에 들어가면 실행) */
  intent?: { kind: 'basic' } | { kind: 'special'; skill: BattleSkill };
  revived?: boolean;
  /** 원본 +0x98: 남은 기상 판정 횟수(초기 2). 전투 중에만 존재한다. */
  revivalTries?: number;
  riseAt?: number;
  /** 일어나 외치는 동안의 끝 시각(원본 배우 상태 20 = 동작 33번 한 번, 68프레임). 그동안 움직이지도 노려지지도 맞지도 않는다 */
  shoutUntil?: number;
  /** 이 유닛을 쓰러뜨린 상대 유닛 id (원본 배우 +0x68로 보임 — 프리 배틀 매입 후보 판정 overlay9_19 0x2111A88) */
  koBy?: number;
  /** 맞은 뒤 반응(원본 배우 상태 15): 프레임 계획과 밀려나는 방향. 끝날 때까지 행동하지 않는다 */
  react?: { plan: ReactionFrame[]; i: number; dx: number; dy: number };
  /** 지금 하는 공격 동작 (판정 상자 자세용, 웹판): 동작 번호와 시작 시각 */
  pose?: { seq: number; t0: number };
  /** 이번 스텝에 걸었는지 (판정 상자 자세: 걷기 2번, 아니면 대기 0번) */
  moving?: boolean;
}

type BattleHit = { type: 'hit'; from: number; to: number; damage: number; special: boolean; critical?: boolean; skill?: BattleSkill; deferred?: true; reaction?: number;
  /** 직선 탄에 맞았으면 그 탄 번호 (맞은 자리 x·y) */ shot?: number; at?: { x: number; y: number } };
/**
 * 날아가는 직선 탄 (원본 공용 움직임 스크립트 0x21285EE, docs/design.md '기술 발사 방식'). 좌표는 경기장 단위, 속도는 초당.
 * wait: 쏘기 전 남은 준비 시간(초). confused: 쏜 쪽이 혼란이면 편을 가리지 않고 맞는다(0x2120FB8 상태 5).
 */
export interface BattleShot { id: number; from: number; to: number; skill: BattleSkill; x: number; y: number; vx: number; vy: number; wait: number; half: [number, number]; /** 탄 상자 반폭·반높이 (원본 px) */ halfO?: [number, number]; confused: boolean }
export type BattleEvent =
  | BattleHit
  | { type: 'heal'; from: number; to: number; amount: number; support?: SupportSkill }
  | { type: 'support'; from:number; targets:number[]; skill:SupportSkill }
  | { type: 'ko'; id: number }
  /** 직선 탄 발사(시전 시작). to는 겨눈 상대 */
  | { type: 'shot'; id: number; from: number; to: number; skill: BattleSkill }
  /** 일반 공격이 판정 상자에 아무도 닿지 않아 헛손질 (원본 0x2120FB8). to는 노린 상대 */
  | { type: 'swing'; from: number; to: number }
  /** 직선 탄이 아무도 맞히지 못하고 경기장 밖으로 나감 */
  | { type: 'shotEnd'; id: number; x: number; y: number }
  | { type: 'revive'; id: number; amount: number }
  | { type: 'status'; id: number; status: StatusName }
  | { type: 'statusDamage'; id: number; damage: number; status: StatusName };

export interface BattleState {
  units: Unit[];
  t: number;
  over: boolean;
  winner: 0 | 1 | null;
  reason: 'ko' | 'timeout' | null;
  /** 배틀 맵 번호 (지형 상성 표의 열). 없으면 훈련장 0(원본 BATTLE_NORMAL) */
  field?: number;
  /** 날아가는 직선 탄 */
  shots?: BattleShot[];
  nextShot?: number;
}

export interface Entrant {
  uid?: number;
  speciesId: string;
  stats: Stats;
  personality: Personality;
  mode: AttackMode;
  /** 시작 HP. 원본은 배틀을 현재 HP로 시작한다(overlay19 0x21179DC). 없으면 가득 */
  hp?: number;
  /** 내성 값(열·추위·빛·어둠·천둥). 없으면 종 기본값 */
  resist?: Record<ResistKey, number>;
  /** 배틀을 분노(상태 1)로 시작하는 초. 프로틴을 먹고 나가면 생긴다 */
  rageSeconds?: number;
  /** 화면에 보일 이름 (테이머가 붙인 이름). 없으면 종 이름 */
  name?: string;
}

/**
 * 프로틴(알약)의 배틀 효과 (원본): 배틀에 나갈 때 먹은 양(+0x46 입 수 + +0x44 개수×16)을 4 미만 0, 4~23 → 10, 24~43 → 20,
 * 44 이상 → 30으로 바꾸고(arm9 0x0205EB74), 배틀을 시작하면 그 값이 0이 아니면 분노(상태 1)를 걸고 남은 시간을 값×60프레임(초)으로
 * 한다(overlay19 0x02117BE8 → 0x02117FB0 상태 1, +0x164). 분노는 공격 곡선 한 칸 위·일반 공격만으로 쫓아간다.
 * 웹판은 다 먹은 알약 수(한 알 = 원본 16입)로 센다: 1개 10초, 2개 20초, 3개 이상 30초. 예전 웹판 임시 '한 개당 공격 +15%'는 없앰
 */
export const PROTEIN_RAGE_SECONDS = [0, 10, 20, 30] as const;
export const proteinRageSeconds = (protein = 0) => PROTEIN_RAGE_SECONDS[Math.max(0, Math.min(3, Math.floor(protein)))];
/** 배틀에 나가는 값. 능력치는 디지에그화 보너스를 더한 값(웹판), 현재 HP는 같은 비율로 늘린다 */
export const entrantOf = (d: Digimon, mode: AttackMode = d.tactic ?? '일반', tamerPercent = 0): Entrant => ({
  uid: d.uid,
  speciesId: d.speciesId,
  ...(d.nick ? { name: d.nick } : {}),
  stats: effectiveStats(d, tamerPercent),
  personality: d.personality,
  mode,
  hp: d.hpNow === undefined ? undefined : Math.round(d.hpNow * effectiveStats(d, tamerPercent).hp / Math.max(1, d.stats.hp)),
  resist: digimonResist(d),
  // 사육장을 떠나며 정해 둔 분노 초가 있으면 그것(원본 육성 종료 0x205EB74), 없으면 먹은 알약 수로 계산
  ...((d.proteinRage ?? proteinRageSeconds(d.protein)) ? { rageSeconds: d.proteinRage ?? proteinRageSeconds(d.protein) } : {}),
});
/** 내 디지몬의 내성 = 종 기본값 + 훈련으로 얻은 값 */
export function digimonResist(d: Digimon): Record<ResistKey, number> {
  const base = baseResist(d.speciesId);
  return Object.fromEntries(RESIST_ORDER.map((k) => [k, base[k] + (d.resistance?.[k] ?? 0)])) as Record<ResistKey, number>;
}
/**
 * 배틀 상대의 성격 (원본 arm9 0x02061DA8, 성격 인자 -1일 때). 0~180 난수 r로
 *  백신: r=0 대담, 1~4 쿨, 그 밖 r%8(쿨·대담이면 솔직) · 바이러스: r=0 열혈, 1~4 대담, 그 밖 r%8(열혈·대담이면 솔직)
 *  데이터: r=0 쿨, 1~4 열혈, 그 밖 r%8(열혈·쿨이면 솔직) · 그 밖 속성: r%8.
 *  원본 성격 번호 0 솔직 1 제멋대로 2 성급한 3 게으름 4 열혈 5 쿨 6 대담 7 겁쟁이 (txt_list #445~452)
 */
const ORIGINAL_PERSONALITY: Personality[] = ['솔직', '제멋대로', '성급한', '게으름', '열혈', '쿨', '대담', '겁쟁이'];
export function foePersonality(speciesId: string, rng: Rng): Personality {
  const r = Math.min(180, Math.floor(rng() * 181));
  // 웹판 추가 디지몬도 originalSpecies에 같은 칸(속성)으로 들어 있어 같은 규칙을 탄다
  const attr = originalSpecies(speciesId)?.attr;
  const rule: Record<string, [number, number, number[]]> = { 백신: [6, 5, [5, 6]], 바이러스: [4, 6, [4, 6]], 데이터: [5, 4, [4, 5]] };
  const x = rule[attr ?? ''];
  if (!x) return ORIGINAL_PERSONALITY[r % 8];
  if (r === 0) return ORIGINAL_PERSONALITY[x[0]];
  if (r <= 4) return ORIGINAL_PERSONALITY[x[1]];
  return ORIGINAL_PERSONALITY[x[2].includes(r % 8) ? 0 : r % 8];
}

/** 예비 상대(웹판): 원본 팀·프리 배틀 표가 없는 경기에만 쓴다. 타이틀·챔피언십·도전장·프리 배틀은 모두 원본 표를 쓴다 */
export function makeEnemies(stage: Stage, count: number, scale: number, rng: Rng): Entrant[] {
  const pool = speciesByStage(stage);
  return Array.from({ length: count }, () => {
    const sp = pick(rng, pool);
    const stats = typicalStats(sp.id, scale * range(rng, 0.9, 1.1));
    const personality = foePersonality(sp.id, rng);
    // 원본 프리 배틀과 같은 규칙: 성격은 생성 함수에 −1(overlay9_10 0x211366C → arm9 0x2061DA8), 작전은 난수 % 4(0x2113A90)
    return { speciesId: sp.id, stats, personality, mode: randomFoeTactic(personality, rng) };
  });
}

export function createBattle(mine: Entrant[], foes: Entrant[], field = 0, rng?: Rng): BattleState {
  const units: Unit[] = [];
  const place = (list: Entrant[], team: 0 | 1) =>
    list.forEach((e, i) => {
      const sp = getSpecies(e.speciesId);
      // 능력치가 원본 단위이므로 예전 임시 HP×3+40 / TP+20 보정을 중복하지 않는다.
      const maxHp = Math.max(1, e.stats.hp);
      const maxTp = Math.max(0, e.stats.tp);
      units.push({
        id: units.length,
        team,
        uid: e.uid,
        name: e.name || sp.name,
        speciesId: sp.id,
        attr: sp.attr,
        stats: e.stats,
        personality: e.personality,
        mode: e.mode,
        x: team === 0 ? 70 : ARENA.w - 70,
        y: (ARENA.h / (list.length + 1)) * (i + 1),
        hp: e.hp === undefined ? maxHp : Math.max(0, Math.min(maxHp, e.hp)),
        maxHp,
        tp: maxTp,
        maxTp,
        cd: 0.5 + i * 0.2,
        retreat: 0,
        wasHit: false,
        alive: true,
        resist: e.resist ?? baseResist(sp.id),
        // 이동 속도 난수 배율 (원본 0x0211795C). 난수를 주지 않으면(테스트) 가운데 값
        moveK: rng ? (roll103(rng) + 300) / 403 : 351 / 403,
        // 프로틴: 분노로 시작 (원본 0x02117BE8)
        ...(e.rageSeconds ? { status: { id: 1 as StatusId, until: e.rageSeconds, nextTick: 0 } } : {}),
      });
    });
  place(mine, 0);
  place(foes, 1);
  return { units, t: 0, over: false, winner: null, reason: null, field };
}

/**
 * 속성 상성 (웹판 추가, 형규 지정 2026-12-03 — 원작 피해 계산에는 없음): 백신 > 바이러스 > 데이터 > 백신.
 * 유리하면 피해 × ATTR_UP, 불리하면 × ATTR_DOWN. 프리·없음과 같은 속성끼리는 그대로. 일반 공격·필살기 모두, 원본 피해(지형·크리티컬·난수) 뒤 성격 보정과 함께 곱한다.
 */
export const ATTR_UP = 1.1; // 형규 지정 2026-12-14 (예전 1.2)
export const ATTR_DOWN = 0.9;
const ATTR_BEATS: Record<string, string> = { 백신: '바이러스', 바이러스: '데이터', 데이터: '백신' };
export function attrMultiplier(attacker: string | undefined, target: string | undefined) {
  if (!attacker || !target || !ATTR_BEATS[attacker] || !ATTR_BEATS[target]) return 1;
  return ATTR_BEATS[attacker] === target ? ATTR_UP : ATTR_BEATS[target] === attacker ? ATTR_DOWN : 1;
}
// ---------- 원본 피해 계산 (overlay19 0x2118218~0x21184EC, 표는 tools/extract_battle_formula.py) ----------
const FORMULA_RAW = formula as { statusChance: number[]; downChance: number[]; statusFrames: number[]; rageLimit: number[]; fearAction: number[]; records: Record<string, { power: number; kind: number; element: number; time: number[]; effect?: number; hit?: number }>; terrain: number[][]; critTable: number[]; critRoll: number; habitat: Record<string, number>; critLevel: Record<string, number>; tactics: number[][]; tpBudget: number[][] };
// 웹판 추가 디지몬의 지형 적성·크리티컬 등급(src/data/added-digimon.json)을 원본 표에 붙인다
const FORMULA = { ...FORMULA_RAW, habitat: { ...FORMULA_RAW.habitat, ...Object.fromEntries(Object.entries(ADDED_DIGIMON).map(([n, a]) => [n, a.habitat])) }, critLevel: { ...FORMULA_RAW.critLevel, ...Object.fromEntries(Object.entries(ADDED_DIGIMON).map(([n, a]) => [n, a.critLevel])) } };
/** 공격 기록의 위력(+0x4A). 일반 공격 100, 필살기 280~500 등 */
export const attackPower = (record: number | null | undefined) => (record == null ? 100 : FORMULA.records[String(record)]?.power ?? 100);
/** 강화 기술은 곡선 번호를 한 칸 올린다(원본 +1). 웹판 능력치는 값이라, 지금 값이 놓인 곡선 칸의 다음 칸과의 차이만큼 더한다 */
export function curveStep(value: number, column: number | 'resist'): number {
  const curve = column === 'resist' ? RESIST_CURVE_EXT : STAT_CURVES.map((row) => row[column]); // 내성 310 이상(조그레스 종)은 확장 칸
  let i = 0;
  while (i + 1 < curve.length && curve[i + 1] <= value) i++;
  return Math.max(1, (curve[Math.min(curve.length - 1, i + 1)] ?? value) - (curve[i] ?? value));
}
/**
 * 먹은 프로틴이 다음 배틀에 주는 공격 값과 시간 (능력치 창 표시용, 웹판). 먹지 않았으면 null.
 * 분노(상태 1)와 같은 계산(strikeNumbers): 보너스까지 더한 공격 능력치가 놓인 곡선의 한 칸
 */
export function proteinBoost(d: Digimon, tamerPercent = 0): { attack: number; seconds: number } | null {
  const seconds = d.isEgg ? 0 : proteinRageSeconds(d.protein);
  return seconds ? { attack: curveStep(effectiveStats(d, tamerPercent).atk, 2), seconds } : null;
}
/** 지형 상성: 종의 지형 번호(종 표 +72) × 배틀 맵 번호 → +1 유리, -1 불리 */
export const terrainOf = (speciesId: string, field: number) => FORMULA.terrain[FORMULA.habitat[getSpecies(speciesId).id] ?? 0]?.[field] ?? 0;
/**
 * 맵 속성과 내성 (웹판, 형규 지정 2026-12-15). 원본 지형 표는 그대로 두고, 맞는 쪽이 불리한 지형일 때 받는 피해 ×1.2를
 * 그 맵 속성의 내성으로 줄인다: 배율 = 1.2 − 0.1 × (그 종 내성 범위 안에서 훈련한 정도 0~1) → 최대로 훈련해도 ×1.1은 남긴다.
 * 내성 크기가 세대마다 크게 달라서(아구몬 열 26~77, 워그레이몬 180~289) 값이 아니라 범위 안 비율로 본다.
 * 초원·훈련장·경기장 3곳은 속성 없음(초원은 원본 지형 불리가 있어도 ×1.2 그대로). 유리한 쪽 공격 ×1.2와 맵 속성 필살기 강화는 손대지 않는다.
 * 맵 번호: 2 화산·3 섬·4 설원·5 사막·6 사이버 공간·7 묘지(원본 BATTLE_HELL)
 */
export const MAP_ELEMENT: Readonly<Record<number, ResistKey>> = { 2: '열', 3: '천둥', 4: '추위', 5: '열', 6: '천둥', 7: '어둠' };
export const TERRAIN_HIT = { base: 1200, resistCut: 100 } as const;
/** 불리한 지형에서 받는 피해 배율(천분율). 불리가 아니면 1000 */
export function terrainTakenPermille(speciesId: string, field: number, resist: Partial<Record<ResistKey, number>>): number {
  if (terrainOf(speciesId, field) >= 0) return 1000;
  const key = MAP_ELEMENT[field];
  if (!key) return TERRAIN_HIT.base;
  return TERRAIN_HIT.base - Math.round(TERRAIN_HIT.resistCut * resistTrainedRatio(speciesId, key, resist[key] ?? 0));
}
/** 그 종 내성 범위(최저~최고) 안에서 지금 값이 어디쯤인지 0~1 */
export function resistTrainedRatio(speciesId: string, key: ResistKey, value: number): number {
  const { min, max } = resistBounds(speciesId, key);
  return max > min ? Math.min(1, Math.max(0, (value - min) / (max - min))) : value >= max ? 1 : 0;
}
/** 배틀 로비 안내: 이 디지몬이 이 맵에서 유리/불리한지, 맵 속성 내성 비율과 받는 피해 배율 */
export function fieldNote(d: Pick<Digimon, 'speciesId' | 'resistance'>, field: number) {
  const terrain = terrainOf(d.speciesId, field), element = MAP_ELEMENT[field] ?? null;
  const resist = digimonResist(d as Digimon);
  return { terrain, element, ratio: element ? resistTrainedRatio(d.speciesId, element, resist[element]) : null, taken: terrainTakenPermille(d.speciesId, field, resist) / 1000 };
}
/**
 * 원본 피해 = ⌊(⌊공격×5/2⌋ − 방어) × 위력 / 100⌋. 속성 공격은 방어 대신 그 속성 내성.
 * 공격 쪽이 유리한 지형이면 ×1.2, 맞는 쪽이 불리한 지형이면 ×1.2. 0 이하이면 튕겨 낸다(피해 0).
 * 크리티컬 103분의 2(크리티컬업이면 3) → ×1.5. 마지막에 (원작 난수 0~102 % 100)/1000만큼 더한다(최대 +9.9%).
 * 크리티컬 단계는 맞는 쪽 종의 값(종 표 +63, 0~2 → 103분의 2·3·5). 공격하는 쪽이 크리티컬업이면 +1.
 * 원본 코드(0x211845C)는 맞는 쪽의 강화를 읽어서 크리티컬업을 쓰면 오히려 더 맞는다 — 원작 실수로 보고 웹판은 공격 쪽으로 고쳤다(형규 결정).
 */
// ---------- 상태이상 (원본 overlay19, 2026-11-20 해석) ----------
/** 원본 상태 번호 → 이름. 글(txt_list #1828~1840)은 공격 효과 번호 순서로 붙어 있다 */
export const STATUS_NAMES = { 1: '분노', 2: '공포', 4: '소극적', 5: '혼란', 6: '슬로우', 7: '독', 8: '얼음', 9: '수면', 10: '마비', 11: '눈가림', 12: '석화', 13: '저주', 14: '다운' } as const;
/** 상태에 걸렸을 때 배틀 글 (원작 txt_list #1830~#1842, 앞에 디지몬 이름) */
export const STATUS_TEXT: Record<StatusName, string> = { 혼란: '(은)는 혼란에 빠졌다!', 독: '(은)는 독에 걸렸다!', 마비: '(은)는 마비되었다!', 수면: '(은)는 잠이 들어 버렸다!', 눈가림: '(은)는 눈가림 상태가 되었다!', 얼음: '(은)는 얼어버렸다!', 슬로우: '(은)는 슬로우 상태가 되었다!', 석화: '(은)는 돌이 되어 버렸다!', 저주: '(은)는 저주에 걸렸다!', 공포: '(은)는 겁에 질렸다!', 분노: '(은)는 분노에 불타고 있다!', 소극적: '(은)는 소극적이 되었다!', 다운: '(은)는 다운되었다!' };
export type StatusId = keyof typeof STATUS_NAMES;
export type StatusName = (typeof STATUS_NAMES)[StatusId];
/** 공격 기록 +0x5C 효과 1~13 → 상태 번호 (0x2118B94) */
const EFFECT_STATUS: Record<number, StatusId> = { 1: 5, 2: 7, 3: 10, 4: 9, 5: 11, 6: 8, 7: 6, 8: 12, 9: 13, 10: 2, 11: 1, 12: 4, 13: 14 };
/** 효과별로 걸리기 어렵게 하는 쪽 (0x2118AB8): 'guard' = 이번 피해에 쓴 방어·내성 곡선 번호, 내성 이름 = 그 내성, null = 걸리지 않음 */
const EFFECT_BLOCK: Record<number, 'guard' | ResistKey | null> = { 1: 'guard', 2: '어둠', 3: '천둥', 4: 'guard', 5: '빛', 6: null, 7: 'guard', 8: 'guard', 9: '어둠', 10: '어둠', 11: null, 12: null, 13: '빛' };
/** 공격 기록의 상태이상 효과 번호 (없으면 0) */
/**
 * 맞은 쪽 반응 번호 (원본 overlay19 0x02118904 → 배우 +0x84, 반응 상태 0x02116890이 이 번호로 동작을 고른다).
 * 피해 0이면 13. 기술 기록 +0x14가 2→8, 3→9, 4→10, 10→3, 11→4, 12→6, 6→(쓰러지면 5, 아니면 7) (분기 표 0x0211892C).
 * 그 밖은 쓰러지면 5, 아니면 0(원본은 난수로 1 또는 2 — 그림만 다르므로 화면이 고른다).
 */
export function hitReaction(record: number | null | undefined, damage: number, knockedOut: boolean): number {
  if (damage <= 0) return 13;
  const kind = record == null ? 0 : FORMULA.records[String(record)]?.hit ?? 0;
  const fixed: Record<number, number> = { 2: 8, 3: 9, 4: 10, 10: 3, 11: 4, 12: 6 };
  if (fixed[kind]) return fixed[kind];
  if (knockedOut) return 5;
  return kind === 6 ? 7 : 0;
}
/** 반응 한 프레임(1/60초): 동작 번호, 높이(원본 단위, 위가 +), 좌우 흔들림(±1), 이번 프레임에 밀려나는 거리(원본 단위) */
export interface ReactionFrame { seq: number; h: number; shake: number; move: number; rot?: number }
/** 반응 7(불탐·감전 26번)은 그 종의 26번 동작이 끝날 때(0x020470DC) 바닥으로 돌아간다. 원작 종은 모두 27프레임 */
export const REACTION_ANIM_FRAMES = 27;
const REACTION_SPECIES = reactionFrames as Record<string, { burn: number; spinHeight: number }>;
/** 종별 반응 값: 26번 동작 길이, 38번 첫 셀 높이 (tools/extract_reaction_frames.py → src/data/reaction-frames.json) */
export function reactionSpecies(speciesId: string) {
  const r = REACTION_SPECIES[speciesId];
  return { burn: r?.burn ?? REACTION_ANIM_FRAMES, spinHeight: r?.spinHeight ?? 32 };
}
const FX = (v: number) => v / 4096;
/**
 * 반응 상태 0x02116890을 프레임 단위로 그대로 돌린 계획.
 * 시작: 0~2 보통(5·6번, 바닥, 속도 8·감속 0x0D9A), 3·4·5 날아감(37번, 공중, 속도 0x2800·0x4CCD·0x2CCD, 감속 0x0CCD·0x0E3D·0x0CCD,
 * 뜸 0x10CD/−0x35C·0x666/−0x148·0x0CCD/−0x19A), 6 돌며 날아감(38번, 바닥, 0x4800·0x0F5C, 속도 0x1333 아래면 15번 누움·감속 0x0E66),
 * 7 감전(26번, 뜸 0x0B33/−0x214, 동작이 끝나면 바닥), 8·9·10 높이 2에서 6번으로 흔들림(10은 24, 나머지 36프레임, 2프레임마다 ±1) 뒤
 * 10은 7로, 8·9는 3(37번, 뜸 0x1000/−0x35C)으로, 13 막음(34번, 바닥, 속도 8·감속 0x08CD, 30프레임까지 기다림).
 * 매 프레임: 속도만큼 맞은 방향 반대로 밀림(0x02116D60) → 바닥이면 속도가 0x19A 넘을 때 감속, 아니면 끝
 * → 공중이면 속도2 += 가속, 높이 += 속도2, 가속 += 가가속(0x02047630·0x02047740), 땅에 닿으면 15번으로 누워 바닥 미끄러짐.
 */
export function reactionPlan(type: number, hurtSeq = 6, animFrames = REACTION_ANIM_FRAMES, cellHeight = 32): ReactionFrame[] {
  let t = type, seq = 0, ground = true, speed = 0, decel = 1, h = 0, v = 0, a = 0, j = 0, shake = 0, anim = 0, rot = 0;
  // 반응 6 회전: 매 프레임 (48 − ⌊min(셀 높이, 48) × 16 ÷ 24⌋) × 256 (0x02116BC0, 65536 = 한 바퀴)
  const spin = (48 - Math.floor(Math.min(cellHeight, 48) * 16 / 24)) * 256;
  const knock = (sp: number, dc: number, va: number, vj: number) => { seq = 37; ground = false; speed = FX(sp); decel = FX(dc); v = 0; a = FX(va); j = FX(vj); };
  const burn = () => { t = 7; seq = 26; ground = false; speed = 0; v = 0; a = FX(0xb33); j = FX(-0x214); anim = animFrames; };
  if (t <= 2) { seq = t === 1 ? 5 : t === 2 ? 6 : hurtSeq; speed = FX(0x8000); decel = FX(0xd9a); }
  else if (t === 3) knock(0x2800, 0xccd, 0x10cd, -0x35c);
  else if (t === 4) knock(0x4ccd, 0xe3d, 0x666, -0x148);
  else if (t === 5) knock(0x2ccd, 0xccd, 0xccd, -0x19a);
  else if (t === 6) { seq = 38; speed = FX(0x4800); decel = FX(0xf5c); h = Math.round(cellHeight / 3); } // 셀 높이 ÷ 3만큼 띄움 (0x02116A20)
  else if (t === 7) burn();
  else if (t >= 8 && t <= 10) { seq = 6; ground = false; h = 2; shake = t === 10 ? 24 : 36; }
  else { t = 13; seq = 34; speed = FX(0x8000); decel = FX(0x8cd); }
  const frames: ReactionFrame[] = [];
  for (let c = 0; c < 600; c++) {
    let dx = 0;
    if (t === 6) { rot = (rot + spin) & 0xffff; if (speed < FX(0x1333)) { seq = 15; h = 0; decel = FX(0xe66); t = 3; rot = 0; } }
    else if (t >= 8 && t <= 10 && shake > 0) {
      shake--; dx = shake & 2 ? 1 : -1;
      if (shake === 0) { if (t === 10) burn(); else { t = 3; knock(0x2800, 0xccd, 0x1000, -0x35c); } }
    }
    const move = speed;
    if (ground) {
      if (speed > FX(0x19a)) speed *= decel;
      else if (!(t === 13 && c <= 30)) { frames.push({ seq, h, shake: dx, move, ...(rot ? { rot } : {}) }); break; }
    } else {
      v += a; h += v; a += j;
      if (t === 7) { if (h <= 0) h = 0; if (--anim <= 0) ground = true; }
      else if (h <= 0) { h = 0; seq = 15; ground = true; }
    }
    frames.push({ seq, h, shake: dx, move, ...(rot ? { rot } : {}) });
  }
  return frames;
}

export const attackEffect = (record: number | null | undefined) => (record == null ? 0 : FORMULA.records[String(record)]?.effect ?? 0);
/** 내성 값이 놓인 곡선 칸 번호 */
const resistIndexOf = (value: number) => { let i = 0; while (i + 1 < RESIST_CURVE_EXT.length && RESIST_CURVE_EXT[i + 1] <= value) i++; return i; };
/**
 * 상태이상 막기 최대 확률 (웹판, 형규 지정 2026-12-14): 걸릴 확률이 103분의 이 값 아래로 내려가지 않는다(막기 최대 약 90%).
 * 원본 표는 막는 칸이 공격 칸보다 4칸 이상 높으면 0(완전 면역)인데, 조그레스 종의 내성 확장으로 면역이 늘지 않게 한다.
 * 다운(효과 13)은 원본 표가 '공격 칸 ≥ 막는 칸'일 때만 걸리게 짜여 있어 그대로 둔다. 숫자만 바꾸면 된다
 */
export const STATUS_MIN_CHANCE = 10;
/** 상태이상이 걸릴 확률(103분의, 원작 난수 rng.ts roll103): 표[clamp(공격 곡선 번호 − 막는 곡선 번호, −4, 4) + 4] */
export function statusChance(effect: number, atkIndex: number, blockIndex: number | null) {
  if (!EFFECT_STATUS[effect] || EFFECT_BLOCK[effect] === null || blockIndex == null) return 0;
  const k = Math.max(-4, Math.min(4, atkIndex - blockIndex)) + 4;
  if (effect === 13) return FORMULA.downChance[k];
  return Math.max(STATUS_MIN_CHANCE, FORMULA.statusChance[k]);
}
/** 상태 걸기 (0x2117D88): 지속은 표대로(10초, 석화·저주·다운 15초), 분노 게이지 +10 */
export function inflictStatus(u: Unit, id: StatusId, t: number, events: BattleEvent[]) {
  if (!u.alive) return;
  u.status = { id, until: t + FORMULA.statusFrames[id] / 60, nextTick: t };
  u.rage = (u.rage ?? 0) + 10;
  if (id === 8 || id === 9 || id === 10 || id === 12) { u.intent = undefined; }
  events.push({ type: 'status', id: u.id, status: STATUS_NAMES[id] });
}
export const hasStatus = (u: Unit, t: number, ...ids: StatusId[]) => !!u.status && u.status.until > t && ids.includes(u.status.id);
/** 상태 진행 (0x2110D58): 독·저주 3초마다 최대 HP 3%, 다운 10프레임마다 5%. 분노 게이지가 성격 한도를 넘으면 분노 */
function tickStatus(s: BattleState, u: Unit, events: BattleEvent[], rng: Rng) {
  if (u.status && u.status.until <= s.t) u.status = undefined;
  if (u.status) {
    const every = u.status.id === 14 ? 10 / 60 : u.status.id === 7 || u.status.id === 13 ? 3 : 0;
    if (every && s.t >= (u.status.nextTick ?? s.t) + every) {
      u.status.nextTick = (u.status.nextTick ?? s.t) + every;
      const damage = Math.trunc((u.maxHp * (u.status.id === 14 ? 5 : 3)) / 100);
      u.hp = Math.max(0, u.hp - damage);
      events.push({ type: 'statusDamage', id: u.id, damage, status: STATUS_NAMES[u.status.id] });
      if (u.hp <= 0) { u.alive = false; u.status = undefined; events.push({ type: 'ko', id: u.id }); reviveSupport(s, u, events, rng); }
    }
    return;
  }
  const limit = FORMULA.rageLimit[ORIGINAL_PERSONALITY.indexOf(u.personality)] ?? 9999;
  if ((u.rage ?? 0) > limit) { u.rage = 0; inflictStatus(u, 1, s.t, events); void rng; }
}

/** 곡선에서 이 값이 놓인 칸 번호 (원본 배틀은 능력치 대신 곡선 번호를 읽는다) */
/**
 * 막혀서 공포가 걸리는가 (원본 overlay19 명중 0x2118170, 2026-12-24 확인). 피해가 0 이하일 때(0x2118454)
 * 공격 값 + 3 ≤ 막는 값이면 상태 2(공포)를 건다(0x211851C~0x211853C). 비교하는 것은 곡선 번호가 아니라 곡선의 값이다
 * (r1 = 공격 곡선 표 0x20C952C[공격 번호], r2 = 방어 0x20C952E 또는 내성 0x20C9534[막는 번호] — 같은 값으로 피해 식을 계산한다).
 * 걸리는 쪽은 공격한 쪽(r0 = 공격 객체 +0xE4)이고, 이미 상태이상(+0x150)이면 걸지 않는다.
 * 피해 0 이하는 막는 값이 공격의 2.5배 이상이라 사실상 막힐 때마다 걸린다. 예전 웹판 '곡선 번호 + 3'은 없앰.
 */
export const blockedFear = (attack: number, block: number) => attack + 3 <= block;
export function curveIndexOf(value: number, column: number): number {
  let i = 0;
  while (i + 1 < STAT_CURVES.length && STAT_CURVES[i + 1][column] <= value) i++;
  return i;
}
/**
 * 다음 행동까지 기다리는 시간(초). 원본(overlay19 0x2119114)은 90 − 2 × 지능 곡선 번호(0~24) 프레임, 민첩업이면 ×0.8.
 * 웹판 다시 짬(형규 지정 2026-12-03): 조그레스·디지에그화 보너스로 지능이 310을 넘게 되어, 지능 400 이상을 최대(0.64초)로
 * 잡는다. 원본 곡선 모양은 그대로 두고 가로로 늘려(지능 × 310/400) 칸 사이를 이어서 읽는다. 지능 10은 90프레임(1.5초) 그대로.
 */
export { THINK_INT_MAX, thinkIndex } from './intellect';
import { thinkIndex, intFraction, OPENING_TP_MAX } from './intellect';
/** 지능 400 이상일 때의 가장 짧은 대기(초). 원본 최대는 42프레임 = 0.70초, 형규 지정 0.64초(2026-12-03) */
export const THINK_MIN_SECONDS = 0.64;
/** 지원 기술 행동 시간 (원작 120프레임 고정) × 성격·민첩업 — 공격과 같은 배율 */
function supportSeconds(u: Unit, t: number) {
  return actionSeconds(null, u.stats.spd) * (['대담','제멋대로'].includes(u.personality) ? 0.9 : 1) * (buffMultiplier(u, 'spd', t) > 1 ? 0.8 : 1);
}
export function thinkSeconds(intValue: number, quick = false) {
  // 90프레임(1.5초)에서 시작해 곡선 24번 자리에서 THINK_MIN_SECONDS가 되도록 칸마다 같은 폭으로 줄인다
  const frames = 90 - (90 - THINK_MIN_SECONDS * 60) * thinkIndex(intValue) / ORIGINAL_CURVE_TOP;
  return (quick ? frames * 0.8 : frames) / 60;
}
/**
 * 지능 판단 (웹판 추가, 형규 지정 2026-12-03). 원본은 지능을 행동 대기에만 쓰고 기술·대상은 난수와 작전 표로 고른다.
 * 웹판은 지능이 높을수록 행동을 정할 때 '똑똑한 판단'을 할 확률을 준다: 지능 곡선 번호(행동 대기와 같은 400 기준) ÷ 24 × 70%.
 * 지능 10 → 0%(원본 그대로), 400 이상 → 70%. 판단을 하면 ① 상대 방어·내성에 가장 아픈 필살기 ② 붙어 있는 상대를 일반 공격으로
 * 끝낼 수 있으면 TP 절약 ③ 쓰러지기 직전인 적 먼저 ④ HP 30% 아래면 치료 먼저. (3:3 물러나기는 시험에서 승률이 떨어져 뺌)
 */
export const SMART_MAX = 0.7;
export function smartChance(intValue: number) {
  return SMART_MAX * thinkIndex(intValue) / ORIGINAL_CURVE_TOP;
}
/** 지능 판단 ⑦: 다른 강화가 이만큼(초) 이하 남았을 때만 방어 강화로 덮어쓴다 */
export const SMART_BUFF_EXPIRING = 3;
/** 지능 판단 ⑧: 강화는 상대가 이 거리(원본 화면 px) 안일 때만 */
export const SMART_BUFF_RANGE = 96;
const originalDist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot((a.x - b.x) * ORIGINAL_ARENA.w / ARENA.w, (a.y - b.y) * ORIGINAL_ARENA.h / ARENA.h);
/** HP가 이 비율 아래면 지능 판단 ④(회복 먼저·물러나기) */
export const SMART_LOW_HP = 0.3;
/** 쓰러지기 직전으로 보는 HP 비율 (지능 판단 ③) */
export const SMART_FINISH_HP = 0.2;
/** 행동 하나에 걸리는 시간(초): 기록 +0x4C + +0x4E × (1 − 민첩 곡선 번호/24) 프레임 (0x211FE2C). 지원 기술은 120프레임 */
export function actionSeconds(record: number | null | undefined, spdValue: number) {
  const r = record == null ? undefined : FORMULA.records[String(record)];
  if (r?.kind === 2) return 120 / 60;
  const [base, varying] = r?.time ?? [120, 30];
  return (base + varying - Math.trunc((varying * curveIndexOf(spdValue, 5)) / 24)) / 60;
}
/** 맞는 쪽 종의 크리티컬 단계 (종 표 +63, 0~2) */
export const critLevelOf = (speciesId: string) => FORMULA.critLevel[getSpecies(speciesId).id] ?? 0;
/** 작전 행 번호: 0 특수 · 1 일반 · 2 지원 (overlay19 0x021338E8) */
const TACTIC_ROW: Record<AttackMode, number> = { 특수: 0, 일반: 1, 지원: 2 };
/**
 * 작전과 경과 시간으로 쓸 수 있는 TP 예산 (최대 TP × 표 %, 15초마다 단계 +1, 0x21191A4).
 * 웹판 (형규 지정 2026-12-19): 처음 15초(0단계)에도 지능만큼 예산을 준다 — 지능 400 이상이면 최대 TP의 20%(원작 특수·일반 0%, 지원 10%).
 */
export function tpBudget(mode: AttackMode, maxTp: number, tp: number, t: number, intValue = 0) {
  const phase = Math.min(7, Math.floor(t / 15));
  let percent = FORMULA.tpBudget[TACTIC_ROW[mode]][phase];
  if (phase === 0) percent = Math.max(percent, OPENING_TP_MAX * intFraction(intValue));
  return Math.min(tp, Math.trunc((maxTp * percent) / 100));
}
/**
 * 성격별 대상 고르기 (overlay19 0x21156EC, 성격→규칙 표 0x0213384C = 0·12·8·12·1·5·2·8).
 *  솔직: 활동량(+0x1C, 도발 중 +3000) 최대 · 쿨: 활동량 최소 · 열혈: 공격 최고 · 대담: 방어 최고
 *  성급한·겁쟁이: 현재 HP 최저 · 제멋대로·게으름: 무작위. 같은 값이면 앞쪽.
 */
export function chooseTarget(u: Unit, foes: Unit[], t: number, rng: Rng): Unit {
  const score = (f: Unit) => (f.aggro ?? 1) + (u.taunt && u.taunt.until > t && u.taunt.from === f.id ? 3000 : 0);
  const best = (value: (f: Unit) => number, most: boolean) => foes.reduce((a, b) => (most ? value(b) > value(a) : value(b) < value(a)) ? b : a);
  switch (u.personality) {
    case '솔직': return best(score, true);
    case '쿨': return best(score, false);
    case '열혈': return best((f) => f.stats.atk, true);
    case '대담': return best((f) => f.stats.def, true);
    case '성급한': case '겁쟁이': return best((f) => f.hp, false);
    default: return foes[roll103(rng) % foes.length];
  }
}

/** 이동 행동의 거리 고르기 (작전별 표 0x021337E4, 공포 0x02133798): 원작 난수(0~102) < 첫 값이면 50, < 둘째 값이면 80, 그 밖 110 */
const MOVE_TABLE: Record<AttackMode | '공포', [number, number]> = { 특수: [68, 89], 일반: [48, 96], 지원: [7, 48], 공포: [0, 20] };
const ARENA_SCALE = ARENA.w / ORIGINAL_ARENA.w;
export function keepDistance(mode: AttackMode | '공포', roll: number) {
  const [a, b] = MOVE_TABLE[mode];
  return { dist: (roll < a ? 50 : roll < b ? 80 : 110) * ARENA_SCALE, tol: 30 * ARENA_SCALE };
}

/** 원작 난수(0~102, rng.ts roll103) 하나로 행동을 고른다 (0x2119224~). 작전 표 끝값 103: 필살기 → 일반 공격 → 지원 기술 → 그 밖은 이동 */
export function chooseAction(mode: AttackMode, roll: number, specialScale = 1): 'special' | 'basic' | 'support' | 'move' {
  const [, b, c, , e] = FORMULA.tactics[TACTIC_ROW[mode]];
  // 형규가 정한 성격 효과: 솔직 1.2배·쿨 1.6배로 필살기 구간을 넓힌다(일반 공격 구간 안에서)
  if (roll < Math.min(c, b * specialScale)) return 'special';
  if (roll < c) return 'basic';
  if (roll < e) return 'support';
  return 'move';
}
/**
 * 필살기 고르기 (원본 overlay19 0x02119224·분류 0x02117624): 기술은 공격 표 +0x0C로 근접(1)·원거리(2) 목록에 나뉜다.
 * 원작 난수(0~102) < 작전 표 첫 값이면 근접 목록에서 하나를 무작위로 골라 TP가 예산보다 적으면 쓰고, 아니면(또는 둘째 값 아래면)
 * 원거리 목록에서 하나를 골라 같은 검사를 한다. 둘 다 안 되면 null(일반 공격으로 넘어감). 고른 뒤 다시 고르지 않는다.
 * 솔직의 마지막 기술 가중치 3은 형규 지정(웹판).
 */
export function pickSpecial(speciesId: string, roll: number, meleeBelow: number, budget: number, rng: Rng, personality?: Personality,
  best?: (list: BattleSkill[]) => BattleSkill): BattleSkill | null {
  const all = battleSkills(speciesId);
  const last = all.at(-1)?.record;
  const from = (list: BattleSkill[]) => {
    // 지능 판단 ①(웹판): 근접·원거리 나눔 없이 예산 안의 모든 기술 가운데 상대에게 가장 아픈 것
    if (best) { const ok = all.filter((k) => k.tpCost < budget); return ok.length ? best(ok) : list[0]; }
    if (personality !== '솔직' || all.length < 2) return list[roll103(rng) % list.length];
    const w = list.map((k) => (k.record === last ? 3 : 1));
    let r = rng() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < list.length; i++) { r -= w[i]; if (r < 0) return list[i]; }
    return list.at(-1)!;
  };
  const melee = all.filter((k) => k.rangeType === 'melee'), ranged = all.filter((k) => k.rangeType === 'ranged');
  if (roll < meleeBelow && melee.length) { const k = from(melee); if (k.tpCost < budget) return k; }
  if (ranged.length) { const k = from(ranged); if (k.tpCost < budget) return k; }
  return null;
}
export function originalDamage(attack: number, guard: number, power: number, rng: Rng, opts: { attackerTerrain?: number; targetTerrain?: number; targetTerrainPermille?: number; critUp?: boolean; critLevel?: number } = {}) {
  let dmg = Math.trunc(((Math.trunc((attack * 5) / 2) - guard) * power) / 100);
  if (dmg <= 0) return { damage: 0, critical: false };
  if ((opts.attackerTerrain ?? 0) > 0) dmg = Math.trunc((dmg * 120) / 100);
  // 맞는 쪽 불리 지형: 원본 ×1.2, 웹판은 맵 속성 내성으로 ×1.1까지 줄임(targetTerrainPermille, terrainTakenPermille)
  if ((opts.targetTerrain ?? 0) < 0) dmg = Math.trunc((dmg * (opts.targetTerrainPermille ?? TERRAIN_HIT.base)) / 1000);
  const critical = roll103(rng) < FORMULA.critTable[Math.min(3, (opts.critLevel ?? 0) + (opts.critUp ? 1 : 0))];
  if (critical) dmg = Math.trunc((dmg * 15) / 10);
  const roll = roll103(rng) % 100;
  dmg += Math.trunc((dmg * roll) / 1000);
  return { damage: dmg, critical };
}

const dist = (a: Unit, b: Unit) => Math.hypot(a.x - b.x, a.y - b.y);

function move(u: Unit, tx: number, ty: number, speed: number, away = false) {
  const dx = tx - u.x;
  const dy = ty - u.y;
  const len = Math.hypot(dx, dy) || 1;
  const k = (speed * DT * (away ? -1 : 1)) / len;
  const clampX = (v: number) => Math.min(ARENA.w - 20, Math.max(20, v));
  const clampY = (v: number) => Math.min(ARENA.h - 20, Math.max(20, v));
  let x = clampX(u.x + dx * k), y = clampY(u.y + dy * k);
  // 후퇴 경로가 벽에 막히면 벽을 따라 빠진다. 모서리에서는 적과 덜 가까워지는 축을 택한다.
  const step = speed * DT;
  if (away && Math.hypot(x - u.x, y - u.y) < step * 0.5) {
    let best = -Infinity;
    for (const sign of [-1, 1]) {
      for (const [cx, cy] of [[clampX(u.x + sign * step), u.y], [u.x, clampY(u.y + sign * step)]]) {
        if (Math.hypot(cx - u.x, cy - u.y) < step * 0.99) continue;
        const score = Math.hypot(cx - tx, cy - ty);
        if (score > best) { best = score; x = cx; y = cy; }
      }
    }
  }
  if (x !== u.x || y !== u.y) u.moving = true;
  u.x = x;
  u.y = y;
}

// 웹판 경로 보정. 접근·이탈 때의 옆걸음 비율과 선회 방향 유지 시간(초)만 바꾼다.
// 이동량은 move가 정규화한다. 공격 판단과 같은 난수열을 쓰지 않도록 시간으로만 방향을 정한다.
const ROUTES: Record<Personality, readonly [approach: number, withdraw: number, seconds: number]> = {
  솔직: [1, 1, 5.2],
  쿨: [1.18, 1.18, 6.5],
  열혈: [0.35, 0.85, 4.2],
  대담: [0.65, 1.25, 5.8],
  겁쟁이: [1.35, 0.35, 4.8],
  게으름: [1.05, 0.55, 7],
  성급한: [0.85, 0.7, 2.1],
  제멋대로: [1.4, 1.35, 3.1],
};
function flank(u: Unit, target: Unit, speed: number, t: number, forward: -1 | 0 | 1, duel: boolean) {
  const x = target.x - u.x, y = target.y - u.y;
  const [approach, withdraw, seconds] = ROUTES[u.personality] ?? ROUTES.솔직;
  const period = Math.floor(t / seconds + (duel ? u.team * 0.35 : u.id % 3 * 0.38));
  if (u.turn?.period !== period) u.turn = { period, side: period % 2 ? -1 : 1 };
  const side = u.turn.side;
  let lateral = side * (forward === 0 ? 1 : (duel ? 0.64 : 0.45) * (forward > 0 ? approach : withdraw));
  // 활동 공간이 부족하면 반대쪽으로 돌되, 정면 접근·후퇴의 방향은 보존한다.
  const blocked = (k: number) => {
    const dx = x * forward - y * k, dy = y * forward + x * k;
    const scale = speed * DT / (Math.hypot(dx, dy) || 1);
    return Math.max(0, 20 - u.x - dx * scale, u.x + dx * scale - ARENA.w + 20)
      + Math.max(0, 20 - u.y - dy * scale, u.y + dy * scale - ARENA.h + 20);
  };
  if (blocked(lateral) > blocked(-lateral)) {
    lateral = -lateral;
    u.turn.side = -side;
  }
  move(u, u.x + x * forward - y * lateral, u.y + y * forward + x * lateral, forward === 0 ? speed * (duel ? 0.72 : 0.55) : speed);
}

// 브라우저는 표시용 공격 프레임과 이펙트가 명중했을 때 이 작업을 한 번만 실행한다.
const deferredHits = new WeakMap<BattleHit, { state: BattleState; apply: (events: BattleEvent[]) => void }>();

export function resolveBattleHit(s: BattleState, hit: BattleHit): BattleEvent[] | null {
  const pending = deferredHits.get(hit);
  if (!pending || pending.state !== s) return null;
  deferredHits.delete(hit);
  if (s.over || !s.units[hit.to]?.alive) return null;
  const events: BattleEvent[] = [];
  pending.apply(events);
  finishBattleStep(s);
  return events;
}

/** 아직 닿지 않은 공격을 버린다: 공격한 쪽이 그 전에 맞아 경직되면 공격이 끊긴다(원작 overlay19 0x02118A88 — 명중하면 맞은 쪽의 행동을 끝내고
 *  반응 상태로). 엔진만 돌릴 때는 맞는 즉시 반응에 들어가 공격하지 못하므로 화면(지연 명중)에서만 쓴다. TP·행동 시간은 되돌리지 않는다 */
export function cancelBattleHit(s: BattleState, hit: BattleHit): boolean {
  const pending = deferredHits.get(hit);
  if (!pending || pending.state !== s) return false;
  deferredHits.delete(hit);
  return true;
}

/** 전투를 0.1초 진행한다. state를 직접 바꾸고 이번 스텝의 이벤트를 돌려준다 */
/** 막는 값에 서로 더하는 비율 (웹판, 형규 지정 2026-12-14 — 12%·4%). 숫자만 바꾸면 된다 */
export const GUARD_MIX = { def: 0.12, resistSum: 0.04 };
/** 공격 쪽 공격 값과 막는 쪽 방어(또는 속성 내성) 값 — 강화·분노 반영 (원본 0x2118218 등) */
function strikeNumbers(s: BattleState, u: Unit, near: Unit, skill: BattleSkill | null) {
  const element = skill ? battleElement(skill.record) : undefined;
  // 공격업 또는 분노면 공격 곡선 한 칸 위 (0x2118218: 강화 1번 또는 상태 1번)
  const attackUp = buffMultiplier(u, 'atk', s.t) > 1 || hasStatus(u, s.t, 1);
  const attack = u.stats.atk + (attackUp ? curveStep(u.stats.atk, 2) : 0);
  const resistKey = element as ResistKey | undefined;
  // 방어: 방어업이면 곡선 한 칸 위 (원본)
  const def = near.stats.def + (buffMultiplier(near, 'def', s.t) > 1 ? curveStep(near.stats.def, 3) : 0);
  // 원본은 속성 필살기를 그 속성 내성으로만, 나머지를 방어로만 막는다. 웹판(형규 지정 2026-12-14)은 서로 조금씩 더한다:
  // 일반 공격·무속성 필살기 = 방어 + 다섯 내성 합 × GUARD_MIX.resistSum, 속성 필살기 = 그 속성 내성 + 방어 × GUARD_MIX.def
  // block = 원본 그대로의 막는 값(섞기 전). 공포·상태이상 판정은 원본처럼 이 값의 곡선 칸으로 본다
  if (!resistKey) return { element, resistKey, attack, block: def, guard: Math.trunc(def + GUARD_MIX.resistSum * RESIST_ORDER.reduce((n, k) => n + (near.resist[k] ?? 0), 0)) };
  // 내성업이면 그 내성이 곡선 한 칸 위. 필살기 위력은 보정하지 않는다
  const base = near.resist[resistKey] ?? near.stats.def;
  const resist = base + ((near.buffs?.[element!] ?? 0) > s.t ? curveStep(base, 'resist') : 0);
  return { element, resistKey, attack, block: resist, guard: Math.trunc(resist + GUARD_MIX.def * def) };
}
/** 지능 판단용 예상 피해: 원본 식에서 크리티컬·난수 가산(0~21.5%)을 뺀 최저값 (웹판 추가) */
export function estimateDamage(s: BattleState, u: Unit, near: Unit, skill: BattleSkill | null) {
  const { attack, guard } = strikeNumbers(s, u, near, skill);
  let dmg = Math.trunc(((Math.trunc((attack * 5) / 2) - guard) * attackPower(skill ? skill.record : basicRecordOf(u.speciesId))) / 100);
  if (dmg <= 0) return 0;
  if (terrainOf(u.speciesId, s.field ?? 0) > 0) dmg = Math.trunc((dmg * 120) / 100);
  if (terrainOf(near.speciesId, s.field ?? 0) < 0) dmg = Math.trunc((dmg * terrainTakenPermille(near.speciesId, s.field ?? 0, near.resist)) / 1000);
  return dmg * attrMultiplier(u.attr, near.attr) * (u.personality === '열혈' ? 1.2 : 1) * (u.personality === '제멋대로' ? 1.1 : 1);
}
/** 지능 판단 ③: 쓰러지기 직전(HP 20% 미만이거나 일반 공격 한 번에 쓰러질) 적 가운데 HP가 가장 낮은 적. 없으면 null */
export function finishTarget(s: BattleState, u: Unit, foes: Unit[]): Unit | null {
  const weak = foes.filter((f) => f.hp < f.maxHp * SMART_FINISH_HP || estimateDamage(s, u, f, null) >= f.hp);
  return weak.length ? weak.reduce((a, b) => (b.hp < a.hp ? b : a)) : null;
}
/** 지능 판단 ①: 고를 수 있는 기술 가운데 예상 피해가 가장 큰 것(같으면 앞쪽). 대상이 이미 상태이상이면 상태이상 기술은 10% 깎아 본다.
 *  ⑤: 대상을 쓰러뜨릴 수 있는 기술이 있으면 그 가운데 TP가 가장 적은 것 */
/** 이 기술로 상태이상이 걸릴 확률(0~1). 실제 판정(resolveBattleHit)과 같은 식에서 크리티컬만 뺐다 */
export function statusOdds(s: BattleState, u: Unit, near: Unit, k: BattleSkill): number {
  const effect = attackEffect(k.record), block = EFFECT_BLOCK[effect];
  if (!EFFECT_STATUS[effect] || block === undefined || block === null) return 0;
  const { attack, block: guardValue, resistKey } = strikeNumbers(s, u, near, k);
  const guardIndex = resistKey ? resistIndexOf(guardValue) : curveIndexOf(guardValue, 3);
  const blockIndex = block === 'guard' ? guardIndex : resistIndexOf(near.resist[block]);
  return Math.min(103, statusChance(effect, curveIndexOf(attack, 2), blockIndex)) / 103;
}
/** 상태이상 한 번의 값어치(피해에 곱하는 덤). 지능 판단 ①이 '피해 × (1 + 이 값 × 걸릴 확률)'로 본다 (웹판 값) */
export const STATUS_WORTH = 0.5;
export function bestSkillFor(s: BattleState, u: Unit, near: Unit, list: BattleSkill[]) {
  const statused = !!near.status && near.status.until > s.t;
  // ① 상태이상 기술은 걸릴 확률을 덤으로 (형규 지정 2026-12-19): 내성이 높아 안 걸릴 상대에게는 덤이 거의 없고,
  // 이미 상태이상인 상대에게는 예전처럼 ×0.9
  const score = (k: BattleSkill) => {
    const dmg = estimateDamage(s, u, near, k);
    if (!EFFECT_STATUS[attackEffect(k.record)]) return dmg;
    return statused ? dmg * 0.9 : dmg * (1 + STATUS_WORTH * statusOdds(s, u, near, k));
  };
  // ⑤ (형규 지정 2026-12-14) 쓰러뜨릴 수 있는 기술이 있으면 그 가운데 TP가 가장 적은 것(같으면 더 아픈 것).
  // 예상 피해는 크리티컬·난수(+0~9.9%)를 뺀 값이라 '쓰러뜨릴 수 있음'은 실제로도 쓰러진다
  const kills = list.filter((k) => estimateDamage(s, u, near, k) >= near.hp);
  if (kills.length) return kills.reduce((a, b) => (b.tpCost < a.tpCost || (b.tpCost === a.tpCost && score(b) > score(a)) ? b : a));
  return list.reduce((a, b) => (score(b) > score(a) ? b : a));
}
/** ⑨ 지금 쓸 수 있는 TP(tp) 안에서 상대를 쓰러뜨리는 가장 싼 기술(같으면 더 아픈 것). 없으면 undefined */
export function cheapestKill(s: BattleState, u: Unit, near: Unit, tp: number) {
  const kills = battleSkills(u.speciesId).filter((k) => k.tpCost <= tp && estimateDamage(s, u, near, k) >= near.hp);
  return kills.length ? kills.reduce((a, b) => (b.tpCost < a.tpCost || (b.tpCost === a.tpCost && estimateDamage(s, u, near, b) > estimateDamage(s, u, near, a)) ? b : a)) : undefined;
}
/** 일어난 뒤 외치는 중인지 (원본 +0x9A 비트 1: 상대 고르기 0x2115758~·행동 판단 0x2118EC8이 이 비트가 선 배우를 건너뛴다) */
export const isShouting = (u: Pick<Unit, 'shoutUntil'>, t: number) => u.shoutUntil !== undefined && t + 1e-9 < u.shoutUntil;
export function stepBattle(s: BattleState, rng: Rng, { deferHits = false } = {}): BattleEvent[] {
  const events: BattleEvent[] = [];
  if (s.over) return events;
  s.t += DT;
  const duel = s.units.length === 2;
  // 다운 중에는 공격 대상에서 제외하고 원본310프레임 뒤 기상을 재판정한다.
  for (const u of s.units) tickRevival(s, u, events, rng);
  // 반응 중인 디지몬은 원본 프레임 계획대로 밀린다 (0.1초 = 6프레임, 원본 단위 × ARENA_SCALE). 쓰러진 디지몬도 날아간다
  for (const u of s.units) {
    if (!u.react) continue;
    for (let f = 0; f < 6 && u.react.i < u.react.plan.length; f++) {
      const move = u.react.plan[u.react.i++].move * ARENA_SCALE;
      u.x = Math.min(ARENA.w - 20, Math.max(20, u.x + u.react.dx * move));
      u.y = Math.min(ARENA.h - 20, Math.max(20, u.y + u.react.dy * move));
    }
    if (u.react.i >= u.react.plan.length) u.react = undefined;
  }
  for (const u of s.units) {
    if (!u.alive) continue;
    u.moving = false;
    tickStatus(s, u, events, rng);
    if (!u.alive) continue;
    if (isShouting(u, s.t)) continue; // 원본 상태 20: 외침이 끝나야 상태 1로 돌아가 행동을 정한다 (0x211743C)
    u.cd -= DT;
    // 공격 속도는 민첩만 정한다 (형규 지정 2026-12-19): 행동 시간(민첩)이 끝나면 지능 대기를 기다리지 않고 바로 다음 행동을 정한다.
    // 원작은 대기가 끝났을 때 행동 중이면 이동하고 대기를 다시 해, 공격 간격이 '행동 시간을 대기 단위로 올림'이 되어
    // 지능을 올렸는데 느려지는 구간이 있었다(민첩 30·지능 100 → 3.43초). 지능 대기는 이동·판단 주기에만 남는다
    if (u.act) { u.act = Math.max(0, u.act - DT); if (u.act === 0 && u.cd > 0) u.cd = 0; }
    if (!u.act) u.rangedRecovery = false;
    u.retreat -= DT;
    if (u.react) continue;
    // 얼음·수면·마비·석화는 움직이지도 행동하지도 못한다 (0x2116B08 상태 동작)
    if (hasStatus(u, s.t, 8, 9, 10, 12)) continue;
    const foes = s.units.filter((o) => o.alive && o.team !== u.team && !isShouting(o, s.t));
    const allies = s.units.filter((o) => o.alive && o.team === u.team);
    if (!foes.length) { if (s.units.some((o) => o.alive && o.team !== u.team)) continue; break; } // 남은 상대가 일어나 외치는 중이면 서서 기다린다
    // 도발에 걸리면 시전자, 아니면 성격 규칙으로 고른 상대(쓰러졌거나 아직 없으면 가장 가까운 상대)
    const chosen = foes.find((f) => f.id === u.target);
    let near = ((u.taunt?.until??0)>s.t && foes.find(f=>f.id===u.taunt?.from)) || chosen || foes.reduce((a, b) => (dist(u, a) <= dist(u, b) ? a : b));
    let d = dist(u, near);
    // 원본 이동 속도 (overlay19 0x02117AE8·0x02117B34·0x02116248): 종 표의 속도 배율(0.8~1.1) 픽셀/프레임 × 배우 난수 배율 moveK,
    // AI 이동은 거의 모두 달리기(상태 3·7 = 2배). 슬로우·저주는 걷기 속도의 절반(0x02116210), 민첩업 ×1.25. 민첩 능력치는 이동에 쓰지 않는다.
    // 사용자 지정(웹판): 게으름은 항상 0.85배, 대담은 항상 1.1배
    const walk = (originalSpecies(u.speciesId)?.speed || 1) * (u.moveK ?? 1) * 60 * ARENA_SCALE;
    const speed = walk * (hasStatus(u, s.t, 6, 13) ? 0.5 : 2) * (u.personality === '게으름' ? 0.85 : u.personality === '대담' ? 1.1 : 1)
      * (buffMultiplier(u,'spd',s.t) > 1 ? 1.25 : 1);
    // 혼란(상태 동작 10, 0x2119E18): 편을 가리지 않고 가장 가까운 디지몬을 일반 공격으로 노린다
    if (hasStatus(u, s.t, 5)) {
      const others = s.units.filter((o) => o.alive && o.id !== u.id && !isShouting(o, s.t));
      near = others.reduce((a, b) => (dist(u, a) <= dist(u, b) ? a : b));
      d = dist(u, near);
      if (u.cd <= 0 && !u.intent) {
        // 원본 상태 동작 10 진입 전(0x2119034): 행동 시간이 남았으면 지능 대기만큼 더 기다린다
        if ((u.act ?? 0) > 0) u.cd = thinkSeconds(u.stats.int);
        else u.intent = { kind: 'basic' };
      }
    }
    // 소극적(상태 동작 12, 0x211A044): 상대 반대쪽으로 15~30프레임씩 달아나고 공격하지 않는다
    else if (hasStatus(u, s.t, 4)) { u.intent = undefined; move(u, near.x, near.y, speed, true); continue; }
    // 분노(상태 동작 8, 0x2119C90): 필살기·지원 없이 일반 공격으로만 쫓아간다
    // 원본 0x2118FD8: 행동 시간이 남았으면 지능 대기만큼 더 기다린 뒤 상태 동작 8로
    else if (hasStatus(u, s.t, 1) && u.cd <= 0 && !u.intent && (u.act ?? 0) > 0) u.cd = thinkSeconds(u.stats.int);
    else if (hasStatus(u, s.t, 1) && u.cd <= 0 && !u.intent) {
      if (!((u.taunt?.until ?? 0) > s.t)) { near = chooseTarget(u, foes, s.t, rng); u.target = near.id; d = dist(u, near); }
      u.intent = { kind: 'basic' };
    }

    // 겁쟁이도70px 안의 적에게 맞선다. 성급한은 대기 중에만 치고 빠진다.
    // 용기는 도주를 막는 소유형 SP로 처리한다(효과 해석은 웹판 정책).
    const courage=supportSkills(u.speciesId,u.personality).some(sk=>sk.id===30);
    const coward = !courage && u.personality === '겁쟁이' && foes.length > allies.length;
    if ((coward && d > 70) || (!courage && u.retreat > 0 && u.cd > 0 && d < 110)) {
      move(u,near.x,near.y,speed,true);continue;
    }
    // 원본 AI (overlay19 0x2118F84·0x211919C): 기다림이 끝나면 원작 난수(0~102)와 작전 표로 행동을 정한다.
    if (u.cd <= 0 && !u.intent) {
      // 행동 시간(+0x24)이 남았으면 작전 표를 보지 않고 바로 이동 행동으로 (0x02119214 → 0x02119654)
      const busy = (u.act ?? 0) > 0;
      const roll = busy ? 0 : roll103(rng);
      // 공포 중에는 공포용 행동 표(0x21337A0: 필살기 10·지원 ~30, 나머지 이동)
      const scale = u.personality === '쿨' ? 1.6 : u.personality === '솔직' ? 1.2 : 1;
      const feared = hasStatus(u, s.t, 2);
      const action = busy ? 'move' : feared ? (roll < FORMULA.fearAction[1] ? 'special' : roll < FORMULA.fearAction[4] ? 'support' : 'move')
        : chooseAction(u.mode, roll, scale);
      // 지능 판단(웹판): 지능이 높을수록 이번 결정을 똑똑하게 할 확률 (지능 10이면 0 — 난수도 쓰지 않아 원본 그대로)
      const chance = busy ? 0 : smartChance(u.stats.int);
      const wise = chance > 0 && rng() < chance;
      if (!((u.taunt?.until ?? 0) > s.t)) {
        near = chooseTarget(u, foes, s.t, rng);
        // ③ 쓰러지기 직전인 적이 있으면 그쪽을 먼저
        if (wise) near = finishTarget(s, u, foes) ?? near;
        u.target = near.id; d = dist(u, near);
      }
      const wait = thinkSeconds(u.stats.int, buffMultiplier(u, 'spd', s.t) > 1) * (['대담','제멋대로'].includes(u.personality) ? 0.9 : 1);
      // ④ HP가 30% 아래면 치료·전원 치료를 먼저 (대상 조건은 원본대로 useSupport가 본다). 물러나기는 시험에서 지는 쪽이 늘어 넣지 않음.
      // 판단이 걸린 때는 판단이 성격(겁쟁이 '가까우면 지원 안 씀')보다 앞선다 (형규 지정 2026-12-19)
      const budgetNow = tpBudget(u.mode, u.maxTp, u.tp, s.t, u.stats.int);
      // ⑥ 부활 몫 남겨 두기: 부활 기술 TP만큼은 필살기·강화에 쓰지 않는다(치료에는 씀)
      const reserve = wise ? revivalReserve(s, u) : 0;
      const low = wise && !feared && u.hp < u.maxHp * SMART_LOW_HP;
      if (low && useSupport(s, u, events, budgetNow, rng, [2, 1])) { u.act = supportSeconds(u, s.t); u.cd = wait; continue; }
      // ⑦ 위험하면 방어 강화: 살아 있는 적 둘 이상이 나를 노리면 (다른 강화가 걸려 있으면 3초 이하 남았을 때만)
      const hunters = foes.filter((f) => f.target === u.id).length;
      if (wise && !feared && hunters >= 2 && useSupport(s, u, events, budgetNow, rng, [5, 6], { key: 'def', self: true, expiring: SMART_BUFF_EXPIRING, reserve })) { u.act = supportSeconds(u, s.t); u.cd = wait; continue; }
      // ⑨ 막판 몰아치기 (형규 지정 2026-12-19): 지금 TP(부활 몫 뺌)로 상대를 쓰러뜨릴 기술이 있으면 작전 표·TP 예산과 상관없이 가장 싼 그 기술을 쓴다.
      //    일반 공격 한 번으로 끝나면(②) 그쪽이 먼저. 시험(지능 400 vs 10, 같은 대진 양쪽 1만 판): 1:1 82.9 → 90.1%
      const killer = wise && !feared ? cheapestKill(s, u, near, u.tp - reserve) : undefined;
      const finish = wise && estimateDamage(s, u, near, null) >= near.hp && originalDist(u, near) < 48;
      if (killer && !finish) u.intent = { kind: 'special', skill: killer };
      else if (action === 'special') {
        // 예산 안에서 고를 기술이 없으면 원본처럼 일반 공격으로 넘어간다 (cost < 예산)
        const budget = reserve ? Math.min(budgetNow, u.tp - reserve) : budgetNow;
        const row = feared ? FORMULA.fearAction : FORMULA.tactics[TACTIC_ROW[u.mode]];
        // ② 붙어 있는 상대를 일반 공격 한 번으로 쓰러뜨릴 수 있으면 TP를 아낀다 (finish, 위에서 계산)
        const target = near;
        const skill = budget > 0 && !finish ? pickSpecial(u.speciesId, roll, Math.min(row[2], row[0] * (feared ? 1 : scale)), budget, rng, u.personality,
          wise ? (list) => bestSkillFor(s, u, target, list) : undefined) : null;
        u.intent = skill ? { kind: 'special', skill } : { kind: 'basic' };
      } else if (action === 'basic') u.intent = { kind: 'basic' };
      // ⑧ 강화 타이밍: 판단이 걸리면 상대가 가까울 때(원본 거리 96 이하)만 강화하고, 남은 적이 하나뿐이고 HP 30% 아래(거의 끝남)면 강화하지 않는다.
      //    1:1에도 쓴다 (같은 대진 양쪽 1만 판 시험에서 1:1 손해 없음 — 처음 1000판 시험의 손해는 흔들림이었다)
      else if (action === 'support' && (wise || !(coward && d <= 70)) && useSupport(s, u, events, budgetNow, rng, undefined,
        wise ? { reserve, skipBuff: (foes.length <= 1 && near.hp < near.maxHp * SMART_LOW_HP) || originalDist(u, near) > SMART_BUFF_RANGE } : {})) { u.act = supportSeconds(u, s.t); u.cd = wait; continue; }
      else { u.cd = wait; u.keep = keepDistance(hasStatus(u, s.t, 2) ? '공포' : u.mode, roll103(rng)); }
    }
    const canFlank = !hasStatus(u, s.t, 2, 5);
    if (!u.intent) {
      // 기다리는 동안은 이동 행동에서 고른 거리를 유지한다 (원본 상태 동작 3)
      const keep = u.keep ?? keepDistance(u.mode, 108);
      // 웹판 보정: 공격 대상은 유지하고 가장 가까운 적이 붙었을 때만 사격 공간을 만든다.
      // 원본 이동 표의 최단 중심 거리 50을 사용한다. 다음 공격의 선택이나 발사를 지연시키지 않는다.
      if (u.rangedRecovery && canFlank && !hasStatus(u, s.t, 1) && !((u.taunt?.until ?? 0) > s.t)) {
        const threat = foes.reduce((a, b) => originalDist(u, a) <= originalDist(u, b) ? a : b);
        if (originalDist(u, threat) < 50) {
          move(u, threat.x, threat.y, speed, true);
          continue;
        }
      }
      const radial = d < keep.dist - keep.tol ? -1 : d > keep.dist + keep.tol ? 1 : 0;
      if (canFlank) flank(u, near, speed, s.t, radial, duel);
      else if (radial !== 0) move(u, near.x, near.y, speed, radial < 0);
      continue;
    }
    const skill = u.intent.kind === 'special' && u.intent.skill.tpCost <= u.tp ? u.intent.skill : null;
    if (skill?.rangeType !== 'ranged') {
      // 원본 AI 4·5는 32 미만에서 접촉 공격, 6은 거리 검사 없이 원거리 행동에 들어간다.
      const originalDistance = Math.hypot((u.x - near.x) * ORIGINAL_ARENA.w / ARENA.w,
        (u.y - near.y) * ORIGINAL_ARENA.h / ARENA.h);
      if (originalDistance >= 32) {
        if (originalDistance >= 48 && canFlank) flank(u, near, speed, s.t, 1, duel);
        else move(u, near.x, near.y, speed);
        continue;
      }
    }
    u.rangedRecovery = skill?.rangeType === 'ranged';
    const special = !!skill;
    u.intent = undefined;
    u.aggro = (u.aggro ?? 1) + (special ? 120 : 60); // 원본 +0x1C 가산 (0x211A3DC +60 일반 공격, 0x211A5B8 +120 필살기 — 이쪽은 기술 발사 0x211F860 → 0x211F90C(TP 확인)를 거친다, 2026-12-24 확인)
    if (skill) u.tp -= skill.tpCost;
    // 행동 시간(민첩, +0x24)과 다음 판단까지 기다림(지능, +0x28)은 함께 줄어든다 — 더하지 않는다(0x02110F34). 형규가 정한 대담·제멋대로 0.9배 유지
    const quick = ['대담','제멋대로'].includes(u.personality) ? 0.9 : 1;
    // 성격(대담·제멋대로 0.9배)과 민첩업(0.8배, 원작은 대기에 걸던 값)도 이제 행동 시간에 건다 — 공격 속도가 행동 시간으로만 정해지므로
    u.act = actionSeconds(skill ? skill.record : basicRecordOf(u.speciesId), u.stats.spd) * quick * (buffMultiplier(u, 'spd', s.t) > 1 ? 0.8 : 1);
    u.cd = thinkSeconds(u.stats.int, buffMultiplier(u, 'spd', s.t) > 1) * quick;
    if (u.personality === '성급한') u.retreat = 0.8;
    // 직선 탄 기술은 지금 맞히지 않고 탄을 쏜다. 날아가다 상대 몸에 닿을 때 맞는다(아래 moveShots)
    // 판정 상자 자세: 공격 동작이 시작된다 (필살기는 기술의 동작, 일반 공격은 10번)
    u.pose = { seq: skill ? ATTACK_SEQ[skill.animation ?? 'attack1'] ?? 7 : 10, t0: s.t };
    if (skill && isStraightShot(skill.record)) { fireShot(s, u, near, skill, events); continue; }
    if (skill) { strike(s, u, near, skill, rng, events, deferHits); continue; } // 근접 필살기는 대상 하나 (형규 확인: 원작도 하나)
    // 일반 공격은 공격 판정 상자에 닿는 상대 모두를 맞히고, 아무도 닿지 않으면 헛손질 (원본 0x2120FB8, 형규 지정 2026-12-30)
    const targets = meleeTargets(s, u, near);
    if (!targets.length) { events.push({ type: 'swing', from: u.id, to: near.id }); continue; }
    for (const o of targets) strike(s, u, o, null, rng, events, deferHits);
  }
  moveShots(s, rng, events);
  finishBattleStep(s);
  return events;
}

// ---------- 판정 상자 (원본 0x2120FB8·0x211F16C, tools/extract_battle_hitboxes.py → src/data/battle-hitboxes.json) ----------
type SpeciesBoxes = { c: number[][]; hit: number; s: Record<string, [number, number[][]]> };
const HITBOXES = (hitboxData as unknown as { boxes: Record<string, SpeciesBoxes> }).boxes;
const FALLBACK_BOX = [-12, 12, -24, 0];
export interface HitRect { l: number; r: number; t: number; b: number }
/** 기술의 화면 동작 이름 → 동작 번호 (web/assets/animations.js states) */
const ATTACK_SEQ: Record<string, number> = { attack1: 7, attack2: 8, attack3: 9, attack4: 10 };
/** 상태이상 자세 (web/game.js와 같음): 얼음·석화 15번, 수면 13번, 마비 1번 */
const STATUS_SEQ: Record<number, number> = { 8: 15, 9: 13, 10: 1, 12: 15 };
const seqFrames = (sb: SpeciesBoxes, seq: number) => sb.s[String(seq)] ?? sb.s['0'];
/** 동작의 age(프레임)번째 칸. 반복하지 않으면 마지막 칸에 멈춘다 */
function frameAt(sb: SpeciesBoxes, seq: number, age: number): number {
  const [loop, frames] = seqFrames(sb, seq);
  const total = frames.reduce((n, f) => n + f[1], 0) || 1;
  let a = loop ? ((Math.floor(age) % total) + total) % total : Math.min(Math.floor(age), total - 1);
  for (const [c, t] of frames) { if (a < t) return c; a -= t; }
  return frames[frames.length - 1][0];
}
const seqTicks = (sb: SpeciesBoxes, seq: number) => seqFrames(sb, seq)[1].reduce((n, f) => n + f[1], 0);
/**
 * 그 순간 자세의 칸 상자와 높이 (원본은 지금 그림 칸, 0x20472EC). 엔진이 아는 상태로 화면과 같은 동작을 고른다(웹판):
 * 반응 중이면 반응 계획의 동작(높이 h만큼 떠 있음), 공격 동작 중이면 그 동작, 상태이상 자세, 걷는 중이면 2번, 아니면 대기 0번.
 */
function poseBox(u: Unit, s: BattleState | null): { box: number[]; h: number } {
  const sb = HITBOXES[getSpecies(u.speciesId).id];
  if (!sb) return { box: FALLBACK_BOX, h: 0 };
  if (!s) return { box: sb.c[frameAt(sb, 0, 0)], h: 0 };
  const r = u.react;
  if (r && r.i < r.plan.length) {
    const i = Math.max(0, r.i - 1);
    let st = i;
    while (st > 0 && r.plan[st - 1].seq === r.plan[i].seq) st--;
    return { box: sb.c[frameAt(sb, r.plan[i].seq, i - st)], h: r.plan[i].h };
  }
  const t60 = s.t * 60;
  if (u.pose && t60 - u.pose.t0 * 60 < seqTicks(sb, u.pose.seq)) return { box: sb.c[frameAt(sb, u.pose.seq, t60 - u.pose.t0 * 60)], h: 0 };
  const st = u.status && u.status.until > s.t ? STATUS_SEQ[u.status.id] : undefined;
  if (st !== undefined) return { box: sb.c[frameAt(sb, st, t60)], h: 0 };
  return { box: sb.c[frameAt(sb, u.moving ? 2 : 0, t60)], h: 0 };
}
/** 칸 상자를 원본 화면 좌표(416×272)로. 그림은 왼쪽을 보므로 오른쪽을 보면 뒤집는다(0x20472EC). 세로는 발끝 줄 − 높이(0x211F16C의 y − z) */
function placeBox(u: Pick<Unit, 'x' | 'y'>, [l, r, t, b]: number[], facingRight: boolean, h = 0): HitRect {
  const [a, c] = facingRight ? [-r, -l] : [l, r];
  const x = (u.x * ORIGINAL_ARENA.w) / ARENA.w, y = ((u.y + FEET) * ORIGINAL_ARENA.h) / ARENA.h - h;
  return { l: x + a, r: x + c, t: y + t, b: y + b };
}
/** 공격 상자: 일반 공격 때리는 칸 상자를 보는 쪽으로 폭/4 옮기고 위아래를 높이/8씩 늘린다 (원본 0x21210D4~0x2121158, 정수 나눗셈) */
export function attackBox(u: Pick<Unit, 'speciesId' | 'x' | 'y'>, facingRight: boolean): HitRect {
  const sb = HITBOXES[getSpecies(u.speciesId).id];
  const box = placeBox(u, sb ? sb.c[sb.hit] : FALLBACK_BOX, facingRight);
  const dx = Math.trunc((box.r - box.l) / 4) * (facingRight ? 1 : -1);
  const t = box.t - Math.floor(Math.trunc((box.b - box.t) / 2) / 4);
  const b = box.b + Math.floor(Math.trunc((box.b - t) / 2) / 4);
  return { l: box.l + dx, r: box.r + dx, t, b };
}
/** 맞는 쪽 몸 상자: 그 순간 자세의 칸 (원본 0x2120FB8이 매번 0x20472EC로 가져오는 상자). s가 없으면 대기 자세 */
export function hitBody(u: Unit, facingRight: boolean, s: BattleState | null = null): HitRect {
  const { box, h } = poseBox(u, s);
  return placeBox(u, box, facingRight, h);
}
/** 원본 0x211F16C: 한쪽 끝이 다른 쪽 끝을 넘어가지 않으면 겹침(닿기만 해도 맞음) */
export const rectsTouch = (a: HitRect, b: HitRect) => !(a.l > b.r || a.r < b.l || a.t > b.b || a.b < b.t);
/**
 * 일반 공격에 맞는 디지몬 (형규 지정 2026-12-29 '근처에 있으면 평타는 다 맞는다', 2026-12-30 원작 판정 상자).
 * 원본 0x2120FB8은 공격 상자를 여섯 배우의 몸 상자와 모두 견주고, 맞힌 뒤에도 다음 배우를 계속 검사한다(맞은 배우 목록 +0x24).
 * 같은 편은 건너뛰고 혼란이면 편을 가리지 않는다. 노린 대상도 상자에 닿아야 맞는다 — 아무도 닿지 않으면 헛손질(형규 지정 2026-12-30).
 * 노린 대상이 닿으면 맨 앞에 둔다.
 */
export function meleeTargets(s: BattleState, u: Unit, near: Unit): Unit[] {
  const confused = hasStatus(u, s.t, 5);
  const box = attackBox(u, near.x > u.x);
  const hits = s.units.filter((o) => o.alive && !isShouting(o, s.t) && o.id !== u.id && (confused || o.team !== u.team)
    && rectsTouch(box, hitBody(o, facesRight(o, s), s)));
  return [...hits.filter((o) => o.id === near.id), ...hits.filter((o) => o.id !== near.id)];
}
/** 노린 대상 말고 함께 맞는 디지몬 */
export const splashTargets = (s: BattleState, u: Unit, near: Unit) => meleeTargets(s, u, near).filter((o) => o.id !== near.id);
// ---------- 직선 탄 (원본 0x21285EE, tools/extract_battle_shots.py → src/data/battle-shots.json) ----------
const SHOTS = shotData as unknown as { view: number; shots: Record<string, { speed: number; offset: [number, number]; half: [number, number] }>; boxes: Record<string, [number, number, number, number]> };
/** 연출 없이 공용 직선 탄으로 나가는 기술(피할 수 있다) */
export const isStraightShot = (record: number | null | undefined) => record != null && !!SHOTS.shots[String(record)];
/** 쏘기 전 준비(초): 기술 동작 7번의 첫 칸 15틱 뒤 발사 칸(웹판 근사 — 원본은 시전 동작이 끝나면 움직임 스크립트를 시작한다, 0x211FF8C) */
export const SHOT_WINDUP = 15 / 60;
/** 화면이 디지몬을 그리는 발 위치(경기장 y + 14, web/game.js)와 같은 기준 */
const FEET = 14;
const facesRight = (u: Unit, s: BattleState) => {
  const t = s.units.find((o) => o.id === u.target);
  return t ? t.x > u.x : u.team === 0;
};
function fireShot(s: BattleState, u: Unit, near: Unit, skill: BattleSkill, events: BattleEvent[]) {
  const d = SHOTS.shots[String(skill.record)];
  const k = (SHOTS.boxes[getSpecies(u.speciesId).id]?.[3]) ?? 1 / SHOTS.view;
  const right = near.x > u.x;
  // 탄 시작점: 시전자 발 위치 + 기록 +0x32·+0x33(보는 방향으로). 겨눈 점: 대상 몸 상자 가운데(0x211F860)
  const x = u.x + (right ? 1 : -1) * d.offset[0] * k, y = u.y + FEET + d.offset[1] * k;
  // 겨눈 점: 대상 몸 상자(그 순간 자세의 원본 칸 상자) 가운데를 경기장 좌표로
  const box = hitBody(near, facesRight(near, s), s);
  const aimX = ((box.l + box.r) / 2) * ARENA.w / ORIGINAL_ARENA.w, aimY = ((box.t + box.b) / 2) * ARENA.h / ORIGINAL_ARENA.h;
  const dx = aimX - x, dy = aimY - y, len = Math.hypot(dx, dy) || 1;
  const speed = d.speed * 60 * ARENA.w / ORIGINAL_ARENA.w;
  const id = s.nextShot = (s.nextShot ?? 0) + 1;
  (s.shots ??= []).push({ id, from: u.id, to: near.id, skill, x, y, vx: dx / len * speed, vy: dy / len * speed, wait: SHOT_WINDUP,
    half: [d.half[0] / SHOTS.view, d.half[1] / SHOTS.view], halfO: d.half, confused: hasStatus(u, s.t, 5) });
  events.push({ type: 'shot', id, from: u.id, to: near.id, skill });
}
/** 탄을 한 스텝(6프레임) 움직인다. 프레임마다 상대편 몸 상자와 겹치는지 보고(0x2120FB8), 겹치면 그 디지몬이 맞는다. 경기장 밖이면 빗나감(0x21219D8) */
function moveShots(s: BattleState, rng: Rng, events: BattleEvent[]) {
  if (!s.shots?.length) return;
  const frame = 1 / 60;
  s.shots = s.shots.filter((sh) => {
    const u = s.units[sh.from];
    for (let f = 0; f < 6; f++) {
      if (sh.wait > 1e-9) { sh.wait -= frame; continue; }
      sh.x += sh.vx * frame; sh.y += sh.vy * frame;
      // 원본처럼 탄 상자(탄 칸 × 배율)와 맞는 쪽의 지금 자세 칸 상자를 원본 화면 좌표에서 견준다 (0x211F16C)
      const sx = sh.x * ORIGINAL_ARENA.w / ARENA.w, sy = sh.y * ORIGINAL_ARENA.h / ARENA.h;
      const [hx, hy] = sh.halfO ?? [sh.half[0] * ORIGINAL_ARENA.w / ARENA.w, sh.half[1] * ORIGINAL_ARENA.h / ARENA.h];
      const shotBox = { l: sx - hx, r: sx + hx, t: sy - hy, b: sy + hy };
      const victim = s.units.find((o) => o.alive && !isShouting(o, s.t) && o.id !== u.id && (sh.confused || o.team !== u.team) && rectsTouch(shotBox, hitBody(o, facesRight(o, s), s)));
      if (victim) { strike(s, u, victim, sh.skill, rng, events, false, { shot: sh.id, at: { x: sh.x, y: sh.y } }); return false; }
      if (sh.x + sh.half[0] < 0 || sh.x - sh.half[0] > ARENA.w || sh.y + sh.half[1] < 0 || sh.y - sh.half[1] > ARENA.h + FEET) {
        events.push({ type: 'shotEnd', id: sh.id, x: sh.x, y: sh.y });
        return false;
      }
    }
    return true;
  });
}
/** 맞힘 하나: 원본 피해 계산과 맞은 쪽 반응·상태이상·쓰러짐. deferHits면 화면이 명중을 보여 줄 때 적용한다 */
function strike(s: BattleState, u: Unit, near: Unit, skill: BattleSkill | null, rng: Rng, events: BattleEvent[], deferHits: boolean, extra: Partial<BattleHit> = {}) {
  const special = !!skill;
  // 원본 피해 계산: 공격 곡선 값(공격업이면 한 칸 위), 방어 또는 속성 내성(방어업·내성업이면 한 칸 위), 기술 위력
  const { resistKey, attack, guard, block } = strikeNumbers(s, u, near, skill);
  const hit = originalDamage(attack, guard, attackPower(skill ? skill.record : basicRecordOf(u.speciesId)), rng, {
    attackerTerrain: terrainOf(u.speciesId, s.field ?? 0), targetTerrain: terrainOf(near.speciesId, s.field ?? 0), targetTerrainPermille: terrainTakenPermille(near.speciesId, s.field ?? 0, near.resist), critUp: buffMultiplier(u, 'int', s.t) > 1, critLevel: critLevelOf(near.speciesId),
  });
  // 형규가 정한 성격 효과는 원본 피해 위에 그대로 곱한다: 열혈 ×1.2, 제멋대로 ×1.1. 속성 상성(웹판)도 여기서 곱한다
  const dmg = hit.damage * attrMultiplier(u.attr, near.attr) * (u.personality === '열혈' ? 1.2 : 1) * (u.personality === '제멋대로' ? 1.1 : 1);
  const damage = Math.max(0, Math.round(dmg));
  const reaction = hitReaction(skill ? skill.record : basicRecordOf(u.speciesId), damage, near.hp - damage <= 0);
  const event: BattleHit = { type: 'hit', from: u.id, to: near.id, damage, special,
    ...(reaction ? { reaction } : {}), ...(hit.critical ? { critical: true } : {}), ...(skill ? { skill } : {}), ...(deferHits ? { deferred: true } : {}), ...extra };
  events.push(event);
  const apply = (events: BattleEvent[]) => {
    near.hp = Math.max(0, near.hp - damage);
    near.wasHit = true;
    // 맞은 쪽 반응(배우 상태 15): 공격한 쪽 반대 방향으로 밀리고 반응이 끝날 때까지 행동하지 않는다
    const away = Math.hypot(near.x - u.x, near.y - u.y) || 1;
    const rs = reactionSpecies(near.speciesId);
    near.react = { plan: reactionPlan(event.reaction ?? 0, 6, rs.burn, rs.spinHeight), i: 0, dx: (near.x - u.x) / away, dy: (near.y - u.y) / away };
    near.intent = undefined;
    // 분노 게이지: 일반 공격에 맞으면 +1, 필살기 +10 (0x21184F0)
    near.rage = (near.rage ?? 0) + (special ? 10 : 1);
    const atkIndex = curveIndexOf(attack, 2);
    const guardIndex = resistKey ? resistIndexOf(block) : curveIndexOf(block, 3);
    if (damage <= 0) {
      // 막히면(피해 0 이하) 공격한 쪽이 공포 (blockedFear, 원본 0x211851C)
      if (blockedFear(attack, block) && !u.status) inflictStatus(u, 2, s.t, events);
    } else if (!hit.critical && near.hp > 0) {
      // 필살기의 상태이상 (0x2118AA8): 크리티컬이 아니고 대상이 살아 있을 때, 103분의 표 확률
      const effect = attackEffect(skill?.record);
      const block = EFFECT_BLOCK[effect];
      const blockIndex = block === undefined || block === null ? null : block === 'guard' ? guardIndex : resistIndexOf(near.resist[block]);
      if (roll103(rng) < statusChance(effect, atkIndex, blockIndex)) inflictStatus(near, EFFECT_STATUS[effect], s.t, events);
    }
    if (near.hp <= 0) {
      near.alive = false;
      near.koBy = u.id;
      near.status = undefined;
      events.push({ type: 'ko', id: near.id });
      // 같은 편이 쓰러지면 남은 편의 분노 게이지 +20 (0x2115E6C)
      for (const a of s.units) if (a.alive && a.team === near.team) a.rage = (a.rage ?? 0) + 20;
      reviveSupport(s,near,events,rng);
    }
  };
  if (deferHits) deferredHits.set(event, { state: s, apply });
  else apply(events);
}

function finishBattleStep(s: BattleState) {
  const alive = [0, 1].map((t) => s.units.some((u) => u.alive && u.team === t));
  if (!alive[0] || !alive[1]) {
    s.over = true;
    s.winner = judgeWinner(s);
    s.reason = 'ko';
  } else if (s.t >= TIME_LIMIT) {
    s.over = true;
    s.winner = judgeWinner(s);
    s.reason = 'timeout';
  }
}

/**
 * 승패 판정 (원본 overlay19 0x021115FC, 쓰러짐·시간 종료 공통): HP가 남은 디지몬 수가 많은 편이 이기고(0x02115F7C),
 * 같으면 편마다 (HP ÷ 최대 HP)를 더한 값이 큰 편이 이긴다. 그것도 같으면 무승부(결과 5, 이긴 것으로 치지 않음).
 */
export function judgeWinner(s: Pick<BattleState, 'units'>): 0 | 1 | null {
  const standing = (t: number) => s.units.filter((u) => u.team === t && u.hp > 0).length;
  const ratio = (t: number) => s.units.filter((u) => u.team === t).reduce((a, u) => a + Math.max(0, u.hp) / u.maxHp, 0);
  const [n0, n1] = [standing(0), standing(1)];
  if (n0 !== n1) return n0 > n1 ? 0 : 1;
  const [r0, r1] = [ratio(0), ratio(1)];
  return r0 === r1 ? null : r0 > r1 ? 0 : 1;
}

export function runBattle(mine: Entrant[], foes: Entrant[], rng: Rng): BattleState {
  const s = createBattle(mine, foes, 0, rng);
  while (!s.over) stepBattle(s, rng);
  return s;
}

/** 배틀 종류별로 이겼을 때 오르는 유대 (원본 overlay19 0x02111D4C: 모드 +0xC98 0 챔피언십 — +0xCA0 0 예선 +3·1 본선 +10, 1 타이틀 +3, 2 도전장 +1, 그 밖(프리·통신) 0) */
export const BATTLE_BOND = { prelim: 3, final: 10, title: 3, rival: 1, free: 0 } as const;
export type BattleKind = keyof typeof BATTLE_BOND;
/** 본선처럼 경기가 이어질 때, 이긴 뒤 다음 경기 전에 최대 HP의 이만큼 회복 (원본 0x02111C50: +0xCA4 < +0xCA8이고 승리면 HP·TP += 최대÷10×3) */
export const NEXT_ROUND_HEAL = 0.3;

/**
 * 배틀 결과를 디지몬에게 반영 (원본 overlay19 0x02111BC8~0x02111DF4, 내 편 디지몬마다):
 * 배틀 수 +1, 이기면 승수 +1·유대 +종류별, 졌으면 부상 위험도 +10, HP가 0 이하(쓰러짐)면 1로 두고 부상 위험도 +10, 프로틴(+0x44·+0x46) 0.
 * 부상 자체는 다음 훈련을 마칠 때 위험도로 굴린다(care.ts INJURY). 원본은 배틀로 피로·포만감을 바꾸지 않는다
 * (예전 웹판 임시 '피로 +20·포만감 −10'과 '쓰러지면 25%·대담 35%·프로틴 과식·겨울 2배 부상'은 없앰).
 * endHp: 배틀이 끝났을 때 남은 HP(그대로 현재 HP로 남는다). nextRound: 이기고 다음 경기가 이어지면 최대 HP 30% 회복
 */
export function applyBattleResult(d: Digimon, won: boolean, ko: boolean, _rng: Rng, _winter = false, endHp?: number,
  opts: { kind?: BattleKind; nextRound?: boolean; /** 배틀에 나갈 때 쓴 우승 보너스 % */ tamerPercent?: number } = {}): Digimon {
  const injuryRisk = Math.min(100, (d.injuryRisk ?? 0) + (ko ? 10 : 0) + (won ? 0 : 10));
  const bond = won && opts.kind ? Math.min(100, (d.bond ?? 0) + BATTLE_BOND[opts.kind]) : d.bond;
  // endHp는 보너스를 더한 배틀 HP라 훈련 HP 비율로 되돌린다
  const battleMax = Math.max(1, effectiveStats(d, opts.tamerPercent).hp);
  let hp = endHp === undefined ? undefined : Math.max(1, Math.min(d.stats.hp, Math.round(endHp * d.stats.hp / battleMax)));
  if (hp !== undefined && won && opts.nextRound) hp = Math.min(d.stats.hp, hp + Math.trunc(d.stats.hp / 10) * 3);
  return {
    ...d,
    protein: 0,
    proteinRage: undefined,
    battles: d.battles + 1,
    wins: d.wins + (won ? 1 : 0),
    injuryRisk,
    ...(bond === undefined ? {} : { bond }),
    ...(hp === undefined ? {} : { hpNow: hp }),
  };
}
