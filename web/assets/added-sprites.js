'use strict';
// 원작에 없는 웹판 추가 디지몬의 그림과 동작 (AGENTS.md '새 디지몬 추가 분담').
// 그림·동작은 Codex 담당: 시트는 assets/hd/<id>.png, 판정표는 tools/build_hd_masks.py로 생성.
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
  // 크랩몬은 제공된 집게 들기와 내려찍기 연속 컷을 원본 순서에 맞춰 이어 쓴다.
  const crabClips = wormmonLineClips.slice();
  crabClips[0] = clip([[0, 28], [1, 9], [18, 12], [1, 9]], true);
  crabClips[2] = clip([[0, 7], [1, 6], [18, 7], [19, 6]], true);
  crabClips[3] = clip([[0, 4], [1, 4], [18, 4], [19, 4]], true);
  crabClips[7] = { ...clip([[7, 5], [21, 4], [22, 3], [23, 3], [24, 3], [25, 4], [26, 4], [20, 5], [0, 6]]), hitCell: 24, hitTick: 15 };
  crabClips[8] = { ...clip([[7, 5], [27, 3], [28, 4], [29, 3], [9, 4], [26, 5], [31, 5], [0, 8]]), hitCell: 9, hitTick: 15 };
  crabClips[9] = { ...clip([[7, 4], [30, 4], [28, 4], [27, 3], [2, 4], [25, 4], [9, 5], [20, 4], [0, 5]]), hitCell: 2, hitTick: 15 };
  crabClips[10] = { ...clip([[0, 3], [7, 3], [21, 3], [23, 3], [2, 4], [24, 3], [31, 5], [0, 7]]), hitCell: 2, hitTick: 12 };
  crabClips[28] = clip([[0, 9], [7, 6], [8, 12], [7, 6]], true);
  // 제공된 원본 자세를 연결한다. 18·19는 추가 이동 컷과 포획 버전이다.
  function atlasClips(step, windup, recovery, cheer, strideCell) {
    const bank = wormmonLineClips.slice();
    const stride = (a, b, c, ticks) => clip([[a, ticks], [b, ticks], [c, ticks], [b, ticks]], true);
    bank[2] = stride(0, 1, 18, step);
    bank[3] = stride(0, 1, 18, Math.ceil(step / 2));
    bank[18] = stride(13, 14, 19, step);
    bank[19] = stride(13, 14, 19, Math.ceil(step / 2));
    bank[10] = { ...clip([[0, 5], [7, 7], [2, 7], [7, 4], [0, 8]]), hitCell: 2, hitTick: 12 };
    bank[7] = { ...clip([[0, 5], [7, 10], [9, 10], [7, 4], [0, 8]]), hitCell: 9, hitTick: 15 };
    bank[8] = { ...clip([[7, 15], [9, 10], [0, 12]]), hitCell: 9, hitTick: 15 };
    bank[9] = { ...clip([[0, 6], [7, 9], [9, 12], [0, 10]]), hitCell: 9, hitTick: 15 };
    if (strideCell >= 0) {
      bank[2] = clip([[0, step], [strideCell, step], [1, step], [18, step]], true);
      bank[3] = clip(bank[2].frames.map(([k]) => [k, Math.ceil(step / 2)]), true);
      // 포획 이동 칸은 일반 중간 자세를 모두 배치한 뒤에 붙인다.
      const boundStride = Math.max(windup, recovery, cheer, strideCell) + 1;
      bank[18] = clip([[13, step], [boundStride, step], [14, step], [19, step]], true);
      bank[19] = clip(bank[18].frames.map(([k]) => [k, Math.ceil(step / 2)]), true);
    }
    if (windup >= 0) {
      bank[10].frames.splice(1, 1, [7, 4], [windup, 3]);
      bank[7].frames.splice(1, 1, [7, 5], [windup, 5]);
    }
    if (recovery >= 0) {
      bank[10].frames.splice(-2, 1, [recovery, 4]);
      bank[9].frames.splice(-1, 1, [recovery, 4], [0, 6]);
    }
    if (cheer >= 0) bank[28] = clip([[0, 9], [cheer, 6], [8, 15], [cheer, 6]], true);
    return bank;
  }
  // 원본 시트 재대조 1차. 20 숨쉬기, 21 발 디딤, 22·23 기술, 24 방어,
  // 25 외침, 26 놀람, 27·28 자세 전환, 29·30 포획 중 숨쉬기와 발 디딤.
  function sourceClips(step, groundedDragon = false) {
    const bank = wormmonLineClips.slice();
    const cycle = (cells, ticks) => clip(cells.map(cell => [cell, ticks]), true);
    const strike = (frames, hitCell, hitTick) => ({ ...clip(frames), hitCell, hitTick });
    bank[0] = clip([[0,31],[20,22]], true);
    const stride = groundedDragon ? [21,1,18,1] : [0,21,1,18];
    bank[2] = cycle(stride, step);
    bank[3] = cycle(stride, step / 2);
    bank[4] = clip([[26,37]]);
    bank[7] = strike([[0,5],[7,10],[9,10],[28,4],[0,8]], 9, 15);
    bank[8] = strike([[0,6],[24,9],[22,10],[0,12]], 22, 15);
    bank[9] = strike([[0,5],[7,10],[23,12],[0,10]], 23, 15);
    bank[10] = strike([[0,5],[7,7],[2,7],[28,4],[0,8]], 2, 12);
    bank[11] = clip([[26,5],[1,6]], true);
    bank[12] = clip([[5,15],[20,12]], true);
    bank[16] = clip([[13,31],[29,22]], true);
    bank[18] = cycle([13,30,14,19], step);
    bank[19] = cycle([13,30,14,19], step / 2);
    bank[28] = clip([[0,9],[20,6],[8,15],[20,6]], true);
    bank[29] = clip([[0,11],[25,16]], true);
    bank[30] = clip([[8,10],[20,15],[0,22]], true);
    bank[31] = clip([[27,6],[24,31]]);
    bank[33] = clip([[0,6],[25,25],[0,6]]);
    bank[34] = clip([[24,37]]);
    bank[35] = clip([[25,37]]);
    bank[38] = clip([[26,5],[3,7]]);
    return bank;
  }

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
        {"frames":[[8,4],[7,3]],"loop":false,"start":0}, // 6
        {"frames":[[16,15],[44,8],[15,10],[0,19]],"loop":false,"start":0,"hitCell":44,"hitTick":15}, // 7
        {"frames":[[11,15],[14,8],[15,10],[0,19]],"loop":false,"start":0,"hitCell":14,"hitTick":15}, // 8
        {"frames":[[13,3],[14,3],[12,3],[15,3],[14,3],[12,8],[15,10],[0,19]],"loop":false,"start":0,"hitCell":14,"hitTick":3}, // 9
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
    { meta: { id: 'x013_omegamon', capture: false, width: 96, height: 72, frames: 24, baseline: 59, cx: 48, body: 20, name: '오메가몬' },
      portrait: { x: 35, y: 17, width: 37, height: 42 }, clips: royalKnightClips },
    { meta: { id: 'x014_examon', capture: false, width: 96, height: 72, frames: 24, baseline: 59, cx: 48, body: 25, name: '엑자몬' },
      portrait: { x: 24, y: 12, width: 54, height: 47 }, clips: royalKnightClips },
    // 도도몬 계열 (2026-12-10 Claude 조립): 제미나이 그림을 칸 배치에 맞춰 넣은 초안. 도리몬 칸 7(기술 준비)은 임시 그림.
    { meta: { id: 'x015_dodomon', width: 48, height: 42, frames: 22, baseline: 29, cx: 24, body: 8, name: '도도몬' },
      portrait: { x: 16, y: 14, width: 16, height: 15 }, clips: wormmonLineClips },
    { meta: { id: 'x016_dorimon', width: 48, height: 42, frames: 22, baseline: 30, cx: 24, body: 9, name: '도리몬' },
      portrait: { x: 14, y: 12, width: 20, height: 18 }, clips: wormmonLineClips },
    { meta: { id: 'x017_chibomon', width: 48, height: 42, frames: 35, baseline: 29, cx: 24, body: 7, name: '치코몬' },
      portrait: { x: 15, y: 12, width: 18, height: 18 }, clips: sourceClips(8) },
    { meta: { id: 'x018_demiveemon', width: 48, height: 42, frames: 35, baseline: 29, cx: 24, body: 8, name: '치비몬' },
      portrait: { x: 14, y: 8, width: 20, height: 22 }, clips: sourceClips(8) },
    { meta: { id: 'x019_tsubumon', width: 48, height: 42, frames: 35, baseline: 29, cx: 24, body: 7, name: '츠부몬' },
      portrait: { x: 15, y: 11, width: 18, height: 19 }, clips: sourceClips(8) },
    { meta: { id: 'x020_upamon', width: 48, height: 42, frames: 35, baseline: 29, cx: 24, body: 8, name: '우파몬' },
      portrait: { x: 14, y: 17, width: 20, height: 13 }, clips: sourceClips(8) },
    { meta: { id: 'x021_zerimon', width: 48, height: 42, frames: 35, baseline: 29, cx: 24, body: 9, name: '제리몬' },
      portrait: { x: 12, y: 12, width: 24, height: 18 }, clips: sourceClips(8) },
    { meta: { id: 'x022_gummymon', width: 48, height: 42, frames: 35, baseline: 29, cx: 24, body: 8, name: '구미몬' },
      portrait: { x: 14, y: 6, width: 20, height: 24 }, clips: sourceClips(8) },
    { meta: { id: 'x023_jyarimon', width: 48, height: 42, frames: 35, baseline: 29, cx: 24, body: 7, name: '쟈리몬' },
      portrait: { x: 15, y: 12, width: 18, height: 18 }, clips: sourceClips(8) },
    { meta: { id: 'x024_gigimon', width: 48, height: 42, frames: 35, baseline: 29, cx: 24, body: 8, name: '기기몬' },
      portrait: { x: 14, y: 9, width: 20, height: 21 }, clips: sourceClips(8) },
    { meta: { id: 'x026_armageddemon', capture: false, width: 96, height: 72, frames: 25, baseline: 55, cx: 48, body: 15, name: '아마게몬' },
      portrait: { x: 28, y: 28, width: 40, height: 28 }, clips: atlasClips(10, 20, -1, -1, -1) },
    { meta: { id: 'x027_bryweludramon', capture: false, width: 96, height: 72, frames: 24, baseline: 55, cx: 48, body: 14, name: '브리웨루드라몬' },
      portrait: { x: 30, y: 29, width: 36, height: 27 }, clips: atlasClips(10, -1, -1, -1, -1) },
    { meta: { id: 'x028_budmon', width: 48, height: 42, frames: 35, baseline: 30, cx: 24, body: 8, name: '버드몬' },
      portrait: { x: 14, y: 15, width: 20, height: 16 }, clips: sourceClips(8) },
    { meta: { id: 'x029_cotsucomon', width: 48, height: 42, frames: 29, baseline: 29, cx: 24, body: 8, name: '코츠코몬' },
      portrait: { x: 13, y: 11, width: 22, height: 19 }, clips: atlasClips(8, 22, 23, 21, 20) },
    { meta: { id: 'x030_crabmon', width: 48, height: 42, frames: 36, baseline: 32, cx: 24, body: 12, name: '크랩몬' },
      portrait: { x: 11, y: 13, width: 26, height: 20 }, clips: crabClips },
    { meta: { id: 'x031_cupimon', width: 48, height: 42, frames: 28, baseline: 30, cx: 24, body: 6, name: '큐피몬' },
      portrait: { x: 16, y: 11, width: 16, height: 20 }, clips: atlasClips(6, -1, 22, 21, 20) },
    { meta: { id: 'x033_diablomon', capture: false, width: 96, height: 72, frames: 25, baseline: 55, cx: 48, body: 13, name: '디아블로몬' },
      portrait: { x: 31, y: 31, width: 34, height: 25 }, clips: atlasClips(6, -1, -1, 20, -1) },
    { meta: { id: 'x034_digitamamon', width: 72, height: 56, frames: 27, baseline: 42, cx: 36, body: 10, name: '디지타몬' },
      portrait: { x: 25, y: 15, width: 22, height: 28 }, clips: atlasClips(8, 21, 22, 20, -1) },
    { meta: { id: 'x035_dokugumon', width: 64, height: 52, frames: 29, baseline: 39, cx: 32, body: 12, name: '도쿠구몬' },
      portrait: { x: 16, y: 16, width: 32, height: 24 }, clips: atlasClips(8, -1, 22, 21, 20) },
    { meta: { id: 'x036_dracmon', width: 48, height: 42, frames: 29, baseline: 32, cx: 24, body: 10, name: '드라크몬' },
      portrait: { x: 11, y: 7, width: 26, height: 26 }, clips: atlasClips(8, -1, 22, 21, 20) },
    { meta: { id: 'x037_duramon', width: 72, height: 59, frames: 27, baseline: 52, cx: 36, body: 17, name: '듀라몬' },
      portrait: { x: 14, y: 8, width: 44, height: 45 }, clips: atlasClips(8, -1, -1, -1, 20) },
    { meta: { id: 'x038_durandamon', capture: false, width: 96, height: 72, frames: 28, baseline: 55, cx: 48, body: 8, name: '듀란다몬' },
      portrait: { x: 38, y: 23, width: 20, height: 33 }, clips: atlasClips(10, 22, -1, 21, 20) },
    { meta: { id: 'x039_ebidramon', width: 64, height: 52, frames: 24, baseline: 39, cx: 32, body: 12, name: '에비드라몬' },
      portrait: { x: 16, y: 18, width: 32, height: 22 }, clips: atlasClips(8, -1, -1, -1, -1) },
    { meta: { id: 'x040_espimon', width: 48, height: 42, frames: 29, baseline: 32, cx: 24, body: 9, name: '에스피몬' },
      portrait: { x: 12, y: 5, width: 24, height: 28 }, clips: atlasClips(8, 22, 23, 21, 20) },
    { meta: { id: 'x041_flarerizamon', width: 64, height: 52, frames: 28, baseline: 45, cx: 32, body: 14, name: '플레어리자몬' },
      portrait: { x: 13, y: 10, width: 38, height: 36 }, clips: atlasClips(8, 21, 22, 20, -1) },
    { meta: { id: 'x042_flymon', width: 64, height: 52, frames: 27, baseline: 39, cx: 32, body: 10, name: '플라이몬' },
      portrait: { x: 19, y: 12, width: 26, height: 28 }, clips: atlasClips(6, 21, 22, 20, -1) },
    { meta: { id: 'x043_fumamon', width: 72, height: 56, frames: 24, baseline: 46, cx: 36, body: 22, name: '후우마몬' },
      portrait: { x: 7, y: 4, width: 58, height: 43 }, clips: atlasClips(8, -1, -1, -1, -1) },
    { meta: { id: 'x044_ghostmon', width: 48, height: 47, frames: 27, baseline: 40, cx: 24, body: 12, name: '고스트몬' },
      portrait: { x: 10, y: 8, width: 28, height: 33 }, clips: atlasClips(6, -1, 21, 20, -1) },
    { meta: { id: 'x045_gigadramon', width: 72, height: 56, frames: 28, baseline: 44, cx: 36, body: 16, name: '기가드라몬' },
      portrait: { x: 18, y: 3, width: 36, height: 42 }, clips: atlasClips(6, 21, 22, -1, 20) },
    { meta: { id: 'x046_gladimon', width: 64, height: 52, frames: 31, baseline: 39, cx: 32, body: 11, name: '글래디몬' },
      portrait: { x: 17, y: 11, width: 30, height: 29 }, clips: atlasClips(8, 22, 23, 21, 20) },
    { meta: { id: 'x047_golemon', width: 64, height: 52, frames: 28, baseline: 43, cx: 32, body: 17, name: '골렘몬' },
      portrait: { x: 10, y: 8, width: 44, height: 36 }, clips: atlasClips(10, -1, -1, 21, 20) },
    { meta: { id: 'x048_heavyleomon', capture: false, width: 96, height: 72, frames: 25, baseline: 55, cx: 48, body: 21, name: '헤비레오몬' },
      portrait: { x: 20, y: 4, width: 56, height: 52 }, clips: atlasClips(10, -1, -1, -1, -1) },
    { meta: { id: 'x049_hi_commandramon', width: 64, height: 52, frames: 28, baseline: 39, cx: 32, body: 14, name: '하이커맨드라몬' },
      portrait: { x: 13, y: 9, width: 38, height: 31 }, clips: atlasClips(8, 22, -1, 21, 20) },
    { meta: { id: 'x050_hippogryphonmon', width: 72, height: 64, frames: 28, baseline: 57, cx: 36, body: 18, name: '히포그리포몬' },
      portrait: { x: 12, y: 18, width: 48, height: 40 }, clips: atlasClips(8, 21, 22, -1, 20) },
    { meta: { id: 'x051_hoverespimon', width: 64, height: 52, frames: 30, baseline: 40, cx: 32, body: 11, name: '호버에스피몬' },
      portrait: { x: 18, y: 13, width: 28, height: 28 }, clips: atlasClips(6, 22, 23, 21, 20) },
    { meta: { id: 'x052_hydramon', capture: false, width: 96, height: 72, frames: 29, baseline: 55, cx: 48, body: 11, name: '히드라몬' },
      portrait: { x: 33, y: 29, width: 30, height: 27 }, clips: atlasClips(10, 22, 23, 21, 20) },
    { meta: { id: 'x053_imperialdramon_dragonmode', capture: false, width: 96, height: 72, frames: 35, baseline: 55, cx: 48, body: 14, name: '황제드라몬(드래곤모드)' },
      portrait: { x: 33, y: 35, width: 30, height: 21 }, clips: sourceClips(10, true) },
    { meta: { id: 'x054_infermon', width: 72, height: 56, frames: 27, baseline: 42, cx: 36, body: 17, name: '인펠몬' },
      portrait: { x: 14, y: 11, width: 44, height: 32 }, clips: atlasClips(8, 21, 22, 20, -1) },
    { meta: { id: 'x055_jagamon', width: 72, height: 56, frames: 28, baseline: 42, cx: 36, body: 16, name: '쟈가몬' },
      portrait: { x: 15, y: 6, width: 42, height: 37 }, clips: atlasClips(10, 21, 22, -1, 20) },
    { meta: { id: 'x056_jazardmon', width: 64, height: 52, frames: 28, baseline: 39, cx: 32, body: 14, name: '재자몬' },
      portrait: { x: 13, y: 15, width: 38, height: 25 }, clips: atlasClips(8, -1, 22, 21, 20) },
    { meta: { id: 'x057_jazarichmon', width: 88, height: 56, frames: 27, baseline: 47, cx: 44, body: 19, name: '재자리치몬' },
      portrait: { x: 19, y: 9, width: 50, height: 39 }, clips: atlasClips(6, -1, -1, 21, 20) },
    { meta: { id: 'x058_jijimon', capture: false, width: 96, height: 72, frames: 25, baseline: 55, cx: 48, body: 12, name: '지지몬' },
      portrait: { x: 32, y: 18, width: 32, height: 38 }, clips: atlasClips(10, 20, -1, -1, -1) },
    { meta: { id: 'x059_kakkinmon', width: 48, height: 42, frames: 28, baseline: 30, cx: 24, body: 8, name: '캇킨몬' },
      portrait: { x: 13, y: 12, width: 22, height: 19 }, clips: atlasClips(8, 21, 22, -1, 20) },
    { meta: { id: 'x060_keramon', width: 48, height: 42, frames: 30, baseline: 32, cx: 24, body: 11, name: '케라몬' },
      portrait: { x: 9, y: 3, width: 30, height: 30 }, clips: atlasClips(6, 22, 23, 21, 20) },
    { meta: { id: 'x061_kodokugumon', width: 48, height: 42, frames: 28, baseline: 32, cx: 24, body: 11, name: '코도쿠구몬' },
      portrait: { x: 10, y: 12, width: 28, height: 21 }, clips: atlasClips(8, 22, -1, 21, 20) },
    { meta: { id: 'x062_kokabuterimon', width: 48, height: 44, frames: 27, baseline: 37, cx: 24, body: 12, name: '코카부테리몬' },
      portrait: { x: 9, y: 5, width: 30, height: 33 }, clips: atlasClips(8, 20, 21, -1, -1) },
    { meta: { id: 'x063_kokuwamon', width: 48, height: 42, frames: 29, baseline: 32, cx: 24, body: 10, name: '코쿠와몬' },
      portrait: { x: 11, y: 7, width: 26, height: 26 }, clips: atlasClips(8, 22, 23, 21, 20) },
    { meta: { id: 'x064_kuramon', width: 48, height: 42, frames: 28, baseline: 29, cx: 24, body: 7, name: '쿠라몬' },
      portrait: { x: 15, y: 13, width: 18, height: 17 }, clips: atlasClips(8, 22, -1, 21, 20) },
    { meta: { id: 'x065_kyukimon', width: 72, height: 58, frames: 28, baseline: 51, cx: 36, body: 14, name: '큐우키몬' },
      portrait: { x: 17, y: 10, width: 38, height: 42 }, clips: atlasClips(8, -1, 22, 21, 20) },
    { meta: { id: 'x066_lalamon', width: 48, height: 42, frames: 29, baseline: 32, cx: 24, body: 8, name: '라라몬' },
      portrait: { x: 13, y: 5, width: 22, height: 28 }, clips: atlasClips(8, 22, 23, 21, 20) },
    { meta: { id: 'x067_lavogaritamon', width: 72, height: 57, frames: 25, baseline: 50, cx: 36, body: 19, name: '라보가리타몬' },
      portrait: { x: 11, y: 11, width: 50, height: 40 }, clips: atlasClips(8, 20, -1, -1, -1) },
    { meta: { id: 'x068_lavorvomon', width: 64, height: 52, frames: 29, baseline: 39, cx: 32, body: 14, name: '라보르보몬' },
      portrait: { x: 14, y: 8, width: 36, height: 32 }, clips: atlasClips(8, 22, 23, 21, 20) },
    { meta: { id: 'x069_lilamon', width: 72, height: 56, frames: 28, baseline: 46, cx: 36, body: 14, name: '라일라몬' },
      portrait: { x: 17, y: 2, width: 38, height: 45 }, clips: atlasClips(6, 21, 22, 20, -1) },
    { meta: { id: 'x071_ludomon', width: 48, height: 42, frames: 29, baseline: 32, cx: 24, body: 10, name: '루도몬' },
      portrait: { x: 11, y: 9, width: 26, height: 24 }, clips: atlasClips(8, 22, 23, 21, 20) },
    { meta: { id: 'x072_machmon', width: 64, height: 52, frames: 29, baseline: 39, cx: 32, body: 18, name: '마하몬' },
      portrait: { x: 8, y: 17, width: 48, height: 23 }, clips: atlasClips(8, 22, 23, 21, 20) },
    { meta: { id: 'x073_madleomon', width: 64, height: 52, frames: 29, baseline: 39, cx: 32, body: 14, name: '매드레오몬' },
      portrait: { x: 14, y: 8, width: 36, height: 32 }, clips: atlasClips(10, 22, 23, 21, 20) },
    { meta: { id: 'x074_magnadramon', capture: false, width: 96, height: 72, frames: 25, baseline: 56, cx: 48, body: 20, name: '홀리드라몬' },
      portrait: { x: 22, y: 7, width: 52, height: 50 }, clips: atlasClips(6, -1, -1, -1, -1) },
    { meta: { id: 'x075_marinbullmon', width: 68, height: 54, frames: 29, baseline: 47, cx: 34, body: 20, name: '마린불몬' },
      portrait: { x: 8, y: 6, width: 52, height: 42 }, clips: atlasClips(8, 22, 23, 21, 20) },
    { meta: { id: 'x076_mekanorimon', width: 64, height: 52, frames: 30, baseline: 39, cx: 32, body: 14, name: '메카노몬' },
      portrait: { x: 14, y: 9, width: 36, height: 31 }, clips: atlasClips(8, 22, 23, 21, 20) },
    { meta: { id: 'x078_missimon', width: 48, height: 42, frames: 28, baseline: 30, cx: 24, body: 8, name: '미사일몬' },
      portrait: { x: 13, y: 13, width: 22, height: 18 }, clips: atlasClips(6, 21, 22, -1, 20) },
    { meta: { id: 'x079_myotismon', width: 72, height: 56, frames: 26, baseline: 46, cx: 36, body: 14, name: '묘티스몬' },
      portrait: { x: 18, y: 4, width: 36, height: 43 }, clips: atlasClips(8, -1, -1, -1, 20) },
    { meta: { id: 'x080_oboromon', width: 74, height: 63, frames: 25, baseline: 56, cx: 37, body: 17, name: '오보로몬' },
      portrait: { x: 15, y: 15, width: 44, height: 42 }, clips: atlasClips(6, -1, 20, -1, -1) },
    { meta: { id: 'x081_octmon', width: 64, height: 52, frames: 26, baseline: 42, cx: 32, body: 14, name: '옥토몬' },
      portrait: { x: 13, y: 14, width: 38, height: 29 }, clips: atlasClips(8, 20, 21, -1, -1) },
    { meta: { id: 'x082_petermon', width: 64, height: 52, frames: 27, baseline: 39, cx: 32, body: 11, name: '피터몬' },
      portrait: { x: 17, y: 9, width: 30, height: 31 }, clips: atlasClips(8, 21, -1, 20, -1) },
    { meta: { id: 'x083_pinamon', width: 48, height: 42, frames: 29, baseline: 30, cx: 24, body: 9, name: '피나몬' },
      portrait: { x: 12, y: 10, width: 24, height: 21 }, clips: atlasClips(8, 22, 23, 21, 20) },
    { meta: { id: 'x084_polarbearmon', width: 72, height: 56, frames: 27, baseline: 45, cx: 36, body: 18, name: '폴라베어몬' },
      portrait: { x: 12, y: 9, width: 48, height: 37 }, clips: atlasClips(10, 21, 22, 20, -1) },
    { meta: { id: 'x085_porcupamon', width: 64, height: 52, frames: 29, baseline: 39, cx: 32, body: 8, name: '포큐파몬' },
      portrait: { x: 22, y: 11, width: 20, height: 29 }, clips: atlasClips(8, -1, 22, 21, 20) },
    { meta: { id: 'x086_pumpkinmon', width: 72, height: 56, frames: 28, baseline: 42, cx: 36, body: 9, name: '펌프몬' },
      portrait: { x: 24, y: 11, width: 24, height: 32 }, clips: atlasClips(8, 21, 22, -1, 20) },
    { meta: { id: 'x087_pupumon', width: 48, height: 42, frames: 29, baseline: 29, cx: 24, body: 8, name: '푸푸몬' },
      portrait: { x: 14, y: 8, width: 20, height: 22 }, clips: atlasClips(6, 22, 23, 21, 20) },
    { meta: { id: 'x088_putimon', width: 48, height: 42, frames: 29, baseline: 29, cx: 24, body: 9, name: '푸티몬' },
      portrait: { x: 12, y: 8, width: 24, height: 22 }, clips: atlasClips(6, 22, 23, 21, 20) },
    { meta: { id: 'x089_puwamon', width: 48, height: 42, frames: 29, baseline: 29, cx: 24, body: 9, name: '뿌와몬' },
      portrait: { x: 12, y: 10, width: 24, height: 20 }, clips: atlasClips(6, 22, 23, 21, 20) },
    { meta: { id: 'x090_raijiludomon', width: 72, height: 56, frames: 28, baseline: 48, cx: 36, body: 15, name: '라이짓루도몬' },
      portrait: { x: 14, y: 9, width: 44, height: 40 }, clips: atlasClips(8, 21, 22, -1, 20) },
    { meta: { id: 'x091_relemon', width: 48, height: 42, frames: 28, baseline: 29, cx: 24, body: 8, name: '레레몬' },
      portrait: { x: 14, y: 17, width: 20, height: 13 }, clips: atlasClips(8, 21, 22, -1, 20) },
    { meta: { id: 'x092_roachmon', width: 64, height: 52, frames: 29, baseline: 40, cx: 32, body: 12, name: '로치몬' },
      portrait: { x: 16, y: 8, width: 32, height: 33 }, clips: atlasClips(8, -1, 22, 21, 20) },
    { meta: { id: 'x093_sakumon', width: 48, height: 42, frames: 29, baseline: 29, cx: 24, body: 7, name: '사쿠몬' },
      portrait: { x: 15, y: 7, width: 18, height: 23 }, clips: atlasClips(8, 22, 23, 21, 20) },
    { meta: { id: 'x094_sakuttomon', width: 48, height: 42, frames: 29, baseline: 30, cx: 24, body: 8, name: '사쿳토몬' },
      portrait: { x: 13, y: 10, width: 22, height: 21 }, clips: atlasClips(8, 22, 23, 21, 20) },
    { meta: { id: 'x095_sakuyamon', capture: false, width: 96, height: 72, frames: 26, baseline: 55, cx: 48, body: 13, name: '샤크라몬' },
      portrait: { x: 31, y: 16, width: 34, height: 40 }, clips: atlasClips(8, 20, -1, -1, -1) },
    { meta: { id: 'x096_sangomon', width: 48, height: 42, frames: 29, baseline: 32, cx: 24, body: 12, name: '산호몬' },
      portrait: { x: 8, y: 12, width: 32, height: 21 }, clips: atlasClips(8, 22, 23, 21, 20) },
    { meta: { id: 'x097_seraphimon', capture: false, width: 96, height: 72, frames: 26, baseline: 62, cx: 48, body: 16, name: '세라피몬' },
      portrait: { x: 27, y: 5, width: 42, height: 58 }, clips: atlasClips(6, 21, -1, 20, -1) },
    { meta: { id: 'x098_sistermon_ciel', width: 64, height: 52, frames: 27, baseline: 39, cx: 32, body: 11, name: '시스터몬시엘' },
      portrait: { x: 18, y: 12, width: 28, height: 28 }, clips: atlasClips(8, 20, -1, -1, -1) },
    { meta: { id: 'x099_sistermon_noir', width: 64, height: 52, frames: 30, baseline: 39, cx: 32, body: 8, name: '시스터몬느와르' },
      portrait: { x: 21, y: 10, width: 22, height: 30 }, clips: atlasClips(8, 22, -1, 21, 20) },
    { meta: { id: 'x100_skadimon', capture: false, width: 96, height: 72, frames: 24, baseline: 63, cx: 48, body: 19, name: '스카디몬' },
      portrait: { x: 21, y: 14, width: 54, height: 50 }, clips: atlasClips(6, -1, -1, -1, -1) },
    { meta: { id: 'x101_skullknightmon', width: 64, height: 52, frames: 28, baseline: 39, cx: 32, body: 13, name: '스컬나이트몬' },
      portrait: { x: 15, y: 12, width: 34, height: 28 }, clips: atlasClips(8, 21, 22, 20, -1) },
    { meta: { id: 'x103_solarmon', width: 48, height: 42, frames: 27, baseline: 34, cx: 24, body: 9, name: '솔라몬' },
      portrait: { x: 12, y: 11, width: 24, height: 24 }, clips: atlasClips(8, -1, -1, 21, 20) },
    { meta: { id: 'x104_sunflowmon', width: 64, height: 52, frames: 28, baseline: 39, cx: 32, body: 12, name: '해바라기몬' },
      portrait: { x: 16, y: 9, width: 32, height: 31 }, clips: atlasClips(8, 22, -1, 21, 20) },
    { meta: { id: 'x105_syakomon', width: 48, height: 42, frames: 28, baseline: 32, cx: 24, body: 9, name: '샤코몬' },
      portrait: { x: 12, y: 5, width: 24, height: 28 }, clips: atlasClips(8, 21, 22, -1, 20) },
    { meta: { id: 'x106_tankdramon', width: 72, height: 56, frames: 28, baseline: 46, cx: 36, body: 16, name: '탱크드라몬' },
      portrait: { x: 15, y: 7, width: 42, height: 40 }, clips: atlasClips(10, -1, 22, 21, 20) },
    { meta: { id: 'x107_tankmon', width: 64, height: 52, frames: 29, baseline: 39, cx: 32, body: 13, name: '탱크몬' },
      portrait: { x: 15, y: 14, width: 34, height: 26 }, clips: atlasClips(10, 22, 23, 21, 20) },
    { meta: { id: 'x108_taomon', width: 72, height: 56, frames: 25, baseline: 47, cx: 36, body: 18, name: '도사몬' },
      portrait: { x: 12, y: 6, width: 48, height: 42 }, clips: atlasClips(8, -1, 20, -1, -1) },
    { meta: { id: 'x109_tialudomon', width: 64, height: 52, frames: 29, baseline: 39, cx: 32, body: 12, name: '티아루도몬' },
      portrait: { x: 16, y: 12, width: 32, height: 28 }, clips: atlasClips(8, 22, 23, 21, 20) },
    { meta: { id: 'x110_tobiumon', width: 64, height: 52, frames: 29, baseline: 39, cx: 32, body: 14, name: '토비우몬' },
      portrait: { x: 14, y: 22, width: 36, height: 18 }, clips: atlasClips(6, 22, 23, 21, 20) },
    { meta: { id: 'x111_troopmon', width: 64, height: 52, frames: 30, baseline: 39, cx: 32, body: 11, name: '트루프몬' },
      portrait: { x: 18, y: 10, width: 28, height: 30 }, clips: atlasClips(8, 22, 23, 21, 20) },
    { meta: { id: 'x112_tsumemon', width: 48, height: 42, frames: 28, baseline: 30, cx: 24, body: 10, name: '츠메몬' },
      portrait: { x: 11, y: 5, width: 26, height: 26 }, clips: atlasClips(8, 22, -1, 21, 20) },
    { meta: { id: 'x113_tumblemon', width: 48, height: 42, frames: 26, baseline: 29, cx: 24, body: 8, name: '텀블몬' },
      portrait: { x: 13, y: 11, width: 22, height: 19 }, clips: atlasClips(8, 20, 21, -1, -1) },
    { meta: { id: 'x114_tuskmon', width: 64, height: 52, frames: 27, baseline: 39, cx: 32, body: 11, name: '터스크몬' },
      portrait: { x: 17, y: 12, width: 30, height: 28 }, clips: atlasClips(8, 21, 22, 20, -1) },
    { meta: { id: 'x115_vilemon', width: 64, height: 52, frames: 27, baseline: 39, cx: 32, body: 11, name: '이블몬' },
      portrait: { x: 17, y: 12, width: 30, height: 28 }, clips: atlasClips(6, 21, 22, 20, -1) },
    { meta: { id: 'x116_viximon', width: 48, height: 42, frames: 29, baseline: 30, cx: 24, body: 8, name: '포코몬' },
      portrait: { x: 13, y: 10, width: 22, height: 21 }, clips: atlasClips(8, 22, 23, 21, 20) },
    { meta: { id: 'x117_wargrowlmon', width: 72, height: 56, frames: 25, baseline: 47, cx: 36, body: 19, name: '메가로그라우몬' },
      portrait: { x: 11, y: 5, width: 50, height: 43 }, clips: atlasClips(8, 20, -1, -1, -1) },
    { meta: { id: 'x118_yakiimon', width: 64, height: 52, frames: 30, baseline: 39, cx: 32, body: 8, name: '야키이몬' },
      portrait: { x: 21, y: 11, width: 22, height: 29 }, clips: atlasClips(8, 22, 23, 21, 20) },
    { meta: { id: 'x119_zubaeagermon', width: 64, height: 52, frames: 29, baseline: 39, cx: 32, body: 13, name: '즈바이거몬' },
      portrait: { x: 15, y: 11, width: 34, height: 29 }, clips: atlasClips(8, 22, 23, 21, 20) },
    { meta: { id: 'x120_zubamon', width: 48, height: 42, frames: 28, baseline: 32, cx: 24, body: 10, name: '즈바몬' },
      portrait: { x: 11, y: 4, width: 26, height: 29 }, clips: atlasClips(8, 22, -1, 21, 20) },
  );

  // 제공 시트의 이동 후보 가운데 착지, 공격, 정면 전환이 끼는 구간을 제외한다.
  // 일반·포획은 셀 번호가 다르므로 기존 이동 순서의 위치로 짝을 맞춘다.
  const strideOrder = {
    x038: [0, 1, 2, 1], x042: [2, 0, 1, 0], x044: [1, 2],
    x057: [0, 2, 3, 2], x060: [1, 2, 3, 2], x078: [1, 2, 3, 2],
    x079: [2, 3], x108: [1, 2], x110: [1, 2, 3, 2], x118: [1, 2, 3, 2],
  };
  // 종별 기술의 명중 그림만 교체한다. 준비 시간과 회복 시간은 유지한다.
  const skillPoses = {
    x007: { 7: 19 },
    x011: { 7: 8 },
    x013: { 7: 9 },
    x014: { 7: 9 },
    x030: { 9: 26 },
    x035: { 7: 24 },
    x036: { 9: 24 },
    x037: { 9: 22 },
    x041: { 9: 23 },
    x044: { 9: 22 },
    x046: { 7: 25, 9: 26 },
    x047: { 9: 23 },
    x048: { 7: 20 },
    x051: { 7: 25 },
    x060: { 9: 25 },
    x062: { 9: 22 },
    x069: { 9: 23 },
    x074: { 9: 20 },
    x076: { 7: 25 },
    x082: { 7: 22 },
    x085: { 7: 24 },
    x092: { 9: 24 },
    x095: { 9: 21 },
    x098: { 7: 21, 9: 22 },
    x099: { 7: 24, 9: 25 },
    x101: { 7: 23 },
    x111: { 9: 25 },
    x118: { 7: 25 },
  };
  // tools/sync_baked_idle.py 생성. 0번은 기존 보행·식사·초상 기준 칸으로 유지한다.
  // BEGIN baked idle
  const bakedIdle = {
    'x001_xvmon': [[63,4],[64,3],[65,3],[66,3],[67,3],[68,3]],
    'x002_leafmon': [[18,3],[19,2],[20,2],[21,2],[22,2],[23,2],[24,2]],
    'x003_minomon': [[18,3],[19,2],[20,2],[21,2],[22,2],[23,2]],
    'x004_wormmon': [[18,3],[19,2],[20,2],[21,2],[22,2],[23,2]],
    'x005_stingmon': [[18,3],[19,3],[20,2],[21,3],[22,3],[23,2]],
    'x007_paildramon': [[20,2],[21,1],[22,1],[23,1],[24,1],[25,1],[26,1],[27,1],[28,1],[29,1],[30,1],[31,1]],
    'x008_pururumon': [[20,3],[21,2],[22,2],[23,3],[24,3],[25,3]],
    'x009_poromon': [[20,1],[21,2],[22,1],[23,1],[24,1],[25,1],[26,1],[27,1],[28,1],[29,1],[30,1],[31,1]],
    'x010_hawkmon': [[20,3],[21,5],[20,3],[22,2]],
    'x011_aquilamon': [[20,3],[21,1],[22,1],[23,1],[24,1],[25,1],[26,1],[27,1],[28,1],[29,1],[30,1],[31,1],[32,1],[33,1],[34,1],[35,1],[36,1],[37,1],[38,1],[39,1],[40,1],[41,1],[42,2]],
    'x012_silphymon': [[22,3],[23,3],[24,2],[25,3],[26,3],[27,2]],
    'x017_chibomon': [[31,3],[32,2],[33,2],[34,2],[35,2],[36,2]],
    'x018_demiveemon': [[31,3],[32,3],[33,2],[34,3],[35,3],[36,2]],
    'x019_tsubumon': [[31,3],[32,2],[33,2],[34,2],[35,2],[36,2]],
    'x020_upamon': [[31,3],[32,2],[33,2],[34,2],[35,2],[36,2]],
    'x021_zerimon': [[31,3],[32,2],[33,2],[34,2],[35,2],[36,2]],
    'x022_gummymon': [[31,3],[32,1],[33,1],[34,1],[35,1],[36,1],[37,1],[38,1],[39,1],[40,1],[41,1]],
    'x023_jyarimon': [[31,3],[32,2],[33,1],[34,1],[35,1],[36,1],[37,1],[38,1],[39,1],[40,1]],
    'x024_gigimon': [[31,2],[32,1],[33,1],[34,1],[35,1],[36,1],[37,1],[38,2],[39,1],[40,1],[41,1],[42,1],[43,1],[44,1]],
    'x026_armageddemon': [[21,2],[22,1],[23,1],[24,1],[25,1],[26,1],[27,1],[28,1],[29,1],[30,1],[31,1],[32,1],[33,1],[34,1],[35,1]],
    'x027_bryweludramon': [[20,1],[21,1],[22,1],[23,1],[24,1],[25,1],[26,1],[27,1],[28,1],[29,1],[30,1],[31,2]],
    'x028_budmon': [[31,3],[32,2],[33,2],[34,2],[35,2],[36,2]],
    'x029_cotsucomon': [[25,1],[26,1],[27,1],[28,1],[29,1],[30,2],[31,1],[32,1],[33,1],[34,1],[35,2]],
    'x030_crabmon': [[32,3],[33,3],[34,2],[35,3],[36,3],[37,2]],
    'x031_cupimon': [[24,3],[25,2],[26,2],[27,2],[28,2],[29,2]],
    'x033_diablomon': [[21,5],[22,3],[23,4],[24,4],[25,5],[26,2]],
    'x034_digitamamon': [[23,2],[24,1],[25,1],[26,1],[27,1],[28,1],[29,1],[30,1],[31,1],[32,1],[33,2]],
    'x035_dokugumon': [[25,3],[26,3],[27,2],[28,3],[29,2]],
    'x036_dracmon': [[25,1],[26,1],[27,1],[28,1],[29,1],[30,1],[31,1],[32,1],[33,1],[34,1],[35,1],[36,1],[37,1]],
    'x037_duramon': [[23,3],[24,2],[25,2],[23,2],[26,2],[27,2]],
    'x038_durandamon': [[24,1],[25,1],[26,1],[27,1],[28,1],[29,1],[30,1],[31,1],[32,1],[33,1],[34,1],[35,1],[36,1],[37,1]],
    'x039_ebidramon': [[20,2],[21,1],[22,1],[23,1],[24,1],[25,1],[26,1],[27,1],[26,1],[28,1],[29,1],[30,1],[31,1],[32,1],[33,1]],
    'x040_espimon': [[25,3],[26,2],[27,2],[28,2],[29,2],[30,2]],
    'x041_flarerizamon': [[24,4],[25,3],[26,3],[27,3],[28,3],[29,3]],
    'x042_flymon': [[23,1],[24,1],[25,1],[26,1],[27,1],[28,1],[29,1],[30,1],[31,1],[32,1],[33,1],[34,1],[35,1]],
    'x043_fumamon': [[20,3],[21,2],[22,2],[23,2],[24,2],[25,2]],
    'x044_ghostmon': [[23,2],[24,2],[25,1],[26,1],[27,1],[28,2],[29,1],[30,1],[31,2],[32,1],[33,1],[34,1],[35,1],[36,1],[37,1]],
    'x045_gigadramon': [[24,1],[25,1],[26,1],[27,1],[28,1],[29,1],[30,1],[31,1],[32,1],[31,1],[33,1],[34,1],[35,1],[36,1],[37,1],[38,1]],
    'x046_gladimon': [[27,2],[28,1],[29,1],[30,1],[31,1],[32,1],[33,1],[34,1],[35,1],[36,1]],
    'x047_golemon': [[24,5],[25,5],[26,4],[27,5],[28,5],[29,4]],
    'x048_heavyleomon': [[21,3],[22,1],[23,1],[24,2],[25,2],[26,1],[27,1],[28,2]],
    'x049_hi_commandramon': [[24,3],[25,2],[26,2],[27,2],[28,2],[29,2]],
    'x050_hippogryphonmon': [[24,1],[25,1],[26,1],[27,1],[28,1],[29,2],[30,2],[31,1],[32,1],[33,2]],
    'x051_hoverespimon': [[26,3],[27,2],[28,2],[29,2],[30,2],[31,2]],
    'x052_hydramon': [[25,2],[26,1],[27,1],[28,1],[29,1],[30,1],[31,1],[32,1],[33,1],[34,1],[35,1],[36,1]],
    'x053_imperialdramon_dragonmode': [[31,1],[32,1],[33,1],[34,1],[35,1],[36,1],[37,1],[38,1],[39,2],[40,2],[41,1],[42,1],[43,1],[44,1],[45,1],[46,1],[47,1]],
    'x054_infermon': [[23,3],[24,3],[25,2],[26,3],[27,3],[28,2]],
    'x055_jagamon': [[24,3],[25,2],[26,2],[27,2],[28,2],[29,2]],
    'x056_jazardmon': [[24,3],[25,2],[26,2],[27,2],[28,2],[29,2]],
    'x057_jazarichmon': [[23,3],[24,2],[25,2],[26,2],[27,1],[28,1],[29,2]],
    'x059_kakkinmon': [[24,3],[25,4],[26,2],[27,2],[28,2]],
    'x060_keramon': [[26,2],[27,1],[28,1],[29,1],[30,1],[31,1],[32,2],[33,1],[34,1],[35,2],[36,1],[37,1],[38,1],[39,1],[40,1],[41,1]],
    'x061_kodokugumon': [[24,4],[25,3],[26,3],[27,3],[28,3]],
    'x062_kokabuterimon': [[23,3],[24,2],[25,2],[26,2],[27,2],[28,2]],
    'x063_kokuwamon': [[25,4],[26,3],[27,3],[28,3],[29,3],[25,3]],
    'x064_kuramon': [[24,3],[25,2],[26,2],[27,2],[28,2],[29,2]],
    'x065_kyukimon': [[24,3],[25,1],[26,1],[27,1],[28,1],[29,1],[30,1],[31,1],[32,1],[33,2]],
    'x066_lalamon': [[25,3],[26,2],[27,2],[28,2],[27,2],[26,2],[29,2]],
    'x067_lavogaritamon': [[21,3],[22,2],[23,2],[21,2],[24,2],[25,2]],
    'x068_lavorvomon': [[25,3],[26,1],[27,1],[28,1],[29,1],[30,1],[31,1],[32,1],[33,1],[34,2]],
    'x069_lilamon': [[24,1],[25,1],[26,1],[27,1],[28,1],[29,1],[30,1],[31,1],[32,1],[33,1],[34,1],[35,1],[36,1]],
    'x071_ludomon': [[25,1],[26,1],[27,1],[28,2],[29,2],[30,2],[31,2],[32,1],[33,1]],
    'x072_machmon': [[25,2],[26,2],[27,1],[28,2],[29,1]],
    'x073_madleomon': [[25,3],[26,2],[27,2],[28,2],[29,2],[30,2]],
    'x074_magnadramon': [[21,1],[22,1],[23,1],[24,1],[25,1],[26,1],[27,1],[28,1],[29,1],[30,1],[31,1],[32,1],[33,1],[34,1],[35,1],[36,1],[37,1],[38,1],[39,1]],
    'x075_marinbullmon': [[25,4],[26,3],[27,3],[28,3],[29,3]],
    'x076_mekanorimon': [[26,3],[27,2],[28,2],[29,2],[30,2],[31,2]],
    'x078_missimon': [[24,2],[25,1],[26,1],[27,1],[28,1],[29,1],[30,1],[31,1],[32,1],[33,1],[34,1],[35,1]],
    'x079_myotismon': [[22,4],[23,3],[24,3],[25,3],[26,3],[27,3]],
    'x080_oboromon': [[21,1],[22,1],[23,1],[24,1],[25,1],[26,1],[27,1],[28,1],[29,1],[30,1],[31,1],[32,1],[33,1]],
    'x081_octmon': [[22,1],[23,1],[24,1],[25,1],[26,1],[27,1],[28,1],[29,1],[30,2],[31,1],[32,1],[33,2],[34,1],[35,1]],
    'x082_petermon': [[23,2],[24,1],[25,1],[26,1],[27,1],[28,1],[29,1],[30,1],[31,1],[32,1],[33,2]],
    'x083_pinamon': [[25,3],[26,2],[27,1],[28,1],[29,1],[30,1],[31,2],[32,2]],
    'x084_polarbearmon': [[23,3],[24,2],[25,2],[26,2],[27,2],[28,2]],
    'x085_porcupamon': [[25,4],[26,3],[27,3],[28,3],[29,3],[30,3]],
    'x086_pumpkinmon': [[24,4],[25,3],[26,3],[27,3],[28,3],[29,3]],
    'x087_pupumon': [[25,3],[26,2],[27,2],[28,2],[29,2],[26,2]],
    'x088_putimon': [[25,3],[26,3],[27,2],[28,3],[29,3],[30,2]],
    'x089_puwamon': [[25,2],[26,1],[27,1],[28,1],[29,1],[30,1],[31,2],[32,1],[33,2],[34,1],[35,1],[36,1],[37,1],[38,1],[39,1],[40,1]],
    'x090_raijiludomon': [[24,2],[25,1],[26,1],[27,1],[28,1],[29,1],[30,1],[31,2],[32,1],[33,1],[34,1],[35,1],[36,1],[37,1]],
    'x091_relemon': [[24,3],[25,2],[26,1],[27,1],[28,1],[29,1],[30,1],[31,1],[32,1],[33,1]],
    'x092_roachmon': [[25,3],[26,2],[27,2],[28,2],[29,2],[30,2]],
    'x093_sakumon': [[25,4],[26,3],[27,3],[28,3],[29,3],[30,3]],
    'x094_sakuttomon': [[25,2],[26,1],[27,1],[28,1],[29,1],[30,1],[31,1],[32,1],[33,1],[34,1],[35,2]],
    'x095_sakuyamon': [[22,3],[23,2],[24,1],[25,1],[26,1],[27,1],[26,1],[28,1],[29,1],[30,2],[23,2]],
    'x096_sangomon': [[25,3],[26,1],[27,1],[28,1],[29,1],[30,1],[31,1],[32,1],[33,1],[34,1],[35,1],[36,1],[37,2]],
    'x097_seraphimon': [[22,2],[23,1],[24,1],[25,1],[26,1],[27,1],[28,1],[29,2],[30,1],[31,1],[32,1],[33,1],[34,1],[35,1]],
    'x098_sistermon_ciel': [[23,1],[24,1],[25,1],[26,1],[27,1],[28,1],[29,1],[30,1],[31,2]],
    'x099_sistermon_noir': [[26,2],[27,1],[28,1],[29,1],[30,1],[31,1],[32,1],[33,1],[34,1],[35,1],[36,2],[26,2]],
    'x100_skadimon': [[20,1],[21,1],[22,1],[23,1],[24,1],[25,1],[26,1],[27,1],[28,1],[29,1],[30,1],[31,1],[32,1],[33,1],[34,1],[35,1],[36,1],[37,1],[38,1],[39,1]],
    'x101_skullknightmon': [[24,3],[25,2],[26,2],[27,2],[28,2],[29,2]],
    'x103_solarmon': [[23,3],[24,1],[25,1],[26,2],[27,1],[28,1],[29,2],[30,2],[31,2],[32,1],[33,2],[34,2],[35,2],[36,2],[37,2],[38,1],[29,1],[30,2],[39,2],[40,2]],
    'x104_sunflowmon': [[24,2],[25,1],[26,1],[27,1],[28,1],[29,1],[30,1],[31,1],[32,1],[33,1],[34,2]],
    'x105_syakomon': [[24,3],[25,3],[26,2],[27,3],[28,3],[29,2]],
    'x106_tankdramon': [[24,3],[25,2],[26,2],[27,2],[28,2],[29,2]],
    'x107_tankmon': [[25,4],[26,3],[27,3],[28,3],[29,3],[30,3]],
    'x108_taomon': [[21,3],[22,3],[23,2],[24,3],[25,3],[26,2]],
    'x109_tialudomon': [[25,3],[26,2],[27,2],[28,2],[29,2],[30,2]],
    'x110_tobiumon': [[25,1],[26,1],[27,1],[28,1],[29,1],[30,1],[31,1],[32,1],[33,1],[34,1],[35,1],[36,1],[37,1]],
    'x111_troopmon': [[26,3],[27,2],[28,2],[29,2],[30,2],[31,2]],
    'x112_tsumemon': [[24,3],[25,2],[26,2],[27,2],[28,2],[29,2]],
    'x113_tumblemon': [[22,3],[23,2],[24,2],[25,2],[26,2],[27,2]],
    'x114_tuskmon': [[23,3],[24,2],[25,2],[26,2],[27,2],[28,2]],
    'x115_vilemon': [[23,4],[24,3],[25,3],[26,3],[27,3],[23,4],[24,3],[25,3],[26,3],[27,3]],
    'x116_viximon': [[25,3],[26,2],[27,2],[28,2],[29,2],[30,2],[31,2],[32,2]],
    'x117_wargrowlmon': [[21,4],[22,3],[23,3],[24,3],[25,3],[26,3]],
    'x118_yakiimon': [[26,3],[27,2],[28,2],[29,2],[30,2],[31,2]],
    'x119_zubaeagermon': [[25,2],[26,2],[27,1],[28,2],[29,1],[30,2]],
    'x120_zubamon': [[24,3],[25,2],[26,2],[27,2],[28,2],[29,2]],
  };
  // END baked idle
  const A = window.DIGIMON_ANIMATIONS;
  for (const { meta, clips } of ADDED) {
    if (window.SPRITES.some((m) => m.id === meta.id)) continue;
    // 추가종만 HD 단일 시트로 등록한다. width·height·cx·baseline은 논리 좌표다.
    meta.hdOnly = true;
    meta.sheetScale = window.HD_SPRITES?.[meta.id] ?? 4;
    window.SPRITES.push(meta);
    A.sprites[meta.id] = A.banks.length;
    const bank = clips.slice();
    const rest = bakedIdle[meta.id];
    if (rest) {
      meta.bakedIdle = true;
      bank[0] = { ...clip(rest, true), tickRate: 16 };
      meta.frames += new Set(rest.map(([cell]) => cell)).size;
    }
    // 식사 전용 두 자세와 같은 자세의 포획 버전은 시트 끝에 붙인다.
    // 엑스브이몬은 원래 전용 칸(22·23, 37·38)을 쓴다.
    if (!bank[14]) {
      const bite = meta.frames - 4;
      bank[14] = clip([[bite, 25], [bite + 1, 31]], true);
      bank[24] = clip([[bite + 2, 25], [bite + 3, 31]], true);
    }
    const order = strideOrder[meta.id.slice(0, 4)];
    if (order) {
      for (const i of [2, 3, 18, 19]) {
        const steps = bank[i].frames;
        bank[i] = clip(order.map(j => [steps[j][0], steps[j][1] * (4 / order.length)]), true);
      }
    }
    const poses = skillPoses[meta.id.slice(0, 4)];
    if (poses) {
      for (const [seq, hitCell] of Object.entries(poses)) {
        const action = bank[seq];
        let elapsed = 0;
        const frames = action.frames.map(([cell, ticks]) => {
          const frame = [elapsed === action.hitTick ? hitCell : cell, ticks];
          elapsed += ticks;
          return frame;
        });
        bank[seq] = { ...action, frames, hitCell };
      }
    }
    // 이동과 외침에 같은 한 컷이 쓰이던 종은 준비와 복귀를 포함해 37틱을 유지한다.
    const shout = { x013: 7, x014: 7, x043: 8, x074: 9, x105: 9 }[meta.id.slice(0, 4)];
    if (shout) {
      bank[33] = clip([[0, 7], [shout, 23], [0, 7]]);
      bank[35] = clip([[0, 6], [shout, 24], [0, 7]]);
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
    const image = portrait.image ?? ('hd/' + meta.id + '.png?v=hd1');
    const size = portrait.image ? '' : `background-size:${meta.width * meta.frames}px ${meta.height}px;`;
    return `${box};box-sizing:border-box;background-origin:content-box;background-clip:content-box;background-image:url(assets/${image});${size}background-position:-${x}px -${y}px`;
  };
})();
