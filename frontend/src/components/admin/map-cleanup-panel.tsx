"use client";

// 맵 정리 — 시험 삼아 만든 맵을 기준별로 추려 고르고 정리 예고를 보낸다. 설정 > 점검 > 맵 정리 탭, sysadmin 전용. (design 2026-12-28)
// 후보 판정·제외 조건은 서버(map_cleanup.py)가 정하고, 여기서는 거르기·정렬·선택만 한다.

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, BellRing, CalendarClock, RotateCcw, Trash2, TriangleAlert, Users } from "lucide-react";

import { CheckInput } from "@/components/check-input";
import { ConfirmDialog, type ConfirmLine } from "@/components/confirm-dialog";
import { SettingsTabHeader } from "@/components/settings/settings-tab-header";
import {
  cancelCleanupNotices,
  getMapCleanup,
  sendCleanupNotices,
  type CleanupMapRow,
  type CleanupReason,
  type MapCleanupLists,
} from "@/lib/api";
import { humanizeApiError } from "@/lib/api-errors";
import { useI18n } from "@/lib/i18n";
import type { MessageKey } from "@/lib/i18n-messages";
import {
  CLEANUP_REASONS,
  computeDueDate,
  countReasons,
  countRecipients,
  DEFAULT_GRACE_DAYS,
  DEFAULT_QUIET_DAYS,
  formatDay,
  GRACE_DAYS_MAX,
  parseDays,
  QUIET_DAYS_MAX,
  sortCleanupRows,
  type CleanupSort,
  type CleanupSortKey,
} from "@/lib/map-cleanup";
import { useInfiniteSlice } from "@/lib/use-infinite-slice";
import { VERSION_STATUS_LABEL_EN, VERSION_STATUS_TONE } from "@/lib/version-status";
import { ADMIN_HEAD_ROW, ADMIN_ROW, ADMIN_TD, ADMIN_TH, TableCard } from "./admin-table";

const DAY_INPUT_CLASS =
  "w-16 rounded-sm border px-2 py-1 text-right text-caption tabular-nums text-ink outline-none focus:border-accent";

interface MapCleanupPanelProps {
  onToast: (message: string) => void;
}

/** 걸린 기준 칩 묶음 — 미리 선택되는 두 기준만 강조색. */
function ReasonChips({ reasons }: { reasons: CleanupReason[] }) {
  const { t } = useI18n();
  return (
    <span className="flex flex-wrap gap-1">
      {reasons.map((reason) => (
        <span
          key={reason}
          className={`whitespace-nowrap rounded-full px-2 py-0.5 text-fine ${
            reason === "few_nodes" || reason === "few_steps"
              ? "bg-accent-tint text-accent"
              : "bg-ink/5 text-ink-secondary"
          }`}
        >
          {t(`cleanup.reason.${reason}` as MessageKey)}
        </span>
      ))}
    </span>
  );
}

/** 맵 이름 아래 둘째 줄 — 가장 나중 버전의 상태·이름과 나머지 버전 수. 열로 두면 1440px에서 표가 넘친다. */
function VersionLine({ row }: { row: CleanupMapRow }) {
  const { t } = useI18n();
  const status = row.latest_version_status;
  return (
    <div
      data-id={`cleanup-version-${row.map_id}`}
      className="mt-1 flex items-center gap-1.5 whitespace-nowrap text-fine text-ink-secondary"
    >
      {status && (
        <span title={t("cleanup.latestVersion")} className={`rounded-full px-2 py-0.5 ${VERSION_STATUS_TONE[status].pill}`}>
          {VERSION_STATUS_LABEL_EN[status]}
        </span>
      )}
      {row.latest_version_label && (
        <span className="max-w-[12rem] truncate leading-snug" title={row.latest_version_label}>
          {row.latest_version_label}
        </span>
      )}
      {row.version_count > 1 && (
        <span className="text-ink-tertiary">{t("cleanup.moreVersions", { n: row.version_count - 1 })}</span>
      )}
    </div>
  );
}

/** 맵 이름 셀 — 새 창으로 열어 고르던 목록을 잃지 않게 한다. */
function MapNameCell({ row }: { row: CleanupMapRow }) {
  const { t } = useI18n();
  return (
    <td className={ADMIN_TD}>
      <div className="flex max-w-[20rem] items-center gap-2">
        <Link
          href={`/maps/${row.map_id}`}
          target="_blank"
          title={row.name}
          data-id={`cleanup-map-${row.map_id}`}
          className="min-w-0 truncate hover:text-accent hover:underline"
        >
          {row.name}
        </Link>
        {row.kept_at && (
          <span
            title={t("cleanup.keptTip")}
            className="shrink-0 whitespace-nowrap rounded-full bg-added/10 px-2 py-0.5 text-fine text-added"
          >
            {t("cleanup.kept", { day: formatDay(row.kept_at) })}
          </span>
        )}
      </div>
      <VersionLine row={row} />
    </td>
  );
}

/** 이 맵이 서브프로세스로 쓰는 다른 맵 — 첫 이름과 나머지 수, 전체는 툴팁. */
function LinkedMapsCell({ row }: { row: CleanupMapRow }) {
  const { t } = useI18n();
  const [first, ...others] = row.linked_map_names;
  return (
    <td className={ADMIN_TD} data-id={`cleanup-linked-${row.map_id}`}>
      {first === undefined ? (
        <span className="text-ink-tertiary">{t("cleanup.noLinked")}</span>
      ) : (
        <div className="flex items-center gap-1.5 whitespace-nowrap" title={row.linked_map_names.join(", ")}>
          <span className="max-w-[8rem] truncate">{first}</span>
          {others.length > 0 && (
            <span className="text-fine text-ink-tertiary">{t("cleanup.moreLinked", { n: others.length })}</span>
          )}
        </div>
      )}
    </td>
  );
}

function PeopleCell({ row }: { row: CleanupMapRow }) {
  const { t } = useI18n();
  const [first, ...others] = row.recipients;
  if (!first) {
    return (
      <td className={ADMIN_TD}>
        <span title={t("cleanup.noPeopleTip")} className="whitespace-nowrap rounded-full bg-notice px-2 py-0.5 text-fine text-warn">
          {t("cleanup.noPeople")}
        </span>
      </td>
    );
  }
  return (
    <td className={ADMIN_TD}>
      <span className="block max-w-[14rem] truncate" title={row.recipients.map((person) => person.name).join(", ")}>
        {others.length > 0 ? t("cleanup.morePeople", { name: first.name, n: others.length }) : first.name}
      </span>
    </td>
  );
}

export function MapCleanupPanel({ onToast }: MapCleanupPanelProps) {
  const { t } = useI18n();
  const [lists, setLists] = useState<MapCleanupLists | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [quietText, setQuietText] = useState(String(DEFAULT_QUIET_DAYS));
  const [graceText, setGraceText] = useState(String(DEFAULT_GRACE_DAYS));
  const [reasonFilter, setReasonFilter] = useState<CleanupReason | null>(null);
  const [sort, setSort] = useState<CleanupSort>({ key: "last_activity_at", desc: false });
  const [picked, setPicked] = useState<ReadonlySet<number>>(new Set());
  const [isConfirming, setIsConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  // 처음 열 때와 기간을 바꿨을 때만 추천 맵을 미리 고른다 — 보내기·취소 뒤 다시 읽을 때 고르면 일부러 뺀 맵이 되살아난다
  const shouldPreselectRef = useRef(true);
  // 예정일 미리보기 기준 시각 — 렌더 중 Date.now()는 순수성 규칙 위반이라 열 때와 확인 창을 열 때 적는다(자정을 넘긴 탭)
  const [nowMs, setNowMs] = useState(() => Date.now());

  const quietDays = parseDays(quietText, QUIET_DAYS_MAX);
  const graceDays = parseDays(graceText, GRACE_DAYS_MAX);

  useEffect(() => {
    if (quietDays === null) return undefined;
    let active = true;
    getMapCleanup(quietDays)
      .then((result) => {
        if (!active) return;
        setLists(result);
        if (shouldPreselectRef.current) {
          shouldPreselectRef.current = false;
          setPicked(new Set(result.candidates.filter((row) => row.preselected).map((row) => row.map_id)));
        }
        setLoadError(null);
      })
      .catch((err: unknown) => {
        if (active) setLoadError(err);
      });
    return () => {
      active = false;
    };
  }, [quietDays, reloadKey]);

  const candidates = lists?.candidates ?? [];
  const scheduled = lists?.scheduled ?? [];
  const counts = countReasons(candidates);
  const rows = sortCleanupRows(
    reasonFilter === null ? candidates : candidates.filter((row) => row.reasons.includes(reasonFilter)),
    sort,
  );
  const { visible, hasMore, sentinelRef } = useInfiniteSlice(rows, `${reasonFilter}:${sort.key}:${sort.desc}`);
  const chosen = candidates.filter((row) => picked.has(row.map_id));
  const listedChosen = rows.filter((row) => picked.has(row.map_id));
  const hiddenChosen = chosen.length - listedChosen.length;
  const dueDate = graceDays === null ? null : computeDueDate(nowMs, graceDays);

  const toggle = (id: number) => {
    setPicked((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  };
  // 보냈거나 취소한 맵은 선택에서 뺀다 — 남기면 취소한 맵이 체크된 채 후보로 돌아와 다음 예고에 섞인다
  const unpick = (ids: readonly number[]) => {
    setPicked((prev) => new Set([...prev].filter((id) => !ids.includes(id))));
  };
  const toggleListed = () => {
    const isAll = listedChosen.length === rows.length;
    setPicked((prev) => {
      const next = new Set(prev);
      for (const row of rows) {
        if (isAll) next.delete(row.map_id);
        else next.add(row.map_id);
      }
      return next;
    });
  };

  const handleSend = async () => {
    if (busy || graceDays === null || quietDays === null || chosen.length === 0) return;
    setBusy(true);
    try {
      const result = await sendCleanupNotices(chosen.map((row) => row.map_id), graceDays, quietDays);
      unpick(result.created);
      const sent = t("cleanup.sent", { n: result.created.length, people: result.notified });
      onToast(result.skipped.length > 0 ? `${sent} ${t("cleanup.sentSkipped", { n: result.skipped.length })}` : sent);
      setReloadKey((key) => key + 1);
    } catch (err) {
      onToast(humanizeApiError(err, t));
    } finally {
      setBusy(false);
      setIsConfirming(false);
    }
  };

  const handleCancel = async (mapId: number) => {
    setBusy(true);
    try {
      await cancelCleanupNotices([mapId]);
      unpick([mapId]);
      onToast(t("cleanup.cancelled"));
      setReloadKey((key) => key + 1);
    } catch (err) {
      onToast(humanizeApiError(err, t));
    } finally {
      setBusy(false);
    }
  };

  const renderSortHead = (key: CleanupSortKey, labelKey: MessageKey, tip?: string) => {
    const isActive = sort.key === key;
    const SortIcon = sort.desc ? ArrowDown : ArrowUp;
    return (
      <th className={ADMIN_TH} aria-sort={isActive ? (sort.desc ? "descending" : "ascending") : "none"}>
        <button
          type="button"
          data-id={`cleanup-sort-${key}`}
          title={tip}
          onClick={() => setSort({ key, desc: isActive ? !sort.desc : false })}
          className={`inline-flex items-center gap-1 whitespace-nowrap hover:text-ink ${isActive ? "text-ink" : ""}`}
        >
          {t(labelKey)}
          {isActive && <SortIcon size={12} strokeWidth={1.5} />}
        </button>
      </th>
    );
  };

  const noPeopleCount = chosen.filter((row) => row.recipients.length === 0).length;
  const confirmLines: ConfirmLine[] = [
    { icon: <Users size={14} strokeWidth={1.5} />, text: t("cleanup.confirmPeople", { n: countRecipients(chosen) }) },
    { icon: <Trash2 size={14} strokeWidth={1.5} />, text: t("cleanup.confirmDue", { due: dueDate ?? "" }) },
    { icon: <RotateCcw size={14} strokeWidth={1.5} />, text: t("cleanup.confirmTrash") },
    ...(noPeopleCount > 0
      ? [{
          icon: <TriangleAlert size={14} strokeWidth={1.5} />,
          text: t("cleanup.confirmNoPeople", { n: noPeopleCount }),
          tone: "error" as const,
        }]
      : []),
  ];

  return (
    <div className="flex flex-col gap-6" data-id="map-cleanup-panel">
      <SettingsTabHeader title={t("cleanup.tab")} description={t("cleanup.desc")} />
      {loadError !== null && (
        <p data-id="cleanup-error" className="text-caption text-error">
          {humanizeApiError(loadError, t)}
        </p>
      )}

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-caption-title text-ink">
            {t("cleanup.candidates")} <span className="text-ink-tertiary">{candidates.length}</span>
          </h3>
          <label className="flex items-center gap-2 text-caption text-ink-secondary">
            {t("cleanup.quietBefore")}
            <input
              type="number"
              min={1}
              max={QUIET_DAYS_MAX}
              data-id="cleanup-quiet-days"
              value={quietText}
              onChange={(event) => {
                shouldPreselectRef.current = true;
                setQuietText(event.target.value);
              }}
              className={`${DAY_INPUT_CLASS} ${quietDays === null ? "border-error" : "border-hairline"}`}
            />
            {t("cleanup.quietAfter")}
          </label>
        </div>
        <p data-id="cleanup-excluded-hint" className="text-fine leading-snug text-ink-tertiary">
          {t("cleanup.excludedHint")}
        </p>
        {quietDays === null && (
          <p className="text-right text-fine text-error">{t("cleanup.daysInvalid", { max: QUIET_DAYS_MAX })}</p>
        )}

        <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("cleanup.col.reasons")}>
          {[null, ...CLEANUP_REASONS].map((reason) => {
            const isOn = reasonFilter === reason;
            return (
              <button
                key={reason ?? "all"}
                type="button"
                data-id={`cleanup-filter-${reason ?? "all"}`}
                aria-pressed={isOn}
                onClick={() => setReasonFilter(reason)}
                className={`rounded-full border px-3 py-1 text-fine ${
                  isOn
                    ? "border-accent-tint-border bg-accent-tint text-accent"
                    : "border-hairline text-ink-secondary hover:bg-surface-alt"
                }`}
              >
                {t((reason === null ? "cleanup.reasonAll" : `cleanup.reason.${reason}`) as MessageKey)}{" "}
                {reason === null ? candidates.length : counts[reason]}
              </button>
            );
          })}
        </div>

        {/* 선택·유예·보내기 — 표가 길어도 손이 닿게 스크롤 위쪽에 붙는다 */}
        <div className="sticky -top-6 z-10 flex flex-wrap items-center gap-3 rounded-md border border-hairline bg-surface-alt px-4 py-2.5 text-caption text-ink-secondary">
          <span data-id="cleanup-selected" className="font-semibold text-ink">
            {t("cleanup.selected", { n: chosen.length })}
          </span>
          {hiddenChosen > 0 && <span className="text-fine">{t("cleanup.selectedHidden", { n: hiddenChosen })}</span>}
          <label className="ml-auto flex items-center gap-2">
            {t("cleanup.graceBefore")}
            <input
              type="number"
              min={1}
              max={GRACE_DAYS_MAX}
              data-id="cleanup-grace-days"
              value={graceText}
              onChange={(event) => setGraceText(event.target.value)}
              className={`${DAY_INPUT_CLASS} bg-surface ${graceDays === null ? "border-error" : "border-hairline"}`}
            />
            {t("cleanup.graceAfter")}
          </label>
          <span data-id="cleanup-due-hint" className={`text-fine ${dueDate === null ? "text-error" : "text-ink-tertiary"}`}>
            {dueDate === null ? t("cleanup.daysInvalid", { max: GRACE_DAYS_MAX }) : t("cleanup.dueHint", { due: dueDate })}
          </span>
          <button
            type="button"
            data-id="cleanup-send"
            disabled={busy || chosen.length === 0 || graceDays === null || quietDays === null}
            onClick={() => {
              setNowMs(Date.now());
              setIsConfirming(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-sm bg-accent px-3 py-1.5 text-caption font-semibold text-on-accent hover:bg-accent-focus disabled:opacity-40"
          >
            <BellRing size={14} strokeWidth={1.5} />
            {t("cleanup.send")}
          </button>
        </div>

        <TableCard>
          <thead>
            <tr className={ADMIN_HEAD_ROW}>
              <th className={`${ADMIN_TH} w-10`}>
                <CheckInput
                  className="block"
                  data-id="cleanup-check-all"
                  aria-label={t("cleanup.selectAll")}
                  checked={rows.length > 0 && listedChosen.length === rows.length}
                  indeterminate={listedChosen.length > 0}
                  disabled={rows.length === 0}
                  onChange={toggleListed}
                />
              </th>
              {renderSortHead("name", "cleanup.col.map")}
              <th className={ADMIN_TH}>{t("cleanup.col.reasons")}</th>
              <th className={ADMIN_TH} title={t("cleanup.col.linkedTip")}>{t("cleanup.col.linked")}</th>
              {renderSortHead("node_count", "cleanup.col.nodes", t("cleanup.col.nodesTip"))}
              {renderSortHead("last_activity_at", "cleanup.col.lastEdit")}
              {renderSortHead("created_at", "cleanup.col.created")}
              <th className={ADMIN_TH}>{t("cleanup.col.people")}</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((row) => (
              <tr key={row.map_id} data-id={`cleanup-row-${row.map_id}`} className={ADMIN_ROW}>
                <td className={ADMIN_TD}>
                  <CheckInput
                    className="block"
                    data-id={`cleanup-check-${row.map_id}`}
                    aria-label={t("cleanup.selectOne", { name: row.name })}
                    checked={picked.has(row.map_id)}
                    onChange={() => toggle(row.map_id)}
                  />
                </td>
                <MapNameCell row={row} />
                <td className={ADMIN_TD}>
                  <ReasonChips reasons={row.reasons} />
                </td>
                <LinkedMapsCell row={row} />
                <td className={`${ADMIN_TD} whitespace-nowrap tabular-nums`}>
                  {t("cleanup.nodesSteps", { nodes: row.node_count, steps: row.step_count })}
                </td>
                <td className={`${ADMIN_TD} whitespace-nowrap tabular-nums`}>{formatDay(row.last_activity_at)}</td>
                <td className={`${ADMIN_TD} whitespace-nowrap tabular-nums`}>{formatDay(row.created_at)}</td>
                <PeopleCell row={row} />
              </tr>
            ))}
            {hasMore && (
              <tr ref={sentinelRef}>
                <td className={ADMIN_TD} colSpan={8} />
              </tr>
            )}
            {lists !== null && rows.length === 0 && (
              <tr>
                <td data-id="cleanup-empty" className={`${ADMIN_TD} text-center text-ink-tertiary`} colSpan={8}>
                  {t("cleanup.empty")}
                </td>
              </tr>
            )}
          </tbody>
        </TableCard>
      </section>

      <section className="flex flex-col gap-3">
        <h3 className="text-caption-title text-ink">
          {t("cleanup.scheduled")} <span className="text-ink-tertiary">{scheduled.length}</span>
        </h3>
        <TableCard>
          <thead>
            <tr className={ADMIN_HEAD_ROW}>
              <th className={ADMIN_TH}>{t("cleanup.col.map")}</th>
              <th className={ADMIN_TH}>{t("cleanup.col.reasons")}</th>
              <th className={ADMIN_TH} title={t("cleanup.col.linkedTip")}>{t("cleanup.col.linked")}</th>
              <th className={ADMIN_TH}>{t("cleanup.col.due")}</th>
              <th className={ADMIN_TH}>{t("cleanup.col.people")}</th>
              <th className={ADMIN_TH} />
            </tr>
          </thead>
          <tbody>
            {scheduled.map((row) => (
              <tr key={row.map_id} data-id={`cleanup-scheduled-${row.map_id}`} className={ADMIN_ROW}>
                <MapNameCell row={row} />
                <td className={ADMIN_TD}>
                  <ReasonChips reasons={row.reasons} />
                </td>
                <LinkedMapsCell row={row} />
                <td className={`${ADMIN_TD} whitespace-nowrap tabular-nums`}>{formatDay(row.due_at)}</td>
                <PeopleCell row={row} />
                <td className={`${ADMIN_TD} text-right`}>
                  <button
                    type="button"
                    data-id={`cleanup-cancel-${row.map_id}`}
                    disabled={busy}
                    onClick={() => void handleCancel(row.map_id)}
                    className="whitespace-nowrap rounded-sm border border-hairline px-2.5 py-1 text-fine text-ink-secondary hover:bg-surface-alt hover:text-ink disabled:opacity-40"
                  >
                    {t("cleanup.cancel")}
                  </button>
                </td>
              </tr>
            ))}
            {lists !== null && scheduled.length === 0 && (
              <tr>
                <td className={`${ADMIN_TD} text-center text-ink-tertiary`} colSpan={6}>
                  {t("cleanup.scheduledEmpty")}
                </td>
              </tr>
            )}
          </tbody>
        </TableCard>
      </section>

      {isConfirming && (
        <ConfirmDialog
          icon={<CalendarClock size={18} strokeWidth={1.5} />}
          title={t("cleanup.confirmTitle", { n: chosen.length })}
          lines={confirmLines}
          confirmLabel={t("cleanup.send")}
          cancelLabel={t("common.cancel")}
          onConfirm={() => void handleSend()}
          onClose={() => setIsConfirming(false)}
        />
      )}
    </div>
  );
}
