# Python Rules

backend 규칙. 공통 규칙은 `rules/common/conventions.md`.

- **배포 런타임은 Python 3.11**(`python:3.11-slim`) — 로컬이 3.12+여도 상위 문법(PEP 695 등)을 쓰지 않는다. `backend/ruff.toml` `target-version = "py311"`이 가드, 확실한 검증은 3.11 venv로 `import app.main`.
- 함수 시그니처에 매개변수 · 반환 타입을 단다. `X | None`, `list[str]`. 복잡한 타입은 이름 있는 별칭.
- 이름: 함수 · 변수 `snake_case`, 클래스 `PascalCase`, 상수 `UPPER_SNAKE_CASE`, 참거짓 `is_`/`has_`, 내부 `_` 접두. 함수는 동사로 시작.
- import는 표준 → 서드파티 → 로컬, 그룹 사이 빈 줄, `*` import 금지. 중첩 함수는 2단까지.
- API 입출력 검증은 Pydantic, 검증이 필요 없는 내부 자료는 dataclass.

## Async

- I/O(네트워크 · 파일 · DB)는 `async/await`. CPU 작업은 동기로 두거나 `ProcessPoolExecutor`.
- async 함수 안에서 블로킹 호출(DNS `getaddrinfo` 등)은 `run_in_executor`로 이벤트 루프 밖에서.

## 의존성

- `requirements.txt`(운영) / `requirements-dev.txt`(개발, 첫 줄 `-r requirements.txt`). Dockerfile은 `requirements.txt`만 설치. venv는 `.venv/`. 사내 로컬은 uv 불가 → pip.
