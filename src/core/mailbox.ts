/**
 * 받은 메일 보관함 (웹판 기능, 형규 지정 2026-12-24).
 * 원작은 메일을 읽으면 사라지지만, 웹판은 읽은 원작 메일(도움말·계절·안내·소식·선물·배틀 신청)을 번호로 남겨
 * '메일함' 단추로 다시 볼 수 있게 한다. 글은 저장하지 않고 번호로 events.ts의 원작 글을 다시 만든다.
 * 같은 번호는 한 통만 남긴다(가장 최근에 받은 때로). 경기 엔트리 안내·매입 제안처럼 날마다 바뀌는 글은 넣지 않는다.
 */
import { DAYS_PER_SEASON, MIN_PER_DAY } from './data';
import type { MailLogEntry, SaveData } from './types';

// 원작 이벤트 번호 구간 (events.ts와 같은 값 — events.ts가 여기서 가져간다)
export const TIP_FIRST = 0x03, TIP_LAST = 0x41, SEASON_TIP_FIRST = 0x42, SEASON_TIP_LAST = 0x51;
export const TUTORIAL_FIRST = 0x52, TUTORIAL_LAST = 0x56;
export const SCENE_FIRST = 0x57, SCENE_LAST = 0x5d;
/** 보관함 최대 통수 (번호마다 한 통이라 원작 메일 수보다 넉넉하다) */
export const MAIL_LOG_MAX = 400;

export type MailKind = 'tip' | 'season' | 'guide' | 'news' | 'gift' | 'battle';
export const MAIL_KIND_LABEL: Record<MailKind, string> = {
  tip: '테이머 도움말', season: '계절 소식', guide: '안내', news: '소식', gift: '선물', battle: '배틀 신청',
};
/** 메일 번호의 종류 (원본 이벤트 표 구간) */
export function mailKind(id: number): MailKind {
  if (id >= TIP_FIRST && id <= TIP_LAST) return 'tip';
  if (id >= SEASON_TIP_FIRST && id <= SEASON_TIP_LAST) return 'season';
  if ((id >= TUTORIAL_FIRST && id <= SCENE_LAST) || id >= 0x200) return 'guide';
  if (id >= 0x75 && id <= 0x78) return 'gift';
  if (id >= 0x7b && id <= 0xae) return 'battle';
  return 'news'; // 0xAF~ 어머니 소식·찾아낸 것
}
/** 종류별로 모을 수 있는 원작 메일 수 (도움말·계절만 차례가 정해져 있다) */
export const MAIL_KIND_TOTAL: Partial<Record<MailKind, number>> = {
  tip: TIP_LAST - TIP_FIRST + 1,
  season: SEASON_TIP_LAST - SEASON_TIP_FIRST + 1,
};

/** 메일을 읽었을 때 보관함에 넣는다. name은 글의 [5] 자리 디지몬 이름 */
export function archiveMail(save: SaveData, id: number, name?: string): SaveData {
  const rest = (save.mailLog ?? []).filter((e) => e.id !== id);
  const entry: MailLogEntry = name === undefined ? { id, at: save.clock } : { id, at: save.clock, name };
  return { ...save, mailLog: [...rest, entry].slice(-MAIL_LOG_MAX) };
}

/**
 * 보관함이 생기기 전 저장: 이미 받은 것이 확실한 메일만 채운다(받은 때는 모름 → at null).
 * - 도움말: 다음 차례(tipMail) 앞 번호는 모두 보냈다 (rollMorningMail은 보낼 때만 차례를 올린다)
 * - 처음 한 번 안내: tutorialMails에 보낸 번호가 남아 있다
 * - 계절: 둘째 계절부터 계절 첫날 아침마다 (첫 계절은 새 게임 시작이라 아침이 오지 않는다)
 * 소식·선물·배틀 신청은 기록이 없어 채우지 않는다.
 */
export function seedMailLog(save: Pick<SaveData, 'tipMail' | 'tutorialMails' | 'clock'>): MailLogEntry[] {
  const out: MailLogEntry[] = [];
  const dayIndex = Math.floor((save.clock ?? 0) / MIN_PER_DAY);
  const seasons = Math.floor(dayIndex / DAYS_PER_SEASON); // 지금까지 맞은 새 계절 수
  for (let k = 1; k <= seasons && SEASON_TIP_FIRST + k <= SEASON_TIP_LAST; k++) out.push({ id: SEASON_TIP_FIRST + k, at: null });
  for (let id = TIP_FIRST; id < Math.min(save.tipMail ?? TIP_FIRST, TIP_LAST + 1); id++) out.push({ id, at: null });
  for (const id of save.tutorialMails ?? []) if (!out.some((e) => e.id === id)) out.push({ id, at: null });
  return out;
}
