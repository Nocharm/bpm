"""서브프로세스 지정 API — 가드(오너·게시버전·부서필수)·해제·변경기록. (spec 2026-07-06)"""

import asyncio
from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient

import app.auth as auth_mod
from app.db import SessionLocal
from app.main import app
from app.models import Employee, MapApprover, MapPermission, MapVersion, Node, ProcessMap
from app.settings import settings

SYSADMIN = "desig.sysadmin"
OWNER = "desig.owner"
OTHER = "desig.other"


@pytest.fixture
def enforce(client: TestClient) -> Iterator[None]:
    """auth_enabled=True + sysadmin 1명 지정 — 실 권한 판정 활성화. 테스트 후 복원."""
    prev_auth = settings.auth_enabled
    prev_sys = settings.bpm_sysadmins
    settings.auth_enabled = True
    settings.bpm_sysadmins = SYSADMIN
    yield
    settings.auth_enabled = prev_auth
    settings.bpm_sysadmins = prev_sys
    app.dependency_overrides.pop(auth_mod.get_current_user, None)


def act_as(user: str) -> None:
    """이후 요청의 인증 사용자를 user로 고정 (JWT 검증 우회)."""
    app.dependency_overrides[auth_mod.get_current_user] = lambda: user


def _seed(coro_factory):
    async def _run():
        async with SessionLocal() as session:
            result = await coro_factory(session)
            await session.commit()
            return result

    return asyncio.run(_run())


def seed_map(name: str, *, published: bool, owner: str = OWNER) -> int:
    """맵 + 버전 1개(published 여부 선택) + owner 권한행. map_id 반환."""

    async def _make(session) -> int:
        m = ProcessMap(name=name, visibility="private", owner_id=owner)
        v = MapVersion(label="As-Is", status="published" if published else "draft")
        m.versions.append(v)
        session.add(m)
        await session.flush()
        session.add(
            MapPermission(
                map_id=m.id,
                principal_type="user",
                principal_id=owner,
                role="owner",
                granted_by=SYSADMIN,
            )
        )
        return m.id

    return _seed(_make)


def seed_host_with_subprocess_node(target_map_id: int, node_id: str) -> tuple[int, int]:
    """subprocess 노드 1개가 target을 가리키는 호스트 맵 시드 — (map_id, version_id).

    검증(시작노드 규칙)을 안 타도록 REST 대신 DB 직접 시드. node id는 전역 PK라 호출마다 유니크하게.
    """

    async def _make(session) -> tuple[int, int]:
        m = ProcessMap(name=f"host-{node_id}", visibility="public", owner_id=OWNER)
        v = MapVersion(label="As-Is", status="draft")
        m.versions.append(v)
        session.add(m)
        await session.flush()
        session.add(
            Node(
                id=node_id,
                version_id=v.id,
                node_type="subprocess",
                title="call target",
                linked_map_id=target_map_id,
            )
        )
        return m.id, v.id

    return _seed(_make)


def seed_active_employee(login_id: str) -> None:
    """알림 수신자 조회(load_active_approvers)가 요구하는 active=True 직원 행."""

    async def _make(session) -> None:
        if await session.get(Employee, login_id) is None:
            session.add(Employee(login_id=login_id, name=login_id, source="local", active=True))

    _seed(_make)


def seed_approver(map_id: int, user_id: str) -> None:
    """MapApprover 직접 시드 — set_approvers API의 오너 권한 체크를 우회."""

    async def _make(session) -> None:
        session.add(MapApprover(map_id=map_id, user_id=user_id, assigned_by=SYSADMIN))

    _seed(_make)


BODY = {"department": "Sales", "assignee": "Kim", "system": "SAP", "duration": "2d"}


def test_designate_happy_path(client: TestClient, enforce) -> None:
    map_id = seed_map("desig-happy", published=True)
    act_as(OWNER)
    res = client.put(f"/api/maps/{map_id}/subprocess-designation", json=BODY)
    assert res.status_code == 200
    data = res.json()
    assert data["sp_designated_at"] is not None
    assert data["sp_department"] == "Sales"
    assert data["sp_changed_by"] == OWNER
    assert data["sp_changed_at"] is not None


def test_designate_saves_assignee_role_and_exposes_it_to_hosts(client: TestClient, enforce) -> None:
    """SP 지정 역할 — trim 저장, 상세 응답·호스트 그래프 subprocess_refs에 노출. 빈값은 None (design 2026-09-11 §2)."""
    map_id = seed_map("desig-role", published=True)
    act_as(OWNER)
    res = client.put(f"/api/maps/{map_id}/subprocess-designation", json={**BODY, "assignee_role": "  Reviewer "})
    assert res.status_code == 200
    assert res.json()["sp_assignee_role"] == "Reviewer"
    assert client.get(f"/api/maps/{map_id}").json()["sp_assignee_role"] == "Reviewer"

    _, host_version_id = seed_host_with_subprocess_node(map_id, f"role-host-{map_id}")
    refs = client.get(f"/api/versions/{host_version_id}/graph").json()["subprocess_refs"]
    assert refs[str(map_id)]["assignee_role"] == "Reviewer"

    res = client.put(f"/api/maps/{map_id}/subprocess-designation", json=BODY)
    assert res.json()["sp_assignee_role"] is None


def test_designate_description_writes_map_description(client: TestClient, enforce) -> None:
    """지정 설명은 맵 설명 그 자체 — sp_description 컬럼 폐기 후 계약 (2026-08-31)."""
    map_id = seed_map("desig-description", published=True)
    act_as(OWNER)
    res = client.put(
        f"/api/maps/{map_id}/subprocess-designation",
        json={**BODY, "description": "설명 텍스트"},
    )
    assert res.status_code == 200
    assert res.json()["description"] == "설명 텍스트"
    detail = client.get(f"/api/maps/{map_id}").json()
    assert detail["description"] == "설명 텍스트"
    # 폐기된 필드는 응답에서 사라진다 — 소비측이 description으로 옮겨왔는지 회귀 고정
    assert "sp_description" not in detail

    # 지정 화면에서 다시 고치면 맵 설명도 함께 바뀐다(단일 소스)
    res2 = client.put(
        f"/api/maps/{map_id}/subprocess-designation",
        json={**BODY, "description": "고친 설명"},
    )
    assert res2.status_code == 200
    assert client.get(f"/api/maps/{map_id}").json()["description"] == "고친 설명"

    # 생략은 미변경(형제 메모·조건과 같은 규약), ""는 명시적 지움 (critic:02)
    assert client.put(f"/api/maps/{map_id}/subprocess-designation", json=BODY).status_code == 200
    assert client.get(f"/api/maps/{map_id}").json()["description"] == "고친 설명"
    cleared = client.put(
        f"/api/maps/{map_id}/subprocess-designation", json={**BODY, "description": "  "}
    )
    assert cleared.json()["description"] == ""


def test_designate_roundtrips_io_item_forms(client: TestClient, enforce) -> None:
    """SP IO 항목별 데이터 폼 — sp_input/sp_output 줄과 1:1 정렬 왕복 (2026-08-20)."""
    map_id = seed_map("desig-io-forms", published=True)
    act_as(OWNER)
    res = client.put(
        f"/api/maps/{map_id}/subprocess-designation",
        json={**BODY, "input": "PR\n견적", "input_forms": "document", "output": "PO", "output_forms": "structured"},
    )
    assert res.status_code == 200
    detail = client.get(f"/api/maps/{map_id}").json()
    assert detail["sp_input_forms"] == "document"
    assert detail["sp_output_forms"] == "structured"


def test_designate_roundtrips_io_item_ids(client: TestClient, enforce) -> None:
    """SP IO 항목 id — 응답에 실려야 지정 모달이 재저장 때 기존 id를 승계할 수 있다 (io-linking §3)."""
    map_id = seed_map("desig-io-ids", published=True)
    act_as(OWNER)
    res = client.put(
        f"/api/maps/{map_id}/subprocess-designation",
        json={**BODY, "input": "PR\n견적", "input_ids": "itm_i1\nitm_i2", "output": "PO", "output_ids": "itm_o1"},
    )
    assert res.status_code == 200
    assert res.json()["sp_input_ids"] == "itm_i1\nitm_i2"
    detail = client.get(f"/api/maps/{map_id}").json()
    assert detail["sp_input_ids"] == "itm_i1\nitm_i2"
    assert detail["sp_output_ids"] == "itm_o1"


def test_designate_requires_published_version(client: TestClient, enforce) -> None:
    map_id = seed_map("desig-draft-only", published=False)
    act_as(OWNER)
    res = client.put(f"/api/maps/{map_id}/subprocess-designation", json=BODY)
    assert res.status_code == 409


def test_designate_requires_owner(client: TestClient, enforce) -> None:
    map_id = seed_map("desig-not-owner", published=True)
    act_as(OTHER)  # 권한행 없는 사용자
    res = client.put(f"/api/maps/{map_id}/subprocess-designation", json=BODY)
    assert res.status_code == 403


def test_designate_department_required(client: TestClient, enforce) -> None:
    map_id = seed_map("desig-no-dept", published=True)
    act_as(OWNER)
    res = client.put(
        f"/api/maps/{map_id}/subprocess-designation", json={"department": "  "}
    )
    assert res.status_code == 422


def test_attr_edit_keeps_designated_at(client: TestClient, enforce) -> None:
    map_id = seed_map("desig-edit", published=True)
    act_as(OWNER)
    first = client.put(f"/api/maps/{map_id}/subprocess-designation", json=BODY).json()
    second = client.put(
        f"/api/maps/{map_id}/subprocess-designation", json={**BODY, "system": "ERP"}
    ).json()
    assert second["sp_designated_at"] == first["sp_designated_at"]  # 지정 중 수정은 유지
    assert second["sp_system"] == "ERP"


def test_library_lists_only_designated(client: TestClient, enforce) -> None:
    designated = seed_map("lib-designated", published=True)
    plain = seed_map("lib-plain", published=True)  # 미지정 — 목록 제외 기대
    act_as(OWNER)
    client.put(f"/api/maps/{designated}/subprocess-designation", json=BODY)
    rows = client.get("/api/library/processes").json()
    ids = [r["map_id"] for r in rows]
    assert designated in ids
    assert plain not in ids
    mine = next(r for r in rows if r["map_id"] == designated)
    assert mine["department"] == "Sales"  # 피커 행 부서 칩 소스
    assert mine["assignee"] == "Kim"


def test_library_rows_expose_assignee_role(client: TestClient, enforce) -> None:
    """라이브러리 행 assignee_role — 지정 맵은 값, 미지정 맵은 "" (마스킹, 2026-09-12)."""
    designated = seed_map("lib-role-designated", published=True)
    plain = seed_map("lib-role-plain", published=True)  # 미지정 — "" 기대
    act_as(OWNER)
    client.put(
        f"/api/maps/{designated}/subprocess-designation",
        json={**BODY, "assignee_role": "Reviewer"},
    )
    rows = client.get("/api/library/processes", params={"include_undesignated": True}).json()
    by_id = {r["map_id"]: r for r in rows}
    assert by_id[designated]["assignee_role"] == "Reviewer"
    assert by_id[plain]["assignee_role"] == ""


def test_library_excludes_soft_deleted(client: TestClient, enforce) -> None:
    map_id = seed_map("lib-deleted", published=True)
    act_as(OWNER)
    client.put(f"/api/maps/{map_id}/subprocess-designation", json=BODY)
    client.delete(f"/api/maps/{map_id}")  # soft-delete (owner)
    rows = client.get("/api/library/processes").json()
    assert map_id not in [r["map_id"] for r in rows]


def test_graph_includes_subprocess_refs(client: TestClient, enforce) -> None:
    target = seed_map("refs-target", published=True)
    act_as(OWNER)
    client.put(f"/api/maps/{target}/subprocess-designation", json=BODY)
    _host_map, host_version = seed_host_with_subprocess_node(target, "desig-sp1")
    act_as(SYSADMIN)
    g = client.get(f"/api/versions/{host_version}/graph").json()
    ref = g["subprocess_refs"][str(target)]
    assert ref["designated"] is True
    assert ref["name"] == "refs-target"  # 링크맵 현재 이름을 라이브로 동봉
    assert ref["department"] == "Sales"
    assert ref["assignee"] == "Kim"
    # 에디터 루트 로드 경로(/graph/all)에도 동일 동봉
    full = client.get(f"/api/versions/{host_version}/graph/all").json()
    assert full["subprocess_refs"][str(target)]["designated"] is True


def test_subprocess_ref_name_follows_map_rename(client: TestClient, enforce) -> None:
    # subprocess 노드 라벨은 링크맵 현재 이름을 라이브로 따른다 — 맵 개명이 참조에 즉시 반영(노드 title 스냅샷은 불변).
    target = seed_map("ref-name-before", published=True)
    act_as(OWNER)
    client.put(f"/api/maps/{target}/subprocess-designation", json=BODY)
    _host, host_version = seed_host_with_subprocess_node(target, "name-sp1")
    act_as(SYSADMIN)
    g = client.get(f"/api/versions/{host_version}/graph").json()
    assert g["subprocess_refs"][str(target)]["name"] == "ref-name-before"
    # 링크맵 개명 → 참조 name 라이브 갱신
    act_as(OWNER)
    assert client.patch(f"/api/maps/{target}", json={"name": "ref-name-after"}).status_code == 200
    act_as(SYSADMIN)
    g2 = client.get(f"/api/versions/{host_version}/graph").json()
    assert g2["subprocess_refs"][str(target)]["name"] == "ref-name-after"


def test_refs_undesignated_and_resolved_locked(client: TestClient, enforce) -> None:
    # 미지정 링크 대상 — refs designated=False, resolved는 권한 최상위(sysadmin)여도 잠금
    target = seed_map("refs-undesig", published=True)
    _host_map, host_version = seed_host_with_subprocess_node(target, "desig-sp2")
    act_as(SYSADMIN)
    g = client.get(f"/api/versions/{host_version}/graph").json()
    assert g["subprocess_refs"][str(target)]["designated"] is False
    resolved = client.get(f"/api/library/processes/{target}/resolved").json()
    assert resolved["locked"] is True
    assert resolved["nodes"] == []


def test_undesignate_keeps_attrs_and_is_idempotent(client: TestClient, enforce) -> None:
    map_id = seed_map("desig-undo", published=True)
    act_as(OWNER)
    client.put(f"/api/maps/{map_id}/subprocess-designation", json=BODY)
    res = client.delete(f"/api/maps/{map_id}/subprocess-designation")
    assert res.status_code == 200
    data = res.json()
    assert data["sp_designated_at"] is None
    assert data["sp_department"] == "Sales"  # 어트리뷰트는 유지 → 재지정 프리필
    # 멱등 — 이미 미지정이어도 200
    assert client.delete(f"/api/maps/{map_id}/subprocess-designation").status_code == 200


def test_designate_saves_url_and_label(client: TestClient, enforce) -> None:
    map_id = seed_map("desig-url", published=True)
    act_as(OWNER)
    res = client.put(
        f"/api/maps/{map_id}/subprocess-designation",
        json={**BODY, "url": "https://wms.example.com/inbound", "url_label": "WMS"},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["sp_url"] == "https://wms.example.com/inbound"
    assert data["sp_url_label"] == "WMS"


def test_designate_label_without_url_dropped(client: TestClient, enforce) -> None:
    # url이 비면 서버 validator가 라벨을 소거한다(캐스케이드)
    map_id = seed_map("desig-orphan-label", published=True)
    act_as(OWNER)
    res = client.put(
        f"/api/maps/{map_id}/subprocess-designation",
        json={**BODY, "url_label": "orphan"},
    )
    assert res.status_code == 200
    assert res.json()["sp_url_label"] == ""


def test_refs_include_url_and_label(client: TestClient, enforce) -> None:
    target = seed_map("refs-url", published=True)
    act_as(OWNER)
    client.put(
        f"/api/maps/{target}/subprocess-designation",
        json={**BODY, "url": "https://wms.example.com/x", "url_label": "WMS"},
    )
    _host_map, host_version = seed_host_with_subprocess_node(target, "desig-sp-url")
    act_as(SYSADMIN)
    g = client.get(f"/api/versions/{host_version}/graph").json()
    ref = g["subprocess_refs"][str(target)]
    assert ref["url"] == "https://wms.example.com/x"
    assert ref["url_label"] == "WMS"


def test_refs_include_description(client: TestClient, enforce) -> None:
    # Task 3.1에서 추가된 sp_description이 라이브 참조 경로에도 동봉되는지 (get_subprocess_refs)
    target = seed_map("refs-description", published=True)
    act_as(OWNER)
    client.put(
        f"/api/maps/{target}/subprocess-designation",
        json={**BODY, "description": "설명 텍스트"},
    )
    _host_map, host_version = seed_host_with_subprocess_node(target, "desig-sp-desc")
    act_as(SYSADMIN)
    g = client.get(f"/api/versions/{host_version}/graph").json()
    assert g["subprocess_refs"][str(target)]["sp_description"] == "설명 텍스트"


def test_first_designation_notifies_owner_and_approvers(client: TestClient, enforce) -> None:
    map_id = seed_map("desig-notify", published=True, owner="desig.notify.owner")
    seed_active_employee("desig.notify.appr")
    seed_approver(map_id, "desig.notify.appr")
    act_as(SYSADMIN)  # actor는 오너·승인자가 아님 — 제외 대상 없음
    res = client.put(f"/api/maps/{map_id}/subprocess-designation", json=BODY)
    assert res.status_code == 200

    act_as("desig.notify.owner")
    owner_notifs = [
        n
        for n in client.get("/api/notifications?unread_only=true").json()
        if n["type"] == "subprocess_registered" and n["map_id"] == map_id
    ]
    assert len(owner_notifs) == 1

    act_as("desig.notify.appr")
    appr_notifs = [
        n
        for n in client.get("/api/notifications?unread_only=true").json()
        if n["type"] == "subprocess_registered" and n["map_id"] == map_id
    ]
    assert len(appr_notifs) == 1

    # 재지정(속성 편집) — 추가 알림 없음
    act_as(SYSADMIN)
    client.put(f"/api/maps/{map_id}/subprocess-designation", json={**BODY, "system": "ERP"})

    act_as("desig.notify.owner")
    owner_notifs_after = [
        n
        for n in client.get("/api/notifications?unread_only=true").json()
        if n["type"] == "subprocess_registered" and n["map_id"] == map_id
    ]
    assert len(owner_notifs_after) == 1


def test_first_designation_excludes_acting_owner(client: TestClient, enforce) -> None:
    # actor == owner면 오너 본인은 알림에서 제외되고, 승인자만 받는다.
    map_id = seed_map("desig-notify-self", published=True, owner="desig.notify.owner2")
    seed_active_employee("desig.notify.appr2")
    seed_approver(map_id, "desig.notify.appr2")
    act_as("desig.notify.owner2")
    res = client.put(f"/api/maps/{map_id}/subprocess-designation", json=BODY)
    assert res.status_code == 200

    owner_notifs = [
        n
        for n in client.get("/api/notifications?unread_only=true").json()
        if n["type"] == "subprocess_registered" and n["map_id"] == map_id
    ]
    assert len(owner_notifs) == 0  # 본인이 지정한 경우 본인은 수신 대상에서 제외

    act_as("desig.notify.appr2")
    appr_notifs = [
        n
        for n in client.get("/api/notifications?unread_only=true").json()
        if n["type"] == "subprocess_registered" and n["map_id"] == map_id
    ]
    assert len(appr_notifs) == 1


def test_designate_carries_touch_time(client: TestClient, enforce) -> None:
    """7번째 파라미터 touch_time — 지정 페이로드로 저장·정규화 (design 2026-08-19 §2)."""
    map_id = seed_map("desig-touch-time", published=True)
    act_as(OWNER)
    res = client.put(
        f"/api/maps/{map_id}/subprocess-designation",
        json={**BODY, "touch_time": "0.90"},  # 90분 이월 → 1.30
    )
    assert res.status_code == 200
    assert res.json()["sp_touch_time"] == "1.30"


def test_process_fields_patch_partial_and_gmp_validation(client: TestClient, enforce) -> None:
    """PATCH /maps/{id}/process-fields — SP 지정 없이도 검토 편집, 부분 갱신 (design 2026-08-19 §5)."""
    map_id = seed_map("proc-fields", published=False)  # 게시본 불필요 — 지정 엔드포인트와 다른 계약
    act_as(OWNER)
    res = client.patch(
        f"/api/maps/{map_id}/process-fields",
        json={"gmp": "direct", "start_condition": "주기 도래", "touch_time": "0.30"},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["sp_gmp"] == "direct"
    assert data["sp_start_condition"] == "주기 도래"
    assert data["sp_touch_time"] == "0.30"

    # 부분 갱신 — 언급 없는 필드는 유지, 빈 문자열은 소거(NULL)
    res2 = client.patch(
        f"/api/maps/{map_id}/process-fields",
        json={"end_condition": "목록 완성", "start_condition": ""},
    )
    assert res2.status_code == 200
    data2 = res2.json()
    assert data2["sp_gmp"] == "direct"  # 유지
    assert data2["sp_end_condition"] == "목록 완성"
    assert data2["sp_start_condition"] is None  # 소거

    # gmp 3값 유효성 — 그 외는 422
    assert client.patch(
        f"/api/maps/{map_id}/process-fields", json={"gmp": "sometimes"}
    ).status_code == 422


def test_process_fields_requires_owner(client: TestClient, enforce) -> None:
    map_id = seed_map("proc-fields-guard", published=False)
    act_as(OTHER)
    res = client.patch(f"/api/maps/{map_id}/process-fields", json={"gmp": "direct"})
    assert res.status_code == 403


@pytest.fixture
def system_catalog() -> Iterator[None]:
    """시스템 관리 목록 시드(SAP ERP·별칭 sap) — 테스트 후 비워 다른 테스트의 빈 목록 가정을 지킨다."""
    from app.app_settings import SYSTEMS_KEY, set_managed_entries

    async def _set(entries: list[object]) -> None:
        async with SessionLocal() as session:
            await set_managed_entries(session, SYSTEMS_KEY, entries, SYSADMIN)
            await session.commit()

    asyncio.run(_set([{"value": "SAP ERP", "aliases": ["sap"]}]))
    yield
    asyncio.run(_set([]))


def test_process_fields_system_commits_through_catalog(
    client: TestClient, enforce, system_catalog
) -> None:
    """설정 SP 타일 시스템 PATCH도 commit_system 규칙 — 별칭→정식, 미일치→입력 그대로 (critic:01, 2026-12-14)."""
    map_id = seed_map("proc-fields-system", published=False)
    act_as(OWNER)
    url = f"/api/maps/{map_id}/process-fields"

    assert client.patch(url, json={"system": " sap "}).json()["sp_system"] == "SAP ERP"
    assert client.patch(url, json={"system": " Legacy ledger "}).json()["sp_system"] == "Legacy ledger"
    assert client.patch(url, json={"system": "other"}).json()["sp_system"] == "Other"
    assert client.patch(url, json={"system": ""}).json()["sp_system"] is None


def test_designate_system_commits_through_catalog(client: TestClient, enforce, system_catalog) -> None:
    """지정 모달 PUT도 PATCH와 같은 commit_system 규칙 — 별칭→정식, 공백 trim, 빈값→NULL."""
    map_id = seed_map("desig-system-commit", published=True)
    act_as(OWNER)
    url = f"/api/maps/{map_id}/subprocess-designation"

    assert client.put(url, json={**BODY, "system": " sap "}).json()["sp_system"] == "SAP ERP"
    assert client.put(url, json={**BODY, "system": "  Legacy ledger "}).json()["sp_system"] == "Legacy ledger"
    assert client.put(url, json={**BODY, "system": "  "}).json()["sp_system"] is None
