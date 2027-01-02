// 사냥 규칙. 화면(web/game.js)은 이 함수들의 결과만 보고 그린다.
//
// 플레이 영상으로 확인한 것
// - 로프로 디지몬을 둘러싸 당기면 HP가 깎이고, HP를 다 깎아야 포획된다. 강한 개체는 여러 번 둘러야 한다.
// - 초반 로프로는 유년기만 잡힌다. 랭크가 오르며 성장기·성숙기·완전체 로프가 열린다 (완전체까지는 형규 원작 확인).
// - 와이어를 깔아 길을 막을 수 있고, 맞은 디지몬은 맵 밖·동굴로 도망간다.
// - 용량이 가득 차면 잡을 수 없다 ('용량이 가득 찼습니다').
// 출현표: 원본 arm9 사냥 출현 표(src/data/hunt-spawns.txt — 사냥터·밤낮·계절마다 마릿수와 디지몬별 가중치 1~4, 2026-12-06).
// 웹판 추가 디지몬만 habitats.txt(형규 지정 장소)에서 가중치 2(드묾 1)로 더한다. 성숙기·완전체는 그 단계 로프가 있어야 잡힌다.
// 야생 체력: 출현할 때 만든 개체의 HP 능력치(원본, 2026-12-24 — 예전 임시 '세대별 1~5칸'은 없앰). wildHp 참고.
import { huntNightAt } from './hunt-gate';
import { dateOf, FIELDS, getSpecies, isAddedDigimon, originalSpecies, SEASON_CODE, typicalStats, type Field } from './data';
import spawnRaw from '../data/hunt-spawns.txt?raw';
import { rankName, tamerRank, hasFreeTicket, TITLES } from './titles';
import shopRaw from '../data/shop.txt?raw';
import type { Digimon, Personality, SaveData } from './types';
import { speciesPersonalities } from './support-skills';

/** 사냥 가능한 시간: 08:00 ~ 22:00 (22시 이후 불가는 원작, 시작 시각은 영상 화면 08:00 기준) */
export const HUNT_OPEN_HOUR = 8;
export const HUNT_CLOSE_HOUR = 22;
/** 한 사냥터에 동시에 나오는 야생 디지몬 수 (예전 임시 값, 원본 표가 없을 때만) */
export const WILD_COUNT = 5;
/** 원본 표가 없는 사냥터의 동시 출현 수(예전 임시 값). 원본 표가 있으면 huntWildCount */
export const HUNT_WILD_COUNT = 10;
/** 웹판 추가 디지몬의 가중치(원본 가중치 1~4 사이): 보통 2, '드묾' 1 */
export const ADDED_SPAWN_WEIGHT = 2;
export const ADDED_RARE_WEIGHT = 1;
/**
 * 웹판 추가 디지몬의 출현을 2/3로 (형규 지정 2026-12-28: 원작 종보다 흔했음). 사냥을 시작할 때 종마다 3번에 2번만 이번 출현 목록에 넣고(rollHuntSpawns),
 * 사냥 중 빈자리를 채우는 pickWild는 가중치 × 2/3로 고른다. 가중치·잡은 횟수 보정은 그대로
 */
export const ADDED_SPAWN_ACCEPT = 2 / 3;

// ---------- 원본 사냥 출현 표 (arm9 0x020CBA20, tools/extract_hunt_spawns.py) ----------
// 사냥터 16 × 낮/밤 × 계절 4. 마릿수 = 사냥을 시작할 때 지도에 놓는 야생 디지몬 수(6~12),
// 고르기 = 가중치만큼 늘어놓은 목록에서 하나 (overlay9_0 0x0211DAE0~0x0211DD60, 0x0211EEA4)
export interface SpawnEntry { name: string; weight: number; /** 뽑혔을 때 실제로 놓을 확률 (웹판 추가 디지몬 2/3, 없으면 1) */ accept?: number }
export interface SpawnTable { count: number; entries: SpawnEntry[] }
export const SPAWN_TABLES: Record<string, SpawnTable[][]> = {};
const SPAWN_SEASONS = ['봄', '여름', '가을', '겨울'];
for (const line of spawnRaw.split(/\r?\n/)) {
  if (!line.trim() || line.startsWith('#')) continue;
  const [field, night, season, count, list] = line.split('|');
  const t = (SPAWN_TABLES[field] ??= [[], []]);
  t[Number(night)][SPAWN_SEASONS.indexOf(season)] = {
    count: Number(count),
    entries: list.split(',').map((x) => { const [name, w] = x.split(':'); return { name, weight: Number(w) }; }),
  };
}
/** 이 사냥터·밤낮·계절에 나오는 디지몬과 가중치. 웹판 추가 디지몬(habitats.txt)을 더한다 */
/**
 * 잡은 횟수 보정 (원본 overlay9_0 0x0211EEA4, 2026-12-06 확인).
 *  - 사냥터마다 종 목록(arm9 0x020A09F0, 그 사냥터 출현 표에 나오는 종과 같음)에 맞춘 카운터(RAM 0x0210E4EC~, arm9 0x020CB9E0 포인터 표)가 있다.
 *  - 사냥을 마칠 때 잡은 디지몬마다 그 사냥터의 그 종 카운터 +1, 8에서 멈춘다(0x0211CAD4~0x0211CB18). 줄어드는 곳은 없다(새 게임에서 0).
 *    저장 파일에 4비트씩 들어간다(저장 0x02071D78, 불러오기 0x0207A150).
 *  - 출현 목록을 펼칠 때 가중치에서 (카운터 >> 1)을 빼고, 0 이하면 0(그 종은 안 나옴). 그래서 같은 종을 많이 잡을수록 그 사냥터에서 덜 나온다.
 * 웹판: 잡는 순간 센다(원본은 사냥을 마칠 때 한 번에). 웹판 추가 디지몬에도 같은 보정을 쓴다.
 */
export const HUNT_CATCH_MAX = 8;
export type HuntCatches = Record<string, number>;
export function recordHuntCatch(save: SaveData, fieldId: string, name: string): SaveData {
  const all = save.huntCatches ?? {}, here = all[fieldId] ?? {};
  return { ...save, huntCatches: { ...all, [fieldId]: { ...here, [name]: Math.min(HUNT_CATCH_MAX, (here[name] ?? 0) + 1) } } };
}
export function huntSpawnTable(field: Field, clock: number, night = huntNightAt(field.id, dateOf(clock).hour), catches: HuntCatches = {}): SpawnTable {
  const { season } = dateOf(clock);
  const code = SEASON_CODE[season];
  const base = SPAWN_TABLES[field.id]?.[night ? 1 : 0]?.[season];
  const here = field.spawns.filter(([n, w]) => (!base || isAddedDigimon(n)) && w.includes(code) && !(w.includes('밤') && !night) && !(w.includes('낮') && night));
  const extra: SpawnEntry[] = [];
  for (const [name, w] of here) if (!extra.some((e) => e.name === name)) extra.push({ name, weight: w.includes('드묾') ? ADDED_RARE_WEIGHT : ADDED_SPAWN_WEIGHT, accept: ADDED_SPAWN_ACCEPT });
  const entries = [...(base?.entries ?? []), ...extra].map((e) => ({ ...e, weight: Math.max(0, e.weight - ((catches[e.name] ?? 0) >> 1)) }));
  return { count: base?.count ?? HUNT_WILD_COUNT, entries };
}
/** 사냥을 시작할 때 지도에 놓는 야생 디지몬 수 (원본 표의 마릿수) */
export function huntWildCount(field: Field, clock: number, night?: boolean): number {
  return huntSpawnTable(field, clock, night).count;
}

export interface HuntField extends Field {
  open: boolean;
  /** 랭크·타이틀 조건을 채웠는지. 원작 지구본은 이것만 보고 표식을 만든다(overlay12 0x021126F4) */
  unlocked: boolean;
  reason?: string;
}

export function huntFields(save: SaveData): HuntField[] {
  const rank = tamerRank(save), free = hasFreeTicket(save);
  return FIELDS.map((f) => {
    if (rank < f.minRank) return { ...f, open: false, unlocked: false, reason: `${rankName(f.minRank)}부터 열림` };
    if (f.needTitle && !save.titles.includes(f.needTitle)) return { ...f, open: false, unlocked: false, reason: `타이틀 '${TITLES.find((t) => t.id === f.needTitle)?.name}' 획득 시 열림` };
    const p = huntPool(f, save.clock);
    if (!p.babies.length && !p.rookies.length && !p.strong.length) return { ...f, open: false, unlocked: true, reason: '지금은 디지몬이 없음' };
    return { ...f, open: true, unlocked: true };
  }).map((f) => (free && f.fee ? { ...f, fee: 0 } : f));
}

export function canHuntNow(save: SaveData): { ok: boolean; reason?: string } {
  const { hour } = dateOf(save.clock);
  if (hour < HUNT_OPEN_HOUR) return { ok: false, reason: `사냥은 ${HUNT_OPEN_HOUR}시부터 할 수 있어요.` };
  if (hour >= HUNT_CLOSE_HOUR) return { ok: false, reason: '22시 이후에는 사냥할 수 없어요.' };
  return { ok: true };
}

export interface HuntPool {
  /** 유년기I·II */
  babies: string[];
  /** 성장기 */
  rookies: string[];
  /** 성숙기 이상 (로프로 못 잡음) */
  strong: string[];
  /** '드묾' 표시: 원본 가중치가 가장 낮은 1인 디지몬 */
  rare: string[];
}

/**
 * 이 계절·시간대에 이 사냥터에 나오는 디지몬을 세대별로 나눈다.
 * 밤낮은 원작처럼 사냥터마다 지구본 위 해 방향으로 정한다(hunt-gate.ts). 사냥 중에는 출발 때 정한 값을 넘긴다.
 */
export function huntPool(field: Field, clock: number, night = huntNightAt(field.id, dateOf(clock).hour)): HuntPool {
  const entries = huntSpawnTable(field, clock, night).entries;
  const names = [...new Set(entries.map((e) => e.name))];
  const by = (ok: (stage: number) => boolean) => names.filter((n) => ok(getSpecies(n).stage));
  return {
    babies: by((s) => s <= 2),
    rookies: by((s) => s === 3),
    strong: by((s) => s >= 4),
    rare: [...new Set(entries.filter((e) => e.weight <= 1).map((e) => e.name))],
  };
}

/** 사냥터에 새로 나타날 디지몬: 원본처럼 가중치만큼 늘어놓은 목록에서 하나. 나올 디지몬이 없으면 null */
export function pickWild(field: Field, clock: number, rng: () => number, night?: boolean, catches: HuntCatches = {}): string | null {
  const entries = huntSpawnTable(field, clock, night ?? huntNightAt(field.id, dateOf(clock).hour), catches).entries.filter((e) => e.weight > 0);
  const eff = (e: SpawnEntry) => e.weight * (e.accept ?? 1);
  const total = entries.reduce((n, e) => n + eff(e), 0);
  if (!total) return null;
  let r = rng() * total;
  for (const e of entries) if ((r -= eff(e)) < 0) return e.name;
  return entries[entries.length - 1].name;
}

/**
 * 사냥을 시작할 때 놓는 야생 디지몬 (원본 overlay9_0 0x0211DAE0~0x0211DFF0, 2026-12-06 확인).
 *  - 출현 목록을 가중치만큼 늘어놓은 칸 목록에서 하나를 고른다. 이번 사냥에서 이미 고른 칸은 다시 고르지 않는다
 *    (같은 칸이 나오면 다시 뽑기, 뽑기 횟수가 100번을 넘으면 그때부터는 겹쳐도 놓는다). 그래서 가중치 3인 종은 처음에 많아야 3마리다.
 *  - 푸치몬(원본 종 번호 0x13)은 뽑혀도 10번에 1번(난수 % 10 = 7)만 놓는다.
 *  - 한 마리를 놓은 뒤 3번에 1번(난수 % 3 = 0), 아직 마릿수가 덜 찼고 푸치몬이 아니면 같은 종을 한 마리 더 놓고 마릿수도 1 늘린다(무리).
 *  - 특별 출현(special): 세이브 +0x28 칸이 이 사냥터와 맞으면 그 종을 칸 목록 끝에 하나 더한다(첫 번째로 맞는 칸만). 뽑히면 specialAt에 표시.
 *  - 놓아준 디지몬이 나오는 사냥이면(placed = 1) 그 한 마리가 마릿수 하나를 먼저 차지한다(원본 [sp+0x38] = 1).
 * 마지막 마릿수(무리로 늘어난 수)를 함께 돌려준다. 웹판은 사냥 중 빈자리를 pickWild로 다시 채운다(웹판).
 */
export const HUNT_PAIR_CHANCE = 3;
const PETIMON = '푸치몬';
export function rollHuntSpawns(field: Field, clock: number, rng: () => number, night?: boolean, catches: HuntCatches = {}, special?: string, placed = 0): { names: string[]; count: number; specialAt?: number } {
  const table = huntSpawnTable(field, clock, night ?? huntNightAt(field.id, dateOf(clock).hour), catches);
  // 웹판 추가 디지몬은 이번 사냥 출현 목록에 3번에 2번만 들어간다 (형규 지정 2026-12-28). 칸을 다 쓰면 겹쳐 놓는 원본 규칙 때문에
  // 뽑을 때마다 거르면 칸이 적은 사냥터에선 결국 다 나오므로, 사냥마다 목록에 넣을지를 먼저 정한다
  const pool = table.entries.filter((e) => e.accept === undefined || rng() < e.accept).flatMap((e) => Array<string>(e.weight).fill(e.name));
  const specialSlot = special ? pool.push(special) - 1 : -1;
  const names: string[] = [];
  let specialAt: number | undefined;
  if (!pool.length) return { names, count: 0 };
  const used = new Set<number>();
  let count = table.count;
  for (let tries = 0; names.length + placed < count; tries++) {
    const at = Math.floor(rng() * pool.length) % pool.length;
    if (used.has(at) && tries < 100) continue;
    const name = pool[at];
    if (at !== specialSlot && name === PETIMON && Math.floor(rng() * 10) !== 7) continue;
    if (at === specialSlot && specialAt === undefined) specialAt = names.length;
    names.push(name);
    used.add(at);
    if (Math.floor(rng() * HUNT_PAIR_CHANCE) === 0 && names.length + placed < count && name !== PETIMON) {
      names.push(name);
      count += 1;
    }
  }
  return { names, count, specialAt };
}

/**
 * 놓아준 디지몬과 특별 출현 (원본 overlay9_0, 2026-12-06 확인. 동작은 형규가 원작에서 확인: 키우던 디지몬을 놓아주면 사냥터에서 다시 만남).
 *  - 사냥을 시작할 때 놓아준 디지몬 목록(세이브 +0x1C)에 한 마리가 있으면 그 개체(능력치 그대로)를 이번 사냥터에 놓고
 *    칸 3에 이 사냥터를 적는다(0x0211DC1C~0x0211DCDC).
 *  - 사냥을 마칠 때 그 개체를 다시 잡지 않았으면 칸 3을 특별 출현 칸 0~2 중 다음 칸(+0x30, 돌아가며)에 옮긴다(0x0211CB48~0x0211CC74).
 *  - 그 뒤 그 사냥터에서는 특별 출현 칸의 종이 출현 후보에 칸 하나로 더해지고(rollHuntSpawns), 잡으면 칸을 비운다(0x0211C9BC: 종 0xE4·사냥터 0x21).
 *  - 놓아준 개체를 다시 잡거나 특별 출현을 잡으면 잡은 횟수는 세지 않는다(0x0211C9A8·0x0211C9B4 분기).
 * 목록에 넣는 곳(2026-12-16 확인): 사냥을 떠날 때 '맵에 데려갈 디지몬' 1마리를 고르면 0번 칸에 덮어쓰고 개수 1(arm9 0x02057F78·0x02058338,
 * care.ts takeToHunt). 웹판은 여기에 사육장 '놓아주기'(마지막 한 마리 기억, 형규가 처음 정한 기능)도 함께 둔다 — 둘 다 있으면 둘 다 나온다.
 * 원본은 놓아준 개체가 그 사냥에서 안 잡히면 그 종의 잡은 횟수를 2 줄이는 코드가 있으나 종을 0x700으로 가려 비교해 실제로는 맞지 않는다 — 넣지 않음.
 */
export const HUNT_SPECIAL_SLOTS = 3;
export interface HuntStart { save: SaveData; names: string[]; count: number; released: Digimon[]; special: { slot: number; at: number } | null }
/** 사육장에서 놓아준 디지몬이 사냥에 나올 확률(웹판, 형규 지정 2026-12-16 — 형규 기억으로 원작 약 4%) */
export const HUNT_RELEASED_CHANCE = 0.04;
/**
 * taken: 이번에 데려간 디지몬(이미 사육장에서 뺀 것, care.ts takeToHunt) — 늘 이 사냥터에 놓는다.
 * 사육장에서 놓아준 디지몬 기록(huntReleasedList, 최대 3)은 저마다 4% 확률로 이 사냥터에 나오고, 나오면 기록에서 빠진다.
 */
export function startHuntSpawns(save: SaveData, field: Field, clock: number, rng: () => number, night?: boolean, taken: Digimon | null = null): HuntStart {
  const list = save.huntReleasedList ?? [];
  const appear = list.filter(() => rng() < HUNT_RELEASED_CHANCE);
  const released = [...appear, taken].filter((d): d is Digimon => !!d);
  const specials = save.huntSpecials ?? [];
  const slot = specials.findIndex((x) => x?.field === field.id);
  const r = rollHuntSpawns(field, clock, rng, night, save.huntCatches?.[field.id] ?? {}, slot >= 0 ? specials[slot]!.speciesId : undefined, released.length);
  return { save: appear.length ? { ...save, huntReleasedList: list.filter((d) => !appear.includes(d)) } : save, names: r.names, count: r.count, released,
    special: slot >= 0 && r.specialAt !== undefined ? { slot, at: r.specialAt } : null };
}
/** 사냥을 마칠 때 (원본 0x0211C060~0x0211CC74). caught: 잡은 디지몬마다 어떤 출현이었는지(놓아준 개체는 uid로 구분) */
export interface HuntCaught { speciesId: string; kind: 'normal' | 'released' | 'special'; slot?: number; uid?: number }
export function finishHunt(save: SaveData, fieldId: string, caught: readonly HuntCaught[], released: readonly Digimon[] | Digimon | null): SaveData {
  let next = save;
  const specials = [...(save.huntSpecials ?? [null, null, null])];
  for (const c of caught) {
    if (c.kind === 'normal') next = recordHuntCatch(next, fieldId, c.speciesId);
    else if (c.kind === 'special' && c.slot !== undefined) specials[c.slot] = null;
  }
  let at = save.huntSpecialNext ?? 0;
  const list = Array.isArray(released) ? released : released ? [released as Digimon] : [];
  for (const d of list) {
    const back = caught.some((c) => c.kind === 'released' && (c.uid === undefined ? c.speciesId === d.speciesId : c.uid === d.uid));
    if (back) continue;
    specials[at] = { field: fieldId, speciesId: d.speciesId };
    at = (at + 1) % HUNT_SPECIAL_SLOTS;
  }
  return { ...next, huntSpecials: specials, huntSpecialNext: at };
}

/**
 * 로프 12종 (원작 텍스트 txt_list #338~349 이름, #384~395 '○○용의 로프. 내구력 N').
 * 원작 도움말(help #89): 로프는 묶어서 대미지를 주고, 끊어져도 몇 번이고 다시 쓸 수 있으며
 * 내구력이 높을수록 끊어질 위험이 적다. 랭크가 오르면 상점에 열린다(형규 확인, 최대 완전체).
 * 가격·열리는 조건은 원본 상점 표, 게이지·체력 감소는 원본 로프 표(아래). 내구력 숫자는 설명 글에만 있고 코드는 읽지 않는다(2026-12-25 확인).
 */
export interface Rope {
  id: string;
  name: string;
  /** 이 로프로 잡을 수 있는 가장 높은 세대 */
  maxStage: number;
  /** 원작 내구력 */
  durability: number;
  price: number;
  minRank: number;
}
const ROPE_FAMILIES = [
  { key: 'digi', name: '디지 로프', maxStage: 2, durability: [10, 15, 20], price: [0, 300, 600], minRank: 1 },
  { key: 'hard', name: '하드 로프', maxStage: 3, durability: [32, 44, 56], price: [1500, 2200, 3000], minRank: 2 },
  { key: 'clone', name: '클론 로프', maxStage: 4, durability: [60, 80, 100], price: [3000, 4000, 5000], minRank: 4 },
  { key: 'ultima', name: '알테마 로프', maxStage: 5, durability: [150, 150, 250], price: [6000, 7000, 9000], minRank: 6 },
];
const GREEK = ['α', 'β', 'γ'];
export const ROPES: Rope[] = ROPE_FAMILIES.flatMap((f) =>
  GREEK.map((g, i) => ({ id: `${f.key}${i + 1}`, name: `${f.name}${g}`, maxStage: f.maxStage, durability: f.durability[i], price: f.price[i], minRank: f.minRank })),
);
export const START_ROPE = 'digi1';

export function ropeOf(id: string | undefined): Rope {
  return ROPES.find((r) => r.id === id) ?? ROPES[0];
}

/** 가진 로프 중 가장 좋은 것 (높은 세대, 같으면 높은 내구력) */
export function bestRope(ids: string[]): string {
  const own = ROPES.filter((r) => ids.includes(r.id));
  own.sort((a, b) => b.maxStage - a.maxStage || b.durability - a.durability);
  return own[0]?.id ?? START_ROPE;
}

/** 이 디지몬을 잡으려면 필요한 로프 계열 이름 (없으면 null = 궁극체) */
export function ropeFor(speciesId: string): { name: string } | null {
  const stage = getSpecies(speciesId).stage;
  const f = ROPE_FAMILIES.find((x) => x.maxStage >= stage);
  return f ? { name: f.name } : null;
}

/**
 * 야생 디지몬의 체력 = 그 개체의 HP 능력치 (원본, 형규 지정 2026-12-24 — 예전 웹판 임시 '세대 1~5칸'은 없앰).
 *  - 원본 사냥 overlay9_0 0x211DD18~0x211DDE4: 출현 표에서 종을 고른 뒤 새 디지몬 생성(arm9 0x206159C, 성격 −1 = 무작위)과
 *    사냥 개체 보정(0x20620D8)으로 개체 구조체(0x1C8바이트)를 만든다. HP는 0x2061818에서 +0x50(현재)·+0x58(최대)에 같이 넣는 첫 값.
 *  - 야생 배우 초기화 0x210EEC4가 그 구조체를 +0x110에 물고 HP를 +0x4E8(+0x50)·+0x4EC(+0x58)로 복사한다.
 *  - 잡으면 그 구조체가 그대로 사육장으로 온다. 웹판도 출현 때 newDigimon(…, wild)로 개체를 만들고 잡으면 그 개체를 넣는다.
 * 로프·폭탄·독은 최대치 비율로 깎으므로 걸리는 시간은 그대로이고, 기절 회복(초당 12)만 실제 HP 단위가 된다.
 */
export function wildHp(d: { stats: { hp: number } }): number {
  return Math.max(1, Math.round(d.stats.hp));
}

/**
 * 기절한 야생 디지몬의 회복 (2026-12-16 원본 다시 확인, 형규 지정으로 원작에 맞춤).
 *  - 몸 상태표 0x0212CE70(칸 = 판정·들어감·나감·매 프레임), 두뇌 상태표 0x0212CF48(11 = 기절).
 *  - 회복량: 매 프레임 1/5 확률로 HP +1(평균 초당 12, 0x0210FD3C), 최대치의 8/10에 닿으면 회복을 끝낸다(0x0210FD8C).
 *    원본 야생 체력은 그 개체의 HP 능력치(+0x110 구조체 +0x50/+0x58)이고 웹판도 같은 단위다(wildHp).
 *  - 기절 두뇌는 150프레임(2.5초) 뒤 단계 0 → 1로 넘어가지만(0x02115474) 단계 1은 아무 데서도 읽지 않는다(2026-12-25 확인:
 *    매 프레임 함수가 단계 0일 때만 세고 끝, 판정 함수 0x02114E38도 단계를 보지 않음). 그래도 원작을 해 보면 기절 직후 바로
 *    회복하지 않으므로(형규 확인 2026-12-25) 회복 전 기다림을 둔다. 기다림을 만드는 코드 자리는 아직 못 찾음. 길이는 2.5초였다가 형규 지정으로 5초(2027-01-02).
 *  - 깨어남: 기절 두뇌는 누르기(포획)가 없을 때마다 HP가 최대치의 50% 이상이면 보통 상태(두뇌 1)로 돌아간다(0x021153B8).
 *    원본에 있는 비율 비교는 50%·80%뿐이라 예전 웹판의 10%(비틀거림)·40%(걷기)·80%(뛰어 달아남) 단계는 없앴다.
 *    깨어난 뒤에도 80%까지는 계속 회복하고, 누르기로는 못 잡아 다시 로프를 감아야 한다.
 */
export const WILD_REGEN_PER_SECOND = 12;
/**
 * 로프가 감긴 순간의 놀람 (원본 두뇌 상태 6, 0x02114044): 몸이 7프레임 동안 튀어 오르고(속도 4에서 1씩 줄며 끝나면 절반으로 다시)
 * 끝나자마자 묶인 상태 8로 가서 달아난다. 잠·마비·감전·먹기·달라붙음 등 어떤 상태에 있어도 판정 맨 앞에서 로프 메시지 0x23을 받는다
 * (상태 1·2·3·4·5·7·9·13·14·17·18·19). 그래서 자던 디지몬도 바로 깨어 달아난다.
 */
export const ROPE_STARTLE_LIFT = [3, 5, 6, 8, 9, 10, 0];
export const ROPE_STARTLE_SECONDS = ROPE_STARTLE_LIFT.length / 60;
/** 감긴 뒤 left초가 남았을 때 몸이 떠 있는 높이(px) */
export function ropeStartleLift(left: number): number {
  if (!(left > 0)) return 0;
  const i = Math.floor((ROPE_STARTLE_SECONDS - left) * 60 + 1e-6);
  return ROPE_STARTLE_LIFT[Math.max(0, Math.min(ROPE_STARTLE_LIFT.length - 1, i))];
}
/** 기절 뒤 회복이 시작되기까지 초. 웹판 5초(형규 지정 2027-01-02). 예전 값 2.5초는 원본 기절 두뇌 단계 150프레임에서 가져온 것 */
export const FAINT_RECOVER_DELAY = 5;
export const WILD_WAKE_RATIO = 0.5;
export const WILD_RUN_RATIO = 0.8;
/** 기절 회복 한 번: HP(실제 능력치 단위)가 초당 12씩, 최대치의 80%까지. speciesId는 예전 호출 호환용 */
export function wildRegen(_speciesId: string, hp: number, max: number, dt: number): number {
  const cap = max * WILD_RUN_RATIO;
  if (hp >= cap) return hp;
  return Math.min(cap, hp + WILD_REGEN_PER_SECOND * dt);
}
/** 기절한 뒤 그 비율(0.5 깨어남 · 0.8 회복 끝)에 닿기까지 걸리는 초 (기다리는 시간 포함). max = 그 개체의 최대 HP */
export const faintWakeSeconds = (max: number, ratio = WILD_WAKE_RATIO) => FAINT_RECOVER_DELAY + (max * ratio) / WILD_REGEN_PER_SECOND;

/**
 * 원본 로프 표 arm9.bin 0xC8DCC (40바이트 × 12, 디지α~알테마γ). overlay9_0에서 읽는 곳을 확인했다.
 *  - +4 u8: 로프 게이지 초 (α 6 · β 12 · γ 17, ×60프레임). 0xA798에서 게이지 최대치로 쓴다.
 *  - +16 u16×12: 체력 감소 표. 세대 묶음(유년기 / 성장기 / 성숙기 / 완전체)마다 크기 등급 1·2·3 값 3개.
 *    0xA4E4: 묶인 디지몬의 체력이 최대치에서 0까지 깎이는 프레임 = 값 × (유년기I 3, 그 밖 6). 값 0 = 못 감는다.
 *  - 궁극체는 크기 등급이 0이라 어떤 로프로도 못 잡는다.
 */
const ROPE_HOLD_SECONDS = [6, 12, 17];
const ROPE_DRAIN: Record<string, number[][]> = {
  digi: [[80, 130, 250]],
  hard: [[50, 100, 150], [80, 130, 250]],
  clone: [[50, 50, 50], [50, 100, 150], [80, 130, 250]],
  ultima: [[50, 50, 50], [50, 50, 50], [50, 100, 150], [80, 130, 250]],
};
/**
 * 0x9C28 매 프레임 판정. 거리는 묶인 디지몬과 테이머가 쥔 로프 끝(터치 지점) 사이.
 *  - 40px 미만: 게이지 프레임당 +10 (최대치까지)
 *  - 40~80px: 게이지 −1 (힘 등급 2면 −2), 체력 감소
 *  - 80px 이상: 게이지 −1 (힘 2면 −3), 체력 2배 감소, 디지몬이 로프 끝 쪽으로 프레임당 3.5px 끌려온다
 *  - 160px 넘으면 게이지를 0으로 만들어 바로 끊는다(0x021187C0, 거리² > 160²). 모든 로프가 같다 — 원본 로프 표(0x020C8DCC)에
 *    내구력 칸이 없고 'α·β·γ 차이'는 게이지 길이(6·12·17초)다. 예전 웹판 '100 + 내구력'은 0.49.5에서 없앰(형규 지정 2026-12-25).
 */
export const ROPE_SAFE_DISTANCE = 40;
export const ROPE_PULL_DISTANCE = 80;
export const ROPE_DRAG_SPEED = 3.5 * 60;
/** 로프가 끊기는 거리 (원본 160px 고정, overlay9_0 0x021187C0) */
export const ROPE_SNAP_DISTANCE = 160;
export const ropeSnapDistance = (_save?: Pick<SaveData, 'rope'>) => ROPE_SNAP_DISTANCE;
export const ropeHoldSeconds = (save: Pick<SaveData, 'rope'>) => ROPE_HOLD_SECONDS[(Number(ropeOf(save.rope).id.slice(-1)) || 1) - 1];

/** 이 로프로 체력을 다 깎는 데 걸리는 초 (중간 거리 기준). 0이면 감을 수 없다 */
export function ropeDrainSeconds(save: Pick<SaveData, 'rope'>, speciesId: string): number {
  const sp = getSpecies(speciesId);
  const size = originalSpecies(speciesId)?.ropeSize ?? Math.min(3, Math.max(1, Math.ceil(sp.size / 8)));
  if (!size || sp.stage < 1 || sp.stage > 5) return 0;
  const family = ropeOf(save.rope).id.replace(/\d$/, '');
  const group = Math.max(0, sp.stage - 2);
  const value = ROPE_DRAIN[family]?.[group]?.[size - 1] ?? 0;
  return value ? (value * (sp.stage === 1 ? 3 : 6)) / 60 : 0;
}

/** 감을 수 있으면 1, 없으면 0 (예전 이름 유지) */
export function ropeDamage(save: Pick<SaveData, 'rope'>, speciesId: string): number {
  return ropeDrainSeconds(save, speciesId) > 0 ? 1 : 0;
}

export type RopeZone = 'safe' | 'tense' | 'pull' | 'snap';
/**
 * 로프 한 틱. gauge는 남은 게이지(초), hp는 체력(0이면 기절).
 * 원본 프레임 단위를 초 단위로 바꿨다(프레임당 1 = 초당 1초).
 */
export function ropeTick(save: Pick<SaveData, 'rope'>, speciesId: string, state: { gauge: number; hp: number; max: number; resisting?: boolean }, distance: number, dt: number) {
  const hold = ropeHoldSeconds(save);
  const strong = (originalSpecies(speciesId)?.ropePower ?? 1) === 2;
  const drain = ropeDrainSeconds(save, speciesId);
  let { gauge, hp } = state;
  let zone: RopeZone;
  if (distance > ropeSnapDistance(save)) { zone = 'snap'; gauge = 0; }
  else if (distance < ROPE_SAFE_DISTANCE) { zone = 'safe'; gauge = Math.min(hold, gauge + 10 * dt); }
  else {
    const pull = distance >= ROPE_PULL_DISTANCE;
    zone = pull ? 'pull' : 'tense';
    gauge -= (1 + (strong ? (pull ? 2 : 1) : 0)) * dt;
    // 버티는 중(아래 ropeResistRoll)에 80px 넘게 당기면 끌려오지 않고 게이지가 1 더 준다 (0x021186C4~0x021187BC)
    if (pull && state.resisting) gauge -= dt;
    if (drain) hp = Math.max(0, hp - (state.max * dt * (pull ? 2 : 1)) / drain);
  }
  return { gauge: Math.max(0, gauge), hp, zone, drag: zone === 'pull' && !state.resisting };
}

/**
 * 야생 디지몬 이동 속도 (2026-12-16 원본 확인, overlay9_0 0x02110B7C, 결과는 개체 +0x44 px/프레임).
 *  - 기본 = 종 표 속도 배율(+0x2C, 0.8~1.1) − 0.3 → 0.5~0.8 px/프레임 (30~48 px/초).
 *  - 개체 성격이 종 표 첫째 성격 조건(+0x48)과 같으면 ×1.43, 아니고 둘째(+0x4C)와 같으면 ×2.0.
 *    두 칸은 지원 기술 쌍을 고르는 성격 조건과 같은 칸이다(support-skills.json personalities). 그래서 같은 종이라도
 *    성격에 따라 눈에 띄게 빠른 개체가 있다(최대 1.6 px/프레임 = 96 px/초).
 *  - 이동 방식 1·3(달리기·묶여서 도주)은 ×2(0x02111538). 로프를 쥐고 있는 동안은 로프가 매 프레임 메시지 0x13을 보내
 *    (0x02119424) 디지몬 +0x58 = 1 → 절반(0x021115A4).
 *  - 묶인 디지몬의 방향은 사냥터 .esc 지도(칸마다 도주 방향·0x0F 출구·0x80 다시 나타날 곳)를 따른다(hunt-escape.ts).
 *    웹 사냥 좌표는 원본 지도 픽셀과 같다.
 */
export const WILD_SPEED_BONUS = [1.43, 2.0] as const;
export function wildBaseSpeed(speciesId: string, personality?: Personality | string): number {
  const mult = originalSpecies(speciesId)?.speed || 1;
  const match = personality ? speciesPersonalities(speciesId).indexOf(personality) : -1;
  return (mult - 0.3) * 60 * (match >= 0 ? WILD_SPEED_BONUS[match] ?? 1 : 1);
}
export function boundRunSpeed(speciesId: string, held: boolean, personality?: Personality | string): number {
  return (wildBaseSpeed(speciesId, personality) * 2) / (held ? 2 : 1);
}
/**
 * 평소 돌아다니기 (2026-12-16 원본 확인, overlay9_0 두뇌 1 서 있기 0x0211274C → 2 걷기·3 달리기).
 *  - 서 있는 동안 매 프레임 rand % 50 == 0(1/50, 평균 0.83초)이면 새 목표를 정한다(0x02112CB4).
 *  - 5분의 4는 걷기(기본 속도), 5분의 1은 달리기(×2). 졸릴 때(+0x10C)는 달리지 않는다(0x021130A8).
 *  - 목표는 셋 중 하나(rand % 3): 0 = 아무 방향 64px, 2 = 아무 방향 32px,
 *    1 = 같은 종족(종 표 +0x18 비트)의 다른 디지몬이 96px 안에 있으면 그 곁(±0~31px), 또는 3분의 1 확률로
 *    그 디지몬을 rand(300)프레임 동안 따라 달린다(+0x1E4·+0x1DC). 해당 디지몬이 없으면 움직이지 않는다(웹판).
 *  - 목표 5px 안에 들어오면 다시 서 있기(0x02111EFC).
 */
export const WILD_WANDER_CHANCE = 1 / 50;
export function wildWanderStarts(rng: () => number, dt: number): boolean {
  return rng() < 1 - Math.pow(1 - WILD_WANDER_CHANCE, 60 * dt);
}
export interface WanderPlan<T> { x: number; y: number; run: boolean; follow?: T; left?: number }
export function planWildWander<T extends { x: number; y: number; id: string }>(rng: () => number, self: T, others: T[]): WanderPlan<T> | null {
  let run = Math.floor(rng() * 5) === 0;
  const pick = Math.floor(rng() * 3);
  if (pick !== 1) {
    const a = (Math.floor(rng() * 360) * Math.PI) / 180, r = pick === 0 ? 64 : 32;
    return { x: self.x + Math.cos(a) * r, y: self.y + Math.sin(a) * r, run };
  }
  const tribe = originalSpecies(self.id)?.family;
  let plan: WanderPlan<T> | null = null;
  for (const o of others) {
    if (o === self || !tribe || originalSpecies(o.id)?.family !== tribe || Math.hypot(o.x - self.x, o.y - self.y) >= 96) continue;
    if (Math.floor(rng() * 3) === 0) {
      run = true;
      plan = { x: o.x, y: o.y, run, follow: o, left: Math.floor(rng() * 300) / 60 };
    } else {
      const side = () => (rng() < 0.5 ? 1 : -1);
      plan = { x: o.x + Math.floor(rng() * 32) * side(), y: o.y + Math.floor(rng() * 32) * side(), run };
    }
  }
  return plan;
}

/**
 * 버티기 (원본 0x02114274~0x02114330): 로프를 쥔 동안(메시지 0x13) 매 프레임 1/80 확률로 30 + rand(60)프레임 버틴다.
 * 버티는 동안 80px 넘게 당겨도 끌려오지 않고 게이지가 더 빨리 준다. 쥐고 있지 않을 때는 새로 버티지 않는다.
 * 돌려주는 값 = 새로 버틸 초(0이면 버티지 않음)
 */
export const ROPE_RESIST_CHANCE = 1 / 80;
export function ropeResistRoll(rng: () => number, dt: number): number {
  const chance = 1 - Math.pow(1 - ROPE_RESIST_CHANCE, 60 * dt);
  return rng() < chance ? (30 + Math.floor(rng() * 60)) / 60 : 0;
}

/** 메모리카드 (원작 텍스트 txt_list #430~435: 사냥으로 32G·64G·96G까지 데려올 수 있다). 가격·해금은 아래 원본 아이템 표로 덮어쓴다 */
export const MEMORY_CARDS = [
  { id: 'card32', name: '메모리카드 32', size: 32, price: 0, minRank: 1 },
  { id: 'card64', name: '메모리카드 64', size: 64, price: 1200, minRank: 2 },
  { id: 'card96', name: '메모리카드 96', size: 96, price: 3000, minRank: 4 },
];

/** 와이어 한 묶음 (상점) */
export const WIRE_PACK = { count: 10, price: 100 };

// ---------- 사냥 장비: 샷·고기 ----------
// 이름·위력·효과·'6발' 문구는 원작 글(txt_list 350~361, 368~369번과 설명 396~407, 414~415번).
// 묶음 수만 웹판 편의(한 개 값은 원본 아이템 표 그대로 × 묶음 수). 발사 간격·멈추는 시간·산탄 범위·고기 냄새 거리·고기 양(시간 제한 없음)은 원본.
//   샷은 맞은 디지몬에게 메시지 0x2E(위력, 효과, 샷 내성)를 보내 멈추게만 한다(0x2125ED8 → 0x2111CBC).
export interface Shot {
  id: string;
  name: string;
  /** 원작 위력 */
  power: number;
  effect?: '수면' | '마비';
  /** 한 번에 6발 (범위 공격) */
  spread?: boolean;
  /** 연발 가능 */
  rapid?: boolean;
  price: number;
  minRank: number;
}
const SHOT_FAMILIES: { key: string; name: string; effect?: '수면' | '마비'; spread?: boolean; rapid?: boolean; price: number; minRank: number }[] = [
  { key: 'hand', name: '핸드 건', price: 100, minRank: 1 },
  { key: 'rapid', name: '래피드 건', rapid: true, price: 200, minRank: 2 },
  { key: 'sleep', name: '슬립 라이플', effect: '수면', price: 300, minRank: 2 },
  { key: 'stun', name: '스턴 라이플', effect: '마비', price: 300, minRank: 3 },
  { key: 'shotgun', name: '샷 건', spread: true, price: 500, minRank: 4 },
  { key: 'stunshot', name: '스턴 샷', effect: '마비', spread: true, price: 800, minRank: 5 },
];
export const SHOTS: Shot[] = SHOT_FAMILIES.flatMap((f) =>
  ['α', 'β'].map((g, i) => ({ id: `${f.key}${i + 1}`, name: f.name + g, power: 10 * (i + 1), effect: f.effect, spread: f.spread, rapid: f.rapid, price: f.price * (i + 1), minRank: f.minRank + i })),
);
export const shotOf = (id: string) => SHOTS.find((s) => s.id === id);
/** 한 번 살 때 들어오는 탄 수 (웹판 편의 묶음. 값은 한 발 원본 값 × 10) */
export const SHOT_PACK = 10;
/**
 * 산탄(샷 건·스턴 샷): 한 번에 7발이 누른 곳 ±16px 사각형 안 아무 곳에 하나씩 떨어지고, 발마다 맞은 디지몬에게 멈춤을 더한다
 * (원본 overlay9_0 0x2125C54~0x2125C94: 0~31 난수 − 16, 7회). 화면에는 탄마다 원본 탄 그림이 그 자리에 터진다(web/hunt-equipment.js).
 */
export const SHOT_PELLETS = 7;
export const SHOT_JITTER = 16;
/**
 * 샷에 맞아 멈추는 초 (원본 overlay9_0 0x2111CBC): 샷 내성 등급(종 표 +118, 0은 1) × (위력 1이면 1초, 2면 2초).
 * 멈춰 있는 동안 또 맞으면 더해지고 15초(900프레임)를 넘지 않는다. 샷은 HP를 깎지 않는다(대미지 처리 없음).
 */
export const shotStun = (s: Shot, speciesId?: string) => (speciesId ? itemResist(speciesId, 'shot') : 1) * (s.power / 10);
export const SHOT_STOP_MAX = 15;
/** 효과 없는 샷으로 멈춘 뒤에는 ±128px 안의 아무 곳으로 달아난다 (0x2111D48) */
export const SHOT_SCATTER = 128;
/** 다음 발까지의 초 (원본 overlay9_0 0x2125D08: 보통 30프레임, 연사 5프레임, 산탄 60프레임) */
export const shotCooldown = (s: Shot) => (s.rapid ? 5 / 60 : s.spread ? 1 : 0.5);

export interface Bait {
  id: string;
  name: string;
  /** 냄새가 닿는 거리(px) */
  range: number;
  /** 남아 있는 초 */
  seconds: number;
  price: number;
  minRank: number;
}
// 냄새 거리는 원본 고기 표 +4 (일반 128, 큰 고기 256). 고기는 시간 제한 없이 다 먹힐 때까지 남는다(원본, game.js left: Infinity) — seconds는 쓰지 않는 칸
export const BAITS: Bait[] = [
  { id: 'bait1', name: '일반 고기', range: 128, seconds: 12, price: 150, minRank: 1 },
  { id: 'bait2', name: '큰 고기', range: 256, seconds: 12, price: 400, minRank: 3 },
];
export const baitOf = (id: string) => BAITS.find((b) => b.id === id);
export const BAIT_PACK = 5;
/** 장비 수량 */
export const gearCount = (save: { gear?: Record<string, number> }, id: string) => save.gear?.[id] ?? 0;
/** 장비 하나 쓰기. 없으면 null */
export function useGear<T extends { gear?: Record<string, number> }>(save: T, id: string): T | null {
  const n = gearCount(save, id);
  return n > 0 ? { ...save, gear: { ...save.gear, [id]: n - 1 } } : null;
}

// ---------- 사냥 장비: 와이어·특수 고기·미끼·라이트·폭탄·마인·함정 ----------
// 이름·길이·위력·효과·'밤에만'은 원작 글(txt_list 362~383번, 설명 408~429번).
// 동작 값은 원본(design.md '사냥 장비 동작'·'마인·함정' 줄: 마인 밟힘 상자 MINE_BOX, 함정 걸림 상자 TRAP_BOX, 라이트 81초, 미끼·함정 시간 제한 없음).
// 아래 표의 range·seconds 중 함정·마인 값은 표시용 옛 칸이고 판정에는 쓰지 않는다. pack(묶음 수)만 웹판 편의. 와이어 최대 길이(64·128px)·폭발 반경(96·256px)은 원본.
//   대미지·확률·끌리는 거리는 아래 '사냥 아이템의 원본 효과'(원본 표)를 쓴다. power·range 일부는 원작 글 값으로 표시용이다.
export type GearKind = 'wire' | 'bait' | 'toy' | 'light' | 'bomb' | 'mine' | 'trap';
export type GearEffect = '수면' | '마비' | '독' | '눈가리기';
export interface Gear {
  id: string;
  name: string;
  kind: GearKind;
  power?: number;
  effect?: GearEffect;
  /** 와이어 길이 (원작 수치) */
  length?: number;
  /** 달라붙는 와이어 */
  sticky?: boolean;
  /** 영향 범위(px) */
  range?: number;
  /** 놓여 있는 초 */
  seconds?: number;
  nightOnly?: boolean;
  /** 움직이는 장난감의 속도(px/초) */
  speed?: number;
  /** 함정이 붙잡는 마릿수 */
  holds?: number;
  price: number;
  minRank: number;
  pack: number;
}
export const GEARS: Gear[] = [
  { id: 'wire2', name: '노멀 와이어β', kind: 'wire', length: 48, price: 300, minRank: 2, pack: 5 },
  { id: 'magnet1', name: '마그넷 와이어α', kind: 'wire', length: 24, sticky: true, price: 400, minRank: 2, pack: 5 },
  { id: 'magnet2', name: '마그넷 와이어β', kind: 'wire', length: 48, sticky: true, price: 800, minRank: 4, pack: 5 },
  { id: 'spark1', name: '스파크 와이어α', kind: 'wire', length: 24, power: 10, price: 500, minRank: 3, pack: 5 },
  { id: 'spark2', name: '스파크 와이어β', kind: 'wire', length: 48, power: 20, price: 1000, minRank: 5, pack: 5 },
  { id: 'bait3', name: '독 고기', kind: 'bait', effect: '독', range: 128, seconds: 12, price: 400, minRank: 3, pack: 5 },
  { id: 'bait4', name: '마비 고기', kind: 'bait', effect: '마비', range: 128, seconds: 12, price: 400, minRank: 3, pack: 5 },
  { id: 'toy1', name: '미끼', kind: 'toy', range: 96, seconds: Infinity, speed: 30, price: 300, minRank: 2, pack: 3 },
  { id: 'toy2', name: '미끼EV', kind: 'toy', range: 96, seconds: Infinity, speed: 30, price: 700, minRank: 4, pack: 3 },
  { id: 'light1', name: '옐로우 라이트', kind: 'light', range: 128, seconds: 81, nightOnly: true, price: 400, minRank: 2, pack: 3 },
  { id: 'light2', name: '블루 라이트', kind: 'light', range: 128, seconds: 81, nightOnly: true, price: 800, minRank: 4, pack: 3 },
  { id: 'bomb1', name: '일반 폭탄', kind: 'bomb', power: 40, range: 96, price: 400, minRank: 3, pack: 3 },
  { id: 'bomb2', name: '슬립 폭탄', kind: 'bomb', power: 40, effect: '수면', range: 96, price: 600, minRank: 4, pack: 3 },
  { id: 'bomb3', name: '스턴 폭탄', kind: 'bomb', power: 40, effect: '마비', range: 96, price: 600, minRank: 4, pack: 3 },
  { id: 'bomb4', name: '플래시 폭탄', kind: 'bomb', power: 40, effect: '눈가리기', range: 256, price: 600, minRank: 5, pack: 3 },
  { id: 'mine1', name: '일반 마인', kind: 'mine', power: 50, range: 96, price: 500, minRank: 4, pack: 3 },
  { id: 'mine2', name: '휴즈 마인', kind: 'mine', power: 70, range: 96, price: 900, minRank: 6, pack: 3 },
  { id: 'trap1', name: '디지 캐치', kind: 'trap', range: 30, seconds: 15, holds: 1, price: 600, minRank: 3, pack: 2 },
  { id: 'trap2', name: '디지 프리즌', kind: 'trap', range: 60, seconds: 15, holds: 1, price: 1500, minRank: 6, pack: 2 },
];
export const gearOf = (id: string) => GEARS.find((g) => g.id === id);
/** 원작 글의 길이 1이 사냥 지도에서 차지하는 px: 원본 와이어 표 +4의 최대 길이가 α 64px·β 128px(0x21270E4)라 24 → 64 */
export const WIRE_UNIT = 64 / 24;
/** 와이어를 놓을 수 있는 가장 짧은 거리: 끈 거리 제곱이 0x400(32px)보다 커야 놓는다 (원본 overlay9_0 0x2127334). 짧으면 그리는 동안 흐리게 보이고 놓지 않는다 */
export const WIRE_MIN_LENGTH = 32;
/**
 * 와이어 끝: 끈 방향으로 그 와이어의 최대 길이(원작 길이 × WIRE_UNIT, 노멀 와이어α는 24)까지만 (원본 0x21270E4: 표 +4 길이 64·128px를 넘으면 잘라 냄).
 * 그리는 중의 모습과 놓을 때 같은 끝을 쓴다
 */
export function wireEnd(a: { x: number; y: number }, b: { x: number; y: number }, gear?: { length?: number } | null): { x: number; y: number } {
  const len = Math.hypot(b.x - a.x, b.y - a.y), k = Math.min(1, ((gear?.length ?? 24) * WIRE_UNIT) / (len || 1));
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
}

// ---------- 사냥 아이템의 원본 효과 ----------
/**
 * 원본 아이템별 효과 표(arm9.bin, 0x2066084가 분류·번호로 고르는 표)와 overlay9_0의 판정 코드에서 확인한 값.
 *   샷 0x20C90CC(16B: 종류 0 보통·1 연사·2 산탄, 위력 1·2, 효과 0 없음·1 수면·2 마비)
 *   와이어 0x20C9498(24B: 길이 64·128, 종류 0 보통·1 마그넷·2 스파크, +7~9 달라붙는 초, +10~12 전격 %)
 *   고기 0x20C931C(24B: 냄새 거리 128·256, 효과 0·1 독·2 마비, +7~9 독 확률, +10~12 먹을 확률)
 *   미끼 0x20C929C(20B: +4~6 끌릴 확률) · 라이트 0x20C93A8(16B: +4~6 끌릴 확률)
 *   폭탄 0x20C9228(20B: +4~6 대미지 %, +7 효과 0~3, +8~10 눈가리기 확률) · 마인 0x20C93F0(20B: +7~9 대미지 %)
 * 세 칸짜리 값은 야생 디지몬의 아이템 내성 등급(종 표 +118~+129, 1~3)으로 고른다: 등급 1 → 첫 칸.
 * %는 그 디지몬 HP 최대치에 대한 비율이고(0x210F968, 0 미만은 0 = 기절할 수 있다), 확률은 rand(100) < 값.
 */
export type ItemResistKind = 'shot' | 'bomb' | 'meat' | 'light' | 'lure' | 'mine' | 'sleep' | 'poison' | 'paralysis' | 'flash' | 'magnet';
/** 0x2112618의 번호 n → 종 표 +117+n */
const ITEM_RESIST_INDEX: Record<ItemResistKind, number> = { shot: 1, bomb: 2, meat: 4, light: 5, lure: 6, mine: 7, sleep: 8, poison: 9, paralysis: 10, flash: 11, magnet: 12 };
/** 야생 디지몬의 아이템 내성 등급 1~3 (원본 0은 1과 같게 쓰인다: 표 칸 = 등급−1, 음수는 0) */
export function itemResist(speciesId: string, kind: ItemResistKind): 1 | 2 | 3 {
  const v = originalSpecies(speciesId)?.itemResist?.[ITEM_RESIST_INDEX[kind] - 1] ?? 1;
  return Math.min(3, Math.max(1, v)) as 1 | 2 | 3;
}
const byLevel = (values: readonly number[], level: number) => values[Math.max(0, level - 1)] ?? 0;
/** 원본 표의 등급별 값 */
export const ITEM_EFFECT = {
  /** 폭탄 4종 대미지 % (0x2115F44) */
  bombDamage: [40, 20, 10],
  /** 마인 대미지 % (0x2115FBC) */
  mineDamage: { mine1: [50, 30, 10], mine2: [70, 40, 10] } as Record<string, number[]>,
  /** 스파크 와이어 대미지 % (0x2112120, α·β 같음). 등급 3은 전격을 받지 않는다(0x2111988) */
  sparkDamage: [20, 10, 0],
  /** 플래시 폭탄 눈가리기 확률 % (0x2112310) */
  flashChance: [70, 0, 0],
  /** 미끼에 끌릴 확률 % (0x21123B0), 96px 안에서 */
  lureChance: { toy1: [60, 10, 0], toy2: [100, 40, 0] } as Record<string, number[]>,
  /** 라이트에 끌릴 확률 % (0x211252C), 128px 안에서. 옐로우는 등급 1, 블루는 등급 2만 끌린다 */
  lightChance: { light1: [60, 0, 0], light2: [0, 60, 0] } as Record<string, number[]>,
  /** 배고픈(포만감 절반 이하) 디지몬이 1초마다 고기를 먹으러 갈 확률 % (0x21129E8, 고기 4종 같음) */
  meatChance: [90, 50, 0],
  /** 독 고기를 먹고 독에 걸릴 확률 % (0x2113C38) */
  poisonChance: [100, 50, 0],
} as const;
/** 샷·폭탄의 수면·마비: 등급 1 반드시, 2는 반반(rand%2), 3은 듣지 않는다 (0x2111DBC 수면, 0x2111E80 마비, 0x21121F0 폭탄) */
export const STATUS_CHANCE = [100, 50, 0];
export const LURE_REACH = 96;
export const LIGHT_REACH = 128;
/** 고기 냄새 거리 px (원본 고기 표 +4: 일반 128, 큰 고기 256) */
export const MEAT_REACH = { normal: 128, big: 256 };
/** 플래시 폭탄 눈가리기 초: 10 + rand(20) (0x2112378) */
export const flashSeconds = (rng: () => number = Math.random) => 10 + Math.floor(rng() * 20);
/** 독: 먹고 4초 뒤(240프레임) 독이 돌기 시작해 10 + rand(50)초 동안 3초마다 HP 최대치의 3% (0x211097C, 0x2110A48) */
export const POISON_DELAY = 4;
export const POISON_TICK = 3;
export const POISON_TICK_PERCENT = 3;
export const poisonSeconds = (rng: () => number = Math.random) => 10 + Math.floor(rng() * 50);
/** 마비 고기: 등급 3이 아니면 먹고 2초 뒤(120프레임) 마비 (0x2113C90) */
export const PARALYSIS_MEAT_DELAY = 2;

/** rand(100) < 값 */
const rollPercent = (pct: number, rng: () => number) => pct >= 100 || (pct > 0 && Math.floor(rng() * 100) < pct);

/** 폭탄·마인·스파크 와이어 대미지 (HP 최대치 기준). 0이면 대미지 없음 */
export function itemDamage(speciesId: string, itemId: string, max: number): number {
  const g = gearOf(itemId);
  let pct = 0;
  // 플래시 폭탄은 빛(메시지 0x37)만 내고 폭발 대미지(0x35)는 없다 (폭탄 관리 0x2124B6C)
  if (g?.kind === 'bomb') pct = g.effect === '눈가리기' ? 0 : byLevel(ITEM_EFFECT.bombDamage, itemResist(speciesId, 'bomb'));
  else if (g?.kind === 'mine') pct = byLevel(ITEM_EFFECT.mineDamage[itemId] ?? [], itemResist(speciesId, 'mine'));
  else if (g?.kind === 'wire' && g.power) pct = itemResist(speciesId, 'paralysis') === 3 ? 0 : byLevel(ITEM_EFFECT.sparkDamage, itemResist(speciesId, 'paralysis'));
  return (max * pct) / 100;
}

/** 수면·마비·눈가리기가 걸리는가 (샷·폭탄). 독은 독 고기를 먹을 때 따로 판정한다 */
export function effectLands(speciesId: string, effect: GearEffect, rng: () => number = Math.random): boolean {
  if (effect === '눈가리기') return rollPercent(byLevel(ITEM_EFFECT.flashChance, itemResist(speciesId, 'flash')), rng);
  if (effect === '독') return rollPercent(byLevel(ITEM_EFFECT.poisonChance, itemResist(speciesId, 'poison')), rng);
  const level = itemResist(speciesId, effect === '수면' ? 'sleep' : 'paralysis');
  return level === 3 ? false : level === 2 ? rng() < 0.5 : true;
}

/**
 * 마그넷 와이어에 달라붙는가 (0x2111910: 등급 1·2는 상태 13, 3은 튕김).
 * 상태 13은 그 와이어가 없어질 때까지 이어진다(0x2115804). 표 +7(27)은 몸부림 간격 프레임÷60으로, 등급 2는 0이라 매 프레임 몸부림친다.
 */
export const magnetSticks = (speciesId: string) => itemResist(speciesId, 'magnet') < 3;

/** 미끼·라이트·고기에 끌리는가. 고기는 포만감이 절반 이하일 때만 (1초마다 다시 판정) */
export function attracted(speciesId: string, itemId: string, rng: () => number = Math.random, hungry = true): boolean {
  const g = gearOf(itemId);
  if (g?.kind === 'toy') return rollPercent(byLevel(ITEM_EFFECT.lureChance[itemId] ?? [], itemResist(speciesId, 'lure')), rng);
  if (g?.kind === 'light') return rollPercent(byLevel(ITEM_EFFECT.lightChance[itemId] ?? [], itemResist(speciesId, 'light')), rng);
  return hungry && rollPercent(byLevel(ITEM_EFFECT.meatChance, itemResist(speciesId, 'meat')), rng);
}

/**
 * 야생 디지몬의 졸음 (원본 overlay9_0).
 *  - 졸음 최대치(+0x51C) = 종 표 +38(u16, 육성의 각성 범위 둘째 값) ÷ 10초 (0x210EFD8: ÷10 × 60프레임)
 *  - 깨어 있는 동안(상태 1·2) 1초에 1씩 오른다(0x2113140·0x2113548). 최대치의 80% 이상이면 졸려서 천천히 걷고(0x2112A94),
 *    최대치에 닿으면 잠든다(상태 4, 0x2112AE8).
 *  - 잠은 10 + rand(20)초(0x2113AF0) 뒤 졸음 0으로 깬다(0x2113AD4). 자는 동안 샷·폭탄·와이어 등을 맞으면
 *    졸음을 최대치의 70%로 낮추고 깬다(0x21138C0 등).
 *  - 수면 샷·수면 폭탄은 졸음을 최대치의 80%로 맞춘다(0x2111DE4) — 바로 잠들지 않고 졸린 상태가 되어, 남은 20%가 차면 잔다.
 *  처음 졸음 값은 원본 생성 함수(디지몬 칸 +0x0C = 0, arm9 0x02061A8x)를 따라 0으로 둔다.
 */
export const wildSleepMax = (speciesId: string) => Math.floor((originalSpecies(speciesId)?.awake?.[1] ?? 600) / 10);
export const SLEEP_DROWSY_RATIO = 0.8;
/**
 * 졸림 표시(배우 +0x10C): 졸음이 최대치의 80% 이상이면 켜고(0x2112A94), 50% 이하로 내려가면 끈다(0x2112AC0).
 * 켜진 동안 걷기 속도는 1/3(0x2111568~0x21115A4, 달리기·묶인 도주는 제외)이고 걷기 그림은 12(눈 감고 걷기)·서 있기는 1(눈 감음)로 바뀐다(0x210F5E8).
 * (2026-12-24 원본 확인. 예전 웹판은 80%부터 점점 느려져 초당 10px까지·눈 깜빡임 비율을 늘렸다)
 */
export const SLEEP_DROWSY_OFF_RATIO = 0.5;
export const DROWSY_WALK_DIVISOR = 3;
export const SLEEP_HIT_RATIO = 0.7;
export const wildSleepSeconds = (rng: () => number = Math.random) => 10 + Math.floor(rng() * 20);

/**
 * 야생 디지몬의 배(포만감)와 고기 먹기 (원본 overlay9_0).
 *  - 야생도 육성 디지몬과 같은 생성 함수(arm9 0x0206159C, 0x211DA64 등에서 호출)로 만든다: 배(+0x08) = ⌊종 크기 ÷ 5⌋ × 4, 졸음 0.
 *  - 6초(360프레임)마다 배 −1(0 미만 없음), 같은 때에 독이 아니면 HP를 최대치의 5% 회복(0x2110AFC~0x2110B6C).
 *  - 배가 종 크기의 절반(크기 >> 1) 이하일 때만 1초(61프레임)마다 고기에 끌릴지 판정한다(0x21129C8).
 *  - 배가 종 크기 이상(가득)이면 졸음이 프레임마다 1 더 오른다(0x2112988) — 졸음이 두 배로 빨리 찬다.
 *  - 고기 양: 큰 고기 32, 나머지 16(0x2116E7C). 먹기 동작(14번)이 한 바퀴 돌 때마다 세대별로
 *    [알 0, 유년기I 1, 유년기II 1, 성장기 1, 성숙기 2, 완전체 3, 궁극체 4](0x212B7C4)씩 먹어 배에 더한다. 고기는 다 먹을 때까지 남는다(시간 제한 없음).
 *    배가 종 크기에 닿으면 그만 먹는다(0x2113D0C). 독·마비 고기는 한 입마다 효과를 판정한다(0x2113C0C).
 *  - 고기는 동시에 10개까지(0x2116B64).
 */
export const wildBellyStart = (speciesId: string) => Math.floor((originalSpecies(speciesId)?.size ?? 10) / 5) * 4;
export const wildBellyMax = (speciesId: string) => originalSpecies(speciesId)?.size ?? 10;
export const wildHungry = (speciesId: string, belly: number) => belly <= wildBellyMax(speciesId) >> 1;
export const WILD_HUNGER_TICK = 6;
export const WILD_HP_REGEN_PERCENT = 5;
export const MEAT_AMOUNT = { normal: 16, big: 32 };
const BITE_BY_STAGE = [0, 1, 1, 1, 2, 3, 4];
export const meatBite = (speciesId: string) => BITE_BY_STAGE[originalSpecies(speciesId)?.stage ?? 1] ?? 1;
export const MEAT_MAX = 10;
/** 마인: 동시에 10개(0x2128614). 밟힘 = 마인 그림 첫 셀 크기의 절반 상자 안(0x2127DF8·0x21289C8): 일반 마인 ±16×±8, 휴즈 마인 ±16×±12 */
export const MINE_MAX = 10;
export const MINE_BOX: Record<string, [number, number]> = { mine1: [16, 8], mine2: [16, 12] };
/**
 * 함정: 종류마다 하나만 놓인다 — 다시 쓰면 그 함정을 새 자리로 옮기고 붙잡던 디지몬은 풀린다(0x2128E38, 0x212906C).
 * 걸림 = 함정 그림 첫 셀 크기의 절반 상자 안(0x2128C6C·0x2128DA8): 디지 캐치 ±16×±12, 디지 프리즌 ±28×±16.
 * 한 마리를 붙잡으면(+0x38) 포획하거나 함정을 옮길 때까지 놓지 않고(시간 제한 없음, 0x21155C0), 다른 디지몬은 그 상자를 벽처럼 지나가지 못한다(0x2112510).
 */
export const TRAP_BOX: Record<string, [number, number]> = { trap1: [16, 12], trap2: [28, 16] };
export const inBox = (dx: number, dy: number, box: [number, number]) => Math.abs(dx) < box[0] && Math.abs(dy) < box[1];
/** 마비(상태 17) 초: 20 + rand(10) (원본 0x21163B0 진입, 0x21161FC에서 매 프레임 줄여 0이면 풀림) */
export const paralysisSeconds = (rng: () => number = Math.random) => 20 + Math.floor(rng() * 10);
/** 스파크 와이어 감전(상태 14) 0.5초 뒤 마비로 넘어간다 (0x2115A68 30프레임, 0x2115864) */
export const SPARK_SHOCK = 0.5;
/** 폭탄: 놓고 약 4.2초 뒤 터진다 (원본 폭탄 관리 0x2124A90: 240프레임 + 6 + 6) */
export const BOMB_FUSE = 253 / 60;
/** 폭발이 닿는 거리 px: 폭탄·마인 96, 플래시 폭탄 256 (메시지 0x35·0x3A 반경 0x60, 0x37 반경 0x100 — 0x2112840) */
export const BLAST_RADIUS = 96;
export const FLASH_RADIUS = 256;
/** 사냥터에 동시에 놓을 수 있는 와이어 수 (원본 와이어 관리 칸 2개, 0x2126C1C) */
export const HUNT_WIRE_MAX = 2;
/**
 * 마그넷·스파크 와이어에 다시 걸리기까지의 초: 원본에는 따로 기다림이 없다(0x2111910 매 프레임 판정).
 * 걸리면 달라붙음(상태 13)·감전→마비(상태 14→17) 동안 움직이지 않아 다시 닿지 않는다.
 */
export const WIRE_COOLDOWN = 0;
/**
 * 미끼(장난감, 원본 미끼 관리 overlay9_0 0x212AF2C~): 하나만 놓인다(다시 쓰면 옮김). 놓고 3초(180프레임) 뒤
 * 그때 보이는 화면 안 아무 곳 쪽으로 초당 30px(0x800/프레임)로 걸어가며, 55~64프레임마다 디지몬을 부른다(메시지 0x36).
 * 지형이나 화면 끝에 막히거나 마인을 밟으면(마인은 터진다) 깜빡이다 사라진다(0x212B43C·0x212B688). 걷는 시간 제한은 없다.
 * 라이트(원본 0x212758C~): 밤에만 25~34프레임마다 디지몬을 부르고(메시지 0x38), 32400×60÷400 = 4,860프레임(81초) 뒤 꺼진다(0x2127924).
 * 디지몬은 부를 때마다 끌릴지 다시 판정한다.
 */
export const DECOY_IDLE = 3;
export const DECOY_SPEED = 30;
export const decoyPulse = (rng: () => number = Math.random) => (55 + Math.floor(rng() * 10)) / 60;
export const lightPulse = (rng: () => number = Math.random) => (25 + Math.floor(rng() * 10)) / 60;
export const LIGHT_SECONDS = 81;

// ---------- 원본 가격·해금 조건 ----------
// 원본 실행 코드의 아이템 표 값으로 위 목록의 가격을 덮어쓴다 (src/data/shop.txt, tools/extract_shop.py).
// 가격은 한 개 값이다. 묶음으로 파는 것은 한 개 값 × 묶음 수(묶음 수는 이 게임의 편의).
// 해금: 0 처음부터, 1 테이머 랭크(값 1~8 → 이 게임의 랭크 2~9), 2 타이틀(그 번호의 타이틀을 따면 열린다).
export interface OriginalItem { price: number; kind: number; value: number; start: number; max: number }
export const ORIGINAL_ITEMS: Record<string, OriginalItem> = {};
for (const line of shopRaw.split(/\r?\n/)) {
  if (!line.trim() || line.startsWith('#')) continue;
  const [name, price, kind, value, start, max] = line.split('|');
  ORIGINAL_ITEMS[name] = { price: Number(price), kind: Number(kind), value: Number(value), start: Number(start), max: Number(max) };
}
const priceOf = (name: string, fallback: number, pack = 1) => (ORIGINAL_ITEMS[name] ? ORIGINAL_ITEMS[name].price * pack : fallback);
for (const r of ROPES) r.price = priceOf(r.name, r.price);
for (const x of SHOTS) x.price = priceOf(x.name, x.price, SHOT_PACK);
for (const x of BAITS) x.price = priceOf(x.name, x.price, BAIT_PACK);
for (const x of GEARS) x.price = priceOf(x.name, x.price, x.pack);
for (const c of MEMORY_CARDS) c.price = priceOf(c.name, c.price);
WIRE_PACK.price = priceOf('노멀 와이어α', WIRE_PACK.price, WIRE_PACK.count);
/** 이 물품이 상점에 열렸는가 (원본 해금 조건). 표에 없는 물품은 열려 있다 */
export function itemUnlocked(save: Pick<SaveData, 'titles' | 'champion'>, name: string): boolean {
  const o = ORIGINAL_ITEMS[name];
  if (!o || o.kind === 0) return true;
  if (o.kind === 1) return tamerRank(save) >= o.value + 1;
  return save.titles.includes(`m${o.value}`);
}
/** 해금 조건 설명 (상점 안내용) */
export function unlockText(name: string): string {
  const o = ORIGINAL_ITEMS[name];
  if (!o || o.kind === 0) return '';
  if (o.kind === 1) return `${rankName(o.value + 1)}부터`;
  return `타이틀 '${TITLES.find((t) => t.id === `m${o.value}`)?.name ?? o.value}' 획득 시`;
}

// ---------- 사냥 아이템 장비 칸 (원본 5칸 고정) ----------
/**
 * 원작은 사냥 전에 쓸 아이템 종류를 장비한다. 칸은 랭크와 상관없이 5칸이다:
 * 테이머 +0xA00부터 8바이트 × 5(분류·번호). 장비 화면 overlay9_12 0x2113584~0x21135C4, 사냥 화면 HUD overlay9_0 0x2119F30~0x211A0CC가
 * 5칸을 돈다. 분류 2 샷 · 3 와이어 · 4 고기 · 5 미끼 · 6 라이트 · 7 폭탄 · 8 마인 · 9 함정(아이템 표 분류와 같음).
 * 로프와 웹판 기본 와이어 묶음은 칸과 별개(웹판).
 */
export const HUNT_ITEM_SLOTS = 5;
export const HUNT_ITEM_IDS: readonly string[] = [...SHOTS.map((s) => s.id), ...BAITS.map((b) => b.id), ...GEARS.map((g) => g.id)];
type ItemSave = { gear?: Record<string, number>; huntItems?: string[] };
/**
 * 장비한 사냥 아이템. 한 번도 고른 적이 없는 저장(huntItems 없음)은 가진 아이템 앞에서부터 5종을 자동으로 넣는다(웹판, 기존 저장 호환).
 * 다 써서 0개가 된 종류도 칸에는 남는다(원본 HUD는 0개 칸을 빈 칸으로 그린다 — 0x2119F58).
 */
export function huntItems(save: ItemSave): string[] {
  const list = save.huntItems ?? HUNT_ITEM_IDS.filter((id) => gearCount(save, id) > 0);
  return [...new Set(list)].filter((id) => HUNT_ITEM_IDS.includes(id)).slice(0, HUNT_ITEM_SLOTS);
}
/** 아이템을 칸에 넣거나 뺀다. 가지지 않았거나 칸이 다 찼으면 그대로 */
export function toggleHuntItem<T extends ItemSave>(save: T, id: string): T {
  const now = huntItems(save);
  if (now.includes(id)) return { ...save, huntItems: now.filter((x) => x !== id) };
  if (now.length >= HUNT_ITEM_SLOTS || gearCount(save, id) <= 0) return { ...save, huntItems: now };
  return { ...save, huntItems: [...now, id] };
}

/**
 * 넘어짐(야생 상태 10)에서 밀려나기 (원본 overlay9_0 진입 0x2114CB8·갱신 0x2114D74, 2026-12-24 확인).
 *  - 진입: 속도 = 3 × (내 위치 − 기준점 +0x6C). 길이가 30px를 넘으면 방향만 남겨 5px/프레임으로.
 *  - 기준점 +0x6C는 두뇌를 만들 때 0으로 채운 뒤(0x211083C) 다시 쓰는 곳이 없다 → 사냥 지도 원점(왼쪽 위)에서 멀어지는 쪽.
 *    그래서 거의 언제나 지도 원점 반대 방향으로 5px/프레임에서 시작한다.
 *  - 갱신: 매 프레임 그 속도만큼 옮기되 갈 수 있는 땅일 때만(0x207BD60), 속도는 절반(정수 나눗셈). 모두 합쳐 약 10px.
 *  - 상태 10에 들어가는 길: 로프를 쥔 펜을 뗌(0x12), 로프 끊김(0x14), 묶인 채 체력 0(0x2114424, 다음 기절).
 * x·y는 사냥 지도 좌표(px). 돌려주는 값은 첫 프레임 속도(px/프레임).
 */
export function tumbleKnock(x: number, y: number): { vx: number; vy: number } {
  let vx = 3 * x, vy = 3 * y;
  const len = Math.hypot(vx, vy);
  if (len > 30) { vx = (vx / len) * 5; vy = (vy / len) * 5; }
  return { vx, vy };
}

