# 계정 저장 (회원가입·로그인으로 다른 기기에서 이어 하기)

형규 결정 2026-12-19: 접속자 수에 쓰는 Firebase 프로젝트(`digimonchamp-online`, Spark 무료)에 계정 저장을 붙인다. 로그인은 이메일·비밀번호와 구글 계정 두 가지(구글 추가도 형규 결정, 같은 날).
검토 브랜치 `claude/cloud-save`. main 반영은 형규 승인 뒤.

## 플레이어가 보는 흐름

- 타이틀 메뉴의 **☁ 계정 저장**에서 **구글로 계속하기** 단추를 누르거나, 이메일·비밀번호(6자 이상)로 가입·로그인한다. 비밀번호 찾기 메일도 보낼 수 있다.
- 카카오톡 같은 앱 안 브라우저에서는 구글이 로그인을 막는다. 그때는 구글 단추 대신 '다른 브라우저로 열거나 이메일로 로그인' 안내가 보인다.
- 처음 가입하면 이 브라우저의 육성 기록을 계정에 올린다.
- 새 기기에서 로그인하면(그 기기에 기록이 없을 때) 계정 기록을 받아 바로 이어 한다.
- 로그인해 있으면 15분마다, 창을 숨기거나 닫을 때(1분 간격 이상), **지금 저장**을 누를 때 바뀐 기록만 올린다.
- 페이지를 열 때 한 번 맞춘다. 다른 기기에서 진행했고 이 기기는 그대로면 타이틀에서 계정 기록으로 바꾸고 다시 연다.
- 두 기기에서 따로 진행했으면 두 기록의 요약(디지몬 수·돈·타이틀·저장 시각)을 보여 주고 고르게 한다. 고르지 않은 기록은 백업 파일로 내려받는다.
- **계정 삭제**는 비밀번호를 한 번 더 넣으면(구글 계정은 확인만) 계정과 계정 기록을 지운다. 이 기기 기록은 남는다. 구글로 로그인한 지 오래됐으면 Firebase가 거절하니 다시 로그인한 뒤 지운다.
- 파일 백업(기록 백업)은 그대로 쓸 수 있다.

## 형규가 할 일 (Firebase 콘솔, 한 번만)

1. https://console.firebase.google.com → `digimonchamp-online` 프로젝트.
2. **빌드 → Authentication → 로그인 방법(Sign-in method) → 새 제공업체 추가 → 이메일/비밀번호 → 사용 설정**(첫 번째 스위치만. '이메일 링크'는 끈 채로) → 저장.
3. **Authentication → 설정 → 사용자 작업(User actions)** 에서 '이메일 열거 보호'가 켜져 있는지 본다(새 프로젝트는 기본으로 켜짐).
4. (권장) **Authentication → 템플릿 → 비밀번호 재설정** 메일의 언어(템플릿 언어)를 한국어로 바꾸고, 보내는 이름을 `디지몬 챔피언십 웹판` 등으로 바꾼다.
5. **Firestore Database → 규칙** 탭의 내용을 저장소의 `firebase/firestore.rules` 전체로 바꾸고 **게시**. (접속자 수 규칙도 함께 들어 있으니 전체를 붙여 넣는다)
6. (권장, 접속자 수 때 안 했다면) Google Cloud 콘솔 → API 및 서비스 → 사용자 인증 정보 → Browser key → 애플리케이션 제한 **웹사이트**에 `https://tom7418.github.io/*`.
7. Spark(무료) 요금제 그대로 둔다. Blaze로 올리지 않는다.

### 구글 로그인 (추가)

8. **Authentication → 로그인 방법 → 새 제공업체 추가 → Google → 사용 설정**, '프로젝트 지원 이메일'을 고르고 저장. 저장한 뒤 Google 줄을 다시 열어 **웹 SDK 구성**을 펼치면 나오는 **웹 클라이언트 ID**(`…apps.googleusercontent.com`)를 알려 준다. 비밀번호가 아니라 공개해도 되는 값이다(웹 클라이언트 '보안 비밀'은 알려 주지 않는다).
9. **Authentication → 설정 → 승인된 도메인 → 도메인 추가**: `tom7418.github.io`.
10. Google Cloud 콘솔(https://console.cloud.google.com, 프로젝트 `digimonchamp-online`) → **API 및 서비스 → 사용자 인증 정보** → OAuth 2.0 클라이언트 ID의 `Web client (auto created by Google Service)` → **승인된 자바스크립트 원본**에 `https://tom7418.github.io` 추가 → 저장. (반영까지 몇 분 걸릴 수 있다)
11. 같은 곳 **Google 인증 플랫폼(OAuth 동의 화면)**: 앱 이름(예: `디지몬 챔피언십 웹판`)과 지원 이메일을 확인하고, **대상(Audience)** 이 '테스트'면 **앱 게시**를 누른다. 테스트 상태로 두면 등록한 테스트 사용자만 로그인된다. 이메일·이름만 받는 기본 권한이라 구글 심사는 필요 없다.

1~5(이메일)와 8~11(구글)을 마치면 알려 준다. Claude가 `web/online-config.js`의 `GOOGLE_CLIENT_ID`에 8번 값을 넣는다. 그다음 Claude가 main에 올리고 배포된 사이트에서 가입·저장·다른 기기 불러오기를 확인한다.

## 비용 (Spark 무료 한도)

| 무료 한도 | 계정 저장이 쓰는 양 |
|---|---|
| 이메일 로그인 | 무료(전화번호 로그인만 유료라 쓰지 않음) |
| 쓰기 20,000/일 (접속자 수와 나눠 씀) | 하루 2시간 하는 사람 1명에 약 10~12번. 접속자 수(약 5번)와 합쳐 하루 1,000명쯤까지 |
| 읽기 50,000/일 | 페이지 열 때·로그인할 때 1번씩 |
| 저장 용량 1GiB | 기록 1개가 압축해서 수~수십 KB |

한도를 넘으면 요금이 아니라 그날 요청만 거절된다. 게임은 이 기기에 계속 저장되고, 계정 창에 '오늘 무료 사용량이 다 찼습니다'가 뜬다.

## 구조

- `web/cloud-save.js` 통신·판단(화면 없음). SDK 없이 REST(Identity Toolkit, Firestore)만 쓴다.
  - 로그인 정보와 동기화 기준은 `localStorage`의 `champion-account-v1`(세이브 `champion-web-v2`·접속자 수 `champion-online-v1`와 별개, 기록 백업에 넣지 않음).
  - 올리는 내용은 기록 백업 파일과 같은 스냅샷 `data`(`champion-web-v2` + `champion-sound-v1`)를 gzip+base64로 줄인 문자열. 압축을 못 쓰는 브라우저는 JSON 그대로.
  - 지문(hash)은 저장 시각(`lastSavedAt`)을 뺀 기록으로 만든다(열기만 해도 바뀌는 값이라).
  - `decide()`: 마지막으로 맞춘 계정 문서의 updateTime과 지문을 기준으로 none/same/upload/download/conflict.
  - 올릴 때 마지막 updateTime을 전제 조건으로 붙인다. 다른 기기가 그 사이 올렸으면 덮어쓰지 않고 충돌로 돌린다.
- `web/account-view.js` 타이틀 메뉴에 단추와 창을 스스로 만든다(index.html 마크업·style.css를 고치지 않음). 게임 중에 고를 일이 생기면 창을 화면 가운데에 띄운다.
- `web/game.js` `window.ChampSaveHooks`(persist, 기록 교체 전 덮어쓰기 막기, 페이지를 열 때 기록이 있었는지, 타이틀 열림)만 연다.
- 문서 `saves/{uid}`: `data`(문자열), `fmt`(gz64|json), `rev`(1부터 1씩), `hash`, `bytes`, `summary`{digimon, eggs, bits, titles}, `savedAt`(서버 시각).
- 규칙 `firebase/firestore.rules`: 이메일 또는 구글로 로그인한 본인만(익명 번호는 안 됨), 필드 고정, data 90만 자까지, rev는 1부터 하나씩, savedAt은 서버 시각, 20초 안 재기록 금지.
- 테스트 `tests/cloud-save.test.cjs`: 가짜 Firebase(규칙 포함)로 가입·올리기·다른 기기 받기·충돌·20초 제한·익명 차단·토큰 갱신·오류 문구·탈퇴·구글 로그인.

## 알아둘 것

- 이메일은 개인정보라 계정 창에 사용 목적(로그인·비밀번호 찾기)과 저장 위치(Google Firebase), 삭제 방법을 적어 두었다.
- 기록은 여전히 브라우저에서 만들어지므로 고쳐 쓴 기록을 올리는 것을 막지는 못한다. 지금은 순위표 같은 겨루기 기능이 없어 문제 삼지 않는다.
- 구글 로그인은 Google Identity Services 단추(스크립트 `https://accounts.google.com/gsi/client`, 계정 창을 열 때만 불러옴)가 준 ID 토큰을 Firebase `accounts:signInWithIdp`로 바꾼다. Firebase SDK는 쓰지 않는다. `GOOGLE_CLIENT_ID`가 null이면 단추를 숨긴다.
- 같은 이메일로 이메일·비밀번호 가입을 먼저 했으면 구글 로그인은 '이메일로 로그인해 주세요'로 막힌다(계정을 섞지 않음).
- 나중에 할 수 있는 것: 게임 화면 안 '지금 저장' 단추.
