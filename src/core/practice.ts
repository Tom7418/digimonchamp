// 연습 배틀 (원작 배틀 메뉴의 모드 5, txt_list 1815): 내 디지몬을 두 팀(블루·레드, txt 667·668)으로 나누어 싸운다. 경기장도 고른다.
// 원작은 상금이 없고 배틀 횟수·승률에는 들어가지만, 웹판은 횟수·승률·HP·상태 모두 남기지 않는다(형규 지정 2027-01-02).
import { entrantOf, type Entrant } from './battle';
import type { Digimon } from './types';

export const PRACTICE_TEAMS = ['블루', '레드'] as const;
export const PRACTICE_MAX = 3;
/** 연습 배틀 출전: HP 가득으로 시작하고, 먹은 프로틴의 분노는 쓰지 않는다(쓴 것으로 치지 않으므로) */
export const practiceEntrants = (team: Digimon[], tamerPercent = 0): Entrant[] =>
  team.map((d) => { const { rageSeconds: _r, ...e } = entrantOf(d, undefined, tamerPercent); return { ...e, hp: undefined }; });
/** 두 팀을 정했는지. 문제가 없으면 빈 글 */
export function practiceProblem(blue: readonly number[], red: readonly number[]): string {
  if (!blue.length || !red.length) return '블루팀과 레드팀에 디지몬을 한 마리 이상씩 넣어 주세요.';
  if (blue.length > PRACTICE_MAX || red.length > PRACTICE_MAX) return `한 팀은 ${PRACTICE_MAX}마리까지예요.`;
  return new Set([...blue, ...red]).size === blue.length + red.length ? '' : '같은 디지몬을 두 번 넣을 수 없어요.';
}
