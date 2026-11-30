# Git Conventions

```
type(scope): English summary — 한국어 요약

# Types: feat, fix, docs, refactor, test, chore, perf
# Scope: optional, module or feature name
```

- 커밋 메시지는 **왜**를 적는다. 한 커밋에 한 가지. `git add <파일>`로 골라 담는다(`.` · `-A` 말고).
- 올린 커밋을 요청 없이 amend하지 않고, main에 강제 푸시하지 않는다.
- 커밋 · 푸시는 GitHub(`origin`)에만. 사내 GitLab push와 파이프라인 배포는 사용자가 한다(`docs/deploy/gitlab-runner.md`).

## 커밋 직전 (같은 커밋에 담는다)

1. **`PROGRESS.md`** — 무엇을 · 왜 바꿨는지 커밋당 1–3줄, 맥락 · 결정 위주(WHAT은 커밋 메시지). 같은 작업의 중간 단계 · 되돌린 시도는 요약으로 합친다.
2. **README** — 이번 커밋이 README가 설명하는 것(명령 · 구조 · 설정 · 사용법)을 바꿨을 때만 그 절을 고친다. 전수 점검은 `/sync-all`.
3. **진행 중인 트래커 md**(체크리스트 · 장부)가 있으면 해당 행을 같은 커밋에서.

브랜치를 dev/main에 합칠 때는 그 브랜치의 `PROGRESS.md` 항목을 목적 · 결과 · 주요 결정만 남긴 요약 하나로 합친다(머지 충돌도 이 요약으로 푼다).

## 서비스 버전 — main 머지마다

main에 머지할 때마다(dev → main fast-forward 포함) `frontend/package.json` `version`을 올리고(기능 · 동작 변경 MINOR, 버그 수정 · 내부 변경 PATCH, MAJOR는 사용자와), 루트 `CHANGELOG.md` 항목과 annotated 태그 `vX.Y.Z`를 같은 머지 정리 커밋에 담는다. 문서만의 커밋은 올리지 않아도 된다. 절차 · 예외(배포 전 재태그) · 배포 기록은 `/release`(`docs/deploy/release.md`).
