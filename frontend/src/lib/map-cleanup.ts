// 맵 정리 화면의 순수 계산 — 기준 필터 · 정렬 · 예정일 미리보기 · 입력 범위 (design 2026-12-28).

import type { CleanupMapRow, CleanupReason } from "@/lib/api";
import { formatKst } from "@/lib/datetime";

export const DEFAULT_GRACE_DAYS = 14; // 예고부터 휴지통까지. BE map_cleanup.DEFAULT_GRACE_DAYS와 같은 값
export const DEFAULT_QUIET_DAYS = 14; // 이 기간 안에 수정한 맵은 후보에서 뺀다
export const GRACE_DAYS_MAX = 90; // BE CleanupSendIn 상한과 같은 값
export const QUIET_DAYS_MAX = 365;

const DAY_MS = 24 * 60 * 60 * 1000;

export const CLEANUP_REASONS: readonly CleanupReason[] = [
  "few_nodes",
  "few_steps",
  "no_edges",
  "test_name",
  "stale_draft",
];

export type CleanupSortKey = "name" | "node_count" | "last_activity_at" | "created_at";

export interface CleanupSort {
  key: CleanupSortKey;
  desc: boolean;
}

/** 입력란 글자 → 일수. 정수가 아니거나 1~max를 벗어나면 null(보내기·조회를 막는다). */
export function parseDays(text: string, max: number): number | null {
  const trimmed = text.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const days = Number(trimmed);
  return days >= 1 && days <= max ? days : null;
}

/** 휴지통으로 옮기는 날(YYYY-MM-DD, KST) — 유예를 온전히 채운 다음 날. BE compute_due_at과 같은 규칙. */
export function computeDueDate(nowMs: number, graceDays: number): string {
  return formatDay(new Date(nowMs + (graceDays + 1) * DAY_MS).toISOString());
}

/** ISO → "YYYY-MM-DD" (KST). */
export function formatDay(iso: string | null | undefined): string {
  return formatKst(iso).slice(0, 10);
}

export function countReasons(rows: readonly CleanupMapRow[]): Record<CleanupReason, number> {
  const counts: Record<CleanupReason, number> = {
    few_nodes: 0,
    few_steps: 0,
    no_edges: 0,
    test_name: 0,
    stale_draft: 0,
  };
  for (const row of rows) for (const reason of row.reasons) counts[reason] += 1;
  return counts;
}

export function sortCleanupRows(rows: readonly CleanupMapRow[], sort: CleanupSort): CleanupMapRow[] {
  const direction = sort.desc ? -1 : 1;
  return [...rows].sort((a, b) => {
    const left = a[sort.key];
    const right = b[sort.key];
    const order =
      typeof left === "number" && typeof right === "number"
        ? left - right
        : String(left).localeCompare(String(right), "ko");
    return order === 0 ? a.map_id - b.map_id : order * direction;
  });
}

/** 고른 맵들의 알림을 받을 사람 수 — 한 사람이 여러 맵을 가져도 알림은 한 건이라 한 번만 센다. */
export function countRecipients(rows: readonly CleanupMapRow[]): number {
  return new Set(rows.flatMap((row) => row.recipients.map((person) => person.login_id))).size;
}
