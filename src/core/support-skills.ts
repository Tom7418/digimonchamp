import table from '../data/support-skills.json';
import { ADDED_DIGIMON, getSpecies } from './data';
import type { Personality } from './types';
import { roll103 } from './rng';
import { buffSeconds } from './intellect';
import type { BattleState, BattleEvent, Unit } from './battle';

export interface SupportSkill { id: number; name: string; tpCost: number }
export type BattleBuff = 'atk' | 'def' | 'spd' | 'int' | '열' | '추위' | '천둥' | '빛' | '어둠';
const TABLE = table as {skills:SupportSkill[];species:Record<string,{personalities:string[];pairs:number[][]}>;elements:Record<string,number>};
// 웹판 추가 디지몬의 성격 조건·지원 기술(src/data/added-digimon.json)을 원본 표 뒤에 붙인다
const DATA = { ...TABLE, species: { ...TABLE.species, ...Object.fromEntries(Object.entries(ADDED_DIGIMON).map(([name, a]) => [name, a.support])) } };
/** 원본 종 표의 두 성격 조건을 순서대로 비교하고, 불일치하면 기본 두 칸을 사용한다. */
export function supportSkills(speciesId: string, personality: Personality): SupportSkill[] {
  const row=DATA.species[getSpecies(speciesId).id];
  if(!row)return [];
  const match=row.personalities.indexOf(personality),ids=row.pairs[match<0?2:match];
  return [...new Set(ids)].filter(id=>id>0).map(id=>DATA.skills.find(skill=>skill.id===id)!).filter(Boolean);
}
/** 종 표의 두 성격 조건(+0x48·+0x4C). 지원 기술 쌍 선택과 사냥 이동 속도 보너스(hunt.ts wildBaseSpeed)에 함께 쓰인다 */
export function speciesPersonalities(speciesId: string): string[] {
  return DATA.species[getSpecies(speciesId).id]?.personalities ?? [];
}
/** 공격 표 +88 속성 1~5. 피해 계산(overlay19 0x2118254)이 속성 3은 빛 강화(8), 4는 어둠(9), 5는 천둥(7)과 짝지어 확인됨 */
export const battleElement = (record: number): BattleBuff | undefined => ({1:'열',2:'추위',3:'빛',4:'어둠',5:'천둥'} as const)[DATA.elements[String(record)] as 1|2|3|4|5];
export const buffMultiplier = (u: Unit, key: BattleBuff, time: number) => (u.buffs?.[key] ?? 0)>time ? 1.15 : 1;
const buffKey = (id:number):BattleBuff|undefined => ({10:'atk',11:'atk',12:'def',13:'def',14:'spd',15:'spd',16:'int',17:'int',18:'열',19:'열',20:'추위',21:'추위',22:'천둥',23:'천둥',24:'빛',25:'빛',26:'어둠',27:'어둠'} as Record<number,BattleBuff>)[id];

/** 소유/이름/TP·회복량·부활량·15초 지속·강화 한 칸·시도 순서와 조건은 원본(overlay19 0x211932C~0x2119654).
 *  강화 번호(효과 21~29 → 버프 1~9): 1 공격업 2 방어업 3 민첩업 4 크리티컬업·명중업 5 화염 6 물(추위) 7 천둥 8 빛 9 어둠 */
/** 지원 기술 분류 (전투 시작 때 나누는 표 0x2117748): 1 단일 치료, 2 전원 치료, 3 회복, 4 전원 회복, 5 단일 강화, 6 전원 강화·도발, 7 부활, 8 용기 */
export const supportCategory = (id: number) => id >= 2 && id <= 4 ? 1 : id >= 5 && id <= 7 ? 2 : id === 8 ? 3 : id === 9 ? 4 : id === 1 ? 6 : id >= 10 && id <= 27 ? (id % 2 === 0 ? 5 : 6) : id === 28 || id === 29 ? 7 : id === 30 ? 8 : 0;
/** 상태이상의 위급도 (0x2115CEC): 분노·공포·슬로우 1, 소극적·독·얼음·수면·마비·눈가림 2, 혼란·석화·저주 3, 다운 0 */
const statusWeight = (a: Unit, t: number) => !a.status || a.status.until <= t ? 0 : [1, 2, 6].includes(a.status.id) ? 1 : [5, 12, 13].includes(a.status.id) ? 3 : a.status.id === 14 ? 0 : 2;
const pct = (a: Unit) => Math.trunc((a.hp * 100) / a.maxHp);
/** 시도 순서: 전원 치료 → 단일 치료 → 전원 회복 → 회복 → 전원 강화·도발 → 단일 강화. 각 분류의 첫 기술이 소비 TP < 예산일 때만 쓴다 */
const ORDER = [2, 1, 4, 3, 6, 5];
/** 지능 판단(웹판, 형규 지정 2026-12-19)이 useSupport에 거는 조건.
 *  reserve: 필살기·강화에 쓰지 않고 남겨 둘 TP(부활 몫, 치료에는 씀) · skipBuff: 이번엔 강화를 쓰지 않음(강화 타이밍)
 *  key: 이 강화만 · self: 자기에게만 — 다른 강화가 걸려 있으면 남은 시간이 expiring초 이하일 때만 덮어쓴다 */
export interface SupportJudge { reserve?: number; skipBuff?: boolean; key?: BattleBuff; self?: boolean; expiring?: number }
/** 부활 몫으로 남겨 둘 TP: 부활 기술이 있고 부활 기회가 남았고 같은 편이 더 있을 때(혼자면 부활할 수 없다) 그 기술 TP */
export function revivalReserve(s: BattleState, u: Unit): number {
  if ((u.revivalTries ?? 2) <= 0 || s.units.filter((a) => a.team === u.team).length < 2) return 0;
  return supportSkills(u.speciesId, u.personality).find((sk) => [28, 29].includes(sk.id))?.tpCost ?? 0;
}
export function useSupport(s: BattleState,u:Unit,events:BattleEvent[],budget=u.tp+1,rng:()=>number=()=>0,only?:number[],judge:SupportJudge={}): boolean {
  if(u.cd>0)return false;
  const allies=s.units.filter(a=>a.team===u.team&&a.alive),foes=s.units.filter(a=>a.team!==u.team&&a.alive);
  const owned=supportSkills(u.speciesId,u.personality);
  const myBuff=Object.entries(u.buffs??{}).find(([,until])=>until>s.t)?.[0];
  for(const cat of ORDER){
    if(only&&!only.includes(cat))continue;
    // 강화(5·6)는 부활 몫을 빼고 본다. 치료·회복은 남겨 둔 TP도 쓴다
    const buffCat=cat===5||cat===6;
    if(buffCat&&judge.skipBuff)continue;
    const limit=Math.min(budget,u.tp+1,buffCat&&judge.reserve?u.tp-judge.reserve:Infinity);
    const skill=owned.find(sk=>supportCategory(sk.id)===cat&&sk.tpCost<limit&&(!judge.key||!buffCat||buffKey(sk.id)===judge.key));
    if(!skill)continue;
    let targets:Unit[]=[],amounts:number[]=[];
    if(cat===2){
      // 전원 치료: 모두 HP 60% 미만, 또는 누군가 40% 미만, 또는 누군가 50% 미만이면서 모두 80% 미만 (0x2115D98~)
      const ps=allies.map(pct);
      if(!(ps.every(p=>p<60)||ps.some(p=>p<40)||(ps.some(p=>p<50)&&ps.every(p=>p<80))))continue;
      targets=allies;
    }else if(cat===1){
      // 단일 치료: HP 20% 미만(2) > 40% 미만(1) 순으로 가장 급한 편 (0x2115CA0)
      const need=(a:Unit)=>pct(a)<20?2:pct(a)<40?1:0;
      const best=allies.reduce<Unit|undefined>((x,a)=>need(a)>(x?need(x):0)?a:x,undefined);
      if(!best)continue;targets=[best];
    }
    if(cat===1||cat===2){
      // 원본 회복량 고정값 (0x2118D54~): 치료 300·900·2100, 전원 치료 200·600·1400
      const amount=[300,900,2100,200,600,1400][skill.id-2];
      amounts=targets.map(a=>Math.min(a.maxHp-a.hp,amount));
      targets.forEach((a,i)=>{a.hp+=amounts[i];events.push({type:'heal',from:u.id,to:a.id,amount:amounts[i],support:skill});});
    }else if(cat===3||cat===4){
      // 회복: 상태이상(+0x158)을 지운다 (0x2117CF4). 회복은 위급도가 가장 높은 편 하나, 전원 회복은 모두. 웹판은 도발도 함께 푼다
      const ill=allies.filter(a=>statusWeight(a,s.t)>0||(a.taunt?.until??0)>s.t);
      if(!ill.length)continue;
      targets=cat===4?ill:[ill.reduce((x,a)=>statusWeight(a,s.t)>statusWeight(x,s.t)?a:x)];
      targets.forEach(a=>{a.status=undefined;a.taunt=undefined;});
    }else if(skill.id===1){
      // 도발: 원본은 전원 강화와 같은 분류라 자기가 무언가 강화 중일 때만 쓴다(표 0x2133A34). 원작 실수로 보고 웹판은 강화와 상관없이 쓴다(형규 결정)
      targets=foes.filter(a=>a.taunt?.from!==u.id||(a.taunt?.until??0)<=s.t);
      if(!targets.length)continue;
      targets.forEach(a=>a.taunt={from:u.id,until:s.t+15});
    }else{
      const key=buffKey(skill.id);if(!key)continue;
      if(judge.self){
        // 위험할 때 자기 강화: 다른 강화가 걸려 있으면 거의 끝나갈 때만 덮어쓴다(강화 칸은 하나)
        const left=Math.max(0,...Object.values(u.buffs??{}).map(until=>until-s.t));
        if(left>(judge.expiring??0))continue;
        targets=cat===6?allies:[u];
      }else if(cat===6){
        // 전원 강화: 자기에게 같은 강화가 걸려 있지 않을 때 편 전체에
        if(myBuff===key)continue;
        targets=allies;
      }else{
        // 단일 강화: 강화가 하나도 없는 편에게. 원본은 그중 무작위(0x2119584~), 웹판은 자기가 비어 있으면 자기 먼저(형규 결정)
        const free=allies.filter(a=>!Object.values(a.buffs??{}).some(until=>until>s.t));
        if(!free.length)continue;
        targets=[free.includes(u)?u:free[roll103(rng)%free.length]];
      }
      // 배우마다 강화 칸이 하나(+0x160)라 새 강화가 이전 강화를 덮는다. 지속 900프레임=15초 (0x2117FB0).
      // 웹판(형규 지정 2026-12-19): 쓴 쪽의 지능에 따라 최대 1.8배(지능 400 이상 27초)
      const until=s.t+buffSeconds(u.stats.int);
      targets.forEach(a=>a.buffs={[key]:until});
    }
    u.tp-=skill.tpCost;u.cd=2;
    if(!amounts.length)events.push({type:'support',from:u.id,targets:targets.map(a=>a.id),skill});
    return true;
  }
  return false;
}
// 원본 0x2117C94는 소비 TP < 현재 TP일 때만 기술을 반환한다(같으면 불가).
const revivalSkill = (u: Unit) => supportSkills(u.speciesId,u.personality).find(sk=>[28,29].includes(sk.id)&&sk.tpCost<u.tp);
/** 원본 18→19→20: 기상 대기 진입과 310프레임 뒤 성공을 각각 103분의 확률로 판정(원작 난수 0~102, rng.ts roll103. 103 = 항상).
 * 남은 횟수 2/1/0, SP 없음: 진입50/0/0·성공40/0/0, SP 있음:103/50/0·90/45/0.
 * 마지막 생존자가 쓰러지면 재기하지 않는다. HP0 개체는 대기 중에도 전투 불능이다. */
export function reviveSupport(s:BattleState,u:Unit,_events:BattleEvent[],rng:()=>number=Math.random): boolean {
  if(u.alive||u.riseAt!==undefined||!s.units.some(a=>a.team===u.team&&a.id!==u.id&&a.alive))return false;
  const tries=u.revivalTries??2,sp=!!revivalSkill(u);
  const chance=(sp?[0,50,103]:[0,0,50])[tries]??0;
  if(!chance||roll103(rng)>=chance)return false;
  u.riseAt=s.t+310/60;u.intent=undefined;u.keep=undefined;u.retreat=0;
  return true;
}
/** 일어난 뒤 외침(동작 33번) 길이. 원작을 프레임마다 읽어 68프레임 확인 */
export const RISE_SHOUT_SECONDS=68/60;
/** 외치며 살짝 뛰는 높이(원본 px, 60분의 1초마다. 원작 실행에서 읽은 값: 뛰는 속도 0x333, 2~13프레임) */
export const RISE_HOP=[0,0,1,2,3,5,7,8,8,8,8,6,2,0];
/** 원본19의 마지막 판정·20의 HP 복구. TP는 실제로 일어날 때만 소비한다. */
export function tickRevival(s:BattleState,u:Unit,events:BattleEvent[],rng:()=>number): void {
  if(u.riseAt===undefined||s.t+1e-9<u.riseAt)return;
  u.riseAt=undefined;
  const tries=u.revivalTries??2,skill=revivalSkill(u);
  u.revivalTries=Math.max(0,tries-1);
  const chance=(skill?[0,45,90]:[0,0,40])[tries]??0;
  if(!s.units.some(a=>a.team===u.team&&a.alive)||roll103(rng)>=chance)return;
  u.revived=true;u.alive=true;u.koBy=undefined;u.status=undefined;u.target=undefined;
  u.hp=Math.max(1,Math.trunc(u.maxHp*(skill?.id===29?30:5)/100));
  // 원본 상태 20(0x2117314): 외침 동작 33번이 끝날 때까지(거의 모든 종 68프레임) 그 자리에서 외치고, 끝나면 바로 행동을 정한다.
  // 쓰러지기 전에 남아 있던 행동 시간(act)이 남으면 외치는 중에 공격이 시작되므로 지운다 (형규 제보 2027-01-02).
  u.shoutUntil=s.t+RISE_SHOUT_SECONDS;u.cd=0;u.act=0;
  if(skill){u.tp-=skill.tpCost;events.push({type:'support',from:u.id,targets:[u.id],skill});}
  events.push({type:'revive',id:u.id,amount:u.hp});
}
