"""재임포트 거버넌스 확인 적용 — dry-run이 주관 부서 차이를 내고, apply는 체크한 것만 교체.

오너·승인자는 AI 캠페인 문서에 없어 2026-12-14 PwC 임포트 다이어트로 빠졌다(파일에 있어도 미지 키).
설계: 2026-09-03-import-governance-review-design.md §3·§4 (git history).
"""

from fastapi.testclient import TestClient

from tests.test_consultant_interview import _interview
from tests.test_interview_import_api import _map_row, _run


def _delivery(code: str, *, department: str | None) -> dict:
    data = _interview()
    row = data["rows"][0]
    row["taskId"] = code
    row["department"] = department
    return data


def _post(client: TestClient, data: dict, *, apply: bool, decisions: list[dict] | None = None):
    body = {"files": [{"name": f"{data['rows'][0]['taskId']}.json", "content": data}],
            "apply": apply, "label": "gov"}
    if decisions is not None:
        body["decisions"] = decisions
    return client.post("/api/categories/import-interview", json=body)


def _approvers(map_id: int) -> list[str]:
    from sqlalchemy import select

    from app.db import SessionLocal
    from app.models import MapApprover

    async def _load():
        async with SessionLocal() as session:
            return sorted((await session.scalars(
                select(MapApprover.user_id).where(MapApprover.map_id == map_id))).all())

    return _run(_load())


def _gov(body: dict, field: str) -> dict | None:
    return next((g for g in body["governance"] if g["field"] == field), None)


def test_dry_run_lists_department_diff_without_writing(client: TestClient) -> None:
    code = "task-gov-0001"
    assert _post(client, _delivery(code, department=None), apply=True).status_code == 200
    body = _post(client, _delivery(code, department="QA/Calibration"), apply=False).json()
    dept = _gov(body, "department")
    assert dept == {"code": code, "name": "교정 준비", "field": "department",
                    "current": "", "delivered": "QA/Calibration", "applied": False}
    assert _map_row(code).owning_department is None


def test_apply_without_decisions_keeps_current_even_when_pending(client: TestClient) -> None:
    code = "task-gov-0002"
    assert _post(client, _delivery(code, department=None), apply=True).status_code == 200
    m = _map_row(code)
    assert m.consultant_owner_pending is True
    importer = m.owner_id

    body = _post(client, _delivery(code, department="QA/Calibration"), apply=True).json()
    assert body["applied"] is True
    assert {g["field"] for g in body["governance"] if g["code"] == code} == {"department"}
    assert all(g["applied"] is False for g in body["governance"])
    m2 = _map_row(code)
    assert m2.owner_id == importer and m2.consultant_owner_pending is True
    assert m2.owning_department is None


def test_apply_with_department_decision_leaves_owner_and_approvers(client: TestClient) -> None:
    code = "task-gov-0004"
    assert _post(client, _delivery(code, department=None), apply=True).status_code == 200
    importer = _map_row(code).owner_id
    data = _delivery(code, department="QA/Calibration")
    data["rows"][0].update({"owner": "a", "approvers": ["boss"]})  # 옛 PwC 키 — 미지 키로 무시된다
    body = _post(client, data, apply=True, decisions=[{"code": code, "field": "department"}]).json()
    dept = _gov(body, "department")
    assert dept["current"] == "" and dept["delivered"] == "QA/Calibration" and dept["applied"] is True
    assert any("registered as delivered" in r["detail"] for r in body["rows"] if r["action"] == "warning")
    assert any("unknown key 'owner'" in i["message"] for i in body["files"][0]["issues"])
    m = _map_row(code)
    assert m.owning_department == "QA/Calibration"
    assert m.owner_id == importer and m.consultant_owner_pending is True
    assert _approvers(m.id) == []


def test_unknown_decision_is_422_and_writes_nothing(client: TestClient) -> None:
    code = "task-gov-0005"
    assert _post(client, _delivery(code, department=None), apply=True).status_code == 200
    resp = _post(client, _delivery(code, department="QA/Calibration"),
                 apply=True, decisions=[{"code": "task-nope", "field": "department"}])
    assert resp.status_code == 422
    assert "unknown governance decision task-nope/department" in resp.json()["detail"]
    assert _map_row(code).owning_department is None
    # 오너·승인자·임포트 노트 결정은 더 없다 — 스키마가 거절한다
    for retired in ("owner", "notes"):
        resp = _post(client, _delivery(code, department=None),
                     apply=True, decisions=[{"code": code, "field": retired}])
        assert resp.status_code == 422, retired


def test_empty_delivered_values_are_not_diffs(client: TestClient) -> None:
    code = "task-gov-0006"
    assert _post(client, _delivery(code, department=None), apply=True).status_code == 200
    body = _post(client, _delivery(code, department=None), apply=False).json()
    assert body["governance"] == []


def test_map_detail_exposes_owner_pending_flag(client: TestClient) -> None:
    code = "task-gov-0007"
    assert _post(client, _delivery(code, department=None), apply=True).status_code == 200
    m = _map_row(code)
    body = client.get(f"/api/maps/{m.id}").json()
    assert body["consultant_owner_pending"] is True
