"use client";

// 시스템 관리자 승인 큐 — 대기 항목을 아이콘/필로 간소화한 카드로 전부 노출하고, 누르면 상세가 펼쳐진다.
// 펼친 상세도 가시성 확보(라벨+필, 충분한 간격). 결정 후 재조회. /
// Sysadmin approval queue: compact icon/pill cards for every pending item; click to expand the
// detail (readable: labels + pills). Group creation / permission downgrade / visibility change.

import { type ReactNode, useCallback, useEffect, useState } from "react";
import {
  ArrowLeftRight,
  ArrowRight,
  BadgeCheck,
  Check,
  ChevronDown,
  Clock,
  Globe,
  Lock,
  Map as MapIcon,
  ShieldAlert,
  Star,
  User,
  Users,
  X,
} from "lucide-react";

import {
  decideApprovalRequest,
  decideCheckoutRequest,
  decideGroup,
  getDirectory,
  getPendingCheckoutRequests,
  listPendingApprovalRequests,
  listPendingGroups,
  type ApprovalRequest,
  type CheckoutRequestQueue,
  type DirectoryUser,
  type Group,
} from "@/lib/api";
import { humanizeApiError } from "@/lib/api-errors";
import { formatKst } from "@/lib/datetime";
import { isSlotAction, SLOT_ACTION_KEY } from "@/lib/framework-slot-state";
import { useI18n } from "@/lib/i18n";
import { useInfiniteSlice } from "@/lib/use-infinite-slice";
import { genId } from "@/lib/id";
import type { ToastItem } from "@/components/toast-stack";

interface Props {
  onToast: (item: ToastItem) => void;
  // 좌측 nav 배지용 — 로드/결정 후 대기 건수 보고 / report pending count for the nav badge.
  onCountChange?: (count: number) => void;
}

// 큐가 렌더할 수 있는 ApprovalRequest.kind — 그 외(map_rename/sp_designation 등)는 items 합성 시 제외 (아래 isQueueRequestKind)
type QueueRequestKind = "permission_downgrade" | "visibility_change" | "fw_confirm" | "fw_slot";
const QUEUE_REQUEST_KINDS: ReadonlySet<string> = new Set<QueueRequestKind>([
  "permission_downgrade",
  "visibility_change",
  "fw_confirm",
  "fw_slot",
]);

type QueueItem =
  | { key: string; kind: "group_create"; group: Group }
  | { key: string; kind: QueueRequestKind; req: ApprovalRequest }
  | { key: string; kind: "checkout_request"; cr: CheckoutRequestQueue };

// 필 / pill chip.
function Pill({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-fine ${
        className ?? "border-hairline text-ink-secondary"
      }`}
    >
      {children}
    </span>
  );
}

// 가시성 필 (Globe/Lock + 라벨) / visibility pill.
function VisibilityPill({ isPublic, label }: { isPublic: boolean; label: string }) {
  return (
    <Pill className={isPublic ? "border-accent text-accent" : "border-hairline text-ink"}>
      {isPublic ? <Globe size={11} strokeWidth={1.5} /> : <Lock size={11} strokeWidth={1.5} />}
      {label}
    </Pill>
  );
}

// 요청자 카드 — 이름 우선·아이디·소속(메인 상세 유저 정보 디자인 재활용). 이름 미해석 시 id로 폴백 /
// requester card: name first, then id + department (reuses the home detail user-info style).
function RequesterCard({ id, user }: { id: string; user?: DirectoryUser }) {
  const dept = user?.org_path ? user.org_path.split("/").filter(Boolean).pop() : user?.department;
  return (
    <div className="inline-flex items-center gap-2 rounded-md border border-hairline bg-surface-alt px-2.5 py-1.5">
      <User size={14} strokeWidth={1.5} className="shrink-0 text-ink-tertiary" />
      <span className="flex min-w-0 flex-col">
        <span className="truncate text-caption text-ink">{user?.name ?? id}</span>
        <span className="flex flex-wrap items-center gap-x-1.5 text-fine text-ink-tertiary">
          <span className="truncate">{id}</span>
          {dept && (
            <>
              <span aria-hidden>·</span>
              <span className="truncate">{dept}</span>
            </>
          )}
        </span>
      </span>
    </div>
  );
}

// 펼친 상세의 라벨 행 / labelled row in the expanded detail.
function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-20 shrink-0 text-fine text-ink-tertiary">{label}</span>
      <span className="flex min-w-0 flex-wrap items-center gap-1.5 text-caption text-ink">
        {children}
      </span>
    </div>
  );
}

export function ApprovalQueue({ onToast, onCountChange }: Props) {
  const { t } = useI18n();
  const visLabel = (v: string): string =>
    t(v === "public" ? "perm.visibilityPublic" : "perm.visibilityPrivate");

  const [pendingGroups, setPendingGroups] = useState<Group[]>([]);
  const [pendingRequests, setPendingRequests] = useState<ApprovalRequest[]>([]);
  const [pendingCheckouts, setPendingCheckouts] = useState<CheckoutRequestQueue[]>([]);
  const [decidingKeys, setDecidingKeys] = useState<Set<string>>(new Set());
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(new Set());
  const [usersById, setUsersById] = useState<Map<string, DirectoryUser>>(new Map()); // 요청자 이름·소속 해석

  // 디렉터리 로드 — 요청자 login_id → 이름/소속 / load directory to resolve requester name & dept.
  useEffect(() => {
    let active = true;
    void getDirectory()
      .then((dir) => {
        if (active) setUsersById(new Map(dir.users.map((u) => [u.id, u])));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const reload = useCallback(async () => {
    try {
      const [groups, requests, checkouts] = await Promise.all([
        listPendingGroups(),
        listPendingApprovalRequests(),
        getPendingCheckoutRequests(),
      ]);
      setPendingGroups(groups);
      setPendingRequests(requests);
      setPendingCheckouts(checkouts);
      onCountChange?.(groups.length + requests.length + checkouts.length);
    } catch (err) {
      onToast({ id: genId(), message: humanizeApiError(err, t), tone: "error" });
    }
  }, [onToast, onCountChange, t]);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const [groups, requests, checkouts] = await Promise.all([
          listPendingGroups(),
          listPendingApprovalRequests(),
          getPendingCheckoutRequests(),
        ]);
        if (active) {
          setPendingGroups(groups);
          setPendingRequests(requests);
          setPendingCheckouts(checkouts);
          onCountChange?.(groups.length + requests.length + checkouts.length);
        }
      } catch (err) {
        if (active) onToast({ id: genId(), message: humanizeApiError(err, t), tone: "error" });
      }
    })();
    return () => {
      active = false;
    };
  }, [onToast, onCountChange, t]);

  // kind 판별 가드 — 큐가 렌더 규칙을 아는 3종(permission_downgrade/visibility_change/fw_confirm)만 통과시킨다.
  // list_pending_approval_requests(BE)는 kind 필터 없이 전 종류를 반환하므로, map_rename/sp_designation 등
  // 이 큐가 모르는 kind가 섞여 와도 예전처럼 임의 캐스팅으로 오분류 렌더링하지 않고 조용히 제외한다
  // (그런 요청은 맵별 결재 대기 탭에서 오너가 결정 — 이 큐는 애초에 그 종류를 다루지 않는다).
  const isQueueRequestKind = (r: ApprovalRequest): r is ApprovalRequest & { kind: QueueRequestKind } =>
    QUEUE_REQUEST_KINDS.has(r.kind);

  const items: QueueItem[] = [
    ...pendingGroups.map((g) => ({ key: `g${g.id}`, kind: "group_create" as const, group: g })),
    ...pendingRequests.filter(isQueueRequestKind).map((r) => ({
      key: `r${r.id}`,
      kind: r.kind,
      req: r,
    })),
    ...pendingCheckouts.map((cr) => ({ key: `c${cr.id}`, kind: "checkout_request" as const, cr })),
  ];
  // 25개씩 증분 렌더 — 대기 요청이 몰려도 큐 렌더 부하 없음 (early return보다 앞에서 호출)
  const { visible, hasMore, sentinelRef } = useInfiniteSlice(items, "");

  function toggle(key: string) {
    setExpandedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  async function decideItem(item: QueueItem, decision: "approve" | "reject") {
    setDecidingKeys((prev) => new Set(prev).add(item.key));
    try {
      if (item.kind === "group_create") await decideGroup(item.group.id, decision);
      else if (item.kind === "checkout_request")
        await decideCheckoutRequest(item.cr.id, decision === "approve");
      else await decideApprovalRequest(item.req.id, decision);
      onToast({
        id: genId(),
        message: decision === "approve" ? t("perm.sysadmin.toastApproved") : t("perm.sysadmin.toastRejected"),
      });
      await reload();
    } catch (err) {
      onToast({ id: genId(), message: humanizeApiError(err, t), tone: "error" });
    } finally {
      setDecidingKeys((prev) => {
        const next = new Set(prev);
        next.delete(item.key);
        return next;
      });
    }
  }

  // 종류별 아이콘 + 필 + 간단 식별자(헤더) / kind icon, kind pill, brief id for the compact header.
  function kindIcon(item: QueueItem): ReactNode {
    if (item.kind === "group_create")
      return <Users size={14} strokeWidth={1.5} className="shrink-0 text-accent" />;
    if (item.kind === "permission_downgrade")
      return <ShieldAlert size={14} strokeWidth={1.5} className="shrink-0 text-changed" />;
    if (item.kind === "checkout_request")
      return <ArrowLeftRight size={14} strokeWidth={1.5} className="shrink-0 text-ink-secondary" />;
    if (item.kind === "fw_confirm")
      return <BadgeCheck size={14} strokeWidth={1.5} className="shrink-0 text-accent" />;
    if (item.kind === "fw_slot")
      return <ArrowLeftRight size={14} strokeWidth={1.5} className="shrink-0 text-accent" />;
    const toPublic = String(item.req.payload.to_visibility ?? "") === "public";
    return toPublic ? (
      <Globe size={14} strokeWidth={1.5} className="shrink-0 text-accent" />
    ) : (
      <Lock size={14} strokeWidth={1.5} className="shrink-0 text-ink-tertiary" />
    );
  }
  function kindPill(item: QueueItem): ReactNode {
    if (item.kind === "group_create")
      return (
        <Pill className="border-accent-tint-border bg-accent-tint text-accent">
          {t("perm.sysadmin.kindGroupCreate")}
        </Pill>
      );
    if (item.kind === "permission_downgrade")
      return <Pill className="border-changed text-changed">{t("perm.sysadmin.kindDowngrade")}</Pill>;
    if (item.kind === "checkout_request")
      return <Pill className="border-hairline text-ink-secondary">{t("perm.sysadmin.kindCheckout")}</Pill>;
    if (item.kind === "fw_confirm")
      return <Pill className="border-accent text-accent">{t("perm.sysadmin.kindFwConfirm")}</Pill>;
    if (item.kind === "fw_slot")
      return <Pill className="border-accent text-accent">{t("perm.sysadmin.kindFwSlot")}</Pill>;
    return <Pill className="border-hairline text-ink-secondary">{t("perm.sysadmin.kindVisibility")}</Pill>;
  }
  function brief(item: QueueItem): ReactNode {
    if (item.kind === "group_create")
      return <span className="truncate text-caption-strong text-ink">{item.group.name}</span>;
    if (item.kind === "checkout_request")
      return (
        <>
          <Pill>
            <MapIcon size={11} strokeWidth={1.5} />
            {item.cr.map_name}
          </Pill>
          <span className="truncate text-caption text-ink-secondary">{item.cr.version_label}</span>
        </>
      );
    if (item.kind === "fw_confirm") {
      const note = typeof item.req.payload.note === "string" ? item.req.payload.note : "";
      return (
        <>
          <Pill>
            <MapIcon size={11} strokeWidth={1.5} />
            {item.req.map_name ?? `${t("perm.sysadmin.mapLabel")} ${item.req.map_id}`}
          </Pill>
          {note && <span className="truncate text-caption text-ink-secondary">{note}</span>}
        </>
      );
    }
    if (item.kind === "fw_slot") {
      const p = item.req.payload;
      const action = isSlotAction(p.action) ? t(SLOT_ACTION_KEY[p.action]) : String(p.action ?? "");
      const sides = Array.isArray(p.sides) ? p.sides.length : 0;
      const done = p.approvals && typeof p.approvals === "object" ? Object.keys(p.approvals).length : 0;
      const target = typeof p.to_map_name === "string" ? p.to_map_name : "";
      return (
        <>
          <Pill>
            <MapIcon size={11} strokeWidth={1.5} />
            {String(p.map_name ?? item.req.map_id)}
          </Pill>
          <span className="truncate text-caption text-ink-secondary">
            {action}{target ? ` → ${target}` : ""}
          </span>
          {sides > 1 && (
            <Pill className="border-hairline text-ink-tertiary">{t("slot.progress", { done: String(done), total: String(sides) })}</Pill>
          )}
        </>
      );
    }
    return (
      <Pill>
        <MapIcon size={11} strokeWidth={1.5} />
        {item.req.map_name ?? `${t("perm.sysadmin.mapLabel")} ${item.req.map_id}`}
      </Pill>
    );
  }

  if (items.length === 0) {
    return (
      <p className="py-8 text-center text-caption text-ink-tertiary">
        {t("perm.sysadmin.queueEmpty")}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {visible.map((item) => {
        const expanded = expandedKeys.has(item.key);
        const deciding = decidingKeys.has(item.key);
        const requester =
          item.kind === "group_create"
            ? item.group.created_by
            : item.kind === "checkout_request"
              ? item.cr.requested_by
              : item.req.requested_by;
        return (
          <div key={item.key} className="rounded-md border border-hairline bg-surface">
            {/* 간소 헤더 — 클릭 시 펼침 / compact header, click to expand */}
            <button
              type="button"
              className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-surface-alt"
              onClick={() => toggle(item.key)}
              aria-expanded={expanded}
            >
              <span className="flex min-w-0 flex-wrap items-center gap-1.5">
                {kindIcon(item)}
                {kindPill(item)}
                {brief(item)}
              </span>
              <ChevronDown
                size={16}
                strokeWidth={1.5}
                className={`shrink-0 text-ink-tertiary transition-transform ${expanded ? "rotate-180" : ""}`}
              />
            </button>

            {/* 펼친 상세 — 라벨+필, 가시성 확보 / expanded detail */}
            {expanded && (
              <div className="flex flex-col gap-2 border-t border-hairline px-4 py-3">
                {item.kind === "group_create" ? (
                  <>
                    <DetailRow label={t("perm.sysadmin.managerLabel")}>
                      {item.group.managers.map((m) => (
                        <Pill key={m} className="border-accent text-accent">
                          <Star size={11} strokeWidth={1.5} className="fill-current" />
                          {m}
                        </Pill>
                      ))}
                    </DetailRow>
                    <DetailRow label={t("perm.group.membersSection")}>
                      <Pill>
                        <Users size={11} strokeWidth={1.5} />
                        {item.group.members.length}
                      </Pill>
                    </DetailRow>
                  </>
                ) : item.kind === "checkout_request" ? (
                  <>
                    <DetailRow label={t("perm.checkout.versionLabel")}>
                      <span className="text-caption text-ink">{item.cr.version_label}</span>
                    </DetailRow>
                    <DetailRow label={t("perm.sysadmin.requesterLabel")}>
                      <RequesterCard id={requester} user={usersById.get(requester)} />
                    </DetailRow>
                    <DetailRow label={t("perm.sysadmin.requestedAt")}>
                      <span className="inline-flex items-center gap-1 text-fine text-ink-tertiary">
                        <Clock size={11} strokeWidth={1.5} />
                        {formatKst(item.cr.created_at)}
                      </span>
                    </DetailRow>
                  </>
                ) : item.kind === "permission_downgrade" ? (
                  <DetailRow label={t("perm.sysadmin.detailLabel")}>
                    <span className="inline-flex items-center gap-1">
                      <User size={11} strokeWidth={1.5} className="text-ink-tertiary" />
                      {String(item.req.payload.principal_id)}
                    </span>
                    <Pill className="border-hairline text-ink">
                      {String(item.req.payload.from_role ?? "")}
                    </Pill>
                    <ArrowRight size={12} strokeWidth={1.5} className="text-ink-tertiary" />
                    <Pill
                      className={
                        item.req.payload.to_role == null ? "border-error text-error" : "border-hairline text-ink"
                      }
                    >
                      {item.req.payload.to_role == null
                        ? t("perm.approvals.roleRemoved")
                        : String(item.req.payload.to_role)}
                    </Pill>
                  </DetailRow>
                ) : item.kind === "fw_confirm" || item.kind === "fw_slot" ? (
                  typeof item.req.payload.note === "string" && item.req.payload.note.trim() ? (
                    <DetailRow label={t("perm.sysadmin.detailLabel")}>
                      <span className="text-caption text-ink">{item.req.payload.note}</span>
                    </DetailRow>
                  ) : null
                ) : (
                  <DetailRow label={t("perm.sysadmin.detailLabel")}>
                    {item.req.payload.from_visibility != null && (
                      <>
                        <VisibilityPill
                          isPublic={String(item.req.payload.from_visibility) === "public"}
                          label={visLabel(String(item.req.payload.from_visibility))}
                        />
                        <ArrowRight size={12} strokeWidth={1.5} className="text-ink-tertiary" />
                      </>
                    )}
                    <VisibilityPill
                      isPublic={String(item.req.payload.to_visibility) === "public"}
                      label={visLabel(String(item.req.payload.to_visibility))}
                    />
                  </DetailRow>
                )}

                {item.kind !== "checkout_request" && (
                  <>
                    <DetailRow label={t("perm.sysadmin.requesterLabel")}>
                      <RequesterCard id={requester} user={usersById.get(requester)} />
                    </DetailRow>
                    {item.kind !== "group_create" && (
                      <DetailRow label={t("perm.sysadmin.requestedAt")}>
                        <span className="inline-flex items-center gap-1 text-fine text-ink-tertiary">
                          <Clock size={11} strokeWidth={1.5} />
                          {formatKst(item.req.created_at)}
                        </span>
                      </DetailRow>
                    )}
                  </>
                )}

                <div className="mt-1 flex justify-end gap-2">
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 rounded-sm border border-added px-3 py-1 text-fine text-added hover:bg-surface-alt disabled:opacity-40"
                    onClick={() => void decideItem(item, "approve")}
                    disabled={deciding}
                    title={item.kind === "fw_confirm" ? t("perm.sysadmin.approveFwConfirm") : undefined}
                  >
                    <Check size={13} strokeWidth={1.5} />
                    {item.kind === "fw_confirm" ? t("perm.sysadmin.approveFwConfirm") : t("perm.sysadmin.approve")}
                  </button>
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 rounded-sm border border-error px-3 py-1 text-fine text-error hover:bg-surface-alt disabled:opacity-40"
                    onClick={() => void decideItem(item, "reject")}
                    disabled={deciding}
                  >
                    <X size={13} strokeWidth={1.5} />
                    {t("perm.sysadmin.reject")}
                  </button>
                </div>
              </div>
            )}
          </div>
        );
      })}
      {hasMore && <div ref={sentinelRef} className="h-px" />}
    </div>
  );
}
