'use strict';
// 원작에 없는 웹판 추가 디지몬의 그림과 동작 (AGENTS.md '새 디지몬 추가 분담').
// 그림·동작은 Codex 담당: 시트는 assets/<id>.png(칸 가로로 나열), 동작은 seq_0~seq_39(DIGIMON_ANIMATIONS 형식).
// 종 자료(진화·능력치·기술)는 src/data/added-digimon.json. name은 종 ID(ChampCore 종 이름)와 같아야 한다.
// assets/sprites.js·animations.js는 원본 변환 도구가 다시 만드는 파일이라 여기서 뒤에 붙인다.
(function () {
  // 추추몬 계열: 0~4 기본 동작, 5~9 눈 감기·수면·준비·환호·기술,
  // 10~12 상태 색·실루엣, 13~17 포획 상태.
  const clip = (frames, loop = false) => ({ frames, loop, start: 0 });
  const idle = clip([[0, 31]], true);
  const walk = clip([[0, 9], [1, 9]], true);
  const run = clip([[0, 6], [1, 6]], true);
  const attack = { ...clip([[0, 12], [2, 7], [0, 12]]), hitCell: 2, hitTick: 12 };
  const skill = { ...clip([[7, 15], [9, 10], [0, 12]]), hitCell: 9, hitTick: 15 };
  const hurt = clip([[3, 10], [0, 8]]);
  const down = clip([[3, 9], [4, 30]]);
  const wormmonLineClips = [
    idle, clip([[5, 37]]), walk, run, clip([[3, 37]]), hurt, clip([[3, 7]]), skill, skill, skill,
    attack, clip([[3, 5], [1, 6]], true), clip([[5, 15], [1, 12]], true),
    clip([[6, 37]]), null, clip([[6, 31]]),
    clip([[13, 31]], true), clip([[17, 37]]), clip([[13, 15], [14, 12]], true), clip([[13, 7], [14, 7]], true),
    clip([[15, 37]]), clip([[15, 5], [14, 6]], true), clip([[17, 15], [14, 12]], true), clip([[16, 37]]),
    null, clip([[16, 31]]),
    clip([[10, 6], [3, 3], [10, 9], [11, 9]]), clip([[11, 2]]),
    clip([[0, 15], [8, 21]], true), clip([[0, 11], [7, 16]], true),
    clip([[8, 10], [0, 37]], true), clip([[7, 37]]), clip([[7, 12], [2, 7], [0, 12]]),
    clip([[8, 37]]), clip([[7, 37]]), clip([[8, 37]]),
    down, down, clip([[8, 5], [3, 7]]), clip([[12, 2]]),
  ];
  const paildramonClips = wormmonLineClips.slice();
  paildramonClips[0] = clip([[0, 28], [18, 21]], true);
  // 스팅 스트라이크(팔 찌르기)와 데스퍼라도 블래스터(허리 쌍포).
  paildramonClips[7] = { ...clip([[7, 12], [2, 9], [0, 11]]), hitCell: 2, hitTick: 12 };
  paildramonClips[8] = { ...clip([[7, 15], [9, 8], [19, 6], [0, 11]]), hitCell: 9, hitTick: 15 };
  // 18번은 숨을 내쉬는 대기 자세, 19번은 다음 발디딤·날갯짓으로 넘어가는 자세.
  const hawkmonLineClips = wormmonLineClips.slice();
  hawkmonLineClips[0] = clip([[0, 27], [18, 19]], true);
  hawkmonLineClips[2] = clip([[0, 7], [1, 9], [18, 6], [19, 8]], true);
  hawkmonLineClips[3] = clip([[0, 4], [1, 6], [18, 4], [19, 5]], true);
  const aquilamonClips = hawkmonLineClips.slice();
  aquilamonClips[0] = clip([[0, 20], [1, 14], [0, 12], [18, 14]], true);
  aquilamonClips[7] = { ...clip([[1, 12], [2, 9], [0, 10]]), hitCell: 2, hitTick: 12 };
  const silphymonClips = hawkmonLineClips.slice();
  silphymonClips[2] = clip([[1, 8], [20, 6], [19, 8], [21, 6]], true);
  silphymonClips[3] = clip([[1, 5], [20, 4], [19, 5], [21, 4]], true);
  const royalKnightClips = hawkmonLineClips.slice();
  // 기술 1은 검·창을 내지르는 프레임, 기술 2는 포신·창으로 조준하는 프레임.
  royalKnightClips[7] = { ...clip([[7, 12], [2, 9], [0, 11]]), hitCell: 2, hitTick: 12 };
  const ADDED = [
    // 엑스브이몬: 2026-11-29 Codex 도트(root/xv-mon-preview), 64×45 칸 63개
    { meta: { id: 'x001_xvmon', width: 64, height: 45, frames: 63, baseline: 31, cx: 32, body: 26, name: '엑스브이몬' },
      portrait: { x: 22, y: 4, width: 26, height: 27 },
      clips: [
        {"frames":[[0,31],[1,22]],"loop":true,"start":0}, // 0
        {"frames":[[2,37],[3,28]],"loop":true,"start":0}, // 1
        {"frames":[[4,8],[5,7],[59,8],[60,7]],"loop":true,"start":0}, // 2
        {"frames":[[4,5],[5,4],[59,5],[60,4]],"loop":true,"start":0}, // 3
        {"frames":[[6,12],[8,9],[0,16]],"loop":false,"start":0}, // 4
        {"frames":[[7,4],[8,3]],"loop":false,"start":0}, // 5
        {"frames":[[8,4],[15,3]],"loop":false,"start":0}, // 6
        {"frames":[[16,15],[12,8],[15,10],[0,19]],"loop":false,"start":0,"hitCell":12,"hitTick":15}, // 7
        {"frames":[[11,15],[12,8],[15,10],[0,19]],"loop":false,"start":0,"hitCell":12,"hitTick":15}, // 8
        {"frames":[[13,3],[12,3],[14,3],[15,3],[14,3],[12,8],[15,10],[0,19]],"loop":false,"start":0,"hitCell":12,"hitTick":3}, // 9
        {"frames":[[9,12],[10,7],[14,4],[15,4],[0,4]],"loop":false,"start":0,"hitCell":10,"hitTick":12}, // 10
        {"frames":[[17,3],[18,3],[4,3],[5,2]],"loop":true,"start":0}, // 11
        {"frames":[[19,18],[20,19],[60,18],[20,19]],"loop":true,"start":0}, // 12
        {"frames":[[21,37]],"loop":false,"start":0}, // 13
        {"frames":[[22,25],[23,31]],"loop":true,"start":0}, // 14
        {"frames":[[24,31]],"loop":false,"start":0}, // 15
        {"frames":[[25,31],[26,22]],"loop":true,"start":0}, // 16
        {"frames":[[27,37],[28,28]],"loop":true,"start":0}, // 17
        {"frames":[[29,7],[30,7],[61,7],[62,6]],"loop":true,"start":0}, // 18
        {"frames":[[29,4],[30,3],[61,4],[62,3]],"loop":true,"start":0}, // 19
        {"frames":[[31,12],[33,9],[25,16]],"loop":false,"start":0}, // 20
        {"frames":[[32,3],[33,3],[29,3],[30,2]],"loop":true,"start":0}, // 21
        {"frames":[[34,18],[35,19],[62,18],[35,19]],"loop":true,"start":0}, // 22
        {"frames":[[36,37]],"loop":false,"start":0}, // 23
        {"frames":[[37,25],[38,31]],"loop":true,"start":0}, // 24
        {"frames":[[39,31]],"loop":false,"start":0}, // 25
        {"frames":[[40,6],[6,3],[40,9],[41,5],[15,4]],"loop":false,"start":0}, // 26
        {"frames":[[42,2]],"loop":false,"start":0}, // 27
        {"frames":[[43,12],[44,15],[1,9]],"loop":true,"start":0}, // 28
        {"frames":[[45,11],[46,9],[15,7]],"loop":true,"start":0}, // 29
        {"frames":[[47,6],[48,18],[44,12],[0,9]],"loop":true,"start":0}, // 30
        {"frames":[[0,5],[49,28],[15,4]],"loop":false,"start":0}, // 31
        {"frames":[[9,12],[50,7],[15,9],[0,9]],"loop":false,"start":0}, // 32
        {"frames":[[51,12],[52,25],[15,12],[0,19]],"loop":false,"start":0}, // 33
        {"frames":[[0,4],[53,29],[15,4]],"loop":false,"start":0}, // 34
        {"frames":[[51,10],[54,17],[0,10]],"loop":false,"start":0}, // 35
        {"frames":[[7,6],[55,10],[56,21]],"loop":false,"start":0}, // 36
        {"frames":[[8,5],[55,7],[56,25]],"loop":false,"start":0}, // 37
        {"frames":[[57,4],[8,3]],"loop":false,"start":0}, // 38
        {"frames":[[58,2]],"loop":false,"start":0}, // 39
      ] },
  ];
  ADDED.push(
    { meta: { id: 'x002_leafmon', width: 48, height: 42, frames: 22, baseline: 29, cx: 17, body: 12, name: '잎새몬' },
      portrait: { x: 9, y: 13, width: 16, height: 16 }, clips: wormmonLineClips },
    { meta: { id: 'x003_minomon', width: 48, height: 42, frames: 22, baseline: 29, cx: 23.5, body: 12, name: '데롱몬' },
      portrait: { x: 17, y: 7, width: 13, height: 22 }, clips: wormmonLineClips },
    { meta: { id: 'x004_wormmon', width: 48, height: 42, frames: 22, baseline: 30, cx: 24, body: 12, name: '추추몬' },
      portrait: { x: 13, y: 12, width: 22, height: 18 }, clips: wormmonLineClips },
    { meta: { id: 'x005_stingmon', width: 64, height: 45, frames: 22, baseline: 31, cx: 32, body: 16, name: '스팅몬' },
      portrait: { x: 21, y: 1, width: 24, height: 30 }, clips: wormmonLineClips },
    { meta: { id: 'x006_jewelbeemon', width: 72, height: 56, frames: 22, baseline: 42, cx: 36, body: 17, name: '주엘비몬' },
      portrait: { x: 23, y: 7, width: 23, height: 35 }, clips: wormmonLineClips },
    { meta: { id: 'x007_paildramon', width: 72, height: 56, frames: 24, baseline: 42, cx: 36, body: 17, name: '파일드라몬' },
      portrait: { x: 21, y: 9, width: 34, height: 33 }, clips: paildramonClips },
    { meta: { id: 'x008_pururumon', width: 48, height: 42, frames: 24, baseline: 29, cx: 24, body: 10, name: '푸르르몬' },
      portrait: { x: 16, y: 18, width: 16, height: 11 }, clips: hawkmonLineClips },
    { meta: { id: 'x009_poromon', width: 48, height: 42, frames: 24, baseline: 30, cx: 24, body: 12, name: '포로몬' },
      portrait: { x: 16, y: 11, width: 16, height: 19 }, clips: hawkmonLineClips },
    { meta: { id: 'x010_hawkmon', width: 48, height: 42, frames: 24, baseline: 31, cx: 24, body: 14, name: '호크몬' },
      portrait: { x: 14, y: 6, width: 21, height: 25 }, clips: hawkmonLineClips },
    { meta: { id: 'x011_aquilamon', width: 64, height: 52, frames: 24, baseline: 41, cx: 32, body: 21, name: '아큐라몬' },
      portrait: { x: 12, y: 16, width: 40, height: 25 }, clips: aquilamonClips },
    { meta: { id: 'x012_silphymon', width: 72, height: 56, frames: 26, baseline: 42, cx: 36, body: 17, name: '실피드몬' },
      portrait: { x: 23, y: 8, width: 30, height: 34 }, clips: silphymonClips },
    { meta: { id: 'x013_omegamon', width: 96, height: 72, frames: 24, baseline: 59, cx: 48, body: 20, name: '오메가몬' },
      portrait: { x: 35, y: 17, width: 37, height: 42 }, clips: royalKnightClips },
    { meta: { id: 'x014_examon', width: 96, height: 72, frames: 24, baseline: 59, cx: 48, body: 25, name: '엑자몬' },
      portrait: { x: 24, y: 12, width: 54, height: 47 }, clips: royalKnightClips },
    // 도도몬 계열 (2026-12-10 Claude 조립): 제미나이 그림을 칸 배치에 맞춰 넣은 초안. 도리몬 칸 7(기술 준비)은 임시 그림.
    { meta: { id: 'x015_dodomon', width: 48, height: 42, frames: 22, baseline: 29, cx: 24, body: 8, name: '도도몬' },
      portrait: { x: 16, y: 14, width: 16, height: 15 }, clips: wormmonLineClips },
    { meta: { id: 'x016_dorimon', width: 48, height: 42, frames: 22, baseline: 30, cx: 24, body: 9, name: '도리몬' },
      portrait: { x: 14, y: 12, width: 20, height: 18 }, clips: wormmonLineClips },
    { meta: { id: 'x017_chibomon', width: 48, height: 42, frames: 22, baseline: 29, cx: 24, body: 9, name: '치코몬' },
      portrait: { x: 15, y: 13, width: 18, height: 17 }, clips: wormmonLineClips },
    { meta: { id: 'x018_demiveemon', width: 48, height: 42, frames: 22, baseline: 29, cx: 24, body: 10, name: '치비몬' },
      portrait: { x: 14, y: 9, width: 20, height: 21 }, clips: wormmonLineClips },
    { meta: { id: 'x019_tsubumon', width: 48, height: 42, frames: 22, baseline: 29, cx: 24, body: 9, name: '츠부몬' },
      portrait: { x: 15, y: 12, width: 18, height: 18 }, clips: wormmonLineClips },
    { meta: { id: 'x020_upamon', width: 48, height: 42, frames: 22, baseline: 29, cx: 24, body: 14, name: '우파몬' },
      portrait: { x: 10, y: 12, width: 28, height: 18 }, clips: wormmonLineClips },
    { meta: { id: 'x021_zerimon', width: 48, height: 42, frames: 22, baseline: 29, cx: 24, body: 12, name: '제리몬' },
      portrait: { x: 12, y: 13, width: 24, height: 17 }, clips: wormmonLineClips },
    { meta: { id: 'x022_gummymon', width: 48, height: 42, frames: 22, baseline: 29, cx: 24, body: 10, name: '구미몬' },
      portrait: { x: 14, y: 7, width: 20, height: 23 }, clips: wormmonLineClips },
    { meta: { id: 'x023_jyarimon', width: 48, height: 42, frames: 22, baseline: 29, cx: 24, body: 9, name: '쟈리몬' },
      portrait: { x: 15, y: 13, width: 18, height: 17 }, clips: wormmonLineClips },
    { meta: { id: 'x024_gigimon', width: 48, height: 42, frames: 22, baseline: 29, cx: 24, body: 10, name: '기기몬' },
      portrait: { x: 14, y: 10, width: 20, height: 20 }, clips: wormmonLineClips },
  );
  const A = window.DIGIMON_ANIMATIONS;
  for (const { meta, clips } of ADDED) {
    if (window.SPRITES.some((m) => m.id === meta.id)) continue;
    window.SPRITES.push(meta);
    A.sprites[meta.id] = A.banks.length;
    const bank = clips.slice();
    // 식사 전용 두 자세와 같은 자세의 포획 버전은 시트 끝에 붙인다.
    // 엑스브이몬은 원래 전용 칸(22·23, 37·38)을 쓴다.
    if (!bank[14]) {
      const bite = meta.frames - 4;
      bank[14] = clip([[bite, 25], [bite + 1, 31]], true);
      bank[24] = clip([[bite + 2, 25], [bite + 3, 31]], true);
    }
    A.banks.push(bank);
  }
  // 원본 도감 초상과 같은 칸 아래 4px 여백. 첫 프레임의 그림 영역만 보여 준다.
  window.addedPortraitStyle = (name, fitted = false) => {
    const entry = ADDED.find(({ meta }) => meta.name === name);
    if (!entry) return null;
    const { meta, portrait = { x: 0, y: 0, width: meta.width, height: meta.height } } = entry;
    const { x, y, width, height } = portrait;
    const { cellWidth = 96, cellHeight = 80 } = window.DEX_ART ?? {};
    const left = Math.floor((cellWidth - width) / 2), bottom = 4;
    const box = fitted ? `width:${width}px;height:${height}px`
      : `padding:${cellHeight - height - bottom}px ${cellWidth - width - left}px ${bottom}px ${left}px`;
    const baseImage = `url(assets/${portrait.image ?? (meta.id + ".png")})`;
    const scale = !portrait.image && window.HD_SPRITES?.[meta.id];
    const hdImage = scale ? `;background-image:image-set(${baseImage} 1x, url(assets/hd/${meta.id}.png) ${scale}x)` : '';
    return `${box};box-sizing:border-box;background-origin:content-box;background-clip:content-box;background-image:${baseImage}${hdImage};background-position:-${x}px -${y}px`;
  };
})();
