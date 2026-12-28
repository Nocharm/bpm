// 맵 정리 화면 계산 — 정렬·기준 건수·예정일·입력 범위
import { describe, expect, it } from "vitest";

import type { CleanupMapRow } from "@/lib/api";
import { computeDueDate, countReasons, countRecipients, parseDays, sortCleanupRows } from "./map-cleanup";

function makeRow(partial: Partial<CleanupMapRow> & { map_id: number }): CleanupMapRow {
  return {
    name: `map ${partial.map_id}`,
    owner_id: null,
    owner_name: null,
    owning_department: null,
    created_at: "2026-11-01T09:00:00+09:00",
    last_activity_at: "2026-11-01T09:00:00+09:00",
    version_count: 1,
    latest_version_label: "As-Is",
    latest_version_status: "draft",
    linked_map_names: [],
    node_count: 2,
    step_count: 0,
    edge_count: 0,
    reasons: ["few_nodes"],
    preselected: true,
    recipients: [],
    kept_at: null,
    due_at: null,
    noticed_at: null,
    ...partial,
  };
}

describe("computeDueDate", () => {
  it("gives the full grace period, then the next day in KST", () => {
    expect(computeDueDate(Date.parse("2026-12-28T23:50:00+09:00"), 14)).toBe("2027-01-12");
    expect(computeDueDate(Date.parse("2026-12-28T00:10:00+09:00"), 1)).toBe("2026-12-30");
  });
});

describe("parseDays", () => {
  it("accepts whole days inside the range only", () => {
    expect(parseDays(" 14 ", 90)).toBe(14);
    for (const bad of ["", "0", "91", "1.5", "-3", "abc"]) expect(parseDays(bad, 90)).toBeNull();
  });
});

describe("sortCleanupRows", () => {
  const rows = [
    makeRow({ map_id: 1, name: "나", node_count: 3 }),
    makeRow({ map_id: 2, name: "가", node_count: 10 }),
    makeRow({ map_id: 3, name: "다", node_count: 3 }),
  ];
  it("sorts numbers as numbers and keeps ties in id order both ways", () => {
    expect(sortCleanupRows(rows, { key: "node_count", desc: false }).map((r) => r.map_id)).toEqual([1, 3, 2]);
    expect(sortCleanupRows(rows, { key: "node_count", desc: true }).map((r) => r.map_id)).toEqual([2, 1, 3]);
  });
  it("sorts names in Korean order", () => {
    expect(sortCleanupRows(rows, { key: "name", desc: false }).map((r) => r.map_id)).toEqual([2, 1, 3]);
  });
});

describe("counts", () => {
  it("counts a person once across maps and a map under each reason", () => {
    const kim = { login_id: "kim", name: "Kim" };
    const rows = [
      makeRow({ map_id: 1, recipients: [kim], reasons: ["few_nodes", "test_name"] }),
      makeRow({ map_id: 2, recipients: [kim, { login_id: "lee", name: "Lee" }], reasons: ["test_name"] }),
    ];
    expect(countRecipients(rows)).toBe(2);
    expect(countReasons(rows)).toMatchObject({ few_nodes: 1, test_name: 2, no_edges: 0 });
  });
});
