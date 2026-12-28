// 알림 렌더 포맷 — type+payload를 언어 토글에 맞는 {label(유형 칩)·title(제목)·body(상세)}로.
// payload 없는 레거시 행은 영어 message 원문 폴백 (design 2026-08-26).

import {
  AlertTriangle,
  ArrowLeftRight,
  BadgeCheck,
  Bell,
  CalendarClock,
  CircleAlert,
  CircleCheck,
  CircleX,
  ClipboardList,
  Copy,
  Crown,
  FileCheck,
  Link2,
  ListChecks,
  Megaphone,
  MessageSquareReply,
  Network,
  PencilLine,
  ShieldCheck,
  Trash2,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";

import type { NotificationItem, NotificationMapEntry, NotificationPayload } from "@/lib/api";
import type { MessageKey } from "@/lib/i18n-messages";
import { buildRunHref } from "@/lib/run-links";

export interface NotificationView {
  /** 유형 칩 라벨 (언어별) */
  label: string;
  /** 제목 — 맵 이름(맵 알림) 또는 공지 제목/유형 라벨 */
  title: string;
  /** 상세 문장 (언어별). 레거시 행은 영어 message 원문 */
  body: string;
}

type Translate = (key: MessageKey, vars?: Record<string, string | number>) => string;

// notifLabel.*·notifBody.* 키가 존재하는 유형 — 미지 유형은 unknown 라벨+원문 폴백
const KNOWN_TYPES = new Set([
  "published", "approved", "rejected", "review_requested", "approval_cancelled",
  "checkout_requested", "checkout_approved", "checkout_rejected",
  "map_renamed", "rename_requested", "rename_approved", "rename_rejected", "rename_superseded",
  "sp_designation_requested", "sp_designation_approved", "sp_designation_rejected",
  "subprocess_registered",
  "permission_requested", "permission_approved", "permission_rejected", "permission_superseded",
  "map_copied", "map_retired", "feedback_reply", "feedback_status", "notice",
  "fw_confirm_requested", "fw_confirm_done", "fw_confirm_rejected",
  "fw_slot_requested", "fw_slot_applied", "fw_slot_rejected",
  "fw_external_linked", "fw_admin_removed",
  "ref_fix_requested", "owner_assigned",
  "map_cleanup_scheduled", "map_cleanup_trashed",
  "run_invited", "run_steps_done", "run_problem", "run_resolved", "run_finished", "run_stopped", "run_idle_warning",
]);

// 기계 코드 사유(bundled/direct/auto)는 번역, 자유 텍스트(거절 사유)는 원문 유지
const REASON_CODES = new Set(["bundled", "direct", "auto"]);

// 사유를 말미에 덧붙이는 유형 — 결정/대체 계열
const REASON_SUFFIX_TYPES = new Set([
  "rejected", "rename_approved", "rename_rejected",
  "sp_designation_approved", "sp_designation_rejected",
  "permission_approved", "permission_rejected", "permission_superseded",
  "checkout_rejected", "fw_confirm_rejected", "fw_slot_rejected",
]);

function formatVersion(p: NotificationPayload): string {
  if (!p.version_label) return "";
  const num = p.version_number ? ` (v${p.version_number})` : "";
  return `'${p.version_label}'${num}`;
}

export function getNotificationIcon(type: string): LucideIcon {
  if (type === "published") return BadgeCheck;
  if (type === "approved") return CircleCheck;
  if (type === "rejected") return CircleX;
  if (type === "review_requested") return FileCheck;
  if (type === "approval_cancelled") return CircleAlert;
  if (type.startsWith("checkout_")) return ArrowLeftRight;
  if (type === "map_renamed" || type.startsWith("rename_")) return PencilLine;
  if (type.startsWith("permission_")) return ShieldCheck;
  if (type.startsWith("sp_designation") || type === "subprocess_registered") return Network;
  if (type === "map_copied") return Copy;
  if (type === "map_cleanup_scheduled") return CalendarClock;
  if (type === "map_retired" || type === "map_cleanup_trashed") return Trash2;
  if (type.startsWith("feedback_")) return MessageSquareReply;
  if (type === "notice") return Megaphone;
  if (type === "ref_fix_requested") return TriangleAlert;
  if (type === "owner_assigned") return Crown;
  if (type === "run_problem") return AlertTriangle;
  if (type === "run_steps_done" || type === "run_finished") return ListChecks;
  if (type.startsWith("run_")) return ClipboardList;
  if (type === "fw_external_linked") return Link2;
  if (type === "fw_admin_removed") return ShieldCheck;
  if (type.startsWith("fw_slot")) return ArrowLeftRight;
  if (type.startsWith("fw_confirm")) return BadgeCheck;
  return Bell;
}

// ref_fix_requested 맵 항목이 싣는 곳 수 키 — 백엔드 NOTIFY_COUNT_SOURCES와 같은 집합
const REF_FIX_COUNT_KEYS: readonly Exclude<keyof NotificationMapEntry, "id" | "name">[] = [
  "node_dept", "node_assignee", "sp_dept", "sp_assignee", "owning_dept", "map_approver", "map_grant", "map_collab",
];

/** 맵 항목 하나의 낡은 참조 곳 수 합 — 옛 알림은 키가 4개뿐이라 빠진 키는 0으로 센다. */
export function sumRefFixCounts(entry: NotificationMapEntry): number {
  return REF_FIX_COUNT_KEYS.reduce((sum, key) => sum + (entry[key] ?? 0), 0);
}

// 실행 알림 본문 키 — node_title이 없으면(그 범위를 못 보는 사람) 노드 구절 없는 _hidden 변형, 완료는 2명 이상이면 _many, 자동 중단은 _auto
function getRunBodyKey(type: string, p: NotificationPayload): string {
  const hidden = p.node_title ? "" : "_hidden";
  if (type === "run_steps_done") return `notifBody.run_steps_done${(p.actors?.length ?? 0) > 1 ? "_many" : ""}${hidden}`;
  if (type === "run_problem" || type === "run_resolved") return `notifBody.${type}${hidden}`;
  if (type === "run_stopped" && p.auto) return "notifBody.run_stopped_auto";
  return `notifBody.${type}`;
}

/** 맵이 휴지통(삭제 대기)에 있는 실행 알림 — 실행을 열 수 없어 줄을 흐리게 하고 누르기를 끈다(맵을 복구하면 풀린다). */
export function isRunNotificationInTrash(item: NotificationItem): boolean {
  return item.type.startsWith("run_") && item.map_in_trash === true;
}

/**
 * 실행 알림이 가리키는 실행 화면 주소 — run_ 유형이고 맵·버전·실행 id가 다 있을 때만, 아니면 null(인박스로 간다).
 * 맵이 휴지통에 있으면 그 실행 화면이 열리지 않으므로 null이다.
 */
export function getRunNotificationHref(item: NotificationItem): string | null {
  const runId = item.payload?.run_id;
  if (!item.type.startsWith("run_") || item.map_id === null || item.version_id === null || runId === undefined) {
    return null;
  }
  if (item.map_in_trash) return null;
  return buildRunHref(item.map_id, item.version_id, runId);
}

// 리치 렌더로 치환 가능한 변수 — 파츠 분할 시 센티널로 대체된다
type RichVar = "actor" | "version" | "from" | "to" | "copy" | "snippet" | "run" | "node";

function buildBody(
  item: NotificationItem,
  t: Translate,
  overrides: Partial<Record<RichVar, string>> = {},
): string {
  const p = item.payload as NotificationPayload;
  const vars: Record<string, string | number> = {
    map: p.map_name ?? "",
    version: overrides.version ?? formatVersion(p),
    actor: overrides.actor ?? p.actor_name ?? p.actor ?? "",
    from: overrides.from ?? p.from_name ?? "",
    to: overrides.to ?? p.to_name ?? "",
    copy: overrides.copy ?? p.copy_name ?? "",
    snippet: overrides.snippet ?? p.snippet ?? "",
    status: p.status_label ?? "",
    count: p.count ?? "",
    run: overrides.run ?? p.run_name ?? "",
    node: overrides.node ?? p.node_title ?? "",
    days: p.days ?? "",
    due: p.due_date ?? "",
    others: Math.max((p.actors?.length ?? 0) - 1, 0),
  };
  // permission_requested는 kind(visibility_change)별 문구, 실행 알림은 payload 모양별 문구 분기
  const bodyKey = item.type.startsWith("run_")
    ? getRunBodyKey(item.type, p)
    : item.type === "permission_requested" && p.kind === "visibility_change"
      ? "notifBody.permission_requested_visibility"
      : `notifBody.${item.type}`;
  let body = t(bodyKey as MessageKey, vars);
  if (item.type === "run_problem" && p.snippet) {
    body = `${body} ${t("notifBody.run_problem_note" as MessageKey, vars)}`;
  }
  if (p.reason && REASON_SUFFIX_TYPES.has(item.type)) {
    const reasonText = REASON_CODES.has(p.reason)
      ? t(`notifReason.${p.reason}` as MessageKey)
      : p.reason;
    body = `${body} - ${reasonText}`;
  }
  return body;
}

export function formatNotification(item: NotificationItem, t: Translate): NotificationView {
  const known = KNOWN_TYPES.has(item.type);
  const label = t((known ? `notifLabel.${item.type}` : "notifLabel.unknown") as MessageKey);
  const p = item.payload;
  if (!p || !known) {
    // 레거시 행·미지 유형 — 저장된 영어 message 원문 폴백
    return { label, title: label, body: item.message };
  }

  if (item.type === "notice") {
    return { label, title: p.title ?? item.message, body: "" };
  }

  const body = buildBody(item, t);
  const title = item.type.startsWith("feedback_") ? label : p.map_name || label;
  return { label, title, body };
}

/** 상세 문장의 리치 렌더 파츠 — {actor}는 유저 필, {version}은 버전 칩,
 *  따옴표로 감싸던 나머지({from}/{to}/{copy}/{snippet})는 텍스트 칩 자리로 분할.
 *  치환 대상이 없으면(레거시·공지) 전체 문장 1파츠. 감싸던 따옴표는 칩이 대신하므로 제거. */
export type NotificationBodyPart =
  | string
  | { actorLogin: string; actorName?: string }
  | { versionLabel: string; versionNumber?: number | null }
  // name=맵 이름류(볼드 강조, 비인터랙티브) · quote=인용문(이탤릭 인용 표기)
  | { chip: string; kind: "name" | "quote" };

// 번역 문구에 등장할 수 없는 구분자들 — RichVar별 1:1
const SENTINELS: Record<RichVar, string> = {
  actor: "⟬actor⟭",
  version: "⟬version⟭",
  from: "⟬from⟭",
  to: "⟬to⟭",
  copy: "⟬copy⟭",
  snippet: "⟬snippet⟭",
  run: "⟬run⟭",
  node: "⟬node⟭",
};
const SENTINEL_SPLIT = /(⟬actor⟭|⟬version⟭|⟬from⟭|⟬to⟭|⟬copy⟭|⟬snippet⟭|⟬run⟭|⟬node⟭)/;

export function formatNotificationBodyParts(
  item: NotificationItem,
  t: Translate,
): NotificationBodyPart[] {
  const p = item.payload;
  const richValues: Partial<Record<RichVar, string>> = p
    ? {
        actor: p.actor ?? undefined,
        version: p.version_label ?? undefined,
        from: p.from_name ?? undefined,
        to: p.to_name ?? undefined,
        copy: p.copy_name ?? undefined,
        snippet: p.snippet ?? undefined,
        run: p.run_name ?? undefined,
        node: p.node_title ?? undefined,
      }
    : {};
  const hasRich = Object.values(richValues).some(Boolean);
  if (!p || !KNOWN_TYPES.has(item.type) || item.type === "notice" || !hasRich) {
    const { body } = formatNotification(item, t);
    return body ? [body] : [];
  }
  const overrides: Partial<Record<RichVar, string>> = {};
  for (const key of Object.keys(SENTINELS) as RichVar[]) {
    if (richValues[key]) overrides[key] = SENTINELS[key];
  }
  let withSentinels = buildBody(item, t, overrides);
  // 템플릿이 감싸던 따옴표('…'/"…")는 칩이 구분을 대신하므로 제거
  for (const sentinel of Object.values(SENTINELS)) {
    withSentinels = withSentinels
      .replaceAll(`'${sentinel}'`, sentinel)
      .replaceAll(`"${sentinel}"`, sentinel);
  }
  return withSentinels
    .split(SENTINEL_SPLIT)
    .filter((seg) => seg !== "")
    .map((seg): NotificationBodyPart => {
      if (seg === SENTINELS.actor && p.actor) {
        return { actorLogin: p.actor, actorName: p.actor_name };
      }
      if (seg === SENTINELS.version && p.version_label) {
        return { versionLabel: p.version_label, versionNumber: p.version_number };
      }
      if (seg === SENTINELS.from && p.from_name) return { chip: p.from_name, kind: "name" };
      if (seg === SENTINELS.to && p.to_name) return { chip: p.to_name, kind: "name" };
      if (seg === SENTINELS.copy && p.copy_name) return { chip: p.copy_name, kind: "name" };
      if (seg === SENTINELS.snippet && p.snippet) return { chip: p.snippet, kind: "quote" };
      if (seg === SENTINELS.run && p.run_name) return { chip: p.run_name, kind: "name" };
      if (seg === SENTINELS.node && p.node_title) return { chip: p.node_title, kind: "name" };
      return seg;
    });
}
