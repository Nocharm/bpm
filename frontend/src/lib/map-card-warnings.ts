// 홈 맵 카드 경고 집계 — 카드에는 ⚠+건수만, 내용은 클릭 모달(map-card-warnings-modal)에서.
// 종류: 정리 예정(예정일) / 오우닝 부서 미지정 / 낡은 참조(건수). (사용자 결정 2026-09-10, 정리 예정은 2026-12-28)

import type { MapSummary } from "@/lib/api";

export type MapCardWarning =
  | { kind: "cleanup"; dueAt: string }
  | { kind: "owning_missing" }
  | { kind: "stale_refs"; count: number };

export function collectMapWarnings(map: Pick<MapSummary, "owning_department" | "stale_ref_count" | "cleanup_due_at">): MapCardWarning[] {
  const out: MapCardWarning[] = [];
  if (map.cleanup_due_at) out.push({ kind: "cleanup", dueAt: map.cleanup_due_at }); // 기한이 있는 일이라 맨 앞
  if (!map.owning_department) out.push({ kind: "owning_missing" });
  const stale = map.stale_ref_count ?? 0;
  if (stale > 0) out.push({ kind: "stale_refs", count: stale });
  return out;
}
