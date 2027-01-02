// 튜토리얼 매치와 튜토리얼 사냥 (원작을 직접 실행해 처음부터 끝까지 확인 2027-01-02, 형규 지정).
// 원작은 튜토리얼을 진짜 기록과 따로 돌리고, 끝나면 시작하기 전 아침으로 돌아간다. 웹판도 아무것도 남기지 않는다.
import { npcTeam, npcTeamFoes, type Entrant } from './battle';
import { BATTLE_MAPS } from './battle-maps';
import { freshSave, newDigimon } from './care';
import { dateOf } from './data';
import type { Digimon, Personality, SaveData, Stats } from './types';
import type { Rng } from './rng';

/** 상대 팀 '튜터리얼즈' (원본 타이틀 표 61번 +8) */
export const TUTORIAL_TEAM = 61;
/** 경기장: 원작 화면의 '배틀 스타디움' */
export const TUTORIAL_MAP_ID = 9;
export const tutorialMap = () => BATTLE_MAPS[TUTORIAL_MAP_ID];

/** 원작이 빌려 주는 세 마리 (선수 선택 화면의 수치 그대로. 작전은 모두 일반 공격) */
const LOANS: { species: string; nick: string; personality: Personality; stats: Stats }[] = [
  { species: '워그레이몬', nick: '워그레이야', personality: '솔직', stats: { hp: 4380, tp: 183, atk: 220, def: 218, int: 182, spd: 180 } },
  { species: '메탈가루몬', nick: '메탈가루야', personality: '열혈', stats: { hp: 4110, tp: 199, atk: 223, def: 206, int: 201, spd: 200 } },
  { species: '헤라크레스캅테리몬', nick: '헤라크레스', personality: '열혈', stats: { hp: 5130, tp: 180, atk: 222, def: 236, int: 185, spd: 185 } },
];
/** 번호는 저장에 없는 음수라 사육장 디지몬과 섞이지 않는다 */
export function tutorialLoans(rng: Rng = Math.random): Digimon[] {
  return LOANS.map((l, i) => ({ ...newDigimon(-1 - i, l.species, rng), nick: l.nick, personality: l.personality, stats: { ...l.stats }, hp: l.stats.hp, tactic: '일반' }));
}
export const tutorialFoes = (rng: Rng = Math.random): Entrant[] => npcTeamFoes(TUTORIAL_TEAM, rng) ?? [];
export const tutorialFoeTeam = () => npcTeam(TUTORIAL_TEAM);

/** 튜토리얼 사냥터 (원본 사냥터 표 17번째 줄, 지도 00). 사냥터 목록에는 나오지 않는다 */
export const TUTORIAL_FIELD = { id: '튜토리얼', fee: 0, minRank: 1 } as const;
/** 지도 위 자리 (원작 화면을 지도 그림과 맞춰 잰 값) */
export const TUTORIAL_SPOTS = {
  start: { x: 700, y: 800 }, baby: { x: 400, y: 398 }, koromon: { x: 641, y: 600 }, cave: { x: 641, y: 500 }, back: { x: 641, y: 528 }, meat: { x: 648, y: 594 },
} as const;
export const TUTORIAL_HUNT = { baby: '푸니몬', koromon: '코로몬', shot: 'stun1', bait: 'bait1' } as const;
/** 연습하는 동안만 쓰는 저장: 낮 10시, 처음 로프, 샷과 고기만. 나머지(디지몬·돈)는 그대로 보인다 */
export function tutorialHuntSave(save: SaveData): SaveData {
  const { hour, minute } = dateOf(save.clock);
  return { ...save, clock: save.clock - hour * 60 - minute + 10 * 60, rope: 'digi1',
    gear: { [TUTORIAL_HUNT.shot]: 30, [TUTORIAL_HUNT.bait]: 10 }, huntItems: [TUTORIAL_HUNT.shot, TUTORIAL_HUNT.bait] };
}

/** 튜토리얼 육성에서 만들어 보이는 상태 (웹판 값): 배고픔 그림이 뜨는 포만감, 훈련 뒤 줄여 둘 HP */
export const TUTORIAL_RAISING = { hungry: 25, tired: 40 } as const;
/** 튜토리얼 육성에서 빌려 주는 디지에그의 번호. 음수라 진짜 디지몬과 섞이지 않는다 */
export const TUTORIAL_EGG_UID = -100;
/**
 * 튜토리얼 육성 동안만 쓰는 저장: 처음 시작할 때와 같은 사육장에 깜몬이 태어날 디지에그 하나 (원작 튜토리얼도 진짜 기록과 따로 알 하나로 한다).
 * 이름만 지금 테이머 것을 쓰고, 끝나면 통째로 버린다
 */
export function tutorialRaisingSave(save: SaveData, rng: Rng = Math.random): SaveData {
  const base = freshSave(0, rng);
  return { ...base, clock: base.clock + 3 * 60, tamerName: save.tamerName, teamName: save.teamName, pendingMails: [],
    digimon: [{ ...base.digimon[0], uid: TUTORIAL_EGG_UID, personality: '솔직' }] };
}
