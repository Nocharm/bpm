"""AI 응답 정규화·재시도 되먹임 — 실모델 편차(kind 표기·라벨 suggested·문자열 actions)가 스키마를 통과한다."""

import asyncio

import pytest

from app import ai_client
from app.framework_interview.ai import ask_schema
from app.framework_interview.contracts import PlanOut, QuestionnaireOut, RelationsOut, RowOut
from app.framework_interview.assemble import finalize_row_output
from app.framework_interview.normalize import (
    align_relations_to_plan, normalize_canvas, normalize_plan, normalize_questionnaire, normalize_relations, normalize_row,
)
from app.interview.orchestrator import TurnError


def test_questionnaire_synonyms_labels_and_missing_ids() -> None:
    raw = {"questions": [
        {"type": "checkbox", "category": "steps", "question": "활동을 고르세요",
         "choices": ["요청 확인", "완결성 판정", {"value": "reg", "text": "접수 등록"}],
         "default": ["요청 확인", "reg"]},
        {"kind": "radio", "maps_to": "role", "text": "역할", "options": [{"label": "담당자"}, {"label": "관리자"}], "suggested": "담당자"},
        {"kind": "free", "maps_to": "trigger", "text": "시작 조건", "suggested": ["요청서", "도착"]},
        {"kind": "single", "maps_to": "systems", "text": "보기 하나뿐", "options": ["ERP"], "suggested": "ERP"},
    ]}
    out = normalize_questionnaire(raw)
    q1, q2, q3, q4 = out["questions"]
    # 4문항이라 min 3 완화 스키마를 통과해야 한다
    QuestionnaireOut.model_validate(out)
    assert q1["kind"] == "ordered" and q1["maps_to"] == "activities"  # activities 객관식은 ordered로 승격
    assert [o["id"] for o in q1["options"]] == ["o1", "o2", "reg"]
    assert q1["suggested"] == ["o1", "reg"]
    assert q2["kind"] == "single" and q2["suggested"] == ["o1"]
    assert q3["kind"] == "text" and q3["suggested"] == "요청서, 도착" and q3["maps_to"] == "conditions"
    assert q4["kind"] == "text"  # 보기 1개는 객관식이 될 수 없다
    assert [q["id"] for q in out["questions"]] == ["q1", "q2", "q3", "q4"]


def test_row_string_actions_and_label_edges() -> None:
    raw = {"name": "요청 접수", "role": "담당자", "fields": {"start": "요청서 도착", "inputs": ["요청서"], "unknown": "x"},
           "steps": ["요청 확인", {"label": "완결성 판정", "type": "branch"}, {"name": "접수 등록", "seq": "3"}],
           "relations": [{"from": "요청 확인", "to": "완결성 판정"}, {"src": 2, "dst": 3, "kind": "conditional", "gateway": "Exclusive", "condition": "완결"},
                         {"src": 2, "dst": "없는 활동", "kind": "loop"}]}
    row = normalize_row(raw)
    RowOut.model_validate(row)
    assert row["l6"] == "요청 접수" and row["ownerRole"] == "담당자"
    assert row["fields"] == {"start_condition": "요청서 도착", "input_data": "요청서"}
    assert [(a["seq"], a["kind"]) for a in row["actions"]] == [(1, "action"), (2, "decision"), (3, "action")]
    assert row["relations"]["edges"] == [
        {"src": 1, "dst": 2, "kind": "seq"},
        {"src": 2, "dst": 3, "kind": "branch", "gateway": "exclusive", "condition": "완결"},
    ]


def test_relations_resolve_names_and_drop_unknown() -> None:
    known = {"c-01": "요청 접수", "c-02": "검토 승인"}
    out = normalize_relations({"entry": "요청 접수", "edges": [
        {"from": "요청 접수", "to": "c-02", "type": "sequence"}, {"src": "c-02", "dst": "c-99"},
    ]}, known)
    RelationsOut.model_validate(out)
    assert out["entry"]["taskId"] == "c-01" and out["entry"]["triggerType"] == "manual"
    assert out["edges"] == [{"src": "c-01", "dst": "c-02", "kind": "seq"}]
    fallback = normalize_relations({"edges": []}, known)
    assert fallback["entry"]["taskId"] == "c-01"


def test_align_relations_to_plan_enforces_predecessors_entry_and_loops() -> None:
    """계획의 선행 쌍은 엣지로 보강, 진입점은 첫 단계 카드, 뒤→앞 엣지는 loop (2026-09-28)."""
    plan = [
        {"name": "접수", "task_id": "t1", "depends_on": []},
        {"name": "검토", "task_id": "t2", "depends_on": ["접수"]},
        {"name": "증빙", "task_id": "t3", "depends_on": ["접수"]},
        {"name": "통보", "task_id": "t4", "depends_on": ["검토", "증빙"]},
    ]
    proposed = {
        "entry": {"taskId": "t4", "triggerType": "manual", "label": ""},
        "edges": [
            {"src": "t1", "dst": "t2", "kind": "seq"},
            {"src": "t4", "dst": "t1", "kind": "seq", "gateway": "exclusive", "condition": "반려"},
        ],
    }
    out = align_relations_to_plan(proposed, plan)
    assert out["entry"]["taskId"] == "t1"
    pairs = {(e["src"], e["dst"]): e for e in out["edges"]}
    assert set(pairs) == {("t1", "t2"), ("t4", "t1"), ("t1", "t3"), ("t2", "t4"), ("t3", "t4")}
    assert pairs[("t4", "t1")]["kind"] == "loop" and "gateway" not in pairs[("t4", "t1")]
    assert pairs[("t4", "t1")]["condition"] == "반려"  # 라벨은 남긴다
    # task_id 없는 계획(잠금 전)은 손대지 않는다
    assert align_relations_to_plan(proposed, [{"name": "x", "depends_on": []}]) == proposed


def test_align_relations_to_plan_never_picks_an_external_entry() -> None:
    """외부 참조(다른 L5의 L6)가 첫 단계에 있어도 진입점은 내부 카드 (2026-09-29)."""
    plan = [
        {"name": "타 L5 접수", "task_id": "ext-1", "depends_on": [], "mode": "external",
         "external": {"ref_id": "ext-1", "l5_code": "20-01", "l5_label": "타 L5", "l6": "타 L5 접수", "map_id": None}},
        {"name": "검토", "task_id": "t2", "depends_on": ["타 L5 접수"]},
    ]
    proposed = {"entry": {"taskId": "ext-1", "triggerType": "manual", "label": ""}, "edges": []}
    out = align_relations_to_plan(proposed, plan)
    assert out["entry"]["taskId"] == "t2"
    assert out["edges"] == [{"src": "ext-1", "dst": "t2", "kind": "seq"}]


def test_plan_accepts_titles_and_dedupes() -> None:
    out = normalize_plan({"items": [{"title": "요청 접수", "role": "담당자"}, "검토 승인", {"name": "요청 접수"}]})
    PlanOut.model_validate(out)
    assert [c["name"] for c in out["cards"]] == ["요청 접수", "검토 승인"]
    assert out["cards"][0]["owner_role"] == "담당자"


def test_plan_keeps_existing_code() -> None:
    """AI가 돌려준 기존 맵 코드를 지킨다 — 버리면 병합이 이름 일치로만 묶어 중복 L6가 생긴다."""
    out = normalize_plan({"cards": [
        {"name": "요청접수 처리", "existing_code": "L5-01"},
        {"name": "검토", "existingCode": "L5-02"},
        {"name": "발주", "code": "L5-03"},
        {"name": "신규", "existing_code": ""},
    ]})
    PlanOut.model_validate(out)
    assert [c["existing_code"] for c in out["cards"]] == ["L5-01", "L5-02", "L5-03", None]
    assert all("mode" not in c for c in out["cards"])  # keep/new 판정은 merge_existing_cards 몫


def test_plan_blanks_role_that_copies_the_department() -> None:
    """역할이 부서명과 같으면 역할을 비운다 — 역할은 사람의 롤(사용자 지적 2026-09-28)."""
    out = normalize_plan({"cards": [
        {"name": "투자 검토", "owner_role": "재무팀", "department": "재무팀"},
        {"name": "발주", "owner_role": "구매 담당자", "department": "구매팀"},
    ]})
    assert [c["owner_role"] for c in out["cards"]] == ["", "구매 담당자"]


def test_ask_schema_retries_empty_reply_with_low_reasoning(monkeypatch) -> None:
    """빈 응답(사고가 예산을 다 씀)은 되먹이지 않고 같은 메시지로 사고를 최소로 줄여 다시 부른다 (2026-09-28)."""
    replies = ["", '{"cards": [{"name": "A"}]}']
    calls: list[tuple[int, object]] = []

    async def _call(messages, model=None, *, reasoning=None, max_tokens=None):
        calls.append((len(messages), reasoning))
        return ai_client.AiReply(content=replies.pop(0), prompt_tokens=1, completion_tokens=1)

    monkeypatch.setattr(ai_client, "call_ai", _call)
    out = asyncio.run(ask_schema([{"role": "user", "content": "go"}], PlanOut, normalizer=normalize_plan, reasoning="high"))
    assert [c["name"] for c in out.model_dump()["cards"]] == ["A"]
    assert calls == [(1, "high"), (1, "low")]  # 두 번째 호출은 메시지 그대로, 사고만 최소로


def test_ask_schema_feeds_back_validation_errors(monkeypatch) -> None:
    replies = ['```json\n{"cards": []}\n```', '{"cards": [{"name": "A"}]}']
    seen: list[list[dict]] = []

    async def _call(messages, model=None, *, reasoning=None, max_tokens=None):
        seen.append(messages)
        return ai_client.AiReply(content=replies.pop(0), prompt_tokens=1, completion_tokens=1)

    monkeypatch.setattr(ai_client, "call_ai", _call)
    out = asyncio.run(ask_schema([{"role": "user", "content": "go"}], PlanOut, normalizer=normalize_plan))
    assert [c.name for c in out.cards] == ["A"]
    assert len(seen) == 2
    feedback = seen[1][-1]["content"]
    assert "cards" in feedback and "형식 오류" in feedback


def test_ask_schema_gives_up_with_reason(monkeypatch) -> None:
    async def _call(messages, model=None, *, reasoning=None, max_tokens=None):
        return ai_client.AiReply(content="not json at all", prompt_tokens=1, completion_tokens=1)

    monkeypatch.setattr(ai_client, "call_ai", _call)
    try:
        asyncio.run(ask_schema([{"role": "user", "content": "go"}], PlanOut, normalizer=normalize_plan, attempts=2))
    except TurnError as exc:
        assert "invalid response" in str(exc) and "invalid JSON" in str(exc)
    else:
        raise AssertionError("expected TurnError")


def test_normalize_questionnaire_fills_section_from_maps_to() -> None:
    raw = {"questions": [
        {"id": "q1", "kind": "ordered", "maps_to": "activities", "text": "활동", "options": [{"id": "a", "label": "A"}, {"id": "b", "label": "B"}], "suggested": ["a"]},
        {"id": "q2", "kind": "single", "maps_to": "roles", "text": "역할", "options": [{"id": "r", "label": "R"}, {"id": "s", "label": "S"}], "suggested": ["r"], "section": "weird"},
        {"id": "q3", "kind": "text", "maps_to": "io", "text": "입력", "options": [], "suggested": "x", "section": "exceptions"},
    ]}
    out = normalize_questionnaire(raw)
    sections = {q["id"]: q["section"] for q in out["questions"]}
    assert sections == {"q1": "activities", "q2": "basic", "q3": "exceptions"}  # 명시 값은 존중, 미지 값은 basic, 누락은 maps_to로


def test_normalize_row_splits_io_into_lists() -> None:
    raw = {"l6": "x", "actions": [
        {"seq": 1, "label": "A", "input": "요청서, 첨부 / 요청서", "output": ["확인 메모", " "]},
        {"seq": 2, "label": "B", "input": ["확인 메모"], "output": ""},
    ]}
    out = normalize_row(raw)
    assert out["actions"][0]["input"] == ["요청서", "첨부"]
    assert out["actions"][0]["output"] == ["확인 메모"]
    assert out["actions"][1]["input"] == ["확인 메모"]
    assert "output" not in out["actions"][1]


def test_normalize_row_keeps_minutes_aliases_and_parallel_gateway() -> None:
    """어댑터 _FIELD_KEYS와 같은 집합 — *_min은 분 정수로 남아야 sp_duration·sp_touch_time에 착지한다."""
    raw = {"l6": "x", "fields": {
        "total_time_min": 90, "touch_time_min": "30", "total_time": "반나절",
        "done_criterial": "보고서 발행", "annual_count": 120, "artifact_role": "품질 기록",
    }, "actions": [{"seq": 1, "label": "A"}, {"seq": 2, "label": "B"}, {"seq": 3, "label": "C"}],
        "relations": {"edges": [{"src": 1, "dst": 2, "kind": "branch", "gateway": "parallel"},
                                {"src": 1, "dst": 3, "kind": "branch", "gateway": "parallel"}]}}

    out = normalize_row(raw)

    RowOut.model_validate(out)
    assert out["fields"] == {
        "total_time_min": 90, "touch_time_min": 30, "total_time": "반나절",
        "done_criteria": "보고서 발행", "annual_count": "120", "artifact_role": "품질 기록",
    }
    assert {e["gateway"] for e in out["relations"]["edges"]} == {"parallel"}


def test_normalize_row_drops_minutes_that_are_not_whole_numbers() -> None:
    out = normalize_row({"fields": {"total_time_min": "1시간", "touch_time_min": -5}, "actions": []})
    assert out["fields"] == {}


@pytest.mark.parametrize(("raw", "expected"), [
    ("direct", "direct"), ("GMP Direct", "direct"), ("GMP 간접", "indirect"), ("Non-GMP", "non_gmp"), ("비GMP", "non_gmp"),
    # 직접인지 간접인지 못 가르는 말은 비운다
    ("GMP 대상", None), ("GMP 직접 또는 간접", None), (True, None), ("", None),
])
def test_normalize_row_keeps_only_a_clear_gmp_class(raw: object, expected: str | None) -> None:
    out = normalize_row({"fields": {"gmp": raw}, "actions": []})
    assert out["fields"].get("gmp") == expected


def test_normalize_row_joins_field_io_lists_with_newlines() -> None:
    """fields.input_data/output_data 배열은 어댑터 _join_multi처럼 개행으로 — 쉼표면 sp_input 여러 줄이 한 줄로 뭉개진다."""
    out = normalize_row({"fields": {"input_data": ["요청서", " ", "첨부"], "output_data": "보고서\n사본"}, "actions": []})
    assert out["fields"] == {"input_data": "요청서\n첨부", "output_data": "보고서\n사본"}


def test_finalize_row_output_inherits_parallel_but_not_screen_quote() -> None:
    """병행 갈래 표시는 이전 행에서 잇고(seq가 밀려도 label로 맞춘다), 옛 PwC 키 screen/quote는 다시 보내지 않는다
    (PwC 임포트 다이어트 2026-12-14)."""
    previous = {
        "actions": [
            {"seq": 1, "label": "접수", "screen": "접수 화면", "quote": "먼저 받는다"},
            {"seq": 2, "label": "검토"}, {"seq": 3, "label": "보관"},
        ],
        "relations": {"edges": [
            {"src": 1, "dst": 2, "kind": "branch", "gateway": "parallel"},
            {"src": 1, "dst": 3, "kind": "branch", "gateway": "parallel"},
        ]},
    }
    out = RowOut.model_validate({
        "l6": "x", "actions": [
            {"seq": 1, "label": "사전 확인"}, {"seq": 2, "label": "접수", "rule": "새 규칙"},
            {"seq": 3, "label": "검토"}, {"seq": 4, "label": "보관"},
        ],
        "relations": {"edges": [
            {"src": 1, "dst": 2, "kind": "seq"},
            {"src": 2, "dst": 3, "kind": "branch"},
            {"src": 2, "dst": 4, "kind": "branch", "gateway": "exclusive", "condition": "바뀜"},
        ]},
    })

    row = finalize_row_output(out, {}, previous)

    assert all("screen" not in a and "quote" not in a for a in row["actions"])
    gateways = [e.get("gateway") for e in row["relations"]["edges"]]
    # 형제가 gateway를 적은 묶음은 잇지 않는다 — 모델이 그 출발의 분기 방식을 다시 정했다
    assert gateways == [None, None, "exclusive"]


# ── normalize_canvas (AI 피드백이 고친 캔버스) ──

BASE_CANVAS = {
    "nodes": [
        {"id": "__start__", "node_type": "start", "title": "Start", "task_id": None, "pos_x": 120.0, "pos_y": 200.0},
        {"id": "t1", "node_type": "subprocess", "title": "접수", "task_id": "t1", "pos_x": 360.0, "pos_y": 200.0},
        {"id": "t2", "node_type": "subprocess", "title": "검토", "task_id": "t2", "pos_x": 600.0, "pos_y": 200.0},
        {"id": "__end__", "node_type": "end", "title": "End", "task_id": None, "pos_x": 840.0, "pos_y": 200.0},
    ],
    "edges": [
        {"id": "__start__>t1", "source_node_id": "__start__", "target_node_id": "t1", "label": ""},
        {"id": "t1>t2", "source_node_id": "t1", "target_node_id": "t2", "label": "", "gateway": "parallel"},
        {"id": "t2>__end__", "source_node_id": "t2", "target_node_id": "__end__", "label": ""},
    ],
}
BASE_KNOWN = {"t1", "t2"}


def test_normalize_canvas_refills_dropped_nodes_and_keeps_base_coordinates() -> None:
    """모델이 t2·__end__를 빠뜨려도 base에서 되살린다 — 카드가 캔버스에서 증발하면 안 된다."""
    raw = {"nodes": [
        {"id": "__start__", "node_type": "start", "title": "Start", "task_id": None},
        {"id": "t1", "node_type": "decision", "title": "접수", "task_id": "zzz"},  # 종류·task_id 변경 시도
    ], "edges": [{"source_node_id": "__start__", "target_node_id": "t1", "label": ""}]}
    out = normalize_canvas(raw, BASE_CANVAS, BASE_KNOWN)
    by_id = {n["id"]: n for n in out["nodes"]}
    assert set(by_id) == {"__start__", "t1", "t2", "__end__"}
    assert by_id["t1"]["node_type"] == "subprocess" and by_id["t1"]["task_id"] == "t1"
    assert (by_id["t2"]["pos_x"], by_id["t2"]["pos_y"]) == (600.0, 200.0)  # 좌표는 base 값


def test_normalize_canvas_synthesizes_start_and_end_when_base_had_none() -> None:
    base = {"nodes": [BASE_CANVAS["nodes"][1]], "edges": []}
    out = normalize_canvas({"nodes": [], "edges": []}, base, BASE_KNOWN)
    assert {n["id"]: n["node_type"] for n in out["nodes"]} == {
        "t1": "subprocess", "__start__": "start", "__end__": "end"}


def test_normalize_canvas_rejects_new_nodes_that_are_not_branches() -> None:
    """새 노드는 `__branch__` 분기만 — 새 L6는 계획 단계에서만 태어난다."""
    raw = {"nodes": [
        *BASE_CANVAS["nodes"],
        {"id": "t9", "node_type": "subprocess", "title": "지어낸 업무", "task_id": "t9"},
        {"id": "__branch__t1", "node_type": "decision", "title": "접수 결과", "task_id": None},
    ], "edges": [
        {"source_node_id": "t1", "target_node_id": "__branch__t1", "label": ""},
        {"source_node_id": "__branch__t1", "target_node_id": "t9", "label": "신규"},
    ]}
    out = normalize_canvas(raw, BASE_CANVAS, BASE_KNOWN)
    ids = {n["id"] for n in out["nodes"]}
    assert "t9" not in ids and "__branch__t1" in ids
    # 버려진 노드를 가리키는 엣지도 같이 버린다
    assert {(e["source_node_id"], e["target_node_id"]) for e in out["edges"]} == {("t1", "__branch__t1")}


def test_normalize_canvas_drops_subprocess_with_unknown_task_id() -> None:
    """세션에 없는 task_id를 든 노드는 버린다 — 낡은 캔버스가 계속 422를 내지 않게."""
    out = normalize_canvas(BASE_CANVAS, BASE_CANVAS, {"t1"})
    assert {n["id"] for n in out["nodes"]} == {"__start__", "t1", "__end__"}
    assert {(e["source_node_id"], e["target_node_id"]) for e in out["edges"]} == {("__start__", "t1")}


def test_normalize_canvas_carries_base_gateway_when_the_model_omits_it() -> None:
    """라벨만 고치는 피드백이 전부 parallel인 팬아웃을 seq로 떨어뜨리면 안 된다."""
    raw = {"canvas": {"nodes": BASE_CANVAS["nodes"], "edges": [
        {"source_node_id": "t1", "target_node_id": "t2", "label": "동시 진행"},   # gateway 누락
        {"source_node_id": "t2", "target_node_id": "__end__", "label": "", "gateway": "weird"},
    ]}}
    out = normalize_canvas(raw, BASE_CANVAS, BASE_KNOWN)
    by_pair = {(e["source_node_id"], e["target_node_id"]): e for e in out["edges"]}
    assert by_pair[("t1", "t2")]["gateway"] == "parallel" and by_pair[("t1", "t2")]["label"] == "동시 진행"
    assert "gateway" not in by_pair[("t2", "__end__")]  # base에도 없고 모델 값도 미지 → 표시 없음


def test_finalize_row_output_drops_owner_and_fills_department_from_the_card() -> None:
    """드로잉·피드백 공통 마감 — 빈 부서는 카드 값으로 메운다(한쪽만 하면 피드백이 부서를 지운다)."""
    out = RowOut.model_validate({
        "l6": "접수", "owner": "홍길동", "ownerRole": "담당자", "department": "",
        "actions": [{"seq": 1, "label": "A"}, {"seq": 2, "label": "B"}],
    })
    row = finalize_row_output(out, {"department": "품질팀"})
    assert "owner" not in row and row["department"] == "품질팀"
    assert finalize_row_output(out, {})["department"] == ""


def test_normalize_questionnaire_keeps_why_and_accepts_synonyms() -> None:
    out = normalize_questionnaire({"questions": [
        {"id": "q1", "kind": "ordered", "maps_to": "activities", "text": "순서", "options": [{"id": "a", "label": "A"}, {"id": "b", "label": "B"}], "suggested": ["a", "b"], "why": "첨부 SOP에 순서가 없음"},
        {"id": "q2", "kind": "single", "maps_to": "branches", "text": "반려 시", "options": [{"id": "r", "label": "재접수"}, {"id": "s", "label": "종료"}], "suggested": ["r"], "reason": "반려 경로 미기재"},
        {"id": "q3", "kind": "text", "maps_to": "io", "text": "입력", "options": [], "suggested": "x"},
    ]})
    whys = {q["id"]: q["why"] for q in out["questions"]}
    assert whys == {"q1": "첨부 SOP에 순서가 없음", "q2": "반려 경로 미기재", "q3": ""}
