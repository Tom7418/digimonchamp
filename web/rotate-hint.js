'use strict';
// 세로로 든 폰에서 '가로로 돌려 주세요' 안내 (형규 지정 2026-12-04: 모바일은 가로 화면 기준).
// 안드로이드 크롬처럼 전체 화면에서 방향 고정을 지원하면 '전체 화면 · 가로로 고정' 버튼도 보인다(iOS 사파리는 지원하지 않음).
// '세로로 계속하기'를 누르면 이 탭에서는 다시 묻지 않는다.
(function(){
 const KEY='champion-rotate-skip';
 const hint=document.getElementById('rotate-hint');if(!hint)return;
 const skip=()=>{try{sessionStorage.setItem(KEY,'1');}catch{}document.documentElement.classList.add('portrait-ok');};
 try{if(sessionStorage.getItem(KEY))document.documentElement.classList.add('portrait-ok');}catch{}
 document.getElementById('rotate-skip')?.addEventListener('click',skip);
 const lock=document.getElementById('rotate-lock');
 const canLock=!!(document.documentElement.requestFullscreen&&screen.orientation&&typeof screen.orientation.lock==='function');
 if(lock&&canLock){lock.hidden=false;lock.addEventListener('click',async()=>{
   try{await document.documentElement.requestFullscreen({navigationUI:'hide'});await screen.orientation.lock('landscape');}
   catch{/* 막히면 안내만 남긴다 */}
 });}
})();
