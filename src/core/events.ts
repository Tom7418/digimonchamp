/**
 * 원본 메일 이벤트 중 근거가 확실한 것만 옮긴다 (src/data/events.txt, docs/design.md '원본 메일 이벤트·선물 표').
 * 지금은 랭크 업 때 사장이 보내는 먹이 선물 4통:
 * - 예약: 결과 화면 overlay9_8 0x2111978. 새 랭크 번호 2·4·6·8(레드·브론즈·골드·챔프)이면 이벤트 0x75~0x78
 * - 선물: 선물 표 0x020F00B8 31~34번, 종류 5(사육장 먹이) 값 1·4·2·3
 * - 먹이: 육성 화면 overlay9_18 0x21108C4가 지금 케이지에 놓는다. 값 1 큰 고기1, 2 큰 고기3,
 *   3 큰 고기·케이크·큰 고기·케이크·큰 고기, 4 케이크1 (먹이 종류 2 = 큰 고기, 3 = 케이크)
 * 메일 본문은 원작 글(src/data/mail-text.txt, tools/extract_mail_text.py)을 그대로 쓴다 — 형규 결정 2026-12-17.
 */
import eventsRaw from '../data/events.txt?raw';
import mailTextRaw from '../data/mail-text.txt?raw';
import { npcTeam } from './battle';
import { dateOf, getSpecies, originalSpecies, OFFICIAL_NAMES } from './data';
import { explain, maxStageForRank } from './evolution';
import { MONEY_MAX, hasFreeTicket, tamerRank } from './titles';
import { DEX_ORDER, dexComplete } from './dex';
import { addCareItem } from './care';
import { farmHungry } from './farm-behavior';
import { archiveMail, mailKind, MAIL_KIND_LABEL, SCENE_FIRST, SCENE_LAST, SEASON_TIP_FIRST, SEASON_TIP_LAST, TIP_FIRST, TIP_LAST, TUTORIAL_FIRST, TUTORIAL_LAST, type MailKind } from './mailbox';
import type { Cond, SaveData } from './types';
export { TIP_FIRST, TIP_LAST, SEASON_TIP_FIRST, SEASON_TIP_LAST, TUTORIAL_FIRST, TUTORIAL_LAST, SCENE_FIRST, SCENE_LAST };

export type GiftFood = 'big' | 'cake';
export interface MailEvent {
  id: number;
  from: string;
  text: string;
  foods: GiftFood[];
  /** 배틀 신청 (선물 종류 1): 상대 팀 번호(팀 표)와 상금 */
  battle?: { team: number; prize: number; name: string };
}
// 원본 이벤트 표·선물 표 (tools/extract_events.py)
const EVENT_ROWS = new Map<number, { from: string; text: number; gift: number }>();
const GIFT_ROWS = new Map<number, { kind: number; value: number; value2: number; text: number }>();
for (const line of eventsRaw.split(/\r?\n/)) {
  const f = line.split('|');
  if (f[0] === 'event') EVENT_ROWS.set(+f[1], { from: f[2], text: +f[3], gift: +f[6] });
  else if (f[0] === 'gift') GIFT_ROWS.set(+f[1], { kind: +f[2], value: +f[3], value2: +f[4], text: +f[5] });
}
// ---------- 원작 메일 글 (root/ui/txt/mail_text_txt.dat → src/data/mail-text.txt) ----------
const MAIL_TEXT = new Map<number, string>();
for (const line of mailTextRaw.split(/\r?\n/)) {
  const m = /^(\d+)\|(.*)$/.exec(line);
  // '\n' = 줄바꿈. 172번의 '\\n'은 원작 오타라 같은 줄바꿈으로 본다
  if (m) MAIL_TEXT.set(+m[1], m[2].replace(/\\\\n/g, '\n').replace(/\\n/g, '\n'));
}
// 원작 글 속 디지몬 이름도 웹판 화면 이름으로 (예: 산몬 → 썬몬). 긴 이름부터 바꾼다
const NAME_FIX = Object.entries(OFFICIAL_NAMES).sort((a, b) => b[0].length - a[0].length);
/** 원작 메일 글. [5] = 디지몬 이름, [4] = 숫자(가격·비트) — 원작 0x0207DAAC가 채우는 자리 */
export function mailText(no: number, args: { name?: string; num?: number } = {}): string {
  let t = MAIL_TEXT.get(no) ?? '';
  for (const [from, to] of NAME_FIX) if (t.includes(from)) t = t.split(from).join(to);
  if (args.name !== undefined) t = t.split('[5]').join(args.name);
  if (args.num !== undefined) t = t.split('[4]').join(args.num.toLocaleString('ko-KR'));
  return t;
}
/** 이벤트의 원작 본문. 선물이 있고 받을 때 글이 있으면(배틀 신청 제외) 한 줄 띄우고 덧붙인다 */
export function eventText(id: number, args: { name?: string; num?: number } = {}): string {
  const e = EVENT_ROWS.get(id);
  if (!e) return '';
  const g = GIFT_ROWS.get(e.gift);
  const body = mailText(e.text, args);
  if (!g || g.kind === 1 || !(g.text >= 0) || !MAIL_TEXT.has(g.text)) return body;
  return `${body}\n\n${mailText(g.text, { ...args, num: g.kind === 4 ? g.value : args.num })}`;
}
/** 배틀 신청 메일 (이벤트 0x7B~0xAE, 선물 종류 1). 본문은 원작 글 */
function battleEvent(id: number): MailEvent | undefined {
  const e = EVENT_ROWS.get(id), g = e && GIFT_ROWS.get(e.gift);
  const team = g?.kind === 1 ? npcTeam(g.value) : null;
  if (!e || !g || !team) return undefined;
  const text = eventText(id);
  return { id, from: e.from, text, foods: [], battle: { team: g.value, prize: g.value2, name: team.name } };
}
// ---------- 사장 배틀 (팀 151 「디지털 아리나」, 상금 400,000 — 선물 표 85번) ----------
/**
 * 0xAD 첫 신청: 챔피언십 본선 마지막 경기를 이긴 결과 화면(overlay9_19 0x21120AC — 모드 0·본선·마지막 경기 +0x1F208,
 * 결과 4 = 승리)에서 +0x11C가 0이면 +0x11C와 +0x124를 켜고, 육성 화면(overlay9_18 0x21211B8)이 +0x124를 보고 메일을 넣는다.
 * 0xAE 재도전: +0x11C가 켜져 있고 +0x120이 0이며, 계절 첫날(날 % 8 == 0) 12:00 정각이면(0x21211D8~0x212122C) 보낸다.
 */
export const BOSS_INTRO_MAIL = 0xad;
export const BOSS_REMATCH_MAIL = 0xae;
export const BOSS_TEAM = 151;
/**
 * 매시 정각과 배틀이 끝난 뒤에 부른다. 챔피언이 되면 첫 신청, 그 뒤로 계절 첫날 12시마다 재도전.
 * 원작처럼 사장을 이긴 뒤에도 계속 온다(형규 지정 2026-12-25): 원작 코드에는 +0x120을 켜는 곳이 없다(세이브 복원 arm9 0x206A360뿐).
 */
export function rollBossMail(save: SaveData): SaveData {
  if (!save.champion) return save;
  if ((save.pendingMails ?? []).length >= 4) return save;
  if (!save.bossIntro) return queueMails({ ...save, bossIntro: true }, [BOSS_INTRO_MAIL]);
  const d = dateOf(save.clock);
  if (d.day !== 1 || d.hour !== 12 || d.minute !== 0) return save;
  if ((save.pendingMails ?? []).includes(BOSS_REMATCH_MAIL) || save.challenge?.team === BOSS_TEAM) return save;
  return queueMails(save, [BOSS_REMATCH_MAIL]);
}
/** 배틀 신청 상대를 이겼을 때. 사장 팀이면 이긴 기록만 남긴다(원작처럼 재도전 메일은 계속 온다) */
export function rivalBeaten(save: SaveData, team: number): SaveData {
  return team === BOSS_TEAM ? { ...save, bossBeaten: true } : save;
}

/** 웹판 랭크 번호(1 그린 ~ 10 마스터) → 이벤트. 원본 랭크 번호는 웹판보다 1 작다 */
export const RANK_UP_MAIL: Record<number, MailEvent> = {
  3: { id: 0x75, from: '사장', text: eventText(0x75), foods: ['big'] },
  5: { id: 0x76, from: '사장', text: eventText(0x76), foods: ['cake'] },
  7: { id: 0x77, from: '사장', text: eventText(0x77), foods: ['big', 'big', 'big'] },
  9: { id: 0x78, from: '사장', text: eventText(0x78), foods: ['big', 'cake', 'big', 'cake', 'big'] },
};
/** save를 주면 [5] 자리에 메일을 예약할 때 고른 디지몬 이름(save.mailNames)을 넣는다 */
export const mailEvent = (id: number, save?: SaveData): MailEvent | undefined =>
  Object.values(RANK_UP_MAIL).find((e) => e.id === id) ?? battleEvent(id) ?? morningEvent(id, save?.mailNames?.[id]) ?? tipEvent(id) ?? webEvent(id) ?? hintEvent(id, save?.mailNames?.[id]);

// ---------- 웹판 안내 메일 (원작에 없는 웹판 규칙을 알려 주는 글, 번호는 원본 이벤트 표 밖 0x200부터) ----------
export const WEB_MAIL = {
  /** 처음 디지에그화 안내(원작 0x59) 다음에 한 번: 디지에그화로 좋아지는 점 (형규 지정 2026-12-20) */ eggBonus: 0x200,
} as const;
const WEB_MAIL_TEXT: Record<number, string> = {
  [WEB_MAIL.eggBonus]: [
    '디지에그가 되면 이런 점이 좋아집니다.',
    '・디지에그가 될 때마다 능력치가 0.25%씩 늘 더 붙습니다. (100번이면 25%)',
    '・디지에그가 된 횟수가 많을수록 새로 태어나거나 진화할 때 처음 능력치가 높아집니다.',
    '・이전에 훈련한 몫의 일부가 다음 모습으로 이어집니다.',
    '・전에 거쳤던 모습을 기억해서, 같은 루트로 진화시키기 쉽습니다.',
    '단, 배틀 횟수는 0부터 다시 셉니다. 다음에도 디지에그가 되려면 배틀을 10번 이상 해야 합니다.',
  ].join('\n'),
};
function webEvent(id: number): MailEvent | undefined {
  const text = WEB_MAIL_TEXT[id];
  return text ? { id, from: '안내', text, foods: [] } : undefined;
}

// ---------- 아침 메일: 어머니 소식·디지몬이 찾아낸 것 (원본 overlay9_18 0x21120E4 → 0x2129944) ----------
/**
 * 새 날 아침, 계절 첫날이 아니면 4%(100면 주사위가 25의 배수 — 0x211215C)로 21가지 중 하나:
 * 0~9 어머니 소식 0xAF~0xB8(글만), 10~20 '디지몬이 무언가를 찾아냄' 0xB9~0xC3
 * (5·10·100·500·5,000비트, 프로틴·약·상처약 1개씩 두 벌). 나머지 날은 차례대로 보내는 도움말 메일(3~0x41)과
 * 계절 첫날 메일(0x42~0x51) — 아래 '아침 도움말·계절 메일'(2026-12-03부터 웹판 글로 보냄).
 * 확인했지만 미적용: '찾아냄' 때 무작위 디지몬 +0x2C 칸 변화(0x207DAAC 인자 1·5), 생일 메일 0xC5~0xC7(생일 설정이 없음).
 */
export type MailItem = 'pills' | 'medicine' | 'salve';
/** 선물 종류 3의 아이템 번호 → 웹판 재고 (1 프로틴, 3 약, 2 상처약 — 받을 때 글 202·203·204) */
const GIFT_ITEM: Record<number, { key: MailItem; name: string }> = { 1: { key: 'pills', name: '알약(프로틴)' }, 3: { key: 'medicine', name: '약' }, 2: { key: 'salve', name: '상처약' } };
export interface MorningGift { bits?: number; item?: { key: MailItem; name: string; count: number } }
function morningEvent(id: number, name = '디지몬'): (MailEvent & { gift?: MorningGift }) | undefined {
  if (id >= 0xaf && id <= 0xb8) return { id, from: '어머니', text: eventText(id), foods: [] };
  if (id < 0xb9 || id > 0xc3) return undefined;
  const e = EVENT_ROWS.get(id), g = e && GIFT_ROWS.get(e.gift);
  if (!g) return undefined;
  const gift: MorningGift = g.kind === 4 ? { bits: g.value } : g.kind === 3 && GIFT_ITEM[g.value] ? { item: { ...GIFT_ITEM[g.value], count: g.value2 || 1 } } : {};
  return { id, from: '안내', text: eventText(id, { name }), foods: [], gift };
}
// ---------- 아침 도움말·계절 메일 (원본 overlay9_18 0x21120E4, 웹판 글 src/data/tip-mails.txt) ----------
/**
 * 원작은 4% 갈래가 아닌 아침마다 '베테랑 테이머'의 도움말을 차례로 한 통(이벤트 0x03~0x41, 테이머 +0xAEC 차례),
 * 계절 첫날에는 계절 메일(0x42 + 연차×4 + 계절, 0x51 = 4년차 겨울까지)을 보낸다. 웹판도 같은 순서·번호·원작 글
 * (2026-12-03 웹판 글로 시작, 2026-12-17 형규 결정으로 원작 글). 다 보낸 뒤에는 도움말이 오지 않는다.
 */
/**
 * 장면이 끝날 때 처음 한 번만 오는 안내 (원본 overlay9_18, 보낸 표시는 테이머 +0xF0~+0x108).
 * 메일함이 차 있으면 보내지 않고 다음에 같은 장면이 오면 다시 본다(원본 0x21298FC).
 * 0x5A·0x5B는 육성 화면 매 프레임(0x21297AC~). 0x5D(케이지에서 도망)는 원작에서도 도망 표시(+0x45B)를 켜는 코드가 없어 오지 않는다.
 */
export const SCENE_MAIL = {
  /** 진화 연출 끝 (0x211A9D0) */ evolved: 0x57,
  /** 로스트 장면 (0x211A7C0) */ lost: 0x58,
  /** 디지에그화 장면 (0x211A710) */ egg: 0x59,
  /** 프리 티켓 (+0xEE0, 0x21297D0) */ freeTicket: 0x5a,
  /** 디지몬 컴플리트 (+0xEDC, 0x21297FC) */ complete: 0x5b,
  /** 용량 오버로 진화 못 함 (0x2116584) */ capacity: 0x5c,
  /** 케이지에서 도망 (0x211A794, 원작에서도 쓰이지 않음) */ escaped: 0x5d,
} as const;
/** 글만 있는 메일: 도움말 0x03~0x41, 계절 0x42~0x51, 처음 한 번 안내 0x52~0x5D */
function tipEvent(id: number): MailEvent | undefined {
  if (id < TIP_FIRST || id > SCENE_LAST) return undefined;
  const text = eventText(id);
  return text ? { id, from: EVENT_ROWS.get(id)?.from ?? '베테랑 테이머', text, foods: [] } : undefined;
}
/**
 * 새 날 아침에 부른다. dayOfSeason은 1부터, date는 그날의 연차(1부터)·계절(0 봄).
 * 계절 첫날 → 계절 메일(4년차까지) / 그 밖의 날 → 4%로 어머니 소식·찾아낸 것, 아니면 다음 도움말
 */
export function rollMorningMail(save: SaveData, dayOfSeason: number, rng: () => number, date?: { year: number; season: number }): SaveData {
  if ((save.pendingMails ?? []).length >= 4) return save;
  if (dayOfSeason === 1) {
    const id = date ? SEASON_TIP_FIRST + (date.year - 1) * 4 + date.season : -1;
    return id >= SEASON_TIP_FIRST && id <= SEASON_TIP_LAST ? queueMails(save, [id]) : save;
  }
  if (Math.floor(rng() * 100) % 25 === 0) {
    const id = 0xaf + Math.floor(rng() * 21);
    if (id < 0xb9) return queueMails(save, [id]);
    // 찾아냄(0xB9~): 무작위 디지몬 이름을 [5]에 (원본 0x2129944 — 디지몬이 없으면 메일 없음)
    const mons = save.digimon.filter((d) => !d.isEgg);
    if (!mons.length) return save;
    const who = mons[Math.floor(rng() * mons.length)];
    return queueMails({ ...save, mailNames: { ...save.mailNames, [id]: getSpecies(who.speciesId).name } }, [id]);
  }
  const next = save.tipMail ?? TIP_FIRST;
  if (next > TIP_LAST) return save;
  return queueMails({ ...save, tipMail: next + 1 }, [next]);
}

// ---------- 처음 한 번만 오는 안내 메일 (원본 overlay9_18 0x212961C) ----------
/**
 * 육성 화면에서 매 프레임(0x2128F58 → 메일 창이 없고 메일함이 차지 않았을 때) 디지몬을 차례로 보며 처음 맞는 것 하나만 보낸다.
 * 디지몬마다 0x52 배고픔(배우 +0x418 = 배 칸 2 이하) → 0x53 스트레스 90 이상(+0x404) → 0x54 병(+0x138)
 * → 0x55 부상(+0x134) → 0x56 빈사(+0x13C) 순으로, 아직 보내지 않은(상태 +0xDC~+0xEC) 것이 있으면 보내고 끝.
 * 다섯 통을 다 보내면 +0xD8을 켜 더 보지 않는다. 메일은 '안내'가 보내는 원작 글 95~99.
 */
export function rollTutorialMail(save: SaveData): SaveData {
  const sent = save.tutorialMails ?? [];
  if ((save.pendingMails ?? []).length >= 4) return save;
  if (sent.filter((id) => id >= TUTORIAL_FIRST && id <= TUTORIAL_LAST).length < TUTORIAL_LAST - TUTORIAL_FIRST + 1) {
    for (const d of save.digimon) {
      if (d.isEgg) continue;
      const states = [farmHungry(d), (d.stress ?? 0) >= 90, d.sick, d.injured, !!d.dying];
      const k = states.findIndex((on, i) => on && !sent.includes(TUTORIAL_FIRST + i));
      if (k >= 0) return queueMails({ ...save, tutorialMails: [...sent, TUTORIAL_FIRST + k] }, [TUTORIAL_FIRST + k]);
    }
  }
  // 같은 함수 끝(0x21297AC~): 프리 티켓을 얻었으면 0x5A, 디지몬 컴플리트(원본 216종 등록 + 골드 랭크 이상, ARM9 0x206A27C)면 0x5B
  // 웹판: 처음 디지에그화 안내(0x59)를 보낸 뒤 한 번, 디지에그화 보너스 안내. 메일함이 차 있으면 자리가 날 때 보낸다
  if (sent.includes(SCENE_MAIL.egg) && !sent.includes(WEB_MAIL.eggBonus))
    return queueMails({ ...save, tutorialMails: [...sent, WEB_MAIL.eggBonus] }, [WEB_MAIL.eggBonus]);
  if (hasFreeTicket(save)) { const t = sceneMail(save, SCENE_MAIL.freeTicket); if (t !== save) return t; }
  if (tamerRank(save) >= 7 && dexComplete(save)) return sceneMail(save, SCENE_MAIL.complete);
  return save;
}
/** 장면 안내 한 통: 아직 안 보냈고 메일함(4통)에 자리가 있으면 보낸다 */
export function sceneMail(save: SaveData, id: number): SaveData {
  const sent = save.tutorialMails ?? [];
  if (id < SCENE_FIRST || id > SCENE_LAST || sent.includes(id) || (save.pendingMails ?? []).length >= 4) return save;
  return queueMails({ ...save, tutorialMails: [...sent, id] }, [id]);
}
/** 육성 사건이 어떤 장면 안내로 이어지는지 (진화 0x57은 연출이 끝날 때 화면이 따로 보낸다) */
export function sceneMailOf(e: { type: string; reason?: string }): number | undefined {
  if (e.type === 'lost') return SCENE_MAIL.lost;
  if (e.type === 'egg') return SCENE_MAIL.egg;
  if (e.type === 'blocked' && e.reason === 'capacity') return SCENE_MAIL.capacity;
  return undefined;
}

// ---------- 궁극체 진화 힌트 편지 (원본 overlay18 0x2116914, 글 mail_text 230~280) ----------
/**
 * 원작은 완전체가 유대로 수명이 늘 때 베테랑 테이머가 궁극체 길을 편지로 알려 준다. 숫자는 배틀 횟수만 적는다.
 * 웹판은 진화 조건이 원작과 달라 원작 글을 쓰지 않고, 지금 진화표(evolutions.txt)에서 글을 만든다 (형규 지정 2027-01-02 '고쳐서 넣어').
 * 길이 여럿이면 지금 가장 가까운 길 하나. 번호 = HINT_FIRST + 도감 순서 × 8 + 갈래 번호라 보관함에서도 같은 글이 나온다.
 */
export const HINT_FIRST = 0x1000;
const HINT_SLOTS = 8;
const objectOf = (w: string) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return c >= 0 && c % 28 ? '을' : '를'; };
const withOf = (w: string) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return c >= 0 && c % 28 ? '과' : '와'; };
/** 조건 → 편지 글 (진화체 이름과 수치는 적지 않는다) */
export function hintText(name: string, cond: Cond): string {
  const list = (words: string[]) => words.map((w, i) => (i < words.length - 1 ? `${w}${withOf(w)} ` : `${w}${objectOf(w)}`)).join('');
  const lines = [`${name}(은)는 궁극체로`, '진화할 것 같다!'];
  if (cond.eggs) lines.push(cond.eggs > 1 ? '디지에그화를 반복해라!' : '디지에그화 시켜라!');
  const ap = Object.keys(cond.ap ?? {});
  if (ap.length) lines.push(`${list(ap)} 상승시켜라!`);
  const resist = Object.keys(cond.resist ?? {});
  if (resist.length) lines.push(`${list(resist.map((r) => `${r} 내성`))} 훈련으로 길러라!`);
  if (cond.battles) lines.push(`배틀${lines.length > 2 ? '도' : '이'} ${cond.battles}회 필요하다!`);
  if (cond.winRate) lines.push(cond.winRate > 50 ? '배틀에서 계속 승리하라!' : '배틀의 절반은 이겨야 한다!');
  return lines.join('\n');
}
function hintEvent(id: number, name?: string): MailEvent | undefined {
  const n = id - HINT_FIRST, species = n >= 0 ? DEX_ORDER[Math.floor(n / HINT_SLOTS)] : undefined;
  const evo = species ? getSpecies(species).evos[n % HINT_SLOTS] : undefined;
  if (!species || !evo) return undefined;
  return { id, from: '베테랑 테이머', text: hintText(name ?? getSpecies(species).name, evo.cond), foods: [] };
}
/** 수명이 늘어난 완전체의 힌트 편지를 보낸다. 원작처럼 메일함이 비어 있을 때만. 궁극체 길이 없거나 시간 진화뿐이면 보내지 않는다 */
export function queueHintMail(save: SaveData, uid: number): SaveData {
  const d = save.digimon.find((x) => x.uid === uid);
  if (!d || d.isEgg || (save.pendingMails ?? []).length) return save;
  const sp = getSpecies(d.speciesId);
  if (sp.stage !== 5) return save;
  let best = -1, score = -1;
  sp.evos.slice(0, HINT_SLOTS).forEach((evo, i) => {
    if (evo.cond.time || getSpecies(evo.to).stage !== 6) return;
    const checks = explain(d, evo.cond), s = checks.filter((c) => c.met).length / Math.max(1, checks.length);
    if (s > score) { score = s; best = i; }
  });
  const no = DEX_ORDER.indexOf(sp.id);
  if (best < 0 || no < 0) return save;
  const id = HINT_FIRST + no * HINT_SLOTS + best;
  return queueMails({ ...save, mailNames: { ...save.mailNames, [id]: d.nick || sp.name } }, [id]);
}

/** 랭크가 before → after로 올랐을 때 새로 예약할 이벤트 번호 */
export function rankUpMails(before: number, after: number): number[] {
  const out: number[] = [];
  for (let r = before + 1; r <= after; r++) if (RANK_UP_MAIL[r]) out.push(RANK_UP_MAIL[r].id);
  return out;
}
/** 이벤트를 메일함에 예약한다 (원작 메일함은 4통까지, 0x0208B43C) */
export function queueMails(save: SaveData, ids: number[]): SaveData {
  if (!ids.length) return save;
  return { ...save, pendingMails: [...(save.pendingMails ?? []), ...ids].slice(0, 4) };
}
/**
 * 메일을 읽으면 선물을 받는다. 먹이 선물은 고기 재고에 더하고(큰 고기 2개분, 케이크 1개분),
 * 화면이 같은 수의 바닥 먹이를 케이지에 놓는다. 케이크는 원본 먹는 코드(overlay9_18 0x211BC04)에 따로 갈래가 없어 고기와 같다.
 */
export function openMail(save: SaveData, id: number): { save: SaveData; event?: MailEvent } {
  const queue = save.pendingMails ?? [];
  const at = queue.indexOf(id);
  if (at < 0) return { save };
  const event = mailEvent(id, save);
  const rest = queue.filter((_, i) => i !== at);
  // 웹판 메일함: 읽은 원작 메일을 번호로 남긴다 (mailbox.ts). 글이 없는 번호는 남기지 않는다
  if (event) save = archiveMail(save, id, save.mailNames?.[id]);
  if (save.mailNames?.[id] !== undefined) {
    const { [id]: _used, ...names } = save.mailNames;
    save = { ...save, mailNames: names };
  }
  if (!event) return { save: { ...save, pendingMails: rest } };
  const units = event.foods.reduce((n, f) => n + (f === 'big' ? 2 : 1), 0);
  let next: SaveData = { ...save, pendingMails: rest, meat: save.meat + units };
  const gift = (event as MailEvent & { gift?: MorningGift }).gift;
  if (gift?.bits) next = { ...next, bits: Math.min(MONEY_MAX, next.bits + gift.bits) };
  if (gift?.item) next = addCareItem(next, gift.item.key, gift.item.count);
  return { save: next, event };
}

export interface ArchivedMail { id: number; from: string; text: string; at: number | null; kind: MailKind; kindLabel: string }
/** 메일함 목록 (최근에 받은 것부터). 글은 원작 글을 번호로 다시 만든다 */
export function mailArchive(save: SaveData): ArchivedMail[] {
  const out: ArchivedMail[] = [];
  for (const e of save.mailLog ?? []) {
    const ev = mailEvent(e.id, e.name === undefined ? undefined : { ...save, mailNames: { [e.id]: e.name } });
    if (!ev?.text) continue;
    const kind = mailKind(e.id);
    out.push({ id: e.id, from: ev.from, text: ev.text, at: e.at, kind, kindLabel: MAIL_KIND_LABEL[kind] });
  }
  return out.reverse();
}

// ---------- 라이벌 배틀 신청 (원본 overlay9_18 0x2129450) ----------
/**
 * 13~18시 정각마다(쿨타임 +0x1C, 20분마다 1 감소) 메일함이 차 있지 않으면 굴린다.
 * 라이벌 k = 0~4(철수·영희·오타틱 테이머·배틀왕·부자 누님)를 고르고 100면 주사위가 20의 배수(5%)이며,
 * 지금 랭크의 진화 한도(랭크 표 +24) 세대 이상인 디지몬이 있으면 이벤트 0x7B + 10k + 랭크 번호(0~9) 메일.
 * 그래서 처음 키운 디지몬이 성장기가 되는 무렵(보통 봄 6일째쯤, 그린 랭크)부터 온다. 사냥으로 그 세대를 잡으면 더 일찍 온다.
 * 메일을 열면 '도전을 받겠습니까?' → 상대는 팀 표 101~150, 상금은 선물 표 값2 (arm9 0x0208B8A8).
 */
// 원본 13~18시(0x2129470: 시 > 12 && 시 <= 18). 2026-12-19 한때 15~18시로 옮겼다가 형규 지정으로 같은 날 원작대로 되돌림
export const RIVAL_HOURS = [13, 14, 15, 16, 17, 18];
export function rollRivalChallenge(save: SaveData, hour: number, rng: () => number): SaveData {
  if (!RIVAL_HOURS.includes(hour) || (save.pendingMails ?? []).length >= 4) return save;
  const k = Math.floor(rng() * 5);
  if (Math.floor(rng() * 100) % 20 !== 0) return save;
  const rank = tamerRank(save);
  if (!save.digimon.some((d) => !d.isEgg && (originalSpecies(d.speciesId)?.stage ?? 0) >= maxStageForRank(rank))) return save;
  return queueMails(save, [0x7b + 10 * k + (rank - 1)]);
}

// ---------- NPC 매입 제안 (원본 overlay9_18 0x2129064) ----------
/**
 * 10·15·20시 정각마다(쿨타임 +0x18: 굴리면 1, 20분마다 1 감소 — 0x2128FBC) 100면 주사위를 굴려 5 미만이면
 * 무작위 세대(0~6)를 하나 골라 그 세대인 첫 디지몬을 사겠다는 메일이 온다.
 * 값 = 종 기본 가격(디지몬 표 +0x80) × (8 + 0~3) / 10, 메일은 이벤트 0x5E~0x62 중 하나.
 * 주사위 5~9의 디지몬 콜렉터(0x64)와 프리 배틀 활약 매입(0x65~0x69)은 아래 함수에서 다룬다.
 */
export const OFFER_HOURS = [10, 15, 20];
export interface NpcOffer { id: number; uid: number; price: number; from: string }
const OFFER_FROM = ['철수', '영희', '오타틱 테이머', '배틀왕', '부자 누님']; // 이벤트 0x5E~0x62 보낸 사람 (events.txt)
/** 매입 제안 메일 본문: 원작 글 107~117([5] 디지몬 이름, [4] 값) */
export const offerText = (o: NpcOffer, name: string) => mailText(EVENT_ROWS.get(o.id)?.text ?? -1, { name, num: o.price });
export const COLLECTOR_OFFER = 0x64;
export const BATTLE_OFFER = 0x65;
/**
 * 정각마다 부른다. 굴릴 시각이 아니거나 답하지 않은 제안이 있으면(웹판: 제안은 하나씩) null.
 * 100면 주사위 0~4: 무작위 세대(rand % 7) 첫 디지몬, 값 = 기본 가격 × (8 + rand % 4)/10, 0x5E~0x62.
 * 5~9: 배틀을 한 번도 안 했고(+0x24 = 배틀 수, 배틀 결과 overlay19 0x02111C14에서 +1·최대 999 — 2026-12-17 확인),
 *   배(+0x08)가 0이고 페널티(+0x3D)가 3 이상인 첫 디지몬을 기본 가격에 — 0x64 디지몬 콜렉터(0x2129340).
 */
export function rollNpcOffer(save: SaveData, hour: number, rng: () => number): { save: SaveData; offer?: NpcOffer } | null {
  if (!OFFER_HOURS.includes(hour) || save.npcOffer) return null;
  const next = save;
  const dice = Math.floor(rng() * 100);
  if (dice >= 10) return { save: next };
  if (dice >= 5) {
    const d = save.digimon.find((x) => !x.isEgg && (x.battles ?? 0) === 0 && x.hunger <= 0 && x.penalties >= 3);
    const base = d ? originalSpecies(d.speciesId)?.price ?? 0 : 0;
    if (!d || base <= 0) return { save: next };
    const offer = { id: COLLECTOR_OFFER, uid: d.uid, price: base, from: '디지몬 콜렉터' };
    return { save: { ...next, npcOffer: offer }, offer };
  }
  const stage = Math.floor(rng() * 7);
  const d = save.digimon.find((x) => !x.isEgg && originalSpecies(x.speciesId)?.stage === stage);
  const base = d ? originalSpecies(d.speciesId)?.price ?? 0 : 0;
  if (!d || base <= 0) return { save: next };
  const price = Math.floor((base * (8 + Math.floor(rng() * 4))) / 10);
  const id = 0x5e + Math.floor(rng() * 5);
  const offer = { id, uid: d.uid, price, from: OFFER_FROM[id - 0x5e] };
  return { save: { ...next, npcOffer: offer }, offer };
}

/**
 * 프리 배틀을 이긴 뒤 매입 후보 정하기 (overlay9_19 0x2111A0C~0x2111B24).
 * 디지몬이 5마리 이상이면, 상대 첫 디지몬을 쓰러뜨린 것이 내 첫째·둘째 출전 디지몬이면(원본은 두 칸만 본다)
 * rand % 100이 10보다 클 때(89%) 그 디지몬을 후보로 둔다.
 */
export function pickOfferCandidate(save: SaveData, units: { id: number; team: 0 | 1; uid?: number; koBy?: number }[], rng: () => number): SaveData {
  if (save.digimon.length < 5) return save;
  const mine = units.filter((u) => u.team === 0).slice(0, 2);
  const foe = units.find((u) => u.team === 1);
  const killer = mine.find((u) => foe?.koBy !== undefined && u.id === foe.koBy);
  if (!killer?.uid || Math.floor(rng() * 100) <= 10) return save;
  return { ...save, offerCandidate: killer.uid };
}
/**
 * 후보가 있으면 다음 판정 때(육성 화면, 시각과 상관없이 — overlay9_18 0x2129084) 50%로 제안하고, 어느 쪽이든 후보를 지운다.
 * 값 = 기본 가격 × 3 × (8 + rand % 5)/10, 메일 0x65 + rand % 5.
 */
export function rollBattleOffer(save: SaveData, rng: () => number): SaveData {
  if (save.offerCandidate === undefined || save.npcOffer) return save;
  const { offerCandidate, ...rest } = save;
  if (Math.floor(rng() * 2) === 0) return rest;
  const d = save.digimon.find((x) => x.uid === offerCandidate);
  const base = d ? originalSpecies(d.speciesId)?.price ?? 0 : 0;
  if (!d || base <= 0) return rest;
  const step = Math.floor((base * 3) / 10);
  const price = base * 3 - 2 * step + step * Math.floor(rng() * 5);
  const k = Math.floor(rng() * 5);
  return { ...rest, npcOffer: { id: BATTLE_OFFER + k, uid: d.uid, price, from: OFFER_FROM[k] } };
}
export function answerNpcOffer(save: SaveData, accept: boolean): SaveData {
  const o = save.npcOffer;
  if (!o) return save;
  const { npcOffer, ...rest } = save;
  if (!accept || !save.digimon.some((d) => d.uid === o.uid)) return rest;
  return { ...rest, digimon: save.digimon.filter((d) => d.uid !== o.uid), bits: Math.min(MONEY_MAX, save.bits + o.price) };
}
