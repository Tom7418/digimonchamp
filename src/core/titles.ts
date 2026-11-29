import { dateOf, getSpecies, originalSpecies } from './data';
import titlesRaw from '../data/titles.txt?raw';
import type { Digimon, SaveData, Stage } from './types';

export interface Match {
  id: string;
  name: string;
  minRank: number;
  season: number;
  day: number;
  format: 1 | 3;
  stage: Stage;
  scale: number;
  prize: number;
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
  /** 체중(G) 이상 한정 (원본 조건 표 +20의 둘째 바이트, 디지몬 +0x10과 비교). 웹판 체중 = 종 용량 G (형규 지정) */
  minWeight?: number;
  /** 시대 한정 (원본 조건 표 +36): 1 초기에 발견된 디지몬, 2 펜듀럼 시절. 종의 시대가 같거나 3(둘 다)이면 통과 */
  limitEra?: 1 | 2;
  /** 참가비 (원본 타이틀 표 +36). 소지금이 모자라면 출전할 수 없고, 출전할 때 낸다 */
  fee?: number;
}

/**
 * 타이틀 매치 61개. 이름·계절·날짜·필요 랭크·등급·상금·인원·참가 제한은 원본 실행 코드의 표와 설명 글에서 읽었다
 * (src/data/titles.txt, tools/extract_titles.py. 계절·날짜는 원작 편지와 대조해 확인, 랭크·등급·상금의 뜻은 추정).
 * 임시 값: 상대 세대(설명에 홀더 세대가 없으면 필요 랭크로 정함), 상대 강도(등급별 배율),
 *   랭크가 오르는 규칙. 상금은 원본 값 그대로다.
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
  if (m.minWeight && !all((d) => sp(d).size >= m.minWeight!)) out.push(`체중 ${m.minWeight}G 이상`);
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
export const CAPACITY_BY_RANK = [0, 64, 74, 96, 128, 160, 172, 192, 216, 240, 300];
export const CAGE_SPACE_BY_RANK = [0, 14, 16, 18, 20, 22, 24, 26, 28, 28, 28];
export const capacityOf = (save: Pick<SaveData, 'titles' | 'champion'>) => CAPACITY_BY_RANK[tamerRank(save)] ?? 300;
export const cageSpaceOf = (save: Pick<SaveData, 'titles' | 'champion'>) => CAGE_SPACE_BY_RANK[tamerRank(save)] ?? 28;

// ---------- 챔피언십 ----------
// 원작(기획 문서): 가을에 5일간 예선 → 다음 해 본선, 우승하면 랭크 9.
// 임시 값: 예선 참가 랭크 4(레드 테이머), 예선 3승 통과, 본선 날짜(가을 5일)와 3라운드 구성, 상대 세대·상금.
export const CHAMP_SEASON = 2;
export const PRELIM_DAYS = [1, 2, 3, 4, 5];
export const CHAMP_DAY = 5;
export const PRELIM_MIN_RANK = 3;
export const PRELIM_WINS = 3;
/** 챔피언십 상금 (원본 arm9 0x020A914C 예선 50,000 · 0x020A913C 본선 300,000, overlay9_10 0x2115838·0x211589C).
 *  원본은 연속 배틀을 모두 이겼을 때 한 번에 준다(overlay9_8 0x2110668). 웹판은 예선 통과·본선 우승 때 준다. */
export const PRELIM_PRIZE = 50000;
export const CHAMP_PRIZE = 300000;
export const PRELIM: Match = { id: 'prelim', name: '챔피언십 예선', minRank: PRELIM_MIN_RANK, season: CHAMP_SEASON, day: 1, format: 3, stage: 4, scale: 1.15, prize: 0 };
export const FINAL_ROUNDS: Match[] = [
  { id: 'final', name: '챔피언십 본선 8강', minRank: 1, season: CHAMP_SEASON, day: CHAMP_DAY, format: 3, stage: 5, scale: 1.0, prize: 0 },
  { id: 'final', name: '챔피언십 본선 4강', minRank: 1, season: CHAMP_SEASON, day: CHAMP_DAY, format: 3, stage: 5, scale: 1.2, prize: 0 },
  { id: 'final', name: '챔피언십 결승', minRank: 1, season: CHAMP_SEASON, day: CHAMP_DAY, format: 3, stage: 6, scale: 1.1, prize: CHAMP_PRIZE },
];
/** 이전 코드·테스트 호환용: 결승전 */
export const FINAL = FINAL_ROUNDS[FINAL_ROUNDS.length - 1];

/** 올해 예선 기록 (해가 바뀌면 새로 시작) */
function prelimOf(save: SaveData, year: number) {
  return save.prelim && save.prelim.year === year ? save.prelim : { year, days: [] as number[], wins: 0 };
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

/** 타이틀 매치 엔트리 시간 (원작 텍스트 txt_list #634: 7:00~15:00) */
export const ENTRY_OPEN_HOUR = 7;
export const ENTRY_CLOSE_HOUR = 15;

// 타이틀 매치는 딴 뒤에도, 같은 날에도 몇 번이든 다시 도전해 상금을 받을 수 있다(형규 지정)
/** 오늘 도전할 수 있는 매치 */
export function todaysMatches(save: SaveData, { ignoreEntryHours = false } = {}): Match[] {
  const d = dateOf(save.clock);
  if (!ignoreEntryHours && (d.hour < ENTRY_OPEN_HOUR || d.hour >= ENTRY_CLOSE_HOUR)) return [];
  const rank = tamerRank(save);
  const out = TITLES.filter((t) => t.season === d.season && t.day === d.day && rank >= t.minRank);
  if (d.season === CHAMP_SEASON && !save.champion) {
    const qualifiedBefore = save.qualifiedYear !== null && d.year > save.qualifiedYear;
    if (qualifiedBefore && d.day === CHAMP_DAY) {
      const round = save.finalRound ?? 0;
      if (round < FINAL_ROUNDS.length) out.push(FINAL_ROUNDS[round]);
    } else if (save.qualifiedYear === null && rank >= PRELIM_MIN_RANK && PRELIM_DAYS.includes(d.day)) {
      const p = prelimOf(save, d.year);
      const left = PRELIM_DAYS.filter((x) => x >= d.day).length;
      // 오늘 아직 안 치렀고, 남은 경기로 통과가 가능할 때만
      if (!p.days.includes(d.day) && p.wins + left >= PRELIM_WINS) out.push({ ...PRELIM, day: d.day, name: `챔피언십 예선 ${p.days.length + 1}전` });
    }
  }
  return out;
}

export function upcoming(save: SaveData): string[] {
  const rank = tamerRank(save);
  // 61개를 다 늘어놓지 않고, 오늘부터 가까운 순서로 6개만
  const today = dateOf(save.clock);
  const ahead = (t: Match) => ((t.season - today.season + 4) % 4) * 8 + (t.day - today.day) + (t.season === today.season && t.day < today.day ? 32 : 0);
  const lines = TITLES.filter((t) => rank >= t.minRank)
    .sort((a, b) => ahead(a) - ahead(b))
    .slice(0, 6)
    .map((t) => `${t.name}: ${['봄', '여름', '가을', '겨울'][t.season]} ${t.day}일 (${t.format} VS ${t.foes ?? t.format}${entryLimits(t) ? ` · ${entryLimits(t)}` : ''})`);
  if (!save.champion) {
    if (save.qualifiedYear !== null) lines.push(`챔피언십 본선: ${save.qualifiedYear + 1}년차 가을 ${CHAMP_DAY}일 (8강·4강·결승)`);
    else if (rank < PRELIM_MIN_RANK) lines.push(`챔피언십 예선: 가을 1~5일 (${rankName(PRELIM_MIN_RANK)}부터 참가)`);
    else {
      const p = save.prelim;
      lines.push(`챔피언십 예선: 가을 1~5일, ${PRELIM_WINS}승 통과${p ? ` (올해 ${p.wins}승 ${p.days.length - p.wins}패)` : ''}`);
    }
  }
  return lines;
}

/** 웹판 안내 정책: 접속 시점에도 참가 가능한 경기만 날짜별 한 번 안내한다.
 * 읽음 표시는 화면에서 편지를 닫았을 때 저장하므로 읽기 전 새로고침으로 유실되지 않는다.
 */
export function matchEntryNotice(save: SaveData, readKey: string | null = null) {
  const d = dateOf(save.clock);
  const key = `${d.year}:${d.season}:${d.day}`;
  const matches = todaysMatches(save);
  if (readKey === key || !matches.length) return null;
  return { key, names: matches.map((m) => m.name) };
}

/** 매치 결과 반영. 타이틀은 이겼을 때만 의미가 있고, 예선·본선은 진 것도 기록한다 */
export function applyMatch(save: SaveData, m: Match, won: boolean): SaveData {
  const d = dateOf(save.clock);
  if (m.id === 'prelim') {
    const p = prelimOf(save, d.year);
    const next = { year: d.year, days: [...p.days, d.day], wins: p.wins + (won ? 1 : 0) };
    const qualified = next.wins >= PRELIM_WINS;
    return { ...save, prelim: next, qualifiedYear: qualified ? d.year : save.qualifiedYear, bits: Math.min(MONEY_MAX, save.bits + (next.wins === PRELIM_WINS && p.wins < PRELIM_WINS ? PRELIM_PRIZE : 0)) };
  }
  if (m.id === 'final') {
    if (!won) return { ...save, qualifiedYear: null, finalRound: 0, prelim: null };
    const round = (save.finalRound ?? 0) + 1;
    const champion = round >= FINAL_ROUNDS.length;
    return { ...save, finalRound: champion ? 0 : round, champion: save.champion || champion, bits: Math.min(MONEY_MAX, save.bits + (champion ? CHAMP_PRIZE : 0)) };
  }
  if (!won) return save;
  return { ...save, titles: save.titles.includes(m.id) ? save.titles : [...save.titles, m.id], bits: Math.min(MONEY_MAX, save.bits + m.prize) };
}

export function applyWin(save: SaveData, m: Match): SaveData {
  return applyMatch(save, m, true);
}
