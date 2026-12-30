// 진행 시뮬레이션 (웹판 규칙 엔진 web/core.js를 그대로 사용, 화면 없음)
// 형규 지정 2026-12-29: "2년차 챔피언십까지 정상 진행되는지 실제로 돌려 본다"
// 실행: node tools/sim_playthrough.cjs [씨앗] [연수] [--quiet]
// 가정한 플레이(부지런한 보통 플레이어):
//  - 1일차: 알(깜몬) + 다이나 초원에서 유년기1 두 마리 포획
//  - 매일: 배고프면 고기, 병·부상은 약, 똥 치우기, HP가 35% 밑이면 양호실
//  - 훈련: 진화 조건의 종족 수치(용20 등)를 채울 수 있는 케이지가 있으면 그쪽, 없으면 공격·방어·HP가 많이 오르는 케이지에서 반복
//  - 타이틀: 그날 열리는 타이틀 중 출전 조건을 맞출 수 있으면 하루 3번까지 도전
//  - 프리 배틀: 하루 4번(상금·배틀 횟수), 이길 만한 가장 높은 레벨
//  - 사냥: 4일마다 랭크로 갈 수 있는 가장 좋은 사냥터에서 1마리 (사육 용량 안에서), 디지몬은 최대 8마리
//  - 케이지: 여윳돈으로 해금된 케이지를 산다
const vm = require('vm'), fs = require('fs'), path = require('path');
const ctx = { console };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../web/core.js'), 'utf8') + ';this.C=ChampCore', ctx);
const C = ctx.C;
const seed0 = Number(process.argv[2] ?? 1), years = Number(process.argv[3] ?? 2), quiet = process.argv.includes('--quiet');
let seed = seed0 * 9301 + 49297;
const rng = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const log = [];
const when = (s) => { const d = C.dateOf(s.clock); return `${d.year}년 ${d.seasonName} ${d.day}일 ${String(d.hour).padStart(2, '0')}:${String(d.minute).padStart(2, '0')}`; };
const say = (s, t) => { log.push(`${when(s)}  ${t}`); if (!quiet) console.log(`${when(s)}  ${t}`); };
const name = (d) => C.getSpecies(d.speciesId).name;
const stage = (d) => (d.isEgg ? 0 : C.getSpecies(d.speciesId).stage);
const eff = (d) => C.effectiveStats(d);
const power = (d) => { if (d.isEgg) return 0; const e = eff(d); return e.hp / 10 + e.atk * 3 + e.def * 2 + e.spd + e.int; };
const canFight = (d) => !d.isEgg && !d.sick && !d.injured && !d.dying;

// 케이지별 평균 훈련 효과 (원본 결과표, trainingPreview)
const cageGain = new Map();
for (const cage of C.CAGES) {
  if (!C.isTrainingCage(cage)) continue;
  const p = C.trainingPreview(cage, 0);
  const g = {};
  for (const o of p.outcomes) for (const ch of o.changes) g[ch.label] = (g[ch.label] ?? 0) + (o.weight / 100) * ((ch.min + ch.max) / 2);
  cageGain.set(cage.id, g);
}
const statScore = (g) => (g['공격력'] ?? 0) * 3 + (g['방어력'] ?? 0) * 2 + (g['HP'] ?? 0) / 10 + (g['스피드'] ?? 0) + (g['지능'] ?? 0);

let s = C.freshSave(0, rng);
s = { ...s, digimon: s.digimon.map((d) => ({ ...d, eggTaps: 3 })) }; // 알은 바로 두드려 부화
for (const sp of ['새싹몬', '뽀글몬']) { const r = C.capture(s, sp, rng, 0); if (r.ok) s = r.save; }
say(s, `시작: ${s.digimon.map((d) => (d.isEgg ? '알' : name(d))).join(', ')} · ${s.bits}฿`);
let inst = 0;
const place = (uid, cage) => { s = { ...s, digimon: s.digimon.map((d) => (d.uid === uid ? C.relocate({ ...d, cage }, cage, `${cage}#${++inst}`) : d)) }; };
const occupancy = (cage) => s.digimon.filter((d) => d.cage === cage).length;
const hasRoom = (cage) => occupancy(cage) < C.getCage(cage).capacity;
for (const d of s.digimon) place(d.uid, '기본 케이지');

/** 이 디지몬이 노릴 종족 수치 목표 (진화표 위에서부터, 시간·페널티 경로는 빼고 우리 케이지로 채울 수 있는 것) */
function apGoal(d) {
  if (d.isEgg) return null;
  const rank = C.tamerRank(s), sp = C.getSpecies(d.speciesId);
  for (const evo of sp.evos) {
    const c = evo.cond;
    if (c.time || c.penalties || c.eggs) continue;
    if (C.getSpecies(evo.to).stage > C.maxStageForRank(rank) + 1) continue;
    const need = Object.entries(c.ap ?? {}).filter(([k, v]) => d.ap[k] < v);
    if (!need.length) continue;
    const [key] = need[0];
    const cage = s.cages.filter((id) => (cageGain.get(id)?.[`${key} 수치`] ?? 0) > 0.5).sort((a, b) => cageGain.get(b)[`${key} 수치`] - cageGain.get(a)[`${key} 수치`])[0];
    if (cage) return { cage, key, to: evo.to };
  }
  return null;
}
const bestStatCage = () => s.cages.filter((id) => cageGain.has(id)).sort((a, b) => statScore(cageGain.get(b)) - statScore(cageGain.get(a)));

function careStep() {
  for (const d0 of s.digimon) {
    let d = s.digimon.find((x) => x.uid === d0.uid);
    if (!d || d.isEgg) continue;
    if (d.hunger < 40) { if (s.meat < 2) s = { ...s, meat: s.meat + 5, bits: s.bits - 50 }; const r = C.feed(s, d.uid); if (r.ok) s = r.save; }
    if (d.sick) { if (s.medicine < 1) s = { ...s, medicine: s.medicine + 1, bits: s.bits - 200 }; const r = C.cure(s, d.uid, rng); if (r.ok) s = r.save; }
    d = s.digimon.find((x) => x.uid === d0.uid);
    if (d.injured) { if (s.salve < 1) s = { ...s, salve: s.salve + 1, bits: s.bits - 80 }; const r = C.treat(s, d.uid, rng); if (r.ok) s = r.save; }
    d = s.digimon.find((x) => x.uid === d0.uid);
    if (d.poop > 0) { const r = C.clean(s, d.uid); if (r.ok) s = r.save; }
  }
}
function trainStep() {
  for (const d0 of s.digimon) {
    const d = s.digimon.find((x) => x.uid === d0.uid);
    if (!d || d.isEgg) continue;
    const rest = s.cages.find((id) => C.getCage(id).id.includes('양호실') || id.includes('병원')) ?? '미니 양호실';
    if (d.hpNow < d.stats.hp * 0.35 && d.cage !== rest) { if (hasRoom(rest)) place(d.uid, rest); continue; }
    if (d.cage === rest && d.hpNow < d.stats.hp * 0.9) continue;
    const goal = apGoal(d);
    const target = goal?.cage ?? bestStatCage().find((id) => hasRoom(id) || d.cage === id);
    if (!target) continue;
    if (d.cage === target && d.trainDone) { place(d.uid, '기본 케이지'); continue; }
    if (d.cage !== target && hasRoom(target)) place(d.uid, target);
  }
}
function evolveCheck(events) {
  for (const e of events) {
    if (e.type === 'evolved') { const x = s.digimon.find((q) => q.uid === e.uid); say(s, `진화 ${e.from} → ${e.to}${e.memory ? ' (기억)' : ''}${process.env.DBG ? ` 배틀${x?.battles} 나이${x?.stageAge} 랭크${C.tamerRank(s)}` : ''}`); }
    if (e.type === 'hatched') say(s, `부화 ${e.to ?? ''}`);
    if (e.type === 'egg' || e.type === 'reborn' || e.type === 'digiegg') say(s, `디지에그화 ${e.from ?? ''}`);
    if (e.type === 'lost' || e.type === 'died') say(s, `로스트 ${e.from ?? ''}`);
  }
}

function fight(team, foes, mapId) {
  const st = C.createBattle(team.map((d) => C.entrantOf(d)), foes, mapId, rng);
  let n = 0;
  while (!st.over && n++ < 100000) C.stepBattle(st, rng);
  // 배틀 동안에도 게임 시간이 흐른다 (배틀 1초 = 게임 2.5분, 배속을 켜도 같다). 끝난 뒤 그만큼 사육장을 돌린다
  passMinutes(Math.round(st.t * C.MINUTES_PER_SECOND));
  battleMinutes += Math.round(st.t * C.MINUTES_PER_SECOND);
  return st;
}
let battleMinutes = 0;
function passMinutes(n) {
  for (let i = 0; i < n && !C.isNight(s); i++) { const r = C.tickFarm(s, rng); s = r.save; evolveCheck(r.events); }
}
function applyResult(team, st, kind, m) {
  const won = st.winner === 0;
  const ko = new Set(st.units.filter((u) => u.team === 0 && !u.alive).map((u) => u.uid));
  const endHp = new Map(st.units.filter((u) => u.team === 0).map((u) => [u.uid, u.alive ? u.hp : 0]));
  const ids = new Set(team.map((d) => d.uid));
  const champRounds = m?.id === 'prelim' ? C.PRELIM_ROUNDS : m?.id === 'final' ? C.FINAL_ROUNDS : null;
  const nextRound = !!champRounds && won && (m.round ?? 0) + 1 < champRounds.length;
  s = { ...s, digimon: s.digimon.map((d) => (ids.has(d.uid) ? C.applyBattleResult(d, won, ko.has(d.uid), rng, C.dateOf(s.clock).season === C.WINTER, endHp.get(d.uid), { kind, nextRound }) : d)) };
  const ev = C.evaluateEvolutions(s, rng); s = ev.save; evolveCheck(ev.events);
  return won;
}
/** 출전 조건을 맞추는 팀 (강한 순) */
function pickTeam(m, format) {
  const pool = s.digimon.filter(canFight).sort((a, b) => power(b) - power(a));
  const team = [];
  for (const d of pool) {
    if (team.length >= format) break;
    if (m && C.entryProblems(m, [...team, d]).length) continue;
    team.push(d);
  }
  if (!team.length || (m && C.entryProblems(m, team).length)) return null;
  return team;
}
// 챔피언십 상대 강화 시험 (BUFF=none|fixed|yearly): 능력치를 그 종 범위의 p 위치까지 올린다(낮아지지는 않음)
const BUFF = process.env.BUFF || 'none';
function champBuff(foes, id, year) {
  let p = 0;
  if (BUFF === 'fixed') p = id === 'final' ? 0.7 : 0.4;
  if (BUFF === 'yearly') p = id === 'final' ? Math.min(0.9, 0.7 + 0.1 * Math.floor((year - 4) / 4)) : Math.min(0.7, 0.4 + 0.1 * Math.max(0, year - 2));
  if (!p) return foes;
  return foes.map((f) => { const stats = { ...f.stats }; for (const k of ['hp', 'tp', 'atk', 'def', 'int', 'spd']) { const b = C.statBounds(f.speciesId, k); stats[k] = Math.max(stats[k], Math.round(b.min + (b.max - b.min) * p)); } return { ...f, stats }; });
}
const titleWins = [], champLog = [];
function titleDay() {
  const rankBefore = C.tamerRank(s);
  for (const m of C.todaysMatches(s, { ignoreEntryHours: true })) {
    const champ = m.id === 'prelim' || m.id === 'final';
    if (!champ && s.titles.includes(m.id)) continue;
    for (let attempt = 0; attempt < 3; attempt++) {
      if (C.isNight(s) || C.dateOf(s.clock).hour >= 15) break; // 접수는 15시까지
      const match = champ ? C.championshipToday(s) : m;
      if (!match) break;
      const team = pickTeam(match, match.format);
      if (!team) { if (attempt === 0 && !quiet) say(s, `  ${match.name}: 출전 조건을 맞출 디지몬 없음 (${C.entryLimits(match) || '조건 없음'})`); break; }
      if (match.fee) { const p = C.payEntryFee(s, match); if (!p.ok) break; s = p.save; }
      let foes;
      if (champ) { const no = C.championshipTeam(match.id, match.round ?? 0, rng); foes = champBuff(C.npcTeamFoes(no, rng), match.id, C.dateOf(s.clock).year); }
      else foes = C.titleHolderFoes(match.id, rng) ?? C.makeEnemies(match.stage, match.foes ?? match.format, match.scale ?? 1, rng);
      const st = fight(team, foes, C.battleMapFor(match.id, rng).id);
      const won = applyResult(team, st, champ ? match.id : 'title', match);
      s = C.applyMatch(s, match, won);
      const line = `${match.name} ${won ? '승리' : '패배'} (${team.map(name).join(',')} vs ${foes.map((f) => C.getSpecies(f.speciesId).name).join(',')})`;
      if (champ) champLog.push(`${when(s)} ${line}`);
      if (won && !champ) titleWins.push(`${when(s)} ${match.name}`);
      say(s, line);
      if (won && !champ) break;
      if (champ && won && C.champRound(s) > 0) { attempt = -1; continue; } // 다음 라운드
      if (champ && won) break; // 마지막 라운드 우승
    }
  }
  const after = C.tamerRank(s);
  if (after !== rankBefore) say(s, `★ 랭크 ${C.rankName(after)}(${after})`);
}
function freeBattles() {
  const d = C.dateOf(s.clock);
  const lineup = C.freeBattleLineup(d.year, d.season, d.day);
  for (let i = 0; i < 2; i++) {
    if (C.isNight(s) || C.dateOf(s.clock).hour >= 20) return;
    const team = pickTeam(null, 3);
    if (!team) return;
    const fmt = team.length >= 3 ? 3 : 1;
    const myPower = team.slice(0, fmt).reduce((n, x) => n + power(x), 0) / fmt;
    const options = lineup.filter((b) => b.format === fmt).sort((a, b) => b.level - a.level);
    const pick = options.find((b) => b.foes.every((f) => power({ speciesId: f.speciesId, stats: C.freeBattleFoes({ ...b, foes: [f] }, rng)[0].stats, isEgg: false, eggs: 0 }) < myPower * 0.85)) ?? options.at(-1);
    if (!pick) return;
    const foes = C.freeBattleFoes(pick, rng);
    const st = fight(team.slice(0, fmt), foes, C.battleMapFor(undefined, rng).id);
    const won = applyResult(team.slice(0, fmt), st, 'free');
    if (won) s = C.addBits(s, pick.prize);
  }
}
function hunt() {
  const rank = C.tamerRank(s), d = C.dateOf(s.clock);
  if (s.digimon.length >= 8) return;
  const field = C.FIELDS.filter((f) => f.minRank <= rank && f.fee <= s.bits * 0.3).sort((a, b) => b.minRank - a.minRank)[0];
  if (!field) return;
  const season = C.SEASONS[d.season][0];
  const list = field.spawns.filter(([sp, tag]) => tag.includes(season) && !tag.includes('드묾') && !tag.includes('밤') && C.SPECIES[sp] && C.getSpecies(sp).stage <= C.maxStageForRank(rank));
  if (!list.length) return;
  list.sort((a, b) => C.getSpecies(b[0]).stage - C.getSpecies(a[0]).stage);
  const top = list.filter(([sp]) => C.getSpecies(sp).stage === C.getSpecies(list[0][0]).stage);
  const sp = top[Math.floor(rng() * top.length)][0];
  s = { ...s, bits: s.bits - field.fee };
  const r = C.capture(s, sp, rng, 0);
  if (!r.ok) return;
  s = r.save;
  const got = s.digimon.at(-1);
  place(got.uid, '기본 케이지');
  // 가장 약한 디지몬은 놓아준다 (용량)
  while (s.digimon.length > 6) {
    const weak = [...s.digimon].filter((x) => !x.isEgg).sort((a, b) => power(a) - power(b))[0];
    s = C.release(s, weak.uid).save;
  }
  say(s, `사냥(${field.id}) ${sp} 포획`);
}
function shopping() {
  const rank = C.tamerRank(s);
  const want = C.CAGES.filter((c) => !s.cages.includes(c.id) && C.cagePrice(c.id) > 0 && C.cageUnlocked(s, c.id) && cageGain.has(c.id) && !c.jogress)
    .sort((a, b) => statScore(cageGain.get(b.id)) - statScore(cageGain.get(a.id)));
  // 진화 목표에 필요한 수치 케이지를 먼저
  const needKeys = new Set();
  for (const d of s.digimon) { if (d.isEgg) continue; for (const evo of C.getSpecies(d.speciesId).evos) for (const [k, v] of Object.entries(evo.cond.ap ?? {})) if (d.ap[k] < v) needKeys.add(k); }
  want.sort((a, b) => [...needKeys].some((k) => (cageGain.get(b.id)[`${k} 수치`] ?? 0) > 0.5) - [...needKeys].some((k) => (cageGain.get(a.id)[`${k} 수치`] ?? 0) > 0.5));
  for (const c of want) {
    const price = C.cagePrice(c.id);
    if (s.bits - price < 800) continue;
    s = { ...s, bits: s.bits - price, cages: [...s.cages, c.id] };
    say(s, `케이지 구입 ${c.id} (${price}฿)`);
    break;
  }
  void rank;
}

const totalDays = years * 32;
let lastDay = -1;
const done = {};
while (C.dateOf(s.clock).dayIndex < totalDays) {
  if (C.isNight(s)) { const r = C.endDay(s, rng); s = r.save; evolveCheck(r.events); continue; }
  const d = C.dateOf(s.clock);
  if (d.dayIndex !== lastDay) {
    lastDay = d.dayIndex;
    if (d.day === 1 || (d.year === 1 && d.season === 0)) say(s, `■ ${d.year}년 ${d.seasonName} ${d.day}일 · ${s.bits}฿ · 랭크 ${C.tamerRank(s)} · 유대 ${s.digimon.filter((x) => !x.isEgg).map((x) => `${name(x)}${x.bond ?? 0}`).join(' ')}`);
    if (d.dayIndex > 0 && d.dayIndex % 4 === 0) hunt();
    shopping();
  }
  if (d.hour >= 9 && done.title !== d.dayIndex) { done.title = d.dayIndex; titleDay(); continue; }
  if (d.hour >= 13 && done.free1 !== d.dayIndex) { done.free1 = d.dayIndex; freeBattles(); continue; }
  if (d.hour >= 17 && done.free2 !== d.dayIndex) { done.free2 = d.dayIndex; freeBattles(); continue; }
  if (d.minute % 10 === 0) { careStep(); trainStep(); }
  const r = C.tickFarm(s, rng);
  s = r.save;
  evolveCheck(r.events);
}
console.log('\n===== 요약 (씨앗 ' + seed0 + ') =====');
console.log('배틀에 쓴 게임 시간:', Math.round(battleMinutes / 60), '시간');
console.log('랭크:', C.rankName(C.tamerRank(s)), C.tamerRank(s), '· 타이틀', s.titles.length, '개 · 돈', s.bits);
console.log('디지몬:', s.digimon.map((d) => (d.isEgg ? '알' : `${name(d)}(${['', '유1', '유2', '성장', '성숙', '완전', '궁극'][stage(d)]} 공${eff(d).atk} 유대${d.bond ?? 0})`)).join(', '));
console.log('타이틀 획득:'); for (const t of titleWins) console.log('  ' + t);
console.log('챔피언십:'); for (const t of champLog) console.log('  ' + t);
fs.writeFileSync(`/tmp/sim_${seed0}.log`, log.join('\n'));
