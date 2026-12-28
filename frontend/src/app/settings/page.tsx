"use client";

// 설정 콘솔 — 누구나 접근. 좌측 세로 탭이 권한별로 다르게 노출 /
// Settings console: everyone can open it; the left tab rail differs by permission.
//   Groups(모두) · Directory/조직(role=admin) · Permissions/권한(sysadmin)
// 백엔드 무변경 — 서버 엔드포인트 가드(require_admin·sysadmin)가 최종 보호.

import { useSearchParams } from "next/navigation";
import { Fragment, Suspense, useEffect, useState, useSyncExternalStore } from "react";

import { getPendingCheckoutRequests, listPendingApprovalRequests, listPendingGroups } from "@/lib/api";
import { getCachedAuthMode, type AuthMode } from "@/lib/auth-mode";
import { getCurrentUser, subscribeCurrentUser } from "@/lib/current-user";
import { genId } from "@/lib/id";
import { useI18n } from "@/lib/i18n";
import type { MessageKey } from "@/lib/i18n-messages";
import { useRefAuditSummary } from "@/lib/ref-audit-summary";
import { ToastStack, type ToastItem } from "@/components/toast-stack";
import { GroupsPanel } from "@/components/groups/groups-panel";
import { BatchRunsPanel } from "@/components/admin/batch-runs-panel";
import { EmployeeTable } from "@/components/admin/employee-table";
import { ApprovalQueue } from "@/components/admin/approval-queue";
import { DepartmentTable } from "@/components/admin/department-table";
import { LocalAccountTable } from "@/components/admin/local-account-table";
import { MapCleanupPanel } from "@/components/admin/map-cleanup-panel";
import { TableViewer } from "@/components/admin/table-viewer";
import { DeletedMapsPanel } from "@/components/admin/deleted-maps-panel";
import { DeletedGroupsPanel } from "@/components/admin/deleted-groups-panel";
import { NoticesManagePanel } from "@/components/notices/notices-manage-panel";
import { AiChatSettingsPanel } from "@/components/settings/ai-chat-settings-panel";
import { AiPromptsPanel } from "@/components/settings/ai-prompts-panel";
import { RunSettingsPanel } from "@/components/settings/run-settings-panel";
import { FrameworkPanel } from "@/components/admin/framework-panel";
import { CatalogsPanel } from "@/components/settings/catalogs-panel";
import { KbManagePanel } from "@/components/settings/kb-manage-panel";
import { ManualManagePanel } from "@/components/settings/manual-manage-panel";
import { SettingsTabHeader } from "@/components/settings/settings-tab-header";
import { DashboardPanel } from "@/components/settings/dashboard-panel";
import { RefAuditPage } from "@/components/ref-audit/ref-audit-page";

// ── 탭/카테고리 정의 / Tabs grouped into categories ────────────────

type TabId =
  | "employees"
  | "queue"
  | "depts"
  | "refs"
  | "cleanup"
  | "localAccounts"
  | "tables"
  | "batch"
  | "groups"
  | "trash"
  | "notices"
  | "manual"
  | "kb"
  | "aiChat"
  | "aiPrompts"
  | "runs"
  | "dashboard"
  | "framework"
  | "catalogs";
type Access = "everyone" | "admin" | "sysadmin" | "dashboard" | "frameworkAdmin";

interface Category {
  labelKey: MessageKey;
  access: Access; // 카테고리 노출에 필요한 권한 / permission gating this category
  tabs: { id: TabId; labelKey: MessageKey }[];
}

// 순서: admin/sysadmin 카테고리가 앞, Groups(모두)는 뒤 — 일반 유저는 Groups만 보인다 /
// Order: admin/sysadmin categories first, Groups (everyone) last.
const CATEGORIES: Category[] = [
  {
    labelKey: "admin.catContent",
    access: "sysadmin",
    tabs: [
      { id: "notices", labelKey: "nav.tab.notices" },
      { id: "manual", labelKey: "manual.manage.tab" },
      { id: "kb", labelKey: "kb.manage.tab" },
      { id: "aiChat", labelKey: "aiLog.tab" },
      { id: "aiPrompts", labelKey: "aiPrompts.tab" },
      { id: "runs", labelKey: "run.admin.tab" },
    ],
  },
  {
    // 조직 — 직원(구 사용자 탭 흡수: sysadmin 태그·active 상태 포함) + 부서
    labelKey: "admin.catDirectory",
    access: "admin",
    tabs: [
      { id: "employees", labelKey: "admin.title" },
      { id: "depts", labelKey: "perm.sysadmin.tabDepts" },
      { id: "catalogs", labelKey: "catalog.tab" },
      { id: "localAccounts", labelKey: "localAccount.tab" },
    ],
  },
  {
    // 컨설턴트 업무 체계 카테고리 관리(Phase 2) — 트리 CRUD + 대량 임포트(임포트 UI는 Task 4).
    // sysadmin 외에 위임된 카테고리 관리자(category_admin_root_ids)도 자기 서브트리 한정으로 접근 (Track C Task 6)
    labelKey: "admin.catFramework",
    access: "frameworkAdmin",
    tabs: [{ id: "framework", labelKey: "framework.adminTab" }],
  },
  {
    labelKey: "admin.catDatabase",
    access: "sysadmin",
    tabs: [
      { id: "tables", labelKey: "db.tablesTab" },
      { id: "batch", labelKey: "batch.tab" },
    ],
  },
  {
    // 점검 — 고아 참조(누구나 자기 범위만, 빨간 점이 상단 바에서 여기로 안내한다). 구 조직 분류의 sysadmin 탭을 대체
    labelKey: "admin.catChecks",
    access: "everyone",
    // 맵 정리는 sysadmin만 — 아래 visibleCategories가 거른다
    tabs: [
      { id: "refs", labelKey: "admin.refAuditTab" },
      { id: "cleanup", labelKey: "cleanup.tab" },
    ],
  },
  {
    // 승인큐 — 누구나 접근(추후 개인별 승인 모음 페이지). 현재 큐 내용은 sysadmin만, 그 외는 준비중 안내.
    labelKey: "admin.catApprovals",
    access: "everyone",
    tabs: [{ id: "queue", labelKey: "perm.sysadmin.tabQueue" }],
  },
  {
    labelKey: "nav.groups",
    access: "everyone",
    tabs: [{ id: "groups", labelKey: "perm.group.pageTitle" }],
  },
  {
    // Analytics는 everyone 카테고리들보다 뒤 — 대시보드 권한만 받은 사용자가 설정을 열었을 때
    // 첫 탭(=풀블리드 대시보드)에 강제 착지하지 않도록. 대시보드는 탭을 눌러 들어간다.
    labelKey: "admin.catAnalytics",
    access: "dashboard",
    tabs: [{ id: "dashboard", labelKey: "dashboard.tab" }],
  },
  {
    // 휴지통(삭제 예정) — 누구나(오너 본인것만), sysadmin은 전체 (DL)
    labelKey: "trash.category",
    access: "everyone",
    tabs: [{ id: "trash", labelKey: "trash.tab" }],
  },
];

// ── 메인 / Main ────────────────────────────────────────────────────

export default function SettingsPage() {
  // useSearchParams는 프리렌더 때 가장 가까운 Suspense까지 클라이언트 렌더로 미룬다 — 경계가 없으면 빌드가 실패한다
  return (
    <Suspense fallback={null}>
      <SettingsConsole />
    </Suspense>
  );
}

function SettingsConsole() {
  const { t } = useI18n();
  const user = useSyncExternalStore(subscribeCurrentUser, getCurrentUser, () => null);
  // 딥링크(?tab=framework|refs|trash) — framework는 캠페인 페이지 "관리로 돌아가기"류, refs는 홈 경고 모달·빨간 점,
  // trash는 맵 정리 알림 진입점용.
  // 화이트리스트 값만 허용, 그 외는 기존처럼 첫 가용 탭 폴백에 맡긴다.
  // window.location은 앱 안 이동의 첫 렌더에서 아직 이전 주소라 쓰지 않는다(링크로 오면 늘 첫 탭이 열렸다).
  const searchParams = useSearchParams();
  const [activeTab, setActiveTab] = useState<TabId | null>(() => {
    const tab = searchParams.get("tab");
    return tab === "framework" || tab === "refs" || tab === "trash" ? tab : null;
  });
  // 고아 참조 탭 옆 빨간 점 — 상단 바와 같은 요약(직접 고칠 곳이 있을 때만)
  const refActionable = useRefAuditSummary(Boolean(user));
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  // 좌측 nav 승인 큐 배지 건수 — sysadmin만. 큐 탭을 열면 ApprovalQueue가 onCountChange로 갱신.
  const [queueCount, setQueueCount] = useState<number | null>(null);
  // 로컬 계정 탭은 ldap 모드 전용 — Providers가 이미 채운 캐시를 재사용(재요청 없음). null인 동안은 숨김.
  const [authMode, setAuthMode] = useState<AuthMode | null>(null);
  useEffect(() => {
    void getCachedAuthMode().then((info) => setAuthMode(info.mode));
  }, []);

  // 큐 탭을 열지 않아도 배지가 보이도록 마운트 시 선조회(sysadmin 한정).
  useEffect(() => {
    if (!user?.isSysadmin) return;
    let active = true;
    void (async () => {
      try {
        const [groups, requests, checkouts] = await Promise.all([
          listPendingGroups(),
          listPendingApprovalRequests(),
          getPendingCheckoutRequests(),
        ]);
        if (active) setQueueCount(groups.length + requests.length + checkouts.length);
      } catch {
        /* 배지 카운트 실패는 무시 — 비핵심 */
      }
    })();
    return () => {
      active = false;
    };
  }, [user?.isSysadmin]);

  const showToast = (item: ToastItem) => setToasts((prev) => [item, ...prev]);
  const dismissToast = (id: string) => setToasts((prev) => prev.filter((x) => x.id !== id));

  const canAccess = (access: Access): boolean => {
    if (access === "everyone") return true;
    // 대시보드는 sysadmin 외에 dashboard_permissions로 부여된 인원·부서·그룹도 열람 (design 2026-07-11)
    if (access === "dashboard") return Boolean(user?.canViewDashboard);
    // Framework는 sysadmin 외에 위임된 카테고리 관리자(seed 1개 이상)도 열람 (Track C Task 6)
    if (access === "frameworkAdmin") {
      return Boolean(user?.isSysadmin || (user?.categoryAdminRootIds?.length ?? 0) > 0);
    }
    // admin 권한은 시스템 관리자(sysadmin)가 흡수 (F6) — admin/sysadmin 모두 sysadmin 게이트.
    return Boolean(user?.isSysadmin);
  };

  const visibleCategories = CATEGORIES.filter((c) => canAccess(c.access))
    .map((c) => ({
      ...c,
      // 로컬 계정 탭은 ldap 모드 전용 — 다른 모드에선 백엔드도 404를 반환한다(설계 §5)
      tabs: c.tabs.filter(
        (tab) =>
          (tab.id !== "localAccounts" || authMode === "ldap") && (tab.id !== "cleanup" || Boolean(user?.isSysadmin)),
      ),
    }))
    .filter((c) => c.tabs.length > 0);
  const allTabs = visibleCategories.flatMap((c) => c.tabs);

  // activeTab이 비었거나 더 이상 가시 범위가 아니면 첫 가용 탭으로 폴백 /
  // Fall back to the first visible tab when none selected or selection is no longer visible.
  const current =
    activeTab && allTabs.some((tab) => tab.id === activeTab) ? activeTab : allTabs[0]?.id;
  // 대시보드가 유일한 가시 탭인 사용자(권한만 받은 비-sysadmin)에게는 복귀처가 없다 — 뒤로가기 배선 생략.
  const fallbackTab = allTabs.find((tab) => tab.id !== "dashboard")?.id;

  // Dashboard 진입 시 히스토리 엔트리 push — 브라우저 뒤로가기가 /settings 이탈 대신 설정 레일로
  // 복귀하게 popstate에서 폴백 탭으로 전환한다(사용자 요청 2026-09-02). 패널의 뒤로가기 버튼도
  // history.back()으로 같은 경로를 타 엔트리가 남지 않는다. StrictMode 재실행은 state 마커로 중복 push 방지.
  useEffect(() => {
    if (current !== "dashboard" || fallbackTab === undefined) return undefined;
    if (!window.history.state?.bpmSettingsDashboard) {
      window.history.pushState({ bpmSettingsDashboard: true }, "");
    }
    const handlePop = () => setActiveTab(fallbackTab);
    window.addEventListener("popstate", handlePop);
    return () => window.removeEventListener("popstate", handlePop);
  }, [current, fallbackTab]);

  // Groups(모두) 카테고리가 항상 있어 비는 경우는 없지만, 방어적으로 / Defensive guard.
  if (allTabs.length === 0 || current === undefined) {
    return null;
  }

  // Dashboard 탭은 설정 탭 레일을 대시보드 전용 풀블리드 레이아웃으로 교체한다 —
  // 좌측 레일까지 지표로 쓰기 위해서(design 2026-07-11). 복귀는 패널의 '설정으로 돌아가기'.
  if (current === "dashboard") {
    return (
      <>
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
        <DashboardPanel
          onBack={fallbackTab ? () => window.history.back() : undefined}
          onToast={(message) => showToast({ id: genId(), message })}
        />
      </>
    );
  }

  return (
    <>
      <ToastStack toasts={toasts} onDismiss={dismissToast} />

      <div className="flex h-full">
        {/* 좌측 세로 탭 레일 — 카테고리별 스페이서로 구분 / Left tab rail, categories spaced */}
        <aside className="scroll-soft flex w-52 shrink-0 flex-col border-r border-hairline bg-surface p-3">
          <h1 className="px-3 pb-3 text-body-strong text-ink">{t("nav.settings")}</h1>
          {visibleCategories.map((cat) => (
            <Fragment key={cat.labelKey + cat.access}>
              <p className="px-3 pb-1 pt-4 text-fine uppercase tracking-wide text-ink-tertiary">
                {t(cat.labelKey)}
              </p>
              {cat.tabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  data-id={`settings-tab-${tab.id}`}
                  className={`flex shrink-0 items-center rounded-sm px-3 py-1.5 text-left text-caption transition-colors ${
                    current === tab.id
                      ? "bg-accent-tint text-accent"
                      : "text-ink-tertiary hover:bg-surface-alt hover:text-ink"
                  }`}
                  onClick={() => setActiveTab(tab.id)}
                >
                  {t(tab.labelKey)}
                  {/* 승인 큐 대기 건수 배지 / pending count badge on the queue tab */}
                  {tab.id === "queue" && queueCount ? (
                    <span className="ml-auto inline-flex min-w-[1.25rem] items-center justify-center rounded-full bg-accent px-1 text-fine text-on-accent">
                      {queueCount}
                    </span>
                  ) : null}
                  {/* 고칠 곳이 남은 동안 켜 둔다(읽음 상태 없음) / stays on while fixable refs remain */}
                  {tab.id === "refs" && refActionable > 0 ? (
                    <span
                      data-id="settings-tab-refs-dot"
                      aria-hidden
                      className="ml-auto h-2 w-2 shrink-0 rounded-full bg-error ring-2 ring-surface"
                    />
                  ) : null}
                </button>
              ))}
            </Fragment>
          ))}
        </aside>

        {/* 탭 콘텐츠 / Tab content */}
        <main className="flex-1 overflow-y-auto p-6">
          {current === "groups" && <GroupsPanel />}
          {current === "notices" && (
            <NoticesManagePanel onToast={(message) => showToast({ id: genId(), message })} />
          )}
          {current === "manual" && (
            <ManualManagePanel onToast={(message) => showToast({ id: genId(), message })} />
          )}
          {current === "kb" && (
            <KbManagePanel onToast={(message) => showToast({ id: genId(), message })} />
          )}
          {current === "aiChat" && (
            <AiChatSettingsPanel onToast={(message) => showToast({ id: genId(), message })} />
          )}
          {current === "aiPrompts" && (
            <AiPromptsPanel onToast={(message) => showToast({ id: genId(), message })} />
          )}
          {current === "runs" && (
            <RunSettingsPanel onToast={(message) => showToast({ id: genId(), message })} />
          )}
          {current === "employees" && <EmployeeTable />}
          {current === "queue" && user && (
            <div className="flex max-w-5xl flex-col gap-4">
              <SettingsTabHeader title={t("perm.sysadmin.tabQueue")} description={t("settings.head.queueDesc")} />
              {user.isSysadmin ? (
                <ApprovalQueue onToast={showToast} onCountChange={setQueueCount} />
              ) : (
                // 개인별 승인 모음은 추후 구현 — 현재 큐 API는 sysadmin 전용이라 일반 유저엔 안내만.
                <p className="py-16 text-center text-caption text-ink-tertiary">
                  {t("admin.approvalsComingSoon")}
                </p>
              )}
            </div>
          )}
          {current === "depts" && <DepartmentTable />}
          {current === "catalogs" && (
            <CatalogsPanel
              isSysadmin={user?.isSysadmin ?? false}
              onToast={(message) => showToast({ id: genId(), message })}
            />
          )}
          {current === "refs" && <RefAuditPage onToast={(message) => showToast({ id: genId(), message })} />}
          {current === "cleanup" && <MapCleanupPanel onToast={(message) => showToast({ id: genId(), message })} />}
          {current === "localAccounts" && (
            <LocalAccountTable onToast={(message) => showToast({ id: genId(), message })} />
          )}
          {current === "framework" && (
            <FrameworkPanel
              onToast={(message) => showToast({ id: genId(), message })}
              scopeRootIds={user?.isSysadmin ? undefined : user?.categoryAdminRootIds}
            />
          )}
          {current === "tables" && <TableViewer />}
          {current === "batch" && <BatchRunsPanel />}
          {current === "trash" && (
            <div className="flex max-w-5xl flex-col gap-6">
              <SettingsTabHeader title={t("trash.tab")} description={t("trash.desc")} />
              <DeletedMapsPanel
                isSysadmin={user?.isSysadmin ?? false}
                onToast={(message) => showToast({ id: genId(), message })}
              />
              <DeletedGroupsPanel onToast={(message) => showToast({ id: genId(), message })} />
            </div>
          )}
        </main>
      </div>
    </>
  );
}
