# Code Conventions

언어 공통. 언어별 규칙은 `rules/languages/<lang>.md`(폴더 CLAUDE.md가 싣는다).

## 주석

- 파일마다 맨 위에 역할 한 줄(`"""Role description."""` · `// ...`). 컴포넌트 파일은 이 첫 문장이 `COMPONENTS.md` 역할 열이 된다.
- 주석은 **왜**만 — 코드를 다시 읽어 주는 주석, 함수 이름을 되풀이하는 docstring은 쓰지 않는다. 라이브러리 옵션 · 공식 · 경합은 그 줄에 까닭.
- 상수는 단위 · 범위 · 바꾸면 무엇이 달라지는지를 줄 끝에.
- 사용자 결정은 날짜와 함께 남긴다(`사용자 결정 2026-xx-xx`) — 다시 제안하지 않을 근거다. 우회를 정당화하는 주석은 쓰지 않고 원인을 고친다.

## 함수 이름은 동사로 시작

| 뜻 | 동사 |
|----|------|
| 읽기 | `get` `fetch` `load` `read` `find` |
| 만들기 | `create` `build` `make` `generate` |
| 바꾸기 | `update` `set` `apply` `merge` |
| 지우기 | `delete` `remove` `clear` |
| 변환 | `parse` `format` `convert` `normalize` |
| 검사 | `validate` `check` `ensure` `verify` |
| 참거짓 | `is` `has` `should` `can` |
| 처리 | `handle` `process` `run` `execute` |

## 오류 · 보안

- 입력 검증은 API 경계에서만, 안쪽 코드는 믿는다. SQL은 매개변수로만. 프런트 출력은 XSS를 막는다.
- 예외를 조용히 삼키지 않는다. 구체적인 오류 타입, 메시지에 맥락(요청 값 · 상태 코드), 로그는 문자열 끼워 넣기 대신 필드로.
- 외부 API는 로그와 함께 다시 시도한 뒤 마지막 오류를 올린다.
- 시크릿 · `.env`는 커밋하지 않고 코드에 박지 않는다(환경 변수). 인증 흐름은 직접 검토한다.

## 의존성 · 시험

- 운영 · 개발 의존성을 나누고(requirements.txt · requirements-dev.txt, dependencies · devDependencies) lock 파일로 정확한 버전을 고정한다. 새 의존성은 표준 라이브러리로 안 되는지 먼저 보고, 뻔하지 않으면 까닭을 적는다.
- 새 기능에는 시험. 외부 의존(API · DB 엔진 · 사내 AI)만 mock하고 안쪽 로직은 진짜 경로로. AAA(준비 · 실행 · 확인). 개발 중엔 단일 시험, 커밋 전엔 전체.
