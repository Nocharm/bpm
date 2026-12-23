# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

**BPM (Business Process Management) — 프로세스맵을 그리는 웹 서비스.** 현업이 노드/엣지로 계층형 프로세스 흐름을 시각적으로 작성·편집하고, As-Is/To-Be를 버전으로 관리·비교하는 도구. **기능 명세: `docs/spec.md`** (데이터 모델, UX, 구현 순서).

> 기능 묶음별 이력(⑤~㉔)은 `docs/history/feature-log.md`, 버전별 기록은 루트 `CHANGELOG.md`, 진행 현황은 `PROGRESS.md`, 구현 순서는 `docs/spec.md` §6.
> **서비스 버전**: `frontend/package.json` `version`이 단일 소스(상단 바 서비스 이름 옆 표시). main 머지마다 올리고 `vX.Y.Z` 태그 — 절차는 `/release`(`docs/deploy/release.md`). 운영 배포 여부도 CHANGELOG에 적는다.
> DB: 로컬 네이티브는 sqlite 파일(무설정, 연결마다 `PRAGMA foreign_keys=ON`이라 FK·cascade가 운영과 같다, 2026-10-20), 서버 compose는 postgres. 스키마는 startup `create_all`(마이그레이션 후속). **로컬 데모 시드: `backend/scripts/reset_db.py`**(`python -m scripts.reset_db` — `drop_all` 포함, 운영 실행 금지. postgres는 맵·직원이 있으면 스스로 멈춘다). **자동 백업·복구: `docs/deploy/backup.md`**(compose `db-backup` 사이드카, 운영 전용 profile `backup`, 일간 04:00 KST·14일 보존). **db-viewer 읽기전용 조회: `docs/deploy/db-viewer-readonly.md`** — compose의 db가 external `dbv-shared`에 합류하므로 서버에 그 네트워크가 없으면 `docker compose up`이 실패한다(`setup-once.md` A9).
> ⚠️ **캔버스/에디터 작업 전 `docs/lessons/`(시행착오 방지)를 먼저 읽을 것** — 아래 "Lessons" 섹션. (단, 인라인 계층 *편집*은 ⑦에서 제거됨 → 읽기전용 임베드. lessons는 React Flow/좌표/검증 함정 위주로 유효.)

## Commands

실행 명령은 **bash(macOS/Linux)와 PowerShell(Windows)을 병기**한다 — 로컬 검증이 Windows PC에서 이뤄지기 때문 (`rules/common/documentation.md`).

```bash
# === bash (macOS/Linux) ===
# backend (backend/ 에서, 로컬 네이티브)
# 의존성 설치 — uv (빠름) 또는 pip 중 환경에 맞게. 사내 로컬은 uv 불가 → pip 사용.
uv venv .venv && uv pip install --python .venv/bin/python -r requirements-dev.txt
# pip 대안: python -m venv .venv && .venv/bin/pip install -r requirements-dev.txt
.venv/bin/uvicorn app.main:app --reload --port 8000   # 개발 서버
.venv/bin/python -m pytest tests/ -q                  # 테스트
# ⚠️ backend/.env(AI_ENABLED 등)가 있으면 "기본 비활성" 가정 테스트가 깨짐 — 전체 그린 확인은:
# AI_ENABLED=false DEV_ENFORCE_PERMISSIONS=false BPM_SYSADMINS="" .venv/bin/python -m pytest tests/ -q
.venv/bin/ruff check app/ tests/                      # 린트

# frontend (frontend/ 에서, 로컬 네이티브)
npm install
npm run dev    # 개발 서버 :3000 — /api는 BACKEND_URL(기본 localhost:8000)로 프록시
npm run build  # 프로덕션 빌드 (standalone) — next dev를 먼저 내려야 한다
npm run lint
npx tsc --noEmit -p tsconfig.json                  # 타입 게이트
npx vitest run                                     # 단위 테스트(~1,000) — 커밋 전 필수
node scripts/build-component-catalog.mjs --check   # COMPONENTS.md 최신 검사
# 브라우저 검증: frontend/에서 BASE_URL=http://localhost:3000 node scripts/pw-<name>.mjs
# 스모크·매뉴얼 캡처 산출물은 저장소 루트 `.shots/`(gitignore, 스크립트 기준 `../.shots`) — docs/qa에 PNG를 커밋하지 않는다.
# 캡처 언어는 PW_LANG=ko|en(캠페인 스모크·pw-manual-shots*.mjs). 매뉴얼 슬라이드 재생성:
#   캡처 → content/*.py 카피·shot 갱신 → python3 docs/manual/slides/build_deck.py(shot:True는 직전 덱의 같은 제목 슬라이드 이미지 이월, 없으면 순번 — 이월 슬라이드 제목을 바꾸면 파일 경로 지정) → node scripts/check-deck-overflow.mjs → export-pdf.mjs
# AI 검증: 가짜 AI(frontend/scripts/fake-ai-server.mjs)는 고정 응답 — 배선 확인용. 프롬프트 품질은 실모델로:
#   운영은 SGLang이라 ai_client가 chat_template_kwargs를 보낸다 → OpenAI 키로 직접 붙으면 400. 그 필드를 떼는 로컬 프록시를 거쳐
#   AI_BASE_URL=http://localhost:<프록시>/v1 로 backend를 띄운다(작은 모델은 id만 준 힌트로 노드를 오인 — 힌트엔 제목 병기).
# dev 인증 = localStorage `bpm.devUser` / 헤더 `X-Dev-User`. 역할 차등을 보려면 backend를
# DEV_ENFORCE_PERMISSIONS=true BPM_SYSADMINS=admin.sys 로 기동 (시드의 sysadmin은 admin.sys)
```

```powershell
# === PowerShell (Windows) ===
# backend (backend\ 에서, 로컬 네이티브) — 사내 로컬은 uv 불가 → pip 사용
python -m venv .venv
.venv\Scripts\pip install -r requirements-dev.txt
.venv\Scripts\uvicorn app.main:app --reload --port 8000   # 개발 서버
.venv\Scripts\python -m pytest tests/ -q                  # 테스트
# .env 존재 시 전체 그린 확인: $env:AI_ENABLED="false"; $env:DEV_ENFORCE_PERMISSIONS="false"; $env:BPM_SYSADMINS=""; .venv\Scripts\python -m pytest tests/ -q
.venv\Scripts\ruff check app/ tests/                      # 린트

# frontend (frontend\ 에서) — npm 명령은 동일
npm install
npm run dev
npm run build
npm run lint
npx tsc --noEmit -p tsconfig.json
npx vitest run
node scripts\build-component-catalog.mjs --check
# 브라우저 검증: $env:BASE_URL="http://localhost:3000"; node scripts\pw-<name>.mjs
```

```bash
# 서버 배포 = 사내 GitLab 파이프라인 (docs/deploy/gitlab-runner.md) — 아래 gitlab push는 사용자가 한다(Claude는 origin까지만), 서버에서 손으로 up 하지 않는다
git push gitlab dev    # 개발 :9901 — 테스트 통과 뒤 deploy-dev 자동 (배포 폴더 /data/home_<계정>/deployments/bpm-dev, -p bpm-9910)
git push gitlab main   # 운영 :9900 — 테스트 통과 뒤 deploy-production ▶ (배포 폴더 /data/home_<계정>/deployments/bpm, -p business-process-mgmt)
sh ci/test-deploy.sh   # 배포 스크립트(ci/deploy.sh) 검증 — 가짜 docker, busybox·GNU·macOS 공통
```

## Architecture

모노레포. 4개 컨테이너를 docker-compose로 묶어 nginx 리버스 프록시 뒤에 둔다.

| 레이어 | 스택 | 역할 |
|--------|------|------|
| **frontend** | Next.js (TypeScript, React) + @xyflow/react | 프로세스맵 에디터 UI — 캔버스/노드/엣지 편집, 계층 오버레이, 버전 비교 |
| **backend** | Python — FastAPI + SQLAlchemy + Pydantic | 맵/버전/노드/엣지 CRUD·검증·영속화 API, Keycloak JWT 검증 |
| **db** | PostgreSQL | 맵·버전·노드·엣지 영속 저장 |
| **proxy** | nginx | 앱 내부 리버스 프록시 — `/` → frontend, `/api` → backend 라우팅. **서버 노출 포트 9900** |

**경계:** 브라우저 → `:9900`(앱 nginx) → (Next.js | FastAPI) → PostgreSQL. frontend↔backend 통신은 nginx 경유 HTTP. 입력 검증은 backend API 경계에서 수행 (`rules/common/conventions.md`).

**nginx 토폴로지 (확정):** 서버 엣지 nginx(443/80)는 직접 편집 가능한 별도 자산. 앱 compose nginx는 **9900**에 노출하고 우선 포트로 직접 접속, 추후 엣지 nginx에 도메인 라우팅 추가.

**인증 (확정):** 같은 서버의 기존 Keycloak(realm `ai-portal`) OIDC 사용. 주소는 하드코딩 금지 — `.env` 경유 (`docs/spec.md` §4).

**디렉터리 구조:**
```
frontend/   # Next.js 앱 (에디터: src/app/maps/[mapId]/page.tsx — ~13,500줄 단일 컴포넌트) · scripts/pw-*.mjs = Playwright 검증 스크립트
backend/    # Python API 서버 + requirements.txt / requirements-dev.txt
nginx/      # 리버스 프록시 설정
docs/       # 인덱스 docs/README.md · spec.md · lessons/(시행착오 방지) · deploy/·qa/·design/(설계 기록)·manual/
docker-compose.yml
```

언어·영역 규칙은 폴더 CLAUDE.md가 싣는다(아래 Rules).

## Lessons — 시행착오 방지

캔버스 에디터(React Flow)에서 실측으로 얻은 교훈. **`frontend/src/app/maps/[mapId]/page.tsx`를 건드리기 전에 해당 카테고리를 먼저 읽을 것** (인덱스: `docs/lessons/README.md`). 인라인 계층 *편집*은 하위프로세스 참조 모델(⑦)에서 제거됨 — 임베드 자식은 읽기전용이라 아래 자식-편집/스코프-저장 항목은 주로 **역사적 기록**이나, React Flow 렌더/좌표/검증 함정은 읽기전용 임베드에도 유효.

- [`docs/lessons/canvas-react-flow.md`](docs/lessons/canvas-react-flow.md) — 자식 노드는 메인 `nodes`에 합치지 말고 별도 `childNodes` state, prop-only 자식의 visibility/이벤트 함정, `getNode`/`getIntersectingNodes` 자식 한계, 펼침 중 인터랙션 게이팅.
- [`docs/lessons/scope-save-and-coordinates.md`](docs/lessons/scope-save-and-coordinates.md) — 자식 스코프 저장 `getGraph→변형→PUT`(그룹 보존), fullGraph 낙관적 갱신, 스코프상대↔표시 좌표(`childOffsets`/`scopeOffsets`), buildScope는 dagre 대신 저장 pos.
- [`docs/lessons/browser-verification.md`](docs/lessons/browser-verification.md) — Playwright+시스템 Chrome 검증, **dev.db 오염/readonly 함정**("0 events"는 코드 아닌 오염일 수 있음), 연결 드롭 flaky, node cwd.
- [`docs/lessons/react-ts-patterns.md`](docs/lessons/react-ts-patterns.md) — useCallback deps TDZ → ref 미러, set-state-in-effect 린트(rAF/then/ResizeObserver 콜백으로), 큰 상태 모델은 메인 state 오염 금지, Tailwind display 클래스 이중 지정 금지(`inline-flex`+`hidden`).
- [`docs/lessons/settings-and-forms.md`](docs/lessons/settings-and-forms.md) — 설정/관리자 화면·폼/모달/피커(비캔버스) 교훈.
- **아래 계약의 본문은 [`docs/lessons/contracts.md`](docs/lessons/contracts.md)** — 같은 이름의 항목을 그 영역을 고치기 전에 끝까지 읽는다. 여기는 한 줄 요약만 둔다.
- **노드 속성 추가 체크리스트** — 새 노드 필드는 열거 지점 전부(모델·`NodeIn`·graph upsert·clone·CSV·AI 변환 2곳·FE 매핑·클립보드·재전달 승계 `INHERITED_NODE_FIELDS`·콘텐츠 서명 4벌·임포트 서명 `_graph_signature`)를 같은 커밋에서. 서명마다 포함 집합이 다른 건 의도. 신규 컬럼은 `db.py` `_ADDED_COLUMNS` 등록.
- **노드 속성 추가 체크리스트 — 내보내기·AI·문서 표면** — 열 단일 소스 `lib/export-columns.ts`, AI 계약 `AiNodeAttributes` FE↔BE, `PROMPT_KEYS`↔`ai-prompt-keys.ts`, 매뉴얼 열 문장, 내보내기 잠금 열(`isExportColumnForced`). AI 표면엔 담당자 실명 없음.
- **에디터 이탈 가드** — 에디터의 새 이동 버튼은 `runGuardedNavigation`으로 감싸고, 저장본 대상 동작은 먼저 저장한다.
- **L5 캔버스 포인터 읽기** — "캔버스 있음" 표시·집계는 `live_linkage_map_id()`(휴지통 포인터는 NULL 취급).
- **폐기 컬럼은 매핑을 빼는 커밋에서 물리 삭제** — create_all NOT NULL 컬럼은 매핑만 빼면 INSERT 500. 모델 매핑·`_ADDED_COLUMNS` 줄·`db._RETIRED_COLUMNS`를 한 커밋에.
- **레이아웃 이중 구현** — `backend/scripts/consultant_layout.py` ↔ `lib/flow-layout.ts` 동치. 한쪽을 고치면 다른 쪽과 테스트를 같이.
- **숫자 파라미터(duration H.MM) 계약** — `lib/duration.ts` ↔ `app/duration.py` 동치, 통화 배타, SP 상속 5필드는 UI·CSV·AI 3표면 게이팅.
- **인터뷰 JSON 0.5 계약 표면** — 어댑터 `consultant_interview.py`·AI 캠페인 조립기·역변환 `map_to_row`를 같이 옮긴다(외부 프롬프트는 2026-12-14 제거).
- **오버레이 z 사다리** — 새 오버레이 z는 1000~1400 사다리에 맞춘다(단발 값 금지).
- **드롭다운 계약** — 포털 메뉴는 트리거 폭·간극 0, 네이티브 `<select>` 신규 금지(`MenuSelect`·`SearchSelect`).
- **라이브러리 행 `department` = SP 지정 `sp_department`(리프명, 조직 경로 아님)** — 경로 해석은 `lib/library-dept-options.ts` 한 곳.
- **트리 아코디언 모션은 `useSectionMotion`** — 체크박스는 공용 `CheckInput`.
- **하위프로세스 핸들 계약** — 입구 `in`·`in:<변>`은 받기 전용, 출구는 끝 키(`__primary__`·끝 제목) 우측 한 점, `withSubprocessHandles`는 끝 키 보존, 끝 집합 변화 시 `updateNodeInternals`, 대표 끝은 사람이 고른다.
- **출력 규칙** — `lib/output-rules.ts`: 출구당 연결 1개, 갈래는 판단 노드나 병렬 출구로, start·decision은 규칙 밖. BE 확정 게이트 6과 동치. 흐름 펄스 `lib/edge-pulse.ts`.
- **연결선 끝 최소 거리 40px, 네 변 공통** — `lib/edge-stub.ts` `EDGE_MIN_STUB`를 모든 엣지 렌더러가 공유.
- **엣지 경로·생성·재연결 단일 소스** — 경로 `lib/edge-path.ts` `resolveEdgePath`, 생성 `buildAppEdge`, 연결 판정 `lib/edge-rewire.ts`.
- **엣지 팬아웃은 렌더 전용 파생** — `lib/edge-fanout.ts`, 저장·서명 무영향.
- **고아 참조 감사는 공통 규칙** — 판정은 `app/ref_audit_policy.py` `decide` 한 곳, sysadmin도 우회 없음.
- **매뉴얼·공지 초안은 저장소 md가 원본** — `docs/manual/<문서>-ko|en.md`를 고쳐 배포(화면 편집 409), 공지는 `docs/notices/`.
- **실행 체크(Run) 계약** — `app/run_graph.py` ↔ `lib/run-graph.ts` + 공유 사례 `run_graph_cases.json`, 하위 맵 내용은 기본 가림.

## Operations / Deployment

**파이프라인:** GitHub(Claude Code 수정) → Windows PC로 `git pull` → **로컬에서 Docker 없이 네이티브 실행·확인** → 사내 GitLab으로 push → **GitLab Runner 배포 Job(`ci/deploy.sh`)이 서버 Docker 데몬에서 `compose -p <프로젝트> up -d --build`**(개발 9901 = `dev` push 자동, 운영 9900 = `main` ▶, 레지스트리·DinD 없음). 배포 폴더는 사람이 `.env`만 두고(운영은 `backups/`도) 나머지는 매번 checkout으로 바꾼다. 배포 스크립트 계약: 모든 docker 호출은 `env -i`(CI 변수가 `.env`를 덮지 않게), `set -x`·`.env`/`compose config` 출력·`down`/`prune`/`--remove-orphans` 금지, 가드가 걸리면 아무것도 지우지 않는다(`docs/deploy/gitlab-runner.md`).

운영 환경이 코드에 부과하는 제약 — 위반하면 배포가 깨진다:

| 제약 | 이유 | 코드 반영 |
|------|------|-----------|
| **줄바꿈은 LF 고정** | Windows PC 경유 시 CRLF 오염 → Linux/Docker에서 스크립트·빌드 깨짐 | `.gitattributes`로 `* text=auto eol=lf` 강제 (Windows 전용 스크립트만 CRLF) |
| **로컬은 Docker 없음** | Windows PC에 Docker 미설치 | frontend/backend는 네이티브 실행 가능해야 함 (`npm run dev`, Python 직접 실행). DB·서비스 주소는 env로 분리 (`rules/backend/config.md`) — 로컬은 로컬 Postgres/원격, 서버는 compose 네트워크 |
| **앱 nginx는 443/80 미점유** | 서버 엣지 nginx가 이미 443/80 사용 | compose nginx는 **9900**(개발 9901) 노출. 우선 포트 직접 접속, 도메인 라우팅은 추후 엣지 nginx에 추가 |
| **compose 내부 대역은 자동 할당** | 서버 데몬 `default-address-pools`가 사내망과 겹치지 않는 풀을 준다(예전 172.36 고정은 풀 설정 전 충돌 회피) | `networks.default`에 `ipam` 없음. `FORWARDED_ALLOW_IPS`는 첫 배포 뒤 `docker network inspect <프로젝트>_default`로 확인해 스택별 `.env`에(배포 Job이 어긋나면 경고). 서브넷은 오버라이드 파일로 못 바꾼다(ipam 누적 병합 → "Pool overlaps") |
| **두 스택은 프로젝트·폴더·포트·db 별칭이 모두 다르다** | 같은 서버·같은 `dbv-shared`. 프로젝트명이 볼륨 이름(`<프로젝트>_pgdata`)을 정한다 | 운영 `business-process-mgmt`·9900·`bpm-db`, 개발 `bpm-9910`(볼륨 이어 쓰기 위해 이름 유지)·9901·`bpm9910-db`. 배포 Job이 뒤바뀐 `.env`·별칭 중복·없는 볼륨·다른 폴더의 같은 프로젝트를 거절. 운영 인증은 keycloak, Keycloak 장애 시 ldap(AD)으로 돌린다 — ldap이면 로그인 제한이 IP 단위라 `FORWARDED_ALLOW_IPS`가 실제 대역을 담지 않으면 배포가 멈춘다. 백업 사이드카는 운영 전용(compose profile `backup`) |
| **서버는 평문 HTTP(원격 IP)** | 브라우저 secure context 아님(HTTPS·localhost만) → `crypto.subtle`/`crypto.randomUUID` 등 Web Crypto 미동작 | id는 `frontend/src/lib/id.ts`의 `genId()` 사용(`crypto.randomUUID` 금지), Keycloak 로그인은 PKCE 비활성(`disablePKCE`). **localhost는 secure context라 재현 안 됨 — 서버/원격 IP로 검증** |
| **로컬↔서버 실행 경로 이원화** | 로컬=네이티브, 서버=Docker | 같은 코드가 양쪽에서 돌도록 환경 의존 값은 하드코딩 금지, 전부 `.env` 경유 |
| **서버는 Docker Hub 차단** | 베이스 이미지는 연결된 PC에서 amd64 tar로 반입(`docker load`) — 이미지 프룬이 빌드 전용 베이스(node·python)를 지운다(2026-10-02 배포 실패) | Dockerfile에 `# syntax=` 지시어 금지(빌드마다 `docker/dockerfile` 이미지를 레지스트리에서 조회). `FROM` 태그를 바꾸면 서버에 tar 반입이 같이 필요 — `docs/deploy/deploy.md` §0 |
| **배포 런타임이 로컬보다 낮음** | 이미지는 `python:3.11-slim` — 로컬은 3.12+. 프런트는 `node:24.22.1-alpine`으로 로컬과 같은 메이저(v1.3.2부터, 패치 버전 고정 — 유동 태그는 서버의 옛 tar로 조용히 빌드된다) | 상위 문법을 쓰면 **로컬 게이트는 전부 green인데 컨테이너에서 import SyntaxError로 기동 불능**(2026-08-31 PEP 695 실사고). `backend/ruff.toml`의 `target-version = "py311"`이 가드 — Dockerfile 베이스 상향 시 같이 올린다. 확실한 검증은 3.11 venv로 `import app.main` |

**검증 단계:** 로컬 네이티브 실행으로 기능 확인 → 서버 docker-compose로 배포 확인. 로컬에서 통과해도 컨테이너 네트워크/포트/줄바꿈/**런타임 버전** 차이로 서버에서 깨질 수 있으니 양쪽 모두 검증한다. 배포 파이프라인은 `docs/deploy/gitlab-runner.md`, 서버 조건·앱 확인은 `docs/deploy/deploy.md`, 최초 1회 셋업은 `docs/deploy/setup-once.md`.

## 일 크기에 맞는 절차

플러그인 스킬(superpowers 등)이 시키는 기본 절차보다 아래가 먼저다(사용자 결정 2026-11-30, sop-archivist에서 효과를 본 규칙 이식 — 시간 대부분이 하위 에이전트와 서버 기다리기에 쓰였다).

- **작은 수정은 메인 세션이 직접** — 한 화면·한 모듈 안의 수정(스타일·문구·작은 기능·뻔한 버그)은 브레인스토밍·계획 문서·하위 에이전트 없이 바로 하고, 관련 기존 시험을 돌린다. 설계 → 계획 → 하위 에이전트는 자료 구조(모델·`_ADDED_COLUMNS`)·API 계약·권한을 건드리거나 여러 모듈에 걸친 일에만.
- **검토는 브랜치 끝에 한 번** — 작업마다 따로 검토를 띄우지 않고, `dev`에 합치기 전에 브랜치 전체 diff를 한 번.
- **하위 에이전트는 서버·브라우저를 띄우지 않는다**(맡길 때 그렇게 적는다) — 고친 파일의 단위 시험과 lint·tsc까지. 스모크·화면 확인은 메인 세션이 끝에 한 번, 고친 화면만.
- **하위 에이전트는 model을 늘 적는다** — 옮기기·찾기·기계적 고치기·시험 돌리기는 `sonnet`, 설계 판단이나 여러 파일의 뜻을 맞추는 일만 상위 모델. 병렬은 동시에 2~3개까지.

## 교정은 검사로

- **같은 교정이나 같은 종류의 fix가 두 번째면 `/harden`** — 설계로 못 하게 → lint·타입·소스 검사 → 실행 검증 → 그래도 안 될 때만 산문 한 줄(왜 검사로 못 하는지와 함께). lint·시험 메시지에는 고치는 방법까지 적는다.
- 편집 직후 hook `.claude/hooks/lint-edited.sh`가 고친 파일에 eslint·ruff를 돌려 실패를 돌려준다 — 규칙을 끄지 말고 원인을 고친다. 에디터 `page.tsx`는 한 번에 26초라 건너뛰니 고친 뒤 `npm run lint`로 확인한다.

## Rules

`rules/guidelines.md`(Working Style)가 최우선이고, 아래 도메인 규칙과 부딪히면 그쪽이 먼저다.

@rules/guidelines.md
@rules/common/conventions.md
@rules/common/git.md
@rules/common/documentation.md

프런트 규칙(`rules/frontend/design.md`·`identifiers.md`·`components.md`, `rules/languages/typescript.md`)은 `frontend/CLAUDE.md`가, 백엔드 규칙(`rules/languages/python.md`, `rules/backend/config.md`·`docker.md`)은 `backend/CLAUDE.md`가 싣는다 — 그 폴더의 파일을 읽을 때 함께 실린다. 동기화 체크리스트 `rules/backend/sync-checklist.md`는 `/sync`·`/sync-all`이 읽는다.
