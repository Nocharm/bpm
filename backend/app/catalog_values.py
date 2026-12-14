"""카탈로그 비표준 값 — 목록 밖 시스템·역할 저장값을 세고, 목록 값으로 모든 버전에서 한 번에 바꾼다 (design 2026-12-14 §E)."""

from dataclasses import dataclass

from sqlalchemy import distinct, func, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import InstrumentedAttribute

from app.app_settings import (
    ASSIGNEE_ROLES_KEY,
    MANAGED_ALIASES_MAX,
    MANAGED_ITEM_MAX_LEN,
    OTHER_SYSTEM,
    SYSTEMS_KEY,
    get_assignee_roles,
    get_systems,
    normalize_to_catalog,
    set_managed_entries,
)
from app.clock import now as now_kst
from app.models import MapVersion, Node, ProcessMap, VersionEvent
from app.version_events import record_version_event

# 버전 이벤트 유형 — VersionEvent.event_type은 String(20)이라 18자. FE 타임라인 라벨 home.verEvent.value_standardized
VALUE_STANDARDIZED_EVENT = "value_standardized"


@dataclass(frozen=True)
class CatalogKind:
    settings_key: str
    node_column: InstrumentedAttribute[str]
    map_column: InstrumentedAttribute[str | None]
    # 이벤트 note 머리 — "system: 설비 EAM → EAM"
    note_label: str


CATALOG_KINDS: dict[str, CatalogKind] = {
    "systems": CatalogKind(SYSTEMS_KEY, Node.system, ProcessMap.sp_system, "system"),
    "roles": CatalogKind(ASSIGNEE_ROLES_KEY, Node.assignee_role, ProcessMap.sp_assignee_role, "role"),
}


class CatalogValueError(ValueError):
    """바꾸기 요청 검증 실패 — 라우터가 422로 변환."""


@dataclass
class NonStandardValue:
    value: str
    suggested: str | None
    node_count: int
    map_count: int
    version_count: int


@dataclass
class ReplaceResult:
    nodes: int
    maps: int
    versions: int


async def get_catalog_entries(session: AsyncSession, kind: str) -> list[dict[str, object]]:
    return await (get_systems(session) if kind == "systems" else get_assignee_roles(session))


def get_suggestion(value: str, kind: str, entries: list[dict[str, object]]) -> tuple[bool, str | None]:
    """(비표준인지, 제안 정식 표기). 목록과 정확히 같은 표기만 표준이다.
    시스템 Other는 목록 밖 값을 적는 입구라 값으로 남으면 비표준이고 제안이 없다(대소문자 무시)."""
    if kind == "systems" and value.strip().lower() == OTHER_SYSTEM.lower():
        return True, None
    canonical = normalize_to_catalog(value, entries)
    if canonical == value:
        return False, None
    return True, canonical


async def list_nonstandard_values(session: AsyncSession, kind: str) -> list[NonStandardValue]:
    """비표준 값과 사용 건수 — 모든 버전(Draft·게시·만료·확정)과 휴지통 맵까지 센다(바꾸기가 닿는 범위와 같다).
    정렬은 사용 건수(노드 행 + SP 지정 맵) 내림차순, 같으면 값."""
    spec = CATALOG_KINDS[kind]
    entries = await get_catalog_entries(session, kind)
    # 값×맵 단위 집계 — 맵 수는 SP 지정 맵과 합집합이라 맵 id까지 내려받는다(행 수 = 값×맵, 노드 수와 무관)
    node_rows = (
        await session.execute(
            select(
                spec.node_column,
                MapVersion.map_id,
                func.count(Node.id),
                func.count(distinct(Node.version_id)),
            )
            .join(MapVersion, MapVersion.id == Node.version_id)
            .where(func.trim(spec.node_column) != "")
            .group_by(spec.node_column, MapVersion.map_id)
        )
    ).all()
    map_rows = (
        await session.execute(
            select(spec.map_column, ProcessMap.id).where(
                spec.map_column.is_not(None), func.trim(spec.map_column) != ""
            )
        )
    ).all()

    nodes: dict[str, int] = {}
    versions: dict[str, int] = {}
    maps: dict[str, set[int]] = {}
    sp_maps: dict[str, int] = {}
    for value, map_id, node_count, version_count in node_rows:
        nodes[value] = nodes.get(value, 0) + node_count
        versions[value] = versions.get(value, 0) + version_count  # 버전은 맵 하나에만 속해 맵별 합이 곧 전체
        maps.setdefault(value, set()).add(map_id)
    for value, map_id in map_rows:
        sp_maps[value] = sp_maps.get(value, 0) + 1
        maps.setdefault(value, set()).add(map_id)

    out: list[NonStandardValue] = []
    for value, map_ids in maps.items():
        is_nonstandard, suggested = get_suggestion(value, kind, entries)
        if not is_nonstandard:
            continue
        out.append(
            NonStandardValue(
                value=value,
                suggested=suggested,
                node_count=nodes.get(value, 0),
                map_count=len(map_ids),
                version_count=versions.get(value, 0),
            )
        )
    out.sort(key=lambda row: (-(row.node_count + sp_maps.get(row.value, 0)), row.value.casefold(), row.value))
    return out


async def replace_catalog_value(
    session: AsyncSession, kind: str, *, value: str, to: str, add_alias: bool, actor: str
) -> ReplaceResult:
    """value와 정확히 같은 노드·SP 지정 값을 모든 버전에서 to로 바꾼다. 승인·새 Draft 없음, 커밋은 호출자.

    바뀐 버전마다 updated_at을 올리고 value_standardized 이벤트를 남긴다 — 그 이벤트가 그래프 PUT의
    `base_standardized_rev` 검사를 걸어 열린 에디터가 옛 값을 다시 쓰지 못하게 한다(graph.replace_graph).
    SP 지정 값은 맵 컬럼이라 버전 이벤트 대신 지정 변경 관례(sp_changed_by/at)를 따른다(ref_audit_apply sp_dept와 같다).
    """
    spec = CATALOG_KINDS[kind]
    if value.strip() == "":
        raise CatalogValueError("value is required")
    if value == to:
        raise CatalogValueError("value and to are the same")
    entries = await get_catalog_entries(session, kind)
    if not any(entry["value"] == to for entry in entries):
        raise CatalogValueError(f"'{to}' is not a catalog value")
    if kind == "systems" and to == OTHER_SYSTEM:
        # Other는 목록 밖 값을 적는 입구 — 값으로 남으면 그 자체가 비표준이라 바꿀 대상이 될 수 없다
        raise CatalogValueError(f"'{OTHER_SYSTEM}' cannot be a replacement target")

    now = now_kst()
    # 바뀔 버전 행을 먼저 잠근다 — 열린 에디터의 그래프 PUT도 같은 행을 잠근 뒤 rev를 보므로 순서가 같아 교착이 없고,
    # 이 커밋 뒤에 PUT이 rev를 읽어 409를 낸다(graph.replace_graph)
    await session.execute(
        select(MapVersion.id)
        .where(MapVersion.id.in_(select(distinct(Node.version_id)).where(spec.node_column == value)))
        .with_for_update()
    )
    per_version = (
        await session.execute(
            select(Node.version_id, func.count(Node.id))
            .where(spec.node_column == value)
            .group_by(Node.version_id)
        )
    ).all()
    node_total = sum(count for _, count in per_version)
    version_ids = sorted(version_id for version_id, _ in per_version)
    touched_maps: set[int] = set()
    if version_ids:
        await session.execute(
            update(Node)
            .where(spec.node_column == value, Node.version_id.in_(version_ids))  # 집계 뒤 새로 값을 얻은 버전은 이벤트 없이 바꾸지 않는다
            .values({spec.node_column.key: to})
            .execution_options(synchronize_session=False)
        )
        note = f"{spec.note_label}: {value} → {to}"[:500]
        for version in (
            await session.scalars(select(MapVersion).where(MapVersion.id.in_(version_ids)))
        ).all():
            version.updated_at = now  # 그래프 PUT과 같은 관례 — 노드만 바뀌어도 버전 시각을 올린다
            touched_maps.add(version.map_id)
            record_version_event(session, version.id, VALUE_STANDARDIZED_EVENT, actor, note)

    for found_map in (await session.scalars(select(ProcessMap).where(spec.map_column == value))).all():
        setattr(found_map, spec.map_column.key, to)
        found_map.sp_changed_by, found_map.sp_changed_at = actor, now
        touched_maps.add(found_map.id)

    if add_alias:
        await _add_alias(session, spec.settings_key, entries, value=value, to=to, actor=actor)
    return ReplaceResult(nodes=node_total, maps=len(touched_maps), versions=len(version_ids))


async def _add_alias(
    session: AsyncSession, key: str, entries: list[dict[str, object]], *, value: str, to: str, actor: str
) -> None:
    """to 항목 별칭 끝에 value를 붙여 저장. 이미 어떤 값·별칭과 겹치거나 항목 별칭이 상한이면 조용히 건너뛴다.
    겹침은 정규화에 맡기지 않고 먼저 본다 — 정규화는 앞 항목의 별칭을 살리므로 to가 앞이면 남의 별칭을 빼앗는다."""
    alias = value.strip()[:MANAGED_ITEM_MAX_LEN]
    taken: set[str] = set()
    for entry in entries:
        aliases = entry.get("aliases")
        taken.add(str(entry["value"]).lower())
        taken.update(str(text).lower() for text in (aliases if isinstance(aliases, list) else []))
    if alias == "" or alias.lower() in taken:
        return
    staged: list[object] = []
    for entry in entries:
        aliases = entry.get("aliases")
        if entry["value"] == to and isinstance(aliases, list):
            if len(aliases) >= MANAGED_ALIASES_MAX:
                return
            staged.append({"value": to, "aliases": [*aliases, alias]})
        else:
            staged.append(entry)
    await set_managed_entries(session, key, staged, actor)


async def get_standardized_rev(session: AsyncSession, version_id: int) -> int:
    """버전의 마지막 값 표준화 이벤트 id(없으면 0) — 에디터가 그래프를 읽을 때 받아 저장 때 돌려보낸다.
    updated_at은 체크아웃 폴링(10초)마다 onupdate로 올라 낡은 쓰기 판정에 쓸 수 없다."""
    rev = await session.scalar(
        select(func.max(VersionEvent.id)).where(
            VersionEvent.version_id == version_id,
            VersionEvent.event_type == VALUE_STANDARDIZED_EVENT,
        )
    )
    return int(rev or 0)
