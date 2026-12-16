import table from '../data/hunt-escape.json';
import { HUNT_MAP, type HuntPoint } from './hunt-terrain';
import { getSpecies } from './data';

/**
 * 사냥터 도주 지도 (원본 field_hmNN_01.esc, tools/extract_hunt_escape.py → src/data/hunt-escape.json, 2026-12-16 형규 지정).
 * 로프에 묶인 디지몬(두뇌 8 → 이동 방식 3, overlay9_0 0x02110EF8~0x021111F0)은 로프와 상관없이 발밑 칸의 방향을 따라 달아난다.
 *  - 칸 아래 4비트 0~11 = 방향(0x02110F48 표), 14 = 방향 없음(벽 — ATR 벽과 정확히 같음), 15 = 출구.
 *  - 0x20 = 그 방향으로 바로 바꾼다, 0x40 = 매 프레임 35%씩, 둘 다 없으면 5%씩 섞은 뒤 길이 1로 맞춘다.
 *  - 출구(아래 7비트에서 0x20을 뺀 값이 0x0F, 또는 지도 밖)에 들어가면(0x02111F64) 아무 칸에서 시작해 차례로 훑어
 *    처음 만난 0x80 칸으로 옮겨지고(0x02114568~0x02114858), 로프가 풀리며(메시지 0x12) 세대에 따라 한동안 보이지 않다가
 *    보통 상태로 돌아온다(몸 상태 4, 0x0210FF24·0x0210FF5C, 숨는 시간 0x021148C8).
 */
export interface HuntEscape { width: number; height: number; tileSize: number; cells: Uint8Array }
const cache = new Map<string, HuntEscape>();
export function huntEscape(field: string): HuntEscape | null {
  const no = HUNT_MAP[field];
  const raw = no ? (table.maps as Record<string, { width: number; height: number; runs: number[] }>)[no] : undefined;
  if (!raw) return null;
  if (!cache.has(no)) {
    const cells = new Uint8Array(raw.width * raw.height);
    let at = 0;
    for (let i = 0; i < raw.runs.length; i += 2) { cells.fill(raw.runs[i], at, at + raw.runs[i + 1]); at += raw.runs[i + 1]; }
    if (at !== cells.length) throw new Error('Invalid hunt escape map ' + no);
    cache.set(no, { width: raw.width, height: raw.height, tileSize: table.tileSize, cells });
  }
  return cache.get(no)!;
}
/** 0x02110F48 방향 표 (4096 = 1) */
export const ESCAPE_DIRS: readonly (readonly [number, number])[] = [
  [0, -4096], [2633, -3138], [3138, -2633], [4096, 0], [3138, 2633], [2633, 3138],
  [0, 4096], [-2633, 3138], [-3138, 2633], [-4096, 0], [-3138, -2633], [-2633, -3138],
].map(([x, y]) => [x / 4096, y / 4096] as const);
const cellIndex = (grid: HuntEscape, p: HuntPoint) => {
  const x = Math.floor(p.x / grid.tileSize), y = Math.floor(p.y / grid.tileSize);
  return x < 0 || y < 0 || x >= grid.width || y >= grid.height || !Number.isFinite(x + y) ? -1 : y * grid.width + x;
};
export function escapeCellAt(grid: HuntEscape, p: HuntPoint): number {
  const i = cellIndex(grid, p);
  return i < 0 ? -1 : grid.cells[i];
}
/** 0x02111F64: 지도 밖이거나 (칸 − 0x20 비트)가 0x0F·0x8F면 출구 */
export function isEscapeExit(grid: HuntEscape, p: HuntPoint): boolean {
  const v = escapeCellAt(grid, p);
  if (v < 0) return true;
  const w = v & ~0x20;
  return w === 0x0f || w === 0x8f;
}
/** 묶인 디지몬의 달아날 방향(길이 1). 원본은 매 프레임 섞으므로 dt초면 1 − (1 − 비율)^(60·dt)만큼 섞는다 */
export function steerEscape(grid: HuntEscape, p: HuntPoint, v: { x: number; y: number }, dt: number): { x: number; y: number } {
  const cell = escapeCellAt(grid, p);
  const dir = cell < 0 ? undefined : ESCAPE_DIRS[cell & 0x0f];
  let x = v.x, y = v.y;
  if (dir) {
    if (cell & 0x20) { x = dir[0]; y = dir[1]; }
    else {
      const k = 1 - Math.pow(1 - (cell & 0x40 ? 0x59a / 4096 : 0xcd / 4096), 60 * dt);
      x += (dir[0] - x) * k; y += (dir[1] - y) * k;
    }
  }
  const len = Math.hypot(x, y);
  return len > 1e-9 ? { x: x / len, y: y / len } : { x: 0, y: 0 };
}
/**
 * 출구에 닿은 뒤 다시 나타날 곳 (0x02114568~0x02114858). 아무 칸(rand % 너비, rand % 높이)에서 시작해 한 줄씩 차례로 훑어
 * 처음 만난 0x80 칸(시작 칸은 0~102 난수 % 너비·높이). 디지몬이 지도 가장자리가 아니면 가장자리 칸과 자기 칸과 같은 가로줄·세로줄 칸은 건너뛴다. 없으면 제자리.
 * 위치는 원본대로 칸의 왼쪽 위 모서리(칸 × 8). 지도 가장자리라 웹판 발 원이 걸리면 moveOnHuntTerrain이 한 점으로 움직인다.
 */
export function escapeWarpTarget(grid: HuntEscape, rng: () => number, p: HuntPoint): HuntPoint | null {
  const { width: w, height: h, tileSize: t } = grid;
  const cx = Math.floor(p.x / t), cy = Math.floor(p.y / t);
  const inside = cx > 0 && cy > 0 && cx <= w - 1 && cy <= h - 1;
  // 시작 칸 = 난수 흐름(arm9 0x02042668, 0~102) % 너비·높이 → 128칸 지도에서는 0~102 안에서만 시작한다
  let sx = Math.floor(rng() * 103) % w, sy = Math.floor(rng() * 103) % h;
  for (let row = 0; row < h; row++) {
    for (let col = 0; col < w; col++) {
      if (grid.cells[sy * w + sx] & 0x80) {
        const skip = inside && (sx === 0 || sy === 0 || sx === w - 1 || sy === h - 1 || sx === cx || sy === cy);
        if (!skip) return { x: sx * t, y: sy * t };
      }
      sx = sx < w - 1 ? sx + 1 : 0;
    }
    sy = sy < h - 1 ? sy + 1 : 0;
  }
  return null;
}
/** 숨는 시간(0x021148C8): 세대별 30·60·120·240·360·480 × 400 ÷ 60 프레임 → 초 */
const ESCAPE_HIDE_BASE: Record<number, number> = { 1: 30, 2: 60, 3: 120, 4: 240, 5: 360, 6: 480 };
export const ESCAPE_HIDE_SCALE = 400;
export function escapeHideSeconds(speciesId: string): number {
  const base = ESCAPE_HIDE_BASE[getSpecies(speciesId).stage] ?? 0;
  return Math.floor((base * ESCAPE_HIDE_SCALE) / 60) / 60;
}
