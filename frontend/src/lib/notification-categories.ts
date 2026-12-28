// 알림 type → 카테고리 매핑 — 인박스 필 필터 공용 (design 2026-07-16)

export type NotificationCategory = "run" | "version" | "checkout" | "permission" | "subprocess" | "notice";

export const NOTIFICATION_CATEGORIES: NotificationCategory[] = [
  "run",
  "version",
  "checkout",
  "permission",
  "subprocess",
  "notice",
];

const VERSION_TYPES = new Set([
  "review_requested",
  "approved",
  "rejected",
  "published",
  "approval_cancelled",
]);

export function getNotificationCategory(type: string): NotificationCategory | null {
  if (type.startsWith("run_")) return "run"; // 실행 체크 알림 7종 — 실행 필터 (design 2026-11-04 §4.5)
  if (VERSION_TYPES.has(type)) return "version";
  if (type.startsWith("checkout_")) return "checkout";
  if (type.startsWith("permission_")) return "permission";
  if (type.startsWith("rename_") || type === "map_renamed") return "permission";
  if (type.startsWith("fw_confirm") || type.startsWith("fw_slot")) return "permission";
  if (type === "ref_fix_requested" || type === "owner_assigned") return "permission";
  if (type.startsWith("map_cleanup_")) return "permission"; // 관리자가 맵 주인에게 확인을 구하는 알림 — ref_fix_requested와 같은 계열
  if (type === "subprocess_registered") return "subprocess";
  if (type.startsWith("fw_external")) return "subprocess"; // 외부 L6 자리표 연결 — 서브프로세스 링크 계열 (2026-09-08)
  if (type === "notice") return "notice";
  return null; // 미지 type — All에서만 노출
}
