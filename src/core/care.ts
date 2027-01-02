import { applyTraining } from './training';
import facilityEffects from '../data/facility-effects.json';
import { bestCap, digimonBounds, evolvedResistance, evolvedStats, potentialFromStats, upgradeStats } from './stats';
import { EGG_CAP, CARE_TICK_MINUTES, careTickIndex, isCareTick, hasOriginalCapacity, type Cage, CAGE_LEVEL_FACTOR, CAGE_LEVEL_ROWS, CAGE_LEVEL_SIDE_FACTOR, CAGE_SHOP, CAGE_RENAMES, CAGES, SPECIES, dateOf, DAY_END_MINUTE, DAY_START_HOUR, EGG_MINUTES, EGG_TAPS, initialResistance, initialStats, potentialFromRolls, getCage, getSpecies, originalSpecies, MIN_PER_DAY, START_CAGES, START_CLOCK, STAGE_LABEL, statBounds, isJogressCurve } from './data';
import { endOfLife, findEvolution, lifespanOf, maxStageForRank, type EvoResult } from './evolution';
import { defaultRng, pick, roll103, type Rng } from './rng';
import { CAGE_SPACE_BY_RANK, CAPACITY_BY_RANK, capacityOf, migrateTitleIds, MONEY_MAX, PRELIM_MIN_RANK, tamerRank } from './titles';
import { bestRope, huntFields, MEMORY_CARDS, ROPES, START_ROPE, WIRE_PACK, BAIT_PACK, BAITS, GEARS, gearCount, itemUnlocked, SHOT_PACK, SHOTS } from './hunt';
import { PLUGIN_SLOTS, pluginPrice, shopPlugins, togglePlugin } from './plugins';
import { isJogressSpecies } from './jogress';
import { logMega, newMegaCount, upgradeMegaLog } from './mega-log';
import { evoRoute, jogressRoutesOf, newRouteMedals } from './route-log';
import { seedMailLog } from './mailbox';
/**
 * 자연 회복 간격(게임 분). 원본은 +0x460 세기가 10을 넘으면(11분째) 최대 HP의 1% (overlay9_18 0x21186BC).
 * 2026-11-22~12-24에는 형규 지시로 2분마다(원작의 5.5배)였고, 2026-12-24 형규 지정으로 원작 값으로 되돌림.
 */
export const HP_REGEN_EVERY = 11;
/**
 * 쉬는 시설(미니 양호실·온천·양호실·동물원·목장)의 HP 회복량 배율. 원본 시설 표 값(예: 미니 양호실 2분마다 +8) 그대로.
 * 2026-11-22~12-24에는 형규 지시로 ×5였고, 2026-12-24 형규 지정으로 원작 값(×1)으로 되돌림.
 */
export const REST_HP_BOOST = 1;
import { ATTRS, FAMILIES, PERSONALITIES, STAT_KEYS, type ApKey, type Digimon, type Personality, type SaveData, type Stage, type Stats } from './types';

/** 최대치. 실제 용량은 랭크에 따라 capacityOf(save) */
export const CAPACITY = 200;
export const OFFLINE_CAP_MINUTES = 12 * 60;

const zeroAp = () => Object.fromEntries([...FAMILIES, ...ATTRS].map((k) => [k, 0])) as Record<ApKey, number>;

export function newDigimon(uid: number, speciesId: string, rng: Rng = defaultRng, wild = false): Digimon {
  const rolls: number[] = [];
  const rec: Rng = () => { const v = rng(); if (rolls.length < STAT_KEYS.length) rolls.push(v); return v; };
  const d: Digimon = {
    uid,
    speciesId,
    isEgg: false,
    originBaby: getSpecies(speciesId).stage === 1 ? speciesId : '깜몬',
    personality: pick(rng, PERSONALITIES),
    // 사육·포획 모두 종별 곡선과 웹판 개체 난수 범위를 쓴다. 굴린 위치가 개체 잠재력(아래)
    stats: initialStats(speciesId, rec),
    statVersion: 1,
    ap: zeroAp(),
    stageAge: 0,
    hunger: 70,
    resistVersion: 1,
    poop: 0,
    sick: false,
    injured: false,
    penalties: 0,
    battles: 0,
    wins: 0,
    eggs: 0,
    cage: '기본 케이지',
    rottenEaten: 0,
    starvingMinutes: 0,
    dirtyMinutes: 0,
    sickMinutes: 0,
    poopTimer: 0,
  };
  // 첫 내성도 원본 생성 함수(arm9 0x02061A8C~)의 범위와 난수 (다른 난수 순서를 바꾸지 않게 맨 뒤에서 뽑는다)
  d.resistance = initialResistance(speciesId, rng);
  // 개체 잠재력: 처음 능력치를 굴린 위치 (형규 지정 2026-12-18)
  d.potential = potentialFromRolls(speciesId, rolls);
  // 유년기Ⅱ 이상으로 바로 생긴 디지몬(사냥 등)은 아래 세대 기억을 진화 전 목록에서 거꾸로 채운다 (원본 arm9 0x20620D8)
  const memory = seedMemory(speciesId, rng);
  if (memory) d.memory = memory;
  return d;
}

/** 원작 유년기I 12종 (원본 디지몬 표 번호 8~19). 기억 없는 디지에그가 부화할 때 이 중 하나 */
export const ORIGINAL_BABY_I = ['즈루몬', '뽈뽈몬', '새싹몬', '뽀글몬', '피치몬', '푸니몬', '깜몬', '포요몬', '모크몬', '하얀몬', '유라몬', '푸치몬'];
export const randomBabyI = (rng: Rng) => ORIGINAL_BABY_I[Math.min(ORIGINAL_BABY_I.length - 1, Math.floor(rng() * ORIGINAL_BABY_I.length))];

/** 진화 전 목록: 진화표에서 그 종으로 진화하는 종들. 원본 arm9 0x20DF528은 종마다 '진화 후' 목록(롬 기록 0x20A1378~을 실행 시 복사, 2026-12-28 확인)이고, 이것은 그 표를 거꾸로 훑은 것(웹판 추가 갈래도 포함) */
let PRE: Map<string, string[]> | null = null;
export function preEvolutions(id: string): string[] {
  if (!PRE) {
    PRE = new Map();
    for (const sp of Object.values(SPECIES)) for (const e of sp.evos) {
      const list = PRE.get(e.to) ?? [];
      if (!list.includes(sp.id)) list.push(sp.id);
      PRE.set(e.to, list);
    }
  }
  return PRE.get(id) ?? [];
}
/** 진화 전 종을 고를 때 피하는 종 (원본 0x20621E8~0x2062218: 종 번호 19·31·63·123·124). 만들어지는 종이 이 안에 있으면 피하지 않는다 */
export const MEMORY_SEED_AVOID = ['푸치몬', '베비도몬', '드라코몬', '코어드라몬(청)', '코어드라몬(녹)'];

/**
 * 유년기Ⅱ 이상으로 바로 만들어진 디지몬의 기억 칸 채우기 (원본 arm9 0x20620D8, 사냥 야생 생성 overlay9_0 0x211DDE4 등에서 부름).
 * 지금 세대에서 한 세대씩 내려가며 진화 전 목록에서 무작위로 하나 골라 그 세대의 첫째 기억에 적는다(유년기Ⅰ까지).
 * 고른 종이 MEMORY_SEED_AVOID이면 10번까지 다시 고르고, 그래도 걸리면 마지막 것을 쓴다. 목록이 비면 거기서 멈춘다.
 * 궁극체는 채우지 않는다(빅토리그레이몬만 라이즈그레이몬에서 시작해 성숙기 칸부터). 그래서 사냥한 올챙몬은 베비도몬·푸치몬 기억을 갖고,
 * 디지에그에서 푸치몬으로 태어난다(형규 원작 플레이 확인 2026-12-04).
 */
export function seedMemory(speciesId: string, rng: Rng): Digimon['memory'] | undefined {
  let id = speciesId, stage = getSpecies(id).stage as number;
  if (isJogressSpecies(id)) return undefined;
  if (stage === 6) {
    if (id !== '빅토리그레이몬') return undefined;
    id = '라이즈그레이몬';
    stage = 5;
  }
  if (stage <= 1) return undefined;
  const first: Partial<Record<number, string>> = {};
  const self = MEMORY_SEED_AVOID.includes(speciesId);
  while (stage > 1) {
    const list = preEvolutions(id);
    if (!list.length) break;
    let pick = list[Math.floor(rng() * list.length)];
    for (let tries = 0; tries < 10 && !self && MEMORY_SEED_AVOID.includes(pick); tries++) pick = list[Math.floor(rng() * list.length)];
    first[stage - 1] = pick;
    id = pick;
    stage -= 1;
  }
  return Object.keys(first).length ? { first, second: {} } : undefined;
}

/**
 * 원본 배설(overlay9_18, 2026-12-05 롬 확인·형규 지정으로 적용):
 *  - 개체 +0x190 타이머가 육성 시계가 도는 동안 게임 1분마다 +1(0x02118228). 낮잠 중에도 센다. 밤은 시계가 멈춰 세지 않는다.
 *  - 쉬는 상태(상태 1) 판정 0x0211AD08~0x0211AD34: 타이머가 세대별 표(0x0212B9D4)보다 크면 똥 상태(14)로.
 *    표는 초기화 0x0212B2B8이 시간 단위(arm9 0x020C7F78 = 60분) × [유년기Ⅰ 3, Ⅱ 6, 성장기 10, 성숙기 12, 완전체 14, 궁극체 14]로 채운다.
 *  - 똥을 만들면 타이머 0(0x0211ED54), 못 만들면 스트레스 +1(100까지)·타이머 절반(0x0211ED74).
 *  - 식사와는 관계없고 하루 횟수 제한도 없다. 예전 웹판 사용자 지정(5시간·식후 2~3시간·하루 4회, 2026-11-14)은 폐기.
 *  - 못 만드는 경우 = 그 시설 바닥 똥이 상한일 때(2026-12-14 원본 확인·형규 지정으로 적용): 똥은 시설마다 따로 세고(시설 물체 +0x50 똥 목록),
 *    상한은 시설 정원과 같은 값 '모양 칸 수 × 2'(arm9 0x0204F318 → +9, 생성 0x02111944가 +9 ≤ 똥 수면 실패). 그 시설 디지몬 모두의 똥을 합쳐 센다.
 *    바닥 물체 칸 전체 40개 한도(0x02111944)는 웹판에 두지 않는다.
 * 웹판: 원본 표가 없는 기본 케이지·자유 활동 구역은 예전처럼 디지몬마다 5개(POOP_MAX). 조그레스 케이지(웹판)는 정원 2를 그대로 상한으로 쓴다.
 */
export const POOP_INTERVAL_BY_STAGE = [0, 180, 360, 600, 720, 840, 840] as const;
export function poopInterval(stage: number): number {
  return POOP_INTERVAL_BY_STAGE[stage] ?? POOP_INTERVAL_BY_STAGE[6];
}
export const POOP_MAX = 5;
/**
 * 똥 누는 자리 (원본 overlay9_18, 2026-12-06 적용):
 *  - 쉬는 상태(상태 1)에 들어갈 때마다 '똥 눌 기회'가 한 번 생긴다(진입 함수 0x0211B294가 +0x42C = 1).
 *  - 쉬는 동안 타이머가 간격을 넘으면 발밑 바닥 깊이(field_cmNN_01.col, 8px 칸)를 본다(0x02119AC4).
 *    2 이상이면 눈다(상태 0xE). 1 이하(벽·가장자리에 붙은 칸, 시설 밖)면 이번 기회를 버리고(+0x42C = 0) 다음 쉬기를 기다린다.
 *    타이머는 그대로라 다음에 안쪽 칸에서 쉬면 바로 눈다.
 *  - 걷기·먹기·훈련·잠·빈사 등 다른 상태에서는 누지 않는다.
 * 웹판: 자리 판정은 화면(web/game.js)이 한다. tickFarm의 poopReady가 false를 돌려주면 이번 분에는 누지 않고 타이머를 그대로 둔다.
 * 화면이 쉬는 디지몬을 매 프레임 보고 poopNow로 바로 누게 한다.
 */
/** 똥 시간이 됐는지: 깨어 있고, 빈사가 아니고, 타이머가 세대별 간격을 넘었다 (원본 0x0211AD08).
 *  동물원·목장도 똥은 똑같이 누고, 자동 빗자루가 곧 치운다(원본 0x0211165C, autoCareFallback 참고) */
export function poopDue(d: Digimon): boolean {
  if (d.isEgg || d.dying || isSleeping(d)) return false;
  return d.poopTimer > poopInterval(getSpecies(d.speciesId).stage);
}
/** 이 디지몬이 있는 곳의 똥 상한. null이면 시설 상한이 없는 곳(기본 케이지·자유 활동 구역)이라 디지몬마다 POOP_MAX */
export function poopCap(d: Pick<Digimon, 'cage' | 'cageInstance'>): number | null {
  if (d.cageInstance === null) return null;
  const cage = getCage(d.cage);
  return hasOriginalCapacity(cage) || cage.jogress ? cage.capacity : null;
}
/** 지금 똥을 하나 더 놓을 자리가 있는가. cagePoop = 같은 시설(dirtKey) 바닥 똥 합계 */
export function poopRoom(d: Digimon, cagePoop: number): boolean {
  const cap = poopCap(d);
  return cap === null ? d.poop < POOP_MAX : cagePoop < cap;
}
/** 같은 시설(dirtKey)에 있는 디지몬들의 바닥 똥 합계 */
export function cagePoopCount(save: SaveData, d: Digimon): number {
  const k = dirtKey(d);
  return save.digimon.reduce((n, o) => n + (dirtKey(o) === k ? o.poop ?? 0 : 0), 0);
}
/** 똥 한 번: 바닥 상한이면 못 누고 스트레스 +1·타이머 절반 (원본 0x0211ED54·0x0211ED74) */
function poopOnce(d: Digimon, events: FarmEvent[], room: boolean): void {
  if (room) {
    d.poopTimer = 0;
    d.poop += 1;
    events.push({ type: 'poop', uid: d.uid });
  } else {
    d.poopTimer = Math.floor(d.poopTimer / 2);
    d.stress = Math.min(100, (d.stress ?? 0) + 1);
  }
}
/** 화면이 '쉬는 중이고 발밑이 안쪽 칸'이라고 본 디지몬이 지금 똥을 눈다. 똥 시간이 아니면 그대로 */
export function poopNow(save: SaveData, uid: number): { save: SaveData; events: FarmEvent[] } {
  const events: FarmEvent[] = [];
  const at = save.digimon.findIndex((d) => d.uid === uid);
  if (at < 0 || !poopDue(save.digimon[at])) return { save, events };
  const d = { ...save.digimon[at] };
  poopOnce(d, events, poopRoom(d, cagePoopCount(save, d)));
  const digimon = save.digimon.slice();
  digimon[at] = d;
  return { save: { ...save, digimon }, events };
}

/**
 * 원본 배고픔(overlay9_18 0x02118058, 육성 화면이 게임 시간마다 호출 0x0211478C):
 *  - 먹을 때마다(한 입마다, 0x0211BC30) 두 카운터를 0으로 → 먹은 뒤 4시간(+0x174가 시간 단위 60분 × 4까지)은 배가 줄지 않는다.
 *  - 그 뒤 +0x170이 2시간(60 × 2)에 닿을 때마다 배(+0x08) −1, 카운터 0. 배가 0이면 더 줄지 않는다.
 *  - 가을(계절 2)·열혈(성격 4)·계절 안 1·3·5·7일(0부터 센 날이 짝수)·시계가 도는 동안이면 흐르는 시간을 10배로 센다
 *    (0x021180D0~0x02118110, 시간 단위 표 arm9 0x020C7F6C = 계절 4·날 8·시 24·분 60).
 * 웹판 포만감 100 = 배가 종 용량만큼 → 배 한 칸 = 100/용량.
 * 낮잠 중에도 센다: 육성 배우 상태 표(overlay9_18 0x0212BA30, 상태마다 함수 4개)에서 상태 4 = 잠(진입 0x0211B888·깸 0x0211B8FC),
 * 상태 5 = 먹기(0x0211B9C4~, 한 입 0x0211BC18)이고 이 함수는 상태 5만 건너뛴다. 밤(21시~7시)은 원본도 시계가 멈춰(경과 분 0, 0x021217DC) 세지 않는다.
 */
export const HUNGER_TIMER = { graceMinutes: 4 * 60, stepMinutes: 2 * 60, autumnHotBlood: 10 } as const;
/**
 * 포만감(0~100)에 배 칸(원본 +0x08, 종 용량까지의 정수)을 더하고 뺀다. 칸 단위로 계산해 다시 포만감으로 바꾸므로
 * 100/용량이 나누어떨어지지 않는 종(성숙기 용량 14)도 용량 칸이면 정확히 100이 된다.
 * (2026-12-21 수정: 예전에는 포만감에 100/14를 더해 반올림하다 14칸을 먹어도 99.999998이 되어, 한 칸(고기 1/4)을 더 먹었다)
 */
export function bellyAdd(hunger: number, size: number, units: number): number {
  const cap = Math.max(1, size);
  const now = Math.round((hunger * cap) / 100 * 1e6) / 1e6;
  const next = Math.max(0, Math.min(cap, Math.round((now + units) * 1e6) / 1e6));
  return next >= cap ? 100 : Math.round((next * 100) / cap * 1e6) / 1e6;
}
export function ateMeal(d: Digimon): Digimon {
  return { ...d, hungerGrace: 0, hungerStep: 0 };
}
export function hungerTick(d: Digimon, clock: number, minutes = 1): void {
  if (d.isEgg || d.hunger <= 0) return;
  const { season, day } = dateOf(clock);
  const add = minutes * (season === 2 && d.personality === '열혈' && day % 2 === 1 ? HUNGER_TIMER.autumnHotBlood : 1);
  const grace = d.hungerGrace ?? 0;
  if (grace < HUNGER_TIMER.graceMinutes) {
    d.hungerGrace = Math.min(HUNGER_TIMER.graceMinutes, grace + add);
    return;
  }
  const step = (d.hungerStep ?? 0) + add;
  if (step < HUNGER_TIMER.stepMinutes) {
    d.hungerStep = step;
    return;
  }
  d.hungerStep = 0;
  d.hunger = bellyAdd(d.hunger, getSpecies(d.speciesId).size, -1);
}


/** 원본 표의 각성/수면 범위. 분 단위 진행과 야간 일괄 수면의 병합은 웹판 정책이다. */
const cycleMinutes = (range: number[], rng: Rng) => range[0] + Math.floor(rng() * Math.max(1, range[1] - range[0]));
export const isSleeping = (d: Digimon): boolean => !d.isEgg && d.restCycle?.species === d.speciesId && d.restCycle.sleepLeft > 0;
/** 깨어 있는 시간(원본 졸음 +0xC)을 n만큼 더한다 = 다음 낮잠까지 남은 각성을 n만큼 줄인다. 자는 중이면 그대로 */
export function addAwakeTime(d: Digimon, n: number): Digimon {
  const c = d.restCycle;
  if (!c || c.species !== d.speciesId || c.sleepLeft > 0 || n <= 0) return d;
  return { ...d, restCycle: { ...c, awakeLeft: Math.max(0, c.awakeLeft - n) } };
}
/**
 * 테이머가 디지몬을 다른 케이지로 옮겨 놓으면 새 훈련으로 본다 (형규 확인: 옮겨 놓으면 훈련해야 한다).
 * 예전에는 '훈련 케이지가 아닌 곳에서 1분 이상' 있어야 다시 훈련해서, 훈련 케이지끼리 옮기거나
 * 1분이 지나기 전에 다시 넣으면 훈련하지 않았다. 같은 케이지 안에서 자리만 옮긴 것은 그대로 둔다.
 */
export function relocate(d: Digimon, cage: string, instance: string | null): Digimon {
  if (d.cage === cage && d.cageInstance === instance) return d;
  const moved = d.cageInstance !== undefined && d.cageInstance !== instance;
  return { ...d, cage, cageInstance: instance, ...(moved ? { trainDone: false, trainMinutes: 0 } : {}) };
}
/**
 * 훈련하는 케이지인가: 능력치·종족 수치·배틀 수를 올리는 시설과 내성 시설(신전·사막·얼음·발전소·동굴).
 * 내성 시설은 2026-11-29부터 팔았지만 이 판정에서 빠져 있어 넣어도 훈련하지 않았다(2026-12-14 형규 확인, 원본 결과표 no.13·20·21·22·40)
 */
export const isTrainingCage = (cage: Pick<Cage, 'up' | 'apUp' | 'battleUp' | 'resist'>) => !!(cage.up || cage.apUp || cage.battleUp || cage.resist);
/** 훈련 케이지에 있는데 훈련을 못 하는 이유. 할 수 있으면 null */
export function trainingBlocker(d: Digimon): string | null {
  const cage = getCage(d.cage);
  if (!isTrainingCage(cage)) return null;
  // 원본: 알은 시설 행동 선택 전에 부화 상태 22로 분기한다(overlay18 0x0211AB8C~98).
  if (d.isEgg) return '부화한 뒤 이 케이지에서 훈련할 수 있습니다';
  if (d.trainDone) return '이미 이 케이지에서 훈련을 마쳤습니다. 다른 케이지로 옮겼다 다시 넣으면 또 훈련합니다';
  if (isSleeping(d)) return '자고 있어서 훈련하지 않습니다';
  if (d.sick) return '병에 걸려 훈련하지 않습니다';
  if (d.injured) return '다쳐서 훈련하지 않습니다';
  if (d.dying) return '빈사 상태라 훈련하지 않습니다';
  return null;
}
/** 훈련 상태 판정은 화면의 성급한 달리기와 실제 훈련이 공유한다. */
/**
 * 사육장을 떠날 때 프로틴 처리 (원본, 2026-12-24 확인).
 *  - 원본 게임 흐름 상태 5(육성)의 '종료'(arm9 0x205EB74, 흐름 표 0x020BDF48 칸 22 — 상태 엔진 0x2043388은 이전 상태 종료 → 새 상태 진입 순)는
 *    모든 디지몬의 먹은 양(+0x46 입 + +0x44 개수 × 16)을 분노 초 값으로 바꿔 +0x44에 둔다: 4 미만 0, 4~23 → 10, 24~43 → 20, 44 이상 → 30.
 *    육성에서 나가는 모든 길(사냥터 선택·케이지 편집·배틀 접수·상점·도감·하루 결과 등)이 이 종료를 지난다.
 *  - 배틀은 그 값으로 분노를 걸고 지운다(overlay19 0x2117C20, 배틀 끝 0x2111CE0에서 +0x44·+0x46 모두 0).
 *  - 배틀 없이 사육장에 다시 들어오면(overlay18 사육장 생성 0x2110480 → 0x2111D30) 10 미만 0·20 미만 1·그 밖 2개로 되돌린다.
 *    그래서 알약 3개 이상의 30초는 사육장을 나가 바로 배틀할 때만 쓰이고, 그냥 다녀오면 2개(20초)로 준다.
 *  - 날이 바뀔 때 지우는 코드는 없다(하루 결과 overlay·실행 코드에서 +0x44·+0x46을 쓰는 곳 없음). 예전 웹판 '하루만 유지'는 없앰.
 * 웹판은 먹은 알약 수(한 알 = 16입)로 세므로: 분노 초 = 0·10·20·30(알약 0·1·2·3개 이상), 돌아올 때 개수 = min(개수, 2).
 */
export function leaveFarmProtein(save: SaveData): SaveData {
  if (!save.digimon.some((d) => d.protein || d.proteinRage !== undefined)) return save;
  return {
    ...save,
    digimon: save.digimon.map((d) => {
      const p = Math.max(0, Math.floor(d.protein ?? 0));
      if (!p && d.proteinRage === undefined) return d;
      const rage = proteinRageOf(p);
      const { proteinRage: _old, ...rest } = d;
      return { ...rest, protein: Math.min(p, 2), ...(rage ? { proteinRage: rage } : {}) };
    }),
  };
}
const proteinRageOf = (p: number) => [0, 10, 20, 30][Math.min(3, p)];

/**
 * 사육장 화면을 떠나면(배틀·사냥·상점·도감·테이머 정보·놓아주기·다음 날·이어하기) 하던 훈련은 취소된다 (형규 지정 2026-12-24, 원작 확인).
 * 원본: 훈련 진행(동작 반복 수 +0x1DC/+0x1DE, 상태 +0xE)은 사육장 배우(overlay18 0x211D180)에만 있고 저장 데이터(+0x114)에는 없다.
 * 사육장 장면이 끝나면 배우가 사라져 결과 없이 끝난다. 훈련 동작은 시설에 내려놓을 때만 시작된다(시설 표 arm9 0x020C81E4 +0 칸을
 * 쓰는 곳이 내려놓기 0x211C8E0·0x21262EC뿐, 평소 행동 0x21191D4는 +4·+8 칸) → 다시 훈련하려면 디지몬을 옮겨 놓아야 한다.
 * 웹판: 훈련 중이던(시설 안·아직 결과 전) 디지몬을 '이번 배치에서는 끝남'(trainDone)으로 두고 진행분을 버린다.
 */
export function cancelTraining(save: SaveData): { save: SaveData; canceled: number[] } {
  const canceled = save.digimon.filter((d) => isTraining(d)).map((d) => d.uid);
  if (!canceled.length) return { save, canceled };
  const ids = new Set(canceled);
  return { save: { ...save, digimon: save.digimon.map((d) => (ids.has(d.uid) ? { ...d, trainDone: true, trainMinutes: 0 } : d)) }, canceled };
}
export function isTraining(d: Digimon): boolean {
  const cage=getCage(d.cage);
  return isTrainingCage(cage)&&!d.isEgg&&!d.trainDone&&!isSleeping(d)&&!d.sick&&!d.injured&&!d.dying;
}
/**
 * 하루 끝 30분 전부터는 새로 낮잠에 들지 않는다 (2026-12-14 원본 확인·형규 지정으로 적용).
 * 원본 overlay9_18 0x0211A190: 21시이고 30분 이상이면 0 → 졸음이 찬 디지몬이 잠으로 가는 판정(0x0211AFD4~0x0211AFF8, 0x0211B0A8, 0x0211D5CC)을 막는다.
 * 원작 하루 끝은 22:00(시계가 스스로 멈춤, arm9 0x0207AF88)이라 21:30~21:59. 웹판도 2026-12-28부터 22:00 마감이라 원작과 같다.
 * 이미 자고 있는 디지몬은 그대로 잔다. 막힌 동안 깨어 있는 시간은 0에 머물러 있다가 다음 날 아침 주기를 새로 시작한다.
 */
export const NAP_BLOCK_MINUTES = 30;
export function napBlocked(clock: number): boolean {
  const m = ((clock % MIN_PER_DAY) + MIN_PER_DAY) % MIN_PER_DAY;
  return m >= DAY_END_MINUTE - NAP_BLOCK_MINUTES && m < DAY_END_MINUTE;
}
function tickRestCycle(d: Digimon, rng: Rng, night: boolean, clock?: number): boolean {
  const real = originalSpecies(d.speciesId);
  if (!real) return false;
  // 밤에는 기존 하루 마감을 유지한다. 낮잠 잔여를 아침으로 넘기지 않고 각성 주기를 새로 시작.
  if (night) {
    d.restCycle = undefined;
    return true;
  }
  const old = d.restCycle;
  const cycle = d.restCycle = old?.species === d.speciesId
    ? { ...old } : { species: d.speciesId, awakeLeft: cycleMinutes(real.awake, rng), sleepLeft: 0 };
  if (cycle.sleepLeft > 0) {
    cycle.sleepLeft -= 1;
    if (!cycle.sleepLeft) cycle.awakeLeft = cycleMinutes(real.awake, rng);
  } else if (--cycle.awakeLeft <= 0) {
    cycle.awakeLeft = 0;
    if (clock === undefined || !napBlocked(clock)) cycle.sleepTotal = cycle.sleepLeft = cycleMinutes(real.sleep, rng);
  }
  return isSleeping(d);
}

function clampToOriginal(d: Digimon, keepTrained = false): Digimon {
  let changed = false;
  const stats = { ...d.stats };
  for (const k of STAT_KEYS) {
    // keepTrained: 잠재력 폭을 90~110%로 넓힌 뒤(2026-12-29) 잠재력이 낮은 개체가 예전에 키운 값은 깎지 않는다 —
    // 이 종이 가질 수 있는 가장 높은 최대값(잠재력 1)으로만 자른다. 잠재력이 없는 옛 디지몬은 예전처럼 종 최대값
    const own = digimonBounds(d, d.speciesId, k).max;
    const max = keepTrained && d.potential ? Math.max(own, bestCap(statBounds(d.speciesId, k).max, k)) : own;
    if (stats[k] > max) { stats[k] = max; changed = true; }
  }
  if (!changed) return d;
  return { ...d, stats, ...(d.hpNow !== undefined ? { hpNow: Math.min(d.hpNow, stats.hp) } : {}) };
}

export function upgradeSave(save: SaveData): SaveData {
  const s = { ...save, wires: save.wires ?? 0 };
  // 사냥터별 잡은 횟수: 없으면 빈 표, 이상한 값은 0~8 정수로 (2026-12-06 추가)
  const catches: Record<string, Record<string, number>> = {};
  for (const [field, list] of Object.entries(s.huntCatches && typeof s.huntCatches === 'object' ? s.huntCatches : {}))
    if (list && typeof list === 'object') for (const [name, n] of Object.entries(list)) {
      const v = Math.max(0, Math.min(8, Math.floor(Number(n) || 0)));
      if (v) (catches[field] ??= {})[name] = v;
    }
  s.huntCatches = catches;
  // 특별 출현 3칸·놓아준 디지몬 (2026-12-06 추가). 없으면 빈칸
  const specials = Array.isArray(s.huntSpecials) ? s.huntSpecials : [];
  s.huntSpecials = [0, 1, 2].map((i) => { const x = specials[i]; return x && typeof x.field === 'string' && typeof x.speciesId === 'string' && SPECIES[x.speciesId] ? { field: x.field, speciesId: x.speciesId } : null; });
  s.huntSpecialNext = Number.isInteger(s.huntSpecialNext) ? ((s.huntSpecialNext as number) % 3 + 3) % 3 : 0;
  // 놓아준 디지몬 기록: 예전 한 마리(huntReleased)를 목록으로 옮기고 최대 3마리(웹판, 2026-12-16)
  const oldReleased = s.huntReleased && SPECIES[s.huntReleased.speciesId] && !s.huntReleased.isEgg ? [s.huntReleased] : [];
  const releasedList = Array.isArray(s.huntReleasedList) ? s.huntReleasedList : [];
  s.huntReleasedList = [...releasedList, ...oldReleased].filter((d) => d && SPECIES[d.speciesId] && !d.isEgg).slice(-HUNT_RELEASED_MAX);
  s.huntReleased = null;
  if (!Array.isArray(s.ropes) || !s.ropes.length) {
    const level = Math.max(1, Math.min(4, s.ropeLevel ?? 1));
    s.ropes = ['digi1', 'hard1', 'clone1', 'ultima1'].slice(0, level);
  }
  if (!s.ropes.includes(s.rope)) s.rope = bestRope(s.ropes);
  // 원작은 운동장을 처음부터 가진다(원본 아이템 표 '처음 가진 수' 1). 2026-11-29 이전 저장에도 넣어 준다(설치는 하지 않음)
  if (Array.isArray(s.cages) && !s.cages.includes('운동장')) s.cages = [...s.cages, '운동장'];
  // 뺀 케이지(원작에 없는 미니 숲·미니 공장·미니 얼음, 운동장과 겹치는 미니 운동장): 산 값과 레벨 업에 쓴 값을 돌려주고, 안에 있던 디지몬은 기본 케이지로
  if (Array.isArray(s.cages) && s.cages.some((c) => c in REMOVED_CAGES)) {
    const refund = removedCageRefund(s);
    s.cages = s.cages.filter((c) => !(c in REMOVED_CAGES));
    s.bits = Math.min(MONEY_MAX, (s.bits ?? 0) + refund);
  }
  if (Array.isArray(s.digimon) && s.digimon.some((d) => d.cage in REMOVED_CAGES))
    s.digimon = s.digimon.map((d) => (d.cage in REMOVED_CAGES ? { ...d, cage: '기본 케이지', cageInstance: null } : d));
  if (s.cageLevels && Object.keys(s.cageLevels).some((c) => c in REMOVED_CAGES))
    s.cageLevels = Object.fromEntries(Object.entries(s.cageLevels).filter(([c]) => !(c in REMOVED_CAGES)));
  if (!s.memoryCard) s.memoryCard = MEMORY_CARDS[0].size;
  // 기억 없는 알은 이제 무작위 유년기I로 부화한다. 한 번도 살지 않은 예전 시작 알(디지에그화 0번)은 원래대로 originBaby(깜몬)로 태어나게 기억을 적는다
  if (Array.isArray(s.digimon) && s.digimon.some((d) => d.isEgg && !d.memory?.first?.[1] && !d.eggs && d.originBaby)) {
    s.digimon = s.digimon.map((d) => (d.isEgg && !d.memory?.first?.[1] && !d.eggs && d.originBaby ? { ...d, memory: { first: { ...(d.memory?.first ?? {}), 1: d.originBaby }, second: { ...(d.memory?.second ?? {}) } } } : d));
  }
  // 2026-12-04 이전에 잡은 디지몬은 아래 세대 기억이 비어 있다. 원본처럼 진화 전 목록에서 빈 칸만 채운다(이미 적힌 기억은 그대로)
  if (Array.isArray(s.digimon) && s.digimon.some((d) => !d.isEgg && !d.memory?.first?.[1] && (SPECIES[d.speciesId]?.stage ?? 0) >= 2)) {
    s.digimon = s.digimon.map((d) => {
      if (d.isEgg || d.memory?.first?.[1] || (SPECIES[d.speciesId]?.stage ?? 0) < 2) return d;
      const seed = seedMemory(d.speciesId, defaultRng);
      if (!seed) return d;
      return { ...d, memory: { first: { ...seed.first, ...(d.memory?.first ?? {}) }, second: { ...(d.memory?.second ?? {}) } } };
    });
  }
  // 예전 알약은 병·부상 치료용이었다 → 약으로 옮기고, 알약은 이제 프로틴(강화)
  if (s.medicine == null) {
    s.medicine = s.pills ?? 0;
    s.salve = 1;
    s.pills = 0;
  }
  if (s.salve == null) s.salve = 0;
  if (!s.gear) s.gear = {};
  delete s.ropeLevel;
  // 보유 타이틀만 이전한다. 랭크·용량·진화 제한은 새 타이틀/랭크 규칙으로 재계산한다.
  s.titles = migrateTitleIds(s.titles);
  // 타이틀을 딴 해·본선 우승한 해(2027-01-01 추가): 기록이 없는 옛 저장은 지금 해에 딴 것으로 본다 → 다음 해부터 홀더가 강해진다
  const yearNow = dateOf(s.clock).year, years = s.titleYears && typeof s.titleYears === 'object' ? s.titleYears : {};
  s.titleYears = Object.fromEntries(s.titles.map((id) => { const y = Math.floor(Number(years[id])); return [id, y >= 1 && y <= yearNow ? y : yearNow]; }));
  s.championYears = Array.isArray(s.championYears) ? [...new Set(s.championYears.filter((y) => Number.isInteger(y) && y >= 1 && y <= yearNow))] : [];
  if (s.champion && !s.championYears.length) s.championYears = [yearNow];
  s.championPicks = Math.min(s.championYears.length, Math.max(0, Math.floor(Number(s.championPicks) || 0))); // 우승 보상으로 개체값을 올린 횟수
  // 디지몬 등록(2027-01-01): 없거나 깨진 기록은 비우고, 지금 없는 종은 지우지 않고 둔다(점수에는 안 들어감)
  s.registry = s.registry && typeof s.registry === 'object' && !Array.isArray(s.registry) ? Object.fromEntries(Object.entries(s.registry).filter(([, at]) => Number.isFinite(at))) : {};
  // 라이벌 도전장은 '받는다'로 연 배틀 준비 창 안에서만 살아 있다(원작 arm9 0x0208B8A8: 받으면 바로 그 배틀, 도전장이 남지 않음).
  // 창을 연 채 새로고침·종료하면 닫힘 처리가 안 돼 저장에 남으므로, 불러올 때 지운다(2026-12-24)
  delete s.challenge;
  // 타이틀 참가 체크(2026-12-21 추가): 옛 저장은 체크 없음으로 시작. 옛 타이틀 ID도 같은 표로 옮긴다
  s.titleChecks = Array.isArray(s.titleChecks) ? migrateTitleIds(s.titleChecks) : [];
  // 피로(웹판 임시 값)는 2026-12-24 없앴다 (형규 지정)
  if (s.digimon.some((d) => 'fatigue' in d)) s.digimon = s.digimon.map((d) => { const { fatigue: _f, ...rest } = d as Digimon & { fatigue?: number }; return rest as Digimon; });
  // 메일함(웹판 2026-12-24): 없던 저장은 이미 받은 것이 확실한 도움말·계절·안내 메일로 채운다
  if (!Array.isArray(s.mailLog)) s.mailLog = seedMailLog(s);
  // 진화해 본 길 (2027-01-02 추가). 없던 저장은 키우는 디지몬이 거쳐 온 길로 채운다
  s.evoRoutes = Array.isArray(s.evoRoutes) ? s.evoRoutes.filter((r) => typeof r === 'string') : seedEvoRoutes(s.digimon);
  s.evoRoutes = [...new Set([...s.evoRoutes, ...jogressRoutesOf(Array.isArray(s.digimon) ? s.digimon : [])])];
  s.routeMedals = Array.isArray(s.routeMedals) ? s.routeMedals.filter((id) => typeof id === 'string') : [];
  s.routeMedals = [...s.routeMedals, ...newRouteMedals(s)];
  // 테이머 이름·변경권 (2027-01-02 추가). 없으면 그대로 두어 화면이 한 번 묻는다. 이상한 값은 버린다
  if (typeof s.tamerName !== 'string' || !s.tamerName.trim()) { delete s.tamerName; delete s.tamerRenames; }
  else s.tamerRenames = Math.max(0, Math.min(TAMER_RENAME_TICKETS, Math.floor(Number(s.tamerRenames ?? 0)) || 0));
  // 예전 임시 케이지 이름을 원작 이름으로 옮긴다
  const renamed = (id: string) => CAGE_RENAMES[id] ?? id;
  if (s.cages.some((c) => CAGE_RENAMES[c])) s.cages = [...new Set(s.cages.map(renamed))];
  if (s.digimon.some((d) => CAGE_RENAMES[d.cage])) s.digimon = s.digimon.map((d) => (CAGE_RENAMES[d.cage] ? { ...d, cage: renamed(d.cage) } : d));
  // 기존 바닥 똥/배치/능력치는 보존한다. 새 예약/일일 횟수만 추가하며 재접속으로 초기화하지 않는다.
  // 2026-12-03 디지에그화 보너스를 '상한 올리기'에서 '늘 더하기'로 바꿈: 예전 규칙으로 원작 최고를 넘겨 훈련한 몫은 원작 최고로 자른다
  // (넘긴 만큼은 이제 보너스로 늘 붙는다). 보너스가 없는 개체는 그대로
  s.digimon = s.digimon.map((d) => (d.ceilingBonus && !d.isEgg ? clampToOriginal(d) : d));
  // 2026-12-14 조그레스 종 등급·능력치별 끝 칸(형규 지정): 새 최고치를 넘은 능력치는 불러올 때 새 최고치로 깎는다(낮아진 최저치로 올리지는 않음)
  s.digimon = s.digimon.map((d) => (!d.isEgg && isJogressCurve(d.speciesId) ? clampToOriginal(d, true) : d));
  // 2026-12-18 개체 잠재력(형규 지정): 잠재력이 없는 예전 디지몬은 지금 능력치가 종 범위에서 어디쯤인지로 정한다 (알은 부화할 때). 예전 규칙 자르기 뒤에 해야 넘긴 몫이 잠재력으로 둔갑하지 않는다
  s.digimon = s.digimon.map((d) => (!d.isEgg && !d.potential && SPECIES[d.speciesId] ? { ...d, potential: potentialFromStats(d) } : d));
  // 2026-12-03 디지에그화 보너스가 '디지에그화 횟수 × 1%'로 바뀌어 예전 칸(ceilingBonus, 생마다 진행도 × 10%)은 쓰지 않는다
  s.digimon = s.digimon.map((d) => {
    if (!d.ceilingBonus && !d.jogress?.bonus) return d;
    const { ceilingBonus: _old, ...rest } = d;
    return rest.jogress ? { ...rest, jogress: { partner: rest.jogress.partner } } : rest;
  });
  // 예전 식후 배설 예약·하루 횟수(bowel)는 원본 배설 규칙으로 바꾸며 없앤다(2026-12-05). 배설 타이머는 이어서 센다
  s.digimon = s.digimon.map(d => { const { bowel: _old, ...rest } = upgradeStats(d) as Digimon & { bowel?: unknown };
    return {...rest, poopTimer:Number.isFinite(d.poopTimer)?Math.max(0,d.poopTimer):0, ...fixResistNames(d)}; });
  return upgradeMegaLog(s);
}

/** 예전 훈련 기록은 빛·어둠 내성 이름이 서로 바뀌어 있었다. 한 번만 맞바꾸고 resistVersion 1을 붙인다 */
function fixResistNames(d: Digimon): Partial<Digimon> {
  if (d.resistVersion === 1) return {};
  const r = d.resistance;
  if (!r || (r.빛 === undefined && r.어둠 === undefined)) return { resistVersion: 1 };
  const fixed = { ...r };
  delete fixed.빛; delete fixed.어둠;
  if (r.어둠 !== undefined) fixed.빛 = r.어둠;
  if (r.빛 !== undefined) fixed.어둠 = r.빛;
  return { resistance: fixed, resistVersion: 1 };
}

export function freshSave(now = Date.now(), rng: Rng = defaultRng): SaveData {
  return {
    version: 2,
    clock: START_CLOCK,
    bits: 500,
    // 처음 가진 수: 원본 아이템 표 육성 상품 레코드(분류 0)의 '처음 가진 수' 먹이 50·프로틴 10·약 10·상처약 10 (2026-12-05 적용)
    meat: START_CARE_ITEMS.meat,
    pills: START_CARE_ITEMS.pills,
    medicine: START_CARE_ITEMS.medicine,
    salve: START_CARE_ITEMS.salve,
    rotten: 0,
    ropes: [START_ROPE],
    rope: START_ROPE,
    memoryCard: MEMORY_CARDS[0].size,
    // 시작 장비는 원본 아이템 표의 '처음 가진 수': 핸드 건α 20, 일반 고기 10 (노멀 와이어는 블루부터)
    wires: 0,
    gear: { hand1: 20, bait1: 10 },
    cages: [...START_CAGES],
    // 원작처럼 디지에그에서 시작한다 (30분 뒤 깜몬 부화)
    digimon: [{
      ...newDigimon(1, '깜몬', rng), isEgg: true, potential: undefined, // 잠재력은 부화할 때 굴린 위치로
      // 시작 알은 깜몬으로 부화하도록 유년기I 기억을 깜몬으로 둔다 (기억 없는 알은 무작위 유년기I)
      memory: { first: { 1: '깜몬' }, second: {} },
      stats: { hp: 0, tp: 0, atk: 0, def: 0, int: 0, spd: 0 },
      eggTraining: { kind: 0, stats: initialStats(0, rng), resistance: initialResistance(0, rng) },
    }],
    titles: [],
    titleChecks: [],
    mailLog: [],
    qualifiedYear: null,
    champion: false,
    nextUid: 2,
    megaLog: 1,
    seen: ['깜몬'],
    lastSavedAt: now,
  };
}

/** 쓰고 있는 사육 용량 G (원본 종 표 +33). 알은 원작처럼 12G(EGG_CAP) */
export const usedCapacity = (save: SaveData) => save.digimon.reduce((s, d) => s + (d.isEgg ? EGG_CAP : getSpecies(d.speciesId).cap), 0);

export type FarmEvent =
  | { type: 'routes'; /** 진화 루트를 모두 채운 종 */ species: string }
  | { type: 'hatched' | 'evolved'; uid: number; from: string; to: string; memory?: boolean; /** 처음 거친 궁극체면 그 디지몬의 이력이 몇 종이 되었는지 */ mega?: number }
  | { type: 'egg'; uid: number; from: string; reason?: 'sick' | 'manual'; partner?: boolean }
  | { type: 'lost'; uid: number; name: string; reason: string }
  | { type: 'sick'; uid: number; name: string }
  | { type: 'injured'; uid: number; name: string }
  | { type: 'dying'; uid: number; name: string; cause: 'sick' | 'injured' | 'hunger' | 'hp' }
  | { type: 'revived'; uid: number; name: string }
  | { type: 'poop'; uid: number }
  /** 훈련 완료 후 실제로 오른·내린 능력치 (예: 'HP +3, 방어 -1') */
  | { type: 'trained'; uid: number; name: string; changes: string }
  | { type: 'blocked'; uid: number; name: string; reason: 'rank' | 'capacity' }
  /** 수명이 한 번 늘었다 (원본 +0x4C). rank: 랭크 때문에 못 한 진화, bond: 수명이 다할 때 유대·배틀 조건(canExtendByBond) */
  | { type: 'extended'; uid: number; name: string; reason: 'rank' | 'bond' }
  /** 불만 반응 (원본 반응 18, overlay18 0x2118FF4: 스트레스 +1). lonely: 겁쟁이가 혼자, cramped: 완전체·궁극체가 좁은 케이지 */
  | { type: 'grumble'; uid: number; name: string; reason: 'dirty' | 'crowded' | 'lonely' | 'cramped' }
  /** 케이지를 치워 더러운 것이 하나도 없게 되자 기뻐함 (원본 반응 9: 스트레스 -1) */
  | { type: 'relieved'; uids: number[] }
  /** 쓰다듬기가 6분을 채워 유대 +1·스트레스 -1 */
  | { type: 'petted'; uid: number; name: string };

/**
 * 기억 기록 (원본 ARM9 0x2062E80~0x2062F2C): 진화·디지에그화로 모습이 바뀔 때마다 바뀌기 전 종을
 * 그 세대 칸에 적는다. 이전 기억(first)은 second로 밀린다.
 */
export function remember(d: Digimon): Digimon['memory'] {
  const stage = getSpecies(d.speciesId).stage;
  const m = d.memory ?? { first: {}, second: {} };
  // 조그레스 종은 기억에 적지 않는다 (짝 없이 기억 진화로 되는 것을 막음, docs/jogress.md)
  if (isJogressSpecies(d.speciesId)) return m;
  return { first: { ...m.first, [stage]: d.speciesId }, second: { ...m.second, ...(m.first[stage] ? { [stage]: m.first[stage] } : {}) } };
}

/**
 * 기억 진화 (원본 사육 overlay18 0x21165A4~0x21167A0, 0x21167E4). 세대 수명이 다했을 때만 적용한다.
 *  - 진화할 곳이 정해졌을 때: 다음 세대의 기억이 두 칸이면 1/3씩 둘째 기억·첫째 기억·원래 진화, 첫째만 있으면 1/2로 첫째 기억.
 *  - 진화 조건을 하나도 못 채웠을 때: 첫째 기억이 있으면 그 모습으로 진화한다.
 */
export function memoryEvolution(d: Digimon, normal: string | null, rng: Rng): string | null {
  const next = getSpecies(d.speciesId).stage + 1;
  const first = d.memory?.first[next], second = d.memory?.second[next];
  if (normal === null) return first ?? null;
  if (first && second) {
    const r = Math.floor(rng() * 3);
    return r === 0 ? second : r === 1 ? first : null;
  }
  if (first) return rng() < 0.5 ? first : null;
  return null;
}

/**
 * 진화 시 능력치/속성 이월은 사육 틱과 배틀 직후에 같은 규칙을 사용한다.
 * bonus: 진화표의 마지막 후보(보통 '시간')가 아닌 후보로 진화했으면 유대 +10 (overlay18 0x211A98C~0x211A9AC).
 */
function evolveDigimon(d: Digimon, to: string, rng: Rng, bonus = false): Digimon {
  // 원본 ARM9 0x2062258: 새 종 구조체(속성·종족 수치 0)를 만들고 능력치만 이월한다 → 진화하면 속성·종족 수치는 0부터
  const ap = Object.fromEntries(Object.keys(d.ap).map((k) => [k, 0])) as Record<ApKey, number>;
  // 부상 위험도(원본 +0x40)·수명 연장(+0x4C)·동거/전염 시간은 이월하지 않아 0. 스트레스(+0x1C)는 50까지만, 유대(+0x20)는 그대로(0x2062660~0x2062694)
  const next: Digimon = { ...d, speciesId: to, stageAge: 0, stats: evolvedStats(d, to, d.eggs, rng), resistance: evolvedResistance(d, to, d.eggs, rng), statVersion: 1, ap, resistTrained: undefined, evolvedAtBattles: d.battles, rottenEaten: 0, memory: remember(d), injuryRisk: 0, lifeExtended: false, mateMinutes: 0, contagionMinutes: 0, lonelyMinutes: 0, crampedMinutes: 0, stress: Math.min(50, d.stress ?? 0) };
  if (bonus) addBond(next, BOND.evolve);
  return logMega(next, to);
}

const megaNews = (d: Digimon, to: string) => { const mega = newMegaCount(d, to); return mega === undefined ? {} : { mega }; };

/** 진화표에서 이 후보가 마지막이 아닌가 (원본 +0x1F0 = 고른 후보가 마지막, 0x21167AC) */
function evoBonus(d: Digimon, normal: string | undefined): boolean {
  if (!normal) return false;
  const evos = getSpecies(d.speciesId).evos;
  const i = evos.findIndex((e) => e.to === normal);
  return i >= 0 && i < evos.length - 1;
}

/** 수명이 다한 뒤의 판정에 기억 진화를 덧씌운다. 기억 진화는 원본처럼 랭크 제한을 다시 보지 않고 용량만 확인한다 */
function lifespanEvolution(d: Digimon, evo: EvoResult, free: number, rng: Rng): (NonNullable<EvoResult> & { memory?: boolean; bonus?: boolean }) | null {
  const bonus = evo?.kind === 'evolve' && evoBonus(d, evo.to);
  const plain = evo?.kind === 'evolve' ? { ...evo, bonus } : evo;
  if (d.isEgg) return plain;
  const sp = getSpecies(d.speciesId);
  if (d.stageAge < lifespanOf(d) || sp.stage >= 6) return plain;
  const to = memoryEvolution(d, evo?.kind === 'evolve' ? evo.to : null, rng);
  if (!to || (evo?.kind === 'evolve' && to === evo.to)) return plain;
  if (getSpecies(to).cap - sp.cap > free) return plain;
  // 기억 진화도 고른 후보 번호는 원래 후보의 것이라 보너스는 같다. 후보가 없을 때의 기억 진화는 보너스 없음(0x21168BC)
  return { kind: 'evolve', to, memory: true, bonus };
}

/**
 * 수명 끝 경고 (웹판 안내, 형규 지정 2026-12-25). 원작 규칙은 그대로 두고 상태창에 미리 알려 준다.
 * 이 세대 수명의 90%가 지났고, 지금 그대로 수명이 끝나면 진화도 연장도 디지에그화도 못 해 로스트될 때만 돌려준다.
 *  - 수명 끝 판정을 그대로 따른다: 진화(시간 후보 포함, 랭크·용량) → 기억 진화(조건을 못 채우거나 막히면 첫째 기억, 용량만 봄)
 *    → 연장(아직 안 했고 유대·배틀 조건(canExtendByBond)을 채웠으며 후보가 없거나 랭크에 막힘) → 랭크에 막혔고 이미 연장했으면 디지에그(원본 판정 3)
 *    → 디지에그화(완전체 이상·배틀 10회 이상) → 로스트.
 *  - 마지막 한 마리도 원작처럼 로스트되므로 똑같이 경고한다.
 * battlesNeeded: 배틀을 몇 번 더 하면 디지에그로 돌아가는지. blocked: 진화가 막힌 이유(랭크·용량) 또는 null(후보 없음)
 */
export const LIFE_WARN_RATIO = 0.9;
export function lifeEndWarning(save: SaveData, uid: number): { battlesNeeded: number; blocked: 'rank' | 'capacity' | null; ratio: number } | null {
  const d = save.digimon.find((x) => x.uid === uid);
  if (!d || d.isEgg) return null;
  const sp = getSpecies(d.speciesId), life = lifespanOf(d), ratio = d.stageAge / Math.max(1, life);
  if (ratio < LIFE_WARN_RATIO || endOfLife(d) === 'egg' || sp.stage >= 6) return null;
  const free = capacityOf(save) - usedCapacity(save);
  const atEnd = { ...d, stageAge: Math.max(d.stageAge, life) };
  const evo = findEvolution(atEnd, tamerRank(save), free);
  if (evo?.kind === 'evolve') return null;
  const memory = memoryEvolution(atEnd, null, () => 0);
  if (memory && getSpecies(memory).cap - sp.cap <= free) return null;
  if (!d.lifeExtended && canExtendByBond(d) && (!evo || evo.reason === 'rank')) return null;
  if (rankBlockedEgg(d, evo)) return null; // 랭크에 막혔고 이미 연장했으면 원작은 디지에그로 돌린다
  return { battlesNeeded: Math.max(1, 10 - d.battles), blocked: evo?.kind === 'blocked' ? evo.reason : null, ratio };
}

export { evoRoute } from './route-log';
/** 진화한 길을 적는다. 기억 진화는 조건을 채운 것이 아니라서, 진화표에 없는 길(조그레스)은 조건이 없어서 뺀다 */
// 이 진화로 그 종의 길을 모두 채웠으면 문장을 적고 events에 'routes'를 더한다 (route-log.ts)
function learnRoutes(save: SaveData, events: FarmEvent[]): SaveData {
  const known = new Set(save.evoRoutes), before = known.size;
  for (const e of events) if (e.type === 'evolved' && !e.memory && getSpecies(e.from).evos.some((x) => x.to === e.to)) known.add(evoRoute(e.from, e.to));
  if (known.size === before) return save;
  const next = { ...save, evoRoutes: [...known] };
  const medals = newRouteMedals(next, events.flatMap((e) => (e.type === 'evolved' ? [e.from] : [])));
  for (const species of medals) events.push({ type: 'routes', species });
  return medals.length ? { ...next, routeMedals: [...(save.routeMedals ?? []), ...medals] } : next;
}
/** 진화한 길 기록이 없던 저장: 지금 디지몬이 이번 생에 거쳐 온 세대(memory)로 채운다.
 *  유년기Ⅰ 기억은 야생·상점 디지몬에게 임의로 넣은 값일 수 있어(seedMemory) 쓰지 않는다 */
function seedEvoRoutes(digimon: readonly Digimon[]): string[] {
  const out = new Set<string>();
  for (const d of digimon) {
    if (d.isEgg || !SPECIES[d.speciesId]) continue;
    const stage = getSpecies(d.speciesId).stage, at = (s: number) => (s === stage ? d.speciesId : d.memory?.first?.[s]);
    for (let s = 2; s < stage; s++) { const a = at(s), b = at(s + 1); if (a && b && SPECIES[a]?.evos.some((x) => x.to === b)) out.add(evoRoute(a, b)); }
  }
  return [...out];
}

/** 시간/포만감 등을 진행하지 않고 조건만 평가한다. 한 번에 개체당 한 단계만 진화한다. */
export function evaluateEvolutions(save: SaveData, rng: Rng = defaultRng, uids?: ReadonlySet<number>): { save: SaveData; events: FarmEvent[] } {
  const events: FarmEvent[] = [], seen = new Set(save.seen);
  const rank = tamerRank(save);
  let free = capacityOf(save) - usedCapacity(save);
  const digimon = [...save.digimon], evolved = new Set<number>();
  let changed = true;
  // 뒤쪽 개체가 더 작은 종으로 진화해 용량을 비우면, 앞에서 막혔던 개체도 같은 평가에서 재시도한다.
  while (changed) {
    changed = false;
    digimon.forEach((d, i) => {
      if ((uids && !uids.has(d.uid)) || evolved.has(d.uid)) return;
      const evo = lifespanEvolution(d, findEvolution(d, rank, free), free, rng);
      if (evo?.kind !== 'evolve') return;
      free -= getSpecies(evo.to).cap - getSpecies(d.speciesId).cap;
      events.push({ type: 'evolved', uid: d.uid, from: d.speciesId, to: evo.to, ...(evo.memory ? { memory: true } : {}), ...megaNews(d, evo.to) });
      seen.add(evo.to);evolved.add(d.uid);changed = true;
      digimon[i] = evolveDigimon(d, evo.to, rng, evo.bonus);
    });
  }
  return { save: events.length ? { ...learnRoutes(save, events), digimon, seen: [...seen] } : save, events };
}

/**
 * 스트레스 (원작 도움말 help #127: 쌓이면 병에 걸린다. 수치는 화면에 나오지 않는다). 100이면 병(원본 0x0211874C).
 * 형규가 정한 웹판 값: 상한 먹이 +50, 병 +40, 70 이상이면 말풍선 표시.
 * 2026-12-08 형규 지정으로 원작에 없는 '배고픔 20 아래부터 +1.5'와 '1시간마다 −1'을 없앴다.
 * 줄어드는 길은 원본처럼 시설 효과(양호실·온천·목장 등)·쓰다듬기·청소뿐이다.
 */
export const STRESS = { rotten: 50, sick: 40, show: 70 };
/** 화면 없는 시뮬레이션에서 훈련 한 번에 걸리는 게임 분 */
export const TRAINING_MINUTES = 15;
/**
 * 빈사 (원작 글: help #124·#137·#140~142, mail #97~99). 시간은 원본 사육 overlay18에서 확인.
 *  - 0x2118188~0x2118214: 병 또는 부상인 동안 +0x180, 배고픈 동안(잠든 때 제외) +0x184가 게임 분마다 는다.
 *  - 0x211B108: 둘 중 하나가 20×60분(20시간) 이상이거나 HP가 최대의 1/10 이하면 빈사(+0x13c=1).
 *  - 0x211F2A0: 빈사 시간(+0x188)이 12시간을 넘으면 상태가 한 번 바뀌고, 24시간을 넘으면 로스트/디지에그 처리.
 *  - 0x2119A50: 약·상처약으로 고치면 +0x180이 0, 먹이를 먹으면 +0x184가 0 → 세 조건이 모두 풀리면 빈사 해제.
 * 이 게임은 사육 중 HP가 줄지 않아 'HP 1/10 이하' 조건은 아직 없다.
 */
export const DYING_AFTER_MINUTES = 1200;
export const DYING_LOST_MINUTES = 1440;
/**
 * 빈사 12시간째 변화 (원본 overlay9_18 0x211F294~0x211F2C0, 같은 갈래 0x2128A78): 빈사 상태에 들어갈 때(0x211F300)
 * 머리 위 빈사 효과(배우 +0x23C, 효과 동작 10번, 몸 높이의 절반 위)의 재생 빠르기 +0x444를 0x1000(1배)으로 두고,
 * 빈사 시간(+0x188)이 12시간을 넘으면 0x2000(2배)으로 바꾼다 — 효과가 두 배 빨라진다. 24시간을 넘으면 로스트/디지에그(0x2119B2C).
 */
export const DYING_FAST_MINUTES = 720;
export const dyingCueSpeed = (d: Digimon): number => (d.dying && (d.dyingMinutes ?? 0) > DYING_FAST_MINUTES ? 2 : 1);
/**
 * 현재 HP (원본 디지몬 구조체 +0x50, 최대 +0x58 = stats.hp).
 *  - 배틀은 현재 HP로 시작하고 끝난 HP가 그대로 남는다(배틀 overlay19 0x21179DC: 시작 때 가득 채우지 않음).
 *  - 자연 회복: HP가 최대보다 낮으면 10분이 넘을 때마다 최대의 1%(사육 overlay18 0x21186BC).
 *  - 잠에서 깰 때 최대의 1/30(0x2120048).
 *  - 시설 상시 효과(0x2118648 → 0x2117F54, 표 facility-effects.json 명령6): 간격마다 HP·피로 등 가감.
 *  - 훈련 부가 명령1(0x2117E0C): 훈련 한 번에 HP 감소, 최소 1.
 *  - HP가 최대의 1/10 이하면 빈사(0x211B16C), 1/10을 넘고 다른 원인이 없으면 회복(0x211892C).
 */
export const hpOf = (d: Digimon) => Math.max(0, Math.min(d.stats.hp, d.hpNow ?? d.stats.hp));
const EFFECTS = facilityEffects as Record<string, { command: number; args: number[] }[]>;
/** 훈련 한 번의 HP 증감 기본값 (부가 명령1의 레벨·계절·난수 보정 전). */
export const trainingHpCost = (cageNo: number) => (EFFECTS[String(cageNo)] ?? []).filter((c) => c.command === 1).reduce((n, c) => n + c.args[0], 0);
/** 시설 상시 효과 [간격 분, 종류, 값] (종류 1 = HP) */
export const facilityHpEffects = (cageNo: number) => facilityPeriodic(cageNo, 1);
/** 시설 상시 효과 중 한 종류. 종류 번호는 훈련 부가 명령과 같다(1 HP, 2 스트레스) */
export const facilityPeriodic = (cageNo: number, type: number) => (EFFECTS[String(cageNo)] ?? []).filter((c) => c.command === 6 && c.args[1] === type).map((c) => ({ every: c.args[0], amount: c.args[2] }));

/** 시설 상시 효과의 실제 적용량. 간격은 게임 분, 배율은 웹판 돌봄 설정을 따른다. */
export function facilityCareEffects(cageNo: number, level = 0) {
  const factor = CAGE_LEVEL_FACTOR[level] ?? 1;
  return (EFFECTS[String(cageNo)] ?? []).flatMap<{ kind: 'hp' | 'stress' | 'bond'; every: number; amount: number }>(({ command, args }) => {
    if (command !== 6) return [];
    // every는 원본 그대로 사육 틱 단위(화면에는 ×2분으로 보인다). tickOne이 틱 번호로 판정한다
    const [every, type, amount] = args;
    switch (type) {
      // 케이지 레벨 배율은 HP만 (원본 0x2119710: 표 0x209FC14·0x209FC84의 22+종류 칸 — 23 HP ×2·×3, 24 스트레스·25 유대 ×1).
      // 예전 웹판 '스트레스도 ×2·×3'(형규 지정)은 2026-12-25 형규 지정으로 원작처럼 없앰
      case 1: return [{ kind: 'hp', every, amount: amount * factor * REST_HP_BOOST }];
      case 2: return [{ kind: 'stress', every, amount }];
      case 3: return [{ kind: 'bond', every, amount }];
      default: return [];
    }
  });
}
/**
 * 훈련 부가 명령 (overlay18 0x2117BE4~0x2117F30, 표 facility-effects.json). 병·부상·빈사면 적용하지 않는다.
 *  명령0 포만감(원본 단위 1 = 종 용량 G분의 1) · 1 현재 HP(최소 1) · 2 스트레스(+0x1C, 0~100) · 5 부상 위험도(0~100).
 *  +0x1C가 스트레스인 근거: 같은 칸이 케이지 인원 수만큼 늘고(0x211AE94), 변비 때 +3(0x211B95C), 100이 되면 병(help #127·mail #96).
 *  명령 번호+22 칸의 계절 가산(겨울 부상 위험도 +1)과 난수 보정 폭(HP 50, 스트레스 1)을 원본 표(arm9 0x209FCF4·0x209FBA4·0x209FB34)대로.
 *  명령4(배틀 횟수, 링)는 기존 cage.battleUp과 같아 따로 더하지 않는다. 명령3은 쓰는 시설이 없다.
 *  훈련 뒤 배가 비거나 스트레스가 90 이상이면 각각 부상 위험도 +3(0x211D8C8, 0x211D8F4).
 */
const SIDE_WINTER = [0, 0, 0, 0, 0, 1];
const SIDE_VARIANCE = [0, 50, 1, 0, 0, 0];
export function trainingSideDelta(command: number, base: number, season: number, rng: Rng): number {
  let value = base + (season === WINTER ? SIDE_WINTER[command] ?? 0 : 0);
  const width = SIDE_VARIANCE[command] ?? 0;
  if (width) {
    const p = Math.min(99, Math.max(0, Math.floor(rng() * 100)));
    const variation = Math.trunc(((2 * width - 1) * p) / 100) - width;
    if (variation !== 0) value += variation;
  }
  return value;
}
const trainingSideBase = (command: number, base: number, level: number) =>
  base * (CAGE_LEVEL_SIDE_FACTOR[level]?.[command] ?? 1);
const TRAINING_SIDE_LABELS: Partial<Record<number, { label: string; unit?: string }>> = {
  0: { label: '포만감', unit: '칸' },
  1: { label: '현재 HP' },
  2: { label: '스트레스' },
  5: { label: '부상 위험도' },
};

/** 한 번의 시설 훈련에 붙는 변화량. 개체별 상하한·추가 부상 위험도는 적용 전이다. */
export function trainingSidePreview(cageNo: number, season: number, level = 0) {
  return (EFFECTS[String(cageNo)] ?? []).flatMap(({ command, args }) => {
    const label = TRAINING_SIDE_LABELS[command];
    if (!label) return [];
    const base = trainingSideBase(command, args[0], level);
    // 난수 보정은 단조 증가하므로 가장 낮은 백분위와 높은 백분위가 범위의 양끝이다.
    return [{ ...label, min: trainingSideDelta(command, base, season, () => 0), max: trainingSideDelta(command, base, season, () => 0.99) }];
  });
}
function applyTrainingSideEffects(d: Digimon, cageNo: number, season: number, rng: Rng, level = 0): string[] {
  const out: string[] = [];
  if (d.sick || d.injured || d.dying) return out;
  for (const c of EFFECTS[String(cageNo)] ?? []) {
    if (c.command > 5) continue;
    const v = trainingSideDelta(c.command, trainingSideBase(c.command, c.args[0], level), season, rng);
    if (c.command === 0) {
      d.hunger = bellyAdd(d.hunger, getSpecies(d.speciesId).size, v);
      out.push(`포만감 ${v > 0 ? '+' : ''}${v}칸`);
    } else if (c.command === 1) {
      d.hpNow = Math.min(d.stats.hp, Math.max(1, hpOf(d) + v));
      out.push(`현재 HP ${v > 0 ? '+' : ''}${v}`);
    } else if (c.command === 2) {
      addStress(d, v);
      out.push(`스트레스 ${v > 0 ? '+' : ''}${v}`);
    } else if (c.command === 5) {
      d.injuryRisk = Math.max(0, Math.min(100, (d.injuryRisk ?? 0) + v));
    }
  }
  // 원본 훈련 시작(overlay18 0x211D8B8~0x211D914): 배(+0x08)가 0 이하면 +3, 스트레스 90 이상(배우 +0x404, 0x2118738)이면 +3.
  // 예전에는 +0x404를 피로 90 이상으로 읽었다
  if (d.hunger <= 0) d.injuryRisk = Math.min(100, (d.injuryRisk ?? 0) + 3);
  if ((d.stress ?? 0) >= 90) d.injuryRisk = Math.min(100, (d.injuryRisk ?? 0) + 3);
  return out;
}

/**
 * 먹으면 HP가 찬다 (원본 overlay18 0x211BD38~0x211BDCC·0x212559C~): 네 입마다 포만감 1칸과 최대 HP의 1%.
 * 이 게임의 포만감은 0~100이라, 원본 1칸(종 용량 G분의 1)을 채울 때마다 1%로 환산해 더한다.
 */
export function eatHp(d: Digimon, hungerGain: number): Digimon {
  if (d.isEgg || hungerGain <= 0) return d;
  const unit = 100 / Math.max(1, getSpecies(d.speciesId).size);
  const gain = Math.trunc((d.stats.hp / 100) * (hungerGain / unit));
  return gain > 0 ? { ...d, hpNow: Math.min(d.stats.hp, hpOf(d) + gain) } : d;
}

const lowHp = (d: Digimon) => hpOf(d) <= Math.trunc(d.stats.hp / 10);

/** 원본 0x2119B2C: 디지에그 그림 번호 = 디지에그화 횟수(최대 7). 0은 처음 받은 흰 알 e000 */
export const eggSpriteIndex = (eggs: number) => Math.max(0, Math.min(7, Math.floor(eggs || 0)));
/**
 * 계절 (원작 도움말 help #136: 여름은 트레이닝 효과가 높고, 겨울은 부상 확률이 오른다).
 * 트레이닝 부상 (help #140: 배틀이나 트레이닝을 할 때 부상당할 수 있다).
 * 계절 번호만 여기 둔다(봄 0·여름 1·가을 2·겨울 3). 값은 원본: 여름 훈련 가산은 시설 결과표(training.ts), 겨울 부상은 훈련 부가 효과의
 * 겨울 위험도 가산(SIDE_WINTER), 부상 판정은 아래 INJURY (예전 이 자리의 '배수·확률 임시'는 낡은 기록, 2026-12-24 정리).
 */
export const SUMMER = 1;
export const WINTER = 3;
/**
 * 부상 위험도(개체 +0x40, 0~100)를 쌓는 원본 경로: 훈련 시작 때 배 0이면 +3·스트레스 90 이상이면 +3(0x0211D8B8),
 * 프로틴 하나를 다 먹으면 +1(0x0211BC84), 배틀에서 쓰러지면 +10·지면 +10(overlay9_19 0x02111C38·0x02111DE0).
 * 부상은 훈련을 마칠 때만 굴린다: 위험도가 30을 넘으면 그 % 확률(0x0211D5F8). 배틀 자체로는 다치지 않는다.
 */
export const INJURY = { battleKo: 10, battleLoss: 10, protein: 1, rollAbove: 30, bond: -5 } as const;
export function addInjuryRisk(d: Digimon, n: number) {
  d.injuryRisk = Math.max(0, Math.min(100, (d.injuryRisk ?? 0) + n));
}
/**
 * 쓰다듬기 (help #143). 효과는 원본: 쓰다듬는 상태(배우 +0x430=1, overlay18 0x2110100)인 동안 +0x198이 게임 분마다 늘고,
 * 5를 넘으면(6분째) 0으로 돌리며 유대 +1·스트레스 -1 (0x21185C0~0x2118620). 세던 분은 손을 떼도 남는다.
 * 조작은 웹판(형규 지정): 원본은 문지르기지만 웹판은 손 도구로 디지몬을 누르고 있는 동안이 쓰다듬는 상태.
 * 짧게 눌러 그 사이 시간이 흐르지 않았으면 1분으로 친다(웹판).
 */
export const PET = { every: 5 };
/** 쓰다듬는 상태의 1분 (원본 0x21185C0). 효과가 났으면 true */
export function petMinute(d: Digimon): boolean {
  d.petMinutes = (d.petMinutes ?? 0) + 1;
  if (d.petMinutes <= PET.every) return false;
  d.petMinutes = 0;
  addBond(d, 1);
  addStress(d, -1);
  return true;
}
/**
 * 동물원·목장 자동 돌봄 (원본 overlay9_18, 2026-12-06 확인. 동작은 형규가 원작 플레이로 확인: 먹이를 원하면 고기를 놓고 재고가 줄며,
 * 똥은 누었다가 1초쯤 뒤 자동 빗자루로 치워진다).
 *  - 사육장 매 프레임 처리(0x02110B20~0x02110B94)가 동물원(+0xB1C)·목장(+0xB24) 케이지마다 프레임을 세어 41프레임(약 0.68초)마다
 *    0x0211165C를 부른다. 케이지 종류 검사는 이 두 칸에 들어간 케이지인지뿐이다.
 *  - 먹이: 그 순간 바닥 먹이 수가 (디지몬 1마리면 1개, 2마리 이상이면 2개)보다 적으면, 먹이를 원하는 디지몬마다
 *    '먹이 주기'(0x02110E88, 메뉴의 먹이 주기와 같은 함수: 재고가 있으면 케이지 안 아무 자리에 고기 1개·재고 −1)를 부른다.
 *    바닥 먹이 수는 이번 확인을 시작할 때 한 번만 센다.
 *  - 먹이를 원함(0x0211A3C8): 배우 상태가 쉬기·걷기(1·2)이고 배(+0x08) < 종 용량(+0x1C) ÷ 2(나머지 버림).
 *  - 빗자루: 똥이 있으면 하나에 빗자루를 보낸다(0x0210E9AC). 똥이 없으면 신선도(+0x14, 놓을 때 60×24 사육 틱에서 줄어듦,
 *    0x0210EE00, food.ts SPOIL_TICKS)가 240틱(게임 8시간) 미만으로 남은 먹이 하나를 치운다. 한 번에 하나씩이다.
 */
export const AUTO_CARE = { frames: 41, sweepFoodBefore: 240 } as const;
/** 먹이를 원하는지 (원본 0x0211A3C8의 배 조건. 쉬기·걷기 상태인지는 화면이 본다) */
export function wantsFood(d: Digimon): boolean {
  if (d.isEgg || d.dying || isSleeping(d)) return false;
  const size = Math.max(1, getSpecies(d.speciesId).size);
  return Math.round(d.hunger * size / 100 * 1e6) / 1e6 < Math.floor(size / 2);
}
/** 자동 돌봄이 고기를 놓기 시작하는 바닥 먹이 수의 한계: 1마리면 1개, 2마리 이상이면 2개 (원본 0x021116E0) */
export const autoCareFoodLimit = (members: number) => (members <= 1 ? 1 : 2);
export function addStress(d: Digimon, amount: number) {
  d.stress = Math.max(0, Math.min(100, (d.stress ?? 0) + amount));
}

/**
 * 유대 (원본 디지몬 칸 +0x20, 0~100, 더하는 함수 overlay18 0x2119A90). 화면에 나오지 않는다.
 *  - 훈련을 마칠 때 +1 (0x211D5AC), 약·상처약이 들으면 +2 (0x2119A28), 마지막이 아닌 후보로 진화하면 +10 (0x211A9AC)
 *  - 빈사가 되면 -1 (0x211B138·0x211B160·0x211B19C), 스트레스 100으로 병이 나면 -5 (0x21187C0)
 *  - 온천: 2시간마다 +1 (시설 표 명령6 종류3)
 *  - 동거: 같은 케이지에 다른 디지몬이 있는 동안 720분이 넘을 때마다 정산 (0x21183A4~0x211848C, mateBond)
 *  - 쓰다듬기: 쓰다듬는 동안 6분마다 +1·스트레스 -1 (0x21185C0, 상태 0x2110100, petMinute)
 * 쓰임: 수명이 다할 때 원작은 50 이상이면 수명이 한 번 다음 세대 길이로 늘어난다 (0x21164BC·0x21168DC). 웹판 조건은 canExtendByBond
 */
export const BOND = { max: 100, extend: 70, training: 1, cure: 2, evolve: 10, dying: -1, stressSick: -5, matePeriod: 720 };
/**
 * 수명이 다할 때 연장 조건 (웹판, 형규 지정 2026-12-30). 원작은 유대 50만 본다(0x21164BC).
 * 웹판은 유대 70 + 세대별 배틀 수(그 세대 진화 배틀 조건의 대표값: 원작 6·10·18에 WEB_BATTLE_BONUS를 더한 값). 유년기는 유대만.
 * 랭크에 막힌 진화로 수명 중에 바로 늘어나는 경우(0x2116498)는 원작대로 조건 없이 한 번.
 */
export const EXTEND_BATTLES: Partial<Record<Stage, number>> = { 3: 11, 4: 20, 5: 36 };
export const canExtendByBond = (d: Pick<Digimon, 'bond' | 'battles' | 'speciesId'>) =>
  (d.bond ?? 0) >= BOND.extend && d.battles >= (EXTEND_BATTLES[getSpecies(d.speciesId).stage] ?? 0);
export function addBond(d: Digimon, amount: number) {
  d.bond = Math.max(0, Math.min(BOND.max, (d.bond ?? 0) + amount));
}
/** 성격 번호(txt_list #445~452 순서): 솔직·제멋대로·성급함·게으름·열혈·쿨·대담·겁쟁이. 0↔1, 2↔3, 4↔5, 6↔7이 맞지 않는 짝 (표 0x2129B30) */
const PERSONALITY_NO: Record<string, number> = { 솔직: 0, 제멋대로: 1, 성급한: 2, 게으름: 3, 열혈: 4, 쿨: 5, 대담: 6, 겁쟁이: 7 };
/** 적대하는 종족 (0x2119C48, mail #73): 용↔짐승, 물↔새, 벌레풀↔기계, 성↔암흑 */
const RIVAL_FAMILY: Record<string, string> = { 용: '짐승', 짐승: '용', 물: '새', 새: '물', 벌레풀: '기계', 기계: '벌레풀', 성: '암흑', 암흑: '성' };
/** 동거 디지몬 한 마리의 몫: 같은 종 3, 같은 종족 2, 성격이 맞지 않거나 종족이 적대하면 0, 그 밖 1 */
export function mateBond(d: Digimon, other: Digimon): number {
  if (other.speciesId === d.speciesId) return 3;
  const a = getSpecies(d.speciesId), b = getSpecies(other.speciesId);
  if (a.family === b.family) return 2;
  const pa = PERSONALITY_NO[d.personality], pb = PERSONALITY_NO[other.personality];
  if (pa !== undefined && pb !== undefined && (pa ^ 1) === pb) return 0;
  if (RIVAL_FAMILY[a.family] === b.family) return 0;
  return 1;
}
/**
 * 동거 정산 (0x21183C4~0x211848C): 동거 디지몬마다 몫을 누적해 그 누적값을 매번 더한다(원본 그대로의 누적 합).
 * 예) 같은 종 2마리 → 3 + 6 = 9. 원본에는 '맞지 않으면 -1' 분기가 있지만 플래그가 1이라 실제로는 쓰이지 않는다(0x211846C).
 */
export function settleMates(d: Digimon, mates: readonly Digimon[]) {
  let step = 0;
  for (const m of mates) {
    step += mateBond(d, m);
    addBond(d, step);
  }
}
/**
 * 혼자 있는 겁쟁이 · 좁은 케이지의 완전체·궁극체 (overlay18).
 *  - 겁쟁이(성격 7): 같은 케이지에 자신뿐이면 +0x1A8이 매분 +1, 동거 디지몬이 있으면 -1(0 아래로 안 감) (0x21182DC·0x2118490)
 *  - 완전체·궁극체: 정원(케이지 +9, 0x204F260)이 2 이하인 케이지면 +0x1B4가 매분 +1, 아니면 -1 (0x21184C0)
 *  - 행동을 고를 때 180분(60×3)을 넘었으면 0으로 돌리고 불만 반응 18 → 스트레스 +1 (0x211AF30~0x211AFD0, 0x2118FF4).
 *    좁은 케이지 판정이 먼저이고, 하나가 나면 그 판정에서 끝난다.
 */
export const GRUMBLE = { after: 180, crampedCapacity: 2, dirtyAfter: 60, crowdedAfter: 180 };
/** 불만 반응 18 (0x2118FF4): 스트레스가 100 미만이면 +1 */
function grumbleReaction(d: Digimon) {
  if ((d.stress ?? 0) < 100) d.stress = Math.min(100, (d.stress ?? 0) + 1);
}
/**
 * 치운 뒤 (원본: 똥·바닥 먹이가 빗자루 메시지 0x82를 받으면 사라지며 케이지 디지몬에게 0x8D를 보낸다, 0x2124D08·0x210F728).
 * 행동을 고를 때 0x8D를 받았고 그 케이지에 더러운 것(똥 + 상한 먹이)이 없으면 반응 9 → 스트레스 -1 (0x211AD5C~0x211ADF0, 0x2118EB0).
 * key: 케이지 묶음(cageInstance, 자유 활동 구역은 ''), rottenLeft: 그 케이지에 남은 상한 먹이 수
 */
export function cleanRelief(save: SaveData, key: string, rottenLeft: number): { save: SaveData; events: FarmEvent[] } {
  const inside = save.digimon.filter((d) => !d.isEgg && dirtKey(d) === key);
  if (!inside.length || rottenLeft > 0 || inside.some((d) => d.poop > 0)) return { save, events: [] };
  const uids = inside.map((d) => d.uid);
  return {
    save: { ...save, digimon: save.digimon.map((d) => (uids.includes(d.uid) && !d.isEgg ? { ...d, stress: Math.max(0, (d.stress ?? 0) - 1) } : d)) },
    events: [{ type: 'relieved', uids }],
  };
}
/** 더러움을 세는 케이지 묶음: 설치 케이지 ID, 자유 활동 구역은 '' */
export function dirtKey(d: Digimon): string {
  return d.cageInstance === null ? '' : d.cageInstance ?? d.cage;
}
/** 병 전염 (0x2118514~0x2118598): 4시간(240분)이 넘을 때마다 '병든 동거 디지몬 수 × 20'% 확률로 스트레스 100 */
export const CONTAGION = { period: 240, chancePerSick: 20 };

/** 원본 페널티(개체 +0x3D)는 7까지 (0x021187DC·0x0211D6A4·0x02127050) */
export const PENALTY_MAX = 7;
export function addPenalty(d: Digimon, n: number) {
  d.penalties = Math.min(PENALTY_MAX, Math.max(d.penalties ?? 0, (d.penalties ?? 0) + n));
}
function makeSick(d: Digimon, events: FarmEvent[], stress = STRESS.sick, bond = 0, penalty = 1) {
  if (d.sick) return;
  addStress(d, stress);
  if (bond) addBond(d, bond);
  d.sick = true;
  d.sickMinutes = 0;
  addPenalty(d, penalty);
  events.push({ type: 'sick', uid: d.uid, name: getSpecies(d.speciesId).name });
}

/**
 * 디지에그로 되돌린다. 원본 사육 overlay18 0x2119B2C: 완전체·궁극체이거나 배틀 10회 이상이면 디지에그,
 * 아니면 로스트. 수명이든 빈사 방치든 같은 함수를 지나며 디지에그화 횟수(+0x3c)를 1 올린다(최대 100).
 */
function toEgg(d: Digimon, rng: Rng): Digimon {
  // 조그레스 몸 (웹판, docs/jogress.md): 몸과 짝이 각자 원래 알로. 알 내부 능력치는 함께 산 몸에서,
  // 기억·성격·디지에그 횟수(=디지에그화 보너스)·유대는 각자 것. 짝 알은 tickFarm이 새 uid로 넣는다.
  // 짝도 몸처럼 조그레스 전 자기 모습을 기억에 적는다(몸은 jogress()에서 remember(body)). 알이 될 때 적어
  // 이미 조그레스한 기존 저장에도 그대로 적용된다(형규 지정 2026-12-05)
  if (d.jogress) {
    const { partner } = d.jogress;
    const own = toEgg({ ...d, jogress: undefined }, rng);
    const mate = toEgg({ ...partner, memory: remember(partner), jogress: undefined, pendingEgg: undefined, speciesId: d.speciesId, stats: d.stats, resistance: d.resistance, cageInstance: null }, rng);
    return { ...own, jogress: undefined, pendingEgg: mate };
  }
  const eggs = Math.min(100, d.eggs + 1), kind = eggSpriteIndex(eggs);
  return {
    ...d,
    isEgg: true,
    dying: false,
    dyingMinutes: 0,
    trainMinutes: 0,
    trainDone: false,
    eggTaps: 0,
    eggs,
    stageAge: 0,
    // 원본은 횟수를 먼저 올리고 알 종 번호로 공통 이월 함수를 호출한다.
    eggTraining: { kind, stats: evolvedStats(d, kind, eggs, rng), resistance: evolvedResistance(d, kind, eggs, rng) },
    stats: Object.fromEntries(STAT_KEYS.map(k => [k, 0])) as Stats,
    hpNow: undefined,
    hpRegenMinutes: undefined,
    ap: zeroAp(),
    battles: 0,
    wins: 0,
    penalties: 0,
    sick: false,
    injured: false,
    stress: 0,
    hungerStress: 0,
    stressSick: false,
    poop: 0,
    poopTimer: 0,
    hunger: 70,
    cage: '기본 케이지',
    restCycle: undefined,
    resistance: undefined,
    resistTrained: undefined,
    evolvedAtBattles: undefined,
    // 원본 0x2062258: 디지에그가 될 때도 마지막 모습을 그 세대 기억에 적는다. 부상 위험도는 0
    memory: remember(d),
    injuryRisk: 0,
    // 수명 연장·동거/전염 시간은 새 구조체에서 0, 유대는 이어진다(0x2062668)
    lifeExtended: false,
    mateMinutes: 0,
    contagionMinutes: 0,
    lonelyMinutes: 0,
    crampedMinutes: 0,
  };
}

// 자연 전환과 직접 전환 모두 조그레스 짝의 알을 몸 바로 뒤에 새 UID로 넣는다.
function appendWithPartner(next: Digimon[], d: Digimon, nextUid: number, events: FarmEvent[], manual = false): number {
  if (!d.pendingEgg) {
    next.push(d);
    return nextUid;
  }
  const { pendingEgg, ...own } = d;
  next.push(own, { ...pendingEgg, uid: nextUid });
  events.push({ type: 'egg', uid: nextUid, from: d.speciesId, ...(manual ? { reason: 'manual' as const, partner: true } : {}) });
  return nextUid + 1;
}

// 웹판 선택 기능. 표시용 시간은 버림하므로 경계 판정은 사육 틱으로 한다.
export const MANUAL_EGG_PERCENT = 80;
export function manualEggRemaining(d: Digimon): number | null {
  if (d.isEgg || getSpecies(d.speciesId).stage !== 6) return null;
  return Math.max(0, Math.ceil(lifespanOf(d) * MANUAL_EGG_PERCENT / 100) - d.stageAge);
}

export function returnToEgg(save: SaveData, uid: number, rng: Rng = defaultRng): ActionResult & { events: FarmEvent[] } {
  const index = save.digimon.findIndex(d => d.uid === uid);
  const d = save.digimon[index];
  const events: FarmEvent[] = [];
  if (!d || manualEggRemaining(d) !== 0) {
    return { ...fail(save, `궁극체 수명의 ${MANUAL_EGG_PERCENT}%가 지나야 디지에그로 돌아갈 수 있어요.`), events };
  }
  const digimon = save.digimon.slice(0, index);
  events.push({ type: 'egg', uid, from: d.speciesId, reason: 'manual' });
  const nextUid = appendWithPartner(digimon, toEgg(d, rng), save.nextUid, events, true);
  digimon.push(...save.digimon.slice(index + 1));
  return { ok: true, save: { ...save, digimon, nextUid }, events,
    message: d.jogress ? '두 마리가 각각 디지에그로 돌아갔습니다.' : '디지에그로 돌아갔습니다.' };
}

function finishTraining(d: Digimon, season: number, rng: Rng, cageLevels: Record<string, number> | undefined, events: FarmEvent[]) {
  const cage = getCage(d.cage), level = cageLevels?.[cage.id] ?? 0;
  d.trainMinutes = 0;
  d.trainDone = true;
  const changes = applyTraining(d, cage, season, rng, CAGE_LEVEL_FACTOR[level] ?? 1);
  changes.push(...applyTrainingSideEffects(d, cage.no, season, rng, level));
  // 원본 overlay18 0x211D5AC / 0x211D5F8: 유대 +1, 위험도가 30을 넘으면 그 % 확률로 부상.
  addBond(d, BOND.training);
  const name = getSpecies(d.speciesId).name;
  events.push({ type: 'trained', uid: d.uid, name, changes: changes.join(', ') });
  // 0x0211D5F8~0x0211D6AC: rand%100 < 위험도(30 초과일 때) → 부상, 유대 −5, 페널티 +1(7까지)
  const risk = d.injuryRisk ?? 0;
  if (!d.injured && risk > INJURY.rollAbove && Math.floor(rng() * 100) < Math.min(100, risk)) {
    d.injured = true;
    d.sickMinutes = 0;
    addBond(d, INJURY.bond);
    addPenalty(d, 1);
    events.push({ type: 'injured', uid: d.uid, name });
  }
}

/** 육성 화면에서 동작을 모두 재생한 개체의 보상만 같은 프레임에 처리한다. */
export function completeTraining(save: SaveData, uids: ReadonlySet<number>, rng: Rng = defaultRng): { save: SaveData; events: FarmEvent[] } {
  const events: FarmEvent[] = [];
  const season = dateOf(save.clock).season;
  const digimon = save.digimon.map(d => {
    if (!uids.has(d.uid) || !d.cageInstance || !isTraining(d)) return d;
    const trained = { ...d, stats: { ...d.stats }, ap: { ...d.ap } };
    finishTraining(trained, season, rng, save.cageLevels, events);
    return trained;
  });
  if (!events.length) return { save, events };
  const evolved = evaluateEvolutions({ ...save, digimon }, rng);
  return { save: evolved.save, events: [...events, ...evolved.events] };
}

// 같은 분에는 먼저 처리한 개체가 변해도 동거 판정에 분 시작 때의 상태와 순서를 쓴다.
interface CageGroup {
  members: Digimon[];
  sick: number;
  selfish: number;
}

/** tickFarm이 복사한 개체를 게임 시간 1분 진행한다. null이면 로스트 */
function tickOne(d: Digimon, ctx: { rank: number; free: number; rng: Rng; clock: number; sleep?: boolean; tick?: boolean; season?: number; dirty?: boolean; cageLevels?: Record<string, number>; group?: CageGroup; petting?: boolean; caged?: boolean; dirt?: number; over?: number; training: 'clock' | 'animation'; poopReady?: (uid: number) => boolean; poopRoom?: boolean }, events: FarmEvent[]): Digimon | null {
  // 사육 틱(게임 2분, data.ts CARE_TICK_MINUTES): 원본 0x2118058처럼 아래 타이머는 틱이 도는 분에만 오른다.
  // 밤(하루 마감 ~ 아침)은 원본 시계가 멈춰 틱이 없다 — 낮잠 주기만 비운다.
  // 틱이 아닌 분에는 화면 없는 훈련 시간(TRAINING_MINUTES, 웹판 게임 분)만 센다.
  const tick = ctx.tick ?? !ctx.sleep;
  if (!tick) {
    if (d.isEgg) return d;
    if (ctx.sleep) {
      tickRestCycle(d, ctx.rng, true, ctx.clock);
      return d;
    }
    const cage = getCage(d.cage);
    if (!isTrainingCage(cage)) {
      // 훈련 시설 밖이면 다음 훈련을 새로 받을 수 있게 바로 비운다 (틱과 상관없는 상태 정리)
      d.trainDone = false;
      d.trainMinutes = 0;
    } else if (ctx.training === 'clock' && !isSleeping(d) && isTraining(d)) {
      d.trainMinutes = (d.trainMinutes ?? 0) + 1;
      if (d.trainMinutes >= TRAINING_MINUTES) {
        finishTraining(d, ctx.season ?? 0, ctx.rng, ctx.cageLevels, events);
        const sp = getSpecies(d.speciesId), evo = lifespanEvolution(d, findEvolution(d, ctx.rank, ctx.free), ctx.free, ctx.rng);
        if (evo?.kind === 'evolve') {
          events.push({ type: 'evolved', uid: d.uid, from: sp.id, to: evo.to, ...(evo.memory ? { memory: true } : {}), ...megaNews(d, evo.to) });
          return evolveDigimon(d, evo.to, ctx.rng, evo.bonus);
        }
      }
    }
    return d;
  }
  const wasSleeping = isSleeping(d);
  d.stageAge += 1;

  if (d.isEgg) {
    // 나이가 60분에 닿거나 세 번 두드렸으면 부화 (원본 0x211FE44~0x211FE7C)
    if (d.stageAge >= EGG_MINUTES || (d.eggTaps ?? 0) >= EGG_TAPS) {
      // 원본 overlay18 0x211A400: 유년기I 기억이 두 칸이면 1/2씩, 한 칸이면 그 종으로 태어난다
      const first = d.memory?.first[1], second = d.memory?.second[1];
      // 유년기I 기억이 비었으면 무작위 유년기I (원본은 8 + 난수 % 20이라 유년기II 8종도 섞이지만, 웹판은 원작 유년기I 12종만 — 형규 지정 2026-12-04)
      const baby = first && second ? (ctx.rng() < 0.5 ? second : first) : first ?? randomBabyI(ctx.rng);
      events.push({ type: 'hatched', uid: d.uid, from: '디지에그', to: baby });
      // 처음 태어나는 알이면 이번에 굴린 위치로 잠재력을 정한다. 디지에그화로 다시 태어나면 원래 잠재력을 그대로 쓴다
      const rolls: number[] = [];
      const rec: Rng = d.potential ? ctx.rng : () => { const v = ctx.rng(); if (rolls.length < STAT_KEYS.length) rolls.push(v); return v; };
      const stats = evolvedStats(d, baby, d.eggs, rec);
      const potential = d.potential ?? potentialFromRolls(baby, rolls);
      // 옛 저장의 알에 남아 있던 이전 개체의 HP도 부화 시 새 최대 HP로 교체한다.
      d = { ...d, isEgg: false, eggTaps: 0, eggTraining: undefined, speciesId: baby, stageAge: 0, stats, hpNow: stats.hp, hpRegenMinutes: 0, resistance: evolvedResistance(d, baby, d.eggs, ctx.rng), statVersion: 1, potential };
    }
    return d;
  }

  const sp = getSpecies(d.speciesId);
  const cage = getCage(d.cage);
  const sleeping = tickRestCycle(d, ctx.rng, !!ctx.sleep, ctx.clock) || !!ctx.sleep;
  // 현재 HP 자연 회복: HP_REGEN_EVERY분마다 최대의 1%
  const maxHp = d.stats.hp;
  let hp = hpOf(d);
  if (wasSleeping && !sleeping) hp += Math.trunc(maxHp / 30);
  if (hp < maxHp) {
    d.hpRegenMinutes = (d.hpRegenMinutes ?? 0) + 1;
    if (d.hpRegenMinutes >= HP_REGEN_EVERY) {
      d.hpRegenMinutes = 0;
      hp += Math.trunc(maxHp / 100);
    }
  } else d.hpRegenMinutes = 0;
  // 원본 시설 명령6의 HP·스트레스·유대 간격과 현재 케이지 레벨 효과를 안내창과 공유한다.
  for (const e of facilityCareEffects(cage.no, ctx.cageLevels?.[cage.id])) {
    if (careTickIndex(ctx.clock) % e.every !== 0) continue; // 원본: 틱 every번마다 (간격은 틱 단위)
    if (e.kind === 'hp') hp += e.amount;
    else if (e.kind === 'stress') addStress(d, e.amount);
    else addBond(d, e.amount);
  }
  // 동거 (0x21182CC~0x211848C): 같은 케이지에 다른 디지몬이 있으면 +0x1AC가 매분 늘고 720을 넘으면 0으로 돌리며 정산, 혼자면 줄어든다
  const together = ctx.group && ctx.group.members.length > 1 ? ctx.group : undefined;
  if (together) {
    d.mateMinutes = (d.mateMinutes ?? 0) + 1;
    if (d.mateMinutes > BOND.matePeriod) {
      d.mateMinutes = 0;
      // 정산하는 분에만 자기 자신을 뺀 목록이 필요하다.
      settleMates(d, together.members.filter(other => other.uid !== d.uid));
    }
  } else d.mateMinutes = Math.max(0, (d.mateMinutes ?? 0) - 1);
  // 병 전염 (0x2118514~0x21185BC): 병든 동거 디지몬이 있고 자신은 병이 아니면 +0x1B0이 늘고, 240을 넘으면 판정. 아무도 병이 아니면 줄어든다
  const sickMates = ctx.group ? ctx.group.sick - (d.sick ? 1 : 0) : 0;
  if (sickMates > 0) {
    if (!d.sick) {
      d.contagionMinutes = (d.contagionMinutes ?? 0) + 1;
      if (d.contagionMinutes > CONTAGION.period) {
        d.contagionMinutes = 0;
        if (Math.floor(ctx.rng() * 100) < sickMates * CONTAGION.chancePerSick) d.stress = 100;
      }
    }
  } else d.contagionMinutes = Math.max(0, (d.contagionMinutes ?? 0) - 1);
  // 혼자인 겁쟁이 · 좁은 케이지의 완전체·궁극체 (0x21182DC·0x2118490·0x21184C0, 판정 0x211AF30~0x211AFD0)
  if (d.personality === '겁쟁이') d.lonelyMinutes = ctx.caged && !together ? (d.lonelyMinutes ?? 0) + 1 : Math.max(0, (d.lonelyMinutes ?? 0) - 1);
  if (sp.stage >= 5) d.crampedMinutes = ctx.caged && getCage(d.cage).capacity <= GRUMBLE.crampedCapacity && !getCage(d.cage).jogress ? (d.crampedMinutes ?? 0) + 1 : Math.max(0, (d.crampedMinutes ?? 0) - 1);
  // 더러움 (+0x1A0, 0x2118254): 케이지에 똥·상한 먹이가 있는 동안(그것들이 1초마다 0x8C를 보내 +0x408이 켜짐) 매분 +1, 없으면 -1
  const dirt = ctx.dirt ?? 0, over = ctx.over ?? 0;
  d.dirtMinutes = dirt > 0 ? (d.dirtMinutes ?? 0) + 1 : Math.max(0, (d.dirtMinutes ?? 0) - 1);
  // 정원 초과 (+0x1A4, 0x2118290): 케이지 인원이 정원을 넘은(+0x410 = 인원 - 정원, 0x211A1C0) 동안 매분 +1, 아니면 -1
  d.crowdMinutes = over > 0 ? (d.crowdMinutes ?? 0) + 1 : Math.max(0, (d.crowdMinutes ?? 0) - 1);
  // 행동을 고를 때(깨어 있을 때) 하나만 판정한다: 더러움 → 정원 초과 → 좁은 케이지 → 혼자인 겁쟁이 (0x211ADF4~0x211AFD0)
  if (!sleeping) {
    if (dirt > 0 && d.dirtMinutes > GRUMBLE.dirtyAfter) {
      // 60분이 넘으면 '똥 + 상한 먹이 수 - 1'을 더하고 불만 반응(+1) → 합계 더러운 것의 수 (0x211AE00~0x211AEBC)
      d.dirtMinutes = 0;
      addStress(d, dirt - 1);
      grumbleReaction(d);
      events.push({ type: 'grumble', uid: d.uid, name: sp.name, reason: 'dirty' });
    } else if (over > 0 && d.crowdMinutes > GRUMBLE.crowdedAfter) {
      // 180분이 넘으면 '정원 초과 수 - 1'을 더하고 불만 반응(+1) → 합계 초과 수 (0x211AEC4~0x211AF2C)
      d.crowdMinutes = 0;
      addStress(d, over - 1);
      grumbleReaction(d);
      events.push({ type: 'grumble', uid: d.uid, name: sp.name, reason: 'crowded' });
    } else if (sp.stage >= 5 && ctx.caged && getCage(d.cage).capacity <= GRUMBLE.crampedCapacity && !getCage(d.cage).jogress && (d.crampedMinutes ?? 0) > GRUMBLE.after) {
      d.crampedMinutes = 0;
      grumbleReaction(d);
      events.push({ type: 'grumble', uid: d.uid, name: sp.name, reason: 'cramped' });
    } else if (d.personality === '겁쟁이' && ctx.caged && !together && (d.lonelyMinutes ?? 0) > GRUMBLE.after) {
      d.lonelyMinutes = 0;
      grumbleReaction(d);
      events.push({ type: 'grumble', uid: d.uid, name: sp.name, reason: 'lonely' });
    }
  }
  // 쓰다듬는 중이면 6분마다 유대 +1·스트레스 -1 (0x21185C0)
  if (ctx.petting && petMinute(d)) events.push({ type: 'petted', uid: d.uid, name: sp.name });
  d.hpNow = Math.min(maxHp, Math.max(0, hp));
  // 피로(웹판 임시 값)는 원작에 없어 없앴다 (형규 지정 2026-12-24)
  // 배설 타이머는 낮잠 중에도 센다(원본 0x02118228, 배고픔과 같은 함수). 밤은 원본도 시계가 멈춰 세지 않는다
  if (!ctx.sleep) d.poopTimer += 1;
  // 배고픔은 낮잠 중에도 센다(원본 0x02118058은 먹는 중(배우 상태 5)만 건너뛰고 잠(상태 4)은 건너뛰지 않음). 밤은 원본도 시계가 멈춰 세지 않는다
  if (!ctx.sleep) hungerTick(d, ctx.clock);
  // 깨어 있을 때 타이머가 세대별 간격보다 크면 똥(원본 쉬는 상태 판정). 잠에서 깨면 밀린 만큼 바로 눈다.
  // 화면이 자리를 판정하면(poopReady) 쉬는 중·안쪽 칸일 때만 — 아니면 타이머를 둔 채 기다린다
  if (!sleeping && poopDue(d) && (ctx.poopReady?.(d.uid) ?? true)) poopOnce(d, events, ctx.poopRoom ?? d.poop < POOP_MAX);
  // 배고픔 스트레스는 없다(원본 배고픔 함수 0x02118058은 스트레스를 건드리지 않음. 예전 웹판 '20 아래부터 1당 +1.5'는 2026-12-08 형규 지정으로 없앰)
  d.hungerStress = 0;
  // 원본 0x0211874C~0x021187E4: 병이 아니고 스트레스 100이면 병(유대 −5, 페널티 +2, 7까지). 한 번만이 아니라 병이 아닐 때마다 다시 본다
  // (약으로 고치면 스트레스도 0이 되어 바로 다시 걸리지는 않는다, 0x02119A68)
  if ((d.stress ?? 0) >= 100 && !d.sick) makeSick(d, events, 0, BOND.stressSick, 2);
  d.stressSick = false;
  // 굶주림 시간은 잠든 동안 멈추기만 하고 지우지 않는다 (밤을 넘겨도 이어진다)
  d.starvingMinutes = d.hunger <= 0 ? d.starvingMinutes + (sleeping ? 0 : 1) : 0;
  // 배설물이나 상한 먹이가 있는 케이지에 오래 두면 병(help #139·#141)은 원본에서 위의 더러움 스트레스가 100에 닿아 나는 병이다.
  // 예전 웹판 임시 규칙(똥 3개 이상·상한 먹이 180분이면 바로 병)은 없앴다. dirtyMinutes 칸은 옛 저장 호환으로만 남는다.
  if (d.starvingMinutes === 240 && !sleeping) {
    makeSick(d, events);
  }
  if (d.sick || d.injured) {
    d.sickMinutes += 1;
    if (cage.rest && d.injured && d.sickMinutes >= 120) {
      d.injured = false;
      d.sickMinutes = d.sick ? d.sickMinutes : 0;
    }
    if (!d.dying && d.sickMinutes >= DYING_AFTER_MINUTES) {
      d.dying = true;
      d.dyingMinutes = 0;
      addBond(d, BOND.dying);
      events.push({ type: 'dying', uid: d.uid, name: sp.name, cause: d.sick ? 'sick' : 'injured' });
    }
  }
  if (!d.dying && d.hunger <= 0 && d.starvingMinutes >= DYING_AFTER_MINUTES) {
    d.dying = true;
    d.dyingMinutes = 0;
    addBond(d, BOND.dying);
    events.push({ type: 'dying', uid: d.uid, name: sp.name, cause: 'hunger' });
  }
  if (!d.dying && lowHp(d)) {
    d.dying = true;
    d.dyingMinutes = 0;
    addBond(d, BOND.dying);
    events.push({ type: 'dying', uid: d.uid, name: sp.name, cause: 'hp' });
  }
  if (d.dying) {
    if (!d.sick && !d.injured && d.hunger > 0 && !lowHp(d)) {
      // 원인을 모두 고치면 빈사에서 벗어난다 (원작 메일 #97~99: 약·상처약·먹이로 치료)
      d.dying = false;
      d.dyingMinutes = 0;
      events.push({ type: 'revived', uid: d.uid, name: sp.name });
    } else {
      d.dyingMinutes = (d.dyingMinutes ?? 0) + 1;
      // 빈사를 방치하면 로스트 (help #142). 일정 조건을 채웠다면 디지에그 → 수명 때와 같은 조건.
      // 마지막 한 마리도 따로 보지 않는다 (원작: 0x2119B2C·0x211F680에 남은 수 확인 없음 — 2026-12-25 형규 지정으로 웹판 '디지에그로 남김' 없앰)
      if (d.dyingMinutes > DYING_LOST_MINUTES) { // 원본 0x211F2DC: 24시간을 '넘으면'
        if (endOfLife(d) === 'egg') {
          events.push({ type: 'egg', uid: d.uid, from: sp.id, reason: 'sick' });
          return toEgg({ ...d, dying: false, dyingMinutes: 0 }, ctx.rng);
        }
        events.push({ type: 'lost', uid: d.uid, name: sp.name, reason: '빈사 방치' });
        return null;
      }
    }
  }

  if (isTrainingCage(cage)) {
    // 브라우저에서는 게임 시계가 보상을 선지급하지 않고 동작 완료까지 기다린다. (훈련 시간은 웹판 게임 분 — 틱이 아닌 분에도 센다, 위)
    if (ctx.training === 'clock' && !sleeping && isTraining(d)) {
      d.trainMinutes = (d.trainMinutes ?? 0) + 1;
      if (d.trainMinutes >= TRAINING_MINUTES) finishTraining(d, ctx.season ?? 0, ctx.rng, ctx.cageLevels, events);
    }
  } else {
    d.trainDone = false;
    d.trainMinutes = 0;
  }

  // 스트레스가 저절로 줄지는 않는다: 원본은 시설 효과(위)·쓰다듬기·청소로만 줄인다
  // (overlay18 0x02118698·0x0211A560. 예전 웹판 '1시간마다 −1'은 2026-12-08 형규 지정으로 없앰)
  // 훈련/발병/나이 등 이번 분에 바뀐 조건을 곧바로 평가한다. 한 시간 경계까지 기다리지 않는다.
  const evo = lifespanEvolution(d, findEvolution(d, ctx.rank, ctx.free), ctx.free, ctx.rng);
  if (evo?.kind === 'evolve') {
    events.push({ type: 'evolved', uid: d.uid, from: sp.id, to: evo.to, ...(evo.memory ? { memory: true } : {}), ...megaNews(d, evo.to) });
    return evolveDigimon(d, evo.to, ctx.rng, evo.bonus);
  }
  const ended = d.stageAge >= lifespanOf(d);
  // 조건을 채웠지만 랭크 때문에 못 하는 진화 (overlay18 0x2116498~0x2116524): 수명 중이면 바로 한 번 연장
  if (!ended && evo?.kind === 'blocked' && evo.reason === 'rank' && !d.lifeExtended && sp.stage < 6) {
    d.lifeExtended = true;
    events.push({ type: 'extended', uid: d.uid, name: sp.name, reason: 'rank' });
  }
  if (ended) {
    // 수명이 다함 (0x211AFD4~0x211B094): 진화할 곳이 없으면 바로 디지에그화 또는 로스트. 예전 웹판의 하루 유예는 없앴다.
    if (evo?.kind === 'blocked') events.push({ type: 'blocked', uid: d.uid, name: sp.name, reason: evo.reason });
    // 연장: 아직 연장하지 않았고 유대 70·세대별 배틀 수 이상(웹판, canExtendByBond), 그리고 조건을 하나도 못 채웠거나 랭크에 막힌 경우(용량에 막히면 연장 없음, 0x2116528)
    if (sp.stage < 6 && !d.lifeExtended && canExtendByBond(d) && (!evo || evo.reason === 'rank')) {
      d.lifeExtended = true;
      events.push({ type: 'extended', uid: d.uid, name: sp.name, reason: 'bond' });
      return d;
    }
    // 원본 수명 끝(0x211B058~0x211B090): 진화 판정 0x2115D80(인자 1)이 3('랭크에 막혔고 이미 연장함', 0x211651C)을 돌려주면
    // 디지에그화·로스트 함수 0x2119B2C를 인자 1로 불러 세대·배틀 수와 상관없이 디지에그로 돌린다(2026-12-25 확인).
    if (endOfLife(d) === 'egg' || rankBlockedEgg(d, evo)) {
      events.push({ type: 'egg', uid: d.uid, from: sp.id });
      return toEgg(d, ctx.rng);
    }
    events.push({ type: 'lost', uid: d.uid, name: sp.name, reason: '수명' });
    return null;
  }
  return d;
}
/** 수명 끝에 랭크 때문에 진화를 못 했고 이미 한 번 연장했으면 디지에그 (원본 판정 3 → 0x2119B2C 인자 1) */
export const rankBlockedEgg = (d: Pick<Digimon, 'lifeExtended'>, evo: EvoResult | (NonNullable<EvoResult> & { memory?: boolean }) | null) =>
  !!d.lifeExtended && evo?.kind === 'blocked' && evo.reason === 'rank';

/** 사육장 전체의 게임 시간 1분 */
/** dirtyCages: 상한 먹이 한 개마다 그것이 놓인 설치 시설 ID(자유 활동 구역은 ''). 같은 ID가 여러 번 나오면 그 수만큼 센다 (바닥 먹이는 화면이 관리한다) */
/** petting: 이번 분에 손 도구로 누르고 있는 디지몬 uid (쓰다듬는 상태) */
/**
 * poopReady: 똥 시간이 된 디지몬이 지금 그 자리에서 눌 수 있는지(웹판 화면이 쉬는 중·바닥 깊이 2 이상을 본다).
 * 없으면 예전처럼 바로 눈다(테스트·advance).
 */
export function tickFarm(save: SaveData, rng: Rng = defaultRng, sleep = false, dirtyCages: readonly string[] = [], petting: ReadonlySet<number> = new Set(), training: 'clock' | 'animation' = 'clock', poopReady?: (uid: number) => boolean, autoCare: AutoCareCtx = {}): { save: SaveData; events: FarmEvent[] } {
  const events: FarmEvent[] = [];
  const rank = tamerRank(save);
  const season = dateOf(save.clock).season;
  let free = capacityOf(save) - usedCapacity(save);
  // 같은 종류의 케이지 두 개를 혼동하지 않는다. 다수의 제멋대로도 하루 가산10으로 제한한다.
  const group = (d: Digimon) => d.cageInstance === null ? null : d.cageInstance ?? d.cage;
  const socialDay = Math.floor((save.clock + 1) / MIN_PER_DAY);
  const tick = !sleep && isCareTick(save.clock + 1);
  // 사육 틱에는 tickOne에서 이미 진화를 검사한다. 중간에 공간이 생기거나
  // 수명 연장·부화 등 상태가 바뀐 분, 사육 틱이 아닌 분은 기존처럼 다시 검사한다.
  let recheck = !tick;
  const next: Digimon[] = [];
  let nextUid = save.nextUid;
  const seen = new Set(save.seen);
  // 케이지별 인원(정원 초과, 0x211A1C0)과 더러운 것(똥 + 상한 먹이, 0x211AE20~0x211AE88)
  const groups = new Map<string, CageGroup>();
  const spoiled = new Map<string, number>();
  for (const id of dirtyCages) spoiled.set(id, (spoiled.get(id) ?? 0) + 1);
  const poops = new Map<string, number>();
  for (const d of save.digimon) {
    const k = group(d);
    if (!d.isEgg && k !== null) {
      let occupants = groups.get(k);
      if (!occupants) {
        occupants = { members: [], sick: 0, selfish: 0 };
        groups.set(k, occupants);
      }
      occupants.members.push(d);
      if (d.sick) occupants.sick++;
      if (d.personality === '제멋대로') occupants.selfish++;
    }
    poops.set(dirtKey(d), (poops.get(dirtKey(d)) ?? 0) + (d.poop ?? 0));
  }
  save.digimon.forEach((d, i) => {
    const before = d.isEgg ? EGG_CAP : getSpecies(d.speciesId).cap;
    const key = group(d), old = d.socialStress;
    const social = old?.day === socialDay ? {...old} : {day:socialDay,added:0};
    const occupants = key === null || d.isEgg ? undefined : groups.get(key);
    const sharing = occupants && occupants.selfish > (d.personality === '제멋대로' ? 1 : 0);
    const extra = sharing ? Math.max(0,Math.min(10 - social.added,10 / MIN_PER_DAY)) : 0;
    social.added = Math.min(10,social.added + extra);
    const candidate = { ...d, stats: { ...d.stats }, ap: { ...d.ap }, socialStress: social };
    if(extra>0)addStress(candidate,extra);
    const inCage = occupants?.members.length ?? 0;
    const over = key && !d.isEgg ? Math.max(0, inCage - getCage(d.cage).capacity) : 0;
    const dk = dirtKey(d);
    const dirt = (poops.get(dk) ?? 0) + (spoiled.get(dk) ?? 0);
    const dirty = !!d.cageInstance && spoiled.has(d.cageInstance);
    const r = tickOne(candidate, { rank, free, rng, sleep, tick, season, clock: save.clock + 1, dirty, cageLevels: save.cageLevels, group: occupants, petting: petting.has(d.uid), caged: key !== null, dirt, over, training, poopReady, poopRoom: poopRoom(candidate, poops.get(dk) ?? 0) }, events);
    if (r !== candidate || d.isEgg || d.lifeExtended !== r.lifeExtended || r.pendingEgg) recheck = true;
    // 같은 분에 같은 시설 디지몬이 차례로 눠도 상한을 넘지 않게 합계를 바로 고친다
    if (r && !r.isEgg && (r.poop ?? 0) !== (d.poop ?? 0)) poops.set(dk, (poops.get(dk) ?? 0) + (r.poop ?? 0) - (d.poop ?? 0));
    if (!r) {
      free += before;
      return;
    }
    free -= (r.isEgg ? EGG_CAP : getSpecies(r.speciesId).cap) - before;
    seen.add(r.speciesId);
    nextUid = appendWithPartner(next, r, nextUid, events);
  });
  let current = { ...learnRoutes(save, events), clock: save.clock + 1, digimon: next, seen: [...seen], nextUid };
  if (!autoCare.screen && !sleep) current = autoCareFallback(current, autoCare.reservedMeat ?? 0);
  if (!recheck && current.digimon === next) return { save: current, events };
  // 같은 틱에서 로스트/디지에그화/작은 종으로 진화해 비워진 용량도 반영한다. 이미 변한 개체는 제외한다.
  const changedIds = new Set(events.flatMap(e => e.type === 'evolved' || e.type === 'hatched' || e.type === 'egg' ? [e.uid] : []));
  const pending = new Set(next.filter(d => !changedIds.has(d.uid)).map(d => d.uid));
  const ready = evaluateEvolutions(current, rng, pending);
  return { save: ready.save, events: [...events, ...ready.events] };
}

/** 동물원·목장 자동 돌봄을 누가 하는지. screen: 육성 화면이 돌며 원본처럼 0.7초마다 고기·빗자루를 직접 처리한다.
 *  reservedMeat: 바닥에 놓여 예약된 고기 수(화면이 멈춘 동안 엔진이 그만큼은 쓰지 않는다) */
export interface AutoCareCtx { screen?: boolean; reservedMeat?: number }
/**
 * 화면이 멈춘 동안(사냥·배틀·다음 날로 넘기기·오프라인)의 동물원·목장 자동 돌봄 (웹판).
 * 원본은 0.7초마다 확인하므로 1분 단위에서는 그 결과만 바로 낸다: 똥은 바로 치워지고,
 * 먹이를 원하는 디지몬은 고기 재고(바닥 예약분 제외) 1개를 바로 먹는다(바닥 고기 하나를 다 먹은 것과 같은 feed).
 */
export function autoCareFallback(save: SaveData, reservedMeat = 0): SaveData {
  let cur = save;
  for (const d of save.digimon) {
    if (d.isEgg || d.cageInstance === null || !getCage(d.cage).autoCare) continue;
    if (d.poop) cur = update(cur, d.uid, (x) => ({ ...x, poop: 0, dirtyMinutes: 0 }));
    const now = find(cur, d.uid)!;
    if (wantsFood(now) && cur.meat - reservedMeat > 0) {
      const r = feed(cur, d.uid);
      if (r.ok) cur = r.save;
    }
  }
  return cur;
}

export function advance(save: SaveData, minutes: number, rng: Rng = defaultRng) {
  const events: FarmEvent[] = [];
  let cur = save;
  for (let i = 0; i < minutes; i++) {
    const r = tickFarm(cur, rng);
    cur = r.save;
    events.push(...r.events);
  }
  return { save: cur, events };
}

/** 하루 마감(22:00) 이후 또는 아침 7시 이전은 하루 마감/수면 구간이다. */
export function isNight(save: SaveData): boolean {
  const h = dateOf(save.clock).hour;
  return ((save.clock % MIN_PER_DAY) + MIN_PER_DAY) % MIN_PER_DAY >= DAY_END_MINUTE || h < DAY_START_HOUR;
}

/** 달력 예고와 실제 수면 종료가 같은 날짜를 사용한다. 새벽이면 그날 아침이다. */
export function nextMorningClock(save: SaveData): number {
  const d = dateOf(save.clock);
  const startOfDay = save.clock - d.hour * 60 - d.minute;
  return (d.hour < DAY_START_HOUR ? startOfDay : startOfDay + MIN_PER_DAY) + DAY_START_HOUR * 60;
}

/** 오프라인 진행(테스트·화면 없는 시뮬레이션용). 웹판 화면은 창을 닫아 둔 동안 시간을 멈추므로(형규 지정 2026-11-19) 쓰지 않는다. 하루 마감에서 멈춘다. */
export function advanceOffline(save: SaveData, minutes: number, rng: Rng = defaultRng) {
  const limit = Number.isFinite(minutes) ? Math.min(OFFLINE_CAP_MINUTES, Math.max(0, Math.floor(minutes))) : 0;
  const events: FarmEvent[] = [];
  let cur = save;
  for (let i = 0; i < limit && !isNight(cur); i++) {
    const r = tickFarm(cur, rng);
    cur = r.save;
    events.push(...r.events);
  }
  return { save: cur, events, elapsedMinutes: cur.clock - save.clock };
}

/**
 * 밤(22:00~다음 날 7:00, 9시간)에도 나이는 오른다: 원작에서 깜몬이 3일차 7:30쯤 시간 진화로 코로몬이 된다(형규 원작 플레이 확인 2026-12-29).
 * 유년기 수명 1440틱 × 2분 = 48시간이라, 밤 9시간이 나이에 들어가야 1일차 7:30 부화 → 3일차 7:30 진화가 맞는다(밤을 빼면 4일차 10시).
 * 원본에서 밤 시간을 나이에 더하는 코드 위치는 아직 못 찾았다. 배고픔·똥·병 같은 다른 타이머는 지금처럼 밤에 멈춘다.
 */
export const NIGHT_AGE_TICKS = ((24 - DAY_END_MINUTE / 60 + DAY_START_HOUR) * 60) / CARE_TICK_MINUTES;
/** 하루 마감: 다음 날 아침 7시까지 잠잔다. 밤에는 사육 틱이 없어 배고픔·똥·병 시간은 멈추고, 나이만 밤 9시간만큼 오른다(NIGHT_AGE_TICKS) */
/** crowded는 예전 하루 단위 정원 초과용(지금은 tickFarm에서 1시간마다 처리, 인자는 호환용으로만 남김) */
export function endDay(save: SaveData, rng: Rng = defaultRng, crowded: number[] = []) {
  const morning = nextMorningClock(save);
  const events: FarmEvent[] = [];
  let cur = save;
  while (cur.clock < morning) {
    const r = tickFarm(cur, rng, true);
    cur = r.save;
    events.push(...r.events);
  }
  // 하루가 지날 때 스트레스: 정원 초과 +20. 알약(프로틴)은 하루가 지나도 남는다(원본: 지우는 곳은 배틀뿐 — leaveFarmProtein 참고)
  cur = {
    ...cur,
    digimon: cur.digimon.map((x) => {
      const d = { ...x };
      if (d.isEgg) return d;
      d.stageAge += NIGHT_AGE_TICKS;
      // 다음 날 아침에는 HP가 가득 찬다 (형규 지정. 원본 기상 처리 0x2120048은 1/30이지만 이 게임은 하루 마감 뒤 완전 회복)
      d.hpNow = d.stats.hp;
      return d;
    }),
  };
  return { save: cur, events };
}

// ---------- 행동 ----------
export interface ActionResult {
  ok: boolean;
  message: string;
  save: SaveData;
}
const fail = (save: SaveData, message: string): ActionResult => ({ ok: false, message, save });
const update = (save: SaveData, uid: number, fn: (d: Digimon) => Digimon): SaveData => ({
  ...save,
  digimon: save.digimon.map((d) => (d.uid === uid ? fn(d) : d)),
});
const find = (save: SaveData, uid: number) => save.digimon.find((d) => d.uid === uid);

/**
 * 디지몬 이름 붙이기 (형규 지정 2026-12-25). 최대 8글자: 원작 이름 입력 자판(arm9 0x0205B0E8)이 글자 칸 9개(+0x3A90, u16 × 9 =
 * 8글자 + 끝 표시)를 비우고 시작하며, 원작 자동 이름도 '브레이크드라야'처럼 7글자까지 나온다(형규 기억). 0.51.0의 5글자는
 * 입력 창 그림 폭으로 잘못 짐작한 값. 빈 이름이면 종 이름으로 돌아간다.
 */
export const DIGIMON_NAME_MAX = 8;
export function cleanDigimonName(name: string): string {
  return [...String(name ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim()].slice(0, DIGIMON_NAME_MAX).join('');
}
/**
 * 테이머 이름 (형규 지정 2027-01-02). 원작은 새 게임을 시작할 때 이름을 묻는다(mail_text 92). 글자 수는 디지몬 이름과 같은 원작 입력 자판의 8글자.
 * 웹판 규칙: 처음 정할 때 변경권 1장을 주고, 다시 바꿀 때 한 장을 쓴다. 같은 이름으로는 쓰지 않는다.
 */
export const TAMER_NAME_MAX = DIGIMON_NAME_MAX;
export const TAMER_RENAME_TICKETS = 1;
export function setTamerName(save: SaveData, name: string): ActionResult {
  const clean = String(name ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim();
  if (!clean) return fail(save, '테이머 이름을 적어 주세요.');
  if ([...clean].length > TAMER_NAME_MAX) return fail(save, `테이머 이름은 ${TAMER_NAME_MAX}글자까지 정할 수 있어요.`);
  if (!save.tamerName) return { ok: true, message: `테이머 이름을 「${clean}」(으)로 정했습니다.`, save: { ...save, tamerName: clean, tamerRenames: TAMER_RENAME_TICKETS } };
  if (clean === save.tamerName) return fail(save, '지금 이름과 같습니다.');
  const left = save.tamerRenames ?? 0;
  if (left <= 0) return fail(save, '이름 변경권을 이미 썼습니다.');
  return { ok: true, message: `테이머 이름을 「${clean}」(으)로 바꿨습니다.`, save: { ...save, tamerName: clean, tamerRenames: left - 1 } };
}
/** 팀 이름 최대 글자 수 (웹판 임시: 원작 팀 이름 칸 길이는 미확인, NPC 팀 이름은 6글자 안팎) */
export const TEAM_NAME_MAX = 8;
/** 내 팀 이름 바꾸기. 빈 이름이면 기본('우리')으로 되돌린다. 끝의 '팀'은 중계가 붙이므로 뗀다 */
export function renameTeam(save: SaveData, name: string): ActionResult {
  const raw = String(name ?? '').trim().replace(/\s*팀$/, '');
  if ([...raw].length > TEAM_NAME_MAX) return fail(save, `팀 이름은 ${TEAM_NAME_MAX}글자까지 정할 수 있어요.`);
  const team = [...raw.replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ')].slice(0, TEAM_NAME_MAX).join('');
  const { teamName: _old, ...rest } = save;
  return team ? { ok: true, message: `팀 이름을 「${team}팀」으로 정했습니다.`, save: { ...rest, teamName: team } } : { ok: true, message: '팀 이름을 기본으로 되돌렸습니다.', save: rest };
}
export function renameDigimon(save: SaveData, uid: number, name: string): ActionResult {
  const d = save.digimon.find((x) => x.uid === uid);
  if (!d) return fail(save, '디지몬을 찾을 수 없습니다.');
  if (d.isEgg) return fail(save, '디지에그에는 이름을 붙일 수 없어요. 부화한 뒤에 붙여 주세요.');
  if ([...String(name ?? '').trim()].length > DIGIMON_NAME_MAX) return fail(save, `이름은 ${DIGIMON_NAME_MAX}글자까지 붙일 수 있어요.`);
  const nick = cleanDigimonName(name);
  const species = getSpecies(d.speciesId).name;
  const next = update(save, uid, (x) => {
    const { nick: _old, ...rest } = x;
    return nick && nick !== species ? { ...rest, nick } : rest;
  });
  return { ok: true, message: nick && nick !== species ? `이름을 「${nick}」(으)로 바꿨습니다.` : `이름을 ${species}(으)로 되돌렸습니다.`, save: next };
}

export function feed(save: SaveData, uid: number): ActionResult {
  const d = find(save, uid);
  if (!d || d.isEgg || isSleeping(d)) return fail(save, '먹이를 줄 수 없어요.');
  if (save.meat <= 0) return fail(save, '고기가 없어요. 상점에서 사세요.');
  if (d.hunger >= 100) return fail(save, '포만감이 가득해서 안 먹어요.');
  // 끌어서 바로 주기(웹판 기능)도 바닥 고기 하나를 다 먹은 것과 같게: 원본 고기 16 = 배 4칸(포만감 400/종 용량)·HP 4%
  const gain = 400 / Math.max(1, getSpecies(d.speciesId).size);
  return { ok: true, message: '고기를 먹었다.', save: { ...update(save, uid, (x) => ateMeal(eatHp({ ...x, hunger: bellyAdd(x.hunger, getSpecies(x.speciesId).size, 4) }, gain))), meat: save.meat - 1 } };
}

/** 썩은 고기 두 개를 먹으면 병에 걸린다 (페널티 진화용) */
export function feedRotten(save: SaveData, uid: number): ActionResult {
  const d = find(save, uid);
  if (!d || d.isEgg || isSleeping(d)) return fail(save, '먹이를 줄 수 없어요.');
  if (save.rotten <= 0) return fail(save, '썩은 고기가 없어요.');
  if (d.sick) return fail(save, '이미 병에 걸려 있어요.');
  const events: FarmEvent[] = [];
  const s = update(save, uid, (x) => {
    const y = ateMeal(eatHp({ ...x, hunger: Math.min(100, x.hunger + 15), rottenEaten: x.rottenEaten + 1 }, Math.min(100, x.hunger + 15) - x.hunger));
    addStress(y, STRESS.rotten);
    if (y.rottenEaten >= 2) {
      y.rottenEaten = 0;
      makeSick(y, events, 0); // 상한 먹이 스트레스에 병 스트레스를 겹치지 않는다
    }
    return y;
  });
  return { ok: true, message: events.length ? '썩은 고기를 먹고 병에 걸렸다! (페널티 +1)' : '썩은 고기를 먹었다…', save: { ...s, rotten: save.rotten - 1 } };
}

/**
 * 자는 디지몬을 두드렸을 때 깰 확률(%) — 원본 overlay18 사육 디지몬 상태 4(수면)의 판정 0x211B714:
 * 두드림 메시지 0x7E가 오면 난수(0~102, 0x2042668) % 100이 성격별 값보다 작으면 상태 10(깸)으로 간다 (0x211B76C~0x211B808).
 * 성격 번호 0 솔직 40 · 1 제멋대로 10 · 2 성급한 80 · 3 게으름 10 · 4 열혈 40 · 5 쿨 40 · 6 대담 80 · 7 겁쟁이 80.
 * (원작 글 mail #70 '게으름은 잘 깨지 않는다'와 맞는다. 2026-12-24 확인, 예전 웹판 '게으름만 20%·나머지 항상'은 없앰)
 */
export const WAKE_CHANCE: Record<Personality, number> = { 솔직: 40, 제멋대로: 10, 성급한: 80, 게으름: 10, 열혈: 40, 쿨: 40, 대담: 80, 겁쟁이: 80 };
/** 종 최소 수면보다 일찍 깨면 (원본 0x211B8FC~0x211B978: +0x40 부상 위험도 +1, +0x1C 스트레스 +3, 둘 다 100까지) */
export const WAKE_EARLY = { stress: 3, injuryRisk: 1 } as const;

/**
 * 쓰다듬기 (손 도구로 눌렀다 뗐을 때). 잠들어 있으면 깨우고, credit이면 쓰다듬은 1분을 센다(누르는 동안 시간이 흐르지 않은 짧은 터치).
 * 누르고 있는 동안의 분은 tickFarm(petting)이 센다. soothed = 이번에 6분을 채워 유대 +1·스트레스 -1
 */
export function pet(save: SaveData, uid: number, rng: Rng = defaultRng, credit = true): ActionResult & { soothed?: boolean; awakened?: boolean } {
  const d = find(save, uid);
  if (!d) return fail(save, '아직 쓰다듬을 수 없어요.');
  if (d.isEgg) {
    // 손으로 알을 톡 두드리면 원본은 탭 메시지 0x7E를 보내고, 알은 그 수를 센다(+0x1E4). 세 번이면 다음 분에 부화
    const taps = Math.min(EGG_TAPS, (d.eggTaps ?? 0) + 1);
    return { ok: true, save: update(save, uid, (x) => ({ ...x, eggTaps: taps })), message: taps >= EGG_TAPS ? '디지에그가 흔들린다… 곧 태어날 것 같다!' : `디지에그를 톡톡 두드렸다. (${taps}/${EGG_TAPS})` };
  }
  const name = getSpecies(d.speciesId).name;
  // 자는 디지몬을 두드리면 성격별 확률로 깬다(원본 wakeChance, 아래). 밤에는 깨우지 않는다(웹판: 원작은 밤에 사육장이 없다).
  let awakened = false;
  if (isSleeping(d)) {
    if (isNight(save) || roll103(rng) % 100 >= WAKE_CHANCE[d.personality]) return {ok:true,save,awakened:false,message:`${name}(은)는 아직 깊이 잠들어 있다.`};
    const real = originalSpecies(d.speciesId), c = d.restCycle!;
    // 원본 수면 상태 나감(0x211B8FC): 잔 시간(+0x17C)이 종 최소 수면(종 표 수면 범위 첫 값)보다 짧으면 부상 위험도 +1·스트레스 +3
    const early = c.sleepTotal !== undefined && !!real && c.sleepTotal - c.sleepLeft < real.sleep[0];
    // 일찍 깨면 졸음(+0xC)을 계획 수면 ÷ 10 × 8로 시작해(0x211B928~0x211B940) 다음 낮잠이 그만큼 빨리 온다. 제때 깨면 0
    const carry = early ? Math.floor(c.sleepTotal! / 10) * 8 : 0;
    save = update(save,uid,x=>({...x,restCycle:{species:x.speciesId,sleepLeft:0,awakeLeft:Math.max(0, cycleMinutes(real?.awake ?? [120,180],rng) - carry)},
      ...(early ? { stress: Math.min(100, (x.stress ?? 0) + WAKE_EARLY.stress), injuryRisk: Math.min(100, (x.injuryRisk ?? 0) + WAKE_EARLY.injuryRisk) } : {})}));
    // 원본은 깨우기(두드림 0x7E)와 쓰다듬기(0x7F)가 다른 메시지라, 깨운 그 손길로는 쓰다듬은 것으로 치지 않는다
    return { ok: true, save, awakened: true, message: early ? `${name}(이)가 잠에서 깨어났다. 덜 자서 기분이 나쁘다.` : `${name}(이)가 잠에서 깨어났다.` };
  }
  if (!credit) return { ok: true, save, awakened, message: awakened ? `${name}(이)가 잠에서 깨어났다.` : `${name}(은)는 기분이 좋아 보인다.` };
  const next = { ...find(save, uid)! };
  const soothed = petMinute(next);
  const after = update(save, uid, () => next);
  return { ok: true, awakened, save: after, ...(soothed ? { soothed: true, message: `${name}(은)는 쓰다듬어 주자 마음이 편해졌다.` } : { message: awakened ? `${name}(이)가 잠에서 깨어났다.` : `${name}(은)는 기분이 좋아 보인다.` }) };
}

/**
 * 쓰다듬기 시작 (원본 육성 상태8 진입 overlay18 0x0211CBCC): 손 도구가 0x7F를 보내면 스트레스(+0x1C) -1.
 * 병이 아니면 자세 28(기뻐함)도 고르지만 그건 화면 쪽. 6분마다의 효과는 petMinute.
 */
export function petStart(save: SaveData, uid: number): SaveData {
  const d = find(save, uid);
  if (!d || d.isEgg) return save;
  return update(save, uid, (x) => { const next = { ...x }; addStress(next, -1); return next; });
}

/**
 * 집었다 놓기·던지기 (원본 육성 상태7 진입 overlay18 0x0211CAE4): 놓을 때 세로 속도(+0x140)가 0 이상이면
 * 스트레스 +1(자세 15), 위로 던지면(음수) 스트레스 변화 없음(자세 5).
 */
export function dropped(save: SaveData, uid: number, upward: boolean): SaveData {
  const d = find(save, uid);
  if (!d || d.isEgg || upward) return save;
  return update(save, uid, (x) => { const next = { ...x }; addStress(next, 1); return next; });
}

/** 바닥의 똥 하나 치우기 */
export function cleanOne(save: SaveData, uid: number): ActionResult {
  const d = find(save, uid);
  if (!d || d.poop === 0) return fail(save, '치울 것이 없어요.');
  return { ok: true, message: '똥을 치웠다.', save: update(save, uid, (x) => ({ ...x, poop: x.poop - 1, dirtyMinutes: x.poop - 1 >= 3 ? x.dirtyMinutes : 0 })) };
}

export function clean(save: SaveData, uid: number): ActionResult {
  const d = find(save, uid);
  if (!d || d.poop === 0) return fail(save, '치울 것이 없어요.');
  return { ok: true, message: '깨끗하게 치웠다!', save: update(save, uid, (x) => ({ ...x, poop: 0, dirtyMinutes: 0 })) };
}

/** 약(병)이 들을 확률 — 사용자 결정으로 모든 세대 100%.
 *  (원본 overlay18 표 0x2129AA4는 세대 1~6: 50·50·60·80·90·100%, 0x2119990에서 사용) */
export const CURE_CHANCE = [0, 1, 1, 1, 1, 1, 1];
/** 상처약(부상)이 들을 확률 — 원본 표 0x2129ADC(100·100·90·80·60·50%) */
export const TREAT_CHANCE = [0, 1, 1, 0.9, 0.8, 0.6, 0.5];

/** 약(주사기)으로 병을 고친다. 실패해도 약은 쓴다 */
export function cure(save: SaveData, uid: number, rng: Rng = defaultRng): ActionResult {
  const d = find(save, uid);
  if (!d || !d.sick) return fail(save, '병에 걸리지 않았어요.');
  if (save.medicine <= 0) return fail(save, '약이 없어요. 상점에서 사세요.');
  const used = { ...save, medicine: save.medicine - 1 };
  if (rng() >= CURE_CHANCE[getSpecies(d.speciesId).stage]) return { ok: true, message: '약을 놓았지만 아직 낫지 않았다…', save: used };
  // 원본 0x2119A58: 약이 들으면 방치 시간(+0x180)과 스트레스(+0x1C)가 0, 유대 +2(0x2119A28)
  return { ok: true, message: '병이 나았다!', save: update(used, uid, (x) => ({ ...x, sick: false, sickMinutes: 0, stress: 0, stressSick: false, bond: Math.min(BOND.max, (x.bond ?? 0) + BOND.cure) })) };
}

/** 상처약으로 부상을 치료한다. 실패해도 상처약은 쓴다 */
export function treat(save: SaveData, uid: number, rng: Rng = defaultRng): ActionResult {
  const d = find(save, uid);
  if (!d || !d.injured) return fail(save, '다치지 않았어요.');
  if (save.salve <= 0) return fail(save, '상처약이 없어요. 상점에서 사세요.');
  const used = { ...save, salve: save.salve - 1 };
  if (rng() >= TREAT_CHANCE[getSpecies(d.speciesId).stage]) return { ok: true, message: '상처약을 발랐지만 아직 낫지 않았다…', save: used };
  // 원본 0x2119A40: 상처약(약 종류 0, 성공률 표 0x2129B14/0x2129ADC)이 들으면 방치 시간(+0x180)과 부상 위험도(+0x40)가 0 (2026-12-08 확인)
  return { ok: true, message: '상처가 나았다!', save: update(used, uid, (x) => ({ ...x, injured: false, sickMinutes: 0, injuryRisk: 0, bond: Math.min(BOND.max, (x.bond ?? 0) + BOND.cure) })) };
}

/** 예전 '치료' 버튼 호환: 병이면 약, 다쳤으면 상처약 */
export function heal(save: SaveData, uid: number, rng: Rng = defaultRng): ActionResult {
  const d = find(save, uid);
  if (d?.sick) return cure(save, uid, rng);
  if (d?.injured) return treat(save, uid, rng);
  return fail(save, '아프지 않아요.');
}

export function setCage(save: SaveData, uid: number, cageId: string): ActionResult {
  const cage = CAGES.find((c) => c.id === cageId);
  if (!cage || !save.cages.includes(cageId)) return fail(save, '가지고 있지 않은 케이지예요.');
  const count = save.digimon.filter((d) => d.cage === cageId && d.uid !== uid).length;
  if (count >= cage.capacity) return fail(save, `${cageId}은(는) ${cage.capacity}마리까지 들어가요.`);
  return { ok: true, message: `${cageId}(으)로 옮겼다.`, save: update(save, uid, (x) => ({ ...x, cage: cageId })) };
}

export function release(save: SaveData, uid: number): ActionResult {
  if (save.digimon.length <= 1) return fail(save, '마지막 디지몬은 놓아줄 수 없어요.');
  const d = find(save, uid);
  // 놓아준 디지몬 기록(웹판, 형규 지정 2026-12-16): 최대 3마리, 넘으면 가장 오래된 기록부터 지운다. 사냥마다 저마다 4%로 나온다(hunt.ts).
  // 알은 사냥터에 나오지 않는다
  const list = save.huntReleasedList ?? [];
  const huntReleasedList = d && !d.isEgg ? [...list, { ...d }].slice(-HUNT_RELEASED_MAX) : list;
  return { ok: true, message: '디지몬을 놓아주었다.', save: { ...save, huntReleasedList, digimon: save.digimon.filter((x) => x.uid !== uid) } };
}

/** 놓아준 디지몬을 사냥터에서 다시 잡기: 원본은 놓아준 개체 자료(0x1C8바이트)를 그대로 사냥터에 놓으므로 능력치·성격·내성·기억을 되찾는다.
 *  사육 기록(나이·배·병 등)은 새로 잡은 디지몬처럼 시작한다(웹판) */
/**
 * 사냥에 데려가 놓아주기 (원작, 형규 지정 2026-12-16). 사냥을 떠날 때 '맵에 데려갈 디지몬'(txt #1823)을 1마리 골라
 * 그 사냥터에 풀어 준다(#1825 '디지몬을 1마리 선택해 주십시오. 데려간 맵에 놓아줄 수 있습니다', 확인 #638 '이 디지몬을 놓아줄까요?').
 * 원본: 고른 디지몬을 세이브 목록(+0x20) 0번에 덮어쓰고 개수 1(arm9 0x02057F78·0x02058338) → 사냥 시작 때 풀어 놓음(overlay9_0 0x0211DC1C).
 * 디지에그(#652)·궁극체(#653)는 데려갈 수 없다(종 표 +0xC 세대 0 이하·6). 데려간 디지몬은 사냥 동안 메모리 카드 용량을 차지한다
 * (포획 때 카드 목록 용량을 합침, 0x02114F84~). 웹판: 조그레스한 디지몬(짝을 품은 몸)은 짝이 함께 사라지므로 데려갈 수 없다.
 * 사육장의 '놓아주기'(release, 다음 사냥에 나옴)는 형규가 처음 정한 웹판 기능으로 함께 둔다.
 */
/** 사육장에서 놓아준 디지몬 기록 수(웹판, 형규 지정 2026-12-16) */
export const HUNT_RELEASED_MAX = 3;
export function takeToHuntReason(save: SaveData, d: Digimon | undefined): string | null {
  if (!d) return '디지몬을 찾을 수 없습니다.';
  if (d.isEgg) return '디지에그는 가져갈 수 없습니다.';
  if (getSpecies(d.speciesId).stage === 6) return '궁극체는 가져갈 수 없습니다.';
  if (d.jogress?.partner) return '조그레스한 디지몬은 데려갈 수 없습니다.';
  if (save.digimon.length <= 1) return '마지막 디지몬은 데려갈 수 없어요.';
  if (getSpecies(d.speciesId).cap > save.memoryCard) return '메모리카드 용량이 부족합니다.';
  return null;
}
export function takeToHunt(save: SaveData, uid: number): ActionResult & { taken?: Digimon } {
  const d = find(save, uid), why = takeToHuntReason(save, d);
  if (why) return fail(save, why);
  return { ok: true, message: `${getSpecies(d!.speciesId).name}을(를) 데려갔다.`, taken: { ...d! }, save: { ...save, digimon: save.digimon.filter((x) => x.uid !== uid) } };
}
export function captureReleased(save: SaveData, stored: Digimon, rng: Rng = defaultRng, carried = 0): ActionResult {
  const r = capture(save, stored.speciesId, rng, carried, stored.personality);
  if (!r.ok) return r;
  const uid = r.save.nextUid - 1;
  return { ...r, save: update(r.save, uid, (d) => ({ ...d, stats: { ...stored.stats }, resistance: stored.resistance, ap: stored.ap, eggs: stored.eggs, memory: stored.memory, ...(stored.megas ? { megas: stored.megas } : {}), ...(stored.megaPicks ? { megaPicks: stored.megaPicks } : {}), ...(stored.potential ? { potential: stored.potential } : {}) })) };
}
/**
 * 사냥 중 메모리 카드에서 놓아주기 (원본 overlay9_0 상태 4 '메모리 카드'·0x2119D44).
 * 원작: 사냥 중 메모리 카드를 열면(메시지 0x2A) 카드 안 디지몬이 화면 한쪽에 지그재그로 늘어서고(x 150/162, y 40부터 20씩,
 * 0x0212B7E0·0x0212B80C), 하나를 집어(0x69) 설 수 있는 땅에 놓으면(0x0207BD60) 카드 목록에서 빠지고 남은 칸이 당겨지며
 * 그 디지몬은 다시 사냥터의 야생 디지몬이 된다(메시지 0x1C). 닫기(0x2C)로 사냥으로 돌아간다. 카드를 여는 동안에도 사냥 시간은 흐른다.
 * 웹판은 잡자마자 사육장 목록에 넣으므로, 놓아주면 그 디지몬을 목록에서 빼서 돌려준다.
 */
export function releaseFromCard(save: SaveData, uid: number): { ok: boolean; save: SaveData; digimon?: Digimon; message: string } {
  const d = save.digimon.find((x) => x.uid === uid);
  if (!d) return { ok: false, save, message: '메모리카드에 없는 디지몬입니다.' };
  return { ok: true, save: { ...save, digimon: save.digimon.filter((x) => x.uid !== uid) }, digimon: d, message: `${getSpecies(d.speciesId).name}을(를) 놓아주었다.` };
}
/** 사냥에서 잡기. carried = 이번 사냥에서 이미 메모리카드에 넣은 용량(G) */
/** personality: 사냥터에서 미리 정해 둔 성격 (정신 애널라이저로 본 값과 같게) */
export function capture(save: SaveData, speciesId: string, rng: Rng = defaultRng, carried = 0, personality?: Digimon['personality']): ActionResult {
  const size = getSpecies(speciesId).cap; // 원본 포획 검사도 +33 (overlay0 0x21105C0)
  if (carried + size > save.memoryCard) return fail(save, `메모리카드 용량이 가득 찼습니다. (${carried}/${save.memoryCard}G)`);
  if (usedCapacity(save) + size > capacityOf(save)) return fail(save, '용량이 가득 찼습니다. 디지몬을 줄여 주세요.');
  const d = newDigimon(save.nextUid, speciesId, rng, true);
  if (personality) d.personality = personality;
  return {
    ok: true,
    message: `${getSpecies(speciesId).name}을(를) 잡았다!`,
    save: { ...save, digimon: [...save.digimon, d], nextUid: save.nextUid + 1, seen: [...new Set([...save.seen, speciesId])] },
  };
}

export interface ShopItem {
  id: string;
  name: string;
  price: number;
  apply: (s: SaveData) => SaveData;
  available: (s: SaveData) => boolean;
  /** 육성 용품: 가진 수와 한 번에 늘어나는 수. 늘린 뒤 CARE_ITEM_MAX를 넘으면 살 수 없다 */
  stock?: { have: (s: SaveData) => number; add: number };
}
/** 육성 용품(먹이·프로틴·약·상처약)을 처음 가진 수 — 원본 아이템 표 육성 상품 레코드 */
export const START_CARE_ITEMS = { meat: 50, pills: 10, medicine: 10, salve: 10 } as const;
/** 육성 용품 하나당 최대로 가질 수 있는 수. 원작은 99, 웹판은 300(형규 지정 2026-12-05) */
export const CARE_ITEM_MAX = 300;
export type CareItemKey = 'meat' | 'bigMeat' | 'pills' | 'medicine' | 'salve';
/** 육성 용품을 n개 더한다(최대 CARE_ITEM_MAX에서 멈춤). 이미 넘어 있으면 줄이지 않는다 */
export function addCareItem(save: SaveData, key: CareItemKey, n: number): SaveData {
  const have = save[key] ?? 0;
  return { ...save, [key]: Math.max(have, Math.min(CARE_ITEM_MAX, have + n)) };
}
/** 사면 최대 수를 넘는 육성 용품인지 */
export function shopItemFull(save: SaveData, item: ShopItem): boolean {
  return !!item.stock && item.stock.have(save) + item.stock.add > CARE_ITEM_MAX;
}

export function shopItems(save: SaveData): ShopItem[] {
  const rank = tamerRank(save);
  const items: ShopItem[] = [
    // 값: 고기·상처약은 웹판 값(형규 지정 2026-12-05), 프로틴 300·약 200은 원본 아이템 표 육성 상품 레코드의 값
    { id: 'meat', name: '고기 ×5', price: 50, apply: (s) => ({ ...s, meat: s.meat + 5 }), available: () => true, stock: { have: (s) => s.meat, add: 5 } },
    // 큰 고기: 원작은 팔지 않고 메일 선물로만 받는다. 웹판 편의로 판다(형규 지정 2026-12-02).
    // 한 개씩 판다(형규 지정). 고기 2개분(20비트어치)이라 편의 값을 더해 30비트(고기 1개분에 15비트, 일반 고기 10비트)
    { id: 'bigmeat', name: '큰 고기 ×1 (고기 2개분)', price: 30, apply: (s) => ({ ...s, bigMeat: (s.bigMeat ?? 0) + 1 }), available: () => true, stock: { have: (s) => s.bigMeat ?? 0, add: 1 } },
    { id: 'pill', name: '알약(프로틴) ×1', price: 300, apply: (s) => ({ ...s, pills: s.pills + 1 }), available: () => true, stock: { have: (s) => s.pills, add: 1 } },
    { id: 'medicine', name: '약(주사) ×1', price: 200, apply: (s) => ({ ...s, medicine: s.medicine + 1 }), available: () => true, stock: { have: (s) => s.medicine, add: 1 } },
    { id: 'salve', name: '상처약 ×1', price: 80, apply: (s) => ({ ...s, salve: s.salve + 1 }), available: () => true, stock: { have: (s) => s.salve, add: 1 } },
    { id: 'rotten', name: '썩은 고기 ×2', price: 20, apply: (s) => ({ ...s, rotten: s.rotten + 2 }), available: () => true },
    { id: 'wire', name: `노멀 와이어 ×${WIRE_PACK.count}`, price: WIRE_PACK.price, apply: (s) => ({ ...s, wires: (s.wires ?? 0) + WIRE_PACK.count }), available: () => itemUnlocked(save, '노멀 와이어α') },
  ];
  // 로프: 랭크가 되면 그 계열(α·β·γ)이 상점에 열린다. 사면 가진 것 중 가장 좋은 로프를 든다.
  const addGear = (id: string, n: number) => (s: SaveData) => ({ ...s, gear: { ...s.gear, [id]: gearCount(s, id) + n } });
  for (const g of SHOTS) items.push({ id: `gear:${g.id}`, name: `${g.name} ×${SHOT_PACK} (위력 ${g.power}${g.spread ? '×6' : ''}${g.effect ? ' · ' + g.effect : ''})`, price: g.price, apply: addGear(g.id, SHOT_PACK), available: () => itemUnlocked(save, g.name) });
  for (const b of BAITS) items.push({ id: `gear:${b.id}`, name: `${b.name} ×${BAIT_PACK} (사냥 미끼)`, price: b.price, apply: addGear(b.id, BAIT_PACK), available: () => itemUnlocked(save, b.name) });
  for (const g of GEARS) items.push({ id: `gear:${g.id}`, name: `${g.name} ×${g.pack}${g.power ? ` (위력 ${g.power})` : ''}${g.effect ? ` · ${g.effect}` : ''}${g.nightOnly ? ' · 밤 전용' : ''}`, price: g.price, apply: addGear(g.id, g.pack), available: () => itemUnlocked(save, g.name) });
  for (const r of ROPES)
    if (r.price > 0)
      items.push({
        id: `rope:${r.id}`,
        name: `${r.name} (내구력 ${r.durability})`,
        price: r.price,
        apply: (s) => {
          const ropes = [...new Set([...s.ropes, r.id])];
          return { ...s, ropes, rope: bestRope(ropes) };
        },
        available: (s) => !s.ropes.includes(r.id) && itemUnlocked(s, r.name),
      });
  // 플러그인 (원본 아이템 표, 하나씩만 가진다). 사면 빈 칸이 있으면 바로 장비한다
  for (const pl of shopPlugins(save))
    items.push({ id: `plugin:${pl.id}`, name: `플러그인: ${pl.name}`, price: pluginPrice(pl), apply: (s) => togglePlugin({ ...s, plugins: [...(s.plugins ?? []), pl.id] }, pl.id), available: (s) => !(s.plugins ?? []).includes(pl.id) });
  for (const c of MEMORY_CARDS)
    if (c.price > 0)
      items.push({ id: `card:${c.id}`, name: c.name, price: c.price, apply: (s) => ({ ...s, memoryCard: Math.max(s.memoryCard, c.size) }), available: (s) => s.memoryCard < c.size && itemUnlocked(s, c.name) });
  for (const c of CAGES) {
    const price = cagePrice(c.id);
    if (price > 0)
      items.push({ id: `cage:${c.id}`, name: `케이지: ${c.id}`, price, apply: (s) => ({ ...s, cages: [...s.cages, c.id] }), available: (s) => !s.cages.includes(c.id) && cageUnlocked(s, c.id) });
    // 케이지 레벨 업 (원본 상점 overlay9_17 0x2110D90): 가진 케이지만, 랭크가 허락하는 레벨까지
    const up = cageLevelUp(save, c.id);
    if (up.ok)
      items.push({ id: `cagelv:${c.id}`, name: `케이지 레벨 업: ${c.id} Lv${up.next + 1} (훈련 효과 ×${CAGE_LEVEL_FACTOR[up.next]})`, price: up.price, apply: (s) => ({ ...s, cageLevels: { ...s.cageLevels, [c.id]: up.next } }), available: () => true });
  }
  return items.filter((i) => i.available(save));
}

/** 상점 이름에서 묶음 수·설명 괄호를 뺀 짧은 이름 ('하드 로프α (내구력 32)' → '하드 로프α') */
const unlockLabel = (item: ShopItem) => item.name.replace(/\s*×\d+.*$/, '').replace(/\s*\(.*\)$/, '');
export interface Unlocks { items: string[]; cages: string[]; cageLevels: string[]; fields: string[] }
/**
 * 타이틀 매치를 이기거나 랭크가 올라 새로 열린 것 (형규 지정 2026-12-09: 랭크 업 안내에 해금 내용을 보인다).
 * 이기기 전 저장(prev)과 뒤 저장(next)의 상점 목록·사냥터를 비교한다. 랭크뿐 아니라 '타이틀 획득'으로 열리는 것
 * (원본 아이템 표 해금 종류 2, 사냥터 needTitle)도 함께 나온다.
 */
export function newUnlocks(prev: SaveData, next: SaveData): Unlocks {
  const had = new Set(shopItems(prev).map((i) => i.id));
  const fresh = shopItems(next).filter((i) => !had.has(i.id) && i.id !== 'rotten');
  const opened = new Set(huntFields(prev).filter((f) => f.unlocked).map((f) => f.id));
  return {
    items: fresh.filter((i) => !i.id.startsWith('cage')).map(unlockLabel),
    cages: fresh.filter((i) => i.id.startsWith('cage:')).map((i) => i.id.slice(5)),
    cageLevels: fresh.filter((i) => i.id.startsWith('cagelv:')).map((i) => i.name.replace('케이지 레벨 업: ', '')),
    fields: huntFields(next).filter((f) => f.unlocked && !opened.has(f.id)).map((f) => f.id),
  };
}
/** 해금 내용을 안내 줄로 (빈 항목은 뺀다) */
export function unlockLines(u: Unlocks): string[] {
  return [
    u.items.length ? `상점: ${u.items.join(', ')}` : '',
    u.cages.length ? `케이지: ${u.cages.join(', ')}` : '',
    u.cageLevels.length ? `케이지 레벨 업: ${u.cageLevels.join(', ')}` : '',
    u.fields.length ? `사냥터: ${u.fields.join(', ')}` : '',
  ].filter(Boolean);
}

/** 결과 메시지의 강조 칸 표시 (원작 글의 0x1B 색 바꾸기 자리). 화면은 이 글자 사이를 노란색으로 그린다 */
export const MSG_HL = '\u001b';
const hl = (v: string | number) => `${MSG_HL}${v}${MSG_HL}`;
/**
 * 랭크 업 안내 (원본 결과 화면 overlay9_8 0x2110BC4·0x21115EC, 글 txt_list #1667~#1715).
 * 원본은 다섯 갈래(최대 용량·케이지 공간·케이지 레벨 업·플러그인 슬롯·육성 라이센스)마다 랭크 10칸짜리 글 줄을 두고,
 * 새 랭크에서 이전 랭크+1까지 거꾸로 내려가며 'n/a'가 아닌 첫 글을 한 갈래에 하나씩 메시지 창에 띄운다.
 * 글이 있는 칸 = 그 랭크에서 값이 바뀌는 칸이므로, 웹판은 웹판 표로 '이전 랭크 값 ≠ 새 랭크 값'인 갈래만 고른다.
 * 글은 원작 문장(형규 지정 2026-12-14)에 웹판 값만 넣는다. 브론즈 예선 참가권(#1665, overlay9_8 0x2111A88)도 원작처럼 알린다.
 */
export function rankUpLines(before: number, after: number): string[] {
  if (after <= before) return [];
  const at = <T,>(table: readonly T[], r: number) => table[Math.max(1, Math.min(table.length - 1, r))];
  const lvRow = (r: number) => CAGE_LEVEL_ROWS[Math.max(0, Math.min(CAGE_LEVEL_ROWS.length - 1, r - 1))] ?? 1;
  const lines: string[] = [];
  if (at(CAPACITY_BY_RANK, after) !== at(CAPACITY_BY_RANK, before)) lines.push(`최대용량이 ${hl(at(CAPACITY_BY_RANK, after))}G로 상승!`); // #1667~
  if (at(CAGE_SPACE_BY_RANK, after) !== at(CAGE_SPACE_BY_RANK, before)) lines.push(`케이지 공간이 ${hl(at(CAGE_SPACE_BY_RANK, after))}으로 상승!`); // #1677~
  if (lvRow(after) !== lvRow(before)) lines.push(lvRow(after) <= 2 ? '케이지의 레벨 업이 가능해졌다!' : `케이지의 레벨 업이 ${hl(lvRow(after))}까지 가능!`); // #1693·#1695
  if (at(PLUGIN_SLOTS, after) !== at(PLUGIN_SLOTS, before)) lines.push(`플러그인 슬롯이 ${hl(at(PLUGIN_SLOTS, after))}으로 상승!`); // #1697~
  if (maxStageForRank(after) !== maxStageForRank(before)) lines.push(`육성 라이센스가 상승!\n디지몬이 ${hl(STAGE_LABEL[maxStageForRank(after)])}까지 진화할 수 있게 되었다!`); // #1709~
  if (before < PRELIM_MIN_RANK && after >= PRELIM_MIN_RANK) lines.push('「챔피언십 예선」의\n참가권을 획득!'); // #1665
  return lines;
}
/**
 * 타이틀 매치 결과 메시지 차례 (원본 overlay9_8 0x21115EC 랭크 업 → 0x2111A1C 참가권·상점·게이트).
 * 상점에 새로 들어온 물건(케이지 포함)은 하나에 한 줄 #1663, 새로 열린 사냥터는 하나에 한 줄 #1664.
 * 케이지 레벨 업은 원작처럼 랭크 업 안내(#1693·#1695)로만 알린다.
 */
export function resultMessages(before: number, after: number, u: Unlocks): string[] {
  return [
    ...rankUpLines(before, after),
    ...[...u.items, ...u.cages].map((name) => `「${name}」(이)가 상점에 추가되었습니다!`),
    ...u.fields.map((name) => `「${name}」의 게이트가 오픈!`),
  ];
}

/**
 * 케이지 사는 값 (원본 아이템 표 분류 3의 '사는 값', cage-shop.txt). 내성 시설도 해금되면 판다.
 * 원본 사는 값이 0인 케이지(공터·운동장·미니 양호실)는 처음부터 가진 것이라 팔지 않는다. 표에 없는 기본 케이지는 팔지 않는다.
 */
export function cagePrice(cageId: string): number {
  const shop = CAGE_SHOP[cageId];
  // 원작 표에 없는 웹판 조그레스 케이지는 케이지 값(임시)
  return shop ? shop.buy : getCage(cageId).jogress ? getCage(cageId).price : 0;
}
/** 원작 시설 표에 없어 뺀 케이지와 그때 웹판에서 받던 값(2026-11-29) */
export const REMOVED_CAGES: Record<string, number> = { '미니 숲': 400, '미니 공장': 400, '미니 얼음': 0, '미니 운동장': 0 };
/** 뺀 케이지의 환불액: 산 값 + 레벨 업에 쓴 값(웹판 결정 2027-01-02). 옛 저장을 올리기 전의 값으로 센다 */
export function removedCageRefund(save: Partial<Pick<SaveData, 'cages' | 'cageLevels'>>): number {
  return (save.cages ?? []).reduce((n, c) => {
    if (!(c in REMOVED_CAGES)) return n;
    const level = Math.max(0, Math.min(2, Math.floor(save.cageLevels?.[c] ?? 0))), price = CAGE_SHOP[c]?.levelPrice ?? 0;
    for (let next = 1; next <= level; next++) n += levelUpPrice(next, price);
    return n + REMOVED_CAGES[c];
  }, 0);
}
const levelUpPrice = (next: number, price: number) => next * price - (next === 2 ? price >> 1 : 0);
/** 케이지 해금 (원본 아이템 표 +0x10 종류·+0x14 값: 0 처음, 1 랭크(값 1~8 = 블루~챔프), 2 타이틀 매치 번호) */
export function cageUnlocked(save: Pick<SaveData, 'titles' | 'champion'> & Partial<Pick<SaveData, 'qualifiedYear'>>, cageId: string): boolean {
  const shop = CAGE_SHOP[cageId];
  // 조그레스 케이지(웹판): 챔피언십 예선 첫 우승으로 해금 (형규 지정 2026-12-30. 예전 본선 첫 우승 2026-12-15, 그 전 브론즈 랭크).
  // 예선 우승 기록(qualifiedYear)은 지우지 않으므로 한 번 열리면 계속 열려 있다. 이미 산 케이지는 그대로 둔다
  if (getCage(cageId).jogress) return save.champion || (save.qualifiedYear ?? null) !== null;
  if (!shop) return tamerRank(save) >= (getCage(cageId)?.minRank ?? 99);
  if (shop.unlockKind === 0) return true;
  if (shop.unlockKind === 1) return tamerRank(save) >= shop.unlockValue + 1;
  return save.titles.includes(`m${shop.unlockValue}`);
}
export const cageLevelOf = (save: Pick<SaveData, 'cageLevels'>, cageId: string) => save.cageLevels?.[cageId] ?? 0;
/**
 * 케이지 레벨 업 가능 여부와 값 (원본 상점 overlay9_17 0x2110D90~0x2110EA0, 랭크 표 arm9 0xE214C).
 * 다음 레벨 n(1·2)이 랭크 줄의 '최대 레벨 칸'보다 작아야 한다. 값 = n × 레벨 업 값, n=2면 그 절반을 뺀다.
 */
export function cageLevelUp(save: SaveData, cageId: string): { ok: true; next: number; price: number } | { ok: false; reason: string } {
  const shop = CAGE_SHOP[cageId];
  if (!shop || !shop.levelPrice) return { ok: false, reason: '레벨 업할 수 없는 케이지입니다.' };
  if (!save.cages.includes(cageId)) return { ok: false, reason: '가진 케이지가 아닙니다.' };
  const next = cageLevelOf(save, cageId) + 1;
  if (next >= 3) return { ok: false, reason: '이 이상의 케이지는 레벨 업 할 수 없습니다.' };
  const row = CAGE_LEVEL_ROWS[Math.max(0, Math.min(CAGE_LEVEL_ROWS.length - 1, tamerRank(save) - 1))] ?? 1;
  if (next >= row) return { ok: false, reason: '지금의 테이머 랭크로는 레벨 업 할 수 없습니다.' };
  return { ok: true, next, price: levelUpPrice(next, shop.levelPrice) };
}

export function buy(save: SaveData, item: ShopItem): ActionResult {
  if (save.bits < item.price) return fail(save, 'bit가 부족해요.');
  if (shopItemFull(save, item)) return fail(save, `더 가질 수 없어요. (최대 ${CARE_ITEM_MAX}개)`);
  return { ok: true, message: `${item.name} 구입!`, save: { ...item.apply(save), bits: save.bits - item.price } };
}

/** 한 번에 살 수 있는 최대 개수 (형규 지정 2026-12-27, 상점 개수 조절). 육성 용품(stock 있음)만 여러 개, 케이지·레벨 같은 상품은 1개.
 *  가진 bit와 보관 한도(CARE_ITEM_MAX)를 둘 다 넘지 않는 수. 원작 상점은 한 번에 1개씩 산다(웹판 편의) */
export function shopMaxBuy(save: SaveData, item: ShopItem): number {
  const byBits = item.price > 0 ? Math.floor(save.bits / item.price) : Number.MAX_SAFE_INTEGER;
  if (!item.stock) return Math.min(1, byBits);
  const room = Math.floor((CARE_ITEM_MAX - item.stock.have(save)) / Math.max(1, item.stock.add));
  return Math.max(0, Math.min(byBits, room));
}

/** 여러 개 사기: 원하는 개수(1 이상 정수)만큼, 모자라면 살 수 있는 만큼만 산다. 하나도 못 사면 buy와 같은 실패 */
export function buyMany(save: SaveData, item: ShopItem, count: number): ActionResult & { bought?: number } {
  const want = Math.max(1, Math.floor(Number(count)) || 1);
  if (!item.stock || want === 1) return { ...buy(save, item), bought: 1 };
  const can = shopMaxBuy(save, item);
  if (can <= 0) return buy(save, item);
  const n = Math.min(want, can);
  let next = save;
  for (let i = 0; i < n; i++) next = { ...item.apply(next), bits: next.bits - item.price };
  const why = n < want ? (Math.floor(save.bits / item.price) <= n ? ' (bit가 모자라 여기까지)' : ` (최대 ${CARE_ITEM_MAX}개까지)`) : '';
  const unit = item.stock.add > 1 ? `${n}묶음(${n * item.stock.add}개)` : `${n}개`;
  return { ok: true, message: `${item.name} ${unit} 구입!${why}`, save: next, bought: n };
}
