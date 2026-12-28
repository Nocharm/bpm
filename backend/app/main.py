"""FastAPI app entrypoint — routes are mounted under /api (nginx pass-through)."""

import asyncio
import logging
from collections.abc import AsyncGenerator, Awaitable, Callable
from contextlib import asynccontextmanager
from datetime import datetime

from fastapi import Depends, FastAPI
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app import doc_files
from app.app_settings import get_exposed_positions, is_ai_access_enabled
from app.auth import get_current_user
from app.batch_runs import JOB_MAP_CLEANUP, JOB_RUN_RETENTION, record_batch_run
from app.clock import KST
from app.clock import now as now_kst
from app.db import SessionLocal, get_session, init_models
from app.map_cleanup import CleanupRunResult, run_map_cleanup
from app.models import Employee, HrSyncRun, LoginRecord
from app.orgchart import load_dept_index, resolve_org_path
from app.permissions import logic
from app.permissions.access import can_view_dashboard_db, get_admin_scope
from app.permissions.logic import is_sysadmin
from app.routers import (
    admin,
    ai,
    ai_prompts,
    ai_sessions,
    app_settings,
    auth as auth_router,
    catalogs,
    categories,
    embed,
    approvers,
    checkout,
    comments,
    dashboard,
    directory,
    employees,
    feedback,
    framework_interviews,
    graph,
    groups,
    inbox,
    interviews,
    kb,
    library,
    local_accounts,
    manual,
    map_cleanup,
    maps,
    me_dashboard,
    notices,
    notifications,
    permissions,
    ref_audit,
    runs,
    slot_changes,
    versions,
)
from app.run_retention import (
    RETENTION_HOUR_KST,
    RETENTION_MINUTE_KST,
    RetentionResult,
    get_seconds_until_kst,
    run_run_retention,
)
from app.schemas import MeOut
from app.settings import settings

logger = logging.getLogger(__name__)


# 마지막 회차가 한 주기보다 오래됐을 때 기동 뒤 기다리는 시간(초) — 배포 직후 기동 부하와 겹치지 않게
HR_SYNC_STARTUP_GRACE_SECONDS = 300


def get_first_hr_sync_delay(last_ran_at: datetime | None, now: datetime, interval_seconds: float) -> float:
    """첫 자동 동기화까지 기다릴 초 — 마지막 회차(hr_sync_runs) 기준으로 주기를 잇는다.

    예전엔 기동마다 한 주기를 새로 기다려 배포가 주기보다 잦으면 자동 동기화가 돌지 않았다 (리뷰 2026-10-19).
    회차 기록이 없으면(첫 설치) 한 주기 뒤 — 첫 실동기화는 드라이런을 거친 수동 절차(setup-once §9).
    """
    if last_ran_at is None:
        return interval_seconds
    if last_ran_at.tzinfo is None:  # sqlite는 시간대 없이 KST 벽시계로 돌려준다
        last_ran_at = last_ran_at.replace(tzinfo=KST)
    elapsed = (now - last_ran_at).total_seconds()
    return max(HR_SYNC_STARTUP_GRACE_SECONDS, interval_seconds - elapsed)


async def _run_hr_sync_loop() -> None:
    """내장 HR 동기화 스케줄러 — 마지막 회차에서 한 주기마다(첫 회차는 수동 절차 §9 뒤)."""
    from app.hr import service as hr_service

    interval = settings.hr_sync_interval_hours * 3600
    try:
        async with SessionLocal() as session:
            last_ran_at = await session.scalar(select(func.max(HrSyncRun.ran_at)))
        delay = get_first_hr_sync_delay(last_ran_at, now_kst(), interval)
    except Exception:  # noqa: BLE001 -- 기록을 못 읽어도 스케줄러는 예전처럼 한 주기 뒤 돈다
        logger.exception("HR sync scheduler could not read the last run - waiting one interval")
        delay = interval
    logger.info("HR sync scheduler: first run in %d s", int(delay))
    while True:
        await asyncio.sleep(delay)
        delay = interval
        try:
            async with SessionLocal() as session:
                summary = await hr_service.run_full_sync(session)
                logger.info("scheduled HR sync: %s", summary)
        except hr_service.SyncTooSoon:
            pass  # 수동 sync 직후 겹침 — 다음 주기로
        except asyncio.CancelledError:
            raise
        except Exception:  # noqa: BLE001 -- 주기 실패가 프로세스를 죽이면 안 됨
            logger.exception("scheduled HR sync failed - retrying next interval")


async def _run_daily_job(
    job: str, run: Callable[[AsyncSession, datetime], Awaitable[RetentionResult | CleanupRunResult]]
) -> None:
    """새벽 작업 하나를 돌리고 결과를 batch_job_runs에 남긴다 — 실패해도 예외를 올리지 않아 뒤 작업과 다음 날이 이어진다."""
    try:
        async with SessionLocal() as session:
            try:
                result = await run(session, now_kst())
            except Exception as exc:  # noqa: BLE001 -- 하루치 실패가 루프를 죽이면 안 됨. 기록하고 다음 새벽에 다시
                logger.exception("daily job %s failed - retrying next day", job)
                await session.rollback()
                await record_batch_run(session, job, "failure", str(exc)[:500])
            else:
                logger.info("daily job %s: %s", job, result.format_detail())
                await record_batch_run(session, job, "success", result.format_detail())
    except asyncio.CancelledError:
        raise
    except Exception:  # noqa: BLE001 -- 결과 기록마저 못 남겨도(DB 장애) 스케줄러는 산다
        logger.exception("daily job %s could not record its outcome - retrying next day", job)


async def _run_run_retention_loop() -> None:
    """하루 한 번 정리 — 매일 새벽 KST 3:30에 실행 체크 보존 정리와 맵 정리를 차례로 돌린다(결과는 설정 Batch jobs 탭)."""
    while True:
        delay = get_seconds_until_kst(RETENTION_HOUR_KST, RETENTION_MINUTE_KST, now_kst())
        logger.info("daily jobs: next run in %d s", int(delay))
        await asyncio.sleep(delay)
        await _run_daily_job(JOB_RUN_RETENTION, run_run_retention)
        await _run_daily_job(JOB_MAP_CLEANUP, run_map_cleanup)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    # ldap 모드인데 서명키가 없으면 위조가 자유로워진다 — 조용히 뜨는 대신 기동을 막는다 (설계 §7)
    if settings.resolved_auth_mode() == "ldap" and not settings.auth_jwt_secret:
        raise RuntimeError("AUTH_MODE=ldap requires AUTH_JWT_SECRET to be set")
    await init_models()
    # 로컬(dev 모드)은 임시 유저 5명 시드 — role별 테스트용. ldap/keycloak은 실 계정을 쓰므로 시드 금지.
    if settings.resolved_auth_mode() == "dev":
        from app.ad.service import seed_local_employees

        async with SessionLocal() as session:
            await seed_local_employees(session)
    # 배포 매뉴얼 파일(docs/manual)을 앱 매뉴얼에 맞춘다 — 파일이 원본, 실패해도 기동은 계속(이전 게시본이 그대로 보인다)
    try:
        async with SessionLocal() as session:
            await doc_files.sync_manual_files_if_changed(session, doc_files.DOCS_DIR / doc_files.MANUAL_DIR_NAME)
    except Exception:
        logger.exception("manual sync failed; the app keeps the documents it already had")
    # 설정 화면 부여 sysadmin 캐시 로드 — 기동 시 1회 (설계 §3.1)
    async with SessionLocal() as session:
        await logic.load_granted_sysadmins(session)

        from app.framework_interview import runner as fw_runner  # 지연 import — 순환 방지

        if await fw_runner.recover_stale_tasks(session):
            await session.commit()
        await fw_runner.resume_live_sessions(session)
    hr_task: asyncio.Task | None = None
    if settings.hr_enabled and settings.hr_sync_interval_hours > 0:
        hr_task = asyncio.create_task(_run_hr_sync_loop())
    run_retention_task = asyncio.create_task(_run_run_retention_loop())
    yield
    run_retention_task.cancel()
    if hr_task is not None:
        hr_task.cancel()


app = FastAPI(title="BPM API", lifespan=lifespan)
app.include_router(admin.router)
app.include_router(ai.router)
app.include_router(ai_sessions.router)
app.include_router(app_settings.router)
app.include_router(catalogs.router)
app.include_router(ai_prompts.router)
app.include_router(auth_router.router)
app.include_router(categories.router)
app.include_router(embed.router)
app.include_router(map_cleanup.admin_router)
app.include_router(map_cleanup.router)
app.include_router(maps.router)
app.include_router(me_dashboard.router)
app.include_router(slot_changes.router)
app.include_router(versions.router)
app.include_router(checkout.router)
app.include_router(graph.router)
app.include_router(comments.router)
app.include_router(directory.router)
app.include_router(employees.router)
app.include_router(approvers.router)
app.include_router(notifications.router)
app.include_router(feedback.router)
app.include_router(notices.router)
app.include_router(inbox.router)
app.include_router(interviews.router)
app.include_router(framework_interviews.router)
app.include_router(kb.router)
app.include_router(manual.router)
app.include_router(dashboard.router)
app.include_router(library.router)
app.include_router(local_accounts.router)
app.include_router(permissions.router)
app.include_router(groups.router)
app.include_router(ref_audit.router)
app.include_router(runs.router)


@app.get("/api/health")
async def check_health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/me", response_model=MeOut)
async def get_me(
    login_id: str = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
) -> MeOut:
    # 실 인증(keycloak/ldap) + HR 웹훅 설정 시 로그인 시점 1인 동기화 — 하루 1회 스로틀은 서비스가 담당 (design §6)
    if settings.resolved_auth_mode() != "dev" and settings.hr_enabled:
        from app.hr.service import sync_one

        await sync_one(session, login_id)
    emp = await session.get(Employee, login_id)
    # departments 체인 우선 해석 — Task 4의 manager 체인도 같은 인덱스를 재사용한다.
    dept_index = await load_dept_index(session)
    # 로그인/활동 기록 — 현황조사용. /me는 앱 로드(새 탭·새로고침·토큰갱신)마다 호출되므로
    # 하루 1건으로 중복제거(KST 기준 자정 이후 기록 없을 때만 추가) = "그날 접속" 단위.
    day_start = now_kst().replace(hour=0, minute=0, second=0, microsecond=0)
    already = await session.scalar(
        select(LoginRecord.id)
        .where(LoginRecord.login_id == login_id, LoginRecord.occurred_at >= day_start)
        .limit(1)
    )
    if already is None:
        session.add(LoginRecord(login_id=login_id, name=emp.name if emp else None))
        await session.commit()
    # 나의 관리자 — 부서 체인(리프→루트)의 노출 직책 보유자 (설계 2026-08-11 §5)
    manager_ids: list[str] = []
    if emp and emp.dept_code and emp.dept_code in dept_index.by_code:
        chain_codes: list[str] = []
        cur: str | None = emp.dept_code
        while cur is not None and cur in dept_index.by_code and cur not in chain_codes and len(chain_codes) < 15:
            chain_codes.append(cur)
            cur = dept_index.by_code[cur][1]
        exposed = set(await get_exposed_positions(session))
        if exposed:
            leader_rows = (
                await session.execute(
                    select(Employee.login_id, Employee.dept_code).where(
                        Employee.dept_code.in_(chain_codes),
                        Employee.position.in_(exposed),
                        Employee.active.is_(True),
                    )
                )
            ).all()
            leaders_by_code: dict[str, list[str]] = {}
            for lid, dcode in leader_rows:
                leaders_by_code.setdefault(dcode, []).append(lid)
            for code in chain_codes:
                for lid in sorted(leaders_by_code.get(code, [])):
                    if lid != login_id and lid not in manager_ids:
                        manager_ids.append(lid)
    # 카테고리 관리자 seed 목록 — sysadmin은 전권이라 seed 개념이 없음(빈 배열, access.get_admin_scope)
    _admin_ids, admin_seeds = await get_admin_scope(session, login_id)
    return MeOut(
        username=login_id,
        ai_enabled=await is_ai_access_enabled(session),  # env AND 관리자 차단 플래그
        manual_url=settings.manual_url,
        csv_manual_url=settings.csv_manual_url,
        name=emp.name if emp else login_id,
        role=emp.role if emp else "user",
        department=emp.department if emp else "",
        # 부서 소속 판정용 org_path(루트→리프) — 프론트 멤버 하이라이트(HM-2)
        org_path=resolve_org_path(emp, dept_index) if emp else "",
        is_sysadmin=is_sysadmin(login_id),
        can_view_dashboard=await can_view_dashboard_db(session, login_id),
        manager_ids=manager_ids,
        category_admin_root_ids=sorted(admin_seeds),
    )
