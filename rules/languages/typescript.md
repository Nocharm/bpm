# TypeScript Rules

frontend 규칙. 공통 규칙은 `rules/common/conventions.md`.

- `tsconfig.json` `"strict": true`. `// @ts-ignore` · `// @ts-expect-error`는 까닭 주석 없이 쓰지 않는다. 타입 오류는 억누르지 말고 고친다.
- `any` 금지 — 정말 모르면 `unknown` 후 좁힌다. `as` 단언보다 타입 가드(`if ('key' in obj)`). 객체 모양은 `interface`(props 포함), 유틸리티 타입(`Partial` · `Pick` · `Omit` · `Record`)을 쓴다.
- 기본값은 `??`(`||`는 `0` · `""`도 잡는다), 안전 접근은 `?.`, 깊은 null 검사보다 이른 return.
- `const` 기본, `let`은 재할당할 때만, `var` 금지. ES modules, named export 우선. import는 외부 → 내부 → 상대 경로.
- 이름: 변수 · 함수 `camelCase`, 컴포넌트 · 클래스 · 인터페이스 `PascalCase`(`I` 접두 없음), 상수 `UPPER_SNAKE_CASE`, 참거짓 `is`/`has`/`should`. 함수는 동사로 시작, 이벤트 핸들러는 호출 쪽 `handle*` · prop 쪽 `on*`.
- 2칸 들여쓰기, 여러 줄 객체 · 배열 · 매개변수에 trailing comma.

## React

- 함수 컴포넌트만. 파일당 export 컴포넌트 하나. Hooks 규칙(최상위, 조건 없이).
- 파생 상태에 `useEffect`를 쓰지 않는다 — 렌더 중에 계산한다.
- **effect 안에서** 최신 state/props를 재구독 없이 읽을 때는 `useEffectEvent`(React 19.2+), ref 미러가 아니다. ref 미러는 effect 밖 콜백에만 — effect event는 effect 밖에서 호출하지 않는다(lint가 강제). 자세히: `docs/lessons/react-ts-patterns.md` §7.
- `<Activity mode="hidden">`은 state/DOM을 남기지만 **숨긴 동안 effect를 멈춘다** — 쓰기 전에 `docs/lessons/react-ts-patterns.md` §8의 함정 셋(effect가 만드는 배지 소스, 의도한 강제 리마운트, Playwright strict 모드 충돌)을 확인한다.
