import { addAwakeTime, addInjuryRisk, ateMeal, bellyAdd, eatHp, feed, feedRotten, INJURY, isSleeping, type ActionResult } from './care';
import { CARE_TICK_MINUTES, getSpecies } from './data';
import type { Digimon, SaveData } from './types';

export type FoodKind = 'meat' | 'rotten' | 'pill';
/** 바닥 먹이 종류 → 저장의 재고 칸 */
const STOCK: Record<FoodKind, 'meat' | 'rotten' | 'pills'> = { meat: 'meat', rotten: 'rotten', pill: 'pills' };
export interface FloorFood {
  /** 케이지 이동·회전과 저장 복원에 사용하는 소속 및 내부 좌표 */
  cageId?: string | null;
  cagePosition?: { id: string; x: number; y: number } | null;
  kind: FoodKind; x: number; y: number; remaining?: number;
  /** 메일 선물로 받은 먹이 (원본 먹이 종류 2 큰 고기 = 일반의 두 배 양, 3 케이크 = 일반 고기와 같은 양·효과) */
  gift?: 'big' | 'cake';
  /** 바닥에 놓인 뒤 지난 사육 틱 수(게임 2분에 1, 원본 신선도와 같은 단위). 예전 저장의 age(게임 분)는 restoreFloorFood가 옮긴다 */ ticks?: number;
}
/** 바닥에 둔 고기·프로틴이 상하기까지의 게임 분: 하루 1440분 (원본 overlay18 0x0210EE00이 먹이를 놓을 때 신선도 +0x14 = 60×24,
 *  0x0210F698이 지난 분만큼 줄여 0 이하면 상함. 2026-12-09 형규 지정으로 원본값, 예전 웹판 이틀 2880분) */
/**
 * 먹이가 상하기까지 사육 틱 수 (원본): 신선도 +0x14 = 60×24(overlay18 0x0210EE00)를 0x0210F698이 매 프레임
 * '이번 프레임의 사육 틱 수'(0x02121840 = [0x212C2C0+0x50], 게임 2분마다 1 — care.ts CARE_TICK_MINUTES)만큼 빼고 0 이하면 상한다.
 * 그래서 게임 시간으로는 이틀(2880분)이고 밤(시계 멈춤)에는 줄지 않는다. 2026-12-09~12-24 웹판은 같은 값을 게임 분으로 읽어 하루였다.
 */
export const SPOIL_TICKS = 1440;
/** @deprecated 게임 분 환산(SPOIL_TICKS × 2) */
export const SPOIL_MINUTES = SPOIL_TICKS * CARE_TICK_MINUTES;
export interface FoodBounds { x0: number; x1: number; y0: number; y1: number }

/** 바닥 먹이 하나가 차지하는 재고 수. 큰 고기는 2개분 (원본 먹이 물체 0x210EDF0: 종류 2만 양 0x20, 나머지 0x10) */
export const foodUnits = (f: Pick<FloorFood, 'gift'>) => (f.gift === 'big' ? 2 : 1);
const fullAmount = (f: Pick<FloorFood, 'gift'>) => 100 * foodUnits(f);
/** 바닥 먹이는 기존 저장 방식대로 재고 안에서 예약한다. 먹을 때만 재고를 차감한다. */
export function availableFood(save: SaveData, foods: readonly FloorFood[], kind: FoodKind): number {
  return Math.max(0, save[STOCK[kind]] - foods.filter((f) => f.kind === kind).reduce((n, f) => n + foodUnits(f), 0));
}

/** 이전 버전에서 중복 사용한 예약·잘못된 좌표만 정리하며 남은 먹이는 순서대로 보존한다. */
export function restoreFloorFood(save: SaveData, raw: unknown, bounds: FoodBounds = { x0: 60, x1: 900, y0: 120, y1: 520 }): FloorFood[] {
  const foods: FloorFood[] = [];
  if (!Array.isArray(raw)) return foods;
  for (const f of raw) {
    if (!f || !Object.hasOwn(STOCK, f.kind) || !Number.isFinite(f.x) || !Number.isFinite(f.y)) continue;
    if (f.remaining !== undefined && (!Number.isFinite(f.remaining) || f.remaining <= 0)) continue;
    const gift = f.gift === 'big' || f.gift === 'cake' ? f.gift : undefined;
    if (availableFood(save, foods, f.kind) >= foodUnits({ gift })) foods.push({ ...(gift ? { gift } : {}), ...(typeof f.cageId==='string'?{cageId:f.cageId}:{}), ...(f.cagePosition&&typeof f.cagePosition.id==='string'&&Number.isFinite(f.cagePosition.x)&&Number.isFinite(f.cagePosition.y)?{cagePosition:{id:f.cagePosition.id,x:f.cagePosition.x,y:f.cagePosition.y}}:{}), ...(f.remaining === undefined ? {} : {remaining: Math.min(fullAmount({ gift }), f.remaining)}), ...(Number.isFinite(f.ticks) && f.ticks > 0 ? {ticks: f.ticks} : Number.isFinite(f.age) && f.age > 0 ? {ticks: Math.floor(f.age / CARE_TICK_MINUTES)} : {}), kind: f.kind, x: Math.min(bounds.x1, Math.max(bounds.x0, f.x)), y: Math.min(bounds.y1, Math.max(bounds.y0, f.y)) });
  }
  return foods;
}

/** 큰 고기를 바닥에 놓는다(웹판 상점 큰 고기). 큰 고기 재고 1개를 고기 2개분으로 바꾸고, 바닥의 큰 고기(gift 'big')가
 *  메일 선물 큰 고기와 똑같이 고기 재고 2개를 예약한다. 그래서 먹기·치우기·상하기는 기존 규칙을 그대로 쓴다 */
export function placeBigMeat(save: SaveData): { ok: boolean; save: SaveData; message?: string } {
  const n = save.bigMeat ?? 0;
  if (n <= 0) return { ok: false, save, message: '큰 고기가 없어요. 상점에서 사세요.' };
  return { ok: true, save: { ...save, bigMeat: n - 1, meat: save.meat + foodUnits({ gift: 'big' }) } };
}

/** 남은 먹이는 돌려받지 않고 폐기한다. 바닥 예약 한 개에 해당하는 재고만 차감한다. */
export function discardFloorFood(save: SaveData, foods: readonly FloorFood[], index: number) {
  const food = foods[index];
  if (!food) return { ok: false, save, foods, message: '치울 먹이가 없어요.' };
  return { ok: true, save: { ...save, [STOCK[food.kind]]: Math.max(0, save[STOCK[food.kind]] - foodUnits(food)) },
    foods: foods.filter((_, i) => i !== index), message: '남은 먹이를 치웠습니다.' };
}

/** 직접 급여도 바닥에 예약한 수량을 제외한다. 버튼과 끌어 주기가 같은 규칙을 쓴다. */
export function feedFromTray(save: SaveData, foods: readonly FloorFood[], uid: number, kind: FoodKind): ActionResult {
  if (availableFood(save, foods, kind) <= 0) return { ok: false, save, message: '사용 가능한 먹이가 없어요. 바닥에 놓인 먹이는 따로 예약되어 있어요.' };
  return kind === 'meat' ? feed(save, uid) : feedRotten(save, uid);
}

/** 실패한 급여는 바닥 먹이와 재고를 그대로 둔다. 성공할 때만 한 개를 함께 소비한다. */
export function eatFloorFood(save: SaveData, foods: readonly FloorFood[], uid: number, index: number) {
  const food = foods[index];
  const result: ActionResult = food
    ? (food.kind === 'meat' ? feed(save, uid) : feedRotten(save, uid))
    : { ok: false, save, message: '먹이가 없어요.' };
  return { ...result, foods: result.ok ? foods.filter((_, i) => i !== index) : foods };
}

/**
 * 원본 사육장 식사(overlay9_18 0x0211BC24~0x0211BDCC): 먹기 동작 한 바퀴마다 세대별 표 0x02129AC0
 * [알 0, 유년기Ⅰ 1, 유년기Ⅱ 1, 성장기 1, 성숙기 2, 완전체 3, 궁극체 4]만큼 고기를 먹는다(남은 양보다 많이는 못 먹음, 0x0210F220).
 * 먹은 양을 개체 +0x194에 모아 4가 될 때마다 배(+0x08) +1(종 용량까지)·HP +최대의 1%.
 * 고기 양은 일반 16·큰 고기 32(0x0210EDF0). 웹판 잔량은 100 = 원본 16으로 보여 준다.
 */
/** 프로틴 하나를 다 먹으면 부상 위험도 +1 (원본 0x0211BC84) */
const withRisk = (d: Digimon, n: number) => { const x = {...d}; addInjuryRisk(x, n); return x; };
export const FARM_BITE = [0, 1, 1, 1, 2, 3, 4];
export const MEAT_UNIT = 100 / 16;
/** 한 입 단위 섭취. 기존 저장의 remaining 누락은 100으로 취급한다. 재고는 완전히 먹은 시점에 한 번 차감한다. */
/**
 * 한 입 먹기. 원본은 한 입마다 깨어 있는 시간(졸음, 개체 +0xC)을 1 더한다(고기 overlay18 0x211BC44, 알약 0x21254BC) —
 * 졸음이 각성 길이(+0x178)에 닿으면 낮잠이라(0x211AD48), 먹으면 그만큼 일찍 졸린다. 웹판 알약 한 입은 원본 4입(한 알 16입을 네 입에)이라 4.
 */
export function biteFloorFood(save: SaveData, foods: readonly FloorFood[], uid: number, index: number) {
  const kind = foods[index]?.kind;
  const r = biteFloorFoodOnce(save, foods, uid, index);
  if (!r.ok) return r;
  return { ...r, save: { ...r.save, digimon: r.save.digimon.map((p) => (p.uid === uid ? addAwakeTime(p, kind === 'pill' ? 4 : 1) : p)) } };
}
function biteFloorFoodOnce(save: SaveData, foods: readonly FloorFood[], uid: number, index: number) {
  const food = foods[index], d = save.digimon.find(d => d.uid === uid);
  if (!food || !d || d.isEgg || isSleeping(d) || save[STOCK[food.kind]] <= 0 || (food.kind !== 'pill' && d.hunger >= 100))
    return {ok: false, save, foods, message: '지금은 먹을 수 없어요.'};
  // 알약(프로틴)은 원작 그림처럼 네 입(i000_item 6~9)에 다 먹고, 배는 차지 않지만 힘이 오른다.
  if (food.kind === 'pill') {
    const rest = (food.remaining ?? 100) - 25;
    if (rest > 0) return {ok: true, save, foods: foods.map((f, i) => i === index ? {...f, remaining: rest} : f), message: '알약을 깨물었다.'};
    const next = {...save, pills: save.pills - 1, digimon: save.digimon.map(p => p.uid === uid ? withRisk(ateMeal({...p, protein: (p.protein ?? 0) + 1}), INJURY.protein) : p)};
    return {ok: true, save: next, foods: foods.filter((_, i) => i !== index), message: '알약을 다 먹고 힘이 솟는다!', boosted: true};
  }
  if (food.kind === 'rotten') return eatFloorFood(save, foods, uid, index);
  const sp = getSpecies(d.speciesId);
  const remaining = food.remaining ?? fullAmount(food);
  // 잔량을 원본 단위(16 = 100)로 바꿔 세대별 한 입만큼 먹는다. 옛 저장의 어중간한 잔량도 최소 1로 본다
  const left = Math.max(1, Math.round(remaining / MEAT_UNIT));
  const eaten = Math.min(FARM_BITE[sp.stage] ?? 1, left);
  const rest = left - eaten <= 0 ? 0 : remaining - eaten * MEAT_UNIT;
  // 4만큼 모일 때마다 배 한 칸(웹판 포만감 100/종 용량)과 HP 1%. 배는 종 용량(포만감 100)까지
  const carry = (d.mealCarry ?? 0) + eaten, steps = Math.floor(carry / 4);
  const gain = steps * (100 / Math.max(1, sp.size));
  const next = {...save, meat: save.meat - (rest <= 0 ? foodUnits(food) : 0),
    digimon: save.digimon.map(p => p.uid === uid ? ateMeal(eatHp({...p, hunger: bellyAdd(p.hunger, sp.size, steps), mealCarry: carry % 4, starvingMinutes: 0}, gain)) : p)};
  return {ok: true, save: next,
    foods: rest <= 0 ? foods.filter((_, i) => i !== index) : foods.map((f, i) => i === index ? {...f, remaining: rest} : f),
    message: '고기를 한 입 먹었다.'};
}

/** 바닥 먹이의 시간을 흘려보낸다. 오래 둔 고기·프로틴은 상한 먹이가 된다 (재고도 상한 먹이로 옮긴다). */
/** ticks = 이번에 지난 사육 틱 수. 화면은 사육 틱 분(isCareTick)에만 1을 넘긴다 */
export function ageFloorFood(save: SaveData, foods: readonly FloorFood[], ticks = 1): { save: SaveData; foods: FloorFood[]; spoiled: number } {
  let next = save, spoiled = 0;
  const out = foods.map((f) => {
    if (f.kind === 'rotten') return f;
    const age = (f.ticks ?? 0) + ticks;
    if (age < SPOIL_TICKS || next[STOCK[f.kind]] <= 0) return { ...f, ticks: age };
    spoiled += 1;
    const units = Math.min(foodUnits(f), next[STOCK[f.kind]]);
    next = { ...next, [STOCK[f.kind]]: next[STOCK[f.kind]] - units, rotten: next.rotten + 1 };
    // 종류가 바뀌어도 바닥 위치와 케이지 소속은 보존한다. 선물 표시는 지운다.
    const { remaining, ticks: oldTicks, gift, ...placed } = f;
    return { ...placed, kind: 'rotten' as const };
  });
  return { save: next, foods: out, spoiled };
}
