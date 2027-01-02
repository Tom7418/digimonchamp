import cageCapacity from '../data/cage-capacity.json';
import statTable from '../data/training.json';
import type { Rng } from './rng';
import raw from '../data/evolutions.txt?raw';
import habitatRaw from '../data/habitats.txt?raw';
import speciesRaw from '../data/species.txt?raw';
import speciesApiRaw from '../data/species-api.txt?raw';
import addedRaw from '../data/added-digimon.json';
import cageShopRaw from '../data/cage-shop.txt?raw';
import { ATTRS, FAMILIES, STAT_KEYS, type ApKey, type Attr, type Cond, type Family, type Species, type SpeciesAttr, type Stage, type StatKey, type Stats } from './types';

export const STAGE_LABEL: Record<Stage, string> = { 1: '유년기I', 2: '유년기II', 3: '성장기', 4: '성숙기', 5: '완전체', 6: '궁극체' };
/** 단계별 수명(게임 분) */
/**
 * 세대별 지속 시간(분): 1·4·8·12·17·21일.
 * 값은 원본 실행 코드의 디지몬 표(+44, 세대마다 모든 종이 같다)이고, '수명'이라는 뜻은 추정이다 (형규 지시로 적용).
 */
export const LIFESPAN: Record<Stage, number> = { 1: 1440, 2: 5760, 3: 11520, 4: 17280, 5: 24480, 6: 30240 };
/**
 * 원본 육성 틱 = 게임 2분 (2026-12-24 확인). overlay18 0x21217DC가 게임 시계(arm9 0x0210E034 +0x14 = 이번 프레임에 흐른 게임 분)를
 * 모아 2분마다 한 번 +0x50 = 1을 내고, 배우 갱신 0x2114780 → 0x2118058(배우, 틱 수)이 나이(+0x18C)에 틱 수를 더한다(0x2118218).
 * 시계는 하루 마감(22시, arm9 0x0207AF84)부터 다음 아침까지 멈춰 있어 밤에는 나이가 오르지 않는다.
 * 0x2118058은 나이뿐 아니라 배고픔·똥·빈사·동거·전염·더러움·쓰다듬기·HP 회복·시설 상시 효과 등 사육 타이머를 모두 틱 수만큼 올린다.
 * 웹판도 사육 처리(tickOne)를 게임 2분에 한 번(짝수 분) 돌리고, 원본 표의 시간 값(LIFESPAN, 배고픔 240·120, 똥 간격, 빈사 1200·1440 등)은 틱 그대로 쓴다.
 * (형규 지정 2026-12-24: 수명 → '나머지도 2분 단위로'). 화면에 시간으로 보일 때만 틱 × 2분으로 바꾼다.
 */
export const CARE_TICK_MINUTES = 2;
/** @deprecated CARE_TICK_MINUTES와 같다 (0.34.0 이름) */
export const LIFE_TICK_MINUTES = CARE_TICK_MINUTES;
/** 막 지난 게임 분 clock(1분 진행한 뒤의 시각)에 사육 틱이 도는지 (원본 0x21217DC: 2분 모일 때마다 한 번).
 *  짝수 분에서 홀수 분으로 넘어갈 때 돈다 — 아침 7:00(420)에서 첫 1분이 바로 틱이다 */
export const isCareTick = (clock: number) => clock % CARE_TICK_MINUTES === 1;
/** 사육 틱 번호 (틱이 도는 분 clock 기준) */
export const careTickIndex = (clock: number) => Math.floor(clock / CARE_TICK_MINUTES);
/** 부화까지 게임 분. 원본: 알 종(번호 0~7) 표 +0x28 = 60, 알의 나이가 이를 넘으면 부화(overlay18 0x211FE44). 예전 웹판 30은 임시 값이었다 */
export const EGG_MINUTES = 60;
/** 알을 손으로 이만큼 두드리면 바로 부화 (원본: 탭 메시지 0x7E를 센 +0x1E4가 3 이상, overlay18 0x210FA70·0x211FE54) */
export const EGG_TAPS = 3;

const isFamily = (s: string): s is Family => (FAMILIES as readonly string[]).includes(s);
const isAttr = (s: string): s is Attr => (ATTRS as readonly string[]).includes(s);

/**
 * 웹판 배틀 조건 더하기 (형규 지정 2026-12-30): 출발 세대별로 진화표의 배틀 수에 더한다.
 * 원작은 배틀 조건이 낮아 랭크가 열릴 때 이미 채워져 있었다(진행 시뮬레이션: 성장기→성숙기 때 주력 45~66배틀).
 * 같은 세대 갈래에 같은 값을 더하므로 갈래 순서·가림 관계는 그대로다. 진화표(evolutions.txt)는 원작 값을 유지한다.
 */
export const WEB_BATTLE_BONUS: Partial<Record<Stage, number>> = { 2: 2, 3: 5, 4: 10, 5: 18 };

/** 진화 조건 `열내성20`의 내성 이름 (RESIST_ORDER보다 먼저 쓰이므로 따로 둔다) */
const RESIST_NAMES: readonly string[] = ['열', '추위', '빛', '어둠', '천둥'];

export function parseCond(text: string): Cond {
  const c: Cond = {};
  for (const tok of text.split('+')) {
    const m = /^(\D+?)(\d+)?$/.exec(tok.trim());
    if (!m) continue;
    const [, key, numText] = m;
    const n = Number(numText ?? 0);
    if (key === '시간') c.time = true;
    else if (key === '배틀') c.battles = n;
    else if (key === '승률') c.winRate = n;
    else if (key === '페널티') c.penalties = n;
    else if (key === '에그') c.eggs = n;
    else if (isFamily(key) || isAttr(key)) (c.ap ??= {})[key] = n;
    else if (key.endsWith('내성') && RESIST_NAMES.includes(key.slice(0, -2))) (c.resist ??= {})[key.slice(0, -2) as ResistKey] = n;
    else throw new Error(`알 수 없는 진화 조건: ${tok}`);
  }
  return c;
}

function hash(s: string) {
  let h = 0;
  for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}

/** 원본 표의 속성·종족 (이름 → 값) */
const ORIGINAL: Record<string, { attr: SpeciesAttr; family: string; stage: number; size: number; cap: number; life: number; stats: number[]; speed: number; awake: number[]; sleep: number[]; kind: number; ropeSize: number; ropePower: number; resist: number[]; era: number; price: number; itemResist: number[]; span?: number; tops?: number[] }> = {};
for (const line of speciesRaw.split(/\r?\n/)) {
  if (!line.trim() || line.startsWith('#')) continue;
  const [name, attr, family, stage, , size, life, stats, speed, awake, sleep, kind, ropeSize, ropePower, resist, era, price, itemResist, cap] = line.split('|');
  ORIGINAL[name] = { attr: attr as SpeciesAttr, family, stage: Number(stage), size: Number(size), cap: Number(cap), life: Number(life), stats: stats.split(',').map(Number), speed: Number(speed), awake: awake.split(',').map(Number), sleep: sleep.split(',').map(Number), kind: Number(kind), ropeSize: Number(ropeSize ?? 0), ropePower: Number(ropePower ?? 0), resist: (resist ?? '0,0,0,0,0').split(',').map(Number), era: Number(era ?? 0), price: Number(price ?? 0), itemResist: (itemResist ?? '').split(',').filter(Boolean).map(Number) };
}
/**
 * 원작에 없는 웹판 추가 디지몬 (src/data/added-digimon.json, AGENTS.md '새 디지몬 추가 분담').
 * 종 표 칸은 원본 표와 같은 뜻으로 넣어 같은 규칙(능력치 곡선·내성·용량·수명)을 쓴다. 값 자체는 위키 참고 웹판 값이다.
 */
export interface AddedDigimon {
  sources: string[];
  species: { attr: string; family: string; stage: number; english: string; size: number; cap: number; life: number; stats: number[]; speed: number; awake: number[]; sleep: number[]; kind: number; ropeSize: number; ropePower: number; resist: number[]; era: number; price: number; itemResist: number[]; span?: number; tops?: number[] };
  skills: { basicRecord: number | null; skills: { record: number; name: string; englishName: string; dbTextIndex: number; sequence: number; tpCost: number; rangeClass: number }[] };
  support: { personalities: string[]; pairs: number[][] };
  habitat: number;
  critLevel: number;
  /** 도감 프로필 글 (공식 도감을 참고해 새로 쓴 웹판 글, 형규 지정 2026-12-28) */
  profile?: string;
}
export const ADDED_DIGIMON: Readonly<Record<string, AddedDigimon>> = Object.fromEntries(
  Object.entries(addedRaw as Record<string, unknown>).filter(([k]) => !k.startsWith('_')),
) as Record<string, AddedDigimon>;
for (const [name, a] of Object.entries(ADDED_DIGIMON)) {
  const s = a.species;
  ORIGINAL[name] = { attr: s.attr as SpeciesAttr, family: s.family, stage: s.stage, size: s.size, cap: s.cap, life: s.life, stats: s.stats, speed: s.speed, awake: s.awake, sleep: s.sleep, kind: s.kind, ropeSize: s.ropeSize, ropePower: s.ropePower, resist: s.resist, era: s.era, price: s.price, itemResist: s.itemResist, ...(s.span ? { span: s.span } : {}), ...(s.tops ? { tops: s.tops } : {}) };
}
/**
 * 웹판 조정 (형규 지정 2026-12-30): 황제드라몬은 파일드라몬(엑스브이몬+스팅몬 조그레스)을 거쳐야만 되므로
 * 조그레스 궁극체 '상위' 등급 끝 칸을 쓴다 — 특기 공격·방어·민첩 27칸, 보통 HP·TP 26칸, 약점 지능 24칸(docs/jogress.md '등급과 능력치 높이').
 * 시작 칸(최저값)은 원작 그대로라 상대 NPC 황제드라몬은 바뀌지 않는다. 원작 최대: HP 6190·공격 309·지능 269
 */
if (ORIGINAL['황제드라몬']) ORIGINAL['황제드라몬'].tops = [26, 26, 27, 27, 24, 27];
/** 알의 사육 용량 G: 원본 종 표의 알 칸(실행 코드 종 번호 0~7) +0x1D가 모두 12. 원작 용량 검사는 알도 빼지 않고 더한다 (형규 지정 2026-12-25) */
export const EGG_CAP = 12;
/** 원작 세대별 사육 용량 최대치 (원본 종 표 +33, 웹판 추가종 제외): 완전체·궁극체 32 */
export const STAGE_CAP_MAX: Record<number, number> = {};
for (const [name, o] of Object.entries(ORIGINAL)) if (!(name in ADDED_DIGIMON)) STAGE_CAP_MAX[o.stage] = Math.max(STAGE_CAP_MAX[o.stage] ?? 0, o.cap);
/**
 * 조그레스 종의 사육 용량 (웹판, 형규 지정 2026-12-25). 두 재료 용량 합이 그 세대 원작 최대치 이하면 합 그대로,
 * 넘으면 최대치를 넘는 부분만 절반: 최대치 + (합 − 최대치) × 0.5 (반올림). 합이 커질수록 용량이 줄지 않는다.
 * 홀수면 짝수로 맞추는데, 최대치를 넘으면 −1, 아니면 +1 (오메가몬 52 → 42, 엑자몬 64 → 48)
 */
export function jogressCap(sum: number, stageMax: number): number {
  if (sum <= stageMax) return sum;
  const v = Math.round(stageMax + (sum - stageMax) * 0.5);
  return v % 2 === 0 ? v : v > stageMax ? v - 1 : v + 1;
}
/** 웹판 추가 디지몬인지 (원작 값이 아님) */
export const isAddedDigimon = (id: string) => id in ADDED_DIGIMON;
export const originalSpecies = (id: string) => ORIGINAL[id];
/** 원본에서 프리·없음인 종의 속성을 디지몬 API 값으로 보완한 표 (src/data/species-api.txt) */
const API_ATTR: Record<string, SpeciesAttr> = {};
for (const line of speciesApiRaw.split(/\r?\n/)) {
  if (!line.trim() || line.startsWith('#')) continue;
  const [name, attr] = line.split('|');
  API_ATTR[name] = attr as SpeciesAttr;
}

/**
 * 한국어판 게임 안 이름 중 오역을 정식 명칭으로 바꿔 보여 준다 (나무위키 '디지몬 챔피언십/디지몬 진화 목록'의 표, 형규 지시).
 * 데이터·저장·그림은 원본 게임 이름(종 ID)을 그대로 쓰고, 화면에 보이는 이름(name)만 바꾼다.
 */
export const OFFICIAL_NAMES: Record<string, string> = {
  푸치몬: '쁘띠몬', 산몬: '썬몬', 베비도몬: '베이비드몬', 거북몬: '카메몬', 오로라몬: '알라우몬', 츄카이몬: '츠카이몬',
  크로아구몬: '아구몬(흑)', 화이트위자몬: '소서리몬', 블랙구미호몬: '요우코몬', 나쁜퍼펫몬: '배드퍼펫몬', 오쿠와몬: '왕쿠가몬',
  래비드몬: '래피드몬', 블랙래비드몬: '블랙래피드몬', 맘모스몬: '맘몬', 샤잉레이몬: '샤인그레이몬',
  스컬맘모스몬: '스컬맘몬', 미러지가오몬: '미라쥬가오가몬', 헤라크레스캅테리몬: '헤라클레스캅테리몬', 다이아나몬: '디아나몬',
  // 2026-12-16 형규 지시: 왕콩알몬은 게임 이름 그대로(예전 '빅콩알몬' 표시 삭제)
  // 2026-11-22 형규 지시로 추가
  쁘띠메라몬: '페티메라몬',
  // 2026-12-01 형규 지시: 공식 디지몬 도감 한국어판(digimon.net/reference_ko) 이름에 맞춤. 주석은 도감 주소의 directory_name.
  // 가르고몬·메탈그레이몬(청)은 형규 결정으로 원래 이름 유지(도감의 고르고몬은 다른 디지몬)
  즈루몬: '얍실몬', // zurumon
  페크몬: '펙크몬', // peckmon
  아트라캅테리몬: '아트라캅테리몬(청)', // atlurkabuterimon-blue (원작 그림이 파란 종)
  스콜피온몬: '스콜피오몬', // anomalocarimon
  트리세라몬: '트리케라몬', // triceramon
  그리폰몬: '그리포몬', // griffomon
  이글몬: '크로스몬', // crossmon
  프레시오몬: '플레시오몬', // plesiomon
  황제드라몬: '황제드라몬: 파이터 모드', // imperialdramonfightermode (원작 그림은 파이터 모드)
};

function build(): Record<string, Species> {
  const out: Record<string, Species> = {};
  const famVotes: Record<string, Partial<Record<Family, number>>> = {};
  const attrVotes: Record<string, Partial<Record<Attr, number>>> = {};
  const parent: Record<string, string> = {};
  const ensure = (name: string, stage: Stage) =>
    (out[name] ??= { id: name, name: OFFICIAL_NAMES[name] ?? name, stage, family: '짐승', attr: '데이터', size: 0, cap: 0, evos: [] });
  const vote = (name: string, cond: Cond, w: number) => {
    for (const [k, v] of Object.entries(cond.ap ?? {}) as [ApKey, number][]) {
      if (isFamily(k)) (famVotes[name] ??= {})[k] = (famVotes[name]![k] ?? 0) + v * w;
      else (attrVotes[name] ??= {})[k] = (attrVotes[name]![k] ?? 0) + v * w;
    }
  };

  // Windows 체크아웃의 CRLF도 처리한다. 궁극체의 빈 진화칸에 '\r'이 남으면 조건 파싱이 실패한다.
  for (const line of raw.split(/\r?\n/)) {
    if (!line.trim() || line.startsWith('#')) continue;
    const [stageText, name, evoText] = line.split('|');
    const stage = Number(stageText) as Stage;
    const sp = ensure(name, stage);
    sp.stage = stage;
    for (const part of (evoText ?? '').split(',').filter(Boolean)) {
      const [to, condText] = part.split(':');
      const cond = parseCond(condText);
      // 웹판: 배틀 조건을 세대별로 올린다 (형규 지정 2026-12-30). 원작 값(진화표)은 그대로 두고 여기서 더한다
      if (cond.battles !== undefined) cond.battles += WEB_BATTLE_BONUS[stage] ?? 0;
      sp.evos.push({ to, cond });
      ensure(to, Math.min(6, stage + 1) as Stage);
      parent[to] ??= name;
      vote(to, cond, 2);
      vote(name, cond, 1);
    }
  }

  // 아래 추정값(진화 조건에 쓰이는 수치로 투표)은 원본 표에 값이 없을 때만 쓴다
  const top = <K extends string>(v: Partial<Record<K, number>> | undefined): K | null => {
    const e = Object.entries(v ?? {}) as [K, number][];
    return e.length ? e.sort((a, b) => b[1] - a[1])[0][0] : null;
  };
  const ordered = Object.values(out).sort((a, b) => a.stage - b.stage);
  for (const sp of ordered) {
    const p = parent[sp.id] ? out[parent[sp.id]] : null;
    // 속성·종족은 원본 실행 코드의 디지몬 표 값이다 (src/data/species.txt).
    // 표에 종족이 없는 유년기1과 표에 없는 종만 예전처럼 진화 조건에서 추정한다.
    const real = ORIGINAL[sp.id];
    const guessed = top(famVotes[sp.id]) ?? (p && sp.stage > 2 ? p.family : FAMILIES[hash(sp.id) % FAMILIES.length]);
    sp.family = real && isFamily(real.family) ? real.family : guessed;
    sp.attr = real ? real.attr : (top(attrVotes[sp.id]) ?? ATTRS[hash(sp.id + '속성') % ATTRS.length]);
    // 원본이 프리·없음일 때만 디지몬 API 값으로 보완한다
    if ((sp.attr === '프리' || sp.attr === '없음') && API_ATTR[sp.id]) sp.attr = API_ATTR[sp.id];
    const dragon = sp.family === '용';
    // 배 크기는 원본 표 +32, 사육 용량 G는 +33 (2026-12-25 확인 — 예전엔 +32를 용량으로 잘못 씀). 표에 없는 종만 예전 임시 값
    sp.size = real ? real.size : { 1: 4, 2: 6, 3: 10, 4: 16, 5: dragon ? 24 : 20, 6: dragon ? 32 : 24 }[sp.stage];
    sp.cap = real ? real.cap : { 1: 12, 2: 12, 3: 14, 4: 16, 5: 18, 6: 20 }[sp.stage];
  }
  return out;
}

export const SPECIES = build();

export function getSpecies(id: string): Species {
  const s = SPECIES[id];
  if (!s) throw new Error(`Unknown species: ${id}`);
  return s;
}

/** 원본 능력치 곡선 표 (arm9 0x020C9528, 25단계 × HP·TP·공격·방어·지능·속도)의 마지막 칸 번호 */
export const ORIGINAL_CURVE_TOP = statTable.curves.length - 1;
/**
 * 조그레스 종 최고치용 확장 칸 25~27번 (웹판, 형규 2026-12-01 '원작 곡선 끝 뒤에 3칸'): 마지막 간격을 그대로 이어
 * HP +400, 나머지 +20. 원작 종·상대는 24번까지만 쓰므로 원작 값은 바뀌지 않는다. 배틀의 곡선 칸 번호(지능 대기·민첩 행동 시간 등)도
 * 이 칸까지 이어진다(310을 넘는 조그레스·디지에그화 보너스 값이 효과를 가짐)
 */
export const JOGRESS_CURVE_ROWS: number[][] = [1, 2, 3].map((n) => statTable.curves[ORIGINAL_CURVE_TOP].map((v: number, k: number) => v + n * (k === 0 ? 400 : 20)));
export const STAT_CURVES: number[][] = [...statTable.curves, ...JOGRESS_CURVE_ROWS];
/** 내성 곡선 (같은 표의 7번째 칸). 원본 배틀은 속성 공격의 방어값으로 이 값을 쓴다(overlay19 0x2118294) */
export const RESIST_CURVE: number[] = (statTable as { resistCurve?: number[] }).resistCurve ?? [];
/**
 * 내성 곡선 확장 칸 25~27번 (웹판 임시, 형규 지정 2026-12-14). 원본 곡선 끝(…·270·290·310)이 20씩 오르는 것을 이었다.
 * 조그레스 종의 내성 최고값과, 그 값이 놓인 칸 번호(상태이상 막기·내성업 한 칸)에만 쓴다. 원작 종은 원본 25칸에서 막힌다.
 */
export const RESIST_CURVE_EXT: number[] = [...RESIST_CURVE, 330, 350, 370];
/** 조그레스 종(웹판)은 내성 최고를 원작 규칙보다 이만큼 칸 위로 (능력치 span처럼 '+3칸') */
export const JOGRESS_RESIST_EXTRA = 3;
/** 원본 내성 칸 순서 = 공격 속성 번호 1~5 (열·추위·빛·어둠·천둥). 디지몬 칸 +0x70~+0x80, 곡선 번호 +0x94~+0xA4 */
export const RESIST_ORDER = ['열', '추위', '빛', '어둠', '천둥'] as const;
export type ResistKey = (typeof RESIST_ORDER)[number];
/** 숫자 종 번호 0~7은 알이다. 알을 도감이나 진화 종 목록에 섞지 않는다. */
const curveProfile = (id: string | number) => typeof id === 'number' ? statTable.eggProfiles[id] : ORIGINAL[id];
/** 종의 기본 내성 값 (종 표 +64~68 곡선 번호의 값) */
export function baseResist(id: string | number): Record<ResistKey, number> {
  const idx = curveProfile(id)?.resist ?? [0, 0, 0, 0, 0];
  return Object.fromEntries(RESIST_ORDER.map((k, i) => [k, RESIST_CURVE[Math.min(24, idx[i] ?? 0)] ?? 0])) as Record<ResistKey, number>;
}
/**
 * 내 디지몬의 내성 범위 (원본 arm9 0x02061A8C~0x02061D00, 디지몬 +0xD8~+0xFC):
 * 최저 = 곡선[번호-3], 최고 = 곡선[번호+3]-1 (번호는 0~24로 자른다). 능력치(최저 = 곡선[번호])와 달리 아래로도 3칸 넓다.
 */
export function resistBounds(id: string | number, key: ResistKey): { min: number; max: number } {
  const i = curveProfile(id)?.resist?.[RESIST_ORDER.indexOf(key)] ?? 0;
  // 조그레스 종(종 표 span이 있는 웹판 종)은 최고만 3칸 더 위, 확장 칸 27번까지 (형규 지정 2026-12-14)
  if (isJogressCurve(id))
    return { min: RESIST_CURVE[Math.max(0, i - 3)] ?? 0, max: (RESIST_CURVE_EXT[Math.min(RESIST_CURVE_EXT.length - 1, i + 3 + JOGRESS_RESIST_EXTRA)] ?? 1) - 1 };
  return { min: RESIST_CURVE[Math.max(0, i - 3)] ?? 0, max: (RESIST_CURVE[Math.min(24, i + 3)] ?? 1) - 1 };
}
/** 원본 첫 내성 값: 최저 + (곡선[번호+1] - 최저)/2 안의 난수 (같은 함수). 웹판은 종 기본값(곡선[번호])에서의 차이로 저장한다 */
export function initialResistance(id: string | number, rng: Rng = Math.random): Record<ResistKey, number> {
  const base = baseResist(id), indices = curveProfile(id)?.resist;
  return Object.fromEntries(RESIST_ORDER.map((k, n) => {
    const i = indices?.[n] ?? 0, { min } = resistBounds(id, k);
    const slots = Math.trunc(((RESIST_CURVE[Math.min(24, i + 1)] ?? min) - min) / 2);
    const roll = Math.min(0.999999999, Math.max(0, rng()));
    return [k, min + (slots > 0 ? Math.floor(roll * slots) : 0) - base[k]];
  })) as Record<ResistKey, number>;
}
/** 조그레스 종(웹판, 종 표에 tops 또는 span이 있는 종): 확장 칸 25~27번까지 쓰고 내성 최고도 3칸 위 */
export const isJogressCurve = (id: string | number) => typeof id !== 'number' && (ORIGINAL[id]?.tops !== undefined || ORIGINAL[id]?.span !== undefined);
/** 능력치마다 끝 칸 (훈련 최고 = 그 칸 바로 아래). 원작 종은 시작 칸 + 3, 24번에서 막힘 */
function topIndex(id: string | number, column: number, index: number): number {
  if (typeof id === 'number') return Math.min(ORIGINAL_CURVE_TOP, index + 3);
  const o = ORIGINAL[id];
  // 조그레스 종(형규 지정 2026-12-14): 능력치마다 끝 칸을 종 표 tops에 적는다(특기·보통·약점, 등급별 특기 끝 칸 — docs/jogress.md '등급과 능력치 높이')
  if (o?.tops) return Math.min(STAT_CURVES.length - 1, o.tops[column]);
  if (o?.span !== undefined) return Math.min(STAT_CURVES.length - 1, index + o.span);
  return Math.min(ORIGINAL_CURVE_TOP, index + 3);
}
/** 원본 종별 곡선 인덱스가 가리키는 기본 훈련 범위. */
export function statBounds(id: string | number, key: StatKey): { min: number; max: number } {
  const column = STAT_KEYS.indexOf(key), index = curveProfile(id)?.stats[column] ?? 0;
  // 훈련 범위는 곡선 index ~ 끝 칸 바로 아래. 원작 종은 index+3이고 원본처럼 24번 칸에서 막힌다(상위 궁극체).
  // 조그레스 종(웹판)은 tops(능력치별 끝 칸)로 확장 칸 25~27번까지 올라간다(docs/jogress.md)
  return { min: STAT_CURVES[index][column], max: STAT_CURVES[topIndex(id, column, index)][column] - (key === 'hp' ? 10 : 1) };
}

/**
 * 디지에그화 보너스의 기준 폭 (웹판, 형규 2026-12-03): 종의 곡선 칸 번호 ~ +3칸(조그레스는 span칸) 사이의 '본래' 폭.
 * 훈련 범위(statBounds)는 원작처럼 24번 칸에서 잘려 상위 궁극체일수록 좁아지는데, 그 폭으로 보너스를 매기면
 * 출발이 높은 종이 오히려 적게 받아 순서가 뒤집힌다(브레이크드라몬 HP 5800~6190 → +195, 헤라크레스캅테리몬 5040~6190 → +575).
 * 그래서 잘리지 않은 폭(확장 칸 25~27번까지)을 쓴다.
 */
export function naturalStatWidth(id: string | number, key: StatKey): number {
  const column = STAT_KEYS.indexOf(key), index = curveProfile(id)?.stats[column] ?? 0;
  // 원작 종은 24번에서 자르지 않은 index+3, 조그레스 종은 종 표의 끝 칸
  const top = isJogressCurve(id) ? topIndex(id, column, index) : Math.min(STAT_CURVES.length - 1, index + 3);
  return STAT_CURVES[top][column] - STAT_CURVES[index][column];
}

export const ORIGINAL_INITIAL_STAT_SPREAD = 0.5;
// 사육 개체의 초기 범위는 다음 곡선 간격의 75%로 넓힌다(웹판).
const RAISED_INITIAL_STAT_SPREAD = 0.75;

/** 시작 곡선 값부터 다음 곡선 사이에서 난수를 뽑는다. HP는 10 단위, 나머지는 1 단위. */
/**
 * 개체 잠재력 (웹판, 형규 지정 2026-12-18): 처음 능력치를 굴린 위치(가장 낮은 칸 0 ~ 가장 높은 칸 1)를 능력치마다 그대로 잠재력으로 쓴다.
 * 굴릴 칸이 하나뿐이면(곡선 끝) 0.5. initialStats와 같은 칸 계산.
 */
export function potentialFromRolls(id: string | number, rolls: number[], spread = typeof id === 'number' ? ORIGINAL_INITIAL_STAT_SPREAD : RAISED_INITIAL_STAT_SPREAD): Record<StatKey, number> {
  const indices = curveProfile(id)?.stats;
  return Object.fromEntries(STAT_KEYS.map((key, column) => {
    const index = indices?.[column] ?? 0, step = key === 'hp' ? 10 : 1;
    const start = STAT_CURVES[index][column], next = STAT_CURVES[Math.min(ORIGINAL_CURVE_TOP, index + 1)][column];
    const slots = Math.trunc((next - start) * spread / step);
    const roll = Math.min(0.999999999, Math.max(0, rolls[column] ?? 0.5));
    return [key, slots > 1 ? Math.floor(roll * slots) / (slots - 1) : 0.5];
  })) as Record<StatKey, number>;
}
/** 처음 능력치와 그 잠재력을 함께 굴린다 (난수 순서는 initialStats와 같다) */
export function rollInitialStats(id: string | number, rng: Rng = Math.random): { stats: Stats; potential: Record<StatKey, number> } {
  const rolls: number[] = [];
  const stats = initialStats(id, () => { const v = rng(); rolls.push(v); return v; });
  return { stats, potential: potentialFromRolls(id, rolls) };
}

export function initialStats(
  id: string | number,
  rng: Rng = Math.random,
  spread = typeof id === 'number' ? ORIGINAL_INITIAL_STAT_SPREAD : RAISED_INITIAL_STAT_SPREAD,
): Stats {
  if (typeof id === 'string') getSpecies(id);
  else if (!statTable.eggProfiles[id]) throw new Error(`Unknown egg profile: ${id}`);
  const indices = curveProfile(id)?.stats;
  return Object.fromEntries(STAT_KEYS.map((key, column) => {
    const index = indices?.[column] ?? 0, step = key === 'hp' ? 10 : 1;
    const start = STAT_CURVES[index][column], next = STAT_CURVES[Math.min(ORIGINAL_CURVE_TOP, index + 1)][column];
    const slots = Math.trunc((next - start) * spread / step);
    const roll = Math.min(0.999999999, Math.max(0, rng()));
    return [key, start + (slots ? Math.floor(roll * slots) * step : 0)];
  })) as Stats;
}

/** 상대의 표준치는 원본 초기 범위의 중앙. 대회별 배율은 여전히 웹판 난이도 정책이다. */
export function typicalStats(id: string, scale = 1): Stats {
  const stats = initialStats(id, () => 0.5, ORIGINAL_INITIAL_STAT_SPREAD);
  return Object.fromEntries(STAT_KEYS.map(key => [key, Math.max(1, Math.round(stats[key] * scale))])) as Stats;
}

export const speciesByStage = (stage: Stage) => Object.values(SPECIES).filter((s) => s.stage === stage);

// ---------- 달력 ----------
export const SEASONS = ['봄', '여름', '가을', '겨울'] as const;
/** 한 계절 8일 (원작 달력 화면 1~8일 확인) */
export const DAYS_PER_SEASON = 8;
/** 하루는 아침 7시에 시작해 22시에 끝난다. 7시 시작·22시 시각 상한 모두 원본(arm9 0x02097E60: 60×7분·60×22분, 22시에 시계가 스스로 멈춤 0x0207AF88). 2026-12-28 형규 지정으로 원작대로(예전 웹판 23시) */
export const DAY_START_HOUR = 7;
export const DAY_END_HOUR = 22;
/** 하루 마감 22:00 (원본, 2026-12-28 형규 지정 — 예전 웹판 23:00·23:59) */
export const DAY_END_MINUTE = DAY_END_HOUR * 60;
export const MIN_PER_DAY = 1440;
/**
 * 원작 시계: 게임 1분 = 현실 400ms (현실 4초 = 게임 10분). arm9 0x0207AE48이 OS 틱 차이를 ms로 바꿔(×64 ÷ 33514) 쌓고
 * 시간 표 0x020C7F6C의 +0x10 = 400으로 나눠 흐른 분을 낸다 (2026-12-28 확인, 형규 지정으로 적용 — 예전 웹판은 현실 8초 = 게임 10분).
 */
export const MINUTES_PER_SECOND = 10 / 4;
/**
 * 실제 0.8초마다 게임 2분을 한 번에 진행한다(내부 돌봄 계산은 1분씩). 화면 시계는 예전처럼 10분 단위로 보인다.
 * 예전 10분 묶음에서는 HP 회복이 10초마다 한 번에 보여 형규 지시(2026-11-22)로 2분으로 줄였다.
 */
export const CLOCK_STEP_MINUTES = 2;
/** 새 게임 시작 시각 7:00 (원본 부팅 0x2001038이 시계를 하루 시작 [0x210E034+0x24] = 7×60으로 둔다, 2026-12-29 확인. 예전 웹판 8:00) */
export const START_CLOCK = 7 * 60;

export function dateOf(clock: number) {
  const dayIndex = Math.floor(clock / MIN_PER_DAY);
  const year = Math.floor(dayIndex / (DAYS_PER_SEASON * 4)) + 1;
  const season = Math.floor(dayIndex / DAYS_PER_SEASON) % 4;
  const day = (dayIndex % DAYS_PER_SEASON) + 1;
  const hour = Math.floor((clock % MIN_PER_DAY) / 60);
  const minute = clock % 60;
  return { dayIndex, year, season, seasonName: SEASONS[season], day, hour, minute };
}

// ---------- 케이지 ----------
export interface Cage {
  id: string;
  price: number;
  minRank: number;
  capacity: number;
  up?: StatKey2[];
  down?: StatKey2[];
  apUp?: ApKey[];
  apDown?: ApKey[];
  rest?: boolean;
  /** 원작 번호 (0은 이 게임에만 있는 자유 활동 구역) */
  no: number;
  /** 원본 결과표가 없는 시설에서만 쓰는 임시 훈련 배수 */
  gain?: number;
  /** 먹이·배설물을 알아서 처리 (동물원·목장) */
  autoCare?: boolean;
  /** 훈련 한 번에 늘어나는 배틀 수 (링) */
  battleUp?: number;
  /** 올려 주는 내성 (규칙 미구현) */
  resist?: string;
  /** 위키에 표가 없어 이 프로젝트에서 채워 넣은 케이지 */
  supplemental?: boolean;
  /** 조그레스 케이지 (웹판, docs/jogress.md): 훈련 없음, 좁은 케이지 스트레스 판정 제외 */
  jogress?: boolean;
}
type StatKey2 = keyof Stats;

// 케이지: 이름·순서·효과는 원작 글(txt_list487~566), 정원은 아래 실행 코드 추출값을 우선한다.
//   no는 원작 번호이자 그림 번호(root/training/field_cmNN_01).
// 사는 값·해금은 원본 아이템 표 cage-shop.txt(care.ts cagePrice·cageUnlocked)를 쓴다. price·minRank는 표에 없는 기본 케이지용.
// 미니 숲·미니 얼음·미니 공장은 원작 글과 그림만 남고 시설 표(ARM9 0xC81E0, 37종)에 없어 2026-11-29에 뺐다. 훈련은 training.ts의 원본 결과표가 우선하며,
// up/apUp은 시설 분류·표시용, gain/down/apDown은 원본 표에 없는 시설의 임시 대체에만 사용.
// 내성(빛·열·추위·천둥·어둠) 시설은 원본처럼 해금 조건을 채우면 판다(2026-11-29, 형규 지정). 대기실(28)·덮개(29)는 설명이 없어 뺐다.
/**
 * 비활성 시설 (형규 지정 2026-12-09: 원작 시설 표에 없어 게임에서는 쓰지 않지만 나중에 넣을 수 있게 정의를 남긴다).
 * 원작 글(txt_list)과 그림(root/training/field_cmNN_01)만 있다. 다시 넣으려면 CAGES로 옮기고
 * care.ts REMOVED_CAGES(옛 저장 환불)에서 빼며, 효과는 원본 결과표가 없으므로 웹판 값으로 정한다(아래는 2026-11-29 이전 웹판 임시 값).
 */
export const DISABLED_CAGES: Cage[] = [
  { id: '미니 숲', no: 33, price: 400, minRank: 1, capacity: 2, apUp: ['벌레풀'], apDown: ['기계'] },
  { id: '미니 얼음', no: 36, price: 0, minRank: 99, capacity: 2, resist: '추위' },
  { id: '미니 공장', no: 38, price: 400, minRank: 1, capacity: 2, apUp: ['기계'], apDown: ['벌레풀'] },
  // 원작에는 있는 시설(원본 시설 표 30번)이지만 운동장과 겹쳐 뺐다 (형규 지정 2027-01-02, 0.78.1)
  { id: '미니 운동장', no: 30, price: 0, minRank: 1, capacity: 2, up: ['hp'], down: ['tp'] },
];
/** 조그레스 케이지 값 (형규 지정 2026-12-30: 50만 ฿. 예전 2026-12-15 100만 ฿) */
export const JOGRESS_CAGE_PRICE = 500_000;
export const CAGES: Cage[] = [
  { id: '기본 케이지', no: 0, price: 0, minRank: 1, capacity: 30 }, // 정원 30 (웹판, 형규 지정 2027-01-02. 예전 99 = 제한 없음)
  { id: '공터', no: 1, price: 0, minRank: 1, capacity: 2, up: ['def'], down: ['atk'] },
  { id: '운동장', no: 2, price: 2000, minRank: 3, capacity: 6, up: ['hp'], gain: 2 },
  { id: '경기장', no: 3, price: 4500, minRank: 5, capacity: 10, up: ['spd'], gain: 2 },
  { id: '도장', no: 4, price: 2000, minRank: 3, capacity: 6, up: ['tp'], gain: 2 },
  { id: '체육관', no: 5, price: 3000, minRank: 4, capacity: 8, up: ['atk'], gain: 2 },
  { id: '연구소', no: 6, price: 3000, minRank: 4, capacity: 8, apUp: ['데이터'], gain: 2 },
  { id: '화산', no: 7, price: 3000, minRank: 4, capacity: 8, apUp: ['용'], gain: 2 },
  { id: '초원', no: 8, price: 2000, minRank: 3, capacity: 6, apUp: ['짐승'], gain: 2 },
  { id: '해변', no: 9, price: 3000, minRank: 4, capacity: 8, apUp: ['물'], gain: 2 },
  { id: '고산', no: 10, price: 3000, minRank: 4, capacity: 8, apUp: ['새'], gain: 2 },
  { id: '숲', no: 11, price: 2000, minRank: 3, capacity: 6, apUp: ['벌레풀'], gain: 2 },
  { id: '정글', no: 12, price: 2000, minRank: 3, capacity: 6, apUp: ['벌레풀'], gain: 2 },
  { id: '신전', no: 13, price: 0, minRank: 99, capacity: 6, resist: '빛' },
  { id: '묘지', no: 14, price: 2000, minRank: 3, capacity: 6, apUp: ['암흑'], gain: 2 },
  { id: '공장', no: 15, price: 2000, minRank: 3, capacity: 6, apUp: ['기계'], gain: 2 },
  { id: '미니 양호실', no: 16, price: 0, minRank: 1, capacity: 2, rest: true },
  { id: '병원', no: 17, price: 2000, minRank: 3, capacity: 6, apUp: ['백신'], gain: 2 },
  { id: '화원', no: 18, price: 1200, minRank: 2, capacity: 4, apUp: ['성'], gain: 2 },
  { id: '온천', no: 19, price: 3500, minRank: 4, capacity: 8, rest: true },
  { id: '사막', no: 20, price: 0, minRank: 99, capacity: 6, resist: '열' },
  { id: '얼음', no: 21, price: 0, minRank: 99, capacity: 8, resist: '추위' },
  { id: '발전소', no: 22, price: 0, minRank: 99, capacity: 6, resist: '천둥' },
  { id: '가스실', no: 23, price: 1200, minRank: 2, capacity: 4, apUp: ['바이러스'], gain: 2 },
  { id: '절', no: 24, price: 400, minRank: 1, capacity: 2, up: ['int'] },
  { id: '동물원', no: 25, price: 1500, minRank: 2, capacity: 4, autoCare: true },
  { id: '목장', no: 26, price: 4000, minRank: 4, capacity: 8, autoCare: true },
  { id: '링', no: 27, price: 2500, minRank: 3, capacity: 6, battleUp: 1 },
  { id: '양호실', no: 31, price: 2000, minRank: 3, capacity: 4, rest: true },
  { id: '미니 화원', no: 32, price: 400, minRank: 1, capacity: 2, apUp: ['성'], apDown: ['암흑'] },
  { id: '미니 체육관', no: 34, price: 300, minRank: 1, capacity: 2, up: ['atk'], down: ['def'] },
  { id: '미니 화산', no: 35, price: 400, minRank: 1, capacity: 2, apUp: ['용'], apDown: ['짐승'] },
  { id: '미니 고산', no: 37, price: 400, minRank: 1, capacity: 2, apUp: ['새'], apDown: ['물'] },
  { id: '미니 해변', no: 39, price: 400, minRank: 1, capacity: 2, apUp: ['물'], apDown: ['새'] },
  { id: '동굴', no: 40, price: 0, minRank: 99, capacity: 2, resist: '어둠' },
  // 웹판 조그레스 케이지 (원작에 없음, docs/jogress.md): 정원 2·훈련 없음. 챔피언십 예선 첫 우승으로 해금, 값 500,000 ฿(형규 지정 2026-12-30. 예전: 본선 첫 우승·1,000,000 ฿)
  { id: '조그레스 케이지', no: 100, price: JOGRESS_CAGE_PRICE, minRank: 99, capacity: 2, jogress: true },
];
// 원본 실행 코드의 popcount(시설 마스크)×2 정원을 적용한다. 도움말과 다른 동물원/양호실은 코드 우선.
// 원본 표에 없는33/36/38은 도움말2를 유지한다. 기본 케이지(no0)는 이번 수정 제외.
for(const cage of CAGES){const original=(cageCapacity as Record<string,number>)[String(cage.no)];if(original!==undefined)cage.capacity=original;}
/** 원본 시설 표에 있는 시설인가 (정원 = 모양 칸 수 × 2를 원본에서 가져온 시설) */
export const hasOriginalCapacity = (cage: Pick<Cage, 'no'>) => (cageCapacity as Record<string, number>)[String(cage.no)] !== undefined;
/** 예전 임시 케이지 이름 → 원작 이름 (저장 데이터 이전용) */
export const CAGE_RENAMES: Record<string, string> = {
  '미니 수영장': '미니 해변',
  '미니 새장': '미니 고산',
  '미니 묘지': '묘지',
  '백신 연구실': '병원',
  '데이터 연구실': '연구소',
  '바이러스 연구실': '가스실',
};
// 훈련 여부와 동작을 매 프레임 확인하므로 시설 표는 한 번만 색인한다.
const cageById = new Map(CAGES.map(c => [c.id, c]));
export const getCage = (id: string) => cageById.get(id) ?? CAGES[0];
// 원작 시작 소지: 공터·운동장·미니 양호실(아이템 표 '처음 가진 수'). 기본 케이지는 웹판. 처음 배치는 기본 케이지·미니 양호실·운동장(형규 지정 2027-01-02)
export const START_CAGES = ['기본 케이지', '미니 양호실', '공터', '운동장'];

// ---------- 사냥터 ----------
// 사냥터 이름·순서: GameFAQs Digimon World Championship FAQ(영문판 14곳 + 잉카 유적)와
// 나무위키 진화 목록의 출현 장소 칸(한글 이름)을 맞춘 것. 출현 디지몬은 src/data/habitats.txt.
// minRank·fee·needTitle은 원본 사냥터 표(arm9 0x020C8A78, 0x24바이트×16: +0x18 입장료, +0x1C 조건 종류 1 랭크·2 타이틀, +0x20 값)와
// 16곳 모두 같다(2026-12-24 대조, 랭크 값은 0부터라 +1). 잉카 유적 랭크 9 = 챔프.
export interface Field {
  id: string;
  minRank: number;
  fee: number;
  /** 이 타이틀을 따야 열린다 (타이틀 id) */
  needTitle?: string;
  /** [이름, 출현 계절(봄여가겨) + '밤'/'낮'(그 시간대에만) + '드묾'(낮은 확률)] */
  spawns: [string, string][];
}
// 입장료와 해금 조건은 원본 실행 코드의 사냥터 표 값이다 (arm9.bin 0xC8A84, 36바이트씩 16곳:
//   +12 아래 16비트 입장료, +16 해금 종류(0 처음, 1 랭크, 2 타이틀), +20 해금 값 — 아이템 표와 같은 형식).
//   랭크 값 1~8은 이 게임의 랭크 2~9(블루~챔프), 타이틀 값은 타이틀 매치 번호.
const FIELD_LIST: Omit<Field, 'spawns'>[] = [
  { id: '다이나 초원', minRank: 1, fee: 0 },
  { id: '대초원', minRank: 4, fee: 300 },
  { id: '모쥬라의 숲', minRank: 2, fee: 50 },
  { id: '부츠 정글', minRank: 1, fee: 230, needTitle: 'm46' },
  { id: '미끌미끌 늪', minRank: 2, fee: 0 },
  { id: '파도치는 해변', minRank: 5, fee: 500 },
  { id: '암반 계곡', minRank: 4, fee: 450 },
  { id: '크롬 광산', minRank: 5, fee: 830 },
  { id: '기계 공장', minRank: 1, fee: 1000, needTitle: 'm45' },
  { id: '하수도', minRank: 3, fee: 110 },
  { id: '눈의 왕국', minRank: 1, fee: 1200, needTitle: 'm7' },
  { id: '바위산', minRank: 6, fee: 600 },
  { id: '용암지대', minRank: 7, fee: 1350 },
  { id: '이글이글 사막', minRank: 3, fee: 300 },
  { id: '오아시스', minRank: 7, fee: 2800 },
  { id: '잉카 유적', minRank: 9, fee: 4000 },
];

/** habitats.txt: `이름|장소:계절, 장소:계절` */
export function parseHabitats(text: string): Record<string, [string, string][]> {
  const out: Record<string, [string, string][]> = {};
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim() || line.startsWith('#')) continue;
    const [name, rest] = line.split('|');
    for (const part of rest.split(',')) {
      const [place, when] = part.split(':').map((x) => x.trim());
      if (!place || !when) continue;
      (out[place] ??= []).push([name.trim(), when]);
    }
  }
  return out;
}

const HABITATS = parseHabitats(habitatRaw);
export const FIELDS: Field[] = FIELD_LIST.map((f) => ({ ...f, spawns: HABITATS[f.id] ?? [] }));
export const SEASON_CODE = ['봄', '여', '가', '겨'];

// ---------- 케이지 레벨 업 (원본 아이템 표 분류 3, tools/extract_shop.py → cage-shop.txt) ----------
/** 이름 → 원본 상점 값. levelPrice는 레벨 업 기준 값 */
export const CAGE_SHOP: Record<string, { type: number; buy: number; levelPrice: number; unlockKind: number; unlockValue: number }> = {};
/** 랭크 줄(0~8)별 '최대 레벨 칸'. 다음 레벨이 이 값보다 작아야 한다 */
export let CAGE_LEVEL_ROWS: number[] = [];
for (const line of cageShopRaw.split(/\r?\n/)) {
  if (line.startsWith('#max|')) CAGE_LEVEL_ROWS = line.slice(5).split(',').map(Number);
  if (!line.trim() || line.startsWith('#')) continue;
  const [name, type, buy, levelPrice, unlockKind, unlockValue] = line.split('|');
  CAGE_SHOP[name] = { type: Number(type), buy: Number(buy), levelPrice: Number(levelPrice), unlockKind: Number(unlockKind), unlockValue: Number(unlockValue) };
}
/** 레벨별 훈련 배율 (원본 시설 모드 1·2 = 표 0x209FC14·0x209FC84: 결과 22항목 ×2·×3, 부가 명령은 HP만 ×2·×3) */
export const CAGE_LEVEL_FACTOR = [1, 2, 3];
export const CAGE_LEVEL_SIDE_FACTOR = [[1, 1, 1, 1, 1, 1], [1, 2, 1, 1, 1, 1], [1, 3, 1, 1, 1, 1]];

