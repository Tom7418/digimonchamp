import { DAYS_PER_SEASON, dateOf, getSpecies, originalSpecies } from './data';
import titlesRaw from '../data/titles.txt?raw';
import { registryBonus } from './registry';
import champRaw from '../data/championship.txt?raw';
import type { Digimon, SaveData, Stage } from './types';

export interface Match {
  id: string;
  name: string;
  /** 타이틀 표 +0x1C + 1. 원작 목록 칸의 별 수(arm9 0x02088E0C)로만 쓰이고 참가 조건이 아니다 — 참가 조건은 titleOpenRank(등급) */
  minRank: number;
  season: number;
  day: number;
  format: 1 | 3;
  stage: Stage;
  scale: number;
  prize: number;
  /** 챔피언십 연속전의 라운드 번호 (0부터) */
  round?: number;
  needEggs?: number;
  /** 상대 인원 (없으면 format과 같다). 원작에는 3 VS 1, 1 VS 3 같은 경기가 있다 */
  foes?: number;
  /** 등급 0~4 (4는 빅7) */
  grade?: number;
  /** 참가 디지몬 세대 제한 */
  limitStage?: Stage;
  /** 참가 종족 한정 (이 중 하나) */
  limitFamilies?: string[];
  /** 참가 속성 한정 */
  limitAttr?: string;
  /** 참가 성격 한정 */
  limitPersonality?: string;
  /** 참가 타입 한정 (원본 디지몬 표의 타입 번호: 4 인형, 5 식물, 6 콩알, 8 곤충, 9 고대) */
  limitKind?: number;
  /** 한정 내용 표시 (원작 설명 글의 낱말) */
  limitNote?: string;
  /** 체중(G) 이상 한정 (원본 조건 표 +20의 둘째 바이트, 디지몬 +0x10과 비교). 개체 +0x10 = 종 표 +34(arm9 0x02061638) = 사육 용량 G(+33)와 같은 값 (2026-12-25 확인) */
  minWeight?: number;
  /** 시대 한정 (원본 조건 표 +36): 1 초기에 발견된 디지몬, 2 펜듀럼 시절. 종의 시대가 같거나 3(둘 다)이면 통과 */
  limitEra?: 1 | 2;
  /** 참가비 (원본 타이틀 표 +36). 소지금이 모자라면 출전할 수 없고, 출전할 때 낸다 */
  fee?: number;
}

/**
 * 타이틀 매치 61개. 이름·계절·날짜·필요 랭크·등급·상금·인원·참가 제한은 원본 실행 코드의 표와 설명 글에서 읽었다
 * (src/data/titles.txt, tools/extract_titles.py. 계절·날짜는 원작 편지와 대조해 확인, 랭크·등급·상금의 뜻은 추정).
 * 상대: 61개 모두 원본 홀더 팀(타이틀 표 +8 → 팀 표 0x020EC0B4 → NPC 표, battle.ts titleHolderFoes)으로 싸운다.
 *   아래 stage·scale은 홀더 팀이 없을 때만 쓰는 예비 값(웹판)이며 지금 타이틀에서는 쓰이지 않는다(2026-12-24 확인).
 * 랭크가 오르는 규칙은 원본 랭크 표(아래 RANK_UP — 원본은 배틀이 끝날 때 한 단계씩, 웹판은 조건만큼 한 번에). 상금은 원본 값 그대로다.
 * 참가 조건(인원·세대·종족·속성·성격·타입·디지에그화)은 원본 조건 표 값으로 검사한다 (entryProblems).
 *   조건 표 +36은 시대 한정(1 초기·2 펜듀럼, arm9 0x02091A2C)이다.
 * 참가비는 타이틀 표 +36 값이다 (overlay9_10 0x2115DE8 소지금 비교, 0x2115A08 차감).
 */
export const PRIZE_SCALE = 1;
const STAGE_NAME: Record<number, string> = { 2: '유년기', 3: '성장기', 4: '성숙기', 5: '완전체', 6: '궁극체' };
const HOLDER_STAGE: Record<string, Stage> = { 유년기: 2, 성장기: 3, 성숙기: 4, 완전체: 5, 궁극체: 6 };
const STAGE_BY_RANK: Stage[] = [3, 3, 3, 3, 4, 4, 5, 5, 6];
const SCALE_BY_GRADE = [0.8, 0.9, 1.0, 1.1, 1.3];
export const TITLES: Match[] = titlesRaw
  .split(/\r?\n/)
  .filter((l) => l.trim() && !l.startsWith('#'))
  .map((l) => {
    const [no, name, season, day, rank, grade, prize, fee, mine, foes, limit, eggs, holder, other, families, attr, person, kind, flag, weight] = l.split('|');
    const m: Match = {
      id: `m${no}`,
      name,
      minRank: Number(rank),
      season: Number(season),
      day: Number(day),
      format: Number(mine) === 1 ? 1 : 3,
      foes: Number(foes),
      stage: HOLDER_STAGE[holder] ?? STAGE_BY_RANK[Number(rank)],
      scale: SCALE_BY_GRADE[Number(grade)],
      prize: Math.round(Number(prize) * PRIZE_SCALE),
      grade: Number(grade),
      fee: Number(fee) || 0,
    };
    if (limit) m.limitStage = HOLDER_STAGE[limit];
    if (eggs) m.needEggs = Number(eggs);
    if (other) m.limitNote = `${other} 한정`;
    if (families) m.limitFamilies = families.split(',');
    if (attr) m.limitAttr = attr;
    // 성격 번호 7만 쓰인다. 설명 글에서 겁쟁이로 확인
    if (person) m.limitPersonality = other || '겁쟁이';
    if (kind) m.limitKind = Number(kind);
    if (weight) m.minWeight = Number(weight);
    if (flag === '1' || flag === '2') m.limitEra = Number(flag) as 1 | 2;
    return m;
  })
  .sort((a, b) => a.minRank - b.minRank || a.season - b.season || a.day - b.day);
/**
 * 이 랭크부터 타이틀이 열린다 (원본 확인 2026-12-25, 형규 지정). 원작은 오늘 타이틀 목록(arm9 0x02088698)·달력(0x0208871C)에서
 * 타이틀 표 +0x10(등급) ≤ 테이머 +0xAE8 ÷ 2만 보인다. +0xAE8은 랭크 번호(새 게임 0 = 그린, arm9 0x02066E44, 결과 화면 overlay9_8 0x21119FC에서
 * 랭크 표 0x020E2138로 올림)라 웹판 랭크 = +0xAE8 + 1. 그래서 등급 g는 2g + 1(그린·레드·브론즈·골드·챔프)부터 열린다. 등급 4는 챔프(챔피언십 우승)부터
 */
export const titleOpenRank = (t: Pick<Match, 'grade'>) => 2 * (t.grade ?? 0) + 1;
const ERA_NAME = { 1: '초기 디지몬 한정', 2: '펜듀럼 디지몬 한정' } as const;
/** 소지금 상한. 원본은 9,999,999(결과 화면 overlay9_8 0x2112058)지만 웹판은 999,999,999 (형규 지정) */
export const MONEY_MAX = 999_999_999;
export const addBits = (save: SaveData, n: number): SaveData => ({ ...save, bits: Math.min(MONEY_MAX, save.bits + n) });
/** 타이틀 참가비를 낸다. 모자라면 ok=false (원본 문구: 소지금이 부족합니다) */
export function payEntryFee(save: SaveData, m: Match): { ok: boolean; save: SaveData } {
  const fee = m.fee ?? 0;
  if (save.bits < fee) return { ok: false, save };
  return { ok: true, save: { ...save, bits: save.bits - fee } };
}
/** 출전 팀이 타이틀의 참가 조건을 채우지 못한 이유들 (비어 있으면 출전 가능) */
export function entryProblems(m: Match, team: Digimon[]): string[] {
  const out: string[] = [];
  const all = (ok: (d: Digimon) => boolean) => team.every(ok);
  const sp = (d: Digimon) => getSpecies(d.speciesId);
  if (m.limitStage && !all((d) => sp(d).stage === m.limitStage)) out.push(`${STAGE_NAME[m.limitStage]} 한정`);
  if (m.limitFamilies && !all((d) => m.limitFamilies!.includes(sp(d).family))) out.push(`${m.limitFamilies.join('·')} 종족 한정`);
  if (m.limitAttr && !all((d) => sp(d).attr === m.limitAttr)) out.push(`${m.limitAttr} 속성 한정`);
  if (m.limitPersonality && !all((d) => d.personality === m.limitPersonality)) out.push(`성격 ${m.limitPersonality} 한정`);
  if (m.limitKind && !all((d) => originalSpecies(d.speciesId)?.kind === m.limitKind)) out.push(m.limitNote ?? '타입 한정');
  if (m.limitEra && !all((d) => [m.limitEra, 3].includes(originalSpecies(d.speciesId)?.era ?? 0))) out.push(ERA_NAME[m.limitEra]);
  if (m.needEggs && !all((d) => d.eggs >= m.needEggs!)) out.push(`디지에그화 ${m.needEggs}회 이상`);
  if (m.minWeight && !all((d) => sp(d).cap >= m.minWeight!)) out.push(`체중 ${m.minWeight}G 이상`);
  return out;
}
/** 참가 조건 한 줄 요약 (표시용) */
export function entryLimits(m: Match): string {
  return [
    m.limitStage ? `${STAGE_NAME[m.limitStage]} 한정` : '',
    m.limitFamilies ? `${m.limitFamilies.join('·')} 종족 한정` : '',
    m.limitAttr ? `${m.limitAttr} 속성 한정` : '',
    m.limitPersonality ? `성격 ${m.limitPersonality} 한정` : '',
    m.limitKind ? (m.limitNote ?? '') : '',
    m.limitEra ? ERA_NAME[m.limitEra] : '',
    m.needEggs ? `디지에그화 ${m.needEggs}회 이상` : '',
    m.minWeight ? `체중 ${m.minWeight}G 이상` : '',
  ].filter(Boolean).join(' · ');
}

/** 옛 웹판 임시 타이틀 ID의 호환 대응표(웹판 이전 정책, 원작 규칙 아님).
 * 표 정렬이 바뀌어도 이전 결과가 달라지지 않도록 ID를 고정한다.
 * 보유 기록만 옮기며 랭크 보존용 승리 기록이나 보정값을 추가하지 않는다.
 */
export const OLD_TITLE_IDS: Readonly<Record<string, string>> = Object.freeze({
  t1:'m8', t2:'m4', t3:'m55', t4:'m25', t5:'m30', t6:'m38', t7:'m0', t8:'m3', t9:'m52',
});
/** 혼합된 옛/새 기록도 중복 없이 이전한다. 랭크·용량·진화 제한은 이후 현재 규칙으로 계산한다. */
export function migrateTitleIds(ids: readonly string[]): string[] {
  return [...new Set(ids.map(id=>Object.hasOwn(OLD_TITLE_IDS,id)?OLD_TITLE_IDS[id]:id))];
}

/** 랭크 이름 10단계 (원작 글 txt_list #1798~1807: 그린·블루·레드·화이트·브론즈·실버·골드·플래티넘·챔프·마스터) */
export const RANK_NAMES = ['', '그린', '블루', '레드', '화이트', '브론즈', '실버', '골드', '플래티넘', '챔프', '마스터'];
export function rankName(rank: number): string {
  return `${RANK_NAMES[rank]} 테이머`;
}
/**
 * 랭크 업 조건 (원본 overlay9_8 0x211084C~0x21109F0, 랭크 표 arm9 0x020E2138 +0 필요 수·+4 등급).
 * 타이틀 표 +0x10 등급(0~4)별로 딴 타이틀 수를 세어, 지금 랭크 줄의 등급에서 필요 수 이상이면 한 단계 오른다.
 *  그린→블루 등급0 2개 · 블루→레드 등급0 4개 · 레드→화이트 등급1 3개 · 화이트→브론즈 등급1 6개
 *  브론즈→실버 등급2 3개 · 실버→골드 등급2 7개 · 골드→플래티넘 등급3 3개
 *  챔프 = 챔피언십 우승(랭크가 낮아도 바로 챔프), 마스터 = 챔프에서 타이틀 61개 전부.
 * 원본은 배틀이 끝날 때 한 단계씩 오르지만 웹판은 조건을 채운 만큼 한 번에 계산한다.
 */
export const RANK_UP: readonly [grade: number, need: number][] = [[0, 2], [0, 4], [1, 3], [1, 6], [2, 3], [2, 7], [3, 3]];

/** 랭크 표 (원본 arm9 0x020E213C, 랭크마다 36바이트, 그린~마스터 10줄). 영상의 레드 96G·16칸과 일치.
 *  +8 최대 사육 용량(G, 0x20E2144를 overlay18·19가 읽음) · +12 케이지 공간(0x20E2148, 케이지 편집 overlay15)
 *  +16 케이지 레벨 한도 · +24 진화 가능 세대(0x20E2154, 진화 판정 overlay18 0x2116484 — maxStageForRank와 같음) */
// 웹판 값 (형규 지정). 원본 표는 용량 64·74·96·112·160·168·180·192·200·200G, 공간 14·14·16·16·18·18·20·20·20·20칸
// 2027-01-02 레드부터 올림(형규 지정 'B안'): 골드에서 궁극체(평균 24G)가 열리는데 예전 값 172 → 192G로는 채울 수 있는 마릿수가
// 8.5 → 7.6으로 줄었다. 디지몬 크기를 원작 값(종마다 12~32G)으로 바꾼 뒤(0.49.0) 랭크 용량을 다시 맞추지 않은 탓. 예전 값: 96·128·160·172·192·216·240·300
export const CAPACITY_BY_RANK = [0, 64, 74, 104, 136, 180, 202, 256, 282, 308, 360];
export const CAGE_SPACE_BY_RANK = [0, 14, 16, 18, 20, 22, 24, 26, 28, 28, 28];
/** 프리 티켓 (원본 테이머 +0xEE0, 사냥 출발 ov12 0x2112F30: 켜져 있으면 입장료를 내지 않는다).
 *  켜는 코드(2026-12-25 확인): 결과 화면 overlay9_8 0x2110900~0x2110958 — 타이틀을 이긴 뒤 랭크 번호가 8(챔프)이고 61개를 모두 땄으면
 *  랭크를 9(마스터)로 올리고 +0xEE0 = 1. 그래서 챔프 + 타이틀 전부 = 마스터 = 프리 티켓 (안내 메일 0x5A) */
export const hasFreeTicket = (save: Pick<SaveData, 'titles' | 'champion'>) => !!save.champion && TITLES.length > 0 && TITLES.every((t) => save.titles.includes(t.id));
/** 사육 용량 = 랭크 용량 + 디지몬 등록 보상(registry.ts) */
export const capacityOf = (save: Pick<SaveData, 'titles' | 'champion'> & Partial<Pick<SaveData, 'registry'>>) => (CAPACITY_BY_RANK[tamerRank(save)] ?? CAPACITY_BY_RANK[10]) + registryBonus(save).capacity;
export const cageSpaceOf = (save: Pick<SaveData, 'titles' | 'champion'>) => CAGE_SPACE_BY_RANK[tamerRank(save)] ?? 28;

// ---------- 챔피언십 (원본, 2026-12-02) ----------
// 원본: 가을 5일(overlay9_10 0x21154C4: 계절 2·날 4)에만 열린다. 4년 주기 칸(전역 +8, 해가 바뀔 때 +1 % 4, arm9 0x0205F7D0)이
// 3인 해는 본선, 그 밖의 해는 예선(0x21157E0). 예선은 3 VS 3 ×3 연속, 본선은 3 VS 3 ×5 연속이고 다 이기면 상금(txt #795·#796).
// 참가권(테이머 +0x4CC): 브론즈 테이머가 되면 1(예선, overlay9_8 0x21108EC), 예선 우승 2(본선, 0x2110998), 본선 우승 3(0x21109C4).
// 예선은 참가권 1 이상, 본선은 2 이상(0x2115544). 진다고 참가권이 줄지 않는다. 같은 날 다시 출전을 막는 코드는 없다.
// 새 게임의 주기 칸은 0: 이 칸에 쓰는 곳은 해가 바뀔 때 +1 % 4(arm9 0x0205F7E4)뿐이고 전역 구조체는 0으로 만들어진다(2026-12-24 재확인)
// → 1년차 0·2년차 1·3년차 2·4년차 3(본선). 그래서 4·8·12년차가 본선 해. 연속전은 한 경기씩 '배틀에서 이어서 출전'으로 잇는다.
export const CHAMP_SEASON = 2;
export const CHAMP_DAY = 5;
/** 예선 참가권을 주는 랭크: 브론즈 테이머 (원본 랭크 4 = 웹판 5) */
export const PRELIM_MIN_RANK = 5;
/** 챔피언십 상금 (원본 arm9 0x020A914C 예선 50,000 · 0x020A913C 본선 300,000). 연속전을 모두 이겼을 때 한 번에 준다(overlay9_8 0x2110668) */
export const PRELIM_PRIZE = 50000;
export const CHAMP_PRIZE = 300000;
/** 라운드마다 고를 수 있는 원본 팀 번호 (src/data/championship.txt) */
export const CHAMP_TEAMS: Record<'prelim' | 'final', number[][]> = { prelim: [], final: [] };
for (const line of champRaw.split(/\r?\n/)) {
  const f = line.split('|');
  if (f[0] === 'round') CHAMP_TEAMS[f[1] as 'prelim' | 'final'][+f[2]] = f[3].split(',').map(Number);
}
/** 본선이 열리는 해 (웹판 연차 1부터: 4·8·12…) */
export const isFinalYear = (year: number) => year % 4 === 0;
const champMatch = (id: 'prelim' | 'final', round: number, name: string, prize: number): Match =>
  ({ id, name, round, minRank: 1, season: CHAMP_SEASON, day: CHAMP_DAY, format: 3, stage: id === 'final' ? 5 : 4, scale: 1, prize });
export const PRELIM_ROUNDS: Match[] = CHAMP_TEAMS.prelim.map((_, r, all) =>
  champMatch('prelim', r, r === all.length - 1 ? '챔피언십 예선 결승' : `챔피언십 예선 ${r + 1}회전`, r === all.length - 1 ? PRELIM_PRIZE : 0));
export const FINAL_ROUNDS: Match[] = CHAMP_TEAMS.final.map((_, r, all) =>
  champMatch('final', r, r === all.length - 1 ? '챔피언십 결승' : r === all.length - 2 ? '챔피언십 본선 준결승' : `챔피언십 본선 ${r + 1}회전`, r === all.length - 1 ? CHAMP_PRIZE : 0));
export const PRELIM = PRELIM_ROUNDS[0];
/** 이전 코드·테스트 호환용: 결승전 */
export const FINAL = FINAL_ROUNDS[FINAL_ROUNDS.length - 1];
/** 본선 참가권(예선 우승 또는 우승 경험)이 있는가 */
export const hasFinalTicket = (save: Pick<SaveData, 'qualifiedYear' | 'champion'>) => save.champion || save.qualifiedYear !== null;
/** 오늘 이어서 치를 라운드 번호 (다른 해의 기록이면 0) */
export const champRound = (save: Pick<SaveData, 'finalRound' | 'champYear' | 'clock'>) => (save.champYear === dateOf(save.clock).year ? save.finalRound ?? 0 : 0);
/** 오늘 열리는 챔피언십 경기 (참가권이 없으면 null) */
export function championshipToday(save: SaveData): Match | null {
  const d = dateOf(save.clock);
  if (d.season !== CHAMP_SEASON || d.day !== CHAMP_DAY) return null;
  if (isFinalYear(d.year)) return hasFinalTicket(save) ? FINAL_ROUNDS[champRound(save)] ?? null : null;
  return tamerRank(save) >= PRELIM_MIN_RANK || hasFinalTicket(save) ? PRELIM_ROUNDS[champRound(save)] ?? null : null;
}

/**
 * 하루 시작 달력에 보이는 '챔피언십 예선까지 / 본선까지' 남은 날 (원본 overlay9_1 0x210EEB4~0x210F008, 0.77.3).
 * 원본: 참가권(+0x4CC)이 0이면 안 보이고, 1이면 예선(32일로 나눈 나머지), 2 이상이면 본선. 기준은 가을 5일.
 * 웹판 차이: 원본은 예선 참가권만 있으면 본선 해에도 가을 5일을 예선처럼 세지만, 그날은 예선이 없으므로 다음 해 예선까지로 센다.
 * clock을 주면 그 시각 기준(하루가 끝날 때는 다음 날 아침). 당일은 0.
 */
export function championshipCountdown(save: SaveData, clock = save.clock): { kind: 'prelim' | 'final'; days: number } | null {
  const ticket = hasFinalTicket(save);
  if (!ticket && tamerRank(save) < PRELIM_MIN_RANK) return null;
  const d = dateOf(clock), yearDays = DAYS_PER_SEASON * 4;
  let days = (CHAMP_SEASON - d.season) * DAYS_PER_SEASON + CHAMP_DAY - d.day, year = d.year;
  const open = (y: number) => isFinalYear(y) === ticket;
  while (days < 0 || !open(year)) { days += yearDays; year += 1; }
  return { kind: ticket ? 'final' : 'prelim', days };
}

export function tamerRank(save: Pick<SaveData, 'titles' | 'champion'>): number {
  const won = TITLES.filter((t) => save.titles.includes(t.id));
  if (save.champion) return won.length === TITLES.length ? 10 : 9;
  const byGrade = [0, 0, 0, 0, 0];
  for (const t of won) byGrade[t.grade ?? 0] += 1;
  let rank = 1;
  while (rank < 8 && byGrade[RANK_UP[rank - 1][0]] >= RANK_UP[rank - 1][1]) rank += 1;
  return rank;
}

/**
 * 타이틀 메달 획득 화면의 '테이머 랭크' 칸 (원본 result_sub_titleget.nxr: 메달 칸 최대 7개 = RANK_UP 필요 수 최대 7).
 * 지금 랭크에서 다음 랭크로 오르는 데 필요한 등급의 타이틀 수만큼 칸을 놓고, 이미 딴 그 등급 타이틀 수만큼 채운다.
 * counts = 이번에 처음 딴 타이틀이 그 칸을 하나 채우는지. 랭크 8 이상(챔피언십으로만 오름)은 칸이 없다.
 */
export function medalSlots(titlesBefore: readonly string[], matchId: string, champion = false) {
  const titlesAfter = titlesBefore.includes(matchId) ? [...titlesBefore] : [...titlesBefore, matchId];
  const rankBefore = tamerRank({ titles: [...titlesBefore], champion });
  const rankAfter = tamerRank({ titles: titlesAfter, champion });
  const step = champion ? undefined : RANK_UP[rankBefore - 1];
  if (!step) return { rankBefore, rankAfter, grade: -1, need: 0, filled: 0, owned: [] as string[], counts: false };
  const [grade, need] = step;
  // 이미 채운 칸에는 그 칸을 채운 타이틀의 메달을 딴 순서대로 놓는다 (같은 메달을 두 번 그리지 않게)
  const owned = titlesBefore.filter((id, i) => titlesBefore.indexOf(id) === i && (TITLES.find((t) => t.id === id)?.grade ?? -1) === grade).slice(0, need);
  const filled = owned.length;
  const title = TITLES.find((t) => t.id === matchId);
  return { rankBefore, rankAfter, grade, need, filled, owned, counts: !!title && (title.grade ?? 0) === grade && !titlesBefore.includes(matchId) && filled < need };
}

/** 타이틀 매치 엔트리 시간 (원작 텍스트 txt_list #634: 7:00~15:00) */
export const ENTRY_OPEN_HOUR = 7;
export const ENTRY_CLOSE_HOUR = 15;

// 타이틀 매치는 딴 뒤에도, 같은 날에도 몇 번이든 다시 도전할 수 있다(형규 지정).
// 상금은 처음 땄을 때 주고, 딴 뒤의 반복 우승은 그날 TITLE_REPEAT_PRIZE_LIMIT번까지만 준다
// (웹판 임시, 형규 지정 2026-12-25 — 외부 피드백 '같은 타이틀을 하루에 계속 이겨 돈을 불림'. 원작은 제한 없음)
export const TITLE_REPEAT_PRIZE_LIMIT = 5;
const prizeDay = (save: SaveData) => { const d = dateOf(save.clock); return `${d.year}-${d.season}-${d.day}`; };
/** 이미 딴 타이틀이면 오늘 더 받을 수 있는 반복 상금 횟수, 아직 못 딴 타이틀(또는 챔피언십)이면 null(제한 없음) */
export function titleRepeatPrizesLeft(save: SaveData, id: string): number | null {
  if (id === 'prelim' || id === 'final' || !save.titles.includes(id)) return null;
  const log = save.titlePrizeLog;
  const used = log?.day === prizeDay(save) ? (log.counts[id] ?? 0) : 0;
  return Math.max(0, TITLE_REPEAT_PRIZE_LIMIT - used);
}
/** 오늘 도전할 수 있는 매치 */
export function todaysMatches(save: SaveData, { ignoreEntryHours = false } = {}): Match[] {
  const d = dateOf(save.clock);
  if (!ignoreEntryHours && (d.hour < ENTRY_OPEN_HOUR || d.hour >= ENTRY_CLOSE_HOUR)) {
    // 이미 시작한 챔피언십 연속전(2라운드부터)은 엔트리 마감 뒤에도 이어서 치른다 — 배틀 중에도 게임 시간이 흐르게 바꾸며(2026-12-04)
    // 15시 직전에 시작한 연속전이 중간에 끊기지 않게 한 웹판 규칙
    const champ = d.hour >= ENTRY_CLOSE_HOUR && champRound(save) > 0 ? championshipToday(save) : null;
    return champ ? [champ] : [];
  }
  const rank = tamerRank(save);
  const out = TITLES.filter((t) => t.season === d.season && t.day === d.day && rank >= titleOpenRank(t));
  const champ = championshipToday(save);
  if (champ) out.push(champ);
  return out;
}

/** 육성 화면 오른쪽 '타이틀' 칸에 늘어놓을 다가오는 경기 (오늘부터 가까운 순, 타이틀 n개 + 챔피언십 한 줄).
 *  날짜가 오늘이면 today, 이미 딴 타이틀은 won. 챔피언십은 checkable이 참가권이 있을 때만 참. */
export interface UpcomingMatch { id: string; name: string; season: number; day: number; year?: number; format: number; foes?: number; limits: string; won: boolean; today: boolean; checkable: boolean; note?: string }
export function upcomingMatches(save: SaveData, count = 6): UpcomingMatch[] {
  const rank = tamerRank(save);
  const today = dateOf(save.clock);
  const ahead = (t: Match) => ((t.season - today.season + 4) % 4) * 8 + (t.day - today.day) + (t.season === today.season && t.day < today.day ? 32 : 0);
  const out: UpcomingMatch[] = TITLES.filter((t) => rank >= titleOpenRank(t))
    .sort((a, b) => ahead(a) - ahead(b))
    .slice(0, count)
    .map((t) => ({ id: t.id, name: t.name, season: t.season, day: t.day, format: t.format, foes: t.foes, limits: entryLimits(t), won: save.titles.includes(t.id),
      today: t.season === today.season && t.day === today.day, checkable: true }));
  const year = today.year + (today.season > CHAMP_SEASON || (today.season === CHAMP_SEASON && today.day > CHAMP_DAY) ? 1 : 0);
  const final = isFinalYear(year);
  const ticket = hasFinalTicket(save);
  const base = { season: CHAMP_SEASON, day: CHAMP_DAY, year, format: 3, limits: '', won: false, today: today.season === CHAMP_SEASON && today.day === CHAMP_DAY && today.year === year };
  if (final) out.push({ ...base, id: 'final', name: '챔피언십 본선', checkable: ticket, note: ticket ? `3 VS 3 ×${FINAL_ROUNDS.length} 연속` : '예선 우승이 있어야 출전' });
  else if (rank < PRELIM_MIN_RANK && !ticket) out.push({ ...base, id: 'prelim', name: '챔피언십 예선', checkable: false, note: `${rankName(PRELIM_MIN_RANK)}부터 참가` });
  else out.push({ ...base, id: 'prelim', name: '챔피언십 예선', checkable: true, note: `3 VS 3 ×${PRELIM_ROUNDS.length} 연속${ticket ? ', 본선 참가권 있음' : ''}` });
  return out;
}

/**
 * 스케줄: 한 계절에 열리는 대회를 날짜 순으로 모두 보인다 (원작 스케줄 화면 txt_list #1810
 * '올해 열리는 대회의 스케줄입니다. 옆으로 이동하여 계절을 변경할 수 있습니다.', 형규 지정 2026-12-28).
 * 테이머 랭크가 모자란 대회도 목록에 두고 open=false와 필요한 랭크 이름(openRank)을 준다. 가을에는 챔피언십 예선/본선을 함께 넣는다.
 */
export interface ScheduleMatch extends UpcomingMatch { open: boolean; openRank?: string; past: boolean }
export function seasonSchedule(save: SaveData, season: number): ScheduleMatch[] {
  const rank = tamerRank(save);
  const today = dateOf(save.clock);
  const s = ((season % 4) + 4) % 4;
  const past = (day: number) => s === today.season && day < today.day;
  const out: ScheduleMatch[] = TITLES.filter((t) => t.season === s).map((t) => {
    const open = rank >= titleOpenRank(t), won = save.titles.includes(t.id);
    return { id: t.id, name: t.name, season: t.season, day: t.day, format: t.format, foes: t.foes, limits: entryLimits(t), won,
      today: s === today.season && t.day === today.day, past: past(t.day), open, ...(open ? {} : { openRank: rankName(titleOpenRank(t)) }), checkable: open && !won };
  });
  if (s === CHAMP_SEASON) {
    const final = isFinalYear(today.year), ticket = hasFinalTicket(save);
    const base = { season: CHAMP_SEASON, day: CHAMP_DAY, format: 3, limits: '', won: false, today: today.season === CHAMP_SEASON && today.day === CHAMP_DAY, past: past(CHAMP_DAY) };
    if (final) out.push({ ...base, id: 'final', name: '챔피언십 본선', open: ticket, checkable: ticket, note: ticket ? `3 VS 3 ×${FINAL_ROUNDS.length} 연속` : '예선 우승이 있어야 출전' });
    else { const open = rank >= PRELIM_MIN_RANK || ticket; out.push({ ...base, id: 'prelim', name: '챔피언십 예선', open, checkable: open, ...(open ? {} : { openRank: rankName(PRELIM_MIN_RANK) }), note: `3 VS 3 ×${PRELIM_ROUNDS.length} 연속` }); }
  }
  return out.sort((a, b) => a.day - b.day);
}

export function upcoming(save: SaveData): string[] {
  const rank = tamerRank(save);
  // 61개를 다 늘어놓지 않고, 오늘부터 가까운 순서로 6개만
  const today = dateOf(save.clock);
  const ahead = (t: Match) => ((t.season - today.season + 4) % 4) * 8 + (t.day - today.day) + (t.season === today.season && t.day < today.day ? 32 : 0);
  const lines = TITLES.filter((t) => rank >= titleOpenRank(t))
    .sort((a, b) => ahead(a) - ahead(b))
    .slice(0, 6)
    .map((t) => `${t.name}: ${['봄', '여름', '가을', '겨울'][t.season]} ${t.day}일 (${t.format} VS ${t.foes ?? t.format}${entryLimits(t) ? ` · ${entryLimits(t)}` : ''})`);
  const year = today.year + (today.season > CHAMP_SEASON || (today.season === CHAMP_SEASON && today.day > CHAMP_DAY) ? 1 : 0);
  const final = isFinalYear(year);
  if (final && hasFinalTicket(save)) lines.push(`챔피언십 본선: ${year}년차 가을 ${CHAMP_DAY}일 (3 VS 3 ×${FINAL_ROUNDS.length} 연속)`);
  else if (final) lines.push(`챔피언십 본선: ${year}년차 가을 ${CHAMP_DAY}일 (예선 우승이 있어야 출전)`);
  else if (rank < PRELIM_MIN_RANK && !hasFinalTicket(save)) lines.push(`챔피언십 예선: 가을 ${CHAMP_DAY}일 (${rankName(PRELIM_MIN_RANK)}부터 참가)`);
  else lines.push(`챔피언십 예선: ${year}년차 가을 ${CHAMP_DAY}일 (3 VS 3 ×${PRELIM_ROUNDS.length} 연속${hasFinalTicket(save) ? ', 본선 참가권 있음' : ''})`);
  return lines;
}

// ---------- 타이틀 참가 체크 (원본 테이머 +0xBC + 타이틀×8) ----------
/**
 * 원작 타이틀 매치 화면(overlay9_10 0x2112250)은 오늘 열리는 타이틀마다 체크 칸을 두고, 누르면 켜고 끈다(arm9 0x020889F0~0x02088A6C).
 * 새 게임은 모두 꺼짐(arm9 0x02066DE4). 그 타이틀을 따면 체크를 지운다(overlay9_8 0x21107F0).
 * 챔피언십은 +0x4D0(예선)·+0x4D4(본선)를 체크로 본다 — 원작에서 이 칸을 켜는 코드는 찾지 못했고, 웹판은 타이틀과 같은 체크 칸으로 켠다.
 */
/**
 * 원작 배틀 → 타이틀 매치 목록 칸(training/schedule_item, arm9 0x02088B94)에 보이는 값 (2026-12-25 원본 확인, 형규 지정).
 * 별 수 = 타이틀 표 +0x1C + 1(= minRank), 바탕 색 = 4 + 등급(+0x10), 날짜 숫자 = +0x18 + 1, 돈 = 상금(+0x20).
 * 챔피언십은 표 61번째 칸(arm9 0x020CC524 + 40×61)을 그대로 쓴다: 별 1·등급 0·날짜 숫자 1·돈 2,500 (실제 상금 PRELIM_PRIZE·CHAMP_PRIZE와 다름 — 원작 그대로)
 */
export const CHAMP_LIST_ENTRY = { stars: 1, grade: 0, day: 1, prize: 2500 } as const;
export function titleListEntry(id: string): { stars: number; grade: number; day: number; prize: number } | undefined {
  if (id === 'prelim' || id === 'final') return { ...CHAMP_LIST_ENTRY };
  const t = TITLES.find((x) => x.id === id);
  return t && { stars: t.minRank, grade: t.grade ?? 0, day: t.day, prize: t.prize };
}
export const isTitleChecked = (save: Pick<SaveData, 'titleChecks'>, id: string) => (save.titleChecks ?? []).includes(id);
export function toggleTitleCheck(save: SaveData, id: string): SaveData {
  const list = save.titleChecks ?? [];
  return { ...save, titleChecks: list.includes(id) ? list.filter((x) => x !== id) : [...list, id] };
}
const uncheck = (save: SaveData, id: string): SaveData =>
  isTitleChecked(save, id) ? { ...save, titleChecks: (save.titleChecks ?? []).filter((x) => x !== id) } : save;
/** 체크가 살아 있는가: 타이틀은 아직 못 땄을 때만(딴 타이틀은 체크가 있어도 안내·달력에서 빠진다), 챔피언십은 그 해 종류(예선·본선)의 체크 */
const pendingCheck = (save: SaveData, m: Match) => isTitleChecked(save, m.id) && (m.id === 'prelim' || m.id === 'final' || !save.titles.includes(m.id));

/**
 * 경기 날 엔트리 안내 (원본 overlay9_18 0x2121060~0x212118C, 글 94 '배틀의 엔트리 시간이 왔습니다.').
 * 육성 화면에서 하루 한 번(+0xA0, 날이 바뀌면 0 — arm9 0x0205F7AC), 7시 이상 15시 미만에 오늘 열리는 타이틀 중
 * 체크했고 아직 못 딴 것이 있으면 한 통. 가을 5일은 본선 해면 본선 체크, 아니면 예선 체크를 본다. 원작 메일은 15시까지 남는다.
 * 웹판: 오늘 날짜를 키로 한 번만 안내하고, 본문에 해당 경기 이름을 덧붙인다. 읽음 표시는 편지를 닫았을 때 저장한다.
 */
export function matchEntryNotice(save: SaveData, readKey: string | null = null) {
  const d = dateOf(save.clock);
  const key = `${d.year}:${d.season}:${d.day}`;
  const matches = todaysMatches(save).filter((m) => pendingCheck(save, m) && !(champRound(save) > 0 && (m.id === 'prelim' || m.id === 'final')));
  if (readKey === key || !matches.length) return null;
  return { key, names: matches.map((m) => m.name) };
}

/**
 * 하루 결과 달력의 날짜별 경기 (원본 overlay9_1 0x210F1C4~0x210F27C).
 * 그 계절 타이틀 중 지금 랭크로 나갈 수 있는 것(arm9 0x0208871C)을 날짜별로: 체크했고 못 딴 것 = 체크 표시 수,
 * 체크하지 않았고 못 딴 것 = 빈 체크 수. 딴 타이틀은 세지 않는다.
 * 챔피언십은 참가권(+0x4CC) 1 이상이고 가을이며 예선·본선 체크가 있을 때만 가을 5일 체크 쪽에 하나.
 */
export function calendarMarks(save: SaveData, season: number, year: number): Record<number, { name: string; checked: boolean }[]> {
  const rank = tamerRank(save);
  const marks: Record<number, { name: string; checked: boolean }[]> = {};
  for (const t of TITLES) {
    if (t.season !== season || rank < titleOpenRank(t) || save.titles.includes(t.id)) continue;
    (marks[t.day] ??= []).push({ name: t.name, checked: isTitleChecked(save, t.id) });
  }
  const ticket = rank >= PRELIM_MIN_RANK || hasFinalTicket(save);
  if (season === CHAMP_SEASON && ticket && (isTitleChecked(save, 'prelim') || isTitleChecked(save, 'final'))) {
    (marks[CHAMP_DAY] ??= []).push({ name: isFinalYear(year) ? '챔피언십 본선' : '챔피언십 예선', checked: true });
  }
  return marks;
}

/** 매치 결과 반영. 타이틀은 이겼을 때만 의미가 있고, 예선·본선은 진 것도 기록한다 */
export function applyMatch(save: SaveData, m: Match, won: boolean): SaveData {
  const d = dateOf(save.clock);
  if (m.id === 'prelim' || m.id === 'final') {
    // 연속전: 지면 처음부터(같은 날 다시 출전 가능), 다 이기면 상금과 참가권 (overlay9_8 0x2110998·0x21109C4)
    const year = d.year;
    if (!won) return { ...save, finalRound: 0, champYear: year };
    const rounds = m.id === 'prelim' ? PRELIM_ROUNDS : FINAL_ROUNDS;
    const next = champRound(save) + 1;
    if (next < rounds.length) return { ...save, finalRound: next, champYear: year };
    // 체크 지우기 (원본 overlay9_8 0x2110998~0x21109DC, 2026-12-25 확인): 예선은 참가권(+0x4CC)이 2 미만일 때 2로 올리며 예선 체크(+0x4D0)를,
    // 본선은 3 미만일 때 3으로 올리며 본선 체크(+0x4D4)를 지운다. 이미 본선 참가권·우승이 있으면 다시 이겨도 체크는 남는다
    const first = m.id === 'prelim' ? !hasFinalTicket(save) : !save.champion;
    const done = { ...(first ? uncheck(save, m.id) : save), finalRound: 0, champYear: year, bits: Math.min(MONEY_MAX, save.bits + (m.id === 'prelim' ? PRELIM_PRIZE : CHAMP_PRIZE)) };
    return m.id === 'prelim' ? { ...done, qualifiedYear: year }
      : { ...done, champion: true, championYears: [...new Set([...(save.championYears ?? []), year])] };
  }
  if (!won) return save;
  // 이기면 딴 표시(+0xC0)를 켜고 체크(+0xBC)를 지운다 (overlay9_8 0x21107D8·0x21107F0)
  const s2 = uncheck(save, m.id);
  if (!save.titles.includes(m.id)) return { ...s2, titles: [...save.titles, m.id], titleYears: { ...save.titleYears, [m.id]: d.year }, bits: Math.min(MONEY_MAX, save.bits + m.prize) };
  // 이미 딴 타이틀: 오늘 반복 상금이 남았을 때만 상금 (웹판 임시)
  const left = titleRepeatPrizesLeft(save, m.id) ?? 0;
  if (left <= 0) return s2;
  const day = prizeDay(save), counts = save.titlePrizeLog?.day === day ? save.titlePrizeLog.counts : {};
  return { ...s2, bits: Math.min(MONEY_MAX, save.bits + m.prize), titlePrizeLog: { day, counts: { ...counts, [m.id]: (counts[m.id] ?? 0) + 1 } } };
}

export function applyWin(save: SaveData, m: Match): SaveData {
  return applyMatch(save, m, true);
}
