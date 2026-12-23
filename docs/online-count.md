# 타이틀 접속자 수 설정 (Firebase Firestore, 무료)

타이틀 화면에 `최근 1시간 접속 n명`을 띄우는 웹판 기능이다(형규 결정 2026-12-01). 포켓몬 미궁탐험대(pmd-fan-web)와 같은 방식이다.

- 로그인한 사람이 30분마다 `presence/{계정 UID}` 문서에 서버 시각 하나를 남긴다(창이 보일 때만). (2026-12-24 형규 지정: 익명 로그인 폐지 — 그전에는 익명 번호)
- 타이틀이 보이는 동안 최근 61분 안에 기록한 문서 수를 집계 요청으로 센다(10분마다 다시 셈).
- 게임 로그인 계정(구글·메일 인증한 이메일, cloud-save.js)의 토큰을 쓴다. 로그인 전에는 기록·집계하지 않고 숫자를 숨긴다. 세이브·이메일은 보내지 않는다.
- 실시간 연결을 쓰지 않으므로 Realtime Database의 무료 동시 연결 100개 한도와 상관없다.

## 비용

Spark(무료) 요금제는 결제 수단을 등록하지 않는다. 한도를 넘으면 요금이 아니라 그날 요청이 거절되고, 게임은 숫자만 숨긴 채 그대로 돈다. **Blaze(종량제)로 올리지 않는다.**

| 무료 한도(하루) | 이 기능에서 쓰는 양 |
|---|---|
| 쓰기 20,000 | 방문 1번에 1, 계속 켜 두면 30분마다 1. 하루 2시간씩 1,000명이면 약 5,000 |
| 읽기 50,000 | 타이틀을 볼 때 1번, 10분마다 1번 (집계는 1,000명마다 읽기 1번) |

## 형규가 할 일 (한 번만)

1. https://console.firebase.google.com 에서 **프로젝트 만들기**. 이름 예: `digimonchamp-online`. Google 애널리틱스는 끈다.
2. (폐지) 예전에는 익명 로그인을 켰다. 지금은 **익명은 사용 중지**로 둔다(docs/cloud-save.md 14번).
3. **빌드 → Firestore Database → 데이터베이스 만들기**. Standard 버전, 위치 `asia-northeast3 (서울)`, **프로덕션 모드**로 만든다.
4. Firestore의 **규칙** 탭에 저장소의 `firebase/firestore.rules` 내용을 그대로 붙여 넣고 **게시**.
5. **프로젝트 개요 → 앱 추가 → 웹(</>)**. 앱 닉네임만 넣고(Hosting 체크 안 함) 등록하면 나오는 `firebaseConfig`에서 `apiKey`, `projectId` 두 값을 알려 준다.
   - apiKey는 비밀번호가 아니라 프로젝트 이름표라 공개 저장소에 올려도 된다. 접근은 4번 규칙이 막는다.
6. (권장) Google Cloud 콘솔 → API 및 서비스 → 사용자 인증 정보 → 방금 생긴 Browser key → 애플리케이션 제한 **웹사이트**에 `https://tom7418.github.io/*`를 넣어 다른 사이트에서 키를 쓰지 못하게 한다.

## Claude가 할 일 (값을 받은 뒤)

- `web/online-config.js`의 `window.ONLINE_CONFIG = null;`을 `{ apiKey: '...', projectId: '...' }`로 바꿔 푸시한다.
- 배포된 사이트에서 타이틀 숫자와 Firestore 콘솔의 `presence` 문서가 생기는지 확인한다.

## 파일

- `web/online-count.js` 기록·집계·표시 (REST만 사용, SDK 없음). 접속 번호와 토큰은 `localStorage`의 `champion-online-v1`에 둔다(세이브 `champion-web-v2`와 별개, 기록 백업에 포함하지 않음)
- `web/online-config.js` 설정 (null이면 기능 꺼짐)
- `firebase/firestore.rules` 보안 규칙: 로그인 계정(구글·인증한 이메일) 본인 문서에 서버 시각 `at` 하나만, 1분 안 재기록 금지, 나머지 컬렉션은 전부 막음
- `tests/online-count.test.cjs` 가짜 Firebase로 가입·기록 간격·집계·토큰 갱신·한도 초과 시 숨김을 확인
