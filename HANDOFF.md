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


## 2026-12-14 추가 종 동작 검토

잎새몬·데롱몬·추추몬은 5번과 포획 17번에서 발과 몸을 고정한 채 눈을 감는다. [대기와 눈 감기 비교](docs/young-blink-review.png). 토우몬·다이노몬·후디에몬은 별도 22칸 검토본으로 준비했다. 다음 단계는 자세 검토와 종 번호 확정이며 아머체는 마지막 순위다.

2026-12-14 후속 수정 — 잎새몬·데롱몬·추추몬의 5·17번 눈과 8번 기쁨을 PixelLab 정지 컷으로 수정했다. 다음 검토 대상은 7번 준비와 9번 기술 자세다.

### 2026-12-14 유년기 스프라이트 검토분 x017~x024

- 사용자 제공 후보 시트에서 치코몬·치비몬·츠부몬·우파몬·제리몬·구미몬·쟈리몬·기기몬 순으로 등록. 한글 이름은 종 자료 연결 전 검토용이다.
- 48×42, HD 192×168, 22칸. 공용 동작 40개, 식사 18·19와 포획 식사 20·21. PixelLab 수면·식사 시안을 바탕으로 한입과 씹기 입 모양을 분리했다.
- 그림과 초상·동작만 등록했다. 종 자료 담당자가 이름과 진화 경로를 확정하고 획득·도감·저장·배틀을 연결한 뒤 게임에서 확인한다. 기존 종과 원본 후보 파일은 유지했다.
