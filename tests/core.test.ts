import { HUNT_MAP, huntTerrain, huntTerrainAt, canStandOnHuntTerrain, huntTerrainLineClear, moveOnHuntTerrain, huntSpawnPoints, pickHuntSpawn, type HuntTerrain } from '../src/core/hunt-terrain';
import terrainAudit from '../docs/hunt-terrain-audit.json';
import skillTable from '../src/data/battle-skills.json';
import skillAudit from '../docs/battle-skills-audit.json';
import { BATTLE_MAPS, RANDOM_BATTLE_MAPS, TITLE_BATTLE_MAPS, battleMapFor } from '../src/core/battle-maps';
import { decodeLinkTeam, encodeLinkTeam, linkEntrants, linkOwnEntrant, LINK_CODE_PREFIX } from '../src/core/link-battle';
import supportTable from '../src/data/support-skills.json';
import { supportSkills, useSupport, reviveSupport, tickRevival, buffMultiplier, battleElement, supportCategory, revivalReserve } from '../src/core/support-skills';
import { basicRecordOf, battleSkills, pickBattleSkill } from '../src/core/battle-skills';
import { evolvedStats, rebirthPercent, upgradeStats, digimonBounds, CEILING_BONUS, ceilingBonusAmount, effectiveStats, eggBonusPercent, potentialGrade, potentialCap } from '../src/core/stats';
import { describe, expect, it } from 'vitest';
import { trainingPreview, applyTraining, trainingBounds, trainingDelta, personalityTraining } from '../src/core/training';
import { WEB_BATTLE_BONUS, initialResistance, resistBounds, RESIST_ORDER, ADDED_DIGIMON, isAddedDigimon, DAY_END_MINUTE, DISABLED_CAGES } from '../src/core/data';
import { evolvedResistance } from '../src/core/stats';
import { removedCageRefund, seedMemory, preEvolutions, ORIGINAL_BABY_I, randomBabyI, completeTraining, evaluateEvolutions, advance, advanceOffline, nextMorningClock, capture, cleanOne, endDay, isSleeping, isTraining, isNight, eggSpriteIndex, eatHp, cageLevelUp, bellyAdd, CURE_CHANCE, trainingSideDelta, trainingSidePreview, TREAT_CHANCE, trainingHpCost, facilityHpEffects, remember, memoryEvolution, feed, feedRotten, freshSave as freshEggSave, cancelTraining, facilityCareEffects, lifeEndWarning, LIFE_WARN_RATIO, leaveFarmProtein, WAKE_CHANCE, WAKE_EARLY, newDigimon, setCage, tickFarm, shopItems, upgradeSave, poopInterval, cure, treat, STRESS, pet, PET, buy , buyMany, shopMaxBuy, relocate, trainingBlocker, isTrainingCage, BOND, CONTAGION, mateBond, settleMates, GRUMBLE, cleanRelief, petStart, dropped, cagePrice, cageUnlocked, hungerTick, ateMeal, HUNGER_TIMER, INJURY, PENALTY_MAX, START_CARE_ITEMS, CARE_ITEM_MAX, shopItemFull, addCareItem, poopDue, poopNow, POOP_MAX, poopCap, napBlocked, release, releaseFromCard, dyingCueSpeed, captureReleased, wantsFood, AUTO_CARE, autoCareFoodLimit, renameTeam, NIGHT_AGE_TICKS } from '../src/core/care';
import { STAGE_CAP_MAX, jogressCap, naturalStatWidth, EGG_MINUTES, EGG_TAPS, baseResist, CAGES, getCage, getSpecies, originalSpecies, initialStats, statBounds, MINUTES_PER_SECOND, LIFESPAN, CARE_TICK_MINUTES, parseCond, SPECIES, speciesByStage, typicalStats, dateOf, FIELDS } from '../src/core/data';
import { explain, meets, hints, findEvolution, maxStageForRank, lifespanOf } from '../src/core/evolution';
import { manualEggRemaining, returnToEgg } from '../src/core/care';
import { jogressPairs, jogressResult, jogress, JOGRESS } from '../src/core/jogress';
import { buffSeconds } from '../src/core/intellect';
import { PERSONALITIES } from '../src/core/types';
import { blockedFear, hitReaction, reactionPlan, reactionSpecies, applyBattleResult, FREE_FOES, FREE_POOLS, freeBattleLineup, dailyFreeBattleLineup, extraFreeBattleLineup, FREE_TEAM_UPSET_CHANCE, freeBattleFoes, titleHolder, titleHolderFoes, npcTeamFoes, npcTeam, freeFoeStats, freeFoeResist, digimonResist, foePersonality, originalDamage, attackPower, terrainOf, curveStep, thinkSeconds, actionSeconds, chooseAction, chooseTarget, tpBudget, critLevelOf, statusChance, inflictStatus, keepDistance, type BattleEvent, createBattle, entrantOf, judgeWinner, pickSpecial, STATUS_TEXT, proteinBoost, proteinRageSeconds, championshipFoes, championshipTeam, titleDifficulty, originalTactic, randomFoeTactic, makeEnemies, runBattle, stepBattle, resolveBattleHit, smartChance, SMART_MAX, estimateDamage, statusOdds, cheapestKill, finishTarget, bestSkillFor, attrMultiplier, ATTR_UP, ATTR_DOWN, isStraightShot, hitBody, GUARD_MIX, STATUS_MIN_CHANCE } from '../src/core/battle';
import { championshipCountdown, championshipToday, CHAMP_TEAMS, isFinalYear, RANK_UP, MONEY_MAX, payEntryFee, migrateTitleIds, cageSpaceOf, entryProblems, applyMatch, applyWin, titleRepeatPrizesLeft, TITLE_REPEAT_PRIZE_LIMIT, titleListEntry, CHAMP_LIST_ENTRY, titleOpenRank, capacityOf, rankName, tamerRank, TITLES, hasFreeTicket, todaysMatches, medalSlots, upcoming, matchEntryNotice, toggleTitleCheck, isTitleChecked, calendarMarks, upcomingMatches, seasonSchedule } from '../src/core/titles';
import { seeded } from '../src/core/rng';
import { FOE_GROWTH, freeGrowthSteps, growFoes, grownStats, titleGrowthSteps } from '../src/core/foe-growth';
import { globeSunAngle, huntNightAt } from '../src/core/hunt-gate';
import { huntWeatherCell, rollHuntWeather, HUNT_WEATHER_ROLL } from '../src/core/hunt-weather';

it('애니메이션 연동 모드에서는 게임 분으로 보상을 지급하지 않고 완료한 개체만 즉시 훈련시킨다',()=>{
 const d={...newDigimon(1,'아구몬',()=>.5),cage:'미니 화산',cageInstance:'volcano',trainMinutes:14};
 const sick={...d,uid:2,sick:true};
 const s={...freshEggSave(0),clock:540,digimon:[d,sick]};
 const r=tickFarm(s,()=>.5,false,[],new Set(),'animation');
 expect(r.events.some(e=>e.type==='trained')).toBe(false);
 const done=completeTraining(r.save,new Set([1,2]),()=>.5);
 expect(done.save.clock).toBe(541);
 expect(done.events.filter(e=>e.type==='trained').map(e=>e.uid)).toEqual([1]);
 expect(done.save.digimon[0]).toMatchObject({trainDone:true,trainMinutes:0});
 expect(completeTraining(done.save,new Set([1]),()=>.5).events).toEqual([]);
});
import { DEX_ORDER, dexEntries, dexCount, ORIGINAL_DEX, dexComplete } from '../src/core/dex';
import { archiveMail, mailKind, seedMailLog, MAIL_LOG_MAX } from '../src/core/mailbox';
import { mailArchive } from '../src/core/events';
import { RANK_UP_MAIL, rankUpMails, queueMails, openMail, rollNpcOffer, answerNpcOffer, offerText, mailText, rollTutorialMail, rollRivalChallenge, RIVAL_HOURS, mailEvent, rollMorningMail, TIP_FIRST, TIP_LAST, SEASON_TIP_FIRST, SEASON_TIP_LAST, rollBossMail, rivalBeaten, pickOfferCandidate, rollBattleOffer, sceneMail, sceneMailOf, SCENE_MAIL, WEB_MAIL } from '../src/core/events';
import { PLUGINS, PLUGIN_SLOTS, pluginOf, pluginPrice, pluginSlots, equippedPlugins, togglePlugin, pluginView, shopPlugins } from '../src/core/plugins';
import { tumbleKnock, canHuntNow, huntFields, huntPool, pickWild, SPAWN_TABLES, huntWildCount, huntSpawnTable, recordHuntCatch, rollHuntSpawns, HUNT_CATCH_MAX, startHuntSpawns, finishHunt, ropeDamage, ropeDrainSeconds, ropeHoldSeconds, ropeSnapDistance, ropeTick, boundRunSpeed, wildBaseSpeed, wildWanderStarts, planWildWander, ropeResistRoll, wildRegen, faintWakeSeconds, ropeFor, ROPES, wildHp, SHOTS, shotOf, shotStun, shotCooldown, paralysisSeconds, wildSleepMax, wildSleepSeconds, wildBellyStart, wildBellyMax, wildHungry, meatBite, MEAT_AMOUNT, MINE_BOX, TRAP_BOX, inBox, decoyPulse, lightPulse, LIGHT_SECONDS, DECOY_SPEED, SHOT_PELLETS, itemDamage as itemDmg, WIRE_UNIT, WIRE_MIN_LENGTH, wireEnd, BOMB_FUSE, useGear, gearCount, BAITS, GEARS, gearOf, itemResist, itemDamage, effectLands, magnetSticks, attracted, HUNT_ITEM_SLOTS, huntItems, toggleHuntItem } from '../src/core/hunt';
import type { Digimon, Personality, SaveData, Stage } from '../src/core/types';
import { STAT_KEYS } from '../src/core/types';
import { discardFloorFood, ageFloorFood, SPOIL_MINUTES, SPOIL_TICKS, biteFloorFood, FARM_BITE, MEAT_UNIT, availableFood, restoreFloorFood, feedFromTray, eatFloorFood, placeBigMeat, type FloorFood } from '../src/core/food';

/** 원본 AI 행동 난수: 첫 호출은 행동 구간(원작 난수 0~102 = ⌊값×103⌋), 나머지는 rest. 특수/일반 0.6 = 일반 공격, 지원 0.25 = 일반 공격, 지원 0.63 = 지원 기술, 0.99 = 이동 */
const firstThen=(first:number,rest=.99)=>{let n=0;return()=>n++===0?first:rest;};
/** 세대 수명(사육 틱 = 게임 2분 단위, 나이 stageAge도 틱) */
const LIFE = LIFESPAN as Record<number, number>;
/** 사육 틱 n번이 도는 게임 분 (아침 7:00 같은 짝수 분에서 시작하면 2n분) */
const ticks = (n: number) => n * CARE_TICK_MINUTES;
/** 사육 틱 한 번 = 게임 2분(틱이 도는 분 + 쉬는 분). 짝수 분에서 부르면 첫 1분에 틱이 돈다 */
const tickOnce = (s: SaveData, ...rest: unknown[]) => {
  const run = tickFarm as (s: SaveData, ...r: unknown[]) => ReturnType<typeof tickFarm>;
  const a = run(s, ...rest), b = run(a.save, ...rest);
  return { save: b.save, events: [...a.events, ...b.events] };
};

describe('원본 배틀 장소', () => {
  it('일반 배틀은 원본 일반 장소7종에서 무작위 선택한다', () => {
    expect(BATTLE_MAPS).toHaveLength(11);
    expect(RANDOM_BATTLE_MAPS).toEqual([0,1,2,3,4,5,7]);
    const rng=seeded(89),seen=new Set<number>();
    for(let i=0;i<200;i++)seen.add(battleMapFor(undefined,rng).id);
    expect([...seen].sort((a,b)=>a-b)).toEqual([0,1,2,3,4,5,7]);
  });
  it('환경 지정 타이틀은 번호별 원본 맵, 조건 없는 타이틀은 스타디움을 쓴다', () => {
    const noRandom=()=>{throw new Error('고정 맵은 RNG를 쓰지 않는다');};
    for(const [id,map] of [['m15',3],['m35',3],['m36',4],['m37',2],['m38',5],['m39',8],['m2',9]] as const)
      expect(battleMapFor(id,noRandom).id).toBe(map);
    expect(battleMapFor('m37',noRandom).stem).toBe('field_bm03_01');
    expect(Object.keys(TITLE_BATTLE_MAPS)).toHaveLength(61);
    expect(Object.values(TITLE_BATTLE_MAPS).filter(v=>v!==null)).toHaveLength(20);
    expect(Object.values(TITLE_BATTLE_MAPS).filter(v=>v===null)).toHaveLength(41);
    for(const title of TITLES)expect(TITLE_BATTLE_MAPS).toHaveProperty(title.id);
    // 원작도 환경 -1인 타이틀은 무작위다. -1을 맵 배열 인덱스로 쓰지 않는다.
    expect(TITLE_BATTLE_MAPS.m0).toBeNull();
    expect(battleMapFor('m0',()=>0).id).toBe(0);
    expect(battleMapFor('m0',()=>0.999).id).toBe(7);
    expect(battleMapFor('prelim',noRandom).id).toBe(10);
    expect(battleMapFor('final',noRandom).id).toBe(10);
  });
});

describe('원본 종별 배틀 기술', () => {
  it('216종 중 유년기I를 제외한204종의361기술만 연결한다', () => {
    expect(Object.keys(skillTable)).toHaveLength(216);
    let total = 0, fighters = 0;
    const records = new Set<number>();
    for (const [name, entry] of Object.entries(skillTable)) {
      const skills = battleSkills(name);
      expect(skills).toHaveLength(entry.skills.length);
      if (getSpecies(name).stage === 1) expect(skills).toEqual([]);
      else { expect(skills.length).toBeGreaterThan(0); fighters++; }
      for (const skill of skills) {
        expect(records.has(skill.record)).toBe(false); records.add(skill.record);
        expect(skill.record).not.toBe(entry.basicRecord);
      }
      total += skills.length;
    }
    expect(fighters).toBe(204); expect(total).toBe(361);
  });
  it('아구몬·토이아구몬·가루다몬 기술을 섞지 않고 각 슬롯을 선택한다', () => {
    expect(battleSkills('아구몬').map(s => s.name)).toEqual(['헤비 플레임', '헤비 버너']);
    expect(battleSkills('토이아구몬').map(s => s.name)).toEqual(['토이 플레임']);
    expect(battleSkills('가루다몬').map(s => s.name)).toEqual(['쉐도우 윙', '파이어 허리케인']);
    for (const sp of Object.keys(skillTable)) {
      const skills = battleSkills(sp);
      if (!skills.length) { expect(pickBattleSkill(sp, () => 0)).toBeNull(); continue; }
      skills.forEach((skill, i) => expect(pickBattleSkill(sp, () => (i + 0.5) / skills.length)).toEqual(skill));
    }
  });
  it('실제 적중 이벤트에 선택한 기술을 보존하고 TP가 없으면 기본 공격한다', () => {
    const entrant = { speciesId: '아구몬', stats: {hp:10000,tp:100,atk:10,def:10,int:10,spd:10}, personality:'솔직' as const, mode:'특수' as const };
    for (const roll of [0, 0.3]) { // 필살기 구간, 일반 공격 구간 (특수 작전, TP 예산 70%인 경과 60초)
      const state = createBattle([entrant], [entrant]);
      state.t = 60; state.units.forEach(u => { u.x = 200; u.cd = 0; });
      const events = stepBattle(state, () => roll);
      // 헤비 플레임은 직선 탄이라 쏘는 순간에는 'shot', 맞을 때 'hit'(2026-12-10)
      for (const e of events) if ((e.type === 'hit' && e.special) || e.type === 'shot') {
        expect(battleSkills('아구몬')).toContainEqual(e.skill);
        expect(state.units[e.from].tp).toBe(100 - e.skill!.tpCost);
      }
      expect(events.some(e => e.type === 'hit' || e.type === 'shot')).toBe(true);
    }
    for (const speciesId of ['아구몬', '즈루몬']) {
      const state = createBattle([{...entrant,speciesId,stats:{...entrant.stats,tp:0}}], [entrant]);
      state.units[0].x = state.units[1].x; state.units[0].cd = 0;
      const event = stepBattle(state, () => 0).find(e => e.type === 'hit' && e.from === 0);
      expect(event).toMatchObject({special:false}); expect(event).not.toHaveProperty('skill');
      expect(state.units[0].tp).toBe(0);
    }
    // 첫 RNG는 필살기 발동, 다음 RNG는 두 번째 기술 선택이다.
    const state = createBattle([entrant], [entrant]);
    state.t = 60; state.units[0].x = state.units[1].x; state.units[0].cd = 0;
    const rolls = [0, 0.99, 0.5];
    const hit = stepBattle(state, () => rolls.shift() ?? 0.5).find(e => e.type === 'hit' && e.from === 0);
    expect(hit).toMatchObject({special:true,skill:{name:'헤비 버너',englishName:'Spitfire Blast',dbTextIndex:447,slot:1,animation:'attack1',sequence:7,tpCost:10}});
    const baby = createBattle([{...entrant,speciesId:'즈루몬'}], [entrant]);
    baby.units[0].x = baby.units[1].x; baby.units[0].cd = 0;
    expect(stepBattle(baby, () => 0).find(e => e.type === 'hit' && e.from === 0)).toMatchObject({special:false});
    expect(baby.units[0].tp).toBe(100);
  });
  it('도감361개 한글 이름을 빠짐없이 연결하고 영문 원본은 별도로 보존한다', () => {
    const skills = Object.values(skillTable).flatMap(entry => entry.skills);
    expect(skills.map(s => s.dbTextIndex).sort((a,b) => a-b)).toEqual(Array.from({length:361},(_,i) => 432+i));
    expect(skills.every(s => /[가-힣]/.test(s.name) && s.englishName.length > 0)).toBe(true);
    expect(skillAudit.localizedNames).toMatchObject({count:361,databaseRange:[432,793],battleRange:[1301,1662],instructionChecks:15});
    expect(battleSkills('파닥몬').map(s => s.name)).toEqual(['날개 따귀','에어 샷']);
    expect(battleSkills('아구몬').map(s => s.englishName)).toEqual(['Pepper Breath','Spitfire Blast']);
  });
  it('기술 순서 대신 원본 동작 필드로361개 시퀀스를 고른다', () => {
    expect(battleSkills('가루다몬').map(s => [s.sequence,s.animation,s.tpCost])).toEqual([[9,'attack3',30],[7,'attack1',20]]);
    expect(battleSkills('아구몬').map(s => [s.sequence,s.animation,s.tpCost])).toEqual([[7,'attack1',6],[7,'attack1',10]]);
    expect(battleSkills('드라코몬')[1]).toMatchObject({sequence:10,animation:'attack4',tpCost:10});
    const counts: Record<number,number> = {};
    for (const name of Object.keys(skillTable)) for (const skill of battleSkills(name)) {
      expect(skill.animation).toBe(`attack${skill.sequence - 6}`);
      expect(skill.tpCost).toBeGreaterThan(0);
      counts[skill.sequence] = (counts[skill.sequence] ?? 0) + 1;
    }
    expect(counts).toEqual({7:183,8:110,9:55,10:13});
    expect(skillAudit.combat).toMatchObject({sequenceField:16,tpCostField:72,instructionChecks:22});
  });
  it('원본 소비TP 경계를 모든 기술에서 검사하고 부족하면 기본 공격/접근을 한다', () => {
    for (const name of Object.keys(skillTable)) for (const skill of battleSkills(name)) {
      const below = skill.tpCost - 1;
      for (const roll of [0,0.5,0.999]) {
        const chosen = pickBattleSkill(name, () => roll, below);
        expect(chosen === null || chosen.tpCost <= below).toBe(true);
      }
      const affordable = battleSkills(name).filter(s => s.tpCost <= skill.tpCost);
      const index = affordable.findIndex(s => s.record === skill.record);
      expect(pickBattleSkill(name, () => (index+0.5)/affordable.length, skill.tpCost)).toEqual(skill);
    }
    // 원본은 소비 TP가 예산보다 작아야 쓴다(0x2119274 cost < 예산). 60초면 특수 작전 예산은 최대 TP의 70% → TP 10이면 예산 7, 6짜리를 쓰고 4가 남는다
    const entrant = {speciesId:'아구몬',stats:{hp:10000,tp:10,atk:10,def:10,int:10,spd:10},personality:'솔직' as const,mode:'특수' as const};
    const state = createBattle([entrant],[entrant]);
    state.t = 60; state.units[0].x = state.units[1].x; state.units[0].cd = 0;
    expect(stepBattle(state,()=>0).find(e => e.type==='shot' && e.from===0)).toMatchObject({skill:{name:'헤비 플레임',tpCost:6}});
    expect(state.units[0].tp).toBe(4);
    state.units[0].cd = 0; state.units[0].act = 0; // 행동 시간(+0x24)도 끝난 뒤
    expect(stepBattle(state,()=>0).find(e => e.type==='hit' && e.from===0)).toMatchObject({special:false});
    expect(state.units[0].tp).toBe(4);
    const distant = createBattle([{...entrant,stats:{...entrant.stats,tp:5}}],[entrant]);
    distant.units[0].x = 200; distant.units[1].x = 300; distant.units[0].cd = 0;
    expect(stepBattle(distant,()=>0).some(e => e.type==='hit' && e.from===0)).toBe(false);
    expect(distant.units[0].x).toBeGreaterThan(200);
    expect(distant.units[0].tp).toBe(5);
  });
  it('원본은 테일 스매시를 근접, 베이비 브레스를 원거리로 분류한다',()=>{
    const [breath,smash]=battleSkills('드라코몬');
    expect(smash).toMatchObject({name:'테일 스매시',rangeType:'melee'});
    expect(breath.rangeType).toBe('ranged');
    const all=Object.keys(skillTable).flatMap(battleSkills);
    expect(all.filter(s=>s.rangeType==='melee')).toHaveLength(134);
    expect(all.filter(s=>s.rangeType==='ranged')).toHaveLength(227);
    const entrant={speciesId:'드라코몬',stats:{hp:10000,tp:100,atk:100,def:20,int:10,spd:10},personality:'쿨' as const,mode:'특수' as const};
    const setUp=(skill:typeof smash,x:number,y=125,format=1,tp=100)=>{
      const s=createBattle(Array(format).fill(entrant),Array(format).fill(entrant));
      const u=s.units[0],foe=s.units[format];
      for(const f of s.units){f.cd=100;f.status={id:12,until:1000};}
      u.status=undefined;
      Object.assign(u,{x:70,y:125,tp,intent:{kind:'special',skill},target:foe.id});
      Object.assign(foe,{x,y});
      return {s,u,foe};
    };
    const melee=setUp(smash,190,125,3);
    const hp=melee.foe.hp;
    expect(stepBattle(melee.s,()=>.5)).toEqual([]);
    expect(melee.foe.hp).toBe(hp);expect(melee.u.tp).toBe(100);expect(melee.u.x).toBeGreaterThan(70);
    const hits=[];
    for(let i=0;i<50&&!hits.length;i++)hits.push(...stepBattle(melee.s,()=>.5).filter(e=>e.type==='hit'));
    expect(hits).toEqual([expect.objectContaining({type:'hit',from:0,to:3,special:true,skill:smash})]);
    expect(melee.u.tp).toBe(90);expect(melee.foe.hp).toBeLessThan(hp);
    const boundary=32*480/416;
    for(const [x,y,canHit] of [[70+boundary+.01,125,false],[70+boundary-.01,125,true],[94,149,false]] as const){
      const {s}=setUp(smash,x,y);
      expect(stepBattle(s,()=>.5).some(e=>e.type==='hit')).toBe(canHit);
    }
    const ranged=setUp(breath,410);
    // 헤비 브레스는 연출 없는 직선 탄: 쏘면 'shot', 날아가 닿으면 'hit'
    expect(stepBattle(ranged.s,()=>.5)).toContainEqual(expect.objectContaining({type:'shot',from:0,skill:breath}));
    expect(ranged.u.x).toBe(70);expect(ranged.u.tp).toBe(95);
    const low=setUp(breath,170,125,1,0);
    expect(stepBattle(low.s,()=>.5)).toEqual([]);
    low.u.x=150;
    expect(stepBattle(low.s,()=>.5)).toContainEqual(expect.objectContaining({type:'hit',from:0,special:false}));
  });
});

describe('직선 탄 (원본 공용 움직임 스크립트 0x21285EE)', () => {
  const ent = (speciesId: string) => ({ speciesId, stats: { hp: 10000, tp: 100, atk: 60, def: 20, int: 10, spd: 10 }, personality: '쿨' as const, mode: '특수' as const });
  const fire = (foeX: number, foeY: number) => {
    const s = createBattle([ent('코로몬')], [ent('코로몬')]);
    const [u, foe] = s.units;
    const bubble = battleSkills('코로몬')[0];
    for (const f of s.units) { f.cd = 100; f.status = { id: 12, until: 1000 }; }
    u.status = undefined;
    Object.assign(u, { x: 100, y: 125, intent: { kind: 'special', skill: bubble }, target: foe.id });
    Object.assign(foe, { x: foeX, y: foeY });
    return { s, u, foe, bubble };
  };
  it('연출 없는 직선 탄 기술만 고른다 (25개, 물방울·헤비 플레임·파이어 볼 등)', () => {
    const plain = Object.keys(skillTable).flatMap(battleSkills).filter((k) => isStraightShot(k.record));
    expect(plain).toHaveLength(25);
    expect(plain.map((k) => k.name)).toEqual(expect.arrayContaining(['물방울', '헤비 플레임', '파이어 볼', '화염탄']));
    expect(isStraightShot(battleSkills('그레이몬')[0].record)).toBe(false); // 확대 연출 기술은 아직 쏘는 순간 맞음
  });
  it('쏘면 곧바로 맞지 않고 날아가 닿을 때 맞는다', () => {
    const { s, foe, bubble } = fire(260, 125);
    const hp = foe.hp;
    const first = stepBattle(s, () => .5);
    expect(first).toEqual([expect.objectContaining({ type: 'shot', from: 0, to: 1, skill: bubble })]);
    expect(foe.hp).toBe(hp);
    const hits: BattleEvent[] = [];
    for (let i = 0; i < 30 && !hits.length; i++) hits.push(...stepBattle(s, () => .5).filter((e) => e.type === 'hit'));
    expect(hits).toEqual([expect.objectContaining({ type: 'hit', from: 0, to: 1, special: true, skill: bubble, shot: 1 })]);
    expect(foe.hp).toBeLessThan(hp);
    expect(s.shots).toEqual([]);
  });
  it('쏜 뒤 상대가 비켜서면 빗나가 경기장 밖에서 사라진다', () => {
    const { s, foe } = fire(260, 125);
    const hp = foe.hp;
    stepBattle(s, () => .5);
    foe.y = 30; // 탄이 지나가는 줄에서 비켜섬
    const events: BattleEvent[] = [];
    for (let i = 0; i < 60 && !events.some((e) => e.type === 'shotEnd'); i++) { foe.y = 30; events.push(...stepBattle(s, () => .5)); }
    expect(events.some((e) => e.type === 'hit' && e.from === 0)).toBe(false);
    expect(events).toContainEqual(expect.objectContaining({ type: 'shotEnd', id: 1 }));
    expect(foe.hp).toBe(hp);
  });
  it('길목에 있는 다른 상대가 대신 맞는다 (같은 편은 지나감)', () => {
    const s = createBattle([ent('코로몬'), ent('코로몬')], [ent('코로몬'), ent('코로몬')]);
    const [u, ally, far, near] = s.units;
    for (const f of s.units) { f.cd = 100; f.status = { id: 12, until: 1000 }; }
    u.status = undefined;
    Object.assign(u, { x: 100, y: 125, intent: { kind: 'special', skill: battleSkills('코로몬')[0] }, target: far.id });
    Object.assign(ally, { x: 150, y: 125 });
    Object.assign(far, { x: 360, y: 125 });
    Object.assign(near, { x: 230, y: 125 });
    const hits: BattleEvent[] = [];
    for (let i = 0; i < 40 && !hits.length; i++) hits.push(...stepBattle(s, () => .5).filter((e) => e.type === 'hit'));
    expect(hits).toEqual([expect.objectContaining({ from: 0, to: near.id, shot: 1 })]);
    expect(ally.hp).toBe(ally.maxHp);
  });
  it('몸 상자는 원본 셀 상자(원본 화면 좌표), 오른쪽을 보면 뒤집는다 (2026-12-30)', () => {
    const u = createBattle([{ speciesId: '오메가몬', stats: { hp: 100, tp: 0, atk: 1, def: 1, int: 1, spd: 1 }, personality: '솔직', mode: '일반' }], []).units[0];
    u.x = 120; u.y = 111; // 원본 x 104, 발끝 y (111+14)×272/250 = 136
    const b = hitBody(u, false), r = hitBody(u, true);
    expect(b.b - 136).toBeLessThanOrEqual(2);
    expect(b.r - 104).toBeCloseTo(104 - r.l, 5);
    expect(b.l - 104).toBeCloseTo(104 - r.r, 5);
  });
});

describe('floor food reservations', () => {
  it('restores food in the expanded farm without clipping to the old viewport', () => {
    const s = freshSave(0);
    const bounds = { x0: 90, x1: 1800, y0: 130, y1: 1110 };
    const foods = [{ kind: 'meat', x: 1450, y: 900 }];
    const restored = restoreFloorFood(s, foods, bounds);
    expect(restored).toEqual(foods);
    expect(restoreFloorFood(s, JSON.parse(JSON.stringify(restored)), bounds)).toEqual(foods);
  });
  it('먹이 청소는 남은 양과 관계없이 해당 재고 한 개만 폐기하고 육성 상태는 바꾸지 않는다', () => {
    for (const [kind,key] of [['meat','meat'],['pill','pills'],['rotten','rotten']] as const) {
      const s={...freshSave(0),meat:2,pills:2,rotten:2};
      const r=discardFloorFood(s,[{kind,x:200,y:300,remaining:5}],0);
      expect(r.ok).toBe(true);expect(r.foods).toEqual([]);expect(r.save[key]).toBe(1);
      expect(r.save.digimon).toBe(s.digimon);
      expect(discardFloorFood(r.save,r.foods,0)).toMatchObject({ok:false,save:r.save});
    }
  });
  it('청소 중 재접속한 먹이는 청소 표시 없이 복원하여 다시 치울 수 있다', () => {
    const foods=[{kind:'meat',x:200,y:300,sweeping:true,remaining:25}];
    expect(restoreFloorFood(freshSave(0),foods)).toEqual([{kind:'meat',x:200,y:300,remaining:25}]);
  });
  const foods: FloorFood[] = [{ kind: 'meat', x: 200, y: 300 }];
  it('direct feeding cannot consume the last meat reserved on the floor', () => {
    const s = { ...freshSave(0), meat: 1 };
    expect(availableFood(s, foods, 'meat')).toBe(0);
    expect(feedFromTray(s, foods, 1, 'meat')).toMatchObject({ ok: false, save: s });
    const r = eatFloorFood(s, foods, 1, 0);
    expect(r.ok).toBe(true);
    expect(r.save.meat).toBe(0);
    expect(r.foods).toHaveLength(0);
    expect(eatFloorFood(r.save, r.foods, 1, 0).ok).toBe(false);
  });
  it('direct feeding and floor feeding each consume exactly one item', () => {
    const s = { ...freshSave(0), meat: 2, digimon: [{ ...newDigimon(1, '깜몬'), hunger: 0 }] };
    const direct = feedFromTray(s, foods, 1, 'meat');
    expect(direct.ok).toBe(true);
    expect(availableFood(direct.save, foods, 'meat')).toBe(0);
    const floor = eatFloorFood(direct.save, foods, 1, 0);
    expect(floor.save.meat).toBe(0);
    // 고기 하나 = 배 4칸(포만감 400/종 용량), 두 개면 그 두 배(100까지)
    expect(floor.save.digimon[0].hunger).toBeCloseTo(Math.min(100, 800 / getSpecies('깜몬').size));
    expect(s.meat).toBe(2);
    expect(foods).toHaveLength(1);
  });
  it('refused food stays on the floor without spending inventory', () => {
    const base = freshSave(0);
    for (const patch of [{ hunger: 100 }, { isEgg: true }]) {
      const s = { ...base, digimon: [{ ...base.digimon[0], ...patch }] };
      const r = eatFloorFood(s, foods, 1, 0);
      expect(r.ok).toBe(false);
      expect(r.save).toBe(s);
      expect(r.foods).toBe(foods);
    }
    const s = { ...base, rotten: 1, digimon: [{ ...base.digimon[0], sick: true }] };
    const rotten: FloorFood[] = [{ kind: 'rotten', x: 200, y: 300 }];
    expect(eatFloorFood(s, rotten, 1, 0)).toMatchObject({ ok: false, foods: rotten, save: s });
  });
  it('rotten food reservations are independent of meat and retain illness rules', () => {
    const s = { ...freshSave(0), rotten: 2 };
    const rotten: FloorFood[] = [{ kind: 'rotten', x: 200, y: 300 }];
    const direct = feedFromTray(s, rotten, 1, 'rotten');
    expect(feedFromTray(direct.save, rotten, 1, 'rotten').ok).toBe(false);
    const r = eatFloorFood(direct.save, rotten, 1, 0);
    expect(r.save.rotten).toBe(0);
    expect(r.save.digimon[0]).toMatchObject({ sick: true, penalties: 1 });
    expect(r.save.meat).toBe(s.meat);
  });
  it('old saves keep valid reservations and repair excess or invalid entries once', () => {
    const s = { ...freshSave(0), meat: 1, rotten: 0, pills: 0 };
    const restored = restoreFloorFood(s, [...foods, ...foods, null, { kind: 'pill', x: 1, y: 1 }, { kind: 'rotten', x: 200, y: 300 }]);
    expect(restored).toEqual(foods);
    expect(restoreFloorFood(s, JSON.parse(JSON.stringify(restored)))).toEqual(restored);
    expect(restoreFloorFood(s, null)).toEqual([]);
  });
});

/** 테스트는 부화한 깜몬에서 시작한다 */
const freshSave = (now: number): SaveData => ({ ...freshEggSave(now), digimon: [newDigimon(1, '깜몬')] });
const only = (s: SaveData): Digimon => s.digimon[0];
const withMon = (s: SaveData, patch: Partial<Digimon>): SaveData => ({ ...s, digimon: [{ ...s.digimon[0], ...patch }] });

// 원본 배설(형규 지정 2026-12-05, overlay9_18 롬 확인): 세대별 간격만 쓰고 식사·하루 횟수와는 관계없다
describe('똥 누는 자리: 쉬는 중·바닥 깊이 2 이상일 때만 (원본 0x02119AC4, 2026-12-06)',()=>{
  const awake=(id='아구몬'):SaveData=>({...freshEggSave(0),clock:7*60,
    digimon:[{...newDigimon(1,id,()=>.5),personality:'솔직',hunger:100,poopTimer:700,
      restCycle:{species:id,awakeLeft:5000,sleepLeft:0}}]});
  const poops=(r:{events:{type:string}[]})=>r.events.filter(e=>e.type==='poop').length;
  it('poopDue: 깨어 있고 빈사·알이 아니며 타이머가 간격(성장기 600분)을 넘었을 때만. 동물원도 똥은 눈다(자동 빗자루가 치움)',()=>{
    const d=only(awake());
    expect(poopDue(d)).toBe(true);
    expect(poopDue({...d,poopTimer:600})).toBe(false);
    expect(poopDue({...d,dying:true})).toBe(false);
    expect(poopDue({...d,isEgg:true})).toBe(false);
    expect(poopDue({...d,restCycle:{species:d.speciesId,awakeLeft:0,sleepLeft:100}})).toBe(false);
    expect(poopDue({...d,cage:'동물원'})).toBe(true);
  });
  it('tickFarm: 화면이 자리가 안 된다고 하면 누지 않고 타이머를 그대로 쌓는다. 되면 그 분에 눈다',()=>{
    const asked:number[]=[];
    const r1=tickOnce(awake(),()=>.5,false,[],new Set(),'clock',(uid:number)=>{asked.push(uid);return false;});
    expect(poops(r1)).toBe(0);expect(asked).toEqual([1]);expect(only(r1.save)).toMatchObject({poop:0,poopTimer:701});
    const r2=tickOnce(r1.save,()=>.5,false,[],new Set(),'clock',()=>true);
    expect(poops(r2)).toBe(1);expect(only(r2.save)).toMatchObject({poop:1,poopTimer:0});
    // 똥 시간이 아니면 묻지도 않는다
    const s=awake();s.digimon[0].poopTimer=10;let called=false;
    tickOnce(s,()=>.5,false,[],new Set(),'clock',()=>{called=true;return true;});expect(called).toBe(false);
  });
  it('poopNow: 화면이 쉬는 디지몬을 보고 바로 누게 한다. 시간이 아니면 그대로, 바닥 상한이면 스트레스 +1·타이머 절반',()=>{
    const s=awake();
    const r=poopNow(s,1);expect(r.events).toEqual([{type:'poop',uid:1}]);expect(only(r.save)).toMatchObject({poop:1,poopTimer:0});
    expect(s.digimon[0].poop).toBe(0);
    const not=poopNow(r.save,1);expect(not.events).toEqual([]);expect(not.save).toBe(r.save);
    expect(poopNow(s,99).save).toBe(s);
    const full=poopNow({...s,digimon:[{...only(s),poop:POOP_MAX,stress:10}]},1);
    expect(full.events).toEqual([]);expect(only(full.save)).toMatchObject({poop:POOP_MAX,poopTimer:350,stress:11});
  });
  it('똥 상한은 시설마다 정원(모양 칸 수 × 2), 그 시설 디지몬 똥을 합쳐 센다 (원본 0x02111944·arm9 0x0204F318, 형규 지정 2026-12-14)',()=>{
    const base=only(awake());
    const inLot=(uid:number,poop:number,patch:Partial<typeof base>={})=>({...base,uid,cage:'공터',cageInstance:'공터#1',poop,...patch});
    expect(poopCap(inLot(1,0))).toBe(2);expect(poopCap({...base,cage:'운동장',cageInstance:'운동장#1'})).toBe(6);
    expect(poopCap({...base,cageInstance:null})).toBe(null);expect(poopCap({...base,cage:'기본 케이지',cageInstance:'기본 케이지#1'})).toBe(null);
    // 공터(1칸, 상한 2)에 다른 디지몬 똥 2개 → 못 누고 스트레스 +1·타이머 절반
    const full={...awake(),digimon:[inLot(1,0,{stress:0}),inLot(2,2,{poopTimer:0})]};
    const r=poopNow(full,1);expect(r.events).toEqual([]);expect(r.save.digimon[0]).toMatchObject({poop:0,poopTimer:350,stress:1});
    // 같은 분에 둘 다 똥 시간이면 하나만 누고 나머지는 상한
    const both={...awake(),digimon:[inLot(1,1,{stress:0}),inLot(2,0,{stress:0})]};
    const t=tickFarm(both,()=>.5,false,[],new Set(),'clock',()=>true);
    expect(poops(t)).toBe(1);expect(t.save.digimon.reduce((n,d)=>n+d.poop,0)).toBe(2);
    expect(t.save.digimon[1]).toMatchObject({poop:0,stress:expect.any(Number)});expect(t.save.digimon[1].poopTimer).toBeLessThan(700);
    // 다른 시설 똥은 세지 않는다
    expect(poopNow({...awake(),digimon:[inLot(1,0),{...inLot(2,2),cageInstance:'공터#2'}]},1).events).toEqual([{type:'poop',uid:1}]);
  });
});

describe('원본 배설 간격',()=>{
  const awake=(id='워그레이몬'):SaveData=>({...freshEggSave(0),clock:7*60,meat:20,rotten:3,
    digimon:[{...newDigimon(1,id,()=>.5),personality:'솔직',hunger:100,
      restCycle:{species:id,awakeLeft:5000,sleepLeft:0}}]});
  const poops=(r:{events:{type:string}[]})=>r.events.filter(e=>e.type==='poop').length;
  it('세대별 간격: 유년기Ⅰ 3시간·Ⅱ 6·성장기 10·성숙기 12·완전체 14·궁극체 14시간 (0x0212B2B8, 시간 단위 60분)',()=>{
    expect([1,2,3,4,5,6].map(poopInterval)).toEqual([180,360,600,720,840,840]);
  });
  it('타이머가 간격보다 커지는 분에 한 번 누고 0부터 다시 센다',()=>{
    const s=awake();s.digimon[0].poopTimer=839;
    const r1=tickOnce(s,()=>.5);expect(poops(r1)).toBe(0);expect(only(r1.save).poopTimer).toBe(840);
    const r2=tickOnce(r1.save,()=>.5);expect(poops(r2)).toBe(1);expect(only(r2.save)).toMatchObject({poop:1,poopTimer:0});
  });
  it('하루 종일 깨어 있으면 궁극체는 14시간 간격이라 하루(7~24시) 한 번',()=>{
    expect(poops(advance(awake(),ticks(17*60-1),()=>.5))).toBe(1);
    expect(poops(advance(awake('아구몬'),ticks(17*60-1),()=>.5))).toBe(1); // 성장기 10시간
  });
  it('하루 횟수 제한이 없다: 간격이 차면 같은 날에도 계속 눈다',()=>{
    let s=awake();
    for(let i=0;i<6;i++){
      s={...s,digimon:[{...only(s),poopTimer:841}]};
      const r=tickOnce(s,()=>.5);expect(poops(r)).toBe(1);
      s=cleanOne(r.save,1).save;
    }
  });
  it('먹어도 배설 타이머는 그대로다 (식후 배설 없음)',()=>{
    const s=awake('아구몬');s.digimon[0]={...only(s),hunger:30,poopTimer:123};
    for(const r of [feed(s,1),feedRotten(s,1),biteFloorFood(s,[{kind:'meat',x:0,y:0}],1,0)]){
      expect(r.ok).toBe(true);expect(only(r.save).poopTimer).toBe(123);expect('bowel' in only(r.save)).toBe(false);
    }
  });
  it('낮잠 중에도 타이머는 세고 누지는 않으며, 깨면 바로 눈다 (원본 0x02118228)',()=>{
    const s=awake();s.digimon[0]={...only(s),poopTimer:838,restCycle:{species:'워그레이몬',awakeLeft:0,sleepLeft:10}};
    const r=advance(s,ticks(9),()=>.5);expect(poops(r)).toBe(0);expect(only(r.save).poopTimer).toBe(847);
    const woke=advance(r.save,ticks(3),()=>.5);expect(poops(woke)).toBe(1);
  });
  it('밤에는 시계가 멈춰 타이머도 멈춘다',()=>{
    const s=awake();s.clock=23*60+59;s.digimon[0].poopTimer=500;
    const r=endDay(s,()=>.5);expect(poops(r)).toBe(0);expect(only(r.save).poopTimer).toBe(500);
  });
  it('바닥에 5개면 새로 못 누고 스트레스 +1·타이머 절반 (원본 0x0211ED74)',()=>{
    const s=awake();s.digimon[0]={...only(s),poop:5,poopTimer:841,stress:10};
    const r=tickFarm(s,()=>.5);expect(poops(r)).toBe(0);
    expect(only(r.save).poop).toBe(5);expect(only(r.save).poopTimer).toBe(421);expect(only(r.save).stress).toBeGreaterThanOrEqual(11);
  });
  it('옛 저장은 식후 예약·하루 횟수(bowel)를 지우고 타이머·바닥 똥은 그대로, 동물원·목장도 똥은 누고 자동 빗자루가 치운다',()=>{
    const s=awake();s.digimon[0]={...only(s),poop:2,poopTimer:77,bowel:{day:0,count:4,mealDueAt:9*60}} as Digimon;
    const loaded=upgradeSave(JSON.parse(JSON.stringify(s)));
    expect('bowel' in only(loaded)).toBe(false);expect(only(loaded)).toMatchObject({poop:2,poopTimer:77});
    for(const cage of ['동물원','목장']){
      const next=tickFarm({...loaded,digimon:[{...only(loaded),cage,cageInstance:'z',poopTimer:999}]},()=>.5);
      expect(poops(next)).toBe(1);expect(only(next.save).poop).toBe(0);expect(only(next.save).poopTimer).toBe(0);
    }
  });
});

describe('동물원·목장 자동 돌봄 (원본 0x0211165C)',()=>{
  const zoo=(patch:Partial<Digimon>={},meat=10):SaveData=>({...freshEggSave(0),clock:10*60,meat,
    digimon:[{...newDigimon(1,'아구몬',()=>.5),personality:'솔직',cage:'동물원',cageInstance:'z',hunger:100,
      restCycle:{species:'아구몬',awakeLeft:5000,sleepLeft:0},...patch}]});
  it('먹이를 원함: 배 < 종 용량 ÷ 2(나머지 버림). 알·잠·빈사는 아니다 (0x0211A3C8)',()=>{
    const size=getSpecies('아구몬').size,unit=100/size,half=Math.floor(size/2);
    const d=only(zoo());
    expect(wantsFood({...d,hunger:(half-1)*unit})).toBe(true);
    expect(wantsFood({...d,hunger:half*unit})).toBe(false);
    expect(wantsFood({...d,hunger:0,dying:true})).toBe(false);
    expect(wantsFood({...d,hunger:0,restCycle:{species:'아구몬',awakeLeft:0,sleepLeft:5}})).toBe(false);
    expect(AUTO_CARE).toEqual({frames:41,sweepFoodBefore:240});
  });
  it('바닥 먹이 한계: 1마리면 1개, 2마리 이상이면 2개 (0x021116E0)',()=>{
    expect([1,2,3,8].map(autoCareFoodLimit)).toEqual([1,2,2,2]);
  });
  it('화면이 멈춘 동안: 먹이를 원하면 고기 재고 1개를 바로 먹는다. 바닥에 예약된 고기는 쓰지 않는다',()=>{
    const r=tickFarm(zoo({hunger:10}),()=>.5);
    expect(r.save.meat).toBe(9);expect(only(r.save).hunger).toBeGreaterThan(10);
    const kept=tickFarm(zoo({hunger:10},2),()=>.5,false,[],new Set(),'clock',undefined,{reservedMeat:2});
    expect(kept.save.meat).toBe(2);expect(only(kept.save).hunger).toBe(10);
    const full=tickFarm(zoo({hunger:80}),()=>.5);expect(full.save.meat).toBe(10);
  });
  it('화면이 돌면 엔진은 먹이·똥을 건드리지 않는다(화면이 0.7초마다 고기를 놓고 빗자루를 보낸다)',()=>{
    const r=tickFarm(zoo({hunger:10,poop:1}),()=>.5,false,[],new Set(),'animation',()=>false,{screen:true});
    expect(r.save.meat).toBe(10);expect(only(r.save)).toMatchObject({hunger:10,poop:1});
  });
  it('일반 케이지·자유 구역은 자동 돌봄이 없다',()=>{
    for(const patch of [{cage:'기본 케이지'},{cage:'동물원',cageInstance:null}] as Partial<Digimon>[]){
      const r=tickFarm(zoo({hunger:10,poop:1,...patch}),()=>.5);
      expect(r.save.meat).toBe(10);expect(only(r.save).poop).toBe(1);
    }
  });
  it('밤(하루 마감)에는 돌보지 않는다',()=>{
    const r=endDay({...zoo({hunger:10}),clock:23*60+59},()=>.5);expect(r.save.meat).toBe(10);
  });
});

describe('data', () => {
  it('parses the evolution table', () => {
    expect(Object.keys(SPECIES).length).toBeGreaterThan(200);
    expect(getSpecies('아구몬').stage).toBe(3);
    expect(getSpecies('아구몬').evos.map((e) => e.to)).toEqual(['지오그레이몬', '그레이몬', '메라몬', '버드라몬', '레오몬', '모노크로몬', '스카몬', '티라노몬']);
    expect(getSpecies('워그레이몬').stage).toBe(6);
    expect(parseCond('용60+배틀14+승률50+에그1')).toEqual({ ap: { 용: 60 }, battles: 14, winRate: 50, eggs: 1 });
  });
  it('every evolution target and habitat exists, and stages go up by one', () => {
    for (const s of Object.values(SPECIES)) for (const e of s.evos) expect(getSpecies(e.to).stage, `${s.id}>${e.to}`).toBe(s.stage + 1);
    for (const f of FIELDS) for (const [name] of f.spawns) expect(SPECIES[name], `${f.id}:${name}`).toBeDefined();
  });
  it('진화 루트 개편 (2027-01-01): 갈래마다 조건을 딱 채우면 그 디지몬이 되고, 하나라도 1 모자라면 그 갈래는 열리지 않는다', () => {
    let routes = 0;
    for (const sp of Object.values(SPECIES)) for (const { to, cond } of sp.evos) {
      routes++;
      const d = newDigimon(1, sp.id, () => 0.5);
      for (const [k, v] of Object.entries(cond.ap ?? {})) { d.ap[k as keyof typeof d.ap] = v; if (sp.id !== '파일드라몬') expect(v, `${sp.id}>${to}`).toBeLessThanOrEqual(110); }
      if (cond.resist) d.resistTrained = { ...cond.resist };
      d.battles = cond.battles ?? 0; d.wins = Math.ceil((d.battles * (cond.winRate ?? 0)) / 100);
      d.eggs = cond.eggs ?? 0; d.penalties = cond.penalties ?? 0;
      if (cond.time) d.stageAge = LIFE[sp.stage];
      expect(findEvolution(d, 10, 9999), `${sp.id}>${to}`).toEqual({ kind: 'evolve', to });
      for (const k of Object.keys(cond.ap ?? {}) as (keyof typeof d.ap)[]) expect(meets({ ...d, ap: { ...d.ap, [k]: d.ap[k] - 1 } }, cond), `${sp.id}>${to} ${k}`).toBe(false);
      if (cond.battles) expect(meets({ ...d, battles: cond.battles - 1, wins: cond.battles - 1 }, cond), `${sp.id}>${to} 배틀`).toBe(false);
    }
    expect(routes).toBe(596);
  });
  it('물려받은 전적만으로는 연달아 진화하지 않고, 진화한 뒤 배틀을 한 번 하면 진화한다 (2027-01-01)', () => {
    const base = { ...freshSave(0), champion: true };
    const koro = { ...newDigimon(1, '코로몬', () => 0.5), battles: 30, wins: 30 };
    const first = evaluateEvolutions({ ...base, digimon: [koro] }, () => 0.5).save;
    expect(only(first)).toMatchObject({ speciesId: '아구몬', battles: 30, evolvedAtBattles: 30 });
    // 같은 전적으로는 그대로 아구몬. 화면에는 한 번 더 필요하다고 보인다
    expect(evaluateEvolutions(first, () => 0.5).events).toHaveLength(0);
    expect(explain(only(first), parseCond('배틀11'))).toEqual([{ label: '배틀 11회 이상 (현재 30, 진화한 뒤 1회 더 필요)', met: false, mask: '???', progress: 1 }]);
    // 배틀 한 번이면 그레이몬
    expect(findEvolution({ ...only(first), battles: 31, wins: 31 }, 9, 999)).toEqual({ kind: 'evolve', to: '그레이몬' });
    // 속성을 새로 채운 갈래는 배틀을 더 기다리지 않는다
    expect(findEvolution({ ...only(first), ap: { ...only(first).ap, 용: 20 } }, 9, 999)).toEqual({ kind: 'evolve', to: '지오그레이몬' });
    // 기록이 없는 옛 저장은 예전처럼 판정하고, 디지에그가 되면 기록을 지운다
    expect(findEvolution({ ...only(first), evolvedAtBattles: undefined }, 9, 999)).toEqual({ kind: 'evolve', to: '그레이몬' });
    const reborn = tickOnce(withMon(freshSave(0), { speciesId: '워그레이몬', stageAge: LIFE[6] - 1, hunger: 100, battles: 40, evolvedAtBattles: 35 }), seeded(1)).save;
    expect(only(reborn)).toMatchObject({ isEgg: true, battles: 0 });
    expect(only(reborn).evolvedAtBattles).toBeUndefined();
  });
  it('calendar', () => {
    expect(dateOf(480)).toMatchObject({ year: 1, seasonName: '봄', day: 1, hour: 8 });
    expect(dateOf(1440 * 20)).toMatchObject({ seasonName: '가을', day: 5 }); // 계절 8일
  });
});

describe('evolution', () => {
  it('깜몬 evolves by time into 코로몬 at the end of its lifespan', () => {
    const r = advance(withMon(freshSave(0), { hunger: 100 }), ticks(LIFE[1]), seeded(1));
    expect(only(r.save).speciesId).toBe('코로몬');
  });
  it('AP from a training cage changes the branch', () => {
    // 시설 결과·변동을 고정하여 진화 분기를 확인한다
    let s = withMon(freshSave(0), { hunger: 100, personality: '쿨' });
    s = { ...s, cages: [...s.cages, '묘지'] };
    if (only(s).isEgg) s = advance(s, ticks(EGG_MINUTES), () => 0.5).save; // 알은 사육 틱 60번(게임 2시간) 뒤 부화
    // 묘지 기본 결과는 암흑+5에 변동 -1. 재배치 여섯 번으로20을 넘긴다.
    for (let i = 0; i < 6; i++) {
      s = setCage(s, 1, '묘지').save;
      s = advance(s, 20, () => 0.5).save;
      if (i === 0) expect(only(advance(s, 60, () => 0.5).save).ap['암흑']).toBe(4); // 그대로 두면 더 훈련하지 않는다
      s = setCage(s, 1, '기본 케이지').save;
      s = advance(s, 1, () => 0.5).save;
      // 훈련은 현재 HP를 깎는다(원본 부가 명령1). 이 테스트는 분기만 보므로 쉬게 해서 HP를 채운다
      s = { ...s, digimon: s.digimon.map((d) => ({ ...d, hpNow: undefined })) };
    }
    const r = advance(s, ticks(8 * 60), () => 0.5);
    expect(only(r.save).speciesId).toBe('퍼그몬');
    expect(only(r.save).ap['암흑']).toBeLessThan(20);
  });
  it('원작 케이지: 큰 시설은 미니보다 많이 오르고, 목장은 먹이·똥을 알아서 처리, 링은 배틀 수를 올린다', () => {
    const train = (cage: string) => {
      let s = withMon(freshSave(0), { hunger: 100, personality: '쿨' });
      s = { ...s, cages: [...s.cages, cage] };
      s = setCage(s, 1, cage).save;
      return only(advance(s, 20, seeded(1)).save);
    };
    expect(train('미니 화산').ap['용']).toBe(3);
    expect(train('화산').ap['용']).toBe(5);
    expect(train('링').battles).toBe(1);
    let s = withMon(freshSave(0), { hunger: 55 });
    s = { ...s, cages: [...s.cages, '목장'] };
    s = setCage(s, 1, '목장').save;
    const r = advance(s, 8 * 60, seeded(1));
    expect(only(r.save).hunger).toBeGreaterThan(50);
    expect(only(r.save).poop).toBe(0);
    expect(CAGES.filter((c) => c.no > 0 && !c.jogress).length).toBe(34); // 원본 시설 표 37종에서 대기실·덮개와 미니 운동장(형규 지정 2027-01-02)을 뺀 수 (웹판 조그레스 케이지 제외)
    const relief = (cage: string) => {
      let z = withMon(freshSave(0), { hunger: 100, stress: 50 });
      z = { ...z, cages: [...z.cages, cage] };
      z = setCage(z, 1, cage).save;
      return only(advance(z, ticks(120), seeded(1)).save).stress;
    };
    // 원본 시설 상시 효과: 온천 3분마다 -1, 목장 6분마다 -1, 그 밖은 저절로 줄지 않는다(원본)
    expect(relief('온천')).toBe(10);
    expect(relief('목장')).toBe(30);
    expect(relief('절')).toBe(50);
    for (const cage of CAGES) expect(getCage(cage.id)).toBe(cage);
    expect(getCage('없는 시설')).toBe(CAGES[0]);
    expect(getCage('경기장').capacity).toBe(10);
  });
  it('계절: 여름은 훈련 효과가 높고, 겨울은 부상 위험도가 더 쌓인다', () => {
    const train = (clock: number, rng = seeded(1)) => {
      let s = withMon({ ...freshSave(0), clock }, { hunger: 100, personality: '쿨' });
      s = { ...s, cages: [...s.cages, '미니 화산'] };
      s = setCage(s, 1, '미니 화산').save;
      return advance(s, 20, rng);
    };
    const day = 1440, noon = 12 * 60;
    expect(only(train(noon).save).ap['용']).toBe(3); // 봄
    expect(only(train(8 * day + noon).save).ap['용']).toBe(5); // 여름: 원본 가산+2
    // 원본: 훈련마다 부상 위험도가 쌓이고(겨울 +1), 30을 넘으면 그 %로 부상
    const risk = (clock: number) => only(train(clock).save).injuryRisk ?? 0;
    expect(risk(noon)).toBe(1); // 미니 화산 부가 명령5 = 1
    expect(risk(24 * day + noon)).toBe(2);
    expect(only(train(noon).save).injured).toBe(false);
    const risky = (clock: number, i: number) => { let s = withMon({ ...freshSave(0), clock }, { hunger: 100, personality: '쿨', injuryRisk: 80 }); s = { ...s, cages: [...s.cages, '미니 화산'] }; s = setCage(s, 1, '미니 화산').save; return only(advance(s, 20, seeded(i)).save).injured; };
    expect(Array.from({ length: 50 }, (_, i) => risky(noon, i + 1)).filter(Boolean).length).toBeGreaterThan(20);
  });
  it('쓰다듬기를 시작하면 스트레스 -1, 놓으면 +1이고 위로 던지면 그대로 (원본 육성 상태8·7 진입)', () => {
    const s = withMon(freshSave(0), { stress: 50 });
    expect(only(petStart(s, 1)).stress).toBe(49);
    expect(only(dropped(s, 1, false)).stress).toBe(51);
    expect(only(dropped(s, 1, true)).stress).toBe(50);
    expect(only(petStart(withMon(freshSave(0), { stress: 0 }), 1)).stress).toBe(0);
    expect(only(dropped(withMon(freshSave(0), { stress: 100 }), 1, false)).stress).toBe(100);
    const egg = withMon(freshSave(0), { isEgg: true, stress: 10 });
    expect(dropped(egg, 1, false)).toBe(egg);
    expect(petStart(egg, 1)).toBe(egg);
  });
  it('쓰다듬은 분이 5를 넘을 때마다 유대 +1·스트레스 -1 (원본 0x21185C0). 짧은 터치는 1분', () => {
    let s = withMon(freshSave(0), { stress: 50 });
    for (let i = 0; i < PET.every; i++) {
      const r = pet(s, 1);
      expect(r.soothed).not.toBe(true);
      s = r.save;
    }
    expect(only(s)).toMatchObject({ stress: 50, petMinutes: 5 });
    const sixth = pet(s, 1);
    expect(sixth.soothed).toBe(true);
    expect(only(sixth.save)).toMatchObject({ stress: 49, bond: 1, petMinutes: 0 });
    // 누르는 동안 시간이 흘렀으면 뗄 때는 세지 않는다
    expect(only(pet(sixth.save, 1, () => 0.5, false).save).petMinutes).toBe(0);
    expect(pet(withMon(s, { isEgg: true }), 1).save.digimon[0].eggTaps).toBe(1); // 알은 두드리기(부화 횟수)
  });
  it('누르고 있는 디지몬은 사육 시간 1분마다 쓰다듬은 분이 는다', () => {
    const s = withMon(freshSave(0), { stress: 50, petMinutes: 5 });
    const r = tickFarm(s, seeded(1), false, [], new Set([1]));
    expect(r.events).toContainEqual({ type: 'petted', uid: 1, name: getSpecies(only(s).speciesId).name });
    expect(only(r.save)).toMatchObject({ bond: 1, petMinutes: 0 });
    expect(only(tickFarm(s, seeded(1)).save).petMinutes).toBe(5);
  });
  it('바닥에 오래 둔 고기·프로틴은 상한 먹이가 된다', () => {
    const s = { ...freshSave(0), meat: 2, pills: 1, rotten: 0 };
    const foods: FloorFood[] = [{ kind: 'meat', x: 1, y: 1, remaining: 40 }, { kind: 'pill', x: 2, y: 2 }];
    // 원본 신선도 60×24(overlay18 0x0210EE00)는 사육 틱 단위(0x0210F698이 [0x212C2C0+0x50]을 뺀다) → 게임 이틀
    expect(SPOIL_TICKS).toBe(1440);
    expect(SPOIL_MINUTES).toBe(2880);
    const early = ageFloorFood(s, foods, SPOIL_TICKS - 1);
    expect(early.spoiled).toBe(0);
    const late = ageFloorFood(early.save, early.foods, 1);
    expect(late.foods.map((f) => f.kind)).toEqual(['rotten', 'rotten']);
    expect(late.save).toMatchObject({ meat: 1, pills: 0, rotten: 2 });
    expect(restoreFloorFood(early.save, JSON.parse(JSON.stringify(early.foods)))[0].ticks).toBe(SPOIL_TICKS - 1);
    // 예전 저장(age = 게임 분)은 틱으로 옮긴다
    expect(restoreFloorFood(s, [{ kind: 'meat', x: 1, y: 1, age: 1000 }])[0].ticks).toBe(500);
  });
  it('먹이가 상하거나 저장을 복원해도 케이지 소속과 내부 좌표를 보존한다', () => {
    const s = { ...freshSave(0), meat: 1, rotten: 0 };
    const food: FloorFood = {kind:'meat', x:200, y:300, remaining:40, cageId:'clinic', cagePosition:{id:'clinic',x:25,y:-10}};
    const spoiled = ageFloorFood(s, [food], SPOIL_TICKS);
    expect(spoiled.foods[0]).toEqual({...food, kind:'rotten', remaining:undefined});
    const restored = restoreFloorFood(spoiled.save, JSON.parse(JSON.stringify(spoiled.foods)));
    expect(restored).toEqual(spoiled.foods);
    const invalid = restoreFloorFood(spoiled.save,[{...spoiled.foods[0],cagePosition:{id:'clinic',x:NaN,y:0}}]);
    expect(invalid[0].cagePosition).toBeUndefined();
  });
  it('예전 임시 케이지 이름은 원작 이름으로 옮겨진다', () => {
    const old = withMon(freshSave(0), { cage: '미니 수영장' });
    const s = upgradeSave({ ...old, cages: [...old.cages, '미니 수영장', '백신 연구실', '미니 묘지'] });
    expect(s.cages).toEqual(expect.arrayContaining(['미니 해변', '병원', '묘지']));
    expect(s.cages).not.toContain('미니 수영장');
    expect(only(s).cage).toBe('미니 해변');
  });
  it('battle count evolves 코로몬 into 아구몬, and rank gates the next stage', () => {
    const base = withMon(freshSave(0), { speciesId: '코로몬', battles: 5, stageAge: 1200 });
    expect(findEvolution(only(base), 1, 100)).toEqual({ kind: 'evolve', to: '아구몬' });
    const agu = { ...only(base), speciesId: '아구몬', battles: 11, stageAge: 2400 };
    expect(findEvolution(agu, 1, 100)).toEqual({ kind: 'blocked', to: '그레이몬', reason: 'rank' });
    expect(findEvolution(agu, 2, 100)).toEqual({ kind: 'blocked', to: '그레이몬', reason: 'rank' });
    expect(findEvolution(agu, 3, 100)).toEqual({ kind: 'evolve', to: '그레이몬' }); // 레드 테이머부터 성숙기
    expect(findEvolution(agu, 3, 2)).toEqual({ kind: 'evolve', to: '그레이몬' }); // 사육 용량 아구몬 14G → 그레이몬 16G (원본 종 표 +33)
    expect(findEvolution(agu, 3, 1)).toEqual({ kind: 'blocked', to: '그레이몬', reason: 'capacity' });
    expect(maxStageForRank(7)).toBe(6);
  });
  it('코로몬의 다섯 번째 배틀 직후 성장 대기나 시간 진행 없이 아구몬으로 진화한다', () => {
    let s = withMon(freshSave(0), { speciesId: '코로몬', stageAge: 0, battles: 0 });
    for (let i = 1; i <= 5; i++) {
      s = { ...s, digimon: s.digimon.map(d => applyBattleResult(d, false, false, () => 0.9)) };
      const clock = s.clock, hunger = only(s).hunger;
      const r = evaluateEvolutions(s, () => 0.5, new Set([1]));
      expect(r.events.filter(e => e.type === 'evolved')).toHaveLength(i === 5 ? 1 : 0);
      expect(r.save.clock).toBe(clock);expect(only(r.save).hunger).toBe(hunger);
      s = r.save;
    }
    expect(only(s).speciesId).toBe('아구몬');expect(only(s).battles).toBe(5);expect(only(s).stageAge).toBe(0);
    expect(s.seen).toContain('아구몬');expect(evaluateEvolutions(s).events).toHaveLength(0);
  });
  it('배틀 직후에도 분기 우선순위·추가 속성·시간 진화·랭크 제한을 보존한다', () => {
    const d = { ...newDigimon(1, '코로몬'), battles: 5, stageAge: 0 };
    expect(findEvolution(d, 1, 100)).toEqual({ kind: 'evolve', to: '아구몬' });
    d.ap.용 = 20;
    const r = evaluateEvolutions({ ...freshSave(0), digimon: [d] }, () => 0.5);
    expect(only(r.save).speciesId).toBe('브이몬');expect(only(r.save).ap.용).toBe(0); // 원본: 진화하면 속성·종족 수치는 0부터
    expect(findEvolution({ ...d, battles: 4 }, 1, 100)).toBeNull();
    expect(findEvolution({ ...newDigimon(1, '코로몬'), stageAge: 0 }, 1, 100)).toBeNull();
    expect(findEvolution({ ...newDigimon(1, '아구몬'), battles: 11 }, 1, 100)?.kind).toBe('blocked');
  });
  it('동시 진화는 남은 용량을 순서대로 사용하고 비출전 개체·알은 그대로 둔다', () => {
    const digimon = ['코로몬', '코로몬', '코로몬', '깜몬'].map((name, i) => ({ ...newDigimon(i + 1, name), battles: i < 2 ? 5 : 0 }));
    // 그린 테이머 용량 64G: 코로몬 12G×3 + 깜몬 12G + 랭크에 막힌 아구몬 14G = 62G → 남은 2G(코로몬→아구몬 한 마리분)
    const filler = [{ ...newDigimon(5, '아구몬'), battles: 0 }];
    const s = { ...freshSave(0), digimon: [...digimon, ...filler] };
    expect(s.digimon.reduce((sum,d)=>sum+getSpecies(d.speciesId).cap,0)).toBe(62);
    const r = evaluateEvolutions(s, () => 0.5, new Set([1, 2]));
    expect(r.events.filter(e=>e.type==='evolved')).toHaveLength(1);
    expect(r.save.digimon.map(d=>d.speciesId)).toEqual(['아구몬', '코로몬', '코로몬', '깜몬', '아구몬']);
    const egg = { ...digimon[0], isEgg: true };
    expect(evaluateEvolutions({ ...s, digimon: [egg] }).events).toHaveLength(0);
    expect(evaluateEvolutions(s, () => 0.5, new Set([4])).events).toHaveLength(0);
  });
  it('속성 조건은 태어난 직후에도 진화하며 조건표에 임시20% 대기를 붙이지 않는다', () => {
    const d = newDigimon(1, '코로몬', () => .5);d.ap.물 = 45;
    expect(d.stageAge).toBe(0);
    expect(findEvolution(d, 1, 100)).toEqual({ kind: 'evolve', to: '스노우아구몬' });
    expect(explain(d, { ap: { 물: 45 } })).toHaveLength(1);
    expect(hints(d, new Set(['스노우아구몬'])).find(h => h.name === '스노우아구몬')?.ready).toBe(true);
    expect(findEvolution({ ...newDigimon(2, '코로몬'), stageAge: LIFE[2] - 1 }, 1, 100)).toBeNull();
    expect(findEvolution({ ...newDigimon(2, '코로몬'), stageAge: LIFE[2] }, 1, 100)?.to).toBe('토이아구몬');
  });
  it('훈련으로 조건을 채운 바로 그 분에 진화하고 다음 시간을 기다리지 않는다', () => {
    const d = newDigimon(1, '코로몬', () => .5);d.ap.물 = 44;d.cage = '해변';d.trainMinutes = 14;d.hunger = 100;
    d.restCycle = { species: d.speciesId, awakeLeft: 5000, sleepLeft: 0 };
    const s = { ...freshSave(0), digimon: [d] };
    const r = tickFarm(s, () => .5);
    expect(r.save.clock).toBe(s.clock + 1);expect(only(r.save).speciesId).toBe('스노우아구몬');
    expect(r.events.map(e => e.type)).toEqual(expect.arrayContaining(['trained', 'evolved']));
    expect(only(r.save).stageAge).toBe(0);
  });
  it('용량과 랭크 제한이 풀린 즉시 시간 진행 없이 다시 진화한다', () => {
    const d = newDigimon(1, '코로몬');d.ap.물 = 45;
    const filler = [newDigimon(5, '그레이몬')]; // 코로몬 12G×4 + 그레이몬 16G = 64G 가득
    const full = { ...freshSave(0), digimon: [d, ...[2,3,4].map(uid=>newDigimon(uid, '코로몬')), ...filler] };
    expect(evaluateEvolutions(full).events).toHaveLength(0);
    const freed = { ...full, digimon: full.digimon.filter(x=>x.uid!==4) }, r = evaluateEvolutions(freed, () => .5);
    expect(r.save.digimon.find(x=>x.uid===1)!.speciesId).toBe('스노우아구몬');expect(r.save.clock).toBe(full.clock);
    const agu = { ...newDigimon(1, '아구몬'), battles: 11 };
    const locked = { ...freshSave(0), digimon: [agu], titles: rankUp(2) };
    expect(tamerRank(locked)).toBe(2);expect(evaluateEvolutions(locked).events).toHaveLength(0);
    const promoted = { ...locked, titles: rankUp(3) }, ready = evaluateEvolutions(promoted);
    expect(only(ready.save).speciesId).toBe('그레이몬');expect(ready.save.clock).toBe(locked.clock);
  });
  it('전체 종의 빠른 진화 판정은 화면의 모든 조건 표시와 일치한다', () => {
    for (const sp of Object.values(SPECIES)) {
      const d = newDigimon(1, sp.id, () => 0.5);
      for (const { cond } of sp.evos) {
        for (const n of [0, 1, 10, 1000]) {
          const candidate = { ...d, battles: n, wins: Math.floor(n * 0.75), eggs: n, penalties: n, stageAge: n * 1440 };
          for (const key of Object.keys(cond.ap ?? {}) as (keyof typeof d.ap)[]) candidate.ap[key] = n;
          expect(meets(candidate, cond)).toBe(explain(candidate, cond).every(c => c.met));
        }
      }
    }
  });

  it('같은 사육 틱의 뒤쪽 개체가 로스트되어 용량이 비워져도 앞의 대기 개체가 즉시 진화한다', () => {
    const digimon = [1,2,3,4].map(uid=>newDigimon(uid, '코로몬',()=>.5));digimon[0].ap.물 = 45;
    digimon[3].sick = true;digimon[3].sickMinutes = 2879;digimon[3].dying = true;digimon[3].dyingMinutes = 1440;
    const s = { ...freshSave(0), digimon }, r = tickFarm(s,()=>.5);
    expect(r.events.some(e=>e.type==='lost'&&e.uid===4)).toBe(true);
    expect(r.events.filter(e=>e.type==='evolved'&&e.uid===1)).toHaveLength(1);
    expect(only(r.save).speciesId).toBe('스노우아구몬');expect(r.save.clock).toBe(s.clock+1);
  });
  it('rotten meat causes sickness and a penalty', () => {
    let s = { ...freshSave(0), rotten: 2 };
    s = feedRotten(s, 1).save;
    s = feedRotten(s, 1).save;
    expect(only(s).sick).toBe(true);
    expect(only(s).penalties).toBe(1);
  });
  it('a final-stage Digimon reverts to an egg; with no Baby I memory it hatches as a random original Baby I', () => {
    let s = withMon(freshSave(0), { speciesId: '워그레이몬', stageAge: LIFE[6] - 1, hunger: 100, memory: undefined });
    s = tickOnce(s, seeded(1)).save;
    expect(only(s).isEgg).toBe(true);
    expect(only(s).eggs).toBe(1);
    s = advance(s, ticks(EGG_MINUTES), seeded(1)).save;
    expect(ORIGINAL_BABY_I).toContain(only(s).speciesId);
    // 여러 번 해 보면 여러 종이 나온다 (예전엔 늘 깜몬)
    const babies = new Set([1, 2, 3, 4, 5, 6].map((n) => only(advance(tickOnce(withMon(freshSave(0), { speciesId: '워그레이몬', stageAge: LIFE[6] - 1, hunger: 100, memory: undefined }), seeded(n)).save, ticks(EGG_MINUTES), seeded(n * 7)).save).speciesId));
    expect(babies.size).toBeGreaterThan(1);
    expect(randomBabyI(() => 0.999)).toBe('푸치몬');
  });
  it('시작 알은 깜몬으로 부화하고, 예전 저장의 한 번도 살지 않은 알도 원래 유년기로 태어난다', () => {
    const fresh = freshEggSave(0);
    expect(fresh.digimon[0].memory?.first[1]).toBe('깜몬');
    const { memory: _m, ...oldEgg } = fresh.digimon[0];
    const up = upgradeSave({ ...fresh, digimon: [{ ...oldEgg, originBaby: '푸니몬' }] });
    expect(up.digimon[0].memory?.first[1]).toBe('푸니몬');
    // 디지에그화를 거친 기억 없는 알은 그대로 (부화 때 무작위)
    const again = upgradeSave({ ...fresh, digimon: [{ ...oldEgg, eggs: 2 }] });
    expect(again.digimon[0].memory?.first?.[1]).toBeUndefined();
  });
  it('마지막 한 마리도 원작처럼 로스트된다 (원본 0x2119B2C·0x211F680에 남은 수 확인 없음, 형규 지정 2026-12-25)', () => {
    const s = withMon(freshSave(0), { speciesId: '아구몬', stageAge: LIFE[3] + 1439, hunger: 100, battles: 0 });
    const r = tickFarm(s, seeded(1));
    expect(r.save.digimon.length).toBe(0);
    expect(r.events.some((e) => e.type === 'lost')).toBe(true);
  });
});

describe('battle', () => {
  it('is deterministic and ends', () => {
    const run = () => runBattle(makeEnemies(3, 3, 1, seeded(1)), makeEnemies(3, 3, 1, seeded(2)), seeded(3));
    const a = run();
    expect(a.over).toBe(true);
    expect(run().units.map((u) => u.hp)).toEqual(a.units.map((u) => u.hp));
  });
  it('a higher stage team wins', () => {
    let wins = 0;
    for (let i = 0; i < 20; i++) if (runBattle(makeEnemies(5, 3, 1, seeded(i)), makeEnemies(3, 3, 1, seeded(i + 99)), seeded(i)).winner === 0) wins++;
    expect(wins).toBe(20);
  });
  it('special mode spends TP', () => {
    const d = { ...only(freshSave(0)), speciesId: '그레이몬', personality: '쿨' as const };
    d.stats = { hp: 200, tp: 100, atk: 80, def: 60, int: 200, spd: 60 };
    const s = createBattle([entrantOf(d, '특수')], makeEnemies(4, 1, 1, seeded(5)));
    s.t = 30; // 특수 작전의 TP 예산은 15초마다 오른다(처음 15초는 0)
    const rng = seeded(7);
    for (let i = 0; i < 300 && !s.over; i++) stepBattle(s, rng);
    expect(s.units[0].tp).toBeLessThan(s.units[0].maxTp);
  });
});

/** 쉬운 순서로 n개의 타이틀을 딴 상태 */
const won = (n: number) => TITLES.slice(0, n).map((t) => t.id);
/** 그 랭크가 되는 최소 타이틀 묶음 (원본 랭크 업 조건 RANK_UP) */
const rankUp = (rank: number) => {
  const need = [0, 0, 0, 0, 0];
  for (const [g, n] of RANK_UP.slice(0, rank - 1)) need[g] = Math.max(need[g], n);
  return need.flatMap((n, g) => TITLES.filter((t) => t.grade === g).slice(0, n).map((t) => t.id));
};

describe('titles and hunting', () => {
  it('타이틀 상금: 처음 딸 때까지는 매번, 딴 뒤 반복 우승은 그날 5번까지 (웹판 임시, 형규 지정 2026-12-25)', () => {
    const t = TITLES[0];
    let s = { ...freshSave(0), bits: 0 };
    expect(titleRepeatPrizesLeft(s, t.id)).toBeNull(); // 못 딴 타이틀은 제한 없음
    s = applyWin(s, t);
    expect(s.bits).toBe(t.prize);
    expect(titleRepeatPrizesLeft(s, t.id)).toBe(TITLE_REPEAT_PRIZE_LIMIT);
    for (let i = 0; i < TITLE_REPEAT_PRIZE_LIMIT; i++) s = applyWin(s, t);
    expect(s.bits).toBe(t.prize * (1 + TITLE_REPEAT_PRIZE_LIMIT));
    expect(titleRepeatPrizesLeft(s, t.id)).toBe(0);
    s = applyWin(s, t);
    expect(s.bits).toBe(t.prize * (1 + TITLE_REPEAT_PRIZE_LIMIT)); // 6번째 반복은 상금 없음
    expect(s.titles.filter((x) => x === t.id).length).toBe(1);
    // 다른 날이면 다시 5번
    const nextDay = { ...s, clock: s.clock + 1440 };
    expect(titleRepeatPrizesLeft(nextDay, t.id)).toBe(TITLE_REPEAT_PRIZE_LIMIT);
    // 다른 타이틀은 따로 센다
    const other = TITLES[1];
    const s2 = applyWin(applyWin(s, other), other);
    expect(titleRepeatPrizesLeft(s2, other.id)).toBe(TITLE_REPEAT_PRIZE_LIMIT - 1);
  });
  it('winning titles raises tamer rank', () => {
    let s = freshSave(0);
    expect(tamerRank(s)).toBe(1);
    const g0 = TITLES.filter((t) => t.grade === 0);
    s = applyWin(s, g0[0]);
    expect(tamerRank(s)).toBe(1);
    expect(s.bits).toBe(500 + g0[0].prize);
    s = applyWin(s, g0[1]);
    expect(rankName(tamerRank(s))).toBe('블루 테이머'); // 등급0 타이틀 2개 (원본 랭크 표)
    s = applyWin(applyWin(s, g0[2]), g0[3]);
    expect(rankName(tamerRank(s))).toBe('레드 테이머'); // 등급0 4개
    expect(tamerRank({ ...s, titles: [...s.titles, ...TITLES.filter((t) => t.grade === 1).map((t) => t.id)] })).toBe(5); // 등급1 6개 이상이면 브론즈
    expect(tamerRank({ ...s, titles: rankUp(8) })).toBe(8);
    expect(tamerRank({ ...s, titles: TITLES.map((t) => t.id) })).toBe(8); // 챔피언십 없이는 플래티넘까지
    expect(tamerRank({ ...s, titles: TITLES.map((t) => t.id), champion: true })).toBe(10);
    expect(rankName(tamerRank({ ...s, champion: true }))).toBe('챔프 테이머');
    expect(capacityOf(s)).toBe(104);
  });
  it('타이틀 매치 61개는 원본 표를 따른다', () => {
    expect(TITLES).toHaveLength(61);
    // 원작 편지: 첫 타이틀 매치는 봄의 3일째
    expect(TITLES[0]).toMatchObject({ name: '봄의 시작', season: 0, day: 3, minRank: 1, format: 1 });
    const by = (name: string) => TITLES.find((t) => t.name === name)!;
    expect(by('무한의 영혼')).toMatchObject({ needEggs: 10, grade: 4, minRank: 8 });
    expect(by('장군의 힘')).toMatchObject({ format: 3, foes: 2, limitStage: 4 });
    expect(by('은빛의 결정체')).toMatchObject({ format: 1, foes: 3 });
    expect(by('용의 군주').limitNote).toBe('용 한정');
    // 참가 조건은 원본 조건 표로 검사한다
    const mon = (speciesId: string, patch: Partial<Digimon> = {}) => ({ ...newDigimon(1, speciesId), ...patch });
    expect(entryProblems(by('용의 군주'), [mon('아구몬')])).toEqual([]);
    expect(entryProblems(by('용의 군주'), [mon('아구몬'), mon('피요몬')])).toEqual(['용 종족 한정']);
    expect(entryProblems(by('악의 파괴자'), [mon('아구몬')])).toEqual(['바이러스 속성 한정']);
    expect(entryProblems(by('장군의 힘'), [mon('아구몬')])).toEqual(['성숙기 한정']);
    expect(entryProblems(by('에메랄드 바다'), [mon('팔몬')])).toEqual([]);
    expect(entryProblems(by('에메랄드 바다'), [mon('아구몬')])).toEqual(['식물 한정']);
    expect(entryProblems(by('고독한 하늘'), [mon('아구몬', { personality: '겁쟁이' })])).toEqual([]);
    expect(entryProblems(by('무한의 영혼'), [mon('아구몬', { eggs: 9 })])).toEqual(['디지에그화 10회 이상']);
    // 그라비티 나이츠는 디지에그화가 아니라 체중 24G 이상 (형규 확인, 원본 조건 +20 둘째 바이트)
    expect(by('그라비티 나이츠').needEggs).toBeUndefined();
    expect(by('그라비티 나이츠').minWeight).toBe(24);
    expect(entryProblems(by('그라비티 나이츠'), [mon('워그레이몬'), mon('워그레이몬'), mon('워그레이몬', { eggs: 0 })])).toEqual([]);
    expect(entryProblems(by('그라비티 나이츠'), [mon('워그레이몬'), mon('워그레이몬'), mon('그레이몬', { eggs: 30 })])).toEqual(['체중 24G 이상']);
    expect(TITLES.filter((t) => t.grade === 4)).toHaveLength(8);
    // 예전 임시 타이틀 기록을 옮긴 뒤 현재 승급 기준으로 재계산한다
    const old = upgradeSave({ ...freshSave(0), titles: ['t1', 't2', 't3', 't9'] });
    expect(old.titles).toEqual([...won(3), 'm52']);
    expect(rankName(tamerRank({ ...old, titles: rankUp(3) }))).toBe('레드 테이머');
  });
  it('a new game starts from a digi-egg that hatches into 깜몬', () => {
    const s = freshEggSave(0);
    expect(s.digimon[0].isEgg).toBe(true);
    expect(advance(s, ticks(EGG_MINUTES), seeded(1)).save.digimon[0]).toMatchObject({ isEgg: false, speciesId: '깜몬' });
  });
  it('title matches appear on their day before 15:00', () => {
    const s = { ...freshSave(0), clock: 1440 * 2 + 9 * 60 };
    expect(todaysMatches(s).map((m) => m.name)).toEqual(['봄의 시작']);
    expect(todaysMatches({ ...s, clock: s.clock + 7 * 60 })).toEqual([]);
    expect(todaysMatches({ ...s, clock: s.clock + 7 * 60 }, { ignoreEntryHours: true })).toEqual(todaysMatches(s));
  });
  it('capture respects capacity', () => {
    const s = freshSave(0);
    const r = capture(s, '포요몬', seeded(1));
    expect(r.save.digimon.length).toBe(2);
    const size = getSpecies(s.digimon[0].speciesId).size;
    const full = { ...s, digimon: Array.from({ length: Math.ceil(capacityOf(s) / size) }, (_, i) => ({ ...s.digimon[0], uid: i + 1 })) };
    expect(capture(full, '포요몬', seeded(1)).ok).toBe(false);
  });
});

describe('hunting', () => {
  const field = (id: string) => FIELDS.find((f) => f.id === id)!;
  const at = (season: number, hour: number) => (season * 8 * 1440) + hour * 60; // 그 계절 1일
  it('16 hunting fields, each with someone to catch in some season', () => {
    expect(FIELDS.map((f) => f.id)).toEqual(
      expect.arrayContaining(['파도치는 해변', '바위산', '오아시스', '암반 계곡', '크롬 광산', '기계 공장', '잉카 유적']),
    );
    expect(FIELDS).toHaveLength(16);
    for (const f of FIELDS) expect([0, 1, 2, 3].some((s) => huntPool(f, at(s, 10)).babies.length + huntPool(f, at(s, 10)).rookies.length > 0), f.id).toBe(true);
  });
  it('spring pool on 다이나 초원 follows the wiki habitat table by stage', () => {
    const { babies, rookies, strong } = huntPool(field('다이나 초원'), at(0, 10));
    expect(babies).toEqual(expect.arrayContaining(['뿔몬', '새싹몬']));
    expect(rookies).toEqual(expect.arrayContaining(['가오몬', '에렉몬']));
    expect(babies).not.toContain('뽀글몬'); // 가을·겨울에만 나온다
    expect(strong).toEqual([]);
    expect([...babies, ...rookies]).toContain(pickWild(field('다이나 초원'), at(0, 10), seeded(3)));
  });
  it('beach has strong digimon that need the 완전체 로프', () => {
    const p = huntPool(field('파도치는 해변'), at(3, 10));
    expect(p.babies).toContain('둥실몬');
    expect(p.strong).toEqual(expect.arrayContaining(['고래몬']));
    expect(getSpecies('고래몬').stage).toBe(5);
    expect(ropeDamage({ rope: 'clone3' }, '고래몬')).toBe(0);
    expect(ropeDamage({ rope: 'ultima1' }, '고래몬')).toBe(1);
    expect(ropeFor('고래몬')?.name).toBe('알테마 로프');
    expect(ropeFor('워그레이몬')).toBeNull(); // 궁극체는 못 잡는다
  });
  it('rope shop opens each family (α·β·γ) by tamer rank, durability from the original text', () => {
    const base = { ...freshSave(0), bits: 99999 };
    const ropes = (s: typeof base) => shopItems(s).filter((i) => i.id.startsWith('rope:')).map((i) => i.id.slice(5));
    // 원본 해금 조건: 디지β는 처음부터, 디지γ는 '작은 도전자'(25번) 타이틀, 하드α는 블루, 하드β는 '벡터 파티션'(3번) 타이틀
    expect(ropes(base)).toEqual(['digi2']);
    expect(ropes({ ...base, titles: ['m25'] })).toEqual(['digi2', 'digi3']);
    const blue = rankUp(2).filter((id) => id !== 'm25').slice(0, 1);
    expect(ropes({ ...base, titles: ['m25', ...blue] })).toEqual(['digi2', 'digi3', 'hard1']);
    expect(ropes({ ...base, titles: ['m25', ...blue, 'm3'] })).toEqual(['digi2', 'digi3', 'hard1', 'hard2']);
    expect(ROPES.map((r) => r.price)).toEqual([1000, 2500, 5500, 9000, 14000, 18000, 20000, 25000, 32000, 45000, 60000, 90000]);
    expect(ROPES.map((r) => r.durability)).toEqual([10, 15, 20, 32, 44, 56, 60, 80, 100, 150, 150, 250]);
    // 사면 가장 좋은 로프를 든다
    const item = shopItems({ ...base, titles: ['m3'] }).find((i) => i.id === 'rope:hard2')!;
    expect(item.apply(base).rope).toBe('hard2');
  });
  it('fainted wild recovers 12 HP/s up to 80% (overlay9_0 0x0210FD3C·0x0210FD8C)', () => {
    // 야생 체력은 실제 HP 단위: 초당 12
    expect(wildRegen('즈루몬', 0, 220, 1)).toBeCloseTo(12);
    expect(wildRegen('즈루몬', 110, 220, 100)).toBe(176);
    expect(wildRegen('즈루몬', 200, 220, 1)).toBe(200);
    // 원본 0x021153B8(50% 깨어남)·0x0210FD8C(80% 회복 끝), 회복 전 5초(형규 지정 2027-01-02, 예전 2.5초)
    expect(faintWakeSeconds(220)).toBeCloseTo(5 + 220 * 0.5 / 12);
    expect(faintWakeSeconds(220, 0.8)).toBeCloseTo(5 + 220 * 0.8 / 12);
  });
  it('rope follows the original rope table (gauge, drain, distance zones)', () => {
    // 원본 0xC8DCC: α 6초 · β 12초 · γ 17초
    expect([ropeHoldSeconds({ rope: 'digi1' }), ropeHoldSeconds({ rope: 'hard2' }), ropeHoldSeconds({ rope: 'ultima3' })]).toEqual([6, 12, 17]);
    // 즈루몬(유년기I, 크기 1): 80 × 3프레임 = 4초, 아구몬(성장기, 크기 2): 하드 130 × 6, 클론 100 × 6
    expect(ropeDrainSeconds({ rope: 'digi1' }, '즈루몬')).toBe(4);
    expect(ropeDrainSeconds({ rope: 'hard1' }, '아구몬')).toBe(13);
    expect(ropeDrainSeconds({ rope: 'clone1' }, '아구몬')).toBe(10);
    expect(ropeDrainSeconds({ rope: 'digi3' }, '아구몬')).toBe(0);
    expect(ropeDrainSeconds({ rope: 'ultima3' }, '바이킹몬')).toBe(0); // 궁극체
    expect(ropeDrainSeconds({ rope: 'ultima1' }, '고래몬')).toBe(25); // 완전체 크기 3: 250 × 6
    // 끊기는 거리는 모든 로프가 160px (원본 0x021187C0: 거리² > 160²)
    expect(ropeSnapDistance({ rope: 'digi1' })).toBe(160); expect(ropeSnapDistance({ rope: 'ultima3' })).toBe(160);
    const st = { gauge: 6, hp: 1, max: 1 };
    expect(ropeTick({ rope: 'digi1' }, '즈루몬', st, 20, 1).zone).toBe('safe');
    const tense = ropeTick({ rope: 'digi1' }, '즈루몬', st, 60, 1);
    expect(tense).toMatchObject({ zone: 'tense', gauge: 5, hp: 0.75 });
    expect(ropeTick({ rope: 'digi1' }, '즈루몬', st, 100, 1)).toMatchObject({ zone: 'pull', hp: 0.5 });
    expect(ropeTick({ rope: 'digi1' }, '즈루몬', st, 160, 1).zone).toBe('pull');
    expect(ropeTick({ rope: 'digi1' }, '즈루몬', st, 161, 1)).toMatchObject({ zone: 'snap', gauge: 0 });
    // 버티기(원본 0x021186C4): 80px 넘게 당겨도 끌려오지 않고 게이지가 1 더 준다. 40~80px에는 효과 없음
    expect(ropeTick({ rope: 'digi1' }, '즈루몬', st, 100, 1)).toMatchObject({ drag: true, gauge: 5 });
    expect(ropeTick({ rope: 'digi1' }, '즈루몬', { ...st, resisting: true }, 100, 1)).toMatchObject({ drag: false, gauge: 4 });
    expect(ropeTick({ rope: 'digi1' }, '즈루몬', { ...st, resisting: true }, 60, 1).gauge).toBe(5);
  });
  it('wild wander follows the original idle/walk/run rules', () => {
    // 서 있기에서 매 프레임 1/50 (overlay9_0 0x02112CB4)
    let n = 0; const r = seeded(3);
    for (let i = 0; i < 60000; i++) if (wildWanderStarts(r, 1 / 60)) n++;
    expect(n / 60000).toBeCloseTo(1 / 50, 2);
    const me = { x: 500, y: 500, id: '아구몬' };
    // rng 순서: 달리기(rand%5) → 종류(rand%3) → …
    const seq = (...v: number[]) => { let i = 0; return () => v[i++] ?? 0; };
    const far = planWildWander(seq(0.9, 0.0, 0.25), me, [])!;
    expect(far.run).toBe(false);
    expect(Math.hypot(far.x - 500, far.y - 500)).toBeCloseTo(64);
    const near = planWildWander(seq(0.1, 0.9, 0.5), me, [])!;
    expect(near.run).toBe(true);
    expect(Math.hypot(near.x - 500, near.y - 500)).toBeCloseTo(32);
    // 같은 종족(아구몬·가루몬 = 용? 짐승?)만 모인다: 같은 종으로 시험
    const mate = { x: 540, y: 500, id: '아구몬' }, farMate = { x: 700, y: 500, id: '아구몬' };
    expect(planWildWander(seq(0.9, 0.4), me, [farMate])).toBeNull();
    const join = planWildWander(seq(0.9, 0.4, 0.5, 0.0, 0.9, 0.0, 0.9), me, [mate])!;
    expect(join.follow).toBeUndefined();
    expect(Math.abs(join.x - 540)).toBeLessThan(32);
    const follow = planWildWander(seq(0.9, 0.4, 0.1, 0.5), me, [mate])!;
    expect(follow.follow).toBe(mate);
    expect(follow.run).toBe(true);
    expect(follow.left).toBeCloseTo(150 / 60);
  });
  it('bound wild runs at the original speed and sometimes resists the pull', () => {
    // 기본 (속도 배율 − 0.3) px/프레임, 성격이 종 첫째·둘째 성격 조건과 같으면 ×1.43·×2.0 (overlay9_0 0x02110B7C)
    // 묶이면 ×2, 로프를 쥐고 있으면 절반 (0x02111538·0x021115A4). 아구몬 배율 0.9, 성격 조건 열혈·대담
    expect(wildBaseSpeed('아구몬', '솔직')).toBeCloseTo(0.6 * 60);
    expect(wildBaseSpeed('아구몬', '열혈')).toBeCloseTo(0.6 * 60 * 1.43);
    expect(wildBaseSpeed('아구몬', '대담')).toBeCloseTo(0.6 * 60 * 2);
    expect(wildBaseSpeed('즈루몬', '솔직')).toBeCloseTo(0.5 * 60 * 2); // 즈루몬은 둘째 조건이 솔직
    expect(boundRunSpeed('아구몬', false, '솔직')).toBeCloseTo(72);
    expect(boundRunSpeed('아구몬', true, '솔직')).toBeCloseTo(36);
    expect(boundRunSpeed('피콜몬', false, '겁쟁이')).toBeCloseTo(0.8 * 60 * 2);
    // 버티기: 매 프레임 1/80, 30~89프레임
    expect(ropeResistRoll(() => 0.999, 1 / 60)).toBe(0);
    expect(ropeResistRoll(() => 0, 1 / 60)).toBe(0.5);
    let n = 0, total = 0;
    const r = seeded(7);
    for (let i = 0; i < 60000; i++) { const t = ropeResistRoll(r, 1 / 60); if (t) { n++; total += t; expect(t).toBeGreaterThanOrEqual(0.5); expect(t).toBeLessThan(1.5); } }
    expect(n / 60000).toBeCloseTo(1 / 80, 2);
    expect(total / n).toBeCloseTo((30 + 29.5) / 60, 1);
  });
  it('memory card limits what one hunt can bring back', () => {
    const s = freshSave(0);
    expect(s.memoryCard).toBe(32);
    const size = getSpecies('뿔몬').size;
    expect(capture(s, '뿔몬', seeded(1), 32 - size + 1).ok).toBe(false);
    expect(capture(s, '뿔몬', seeded(1), 0).ok).toBe(true);
  });
  it('old saves with ropeLevel are upgraded to the rope list', () => {
    const old = { ...freshSave(0), ropeLevel: 2, ropes: undefined, rope: undefined, memoryCard: undefined } as unknown as SaveData;
    const s = upgradeSave(old);
    expect(s.ropes).toEqual(['digi1', 'hard1']);
    expect(s.rope).toBe('hard1');
    expect(s.memoryCard).toBe(32);
    expect('ropeLevel' in s).toBe(false);
  });
  it('원본 사냥 출현 표(arm9 0x020CBA20): 사냥터 16 × 낮/밤 × 계절 4, 마릿수 6~12, 가중치 1~4 (2026-12-06)', () => {
    expect(Object.keys(SPAWN_TABLES)).toHaveLength(16);
    for (const f of FIELDS) for (const night of [0, 1]) for (const season of [0, 1, 2, 3]) {
      const t = SPAWN_TABLES[f.id][night][season];
      expect([6, 8, 10, 12], `${f.id} ${night} ${season}`).toContain(t.count);
      for (const e of t.entries) { expect(SPECIES[e.name], e.name).toBeDefined(); expect(e.weight).toBeGreaterThanOrEqual(1); expect(e.weight).toBeLessThanOrEqual(4); }
    }
    // 다이나 초원 봄 낮: 12마리, 새싹몬 4 · 푸니몬 3 · 뿔몬 3 · 야옹몬 1 · 어니몬 2 · 에렉몬 2 · 가오몬 2 · 쿠네몬 3
    expect(SPAWN_TABLES['다이나 초원'][0][0]).toEqual({ count: 12, entries: [
      { name: '새싹몬', weight: 4 }, { name: '푸니몬', weight: 3 }, { name: '뿔몬', weight: 3 }, { name: '야옹몬', weight: 1 },
      { name: '어니몬', weight: 2 }, { name: '에렉몬', weight: 2 }, { name: '가오몬', weight: 2 }, { name: '쿠네몬', weight: 3 }] });
    // 지도 08 = 암반 계곡(켄터스몬), 06 = 파도치는 해변(다이버몬)
    expect(SPAWN_TABLES['암반 계곡'][0][0].entries.map((e) => e.name)).toContain('켄터스몬');
    expect(SPAWN_TABLES['파도치는 해변'][0][0].entries.map((e) => e.name)).toContain('다이버몬');
    // 마릿수 = 사냥을 시작할 때 놓는 수
    expect(huntWildCount(field('다이나 초원'), at(0, 10), false)).toBe(12);
    expect(huntWildCount(field('다이나 초원'), at(3, 10), false)).toBe(6);
  });
  it('pickWild는 원본처럼 가중치만큼 늘어놓은 목록에서 고른다', () => {
    const f = field('다이나 초원'), seen: Record<string, number> = {};
    const total = huntSpawnTable(f, at(0, 10), false).entries.reduce((n, e) => n + e.weight, 0); // 원본 20 + 웹판 추가 잎새몬 2·데롱몬 1
    expect(total).toBe(23);
    // 웹판 추가 디지몬은 뽑혀도 2/3만 놓으므로 pickWild는 가중치 × 2/3: 20 + 4/3 + 2/3 = 22칸 (형규 지정 2026-12-28)
    const N = 22 * 3;
    for (let i = 0; i < N; i++) { const n = pickWild(f, at(0, 10), () => (i + 0.5) / N, false)!; seen[n] = (seen[n] ?? 0) + 1; }
    expect(seen).toEqual({ 새싹몬: 12, 푸니몬: 9, 뿔몬: 9, 야옹몬: 3, 어니몬: 6, 에렉몬: 6, 가오몬: 6, 쿠네몬: 9, 잎새몬: 4, 데롱몬: 2 });
    expect(huntSpawnTable(f, at(0, 10), false).entries.find((e) => e.name === '잎새몬')!.accept).toBeCloseTo(2 / 3);
    expect(huntSpawnTable(f, at(0, 10), false).entries.find((e) => e.name === '새싹몬')!.accept).toBeUndefined();
  });
  it('웹판 추가 디지몬은 사냥마다 3번에 2번만 출현 목록에 들어간다 (형규 지정 2026-12-28)', () => {
    // 바위산 가을 낮은 칸(11)이 마릿수(12)보다 적어 예전엔 호크몬이 사냥마다 나왔다 → 이제 약 2/3
    const f = field('바위산'), rng = seeded(5), clock = at(2, 10);
    let seen = 0;
    for (let i = 0; i < 3000; i++) if (rollHuntSpawns(f, clock, rng, false).names.includes('호크몬')) seen++;
    expect(seen / 3000).toBeGreaterThan(0.6);
    expect(seen / 3000).toBeLessThan(0.73);
  });
  it('잡은 횟수 보정: 사냥터·종마다 8까지 세고 가중치에서 (횟수 >> 1)을 뺀다, 0이면 안 나온다 (원본 0x0211EEA4·0x0211CAD4)', () => {
    const f = field('다이나 초원');
    let s = freshSave(0);
    for (let i = 0; i < 10; i++) s = recordHuntCatch(s, f.id, '새싹몬');
    expect(s.huntCatches).toEqual({ '다이나 초원': { 새싹몬: HUNT_CATCH_MAX } });
    expect(HUNT_CATCH_MAX).toBe(8);
    const w = (n: number) => huntSpawnTable(f, at(0, 10), false, { 새싹몬: n }).entries.find((e) => e.name === '새싹몬')!.weight;
    expect([0, 1, 2, 3, 6, 8].map(w)).toEqual([4, 4, 3, 3, 1, 0]);
    // 다른 사냥터의 횟수는 상관없다
    expect(recordHuntCatch(s, '암반 계곡', '새싹몬').huntCatches!['다이나 초원'].새싹몬).toBe(8);
    for (let i = 0; i < 50; i++) expect(pickWild(f, at(0, 10), () => i / 50, false, { 새싹몬: 8 })).not.toBe('새싹몬');
  });
  it('옛 저장은 잡은 횟수를 빈 표로 읽고, 이상한 값은 0~8 정수로 고친다', () => {
    expect(upgradeSave({ ...freshSave(0), huntCatches: undefined }).huntCatches).toEqual({});
    expect(upgradeSave({ ...freshSave(0), huntCatches: { 'x': { 아구몬: 12.7, 가부몬: -1, 파닥몬: 'a' } } } as unknown as SaveData).huntCatches).toEqual({ x: { 아구몬: 8 } });
  });
  it('사냥 시작 출현: 고른 칸은 다시 안 고르고, 3번에 1번은 같은 종이 무리로 하나 더(마릿수 +1) (원본 0x0211DAE0)', () => {
    const f = field('다이나 초원');
    const table = huntSpawnTable(f, at(0, 10), false);
    // 무리 없음(난수 0.5 → %3 = 1): 마릿수만큼, 종마다 가중치를 넘지 않는다
    let i = 0;
    const r = rollHuntSpawns(f, at(0, 10), () => (i++ % 2 ? 0.5 : (Math.floor(i / 2) + 0.5) / table.count), false);
    expect(r.count).toBe(table.count);
    const per: Record<string, number> = {};
    for (const n of r.names) per[n] = (per[n] ?? 0) + 1;
    for (const [n, k] of Object.entries(per)) expect(k).toBeLessThanOrEqual(table.entries.find((e) => e.name === n)!.weight);
    // 무리(난수 0 → %3 = 0): 같은 종 둘씩, 마릿수도 늘어난다
    const pair = rollHuntSpawns(f, at(0, 10), seeded(7), false);
    expect(pair.names.length).toBe(pair.count);
    expect(pair.count).toBeGreaterThanOrEqual(table.count);
    let k = 0;
    const always = rollHuntSpawns(f, at(0, 10), () => (k++ % 2 ? 0 : 0.01), false);
    expect(always.count).toBeGreaterThan(table.count);
    expect(always.names[0]).toBe(always.names[1]);
  });
  it('놓아준 디지몬: 다음 사냥에 나오고(마릿수 하나 차지), 못 잡으면 그 사냥터 특별 출현 칸에 자리 잡는다', () => {
    const f = field('다이나 초원');
    const base = { ...freshSave(0), digimon: [newDigimon(1, '아구몬'), { ...newDigimon(2, '가오몬'), personality: '열혈' as const }] } as SaveData;
    const rel = release(base, 2);
    expect(rel.save.huntReleasedList!.map((d) => d.speciesId)).toEqual(['가오몬']);
    // 4% 확률(웹판, 형규 지정 2026-12-16): 0.5면 안 나오고 기록은 남는다, 0.01이면 나오고 기록에서 빠진다
    const miss = startHuntSpawns(rel.save, f, at(0, 10), () => 0.5, false);
    expect(miss.released).toEqual([]);expect(miss.save.huntReleasedList!.length).toBe(1);
    let first = true;
    const st = startHuntSpawns(rel.save, f, at(0, 10), () => (first ? ((first = false), 0.01) : 0.5), false);
    expect(st.released.map((d) => d.speciesId)).toEqual(['가오몬']);
    expect(st.save.huntReleasedList).toEqual([]);
    expect(st.names.length).toBe(st.count - 1);
    // 그 사냥에서 못 잡음 → 칸 0에 이 사냥터로
    const end = finishHunt(st.save, f.id, [], st.released);
    expect(end.huntSpecials).toEqual([{ field: '다이나 초원', speciesId: '가오몬' }, null, null]);
    expect(end.huntSpecialNext).toBe(1);
    // 다음 사냥: 이 사냥터 후보에 한 칸 더해지고, 다른 사냥터에는 없다
    let hit: ReturnType<typeof startHuntSpawns> | null = null;
    for (let t = 0; t < 200 && !hit; t++) { const r = startHuntSpawns(end, f, at(0, 10), seeded(t), false); if (r.special) hit = r; }
    expect(hit!.special!.slot).toBe(0);
    expect(hit!.names[hit!.special!.at]).toBe('가오몬');
    for (let t = 0; t < 30; t++) expect(startHuntSpawns(end, field('암반 계곡'), at(0, 10), seeded(t), false).special).toBeNull();
    // 특별 출현을 잡으면 칸이 비고 잡은 횟수는 세지 않는다
    const caught = finishHunt(end, f.id, [{ speciesId: '가오몬', kind: 'special', slot: 0 }, { speciesId: '새싹몬', kind: 'normal' }], null);
    expect(caught.huntSpecials).toEqual([null, null, null]);
    expect(caught.huntCatches).toEqual({ '다이나 초원': { 새싹몬: 1 } });
    // 다시 잡으면 자리 잡지 않는다
    expect(finishHunt(st.save, f.id, [{ speciesId: '가오몬', kind: 'released' }], st.released).huntSpecials).toEqual([null, null, null]);
  });
  it('특별 출현 칸은 0→1→2→0 돌아가며 쓴다, 놓아준 개체를 다시 잡으면 능력치·성격을 되찾는다', () => {
    let s = { ...freshSave(0), huntSpecials: [null, null, null], huntSpecialNext: 2 } as SaveData;
    const mon = { ...newDigimon(9, '가오몬'), personality: '열혈' as const };
    s = finishHunt(s, 'A', [], mon); s = finishHunt(s, 'B', [], mon);
    expect(s.huntSpecials!.map((x) => x?.field ?? null)).toEqual(['B', null, 'A']);
    expect(s.huntSpecialNext).toBe(1);
    const back = captureReleased({ ...freshSave(0), memoryCard: 99 }, { ...mon, stats: { ...mon.stats, atk: 777 } }, seeded(1));
    expect(back.ok).toBe(true);
    expect(back.save.digimon.at(-1)).toMatchObject({ speciesId: '가오몬', personality: '열혈' });
    expect(back.save.digimon.at(-1)!.stats.atk).toBe(777);
  });
  it('옛 저장은 특별 출현 빈 3칸·다음 칸 0·놓아준 디지몬 없음으로 읽는다', () => {
    const u = upgradeSave({ ...freshSave(0) });
    expect(u).toMatchObject({ huntSpecials: [null, null, null], huntSpecialNext: 0, huntReleased: null, huntReleasedList: [] });
    // 예전 한 마리 기록은 목록으로 옮긴다
    const old = upgradeSave({ ...freshSave(0), huntReleased: newDigimon(7, '가오몬') } as SaveData);
    expect(old.huntReleasedList!.map((d) => d.uid)).toEqual([7]);expect(old.huntReleased).toBeNull();
  });
  it('푸치몬은 뽑혀도 10번에 1번만 놓는다', () => {
    const f = field('잉카 유적');
    let n = 0;
    for (let t = 0; t < 300; t++) n += rollHuntSpawns(f, at(2, 10), seeded(t), true).names.filter((x) => x === '푸치몬').length;
    // 가중치 1·한 칸이라 한 번 사냥에 많아야 1마리(무리도 없음)
    for (let t = 0; t < 50; t++) expect(rollHuntSpawns(f, at(2, 10), seeded(t), true).names.filter((x) => x === '푸치몬').length).toBeLessThanOrEqual(1);
    expect(n).toBeGreaterThan(0);
  });
  it('도도몬 계열: 잉카 유적 봄·여름에 도도몬 2·도리몬 1, 도리몬 진화 갈래(형규 지정 2026-12-10)', () => {
    const t = huntSpawnTable(field('잉카 유적'), at(0, 10), false);
    expect(t.entries).toEqual(expect.arrayContaining([{ name: '도도몬', weight: 1, accept: 2 / 3 }, { name: '도리몬', weight: 1, accept: 2 / 3 }]));
    expect(huntSpawnTable(field('잉카 유적'), at(2, 10), false).entries.map((e) => e.name)).not.toContain('도도몬');
    expect(huntSpawnTable(field('대초원'), at(0, 10), false).entries.map((e) => e.name)).not.toContain('도도몬');
    expect(getSpecies('도도몬')).toMatchObject({ stage: 1, family: '짐승' });
    expect(getSpecies('도리몬')).toMatchObject({ stage: 2, family: '짐승' });
    const dori = newDigimon(7, '도리몬');
    const with_ = (ap: Record<string, number>, battles = 0) => ({ ...dori, ap: { ...dori.ap, ...ap }, battles });
    expect(findEvolution(with_({ 용: 20, 암흑: 10 }, 5), 9, 999)).toMatchObject({ to: '크로아구몬' });
    expect(findEvolution(with_({ 용: 20, 암흑: 10 }, 4), 9, 999)).toBeNull();
    expect(findEvolution(with_({ 용: 20 }, 6), 9, 999)).toMatchObject({ to: '브이몬' });
    expect(findEvolution(with_({ 용: 20 }, 5), 9, 999)).toBeNull();
    expect(findEvolution(with_({ 짐승: 20 }, 5), 9, 999)).toMatchObject({ to: '가오몬' });
    expect(findEvolution(with_({ 짐승: 20 }, 4), 9, 999)).toBeNull();
    expect(findEvolution({ ...dori, stageAge: 99999 }, 9, 999)).toMatchObject({ to: '아르마몬' });
    expect(findEvolution(newDigimon(7, '도도몬'), 9, 999)).toBeNull();
    expect(findEvolution({ ...newDigimon(7, '도도몬'), stageAge: 99999 }, 9, 999)).toMatchObject({ to: '도리몬' });
  });
  it('웹판 추가 디지몬은 habitats.txt 장소에서 가중치 2(드묾 1)로 더해진다', () => {
    const t = huntSpawnTable(field('다이나 초원'), at(0, 10), false);
    expect(t.entries).toEqual(expect.arrayContaining([{ name: '잎새몬', weight: 2, accept: 2 / 3 }, { name: '데롱몬', weight: 1, accept: 2 / 3 }]));
    // 원작 종은 나무위키 표가 아니라 원본 표만 쓴다(원본 표에 없는 원작 종은 더하지 않음)
    expect(t.entries.filter((e) => !isAddedDigimon(e.name)).map((e) => e.name)).toEqual(['새싹몬', '푸니몬', '뿔몬', '야옹몬', '어니몬', '에렉몬', '가오몬', '쿠네몬']);
  });
  it('night-only and rare spawns', () => {
    // 잉카 유적은 지구본 위치 때문에 8~15시가 밤, 16시부터 낮이다(원본 해 방향 판정)
    expect(huntPool(field('잉카 유적'), at(2, 19)).babies).not.toContain('유라몬');
    const night = huntPool(field('잉카 유적'), at(2, 10));
    expect(night.babies).toEqual(expect.arrayContaining(['유라몬', '푸치몬']));
    expect(night.rare).toContain('푸치몬'); // 원본 가중치 1(가장 낮음)
    expect(night.rare).not.toContain('유라몬'); // 가중치 2
    expect(night.rookies).not.toContain('코로나몬'); // 가을 낮에만
    // 사냥 중에는 출발 때 정한 밤낮을 넘긴다
    expect(huntPool(field('잉카 유적'), at(2, 19), true).babies).toContain('유라몬');
  });
  it('day and night per field follow the sun on the original globe (overlay12 0x02110730)', () => {
    expect(globeSunAngle(7)).toBe(0x6000);
    expect(globeSunAngle(22)).toBe(0x6000); // 15시간에 한 바퀴
    const row = (id: string) => Array.from({ length: 16 }, (_, i) => (huntNightAt(id, 7 + i) ? 'N' : '.')).join('');
    expect(row('다이나 초원')).toBe('......NNNNNNN...'); // 7~22시
    expect(row('잉카 유적')).toBe('.NNNNNNNN.......');
    expect(row('모쥬라의 숲')).toBe('NNNNN........NNN');
    expect(row('크롬 광산')).toBe('NNNNNNNN.......N');
    // 웹판 사냥 시간(8~21시)에 사냥터마다 낮과 밤이 모두 온다
    for (const f of FIELDS) {
      const hours = Array.from({ length: 14 }, (_, i) => huntNightAt(f.id, 8 + i));
      expect(hours.includes(true) && hours.includes(false), f.id).toBe(true);
    }
  });
  it('암반 계곡 uses map 08 and 바위산 map 14 (original gate table 0x020C8A78 day map ids 10 and 22)', () => {
    expect(HUNT_MAP['암반 계곡']).toBe('08');
    expect(HUNT_MAP['바위산']).toBe('14');
  });
  it('a field with nobody this season is closed, and 잉카 유적 waits for the championship', () => {
    const s = { ...freshSave(0), clock: at(0, 10) };
    expect(pickWild(field('눈의 왕국'), at(0, 10), seeded(1))).not.toBeNull();
    const ruins = huntFields(s).find((f) => f.id === '잉카 유적')!;
    expect(ruins.open).toBe(false);
    expect(ruins.reason).toContain('챔프');
  });
  it('rookies need the 성장기 로프', () => {
    // 야생 체력 = 출현 때 만든 개체의 HP 능력치 (원본 0x206159C → 야생 배우 +0x4E8/+0x4EC)
    const horn = newDigimon(0, '뿔몬', seeded(3), true);
    expect(wildHp(horn)).toBe(horn.stats.hp);
    expect(wildHp(horn)).toBeGreaterThan(5);
    expect(ropeDamage({ rope: 'digi1' }, '뿔몬')).toBe(1);
    expect(ropeDamage({ rope: 'digi3' }, '파피몬')).toBe(0);
    expect(ropeDamage({ rope: 'hard1' }, '파피몬')).toBe(1);
  });
  it('no hunting after 22:00', () => {
    const s = freshSave(0);
    expect(canHuntNow({ ...s, clock: 10 * 60 }).ok).toBe(true);
    expect(canHuntNow({ ...s, clock: 22 * 60 + 5 }).ok).toBe(false);
  });
});

describe('원본 속성·종족', () => {
  it('속성과 종족은 원본 실행 코드의 표를 따른다', () => {
    expect(getSpecies('피요몬')).toMatchObject({ attr: '백신', family: '새' });
    expect(getSpecies('토이아구몬')).toMatchObject({ attr: '백신', family: '기계' });
    expect(getSpecies('아구몬')).toMatchObject({ attr: '백신', family: '용' });
    expect(getSpecies('가루몬(흑)').attr).toBe('바이러스');
    expect(originalSpecies('코로몬')!.attr).toBe('없음');
    expect(originalSpecies('아르마몬')!.attr).toBe('프리');
  });
  it('원본이 프리·없음인 종만 디지몬 API 값으로 보완한다', () => {
    expect(getSpecies('코로몬').attr).toBe('데이터');
    expect(getSpecies('퍼그몬').attr).toBe('바이러스');
    expect(getSpecies('아르마몬').attr).toBe('백신');
    expect(getSpecies('파닥몬').attr).toBe('데이터'); // API는 데이터·백신 둘 다, 공식 도감은 데이터
    expect(getSpecies('바이킹몬').attr).toBe('프리'); // API에 데이터·백신이 함께 있어 정할 수 없다
    expect(getSpecies('산몬').attr).toBe('없음'); // API 값이 비어 있다
    expect(getSpecies('즈루몬').attr).toBe('프리');
    expect(getSpecies('피요몬').attr).toBe('백신'); // 원본에 값이 있으면 건드리지 않는다
  });
  it('용량·세대 지속 시간·능력치 성향은 원본 표 값을 쓴다', () => {
    expect([1, 2, 3, 4, 5, 6].map((s) => speciesByStage(s as Stage)[0].size)).toEqual([6, 8, 10, 14, 18, 24]);
    expect(LIFESPAN).toEqual({ 1: 1440, 2: 5760, 3: 11520, 4: 17280, 5: 24480, 6: 30240 });
    // 세대 안에서는 모든 종의 지속 시간이 같다
    for (const sp of Object.values(SPECIES)) expect(originalSpecies(sp.id)!.life).toBe(LIFESPAN[sp.stage]);
    // 피요몬은 민첩이 높고(4,5,4,4,5,6), 아르마몬은 방어가 높고 민첩이 낮다(5,5,5,6,5,4)
    const piyo = typicalStats('피요몬'), arma = typicalStats('아르마몬');
    // HP는 공격·민첩과 단위가 다르다. 같은 종류의 능력치끼리 종별 성향을 비교한다.
    expect(piyo.spd).toBeGreaterThan(arma.spd);
    expect(arma.def).toBeGreaterThan(arma.spd);
  });
  it('진화표의 모든 종이 원본 표에 있고 세대가 같다', () => {
    const missing = Object.values(SPECIES).filter((sp) => !originalSpecies(sp.id)).map((sp) => sp.id);
    expect(missing).toEqual([]);
    const wrong = Object.values(SPECIES).filter((sp) => originalSpecies(sp.id)!.stage !== sp.stage).map((sp) => sp.id);
    expect(wrong).toEqual([]);
  });
});

describe('사냥 장비', () => {
  it('샷 12종: 원작 이름·위력, 원본 발사 간격(보통 0.5초·연사 5프레임·산탄 1초)', () => {
    expect(SHOTS.map((s) => s.name)).toEqual(['핸드 건α', '핸드 건β', '래피드 건α', '래피드 건β', '슬립 라이플α', '슬립 라이플β', '스턴 라이플α', '스턴 라이플β', '샷 건α', '샷 건β', '스턴 샷α', '스턴 샷β']);
    expect(shotOf('hand2')!.power).toBe(20);
    // 멈춤 = 샷 내성 등급(+118) × 위력(1·2)초. 문몬 +118 = 3, 즈루몬 1
    expect(shotStun(shotOf('hand1')!, '즈루몬')).toBe(1);
    expect(shotStun(shotOf('hand2')!, '문몬')).toBe(6);
    expect(shotCooldown(shotOf('hand1')!)).toBe(0.5);
    expect(shotCooldown(shotOf('sleep1')!)).toBe(0.5);
    expect(shotCooldown(shotOf('rapid1')!)).toBeCloseTo(5 / 60);
    expect(shotCooldown(shotOf('shotgun2')!)).toBe(1);
    expect(BAITS.map((b) => b.range)).toEqual([128, 256]); // 원본 고기 표 +4
  });
  it('나머지 장비 19종: 원작 이름·길이·위력', () => {
    expect(GEARS.length).toBe(19);
    expect(gearOf('spark2')).toMatchObject({ name: '스파크 와이어β', length: 48, power: 20 });
    expect(gearOf('mine2')!.power).toBe(70);
    expect(gearOf('light1')!.nightOnly).toBe(true);
    expect(shopItems({ ...freshSave(0), bits: 99999, titles: rankUp(2) }).some((i) => i.id === 'gear:bomb1')).toBe(true);
  });
  it('아이템 내성 등급: 종 표 +118~+129 (원본 overlay9_0 0x2112618)', () => {
    // 문몬 +118~ = 3,2,2,2,2,1,2,1,3,2,1,3
    expect(itemResist('문몬', 'bomb')).toBe(2);
    expect(itemResist('문몬', 'sleep')).toBe(1);
    expect(itemResist('문몬', 'magnet')).toBe(3);
    expect(itemResist('발키리몬', 'bomb')).toBe(1); // 원본 0은 1과 같이 첫 칸
  });
  it('폭탄·마인·스파크 대미지는 HP 최대치의 %, 등급이 높을수록 덜 받는다 (원본 표)', () => {
    const lvl1 = '즈루몬'; // 모든 내성 1
    expect(itemDamage(lvl1, 'bomb1', 5)).toBe(2); // 40%
    expect(itemDamage('문몬', 'bomb2', 5)).toBe(1); // 등급 2 → 20%
    expect(itemDamage(lvl1, 'mine1', 10)).toBe(5);
    expect(itemDamage(lvl1, 'mine2', 10)).toBe(7);
    expect(itemDamage(lvl1, 'spark1', 10)).toBe(2);
    expect(itemDamage(lvl1, 'spark2', 10)).toBe(2); // α·β 같은 값
    expect(itemDamage(lvl1, 'hand1', 10)).toBe(0);
    // 마비 내성 3이면 스파크 전격을 받지 않는다
    const immune = Object.values(SPECIES).find((sp) => originalSpecies(sp.id)!.itemResist[9] === 3)!;
    expect(itemDamage(immune.id, 'spark1', 10)).toBe(0);
  });
  it('수면·마비: 등급 1 반드시, 2 반반, 3 안 걸림. 눈가리기 70%·마그넷 27초는 등급 1만', () => {
    expect(effectLands('즈루몬', '수면', () => 0.99)).toBe(true);
    expect(effectLands('문몬', '마비', () => 0.4)).toBe(true); // 등급 2
    expect(effectLands('문몬', '마비', () => 0.6)).toBe(false);
    const sleep3 = Object.values(SPECIES).find((sp) => originalSpecies(sp.id)!.itemResist[7] === 3)!;
    expect(effectLands(sleep3.id, '수면', () => 0)).toBe(false);
    expect(effectLands('즈루몬', '눈가리기', () => 0.69)).toBe(true);
    expect(effectLands('즈루몬', '눈가리기', () => 0.7)).toBe(false);
    const flash3 = Object.values(SPECIES).find((sp) => originalSpecies(sp.id)!.itemResist[10] === 3)!;
    expect(effectLands(flash3.id, '눈가리기', () => 0)).toBe(false); // 등급 3 → 0%
    expect(magnetSticks('즈루몬')).toBe(true);
    expect(magnetSticks('문몬')).toBe(false); // 마그넷 등급 3
    // 야생 졸음 최대치 = 종 표 +38 ÷ 10초 (즈루몬 420 → 42초, 아구몬 1020 → 102초), 잠은 10~29초
    expect(wildSleepMax('즈루몬')).toBe(42);
    expect(wildSleepMax('아구몬')).toBe(102);
    expect(wildSleepSeconds(() => 0)).toBe(10);
    // 야생 배: 생성 함수 ⌊크기÷5⌋×4, 크기 절반 이하면 배고픔. 한 입은 세대별 [0,1,1,1,2,3,4]
    expect(wildBellyStart('즈루몬')).toBe(Math.floor(wildBellyMax('즈루몬') / 5) * 4);
    expect(wildHungry('아구몬', wildBellyMax('아구몬') >> 1)).toBe(true);
    expect(wildHungry('아구몬', (wildBellyMax('아구몬') >> 1) + 1)).toBe(false);
    expect(meatBite('즈루몬')).toBe(1);
    expect(meatBite('그레이몬')).toBe(2);
    expect(meatBite('워그레이몬')).toBe(4);
    expect(MEAT_AMOUNT).toEqual({ normal: 16, big: 32 });
    // 미끼 55~64프레임·라이트 25~34프레임마다 부름, 라이트 81초, 미끼 초당 30px, 산탄 7발
    expect(decoyPulse(() => 0)).toBeCloseTo(55 / 60);
    expect(lightPulse(() => 0.99)).toBeCloseTo(34 / 60);
    expect(LIGHT_SECONDS).toBe(81);
    expect(DECOY_SPEED).toBe(30);
    expect(SHOT_PELLETS).toBe(7);
    // 마인·함정 상자: 원본 첫 셀 크기의 절반, 경계는 들어가지 않는다
    expect(MINE_BOX.mine1).toEqual([16, 8]);
    expect(TRAP_BOX.trap2).toEqual([28, 16]);
    expect(inBox(15, 7, MINE_BOX.mine1)).toBe(true);
    expect(inBox(16, 0, MINE_BOX.mine1)).toBe(false);
    expect(wildSleepSeconds(() => 0.99)).toBe(29);
    expect(paralysisSeconds(() => 0)).toBe(20);
    expect(paralysisSeconds(() => 0.99)).toBe(29);
    expect(itemDmg('즈루몬', 'bomb4', 10)).toBe(0); // 플래시 폭탄은 대미지 없음
    expect(WIRE_UNIT * 24).toBeCloseTo(64);
    expect(WIRE_UNIT * 48).toBeCloseTo(128);
    // 원본 0x21270E4·0x2127334: 끈 끝은 최대 길이에서 자르고, 32px 이하면 놓지 않는다
    expect(WIRE_MIN_LENGTH).toBe(32);
    const end = wireEnd({ x: 0, y: 0 }, { x: 300, y: 400 }, null);
    expect(Math.hypot(end.x, end.y)).toBeCloseTo(64);
    expect(Math.hypot(...Object.values(wireEnd({ x: 0, y: 0 }, { x: 300, y: 400 }, gearOf('wire2')!)) as [number, number])).toBeCloseTo(128);
    expect(wireEnd({ x: 10, y: 10 }, { x: 40, y: 10 }, null)).toEqual({ x: 40, y: 10 });
    expect(BOMB_FUSE).toBeCloseTo(4.2, 1);
  });
  it('미끼·라이트·고기에 끌릴 확률 (원본 표)', () => {
    expect(attracted('즈루몬', 'toy1', () => 0.59)).toBe(true);
    expect(attracted('즈루몬', 'toy1', () => 0.6)).toBe(false);
    expect(attracted('즈루몬', 'toy2', () => 0.99)).toBe(true);
    expect(attracted('즈루몬', 'light2', () => 0)).toBe(false); // 블루 라이트는 등급 2만
    expect(attracted('즈루몬', 'light1', () => 0)).toBe(true);
    expect(attracted('즈루몬', 'bait1', () => 0.89)).toBe(true);
    expect(attracted('즈루몬', 'bait1', () => 0.89, false)).toBe(false); // 배고프지 않으면 안 먹는다
  });
  it('장비는 쓸 때마다 줄고, 상점에서 묶음으로 산다. 예전 저장에는 빈 장비 칸이 생긴다', () => {
    const s = freshSave(0);
    expect(gearCount(s, 'hand1')).toBe(20); // 원본의 처음 가진 수
    expect(gearCount(s, 'bait1')).toBe(10);
    expect(gearCount(useGear(s, 'hand1')!, 'hand1')).toBe(19);
    expect(useGear(s, 'stun2')).toBeNull();
    const item = shopItems({ ...s, bits: 9999 }).find((i) => i.id === 'gear:hand1')!;
    expect(gearCount(item.apply(s), 'hand1')).toBe(30);
    expect(item.price).toBe(50); // 핸드 건α 한 발 5 × 10발
    // 원본 해금: 핸드 건β는 실버가 아니라 레드(랭크 값 2), 샷 건α는 '자연의 신'(17번) 타이틀
    const ids = (x: SaveData) => shopItems({ ...x, bits: 99999 }).map((i) => i.id);
    expect(ids(s)).not.toContain('gear:hand2');
    expect(ids({ ...s, titles: rankUp(3) })).toContain('gear:hand2');
    expect(ids({ ...s, titles: rankUp(3) })).not.toContain('gear:shotgun1');
    expect(ids({ ...s, titles: ['m17'] })).toContain('gear:shotgun1');
    const old = { ...s } as SaveData;
    delete old.gear;
    expect(upgradeSave(old).gear).toEqual({});
  });
});

describe('illness', () => {
  it('병을 방치하면 20시간 뒤 빈사, 24시간 더 지나면 로스트되고, 배틀 10회 이상이면 디지에그로 다시 태어난다', () => {
    const base = freshSave(0);
    const mon = (patch: Partial<Digimon>) => ({ ...newDigimon(1, '깜몬'), hunger: 100, sick: true, ...patch });
    const run = (first: Digimon, alone = false) => advance({ ...base, digimon: alone ? [first] : [first, newDigimon(2, '깜몬')], nextUid: 3 }, ticks(2650), seeded(1));
    const lost = run(mon({}));
    expect(lost.save.digimon.some((x) => x.uid === 1)).toBe(false);
    expect(lost.events.some((e) => e.type === 'lost' && e.reason === '빈사 방치')).toBe(true);
    const reborn = run(mon({ battles: 10, eggs: 1 }));
    const d = reborn.save.digimon.find((x) => x.uid === 1)!;
    expect(d.isEgg).toBe(true);
    expect(d.sick).toBe(false);
    expect(d.eggs).toBe(2); // 원본 0x2119B2C: 빈사 방치로 디지에그가 되어도 디지에그화 횟수가 오른다
    expect(reborn.events.some((e) => e.type === 'egg' && e.reason === 'sick')).toBe(true);
    // 마지막 한 마리도 원작처럼 로스트
    expect(run(mon({}), true).save.digimon.length).toBe(0);
  });
  it('병·부상·굶주림을 20시간 방치하면 빈사, 원인을 고치면 회복 (help #137·#140~142)', () => {
    const base = { ...freshSave(0), nextUid: 3 };
    const two = (patch: Partial<Digimon>) => ({ ...base, digimon: [{ ...newDigimon(1, '깜몬'), hunger: 100, ...patch }, newDigimon(2, '깜몬')] });
    let r = advance(two({ sick: true }), ticks(1200), seeded(1));
    const hurt = r.save.digimon.find((x) => x.uid === 1)!;
    expect(hurt.dying).toBe(true);
    expect(r.events.some((e) => e.type === 'dying' && e.cause === 'sick')).toBe(true);
    // 빈사 중에는 훈련하지 않는다
    expect(isTraining({ ...hurt, sick: false, cage: '운동장' })).toBe(false);
    // 병을 고치면 다음 분에 빈사에서 벗어난다
    // 약으로 고치면 스트레스도 0(원본 0x02119A68) — 그래야 스트레스 100으로 바로 다시 병에 걸리지 않는다
    const healed = { ...r.save, digimon: r.save.digimon.map((x) => (x.uid === 1 ? { ...x, sick: false, stress: 0, hunger: 100 } : x)) };
    r = tickOnce(healed, seeded(1));
    expect(r.save.digimon.find((x) => x.uid === 1)!.dying).toBe(false);
    expect(r.events.some((e) => e.type === 'revived')).toBe(true);
    // 배고픔 0이 깨어 있는 시간으로 하루 이어지면 빈사
    const starving = tickOnce(two({ hunger: 0, starvingMinutes: 1199 }), seeded(1));
    expect(starving.events.some((e) => e.type === 'dying' && e.cause === 'hunger')).toBe(true);
  });
  it('기억 진화: 바뀌기 전 모습을 세대별로 두 칸 기억하고 수명이 다할 때 그 모습으로 진화할 수 있다 (원본 0x2062E80·0x21165A4)', () => {
    const agu = newDigimon(1, '아구몬');
    const m1 = remember(agu)!;
    expect(m1.first[3]).toBe('아구몬');
    const m2 = remember({ ...agu, speciesId: '가오몬', memory: m1 })!;
    expect([m2.first[3], m2.second[3]]).toEqual(['가오몬', '아구몬']);
    // 코로몬(유년기II)이 다음 세대(성장기) 기억 두 칸을 가지면 1/3씩
    const koro = { ...newDigimon(2, '코로몬'), memory: m2 };
    expect(memoryEvolution(koro, '아구몬', () => 0.1)).toBe('아구몬'); // r=0 → 둘째 기억
    expect(memoryEvolution(koro, '아구몬', () => 0.5)).toBe('가오몬'); // r=1 → 첫째 기억
    expect(memoryEvolution(koro, '아구몬', () => 0.9)).toBe(null); // r=2 → 원래 진화
    // 진화 조건을 못 채웠으면 첫째 기억
    expect(memoryEvolution(koro, null, () => 0.9)).toBe('가오몬');
    // 첫째만 있으면 1/2
    const one = { ...koro, memory: m1 };
    expect(memoryEvolution(one, '가오몬', () => 0.2)).toBe('아구몬');
    expect(memoryEvolution(one, '가오몬', () => 0.7)).toBe(null);
  });
  it('수명이 다한 개체만 기억 진화하고, 디지에그는 유년기I 기억으로 부화한다', () => {
    const mem = { first: { 3: '가오몬', 1: '푸니몬' }, second: {} };
    const young = { ...freshSave(0), digimon: [{ ...newDigimon(1, '코로몬'), hunger: 100, memory: mem }, newDigimon(2, '깜몬')] };
    // 수명 전에는 기억으로 진화하지 않는다
    expect(tickFarm(young, () => 0.2).events.some((e) => e.type === 'evolved')).toBe(false);
    const old = { ...young, digimon: young.digimon.map((d) => (d.uid === 1 ? { ...d, stageAge: LIFE[2] } : d)) };
    const r = tickFarm(old, () => 0.2);
    const e = r.events.find((x) => x.type === 'evolved' && x.uid === 1);
    expect(e && e.type === 'evolved' && e.to).toBe('가오몬');
    expect(e && e.type === 'evolved' && e.memory).toBe(true);
    // 부화: 기억한 유년기I
    const egg = { ...young, digimon: [{ ...newDigimon(1, '깜몬'), isEgg: true, stageAge: EGG_MINUTES - 1, memory: mem }, newDigimon(2, '깜몬')] };
    expect(tickFarm(egg, () => 0.2).save.digimon[0].speciesId).toBe('푸니몬');
  });
  it('사냥한 올챙몬은 베비도몬·푸치몬 기억을 갖고 태어나 디지에그에서 푸치몬으로 부화한다 (원본 arm9 0x20620D8, 형규 원작 확인)', () => {
    expect(preEvolutions('올챙몬')).toEqual(['베비도몬']);
    expect(preEvolutions('베비도몬')).toEqual(['푸치몬']);
    expect(seedMemory('올챙몬', () => 0.3)).toEqual({ first: { 2: '베비도몬', 1: '푸치몬' }, second: {} });
    const otama = newDigimon(5, '올챙몬', () => 0.3, true);
    expect(otama.memory?.first[1]).toBe('푸치몬');
    // 베이더몬·푸쿠몬까지 키운 뒤 디지에그가 되어도 유년기I 기억은 푸치몬
    const egg = { ...freshSave(0), digimon: [{ ...otama, speciesId: '푸쿠몬', isEgg: true, stageAge: EGG_MINUTES - 1 }, newDigimon(2, '깜몬')] };
    expect(tickFarm(egg, () => 0.2).save.digimon[0].speciesId).toBe('푸치몬');
  });
  it('기억 채우기: 진화 전 목록에서 무작위, 특수 종은 피하고, 궁극체·유년기I은 채우지 않는다', () => {
    // 코로몬 진화 전 = 새싹몬·깜몬·모크몬·유라몬 (원본 목록과 같음)
    expect([...preEvolutions('코로몬')].sort()).toEqual(['깜몬', '모크몬', '새싹몬', '유라몬'].sort());
    const firsts = new Set(Array.from({ length: 40 }, (_, i) => seedMemory('아구몬', seeded(i + 1))?.first[1]));
    expect([...firsts].every((b) => preEvolutions('코로몬').includes(b!))).toBe(true);
    expect(firsts.size).toBeGreaterThan(1);
    // 유년기I이 되는 종은 유년기I 12종 중 하나 (유년기II가 섞이지 않음)
    for (let i = 0; i < 30; i++) for (const id of ['아구몬', '가오몬', '올챙몬', '그레이몬']) expect(getSpecies(seedMemory(id, seeded(i + 7))!.first[1]!).stage).toBe(1);
    expect(seedMemory('깜몬', () => 0.5)).toBeUndefined();
    expect(seedMemory('워그레이몬', () => 0.5)).toBeUndefined();
    expect(seedMemory('빅토리그레이몬', () => 0)?.first[5]).toBeUndefined();
    expect(seedMemory('빅토리그레이몬', () => 0)?.first[4]).toBe(preEvolutions('라이즈그레이몬')[0]);
  });
  it('예전 저장의 잡은 디지몬은 빈 기억 칸만 채우고, 이미 적힌 기억은 그대로 둔다', () => {
    const base = freshSave(0);
    const { memory: _m, ...plain } = newDigimon(3, '올챙몬', () => 0.3);
    const kept = { ...newDigimon(4, '아구몬', () => 0.3), memory: { first: { 1: '푸니몬', 2: '코로몬' }, second: {} } };
    const up = upgradeSave({ ...base, digimon: [plain, kept] });
    expect(up.digimon[0].memory?.first[1]).toBe('푸치몬');
    expect(up.digimon[1].memory?.first).toEqual({ 1: '푸니몬', 2: '코로몬' });
  });
  it('뿔몬→사이케몬은 페널티 없이 데이터 수치만 본다 (롬 데이터10 → 진화 루트 개편에서 25), 아구몬 페널티4는 바로 스카몬', () => {
    const tuno = { ...newDigimon(1, '뿔몬'), ap: { ...newDigimon(1, '뿔몬').ap, 데이터: 25 } };
    expect(findEvolution(tuno, 9, 999)).toMatchObject({ kind: 'evolve', to: '사이케몬' });
    // 위키: 아구몬은 페널티4면 바로 스카몬
    expect(findEvolution({ ...newDigimon(2, '아구몬'), penalties: 4 }, 9, 999)).toMatchObject({ kind: 'evolve', to: '스카몬' });
  });
  it('현재 HP: 훈련으로 줄고(최소1) 1/10 이하면 빈사, 자연 회복·양호실로 찬다', () => {
    expect(trainingHpCost(1)).toBe(-120);
    expect(facilityHpEffects(16)).toEqual([{ every: 2, amount: 8 }]);
    const base = { ...freshSave(0), nextUid: 3 };
    const mon = (patch: Partial<Digimon>) => ({ ...base, digimon: [{ ...newDigimon(1, '아구몬', () => 0.5), hunger: 100, ...patch }, newDigimon(2, '깜몬')] });
    const max = newDigimon(1, '아구몬', () => 0.5).stats.hp;
    // 자연 회복: 원본대로 10분이 넘으면(11분째) 최대의 1% (overlay9_18 0x21186BC, 2026-12-24 원작 값으로 되돌림)
    let r = advance(mon({ hpNow: max - 50 }), ticks(11), seeded(1));
    expect(r.save.digimon[0].hpNow).toBe(max - 50 + Math.trunc(max / 100));
    r = advance(mon({ hpNow: max - 50 }), ticks(10), seeded(1));
    expect(r.save.digimon[0].hpNow).toBe(max - 50);
    // 1/10 이하 → 빈사, 회복하면 해제
    r = tickOnce(mon({ hpNow: Math.trunc(max / 10) }), seeded(1));
    expect(r.events.some((e) => e.type === 'dying' && e.cause === 'hp')).toBe(true);
    const healed = { ...r.save, digimon: r.save.digimon.map((d) => (d.uid === 1 ? { ...d, hpNow: max } : d)) };
    expect(tickOnce(healed, seeded(1)).save.digimon[0].dying).toBe(false);
    // 배틀은 현재 HP로 시작하고 남은 HP가 그대로 남는다
    const d = { ...newDigimon(1, '아구몬', () => 0.5), hpNow: 100 };
    expect(createBattle([entrantOf(d, '일반')], []).units[0].hp).toBe(100);
    expect(applyBattleResult(d, false, false, () => 0.9, false, 40).hpNow).toBe(40);
  });
  it('양호실 HP 회복에도 케이지 레벨 배율이 붙는다', () => {
    const max = newDigimon(1, '아구몬', () => 0.5).stats.hp;
    const s = (lv: number): SaveData => ({ ...freshSave(0), nextUid: 3, cageLevels: { '미니 양호실': lv }, digimon: [{ ...newDigimon(1, '아구몬', () => 0.5), hunger: 100, cage: '미니 양호실', hpNow: max - 300 }, newDigimon(2, '깜몬')] });
    // 2분 안에는 자연 회복(11분째)이 붙지 않는다
    const gain = (lv: number) => (advance(s(lv), 2, seeded(1)).save.digimon[0].hpNow ?? 0) - (max - 300);
    // 원본 미니 양호실 2분마다 +8 × 케이지 레벨 배율 (2026-12-24 원작 값으로 — 예전 ×5 폐지)
    expect(gain(0)).toBe(8);
    expect(gain(1)).toBe(16);
    expect(gain(2)).toBe(24);
  });
  it('먹으면 HP가 차고(포만감 1칸마다 1%), 다음 날 아침에는 가득 찬다', () => {
    const d = { ...newDigimon(1, '아구몬', () => 0.5), hpNow: 100 };
    const unit = 100 / getSpecies('아구몬').size;
    expect(eatHp(d, unit).hpNow).toBe(100 + Math.trunc(d.stats.hp / 100));
    const s = { ...freshSave(0), digimon: [{ ...d, hunger: 100 }], clock: 23 * 60 + 59 };
    const r = endDay(s, seeded(1));
    expect(r.save.digimon[0].hpNow).toBe(d.stats.hp); // 다음 날은 가득 (형규 지정)
  });
  it('케이지 레벨 업: 랭크가 허락하면 Lv1(값×1)·Lv2(값×1.5), 훈련 효과 2·3배', () => {
    const base = { ...freshSave(0), cages: [...freshSave(0).cages, '운동장'], bits: 999999 };
    expect(cageLevelUp(base, '운동장')).toMatchObject({ ok: false, reason: '지금의 테이머 랭크로는 레벨 업 할 수 없습니다.' });
    const champ = { ...base, champion: true };
    expect(cageLevelUp(champ, '운동장')).toEqual({ ok: true, next: 1, price: 10000 });
    expect(cageLevelUp({ ...champ, cageLevels: { 운동장: 1 } }, '운동장')).toEqual({ ok: true, next: 2, price: 15000 });
    expect(cageLevelUp({ ...champ, cageLevels: { 운동장: 2 } }, '운동장')).toMatchObject({ ok: false });
    expect(shopItems(champ).some((i) => i.id === 'cagelv:운동장')).toBe(true);
    // 배율: 계절 가산 뒤 곱하고 난수 폭을 더한다
    expect(trainingDelta(0, 3, 0, () => 0.5, 2)).toBe(trainingDelta(0, 6, 0, () => 0.5, 1));
  });
  it('케이지 사는 값·해금은 원본 아이템 표(cage-shop.txt)', () => {
    const base = { ...freshSave(0), bits: 9999999, titles: [] as string[] };
    const cages = (s: typeof base) => shopItems(s).filter((i) => i.id.startsWith('cage:')).map((i) => [i.id.slice(5), i.price]);
    // 처음부터 파는 것: 미니 체육관 4000(해금 0). 공터·운동장·미니 양호실은 처음부터 가진다
    expect(cages(base)).toContainEqual(['미니 체육관', 4000]);
    expect(freshSave(0).cages).toEqual(expect.arrayContaining(['공터', '운동장', '미니 양호실']));
    expect(cagePrice('운동장')).toBe(0);
    // 랭크 해금(값 1 = 블루): 초원 11000
    expect(cageUnlocked(base, '초원')).toBe(false);
    expect(cageUnlocked({ ...base, titles: rankUp(2) }, '초원')).toBe(true);
    expect(cagePrice('초원')).toBe(11000);
    // 타이틀 해금: 체육관은 10번 타이틀
    expect(cageUnlocked(base, '체육관')).toBe(false);
    expect(cageUnlocked({ ...base, titles: ['m10'] }, '체육관')).toBe(true);
    expect(cagePrice('링')).toBe(60000);
    // 내성 시설도 해금되면 판다: 신전 23,000(랭크 값 4 = 브론즈), 동굴 16,000(타이틀 6번)
    expect(cagePrice('신전')).toBe(23000);
    expect(cageUnlocked({ ...base, titles: ['m6'] }, '동굴')).toBe(true);
    expect(shopItems({ ...base, titles: ['m6'] }).some((i) => i.id === 'cage:동굴')).toBe(true);
    // 원작 시설 표에 없는 미니 숲·미니 공장·미니 얼음은 없다. 옛 저장은 산 값을 돌려받고 디지몬은 기본 케이지로
    expect(CAGES.some((c) => ['미니 숲', '미니 공장', '미니 얼음'].includes(c.id))).toBe(false);
    const had = upgradeSave({ ...freshSave(0), bits: 100, cages: [...freshSave(0).cages, '미니 숲', '미니 공장'], digimon: [{ ...newDigimon(1, '깜몬'), cage: '미니 숲', cageInstance: 'x' }] });
    expect(had.bits).toBe(900);
    expect(had.cages.some((c) => c.startsWith('미니 숲') || c === '미니 공장')).toBe(false);
    expect(had.digimon[0]).toMatchObject({ cage: '기본 케이지', cageInstance: null });
    // 옛 저장에도 운동장을 넣는다(한 번만)
    const old = upgradeSave({ ...freshSave(0), cages: ['기본 케이지', '공터'] });
    expect(old.cages.filter((c) => c === '운동장')).toHaveLength(1);
    expect(upgradeSave(old).cages.filter((c) => c === '운동장')).toHaveLength(1);
  });
  it('부상 위험도는 상처약·진화로 0이 되고, 약·상처약 확률은 원본 표', () => {
    expect(CURE_CHANCE.slice(1)).toEqual([1, 1, 1, 1, 1, 1]);
    expect(TREAT_CHANCE.slice(1)).toEqual([1, 1, 0.9, 0.8, 0.6, 0.5]);
    const d = { ...newDigimon(1, '코로몬'), injured: true, injuryRisk: 50, battles: 5 };
    const s = { ...freshSave(0), digimon: [d], salve: 1 };
    expect(only(treat(s, 1, () => 0).save).injuryRisk).toBe(0);
    const evo = evaluateEvolutions({ ...freshSave(0), digimon: [{ ...d, injured: false }] }, () => 0.5);
    expect(only(evo.save).injuryRisk).toBe(0);
  });
  it('디지에그 그림은 디지에그화 횟수로 고른다 (원본 0x2119B2C)', () => {
    expect([0, 1, 2, 6, 7, 8, 100].map(eggSpriteIndex)).toEqual([0, 1, 2, 6, 7, 7, 7]);
  });
  it('똥·상한 먹이가 있는 케이지는 60분이 넘을 때마다 그 수만큼 스트레스 (원본 0x211AE00, help #139·#141)', () => {
    const at = (patch: Partial<Digimon>, rotten: string[]) => tickFarm({ ...freshSave(0), clock: 10 * 60, digimon: [{ ...newDigimon(1, '깜몬'), hunger: 100, cageInstance: 'c1', stress: 10, dirtMinutes: 60, ...patch }] }, seeded(1), false, rotten);
    const one = at({}, ['c1']);
    expect(one.events).toContainEqual({ type: 'grumble', uid: 1, name: '깜몬', reason: 'dirty' });
    expect(one.save.digimon[0].dirtMinutes).toBe(0);
    const three = at({ poop: 1 }, ['c1', 'c1']); // 똥 1 + 상한 먹이 2
    expect(three.save.digimon[0].stress! - one.save.digimon[0].stress!).toBeCloseTo(2, 5);
    const clean = at({ dirtMinutes: 10 }, []);
    expect(clean.save.digimon[0]).toMatchObject({ dirtMinutes: 9, sick: false });
    // 예전 임시 규칙(180분이면 바로 병)은 없다
    let cur = { ...freshSave(0), digimon: [{ ...newDigimon(1, '깜몬'), hunger: 100, cageInstance: 'c1' }] } as SaveData;
    for (let i = 0; i < 180; i++) cur = tickFarm(cur, seeded(i), false, ['c1']).save;
    expect(cur.digimon[0].sick).toBe(false);
  });
  it('치워서 케이지에 더러운 것이 없어지면 스트레스 -1 (원본 반응 9)', () => {
    const s = { ...freshSave(0), digimon: [{ ...newDigimon(1, '깜몬'), cageInstance: 'c1', stress: 5 }, { ...newDigimon(2, '깜몬'), cageInstance: 'c2', stress: 5 }] } as SaveData;
    const r = cleanRelief(s, 'c1', 0);
    expect(r.save.digimon.map((d) => d.stress)).toEqual([4, 5]);
    expect(r.events).toEqual([{ type: 'relieved', uids: [1] }]);
    expect(cleanRelief(s, 'c1', 1).events).toEqual([]);
    expect(cleanRelief({ ...s, digimon: [{ ...s.digimon[0], poop: 1 }] }, 'c1', 0).events).toEqual([]);
  });
});

describe('championship (원본: 가을 5일, 예선 ×3·4년마다 본선 ×5)', () => {
  // y년차 가을 d일 09:00
  const at = (y: number, d: number) => (((y - 1) * 32 + 16 + (d - 1)) * 1440) + 9 * 60;
  const bronze = (clock: number): SaveData => ({ ...freshSave(0), clock, titles: rankUp(5) });
  const champ = (s: SaveData) => todaysMatches(s).find((x) => x.id === 'prelim' || x.id === 'final');

  it('원본 라운드 팀: 예선 6·6·4팀, 본선 4·3·2·2·1팀 (championship.txt)', () => {
    expect(CHAMP_TEAMS.prelim.map((r) => r.length)).toEqual([6, 6, 4]);
    expect(CHAMP_TEAMS.final.map((r) => r.length)).toEqual([4, 3, 2, 2, 1]);
    expect(npcTeam(98)!.members.map((m) => m.speciesId)).toEqual(['아폴로몬', '스컬그레이몬', '기가시드라몬']);
    expect(championshipFoes('final', 4, () => 0.5)!.map((f) => f.speciesId)).toEqual(['아폴로몬', '스컬그레이몬', '기가시드라몬']);
    expect(championshipTeam('prelim', 0, () => 0.99)).toBe(76);
  });

  it('이미 시작한 연속전은 15시 엔트리 마감 뒤에도 이어서 (배틀 중 시간이 흐르게 바꾼 웹판 규칙, 2026-12-04)', () => {
    const s = applyMatch(bronze(at(1, 5)), champ(bronze(at(1, 5)))!, true); // 1회전 승리 → 2회전 대기
    const late = { ...s, clock: s.clock + 6 * 60 + 30 }; // 15:30
    expect(champ(late)?.name).toBe('챔피언십 예선 2회전');
    expect(todaysMatches(late).length).toBe(1); // 타이틀 매치 새 엔트리는 마감
    expect(champ({ ...bronze(at(1, 5)), clock: at(1, 5) + 6 * 60 + 30 })).toBeUndefined(); // 시작 안 했으면 마감
  });

  it('예선은 가을 5일에만, 브론즈 테이머부터 (참가권 1)', () => {
    expect(champ({ ...bronze(at(1, 5)), titles: rankUp(4) })).toBeUndefined();
    expect(champ(bronze(at(1, 4)))).toBeUndefined();
    expect(champ(bronze(at(1, 5)))?.name).toBe('챔피언십 예선 1회전');
  });

  it('예선 3연승이면 50,000과 본선 참가권, 지면 같은 날 1회전부터 다시', () => {
    let s = bronze(at(1, 5));
    const bits0 = s.bits;
    s = applyMatch(s, champ(s)!, true);
    expect(champ(s)?.name).toBe('챔피언십 예선 2회전');
    s = applyMatch(s, champ(s)!, false);
    expect(champ(s)?.name).toBe('챔피언십 예선 1회전');
    for (let i = 0; i < 3; i++) s = applyMatch(s, champ(s)!, true);
    expect(s.qualifiedYear).toBe(1);
    expect(s.bits).toBe(bits0 + 50000);
    expect(champ(s)?.name).toBe('챔피언십 예선 1회전'); // 다시 출전 가능
    expect(champ({ ...s, clock: at(2, 5), finalRound: 2 })?.name).toBe('챔피언십 예선 1회전'); // 다른 해의 라운드 기록은 무시
  });

  it('4년차는 본선 해: 참가권이 없으면 열리지 않고, 5연승하면 우승·300,000', () => {
    expect(isFinalYear(4) && !isFinalYear(1) && isFinalYear(8)).toBe(true);
    expect(champ(bronze(at(4, 5)))).toBeUndefined();
    let s: SaveData = { ...bronze(at(4, 5)), qualifiedYear: 2 };
    const names: string[] = [];
    for (let i = 0; i < 5; i++) {
      const m = champ(s)!;
      names.push(m.name);
      s = applyMatch(s, m, true);
    }
    expect(names).toEqual(['챔피언십 본선 1회전', '챔피언십 본선 2회전', '챔피언십 본선 3회전', '챔피언십 본선 준결승', '챔피언십 결승']);
    expect(s.champion).toBe(true);
    expect(s.bits).toBe(bronze(0).bits + 300000);
    expect(tamerRank(s)).toBe(9);
  });

  it('본선에서 져도 참가권은 남는다 (원본은 줄이지 않음)', () => {
    let s: SaveData = { ...bronze(at(4, 5)), qualifiedYear: 2 };
    s = applyMatch(s, champ(s)!, true);
    s = applyMatch(s, champ(s)!, false);
    expect(s.qualifiedYear).toBe(2);
    expect(champ(s)?.name).toBe('챔피언십 본선 1회전');
  });
});

describe('day flow', () => {
  it('entry notices catch up after 07:00 but never invite after closing', () => {
    const at = (minutes: number) => ({ ...freshSave(0), clock: 2 * 1440 + minutes, titleChecks: ['m8'] });
    expect(matchEntryNotice(at(6 * 60 + 59))).toBeNull();
    for (const minutes of [7 * 60, 10 * 60 + 23, 14 * 60 + 59]) {
      expect(matchEntryNotice(at(minutes))).toEqual({ key: '1:0:3', names: ['봄의 시작'] });
    }
    expect(matchEntryNotice(at(15 * 60))).toBeNull();
    expect(matchEntryNotice(at(21 * 60))).toBeNull();
    // 이미 딴 타이틀은 안내하지 않는다(원본 +0xC0 검사). 다시 도전은 같은 날에도 할 수 있다
    expect(matchEntryNotice({ ...at(10 * 60), titles: won(1) })).toBeNull();
    const m = todaysMatches(at(10 * 60))[0];
    const after = applyMatch(at(10 * 60), m, true);
    expect(after.bits).toBe(at(0).bits + m.prize);
    expect(todaysMatches(after).map((x) => x.id)).toContain(m.id);
    const again = applyMatch(after, m, true); // 같은 날 한 번 더
    expect(again.bits).toBe(at(0).bits + m.prize * 2);
    expect(again.titles.filter((x) => x === m.id)).toHaveLength(1);
  });
  it('entry notice needs the title check and stops once that title is won (원본 overlay9_18 0x2121138)', () => {
    const s = { ...freshSave(0), clock: 2 * 1440 + 9 * 60 };
    expect(s.titleChecks).toEqual([]);
    expect(matchEntryNotice(s)).toBeNull();
    const checked = toggleTitleCheck(s, 'm8');
    expect(isTitleChecked(checked, 'm8')).toBe(true);
    expect(matchEntryNotice(checked)?.names).toEqual(['봄의 시작']);
    expect(isTitleChecked(toggleTitleCheck(checked, 'm8'), 'm8')).toBe(false);
    const lost = applyMatch(checked, todaysMatches(checked)[0], false);
    expect(isTitleChecked(lost, 'm8')).toBe(true);
    const win = applyMatch(checked, todaysMatches(checked)[0], true);
    expect(isTitleChecked(win, 'm8')).toBe(false);
    expect(matchEntryNotice({ ...win, clock: win.clock + 32 * 1440 })).toBeNull();
  });
  it('calendar counts checked and unchecked unwon titles and drops won ones (원본 overlay9_1 0x210F1C4)', () => {
    const spring = TITLES.filter((t) => t.season === 0 && titleOpenRank(t) <= 1);
    const [a, b] = spring;
    let s: SaveData = { ...freshSave(0), titleChecks: [a.id] };
    let marks = calendarMarks(s, 0, 1);
    expect(marks[a.day]).toContainEqual({ name: a.name, checked: true });
    expect(marks[b.day]).toContainEqual({ name: b.name, checked: false });
    s = { ...s, titles: [b.id] };
    marks = calendarMarks(s, 0, 1);
    expect((marks[b.day] ?? []).some((x) => x.name === b.name)).toBe(false);
    // 챔피언십: 참가권과 체크가 있어야 가을 5일 체크 쪽에 하나
    const bronze = { ...freshSave(0), titles: rankUp(5) };
    expect((calendarMarks(bronze, 2, 1)[5] ?? []).some((x) => x.name.startsWith('챔피언십'))).toBe(false);
    expect(calendarMarks({ ...bronze, titleChecks: ['prelim'] }, 2, 1)[5]).toContainEqual({ name: '챔피언십 예선', checked: true });
    expect((calendarMarks({ ...freshSave(0), titleChecks: ['prelim'] }, 2, 1)[5] ?? []).some((x) => x.name.startsWith('챔피언십'))).toBe(false);
  });
  it('스케줄: 계절을 골라 그 계절 대회를 날짜 순으로 모두 본다 (원작 txt_list #1810, 형규 지정 2026-12-28)', () => {
    const s = { ...freshSave(0), clock: 2 * 1440 + 8 * 60, titles: ['m8'] }; // 봄 3일, 그린 테이머
    for (let season = 0; season < 4; season++) {
      const list = seasonSchedule(s, season);
      expect(list.filter((m) => !['prelim', 'final'].includes(m.id))).toHaveLength(TITLES.filter((t) => t.season === season).length);
      expect(list.map((m) => m.day)).toEqual([...list.map((m) => m.day)].sort((a, b) => a - b));
      for (const m of list) if (!m.open) { expect(m.openRank).toMatch(/테이머$/); expect(m.checkable).toBe(false); }
    }
    const spring = seasonSchedule(s, 0);
    expect(spring.find((m) => m.id === 'm8')).toMatchObject({ won: true, checkable: false, open: true });
    expect(spring.some((m) => m.past)).toBe(spring.some((m) => m.day < 3));
    expect(seasonSchedule(s, 1).every((m) => !m.past && !m.today)).toBe(true);
    // 가을에는 챔피언십 예선 (브론즈부터)
    expect(seasonSchedule(s, 2).find((m) => m.id === 'prelim')).toMatchObject({ day: 5, open: false, openRank: rankName(5) });
    expect(seasonSchedule({ ...s, titles: rankUp(5) }, 2).find((m) => m.id === 'prelim')).toMatchObject({ open: true, checkable: true });
    // 랭크가 오르면 더 많이 열린다
    const openCount = (x: typeof s) => [0, 1, 2, 3].flatMap((k) => seasonSchedule(x, k)).filter((m) => m.open).length;
    expect(openCount({ ...s, titles: rankUp(5) })).toBeGreaterThan(openCount(s));
  });
  it('육성 화면 타이틀 칸: 가까운 타이틀 6개 + 챔피언십, 오늘·획득 표시, 난이도는 프리 배틀 별 눈금', () => {
    const s = { ...freshSave(0), clock: 2 * 1440 + 8 * 60, titles: ['m8'] };
    const list = upcomingMatches(s);
    expect(list).toHaveLength(7);
    expect(list[0]).toMatchObject({ id: 'm8', name: '봄의 시작', today: true, won: true, checkable: true });
    expect(list.at(-1)).toMatchObject({ id: 'prelim', checkable: false });
    expect(upcomingMatches({ ...s, titles: rankUp(5) }).at(-1)).toMatchObject({ id: 'prelim', checkable: true });
    const lv = TITLES.map((t) => titleDifficulty(t.id, t.format));
    expect(Math.min(...lv)).toBeGreaterThanOrEqual(1);
    expect(Math.max(...lv)).toBeLessThanOrEqual(11);
    const avg = (r: number) => { const a = TITLES.filter((t) => t.minRank === r).map((t) => titleDifficulty(t.id, t.format)); return a.reduce((x, y) => x + y, 0) / a.length; };
    expect(avg(1)).toBeLessThan(avg(4));
    expect(avg(4)).toBeLessThan(avg(8));
    expect(titleDifficulty('final')).toBeGreaterThanOrEqual(titleDifficulty('prelim'));
  });
  it('불러올 때 남은 라이벌 도전장은 지운다 (받는다로 연 창 안에서만 유효)', () => {
    const left = { ...freshSave(0), challenge: { id: 0x85, team: 111, prize: 4500, name: 'A', from: '영희' } };
    expect(upgradeSave(left).challenge).toBeUndefined();
  });
  it('old saves start with no title checks', () => {
    const old = { ...freshSave(0) } as SaveData;
    delete old.titleChecks;
    expect(upgradeSave(old).titleChecks).toEqual([]);
  });
  it('read notices are suppressed that day, but can recur next year', () => {
    const s = { ...freshSave(0), clock: 2 * 1440 + 9 * 60, titleChecks: ['m8'] };
    const notice = matchEntryNotice(s)!;
    expect(matchEntryNotice(s, notice.key)).toBeNull();
    expect(matchEntryNotice({ ...s, clock: s.clock + 32 * 1440 }, notice.key)?.key).toBe('2:0:3');
    expect(matchEntryNotice(freshSave(0))).toBeNull();
  });
  it('championship notices respect rank, the check and the series round', () => {
    const s = { ...freshSave(0), clock: 20 * 1440 + 10 * 60, titles: rankUp(5), titleChecks: ['prelim', 'final'] };
    expect(matchEntryNotice({ ...s, titleChecks: [] })?.names ?? []).not.toContain('챔피언십 예선 1회전');
    expect(matchEntryNotice({ ...s, titles: [] })?.names ?? []).not.toContain('챔피언십 예선 1회전');
    expect(matchEntryNotice(s)?.names).toContain('챔피언십 예선 1회전');
    // 이미 시작한 연속전(2회전부터)에는 아침 안내를 다시 보내지 않는다
    const finals = { ...s, clock: (3 * 32 + 20) * 1440 + 10 * 60, qualifiedYear: 1 };
    expect(matchEntryNotice(finals)?.names).toContain('챔피언십 본선 1회전');
    expect(matchEntryNotice({ ...finals, finalRound: 1, champYear: 4 })?.names ?? []).not.toContain('챔피언십 본선 2회전');
  });
  it('offline progress stops at the calendar instead of silently skipping the night', () => {
    const s = { ...freshSave(0), clock: 21 * 60 + 58 };
    const r = advanceOffline(s, 720, seeded(1));
    expect(r.elapsedMinutes).toBe(2);
    expect(r.save.clock).toBe(22 * 60);
    expect(s.clock).toBe(21 * 60 + 58);
    expect(advanceOffline(r.save, 720).elapsedMinutes).toBe(0);
    expect(advanceOffline(r.save, 1).save).toBe(r.save);
  });
  it('offline progress respects elapsed minutes and the twelve-hour cap', () => {
    const s = { ...freshSave(0), clock: 7 * 60 };
    expect(advanceOffline(s, 3.9, seeded(1)).elapsedMinutes).toBe(3);
    expect(advanceOffline(s, 10000, seeded(1)).elapsedMinutes).toBe(720);
    for (const minutes of [-1, NaN, Infinity]) expect(advanceOffline(s, minutes).save).toBe(s);
  });
  it.each([
    [21 * 60, 1440 + 7 * 60],
    [1440 + 2 * 60, 1440 + 7 * 60],
    [7 * 1440 + 21 * 60, 8 * 1440 + 7 * 60],
    [31 * 1440 + 21 * 60, 32 * 1440 + 7 * 60],
  ])('calendar and sleep agree across dawn, season and year boundaries (%i)', (clock, morning) => {
    const s = { ...freshSave(0), clock };
    expect(nextMorningClock(s)).toBe(morning);
    expect(endDay(s, seeded(1)).save.clock).toBe(morning);
  });
  it('the day ends at 23:59 and the night is slept through to 07:00 without hunger or poop', () => {
    const base = freshSave(0);
    const s: SaveData = { ...base, clock: 23 * 60 + 59, digimon: [{ ...only(base), hunger: 50, poop: 0, stageAge: 100 }] };
    expect(isNight(s)).toBe(true);
    const r = endDay(s, seeded(1));
    expect(dateOf(r.save.clock)).toMatchObject({ day: 2, hour: 7, minute: 0 });
    expect(only(r.save).hunger).toBe(50);
    expect(only(r.save).poop).toBe(0);
    expect(only(r.save).stageAge).toBe(100 + NIGHT_AGE_TICKS); // 2026-12-29: 밤 9시간만큼 나이만 오른다(형규 원작 확인). 예전: 밤에는 시계가 멈춰 나이가 오르지 않는다 (LIFE_TICK_MINUTES)
    expect(isNight(r.save)).toBe(false);
  });
  it('training reports what changed, and poop is cleaned one at a time', () => {
    const base = freshSave(0);
    const s: SaveData = { ...base, clock: 9 * 60, digimon: [{ ...only(base), cage: '운동장', trainMinutes: 14, hunger: 80, poop: 2 }] };
    const r = tickFarm(s, seeded(2));
    expect(r.events.find((e) => e.type === 'trained')).toMatchObject({ changes: expect.stringContaining('HP +') });
    const c = cleanOne(r.save, 1);
    expect(only(c.save).poop).toBe(only(r.save).poop - 1);
  });
});

describe('partial meat bites (원본 사육장 식사 overlay9_18 0x0211BC24)', () => {
  it('세대별 한 입 표 [1,1,1,2,3,4], 4만큼 먹으면 배 한 칸(포만감 100/종 용량)·HP 1%, 잔량은 저장을 넘어 이어진다', () => {
    expect(FARM_BITE).toEqual([0, 1, 1, 1, 2, 3, 4]);
    const s = freshSave(0); s.digimon = [newDigimon(1, '깜몬')]; s.digimon[0].hunger = 0;
    const size = getSpecies('깜몬').size;
    let r = biteFloorFood(s, [{kind:'meat',x:200,y:300}], 1, 0);
    expect(r.save.digimon[0]).toMatchObject({ hunger: 0, mealCarry: 1 });
    expect(r.foods[0].remaining).toBe(100 - MEAT_UNIT);
    expect(r.save.meat).toBe(s.meat);
    expect(restoreFloorFood(r.save, JSON.parse(JSON.stringify(r.foods)))).toEqual(r.foods);
    for (let i = 0; i < 3; i++) r = biteFloorFood(r.save, r.foods, 1, 0);
    expect(r.save.digimon[0].hunger).toBeCloseTo(100 / size); expect(r.save.digimon[0].mealCarry).toBe(0);
    expect(r.foods[0].remaining).toBe(75);
    expect(s.digimon[0].hunger).toBe(0);
    // 성숙기는 한 입에 2, 궁극체는 4: 고기 하나(16)를 8입·4입에 먹는다
    const bites = (id: string) => { let t = { ...freshSave(0), meat: 1, digimon: [{ ...newDigimon(1, id), hunger: 0 }] }, f: readonly FloorFood[] = [{ kind: 'meat', x: 1, y: 1 }], n = 0; while (f.length && n < 50) { const q = biteFloorFood(t, f, 1, 0); if (!q.ok) break; t = q.save; f = q.foods; n++; } return { n, hunger: t.digimon[0].hunger }; };
    expect(bites('그레이몬').n).toBe(8);
    expect(bites('워그레이몬').n).toBe(4);
    // 고기 하나 = 배 4칸: 종 용량이 클수록 덜 찬다
    expect(bites('그레이몬').hunger).toBeCloseTo(400 / getSpecies('그레이몬').size);
  });
  it('성숙기(용량 14)는 빈 배에서 배 14칸 = 고기 3.5개(28입)에 가득 찬다 — 칸 단위로 계산해 반올림 오차로 한 칸 더 먹지 않는다', () => {
    expect(getSpecies('그레이몬').size).toBe(14);
    let t = { ...freshSave(0), meat: 10, digimon: [{ ...newDigimon(1, '그레이몬'), hunger: 0 }] }, f: readonly FloorFood[] = [], n = 0;
    while (n < 100) {
      if (!f.length) f = [{ kind: 'meat', x: 1, y: 1 }];
      const q = biteFloorFood(t, f, 1, 0); if (!q.ok) break; t = q.save; f = q.foods; n++;
    }
    expect(n).toBe(28);
    expect(t.digimon[0].hunger).toBe(100);
    expect(bellyAdd(100, 14, -1)).toBeCloseTo(1300 / 14);
    expect(bellyAdd(bellyAdd(100, 14, -1), 14, 1)).toBe(100);
  });
  it('last fragment consumes stock once and cannot be eaten twice', () => {
    const s = freshSave(0); s.digimon = [newDigimon(1, '깜몬')]; s.digimon[0].hunger = 0;
    const r = biteFloorFood(s, [{kind:'meat',x:200,y:300,remaining:2}], 1, 0);
    expect(r.foods).toHaveLength(0);
    expect(r.save.meat).toBe(s.meat-1);
    expect(biteFloorFood(r.save,r.foods,1,0).ok).toBe(false);
  });
  it('배는 종 용량(포만감 100)까지, 가득 차면 먹지 않는다. 알도 먹지 않는다', () => {
    const s = freshSave(0); s.digimon = [{ ...newDigimon(1, '아구몬'), mealCarry: 3 }]; s.digimon[0].hunger=99;
    const f: FloorFood[]=[{kind:'meat',x:200,y:300,remaining:100}];
    const r=biteFloorFood(s,f,1,0);
    expect(r.save.digimon[0].hunger).toBe(100); expect(r.foods[0].remaining).toBe(100 - MEAT_UNIT);
    expect(biteFloorFood(r.save,r.foods,1,0).ok).toBe(false);
    s.digimon[0].isEgg=true; expect(biteFloorFood(s,f,1,0).ok).toBe(false);
  });
});

describe('약·상처약·알약(프로틴): 원작 문장 기준으로 역할을 나눔', () => {
  const sickSave = (stage: string) => {
    const s = freshEggSave(0);
    const d = { ...newDigimon(1, stage), sick: true, injured: true };
    return { ...s, digimon: [d] } as SaveData;
  };
  it('약(주사기)은 병만 고치고, 어느 세대든 항상 듣는다', () => {
    const s = sickSave('깜몬');
    const ok = cure(s, 1, () => 0);
    expect(ok.save.digimon[0].sick).toBe(false);
    expect(ok.save.digimon[0].injured).toBe(true); // 부상은 그대로
    expect(ok.save.medicine).toBe(s.medicine - 1);
    expect(cure(s, 1, () => 0.99).save.digimon[0].sick).toBe(false);
    expect(cure({ ...s, medicine: 0 }, 1).ok).toBe(false);
  });
  it('상처약은 부상만 고친다', () => {
    const s = sickSave('아구몬');
    const r = treat(s, 1, () => 0);
    expect(r.save.digimon[0]).toMatchObject({ injured: false, sick: true });
    expect(r.save.salve).toBe(s.salve - 1);
  });
  it('알약은 바닥에서 네 입에 먹고 다음 배틀을 분노로 시작하게 하며, 배틀 뒤에 사라진다', () => {
    const s = { ...freshEggSave(0), pills: 1, digimon: [{ ...newDigimon(1, '아구몬'), hunger: 100 }] } as SaveData;
    let foods: readonly FloorFood[] = [{ kind: 'pill', x: 0, y: 0 }];
    let cur = s;
    for (let i = 0; i < 4; i++) {
      const r = biteFloorFood(cur, foods, 1, 0);
      expect(r.ok).toBe(true);
      cur = r.save;
      foods = r.foods;
    }
    expect(foods).toEqual([]);
    expect(cur.pills).toBe(0);
    const d = cur.digimon[0];
    expect(d.protein).toBe(1);
    // 원본: 능력치는 그대로, 배틀을 분노(상태 1)로 10초 시작 (0x0205EB74·0x02117BE8)
    expect(entrantOf(d, '일반').stats.atk).toBe(d.stats.atk);
    expect(entrantOf(d, '일반').rageSeconds).toBe(10);
    expect(applyBattleResult(d, true, false, () => 0.99).protein).toBe(0);
  });

  it('프로틴 분노 시간은 1개 10초·2개 20초·3개 이상 30초이고, 배틀을 분노 상태로 시작한다 (원본)', () => {
    expect([0, 1, 2, 3, 5].map((n) => proteinRageSeconds(n))).toEqual([0, 10, 20, 30, 30]);
    const d = { ...newDigimon(1, '아구몬'), protein: 2 };
    const s = createBattle([entrantOf(d)], [entrantOf(newDigimon(2, '팔몬'))]);
    expect(s.units[0].status).toMatchObject({ id: 1, until: 20 });
    expect(s.units[1].status).toBeUndefined();
  });

  it('프로틴 효과 표시: 배틀의 분노와 같은 공격 한 칸, 보너스까지 더한 공격 기준 (웹판 표시)', () => {
    const d = { ...newDigimon(1, '그레이몬', () => 0.5), eggs: 20 };
    expect(proteinBoost(d)).toBeNull();
    expect(proteinBoost({ ...d, protein: 2, isEgg: true })).toBeNull();
    for (const percent of [0, 10]) {
      const e = entrantOf({ ...d, protein: 2 }, undefined, percent);
      expect(proteinBoost({ ...d, protein: 2 }, percent)).toEqual({ attack: curveStep(e.stats.atk, 2), seconds: 20 });
      expect(e.rageSeconds).toBe(20);
    }
    expect(proteinBoost({ ...d, protein: 5 })!.seconds).toBe(30);
  });
  it('프로틴: 사육장을 떠날 때 분노 초를 정하고, 그냥 다녀오면 최대 2개, 날이 바뀌어도 남는다 (원본 arm9 0x205EB74·overlay18 0x2111D30)', () => {
    const base = withMon(freshSave(0), {});
    const s = { ...base, digimon: [{ ...base.digimon[0], protein: 4 }] };
    const out = leaveFarmProtein(s);
    expect(out.digimon[0]).toMatchObject({ protein: 2, proteinRage: 30 });
    // 사육장을 떠나 바로 배틀하면 30초
    expect(entrantOf(out.digimon[0]).rageSeconds).toBe(30);
    // 배틀 없이 다녀와 다시 떠나면 2개 → 20초
    expect(leaveFarmProtein(out).digimon[0]).toMatchObject({ protein: 2, proteinRage: 20 });
    // 배틀이 쓰고 지운다
    const after = applyBattleResult(out.digimon[0], true, false, () => 0);
    expect(after.protein).toBe(0);
    expect(after.proteinRage).toBeUndefined();
    // 하루가 지나도 남는다 (예전 웹판 '하루만 유지'는 없앰)
    const night = { ...s, clock: 23 * 60 };
    expect(endDay(night, seeded(1)).save.digimon[0].protein).toBe(4);
    // 안 먹었으면 그대로
    expect(leaveFarmProtein(base)).toBe(base);
  });

  it('배틀 결과 (원본 0x02111BC8): 피로·포만감은 그대로, 쓰러지면 HP 1, 이기면 종류별 유대, 본선 중간 승리는 HP 30% 회복', () => {
    const d = { ...newDigimon(1, '아구몬'), hunger: 50, bond: 20 };
    const won = (kind: 'prelim' | 'final' | 'title' | 'rival' | 'free') => applyBattleResult(d, true, false, () => 0, false, 100, { kind }).bond;
    expect([won('prelim'), won('final'), won('title'), won('rival'), won('free')]).toEqual([23, 30, 23, 21, 20]);
    expect(applyBattleResult(d, false, false, () => 0, false, 100, { kind: 'final' }).bond).toBe(20); // 지면 유대 없음
    const r = applyBattleResult(d, false, true, () => 0, false, 0);
    expect(r).toMatchObject({ hpNow: 1, hunger: 50 });
    const healed = applyBattleResult(d, true, false, () => 0, false, 100, { kind: 'final', nextRound: true });
    expect(healed.hpNow).toBe(Math.min(d.stats.hp, 100 + Math.trunc(d.stats.hp / 10) * 3));
  });
  it('배틀로는 다치지 않고, 쓰러지면 +10·지면 +10 부상 위험도가 쌓인다 (원본 overlay9_19 0x02111C38·0x02111DE0)', () => {
    const d = { ...newDigimon(1, '아구몬'), protein: 6, injuryRisk: 25 };
    expect(applyBattleResult(d, true, false, () => 0)).toMatchObject({ injured: false, injuryRisk: 25, protein: 0 });
    expect(applyBattleResult(d, false, false, () => 0)).toMatchObject({ injured: false, injuryRisk: 35 });
    expect(applyBattleResult(d, false, true, () => 0)).toMatchObject({ injured: false, injuryRisk: 45 });
    expect(applyBattleResult({ ...d, injuryRisk: 95 }, false, true, () => 0).injuryRisk).toBe(100);
    expect(applyBattleResult({ ...d, injured: true }, true, false, () => 0).injured).toBe(true);
  });
  it('훈련을 마칠 때만 위험도 30 초과면 그 % 확률로 다치고 유대 −5·페널티 +1(7까지), 프로틴 하나는 위험도 +1', () => {
    const train = (risk: number, r: number, extra: Partial<Digimon> = {}) => tickFarm({ ...freshEggSave(0), clock: 10 * 60, digimon: [{ ...newDigimon(1, '아구몬'), hunger: 100, cage: '운동장', trainMinutes: 14, injuryRisk: risk, bond: 50, ...extra }] } as SaveData, () => r).save.digimon[0];
    expect(INJURY).toEqual({ battleKo: 10, battleLoss: 10, protein: 1, rollAbove: 30, bond: -5 });
    // 훈련 부가 효과로 위험도가 먼저 오른 뒤(운동장 +2 안팎) 굴린다: 다침 ⇔ 위험도 > 30 이고 ⌊난수×100⌋ < 위험도
    for (const risk of [20, 28, 29, 40, 70]) for (const r of [0, 0.3, 0.31, 0.5, 0.99]) {
      const t = train(risk, r);
      expect(t.injured).toBe(t.injuryRisk! > 30 && Math.floor(r * 100) < t.injuryRisk!);
    }
    expect(train(28, 0).injured).toBe(false);
    expect(train(40, 0).injured).toBe(true);
    const hurt = train(60, 0.5, { penalties: 7 });
    expect(hurt).toMatchObject({ injured: true, penalties: PENALTY_MAX });
    expect(hurt.bond).toBe(50 + BOND.training + INJURY.bond);
    let p = { save: { ...freshEggSave(0), pills: 1, digimon: [{ ...newDigimon(1, '아구몬'), injuryRisk: 99 }] } as SaveData, foods: [{ kind: 'pill', x: 1, y: 1 }] as readonly FloorFood[] };
    for (let i = 0; i < 4; i++) { const r = biteFloorFood(p.save, p.foods, 1, 0); p = { save: r.save, foods: r.foods }; }
    expect(p.save.digimon[0].injuryRisk).toBe(100);
  });
  it('옛 저장의 알약(치료용)은 약으로 옮긴다', () => {
    const old = { ...freshEggSave(0), pills: 3 } as Partial<SaveData>;
    delete old.medicine;
    delete old.salve;
    const s = upgradeSave(old as SaveData);
    expect(s).toMatchObject({ medicine: 3, salve: 1, pills: 0 });
  });
});

describe('스트레스 (형규가 정한 값)', () => {
  const one = (patch: Partial<Digimon>) => ({ ...freshEggSave(0), clock: 10 * 60, digimon: [{ ...newDigimon(1, '아구몬'), hunger: 100, ...patch }] }) as SaveData;
  it('배고픔은 스트레스를 올리지 않는다 (원본 0x02118058, 2026-12-08 형규 지정으로 웹판 규칙 없앰)', () => {
    for (const hunger of [20, 19, 10]) expect(tickFarm(one({ hunger }), seeded(1)).save.digimon[0].stress ?? 0).toBe(0);
    let s = one({ hunger: 0 });
    for (let i = 0; i < 5; i++) s = tickFarm(s, seeded(1)).save;
    expect(s.digimon[0].stress ?? 0).toBe(0);
  });
  it('병에 걸리면 +40, 상한 먹이는 +50 (그 병과 겹치지 않음)', () => {
    let s = one({ hunger: 0, starvingMinutes: 239 });
    s = tickFarm(s, seeded(1)).save;
    expect(s.digimon[0]).toMatchObject({ sick: true, stress: 40 }); // 병 40 (배고픔 스트레스는 없음)
    const r = feedRotten({ ...one({ rottenEaten: 1 }), rotten: 1 }, 1);
    expect(r.save.digimon[0]).toMatchObject({ sick: true, stress: 50 });
  });
  it('정원 초과면 180분이 넘을 때마다 초과한 수만큼 오른다 (원본 0x211AEC4~0x211AF2C)', () => {
    const mon = (uid: number, crowdMinutes = 180) => ({ ...newDigimon(uid, '아구몬'), personality: '열혈' as const, hunger: 100, stress: 50, cage: '미니 양호실', cageInstance: 'c1', crowdMinutes });
    const base = { ...freshEggSave(0), clock: 10 * 60 + 10 } as SaveData;
    const two = tickFarm({ ...base, digimon: [mon(1), mon(2)] }, seeded(1)).save.digimon;
    const relief = two[0].stress!; // 정원 안: 시설 효과·자연 회복만
    expect(two[0].crowdMinutes).toBe(179);
    const three = tickFarm({ ...base, digimon: [mon(1), mon(2), mon(3)] }, seeded(1)); // 정원 2에 3마리 → 초과 1
    expect(three.save.digimon[0]).toMatchObject({ stress: relief + 1, crowdMinutes: 0 });
    expect(three.events).toContainEqual({ type: 'grumble', uid: 1, name: '아구몬', reason: 'crowded' });
    const four = tickFarm({ ...base, digimon: [1, 2, 3, 4].map((u) => mon(u)) }, seeded(1)).save.digimon; // 초과 2
    expect(four[0].stress).toBe(relief + 2);
    const early = tickFarm({ ...base, digimon: [1, 2, 3].map((u) => mon(u, 10)) }, seeded(1)).save.digimon;
    expect(early[0]).toMatchObject({ stress: relief, crowdMinutes: 11 });
  });
  it('100이고 병이 아니면 병에 걸린다: 유대 −5·페널티 +2(7까지), 고쳐도 스트레스가 그대로면 다시 (원본 0x0211874C)', () => {
    const s = tickFarm(one({ stress: 100, bond: 20 }), seeded(1)).save;
    expect(s.digimon[0]).toMatchObject({ sick: true, stress: 100, penalties: 2, bond: 15 });
    expect(tickFarm(one({ stress: 100, penalties: 6 }), seeded(1)).save.digimon[0].penalties).toBe(PENALTY_MAX);
    // 옛 저장의 '한 번만' 표시가 남아 있어도 다시 걸린다
    expect(tickFarm(one({ stress: 100, stressSick: true }), seeded(1)).save.digimon[0].sick).toBe(true);
    // 약으로 고치면 스트레스도 0(원본 0x02119A68)이라 바로 다시 걸리지 않는다
    const cured = cure({ ...s, medicine: 1 }, 1, () => 0).save;
    expect(tickFarm(cured, seeded(1)).save.digimon[0]).toMatchObject({ sick: false, stress: 0 });
    expect(STRESS.show).toBe(70);
  });
  it('훈련 스트레스는 원본 시설 표대로(연구소·병원·가스실 +10±1), 저절로 줄지 않는다', () => {
    const tick = (patch: Partial<Digimon>) => tickFarm(one({ stress: 10, ...patch }), seeded(1)).save.digimon[0];
    const trained = tick({ cage: '운동장', trainMinutes: 14 });
    expect(trained).toMatchObject({ stress: 10, trainDone: true });
    for (const r of [0, 0.5, 0.99]) expect(trainingSideDelta(2, 10, 0, () => r)).toBeGreaterThanOrEqual(9);
    expect(trainingSideDelta(2, 10, 0, () => 0.99)).toBeLessThanOrEqual(11);
    expect(tick({ cage: '운동장', trainDone: true, trainMinutes: 0 }).stress).toBe(10); // 다시 넣기 전에는 훈련 없음
    expect(tick({ cage: '기본 케이지', trainDone: true }).trainDone).toBe(false);
    expect(tick({ cage: '기본 케이지', stageAge: 59 }).stress).toBe(10);
  });
});


describe('종별 낮잠 주기', () => {
  const cycle = (awakeLeft: number, sleepLeft = 0) => ({ species: '아구몬', awakeLeft, sleepLeft });
  it('원본 범위는 종별로 읽고 옛 저장은 첫 틱에 주기를 만든다', () => {
    expect(originalSpecies('깜몬').awake).toEqual([360, 420]);
    expect(originalSpecies('아구몬').awake).toEqual([960, 1020]);
    expect(originalSpecies('아구몬').sleep).toEqual([60, 120]);
    const s = withMon(freshSave(0), { speciesId: '아구몬' });
    const d = only(tickFarm(s, () => 0.5).save);
    expect(d.restCycle).toEqual(cycle(989));
    expect(only(s).restCycle).toBeUndefined();
  });
  it('잠들면 훈련·섭취·배설을 멈추고 정해진 시간 뒤 깬다 (배설 타이머는 원본처럼 낮잠 중에도 센다)', () => {
    let s = withMon(freshSave(0), { speciesId: '아구몬', restCycle: cycle(1), hunger: 50, cage: '운동장', trainMinutes: 14, poopTimer: 20 });
    s = tickFarm(s, () => 0).save;
    expect(isSleeping(only(s))).toBe(true);
    expect(only(s)).toMatchObject({ hunger: 50, trainMinutes: 14, poopTimer: 21, poop: 0 });
    const saved = only(s).restCycle;
    s = tickOnce(s, () => 0.5).save;
    expect(saved?.sleepLeft).toBe(60); // 이전 저장 객체를 변경하지 않는다
    for (let i = 0; i < 59; i++) s = tickOnce(s, () => 0.5).save;
    expect(isSleeping(only(s))).toBe(false);
    expect(only(s).trainDone).toBe(true); // 깬 뒤 남은 1분 훈련을 마친다
  });
  it('수면 중 한 입 처리와 직접 급여는 먹이·재고를 보존한다', () => {
    const s = withMon(freshSave(0), { speciesId: '아구몬', hunger: 0, restCycle: cycle(0, 10) });
    for (const kind of ['meat', 'pill', 'rotten'] as const) {
      const foods = [{ kind, x: 100, y: 100, remaining: 50 }];
      expect(biteFloorFood(s, foods, 1, 0)).toMatchObject({ ok: false, save: s, foods });
    }
    expect(feedFromTray(s, [], 1, 'meat').ok).toBe(false);
  });
  it('밤에는 낮잠 잔여를 정리하고 부화·진화한 종은 새 주기를 쓴다', () => {
    const s = withMon(freshSave(0), { speciesId: '아구몬', restCycle: cycle(0, 10) });
    expect(only(tickFarm(s, () => 0.5, true).save).restCycle).toBeUndefined();
    const changed = withMon(s, { speciesId: '코로몬' });
    const d = only(tickFarm(changed, () => 0.5).save);
    expect(d.restCycle?.species).toBe('코로몬');
    expect(isSleeping(d)).toBe(false);
    expect(isSleeping({ ...only(s), isEgg: true })).toBe(false);
  });
});


describe('원본 훈련 결과와 실제 변화량', () => {
  const rolls = (...values: number[]) => { let i = 0; return () => values[i++] ?? 0.5; };
  it('시간 배율은 현실 8초에 게임 10분이다', () => {
    expect(4 * MINUTES_PER_SECOND).toBe(10); // 원작 400ms/분 (2026-12-28)
  });
  it('시설은70/20/10 경계에서 서로 다른 결과를 선택한다', () => {
    const train = (roll: number) => {
      const d = newDigimon(1, '아구몬',()=>.5);
      d.stats.hp = 700; d.stats.tp = 40; d.stats.int = 40; d.stats.spd = 40; d.stats.def = 40;
      return { d, changes: applyTraining(d, getCage('운동장'), 0, rolls(roll, 0.5, 0.5)) };
    };
    expect(train(0.69).changes).toEqual(['HP +50', 'TP -3']);
    expect(train(0.70).changes).toEqual(['HP +70', '지능 -5']);
    expect(train(0.90).changes).toEqual(['민첩 +5', '방어 -7']);
  });
  it('내성 시설(신전·사막·얼음·발전소·동굴)도 훈련 케이지다 — 넣으면 훈련하고 원본 결과표대로 내성이 오른다 (2026-12-14 형규 확인)', () => {
    for (const id of ['신전', '사막', '얼음', '발전소', '동굴']) {
      expect(isTrainingCage(getCage(id))).toBe(true);
      const d = { ...newDigimon(1, '아구몬', () => .5), cage: id };
      expect(isTraining(d)).toBe(true);
      expect(trainingPreview(getCage(id), 0).source).toBe('original');
    }
    expect(isTrainingCage(getCage('온천'))).toBe(false);
    expect(isTrainingCage(getCage('동물원'))).toBe(false);
    const d = newDigimon(1, '아구몬', () => .5);
    const before = d.resistance?.천둥 ?? 0;
    const changes = applyTraining(d, getCage('발전소'), 0, rolls(0, 0.5, 0.5));
    expect(changes[0]).toMatch(/^천둥 내성 \+/);
    expect(changes[1]).toMatch(/^열 내성 -/);
    expect(d.resistance?.천둥 ?? 0).toBeGreaterThan(before);
  });
  it('내성 진화 조건: 이번 세대 내성 훈련만 세고(상한에 막힌 훈련도 인정), 진화하면 0으로 돌아간다 (roadmap 67)', () => {
    expect(parseCond('열내성20+배틀6')).toEqual({ resist: { 열: 20 }, battles: 6 });
    expect(parseCond('빛내성30+어둠내성10')).toEqual({ resist: { 빛: 30, 어둠: 10 } });
    expect(() => parseCond('바람내성10')).toThrow();
    const d = newDigimon(1, '아구몬', () => .5);
    const cond = parseCond('천둥내성5');
    expect(meets(d, cond)).toBe(false);
    expect(explain(d, cond)[0]).toMatchObject({ label: '천둥 내성 훈련 5 이상 (이번 세대 0)', met: false });
    const before = { 천둥: d.resistance?.천둥 ?? 0, 열: d.resistance?.열 ?? 0 };
    applyTraining(d, getCage('발전소'), 0, rolls(0, 0.5, 0.5));
    // 상한 전에는 실제로 바뀐 만큼 (깎인 열도 음수로 센다)
    expect(d.resistTrained?.천둥).toBe((d.resistance?.천둥 ?? 0) - before.천둥);
    expect(d.resistTrained?.열).toBe((d.resistance?.열 ?? 0) - before.열);
    // 종 상한에 막힌 훈련도 오른 양 그대로 센다 (2027-01-01). 전투 내성은 상한을 넘지 않는다
    const b = resistBounds('아구몬', '천둥'), top = b.max - baseResist('아구몬').천둥;
    const capped = { ...newDigimon(2, '아구몬', () => .5) };
    capped.resistance = { ...capped.resistance, 천둥: top };
    applyTraining(capped, getCage('발전소'), 0, rolls(0, 0.5, 0.5));
    expect(capped.resistTrained?.천둥).toBe(5);
    expect(capped.resistance?.천둥).toBe(top);
    // 하한에서 막힌 감소는 실제로 깎인 만큼만 뺀다
    const floor = { ...newDigimon(4, '아구몬', () => .5) };
    floor.resistance = { ...floor.resistance, 열: resistBounds('아구몬', '열').min - baseResist('아구몬').열 };
    applyTraining(floor, getCage('발전소'), 0, rolls(0, 0.5, 0.5));
    expect(floor.resistTrained?.열 ?? 0).toBe(0);
    // 조건 충족 → 진화하면 훈련치는 사라진다
    d.resistTrained = { 천둥: 5 };
    expect(meets(d, cond)).toBe(true);
    expect(meets(d, parseCond('천둥내성5+열내성1'))).toBe(false);
    const agu = { ...newDigimon(3, '아구몬', () => .5), battles: 11, resistTrained: { 열: 9 } };
    const r = evaluateEvolutions({ ...freshSave(0), digimon: [agu], titles: rankUp(3) }, () => 0.5);
    const evolved = r.save.digimon[0];
    expect(evolved.speciesId).not.toBe('아구몬');
    expect(evolved.resistTrained).toBeUndefined();
  });
  it('여름은 항목별 가산, HP는 원본대로10 단위 반올림한다', () => {
    expect(trainingDelta(3, 6, 0, () => 0.5)).toBe(5);
    expect(trainingDelta(3, 6, 1, () => 0.5)).toBe(7);
    expect(trainingDelta(16, 50, 0, () => 0)).toBe(30);
    expect(trainingDelta(16, 50, 0, () => 0.99)).toBe(70);
    expect(trainingDelta(17, -2, 1, () => 0.5)).toBe(-2);
  });
  it('종별 곡선 인덱스에서 상하한을 얻고 한계에서는 실제 차이만 보고한다', () => {
    expect(trainingBounds('아구몬', 'atk')).toEqual({ min: 30, max: 53 });
    expect(trainingBounds('피요몬', 'spd').max).toBeGreaterThan(trainingBounds('아르마몬', 'spd').max);
    expect(trainingBounds('아르마몬', 'def').max).toBeGreaterThan(trainingBounds('피요몬', 'def').max);
    const d = newDigimon(1, '아구몬',()=>.5);delete d.potential;d.stats.atk = 52; d.stats.def = 30; // 잠재력 없는 종 범위
    expect(applyTraining(d, getCage('체육관'), 0, rolls(0, 0.5, 0.5))).toEqual(['공격 +1', '방어 +0 (하한)']);
    expect(d.stats.atk).toBe(53);expect(d.stats.def).toBe(30);
    expect(applyTraining(d, getCage('체육관'), 0, rolls(0, 0.5, 0.5))[0]).toBe('공격 +0 (상한)');
  });
  it('기존 저장이 원작 범위 밖이어도 임의로 끌어올리거나 깎지 않는다', () => {
    const d = newDigimon(1, '아구몬',()=>.5);d.stats.atk = 200;d.stats.def = 2;
    expect(applyTraining(d, getCage('체육관'), 0, rolls(0, 0.5, 0.5))).toEqual(['공격 +0 (상한)', '방어 +0 (하한)']);
    expect(d.stats.atk).toBe(200);expect(d.stats.def).toBe(2);
  });
  it('AP·내성의 실제 증감과 한계, 저장 재개를 보존한다', () => {
    // 예전 저장처럼 내성 차이가 없는 개체(= 종 기본값)
    const d = { ...newDigimon(1, '아구몬',()=>.5), resistance: undefined };d.ap['용'] = 98;d.ap['짐승'] = 2;
    expect(applyTraining(d, getCage('화산'), 0, rolls(0, 0.5, 0.5))).toEqual(['용 수치 +5', '짐승 수치 -2']);
    expect(d.ap.용).toBe(103);
    const before = JSON.stringify(d);
    // 내성 하한은 곡선[번호-3](원본)이라 종 기본값 아래로도 내려간다
    expect(applyTraining(d, getCage('화산'), 0, rolls(0.7, 0.5, 0.5))).toEqual(['열 내성 +9', '추위 내성 -11']);
    expect(JSON.parse(JSON.stringify(d)).resistance).toEqual({ 열: 9, 추위: -11 });
    expect(JSON.parse(before).resistance).toBeUndefined();
  });
  it('훈련 AP는 7비트 저장 범위 안에서 포화되며 재접속해도 유지된다', () => {
    const d = newDigimon(1, '아구몬', () => 0.5);
    d.ap.용 = 126;
    d.ap.짐승 = 1;
    const cage = getCage('화산');
    expect(applyTraining(d, cage, 0, rolls(0, 0.5, 0.5))).toEqual(['용 수치 +1', '짐승 수치 -1']);
    expect(applyTraining(d, cage, 0, rolls(0, 0.5, 0.5))).toEqual(['용 수치 +0 (상한)', '짐승 수치 +0 (하한)']);
    const loaded = upgradeSave(JSON.parse(JSON.stringify({ ...freshSave(0), digimon: [d] })));
    expect(loaded.digimon[0].ap).toMatchObject({ 용: 127, 짐승: 0 });
  });
});


describe('원본 능력치 생성·진화·저장 이전', () => {
  it('216종 초기값은 범위 안이며 HP는10단위다', () => {
    for (const id of Object.keys(SPECIES)) for (const roll of [0, 0.5, 0.999999]) {
      const stats = initialStats(id, () => roll);
      for (const key of ['hp','tp','atk','def','int','spd'] as const) {
        const bounds = statBounds(id, key);
        expect(stats[key], `${id} ${key}`).toBeGreaterThanOrEqual(bounds.min);
        expect(stats[key], `${id} ${key}`).toBeLessThanOrEqual(bounds.max);
      }
      expect(stats.hp % 10).toBe(0);
    }
    expect(initialStats('아구몬', () => 0)).toEqual({ hp:600, tp:30, atk:30, def:30, int:30, spd:30 });
    expect(initialStats('아구몬', () => 0.999999)).toEqual({ hp:710, tp:35, atk:35, def:35, int:35, spd:35 });
    expect(typicalStats('아구몬')).toEqual({ hp:640, tp:32, atk:32, def:32, int:32, spd:32 });
  });
  it('새로 포획한 개체도 넓어진 범위의 양끝이 나오며 다시 불러와도 스탯이 유지된다', () => {
    const save = freshEggSave(0, () => 0);
    const low = capture(save, '아구몬', () => 0).save.digimon[1];
    const high = capture(save, '아구몬', () => 0.999999).save;
    expect(low.stats).toMatchObject({ hp: 600, atk: 30 });
    expect(high.digimon[1].stats).toMatchObject({ hp: 710, atk: 35 });
    expect(upgradeSave(JSON.parse(JSON.stringify(high))).digimon[1].stats).toEqual(high.digimon[1].stats);
  });
  it('진화는 새 종의 초기값에 이전 훈련의 일부를 이월하고 새 범위에서 제한한다', () => {
    const d = newDigimon(1, '코로몬', () => 0);
    d.stats = { hp:590, tp:25, atk:29, def:29, int:29, spd:29 };
    const before = JSON.stringify(d);
    const stats = evolvedStats(d, '아구몬', 0, () => 0);
    expect(stats).toEqual({ hp:650, tp:32, atk:32, def:32, int:32, spd:32 });
    expect(JSON.stringify(d)).toBe(before);
    for (const key of ['hp','tp','atk','def','int','spd'] as const) d.stats[key] = 100000;
    const limited = evolvedStats(d, '아구몬', 100, () => 0.999);
    // 잠재력 0(난수 0)인 개체라 종 최대값의 90%에서 멈춘다 (2026-12-29 잠재력 폭 90~110%)
    for (const key of ['hp','tp','atk','def','int','spd'] as const) expect(limited[key]).toBe(digimonBounds(d, '아구몬', key).max);
    expect(limited.hp).toBe(960); // 1070 × 0.9 → 10 단위 내림
  });
  it('재탄생 횟수 보정과 원본99 경계도 보존한다', () => {
    expect([0,1,6,10,19,20,98,99,100,101].map(rebirthPercent)).toEqual([0,5,8,10,20,25,25,99,50,50]);
    const fresh = evolvedStats(null, '아구몬', 0, () => 0);
    const reborn = evolvedStats(null, '아구몬', 1, () => 0);
    expect(reborn.hp).toBe(fresh.hp + 20);
    expect(reborn.atk).toBe(fresh.atk + 1);
  });
  it('옛 저장 수치를 별도로 보존하며 한 번만 변환한다', () => {
    const d = newDigimon(1, '아구몬', () => 0);
    delete d.statVersion;
    d.stats = { hp:25, tp:42, atk:400, def:2, int:38, spd:32 };
    d.ap['용'] = 60;d.trainMinutes = 9;
    const old = JSON.stringify(d);
    const migrated = upgradeStats(d);
    expect(migrated.stats).toEqual({ hp:640, tp:42, atk:53, def:32, int:38, spd:32 });
    expect(migrated.legacyStats).toEqual(d.stats);
    expect(migrated.legacyStats).not.toBe(d.stats);
    expect(migrated).toMatchObject({ statVersion:1, ap:d.ap, trainMinutes:9, uid:d.uid });
    expect(JSON.stringify(d)).toBe(old);
    const s = { ...freshSave(0), digimon:[migrated] };
    const loaded=upgradeSave(JSON.parse(JSON.stringify(s)));
    expect(loaded.digimon[0].stats).toEqual(migrated.stats);
    expect(upgradeSave(JSON.parse(JSON.stringify(loaded)))).toEqual(loaded);
    const egg = upgradeStats({ ...d, isEgg:true });
    expect(Object.values(egg.stats)).toEqual([0,0,0,0,0,0]);
  });
  it('부화·진화는 새 단위 표식을 유지하고 범위 안에서 시작한다', () => {
    const hatch = advance(freshEggSave(0, () => 0.5), ticks(EGG_MINUTES), () => 0.5).save.digimon[0];
    expect(hatch).toMatchObject({ isEgg:false, speciesId:'깜몬', statVersion:1 });
    const start = initialStats('깜몬', () => 0.5);
    expect(hatch.stats).toEqual({ ...start, hp: start.hp + 10 });
    expect(hatch.hpNow).toBe(hatch.stats.hp);
    let s = withMon(freshSave(0), { stageAge:LIFE[1]-1, hunger:100 });
    s = tickOnce(s, () => 0.5).save;
    expect(only(s).speciesId).toBe('코로몬');
    for (const key of ['hp','tp','atk','def','int','spd'] as const) expect(only(s).stats[key]).toBeLessThanOrEqual(statBounds('코로몬', key).max);
  });
  it('이전 저장의 재탄생 알은 부화 시 낮은 현재 HP와 회복 타이머를 새로 설정한다', () => {
    const saved = freshEggSave(0);
    const oldEgg = { ...saved.digimon[0], eggTraining: undefined, eggs: 3, stageAge: EGG_MINUTES - 1, hpNow: 1, hpRegenMinutes: 1 };
    const oldSave = upgradeSave(JSON.parse(JSON.stringify({ ...saved, digimon: [oldEgg] })));
    const result = tickFarm(oldSave, () => 0.5);
    const d = result.save.digimon[0];
    const reborn = evolvedStats(null, d.speciesId, 3, () => 0.5);
    expect(d.stats).toEqual({ ...reborn, hp: Math.min(statBounds(d.speciesId, 'hp').max, reborn.hp + 10) });
    expect(d).toMatchObject({ isEgg: false, hpNow: d.stats.hp, hpRegenMinutes: 0 });
    expect(result.events.some(e => e.type === 'hatched')).toBe(true);
    expect(tickFarm(result.save, () => 0.5).save.digimon[0].dying).toBeFalsy();
  });
  it('육성 성과가 알 6번에 들어가 저장을 거쳐 부화까지 이어진다', () => {
    const rng = () => 0.5;
    const saved = freshEggSave(0, rng);
    expect(initialStats(6, () => 0).hp).toBe(280);
    expect(initialStats(5, () => 0).hp).toBe(200);
    expect(baseResist(6).열).toBe(14);
    const grown = { ...newDigimon(1, '워그레이몬', rng), eggs: 5, hpNow: 0, sick: true, dying: true, dyingMinutes: 1440 };
    grown.stats.hp = statBounds(grown.speciesId, 'hp').max;
    grown.resistance = { 열: resistBounds(grown.speciesId, '열').max - baseResist(grown.speciesId).열 };
    const rebirth = tickOnce({ ...saved, digimon: [grown] }, rng).save;
    const egg = rebirth.digimon[0];
    expect(egg).toMatchObject({ isEgg: true, eggs: 6, stats: { hp: 0 }, eggTraining: { kind: 6 } });
    expect(egg.eggTraining?.stats).toEqual(evolvedStats(grown, 6, 6, rng));
    expect(egg.eggTraining?.resistance).toEqual(evolvedResistance(grown, 6, 6, rng));
    const loaded = upgradeSave(JSON.parse(JSON.stringify(rebirth)));
    expect(loaded.digimon[0].eggTraining).toEqual(egg.eggTraining);
    loaded.digimon[0].eggTaps = EGG_TAPS;
    const d = tickOnce(loaded, rng).save.digimon[0];
    expect(d.stats.hp).toBe(evolvedStats(egg, d.speciesId, 6, rng).hp);
    expect(d.stats.hp).toBeGreaterThan(evolvedStats({ ...egg, eggTraining: undefined }, d.speciesId, 6, rng).hp);
    expect(d.resistance).toEqual(evolvedResistance(egg, d.speciesId, 6, rng));
    expect(d.hpNow).toBe(d.stats.hp);
    expect(d.eggTraining).toBeUndefined();
  });
  it('전투는 같은 HP·TP 단위를 사용하며 임시배율을 더하지 않는다', () => {
    const mine = newDigimon(1, '아구몬', () => 0.5);
    const foe = newDigimon(2, '아구몬', () => 0.5);
    const s = createBattle([entrantOf(mine, '일반')], [entrantOf(foe, '일반')]);
    expect(s.units[0].maxHp).toBe(mine.stats.hp);
    expect(s.units[0].maxTp).toBe(mine.stats.tp);
    expect(s.units[1].maxHp).toBe(s.units[0].maxHp);
    const rng = seeded(81);
    for (let i=0; i<1000 && !s.over; i++) stepBattle(s, rng);
    expect(s.over).toBe(true);
    expect(s.units.every(u => Number.isFinite(u.hp) && u.hp >= 0 && u.hp <= u.maxHp)).toBe(true);
  });
});


describe('배틀 접근 AI 회귀',()=>{
  it('시작 알에서 깜몬→코로몬→아구몬으로 진화한 게으름 개체도 모든 모드에서 먼저 걷는다',()=>{
    let save=freshEggSave(0);save.digimon[0].personality='게으름';
    save=advance(save,ticks(EGG_MINUTES),()=>.5).save;const stages=[only(save)];
    save={...save,digimon:[{...only(save),stageAge:LIFE[1]}]};save=evaluateEvolutions(save,()=>.5).save;stages.push(only(save));
    save={...save,digimon:[{...only(save),battles:5}]};save=evaluateEvolutions(save,()=>.5).save;stages.push(only(save));
    expect(stages.map(d=>d.speciesId)).toEqual(['깜몬','코로몬','아구몬']);
    for(const d of stages)for(const mode of ['일반','지원','특수'] as const){
      expect(d.personality).toBe('게으름');
      const foe={...newDigimon(2,'아구몬',()=>.5),personality:'솔직' as const};
      const state=createBattle([entrantOf(d,mode)],[entrantOf(foe,'일반')]);
      for(let i=0;i<20;i++)stepBattle(state,()=>.99);
      expect(state.units[0].wasHit).toBe(false);expect(state.units[0].x).toBeGreaterThan(95); // 원본 이동 행동은 고른 거리(최대 110×1.875px)까지만 다가간다
      expect(Number.isFinite(state.units[0].y)).toBe(true);
    }
  });
  it('지원은 기술이 없거나TP가 부족하거나 특수 선택에 실패해도 멈춘 상대에게 접근해 기본 공격한다',()=>{
    for(const species of ['깜몬','코로몬','아구몬'])for(const tp of [0,100]){
      const d={...newDigimon(1,species,()=>.5),personality:'게으름' as const};
      const foe={...newDigimon(2,'아구몬',()=>.5),personality:'솔직' as const};foe.stats={...foe.stats,hp:100000};
      const state=createBattle([entrantOf(d,'지원')],[entrantOf(foe,'일반')]);
      state.units[0].x=100;state.units[0].cd=0;state.units[0].tp=tp;
      const hits=[];
      for(let i=0;i<80&&!state.over;i++){
        state.units[1].x=280;state.units[1].cd=100;
        let n=0;hits.push(...stepBattle(state,()=>n++===0?.12:.99).filter(e=>e.type==='hit'&&e.from===0));
      }
      expect(hits.length).toBeGreaterThan(0);expect(state.units[0].wasHit).toBe(false);
      expect(hits.some(e=>e.type==='hit'&&!e.special)).toBe(true);
    }
  });
  it('지원의 체력이 낮은 아군 회복 우선순위는 유지한다',()=>{
    const a={...newDigimon(1,'파닥몬'),personality:'열혈' as const},b={...newDigimon(2,'코로몬'),personality:'솔직' as const};
    const state=createBattle([entrantOf(a,'지원'),entrantOf(b,'일반')],[entrantOf(newDigimon(3,'아구몬'),'일반')]);
    state.t=20;state.units[0].cd=0;state.units[0].tp=30;state.units[1].hp=state.units[1].maxHp*.3; // 지원 작전 TP 예산: 15초 뒤 30%
    expect(stepBattle(state,firstThen(.63))).toEqual(expect.arrayContaining([expect.objectContaining({type:'heal',from:0,to:1})]));
    expect(state.units[0].tp).toBe(25);
  });
  it('같은 종/성격/능력치라면 사육 출신과 사냥 출신의 이동 처리가 동일하다',()=>{
    const born=newDigimon(1,'아구몬',()=>.68),wild=newDigimon(1,'아구몬',()=>.68,true),foe=newDigimon(2,'아구몬',()=>.5);
    expect(born.personality).toBe('게으름');expect(wild.personality).toBe(born.personality);expect(wild.stats).toEqual(born.stats);
    for(const mode of ['일반','지원','특수'] as const){
      const a=createBattle([entrantOf(born,mode)],[entrantOf(foe,'일반')]),b=createBattle([entrantOf(wild,mode)],[entrantOf(foe,'일반')]);
      const ar=seeded(41),br=seeded(41);for(let i=0;i<40;i++){stepBattle(a,ar);stepBattle(b,br);}
      expect(a.units[0].x).toBe(b.units[0].x);expect(a.units[0].y).toBe(b.units[0].y);
    }
  });
});

describe('프리 배틀 (원본 대진·상금)',()=>{
 it('원본 NPC 표: 상대 120명, 상금은 디지몬마다 정해져 있다',()=>{
  expect(FREE_FOES.size).toBe(120);
  expect(FREE_FOES.get(456)).toMatchObject({nick:'카픈',speciesId:'카프리몬',level:1,prize:40});
  expect(FREE_FOES.get(575)).toMatchObject({speciesId:'다이아나몬',level:10,prize:4300});
  expect(FREE_POOLS[0][4]).toEqual([456,457,458,468,469,470]);
 });
 it('하루 대진: 1:1·3:3 각각 레벨 슬롯 0·2·4·6·8을 포함하고, 상금은 상대 상금의 합',()=>{
  const list=freeBattleLineup(1,0,3);
  expect(freeBattleLineup(1,0,3)).toEqual(list); // 같은 날은 같은 대진
  for(const f of [1,3] as const){
   const xs=list.filter(x=>x.format===f);
   expect(xs.length).toBeGreaterThanOrEqual(5);expect(xs.length).toBeLessThanOrEqual(9);
   for(const lv of [1,3,5,7,9])expect(xs.some(x=>x.level===lv)).toBe(true);
   for(const x of xs){expect(x.foes).toHaveLength(f);expect(x.prize).toBe(x.foes.reduce((n,y)=>n+y.prize,0));}
  }
  const ones=list.filter(x=>x.format===1).map(x=>x.foes[0].no);
  expect(new Set(ones).size).toBe(ones.length);
 });
 it('추가 3대3은 세대별 세 팀을 날짜로 고정하고, 낮은 확률로 다음 세대 한 마리만 편성한다',()=>{
  const first=extraFreeBattleLineup(1,0,1);
  const rosterOf=(team: (typeof first)[number])=>team.foes.map(foe=>foe.speciesId);
  expect(extraFreeBattleLineup(1,0,1)).toEqual(first);
  expect(extraFreeBattleLineup(1,0,2).map(rosterOf)).not.toEqual(first.map(rosterOf));
  expect(new Set(first.map(team=>team.label)).size).toBe(15);
  let guests=0, eligible=0;
  for(let year=1;year<=10;year++)for(let season=0;season<4;season++)for(let day=1;day<=8;day++){
   const teams=extraFreeBattleLineup(year,season,day);
   expect(teams.map(team=>team.stage)).toEqual([2,2,2,3,3,3,4,4,4,5,5,5,6,6,6]);
   expect(new Set(teams.flatMap(rosterOf)).size).toBe(45);
   for(const team of teams){
    expect(team.format).toBe(3);
    expect(team.prize).toBe(team.foes.reduce((sum, foe)=>sum+foe.prize,0));
    expect(team.foes.every(foe=>FREE_FOES.has(foe.no)||ADDED_FREE_FOES.some(f=>f.no===foe.no)||[...TEAM_FACE_FOES.values()].some(f=>f.no===foe.no))).toBe(true);
    const stages=team.foes.map(foe=>getSpecies(foe.speciesId).stage);
    expect(stages[0]).toBe(team.stage);
    const nextStage=stages.filter(stage=>stage!==team.stage);
    expect(nextStage.length).toBeLessThanOrEqual(team.stage===6?0:1);
    expect(nextStage.every(stage=>stage===team.stage+1)).toBe(true);
    if(team.stage<6){eligible++;guests+=nextStage.length;}
   }
  }
  expect(Math.abs(guests/eligible-FREE_TEAM_UPSET_CHANCE)).toBeLessThan(.02);
 });
 it('추가 1대1은 날짜별로 세대당 세 상대를 뽑고 윗세대 상대도 한 마리만 내보낸다',()=>{
  const first=extraFreeBattleLineup(1,0,1,1);
  expect(extraFreeBattleLineup(1,0,1,1)).toEqual(first);
  expect(extraFreeBattleLineup(1,0,2,1)).not.toEqual(first);
  expect(extraFreeBattleLineup(1,0,1,3)).toEqual(extraFreeBattleLineup(1,0,1));
  let upsets=0, eligible=0;
  for(let season=0;season<4;season++)for(let day=1;day<=8;day++){
   const matches=extraFreeBattleLineup(1,season,day,1);
   expect(matches.map(match=>match.stage)).toEqual([2,2,2,3,3,3,4,4,4,5,5,5,6,6,6]);
   expect(new Set(matches.map(match=>match.foes[0].speciesId)).size).toBe(15);
   for(const match of matches){
    expect(match.format).toBe(1);
    expect(match.foes).toHaveLength(1);
    const [foe]=match.foes;
    expect(match.prize).toBe(foe.prize);
    expect(match.label).toBe(`Lv${foe.level+1} ${foe.nick}`);
    const stage=getSpecies(foe.speciesId).stage;
    expect([match.stage,Math.min(6,match.stage+1)]).toContain(stage);
    if(match.stage<6){eligible++;if(stage>match.stage)upsets++;}
   }
  }
  expect(Math.abs(upsets/eligible-FREE_TEAM_UPSET_CHANCE)).toBeLessThan(.04);
 });
 it('일일 프리 배틀은 원작 대진을 모두 넣고, 세대마다 2경기가 안 되는 곳만 추가 팀으로 채운다 (형규 지정 2026-12-16)',()=>{
  let orig=0,total=0;
  for(const format of [1,3] as const){
   const first=dailyFreeBattleLineup(1,0,1,format);
   expect(dailyFreeBattleLineup(1,0,1,format)).toEqual(first);
   expect(dailyFreeBattleLineup(1,0,2,format)).not.toEqual(first);
   for(let year=1;year<=3;year++)for(let season=0;season<4;season++)for(let day=1;day<=8;day++){
    const matches=dailyFreeBattleLineup(year,season,day,format);
    expect(new Set(matches.map(match=>format===1?match.foes[0].speciesId:match.label)).size).toBe(matches.length);
    const original=freeBattleLineup(year,season,day).filter(match=>match.format===format);
    const same=(a:any,b:any)=>a.label===b.label&&a.foes.every((foe:any,i:number)=>foe.no===b.foes[i]?.no);
    const isOriginal=(match:any)=>original.some(other=>same(other,match));
    const keyOf=(m:any)=>format===1?m.foes[0].speciesId:m.label;
    // 원작 경기는 (같은 종 1대1 중복만 빼고) 모두 나온다
    const uniq=new Set(original.map(keyOf));
    expect(matches.filter(isOriginal).length).toBe(uniq.size);
    for(const stage of [2,3,4,5,6]){
     const here=matches.filter(match=>match.stage===stage);
     expect(here.length).toBeGreaterThanOrEqual(2);
     // 추가 경기는 그 세대 원작이 2경기 미만일 때 모자란 만큼만
     const origHere=here.filter(isOriginal).length;
     expect(here.length-origHere).toBe(Math.max(0,2-origHere));
    }
    for(const match of matches){
     expect(match.foes).toHaveLength(format);
     expect(match.stage).toBe(getSpecies(match.foes[0].speciesId).stage);
     expect(match.prize).toBe(match.foes.reduce((n,foe)=>n+foe.prize,0));
    }
    orig+=matches.filter(isOriginal).length;total+=matches.length;
   }
  }
  expect(orig/total).toBeGreaterThan(.6);
 });
 it('프리 배틀 상대 능력치는 원본 NPC 표의 곡선 번호대로 (0x02061DA8)',()=>{
  expect(freeFoeStats(FREE_FOES.get(456)!)).toEqual({hp:280,tp:14,atk:14,def:14,int:14,spd:14});
  const top=freeFoeStats(FREE_FOES.get(575)!);
  expect(top.hp).toBe(4320); // 다이아나몬 HP 곡선19
  expect(top.tp).toBe(234);
 });
 it('내성: 종 기본값·훈련값·NPC 값 (원본 내성 곡선, 속성 1~5 = 열·추위·빛·어둠·천둥)',()=>{
  const base=baseResist('듀크몬');
  expect(Object.keys(base)).toEqual(['열','추위','빛','어둠','천둥']);
  expect(base.열).toBeGreaterThan(baseResist('코로몬').열);
  const d={...newDigimon(1,'코로몬'),resistance:{빛:7}};
  expect(digimonResist(d).빛).toBe(baseResist('코로몬').빛+7);
  expect(Object.values(freeFoeResist(FREE_FOES.get(575)!)).every(v=>v>0)).toBe(true);
  const u=createBattle([entrantOf(d,'일반')],freeBattleFoes(freeBattleLineup(1,0,3)[0],seeded(1))).units[0];
  expect(u.resist.빛).toBe(digimonResist(d).빛);
 });
 it('배틀 상대 성격은 원본 규칙: 백신은 쿨·대담이 드물다 (0x02061DA8)',()=>{
  const vaccine=Object.values(SPECIES).find(s=>originalSpecies(s.id)?.attr==='백신')!.id;
  const count=(p:string)=>Array.from({length:181},(_,r)=>foePersonality(vaccine,()=>r/181)).filter(x=>x===p).length;
  expect(count('대담')).toBe(1);
  expect(count('쿨')).toBe(4);
  expect(count('솔직')).toBeGreaterThan(count('겁쟁이'));
 });
 it('웹판이 만든 프리 배틀 팀(추가 팀·추가 디지몬)도 원본 프리 배틀 규칙: 성격 −1 규칙, 작전 난수 % 4 (overlay9_10 0x211366C·0x2113A90)',()=>{
  const count=(p:string)=>Array.from({length:181},(_,r)=>foePersonality('엑스브이몬',()=>r/181)).filter(x=>x===p).length;
  expect(count('대담')).toBe(1); // 백신 규칙
  expect(count('쿨')).toBe(4);
  const extra=extraFreeBattleLineup(1,0,3,3)[0];
  const foes=freeBattleFoes(extra,seeded(4));
  expect(foes.length).toBe(extra.foes.length);
  for(const f of foes)expect(['특수','일반','지원']).toContain(f.mode);
 });
 it('원본 피해 식: (공격×2.5−방어)×위력/100, 지형 ×1.2, 0 이하는 튕겨 냄 (overlay19 0x2118218)',()=>{
  const seq=(...xs:number[])=>{let i=0;return()=>xs[i++%xs.length];};
  const noCrit=()=>0.999; // 크리티컬 없음, 원작 난수 102%100=2 → +0.2%
  expect(originalDamage(100,50,100,seq(0.999,0)).damage).toBe(200); // ⌊250−50⌋×100/100, 가산 0
  expect(originalDamage(100,50,100,seq(0,0))).toEqual({damage:300,critical:true}); // 크리티컬 ×1.5
  expect(originalDamage(100,50,300,noCrit).damage).toBe(600+Math.trunc(600*2/1000));
  expect(originalDamage(10,40,400,()=>0).damage).toBe(0);
  expect(originalDamage(100,50,100,seq(0.999,0),{attackerTerrain:1,targetTerrain:-1}).damage).toBe(288);
  expect(attackPower(59)).toBe(100);expect(attackPower(60)).toBe(300);
  expect(terrainOf('아구몬',2)).toBe(1); // 불 지형 디지몬은 화산에서 유리
  expect(curveStep(14,2)).toBe(4);
 });
 it('지능은 다음 행동까지 기다림, 민첩은 행동 시간 (overlay19 0x2119114·0x211FE2C)',()=>{
  // 웹판 다시 짬(형규 2026-12-03): 원본 곡선을 지능 400까지 늘려 이어 읽음. 10 → 1.5초, 400 이상 → 0.64초
  expect(thinkSeconds(10)).toBeCloseTo(90/60);
  expect(thinkSeconds(400)).toBeCloseTo(0.64);
  expect(thinkSeconds(400,true)).toBeCloseTo(0.64*0.8); // 민첩업 ×0.8
  expect(thinkSeconds(234*400/310)).toBeCloseTo((90-(90-38.4)*20/24)/60); // 원본 곡선 20번 자리
  expect(thinkSeconds(100)).toBeGreaterThan(thinkSeconds(200));
  expect(actionSeconds(59,10)).toBeCloseTo(150/60); // 일반 공격 120+30
  expect(actionSeconds(60,234)).toBeCloseTo((160+30-25)/60); // 필살기, 민첩 곡선 20번
  expect(actionSeconds(1,10)).toBeCloseTo(2); // 지원 기술 120프레임
 });
 it('작전 표: 216 난수 구간과 TP 예산 (overlay19 0x21338E8·0x2133954)',()=>{
  expect(['특수','일반','지원'].map(m=>[0,57,58,94,95,102,103].map(r=>chooseAction(m as '특수',r)))).toEqual([
   ['special','special','basic','basic','support','support','move'],
   ['special','basic','basic','support','support','move','move'],
   ['special','support','support','move','move','move','move']]);
  expect(tpBudget('특수',100,100,0)).toBe(0);expect(tpBudget('특수',100,100,16)).toBe(40);
  expect(tpBudget('지원',100,100,0)).toBe(10);expect(tpBudget('일반',100,30,89)).toBe(30);
  expect(critLevelOf('코로몬')).toBe(0);
 });
 it('성격별 대상 고르기 (overlay19 0x21156EC)',()=>{
  const e=(sp:string,atk:number,def:number)=>({speciesId:sp,stats:{hp:500,tp:10,atk,def,int:10,spd:10},personality:'솔직' as const,mode:'일반' as const});
  const s=createBattle([e('아구몬',10,10)],[e('아구몬',50,10),e('코로몬',10,60),e('파닥몬',20,20)]);
  const [me,a,b,c]=s.units;a.hp=400;b.hp=100;c.hp=300;a.aggro=200;b.aggro=1;c.aggro=50;
  const pick=(p:Digimon['personality'])=>chooseTarget({...me,personality:p},[a,b,c],0,()=>0.5).id;
  expect(pick('열혈')).toBe(a.id);expect(pick('대담')).toBe(b.id);expect(pick('성급한')).toBe(b.id);expect(pick('겁쟁이')).toBe(b.id);
  expect(pick('솔직')).toBe(a.id);expect(pick('쿨')).toBe(b.id);
  expect(pick('제멋대로')).toBe([a,b,c][108%3].id);
 });
 it('상태이상: 확률 표·지속·독 피해·움직이지 못함·분노 (overlay19)',()=>{
  expect(statusChance(4,10,10)).toBe(20); // 같은 곡선 번호면 216분의 20
  expect(statusChance(4,20,10)).toBe(40);expect(statusChance(4,0,10)).toBe(STATUS_MIN_CHANCE);expect(STATUS_MIN_CHANCE).toBe(10); // 원본 0 → 웹판 막기 최대 (형규 지정 2026-12-14)
  expect(statusChance(13,0,10)).toBe(0); // 다운은 원본 그대로
  expect(statusChance(13,14,10)).toBe(24); // 다운은 따로 표
  expect(statusChance(6,10,10)).toBe(0);
  const e=(p:Digimon['personality'])=>({speciesId:'아구몬',stats:{hp:1000,tp:10,atk:10,def:10,int:10,spd:10},personality:p,mode:'일반' as const});
  const s=createBattle([e('솔직')],[e('솔직')]);const [a]=s.units;const ev:BattleEvent[]=[];
  inflictStatus(a,7,s.t,ev);expect(ev).toEqual([{type:'status',id:a.id,status:'독'}]);expect(a.rage).toBe(10);
  for(let i=0;i<31;i++)stepBattle(s,()=>.99);
  expect(a.hp).toBe(970); // 3초에 최대 HP 3%
  for(let i=0;i<80;i++)stepBattle(s,()=>.99);
  expect(a.status).toBeUndefined(); // 10초 뒤 풀림
  const s2=createBattle([e('솔직')],[e('솔직')]);const [b]=s2.units;inflictStatus(b,9,0,[]);const x=b.x;b.cd=0;
  stepBattle(s2,()=>0.3);expect(b.x).toBe(x); // 수면 중에는 움직이지 않는다
  const s3=createBattle([e('열혈')],[e('솔직')]);const [c]=s3.units;c.rage=51;c.cd=5;
  const ev3=stepBattle(s3,()=>.99);expect(ev3).toEqual(expect.arrayContaining([{type:'status',id:c.id,status:'분노'}])); // 열혈 한도 50
 });
 it('혼란은 편을 가리지 않고 가장 가까운 디지몬을, 분노는 일반 공격만 (상태 동작 10·8)',()=>{
  const e=(p:Digimon['personality'])=>({speciesId:'아구몬',stats:{hp:1000,tp:100,atk:10,def:10,int:10,spd:10},personality:p,mode:'특수' as const});
  const s=createBattle([e('솔직'),e('솔직')],[e('솔직')]);const [a,b,foe]=s.units;
  b.x=a.x+10;b.y=a.y;foe.x=a.x+200;a.cd=0;b.cd=9;foe.cd=9;inflictStatus(a,5,s.t,[]);
  const ev=stepBattle(s,()=>.99);expect(ev.find(x=>x.type==='hit'&&x.from===a.id)).toMatchObject({to:b.id});
  const r=createBattle([e('열혈')],[e('솔직')]);const [c,f2]=r.units;c.x=f2.x;c.cd=0;f2.cd=9;r.t=60;inflictStatus(c,1,r.t,[]);
  expect(stepBattle(r,()=>0).find(x=>x.type==='hit'&&x.from===c.id)).toMatchObject({special:false});
  expect(keepDistance('특수',0).dist).toBeCloseTo(50*480/416);expect(keepDistance('지원',100).dist).toBeCloseTo(110*480/416); // 원본 맵 416 → 웹 480
 });
 it('작전은 디지몬마다 저장되고 출전 때 쓰인다',()=>{
  const d={...newDigimon(1,'아구몬'),tactic:'특수' as const};
  expect(entrantOf(d).mode).toBe('특수');
  expect(entrantOf(newDigimon(2,'아구몬')).mode).toBe('일반');
 });
 it('프리 배틀 상대로 실제 배틀이 끝난다',()=>{
  for(const entry of freeBattleLineup(1,1,2).slice(0,2)){
   const foes=freeBattleFoes(entry,seeded(12));
   expect(foes.map(x=>x.speciesId)).toEqual(entry.foes.map(x=>x.speciesId));
   const mine=Array.from({length:entry.format},(_,i)=>entrantOf(newDigimon(i+1,'코로몬',seeded(i)),'일반'));
   expect(runBattle(mine,foes,seeded(33)).over).toBe(true);
  }
 });
 it('인원이 다른 타이틀 매치(3 VS 1, 1 VS 3, 3 VS 2)도 배틀이 끝난다',()=>{
  for(const [a,b] of [[3,1],[1,3],[3,2]]){
   const foes=makeEnemies(3,b,1,seeded(5));
   const mine=Array.from({length:a},(_,i)=>entrantOf(newDigimon(i+1,'아구몬',seeded(i)),'일반'));
   expect(runBattle(mine,foes,seeded(9)).over).toBe(true);
  }
 });
});

it('하루 마감은 21:59까지 진행하고 22:00부터 멈춘다 (원작, 형규 지정 2026-12-28 — 예전 23:00)',()=>{
 const s=freshSave(0);expect(isNight({...s,clock:21*60})).toBe(false);
 expect(isNight({...s,clock:21*60+59})).toBe(false);
 expect(isNight({...s,clock:22*60})).toBe(true);expect(DAY_END_MINUTE).toBe(1320);
});

describe('training effect preview',()=>{
  it('결과 비율은100%이며 원본 표의 계절·난수·HP 반올림 범위를 그대로 포함한다',()=>{
    for(const season of [0,1,2,3])for(const cage of CAGES){
      const preview=trainingPreview(cage,season);
      expect(preview.outcomes.reduce((n,r)=>n+r.weight,0)).toBe(100);
      for(let roll=0;roll<100;roll++){
        const d={...newDigimon(1,'아구몬'),personality:'쿨' as const};
        const changes=applyTraining(d,cage,season,()=>roll/100);
        let left=roll;const row=preview.outcomes.find(r=>{if(left<r.weight)return true;left-=r.weight;return false;})!;
        for(const text of changes){
          const match=text.match(/^(.+) ([+-]\d+)/);if(!match)continue;
          if(match[1]==='배틀 수')continue;
          const predicted=row.changes.find(c=>c.label===match[1]);expect(predicted).toBeDefined();
          // 실제 개체 상/하한이 범위를0방향으로 줄일 수 있다.
          const n=Number(match[2]);expect(n).toBeGreaterThanOrEqual(Math.min(0,predicted!.min));expect(n).toBeLessThanOrEqual(Math.max(0,predicted!.max));
        }
      }
    }
  });
  it('조회는 개체나 표를 변경하지 않으며 원본 표에 없는 시설은 임시 효과로 구별한다',()=>{
    const cage=getCage('체육관'),before=JSON.stringify(cage);
    expect(trainingPreview(cage,1)).toEqual(trainingPreview(cage,1));expect(JSON.stringify(cage)).toBe(before);
    expect(trainingPreview({...cage,no:999},0).source).toBe('temporary');
  });
  it('운동장 부가 효과는 시설 레벨·계절·난수 양끝에서 실제 훈련 결과와 일치한다', () => {
    const cage = getCage('운동장'), level = 2, season = 3;
    const preview = trainingSidePreview(cage.no, season, level);
    expect(preview).toEqual([
      { label: '포만감', unit: '칸', min: -1, max: -1 },
      { label: '현재 HP', min: -410, max: -312 },
      { label: '부상 위험도', min: 3, max: 3 },
    ]);
    expect(trainingSidePreview(getCage('미니 양호실').no, season, level)).toEqual([]);
    expect(trainingSidePreview(getCage('연구소').no, season, level)).toContainEqual({ label: '스트레스', min: 9, max: 9 });
    const base = freshSave(0);
    const d = { ...newDigimon(1, '아구몬', () => 0.5), cage: cage.id, cageInstance: 'field', hpNow: 600 };
    d.stats = { ...d.stats, hp: 1800 };
    const s = { ...base, clock: 30 * 1440 + 480, digimon: [d], cageLevels: { [cage.id]: level } };
    for (const [roll, key] of [[0, 'min'], [0.99, 'max']] as const) {
      const result = completeTraining(s, new Set([1]), () => roll).save.digimon[0];
      expect(result.hpNow).toBe(d.hpNow + preview[1][key]);
      expect(result.injuryRisk).toBe(preview[2][key]);
    }
  });
});

describe('내성 이름 이전',()=>{
  it('예전 기록의 빛·어둠 내성을 한 번만 맞바꾼다',()=>{
    const old={...freshSave(0),digimon:[{...newDigimon(1,'코로몬'),resistVersion:undefined,resistance:{빛:3,열:2}}]} as SaveData;
    const up=upgradeSave(old);
    expect(up.digimon[0].resistance).toEqual({열:2,어둠:3});
    expect(upgradeSave(up).digimon[0].resistance).toEqual({열:2,어둠:3});
    expect(newDigimon(2,'코로몬').resistVersion).toBe(1);
  });
});

describe('legacy title migration follows current rank rules',()=>{
  it('임시 타이틀6개 저장은 승리 기록을 더하지 않고 원본 랭크 업 기준으로 랭크·용량·진화 제한을 계산한다',()=>{
    const before={...freshSave(0),titles:['t1','t2','t3','t4','t5','t6']};
    const copy=JSON.stringify(before),after=upgradeSave(before),rank=tamerRank(after);
    expect(after.titles).toEqual(['m8','m4','m55','m25','m30','m38']);
    // 여섯 개 모두 등급0 타이틀 → 원본 조건(등급0 4개)으로 레드
    expect(rankName(rank)).toBe('레드 테이머');expect(rank).toBe(3);
    expect(capacityOf(after)).toBe(104);expect(cageSpaceOf(after)).toBe(18);expect(maxStageForRank(rank)).toBe(4);
    expect(after.digimon.length).toBe(before.digimon.length);expect(JSON.stringify(before)).toBe(copy);
  });
  it('옛/새 ID 혼합·중복 기록은 한 번만 집계하고 여러 번 불러와도 승리가 추가되지 않는다',()=>{
    const ids=['t1','m8','t2','t2','m4','t9','m52'];
    expect(migrateTitleIds(ids)).toEqual(['m8','m4','m52']);
    const once=upgradeSave({...freshSave(0),titles:ids}),twice=upgradeSave(JSON.parse(JSON.stringify(once)));
    expect(twice.titles).toEqual(once.titles);expect(tamerRank(twice)).toBe(tamerRank(once));
    expect(capacityOf(twice)).toBe(capacityOf(once));expect(ids).toHaveLength(7);
  });
  it('새 저장/이미 변환된 ID는 유지하고 챔피언십 우승도 현재 규칙으로 계산한다',()=>{
    expect(migrateTitleIds([])).toEqual([]);
    expect(migrateTitleIds(['future-title','constructor'])).toEqual(['future-title','constructor']);
    const now=upgradeSave({...freshSave(0),titles:['m8','m4','m55']});expect(now.titles).toEqual(['m8','m4','m55']);expect(tamerRank(now)).toBe(2);
    const champion=upgradeSave({...freshSave(0),titles:['t1'],champion:true});expect(champion.champion).toBe(true);expect(tamerRank(champion)).toBe(9);
  });
});

describe('original hunt terrain',()=>{
  const grid=(width=8,height=8):HuntTerrain=>({width,height,tileSize:8,cells:new Uint8Array(width*height)});
  it('16사냥터를 원본 ATR 검증 보고서와 동일하게 복원하고 지도 번호를 공유한다',()=>{
    expect(Object.keys(HUNT_MAP)).toHaveLength(17); // 사냥터 16곳 + 튜토리얼 사냥터(00)
    expect(HUNT_MAP['튜토리얼']).toBe('00'); expect(FIELDS.some((f)=>f.id==='튜토리얼')).toBe(false);
    for(const field of FIELDS){const g=huntTerrain(field.id)!;expect(g).not.toBeNull();expect(g.cells.length).toBe(128*128);expect(g.tileSize).toBe(8);
      const counts:Record<string,number>={};for(const value of g.cells)counts[value]=(counts[value]??0)+1;
      const audit=(terrainAudit.maps as Record<string,{counts:Record<string,number>;solidCells:number}>)[HUNT_MAP[field.id]];
      expect(counts).toEqual(audit.counts);expect(g.cells.filter(x=>x&1).length).toBe(audit.solidCells);
      expect(huntTerrain(field.id)).toBe(g);
    }
    expect(huntTerrain('없는 사냥터')).toBeNull();
  });
  it('차단 비트와 지형 속성을 구별하고 범위 밖·유효하지 않은 좌표는 막는다',()=>{
    const g=grid();for(const flag of [0,1,2,3,4,5]){g.cells[0]=flag;expect(canStandOnHuntTerrain(g,{x:4,y:4},0)).toBe(!(flag&1));}
    for(const p of [{x:-1,y:4},{x:64,y:4},{x:4,y:64},{x:NaN,y:4}])expect(canStandOnHuntTerrain(g,p)).toBe(false);
    expect(huntTerrainAt(g,{x:Infinity,y:0})).toBe(1);
    expect(huntTerrainLineClear(g,{x:4,y:4},{x:NaN,y:4})).toBe(false);
  });
  it('빠른 이동도8px 벽을 관통하지 않고 옆 축으로 미끄러진 실제 경로를 반환한다',()=>{
    const g=grid();for(let y=0;y<8;y++)g.cells[y*8+3]=1;
    const from={x:12,y:12},to={x:52,y:44};expect(huntTerrainLineClear(g,from,to)).toBe(false);
    const moved=moveOnHuntTerrain(g,from,to);expect(moved.x).toBeLessThanOrEqual(20);expect(moved.y).toBeCloseTo(44);expect(moved.blockedX).toBe(true);
    expect(moved.path.length).toBeGreaterThan(1);for(const p of moved.path)expect(canStandOnHuntTerrain(g,p)).toBe(true);
    expect(moveOnHuntTerrain(g,from,{x:10000,y:12}).x).toBeLessThanOrEqual(20);
  });
  it('대각선으로 맞닿은 벽 틈을 통과하지 않고 비정상 목적지도 차단한다',()=>{
    const g=grid();g.cells[1]=1;g.cells[8]=1;
    const moved=moveOnHuntTerrain(g,{x:4,y:4},{x:12,y:12});expect(moved.x).toBe(4);expect(moved.y).toBe(4);
    expect(moveOnHuntTerrain(g,{x:4,y:4},{x:Infinity,y:4})).toMatchObject({x:4,y:4,blockedX:true});
  });
  it('모든 사냥터의 잘라낸 화면 모서리·중앙에서도 막힌 칸에 생성하지 않는다',()=>{
    const rng=seeded(39);
    for(const id of Object.keys(HUNT_MAP))for(const x of [0,32,64])for(const y of [0,232,464]){
      const g=huntTerrain(id)!,rect={x0:x+80,y0:y+110,x1:x+880,y1:y+490},points=huntSpawnPoints(g,rect);
      expect(points.length).toBeGreaterThan(0);
      for(let i=0;i<10;i++){const p=pickHuntSpawn(points,rng)!;expect(canStandOnHuntTerrain(g,p)).toBe(true);expect(p.x).toBeGreaterThanOrEqual(rect.x0);expect(p.y).toBeLessThanOrEqual(rect.y1);}
    }
    const closed=grid();closed.cells.fill(1);expect(pickHuntSpawn(huntSpawnPoints(closed,{x0:0,y0:0,x1:64,y1:64}),rng)).toBeNull();
  });
  it('실제16지도에서 이동을 반복해도 발 위치와 경로는 통행 가능한 곳에 남는다',()=>{
    const rng=seeded(628);
    for(const id of Object.keys(HUNT_MAP)){
      const g=huntTerrain(id)!,points=huntSpawnPoints(g,{x0:80,y0:110,x1:880,y1:490});let p=pickHuntSpawn(points,rng)!;
      for(let i=0;i<100;i++){const moved=moveOnHuntTerrain(g,p,{x:p.x+(rng()-0.5)*100,y:p.y+(rng()-0.5)*100});expect(canStandOnHuntTerrain(g,moved)).toBe(true);for(const point of moved.path)expect(canStandOnHuntTerrain(g,point)).toBe(true);p=moved;}
    }
  });
});

describe('사용자 지정 성격 효과와 원본 SP 연결',()=>{
  const mon=(uid=1,personality:Digimon['personality']='쿨',species='아구몬'):Digimon=>({...newDigimon(uid,species,()=>.5),personality,hunger:80,restCycle:{species,awakeLeft:10000,sleepLeft:0}});
  const saveOf=(...digimon:Digimon[]):SaveData=>({...freshEggSave(0),clock:480,digimon});
  const duel=(p:Digimon['personality']='쿨',mode:'일반'|'지원'|'특수'='일반')=>createBattle([entrantOf(mon(1,p),mode)],[entrantOf(mon(2,'쿨'),'일반')]);
  it('성격별 접근 각도만 달라지고 기존 이동 속도와 공격 의도는 유지한다',()=>{
    const angles=new Map();
    for(const p of PERSONALITIES){
      const s=duel(p),u=s.units[0];
      Object.assign(u,{intent:{kind:'basic'},moveK:1});
      const {x,y}=u;
      stepBattle(s,()=>.5);
      const dx=u.x-x,dy=Math.abs(u.y-y);
      expect(dx).toBeGreaterThan(0);
      expect(u.intent?.kind).toBe('basic');
      const ratio=p==='대담'?1.1:p==='게으름'?0.85:1;
      const length=Math.hypot(dx,dy)/ratio;
      if(p==='솔직') angles.set('speed',length);
      expect(length).toBeCloseTo(angles.get('speed'));
      angles.set(p,dy/dx);
      angles.set(p+'전진',dx);
    }
    expect(angles.get('게으름전진')).toBeLessThan(angles.get('쿨전진'));
    expect(angles.get('열혈')).toBeLessThan(angles.get('솔직'));
    expect(angles.get('겁쟁이')).toBeGreaterThan(angles.get('솔직'));
  });
  it('벽에 부딪친 뒤 다음 걸음에 다시 벽 쪽으로 꺾지 않는다',()=>{
    const s=duel('솔직'),[u,v]=s.units;
    Object.assign(u,{y:230,intent:{kind:'basic'}});
    Object.assign(v,{y:230,cd:3});
    stepBattle(s,()=>.5);
    expect(u.y).toBeLessThan(230);
    const first=u.y;
    stepBattle(s,()=>.5);
    expect(u.y).toBeLessThan(first);
  });
  it('1대1 개체는 측면으로 접근하고 거리 유지 중에도 선회하며 공격한다',()=>{
    const s=duel('솔직'),rng=seeded(32),u=s.units[0];
    let minY=u.y,maxY=u.y,attacks=0;
    for(let i=0;i<200&&!s.over;i++){
      attacks+=stepBattle(s,rng).filter(e=>e.type==='hit').length;
      minY=Math.min(minY,u.y);maxY=Math.max(maxY,u.y);
    }
    expect(maxY-minY).toBeGreaterThan(30);expect(attacks).toBeGreaterThan(1);
    const waiting=duel();waiting.units[0].x=145;waiting.units[1].x=295;
    waiting.units.forEach(u=>u.cd=2);
    stepBattle(waiting,()=>.5);
    expect(waiting.units[0].y).not.toBe(125);
  });
  it('브라우저의 명중 예약은 접촉 전에는 HP와 생존을 유지하고 접촉 때 한 번만 적용한다',()=>{
    const state=duel();
    const [attacker,target]=state.units;
    attacker.stats.atk=2500;
    attacker.x=target.x-20;
    attacker.intent={kind:'basic'};
    target.hp=1;
    target.cd=100;
    const hit=stepBattle(state,()=>.9,{deferHits:true}).find(event=>event.type==='hit');
    if(!hit)throw Error('공격 예약 누락');
    expect(hit.deferred).toBe(true);
    expect(hit.damage).toBeGreaterThan(0);
    expect(target.hp).toBe(1);
    expect(target.alive).toBe(true);
    expect(target.wasHit).toBeFalsy();
    expect(state.over).toBe(false);
    expect(resolveBattleHit(state,hit)).toEqual([{type:'ko',id:target.id}]);
    expect(target.hp).toBe(0);
    expect(target.wasHit).toBe(true);
    expect(state.over).toBe(true);
    expect(state.winner).toBe(0);
    expect(resolveBattleHit(state,hit)).toBeNull();
  });
  it('1대1과 3대3에서 측면 경로로 경기장 상하를 사용하며 공격까지 이어 간다',()=>{
    for (const size of [1,3]) {
      const party = (start: number) => Array.from({ length: size }, (_, i) => {
        const d = newDigimon(start+i, '아구몬',()=>.5);
        d.stats.hp=2400;
        return entrantOf(d,'일반');
      });
      const s=createBattle(party(1),party(1+size)),rng=seeded(1);
      let minY=250,maxY=0,attacks=0;
      for(let i=0;i<260&&!s.over;i++){
        attacks+=stepBattle(s,rng).filter(e=>e.type==='hit').length;
        for(const u of s.units){
          minY=Math.min(minY,u.y);maxY=Math.max(maxY,u.y);
          expect(u.x).toBeGreaterThanOrEqual(20);expect(u.x).toBeLessThanOrEqual(460);
        }
      }
      expect(minY).toBeGreaterThanOrEqual(20);
      expect(maxY).toBeLessThanOrEqual(230);
      expect(maxY-minY).toBeGreaterThan(190);
      expect(attacks).toBeGreaterThanOrEqual(5); // 지능 판단 난수가 더해져 경로가 바뀜(웹판 2026-12-03)
    }
  });
  it('배틀 KO 부상은 성격과 상관없이 원본대로 위험도 +10 (예전 25%·대담 35%는 형규 결정 2026-12-01로 없앰)',()=>{
    for(const p of ['솔직','쿨','열혈','대담','겁쟁이','게으름','성급한','제멋대로'] as const){
      expect(applyBattleResult(mon(1,p),false,true,()=>0)).toMatchObject({injured:false,injuryRisk:20});
    }
  });
  it('게으름0.85배는 첫 피격 전후 동일하고 대담은1.1배 이동한다',()=>{
    const movement=(p:Digimon['personality'],wasHit=false)=>{const s=duel(p);s.units[0].wasHit=wasHit;
      // 각도가 다르므로 전진량과 실제 이동 거리를 따로 검사한다.
      const {x,y}=s.units[0];stepBattle(s,()=>.99);
      return Math.hypot(s.units[0].x-x,s.units[0].y-y);};
    expect(movement('게으름')/movement('쿨')).toBeCloseTo(.85);
    expect(movement('게으름',true)).toBeCloseTo(movement('게으름'));
    expect(movement('대담')/movement('쿨')).toBeCloseTo(1.1);
  });
  it('대담 공격 대기0.9배를 추가하면서 제멋대로의 기존 피해1.1배/대기0.9배를 유지한다',()=>{
    const attack=(p:Digimon['personality'])=>{const s=duel(p);s.units[0].x=380;s.units[0].cd=0;const hit=stepBattle(s,firstThen(.6)).find(e=>e.type==='hit'&&e.from===0);return {cd:s.units[0].cd,hit};};
    expect(attack('대담').cd/attack('쿨').cd).toBeCloseTo(.9);
    const selfish=attack('제멋대로'),base=attack('쿨');
    expect(selfish.cd/base.cd).toBeCloseTo(.9);
    expect(selfish.hit?.type).toBe('hit');expect(base.hit?.type).toBe('hit');
    if(selfish.hit?.type==='hit'&&base.hit?.type==='hit'){expect(selfish.hit.damage).toBeGreaterThan(base.hit.damage);expect(Math.abs(selfish.hit.damage-base.hit.damage*1.1)).toBeLessThanOrEqual(1);}
  });
  it('겁쟁이는 세 모드 모두 먼 수적 열세에서는 후퇴하고 가까워지면 공격한다',()=>{
    for(const mode of ['일반','지원','특수'] as const){
      const s=createBattle([entrantOf(mon(1,'겁쟁이'),mode)],[entrantOf(mon(2),'일반'),entrantOf(mon(3),'일반')]);
      s.units[0].x=100;s.units[0].y=100;s.units[1].x=220;s.units[1].y=100;s.units[2].x=400;
      stepBattle(s,()=>.99);expect(s.units[0].x).toBeLessThan(100);
      s.units[0].cd=0;s.units[1].x=s.units[0].x+30;s.units[1].y=s.units[0].y;
      expect(stepBattle(s,firstThen(mode==='지원'?.25:.6))).toEqual(expect.arrayContaining([expect.objectContaining({type:'hit',from:0,to:1})]));
    }
  });
  it('원거리는 바로 발사하고 행동 대기 중에는 근접한 상대와 간격을 벌린다',()=>{
    const s=duel(), [u,v]=s.units, skill=battleSkills('아구몬')[0];
    Object.assign(u,{x:180,y:120,tp:100,cd:0,intent:{kind:'special',skill}});
    Object.assign(v,{x:220,y:120,cd:5});
    stepBattle(s,()=>.99);
    expect(u.tp).toBe(100-skill.tpCost);
    expect(u.x).toBe(180);
    Object.assign(v,{x:220,y:120});
    u.keep={dist:40,tol:20};
    stepBattle(s,()=>.99);
    expect(u.x).toBeLessThan(180);
    expect(u.y).toBe(120);
    u.act=0; u.cd=1;
    stepBattle(s,()=>.99);
    expect(u.rangedRecovery).toBe(false);
  });
  it('벽에 막힌 후퇴는 경기장 안에서 옆으로 빠진다',()=>{
    const s=duel('성급한'), [u,v]=s.units;
    Object.assign(u,{x:20,y:120,cd:2,retreat:2});
    Object.assign(v,{x:80,y:120,cd:2});
    stepBattle(s,()=>.99);
    expect(u.x).toBe(20);expect(u.y).not.toBe(120);
  });
  it('성급한은 공격 직후 대기 중 실제로 뒤로 빠진다',()=>{
    const s=duel('성급한');s.units[0].x=380;s.units[0].cd=0;
    stepBattle(s,firstThen(.6));const x=s.units[0].x;stepBattle(s,()=>.99);expect(s.units[0].x).toBeLessThan(x);
  });
  it('솔직 훈련은 양수만1.15배 반올림하고 실제 안내 범위도 일치한다',()=>{
    expect(personalityTraining(10,'솔직')).toBe(12);expect(personalityTraining(-10,'솔직')).toBe(-10);expect(personalityTraining(0,'솔직')).toBe(0);
    const cage={...getCage('체육관'),no:999,gain:10,up:['atk' as const],down:['def' as const],apUp:['용' as const],apDown:['물' as const]};
    const a=mon(1,'솔직'),b=mon();a.stats.atk=b.stats.atk=trainingBounds(a.speciesId,'atk').min;a.ap.물=b.ap.물=20;
    const before=a.stats.atk,def=a.stats.def;
    const result=applyTraining(a,cage,0,()=>.5);applyTraining(b,cage,0,()=>.5);
    expect(a.stats.atk-before).toBe(12);expect(b.stats.atk-before).toBe(10);expect(a.stats.def-def).toBe(-1);expect(a.ap.물).toBe(19);
    expect(a.ap.용).toBe(35);expect(b.ap.용).toBe(30);expect(result).toContain('공격 +12');
    expect(trainingPreview(cage,0,'솔직').outcomes[0].changes.find(c=>c.label==='공격')).toMatchObject({min:12,max:12});
  });
  it('솔직은 마지막 희귀 후보 기술을3배 가중 선택하며 TP 부족 기술은 선택하지 않는다',()=>{
    const chosen=Array.from({length:400},(_,i)=>pickBattleSkill('아구몬',()=>(i+.5)/400,100,'솔직')!);
    expect(chosen.filter(s=>s.slot===1)).toHaveLength(300);
    for(let i=0;i<100;i++)expect(pickBattleSkill('아구몬',()=>i/100,5,'솔직')).toBeNull();
  });
  it('배고픔은 원본대로 먹은 뒤 4시간은 그대로, 그 뒤 2시간마다 배 한 칸(포만감 100/용량). 낮잠 중에도 세고 밤에는 세지 않는다',()=>{
    const unit=100/getSpecies('아구몬').size;
    let s=saveOf(mon(1,'쿨'));
    for(let i=0;i<240;i++)s=tickOnce(s,()=>.5).save;
    expect(s.digimon[0].hunger).toBe(80);expect(s.digimon[0].hungerGrace).toBe(240);
    for(let i=0;i<119;i++)s=tickOnce(s,()=>.5).save;
    expect(s.digimon[0].hunger).toBe(80);
    s=tickOnce(s,()=>.5).save;
    expect(s.digimon[0].hunger).toBeCloseTo(80-unit,5);expect(s.digimon[0].hungerStep).toBe(0);
    const a=mon(1,'쿨');a.restCycle!.sleepLeft=10;a.hungerGrace=240;a.hungerStep=119;
    const napped=tickOnce(saveOf(a),()=>.5).save.digimon[0];
    expect(isSleeping(napped)).toBe(true);
    expect(napped).toMatchObject({hungerStep:0});expect(napped.hunger).toBeCloseTo(80-unit,5);
    const night={...saveOf({...a,restCycle:{species:'아구몬',awakeLeft:10000,sleepLeft:0}}),clock:24*60+2*60};
    expect(isNight(night)).toBe(true);
    // 밤은 하루 마감(endDay)이 잠든 채로 진행한다 → 배고픔 카운터도 멈춘다
    expect(endDay(night,()=>.5).save.digimon[0]).toMatchObject({hunger:80,hungerStep:119});
  });
  it('성급한 달리기는 깨어 있고 실제 훈련 중일 때만 판정한다',()=>{
    const d={...mon(1,'성급한'),cage:'체육관'};expect(isTraining(d)).toBe(true);
    // 배고픔은 훈련을 막지 않는다(원본은 부상 위험도 +3)
    expect(isTraining({...d,hunger:0})).toBe(true);
    for(const patch of [{trainDone:true},{sick:true},{injured:true},{isEgg:true},{cage:'기본 케이지'},{restCycle:{species:d.speciesId,awakeLeft:0,sleepLeft:10}}])expect(isTraining({...d,...patch})).toBe(false);
  });
  it('자는 디지몬을 두드리면 성격별 확률로 깬다 (원본 수면 상태 0x211B714: 난수(0~102) % 100 < 성격 값)',()=>{
    expect(WAKE_CHANCE).toEqual({솔직:40,제멋대로:10,성급한:80,게으름:10,열혈:40,쿨:40,대담:80,겁쟁이:80});
    const d=mon(1,'게으름');d.restCycle!.sleepLeft=100;const s=saveOf(d),before=JSON.stringify(s);
    // 게으름 10: 난수 20(0.2×103)이면 못 깨움, 5면 깸
    const fail=pet(s,1,()=>.2);expect(fail.awakened).toBe(false);expect(fail.save).toBe(s);expect(fail.soothed).not.toBe(true);expect(JSON.stringify(s)).toBe(before);
    const success=pet(s,1,()=>.05);expect(success.awakened).toBe(true);expect(isSleeping(success.save.digimon[0])).toBe(false);
    // 깨운 손길은 쓰다듬기로 치지 않는다(원본 두드림 0x7E와 쓰다듬기 0x7F는 다른 메시지)
    expect(success.soothed).not.toBe(true);
    // 쿨 40: 난수 51이면 못 깨움, 101(→1)이면 깸
    expect(pet(saveOf({...d,personality:'쿨'}),1,()=>.5).awakened).toBe(false);
    expect(pet(saveOf({...d,personality:'쿨'}),1,()=>.99).awakened).toBe(true);
    // 대담 80
    expect(pet(saveOf({...d,personality:'대담'}),1,()=>.7).awakened).toBe(true);
    expect(pet({...s,clock:1439},1,()=>0).awakened).toBe(false);
  });
  it('종 최소 수면보다 일찍 깨면 부상 위험도 +1·스트레스 +3 (원본 수면 나감 0x211B8FC)',()=>{
    expect(WAKE_EARLY).toEqual({stress:3,injuryRisk:1});
    const min=originalSpecies(mon(1,'대담').speciesId)!.sleep[0];
    const early=mon(1,'대담');early.restCycle={species:early.speciesId,awakeLeft:0,sleepLeft:min+5,sleepTotal:min+10};early.stress=10;early.injuryRisk=0;
    const r=pet(saveOf(early),1,()=>0).save.digimon[0];
    expect(r).toMatchObject({stress:13,injuryRisk:1});
    // 졸음을 계획 수면 ÷10×8로 시작한다(원본 +0xC) → 다음 낮잠까지 남은 각성이 그만큼 짧다
    const awake=originalSpecies(early.speciesId)!.awake[0];
    expect(r.restCycle!.awakeLeft).toBe(Math.max(0,awake-Math.floor((min+10)/10)*8));
    const late=mon(1,'대담');late.restCycle={species:late.speciesId,awakeLeft:0,sleepLeft:1,sleepTotal:min+10};late.stress=10;late.injuryRisk=0;
    expect(pet(saveOf(late),1,()=>0).save.digimon[0]).toMatchObject({stress:10,injuryRisk:0});
  });
  it('먹으면 한 입마다 깨어 있는 시간이 1 늘어 낮잠이 앞당겨진다 (원본 졸음 +0xC, overlay18 0x211BC44·0x21254BC)',()=>{
    const d={...mon(1,'솔직'),hunger:10};d.restCycle={species:d.speciesId,awakeLeft:50,sleepLeft:0};
    const s={...saveOf(d),meat:3};
    const meat=biteFloorFood(s,[{kind:'meat',x:0,y:0}],1,0);
    expect(meat.ok).toBe(true);expect(meat.save.digimon[0].restCycle!.awakeLeft).toBe(49);
    const pill=biteFloorFood({...s,pills:1},[{kind:'pill',x:0,y:0}],1,0);
    expect(pill.save.digimon[0].restCycle!.awakeLeft).toBe(46); // 알약 한 입 = 원본 4입
  });
  it('동거 스트레스는 실제 같은 시설의 타인에게 분 단위 가산하며 출처 수와 무관하게 하루10 제한',()=>{
    const a={...mon(1,'제멋대로'),cageInstance:'a'},b={...mon(2),cageInstance:'a'},c={...mon(3,'제멋대로'),cageInstance:'b'};
    const s=saveOf(a,b,c),before=JSON.stringify(s),r=tickFarm(s,()=>.5).save;
    expect(r.digimon[1].socialStress!.added).toBeCloseTo(10/1440);expect(r.digimon[0].socialStress!.added).toBe(0);expect(r.digimon[2].socialStress!.added).toBe(0);
    const capped=tickFarm(saveOf(a,{...b,socialStress:{day:0,added:9.999}}),()=>.5).save.digimon[1];expect(capped.socialStress!.added).toBe(10);
    const moved=tickFarm({...r,digimon:r.digimon.map(d=>d.uid===1?{...d,cageInstance:'b'}:d)},()=>.5).save;expect(moved.digimon[1].socialStress!.added).toBe(r.digimon[1].socialStress!.added);
    const restored=JSON.parse(JSON.stringify(r)) as SaveData;expect(tickFarm(restored,()=>.5).save.digimon[1].socialStress!.added).toBeCloseTo(20/1440);
    expect(JSON.stringify(s)).toBe(before);
  });
  it('같은 종류의 분리 시설/미배치/알은 동거로 치지 않고 다음 날짜에 가산 한도가 초기화된다',()=>{
    const a={...mon(1,'제멋대로'),cageInstance:'a'},b={...mon(2),cageInstance:'b'};
    for(const source of [{...a,cageInstance:'b',isEgg:true},{...a,cageInstance:null},a])expect(tickFarm(saveOf(source,b),()=>.5).save.digimon[1].socialStress!.added).toBe(0);
    b.cageInstance='a';b.socialStress={day:0,added:10};const r=tickFarm({...saveOf(a,b),clock:1439},()=>.5).save;expect(r.digimon[1].socialStress).toMatchObject({day:1});expect(r.digimon[1].socialStress!.added).toBeCloseTo(10/1440);
  });
  it('216종×8성격 SP 선택은 원본 조건 두 개/기본 쌍과 같고 TP/이름도 원본을 보존한다',()=>{
    for(const [species,row] of Object.entries(supportTable.species))for(const personality of ['솔직','쿨','열혈','대담','겁쟁이','게으름','성급한','제멋대로'] as const){
      const i=row.personalities.indexOf(personality),ids=[...new Set(row.pairs[i<0?2:i])].filter(Boolean);
      expect(supportSkills(species,personality)).toEqual(ids.map(id=>supportTable.skills.find(sk=>sk.id===id)));
    }
    expect(supportSkills('아구몬','열혈').map(s=>s.name)).toEqual(['도발']);expect(supportSkills('아구몬','대담').map(s=>s.id)).toEqual([12]);
    expect(supportSkills('아구몬','게으름')).toEqual([]);expect(supportSkills('파닥몬','열혈').map(s=>s.id)).toEqual([2]);expect(supportSkills('파닥몬','쿨').map(s=>s.id)).toEqual([28]);
  });
  it('SP가 없는 개체/TP 부족은 무료 회복 대신 기본 공격으로 진행한다',()=>{
    for(const [species,p] of [['아구몬','게으름'],['파닥몬','열혈']] as const){
      const s=createBattle([entrantOf(mon(1,p,species),'지원')],[entrantOf(mon(2),'일반')]);s.units[0].x=380;s.units[0].cd=0;s.units[0].tp=0;s.units[0].hp=1;
      expect(stepBattle(s,firstThen(.25))).toEqual(expect.arrayContaining([expect.objectContaining({type:'hit',from:0,special:false})]));
    }
  });
  it('도발은 적의 타겟을 시전자에게 바꾸고 방어 SP는 지속 중 재사용/TP 낭비를 막는다',()=>{
    // 웹판(형규 결정): 도발은 강화 중이 아니어도 쓴다 (원본은 강화 중일 때만)
    const s=createBattle([entrantOf(mon(1,'열혈'),'지원'),entrantOf(mon(2),'일반')],[entrantOf(mon(3),'일반')]);s.t=20;s.units[0].cd=0;
    const events=stepBattle(s,firstThen(.63));expect(events).toEqual(expect.arrayContaining([expect.objectContaining({type:'support',skill:expect.objectContaining({id:1})})]));expect(s.units[2].taunt?.from).toBe(0);
    const b=duel('대담','지원');b.t=50;b.units[0].cd=0;const tp=b.units[0].tp;stepBattle(b,firstThen(.63));expect(b.units[0].tp).toBe(tp-10);expect(buffMultiplier(b.units[0],'def',b.t)).toBe(1.15);
    b.units[0].cd=0;const out:Parameters<typeof useSupport>[2]=[];expect(useSupport(b,b.units[0],out)).toBe(false);expect(b.units[0].tp).toBe(tp-10);expect(buffMultiplier(b.units[0],'def',b.t+buffSeconds(b.units[0].stats.int)+1)).toBe(1);
  });
  it('원본 자력 기상은 동료가 남아 있을 때 두 확률 판정과310프레임을 거친다',()=>{
    const s=createBattle([entrantOf(mon(1)),entrantOf(mon(2))],[entrantOf(mon(3))]);
    const u=s.units[0];u.alive=false;u.hp=0;const events:BattleEvent[]=[];
    expect(reviveSupport(s,u,events,()=>49.5/103)).toBe(true);
    s.t=310/60-.001;tickRevival(s,u,events,()=>0);expect(u.alive).toBe(false);
    s.t=310/60;tickRevival(s,u,events,()=>39.5/103);
    expect(u.alive).toBe(true);expect(u.hp).toBe(Math.max(1,Math.trunc(u.maxHp*.05)));
    expect(events).toEqual([{type:'revive',id:u.id,amount:u.hp}]);expect(u.koBy).toBeUndefined();
    u.alive=false;u.hp=0;expect(reviveSupport(s,u,events,()=>0)).toBe(false);
  });
});

it('원본 단일/전체 치료 SP의 실제 대상 수·상한·TP 차감과 기본 회복 대체를 검사한다',()=>{
  for(const [species,p,id,all] of [['파닥몬','열혈',2,false],['엔젤몬','열혈',5,true],['엔젤우몬','열혈',6,true],['릴리몬','쿨',4,false],['발키리몬','열혈',7,true]] as const){
    const caster={...newDigimon(1,species,()=>.5),personality:p},ally=newDigimon(2,'아구몬',()=>.5);
    const s=createBattle([entrantOf(caster,'지원'),entrantOf(ally,'일반')],[entrantOf(newDigimon(3,'아구몬',()=>.5),'일반')]);
    s.units[0].tp=100;s.units[0].cd=0;s.units[0].hp=s.units[0].maxHp*.5;s.units[1].hp=s.units[1].maxHp*.3;
    const events:Parameters<typeof useSupport>[2]=[];expect(useSupport(s,s.units[0],events)).toBe(true);
    expect(events.filter(e=>e.type==='heal')).toHaveLength(all?2:1);expect(events).toEqual(expect.arrayContaining([expect.objectContaining({type:'heal',to:1,support:expect.objectContaining({id})})]));
    expect(s.units[0].tp).toBe(100-supportTable.skills.find(sk=>sk.id===id)!.tpCost);expect(s.units.every(u=>u.hp<=u.maxHp)).toBe(true);
  }
});
it('치료량은 원본 고정값, 강화는 한 칸뿐이라 새 강화가 이전 것을 덮는다 (overlay19 0x2118D54·0x2117FB0)',()=>{
  const caster={...newDigimon(1,'파닥몬',()=>.5),personality:'열혈' as const};
  const s=createBattle([entrantOf(caster,'지원')],[entrantOf(newDigimon(3,'아구몬',()=>.5),'일반')]);
  s.units[0].maxHp=5000;s.units[0].hp=1000;s.units[0].tp=100;s.units[0].cd=0;
  const ev:Parameters<typeof useSupport>[2]=[];useSupport(s,s.units[0],ev);
  expect(ev.find(e=>e.type==='heal')).toMatchObject({amount:300});
});
it('지원 기술 분류와 시도 조건 (overlay19 0x2117748·0x211932C)',()=>{
  expect([1,2,5,8,9,10,11,26,27,28,30].map(supportCategory)).toEqual([6,1,2,3,4,5,6,5,6,7,8]);
  const caster={...newDigimon(1,'파닥몬',()=>.5),personality:'열혈' as const};
  const s=createBattle([entrantOf(caster,'지원')],[entrantOf(newDigimon(3,'아구몬',()=>.5),'일반')]);
  s.units[0].tp=100;s.units[0].cd=0;s.units[0].hp=Math.ceil(s.units[0].maxHp*.45); // 45%: 단일 치료 조건(40% 미만) 아님
  expect(useSupport(s,s.units[0],[])).toBe(false);
  s.units[0].hp=Math.floor(s.units[0].maxHp*.35);expect(useSupport(s,s.units[0],[])).toBe(true);
  // 단일 강화는 자기가 비어 있으면 자기 먼저 (형규 결정)
  const [species,row]=Object.entries(supportTable.species).find(([,r])=>r.pairs[0].some(id=>supportCategory(id)===5)&&!r.pairs[0].some(id=>supportCategory(id)===6))!;
  const g={...newDigimon(4,species,()=>.5),personality:row.personalities[0] as Digimon['personality']};
  const t2=createBattle([entrantOf(newDigimon(5,'아구몬',()=>.5),'일반'),entrantOf(g,'지원')],[entrantOf(newDigimon(6,'아구몬',()=>.5),'일반')]);
  const caster2=t2.units[1];caster2.tp=100;caster2.cd=0;const ev2:Parameters<typeof useSupport>[2]=[];
  expect(useSupport(t2,caster2,ev2,101,()=>0)).toBe(true);
  expect(ev2).toEqual([expect.objectContaining({type:'support',targets:[caster2.id]})]);
});
describe('지능 판단 추가 (형규 지정 2026-12-19)', () => {
  // 지원 기술 id를 가진 (종, 성격) 찾기
  const owner = (ids: number[]) => {
    for (const sp of Object.keys(supportTable.species)) for (const p of PERSONALITIES)
      try { if (supportSkills(sp, p).some((k) => ids.includes(k.id))) return { sp, p }; } catch { /* 웹판에 없는 종 */ }
    throw new Error('없음');
  };
  const unitOf = (sp: string, p: Digimon['personality'], n = 3) => {
    const d = { ...newDigimon(1, sp, () => 0.5), personality: p };
    const mates = Array.from({ length: n - 1 }, (_, i) => entrantOf(newDigimon(2 + i, '아구몬', () => 0.5), '일반'));
    return createBattle([entrantOf(d, '지원'), ...mates], Array.from({ length: n }, (_, i) => entrantOf(newDigimon(9 + i, '아구몬', () => 0.5), '일반')));
  };
  it('부활 몫: 부활 기술이 있고 기회가 남고 같은 편이 있을 때만 그 TP를 남긴다', () => {
    const { sp, p } = owner([28, 29]);
    const cost = supportSkills(sp, p).find((k) => [28, 29].includes(k.id))!.tpCost;
    const team = unitOf(sp, p);
    expect(revivalReserve(team, team.units[0])).toBe(cost);
    team.units[0].revivalTries = 0;
    expect(revivalReserve(team, team.units[0])).toBe(0);
    const duel = unitOf(sp, p, 1);
    expect(revivalReserve(duel, duel.units[0])).toBe(0); // 혼자면 부활할 수 없다
  });
  it('남겨 둔 TP는 강화에 쓰지 않고, 강화 타이밍이 아니면 강화하지 않는다', () => {
    const { sp, p } = owner([10, 11, 12, 13, 14, 15]);
    const b = unitOf(sp, p);
    const u = b.units[0]; u.cd = 0; u.tp = 100;
    const buff = supportSkills(sp, p).find((k) => k.id >= 10 && k.id <= 27)!;
    expect(useSupport(b, u, [], 101, () => 0, [5, 6], { reserve: 100 - buff.tpCost })).toBe(false);
    expect(useSupport(b, u, [], 101, () => 0, [5, 6], { skipBuff: true })).toBe(false);
    expect(useSupport(b, u, [], 101, () => 0, [5, 6], {})).toBe(true);
  });
  it('위험할 때 자기 방어 강화: 다른 강화가 3초 넘게 남았으면 덮어쓰지 않는다', () => {
    const { sp, p } = owner([12, 13]);
    const b = unitOf(sp, p);
    const u = b.units[0]; u.tp = 100;
    u.buffs = { atk: b.t + 10 }; u.cd = 0;
    expect(useSupport(b, u, [], 101, () => 0, [5, 6], { key: 'def', self: true, expiring: 3 })).toBe(false);
    u.buffs = { atk: b.t + 2 }; u.cd = 0;
    expect(useSupport(b, u, [], 101, () => 0, [5, 6], { key: 'def', self: true, expiring: 3 })).toBe(true);
    expect(Object.keys(u.buffs!)).toEqual(['def']);
  });
  it('막판 몰아치기: 지금 TP로 쓰러뜨릴 수 있는 가장 싼 기술, TP가 모자라면 없음', () => {
    const b = unitOf('그레이몬', '솔직', 1);
    const [u, f] = b.units;
    const skills = battleSkills('그레이몬');
    f.hp = 1;
    const cheap = Math.min(...skills.map((k) => k.tpCost));
    expect(cheapestKill(b, u, f, 999)!.tpCost).toBe(cheap);
    expect(cheapestKill(b, u, f, cheap - 1)).toBeUndefined();
    f.hp = 99999;
    expect(cheapestKill(b, u, f, 999)).toBeUndefined();
  });
  it('막판 몰아치기: 판단이 걸리면 작전 표가 이동이어도 쓰러뜨릴 기술을 쓴다', () => {
    const b = unitOf('그레이몬', '솔직', 1);
    const [u, f] = b.units;
    u.stats.int = 400; u.tp = 999; f.hp = 1; u.cd = 0; f.cd = 99; u.act = 0;
    u.x = 100; f.x = 400; // 일반 공격으로 끝낼 거리가 아니다
    expect(chooseAction(u.mode, 102, 1.2)).not.toBe('special'); // 작전 표 난수 102 → 필살기가 아님
    const seq = [102.5 / 103, 0]; // 작전 표 난수, 판단 난수(걸림)
    stepBattle(b, () => seq.shift() ?? 0.5);
    expect(u.intent?.kind === 'special' || u.tp < 999).toBe(true);
  });
  it('상태이상 기술 점수: 걸릴 확률(0~1)을 덤으로, 상태이상이 없는 기술은 0', () => {
    const b = unitOf('그레이몬', '솔직', 1);
    const [u, f] = b.units;
    for (const k of battleSkills('그레이몬')) {
      const odds = statusOdds(b, u, f, k);
      expect(odds).toBeGreaterThanOrEqual(0); expect(odds).toBeLessThanOrEqual(1);
    }
    expect(statusOdds(b, u, f, { ...battleSkills('그레이몬')[0], record: basicRecordOf('그레이몬') ?? 0 })).toBe(0);
  });
});
it('단일/전체 강화와5종 내성 SP가 실제 소유 쌍으로 발동하고15초 뒤 해제된다',()=>{
  const seen=new Set<number>();
  for(const [species,row] of Object.entries(supportTable.species))for(let index=0;index<2;index++){
    const id=row.pairs[index][0];if(id<10||id>27||seen.has(id))continue;seen.add(id);
    const d={...newDigimon(1,species,()=>.5),personality:row.personalities[index] as Digimon['personality']};
    const s=createBattle([entrantOf(d,'지원'),entrantOf(newDigimon(2,'아구몬',()=>.5),'일반')],[entrantOf(newDigimon(3,'아구몬',()=>.5),'일반')]);
    s.units[0].tp=100;s.units[0].cd=0;s.units[0].buffs={[id<=11?'def':'atk']:99};const events:Parameters<typeof useSupport>[2]=[];
    // 전원 강화는 편 모두, 단일 강화는 강화가 없는 편 하나(시전자가 비어 있으면 시전자, 여기서는 이미 강화 중이라 1번)에게
    expect(useSupport(s,s.units[0],events)).toBe(true);expect(events).toEqual([expect.objectContaining({type:'support',targets:id%2?[0,1]:[1],skill:expect.objectContaining({id})})]);
    const who=s.units[id%2?0:1];
    expect(Object.keys(who.buffs!)).toHaveLength(1); // 강화 칸 하나: 이전 강화가 사라진다
    const key=Object.keys(who.buffs!)[0] as Parameters<typeof buffMultiplier>[1];expect(buffMultiplier(who,key,0)).toBe(1.15);const secs=buffSeconds(s.units[0].stats.int);expect(secs).toBeGreaterThanOrEqual(15);expect(buffMultiplier(who,key,secs-0.01)).toBe(1.15);expect(buffMultiplier(who,key,secs)).toBe(1); // 15초 × 쓴 쪽 지능 배율(최대 1.8)
  }
  expect([...seen].sort((a,b)=>a-b)).toEqual(Array.from({length:18},(_,i)=>i+10));
  expect(battleElement(battleSkills('아구몬')[0].record)).toBe('열');expect(battleElement(battleSkills('위자몬')[0].record)).toBe('천둥');
});
it('실제 전투의 내성 SP는 대응 속성 필살기만 줄이고 버프를 저장 능력치에 쓰지 않는다',()=>{
  const a={...newDigimon(1,'아구몬',()=>.5),personality:'쿨' as const},b=newDigimon(2,'아구몬',()=>.5),before=JSON.stringify(a.stats);
  const attack=(resist:boolean)=>{const s=createBattle([entrantOf(a,'특수')],[entrantOf(b,'일반')]);s.t=60;s.units[0].x=380;s.units[0].cd=0;if(resist)s.units[1].buffs={열:s.t+15};const e=stepBattle(s,()=>0).find(e=>e.type==='hit'&&e.from===0);return e?.type==='hit'?e.damage:0;};
  expect(attack(true)).toBeLessThan(attack(false));expect(JSON.stringify(a.stats)).toBe(before);
});

it('기존 솔직1.2배·쿨1.6배 특수 빈도를 새 훈련/희귀 후보 효과와 함께 유지한다',()=>{
  const special=(personality:Digimon['personality'],roll:number)=>{
    const d={...newDigimon(1,'아구몬',()=>.5),personality};d.stats.int=60;
    const s=createBattle([entrantOf(d,'일반')],[entrantOf({...d,uid:2},'일반')]);s.t=60;s.units[0].x=380;s.units[0].cd=0;
    const event=stepBattle(s,firstThen(roll,.01)).find(e=>(e.type==='hit'||e.type==='shot')&&e.from===0);return event?.type==='shot'||(event?.type==='hit'&&event.special);
  };
  // 둘째 난수 .01은 싼 기술(헤비 플레임)을 고른다: 원본은 고른 뒤 TP를 검사하고 다시 고르지 않는다(0x02119270)
  // 일반 작전의 필살기 구간은 원작 난수 103 중 31. 솔직 1.2배(37.2), 쿨 1.6배(49.6). 난수 34·43
  expect(special('게으름',.335)).toBe(false);expect(special('솔직',.335)).toBe(true);
  expect(special('솔직',.42)).toBe(false);expect(special('쿨',.42)).toBe(true);
});
it('열혈은 기존 피해1.2배를 유지한다 (포만감 1.3배는 2026-12-01 원본 배고픔 규칙으로 바뀜)',()=>{
  const damage=(personality:Digimon['personality'])=>{
    const d={...newDigimon(1,'아구몬',()=>.5),personality},foe={...d,uid:2,personality:'쿨' as const};
    const s=createBattle([entrantOf(d,'일반')],[entrantOf(foe,'일반')]);s.units[0].x=380;s.units[0].cd=0;
    const event=stepBattle(s,firstThen(.6)).find(e=>e.type==='hit'&&e.from===0);return event?.type==='hit'?event.damage:0;
  };
  expect(damage('열혈')).toBeGreaterThan(damage('쿨'));expect(Math.abs(damage('열혈')-damage('쿨')*1.2)).toBeLessThanOrEqual(1);
});

describe('배고픔 타이머 (원본 overlay9_18 0x02118058)', () => {
  const at = (season: number, day: number) => (season * 8 + day - 1) * 24 * 60 + 10 * 60;
  const d0 = (personality: Digimon['personality'], species = '아구몬'): Digimon => ({ ...newDigimon(1, species, () => .5), personality, hunger: 100 });
  const run = (d: Digimon, clock: number, minutes: number) => { for (let i = 0; i < minutes; i++) hungerTick(d, clock + i); return d; };
  it('먹은 뒤 240분 유예, 그 뒤 120분마다 배 −1, 배 0에서 멈춤', () => {
    expect(HUNGER_TIMER).toEqual({ graceMinutes: 240, stepMinutes: 120, autumnHotBlood: 10 });
    const size = getSpecies('깜몬').size, d = d0('쿨', '깜몬');
    run(d, at(0, 1), 240 + 120 * 3);
    expect(d.hunger).toBeCloseTo(100 - 300 / size, 5);
    run(d, at(0, 1), 120 * 100);
    expect(d.hunger).toBe(0);
    expect(d.hungerStep).toBe(0);
  });
  it('고기 하나(배 4칸)는 어느 세대든 4시간 + 8시간 = 12시간 가는 양이다', () => {
    for (const id of ['깜몬', '아구몬', '그레이몬', '워그레이몬']) {
      const size = getSpecies(id).size, d = { ...d0('쿨', id), hunger: 400 / size };
      run(d, at(0, 1), 12 * 60 - 1);
      expect(d.hunger).toBeGreaterThan(0);
      run(d, at(0, 1), 1);
      expect(d.hunger).toBeCloseTo(0, 5);
    }
  });
  it('가을 1·3·5·7일의 열혈은 10배 빨리 센다 (그 밖의 계절·날·성격은 보통)', () => {
    const unit = 100 / getSpecies('아구몬').size;
    const fast = run(d0('열혈'), at(2, 1), 24 + 12);
    expect(fast.hunger).toBeCloseTo(100 - unit, 5);
    expect(run(d0('열혈'), at(2, 2), 36).hunger).toBe(100);
    expect(run(d0('열혈'), at(1, 1), 36).hunger).toBe(100);
    expect(run(d0('쿨'), at(2, 1), 36).hunger).toBe(100);
    expect(run(d0('열혈'), at(2, 7), 36).hunger).toBeCloseTo(100 - unit, 5);
  });
  it('먹을 때마다(바닥 고기 한 입·바로 주기·상한 고기·알약) 두 카운터가 0으로 돌아간다', () => {
    const hungry = { ...d0('쿨'), hunger: 50, hungerGrace: 240, hungerStep: 100 };
    expect(ateMeal(hungry)).toMatchObject({ hungerGrace: 0, hungerStep: 0, hunger: 50 });
    const s = { ...freshEggSave(0), meat: 2, rotten: 1, pills: 1, digimon: [hungry] } as SaveData;
    expect(feed(s, 1).save.digimon[0]).toMatchObject({ hungerGrace: 0, hungerStep: 0 });
    expect(biteFloorFood(s, [{ kind: 'meat', x: 1, y: 1 }], 1, 0).save.digimon[0]).toMatchObject({ hungerGrace: 0, hungerStep: 0 });
    expect(feedRotten(s, 1).save.digimon[0]).toMatchObject({ hungerGrace: 0, hungerStep: 0 });
    let p = { save: s, foods: [{ kind: 'pill', x: 1, y: 1 }] as readonly FloorFood[] };
    for (let i = 0; i < 4; i++) { const r = biteFloorFood(p.save, p.foods, 1, 0); p = { save: r.save, foods: r.foods }; }
    expect(p.save.digimon[0]).toMatchObject({ hungerGrace: 0, hungerStep: 0, protein: 1 });
  });
});

describe('타이틀 메달 획득 화면의 랭크 칸 (원본 result_sub_titleget.nxr)', () => {
  const g0 = TITLES.filter((t) => (t.grade ?? 0) === 0), g1 = TITLES.filter((t) => t.grade === 1);
  it('그린 테이머는 등급 0 타이틀 2칸, 첫 메달은 빈 칸 0번을 채우고 두 번째 메달로 블루가 된다', () => {
    expect(medalSlots([], g0[0].id)).toEqual({ rankBefore: 1, rankAfter: 1, grade: 0, need: 2, filled: 0, owned: [], counts: true });
    expect(medalSlots([g0[0].id], g0[1].id)).toEqual({ rankBefore: 1, rankAfter: 2, grade: 0, need: 2, filled: 1, owned: [g0[0].id], counts: true });
  });
  it('이미 채운 칸은 그 칸을 채운 타이틀 메달(딴 순서)이고, 이번 메달과 겹치지 않는다', () => {
    const s = medalSlots([g1[0].id, g0[3].id, g0[1].id], g0[2].id);
    expect(s.owned).toEqual([g0[3].id, g0[1].id]);
    expect(s.owned).not.toContain(g0[2].id);
  });
  it('다음 랭크와 등급이 다른 타이틀이나 이미 딴 타이틀은 칸을 채우지 않는다', () => {
    expect(medalSlots([], g1[0].id)).toMatchObject({ need: 2, filled: 0, counts: false, rankAfter: 1 });
    expect(medalSlots([g0[0].id], g0[0].id)).toMatchObject({ filled: 1, counts: false });
  });
  it('칸 수는 원본 장면의 메달 자리 7개를 넘지 않고, 랭크 8부터는 칸이 없다', () => {
    expect(Math.max(...RANK_UP.map(([, n]) => n))).toBeLessThanOrEqual(7);
    expect(medalSlots([], g0[0].id, true)).toMatchObject({ need: 0, counts: false });
  });
});

describe('타이틀 홀더 (원본 팀 표 0x020EC0B4)', () => {
  it('61개 타이틀 모두 홀더 팀이 있고 상대 인원과 맞는다', () => {
    for (const m of TITLES) {
      const h = titleHolder(m.id);
      expect(h, m.name).not.toBeNull();
      expect(h!.members.length, m.name).toBe(m.foes ?? m.format);
    }
  });
  it('첫 타이틀 「최고의 용사」 홀더는 금속 벽돌의 미니아구(토이아구몬, 대담)', () => {
    const h = titleHolder('m0')!;
    expect(h.name).toBe('금속 벽돌');
    expect(h.members.map((f) => [f.nick, f.speciesId, f.personality])).toEqual([['미니아구', '토이아구몬', '대담']]);
    const [e] = titleHolderFoes('m0', seeded(1))!;
    expect(e.personality).toBe('대담');
    expect(e.stats).toEqual(freeFoeStats(h.members[0]));
    // 작전은 NPC 표 +0x42 그대로 (원본 0x2113FE0): 미니아구 1 = 일반, 「무적 불꽃」 그린 F·레드 F 0 = 특수
    expect(e.mode).toBe('일반');
    expect(titleHolderFoes('m1', () => 0.99)!.map((f) => f.mode)).toEqual(['특수', '특수']);
  });
  it('작전 번호 3(성격에 맡김)은 성격 표 0x0213386C로, 프리 배틀 상대는 난수 % 4 (원본)', () => {
    expect(['솔직', '제멋대로', '성급한', '게으름', '열혈', '쿨', '대담', '겁쟁이'].map((p) => originalTactic(3, p as Personality)))
      .toEqual(['일반', '특수', '특수', '지원', '일반', '지원', '특수', '일반']);
    expect([0, 1, 2].map((n) => originalTactic(n, '쿨'))).toEqual(['특수', '일반', '지원']);
    expect([0, 0.3, 0.6, 0.9].map((r) => randomFoeTactic('쿨', () => r))).toEqual(['특수', '일반', '지원', '지원']);
  });
  it('타이틀 id 번호가 홀더 팀 번호다: 100 대 1 전쟁(m51)은 마하 아키라 3마리', () => {
    const m = TITLES.find((t) => t.id === 'm51')!;
    expect(m.name).toBe('100 대 1 전쟁');
    expect(titleHolder('m51')!.name).toBe('마하 아키라');
    expect(titleHolder('m12')!.name).toBe('D인피니트');
  });
  it('챔피언십처럼 홀더가 없는 경기는 null', () => {
    expect(titleHolder('prelim')).toBeNull();
    expect(titleHolderFoes('final', seeded(1))).toBeNull();
  });
});

describe('타이틀 참가비·시대 한정·소지금 상한 (원본)', () => {
  const save0 = () => freshEggSave(0);
  it('참가비는 타이틀 표 +36 값: 최고의 용사 150, 100 대 1 전쟁 1,300', () => {
    expect(TITLES.find((t) => t.id === 'm0')!.fee).toBe(150);
    expect(TITLES.find((t) => t.id === 'm51')!.fee).toBe(1300);
  });
  it('소지금이 모자라면 낼 수 없고, 있으면 그만큼 줄어든다', () => {
    const m = TITLES.find((t) => t.id === 'm51')!;
    expect(payEntryFee({ ...save0(), bits: 1299 }, m).ok).toBe(false);
    const paid = payEntryFee({ ...save0(), bits: 2000 }, m);
    expect(paid.ok).toBe(true);
    expect(paid.save.bits).toBe(700);
  });
  it('최초의 생존자는 초기 디지몬(시대 1·3)만, 펜듀럼 디스토션은 펜듀럼(2·3)만', () => {
    const early = TITLES.find((t) => t.name === '최초의 생존자')!;
    const pendulum = TITLES.find((t) => t.name === '펜듀럼 디스토션')!;
    expect([early.limitEra, pendulum.limitEra]).toEqual([1, 2]);
    const mk = (speciesId: string) => newDigimon(1, speciesId);
    expect(entryProblems(early, [mk('에어드라몬')])).toEqual([]);
    expect(entryProblems(early, [mk('아구몬')])).toEqual([]);
    expect(entryProblems(early, [mk('토이아구몬')])).toContain('초기 디지몬 한정');
    expect(entryProblems(pendulum, [mk('토이아구몬'), mk('아구몬'), mk('토이아구몬')])).toEqual([]);
    expect(entryProblems(pendulum, [mk('에어드라몬'), mk('아구몬'), mk('아구몬')])).toContain('펜듀럼 디지몬 한정');
  });
  it('상금은 소지금 999,999,999에서 멈춘다 (형규 지정, 원본 9,999,999)', () => {
    expect(MONEY_MAX).toBe(999_999_999);
    const m = TITLES.find((t) => t.id === 'm0')!;
    expect(applyMatch({ ...save0(), bits: MONEY_MAX - 10 }, m, true).bits).toBe(MONEY_MAX);
  });
});

describe('사냥 플러그인 (원본 아이템 표·랭크 표 +20)', () => {
  const base = () => ({ ...freshEggSave(0), bits: 999999, plugins: ['an_stage', 'gen_a', 'ck_shot', 'memory'] });
  it('30종, 원본 가격·해금, 칸 수는 그린 2 · 레드 3 · 브론즈부터 4', () => {
    expect(PLUGINS).toHaveLength(30);
    expect(pluginPrice(pluginOf('an_o')!)).toBe(88000);
    expect(pluginPrice(pluginOf('gen_a')!)).toBe(2000);
    expect(PLUGIN_SLOTS.slice(1)).toEqual([2, 2, 3, 3, 4, 4, 4, 4, 4, 4]);
    expect(pluginSlots(base())).toBe(2);
    expect(pluginSlots({ ...base(), titles: rankUp(3) })).toBe(3);
    // 처음 상점에는 해금 조건이 없는 제네 애널라이저·제너레이터α만
    expect(shopPlugins(freshEggSave(0)).map((p) => p.id)).toEqual(['an_stage', 'gen_a']);
  });
  it('칸이 차면 더 넣지 못하고, 가진 것만 장비된다', () => {
    let s = togglePlugin(base(), 'an_stage');
    s = togglePlugin(s, 'gen_a');
    s = togglePlugin(s, 'ck_shot');
    expect(equippedPlugins(s).map((p) => p.id)).toEqual(['an_stage', 'gen_a']);
    s = togglePlugin(s, 'an_stage');
    expect(equippedPlugins(s).map((p) => p.id)).toEqual(['gen_a']);
    expect(equippedPlugins(togglePlugin(s, 'an_o')).map((p) => p.id)).toEqual(['gen_a']);
  });
  it('효과: 애널라이저는 종류+항목, 레이더는 맞는 디지몬만, 체커·메모리 체커', () => {
    const v = pluginView({ ...base(), titles: rankUp(5), pluginLoadout: ['an_stage', 'gen_a', 'ck_shot', 'memory'] });
    expect(v.species).toBe(true);
    expect([...v.analyze]).toEqual(['stage']);
    expect(v.onRadar({ stage: 2, attr: '없음', family: '없음' })).toBe(true);
    expect(v.onRadar({ stage: 3, attr: '백신', family: '용' })).toBe(false);
    expect([...v.check]).toEqual(['shot']);
    expect(v.memory).toBe(true);
    const none = pluginView(freshEggSave(0));
    expect([none.species, none.memory, none.onRadar({ stage: 1, attr: '', family: '' })]).toEqual([false, false, false]);
  });
  it('상점에서 사면 빈 칸에 바로 장비된다', () => {
    const s0 = { ...freshEggSave(0), bits: 5000 };
    const item = shopItems(s0).find((i) => i.id === 'plugin:gen_a')!;
    const r = buy(s0, item);
    expect(r.save.plugins).toEqual(['gen_a']);
    expect(equippedPlugins(r.save).map((p) => p.id)).toEqual(['gen_a']);
    expect(r.save.bits).toBe(3000);
    expect(shopItems(r.save).some((i) => i.id === 'plugin:gen_a')).toBe(false);
  });
});

describe('랭크 업 사장 메일과 먹이 선물 (원본 이벤트 0x75~0x78)', () => {
  it('레드·브론즈·골드·챔프로 오를 때만 예약, 건너뛴 랭크도 모두', () => {
    expect(rankUpMails(1, 2)).toEqual([]);
    expect(rankUpMails(2, 3)).toEqual([0x75]);
    expect(rankUpMails(4, 7)).toEqual([0x76, 0x77]);
    expect(RANK_UP_MAIL[9].foods).toEqual(['big', 'cake', 'big', 'cake', 'big']);
  });
  it('메일을 읽으면 고기 재고가 늘고(큰 고기 2개분, 케이크 1개분) 예약이 지워진다', () => {
    const s0 = queueMails({ ...freshEggSave(0), meat: 0 }, [0x78]);
    expect(s0.pendingMails).toEqual([0x78]);
    const r = openMail(s0, 0x78);
    expect(r.event?.foods).toHaveLength(5);
    expect(r.save.meat).toBe(8);
    expect(r.save.pendingMails).toEqual([]);
    expect(openMail(r.save, 0x78).event).toBeUndefined();
    expect(queueMails(s0, [0x75, 0x76, 0x77, 0x75]).pendingMails).toHaveLength(4);
  });
  it('큰 고기는 바닥에서 재고 2개를 예약하고 양도 두 배, 다 먹으면 2개 차감', () => {
    const d = { ...newDigimon(1, '아구몬'), hunger: 0 };
    let save = { ...freshEggSave(0), meat: 2, digimon: [d] };
    let foods: readonly FloorFood[] = [{ kind: 'meat', gift: 'big', x: 100, y: 200 }];
    expect(availableFood(save, foods, 'meat')).toBe(0);
    let bites = 0;
    while (foods.length && bites < 100) {
      save = { ...save, digimon: save.digimon.map((x) => ({ ...x, hunger: 0 })) };
      const r = biteFloorFood(save, foods, d.uid, 0);
      save = r.save; foods = r.foods; bites++;
    }
    expect(save.meat).toBe(0);
    const normal = (() => { let s = { ...freshEggSave(0), meat: 1, digimon: [d] }, f: readonly FloorFood[] = [{ kind: 'meat', x: 1, y: 1 }], n = 0; while (f.length) { s = { ...s, digimon: s.digimon.map((x) => ({ ...x, hunger: 0 })) }; const r = biteFloorFood(s, f, d.uid, 0); s = r.save; f = r.foods; n++; } return n; })();
    expect(bites).toBe(normal * 2);
    // 저장 복원도 큰 고기 표시와 양을 지킨다
    expect(restoreFloorFood({ ...freshEggSave(0), meat: 2 }, [{ kind: 'meat', gift: 'big', x: 100, y: 200, remaining: 150 }])).toEqual([{ gift: 'big', remaining: 150, kind: 'meat', x: 100, y: 200 }]);
    expect(restoreFloorFood({ ...freshEggSave(0), meat: 1 }, [{ kind: 'meat', gift: 'big', x: 100, y: 200 }])).toEqual([]);
  });
});

describe('NPC 매입 제안 (원본 0x2129064)', () => {
  const withMon = (speciesId: string) => ({ ...freshEggSave(0), bits: 100, digimon: [{ ...newDigimon(7, speciesId), isEgg: false }] });
  it('10·15·20시에만 굴리고, 답하지 않은 제안이 있으면 굴리지 않는다', () => {
    const s = withMon('아구몬');
    expect(rollNpcOffer(s, 9, () => 0)).toBeNull();
    expect(rollNpcOffer(s, 10, () => 0.99)!.offer).toBeUndefined();
    expect(rollNpcOffer(s, 15, () => 0.99)).not.toBeNull();
    expect(rollNpcOffer({ ...s, npcOffer: { id: 0x5e, uid: 7, price: 1, from: '철수' } }, 20, () => 0)).toBeNull();
  });
  it('주사위 5 미만이고 고른 세대의 디지몬이 있으면 기본 가격의 80~110%로 제안', () => {
    const s = withMon('아구몬'); // 원본 세대 3, 기본 가격 6,480
    const seq = [0.01, 3 / 7 + 0.001, 0.99, 0];
    const r = rollNpcOffer(s, 10, () => seq.shift()!)!;
    expect(r.offer).toEqual({ id: 0x5e, uid: 7, price: 7128, from: '철수' });
    expect(offerText(r.offer!, '아구몬')).toContain('7,128bit');
    const sold = answerNpcOffer(r.save, true);
    expect(sold.digimon).toHaveLength(0);
    expect(sold.bits).toBe(7228);
    expect(sold.npcOffer).toBeUndefined();
    const kept = answerNpcOffer(r.save, false);
    expect(kept.digimon).toHaveLength(1);
    expect(kept.npcOffer).toBeUndefined();
  });
  it('고른 세대의 디지몬이 없으면 제안 없음', () => {
    const seq = [0.01, 6 / 7 + 0.001];
    expect(rollNpcOffer(withMon('아구몬'), 10, () => seq.shift()!)!.offer).toBeUndefined();
  });
  it('주사위 5~9: 굶주리고 페널티 3 이상인 디지몬을 기본 가격에 (0x64 디지몬 콜렉터)', () => {
    const s = withMon('아구몬');
    expect(rollNpcOffer(s, 10, () => 0.07)!.offer).toBeUndefined(); // 배가 차 있다
    const poor = { ...s, digimon: [{ ...s.digimon[0], hunger: 0, penalties: 3 }] };
    expect(rollNpcOffer(poor, 10, () => 0.07)!.offer).toEqual({ id: 0x64, uid: 7, price: 6480, from: '디지몬 콜렉터' });
    expect(rollNpcOffer(poor, 10, () => 0.1)!.offer).toBeUndefined();
    // 원본 +0x24 = 배틀 수: 한 번이라도 배틀한 디지몬은 사지 않는다
    expect(rollNpcOffer({ ...poor, digimon: [{ ...poor.digimon[0], battles: 1 }] }, 10, () => 0.07)!.offer).toBeUndefined();
  });
  it('프리 배틀 활약 매입: 상대 첫 디지몬을 쓰러뜨린 첫째·둘째 디지몬이 89%로 후보, 다음 판정 50%로 ×3 제안', () => {
    const five = { ...withMon('아구몬'), digimon: [7, 8, 9, 10, 11].map((uid) => ({ ...newDigimon(uid, '아구몬'), isEgg: false })) };
    const units = [{ id: 0, team: 0 as const, uid: 7 }, { id: 1, team: 0 as const, uid: 8 }, { id: 2, team: 1 as const, koBy: 1 }];
    expect(pickOfferCandidate(five, units, () => 0.11).offerCandidate).toBe(8);
    expect(pickOfferCandidate(five, units, () => 0.1).offerCandidate).toBeUndefined(); // rand%100 ≤ 10
    expect(pickOfferCandidate({ ...five, digimon: five.digimon.slice(0, 4) }, units, () => 0.5).offerCandidate).toBeUndefined();
    expect(pickOfferCandidate(five, [...units.slice(0, 2), { id: 2, team: 1 as const }], () => 0.5).offerCandidate).toBeUndefined();
    const cand = { ...five, offerCandidate: 8 };
    expect(rollBattleOffer(cand, () => 0.2)).toEqual(five); // 50% 실패해도 후보는 지운다
    const seq = [0.9, 0.99, 0];
    const r = rollBattleOffer(cand, () => seq.shift()!);
    // 6,480 × 3 = 19,440, 한 칸 1,944 → 19,440 − 3,888 + 1,944 × 4 = 23,328
    expect(r.npcOffer).toEqual({ id: 0x65, uid: 8, price: 23328, from: '철수' });
    expect(r.offerCandidate).toBeUndefined();
  });
});

describe('라이벌 배틀 신청 (원본 0x2129450)', () => {
  const ready = () => ({ ...freshEggSave(0), digimon: [{ ...newDigimon(3, '아구몬'), isEgg: false }] }); // 그린 랭크 한도 = 성장기(3)
  it('13~18시(원본), 5%, 랭크 진화 한도 세대 이상 디지몬이 있을 때 0x7B + 10×라이벌 + 랭크 번호 메일', () => {
    const seq = (...v: number[]) => () => v.shift()!;
    expect(RIVAL_HOURS).toEqual([13, 14, 15, 16, 17, 18]);
    expect(rollRivalChallenge(ready(), 12, seq(0, 0)).pendingMails).toBeUndefined();
    expect(rollRivalChallenge(ready(), 19, seq(0, 0)).pendingMails).toBeUndefined();
    expect(rollRivalChallenge(ready(), 13, seq(0, 0.01)).pendingMails).toBeUndefined();
    expect(rollRivalChallenge(ready(), 13, seq(0.2, 0.2)).pendingMails).toEqual([0x7b + 10]);
    const baby = { ...freshEggSave(0), digimon: [{ ...newDigimon(3, '코로몬'), isEgg: false }] };
    expect(rollRivalChallenge(baby, 15, seq(0, 0)).pendingMails).toBeUndefined();
    expect(rollRivalChallenge(queueMails(ready(), [1, 2, 3, 4]), 15, seq(0, 0)).pendingMails).toHaveLength(4);
  });
  it('메일 내용은 원본 표: 영희 그린 = 팀 111 「트리오 더 케이코 A」 상금 4,500', () => {
    const e = mailEvent(0x85)!;
    expect(e.from).toBe('영희');
    expect(e.battle).toEqual({ team: 111, prize: 4500, name: '트리오 더 케이코 A' });
    expect(npcTeamFoes(111, () => 0)!.map((f) => f.speciesId)).toEqual(['둥실몬', '모티몬', '모티몬']);
    expect(mailEvent(0xae)!.battle?.team).toBe(151);
  });
});

describe('정식 명칭 표시', () => {
  it('종 ID는 원본 이름, 화면 이름만 정식 명칭', () => {
    expect(getSpecies('쁘띠메라몬').name).toBe('페티메라몬');
    expect(getSpecies('푸치몬').name).toBe('쁘띠몬');
    expect(getSpecies('쁘띠메라몬').id).toBe('쁘띠메라몬');
  });
  it('공식 도감 한국어판 이름 (2026-12-01)', () => {
    expect(getSpecies('즈루몬').name).toBe('얍실몬');
    expect(getSpecies('이글몬').name).toBe('크로스몬');
    expect(getSpecies('메탈그레이몬(청)').name).toBe('메탈그레이몬(청)');
    expect(getSpecies('가르고몬').name).toBe('가르고몬');
    expect(getSpecies('황제드라몬').name).toBe('황제드라몬: 파이터 모드');
    expect(getSpecies('황제드라몬').id).toBe('황제드라몬');
  });
});

describe('사장 배틀 메일 (원본 overlay9_19 0x21120AC, overlay9_18 0x21211B8)', () => {
  const day = 1440;
  it('챔피언이 되면 0xAD 한 번, 그 뒤 계절 첫날 12시마다 0xAE — 사장을 이겨도 계속 (원작, 형규 지정 2026-12-25)', () => {
    const s = { ...freshEggSave(0), clock: 3 * day + 9 * 60 };
    expect(rollBossMail(s)).toBe(s); // 챔피언 전
    const champ = rollBossMail({ ...s, champion: true });
    expect(champ.pendingMails).toEqual([0xad]);
    expect(champ.bossIntro).toBe(true);
    expect(rollBossMail(champ)).toBe(champ); // 한 번만
    expect(mailEvent(0xad)!.battle).toEqual({ team: 151, prize: 400000, name: mailEvent(0xad)!.battle!.name });
    const seasonStart = { ...champ, pendingMails: [], clock: 8 * day + 12 * 60 }; // 다음 계절 1일 12:00
    expect(rollBossMail(seasonStart).pendingMails).toEqual([0xae]);
    expect(rollBossMail({ ...seasonStart, clock: seasonStart.clock + 60 }).pendingMails).toEqual([]);
    expect(rollBossMail({ ...seasonStart, clock: seasonStart.clock + day }).pendingMails).toEqual([]); // 2일
    // 원작 코드에는 +0x120을 켜는 곳이 없어 이겨도 재도전 메일이 온다
    const beaten = rivalBeaten(seasonStart, 151);
    expect(beaten.bossBeaten).toBe(true);
    expect(rollBossMail(beaten).pendingMails).toEqual([0xae]);
    expect(rivalBeaten(seasonStart, 111).bossBeaten).toBeUndefined();
  });
});

describe('메일함 (웹판 2026-12-24, 형규 지정)', () => {
  const seq = (...v: number[]) => () => v.shift()!;
  it('읽은 원작 메일을 번호로 남기고, 원작 글을 다시 만들어 최근 것부터 보여 준다', () => {
    let s = freshEggSave(0);
    expect(s.mailLog).toEqual([]);
    s = rollMorningMail(s, 2, seq(0.01, 0)); // 도움말 3번
    s = { ...openMail(s, 3).save, clock: s.clock + 30 };
    s = queueMails(s, [0x75]);
    s = openMail(s, 0x75).save;
    const list = mailArchive(s);
    expect(list.map((m) => m.id)).toEqual([0x75, 3]);
    expect(list[1]).toMatchObject({ from: mailEvent(3)!.from, text: mailText(13), kind: 'tip', kindLabel: '테이머 도움말' });
    expect(list[0].kind).toBe('gift');
  });
  it('[5] 디지몬 이름을 함께 남겨, 읽은 뒤 mailNames가 지워져도 같은 글이 나온다', () => {
    const mon = ({ ...freshEggSave(0), digimon: [{ ...newDigimon(7, '아구몬'), isEgg: false }] });
    const found = rollMorningMail(mon, 2, seq(0, 0.999, 0));
    const text = mailEvent(0xc3, found)!.text;
    const read = openMail(found, 0xc3).save;
    expect(read.mailNames).toEqual({});
    expect(mailArchive(read)[0].text).toBe(text);
  });
  it('같은 번호는 한 통만(가장 최근), 최대 통수를 넘지 않는다', () => {
    let s = freshEggSave(0);
    s = archiveMail(s, 0xaf); s = archiveMail({ ...s, clock: 99 }, 3); s = archiveMail({ ...s, clock: 120 }, 0xaf);
    expect(s.mailLog).toEqual([{ id: 3, at: 99 }, { id: 0xaf, at: 120 }]);
    for (let i = 0; i < MAIL_LOG_MAX + 5; i++) s = archiveMail(s, 1000 + i);
    expect(s.mailLog!.length).toBe(MAIL_LOG_MAX);
  });
  it('메일 종류는 원본 이벤트 구간으로 나눈다', () => {
    expect([3, 0x41, 0x42, 0x51, 0x52, 0x5d, 0x200, 0x75, 0x7b, 0xae, 0xaf, 0xc3].map(mailKind)).toEqual(['tip', 'tip', 'season', 'season', 'guide', 'guide', 'guide', 'gift', 'battle', 'battle', 'news', 'news']);
  });
  it('메일함이 없던 저장은 확실히 받은 도움말·계절·안내 메일로 채운다', () => {
    const day = 1440;
    const old = { ...freshEggSave(0), clock: 17 * day + 8 * 60, tipMail: 6, tutorialMails: [0x52, 0x57] } as SaveData;
    delete (old as Partial<SaveData>).mailLog;
    const ids = upgradeSave(old).mailLog!.map((e) => e.id);
    expect(ids).toEqual([0x43, 0x44, 3, 4, 5, 0x52, 0x57]); // 여름·가을 계절 메일(첫 계절 봄은 아침이 없음), 도움말 3~5
    expect(upgradeSave(old).mailLog!.every((e) => e.at === null)).toBe(true);
    expect(seedMailLog({ clock: 0 })).toEqual([]);
    expect(seedMailLog({ clock: 400 * day, tipMail: 0x99 }).filter((e) => mailKind(e.id) === 'tip').length).toBe(TIP_LAST - TIP_FIRST + 1);
    expect(seedMailLog({ clock: 400 * day }).filter((e) => mailKind(e.id) === 'season').length).toBe(SEASON_TIP_LAST - SEASON_TIP_FIRST); // 0x42(1년차 봄)는 빼고
    // 이미 메일함이 있으면 건드리지 않는다
    expect(upgradeSave({ ...old, mailLog: [{ id: 9, at: 5 }] }).mailLog).toEqual([{ id: 9, at: 5 }]);
  });
});

describe('아침 메일 (원본 0x21120E4·0x2129944)', () => {
  const seq = (...v: number[]) => () => v.shift()!;
  it('계절 첫날이 아니고 4%일 때 21가지 중 하나', () => {
    const s = freshEggSave(0);
    expect(rollMorningMail(s, 1, seq(0, 0)).pendingMails).toBeUndefined();
    // 4%가 아니면 차례대로 도움말(아래 테스트)
    expect(rollMorningMail(s, 2, seq(0.01, 0)).pendingMails).toEqual([3]);
    expect(rollMorningMail(s, 2, seq(0.25, 0)).pendingMails).toEqual([0xaf]);
    // 찾아냄(0xB9~)은 디지몬이 있어야 오고, 고른 디지몬 이름이 원작 글 [5] 자리에 들어간다 (원본 0x2129944)
    expect(rollMorningMail(s, 2, seq(0, 0.999)).pendingMails).toBeUndefined();
    const mon = ({ ...freshEggSave(0), digimon: [{ ...newDigimon(7, '아구몬'), isEgg: false }] });
    const found = rollMorningMail(mon, 2, seq(0, 0.999, 0));
    expect(found.pendingMails).toEqual([0xc3]);
    expect(found.mailNames).toEqual({ [0xc3]: getSpecies('아구몬').name });
    expect(mailEvent(0xc3, found)!.text.startsWith(`${getSpecies('아구몬').name}가 무언가를`)).toBe(true);
    expect(openMail(found, 0xc3).save.mailNames).toEqual({});
  });
  it('메일 본문은 원작 글 (형규 결정 2026-12-17): 도움말·어머니 소식·랭크 업·매입·배틀 신청', () => {
    expect(mailEvent(3)!.text).toBe(mailText(13));
    expect(mailEvent(0xaf)!.text).toContain('썬몬'); // 원작 글 속 '산몬'도 웹판 화면 이름으로
    expect(mailEvent(0x75)!.text).toBe(`${mailText(128)}\n\n${mailText(224)}`); // 받을 때 글을 덧붙임
    expect(mailEvent(0xa1)!.text).not.toContain('\\'); // 172번 원작 오타 '\\n'도 줄바꿈
    expect(offerText({ id: 0x64, uid: 1, price: 6480, from: '디지몬 콜렉터' }, '아구몬')).toBe(mailText(112, { name: '아구몬', num: 6480 }));
    expect(offerText({ id: 0x64, uid: 1, price: 6480, from: '디지몬 콜렉터' }, '아구몬')).toContain('6,480bit');
  });
  it('개체 잠재력 (형규 지정 2026-12-18, 폭 2026-12-29): 처음 굴린 위치로 능력치마다 정하고, 최대값을 종 최대의 90~110%로 정한다', () => {
    // 아구몬 HP는 600~710(10 단위 12칸) — 650은 5/11 위치
    const seq = (...v: number[]) => { let i = 0; return () => v[Math.min(i++, v.length - 1)]; };
    const d = newDigimon(1, '아구몬', seq(0, 5 / 12 + 0.001, 0, 0, 0.999, 0.5, 0.999, 0.5)); // 성격, HP·TP·공격·방어·지능·민첩
    expect(d.stats.hp).toBe(650);
    expect(d.potential!.hp).toBeCloseTo(5 / 11);
    expect(digimonBounds(d, '아구몬', 'hp').max).toBe(1060); // 1070 × (0.9 + 0.2 × 5/11) → 10 단위 내림
    expect(d.potential!.atk).toBe(0);
    expect(digimonBounds(d, '아구몬', 'atk').max).toBe(47); // 잠재력 0 → 53 × 0.9
    expect(digimonBounds({ ...d, potential: { ...d.potential!, atk: 0.5 } }, '아구몬', 'atk').max).toBe(53); // 중간 개체 = 원작 최대
    expect(digimonBounds(d, '아구몬', 'def').max).toBe(58);
    expect(potentialGrade(1)).toBe('S');
    expect(potentialGrade(0.75)).toBe('A');
    expect(potentialGrade(0.5)).toBe('B');
    expect(potentialGrade(0.2)).toBe('C');
    expect(potentialGrade(0)).toBe('D');
    // 진화해도 잠재력은 그대로, 새 종 최대값에 같은 비율
    const full = { ...d, potential: { hp: 1, tp: 1, atk: 1, def: 1, int: 1, spd: 1 } };
    expect(digimonBounds(full, '워그레이몬', 'atk').max).toBe(295);
    expect(digimonBounds(full, '워그레이몬', 'hp').max).toBe(5920);
    // 훈련은 개체 최대값까지
    const t = { ...full, stats: { ...full.stats, atk: 57 } };
    applyTraining(t, getCage('체육관'), 0, seq(0, 0.5, 0.5));
    expect(t.stats.atk).toBe(58); // 종 최대 53을 넘어 이 개체 최대 58까지
    applyTraining(t, getCage('체육관'), 0, seq(0, 0.5, 0.5));
    expect(t.stats.atk).toBe(58);
    // 잠재력이 낮아 개체 최대보다 이미 높은 값(예전에 키운 값)은 훈련해도 깎이지 않는다
    const low = { ...full, potential: { ...full.potential, atk: 0 }, stats: { ...full.stats, atk: 52 } };
    applyTraining(low, getCage('체육관'), 0, seq(0, 0.5, 0.5));
    expect(low.stats.atk).toBe(52);
    // 불러올 때도 조그레스 자르기는 잠재력 1 최대값까지만 자른다 (예전에 키운 값 보존)
    const zero = { hp: 0, tp: 0, atk: 0, def: 0, int: 0, spd: 0 };
    const tou = { ...newDigimon(5, '토우몬', () => 0.5), potential: zero };
    tou.stats.atk = statBounds('토우몬', 'atk').max;
    const kept = upgradeSave({ ...freshEggSave(0), digimon: [tou] }).digimon[0];
    expect(kept.stats.atk).toBe(statBounds('토우몬', 'atk').max);
    expect(digimonBounds(kept, '토우몬', 'atk').max).toBeLessThan(kept.stats.atk);
  });
  it('개체 잠재력: 처음 알은 부화할 때 정하고, 디지에그화로 다시 태어나면 원래 잠재력을 그대로 쓴다', () => {
    const s0 = freshEggSave(0, () => 0.5);
    expect(s0.digimon[0].potential).toBeUndefined();
    const hatched = tickFarm({ ...s0, digimon: [{ ...s0.digimon[0], eggTaps: 3 }] }, () => 0.5).save.digimon[0];
    expect(hatched.isEgg).toBe(false);
    expect(hatched.potential).toBeDefined();
    const kept = { hp: 1, tp: 0, atk: 1, def: 0, int: 1, spd: 0 };
    const again = tickFarm({ ...s0, digimon: [{ ...s0.digimon[0], eggTaps: 3, potential: kept }] }, () => 0.5).save.digimon[0];
    expect(again.potential).toEqual(kept);
  });
  it('개체 잠재력: 예전 저장의 디지몬은 지금 능력치가 종 범위 어디쯤인지로 정한다', () => {
    const saved = freshEggSave(0, () => 0.5);
    const d = { ...newDigimon(1, '아구몬', () => 0.5), potential: undefined };
    d.stats.atk = 53; d.stats.def = 30;
    const loaded = upgradeSave(JSON.parse(JSON.stringify({ ...saved, digimon: [d] })));
    expect(loaded.digimon[0].potential!.atk).toBe(1);
    expect(loaded.digimon[0].potential!.def).toBe(0);
  });
  it('빈사 12시간이 넘으면 빈사 효과가 두 배 빨라진다 (원본 +0x444 0x1000 → 0x2000), 24시간을 넘으면 로스트', () => {
    const d = { ...newDigimon(1, '아구몬', () => 0.5), dying: true, dyingMinutes: 720 };
    expect(dyingCueSpeed(d)).toBe(1);
    expect(dyingCueSpeed({ ...d, dyingMinutes: 721 })).toBe(2);
    expect(dyingCueSpeed({ ...d, dying: false, dyingMinutes: 900 })).toBe(1);
  });
  it('사냥 중 메모리카드에서 놓아주기 (원본 overlay9_0 0x2119D44): 잡은 디지몬을 목록에서 빼서 돌려준다', () => {
    const s = { ...freshEggSave(0), memoryCard: 64, digimon: [] as Digimon[] };
    const c = capture(s, '아구몬', () => 0.5, 0);
    expect(c.ok).toBe(true);
    const uid = c.save.nextUid - 1;
    const r = releaseFromCard(c.save, uid);
    expect(r.ok).toBe(true);
    expect(r.digimon!.uid).toBe(uid);
    expect(r.save.digimon.some((d) => d.uid === uid)).toBe(false);
    expect(releaseFromCard(r.save, uid).ok).toBe(false);
    // 다시 잡으면 같은 능력치로 돌아온다
    const back = captureReleased(r.save, r.digimon!, () => 0.1, 0);
    expect(back.save.digimon.at(-1)!.stats).toEqual(r.digimon!.stats);
  });
  it('처음 한 번만 오는 안내 0x52~0x56 (원본 0x212961C): 배고픔→스트레스→병→부상→빈사, 디지몬마다 처음 맞는 것 하나', () => {
    const s = ({ ...freshEggSave(0), digimon: [{ ...newDigimon(7, '아구몬'), isEgg: false }] });
    const d = s.digimon[0];
    const full = { ...s, digimon: [{ ...d, hunger: 100, stress: 0, sick: false, injured: false, dying: false }] };
    expect(rollTutorialMail(full)).toBe(full);
    const bad = { ...full, digimon: [{ ...full.digimon[0], hunger: 0, stress: 95, sick: true }] };
    let r = rollTutorialMail(bad);
    expect(r.pendingMails).toEqual([0x52]);
    r = rollTutorialMail(r);
    expect(r.pendingMails).toEqual([0x52, 0x53]);
    r = rollTutorialMail(r);
    expect(r.tutorialMails).toEqual([0x52, 0x53, 0x54]);
    expect(rollTutorialMail(r)).toBe(r); // 부상·빈사는 아직 없음
    expect(rollTutorialMail({ ...full, tutorialMails: [0x52] , digimon: [{ ...full.digimon[0], hunger: 0 }] }).pendingMails).toBeUndefined(); // 한 번만
    expect(rollTutorialMail({ ...bad, pendingMails: [1, 2, 3, 4] }).pendingMails).toEqual([1, 2, 3, 4]); // 메일함이 차면 보내지 않음
    expect(mailEvent(0x55)!.from).toBe('안내');
    expect(mailEvent(0x56)!.text).toBe(mailText(99));
  });
  it('장면 안내 0x57~0x5C (원본 overlay9_18): 진화·로스트·디지에그화·용량 오버는 처음 한 번, 메일함이 차면 넘어감', () => {
    const s = freshEggSave(0);
    expect(sceneMailOf({ type: 'lost', reason: '수명' })).toBe(0x58);
    expect(sceneMailOf({ type: 'egg' })).toBe(0x59);
    expect(sceneMailOf({ type: 'blocked', reason: 'capacity' })).toBe(0x5c);
    expect(sceneMailOf({ type: 'blocked', reason: 'rank' })).toBeUndefined();
    let r = sceneMail(s, SCENE_MAIL.evolved);
    expect(r.pendingMails).toEqual([0x57]);
    expect(sceneMail(r, SCENE_MAIL.evolved)).toBe(r); // 한 번만
    const full = { ...s, pendingMails: [1, 2, 3, 4] };
    expect(sceneMail(full, SCENE_MAIL.lost)).toBe(full); // 메일함이 차면 보내지 않고 표시도 안 남김
    expect(sceneMail(s, 0x52)).toBe(s); // 장면 안내 번호만
    for (const [id, text] of [[0x57, 100], [0x58, 101], [0x59, 102], [0x5a, 103], [0x5b, 104], [0x5c, 105], [0x5d, 106]]) {
      expect(mailEvent(id)!.from).toBe('안내'); expect(mailEvent(id)!.text).toBe(mailText(text));
    }
  });
  it('웹판 디지에그화 보너스 안내: 원작 0x59를 보낸 뒤 한 번, 메일함이 차 있으면 자리가 날 때', () => {
    const s = freshEggSave(0);
    expect(rollTutorialMail(s).pendingMails).toBeUndefined(); // 디지에그화 전에는 오지 않는다
    const egg = sceneMail(s, SCENE_MAIL.egg);
    expect(egg.pendingMails).toEqual([0x59]);
    const next = rollTutorialMail(egg);
    expect(next.pendingMails).toEqual([0x59, WEB_MAIL.eggBonus]);
    expect(rollTutorialMail(next)).toEqual(next); // 한 번만
    const full = { ...egg, pendingMails: [1, 2, 3, 4] };
    expect(rollTutorialMail(full)).toBe(full);
    const e = mailEvent(WEB_MAIL.eggBonus)!;
    expect(e.from).toBe('안내');
    expect(e.text).toMatch(/0\.25%/); expect(e.text).toMatch(/배틀을 10번 이상/);
    expect(mailEvent(0x59)!.text).toBe(mailText(102)); // 원작 글은 그대로
  });
  it('프리 티켓(전 타이틀 제패): 사냥 입장료 0, 안내 0x5A. 디지몬 컴플리트(원본 216종 등록 + 골드 이상): 안내 0x5B', () => {
    const s = freshEggSave(0);
    const all = { ...s, titles: TITLES.map((t) => t.id), champion: true }; // 챔프 + 타이틀 전부 = 마스터 (overlay9_8 0x2110958)
    expect(hasFreeTicket(s)).toBe(false); expect(hasFreeTicket(all)).toBe(true);
    expect(hasFreeTicket({ ...all, champion: false })).toBe(false);
    expect(huntFields(all).every((f) => f.fee === 0)).toBe(true);
    expect(huntFields(s).some((f) => f.fee > 0)).toBe(true);
    expect(rollTutorialMail(all).pendingMails).toEqual([0x5a]);
    expect(rollTutorialMail(rollTutorialMail(all))).toEqual(rollTutorialMail(all));
    expect(ORIGINAL_DEX).toHaveLength(216);
    const seen = { ...s, seen: [...ORIGINAL_DEX] };
    expect(dexComplete(seen)).toBe(true); expect(dexComplete(s)).toBe(false);
    expect(rollTutorialMail(seen).pendingMails).toBeUndefined(); // 랭크가 골드 아래
    const gold = { ...seen, titles: all.titles, tutorialMails: [0x5a] };
    expect(tamerRank(gold)).toBeGreaterThanOrEqual(7);
    expect(rollTutorialMail(gold).pendingMails).toEqual([0x5b]);
  });
  it('도움말은 3번부터 0x41번까지 하루 한 통씩 차례로, 다 보내면 멈춘다 (원작 글)', () => {
    let s = freshEggSave(0);
    const ids: number[] = [];
    for (let i = 0; i < 70; i++) {
      s = rollMorningMail(s, 2, () => 0.51);
      const id = s.pendingMails?.[0];
      if (id !== undefined) { ids.push(id); s = openMail(s, id).save; }
    }
    expect(ids).toEqual(Array.from({ length: TIP_LAST - TIP_FIRST + 1 }, (_, i) => TIP_FIRST + i));
    expect(s.tipMail).toBe(TIP_LAST + 1);
    for (const id of ids) {
      const e = mailEvent(id)!;
      expect(e.from).toBe('베테랑 테이머');
      expect(e.text.length).toBeGreaterThan(10);
      expect(e.text).not.toContain('\\n');
    }
  });
  it('계절 첫날은 계절 메일 (0x42 + 연차×4 + 계절, 4년차 겨울 0x51까지), 메일함이 가득 차면 보내지 않는다', () => {
    const s = freshEggSave(0);
    expect(rollMorningMail(s, 1, () => 0, { year: 1, season: 0 }).pendingMails).toEqual([0x42]);
    expect(rollMorningMail(s, 1, () => 0, { year: 2, season: 2 }).pendingMails).toEqual([0x42 + 4 + 2]);
    expect(rollMorningMail(s, 1, () => 0, { year: 4, season: 3 }).pendingMails).toEqual([SEASON_TIP_LAST]);
    expect(rollMorningMail(s, 1, () => 0, { year: 5, season: 0 }).pendingMails).toBeUndefined();
    for (let id = SEASON_TIP_FIRST; id <= SEASON_TIP_LAST; id++) expect(mailEvent(id)?.text).toBeTruthy();
    const full = queueMails(s, [3, 4, 5, 6]);
    expect(rollMorningMail(full, 2, () => 0.51).tipMail).toBeUndefined();
  });
  it('어머니 소식은 글만, 찾아낸 것은 비트·아이템을 준다', () => {
    const s = { ...freshEggSave(0), bits: 0, pills: 0, medicine: 0, salve: 0 };
    expect(openMail(queueMails(s, [0xb0]), 0xb0).event?.from).toBe('어머니');
    expect(openMail(queueMails(s, [0xbc]), 0xbc).save.bits).toBe(500);
    expect(openMail(queueMails(s, [0xbd]), 0xbd).save.bits).toBe(5000);
    expect(openMail(queueMails(s, [0xbe]), 0xbe).save.pills).toBe(1);
    expect(openMail(queueMails(s, [0xbf]), 0xbf).save.medicine).toBe(1);
    expect(openMail(queueMails(s, [0xc0]), 0xc0).save.salve).toBe(1);
  });
  it('찾아낸 아이템도 최대 300개에서 멈춘다', () => {
    const s = { ...freshEggSave(0), pills: 300, medicine: 299 };
    expect(openMail(queueMails(s, [0xbe]), 0xbe).save.pills).toBe(300);
    expect(openMail(queueMails(s, [0xbf]), 0xbf).save.medicine).toBe(300);
  });
});

describe('도감 (원본 순서 0x020EDE78)', () => {
  it('추추몬 계열은 사냥 포획·도감·저장 복원·배틀을 거쳐 그랜쿠가몬까지 진화한다', () => {
    const line = ['잎새몬', '데롱몬', '추추몬', '스팅몬', '주엘비몬', '그랜쿠가몬'];
    const meadow = FIELDS.find((field) => field.id === '다이나 초원')!;
    expect(meadow.spawns.map(([name]) => name)).toEqual(expect.arrayContaining(line.slice(0, 2)));
    // 추추몬은 부츠 정글 봄·여름 저녁(밤)에만 드물게 (형규 지정 2026-12-04). 스팅몬·주엘비몬은 사냥터에 안 나오고 진화로만 (형규 지정 2026-12-28)
    const jungle = new Map(FIELDS.find((field) => field.id === '부츠 정글')!.spawns);
    expect(jungle.get('추추몬')).toBe('봄여밤드묾');
    for (const n of ['스팅몬', '주엘비몬']) expect(FIELDS.some((field) => field.spawns.some(([name]) => name === n))).toBe(false);
    expect(meadow.spawns.map(([name]) => name)).not.toContain('추추몬');
    // 잎새몬은 벌레풀 30이면 시드몬, 아니면 시간에 데롱몬
    expect(findEvolution({ ...newDigimon(7, '잎새몬'), ap: { ...newDigimon(7, '잎새몬').ap, 벌레풀: 30 } }, 9, 999)).toMatchObject({ to: '시드몬' });
    const rng = seeded(29);
    const caught = capture({ ...freshEggSave(0), digimon: [], champion: true }, line[0], rng);
    expect(caught.ok).toBe(true);
    let save = upgradeSave(JSON.parse(JSON.stringify(caught.save)));
    for (const [index, speciesId] of line.entries()) {
      const d = save.digimon[0];
      expect(d.speciesId).toBe(speciesId);
      expect(dexEntries(save).find((entry) => entry.id === speciesId)?.registered).toBe(true);
      if (index >= 2) {
        const battle = createBattle([entrantOf(d)], [entrantOf(newDigimon(99, '그레이몬', rng))]);
        expect(battle.units[0].speciesId).toBe(speciesId);
        expect(() => stepBattle(battle, rng)).not.toThrow();
      }
      if (index === line.length - 1) break;
      d.stageAge = LIFE[getSpecies(speciesId).stage];
      // 잎새몬(시드몬)·데롱몬(텐타몬)·추추몬(캅테리몬)·스팅몬(아트라캅테리몬)·주엘비몬(헤라크레스캅테리몬)은 벌레풀을 채우면 다른 갈래로 간다
      d.ap.벌레풀 = 0;
      d.ap.바이러스 = 50;
      d.battles = 20 + (WEB_BATTLE_BONUS[getSpecies(speciesId).stage] ?? 0);
      d.wins = Math.ceil(d.battles / 2);
      d.eggs = 1;
      const next = evaluateEvolutions(save, rng);
      expect(next.events).toContainEqual(expect.objectContaining({ type: 'evolved', to: line[index + 1] }));
      save = next.save;
    }
  });

  it('추추몬·스팅몬은 조건을 못 채우고 수명이 차면 쿠가몬·쥬레이몬으로 진화한다', () => {
    expect(getSpecies('추추몬').evos.map((e) => e.to)).toEqual(['캅테리몬', '스팅몬', '니드몬', '우드몬', '쿠가몬']);
    expect(getSpecies('스팅몬').evos.map((e) => e.to)).toEqual(['아트라캅테리몬', '주엘비몬', '메가드라몬', '오쿠와몬', '쥬레이몬']);
    for (const [from, to] of [['추추몬', '쿠가몬'], ['스팅몬', '쥬레이몬']]) {
      const rng = seeded(7);
      const save = { ...freshEggSave(0), digimon: [newDigimon(1, from, rng)], champion: true };
      save.digimon[0].stageAge = LIFE[getSpecies(from).stage];
      expect(evaluateEvolutions(save, rng).events).toContainEqual(expect.objectContaining({ type: 'evolved', to }));
    }
  });

  it('추추몬 계열 갈래 (형규 지정 2026-12-01)', () => {
    const grow = (from: string, set: (d: Digimon) => void) => {
      const rng = seeded(11);
      const save = { ...freshEggSave(0), digimon: [newDigimon(1, from, rng)], champion: true };
      const d = save.digimon[0];
      d.stageAge = LIFE[getSpecies(from).stage];
      set(d);
      if (d.battles) { // 웹판 배틀 조건 더하기 (2026-12-30): 배틀 수에 더하고 승률은 그대로
        const nb = d.battles + (WEB_BATTLE_BONUS[getSpecies(from).stage] ?? 0);
        d.wins = Math.round((d.wins * nb) / d.battles); d.battles = nb;
      }
      const e = evaluateEvolutions(save, rng).events.find((ev) => ev.type === 'evolved');
      return e && 'to' in e ? e.to : undefined;
    };
    // 데롱몬: 텐타몬(벌레풀20+배틀3) → 추추몬(배틀3) → 쿠네몬(시간)
    expect(grow('데롱몬', (d) => { d.ap.벌레풀 = 20; d.battles = 3; })).toBe('텐타몬');
    expect(grow('데롱몬', (d) => { d.battles = 3; })).toBe('추추몬');
    expect(grow('데롱몬', (d) => { d.ap.벌레풀 = 20; })).toBe('쿠네몬');
    // 추추몬: 캅테리몬(벌레풀20+배틀6) → 스팅몬(배틀6, 기본 갈래) → 쿠가몬(시간)
    expect(grow('추추몬', (d) => { d.ap.벌레풀 = 20; d.battles = 6; })).toBe('캅테리몬');
    expect(grow('추추몬', (d) => { d.battles = 6; })).toBe('스팅몬');
    expect(grow('추추몬', () => {})).toBe('쿠가몬');
    // 스팅몬: 아트라캅테리몬(벌레풀40+배틀10) → 주엘비몬(배틀10+승률50) → 메가드라몬(기계70+배틀6) → 오쿠와몬(벌레풀60+바이러스10+배틀8) → 쥬레이몬
    expect(grow('스팅몬', (d) => { d.battles = 10; d.wins = 5; })).toBe('주엘비몬');
    expect(grow('스팅몬', (d) => { d.ap.벌레풀 = 60; d.ap.바이러스 = 10; d.battles = 8; d.wins = 2; })).toBe('오쿠와몬');
    expect(grow('스팅몬', (d) => { d.ap.기계 = 70; d.battles = 6; d.wins = 2; })).toBe('메가드라몬');
    expect(grow('스팅몬', (d) => { d.ap.기계 = 70; d.battles = 5; d.wins = 2; })).toBe('쥬레이몬');
    expect(grow('스팅몬', (d) => { d.ap.벌레풀 = 40; d.battles = 10; d.wins = 2; })).toBe('아트라캅테리몬');
    expect(grow('스팅몬', (d) => { d.ap.벌레풀 = 40; d.battles = 8; d.wins = 2; })).toBe('쥬레이몬');
    // 주엘비몬: 헤라크레스캅테리몬(벌레풀105+배틀18+승률60) → 샤벨레오몬(짐승75+배틀18) → 그랜쿠가몬(바이러스50+배틀18)
    expect(grow('주엘비몬', (d) => { d.ap.벌레풀 = 105; d.battles = 20; d.wins = 12; })).toBe('헤라크레스캅테리몬');
    expect(grow('주엘비몬', (d) => { d.ap.벌레풀 = 105; d.ap.바이러스 = 50; d.battles = 20; d.wins = 11; })).toBe('그랜쿠가몬');
    // 원작 줄에 넣은 갈래: 텐타몬 → 스팅몬(바이러스20+배틀6, 맨 앞). 새싹몬은 벌레풀30 → 어니몬
    expect(grow('새싹몬', (d) => { d.ap.벌레풀 = 30; })).toBe('어니몬');
    for (const baby of ['즈루몬', '뽈뽈몬', '포요몬']) {
      expect(grow(baby, (d) => { d.ap.벌레풀 = 30; })).toBe('데롱몬');
      expect(getSpecies(baby).evos.at(-1)?.to).not.toBe('데롱몬'); // 시간 진화는 원작 그대로
    }
    expect(grow('즈루몬', (d) => { d.ap.벌레풀 = 30; d.ap.기계 = 30; })).toBe('카프리몬'); // 원작 갈래가 먼저
    expect(grow('텐타몬', (d) => { d.ap.바이러스 = 20; d.battles = 6; })).toBe('스팅몬');
    expect(grow('텐타몬', (d) => { d.battles = 6; })).toBe('캅테리몬');
  });

  it('추추몬 계열 기술: 추추몬·스팅몬은 둘(원작 성장기·성숙기 범위), 주엘비몬은 완전체처럼 둘', () => {
    expect(battleSkills('추추몬').map((s) => [s.name, s.rangeType])).toEqual([['스티키 넷', 'ranged'], ['실크 스레드', 'ranged']]);
    expect(battleSkills('스팅몬').map((s) => [s.name, s.rangeType])).toEqual([['스파이킹 피니시', 'melee'], ['문 슈터', 'ranged']]);
    expect(battleSkills('주엘비몬').map((s) => [s.name, s.rangeType, s.tpCost])).toEqual([['스파이크 버스터', 'melee', 20], ['샷 클로', 'melee', 30]]);
    // 새 기술도 원작 기록을 빌려 위력이 정해진다
    for (const s of [...battleSkills('추추몬'), ...battleSkills('스팅몬'), ...battleSkills('주엘비몬')]) expect(attackPower(s.record)).toBeGreaterThan(100);
  });

  it('호크몬 계열은 사냥 포획·도감·저장 복원·배틀을 거쳐 가루다몬까지 진화한다', () => {
    const line = ['푸르르몬', '포로몬', '호크몬', '아큐라몬', '가루다몬'];
    // 사냥터 (형규 지정 2026-12-04): 푸르르몬·포로몬 모쥬라의 숲, 호크몬 바위산, 아큐라몬 암반 계곡
    const names = (id: string) => FIELDS.find((field) => field.id === id)!.spawns.map(([name]) => name);
    expect(names('모쥬라의 숲')).toEqual(expect.arrayContaining(line.slice(0, 2)));
    expect(names('바위산')).toContain('호크몬');
    expect(names('바위산')).not.toContain('포로몬');
    expect(names('암반 계곡')).toContain('아큐라몬');
    expect(names('이글이글 사막')).not.toContain('아큐라몬');
    const rng = seeded(31);
    const caught = capture({ ...freshEggSave(0), digimon: [], champion: true }, line[0], rng);
    expect(caught.ok).toBe(true);
    let save = upgradeSave(JSON.parse(JSON.stringify(caught.save)));
    for (const [index, speciesId] of line.entries()) {
      const d = save.digimon[0];
      expect(d.speciesId).toBe(speciesId);
      expect(isAddedDigimon(speciesId)).toBe(index < 4);
      expect(dexEntries(save).find((entry) => entry.id === speciesId)?.registered).toBe(true);
      if (index >= 2) {
        const battle = createBattle([entrantOf(d)], [entrantOf(newDigimon(99, '그레이몬', rng))]);
        expect(battle.units[0].speciesId).toBe(speciesId);
        expect(() => stepBattle(battle, rng)).not.toThrow();
      }
      if (index === line.length - 1) break;
      d.stageAge = LIFE[getSpecies(speciesId).stage];
      d.battles = 10 + (WEB_BATTLE_BONUS[getSpecies(speciesId).stage] ?? 0);
      d.wins = 2;
      const next = evaluateEvolutions(save, rng);
      expect(next.events).toContainEqual(expect.objectContaining({ type: 'evolved', to: line[index + 1] }));
      save = next.save;
    }
  });

  it('호크몬 계열 갈래 (Claude 제안 2026-12-03)', () => {
    const grow = (from: string, set: (d: Digimon) => void) => {
      const rng = seeded(11);
      const save = { ...freshEggSave(0), digimon: [newDigimon(1, from, rng)], champion: true };
      const d = save.digimon[0];
      d.stageAge = LIFE[getSpecies(from).stage];
      set(d);
      if (d.battles) { // 웹판 배틀 조건 더하기 (2026-12-30): 배틀 수에 더하고 승률은 그대로
        const nb = d.battles + (WEB_BATTLE_BONUS[getSpecies(from).stage] ?? 0);
        d.wins = Math.round((d.wins * nb) / d.battles); d.battles = nb;
      }
      const e = evaluateEvolutions(save, rng).events.find((ev) => ev.type === 'evolved');
      return e && 'to' in e ? e.to : undefined;
    };
    expect(grow('푸르르몬', () => {})).toBe('포로몬');
    // 포로몬: 추추몬(벌레풀20+배틀3) → 호크몬(배틀3) → 팔코몬(시간)
    expect(grow('포로몬', (d) => { d.ap.벌레풀 = 20; d.battles = 3; })).toBe('추추몬');
    expect(grow('포로몬', (d) => { d.battles = 3; })).toBe('호크몬');
    expect(grow('포로몬', () => {})).toBe('팔코몬');
    // 호크몬: 버드라몬(새25+배틀6) → 아큐라몬(배틀6) → 키위몬(시간)
    expect(grow('호크몬', (d) => { d.ap.새 = 25; d.battles = 6; })).toBe('버드라몬');
    expect(grow('호크몬', (d) => { d.battles = 6; })).toBe('아큐라몬');
    expect(grow('호크몬', (d) => { d.ap.새 = 20; })).toBe('키위몬');
    // 아큐라몬: 야타가라몬(새40+배틀10+승률50) → 가루다몬(배틀10) → 패롯몬(시간)
    expect(grow('아큐라몬', (d) => { d.ap.새 = 40; d.battles = 10; d.wins = 5; })).toBe('야타가라몬');
    expect(grow('아큐라몬', (d) => { d.ap.새 = 40; d.battles = 10; d.wins = 4; })).toBe('가루다몬');
    expect(grow('아큐라몬', (d) => { d.battles = 9; })).toBe('패롯몬');
    // 원작 줄에 넣은 갈래: 피치몬·푸니몬·하얀몬 → 포로몬(새30, 원작 수치 갈래 뒤), 피요몬 → 아큐라몬(새25+배틀6, 맨 앞)
    for (const baby of ['피치몬', '푸니몬', '하얀몬']) {
      expect(grow(baby, (d) => { d.ap.새 = 30; })).toBe('포로몬');
      expect(getSpecies(baby).evos.at(-1)?.to).not.toBe('포로몬');
    }
    expect(grow('피치몬', (d) => { d.ap.새 = 30; d.ap.물 = 35; })).toBe('둥실몬');
    expect(grow('뽀글몬', (d) => { d.ap.벌레풀 = 30; })).toBe('어니몬'); // 어니몬은 벌레풀 종족 (원작 새20에서 바꿈)
    expect(grow('피요몬', (d) => { d.ap.새 = 25; d.battles = 6; })).toBe('아큐라몬');
    expect(grow('피요몬', (d) => { d.ap.새 = 30; d.resistTrained = { 열: 10 }; })).toBe('버드라몬');
  });

  it('호크몬 계열 종 자료와 기술: 새 종족, 호크몬·아큐라몬은 프리, 기술은 원작 기록을 빌림', () => {
    expect(getSpecies('포로몬')).toMatchObject({ stage: 2, family: '새' });
    expect(getSpecies('호크몬')).toMatchObject({ stage: 3, family: '새', attr: '프리' });
    expect(getSpecies('아큐라몬')).toMatchObject({ stage: 4, family: '새', attr: '프리', size: 14 });
    expect(battleSkills('포로몬').map((s) => [s.name, s.rangeType])).toEqual([['포로로 브리즈', 'ranged']]);
    expect(battleSkills('호크몬').map((s) => [s.name, s.rangeType])).toEqual([['비크 페커', 'melee'], ['페더 슬래시', 'ranged']]);
    expect(battleSkills('아큐라몬').map((s) => [s.name, s.rangeType, s.tpCost])).toEqual([['글라이드 혼', 'melee', 16], ['블래스트 레이저', 'ranged', 18]]);
    for (const s of [...battleSkills('포로몬'), ...battleSkills('호크몬'), ...battleSkills('아큐라몬')]) expect(attackPower(s.record)).toBeGreaterThan(100);
  });

  it('엑스브이몬 → 메탈그레이몬은 용40+기계20+배틀10(형규 지정 2026-12-04)에 열 내성 훈련 20을 더한다 (2027-01-01)', () => {
    const xv = newDigimon(8, '엑스브이몬');
    const at = (용: number, 기계: number, battles: number, 열 = 20) => findEvolution({ ...xv, ap: { ...xv.ap, 용, 기계 }, resistTrained: { 열 }, battles, wins: 0 }, 9, 999);
    expect(at(40, 20, 20)).toMatchObject({ to: '메탈그레이몬' }); // 배틀10 + 웹판 10
    expect(at(40, 0, 20)).toBeNull();
    expect(at(40, 20, 19)).toBeNull();
    expect(at(40, 20, 20, 19)).toBeNull();
  });
  it('윙드라몬은 지오그레이몬·엑스브이몬 모두 용40+백신30+배틀10, 코어드라몬(청)은 그대로 (형규 지정 2027-01-02)', () => {
    for (const id of ['지오그레이몬', '엑스브이몬']) {
      const at = (dragon: number, vaccine: number, battles: number) => {
        const d = { ...newDigimon(1, id, seeded(3)), battles, wins: 0, stageAge: 0 };
        d.ap = { ...d.ap, 용: dragon, 백신: vaccine, 기계: 0 };
        return findEvolution(d, 9, 999);
      };
      expect(at(40, 30, 20)).toEqual({ kind: 'evolve', to: '윙드라몬' }); // 배틀10 + 웹판 10
      expect(at(40, 29, 20)).toBeNull();
      expect(at(39, 30, 20)).toBeNull();
      expect(at(40, 30, 19)).toBeNull();
    }
    const core = { ...newDigimon(1, '코어드라몬(청)', seeded(3)), battles: 20, wins: 10, stageAge: 0 };
    expect(findEvolution(core, 9, 999)).toEqual({ kind: 'evolve', to: '윙드라몬' });
  });
  it('웹판 추가 엑스브이몬: 브이몬 용20+배틀6으로 진화, 성숙기 용·백신, 기술 둘·지원 기술', () => {
    const xv = getSpecies('엑스브이몬');
    expect(xv).toMatchObject({ stage: 4, family: '용', attr: '백신', size: 14 });
    expect(isAddedDigimon('엑스브이몬')).toBe(true);
    expect(isAddedDigimon('브이드라몬')).toBe(false);
    expect(getSpecies('브이몬').evos.map((e) => e.to)).toEqual(['시드라몬', '엑스브이몬', '브이드라몬', '레어몬', '에어드라몬']);
    for (const [ap, battles, to] of [[20, 11, '엑스브이몬'], [0, 11, '브이드라몬'], [20, 0, '에어드라몬']] as const) {
      const rng = seeded(5);
      const save = { ...freshEggSave(0), digimon: [newDigimon(1, '브이몬', rng)], champion: true };
      Object.assign(save.digimon[0], { stageAge: LIFE[getSpecies('브이몬').stage], battles });
      save.digimon[0].ap.용 = ap;
      expect(evaluateEvolutions(save, rng).events).toContainEqual(expect.objectContaining({ type: 'evolved', to }));
    }
    expect(xv.evos.map((e) => e.to)).toEqual(['메탈그레이몬', '윙드라몬', '사이버드라몬', '맘모스몬']);
    expect(battleSkills('엑스브이몬').map((s) => [s.name, s.rangeType, s.animation])).toEqual([['X 레이저', 'ranged', 'attack1'], ['스트롱 크런치', 'melee', 'attack3']]);
    expect(supportSkills('엑스브이몬', '열혈').map((s) => s.name)).toEqual(['전원 공격업']);
    expect(supportSkills('엑스브이몬', '쿨').map((s) => s.name)).toEqual(['빛 내성']);
    // 원본 종과 같은 규칙으로 능력치·내성 범위가 나온다
    const d = newDigimon(1, '엑스브이몬', seeded(3));
    expect(d.stats.atk).toBeGreaterThanOrEqual(statBounds('엑스브이몬', 'atk').min);
    expect(baseResist('엑스브이몬').빛).toBe(baseResist('브이드라몬').빛);
    // 브이몬: 용 20 + 배틀 6이면 엑스브이몬, 용 20만으로는 아직 아님(형규 지정 2026-12-01)
    const v = { ...newDigimon(1, '브이몬'), battles: 11, stageAge: 0 }; // 배틀6 + 웹판 5
    v.ap.용 = 20;
    expect(findEvolution(v, 3, 100)).toEqual({ kind: 'evolve', to: '엑스브이몬' });
    expect(findEvolution({ ...v, battles: 10 }, 3, 100)).toBeNull();
    expect(findEvolution({ ...v, ap: { ...v.ap, 용: 0 }, battles: 11 }, 3, 100)).toEqual({ kind: 'evolve', to: '브이드라몬' });
    // 배틀에서 쓰일 수 있다
    const st = createBattle([entrantOf(d)], [entrantOf(newDigimon(2, '그레이몬', seeded(4)))], 0);
    expect(st.units[0].speciesId).toBe('엑스브이몬');
  });
  it('원본 216종 순서 뒤에 웹판 추가 디지몬, 등록한 종만 등록 표시', () => {
    expect(DEX_ORDER).toHaveLength(216 + Object.keys(ADDED_DIGIMON).length);
    expect(DEX_ORDER.slice(0, 3)).toEqual(['즈루몬', '뽈뽈몬', '새싹몬']);
    expect(DEX_ORDER[216]).toBe('엑스브이몬');
    expect(new Set(DEX_ORDER).size).toBe(DEX_ORDER.length);
    const e = dexEntries({ seen: ['아구몬'] });
    const agu = e.find((x) => x.id === '아구몬')!;
    expect(agu.registered).toBe(true);
    expect(agu.stage).toBe('성장기');
    expect(e.filter((x) => x.registered)).toHaveLength(1);
    expect(dexCount({ seen: ['아구몬', '없는종'] })).toBe(1);
  });
});

describe('케이지를 옮겨 놓으면 다시 훈련 (형규 제보: 가끔 훈련이 안 됨)', () => {
  const trained = () => ({ ...newDigimon(1, '아구몬'), cage: '운동장', cageInstance: 'A', trainDone: true, trainMinutes: 0 });
  it('훈련 케이지끼리 옮겨도 새 훈련', () => {
    const d = relocate(trained(), '운동장', 'B');
    expect(d.trainDone).toBe(false);
    expect(trainingBlocker(d)).toBeNull();
  });
  it('같은 케이지 안에서 자리만 바꾸면 그대로', () => {
    const d0 = trained();
    expect(relocate(d0, '운동장', 'A')).toBe(d0);
    expect(trainingBlocker(d0)).toMatch(/이미/);
  });
  it('훈련 못 하는 이유를 알려 준다. 배고픔·스트레스·피로로는 막지 않는다(원본)', () => {
    expect(trainingBlocker({ ...relocate(trained(), '운동장', 'B'), sick: true })).toMatch(/병/);
    expect(trainingBlocker({ ...relocate(trained(), '운동장', 'B'), hunger: 0, stress: 95 })).toBeNull();
  });
  it('배가 0이거나 스트레스 90 이상으로 훈련하면 부상 위험도 +3씩 (원본 0x211D8B8)', () => {
    const run = (patch: Partial<Digimon>) => {
      let s: SaveData = { ...freshEggSave(0), digimon: [{ ...newDigimon(1, '아구몬'), cage: '운동장', cageInstance: 'A', injuryRisk: 0, ...patch }] };
      for (let i = 0; i < 20; i++) s = tickFarm(s, () => 0.99).save;
      return s.digimon[0];
    };
    const calm = run({ hunger: 80, stress: 0 }).injuryRisk ?? 0;
    expect((run({ hunger: 80, stress: 95 }).injuryRisk ?? 0) - calm).toBe(3);
    expect(run({ hunger: 0, stress: 0 }).trainDone).toBe(true);
  });
});

describe('내 디지몬 내성 범위·첫 값·진화 이월 (원본 arm9 0x02061A8C·0x02062258)', () => {
  it('범위는 곡선[번호-3] ~ 곡선[번호+3]-1, 첫 값은 최저 + (곡선[번호+1]-최저)/2 안', () => {
    for (const id of Object.keys(SPECIES).slice(0, 60)) for (const roll of [0, 0.999999]) {
      const base = baseResist(id), r = initialResistance(id, () => roll);
      for (const k of RESIST_ORDER) {
        const b = resistBounds(id, k), v = base[k] + r[k];
        expect(v).toBeGreaterThanOrEqual(b.min);
        expect(v).toBeLessThanOrEqual(b.max);
      }
    }
    expect(newDigimon(1, '아구몬', () => 0).resistance).toEqual(Object.fromEntries(RESIST_ORDER.map((k) => [k, resistBounds('아구몬', k).min - baseResist('아구몬')[k]])));
  });
  it('진화하면 새 종 첫 값 + 이전 종 훈련 몫, 새 범위로 자른다', () => {
    const top = { ...newDigimon(1, '아구몬', () => 0), resistance: Object.fromEntries(RESIST_ORDER.map((k) => [k, resistBounds('아구몬', k).max - baseResist('아구몬')[k]])) };
    const low = evolvedResistance({ ...top, resistance: Object.fromEntries(RESIST_ORDER.map((k) => [k, resistBounds('아구몬', k).min - baseResist('아구몬')[k]])) }, '그레이몬', 0, () => 0);
    const high = evolvedResistance(top, '그레이몬', 0, () => 0);
    for (const k of RESIST_ORDER) {
      const b = resistBounds('그레이몬', k), base = baseResist('그레이몬')[k];
      expect(base + high[k]).toBeLessThanOrEqual(b.max);
      expect(high[k]).toBeGreaterThanOrEqual(low[k]);
    }
  });
});


describe('케이지 공간 최종28칸과 원본 정원',()=>{
 it('챔프와마스터도 최대28칸이며 미니양호실2·양호실4을쓴다',()=>{
  const save=freshSave(0);save.champion=true;expect(cageSpaceOf(save)).toBe(28);
  expect(getCage('미니 양호실').capacity).toBe(2);expect(getCage('양호실').capacity).toBe(4);
 });
});


describe('실행 코드의 시설 정원',()=>{
 it('동물원4·양호실4이며 다섯마리부터 실제 과밀효과를 적용한다',()=>{
  for(const cage of ['동물원','양호실']){
   expect(getCage(cage).capacity).toBe(4);
   const mon=(uid:number)=>({...newDigimon(uid,'아구몬'),personality:'열혈' as const,hunger:100,stress:50,cage,cageInstance:'c1',crowdMinutes:180});
   const base={...freshEggSave(0),clock:10*60+10} as SaveData;
   const four=tickFarm({...base,digimon:[1,2,3,4].map(mon)},seeded(1)).save.digimon;
   const five=tickFarm({...base,digimon:[1,2,3,4,5].map(mon)},seeded(1)).save.digimon;
   expect(five[0].stress).toBe(four[0].stress!+1);
  }
 });
});

describe('데이터 파일 줄바꿈(Windows CRLF)에도 같은 값', () => {
  it('팀 이름·이벤트 보낸 사람 끝에 \\r이 붙지 않는다', () => {
    expect(npcTeam(111)!.name).toBe('트리오 더 케이코 A');
    expect(mailEvent(0x85)!.from).toBe('영희');
  });
});

describe('사냥 아이템 장비 5칸 (원본 테이머 +0xA00)', () => {
  const gear = { hand1: 20, bait1: 3, bomb1: 1, mine1: 1, trap1: 1, wire2: 2 } as Record<string, number>;
  it('한 번도 고르지 않았으면 가진 것 앞에서 5종', () => {
    expect(HUNT_ITEM_SLOTS).toBe(5);
    expect(huntItems({ gear })).toHaveLength(5);
  });
  it('칸이 차면 더 넣지 못하고, 빼면 들어간다. 0개가 되어도 칸에 남는다', () => {
    let s = { gear, huntItems: [] as string[] };
    for (const id of Object.keys(gear)) s = toggleHuntItem(s, id);
    expect(huntItems(s)).toHaveLength(5);
    const last = Object.keys(gear).find((id) => !huntItems(s).includes(id))!;
    expect(huntItems(toggleHuntItem(s, last))).not.toContain(last);
    s = toggleHuntItem(s, huntItems(s)[0]);
    expect(huntItems(toggleHuntItem(s, last))).toContain(last);
    expect(huntItems({ ...s, gear: { ...gear, [huntItems(s)[0]]: 0 } })).toEqual(huntItems(s));
    expect(huntItems(toggleHuntItem({ gear, huntItems: [] }, 'nothing'))).toEqual([]);
  });
});

describe('궁극체 수명 80% 직접 디지에그화', () => {
  const rng = () => 0.5;
  const base = freshEggSave(0);
  const mega = { ...newDigimon(1, '워그레이몬', rng), stageAge: 24192, bond: 0, battles: 0 };
  const save = { ...base, digimon: [mega], nextUid: 2 };
  it('경계 한 틱 전, 다른 세대, 알, 잘못된 UID는 원본을 그대로 둔다', () => {
    expect(manualEggRemaining({ ...mega, stageAge: 24191 })).toBe(1);
    for (const d of [{ ...mega, stageAge: 21168 }, { ...mega, stageAge: 24191 }, { ...mega, speciesId: '메탈그레이몬' }, { ...mega, isEgg: true }]) {
      const before = { ...save, digimon: [d] };
      const r = returnToEgg(before, 1, rng);
      expect(r.ok).toBe(false);
      expect(r.save).toBe(before);
      expect(r.events).toEqual([]);
    }
    expect(returnToEgg(save, 99, rng).ok).toBe(false);
  });
  it('정확히 806시간 24분부터 선택 가능하고 선택 전에는 계속 자란다', () => {
    expect(manualEggRemaining(mega)).toBe(0);
    expect(manualEggRemaining({ ...mega, stageAge: 24193 })).toBe(0);
    expect(tickFarm(save, rng).save.digimon[0].isEgg).toBe(false);
    const r = returnToEgg(save, 1, rng);
    expect(r.ok).toBe(true);
    expect(r.save.clock).toBe(save.clock);
    expect(r.save.nextUid).toBe(save.nextUid);
    expect(r.events).toEqual([{ type:'egg', uid:1, from:'워그레이몬', reason:'manual' }]);
    const egg = r.save.digimon[0];
    expect(egg).toMatchObject({ isEgg:true, uid:1, stageAge:0, eggs:mega.eggs+1, bond:0 });
    expect(egg.memory?.first[6]).toBe('워그레이몬');
    expect(mega.isEgg).toBe(false);
    expect(returnToEgg(r.save, 1, rng).ok).toBe(false);
    const natural = tickFarm({ ...save, digimon:[{ ...mega, stageAge:lifespanOf(mega) }] }, rng).save.digimon[0];
    expect(natural.isEgg).toBe(true);
    expect(egg.eggTraining).toEqual(natural.eggTraining);
  });
});

describe('유대(원본 +0x20)와 수명 연장(+0x4C)', () => {
  const mon = (uid: number, sp: string, patch: Partial<Digimon> = {}): Digimon => ({ ...newDigimon(uid, sp), hunger: 100, cage: '운동장', cageInstance: 'c1', trainDone: true, ...patch });
  const farm = (digimon: Digimon[], clock = 10 * 60 + 4) => ({ ...freshEggSave(0), clock, digimon }) as SaveData; // 짝수 분: 다음 1분이 사육 틱
  it('동거 몫: 같은 종 3, 같은 종족 2, 맞지 않는 성격·적대 종족 0, 그 밖 1. 정산은 누적 합 (0x21183C4~0x211848C)', () => {
    const a = mon(1, '아구몬', { personality: '솔직' });
    expect(mateBond(a, mon(2, '아구몬'))).toBe(3);
    const other = (sp: string) => mon(2, sp, { personality: '쿨' });
    const fam = (sp: string) => getSpecies(sp).family;
    const sameFamily = Object.values(SPECIES).find((x) => x.stage === 3 && x.id !== '아구몬' && x.family === fam('아구몬'))!.id;
    expect(mateBond(a, other(sameFamily))).toBe(2);
    const rival = Object.values(SPECIES).find((x) => x.stage === 3 && x.family === '짐승')!.id; // 아구몬(용)의 적대 종족
    expect(fam('아구몬')).toBe('용');
    expect(mateBond(a, other(rival))).toBe(0);
    const plain = Object.values(SPECIES).find((x) => x.stage === 3 && x.family === '물')!.id;
    expect(mateBond(a, other(plain))).toBe(1);
    expect(mateBond(a, mon(2, plain, { personality: '제멋대로' }))).toBe(0); // 솔직↔제멋대로
    const d = { ...a };
    settleMates(d, [mon(2, '아구몬'), mon(3, '아구몬')]);
    expect(d.bond).toBe(9); // 3 + 6
  });
  it('같은 케이지에 다른 디지몬이 있으면 720분이 넘을 때 정산하고, 혼자면 동거 시간이 준다', () => {
    const r = tickFarm(farm([mon(1, '아구몬', { mateMinutes: BOND.matePeriod }), mon(2, '아구몬', { mateMinutes: 10 })]), seeded(1)).save.digimon;
    expect(r[0]).toMatchObject({ mateMinutes: 0, bond: 3 });
    expect(r[1]).toMatchObject({ mateMinutes: 11 });
    expect(r[1].bond ?? 0).toBe(0);
    const alone = tickFarm(farm([mon(1, '아구몬', { mateMinutes: 10 })]), seeded(1)).save.digimon[0];
    expect(alone.mateMinutes).toBe(9);
  });
  it('같은 종류의 시설도 구분하고 알과 자기 자신은 동거 스트레스·전염에서 제외한다', () => {
    const a = mon(1, '아구몬', { personality: '제멋대로', sick: true, contagionMinutes: 10 });
    const b = mon(2, '아구몬', { personality: '솔직', contagionMinutes: 10 });
    const c = mon(3, '아구몬', { cageInstance: 'c2', mateMinutes: 20, contagionMinutes: 10 });
    const egg = mon(4, '아구몬', { cageInstance: 'c2', isEgg: true, sick: true, personality: '제멋대로' });
    const start = farm([a, b, c, egg]);
    const snapshot = structuredClone(start);
    const [one, two, three] = tickFarm(start, seeded(5)).save.digimon;
    expect(one.socialStress?.added).toBe(0);
    expect(one.contagionMinutes).toBe(9);
    expect(two.socialStress?.added).toBeGreaterThan(0);
    expect(two.contagionMinutes).toBe(11);
    expect(three.socialStress?.added).toBe(0);
    expect(three).toMatchObject({mateMinutes: 19, contagionMinutes: 9});
    expect(start).toEqual(snapshot);
  });
  it('병 전염: 병든 동거 디지몬 수 × 20% 확률로 4시간마다 스트레스 100 → 병 (0x2118514)', () => {
    const sick = mon(2, '아구몬', { sick: true });
    const hit = tickFarm(farm([mon(1, '아구몬', { contagionMinutes: CONTAGION.period }), sick]), () => 0.1).save.digimon[0];
    expect(hit).toMatchObject({ stress: 100, sick: true, contagionMinutes: 0 });
    expect(hit.bond ?? 0).toBe(0); // 유대 -5는 0 아래로 가지 않는다
    const miss = tickFarm(farm([mon(1, '아구몬', { contagionMinutes: CONTAGION.period, bond: 20 }), sick]), () => 0.5).save.digimon[0];
    expect(miss.sick).toBe(false);
    const none = tickFarm(farm([mon(1, '아구몬', { contagionMinutes: 5 }), mon(2, '아구몬')]), seeded(1)).save.digimon[0];
    expect(none.contagionMinutes).toBe(4);
  });
  it('스트레스 100으로 병이 나면 유대 -5, 약이 들으면 스트레스 0·유대 +2 (0x21187C0·0x2119A58)', () => {
    const s = tickFarm(farm([mon(1, '아구몬', { stress: 100, bond: 30 })]), seeded(1)).save;
    expect(s.digimon[0]).toMatchObject({ sick: true, bond: 25 });
    const c = cure(s, 1, () => 0).save.digimon[0];
    expect(c).toMatchObject({ sick: false, stress: 0, bond: 27 });
  });
  it('레벨 2 온천은 해당 시각에만 HP +60(레벨 ×3), 스트레스 -1(레벨 배율 없음), 유대 +1을 적용한다 (원작 값)', () => {
    const d = mon(1, '아구몬', { cage: '온천', cageInstance: 'h1', hpNow: 500, stress: 20, bond: 0 });
    d.stats = { ...d.stats, hp: 1000 };
    const at = (clock: number) => tickFarm({ ...farm([d], clock), cageLevels: { 온천: 2 } }, seeded(1)).save.digimon[0];
    expect(at(11 * 60 + 58)).toMatchObject({ hpNow: 500, stress: 20, bond: 0 });
    // 사육 틱 번호(시각/2)가 간격(틱)으로 나누어떨어질 때: 12:01(틱 360)
    expect(at(12 * 60)).toMatchObject({ hpNow: 560, stress: 19, bond: 1 });
  });
  it('훈련을 마치면 유대 +1, 마지막이 아닌 후보로 진화하면 +10이고 스트레스는 50까지만 이어진다', () => {
    const t = tickFarm(farm([mon(1, '아구몬', { trainDone: false, trainMinutes: 14 })]), seeded(1)).save.digimon[0];
    expect(t.bond).toBe(1);
    const champ = { ...farm([mon(1, '아구몬', { battles: 11, bond: 5, stress: 80 })]), titles: TITLES.slice(0, 8).map((x) => x.id) } as SaveData;
    const e = evaluateEvolutions(champ, seeded(1)).save.digimon[0];
    expect(e.speciesId).toBe('그레이몬');
    expect(e).toMatchObject({ bond: 15, stress: 50, lifeExtended: false });
  });
  it('피로는 없다: 새 디지몬에 칸이 없고, 옛 저장의 피로 값은 불러올 때 지운다 (형규 지정 2026-12-24)', () => {
    expect('fatigue' in newDigimon(1, '아구몬')).toBe(false);
    const old = { ...freshSave(0), digimon: [{ ...newDigimon(1, '아구몬'), fatigue: 97 } as Digimon] };
    expect('fatigue' in only(upgradeSave(JSON.parse(JSON.stringify(old))))).toBe(false);
  });
  it('사육장 화면을 떠나면 하던 훈련은 결과 없이 취소되고, 옮겨 놓아야 다시 훈련한다 (원본 훈련 진행은 사육장 배우에만 있음)', () => {
    const s = withMon(freshSave(0), { speciesId: '아구몬', cage: '운동장', cageInstance: 'c1', hunger: 100, trainDone: false, trainMinutes: 10 });
    const before = only(s).stats;
    const r = cancelTraining(s);
    expect(r.canceled).toEqual([1]);
    expect(only(r.save)).toMatchObject({ trainDone: true, trainMinutes: 0 });
    expect(only(r.save).stats).toEqual(before);
    expect(isTraining(only(r.save))).toBe(false);
    expect(cancelTraining(r.save).canceled).toEqual([]);
    // 다른 시설로 옮기면 다시 훈련한다
    expect(isTraining(relocate(only(r.save), '운동장', 'c2'))).toBe(true);
    // 기본 케이지에 있거나 이미 끝난 디지몬은 그대로
    expect(cancelTraining(withMon(freshSave(0), { cage: '기본 케이지' })).canceled).toEqual([]);
  });
  it('사육 틱은 게임 2분 — 나이·배고픔·똥 등 타이머는 짝수→홀수 분에만 오르고 밤에는 멈춘다 (overlay18 0x21217DC·0x2118218)', () => {
    expect(CARE_TICK_MINUTES).toBe(2);
    expect([1, 2, 3, 4, 5, 6].map((st) => (LIFE[st] * CARE_TICK_MINUTES) / 60)).toEqual([48, 192, 384, 576, 816, 1008]); // 낮 시간
    const day = withMon({ ...freshSave(0), clock: 9 * 60 }, { speciesId: '아구몬', stageAge: 10, hunger: 100, poopTimer: 0 });
    const one = tickFarm(day, seeded(1)).save, two = tickFarm(one, seeded(1)).save;
    expect([only(one).stageAge, only(two).stageAge]).toEqual([11, 11]);
    expect([only(one).poopTimer, only(two).poopTimer]).toEqual([1, 1]);
    expect(only(advance(day, 120, seeded(1)).save).stageAge).toBe(70);
    expect(only(endDay({ ...day, clock: 23 * 60 }, seeded(1)).save).stageAge).toBe(10 + NIGHT_AGE_TICKS);
    // 낮 16시간(7~23시) 기준 성숙기는 36일 = 한 해(32일)보다 길다
    expect((LIFE[4] * CARE_TICK_MINUTES) / (16 * 60)).toBe(36);
  });

  it('조건을 채웠지만 랭크에 막히면 수명 중에 한 번 다음 세대 길이로 늘어난다 (0x2116498)', () => {
    const r = tickFarm(farm([mon(1, '아구몬', { battles: 11 })]), seeded(1));
    expect(r.events).toContainEqual({ type: 'extended', uid: 1, name: '아구몬', reason: 'rank' });
    expect(r.save.digimon[0].lifeExtended).toBe(true);
    expect(lifespanOf(r.save.digimon[0])).toBe(LIFE[4]);
    // 늘어난 수명도 다하면 바로 디지에그화/로스트(하루 유예 없음)
    const end = tickFarm(farm([mon(1, '아구몬', { battles: 10, lifeExtended: true, stageAge: LIFE[4] - 1 })]), seeded(1));
    expect(end.events.map((e) => e.type)).toEqual(expect.arrayContaining(['blocked', 'egg']));
  });
  it('수명이 다할 때 진화할 곳이 없으면 유대 70 + 세대별 배틀 수(웹판, 원작 유대 50)일 때만 한 번 연장된다 (0x21168CC)', () => {
    expect(BOND.extend).toBe(70);
    const at = (patch: Partial<Digimon>) => tickFarm(farm([mon(1, '안드로몬', { stageAge: LIFE[5] - 1, battles: 36, ...patch }), mon(2, '아구몬', { cageInstance: 'c2' })]), seeded(1));
    const kept = at({ bond: 70 });
    expect(kept.events).toContainEqual({ type: 'extended', uid: 1, name: '안드로몬', reason: 'bond' });
    expect(lifespanOf(kept.save.digimon[0])).toBe(LIFE[6]);
    expect(at({ bond: 69 }).events.some((e) => e.type === 'egg' && e.uid === 1)).toBe(true);
    expect(at({ bond: 100, battles: 35 }).events.some((e) => e.type === 'egg' && e.uid === 1)).toBe(true); // 완전체는 배틀 36
    expect(at({ bond: 80, lifeExtended: true, stageAge: LIFE[6] - 1 }).events.some((e) => e.type === 'egg' && e.uid === 1)).toBe(true);
  });
});


import { RISE_SHOUT_SECONDS } from '../src/core/support-skills';
describe('원본 배틀 자력 기상·부활 SP',()=>{
  const setup=(sp=false)=>{
    const d={...newDigimon(1,sp?'파닥몬':'아구몬',()=>.5),personality:'쿨' as const};
    const s=createBattle([entrantOf(d),entrantOf(newDigimon(2,'아구몬',()=>.5))],[entrantOf(newDigimon(3,'아구몬',()=>.5))]);
    s.units[0].alive=false;s.units[0].hp=0;s.units[0].koBy=2;return s;
  };
  it('진입50/103·성공40/103 경계에서 실패하면 HP0을 유지한다',()=>{
    const s=setup(),u=s.units[0],ev:BattleEvent[]=[];
    expect(reviveSupport(s,u,ev,()=>50.5/103)).toBe(false);
    expect(reviveSupport(s,u,ev,()=>0)).toBe(true);
    s.t=310/60;tickRevival(s,u,ev,()=>40.5/103);
    expect(u.alive).toBe(false);expect(u.hp).toBe(0);expect(u.riseAt).toBeUndefined();expect(ev).toEqual([]);
  });
  it('부활α는103/103(항상)·90/103, 두 번째50/103·45/103이며 성공 때만TP를 쓴다',()=>{
    const s=setup(true),u=s.units[0],ev:BattleEvent[]=[];u.tp=100;
    expect(reviveSupport(s,u,ev,()=>.9999)).toBe(true);expect(u.tp).toBe(100); // 103 = 원작 난수(0~102) 어느 값이든 성공
    expect(reviveSupport(s,u,ev,()=>0)).toBe(false);
    s.t=310/60;tickRevival(s,u,ev,()=>89.5/103);expect(u.alive).toBe(true);expect(u.tp).toBe(95);
    u.alive=false;u.hp=0;expect(reviveSupport(s,u,ev,()=>50.5/103)).toBe(false);
    expect(reviveSupport(s,u,ev,()=>49.5/103)).toBe(true);
    s.t+=310/60;tickRevival(s,u,ev,()=>44.5/103);expect(u.alive).toBe(true);expect(u.tp).toBe(90);
    u.alive=false;u.hp=0;expect(reviveSupport(s,u,ev,()=>0)).toBe(false);
    expect(ev.filter(e=>e.type==='support')).toHaveLength(2);
  });
  it('TP가 비용과 같으면 일반 확률, 마지막 한 마리는 기상 불가',()=>{
    const s=setup(true),u=s.units[0],ev:BattleEvent[]=[];u.tp=5;
    expect(reviveSupport(s,u,ev,()=>50.5/103)).toBe(false);
    s.units[1].alive=false;s.units[1].hp=0;
    expect(reviveSupport(s,u,ev,()=>0)).toBe(false);
    s.units[2].cd=100;stepBattle(s,()=>0);expect(s.over).toBe(true);expect(s.winner).toBe(1);
  });
  it('실제 전투에서 다운 대기·부활·TP 차감과 재공격을 처리한다',()=>{
    const s=setup(true),u=s.units[0],ev:BattleEvent[]=[];
    s.units.forEach(a=>a.cd=100);const tp=u.tp;
    expect(reviveSupport(s,u,ev,()=>0)).toBe(true);
    for(let i=0;i<51;i++)stepBattle(s,()=>0);
    expect(u.alive).toBe(false);expect(s.over).toBe(false);
    const risen=stepBattle(s,()=>0);expect(u.alive).toBe(true);expect(u.tp).toBe(tp-5);
    expect(risen.some(e=>e.type==='revive')).toBe(true);expect(u.cd).toBeLessThan(2);
  });
});


it('일어난 디지몬은 외침 68프레임이 끝날 때까지 움직이지도 공격하지도 노려지지도 않는다 (원본 상태 20 0x2117314)',()=>{
  const d=(id:number)=>({...newDigimon(id,'아구몬',()=>.5),personality:'쿨' as const});
  const s=createBattle([entrantOf(d(1)),entrantOf(d(2))],[entrantOf(d(3))]),[u,ally,foe]=s.units,ev:BattleEvent[]=[];
  for(const x of s.units){x.hp=x.maxHp=1e6;}
  u.alive=false;u.hp=0;u.act=.3;u.cd=.5;u.riseAt=s.t;tickRevival(s,u,ev,()=>0);
  expect(u.alive).toBe(true);expect(u.act).toBe(0);expect(u.shoutUntil).toBeCloseTo(s.t+RISE_SHOUT_SECONDS);
  Object.assign(u,{x:240,y:150});Object.assign(foe,{x:250,y:150});Object.assign(ally,{x:400,y:150});
  const end=u.shoutUntil!,from={x:u.x,y:u.y},hp=u.hp;let early=0,late=0;
  for(let i=0;i<60;i++){const out=stepBattle(s,()=>.5);const mine=out.filter(e=>'from' in e&&e.from===u.id).length;
    if(s.t<end){early+=mine;expect({x:u.x,y:u.y}).toEqual(from);expect(u.hp).toBe(hp);expect(foe.target).not.toBe(u.id);}else late+=mine;}
  expect(early).toBe(0);expect(late).toBeGreaterThan(0);
});
it('남은 상대가 모두 외치는 중이면 멈춰 기다리고 배틀은 끝나지 않는다',()=>{
  const d=(id:number)=>({...newDigimon(id,'아구몬',()=>.5),personality:'쿨' as const});
  const s=createBattle([entrantOf(d(1))],[entrantOf(d(3))]);s.units[1].shoutUntil=1;
  for(let i=0;i<8;i++)expect(stepBattle(s,()=>.5).some(e=>(e.type as string)==='end')).toBe(false);
  expect(s.over).toBeFalsy();
});
it('부활β는30%·TP10, 적 팀도 동일한 자력 기상 규칙을 적용한다',()=>{
  const pair=Object.entries(supportTable.species).find(([,r])=>r.pairs.some(p=>p.includes(29)))!;
  const [species,row]=pair,index=row.pairs.findIndex(p=>p.includes(29));
  const personality=(index<2?row.personalities[index]:['솔직','쿨','열혈'].find(p=>!row.personalities.includes(p))) as Digimon['personality'];
  const d={...newDigimon(1,species,()=>.5),personality};
  const s=createBattle([entrantOf(newDigimon(2,'아구몬',()=>.5))],[entrantOf(d),entrantOf(newDigimon(3,'아구몬',()=>.5))]);
  const u=s.units[1],ev:BattleEvent[]=[];u.alive=false;u.hp=0;u.tp=100;u.maxHp=1000;
  expect(reviveSupport(s,u,ev,()=>0)).toBe(true);s.t=310/60;tickRevival(s,u,ev,()=>0);
  expect(u.hp).toBe(300);expect(u.tp).toBe(90);expect(ev[0]).toMatchObject({type:'support',skill:{id:29}});
});


it('실제 치명타 경로도 즉시 부활 대신 기상 대기를 예약한다',()=>{
  const ds=[1,2,3].map(uid=>newDigimon(uid,'아구몬',()=>.5));
  const s=createBattle(ds.slice(0,2).map(d=>entrantOf(d)),[entrantOf(ds[2])]);
  s.units.forEach(u=>u.cd=100);const victim=s.units[0],attacker=s.units[2];
  victim.hp=1;attacker.x=victim.x+10;attacker.y=victim.y;attacker.cd=0;attacker.stats={...attacker.stats,atk:99999};
  const ev=stepBattle(s,firstThen(.6,0));
  expect(ev.some(e=>e.type==='ko'&&e.id===victim.id)).toBe(true);
  expect(victim.alive).toBe(false);expect(victim.riseAt).toBeCloseTo(s.t+310/60);
  expect(s.over).toBe(false);expect(ev.some(e=>e.type==='revive')).toBe(false);
});

describe('혼자인 겁쟁이 · 좁은 케이지의 완전체 (원본 +0x1A8·+0x1B4)', () => {
  const mon = (uid: number, sp: string, patch: Partial<Digimon> = {}): Digimon => ({ ...newDigimon(uid, sp), hunger: 100, cage: '운동장', cageInstance: 'c1', trainDone: true, stress: 10, ...patch });
  const farm = (digimon: Digimon[]) => ({ ...freshEggSave(0), clock: 10 * 60 + 4, digimon }) as SaveData; // 짝수 분: 다음 1분이 사육 틱
  it('겁쟁이가 혼자 180분을 넘기면 스트레스 +1, 동거 디지몬이 있으면 시간이 준다', () => {
    const r = tickFarm(farm([mon(1, '아구몬', { personality: '겁쟁이', lonelyMinutes: GRUMBLE.after })]), seeded(1));
    expect(r.events).toContainEqual({ type: 'grumble', uid: 1, name: '아구몬', reason: 'lonely' });
    expect(r.save.digimon[0]).toMatchObject({ lonelyMinutes: 0 });
    expect(r.save.digimon[0].stress).toBeGreaterThan(10);
    const shared = tickFarm(farm([mon(1, '아구몬', { personality: '겁쟁이', lonelyMinutes: 50 }), mon(2, '아구몬')]), seeded(1)).save.digimon[0];
    expect(shared.lonelyMinutes).toBe(49);
    const bold = tickFarm(farm([mon(1, '아구몬', { personality: '대담', lonelyMinutes: GRUMBLE.after })]), seeded(1));
    expect(bold.events.some((e) => e.type === 'grumble')).toBe(false);
  });
  it('완전체·궁극체는 정원 2 이하 케이지에서 180분을 넘기면 스트레스 +1', () => {
    const r = tickFarm(farm([mon(1, '안드로몬', { cage: '공터', crampedMinutes: GRUMBLE.after })]), seeded(1));
    expect(r.events).toContainEqual({ type: 'grumble', uid: 1, name: '안드로몬', reason: 'cramped' });
    const wide = tickFarm(farm([mon(1, '안드로몬', { cage: '운동장', crampedMinutes: 30 })]), seeded(1)).save.digimon[0];
    expect(wide.crampedMinutes).toBe(29);
    const young = tickFarm(farm([mon(1, '아구몬', { cage: '공터', crampedMinutes: GRUMBLE.after })]), seeded(1));
    expect(young.events.some((e) => e.type === 'grumble')).toBe(false);
  });
});

describe('부화 (원본 overlay18 0x211FE44)', () => {
  const eggSave = (patch: Partial<Digimon> = {}) => ({ ...freshEggSave(0), digimon: [{ ...newDigimon(1, '깜몬'), isEgg: true, stageAge: 0, ...patch }] }) as SaveData;
  it('알은 60분이 지나면 부화한다', () => {
    expect(tickFarm(eggSave({ stageAge: EGG_MINUTES - 2 }), seeded(1)).save.digimon[0].isEgg).toBe(true);
    expect(tickFarm(eggSave({ stageAge: EGG_MINUTES - 1 }), seeded(1)).save.digimon[0].isEgg).toBe(false);
  });
  it('훈련 케이지에서는 알의 부화를 기다린 뒤 같은 자리에서 훈련한다', () => {
    const rng = () => 0.5;
    const initial = freshEggSave(0, rng);
    const egg = relocate(initial.digimon[0], '운동장', 'track');
    const saved = { ...initial, digimon: [egg] };
    expect(trainingBlocker(egg)).toMatch(/부화한 뒤/);
    expect(trainingBlocker(initial.digimon[0])).toBeNull();
    expect(completeTraining(saved, new Set([egg.uid]), rng).events).toEqual([]);
    const waiting = advance(saved, 15, rng).save.digimon[0];
    expect(waiting.eggTraining).toEqual(egg.eggTraining);
    expect(waiting.trainMinutes ?? 0).toBe(0);
    const hatched = tickFarm({ ...saved, digimon: [{ ...waiting, eggTaps: EGG_TAPS }] }, rng).save;
    expect(isTraining(hatched.digimon[0])).toBe(true);
    expect(completeTraining(hatched, new Set([egg.uid]), rng).events.some(e => e.type === 'trained')).toBe(true);
  });
  it('손으로 세 번 두드리면 다음 분에 바로 부화한다', () => {
    let s = eggSave();
    for (let i = 1; i <= EGG_TAPS; i++) {
      const r = pet(s, 1);
      expect(r.ok).toBe(true);
      s = r.save;
      expect(s.digimon[0].eggTaps).toBe(i);
    }
    const r = tickFarm(s, seeded(1));
    expect(r.events.some((e) => e.type === 'hatched')).toBe(true);
    expect(r.save.digimon[0]).toMatchObject({ isEgg: false, eggTaps: 0 });
    expect(tickFarm(eggSave({ eggTaps: 2 }), seeded(1)).save.digimon[0].isEgg).toBe(true);
  });
});

describe('디지에그화 보너스 (웹판 규칙, 형규 2026-12-03: 디지에그화 1번 = 지금 능력치의 0.25%)', () => {
  const rng = () => 0.5;
  it('횟수 × 0.25%, 100번이면 25%. 조그레스 몸은 짝과 큰 쪽', () => {
    expect(CEILING_BONUS).toEqual({ perEgg: 0.25, maxEggs: 100 });
    expect(eggBonusPercent({ eggs: 0 })).toBe(0);
    expect(eggBonusPercent({ eggs: 4 })).toBe(1);
    expect(eggBonusPercent({ eggs: 100 })).toBe(25);
    expect(eggBonusPercent({ eggs: 3, jogress: { partner: { eggs: 8 } } })).toBe(2);
  });
  it('훈련 상한은 그대로, 지금 능력치 × 보너스%를 늘 더한다 (많이 키울수록 더 받음)', () => {
    const b = statBounds('워그레이몬', 'atk');
    expect(digimonBounds({ eggs: 50 }, '워그레이몬', 'atk')).toEqual(b);
    expect(ceilingBonusAmount({ eggs: 100 }, '워그레이몬', 'atk', 269)).toBe(67);
    expect(ceilingBonusAmount({ eggs: 100 }, '워그레이몬', 'atk', 216)).toBe(54);
    expect(ceilingBonusAmount({ eggs: 100 }, '슬레이어드라몬', 'atk', 309)).toBe(77);
    expect(ceilingBonusAmount({ eggs: 100 }, '헤라크레스캅테리몬', 'hp', 6190)).toBe(1540); // 1547 → 10 단위
    expect(ceilingBonusAmount({ eggs: 10 }, 6, 'atk', 20)).toBe(0); // 알 프로필에는 없음
    const d = { ...newDigimon(1, '헤라크레스캅테리몬', rng), eggs: 40 };
    expect(effectiveStats(d).hp).toBe(d.stats.hp + Math.floor(Math.floor(d.stats.hp * 10 / 100) / 10) * 10);
    expect(entrantOf(d).stats).toEqual(effectiveStats(d));
  });
  it('강한 종·많이 키운 개체가 늘 더 받아 순서가 뒤집히지 않는다', () => {
    const top = (id: string, k: 'hp' | 'atk') => { const m = statBounds(id, k).max; return m + ceilingBonusAmount({ eggs: 100 }, id, k, m); };
    expect(top('브레이크드라몬', 'hp')).toBeGreaterThanOrEqual(top('헤라크레스캅테리몬', 'hp'));
    expect(top('슬레이어드라몬', 'atk')).toBeGreaterThan(top('워그레이몬', 'atk'));
  });
  it('훈련·진화는 원작 최고값에서 멈추고, 배틀 HP는 같은 비율로 늘었다 줄어든다', () => {
    const d = { ...newDigimon(1, '워그레이몬', rng), eggs: 40 };
    const max = statBounds('워그레이몬', 'atk').max;
    expect(evolvedStats({ ...d, stats: { ...d.stats, atk: max } }, '워그레이몬', 0, rng).atk).toBeLessThanOrEqual(max);
    const half = { ...d, hpNow: Math.round(d.stats.hp / 2) };
    const e = entrantOf(half), big = effectiveStats(half).hp;
    expect(e.hp).toBe(Math.round(half.hpNow * big / half.stats.hp));
    expect(applyBattleResult(half, true, false, rng, false, big).hpNow).toBe(half.stats.hp);
    expect(applyBattleResult(half, true, false, rng, false, Math.round(big / 2)).hpNow).toBe(Math.round(half.stats.hp / 2));
  });
  it('옛 저장: 예전 규칙으로 원작 최고를 넘긴 훈련은 원작 최고로 자르고 예전 보너스 칸은 지운다', () => {
    const saved = freshEggSave(0, rng);
    const d = { ...newDigimon(1, '워그레이몬', rng), potential: undefined, eggs: 8, ceilingBonus: { atk: 20 } };
    const max = statBounds('워그레이몬', 'atk').max;
    d.stats.atk = max + 9;
    const loaded = upgradeSave(JSON.parse(JSON.stringify({ ...saved, digimon: [d] })));
    expect(loaded.digimon[0].stats.atk).toBe(max);
    expect(loaded.digimon[0].ceilingBonus).toBeUndefined();
    expect(effectiveStats(loaded.digimon[0]).atk).toBe(max + Math.floor(max * 2 / 100));
  });
  it('수명이 다해 디지에그가 되면 횟수가 1 오르고 알 내부 능력치는 원작대로 계산된다', () => {
    const saved = freshEggSave(0, rng);
    const grown = { ...newDigimon(1, '워그레이몬', rng), eggs: 5, hpNow: 0, sick: true, dying: true, dyingMinutes: 1440 };
    grown.stats.atk = statBounds(grown.speciesId, 'atk').max;
    const egg = tickFarm({ ...saved, digimon: [grown] }, rng).save.digimon[0];
    expect(egg.isEgg).toBe(true);
    expect(egg.eggs).toBe(6);
    expect(eggBonusPercent(egg)).toBe(1.5);
    expect(egg.eggTraining?.stats).toEqual(evolvedStats(grown, 6, 6, rng));
  });
});

describe('통신 대전 팀 코드 (웹판, 2026-12-02)', () => {
  const mon = (uid: number, id: string, tactic: '일반' | '지원' | '특수' = '일반') => ({ ...newDigimon(uid, id, seeded(uid)), tactic });
  it('내 팀을 코드로 만들고 다시 읽으면 종·성격·작전·능력치·내성이 그대로다', () => {
    const team = [mon(1, '엑스브이몬', '특수'), mon(2, '스팅몬'), mon(3, '그레이몬', '지원')];
    team[0].protein = 2;
    const code = encodeLinkTeam(team, '형규');
    expect(code.startsWith(LINK_CODE_PREFIX)).toBe(true);
    expect(code.length).toBeLessThan(600);
    const read = decodeLinkTeam(`  보내 준 코드: ${code}\n`);
    if (!read.ok) throw new Error(read.error);
    expect(read.team.tamer).toBe('형규');
    expect(read.team.members.map((m) => [m.speciesId, m.personality, m.mode])).toEqual(team.map((d) => [d.speciesId, d.personality, d.tactic]));
    const entrants = linkEntrants(read.team);
    // 프로틴 공격 보정과 훈련 내성도 일반 배틀(entrantOf)과 같다
    expect(entrants[0].stats).toEqual(entrantOf(team[0]).stats);
    expect(entrants[2].resist).toEqual(entrantOf(team[2]).resist);
    expect(entrants.every((e) => e.hp === undefined)).toBe(true);
  });
  it('복사하다 글자가 바뀌거나 잘리면 알려 준다', () => {
    const code = encodeLinkTeam([mon(1, '아구몬')], '친구');
    expect(decodeLinkTeam(code.slice(0, -8))).toMatchObject({ ok: false });
    const flipped = code.replace(/.(?=\.[0-9a-z]{5}$)/, (c) => (c === 'A' ? 'B' : 'A'));
    expect(decodeLinkTeam(flipped)).toMatchObject({ ok: false, error: expect.stringContaining('바뀌었') });
    expect(decodeLinkTeam('안녕')).toMatchObject({ ok: false });
  });
  it('잠재력 S에 디지에그화 100번인 조그레스 궁극체도 코드로 보내면 능력치가 깎이지 않는다 (형규 질문 2026-12-19)', () => {
    const top = { ...mon(1, '오메가몬'), eggs: 100, potential: { hp: 1, tp: 1, atk: 1, def: 1, int: 1, spd: 1 } };
    top.stats = Object.fromEntries(STAT_KEYS.map((k) => [k, digimonBounds(top, top.speciesId, k).max])) as typeof top.stats;
    const read = decodeLinkTeam(encodeLinkTeam([top]));
    if (!read.ok) throw new Error(read.error);
    expect(linkEntrants(read.team)[0].stats).toEqual(entrantOf(top).stats);
    expect(effectiveStats(top).atk).toBe(506); // 오메가몬 공격 369 → 잠재력 S 405 → 디지에그화 100번 +25% 506
  });
  it('2마리 팀은 만들 수 없고, 고친 코드의 능력치는 종의 범위(+디지에그화 보너스 최대치)로 잘린다', () => {
    expect(decodeLinkTeam(encodeLinkTeam([mon(1, '아구몬'), mon(2, '팔몬')]))).toMatchObject({ ok: true }); // 친구 대표 팀은 1~3마리 (0.77.1)
    expect(() => encodeLinkTeam([1, 2, 3, 4].map((n) => mon(n, '아구몬')))).toThrow();
    const body = JSON.stringify([1, '해커', [['아구몬', 0, 0, 99999, 99999, 99999, 99999, 99999, 99999, 9999, 9999, 9999, 9999, 9999]]]);
    const fnv = (t: string) => { let h = 0x811c9dc5; for (const ch of new TextEncoder().encode(t)) h = Math.imul(h ^ ch, 0x01000193) >>> 0; return h.toString(36).padStart(7, '0').slice(-5); };
    const forged = `${LINK_CODE_PREFIX}${btoa(String.fromCharCode(...new TextEncoder().encode(body))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}.${fnv(body)}`;
    const read = decodeLinkTeam(forged);
    if (!read.ok) throw new Error(read.error);
    // 잠재력이 다 찬 최대값(종 최대 +10%) + 디지에그화 보너스 최대(25%) + 챔피언십 우승 보너스 최대(10%) + 등록 보너스 최대(10%) + 궁극체 이력 최대(5%)
    const hp = potentialCap(statBounds('아구몬', 'hp').max, 1, 'hp'), def = potentialCap(statBounds('아구몬', 'def').max, 1, 'def');
    expect(read.team.members[0].stats.hp).toBe(hp + Math.floor(Math.floor(hp * 50 / 100) / 10) * 10);
    expect(read.team.members[0].stats.def).toBe(def + Math.floor(def * 50 / 100));
  });
  it('내 쪽도 HP 가득으로 시작하고, 친구 팀과 끝까지 배틀이 돌아간다', () => {
    const mine = mon(1, '엑스브이몬');
    mine.hpNow = 1;
    expect(linkOwnEntrant(mine).hp).toBeUndefined();
    const read = decodeLinkTeam(encodeLinkTeam([mon(5, '스팅몬')], 'B'));
    if (!read.ok) throw new Error(read.error);
    const s = runBattle([linkOwnEntrant(mine)], linkEntrants(read.team), seeded(9));
    expect(s.over).toBe(true);
  });
});

describe('육성 용품 값·처음 가진 수·최대 수 (2026-12-05)', () => {
  it('프로틴 300·약 200은 원본 값, 고기 ×5 50·상처약 80은 웹판 값(형규 지정)', () => {
    const price = (id: string) => shopItems({ ...freshEggSave(0), bits: 99999 }).find((i) => i.id === id)!.price;
    expect([price('meat'), price('pill'), price('medicine'), price('salve')]).toEqual([50, 300, 200, 80]);
  });
  it('새 기록은 원본 처음 가진 수: 먹이 50·프로틴 10·약 10·상처약 10', () => {
    const s = freshEggSave(0);
    expect([s.meat, s.pills, s.medicine, s.salve]).toEqual([50, 10, 10, 10]);
    expect(START_CARE_ITEMS).toEqual({ meat: 50, pills: 10, medicine: 10, salve: 10 });
  });
  it('하나당 최대 300개: 넘게 되면 살 수 없고 비트도 그대로', () => {
    expect(CARE_ITEM_MAX).toBe(300);
    const base: SaveData = { ...freshEggSave(0), bits: 99999 };
    const find = (s: SaveData, id: string) => shopItems(s).find((i) => i.id === id)!;
    // 고기는 5개씩이라 296까지는 사고 297부터는 못 산다
    expect(buy({ ...base, meat: 295 }, find(base, 'meat')).save.meat).toBe(300);
    const over = buy({ ...base, meat: 296 }, find(base, 'meat'));
    expect(over.ok).toBe(false);
    expect([over.save.meat, over.save.bits]).toEqual([296, 99999]);
    expect(shopItemFull({ ...base, meat: 296 }, find(base, 'meat'))).toBe(true);
    for (const [id, key] of [['pill', 'pills'], ['medicine', 'medicine'], ['salve', 'salve'], ['bigmeat', 'bigMeat']] as const) {
      expect(buy({ ...base, [key]: 299 }, find(base, id)).save[key]).toBe(300);
      expect(buy({ ...base, [key]: 300 }, find(base, id)).ok).toBe(false);
    }
    // 이미 넘어 있던 옛 기록은 줄이지 않는다
    expect(addCareItem({ ...base, pills: 350 }, 'pills', 1).pills).toBe(350);
    expect(addCareItem({ ...base, pills: 298 }, 'pills', 5).pills).toBe(300);
  });
});

describe('상점 큰 고기 (웹판, 2026-12-02)', () => {
  it('상점에서 한 개 30비트(고기 2개분)에 사고, 바닥에 놓으면 고기 2개분 큰 고기가 되어 다 먹으면 재고가 맞게 줄어든다', () => {
    let save: SaveData = { ...freshEggSave(0), bits: 1000, meat: 1 };
    const item = shopItems(save).find((i) => i.id === 'bigmeat')!;
    expect(item.price).toBe(30);
    save = item.apply(item.apply(item.apply(save)));
    expect(save.bigMeat).toBe(3);
    const placed = placeBigMeat(save);
    expect(placed.ok).toBe(true);
    save = placed.save;
    expect([save.bigMeat, save.meat]).toEqual([2, 3]);
    let foods: readonly FloorFood[] = [{ kind: 'meat', gift: 'big', x: 100, y: 100 }];
    // 큰 고기가 예약한 고기 2개는 손에 든 고기 수에 안 잡힌다
    expect(availableFood(save, foods, 'meat')).toBe(1);
    const d = { ...newDigimon(1, '그레이몬', seeded(1)), hunger: 0 };
    save = { ...save, digimon: [d] };
    for (let i = 0; i < 40 && foods.length; i++) {
      save = { ...save, digimon: save.digimon.map((x) => ({ ...x, hunger: 0 })) };
      const r = biteFloorFood(save, foods, 1, 0);
      expect(r.ok).toBe(true);
      save = r.save; foods = r.foods;
    }
    expect(foods).toHaveLength(0);
    expect(save.meat).toBe(1); // 처음 고기 1개는 그대로, 큰 고기 2개분만 썼다
    expect(placeBigMeat({ ...save, bigMeat: 0 }).ok).toBe(false);
    expect(placeBigMeat({ ...save, bigMeat: undefined }).ok).toBe(false); // 옛 저장
  });
});

describe('행동 시간과 지능 대기 (원본 +0x24·+0x28, 2026-12-04)', () => {
  it('공격 뒤 행동 시간과 대기는 함께 줄고, 행동 시간이 남은 판단은 이동 행동이 된다 (0x02110F34·0x02119214)', () => {
    const e = { speciesId: '코로몬', stats: { hp: 10000, tp: 0, atk: 10, def: 10, int: 10, spd: 10 }, personality: '솔직' as const, mode: '일반' as const };
    const s = createBattle([e], [e]);
    const [a, b] = s.units;
    b.cd = 999; a.x = b.x; a.y = b.y; a.cd = 0;
    expect(stepBattle(s, () => 0.6).some((ev) => ev.type === 'hit' && ev.from === a.id)).toBe(true);
    expect(a.act).toBeCloseTo(actionSeconds(basicRecordOf('코로몬'), 10)); // 150프레임 = 2.5초
    expect(a.cd).toBeCloseTo(thinkSeconds(10)); // 90프레임 = 1.5초 (더하지 않는다)
    // 대기가 끝났지만 행동 시간이 남았다: 공격하지 않고 거리를 고른다
    a.cd = 0; a.act = 1; a.x = b.x; a.y = b.y;
    expect(stepBattle(s, () => 0.6).some((ev) => ev.type === 'hit' && ev.from === a.id)).toBe(false);
    expect(a.keep).toBeDefined(); expect(a.cd).toBeCloseTo(thinkSeconds(10));
    // 행동 시간이 끝나면 다음 판단에서 공격
    a.cd = 0; a.act = 0; a.x = b.x; a.y = b.y;
    expect(stepBattle(s, () => 0.6).some((ev) => ev.type === 'hit' && ev.from === a.id)).toBe(true);
  });
  it('지능: 강화 지속 최대 1.8배, 처음 15초 TP 예산 최대 20% (형규 지정 2026-12-19)', () => {
    expect(buffSeconds(10)).toBeCloseTo(15);
    expect(buffSeconds(400)).toBeCloseTo(27);
    expect(buffSeconds(200)).toBeGreaterThan(15); expect(buffSeconds(200)).toBeLessThan(27);
    // 처음 15초: 원작 특수·일반 0%, 지원 10% → 지능 400이면 20%
    expect(tpBudget('특수', 100, 100, 0)).toBe(0);
    expect(tpBudget('특수', 100, 100, 0, 400)).toBe(20);
    expect(tpBudget('일반', 100, 100, 5, 400)).toBe(20);
    expect(tpBudget('지원', 100, 100, 0, 10)).toBe(10);
    expect(tpBudget('지원', 100, 100, 0, 400)).toBe(20);
    expect(tpBudget('특수', 100, 100, 0, 200)).toBeGreaterThan(0);
    // 15초부터는 원작 표 그대로
    expect(tpBudget('특수', 100, 100, 15, 400)).toBe(40);
    expect(tpBudget('일반', 100, 100, 15, 400)).toBe(15);
  });
  it('공격 속도는 민첩만 정한다 (형규 지정 2026-12-19): 행동 시간이 끝나는 프레임에 대기가 남아 있어도 바로 다음 행동을 정한다', () => {
    const e = { speciesId: '코로몬', stats: { hp: 10000, tp: 0, atk: 10, def: 10, int: 10, spd: 10 }, personality: '솔직' as const, mode: '일반' as const };
    const s = createBattle([e], [e]);
    const [a, b] = s.units;
    b.cd = 999; a.x = b.x; a.y = b.y;
    a.act = 0.001; a.cd = 1.2; // 지능 대기는 아직 1.2초 남았지만 행동 시간이 이번 프레임에 끝난다
    expect(stepBattle(s, () => 0.6).some((ev) => ev.type === 'hit' && ev.from === a.id)).toBe(true);
    // 지능이 달라도 공격 간격(같은 민첩) = 행동 시간: 지능 10과 400의 1분 공격 수가 같다
    const count = (int: number) => {
      const f = { ...e, stats: { ...e.stats, int } };
      const t = createBattle([f], [{ ...e, stats: { ...e.stats, atk: 1 } }]);
      const [x, y] = t.units; y.cd = 1e9; let hits = 0;
      for (let i = 0; i < 60 * 60; i++) { x.x = y.x; x.y = y.y; hits += stepBattle(t, () => 0.6).filter((ev) => ev.type === 'hit' && ev.from === x.id).length; }
      return hits;
    };
    expect(count(10)).toBeGreaterThan(10);
    expect(count(400)).toBe(count(10));
  });
});

describe('배틀 원본 마무리 (2026-12-02)', () => {
  const unit = (team: 0 | 1, hp: number, maxHp = 100) => ({ team, hp, maxHp });
  it('승패: HP가 남은 수가 많은 편 → 같으면 HP 비율 합 → 같으면 무승부 (0x021115FC)', () => {
    expect(judgeWinner({ units: [unit(0, 5), unit(0, 0), unit(1, 90), unit(1, 0)] as never })).toBe(1); // 1:1이면 HP 비율
    expect(judgeWinner({ units: [unit(0, 5), unit(0, 1), unit(1, 100), unit(1, 0)] as never })).toBe(0); // 남은 수 2:1
    expect(judgeWinner({ units: [unit(0, 50), unit(1, 60)] as never })).toBe(1);
    expect(judgeWinner({ units: [unit(0, 50), unit(1, 100, 200)] as never })).toBeNull();
  });
  it('필살기는 근접 목록(첫 값 아래) → 원거리 목록 순서로 하나를 고른 뒤 TP를 검사한다 (0x02119224)', () => {
    // 아구몬은 원거리 기술만 있다: 첫 값 아래여도 원거리에서 고른다
    expect(pickSpecial('아구몬', 0, 32, 99, () => 0)?.name).toBe('헤비 플레임');
    expect(pickSpecial('아구몬', 0, 32, 99, () => 1.5 / 103)?.name).toBe('헤비 버너');
    // 고른 기술이 예산을 넘으면 다시 고르지 않고 null (일반 공격으로)
    expect(pickSpecial('아구몬', 0, 32, 10, () => 1.5 / 103)).toBeNull();
    expect(pickSpecial('아구몬', 0, 32, 7, () => 0)?.name).toBe('헤비 플레임');
  });
  it('이동 속도는 종 속도 배율 × 난수 배율 × 달리기 2배 (민첩과 무관, 0x02117B34)', () => {
    const run = (speciesId: string, spd: number) => {
      const st = createBattle([{ speciesId, stats: { hp: 999, tp: 0, atk: 1, def: 1, int: 1, spd }, personality: '솔직', mode: '일반' }],
        [{ speciesId: '아구몬', stats: { hp: 999, tp: 0, atk: 1, def: 1, int: 1, spd: 1 }, personality: '솔직', mode: '일반' }]);
      st.units[0].x = 40; st.units[1].x = 440; st.units[0].y = st.units[1].y = 120; st.units[0].cd = 99; st.units[1].cd = 99;
      st.units[0].keep = { dist: 10, tol: 1 };
      const x0 = st.units[0].x; stepBattle(st, () => 0.5); return Math.hypot(st.units[0].x - x0, st.units[0].y - 120);
    };
    expect(run('아구몬', 1)).toBeCloseTo(run('아구몬', 300), 6);
    expect(originalSpecies('워그레이몬')!.speed).not.toBe(originalSpecies('코로몬')!.speed);
  });
  it('상태 글은 원작 배틀 글 (#1830~#1842)', () => {
    expect(STATUS_TEXT.분노).toBe('(은)는 분노에 불타고 있다!');
    expect(Object.keys(STATUS_TEXT)).toHaveLength(13);
  });
});

describe('조그레스 (웹판, docs/jogress.md)', () => {
  const pairSave = (rank = 5): SaveData => {
    const base = freshEggSave(0);
    const xv = { ...newDigimon(10, '엑스브이몬', () => 0.5), personality: '열혈' as const, cage: '조그레스 케이지', cageInstance: 'j1', bond: 92, memory: { first: { 4: '엑스브이몬' }, second: {} } };
    const st = { ...newDigimon(11, '스팅몬', () => 0.5), personality: '쿨' as const, cage: '조그레스 케이지', cageInstance: 'j1', bond: 90, eggs: 30 };
    return { ...base, titles: rankUp(rank), cages: [...base.cages, '조그레스 케이지'], digimon: [xv, st], nextUid: 20 };
  };
  it('조합 표·케이지: 파일드라몬 = 엑스브이몬 + 스팅몬, 조그레스 케이지는 정원 2·예선 우승부터 500,000 ฿ (2026-12-30)', () => {
    expect(jogressResult('스팅몬', '엑스브이몬')).toBe('파일드라몬');
    expect(jogressResult('엑스브이몬', '브이드라몬')).toBeNull();
    expect(getCage('조그레스 케이지')).toMatchObject({ capacity: 2, jogress: true });
    const sold = (s: SaveData) => shopItems(s).some((i) => i.id === 'cage:조그레스 케이지' && i.price === 500_000 && i.available(s));
    expect(sold({ ...freshEggSave(0), titles: rankUp(8) })).toBe(false);
    expect(sold({ ...freshEggSave(0), titles: rankUp(5), champion: true })).toBe(true);
    expect(sold({ ...freshEggSave(0), titles: rankUp(5), qualifiedYear: 2 })).toBe(true);
    expect(getSpecies('파일드라몬').stage).toBe(5);
    expect(statBounds('파일드라몬', 'atk')).toEqual({ min: 162, max: 251 }); // 상위 특기: 16칸 → 21칸 (2026-12-14)
  });
  it('짝이 같은 조그레스 케이지에 있어야 하고, 랭크 한도를 넘으면 막힌다', () => {
    expect(jogressPairs(pairSave())).toEqual([{ cage: 'j1', uids: [10, 11], result: '파일드라몬', bond: [92, 90] }]);
    const apart = pairSave(); apart.digimon[1] = { ...apart.digimon[1], cageInstance: 'j2' };
    expect(jogressPairs(apart)).toEqual([]);
    expect(jogressPairs(pairSave(1))[0].blocked).toBe('rank');
  });
  it('조그레스 조건 (2026-12-30): 둘 다 유대 90 이상', () => {
    const low = pairSave(); low.digimon[1] = { ...low.digimon[1], bond: 89 };
    expect(jogressPairs(low)[0]).toMatchObject({ blocked: 'bond', bond: [92, 89] });
    expect(jogress(low, 10, 11, () => 0.5)).toMatchObject({ ok: false });
    expect(jogressPairs(pairSave())[0].blocked).toBeUndefined();
  });
  it('몸은 먼저 넣은 쪽: 능력치는 (부모별 큰 값) 평균 × 1.15와 강한 부모 중 큰 쪽, 보너스는 디지에그화 횟수가 많은 쪽, 짝은 몸 안에 보관', () => {
    const s = pairSave();
    const r = jogress(s, 10, 11, () => 0.5);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.save.digimon).toHaveLength(1);
    const p = r.save.digimon[0];
    expect(p).toMatchObject({ uid: 10, speciesId: '파일드라몬', personality: '열혈', bond: 92 });
    expect(p.jogress?.partner).toMatchObject({ uid: 11, speciesId: '스팅몬', personality: '쿨' });
    expect(eggBonusPercent(p)).toBe(7.5); // 몸 0번, 짝 30번 → 30 × 0.25%
    for (const k of STAT_KEYS) {
      expect(p.stats[k]).toBeGreaterThanOrEqual(statBounds('파일드라몬', k).min);
      expect(p.stats[k]).toBeGreaterThanOrEqual(Math.max(s.digimon[0].stats[k], s.digimon[1].stats[k]));
    }
    expect(p.memory?.first[4]).toBe('엑스브이몬'); // 기억은 재료 세대까지, 조그레스 종은 적지 않음
    expect(remember(p)).toEqual(p.memory);
    expect(r.save.seen).toContain('파일드라몬');
  });
  it('수명이 다하면 몸과 짝이 각자 알로 돌아가 알 2개가 된다 (짝 알은 새 uid)', () => {
    const r = jogress(pairSave(), 10, 11, () => 0.5);
    if (!r.ok) throw new Error(r.reason);
    const p = r.save.digimon[0];
    const old = { ...r.save, digimon: [{ ...p, stageAge: 10 ** 7, bond: 0 }] };
    const after = tickFarm(old, () => 0.5).save;
    expect(after.digimon.map((d) => [d.uid, d.isEgg, d.personality])).toEqual([[10, true, '열혈'], [20, true, '쿨']]);
    expect(after.nextUid).toBe(21);
    expect(after.digimon.every((d) => !d.jogress && !d.pendingEgg)).toBe(true);
    expect(after.digimon.map((d) => d.eggs)).toEqual([1, 31]); // 각자 횟수에서 1 오름
  });
  it('수명 끝 알 2개: 짝 알도 몸처럼 조그레스 전 자기 모습을 기억한다 (조그레스 종은 적지 않음)', () => {
    const r = jogress(pairSave(), 10, 11, () => 0.5);
    if (!r.ok) throw new Error(r.reason);
    const p = r.save.digimon[0];
    const after = tickFarm({ ...r.save, digimon: [{ ...p, stageAge: 10 ** 7, bond: 0 }] }, () => 0.5).save;
    expect(after.digimon.map((d) => d.memory?.first[4])).toEqual(['엑스브이몬', '스팅몬']);
    expect(JSON.stringify(after.digimon.map((d) => d.memory))).not.toContain('파일드라몬');
    // 궁극체 조그레스: 두 알 모두 궁극체 칸에 각자 재료(워그레이몬·메탈가루몬)를 기억
    const base = freshEggSave(0);
    const war = { ...newDigimon(10, '워그레이몬', () => 0.5), cage: '조그레스 케이지', bond: 95, cageInstance: 'j1' };
    const metal = { ...newDigimon(11, '메탈가루몬', () => 0.5), cage: '조그레스 케이지', bond: 95, cageInstance: 'j1', memory: { first: { 6: '피에몬' }, second: {} } };
    const omega = jogress({ ...base, titles: rankUp(7), cages: [...base.cages, '조그레스 케이지'], digimon: [war, metal], nextUid: 20 }, 10, 11, () => 0.5);
    if (!omega.ok) throw new Error(omega.reason);
    const o = omega.save.digimon[0];
    const eggs = tickFarm({ ...omega.save, digimon: [{ ...o, stageAge: 10 ** 7, bond: 0 }] }, () => 0.5).save.digimon;
    expect(eggs.map((d) => [d.isEgg, d.memory?.first[6]])).toEqual([[true, '워그레이몬'], [true, '메탈가루몬']]);
    expect(eggs[1].memory?.second[6]).toBe('피에몬'); // 짝이 전에 기억하던 모습은 둘째 칸으로 밀림 (원작 기억 규칙)
    const manual = returnToEgg({ ...omega.save, digimon:[{ ...o, stageAge:24192 }] }, o.uid, () => 0.5);
    expect(manual.save.digimon.map(d => [d.uid,d.isEgg,d.memory?.first[6],d.pendingEgg]))
      .toEqual([[o.uid,true,'워그레이몬',undefined],[omega.save.nextUid,true,'메탈가루몬',undefined]]);
    expect(manual.save.nextUid).toBe(omega.save.nextUid+1);
    expect(manual.events).toHaveLength(2);
    expect(manual.save.digimon.map(d=>d.eggs)).toEqual(eggs.map(d=>d.eggs));
    expect(JSON.stringify(eggs.map((d) => d.memory))).not.toContain('오메가몬');
  });
  it('파일드라몬 → 황제드라몬: 파이터 모드 (용100+백신60+성50+배틀20+승률60+에그2, 형규 지정), 사이버드라몬은 황제드라몬 대신 파워드라몬', () => {
    expect(getSpecies('파일드라몬').evos.map((e) => e.to)).toEqual(['황제드라몬']);
    expect(getSpecies('사이버드라몬').evos.map((e) => e.to)).toEqual(['파워드라몬', '블랙워그레이몬']);
    const grow = (set: (d: Digimon) => void) => {
      const rng = seeded(3);
      const save = { ...freshEggSave(0), digimon: [newDigimon(1, '파일드라몬', rng)], champion: true };
      const d = save.digimon[0];
      d.stageAge = 60;
      Object.assign(d.ap, { 용: 100, 백신: 60, 성: 50 });
      d.battles = 38; d.wins = 23; d.eggs = 2; // 배틀20 + 웹판 18
      set(d);
      const e = evaluateEvolutions(save, rng).events.find((ev) => ev.type === 'evolved');
      return e && 'to' in e ? e.to : undefined;
    };
    expect(grow(() => {})).toBe('황제드라몬');
    expect(grow((d) => { d.wins = 22; })).toBeUndefined(); // 승률 58% < 60%
    expect(grow((d) => { d.ap.용 = 99; })).toBeUndefined();
    expect(grow((d) => { d.ap.백신 = 59; })).toBeUndefined();
    expect(grow((d) => { d.ap.성 = 49; })).toBeUndefined();
    expect(grow((d) => { d.battles = 37; })).toBeUndefined();
    expect(grow((d) => { d.eggs = 1; })).toBeUndefined();
    // 사이버드라몬 → 파워드라몬: 기계60+바이러스60+배틀18+에그1+승률50 (형규 지정 2026-12-03)
    const cyber = (set: (d: Digimon) => void) => {
      const rng = seeded(4);
      const save = { ...freshEggSave(0), digimon: [newDigimon(1, '사이버드라몬', rng)], champion: true };
      const d = save.digimon[0];
      d.stageAge = 60;
      Object.assign(d.ap, { 기계: 60, 바이러스: 60 });
      d.battles = 36; d.wins = 18; d.eggs = 1; // 배틀18 + 웹판 18
      set(d);
      const e = evaluateEvolutions(save, rng).events.find((ev) => ev.type === 'evolved');
      return e && 'to' in e ? e.to : undefined;
    };
    expect(cyber(() => {})).toBe('파워드라몬');
    expect(cyber((d) => { d.wins = 17; })).toBeUndefined();
    expect(cyber((d) => { d.eggs = 0; })).toBeUndefined();
    expect(cyber((d) => { d.ap.기계 = 59; })).toBeUndefined();
    expect(cyber((d) => { d.eggs = 0; d.ap.용 = 65; d.resistTrained = { 열: 20 }; })).toBe('블랙워그레이몬'); // 바이러스50+용65+열 훈련20+배틀18
    expect(cyber((d) => { d.ap.용 = 65; d.resistTrained = { 열: 20 }; })).toBe('파워드라몬'); // 둘 다 채우면 파워드라몬이 먼저
    expect(battleSkills('파일드라몬').map((k) => [k.name, k.rangeType])).toEqual([['에스그리마', 'melee'], ['데스페라도 블래스터', 'ranged']]);
  });
  it('실피드몬 = 아큐라몬 + 가트몬 (완전체·새·데이터), 실피드몬 → 발키리몬 (새50+배틀12)', () => {
    expect(jogressResult('가트몬', '아큐라몬')).toBe('실피드몬');
    expect(getSpecies('실피드몬')).toMatchObject({ stage: 5, family: '새', attr: '데이터' });
    expect(statBounds('실피드몬', 'spd').max).toBeGreaterThan(statBounds('가루다몬', 'spd').max);
    expect(getSpecies('실피드몬').evos.map((e) => e.to)).toEqual(['발키리몬']);
    expect(battleSkills('실피드몬').map((k) => [k.name, k.rangeType])).toEqual([['듀얼 소닉', 'melee'], ['탑건', 'ranged']]);
    const base = freshEggSave(0);
    const aq = { ...newDigimon(10, '아큐라몬', () => 0.5), cage: '조그레스 케이지', bond: 95, cageInstance: 'j1' };
    const tail = { ...newDigimon(11, '가트몬', () => 0.5), cage: '조그레스 케이지', bond: 95, cageInstance: 'j1' };
    const save = { ...base, titles: rankUp(5), cages: [...base.cages, '조그레스 케이지'], digimon: [aq, tail], nextUid: 20 };
    expect(jogressPairs(save)).toMatchObject([{ cage: 'j1', uids: [10, 11], result: '실피드몬' }]);
    const r = jogress(save, 10, 11, () => 0.5);
    expect(r.ok && r.save.digimon[0].speciesId).toBe('실피드몬');
  });
  it('토우몬 = 황금아르마몬 + 엔젤몬 (완전체·성·프리), 바이킹몬(물110+성30) · 세인트가르고몬(성90) 두 갈래 (2026-12-14, 수치 2027-01-01)', () => {
    expect(jogressResult('엔젤몬', '황금아르마몬')).toBe('토우몬');
    expect(getSpecies('토우몬')).toMatchObject({ stage: 5, family: '성', attr: '프리' });
    // 하위 탱커형: 특기 HP·방어가 19칸, 약점 민첩 16칸 (2026-12-14 등급표)
    expect(statBounds('토우몬', 'def')).toEqual({ min: 132, max: 215 });
    expect(statBounds('토우몬', 'hp').max).toBeGreaterThan(statBounds('토우몬', 'atk').max * 10);
    expect(statBounds('토우몬', 'spd').max).toBeLessThan(statBounds('토우몬', 'atk').max);
    expect(getSpecies('토우몬').evos.map((e) => e.to)).toEqual(['바이킹몬', '세인트가르고몬']);
    expect(battleSkills('토우몬').map((k) => [k.name, k.rangeType])).toEqual([['니기미타마', 'ranged'], ['아라미타마', 'ranged']]);
    const evo = (edit: (d: Digimon) => void) => {
      const d = { ...newDigimon(30, '토우몬', () => 0.5), battles: 36, wins: 18 };
      edit(d);
      return getSpecies('토우몬').evos.find((e) => meets(d, e.cond))?.to;
    };
    expect(evo(() => {})).toBeUndefined();
    expect(evo((d) => { d.ap.성 = 90; })).toBe('세인트가르고몬');
    expect(evo((d) => { d.ap.물 = 110; d.ap.성 = 30; })).toBe('바이킹몬');
    expect(evo((d) => { d.ap.물 = 110; d.ap.성 = 90; })).toBe('바이킹몬'); // 둘 다 채우면 위 갈래가 먼저
    expect(evo((d) => { d.ap.성 = 90; d.wins = 8; })).toBeUndefined(); // 승률 50% 미만
    const base = freshEggSave(0);
    const an = { ...newDigimon(10, '황금아르마몬', () => 0.5), cage: '조그레스 케이지', bond: 95, cageInstance: 'j1' };
    const ag = { ...newDigimon(11, '엔젤몬', () => 0.5), cage: '조그레스 케이지', bond: 95, cageInstance: 'j1' };
    const save = { ...base, titles: rankUp(5), cages: [...base.cages, '조그레스 케이지'], digimon: [an, ag], nextUid: 20 };
    expect(jogressPairs(save)).toMatchObject([{ cage: 'j1', uids: [10, 11], result: '토우몬' }]);
    const r = jogress(save, 10, 11, () => 0.5);
    expect(r.ok && r.save.digimon[0].speciesId).toBe('토우몬');
  });
  it('조그레스 완전체가 일반 궁극체로 진화해도 짝은 따라가고, 수명 끝에 알 2개 (형규 확정 2026-12-14)', () => {
    const base = freshEggSave(0);
    const x = { ...newDigimon(10, '황금아르마몬', () => 0.5), cage: '조그레스 케이지', bond: 95, cageInstance: 'j1' };
    const y = { ...newDigimon(11, '엔젤몬', () => 0.5), cage: '조그레스 케이지', bond: 95, cageInstance: 'j1' };
    let save: SaveData = { ...base, champion: true, cages: [...base.cages, '조그레스 케이지'], digimon: [x, y], nextUid: 20 };
    const j = jogress(save, 10, 11, () => 0.5);
    if (!j.ok) throw new Error(j.reason);
    save = j.save;
    save.digimon[0] = { ...save.digimon[0], battles: 36, wins: 18, ap: { ...save.digimon[0].ap, 성: 90 } };
    const r = evaluateEvolutions(save, () => 0.5);
    expect(r.save.digimon).toHaveLength(1);
    expect(r.save.digimon[0].speciesId).toBe('세인트가르고몬');
    expect(r.save.digimon[0].jogress?.partner.speciesId).toBe('엔젤몬');
  });
  it('궁극체 조그레스: 오메가몬 = 워그레이몬 + 메탈가루몬, 엑자몬 = 슬레이어드라몬 + 브레이크드라몬 (곡선 27번 칸까지)', () => {
    expect(jogressResult('메탈가루몬', '워그레이몬')).toBe('오메가몬');
    expect(jogressResult('브레이크드라몬', '슬레이어드라몬')).toBe('엑자몬');
    expect(jogressResult('메탈가루몬(흑)', '워그레이몬')).toBeNull();
    expect(getSpecies('오메가몬')).toMatchObject({ stage: 6, family: '성', attr: '백신' });
    expect(getSpecies('엑자몬')).toMatchObject({ stage: 6, family: '용', attr: '데이터' });
    for (const id of ['오메가몬', '엑자몬']) {
      expect(getSpecies(id).evos).toEqual([]);
      // 특기 공격은 조그레스 확장 끝(370) 바로 아래, 원작 궁극체 최고(슬레이어드라몬)보다 위 (2026-12-14 등급표: 상위 특기 27칸)
      expect(statBounds(id, 'atk').max).toBe(369);
      expect(statBounds(id, 'atk').max).toBeGreaterThan(statBounds('슬레이어드라몬', 'atk').max);
      expect(statBounds(id, 'atk').min).toBeLessThanOrEqual(statBounds('슬레이어드라몬', 'atk').min);
    }
    expect(statBounds('엑자몬', 'hp').max).toBe(7390); // 엑자몬 특기 HP
    expect(statBounds('오메가몬', 'hp').max).toBe(6990); // 오메가몬 보통 HP 26칸
    expect(battleSkills('오메가몬').map((k) => [k.name, k.rangeType])).toEqual([['그레이 소드', 'melee'], ['가루루 캐논', 'ranged']]);
    expect(battleSkills('엑자몬').map((k) => [k.name, k.rangeType])).toEqual([['아발론즈 게이트', 'melee'], ['펜드라건즈 글로리', 'ranged']]);
    const base = freshEggSave(0);
    const war = { ...newDigimon(10, '워그레이몬', () => 0.5), cage: '조그레스 케이지', bond: 95, cageInstance: 'j1' };
    const metal = { ...newDigimon(11, '메탈가루몬', () => 0.5), cage: '조그레스 케이지', bond: 95, cageInstance: 'j1' };
    const save = { ...base, titles: rankUp(5), cages: [...base.cages, '조그레스 케이지'], digimon: [war, metal], nextUid: 20 };
    // 궁극체는 랭크 7부터 (원작 랭크 표)
    expect(jogressPairs(save)).toMatchObject([{ cage: 'j1', uids: [10, 11], result: '오메가몬', blocked: 'rank' }]);
    save.titles = rankUp(7);
    expect(jogressPairs(save)).toMatchObject([{ cage: 'j1', uids: [10, 11], result: '오메가몬' }]);
    const r = jogress(save, 10, 11, () => 0.5);
    expect(r.ok && r.save.digimon[0].speciesId).toBe('오메가몬');
  });
});

describe('사냥터 계절 날씨 (원본 arm9 0x020C9FBC)', () => {
  it('사냥터·밤낮·계절 칸을 원본 표에서 읽는다', () => {
    expect(huntWeatherCell('다이나 초원', 0, false)).toEqual({ kind: 'wind', chance: 30, light: 0x7fff });
    expect(huntWeatherCell('다이나 초원', 3, true)).toEqual({ kind: 'mist', chance: 50, light: 0x7e54 });
    expect(huntWeatherCell('눈의 왕국', 3, false)?.kind).toBe('snowstome');
    expect(huntWeatherCell('용암지대', 1, false)).toMatchObject({ kind: 'spark', chance: 90 });
    // 실내 사냥터도 밤 기록이 따로 있다 (지도 그림은 낮과 같음)
    expect(huntWeatherCell('기계 공장', 3, true)?.kind).toBe('mist');
    expect(huntWeatherCell('없는 곳', 0, false)).toBeNull();
  });
  it('0~102 난수가 확률보다 작을 때만 날씨가 생긴다', () => {
    expect(HUNT_WEATHER_ROLL).toBe(103);
    expect(rollHuntWeather('다이나 초원', 0, false, () => 29.5 / 103)).toBe('wind');
    expect(rollHuntWeather('다이나 초원', 0, false, () => 30.5 / 103)).toBeNull();
    // 확률 100이어도 난수 100~102면 생기지 않는다
    expect(rollHuntWeather('눈의 왕국', 3, false, () => 101.5 / 103)).toBeNull();
    expect(rollHuntWeather('눈의 왕국', 3, false, () => 99 / 103)).toBe('snowstome');
  });
});

describe('배틀 맞은 쪽 반응 번호 (원본 overlay19 0x02118904)', () => {
  it('피해 0이면 13, 기술 기록 +0x14로 날려 보내기 종류를 고른다', () => {
    expect(hitReaction(59, 0, false)).toBe(13); // 아구몬 일반 공격이 막힘
    expect(hitReaction(59, 30, false)).toBe(0); // 보통 피격(원본 난수 1·2 = 화면이 5·6번 동작 중 고름)
    expect(hitReaction(59, 30, true)).toBe(5); // 쓰러지면 날아감
    expect(hitReaction(60, 30, false)).toBe(7); // 헤비 플레임(+0x14 = 6): 띄우기
    expect(hitReaction(60, 30, true)).toBe(5);
    expect(hitReaction(32, 30, true)).toBe(8); // +0x14 = 2
    expect(hitReaction(72, 30, true)).toBe(9); // 3
    expect(hitReaction(192, 30, false)).toBe(10); // 4
    expect(hitReaction(136, 30, false)).toBe(3); // 10
    expect(hitReaction(479, 30, false)).toBe(4); // 11
    expect(hitReaction(1, 30, false)).toBe(6); // 12
  });
  it('반응 계획은 원본 반응 상태를 프레임마다 돌린 결과다', () => {
    const sum = (p: { move: number }[]) => p.reduce((n, f) => n + f.move, 0);
    // 보통 피격: 속도 8에서 프레임마다 0x0D9A/4096배, 0x19A/4096 이하가 되면 끝
    const normal = reactionPlan(0, 5);
    expect(normal.every((f) => f.seq === 5 && f.h === 0)).toBe(true);
    expect(normal[0].move).toBe(8);
    expect(sum(normal)).toBeGreaterThan(50); expect(sum(normal)).toBeLessThan(54);
    // 막음: 34번, 속도 8·감속 0x08CD로 짧게 밀린 뒤 30프레임까지 기다림
    const guard = reactionPlan(13);
    expect(guard.every((f) => f.seq === 34)).toBe(true);
    expect(guard.length).toBe(32); expect(sum(guard)).toBeLessThan(20);
    // 날아감: 37번으로 떴다가 땅에 닿으면 15번으로 누워 미끄러짐
    const fly = reactionPlan(3);
    expect(fly[0].seq).toBe(37); expect(Math.max(...fly.map((f) => f.h))).toBeGreaterThan(2);
    expect(fly.at(-1)!.seq).toBe(15); expect(fly.at(-1)!.h).toBe(0);
    // 흔들림: 6번, 높이 2에서 36프레임(2프레임마다 ±1) 뒤 날아감
    const shake = reactionPlan(9);
    expect(shake.slice(0, 35).every((f) => f.seq === 6 && f.h === 2 && Math.abs(f.shake) === 1 && f.move === 0)).toBe(true);
    expect(shake[35].seq).toBe(37);
    // 감전·불탐: 26번이 끝날 때까지
    expect(reactionPlan(7, 6, 20).every((f) => f.seq === 26)).toBe(true);
    // 돌며 날아감: 38번 → 속도가 0x1333 아래로 떨어지면 15번
    const spin = reactionPlan(6);
    expect(spin[0].seq).toBe(38); expect(spin.at(-1)!.seq).toBe(15); expect(sum(spin)).toBeGreaterThan(80);
    // 종별: 셀 높이 ÷ 3만큼 떠서 매 프레임 (48 − ⌊높이×2/3⌋)×256씩 돌고, 15번이 되면 회전 0
    const agu = reactionSpecies('아구몬');
    expect(agu).toEqual({ burn: 27, spinHeight: 24 });
    const s24 = reactionPlan(6, 6, agu.burn, agu.spinHeight);
    expect(s24[0]).toMatchObject({ seq: 38, h: 8, rot: (48 - 16) * 256 });
    expect(s24[1].rot).toBe(2 * 32 * 256);
    expect(s24.filter((f) => f.seq === 15).every((f) => !f.rot && f.h === 0)).toBe(true);
    expect(reactionPlan(6, 6, 27, 64)[0]).toMatchObject({ h: 21, rot: (48 - 32) * 256 });
    expect(reactionPlan(7, 6, reactionSpecies('황제드라몬').burn).length).toBe(28);
  });
  it('맞으면 공격한 쪽 반대로 밀리고 반응이 끝날 때까지 행동하지 않는다', () => {
    const entrant = { speciesId: '아구몬', stats: {hp:10000,tp:0,atk:10,def:10,int:10,spd:10}, personality:'솔직' as const, mode:'일반' as const };
    const state = createBattle([entrant], [entrant]);
    state.units[0].x = 200; state.units[1].x = 230; state.units[0].y = state.units[1].y = 120; state.units[0].cd = 0; state.units[1].cd = 99;
    const hit = stepBattle(state, () => 0).find(e => e.type === 'hit' && e.from === 0) as Extract<BattleEvent, { type: 'hit' }>;
    expect(hit).toBeTruthy();
    const target = state.units[1];
    expect(target.react).toBeTruthy();
    const x0 = target.x;
    stepBattle(state, () => 0.99);
    expect(target.x).toBeGreaterThan(x0);
    target.cd = 0;
    let acted = false;
    while (target.react) { const ev = stepBattle(state, () => 0); if (ev.some((e) => (e.type === 'hit' || e.type === 'support') && e.from === 1)) acted = true; }
    expect(acted).toBe(false);
  });
  it('배틀 명중 이벤트에 반응 번호가 실린다', () => {
    const entrant = { speciesId: '아구몬', stats: {hp:10000,tp:100,atk:10,def:10,int:10,spd:10}, personality:'솔직' as const, mode:'특수' as const };
    const state = createBattle([{ ...entrant, stats: { ...entrant.stats, tp: 0 } }], [entrant]);
    state.units[0].x = state.units[1].x; state.units[0].cd = 0;
    const hit = stepBattle(state, () => 0).find(e => e.type === 'hit' && e.from === 0) as Extract<BattleEvent, { type: 'hit' }>;
    expect(hit).toBeTruthy();
    expect(hit.reaction ?? 0).toBe(hitReaction(hit.skill ? hit.skill.record : 59, hit.damage, false));
  });
});

describe('조그레스 확장 곡선 25~27번 (웹판, 형규 2026-12-01 규칙)', () => {
  it('원작 곡선 끝(24번) 뒤에 마지막 간격으로 3칸을 잇는다: HP +400, 나머지 +20', async () => {
    const { STAT_CURVES, ORIGINAL_CURVE_TOP } = await import('../src/core/data');
    expect(ORIGINAL_CURVE_TOP).toBe(24);
    expect(STAT_CURVES).toHaveLength(28);
    expect(STAT_CURVES[24]).toEqual([6200, 310, 310, 310, 310, 310]);
    expect(STAT_CURVES.slice(25)).toEqual([[6600, 330, 330, 330, 330, 330], [7000, 350, 350, 350, 350, 350], [7400, 370, 370, 370, 370, 370]]);
  });
  it('조그레스 종 등급과 능력치 높이 (형규 지정 2026-12-14): 시작 칸 완전체 12~16·궁극체 18~21, 특기 끝 칸 상위 21·중위 20·하위 19 / 궁극체 상위 27', async () => {
    const { STAT_CURVES, isJogressCurve } = await import('../src/core/data');
    const keys = ['hp', 'tp', 'atk', 'def', 'int', 'spd'] as const;
    const cell = (id: string, k: typeof keys[number]) => {
      const c = keys.indexOf(k), b = statBounds(id, k);
      return [STAT_CURVES.findIndex((r) => r[c] === b.min), STAT_CURVES.findIndex((r) => r[c] - (k === 'hp' ? 10 : 1) === b.max)];
    };
    const table: Record<string, number[][]> = {
      파일드라몬: [[14, 20], [14, 20], [16, 21], [16, 21], [12, 18], [16, 21]],
      실피드몬: [[13, 19], [13, 19], [13, 19], [12, 17], [15, 20], [15, 20]],
      토우몬: [[14, 19], [13, 18], [13, 18], [14, 19], [13, 18], [12, 16]],
      오메가몬: [[20, 26], [18, 24], [21, 27], [21, 27], [20, 26], [20, 26]],
      엑자몬: [[21, 27], [20, 26], [21, 27], [20, 26], [18, 24], [20, 26]],
    };
    for (const [id, rows] of Object.entries(table)) {
      expect(isJogressCurve(id)).toBe(true);
      expect(keys.map((k) => cell(id, k))).toEqual(rows);
      const stage = getSpecies(id).stage, starts = rows.map((r) => r[0]);
      expect(Math.min(...starts)).toBeGreaterThanOrEqual(stage === 5 ? 12 : 18);
      expect(Math.max(...starts)).toBeLessThanOrEqual(stage === 5 ? 16 : 21);
    }
    // 특기 끝 칸이 등급을 나타낸다
    expect(Math.max(...table.파일드라몬.map((r) => r[1]))).toBe(21);
    expect(Math.max(...table.실피드몬.map((r) => r[1]))).toBe(20);
    expect(Math.max(...table.토우몬.map((r) => r[1]))).toBe(19);
    // 불러올 때 새 최고치를 넘은 능력치는 깎는다 (낮아진 최저치로 올리지는 않음)
    const old = { ...newDigimon(5, '토우몬', () => 0.5), potential: undefined, stats: { hp: 5000, tp: 200, atk: 230, def: 260, int: 100, spd: 210 } };
    const up = upgradeSave({ ...freshEggSave(0), digimon: [old] }).digimon[0];
    expect(up.stats).toEqual({ hp: 4310, tp: 197, atk: 197, def: 215, int: 100, spd: 161 });
    expect(isJogressCurve('바이킹몬')).toBe(false);
  });
  it('원작 종은 그대로 24번에서 막히고, 310을 넘는 지능도 400까지 대기가 더 짧아진다', () => {
    expect(statBounds('슬레이어드라몬', 'hp')).toEqual({ min: 5400, max: 6190 });
    expect(statBounds('슬레이어드라몬', 'int').max).toBe(309);
    expect(statBounds('파일드라몬', 'atk')).toEqual({ min: 162, max: 251 });
    // 지능 대기는 곡선 칸이 아니라 지능 400 기준으로 다시 짰다(형규 2026-12-03): 310 < 337 < 369 < 400 = 최대
    expect(thinkSeconds(310)).toBeGreaterThan(thinkSeconds(337));
    expect(thinkSeconds(369)).toBeGreaterThan(thinkSeconds(400));
    expect(thinkSeconds(999)).toBeCloseTo(0.64);
  });
});

describe('지능 판단 (웹판 추가, 형규 지정 2026-12-03)', () => {
  const duel = (int = 400) => {
    const a = newDigimon(1, '워그레이몬', () => .5), b = newDigimon(2, '메탈그레이몬', () => .5);
    a.stats.int = int;
    return createBattle([entrantOf(a, '일반')], [entrantOf(b, '일반')]);
  };
  it('지능 10은 0%(원본 그대로), 400 이상은 70%, 그 사이는 행동 대기와 같은 곡선 번호로 오른다', () => {
    expect(SMART_MAX).toBe(0.7);
    expect(smartChance(10)).toBe(0);
    expect(smartChance(400)).toBeCloseTo(0.7);
    expect(smartChance(900)).toBeCloseTo(0.7);
    expect(smartChance(100)).toBeGreaterThan(0.2);
    expect(smartChance(240)).toBeGreaterThan(smartChance(200));
  });
  it('① 상대 내성이 약한 속성의 필살기를 고르고, 근접·원거리 나눔 없이 모든 기술에서 고른다', () => {
    const s = duel(), [u, foe] = s.units;
    const skills = battleSkills('워그레이몬'); // 가이아 포스(빛, 원거리) · 드라몬 킬러(추위, 근접)
    foe.resist = { ...foe.resist, 빛: 300, 추위: 10 };
    expect(bestSkillFor(s, u, foe, skills).name).toBe('드라몬 킬러');
    foe.resist = { ...foe.resist, 빛: 10, 추위: 300 };
    expect(bestSkillFor(s, u, foe, skills).name).toBe('가이아 포스');
    // 근접 구간 난수(0)여도 판단을 하면 원거리 가이아 포스를 고른다
    expect(pickSpecial('워그레이몬', 0, 216, 999, () => 0, u.personality, (list) => bestSkillFor(s, u, foe, list))?.name).toBe('가이아 포스');
    // 예산(TP) 밖의 기술은 고르지 않는다
    expect(pickSpecial('워그레이몬', 0, 216, 40, () => 0, u.personality, (list) => bestSkillFor(s, u, foe, list))?.name).toBe('드라몬 킬러');
  });
  it('⑤ 쓰러뜨릴 수 있는 기술이 있으면 그 가운데 TP가 가장 적은 것 (형규 지정 2026-12-14)', () => {
    const s = duel(), [u, foe] = s.units;
    const skills = battleSkills('워그레이몬'); // 가이아 포스(빛, TP 많음) · 드라몬 킬러(추위, TP 적음)
    const gaia = skills.find((k) => k.name === '가이아 포스')!, killer = skills.find((k) => k.name === '드라몬 킬러')!;
    expect(killer.tpCost).toBeLessThan(gaia.tpCost);
    foe.resist = { ...foe.resist, 빛: 10, 추위: 300 };
    // 쓰러뜨릴 수 없으면 ①대로 더 아픈 가이아 포스
    foe.hp = foe.maxHp * 10;
    expect(bestSkillFor(s, u, foe, skills).name).toBe('가이아 포스');
    // 둘 다 쓰러뜨릴 수 있으면(부활 직후 HP 5% 같은) TP가 적은 드라몬 킬러
    foe.hp = Math.max(1, Math.floor(estimateDamage(s, u, foe, killer)));
    expect(bestSkillFor(s, u, foe, skills).name).toBe('드라몬 킬러');
    // 가이아 포스만 쓰러뜨릴 수 있으면 가이아 포스
    foe.hp = Math.floor(estimateDamage(s, u, foe, killer)) + 1;
    expect(bestSkillFor(s, u, foe, skills).name).toBe('가이아 포스');
  });
  it('③ 쓰러지기 직전(HP 20% 미만이거나 일반 공격 한 번에 쓰러질) 적 가운데 HP가 가장 낮은 적을 고른다', () => {
    const s = duel(), [u, foe] = s.units;
    const other = { ...foe, id: 9, hp: foe.maxHp };
    expect(finishTarget(s, u, [foe, other])).toBeNull();
    foe.hp = Math.max(1, estimateDamage(s, u, foe, null));
    expect(finishTarget(s, u, [other, foe])).toBe(foe);
    other.hp = 1;
    expect(finishTarget(s, u, [other, foe])).toBe(other);
  });
  it('④ 치료만 쓰게 할 수 있다 (useSupport의 분류 제한)', () => {
    const s = duel(), [u] = s.units;
    u.hp = 1; u.tp = 999;
    expect(useSupport(s, u, [], 999, () => 0, [])).toBe(false);
  });
  it('배틀 안에서: 판단을 하면(지능 400, 난수 0) 상성에 맞는 기술, 지능 10이면 원본처럼 근접 목록에서 고른다', () => {
    for (const [int, name] of [[10, '드라몬 킬러'], [400, '가이아 포스']] as const) {
      const s = duel(int), [u, foe] = s.units;
      for (const x of s.units) { x.cd = 0; x.react = undefined; }
      u.tp = u.maxTp = 5000; u.personality = '대담';
      foe.cd = 99; foe.resist = { ...foe.resist, 빛: 10, 추위: 300 }; s.t = 100; // TP 예산이 생기는 때
      const hit = stepBattle(s, () => 0).find((e) => e.type === 'hit' && e.from === u.id);
      // 원거리는 바로 쏘고, 근접은 다가가는 동안 의도로 남는다
      const chosen = hit?.type === 'hit' ? hit.skill?.name : u.intent?.kind === 'special' ? u.intent.skill.name : u.intent?.kind;
      expect(chosen).toBe(name);
    }
  });
});

describe('속성 상성 (웹판 추가, 형규 지정 2026-12-03)', () => {
  it('백신 > 바이러스 > 데이터 > 백신, 유리 ×1.1·불리 ×0.9, 프리·없음·같은 속성은 그대로', () => {
    expect([ATTR_UP, ATTR_DOWN]).toEqual([1.1, 0.9]);
    expect(attrMultiplier('백신', '바이러스')).toBe(1.1);
    expect(attrMultiplier('바이러스', '데이터')).toBe(1.1);
    expect(attrMultiplier('데이터', '백신')).toBe(1.1);
    expect(attrMultiplier('바이러스', '백신')).toBe(0.9);
    expect(attrMultiplier('백신', '데이터')).toBe(0.9);
    expect(attrMultiplier('백신', '백신')).toBe(1);
    expect(attrMultiplier('프리', '바이러스')).toBe(1);
    expect(attrMultiplier('백신', '없음')).toBe(1);
  });
  it('배틀 피해와 지능 판단의 예상 피해에 모두 곱한다', () => {
    const make = (attr: string) => {
      const a = newDigimon(1, '메탈그레이몬', () => .5), b = newDigimon(2, '메탈그레이몬', () => .5);
      const s = createBattle([entrantOf(a, '일반')], [entrantOf(b, '일반')]);
      s.units[1].attr = attr as any; s.units[0].personality = '대담';
      return s;
    };
    const same = make('백신'), weak = make('바이러스');
    expect(estimateDamage(weak, weak.units[0], weak.units[1], null)).toBeCloseTo(estimateDamage(same, same.units[0], same.units[1], null) * 1.1);
  });
});

describe('막는 값: 속성 필살기 = 내성 + 방어 12%, 그 밖 = 방어 + 내성 합 4% (웹판, 형규 지정 2026-12-14)', () => {
  const setup = () => {
    const s = createBattle([{ speciesId: '아구몬', stats: { hp: 999, tp: 99, atk: 100, def: 30, int: 10, spd: 10 }, personality: '대담', mode: '특수' }],
      [{ speciesId: '아구몬', stats: { hp: 999, tp: 99, atk: 30, def: 100, int: 10, spd: 10 }, personality: '대담', mode: '특수' }]);
    s.units[1].attr = s.units[0].attr; // 상성 빼기
    s.units[1].resist = { 열: 50, 추위: 20, 빛: 30, 어둠: 40, 천둥: 60 }; // 합 200
    return s;
  };
  const fire = battleSkills('아구몬').find((k) => battleElement(k.record) === '열')!;
  const power = attackPower(fire.record), basic = attackPower(basicRecordOf('아구몬'));
  it('비율은 GUARD_MIX 한곳', () => expect(GUARD_MIX).toEqual({ def: 0.12, resistSum: 0.04 }));
  it('속성 필살기는 그 속성 내성 + 방어 × 12%', () => {
    const s = setup(); const [u, foe] = s.units;
    expect(estimateDamage(s, u, foe, fire)).toBe(Math.trunc((250 - Math.trunc(50 + 12)) * power / 100));
  });
  it('일반 공격은 방어 + 다섯 내성 합 × 4%', () => {
    const s = setup(); const [u, foe] = s.units;
    expect(estimateDamage(s, u, foe, null)).toBe(Math.trunc((250 - Math.trunc(100 + 8)) * basic / 100));
  });
  it('내성업은 그 내성만, 방어업은 방어만 곡선 한 칸 올린다', () => {
    const s = setup(); const [u, foe] = s.units;
    foe.resist = { ...foe.resist, 열: 102 }; foe.stats.def = 102;
    foe.buffs = { 열: 999 };
    expect(estimateDamage(s, u, foe, fire)).toBe(Math.trunc((250 - Math.trunc(117 + 0.12 * 102)) * power / 100));
    foe.buffs = { def: 999 } as any;
    expect(estimateDamage(s, u, foe, fire)).toBe(Math.trunc((250 - Math.trunc(102 + 0.12 * 117)) * power / 100));
  });
});

it('비활성 시설(미니 숲·미니 얼음·미니 공장)은 정의만 남고 게임 시설 목록에 없다 (형규 지정 2026-12-09)', () => {
  expect(DISABLED_CAGES.map((c) => c.id)).toEqual(['미니 숲', '미니 얼음', '미니 공장', '미니 운동장']);
  for (const c of DISABLED_CAGES) expect(CAGES.some((x) => x.id === c.id || x.no === c.no)).toBe(false);
});

describe('조그레스 종 내성 확장·상태이상 막기 최대 (형규 지정 2026-12-14)', () => {
  it('조그레스 종만 내성 최고가 원작 규칙보다 3칸 위(확장 칸 330·350·370), 원작 종은 그대로', async () => {
    const { resistBounds, RESIST_CURVE, RESIST_CURVE_EXT } = await import('../src/core/data');
    expect(RESIST_CURVE_EXT.slice(25)).toEqual([330, 350, 370]);
    expect(RESIST_CURVE.length).toBe(25);
    expect(resistBounds('오메가몬', '열')).toEqual({ min: 180, max: 349 });
    expect(resistBounds('오메가몬', '어둠')).toEqual({ min: 90, max: 233 });
    expect(resistBounds('슬레이어드라몬', '열')).toEqual({ min: 180, max: 289 });
  });
  it('상태이상은 막는 칸이 아무리 높아도 103분의 STATUS_MIN_CHANCE는 걸린다 (다운 제외)', () => {
    for (const effect of [1, 2, 3, 4, 5, 7, 8, 9, 10]) expect(statusChance(effect, 10, 30)).toBe(STATUS_MIN_CHANCE);
    expect(statusChance(13, 10, 30)).toBe(0);
  });
});

describe('타이틀·랭크로 새로 열린 것 (형규 지정 2026-12-09)', () => {
  it('블루 테이머가 되면 하드 로프α·초원 케이지·모쥬라의 숲이 새로 열린다', async () => {
    const { newUnlocks, unlockLines, freshSave } = await import('../src/core/care');
    const { TITLES, tamerRank } = await import('../src/core/titles');
    const s = freshSave(0);
    const ids = TITLES.map((t) => t.id).filter((id) => /^m\d+$/.test(id));
    // 테이머 랭크는 딴 타이틀 수로 오른다: 랭크가 처음 오르는 타이틀까지 따 본다
    let k = 1;
    while (tamerRank({ ...s, titles: ids.slice(0, k) }) === tamerRank(s)) k++;
    const prev = { ...s, titles: ids.slice(0, k - 1) }, next = { ...s, titles: ids.slice(0, k) };
    const u = newUnlocks(prev, next);
    expect(u.items).toContain('하드 로프α');
    expect(u.cages).toContain('초원');
    expect(u.fields).toContain('모쥬라의 숲');
    expect(unlockLines(u)[0].startsWith('상점: ')).toBe(true);
    // 이미 열린 것은 다시 나오지 않는다
    expect(newUnlocks(next, next)).toEqual({ items: [], cages: [], cageLevels: [], fields: [] });
    // 랭크가 그대로여도 타이틀로 열리는 케이지(숲 = m55)는 나온다
    const withM55 = { ...next, titles: [...next.titles, 'm55'] };
    expect(tamerRank(withM55)).toBe(tamerRank(next));
    expect(newUnlocks(next, withM55).cages).toContain('숲');
  });
  it('랭크 업 안내: 원작처럼 바뀐 갈래만, 원작 문장에 웹판 값 (overlay9_8 0x2110BC4, txt_list #1667~#1715)', async () => {
    const { rankUpLines, resultMessages, MSG_HL } = await import('../src/core/care');
    const plain = (l: string[]) => l.map((x) => x.split(MSG_HL).join(''));
    expect(rankUpLines(3, 3)).toEqual([]);
    // 블루→레드: 원작 글이 있는 칸(용량·공간·플러그인 3·성숙기)
    expect(plain(rankUpLines(2, 3))).toEqual(['최대용량이 104G로 상승!', '케이지 공간이 18으로 상승!', '플러그인 슬롯이 3으로 상승!', '육성 라이센스가 상승!\n디지몬이 성숙기까지 진화할 수 있게 되었다!']);
    expect(rankUpLines(2, 3)[0]).toBe(`최대용량이 ${MSG_HL}104${MSG_HL}G로 상승!`);
    // 실버→골드: 케이지 레벨 업이 처음 열린다
    expect(plain(rankUpLines(6, 7))).toContain('케이지의 레벨 업이 가능해졌다!');
    // 화이트→브론즈: 플러그인 4, 예선 참가권
    expect(plain(rankUpLines(4, 5))).toEqual(expect.arrayContaining(['플러그인 슬롯이 4으로 상승!', '「챔피언십 예선」의\n참가권을 획득!']));
    // 한 번에 여러 랭크를 오르면 갈래마다 마지막 값 하나만
    const jump = plain(rankUpLines(1, 9));
    expect(jump.filter((l) => l.startsWith('최대용량')).length).toBe(1);
    expect(jump).toContain('케이지의 레벨 업이 3까지 가능!');
    // 상점·사냥터는 하나에 한 줄, 케이지 레벨 업 항목은 따로 알리지 않는다
    const msgs = resultMessages(2, 2, { items: ['하드 로프α'], cages: ['초원'], cageLevels: ['초원 Lv2'], fields: ['모쥬라의 숲'] });
    expect(msgs).toEqual(['「하드 로프α」(이)가 상점에 추가되었습니다!', '「초원」(이)가 상점에 추가되었습니다!', '「모쥬라의 숲」의 게이트가 오픈!']);
  });
});

describe('끊긴 공격 (원작 경직)', () => {
  it('지연 명중을 버리면 resolveBattleHit가 피해를 넣지 않는다', async () => {
    const b = await import('../src/core/battle');
    const { newDigimon } = await import('../src/core/care');
    // 성격·잠재력이 실행마다 바뀌지 않게 난수를 고정하고, 지능 10(판단 거의 없음)·HP를 넉넉히 둬 한 방에 끝나지 않게 한다
    const e = (uid: number) => ({ ...newDigimon(uid, '아구몬', seeded(uid)), personality: '솔직' as const, mode: '일반' as const, stats: { hp: 9000, tp: 50, atk: 200, def: 30, int: 10, spd: 60 } });
    const s = b.createBattle([e(1)], [e(2)], 0, seeded(3));
    s.units[1].x = s.units[0].x + 10; s.units[1].y = s.units[0].y;
    let hit: any = null;
    // 직선 탄 명중은 탄이 닿을 때 바로 들어가므로 지연 명중만 찾는다
    for (let i = 0; i < 400 && !hit; i++) hit = b.stepBattle(s, seeded(i), { deferHits: true }).find((x) => x.type === 'hit' && x.deferred);
    expect(hit?.deferred).toBe(true);
    const hp = s.units[hit.to].hp;
    expect(b.cancelBattleHit(s, hit)).toBe(true);
    expect(b.resolveBattleHit(s, hit)).toBeNull();
    expect(s.units[hit.to].hp).toBe(hp);
    expect(b.cancelBattleHit(s, hit)).toBe(false);
  });
});

describe('하루 끝 30분 전 낮잠 금지 (원본 overlay9_18 0x0211A190, 형규 지정 2026-12-14)',()=>{
  it('21:30~21:59(원작과 같은 마감 22:00 기준)에는 깨어 있는 시간이 다 돼도 잠들지 않고, 그 전에는 잠든다',()=>{
    expect(napBlocked(21*60+29)).toBe(false);expect(napBlocked(21*60+30)).toBe(true);expect(napBlocked(21*60+59)).toBe(true);expect(napBlocked(22*60)).toBe(false);
    const mk=(clock:number):SaveData=>({...freshEggSave(0),clock,digimon:[{...newDigimon(1,'아구몬',()=>.5),hunger:100,restCycle:{species:'아구몬',awakeLeft:1,sleepLeft:0}}]});
    const blocked=tickFarm(mk(21*60+40),()=>.5).save.digimon[0];
    expect(isSleeping(blocked)).toBe(false);expect(blocked.restCycle).toMatchObject({awakeLeft:0,sleepLeft:0});
    expect(isSleeping(tickFarm(mk(14*60),()=>.5).save.digimon[0])).toBe(true);
    // 이미 자던 디지몬은 그대로 잔다
    const sleeping={...mk(21*60+40)};sleeping.digimon[0]={...sleeping.digimon[0],restCycle:{species:'아구몬',awakeLeft:0,sleepLeft:20}};
    expect(isSleeping(tickFarm(sleeping,()=>.5).save.digimon[0])).toBe(true);
  });
});

describe('조그레스 케이지 해금 (형규 지정 2026-12-15)',()=>{
  it('예선 첫 우승 전에는 랭크가 높아도 안 팔고, 우승하면 50만 ฿에 판다 (2026-12-30, 예전 본선 우승·100만)',()=>{
    const s0={...freshEggSave(0),bits:2_000_000};
    const allTitles={...s0,titles:TITLES.map(t=>t.id),champion:false};
    expect(cageUnlocked(allTitles,'조그레스 케이지')).toBe(false);
    expect(shopItems(allTitles).some(i=>i.id==='cage:조그레스 케이지'&&i.available(allTitles))).toBe(false);
    const champ={...allTitles,champion:true};
    expect(cageUnlocked(champ,'조그레스 케이지')).toBe(true);
    expect(cagePrice('조그레스 케이지')).toBe(500_000);
    expect(cageUnlocked({...allTitles,qualifiedYear:1},'조그레스 케이지')).toBe(true);
  });
});

import * as BattleCore from '../src/core/battle';
import hitboxes from '../src/data/battle-hitboxes.json';
import { SPECIES as ALL_SPECIES, resistBounds as resistRange } from '../src/core/data';
describe('맵 속성 내성으로 불리 지형 피해 줄이기 (웹판, 형규 지정 2026-12-15)',()=>{
  const B=BattleCore;
  const weak=Object.keys(ALL_SPECIES).find(id=>B.terrainOf(id,2)<0&&resistRange(id,'열').max>resistRange(id,'열').min)!;
  it('화산(열)에서 불리한 종: 열 내성 훈련 0% ×1.2, 50% ×1.15, 최대 ×1.1. 불리가 아니면 ×1',()=>{
    const {min,max}=resistRange(weak,'열');
    expect(B.terrainTakenPermille(weak,2,{열:min})).toBe(1200);
    expect(B.terrainTakenPermille(weak,2,{열:max})).toBe(1100);
    expect(B.terrainTakenPermille(weak,2,{열:max+999})).toBe(1100);
    expect(B.terrainTakenPermille(weak,2,{열:min+(max-min)/2})).toBe(1150);
    const neutral=Object.keys(ALL_SPECIES).find(id=>B.terrainOf(id,2)===0)!;
    expect(B.terrainTakenPermille(neutral,2,{열:0})).toBe(1000);
  });
  it('속성 없는 초원에서 불리하면 원본 ×1.2 그대로, 맵 속성 표',()=>{
    const grassWeak=Object.keys(ALL_SPECIES).find(id=>B.terrainOf(id,1)<0)!;
    expect(B.terrainTakenPermille(grassWeak,1,{열:9999,추위:9999,천둥:9999,빛:9999,어둠:9999})).toBe(1200);
    expect(B.MAP_ELEMENT).toEqual({2:'열',3:'천둥',4:'추위',5:'열',6:'천둥',7:'어둠'});
  });
  it('originalDamage가 받는 쪽 배율을 쓴다',()=>{
    const seq=(...v:number[])=>{let i=0;return()=>v[i++%v.length];};
    expect(B.originalDamage(100,50,100,seq(0.999,0),{targetTerrain:-1}).damage).toBe(240);
    expect(B.originalDamage(100,50,100,seq(0.999,0),{targetTerrain:-1,targetTerrainPermille:1100}).damage).toBe(220);
  });
  it('fieldNote: 로비 안내용 값',()=>{
    const n=B.fieldNote({speciesId:weak,resistance:{}},2);
    expect(n.terrain).toBe(-1);expect(n.element).toBe('열');expect(n.taken).toBeGreaterThanOrEqual(1.1);expect(n.taken).toBeLessThanOrEqual(1.2);
  });
});

import { ADDED_FREE_FOES, TEAM_FACE_FOES, EXTRA_TEAMS, ADDED_FOE_NICKS, freeFoeStats as foeStats, freeFoeResist as foeResist, extraFreeBattleLineup as extraLineup } from '../src/core/battle';
import { originalSpecies as origSp, isJogressCurve as jogCurve, STAT_CURVES as CURVES, getSpecies as speciesOf } from '../src/core/data';
describe('웹판 추가 팀은 원작처럼 대표 디지몬 별명으로 보인다 (형규 지정 2026-12-16)',()=>{
  it('대표 후보는 그 세대 종이고, 별명은 원작 NPC 별명·종 이름과 겹치지 않으며, 목록에는 대표 별명만 나온다',()=>{
    const origNicks=new Set([...FREE_FOES.values()].map(f=>f.nick));
    const nicks=new Set<string>();
    for(const team of EXTRA_TEAMS)for(const [id,nick] of team.faces){
      expect(origSp(id),id).toBeTruthy();
      expect(speciesOf(id).stage,id).toBe(team.stage);
      expect(origNicks.has(nick),nick).toBe(false);
      expect(nick).not.toBe(speciesOf(id).name);
      expect(TEAM_FACE_FOES.get(id)!.nick).toBe(nick);
      if(id in ADDED_FOE_NICKS)expect(ADDED_FOE_NICKS[id]).toBe(nick);
      nicks.add(nick);
    }
    expect(nicks.size).toBe([...EXTRA_TEAMS].reduce((n,t)=>n+t.faces.length,0));
    // 원작 NPC 줄이 있으면 능력치·레벨·상금은 그대로, 없으면 원작 NPC 규칙
    const piyo=[...FREE_FOES.values()].find(f=>f.speciesId==='피요몬')!;
    expect(TEAM_FACE_FOES.get('피요몬')).toMatchObject({level:piyo.level,prize:piyo.prize,curves:piyo.curves,nick:'던'});
    expect(TEAM_FACE_FOES.get('황금아르마몬')).toMatchObject({level:5,prize:410,curves:origSp('황금아르마몬')!.stats.slice(1,6)});
    expect(ADDED_FREE_FOES.every(f=>f.nick!==speciesOf(f.speciesId).name)).toBe(true);
    for(let day=1;day<=8;day++)for(let season=0;season<4;season++){
      const teams=extraLineup(1,season,day);
      teams.forEach((team,t)=>{
        const def=EXTRA_TEAMS[t];
        expect(team.label).toBe(`Lv${team.level} ${team.foes[0].nick}`);
        expect(team.label).not.toContain(def.concept);
        if(def.faces.length)expect(def.faces.map(f=>f[0])).toContain(team.foes[0].speciesId);
        if(def.mixedTribes){
          expect(team.foes[0].nick).toBe('인피니티');
          expect(new Set(team.foes.map(f=>origSp(f.speciesId)?.family)).size).toBe(3);
        }
      });
    }
  });
});
describe('웹판 추가 디지몬 상대 (원작 NPC 규칙, 형규 지정 2026-12-15)',()=>{
  it('웹판 추가 별명은 원작 NPC 별명·종 이름과 겹치지 않는다 (형규 지정 2026-12-17 원작 별명 방식)', () => {
    const origNicks = new Set([...FREE_FOES.values()].map((f) => f.nick));
    const nicks = [...EXTRA_TEAMS.flatMap((t) => [...t.faces.map(([, n]) => n), ...(t.nick ? [t.nick] : [])]), ...Object.values(ADDED_FOE_NICKS)];
    for (const n of nicks) {
      expect(origNicks.has(n), n).toBe(false);
      expect(n.endsWith('몬'), n).toBe(false);
    }
  });
  it('조그레스 종·유년기Ⅰ은 빠지고, 능력치는 종 시작 칸·HP 시작 값, 레벨·상금은 세대 가운데 값',()=>{
    const ids=ADDED_FREE_FOES.map(f=>f.speciesId);
    expect(ids).toContain('엑스브이몬');expect(ids).toContain('스팅몬');
    for(const j of ['파일드라몬','실피드몬','토우몬','오메가몬','엑자몬','잎새몬'])expect(ids).not.toContain(j);
    expect(ids.every(id=>!jogCurve(id))).toBe(true);
    const x=ADDED_FREE_FOES.find(f=>f.speciesId==='엑스브이몬')!;
    expect(x).toMatchObject({level:5,prize:410});
    const sp=origSp('엑스브이몬')!;
    expect(foeStats(x)).toEqual({hp:CURVES[sp.stats[0]][0],tp:CURVES[sp.stats[1]][1],atk:CURVES[sp.stats[2]][2],def:CURVES[sp.stats[3]][3],int:CURVES[sp.stats[4]][4],spd:CURVES[sp.stats[5]][5]});
    expect(Object.keys(foeResist(x))).toHaveLength(5);
    expect(new Set(ADDED_FREE_FOES.map(f=>f.no)).size).toBe(ADDED_FREE_FOES.length);
  });
  it('웹판 추가 팀에 실제로 섞여 나온다',()=>{
    let seen=false;
    for(let day=1;day<=8&&!seen;day++)for(let season=0;season<4&&!seen;season++)for(let year=1;year<=6&&!seen;year++)
      seen=extraLineup(year,season,day).some(t=>t.foes.some(f=>ADDED_FREE_FOES.includes(f)));
    expect(seen).toBe(true);
    expect(speciesOf('엑스브이몬').stage).toBe(4);
  });
});

import { takeToHunt, takeToHuntReason, usedCapacity } from '../src/core/care';
describe('사냥에 데려가 놓아주기 (원작 arm9 0x02057F78·overlay9_0 0x0211DC1C, 형규 지정 2026-12-16)',()=>{
  it('1마리를 데려가면 사육장에서 빠지고 그 사냥터에 놓이며, 사육장에서 놓아준 디지몬과 함께 나온다. 못 잡으면 특별 출현 칸',()=>{
    const fld=huntFields(freshSave(0)).find((x)=>x.id==='다이나 초원')!;
    const base={...freshSave(0),digimon:[newDigimon(1,'아구몬'),newDigimon(2,'가오몬'),newDigimon(3,'파닥몬')]} as SaveData;
    const t=takeToHunt(base,3);expect(t.ok).toBe(true);expect(t.save.digimon.map((d)=>d.uid)).toEqual([1,2]);expect(t.taken!.speciesId).toBe('파닥몬');
    const rel=release(t.save,2);
    let k=0;const st=startHuntSpawns(rel.save,fld,0,()=>(k++===0?0.01:0.5),false,t.taken!);
    expect(st.released.map((d)=>d.speciesId)).toEqual(['가오몬','파닥몬']);expect(st.names.length).toBe(st.count-2);
    // 데려간 것만 다시 잡음 → 사육장에서 놓아준 가오몬만 자리 잡는다
    const end=finishHunt(st.save,fld.id,[{speciesId:'파닥몬',kind:'released',uid:3}],st.released);
    expect(end.huntSpecials!.filter(Boolean).map((x)=>x!.speciesId)).toEqual(['가오몬']);
  });
  it('디지에그·궁극체(원작 글 #652·#653)·조그레스한 몸·마지막 한 마리는 데려갈 수 없다',()=>{
    const s0={...freshSave(0),digimon:[newDigimon(1,'아구몬'),newDigimon(2,'워그레이몬'),{...newDigimon(3,'아구몬'),isEgg:true},{...newDigimon(4,'파일드라몬'),jogress:{partner:newDigimon(5,'스팅몬')}}]} as SaveData;
    expect(takeToHuntReason(s0,s0.digimon[1])).toBe('궁극체는 가져갈 수 없습니다.');
    expect(takeToHuntReason(s0,s0.digimon[2])).toBe('디지에그는 가져갈 수 없습니다.');
    expect(takeToHuntReason(s0,s0.digimon[3])).toBe('조그레스한 디지몬은 데려갈 수 없습니다.');
    expect(takeToHuntReason(s0,s0.digimon[0])).toBeNull();
    const one={...freshSave(0),digimon:[newDigimon(1,'아구몬')]} as SaveData;
    expect(takeToHunt(one,1).ok).toBe(false);
  });
});

describe('사육장 놓아주기 기록 최대 3마리·사냥마다 4% (웹판, 형규 지정 2026-12-16)',()=>{
  it('넷째를 놓아주면 가장 오래된 기록이 지워지고, 각자 4%로 나온다',()=>{
    let s={...freshSave(0),digimon:[1,2,3,4,5].map((u)=>newDigimon(u,'아구몬'))} as SaveData;
    for(const u of [1,2,3,4])s=release(s,u).save;
    expect(s.huntReleasedList!.map((d)=>d.uid)).toEqual([2,3,4]);
    const fld=huntFields(freshSave(0)).find((x)=>x.id==='다이나 초원')!;
    let n=0;const rolls=[0.5,0.03,0.9];
    const st=startHuntSpawns(s,fld,0,()=>(n<3?rolls[n++]:0.5),false);
    expect(st.released.map((d)=>d.uid)).toEqual([3]);expect(st.save.huntReleasedList!.map((d)=>d.uid)).toEqual([2,4]);
    // 많이 돌리면 약 4%
    let hits=0;const N=4000;let seed=1;const rnd=()=>((seed=seed*16807%2147483647)/2147483647);
    for(let i=0;i<N;i++)hits+=startHuntSpawns({...s,huntReleasedList:[s.huntReleasedList![0]]},fld,0,rnd,false).released.length;
    expect(Math.abs(hits/N-0.04)).toBeLessThan(0.012);
  });
});

import { huntEscape, isEscapeExit, steerEscape, escapeWarpTarget, escapeHideSeconds, ESCAPE_DIRS } from '../src/core/hunt-escape';
import { huntTerrain as escTerrainOf } from '../src/core/hunt-terrain';
describe('사냥 로프 도주 지도 (원본 field_hmNN_01.esc, overlay9_0 0x02110EF8·0x02114568, 형규 지정 2026-12-16)',()=>{
  it('도주 지도는 16곳 모두 있고, 방향 없음(14)은 지형 벽과 같으며 출구는 벽이 아니다',()=>{
    for(const field of ['다이나 초원','모쥬라의 숲','용암지대','잉카 유적']){
      const e=huntEscape(field)!,t=escTerrainOf(field)!;
      expect(e.width).toBe(128);
      let exits=0,re=0;
      for(let i=0;i<e.cells.length;i++){
        const v=e.cells[i];
        if((v&15)===14)expect(t.cells[i]&1).toBe(1);
        if((v&~0x20&0x7f)===15){exits++;expect(t.cells[i]&1).toBe(0);}
        if(v&0x80)re++;
      }
      expect(exits).toBeGreaterThan(50);expect(re).toBeGreaterThan(5);
    }
  });
  it('방향은 0x20이면 바로, 0x40이면 35%씩, 아니면 5%씩 섞고 길이 1, 지도 밖은 출구',()=>{
    const g={width:3,height:1,tileSize:8,cells:new Uint8Array([0x20|3,0x40|6,9])};
    expect(steerEscape(g,{x:4,y:4},{x:0,y:1},1/60)).toEqual({x:1,y:0});
    const mid=steerEscape(g,{x:12,y:4},{x:1,y:0},1/60);
    expect(mid.y/mid.x).toBeCloseTo(0.35/0.65,3);
    const slow=steerEscape(g,{x:20,y:4},{x:0,y:1},1/60);
    expect(slow.x/slow.y).toBeCloseTo(-0.05/0.95,3);
    expect(Math.hypot(slow.x,slow.y)).toBeCloseTo(1);
    expect(isEscapeExit(g,{x:-1,y:4})).toBe(true);
    expect(isEscapeExit({...g,cells:new Uint8Array([0x0f,0x8f,0x2f])},{x:12,y:4})).toBe(true);
    expect(isEscapeExit({...g,cells:new Uint8Array([0x0f,0x8f,0x2f])},{x:20,y:4})).toBe(true);
    expect(isEscapeExit(g,{x:12,y:4})).toBe(false);
    expect(ESCAPE_DIRS[3]).toEqual([1,0]);expect(ESCAPE_DIRS[0]).toEqual([0,-1]);
  });
  it('출구에 닿으면 아무 칸에서 시작해 훑은 첫 0x80 칸(가장자리·같은 줄 제외)으로, 숨는 시간은 세대별',()=>{
    const cells=new Uint8Array(25);cells[0]=0x8f;cells[2*5+3]=0x8f;cells[3*5+1]=0x8f;
    const g={width:5,height:5,tileSize:8,cells};
    // 시작 (0,0): 가장자리 (0,0) 건너뛰고 (3,2), 디지몬과 같은 가로·세로줄이면 (1,3)
    expect(escapeWarpTarget(g,()=>0,{x:20,y:12})).toEqual({x:3*8,y:2*8});
    expect(escapeWarpTarget(g,()=>0,{x:20,y:20})).toEqual({x:1*8,y:3*8}); // (3,2)는 같은 가로줄
    expect(escapeWarpTarget(g,()=>0,{x:28,y:12})).toEqual({x:1*8,y:3*8});
    // 디지몬이 가장자리면 가장자리 칸도 된다
    expect(escapeWarpTarget(g,()=>0,{x:0,y:20})).toEqual({x:0,y:0}); // 원본: 칸 왼쪽 위 모서리
    expect(escapeWarpTarget({...g,cells:new Uint8Array(25)},()=>0,{x:20,y:20})).toBeNull();
    expect(escapeHideSeconds('아구몬')).toBeCloseTo(800/60);
    // 지도 모서리(0,0)에 나타나도 원본처럼 한 점으로 움직여 안으로 들어온다(웹판 발 원 4px는 그 자리를 벗어난 뒤부터)
    const open={width:16,height:16,tileSize:8,cells:new Uint8Array(256)};
    expect(canStandOnHuntTerrain(open,{x:0,y:0})).toBe(false);
    const m=moveOnHuntTerrain(open,{x:0,y:0},{x:6,y:6});
    expect([m.x,m.y]).toEqual([6,6]);
    expect(escapeHideSeconds('그레이몬')).toBeCloseTo(1600/60);
  });
});


import { farmRand, farmIdleSeconds, farmWeak, farmWalkSpeed, farmLifeEnding, latchFarmLife, turnHeading, pickFarmPlan, FARM_ACTIONS, FARM_WALK_SPEED, applyFarmActionStress } from '../src/core/farm-behavior';
describe('사육장 디지몬 평소 행동 (원본 overlay9_18, 형규 지정 2026-12-17)',()=>{
  const seq=(...v:number[])=>{let i=0;return ()=>v[i++]??0;};
  const r103=(x:number)=>(x+0.5)/103; // 난수 흐름 값 x(0~102)를 내는 rng
  it('rand(n) = (n−1) × 흐름(0~102) ÷ 102, 서 있기 0~59프레임',()=>{
    expect(farmRand(seq(r103(0)),4)).toBe(0);expect(farmRand(seq(r103(34)),4)).toBe(1);expect(farmRand(seq(r103(102)),4)).toBe(3);
    expect(farmIdleSeconds(seq(r103(102)))).toBeCloseTo(59/60);expect(farmIdleSeconds(seq(r103(0)))).toBe(0);
    expect(FARM_ACTIONS).toHaveLength(31);
  });
  it('쇠약(병·부상·수명 90%·HP 20% 이하)이면 ÷3, 스트레스 90 이상이면 ×0.3, 달리기 ×2, 방향은 20%씩 최대 10°',()=>{
    const d=newDigimon(1,'아구몬',()=>.5);
    expect(farmWeak(d)).toBe(false);
    expect(farmWalkSpeed(d,false)).toBe(FARM_WALK_SPEED);expect(farmWalkSpeed(d,true)).toBe(FARM_WALK_SPEED*2);
    expect(farmWalkSpeed({...d,sick:true},false)).toBeCloseTo(FARM_WALK_SPEED/3);
    expect(farmWalkSpeed({...d,stress:90},false)).toBeCloseTo(FARM_WALK_SPEED*0.3);
    // 기운 없는 상태(스트레스 90·배 2칸 이하·수명 마지막 48시간)는 ×0.3, 먹이로 갈 때는 ×1.5 (원본 +0x184)
    expect(farmWalkSpeed({...d,stress:90},false,true)).toBeCloseTo(FARM_WALK_SPEED*2.5*1.5);
    // 먹이로 갈 때만 2.5배(형규 지정 2026-12-27): 평소 40 → 먹이 100, 쇠약하면 그 3분의 1
    expect(farmWalkSpeed(d,false,true)).toBeCloseTo(100);
    expect(farmWalkSpeed({...d,sick:true},false,true)).toBeCloseTo(100/3);
    expect(farmWalkSpeed({...d,hunger:0},false)).toBeCloseTo(FARM_WALK_SPEED*0.3);
    expect(farmWalkSpeed({...d,hunger:0},false,true)).toBeCloseTo(FARM_WALK_SPEED*2.5*1.5);
    expect(farmWalkSpeed(d,false,true)).toBe(FARM_WALK_SPEED*2.5); // 기운 있으면 먹이로는 2.5배(형규 지정 2026-12-27)
    expect(farmWalkSpeed({...d,sick:true},false,true)).toBeCloseTo(FARM_WALK_SPEED*2.5/3); // 쇠약이 먼저
    expect(FARM_ACTIONS[5].kind).toBe('jump'); // 행동 5 = 상태 13 고산 뛰기(낮잠 아님)
    // 수명 마지막 48시간: 화면이 기억한 표시(lifeLatched)가 있으면 수명이 늘어도 계속 느리다
    const life=lifespanOf(d);
    // 원본 '수명 − 48×60'(사육 틱)
    expect(farmLifeEnding({...d,stageAge:life-48*60+1})).toBe(true);
    expect(farmLifeEnding({...d,stageAge:life-48*60})).toBe(false);
    expect(farmWalkSpeed(d,false,false,true)).toBeCloseTo(FARM_WALK_SPEED*0.3);
    const actor:{lifeLatch?:string}={};
    expect(latchFarmLife(actor,{...d,stageAge:life-60})).toBe(true);
    expect(latchFarmLife(actor,{...d,stageAge:0})).toBe(true); // 수명이 늘어도 표시는 그대로
    expect(latchFarmLife(actor,{...d,speciesId:'워그레이몬',stageAge:0})).toBe(false); // 진화하면 새로 계산
    expect(farmWeak({...d,hpNow:Math.floor(d.stats.hp/10)*2})).toBe(true);
    expect(turnHeading(0,90,1/60)).toBe(10);expect(turnHeading(0,20,1/60)).toBeCloseTo(4);expect(turnHeading(350,10,1/60)).toBeCloseTo(354);
  });
  it('서 있기 뒤 고르기: 0 시설 행동, 1 성격 행동, 2·3 다른 디지몬 쪽(친구는 따라 달리기·따라 하기, 맞수는 맞서기), 쇠약하면 걷기만',()=>{
    const d={...newDigimon(1,'아구몬',()=>.5),personality:'열혈' as const};
    // 0: 운동장(2) 표 [1,13,…] — 흐름 % 90 < 30 → 행동 1(달리기 180프레임)
    expect(pickFarmPlan(seq(r103(0),r103(10)),d,2,{x:0,y:0},[])).toEqual({kind:'run',frames:180});
    expect(pickFarmPlan(seq(r103(0),r103(40)),d,2,{x:0,y:0},[])).toEqual({kind:'action',action:13});
    expect(pickFarmPlan(seq(r103(0)),d,null,{x:0,y:0},[])).toEqual({kind:'again'}); // 기본 케이지는 시설 행동 없음
    // 1: 열혈 (0,1) — 반반
    expect(pickFarmPlan(seq(r103(34),r103(10)),d,2,{x:0,y:0},[])).toEqual({kind:'action',action:0});
    // 2: 혼자면 32~128px 걷기
    const w=pickFarmPlan(seq(r103(68),r103(102),r103(51)),d,2,{x:0,y:0},[]);
    expect(w.kind).toBe('walk');
    // 같은 종 친구: 멀면 따라 달리기, 가까우면 하던 행동 따라 하기
    const far={speciesId:'아구몬',x:300,y:0,reach:30,action:null,moving:false};
    expect(pickFarmPlan(seq(r103(68),r103(102)),d,2,{x:0,y:0},[far])).toEqual({kind:'run',frames:180,follow:far});
    const near={...far,x:10,action:27};
    expect(pickFarmPlan(seq(r103(68),r103(102)),d,2,{x:0,y:0},[near])).toEqual({kind:'action',action:27,face:near});
    // 맞수(짐승 아구몬? 아구몬은 용 → 짐승과 맞섬): 가까우면 반반으로 행동 0(마주 보기) 또는 달리기
    const gabu={speciesId:'가부몬',x:10,y:0,reach:30};
    const fam=(id:string)=>origSp(id)?.family;
    if(fam('아구몬')==='용'&&fam('가부몬')==='짐승'){
      expect(pickFarmPlan(seq(r103(68),r103(102),r103(0)),d,2,{x:0,y:0},[gabu])).toEqual({kind:'action',action:0,face:gabu});
      expect(pickFarmPlan(seq(r103(68),r103(102)),d,2,{x:0,y:0},[{...gabu,x:300}])).toEqual({kind:'rest'});
    }
    // 쇠약하면 걷기만
    expect(pickFarmPlan(seq(r103(0),r103(10),r103(10)),{...d,sick:true},2,{x:0,y:0},[]).kind).toBe('walk');
  });
  it('행동의 스트레스 변화(4·8·18 +1, 9·28 −1)',()=>{
    const s={digimon:[{...newDigimon(1,'아구몬',()=>.5),stress:50}]};
    expect(applyFarmActionStress(s,1,4).digimon[0].stress).toBe(51);
    expect(applyFarmActionStress(s,1,9).digimon[0].stress).toBe(49);
    expect(applyFarmActionStress(s,1,0)).toBe(s);
  });
});

describe('야생 개체를 잡으면 그 개체가 그대로 온다 (원본 overlay9_0 0x211DDA0, 2026-12-24)', () => {
  it('능력치·성격·내성·잠재력이 출현 때 만든 값과 같다', () => {
    const wild = newDigimon(0, '아구몬', seeded(9), true);
    const r = captureReleased({ ...freshSave(0), memoryCard: 99 }, wild, seeded(1));
    expect(r.ok).toBe(true);
    const got = r.save.digimon[r.save.digimon.length - 1];
    expect(got.stats).toEqual(wild.stats);
    expect(got.personality).toBe(wild.personality);
    expect(got.resistance).toEqual(wild.resistance);
    expect(got.potential).toEqual(wild.potential);
  });
});

describe('막혀서 공포 (원본 overlay19 0x211851C, 2026-12-24)', () => {
  it('곡선 번호가 아니라 값으로 비교: 공격 + 3 ≤ 막는 값이면 공격한 쪽이 공포', () => {
    expect(blockedFear(100, 250)).toBe(true);
    expect(blockedFear(100, 103)).toBe(true);
    expect(blockedFear(100, 102)).toBe(false);
  });
});

describe('넘어짐 밀려나기 (원본 overlay9_0 0x2114CB8)', () => {
  it('속도 = 3 × 위치(기준점이 지도 원점), 30px 넘으면 5px/프레임', () => {
    const v = tumbleKnock(300, 400);
    expect(Math.hypot(v.vx, v.vy)).toBeCloseTo(5);
    expect(v.vx / v.vy).toBeCloseTo(300 / 400);
    expect(tumbleKnock(2, 0)).toEqual({ vx: 6, vy: 0 });
  });
});

describe('수명 끝 경고 (웹판 안내, 형규 지정 2026-12-25)', () => {
  const base = () => {
    const s = freshEggSave(0);
    const plot = { ...newDigimon(1, '플롯트몬', () => 0.5), uid: 1, battles: 8, bond: 0, lifeExtended: false };
    const other = { ...newDigimon(2, '아구몬', () => 0.5), uid: 2 };
    return { ...s, titles: [], digimon: [plot, other] };
  };
  it('수명 90%가 지났고 진화(랭크 막힘)·연장·디지에그화를 다 못 하면 남은 배틀 수를 알려 준다', () => {
    const s = base();
    const life = lifespanOf(s.digimon[0]);
    expect(lifeEndWarning(s, 1)).toBeNull(); // 90% 전
    const late = { ...s, digimon: [{ ...s.digimon[0], stageAge: Math.ceil(life * LIFE_WARN_RATIO) }, s.digimon[1]] };
    expect(lifeEndWarning(late, 1)).toMatchObject({ battlesNeeded: 2, blocked: 'rank' });
    // 배틀 10회면 디지에그가 되므로 경고 없음
    expect(lifeEndWarning({ ...late, digimon: [{ ...late.digimon[0], battles: 10 }, late.digimon[1]] }, 1)).toBeNull();
    // 웹판 연장은 유대 70 + 세대별 배틀 수: 유대만 채우고 배틀이 모자라면 연장 못 하므로 경고
    expect(lifeEndWarning({ ...late, digimon: [{ ...late.digimon[0], lifeExtended: false, bond: 70 }, late.digimon[1]] }, 1)).toMatchObject({ battlesNeeded: 2 });
    // 마지막 한 마리도 원작처럼 로스트되므로 똑같이 경고
    expect(lifeEndWarning({ ...late, digimon: [late.digimon[0]] }, 1)).toMatchObject({ battlesNeeded: 2 });
    // 랭크에 막혔고 이미 연장했으면 원작은 디지에그로 돌리므로 경고 없음
    expect(lifeEndWarning({ ...late, digimon: [{ ...late.digimon[0], lifeExtended: true }, late.digimon[1]] }, 1)).toBeNull();
  });
  it('수명 끝: 랭크에 막혔고 이미 연장했으면 배틀 10회 미만 성장기라도 디지에그 (원본 판정 3 → 0x2119B2C 인자 1, 피드백 플롯트몬)', () => {
    const s = base();
    const plot = { ...s.digimon[0], lifeExtended: true };
    plot.stageAge = lifespanOf(plot) - 1;
    const r = tickOnce({ ...s, clock: 10 * 60 + 4, digimon: [plot, s.digimon[1]] });
    const after = r.save.digimon.find((x: Digimon) => x.uid === 1);
    expect(after?.isEgg).toBe(true);
    expect(r.events.some((e: { type: string }) => e.type === 'lost')).toBe(false);
    // 연장 안 했고 유대 50 미만이면 원작도 보통 규칙(배틀 10회 미만 성장기 → 로스트)
    const fresh = { ...s.digimon[0], lifeExtended: false, bond: 0 };
    fresh.stageAge = lifespanOf(fresh) - 1;
    const r2 = tickOnce({ ...s, clock: 10 * 60 + 4, digimon: [fresh, s.digimon[1]] });
    expect(r2.save.digimon.find((x: Digimon) => x.uid === 1)).toBeUndefined();
  });
});

describe('시설 상시 효과의 케이지 레벨 배율 (원본 overlay18 0x2119710, 형규 지정 2026-12-25)', () => {
  it('HP만 ×2·×3, 스트레스·유대는 ×1', () => {
    const no = getCage('온천').no;
    const at = (lv: number) => facilityCareEffects(no, lv);
    const pick = (lv: number, kind: string) => at(lv).filter((e) => e.kind === kind).map((e) => e.amount);
    expect(pick(1, 'stress')).toEqual(pick(0, 'stress'));
    expect(pick(2, 'stress')).toEqual(pick(0, 'stress'));
    expect(pick(1, 'hp')).toEqual(pick(0, 'hp').map((a) => a * 2));
    expect(pick(2, 'hp')).toEqual(pick(0, 'hp').map((a) => a * 3));
    expect(pick(2, 'bond')).toEqual(pick(0, 'bond'));
  });
});

describe('타이틀 매치 목록 칸 값 (원작 schedule_item, arm9 0x02088B94)', () => {
  it('별 = 표 +0x1C + 1, 등급·날짜·상금은 표 그대로, 챔피언십은 61번째 칸', () => {
    const t = TITLES.find((x) => x.name === '봄의 시작')!;
    expect(titleListEntry(t.id)).toEqual({ stars: 1, grade: 0, day: 3, prize: 5300 });
    expect(titleListEntry(TITLES.find((x) => x.name === '무한의 영혼')!.id)).toEqual({ stars: 8, grade: 4, day: 2, prize: 880000 });
    expect(titleListEntry('prelim')).toEqual(CHAMP_LIST_ENTRY);
    expect(titleListEntry('nope')).toBeUndefined();
    for (const x of TITLES) expect(titleListEntry(x.id)!.stars).toBeGreaterThanOrEqual(1);
  });
});

describe('타이틀이 열리는 랭크 (원작 arm9 0x02088698: 등급 ≤ 랭크 번호 ÷ 2)', () => {
  it('등급 g는 웹판 랭크 2g + 1부터, 별 수(minRank)와 상관없다', () => {
    const by = (n: string) => TITLES.find((t) => t.name === n)!;
    expect(titleOpenRank(by('물의 제왕'))).toBe(1); // 등급 0, 별 2 — 그린부터
    expect(titleOpenRank(by('곤충의 왕'))).toBe(3); // 등급 1, 별 2 — 레드부터
    expect(titleOpenRank(by('무한의 영혼'))).toBe(9); // 등급 4 — 챔프부터
    const at = (rank: number) => TITLES.filter((t) => rank >= titleOpenRank(t)).length;
    expect(at(8)).toBe(TITLES.filter((t) => (t.grade ?? 0) <= 3).length);
    expect(at(9)).toBe(TITLES.length);
  });
  it('플래티넘(8)은 등급 4 타이틀 날에도 목록에 없고, 챔프가 되면 나온다', () => {
    const big = TITLES.find((t) => t.name === '무한의 영혼')!;
    const day = (big.season * 8 + big.day - 1) * 1440 + 8 * 60;
    const plat: SaveData = { ...freshSave(0), clock: day, titles: rankUp(8) };
    expect(tamerRank(plat)).toBe(8);
    expect(todaysMatches(plat).some((m) => m.id === big.id)).toBe(false);
    expect(todaysMatches({ ...plat, champion: true }).some((m) => m.id === big.id)).toBe(true);
  });
});

describe('사육 용량 G (원본 종 표 +33, 2026-12-25 확인)', () => {
  it('배 크기(+32)와 사육 용량(+33)은 다른 칸, 알은 12G, 조그레스 종은 jogressCap', () => {
    expect(getSpecies('코로몬')).toMatchObject({ size: 8, cap: 12 });
    expect(getSpecies('워그레이몬')).toMatchObject({ size: 24, cap: 32 });
    const egg = { ...newDigimon(1, '코로몬'), isEgg: true };
    expect(usedCapacity({ ...freshSave(0), digimon: [egg, newDigimon(2, '코로몬')] })).toBe(24); // 알도 12G (원본 알 칸 +0x1D)
    expect(STAGE_CAP_MAX[5]).toBe(32); expect(STAGE_CAP_MAX[6]).toBe(32);
    for (const r of JOGRESS) expect(getSpecies(r.result).cap).toBe(jogressCap(getSpecies(r.parts[0]).cap + getSpecies(r.parts[1]).cap, STAGE_CAP_MAX[getSpecies(r.result).stage]));
    expect([30, 32, 34, 36, 40, 44, 52, 64].map((n) => jogressCap(n, 32))).toEqual([30, 32, 32, 34, 36, 38, 42, 48]); // 34 → 33 → 최대 넘는 홀수 −1
    for (let n = 1; n < 80; n++) expect(jogressCap(n + 1, 32)).toBeGreaterThanOrEqual(jogressCap(n, 32)); // 경계에서 줄지 않는다
    expect(['파일드라몬', '실피드몬', '토우몬', '오메가몬', '엑자몬'].map((n) => getSpecies(n).cap)).toEqual([32, 32, 30, 42, 48]);
  });
  it('타이틀 체중 조건도 사육 용량 G로 본다 (개체 +0x10 = 종 표 +34 = +33)', () => {
    const t = TITLES.find((x) => x.minWeight)!;
    expect(t.minWeight).toBe(24);
    const heavy = { ...newDigimon(1, '워그레이몬') }, light = { ...newDigimon(2, '그레이몬') };
    expect(entryProblems(t, [heavy]).some((p) => p.includes('체중'))).toBe(false);
    expect(entryProblems(t, [light]).some((p) => p.includes('체중'))).toBe(true);
  });
});

describe('디지몬 이름 붙이기 (0.51.0, 형규 지정)', () => {
  it('8글자까지, 비우면 종 이름, 알은 안 됨, 진화해도 유지, 배틀 이름에 쓰임', async () => {
    const { renameDigimon, DIGIMON_NAME_MAX, cleanDigimonName } = await import('../src/core/care');
    expect(DIGIMON_NAME_MAX).toBe(8);
    let s: SaveData = { ...freshSave(0), digimon: [newDigimon(1, '코로몬'), { ...newDigimon(2, '코로몬'), isEgg: true }] };
    let r = renameDigimon(s, 1, '  꼬마  용 ');
    expect(r.ok).toBe(true); s = r.save;
    expect(s.digimon[0].nick).toBe('꼬마 용');
    expect(renameDigimon(s, 1, '브레이크드라야').ok).toBe(true);
    expect(renameDigimon(s, 1, '아홉글자가넘는이름').ok).toBe(false);
    expect(renameDigimon(s, 2, '알').ok).toBe(false);
    expect(cleanDigimonName('<b>x</b>')).toBe('bx/b');
    expect(entrantOf(s.digimon[0]).name).toBe('꼬마 용');
    const evolved = { ...s.digimon[0], speciesId: '아구몬' };
    expect(createBattle([entrantOf(evolved)], [entrantOf(newDigimon(9, '아구몬'))]).units[0].name).toBe('꼬마 용');
    r = renameDigimon(s, 1, '');
    expect(r.save.digimon[0].nick).toBeUndefined();
    expect(renameDigimon(s, 1, '코로몬').save.digimon[0].nick).toBeUndefined();
  });
});

describe('상점 개수 조절 (형규 지정 2026-12-27)', () => {
  const base = { ...freshEggSave(0), bits: 1000, meat: 50 };
  const meat = () => shopItems(base).find((i) => i.id === 'meat')!;
  it('원하는 개수만큼 사고, 고기 ×5 묶음은 묶음 수만큼 늘어난다', () => {
    const r = buyMany(base, meat(), 5);
    expect(r.ok).toBe(true);
    expect(r.bought).toBe(5);
    expect(r.save.meat).toBe(75);
    expect(r.save.bits).toBe(750);
    expect(r.message).toContain('5묶음(25개) 구입');
  });
  it('bit가 모자라면 살 수 있는 만큼만, 하나도 못 사면 실패', () => {
    const r = buyMany({ ...base, bits: 120 }, meat(), 10);
    expect(r.bought).toBe(2);
    expect(r.save.bits).toBe(20);
    expect(r.message).toContain('bit가 모자라');
    expect(buyMany({ ...base, bits: 10 }, meat(), 5).ok).toBe(false);
  });
  it('보관 한도를 넘지 않는다', () => {
    const s = { ...base, bits: 99999, meat: CARE_ITEM_MAX - 12 };
    expect(shopMaxBuy(s, meat())).toBe(2);
    const r = buyMany(s, meat(), 10);
    expect(r.save.meat).toBe(CARE_ITEM_MAX - 2);
    expect(r.message).toContain(`최대 ${CARE_ITEM_MAX}개`);
  });
  it('케이지처럼 한 번만 사는 상품은 개수를 넣어도 1개', () => {
    const cage = shopItems({ ...base, bits: 999999 }).find((i) => !i.stock)!;
    expect(shopMaxBuy({ ...base, bits: 999999 }, cage)).toBe(1);
    expect(buyMany({ ...base, bits: 999999 }, cage, 5).bought).toBe(1);
  });
});


describe('도감 상세 자료 (원작 도감 네 쪽, 형규 지적 2026-12-28)', () => {
  it('진화 전·후, 조그레스, 기술 수치, 사냥 등장 지역', async () => {
    const { dexDetail } = await import('../src/core/dex-detail');
    const a = dexDetail('아구몬');
    expect(a.pre).toEqual(['코로몬']);
    expect(a.next).toContain('그레이몬');
    expect(a.skills[0]).toMatchObject({ name: '헤비 플레임', power: 300, tp: 6, range: '원거리', element: '열' });
    expect(a.skills[0].dbTextIndex).toBe(446);
    expect(a.hunt.map((h) => h.field)).toContain('대초원');
    const o = dexDetail('오메가몬');
    expect(o.jogressFrom).toEqual(['워그레이몬', '메탈가루몬']);
    expect(dexDetail('엑스브이몬').jogressAs).toEqual([{ partner: '스팅몬', result: '파일드라몬' }]);
  });
});

describe('도감 프로필: 웹판 추가 디지몬 (형규 지정 2026-12-28)', () => {
  it('추가 디지몬은 모두 프로필 글이 있고 원작 종은 null', async () => {
    const { dexDetail } = await import('../src/core/dex-detail');
    const { ADDED_DIGIMON } = await import('../src/core/data');
    for (const id of Object.keys(ADDED_DIGIMON)) {
      const p = dexDetail(id).addedProfile;
      expect(p, id).toBeTruthy();
      expect(p!.length, id).toBeGreaterThan(30);
    }
    expect(dexDetail('아구몬').addedProfile).toBeNull();
    expect(dexDetail('파일드라몬').addedProfile).toMatch(/엑스브이몬과 스팅몬/);
  });
});

describe('팀 이름 (원작 배틀 로비 txt_list 1819)', () => {
  it('8글자까지, 끝의 팀은 떼고 빈 이름이면 기본으로', () => {
    const s = freshEggSave(0, () => 0.5);
    const a = renameTeam(s, ' 그린 테이머팀 ');
    expect(a.ok).toBe(true); expect(a.save.teamName).toBe('그린 테이머');
    expect(renameTeam(s, '아주아주긴팀이름이다').ok).toBe(false);
    expect('teamName' in renameTeam(a.save, '  ').save).toBe(false);
    expect(renameTeam(s, '<b>불꽃').save.teamName).toBe('b불꽃');
  });
});

describe('밤에도 나이가 오른다 (형규 원작 확인 2026-12-29: 깜몬이 3일차 아침 시간 진화로 코로몬)', () => {
  it('밤 9시간 = 270틱, 1일차 아침 부화 → 3일차 같은 시각 진화', () => {
    expect(NIGHT_AGE_TICKS).toBe(270);
    let s = freshEggSave(0, seeded(3));
    s = { ...s, digimon: s.digimon.map((d) => ({ ...d, eggTaps: 3 })) };
    let hatched = -1, evolved = -1;
    for (let i = 0; i < 4 * 1440 && evolved < 0; i++) {
      if (isNight(s)) { s = endDay(s, seeded(i)).save; continue; }
      s = { ...s, digimon: s.digimon.map((d) => ({ ...d, hunger: 80 })) };
      const r = tickFarm(s, seeded(i));
      s = r.save;
      for (const e of r.events) { if (e.type === 'hatched') hatched = s.clock; if (e.type === 'evolved') evolved = s.clock; }
    }
    expect(dateOf(hatched).day).toBe(1);
    expect(dateOf(evolved).day).toBe(3);
    expect(evolved - hatched).toBe(2 * 1440);
  });
});

describe('일반 공격은 근처 상대를 모두 맞힌다 (형규 지정 2026-12-29, 원본 0x2120FB8 판정 상자 검사)', () => {
  const e = { speciesId: '아구몬', stats: { hp: 10000, tp: 0, atk: 50, def: 10, int: 10, spd: 10 }, personality: '솔직' as const, mode: '일반' as const };
  it('붙어 있는 세 마리는 한 번에 맞고, 등 뒤나 멀리 있는 상대는 맞지 않는다', () => {
    const state = createBattle([e], [e, e, e]);
    const [me, a, b, c] = state.units;
    me.x = 100; me.y = 100; a.x = 112; a.y = 100; b.x = 114; b.y = 108; c.x = 116; c.y = 92;
    expect(BattleCore.splashTargets(state, me, a).map((u) => u.id).sort()).toEqual([b.id, c.id].sort());
    c.x = 88; // 등 뒤
    expect(BattleCore.splashTargets(state, me, a).map((u) => u.id)).toEqual([b.id]);
    b.x = 200; // 멀리
    expect(BattleCore.splashTargets(state, me, a)).toEqual([]);
  });
  it('판정 상자 (2026-12-30): 원본 셀 경계 사각형, 보는 쪽으로 폭/4, 위아래 높이/8씩 (원본 0x2120FB8)', () => {
    type SB = { c: number[][]; hit: number; s: Record<string, [number, number[][]]>; from: string };
    const data = hitboxes as unknown as { pad: Record<string, number>; boxes: Record<string, SB> };
    // 알을 뺀 모든 종에 상자가 있다. 원작 216종은 원본 셀(ncer), 추가 종은 그림 상자 + 원작 여유분 가운데값(hd)
    for (const id of Object.keys(SPECIES)) if (getSpecies(id).stage > 0) expect(data.boxes[getSpecies(id).id], id).toBeTruthy();
    expect(data.pad).toEqual({ l: 2, r: 2, t: 3, b: 1 });
    const agu = data.boxes['아구몬'];
    expect(agu.from).toBe('ncer');
    expect(agu.c[agu.s['0'][1][0][0]]).toEqual([-8, 8, -21, 3]); // 대기 첫 칸
    expect(agu.c[agu.hit]).toEqual([-16, 8, -21, 3]); // 일반 공격 때리는 칸
    const at = { speciesId: '아구몬', x: 120, y: 111 }; // 원본 좌표 x 104, 발끝 y (111+14)×272/250 = 136
    // 오른쪽을 보면 뒤집혀 [-8, 16], 폭 24 → +6. 높이 24 → 위 −3, 아래 +3
    expect(BattleCore.attackBox(at, true)).toEqual({ l: 102, r: 126, t: 112, b: 142 });
    expect(BattleCore.attackBox(at, false)).toEqual({ l: 82, r: 106, t: 112, b: 142 });
    // 추가 종의 공격 상자도 원작 같은 몸집의 종과 비슷한 길이 (형규 지적: 8px 올림은 너무 길었다)
    const reach = (id: string) => BattleCore.attackBox({ speciesId: id, x: 0, y: 0 }, true).r;
    expect(reach('워그레이몬')).toBeGreaterThan(reach('아구몬'));
    expect(reach('엑스브이몬')).toBeLessThanOrEqual(reach('그레이몬'));
    expect(reach('파일드라몬')).toBeLessThanOrEqual(reach('메탈그레이몬'));
  });
  it('맞는 쪽 상자는 그 순간 자세의 칸 (공격 동작·반응 중 높이), 아무도 닿지 않으면 헛손질 (2026-12-30)', () => {
    const state = createBattle([e], [e]);
    const [me, foe] = state.units;
    me.x = 100; me.y = 100; foe.x = 112; foe.y = 100;
    const idle = BattleCore.hitBody(foe, false, state);
    foe.pose = { seq: 10, t0: state.t - 20 / 60 }; // 일반 공격 두 번째 칸(때리는 칸)
    expect(BattleCore.hitBody(foe, false, state)).not.toEqual(idle);
    foe.pose = undefined;
    foe.react = { plan: BattleCore.reactionPlan(3), i: 10, dx: 1, dy: 0 }; // 날아가는 중: 떠 있는 만큼 위로
    const flying = BattleCore.hitBody(foe, false, state);
    expect(flying.b).toBeLessThan(idle.b);
    foe.react = undefined;
    // 노린 상대가 상자 밖(위아래로 멀리)이면 아무도 맞지 않고 swing
    foe.y = 100 + 60; foe.x = 105;
    expect(BattleCore.meleeTargets(state, me, foe)).toEqual([]);
    // 실제 스텝: 접촉 거리(원본 32 미만)라 공격은 하지만 상자에 닿지 않아 헛손질
    foe.y = 100 + 26; foe.x = 104; foe.cd = 99;
    expect(BattleCore.meleeTargets(state, me, foe)).toEqual([]);
    const ev: BattleEvent[] = [];
    for (let i = 0; i < 30 && !ev.some((x) => x.type === 'swing'); i++) { me.x = 100; me.y = 100; foe.x = 104; foe.y = 126; foe.cd = 99; ev.push(...BattleCore.stepBattle(state, () => 0.5)); }
    expect(ev).toContainEqual({ type: 'swing', from: me.id, to: foe.id });
    expect(ev.some((x) => x.type === 'hit' && x.from === me.id)).toBe(false);
  });
  it('실제 배틀 스텝에서도 한 번의 일반 공격으로 여러 hit가 나온다', () => {
    const state = createBattle([e], [e, e, e]);
    const [me, ...foes] = state.units;
    me.x = 100; me.y = 100; foes.forEach((f, i) => { f.x = 112 + i; f.y = 96 + i * 4; f.cd = 99; });
    me.cd = 0; me.target = foes[0].id;
    let hits: BattleEvent[] = [];
    for (let i = 0; i < 40 && !hits.length; i++) hits = stepBattle(state, () => 0.5).filter((x) => x.type === 'hit' && x.from === me.id);
    expect(hits.length).toBe(3);
    expect(new Set(hits.map((h) => (h as { to: number }).to)).size).toBe(3);
  });
});

describe('조그레스 케이지 해금·황제드라몬 (형규 지정 2026-12-30)', () => {
  it('예선 첫 우승이면 살 수 있고 값은 50만', () => {
    const s = freshEggSave(0, () => 0.5);
    expect(cageUnlocked(s, '조그레스 케이지')).toBe(false);
    expect(cageUnlocked({ ...s, qualifiedYear: 2 }, '조그레스 케이지')).toBe(true);
    expect(cageUnlocked({ ...s, champion: true }, '조그레스 케이지')).toBe(true);
    expect(cagePrice('조그레스 케이지')).toBe(500_000);
  });
  it('황제드라몬은 조그레스 궁극체 상위 끝 칸, 시작값은 원작 그대로', () => {
    expect(statBounds('황제드라몬', 'atk').max).toBe(369);
    expect(statBounds('황제드라몬', 'def').max).toBe(369);
    expect(statBounds('황제드라몬', 'spd').max).toBe(369);
    expect(statBounds('황제드라몬', 'hp').max).toBe(6990);
    expect(statBounds('황제드라몬', 'int').max).toBe(309);
    expect(statBounds('황제드라몬', 'atk').min).toBe(statBounds('오메가몬', 'atk').min);
  });
});

describe('상대 연차 상승 (웹판, 형규 지정 2027-01-01)', () => {
  const YEAR = 32 * 24 * 60, at = (y: number) => (y - 1) * YEAR + 8 * 60;
  const id = '아폴로몬', b = (k: 'hp' | 'atk') => statBounds(id, k);
  const base = { hp: b('hp').min, tp: statBounds(id, 'tp').min, atk: b('atk').min, def: statBounds(id, 'def').min, int: statBounds(id, 'int').min, spd: statBounds(id, 'spd').min };
  it('연차 시계를 확인한다', () => { for (const y of [1, 2, 5]) expect(dateOf(at(y)).year).toBe(y); });
  it('0단계는 원작 값 그대로, 단계마다 종 폭의 정해진 %p만큼 오른다', () => {
    expect(grownStats(id, base, 0)).toEqual(base);
    const g = grownStats(id, base, 5), w = (k: 'hp' | 'atk') => b(k).max - b(k).min;
    expect(Math.abs(g.hp - (base.hp + w('hp') * FOE_GROWTH.hp * 5 / 100))).toBeLessThanOrEqual(10);
    expect(Math.abs(g.atk - (base.atk + w('atk') * FOE_GROWTH.atk * 5 / 100))).toBeLessThanOrEqual(1);
  });
  it('종 최고치를 넘으면 절반 속도로 계속 오른다', () => {
    const w = b('hp').max - b('hp').min;
    expect(Math.abs(grownStats(id, base, 10).hp - b('hp').max)).toBeLessThanOrEqual(10);
    expect(Math.abs(grownStats(id, base, 20).hp - (b('hp').max + w * 0.5))).toBeLessThanOrEqual(10);
  });
  it('TP는 종 최고치를 넘지 않는다', () => {
    expect(grownStats(id, base, 25).tp).toBe(statBounds(id, 'tp').max);
    expect(grownStats(id, base, 60).tp).toBe(statBounds(id, 'tp').max);
    expect(grownStats(id, base, 60).atk).toBeGreaterThan(statBounds(id, 'atk').max);
  });
  it('원작이 종 최저보다 낮은 능력치는 그 차이를 안고 오른다', () => {
    const low = { ...base, atk: base.atk - 30 };
    expect(grownStats(id, low, 5).atk).toBe(grownStats(id, base, 5).atk - 30);
  });
  it('프리는 2년차부터 한 단계씩', () => { expect([1, 2, 4].map((y) => freeGrowthSteps({ clock: at(y) }))).toEqual([0, 1, 3]); });
  it('타이틀은 처음 딸 때까지 그대로, 딴 해부터 지난 해만큼', () => {
    const m = TITLES[0], s0 = { ...freshEggSave(), clock: at(3) };
    expect(titleGrowthSteps(s0, m.id)).toBe(0);
    const won = applyMatch(s0, m, true);
    expect(won.titleYears?.[m.id]).toBe(3);
    expect(titleGrowthSteps(won, m.id)).toBe(0);
    expect(titleGrowthSteps({ ...won, clock: at(5) }, m.id)).toBe(2);
    expect(applyMatch({ ...won, clock: at(5) }, m, true).titleYears?.[m.id]).toBe(3);
  });
  it('옛 저장은 지금 해에 딴 것으로 채우고, 있는 기록은 지킨다', () => {
    const [a, c] = TITLES, old = { ...freshEggSave(), clock: at(4), titles: [a.id, c.id], titleYears: { [c.id]: 2 }, champion: true };
    const s = upgradeSave(old);
    expect(s.titleYears).toEqual({ [a.id]: 4, [c.id]: 2 });
    expect(s.championYears).toEqual([4]);
    expect(titleGrowthSteps(s, a.id)).toBe(0);
  });
  it('원본 상대 배열은 바꾸지 않는다', () => {
    const foes = [{ speciesId: id, stats: { ...base } }];
    expect(growFoes(foes, 0)).toBe(foes);
    growFoes(foes, 3);
    expect(foes[0].stats).toEqual(base);
  });
});

import { CHAMP_EVOLUTIONS, CHAMP_JOGRESS_TEAMS, championshipLevel, championshipLineup, championshipPlan, raisedStats } from '../src/core/championship-growth';
import { CHAMP_TEAMS as CUP_TEAMS, FINAL_ROUNDS as CUP_FINAL } from '../src/core/titles';
import { baseResist as cupResist, getSpecies as cupSpecies, statBounds as cupBounds } from '../src/core/data';
import { npcTeam as cupTeam } from '../src/core/battle';
import cupEvolutions from '../src/data/evolutions.txt?raw';
describe('챔피언십 상대 성장 (웹판, 형규 지정 2027-01-01)', () => {
  const YEAR = 32 * 24 * 60, at = (y: number) => (y - 1) * YEAR + 8 * 60;
  const all = [...CUP_TEAMS.prelim.flat(), ...CUP_TEAMS.final.flat()];
  const seeded = (x: number) => () => { x = (x * 1103515245 + 12345) % 2147483648; return x / 2147483648; };
  it('우승 횟수는 올해 전까지의 우승만 센다 (우승한 날 다시 나가도 그대로)', () => {
    expect(championshipLevel({ clock: at(3) })).toBe(0);
    expect(championshipLevel({ clock: at(4), championYears: [4] })).toBe(0);
    expect(championshipLevel({ clock: at(5), championYears: [4] })).toBe(1);
    expect(championshipLevel({ clock: at(13), championYears: [4, 8, 12] })).toBe(3);
  });
  it('첫 우승 전은 원작 그대로', () => {
    expect(championshipPlan('final', 0, 4)).toBeNull();
    for (const [id, rounds] of Object.entries(CUP_TEAMS)) rounds.forEach((pool, r) => {
      const a = championshipLineup(id, r, 0, seeded(7))!, no = championshipTeam(id, r, seeded(7))!;
      expect(pool).toContain(no);
      expect(a.foes).toEqual(npcTeamFoes(no, seeded(7)));
      expect(a.members.map((m) => m.nick)).toEqual(cupTeam(no)!.members.map((m) => m.nick));
    });
    expect(championshipLineup('m0', 0, 3, Math.random)).toBeNull();
  });
  it('완전체는 모두 진화표에 있는 궁극체로 진화한다', () => {
    const table = new Map(cupEvolutions.split(/\r?\n/).filter((l: string) => l.startsWith('5|')).map((l: string) => { const f = l.split('|'); return [f[1], f[2].split(',').map((x) => x.split(':')[0])] as const; }));
    expect(Object.keys(CHAMP_EVOLUTIONS).map(Number).sort((a, b) => a - b)).toEqual([...all].sort((a, b) => a - b));
    for (const no of all) cupTeam(no)!.members.forEach((m, i) => {
      const to = CHAMP_EVOLUTIONS[no][i], name = `${no} ${m.speciesId} → ${to}`;
      if (cupSpecies(m.speciesId).stage === 6) { expect(to, name).toBeNull(); return; }
      expect(table.get(m.speciesId), name).toContain(to);
      expect(cupSpecies(to!).stage, name).toBe(6);
    });
  });
  it('본선은 결승 팀부터, 예선은 2번 우승마다 한 마리씩 진화하고 별명은 그대로다', () => {
    const stages = (id: string, r: number, lv: number) => championshipLineup(id, r, lv, () => 0)!.foes.filter((f) => cupSpecies(f.speciesId).stage === 6).length;
    expect([0, 1].map((lv) => championshipLineup('final', 4, lv, () => 0.99)!.foes[1].speciesId)).toEqual(['스컬그레이몬', '스컬맘모스몬']);
    expect(stages('final', 0, 4)).toBe(2); expect(stages('final', 0, 5)).toBe(3);
    expect([1, 2, 4, 6].map((lv) => stages('prelim', 0, lv))).toEqual([0, 1, 2, 3]);
    const a = championshipLineup('prelim', 0, 6, () => 0)!;
    expect(a.members.map((m) => m.nick)).toEqual(cupTeam(71)!.members.map((m) => m.nick));
    expect(a.members.map((m) => m.speciesId)).toEqual(a.foes.map((f) => f.speciesId));
    expect(a.foes[0].resist).toEqual(cupResist('피노키몬'));
  });
  it('능력치는 원작보다 낮아지지 않고, 많이 우승할수록 오르며, TP는 종 최고치를 넘지 않는다', () => {
    for (const id of ['아폴로몬', '기가시드라몬', '헤라크레스캅테리몬']) {
      const low = Object.fromEntries((['hp', 'tp', 'atk', 'def', 'int', 'spd'] as const).map((k) => [k, cupBounds(id, k).min])) as ReturnType<typeof raisedStats>;
      let before = low;
      for (const lv of [1, 2, 5, 10, 30]) {
        const now = raisedStats(id, low, championshipPlan('final', lv, 4)!);
        for (const k of ['hp', 'tp', 'atk', 'def', 'int', 'spd'] as const) expect(now[k]).toBeGreaterThanOrEqual(before[k]);
        expect(now.tp).toBeLessThanOrEqual(cupBounds(id, 'tp').max);
        before = now;
      }
      expect(raisedStats(id, { ...low, tp: 9999 }, championshipPlan('final', 30, 4)!).tp).toBe(9999);
    }
    expect(championshipPlan('final', 99, 4)).toMatchObject({ training: 75, potential: 0.8, eggs: 20 });
    expect(championshipPlan('prelim', 99, 2)).toMatchObject({ training: 40, potential: 0.5, eggs: 10 });
  });
  it('조그레스 팀은 5번 우승한 뒤 결승에만, 절반쯤 나온다', () => {
    const names = CHAMP_JOGRESS_TEAMS.map((t) => t.name), last = CUP_FINAL.length - 1, rng = seeded(11);
    const seen = (r: number, lv: number) => { let n = 0; for (let i = 0; i < 400; i++) { const t = championshipLineup('final', r, lv, rng)!; if (names.includes(t.name)) { n += 1; expect(t.foes.every((f) => f.stats.hp === cupBounds(f.speciesId, 'hp').min)).toBe(true); } } return n; };
    expect(seen(last, 4)).toBe(0); expect(seen(last - 1, 9)).toBe(0);
    const n = seen(last, 5); expect(n).toBeGreaterThan(160); expect(n).toBeLessThan(240);
    const orig = new Set([...FREE_FOES.values()].map((f) => f.nick)); for (const no of all) cupTeam(no)!.members.forEach((m) => orig.add(m.nick));
    for (const t of CHAMP_JOGRESS_TEAMS) for (const [id, nick] of t.members) { expect(cupSpecies(id).stage).toBe(6); expect(orig.has(nick), nick).toBe(false); expect(nick.endsWith('몬')).toBe(false); }
  });
});

import { CHAMPION_BONUS, canRaisePotential, championBonusPercent, championPicksLeft, championWins, raisedPotential, raisePotential } from '../src/core/champion-reward';
describe('챔피언십 우승 보상 (웹판, 형규 지정 2027-01-01)', () => {
  const years = (n: number) => Array.from({ length: n }, (_, i) => (i + 1) * 4);
  it('능력치 보너스는 두 번째 우승부터 1%씩, 11번째에 10%로 끝난다', () => {
    expect([0, 1, 2, 5, 10, 11, 20].map((n) => championBonusPercent({ championYears: years(n) }))).toEqual([0, 0, 1, 4, 9, 10, 10]);
    expect(championBonusPercent({})).toBe(0);
    expect(CHAMPION_BONUS.maxPercent).toBe(10);
  });
  it('디지에그화 보너스와 합쳐 배틀·HP에 들어가고, 배틀 뒤 HP는 훈련 HP로 되돌린다', () => {
    const d = { ...newDigimon(1, '워그레이몬', () => 0.5), eggs: 20 }, hp = d.stats.hp;
    expect(effectiveStats(d, 10).atk).toBe(d.stats.atk + Math.floor(d.stats.atk * 15 / 100));
    expect(effectiveStats(d)).toEqual(effectiveStats(d, 0));
    const e = entrantOf({ ...d, hpNow: hp }, undefined, 10);
    expect(e.stats).toEqual(effectiveStats(d, 10)); expect(e.hp).toBe(e.stats.hp);
    expect(applyBattleResult(d, true, false, () => 0, false, e.stats.hp, { kind: 'free', tamerPercent: 10 }).hpNow).toBe(hp);
  });
  it('통신 대전 코드는 우승 보너스까지 받아들인다', () => {
    const d = { ...newDigimon(1, '워그레이몬', () => 0.5), eggs: 100, potential: { atk: 1 } }; d.stats = { ...d.stats, atk: potentialCap(statBounds('워그레이몬', 'atk').max, 1, 'atk') };
    const r = decodeLinkTeam(encodeLinkTeam([d], '형규', 10));
    expect(r.ok && r.team.members[0].stats.atk).toBe(effectiveStats(d, 10).atk);
  });
  it('개체값은 등급 안의 자리를 지키며 한 단계 오르고 S는 더 오르지 않는다', () => {
    for (let p = 0; p < 0.9; p += 0.01) {
      const n = raisedPotential(p)!;
      expect('DCBAS'.indexOf(potentialGrade(n)), String(p)).toBe('DCBAS'.indexOf(potentialGrade(p)) + 1);
      expect(n).toBeGreaterThan(p); expect(n).toBeLessThanOrEqual(1);
    }
    expect(raisedPotential(0.55)).toBeCloseTo(0.8); expect(raisedPotential(0.9)).toBeNull(); expect(raisedPotential(1)).toBeNull(); expect(raisedPotential(undefined)).toBeNull();
  });
  it('우승마다 한 번(첫 우승 포함) 쓰고, 남은 횟수가 없거나 알·S면 저장이 그대로다', () => {
    const d = { ...newDigimon(1, '아구몬', () => 0.5), potential: { hp: 0.95, atk: 0.5 } };
    const s = { ...freshEggSave(), champion: true, championYears: [4], digimon: [d] };
    expect(championWins(s)).toBe(1); expect(championPicksLeft(s)).toBe(1);
    expect(raisePotential(s, 1, 'hp')).toBe(s); expect(raisePotential(s, 2, 'atk')).toBe(s); expect(raisePotential(s, 1, 'def')).toBe(s);
    expect(canRaisePotential(s, { ...d, isEgg: true }, 'atk')).toBe(false);
    const t = raisePotential(s, 1, 'atk');
    expect(potentialGrade(t.digimon[0].potential!.atk)).toBe('A'); expect(t.digimon[0].potential!.hp).toBe(0.95); expect(t.digimon[0].stats).toEqual(d.stats);
    expect(championPicksLeft(t)).toBe(0); expect(raisePotential(t, 1, 'atk')).toBe(t);
    expect(championPicksLeft({ ...t, championYears: [4, 8] })).toBe(1);
  });
  it('같은 해에 다시 우승해도 보상은 한 번이고, 옛 저장의 우승은 1번으로 센다', () => {
    const YEAR = 32 * 24 * 60, last = CUP_FINAL[CUP_FINAL.length - 1];
    const s = { ...freshEggSave(), clock: 3 * YEAR + 20 * 24 * 60 + 480, qualifiedYear: 3, champYear: 4, finalRound: CUP_FINAL.length - 1 };
    const a = applyMatch(s, last, true); expect(championWins(a)).toBe(1);
    expect(championWins(applyMatch({ ...a, champYear: 4, finalRound: CUP_FINAL.length - 1 }, last, true))).toBe(1);
    const old = upgradeSave({ ...freshEggSave(), champion: true, championPicks: 9 });
    expect(championWins(old)).toBe(1); expect(championPicksLeft(old)).toBe(0);
    expect(championPicksLeft(upgradeSave({ ...freshEggSave(), champion: true }))).toBe(1);
  });
});

import { nextRegistryReward, prizeBonus, registerDigimon, registerReason, registryBonus, registryCount, registryMaxScore, registryPoint, registryScore, REGISTRY_REWARDS, REGISTRY_STAT_MAX, tamerBonusPercent } from '../src/core/registry';
import { SPECIES as regSpecies, isJogressCurve as regJog } from '../src/core/data';
describe('디지몬 등록 (웹판, 형규 지정 2027-01-01)', () => {
  const base = () => ({ ...freshEggSave(), champion: true, championYears: [4], digimon: [newDigimon(1, '깜몬', () => 0.5), newDigimon(2, '워그레이몬', () => 0.5), newDigimon(3, '오메가몬', () => 0.5)].map((d) => ({ ...d, eggs: 1 })) });
  const withScore = (n: number) => { const registry: Record<string, number> = {}; let left = n; for (const id of Object.keys(regSpecies)) { const p = registryPoint(id); if (p <= left) { registry[id] = 0; left -= p; } } expect(left).toBe(0); return registry; };
  it('점수는 유년기Ⅰ부터 1·1·2·3·4·5, 조그레스는 완전체 5·궁극체 6', () => {
    expect(['깜몬', '토코몬', '아구몬', '그레이몬', '메탈그레이몬', '워그레이몬', '파일드라몬', '오메가몬'].map(registryPoint)).toEqual([1, 1, 2, 3, 4, 5, 5, 6]);
    for (const id of Object.keys(regSpecies)) expect(registryPoint(id), id).toBeGreaterThan(0);
    expect(registryPoint('없는몬')).toBe(0);
    expect(registryMaxScore()).toBeGreaterThanOrEqual(734);
  });
  it('보상 단계는 점수 순서이고 종류마다 늘어나며 능력치는 10%에서 끝난다', () => {
    const last: Record<string, number> = {}; let at = 0;
    for (const r of REGISTRY_REWARDS) { expect(r.at).toBeGreaterThan(at); at = r.at; expect(r.value).toBeGreaterThan(last[r.kind] ?? 0); last[r.kind] = r.value; }
    expect(last.stat).toBe(REGISTRY_STAT_MAX); expect(REGISTRY_STAT_MAX).toBe(10);
  });
  it('보상은 50점마다 하나씩, 모두 20단계다', () => { expect(REGISTRY_REWARDS.map((r) => r.at)).toEqual(Array.from({ length: 20 }, (_, i) => (i + 1) * 50)); });
  it('점수에 닿아야 보상이 바뀌고, 용량·상금·능력치에 들어간다', () => {
    expect(registryBonus({})).toEqual({ stat: 0, capacity: 0, prize: 0 });
    expect(registryBonus({ registry: withScore(49) }).capacity).toBe(0);
    expect(registryBonus({ registry: withScore(50) }).capacity).toBe(10);
    const s = { ...base(), registry: withScore(360) };
    expect(registryScore(s)).toBe(360);
    expect(registryBonus(s)).toEqual({ stat: 3, capacity: 20, prize: 15 });
    expect(nextRegistryReward(s)?.at).toBe(400);
    expect(capacityOf(s)).toBe(capacityOf(base()) + 20);
    expect(prizeBonus(s, 1405)).toBe(210); expect(prizeBonus(s, -50)).toBe(0);
    expect(tamerBonusPercent({ ...s, championYears: [4, 8, 12] })).toBe(5);
  });
  it('본선 우승 뒤에만, 알·이미 등록한 종·마지막 디지몬은 등록할 수 없다', () => {
    const s = base();
    expect(registerReason(s, s.digimon[1])).toBeNull();
    expect(registerReason({ ...s, champion: false }, s.digimon[1])).toContain('우승');
    expect(registerReason(s, { ...s.digimon[1], isEgg: true })).toContain('디지에그');
    expect(registerReason({ ...s, registry: { 워그레이몬: 0 } }, s.digimon[1])).toContain('이미');
    expect(registerReason({ ...s, digimon: [s.digimon[1]] }, s.digimon[1])).toContain('마지막');
    expect(registerDigimon(s, 99)).toMatchObject({ ok: false, save: s });
  });
  it('디지에그화를 한 번도 거치지 않은 디지몬(사냥으로 잡은 디지몬)은 등록할 수 없다 (형규 지정 2027-01-02)', () => {
    const s = base(), wild = { ...s.digimon[1], eggs: 0 };
    expect(registerReason(s, wild)).toContain('디지에그화');
    expect(registerDigimon({ ...s, digimon: [s.digimon[0], wild] }, 2).ok).toBe(false);
    // 조그레스한 몸은 한쪽만 거쳤어도 된다
    const partner = newDigimon(9, '메탈가루몬', () => 0.5), body = { ...s.digimon[2], eggs: 0 };
    expect(registerReason(s, { ...body, jogress: { partner } })).toContain('디지에그화');
    expect(registerReason(s, { ...body, jogress: { partner: { ...partner, eggs: 2 } } })).toBeNull();
  });
  it('등록하면 사육장에서 떠나고 점수와 새 단계를 알려 준다', () => {
    const s = { ...base(), registry: withScore(45) };
    const id = s.registry['워그레이몬'] === undefined ? 2 : 3, r = registerDigimon(s, id);
    expect(r.ok).toBe(true); expect(r.save.digimon.some((d) => d.uid === id)).toBe(false);
    expect(registryScore(r.save)).toBe(id === 2 ? 50 : 51); expect(r.gained.map((g) => g.at)).toEqual([50]);
    expect(r.save.huntReleasedList).toEqual(s.huntReleasedList); expect(s.digimon).toHaveLength(3);
    expect(registryCount(r.save)).toBe(registryCount(s) + 1);
    expect(registryScore(registerDigimon(base(), 3).save)).toBe(6);
  });
  it('옛 저장은 빈 기록으로 읽고, 깨진 기록은 버린다', () => {
    expect(upgradeSave(freshEggSave()).registry).toEqual({});
    expect(upgradeSave({ ...freshEggSave(), registry: [] as never }).registry).toEqual({});
    expect(upgradeSave({ ...freshEggSave(), registry: { 아구몬: 10, 그레이몬: 'x' as never } }).registry).toEqual({ 아구몬: 10 });
    expect(regJog('오메가몬')).toBe(true);
  });
});

describe('테이머 이름과 변경권 (형규 지정 2027-01-02)', () => {
  it('처음 정하면 변경권 1장, 바꾸면 한 장을 쓰고 그 뒤로는 못 바꾼다', () => {
    const s = freshEggSave(0, () => 0.5);
    expect(s.tamerName).toBeUndefined();
    expect(setTamerName(s, '   ').ok).toBe(false);
    expect(setTamerName(s, '아홉글자가넘는이름').ok).toBe(false);
    const a = setTamerName(s, ' <b>형규 ');
    expect(a.save).toMatchObject({ tamerName: 'b형규', tamerRenames: 1 });
    expect(setTamerName(a.save, 'b형규')).toMatchObject({ ok: false, save: { tamerRenames: 1 } });
    const b = setTamerName(a.save, '태일');
    expect(b.save).toMatchObject({ tamerName: '태일', tamerRenames: 0 });
    expect(setTamerName(b.save, '매튜')).toMatchObject({ ok: false, save: { tamerName: '태일' } });
  });
  it('옛 저장은 이름이 없는 채로 읽어 화면이 묻고, 깨진 값은 바로잡는다', () => {
    expect('tamerName' in upgradeSave(freshEggSave())).toBe(false);
    expect('tamerRenames' in upgradeSave({ ...freshEggSave(), tamerName: 3 as never, tamerRenames: 5 })).toBe(false);
    expect(upgradeSave({ ...freshEggSave(), tamerName: '태일', tamerRenames: 99 }).tamerRenames).toBe(1);
    expect(upgradeSave({ ...freshEggSave(), tamerName: '태일' }).tamerRenames).toBe(0);
  });
});

describe('진화 예고 (원본 overlay18 0x21169DC)', () => {
  const time = Object.values(SPECIES).find((s) => s.stage === 3 && s.evos.some((e) => e.cond.time && Object.keys(e.cond).length === 1))!;
  const to = time.evos.filter((e) => e.cond.time && Object.keys(e.cond).length === 1).map((e) => e.to);
  it('시간 진화는 수명의 80%가 지난 뒤에만 알려 준다', () => {
    const d = { ...newDigimon(1, time.id, () => 0.5), stageAge: 0 }, life = lifespanOf(d);
    expect(evolutionForecast(d, 9)).toEqual([]);
    expect(evolutionForecast({ ...d, stageAge: life * 0.8 }, 9)).toEqual([]);
    expect(evolutionForecast({ ...d, stageAge: life * 0.8 + 1 }, 9)).toEqual(to);
  });
  it('랭크 한도 세대·알·궁극체는 알려 주지 않는다', () => {
    const d = { ...newDigimon(1, time.id, () => 0.5), stageAge: 1e6 };
    expect(evolutionForecast(d, 1)).toEqual([]);
    expect(evolutionForecast({ ...d, isEgg: true }, 9)).toEqual([]);
    expect(evolutionForecast({ ...newDigimon(1, '워그레이몬', () => 0.5), stageAge: 1e6 }, 9)).toEqual([]);
  });
});

describe('궁극체 힌트 편지 (원본 overlay18 0x2116914, 글은 지금 진화표에서 만든다)', () => {
  const withMon = (id: string, extra: Partial<Digimon> = {}): SaveData => ({ ...freshEggSave(0, () => 0.5), digimon: [{ ...newDigimon(1, id, () => 0.5), ...extra }], pendingMails: [] });
  it('모든 완전체: 조건이 있는 궁극체 길이 있으면 한 통, 없으면 보내지 않는다', () => {
    let sent = 0;
    for (const sp of Object.values(SPECIES).filter((x) => x.stage === 5)) {
      const s = withMon(sp.id), r = queueHintMail(s, 1);
      const roads = sp.evos.filter((e) => !e.cond.time && SPECIES[e.to].stage === 6);
      if (!roads.length) { expect(r, sp.id).toBe(s); continue; }
      sent++;
      const id = r.pendingMails![0], mail = mailEvent(id, r)!;
      expect(mail.from).toBe('베테랑 테이머');
      const cond = roads.find((e) => mail.text === hintText(sp.name, e.cond))?.cond;
      expect(cond, `${sp.id}\n${mail.text}`).toBeTruthy();
      if (cond!.battles) expect(mail.text).toContain(`${cond!.battles}회`);
      for (const k of Object.keys(cond!.ap ?? {})) expect(mail.text).toContain(k);
      for (const line of mail.text.split('\n')) expect([...line].length, line).toBeLessThanOrEqual(24);
    }
    expect(sent).toBeGreaterThanOrEqual(42); // 원작 편지는 42종
  });
  it('지금 가장 가까운 길을 고르고, 읽으면 보관함에서도 같은 글이다', () => {
    const r = queueHintMail(withMon('메탈그레이몬', { nick: '메탈이', ap: { ...newDigimon(1, '메탈그레이몬').ap, 기계: 60, 바이러스: 40 } }), 1);
    const id = r.pendingMails![0], text = mailEvent(id, r)!.text;
    expect(text).toContain('메탈이(은)는'); expect(text).toMatch(/기계와 바이러스를|바이러스와 기계를/);
    const read = openMail(r, id).save;
    expect(mailArchive(read)[0]).toMatchObject({ text, kind: 'guide' });
  });
  it('원작처럼 메일함이 비어 있을 때, 완전체에게만', () => {
    const s = { ...withMon('메탈그레이몬'), pendingMails: [3] };
    expect(queueHintMail(s, 1)).toBe(s);
    const g = withMon('그레이몬'); expect(queueHintMail(g, 1)).toBe(g);
  });
});

describe('연습 배틀 (원작 모드 5, 웹판은 기록을 남기지 않음)', () => {
  it('HP 가득으로 시작하고 프로틴 분노는 쓰지 않는다', () => {
    const d = { ...newDigimon(7, '아구몬', () => 0.5), hpNow: 1, protein: 3 };
    const [e] = practiceEntrants([d]);
    expect(e.hp).toBeUndefined(); expect('rageSeconds' in e).toBe(false); expect(entrantOf(d).rageSeconds).toBeGreaterThan(0);
    const b = runBattle(practiceEntrants([d]), practiceEntrants([{ ...d, uid: 8 }]), seeded(3));
    expect(b.units.map((u) => u.team)).toEqual([0, 1]); expect(d.hpNow).toBe(1);
  });
  it('두 팀에 1~3마리씩, 겹치지 않게', () => {
    expect(practiceProblem([1], [])).not.toBe(''); expect(practiceProblem([1], [1])).not.toBe('');
    expect(practiceProblem([1, 2, 3, 4], [5])).not.toBe(''); expect(practiceProblem([1, 2], [5])).toBe('');
  });
});
import { setTamerName } from '../src/core/care';
import { evolutionForecast } from '../src/core/evolution';
import { hintText, queueHintMail } from '../src/core/events';
import { practiceEntrants, practiceProblem } from '../src/core/practice';

describe('진화 조건 가림: 색과 공개 (형규 지정 2027-01-02)', () => {
  const at = (id: string, x: Partial<Digimon> = {}) => ({ ...newDigimon(1, id, () => 0.5), ...x });
  it('모든 조건: 시간은 글 그대로, 페널티는 횟수만, 나머지는 통째로 ???. 가린 글에 필요한 수치가 새지 않는다', () => {
    for (const sp of Object.values(SPECIES)) for (const { cond } of sp.evos) for (const c of explain(at(sp.id, { penalties: 0 }), cond)) {
      if (c.label.startsWith('수명')) expect(c.mask).toBe(c.label);
      else if (c.label.startsWith('페널티')) expect(c.mask).toBe('페널티(발병) ???회 이상 (현재 0)');
      else expect(c.mask).toBe('???');
    }
  });
  it('진행도는 0~1이고 절반부터 노란색 기준을 넘는다', () => {
    const d = at('아구몬'), need = { ap: { 용: 40 }, battles: 10 } as const, run = (용: number, battles: number) => explain({ ...d, ap: { ...d.ap, 용 }, battles }, need).map((c) => [c.progress >= EVO_NEAR, c.met]);
    expect(run(19.9, 4)).toEqual([[false, false], [false, false]]);
    expect(run(20, 5)).toEqual([[true, false], [true, false]]);
    expect(run(40, 99)).toEqual([[true, true], [true, true]]);
  });
  it('조건을 채워 진화한 길을 적고, 기억 진화는 적지 않는다. 배틀 뒤 판정과 사육 틱 모두', () => {
    const evo = SPECIES['아구몬'].evos.find((e) => e.cond.battles && !e.cond.time)!;
    const d = at('아구몬', { battles: 99, wins: 99, evolvedAtBattles: 0, eggs: 9, ap: Object.fromEntries(Object.keys(newDigimon(1, '아구몬').ap).map((k) => [k, 99])) as never });
    const s = { ...freshEggSave(0, () => 0.5), digimon: [d], titles: TITLES.map((t) => t.id) };
    const r = evaluateEvolutions(s, () => 0.5), e = r.events[0] as { from: string; to: string };
    expect(r.save.evoRoutes).toEqual([evoRoute(e.from, e.to)]); expect(evo).toBeTruthy();
    const t = tickFarm(s, () => 0.5); const e2 = t.events.find((x) => x.type === 'evolved') as { from: string; to: string };
    expect(t.save.evoRoutes).toEqual([evoRoute(e2.from, e2.to)]);
    expect(evaluateEvolutions({ ...s, digimon: [at('아구몬')] }, () => 0.5).save.evoRoutes).toBeUndefined();
  });
  it('옛 저장은 키우는 디지몬이 거쳐 온 길로 채우고, 이미 있으면 그대로 둔다', () => {
    const d = at('그레이몬', { memory: { first: { 2: '코로몬', 3: '아구몬', 5: '메탈그레이몬' }, second: {} } });
    const old = { ...freshEggSave(0, () => 0.5), digimon: [d] }; delete old.evoRoutes;
    expect(upgradeSave(old).evoRoutes).toEqual(['코로몬>아구몬', '아구몬>그레이몬']);
    expect(upgradeSave({ ...old, evoRoutes: ['a>b'] }).evoRoutes).toEqual(['a>b']);
  });
});
import { EVO_NEAR } from '../src/core/evolution';
import { evoRoute } from '../src/core/care';

describe('챔피언십까지 남은 날 (원본 overlay9_1, 0.77.3)', () => {
  // 연차·계절(0 봄)·날짜 → 그날 7시
  const at = (year: number, season: number, day: number) => (((year - 1) * 4 + season) * 8 + day - 1) * 1440 + 7 * 60;
  const bronze = { ...freshSave(0), titles: TITLES.map((t) => t.id).filter((id) => /^m\d+$/.test(id)).slice(0, 40) };
  it('참가권이 없는 랭크에서는 보이지 않는다', () => {
    expect(championshipCountdown({ ...freshSave(0), clock: at(1, 0, 1) })).toBeNull();
    expect(tamerRank(bronze)).toBeGreaterThanOrEqual(5);
  });
  it('예선 참가권: 가을 5일 예선까지, 당일 0, 지나면 다음 예선', () => {
    expect(championshipCountdown({ ...bronze, clock: at(1, 0, 1) })).toEqual({ kind: 'prelim', days: 20 });
    expect(championshipCountdown({ ...bronze, clock: at(1, 2, 5) })).toEqual({ kind: 'prelim', days: 0 });
    expect(championshipCountdown({ ...bronze, clock: at(1, 2, 6) })).toEqual({ kind: 'prelim', days: 31 });
    // 본선 해(4년차)에는 예선이 없으므로 5년차 예선까지
    expect(championshipCountdown({ ...bronze, clock: at(3, 3, 1) })).toEqual({ kind: 'prelim', days: 20 + 8 + 32 });
  });
  it('예선 우승 뒤에는 4년마다 열리는 본선까지', () => {
    const ticket = { ...bronze, qualifiedYear: 2 };
    expect(championshipCountdown({ ...ticket, clock: at(4, 2, 1) })).toEqual({ kind: 'final', days: 4 });
    expect(championshipCountdown({ ...ticket, clock: at(4, 2, 5) })).toEqual({ kind: 'final', days: 0 });
    expect(championshipCountdown({ ...ticket, champion: true, clock: at(4, 2, 6) })).toEqual({ kind: 'final', days: 127 });
  });
  it('남은 날이 0인 날은 실제로 경기가 열리고, 아닌 날은 열리지 않는다', () => {
    for (const base of [bronze, { ...bronze, qualifiedYear: 1 }]) for (let day = 0; day < 32 * 5; day++) {
      const save = { ...base, clock: day * 1440 + 8 * 60 }, left = championshipCountdown(save)!;
      const open = championshipToday(save)?.id === left.kind;
      expect(left.days === 0).toBe(open);
    }
  });
  it('시각을 따로 주면 그 아침 기준으로 센다', () => {
    const save = { ...bronze, clock: at(1, 2, 4) + 900 };
    expect(championshipCountdown(save)!.days).toBe(1);
    expect(championshipCountdown(save, nextMorningClock(save))!.days).toBe(0);
  });
});

describe('케이지 정리 (형규 지정 2027-01-02)', () => {
  it('기본 케이지 정원은 30마리이고, 처음 가진 케이지에 미니 운동장이 없다', () => {
    expect(getCage('기본 케이지').capacity).toBe(30);
    expect(freshSave(0).cages).toEqual(['기본 케이지', '미니 양호실', '공터', '운동장']);
    expect(shopItems({ ...freshSave(0), bits: 1e6 }).some((i) => i.id.includes('미니 운동장'))).toBe(false);
  });
  it('옛 저장의 미니 운동장은 빼고, 레벨 업에 쓴 값을 돌려주며, 안의 디지몬은 기본 케이지로', () => {
    const base = withMon(freshSave(0), { speciesId: '아구몬', cage: '미니 운동장', cageInstance: 'start-field' });
    for (const [level, refund] of [[undefined, 0], [1, 5500], [2, 5500 + 8250]] as const) {
      const old = { ...base, bits: 100, cages: [...base.cages, '미니 운동장'], cageLevels: level ? { '미니 운동장': level, '운동장': 1 } : undefined };
      expect(removedCageRefund(old)).toBe(refund);
      const s = upgradeSave(old as SaveData);
      expect(s.cages).not.toContain('미니 운동장');
      expect(s.bits).toBe(100 + refund);
      expect(s.digimon[0].cage).toBe('기본 케이지');
      expect(s.digimon[0].cageInstance).toBe(null);
      if (level) expect(s.cageLevels).toEqual({ '운동장': 1 });
      expect(upgradeSave(s).bits).toBe(100 + refund);
    }
  });
});

import { MEGA_LOG, megaBonusPercent, megaCount, megaPicksLeft, nextMegaReward, megaTier } from '../src/core/mega-log';
import { raiseMegaPotential } from '../src/core/champion-reward';
import { CAPACITY_BY_RANK as rankCapacity } from '../src/core/titles';
describe('랭크 용량 (형규 지정 2027-01-02 B안)', () => {
  it('새 세대가 열리는 승급에서도 그 세대로 채울 수 있는 평균 마릿수가 줄지 않는다', () => {
    const size = (stage: number) => { const v = Object.keys(regSpecies).filter((id) => regSpecies[id].stage === stage && !regJog(id)).map((id) => regSpecies[id].cap); return v.reduce((a, b) => a + b, 0) / v.length; };
    const heads = rankCapacity.slice(1).map((g, i) => g / size(maxStageForRank(i + 1)));
    for (let i = 1; i < heads.length; i++) expect(heads[i], `랭크 ${i + 1}`).toBeGreaterThan(heads[i - 1]);
  });
});
describe('궁극체 이력 (웹판, 형규 지정 2027-01-02)', () => {
  const MEGAS = Object.keys(regSpecies).filter((id) => regSpecies[id].stage === 6);
  const withKinds = (n: number, uid = 1) => ({ ...newDigimon(uid, '워그레이몬', () => 0.5), megas: MEGAS.slice(0, n) });
  const perfect = (uid: number, from: string, more = {}) => ({ ...newDigimon(uid, from, () => 0.5), stageAge: 10 ** 7, hunger: 100, ...more });
  it('2종마다 능력치 1%, 10종에 5%까지이고 다른 보너스 %와 더한다', () => {
    expect([0, 1, 2, 3, 4, 5, 8, 9, 10, 11, 30].map((n) => megaBonusPercent(withKinds(n)))).toEqual([0, 0, 1, 1, 2, 2, 4, 4, 5, 5, 5]);
    const d = { ...withKinds(10), eggs: 20, stats: { hp: 2000, tp: 200, atk: 200, def: 200, int: 200, spd: 200 } };
    expect(effectiveStats(d, 10)).toEqual({ hp: 2400, tp: 240, atk: 240, def: 240, int: 240, spd: 240 }); // 5 + 5 + 10%
    expect(effectiveStats(withKinds(1)).atk).toBe(withKinds(1).stats.atk);
  });
  it('보상은 2·4·5·6·8·10종 순서이고 11종부터는 더 없다', () => {
    const list = []; for (let r = nextMegaReward(0); r; r = nextMegaReward(r.at)) list.push(r);
    expect(list).toEqual([{ at: 2, percent: 1 }, { at: 4, percent: 2 }, { at: 5, pick: true }, { at: 6, percent: 3 }, { at: 8, percent: 4 }, { at: 10, percent: 5, pick: true }]);
  });
  it('5종·10종에 이 디지몬에게만 쓰는 개체값 올리기 1회씩', () => {
    expect([4, 5, 9, 10, 20].map((n) => megaPicksLeft(withKinds(n)))).toEqual([0, 1, 1, 2, 2]);
    const s = { ...freshEggSave(), digimon: [{ ...withKinds(5), potential: { ...withKinds(5).potential!, atk: 0.5 } }, withKinds(4, 2)] };
    const once = raiseMegaPotential(s, 1, 'atk');
    expect(once.digimon[0].potential!.atk).toBeCloseTo(0.5 + 0.2667, 3); expect(megaPicksLeft(once.digimon[0])).toBe(0);
    expect(once.championPicks).toBe(s.championPicks); // 챔피언십 보상 횟수는 쓰지 않는다
    expect(raiseMegaPotential(once, 1, 'atk')).toBe(once);
    expect(raiseMegaPotential(s, 2, 'atk')).toBe(s);
  });
  it('진화해서 된 새 궁극체만 적고, 같은 궁극체와 사냥으로 잡은 모습은 세지 않는다', () => {
    const rank7 = { ...freshEggSave(), champion: true };
    const from = '패롯몬', to = '이글몬'; // 시간으로만 진화하는 갈래
    const r = evaluateEvolutions({ ...rank7, digimon: [perfect(1, from), perfect(2, from, { megas: [to] })] }, () => 0.9);
    expect(r.save.digimon.map((d) => d.speciesId)).toEqual([to, to]);
    expect(r.save.digimon.map((d) => d.megas)).toEqual([[to], [to]]);
    expect(r.events.filter((e) => e.type === 'evolved').map((e) => (e as { mega?: number }).mega)).toEqual([1, undefined]);
    expect(megaCount(newDigimon(1, '워그레이몬'))).toBe(0);
  });
  it('디지에그로 돌아가도 이력과 쓴 횟수가 남는다', () => {
    const d = { ...withKinds(6), stageAge: 10 ** 7, megaPicks: 1 }, r = returnToEgg({ ...freshEggSave(), digimon: [d] }, 1, () => 0.5);
    expect(r.ok).toBe(true); expect(r.save.digimon[0]).toMatchObject({ isEgg: true, megaPicks: 1 }); expect(megaCount(r.save.digimon[0])).toBe(6);
  });
  it('조그레스하면 몸과 짝이 저마다 적고, 보너스는 큰 쪽을 쓴다', () => {
    const cage = '조그레스 케이지';
    const s = { ...freshEggSave(), champion: true, digimon: [{ ...newDigimon(1, '워그레이몬', () => 0.5), bond: 100 }, { ...newDigimon(2, '메탈가루몬', () => 0.5), bond: 100, megas: ['메탈가루몬', '워그레이몬', '듀크몬'] }].map((d) => ({ ...d, cage, cageInstance: 'j' })) };
    const r = jogress(s, 1, 2, () => 0.5);
    if (!r.ok) throw new Error(r.reason);
    const body = r.save.digimon[0];
    expect(body.megas).toEqual(['오메가몬']); expect(body.jogress!.partner.megas).toEqual(['메탈가루몬', '워그레이몬', '듀크몬', '오메가몬']);
    expect(megaBonusPercent(body)).toBe(2);
  });
  it('옛 저장은 지금 모습과 기억으로 한 번만 채운다', () => {
    const { megaLog: _m, ...old } = { ...freshEggSave(), digimon: [{ ...newDigimon(1, '워그레이몬'), memory: { first: { 6: '듀크몬' }, second: { 6: '로제몬' } } }, newDigimon(2, '아구몬')] };
    const up = upgradeSave(old as never);
    expect(up.digimon[0].megas).toEqual(['로제몬', '듀크몬', '워그레이몬']); expect(up.digimon[1].megas).toBeUndefined();
    // 그 뒤에 잡은 궁극체는 다시 불러와도 세지 않는다
    expect(upgradeSave({ ...up, digimon: [...up.digimon, newDigimon(3, '듀크몬')] }).digimon[2].megas).toBeUndefined();
  });
  it('테두리 단계: 0~1 회색, 2~3 브론즈, 4~5 실버, 6~7 골드, 8~9 플래티넘, 10 이상 다이아 (형규 지정)', () => {
    expect(Array.from({ length: 13 }, (_, n) => megaTier(n).id)).toEqual(['gray', 'gray', 'bronze', 'bronze', 'silver', 'silver', 'gold', 'gold', 'platinum', 'platinum', 'diamond', 'diamond', 'diamond']);
  });
  it('상한은 통신 대전 검사와 같은 값을 쓴다', () => { expect(MEGA_LOG.maxPercent).toBe(5); });
});

import { hasRouteMedal, newRouteCount, newRouteMedals, routeMedalCount, routeProgress, routeTargets } from '../src/core/route-log';
describe('진화 루트 완성 (웹판, 형규 지정 2027-01-02)', () => {
  const all = (id: string) => routeTargets(id).map((to) => evoRoute(id, to));
  it('그 종에서 진화표로 갈 수 있는 종을 모두 채워야 완성이고, 궁극체는 대상이 아니다', () => {
    expect(routeProgress({}, '아구몬')).toEqual({ done: [], total: 8, complete: false });
    expect(routeProgress({ evoRoutes: all('아구몬').slice(1) }, '아구몬')).toMatchObject({ total: 8, complete: false });
    expect(routeProgress({ evoRoutes: [...all('아구몬'), '아구몬>없는몬'] }, '아구몬').complete).toBe(true);
    expect(routeProgress({}, '듀크몬')).toEqual({ done: [], total: 0, complete: false });
    expect(routeTargets('워그레이몬')).toEqual(['오메가몬']); // 일반 진화가 없어도 조그레스 재료면 대상
    expect(routeTargets('엑스브이몬')).toContain('파일드라몬');
    expect(routeMedalCount({ routeMedals: ['아구몬', '없는몬'] })).toEqual({ done: 1, total: 198 });
  });
  it('마지막 길로 진화하면 문장과 알림이 한 번 나온다', () => {
    const grown = (uid: number) => ({ ...newDigimon(uid, '패롯몬', () => 0.5), stageAge: 10 ** 7, hunger: 100 });
    const rest = all('패롯몬').filter((r) => r !== '패롯몬>이글몬');
    const r = evaluateEvolutions({ ...freshEggSave(), champion: true, evoRoutes: rest, digimon: [grown(1), grown(2)] }, () => 0.9);
    expect(r.save.routeMedals).toEqual(['패롯몬']);
    expect(r.events.filter((e) => e.type === 'routes')).toEqual([{ type: 'routes', species: '패롯몬' }]);
    const again = evaluateEvolutions({ ...r.save, digimon: [grown(3)] }, () => 0.9);
    expect(again.events.some((e) => e.type === 'routes')).toBe(false); expect(again.save.routeMedals).toEqual(['패롯몬']);
  });
  it('조그레스하면 몸과 짝 둘 다 길을 채운다', () => {
    const put = (uid: number, id: string) => ({ ...newDigimon(uid, id, () => 0.5), bond: 100, cage: '조그레스 케이지', cageInstance: 'j' });
    const r = jogress({ ...freshEggSave(), champion: true, digimon: [put(1, '워그레이몬'), put(2, '메탈가루몬')] }, 1, 2, () => 0.5);
    if (!r.ok) throw new Error(r.reason);
    expect(r.medals).toEqual(['워그레이몬', '메탈가루몬']); expect(r.save.routeMedals).toEqual(['워그레이몬', '메탈가루몬']);
    expect(r.save.evoRoutes).toEqual(['워그레이몬>오메가몬', '메탈가루몬>오메가몬']);
    // 조그레스를 세기 전 저장도 지금 함께 있는 짝에서 되살린다
    expect(upgradeSave({ ...r.save, evoRoutes: [], routeMedals: [] }).routeMedals!.sort()).toEqual(['메탈가루몬', '워그레이몬']);
  });
  it('옛 저장은 이미 채운 종에 문장을 주고, 받은 문장은 길이 늘어나도 남는다', () => {
    const up = upgradeSave({ ...freshEggSave(), evoRoutes: all('아구몬') });
    expect(up.routeMedals).toEqual(['아구몬']);
    const less = upgradeSave({ ...up, evoRoutes: all('아구몬').slice(1) });
    expect(hasRouteMedal(less, '아구몬')).toBe(true); expect(newRouteMedals(less)).toEqual([]);
    expect(newRouteCount(less, '아구몬')).toBe(1); expect(newRouteCount(up, '아구몬')).toBe(0); expect(newRouteCount({ evoRoutes: [] }, '아구몬')).toBe(0);
    expect(upgradeSave(freshEggSave()).routeMedals).toEqual([]);
  });
});
