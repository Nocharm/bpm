"""재임포트 거버넌스 확인 적용 — dry-run이 주관 부서·임포트 노트 차이를 내고, apply는 체크한 것만 교체.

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
                    "current": "", "delivered": "QA/Calibration", "applied": False, "default_checked": False,
                    "note_changes": []}  # note_changes는 field="notes" 전용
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
    # 오너·승인자 결정은 더 없다 — 스키마가 거절한다
    resp = _post(client, _delivery(code, department=None),
                 apply=True, decisions=[{"code": code, "field": "owner"}])
    assert resp.status_code == 422


def test_empty_delivered_values_are_not_diffs(client: TestClient) -> None:
    code = "task-gov-0006"
    assert _post(client, _delivery(code, department=None), apply=True).status_code == 200
    body = _post(client, _delivery(code, department=None), apply=False).json()
    # notes 행은 임포트 노트 내용이 바뀐 스코프에만 뜬다 — 부서 차이는 없어야 한다
    assert [g for g in body["governance"] if g["field"] != "notes"] == []


def _own_l5(data: dict, l5_code: str) -> dict:
    """L5 코드만 바꾼 전달 — 다른 시험의 L5 스코프 노트와 섞이지 않게."""
    old = data["l5"]["nodeCode"]
    for cat in data["framework"]["categories"]:
        if cat["code"] == old:
            cat["code"] = l5_code
    data["l5"]["nodeCode"] = l5_code
    return data


def _category_id(code: str) -> int:
    from sqlalchemy import select

    from app.db import SessionLocal
    from app.models import ProcessCategory

    async def _load():
        async with SessionLocal() as session:
            return await session.scalar(select(ProcessCategory.id).where(ProcessCategory.code == code))

    return _run(_load())


def test_reimport_notes_replace_is_a_decision(client: TestClient) -> None:
    """임포트 노트 차이 행은 **내용 비교가 1차** — 같으면 행 자체가 없고, 다를 때만 결정 대상이 된다.
    기본 체크는 사람 수정 여부로 갈리고(미수정=체크, 수정=해제), 체크 시 임포트 노트만 교체한다
    (사용자 노트 보존, design 2026-09-03 followups §3 + 사용자 결정 2026-09-09).
    AI 캠페인 문서가 싣는 노트는 L5 스코프(relations.entry.label)뿐이다(2026-12-14)."""
    l5 = "19-01-06-01-77"
    data = _own_l5(_delivery("task-gov-notes", department=None), l5)
    assert _post(client, data, apply=True).status_code == 200
    cid = _category_id(l5)

    def import_notes() -> list[dict]:
        notes = client.get(f"/api/categories/{cid}/notes").json()["notes"]
        return [n for n in notes if n["source"] == "consultant-import"]

    before = import_notes()
    assert [n["kind"] for n in before] == ["entry"]

    def notes_row_of(body: dict) -> dict | None:
        return next((g for g in body["governance"] if g["field"] == "notes" and g["code"] == l5), None)

    # 같은 전달 재임포트 → 내용이 같으니 차이 행을 안 낸다, 노트도 그대로
    body = _post(client, data, apply=True).json()
    assert notes_row_of(body) is None
    assert [n["id"] for n in import_notes()] == [n["id"] for n in before]

    # 본문이 바뀐 전달 → 차이 행 등장, 사람 수정이 없으니 기본 체크 + git diff식 요약이 실린다
    changed = _own_l5(_delivery("task-gov-notes", department=None), l5)
    changed["relations"]["entry"]["label"] = "교정 주기 도래 시 담당자가 직접 작업지시 생성"
    body = _post(client, changed, apply=False).json()
    notes_row = notes_row_of(body)
    assert notes_row["default_checked"] is True and notes_row["applied"] is False
    assert notes_row["current"] == "1 notes"
    assert [c["op"] for c in notes_row["note_changes"]] == ["changed"]
    assert "직접 작업지시" in notes_row["note_changes"][0]["text"]
    assert "자동 발생" in notes_row["note_changes"][0]["prev_text"]

    # 관리자가 임포트 노트를 고치고 사용자 노트도 하나 추가
    edited_id = before[0]["id"]
    assert client.patch(f"/api/categories/{cid}/notes/{edited_id}", json={"text": "고침"}).status_code == 200
    user_note = client.post(f"/api/categories/{cid}/notes", json={"kind": "note", "text": "내 메모"}).json()
    body = _post(client, data, apply=False).json()
    notes_row = notes_row_of(body)
    assert notes_row["default_checked"] is False and "1 edited" in notes_row["current"]

    # 체크하고 apply → 임포트 노트 교체(고친 것 소멸), 사용자 노트 보존
    body = _post(client, data, apply=True, decisions=[{"code": l5, "field": "notes"}]).json()
    assert notes_row_of(body)["applied"] is True
    after = client.get(f"/api/categories/{cid}/notes").json()["notes"]
    assert edited_id not in [n["id"] for n in after]
    assert user_note["id"] in [n["id"] for n in after]
    assert sum(1 for n in after if n["source"] == "consultant-import") == 1


def test_map_detail_exposes_owner_pending_flag(client: TestClient) -> None:
    code = "task-gov-0007"
    assert _post(client, _delivery(code, department=None), apply=True).status_code == 200
    m = _map_row(code)
    body = client.get(f"/api/maps/{m.id}").json()
    assert body["consultant_owner_pending"] is True
