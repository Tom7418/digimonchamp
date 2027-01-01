import table from '../data/training.json';
import { baseResist, resistBounds, statBounds, type Cage } from './data';
import type { Rng } from './rng';
import { digimonBounds } from './stats';
import { STAT_KEYS, STAT_LABEL, type Digimon, type ApKey, type Personality } from './types';

// overlay18 0x02117274의 항목 순서. 표시명은 txt_list #19~40과 대응한다.
const AP_ORDER: ApKey[] = ['바이러스', '백신', '데이터', '용', '짐승', '물', '새', '기계', '성', '벌레풀', '암흑'];
// 원본은 훈련에서 32비트로 그냥 더하고(상한·하한 없음, overlay18 0x21173B8~) 저장할 때 아래 7비트만 남겨(arm9 0x0206AAAC, 불러오기 0x0206B254 부호 없음)
// 0~127로 되감긴다. 웹판은 되감기 대신 0~127 경계에서 멈춘다(2026-12-25 확인).
const AP_MAX = 127;
/** 훈련 결과 번호 11~15의 내성 (원본 overlay18 0x2117274: 11 +0x70 열, 12 +0x74 추위, 13 +0x80 천둥, 14 +0x7C 어둠, 15 +0x78 빛.
 *  신전(빛)은 15, 동굴(어둠)은 14를 올린다). 예전에는 14·15를 빛·어둠으로 거꾸로 붙였다 → upgradeSave에서 바로잡음 */
export const RESIST_KEYS = ['열', '추위', '천둥', '어둠', '빛'] as const;
const outcomes = table.facilities as Record<string, { weight: number; changes: number[][] }[]>;
const percentile = (rng: Rng) => Math.min(99, Math.max(0, Math.floor(rng() * 100)));

/** 초기화·진화와 같은 범위를 공유한다. */
export const trainingBounds = statBounds;

/** 원본 시설 결과표. 케이지 레벨 배율은 계절 가산 뒤, 난수 폭 전에 곱한다(overlay18 0x2117C68). */
export function trainingDelta(key: number, base: number, season: number, rng: Rng, factor = 1): number {
  let value = (base + (season === 1 ? table.summerAdd[key] : season === 3 ? table.winterAdd[key] : 0)) * factor;
  // 원작 여름 보정으로 -2가 0이 되는 경우에도 감소를 남긴다.
  if (season === 1 && value === 0) value = -1;
  const width = table.variance[key];
  const variation = Math.trunc((2 * width - 1) * percentile(rng) / 100) - width;
  if (variation !== 0 && value + variation !== 0) value += variation;
  // HP 증감은 부호를 보존하여 10 단위로 반올림한다.
  return key === 16 ? Math.trunc((value + (value < 0 ? -5 : 5)) / 10) * 10 : value;
}

/** 사용자 지정: 솔직의 양수 훈련 증가량만1.15배, 정수 반올림. 감소/확률/훈련 시간은 그대로다. */
export const personalityTraining = (amount: number, personality?: Personality) => amount > 0 && personality === '솔직' ? Math.round(amount * 1.15) : amount;

const fallbackChanges = (cage: Cage): number[][] => [
  ...(cage.up ?? []).map(k => [16 + STAT_KEYS.indexOf(k), cage.gain ?? 1]),
  ...(cage.down ?? []).map(k => [16 + STAT_KEYS.indexOf(k), -1]),
  ...(cage.apUp ?? []).map(k => [AP_ORDER.indexOf(k), 3 * (cage.gain ?? 1)]),
  ...(cage.apDown ?? []).map(k => [AP_ORDER.indexOf(k), -1]),
];

/** 현재 웹 엔진이 사용하는 결과표 안내. 난수100가지를 열거하므로 HP 반올림·계절 보정도 실제 처리와 같다.
 * 개체별 상하한 적용 전 범위다. 훈련 부가 효과는 care.ts의 trainingSidePreview에서 읽는다.
 */
export function trainingPreview(cage: Cage, season: number, personality?: Personality, factor = 1) {
  const original = outcomes[String(cage.no)];
  const choices = original ?? [{weight:100, changes:fallbackChanges(cage)}];
  const rows = choices.filter(c => c.weight > 0).map(c => ({
    weight:c.weight,
    changes:c.changes.map(([key,base]) => {
      const values=(original ? Array.from({length:100},(_,i)=>trainingDelta(key,base,season,()=>i/100,factor)) : [base * factor]).map(n=>personalityTraining(n,personality));
      const label=key<11 ? `${AP_ORDER[key]} 수치` : key<16 ? `${RESIST_KEYS[key-11]} 내성` : STAT_LABEL[STAT_KEYS[key-16]];
      return {label,min:Math.min(...values),max:Math.max(...values)};
    }),
  }));
  const unused=100-rows.reduce((sum,c)=>sum+c.weight,0);
  if(unused>0)rows.push({weight:unused,changes:[]});
  return {source:original?'original' as const:'temporary' as const,outcomes:rows};
}

/** 실제 적용 뒤의 차이만 표시한다. 기존 저장이 원작 범위 밖이면 경계로 강제 이동시키지 않는다. */
export function applyTraining(d: Digimon, cage: Cage, season: number, rng: Rng, factor = 1): string[] {
  const choices = outcomes[String(cage.no)];
  let changes: number[][] = [];
  if (choices) {
    let roll = percentile(rng);
    for (const choice of choices) {
      if (roll < choice.weight) { changes = choice.changes; break; }
      roll -= choice.weight;
    }
  } else {
    // 원본 표에 없는 시설(기본 케이지)은 data.ts의 임시 효과를 쓰며 원본이라고 주장하지 않는다.
    changes = fallbackChanges(cage);
  }
  const result: string[] = [];
  for (const [key, base] of changes) {
    const amount = personalityTraining(choices ? trainingDelta(key, base, season, rng, factor) : base * factor,d.personality);
    let before: number, after: number, label: string;
    if (key < 11) {
      const k = AP_ORDER[key];
      before = d.ap[k]; after = Math.max(0, Math.min(AP_MAX, before + amount));
      d.ap[k] = after; label = `${k} 수치`;
    } else if (key < 16) {
      const k = RESIST_KEYS[key - 11];
      d.resistance = { ...d.resistance };
      // 원본 범위(곡선[번호-3] ~ 곡선[번호+3]-1)를 종 기본값과의 차이로 바꿔 자른다. 범위 밖 저장은 보존
      const b = resistBounds(d.speciesId, k), base = baseResist(d.speciesId)[k];
      const lo = b.min - base, hi = b.max - base;
      before = d.resistance[k] ?? 0;
      after = Math.max(Math.min(before, lo), Math.min(Math.max(before, hi), before + amount));
      d.resistance[k] = after; label = `${k} 내성`;
      // 내성 진화 조건용 이번 세대 훈련치 (roadmap 67). 오른 훈련은 종 상한에 막혀도 오른 양 그대로 센다:
      // 첫 내성이 높게 나온 개체가 상한 때문에 진화 조건을 못 채우는 일을 막는다(진화 루트 개편, 2027-01-01).
      // 깎인 훈련은 실제로 깎인 만큼만 뺀다. 전투에 쓰는 내성은 상한을 넘지 않는다.
      const counted = amount > 0 ? amount : after - before;
      if (counted !== 0) d.resistTrained = { ...d.resistTrained, [k]: (d.resistTrained?.[k] ?? 0) + counted };
    } else {
      const k = STAT_KEYS[key - 16], bounds = digimonBounds(d, d.speciesId, k);
      before = d.stats[k];
      // 원작 최저/최대와 기존 웹의 다른 능력치 단위를 함께 다룬다. 범위 밖 수치는 보존한다.
      after = Math.max(Math.min(before, bounds.min), Math.min(Math.max(before, bounds.max), before + amount));
      d.stats[k] = after; label = STAT_LABEL[k];
    }
    const delta = after - before;
    result.push(`${label} ${delta >= 0 ? '+' : ''}${delta}${delta === 0 && amount !== 0 ? amount > 0 ? ' (상한)' : ' (하한)' : ''}`);
  }
  // 링의 배틀 수는 원본 부가 효과 명령 해석과 분리된 기존 웹 정책이다.
  if (cage.battleUp) { d.battles += cage.battleUp; result.push(`배틀 수 +${cage.battleUp}`); }
  return result.length ? result : ['변화 없음'];
}
