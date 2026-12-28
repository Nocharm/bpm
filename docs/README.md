# BPM 문서 인덱스

프로젝트 문서를 카테고리별로 모아둔 목차. 저장소 개요는 루트 [`README.md`](../README.md), Claude 작업 지침은 [`CLAUDE.md`](../CLAUDE.md), 진행 로그는 [`PROGRESS.md`](../PROGRESS.md), 서비스 버전 기록은 [`CHANGELOG.md`](../CHANGELOG.md).

## 핵심 참조
- [`spec.md`](spec.md) — 기능 명세(데이터 모델·UX·구현 순서). **살아있는 명세**.

## 배포 · DB ([`deploy/`](deploy/))
- [`deploy/release.md`](deploy/release.md) — main 머지 · 서비스 버전 · 태그 · 배포 기록 절차(`/release`가 따른다).
- [`deploy/setup-once.md`](deploy/setup-once.md) — **초기 1회 셋업 모음**(스택 구축 1회 A절 · 릴리스 이후 1회 B절). 다른 배포 문서가 여기를 참조한다.
- [`deploy/gitlab-runner.md`](deploy/gitlab-runner.md) — **사내 GitLab Runner 배포 파이프라인**(운영 9900 ▶·개발 9901 자동, 러너 등록·GitLab 설정·배포 폴더·내부 대역 → `FORWARDED_ALLOW_IPS`·손으로 띄운 스택에서 넘어가기·롤백·비상 수동 경로·트러블슈팅).
- [`deploy/deploy.md`](deploy/deploy.md) — 서버 docker-compose 배포 절차(매 배포 반복분 — 포트·nginx 토폴로지·인증 모드·헬스체크·트러블슈팅·롤백).
- [`deploy/backup.md`](deploy/backup.md) — DB 자동 백업 정책(db-backup 사이드카, 일간 04:00 KST·14일 보존)·복구 런북.
- [`deploy/db-viewer-readonly.md`](deploy/db-viewer-readonly.md) — db-viewer(:6678) 읽기전용 조회 연결의 **서버 수작업분**(공유 브리지 `dbv-shared` 확인·`dbviewer_ro` 발급·소스 등록). compose 합류는 이미 반영돼 있다.
- [`deploy/db-migration-9910.md`](deploy/db-migration-9910.md) — 운영 DB 복사 → 개발 스택(9901, 옛 9910) 마이그레이션 절차.
- [`deploy/kb-embedding.md`](deploy/kb-embedding.md) — 지식기반(P2) 임베딩 설정(`EMBED_*`)·게시본 백필 절차.

## QA · 검증 ([`qa/`](qa/))
- [`qa/interview-import-field-map.md`](qa/interview-import-field-map.md) — 인터뷰 JSON 0.4/0.5 전달 스키마 필드 대조표(착지·무시·조용한 오변환·파일 거부 조건). 실파일 dry-run 리포트를 읽는 기준.
- [`qa/2026-08-20-field-promotion-qa.md`](qa/2026-08-20-field-promotion-qa.md) — 인터뷰 필드 승격 실브라우저 QA 29항목(스모크 `pw-smoke-field-promotion.mjs`가 항목 번호로 참조).
- [`qa/2026-09-fw-slot-governance-qa.md`](qa/2026-09-fw-slot-governance-qa.md) — 슬롯 거버넌스 기능·시나리오 QA (기능 26·시나리오 10·스모크 `pw-smoke-framework-slot.mjs`).
- [`qa/2026-10-19-system-review.md`](qa/2026-10-19-system-review.md) — 시스템 전체 시나리오 리뷰(9개 시나리오·실행 검증, P0 3·P1 14·P2 59·P3 10, 공통 원인·수정 트랙). 권장 순서 1~7단계 수정 완료(2026-10-21 main).

정리됨(2026-10-21, 기능 머지·검증 완료된 시점 기록 — git history에서 조회): `alarm-audit.md`(알림 전수 감사, 07-16) · `governance-ux-checklist.md`(거버넌스 UX 실검증, 08-14) · `io-linking-qa.md`(IO 연결 브라우저 QA, 08-21~23) · `node-spacing-qa.md`(height-shift 워스트 QA).

## 매뉴얼 ([`manual/`](manual/))
- 사용자 매뉴얼 — 일반([EN](manual/user-manual-general-en.md)·[KO](manual/user-manual-general-ko.md)) / 편집([EN](manual/user-manual-editing-en.md)·[KO](manual/user-manual-editing-ko.md))
- 관리자 매뉴얼 — [EN](manual/admin-manual-en.md)·[KO](manual/admin-manual-ko.md)
- 슬라이드 매뉴얼([`manual/slides/`](manual/slides/)) — 실화면 스크린샷이 담긴 PPT형 스탠드얼론 HTML(←/→ 이동)+PDF. 사용자([KO](manual/slides/bpm-manual-user-ko.html)·[EN](manual/slides/bpm-manual-user-en.html)) / 관리자([KO](manual/slides/bpm-manual-admin-ko.html)·[EN](manual/slides/bpm-manual-admin-en.html)) — md 매뉴얼이 원본이며 갱신 시 함께 재생성한다. PDF는 [`manual/slides/export-pdf.mjs`](manual/slides/export-pdf.mjs)(`frontend/`에서 실행, playwright-core + 시스템 Chrome, 슬라이드당 1페이지)로 뽑으며 **출력은 `frontend/public/manuals/`** — 앱이 `/manuals/<deck>.pdf`로 정적 서빙하고 매뉴얼 뷰어 "한눈에 보기" 메뉴에서 내려받는다(파일명 계약 `frontend/src/lib/manual-pdf.ts`). **덱은 카피 데이터 + 테마로 빌드한다**: 슬라이드 카피는 [`manual/slides/content/`](manual/slides/content/)(`user_ko`·`user_en`·`admin_ko`·`admin_en`, 포인트 = 리드+한 줄 설명, `<b>`=UI 요소 필·`<code>`=키), 스타일은 [`manual/slides/theme.css`](manual/slides/theme.css)(Pretendard Variable data URI 임베드·다크 챕터 구분·슬라이드별 푸터 페이지 번호), 빌더는 [`manual/slides/build_deck.py`](manual/slides/build_deck.py) — 이미지는 `shot: True`면 직전 빌드 덱의 같은 순번 이미지를 이월하고, 문자열이면 `.shots/<경로>`를 새로 임베드한다(슬라이드를 넣고 빼는 회차는 새 이미지를 경로로 지정). 재생성 절차: 캡처 `frontend/scripts/pw-manual-shots*.mjs`(회차별, +캠페인·출력 스모크 `PW_LANG=ko|en`) → 카피/이미지 갱신 후 `python3 docs/manual/slides/build_deck.py` → 넘침 검사 `frontend/scripts/check-deck-overflow.mjs` → PDF.

## 교훈 ([`lessons/`](lessons/README.md))
캔버스 에디터(React Flow) 시행착오 방지 — 좌표·렌더·검증 함정. 에디터(`page.tsx`) 수정 전 필독.
- [`lessons/contracts.md`](lessons/contracts.md) — 계약 · 이중 구현 체크리스트(노드 속성 추가 열거 지점, FE↔BE 동치 구현, 핸들 · 출력 · 엣지 규칙). 루트 CLAUDE.md는 항목마다 한 줄 포인터만 둔다.

## 설계 기록 ([`design/`](design/README.md))
아직 소비될 설계 문서만 유지(컨설턴트 체계 스키마·엔진, 인터뷰 임포트 어댑터 원설계 — 둘 다 코드 주석이 경로로 참조) — 전체 목록은 [`design/README.md`](design/README.md). **main 머지된 기능의 스냅샷은 폐기** — git history에서 조회(아래 "문서 정리 정책").

## 릴리스 공지 ([`notices/`](notices/))
- [2026-12-28 v1.14.0](notices/2026-12-28-release-v1.14.0.md) — v1.14.0 공지(게시됨 2026-12-28). 맵 정리 예고, 홈 카드 우클릭 메뉴, 새 맵 필수 표시, 공지 게시 기간 확인.
- [2026-12-28](notices/2026-12-28-release.md) — v1.13.0 공지(게시됨 2026-12-28). v1.7.1 공지 이후 변경(노트 기능 삭제, 용어 통일, AI 맵 그리기 수정, 시스템 값 직접 입력, 새 제목 글꼴, 비표준 값 정리, 캠페인 GMP 저장).
- [2026-11-10](notices/2026-11-10-release.md) — v1.7.1 공지(게시됨). v1.5.0 공지 이후 변경(한국어 "실행" → "Run", Run 소개, 서브프로세스 목록 우클릭 후 S, 개발 서버 포트 9901).
- [2026-10-21](notices/2026-10-21-release.md) — v1.5.0 공지(게시됨). 마지막 게시(08-25) 이후 v1.5.0까지 변경 전체를 하나로 묶었다(먼저 확인할 변경: 갈래 규칙·Primary end·이탈 확인·Word 제거·역할·용어 통일, 실행 체크, 이어서 화면별).
- 이전 공지(2026-07-06 ~ 2026-08-25 게시분 6건)와 게시하지 않고 통합본으로 대체한 초안 3건(9월 1차·10월 2차·10월 3차)은 [`history/release-notices.md`](history/release-notices.md) 한 파일에 원문으로 있다.
- [`notices/2026-08-09-consultant-delivery-interface-mail.md`](notices/2026-08-09-consultant-delivery-interface-mail.md) — 컨설팅사 발송용 메일 초안(수용 방향 + 전달 데이터 인터페이스(안)).
- [`notices/2026-09-28-pi-meeting-prep.md`](notices/2026-09-28-pi-meeting-prep.md) — PI팀 회의 자료(진척도·범위·계약 종료 후 컨설팅 범위 맵의 시스템 오너 2안: Agent 존속·PI팀 오너 / 종료 시 1회 이양·BPM 원본, 각 안의 성립 조건과 식별 키).

## 샘플 데이터 ([`samples/`](samples/))
CSV 임포트 샘플 3종(procurement·recruitment·incident-change).
[`samples/consultant-interview-sample/`](samples/consultant-interview-sample/) — 인터뷰 결과 JSON(0.5) 합성 샘플 2파일(EPCV: calibration·utility). 각 L5에 L6 ≥4, 순환·분기 포함, 타 L5 참조(`externalTasks`) 동봉. 계약·시나리오 매트릭스: [`samples/interview-json-0.5.md`](samples/interview-json-0.5.md). 설정 > Framework > Interview import 입력, 실전달물 아님. canonical 전달물 샘플은 인터뷰 JSON 단일화(2026-08-18)로 제거.
[`samples/framework-linkage-dummy/`](samples/framework-linkage-dummy/) — L5 연계 캔버스 시연용 더미 L5 5종(0.5, Quality 계열: qc-raw-material·qc-finished-product·qa-deviation-oos·change-control·brr). 서로를 `externalTasks`로 참조해 정확 일치 직결·근사 불일치 플레이스홀더·후차 해소·origin unknown을 한 세트로 시연한다.

## 아카이브 ([`history/`](history/))
- [`history/PROGRESS-archive.md`](history/PROGRESS-archive.md) — 루트 `PROGRESS.md`에서 옮긴 이전 진행 로그(이동분은 원문 그대로, 최신 이동분이 위).
- [`history/feature-log.md`](history/feature-log.md) — 루트 CLAUDE.md 상단에 쌓이던 기능 묶음 상태 줄(⑤~㉔, main 머지 기준) 원문.
- [`history/release-notices.md`](history/release-notices.md) — 2026-07 ~ 2026-10 릴리스 공지 원문 모음(미게시 초안 포함).

## 문서 정리 정책

문서는 카테고리 폴더로 정리한다. 인덱스는 이 문서다. 원문은 `rules/common/documentation.md`에 있던 절(2026-11-30 이동).

- **루트 유지**: `docs/spec.md`(살아있는 기능 명세 — 코드 다수가 `docs/spec.md §X`로 참조하니 이동 금지), `docs/README.md`(인덱스).
- **카테고리 폴더**: `docs/deploy/`(배포·DB 시드·마이그레이션) · `docs/qa/`(검증·감사) · `docs/design/`(기능별 설계 스냅샷 + 분야별 인덱스) · `docs/manual/` · `docs/lessons/` · `docs/notices/` · `docs/samples/` · `docs/history/`(아카이브).
- **설계 문서 참조 불변식**: `docs/design/*-design.md`는 **소스 코드 주석(`// 설계: docs/design/…`)이 정확한 경로로 참조**한다. 옮기거나 이름을 바꾸면 `git grep "docs/design/"`로 그 참조도 반드시 함께 갱신한다.
- **설계 스냅샷 폐기 정책**: 기능이 **main에 머지되면 해당 설계 스냅샷은 삭제**한다(git history가 보존). 저장소에는 아직 소비될 문서(미구현 트랙·대기 중 계약·핸드오프)만 남긴다. **단, 개발 중 자주 참조하는 불변식·계약은 삭제 전에 살아있는 문서(CLAUDE.md 계약 섹션·`docs/lessons/`·`docs/spec.md`)로 흡수했는지 확인하고, 흡수가 어색하면 파일을 유지한다.** 삭제 시 `git grep`으로 코드 주석 참조는 `docs/design/` 경로 접두를 떼 파일명만 남기고, 문서 링크는 라벨 텍스트로 강등한다. 완료된 기능의 구현 플랜(`docs/superpowers/plans/`)도 동일하게 삭제.
- **새 문서**: 위 카테고리 중 하나에 넣고 `docs/README.md` 인덱스(설계 문서면 `docs/design/README.md`도)에 한 줄 추가한다. 문서를 옮기면 `git grep`으로 참조를 전수 갱신하고 끊긴 링크가 없는지 확인한다.
- **PROGRESS 아카이브**: 루트 `PROGRESS.md`는 최근 항목만 유지하고, 오래된 상세 항목은 `docs/history/PROGRESS-archive.md`로 옮긴다(더 오래된 것은 git history).
