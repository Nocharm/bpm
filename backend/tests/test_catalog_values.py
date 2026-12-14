"""카탈로그 비표준 값 목록·일괄 바꾸기 API 테스트 (design 2026-12-14 §E)."""

import asyncio
import uuid
from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.db import SessionLocal
from app.main import app
from app.models import MapVersion, Node, ProcessMap, VersionEvent
from app.settings import settings

SYSADMIN = "admin.kim"
NON_SYSADMIN = "user.lee"


@pytest.fixture
def sysadmin_enforced(client: TestClient) -> Iterator[None]:
    prev = (settings.auth_enabled, settings.dev_enforce_permissions, settings.bpm_sysadmins)
    settings.auth_enabled = False
    settings.dev_enforce_permissions = True
    settings.bpm_sysadmins = SYSADMIN
    yield
    settings.auth_enabled, settings.dev_enforce_permissions, settings.bpm_sysadmins = prev
    app.dependency_overrides.clear()


def _uid() -> str:
    return uuid.uuid4().hex[:8]


def _seed_map(statuses: list[str], node_values: list[list[str]], *, field: str = "system",
              sp_value: str | None = None) -> dict[str, object]:
    """맵 하나에 상태별 버전과 노드(필드 값)를 직접 심는다 — 게시·만료·확정 버전은 API로 만들기 무겁다."""

    async def _run() -> dict[str, object]:
        async with SessionLocal() as session:
            found_map = ProcessMap(name=f"catalog-values {_uid()}", owning_department="Owning Anchor Division")
            if sp_value is not None:
                setattr(found_map, f"sp_{field}", sp_value)
            session.add(found_map)
            await session.flush()
            version_ids: list[int] = []
            for status, values in zip(statuses, node_values, strict=True):
                version = MapVersion(map_id=found_map.id, label=f"v-{status}", status=status)
                session.add(version)
                await session.flush()
                version_ids.append(version.id)
                for value in values:
                    session.add(Node(id=f"cv-{_uid()}", version_id=version.id, title="n", **{field: value}))
            await session.commit()
            return {"map_id": found_map.id, "version_ids": version_ids}

    return asyncio.run(_run())


def _put_catalog(client: TestClient, kind: str, entries: list[dict[str, object]]) -> None:
    key = "systems" if kind == "systems" else "assignee_roles"
    assert client.put("/api/admin/app-settings", json={key: entries}).status_code == 200


def _row(client: TestClient, kind: str, value: str) -> dict[str, object] | None:
    rows = client.get(f"/api/admin/catalog-values/{kind}").json()
    return next((row for row in rows if row["value"] == value), None)


def test_list_flags_unknown_alias_case_and_other(client: TestClient) -> None:
    tag = _uid()
    canonical, alias = f"EAM-{tag}", f"설비 EAM {tag}"
    _put_catalog(client, "systems", [{"value": canonical, "aliases": [alias]}])
    unknown = f"Legacy {tag}"
    _seed_map(
        ["draft", "published", "expired", "confirmed"],
        [[unknown, canonical], [unknown, unknown], [alias], [canonical.lower(), "Other"]],
        sp_value=unknown,
    )

    rows = client.get("/api/admin/catalog-values/systems").json()
    by_value = {row["value"]: row for row in rows}

    assert canonical not in by_value  # 정확히 같은 표기는 표준
    assert by_value[unknown] == {
        "value": unknown, "suggested": None, "node_count": 3, "map_count": 1, "version_count": 2,
    }
    assert by_value[alias]["suggested"] == canonical
    assert by_value[canonical.lower()]["suggested"] == canonical
    assert by_value["Other"]["suggested"] is None
    order = [row["value"] for row in rows]
    assert order.index(unknown) < order.index(alias)  # 사용 4건(노드 3 + SP 1)이 1건보다 앞
    _put_catalog(client, "systems", [])


def test_list_counts_sp_only_map_and_roles(client: TestClient) -> None:
    tag = _uid()
    _put_catalog(client, "roles", [{"value": f"검토자 {tag}", "aliases": []}])
    sp_only = f"Approver {tag}"
    _seed_map(["published"], [[]], field="assignee_role", sp_value=sp_only)

    row = _row(client, "roles", sp_only)

    assert row == {"value": sp_only, "suggested": None, "node_count": 0, "map_count": 1, "version_count": 0}
    assert _row(client, "roles", f"검토자 {tag}") is None
    _put_catalog(client, "roles", [])


def test_replace_rewrites_every_version_and_records_events(client: TestClient) -> None:
    tag = _uid()
    canonical, old = f"EAM-{tag}", f"설비 EAM {tag}"
    _put_catalog(client, "systems", [{"value": canonical, "aliases": []}])
    seeded = _seed_map(
        ["draft", "published", "expired", "confirmed"],
        [[old, old], [old], ["untouched"], [old]],
        sp_value=old,
    )
    version_ids: list[int] = seeded["version_ids"]  # type: ignore[assignment]

    async def _stamps() -> dict[int, object]:
        async with SessionLocal() as session:
            rows = (await session.scalars(select(MapVersion).where(MapVersion.id.in_(version_ids)))).all()
            return {v.id: v.updated_at for v in rows}

    before = asyncio.run(_stamps())
    resp = client.post(
        "/api/admin/catalog-values/systems/replace", json={"value": old, "to": canonical, "add_alias": True}
    )

    assert resp.status_code == 200
    assert resp.json() == {"nodes": 4, "maps": 1, "versions": 3}
    after = asyncio.run(_stamps())
    touched = [version_ids[0], version_ids[1], version_ids[3]]
    assert all(after[vid] != before[vid] for vid in touched)

    async def _state() -> tuple[list[str], str | None, str | None, list[tuple[int, str, str | None]]]:
        async with SessionLocal() as session:
            systems = (await session.scalars(select(Node.system).where(Node.version_id.in_(version_ids)))).all()
            found_map = await session.get(ProcessMap, seeded["map_id"])
            events = (
                await session.execute(
                    select(VersionEvent.version_id, VersionEvent.actor, VersionEvent.note).where(
                        VersionEvent.version_id.in_(version_ids), VersionEvent.event_type == "value_standardized"
                    )
                )
            ).all()
            return list(systems), found_map.sp_system, found_map.sp_changed_by, [tuple(e) for e in events]

    systems, sp_system, sp_changed_by, events = asyncio.run(_state())
    assert old not in systems and systems.count(canonical) == 4
    assert sp_system == canonical and sp_changed_by
    assert sorted(e[0] for e in events) == sorted(touched)
    assert all(e[2] == f"system: {old} → {canonical}" for e in events)
    catalog = client.get("/api/catalogs").json()["systems"]
    assert {"value": canonical, "aliases": [old]} in catalog
    assert _row(client, "systems", old) is None
    _put_catalog(client, "systems", [])


def test_replace_without_alias_and_taken_alias_is_skipped(client: TestClient) -> None:
    tag = _uid()
    a, b = f"SAP-{tag}", f"MES-{tag}"
    _put_catalog(client, "systems", [{"value": a, "aliases": []}, {"value": b, "aliases": [f"mes old {tag}"]}])
    _seed_map(["draft"], [[f"sap {tag}", f"mes old {tag}"]])

    assert client.post(
        "/api/admin/catalog-values/systems/replace", json={"value": f"sap {tag}", "to": a, "add_alias": False}
    ).json() == {"nodes": 1, "maps": 1, "versions": 1}
    # 이미 b의 별칭인 표기를 a로 바꾸며 별칭 등록을 요청 — 별칭은 b에 그대로, 값만 바뀐다
    assert client.post(
        "/api/admin/catalog-values/systems/replace", json={"value": f"mes old {tag}", "to": a, "add_alias": True}
    ).json()["nodes"] == 1

    catalog = {e["value"]: e["aliases"] for e in client.get("/api/catalogs").json()["systems"]}
    assert catalog[a] == [] and catalog[b] == [f"mes old {tag}"]
    _put_catalog(client, "systems", [])


def test_replace_validation(client: TestClient) -> None:
    tag = _uid()
    canonical = f"EAM-{tag}"
    _put_catalog(client, "systems", [{"value": canonical, "aliases": []}])
    url = "/api/admin/catalog-values/systems/replace"

    assert client.post(url, json={"value": "x", "to": f"nope {tag}"}).status_code == 422
    assert client.post(url, json={"value": canonical, "to": canonical}).status_code == 422
    assert client.post(url, json={"value": "   ", "to": canonical}).status_code == 422
    assert client.post(url, json={"value": "", "to": canonical}).status_code == 422
    assert client.post(url, json={"value": "x", "to": "Other"}).status_code == 422
    assert client.post("/api/admin/catalog-values/departments/replace", json={"value": "x", "to": canonical}).status_code == 422
    assert client.get("/api/admin/catalog-values/departments").status_code == 422
    _put_catalog(client, "systems", [])


def test_catalog_values_require_sysadmin(client: TestClient, sysadmin_enforced: None) -> None:
    headers = {"X-Dev-User": NON_SYSADMIN}
    assert client.get("/api/admin/catalog-values/systems", headers=headers).status_code == 403
    assert client.post(
        "/api/admin/catalog-values/roles/replace", json={"value": "a", "to": "b"}, headers=headers
    ).status_code == 403
    assert client.get("/api/admin/catalog-values/roles", headers={"X-Dev-User": SYSADMIN}).status_code == 200


def test_stale_editor_save_conflicts_after_replace(client: TestClient) -> None:
    """열린 에디터가 읽은 뒤 값이 표준화되면, 읽을 때 받은 rev로 저장하면 409 — 옛 값이 되써지지 않는다."""
    tag = _uid()
    canonical, old = f"EAM-{tag}", f"old eam {tag}"
    _put_catalog(client, "systems", [{"value": canonical, "aliases": []}])
    created = client.post(
        "/api/maps", json={"owning_department": "Owning Anchor Division", "name": f"stale probe {tag}"}
    ).json()
    version_id = created["versions"][0]["id"]
    client.post(f"/api/versions/{version_id}/checkout", json={})
    graph = {
        "nodes": [
            {"id": f"st-s-{tag}", "title": "시작", "node_type": "start"},
            {"id": f"st-p-{tag}", "title": "작업", "system": old},
        ],
        "edges": [],
    }
    loaded = client.put(f"/api/versions/{version_id}/graph", json=graph).json()
    rev = loaded["standardized_rev"]
    assert rev == 0

    client.post("/api/admin/catalog-values/systems/replace", json={"value": old, "to": canonical})
    stale = client.put(f"/api/versions/{version_id}/graph", json={**graph, "base_standardized_rev": rev})

    assert stale.status_code == 409
    assert stale.json()["detail"].startswith("values were standardized")
    fresh = client.get(f"/api/versions/{version_id}/graph").json()
    assert fresh["standardized_rev"] > rev
    assert {n["system"] for n in fresh["nodes"]} == {"", canonical}
    resaved = client.put(
        f"/api/versions/{version_id}/graph", json={**graph, "base_standardized_rev": fresh["standardized_rev"]}
    )
    assert resaved.status_code == 200
    _put_catalog(client, "systems", [])


def test_replace_alias_respects_alias_cap(client: TestClient) -> None:
    from app.app_settings import MANAGED_ALIASES_MAX

    tag = _uid()
    full = [f"alias {tag} {i}" for i in range(MANAGED_ALIASES_MAX)]
    _put_catalog(client, "systems", [{"value": f"CAP-{tag}", "aliases": full}])
    _seed_map(["draft"], [[f"one more {tag}"]])

    resp = client.post(
        "/api/admin/catalog-values/systems/replace", json={"value": f"one more {tag}", "to": f"CAP-{tag}"}
    )

    assert resp.json()["nodes"] == 1
    catalog = {e["value"]: e["aliases"] for e in client.get("/api/catalogs").json()["systems"]}
    assert catalog[f"CAP-{tag}"] == full
    _put_catalog(client, "systems", [])


def test_list_skips_whitespace_only_values(client: TestClient) -> None:
    """공백뿐인 값은 바꾸기가 항상 422라 목록에 올리지 않는다(노드 행·SP 지정 맵 행 모두)."""
    _seed_map(["published"], [["   "]], sp_value="  ")

    assert _row(client, "systems", "   ") is None
    assert _row(client, "systems", "  ") is None


def test_put_graph_returns_rev_measured_before_commit(client: TestClient) -> None:
    """PUT 응답 rev는 커밋 뒤 재조회가 아니라 잠금 안에서 잰 값 — 표준화 이후 PUT은 새 rev, GET과 같다."""
    tag = _uid()
    canonical, old = f"EAM-{tag}", f"old eam {tag}"
    _put_catalog(client, "systems", [{"value": canonical, "aliases": []}])
    created = client.post(
        "/api/maps", json={"owning_department": "Owning Anchor Division", "name": f"rev probe {tag}"}
    ).json()
    version_id = created["versions"][0]["id"]
    client.post(f"/api/versions/{version_id}/checkout", json={})
    graph = {"nodes": [{"id": f"rv-s-{tag}", "title": "시작", "node_type": "start"},
                       {"id": f"rv-p-{tag}", "title": "작업", "system": old}], "edges": []}
    assert client.put(f"/api/versions/{version_id}/graph", json=graph).json()["standardized_rev"] == 0
    client.post("/api/admin/catalog-values/systems/replace", json={"value": old, "to": canonical})
    fresh = client.get(f"/api/versions/{version_id}/graph").json()

    put = client.put(
        f"/api/versions/{version_id}/graph", json={**graph, "base_standardized_rev": fresh["standardized_rev"]}
    ).json()

    assert put["standardized_rev"] == fresh["standardized_rev"] > 0
    _put_catalog(client, "systems", [])
