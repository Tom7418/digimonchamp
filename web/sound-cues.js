'use strict';

// 원작 사운드 대응표 (docs/sound-handoff, 이름은 sound_data.sdat의 SYMB 이름).
// 음원 파일은 저장소에 없다. web/assets/audio/manifest.js에 이름 → 파일을 적으면 그 소리를 쓰고,
// 없으면 game-audio.js의 웹판 합성음(효과음)·사냥 합성 환경음을 그대로 쓴다.
window.ORIGINAL_SOUND_CUES = {
  sdatSha256: '2aa95452bd2a917a19fcf5fbf673e942eda59d5dcef162b82a53e46ed0670ddd',
  // 사냥터 배경곡: ARM9 0x020CA010 88바이트 행의 첫 값(지도 인덱스 = 사냥터×2 + 밤), overlay9_0 0x0211A170에서 재생.
  // 낮·밤 지도의 곡이 같아 밤이 되어도 곡을 이어서 튼다.
  huntBgm: {
    '다이나 초원': 'SEQ_N_06', '대초원': 'SEQ_N_06', '모쥬라의 숲': 'SEQ_U_13', '부츠 정글': 'SEQ_N_07',
    '미끌미끌 늪': 'SEQ_N_07', '암반 계곡': 'SEQ_U_10', '파도치는 해변': 'SEQ_U_08', '크롬 광산': 'SEQ_N_08',
    '기계 공장': 'SEQ_N_08', '하수도': 'SEQ_N_08', '눈의 왕국': 'SEQ_U_12', '바위산': 'SEQ_U_10',
    '용암지대': 'SEQ_U_10', '이글이글 사막': 'SEQ_U_11', '오아시스': 'SEQ_U_13', '잉카 유적': 'SEQ_U_12',
  },
  // 배틀 맵 번호(0~10)별 배경곡: overlay9_19 0x021134B8~0x0211359C (배틀 객체 +0x1F0 = 맵 번호)
  battleBgm: ['SEQ_N_09', 'SEQ_U_15', 'SEQ_N_11', 'SEQ_U_15', 'SEQ_U_16', 'SEQ_N_11', 'SEQ_N_04', 'SEQ_U_16', 'SEQ_N_10', 'SEQ_N_10', 'SEQ_N_12'],
  // 장면별 기본 배경곡: ARM9 0x0207A2EC가 장면 번호([0x020C7F20])로 0x020BD710 표(4바이트: 시퀀스, 스트림)를 읽어 장면이 바뀔 때 튼다.
  // 장면 → 오버레이는 0x020BCAD0 표. 육성(장면3 = overlay18)·케이지 편집(장면6 = overlay15) SEQ_U_06, 상점(장면4 = overlay17) SEQ_U_21,
  // 도감(장면5 = overlay16) SEQ_U_02, 사냥터 선택(장면9 = overlay12) SEQ_N_03, 배틀 접수(장면11 = overlay10) SEQ_N_05.
  // 오버레이 정체는 각 오버레이가 여는 리소스 이름으로 확인: overlay21 movie/main.vx(오프닝 영상, 코드가 SEQ_N_00, 0x0210ECF4),
  // overlay13 title_menu(타이틀 메뉴, 장면8) SEQ_N_01, overlay2 winner_top_bg(챔피언십 우승, 장면21) SEQ_N_16,
  // overlay11 ending_bg(엔딩, 장면10) SEQ_N_13, overlay4 tamer_info·overlay5 help(장면19·17)는 육성과 같은 SEQ_U_06.
  sceneBgm: { farm: 'SEQ_U_06', cageEdit: 'SEQ_U_06', shop: 'SEQ_U_21', dex: 'SEQ_U_02', huntSelect: 'SEQ_N_03', battleEntry: 'SEQ_N_05', title: 'SEQ_N_01', opening: 'SEQ_N_00', champion: 'SEQ_N_16', ending: 'SEQ_N_13' },
  // 결과 화면 배경곡: overlay9_8 0x02110668~0x021106F4. 이번 경기들을 모두 이겼으면 15, 하나라도 졌으면 14 (+0xCAC 승패 배열)
  resultBgm: { won: 'SEQ_N_15', lost: 'SEQ_N_14' },
  // 효과음: 웹판 이름 → 원작 이름
  effects: {
    // 섭취 overlay9_18 0x0211BC04: 세대(종 표 +0xC) 3 이하 027_4, 4 이상 027_2, 프로틴 027_3
    feed: 'TRAINING_SE_027_4', feedLarge: 'TRAINING_SE_027_2', protein: 'TRAINING_SE_027_3',
    // 사냥 샷 overlay9_0 0x02125F2C·0x02125F54(일반·연사), 0x02125E2C(산탄)
    shot: 'HUNT_SE_039_7', spread: 'HUNT_SE_039_9',
    // 진화 연출 시작 overlay9_18 0x0211E8AC·0x0211F6A0 (진화 대상 +0x1E8이 있을 때)
    evolution: 'STRM_TRAINING_029_1',
    // 결과 화면 overlay9_8: 타이틀을 새로 얻으면(+0x810 문구 0x67E) 0x021111F0, 랭크가 오르면(+0x804) 0x021118A4
    medal: 'STRM_JINGLE_ME_S_011', rankUp: 'STRM_JINGLE_ME_S_010',
    // 사냥터 선택 지구본 overlay12: 표식을 누르면 0x0211296C(0x500 − (−1) = MENU 1번), 출발 연출 진입 0x02111FF0 스트림 0x1D
    globeGate: 'MENU_SE_010_2B', globeGo: 'STRM_JINGLE_ME_S_001_3',
    // 병·부상이 날 때 overlay9_18 0x021187B4(스트레스 100 → 병), 0x0211D68C(훈련 뒤 부상)
    sick: 'DIGI_SE_032_4',
    // 부화 overlay9_18 0x0211FE7C (알의 나이가 수명 60분을 넘거나 세 번 두드리면), 치료 연출 0x0211F564(성공)·0x0211F580(실패)
    // 공통 목록 메뉴(ARM9 0x020608D8): 항목을 고르면 UI_SE_005_1, 고른 항목 없이 닫거나 메시지 0x54(돌아가기)면 UI_SE_015_2,
    // 강조 칸이 바뀌면 UI_SE_005_2(음량 0x40, 0x02060604)
    menu: 'UI_SE_005_1', cancel: 'UI_SE_015_2', cursor: 'UI_SE_005_2',
    // 상점에서 값을 치르면 (overlay9_17 0x02111A1C~0x02111A60, 돈 +0x4C8에서 값 +0x1144를 뺀 뒤)
    buy: 'MENU_SE_078',
    // 배틀 결과 상금: 세는 동안 0x902(loops.prize), 다 세면 0x508 / 사냥 시간이 다 되어 셔터가 닫힐 때 0x401 (원작을 실행해 확인 2027-01-02)
    prizeEnd: 'MENU_SE_106M', huntShutter: 'HUNT_SE_014_1',
    // 하루 결과 창(overlay1 today_window, 장면15): 장면 표의 스트림 34. 육성 곡은 장면을 나갈 때 멈춘다(+0x8000)
    dayEnd: 'STRM_JINGLE_ME_S_003_MIX',
    hatch: 'TRAINING_SE_072_1', care: 'DIGI_SE_102', careFail: 'TRAINING_SE_006_3',
    // 청소: 빗자루 객체 overlay9_18 0x0210EA78(쓰는 동작 0x1B 시작)에서 028_2, 20프레임 뒤 대상 똥·먹이에 0x82(빗자루) → 그 대상이 0x8D(치움) 방송(0x0210F728)
    clean: 'TRAINING_SE_028_2',
    // 고산·미니 고산 상태13 진입 (overlay9_18 0x0211EC80)
    hop: 'TRAINING_SE_036_2',
    // 로프: 선 긋기 객체 overlay9_0 상태3(0x02117E40)이 감싼 디지몬마다 메시지 0x23을 보내며 023_3 (0x02117F6C)
    rope: 'HUNT_SE_023_3',
    // 올가미 닫힘: 펜을 뗐을 때 고리가 닫혔으면(0x021178FC) 상태3으로, 그 진입 0x02118000에서 020_3 (안에 디지몬이 없어도)
    ropeClose: 'HUNT_SE_020_3',
    // 폭발: 마인(0x02128114)·폭탄(0x02124B34)이 터지며 메시지 0x35와 함께 061_1. 폭탄 표 0x020C9228 +7 종류 3(플래시 폭탄)만 039_8(0x02124B1C)
    // 거리 음량·좌우는 web/hunt-sound.js (원본 0x021214D8)
    explosion: 'HUNT_SE_061_1', flash: 'HUNT_SE_039_8',
    // 포획: 야생 상태12 진입(0x0211553C)이 장면 관리자에 0x20 → 관리자 상태3 진입(0x0211AEA4)에서 스트림 30
    capture: 'STRM_JINGLE_ME_S_002_3',
    // 기절: 야생 상태10 진입(0x02114CB8, 동작 0xF·밀려남). 로프에 묶인 채 HP가 0이 되면(0x02114424) 이 상태로 간다
    faint: 'HUNT_SE_002',
    // 육성 디지몬 상태(overlay9_18 상태표 0x0212BC90, 칸마다 [판정, 진입, 나감, 갱신]):
    // 쓰다듬기 시작 — 손 도구가 0x7F를 보내면 상태8, 갱신 첫 프레임에 015_1 한 번(0x0211CC34, +0x420)
    pet: 'TRAINING_SE_015_1',
    // 집기 — 손 도구가 0x80을 보내면 상태6(자세 11, 20px 들어 올림), 진입 끝에 026_1 (0x0211C0B0)
    pickUp: 'TRAINING_SE_026_1',
    // 놓기·던지기 — 상태7에서 땅에 닿을 때마다(튕김 포함). 놓을 때 세로 속도 ≥0이면 092_2, 위로 던지면 092_3 (0x0211CAE4, 0x0211C38C). 물리는 web/cage-editor.js
    land: 'TRAINING_SE_092_2', landUp: 'TRAINING_SE_092_3',
    // 똥 — 상태14가 30프레임 뒤 케이지에 똥을 만들면 037_2 (0x0211ED30 → 0x02111944)
    poop: 'TRAINING_SE_037_2',
    // 먹이 놓기 — 먹이 물체 초기화(vtable 0x0212B5F8, 0x0210EDD4) 끝에서 발밑 지형으로 먼지·물보라·눈 효과(+0x1E8 7/0x22/0x23)를 고르고 026_2
    foodDrop: 'UI_SE_026_2',
    // 배고픔 알림 — 배(+0x08)가 2칸 이하로 내려가면 한 번(+0x418), 다시 차면 초기화 (overlay9_18 0x021188C0~0x02118928). 디지에그 제외
    hungry: 'TRAINING_SE_026_4',
    // 케이지 편집(overlay15): 목록에서 시설을 집으면 UI_SE_026_2(0x02110668), 놓인 시설을 집으면 MENU_SE_018_2(0x02110650),
    // 제자리에 놓이면(원래 자리로 돌아가도) MENU_SE_018_1(0x02110908·0x02110954)
    cagePick: 'UI_SE_026_2', cageLift: 'MENU_SE_018_2', cageSet: 'MENU_SE_018_1',
    // 사냥 준비 장비 칸(overlay12): 목록 아이템 집기 UI_SE_026_2(0x02115AC4), 칸에서 빼기 MENU_SE_018_2(0x02115CA0), 칸에 넣기 MENU_SE_018_1(0x02116040·0x02116D90)
    equipLift: 'MENU_SE_018_2', equipSet: 'MENU_SE_018_1',
    // 타이틀 메뉴(overlay13)는 공통 터치 버튼(ARM9 0x0208D4B0·0x0208DA78)을 쓴다: 누르면 UI_SE_005_1
    start: 'UI_SE_005_1',
    // ---- 아래는 원작을 실행해 소리 함수(0x0203DEC4·0x0203E044) 호출을 기록하며 확인 (2027-01-02, docs/design.md '원작 소리 점검') ----
    // 안내·확인 창이 열릴 때(0x02086928)와 편지가 도착해 봉투가 나타날 때(0x0208BE78), 화면 아래 '돌아간다' 단추(0x020871D4, 장면마다 0x104를 넘김)·편지 닫기(0x0208C790)
    popup: 'UI_SE_006_1', back: 'UI_SE_006_2',
    // 이름 입력 글자판: 글자 칸(0x0205B9E8), Shift·Enter 같은 칸(0x0205BAF8)
    keyType: 'UI_SE_017_2', keySpecial: 'UI_SE_017_1',
    // 배틀: 필살기를 쓰기 시작해 화면이 어두워질 때(overlay9_19 0x02112FD4·0x02113080), HP가 0이 되어 쓰러질 때(0x02118784)
    skillReady: 'BATTLE_SE_034_2', ko: 'BATTLE_SE_066_5',
    // 로프: 묶은 디지몬을 누르기 시작할 때(overlay9_0 0x02119108), 로프가 끊어질 때(메시지 0x14를 보낸 뒤 0x02119648)
    ropePull: 'HUNT_SE_019_3', snap: 'HUNT_SE_020_4',
    // 첫 우승 메달이 빛 구슬이 되어 칸으로 날아갈 때(overlay9_8 0x0211287C). 메달이 내려오는 동안은 loops.medal
    medalFly: 'MENU_SE_103_1',
    // 상점 개수 −/＋를 짧게 누를 때(overlay9_17 0x02111918·0x0211195C). 길게 누르면 loops.quantity
    quantity: 'MENU_SE_105_3M',
  },
  // 음량 0~127 → 0.1dB 단위 감쇠. 원본 ARM9 0x0209D6A4(사운드 라이브러리 데시벨 표). 위치 효과음 음량에 쓴다
  decibel: [-32768,-722,-721,-651,-601,-562,-530,-503,-480,-460,-442,-425,-410,-396,-383,-371,-360,-349,-339,-330,-321,-313,-305,-297,-289,-282,-276,-269,-263,-257,-251,-245,-239,-234,-229,-224,-219,-214,-210,-205,-201,-196,-192,-188,-184,-180,-176,-173,-169,-165,-162,-158,-155,-152,-149,-145,-142,-139,-136,-133,-130,-127,-125,-122,-119,-116,-114,-111,-109,-106,-103,-101,-99,-96,-94,-91,-89,-87,-85,-82,-80,-78,-76,-74,-72,-70,-68,-66,-64,-62,-60,-58,-56,-54,-52,-50,-49,-47,-45,-43,-42,-40,-38,-36,-35,-33,-31,-30,-28,-27,-25,-23,-22,-20,-19,-17,-16,-14,-13,-11,-10,-8,-7,-6,-4,-3,-1,0],
  // 반복음: 사냥에서 선을 긋는 동안 overlay9_0 0x02117D78
  // globe: 사냥터 선택 지구본이 튕겨 돌아가는 동안(원본 overlay12 0x02110188: 손을 뗄 때 마지막 이동이 1px를 넘으면 MENU_LOOP_SE_012_2,
  // 음높이는 회전 속도로 0x0211038C, 다시 누르면 0x02110110에서 멈춤)
  loops: { draw: 'HUNT_LOOP_DRAW_LOOP', globe: 'MENU_LOOP_SE_012_2', prize: 'MENU_LOOP_SE_105_1M',
    // medal: 메달이 내려오는 동안(overlay9_8 0x02112370, 다 내려오면 0x021124C4에서 멈춤), quantity: 상점 개수를 40프레임 넘게 누르고 있는 동안(overlay9_17 0x02111780·0x0211183C)
    medal: 'MENU_LOOP_SE_104M', quantity: 'MENU_LOOP_SE_105_2M' },
};
