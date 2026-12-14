"""앱 런타임 설정 API — sysadmin이 재배포 없이 켜고 끄는 플래그·AI 챗 팁 GET/PUT, 카탈로그 비표준 값 일괄 변경."""

import json
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import distinct, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.app_settings import (
    AI_ACCESS_DISABLED_KEY,
    AI_CHAT_MAX_MESSAGES_KEY,
    AI_CHAT_MAX_SESSIONS_KEY,
    AI_CHAT_RETENTION_DAYS_KEY,
    AI_CHAT_TIPS_KEY,
    ASSIGNEE_ROLES_KEY,
    EXPOSED_POSITIONS_KEY,
    RUN_IDLE_STOP_DAYS_KEY,
    RUN_IDLE_WARN_DAYS_KEY,
    RUN_KEEP_SHARED_CAP_KEY,
    RUN_KEEP_SOLO_CAP_KEY,
    RUN_OPEN_SHARED_CAP_KEY,
    RUN_OPEN_SOLO_CAP_KEY,
    RUN_SUMMARY_DAYS_KEY,
    SYSTEMS_KEY,
    get_ai_chat_max_messages,
    get_ai_chat_max_sessions,
    get_ai_chat_retention_days,
    get_ai_chat_tips,
    get_ai_access_disabled,
    get_assignee_roles,
    get_exposed_positions,
    get_run_limits,
    get_systems,
    set_app_setting,
    set_managed_entries,
    strip_lone_surrogates,
)
from app.auth import get_current_user, require_sysadmin
from app.catalog_values import CatalogValueError, list_nonstandard_values, replace_catalog_value
from app.db import get_session
from app.models import AppSetting, Employee
from app.schemas import (
    AppSettingsOut,
    AppSettingsUpdate,
    CatalogEntryIn,
    CatalogValueOut,
    CatalogValueReplaceIn,
    CatalogValueReplaceOut,
)

router = APIRouter(
    prefix="/api",
    tags=["app-settings"],
    dependencies=[Depends(get_current_user), Depends(require_sysadmin)],
)


async def _to_out(session: AsyncSession) -> AppSettingsOut:
    managed = [
        AI_CHAT_TIPS_KEY,
        AI_CHAT_MAX_SESSIONS_KEY,
        AI_CHAT_MAX_MESSAGES_KEY,
        AI_CHAT_RETENTION_DAYS_KEY,
        RUN_IDLE_WARN_DAYS_KEY,
        RUN_IDLE_STOP_DAYS_KEY,
        RUN_SUMMARY_DAYS_KEY,
        RUN_OPEN_SOLO_CAP_KEY,
        RUN_OPEN_SHARED_CAP_KEY,
        RUN_KEEP_SHARED_CAP_KEY,
        RUN_KEEP_SOLO_CAP_KEY,
        AI_ACCESS_DISABLED_KEY,
        EXPOSED_POSITIONS_KEY,
        ASSIGNEE_ROLES_KEY,
        SYSTEMS_KEY,
    ]
    rows = (
        await session.scalars(select(AppSetting).where(AppSetting.key.in_(managed)))
    ).all()
    latest = max(rows, key=lambda r: r.updated_at, default=None)
    available_positions = (
        await session.scalars(
            select(distinct(Employee.position))
            .where(Employee.position.is_not(None))
            .order_by(Employee.position)
        )
    ).all()
    run_limits = await get_run_limits(session)
    return AppSettingsOut(
        ai_chat_tips=await get_ai_chat_tips(session),
        ai_chat_max_sessions_per_map=await get_ai_chat_max_sessions(session),
        ai_chat_max_messages_per_session=await get_ai_chat_max_messages(session),
        ai_chat_retention_days=await get_ai_chat_retention_days(session),
        run_idle_warn_days=run_limits.idle_warn_days,
        run_idle_stop_days=run_limits.idle_stop_days,
        run_summary_days=run_limits.summary_days,
        run_open_solo_cap=run_limits.open_solo_cap,
        run_open_shared_cap=run_limits.open_shared_cap,
        run_keep_shared_cap=run_limits.keep_shared_cap,
        run_keep_solo_cap=run_limits.keep_solo_cap,
        ai_access_disabled=await get_ai_access_disabled(session),
        exposed_positions=await get_exposed_positions(session),
        available_positions=list(available_positions),
        assignee_roles=await get_assignee_roles(session),
        systems=await get_systems(session),
        updated_by=latest.updated_by if latest else None,
        updated_at=latest.updated_at if latest else None,
    )


@router.get("/admin/app-settings", response_model=AppSettingsOut)
async def get_app_settings(session: AsyncSession = Depends(get_session)) -> AppSettingsOut:
    return await _to_out(session)


@router.put("/admin/app-settings", response_model=AppSettingsOut)
async def put_app_settings(
    payload: AppSettingsUpdate,
    user: str = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
) -> AppSettingsOut:
    """부분 upsert — 보존 상한·기능 팁(빈 목록이면 기본 복원)."""
    if payload.ai_chat_tips is not None:
        # 공백 팁 제거 + 200자 컷 — 빈 목록이 되면 get_ai_chat_tips가 기본 팁으로 폴백
        tips = [strip_lone_surrogates(tip).strip()[:200] for tip in payload.ai_chat_tips if tip.strip()]
        tips = [tip for tip in tips if tip]
        await set_app_setting(session, AI_CHAT_TIPS_KEY, json.dumps(tips), user)
    if payload.exposed_positions is not None:
        # 공백 제거만 — 빈 목록이 되어도 그대로 저장(get_exposed_positions가 기본값 폴백하지 않음)
        positions = [strip_lone_surrogates(p).strip() for p in payload.exposed_positions if p.strip()]
        positions = [p for p in positions if p]
        await set_app_setting(session, EXPOSED_POSITIONS_KEY, json.dumps(positions), user)
    if payload.assignee_roles is not None:
        await set_managed_entries(
            session, ASSIGNEE_ROLES_KEY, [_entry_payload(e) for e in payload.assignee_roles], user
        )
    if payload.systems is not None:
        # Other는 값 잠금·별칭 허용 — 저장은 그대로 두고 읽기(get_systems)가 맨 앞으로 옮긴다
        await set_managed_entries(session, SYSTEMS_KEY, [_entry_payload(e) for e in payload.systems], user)
    for key, value in (
        (AI_CHAT_MAX_SESSIONS_KEY, payload.ai_chat_max_sessions_per_map),
        (AI_CHAT_MAX_MESSAGES_KEY, payload.ai_chat_max_messages_per_session),
        (AI_CHAT_RETENTION_DAYS_KEY, payload.ai_chat_retention_days),
        (RUN_IDLE_WARN_DAYS_KEY, payload.run_idle_warn_days),
        (RUN_IDLE_STOP_DAYS_KEY, payload.run_idle_stop_days),
        (RUN_SUMMARY_DAYS_KEY, payload.run_summary_days),
        (RUN_OPEN_SOLO_CAP_KEY, payload.run_open_solo_cap),
        (RUN_OPEN_SHARED_CAP_KEY, payload.run_open_shared_cap),
        (RUN_KEEP_SHARED_CAP_KEY, payload.run_keep_shared_cap),
        (RUN_KEEP_SOLO_CAP_KEY, payload.run_keep_solo_cap),
    ):
        if value is not None:
            await set_app_setting(session, key, str(value), user)
    if payload.ai_access_disabled is not None:
        await set_app_setting(
            session, AI_ACCESS_DISABLED_KEY,
            "true" if payload.ai_access_disabled else "false", user,
        )
    await session.commit()
    return await _to_out(session)


def _entry_payload(entry: "CatalogEntryIn | str") -> object:
    """PUT 페이로드 항목 → 정규화 입력(str 그대로 / 모델은 dict)."""
    return entry if isinstance(entry, str) else entry.model_dump()


CatalogKindParam = Literal["systems", "roles"]


@router.get("/admin/catalog-values/{kind}", response_model=list[CatalogValueOut])
async def get_catalog_values(
    kind: CatalogKindParam, session: AsyncSession = Depends(get_session)
) -> list[CatalogValueOut]:
    """목록과 표기가 다른 저장값 — 노드(모든 버전)·SP 지정 값. 사용 건수 내림차순 (design 2026-12-14 §E)."""
    rows = await list_nonstandard_values(session, kind)
    return [CatalogValueOut.model_validate(row, from_attributes=True) for row in rows]


@router.post("/admin/catalog-values/{kind}/replace", response_model=CatalogValueReplaceOut)
async def post_catalog_value_replace(
    kind: CatalogKindParam,
    payload: CatalogValueReplaceIn,
    user: str = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
) -> CatalogValueReplaceOut:
    """value를 목록 값 to로 모든 버전에서 바꾼다 — 승인·새 Draft 없이 한 트랜잭션."""
    try:
        result = await replace_catalog_value(
            session, kind, value=payload.value, to=payload.to, add_alias=payload.add_alias, actor=user
        )
    except CatalogValueError as err:
        raise HTTPException(status_code=422, detail=str(err)) from err
    await session.commit()
    return CatalogValueReplaceOut(nodes=result.nodes, maps=result.maps, versions=result.versions)
