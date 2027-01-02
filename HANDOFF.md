# HANDOFF.md (에이전트 간 작업 인계 기록)

## 최신 작업 요약
- **날짜:** 2026-12-06
- **담당:** 형규 / Gemini / Claude / Codex
- **상태:** 공통 인계 문서(HANDOFF.md) 초기 생성 완료

## 2026-12-06 Claude
- 새 디지몬 제작 가이드 `docs/new-digimon-guide.md` 추가 — 그림은 PixelLab(형규 지정), 참고 자료 4종, HD 도트 기준, 프레임 늘리기 규칙(원작 동작 시간 유지), 종 자료 규칙. 새 디지몬 작업 전 필독.
- 형규 결정(2026-12-06): PixelLab 애니메이션 기능은 쓰지 않음(자세별 정지 그림만, 동작 표는 직접). 이름은 나무위키 표기.

## 2026-12-06 Claude (2)
- 버그 수정: 케이지 위쪽에서 디지몬 몸이 케이지 밖으로 튀어나오던 문제. 원인은 발 좌표만 검사(safeInCage)한 것. 머리 쪽도 케이지 안인 자리에만 서게 함(web/cage-editor.js standable, game.js bodyHeight). main 배포.

## 2026-12-06 Claude (3)
- 원작 걷기 규칙: 디지몬이 바닥 깊이 2 이상 칸으로만 걷게(벽·장애물 위로 안 다님). web/cage-editor.js canWalk·walkable. main 배포.

## 2026-12-06 Claude (5)
- 사냥 출현을 원본 표(arm9 0x020CBA20)로 교체: src/data/hunt-spawns.txt(도구 tools/extract_hunt_spawns.py, 원본 root 폴더 필요), hunt.ts huntSpawnTable·huntWildCount·가중치 pickWild. 화면은 hunt.wildCount 마릿수로 놓고 다시 채움.
- 고기·로프·메모리카드·와이어·링 design.md 행은 이미 원본 값이었으므로 문서만 정정.
- 사냥 출현: 잡은 횟수 보정(사냥을 마칠 때 +1), 고른 칸 다시 안 고르기·푸치몬 10%·무리, 놓아준 디지몬 → 다음 사냥 출현 → 못 잡으면 특별 출현 칸(3칸 돌아가며). hunt.ts startHuntSpawns·finishHunt, care.ts release·captureReleased, 저장 huntCatches·huntReleased·huntSpecials·huntSpecialNext. 놓아주기가 원본 목록에 넣는 코드는 못 찾음(형규 확인 동작으로 넣음).

## 2026-12-06 Claude (4)
- 걷기를 원작 방식(방향 하나로 3초 걷기, 막히면 깊은 쪽으로 돌기)으로 바꿈. 원작 '시작 칸 깊이 이상' 조건은 형규 결정으로 뺌. main 배포.

## 2026-12-06 Codex (검토 브랜치 → main 배포, 형규 승인)
- 운동장 왼쪽 골대는 형규가 지정한 ‘수정 전’ 그림과 픽셀이 일치한 `b32da78` 버전으로 복원했다.
- 운동장 좌우 골대의 입구 방향과 다이나 초원 나무 열 곳의 낮·밤 수관 보정본은 [전후 비교](docs/grassland-trees-goals.png)에서 확인할 수 있다.
- 케이지 모서리 후속 보정 26종과 운동장 왼쪽 골대를 main에 배포했다(형규 승인 2026-12-06). [골대·화산·해변·얼음 전후 비교](docs/cage-corner-goal-review.png)
- 케이지 37종 검토에서 찾은 내성 시설 5종의 난간과 미니 운동장·경기장 레인을 보정했다. [사육장 보정 전후](docs/cage-pixellab-corrections.webp)를 확인할 수 있다.
- 포로몬과 추추몬의 식사 얼굴 수정본을 main에 배포했다(형규 승인 2026-12-06). 포로몬 20·22번의 눈 아래 잔점과 추추몬 18·20번의 얼굴 테두리 흰 점을 정리했다. [수정 전후와 1배 보기](docs/feeding-face-detail.png)

## 2026-12-06 Claude (6)
- 형규 승인으로 검토 브랜치(c8ddecb까지: 케이지 원화 보정·운동장 골대·다이나 초원 나무·추가 디지몬 식사 얼굴)를 main에 합쳐 배포. 검토 브랜치도 main과 같게 맞춤.
- 동물원·목장 자동 돌봄을 원본 규칙으로 바꿈(형규가 원작 동작을 알려 준 뒤 overlay18 0x0211165C를 찾음). 엔진: care.ts wantsFood·AUTO_CARE·autoCareFoodLimit·autoCareFallback, tickFarm 8번째 인자 {screen, reservedMeat}. 화면: game.js autoCareStep(0.68초마다 고기 놓기·빗자루), cage-editor.js randomFloorPoint. 근거는 docs/design.md '동물원·목장' 행.

## 2026-12-08 Claude
- 하루 마감 23:00(형규 지정), 스트레스 자연 감소·배고픔 스트레스 없앰(원작대로). 하루 시작 7시·고기 그림 단계는 원본 값 확인.
- 검토 브랜치 f26b0b0(Codex 식사 동작 다시 그리기·바깥 흐린 픽셀 정리)를 형규 승인으로 main 배포.
- 추가 디지몬 상태 칸(동작 26 빨강·검정 깜빡임, 칸 10~12)이 원작(불투명 빨강 8단계·(32,32,32) 검정)과 다름을 확인하고 tools/status_cells.py로 다시 만들었으나(2ba407d), 형규가 수정 전 버전으로 배포하라고 해 검토 브랜치에서 되돌림. 도구는 되돌린 커밋 안에 남아 있다.

## 다음 할 일
- 최신 커밋 기준 게임 기능 및 HD 도트 스프라이트 작업 이어가기

## 2026-12-09 Claude (진화 칸)
- 추가 디지몬 14종의 진화 칸을 원작처럼 불투명 흰색 실루엣으로 다시 만들었다(tools/evolve_cells.py). 새 디지몬도 시트를 만든 뒤 이 도구를 돌린다. 검사: tests/sprite-rules.test.cjs '진화 칸', 규칙: docs/sprite-spec.md 3장

## 2026-12-10 Claude (도도몬·도리몬 그림 초안)
- x015_dodomon·x016_dorimon 시트(1배·HD)를 검토 브랜치에 넣었다. 도리몬 칸 7(기술 준비)은 임시 그림이라 다시 그려야 한다. 종 자료는 아직 없다. 자세한 내용은 docs/roadmap.md 'GPT 담당: 그림 작업 메모'.
- 같은 날 종 자료도 넣었다: 도도몬(유년기Ⅰ)→도리몬(유년기Ⅱ)→크로아구몬·브이몬·가오몬·아르마몬. 잉카 유적 봄·여름 사냥에서 잡힌다. tests/core.test.ts '도도몬 계열'.

## 2026-12-10 Claude (직선 탄)
- 원작 기술 기록의 움직임 스크립트(arm9 스택 VM)를 풀었다. 연출 없는 직선 탄 25개는 엔진이 탄을 움직여 몸 상자에 닿을 때 맞힌다(core fireShot·moveShots, 이벤트 shot·hit(shot)·shotEnd). 화면은 skill-effects-player addShot·endShot. 값 재생성: `python tools/extract_battle_shots.py <원본 root>`. 확대 연출 기술은 아직 쏘는 순간 맞음(roadmap 60번 남은 것).

## 2026-12-13 Claude (메달 화면 새로 열림 목록)
- 테스터 의견으로 새로 열린 항목을 메달 연출 canvas 안에 그린다(playTitleMedalFx의 unlocks). 목록 칸만 휠·끌기 스크롤, 끌고 난 클릭은 건너뛰기로 받지 않는다. tests/day-result-view.test.cjs.

## 2026-12-14 Claude (내성 시설 훈련 버그)
- 훈련 케이지 판정을 care.ts `isTrainingCage`(능력치·종족 수치·배틀 수·내성 시설)로 모았다. 예전 `up||apUp||battleUp` 판정 때문에 내성 시설이 훈련하지 않았다. 새 훈련 시설을 넣을 때는 이 함수만 보면 된다.

## 2026-12-14 Claude (막는 값 12%·4%, 랭크 업 안내 글)
- 막는 값 섞기 `GUARD_MIX`(battle.ts): 속성 필살기 = 내성 + 방어×12%, 그 밖 = 방어 + 다섯 내성 합×4%. 반반 방식 대체. 시험 결과는 docs/design.md '막는 값 섞기'(방어 효과가 원본보다 약해짐 72%→61%, 15%면 70%).
- 원본 결과 화면(overlay9_8 0x2110BC4·0x21115EC)이 랭크 업 때 갈래별 글(txt_list #1667~#1715)을 띄우는 구조를 확인. 웹판 `rankUpLines`(care.ts)로 바뀐 갈래만 한 줄씩, 메달 연출 랭크 업 화면에서 '새로 열림'과 한 스크롤 칸에 보임(medal-fx-view.js listLines). 원본 글은 옮기지 않고 번호만 문서에 적음.
- (같은 날 추가) 형규 지정: 결과 메시지는 원작 문장을 쓴다(웹판 값만 넣음, 강조 칸은 \u001b = `C.MSG_HL`). `resultMessages`가 랭크 업·상점 추가·게이트 오픈을 원작 차례로 만들고, playTitleMedalFx(o.messages)가 한 메시지씩(120프레임/누르기) 띄운 뒤 스크롤 목록으로 남긴다. skip()은 한 단계씩, skipAll()은 끝으로. 케이지 레벨 표시는 Lv1~Lv3.

## 2026-12-14 Claude (조그레스 내성·상태이상 막기 최대)
- 조그레스 종(span 있는 종)은 resistBounds 최고가 곡선[번호+6]−1, 확장 칸 RESIST_CURVE_EXT(330·350·370). 원작 종은 그대로. 내성 칸 번호(상태이상·내성업)도 확장 곡선으로 센다.
- statusChance에 STATUS_MIN_CHANCE(103분의 5) 하한, 다운 제외. 공포·상태이상 판정은 strikeNumbers의 block(섞기 전 값)으로 본다 — GUARD_MIX가 판정에 끼어들던 것을 고침.
- (같은 날 추가) STATUS_MIN_CHANCE 10(막기 최대 약 90%). 지능 판단 ⑤: bestSkillFor가 쓰러뜨릴 수 있는 기술 중 TP가 가장 적은 것을 고른다.
- 보류 안건: 내성 진화 조건(이번 세대 훈련치 +20/+40, 갈래 후보 10개) — docs/roadmap.md 67번. 형규 지정으로 구현하지 않고 기록만.

## 2026-12-14 Claude (토우몬 적용, 검토 브랜치)
- 제미나이가 만든 토우몬 그림·종 자료를 최신 main 위에 옮김. 번호 x015 → x121(도도몬과 충돌), 진화 칸 12는 tools/evolve_cells.py로 흰 실루엣. 진화 루트·조건은 다시 정함(docs/jogress.md '토우몬'). 브랜치 `claude/shakkoumon-review` — main 배포는 형규 승인 뒤.
- (같은 날) 형규 승인으로 토우몬 main 배포.

## 2026-12-14 Claude (조그레스 짝 규칙 확정)
- 형규 결정: 조그레스 완전체가 일반 궁극체로 진화해도 짝은 따라가고 수명 끝에 알 2개(기존 규칙). 진화 때 짝을 알로 푸는 82ec002는 revert(16174ec). 직접 풀기·원래 모습으로 꺼내기는 악용 우려로 안 함.

## 2026-12-14 Claude (조그레스 등급·능력치 높이)
- 종 표 `tops`(능력치마다 끝 칸)를 새로 씀: data.ts `topIndex`·`statBounds`·`naturalStatWidth`, 조그레스 판정은 `isJogressCurve`(tops 또는 span). span 칸은 tops가 없는 종을 위해 남겨 둠. upgradeSave가 조그레스 종의 넘친 능력치를 새 최고치로 깎음. 표는 docs/jogress.md '등급과 능력치 높이'.

## 2026-12-14 Claude (조그레스 진화 연출)
- web/evolution.js: 이벤트에 jogress+partner가 있으면 JOGRESS_PHASES(intro 30·approach 45·spiral 80·fuse 30·whiteout 4·flash 8·reveal 60틱)로 drawJogress. drawSpecies에 flip 인자 추가(game.js). 테스트 tests/evolution-animation.test.cjs 7번.
- (같은 날) 형규 지정: 합체 단계를 spin(54틱, 나선 끝 속도로 이어 돌다 정면에서 멈추며 부풂) + gather(24틱, 빛 구슬 모임)로 나눔. 나선 각도 4π·p^K, K = 나선 틱/회전 틱이라 속도가 이어진다.
- (같은 날) 형규 지정: 회전 수 약 2.5배(나선 5바퀴·결과 3바퀴, SPIRAL_TURNS·RESULT_TURNS), 두 실루엣도 제자리 회전(spinDraw), 나선 끝에서 멈추지 않고 결과 종이 같은 크기·속도로 이어 돈다.

## 2026-12-14 Claude (진화 음악 시점)
- 형규 제보: 진화 음악이 밀려 들림. 원인: game.js onComplete에서 재생. evolution.js에 onStart(그림 다 불러온 순간 한 번)를 두고 거기서 재생, 건너뛰면 ChampSound.play가 돌려준 손잡이로 stop. tests/evolution-animation.test.cjs 8번.

## 2026-12-14 Claude (일반 진화 아래 글자)
- 일반 진화 연출 아래 글자를 'A → B'에서 진화 후 이름만으로 바꿈. 진화 중에는 없고 번쩍임(flash)부터 보인다(형규 지정). 조그레스 연출과 같은 방식.
- 원작 연출 화면은 이름을 쓰지 않고 메시지 창 'OO(은)는 △△으로 진화했다!'(txt_list #0)로 알린다 — 웹판은 메시지 기록 줄이 그 역할.
- 똥 간격은 원작 값 그대로임을 다시 확인: overlay9_18 0x0212B2B8에서 시간 단위×3·6·10·12·14·14를 표(0x0212B9D4)에 채움 = care.ts POOP_INTERVAL_BY_STAGE.

## 2026-12-14 Claude (메뉴 창 시간 멈춤)
- 메뉴 창(#modal: 상점·도감·사냥터 고르기·배틀 엔트리·테이머 정보·옵션 등)이 열린 동안 게임 시간·사육장 움직임·부화·사냥 진행을 멈춤(형규 지정). 원본도 장면을 오갈 때 시계를 끄고 육성·사냥·배틀에서만 다시 켬(근거는 docs/design.md '시간 속도').
- 원작 확인: ① 똥 상한 = 시설 칸 수 × 2(시설마다, 모든 디지몬 합산) ② overlay9_18 0x0211A190 = 21:30~21:59에는 낮잠에 들지 않음(원작 하루 끝 22:00 기준).

## 2026-12-14 Claude (똥 상한·낮잠 금지 적용)
- 형규 지정으로 둘 다 적용. 똥: care.ts poopCap/poopRoom/cagePoopCount — 원본 시설은 정원(= 칸 수 × 2)이 시설 전체 똥 상한, 기본 케이지·자유 활동 구역은 디지몬마다 5개(웹판), 조그레스 케이지는 2. 같은 분에 여럿이 눠도 넘지 않게 tickFarm이 합계를 바로 고침.
- 낮잠: care.ts napBlocked — 웹판 마감 23:00 기준 22:30~22:59에는 새로 잠들지 않음(이미 자던 디지몬은 그대로). 테스트 2개 추가.

## 2026-12-15 Claude (조그레스 케이지 해금)
- 조그레스 케이지 해금 = 디지몬 챔피언십 첫 우승(save.champion), 값 1,000,000 ฿(data.ts JOGRESS_CAGE_PRICE, 형규 지정·조정 가능). 예전 브론즈 해금으로 이미 산 케이지는 그대로.
- 원작 엔딩 지점 = 챔피언십 본선 우승(챔피언 장면 21 → 엔딩 장면 10). 근거 roadmap 76. 형규 할 일 목록 77~79 기록.

## 2026-12-15 Claude (맵 속성 내성)
- 불리한 지형에서 받는 피해 ×1.2를 맵 속성 내성(종 범위 안 비율)으로 ×1.1까지 줄임. battle.ts MAP_ELEMENT·terrainTakenPermille·resistTrainedRatio·fieldNote, originalDamage에 targetTerrainPermille. 초원은 속성 없음.
- 배틀 로비(web/battle-entry.js)에 'OO 필드' 배지와 디지몬마다 유리/불리 표시(내 팀은 내성 %·받는 피해 배율). 형규가 위치를 확인하기로 함.
- 맵 7 표시 이름 '지옥' → '묘지'. 2회차 = 이어하기(형규 결정).

## 2026-12-15 Claude (추가 디지몬 상대 등장)
- battle.ts ADDED_FREE_FOES: added-digimon.json 종 중 조그레스 종(tops/span)·유년기Ⅰ 빼고 원작 NPC 규칙으로 상대 줄을 만들어 웹판 추가 팀(STAGE_TEAMS) 후보에 섞음. 번호 10000~. 원작 대진표(FREE_POOLS)는 그대로.

## 2026-12-15 Claude (추가 팀 컨셉 초안 — 나중에, 미구현)
- 유년기Ⅱ: 햇살 탐험대 성·백신 / 새싹 원정대 벌레풀 / 작은 발자국 짐승
- 성장기: 여명 정찰대 새 / 바람 도전자 민첩 높은 종 / 별빛 선발대 성·빛 내성 높은 종
- 성숙기: 푸른 방패단 물·방어 높은 종 / 황금 돌격대 공격 높은 짐승·용 / 폭풍 수비대 천둥 내성·방어
- 완전체: 천공 기사단 새·성 / 은하 파수대 기계 / 붉은 깃발 용·열 내성
- 궁극체: 별의 수호대 성·백신 / 황혼 연맹 암흑·바이러스 / 무한 원정대 종족이 모두 다르게
- 뽑기: 3마리 중 2마리 이상 컨셉 후보에서, 모자라면 같은 세대로 채움. 윗세대 손님 8%는 유지.

## 2026-12-15 Claude (추가 팀 얼굴 초안 — 위 '컨셉 초안'을 대신함, 미구현)
형규 결정: 3대3은 컨셉 디지몬 1마리만. 얼굴 후보 중 날짜로 하나 + 같은 세대 무작위 2마리. (★ = NPC 표에 없어 원작 규칙으로 새 줄 필요)
- 유년기Ⅱ: 햇살 탐험대 썬몬 / 새싹 원정대 시드몬·어니몬·데롱몬 / 작은 발자국 뿔몬·야옹몬·도리몬
- 성장기: 여명 정찰대 피요몬·팔코몬·호크몬 / 바람 도전자 그 세대 민첩 상위 종 / 별빛 선발대 레나몬·파닥몬
- 성숙기: 푸른 방패단 쉘몬·프리지몬·시드라몬 / 황금 돌격대 황금아르마몬★ + 노란·황금색 종(옐로우워매몬·번개콩알몬 등, 그림 보고 확정) / 폭풍 수비대 번개콩알몬
- 완전체: 천공 기사단 나이트몬·패롯몬 / 은하 파수대 슈퍼스타몬·빅콩알몬 / 붉은 깃발 플레어몬
- 궁극체: 별의 수호대 아폴로몬·그리포몬·크로스몬 / 황혼 연맹 디아나몬·파라오몬·피에몬 / 무한 원정대 세 마리 종족이 모두 다르게

## 2026-12-15 Claude (원작 팀 이름 ↔ 디지몬 비교, 추가 팀 컨셉 참고)
원작 프리 배틀 NPC(456~575)는 팀 이름 없이 별명만 있고, 이름 있는 팀은 원본 팀 표: 타이틀 홀더 0~60, 챔피언십 71~98, 도전장 101~151. 컨셉을 주는 방식 다섯 가지:
1. 종족·속성 통일: 벌레벌레 클럽(헤라클레스캅테리몬·그랜쿠가몬·아트라캅테리몬), 트리오 더 케이코(모두 물), 풀 메탈즈·D인피니트(기계·용), 엑스 드라그너(그레이몬 계열 용), 콩 히어로(콩알몬 계열 3단).
2. 이야기·소재 모티브: 복숭아 동자 = 에테몬(원숭이)·메탈가루몬(개)·크로스몬(꿩), 오즈 솔져스 = 반쵸레오몬(사자)·하이안드로몬(양철)·피노키몬(허수아비), 트럼프 킹 = 피에몬(조커)·프린스콩알몬(잭)·레이디데블몬(퀸), 나일 나인 = 파라오몬·그리포몬·크로스몬, 차이나 헤븐 = 팬더몬.
3. 색·분위기: 무적 불꽃 = 메라몬 계열(그린 F·레드 F·블루 F), 파란 악마 = 아이스데블몬·프리지몬, 스노우 러시 = 흰 디지몬(다르크몬·테리어몬·소서리몬), 세계적 갑부 = 별명 골드·옐로우·오렌지(프린스콩알몬·크로스몬·샤벨레오몬), 월드 퀸·레이디 게이트·델리시아 로즈 = 여성형·꽃.
4. 같은 팀이 커 가는 시리즈(도전장): 영웅 → 우주 영웅 → … 마지막 영웅에서 '샤인'이 썬몬 → 플레어몬 → 아폴로몬(태양 계열), '메라즈'가 메라몬 → 블루메라몬. 꾸물꾸물왕 → … 우주왕은 드레이크·드라고가 코로몬 → 아구몬 → 그레이몬 → 메탈그레이몬 → 워그레이몬, 팡이 뿔몬 → 가오몬 → 가오가몬. 오타틱은 피코데블몬 → 데블몬 → 피에몬.
5. 별명이 컨셉을 받침: 샤인(태양), 메라즈(불꽃), D-999(번호 기계), 에메랄드·골드·다이아몬드(스리 스톤).
- 원작은 세 마리 모두 컨셉에 맞춘 팀이 많지만, 한 마리만 맞고 나머지는 섞인 팀도 있다(무적 불꽃 가르고몬, 데스 & 로우즈 기가시드라몬, 와일드 기가스).
- 추가 팀에 쓸 점: 얼굴 디지몬 + 얼굴에 맞춘 고정 별명(예: 햇살 탐험대 썬몬 '선샤인'), 세대별 이름을 한 시리즈로 이어 성장시키는 방식(햇살 탐험대 썬몬 → … 별의 수호대 아폴로몬)도 가능.

## 2026-12-16 Claude (프리 배틀 대진 원작 우선)
- battle.ts dailyFreeBattleLineup: 원작 대진을 모두 넣고 세대마다 2경기가 안 되는 곳만 추가 팀(모자라면 같은 세대 NPC). 경기 수는 날마다 바뀜(고정 11 아님). 테스트 갱신.

## 2026-12-16 Claude (몸 폭도 케이지 안)
- cage-editor.js standable: 머리 한 점에 더해 몸 양옆(반폭 85%)을 높이 15·50·85%에서 검사. 시설에 몸 폭이 들어갈 자리가 없으면 높이만(갇힘 방지, 시설 모양·회전·몸 크기별 캐시). game.js board.bodyHalfWidth 추가(bodySize). 테스트 3개 추가.

## 2026-12-16 기본 케이지 교체 (Codex 51b09c4, 형규 지정으로 main 반영)

C00은 사용자 제공 기본케이지.png를 520×420의 4칸 잔디 놀이터로 변환한 C00-scene5를 사용한다. 펜스는 web/cage-fence.js에서 그린다. C00만 다시 만들 때는 python tools/prepare_cage_scenes.py --basic-source "기본케이지.png"를 실행한다. 이전 C00-scene4는 보존했다.

## 2026-12-16 Claude (기본 케이지 못 가는 곳 — 형규 지정으로 main 반영)
- Codex 기본 케이지 그림(C00-scene5, codex/wormmon-line-review 51b09c4) 위에 못 가는 곳을 만듦. 원본 시설은 field_cmNN_01.col 깊이로 걷기·똥 자리를 정하는데 기본 케이지는 원본 자료가 없어 벽까지 거리만 썼다.
- tools/web-cage-terrain.json(장애물 도형: 나무·알 껍데기·바구니·미끄럼틀·블록·장난감 상자·연못(깊은 물)·바위 4개) → tools/make_web_cage_terrain.py → web/assets/facilities/terrain-web.js(window.FARM_TERRAIN.free, 원본과 같은 형식). 깊이 규칙은 원본 COL 32개를 다시 계산해 모두 같았던 8방향 거리. 떨어진 작은 섬은 깊이 1로 낮춤. 미리보기 docs/web-cage-terrain-preview/free.png(빨강 벽·파랑 깊은 물·주황 벽에 붙은 칸).
- 담요 두 장(왼쪽 위 소풍 담요, 오른쪽 이불)은 디지몬이 올라갈 수 있게 둠. 장애물을 바꾸려면 json 도형만 고치고 도구를 다시 돌린다.

## 2026-12-16 Claude (원작 미확인 규칙 조사)
- 놓아주기 = 사냥 떠날 때 '맵에 데려갈 디지몬' 1마리를 골라 그 맵에 풀어 주는 것(원작). 세이브 +0x20 배열 0번 칸 덮어쓰기·개수 1, 디지에그·궁극체 불가, 잡으면 빠지고 사냥 끝에 비움. 자세한 주소는 roadmap '여러 마리를 놓아줬을 때'. 웹판 방식 변경은 형규 결정 대기.
- 기본 케이지: 원작 시설 글에 없음(#487 공터부터) → 원작에 없는 웹판 시설, 정원 99는 웹판 값.
- 사냥 기절 회복(5초 뒤 시작·10/40/80% 단계)은 이번에도 실행 코드에서 찾지 못함 — 형규 관찰 값 유지.

## 2026-12-16 Claude (사냥 기절 회복 원본 재조사)
- 확인: 회복 매 프레임 1/5 확률 +1(평균 초당 12), 80%에서 회복 끝, 기절 두뇌는 HP 50% 이상이면 깨어나 보통 상태로(0x021153B8), 기절 2.5초 뒤 단계 0→1(의미 미확인), 포획 때 카드 용량 검사. 원작 코드에 10%·40% 비교는 없음. 웹판(5초 뒤 시작, 10%·40%·80% 단계)을 바꿀지는 형규 결정 대기. 근거 docs/design.md '사냥 HP'.
- 메일 #62 '사냥에서 놓아준 디지몬과 같은 장소에서 재회했다는 도시전설', #105 '사냥 맵에 놓아주거나 디지몬 리스트에서 삭제' — 원작 놓아주기 = 사냥 맵에 풀어 주기(삭제와 별개)를 받침.

## 2026-12-16 Claude (기절 회복 원작화·사냥에 데려가 놓아주기)
- hunt.ts FAINT_RECOVER_DELAY 2.5·WILD_WAKE_RATIO 0.5(깨어나면 평소처럼, w.recovering으로 80%까지 회복). game.js 예전 waking(비틀거림·걷기·뛰기) 제거.
- care.ts takeToHuntReason·takeToHunt, hunt.ts startHuntSpawns(…, taken)·released 배열·HuntCaught.uid. game.js 사냥터 정보창 huntTakeHtml(선택 상자) → startHunt(field, takeUid). 데려간 개체는 카드 용량을 처음부터 차지하고 다시 잡아도 더하지 않음.

## 2026-12-16 Claude (놓아준 디지몬 3마리·4%)
- types huntReleasedList(최대 3, care.ts HUNT_RELEASED_MAX), release는 목록 끝에 더하고 넘치면 앞을 지움. hunt.ts HUNT_RELEASED_CHANCE 0.04: 사냥 시작마다 저마다 굴려 나온 것만 놓고 기록에서 뺌. upgradeSave가 예전 huntReleased 한 마리를 목록으로 옮김. 놓아주기 확인 창에 안내 한 줄.

## 2026-12-16 Claude (사냥터 물체)
- 사냥터 걷기 막힘은 원본 ATR(src/data/hunt-terrain.json bit0)로 이미 적용돼 있었음. 그려지지 않던 원본 물체(field_hmNN_MM_obj)를 tools/extract_hunt_objects.py로 변환(web/assets/fields/objects/*.png, objects.js), game.js drawHunt가 야생과 y 순서로 섞어 그림(huntObjectsFor·drawHuntObject). 밤 그림 없는 지도(09·10·11)는 낮 그림. 테스트 tests/hunt-objects.test.cjs.

## 2026-12-16 Claude (로프 도주 원본)
- core hunt.ts: boundRunSpeed(종 속도 배율 × 18px/초 × 2, 로프 쥐면 절반)·ropeResistRoll(프레임당 1/80, 30~89프레임)·ropeTick resisting/drag. game.js 묶인 디지몬이 이를 사용(예전 BOUND_RUN_SPEED 38 삭제), 묶일 때 w.resist = 0.
- 원본 도주 방향은 field_hmNN_01.esc(칸별 방향·0x0F 출구·0x80 다시 나타날 곳). 코드만 확인(docs/design.md '.esc 도주 지도'), 자료는 PC에서 가져와야 함.
- (정정) 야생 기본 속도는 (배율 − 0.3)px/프레임(0x020292D8은 뺄셈)이고 성격이 종 성격 조건(support-skills.json personalities [0]·[1])과 맞으면 ×1.43·×2.0. core wildBaseSpeed(id, personality)·boundRunSpeed(id, held, personality), support-skills.ts speciesPersonalities. 평소 돌아다니는 속도는 아직 웹판 임시.

## 2026-12-16 Claude (패치 내역)
- web/patch-notes.js(PATCH_NOTES, 새 것이 위) + 타이틀·상단 「패치」 버튼(data-patch-notes, 새 버전이면 NEW) + game.js openPatchNotes. 본 버전은 localStorage 'champion-web-patch-seen'.
- 규칙(AGENTS.md 5-1): main에 올릴 때마다 0.x.y 새 항목 + index.html patch-notes.js?v=버전 + 커밋 첫 줄 앞 [0.x.y]. 테스트 tests/patch-notes.test.cjs가 형식·순서·?v=를 검사.
- 모바일 가로 화면은 상단 머리말이 숨겨져서 타이틀 버튼으로만 열린다.
- (0.2.0) 접속 팝업 #patch-popup: hadSave이고 최신 패치 날짜로부터 7일(PATCH_POPUP_DAYS) 안이면 띄움. 닫기 = 이번만, 오늘 하루 보지 않기 = localStorage 'champion-web-patch-snooze'에 '오늘|버전'. 새 버전이면 다시 뜬다.
- (0.3.0) 야생 평소 움직임: core wildWanderStarts·planWildWander, game.js w.wander(목표·run·follow)·w.wanderRun(달리기 동작). 예전 w.turn 무작위 방향은 남은 곳(함정·미끼)만 쓰고 걷기는 w.wander로. 막히면 w.wander = null. 패치 팝업은 hadSave 조건 삭제.
- (0.3.1) 팝업 = recentPatchNotes(): 날짜 기준 0~6일 된 패치 전부(새 것부터). 오늘 하루 보지 않기는 '오늘|가장 새 버전'. 패치 항목 time은 선택.

## 2026-12-16 Claude (추가 팀 대표·별명, 0.4.0)
- battle.ts: STAGE_TEAMS → EXTRA_TEAMS(세대·컨셉·대표 후보 [종 ID, 별명]·무한은 mixedTribes), TEAM_FACE_FOES(번호 20000~), ADDED_FOE_NICKS. 목록 라벨은 원작처럼 `Lv○ 대표 별명`. 대표를 먼저 정해 다른 팀 무작위 자리에 안 뽑히게 함.
- 이름 주의: 종 ID는 원본 이름(산몬·다이아나몬·왕콩알몬·이글몬), 화면은 OFFICIAL_NAMES(썬몬·디아나몬·빅콩알몬·이글몬). 형규가 말하는 정식 이름이 화면 이름.

## 2026-12-16 Claude (로프 도주 지도, 0.5.0)
- tools/extract_hunt_escape.py(원본 root/field/field_hmNN_01.esc) → src/data/hunt-escape.json, core hunt-escape.ts(huntEscape·steerEscape·isEscapeExit·escapeWarpTarget·escapeHideSeconds). game.js: hunt.escape·hunt.away, 묶인 디지몬 w.escV, escapeWild()·tickHuntAway(). 예전 '지도 끝에서 로프째 사라짐' 삭제.
- 왕콩알몬 OFFICIAL_NAMES 항목 삭제(형규: 왕콩알몬이 맞음). 추가 팀 별명은 나중에 다시 짓기(roadmap 93).
- (0.5.1) 도주 시작 방향 = w.lastDir(평소 움직임에서 기억, 원본 +0x60), 끌려가면 escV = 끌려가는 쪽. 다시 나타날 곳 = 칸 왼쪽 위 모서리(원본), moveOnHuntTerrain은 시작점이 발 원으로 안 서면 반경 0으로 움직임. 평소 걷기의 AREA 여백은 바깥으로 나갈 때만 막음.

## 2026-12-17 Claude (원작 미확인 규칙 조사)
- 난수 흐름 0x02042668 = 0~102. 도주 재등장 훑기 시작 칸 반영(0.5.2). 사육장 움직임 원본 해석은 design.md '원작 미확인 규칙 추가 조사'(미적용, 형규 확인 대기).
- (0.6.0) 사육장 행동: core farm-behavior.ts(pickFarmPlan·FARM_ACTIONS·farmWalkSpeed 등), data farm-behavior.json(tools/extract_farm_behavior.py), cage-editor roamPet(p,dt,speed,restScale,decide)·petMoving, game.js farmDecider(행동 → cageReactions 'seq_N'). 걷는 속도 FARM_WALK_SPEED 40(형규: 웹판에 어울리는 값). 훈련 이동은 예전 그대로.
- (0.6.1) farmListless(스트레스 90·배 2칸 이하·수명 마지막 48시간) → ×0.3, 먹이로 갈 때 ×1.5(approachFood). 행동 5 = 고산 뛰기(farmJumps, trainingClip 10). 훈련 이동 = farmWalkSpeed(d,true).

## 2026-12-17 Claude (0.6.2 배틀 성격 대조·작은 미확인)
- overlay9_19에서 성격(+0x18)을 읽는 곳은 0x021337D4·0x0213384C·0x0213386C 세 표뿐 — 성격별 배틀 배율은 원작에 없고 웹판 형규 지정으로 유지(design.md '성격 효과와 종·성격별 SP' 머리 메모). 바꾸지 않음.
- 콜렉터 +0x24 = 배틀 수(overlay19 0x02111C14 +1·최대 999). events.ts rollNpcOffer가 battles 0만 고름.
- 수명 표시 +0x41C 고정: core latchFarmLife(actor,d) — 케이지 위 디지몬 객체 p에 lifeLatch(종 ID)를 붙임, 종이 바뀌면 다시 계산. game.js farmWalkSpeed 넷째 인자.

## 2026-12-17 Claude (0.7.0 메일 원작 글·처음 안내 메일)
- 형규 결정: 메일 본문은 원작 글. tools/extract_mail_text.py(root/ui/txt/mail_text_txt.dat) → src/data/mail-text.txt. core events.ts mailText(no,{name,num})·eventText(id) — [5] 이름, [4] 값, OFFICIAL_NAMES로 화면 이름. tip-mails.txt·MOTHER_TEXT·BOSS_TEXT·OFFER_TEXT 삭제.
- 찾아냄 메일 [5]: rollMorningMail이 무작위 디지몬 이름을 save.mailNames[id]에 두고 mailEvent(id, save)가 씀, openMail이 지움. 디지몬이 없으면 찾아냄 메일 없음(원본).
- rollTutorialMail(save): 0x52~0x56, save.tutorialMails. game.js 육성 루프에서 메일 창이 닫혀 있을 때 부름.

## 2026-12-17 Claude (0.8.0 사냥 중 메모리카드)
- 원본: overlay9_0 사냥 장면 상태 4 = 메모리 카드(메시지 0x2A 열기, 0x2C 닫기, 0x69 집기, 놓기 0x210FDB4 → 0x2119D44 카드에서 빼기 → 메시지 0x1C 야생으로). design.md 표 '사냥 중 메모리카드 보기·놓아주기'.
- 웹판: index.html #hunt-memory, game.js openHuntMemory/releaseHuntCard/huntCardList, hunt.placing(다음 터치를 놓을 곳으로), hunt.caught에 cardUid·added·taken·released 추가, w.stored(다시 잡으면 captureReleased). core care.ts releaseFromCard.

## 2026-12-17 Claude (0.9.0 메모리카드 끌어 놓기·빈사 12시간)
- 메모리카드: 모달 대신 #hunt-card 판(시간 흐름), renderHuntCard/huntCardDragStart/Move/End, 끌어 canvas의 설 수 있는 땅에 놓으면 releaseHuntCard. hunt.cardOpen이면 huntPointer가 사냥 조작을 막음. Esc·닫기로 닫힘, endHunt에서 closeHuntCard.
- 빈사: care.ts DYING_FAST_MINUTES 720·dyingCueSpeed(d), game.js 빈사 표시 빠르기에 곱함. 로스트 조건 dyingMinutes > 1440(원본).

## 2026-12-17 Claude (0.9.1 추가 별명 다시 짓기)
- 원작 NPC 별명 370개 패턴(음절 놀이·영어 낱말·외국 이름·신화 이름, 2~4음절)을 따라 battle.ts EXTRA_TEAMS·ADDED_FOE_NICKS 별명 교체. 원작 별명·종 이름 겹침은 tests에서 검사.

## 2026-12-17 Claude (0.9.2 케이지 편집 효과 말풍선)
- cage-editor.js: onHoverCage 설정자, canvas pointermove에서 hoverCage(편집 중·끄는 중 아님·도구 없음·터치 아님일 때 배치 케이지), 시설 목록 단추 pointermove/leave.
- game.js: cageTipHtml(kind)(케이지 효과 창 내용 요약, 성격 보정 없이 지금 계절), showCageTip(#cage-tip, 화면 밖이면 반대쪽). 편집을 끄면 숨김.

## 2026-12-18 Claude (0.9.4 몸이 케이지 밖으로 나가던 문제)
- 원인: 0.6.0 원작 사육장 행동의 '목표 걷기'(walk 계획)와 escapeGoal이 movePet(발 위치만 inCage)으로만 움직여, 몸 높이·폭 검사(standable)와 벽 깊이를 건너뜀. 뛰기(heading)는 stepOk라 괜찮았음.
- 고침: cage-editor roamPet 목표 걷기도 stepOk(standable+깊이) — 빠져나오기(walk.escape)만 예외. 고산 뛰기 가로 이동에 board.standable, 그림 높이 trainingLift는 game.js cageLift로 몸이 안에 드는 만큼만.

## 2026-12-18 Claude (0.9.5 말풍선 훈련 1회당)
- game.js cageTipHtml: 「훈련 1회당」에 trainingPreview 모든 경우를 합친 능력치 범위(그 경우에 없으면 0)를 앞에, 부가 효과(trainingSidePreview)를 뒤에. 형규 제보: 하락만 보였음.

## 2026-12-18 Claude (0.10.0 개체 잠재력)
- types Digimon.potential(능력치별 0~1). data.ts potentialFromRolls·rollInitialStats, stats.ts POTENTIAL_MAX·potentialCap·potentialGrade·potentialFromStats, digimonBounds가 잠재력만큼 최대값을 올림(훈련·진화·조그레스·clampToOriginal이 모두 이 함수).
- newDigimon이 처음 능력치 난수 6개를 기록해 잠재력, 부화는 잠재력이 없을 때만 기록. 시작 알은 potential 없음. upgradeSave가 옛 디지몬에 potentialFromStats(조그레스 자르기 뒤).
- 화면: 상태 #stats 능력치 이름 옆 등급 배지(.potential-S~D), title에 최대값.

## 2026-12-18 Claude (성장 곡선 정리표)
- docs/stat-curves.md: 곡선 표(칸별 값), 능력치별 곡선 묶음(같은 칸 쓰는 종 목록), 종별 6능력치(처음 값 범위 → 보통 최대 / 잠재력 최대, 칸 번호). tools/gen_stat_curves.cjs로 생성, tests/stat-curves-doc.test.cjs가 최신 검사. AGENTS.md 7번에 재생성 절차.

## 2026-12-19 Claude (0.10.1 통신 대전 잠재력)
- link-battle clampMember가 종 최대 + 디지에그화 보너스만 받아 잠재력 몫을 깎던 문제: 상한을 potentialCap(max,1) + 보너스로.

## 2026-12-19 Claude (0.11.0 공격 속도 = 민첩)
- battle.ts stepBattle: u.act가 0이 되는 프레임에 u.cd>0이면 0으로(바로 판단). 행동 시간에 민첩업 0.8·대담/제멋대로 0.9를 곱함(공격 act와 supportSeconds). thinkSeconds는 이동·자리 잡기 주기에만.
- design.md '배틀 AI·지능·민첩' 머리에 변경 기록. 원본 구조는 '올림'이었음(예전 '둘 중 긴 쪽' 설명은 틀림).

## 2026-12-19 Claude (0.12.0 지능 역할 추가)
- src/core/intellect.ts 새로: THINK_INT_MAX·thinkIndex(battle.ts에서 옮기고 다시 내보냄)·intFraction·buffSeconds(15초 × 최대 1.8)·OPENING_TP_MAX 20.
- support-skills useSupport 강화 지속 = buffSeconds(쓴 쪽 지능). battle.ts tpBudget 다섯째 인자 intValue — 0단계면 max(표, 20 × intFraction).

## 2026-12-19 Claude (0.13.0 지능 판단 추가)
- support-skills: SupportJudge(reserve·skipBuff·key·self·expiring), revivalReserve. battle.ts: statusOdds·STATUS_WORTH 0.5(bestSkillFor 점수), 결정 루프에 ⑥ 부활 몫 ⑦ 위험 방어 강화(SMART_BUFF_EXPIRING 3) ⑧ 강화 타이밍(SMART_BUFF_RANGE 96, 팀 배틀만). 판단이 걸리면 겁쟁이 지원 금지보다 앞섬.
- 시험 스크립트는 세션 /tmp에만 있었음: 지능 400 vs 10, 같은 능력치, 1000판 — 1:1 85.5%, 3:3 98.2%(전 91.3%).

## 2026-12-19 Claude (0.14.0 1:1 판단)
- battle.ts: cheapestKill + ⑨ 막판 몰아치기(판단이 걸리면 작전 표가 이동·지원이어도, 예산이 모자라도 쓰러뜨릴 기술을 씀. ② 일반 공격 마무리가 먼저). ⑧ 강화 타이밍의 1:1 제외를 없앰.
- 시험 방식을 바꿈: 같은 대진·작전을 양쪽으로 바꿔 두 번, 판마다 난수 씨앗 고정, 1만 판. 0.12.0과 0.13.0이 1:1 82.9%·3:3 95.9%로 같았다 — 0.13.0 때 보고한 3:3 91.3→98.2%는 1000판 시험의 흔들림. 0.14.0은 1:1 90.6%·3:3 99.7%.

## 2026-12-19 Claude (0.15.0 장면 안내·프리 티켓)
- events.ts: SCENE_MAIL·sceneMail·sceneMailOf, rollTutorialMail 끝에서 0x5A(프리 티켓)·0x5B(컴플리트). tutorialMails에 0x57~0x5D도 같이 기록.
- game.js: logEvent가 lost/egg/blocked(capacity)를 sceneMails에 담고 육성 프레임(rollTutorialMail 자리)에서 보냄. 진화 0x57은 진화 연출 onDrain. 웹판 글 tipMail evolve·sick·dying 삭제(원작 0x54·0x56과 겹침).
- titles.ts hasFreeTicket, hunt.ts huntFields 입장료 0. dex.ts ORIGINAL_DEX·dexComplete.

## 2026-12-19 Claude (2회차 등록 설계안·문서 정리)
- 2회차 등록 설계안을 docs/second-round-registry.md에 정리(형규 지정: 설계안까지만 올려 두고 나중에 작업). 미구현, 숫자는 제안 값. 다음 작업 때 맨 아래 '형규에게 물어볼 것'부터.
- 확대 연출이 있는 직선 탄 기술은 필중 유지로 정정(형규 원작 확인) — roadmap 60번, design.md '기술 발사 방식'.
- 평소 사육장 호버 말풍선은 플레이어 피드백 올 때까지 보류(형규) — roadmap 79번.

## 2026-12-20 Claude (0.25.0 디지에그화 안내 메일)
- events.ts: WEB_MAIL(0x200부터, 원본 이벤트 표 밖 웹판 메일), webEvent, rollTutorialMail에서 0x59를 보낸 뒤 eggBonus 한 번(tutorialMails에 기록).

## 2026-12-21 Claude (0.25.6 다음 날로 넘길 때 신청 메일)
- game.js checkSchedule({skipping}): '다음 날로' 루프에서는 rollNpcOffer·rollRivalChallenge를 건너뜀. 테스트 tests/mail.test.cjs.
- 원본 확인(미적용): 타이틀 참가 체크(+0xBC)·엔트리 안내 메일 조건·하루 결과 달력 집계 — design.md 맨 끝 '타이틀 참가 체크', roadmap 127. 형규 결정 대기.

## 2026-12-21 Claude (0.26.0 타이틀 참가 체크)
- titles.ts: toggleTitleCheck·isTitleChecked·calendarMarks, matchEntryNotice는 체크+못 딴 타이틀만, applyMatch가 이기면 체크 해제. 저장 titleChecks(upgradeSave에서 빈 목록).
- battle-entry.js: 타이틀 매치 목록에 '참가 체크' 칸(game.js가 toggleTitleCheck 전달). day-result-view.js: 달력 체크 = 체크한 경기, 빈 체크 = 안 한 경기, 딴 타이틀 제외.

## 2026-12-21 Claude (0.26.1 포만감 반올림)
- care.ts bellyAdd(포만감 ↔ 배 칸 정수 계산): hungerTick·훈련 포만감·feed·food.ts biteFloorFood에서 사용. 용량 14가 14칸에 정확히 100.

## 2026-12-21 Claude (0.27.0 타이틀 칸 체크·난이도 별)
- titles.ts upcomingMatches(구조화된 다가오는 경기), battle.ts titleDifficulty·teamDifficulty(프리 배틀 레벨 눈금). game.js 오른쪽 '타이틀' 칸(#schedule)에 별·참가 체크(위임 클릭). battle-entry.js는 체크를 빼고 별 표시, 별 그리기는 window.difficultyStarsHtml로 공용.

## 2026-12-24 Claude (0.28.0 익명 로그인 폐지·메일 링크 처리)
- online-count.js: 익명 가입 제거, account(로그인 클라이언트)의 token으로 presence/{계정 uid}. 옛 익명 토큰은 지움. game.js가 account 함수 전달.
- firestore.rules: member()(구글·인증 이메일)로 presence·saves. 'anonymous' 없음.
- cloud-save.js: applyEmailCode·checkResetCode·confirmReset, 메일에 continueUrl. account-view.js: ?mode=verifyEmail|resetPassword&oobCode 처리(단추를 눌러야 처리), 인증 대기 안내·복귀 시 자동 확인·다시 보내기 1분 간격.
- 형규 콘솔 작업 대기: docs/cloud-save.md 13(작업 URL)·14(규칙 게시, 익명 사용 중지).

## 2026-12-24 Claude (0.28.1 인증 자동 재확인)
- Firebase가 이 프로젝트의 작업 URL·제목 변경을 거부(EMAIL_TEMPLATE_UPDATE_NOT_ALLOWED, 콘솔·REST 모두). account-view.js: 인증 대기 창이 보이면 20초마다(15분까지)·복귀 시 checkVerified를 조용히 호출.

## 2026-12-24 Claude (0.28.2 도전 메일 받기 오류)
- game.js: 도전 '받는다'에서 #modal.close()를 빼고 battleMenu(true)로 바로 바꿈. battleMenu의 close 리스너는 창이 다시 열려 있으면 무시. battle-entry.js: challengeOnly에서 도전이 사라지면 rivalGone() 알림(프리 배틀 목록으로 안 감). 테스트 tests/mail.test.cjs.
- 0.28.3: care.ts upgradeSave가 save.challenge를 지움, battle-entry.js opponents()에서 도전장 제외(도전은 challengeOnly 창에서만).
- 0.28.4: online-count.js cached()·kick(), game.js window.ChampOnline, account-view.js가 로그인 후·로그인 상태 시작 때 kick. 규칙 게시 안 됐으면 403으로 멈춤.

## 2026-12-24 Claude (0.29.0 HP 회복 원작 값)
- care.ts HP_REGEN_EVERY 2→11, REST_HP_BOOST 5→1. 다음 날 아침 완전 회복은 그대로. 테스트 core.test.ts·training-preview.test.cjs 값 갱신.


## 2026-12-24 Claude (0.30.0 튜토리얼·플레이 가이드)
- web/tutorial.js 추가: ChampTutorial.create(hooks) → openGuide(장 id)·startTour·offerOnce·startForNewGame. 단계 표 STEPS(target 선택자·pane·wait), 가이드 CHAPTERS.
- game.js: 예전 #help 한 장 도움말을 가이드북으로 교체, 타이틀의 시작하기/새 게임에서 안내 시작, 이어하기는 한 번만 묻기. 먹이를 놓으면 ChampTutorial.notePlaced().
- 진행 기록 localStorage 'champion-tutorial-v1' {asked,state}. 저장 형식 변경 없음.
- 규칙(시간·HP 회복·로스트·내성 배율 등)을 바꾸면 tutorial.js 글도 함께 고칠 것. tests/tutorial.test.cjs가 알 부화·HP 회복 수치를 core와 대조한다.

## 2026-12-24 Claude (0.31.0 메일함)
- src/core/mailbox.ts: archiveMail(openMail에서 호출)·mailKind·seedMailLog(upgradeSave가 mailLog 없을 때 채움)·MAIL_KIND_TOTAL. 이벤트 번호 구간 상수(TIP_FIRST 등)는 이제 mailbox.ts에 있고 events.ts가 다시 내보낸다.
- events.ts mailArchive(save): 저장된 번호로 원작 글을 다시 만들어 최근 것부터. 저장 필드 SaveData.mailLog {id, at|null, name?}.
- web/mailbox-view.js mailboxHtml, game.js openMailbox. 단추는 [data-open-mailbox]·[data-open-guide](머리말 + 가로 폰 world-bottom .phone-only).
- 다음 날 아침 HP 완전 회복은 형규 지정으로 그대로 둔다(원작 1/30로 바꾸지 않음).

## 2026-12-24 Claude (0.32.0 가이드 보강)
- tutorial.js CHAPTERS 14장으로 확장(mood·egg·more·faq 추가). 글은 core 규칙과 대조(빈사 해제 조건, 쉬는 시설 부상 2시간, 프로틴 10/20/30초, BOND.extend 50, 스트레스 100 병, 메모리카드, 플러그인 칸 2~4).
- [data-guide-open="장 id"] 단추를 어디에 두든 game.js 위임 클릭으로 그 장이 열린다(모달이 아닌 화면에서만). index.html 디지몬·진화·타이틀 패널에 둠.
- champion-tutorial-v1에 chapter(마지막 본 장)·index(안내 진행)·resumeAsked 추가.

## 2026-12-24 Claude (0.33.0 사냥 로프 원본 그림)
- tools/extract_hunt_ropes.py <원본 root>: e002_hunt_{nomal,hard,digi}rope를 팔레트 줄 4개(세로)로 → web/assets/hunt/*rope.png, ropes.js. 근거 docs/hunt-rope-art-audit.json.
- web/hunt-rope-art.js createHuntRopeArt: ropeLook(로프 id), createTrail, ring, drawTether, redFlash. game.js가 ropeArt·ropeTrail()·ropeLook()로 쓴다(테스트 하네스는 이 세 이름을 null 스텁으로 둠).
- 로프 색 ROPE_COLORS도 원작 팔레트로(그림 없을 때 대체용). 원본 PC 경로: C:\Users\TEST OS\OneDrive\Desktop\root (common/, ftc/arm9.bin·overlay9_0).

## 2026-12-24 Claude (0.34.0 수명 원작화)
- 원본 육성 틱 = 게임 2분: overlay18 0x21217DC가 arm9 시계(0x0210E034 +0x14 = 프레임당 게임 분)를 모아 2분마다 [0x212C2C0+0x50]=1, 배우 갱신 0x2114780이 0x2118058(배우, 틱)을 부르고 나이·배고픔·똥 등 모든 타이머가 틱 수만큼 오른다. 시계 설정 arm9 0x020C7F6C = [4계절, 8일, 24시, 60분, 400ms/분], 하루 마감 22시(0x0207AF84).
- 웹판은 수명만 반영: data.ts LIFE_TICK_MINUTES=2, lifespanOf ×2, tickOne은 밤(ctx.sleep)에 stageAge를 올리지 않음, farmLifeEnding도 ×2. 테스트는 LIFE(분) 표를 씀.
- 다른 타이머(배고픔 4·2시간, 똥 간격, 각성·수면, 시설 상시 효과, 빈사 20·24시간 등)는 아직 1분 = 1틱. 원작과 맞추려면 형규 결정 필요.

## 2026-12-24 Claude (0.35.0 사육 틱 2분)
- 0.34.0의 '나이만 낮 분 ×2' 방식을 걷어내고 원본대로 사육 처리 전체를 2분 틱으로: data.ts CARE_TICK_MINUTES·isCareTick·careTickIndex, care.ts tickFarm이 ctx.tick을 넘기고 tickOne은 틱이 아닌 분에 훈련 시간만 센다. lifespanOf는 표 값(틱) 그대로.
- 시설 상시 효과 every는 틱 단위(careTickIndex % every). 화면은 ×C.CARE_TICK_MINUTES로 보인다.
- 테스트 도우미(tests/core.test.ts): ticks(n) = n×2분, tickOnce(save, …) = tickFarm 두 번(짝수 분에서 시작하면 틱 한 번). 짝수 분에서 시작해야 첫 분이 틱이다.

## 2026-12-24 Claude (0.36.0 피로 없앰·훈련 취소)
- Digimon.fatigue 삭제(upgradeSave가 옛 칸 제거). FarmScene.ts(배포 안 함)도 컴파일만 되게 정리.
- core cancelTraining(save) → {save, canceled}. game.js leaveFarm()이 메뉴(배틀·사냥·상점·도감·테이머 정보·놓아주기)·다음 날·finishDay·closeTitle에서 호출. 테스트 하네스(evolution-ready-ui, mail)는 leaveFarm 스텁 필요.

## 2026-12-24 Claude (0.36.1)
- 필살기 확대 슬로우: 2배 유지 구간만 0.6배속(web/battle-presentation.js HOLD_SLOW, tick이 재생할 연출 시간을 돌려줌 → game.js가 그만큼만 컷인 동작·효과 진행). 확대·복귀는 원본 프레임 그대로.
- 원본 확대 스크립트에서 속도 명령은 못 찾음 → design.md에 '웹판 임시'로 기록. 비율을 바꾸려면 HOLD_SLOW 한 곳만 고치면 된다.

## 2026-12-24 Claude (0.36.2)
- 사냥 야생 체력 = 출현 때 만든 개체(newDigimon wild)의 HP 능력치(원본 overlay9_0 0x211DDA0·arm9 0x206159C·0x210EEC4). game.js spawnWild가 w.wild를 만들고 captureFainted는 captureReleased로 그 개체를 그대로 넣는다(잠재력도 복사). wildHp(d), wildRegen은 초당 12 HP, faintWakeSeconds(max).
- 타이틀 상대는 61개 모두 원본 홀더 팀(확인만). 사냥터 입장료·조건은 원본 표 0x020C8A78과 16곳 같음(주석 정정).
- 다음 후보(별 2): 먹이 상함 단위, 웹판 상대 성격, 사냥 아이템 묶음 수 등.

## 2026-12-24 Claude (0.36.4)
- 먹이 상함: food.ts SPOIL_TICKS = 1440(사육 틱), SPOIL_MINUTES는 2880 환산(호환). 바닥 먹이는 age 대신 ticks, restoreFloorFood가 예전 age(분)를 ÷2로 옮긴다. game.js spoilFoods는 isCareTick(save.clock)일 때만.
- 웹판 상대 성격: 확인 결과 원본 프리 배틀 규칙 그대로(바꾼 규칙 없음). makeEnemies 주석 정정, 추가 팀 테스트 추가.

## 2026-12-24 Claude (문서·주석)
- 원작 대조 점검 마무리: design.md 끝 '원작과 다른 부분 점검 결과' 절. 미확인 2가지(프로틴 하루 유지 — arm9 0x205EB74 흐름 상태·overlay18 0x2111D30 단서, 게으름 기상 20%)만 남음.

## 2026-12-24 Claude (0.37.0)
- 프로틴: care.ts leaveFarmProtein(save) — game.js leaveFarm이 부른다. 디지몬 proteinRage(0·10·20·30)를 정하고 protein = min(개수, 2). entrantOf는 proteinRage 우선. applyBattleResult가 둘 다 지움. endDay의 하루 초기화는 없앰.
- 낮잠 깨우기: care.ts WAKE_CHANCE·WAKE_EARLY, pet()에서 roll103 % 100 판정. restCycle.sleepTotal(낮잠 처음 길이)로 일찍 깼는지 본다. 깨우면 쓰다듬기 보상 없이 바로 돌아온다.

## 2026-12-24 Claude (0.38.0)
- 육성: care.ts addAwakeTime(d, n) — food.ts biteFloorFood가 한 입마다(고기 1·알약 4) 부른다. pet() 일찍 깨움은 awakeLeft에서 ⌊계획 수면/10⌋×8을 뺀다.
- 사냥: hunt.ts SLEEP_DROWSY_OFF_RATIO 0.5·DROWSY_WALK_DIVISOR 3. game.js w.drowsy(80% 켜짐·50% 꺼짐), 졸린 동안 걷기 1/3·눈 감은 그림 고정. WAKE_DROWSY_SPEED 없앰.
- 남은 미확인 4가지는 design.md '원작과 다른 부분 점검 결과' 끝.

## 2026-12-25 Claude (0.39.0)
- 사냥: hunt.ts tumbleKnock, game.js knockWild(펜 뗌·끊김·묶인 채 체력 0)와 루프 앞쪽 w.knock 처리.
- 배틀 HUD: battle-hud.js trailStep·TRAIL_DELAY, game.js drawBattleHud가 battle.hpTrails·trailAt으로 진행. LOW_HP 없앰.
- 배틀: battle.ts blockedFear(attack, block) — 공격 값 + 3 ≤ 막는 값.
- 사장 +0x120: 원작에 켜는 코드 없음. 웹판 bossBeaten 유지 — 원작처럼 계속 재도전 메일을 보낼지 형규 결정 대기.

## 2026-12-25 Claude (0.40.0)
- 사장 메일: events.ts rollBossMail에서 bossBeaten 확인을 뺌(원작처럼 계속). rivalBeaten은 기록만.
- 수명 끝 경고: care.ts lifeEndWarning(save, uid)·LIFE_WARN_RATIO 0.9, index.html #life-warn, game.js 상태창 렌더, championship.css .life-warn.
- 별 설명: battle-entry.js STAR_LEGEND·title, index.html 타이틀 칸 .star-legend, 가이드 두 장.

## 2026-12-25 Claude (0.40.3)
- care.ts rankBlockedEgg: 수명 끝에 랭크에 막혔고 lifeExtended면 디지에그(원본 판정 3). lifeEndWarning도 반영.
- 시설 상시 효과 레벨 배율: 원본은 HP만(표 칸 23), 스트레스 ×1. 웹판 스트레스 ×2·×3은 형규 지정이라 그대로 — 형규 확인 필요.

## 2026-12-25 Claude (0.40.4)
- care.ts facilityCareEffects: 스트레스(종류 2)에 케이지 레벨 배율을 붙이지 않음(원본 0x2119710 표 칸 24 = 1, 형규 지정). 온천 테스트 기대값 스트레스 19.

## 2026-12-25 Claude (0.41.0)
- SP 대상 그림: tools/extract_support_effects.py(원본 root 필요: ftc/arm9.bin·overlay9_19, common/e003_battle.*) → web/assets/battle/support-effects.js·png, docs/support-effects-audit.json. battle-effects.js가 'support' 이벤트(targets)·SP 'heal' 이벤트에 대상마다 글 그림(31틱)을 그림. 테스트 tests/support-effects.test.cjs.
- 확인만(코드 동작 그대로): 마지막 한 마리(원작은 로스트, 웹판 임시 유지), AP 저장 7비트 되감김(웹판 0~127), 플러그인 색 = 분류−1, 종 능력치 6칸 순서. design.md·주석 갱신.

## 2026-12-25 Claude (0.42.0)
- care.ts tickOne: ctx.isLast 없앰 — 마지막 한 마리도 수명·빈사 규칙 그대로(원작). lifeEndWarning도 마지막 한 마리에 경고.
- game.js: 디지몬 0마리 대비 — render 상태창 빈 안내, act의 clean·heal·release 막기, fx·apply·releaseMenu·members·drawPortrait·farmHealth 가드. tests/no-digimon.test.cjs.
- 놓아주기·사냥에 데려가기의 '마지막 디지몬은 안 됨'(웹판 규칙)은 그대로 둠.

## 2026-12-25 Claude (0.42.1)
- SP 회복(8)·전원 회복(9) 글 그림: tools/extract_support_effects.py가 원작 글꼴 규칙(테두리 8방향 1px, 7줄까지 연두·아래 초록)으로 '상태이상회복'을 만들어 뱅크 'w'에 넣음('회·복'은 원작 셀 44 글자). skills에 originalImpact [1,12] 보존.

## 2026-12-25 Claude (0.43.0)
- hunt-equipment.js explosion: 원본 난수(0~102) 규칙 — 화염·불티 16+난수%16(짝수면 −), 연기 각도 (i+난수/102)×36°, 거리 10+난수%80.
- 손 커서: tools/extract_hand_cursor.py → web/assets/ui/cursor_hand_{open,point,grab}.png(2배). game.js handCursor(farmSounds에서 매 프레임). 쓰다듬기 음표 15틱·57틱.
- 필살기 0·1 디지털 띠(battle-presentation draw 비어 있음)는 형규가 다시 끈 채로 두기로 결정(2026-12-25).

## 2026-12-25 Claude (0.44.0)
- 배속 단추: game.js 배틀 마크업에 .battle-hud-wrap + #battle-speed-hud(띠 높이 71% 지점 가운데). 가로 폰은 #battle-speed(조작 줄). showSpeed가 둘 다 갱신.
- 키보드 이동: game.js farmKeys·farmPan(frame에서 호출), cage-editor.js panBy. 캔버스 contextmenu 항상 막음.
- 타이틀 반복 상금: titles.ts TITLE_REPEAT_PRIZE_LIMIT=5·titleRepeatPrizesLeft, SaveData.titlePrizeLog {day:'연-계절-날', counts}. battle-entry 보상 글, 결과 기록 한 줄.

## 2026-12-25 Claude (0.44.1)
- 원작 확인만(코드 동작 그대로): 눈가림(상태 11) 배틀 영향 없음 — 0x2117DCC 11번 칸은 그림 모드 0x10만, 0x2118F8C·0x2116B08에서 상태 0과 같음. 아이템 내성 3번(+120)은 아무도 안 읽음. 케이지 호불호 = farm-behavior 시설 표 row[2]·row[3] 종족 마스크(행동 9 스트레스 −1, 행동 22 화남).
- 타이틀 상금 문구: '처음 땄을 때 상금, 딴 뒤 반복 상금 하루 5회'로 가이드·패치 내역·주석 수정.

## 2026-12-25 Claude (0.45.0)
- 프리 배틀 판: tools/extract_battle_plate.py(원본 root/training/schedule_obj_main.*, team_list_plate_scene.nxr) → web/assets/ui/battle-plate/(plate_1~5, star_1~5, digit_0~9, rank, bit, coin, layout.json). battle-entry.js battlePlateHtml(band, level, prize). CSS .entry-plate(container-type, cqw 글자).
- 육성 화면 타이틀 칸 등 difficultyStarsHtml의 별 색(1~5번째 별마다)은 그대로 — 원작 판 규칙(둘씩)과 다름. 필요하면 맞출 것.

## 2026-12-25 Claude (0.46.0)
- 타이틀 매치 목록: battle-entry.js opponentStep 타이틀 쪽이 .entry-title-plates > .entry-title-item(판 단추 + .entry-title-meta). titlePlatePrize(). 예전 titleStarsHtml·.entry-title-row 삭제.
- battlePlateHtml: 돈이 여섯 자리면 첫 숫자 x 10, 동전 x −1 (웹판 확장).

## 2026-12-25 Claude (0.47.0)
- 타이틀 목록: battle-entry.js titlePlateHtml(entry) + .entry-title-plate(판 단추 + 체크 단추/메달). 체크는 openBattleEntry의 toggleTitleCheck(game.js에서 넘김). core titleListEntry(id) → {stars, grade, day, prize}.
- difficultyStarsHtml(level, label, tip)은 이제 원작 그림(.rank-stars). 육성 화면 '타이틀' 칸은 titleListEntry 별을 씀. core titleDifficulty는 화면에서 안 씀(테스트·기록용으로 남김).
- conference_list_item.nxr은 실행 코드 어디에서도 안 쓰는 파일이었음(0.46.0 설명 정정).

## 2026-12-25 Claude (0.48.0)
- 타이틀이 열리는 랭크: core titleOpenRank(t) = 2×등급+1. Match.minRank는 이름과 달리 원작 목록 별 수일 뿐(참가 조건 아님). 새 코드에서 참가 조건으로 minRank를 쓰지 말 것.
- titles.txt 머리줄 '필요 랭크' → '별 수(목록 표시, 참가 조건 아님)' (tools/extract_titles.py로 다시 만듦).

## 2026-12-25 Claude (0.49.0)
- Species.size = 배 크기(+32, 배고픔·먹이), Species.cap = 사육 용량·체중 G(+33). 용량 계산(usedCapacity·진화·조그레스·포획·메모리카드·체중 조건·화면 G 표시)은 cap만 쓴다. species.txt 맨 끝 칸이 cap(tools/extract_species.py).
- 추가종 cap은 added-digimon.json species.cap. 새 디지몬을 추가할 때 cap도 넣을 것(조그레스 결과 = data.ts jogressCap(재료 합, STAGE_CAP_MAX[세대]), 테스트가 검사).
- 알은 EGG_CAP 12G(0.49.4).
- 로프 끊기는 거리 ROPE_SNAP_DISTANCE 160 고정(0.49.5, 원본). Rope.durability는 상점 설명 글용.
- 0.51.0: Digimon.nick(선택 칸, 옛 저장은 없음) · core renameDigimon/cleanDigimonName/DIGIMON_NAME_MAX 8(0.51.1) · game.js nameOf가 nick 우선 · Entrant.name → 배틀 유닛 이름.
- 0.50.0: 3대3도 1~3마리 출전. battle-entry.js exactTeam()(통신 대전만 꽉 채움), game.js startBattle은 team.length < format 거부를 없애고 고른 디지몬이 사라졌을 때만 거부.
- hasFreeTicket은 champion 필요. 챔피언십 체크는 처음 우승 때만 지움. FAINT_RECOVER_DELAY는 0.49.1에서 2.5로 되돌림(원작 플레이 확인).

## 2026-12-25 Claude (0.51.2)
- 가이드 'potential' 항목(개체값: 능력치별 S~D, 최대치 +0~10%, 진화·디지에그화에도 유지, 웹판 규칙). #training-info 단추를 어두운 테마 색으로.

## 2026-12-25 Claude (0.52.0)
- 디지몬 정보: #vitals에서 청결 제거(규칙 유지), #mood는 .mood-chip 칸(성격·배틀·승리·페널티, 빈사·병·부상 .bad), #ap는 .ap-block + .resist-block(.resist-grid 5칸). .vital 숫자 칸 max-content.

## 2026-12-25 Claude (0.52.1 최적화)
- 측정(헤드리스 크롬, 소프트웨어 그리기): 배틀은 창 뒤 흐림(style.css dialog::backdrop blur 5px) 때문에 26fps → #modal.battle-modal·#evolution-dialog의 backdrop-filter 끔 → 60fps.
- pixel-scale.js: sharp-bilinear의 마지막 확대는 imageSmoothingQuality 'low'(HD 줄이기만 'high'). markDynamic(img)/touch(img): 매 프레임 바뀌는 캔버스는 키 캐시 대신 판 번호로 작업 캔버스 재사용(예전엔 카메라가 멈추면 물결이 굳음).
- hunt-liquid.js: 물결 작업 그림 초당 24번 갱신, 물 자리(첫 프레임 불투명 사각형)만 그림. 사냥 DPR2 24 → 40fps.
- 측정 도구는 /tmp에만 있음(저장소 밖). 재측정하려면 playwright로 rAF 간격·CDP Performance.getMetrics를 보면 됨.

## 2026-12-26 Claude (0.53.0 용량 초과 안내·서비스 워커)
- game.js render: usedCapacity > capacity면 #capacity-warning 띠(배틀·사냥·케이지 편집 중엔 숨김) + 용량 칸 .cap-over + 토스트 1회(capacityWarned). 띠의 놓아주기 단추 → releaseMenu.
- web/sw.js 추가, game.js 끝에서 http(s)일 때만 register('sw.js'). 테스트 tests/service-worker.test.cjs(vm으로 불러 strategyFor·sameFileOtherVersion 검사).
- 주의: ?v= 없는 파일(그림 PNG 등)은 보관본이 먼저 나가므로 새 배포 뒤 두 번째 접속에 바뀐다. 즉시 바꿔야 하면 주소에 ?v=를 붙이거나 sw.js의 CACHE('champ-v1')를 올린다.

## 2026-12-26 Claude (0.54.0 잡아 온 디지몬 이름 짓기·배포 축소)
- game.js: renameMenu(target, {caught, left}) — 사냥 결과 이름 창. endHunt에서 hunt.caught 중 kind≠'released'이고 nick 없는 cardUid를 pendingNames에 넣고, frame()이 askCaughtName()으로 한가할 때(창·메일·하루 마감·진화 연출·케이지 편집 없음) 하나씩 연다. #modal이 열려 있으면 기존 규칙대로 시계 정지.
- 배포: .github/workflows/deploy.yml이 web → _site 복사 후 node tools/minify_web.mjs _site (rolldown/experimental minifySync, lightningcss). 저장소 web/은 그대로이니 평소처럼 web/을 고치면 된다. _site/는 .gitignore.
- 측정(로컬): 첫 화면까지 받는 스크립트·CSS 2.9MB → 2.1MB(gzip 705KB → 488KB). 스크립트 실행은 CPU 4배 느리게 해도 첫 화면까지 약 2초라 병목이 아님. 사육장 진입 때 추가로 받는 건 디지몬 그림 몇 장뿐.

## 2026-12-26 Claude (0.54.1 30마리 사육장 최적화)
- 측정 방법: /tmp 헤드리스 도구(저장소 밖) — 30마리 저장 주입, CPU 4배 제한(CDP Emulation.setCPUThrottlingRate), 먹이 8개를 놓아 모이게 한 뒤 CPU 프로파일.
- pixel-scale.js rect(el): getBoundingClientRect 캐시(ResizeObserver·resize·scroll·visualViewport 때 무효, 0.25초 만료). fit()과 hd-text textBounds·부모 위치가 사용. hd-text는 clientLeft·scrollLeft도 위치가 바뀔 때만 읽음.
- hd-text.js: font() 결과 Map 기억, fillText 기록 때 배열 없이 스타일 복사, end()에서 앞 글자와 같은 스타일·글꼴이면 다시 넣지 않음.
- game.js: sprite()는 save/restore 대신 translate/scale 되돌리기. $('#id')는 요소를 기억(문서에서 빠지면 다시 찾음). 시간 흐름 persist는 5초에 한 번(TICK_PERSIST_MS), visibilitychange 숨김·pagehide 때 즉시.
- cage-editor.js drawBackdrop: 캐시 키를 JSON 대신 문자열 이어 붙이기.
- frame()을 vm으로 돌리는 테스트(training-float)에 tickPersistAt·tickPersistDirty·TICK_PERSIST_MS 가짜 값 추가.

## 2026-12-26 Claude (0.54.2 HD 시트 크기 맞춤 캐시)
- pixel-scale.js draw()의 'smooth'(HD) 경로: downscaledHD(img,조각,W,H)로 실제 픽셀 크기 캔버스를 만들어 두고 imageSmoothingQuality 'low'로 붙임. 같은 이미지가 같은 크기로 두 번 이어 요청될 때만 생성(hdLastSize), 픽셀 합 상한 16e6, 1초에 40장 넘게 밀려나면 2초 동안 캐시 쉼. PixelScale.hdStats()로 상태 확인 가능.
- 처음엔 줄일 때만 캐시했는데 화면 배율 2 이상에서는 HD도 키워 그려서 캐시가 0장이었음 → 줄이기·키우기 모두로 바꿈.
- 검토했지만 하지 않은 것: 배틀 스프라이트 ImageBitmap 변환(측정상 이득 없음), 사냥 지도·물 붙이기(헤드리스 소프트웨어 합성 비용이 대부분, 실제 기기는 GPU).

## 2026-12-26 Claude (0.55.0 달리기 시설 훈련 1회)
- 피드백 '초원 케이지만 훈련이 오래 걸림': 헤드리스로 초원·운동장·해변·경기장에 같은 종을 넣어 재 보니 모두 9.4~9.9초(같은 동작표 [[3,180]] × 3회). 시설별 계산: 달리기 4곳 9.6초, 연구소 6.1, 도장 4.0, 나머지 1.9~3.6초.
- 형규 결정: 달리기 시설만 1회. animation.js trainingClip에서 phases가 '고정 시간이 있는 이동 동작 하나'(runOnce)면 repeats=1, 아니면 3. 고산 계열은 기존 mountainTrainingClip(3회) 그대로.
- 측정 후: 네 곳 모두 2.9초에 trainDone. tests/animation.test.cjs 달리기 시설 기대값 수정.

## 2026-12-26 Claude (0.55.1 연구소 훈련 1회)
- 형규 지정: 연구소도 한 번만. animation.js ONCE_FACILITIES(시설 번호 6)를 runOnce와 함께 repeats=1로. 6.1초 → 1.83초. 미리보기·튜토리얼·design.md 문구에 연구소 추가.

## 2026-12-26 Claude (0.55.2 배틀 효과 그림 조각 캐시)
- 측정: 배틀 캔버스(#arena 416×272) 메서드를 감싸 시간 측정 → translate 2240회에 380ms, 큰 값은 전부 fx3d.png drawImage 직후. fx3d.png 2048×4973(약 41MB 해독)이 해독 캐시·휴대폰 GPU 한계(한 변 4096)를 넘음. effects.png도 7552×55.
- battle-effects.js: slice(img,sx,sy,sw,sh)로 칸을 작은 캔버스에 한 번 잘라 WeakMap(그림)→Map(좌표) 캐시, drawCell이 사용(cell()·타격광). document 없으면 기존 원본 그리기(테스트 좌표 검사 유지). sliceStats()로 칸 수 확인(배틀 중 고리 256칸에서 멈춤).
- game.js: mediaMatches(q) — matchMedia 조건 객체 기억. 배틀 HUD split만 바꿈(빈사 표식은 드물어 그대로). tests/battle-hud.test.cjs의 matchMedia 흉내를 값이 갱신되는 객체로.
- 검토만: 배틀 디지몬 그림은 캔버스가 작아(416×272) 그리기 자체가 프레임당 0.1ms 미만, 손댈 필요 없음.

## 2026-12-27 Claude (0.56.0 먹이 걷기 속도·상점 개수 조절)
- 피드백 정리(형규 결정): 먹이 걷기 더 빠르게, 상점 1·5·10·원하는 개수. 한곳 계속 훈련은 지쳐 쓰러짐·페널티 위험으로 하지 않음. 빠른 디지에그화·회복도 게임 속도 때문에 하지 않음.
- core farm-behavior.ts FARM_FOOD_WALK_MULT=2.5(farmWalkSpeed toFood일 때만). game.js approachFood 기본값도 이 상수.
- core care.ts shopMaxBuy(save,item)·buyMany(save,item,count). shop-view.js shopBuyLabel·shopDetailHtml(…, qty) — .shop-qty 단추/입력. game.js wireBuy에서 setQty로 최대에 맞추고 Enter로 구매. 상점을 새로 열거나 다른 상품을 고르면 개수 1.
- 케이지 효과 창 개선(로드맵 79)은 형규 답을 못 받아 이번 배포에서 뺐다: Claude 작업 환경의 git stash 'cage-effect-window (형규 검토 대기)'. 승인되면 pop 후 배포.

## 2026-12-28 Claude (0.57.0 도감 네 쪽)
- 형규 지적: 원작 도감은 스테이터스·프로필·필살기·진화형태인데 웹판은 스테이터스·필살기 이름뿐. overlay9_16을 읽어 쪽마다 내용을 확인(docs/design.md '도감 네 쪽').
- 형규 결정: 원작판(원작 글 사용), 원작에 적히지 않은 것(기술 위력·TP, 사냥 지역, 능력치, 용량·시대)은 빼기, 진화형태는 나무 모양.
- tools/extract_dex_text.py(원본 root에서 db_txt_list 뽑기) → web/assets/dex-text.js(window.DEX_TEXT), index.html에서 dex-view.js 앞에 불러옴. 원본을 다시 뽑을 때만 도구를 돌린다.
- web/dex-view.js tabBody(status/profile/skill/evo), game.js dexMenu(selectedNo, tab=dexTab) — 탭 단추 data-dex-tab, 진화형태 카드 data-dex-go.
- 아직 보관 중: 케이지 효과 창 개선(git stash 'cage-effect-window (형규 검토 대기)').

## 2026-12-28 Claude (0.57.1 도감 그림 칸 키우기)
- dex-view.js STAGE=[354,183,4.5], 이름 띠에 No.번호. CSS .dex-detail-tabs 한 줄 배치(그림 칸 384×288, 좁은 화면 zoom .72). 진화형태 미등록 카드 data-dex-unknown → game.js 토스트. 이동(data-dex-go)은 0.57.0부터 있었고 헤드리스로 메탈그레이몬→그레이몬→아구몬 이동 확인.

## 2026-12-28 Claude (0.57.2 도감 진화형태 = 진화 후)
- 정정: arm9 0x20DF528은 '진화 후' 목록이다(0x2097EC4가 롬 기록 0x20A1378~를 종마다 12바이트로 복사, 목록 항목 60바이트의 첫 4바이트 = 진화할 종 코드). 즈루몬 → 카프리몬·퍼그몬·모티몬으로 확인. care.ts preEvolutions 주석이 '진화 전 목록'이라고 잘못 적혀 있었다(함수 동작은 역방향이라 맞음).
- dex-view.js 진화형태: info.next + 조그레스 결과(.dex-jog-tag). 테스트 갱신.

## 2026-12-28 Claude (0.57.3 도감 조그레스 재료 표시)
- dex-view.js card(id,root,mini) 작은 카드 추가. 진화 가지 li.jog에 .dex-jog-need(짝 카드), info.jogressFrom이 있으면 .dex-jog-from(재료+재료→결과). 테스트 dex-view.test.cjs 갱신.

## 2026-12-28 Claude (0.57.4 추가 디지몬 도감 프로필)
- added-digimon.json 각 종 profile(공식 도감 참고, 새로 쓴 글). data.ts AddedDigimon.profile, dex-detail addedProfile, dex-view 프로필 쪽. 새 종을 추가하면 profile도 함께 넣는다(core 테스트가 모든 추가종에 프로필을 요구).

## 2026-12-28 Claude (0.57.5 · 0.58.0)
- 0.57.5: 추가 디지몬 프로필 아래 안내 문구 없앰(형규: 실제 게임엔 안 보이게).
- 0.58.0: hunt.ts ADDED_SPAWN_ACCEPT=2/3 — rollHuntSpawns가 사냥마다 추가종을 2/3 확률로 출현 목록에 넣음, pickWild는 가중치×2/3(연속 난수로 바꿈, 정수 가중치 결과는 같음). habitats.txt: 도도몬 드묾, 스팅몬·주엘비몬 줄 삭제. 참고: 실제 출현률은 칸 겹침 금지·무리 규칙 때문에 단순 가중치 계산보다 높다(모의 실험으로 확인).

## 2026-12-28 Claude (0.59.0 시계 원작 속도)
- data.ts MINUTES_PER_SECOND = 10/4 (원작 400ms/분, arm9 0x0207AE48·시간 표 0x020C7F6C +0x10 = 400 확인). 사육 단계는 0.8초마다 2분. 튜토리얼·README 글, training-float 시계 테스트 갱신. 훈련 연출은 현실 초 기준이라 영향 없음. 하루 마감 23:00은 그대로(원작 22:00, 바꿀지는 형규 결정).

## 2026-12-28 Claude (0.60.0 하루 마감 22시 · 그림 정리)
- DAY_END_HOUR 22 (원본). napBlocked는 DAY_END_MINUTE 기준이라 21:30~21:59로 자동. 튜토리얼·환영 메일·사냥 종료 글 22시.
- 지운 그림 목록은 커밋 메시지·roadmap 189. tools/prepare_cage_art.py·prepare_cage_scenes.py·unify_cage_fences.py·prepare_reviewed_art.py는 지운 중간 그림(polished/CNN 등)을 입력으로 쓰던 지난 작업용이라 다시 돌리려면 git 이력에서 꺼내야 한다. docs/cage-art-refresh.json·cage-fence-audit.json·cage-scene-audit.json도 이력으로만 남김.

## 2026-12-28 Claude (0.60.3 · 0.61.0)
- 0.60.3: 가로 폰 머리 띠(다음 날·소지금 flex:none, 띠만 밀기), 진화·타이틀·일지 쪽에서 디지몬 그림·체력 숨김.
- 0.61.0: titles.ts seasonSchedule + 테스트, game.js 타이틀 쪽 스케줄(schedSeason, #sched-season ◀▶), 진화 막힘 글, 가로 폰 정보 칸 CSS(partner-tabs 가로, evo-row 그림 숨김).

## 2026-12-29 Claude (타이틀 스케줄 설명 펼치기)
- tools/extract_title_text.py(원작 txt_list → web/assets/title-text.js, 이름으로 짝지음 — titles.txt 12·51 번호가 원작 이름 순서와 다름). game.js titleDetailHtml·schedOpen, #schedule 클릭(체크 단추 제외)·Enter로 펼침. tests/title-text.test.cjs.


## 2026-12-29 Claude (0.63.0 유대 표시)
- 디지몬 정보 칸에 유대(0~100) 칩 추가, 50 이상 초록(.mood-chip.good). 칩 최소 폭 64→54px로 5칸 한 줄.
- 가이드(tutorial.js) 유대 항목에 오르내리는 값(훈련 +1, 치료 +2, 조건 진화 +10, 쓰다듬기 6분 +1, 배틀 승리, 부상·스트레스 병 −5, 빈사 −1)과 수명 연장 조건, 동거 12시간 정산을 적음.

## 2026-12-29 Claude (0.64.0 유대 하트 · 약 구별)
- 0.63.0 유대 칩을 빼고 이름 옆 #bond-btn(하트 SVG) + #bond-pop(수치·막대·50 기준선·연장 안내). 바깥을 누르면 닫힘, 고른 디지몬이 바뀌면 닫힘(bondOpenUid).
- shop-view.js USE_TAG: medicine=병 치료(보라), salve=부상 치료(주황), 목록에 도구 줄 그림(tool_shot/tool_heal). 설명에 듣지 않는 경우도 적음.
- 0.64.1: shop-view.js rowIcon/fitShopRowIcons — 모든 상품 줄 앞 24px 그림(육성 용품은 도구 줄 그림, 나머지는 shopItemInfo의 원작 상점 그림을 잘라 맞춤). game.js shopMenu에서 호출.

## 2026-12-29 Claude (0.65.0 홈 화면 설치)
- web/manifest.webmanifest + assets/app/icon-192·512·maskable-512·apple-touch-icon·favicon-32. index.html에 manifest·apple 메타. 크롬 CDP로 설치 가능(installabilityErrors 없음), 서비스 워커 등록 확인.
- 가이드 app 항목: 안드로이드·아이폰 설치 방법, 아이폰은 사파리와 저장 공간이 따로라 계정 로그인·기록 백업으로 옮기라는 안내.
- 남은 확인: 아이폰 홈 화면 앱에서 구글 로그인(GIS) 동작은 실기기로 봐야 함.

## 2026-12-29 Claude (0.66.0 진화 조건 가리기 임시 옵션)
- game.js evoHidden()/syncEvoToggle(), 옵션 창 [data-evo-hide-toggle]. 이 기기 localStorage champion-hide-evo. 저장 형식(champion-web-v2)은 그대로.
- 0.66.1: 진화 칸 그림을 dexPortraitHtml fit [80,64,2]로(EVO_FIT). 가로 휴대폰은 예전처럼 그림 숨김(.dex-fit 포함).
- 0.67.0: askEvoHideOnce — 튜토리얼 offerOnce처럼 한 번 묻기. 키 champion-hide-evo-asked. 바쁘면(창·메일·타이틀·튜토리얼 진행) 2초마다 최대 10분 기다림.
- 0.67.1: 도전 메일·매입 제안·조그레스 창의 단추를 .tbtn small yellow/blue(.tbtn-row)로 통일. 예전에는 기본 단추라 거절이 흰색이었다.

## 2026-12-29 Claude (0.68.0 개체값 폭 90~110%)
- stats.ts potentialCap: max × (0.9 + 0.2p), POTENTIAL_MIN −0.1. bestCap(max,k)=잠재력 1. digimonBounds 최대는 종 최소 아래로 안 내려감.
- 낮은 개체가 예전에 키운 값 보존: 훈련은 원래 범위 밖 값 보존, upgradeSave 조그레스 자르기 clampToOriginal(d,true)는 잠재력 1 최대값까지, cloud-save.js 검사도 잠재력 1 최대값.
- 통신 대전 서버 상한·NPC는 그대로(위쪽 끝 110% 변화 없음).

## 2026-12-29 Claude (0.69.0 화면 정리)
- index.html: .dock .actions에 배틀·사냥·상점·#more-btn, #more-menu(도감·테이머 정보·#more-cage·메일함·가이드). 머리말 #mailbox 삭제. 이름 줄에 #release-btn. aside에 #side-resizer.
- game.js: 메뉴 열고 닫기(바깥 클릭·Esc), #more-cage → #edit-cages 클릭, 해금 칸이 있으면 .has-news. 놓아주기 경고 창(#confirm-release, 닫기 단추 = 그만둔다). 도구 줄 data-tool=cage와 클릭 처리 삭제(숫자 키 1~7). initSideResizer(SIDE_MIN 300). [ ] 키 디지몬 전환. 정보 줄 순서·육성 삭제·케이지 칸 수는 cageEditing일 때만. 테이머 정보 달성률 칸 y 26·48·70·113·135 높이 12.
- 튜토리얼 케이지·메일함 단계는 #more-btn을 짚는다(tests/tutorial.test.cjs 갱신).

## 2026-12-29 Claude (0.70.0 밤 나이·7시 시작·프리 배틀 경기장)
- care.ts endDay: 알이 아닌 디지몬 stageAge += NIGHT_AGE_TICKS(270). data.ts START_CLOCK = 7×60.
- battle-entry.js 로비: 프리 배틀이면 경기장 버튼(무작위 + BATTLE_MAPS 11곳), localStorage champion-free-map, prepared.map을 바꿔 lobbyStep 다시 그림.
- 배틀 시작·끝 연출·팀 이름은 0.71.0에서 main에 합쳐 배포(형규 지정).
## 2026-12-29 Claude (0.70.0 배틀 시작·끝 연출)
- web/battle-intro.js: createBattleIntro(시간표·소환·카메라·중계·전광판), createBattleOutro(FINISH!/TIME UP! → WIN!/LOSE!, 끝 중계). 시간은 원본 프레임.
- game.js startBattle에서 battle.teams·battle.intro를 만들고, battleTick은 FIGHT! 전까지 전투 틱을 멈춘다. finishReady 뒤 battle.outro가 끝나면 finishBattle. drawArena: 시작 카메라(battle.introCam), 소환 전 개체 숨김, drawIntroPopups, drawBattleBoard.
- 중계 줄은 #battle-announce에 보인다(battle.tickerKey가 있는 동안 battleLog는 기록만 쌓음). #battle-skip 단추·경기장 클릭으로 건너뛰기. 옵션 data-battle-intro-toggle(champion-battle-intro = short).
- 자료 다시 만들기: common/e003_battle_popup 셀 0~6을 box(-16,-29,32,37)로, battle/obj_battle 셀 0을 아래에 붙여 assets/battle/intro.png. 점 글씨 53×9는 overlay9_19 주소에서 읽음(docs/design.md 표).

## 2026-12-30 Claude (0.74.0 일반 공격 판정 상자 · 조그레스 유대 90)
- tools/extract_battle_hitboxes.py [root]: 원본 digimon/*_main.ncer 셀 경계 사각형(+8 maxX, +0xA maxY, +0xC minX, +0xE minY)을 (cx, 발끝) 기준으로 옮겨 src/data/battle-hitboxes.json에 c(칸 상자)·hit(일반 공격 때리는 칸)·s(배틀 동작의 칸·틱)로 저장. 추가 종(hdOnly)은 HD 그림 상자 + 원작 여유분 가운데값(pad). 원본 NCER은 형규 PC root/digimon에서 받는다(저장소에 올리지 않음).
- battle.ts: poseBox(반응·공격 동작 u.pose·상태이상·걷기 u.moving·대기), attackBox(폭/4 앞으로, 위아래 높이/8 — 0x21210D4~), hitBody, rectsTouch(0x211F16C), meleeTargets(닿는 상대 모두, 없으면 'swing' 이벤트). 직선 탄 moveShots도 hitBody와 탄 원본 상자(halfO)로 판정. 예전 bodyBox(대기 도트 상자 × 화면 배율)는 지움.
- game.js: 'swing' 이벤트는 일반 공격 동작만 재생하고 기록에 '(빗나감)'.
- jogress.ts: JOGRESS_BOND = 90, jogressPairs의 blocked 'bond'와 bond 값. game.js 진화 탭에 '둘 다 유대 90 이상' 줄, 부족하면 한 번 알림.

## 2026-12-30 Claude (내성 진화 조건 엔진)
- 형규 지정: 진화표보다 엔진을 먼저. `Digimon.resistTrained`(이번 세대 훈련으로 실제 바뀐 내성, 막혀서 안 오른 몫 제외, 깎이면 줄어듦), 진화·조그레스·디지에그화 때 없앰. 조건 문법 `열내성20`·`추위내성10`(cond.resist). 진화표에는 아직 쓰지 않음(roadmap 67).
- 진화 갈래 제안은 Figma 보드 https://www.figma.com/design/MoEsIYhts5OiBdoLJvJoB6 (저장소 밖, 형규 검토 대기).

## 2026-12-30 Claude (0.75.0 배틀 조건·수명 연장)
- 형규 지정: 진화 배틀 조건을 세대별로 더한다(유년기Ⅱ +2·성장기 +5·성숙기 +10·완전체 +18). 진화표는 원작 값 그대로 두고 data.ts build에서 WEB_BATTLE_BONUS를 더한다.
- 수명 연장: 유대 70 + 세대별 배틀(성장기 11·성숙기 20·완전체 36). care.ts canExtendByBond, EXTEND_BATTLES. 테스트의 배틀 수도 같이 올렸다.
- 패치 글 강조: **핵심 단어**는 노란색, !!주의!!는 붉은색(game.js patchItemHtml, championship.css .pn-key/.pn-warn).
- 진화 갈래 개편 제안은 비교 페이지(https://claude.ai/artifact/Xjy7JKSuZUD2XRsi9xXqB9)와 Figma 보드에 있고 아직 게임에 넣지 않았다.

## 2027-01-01 Claude (0.76.0 상대 연차 상승)
- src/core/foe-growth.ts: FOE_GROWTH(%p/단계), FOE_OVER_RATE 0.5, growFoes·freeGrowthSteps·titleGrowthSteps. 적용은 web/game.js prepareBattle(프리·타이틀만, 도전장·챔피언십 제외).
- 저장 칸 titleYears(처음 딴 해)·championYears(본선 우승한 해). upgradeSave가 옛 저장을 지금 해로 채운다.
- 챔피언십은 championship-growth.ts: championshipLineup(id, round, level, rng)이 로비용 members와 foes를 함께 돌려준다. level = championshipLevel(save)(올해 전 우승한 해의 수). 팀 번호별 진화 대상은 CHAMP_EVOLUTIONS.
- 우승 보상 champion-reward.ts: championBonusPercent(save)를 entrantOf·effectiveStats·linkOwnEntrant·encodeLinkTeam·applyBattleResult(opts.tamerPercent)에 넘긴다. 지금은 등록 보상까지 더한 tamerBonusPercent(save)(registry.ts)를 넘긴다. 개체값 올리기 창은 game.js potentialPickMenu, 쓴 횟수는 save.championPicks.
- 디지몬 등록 registry.ts: save.registry(종 → 등록한 때). 용량은 capacityOf, 상금은 prizeBonus로 더한다. 메뉴는 #more-registry(본선 우승 뒤에만 보임).
- 2027-01-02 통합 배포에 포함.
## 2027-01-01 Claude (0.75.1 케이지 효과 창)
- 보관하던 케이지 효과 창 개선(로드맵 79)을 0.75.0 위에 올려 배포. game.js trainingMenu, championship.css .cfx*. 규칙·수치 변화 없음.

## 2027-01-01 Claude (0.76.0 디지몬 등록 화면)
- game.js registryMenu는 registry-view.js의 registryViewHtml을 그리고 단추만 잇는다. 탭·거르기 선택은 registryTab·registryFilter에 남긴다.
- 이메일 인증 대기 화면 문제는 형규가 해결되었다고 확인(codex/email-verification-review는 배포 대기에서 제외). 추가 디지몬 98종은 제작 중이라 배포하지 않는다.

## 2027-01-02 Codex (0.76.0 통합)
- 진화표 596갈래, 궁극체 수명 80% 직접 디지에그화, 상대 성장, 우승 보상과 디지몬 등록을 합쳤다. 개체별로 진화 이후 배틀 안내를 갱신한다.
- 이후 작업은 이 통합본을 기준으로 한다.

## 2027-01-02 Claude (0.76.1 타이틀 메달 화면)
- 원작 데이터베이스의 메달 보기 화면(overlay9_16)을 옮겨 0.76.0 통합본 위에 배포. 메뉴 → 타이틀 메달. 근거와 웹판에서 더한 점은 docs/design.md '타이틀 메달 보기 화면'.

## 2027-01-02 Claude (0.76.2 윙드라몬 진화 조건)
- evolutions.txt의 지오그레이몬·엑스브이몬 → 윙드라몬을 용40+백신30+배틀10으로 올림. 프로젝트 문서 evolution-v8.md의 표는 이 두 줄이 옛 값이다.

## 2027-01-02 Claude (0.77.0 우승 축하 화면·연습 배틀·테이머 이름·진화 힌트, 배포)
- 형규 지정. 챔피언십 우승 화면(web/winner-scene.js), 연습 배틀(core practice.ts, 기록 안 남김), 테이머 이름·변경권 1장(core setTamerName, 옵션 → 테이머 정보), 진화 예고와 궁극체 힌트 편지(진화 조건 가림을 켠 때만, 글은 지금 진화표에서 만듦). 근거는 docs/design.md의 같은 제목.
- 저장에 tamerName·tamerRenames가 더해졌다(없으면 화면이 한 번 묻는다).

## 2027-01-02 Claude (0.77.1 테이머 코드·친구·친선 배틀)
- web/tamer-net.js(통신)·web/friends-view.js(화면)·firebase/firestore.rules(새 문서 5종). 설명은 docs/cloud-save.md '테이머 코드·친구'.
- **운영 규칙 게시는 형규가 콘솔에서 해야 한다.** 게시 전에는 친구 화면만 '준비 중'. 에뮬레이터가 되는 환경이면 firebase/rules-test.cjs를 한 번 돌려 주세요(친구 부분을 더했지만 아직 실행해 보지 못함).
- 통신 대전 팀 코드는 이제 2마리도 읽고 만든다(LINK_TEAM_SIZES).

## 2027-01-02 Claude (0.77.2 진화 조건 가림: 색과 공개, 배포)
- 저장에 evoRoutes 추가(upgradeSave가 채움). explain의 Check에 mask·progress가 더해졌다.

## 2027-01-02 Claude (0.77.3 남은 날·배틀 결과 화면·사냥 화면 전환, 배포)
- core championshipCountdown, day-result-view.js. 배틀 결과는 web/battle-result-view.js(game.js showBattleResult), 사냥 전환은 web/hunt-transition.js(depart·huntTimeUp), 그림은 tools/extract_scene_fx.py. globe-icons.png는 이제 여덟 색이라 extract_hunt_globe.py가 만들지 않는다. 저장 형식은 그대로.

## 2027-01-02 Claude (0.78.0 튜토리얼 사냥·매치, 대회 이름 글자, 소리 점검, 배포)
- 연습 사냥 동안 game.js의 `save`는 연습용이다. 진짜 저장은 `huntPractice.save`에 있고 `writeLocal`이 막혀 있다. 사냥 코드에 저장을 더할 때 이 점을 지킨다.
- 단추 소리는 game-audio.js가 한곳에서 낸다(누른 단추가 제 소리를 안 냈으면 UI_SE_005_1). 새 단추에 따로 `play('menu')`를 달 필요가 없다. 돌아가는 단추는 `data-sound="back"`이나 `.entry-back`.
- 사냥터 지도가 17개가 됐다(00 = 튜토리얼). 사냥터 목록(FIELDS)은 그대로 16곳.

## 2027-01-02 Claude (0.78.1 튜토리얼 육성·케이지 정리, 배포)
- 튜토리얼 육성 동안 game.js의 `save`와 `view`는 모두 연습용이다. 진짜 것은 `huntPractice.save`·`huntPractice.view`에 있고 `writeLocal`이 막혀 있다(`huntPractice.raising`으로 구분).
- 말풍선·손가락은 tutorial-practice.js `createStage`를 사냥·육성이 함께 쓴다.
- 배치 종류 `field`(미니 운동장)는 없다. 옛 저장은 load()에서 `L.retireField`가 정리하고, 디지몬 자리는 사육장이 만들어진 뒤 `board.sendHome`이 정한다.

## 2027-01-02 Claude (0.78.2 포획 연출·배틀 기상 장면·육성 화면 폭)
- 사육장 캔버스의 논리 폭은 이제 960 고정이 아니다. 사육장 코드에서는 `board.view.w`를 쓴다(높이는 560 고정). 사냥 화면도 마찬가지로 `hunt.vw||960`을 쓴다(높이 560).
- 사냥 중 야생을 다시 만드는 코드가 없다(`hunt.respawn` 삭제). `hunt.flying`은 카드로 날아가는 중인 용량이다.
- 로프가 감기면 `freeForRope`가 수면·마비 등을 지운다. 묶인 동안에도 `stun`은 줄어든다.
- 일어난 배틀 디지몬은 `shoutUntil`까지 행동·피격이 없다(core `isShouting`). 상대를 고르거나 맞는 쪽을 찾는 새 코드는 이 값을 함께 봐야 한다.
- 먹이 자리는 `standable`한 곳만 쓴다. `food.roll`은 먹이가 안쪽으로 굴러가는 목표이며 저장되지 않는다(restoreFloorFood가 버림).
- 기상 대기 글은 없앴다. `battle.riseShot`(누구를 언제까지)과 `battle.riseCam`(카메라 자리)이 기상 장면을 맡는다.

## 2027-01-02 Claude (0.78.3 케이지 테두리 먹이 보강)
- 먹는 자리는 `seatInside`(먹는 동작 윤곽 전체)로 판단한다. `roughInside`(standable, 몸 85%)는 들어갈 곳이 없는 큰 디지몬의 대안이다.
- `eatOutline`은 종·좌우별로 한 번만 그려서 기억한다. 먹는 그림이나 사육장 배율(FARM_SCALE)을 바꾸면 자동으로 따라간다.
- 먹이를 새로 놓는 코드는 `foodSpotOk`(놓을 수 있는지)나 `nearestFoodSpot`(가까운 자리)를 거쳐야 한다.
- 굴릴 곳을 못 찾은 결과는 `rollMemo`에 남겨 디지몬이 24px 넘게 옮길 때까지 다시 찾지 않는다(프레임 비용 때문).

## 2027-01-02 Claude (0.78.4 상태 표시 그림, 문서 정리)
- `bubbleOf`는 이제 이모지가 아니라 `web/assets/ui`의 그림 이름을 돌려준다(`bubble_*`). 잠든 동안만 `'sleep'`이고 `drawSleep`이 원작 Zzz 세 장을 돌린다. 새 상태를 더하면 같은 이름의 PNG를 함께 넣는다(tests/status-bubbles.test.cjs가 파일이 있는지 본다).
- 똥·프로틴 말풍선은 원작에 없어 없앴다(형규 확인). 다시 넣지 않는다. 프로틴 효과는 능력치 창의 `.protein-boost` 줄이 대신 알린다(core `proteinBoost`).
- 할 일 목록은 docs/roadmap.md 맨 위 '지금 할 일' 표 하나로 모았다. 아래쪽 날짜별 기록의 '다음'·'후속'은 그때의 메모다.
- 문서와 코드가 달랐던 곳: 케이지 최대 칸은 28(형규 지정), 내성 진화 조건·디지몬 등록·조그레스·진화 조건 가림은 모두 배포됨.

## 2027-01-02 Claude (0.79.0 사육 용량·궁극체 이력·등록 조건)
- 능력치 보너스 %는 `ceilingBonusAmount` 한곳에서 디지에그화 + 궁극체 이력 + 테이머(챔피언십·등록)를 더한다. 새 보너스를 더하면 link-battle.ts의 상한도 함께 올린다.
- 진화로 몸을 바꾸는 새 코드는 `logMega`(또는 `withMega`)를 거쳐야 이력이 남는다. 진화 이벤트의 `mega`는 처음 거친 궁극체일 때 몇 종째인지다.
- 개체값 올리기는 `raisePotential`(챔피언십, 아무 디지몬)과 `raiseMegaPotential`(궁극체 이력, 그 디지몬만)로 횟수를 따로 센다.
- 등록 테스트나 화면 확인용 디지몬에는 `eggs: 1`이 필요하다.

## 2027-01-02 Claude (0.79.0 진화 루트 완성 문장)
- 진화 이벤트 배열에 `{ type: 'routes', species }`가 섞일 수 있다. uid가 없으니 이벤트를 도는 코드는 종류를 먼저 확인한다.
- 진화표에 새 갈래를 더하면 그 종은 다시 덜 채운 상태가 되지만 `routeMedals`의 문장은 남는다.
- 조그레스 조합을 더하면 재료 두 종의 루트도 늘어난다(`routeTargets`).
