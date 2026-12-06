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

## 다음 할 일
- 최신 커밋 기준 게임 기능 및 HD 도트 스프라이트 작업 이어가기
