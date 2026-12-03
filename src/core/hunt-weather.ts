import raw from '../data/hunt-weather.txt?raw';
import { HUNT_MAP } from './hunt-terrain';
import type { Rng } from './rng';

/**
 * 사냥터 계절 날씨 (원본 arm9 0x020C9FBC → src/data/hunt-weather.txt, tools/extract_hunt_weather.py).
 * 사냥을 시작할 때(overlay0 0x0211E32C) 사냥터·밤낮 기록의 계절 칸을 골라 0~102 난수가 확률보다 작으면
 * 그 날씨를 사냥이 끝날 때까지 화면 앞에 그린다. 날씨는 그림만 바꾸고 출현·포획 판정에는 쓰이지 않는다.
 */
export type HuntWeatherKind = 'wind' | 'rain' | 'mist' | 'sandstome' | 'snowstome' | 'spark';
export interface HuntWeatherCell { kind: HuntWeatherKind | null; chance: number; light: number }

const TABLE = new Map<string, HuntWeatherCell[]>();
for (const line of raw.split(/\r?\n/)) {
  if (!line.trim() || line.startsWith('#')) continue;
  const [no, night, ...cells] = line.split('|');
  TABLE.set(`${no}|${night}`, cells.map((c) => {
    const [kind, chance, light] = c.split(',');
    return { kind: (kind || null) as HuntWeatherKind | null, chance: Number(chance), light: parseInt(light, 16) };
  }));
}

/** 이 사냥터·계절(0 봄~3 겨울)·밤낮의 원본 날씨 칸. 표에 없는 사냥터는 null */
export function huntWeatherCell(field: string, season: number, night: boolean): HuntWeatherCell | null {
  const no = HUNT_MAP[field];
  return (no && TABLE.get(`${no}|${night ? 1 : 0}`)?.[((season % 4) + 4) % 4]) || null;
}

/** 원본 난수 0x02042668은 0~102(103가지). 이 값이 확률보다 작으면 날씨가 생긴다 */
export const HUNT_WEATHER_ROLL = 103;

/** 사냥 시작 때 한 번 정하는 날씨. 없으면 null */
export function rollHuntWeather(field: string, season: number, night: boolean, rng: Rng): HuntWeatherKind | null {
  const cell = huntWeatherCell(field, season, night);
  if (!cell?.kind) return null;
  return Math.floor(rng() * HUNT_WEATHER_ROLL) < cell.chance ? cell.kind : null;
}
