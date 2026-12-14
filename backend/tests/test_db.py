"""스키마 보강 스톱갭 테스트 — 기존 테이블에 누락 컬럼 추가 (app/db.py)."""

import asyncio
import pathlib

from sqlalchemy import Engine, create_engine, inspect, text

from app.db import _ADDED_COLUMNS, _add_missing_columns, engine


def test_stopgap_adds_workflow_columns(tmp_path: pathlib.Path) -> None:
    # 옛 스키마: map_versions에 워크플로우 컬럼이 없는 상태 + 기존 행 1개
    engine = create_engine(f"sqlite:///{tmp_path / 'old.db'}")
    with engine.begin() as conn:
        conn.execute(
            text(
                "CREATE TABLE map_versions "
                "(id INTEGER PRIMARY KEY, map_id INTEGER, label VARCHAR)"
            )
        )
        conn.execute(
            text("INSERT INTO map_versions (id, map_id, label) VALUES (1, 1, 'As-Is')")
        )

    with engine.begin() as conn:
        _add_missing_columns(conn)

    with engine.connect() as conn:
        columns = {col["name"] for col in inspect(conn).get_columns("map_versions")}
        assert {"status", "submitted_by", "reject_reason"}.issubset(columns)
        # 기존 행은 NULL이 아니라 DEFAULT 'draft'로 백필돼야 VersionOut(status:str) 검증을 통과
        status = conn.execute(
            text("SELECT status FROM map_versions WHERE id = 1")
        ).scalar()
        assert status == "draft"


def test_stopgap_is_idempotent(tmp_path: pathlib.Path) -> None:
    # 이미 컬럼이 있는 최신 스키마에 재적용해도 에러 없이 통과
    engine = create_engine(f"sqlite:///{tmp_path / 'new.db'}")
    with engine.begin() as conn:
        conn.execute(
            text(
                "CREATE TABLE map_versions "
                "(id INTEGER PRIMARY KEY, map_id INTEGER, label VARCHAR, "
                "status VARCHAR(20), submitted_by VARCHAR(100), reject_reason VARCHAR(500))"
            )
        )

    with engine.begin() as conn:
        _add_missing_columns(conn)  # 누락 컬럼 없음 — no-op

    with engine.connect() as conn:
        columns = {col["name"] for col in inspect(conn).get_columns("map_versions")}
        assert "status" in columns


def test_added_columns_registers_io_linking_fields() -> None:
    # io-linking §3 신규 컬럼 6개가 _ADDED_COLUMNS에 정확한 타입으로 등록됐는지 잠금 —
    # 운영은 startup 자동 ALTER(create_all 후속)로만 보강되므로 누락 시 배포본에 컬럼이 안 생긴다.
    expected = [
        ("nodes", "output_ids", "TEXT DEFAULT ''"),
        ("nodes", "input_links", "TEXT DEFAULT ''"),
        ("nodes", "output_links", "TEXT DEFAULT ''"),
        ("nodes", "input_flags", "TEXT DEFAULT ''"),
        ("process_maps", "sp_input_ids", "TEXT"),
        ("process_maps", "sp_output_ids", "TEXT"),
    ]
    for entry in expected:
        assert entry in _ADDED_COLUMNS


def test_added_indexes_bootstrap_idempotent(client) -> None:  # noqa: ARG001
    """기존 DB에 인덱스가 없어도 startup 보강이 만들고, 재실행은 no-op(멱등)."""
    from app.db import _add_missing_indexes

    async def _run() -> list[str]:
        async with engine.begin() as conn:
            # 기존-DB 시뮬레이션: 하나 지우고 보강 2회(멱등) 후 인덱스 목록
            await conn.execute(text("DROP INDEX IF EXISTS ix_notifications_recipient_read"))
            await conn.run_sync(_add_missing_indexes)
            await conn.run_sync(_add_missing_indexes)
            return await conn.run_sync(
                lambda c: [ix["name"] for ix in inspect(c).get_indexes("notifications")]
            )

    names = asyncio.run(_run())
    assert "ix_notifications_recipient_read" in names
    assert "ix_notifications_recipient_created" in names


def test_drops_legacy_sp_description(tmp_path: pathlib.Path) -> None:
    """폐기 컬럼 물리 삭제 — 값이 있어도 드랍하고, 이미 없으면 no-op(멱등) (2026-08-31)."""
    from app.db import _drop_legacy_sp_description

    engine = create_engine(f"sqlite:///{tmp_path / 'legacy.db'}")
    with engine.begin() as conn:
        conn.execute(
            text(
                "CREATE TABLE process_maps "
                "(id INTEGER PRIMARY KEY, name VARCHAR, description TEXT, sp_description TEXT)"
            )
        )
        conn.execute(
            text(
                "INSERT INTO process_maps (id, name, description, sp_description) "
                "VALUES (1, 'm', '맵 설명', '구 지정 설명')"
            )
        )

    with engine.begin() as conn:
        _drop_legacy_sp_description(conn)
    with engine.begin() as conn:
        _drop_legacy_sp_description(conn)  # 멱등 — 컬럼이 이미 없어도 예외 없이 통과

    with engine.connect() as conn:
        columns = {col["name"] for col in inspect(conn).get_columns("process_maps")}
        assert "sp_description" not in columns
        # 맵 설명은 그대로 — 일원화 대상이라 손대지 않는다
        assert conn.execute(text("SELECT description FROM process_maps WHERE id = 1")).scalar() == "맵 설명"


def test_drop_legacy_sp_description_skips_missing_table(tmp_path: pathlib.Path) -> None:
    """테이블 자체가 없는 DB(첫 기동)에서도 조용히 통과."""
    from app.db import _drop_legacy_sp_description

    engine = create_engine(f"sqlite:///{tmp_path / 'empty.db'}")
    with engine.begin() as conn:
        _drop_legacy_sp_description(conn)


def test_drops_retired_columns_keeps_live_ones(tmp_path: pathlib.Path) -> None:
    """Word 잔재 컬럼 물리 삭제 — 값이 있어도 드랍, 살아 있는 mode는 유지, 두 번 돌려도 통과 (2026-12-14)."""
    from app.db import _drop_retired_columns

    engine = create_engine(f"sqlite:///{tmp_path / 'retired.db'}")
    with engine.begin() as conn:
        conn.execute(text(
            "CREATE TABLE process_maps (id INTEGER PRIMARY KEY, mode VARCHAR NOT NULL, "
            "doc_name VARCHAR NOT NULL, doc_sections JSON, doc_imported_at TIMESTAMP, doc_generated_at TIMESTAMP)"
        ))
        conn.execute(text("CREATE TABLE nodes (id VARCHAR PRIMARY KEY, section_anchor VARCHAR NOT NULL)"))
        conn.execute(text("INSERT INTO process_maps (id, mode, doc_name) VALUES (1, 'framework', 'old.docx')"))

    with engine.begin() as conn:
        _drop_retired_columns(conn)  # interview_sessions 테이블이 없어도 건너뛴다
    with engine.begin() as conn:
        _drop_retired_columns(conn)

    with engine.connect() as conn:
        map_cols = {col["name"] for col in inspect(conn).get_columns("process_maps")}
        node_cols = {col["name"] for col in inspect(conn).get_columns("nodes")}
        assert map_cols == {"id", "mode"}
        assert node_cols == {"id"}
        assert conn.execute(text("SELECT mode FROM process_maps WHERE id = 1")).scalar() == "framework"


def _make_fallback_schema(engine: Engine) -> None:
    with engine.begin() as conn:
        conn.execute(text(
            "CREATE TABLE nodes (id VARCHAR PRIMARY KEY, system VARCHAR(100) NOT NULL DEFAULT '', "
            "system_fallback VARCHAR(200) DEFAULT '')"
        ))
        conn.execute(text(
            "CREATE TABLE process_maps (id INTEGER PRIMARY KEY, sp_system VARCHAR(100), "
            "sp_system_fallback VARCHAR(200), sp_gmp_fallback TEXT, sp_frequency_fallback VARCHAR(200), "
            "sp_total_time_fallback VARCHAR(200), sp_touch_time_fallback VARCHAR(200))"
        ))
        conn.execute(text(
            "INSERT INTO nodes (id, system, system_fallback) VALUES "
            "('other-note', 'Other', '  Legacy\n ledger\n'), ('lower-other', 'other', 'EAM'), "
            "('long-note', 'Other', :long), ('blank-note', 'Other', '   '), ('null-note', 'Other', NULL), "
            "('listed', 'SAP ERP', 'sap'), ('free', 'Legacy', 'old note')"
        ), {"long": "x" * 150})
        conn.execute(text(
            "INSERT INTO process_maps (id, sp_system, sp_system_fallback, sp_gmp_fallback) VALUES "
            "(1, 'Other', 'LIMS', 'GMP 대상'), (2, 'SAP ERP', 'sap', NULL), (3, 'Other', '', NULL)"
        ))


def test_carry_other_system_fallbacks_moves_only_other_with_note(tmp_path: pathlib.Path) -> None:
    """Other + 원문 → 원문이 시스템 값(trim·100자), 그 외 행은 그대로, 두 번째 실행은 무변경 (사용자 결정 2026-12-14)."""
    from app.db import _carry_other_system_fallbacks

    engine = create_engine(f"sqlite:///{tmp_path / 'carry.db'}")
    _make_fallback_schema(engine)

    with engine.begin() as conn:
        _carry_other_system_fallbacks(conn)
    with engine.connect() as conn:
        first_nodes = dict(conn.execute(text("SELECT id, system FROM nodes")).all())
        first_maps = dict(conn.execute(text("SELECT id, sp_system FROM process_maps")).all())
    assert first_nodes == {
        "other-note": "Legacy ledger", "lower-other": "EAM", "long-note": "x" * 100,
        "blank-note": "Other", "null-note": "Other", "listed": "SAP ERP", "free": "Legacy",
    }
    assert first_maps == {1: "LIMS", 2: "SAP ERP", 3: "Other"}

    with engine.begin() as conn:
        _carry_other_system_fallbacks(conn)
    with engine.connect() as conn:
        assert dict(conn.execute(text("SELECT id, system FROM nodes")).all()) == first_nodes
        assert dict(conn.execute(text("SELECT id, sp_system FROM process_maps")).all()) == first_maps


def test_drop_retired_columns_carries_other_system_then_drops_fallbacks(tmp_path: pathlib.Path) -> None:
    """원문 폴백 6컬럼은 이관 뒤 드랍 — 같은 스텝이라 순서가 보장되고, 컬럼이 없어진 뒤 다시 돌려도 통과."""
    from app.db import _drop_retired_columns

    engine = create_engine(f"sqlite:///{tmp_path / 'carry_drop.db'}")
    _make_fallback_schema(engine)

    with engine.begin() as conn:
        _drop_retired_columns(conn)
    with engine.begin() as conn:
        _drop_retired_columns(conn)

    with engine.connect() as conn:
        assert {col["name"] for col in inspect(conn).get_columns("nodes")} == {"id", "system"}
        assert {col["name"] for col in inspect(conn).get_columns("process_maps")} == {"id", "sp_system"}
        assert conn.execute(text("SELECT system FROM nodes WHERE id = 'other-note'")).scalar() == "Legacy ledger"
        assert conn.execute(text("SELECT sp_system FROM process_maps WHERE id = 1")).scalar() == "LIMS"


def test_drops_retired_tables_keeps_live_ones(tmp_path: pathlib.Path) -> None:
    """맵·L5 노트 테이블 물리 삭제 — 행이 있어도 드랍, 이웃 테이블은 유지, 두 번 돌려도 통과 (2026-12-14)."""
    from app.db import _drop_retired_tables

    engine = create_engine(f"sqlite:///{tmp_path / 'retired_tables.db'}")
    with engine.begin() as conn:
        conn.execute(text("CREATE TABLE process_maps (id INTEGER PRIMARY KEY)"))
        conn.execute(text(
            "CREATE TABLE map_notes (id INTEGER PRIMARY KEY, "
            "map_id INTEGER REFERENCES process_maps(id) ON DELETE CASCADE, text TEXT NOT NULL)"
        ))
        conn.execute(text("INSERT INTO process_maps (id) VALUES (1)"))
        conn.execute(text("INSERT INTO map_notes (id, map_id, text) VALUES (1, 1, '손으로 쓴 노트')"))

    with engine.begin() as conn:
        _drop_retired_tables(conn)
    with engine.begin() as conn:
        _drop_retired_tables(conn)  # 이미 없으면 건너뛴다

    with engine.connect() as conn:
        assert set(inspect(conn).get_table_names()) == {"process_maps"}
        assert conn.execute(text("SELECT id FROM process_maps")).scalar() == 1


def test_keeps_retired_table_referenced_by_foreign_key(tmp_path: pathlib.Path) -> None:
    """폐기 테이블을 다른 테이블이 FK로 가리키면 지우지 않는다 — CASCADE로 그 제약을 조용히 지우지 않게."""
    from app.db import _drop_retired_tables

    engine = create_engine(f"sqlite:///{tmp_path / 'retired_ref.db'}")
    with engine.begin() as conn:
        conn.execute(text("CREATE TABLE map_notes (id INTEGER PRIMARY KEY)"))
        conn.execute(text("CREATE TABLE note_links (id INTEGER PRIMARY KEY, note_id INTEGER REFERENCES map_notes(id))"))

    with engine.begin() as conn:
        _drop_retired_tables(conn)

    with engine.connect() as conn:
        assert {"map_notes", "note_links"} <= set(inspect(conn).get_table_names())


def test_carry_other_system_fallbacks_uses_catalog_spelling(tmp_path: pathlib.Path) -> None:
    """옮기는 원문이 시스템 목록 값·별칭과 맞으면 정식 표기로 — 새 커밋 규칙과 같은 결과 (2026-12-14)."""
    import json

    from app.db import _carry_other_system_fallbacks

    engine = create_engine(f"sqlite:///{tmp_path / 'carry-catalog.db'}")
    _make_fallback_schema(engine)
    with engine.begin() as conn:
        conn.execute(text("CREATE TABLE app_settings (key VARCHAR PRIMARY KEY, value TEXT)"))
        conn.execute(
            text("INSERT INTO app_settings (key, value) VALUES ('systems', :value)"),
            {"value": json.dumps([{"value": "EAM", "aliases": []}, {"value": "Legacy Ledger", "aliases": ["legacy ledger"]}])},
        )

    with engine.begin() as conn:
        _carry_other_system_fallbacks(conn)
    with engine.connect() as conn:
        systems = dict(conn.execute(text("SELECT id, system FROM nodes")).all())
    assert systems["lower-other"] == "EAM"  # 원문 'EAM' 그대로가 아니라 목록 표기(같음)
    assert systems["other-note"] == "Legacy Ledger"  # 여러 줄을 합친 'Legacy ledger'가 별칭으로 맞는다
    assert systems["free"] == "Legacy"  # Other가 아닌 행은 손대지 않는다


def test_carry_other_system_fallback_cut_has_no_trailing_space(tmp_path: pathlib.Path) -> None:
    """100자 컷이 공백에 걸려도 값 끝에 공백이 남지 않는다."""
    from app.db import _carry_other_system_fallbacks

    engine = create_engine(f"sqlite:///{tmp_path / 'carry_cut.db'}")
    _make_fallback_schema(engine)
    raw = "a" * 99 + " " + "b" * 20
    with engine.begin() as conn:
        conn.execute(text("UPDATE nodes SET system_fallback = :raw WHERE id = 'other-note'"), {"raw": raw})
        _carry_other_system_fallbacks(conn)
    with engine.connect() as conn:
        assert conn.execute(text("SELECT system FROM nodes WHERE id = 'other-note'")).scalar() == "a" * 99
