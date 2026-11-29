import gates from '../data/hunt-gates.json';

/**
 * 사냥터 선택 지구본의 해 방향과 사냥터별 밤낮 (원본 overlay12).
 * - 해 방향 각도(65536 = 한 바퀴): ((시 − 7) ÷ 15) × 65536 + 0x6000. 시는 게임 시각의 '시'(분 ÷ 60, 24로 나눈 나머지).
 *   0x0210FD30(지구본 밤 질감)과 0x0211075C(사냥터 밤 판정)가 같은 식을 쓴다.
 * - 사냥터 밤 판정 0x02110730: 사냥터 방향의 y를 0으로 두고, Y축 회전 행렬로 돌린 (0,0,1) = (sin θ, 0, cos θ)와
 *   내적이 0보다 작으면 밤. 출발할 때(0x02111E98) 한 번 정해 밤 지도와 밤 출현에 쓴다.
 * 사냥터 방향은 tools/extract_hunt_globe.py가 지구본 모델 노드에서 뽑은 src/data/hunt-gates.json.
 */
const GATES = gates as Record<string, number[]>;

/** 해 방향 각도. 65536이 한 바퀴 */
export function globeSunAngle(hour: number): number {
  const a = Math.round(((hour - 7) / 15) * 65536) + 0x6000;
  return ((a % 65536) + 65536) % 65536;
}

/** 이 시각에 이 사냥터가 밤인지. 지구본 자료가 없는 사냥터는 낮 */
export function huntNightAt(field: string, hour: number): boolean {
  const v = GATES[field];
  if (!v) return false;
  const t = (globeSunAngle(hour) / 65536) * Math.PI * 2;
  return Math.sin(t) * v[0] + Math.cos(t) * v[2] < 0;
}
