import { ORIGINAL_CURVE_TOP, STAT_CURVES } from './data';

/**
 * 지능 곡선 위치 (배틀). 원본은 지능 곡선 번호(0~24)를 쓰지만, 조그레스·디지에그화로 310을 넘는 지능이 생겨
 * 웹판은 지능 400 이상을 24번으로 잡고 원본 곡선 모양대로 칸 사이를 이어 읽는다(형규 지정 2026-12-03).
 * 행동 대기(thinkSeconds)·판단(smartChance)·강화 지속(buffSeconds)·처음 TP 예산(tpBudget)이 모두 이 값을 쓴다.
 */
export const THINK_INT_MAX = 400;
export function thinkIndex(intValue: number) {
  const curve = STAT_CURVES.slice(0, ORIGINAL_CURVE_TOP + 1).map((row) => row[4]);
  const v = Math.max(0, intValue) * curve[curve.length - 1] / THINK_INT_MAX;
  if (v >= curve[curve.length - 1]) return curve.length - 1;
  let i = 0;
  while (i + 1 < curve.length && curve[i + 1] <= v) i++;
  return i + Math.max(0, v - curve[i]) / (curve[i + 1] - curve[i]);
}
/** 지능 위치를 0(지능 10)~1(지능 400 이상)로 */
export const intFraction = (intValue: number) => thinkIndex(intValue) / ORIGINAL_CURVE_TOP;

/** 강화 지속: 원본 900프레임 = 15초 (0x2117FB0) */
export const BUFF_BASE_SECONDS = 15;
/** 웹판 (형규 지정 2026-12-19): 지능 400 이상이면 강화 지속 1.8배(27초) */
export const BUFF_INT_MAX_SCALE = 1.8;
/** 강화 기술을 쓴 쪽의 지능에 따른 지속 시간(초) */
export const buffSeconds = (intValue: number) => BUFF_BASE_SECONDS * (1 + (BUFF_INT_MAX_SCALE - 1) * intFraction(intValue));

/** 웹판 (형규 지정 2026-12-19): 처음 15초에도 쓸 수 있는 TP 예산 — 지능 400 이상이면 최대 TP의 20% */
export const OPENING_TP_MAX = 20;
