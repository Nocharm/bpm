// 백엔드 REST 클라이언트. /api는 nginx(운영) 또는 next.config rewrites(로컬)가 backend로 프록시.

export type VersionStatus =
  | "draft"
  | "pending"
  | "approved"
  | "published"
  | "confirmed"
  | "rejected"
  | "expired";

export interface VersionSummary {
  id: number;
  label: string;
  status: VersionStatus;
  submitted_by: string | null;
  reject_reason: string | null;
  created_at: string;
  // 마지막 변경 시각 — 비교화면 버전 드롭다운 '변경날' 표시용
  updated_at: string;
  // 게시 시 부여되는 맵별 순차 번호(v1, v2…). 미게시는 null/미설정. 백엔드 추가 예정.
  version_number?: number | null;
}

// 버전 생애주기 이벤트 — git-log 타임라인 행 / version lifecycle event.
export interface VersionEvent {
  id: number;
  event_type: string;
  actor: string;
  note: string | null;
  created_at: string;
}

export interface VersionDetail extends VersionSummary {
  events: VersionEvent[];
}

export interface MapSummary {
  id: number;
  name: string;
  description: string;
  created_by: string | null;
  // 실소유자 로그인 — 오너 표기 폴백 기준. 임포트 맵은 created_by(임포터)와 다를 수 있다
  owner_id?: string | null;
  created_at: string;
  updated_at: string;
  // 서버가 산정한 호출자의 유효 역할 — 게이팅 단일 소스 (클라 재계산 폐기)
  my_role: "viewer" | "editor" | "owner" | null;
  // 맵 공개 범위 — Visibility 화면 표시·토글의 서버 진실
  visibility: "public" | "private";
  // 최신 버전(최대 id) 상태 — 홈 카드 표시용 (목록 응답에서만 채움)
  latest_version_status: VersionStatus | null;
  // 홈 대시보드 버전 탭 — 최신·라이브(published) 버전 번호(게시 전 드래프트는 null)
  latest_version_number?: number | null;
  published_version_number?: number | null;
  // H5b — 홈 카드 집계 (목록 응답에서만 채워짐): 전체 버전 수·라이브(published) 노드 수·허용 인원 수·소유자 직원명
  version_count?: number;
  node_count?: number;
  member_count?: number;
  owner_name?: string | null;
  // 소프트삭제 시각 — 휴지통(삭제 예정) 목록에서만 채워짐 (DL)
  deleted_at?: string | null;
  // 서브프로세스 지정 — NULL=미지정. 어트리뷰트·최근 변경 기록 (spec 2026-07-06)
  sp_designated_at?: string | null;
  sp_department?: string | null;
  sp_assignee?: string | null;
  sp_assignee_role?: string | null;
  sp_system?: string | null;
  sp_duration?: string | null;
  // 회당 파라미터 — sp 지정값 4종 (design 2026-07-13)
  sp_headcount?: string | null;
  // 담당자 기준 참고치 — 연결 맵 SP 노드의 annual_count/fte와 별개(호버 참고) (design 2026-09-03 §4)
  sp_annual_count?: string | null;
  sp_fte?: string | null;
  sp_cost_krw?: string | null;
  sp_cost_usd?: string | null;
  sp_url?: string | null;
  sp_url_label?: string | null;
  // sp_description 폐기(2026-08-31) — 지정 설명은 맵 description 단일 소스
  sp_changed_by?: string | null;
  sp_changed_at?: string | null;
  // 오우닝 부서 org_path — null=누락(레거시). 홈 배지·필터, 설정 표시 (spec 2026-07-10)
  owning_department?: string | null;
  // 낡은 부서·담당자 참조 수 — 홈 배지·Issues 필터 (design 2026-09-09)
  stale_ref_count?: number;
  // 맵 정리 예정일 — 이날 새벽 휴지통으로 옮긴다. 유효한 예고가 없으면 null (design 2026-12-28)
  cleanup_due_at?: string | null;
  // 맵 모드 — normal | framework(L5 연계 캔버스). 홈 분리(lib/map-mode)에 필요
  mode?: string;
  // 컨설턴트 업무 체계 카테고리 연결 — null=미연결(레거시). category_path는 응답 시 서버가 조립(비영속) (Phase 2)
  category_id?: number | null;
  category_path?: string | null;
  consultant_code?: string | null;
  // 오너 없이 임포트된 맵 — "Owner unconfirmed" 배지 (spec 2026-09-03 §5)
  consultant_owner_pending?: boolean;
  // framework 캔버스 전용 — 결착 카테고리(상세·목록 응답 모두 채움, 목록은 2026-09-21부터 — 홈 검색 결과 L5 카드) (design 2026-08-28 §8)
  linkage_category_id?: number | null;
  linkage_category_path?: string | null;
  // 확정 버튼 노출 여부 — sysadmin or 직속 L5 관리자만 true(상세 응답에서만 채움) (Track B Task 3)
  can_confirm?: boolean;
  sp_input?: string | null;
  sp_output?: string | null;
  sp_input_forms?: string | null;
  sp_output_forms?: string | null;
  // SP IO 항목 id — 지정 재저장 시 기존 id 승계 소스 (io-linking §3)
  sp_input_ids?: string | null;
  sp_output_ids?: string | null;
  // 인터뷰 승격 필드 — sp_gmp는 direct|indirect|non_gmp|null(미분류) (design 2026-08-19 §1.2)
  sp_start_condition?: string | null;
  sp_end_condition?: string | null;
  sp_gmp?: string | null;
  sp_touch_time?: string | null;
}

export interface MapDetail extends MapSummary {
  versions: VersionDetail[];
  // fw_slot 결정 버튼 노출 여부 — sysadmin or 직속 L5 관리자만 true(상세 응답에서만 채움) (Track C Task 3)
  can_decide_slot?: boolean;
}

export interface GraphNode {
  id: string;
  title: string;
  description: string;
  node_type: string;
  color: string;
  assignee: string;
  assignee_role?: string; // 단일값 역할 — 담당자 옆 표시. CSV Role 열·AI attributes.assignee_role로 왕복(2026-09-12), 빈값은 mergeNode pick이 기존 유지
  department: string;
  system: string;
  duration: string;
  // 회당 파라미터 — design 2026-07-13. 표시 순서는 lib/params.ts PARAM_FIELDS
  cost_krw?: string;
  cost_usd?: string;
  headcount?: string;
  annual_count?: string;
  fte?: string;
  // 7번째 회당 파라미터 — duration과 동일 H.MM 계약 (design 2026-08-19 §2)
  touch_time?: string;
  // 인터뷰 승격 필드 — input/output은 개행 구분 복수 (design 2026-08-19 §1.1)
  input?: string;
  output?: string;
  // 항목별 데이터 폼 — input/output 줄과 1:1 정렬(빈 줄=미지정) (2026-08-20)
  input_forms?: string;
  output_forms?: string;
  // IO 링크 — output_ids=원본 항목 id, *_links=미러의 원본 itemId, input_flags=필수/선택("optional"만 명시) (io-linking §3)
  output_ids?: string;
  input_links?: string;
  output_links?: string;
  input_flags?: string;
  start_condition?: string;
  end_condition?: string;
  // 활동별 GMP — 캔버스 필 태그, 재임포트가 못 덮는 검토값 (design 2026-08-20)
  gmp?: string;
  // 참조 링크 — 노드당 1개, 빈 값 허용 (CSV import design 2026-07-06)
  url?: string;
  url_label?: string;
  pos_x: number;
  pos_y: number;
  sort_order: number;
  // 다중 그룹(태그) 소속 — 노드가 여러 그룹에 동시 소속. 빈 배열=무소속
  group_ids: string[];
  // 서버 미전송(a60e18ee 평면화 이후) — 항상 undefined라 hasChildren은 늘 false. 구 인라인 계층 잔재
  has_children?: boolean;
  // 하위프로세스 참조 (node_type==="subprocess")
  linked_map_id: number | null;
  follow_latest: boolean;
  linked_version_id: number | null;
  // 플레이스홀더 출처 L5 — linked_map_id가 빈 SP만 의미 (design 2026-08-28 §10.1)
  placeholder_category_id?: number | null;
  // 출처 경로 — 응답 전용 트랜지언트(그래프 라우터 주입), PUT 에코는 서버가 무시
  placeholder_category_path?: string | null;
  // 노드 표시 폭 px — SP 그립 조절값(180~216), null=기본. 배치성이라 diff 제외 (2026-08-30)
  width?: number | null;
  // 대표 끝 (node_type==="end")
  is_primary_end: boolean;
  // 병렬로 켠 출구 키("__primary__" 또는 SP 끝 키) — 출력 규칙(lib/output-rules.ts). 레거시 응답엔 없을 수 있다
  parallel_outputs?: string[];
}

// 평면 그래프 조회용(검색·버전 diff) — 서버 응답(FlatNodeOut)은 계보(source_node_id)만 싣는다.
// parent_node_id는 서버 응답에 없고 FE가 합성한다(page.tsx 루트=null, lib/subprocess-embed buildCompositeTree의 임베드 자식)
export interface FlatNode extends GraphNode {
  parent_node_id: string | null;
  source_node_id: string | null;
}

// 엣지별 선 모양 — React Flow 엣지 type 문자열 그대로 저장(default=곡선, smoothstep=꺾은선, straight=직선)
export type EdgeLineStyle = "default" | "smoothstep" | "straight";

export interface GraphEdge {
  id: string;
  source_node_id: string;
  target_node_id: string;
  label: string;
  source_side: string;
  target_side: string;
  source_handle: string | null;
  target_handle: string | null;
  // ""=레거시 미지정(렌더는 꺾은선) — 백엔드 schemas.LineStyle과 동일 어휘
  line_style: EdgeLineStyle | "";
  // 임포트 출처의 게이트웨이 종별. "parallel"만 앱이 해석(§4 게이트 6 예외). 속성 없는 레거시 출구의 병렬 도출
  // (lib/output-rules.ts getOutputGroups)·병렬 배지·펄스·연결 판정에 쓰인다. 편집 UI 없음, 복사·복제 사본도 물려받는다
  gateway?: string | null;
}

// 업무 묶음(보이는 그룹 박스) — 부서/담당자별, 노드와 같은 (version, parent) 스코프 (Phase 2)
export interface GraphGroup {
  id: string;
  // 상위 그룹 id — 중첩(하위 그룹핑). null=최상위
  parent_group_id: string | null;
  label: string;
  color: string;
}

// 링크 대상 맵의 서브프로세스 지정 정보 — 노드에 복사하지 않는 라이브 참조 (spec 2026-07-06)
export interface SubprocessRef {
  designated: boolean;
  // 링크맵의 현재 이름 — subprocess 노드 라벨을 라이브로 따른다(맵 개명 즉시 반영). 영구삭제 맵은 null.
  name: string | null;
  // 링크맵 삭제됨 + 이양 후계자(살아있는 맵까지 추적) — 교체 CTA·추천 소스 (2026-08-30)
  deleted?: boolean;
  // 볼 수 없는 미지정 링크 맵이라 서버가 가렸다 — 그 맵을 읽는 조작(등록 요청·버전 고정)을 숨긴다 (리뷰 W-5)
  hidden?: boolean;
  successor_map_id?: number | null;
  successor_name?: string | null;
  // 살아 있지만 슬롯을 넘긴 맵 — 캔버스 stale 룩 + Replace CTA (spec 2026-09-06 §6.2)
  superseded?: boolean;
  // 슬롯 이력 시각 — 최신 변경(해제/삭제/이동…)·후계자로 받은 시각·맵 갱신 시각 (호버 패널·최근 이양 배지)
  slot_changed_at?: string | null;
  slot_changed_action?: string | null;
  succeeded_at?: string | null;
  map_updated_at?: string | null;
  department: string | null;
  assignee: string | null;
  assignee_role?: string | null;
  system: string | null;
  duration: string | null;
  // 회당 파라미터 — sp 지정값 4종 (design 2026-07-13)
  cost_krw: string | null;
  cost_usd: string | null;
  headcount: string | null;
  // 담당자 기준 참고치 — SP 노드 annual_count/fte 행 호버 힌트(노드 값과 별개) (design 2026-09-03 §4)
  annual_count?: string | null;
  fte?: string | null;
  // 7번째 파라미터 + 승격 필드 상속 소스 — SP 노드가 read-only 렌더 (design 2026-08-19 §3)
  touch_time: string | null;
  input: string | null;
  output: string | null;
  // 항목별 데이터 폼 — 링크 맵 sp_input_forms/sp_output_forms (read-only 상속 표시)
  input_forms: string | null;
  output_forms: string | null;
  // SP 지정 IO 항목 id — 링크 맵 sp_input_ids/sp_output_ids (io-linking §3)
  input_ids: string | null;
  output_ids: string | null;
  start_condition: string | null;
  end_condition: string | null;
  // 링크 맵 GMP 분류 — SP 노드 캔버스 필 상속 표시(read-only)
  gmp: string | null;
  url: string | null;
  url_label: string | null;
  // 링크맵의 체계 경로 — 캔버스 외부 L6 출신 배지 소스(라이브 파생) (design 2026-08-28 §8)
  category_path?: string | null;
  // 홈 L5 카테고리 id — 외부 L6 색상 키(같은 L5=같은 색), rename에도 안정 (2026-08-28 개선)
  category_id?: number | null;
  // backend literal key keeps sp_ prefix unlike siblings (schemas.py SubprocessRefOut.sp_description)
  sp_description: string | null;
}

export interface Graph {
  nodes: GraphNode[];
  edges: GraphEdge[];
  groups: GraphGroup[];
  // 권한 마스킹 — getResolvedGraph가 viewer 미만 호출자에게 200 + 빈 그래프 + locked:true 반환.
  // Permission masking — getResolvedGraph returns 200 + empty graph + locked:true for below-viewer callers.
  locked?: boolean;
  // linked_map_id별 지정 정보 — 경고·잠금·어트리뷰트 표시 소스 (JSON 키라 문자열 인덱스)
  subprocess_refs?: Record<number, SubprocessRef>;
  // 마지막 값 표준화 이벤트 id(없으면 0) — 에디터가 저장 때 baseStandardizedRev로 돌려보낸다 (design 2026-12-14 §E)
  standardized_rev?: number;
}

export interface VersionGraph {
  nodes: FlatNode[];
  edges: GraphEdge[];
  subprocess_refs?: Record<number, SubprocessRef>;
}

// 인증 토큰 — AuthGate가 로그인 후 주입. auth 비활성(로컬)이면 null로 유지.
let authToken: string | null = null;

export function setAuthToken(token: string | null): void {
  authToken = token;
}

// 부트 시 localStorage에서 즉시 시드 — 페이지 init의 setDevUser보다 먼저 도는 폴러
// (InboxBadge 등)의 첫 요청이 기본 유저로 나가는 레이스 방지 (QA C-5).
let devUser: string | null =
  typeof window === "undefined" ? null : window.localStorage.getItem("bpm.devUser");

export function setDevUser(loginId: string | null): void {
  devUser = loginId;
}

// HTTP 상태로 분기해야 하는 호출자(403 접근 게이트 등)용 — 메시지 형식은 기존 Error와 동일.
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body?: string, // 응답 원문 — getApiErrorDetail이 detail 추출에 사용
  ) {
    super(message);
    this.name = "ApiError";
  }
}

// 사용자 표시용 에러 문구 — ApiError JSON 본문의 detail 문자열만 추출, 그 외는 메시지 폴백.
export function getApiErrorDetail(err: unknown): string {
  if (err instanceof ApiError && err.body) {
    try {
      const parsed: unknown = JSON.parse(err.body);
      if (parsed && typeof parsed === "object" && "detail" in parsed) {
        const detail = (parsed as { detail: unknown }).detail;
        if (typeof detail === "string" && detail) return detail;
      }
    } catch {
      // JSON 아님(프록시 오류 등) — 전체 메시지 폴백
    }
  }
  return err instanceof Error ? err.message : String(err);
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  } else if (devUser) {
    headers["X-Dev-User"] = devUser;
  }
  const response = await fetch(`/api${path}`, {
    ...init,
    headers: { ...headers, ...init?.headers },
  });
  if (!response.ok) {
    // 서버 detail(검증 실패 사유 등)을 메시지에 포함 — 진단 용이
    const detail = await response.text().catch(() => "");
    // 원문(JSON body 포함)은 콘솔에 보존 — UI는 humanizeApiError로 정제 (spec 2026-08-14 §4)
    console.error(`API ${init?.method ?? "GET"} ${path} failed: ${response.status}`, detail);
    throw new ApiError(
      `API ${init?.method ?? "GET"} ${path} failed: ${response.status}${detail ? ` - ${detail}` : ""}`,
      response.status,
      detail,
    );
  }
  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

// ldap 모드 로그인 — 서버가 계정 존재 여부를 노출하지 않으므로(자격증명 vs 스로틀만 구분) 두 갈래만 본다.
export async function postLdapLogin(
  loginId: string,
  password: string,
): Promise<{ token: string; expiresAt: string }> {
  try {
    return await request<{ token: string; expiresAt: string }>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ loginId, password }),
    });
  } catch (e) {
    if (e instanceof ApiError && e.status === 429) {
      throw new Error("too-many-attempts");
    }
    throw new Error("invalid-credentials");
  }
}

export function listMaps(): Promise<MapSummary[]> {
  return request<MapSummary[]>("/maps");
}

export function createMap(
  name: string,
  description: string,
  visibility: MapSummary["visibility"],
  owningDepartment: string,
): Promise<MapDetail> {
  return request<MapDetail>("/maps", {
    method: "POST",
    body: JSON.stringify({
      name,
      description,
      visibility,
      owning_department: owningDepartment,
    }),
  });
}

// 맵 복사 — 새 맵의 초기 draft에 그래프 복제, 원본 오너 알림 (F12 재편)
// versionId: 원본 버전 선택(상태 무관) — 미지정이면 최신 게시본. 게시 이력 없는 맵은 409.
// retireSource: 오너 전용 — 원본을 "(Pending deletion)" rename 후 휴지통행 + 승인자·editor+ 알림
export function copyMap(
  mapId: number,
  name?: string,
  opts?: {
    owningDepartment?: string;
    versionId?: number;
    visibility?: "public" | "private";
    retireSource?: boolean;
  },
): Promise<MapDetail> {
  return request<MapDetail>(`/maps/${mapId}/copy`, {
    method: "POST",
    body: JSON.stringify({
      ...(name ? { name } : {}),
      ...(opts?.owningDepartment ? { owning_department: opts.owningDepartment } : {}),
      ...(opts?.versionId ? { version_id: opts.versionId } : {}),
      ...(opts?.visibility ? { visibility: opts.visibility } : {}),
      ...(opts?.retireSource ? { retire_source: true } : {}),
    }),
  });
}

// 노드 담당자/부서 후보 — 맵 조회권한(viewer+) 보유 직원 + 그 부서 (F5, 자유입력 폐기)
export interface EligibleAssignees {
  users: {
    id: string;
    name: string;
    department: string;
    korean_name?: string;
    korean_dept?: string;
  }[];
  departments: string[];
  // 부서명 → 한글 부서명 (dept_info 보유 부서만) — 부서 셀렉트 검색·한/영 표시
  dept_infos?: Record<string, { korean_name?: string }>;
}
export function getEligibleAssignees(versionId: number): Promise<EligibleAssignees> {
  return request<EligibleAssignees>(`/versions/${versionId}/eligible-assignees`);
}

export function updateMap(
  mapId: number,
  patch: { name?: string; description?: string },
): Promise<MapSummary> {
  return request<MapSummary>(`/maps/${mapId}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
}

// 이름 변경 요청 — editor는 즉시 적용 대신 pending ApprovalRequest(owner 승인 필요). owner/sysadmin은 updateMap 직접 사용.
export function createRenameRequest(mapId: number, toName: string): Promise<ApprovalRequest> {
  return request<ApprovalRequest>(`/maps/${mapId}/rename-requests`, {
    method: "POST",
    body: JSON.stringify({ to_name: toName }),
  });
}

export function getPendingRenameRequest(mapId: number): Promise<ApprovalRequest | null> {
  return request<ApprovalRequest | null>(`/maps/${mapId}/rename-requests/pending`);
}

export function withdrawRenameRequest(mapId: number): Promise<void> {
  return request<void>(`/maps/${mapId}/rename-requests/pending`, { method: "DELETE" });
}

// SP 등록(지정) 요청 — 미지정 맵을 플레이스홀더로 링크한 뒤 오너에게 지정을 요청 (spec 2026-07-19)
export function createSpDesignationRequest(
  mapId: number,
  fromMapId: number,
): Promise<ApprovalRequest> {
  return request<ApprovalRequest>(`/maps/${mapId}/sp-designation-requests`, {
    method: "POST",
    body: JSON.stringify({ from_map_id: fromMapId }),
  });
}

export function getPendingSpDesignationRequest(mapId: number): Promise<ApprovalRequest | null> {
  return request<ApprovalRequest | null>(`/maps/${mapId}/sp-designation-requests/pending`);
}

export function withdrawSpDesignationRequest(mapId: number): Promise<void> {
  return request<void>(`/maps/${mapId}/sp-designation-requests/pending`, { method: "DELETE" });
}

// 오우닝 부서 지정/변경 — owner/sysadmin 전용. 파생 editor가 새 부서를 따라간다 (spec 2026-07-10)
export function setOwningDepartment(
  mapId: number,
  owningDepartment: string,
): Promise<MapSummary> {
  return request<MapSummary>(`/maps/${mapId}/owning-department`, {
    method: "PUT",
    body: JSON.stringify({ owning_department: owningDepartment }),
  });
}

export function getMap(mapId: number): Promise<MapDetail> {
  return request<MapDetail>(`/maps/${mapId}`);
}

// 서브프로세스 지정/수정(upsert) — 오너 전용, 게시 버전 필수(409). 어트리뷰트는 사용처에 라이브 적용 (spec 2026-07-06)
export interface SubprocessDesignationBody {
  department: string;
  assignee?: string;
  assignee_role?: string;
  system?: string;
  duration?: string;
  // 회당 파라미터 — sp 지정값 4종 + touch_time (design 2026-07-13, 2026-08-19 §2)
  cost_krw?: string;
  cost_usd?: string;
  headcount?: string;
  // 담당자 기준 참고치 (design 2026-09-03 §4)
  annual_count?: string;
  fte?: string;
  touch_time?: string;
  // 시작·종료 조건 — 생략=미변경, ""=지움 (지정 모달 타일, 2026-09-03)
  start_condition?: string;
  end_condition?: string;
  url?: string;
  url_label?: string;
  input?: string;
  output?: string;
  // 항목별 데이터 폼 — input/output 줄과 1:1 정렬 (2026-08-20)
  input_forms?: string;
  output_forms?: string;
  // SP 지정 IO 항목 id (io-linking §3)
  input_ids?: string;
  output_ids?: string;
  description?: string;
}

// 임베드 체크 — 미리보기 iframe이 열 수 있는 URL인지 서버가 대상 헤더로 판정 (embed-check design 2026-07-08)
export interface EmbedCheck {
  embeddable: boolean | null; // null = 판정 불가(도달 실패) — 프론트는 기존 onLoad+타임아웃 동작 유지
}

export function checkEmbeddable(url: string): Promise<EmbedCheck> {
  return request<EmbedCheck>(`/embed-check?url=${encodeURIComponent(url)}`);
}

export function putSubprocessDesignation(
  mapId: number,
  body: SubprocessDesignationBody,
): Promise<MapSummary> {
  return request<MapSummary>(`/maps/${mapId}/subprocess-designation`, {
    method: "PUT",
    body: JSON.stringify(body),
  });
}

// 지정 해제 — 어트리뷰트는 서버에 유지(재지정 프리필), 멱등
export function deleteSubprocessDesignation(mapId: number): Promise<MapSummary> {
  return request<MapSummary>(`/maps/${mapId}/subprocess-designation`, {
    method: "DELETE",
  });
}

// 인터뷰 승격 필드 부분 갱신 — SP 지정 여부와 무관한 검토 편집 경로. 필드명은 sp_ 접두 없이
// 컬럼과 1:1(서버가 매핑), 언급 없는 필드는 유지·""=소거 (design 2026-08-19 §5)
export interface ProcessFieldsBody {
  start_condition?: string;
  end_condition?: string;
  gmp?: string;
  duration?: string;
  touch_time?: string;
  system?: string;
}

export function patchProcessFields(mapId: number, body: ProcessFieldsBody): Promise<MapSummary> {
  return request<MapSummary>(`/maps/${mapId}/process-fields`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

// SP 역참조 — 지정 메타(버전·시점·행위자) + 이 맵을 링크한 부모 맵 목록 (design 2026-07-18)
export interface SubprocessUsedBy {
  map_id: number;
  name: string;
  owning_department: string | null;
  node_count: number;
}

export interface SubprocessUsage {
  designated: boolean;
  designated_at: string | null;
  changed_by: string | null;
  changed_at: string | null;
  // 지정은 최신 게시본 라이브 참조 — 버전을 박제하지 않으므로 응답 시점에 해석된 값
  designated_version_id: number | null;
  designated_version_number: number | null;
  designated_version_label: string | null;
  used_by: SubprocessUsedBy[];
  hidden_count: number; // 존재하지만 열람 권한이 없어 이름을 숨긴 부모 맵 수
}

export function getSubprocessUsage(mapId: number): Promise<SubprocessUsage> {
  return request<SubprocessUsage>(`/maps/${mapId}/subprocess-usage`);
}

export interface LibraryProcess {
  map_id: number;
  name: string;
  latest_version_id: number | null;
  latest_published_version_id: number | null;
  refs: number[];
  // 미지정 맵 옵트인(include_undesignated) 도입으로 행별 지정 여부 동봉 (spec 2026-07-19)
  designated: boolean;
  // 호출자의 유효 역할 — 라이브러리 권한 필터(pill)의 서버측 단일 소스, sysadmin은 "owner" (2026-09-07)
  my_role: "owner" | "editor" | "viewer" | null;
  // 지정 어트리뷰트 — 미지정 행은 항상 null(잔존값 마스킹) (spec 2026-07-06/19)
  department: string | null;
  assignee: string | null;
  assignee_role?: string;
  system: string | null;
  duration: string | null;
  // SP 파라미터 4종 — 피커 미리보기 목업 "전체 파라미터" 소스, 마스킹 규칙 동일 (2026-08-30)
  touch_time: string | null;
  cost_krw: string | null;
  cost_usd: string | null;
  headcount: string | null;
}

// includeUndesignated: 미지정 맵도 포함(가시성 필터는 서버) — 피커 "Show unregistered maps" 토글용
export function listLibraryProcesses(includeUndesignated = false): Promise<LibraryProcess[]> {
  return request<LibraryProcess[]>(
    includeUndesignated ? "/library/processes?include_undesignated=true" : "/library/processes",
  );
}

export function getResolvedGraph(
  mapId: number,
  followLatest: boolean,
  pinned: number | null,
): Promise<Graph> {
  const params = new URLSearchParams({ follow_latest: String(followLatest) });
  if (pinned !== null) params.set("pinned", String(pinned));
  return request<Graph>(`/library/processes/${mapId}/resolved?${params.toString()}`);
}

export function createVersion(
  mapId: number,
  label: string,
  sourceVersionId: number | null = null,
): Promise<VersionSummary> {
  return request<VersionSummary>(`/maps/${mapId}/versions`, {
    method: "POST",
    body: JSON.stringify({ label, source_version_id: sourceVersionId }),
  });
}

export function renameVersion(
  versionId: number,
  label: string,
): Promise<VersionSummary> {
  return request<VersionSummary>(`/versions/${versionId}`, {
    method: "PATCH",
    body: JSON.stringify({ label }),
  });
}

export function deleteVersion(versionId: number): Promise<void> {
  return request<void>(`/versions/${versionId}`, { method: "DELETE" });
}

// 휴지통(삭제 예정) — 소프트삭제 맵 목록(오너 본인/sysadmin 전체) + 복구 (DL)
export function listDeletedMaps(): Promise<MapSummary[]> {
  return request<MapSummary[]>("/maps/deleted/list");
}
export function restoreMap(mapId: number): Promise<MapSummary> {
  return request<MapSummary>(`/maps/${mapId}/restore`, { method: "POST" });
}
// 휴지통 즉시 영구삭제 — sysadmin 전용, 7일 보존 대기 없이 바로 제거
export function purgeMap(mapId: number): Promise<void> {
  return request<void>(`/maps/${mapId}/permanent`, { method: "DELETE" });
}

// ── 맵 정리(테스트 맵 일괄 정리) — 설계: docs/design/2026-12-28-map-cleanup-design.md ──

export type CleanupReason = "few_nodes" | "few_steps" | "no_edges" | "test_name" | "stale_draft";

export interface CleanupMapRow {
  map_id: number;
  name: string;
  owner_id: string | null;
  owner_name: string | null;
  owning_department: string | null;
  created_at: string;
  last_activity_at: string;
  version_count: number;
  latest_version_label: string | null; // 가장 나중에 만든 버전
  latest_version_status: VersionStatus | null;
  linked_map_names: string[]; // 이 맵이 서브프로세스로 쓰는 다른 맵
  node_count: number; // 노드가 가장 많은 버전 기준
  step_count: number; // 위에서 Start·End를 뺀 수
  edge_count: number;
  reasons: CleanupReason[];
  preselected: boolean;
  recipients: { login_id: string; name: string }[];
  kept_at: string | null; // 전에 "계속 사용"으로 답한 시각
  due_at: string | null; // 예고한 맵만
  noticed_at: string | null;
}

export interface MapCleanupLists {
  candidates: CleanupMapRow[];
  scheduled: CleanupMapRow[];
}

export interface CleanupSendResult {
  created: number[];
  notified: number;
  skipped: { map_id: number; reason: "scheduled" | "not_eligible" }[];
}

export type CleanupState =
  | "scheduled"
  | "kept"
  | "edited"
  | "excluded"
  | "deleted"
  | "cancelled"
  | "trashed"
  | "restored";

export interface CleanupNoticeState {
  notice_id: number;
  map_id: number;
  name: string;
  due_at: string;
  state: CleanupState;
}

export function getMapCleanup(quietDays: number): Promise<MapCleanupLists> {
  return request<MapCleanupLists>(`/admin/map-cleanup?quiet_days=${quietDays}`);
}

export function sendCleanupNotices(
  mapIds: number[],
  graceDays: number,
  quietDays: number,
): Promise<CleanupSendResult> {
  return request<CleanupSendResult>("/admin/map-cleanup/notices", {
    method: "POST",
    body: JSON.stringify({ map_ids: mapIds, grace_days: graceDays, quiet_days: quietDays }),
  });
}

export function cancelCleanupNotices(mapIds: number[]): Promise<{ map_ids: number[] }> {
  return request<{ map_ids: number[] }>("/admin/map-cleanup/cancel", {
    method: "POST",
    body: JSON.stringify({ map_ids: mapIds }),
  });
}

export function listCleanupNoticeStates(noticeIds: number[]): Promise<CleanupNoticeState[]> {
  const params = new URLSearchParams(noticeIds.map((id) => ["ids", String(id)]));
  return request<CleanupNoticeState[]>(`/map-cleanup/notices?${params.toString()}`);
}

/** 고른 맵을 정리 대상에서 뺀다 — 실제로 빠진 맵 id만 돌아온다(권한 없음·이미 닫힌 예고는 제외). */
export function keepCleanupMaps(mapIds: number[]): Promise<{ map_ids: number[] }> {
  return request<{ map_ids: number[] }>("/map-cleanup/keep", {
    method: "POST",
    body: JSON.stringify({ map_ids: mapIds }),
  });
}

export function deleteMap(mapId: number): Promise<void> {
  return request<void>(`/maps/${mapId}`, { method: "DELETE" });
}

export function getGraph(versionId: number): Promise<Graph> {
  return request<Graph>(`/versions/${versionId}/graph`);
}

export function getFullGraph(versionId: number): Promise<VersionGraph> {
  return request<VersionGraph>(`/versions/${versionId}/graph/all`);
}

// ── 체크아웃 / 코멘트 (spec §7 Phase C) ──────────────────

export interface CheckoutState {
  checked_out_by: string | null;
  checked_out_at: string | null;
  mine: boolean;
  // L5 캔버스 확정 요청 대기 중 — 결정권자만 점유할 수 있어 읽기 전용 (리뷰 E-1, 다른 응답은 생략)
  confirm_pending?: boolean;
}

export function acquireCheckout(
  versionId: number,
  force = false,
): Promise<CheckoutState> {
  return request<CheckoutState>(`/versions/${versionId}/checkout`, {
    method: "POST",
    body: JSON.stringify({ force }),
  });
}

export function releaseCheckout(versionId: number): Promise<void> {
  return request<void>(`/versions/${versionId}/checkout`, { method: "DELETE" });
}

// 점유권 이전 — 현 보유자가 다른 편집자에게 점유권 넘김 / Transfer checkout to another editor
export function transferCheckout(versionId: number, to: string): Promise<void> {
  return request<void>(`/versions/${versionId}/checkout/transfer`, {
    method: "POST",
    body: JSON.stringify({ to }),
  });
}

// 점유권 요청 — 미보유 편집자가 보유자에게 요청 발송 / Request checkout from holder
export function requestCheckout(
  versionId: number,
): Promise<{ id: number; requested_by: string }> {
  return request<{ id: number; requested_by: string }>(
    `/versions/${versionId}/checkout/request`,
    { method: "POST" },
  );
}

// 점유 요청 대기 목록 항목 / Checkout request queue item (backend CheckoutRequestQueueOut).
export interface CheckoutRequestQueue {
  id: number;
  version_id: number;
  requested_by: string;   // login_id
  status: string;
  created_at: string;
  map_id: number;
  map_name: string;
  version_label: string;
}

// 대기 중인 점유 요청 목록 — sysadmin은 전체, 그 외는 처리 권한(보유자/소유자)이 있는 것만 /
// Pending checkout requests: sysadmin sees all; others see only those they can act on.
export function getPendingCheckoutRequests(mapId?: number): Promise<CheckoutRequestQueue[]> {
  const qs = mapId != null ? `?map_id=${mapId}` : "";
  return request<CheckoutRequestQueue[]>(`/checkout-requests/pending${qs}`);
}

// 점유권 요청 결정 — 보유자/소유자/sysadmin이 승인 또는 거절 / Approve or reject a checkout request
export function decideCheckoutRequest(requestId: number, approve: boolean): Promise<void> {
  return request<void>(`/checkout-requests/${requestId}/decide`, {
    method: "POST",
    body: JSON.stringify({ approve }),
  });
}

// 점유권 요청 철회 — 요청자 본인이 자신의 미결 요청을 거둠 / Requester withdraws own pending request.
export function withdrawCheckoutRequest(requestId: number): Promise<void> {
  return request<void>(`/checkout-requests/${requestId}/withdraw`, { method: "POST" });
}

export interface CommentItem {
  id: number;
  node_id: string;
  author: string;
  body: string;
  resolved: boolean;
  created_at: string;
}

export function listComments(versionId: number): Promise<CommentItem[]> {
  return request<CommentItem[]>(`/versions/${versionId}/comments`);
}

export function createComment(
  versionId: number,
  nodeId: string,
  body: string,
): Promise<CommentItem> {
  return request<CommentItem>(`/versions/${versionId}/comments`, {
    method: "POST",
    body: JSON.stringify({ node_id: nodeId, body }),
  });
}

export function updateComment(
  commentId: number,
  resolved: boolean,
): Promise<CommentItem> {
  return request<CommentItem>(`/comments/${commentId}`, {
    method: "PATCH",
    body: JSON.stringify({ resolved }),
  });
}

export function deleteComment(commentId: number): Promise<void> {
  return request<void>(`/comments/${commentId}`, { method: "DELETE" });
}

// baseStandardizedRev — 읽을 때 받은 standardized_rev. 그 뒤 관리자가 값을 표준화했으면 409로 낡은 값 되쓰기를 막는다.
// 생략하면 서버가 검사하지 않는다(새 버전을 채우는 생성 경로).
export function saveGraph(versionId: number, graph: Graph, baseStandardizedRev?: number): Promise<Graph> {
  const body = baseStandardizedRev === undefined ? graph : { ...graph, base_standardized_rev: baseStandardizedRev };
  return request<Graph>(`/versions/${versionId}/graph`, {
    method: "PUT",
    body: JSON.stringify(body),
  });
}

// ── Version approval workflow (design 2026-06-14) ──────────

export interface PendingCheckoutRequest {
  id: number;
  requested_by: string;
  created_at?: string | null;
}

export interface WorkflowState {
  version_id: number;
  status: VersionStatus;
  submitted_by: string | null;
  reject_reason: string | null;
  // 현재 반려 상태를 만든 승인자(rejected일 때만) — 승인자 목록 'Rejected' 표시용
  rejected_by?: string | null;
  approvers: string[];
  approvals: string[];
  version_number?: number | null;
  checkout_holder?: string | null;
  // 점유 획득 시각(언제) · 출처(누구에게서) — 점유권 탭 provenance
  checkout_holder_since?: string | null;
  checkout_from?: string | null;
  // (deprecated) 단건 — 하위호환. 신규 UI는 pending_checkout_requests
  pending_checkout_request?: PendingCheckoutRequest | null;
  // 미결 점유 요청 전체(요청자 복수)
  pending_checkout_requests?: PendingCheckoutRequest[];
  // 이 버전과 함께 결정될 pending 가시성 변경(제출 시 번들) — R3 UI 대상, 타입만 선반영
  bundled_visibility?: { from_visibility: string; to_visibility: string; requested_by: string } | null;
  // 승인 단계 제출자가 퇴사·편집권 상실로 처리할 수 없음 — sysadmin 대신 게시·회수 노출 (리뷰 2026-10-19 B-4)
  submitter_unavailable?: boolean;
}

export interface Me {
  username: string;
  ai_enabled: boolean;
  // 편집용 매뉴얼 사이트 주소 — 비어 있으면 에디터 버튼 숨김 (F9)
  manual_url: string;
  // CSV 임포트 안내 문서 주소 — 비면 매뉴얼 버튼 숨김
  csv_manual_url: string;
  name: string;
  role: "admin" | "user";
  department: string;
  // 부서 소속 판정용 org_path(루트→리프) — 상세 멤버 하이라이트(HM-2)
  org_path: string;
  // BPM 시스템 관리자 여부 — sysadmin-only UI 게이팅 단일 소스
  is_sysadmin: boolean;
  // 내 상위 부서장 체인(리프→루트, 본인 제외) — 피커 Manager 라벨·승인자 우선 정렬
  manager_ids?: string[];
  // 서버가 산정한 대시보드 열람 가능 여부 — 설정 탭 노출 게이팅
  can_view_dashboard: boolean;
  // 카테고리 권한자로 직접 지정된 seed 카테고리 id 목록 — Framework 설정 탭 노출·위임 스코프 게이팅
  category_admin_root_ids?: number[];
}

export function getMe(): Promise<Me> {
  return request<Me>("/me");
}

// 홈 개인 대시보드 집계 — GET /me/dashboard 단일 응답 (결재·요청·점유·알림·피드백 수 + 목록 4종).
// 결재 대기 목록 자체는 listInboxApprovals가 담당하고 여기서는 건수만 온다.
export interface MeDashboardActivity {
  approvals_pending: number;
  requests_pending: number;
  checkouts_held: number;
  unread_notifications: number;
  feedback_mine: number;
  feedback_mine_open: number;
  // 직전 로그인(오늘 기록 제외) — 없으면 null
  last_login_at: string | null;
  // 내가 참여한 열린 실행 — 전체 수(runs 줄 상한과 무관), 그중 문제 노드가 있는 것, 방치 경고 일수를 넘긴 것(둘은 겹칠 수 있다)
  runs_open: number;
  runs_problem: number;
  runs_idle: number;
}

export interface MeDashboardCheckout {
  map_id: number;
  map_name: string;
  visibility: MapSummary["visibility"];
  version_id: number;
  version_label: string;
  version_number: number | null;
  checked_out_at: string | null;
  waiting_requests: number;
}

export interface MeDashboardRequest {
  kind: string; // ApprovalRequest.kind 또는 "checkout_transfer"
  id: number;
  map_id: number;
  map_name: string;
  status: string;
  created_at: string;
}

export interface MeDashboardEvent {
  event_type: string;
  map_id: number;
  map_name: string;
  version_id: number;
  version_label: string;
  version_number: number | null;
  actor: string;
  actor_name: string | null;
  note: string | null;
  created_at: string;
}

export interface MeDashboardCategory {
  category_id: number;
  name: string;
  level: number;
  linkage_map_id: number | null;
  l5_count: number;
  unconfirmed_count: number;
  slot_pending_count: number;
}

// 내가 참여한 열린 실행 한 줄 — 서버가 급한 순(문제 → 방치 → 다음)으로 정렬해 내려 준다
export interface MeDashboardRun {
  run_id: number;
  map_id: number;
  map_name: string;
  version_id: number;
  name: string;
  scope: "solo" | "shared";
  participant_count: number;
  state_kind: "problem" | "idle" | "next";
  // problem: 첫 문제 노드, next: 첫 진행 가능·진행 중 노드. 볼 수 없는 하위 맵 노드는 빈 문자열
  state_title: string;
  // state_title 말고 남은 같은 종류 노드 수
  state_more: number;
  // 방치 경고 일수를 넘김 — 문제가 있어도 true("곧 중단"은 문제와 별개)
  is_idle: boolean;
  // is_idle일 때만 채운다
  idle_days: number;
  stop_in_days: number;
  done: number;
  total: number;
  last_activity_at: string;
}

// 내가 참여한 최근 끝난 실행 한 줄(완료·중단, 모든 맵, 끝난 순)
export interface MeDashboardEndedRun {
  run_id: number;
  map_id: number;
  map_name: string;
  version_id: number;
  name: string;
  scope: "solo" | "shared";
  participant_count: number;
  status: "done" | "stopped";
  done: number;
  total: number;
  ended_at: string;
}

export interface MeDashboard {
  activity: MeDashboardActivity;
  checkouts: MeDashboardCheckout[];
  requests: MeDashboardRequest[];
  recent_events: MeDashboardEvent[];
  framework: MeDashboardCategory[];
  runs: MeDashboardRun[];
  runs_ended: MeDashboardEndedRun[];
}

export function getMeDashboard(): Promise<MeDashboard> {
  return request<MeDashboard>("/me/dashboard");
}

export interface EmployeeRow {
  login_id: string;
  name: string;
  title: string;
  source: string;
  role: string;
  department: string;
  korean_name: string;
  korean_dept: string;
  active: boolean;
  // env(BPM_SYSADMINS) 계산값 — 구 사용자 탭 흡수로 직원 목록에 노출
  is_sysadmin: boolean;
}

export function listEmployees(): Promise<EmployeeRow[]> {
  return request<EmployeeRow[]>("/employees");
}

export interface SyncSummary {
  scanned: number;
  upserted: number;
  deactivated: number;
  deleted: number;
  skipped: number;
  org_mismatches: number;
  truncated_levels: number;
  departments_upserted: number;
  title_refreshed: number | null;
  position_refreshed: number | null;
  position_unmatched: number | null;
  position_unmatched_sample: string[]; // 미매칭 EMPID 샘플(≤10) — 사번 포맷 진단
  aborted_reason: string | null;
}

export function syncEmployees(): Promise<SyncSummary> {
  return request<SyncSummary>("/employees/sync", { method: "POST" });
}

// ── 어드민 테이블 뷰어 (sysadmin 전용, 읽기전용) / Admin table viewer ──

export interface TableData {
  columns: string[];
  rows: Record<string, unknown>[];
  total: number;
  page: number;
  size: number;
}

export interface TableQuery {
  page?: number;
  size?: number;
  sort?: string;
  order?: "asc" | "desc";
  q?: string;
}

// 테이블 선택 pill — 이름 + 행수 / table selector pills: name + row count.
export interface TableInfo {
  name: string;
  count: number;
}

export function listDbTables(): Promise<TableInfo[]> {
  return request<TableInfo[]>("/admin/tables");
}

// 배치 작업 실행 기록 — 잡·결과별 최신 1행 (설정 Batch jobs 탭) / latest run per (job, outcome).
export interface BatchRun {
  job: string;
  outcome: "success" | "failure";
  ran_at: string;
  detail: string | null;
}

export function listBatchRuns(): Promise<BatchRun[]> {
  return request<BatchRun[]>("/admin/batch-runs");
}

// HR 전체 동기화 회차 이력 — 회차 요약 목록 + 펼칠 때 받는 바뀐 사람 목록 / HR full-sync run history.
export interface HrSyncPerson {
  login_id: string;
  name: string;
  department: string;
}

export interface HrSyncRun {
  id: number;
  ran_at: string;
  outcome: "success" | "failure";
  detail: string | null;
  scanned: number;
  created: number;
  deactivated: number;
  reactivated: number;
  deleted: number;
  skipped: number;
  duplicates: number;
  managed: number;
  mass_departure: boolean;
}

export type HrSyncChangeKind = "created" | "deactivated" | "reactivated" | "deleted" | "duplicates";

export interface HrSyncRunDetail extends HrSyncRun {
  changes: Record<HrSyncChangeKind, HrSyncPerson[]>;
}

export function listHrSyncRuns(): Promise<HrSyncRun[]> {
  return request<HrSyncRun[]>("/admin/hr-sync-runs");
}

export function getHrSyncRun(runId: number): Promise<HrSyncRunDetail> {
  return request<HrSyncRunDetail>(`/admin/hr-sync-runs/${runId}`);
}

// 백업 파일 관리 — 목록·온디맨드 실행·다운로드 (설정 Batch jobs 탭, sysadmin 전용).
export interface BackupFile {
  filename: string;
  size: number;
  modified_at: string;
}

export function listBackups(): Promise<BackupFile[]> {
  return request<BackupFile[]>("/admin/backups");
}

export interface BackupRunResult {
  // sqlite(로컬)=completed 즉시 파일 생성, postgres(서버)=requested — 사이드카가 수 초 내 수행
  status: "completed" | "requested";
  filename: string | null;
}

export function runBackupNow(): Promise<BackupRunResult> {
  return request<BackupRunResult>("/admin/backups/run", { method: "POST" });
}

// 백업 파일 다운로드 — request<T>는 json 계약이라 바이너리는 별도 함수(exportDbTableCsv와 동일 사유).
export async function downloadBackupFile(filename: string): Promise<Blob> {
  const path = `/admin/backups/${encodeURIComponent(filename)}`;
  const headers: Record<string, string> = {};
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  } else if (devUser) {
    headers["X-Dev-User"] = devUser;
  }
  const response = await fetch(`/api${path}`, { headers });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    console.error(`API GET ${path} failed: ${response.status}`, detail);
    throw new ApiError(
      `API GET ${path} failed: ${response.status}${detail ? ` - ${detail}` : ""}`,
      response.status,
      detail,
    );
  }
  return response.blob();
}

export function getDbTable(name: string, query: TableQuery = {}): Promise<TableData> {
  const params = new URLSearchParams();
  if (query.page) params.set("page", String(query.page));
  if (query.size) params.set("size", String(query.size));
  if (query.sort) params.set("sort", query.sort);
  if (query.order) params.set("order", query.order);
  if (query.q) params.set("q", query.q);
  const qs = params.toString();
  return request<TableData>(
    `/admin/tables/${encodeURIComponent(name)}${qs ? `?${qs}` : ""}`,
  );
}

// 전체 행 CSV 내보내기(페이징 없음) — text/csv 원문 그대로 반환, JSON 파싱 금지.
// request()를 그대로 쓰지 않는 이유: request<T>는 항상 response.json()을 반환해 raw text와 계약이 다름 —
// 베이스 URL·인증 헤더 규칙만 미러하는 별도 함수로 분리(기존 request의 다수 호출부 계약은 건드리지 않음).
export async function exportDbTableCsv(
  name: string,
  query: Pick<TableQuery, "sort" | "order" | "q"> = {},
): Promise<string> {
  const params = new URLSearchParams();
  if (query.sort) params.set("sort", query.sort);
  if (query.order) params.set("order", query.order);
  if (query.q) params.set("q", query.q);
  const qs = params.toString();
  const path = `/admin/tables/${encodeURIComponent(name)}/export${qs ? `?${qs}` : ""}`;
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  } else if (devUser) {
    headers["X-Dev-User"] = devUser;
  }
  const response = await fetch(`/api${path}`, { headers });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    // 원문(JSON body 포함)은 콘솔에 보존 — UI는 humanizeApiError로 정제 (spec 2026-08-14 §4)
    console.error(`API GET ${path} failed: ${response.status}`, detail);
    throw new ApiError(
      `API GET ${path} failed: ${response.status}${detail ? ` - ${detail}` : ""}`,
      response.status,
      detail,
    );
  }
  return response.text();
}

export function getWorkflowState(versionId: number): Promise<WorkflowState> {
  return request<WorkflowState>(`/versions/${versionId}/workflow`);
}

export function submitVersion(
  versionId: number,
  toVisibility?: "public" | "private",
  comment?: string,
): Promise<VersionSummary> {
  const body: Record<string, string> = {};
  if (toVisibility) body.to_visibility = toVisibility;
  if (comment) body.comment = comment;
  return request<VersionSummary>(`/versions/${versionId}/submit`, {
    method: "POST",
    ...(Object.keys(body).length > 0 ? { body: JSON.stringify(body) } : {}),
  });
}

export function approveVersion(versionId: number, comment?: string): Promise<VersionSummary> {
  return request<VersionSummary>(`/versions/${versionId}/approve`, {
    method: "POST",
    ...(comment ? { body: JSON.stringify({ comment }) } : {}),
  });
}

export function rejectVersion(
  versionId: number,
  reason: string,
): Promise<VersionSummary> {
  return request<VersionSummary>(`/versions/${versionId}/reject`, {
    method: "POST",
    body: JSON.stringify({ reason }),
  });
}

export function publishVersion(versionId: number, comment?: string): Promise<VersionSummary> {
  return request<VersionSummary>(`/versions/${versionId}/publish`, {
    method: "POST",
    ...(comment ? { body: JSON.stringify({ comment }) } : {}),
  });
}

export function withdrawVersion(versionId: number, comment?: string): Promise<VersionSummary> {
  return request<VersionSummary>(`/versions/${versionId}/withdraw`, {
    method: "POST",
    ...(comment ? { body: JSON.stringify({ comment }) } : {}),
  });
}

// 만료 버전 재게시 — 새 draft 반환 / Republish expired version (creates a new draft)
export function republishVersion(versionId: number): Promise<VersionSummary> {
  return request<VersionSummary>(`/versions/${versionId}/republish`, { method: "POST" });
}

export function listApprovers(mapId: number): Promise<string[]> {
  return request<string[]>(`/maps/${mapId}/approvers`);
}

// 승인자 지정 후보 — 맵 조회권한(viewer+) 보유 직원만 (AP)
export function listEligibleApprovers(mapId: number): Promise<DirectoryUser[]> {
  return request<DirectoryUser[]>(`/maps/${mapId}/eligible-approvers`);
}

// 편집자 목록 — 점유권 이전 대상 후보(editor+ 역할 보유) / Editors for checkout transfer
export function getMapEditors(mapId: number): Promise<DirectoryUser[]> {
  return request<DirectoryUser[]>(`/maps/${mapId}/editors`);
}

export function setApprovers(mapId: number, userIds: string[]): Promise<string[]> {
  return request<string[]>(`/maps/${mapId}/approvers`, {
    method: "PUT",
    body: JSON.stringify({ user_ids: userIds }),
  });
}

// ── 권한 관리 (collaborators / owner-transfer / visibility, Layer 2) ──────

export type PrincipalType = "user" | "department" | "group";
export type MapRole = "viewer" | "editor" | "owner";

export interface MapPermission {
  id: number;
  principal_type: string;
  principal_id: string;
  role: string;
  granted_by: string;
  // 부여 일시(KST ISO) — 협업자 행 메타. 레거시 행은 null 가능 (2026-10-01)
  granted_at?: string | null;
  // 서버 진실 pending 마커 — 다른 유저가 낸 다운그레이드/제거 요청도 조회 즉시 보이도록 (session-local 아님)
  pending_change?: { to_role: string | null; requested_by: string; request_id: number } | null;
}

// PATCH/DELETE 응답 봉투 — 다운그레이드/에디터제거는 즉시 적용 대신 pending 요청.
// pending=true 면 approval_request 만 채워지고 grant 는 그대로 (서버 진실 = 변경 없음).
export interface PermissionMutationResult {
  pending: boolean;
  permission?: MapPermission;
  deleted?: boolean;
  approval_request?: ApprovalRequest;
}

export interface ApprovalRequest {
  id: number;
  map_id: number;
  kind: string;
  payload: Record<string, unknown>;
  requested_by: string;
  status: string;
  decided_by: string | null;
  decided_at: string | null;
  decision_reason: string | null;
  created_at: string;
  map_name?: string | null; // 전역 승인 큐 응답에만 있다
}

export function listMapPermissions(mapId: number): Promise<MapPermission[]> {
  return request<MapPermission[]>(`/maps/${mapId}/permissions`);
}

export function addMapPermission(
  mapId: number,
  principalType: PrincipalType,
  principalId: string,
  role: "viewer" | "editor",
): Promise<MapPermission> {
  return request<MapPermission>(`/maps/${mapId}/permissions`, {
    method: "POST",
    body: JSON.stringify({
      principal_type: principalType,
      principal_id: principalId,
      role,
    }),
  });
}

export function changeMapPermission(
  mapId: number,
  permissionId: number,
  role: MapRole,
): Promise<PermissionMutationResult> {
  return request<PermissionMutationResult>(
    `/maps/${mapId}/permissions/${permissionId}`,
    { method: "PATCH", body: JSON.stringify({ role }) },
  );
}

export function removeMapPermission(
  mapId: number,
  permissionId: number,
): Promise<PermissionMutationResult> {
  return request<PermissionMutationResult>(
    `/maps/${mapId}/permissions/${permissionId}`,
    { method: "DELETE" },
  );
}

// 소유권 이전 — 즉시 적용. owner-1 불변식은 서버가 보장(클라 검증 폐기).
export function transferMapOwner(
  mapId: number,
  newOwner: string,
): Promise<{ owner_id: string; transferred: boolean }> {
  return request<{ owner_id: string; transferred: boolean }>(
    `/maps/${mapId}/transfer-owner`,
    { method: "POST", body: JSON.stringify({ new_owner: newOwner }) },
  );
}

// 가시성 변경 — 즉시 적용 안 됨. pending ApprovalRequest 반환(승인 시 적용).
export function requestVisibilityChange(
  mapId: number,
  toVisibility: "public" | "private",
): Promise<ApprovalRequest> {
  return request<ApprovalRequest>(`/maps/${mapId}/visibility-request`, {
    method: "POST",
    body: JSON.stringify({ to_visibility: toVisibility }),
  });
}

// pending 가시성 요청 조회 — 설정 마운트 시 pending 마커 복원 (없으면 null).
export function getPendingVisibilityRequest(
  mapId: number,
): Promise<ApprovalRequest | null> {
  return request<ApprovalRequest | null>(`/maps/${mapId}/visibility-requests/pending`);
}

// 본인 pending 승인 요청 철회 — permission_downgrade/visibility_change 전용 (204).
export function withdrawApprovalRequest(requestId: number): Promise<void> {
  return request<void>(`/approval-requests/${requestId}`, { method: "DELETE" });
}

// 맵의 승인 요청 목록 — collaborators 패널의 pending 다운그레이드 표시에 사용.
export function listApprovalRequests(mapId: number): Promise<ApprovalRequest[]> {
  return request<ApprovalRequest[]>(`/maps/${mapId}/approval-requests`);
}

// 교차맵 대기 승인 요청 — sysadmin 전역 큐(관리자 콘솔 Approval Queue). 결정 후 재조회.
export function listPendingApprovalRequests(): Promise<ApprovalRequest[]> {
  return request<ApprovalRequest[]>(`/approval-requests`);
}

// 승인 요청 결정 — approve 면 서버가 payload(권한 하향/가시성)를 즉시 적용, reject 면 변경 없음.
// 서버 진실: 호출 후 요청 목록·영향받은 맵 데이터를 재조회한다(낙관적 갱신 금지).
export function decideApprovalRequest(
  requestId: number,
  decision: "approve" | "reject",
  reason?: string,
): Promise<ApprovalRequest> {
  return request<ApprovalRequest>(`/approval-requests/${requestId}/decide`, {
    method: "POST",
    body: JSON.stringify({ decision, ...(reason ? { reason } : {}) }),
  });
}

// ── 알림·승인 인박스 (S7) ──────────────────────────────────────
export type InboxApprovalKind = "version_approval" | "checkout_transfer" | "approval_request";

export interface InboxApproval {
  kind: InboxApprovalKind;
  id: number; // act 엔드포인트가 받는 id (version_approval=version_id, 그 외=request id)
  title: string;
  map_id: number;
  map_name: string;
  requester: string;
  status: string;
  created_at: string;
  version_id: number | null;
  detail: Record<string, unknown> | null;
  // 상세 표시용 부가 정보
  version_label: string | null;
  version_number: number | null;
  updated_at: string | null; // 버전/맵 최종 수정 시각
  holder: string | null; // checkout_transfer 현재 점유자
  before: string | null; // approval_request 변경 전 값
  after: string | null; // approval_request 변경 후 값
  principal: string | null; // permission_downgrade 대상 사용자
  // 결재 주체 — 관리자 권한으로 보이는 건지, 내가 실제 결재자인지 구분 (2026-08-19)
  deciders: string[]; // 이 건을 결정할 권한이 있는 사람
  pending_on: string[]; // 아직 결정하지 않은 사람
  approved_by: string[]; // 이미 승인한 사람(버전 승인 전용)
  via_sysadmin: boolean; // true면 결재자가 아니라 sysadmin 권한으로 열람 중
}

// 내가 결정할 승인 대기 통합 큐 — 버전 승인·점유권 이전·권한/가시성. act는 각 출처 기존 함수 재사용.
export function listInboxApprovals(): Promise<InboxApproval[]> {
  return request<InboxApproval[]>("/inbox/approvals");
}

// ── 사용 매뉴얼 (S8) ──────────────────────────────────────────
export interface ManualDoc {
  format: "markdown" | "html";
  content: string;
  updated_at: string | null; // 파일 fallback이면 null
  updated_by: string | null;
}

// 게시본 조회 — DB 우선, 없으면 manual.md 파일 fallback(updated_at=null).
// bundled=true면 DB 게시본을 무시하고 배포 포함 manual.md 원문(편집기 '배포본 불러오기').
export function getManual(bundled = false): Promise<ManualDoc> {
  return request<ManualDoc>(`/manual${bundled ? "?bundled=true" : ""}`);
}

// 게시본 저장 (sysadmin) — 단일 행 upsert. (레거시 — 다중 문서 도입 후 관리 UI는 docs CRUD 사용)
export function putManual(format: ManualDoc["format"], content: string): Promise<ManualDoc> {
  return request<ManualDoc>("/manual", {
    method: "PUT",
    body: JSON.stringify({ format, content }),
  });
}

// ── 앱 런타임 설정 (sysadmin) ────────────────────────────────
export interface AppSettings {
  ai_chat_tips: string[]; // 이전 기록 로딩 중 노출되는 기능 팁(미설정 시 기본 20종)
  ai_chat_max_sessions_per_map: number; // 보존 상한 — 사용자×맵당 대화 수
  ai_chat_max_messages_per_session: number; // 보존 상한 — 대화당 메시지 수
  ai_chat_retention_days: number; // 마지막 활동 후 보관 일수
  ai_access_disabled: boolean; // 관리자 런타임 AI 차단 — GPU 서버 점검용 (2026-07-30)
  // 부서장으로 노출할 EDW 직책(FRNM) allowlist — /me manager_ids 산출 기준 (design 2026-08-11 §5)
  exposed_positions: string[];
  // employees.position distinct 정렬 목록 — allowlist 편집 UI 참고용, 읽기전용
  available_positions: string[];
  // 관리 목록(카탈로그) — 역할·시스템 자동완성 옵션 (design 2026-09-11 §3.1)
  assignee_roles: CatalogEntry[];
  systems: CatalogEntry[];
  // 실행 체크(Run) 숫자 설정 — 일수 1~3650, 상한 1~1000 (기본 30/40/30/10/30/50/10)
  run_idle_warn_days: number; // 마지막 활동 후 방치 알림까지
  run_idle_stop_days: number; // 마지막 활동 후 자동 중단까지(서버는 warn+1 이상으로 보정)
  run_summary_days: number; // 끝난 뒤 요약만 남기기까지
  run_open_solo_cap: number; // 사람당 진행 중인 개인 실행 상한
  run_open_shared_cap: number; // 맵당 진행 중인 공유 실행 상한
  run_keep_shared_cap: number; // 맵당 영구 보존 공유 실행 상한
  run_keep_solo_cap: number; // 사람당 영구 보존 개인 실행 상한
  updated_by: string | null;
  updated_at: string | null;
}

// 카탈로그 항목 — 정식 표기 + 별칭(검색·입력 시 정식 표기로 치환) (design 2026-09-12 §1)
export interface CatalogEntry {
  value: string;
  aliases: string[];
}

// 관리 목록 읽기 — 로그인 유저 전원(에디터 자동완성 소스). 편집은 putAppSettings(sysadmin)
export interface Catalogs {
  assignee_roles: CatalogEntry[];
  systems: CatalogEntry[];
}

export function getCatalogs(): Promise<Catalogs> {
  return request<Catalogs>("/catalogs");
}

// 카탈로그 비표준 값 (sysadmin) — 목록과 표기가 다른 저장값, 모든 버전 기준 건수 (design 2026-12-14 §E)
export type CatalogKind = "systems" | "roles";

export interface CatalogNonstandardValue {
  value: string;
  suggested: string | null; // 별칭·대소문자로 맞는 정식 표기 — 바꾸기 창 미리 선택
  node_count: number;
  map_count: number;
  version_count: number;
}

export interface CatalogReplaceResult {
  nodes: number;
  maps: number;
  versions: number;
}

export function listCatalogNonstandardValues(kind: CatalogKind): Promise<CatalogNonstandardValue[]> {
  return request<CatalogNonstandardValue[]>(`/admin/catalog-values/${kind}`);
}

// value를 목록 값 to로 모든 버전에서 바꾼다(승인·새 Draft 없음). addAlias면 value를 to의 별칭으로 등록
export function replaceCatalogValue(
  kind: CatalogKind,
  body: { value: string; to: string; add_alias: boolean },
): Promise<CatalogReplaceResult> {
  return request<CatalogReplaceResult>(`/admin/catalog-values/${kind}/replace`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function getAppSettings(): Promise<AppSettings> {
  return request<AppSettings>("/admin/app-settings");
}

// 부분 갱신 — 넘긴 필드만 변경. tips에 빈 배열을 보내면 기본 팁으로 복원.
export function putAppSettings(patch: {
  ai_chat_tips?: string[];
  ai_chat_max_sessions_per_map?: number;
  ai_chat_max_messages_per_session?: number;
  ai_chat_retention_days?: number;
  ai_access_disabled?: boolean;
  exposed_positions?: string[];
  assignee_roles?: CatalogEntry[];
  systems?: CatalogEntry[];
  run_idle_warn_days?: number;
  run_idle_stop_days?: number;
  run_summary_days?: number;
  run_open_solo_cap?: number;
  run_open_shared_cap?: number;
  run_keep_shared_cap?: number;
  run_keep_solo_cap?: number;
}): Promise<AppSettings> {
  return request<AppSettings>("/admin/app-settings", {
    method: "PUT",
    body: JSON.stringify(patch),
  });
}

export function getAiTips(): Promise<{ tips: string[] }> {
  return request<{ tips: string[] }>("/ai/tips");
}

// ── AI 프롬프트 관리 (sysadmin) ────────────────────────────────
export interface AiPromptItem {
  key: string;
  content: string; // 유효값 — 오버라이드 있으면 그것, 없으면 코드 기본값
  is_customized: boolean;
  updated_by: string | null;
  updated_at: string | null;
}

export function getAiPrompts(): Promise<AiPromptItem[]> {
  return request<AiPromptItem[]>("/admin/ai-prompts");
}

export function putAiPrompt(key: string, content: string): Promise<AiPromptItem> {
  return request<AiPromptItem>(`/admin/ai-prompts/${key}`, {
    method: "PUT",
    body: JSON.stringify({ content }),
  });
}

// 기본값 복원 — 오버라이드 행 삭제(멱등)
export function resetAiPrompt(key: string): Promise<AiPromptItem> {
  return request<AiPromptItem>(`/admin/ai-prompts/${key}`, { method: "DELETE" });
}

// ── 매뉴얼 다중 문서 (F10) ────────────────────────────────────
export type ManualLang = "ko" | "en";

export interface ManualDocSummary {
  id: number;
  title: string; // 본문에서 자동 추출
  language: ManualLang;
  format: ManualDoc["format"];
  sort_order: number;
  updated_at: string | null;
  updated_by: string | null;
  // 배포 파일(docs/manual)에서 동기화된 문서면 파일 이름 — 편집·삭제는 409라 화면이 잠근다
  source_file: string | null;
}

export interface ManualDocDetail extends ManualDocSummary {
  content: string;
}

export function listManualDocs(language?: ManualLang): Promise<ManualDocSummary[]> {
  return request<ManualDocSummary[]>(
    `/manual/docs${language ? `?language=${language}` : ""}`,
  );
}

export function getManualDoc(docId: number): Promise<ManualDocDetail> {
  return request<ManualDocDetail>(`/manual/docs/${docId}`);
}

export function createManualDoc(body: {
  language: ManualLang;
  format: ManualDoc["format"];
  content: string;
}): Promise<ManualDocDetail> {
  return request<ManualDocDetail>("/manual/docs", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function updateManualDoc(
  docId: number,
  body: Partial<{ language: ManualLang; format: ManualDoc["format"]; content: string }>,
): Promise<ManualDocDetail> {
  return request<ManualDocDetail>(`/manual/docs/${docId}`, {
    method: "PUT",
    body: JSON.stringify(body),
  });
}

export function deleteManualDoc(docId: number): Promise<void> {
  return request<void>(`/manual/docs/${docId}`, { method: "DELETE" });
}

// ── 운영 대시보드 (S10) ──────────────────────────────────────
export interface AiUsagePeriod {
  calls: number;
  failed: number;
  prompt_tokens: number;
  completion_tokens: number;
}

export interface AiUsageTopUser {
  login_id: string;
  name: string;
  calls: number;
  total_tokens: number;
}

export interface AiUsageTopMap {
  map_id: number;
  name: string;
  calls: number;
  total_tokens: number;
}

export interface AiUsageMetrics {
  last7: AiUsagePeriod;
  last30: AiUsagePeriod;
  top_users: AiUsageTopUser[];
  top_maps: AiUsageTopMap[];
}

// AI 챗 사용량 지표 (sysadmin) — ai_usage_events 집계.
export function getAiUsage(): Promise<AiUsageMetrics> {
  return request<AiUsageMetrics>("/dashboard/ai-usage");
}

export interface DashboardMapCounts {
  total: number;
  published: number;
  draft: number;
  trashed: number;
}

export interface DashboardVersionStatus {
  published: number;
  draft: number;
  approved: number;
  pending: number;
  rejected: number;
}

export interface DashboardCoverageRow {
  org_path: string;
  name: string;
  maps: number;
  published: number;
}

export interface DashboardCoverage {
  depts_total: number;
  depts_with_map: number;
  coverage_pct: number;
  rows: DashboardCoverageRow[];
}

export interface DashboardOps {
  unresolved_comments: number;
  unread_notifications: number;
  pending_checkouts: number;
}

export interface DashboardEvent {
  event_type: string;
  map_name: string;
  version_label: string;
  actor_name: string;
  created_at: string;
}

export interface DashboardSummary {
  generated_at: string;
  maps: DashboardMapCounts;
  version_status: DashboardVersionStatus;
  coverage: DashboardCoverage;
  ops: DashboardOps;
  recent_events: DashboardEvent[];
}

export interface DashboardTimeseriesPoint {
  date: string;
  logins: number;
  maps_created: number;
  versions_created: number;
}

export interface DashboardTimeseries {
  from_date: string;
  to_date: string;
  points: DashboardTimeseriesPoint[];
}

export interface DashboardPermission {
  id: number;
  principal_type: PrincipalType;
  principal_id: string;
  display_name: string;
  granted_by: string;
  granted_at: string;
}

/** 기간 무관 스냅샷 — 맵·버전·커버리지·운영·최근 이벤트. */
export function getDashboardSummary(): Promise<DashboardSummary> {
  return request<DashboardSummary>("/dashboard/summary");
}

/** 일별 시계열 — from/to는 KST 날짜키(YYYY-MM-DD). */
export function getDashboardTimeseries(
  from: string,
  to: string,
): Promise<DashboardTimeseries> {
  return request<DashboardTimeseries>(
    `/dashboard/timeseries?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
  );
}

export function listDashboardPermissions(): Promise<DashboardPermission[]> {
  return request<DashboardPermission[]>("/dashboard/permissions");
}

export function addDashboardPermission(
  principalType: PrincipalType,
  principalId: string,
): Promise<DashboardPermission> {
  return request<DashboardPermission>("/dashboard/permissions", {
    method: "POST",
    body: JSON.stringify({ principal_type: principalType, principal_id: principalId }),
  });
}

export function deleteDashboardPermission(permissionId: number): Promise<void> {
  return request<void>(`/dashboard/permissions/${permissionId}`, { method: "DELETE" });
}

export function getCoverageDepts(): Promise<string[]> {
  return request<{ org_paths: string[] }>("/dashboard/coverage-depts").then(
    (body) => body.org_paths,
  );
}

/** 목록 통째 교체 — 멱등. 항상 전체 목록을 보낸다. */
export function setCoverageDepts(orgPaths: string[]): Promise<string[]> {
  return request<{ org_paths: string[] }>("/dashboard/coverage-depts", {
    method: "PUT",
    body: JSON.stringify({ org_paths: orgPaths }),
  }).then((body) => body.org_paths);
}

// ── 디렉터리 API (collaborator picker, Layer 4 Task 0) ──────────────────────

export interface DirectoryUser {
  id: string;        // login_id
  name: string;      // English display name
  department: string;
  title?: string;    // 직급 — 멤버 2번째 줄(H2). 미채움 시 ""
  org_path?: string; // 루트→리프 조직 경로. 멤버 2번째 줄 말단 org·부서 카운트(H2). 미채움 시 ""
  role?: string;     // admin | user — 로컬 로그인 피커 관리자 식별
  korean_name?: string; // 한글 이름 — 서버 기본 "" (member-card design 2026-07-09)
  korean_dept?: string; // 한글 부서명 — 피커 검색 키워드 파생 (picker-korean-search design 2026-07-09)
  position?: string; // 노출 직책(exposed_positions allowlist로 서버가 필터) (design 2026-08-11 §5)
}

export interface DirectoryDept {
  id: string;        // org_path string (e.g. "Management Support Division/Procurement Office")
  name: string;      // leaf segment
  korean_name: string; // dept_info 조인(리프명 키) — 없으면 ""
}

export interface Directory {
  users: DirectoryUser[];
  departments: DirectoryDept[];
}

/** 인증 사용자 공개 디렉터리 — 협업자 피커 후보 (real employees + dept org-paths). */
export function getDirectory(): Promise<Directory> {
  return request<Directory>("/directory");
}

// ── 사용자 그룹 관리 API (Layer 4 Task 3b/4) ────────────────────────────────

export type GroupStatus = "pending" | "active" | "rejected" | "inactive";
export type GroupMemberType = "user" | "department";

export interface GroupMember {
  id: number;          // member PK — DELETE 경로에 사용 / member primary key for removal
  member_type: GroupMemberType;
  member_id: string;   // user→login_id, department→org_path string
}

export interface Group {
  id: number;
  name: string;
  description: string;
  status: GroupStatus;
  created_by: string;
  approved_by: string | null;
  approved_at: string | null;
  created_at: string;
  deleted_at: string | null;  // 소프트삭제/거절 시각 — 7일 후 자동 영구삭제
  name_changed_at: string | null;  // 마지막 이름변경 시각 — active 주 1회 rename 제한
  members: GroupMember[];
  managers: string[];  // manager login_ids
}

export interface GroupMemberInput {
  member_type: GroupMemberType;
  member_id: string;
}

/** 그룹 목록 — sysadmin은 전체, 그 외는 active + 본인 생성 pending(서버 가시성 규칙). */
export function listGroups(): Promise<Group[]> {
  return request<Group[]>("/groups");
}

/** 그룹 생성 요청 — status=pending. 멤버 ≥2 필수(서버 422). 생성자는 자동 관리자. */
export function createGroup(
  name: string,
  description: string,
  members: GroupMemberInput[],
  managers: string[],
): Promise<Group> {
  return request<Group>("/groups", {
    method: "POST",
    body: JSON.stringify({ name, description, members, managers }),
  });
}

export function getGroup(groupId: number): Promise<Group> {
  return request<Group>(`/groups/${groupId}`);
}

/** 멤버 추가 — 관리자/sysadmin, active 그룹만. 중복은 409. department member_id = org_path string. */
export function addGroupMember(
  groupId: number,
  member: GroupMemberInput,
): Promise<Group> {
  return request<Group>(`/groups/${groupId}/members`, {
    method: "POST",
    body: JSON.stringify(member),
  });
}

/** 멤버 제거 — member PK(GroupMember.id)로 삭제. 관리자/sysadmin, active 그룹만. */
export function removeGroupMember(
  groupId: number,
  memberPk: number,
): Promise<Group> {
  return request<Group>(`/groups/${groupId}/members/${memberPk}`, {
    method: "DELETE",
  });
}

/** 관리자 집합 교체 — login_id 배열. 최소 1명(빈 배열 422). */
export function setGroupManagers(
  groupId: number,
  managers: string[],
): Promise<Group> {
  return request<Group>(`/groups/${groupId}/managers`, {
    method: "PUT",
    body: JSON.stringify({ managers }),
  });
}

/** sysadmin 승인 대기열 — pending 그룹만. sysadmin 외 403. */
export function listPendingGroups(): Promise<Group[]> {
  return request<Group[]>("/groups/pending");
}

/** 그룹 생성 요청 결정 — sysadmin only. approve→active, reject→rejected. */
export function decideGroup(
  groupId: number,
  decision: "approve" | "reject",
): Promise<Group> {
  return request<Group>(`/groups/${groupId}/decide`, {
    method: "POST",
    body: JSON.stringify({ decision }),
  });
}

// 그룹 삭제/비활성 — rejected는 즉시, 그 외는 소프트삭제(7일 보존). 매니저/생성자/sysadmin.
export function deleteGroup(groupId: number): Promise<Group> {
  return request<Group>(`/groups/${groupId}`, { method: "DELETE" });
}

// 거절된 그룹 재신청 → pending. 매니저/생성자/sysadmin.
export function resubmitGroup(groupId: number): Promise<Group> {
  return request<Group>(`/groups/${groupId}/resubmit`, { method: "POST" });
}

// 그룹 이름 사용 가능 여부 — 전역 중복 금지(모든 그룹이 안 보여도 서버가 판정). 생성 모달 실시간 검사.
export function checkGroupName(name: string): Promise<{ available: boolean }> {
  return request<{ available: boolean }>(`/groups/name-available?name=${encodeURIComponent(name)}`);
}

// 스케줄드 딜리션(휴지통) — 소프트삭제된 그룹 목록. 관리 가능분만(sysadmin 전체).
export function listDeletedGroups(): Promise<Group[]> {
  return request<Group[]>("/groups/deleted");
}

// 휴지통에서 복구 — deleted_at 해제(inactive로 복귀).
export function restoreGroup(groupId: number): Promise<Group> {
  return request<Group>(`/groups/${groupId}/restore`, { method: "POST" });
}

// 라이프사이클 — 신청 철회(pending 취소, 즉시 제거).
export function withdrawGroup(groupId: number): Promise<{ withdrawn: boolean }> {
  return request<{ withdrawn: boolean }>(`/groups/${groupId}/withdraw`, { method: "POST" });
}

// 라이프사이클 — 비활성(active→inactive, 삭제 전 단계).
export function deactivateGroup(groupId: number): Promise<Group> {
  return request<Group>(`/groups/${groupId}/deactivate`, { method: "POST" });
}

// 라이프사이클 — 재활성(inactive→active).
export function reactivateGroup(groupId: number): Promise<Group> {
  return request<Group>(`/groups/${groupId}/reactivate`, { method: "POST" });
}

// 라이프사이클 — 이름 변경(active만, 주 1회, 전역 중복 금지).
export function renameGroup(groupId: number, name: string): Promise<Group> {
  return request<Group>(`/groups/${groupId}/name`, {
    method: "PATCH",
    body: JSON.stringify({ name }),
  });
}

// ── 관리 콘솔 API (sysadmin-only, Layer 4 Task 0b) ──────────────────────────

export interface AdminUser {
  login_id: string;
  name: string;
  department: string;
  role: string;        // 'admin' | 'user'
  is_sysadmin: boolean;
  org_levels: string[];
  active: boolean;     // false = AD account disabled (userAccountControl bit 0x2)
  korean_name: string;
  korean_dept: string;
}

export interface AdminDept {
  name: string;        // leaf segment
  org_levels: string[];
  korean_name: string; // dept_info 임포트값 — 없으면 ""
}

// ── 고아 참조 감사 (design 2026-09-09, 일반 사용자 오픈 2026-10-23) ────────────────────────────────

export type RefSource =
  | "map_grant" | "group_member" | "owning_dept" | "sp_dept" | "node_dept"
  | "map_owner" | "map_collab" | "map_approver" | "group_user" | "category_perm"
  | "sp_assignee" | "node_assignee";

/** 줄 하나의 결과 — 서버가 actor 기준으로 판정(direct·checkout·new_draft·approval은 직접 고침, 나머지는 알림·잠김·게시 대기). */
export type RefOutcome = "direct" | "checkout" | "new_draft" | "approval" | "notify" | "locked" | "pending";
export type RefLockReason =
  | "in_workflow" | "request_pending" | "owner_left" | "in_approval" | "framework" | "not_eligible" | "group_inactive";
/** no_access = 대체 담당자가 그 맵을 못 봄 · no_new_grant = 새 grant 없이 옛 grant 제거만 일어남. */
export type RefWarning = "no_access" | "no_new_grant";
export type RefVersionStatus = "draft" | "pending" | "approved" | "rejected" | "published";
/** 적용이 건너뛴 이유 — 잠김 사유·게시 대기, 적용 시점 재판정의 범위 밖·이미 바뀜. */
export type RefSkipReason = RefLockReason | "pending" | "out_of_scope" | "already_changed";

/** notify 줄의 수신자 — role은 오너/점유자(알림 payload `as`와 같은 값). */
export interface RefNotifyTo {
  id: string;
  name: string;
  role: "owner" | "holder";
}

export interface RefCardLine {
  source: RefSource;
  target_id: string;   // '{source}:{pk}' — 미리보기·적용 요청 키
  from_value: string;  // 이 줄이 속한 원래 그룹의 값(같은 target_id가 값마다 따로 있을 수 있다)
  count: number;       // 노드 계열=해당 버전의 노드 수, 그 외 1
  outcome: RefOutcome;
  reason?: RefLockReason | null;
  notify_to?: RefNotifyTo | null;
  warning?: RefWarning | null;
  map_id?: number | null;
  map_name?: string | null;
  map_role?: "editor" | "owner" | null;
  version_id?: number | null;
  version_label?: string | null;
  version_status?: RefVersionStatus | null; // 노드 줄 전용
  group_id?: number | null;
  group_name?: string | null;
  category_id?: number | null;
  category_name?: string | null;
  node_titles?: string[]; // 노드 줄 전용 — 그 버전에서 이 값을 가진 노드 제목(정렬, 서버 상한 20, 곳 수는 count)
}

/** 같은 대상(부서 리프·사람)을 참조하는 줄들의 묶음 — 화면 카드 하나. */
export interface RefCard {
  kind: "dept" | "user";
  key: string;
  label: string;
  sub: string;
  lines: RefCardLine[];
}

export interface RefAuditScope {
  maps: number;
  groups: number;
  categories: number;
}

export interface RefAuditData {
  departments: RefCard[];
  users: RefCard[];
  scope: RefAuditScope;
  generated_at: string;
}

export interface RefTarget {
  target_id: string;
  from_value: string;
}

/** 미리보기·적용 공통 본문 — 고른 줄을 to_value로 대체(replace)하거나 지운다(remove). */
export interface RefApplyBody {
  kind: "dept" | "user";
  mode: "replace" | "remove";
  to_value?: string;
  targets: RefTarget[];
}

export interface RefPreviewLine {
  target_id: string;
  from_value: string;
  outcome: RefOutcome;
  reason?: RefLockReason | null;
  notify_to?: RefNotifyTo | null;
  warning?: RefWarning | null;
}

export interface RefApplyResult {
  places: Partial<Record<RefOutcome, number>>; // 결과별 곳 수(direct·checkout·new_draft·approval·notify)
  drafts: { map_id: number; version_id: number }[]; // 새로 만든 Draft — 게시해야 반영된다
  approval_requests: number;
  notified: number; // 알림 수신자 수
  skipped: { target_id: string; reason: RefSkipReason }[];
}

/** 로그인 사용자 누구나 — 내 범위에서 현 조직에 없는 부서·사용자 참조를 카드로 온디맨드 스캔. */
export function getRefAudit(): Promise<RefAuditData> {
  return request<RefAuditData>("/ref-audit");
}

/** 빨간 점 소스 — 직접 고칠 수 있는 줄(direct·checkout·new_draft·approval)의 곳 수 합. */
export function getRefAuditSummary(): Promise<{ actionable: number }> {
  return request<{ actionable: number }>("/ref-audit/summary");
}

/** 적용 시점과 같은 판정을 쓰기 없이 돌려준다 — 대상·모드가 바뀔 때마다 칩 갱신용. */
export function postRefPreview(body: RefApplyBody): Promise<{ lines: RefPreviewLine[] }> {
  return request<{ lines: RefPreviewLine[] }>("/ref-audit/preview", { method: "POST", body: JSON.stringify(body) });
}

/** 고른 줄을 평소 권한 규칙대로 적용 — 줄마다 직접 반영·새 Draft·승인 요청·알림 중 하나. */
export function postRefApply(body: RefApplyBody): Promise<RefApplyResult> {
  return request<RefApplyResult>("/ref-audit/apply", { method: "POST", body: JSON.stringify(body) });
}

export interface AdminDirectory {
  users: AdminUser[];
  departments: AdminDept[];
}

/** sysadmin 전용 — 관리 콘솔 직원·부서 목록 (영문, 풍부한 필드). active = AD userAccountControl 기반 (Task 2). */
export function getAdminUsers(): Promise<AdminDirectory> {
  return request<AdminDirectory>("/admin/users");
}

// ── 로컬 계정(외부 컨설턴트) 관리 — sysadmin 전용, ldap 모드에서만 백엔드가 라우트를 노출 ──

export interface LocalAccount {
  loginId: string;
  name: string;
  department: string;
  deptCode: string | null;
  role: "admin" | "user";
  isSysadmin: boolean;
  envSysadmin: boolean; // BPM_SYSADMINS로 지정 — UI에서 회수 불가(설계 §3.1)
  active: boolean;
  createdBy: string;
  updatedAt: string;
}

export interface LocalAccountInput {
  loginId: string;
  name: string;
  deptCode: string | null;
  role: "admin" | "user";
  password: string;
  isSysadmin: boolean;
}

export type LocalAccountPatch = Partial<Omit<LocalAccountInput, "loginId">> & {
  active?: boolean;
};

export function listLocalAccounts(): Promise<LocalAccount[]> {
  return request<LocalAccount[]>("/admin/local-accounts");
}

export function createLocalAccount(input: LocalAccountInput): Promise<LocalAccount> {
  return request<LocalAccount>("/admin/local-accounts", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateLocalAccount(
  loginId: string,
  patch: LocalAccountPatch,
): Promise<LocalAccount> {
  return request<LocalAccount>(`/admin/local-accounts/${encodeURIComponent(loginId)}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
}

export function deleteLocalAccount(loginId: string): Promise<void> {
  return request<void>(`/admin/local-accounts/${encodeURIComponent(loginId)}`, {
    method: "DELETE",
  });
}

// ref_fix_requested 맵 항목 — 곳 수 키는 백엔드 NOTIFY_COUNT_SOURCES와 같은 집합(옛 알림은 앞 4개만 싣는다)
export interface NotificationMapEntry {
  id: number;
  name: string;
  node_dept?: number;
  node_assignee?: number;
  sp_dept?: number;
  sp_assignee?: number;
  owning_dept?: number;
  map_approver?: number;
  map_grant?: number;
  map_collab?: number;
  notice_id?: number; // map_cleanup_* — 예고 id. 목록이 이 id로 현재 상태를 되묻는다
}

// 알림 구조화 컨텍스트 — 백엔드 create_notifications payload 계약(유형별 부분 집합).
// FE가 언어 토글에 맞춰 렌더(lib/notification-format.ts), null(레거시)이면 message 폴백.
export interface NotificationPayload {
  map_name?: string;
  version_label?: string;
  version_number?: number | null;
  actor?: string;
  actor_name?: string;
  from_name?: string;
  to_name?: string;
  copy_name?: string;
  outcome?: string;
  reason?: string | null;
  kind?: string;
  snippet?: string;
  status_label?: string;
  title?: string;
  count?: number; // fw_external_linked — 이번 전달로 이어진 자리표 수
  maps?: NotificationMapEntry[]; // ref_fix_requested — 오너당 묶음 알림의 맵 목록
  as?: "owner" | "holder"; // ref_fix_requested — 받는 자격(맵 오너 또는 작업본 점유자)
  // 실행 체크(run_*) — node_title은 그 범위를 볼 수 있는 받는 사람에게만 실린다(없을 수 있음)
  run_id?: number;
  run_name?: string;
  node_title?: string;
  actors?: string[]; // run_steps_done — 묶인 완료를 한 사람들의 login
  days?: number; // run_stopped(자동 중단 방치 일수)·run_idle_warning(자동 중단까지 남은 날)
  auto?: boolean; // run_stopped — 방치로 자동 중단됐는가
  due_date?: string; // map_cleanup_scheduled — 휴지통으로 옮기는 날(YYYY-MM-DD, KST)
}

export interface NotificationItem {
  id: number;
  type: string;
  map_id: number | null;
  version_id: number | null;
  message: string;
  payload?: NotificationPayload | null;
  read: boolean;
  created_at: string;
  // 가리키는 맵이 휴지통(삭제 대기)에 있는지 — 목록 조회만 채운다(읽음 처리 응답은 false)
  map_in_trash?: boolean;
}

export function listNotifications(unreadOnly = false): Promise<NotificationItem[]> {
  const query = unreadOnly ? "?unread_only=true" : "";
  return request<NotificationItem[]>(`/notifications${query}`);
}

export function markNotificationRead(id: number): Promise<NotificationItem> {
  return request<NotificationItem>(`/notifications/${id}/read`, { method: "POST" });
}

export function markAllNotificationsRead(): Promise<void> {
  return request<void>("/notifications/read-all", { method: "POST" });
}

export function deleteNotification(id: number): Promise<void> {
  return request<void>(`/notifications/${id}`, { method: "DELETE" });
}

// bulk-delete — ids/read_only/before 중 정확히 1개 (백엔드 422 검증)
export interface NotificationBulkDelete {
  ids?: number[];
  read_only?: true; // 백엔드가 false를 422로 거부 — 컴파일 타임에 차단
  before?: string; // YYYY-MM-DD — 해당 날짜 00:00 KST 미만 삭제
}

export interface NotificationBulkDeleteResult {
  deleted: number;
}

export function bulkDeleteNotifications(
  body: NotificationBulkDelete,
): Promise<NotificationBulkDeleteResult> {
  return request<NotificationBulkDeleteResult>("/notifications/bulk-delete", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

// ── 관리자 알림 퍼지 (sysadmin, design 2026-07-16) ──────────────

export interface NotificationPurgeGroup {
  type: string;
  message: string;
  count: number;
  first_at: string;
  last_at: string;
}

export function previewNotificationPurge(
  from: string,
  to: string,
): Promise<NotificationPurgeGroup[]> {
  return request<NotificationPurgeGroup[]>(
    `/admin/notifications/purge-preview?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
  );
}

// 아카이브된 피드백 노트 영구 삭제(sysadmin) — 앱에서는 아카이브까지만, 되돌릴 수 없는 삭제는 여기서만
export function purgeArchivedFeedbackNotes(): Promise<NotificationBulkDeleteResult> {
  return request<NotificationBulkDeleteResult>("/admin/feedback-notes/purge-archived", {
    method: "POST",
  });
}

export function purgeNotifications(
  from: string,
  to: string,
  groups: { type: string; message: string }[],
): Promise<NotificationBulkDeleteResult> {
  return request<NotificationBulkDeleteResult>("/admin/notifications/purge", {
    method: "POST",
    body: JSON.stringify({ from, to, groups }),
  });
}

// ── 피드백 (design 2026-07-05) ──────────────

export type FeedbackKind = "bug" | "suggestion" | "question" | "etc";
export type FeedbackStatus = "draft" | "in_progress" | "done";

export interface FeedbackContext {
  route?: string;
  map_id?: number | null;
  version_id?: number | null;
}

export interface FeedbackItem {
  id: number;
  kind: FeedbackKind;
  body: string;
  author: string;
  context: FeedbackContext;
  status: FeedbackStatus;
  reply: string;
  created_at: string;
  body_edited_at: string | null;
  reply_at: string | null;
  done_at: string | null;
  // 관리자가 작성자에게 알림을 보낸 시각 — status는 1회 한정이라 값이 있으면 버튼 잠금
  reply_notified_at: string | null;
  status_notified_at: string | null;
}

export interface FeedbackNote {
  id: number;
  feedback_id: number;
  author: string;
  body: string;
  created_at: string;
  // 수정 시각(수정 이력은 별도 조회) · 아카이브 시각(삭제는 아카이브까지만, 영구삭제는 관리자 퍼지)
  edited_at: string | null;
  archived_at: string | null;
}

export interface FeedbackNoteRevision {
  id: number;
  body: string;
  created_at: string;
}

export interface FeedbackCounts {
  total: number;
  mine: number;
  in_progress: number;
  done: number;
}

export interface FeedbackList {
  items: FeedbackItem[];
  counts: FeedbackCounts;
}

export function submitFeedback(input: {
  kind: FeedbackKind;
  body: string;
  context?: FeedbackContext;
}): Promise<FeedbackItem> {
  return request<FeedbackItem>("/feedback", {
    method: "POST",
    body: JSON.stringify({
      kind: input.kind,
      body: input.body,
      context: input.context ?? {},
    }),
  });
}

export function listFeedback(): Promise<FeedbackList> {
  return request<FeedbackList>("/feedback");
}

export interface FeedbackPatch {
  status?: FeedbackStatus;
  reply?: string;
  body?: string;
}

// 부분 갱신 — 서버가 필드별 권한 검증(status=관리자·reply=관리자·body=작성자)
export function patchFeedback(id: number, patch: FeedbackPatch): Promise<FeedbackItem> {
  return request<FeedbackItem>(`/feedback/${id}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
}

export function deleteFeedback(id: number): Promise<void> {
  return request<void>(`/feedback/${id}`, { method: "DELETE" });
}

// 노트 — 누구나 자유롭게 작성(피드백 진행 메모/로그). 아카이브는 기본 숨김.
export function listFeedbackNotes(id: number, includeArchived = false): Promise<FeedbackNote[]> {
  return request<FeedbackNote[]>(
    `/feedback/${id}/notes${includeArchived ? "?include_archived=true" : ""}`,
  );
}

// 수정 — 작성자만. 직전 본문은 서버가 이력으로 남긴다.
export function updateFeedbackNote(
  feedbackId: number,
  noteId: number,
  body: string,
): Promise<FeedbackNote> {
  return request<FeedbackNote>(`/feedback/${feedbackId}/notes/${noteId}`, {
    method: "PATCH",
    body: JSON.stringify({ body }),
  });
}

// 삭제 = 아카이브(영구삭제 아님) — 작성자 또는 관리자
export function archiveFeedbackNote(feedbackId: number, noteId: number): Promise<FeedbackNote> {
  return request<FeedbackNote>(`/feedback/${feedbackId}/notes/${noteId}/archive`, {
    method: "POST",
  });
}

export function listFeedbackNoteRevisions(
  feedbackId: number,
  noteId: number,
): Promise<FeedbackNoteRevision[]> {
  return request<FeedbackNoteRevision[]>(`/feedback/${feedbackId}/notes/${noteId}/revisions`);
}

export function createFeedbackNote(id: number, body: string): Promise<FeedbackNote> {
  return request<FeedbackNote>(`/feedback/${id}/notes`, {
    method: "POST",
    body: JSON.stringify({ body }),
  });
}

// 작성자 알림 명시 발송(관리자) — reply=재발송 가능 / status=피드백당 1회
export function notifyFeedbackAuthor(
  id: number,
  kind: "reply" | "status",
): Promise<FeedbackItem> {
  return request<FeedbackItem>(`/feedback/${id}/notify`, {
    method: "POST",
    body: JSON.stringify({ kind }),
  });
}

// ── 공지사항 (design 2026-07-05) ──────────────

export type NoticeImportance = "important" | "normal";

export interface NoticeItem {
  id: number;
  title: string;
  body_md: string;
  importance: NoticeImportance;
  starts_at: string;
  ends_at: string | null;
  created_by: string;
  created_at: string;
}

export interface NoticeInput {
  title: string;
  body_md: string;
  importance: NoticeImportance;
  starts_at: string;
  ends_at: string | null;
  notify_all?: boolean;
}

// 게시기간 유효분(열람용)
export function listNotices(): Promise<NoticeItem[]> {
  return request<NoticeItem[]>("/notices");
}

// 관리용 — 게시기간 무관 전체(sysadmin)
export function listNoticesManage(): Promise<NoticeItem[]> {
  return request<NoticeItem[]>("/notices/manage");
}

export function getNotice(id: number): Promise<NoticeItem> {
  return request<NoticeItem>(`/notices/${id}`);
}

export function createNotice(input: NoticeInput): Promise<NoticeItem> {
  return request<NoticeItem>("/notices", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateNotice(id: number, patch: Partial<NoticeInput>): Promise<NoticeItem> {
  return request<NoticeItem>(`/notices/${id}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
}

export function deleteNotice(id: number): Promise<void> {
  return request<void>(`/notices/${id}`, { method: "DELETE" });
}

// 공지 초안 파일(docs/notices, sysadmin) — 목록은 body가 빈 문자열, 한 편 조회가 제목·본문을 싣는다
export interface NoticeDraft {
  file: string;
  title: string;
  body: string;
}

export function listNoticeDrafts(): Promise<NoticeDraft[]> {
  return request<NoticeDraft[]>("/notices/drafts");
}

export function getNoticeDraft(file: string): Promise<NoticeDraft> {
  return request<NoticeDraft>(`/notices/drafts/${encodeURIComponent(file)}`);
}

// ── 온프레미스 AI 채팅 (design 2026-06-15) ──────────────

// 부분 갱신 시맨틱(증분 편집) — null/생략=유지, ""=지움, 값=설정 (백엔드 AiNodeAttributes 미러)
// 담당자 실명(assignee)은 AI 표면 제외 — 사람 필드는 역할(assignee_role)만, 변환단이 commitRole로 정규화 (2026-09-12)
export interface AiNodeAttributes {
  assignee_role?: string | null;
  department?: string | null;
  system?: string | null;
  duration?: string | null;
  // 회당 단가 파라미터 — subprocess 노드는 annual_count·fte만 AI가 수정 가능(design 2026-07-13 §6),
  // 프론트 변환단(csv-import.ts·page.tsx)이 프롬프트와 무관하게 다시 강제한다.
  cost_krw?: string | null;
  cost_usd?: string | null;
  headcount?: string | null;
  annual_count?: string | null;
  fte?: string | null;
  // 7번째 파라미터 — duration과 동일 정규화 (design 2026-08-19 §2)
  touch_time?: string | null;
  // 인터뷰 승격 텍스트 필드 — passthrough (design 2026-08-19 §3)
  input?: string | null;
  output?: string | null;
  start_condition?: string | null;
  end_condition?: string | null;
  color?: string | null;
  url?: string | null;
  url_label?: string | null;
  // 병렬 출구(노드 기본 출구) — null/생략=유지, true/false=켬/끔 (lib/output-rules applyParallelFlag)
  parallel?: boolean | null;
}

export interface AiNode {
  key: string;
  title: string;
  node_type: string;
  description: string;
  // 선택 메타 — 미제공이면 null (apply가 빈값/기존값으로 처리, D1)
  attributes: AiNodeAttributes | null;
  // 소속 그룹 — AiProposal.groups[].key 참조. null=무소속
  group_key: string | null;
  // 서브프로세스 링크 대상 (P2 유사 SP 수락) — 있으면 apply 시 실제 Call Activity 링크로 변환
  linked_map_id?: number | null;
}

export interface AiEdge {
  source: string;
  target: string;
  label: string;
}

// 그룹(레인/박스) 제안 — key는 노드 group_key가 참조하는 임시키
export interface AiGroup {
  key: string;
  label: string;
  color: string;
  parent_key: string | null;
}

export type AiOpAction =
  | "add"
  | "remove"
  | "connect"
  | "relabel"
  | "set_attr"
  | "disconnect"
  | "set_edge_label"
  | "set_desc";

// 증분 편집 연산 (D1 하이브리드) — 실제 적용은 Phase 3
export interface AiOp {
  action: AiOpAction;
  node_id: string | null;
  node: AiNode | null;
  source: string | null;
  target: string | null;
  label: string | null;
  title: string | null;
  attributes: AiNodeAttributes | null;
  description: string | null;
}

// 워크스루 단계 (Phase 5)
export interface AiStep {
  order: number;
  node_id: string;
  narration: string;
}

export type AiSeverity = "high" | "medium" | "low";

// 분석 결과 항목 (Phase 4)
export interface AiFinding {
  severity: AiSeverity;
  category: string;
  node_ids: string[];
  message: string;
  suggestion: string;
}

export type AiProposalKind = "graph" | "answer" | "walkthrough" | "analysis" | "ops";

export interface AiProposal {
  // 판별 5종 — graph/answer 활성, ops/walkthrough/analysis는 타입만(Phase 3~5 활성)
  kind: AiProposalKind;
  message: string;
  nodes: AiNode[];
  edges: AiEdge[];
  groups: AiGroup[];
  ops: AiOp[];
  steps: AiStep[];
  findings: AiFinding[];
  // 적재된 대화 세션 id — 서버가 저장 후 세팅(새 대화 첫 전송 시 신규 id)
  session_id?: number | null;
}

export interface AiChatTurn {
  role: string;
  content: string;
}

export function aiChat(
  versionId: number,
  instruction: string,
  history: AiChatTurn[],
  model: string | null,
  sessionId: number | null,
): Promise<AiProposal> {
  return request<AiProposal>(`/versions/${versionId}/ai/chat`, {
    method: "POST",
    body: JSON.stringify({ instruction, history, model, session_id: sessionId }),
  });
}

// ---------- 비교 화면 AI 요약 (2026-09-18) ----------
// diff는 프론트(merge-diff.ts→compare-summary-payload.ts)가 계산해 전송 — 백엔드 CompareDiffPayload와 동형

export interface CompareDiffField {
  field: string;
  before: string;
  after: string;
}

export interface CompareDiffNode {
  ref: string; // n1, n2… — 응답 sections[].refs가 인용
  status: "added" | "removed" | "changed" | "unchanged"; // unchanged = 흐름 문맥용 이웃 노드 (2026-09-21)
  title: string;
  node_type: string;
  changes: CompareDiffField[];
  // 추가 노드의 핵심 속성(비어 있으면 생략) — 보고서 서술 재료 (2026-09-20)
  description?: string;
  assignee_role?: string;
  department?: string;
  system?: string;
}

export interface CompareDiffEdge {
  ref: string; // e1, e2…
  status: "added" | "removed" | "changed" | "unchanged";
  source: string; // 노드 제목
  target: string;
  label: string;
  label_before: string;
  // SP 출구 끝("main exit"=대표 끝) — 대표 끝이 아닌 끝이나 끝이 바뀐 엣지만, 그 외 "" (사용자 결정 D4)
  exit: string;
  exit_before: string;
}

// 버전 파라미터 합계 before/after — 요약 탭(sumVersionParam)과 같은 값. AI는 해석만.
export interface CompareMetric {
  field: string;
  base: string;
  target: string;
}

// 입출력 항목 변경 + 상대 노드(출력이면 소비처, 입력이면 산출처 제목)
export interface CompareIoChange {
  ref: string;
  side: "input" | "output";
  text: string;
  status: "added" | "removed";
  peers: string[];
}

export interface CompareDiffTotals {
  nodes_added: number;
  nodes_removed: number;
  nodes_changed: number;
  edges_added: number;
  edges_removed: number;
  edges_changed: number;
}

export interface CompareDiffPayload {
  nodes: CompareDiffNode[];
  edges: CompareDiffEdge[];
  omitted_nodes: number;
  omitted_edges: number;
  totals: CompareDiffTotals;
  metrics: CompareMetric[];
  io_changes: CompareIoChange[];
}

// 항목 종류 태그 — 아이콘·상태색 매핑 (서버가 미지 값을 note로 정규화)
export type CompareSummaryPointKind =
  | "added"
  | "removed"
  | "changed"
  | "increase"
  | "decrease"
  | "flow"
  | "control"
  | "risk"
  | "note";

// 근거 ref가 붙는 한 줄 항목 — 요지 절의 항목·영향·미언급 공용
export interface CompareSummaryPoint {
  point: string;
  kind: CompareSummaryPointKind;
  refs: string[];
}

// 보고서 한 절 — 소제목 + 명사형 종결 항목 목록 + 근거 ref(캔버스 포커스 칩)
export interface CompareSummarySection {
  heading: string;
  points: CompareSummaryPoint[];
  refs: string[];
}

// 비교 AI 보고서 — 결재자에게 올리는 개조식 4블록: 요지(의도별)·흐름 영향·코멘트 대비 미언급·확인 질문 (2026-09-21)
export interface CompareSummaryOut {
  title: string;
  opening: string;
  sections: CompareSummarySection[]; // 개정 요지 — 의도별 묶음
  impacts: CompareSummaryPoint[]; // 흐름·통제·부담 영향
  unmentioned: CompareSummaryPoint[]; // 제출 코멘트 대비 미언급 변경
  questions: string[]; // 결재 전 제출자 확인 질문
  closing: string;
  has_submit_note: boolean; // 제출 코멘트 유무 — false면 미언급 대조 생략 안내
  stats: CompareDiffTotals | null; // 서버가 요청 totals를 되돌려 채움
  generated_at: string | null; // 캐시 행 생성 시각
  cached: boolean; // true면 모델 호출 없이 저장본
}

// 제출 시 변경 사유 AI 초안 — 최신 게시본(없으면 null=첫 제출) 대비 diff로 개조식 코멘트 2~4줄 (2026-09-21)
export function aiSubmitNoteDraft(
  mapId: number,
  baseVersionId: number | null,
  targetVersionId: number,
  diff: CompareDiffPayload,
  lang: "ko" | "en",
): Promise<{ note: string }> {
  return request<{ note: string }>(`/maps/${mapId}/compare/submit-note-draft`, {
    method: "POST",
    body: JSON.stringify({ base_version_id: baseVersionId, target_version_id: targetVersionId, lang, diff }),
  });
}

// 서버는 (맵, base, target, 언어)당 결과를 캐시하고 diff 해시가 같으면 모델을 부르지 않는다.
// force=true는 "다시 생성" 전용 — 캐시를 무시하고 새 결과로 교체.
export function aiCompareSummary(
  mapId: number,
  baseVersionId: number,
  targetVersionId: number,
  diff: CompareDiffPayload,
  lang: "ko" | "en",
  force = false,
): Promise<CompareSummaryOut> {
  return request<CompareSummaryOut>(`/maps/${mapId}/compare/ai-summary`, {
    method: "POST",
    body: JSON.stringify({
      base_version_id: baseVersionId,
      target_version_id: targetVersionId,
      lang,
      diff,
      force,
    }),
  });
}

// ---------- AI 컨설턴트 인터뷰 (design 2026-07-23) ----------

export interface WorkingGraph {
  nodes: AiNode[];
  edges: AiEdge[];
  groups: AiGroup[];
}

export interface ChoiceOption {
  id: string;
  title: string;
  summary: string;
  graph: WorkingGraph;
  // 현재 작업본 그대로 유지 안 — 카드에 "Same as current" 배지 (2026-07-28)
  same_as_current?: boolean;
  // 결정적 톤 린트 경고('~하기' 접미·존댓말 어미·활동 수 10±3 이탈) — 카드 warn 칩 (hardening T19)
  lint?: string[];
}

export interface InterviewMessage {
  id: number;
  seq: number;
  role: string; // consultant | user
  kind: string; // question | choices | notice | answer | choice | confirm | skip
  content: string;
  payload: Record<string, unknown> | null;
  stage: string;
  superseded: boolean;
  created_at: string;
}

export interface InterviewCheckpoint {
  stage: string;
  message_seq: number;
  // 클릭 프리뷰용 스냅샷 — 확정 전 캔버스만 이 그래프로 되돌려 보여준다
  working_graph: WorkingGraph | null;
  created_at: string;
}

export interface InterviewAttachment {
  id: number;
  filename: string;
  mime: string;
  size: number;
  status: string; // parsed | failed
  error: string;
  created_at: string;
}

export interface InterviewState {
  id: number;
  map_id: number;
  version_id: number;
  status: string; // active | completed | abandoned
  current_stage: string;
  // 확정 facts — 아웃라인 패널(수집된 정보) 렌더용 (speed redesign)
  facts?: Record<string, Record<string, unknown>>;
  lang: string;
  working_graph: WorkingGraph | null;
  messages: InterviewMessage[];
  checkpoints: InterviewCheckpoint[];
  attachments: InterviewAttachment[];
  version_updated_at: string | null;
  base_graph_updated_at: string | null;
  // 묶인 버전이 아직 편집 가능한지 — false면 적용 전에 retargetInterview로 맵의 지금 Draft로 옮긴다(G-10)
  version_editable?: boolean;
  // 턴 응답 전용 그리기 신호(비영속) — multi/single은 draw 이벤트, params는 표 확정 모달 (speed redesign)
  draw_due?: "multi" | "single" | "params" | null;
}

export function createOrResumeInterview(
  mapId: number,
  versionId: number,
  lang: "ko" | "en",
): Promise<InterviewState> {
  return request<InterviewState>(`/maps/${mapId}/interviews`, {
    method: "POST",
    body: JSON.stringify({ version_id: versionId, lang }),
  });
}

export function getInterview(id: number): Promise<InterviewState> {
  return request<InterviewState>(`/interviews/${id}`);
}

export function getActiveInterview(mapId: number): Promise<InterviewState> {
  return request<InterviewState>(`/maps/${mapId}/interviews/active`);
}

export function postInterviewTurn(
  id: number,
  turn: { type: "answer" | "choice" | "confirm" | "skip"; content?: string; choice_id?: string },
): Promise<InterviewState> {
  return request<InterviewState>(`/interviews/${id}/turns`, {
    method: "POST",
    body: JSON.stringify({ content: "", ...turn }),
  });
}

export function postInterviewRevert(id: number, stage: string): Promise<InterviewState> {
  return request<InterviewState>(`/interviews/${id}/revert`, {
    method: "POST",
    body: JSON.stringify({ stage }),
  });
}

// 그리기 이벤트(동기) — 제안 생성만, 작업본은 수락 시점에 변경 (speed redesign)
export function drawProposals(
  id: number,
  variants: "multi" | "single",
): Promise<InterviewState> {
  return request<InterviewState>(`/interviews/${id}/draw`, {
    method: "POST",
    body: JSON.stringify({ variants }),
  });
}

// params 표 확정 반영 — 수집된 파라미터를 작업본에 결정적 적용(AI 0콜, 즉시)
export function applyInterviewParams(
  id: number,
  paramsTable?: Record<string, Record<string, string>>,
): Promise<InterviewState> {
  // 표를 넘기면 서버가 facts에 딥머지 후 반영 — 수동 편집도 AI 컨텍스트에 남는다 (2026-07-30)
  return request<InterviewState>(`/interviews/${id}/apply-params`, {
    method: "POST",
    ...(paramsTable ? { body: JSON.stringify({ params_table: paramsTable }) } : {}),
  });
}

// 유사 SP 제안 수락 — 제안 구간을 subprocess 링크 노드로 치환한 갱신 상태 반환 (P2)
export function acceptSpSuggestion(id: number, messageId: number): Promise<InterviewState> {
  return request<InterviewState>(`/interviews/${id}/sp-accept`, {
    method: "POST",
    body: JSON.stringify({ message_id: messageId }),
  });
}

export function completeInterview(id: number): Promise<InterviewState> {
  return request<InterviewState>(`/interviews/${id}/complete`, { method: "POST" });
}

// 시작 Draft가 게시돼 적용할 곳이 없을 때 맵의 지금 Draft로 옮긴다 — 편집 가능하면 그대로 돌려준다
export function retargetInterview(id: number): Promise<InterviewState> {
  return request<InterviewState>(`/interviews/${id}/retarget`, { method: "POST" });
}

// ---------- 지식기반 라이브러리 (P2, sysadmin) ----------

export interface KbDocument {
  id: number;
  title: string;
  filename: string;
  mime: string;
  status: string; // parsed | failed
  uploaded_by: string;
  chunk_count: number;
  created_at: string;
}

export function listKbDocuments(): Promise<KbDocument[]> {
  return request<KbDocument[]>("/kb/documents");
}

export async function uploadKbDocument(file: File): Promise<KbDocument> {
  // multipart — request()의 JSON Content-Type을 쓰면 boundary가 깨져 별도 경로 (첨부 업로드와 동일)
  const form = new FormData();
  form.append("file", file);
  const headers: Record<string, string> = {};
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  } else if (devUser) {
    headers["X-Dev-User"] = devUser;
  }
  const response = await fetch("/api/kb/documents", { method: "POST", body: form, headers });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new ApiError(
      `API POST /kb/documents failed: ${response.status}${detail ? ` - ${detail}` : ""}`,
      response.status,
      detail,
    );
  }
  return (await response.json()) as KbDocument;
}

export function deleteKbDocument(id: number): Promise<void> {
  return request<void>(`/kb/documents/${id}`, { method: "DELETE" });
}

export function abandonInterview(id: number): Promise<void> {
  return request<void>(`/interviews/${id}`, { method: "DELETE" });
}

// 패스트트랙 확정 — 남은 스테이지 결정적 전진(AI 0콜) 후 draw_due="multi" (design 2026-07-29)
export function fastForwardInterview(id: number): Promise<InterviewState> {
  return request<InterviewState>(`/interviews/${id}/fast-forward`, { method: "POST" });
}

export function deleteInterviewAttachment(
  interviewId: number,
  attachmentId: number,
): Promise<void> {
  return request<void>(`/interviews/${interviewId}/attachments/${attachmentId}`, {
    method: "DELETE",
  });
}

export async function uploadInterviewAttachment(
  id: number,
  file: File,
): Promise<InterviewAttachment> {
  // multipart — request()의 JSON Content-Type을 쓰면 boundary가 깨져 별도 경로
  const form = new FormData();
  form.append("file", file);
  const headers: Record<string, string> = {};
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  } else if (devUser) {
    headers["X-Dev-User"] = devUser;
  }
  const response = await fetch(`/api/interviews/${id}/attachments`, {
    method: "POST",
    body: form,
    headers,
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new ApiError(
      `API POST /interviews/${id}/attachments failed: ${response.status}${detail ? ` - ${detail}` : ""}`,
      response.status,
      detail,
    );
  }
  return (await response.json()) as InterviewAttachment;
}

// ── Framework interview (AI L5 campaign, spec 2026-09-21) ──

export type FwQuestionKind = "single" | "multi" | "text" | "ordered";
export type FwMapsTo = "activities" | "branches" | "roles" | "systems" | "io" | "conditions" | "params";
export type FwQuestionSection = "basic" | "activities" | "exceptions" | "io";
export interface FwQuestionOption { id: string; label: string }
export interface FwQuestion {
  id: string;
  kind: FwQuestionKind;
  maps_to: FwMapsTo;
  section: FwQuestionSection;
  why?: string;  // 왜 이 질문이 필요한지(자료에서 빠진 것) 한 줄. 서버 normalize가 빈 문자열로 채운다
  text: string;
  options: FwQuestionOption[];
  suggested: string[] | string;
}
export interface FwQuestionnaire { questions: FwQuestion[] }
export type FwAnswerValue = string | string[];
/** 기존 L6 맵과의 관계 — keep은 손대지 않고, revise는 설문을 다시 받아 다시 그린다. */
export type FwCardMode = "new" | "keep" | "revise" | "external";
/** 외부 참조 타일의 대상 — 다른 L5의 기존 L6(map_id·l6) 또는 L5만 아는 플레이스홀더(l6=null). 0.5 externalTasks로 나간다(2026-09-29). */
export interface FwExternalRef {
  ref_id: string;
  l5_code: string;
  l5_label: string;
  l6: string | null;
  map_id: number | null;
}
export interface FwPlanCard {
  name: string;
  summary: string;
  owner_role: string;
  department: string;
  depends_on: string[];
  task_id?: string;
  existing_code?: string | null;  // 병합된 기존 L6 맵의 코드(서버 merge_existing_cards가 채운다)
  mode?: FwCardMode;
  external?: FwExternalRef | null;  // mode=external일 때만
}
export type FwTaskStatus = "pending" | "generating" | "ready" | "submitted" | "drawing" | "drawn" | "failed";
export interface FwInterviewTask {
  id: number;
  task_id: string;
  seq: number;
  name: string;
  status: FwTaskStatus;
  issues: { severity: string; path: string; message: string }[];
  error: string | null;
  placeholder: boolean;  // 실패 카드를 플레이스홀더 행으로 건너뛴 표시
  mode: FwCardMode;
  drawn_at: string | null;
}
/** 세션 시작 시 읽어둔 기존 L6 맵 요약 — 원본 row는 서버에만 있다. */
export interface FwExisting {
  map_id: number;
  code: string;
  name: string;
  activity_count: number;
  frozen?: boolean;  // 캔버스에 하위 맵 링크가 있어 카드도 재게시도 없는 맵(서버 load_existing_l6)
}
export interface FwAttachment {
  name: string;
  chars: number;
}
export interface FwInterviewTaskDetail extends FwInterviewTask {
  questionnaire: FwQuestionnaire | null;
  // 제출 답 {value, auto, comment?}. 예약 키 "_note"(서버 answers.NOTE_KEY)는 제출 코멘트 {value}
  answers: Record<string, { value: FwAnswerValue; auto: boolean; comment?: string }> | null;
  row: Record<string, unknown> | null;
}
/** 세션 연결 캔버스 — relations의 편집 진실(서버 `app/framework_interview/canvas.py`). */
export interface FwCanvasNode {
  id: string;  // subprocess=task_id · 분기=__branch__{task_id} · __start__/__end__
  node_type: "subprocess" | "decision" | "start" | "end";
  title: string;
  task_id: string | null;
  pos_x: number;
  pos_y: number;
}
export interface FwCanvasEdge {
  id: string;
  source_node_id: string;
  target_node_id: string;
  label: string;
  // 분기 노드 없이 직결로 펴진 팬아웃의 표시 — 확정 게이트 6(plain_fanout 예외)이 읽는다
  gateway?: "exclusive" | "parallel";
}
export interface FwCanvas {
  nodes: FwCanvasNode[];
  edges: FwCanvasEdge[];
}
export interface FwFeedbackEntry {
  scope: string;
  task_pk: number | null;
  message: string;
  at: string;
  kind?: "user" | "system";  // system = 서버가 남긴 이력(다시 제안 등). 없으면 사용자 메시지
}
export type FwSessionStatus = "planning" | "plan_locked" | "linking" | "ready" | "applied" | "abandoned";
export interface FwInterviewSession {
  id: number;
  category_id: number;
  category_path_ids: number[];  // root→self 조상 id 체인(자기 포함) — 관리 패널 타일의 서브트리 세션 배지
  category_code: string;
  category_name: string;
  status: FwSessionStatus;
  paused: boolean;
  lang: "ko" | "en";
  brief: string;
  attachments: FwAttachment[];
  plan: FwPlanCard[] | null;
  relations: Record<string, unknown> | null;
  canvas: FwCanvas | null;
  feedback_log: FwFeedbackEntry[];
  label: string;
  existing: FwExisting[];
  tasks: FwInterviewTask[];
  progress: { total: number; drawn: number; failed: number; working: boolean };
  created_at: string;
  updated_at: string;
}

export function createFrameworkInterview(body: { category_id: number; brief?: string; lang?: "ko" | "en" }): Promise<FwInterviewSession> {
  return request<FwInterviewSession>("/framework-interviews", { method: "POST", body: JSON.stringify(body) });
}
export function listFrameworkInterviews(activeOnly = true): Promise<FwInterviewSession[]> {
  return request<FwInterviewSession[]>(`/framework-interviews${activeOnly ? "?active=1" : ""}`);
}
export function getFrameworkInterview(id: number): Promise<FwInterviewSession> {
  return request<FwInterviewSession>(`/framework-interviews/${id}`);
}
export function abandonFrameworkInterview(id: number): Promise<void> {
  return request<void>(`/framework-interviews/${id}`, { method: "DELETE" });
}
export async function uploadFrameworkInterviewAttachment(id: number, file: File): Promise<FwInterviewSession> {
  // multipart — request()의 JSON Content-Type을 쓰면 boundary가 깨져 별도 경로 (uploadInterviewAttachment와 동일)
  const form = new FormData();
  form.append("file", file);
  const headers: Record<string, string> = {};
  if (authToken) headers.Authorization = `Bearer ${authToken}`;
  else if (devUser) headers["X-Dev-User"] = devUser;
  const response = await fetch(`/api/framework-interviews/${id}/attachments`, { method: "POST", body: form, headers });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new ApiError(`API POST /framework-interviews/${id}/attachments failed: ${response.status}${detail ? ` - ${detail}` : ""}`, response.status, detail);
  }
  return (await response.json()) as FwInterviewSession;
}
export function generateFrameworkPlan(id: number): Promise<FwInterviewSession> {
  return request<FwInterviewSession>(`/framework-interviews/${id}/plan`, { method: "POST" });
}
/** brief 생략 = 서버 값 유지(첨부 병합분을 덮지 않는다). */
export function saveFrameworkPlan(id: number, cards: FwPlanCard[], lock: boolean, brief?: string): Promise<FwInterviewSession> {
  return request<FwInterviewSession>(`/framework-interviews/${id}/plan`, {
    method: "PUT",
    body: JSON.stringify(brief === undefined ? { cards, lock } : { cards, lock, brief }),
  });
}
export function getFrameworkInterviewTask(id: number, taskPk: number): Promise<FwInterviewTaskDetail> {
  return request<FwInterviewTaskDetail>(`/framework-interviews/${id}/tasks/${taskPk}`);
}
export function submitFrameworkAnswers(
  id: number, taskPk: number, answers: Record<string, FwAnswerValue>, comments: Record<string, string> = {}, note = "",
): Promise<FwInterviewSession> {
  return request<FwInterviewSession>(`/framework-interviews/${id}/tasks/${taskPk}/answers`, {
    method: "POST", body: JSON.stringify({ answers, comments, note }),
  });
}
export function deleteFrameworkAttachment(id: number, index: number): Promise<FwInterviewSession> {
  return request<FwInterviewSession>(`/framework-interviews/${id}/attachments/${index}`, { method: "DELETE" });
}
export function reopenFrameworkTask(id: number, taskPk: number): Promise<FwInterviewSession> {
  return request<FwInterviewSession>(`/framework-interviews/${id}/tasks/${taskPk}/reopen`, { method: "POST" });
}
export function reopenFrameworkRelations(id: number): Promise<FwInterviewSession> {
  return request<FwInterviewSession>(`/framework-interviews/${id}/reopen-relations`, { method: "POST" });
}
/** 기존 L6를 유지 대신 정정으로 돌린다 — 설문이 다시 만들어지고 러너가 다시 그린다. */
export function reviseFrameworkTask(id: number, taskPk: number): Promise<FwInterviewSession> {
  return request<FwInterviewSession>(`/framework-interviews/${id}/tasks/${taskPk}/revise`, { method: "POST" });
}
export function skipFrameworkTask(id: number, taskPk: number): Promise<FwInterviewSession> {
  return request<FwInterviewSession>(`/framework-interviews/${id}/tasks/${taskPk}/skip`, { method: "POST" });
}
export function retryFrameworkTask(id: number, taskPk: number): Promise<FwInterviewSession> {
  return request<FwInterviewSession>(`/framework-interviews/${id}/tasks/${taskPk}/retry`, { method: "POST" });
}
export function pauseFrameworkInterview(id: number): Promise<FwInterviewSession> {
  return request<FwInterviewSession>(`/framework-interviews/${id}/pause`, { method: "POST" });
}
export function resumeFrameworkInterview(id: number): Promise<FwInterviewSession> {
  return request<FwInterviewSession>(`/framework-interviews/${id}/resume`, { method: "POST" });
}
/** comment가 있으면 프롬프트에 직전 제안+피드백을 실어 재제안한다. */
export function generateFrameworkRelations(id: number, comment = ""): Promise<FwInterviewSession> {
  return request<FwInterviewSession>(`/framework-interviews/${id}/relations`, { method: "POST", body: JSON.stringify({ comment }) });
}
/** 확정 — canvas를 보내면 서버가 접어 relations를 만든다. */
export function confirmFrameworkRelations(id: number, body: { canvas: FwCanvas } | { relations: Record<string, unknown> }): Promise<FwInterviewSession> {
  return request<FwInterviewSession>(`/framework-interviews/${id}/relations`, { method: "PUT", body: JSON.stringify(body) });
}
/** 편집 중 캔버스 저장 — relations는 건드리지 않는다(확정에서 접는다). */
export function saveFrameworkCanvas(id: number, canvas: FwCanvas): Promise<FwInterviewSession> {
  return request<FwInterviewSession>(`/framework-interviews/${id}/canvas`, { method: "PUT", body: JSON.stringify({ canvas }) });
}
/** 자연어 피드백 — scope=relations는 캔버스를, scope=task는 그려진 카드의 행을 AI가 고친다. */
export function sendFrameworkFeedback(id: number, body: { scope: "relations" | "task"; task_pk?: number; message: string }): Promise<FwInterviewSession> {
  return request<FwInterviewSession>(`/framework-interviews/${id}/feedback`, { method: "POST", body: JSON.stringify(body) });
}
export function getFrameworkInterviewDocument(id: number): Promise<Record<string, unknown>> {
  return request<Record<string, unknown>>(`/framework-interviews/${id}/document`);
}
export function markFrameworkInterviewApplied(id: number): Promise<FwInterviewSession> {
  return request<FwInterviewSession>(`/framework-interviews/${id}/mark-applied`, { method: "POST" });
}

// ── AI 챗 서버 저장 히스토리 (design 2026-07-08) ──────────────

export interface AiChatSessionSummary {
  id: number;
  map_id: number;
  map_name: string;
  title: string;
  message_count: number;
  updated_at: string;
}

// 카드 재현용 제안 원자료 — kind별 서브셋(백엔드 serialize_proposal_payload 미러)
export interface AiMessagePayload {
  findings?: AiFinding[];
  steps?: AiStep[];
  nodes?: AiNode[];
  edges?: AiEdge[];
  groups?: AiGroup[];
  ops?: AiOp[];
}

export interface AiChatMessageRow {
  id: number;
  role: "user" | "assistant";
  content: string;
  kind: string | null;
  payload: AiMessagePayload | null;
  version_id: number | null;
  created_at: string;
}

// 내 세션 목록(최근 활동순) — mapId 생략 시 전체 맵(맵 이름 포함, "다른 맵 대화" 목록용)
export function getAiChatSessions(
  mapId?: number,
): Promise<{ sessions: AiChatSessionSummary[] }> {
  const query = mapId !== undefined ? `?map_id=${mapId}` : "";
  return request<{ sessions: AiChatSessionSummary[] }>(`/ai/chat-sessions${query}`);
}

// 커서 페이징 — before(메시지 id)보다 오래된 limit개를 시간 오름차순으로
export function getAiChatMessages(
  sessionId: number,
  before?: number,
  limit = 30,
): Promise<{ messages: AiChatMessageRow[]; has_more: boolean }> {
  const params = new URLSearchParams({ limit: String(limit) });
  if (before !== undefined) params.set("before", String(before));
  return request<{ messages: AiChatMessageRow[]; has_more: boolean }>(
    `/ai/chat-sessions/${sessionId}/messages?${params.toString()}`,
  );
}

export function deleteAiChatSession(sessionId: number): Promise<void> {
  return request<void>(`/ai/chat-sessions/${sessionId}`, { method: "DELETE" });
}

export function getAiModels(): Promise<{ models: string[] }> {
  return request<{ models: string[] }>("/ai/models");
}

// ── 컨설턴트 업무 체계 카테고리 (Phase 2) ──────────────

export interface CategoryNode {
  id: number;
  code: string;
  name: string;
  level: number;
  sort_order: number;
  child_count: number;
  // 서브트리 누적(직속 아님) — backend가 역-레벨 순회로 산정 (Task 1)
  map_count: number;
  // L5 연계 캔버스 — 결착 맵 id(없으면 null)·호출자 생성/편집 가능 여부(권한자 체인) (design 2026-08-28)
  linkage_map_id: number | null;
  can_edit_linkage: boolean;
  // 홈 업무 체계 드릴다운(2026-09-18) — 서브트리 L5 수(자기 포함) + L5 카드 메타(/nodes만 채움, /chain은 기본값).
  l5_count: number;
  canvas_state: "none" | "draft" | "confirmed" | null;
  admin: CategorySummaryAdmin | null;
  slot_pending_count: number;
  // 관리 부서(조직 경로) — 자기 값(편집용)과 상위 상속 반영 유효값. 캔버스 owning_department의 파생 소스 (2026-09-21)
  admin_department?: string | null;
  effective_admin_department?: string | null;
}

export interface CategoryMaps {
  total: number;
  hidden: number;
  maps: MapSummary[];
}

// 전 카테고리 경량 행 — 탐색 모달의 클라이언트 검색(초성·비연속 매칭·하이라이트) (2026-09-19)
export interface CategoryLite {
  id: number;
  name: string;
  level: number;
  parent_id: number | null;
  sort_order: number;
  l5_count: number;
}

export function listAllCategories(): Promise<CategoryLite[]> {
  return request<CategoryLite[]>("/categories/all");
}

// parentId 생략 시 루트(최상위 레벨) 자식 목록
export function listCategoryNodes(parentId?: number): Promise<CategoryNode[]> {
  const qs = parentId === undefined ? "" : `?parent_id=${parentId}`;
  return request<CategoryNode[]>(`/categories/nodes${qs}`);
}

export function listCategoryMaps(categoryId: number, offset = 0, limit = 50): Promise<CategoryMaps> {
  return request<CategoryMaps>(`/categories/${categoryId}/maps?offset=${offset}&limit=${limit}`);
}

// 체계 탐색 검색 — 카테고리·맵 이름 부분일치, 비가시 맵은 서버가 제외 (탐색 모달, 2026-08-30)
export interface FrameworkSearchCategory {
  id: number;
  name: string;
  level: number;
  path: string | null;
}

export interface FrameworkSearchMap {
  id: number;
  name: string;
  category_id: number;
  path: string | null;
}

export interface FrameworkSearchResult {
  categories: FrameworkSearchCategory[];
  maps: FrameworkSearchMap[];
}

export function searchFramework(q: string, limit = 20): Promise<FrameworkSearchResult> {
  return request<FrameworkSearchResult>(
    `/categories/search?q=${encodeURIComponent(q)}&limit=${limit}`,
  );
}

// 조상 체인 루트→자신 — 캐스케이드 셀렉트를 기존 연결 카테고리로 시딩할 때 사용 (fix round 1 #2).
export function getCategoryChain(categoryId: number): Promise<CategoryNode[]> {
  return request<CategoryNode[]>(`/categories/${categoryId}/chain`);
}

export interface LinkageMapResult {
  map_id: number;
  added_count: number;
  missing_count: number;
}

// 연계 캔버스 멱등 열기 — 없으면 생성+시드(권한자), 있으면 자동 보강. 뷰어는 missing_count만.
export function openLinkageMap(categoryId: number): Promise<LinkageMapResult> {
  return request<LinkageMapResult>(`/categories/${categoryId}/linkage-map`, { method: "POST" });
}

export interface FrameworkConfirmResult {
  version: VersionSummary;
  // 메이저 승급 시 영구삭제된 직전 라인 중간 마이너 라벨(X.0·X.최종 유지) (2026-08-28 개선)
  pruned_labels: string[];
}

// 라이브 draft를 스냅샷으로 확정 — major=true면 다음 메이저.0 + 직전 라인 프룬.
// 마이너는 레이아웃 외 변경이 없으면 서버가 409 (2026-08-28 개선)
export function confirmFrameworkVersion(mapId: number, major: boolean): Promise<FrameworkConfirmResult> {
  return request<FrameworkConfirmResult>(`/maps/${mapId}/framework-confirm`, {
    method: "POST",
    body: JSON.stringify({ major }),
  });
}

// 확정 게이트 위반 1건 — subprocess.GateFailure 미러 (Track B Task 6)
export interface ConfirmGateFailure {
  code: string;
  count: number;
  node_ids: string[];
}

export interface ConfirmReadiness {
  ready: boolean;
  failures: ConfirmGateFailure[];
}

// 확정 게이트 사전 점검 — major 토글 전 체크리스트 소스
export function getConfirmReadiness(mapId: number): Promise<ConfirmReadiness> {
  return request<ConfirmReadiness>(`/maps/${mapId}/confirm-readiness`);
}

// 상위 카테고리 관리자용 확정 위임 요청 — 직속 L5 관리자/sysadmin은 스스로 확정 가능해 409
export function createFwConfirmRequest(mapId: number, note: string): Promise<ApprovalRequest> {
  return request<ApprovalRequest>(`/maps/${mapId}/fw-confirm-requests`, {
    method: "POST",
    body: JSON.stringify({ note }),
  });
}

export function getPendingFwConfirmRequest(mapId: number): Promise<ApprovalRequest | null> {
  return request<ApprovalRequest | null>(`/maps/${mapId}/fw-confirm-requests/pending`);
}

// 본인 pending 확정 요청 철회 — rename/sp-designation 철회 선례와 동일 계약
export function withdrawFwConfirmRequest(mapId: number): Promise<void> {
  return request<void>(`/maps/${mapId}/fw-confirm-requests/pending`, { method: "DELETE" });
}

export interface CategoryPermissionEntry {
  principal_type: "user" | "group";
  principal_id: string;
}

export function listCategoryPermissions(
  categoryId: number,
): Promise<{ permissions: CategoryPermissionEntry[] }> {
  return request<{ permissions: CategoryPermissionEntry[] }>(`/categories/${categoryId}/permissions`);
}

export interface CategoryPermissionRow extends CategoryPermissionEntry {
  category_id: number;
}

// 전 카테고리 권한자 행 일괄 — 설정 트리 인라인 표시용(sysadmin=전체, 위임 관리자=스코프 내)
export function listAllCategoryPermissions(): Promise<{ rows: CategoryPermissionRow[] }> {
  return request<{ rows: CategoryPermissionRow[] }>(`/categories/permissions-map`);
}

// 권한자 전체 교체 — 멱등 PUT(setApprovers 선례), sysadmin 전용(서버 가드)
export function setCategoryPermissions(
  categoryId: number,
  permissions: CategoryPermissionEntry[],
): Promise<{ permissions: CategoryPermissionEntry[] }> {
  return request<{ permissions: CategoryPermissionEntry[] }>(`/categories/${categoryId}/permissions`, {
    method: "PUT",
    body: JSON.stringify({ permissions }),
  });
}

// ── L6 슬롯 변경 — 5액션 공용, dry_run이면 승인자·영향 미리보기 (spec 2026-09-06 §4.1) ──
export type SlotChangeAction = "assign" | "unassign" | "move" | "replace" | "delete";
export interface SlotChangeIn {
  action: SlotChangeAction;
  to_category_id?: number | null;
  to_map_id?: number | null;
  note?: string;
  dry_run?: boolean;
}
export interface SlotChangeSide {
  category_id: number;
  path: string | null;
  approvers: string[];
  satisfied_by_caller: boolean;
}
export interface SlotChangeOut {
  mode: "preview" | "applied" | "requested";
  request_id: number | null;
  self_apply: boolean;
  sides: SlotChangeSide[];
  impact: { home_canvas_nodes: number; other_canvas_nodes: number; referencing_maps: number; edges_kept: number };
}
export function postSlotChange(mapId: number, body: SlotChangeIn): Promise<SlotChangeOut> {
  return request<SlotChangeOut>(`/maps/${mapId}/slot-changes`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}
export interface PendingSlotChange {
  request: ApprovalRequest;
  sides: SlotChangeSide[];
  remaining: number[];
  can_decide: boolean;
  // 요청자·현재 오너·sysadmin — 오너 이전 뒤에도 새 오너가 철회 가능
  can_withdraw: boolean;
}
export function getPendingSlotChange(mapId: number): Promise<PendingSlotChange | null> {
  return request<PendingSlotChange | null>(`/maps/${mapId}/slot-changes/pending`);
}
export function withdrawSlotChange(mapId: number): Promise<void> {
  return request<void>(`/maps/${mapId}/slot-changes/pending`, { method: "DELETE" });
}

// 카테고리 생성(sysadmin) — parent_id 미지정 시 루트(L1). code 미지정 시 서버가 `ui-{uuid8}` 자동 채번.
export function createCategory(body: {
  name: string;
  parent_id?: number | null;
  code?: string;
}): Promise<CategoryNode> {
  return request<CategoryNode>("/categories", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

// 카테고리 부분 갱신(sysadmin) — 이름·이동(parent_id)·정렬. parent_id는 body에 키 자체가 있어야
// "이동"으로 처리된다(서버 model_fields_set 판정) — 이동 없음이면 키를 아예 넣지 않는다.
export function updateCategory(
  id: number,
  // admin_department: 문자열=지정, null=해제(키를 보내야 해제로 해석 — fields_set 계약)
  body: { name?: string; parent_id?: number | null; sort_order?: number; admin_department?: string | null },
): Promise<CategoryNode> {
  return request<CategoryNode>(`/categories/${id}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

// 카테고리 삭제(sysadmin) — 자식/연결 맵이 있으면 서버가 409.
export function deleteCategory(id: number): Promise<void> {
  return request<void>(`/categories/${id}`, { method: "DELETE" });
}

// 배치 현황판 게이트 위반 1건 — GateFailureCountOut 미러(node_ids 생략) (Track C Task 7)
export interface FrameworkOverviewGateFailure {
  code: string;
  count: number;
}

// 배치 현황판 1행 — L5 카테고리 1개의 연계 캔버스 상태 요약 (Track C Task 7)
export interface FrameworkOverviewRow {
  category_id: number;
  path: string;
  linkage_map_id: number | null;
  latest_fw: string | null; // "v2.1" — 확정 스냅샷 없으면 null
  confirmed_at: string | null;
  confirmed_by: string | null;
  ready: boolean | null; // 캔버스(linkage_map_id) 없으면 null
  failures: FrameworkOverviewGateFailure[];
}

// L5 연계 캔버스 배치 현황판 — rootId 생략 시 sysadmin은 전사, 카테고리 관리자는 자기 스코프 전체
// (서버가 자동 판정, categories.py get_framework_overview) — 생략 1회 호출이 스코프 분기보다 단순.
export function getFrameworkOverview(rootId?: number): Promise<{ rows: FrameworkOverviewRow[] }> {
  const qs = rootId === undefined ? "" : `?root_id=${rootId}`;
  return request<{ rows: FrameworkOverviewRow[] }>(`/categories/framework-overview${qs}`);
}

// 홈 레벨 요약 카드 admins 1행 — level은 이 사람의 권한 행이 붙은 카테고리 레벨(상속 시 조상 레벨) (Track C Task 8)
export interface CategorySummaryAdmin {
  login_id: string;
  name: string;
  level: number;
}

// CategorySummary.l5 — FrameworkOverviewRow와 필드 동치(category_id/path 제외) + can_edit_linkage
// (CategoryNode와 동일 의미: 체인 관리자 or sysadmin) (Track C Task 8)
export interface CategorySummaryL5 {
  linkage_map_id: number | null;
  latest_fw: string | null;
  confirmed_at: string | null;
  confirmed_by: string | null;
  ready: boolean | null;
  failures: FrameworkOverviewGateFailure[];
  can_edit_linkage: boolean;
}

// CategorySummary.subtree_confirm — level<5 서브트리 L5 확정 현황 3종, 상호배타 집계 (Track C Task 8)
export interface CategorySubtreeConfirm {
  confirmed: number;
  not_ready: number;
  no_canvas: number;
}

// GET /categories/{id}/summary 응답 — 홈 레벨 요약 카드(Track C Task 8). level==5면 l5, level<5면
// subtree_confirm이 채워진다(둘은 상호배타).
export interface CategorySummary {
  id: number;
  name: string;
  level: number;
  path: string;
  child_count: number;
  subtree_l5_count: number;
  subtree_map_count: number;
  admins: CategorySummaryAdmin[];
  l5: CategorySummaryL5 | null;
  subtree_confirm: CategorySubtreeConfirm | null;
  // 관리 부서 — 유효값과 출처(상속이면 상위 카테고리 이름, 자기 값이면 null) (2026-09-21)
  admin_department?: string | null;
  effective_admin_department?: string | null;
  admin_department_source?: string | null;
}

export function getCategorySummary(categoryId: number): Promise<CategorySummary> {
  return request<CategorySummary>(`/categories/${categoryId}/summary`);
}

export interface FrameworkImportRow {
  code: string;
  action: string;
  detail: string;
}

export interface InterviewIssue {
  severity: string; // "error" | "warning"
  path: string; // 예: rows[2].actions[3]
  message: string;
}

export interface InterviewFileReport {
  name: string;
  ok: boolean; // false = error 존재 — 그 파일 전체가 임포트에서 제외됨
  map_count: number;
  issues: InterviewIssue[];
}

// 오너·승인자·임포트 노트는 2026-12-14 PwC 임포트 다이어트로 빠졌다 — 서버 schemas.GovernanceField와 같은 집합
export type GovernanceField = "department";

// dry-run 응답의 기존 맵 거버넌스 차이 — 체크한 (code, field)만 apply가 교체 (spec 2026-09-03 §3)
export interface GovernanceDiff {
  code: string;
  name: string;
  field: GovernanceField;
  current: string;
  delivered: string;
  applied: boolean;
}

export interface GovernanceDecision {
  code: string;
  field: GovernanceField;
}

export interface InterviewImportResult {
  applied: boolean;
  files: InterviewFileReport[];
  summary: Record<string, number>;
  rows: FrameworkImportRow[];
  truncated: boolean;
  governance: GovernanceDiff[];
}

// 인터뷰 JSON 0.5 임포트(sysadmin) — AI L5 캠페인 등록 단계가 조립 문서를 보낸다(파일 업로드는 2026-12-14 폐지).
// apply=false는 dry-run, 파일별 키 검증 리포트 포함. 키/구조 검증은 서버 어댑터가 진실.
// decisions는 apply 때 체크한 거버넌스 항목 — 전달분 차이에 없으면 서버가 422 (spec 2026-09-03 §3).
export function importInterview(body: {
  files: { name: string; content: unknown }[];
  apply: boolean;
  label?: string;
  decisions?: GovernanceDecision[];
}): Promise<InterviewImportResult> {
  return request<InterviewImportResult>("/categories/import-interview", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

// ---- 실행 체크(Run) — 게시본 위에서 단계를 체크하며 진행하는 실행 (design 2026-11-04 run-check) ----
// 상태 계산은 lib/run-graph.ts(BE app/run_graph.py와 이중 구현)가 맡고, 여기는 서버가 저장·판정하는 모양만 둔다.

export interface RunParticipant {
  login_id: string;
  // 이 실행의 알림을 끈 참여자
  muted: boolean;
}

export interface RunProgress {
  done: number;
  total: number;
}

// 요약된 실행에 남는 한 줄 집계 (BE run_retention._build_summary)
export interface RunSummaryInfo {
  result: string | null;
  started_at: string;
  ended_at: string;
  days: number;
  version_number: number | null;
  version_label: string;
  problem_steps: number;
  participants: string[];
  starter: string;
}

// 실행 목록 줄 — 진행률은 최상위 범위 기준
export interface Run {
  id: number;
  map_id: number;
  map_name: string;
  version_id: number;
  version_number: number | null;
  version_label: string;
  version_is_current: boolean;
  name: string;
  scope: "solo" | "shared";
  starter: string;
  status: "open" | "done" | "stopped" | "summarized";
  end_reason: string | null;
  keep: boolean;
  created_at: string;
  last_activity_at: string;
  ended_at: string | null;
  summarize_after: string | null;
  participants: RunParticipant[];
  progress: RunProgress;
  problem_count: number;
  // 요약 뒤에만 채운다
  summary: RunSummaryInfo | null;
}

// 손댄 노드의 수동 상태 한 건 — scope_path ""=최상위, 하위 맵은 하위프로세스 노드 id를 "/"로 잇는다
export interface RunNodeState {
  scope_path: string;
  node_id: string;
  node_title: string;
  // BE는 str이지만 저장은 수동 상태 3종뿐
  status: "active" | "done" | "problem";
  chosen_edge_id: string | null;
  exit_key: string | null;
  updated_by: string;
  updated_at: string;
}

// 실행이 연 하위 맵 범위 — 첫 동작 때 고정한 버전, closed면 남은 단계는 건너뜀
export interface RunScope {
  scope_path: string;
  version_id: number;
  closed: boolean;
}

export interface RunCommentCount {
  scope_path: string;
  node_id: string;
  count: number;
}

export interface RunDetail extends Run {
  states: RunNodeState[];
  scopes: RunScope[];
  comment_counts: RunCommentCount[];
  can_act: boolean;
  can_manage: boolean;
  can_keep: boolean;
}

export interface RunList {
  items: Run[];
  total: number;
  page: number;
  page_size: number;
}

export interface RunComment {
  id: number;
  scope_path: string;
  node_id: string;
  author: string;
  body: string;
  created_at: string;
  // 쓴 사람이 고친 때 — 고친 적 없으면 null
  edited_at: string | null;
}

// 실행 이력 한 줄 — 상태 변경(event)과 코멘트(comment)를 최근 순으로 섞는다. event의 action은 BE RunEvent.action
// (start·complete·problem·resolve·unstart·undo·cleared·loop·stop·reopen·auto_stop), actor null = 정리 잡
export interface RunHistoryItem {
  kind: "event" | "comment";
  id: number;
  actor: string | null;
  action: string | null;
  scope_path: string;
  node_id: string | null;
  node_title: string;
  body: string | null;
  edited_at: string | null;
  created_at: string;
}

export type RunActionName = "start" | "complete" | "problem" | "resolve" | "unstart" | "undo";

export type RunListTab = "open" | "ended" | "summary";

export function createRun(
  mapId: number,
  body: { name: string; version_id: number; scope: "solo" | "shared"; participants: string[] },
): Promise<RunDetail> {
  return request<RunDetail>(`/maps/${mapId}/runs`, { method: "POST", body: JSON.stringify(body) });
}

// 내가 참여한 실행(모든 맵) — 모든 실행 창 "다른 맵" 칸은 지금 맵을 excludeMapId로 뺀다. q는 실행 이름·맵 이름
export function listMyRuns(q: { tab: RunListTab; q?: string; page?: number; excludeMapId?: number }): Promise<RunList> {
  const params = new URLSearchParams({ tab: q.tab });
  if (q.q) params.set("q", q.q);
  if (q.page) params.set("page", String(q.page));
  if (q.excludeMapId !== undefined) params.set("exclude_map_id", String(q.excludeMapId));
  return request<RunList>(`/runs?${params.toString()}`);
}

export function listRuns(
  mapId: number,
  q: { tab: RunListTab; q?: string; mine?: boolean; kept?: boolean; page?: number },
): Promise<RunList> {
  const params = new URLSearchParams({ tab: q.tab });
  if (q.q) params.set("q", q.q);
  if (q.mine) params.set("mine", "true");
  if (q.kept) params.set("kept", "true");
  if (q.page) params.set("page", String(q.page));
  return request<RunList>(`/maps/${mapId}/runs?${params.toString()}`);
}

export function getRun(runId: number): Promise<RunDetail> {
  return request<RunDetail>(`/runs/${runId}`);
}

// 범위의 그래프 — 하위 범위는 고정본이 있으면 그것, 없으면 지금 해석한 버전 (scopePath ""=최상위)
export function getRunScopeGraph(runId: number, scopePath: string): Promise<Graph> {
  const params = new URLSearchParams({ scope: scopePath });
  return request<Graph>(`/runs/${runId}/graph?${params.toString()}`);
}

// 노드 동작 하나 — 서버가 전이표로 다시 판정한다. edge_id는 갈래 노드 완료 때 고른 연결선, exit_key는 끝이 여럿인 SP를
// 바로 완료할 때 나갈 출구, cascade는 하위 맵 기록이 있는 SP를 취소할 때 하위 기록까지 지우겠다는 확인,
// downstream은 뒤 단계가 이미 진행된 완료 취소에서 뒤 단계 기록까지 지우겠다는 확인
export function actOnRun(
  runId: number,
  body: {
    scope_path: string;
    node_id: string;
    action: RunActionName;
    edge_id?: string;
    exit_key?: string;
    cascade?: boolean;
    downstream?: boolean;
  },
): Promise<RunDetail> {
  return request<RunDetail>(`/runs/${runId}/actions`, { method: "POST", body: JSON.stringify(body) });
}

export function listRunComments(runId: number, scopePath: string, nodeId: string): Promise<RunComment[]> {
  const params = new URLSearchParams({ scope: scopePath, node_id: nodeId });
  return request<RunComment[]>(`/runs/${runId}/comments?${params.toString()}`);
}

export function addRunComment(
  runId: number,
  body: { scope_path: string; node_id: string; body: string },
): Promise<RunComment> {
  return request<RunComment>(`/runs/${runId}/comments`, { method: "POST", body: JSON.stringify(body) });
}

// 쓴 사람만, 열린 실행에서 고치고 지운다
export function editRunComment(runId: number, commentId: number, body: string): Promise<RunComment> {
  return request<RunComment>(`/runs/${runId}/comments/${commentId}`, { method: "PATCH", body: JSON.stringify({ body }) });
}

export function deleteRunComment(runId: number, commentId: number): Promise<void> {
  return request<void>(`/runs/${runId}/comments/${commentId}`, { method: "DELETE" });
}

// 실행 이력 — target을 주면 그 단계만, 없으면 실행 전체(최근 순, 볼 수 있는 범위만)
export function listRunHistory(runId: number, target?: { scopePath: string; nodeId: string }): Promise<RunHistoryItem[]> {
  const params = new URLSearchParams();
  if (target) {
    params.set("scope", target.scopePath);
    params.set("node_id", target.nodeId);
  }
  const query = params.toString();
  return request<RunHistoryItem[]>(`/runs/${runId}/history${query ? `?${query}` : ""}`);
}

// 이름(시작한 사람)·영구 보존·내 알림 끄기 — 보낸 것만 바뀐다
export function patchRun(
  runId: number,
  patch: { name?: string; keep?: boolean; muted?: boolean },
): Promise<RunDetail> {
  return request<RunDetail>(`/runs/${runId}`, { method: "PATCH", body: JSON.stringify(patch) });
}

// 나만 → 공유 전환 — 초대할 참여자(시작한 사람은 자동으로 들어간다)
export function shareRun(runId: number, participants: string[]): Promise<RunDetail> {
  return request<RunDetail>(`/runs/${runId}/share`, { method: "POST", body: JSON.stringify({ participants }) });
}

export function updateRunParticipants(
  runId: number,
  body: { add: string[]; remove: string[] },
): Promise<RunDetail> {
  return request<RunDetail>(`/runs/${runId}/participants`, { method: "POST", body: JSON.stringify(body) });
}

export function stopRun(runId: number): Promise<RunDetail> {
  return request<RunDetail>(`/runs/${runId}/stop`, { method: "POST" });
}

export function reopenRun(runId: number): Promise<RunDetail> {
  return request<RunDetail>(`/runs/${runId}/reopen`, { method: "POST" });
}

export function deleteRun(runId: number): Promise<void> {
  return request<void>(`/runs/${runId}`, { method: "DELETE" });
}
