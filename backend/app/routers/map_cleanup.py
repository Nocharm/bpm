"""맵 정리 API — sysadmin의 후보 조회·예고·취소와, 알림을 받은 사람의 상태 확인·계속 사용 (design 2026-12-28)."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app import map_cleanup
from app.auth import get_current_user, require_sysadmin
from app.clock import now as now_kst
from app.db import get_session
from app.models import Employee, MapCleanupNotice
from app.permissions.access import get_effective_role
from app.permissions.logic import role_rank
from app.schemas import (
    CleanupChangedOut,
    CleanupMapIdsIn,
    CleanupMapOut,
    CleanupNoticeStateOut,
    CleanupPersonOut,
    CleanupSendIn,
    CleanupSendOut,
    CleanupSkippedOut,
    MapCleanupOut,
)

admin_router = APIRouter(prefix="/api/admin/map-cleanup", tags=["map-cleanup"])
router = APIRouter(prefix="/api/map-cleanup", tags=["map-cleanup"])


async def _can_edit(session: AsyncSession, user: str, map_id: int) -> bool:
    return role_rank(await get_effective_role(session, user, map_id)) >= role_rank("editor")


@admin_router.get("", response_model=MapCleanupOut)
async def get_map_cleanup(
    quiet_days: Annotated[int, Query(ge=1, le=365)] = map_cleanup.DEFAULT_QUIET_DAYS,
    _admin: str = Depends(require_sysadmin),
    session: AsyncSession = Depends(get_session),
) -> MapCleanupOut:
    """정리 후보와 이미 예고한 맵."""
    now = now_kst()
    facts = await map_cleanup.load_facts(session)
    notices = {
        n.map_id: n for n in await map_cleanup.load_open_notices(session)
        if map_cleanup.get_live_state(n, facts.get(n.map_id)) == map_cleanup.SCHEDULED
    }
    kept = await map_cleanup.load_kept(session)
    answered = kept.keys() | await map_cleanup.load_restored_ids(session)  # 남기겠다고 답한 맵은 미리 고르지 않는다
    picked: list[tuple[map_cleanup.MapFacts, list[str]]] = []
    for found in facts.values():
        if found.map.id in notices:
            picked.append((found, notices[found.map.id].reasons))
        elif not found.is_protected and map_cleanup.is_quiet(found, now, quiet_days):
            reasons = map_cleanup.find_reasons(found, now)
            if reasons:
                picked.append((found, reasons))
    recipients = await map_cleanup.load_recipients(session, [found.map for found, _ in picked])
    linked_names = await map_cleanup.load_linked_map_names(session, [found.map.id for found, _ in picked])
    owners = {found.map.owner_id or found.map.created_by for found, _ in picked}
    owner_names = dict(
        (await session.execute(
            select(Employee.login_id, Employee.name).where(Employee.login_id.in_(owners - {None}))
        )).tuples().all()
    )
    candidates: list[CleanupMapOut] = []
    scheduled: list[CleanupMapOut] = []
    for found, reasons in picked:
        m = found.map
        notice = notices.get(m.id)
        people = recipients.get(m.id, [])
        owner = m.owner_id or m.created_by
        row = CleanupMapOut(
            map_id=m.id, name=m.name, owner_id=owner, owner_name=owner_names.get(owner) if owner else None,
            owning_department=m.owning_department, created_at=m.created_at,
            last_activity_at=found.last_activity, version_count=found.version_count,
            latest_version_label=found.latest_label, latest_version_status=found.latest_status,
            linked_map_names=linked_names.get(m.id, []),
            node_count=found.node_count, step_count=found.step_count, edge_count=found.edge_count,
            reasons=reasons, recipients=[CleanupPersonOut(login_id=p.login_id, name=p.name) for p in people],
            kept_at=kept.get(m.id),
            preselected=(
                notice is None and bool(people) and m.id not in answered and map_cleanup.should_preselect(reasons)
            ),
            due_at=notice.due_at if notice else None, noticed_at=notice.created_at if notice else None,
        )
        (scheduled if notice else candidates).append(row)
    candidates.sort(key=lambda row: row.last_activity_at)
    scheduled.sort(key=lambda row: (row.due_at, row.name))
    return MapCleanupOut(candidates=candidates, scheduled=scheduled)


@admin_router.post("/notices", response_model=CleanupSendOut)
async def send_cleanup_notices(
    payload: CleanupSendIn,
    admin: str = Depends(require_sysadmin),
    session: AsyncSession = Depends(get_session),
) -> CleanupSendOut:
    """고른 맵에 정리 예고 — 받는 사람마다 알림 한 건."""
    try:
        result = await map_cleanup.send_notices(
            session, payload.map_ids, grace_days=payload.grace_days, quiet_days=payload.quiet_days,
            actor=admin, now=now_kst(),
        )
        await session.commit()
    except IntegrityError as exc:
        await session.rollback()
        raise HTTPException(
            status_code=409, detail="another admin just scheduled some of these maps - reload and try again"
        ) from exc
    return CleanupSendOut(
        created=result.created, notified=result.notified,
        skipped=[CleanupSkippedOut(map_id=map_id, reason=reason) for map_id, reason in result.skipped],
    )


@admin_router.post("/cancel", response_model=CleanupChangedOut)
async def cancel_cleanup_notices(
    payload: CleanupMapIdsIn,
    admin: str = Depends(require_sysadmin),
    session: AsyncSession = Depends(get_session),
) -> CleanupChangedOut:
    """예고 취소 — 맵은 그대로 남고 다음에 다시 후보로 보인다."""
    notices = await map_cleanup.load_open_notices(session, payload.map_ids, lock=True)
    for notice in notices:
        map_cleanup.close_notice(notice, map_cleanup.CANCELLED, now_kst(), admin)
    await session.commit()
    return CleanupChangedOut(map_ids=[n.map_id for n in notices])


@router.get("/notices", response_model=list[CleanupNoticeStateOut])
async def list_cleanup_notice_states(
    ids: Annotated[list[int], Query(min_length=1, max_length=500)],
    user: str = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
) -> list[CleanupNoticeStateOut]:
    """알림 속 맵들의 현재 상태 — 편집 권한이 없거나 영구삭제된 맵은 빠진다."""
    notices = (await session.scalars(select(MapCleanupNotice).where(MapCleanupNotice.id.in_(ids)))).all()
    facts = await map_cleanup.load_facts(session, {n.map_id for n in notices})
    return [
        CleanupNoticeStateOut(
            notice_id=n.id, map_id=n.map_id, name=facts[n.map_id].map.name, due_at=n.due_at,
            state=map_cleanup.get_live_state(n, facts[n.map_id]),
        )
        for n in notices
        if n.map_id in facts and await _can_edit(session, user, n.map_id)
    ]


@router.post("/keep", response_model=CleanupChangedOut)
async def keep_maps(
    payload: CleanupMapIdsIn,
    user: str = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
) -> CleanupChangedOut:
    """계속 사용 — 고른 맵을 정리 대상에서 뺀다. 편집 권한이 없거나 예고가 이미 닫힌 맵은 건너뛴다."""
    kept: list[int] = []
    # 잠그지 않으면 새벽 작업이 방금 휴지통으로 옮긴 맵에 "계속 사용"만 덮어 적힌다
    for notice in await map_cleanup.load_open_notices(session, payload.map_ids, lock=True):
        if await _can_edit(session, user, notice.map_id):
            map_cleanup.close_notice(notice, map_cleanup.KEPT, now_kst(), user)
            kept.append(notice.map_id)
    await session.commit()
    return CleanupChangedOut(map_ids=kept)
