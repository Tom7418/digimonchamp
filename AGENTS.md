- 모든 설명, 진행 상황 보고, HANDOFF.md 기록은 반드시 한국어로 작성한다

# 작업 안내 (Codex · Claude Code 공용)

이 저장소는 NDS 「디지몬 챔피언십」(2008)의 시스템을 브라우저로 옮기는 비공식 비영리 팬게임이다.
Codex와 Claude Code가 번갈아 작업하므로 아래 규칙을 지킨다.

## 먼저 읽을 것
- `docs/roadmap.md` — 현재 진행 상태와 다음에 할 일 (작업을 마치면 갱신)
- `docs/roadmap.md`의 'GPT 담당: 그림 작업 메모' — 그림·애니메이션 작업 목록 (형규 지정: 그림은 GPT 담당)
- `docs/design.md` — 원작 규칙, 플레이 영상으로 확인한 값, 임시 값 표, 아직 없는 기능
- `README.md` — 실행·배포 방법과 파일 구조

## 구조
- `src/core/` 규칙 엔진 (TypeScript, 화면 코드 없음). 사육·진화·배틀·타이틀·상점·사냥 규칙은 여기에만 둔다.
- `src/data/evolutions.txt` 220여 종 진화표 (한 줄에 한 종, 조건 DSL)
- `web/` 실제 배포되는 화면 (빌드 없는 바닐라 JS)
  - `game.js` 화면 그리기·입력·저장. 규칙은 직접 계산하지 말고 `ChampCore`(web/core.js) 함수를 호출한다.
  - `core.js` `src/core` 빌드 결과. **직접 수정 금지** — `npm run build:core`로 다시 만든다.
  - `cage-layout.js`, `cage-editor.js` 육각 케이지 배치·편집
  - `assets/` 원본에서 변환한 스프라이트 (`tools/extract_sprites.py`)
- `src/scenes/` 예전 Phaser 화면. 배포하지 않으며 사냥(HuntScene) 이식 때 참고용.

## 작업 순서
1. 시작 전에 `git pull`로 최신 main을 받는다. 다른 도구가 같은 파일을 고치고 있을 수 있다.
2. 규칙을 바꾸면 `src/core`를 고치고 `tests/core.test.ts`에 테스트를 추가한 뒤 `npm run build:core`.
3. 확인: `npm test` (vitest + node:test), `npx tsc --noEmit`, `python tools/check_web.py`
4. 커밋 메시지는 한국어로, 무엇을 왜 바꿨는지 쓴다. main에 푸시하면 GitHub Actions가 테스트 → core.js 빌드 → Pages 배포를 한다.
5. 작업을 마치면 `docs/roadmap.md`의 상태와 다음 할 일을 갱신한다.
5-1. **패치 내역 (형규 지정 2026-12-16)**: `main`에 올릴 때마다 `web/patch-notes.js` 맨 위에 새 버전을 더하고 `web/index.html`의 `patch-notes.js?v=`를 그 버전으로 바꾼다. 정식 배포 전이므로 `0.x.y` — 기능 추가·규칙 변경이 있으면 가운데 자리(0.2.0), 버그 수정·작은 조정만이면 끝자리(0.1.1). 글은 플레이어가 읽는 말로(코드 주소·파일 이름 대신 게임에서 달라진 점) 쓴다. 문서만 바꾼 푸시는 새 버전 없이 올려도 된다. 커밋 메시지 첫 줄 앞에 `[0.x.y]`를 붙인다.
5-2. 배포 직전에도 `git fetch origin main`으로 원격 변경을 다시 확인한다. 같은 기능이나 패치 버전이 이미 올라왔으면 최신 main에 맞춰 중복을 제거하고 필요한 변경만 다시 검사한다. `node --test tests/patch-notes.test.cjs`로 버전 중복과 첫 화면의 버전 일치를 확인하고, 원격이 다시 바뀌면 강제 푸시하지 말고 재확인한다.
6. 원작 수치를 새로 확인했거나 임시 값을 정했으면 `docs/design.md` 표에 근거(영상·위키·임시)와 함께 적는다.
7. 능력치 곡선·종 자료를 바꿨으면 `npm run build:core` 뒤 `node tools/gen_stat_curves.cjs`로 `docs/stat-curves.md`(종별 성장 곡선 정리표)를 다시 만든다.

## 새 디지몬 추가 분담 (형규 지정 2026-11-29)
미완성 후보는 게임 폴더(`web/`) 밖에서 따로 검토한다. 승인받은 종만 종 자료·그림·동작·초상·판정표를 함께 등록한다.

원작에 없는 디지몬을 웹판에 추가할 때 나눠 맡는다. **먼저 `docs/new-digimon-guide.md`를 읽는다**(절차·참고 자료·HD 도트·프레임·종 자료를 한곳에 모음). 시트 형식·칸 배치·동작 번호·결과물 형식은 `docs/sprite-spec.md`(PC 없는 AI용 사양서).
- 그림은 PixelLab으로 만든다(형규 지정 2026-12-06, 유료 구독, Codex·Gemini MCP 연결). PixelLab 애니메이션 기능은 쓰지 않고 자세별 정지 그림만 만들어 동작 표는 직접 짠다. 이름은 나무위키 표기를 따른다. 참고 자료는 공식 도감만이 아니라 로컬 `digimon_sprites/sprites`, 각 게임 그림, 피규어 사진을 함께 본다. 새 디지몬은 원작 동작 시간을 지키는 안에서 칸을 늘려 더 부드럽게 만들어도 된다.
- 새 도트와 동작을 제작하거나 수정하면 테스트 후 GitHub 검토 브랜치에 푸시하고 브랜치와 커밋을 형규에게 공유한다. 추추몬 계열은 `codex/wormmon-line-review`를 쓴다. 형규가 철회를 요청하면 해당 변경을 되돌리는 커밋을 올린다. `main` 배포는 별도 승인을 받는다.
- 신규 디지몬과 기존 동작 수정에는 PixelLab을 적극 활용한다. 승인된 원화를 입력으로 삼아 표정과 자세를 작업하고, 게임에 넣을 컷은 앞뒤 프레임과 이어서 HD와 1배 크기로 확인한다. 눈과 입의 간격, 투명하게 뚫린 부분, 몸 밖에 떨어진 선도 살핀다.
- PixelLab에서는 자세별 정지 그림만 제작한다. 보행·공격의 중간 자세도 한 장씩 그리고 동작 표는 직접 짠다. 얼굴을 고칠 때는 눈·입 주변만 편집해 승인된 머리 윤곽과 색을 보존한다.
- Codex: 도트 그림과 동작. 논리 칸(64×45 등)의 4배 HD 스프라이트 시트와 seq_0~seq_39 동작 표(웹판 DIGIMON_ANIMATIONS 형식). 저장소에는 시트를 `web/assets/hd/xNNN_이름.png`로 넣고 `web/assets/added-sprites.js`의 ADDED 목록에 meta(name = 종 이름)와 clips를 한 줄 추가한다. 예: 엑스브이몬 x001_xvmon
- Claude: 디지몬 위키·도감·Digimon API 등을 참고해 진화 루트와 조건, 종족·속성·능력치, 기술 배치, 사냥·배틀 등장을 정한다. 종 자료는 `src/data/added-digimon.json`(원본 추출 파일 species.txt·battle-skills.json 등은 도구가 다시 만들므로 손대지 않는다), 진화는 `src/data/evolutions.txt` 끝의 '웹판 추가' 줄. 도감은 원본 216종 뒤 번호로 자동으로 붙는다
- 도트 그림은 'HD 도트' 규칙으로 그린다(형규 결정 2026-12-01, 예전 15색 규칙은 폐지): 원래 칸의 4배 시트를 `web/assets/hd/<시트 이름>.png`에 같은 칸 배치로 넣고 `web/assets/hd/hd-sprites.js`에 `HD_SPRITES['<시트 이름>'] = 4`를 더한다. 추가종의 1배 PNG는 만들지 않는다. HD를 수정하면 `python tools/build_hd_masks.py`로 판정표를 만들고 시트와 함께 커밋한다. 원작 216종과 알은 기존 1배 시트를 유지한다. 색 수·반투명 제한은 없고, 왼쪽을 보는 3/4 측면·왼쪽 위 빛·짙은 같은 계열 테두리·같은 세대 원작 크기 비율은 지킨다. 자세한 기준은 docs/roadmap.md 'HD 도트 기준', 검사는 tests/sprite-rules.test.cjs. 원작 216종 화질개선도 같은 방법으로 한 종씩 넣는다
- 추가 디지몬의 값은 원작 값이 아니므로 docs/design.md에 '웹판 추가'와 참고 출처를 함께 적는다. 위키 설명 글은 그대로 옮기지 않고 새로 쓴다.

## 규칙
- 원작에서 확인한 값과 임시로 정한 값을 섞지 말고 주석이나 문서에 구분해 둔다.
- 환경: Windows + VS Code 우선. PowerShell 명령은 Windows 문법으로 쓴다.
- 원본 게임 파일(ROM·SDAT 등)은 저장소에 올리지 않는다. 변환한 PNG와 음원(MP3, `web/assets/audio`, `tools/convert_sound_wav.py`)만 `web/assets`에 둔다. (형규 결정 2026-11-28: 변환 음원도 공개 웹판에 배포)
- 저장 형식(`localStorage` 키 `champion-web-v2`)을 바꾸면 기존 저장 데이터 이전 방법을 함께 만든다.
