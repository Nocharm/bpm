"""맵 정리 — 시험 삼아 만든 맵을 골라 예고하고, 유예가 끝날 때까지 손대지 않으면 휴지통으로 옮긴다.

설계: docs/design/2026-12-28-map-cleanup-design.md. 후보 기준·제외 조건·수정 판정이 모두 여기 한 곳이다.
예고(`MapCleanupNotice`)의 실제 상태는 읽을 때마다 `get_live_state`로 다시 계산하고, 새벽 작업이 확정해 적는다.
"""

import re
from collections import defaultdict
from collections.abc import Callable, Iterable
from dataclasses import dataclass, field
from datetime import datetime, timedelta

from sqlalchemy import Select, func, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import InstrumentedAttribute

from app import workflow
from app.catalog_values import VALUE_STANDARDIZED_EVENT
from app.clock import convert_to_kst
from app.clock import now as get_now
from app.models import (
    AiChatSession,
    ApprovalRequest,
    Comment,
    Edge,
    Employee,
    InterviewSession,
    MapCleanupNotice,
    MapPermission,
    MapVersion,
    Node,
    ProcessMap,
    Run,
    VersionEvent,
)

DEFAULT_GRACE_DAYS = 14  # 예고부터 휴지통까지. 보낼 때마다 바꿀 수 있다(사용자 결정 2026-12-28)
DEFAULT_QUIET_DAYS = 14  # 이 기간 안에 수정한 맵은 후보가 아니다 — 막 만든 빈 맵을 보호한다
STALE_DRAFT_DAYS = 90  # 게시 없이 이만큼 손대지 않은 맵은 노드가 많아도 후보로 보인다
FEW_NODES_MAX = 2  # 새 맵의 Start·End 두 개, 또는 그마저 지운 맵
FEW_STEPS_MAX = 1  # Start·End를 뺀 단계 수

# 영문은 앞뒤가 글자가 아닐 때만 — "Latest"·"contest"가 걸리지 않게
_TEST_NAME = re.compile(r"테스트|연습|더미|ㅁㄴㅇㄹ|(?<![a-z])(?:test|asdf|qwer|dummy)(?![a-z])", re.IGNORECASE)
_PRESELECT_REASONS = frozenset({"few_nodes", "few_steps"})
_APPROVAL_STATUSES = (workflow.PENDING, workflow.APPROVED)
_PUBLISHED_STATUSES = (workflow.PUBLISHED, workflow.EXPIRED, workflow.CONFIRMED)

OPEN, KEPT, EDITED, TRASHED, CANCELLED = "open", "kept", "edited", "trashed", "cancelled"
SCHEDULED = "scheduled"  # open 예고가 아직 유효함 — 저장하지 않는 계산 상태


@dataclass
class MapFacts:
    """맵 하나의 정리 판정 재료 — 모든 버전을 합쳐 본다."""

    map: ProcessMap
    last_activity: datetime
    version_count: int = 0
    node_count: int = 0  # 노드가 가장 많은 버전 기준
    step_count: int = 0  # 위와 같되 Start·End 제외
    edge_count: int = 0
    latest_label: str | None = None  # 가장 나중에 만든 버전
    latest_status: str | None = None
    is_protected: bool = False


@dataclass(frozen=True)
class Recipient:
    login_id: str
    name: str


@dataclass(frozen=True)
class CleanupRunResult:
    trashed: int
    closed: int

    def format_detail(self) -> str:
        """설정 Batch jobs 탭에 보이는 한 줄."""
        return f"trashed {self.trashed} · released {self.closed}"


@dataclass
class SendResult:
    created: list[int] = field(default_factory=list)
    skipped: list[tuple[int, str]] = field(default_factory=list)  # (map_id, scheduled|not_eligible)
    notified: int = 0


def compute_due_at(now: datetime, grace_days: int) -> datetime:
    """유예 일수를 온전히 채운 다음 날 0시(KST) — 새벽 작업이 그날 옮긴다."""
    today = convert_to_kst(now).replace(hour=0, minute=0, second=0, microsecond=0)
    return today + timedelta(days=grace_days + 1)


def find_reasons(facts: MapFacts, now: datetime) -> list[str]:
    """걸린 기준 — 노드가 2개 이하면 단계·연결선 부족은 당연하므로 겹쳐 적지 않는다."""
    reasons: list[str] = []
    if facts.node_count <= FEW_NODES_MAX:
        reasons.append("few_nodes")
    else:
        if facts.step_count <= FEW_STEPS_MAX:
            reasons.append("few_steps")
        if facts.edge_count == 0:
            reasons.append("no_edges")
    if _TEST_NAME.search(facts.map.name):
        reasons.append("test_name")
    if facts.last_activity <= convert_to_kst(now) - timedelta(days=STALE_DRAFT_DAYS):
        reasons.append("stale_draft")
    return reasons


def should_preselect(reasons: list[str]) -> bool:
    return bool(_PRESELECT_REASONS.intersection(reasons))


def is_quiet(facts: MapFacts, now: datetime, quiet_days: int) -> bool:
    return facts.last_activity <= convert_to_kst(now) - timedelta(days=quiet_days)


def get_live_state(notice: MapCleanupNotice, facts: MapFacts | None) -> str:
    """예고의 지금 상태 — 닫힌 예고는 적힌 그대로(옮긴 맵이 복구됐으면 restored), 열린 예고는 다시 계산한다."""
    if notice.status == TRASHED and facts is not None and facts.map.deleted_at is None:
        return "restored"
    if notice.status != OPEN:
        return notice.status
    if facts is None or facts.map.deleted_at is not None:
        return "deleted"
    if facts.last_activity > convert_to_kst(notice.created_at):
        return EDITED
    return "excluded" if facts.is_protected else SCHEDULED


def _limit_to(query: Select, column: InstrumentedAttribute, map_ids: list[int] | None) -> Select:
    return query if map_ids is None else query.where(column.in_(map_ids))


async def load_facts(session: AsyncSession, map_ids: Iterable[int] | None = None) -> dict[int, MapFacts]:
    """맵별 판정 재료. map_ids가 없으면 살아 있는 맵 전부, 있으면 휴지통 맵도 포함해 그 맵들만."""
    ids = None if map_ids is None else list(map_ids)
    if ids == []:
        return {}
    query = _limit_to(select(ProcessMap), ProcessMap.id, ids)
    if ids is None:
        query = query.where(ProcessMap.deleted_at.is_(None))
    facts = {
        m.id: MapFacts(
            map=m,
            last_activity=convert_to_kst(m.updated_at),
            is_protected=(
                m.mode != "normal" or m.category_id is not None or m.consultant_code is not None
                or m.sp_designated_at is not None
            ),
        )
        for m in (await session.scalars(query)).all()
    }

    def note_activity(map_id: int, stamp: datetime | None) -> None:
        found = facts.get(map_id)
        if found is not None and stamp is not None:
            found.last_activity = max(found.last_activity, convert_to_kst(stamp))

    versions = await session.execute(_limit_to(
        select(
            MapVersion.map_id, MapVersion.label, MapVersion.status, MapVersion.version_number,
            func.coalesce(MapVersion.content_edited_at, MapVersion.updated_at),
        ).order_by(MapVersion.id),
        MapVersion.map_id, ids,
    ))
    for map_id, label, status, number, edited_at in versions.all():
        found = facts.get(map_id)
        if found is None:
            continue
        found.version_count += 1
        found.latest_label, found.latest_status = label, status
        note_activity(map_id, edited_at)
        if number is not None or status in _PUBLISHED_STATUSES or status in _APPROVAL_STATUSES:
            found.is_protected = True

    nodes = await session.execute(_limit_to(
        select(
            MapVersion.map_id, func.count(Node.id),
            func.count(Node.id).filter(Node.node_type.not_in(("start", "end"))),
        ).join(Node, Node.version_id == MapVersion.id).group_by(MapVersion.map_id, MapVersion.id),
        MapVersion.map_id, ids,
    ))
    for map_id, total, steps in nodes.all():
        if map_id in facts:
            facts[map_id].node_count = max(facts[map_id].node_count, total)
            facts[map_id].step_count = max(facts[map_id].step_count, steps)
    edges = await session.execute(_limit_to(
        select(MapVersion.map_id, func.count(Edge.id))
        .join(Edge, Edge.version_id == MapVersion.id).group_by(MapVersion.map_id),
        MapVersion.map_id, ids,
    ))
    for map_id, total in edges.all():
        if map_id in facts:
            facts[map_id].edge_count = total

    # 쓰이고 있는 맵 — 다른 맵이 하위프로세스로 참조하거나(휴지통 맵도 복구될 수 있어 센다), Run 기록·대기 중 요청이 있다
    in_use = (
        _limit_to(
            select(Node.linked_map_id).join(MapVersion, MapVersion.id == Node.version_id)
            .where(Node.linked_map_id.is_not(None), Node.linked_map_id != MapVersion.map_id).distinct(),
            Node.linked_map_id, ids,
        ),
        _limit_to(select(Run.map_id).distinct(), Run.map_id, ids),
        _limit_to(
            select(ApprovalRequest.map_id).where(ApprovalRequest.status == "pending").distinct(),
            ApprovalRequest.map_id, ids,
        ),
    )
    for in_use_query in in_use:
        for map_id in (await session.scalars(in_use_query)).all():
            if map_id in facts:
                facts[map_id].is_protected = True

    activity = (
        # 값 표준화는 관리자가 여러 맵을 한꺼번에 바꾼 기록이라 그 맵을 쓰고 있다는 뜻이 아니다
        _limit_to(
            select(MapVersion.map_id, func.max(VersionEvent.created_at))
            .join(VersionEvent, VersionEvent.version_id == MapVersion.id)
            .where(VersionEvent.event_type != VALUE_STANDARDIZED_EVENT).group_by(MapVersion.map_id),
            MapVersion.map_id, ids,
        ),
        _limit_to(
            select(MapVersion.map_id, func.max(Comment.created_at))
            .join(Comment, Comment.version_id == MapVersion.id).group_by(MapVersion.map_id),
            MapVersion.map_id, ids,
        ),
        _limit_to(
            select(InterviewSession.map_id, func.max(InterviewSession.updated_at)).group_by(InterviewSession.map_id),
            InterviewSession.map_id, ids,
        ),
        _limit_to(
            select(AiChatSession.map_id, func.max(AiChatSession.updated_at)).group_by(AiChatSession.map_id),
            AiChatSession.map_id, ids,
        ),
    )
    for activity_query in activity:
        for map_id, stamp in (await session.execute(activity_query)).all():
            note_activity(map_id, stamp)
    return facts


async def load_recipients(session: AsyncSession, maps: Iterable[ProcessMap]) -> dict[int, list[Recipient]]:
    """맵별 알림 대상 — 오너와 직접 부여된 오너·에디터 중 재직자. 부서·그룹으로 얻은 편집권은 넣지 않는다(부서 전체에 알림이 간다)."""
    logins: dict[int, list[str]] = {}
    for m in maps:
        owner = m.owner_id or m.created_by
        logins[m.id] = [owner] if owner else []
    if not logins:
        return {}
    grants = await session.execute(
        select(MapPermission.map_id, MapPermission.principal_id).where(
            MapPermission.map_id.in_(logins),
            MapPermission.principal_type == "user",
            MapPermission.role.in_(("owner", "editor")),
        ).order_by(MapPermission.id)
    )
    for map_id, login_id in grants.all():
        logins[map_id].append(login_id)
    wanted = {login_id for group in logins.values() for login_id in group}
    active = {
        row.login_id: Recipient(row.login_id, row.name or row.login_id)
        for row in (await session.execute(
            select(Employee.login_id, Employee.name).where(
                Employee.login_id.in_(wanted), Employee.active.is_(True)
            )
        )).all()
    }
    return {
        map_id: [active[login_id] for login_id in dict.fromkeys(group) if login_id in active]
        for map_id, group in logins.items()
    }


async def load_linked_map_names(session: AsyncSession, map_ids: Iterable[int]) -> dict[int, list[str]]:
    """맵이 서브프로세스로 불러 쓰는 다른 맵 이름(모든 버전 합산, 이름순). 반대 방향(남이 쓰는 맵)은 후보에서 이미 빠진다."""
    rows = await session.execute(
        select(MapVersion.map_id, ProcessMap.id, ProcessMap.name)
        .join(Node, Node.version_id == MapVersion.id)
        .join(ProcessMap, ProcessMap.id == Node.linked_map_id)
        .where(MapVersion.map_id.in_(list(map_ids)), ProcessMap.id != MapVersion.map_id)
        .distinct().order_by(ProcessMap.name, ProcessMap.id)
    )
    names: dict[int, list[str]] = defaultdict(list)
    for map_id, _linked_id, name in rows.all():
        names[map_id].append(name)
    return names


async def load_open_notices(
    session: AsyncSession, map_ids: Iterable[int] | None = None, *, lock: bool = False
) -> list[MapCleanupNotice]:
    """열린 예고. lock이면 다른 요청이 잡은 행은 건너뛴다(postgres만, sqlite는 잠금 문구 없음)."""
    query = select(MapCleanupNotice).where(MapCleanupNotice.status == OPEN).order_by(
        MapCleanupNotice.due_at, MapCleanupNotice.id
    )
    if map_ids is not None:
        query = query.where(MapCleanupNotice.map_id.in_(list(map_ids)))
    if lock:
        query = query.with_for_update(skip_locked=True)
    return list((await session.scalars(query)).all())


async def load_due_dates(session: AsyncSession, map_ids: Iterable[int] | None = None) -> dict[int, datetime]:
    """아직 유효한 예고의 예정일 {map_id: due_at} — 맵 목록·상세의 `cleanup_due_at` 소스."""
    notices = await load_open_notices(session, map_ids)
    if not notices:
        return {}
    facts = await load_facts(session, [n.map_id for n in notices])
    return {n.map_id: n.due_at for n in notices if get_live_state(n, facts.get(n.map_id)) == SCHEDULED}


async def load_kept(session: AsyncSession) -> dict[int, datetime]:
    """전에 "계속 사용"으로 답한 맵 {map_id: 마지막 답한 시각}."""
    rows = await session.execute(
        select(MapCleanupNotice.map_id, func.max(MapCleanupNotice.closed_at))
        .where(MapCleanupNotice.status == KEPT).group_by(MapCleanupNotice.map_id)
    )
    return {map_id: stamp for map_id, stamp in rows.all()}


async def load_restored_ids(session: AsyncSession) -> set[int]:
    """정리로 옮긴 적이 있는 맵 — 지금 목록에 있으면 누군가 휴지통에서 되살린 것이다."""
    return set((await session.scalars(
        select(MapCleanupNotice.map_id).where(MapCleanupNotice.status == TRASHED).distinct()
    )).all())


def close_notice(notice: MapCleanupNotice, status: str, now: datetime, actor: str | None = None) -> None:
    notice.status, notice.closed_at, notice.closed_by = status, now, actor


async def close_notice_as_edited(session: AsyncSession, map_id: int, actor: str) -> None:
    """맵을 손댔다는 답으로 열린 예고를 바로 닫는다. commit은 호출자.

    남는 시각이 없는 조치(공유·승인자·버전 이름)와, 판정 근거를 지우는 조치(버전·코멘트·AI 대화 삭제)에서 부른다.
    뒤쪽은 지우고 나면 앞서 수정한 흔적까지 사라져, 읽을 때 다시 계산하는 판정이 "손대지 않음"으로 되돌아간다.
    맵 행을 잠그기 전에 불러야 한다. 새벽 작업은 예고 → 맵 순서로 잠근다.
    """
    await session.execute(
        update(MapCleanupNotice)
        .where(MapCleanupNotice.map_id == map_id, MapCleanupNotice.status == OPEN)
        .values(status=EDITED, closed_at=get_now(), closed_by=actor)
    )


async def _notify_grouped(
    session: AsyncSession,
    notices: list[MapCleanupNotice],
    maps: dict[int, ProcessMap],
    *,
    type: str,
    build_message: Callable[[int], str],
    payload: dict,
) -> int:
    """받는 사람마다 한 건 — 자기 맵 목록을 payload.maps에 싣는다(사용자 결정 2026-12-28). 받은 사람 수를 돌려준다."""
    recipients = await load_recipients(session, maps.values())
    inbox: dict[str, list[dict]] = defaultdict(list)
    for notice in notices:
        entry = {"id": notice.map_id, "name": maps[notice.map_id].name, "notice_id": notice.id}
        for recipient in recipients.get(notice.map_id, []):
            inbox[recipient.login_id].append(entry)
    for login_id, entries in inbox.items():
        await workflow.create_notifications(
            session, [login_id], type=type, message=build_message(len(entries)),
            payload={**payload, "count": len(entries), "maps": entries},
        )
    return len(inbox)


async def send_notices(
    session: AsyncSession, map_ids: list[int], *, grace_days: int, quiet_days: int, actor: str, now: datetime
) -> SendResult:
    """고른 맵에 예고를 만들고 사람마다 알림 한 건을 보낸다. 화면을 연 뒤 조건이 바뀐 맵은 건너뛴다. commit은 호출자."""
    result = SendResult()
    wanted = list(dict.fromkeys(map_ids))
    facts = await load_facts(session, wanted)
    open_by_map = {n.map_id: n for n in await load_open_notices(session, wanted)}
    due_at = compute_due_at(now, grace_days)
    created: list[MapCleanupNotice] = []
    for map_id in wanted:
        found = facts.get(map_id)
        stale = open_by_map.get(map_id)
        if stale is not None:
            state = get_live_state(stale, found)
            if state == SCHEDULED:
                result.skipped.append((map_id, SCHEDULED))
                continue
            close_notice(stale, state, now)
        reasons = find_reasons(found, now) if found is not None else []
        if (
            found is None or found.map.deleted_at is not None or found.is_protected
            or not reasons or not is_quiet(found, now, quiet_days)
        ):
            result.skipped.append((map_id, "not_eligible"))
            continue
        created.append(MapCleanupNotice(
            map_id=map_id, reasons=reasons, due_at=due_at, created_by=actor, created_at=now,
        ))
    await session.flush()  # 옛 예고를 먼저 닫아야 열린 예고 유니크 인덱스에 걸리지 않는다
    session.add_all(created)
    await session.flush()
    result.created = [n.map_id for n in created]
    if created:
        actor_name = await workflow.get_display_name(session, actor)
        due_date = f"{due_at:%Y-%m-%d}"
        result.notified = await _notify_grouped(
            session, created, {map_id: facts[map_id].map for map_id in result.created},
            type="map_cleanup_scheduled",
            build_message=lambda n: f"{n} map(s) look unused and will move to the trash on {due_date} unless you keep them",
            payload={"actor": actor, "actor_name": actor_name, "due_date": due_date},
        )
    return result


async def run_map_cleanup(session: AsyncSession, now: datetime) -> CleanupRunResult:
    """하루 한 번 — 후속 조치가 있던 예고를 닫고, 예정일이 된 나머지 맵을 휴지통으로 옮긴다."""
    from app.routers.maps import _delete_map_kb_chunks  # 지역 import — 라우터 순환 회피(framework_slots와 같다)

    notices = await load_open_notices(session, lock=True)
    facts = await load_facts(session, [n.map_id for n in notices])
    due: list[MapCleanupNotice] = []
    closed = 0
    for notice in notices:
        state = get_live_state(notice, facts.get(notice.map_id))
        if state != SCHEDULED:
            close_notice(notice, state, now)
            closed += 1
        elif convert_to_kst(notice.due_at) <= convert_to_kst(now):
            due.append(notice)
    for notice in due:
        facts[notice.map_id].map.deleted_at = now
        close_notice(notice, TRASHED, now)
    if due:
        await _delete_map_kb_chunks(session, [n.map_id for n in due])
        await _notify_grouped(
            session, due, {n.map_id: facts[n.map_id].map for n in due},
            type="map_cleanup_trashed",
            build_message=lambda n: f"{n} unused map(s) moved to the trash - owners can restore them for 7 days",
            payload={},
        )
    await session.commit()
    return CleanupRunResult(trashed=len(due), closed=closed)
