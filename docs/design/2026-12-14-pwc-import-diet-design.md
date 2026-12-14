# PwC 임포트 다이어트 + 카탈로그 값 표준화 설계 (2026-12-14)

PwC 컨설턴트 인터뷰 JSON 전달물은 더 이상 임포트하지 않는다(사용자 결정 2026-12-14). 그 전용 필드·화면을 걷어내고,
목록 밖 시스템 값을 입력 그대로 받는 대신 카탈로그에서 일괄로 표준화하는 틀을 둔다. 화면 캡처가 담긴 계획서는
claude.ai artifact "PwC 임포트 다이어트 계획".

## 남기는 것 — 이름은 컨설턴트지만 AI L5 캠페인이 쓴다

임포트 엔드포인트 `POST /categories/import-interview`·엔진(`scripts/import_consultant.py`)·어댑터(`consultant_interview.py`)·
`consultant_canonical.py`·레이아웃, `process_maps.consultant_code`(AI task id `{L5}-NN`), `consultant_owner_pending`,
`nodes.placeholder_category_id`, `edges.gateway`, 노드 gmp·touch_time·forms·조건, 맵 sp_gmp·sp_*_condition·sp_*_forms,
등록 리포트 본체·맵 미리보기(`import-report/*`, `interview-preview.ts`).

## 단계 (한 단계 = 한 커밋 이상, 이 순서)

### D. Word 잔재 컬럼 물리 삭제
`process_maps.doc_name/doc_sections/doc_imported_at/doc_generated_at`, `nodes.section_anchor`, `interview_sessions.mode`
(`process_maps.mode`는 L5 캔버스가 쓰므로 유지). 모델 매핑·`_ADDED_COLUMNS`·기동 DROP 스텝을 한 커밋에.
contracts.md·CLAUDE.md의 "폐기 컬럼은 모델에서 지우지 않는다" 항목을 정리한다.

### A. 업로드 경로·외부 프롬프트 제거, 어댑터를 AI가 만드는 키로 축소
- FE: 설정 Framework 탭의 인터뷰 JSON 업로드·드라이런·적용, "외부 AI 프롬프트 복사"(설정 탭·캠페인 페이지),
  `interview-json-prompt-button.tsx`, `lib/interview-json-prompt.ts`, `lib/framework-import-parse.ts`.
- 어댑터에서 빼는 키(AI 캠페인 조립기가 만들지 않음): 0.3 `tasks[]`, `summary`·`openItems`·`sideNotes`, 행 `owner`·`approvers`·`unitId`,
  `framework.categories[].admins`, action `screen`·`dataForm`·`quote`, 엣지·entry `quote`, `tobe`(v1.10.0 To-Be 임포트).
- 등록 리포트의 거버넌스(오너·승인자 반영)·카테고리 관리자 구역과 그 decisions 전송 제거.
- 노드 설명 `Screen:`·`Quote:` 줄: AI 정정 라운드로 다시 보내는 것(`existing._KV_KEYS`, `assemble._INHERITED_ACTION_KEYS`의
  screen·quote)만 끊는다. 설명 글은 그대로, 역변환 때 걸러내는 파싱은 남긴다.
- 인터뷰 JSON 0.5 계약 문서·샘플도 같이 고친다(contracts.md "인터뷰 JSON 0.5 계약 3표면").

### C. 맵·L5 노트 통째 제거
모델 `MapNote`·`_ADDED_COLUMNS`의 `map_notes.edited_at`, `/maps/{id}/notes`·`/categories/{id}/notes` CRUD, 어댑터 `InterviewNote`·엔진 노트
적재, FE `map-notes-section.tsx`와 마운트(홈 맵 상세·에디터 Map 탭·L5 캔버스·SP 요약 모달), 리포트 "임포트 노트" 줄, i18n `notes.*`
(`feedback.notes.*`는 별개, 유지). 기동 시 `DROP TABLE map_notes`.

### B. 원문 폴백 제거 + 시스템 입력 규칙
- 컬럼 삭제: `nodes.system_fallback`, `process_maps.sp_{gmp,frequency,total_time,touch_time,system}_fallback`.
- **시스템 커밋 규칙**: 빈값 → 비움, 목록(값·별칭) 일치 → 정식 표기, 불일치 → **trim한 입력값 그대로**. 역할 `commit_role`과 같은 모양,
  반환값 하나. BE `commit_system` ↔ FE `commitSystem` 동치.
- **Other 입력**: 시스템 입력에서 `Other`를 고르면 입력칸이 열리고, 입력한 글이 시스템 값이 된다(Other 항목은 입구로 카탈로그에 남는다).
  입력 없이 닫으면 `Other` 그대로.
- **기존 데이터 이관(기동 스텝, DROP 전에)**: `system = 'Other'`이고 `system_fallback`이 비어 있지 않은 노드는 `system = system_fallback`
  (100자로 자름). 맵 `sp_system`도 같다. 나머지 원문 폴백 값은 버린다.
- 원문 메모 UI 전부(`map-fallback-notes.tsx`, `FallbackHint`의 메모 모드, 시스템 원문 선택창, SP 타일의 원문 표시), `PATCH /maps/{id}/fallback-notes`,
  CSV·Excel의 Other 원문 왕복(`formatSystemCell`·`resolveSystemFields`) 제거. `_graph_signature`에서 빠지므로 다음 AI 등록 한 번은 "변경"으로 잡힌다.

### E. 카탈로그 비표준 값 일괄 변경 (신규)
**목적**: 목록 밖 값이 입력 그대로 쌓이므로, 관리자가 그 값을 목록 값으로 한 번에 바꿔 점점 표준화한다. 고아 참조가 조직 밖 참조를
정리하듯, 값 표기를 정리한다.

- **대상(kind)**: `systems` = `nodes.system` + `process_maps.sp_system`, `roles` = `nodes.assignee_role` + `process_maps.sp_assignee_role`.
- **비표준 판정**: 저장값 v(빈값 제외)에 대해 `normalize_to_catalog(v, entries)`가 None이거나 v와 다르면 비표준.
  다르면(별칭·대소문자로 맞는 경우) `suggested = 정식 표기`. 시스템의 정확히 `Other`인 값도 비표준(suggested 없음).
- **API (sysadmin 전용)**:
  - `GET /admin/catalog-values/{kind}` → `[{value, suggested, node_count, map_count, version_count}]` (사용 건수 내림차순).
    node_count = 그 값을 가진 노드 행 수(모든 버전), map_count = 그 값이 나오는 맵 수(노드 버전의 맵 ∪ sp 값을 가진 맵), version_count = 바뀔 버전 수.
  - `POST /admin/catalog-values/{kind}/replace` `{value, to, add_alias}` → `{nodes, maps, versions}`.
    `to`는 카탈로그 정식 값이어야 한다(아니면 422). 정확히 `value`와 같은 행만 바꾼다(모든 버전: Draft·게시·만료·확정).
    승인·새 Draft를 만들지 않는다. 바뀐 버전마다 `updated_at`을 올리고(열린 에디터가 다음 저장 때 충돌로 알게) `VersionEvent(event_type="value_standardized", note="system: 설비 EAM → EAM")`.
    `add_alias`면 `value`를 `to` 항목의 별칭에 추가(이미 어떤 값·별칭과 겹치면 건너뜀, 별칭 상한 준수).
- **FE**: 설정 › 카탈로그 역할|시스템 탭의 카드 아래 "비표준 값" 구역. 지금의 "사용 중 값" 승격 칩(`available_systems`)을 대신한다.
  행: 값 · 노드 n · 맵 n · [바꾸기] [목록에 추가]. 바꾸기 창: 목록 값 고르기(`SearchSelect`, suggested가 있으면 미리 선택),
  "이 표기를 별칭으로 등록" `CheckInput` 기본 켜짐, 바뀔 건수 안내, 적용. 적용 후 목록·카탈로그 다시 읽기(`invalidateCatalogs`).
  "목록에 추가"는 기존 카드 초안에 항목 추가(저장은 카드의 저장 버튼). 비sysadmin에게는 구역을 그리지 않는다.
- 버전 이력 타임라인이 새 event_type을 모르면 표시 문구를 추가한다.
- **구현 메모(설계와 다르게 간 곳, 2026-12-15)**:
  - 열린 에디터 충돌 신호는 `updated_at`이 아니라 `standardized_rev`다. 그래프 PUT엔 기준 시각 검사가 없고(점유 잠금만), `updated_at`은
    체크아웃 폴링(10초)마다 onupdate로 올라 기준으로 쓸 수 없다. GET 그래프가 마지막 `value_standardized` 이벤트 id를 싣고, 에디터가
    PUT `base_standardized_rev`로 돌려보내면 그 뒤 표준화가 있었을 때 409("values were standardized", FE `apiError.valuesStandardized`).
    생략하면 검사하지 않는다(새 버전을 채우는 생성 경로). `updated_at`은 설계대로 올린다(인터뷰 충돌 경고 신호).
  - SP 지정 값(`sp_system`·`sp_assignee_role`)이 바뀐 맵은 버전 이벤트 없이 `sp_changed_by/at`을 갱신한다(SP 지정 변경 관례, 고아 참조 `sp_dept`와 같다).
    그래서 `version_count`는 노드가 바뀌는 버전 수다.
  - 시스템 `to`가 `Other`면 422 — Other 값은 그 자체가 비표준이라 바꿀 대상이 될 수 없다. FE 대상 목록에서도 뺀다.
  - 건수·교체 범위에 휴지통 맵도 들어간다(복구하면 같은 값으로 돌아오지 않게).
  - 카드에 저장 안 한 변경이 있으면 바꾸기를 막는다 — 바꾸기 뒤 목록 재조회가 카드 초안을 서버 값으로 덮는다.

## DB 삭제 방식 (D·C·B 공통)
`db.py`의 기존 `_drop_legacy_sp_description` 방식: `init_models()`에서 `inspect`로 있을 때만 `ALTER TABLE … DROP COLUMN` /
`DROP TABLE`, 스텝마다 트랜잭션, 테이블 DROP 실패는 로그만(컬럼 DROP 실패는 NOT NULL 잔존 컬럼이 INSERT를 500으로 만들어 기동을 멈춘다). 모델 매핑·`_ADDED_COLUMNS` 줄·DROP 스텝은 같은 커밋.
삭제 뒤 옛 이미지로 롤백하면 500 — 돌아갈 길은 pg_dump 복원뿐. dev(9901) 먼저. sqlite는 3.35+ DROP COLUMN.
