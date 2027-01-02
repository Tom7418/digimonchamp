// 통신 대전 (웹판): 원작 배틀 메뉴의 통신 대전 칸(모드 +0xC98, overlay9_10 0x21148E4)을 서버 없이 '팀 코드' 교환으로 옮긴다.
// 내 출전 팀을 글자 코드로 내보내고, 친구가 보낸 코드를 붙여넣으면 그 팀과 배틀한다(형규 결정 2026-12-02).
// 상대 팀은 일반 배틀처럼 작전대로 자동으로 싸운다. 친선 경기라 배틀 수·승수·HP·상금·부상은 바뀌지 않는다(웹판 결정).
// 코드는 사람이 손으로 고치지 못하게 하려는 것이 아니라 복사 실수를 잡으려고 검사 값을 붙인다. 값은 종의 범위로 자른다.
import { baseResist, getSpecies, RESIST_ORDER, resistBounds, statBounds, type ResistKey } from './data';
import { PERSONALITIES, STAT_KEYS, type AttackMode, type Digimon, type Personality, type Stats } from './types';
import { entrantOf, type Entrant } from './battle';
import { MEGA_LOG } from './mega-log';
import { CEILING_BONUS, potentialCap } from './stats';
import { CHAMPION_BONUS } from './champion-reward';
import { REGISTRY_STAT_MAX } from './registry';

export const LINK_CODE_PREFIX = 'DCT1-';
export const LINK_MODES: readonly AttackMode[] = ['일반', '지원', '특수'];
export const LINK_TEAM_SIZES: readonly number[] = [1, 2, 3]; // 2마리는 친구 대표 팀(0.77.1)부터
export const LINK_NAME_MAX = 10;

export interface LinkMember { speciesId: string; personality: Personality; mode: AttackMode; stats: Stats; resist: Record<ResistKey, number> }
export interface LinkTeam { tamer: string; members: LinkMember[] }
export type LinkDecode = { ok: true; team: LinkTeam } | { ok: false; error: string };

/** FNV-1a 32비트 → 36진 5자리. 복사하다 글자가 빠지거나 바뀐 것을 잡는다 */
function checksum(text: string) {
  let h = 0x811c9dc5;
  for (const ch of new TextEncoder().encode(text)) h = Math.imul(h ^ ch, 0x01000193) >>> 0;
  return h.toString(36).padStart(7, '0').slice(-5);
}
function toBase64Url(text: string) {
  let bin = '';
  for (const b of new TextEncoder().encode(text)) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function fromBase64Url(code: string) {
  const bin = atob(code.replace(/-/g, '+').replace(/_/g, '/'));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}
const cleanName = (name: string) => String(name ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, LINK_NAME_MAX);

/** 출전 디지몬 → 코드에 담을 값 (일반 배틀과 같은 entrantOf의 능력치·훈련 내성, HP는 가득으로 시작. 프로틴 분노는 담지 않는다) */
export function linkMemberOf(d: Digimon, tamerPercent = 0): LinkMember {
  const e = entrantOf(d, undefined, tamerPercent);
  return { speciesId: e.speciesId, personality: e.personality, mode: e.mode, stats: { ...e.stats }, resist: { ...(e.resist ?? baseResist(e.speciesId)) } };
}

/** 내 팀 → 코드. 한 줄 글자: DCT1-<본문>.<검사 값> */
export function encodeLinkTeam(team: Digimon[], tamer = '', tamerPercent = 0): string {
  if (!LINK_TEAM_SIZES.includes(team.length)) throw new Error('통신 대전 팀은 1~3마리입니다');
  const rows = team.map((d) => linkMemberOf(d, tamerPercent)).map((m) => [m.speciesId, PERSONALITIES.indexOf(m.personality), LINK_MODES.indexOf(m.mode), ...STAT_KEYS.map((k) => Math.round(m.stats[k])), ...RESIST_ORDER.map((k) => Math.round(m.resist[k]))]);
  const body = JSON.stringify([1, cleanName(tamer), rows]);
  return `${LINK_CODE_PREFIX}${toBase64Url(body)}.${checksum(body)}`;
}

/** 값을 종의 범위로 자른다 */
function clampMember(speciesId: string, stats: number[], resist: number[]): Pick<LinkMember, 'stats' | 'resist'> {
  const out = {} as Stats;
  STAT_KEYS.forEach((k, i) => {
    // 개체 잠재력이 다 찬 최대값(종 최대 +10%, 형규 지정 2026-12-18)에 디지에그화 보너스(최대 100번 × 0.25% = 25%)와 챔피언십 우승 보너스(최대 10%)·등록 보너스(최대 10%)·궁극체 이력 보너스(최대 5%)까지 받아들인다
    const { min } = statBounds(speciesId, k), max = potentialCap(statBounds(speciesId, k).max, 1, k);
    const extra = Math.floor((max * (CEILING_BONUS.maxEggs * CEILING_BONUS.perEgg + CHAMPION_BONUS.maxPercent + REGISTRY_STAT_MAX + MEGA_LOG.maxPercent)) / 100);
    out[k] = Math.max(min, Math.min(max + (k === 'hp' ? Math.floor(extra / 10) * 10 : extra), Math.round(Number(stats[i]) || 0)));
  });
  const r = {} as Record<ResistKey, number>;
  RESIST_ORDER.forEach((k, i) => {
    const { min, max } = resistBounds(speciesId, k);
    r[k] = Math.max(min, Math.min(max, Math.round(Number(resist[i]) || 0)));
  });
  return { stats: out, resist: r };
}

/** 코드 → 상대 팀. 앞뒤 공백·줄바꿈과 메신저가 붙이는 글자는 무시한다 */
export function decodeLinkTeam(input: string): LinkDecode {
  const code = String(input ?? '').replace(/\s+/g, '');
  const start = code.indexOf(LINK_CODE_PREFIX);
  if (start < 0) return { ok: false, error: '통신 대전 코드가 아닙니다. DCT1- 로 시작하는 코드를 붙여넣어 주세요.' };
  const m = /^([A-Za-z0-9_-]+)\.([0-9a-z]{5})/.exec(code.slice(start + LINK_CODE_PREFIX.length));
  if (!m) return { ok: false, error: '코드가 잘렸습니다. 처음부터 끝까지 모두 복사했는지 확인해 주세요.' };
  let body: string;
  try { body = fromBase64Url(m[1]); } catch { return { ok: false, error: '코드를 읽을 수 없습니다.' }; }
  if (checksum(body) !== m[2]) return { ok: false, error: '코드 일부가 바뀌었거나 빠졌습니다. 다시 복사해 주세요.' };
  let data: unknown;
  try { data = JSON.parse(body); } catch { return { ok: false, error: '코드를 읽을 수 없습니다.' }; }
  if (!Array.isArray(data) || data[0] !== 1 || !Array.isArray(data[2])) return { ok: false, error: '지원하지 않는 코드 버전입니다. 게임을 새로고침해 주세요.' };
  const rows = data[2] as unknown[];
  if (!LINK_TEAM_SIZES.includes(rows.length)) return { ok: false, error: '팀은 1~3마리여야 합니다.' };
  const members: LinkMember[] = [];
  for (const row of rows) {
    if (!Array.isArray(row) || row.length !== 3 + STAT_KEYS.length + RESIST_ORDER.length) return { ok: false, error: '코드 안의 디지몬 정보가 잘못되었습니다.' };
    const [speciesId, p, mode] = row as [string, number, number];
    try { getSpecies(String(speciesId)); } catch { return { ok: false, error: `이 게임에 없는 디지몬입니다: ${String(speciesId).slice(0, 20)}. 게임을 새로고침해 주세요.` }; }
    const personality = PERSONALITIES[p as number] ?? '솔직';
    const tactic = LINK_MODES[mode as number] ?? '일반';
    members.push({ speciesId: getSpecies(String(speciesId)).id, personality, mode: tactic, ...clampMember(String(speciesId), row.slice(3, 9) as number[], row.slice(9) as number[]) });
  }
  return { ok: true, team: { tamer: cleanName(String(data[1] ?? '')) || '이름 없는 테이머', members } };
}

/** 상대 팀 → 배틀 참가자 (HP 가득으로 시작) */
export const linkEntrants = (team: LinkTeam): Entrant[] => team.members.map((m) => ({ speciesId: m.speciesId, stats: { ...m.stats }, personality: m.personality, mode: m.mode, resist: { ...m.resist } }));

/** 내 쪽도 친선 경기라 HP 가득으로 시작한다 (일반 배틀은 현재 HP) */
export const linkOwnEntrant = (d: Digimon, tamerPercent = 0): Entrant => ({ ...entrantOf(d, undefined, tamerPercent), hp: undefined });
