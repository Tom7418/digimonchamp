export type Rng = () => number;

/** 시드 고정 난수 (mulberry32). 테스트와 배틀 재현용 */
export function seeded(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const defaultRng: Rng = Math.random;
export const range = (rng: Rng, min: number, max: number) => min + rng() * (max - min);
export const pick = <T>(rng: Rng, items: readonly T[]): T => items[Math.floor(rng() * items.length)];

/**
 * 원작 배틀 난수 (arm9 0x02042668). 배틀 코드는 `mov r0, #0xd8; bl 0x2042668`로 부르는데, 0xd8(216)은 범위가 아니라
 * 난수 줄 번호다. 이 함수는 줄마다 103칸 표(0x020BC8D8)를 차례로 돌며 (줄 오프셋 + 표 값) % 103을 돌려준다(곱셈 0x13E22CBD = ÷103).
 * 그래서 값은 0~102. 작전 표·상태이상 표·크리티컬 표의 끝값이 103인 것(부활α 성공 103 = 항상)과도 맞는다.
 * 예전 웹판은 0~215로 읽어 이동 행동이 절반 넘게 나오고 확률이 반쯤으로 줄어 있었다(2026-12-04 바로잡음).
 */
export const ORIGINAL_ROLL = 103;
export const roll103 = (rng: Rng) => Math.floor(rng() * ORIGINAL_ROLL);
