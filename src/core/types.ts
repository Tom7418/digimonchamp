export type Stage = 1 | 2 | 3 | 4 | 5 | 6;

export const FAMILIES = ['용', '짐승', '물', '새', '벌레풀', '기계', '성', '암흑'] as const;
export const ATTRS = ['백신', '데이터', '바이러스'] as const;
export type Family = (typeof FAMILIES)[number];
export type Attr = (typeof ATTRS)[number];
/** 디지몬 종의 속성. 원작에는 훈련 수치가 있는 세 속성 말고도 프리와 없음(유년기)이 있다 */
export type SpeciesAttr = Attr | '프리' | '없음';
export type ApKey = Family | Attr;

export const STAT_KEYS = ['hp', 'tp', 'atk', 'def', 'int', 'spd'] as const;
export type StatKey = (typeof STAT_KEYS)[number];
export type Stats = Record<StatKey, number>;
export const STAT_LABEL: Record<StatKey, string> = { hp: 'HP', tp: 'TP', atk: '공격', def: '방어', int: '지능', spd: '민첩' };

export interface Cond {
  ap?: Partial<Record<ApKey, number>>;
  battles?: number;
  winRate?: number;
  penalties?: number;
  eggs?: number;
  /** 이번 세대 내성 훈련치 (웹판, 진화표 `열내성20` 같은 조건. Digimon.resistTrained와 비교) */
  resist?: Partial<Record<'열' | '추위' | '천둥' | '빛' | '어둠', number>>;
  /** 수명이 다할 때까지 다른 조건을 채우지 않으면 진화 */
  time?: boolean;
}

export interface Evo {
  to: string;
  cond: Cond;
}

export interface Species {
  id: string;
  name: string;
  stage: Stage;
  family: Family;
  attr: SpeciesAttr;
  /** 배 크기(포만감 칸 수, 원본 종 표 +32 — overlay18 0x211A3C8). 사육 용량이 아님 */
  size: number;
  /** 사육 용량·체중 G (원본 종 표 +33 = +34 — 진화·받기·포획 용량 검사, 타이틀 체중 조건). 조그레스 종은 data.ts jogressCap(웹판) */
  cap: number;
  evos: Evo[];
}

export const PERSONALITIES = ['솔직', '쿨', '열혈', '대담', '겁쟁이', '게으름', '성급한', '제멋대로'] as const;
export type Personality = (typeof PERSONALITIES)[number];

export interface Digimon {
  uid: number;
  speciesId: string;
  /** 테이머가 붙인 이름 (없으면 종 이름). 진화해도 그대로 (웹판 0.51.0, 원작도 이름 입력 칸이 있음) */
  nick?: string;
  isEgg: boolean;
  /** 디지에그화 후 다시 태어날 유년기I */
  originBaby: string;
  personality: Personality;
  stats: Stats;
  /** 1: 원본 능력치 곡선 단위. 누락된 기존 저장은 upgradeSave에서 한 번 이전한다. */
  statVersion?: 1;
  /** 이전 당시 능력치 원본. 새 단위에 맞춰 범위를 조정해도 되돌려 확인할 수 있게 보존한다. */
  legacyStats?: Stats;
  /** 개체 잠재력 (웹판, 형규 지정 2026-12-18): 능력치마다 0~1. 그 종 최대값에 최대 10%(POTENTIAL_MAX × 값)를 더해 그 개체만의 최대값으로 쓴다.
   *  태어날 때(잡을 때·부화할 때) 처음 능력치가 범위에서 얼마나 높게 나왔는지로 정하고 진화·디지에그화해도 그대로 간다 */
  potential?: Partial<Record<StatKey, number>>;
  ap: Record<ApKey, number>;
  /** 훈련 결과로 얻은 내성. 옛 저장은 없으면0, 전투 피해에 반영하는 규칙은 후속. */
  resistance?: Partial<Record<'열' | '추위' | '천둥' | '빛' | '어둠', number>>;
  /** 이번 세대 내성 훈련치 (웹판, 내성 진화 조건용 — roadmap 67). 종 상한에 막혀도 오른 훈련은 그대로 세고(2027-01-01),
   *  시설이 깎으면 실제로 깎인 만큼 줄어든다. 진화·조그레스·디지에그화하면 없앤다(0). 없는 옛 저장은 0 */
  resistTrained?: Partial<Record<'열' | '추위' | '천둥' | '빛' | '어둠', number>>;
  /** 알 내부 능력치. 없는 옛 알은 부화할 때 최소 이월만 적용한다. */
  eggTraining?: { kind: number; stats: Stats; resistance: NonNullable<Digimon['resistance']> };
  /** 배틀 작전 (원작 help #159: 일반·지원·특수). 출전 화면에서 디지몬마다 정한다. 없으면 일반 */
  tactic?: AttackMode;
  /** 1 = 빛·어둠 내성 이름을 바로잡은 뒤의 기록 (없으면 예전 기록이라 둘을 맞바꾼다) */
  resistVersion?: number;
  /** 현재 단계에서 지난 게임 분 */
  stageAge: number;
  hunger: number;
  poop: number;
  sick: boolean;
  injured: boolean;
  /** 빈사 (help #124·#137·#140~142). 원인(병·부상·굶주림)을 고치면 풀리고, 방치하면 로스트. 옛 저장은 없음=false */
  /** 현재 HP (원본 구조체 +0x50). 최대는 stats.hp. 옛 저장은 없음 = 가득 */
  hpNow?: number;
  /** 자연 회복 분 세기 (원본 +0x460) */
  hpRegenMinutes?: number;
  /** 부상 위험도 0~100 (원본 +0x40). 30을 넘으면 훈련 뒤 그 %로 부상 */
  injuryRisk?: number;
  dying?: boolean;
  /**
   * 기억 (원본 디지몬 구조체 +0x140~+0x154 / +0x158~+0x16C, 세대별 두 칸). 키는 세대 1~6.
   * first: 가장 최근 생에서 그 세대였던 종, second: 그 이전. 옛 저장은 없음 = 기억 없음.
   */
  memory?: { first: Partial<Record<number, string>>; second: Partial<Record<number, string>> };
  dyingMinutes?: number;
  /** 발병 횟수 (페널티) */
  penalties: number;
  battles: number;
  /** 지금 모습으로 진화할 때의 배틀 수 (웹판). 물려받은 전적만으로 바로 또 진화하지 않게 한다. 없으면 제한 없음(새로 얻은 디지몬·옛 저장) */
  evolvedAtBattles?: number;
  wins: number;
  /** 디지에그화 횟수 */
  eggs: number;
  cage: string;
  /** 실제 설치 시설 ID. null은 미배치, 옛 저장은 화면 동기화 전까지 cage 이름 사용. */
  cageInstance?: string | null;
  /** 제멋대로 동거 스트레스 가산 기록. 자연 회복과 별개로 하루10까지만 누적. */
  socialStress?: { day: number; added: number };
  rottenEaten: number;
  starvingMinutes: number;
  dirtyMinutes: number;
  sickMinutes: number;
  poopTimer: number;
  /** 종별 낮잠 주기. 옛 저장은 첫 틱에 초기화, 진화·부화 때 새 종의 주기를 시작한다. */
  restCycle?: { species: string; awakeLeft: number; sleepLeft: number; /** 이번 낮잠의 처음 길이(일찍 깼는지 볼 때) */ sleepTotal?: number };
  /** 먹은 알약(프로틴) 수. 다음 배틀 분노, 많으면 부상 위험. 배틀 뒤 0, 날이 바뀌어도 남고 사육장을 다녀오면 최대 2 (원본, care.ts leaveFarmProtein) */
  protein?: number;
  /** 사육장을 떠날 때 정해진 다음 배틀의 분노 초(0·10·20·30). 원본 +0x44를 육성 종료(arm9 0x205EB74)가 바꿔 둔 값 */
  proteinRage?: number;
  /** 궁극체 이력: 키우는 동안 거친 서로 다른 궁극체 (웹판, mega-log.ts). 디지에그가 되어도 남는다 */
  megas?: string[];
  /** 궁극체 이력으로 받은 이 디지몬 전용 개체값 올리기를 쓴 횟수 */
  megaPicks?: number;
  /** 먹은 고기 중 아직 배 한 칸이 안 된 양(원본 개체 +0x194, 0~3). 4가 되면 배 +1·HP +1% */
  mealCarry?: number;
  /** 마지막 식사 뒤 배가 줄기 시작할 때까지 센 분(원본 개체 +0x174, 0~240) */
  hungerGrace?: number;
  /** 배 한 칸이 줄 때까지 센 분(원본 개체 +0x170, 0~119) */
  hungerStep?: number;
  /** 스트레스 0~100. 화면에는 수치 없이 80 이상일 때 말풍선으로만 보인다 */
  stress?: number;
  /** 이번 배고픔(20 미만) 동안 이미 더한 스트레스 */
  hungerStress?: number;
  /** 스트레스 100으로 이미 병이 났는가 (100 아래로 내려가면 풀림) */
  stressSick?: boolean;
  /** 이번 배치에서 훈련한 게임 분 */
  trainMinutes?: number;
  /** 이번 배치의 훈련을 마쳤는가. 훈련 케이지 밖에 두면 풀린다 */
  trainDone?: boolean;
  /**
   * 유대 0~100 (원본 디지몬 칸 +0x20, 화면에 나오지 않는 값. 이름은 웹판이 붙임). 웹판은 70 이상 + 세대별 배틀 수(care.ts canExtendByBond)면 수명이 다할 때 한 번 늘어난다(원작 50).
   * 진화·디지에그화에도 그대로 이어진다(ARM9 0x2062668). 옛 저장은 없음 = 0
   */
  bond?: number;
  /** 이번 세대에 수명이 한 번 늘었는가 (원본 +0x4C). 진화·디지에그화하면 풀린다. 옛 저장은 없음 = false */
  lifeExtended?: boolean;
  /** 동거 시간 (원본 +0x1AC): 같은 케이지에 다른 디지몬이 있으면 매분 +1, 혼자면 -1. 720을 넘으면 유대 정산 */
  mateMinutes?: number;
  /** 전염 시간 (원본 +0x1B0): 같은 케이지에 병든 디지몬이 있으면 매분 +1, 없으면 -1. 240을 넘으면 전염 판정 */
  contagionMinutes?: number;
  /** 예전 쓰다듬기(1시간에 한 번)의 마지막 시각. 지금은 쓰지 않는다 */
  pettedAt?: number;
  /** 더러움 시간 (원본 +0x1A0): 케이지에 똥·상한 먹이가 있으면 매분 +1. 60을 넘으면 그 수만큼 스트레스. 옛 저장은 없음 = 0 */
  dirtMinutes?: number;
  /** 정원 초과 시간 (원본 +0x1A4): 180을 넘으면 초과 수만큼 스트레스. 옛 저장은 없음 = 0 */
  crowdMinutes?: number;
  /** 알을 두드린 횟수 (원본 +0x1E4). EGG_TAPS에 닿으면 부화. 옛 저장은 없음 = 0 */
  eggTaps?: number;
  /** 겁쟁이가 혼자 있던 시간 (원본 +0x1A8): 180을 넘으면 스트레스 +1. 옛 저장은 없음 = 0 */
  lonelyMinutes?: number;
  /** 완전체·궁극체가 정원 2 이하 케이지에 있던 시간 (원본 +0x1B4): 180을 넘으면 스트레스 +1. 옛 저장은 없음 = 0 */
  crampedMinutes?: number;
  /** 예전 디지에그화 보너스 칸 (2026-12-03까지). 지금은 디지에그화 횟수 × 1%로 계산하고, 불러올 때 지운다 */
  ceilingBonus?: Partial<Record<StatKey, number>>;
  /** 조그레스한 몸이면 짝 기록과 몸 자신의 원래 최대치 보너스 (웹판, src/core/jogress.ts). 수명 끝에 알 2개로 나뉜다 */
  jogress?: { partner: Digimon; bonus?: Partial<Record<StatKey, number>> };
  /** 알로 돌아갈 때 함께 나온 짝의 알 (tickFarm이 새 uid를 붙여 목록에 넣는다, 저장하지 않음) */
  pendingEgg?: Digimon;
  /** 쓰다듬은 분 (원본 +0x198). 5를 넘으면 유대 +1·스트레스 -1 후 0. 옛 저장은 없음 = 0 */
  petMinutes?: number;
}

export interface SaveData {
  version: 2;
  /** 게임 내 총 경과 분 */
  clock: number;
  /** 내 팀 이름 (원작: 배틀 로비에서 '팀 명·작전을 바꿀 수도 있습니다' txt_list 1819, 배틀 중계 '○○팀'에 쓰인다). 없으면 '우리' */
  teamName?: string;
  /** 테이머 이름 (최대 8글자, care.ts setTamerName). 없으면 아직 안 정한 것 — 화면이 한 번 묻는다 (형규 지정 2027-01-02) */
  tamerName?: string;
  /** 남은 테이머 이름 변경권. 이름을 처음 정할 때 1장 (웹판, 형규 지정 2027-01-02) */
  tamerRenames?: number;
  bits: number;
  meat: number;
  /** 큰 고기 재고(웹판 상점, 형규 지정 2026-12-02). 원작은 메일 선물로만 받는다. 없으면 0 — 옛 저장은 그대로 읽힌다.
   *  바닥에 놓으면 고기 2개분(원본 양 32)으로 바뀌어 고기 재고에서 예약된다(placeBigMeat). */
  bigMeat?: number;
  /** 알약 = 원작 '프로틴'(txt_list #271·#275): 바닥에 놓으면 먹고, 다음 배틀에서 공격이 오른다 */
  pills: number;
  /** 약(txt_list #272·#276): 병을 고친다. 주사기로 사용 */
  medicine: number;
  /** 상처약(txt_list #273·#277): 부상을 치료한다 */
  salve: number;
  rotten: number;
  /** 사냥터별로 잡은 횟수(종 이름 → 0~8). 많이 잡은 종은 그 사냥터에서 덜 나온다(hunt.ts recordHuntCatch, 원본 RAM 0x0210E4EC~ 4비트 칸).
   *  없으면 모두 0 — 옛 저장은 그대로 읽힌다 */
  huntCatches?: Record<string, Record<string, number>>;
  /** 사육장에서 놓아준 디지몬 기록(웹판, 형규 지정 2026-12-16): 최대 3마리, 넘으면 가장 오래된 기록이 지워진다.
   *  사냥을 시작할 때 저마다 4% 확률로 그 사냥터에 나오고, 나오면 기록에서 빠진다(hunt.ts startHuntSpawns) */
  huntReleasedList?: Digimon[];
  /** 예전 저장(~2026-12-16): 마지막에 놓아준 한 마리. 불러올 때 huntReleasedList로 옮긴다 */
  huntReleased?: Digimon | null;
  /** 특별 출현 3칸(원본 세이브 +0x28, 종·사냥터). 놓아준 디지몬을 그 사냥에서 다시 잡지 않으면 그 사냥터에 자리 잡는다 */
  huntSpecials?: ({ field: string; speciesId: string } | null)[];
  /** 다음에 쓸 특별 출현 칸(원본 세이브 +0x30, 0~2를 돌아가며) */
  huntSpecialNext?: number;
  /** 가진 로프 id (hunt.ts ROPES) */
  ropes: string[];
  /** 사냥에 들고 가는 로프 id */
  rope: string;
  /** 메모리카드 용량(G): 한 번 사냥에서 데려올 수 있는 양 */
  memoryCard: number;
  /** 옛 저장 형식(로프 단계 1~4). upgradeSave가 ropes로 바꾼다 */
  ropeLevel?: number;
  /** 사냥에서 길을 막는 와이어 개수 */
  wires: number;
  /** 사냥 장비(샷·고기) 수량. 키는 hunt.ts의 SHOTS·BAITS id */
  gear?: Record<string, number>;
  /** 아직 읽지 않은 원본 메일 이벤트 번호 (src/core/events.ts, 4통까지) */
  pendingMails?: number[];
  /** 다음에 보낼 아침 도움말 메일 번호 (원본 테이머 +0xAEC, 3~0x41). 없으면 3부터 */
  tipMail?: number;
  /** 처음 한 번만 오는 안내 메일(원본 0x52~0x56, 상태 +0xDC~+0xEC 플래그) 중 이미 보낸 번호. 없으면 [] */
  tutorialMails?: number[];
  /** 웹판 메일함: 읽은 원작 메일 번호·받은 때(게임 분, 옛 저장에서 채운 것은 null)·[5] 이름. 번호마다 한 통 (mailbox.ts) */
  mailLog?: MailLogEntry[];
  /** 메일의 [5] 자리에 넣을 디지몬 이름 (예약할 때 고름, 이벤트 번호 → 이름) */
  mailNames?: Record<number, string>;
  /** 받아들인 배틀 신청 (배틀 메뉴에 남는다) */
  challenge?: { id: number; team: number; prize: number; name: string; from: string };
  /** 프리 배틀에서 활약해 매입 제안 후보가 된 디지몬 uid (원본 상태 +0xCC). 다음 판정 때 50%로 제안 */
  offerCandidate?: number;
  /** 답하지 않은 NPC 매입 제안 */
  npcOffer?: { id: number; uid: number; price: number; from: string };
  /** 장비한 사냥 아이템 id (원본 5칸). 없으면 가진 것 앞에서 5종 */
  huntItems?: string[];
  /** 가진 사냥 플러그인 id (src/core/plugins.ts) */
  plugins?: string[];
  /** 장비한 플러그인 id (랭크별 칸 수까지) */
  pluginLoadout?: string[];
  cages: string[];
  /** 케이지 레벨(0~2, 시설 종류별). 원본 세이브 +0x70 칸. 옛 저장은 없음 = 모두 0 */
  cageLevels?: Record<string, number>;
  digimon: Digimon[];
  titles: string[];
  /** 타이틀을 처음 딴 해(타이틀 id → 년차). 딴 뒤 해가 지나면 그만큼 홀더가 강해진다(foe-growth.ts, 형규 지정 2027-01-01).
   *  옛 저장은 불러올 때 지금 해로 채운다 */
  titleYears?: Record<string, number>;
  /** 챔피언십 본선에서 우승한 해(같은 해는 한 번). 우승 횟수 목표·상대 상승에 쓸 기록 */
  championYears?: number[];
  /** 우승 보상 '개체값 한 단계 올리기'를 쓴 횟수 (champion-reward.ts, 2027-01-01). 옛 저장은 없음 = 0 */
  championPicks?: number;
  /** 등록한 디지몬(종 이름 → 등록한 때, 게임 분). registry.ts, 2027-01-01. 옛 저장은 없음 = 등록 안 함 */
  registry?: Record<string, number>;
  /** 옛 저장의 궁극체 이력을 기억에서 채웠다는 표시 (mega-log.ts upgradeMegaLog) */
  megaLog?: 1;
  /** 타이틀 반복 상금 기록 (웹판 임시, 형규 지정 2026-12-25): 그날(연·계절·날) 이미 딴 타이틀에서 받은 상금 횟수. 날이 바뀌면 새로 센다 */
  titlePrizeLog?: { day: string; counts: Record<string, number> };
  /** 타이틀 참가 체크(원본 테이머 +0xBC + 타이틀×8, 챔피언십 +0x4D0 예선·+0x4D4 본선 → 'prelim'·'final').
   *  체크했고 아직 못 딴 타이틀이 열리는 날 7~15시에 엔트리 안내 메일이 오고, 하루 결과 달력의 체크 수가 된다. 옛 저장은 없음 = 체크 없음 */
  titleChecks?: string[];
  /** 챔피언십 예선에서 마지막으로 우승한 해. null이 아니면 본선 참가권(원본 +0x4CC 2)이 있다 */
  qualifiedYear: number | null;
  /** 예전 웹판 예선(5일 중 3승) 기록. 지금은 쓰지 않는다 */
  prelim?: { year: number; days: number[]; wins: number } | null;
  /** 챔피언십 연속전(예선 ×3·본선 ×5)에서 이긴 라운드 수. champYear 해의 것만 유효 */
  finalRound?: number;
  /** finalRound를 기록한 해. 없으면 finalRound를 0으로 본다 */
  champYear?: number;
  champion: boolean;
  /** 사장 배틀 신청(0xAD)을 받았는가. 원본 +0x11C. 없으면 false (이전 불필요) */
  bossIntro?: boolean;
  /** 사장 팀(151)을 이겼는가(기록용). 원본 +0x120 — 원작 코드에는 켜는 곳이 없어 재도전 메일이 계속 온다. 웹판도 메일을 멈추지 않는다(형규 지정 2026-12-25) */
  bossBeaten?: boolean;
  nextUid: number;
  seen: string[];
  /** 한 번이라도 만난 종(배틀 상대·사냥에서 화면에 들어온 야생). 웹판 기능(형규 지정 2026-12-02) — 원작 도감은 등록 1비트뿐.
   *  도감에서 등록 전이면 어둡게(밝기 65%)·이름 표시. 없으면 빈 목록 — 옛 저장은 그대로 읽힌다 */
  met?: string[];
  /** 직접 진화해 본 길 '종>진화체' (형규 지정 2027-01-02). '진화 조건 가림'에서 그 길의 조건을 계속 보여 준다 */
  evoRoutes?: string[];
  /** 진화 루트를 모두 채워 도감 문장을 받은 종 (route-log.ts) */
  routeMedals?: string[];
  lastSavedAt: number;
}

export type AttackMode = '일반' | '지원' | '특수';

/** 메일함 한 통 (웹판, src/core/mailbox.ts) */
export interface MailLogEntry { id: number; at: number | null; name?: string }
