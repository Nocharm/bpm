"""Pydantic request/response models — API boundary validation."""

from datetime import date, datetime
from typing import Annotated, Any, Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    field_validator,
    model_validator,
)

from app.duration import NUMERIC_RE, normalize_duration, normalize_numeric_param  # noqa: F401 -- NUMERIC_RE는 임포터가 여기서 가져간다


def _assert_single_currency(krw: str, usd: str) -> None:
    """비용은 원/달러 중 하나만 — 둘 다 채우면 422 (design 2026-07-13 §3.3)."""
    if krw.strip() and usd.strip():
        raise ValueError("cost_krw and cost_usd are mutually exclusive - fill only one")


class MapCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    description: str = ""
    # 생성 시 초기 공개 범위 — 생성자=owner라 즉시 반영(승인 워크플로 불필요)
    visibility: Literal["private", "public"] = "private"
    # 오우닝 부서(필수) — known org_path 검증은 라우터에서 (spec 2026-07-10)
    owning_department: str = Field(min_length=1, max_length=200)


class MapCopy(BaseModel):
    # 새 맵 이름 — 비우면 "<원본명> (Copy)" (F12 승인본 복사)
    name: str | None = Field(default=None, min_length=1, max_length=200)
    # 복사 원본 버전 선택 — 지정 시 상태 무관(게시 이력 게이트는 별도), 미지정이면 최신 게시본
    version_id: int | None = None
    # 새 맵 초기 공개 범위 — 복사자가 owner라 즉시 반영 (create와 동형)
    visibility: Literal["private", "public"] = "private"
    # 원본 은퇴 — 오너 전용: 원본을 "(Pending deletion)" rename 후 휴지통으로, 승인자·editor+ 알림
    retire_source: bool = False
    # 복사본 오우닝 부서 — 없으면 원본 상속
    owning_department: str | None = None


class MapUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = None


class RenameRequestIn(BaseModel):
    # 이름 변경 승인 요청 — 오너/sysadmin 1인 decide로 적용 (spec 2026-07-18)
    to_name: str = Field(min_length=1, max_length=200)


class FwConfirmRequestIn(BaseModel):
    # framework 캔버스 확정 요청 — 상위 카테고리 관리자가 직속 L5 관리자/sysadmin에게 위임
    # (spec 2026-09-02 §5, Track B Task 5)
    note: str | None = Field(None, max_length=500)

    _normalize = field_validator("note")(classmethod(lambda cls, v: _normalize_comment(v)))


class SpDesignationRequestIn(BaseModel):
    # SP 등록(지정) 요청 — from_map은 요청자가 작업하던 호스트 맵(Inbox 카드 컨텍스트용) (spec 2026-07-19)
    from_map_id: int


class OwningDepartmentIn(BaseModel):
    # 오우닝 부서 지정/변경 — known org_path 검증은 라우터에서 (spec 2026-07-10)
    owning_department: str = Field(min_length=1, max_length=200)


class SubprocessDesignationIn(BaseModel):
    # 부서 필수 — 공백만은 불가 (지정의 핵심 메타). 나머지는 선택 (spec 2026-07-06)
    department: str = Field(min_length=1, max_length=100)
    assignee: str = Field(default="", max_length=100)
    assignee_role: str = Field(default="", max_length=100)
    system: str = Field(default="", max_length=100)
    duration: str = Field(default="", max_length=50)
    # SP 지정 파라미터 3종 — 연간 건수·FTE는 부모 맥락 값이라 여기 없다 (design 2026-07-13 §2.2)
    cost_krw: str = Field(default="", max_length=50)
    cost_usd: str = Field(default="", max_length=50)
    headcount: str = Field(default="", max_length=50)
    # 담당자 기준 참고치 — 연결 맵 SP 노드의 annual_count/fte와 별개(호버 참고) (design 2026-09-03 §4)
    annual_count: str = Field(default="", max_length=50)
    fte: str = Field(default="", max_length=50)
    # 7번째 회당 파라미터 — 노드 touch_time 대칭, SP 노드가 read-only 상속 (design 2026-08-19 §2)
    touch_time: str = Field(default="", max_length=50)
    # 인터뷰 원문 메모 — None=미변경(구 클라이언트 호환), ""=지움 (design 2026-09-03 §2)
    total_time_fallback: str | None = Field(default=None, max_length=200)
    touch_time_fallback: str | None = Field(default=None, max_length=200)
    system_fallback: str | None = Field(default=None, max_length=200)
    frequency_fallback: str | None = Field(default=None, max_length=200)
    # 시작·종료 조건 — 지정 모달 타일이 함께 저장. None=미변경(구 클라이언트 호환), ""=지움 (2026-09-03)
    start_condition: str | None = None
    end_condition: str | None = None
    # 지정 URL — 노드 url과 동일하게 길이만 서버 검증(스킴은 클라이언트) (url-label design 2026-07-07)
    url: str = Field(default="", max_length=500)
    url_label: str = Field(default="", max_length=100)
    # 지정 설명 = 맵 설명 — None=미변경(형제 메모·조건과 같은 규약), ""=지움. 생략 호출이 맵 설명을
    # 비우지 않게 (design 2026-07-17, critic:02)
    description: str | None = None
    # L6 Input/Output — 자유 텍스트, 길이 캡 없음 (design 2026-08-08)
    input: str = Field(default="")
    output: str = Field(default="")
    # 항목별 데이터 폼 — input/output 줄과 1:1 정렬(노드 대칭, 2026-08-20)
    input_forms: str = Field(default="")
    output_forms: str = Field(default="")
    # SP IO 항목 id — 지정 모달이 전 줄 부여(소비 맵 미러의 참조 대상) (io-linking §3)
    input_ids: str = Field(default="")
    output_ids: str = Field(default="")

    @field_validator("input_ids", "output_ids", mode="after")
    @classmethod
    def _trim_trailing_id_lines(cls, value: str) -> str:
        return value.rstrip()

    @field_validator("department")
    @classmethod
    def _department_not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("department must not be blank")
        return value.strip()

    @field_validator("duration", "touch_time", mode="after")
    @classmethod
    def _normalize_duration(cls, value: str) -> str:
        # 무효(레거시 자유텍스트 포함)는 "" — 노드 duration과 동일 결정 (design 2026-07-11 SP §2)
        normalized = normalize_duration(value)
        return "" if normalized is None else normalized

    @field_validator("cost_krw", "cost_usd", "headcount", "annual_count", "fte", mode="after")
    @classmethod
    def _normalize_numeric_params(cls, value: str) -> str:
        return normalize_numeric_param(value)

    @field_validator("description", "input", "output", mode="after")
    @classmethod
    def _trim_description(cls, value: str | None) -> str | None:
        return None if value is None else value.strip()

    @model_validator(mode="after")
    def _drop_label_without_url(self) -> "SubprocessDesignationIn":
        if not self.url.strip():
            self.url_label = ""
        return self

    @model_validator(mode="after")
    def _check_single_currency(self) -> "SubprocessDesignationIn":
        _assert_single_currency(self.cost_krw, self.cost_usd)
        return self


# GMP 분류 저장값 — 표시(GMP Direct/Indirect/Non-GMP)는 FE 담당 (design 2026-08-19 §1.3)
GMP_VALUES = ("direct", "indirect", "non_gmp")


class ProcessFieldsIn(BaseModel):
    """맵 프로세스 필드 부분 갱신 — 인터뷰 승격 대표/폴백의 검토 편집 (design 2026-08-19 §5).

    SP 지정 여부와 무관하게 오너가 수정한다. 필드명은 sp_ 접두 없이 컬럼과 1:1
    (라우터가 `sp_{field}`로 매핑). exclude_unset 부분 갱신 — 빈 문자열=소거(NULL).
    """

    start_condition: str | None = None
    end_condition: str | None = None
    gmp: str | None = Field(default=None, max_length=20)
    duration: str | None = Field(default=None, max_length=50)
    touch_time: str | None = Field(default=None, max_length=50)
    system: str | None = Field(default=None, max_length=100)
    gmp_fallback: str | None = None
    frequency_fallback: str | None = Field(default=None, max_length=200)
    total_time_fallback: str | None = Field(default=None, max_length=200)
    touch_time_fallback: str | None = Field(default=None, max_length=200)
    system_fallback: str | None = Field(default=None, max_length=200)

    @field_validator("gmp")
    @classmethod
    def _check_gmp(cls, value: str | None) -> str | None:
        # 3값 유효성 — 빈 값(미분류)은 허용, 그 외는 422 (design 2026-08-19 §1.3)
        if value is None:
            return None
        text = value.strip()
        if text and text not in GMP_VALUES:
            raise ValueError(f"gmp must be one of {GMP_VALUES} or empty")
        return text

    @field_validator("duration", "touch_time", mode="after")
    @classmethod
    def _normalize_durations(cls, value: str | None) -> str | None:
        if value is None or value == "":
            return value
        normalized = normalize_duration(value)
        return "" if normalized is None else normalized


class VersionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    label: str
    status: str
    submitted_by: str | None
    reject_reason: str | None
    created_at: datetime
    # 마지막 변경 시각 — 비교화면 버전 드롭다운 '변경날' 표시용
    updated_at: datetime
    version_number: int | None = None


class VersionEventOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    event_type: str
    actor: str
    note: str | None
    created_at: datetime


class VersionDetailOut(VersionOut):
    # 상세 응답 전용 — 워크플로 단건 응답(VersionOut)에는 events를 싣지 않아 lazy-load 회피
    events: list[VersionEventOut]


class VersionCreate(BaseModel):
    label: str = Field(min_length=1, max_length=100)
    # 주어지면 해당 버전의 노드/엣지를 깊은 복사 (As-Is → To-Be 파생, spec §3.4)
    source_version_id: int | None = None


class VersionUpdate(BaseModel):
    label: str = Field(min_length=1, max_length=100)


class ApproversUpdate(BaseModel):
    user_ids: list[str]


# ── 권한 관리 (collaborators / owner-transfer / visibility / approvals, Task 4) ──

PrincipalType = Literal["user", "department", "group"]
Role = Literal["viewer", "editor", "owner"]


class PendingChangeOut(BaseModel):
    """행에 걸린 pending 다운그레이드 요약 — to_role None = 제거 요청 (R2)."""

    to_role: str | None
    requested_by: str
    # 요청자 본인 철회(DELETE /approval-requests/{id})용 — 에디터는 맵 승인요청 목록을 못 읽는다
    request_id: int


class PermissionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    principal_type: str
    principal_id: str
    role: str
    granted_by: str
    granted_at: datetime | None = None  # 협업자 행 메타(부여 일시) — 레거시 행은 None 가능
    pending_change: PendingChangeOut | None = None


class PermissionCreate(BaseModel):
    principal_type: PrincipalType
    principal_id: str = Field(min_length=1, max_length=200)
    # owner 부여는 owner-transfer 경로로만 — 여기선 viewer/editor만 허용
    role: Literal["viewer", "editor"]


class PermissionPatch(BaseModel):
    role: Role


class OwnerTransferIn(BaseModel):
    new_owner: str = Field(min_length=1, max_length=100)


class VisibilityRequestIn(BaseModel):
    to_visibility: Literal["public", "private"]


class ApprovalRequestOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    map_id: int
    kind: str
    payload: dict
    requested_by: str
    status: str
    decided_by: str | None
    decided_at: datetime | None
    decision_reason: str | None = None
    created_at: datetime


def _normalize_comment(value: str | None) -> str | None:
    """공백만 있는 코멘트는 없음으로 — 이벤트 note에 빈 문자열이 남지 않게."""
    if value is None:
        return None
    stripped = value.strip()
    return stripped or None


class DecisionIn(BaseModel):
    decision: Literal["approve", "reject"]
    reason: str | None = Field(None, max_length=500)

    _normalize = field_validator("reason")(classmethod(lambda cls, v: _normalize_comment(v)))


# ── 사용자 그룹 관리 (Layer 4 Task 3b) ──────────────────────────

MemberType = Literal["user", "department"]


class MemberIn(BaseModel):
    member_type: MemberType
    # user→login_id; department→org_path 문자열 (존재 검증 없음 — 디렉터리 규약)
    member_id: str = Field(min_length=1, max_length=200)


class MemberOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    member_type: str
    member_id: str


class GroupCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    description: str = ""
    # 생성 시 ≥2 멤버 필수 (managers 는 별개) — 검증은 라우터에서 422
    members: list[MemberIn] = Field(default_factory=list)
    # 추가 관리자 login_id 들. 생성자는 자동으로 관리자에 포함된다
    managers: list[str] = Field(default_factory=list)


class ManagersIn(BaseModel):
    # 관리자 집합 교체 — 최소 1명 (빈 배열은 라우터에서 422)
    managers: list[str] = Field(default_factory=list)


class GroupDecisionIn(BaseModel):
    decision: Literal["approve", "reject"]


class GroupOut(BaseModel):
    id: int
    name: str
    description: str
    status: str
    created_by: str
    approved_by: str | None
    approved_at: datetime | None
    created_at: datetime
    deleted_at: datetime | None = None  # 소프트삭제/거절 시각 — 7일 후 자동 영구삭제
    name_changed_at: datetime | None = None  # 마지막 이름변경 시각 — 주 1회 rename 제한
    members: list[MemberOut]
    managers: list[str]


class GroupRenameIn(BaseModel):
    name: str = Field(max_length=200)  # GroupCreate와 같은 상한 — 컬럼 String(200) (리뷰 H-4)


class PendingCheckoutRequestOut(BaseModel):
    """WorkflowStateOut에 내포되는 경량 점유 요청 — 점유권 탭 요청자 카드용."""

    id: int
    requested_by: str
    created_at: datetime | None = None


class CheckoutRequestOut(BaseModel):
    """점유권 요청 단건 응답 — request/decide 엔드포인트 공용."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    version_id: int
    requested_by: str
    status: str
    created_at: datetime


class CheckoutRequestQueueOut(BaseModel):
    """승인 큐 목록 응답 — pending 목록 전용, 맵·버전 컨텍스트 포함."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    version_id: int
    requested_by: str
    status: str
    created_at: datetime
    map_id: int
    map_name: str
    version_label: str


class CheckoutDecideIn(BaseModel):
    approve: bool


class InboxApprovalOut(BaseModel):
    """승인 대기 인박스 통합 항목 — 세 출처(버전 승인·점유권 이전·권한/가시성)를 kind로 구분.

    id: 각 kind의 act 엔드포인트가 받는 id (version_approval=version_id, 그 외=request id).
    """

    kind: Literal["version_approval", "checkout_transfer", "approval_request"]
    id: int
    title: str
    map_id: int
    map_name: str
    requester: str
    status: str
    created_at: datetime
    version_id: int | None = None  # checkout_transfer·version_approval의 대상 버전
    detail: dict | None = None  # approval_request의 payload 등 부가 정보
    # 상세 표시용 부가 정보
    version_label: str | None = None
    version_number: int | None = None
    updated_at: datetime | None = None  # 버전/맵 최종 수정 시각
    holder: str | None = None  # checkout_transfer 현재 점유자
    before: str | None = None  # approval_request 변경 전 값(가시성/역할)
    after: str | None = None  # approval_request 변경 후 값
    principal: str | None = None  # permission_downgrade 대상 사용자
    # 결재 주체 — "관리자라서 보이는 건지, 내가 실제 결재자인지" 구분용 (2026-08-19)
    deciders: list[str] = []  # 이 건을 결정할 권한이 있는 사람(sysadmin 포괄 권한 제외)
    pending_on: list[str] = []  # 아직 결정하지 않은 사람(버전 승인은 미승인 승인자, 그 외는 deciders와 동일)
    approved_by: list[str] = []  # 이미 승인한 사람(버전 승인 전용)
    via_sysadmin: bool = False  # True면 내가 결재자가 아니라 sysadmin 권한으로 열람 중


class ManualOut(BaseModel):
    """사용 매뉴얼 게시본 — DB 행 또는 파일 fallback(updated_at=None) 공용."""

    model_config = ConfigDict(from_attributes=True)

    format: str
    content: str
    updated_at: datetime | None = None
    updated_by: str | None = None


class ManualUpdate(BaseModel):
    format: Literal["markdown", "html"] = "markdown"
    content: str = Field(max_length=200_000)


class ManualDocCreate(BaseModel):
    """매뉴얼 문서 생성 — 제목은 서버가 본문에서 자동 추출 (F10)."""

    language: Literal["ko", "en"] = "ko"
    format: Literal["markdown", "html"] = "markdown"
    content: str = Field(max_length=200_000)


class ManualDocPatch(BaseModel):
    """매뉴얼 문서 수정 — 보낸 필드만 반영, content 변경 시 제목 재추출 (F10)."""

    language: Literal["ko", "en"] | None = None
    format: Literal["markdown", "html"] | None = None
    content: str | None = Field(default=None, max_length=200_000)


class ManualDocListOut(BaseModel):
    """매뉴얼 문서 목록 행 — content 제외(가벼운 목록) (F10)."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    language: str
    format: str
    sort_order: int
    updated_at: datetime | None = None
    updated_by: str | None = None
    # 배포 파일(docs/manual)에서 동기화된 문서면 파일 이름 — 화면은 편집을 잠그고 출처를 보인다
    source_file: str | None = None


class ManualDocDetailOut(ManualDocListOut):
    content: str


class DashboardMetricsOut(BaseModel):
    """운영 대시보드 지표 — 현재는 접속자 현황(login_records 집계). 상세 지표는 후속."""

    visitors_unique: int  # 고유 접속자 수(distinct login_id)
    logins_total: int  # 전체 로그인/활동 기록 수
    logins_7d: int  # 최근 7일 로그인 수


class AiUsagePeriodOut(BaseModel):
    calls: int
    failed: int
    prompt_tokens: int
    completion_tokens: int


class AiUsageTopUserOut(BaseModel):
    login_id: str
    name: str
    calls: int
    total_tokens: int


class AiUsageTopMapOut(BaseModel):
    map_id: int
    name: str
    calls: int
    total_tokens: int


class AiUsageOut(BaseModel):
    """대시보드 AI 사용량 — 7/30일 합계와 30일 상위 사용자/맵 (design 2026-07-11 B1)."""

    last7: AiUsagePeriodOut
    last30: AiUsagePeriodOut
    top_users: list[AiUsageTopUserOut]  # 30일, total_tokens desc, 5개
    top_maps: list[AiUsageTopMapOut]


class DashboardPermissionIn(BaseModel):
    """대시보드 열람 권한 부여 입력."""

    principal_type: Literal["user", "department", "group"]
    principal_id: str = Field(min_length=1, max_length=200)


class DashboardPermissionOut(BaseModel):
    id: int
    principal_type: str
    principal_id: str
    # 표시명 — user→직원 이름, department→한글 부서명(없으면 리프), group→그룹명. 해석 실패 시 principal_id
    display_name: str
    granted_by: str
    granted_at: datetime


class CoverageDeptsIn(BaseModel):
    """커버리지 분모 부서 목록 — 통째 교체(멱등)."""

    # 컬럼은 String(200) — 상한 없이 받으면 sqlite는 조용히 넘기지만 Postgres는
    # StringDataRightTruncation으로 500이 난다. 422로 미리 거부.
    org_paths: list[Annotated[str, StringConstraints(max_length=200)]] = Field(
        default_factory=list
    )


class CoverageDeptsOut(BaseModel):
    org_paths: list[str]


class DashboardMapCountsOut(BaseModel):
    total: int
    published: int
    draft: int
    trashed: int


class DashboardVersionStatusOut(BaseModel):
    published: int
    draft: int
    approved: int
    pending: int
    confirmed: int = 0
    rejected: int


class DashboardCoverageRowOut(BaseModel):
    org_path: str
    name: str  # 한글 부서명(dept_info) 없으면 리프 세그먼트
    maps: int
    published: int


class DashboardCoverageOut(BaseModel):
    depts_total: int
    depts_with_map: int
    coverage_pct: int  # 0..100, 반올림. depts_total=0이면 0
    rows: list[DashboardCoverageRowOut]


class DashboardOpsOut(BaseModel):
    unresolved_comments: int
    unread_notifications: int  # 요청자 본인 기준
    pending_checkouts: int


class DashboardEventOut(BaseModel):
    event_type: str
    map_name: str
    version_label: str
    actor_name: str
    created_at: datetime


class DashboardSummaryOut(BaseModel):
    """기간 무관 스냅샷 — 맵 현황·버전 상태·부서 커버리지·운영 항목·최근 이벤트 (design 2026-07-11)."""

    generated_at: datetime
    maps: DashboardMapCountsOut
    version_status: DashboardVersionStatusOut
    coverage: DashboardCoverageOut
    ops: DashboardOpsOut
    recent_events: list[DashboardEventOut]


class DashboardTimeseriesPointOut(BaseModel):
    date: str  # YYYY-MM-DD (KST)
    logins: int
    maps_created: int
    versions_created: int


class DashboardTimeseriesOut(BaseModel):
    from_date: str
    to_date: str
    points: list[DashboardTimeseriesPointOut]


class BundledVisibilityOut(BaseModel):
    """버전에 동봉된 가시성 변경 요약 — 승인자 모달 공개용 (R2)."""

    from_visibility: str
    to_visibility: str
    requested_by: str


class WorkflowStateOut(BaseModel):
    version_id: int
    # 게시 시 부여된 버전 번호 — 미게시 초안은 None
    version_number: int | None
    status: str
    submitted_by: str | None
    reject_reason: str | None
    # 현재 반려 상태를 만든 승인자(rejected 상태일 때만) — 승인자 목록 'Rejected' 표시용
    rejected_by: str | None = None
    # 맵의 지정 승인자 전체
    approvers: list[str]
    # 이번 사이클에 이미 승인한 승인자
    approvals: list[str]
    # 현재 활성 체크아웃 보유자 — TTL 이내 잠금이 없으면 None
    checkout_holder: str | None = None
    # 점유 획득 시각 — "언제" 상대시간 표시용(활성 점유일 때만)
    checkout_holder_since: datetime | None = None
    # 점유 출처(누구에게서 넘어왔는지) — 이전/요청승인 시 기록, 최초 생성자 점유는 None
    checkout_from: str | None = None
    # (deprecated) 단건 미결 요청 — 하위호환. 신규 UI는 pending_checkout_requests 사용
    pending_checkout_request: PendingCheckoutRequestOut | None = None
    # 이 버전의 모든 미결 점유 요청 — 요청자 복수 (점유권 탭)
    pending_checkout_requests: list[PendingCheckoutRequestOut] = []
    # 이 버전에 동봉된 가시성 변경 요약 — 승인자 모달 공개용 (R2)
    bundled_visibility: BundledVisibilityOut | None = None
    # 승인 단계 제출자가 퇴사·편집권 상실로 처리할 수 없음 — sysadmin 대신 게시·회수 노출 (B-4)
    submitter_unavailable: bool = False


class SubmitIn(BaseModel):
    """버전 승인요청 동봉 옵션 — 가시성 편승 + 선택 코멘트 (governance A · spec 2026-08-14)."""

    to_visibility: Literal["public", "private"] | None = None
    comment: str | None = Field(None, max_length=500)

    _normalize = field_validator("comment")(classmethod(lambda cls, v: _normalize_comment(v)))


class CommentIn(BaseModel):
    """전이 선택 코멘트(approve/publish/withdraw 공용) — VersionEvent.note로 기록."""

    comment: str | None = Field(None, max_length=500)

    _normalize = field_validator("comment")(classmethod(lambda cls, v: _normalize_comment(v)))


class RejectIn(BaseModel):
    reason: str = Field(min_length=1, max_length=500)


class MapOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    description: str
    created_by: str | None
    # 실소유자 로그인 — 오너 표기·프론트 폴백 기준. 임포트 맵은 created_by(임포터)와 다를 수 있다
    owner_id: str | None = None
    created_at: datetime
    updated_at: datetime
    # 호출자의 서버 산정 유효 역할 — 프론트 게이팅 단일 소스 (클라 재계산 폐기)
    my_role: str | None = None
    # 맵 공개 범위 — Visibility 화면이 서버 진실을 표시·토글하기 위한 읽기 전용 노출
    visibility: str = "private"
    # 최신 버전(최대 id)의 워크플로 상태 — 홈 카드 표시용 (목록 응답에서만 채움)
    latest_version_status: str | None = None
    # 홈 대시보드 버전 탭 — 최신 버전·라이브(published) 버전의 번호(게시 전 드래프트는 번호 없음 → None)
    latest_version_number: int | None = None
    published_version_number: int | None = None
    # H5b — 홈 카드 집계(목록 응답에서만 채움): 전체 버전 수 · 라이브(published, 없으면 최신) 노드 수 · 허용 인원 수 · 소유자 직원명
    version_count: int = 0
    node_count: int = 0
    member_count: int = 0
    owner_name: str | None = None
    # 소프트삭제 시각 — 휴지통(삭제 예정) 목록 표시용. 정상 맵은 None (DL)
    deleted_at: datetime | None = None
    # 서브프로세스 지정 상태·어트리뷰트·최근 변경 — 설정 페이지 표시용 (spec 2026-07-06)
    sp_designated_at: datetime | None = None
    sp_department: str | None = None
    sp_assignee: str | None = None
    sp_assignee_role: str | None = None
    sp_system: str | None = None
    sp_duration: str | None = None
    # SP 지정 파라미터 3종 — duration과 함께 4필드 (design 2026-07-13 §2.2)
    sp_cost_krw: str | None = None
    sp_cost_usd: str | None = None
    sp_headcount: str | None = None
    # 담당자 기준 참고치 (design 2026-09-03 §4)
    sp_annual_count: str | None = None
    sp_fte: str | None = None
    sp_url: str | None = None
    sp_url_label: str | None = None
    # sp_description 폐기(2026-08-31) — 지정 설명은 위 description 필드가 그대로 담는다
    sp_changed_by: str | None = None
    sp_changed_at: datetime | None = None
    # 오우닝 부서 org_path — None=누락(레거시). 홈 배지·필터, 설정 표시용 (spec 2026-07-10)
    owning_department: str | None = None
    # 낡은 부서·담당자 참조 수(게시본/드래프트 노드 + SP 지정값) — 홈 카드 배지·Issues 필터 (design 2026-09-09)
    stale_ref_count: int = 0
    # 맵 모드 — normal | framework(L5 연계 캔버스, design 2026-08-28)
    mode: str = "normal"
    # 컨설턴트 체계 소속 — category_id 존재가 소속 판정, consultant_code는 임포트 출처 (design 2026-08-08)
    category_id: int | None = None
    # "L1이름/.../연결노드이름" 조인 — 트랜지언트(DB 컬럼 아님), 응답 시점에 라우터가 계산해 주입
    category_path: str | None = None
    consultant_code: str | None = None
    # 오너 없이 임포트된 맵 — 배지 표시용. 재전달 owner 결정 적용 또는 수동 이전이 내린다 (spec 2026-09-03 §5)
    consultant_owner_pending: bool = False
    # framework 캔버스 전용 — 결착 카테고리(트랜지언트, get_map이 역조회로 주입) (design 2026-08-28 §8)
    linkage_category_id: int | None = None
    linkage_category_path: str | None = None
    # 확정 버튼 노출 여부 — sysadmin or 직속 L5 관리자만 true (트랜지언트, Track B Task 3)
    can_confirm: bool = False
    # 슬롯 변경 요청 결정권(직속 L5 관리자/sysadmin) — 승인 탭 fw_slot 행 게이트
    can_decide_slot: bool = False
    # framework 라이브 draft 열람권 — sysadmin·자기/조상 카테고리 권한자만 (룰 재정립 2026-09-02).
    # false면 상세 versions에서 draft가 제외돼 내려간다. 일반 맵은 항상 true(무의미).
    can_view_draft: bool = True
    # L6 Input/Output — 자유 텍스트(개행 구분 복수)
    sp_input: str | None = None
    sp_output: str | None = None
    sp_input_forms: str | None = None
    sp_output_forms: str | None = None
    # SP IO 항목 id — 지정 모달이 재저장 때 기존 id를 승계하려면 현행 값을 읽어야 한다 (io-linking §3)
    sp_input_ids: str | None = None
    sp_output_ids: str | None = None
    # 인터뷰 승격 필드 — 대표+폴백 쌍 (design 2026-08-19 §1.2)
    sp_start_condition: str | None = None
    sp_end_condition: str | None = None
    sp_gmp: str | None = None
    sp_gmp_fallback: str | None = None
    sp_frequency_fallback: str | None = None
    sp_total_time_fallback: str | None = None
    sp_touch_time: str | None = None
    sp_touch_time_fallback: str | None = None
    sp_system_fallback: str | None = None

    @field_validator("sp_duration", "sp_touch_time", mode="after")
    @classmethod
    def _clear_invalid_sp_duration(cls, value: str | None) -> str | None:
        # 레거시 자유텍스트("3일")가 응답 경계를 깨지 않게 소거 — NodeIn._normalize_duration과 동일 결정
        if value is None or value == "":
            return value
        return normalize_duration(value)


class MapDetailOut(MapOut):
    versions: list[VersionDetailOut]


class CategoryNodeOut(BaseModel):
    """카테고리 트리 1노드 — lazy 자식 조회 응답 (design 2026-08-08 §6)."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    code: str
    name: str
    level: int
    sort_order: int
    child_count: int = 0  # 직계 자식 카테고리 수
    map_count: int = 0  # 서브트리 전체(자기 포함)의 연결 맵 수 — 소프트삭제 제외, 가시성 무관
    # L5 연계 캔버스 — 결착 맵 id(없으면 None)·호출자 편집 가능 여부(권한자 체인, 배치 계산)
    linkage_map_id: int | None = None
    can_edit_linkage: bool = False
    # 홈 업무 체계 드릴다운(2026-09-18) — 상위 행 "L5 n" 카운트(서브트리 L5 수, 자기 포함)와 카드 메타.
    # 카드 메타는 /nodes만 채운다(/chain은 기본값) — 직속 관리자 1명(권한 행 login 정렬 첫 항목)은 전 레벨
    # (형제 열 표시), 캔버스 상태 none/draft/confirmed(확정 스냅샷 유무)와 pending fw_slot 요청 수는 L5만.
    l5_count: int = 0
    canvas_state: str | None = None
    admin: "CategoryAdminOut | None" = None
    slot_pending_count: int = 0
    # 관리 부서 — 자기 값(편집용)과 상위 상속을 반영한 유효값(표시·캔버스 owning_department 파생) (2026-09-21)
    admin_department: str | None = None
    effective_admin_department: str | None = None


class CategoryLiteOut(BaseModel):
    """전 카테고리 경량 행 — 탐색 모달의 클라이언트 검색(초성·비연속 매칭·하이라이트)용. 2,300행 ≈ 100KB (2026-09-19)."""

    id: int
    name: str
    level: int
    parent_id: int | None
    sort_order: int
    l5_count: int


class CategoryPermissionEntry(BaseModel):
    """카테고리 권한자 1행 — 행 존재=권한자(role 없음) (design 2026-08-28 §3)."""

    principal_type: Literal["user", "group"]
    principal_id: Annotated[str, StringConstraints(min_length=1, max_length=200)]


class CategoryPermissionRowOut(BaseModel):
    """전 카테고리 권한자 일괄 조회의 1행 — 설정 트리 인라인 표시용."""

    category_id: int
    principal_type: str
    principal_id: str


class CategoryPermissionsMapOut(BaseModel):
    rows: list[CategoryPermissionRowOut]


class CategoryPermissionsIn(BaseModel):
    permissions: list[CategoryPermissionEntry]


class CategoryPermissionsOut(BaseModel):
    permissions: list[CategoryPermissionEntry]


class LinkageMapOut(BaseModel):
    """연계 캔버스 멱등 열기 응답 (design 2026-08-28 §5)."""

    map_id: int
    added_count: int  # 이번 호출이 시드/보강으로 추가한 소속 L6 노드 수
    missing_count: int  # 보강 못한(뷰어·타인 점유) 미반영 소속 L6 수


class FrameworkConfirmIn(BaseModel):
    """연계 캔버스 확정 — major 체크 시 다음 메이저.0 (design 2026-08-28 §6)."""

    major: bool = False


class FrameworkConfirmOut(BaseModel):
    """확정 응답 — 생성된 스냅샷 + 메이저 승급 시 영구삭제된 마이너 라벨 (2026-08-28 개선)."""

    version: VersionOut
    pruned_labels: list[str] = []


class GateFailureOut(BaseModel):
    """확정 게이트 위반 1건 — subprocess.GateFailure 직렬화 (spec §4, Track B Task 3)."""

    code: str
    count: int
    node_ids: list[str]


class ConfirmReadinessOut(BaseModel):
    """GET confirm-readiness 응답 — major 토글 전 체크리스트 소스 (spec §4)."""

    ready: bool
    failures: list[GateFailureOut] = []


class GateFailureCountOut(BaseModel):
    """확정 게이트 위반 1건 — 배치 현황판용 경량판(node_ids 생략) (Track C Task 4)."""

    code: str
    count: int


class FrameworkOverviewRow(BaseModel):
    """배치 현황판 1행 — L5 카테고리 1개의 캔버스 상태 요약 (Track C Task 4)."""

    category_id: int
    path: str
    linkage_map_id: int | None = None
    latest_fw: str | None = None  # "v2.1" — 확정 스냅샷 없으면 None
    confirmed_at: str | None = None
    confirmed_by: str | None = None
    ready: bool | None = None  # 캔버스(linkage_map_id) 없으면 None
    failures: list[GateFailureCountOut] = []


class FrameworkOverviewOut(BaseModel):
    """GET /categories/framework-overview 응답 — path 오름차순 정렬 (Track C Task 4)."""

    rows: list[FrameworkOverviewRow]


class CategoryAdminOut(BaseModel):
    """레벨 요약 admins 1행 — level은 이 사람의 권한 행이 붙은 카테고리 레벨(상속 시 조상 레벨,
    동일인 중복이면 최소 level 채택) (Track C Task 5)."""

    login_id: str
    name: str
    level: int


class CategorySummaryL5Out(BaseModel):
    """CategorySummaryOut.l5 — level==5 캔버스 상태(FrameworkOverviewRow와 필드 동치,
    category_id/path만 제외 + can_edit_linkage) (Track C Task 5, 8)."""

    linkage_map_id: int | None = None
    latest_fw: str | None = None
    confirmed_at: str | None = None
    confirmed_by: str | None = None
    ready: bool | None = None
    failures: list[GateFailureCountOut] = []
    # 캔버스 미개설 시 "Open canvas"(생성) 노출 여부 — CategoryNodeOut.can_edit_linkage와 동일 의미
    # (체인 관리자 or sysadmin), FE 카드가 트리 Linkage 버튼과 같은 규칙을 쓰도록 (Track C Task 8 리뷰).
    can_edit_linkage: bool = False


class CategorySubtreeConfirmOut(BaseModel):
    """CategorySummaryOut.subtree_confirm — level<5 서브트리 L5 확정 현황 3종, 상호배타 집계.

    우선순위(브리프 고정): no_canvas(연계 캔버스 미개설) > confirmed(확정 스냅샷 ≥1,
    현재 draft의 ready 여부 무관) > not_ready(캔버스는 있으나 스냅샷 0) (Track C Task 5).
    """

    confirmed: int
    not_ready: int
    no_canvas: int


class CategorySummaryOut(BaseModel):
    """GET /categories/{id}/summary 응답 — 레벨 요약(공통 + level==5면 l5, level<5면
    subtree_confirm) (Track C Task 5)."""

    id: int
    name: str
    level: int
    path: str
    child_count: int
    subtree_l5_count: int
    subtree_map_count: int
    admins: list[CategoryAdminOut] = []
    l5: CategorySummaryL5Out | None = None
    subtree_confirm: CategorySubtreeConfirmOut | None = None
    # 관리 부서 — 유효값과 그 출처(자기면 None, 상속이면 상위 카테고리 이름) (2026-09-21)
    admin_department: str | None = None
    effective_admin_department: str | None = None
    admin_department_source: str | None = None


class CategoryCreateIn(BaseModel):
    """카테고리 생성 — sysadmin 전용. code 미지정 시 라우터가 `ui-{uuid8}` 자동 채번."""

    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=300)]
    parent_id: int | None = None
    code: (
        Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
        | None
    ) = None


class CategoryUpdateIn(BaseModel):
    """카테고리 부분 갱신 — name·parent_id(이동)·sort_order.

    parent_id는 `model_fields_set`으로 "미전송 vs null" 구분 필수 — null=루트로 이동,
    필드 자체 부재=이동 없음(라우터에서 판정, 스키마 레벨에선 둘 다 None으로 보임).
    """

    name: (
        Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=300)]
        | None
    ) = None
    parent_id: int | None = None
    sort_order: int | None = None
    # 관리 부서(조직 경로) — fields_set으로 미전송/null(해제) 구분. 값은 실제 조직 경로여야 한다(422)
    admin_department: (
        Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
        | None
    ) = None


class CategoryMapsOut(BaseModel):
    """카테고리 1노드에 직접 연결된 맵 페이지 — 비가시 맵은 hidden으로만 집계(name 미노출)."""

    total: int
    hidden: int
    maps: list[MapOut]


class FrameworkSearchCategory(BaseModel):
    # 체계 검색 결과(카테고리) — path는 루트→자기 이름 조인 (2026-08-30)
    id: int
    name: str
    level: int
    path: str | None = None


class FrameworkSearchMap(BaseModel):
    # 체계 검색 결과(맵) — path는 소속 카테고리 경로. 비가시 맵은 결과에서 제외(마스킹)
    id: int
    name: str
    category_id: int
    path: str | None = None


class FrameworkSearchOut(BaseModel):
    """체계 탐색 검색 — 이름 부분일치 카테고리·맵 (탐색 모달 검색, 2026-08-30)."""

    categories: list[FrameworkSearchCategory]
    maps: list[FrameworkSearchMap]


class MapCategoryIn(BaseModel):
    # 체계 카테고리 연결/해제 — null=해제, 존재 검증은 라우터에서 (design 2026-08-08)
    category_id: int | None = None


class FrameworkTransferIn(BaseModel):
    # 체계 슬롯(category_id+consultant_code) 이양 대상 맵 (design 2026-08-08)
    to_map_id: int


class SlotChangeIn(BaseModel):
    # L6 슬롯 변경 요청 — 5액션 공용 (spec 2026-09-06 §4.1)
    action: Literal["assign", "unassign", "move", "replace", "delete"]
    to_category_id: int | None = None
    to_map_id: int | None = None
    note: str | None = Field(None, max_length=500)
    dry_run: bool = False


class SlotChangeSideOut(BaseModel):
    category_id: int
    path: str | None = None
    approvers: list[str]
    satisfied_by_caller: bool


class SlotChangeImpactOut(BaseModel):
    home_canvas_nodes: int
    other_canvas_nodes: int
    referencing_maps: int
    edges_kept: int


class SlotChangeOut(BaseModel):
    # preview=dry_run, applied=관리자 즉시 적용, requested=승인 요청 생성(트랙 C)
    mode: Literal["preview", "applied", "requested"]
    request_id: int | None = None
    self_apply: bool
    sides: list[SlotChangeSideOut]
    impact: SlotChangeImpactOut


class PendingSlotChangeOut(BaseModel):
    # 대기 중 슬롯 변경 요청 + side별 승인자 + 호출자 결정권 (spec 2026-09-06 §4.2)
    request: ApprovalRequestOut
    sides: list[SlotChangeSideOut]
    remaining: list[int]
    can_decide: bool
    # 철회권 — 요청자·현재 오너·sysadmin (오너가 바뀌어도 새 오너가 정리할 수 있게, 사용자 결정 2026-09-07)
    can_withdraw: bool = False


class FrameworkImportRow(BaseModel):
    """임포트 리포트 1행 — action∈created/updated/unchanged/governance/error/warning
    (ImportReport.rows 미러, 인터뷰 임포트 응답 rows가 사용)."""

    code: str
    action: str
    detail: str = ""


# 오너·승인자는 2026-12-14 PwC 임포트 다이어트로 빠졌다 — AI 캠페인 문서에 없어 임포트가 바꾸지 않는다
GovernanceField = Literal["department", "notes"]


class GovernanceDecisionIn(BaseModel):
    """apply 때 체크한 거버넌스 항목 — dry-run 응답 governance[]의 (code, field)와 1:1 (spec 2026-09-03 §3)."""

    code: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
    field: GovernanceField


class FallbackNotesIn(BaseModel):
    """맵 단위 인터뷰 원문 메모 5종 — 에디터(점유권자)가 인스펙터에서 편집. 보낸 필드만 갱신, ""=지움
    (design 2026-09-03 followups §2). GMP·시간 대표값은 여기 없다(오너 전용 process-fields)."""

    gmp_fallback: str | None = None
    frequency_fallback: str | None = Field(default=None, max_length=200)
    total_time_fallback: str | None = Field(default=None, max_length=200)
    touch_time_fallback: str | None = Field(default=None, max_length=200)
    system_fallback: str | None = Field(default=None, max_length=200)


class NoteChangeOut(BaseModel):
    """임포트 노트 1건의 내용 차이 — 리포트가 git diff식 요약으로 펼쳐 보여준다."""

    model_config = ConfigDict(from_attributes=True)

    op: Literal["added", "removed", "changed"]
    kind: str
    title: str
    text: str
    prev_text: str = ""


class GovernanceDiffOut(BaseModel):
    """기존 맵 거버넌스 필드 차이 1건 — 체크한 것만 apply가 교체한다 (spec 2026-09-03 §3)."""

    model_config = ConfigDict(from_attributes=True)

    code: str
    name: str
    field: GovernanceField
    current: str
    delivered: str
    applied: bool
    # 화면 기본 체크 — notes만 True일 수 있다(사람이 고친 임포트 노트가 없으면 현행처럼 교체) (followups §3)
    default_checked: bool = False
    # field="notes" 전용 — 내용이 같은 스코프는 애초에 행이 안 오므로 항상 1건 이상이다
    note_changes: list[NoteChangeOut] = []


class MapNoteOut(BaseModel):
    """맵/L5 노트 1건 — 인터뷰 예외 규칙·VOC + 사용자 노트 (design 2026-08-18 §5, 2026-09-03 followups §3)."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    kind: str
    title: str | None
    text: str
    node_id: str | None
    source: str
    delivery_label: str | None = None
    created_at: datetime
    edited_at: datetime | None = None


class MapNoteIn(BaseModel):
    """노트 작성 — kind는 프리셋(note/exception/voc/rule_basis/open_item) 또는 자유 태그(≤50)."""

    kind: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=50)] = "note"
    title: Annotated[str, StringConstraints(strip_whitespace=True, max_length=300)] | None = None
    text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]


class MapNoteUpdateIn(BaseModel):
    """노트 수정 — 보낸 필드만 갱신. 임포트 노트를 고치면 edited_at이 찍힌다."""

    kind: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=50)] | None = None
    title: Annotated[str, StringConstraints(strip_whitespace=True, max_length=300)] | None = None
    text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)] | None = None


class CategoryNotesOut(BaseModel):
    """L5 스코프 노트 목록 + 편집 가능 여부(sysadmin 또는 체인 권한자)."""

    can_edit: bool
    notes: list[MapNoteOut]


class InterviewImportFileIn(BaseModel):
    """인터뷰 파일 1건 — content는 원문 그대로, 검증은 어댑터(consultant_interview) 담당."""

    name: Annotated[str, StringConstraints(strip_whitespace=True, max_length=300)]
    content: dict[str, Any]


class InterviewImportIn(BaseModel):
    """인터뷰 다중 파일 웹 임포트 요청 — 기본 dry-run (design 2026-08-18 §1)."""

    files: list[InterviewImportFileIn] = []
    apply: bool = False
    label: (
        Annotated[str, StringConstraints(strip_whitespace=True, max_length=100)] | None
    ) = None
    # apply 때만 의미 — dry-run은 무시. 전달분 차이에 없는 항목은 422 (spec 2026-09-03 §3)
    decisions: list[GovernanceDecisionIn] = []


class InterviewIssueOut(BaseModel):
    """어댑터 키 검증 이슈 1행 — severity∈error/warning, path는 rows[i].actions[j] 표기."""

    severity: str
    path: str
    message: str


class InterviewImportFileOut(BaseModel):
    """파일별 리포트 — ok=False(error 존재)면 그 파일 전체가 임포트에서 제외된 것."""

    name: str
    ok: bool
    map_count: int
    note_count: int
    issues: list[InterviewIssueOut]


class InterviewImportOut(BaseModel):
    """인터뷰 임포트 응답 — files(어댑터 검증) + rows(엔진 리포트, 기존 500캡 규칙)."""

    applied: bool
    files: list[InterviewImportFileOut]
    summary: dict[str, int]
    rows: list[FrameworkImportRow]
    truncated: bool
    governance: list[GovernanceDiffOut] = []


# SP 노드가 링크 맵 지정값에서 상속하는 회당 파라미터 — FE `lib/params.ts` SP_PARAM_FIELDS와 같은 5종
SP_INHERITED_PARAMS = ("duration", "touch_time", "cost_krw", "cost_usd", "headcount")


class NodeIn(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    # 컬럼 String(200) — 넘으면 운영 Postgres가 저장을 500으로 깬다(리뷰 2026-10-19 H-4)
    title: str = Field(default="", max_length=200)
    description: str = ""
    node_type: str = "process"
    # hex 색 또는 빈 값(타입 기본색) — 형식은 API 경계에서 검증
    color: str = Field(default="", pattern=r"^$|^#[0-9a-fA-F]{6}$")
    # BPM 속성 (spec §7 Phase B)
    assignee: str = Field(default="", max_length=100)
    # 단일값 역할 — trim만, 목록 강제 없음 (design 2026-09-11 §2)
    assignee_role: str = Field(default="", max_length=100)
    department: str = Field(default="", max_length=100)
    system: str = Field(default="", max_length=100)
    duration: str = Field(default="", max_length=50)
    # 회당 단가 파라미터 — 무효값은 validator가 경계에서 "" 소거, 비용 배타만 422 (design 2026-07-13)
    cost_krw: str = Field(default="", max_length=50)
    cost_usd: str = Field(default="", max_length=50)
    headcount: str = Field(default="", max_length=50)
    annual_count: str = Field(default="", max_length=50)
    fte: str = Field(default="", max_length=50)
    # 7번째 회당 파라미터 — duration과 동일 정규화·소거 (design 2026-08-19 §2)
    touch_time: str = Field(default="", max_length=50)
    # 인터뷰 승격 필드 — input/output은 개행 구분 복수 (design 2026-08-19 §1.1)
    input: str = ""
    output: str = ""
    # 항목별 데이터 폼 — input/output 줄과 1:1 정렬(빈 줄=미지정). 후행 공백 줄만 소거(정렬 보존)
    input_forms: str = ""
    output_forms: str = ""
    # IO 링크 — itemId-only 참조. 서버는 무해석 왕복, 정합성은 FE reconcile 담당 (io-linking §3)
    output_ids: str = ""
    input_links: str = ""
    output_links: str = ""
    input_flags: str = ""
    start_condition: str = ""
    end_condition: str = ""
    # 시스템 원문 폴백 — 편집 경로는 폴백 툴팁 한정, CSV/AI 표면 제외 (design 2026-08-19 §3)
    system_fallback: str = Field(default="", max_length=200)
    # 활동별 GMP — 맵 sp_gmp와 동일 3값. 무효값은 "" 소거(from_attributes 응답 겸용이라 422 대신)
    gmp: str = Field(default="", max_length=20)
    # 참조 링크 — 스킴 검증은 클라이언트(CSV 파서·링크 렌더)에서. 자유 타이핑 자동저장이 깨지지 않게 길이만 제한
    url: str = Field(default="", max_length=500)
    # URL 표시 라벨 — url이 비면 아래 validator가 함께 소거(캐스케이드 삭제를 서버 경계에서 보장)
    url_label: str = Field(default="", max_length=100)
    pos_x: float = 0.0
    pos_y: float = 0.0
    sort_order: int = 0
    # 다중 그룹(태그) 소속 — 노드가 여러 그룹에 동시 소속. 빈 배열=무소속
    group_ids: list[str] = Field(default_factory=list)
    # 하위프로세스 참조 (node_type="subprocess")
    linked_map_id: int | None = None
    follow_latest: bool = True
    linked_version_id: int | None = None
    # 플레이스홀더 출처 L5 — linked_map_id가 빈 SP만 의미 (design 2026-08-28 §10.1)
    placeholder_category_id: int | None = None
    # 노드 표시 폭 px — SP 그립 조절값, None=타입 기본(180). 배치성이라 diff/확정 시그니처 제외 (2026-08-30)
    width: int | None = Field(default=None, ge=100, le=400)
    # 대표 끝 (node_type="end")
    is_primary_end: bool = False
    # 병렬로 켠 출구 키("__primary__" 또는 SP 끝 키) — 출력 규칙(확정 게이트 6) 입력
    parallel_outputs: list[Annotated[str, StringConstraints(max_length=200)]] = Field(default_factory=list, max_length=50)

    @field_validator("parallel_outputs", mode="before")
    @classmethod
    def _coerce_parallel_outputs(cls, value: object) -> object:
        # 레거시 DB(컬럼 NULL)에서 from_attributes 로드 시 None → []
        return [] if value is None else value

    @field_validator("parallel_outputs", mode="after")
    @classmethod
    def _dedupe_parallel_outputs(cls, value: list[str]) -> list[str]:
        # 빈 키 제거·중복 제거(순서 유지) — 같은 출구를 두 번 켜도 한 번. 키는 다듬지 않는다: SP 끝 키는 끝 제목
        # 원문이라, 앞뒤 공백이 있는 끝의 키만 잘라 내면 핸들과 어긋나 그 출구의 병렬이 저장마다 사라졌다 (리뷰 F-8)
        return list(dict.fromkeys(key for key in value if key.strip()))

    @field_validator("assignee_role", mode="after")
    @classmethod
    def _strip_assignee_role(cls, value: str) -> str:
        return value.strip()

    @field_validator("group_ids", mode="before")
    @classmethod
    def _coerce_group_ids(cls, value: object) -> object:
        # 레거시 DB(컬럼 NULL)에서 from_attributes 로드 시 None → [] 로 보정
        return [] if value is None else value

    @field_validator("duration", "touch_time", mode="after")
    @classmethod
    def _normalize_duration(cls, value: str) -> str:
        # 무효(레거시 자유텍스트 포함)는 "" — model_config(from_attributes=True)가 GET 응답
        # 직렬화에도 쓰여 422를 내면 레거시 행 조회가 깨진다. "" 소거로 ①화면에서 즉시 사라지고
        # ②다음 저장 때 물리적으로도 비워져 "기존 duration 전부 버림"(design 2026-07-11 §2.3)을
        # 경계에서 집행한다. touch_time은 duration과 동일 H.MM 계약 (design 2026-08-19 §2).
        normalized = normalize_duration(value)
        return "" if normalized is None else normalized

    @field_validator("cost_krw", "cost_usd", "headcount", "annual_count", "fte", mode="after")
    @classmethod
    def _normalize_numeric_params(cls, value: str) -> str:
        # duration과 동일한 이유로 무효값은 "" 소거 (위 _normalize_duration 주석 참고)
        return normalize_numeric_param(value)

    @field_validator("gmp", mode="after")
    @classmethod
    def _normalize_gmp(cls, value: str) -> str:
        # 3값 외는 "" 소거 — duration과 동일 결정(경계 스크럽, design 2026-08-20)
        text = value.strip()
        return text if text in GMP_VALUES else ""

    @field_validator("input_forms", "output_forms", "output_ids", "input_links", "output_links", "input_flags", mode="after")
    @classmethod
    def _trim_trailing_form_lines(cls, value: str) -> str:
        # 후행 공백 줄만 소거 — 선행/중간 빈 줄은 input/output 줄과의 1:1 정렬이라 보존
        return value.rstrip()

    @model_validator(mode="after")
    def _drop_label_without_url(self) -> "NodeIn":
        if not self.url.strip():
            self.url_label = ""
        return self

    @model_validator(mode="after")
    def _drop_parallel_on_decision(self) -> "NodeIn":
        # 판단 노드엔 병렬 출구가 없다(출력 규칙 밖) — 남은 플래그가 CSV 왕복에서 판단을 병렬 일반 노드로 뒤집었다 (리뷰 D-3)
        if self.node_type == "decision":
            self.parallel_outputs = []
        return self

    @model_validator(mode="after")
    def _clear_inherited_sp_params(self) -> "NodeIn":
        # SP 노드의 회당 파라미터 5종은 링크 맵 지정값을 읽기전용으로 상속한다 — 화면은 상속값을 보여 주는데 AI 신규 SP
        # 경로 등으로 저장값이 따로 쌓이면 CSV·비교·확정 서명이 다른 값을 봤다. 직접 편집은 annual_count·fte뿐 (리뷰 F-7)
        if self.node_type == "subprocess":
            for name in SP_INHERITED_PARAMS:
                setattr(self, name, "")
        return self

    @model_validator(mode="after")
    def _check_single_currency(self) -> "NodeIn":
        _assert_single_currency(self.cost_krw, self.cost_usd)
        return self


HandleSide = Literal["top", "bottom", "left", "right"]

# React Flow 엣지 type 문자열 그대로 저장 — default=곡선(bezier), smoothstep=꺾은선, straight=직선.
# ""=레거시 미지정(FE가 꺾은선으로 렌더)
LineStyle = Literal["", "default", "smoothstep", "straight"]


class EdgeIn(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    source_node_id: str
    target_node_id: str
    label: str = Field(default="", max_length=200)  # 컬럼 String(200) (리뷰 H-4)
    source_side: HandleSide = "right"
    target_side: HandleSide = "left"
    source_handle: str | None = Field(default=None, max_length=200)
    target_handle: str | None = Field(default=None, max_length=200)
    line_style: LineStyle = ""
    # 임포트 출처의 게이트웨이 종별. "parallel"만 앱이 해석(§4 게이트 6 예외) — 그 외는 자유 문자열
    gateway: str | None = Field(default=None, max_length=20)


class NodeOut(NodeIn):
    # 플레이스홀더 출처 경로 — 응답 전용 트랜지언트(그래프 라우터가 build_category_paths로 주입)
    placeholder_category_path: str | None = None


class FlatNodeOut(NodeIn):
    # 전체 그래프 조회용 — 계보 정보 포함 (검색·버전 diff, spec §7 Phase B)
    source_node_id: str | None = None
    # 플레이스홀더 출처 경로 — 비교 화면 배지 소스, /graph와 동일 주입 (2026-08-30 #5)
    placeholder_category_path: str | None = None


class GroupIn(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    # 상위 그룹 id — 중첩(그룹 안 그룹). null=최상위
    parent_group_id: str | None = None
    label: str = Field(default="", max_length=200)
    color: str = Field(default="", pattern=r"^$|^#[0-9a-fA-F]{6}$")


class GraphIn(BaseModel):
    nodes: list[NodeIn]
    edges: list[EdgeIn]
    groups: list[GroupIn] = []


class SubprocessRefOut(BaseModel):
    # 링크 대상 맵의 지정 상태·어트리뷰트 — 노드에 복사하지 않는 라이브 참조 렌더 소스 (spec 2026-07-06)
    designated: bool
    # 링크맵의 현재 이름 — subprocess 노드 라벨은 이 이름을 라이브로 따른다(맵 개명 즉시 반영). 영구삭제 맵은 None.
    name: str | None = None
    # 링크맵이 삭제(휴지통/영구)됨 — 스테일 링크 교체 CTA 게이트 (design §10.1 확장 2026-08-30)
    deleted: bool = False
    # 호출자가 볼 수 없는 미지정 링크 맵이라 가렸다 — 등록 요청·버전 고정처럼 그 맵을 읽는 조작을 숨긴다 (리뷰 W-5)
    hidden: bool = False
    # 이양 후계자 — 은퇴 체인을 살아있는 맵까지 추적한 결과(없으면 None). 교체 다이얼로그 추천 소스
    successor_map_id: int | None = None
    successor_name: str | None = None
    # 살아 있지만 슬롯을 넘긴 맵(retired_to_map_id 존재) — 캔버스 stale 룩 + Replace CTA (spec 2026-09-06 §6.2)
    superseded: bool = False
    # 이 맵의 최신 슬롯 변경(assign/unassign/move/replace/delete) — 호버 패널 "해제된 날" 등
    slot_changed_at: datetime | None = None
    slot_changed_action: str | None = None
    # 이 맵이 후계자로 슬롯을 받은 시각 — "이양된 날" + 최근 이양 배지
    succeeded_at: datetime | None = None
    map_updated_at: datetime | None = None
    department: str | None = None
    assignee: str | None = None
    assignee_role: str | None = None
    system: str | None = None
    duration: str | None = None
    # SP 지정 파라미터 3종 — SP 지정 어트리뷰트와 동일 소스 (design 2026-07-13 §2.2)
    cost_krw: str | None = None
    cost_usd: str | None = None
    headcount: str | None = None
    # 담당자 기준 참고치 — SP 노드 annual_count/fte 행의 호버 힌트(노드 값과 별개) (design 2026-09-03 §4)
    annual_count: str | None = None
    fte: str | None = None
    # 7번째 파라미터 + 승격 필드 상속 소스 — SP 노드가 read-only 렌더 (design 2026-08-19 §3)
    touch_time: str | None = None
    input: str | None = None
    output: str | None = None
    # 항목별 데이터 폼 — input/output 줄과 1:1 정렬(read-only 상속 표시용, 2026-08-20)
    input_forms: str | None = None
    output_forms: str | None = None
    # SP IO 항목 id — 미러 해석용 (io-linking §3)
    input_ids: str | None = None
    output_ids: str | None = None
    start_condition: str | None = None
    end_condition: str | None = None
    # 빈도 원문 — SP 노드 annual_count 입력 힌트(읽기 전용, 수정은 링크 맵 설정에서)
    frequency_fallback: str | None = None
    # 링크 맵 GMP 분류 — SP 노드 캔버스 필 상속 표시(read-only, design 2026-08-20)
    gmp: str | None = None
    url: str | None = None
    url_label: str | None = None
    # 링크맵의 체계 경로 — 캔버스에서 외부 L6 출신 배지 소스(라이브 파생) (design 2026-08-28 §8)
    category_path: str | None = None
    # 홈 L5 카테고리 id — 외부 L6 색상 키(같은 L5=같은 색), 경로 rename에도 안정 (2026-08-28 개선)
    category_id: int | None = None
    # 값은 링크 맵 description(지정 설명=맵 설명). 키 이름만 폐기 컬럼(sp_description, 2026-08-31 드랍)의
    # 레거시 — 개명은 FE SubprocessRef 소비처와 동시 배포가 필요해 유지 (critic:04)
    sp_description: str | None = None

    @field_validator("duration", "touch_time", mode="after")
    @classmethod
    def _clear_invalid_duration(cls, value: str | None) -> str | None:
        # 레거시 자유텍스트("2일")가 칩/합산을 깨지 않게 응답 경계에서 소거
        if value is None or value == "":
            return value
        return normalize_duration(value)  # 무효면 None


class SubprocessUsedByOut(BaseModel):
    """이 맵을 서브프로세스로 링크한 부모 맵 1건 — 라이브 버전 기준 (design 2026-07-18)."""

    map_id: int
    name: str
    owning_department: str | None = None
    node_count: int  # 부모의 라이브 버전에서 이 맵을 링크한 subprocess 노드 수


class SubprocessUsageOut(BaseModel):
    """SP 지정 메타 + 역참조(used-by) 목록 — 인스펙터 Subprocess 탭 소스 (design 2026-07-18)."""

    designated: bool
    designated_at: datetime | None = None
    changed_by: str | None = None
    changed_at: datetime | None = None
    # 지정은 최신 게시본 라이브 참조 — 버전을 박제하지 않으므로 응답 시점에 해석해 동봉
    designated_version_id: int | None = None
    designated_version_number: int | None = None
    designated_version_label: str | None = None
    used_by: list[SubprocessUsedByOut] = []
    hidden_count: int = 0  # 존재하지만 호출자 권한으로 볼 수 없는 부모 맵 수


class GraphOut(BaseModel):
    nodes: list[NodeOut]
    edges: list[EdgeIn]
    groups: list[GroupIn] = []
    locked: bool = False  # True → caller is below viewer; empty payload, no graph built
    # 그래프 내 subprocess 노드들의 linked_map_id별 지정 정보 — 경고·잠금·어트리뷰트 표시 소스
    subprocess_refs: dict[int, SubprocessRefOut] = {}


class VersionGraphOut(BaseModel):
    nodes: list[FlatNodeOut]
    edges: list[EdgeIn]
    # 에디터 루트 그래프(/graph/all)도 지정 정보 동봉 — GraphOut.subprocess_refs와 동일 (spec 2026-07-06)
    subprocess_refs: dict[int, SubprocessRefOut] = {}


class CheckoutIn(BaseModel):
    # True면 다른 사용자의 유효한 잠금도 인수 (spec §7 Phase C)
    force: bool = False


class CheckoutOut(BaseModel):
    checked_out_by: str | None
    checked_out_at: datetime | None
    # 요청 사용자가 현재 잠금 소유자인지
    mine: bool
    # L5 캔버스 확정 요청 대기 중이라 결정권자만 점유할 수 있다 — 클라이언트는 읽기 전용 + 대기 안내 (리뷰 E-1)
    confirm_pending: bool = False


class CheckoutTransferIn(BaseModel):
    """점유권 이전 요청 — 대상 login_id."""
    to: str


class CommentCreate(BaseModel):
    node_id: str
    body: str = Field(min_length=1, max_length=2000)


class CommentUpdate(BaseModel):
    resolved: bool


class CommentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    node_id: str
    author: str
    body: str
    resolved: bool
    created_at: datetime


class NotificationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    type: str
    map_id: int | None
    version_id: int | None
    message: str
    # 구조화 컨텍스트 — FE가 언어 토글에 맞춰 렌더, None(레거시)이면 message 폴백
    payload: dict | None = None
    read: bool
    created_at: datetime
    # 가리키는 맵이 휴지통(삭제 대기)에 있는지 — 목록·읽음 응답이 채운다. 실행 알림은 이때 실행을 열지 않고 따로 표시한다
    map_in_trash: bool = False


class NotificationBulkDeleteIn(BaseModel):
    """알림 일괄 삭제 — ids/read_only/before 중 정확히 1개 (design 2026-07-16).

    before는 해당 날짜 00:00 KST 미만(그 이전 날들) 삭제.
    """

    ids: list[int] | None = None
    read_only: bool | None = None
    before: date | None = None

    @model_validator(mode="after")
    def validate_exactly_one_criterion(self) -> "NotificationBulkDeleteIn":
        provided = [self.ids is not None, self.read_only is not None, self.before is not None]
        if sum(provided) != 1:
            raise ValueError("provide exactly one of: ids, read_only, before")
        if self.read_only is False:
            raise ValueError("read_only must be true when provided")
        return self


class NotificationBulkDeleteOut(BaseModel):
    deleted: int


class NotificationPurgeGroupOut(BaseModel):
    """purge-preview 1묶음 — type+message 동일 행 집계 (design 2026-07-16)."""

    type: str
    message: str
    count: int
    first_at: datetime
    last_at: datetime


class NotificationPurgeGroupIn(BaseModel):
    type: str
    message: str


class NotificationPurgeIn(BaseModel):
    """확정 퍼지 — [from 00:00, to+1일 00:00) KST 내 선택 묶음 전 수신자 행 삭제."""

    model_config = ConfigDict(populate_by_name=True)

    from_date: date = Field(alias="from")
    to_date: date = Field(alias="to")
    groups: list[NotificationPurgeGroupIn] = Field(min_length=1)


class FeedbackCreate(BaseModel):
    kind: Literal["bug", "suggestion", "question", "etc"]
    body: str = Field(min_length=1, max_length=4000)
    context: dict = Field(default_factory=dict)


class FeedbackUpdate(BaseModel):
    # 부분 갱신 — 제공된 필드만. 권한은 서버가 필드별 검증
    # (status=sysadmin · reply=sysadmin·done아닐때 · body=작성자·draft일때)
    status: Literal["draft", "in_progress", "done"] | None = None
    reply: str | None = Field(default=None, max_length=4000)
    body: str | None = Field(default=None, min_length=1, max_length=4000)


class FeedbackOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    kind: str
    body: str
    author: str
    context: dict
    status: str
    reply: str
    created_at: datetime
    body_edited_at: datetime | None
    reply_at: datetime | None
    done_at: datetime | None
    reply_notified_at: datetime | None = None
    status_notified_at: datetime | None = None


class FeedbackNoteCreate(BaseModel):
    body: str = Field(min_length=1, max_length=2000)


class FeedbackNoteUpdate(BaseModel):
    body: str = Field(min_length=1, max_length=2000)


class FeedbackNoteOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    feedback_id: int
    author: str
    body: str
    created_at: datetime
    edited_at: datetime | None = None
    archived_at: datetime | None = None


class FeedbackNoteRevisionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    body: str
    created_at: datetime


class FeedbackNotifyIn(BaseModel):
    # reply=답글 도착 알림(재발송 허용) · status=상태변경 알림(1회 한정)
    kind: Literal["reply", "status"]


class FeedbackCounts(BaseModel):
    total: int
    mine: int
    in_progress: int
    done: int


class FeedbackListOut(BaseModel):
    items: list[FeedbackOut]
    counts: FeedbackCounts


class NoticeCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    body_md: str = Field(default="", max_length=20000)
    importance: Literal["important", "normal"] = "normal"
    starts_at: datetime
    ends_at: datetime | None = None
    notify_all: bool = False


class NoticeUpdate(BaseModel):
    # 제공된 필드만 갱신(exclude_unset) — ends_at=null은 '무제한'으로 명시 갱신
    title: str | None = Field(default=None, min_length=1, max_length=200)
    body_md: str | None = Field(default=None, max_length=20000)
    importance: Literal["important", "normal"] | None = None
    starts_at: datetime | None = None
    ends_at: datetime | None = None


class NoticeDraftOut(BaseModel):
    """공지 초안 파일(docs/notices) — 목록은 body가 빈 문자열, 한 편 조회만 본문을 싣는다."""

    file: str
    title: str
    body: str = ""


class NoticeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    body_md: str
    importance: str
    starts_at: datetime
    ends_at: datetime | None
    created_by: str
    created_at: datetime


class MeOut(BaseModel):
    username: str
    ai_enabled: bool
    # 편집용 매뉴얼 사이트 주소 — 비어 있으면 에디터 버튼 숨김 (F9)
    manual_url: str = ""
    # CSV 임포트 안내 문서 주소 — 비어 있으면 매뉴얼 버튼 숨김
    csv_manual_url: str = ""
    name: str
    role: str
    department: str
    # 부서 소속 판정용 org_path(루트→리프, "A/B/C") — 프론트 멤버 하이라이트(HM-2)
    org_path: str = ""
    # BPM 시스템 관리자 여부 — 프론트 sysadmin-only UI 게이팅용
    is_sysadmin: bool
    # 대시보드 열람 가능 여부 — 설정 탭 노출 게이팅 (design 2026-07-11)
    can_view_dashboard: bool = False
    # 내 상위 부서장 체인(리프→루트, 본인 제외) — 피커 Manager 라벨·승인자 우선 정렬 (2026-07-09)
    manager_ids: list[str] = []
    # 카테고리 권한자로 직접 지정된 seed 카테고리 id 목록 — 레벨 위임 UI 게이팅용 (Track C Task 1)
    category_admin_root_ids: list[int] = []


class MeDashboardActivityOut(BaseModel):
    """홈 개인 대시보드 활동 카운터 — 각 값은 해당 목록 API와 같은 집합을 센다."""

    approvals_pending: int  # GET /inbox/approvals 항목 수
    requests_pending: int  # 내가 올린 pending 승인 요청 + 점유권 이전 요청
    checkouts_held: int  # 내가 점유 중인 버전(소프트삭제 맵 제외)
    unread_notifications: int
    feedback_mine: int
    feedback_mine_open: int  # status != done
    last_login_at: datetime | None = None  # 오늘(KST) 이전의 마지막 로그인 기록 — 없으면 None
    runs_open: int = 0  # 내가 참여한 열린 실행 전체 수(줄 상한과 무관)
    runs_problem: int = 0  # 그중 문제 노드가 있는 실행
    runs_idle: int = 0  # 그중 방치 경고 일수를 넘긴 실행(자동 중단 임박) — 문제 실행과 겹칠 수 있다


class MeDashboardCheckoutOut(BaseModel):
    map_id: int
    map_name: str
    visibility: Literal["private", "public"] = "private"  # 행 선두 아이콘용
    version_id: int
    version_label: str
    version_number: int | None = None
    checked_out_at: datetime | None = None
    waiting_requests: int = 0  # 이 버전을 향한 pending 점유권 이전 요청 수


class MeDashboardRequestOut(BaseModel):
    kind: str  # ApprovalRequest.kind 또는 "checkout_transfer"
    id: int
    map_id: int
    map_name: str
    status: str
    created_at: datetime


class MeDashboardEventOut(BaseModel):
    event_type: str
    map_id: int
    map_name: str
    version_id: int
    version_label: str
    version_number: int | None = None
    actor: str
    actor_name: str | None = None
    note: str | None = None
    created_at: datetime


class MeDashboardCategoryOut(BaseModel):
    """내가 권한자인 seed 카테고리 1개의 서브트리 요약 (category_admin_root_ids 순서)."""

    category_id: int
    name: str
    level: int
    linkage_map_id: int | None = None
    l5_count: int  # 서브트리(자기 자신 포함)의 level 5 카테고리 수
    unconfirmed_count: int  # 그중 연계 캔버스는 있으나 confirmed 스냅샷이 없는 L5 수
    slot_pending_count: int  # 서브트리 카테고리에 걸린 맵의 pending fw_slot 요청 수


class MeDashboardRunOut(BaseModel):
    """내가 참여한 열린 실행 한 줄 — 급한 순(문제 → 방치 → 다음)으로 정렬해 내려 준다 (design 2026-11-04 §4.8)."""

    run_id: int
    map_id: int
    map_name: str
    version_id: int
    name: str
    scope: Literal["solo", "shared"]
    participant_count: int
    state_kind: Literal["problem", "idle", "next"]
    state_title: str  # problem: 첫 문제 노드, next: 첫 ready|active 노드. 볼 수 없는 하위 맵 노드는 빈 문자열
    state_more: int  # state_title 말고 남은 같은 종류 노드 수
    is_idle: bool = False  # 방치 경고 일수를 넘김 — 문제가 있어도 true("곧 중단"은 문제와 별개, R20)
    idle_days: int = 0  # is_idle일 때만 채운다
    stop_in_days: int = 0  # is_idle일 때만 채운다 — 자동 중단까지 남은 날(0이면 곧바로)
    done: int
    total: int
    last_activity_at: datetime


class MeDashboardEndedRunOut(BaseModel):
    """내가 참여한 최근 끝난 실행 한 줄(완료·중단, 모든 맵) — 끝난 실행만 남아도 맵을 찾지 않고 연다."""

    run_id: int
    map_id: int
    map_name: str
    version_id: int
    name: str
    scope: Literal["solo", "shared"]
    participant_count: int
    status: Literal["done", "stopped"]
    done: int
    total: int
    ended_at: datetime


class MeDashboardOut(BaseModel):
    activity: MeDashboardActivityOut
    checkouts: list[MeDashboardCheckoutOut] = []
    requests: list[MeDashboardRequestOut] = []
    recent_events: list[MeDashboardEventOut] = []
    framework: list[MeDashboardCategoryOut] = []
    runs: list[MeDashboardRunOut] = []
    runs_ended: list[MeDashboardEndedRunOut] = []  # 최근 끝난 순 상한 _ENDED_RUN_LIMIT


class EmployeeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    login_id: str
    name: str
    title: str
    source: str
    role: str
    department: str
    korean_name: str
    korean_dept: str
    active: bool
    # env(BPM_SYSADMINS) 계산값 — ORM 속성이 아니라 라우터에서 채움
    is_sysadmin: bool = False


class SyncSummaryOut(BaseModel):
    """HR 전체 동기화 요약 (design 2026-08-10 §5-9). aborted_reason 있으면 DB 무변경 중단."""

    scanned: int
    upserted: int
    deactivated: int
    deleted: int
    skipped: int
    org_mismatches: int
    truncated_levels: int
    departments_upserted: int
    title_refreshed: int | None = None
    position_refreshed: int | None = None
    position_unmatched: int | None = None
    position_unmatched_sample: list[str] = []  # 미매칭 EMPID 샘플(≤10) — 사번 포맷 진단
    aborted_reason: str | None = None


class HrSyncPreviewOut(BaseModel):
    """이행 드라이런 리포트 (design 2026-08-10 §9) — 샘플 리스트는 50개 캡."""

    scanned: int
    skipped: int
    would_upsert: int
    would_deactivate: int
    would_delete: int
    org_mismatches: int
    truncated_levels: int
    korean_overwrites: int
    new_login_ids: list[str]
    delete_login_ids: list[str]
    case_mismatches: list[str]
    orphan_dept_paths: list[str]


# ── 관리 콘솔 API (sysadmin-only, Layer 4 Task 0b) ──────────────────────────

class AdminUserOut(BaseModel):
    """시스템 관리 콘솔용 — sysadmin only / Richer employee row for admin console."""

    login_id: str
    name: str
    department: str
    role: str          # 'admin' | 'user'
    is_sysadmin: bool
    org_levels: list[str]  # non-null org_l1..org_l5 in root→leaf order
    active: bool       # False = AD account disabled (userAccountControl bit 0x2)
    korean_name: str   # AD 미제공 — 어드민 임포트 전용 (2026-07-09)
    korean_dept: str


class AdminDeptOut(BaseModel):
    """부서 행 — 관리 콘솔 department-table / Department row for admin console."""

    name: str          # leaf segment (display label)
    org_levels: list[str]  # full path levels root→leaf (variable depth)
    korean_name: str = ""  # departments.name_ko (2026-08-11 dept_info→departments 전환)


# ── 고아 참조 감사 (design 2026-09-09) ──────────────────────────────

RefSource = Literal[
    "map_grant", "group_member", "owning_dept", "sp_dept", "node_dept",
    "map_owner", "map_collab", "map_approver", "group_user", "category_perm",
    "sp_assignee", "node_assignee",
]


RefOutcome = Literal["direct", "checkout", "new_draft", "approval", "notify", "locked", "pending"]
RefLockReason = Literal[
    "in_workflow", "request_pending", "owner_left", "in_approval", "framework", "not_eligible", "group_inactive",
]
# no_access: 노드 담당자 대체 값이 그 맵을 못 봄 · no_new_grant: 대체가 평소 줄 수 없는 grant라 옛 grant 제거만 일어남
RefWarning = Literal["no_access", "no_new_grant"]
# 노드 줄이 겨냥한 버전 — 작업본 상태 또는 게시본
RefVersionStatus = Literal["draft", "pending", "approved", "rejected", "published"]
# 적용이 건너뛴 이유 — 잠김 사유·게시 대기, 그리고 적용 시점 재판정의 범위 밖·이미 바뀜
RefSkipReason = Literal[
    "in_workflow", "request_pending", "owner_left", "in_approval", "framework", "not_eligible", "group_inactive",
    "pending", "out_of_scope", "already_changed",
]


class RefNotifyToOut(BaseModel):
    """notify 줄의 수신자 — role은 오너/점유자 구분(알림 payload `as`와 같은 값)."""

    id: str
    name: str
    role: Literal["owner", "holder"]


class RefCardLineOut(BaseModel):
    """카드 줄 — target_id는 적용이 되돌려주는 행 키('{source}:{pk}'), from_value는 줄이 속한 원래 그룹의 값."""

    source: RefSource
    target_id: str
    from_value: str
    count: int
    outcome: RefOutcome
    reason: RefLockReason | None = None
    notify_to: RefNotifyToOut | None = None
    warning: RefWarning | None = None
    map_id: int | None = None
    map_name: str | None = None
    map_role: Literal["editor", "owner"] | None = None
    version_id: int | None = None
    version_label: str | None = None
    # 노드 줄 전용 — 작업본을 겨냥하면 그 상태(draft·rejected·pending·approved), 게시본이면 "published"
    version_status: RefVersionStatus | None = None
    group_id: int | None = None
    group_name: str | None = None
    category_id: int | None = None
    category_name: str | None = None
    # 노드 줄 전용 — 그 버전에서 이 값을 가진 노드 제목(정렬, 상한 ref_audit.NODE_TITLE_LIMIT, 곳 수는 count)
    node_titles: list[str] = []


class RefCardOut(BaseModel):
    """같은 대상(부서 리프·사람)을 참조하는 줄들의 묶음 — 화면 카드 하나."""

    kind: Literal["dept", "user"]
    key: str
    label: str
    sub: str
    lines: list[RefCardLineOut]


class RefAuditScopeOut(BaseModel):
    """히어로 "범위" 칩 — 내가 고칠 수 있는 맵·그룹·카테고리 수."""

    maps: int
    groups: int
    categories: int


class RefAuditOut(BaseModel):
    departments: list[RefCardOut]
    users: list[RefCardOut]
    scope: RefAuditScopeOut
    generated_at: datetime


class RefAuditSummaryOut(BaseModel):
    """빨간 점 소스 — 직접 고칠 수 있는 줄의 곳 수 합."""

    actionable: int


class RefTargetIn(BaseModel):
    """고를 줄 하나 — 카드 줄의 target_id와 그 줄의 원래 값(같은 target_id가 값마다 따로 있을 수 있다)."""

    target_id: Annotated[str, StringConstraints(min_length=3, max_length=100)]
    from_value: Annotated[str, StringConstraints(min_length=1, max_length=1200)]


class RefApplyIn(BaseModel):
    """미리보기·적용 공통 본문 — 고른 줄을 to_value로 대체하거나(replace) 지운다(remove)."""

    kind: Literal["dept", "user"]
    mode: Literal["replace", "remove"] = "replace"
    to_value: Annotated[str, StringConstraints(max_length=1200)] = ""
    targets: list[RefTargetIn] = Field(min_length=1, max_length=500)


class RefPreviewLineOut(BaseModel):
    """줄 하나의 판정 — 합친 카드는 같은 target_id를 값마다 보내므로 (target_id, from_value)가 키다."""

    target_id: str
    from_value: str
    outcome: RefOutcome
    reason: RefLockReason | None = None
    notify_to: RefNotifyToOut | None = None
    warning: RefWarning | None = None


class RefPreviewOut(BaseModel):
    """적용 시점과 같은 판정 — 쓰기 없음. 범위 밖·이미 바뀐 줄은 싣지 않는다."""

    lines: list[RefPreviewLineOut]


class RefDraftOut(BaseModel):
    map_id: int
    version_id: int


class RefSkippedOut(BaseModel):
    target_id: str
    reason: RefSkipReason


class RefApplyOut(BaseModel):
    places: dict[str, int]  # 결과(direct·checkout·new_draft·approval·notify) → 곳 수
    drafts: list[RefDraftOut]  # 새로 만든 Draft — 게시해야 반영된다
    approval_requests: int
    notified: int  # 알림 수신자 수
    skipped: list[RefSkippedOut]


class AdminDirectoryOut(BaseModel):
    users: list[AdminUserOut]
    departments: list[AdminDeptOut]


# ── 디렉터리 API (collaborator picker, Layer 4 Task 0) ──────────────────────

class DirectoryUserOut(BaseModel):
    """협업자 피커용 — 인증 사용자 누구나 조회 가능 / For picker; any authenticated user."""

    id: str       # login_id
    name: str     # English display name
    department: str
    title: str = ""     # 직급 — 멤버 2번째 줄(H2)
    org_path: str = ""  # 루트→리프 org_path — 멤버 2번째 줄 말단 org·부서 카운트(H2)
    role: str = "user"  # admin | user — 로컬 로그인 피커에서 관리자 식별용
    korean_name: str = ""  # 멤버 카드 한/영 토글용
    korean_dept: str = ""  # 담당자 피커 한글 부서 검색용
    position: str = ""  # 노출 직책(allowlist 필터, 아니면 빈 문자열) — 멤버 카드 title 병기 (설계 2026-08-11 §5·§6)


class EligibleApproverOut(DirectoryUserOut):
    """승인자 후보 — 디렉터리 기본 + 소속 경로(승인자 카드 표시용, ST)."""

    org_path: str = ""  # 루트→리프 조직 경로(센터/부서/팀/그룹/파트)


class DirectoryDeptOut(BaseModel):
    """부서 principal 후보 — principalId = org_path 문자열 / dept principal; id = org_path string."""

    id: str       # org_path ("l1/l2/l3" or leaf segment)
    name: str     # leaf segment (display label)
    korean_name: str = ""  # departments.name_ko(리프명 키) — 피커 한/영 표시·검색 (2026-08-11 dept_info→departments 전환)


class DirectoryOut(BaseModel):
    users: list[DirectoryUserOut]
    departments: list[DirectoryDeptOut]


class DeptInfoValueOut(BaseModel):
    """부서 부가정보 값 — dept_infos 맵 원소 (키는 영문 부서명)."""

    korean_name: str = ""


class EligibleAssigneesOut(BaseModel):
    """노드 담당자/부서 후보 — 맵 조회권한(viewer+) 보유 직원 + 그 직원들의 부서 (F5)."""

    users: list[DirectoryUserOut]
    departments: list[str]
    # 부서명 → 한글 부서명 (departments.name_ko 보유 부서만) — 부서 셀렉트 검색·한/영 표시용
    dept_infos: dict[str, DeptInfoValueOut] = {}


# subprocess는 P2 유사 SP 수락으로 작업본에 존재할 수 있어 에코 허용 — 환각은 orchestrator가 강등
AI_NODE_TYPES = {"start", "process", "decision", "end", "subprocess"}


class CatalogEntryIn(BaseModel):
    """카탈로그 항목 — 정식 표기 + 별칭(검색·입력 시 정식 표기로 치환) (design 2026-09-12 §1)."""

    value: str = Field(min_length=1, max_length=100)
    # 개수 상한은 pydantic이 아니라 서버 정규화(normalize_managed_entries)가 집행 — 422 대신
    # 초과분을 조용히 잘라 저장한다(레거시 대량 데이터 유입 시에도 요청 자체는 성공해야 함)
    aliases: list[str] = Field(default_factory=list)


class CatalogEntryOut(BaseModel):
    value: str
    aliases: list[str] = []


class AppSettingsOut(BaseModel):
    """앱 런타임 설정 — AI 챗 기능 팁 + 대화 보존 상한 + 노출 직책 allowlist."""

    ai_chat_tips: list[str]
    ai_chat_max_sessions_per_map: int
    ai_chat_max_messages_per_session: int
    ai_chat_retention_days: int
    # 실행 체크(Run) 정리 기준 — 방치 경고/자동 중지/요약 일수, 열린 실행·보관 상한 (design 2026-11-04)
    run_idle_warn_days: int
    run_idle_stop_days: int
    run_summary_days: int
    run_open_solo_cap: int
    run_open_shared_cap: int
    run_keep_shared_cap: int
    run_keep_solo_cap: int
    # 관리자 런타임 AI 차단 — true면 env AI_ENABLED와 무관하게 전 AI 표면 503 (2026-07-30)
    ai_access_disabled: bool = False
    # 부서장으로 노출할 EDW 직책(FRNM) allowlist — /api/me manager_ids 산출 기준 (설계 2026-08-11 §5)
    exposed_positions: list[str] = []
    # employees.position distinct 정렬 목록 — allowlist 편집 UI 참고용, 읽기전용
    available_positions: list[str] = []
    # 관리 목록(카탈로그) — 역할·시스템 자동완성 옵션 + 별칭 (design 2026-09-11 §3.1, 2026-09-12 §1)
    assignee_roles: list[CatalogEntryOut] = []
    systems: list[CatalogEntryOut] = []
    # nodes.system ∪ process_maps.sp_system distinct — 관리자가 사용 중 값을 목록으로 승격하는 후보(읽기전용)
    available_systems: list[str] = []
    updated_by: str | None = None
    updated_at: datetime | None = None


class AppSettingsUpdate(BaseModel):
    """부분 갱신 — None 필드는 유지. 팁을 빈 목록으로 보내면 기본 팁으로 복원."""

    ai_chat_tips: list[str] | None = Field(default=None, max_length=50)
    ai_chat_max_sessions_per_map: int | None = Field(default=None, ge=1, le=200)
    ai_chat_max_messages_per_session: int | None = Field(default=None, ge=10, le=2000)
    ai_chat_retention_days: int | None = Field(default=None, ge=7, le=3650)
    run_idle_warn_days: int | None = Field(default=None, ge=1, le=3650)
    run_idle_stop_days: int | None = Field(default=None, ge=1, le=3650)
    run_summary_days: int | None = Field(default=None, ge=1, le=3650)
    run_open_solo_cap: int | None = Field(default=None, ge=1, le=1000)
    run_open_shared_cap: int | None = Field(default=None, ge=1, le=1000)
    run_keep_shared_cap: int | None = Field(default=None, ge=1, le=1000)
    run_keep_solo_cap: int | None = Field(default=None, ge=1, le=1000)
    ai_access_disabled: bool | None = None
    # 빈 목록 저장 = 전부 비노출(get_exposed_positions가 기본값으로 되돌리지 않음)
    exposed_positions: list[str] | None = Field(default=None, max_length=50)
    # 관리 목록 — 서버가 trim·중복 제거·100자 컷. 빈 목록 저장 허용(시스템은 Other만 남는다)
    # 문자열은 별칭 없는 엔트리로 승격(구 클라이언트·스크립트 호환)
    assignee_roles: list[CatalogEntryIn | str] | None = Field(default=None, max_length=500)
    systems: list[CatalogEntryIn | str] | None = Field(default=None, max_length=500)


class CatalogsOut(BaseModel):
    """관리 목록 읽기 — 로그인 유저 전원(에디터 자동완성 소스). 편집은 /admin/app-settings(sysadmin)."""

    assignee_roles: list[CatalogEntryOut]
    systems: list[CatalogEntryOut]


class AiPromptOut(BaseModel):
    """AI 프롬프트 항목 — content는 유효값(오버라이드 있으면 그것, 없으면 코드 기본값)."""

    key: str
    content: str
    is_customized: bool
    updated_by: str | None = None
    updated_at: datetime | None = None


class AiPromptUpdate(BaseModel):
    content: str = Field(max_length=50_000)  # 프롬프트 상한 — 가장 긴 기본값(~6k)의 여유 배수

    @field_validator("content")
    @classmethod
    def check_not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("content must not be blank")
        return value


class AiTipsOut(BaseModel):
    tips: list[str]


class AiChatTurn(BaseModel):
    # 경계에서 역할 제약 — 클라이언트가 system 역할을 주입하지 못하도록 (security.md)
    role: Literal["user", "assistant"]
    content: str


class AiChatRequest(BaseModel):
    instruction: str = Field(min_length=1, max_length=2000)
    history: list[AiChatTurn] = Field(default_factory=list, max_length=20)
    # 사용할 모델 id — 없으면 서버 기본(settings.ai_model). 프론트가 /ai/models에서 선택
    model: str | None = None
    # 대화 세션 — None이면 첫 메시지 시점에 서버가 새 세션 생성(지연 생성)
    session_id: int | None = None


class AiModelsOut(BaseModel):
    models: list[str]


# ---- 비교 화면 AI 요약 (2026-09-18) ----
# diff는 프론트(merge-diff.ts)가 계산한 결과를 컴팩트하게 전송 — 파이썬에 diff 로직을 복제하지 않는다.
# ref는 프론트가 하이라이트 클릭→캔버스 포커스 복원에 쓰는 임시키(n1/e1…); 모델은 이를 인용만 한다.
class CompareDiffField(BaseModel):
    field: str = Field(max_length=40)
    before: str = Field(default="", max_length=500)
    after: str = Field(default="", max_length=500)


class CompareDiffNode(BaseModel):
    ref: str = Field(max_length=16)
    # unchanged = 흐름 문맥용 이웃 노드(변경 노드 상하류) — 보고서가 흐름 영향을 추론할 재료 (2026-09-21)
    status: Literal["added", "removed", "changed", "unchanged"]
    title: str = Field(max_length=200)
    node_type: str = Field(default="", max_length=30)
    changes: list[CompareDiffField] = Field(default_factory=list, max_length=40)
    # 추가 노드의 핵심 속성 — 보고서가 "무엇을 누가 어디서 하는 단계"인지 서술하기 위한 재료 (2026-09-20)
    description: str = Field(default="", max_length=300)
    assignee_role: str = Field(default="", max_length=100)
    department: str = Field(default="", max_length=100)
    system: str = Field(default="", max_length=100)


class CompareDiffEdge(BaseModel):
    ref: str = Field(max_length=16)
    status: Literal["added", "removed", "changed", "unchanged"]
    source: str = Field(max_length=200)  # 노드 제목
    target: str = Field(max_length=200)
    label: str = Field(default="", max_length=200)
    label_before: str = Field(default="", max_length=200)
    # SP 출구 끝("main exit"=대표 끝) — 대표 끝이 아닌 끝이나 끝이 바뀐 엣지만, 그 외 "" (사용자 결정 D4)
    exit: str = Field(default="", max_length=200)
    exit_before: str = Field(default="", max_length=200)


# 버전 파라미터 합계 before/after — FE 요약 탭(sumVersionParam)이 계산한 사실. AI는 해석만 한다.
class CompareMetric(BaseModel):
    field: str = Field(max_length=40)
    base: str = Field(default="", max_length=50)
    target: str = Field(default="", max_length=50)


# 입출력 항목 변경 + 상대 노드(출력이면 소비처, 입력이면 산출처) — 산출물 끊김 판단 재료
class CompareIoChange(BaseModel):
    ref: str = Field(max_length=16)
    side: Literal["input", "output"]
    text: str = Field(max_length=200)
    status: Literal["added", "removed"]
    peers: list[str] = Field(default_factory=list, max_length=10)


class CompareDiffTotals(BaseModel):
    nodes_added: int = Field(default=0, ge=0)
    nodes_removed: int = Field(default=0, ge=0)
    nodes_changed: int = Field(default=0, ge=0)
    edges_added: int = Field(default=0, ge=0)
    edges_removed: int = Field(default=0, ge=0)
    edges_changed: int = Field(default=0, ge=0)


class CompareDiffPayload(BaseModel):
    nodes: list[CompareDiffNode] = Field(default_factory=list, max_length=200)
    # 문맥 엣지(무변경)까지 실리므로 노드보다 상한이 크다
    edges: list[CompareDiffEdge] = Field(default_factory=list, max_length=400)
    # 상한 초과로 잘린 개수 — 프롬프트에 "외 N건"으로 알린다
    omitted_nodes: int = Field(default=0, ge=0)
    omitted_edges: int = Field(default=0, ge=0)
    totals: CompareDiffTotals = Field(default_factory=CompareDiffTotals)
    metrics: list[CompareMetric] = Field(default_factory=list, max_length=8)
    io_changes: list[CompareIoChange] = Field(default_factory=list, max_length=80)


class CompareSummaryRequest(BaseModel):
    base_version_id: int
    target_version_id: int
    lang: Literal["ko", "en"] = "ko"
    diff: CompareDiffPayload
    # 캐시 무시 재생성 — "다시 생성" 버튼 전용
    force: bool = False


# 항목 종류 태그 — 프론트가 아이콘·상태색으로 그린다(사용자 결정 2026-09-21, 1안). 모델이 모르는 값을 내면 note로.
COMPARE_POINT_KINDS: tuple[str, ...] = (
    "added",
    "removed",
    "changed",
    "increase",
    "decrease",
    "flow",
    "control",
    "risk",
    "note",
)


# 근거 ref가 붙는 한 줄 항목 — 요지 절의 항목·영향·미언급 공용
class CompareSummaryPoint(BaseModel):
    point: str = Field(max_length=300)
    kind: str = Field(default="note", max_length=20)
    refs: list[str] = Field(default_factory=list, max_length=20)

    @field_validator("kind", mode="before")
    @classmethod
    def _normalize_kind(cls, value: object) -> str:
        return value if isinstance(value, str) and value in COMPARE_POINT_KINDS else "note"


# 보고서 한 절 — 소제목 + 명사형 종결 항목 목록 + 근거 ref(프론트가 캔버스 포커스 칩으로 렌더)
class CompareSummarySection(BaseModel):
    heading: str = Field(max_length=200)
    points: list[CompareSummaryPoint] = Field(default_factory=list, max_length=8)
    refs: list[str] = Field(default_factory=list, max_length=20)


class CompareSummaryOut(BaseModel):
    """비교 AI 보고서 — 결재자에게 올리는 개조식 4블록: 요지(의도별)·흐름 영향·코멘트 대비 미언급·확인 질문 (2026-09-21)."""

    title: str = Field(max_length=300)
    opening: str = Field(default="", max_length=600)
    sections: list[CompareSummarySection] = Field(default_factory=list, max_length=8)  # 개정 요지 — 의도별 묶음
    impacts: list[CompareSummaryPoint] = Field(default_factory=list, max_length=8)  # 흐름·통제·부담 영향
    unmentioned: list[CompareSummaryPoint] = Field(default_factory=list, max_length=8)  # 제출 코멘트 대비 미언급
    questions: list[str] = Field(default_factory=list, max_length=5)  # 결재 전 제출자 확인 질문
    closing: str = Field(default="", max_length=300)
    # 아래는 서버가 채움 — 모델 출력 아님
    has_submit_note: bool = False  # 제출 코멘트 유무(없으면 FE가 미언급 대조 생략 안내). 캐시 내용에 포함
    stats: CompareDiffTotals | None = None  # 요청 totals 에코(근거 집계 줄)
    generated_at: datetime | None = None  # 캐시 행 생성 시각
    cached: bool = False  # True면 모델 호출 없이 저장본 반환


class SubmitNoteDraftRequest(BaseModel):
    """제출 시 변경 사유 초안 — 최신 게시본(base, 없으면 None=첫 제출) 대비 초안(target) diff."""

    base_version_id: int | None = None
    target_version_id: int
    lang: Literal["ko", "en"] = "ko"
    diff: CompareDiffPayload


class SubmitNoteDraftOut(BaseModel):
    note: str = Field(max_length=500)  # VersionEvent.note 상한과 동일


class AiChatSessionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    map_id: int
    map_name: str
    title: str
    message_count: int
    updated_at: datetime


class AiChatSessionsOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    sessions: list[AiChatSessionOut]  # updated_at desc


class AiChatMessageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    role: Literal["user", "assistant"]
    content: str
    kind: str | None = None
    # 제안 원자료(kind별 서브셋) — 오염 행은 None (parse_proposal_payload 강등)
    payload: dict | None = None
    version_id: int | None = None
    created_at: datetime


class AiChatMessagesOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    messages: list[AiChatMessageOut]  # 시간 오름차순(페이지 내)
    has_more: bool  # before 커서로 더 오래된 기록 존재 여부


class AiNodeAttributes(BaseModel):
    """노드 비즈니스 메타 (선택) — NodeIn보다 느슨한 제약. AI 생성/제안에 실어 보냄 (Phase 2).

    실제로 검증하는 것은 max_length·duration 정규화(_normalize_duration)·통화 배타
    (_check_single_currency)뿐이다. cost_krw/cost_usd/headcount/annual_count/fte는 숫자 형식
    정규화기가 없다(NodeIn._normalize_numeric_params와 달리) — 최종 정규화·소거는 프론트가
    변환해 보내는 PUT /graph의 NodeIn 검증에서 일어난다(finding: 과거 주석이 "NodeIn과 동일
    제약"이라 적어 이 클래스만으로 숫자 검증이 끝난다고 오해할 수 있었다).

    부분 갱신 시맨틱(증분 편집): None(생략)=기존 값 유지, ""=지움, 값=설정.
    graph 생성/ops add에서는 None을 빈값으로 취급한다(프론트 aiNodeToGraphNode).

    담당자(assignee)는 AI 표면에서 쓰기·읽기 모두 제외 — 실명은 에디터 피커 전용이라 모델이 지어내지
    못하게 스키마에서 아예 받지 않고(에코해도 pydantic이 버림), 프롬프트 직렬화(ai_prompt._serialize_node)·
    비교 AI 페이로드에도 싣지 않는다. 사람 필드는 역할(assignee_role)만
    (사용자 결정 2026-09-12, 읽기 확장 2026-10-02).
    """

    assignee_role: str | None = Field(default=None, max_length=100)
    department: str | None = Field(default=None, max_length=100)
    system: str | None = Field(default=None, max_length=100)
    duration: str | None = Field(default=None, max_length=50)
    # 회당 단가 파라미터 — 길이·통화 배타만 여기서 검증(숫자 형식 정규화는 없음). None=유지, ""=삭제
    # (design 2026-07-13 §6). 숫자 형식 정규화는 PUT /graph의 NodeIn._normalize_numeric_params에서.
    cost_krw: str | None = Field(default=None, max_length=50)
    cost_usd: str | None = Field(default=None, max_length=50)
    headcount: str | None = Field(default=None, max_length=50)
    annual_count: str | None = Field(default=None, max_length=50)
    fte: str | None = Field(default=None, max_length=50)
    # 7번째 파라미터 + 인터뷰 승격 텍스트 필드 — passthrough. 폴백 컬럼은 AI 표면 제외 (design 2026-08-19 §3)
    touch_time: str | None = Field(default=None, max_length=50)
    input: str | None = None
    output: str | None = None
    start_condition: str | None = None
    end_condition: str | None = None
    color: str | None = Field(default=None, pattern=r"^$|^#[0-9a-fA-F]{6}$")
    # 참조 링크 — NodeIn과 동일하게 길이만 서버 검증(스킴은 클라이언트) (url-label design 2026-07-07)
    url: str | None = Field(default=None, max_length=500)
    url_label: str | None = Field(default=None, max_length=100)
    # 병렬 출구(노드 기본 출구) — None=유지, true/false=켬/끔. 프론트가 parallel_outputs로 변환 (출력 규칙 2026-10-01)
    parallel: bool | None = None

    @field_validator("duration", "touch_time", mode="after")
    @classmethod
    def _normalize_duration(cls, value: str | None) -> str | None:
        # None(생략)은 부분 갱신 시맨틱상 "유지"라 정규화 대상이 아니다 — 그대로 보존
        if value is None:
            return None
        normalized = normalize_duration(value)
        return "" if normalized is None else normalized

    @model_validator(mode="after")
    def _check_single_currency(self) -> "AiNodeAttributes":
        # None(미제공=유지)은 배타 검사에서 빈 값으로 취급 — 부분 갱신 시맨틱과 동치
        _assert_single_currency(self.cost_krw or "", self.cost_usd or "")
        return self


class AiNode(BaseModel):
    key: str = Field(min_length=1, max_length=50)
    # 빈 제목 허용 — 인터뷰 델타 계약의 키 에코 {"key": ...}용 (orchestrator._expand_delta가 복원)
    title: str = Field(default="", max_length=200)
    node_type: str = "process"
    description: str = ""
    # 선택 메타 — 미제공이면 None (apply가 빈값/기존값으로 처리, D1)
    attributes: AiNodeAttributes | None = None
    # 소속 그룹 — AiProposal.groups[].key 참조 (단일 태그). null=무소속
    group_key: str | None = Field(default=None, max_length=50)
    # 서브프로세스 링크 대상 — AI 에코가 값을 실어 보낼 수 있게 열어둔다 (design 2026-07-23 §7 P2).
    # 서버 보정은 인터뷰 draw 턴뿐이다(orchestrator._sanitize_subprocess가 이전 작업본에 있던 링크만 남김).
    # 에디터 챗(routers/ai.py)은 검증 없이 통과시키고, FE 변환(aiNodeToGraphNode·buildGraphFromAiProposal)이
    # 실린 linked_map_id로 Call Activity를 만든다 — 매칭된 기존 노드는 기존 링크가 우선. 의도적 현행 유지(사용자 결정 2026-10-02)
    linked_map_id: int | None = None


class AiEdge(BaseModel):
    source: str
    target: str
    label: str = ""


class AiGroup(BaseModel):
    """그룹(레인/박스) 제안 — key는 노드 group_key가 참조하는 임시키 (Phase 2)."""

    key: str = Field(min_length=1, max_length=50)
    label: str = Field(default="", max_length=200)
    color: str = Field(default="", pattern=r"^$|^#[0-9a-fA-F]{6}$")
    parent_key: str | None = Field(default=None, max_length=50)


AiOpAction = Literal[
    "add",
    "remove",
    "connect",
    "relabel",
    "set_attr",
    "disconnect",
    "set_edge_label",
    "set_desc",
]


class AiOp(BaseModel):
    """증분 편집 연산 (D1 하이브리드 편집 경로). node_id는 [현재 그래프]의 캐노니컬 id.

    구조만 정의 — node_id 교차검증·실제 적용은 라우터/프론트(Phase 3). action별 사용 필드:
    add(node) · remove(node_id) · connect(source/target/label) · relabel(node_id/title)
    · set_attr(node_id/attributes, 부분 갱신) · disconnect(source/target)
    · set_edge_label(source/target/label) · set_desc(node_id/description).
    """

    action: AiOpAction
    node_id: str | None = None
    node: AiNode | None = None
    source: str | None = None
    target: str | None = None
    label: str | None = Field(default=None, max_length=200)
    title: str | None = None
    attributes: AiNodeAttributes | None = None
    description: str | None = Field(default=None, max_length=2000)


class AiStep(BaseModel):
    """워크스루 단계 (Phase 5). node_id는 현 그래프의 캐노니컬 id."""

    order: int
    node_id: str
    narration: str = ""


AiSeverity = Literal["high", "medium", "low"]


class AiFinding(BaseModel):
    """분석 결과 항목 (Phase 4). node_ids는 현 그래프의 캐노니컬 id."""

    severity: AiSeverity
    category: str = Field(max_length=50)
    node_ids: list[str] = Field(default_factory=list)
    message: str
    suggestion: str = ""


class AiProposal(BaseModel):
    # 판별 타입 5종 — graph/answer는 활성, ops/walkthrough/analysis는 정의만(Phase 3~5 활성)
    kind: Literal["graph", "answer", "walkthrough", "analysis", "ops"]
    message: str = ""
    nodes: list[AiNode] = Field(default_factory=list)
    edges: list[AiEdge] = Field(default_factory=list)
    groups: list[AiGroup] = Field(default_factory=list)
    ops: list[AiOp] = Field(default_factory=list)
    steps: list[AiStep] = Field(default_factory=list)
    findings: list[AiFinding] = Field(default_factory=list)
    # 적재된 대화 세션 id — 라우터가 저장 후 세팅(AI 출력에는 없음)
    session_id: int | None = None

    @model_validator(mode="after")
    def _check_graph_integrity(self) -> "AiProposal":
        # graph만 구조 검증 — ops/walkthrough/analysis의 node_id 교차검증은 라우터(현 그래프 필요)
        if self.kind != "graph":
            return self
        keys = [node.key for node in self.nodes]
        if len(keys) != len(set(keys)):
            raise ValueError("duplicate node keys")
        keyset = set(keys)
        for node in self.nodes:
            if node.node_type not in AI_NODE_TYPES:
                raise ValueError(f"invalid node_type: {node.node_type}")
        for edge in self.edges:
            if edge.source not in keyset or edge.target not in keyset:
                raise ValueError("edge references unknown node key")
        # 그룹 키 유일성 + node.group_key / group.parent_key 참조 무결성
        group_keys = [group.key for group in self.groups]
        if len(group_keys) != len(set(group_keys)):
            raise ValueError("duplicate group keys")
        group_keyset = set(group_keys)
        for node in self.nodes:
            if node.group_key is not None and node.group_key not in group_keyset:
                raise ValueError(f"node references unknown group key: {node.group_key}")
        for group in self.groups:
            if group.parent_key is not None and group.parent_key not in group_keyset:
                raise ValueError(f"group references unknown parent key: {group.parent_key}")
        return self


class HrSyncPersonOut(BaseModel):
    """HR 동기화 회차에서 바뀐 사람 1명 — 기록 시점의 이름·부서 스냅샷."""

    login_id: str
    name: str = ""
    department: str = ""


class HrSyncRunOut(BaseModel):
    """HR 전체 동기화 회차 요약 — 설정 Batch jobs 탭 이력 목록 / one HR full-sync run."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    ran_at: datetime
    outcome: str
    detail: str | None
    scanned: int
    created: int
    deactivated: int
    reactivated: int
    deleted: int
    skipped: int
    duplicates: int
    managed: int
    mass_departure: bool


class HrSyncChangesOut(BaseModel):
    created: list[HrSyncPersonOut] = []
    deactivated: list[HrSyncPersonOut] = []
    reactivated: list[HrSyncPersonOut] = []
    deleted: list[HrSyncPersonOut] = []
    duplicates: list[HrSyncPersonOut] = []


class HrSyncRunDetailOut(HrSyncRunOut):
    """회차 요약 + 바뀐 사람 목록 — 행을 펼칠 때만 받는다(대량 퇴직 회차는 수천 명)."""

    changes: HrSyncChangesOut = HrSyncChangesOut()

    @field_validator("changes", mode="before")
    @classmethod
    def _default_changes(cls, value: object) -> object:
        return {} if value is None else value  # 실패 회차는 바뀐 사람이 없어 NULL로 남는다


class BatchRunOut(BaseModel):
    """배치 작업 실행 기록 — 잡·결과별 최신 1행 (설정 Batch jobs 탭) / latest run per (job, outcome)."""

    model_config = ConfigDict(from_attributes=True)

    job: str
    outcome: str
    ran_at: datetime
    detail: str | None


class BackupFileOut(BaseModel):
    """백업 파일 목록 항목 — 설정 Batch jobs 탭의 다운로드 리스트 / one downloadable backup file."""

    filename: str
    size: int
    modified_at: datetime


class BackupRunOut(BaseModel):
    """온디맨드 백업 결과 — sqlite=completed(즉시 파일 생성), postgres=requested(사이드카가 트리거 처리)."""

    status: Literal["completed", "requested"]
    filename: str | None = None


class TableInfoOut(BaseModel):
    """admin 테이블 뷰어 — 테이블명 + 행수(선택 pill 표시용) / table name + row count for selector pills."""

    name: str
    count: int


class TableDataOut(BaseModel):
    """admin 테이블 뷰어 — 선택 테이블의 페이징/정렬/필터된 행 / Paginated table rows for the admin viewer."""

    columns: list[str]
    rows: list[dict[str, Any]]
    total: int
    page: int
    size: int


class EmbedCheckOut(BaseModel):
    """임베드 체크 — True/False=판정, None=대상 도달 실패(판정 불가) (embed-check design 2026-07-08)."""

    embeddable: bool | None


# ---------- AI 컨설턴트 인터뷰 (design 2026-07-23) ----------

InterviewUserTurnType = Literal["answer", "choice", "confirm", "skip"]


class InterviewCreateIn(BaseModel):
    version_id: int
    lang: Literal["ko", "en"] = "ko"


class InterviewTurnIn(BaseModel):
    type: InterviewUserTurnType
    content: str = Field(default="", max_length=4000)
    choice_id: str | None = Field(default=None, max_length=20)


class InterviewRevertIn(BaseModel):
    stage: str = Field(min_length=1, max_length=20)


class InterviewMessageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    seq: int
    role: str
    kind: str
    content: str
    payload: dict | None = None
    stage: str
    superseded: bool
    created_at: datetime


class InterviewCheckpointOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    stage: str
    message_seq: int
    # 프론트 체크포인트 클릭 프리뷰용 — 확정 전 맵만 먼저 되돌려 보여준다 (실사용 피드백 2026-07-27)
    working_graph: dict | None = None
    created_at: datetime


class InterviewAttachmentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    filename: str
    mime: str
    size: int
    status: str
    error: str
    created_at: datetime


class InterviewDrawIn(BaseModel):
    """그리기 이벤트 입력 — multi(구조 스테이지 완료 복수안) / single(수동·redraw·최종안)."""

    variants: Literal["multi", "single"] = "single"


class InterviewApplyParamsIn(BaseModel):
    """params 표 수동 편집 반영 — 활동 제목 → {필드: 값}. 없으면 수집분(facts) 그대로 적용.

    유효 필드 필터·facts 딥머지는 라우터가 수행 — 수동 변경도 AI 컨텍스트(facts)에 남는다 (2026-07-30).
    """

    params_table: dict[str, dict[str, str]] | None = None


class InterviewSpAcceptIn(BaseModel):
    """유사 SP 제안 수락 — 제안 메시지 id로 대상 구간·맵을 특정 (design 2026-07-23 §7 P2)."""

    message_id: int


class KbDocumentOut(BaseModel):
    """지식기반 라이브러리 문서 — sysadmin 관리 목록용 (design 2026-07-23 §7 P2)."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    filename: str
    mime: str
    status: str
    uploaded_by: str
    chunk_count: int = 0  # 인덱싱 완료 여부 표식 — 0이면 대기/실패
    created_at: datetime


class InterviewStateOut(BaseModel):
    id: int
    map_id: int
    version_id: int
    status: str
    current_stage: str
    lang: str
    # 확정 facts — 프론트 아웃라인 패널(수집된 정보) 렌더용 (speed redesign §6)
    facts: dict = Field(default_factory=dict)
    working_graph: dict | None = None
    messages: list[InterviewMessageOut] = Field(default_factory=list)
    checkpoints: list[InterviewCheckpointOut] = Field(default_factory=list)
    attachments: list[InterviewAttachmentOut] = Field(default_factory=list)
    # 충돌 경고 판정용 — 현재 draft updated_at vs 세션 시작 시점
    version_updated_at: datetime | None = None
    base_graph_updated_at: datetime | None = None
    # 묶인 버전이 아직 편집 가능한지 — 그 Draft가 게시되면 적용 전에 retarget으로 지금 Draft로 옮긴다(G-10)
    version_editable: bool = True
    # 턴 응답 전용 그리기 신호(비영속) — "multi" | "single" | None (speed redesign §4)
    draw_due: str | None = None


class LoginIn(BaseModel):
    """ldap 모드 로그인 요청 (설계 §4)."""

    login_id: str = Field(alias="loginId", min_length=1, max_length=100)
    password: str = Field(max_length=200)

    model_config = ConfigDict(populate_by_name=True)


class LoginOut(BaseModel):
    """로그인 성공 응답 — 토큰과 만료시각만, 자격증명 관련 정보는 절대 포함하지 않는다."""

    token: str
    expires_at: datetime = Field(serialization_alias="expiresAt")


class LocalAccountIn(BaseModel):
    """로컬 계정(외부 컨설턴트) 생성 요청 — sysadmin 전용 (설계 §5)."""

    login_id: str = Field(alias="loginId", min_length=1, max_length=100)
    name: str = Field(max_length=200)
    dept_code: str | None = Field(default=None, alias="deptCode", max_length=100)
    role: str = Field(default="user")
    password: str = Field(min_length=1, max_length=200)
    is_sysadmin: bool = Field(default=False, alias="isSysadmin")

    model_config = ConfigDict(populate_by_name=True)


class LocalAccountPatch(BaseModel):
    """로컬 계정 부분 갱신 — password는 있으면 재설정."""

    name: str | None = Field(default=None, max_length=200)
    dept_code: str | None = Field(default=None, alias="deptCode", max_length=100)
    role: str | None = None
    password: str | None = Field(default=None, min_length=1, max_length=200)
    is_sysadmin: bool | None = Field(default=None, alias="isSysadmin")
    active: bool | None = None

    model_config = ConfigDict(populate_by_name=True)


class LocalAccountOut(BaseModel):
    """로컬 계정 조회 응답 — password_hash는 절대 포함하지 않는다."""

    login_id: str = Field(serialization_alias="loginId")
    name: str
    department: str
    dept_code: str | None = Field(serialization_alias="deptCode")
    role: str
    is_sysadmin: bool = Field(serialization_alias="isSysadmin")
    # BPM_SYSADMINS로 지정된 계정 — UI에서 회수 불가(설계 §3.1 불변식)
    env_sysadmin: bool = Field(serialization_alias="envSysadmin")
    active: bool
    created_by: str = Field(serialization_alias="createdBy")
    updated_at: datetime = Field(serialization_alias="updatedAt")


# ── Framework interview (AI L5 campaign, spec 2026-09-21) ──


class FrameworkInterviewCreateIn(BaseModel):
    category_id: int
    brief: str = ""
    lang: Literal["ko", "en"] = "ko"


class FrameworkExternalRefIn(BaseModel):
    """외부 참조 카드의 대상 — 다른 L5의 기존 L6(map_id·l6) 또는 L5만 아는 플레이스홀더(l6=None).
    인터뷰 JSON 0.5 externalTasks[]로 나간다(refId=ref_id, l5.nodeCode=l5_code) (2026-09-29)."""

    ref_id: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
    l5_code: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
    l5_label: Annotated[str, StringConstraints(max_length=200)] = ""
    l6: Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)] | None = None
    map_id: int | None = None


class FrameworkPlanCardIn(BaseModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
    summary: str = ""
    owner_role: Annotated[str, StringConstraints(max_length=100)] = ""
    department: Annotated[str, StringConstraints(max_length=100)] = ""
    depends_on: list[str] = []  # 선행 카드 이름
    existing_code: str | None = None  # 병합된 기존 L6 맵의 task_id
    # external = 다른 L5의 L6/L5 참조 타일 — 태스크(설문·드로잉) 없이 흐름에만 참여한다
    mode: Literal["new", "keep", "revise", "external"] = "new"
    external: FrameworkExternalRefIn | None = None

    @model_validator(mode="after")
    def _check_external(self) -> "FrameworkPlanCardIn":
        if (self.mode == "external") != (self.external is not None):
            raise ValueError("external cards need an external reference, and only they may carry one")
        return self


class FrameworkInterviewPlanIn(BaseModel):
    cards: list[FrameworkPlanCardIn] = []
    lock: bool = False
    brief: str | None = None  # None=유지(첨부 병합분을 덮지 않는다), 값=교체


class FrameworkInterviewAnswersIn(BaseModel):
    answers: dict[str, Any]
    comments: dict[str, str] = {}  # 문항 id → 보충 코멘트(선택)
    note: str = ""  # 제출 코멘트(선택) — 행 작성 프롬프트에 그대로 실린다


class FrameworkInterviewRelationsIn(BaseModel):
    """확정 입력 — canvas가 오면 접어서 relations를 만든다. 둘 다 없으면 422."""

    relations: dict[str, Any] | None = None
    canvas: dict[str, Any] | None = None


class FrameworkInterviewCanvasIn(BaseModel):
    canvas: dict[str, Any]


class FrameworkInterviewRelationsGenerateIn(BaseModel):
    """재제안 요청 — comment가 있으면 직전 제안 + 피드백을 프롬프트에 싣는다."""

    comment: Annotated[str, StringConstraints(max_length=2000)] = ""


class FrameworkInterviewFeedbackIn(BaseModel):
    """자연어 피드백 — scope=relations는 캔버스를, scope=task는 그려진 카드의 행을 고친다."""

    scope: Literal["relations", "task"]
    task_pk: int | None = None  # scope=task 필수
    message: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]


class FrameworkInterviewTaskOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    task_id: str
    seq: int
    name: str
    status: str
    issues: list[InterviewIssueOut] = []
    error: str | None = None
    placeholder: bool = False
    mode: str = "new"
    drawn_at: datetime | None = None


class FrameworkInterviewTaskDetailOut(FrameworkInterviewTaskOut):
    questionnaire: dict | None = None
    answers: dict | None = None
    row: dict | None = None


class FrameworkAttachmentOut(BaseModel):
    """첨부 요약 — 본문(text)은 폴링 페이로드에서 뺀다."""

    name: str
    chars: int


class FrameworkInterviewProgressOut(BaseModel):
    total: int
    drawn: int
    failed: int
    working: bool  # generating/drawing 중인 task가 있다


class FrameworkExistingOut(BaseModel):
    """세션 시작 스냅샷 요약 — 계획 카드 병합 참고용, 원본 row는 노출하지 않는다."""

    map_id: int
    code: str
    name: str
    activity_count: int
    # 캔버스에 하위 맵 링크가 있어 행으로 되돌릴 수 없는 맵 — 카드도, 재게시도 없다
    frozen: bool = False


class FrameworkInterviewOut(BaseModel):
    id: int
    category_id: int
    category_path_ids: list[int] = []  # root→self 조상 id 체인(자기 포함) — 관리 패널 타일의 서브트리 세션 배지용
    category_code: str
    category_name: str
    status: str
    paused: bool
    lang: str
    brief: str
    attachments: list[FrameworkAttachmentOut] = []
    plan: list | None
    relations: dict | None
    canvas: dict | None = None  # 편집용 연결 캔버스 {nodes, edges}
    feedback_log: list = []  # [{scope, task_pk, message, at}]
    label: str
    existing: list[FrameworkExistingOut] = []
    tasks: list[FrameworkInterviewTaskOut]
    progress: FrameworkInterviewProgressOut
    created_at: datetime
    updated_at: datetime


class RunParticipantOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    login_id: str
    muted: bool


class RunProgressOut(BaseModel):
    done: int
    total: int


class RunOut(BaseModel):
    """실행 목록 줄 — 상세(`RunDetailOut`)의 공통 머리. 진행률은 최상위 범위 기준이다."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    map_id: int
    map_name: str
    version_id: int
    version_number: int | None
    version_label: str
    version_is_current: bool
    name: str
    scope: Literal["solo", "shared"]
    starter: str
    status: Literal["open", "done", "stopped", "summarized"]
    end_reason: str | None
    keep: bool
    created_at: datetime
    last_activity_at: datetime
    ended_at: datetime | None
    summarize_after: datetime | None
    participants: list[RunParticipantOut]
    progress: RunProgressOut
    problem_count: int
    summary: dict | None


class RunNodeStateOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    scope_path: str
    node_id: str
    node_title: str
    status: str
    chosen_edge_id: str | None
    exit_key: str | None
    updated_by: str
    updated_at: datetime


class RunScopeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    scope_path: str
    version_id: int
    closed: bool


class RunCommentCountOut(BaseModel):
    scope_path: str
    node_id: str
    count: int


class RunDetailOut(RunOut):
    states: list[RunNodeStateOut]
    scopes: list[RunScopeOut]
    comment_counts: list[RunCommentCountOut]
    can_act: bool
    can_manage: bool
    can_keep: bool


class RunListOut(BaseModel):
    items: list[RunOut]
    total: int
    page: int
    page_size: int


class RunCreateIn(BaseModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
    version_id: int
    scope: Literal["solo", "shared"]
    # 공유일 때만 쓴다 — 시작한 사람은 자동으로 들어가고 중복은 서비스가 접는다.
    # 항목은 컬럼 길이(100)만큼, 목록은 100명까지만 받는다
    participants: list[Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]] = Field(
        default_factory=list, max_length=100
    )


class RunActionIn(BaseModel):
    """노드 동작 하나 — 서버가 전이표로 다시 판정한다 (design 2026-11-04 §4.2)."""

    scope_path: str = Field(default="", max_length=300)  # ""=최상위, 하위 맵은 하위프로세스 노드 id를 `/`로 잇는다
    node_id: str = Field(min_length=1, max_length=50)
    action: Literal["start", "complete", "problem", "resolve", "unstart", "undo"]
    edge_id: str | None = Field(default=None, max_length=50)  # 갈래 노드를 완료할 때 고른 연결선
    exit_key: str | None = Field(default=None, max_length=200)  # 끝이 여럿인 하위프로세스를 바로 완료할 때 나갈 출구
    cascade: bool = False  # 하위 맵에 기록이 있는 하위프로세스의 취소 — 안내를 거친 뒤 하위 기록까지 지운다
    downstream: bool = False  # 뒤 단계가 이미 진행된 완료 취소 — 확인을 거친 뒤 뒤 단계 기록(하위 맵 포함)까지 지운다


# 컬럼 길이(100)만큼 — 참여자 로그인 한 명
RunLogin = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]


class RunCommentIn(BaseModel):
    scope_path: str = Field(default="", max_length=300)  # ""=최상위, 하위 맵은 `RunActionIn`과 같은 경로 규칙
    node_id: str = Field(min_length=1, max_length=50)
    # 첨부 없음, 2,000자 (design §4.2 코멘트). 앞뒤 공백을 걷어 빈 코멘트(공백만)는 422로 막는다
    body: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]


class RunCommentEditIn(BaseModel):
    """쓴 사람의 코멘트 고치기 — 새로 남길 때와 같은 규칙(앞뒤 공백 걷기, 빈 것 422, 2,000자)."""

    body: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]


class RunCommentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    scope_path: str
    node_id: str
    author: str
    body: str
    created_at: datetime
    edited_at: datetime | None = None


class RunHistoryItemOut(BaseModel):
    """실행 이력 한 줄 — 상태 변경(event)과 코멘트(comment)를 한 시간축에 섞는다(인스펙터 실행 탭).

    event: action = start|complete|problem|resolve|unstart|undo|cleared|loop|stop|reopen|auto_stop, actor None = 정리 잡.
    comment: body·edited_at을 싣고 action은 None. 노드 없는 이벤트(중단·다시 열기)는 node_id None.
    """

    kind: Literal["event", "comment"]
    id: int
    actor: str | None
    action: str | None = None
    scope_path: str
    node_id: str | None
    node_title: str = ""
    body: str | None = None
    edited_at: datetime | None = None
    created_at: datetime


class RunPatchIn(BaseModel):
    """실행 한 건의 가벼운 설정 — 이름(시작한 사람)·보존(시작한 사람/맵 오너)·내 알림 끄기(참여자 본인). 보낸 것만 바꾼다."""

    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)] | None = None
    keep: bool | None = None
    muted: bool | None = None


class RunShareIn(BaseModel):
    """나만 → 공유 전환 — 초대할 참여자(시작한 사람은 자동으로 들어간다)."""

    participants: list[RunLogin] = Field(min_length=1, max_length=100)


class RunParticipantsIn(BaseModel):
    add: list[RunLogin] = Field(default_factory=list, max_length=100)
    remove: list[RunLogin] = Field(default_factory=list, max_length=100)
