// 능력치 성장 곡선 정리표(docs/stat-curves.md)를 만든다. 규칙 엔진 빌드 결과(web/core.js)에서 읽으므로
// 곡선·종 자료를 바꾼 뒤 `npm run build:core` → `node tools/gen_stat_curves.cjs` 순서로 다시 만든다.
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const root = path.resolve(__dirname, '..');

function build() {
const ctx = {};
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(root, 'web/core.js'), 'utf8'), ctx);
const C = ctx.ChampCore;

const KEYS = C.STAT_KEYS;
const LABEL = C.STAT_LABEL;
const CURVES = C.STAT_CURVES;
const TOP = C.ORIGINAL_CURVE_TOP;
const species = Object.values(C.SPECIES).sort((a, b) => a.stage - b.stage || a.name.localeCompare(b.name, 'ko'));
const nameOf = (sp) => (sp.name === sp.id ? sp.name : `${sp.name}(${sp.id})`);
const stageOf = (sp) => C.STAGE_LABEL[sp.stage] ?? String(sp.stage);
const num = (n) => n.toLocaleString('ko-KR');

/** 종의 능력치 하나: 곡선 칸 번호, 처음 값 범위(웹판 사육 75%), 원작 처음 값 범위(50%), 보통 최대값, 잠재력이 다 찬 최대값 */
function statInfo(sp, k) {
  const col = KEYS.indexOf(k);
  const b = C.statBounds(sp.id, k);
  const row = CURVES.findIndex((r) => r[col] === b.min);
  const lo = C.initialStats(sp.id, () => 0)[k];
  const hi = C.initialStats(sp.id, () => 0.999999)[k];
  const origHi = C.initialStats(sp.id, () => 0.999999, C.ORIGINAL_INITIAL_STAT_SPREAD)[k];
  const best = C.potentialCap(b.max, 1, k);
  return { row, lo, hi, origHi, max: b.max, best };
}

const out = [];
out.push('# 능력치 성장 곡선 정리표');
out.push('');
out.push('> 이 파일은 `node tools/gen_stat_curves.cjs`로 만든다. 손으로 고치지 말 것. 곡선·종 자료를 바꾸면 `npm run build:core` 뒤에 다시 만든다.');
out.push('');
out.push('## 규칙 요약');
out.push('');
out.push('- **곡선 표**: 원본 arm9 능력치 곡선 표 0x020C9528의 칸(0~' + TOP + '번)을 그대로 쓴다. 25번 이후는 웹판 조그레스 확장 칸(docs/jogress.md).');
out.push('- **종의 곡선**: 종마다 능력치별로 곡선 칸 번호가 하나씩 정해져 있다. 같은 칸 번호를 쓰는 종은 그 능력치의 범위가 같다.');
out.push('- **처음 값**: 그 칸 값에서 다음 칸까지의 간격 일부 안에서 능력치마다 한 번 굴린다. 원작은 간격의 50%, 웹판 사육·포획 개체는 75%(웹판 값). HP는 10 단위.');
out.push('- **보통 최대값**: 원작 종은 칸 번호 + 3칸 값 바로 아래(HP −10, 나머지 −1). 원본처럼 ' + TOP + '번 칸에서 막혀 상위 궁극체일수록 폭이 좁다. 조그레스 종은 능력치별 끝 칸.');
out.push('- **개체 잠재력 (웹판, 형규 지정 2026-12-18)**: 처음 값을 굴린 위치(0~1)로 그 개체의 최대값을 종 최대의 90~110%로 정한다(2026-12-29부터, 중간 개체 = 보통 최대). 아래 표의 \'잠재력 최대\'는 잠재력이 다 찬(S, +10%) 개체의 최대값. 디지에그화 보너스는 이 위에 따로 붙는다.');
out.push('- **진화**: 새 종의 처음 값을 다시 굴리고 이전 종에서 키운 몫 일부와 재탄생 보정을 더한 뒤 새 범위(개체 최대값)로 자른다. 잠재력은 다시 굴리지 않는다.');
out.push('');

out.push('## 곡선 표 (칸 번호별 값)');
out.push('');
out.push('| 칸 | ' + KEYS.map((k) => LABEL[k]).join(' | ') + ' |');
out.push('|---|' + KEYS.map(() => '---').join('|') + '|');
CURVES.forEach((r, i) => out.push(`| ${i}${i > TOP ? ' (조그레스)' : ''} | ${r.map(num).join(' | ')} |`));
out.push('');

out.push('## 능력치별 곡선 묶음');
out.push('');
out.push('같은 곡선 칸을 쓰는 종끼리 묶었다. 처음 값은 웹판 사육 범위(원작 범위는 괄호).');
out.push('');
for (const k of KEYS) {
  out.push(`### ${LABEL[k]}`);
  out.push('');
  out.push('| 칸 | 처음 값 | 보통 최대 | 잠재력 최대 | 종 수 | 디지몬 |');
  out.push('|---|---|---|---|---|---|');
  const groups = new Map();
  for (const sp of species) {
    const s = statInfo(sp, k);
    const key = `${s.row}|${s.max}`;
    if (!groups.has(key)) groups.set(key, { s, list: [] });
    groups.get(key).list.push(sp);
  }
  [...groups.values()]
    .sort((a, b) => a.s.row - b.s.row || a.s.max - b.s.max)
    .forEach(({ s, list }) => {
      const names = list.map((sp) => `${nameOf(sp)}[${stageOf(sp)}]`).join(', ');
      out.push(`| ${s.row} | ${num(s.lo)}~${num(s.hi)} (${num(s.lo)}~${num(s.origHi)}) | ${num(s.max)} | ${num(s.best)} | ${list.length} | ${names} |`);
    });
  out.push('');
}

out.push('## 종별 능력치 (세대순)');
out.push('');
out.push('칸마다 `처음 값 범위 → 보통 최대 / 잠재력 최대` (곡선 칸 번호).');
out.push('');
let stage = null;
for (const sp of species) {
  if (sp.stage !== stage) {
    stage = sp.stage;
    out.push(`### ${stageOf(sp)}`);
    out.push('');
    out.push('| 디지몬 | ' + KEYS.map((k) => LABEL[k]).join(' | ') + ' |');
    out.push('|---|' + KEYS.map(() => '---').join('|') + '|');
  }
  const cells = KEYS.map((k) => {
    const s = statInfo(sp, k);
    return `${num(s.lo)}~${num(s.hi)} → ${num(s.max)} / ${num(s.best)} (${s.row})`;
  });
  out.push(`| ${nameOf(sp)} | ${cells.join(' | ')} |`);
  const next = species[species.indexOf(sp) + 1];
  if (!next || next.stage !== stage) out.push('');
}

return { text: out.join('\n') + '\n', species: species.length, curves: CURVES.length };
}
module.exports = { build };
if (require.main === module) {
  const r = build();
  fs.writeFileSync(path.join(root, 'docs/stat-curves.md'), r.text);
  console.log(`docs/stat-curves.md: 종 ${r.species}, 곡선 칸 ${r.curves}`);
}
