# BPM — Business Process Management

현업이 **계층형 프로세스맵**을 그리고 **As-Is/To-Be를 버전으로 관리·비교**하는 웹 애플리케이션.

- 노드(단계)·엣지(선후 흐름)로 프로세스를 시각 편집 — React Flow 캔버스. 이름·라벨은 여러 줄 입력(`Shift`/`Alt+Enter`),
  연결선 **선 모양(곡선/꺾은선/직선)은 엣지별로 저장**(맵 단위 일괄 변경 + 확인 모달)
- 노드를 다른 노드 위로 끌어 **앞/뒤(흐름 삽입)·그룹·하위로 넣기** 드롭 영역 (커서 위치 기반, 원형 + 4방향 타일)
- 서브프로세스 노드가 **다른 맵을 참조**(Call Activity) — 읽기전용 인라인 임베드 + 드릴인, 고정 버전 또는 최신 자동추종
- **업무 그룹**(부서/담당자) 묶음 — 이름·색 지정, 그룹 전체 이동, 멤버 나가기
- 노드별 **회당 파라미터** — 소요시간(시.분→`1h30m`)·비용(원/달러 배타)·투입인원·연간 건수·FTE, 그룹·서브프로세스 합계 미리보기
- 좌측 **아웃라인 트리**(분기 들여쓰기 + 하위 펼치기, 클릭 시 해당 노드로 포커싱)
- 자동 정렬(선후 기준 레이아웃) 및 선택 노드 맞춤/등간격 정렬
- **CSV/AI 가져오기**(제목 병합·새 맵 생성) 및 **PNG·Excel·CSV 내보내기**
- 버전 생성(복제)·라벨링·나란히 비교
- **버전 승인 워크플로** — Draft→제출(Pending)→승인(만장일치)→게시(Published), 반려·회수(기록 유지), 게시 시 순차 버전번호(v1,v2…)·직전 게시본 만료(Expired)·만료본 재게시. 제출·승인·게시·철회 **단계별 코멘트**(반려 사유 알림 동봉·코멘트 이력 모달), 제출 시 **공개 범위 변경 동봉**(오너 전용)
- **점유권(checkout)** — 드래프트 편집은 보유자 1인만, 지정 인계 전용(직접 이전 / 요청→승인). 요청자 복수·승인 시 나머지 자동거절·요청 철회, 출처(누구에게서·언제) 표시
- **권한(RBAC)** — 맵별 owner/editor/viewer(유저·부서·그룹 grant), 공개 범위(공개/비공개), 지정 승인자, 유저 그룹 라이프사이클. 강등·공개 범위 전환은 **승인 요청 라이프사이클**(대기 표시·철회·직접 적용 시 종결), 협업자 변경은 **스택 저장**(Save 일괄+직전 1회 Undo), 결재 대기 통합 목록·인박스 대기 배지
- **직원 디렉터리·조직 정보** — n8n HR 웹훅 자동 동기화(퇴직자 자동 제외, AD는 직급 보강 전용), 조직 기준 departments(EDW 직책 부서장), 인물 카드(한/영 이름·직급·보직·메신저 링크)·조직 정보 모달
- **업무체계(Framework) 뷰**(시범) — 전사 프로세스 분류 트리로 맵 탐색, 관리자 카테고리 관리·웹 대량 임포트
- **인증** — Keycloak(OIDC) 로그인. 로컬(인증 OFF)은 임시 로그인 피커로 직원 디렉터리를 검색·선택

기능 명세: [`docs/spec.md`](docs/spec.md)

## 구조

| 디렉터리 | 스택 | 역할 |
|----------|------|------|
| `frontend/` | Next.js + TypeScript + @xyflow/react | 에디터 UI |
| `backend/` | FastAPI + Python **3.11**(배포 이미지 기준) | 맵/버전/노드/엣지·승인 워크플로·권한 API |
| `nginx/` | nginx | 리버스 프록시 — `/` → frontend, `/api` → backend |
| `docker-compose.yml` | + PostgreSQL 16 | 서버 배포 (운영 **9900** · 개발 **9901**) |
| `ci/`, `.gitlab-ci.yml` | POSIX sh · GitLab CI | 사내 GitLab 파이프라인 — 테스트 3종 + 배포 Job(`ci/deploy.sh`) |

## 로컬 개발 (Docker 없이 네이티브)

**bash (macOS/Linux):**

```bash
# backend — http://localhost:8000
cd backend
# uv가 있으면:
uv venv .venv && uv pip install --python .venv/bin/python -r requirements-dev.txt
# uv가 없으면 (사내 로컬 등) pip로:
#   python -m venv .venv && .venv/bin/pip install -r requirements-dev.txt
.venv/bin/uvicorn app.main:app --reload --port 8000

# frontend — http://localhost:3000 (/api는 backend로 자동 프록시)
cd frontend
npm install
npm run dev
```

**PowerShell (Windows):**

```powershell
# backend — http://localhost:8000
cd backend
python -m venv .venv
.venv\Scripts\pip install -r requirements-dev.txt
.venv\Scripts\uvicorn app.main:app --reload --port 8000

# frontend — http://localhost:3000 (/api는 backend로 자동 프록시)
cd frontend
npm install
npm run dev
```

테스트/린트 (`backend/`에서 · frontend는 `frontend/`에서 `npm run lint` + 타입/단위 테스트):

```bash
.venv/bin/python -m pytest tests/ -q
.venv/bin/ruff check app/ tests/
# frontend/
npx tsc --noEmit -p tsconfig.json && npx vitest run
```

```powershell
.venv\Scripts\python -m pytest tests/ -q
.venv\Scripts\ruff check app/ tests/
# frontend\
npx tsc --noEmit -p tsconfig.json; npx vitest run
```

## 데이터 초기화 / 데모 시드

**로컬·데모 전용** — 운영 서버는 런칭되어 현업 데이터가 있으므로 `reset_db`를 실행하면 안 된다(`drop_all`, postgres에 맵·직원이 있으면 지우기 전에 스스로 멈춘다). 서버 스키마는 배포 시 자동 보강된다(`docs/deploy/deploy.md` §3). 로컬에서 DB를 비우고 종합 데모 데이터를 채우려면 backend/ 에서:

```bash
.venv/bin/python -m scripts.reset_db        # drop+create + 종합 데모(조직도·직원401·맵12·그룹6)
```
```powershell
.venv\Scripts\python -m scripts.reset_db
```

시드 내용: 센터/담당/팀/파트 조직도 + 직원 ~400명(sysadmin `admin.sys`) + 맵 12개(공개6/비공개6, 버전 v1~v5 승인 워크플로 + 작업본) + 그룹 6. `/login`의 임시 로그인 피커에서 검색해 아무나 접속. 실제 역할(owner/editor/viewer)로 화면을 검증하려면 `DEV_ENFORCE_PERMISSIONS=true BPM_SYSADMINS=admin.sys`(또는 `backend/.env`)로 백엔드를 띄운다.

업무 체계 드릴다운을 큰 트리로 실측하려면 **규모 시드**를 얹는다(멱등, 맵 없음 — L1 1개 아래 L5 2,000개): `python -m scripts.seed_framework_scale [--l5 N]` (bash: `.venv/bin/python -m scripts.seed_framework_scale` · PowerShell: `.venv\Scripts\python -m scripts.seed_framework_scale`).


## 서버 배포 (사내 GitLab 파이프라인)

서버에서 손으로 `docker compose up`을 치지 않는다. 사내 GitLab에 push하면 서버의 배포 러너가 서버 Docker 데몬에서 `docker compose -p <프로젝트> up -d --build`를 돌린다(레지스트리·DinD 없음).

| 스택 | 트리거 | 배포 폴더(`.env`만 사람이 둔다) | compose 프로젝트 | 접속 |
|---|---|---|---|---|
| 운영 | `main` 파이프라인에서 `deploy-production` ▶ | `/data/home_<계정>/deployments/bpm` | `business-process-mgmt` | `http://<server-ip>:9900` |
| 개발 | `dev` push마다 `deploy-dev` 자동 | `/data/home_<계정>/deployments/bpm-dev` | `bpm-9910` | `http://<server-ip>:9901` |

```bash
git push gitlab dev        # 개발: 테스트 통과 뒤 자동 배포
git push gitlab main       # 운영: 테스트 통과 뒤 ▶
sh ci/test-deploy.sh       # 배포 스크립트 로컬 검증(가짜 docker, 실제 docker 불필요)
```

```powershell
git push gitlab dev; git push gitlab main
& "C:\Program Files\Git\bin\sh.exe" ci/test-deploy.sh   # POSIX sh가 필요하다 — Git for Windows의 sh
```

> 러너 등록·GitLab 설정·손으로 띄운 스택에서 넘어가기·롤백·비상 수동 경로는 **[`docs/deploy/gitlab-runner.md`](docs/deploy/gitlab-runner.md)**, 서버 조건·`.env`·헬스체크·앱 트러블슈팅은 **[`docs/deploy/deploy.md`](docs/deploy/deploy.md)**.
> 배포 단위는 **서비스 버전**(`vX.Y.Z` 태그, 상단 바 서비스 이름 옆에 표시) — 버전별 범위·배포 메모는 **[`CHANGELOG.md`](CHANGELOG.md)**, main 머지마다 올린다.
> 운영 DB는 `db-backup` 사이드카(compose profile `backup`, 운영 전용)가 매일 04:00 KST 자동 덤프(기본 `./backups`, 14일 보존) — 정책·복구는 **[`docs/deploy/backup.md`](docs/deploy/backup.md)**. 개발 스택은 백업하지 않는다.
> 앱 매뉴얼은 저장소 `docs/manual`의 md가 원본이다. compose가 `docs/manual`·`docs/notices`를 backend에 읽기 전용으로 붙여, 배포하면 매뉴얼이 자동으로 맞춰지고 공지 작성 창에서 `docs/notices` 초안을 불러올 수 있다.
> 서버의 엣지 nginx(443/80)와 충돌하지 않도록 앱은 9900(개발 9901)에 노출한다. compose 내부 대역은 Docker 자동 할당이라 `FORWARDED_ALLOW_IPS`는 첫 배포 뒤 확인해 `.env`에 적는다. 줄바꿈은 `.gitattributes`로 LF 고정 — Windows PC를 경유해도 안전. 자세한 운영 제약은 `CLAUDE.md`의 Operations 섹션 참고.
