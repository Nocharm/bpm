# BPM (Business Process Management) — 기능 명세

현업이 계층형 프로세스맵을 그리고, As-Is/To-Be를 버전으로 관리·비교하는 웹 애플리케이션.

## 1. 핵심 개념

| 개념 | 설명 |
|------|------|
| **ProcessMap** | 프로세스맵 문서 단위 (예: "구매 프로세스"). 버전들을 묶는 컨테이너 |
| **Version** | 맵의 스냅샷. 라벨(As-Is, To-Be, 자유 입력)을 가지며 각각 독립 편집. 버전 간 비교 화면 제공 |
| **Node** | 프로세스 단계. 한 버전에 속하는 **평면** 노드. `node_type="subprocess"`면 다른 맵을 참조(Call Activity) |
| **Edge** | 노드 간 선후(흐름) 연결. 같은 버전 캔버스 내 노드끼리만 연결 |

**관계 두 축:**
- **선후 (sequence)** — Edge로 표현. 같은 버전 캔버스 안에서 화살표 연결
- **상하 (hierarchy)** — **하위프로세스 참조 모델(Call Activity)**. 옛 인라인 계층(`parent_node_id`)은 폐기 — subprocess 노드가 `linked_map_id`로 다른 맵을 링크하고, 그 맵을 읽기전용으로 인라인 임베드/드릴인한다. 편집은 루트 맵에서만, 임베드 자식은 읽기전용. 설계: git history `2026-06-20-subprocess-reference-model-design.md`

## 2. 데이터 모델

정본은 코드다: 컬럼은 `backend/app/models.py`, API 입출력과 검증은 `backend/app/schemas.py`(`NodeIn`/`EdgeIn`/`NodeOut` 등). 아래는 필드군 요약이며, 새 노드 필드를 넣을 때 갱신할 지점은 CLAUDE.md "노드 속성 추가 체크리스트"가 열거한다.

```
process_maps   id, name, description, created_by, created_at, updated_at, deleted_at(휴지통),
               owner_id, visibility(private/public), owning_department,   # 권한 (RBAC) — public은 Draft까지 전원 열람(설계 의도, 2026-10-20 확인), L5 캔버스 Draft만 권한자 전용
               mode(normal/framework=L5 연계 캔버스),
               category_id, consultant_code, consultant_owner_pending,    # 업무 체계 슬롯·컨설턴트 임포트
               sp_designated_at, sp_department, sp_assignee, sp_assignee_role, sp_system,
               sp_duration, sp_touch_time, sp_cost_krw, sp_cost_usd, sp_headcount,
               sp_annual_count, sp_fte, sp_url, sp_url_label, sp_input, sp_output,
               sp_input_forms, sp_output_forms, sp_input_ids, sp_output_ids,
               sp_start_condition, sp_end_condition, sp_gmp,               # 서브프로세스 지정값(링크 노드가 상속)
map_versions   id, map_id(FK), label, created_by, created_at, updated_at,
               status(draft/pending/approved/rejected/published/expired, 연계 캔버스는 confirmed),
               version_number, fw_major, fw_minor, submitted_by, reject_reason,
               checked_out_by, checked_out_at, checked_out_from           # 체크아웃 잠금
nodes          id, version_id(FK), title, description, node_type, color, width,
               pos_x, pos_y, sort_order, source_node_id(복제 출처, diff 계보 매칭),
               assignee, assignee_role, department, system, gmp, url, url_label,
               duration, touch_time, cost_krw, cost_usd, headcount, annual_count, fte,  # 회당 파라미터 7종
               input, output, input_flags, input_forms, output_forms,      # 입출력(줄 단위 항목)
               output_ids, input_links, output_links,                      # IO 링크(항목 id 기반)
               start_condition, end_condition,
               group_id, group_ids,                                        # 업무 그룹(다중 태그) 소속
               linked_map_id, linked_version_id, follow_latest,            # subprocess 참조(Call Activity)
               placeholder_category_id,                                    # 미등록 L6 자리 표시
               is_primary_end,                                             # 대표 끝(프로세스당 1개)
               parallel_outputs                                            # 병렬 출구 키 JSON 리스트(§3.1 출력 규칙)
edges          id, version_id(FK), source_node_id, target_node_id, label,  # node FK 없이 앱 계층 검증
               source_side, target_side, source_handle, target_handle,     # 변·핸들(SP는 끝 키·in 변형, §3.1)
               line_style,                                                 # 엣지별 선 모양
               gateway                                                     # 임포트 출처 기록, "parallel"만 레거시 병렬 도출에 쓰임
groups         id, version_id(FK), parent_group_id, label, color
comments       id, version_id(FK), node_id, author, body, resolved, created_at  # 노드 코멘트
runs           id, map_id(FK cascade), version_id(FK), name, scope(solo/shared), starter,  # 실행 체크(§7.x), 맵 그래프와 분리
               status(open/done/stopped/summarized), end_reason(completed/stopped/auto_stopped), keep,
               created_at, last_activity_at, idle_warned_at, ended_at, summarize_after, summary(JSON 한 줄 요약)
run_participants  run_id, login_id, muted                                  # 시작한 사람도 한 행
run_node_states   run_id, scope_path, node_id, node_title(복사), status(active/done/problem),
                  chosen_edge_id, exit_key, updated_by, updated_at          # 손댄 노드만, 나머지는 계산
run_scopes     run_id, scope_path, version_id(첫 동작 때 고정), closed    # 들어간 하위 맵 범위
run_comments   run_id, scope_path, node_id, author, body(2,000자), created_at
run_events     run_id, actor(None=정리 잡), action, scope_path, node_id, node_title, created_at  # 이력(요약 때 지움)
```

- 폐기 컬럼은 기동 시 `db._RETIRED_COLUMNS`가 물리 삭제한다(Word 잔재 `process_maps.doc_*`·`nodes.section_anchor`·`interview_sessions.mode`는 2026-12-14).
- 노드는 평면(버전 스코프) — 계층은 subprocess 노드의 `linked_map_id` 참조로 표현(§1).
- 맵·L5 노트(`map_notes`)는 2026-12-14 기능째 제거(손으로 쓴 노트 포함, 사용자 결정 2026-12-14) — 기동 스텝 `db._drop_retired_tables`가 테이블을 지운다. 원문 메모 컬럼(`nodes.system_fallback`·`process_maps.sp_*_fallback` 5종)과 `PATCH /maps/{id}/fallback-notes`도 같은 날 제거 — 기동 스텝 `db._drop_retired_columns`가 지우기 전에 `system='Other'`+메모가 있는 행의 메모를 시스템 값으로 옮긴다(`_carry_other_system_fallbacks`). 시스템 입력 규칙: 빈 값은 빈 값, 카탈로그 값·별칭(대소문자 무시)은 정식 표기, 그 밖은 trim한 입력 그대로(BE `commit_system` ↔ FE `commitSystem`).
- 카탈로그 비표준 값(2026-12-14, design `2026-12-14-pwc-import-diet-design.md` §E) — sysadmin 전용 `GET /admin/catalog-values/{systems|roles}`(노드 `system`/`assignee_role` + 맵 `sp_system`/`sp_assignee_role` 중 목록과 표기가 다른 값, 모든 버전 기준 건수)·`POST …/replace {value, to, add_alias}`(정확히 같은 값만 모든 버전에서 바꿈, 승인·새 Draft 없음). 바뀐 버전은 `updated_at`을 올리고 `version_events`에 `value_standardized`(note `system: 옛 값 → 목록 값`)를 남긴다. SP 지정 값은 맵의 `sp_changed_by/at`을 갱신한다. 열린 에디터의 낡은 되쓰기는 그래프 GET의 `standardized_rev`(마지막 `value_standardized` 이벤트 id)를 PUT `base_standardized_rev`로 돌려받아 409로 막는다 — `updated_at`은 체크아웃 폴링마다 올라 쓸 수 없다.
- 버전 생성: 기존 버전(예: As-Is)의 노드/엣지 전체를 깊은 복사해 새 라벨(To-Be)로 생성. 권한·버전 워크플로 데이터 모델은 권한 설계 문서 참조(git history `2026-06-20-permission-management-design.md`).

## 3. 화면 / UX

### 3.1 캔버스 에디터 (React Flow 기반)
- 노드 추가/편집(제목·설명·유형)/삭제, 드래그 이동
- 노드 핸들 드래그로 선후 Edge 연결, Edge 삭제
- 출력 규칙(2026-10-01, 일반 맵·L5 연계 캔버스 공통, 단일 소스 `frontend/src/lib/output-rules.ts` ↔ `backend/app/subprocess.py` `find_output_rule_violations`): 출구(일반 노드는 `__primary__` 하나, 하위프로세스는 끝 키)마다 엣지 1개. **병렬 출구**(`nodes.parallel_outputs`, 또는 엣지 2개 이상이 전부 `gateway="parallel"`인 레거시 도출)는 2개 이상. 분기(decision)는 규칙 밖(택일 다중 출력). 시작(start)은 기본 병렬이라 규칙 밖이다: 연결 수를 따지지 않고 팬아웃은 병렬로 펄스하며 병렬 토글이 없다(택일 시작은 start 바로 뒤 decision, 사용자 결정 2026-10-02). 저장 체크리스트·게이트 6 라벨은 "갈래는 판단 노드나 병렬 출구로"(실패 필 "판단·병렬 없이 갈라짐"). 삽입 재연결 중 일시 초과는 허용하고 저장 체크리스트가 수동 저장·승인 시작을 막는다(자동 저장은 막지 않음). L5 확정 게이트 6과 동치. 병렬 토글은 노드 우클릭(하위프로세스는 끝별 하위 메뉴), AI `attributes.parallel`·CSV `Parallel` 열은 노드 기본 출구만 다룬다. 병렬을 끄면 그 출구 엣지의 레거시 `gateway=parallel`도 지운다(남기면 도출이 다시 병렬로 읽는다). 병렬 출구 노드는 테두리 안쪽에 옅은 링을 그린다. 흐름 펄스(렌더 전용): 병렬 갈래는 경로 75%까지 같은 박자로, 분기 갈래는 동시 출발→약 1초 뒤 함께 정지·반짝임→하나씩 반짝임→무작위 한 갈래만 50%까지 전진·나머지 페이드. 소스 노드 선택 시 채도↑·불투명·1.25배속, 형제 한 갈래 선택 시 나머지는 이번 회차 뒤 정지, L5 차콜 하늘에선 밝은 점. 핸들에 직접 놓은 연결은 잡은·놓은 핸들을 그대로 저장한다(삽입/교체 경로 포함).
- 하위프로세스 노드 핸들(2026-10-01): 들어오는 문은 네 변(`in`=좌 레거시, `in:top`·`in:right`·`in:bottom`)이며 받기 전용(연결 드래그 중에만 보임). 출구는 링크 맵의 끝마다 하나(`__primary__`=대표 끝, 그 외=끝 제목)이고 우측 한 점에 겹쳐 그려지며, 끝마다 위 출력 규칙이 적용된다. 끝이 2개 이상이면 라벨 우측에 출구 사용량/끝 수 배지(초과는 `+N`). 끝이 2개 이상인데 끝을 모르는 생성 경로(드롭존 앞/뒤·역방향 몸체 드롭)는 출구 선택 목록(`EdgeEndModal`, 대표 끝 첫 행)을 거친다. 출구 엣지에 라벨이 없으면 끝 제목을 **미러**(점선 알약·링크 아이콘, 저장 안 함)로 표시한다. 가운데 스왑은 양쪽 출력 + 한쪽 2개 이상이면 출력 자리 바꾸기 모달(짝=타깃만 교환, 라벨·끝 키는 노드에 잔류, 짝 없는 출력은 남김, 확인해야 실행). 펼침 게이트웨이는 끝별 호스트 엣지에만 매핑되고 점선이 흐른다. 생성 경로(컨설턴트 임포트·AI·CSV)가 새로 만드는 SP 엣지는 출구를 대표 끝(`__primary__`), 입구를 `in`에 붙인다(L6 임포트는 배치 결과의 변으로 `in:<변>`). 보조 끝 출구와 끝별 병렬은 캔버스에서만 만든다. 같은 맵 재가져오기는 기존 엣지의 끝·입구 변·선 모양·gateway를 (출발→도착) 쌍으로 이월한다(새 맵 만들기는 대표 끝). 확정 서명·변경 요약·비교 화면·AI 비교 보고서는 SP 출구 끝 키 변경을 내용 변경으로 세고(같은 쌍의 두 끝은 별개 엣지), 변·입구 위치 이동은 레이아웃이라 세지 않는다. 알려진 한계: 끝 키가 끝 제목이라 링크 맵이 끝을 개명·삭제하면 부모의 해당 엣지와 끝별 병렬 설정이 고아가 되고(별도 출구 그룹으로 세어져 게이트가 잡지 못함), 끝 제목이 `in`·`in:<변>`·변 이름이면 대표 끝으로 오분류된다(상세는 CLAUDE.md 하위프로세스 핸들 계약).
- 같은 핸들(변)로 모이는 엣지는 렌더 시 팬아웃(2026-09-30, `frontend/src/lib/edge-fanout.ts`): 핸들 앞 레인(14px + 10px 간격)에서 반경이 다른 원호로 접선 진입해 끝점에서만 만난다. 대향 진입은 먼 소스가 안쪽, 루프백(동측)은 가까운 소스가 안쪽. 곡선은 제어점 중첩, 직선은 끝점을 핸들 안에서 ±3.5px 분산. 저장 데이터·핸들 변은 불변(표시 전용), 에디터·비교 화면·SVG 미리보기(역행)에 적용
- 저장은 명시적 저장 버튼 + 주기적 자동 저장

### 3.2 계층 탐색 — 오버레이 스택 + 브레드크럼
사용자 제안(창 위에 창, 윈도우식)을 다음과 같이 다듬어 구현:

- 노드 **더블클릭 → 하위 맵이 오버레이 카드로 위에 쌓임**. 이전 캔버스가 가장자리에 살짝 보여 "창 위에 창" 멘탈 모델 유지
- 깊이 무제한 — 들어갈 때마다 카드가 겹겹이 스택
- 상단 **브레드크럼** (예: `홈 > 구매 > 발주 > 검수`)으로 현재 깊이 표시, 클릭 시 해당 레벨로 점프
- `ESC` 또는 카드 닫기 = 한 단계 복귀
- **자유 이동/리사이즈 가능한 MDI 창은 채택하지 않음** — 창 관리(겹침·포커스·최소화) 구현 비용이 크고, 여러 창이 열리면 어느 창이 어느 노드의 하위인지 추적이 어려움. 스택+브레드크럼이 같은 개념을 더 단순하게 전달

### 3.3 정렬
- **자동 정렬 버튼** — 레이아웃 엔진(dagre 또는 elkjs)으로 선후 흐름 기준 좌→우 자동 배치
- **선택 정렬** — 다중 선택 후 좌/우/상/하 맞춤, 가로/세로 등간격 분배

### 3.4 버전 관리 / 비교
- 맵 상세에서 버전 목록·생성(기존 버전 복제)·라벨 변경·삭제
- **비교 화면**: 두 버전을 좌우 나란히 읽기 전용 렌더 (1차). 노드 추가/삭제/변경 하이라이트는 §7 Phase B에서 구현
- **비교 화면 확장 (2026-09-18)**: 노드 위 속성 칩·조건·입출력 `+N −M` 요약(`lib/io-diff.ts`)과 변경 필드 힌트(`data.diffFieldStatus`), 속성 패널 "모두/변경만" 범위 토글, 실측 크기 기반 재배치. 세 번째 탭 **AI 요약** — FE가 계산한 병합 diff(`CompareDiffPayload`, 노드/엣지 각 200 상한, 추가 노드는 설명·역할·부서·시스템 동봉, `assignee` 실명 제외)와 흐름 문맥(변경 노드의 이웃 무변경 노드·남긴 노드 사이 모든 엣지, 엣지 400)·버전 파라미터 합계(`metrics`, 요약 탭과 동일)·입출력 항목 변경과 소비처(`io_changes`)를 `POST /api/maps/{id}/compare/ai-summary`로 보내 **개조식 보고서 4블록**(title·opening·`sections`=의도별 개정 요지·`impacts`=흐름·통제 영향·`unmentioned`=제출 코멘트 대비 미언급(`has_submit_note`)·`questions[]`=결재 전 확인 질문·closing; 요지 절 항목·영향·미언급은 공통 `{point, kind, refs}`이고 `kind`(added/removed/changed/increase/decrease/flow/control/risk/note, 미지 값은 서버가 note로)를 FE가 Lucide 아이콘+상태색으로 그린다)을 받는다(프롬프트 키 `compare_summary_contract`, 계량 `ai_usage_events kind=compare_summary`). 변경 목록 나열은 왼쪽 패널 몫이라 보고서에서 뺀다(2026-09-21). 서버는 맵 이름·오너 부서·제출자·제출 코멘트를 프롬프트 맥락으로 넣고, `ai_compare_summaries`에 (맵, base, target, 언어)당 1행을 캐시한다 — diff+언어+프롬프트 계약의 sha256이 같으면 모델 호출 없이 `cached=true`로 반환, `force`면 재생성 후 교체. FE는 AI 탭을 열 때만 호출한다(선행 생성 없음, 2026-09-20). `?base=&target=` 딥링크. **제출 코멘트 AI 초안(2026-09-21)**: 승인 요청 다이얼로그(에디터·설정>버전 패널 공용 `SubmitConfirmDialog`)의 "AI 초안" 버튼 → FE `lib/submit-note-draft.ts`가 최신 게시본(없으면 null=첫 제출) 대비 같은 페이로드로 `POST /api/maps/{id}/compare/submit-note-draft`(editor 게이트, 캐시 없음, `kind=submit_note`, 프롬프트 키 `submit_note_contract`) → 개조식 2~4줄을 textarea에 채운다(제출자가 고쳐 올림).
- **비교 대상 확장 (2026-10-02)**: 링크(`url`·`url_label`)가 비교 필드(`lib/diff.ts` FIELD_KEYS·속성 패널·확정 서명·AI 비교 페이로드)에 들어가고, 하위프로세스 출구 끝 변경은 엣지 변경으로 잡힌다(§3.1). 링크 정체성(`linked_map_id`·`placeholder_category_id`·`is_primary_end`·`follow_latest`)도 FE diff에 들어가 BE 확정 서명과 같은 집합이다. 알려진 한계: 비교 캔버스는 하위프로세스를 끝 핸들 없이 네 변 핸들로 그려, 한 SP의 두 끝이 같은 대상으로 가면 같은 변 핸들에서 나가는 두 엣지(팬 레인으로만 구분)로 보인다. 어느 끝인지는 변경 목록과 속성 패널의 출구 행에서만 드러나고, 그래서 SP 노드의 병렬 호버 배지도 비교 화면에서는 띄우지 않는다. 컨설턴트 임포트의 재전달 감지 서명은 전달 필드 전용이라 링크를 넣지 않는다.
- **승인자 착지 (2026-09-18)**: 내가 결재할 pending 버전이 있으면 에디터가 그 버전으로 착지(`?version=` 우선). 다른 버전에서는 상단 배너 링크 + 승인 탭 워크플로 섹션 덮개(`SectionOverlay`), pending 버전에는 "게시본과 비교" CTA(최신 게시본 ↔ pending 딥링크).

### 3.5 맵 목록
- 전체 맵 목록 (이름·설명·버전 수·수정일), 생성/삭제
- **업무 체계 보기 (2026-09-19)**: L5 포커스 드릴다운(`components/maps/framework-drill.tsx`) — 브레드크럼 + 형제(1):하위(2) 두 열, L5는 캔버스 카드, 소속 맵은 우측 요약(`category-summary-card.tsx`) 담당, 위치는 `bpm.home.frameworkDrill`로 영속. **탐색 플로팅 패널**(`framework-explorer-modal.tsx`, 계단식 트리 ↔ ERD식 다이어그램 `lib/framework-diagram.ts`, 우클릭 GoToMenu, `GET /categories/all` 클라이언트 검색 `lib/search`). `GET /categories/nodes`는 전 레벨 `l5_count`·`admin`, L5 전용 `canvas_state`·`slot_pending_count`를 함께 준다(FE/BE 동시 배포).

## 4. 인증 — Keycloak (OIDC)

- 같은 배포 서버의 Keycloak 사용: realm `ai-portal` (주소는 `.env`로 관리, 예: `http://<keycloak-host>:8080/realms/ai-portal`)
- frontend: OIDC Authorization Code + PKCE 로그인(`react-oidc-context`) → backend API 호출 시 Bearer 토큰
- backend: realm JWKS로 RS256 서명 검증(`pyjwt[crypto]`) 후 사용자 식별 — `created_by`에 기록
- **인증 모드(확정, 2026-08-19)**: backend `AUTH_MODE`(`keycloak`|`ldap`|`dev`, 비면 구 `AUTH_ENABLED`로 유도)가 유일한 스위치. frontend는 빌드타임 상수 없이 `GET /api/auth/mode`로 부팅 시 런타임 조회한다. 로컬 네이티브는 `AUTH_MODE` 미설정(=`dev`, 우회), 서버 compose는 `keycloak`. `/api/health`는 항상 인증 면제
- Keycloak에 public(PKCE) 클라이언트 등록 필요 — client_id `KEYCLOAK_CLIENT_ID`(예: `bpm-frontend`), redirect_uri는 앱 origin

## 5. 기술 스택 / 배포

| 레이어 | 선택 | 비고 |
|--------|------|------|
| frontend | Next.js + TypeScript + **@xyflow/react** (React Flow) | 캔버스/노드/엣지 에디터 표준 |
| backend | **FastAPI** + SQLAlchemy + Pydantic | 비동기 API, 검증은 Pydantic |
| db | PostgreSQL | |
| proxy | nginx — **서버 노출 포트 9900** | `/` → frontend, `/api` → backend |

- 접속: 우선 `http://<서버IP 또는 도메인>:9900` 포트 직접 접속 → 추후 서버 엣지 nginx(직접 편집 가능)에 도메인 라우팅 추가
- Keycloak(8080)은 이 compose 외부의 기존 서비스 — 주소는 `.env`로만 참조

## 6. 단계별 구현 순서 (제안)

1. ~~**스캐폴딩** — frontend/backend/nginx/compose + 로컬 네이티브 실행 확인~~ ✅
2. ~~**맵 CRUD + 캔버스 편집/저장** — 단일 레벨, 인증 없이~~ ✅
3. ~~**계층(드릴다운+브레드크럼) + 정렬**~~ ✅ — 캔버스는 (version, parent_node_id) 스코프, 저장은 스코프별 교체
4. ~~**버전 관리 + 비교 화면**~~ ✅ — 버전 복제(깊은 복사, ID 재발급)/이름변경/삭제, 두 버전 나란히 읽기 전용 비교
5. ~~**Keycloak 인증 연동**~~ ✅ — OIDC 로그인 + JWT 검증, AUTH_ENABLED 플래그로 로컬 우회
6. ~~**기능 확장 Phase A/B/C** — §7. 캔버스 UX → 데이터·조회 → 협업~~ ✅
7. ~~**서버 docker-compose 배포 (9900)**~~ ✅ — 런북 `docs/deploy/deploy.md`(Keycloak 로그인 + 사내 AD 동기화 포함). compose config 정적 검증 완료, 실제 빌드/기동은 서버에서
8. ~~**하위프로세스 참조 모델(Call Activity)**~~ ✅ — 인라인 계층 편집(`parent_node_id`) 폐기 → 평면 노드 + 다른 맵 링크(읽기전용 임베드·드릴인). 설계 `…/2026-06-20-subprocess-reference-model-design.md`
9. ~~**권한 관리(RBAC) 백엔드**~~ ✅ — 맵 가시성/소유자/협업자(user·dept·group 3종 principal)·승인자·버전 게시 워크플로·유저그룹. 게이트는 `DEV_ENFORCE_PERMISSIONS`로 로컬 검증. 설계 `…/2026-06-20-permission-management-design.md`

## 7. 기능 확장 (2026-06-12 확정)

⑤까지 완료 후, 배포 전 추가하기로 확정한 기능. Phase 단위로 구현·검증·커밋한다.

### Phase A — 캔버스 편집 경험

| 기능 | 설계 |
|------|------|
| **Undo/Redo** | 에디터 스코프 단위 클라이언트 히스토리 스택. Ctrl+Z / Ctrl+Shift+Z(또는 Ctrl+Y). 노드 추가·이동·삭제·연결·속성 변경 기록. 백엔드 변경 없음 |
| **마우스 위치 컨텍스트 메뉴** | 캔버스 우클릭 → 커서 위치에 메뉴, "노드 추가"는 그 좌표(screenToFlowPosition)에 생성. 노드 우클릭 → 편집/삭제/드릴다운, 엣지 우클릭 → 라벨 편집/삭제. 화면 가장자리에서 메뉴 위치 보정 |
| **자동 저장 + 이탈 경고** | 변경 2초 디바운스 자동 저장, 미저장 상태 `beforeunload` 경고 |
| **노드 색·모양 / 엣지 라벨** | `nodes.color` 컬럼 추가(헥스 문자열, 빈 값=기본). `node_type`(process/decision/start/end — 기존 컬럼 활용)별 모양 렌더. 사이드패널에서 타입·색 선택, 엣지 라벨(기존 컬럼) 편집 노출 |

### Phase B — 데이터·조회

| 기능 | 설계 |
|------|------|
| **노드 속성 확장** | `assignee`(담당자)/`department`(부서)/`system`(시스템)/`duration`(소요시간) 컬럼 추가, 사이드패널 편집 |
| **버전 비교 diff** | 복제 시 노드 ID가 재발급되므로 `source_node_id`(출처 노드 ID)를 기록해 계보로 매칭, 계보 없으면 (parent 스코프, title) 매칭. 비교 화면에서 추가=초록/삭제=빨강/변경=노랑 하이라이트 + 변경 필드 목록 |
| **노드 검색 (+초성)** | 버전 전체 노드 조회 API → 클라이언트 검색. 한글 초성 매칭(유니코드 분해, 의존성 없음) + 일반 부분 일치. 결과 클릭 시 해당 스코프로 점프 + 노드 하이라이트 |
| **PNG 내보내기** | 현재 캔버스 PNG 다운로드 (`html-to-image`) |

### Phase C — 협업 (체크아웃 + 코멘트)

| 기능 | 설계 |
|------|------|
| **체크아웃 잠금** | 버전 단위 — 편집 진입 시 체크아웃(`checked_out_by/at`), 소유자만 저장 가능. 타 사용자는 읽기 전용 + "○○님이 편집 중" 배너. 시간으로 풀리지 않는다(수동 해제·요청/이전·sysadmin 강제 인수, 결재 요청 시 해제). 예전 `CHECKOUT_TTL_MINUTES`는 쓰이지 않아 제거(2026-10-20) |
| **실시간 코멘트** | 노드 단위 코멘트 핀 + 스레드 패널(작성/해결). 5초 폴링으로 갱신 — WebSocket 미도입(추후 SSE 전환 가능). 작성자는 인증 사용자(`author`) |

**구현 순서 근거:** A는 프론트 중심(즉시 체감), B는 데이터 모델 확장(스키마 변경 동반), C는 신규 테이블·API(가장 큼). 각 Phase 종료 시 pytest/ruff/tsc/eslint/build 통과 후 커밋.

### 7.x 업무 체계 슬롯 수명주기 (2026-09-06)

- **슬롯** = `process_maps.category_id`(L5 소속, L5 전용) + `consultant_code`(재전달 결착 키). 변경 5액션 `assign·unassign·move·replace·delete`는 `POST /api/maps/{id}/slot-changes`(dry_run 미리보기) 한 곳으로 들어온다.
- **승인**: 요청자가 L5 직속 관리자/sysadmin이면 즉시 적용(화면은 안내 모달), 아니면 `ApprovalRequest(kind="fw_slot")`. 이동은 보내는·받는 L5 각 1명(동일인 1회). 결정은 `POST /api/approval-requests/{id}/decide`, 철회 `DELETE /maps/{id}/slot-changes/pending`.
- **적용**(`app/framework_slots.py apply_slot_change`): 데이터 변경 + 홈 L5 캔버스 draft 노드 재지정(대체·후계자 삭제, 엣지 유지) + `retired_to_map_id` 계보 + `framework_slot_events` 이력 + `fw_slot_applied` 알림. 해제·삭제 노드는 링크를 끊지 않고 미싱 룩으로 표시, 확정 게이트 `stale_link`가 잡는다.
- **가드**: `mode='normal'`만 슬롯 보유. 슬롯 맵의 `DELETE /maps/{id}`·`copy retire_source`는 409 → slot-changes. 임포트는 승인 없이 그대로(부트스트랩), 미배치 taskId 엣지는 플레이스홀더 노드로.

### 7.x 고아 참조 감사 (2026-09-09, 일반 사용자 오픈 2026-10-23)

- **대상 12곳**: 부서 경로 3(맵 부서 권한·그룹 부서 멤버·오우닝) + 리프 2(SP 지정 부서·노드 담당부서) + 사용자 login 5(오너·협업자·승인자·그룹 user 멤버·카테고리 권한자) + 이름 2(SP 담당자·노드 담당자). 유효 집합은 active 직원 기준(`app/ref_audit.py load_valid_sets`). 노드는 맵 단위 한 줄이고 고칠 대상은 작업본(없으면 게시본).
- **API**(로그인만 요구, 범위 밖은 403이 아니라 빈 목록): `GET /api/ref-audit`(actor 범위의 부서·사용자 카드, 줄마다 `outcome`·`reason`·`notify_to`, 노드 줄은 `node_titles`=그 버전에서 이 값을 가진 노드 제목, 정렬·상한 20, 곳 수는 `count`)·`GET /api/ref-audit/summary`(`actionable`=직접 고칠 곳 수, 빨간 점 소스)·`POST /api/ref-audit/preview`(쓰기 없는 판정)·`POST /api/ref-audit/apply`(다시 판정 후 결과별 적용·알림, 한 트랜잭션). 구 `/api/admin/ref-audit*`(sysadmin 전용 remap·notify)는 제거했다. 오너 교체는 `owner_assigned`, 못 고치는 줄은 수신자별 `ref_fix_requested` 1건. `GET /api/maps`의 `stale_ref_count`가 홈 배지·Issues 필터 소스인 것은 그대로.
- **불변식**: 판정은 `app/ref_audit_policy.py decide` 한 곳이고 sysadmin도 같은 규칙이다(결재 중 승인자 변경 금지·Owner 아닌 Editor 제거는 승인 요청·남의 점유 강탈 없음·게시본 직접 수정 없음, 노드는 점유한 작업본이나 새 Draft `Reference cleanup`에 쓴다). 오너·오우닝·SP 부서는 remove 불가, 부서 카드는 대체만. 이름 기반 참조는 이름이 그룹 키(동명이인 1명 active면 유효).
- **범위**(actor가 보는 줄): Editor 이상인 맵(sysadmin은 전 맵, 소프트삭제 맵의 오우닝 줄은 sysadmin만) · 관리하는 그룹 · 임명 관리가 가능한 카테고리. 범위가 비면 스캔하지 않는다.
- **결과 7종**: `direct`(바로 반영) · `checkout`(점유 없는 작업본을 점유하고 반영) · `new_draft`(게시본만 있어 새 Draft, 게시 필요) · `approval`(평소처럼 승인 요청) · `notify`(고칠 사람에게 알림, `notify_to{id,name,role: owner|holder}`) · `locked`(`reason`: in_workflow·request_pending·owner_left·in_approval·framework·not_eligible·group_inactive) · `pending`(작업본엔 고쳐졌고 게시본에만 남음). 경고 `no_access`(대체 담당자가 그 맵 열람 불가)·`no_new_grant`(공개 맵 viewer·주관 부서와 같은 부서라 새 권한 추가 생략)는 직접 고치는 결과에만 붙는다. 빨간 점 = `direct·checkout·new_draft·approval` 곳 수.
- **소스별 판정**(R = actor 맵 역할, sysadmin = owner):
  - 협업자·부서 권한(Editor 이상): viewer grant → direct. editor grant → R=owner면 direct(대기 중 다운그레이드 요청은 대체 처리), 아니면 approval(대체면 새 grant 즉시 추가, 옛 grant는 `permission_downgrade` 요청 · 재직 승인자가 없으면 오너에게 notify). 퇴직자가 점유·제출 중이면 locked in_workflow, 같은 grant에 대기 요청이 있으면(비오너) locked request_pending, owner grant는 locked owner_left(오너 줄에서 고침).
  - 오너(Owner): R=owner → direct(대체만, 후보는 `transfer_owner`와 같음: 명시 grant는 editor 이상, 명시 grant 없을 때만 주관 부서 소속. 후보 아니면 locked not_eligible, 퇴직 옛 오너 grant는 삭제). 아니면 locked owner_left.
  - 승인자(Owner): PENDING·APPROVED 버전이 있으면 누구든 locked in_approval. R=owner → direct, editor → notify(오너).
  - 주관 부서·SP 지정 부서/담당자(Owner): R=owner → direct(부서는 대체만), editor → notify(오너).
  - 그룹 멤버(그룹 관리자·sysadmin): direct. 그룹이 active가 아니면 locked group_inactive. 카테고리 권한자(임명 관리자·sysadmin): direct.
  - 업무 체계 캔버스의 모든 줄: locked framework. notify 수신자가 없거나 actor 자신이면 locked owner_left.
- **노드 줄**(Editor 이상, 맵 단위 한 줄, W = 게시본이 아닌 최신 버전): W 없음 → new_draft(게시본 복제, 점유=actor) · W가 DRAFT·REJECTED이고 점유=actor → direct · 점유 없음 → checkout(actor에게 대기 다운그레이드 요청이 있으면 locked request_pending) · 다른 재직자 점유 → notify(점유자) · 퇴직자 점유 → locked in_workflow · W가 PENDING·APPROVED → locked in_approval · 게시본에만 값 → pending. 부서는 리프명, 담당자는 직원 표시명으로 쓰고 해당 이름만 바꾸거나 빼며 중복은 합친다.
- **적용 순서**(`app/ref_audit_apply.py`): 422 검증(소스·kind 불일치, 제거 금지 소스의 remove, 무효 대체 값, pk 범위, targets ≤500) → 범위 안 맵 행 잠금 → 재스캔·재판정(`(target_id, from_value)`가 맞는 줄만) → 노드는 W 행을 잠그고 편집 가능·점유자를 다시 확인한 뒤 씀(어긋나면 `already_changed`) → grant 삭제·오너 교체 뒤 편집권 잃은 점유 해제 → 수신자별 알림 → 라우터에서 1회 commit.
- 화면: 설정 › 점검 › 고아 참조(누구나), 상단 이름 → 메뉴 설정 → 탭으로 빨간 점. 위쪽은 SVG 그림과 경우별 호버 8종, 아래는 부서(4:3, 모서리 2px)·사용자(정사각) 카드 그리드(섹션마다 이름·부가 줄 검색, 한 쪽 최대 3줄로 쪽 나눔, 2026-10-26), 카드 → 상세 창(맵·그룹·카테고리별 상자, 대체/제거, 미리보기, 맵 링크, 알림 수신자, 노드 줄 "노드 N개" 호버로 노드 제목, 적용).

### 7.x 실행 체크(Run) (2026-11-04)

게시본 위에서 실제 일 한 건(예: "11월 1차 입고 · LOT 2611-07")을 밟아 가며 노드별 진행·문제·코멘트를 남긴다. 맵 내용과 따로 저장한다(테이블 6종, §2). 데스크톱 전용, 감사 증적·첨부·노드 담당자 강제는 범위 밖.

- **대상**: 게시본(`published`)과 지난 게시본(`expired`, 시작 전 안내 단계 + 실행 중 안내 줄). Draft·pending·approved·rejected와 L5 연계 캔버스(framework)는 실행 메뉴가 꺼지고 이유를 툴팁으로 보인다. 실행은 `version_id` + 그 버전의 노드·엣지 id를 가리키고 노드 제목은 기록에 복사한다.
- **화면**: 맵 화면 `?run=<id>`가 실행 모드다(읽기 전용, 편집 동작·설계용 흐름 펄스 끔, 버전 필 잠김, PNG 내보내기 끔(단축키·우클릭·속성 패널 버튼, 실행 상태가 그림에 실리지 않게), 다른 맵의 실행을 가리키면 그 실행의 맵·버전 주소로 바꾼다). 헤더 "실행" 메뉴(진행 중 3줄 + 최근 끝난 1줄 · 새 실행, 모든 실행 보기는 머리 줄 오른쪽 아이콘 버튼·툴팁), 실행 바(참여자·진행 완료/전체·영구 보존·나만/공유·⋯ 메뉴 줄마다 아이콘), 노드 옆 버튼 줄(모달 없음, 완료 뒤 열린 단계가 하나면 선택이 넘어가고 반짝임, 대기 노드는 꺼진 완료에 올리면 "먼저 끝낼 단계" 팝오버 → 에디터 포커싱으로 이동, 갈래·출구 버튼에 올리거나 포커스하면 그 갈래 선만 살리고 같은 노드의 다른 갈래는 흐린다(렌더 전용 `data.runPreview`, `applyRunBranchPreview`)), 모든 실행 창(위 "이 맵 · 다른 맵" 칸 + 진행 중·끝남·요약 탭, 8줄 쪽 나눔. 다른 맵 = 내가 참여한 다른 맵의 실행, 줄마다 맵 이름, 누르면 그 맵의 실행 주소). 실행 캔버스는 연결 핸들을 감추고(`.bpm-run-canvas`) 실행 범례는 캔버스 오른쪽 위. 좌측 사이드바 위에 "아웃라인 · 실행" 전환이 붙고(실행 모드로 들어오면 실행 탭이 열림, 오른쪽 인스펙터 노드 속성과 함께 보려고 왼쪽, 사용자 결정 2026-11-05) 실행 탭은 상태 변경 이력과 코멘트를 최근 순으로 섞어 보인다(이어진 같은 날·같은 단계 줄은 한 묶음: 단계 이름은 머리에 한 번·바로 위와 같은 사람이면 이름 생략·날짜는 구분 줄, `lib/run-history.ts` `groupRunHistory`, 기본은 실행 전체이고 단계를 고른 동안 "이 단계" 버튼을 눌러야 고른 단계만(선택을 따라가고 선택이 풀리면 전체로, 사용자 요청 2026-11-05), 단계 이름을 누르면 그 단계로 이동하되 보기는 그대로, 줄에 올리면 그 노드에 IO 링크 호버와 같은 강조 링). 인스펙터의 맵·승인 탭은 꺼진다. 캔버스 워터마크는 게시 상태 대신 실행 이름(긴 이름은 글자를 줄여 한 줄, `getRunWatermarkFontSize`). 코멘트는 쓴 사람이 열린 실행에서 고치고(`edited_at`, "(수정됨)") 지운다(줄에 올리면 버튼, 지우기는 같은 버튼이 "지울까요?"로 바뀐 뒤 한 번 더). 공유 실행은 보이는 동안 10초 폴링이고 동작 응답은 늘 적용한다(낡은 폴링만 버림). 키보드(캔버스에 포커스가 있을 때, 실행 범례 "키보드" 칸): 방향키 = 그 방향의 가까운 노드(부채꼴 약 63도 안에서 진행 거리 + 옆 어긋남×2가 가장 작은 것, 아무것도 안 골랐으면 첫 할 단계) · Tab/⇧Tab = 흐름상 다음/이전 · N/⇧N = 다음/이전 할 단계(진행 중·문제·진행 가능, 흐름 순서로 돌아 감고 접힌 하위 맵 안이면 펼친다) · Enter = 버튼 줄(그 안 ←/→·Home/End 이동, Enter 누르기) · Esc = 단계로 돌아오기 → 선택 해제 · Ctrl/⌘+Z = 이 화면에서 내가 한 동작을 하나씩 되돌림(`use-run-session` 되돌리기 목록, 역동작은 `buildRunUndoSteps`: 시작↔시작 취소·문제↔해결·완료→완료 취소(+전 상태 복원)·완료 취소→같은 갈래로 다시 완료, 다른 기록까지 지운 cascade·downstream·역행 갈래는 목록을 비움, 다시 하기 없음, 입력 칸은 브라우저 되돌리기, 사용자 요청 2026-11-05). 키로 선택을 옮기면 캔버스에 남은 포커스(전에 누른 노드·줌 버튼)를 풀어 다음 Enter가 새 노드의 버튼 줄로 간다.
- **상태 규칙**: 저장은 손댄 노드의 수동 상태(`active`·`done`·`problem`)와 판단 선택 엣지(`chosen_edge_id`)·하위프로세스 출구(`exit_key`)뿐이고, `waiting`·`ready`·`skipped`는 매번 계산한다. start는 늘 완료, end는 살아 있는 앞 단계가 모두 완료면 완료. 살아 있는 엣지 = 출발이 건너뜀이 아닌 엣지이고, 출발이 완료된 택일 노드면 선택된 엣지만(하위프로세스 출구 택일은 고른 `exit_key`의 엣지만). 아직 완료 전인 택일 노드의 엣지는 모두 살아 있어 도착 노드는 대기로 읽힌다. 노드로 들어오는 살아 있는 엣지가 없으면 건너뜀, 있으면 출발이 모두 완료일 때 진행 가능. 택일·병렬은 출력 규칙(§3.1 `getOutputGroups`: start 기본 병렬·`parallel_outputs`·레거시 gateway)으로 읽고, 판단도 병렬도 아닌 레거시 갈라짐은 택일. 진행률 분모 = task·decision·subprocess 중 건너뜀이 아닌 것(하위프로세스는 하나). 진행률(`count_run_progress`)은 범위의 `closed`를 끈 채 계산해, 중단된 실행과 바로 완료한 하위프로세스의 범위도 닫기 전 분모를 유지한다. 모든 노드가 완료·건너뜀이면 실행이 자동으로 끝난다(`done`/`completed`).
- **전이표**: 진행 가능 → 완료·시작·문제 / 진행 중 → 완료·문제·시작 취소 / 문제 → 해결(진행 중)·완료 / 완료 → 완료 취소(뒤 단계를 손댔으면 409 `later steps already changed`, 화면은 함께 지울 뒤 단계를 나열한 확인 창(마우스로 열면 확인 버튼이 누른 자리, 키보드면 가운데에 확인 포커스)을 거쳐 `downstream=true`로 다시 보내 뒤 단계와 그 하위 범위 기록을 지운다. 하위 맵 안의 완료 취소는 완료된 바깥 호스트의 뒤 단계까지 같은 규칙. 지운 뒤 단계마다 이력 `cleared`, 코멘트·고정 버전은 남김, 사용자 결정 2026-11-05) / 대기·건너뜀 → 동작 없음. 완료에서 문제로 바로 가지 않는다. 판단 노드는 갈래 버튼 하나로 완료 + 선택, start·end는 직접 누르지 않는다. 서버가 실행 행을 잠근 채 전이·갈래·출구·뒤 단계 손댐을 다시 판정한다.
- **루프**: 역행 엣지(레이아웃 엔진 DFS `find_back_edges`, 에디터에 보이는 루프와 같은 판정)는 전파에서 뺀다. 판단 노드에서 역행 갈래를 고르면 고리 구간(역행 도착에서 정방향으로 닿고 출발로 닿는 노드)의 기록과 그 노드들이 연 하위 범위(고정 포함)를 지워 다시 밟게 한다(이력 `loop`, 완료 알림 없음).
- **하위프로세스 범위**: `scope_path` = 바깥에서 그 하위프로세스 노드까지 id를 `/`로 이은 경로(`""`=최상위, 캔버스 노드 키는 임베드 id 꼴 `host/sub`). 하위 맵 버전은 에디터 임베드와 같은 해석(`linked_version_id` 고정 또는 최신 추종)으로 첫 동작·코멘트 때 `run_scopes`에 고정한다. 게시본·지난 게시본만 들어가고 휴지통·미지정·L5 연계 캔버스 하위 맵은 422, 중첩은 5단계까지, 볼 수 없는(viewer 미만) 하위 맵에서의 동작은 403(`ERR_SUB_ACCESS`). 진행 가능한 바깥 노드는 하위 맵 안에서 시작·완료·문제 중 무엇을 해도 진행 중이 되고(`_ENTERING_ACTIONS`), 하위 끝에 닿으면 바깥 노드가 자동 완료(닿은 끝 = 출구, 바깥 노드를 다시 누르지 않는다. 택일인 레거시 갈라짐 호스트는 갈 길을 사람이 골라야 해 진행 중으로 남고, 화면이 그 바깥 노드로 선택을 옮겨 갈래 버튼을 보인다). 바깥 노드가 대기·건너뜀이면 하위 동작은 409, 바깥 노드를 바로 완료하면 덜 밟은 하위 범위는 `closed`(읽기 전용 409)이고, 그 뒤 코멘트로 처음 고정되는 범위(그 아래 포함)도 닫힌 채 고정한다(`_is_closed_on_first_pin`). 하위 기록이 있는 바깥 하위프로세스의 시작 취소·완료 취소는 `cascade=true`일 때만 진행한다(아니면 409): 화면이 "하위 맵 기록도 모두 취소돼요"를 한 번 보이고 다시 보내면 하위(중첩 포함) 상태를 지우고 고정 버전·코멘트는 남긴다(사용자 결정 2026-11-04). 하위 맵 안의 완료 취소는 완료된 바깥 노드의 뒤 단계를 손댔으면 막는다.
- **권한**: 시작 = 맵 viewer 이상(개인·공유 같음). 개인 실행은 시작한 사람만 본다(맵 오너·sysadmin도 404). 공유 실행은 맵 viewer가 읽고 상태 변경·코멘트는 참여자만. 참여자 후보 = `get_eligible_users`(재직 직원 중 맵 viewer 이상, 요청당 100명). 시작한 사람만 이름·참여자 편집·나만→공유(되돌릴 수 없음)·중단·다시 열기·삭제. 참여자 편집은 열린 실행만(끝난 실행은 409 `run is not open`, 다시 열고 초대). 영구 보존은 개인 = 본인, 공유 = 시작한 사람·맵 오너. 알림 끄기는 참여자 본인. 맵 접근을 잃으면 실행도 못 열고 알림도 끊긴다(기록은 남음). 휴지통 맵의 실행은 숨고(404, 상한에 안 셈) 영구 삭제 때 FK cascade로 지워진다.
- **하위 맵 기본 가림**: 하위 맵을 viewer 이상으로 볼 수 없는 사람에게는 그 범위와 그 아래 내용을 주지 않는다. 읽기 목록(실행 상세의 상태·범위·코멘트 수, 코멘트 목록, 알림 payload의 노드 제목, 대시보드 노드 제목)은 `app/run_access.py` `get_visible_scope_paths`·`is_scope_visible`로 거른다: 고정 행이 있고 그 맵과 모든 바깥 범위를 볼 수 있을 때만 보이는 기본 가림이다(고정이 사라진 범위는 아무에게도 안 보임. 코멘트 목록에서 고정된 범위를 볼 수 없으면 403, 고정 전 범위는 범위 그래프와 같은 사슬 검사(403·422)를 고정 없이 거쳐 빈 목록). 범위를 직접 짚는 요청(범위 그래프 `GET /runs/{id}/graph?scope=`, 노드 동작, 코멘트 쓰기)은 `run_service._assert_sub_runnable`이 범위 사슬 단계마다 하위 맵 viewer 이상을 확인해 403으로 막는다. 새 표면은 둘 중 맞는 쪽을 거친다.
- **상한**: 열린 실행은 개인 = 사람당 10(맵 합산), 공유 = 맵당 30(공유만 셈). 영구 보존은 공유 = 맵당 50, 개인 = 사람당 10(켤 때만 본다). 넘으면 409이고, 열린 실행 상한이면 새 실행 창이 내가 정리할 수 있는 실행부터 보인다.
- **알림 7종**(`run_` 접두, `app/run_notify.py`): `run_invited`(공유 시작·전환·참여자 추가) · `run_steps_done` · `run_problem` · `run_resolved` · `run_finished` · `run_stopped`(자동 중단은 `auto`) · `run_idle_warning`. 받는 사람 = 공유 실행 참여자 중 알림을 끄지 않고 맵 viewer 이상인 사람, 행동한 본인 제외. 개인 실행은 방치 경고만 본인에게, 코멘트만으로는 알림이 없다(코멘트는 앞뒤 공백을 걷어 빈 것은 422, 화면은 보내지 않고 토스트로 알린다). 완료는 받는 사람별로 같은 실행의 안 읽은 한 줄에 묶어 개수·행동한 사람·최근 제목을 갱신하고 끌어올린다. 문제는 하나씩 보내고, 표시 뒤 60초 안에 같은 사람이 같은 노드에 남긴 코멘트 앞 120자를 `snippet`으로 붙인다. 누르면 그 실행 화면(`/maps/{map}?version=&run=`). 맵이 휴지통이면 알림 목록·읽음 응답의 `map_in_trash`가 참이고 화면은 "맵 삭제 대기" 칩을 달아 실행으로 가지 않는다(알림 벨·홈 알림 줄은 꺼짐, 인박스 상세는 안내 문구, 복구하면 풀림). 맵을 영구 삭제하면(즉시·7일 만료 둘 다) 그 맵의 실행 알림을 지운다(`run_manage.delete_map_run_notifications`, 다른 알림은 남김). 인당 100개 캡 트리밍(`workflow._trim_notifications`): 들어오는 알림이 실행 알림이면 오래된 실행 알림(방금 만든 것 제외) → 오래된 읽은 비실행 알림 → 방금 만든 실행 알림 순이고 안 읽은 비실행 알림은 지우지 않는다. 비실행 알림이면 실행 알림부터 오래된 순, 그다음 나머지. 실행을 지우면 그 실행 알림도 지운다.
- **정리 잡**(`app/run_retention.py`, lifespan 루프 매일 03:30 KST, 결과는 `batch_job_runs` `run_retention` → 설정 Batch jobs 카드): 마지막 손댄 때(`last_activity_at`, 상태 변경·코멘트·공유 전환·중단·다시 열기만 갱신)부터 경고 일수(30)에 참여자에게 `run_idle_warning`, 자동 중단 일수 = max(중단, 경고 + 1)(기본 40, 같은 회차에 멈출 실행은 경고 없이 멈춤)에 `stopped`/`auto_stopped`. 끝난·중단된 실행은 `summarize_after`(끝난 날 + 30일, 다시 열기만 새로 셈, 보존 중이면 없음, 끝난 실행의 보존을 끄면 그날부터 30일)가 지나면 상태·코멘트·이력·범위 행을 지우고 `runs.summary`(result·started_at·ended_at·days·version_number·version_label·problem_steps·participants·starter)만 남긴다(`summarized`, 다시 열 수 없음, 요약은 지우지 않는다). 휴지통 맵 실행은 건너뛰고 잠긴 행은 `SKIP LOCKED`로 다음 날. 요약은 공유 = 맵 viewer, 개인 = 시작한 사람이 본다. 요약된 실행을 열면 캔버스는 닫힌 실행처럼 읽고(흐르는 점·동작 없음, 상세 `can_act`·`can_keep` false) 실행 바는 진행·영구 보존 대신 요약 줄(결과·기간·버전·문제 단계)을 보인다.
- **설정**: 숫자 7종은 sysadmin이 설정 › 실행 탭에서 바꾼다(`app_settings` `RunLimits`: `run_idle_warn_days` 30 · `run_idle_stop_days` 40 · `run_summary_days` 30 · `run_open_solo_cap` 10 · `run_open_shared_cap` 30 · `run_keep_shared_cap` 50 · `run_keep_solo_cap` 10, 일수 1~3650 · 상한 1~1000). 화면은 중단 ≤ 경고 저장을 막는다(`validateRunLimits`).
- **홈 대시보드**(맵을 고르지 않은 홈): 타일 5칸 = ① 결재 대기, ② 내가 낸 요청, ③ Check out 중 버전, ④ 진행 중 실행, ⑤ "알림 · 피드백"(옛 미읽음 알림·내 피드백 두 칸을 합친 한 칸). `/me/dashboard`의 `activity.runs_open`·`runs_problem`·`runs_idle`(내가 시작한 개인 + 참여한 공유, 맵 합산)과 급한 순 실행 줄 `runs` 30개(`is_idle` = 방치 경고를 넘김, 문제와 별개). 진행 중 실행·알림 · 피드백 타일은 이동하지 않고 타일 줄 아래에 목록을 펼친다(Check out 목록 포함 한 번에 하나, 펼친 타일은 `aria-pressed`). 실행 타일은 진행 중과 `runs_ended`(내가 참여한 최근 끝난 실행 10개, 완료·중단, 모든 맵, 끝난 순)가 모두 0이면 안 펼치고, 펼치면 진행 중 줄 아래 "최근 끝남" 칸이 있다. 알림 · 피드백 타일은 늘 펼친다. 실행 목록은 거르기(전체·문제·곧 중단·공유·나만)·정렬(급한 순·최근 활동·진행률 낮은 순·맵 이름), 알림 · 피드백은 왼쪽 알림(미읽음·전체 + 종류)·오른쪽 내 피드백(진행 중·전체 + 종류). 다른 화면으로 가는 줄·링크는 지연 이동(`useDelayedNav` 0.6초, 누른 목록을 레이어로 덮고 누르면 취소, 타일을 바꿔도 취소)이고 알림 읽음은 실제로 이동할 때 한다. 거르기·정렬은 localStorage `bpm.home.lists`. 프로필 알림 배지와 알림 · 피드백 타일은 같은 미읽음 수(알림 칸이 읽어 온·읽음 처리한 최신 값)를 쓰고, 펼친 목록 높이는 화면 높이에 맞춰 줄여 sticky 상단이 붙은 동안에도 아래 링크가 보인다.
- **맵과의 분리 · 이중 구현**: 실행 상태는 캔버스 렌더 전용(`data.runStatus`·`edge.data.runFlow`, `lib/run-view.ts`)이라 맵 저장·버전·비교·확정 서명·게이트·내보내기 어디에도 들어가지 않는다. 상태 계산은 `backend/app/run_graph.py`(서버 판정) ↔ `frontend/src/lib/run-graph.ts`(표시) 이중 구현이고 공용 사례 `backend/tests/fixtures/run_graph_cases.json`을 pytest·vitest가 같이 읽는다. 위상 순서는 라운드 단위 Kahn(라운드 안 id 순), `closed`는 계산을 마친 뒤 완료·문제 아닌 상태를 일괄 건너뜀으로 접는다. 한쪽을 고치면 사례와 양쪽을 같이 옮긴다.
- **API**: `POST·GET /api/maps/{id}/runs`(목록 `tab=open|ended|summary`·`q`·`mine`·`kept`·`page`) · `GET·PATCH(name·keep·muted)·DELETE /api/runs/{id}` · `POST /api/runs/{id}/actions`(`start`·`complete`·`problem`·`resolve`·`unstart`·`undo`, `edge_id`·`exit_key`·`cascade`·`downstream`) · `GET /api/runs/{id}/graph?scope=` · `GET·POST /api/runs/{id}/comments` · `PATCH·DELETE /api/runs/{id}/comments/{comment_id}`(쓴 사람·열린 실행) · `GET /api/runs/{id}/history?scope=&node_id=`(이벤트·코멘트 최근 순, 볼 수 있는 범위만, 300줄) · `GET /api/runs`(내가 참여한 실행 모든 맵 `tab`·`q`(실행·맵 이름)·`page`·`exclude_map_id`) · `POST /api/runs/{id}/share|participants|stop|reopen`. 스모크 `frontend/scripts/pw-smoke-run-*.mjs`(끝에서 끝까지는 `pw-smoke-run-check.mjs`, 키보드·빈 코멘트·하위 맵 끝 자동 완료·휴지통 알림은 `pw-smoke-run-keys.mjs`, 갈래 미리보기·뒤 단계 취소·코멘트 고치기/지우기·실행 탭·다른 맵 목록·홈 최근 끝남은 `pw-smoke-run-history.mjs`).

### 7.x 맵 정리 (2026-12-28)

설계: `docs/design/2026-12-28-map-cleanup-design.md`. 기준·제외·판정은 `app/map_cleanup.py` 한 곳.

- **흐름**: sysadmin이 후보를 골라 예고(`map_cleanup_notices`, 맵당 열린 예고 1건은 부분 유니크 인덱스) → 유예(기본 14일, 1~90) 안에 수정하거나 "계속 사용"이면 제외 → 나머지는 예정일 03:30 KST 작업(`batch_job_runs` `map_cleanup`)이 휴지통으로 옮긴다.
- **수정 판정은 `map_versions.content_edited_at`**(그래프 저장과 고아 참조 정리로 노드를 고칠 때만 갱신. 카탈로그 일괄 표준화는 뺀다). `updated_at`은 에디터를 열어 두기만 해도 check out 폴링이 올리므로 쓰지 않는다. 열어 본 기록은 서버에 없어 후속 조치로 치지 않는다. 공유·승인자·버전 이름 변경과 버전·코멘트·AI 대화 삭제는 그 자리에서 열린 예고를 `edited`로 닫는다(`close_notice_as_edited`, 지운 뒤 판정이 되돌아가지 않게).
- **알림은 사람당 1건**(사용자 결정 2026-12-28): `payload.maps`에 자기 맵 목록을 싣고, 알림함에서 체크박스로 계속 쓸 맵을 고른다. 대상은 오너와 직접 부여된 오너·에디터(재직자).
- **API**: `GET /api/admin/map-cleanup` · `POST …/notices` · `POST …/cancel`(sysadmin), `GET /api/map-cleanup/notices` · `POST /api/map-cleanup/keep`(editor 이상). 맵 목록·상세는 `cleanup_due_at`.
