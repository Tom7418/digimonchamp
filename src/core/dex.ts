/**
 * 도감 (원본 도감 화면 overlay9_16, 순서 표 arm9 0x020EDE78 → src/data/dex.txt).
 * 등록: 원본은 진화하거나 포획한 종의 칸에 1을 쓴다(육성 overlay9_18 0x211A0FC, 사냥 overlay9_14 0x210F63C).
 * 웹판은 기존 save.seen(손에 넣거나 진화한 종)을 등록으로 쓴다.
 * 원작 도감 설명 글(db_txt_list 216~431 프로필·793~1153 기술 설명)은 형규 결정(2026-12-28 '원작판')으로 tools/extract_dex_text.py가
 * web/assets/dex-text.js에 넣는다(메일 글과 같은 방식). 상세 네 쪽은 web/dex-view.js, 자료는 dex-detail.ts.
 */
import dexRaw from '../data/dex.txt?raw';
import { battleSkills } from './battle-skills';
import { ADDED_DIGIMON, STAGE_LABEL, getSpecies, originalSpecies } from './data';
import type { SaveData, Stage } from './types';

/** 원본 도감 216종 (웹판 추가 디지몬 제외) */
export const ORIGINAL_DEX: readonly string[] = dexRaw.split(/\r?\n/).filter((l) => l && !l.startsWith('#'));
/** 디지몬 컴플리트 (원본 ARM9 0x206A26C): 원본 216종 칸이 모두 등록(진화·포획)됐는지. 웹판 추가 디지몬은 보지 않는다 */
export const dexComplete = (save: Pick<SaveData, 'seen'>) => ORIGINAL_DEX.every((id) => save.seen.includes(id));
/** 원본 도감 순서 뒤에 웹판 추가 디지몬을 이어 붙인다 */
export const DEX_ORDER: readonly string[] = [...ORIGINAL_DEX, ...Object.keys(ADDED_DIGIMON)];
export interface DexEntry {
  no: number;
  id: string;
  registered: boolean;
  /** 만나기만 했는가(등록 전). 웹판: 도감에서 어둡게·이름 표시 */
  met: boolean;
  name: string;
  stage: string;
  attr: string;
  family: string;
  size: number;
  skills: string[];
}
const ERA = ['', '초기', '펜듀럼', '초기·펜듀럼'];
export function dexEntries(save: Pick<SaveData, 'seen' | 'met'>): DexEntry[] {
  const seen = new Set(save.seen), met = new Set(save.met ?? []);
  return DEX_ORDER.map((id, i) => {
    const sp = getSpecies(id), o = originalSpecies(id);
    return {
      no: i + 1, id, registered: seen.has(id), met: !seen.has(id) && met.has(id), name: sp.name, stage: STAGE_LABEL[sp.stage as Stage],
      attr: sp.attr, family: o?.family ?? sp.family, size: o?.cap ?? sp.cap, skills: battleSkills(id).map((s) => s.name),
    };
  });
}
/** 시대 표기 (원본 디지몬 표 +108) */
export const eraLabel = (id: string) => ERA[originalSpecies(id)?.era ?? 0] ?? '';
export const dexCount = (save: Pick<SaveData, 'seen'>) => DEX_ORDER.filter((id) => save.seen.includes(id)).length;

/** 만난 종을 기록한다(웹판). 바뀐 게 없으면 같은 저장을 돌려준다 — 화면이 매 프레임 불러도 된다 */
export function markMet<T extends Pick<SaveData, 'seen' | 'met'>>(save: T, ids: Iterable<string>): T {
  const met = new Set(save.met ?? []), seen = new Set(save.seen);
  let added = false;
  for (const raw of ids) {
    let id: string;
    try { id = getSpecies(raw).id; } catch { continue; }
    if (!seen.has(id) && !met.has(id)) { met.add(id); added = true; }
  }
  return added ? { ...save, met: [...met] } : save;
}
/** 이름을 보여 줘도 되는가: 등록했거나 만난 종 */
export const dexKnown = (save: Pick<SaveData, 'seen' | 'met'>, id: string) => save.seen.includes(id) || (save.met ?? []).includes(id);

