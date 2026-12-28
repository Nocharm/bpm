"""맵 정리 — 후보 기준·제외 조건, 사람당 한 건 알림, 계속 사용, 수정 감지, 새벽 휴지통 이동 (design 2026-12-28)."""

import asyncio
import uuid
from collections.abc import Awaitable, Callable, Iterator
from datetime import datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select, update

from app import clock
from app.db import SessionLocal, _backfill_content_edited_at, engine
from app.map_cleanup import (
    MapFacts,
    compute_due_at,
    find_reasons,
    run_map_cleanup,
)
from app.models import (
    AiChatSession,
    ApprovalRequest,
    Edge,
    MapCleanupNotice,
    MapVersion,
    Node,
    Notification,
    ProcessMap,
    Run,
    VersionEvent,
)
from app.ref_audit_apply import write_node_values
from app.settings import settings
from tests.run_helpers import OWNING_DEPARTMENT, as_user

ADMIN = "cleanup.admin"
OWNER = "cleanup.owner"
EDITOR = "cleanup.editor"
ENDPOINT = "/api/admin/map-cleanup"


def _run(work: Callable[..., Awaitable]):
    async def _drive():
        async with SessionLocal() as session:
            result = await work(session)
            await session.commit()
            return result

    return asyncio.run(_drive())


@pytest.fixture
def cleanup_env(enforce_permissions: None, seed_employee: Callable[..., None]) -> Iterator[None]:
    """권한 강제 + 관리자·오너·에디터. 끝나면 남은 예고를 지워 다른 테스트의 새벽 작업이 맵을 옮기지 않게 한다."""
    settings.bpm_sysadmins = ADMIN  # enforce_permissions가 원복한다
    for login_id in (ADMIN, OWNER, EDITOR):
        seed_employee(login_id)
    yield

    async def _clear(session) -> None:
        for row in (await session.scalars(select(MapCleanupNotice))).all():
            await session.delete(row)
        for row in (await session.scalars(
            select(Notification).where(Notification.recipient.in_((ADMIN, OWNER, EDITOR)))
        )).all():
            await session.delete(row)

    _run(_clear)


def _age(map_id: int, days: int) -> None:
    """맵이 마지막으로 바뀐 시각을 과거로 돌린다."""
    past = clock.now() - timedelta(days=days)

    async def _work(session) -> None:
        versions = select(MapVersion.id).where(MapVersion.map_id == map_id)
        await session.execute(
            update(ProcessMap).where(ProcessMap.id == map_id).values(created_at=past, updated_at=past)
        )
        await session.execute(
            update(MapVersion).where(MapVersion.map_id == map_id).values(
                created_at=past, updated_at=past, content_edited_at=past
            )
        )
        await session.execute(
            update(VersionEvent).where(VersionEvent.version_id.in_(versions)).values(created_at=past)
            .execution_options(synchronize_session=False)
        )

    _run(_work)


def _create_map(client: TestClient, *, name: str = "", owner: str = OWNER, days: int = 30) -> dict:
    created = client.post(
        "/api/maps",
        json={"name": name or f"cleanup {uuid.uuid4().hex[:8]}", "owning_department": OWNING_DEPARTMENT},
        headers=as_user(client, owner),
    )
    assert created.status_code == 201, created.text
    _age(created.json()["id"], days)
    return created.json()


def _add_nodes(version_id: int, count: int, *, edges: int = 0, linked_map_id: int | None = None) -> None:
    async def _work(session) -> None:
        ids = [uuid.uuid4().hex for _ in range(count)]
        for node_id in ids:
            session.add(Node(
                id=node_id, version_id=version_id, title="step",
                node_type="subprocess" if linked_map_id else "process", linked_map_id=linked_map_id,
            ))
        await session.flush()
        for index in range(edges):
            session.add(Edge(
                id=uuid.uuid4().hex, version_id=version_id,
                source_node_id=ids[index], target_node_id=ids[index + 1],
            ))

    _run(_work)


def _list(client: TestClient, **params: int) -> dict:
    response = client.get(ENDPOINT, params=params, headers=as_user(client, ADMIN))
    assert response.status_code == 200, response.text
    return response.json()


def _find(rows: list[dict], map_id: int) -> dict | None:
    return next((row for row in rows if row["map_id"] == map_id), None)


def _send(client: TestClient, map_ids: list[int], **extra: int) -> dict:
    response = client.post(f"{ENDPOINT}/notices", json={"map_ids": map_ids, **extra}, headers=as_user(client, ADMIN))
    assert response.status_code == 200, response.text
    return response.json()


def _inbox(client: TestClient, user: str, kind: str = "map_cleanup_scheduled") -> list[dict]:
    rows = client.get("/api/notifications", headers=as_user(client, user)).json()
    return [row for row in rows if row["type"] == kind]


def _grant_editor(client: TestClient, map_id: int, user: str = EDITOR) -> None:
    response = client.post(
        f"/api/maps/{map_id}/permissions",
        json={"principal_type": "user", "principal_id": user, "role": "editor"},
        headers=as_user(client, OWNER),
    )
    assert response.status_code in (200, 201), response.text


def _run_job(at: datetime) -> str:
    return _run(lambda session: run_map_cleanup(session, at)).format_detail()


# ── 기준 ──


@pytest.mark.parametrize(
    ("name", "nodes", "steps", "edges", "idle_days", "expected"),
    [
        ("구매 절차", 0, 0, 0, 20, ["few_nodes"]),
        ("구매 절차", 2, 0, 0, 20, ["few_nodes"]),
        ("구매 절차", 3, 1, 2, 20, ["few_steps"]),
        ("구매 절차", 5, 3, 0, 20, ["no_edges"]),
        ("구매 절차", 5, 3, 4, 20, []),
        ("구매 절차", 5, 3, 4, 91, ["stale_draft"]),
        ("김대리 테스트", 5, 3, 4, 20, ["test_name"]),
        ("TEST1", 5, 3, 4, 20, ["test_name"]),
        ("Latest contest rules", 5, 3, 4, 20, []),
    ],
)
def test_find_reasons(name: str, nodes: int, steps: int, edges: int, idle_days: int, expected: list[str]) -> None:
    now = clock.now()
    facts = MapFacts(
        map=ProcessMap(name=name), last_activity=now - timedelta(days=idle_days),
        node_count=nodes, step_count=steps, edge_count=edges,
    )
    assert find_reasons(facts, now) == expected


def test_due_date_gives_full_grace_days() -> None:
    sent = datetime(2026, 12, 28, 23, 50, tzinfo=clock.KST)
    assert compute_due_at(sent, 14) == datetime(2027, 1, 12, 0, 0, tzinfo=clock.KST)


def test_backfill_fills_only_empty_rows(client: TestClient, cleanup_env: None) -> None:
    created = _create_map(client)
    version_id = created["versions"][0]["id"]

    async def _blank(session) -> None:
        await session.execute(
            update(MapVersion).where(MapVersion.id == version_id).values(
                content_edited_at=None, updated_at=MapVersion.updated_at
            )
        )

    async def _backfill() -> None:
        async with engine.begin() as conn:
            await conn.run_sync(_backfill_content_edited_at)

    _run(_blank)
    asyncio.run(_backfill())
    version = _run(lambda session: session.get(MapVersion, version_id))
    assert version.content_edited_at == version.updated_at


# ── 후보 ──


def test_untouched_new_map_is_preselected(client: TestClient, cleanup_env: None) -> None:
    created = _create_map(client)
    row = _find(_list(client)["candidates"], created["id"])
    assert row is not None
    assert row["reasons"] == ["few_nodes"] and row["preselected"] is True
    assert [p["login_id"] for p in row["recipients"]] == [OWNER]


def test_quiet_period_hides_recent_maps(client: TestClient, cleanup_env: None) -> None:
    created = _create_map(client, days=10)
    assert _find(_list(client)["candidates"], created["id"]) is None
    assert _find(_list(client, quiet_days=7)["candidates"], created["id"]) is not None


def test_largest_version_decides_node_count(client: TestClient, cleanup_env: None) -> None:
    created = _create_map(client)
    _add_nodes(created["versions"][0]["id"], 4, edges=3)

    async def _add_empty_version(session) -> None:
        session.add(MapVersion(map_id=created["id"], label="To-Be"))

    _run(_add_empty_version)
    _age(created["id"], 30)
    assert _find(_list(client)["candidates"], created["id"]) is None


@pytest.mark.parametrize(
    "case",
    ["published", "expired", "pending", "approval", "category", "designated", "framework", "consultant", "run"],
)
def test_maps_in_use_are_never_candidates(client: TestClient, cleanup_env: None, case: str) -> None:
    created = _create_map(client)
    map_id, version_id = created["id"], created["versions"][0]["id"]

    async def _mark(session) -> None:
        found = await session.get(ProcessMap, map_id)
        version = await session.get(MapVersion, version_id)
        if case in ("published", "expired", "pending"):
            version.status = case
        elif case == "approval":
            session.add(ApprovalRequest(map_id=map_id, kind="map_rename", payload={}, requested_by=OWNER))
        elif case == "category":
            from app.models import ProcessCategory

            category = ProcessCategory(code=uuid.uuid4().hex[:12], name="c", level=6)
            session.add(category)
            await session.flush()
            found.category_id = category.id
        elif case == "designated":
            found.sp_designated_at = clock.now()
        elif case == "framework":
            found.mode = "framework"
        elif case == "consultant":
            found.consultant_code = uuid.uuid4().hex[:12]
        else:
            session.add(Run(map_id=map_id, version_id=version_id, name="r", scope="solo", starter=OWNER, status="done"))

    _run(_mark)
    _age(map_id, 30)
    assert _find(_list(client)["candidates"], map_id) is None
    assert _send(client, [map_id])["skipped"] == [{"map_id": map_id, "reason": "not_eligible"}]


def test_map_referenced_by_another_map_is_excluded(client: TestClient, cleanup_env: None) -> None:
    target, parent = _create_map(client), _create_map(client)
    _add_nodes(parent["versions"][0]["id"], 1, linked_map_id=target["id"])
    candidates = _list(client)["candidates"]
    assert _find(candidates, target["id"]) is None
    row = _find(candidates, parent["id"])
    assert row is not None and row["linked_map_names"] == [target["name"]]


def test_row_shows_latest_version(client: TestClient, cleanup_env: None) -> None:
    created = _create_map(client)

    async def _add_rejected_version(session) -> None:
        session.add(MapVersion(map_id=created["id"], label="To-Be", status="rejected"))

    _run(_add_rejected_version)
    _age(created["id"], 30)
    row = _find(_list(client)["candidates"], created["id"])
    assert row is not None
    assert (row["latest_version_label"], row["latest_version_status"]) == ("To-Be", "rejected")
    assert row["version_count"] == 2 and row["linked_map_names"] == []


def test_map_without_active_people_is_listed_but_not_preselected(client: TestClient, cleanup_env: None) -> None:
    created = _create_map(client, owner="cleanup.departed")
    row = _find(_list(client)["candidates"], created["id"])
    assert row is not None and row["recipients"] == [] and row["preselected"] is False


def test_admin_endpoints_need_sysadmin(client: TestClient, cleanup_env: None) -> None:
    headers = as_user(client, OWNER)
    assert client.get(ENDPOINT, headers=headers).status_code == 403
    assert client.post(f"{ENDPOINT}/notices", json={"map_ids": [1]}, headers=headers).status_code == 403
    assert client.post(f"{ENDPOINT}/cancel", json={"map_ids": [1]}, headers=headers).status_code == 403


# ── 예고와 알림 ──


def test_each_person_gets_one_notification_with_own_maps(client: TestClient, cleanup_env: None) -> None:
    first, second, third = (_create_map(client) for _ in range(3))
    _grant_editor(client, second["id"])
    for created in (first, second, third):
        _age(created["id"], 30)

    result = _send(client, [first["id"], second["id"], third["id"]], grace_days=21)

    assert sorted(result["created"]) == sorted(m["id"] for m in (first, second, third))
    assert result["notified"] == 2 and result["skipped"] == []
    owner_rows, editor_rows = _inbox(client, OWNER), _inbox(client, EDITOR)
    assert len(owner_rows) == 1 and len(editor_rows) == 1
    assert owner_rows[0]["map_id"] is None
    assert [m["id"] for m in owner_rows[0]["payload"]["maps"]] == [first["id"], second["id"], third["id"]]
    assert [m["id"] for m in editor_rows[0]["payload"]["maps"]] == [second["id"]]
    due = compute_due_at(clock.now(), 21)
    assert owner_rows[0]["payload"]["due_date"] == f"{due:%Y-%m-%d}"

    listed = _list(client)
    assert _find(listed["candidates"], first["id"]) is None
    assert _find(listed["scheduled"], first["id"])["due_at"].startswith(f"{due:%Y-%m-%d}")
    assert _send(client, [first["id"]])["skipped"] == [{"map_id": first["id"], "reason": "scheduled"}]


@pytest.mark.parametrize("grace_days", [0, 91])
def test_grace_days_are_bounded(client: TestClient, cleanup_env: None, grace_days: int) -> None:
    response = client.post(
        f"{ENDPOINT}/notices", json={"map_ids": [1], "grace_days": grace_days}, headers=as_user(client, ADMIN)
    )
    assert response.status_code == 422


def test_keep_releases_only_selected_maps(client: TestClient, cleanup_env: None) -> None:
    keep, leave = _create_map(client), _create_map(client)
    _send(client, [keep["id"], leave["id"]])
    maps = _inbox(client, OWNER)[0]["payload"]["maps"]

    kept = client.post("/api/map-cleanup/keep", json={"map_ids": [keep["id"]]}, headers=as_user(client, OWNER))

    assert kept.json() == {"map_ids": [keep["id"]]}
    states = client.get(
        "/api/map-cleanup/notices", params={"ids": [m["notice_id"] for m in maps]}, headers=as_user(client, OWNER)
    ).json()
    assert {s["map_id"]: s["state"] for s in states} == {keep["id"]: "kept", leave["id"]: "scheduled"}
    row = _find(_list(client)["candidates"], keep["id"])
    assert row["kept_at"] is not None and row["preselected"] is False


def test_people_without_edit_role_cannot_keep_or_see(client: TestClient, cleanup_env: None) -> None:
    created = _create_map(client)
    _send(client, [created["id"]])
    notice_id = _inbox(client, OWNER)[0]["payload"]["maps"][0]["notice_id"]
    headers = as_user(client, EDITOR)
    assert client.post("/api/map-cleanup/keep", json={"map_ids": [created["id"]]}, headers=headers).json() == {"map_ids": []}
    assert client.get("/api/map-cleanup/notices", params={"ids": [notice_id]}, headers=headers).json() == []


def test_due_date_shows_on_map_until_someone_edits(client: TestClient, cleanup_env: None) -> None:
    created = _create_map(client)
    map_id, version_id = created["id"], created["versions"][0]["id"]
    headers = as_user(client, OWNER)
    _send(client, [map_id])

    def get_due() -> tuple[str | None, str | None]:
        listed = next(m for m in client.get("/api/maps", headers=headers).json() if m["id"] == map_id)
        return listed["cleanup_due_at"], client.get(f"/api/maps/{map_id}", headers=headers).json()["cleanup_due_at"]

    assert None not in get_due()
    # 열어 두기만 한 것(체크아웃 폴링)은 후속 조치가 아니다
    assert client.post(f"/api/versions/{version_id}/checkout", json={}, headers=headers).status_code == 200
    assert None not in get_due()

    saved = client.put(
        f"/api/versions/{version_id}/graph", json={"nodes": [], "edges": [], "groups": []}, headers=headers
    )

    assert saved.status_code == 200, saved.text
    assert get_due() == (None, None)


def test_fixing_stale_references_counts_as_an_edit(client: TestClient, cleanup_env: None) -> None:
    created = _create_map(client)
    _send(client, [created["id"]])

    async def _fix(session) -> int:
        version_id = await session.scalar(select(MapVersion.id).where(MapVersion.map_id == created["id"]))
        await session.execute(update(Node).where(Node.version_id == version_id).values(department="Gone Team"))
        return await write_node_values(session, version_id, "node_dept", "Gone Team", "New Team", "replace")

    assert _run(_fix) == 2
    assert _find(_list(client)["scheduled"], created["id"]) is None


def _get_notice_status(map_id: int) -> str:
    return _run(lambda s: s.scalar(select(MapCleanupNotice.status).where(MapCleanupNotice.map_id == map_id)))


@pytest.mark.parametrize("case", ["share", "role", "unshare", "approvers", "rename_version"])
def test_owner_actions_without_an_edit_time_keep_the_map(client: TestClient, cleanup_env: None, case: str) -> None:
    created = _create_map(client)
    map_id, headers = created["id"], as_user(client, OWNER)
    grant_id = None
    if case in ("role", "unshare"):
        _grant_editor(client, map_id)
        grants = client.get(f"/api/maps/{map_id}/permissions", headers=headers).json()
        grant_id = next(g["id"] for g in grants if g["principal_id"] == EDITOR)
        _age(map_id, 30)
    _send(client, [map_id])

    if case == "share":
        _grant_editor(client, map_id)
    elif case == "role":
        done = client.patch(f"/api/maps/{map_id}/permissions/{grant_id}", json={"role": "viewer"}, headers=headers)
        assert done.status_code == 200, done.text
    elif case == "unshare":
        done = client.delete(f"/api/maps/{map_id}/permissions/{grant_id}", headers=headers)
        assert done.status_code == 200, done.text
    elif case == "approvers":
        done = client.put(f"/api/maps/{map_id}/approvers", json={"user_ids": [EDITOR]}, headers=headers)
        assert done.status_code == 200, done.text
    else:
        version_id = created["versions"][0]["id"]
        done = client.patch(f"/api/versions/{version_id}", json={"label": "As-Is 2"}, headers=headers)
        assert done.status_code == 200, done.text

    assert _get_notice_status(map_id) == "edited"
    assert _run_job(clock.now() + timedelta(days=30)) == "trashed 0 · released 0"


def test_deleting_the_edited_version_does_not_undo_the_edit(client: TestClient, cleanup_env: None) -> None:
    created = _create_map(client)
    map_id, headers = created["id"], as_user(client, OWNER)

    async def _add_version(session) -> int:
        version = MapVersion(map_id=map_id, label="To-Be")
        session.add(version)
        await session.flush()
        return version.id

    second = _run(_add_version)
    _age(map_id, 30)
    _send(client, [map_id])
    assert client.post(f"/api/versions/{second}/checkout", json={}, headers=headers).status_code == 200
    saved = client.put(f"/api/versions/{second}/graph", json={"nodes": [], "edges": [], "groups": []}, headers=headers)
    assert saved.status_code == 200, saved.text

    assert client.delete(f"/api/versions/{second}", headers=headers).status_code == 204

    assert _get_notice_status(map_id) == "edited"
    assert _run_job(clock.now() + timedelta(days=30)) == "trashed 0 · released 0"


def test_deleting_a_comment_does_not_undo_the_answer(client: TestClient, cleanup_env: None) -> None:
    created = _create_map(client)
    map_id, version_id, headers = created["id"], created["versions"][0]["id"], as_user(client, OWNER)
    node_id = _run(lambda s: s.scalar(select(Node.id).where(Node.version_id == version_id)))
    _send(client, [map_id])
    comment = client.post(
        f"/api/versions/{version_id}/comments", json={"node_id": node_id, "body": "still ours"}, headers=headers
    )
    assert comment.status_code == 201, comment.text

    assert client.delete(f"/api/comments/{comment.json()['id']}", headers=headers).status_code == 204

    assert _get_notice_status(map_id) == "edited"


def test_deleting_an_ai_chat_does_not_undo_the_answer(client: TestClient, cleanup_env: None) -> None:
    created = _create_map(client)
    _send(client, [created["id"]])

    async def _add_chat(session) -> int:
        row = AiChatSession(map_id=created["id"], login_id=OWNER, title="chat")
        session.add(row)
        await session.flush()
        return row.id

    chat_id = _run(_add_chat)
    assert client.delete(f"/api/ai/chat-sessions/{chat_id}", headers=as_user(client, OWNER)).status_code == 204
    assert _get_notice_status(created["id"]) == "edited"


def test_restored_map_is_not_preselected_again(client: TestClient, cleanup_env: None) -> None:
    created = _create_map(client)
    map_id, headers = created["id"], as_user(client, OWNER)
    _send(client, [map_id], grace_days=1)
    assert _run_job(clock.now() + timedelta(days=5)) == "trashed 1 · released 0"
    assert client.post(f"/api/maps/{map_id}/restore", headers=headers).status_code == 200
    _age(map_id, 30)
    row = _find(_list(client)["candidates"], map_id)
    assert row is not None and row["preselected"] is False


def test_admin_can_cancel(client: TestClient, cleanup_env: None) -> None:
    created = _create_map(client)
    _send(client, [created["id"]])
    response = client.post(f"{ENDPOINT}/cancel", json={"map_ids": [created["id"]]}, headers=as_user(client, ADMIN))
    assert response.json() == {"map_ids": [created["id"]]}
    assert _find(_list(client)["candidates"], created["id"])["preselected"] is True


# ── 새벽 작업 ──


def test_job_waits_for_due_date_then_trashes_with_one_notification(client: TestClient, cleanup_env: None) -> None:
    first, second, edited = (_create_map(client) for _ in range(3))
    _send(client, [first["id"], second["id"], edited["id"]], grace_days=3)
    headers = as_user(client, OWNER)
    renamed = client.patch(f"/api/maps/{edited['id']}", json={"description": "still using"}, headers=headers)
    assert renamed.status_code == 200, renamed.text

    assert _run_job(clock.now() + timedelta(days=2)) == "trashed 0 · released 1"
    assert client.get(f"/api/maps/{first['id']}", headers=headers).status_code == 200

    assert _run_job(compute_due_at(clock.now(), 3) + timedelta(hours=3)) == "trashed 2 · released 0"

    trashed = {m["id"] for m in client.get("/api/maps/deleted/list", headers=headers).json()}
    assert {first["id"], second["id"]} <= trashed and edited["id"] not in trashed
    rows = _inbox(client, OWNER, "map_cleanup_trashed")
    assert len(rows) == 1 and [m["id"] for m in rows[0]["payload"]["maps"]] == [first["id"], second["id"]]

    assert client.post(f"/api/maps/{first['id']}/restore", headers=headers).status_code == 200
    states = client.get(
        "/api/map-cleanup/notices",
        params={"ids": [m["notice_id"] for m in rows[0]["payload"]["maps"]]}, headers=headers,
    ).json()
    assert {s["map_id"]: s["state"] for s in states} == {first["id"]: "restored", second["id"]: "trashed"}


def test_job_releases_map_that_came_into_use(client: TestClient, cleanup_env: None) -> None:
    created = _create_map(client)
    _send(client, [created["id"]], grace_days=1)
    parent = _create_map(client)
    _add_nodes(parent["versions"][0]["id"], 1, linked_map_id=created["id"])
    assert _run_job(clock.now() + timedelta(days=5)) == "trashed 0 · released 1"
    notice = _run(lambda s: s.scalar(select(MapCleanupNotice).where(MapCleanupNotice.map_id == created["id"])))
    assert notice.status == "excluded"
