const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
// 능력치 성장 곡선 정리표(형규 지정 2026-12-18)가 지금 곡선·종 자료와 같은지 — 다르면 `node tools/gen_stat_curves.cjs`로 다시 만든다
test('docs/stat-curves.md는 tools/gen_stat_curves.cjs 결과와 같다',()=>{
 const {build}=require('../tools/gen_stat_curves.cjs');
 assert.equal(fs.readFileSync('docs/stat-curves.md','utf8'),build().text);
 assert.match(build().text,/\| 아구몬 \| 600~710 → 1,070 \/ 1,170 \(5\) \|/);
});
