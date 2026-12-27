/**
 * 도감 상세 4쪽 (원작 도감 overlay9_16의 '스테이터스·프로필·필살기·진화형태', 형규 지적 2026-12-28).
 * 진화형태 쪽은 원작처럼 진화 후(next) 목록을 쓴다(arm9 0x20DF528 = 종마다 진화 후 목록). 글은 web/assets/dex-text.js.
 * 화면이 글을 쓸지(원작 문장 / 정보만)는 web/dex-view.js가 정한다 — 이 파일은 게임 자료에서 뽑을 수 있는 사실만 돌려준다.
 */
import { battleSkills } from './battle-skills';
import { attackPower, attackEffect, STATUS_NAMES, type StatusId } from './battle';
import { battleElement } from './support-skills';
import { preEvolutions } from './care';
import { ADDED_DIGIMON, FIELDS, STAGE_LABEL, getSpecies, isAddedDigimon } from './data';
import { SPAWN_TABLES } from './hunt';
import { JOGRESS, jogressPartnersOf } from './jogress';

/** 공격 효과 번호 → 상태이상 번호 (battle.ts EFFECT_STATUS와 같은 원본 표 0x2118AB8) */
const EFFECT_STATUS: Record<number, StatusId> = { 1: 5, 2: 7, 3: 10, 4: 9, 5: 11, 6: 8, 7: 6, 8: 12, 9: 13, 10: 2, 11: 1, 12: 4, 13: 14 };

export interface DexSkill {
  name: string;
  /** 원작 기술 이름의 db_txt_list 번호. 설명 글은 +361 (793~1153) */
  dbTextIndex: number;
  power: number;
  tp: number;
  range: '근접' | '원거리';
  element?: string;
  status?: string;
}
export interface DexHuntPlace { field: string; seasons: string[]; time: '낮' | '밤' | '낮·밤' }
export interface DexDetail {
  pre: string[];
  next: string[];
  /** 이 종이 재료인 조그레스: 짝과 결과 */
  jogressAs: { partner: string; result: string }[];
  /** 이 종이 조그레스 결과면 재료 두 종 */
  jogressFrom: [string, string] | null;
  skills: DexSkill[];
  hunt: DexHuntPlace[];
  /** 웹판 추가 디지몬의 프로필 글 (원작 종은 web/assets/dex-text.js의 원문) */
  addedProfile: string | null;
}

const SEASONS = ['봄', '여름', '가을', '겨울'];
const SEASON_CODE: Record<string, string> = { 봄: '봄', 여: '여름', 가: '가을', 겨: '겨울' };

/** 사냥터에 나오는 곳: 원본 출현 표(hunt-spawns.txt) + 웹판 추가 디지몬은 habitats.txt */
export function huntPlacesOf(id: string): DexHuntPlace[] {
  const out: DexHuntPlace[] = [];
  for (const f of FIELDS) {
    const t = SPAWN_TABLES[f.id];
    const seen: Record<'day' | 'night', Set<string>> = { day: new Set(), night: new Set() };
    if (t) {
      [0, 1].forEach((night) => SEASONS.forEach((s, i) => { if (t[night]?.[i]?.entries.some((e) => e.name === id && e.weight > 0)) seen[night ? 'night' : 'day'].add(s); }));
    }
    if (!t || isAddedDigimon(id)) {
      for (const [name, w] of f.spawns) {
        if (name !== id) continue;
        for (const [c, s] of Object.entries(SEASON_CODE)) if (w.includes(c)) { if (!w.includes('밤')) seen.day.add(s); if (!w.includes('낮')) seen.night.add(s); }
      }
    }
    const all = new Set([...seen.day, ...seen.night]);
    if (!all.size) continue;
    const time = seen.day.size && seen.night.size ? '낮·밤' : seen.night.size ? '밤' : '낮';
    out.push({ field: f.id, seasons: SEASONS.filter((s) => all.has(s)), time });
  }
  return out;
}

export function dexDetail(id: string): DexDetail {
  const sp = getSpecies(id);
  const next = [...new Set(sp.evos.map((e) => e.to))];
  const from = JOGRESS.find((r) => r.result === sp.id);
  return {
    pre: preEvolutions(sp.id),
    next,
    jogressAs: jogressPartnersOf(sp.id),
    jogressFrom: from ? [from.parts[0], from.parts[1]] : null,
    addedProfile: ADDED_DIGIMON[sp.id]?.profile ?? null,
    skills: battleSkills(sp.id).map((s) => {
      const effect = attackEffect(s.record), status = EFFECT_STATUS[effect];
      return {
        name: s.name, dbTextIndex: s.dbTextIndex, power: attackPower(s.record), tp: s.tpCost,
        range: s.rangeType === 'ranged' ? '원거리' : '근접',
        ...(battleElement(s.record) ? { element: battleElement(s.record) } : {}),
        ...(status ? { status: STATUS_NAMES[status] } : {}),
      };
    }),
    hunt: huntPlacesOf(sp.id),
  };
}
export const dexStageLabel = (id: string) => STAGE_LABEL[getSpecies(id).stage as keyof typeof STAGE_LABEL];
