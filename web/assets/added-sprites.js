'use strict';
// 원작에 없는 웹판 추가 디지몬의 그림과 동작 (AGENTS.md '새 디지몬 추가 분담').
// 그림·동작은 Codex 담당: 시트는 assets/<id>.png(칸 가로로 나열), 동작은 seq_0~seq_39(DIGIMON_ANIMATIONS 형식).
// 종 자료(진화·능력치·기술)는 src/data/added-digimon.json. name은 종 ID(ChampCore 종 이름)와 같아야 한다.
// assets/sprites.js·animations.js는 원본 변환 도구가 다시 만드는 파일이라 여기서 뒤에 붙인다.
(function () {
  const ADDED = [
    // 엑스브이몬: 2026-11-29 Codex 도트(root/xv-mon-preview), 64×45 칸 61개
    { meta: { id: 'x001_xvmon', width: 64, height: 45, frames: 61, baseline: 31, cx: 32, body: 26, name: '엑스브이몬' },
      clips: [{"frames":[[0,31],[1,22]],"loop":true,"start":0},{"frames":[[2,37],[3,28]],"loop":true,"start":0},{"frames":[[4,8],[5,7],[59,8],[60,7]],"loop":true,"start":0},{"frames":[[4,5],[5,4],[59,5],[60,4]],"loop":true,"start":0},{"frames":[[6,37]],"loop":false,"start":0},{"frames":[[7,7]],"loop":false,"start":0},{"frames":[[8,7]],"loop":false,"start":0},{"frames":[[16,15],[12,37]],"loop":false,"start":0,"hitCell":12,"hitTick":15},{"frames":[[11,15],[12,37]],"loop":false,"start":0,"hitCell":12,"hitTick":15},{"frames":[[13,3],[12,3],[14,3],[15,3],[14,3],[12,37]],"loop":false,"start":0,"hitCell":12,"hitTick":3},{"frames":[[9,12],[10,7],[15,12]],"loop":false,"start":0,"hitCell":10,"hitTick":12},{"frames":[[17,5],[18,6]],"loop":true,"start":0},{"frames":[[19,37],[20,37]],"loop":true,"start":0},{"frames":[[21,37]],"loop":false,"start":0},{"frames":[[22,25],[23,31]],"loop":true,"start":0},{"frames":[[24,31]],"loop":false,"start":0},{"frames":[[25,31],[26,22]],"loop":true,"start":0},{"frames":[[27,37],[28,28]],"loop":true,"start":0},{"frames":[[29,15],[30,12]],"loop":true,"start":0},{"frames":[[29,7],[30,7]],"loop":true,"start":0},{"frames":[[31,37]],"loop":false,"start":0},{"frames":[[32,5],[33,6]],"loop":true,"start":0},{"frames":[[34,37],[35,37]],"loop":true,"start":0},{"frames":[[36,37]],"loop":false,"start":0},{"frames":[[37,25],[38,31]],"loop":true,"start":0},{"frames":[[39,31]],"loop":false,"start":0},{"frames":[[40,6],[6,3],[40,9],[41,9]],"loop":false,"start":0},{"frames":[[42,2]],"loop":false,"start":0},{"frames":[[43,15],[44,21]],"loop":true,"start":0},{"frames":[[45,11],[46,16]],"loop":true,"start":0},{"frames":[[47,10],[48,37]],"loop":true,"start":0},{"frames":[[49,37]],"loop":false,"start":0},{"frames":[[50,7]],"loop":false,"start":0},{"frames":[[51,31],[52,37]],"loop":false,"start":0},{"frames":[[53,37]],"loop":false,"start":0},{"frames":[[54,37]],"loop":false,"start":0},{"frames":[[55,37]],"loop":false,"start":0},{"frames":[[56,37]],"loop":false,"start":0},{"frames":[[57,7]],"loop":false,"start":0},{"frames":[[58,2]],"loop":false,"start":0}] },
  ];
  const A = window.DIGIMON_ANIMATIONS;
  for (const { meta, clips } of ADDED) {
    if (window.SPRITES.some((m) => m.id === meta.id)) continue;
    window.SPRITES.push(meta);
    A.sprites[meta.id] = A.banks.length;
    A.banks.push(clips);
  }
  // 도감·출전 화면의 초상(원본은 도감 전용 그림 assets/dex/portraits.png). 추가 디지몬은 대기 첫 칸을 1.5배로 96×80 칸에 맞춰 쓴다
  window.addedPortraitStyle = (name, fitted = false) => {
    const meta = ADDED.find((a) => a.meta.name === name)?.meta;
    if (!meta) return null;
    const s = 96 / meta.width, h = Math.round(meta.height * s);
    return `${fitted ? `width:96px;height:${h}px;` : ''}background-image:url(assets/${meta.id}.png);background-size:${meta.width * meta.frames * s}px ${h}px;background-position:0 ${fitted ? 0 : 80 - h}px`;
  };
})();
