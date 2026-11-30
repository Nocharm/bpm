---
description: main 머지 · 서비스 버전 올림 · 태그 · 배포 기록을 docs/deploy/release.md대로 진행한다.
---

`docs/deploy/release.md`를 끝까지 읽고, 사용자가 말한 일(main 머지 정리 커밋 · 버전 올림과 CHANGELOG · 태그 · 배포일 기록 중 하나)을 그 문서대로 한다.

- main 머지 · 태그 푸시는 사용자 승인을 받은 뒤에. 사내 GitLab push · 배포는 하지 않는다(사용자 몫).
- 이번 버전에 새 컬럼(`db.py` `_ADDED_COLUMNS`) · 사이드카 재생성처럼 배포 때 손이 가는 변경이 있으면 CHANGELOG 배포 메모에 굵게 적는다.

$ARGUMENTS
