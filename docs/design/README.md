# 설계 기록 (Design Specs)

기능별 설계 스냅샷(날짜별). **main에 머지된 기능의 스냅샷은 폐기한다** — git history가 보존하므로 저장소에는 아직 소비될 문서만 남긴다(2026-08-12 정리, `docs/README.md` "문서 정리 정책"). 살아있는 명세는 `docs/spec.md`, 진행 로그는 `PROGRESS.md`.

남은 문서가 코드 주석(`// 설계: docs/design/…`)에서 참조되는 동안은 옮기거나 삭제할 때 `git grep "docs/design/"`으로 참조를 함께 정리한다. 폐기된 스냅샷의 주석 참조는 경로 없이 파일명만 남겨뒀다(git history에서 조회).

## 유지 중 (아직 소비될 문서)

- [컨설턴트 전사 프로세스 체계(7단계) 수용](2026-08-08-consultant-hierarchy-design.md) — 스키마·엔진(§5) 설계 원본(`models.py`·임포트 엔진이 주석으로 참조). canonical(§4)은 외부 전달 양식에서 **내부 IR로 강등**(2026-08-18) — 파일 로더·CLI·웹 canonical 임포트는 제거됨.
- [컨설턴트 인터뷰 결과 JSON 임포트(Phase 3 어댑터)](2026-08-18-interview-import-design.md) — 인터뷰 JSON→canonical 어댑터·다중 파일 웹 임포트·키 검증 dry-run·`map_notes` 테이블(노트는 2026-12-14 제거). 어댑터 계약의 원설계(`consultant_interview.py`·테스트가 주석으로 참조). 현행 계약은 `docs/samples/interview-json-0.5.md`.
- [PwC 임포트 다이어트 + 카탈로그 값 표준화](2026-12-14-pwc-import-diet-design.md) — 업로드·원문 폴백·맵 노트·Word 잔재 제거, 시스템 입력 규칙, 비표준 값 일괄 변경(브랜치 `feat/pwc-import-diet`).
- [맵 정리(테스트 맵 일괄 정리)](2026-12-28-map-cleanup-design.md) — 후보 기준·유예·묶음 알림·수정 판정(브랜치 `feat/map-cleanup`).

폐기(2026-11-05, main 머지 v1.5.0): 실행 체크 설계 `2026-11-04-run-check-design.md`와 구현 계획 `2026-11-04-run-check.md`(데이터 모델·상태 규칙·권한·알림·정리 잡·홈 대시보드 계약은 `docs/spec.md` §7.x로, 이중 구현·렌더 전용·기본 가림·cascade 불변식은 CLAUDE.md Lessons로 흡수, 코드 주석은 파일명만 유지). 폐기(2026-10-23, main 머지 v1.3.1): 고아 참조 일반 사용자 오픈 `2026-10-23-orphan-refs-open-design.md`(소스별 판정표·노드 버전 규칙·적용 순서는 `docs/spec.md` §7.x로, 공통 규칙 불변식은 CLAUDE.md Lessons로 흡수, 코드 주석은 파일명만 유지). 폐기(2026-10-21, 구현 완료 확인): 거버넌스 UX 확장 A/B/C `2026-08-08-governance-ux-design.md`(P0 라이프사이클 대칭화·C 승인 탭 통합+배지·B 카드 멤버 편집·A 게시 동봉 모두 main, 2026-08-14 전수 검증. 코드 주석은 파일명만 유지. 백로그 중 반려 사유는 `DecisionIn.reason`으로 구현, approve가 `applied`를 기록하는 어휘와 요청자 셀프 승인 허용은 원문 기록으로만 남음 — 검증 체크리스트 `docs/qa/governance-ux-checklist.md`도 함께 폐기, git history). 폐기(2026-10-02, 내보내기 열 선택으로 소비): 데이터 표면 패리티 `2026-08-24-data-surface-parity-design.md`(CSV GMP·항목별 폼 열과 Excel 열 확장은 내보내기 열 선택 체크박스의 선택 가능한 열로 흡수, `system_fallback` 자체 열 없음·IO 링크 제외 결정은 CLAUDE.md 노드 속성 체크리스트로 흡수, 실파일 dry-run 잔여는 인터뷰 임포트 설계에 남음). 폐기(2026-10-01, main 머지 완료): `2026-09-30-edge-fanout-design.md` · `2026-10-01-subprocess-ends-design.md`(불변식은 CLAUDE.md Lessons·`docs/spec.md` §3.1로 흡수, 코드 주석은 파일명만 유지). 폐기(2026-09-24, main 머지 완료): `2026-09-11-assignee-role-catalog-design.md` · `2026-09-12-catalog-alias-node-swap-design.md`(계약은 CLAUDE.md 카탈로그 커밋 규칙으로 흡수) · `2026-09-01-interview-import-v04-design.md`(0.5 계약 3표면으로 흡수). 폐기(2026-09-30): 0.4 결과 핸드오프 `2026-09-01-interview-import-v04-result.md`(불변식은 `docs/qa/interview-import-field-map.md`·`docs/lessons/canvas-react-flow.md` §6에 흡수, 실서버 점검 항목은 git history) · AI L5 캠페인 스펙 3종 `docs/superpowers/specs/2026-09-2*`(코드 주석은 파일명만 유지).
