const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
// 원작처럼 마지막 한 마리도 로스트되므로(형규 지정 2026-12-25) 디지몬이 0마리여도 화면이 멈추지 않아야 한다
test('디지몬이 없으면 상태창은 빈 안내를, 돌봄·놓아주기는 안내만, 배틀 출전 목록은 비어 있다',()=>{
 const g=fs.readFileSync('web/game.js','utf8');
 assert.match(g,/if \(!d\) \{\s*setText\('#name', '디지몬 없음'\)/);
 assert.match(g,/if \(!d && \['clean', 'heal', 'release'\]\.includes\(action\)\) return toast/);
 assert.match(g,/const first = current\(\);\s*if \(!first\) return \[\];/);
 assert.match(g,/portrait\.clearRect\(0, 0, 240, 150\);\s*if \(!d\) return;/);
 assert.match(g,/if\(farmHealth&&current\(\)\)/);
 assert.doesNotMatch(g,/uid: current\(\)\.uid/);
});
