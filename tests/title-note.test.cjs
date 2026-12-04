const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
// 모바일에서 아래 안내 글이 '이어하기·처음부터·지우고 시작' 버튼 위를 덮어 눌리지 않던 문제 (형규 제보 2026-12-04)
test('타이틀 안내 글은 누르기를 가로채지 않고, 좁은 화면에서는 버튼 아래 흐름에 놓인다',()=>{
 const css=fs.readFileSync('web/championship.css','utf8');
 assert.match(css,/\.title-note\{position:absolute;[^}]*pointer-events:none\}/);
 const mobile=css.slice(css.indexOf('@media(max-width:820px){.title-screen{'));
 assert.match(mobile.slice(0,600),/\.title-note\{position:static;/);
});
