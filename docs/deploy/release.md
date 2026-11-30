# 릴리스 절차 (main 머지 · 서비스 버전)

`/release`가 이 문서대로 진행한다. 원문은 `rules/common/git.md`에 있던 절을 그대로 옮겼다(2026-11-30, 매 세션 실리던 분량 줄이기). main 머지와 태그 푸시는 사용자 승인 뒤에, 사내 GitLab push와 배포는 사용자가 한다.

## On Main Merge — 서비스 버전

main에 머지할 때마다(dev → main fast-forward 포함) 서비스 버전을 올린다. 상단 바 서비스 이름 옆에 보이는 값이라, 운영 서버에 어느 빌드가 올라가 있는지 화면으로 확인하는 기준이 된다(사용자 지시 2026-10-21).

- **단일 소스**: `frontend/package.json` `version`(SemVer). `frontend/`에서 `npm version <minor|patch> --no-git-tag-version`으로 올린다(`package-lock.json`이 같이 바뀐다). 빌드 때 `next.config.ts` `env.BPM_APP_VERSION`으로 번들에 들어간다.
- **올림 규칙**: 사용자에게 보이는 기능·동작 변경이 있으면 MINOR, 버그 수정·문서·내부 변경만이면 PATCH. MAJOR는 사용자와 정한다.
- **같은 커밋에서**: 버전 올림과 루트 `CHANGELOG.md` 항목(날짜·범위·주요 변경·배포 메모·공지 링크)을 머지 정리 커밋에 담는다. 그 커밋에 annotated 태그 `vX.Y.Z`를 달고 태그까지 푸시한다(`git push origin vX.Y.Z`). 태그는 옮기거나 다시 달지 않는다. 고칠 것이 생기면 다음 PATCH로. 예외: 그 버전이 아직 운영에 배포되지 않았고 사용자가 같은 버전에 담으라고 하면 CHANGELOG 항목을 보강하고 태그를 새 커밋으로 옮긴다(`git tag -fa` + `git push -f origin vX.Y.Z`, 사용자 결정 2026-11-05 v1.5.0).
- **배포 기록**: 운영 서버에 올린 뒤 상단 바 버전으로 확인하고, `CHANGELOG.md` 해당 항목에 배포일을 적는다.
- main에 직접 들어가는 문서만의 커밋은 버전을 올리지 않아도 된다. 앱 동작이 바뀌는 커밋이 main에 단독으로 들어가면 PATCH를 올린다.
