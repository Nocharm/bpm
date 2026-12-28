"use client";

// 맵 정리 알림 속 맵 목록 — 받은 사람이 체크박스로 계속 쓸 맵을 고른다. 알림함(인박스) 상세가 쓴다. (사용자 결정 2026-12-28)
// 알림은 보낸 때의 목록이라 줄마다 지금 상태를 서버에 되물어 보인다(그사이 수정·취소·복구된 맵 구분).

import Link from "next/link";
import { useEffect, useState } from "react";

import { CheckInput } from "@/components/check-input";
import { keepCleanupMaps, listCleanupNoticeStates, type CleanupNoticeState, type CleanupState, type NotificationMapEntry } from "@/lib/api";
import { humanizeApiError } from "@/lib/api-errors";
import { useI18n } from "@/lib/i18n";
import type { MessageKey } from "@/lib/i18n-messages";
import { formatDay } from "@/lib/map-cleanup";

type RowState = CleanupState | "gone"; // gone = 영구삭제됐거나 편집 권한을 잃어 서버가 돌려주지 않은 맵

const STATE_CLASS: Record<RowState, string> = {
  scheduled: "bg-notice text-warn",
  kept: "bg-added/10 text-added",
  edited: "bg-added/10 text-added",
  excluded: "bg-added/10 text-added",
  restored: "bg-added/10 text-added",
  cancelled: "bg-ink/5 text-ink-secondary",
  deleted: "bg-error/10 text-error",
  trashed: "bg-error/10 text-error",
  gone: "bg-ink/5 text-ink-tertiary",
};

const CLOSED_TO_OPEN: ReadonlySet<RowState> = new Set(["deleted", "trashed", "gone"]); // 맵 화면이 열리지 않는 상태

interface MapCleanupNoticeListProps {
  entries: NotificationMapEntry[];
  // 휴지통으로 옮긴 뒤의 알림이면 고르기 대신 휴지통 링크를 둔다
  isTrashed: boolean;
}

export function MapCleanupNoticeList({ entries, isTrashed }: MapCleanupNoticeListProps) {
  const { t } = useI18n();
  const [states, setStates] = useState<Map<number, CleanupNoticeState> | null>(null);
  const [picked, setPicked] = useState<ReadonlySet<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isLoadFailed, setIsLoadFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  // 알림 목록은 주기적으로 다시 받아 entries 참조가 바뀐다 — 값으로 비교해 같은 목록을 되묻지 않는다
  const idKey = entries.map((entry) => entry.notice_id ?? 0).join(",");

  useEffect(() => {
    let active = true;
    listCleanupNoticeStates(idKey.split(",").map(Number))
      .then((rows) => {
        if (!active) return;
        setStates(new Map(rows.map((row) => [row.notice_id, row])));
        setIsLoadFailed(false);
      })
      .catch(() => {
        if (active) setIsLoadFailed(true);
      });
    return () => {
      active = false;
    };
  }, [idKey, reloadKey]);

  const rows = entries.map((entry) => {
    const current = states?.get(entry.notice_id ?? 0);
    const state: RowState | null = states === null ? null : (current?.state ?? "gone");
    return { id: entry.id, name: current?.name ?? entry.name, state, dueAt: current?.due_at ?? null };
  });
  const open = rows.filter((row) => row.state === "scheduled");
  const chosen = open.filter((row) => picked.has(row.id));

  const toggle = (id: number) => {
    setPicked((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  };

  const handleKeep = async () => {
    setBusy(true);
    setError(null);
    try {
      await keepCleanupMaps(chosen.map((row) => row.id));
      setPicked(new Set());
      setReloadKey((key) => key + 1);
    } catch (err) {
      setError(humanizeApiError(err, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-3 flex flex-col gap-2" data-id="cleanup-notice-list">
      {!isTrashed && states !== null && (
        <p className="text-fine leading-snug text-ink-secondary">
          {open.length > 0 ? t("cleanup.pickHint") : t("cleanup.doneHint")}
        </p>
      )}
      {!isTrashed && open.length > 1 && (
        <label className="flex cursor-pointer items-center gap-2 px-3 text-caption text-ink-secondary">
          <CheckInput
            data-id="cleanup-notice-all"
            checked={chosen.length === open.length}
            indeterminate={chosen.length > 0}
            onChange={() => setPicked(chosen.length === open.length ? new Set() : new Set(open.map((row) => row.id)))}
          />
          {t("cleanup.selectAll")}
        </label>
      )}
      <ul className="scroll-soft max-h-80 divide-y divide-divider overflow-y-auto rounded-sm border border-hairline bg-surface">
        {rows.map((row) => (
          <li key={row.id} data-id={`cleanup-notice-row-${row.id}`} className="flex items-center gap-2 px-3 py-2">
            {!isTrashed && (
              <CheckInput
                data-id={`cleanup-notice-check-${row.id}`}
                aria-label={t("cleanup.selectOne", { name: row.name })}
                checked={row.state === "scheduled" && picked.has(row.id)}
                disabled={row.state !== "scheduled" || busy}
                onChange={() => toggle(row.id)}
              />
            )}
            {row.state === null || CLOSED_TO_OPEN.has(row.state) ? (
              <span className="min-w-0 flex-1 truncate text-caption text-ink-secondary" title={row.name}>
                {row.name}
              </span>
            ) : (
              <Link
                href={`/maps/${row.id}`}
                title={row.name}
                className="min-w-0 flex-1 truncate text-caption text-ink hover:text-accent hover:underline"
              >
                {row.name}
              </Link>
            )}
            {row.state !== null && (
              <span className={`shrink-0 rounded-full px-2 py-0.5 text-fine ${STATE_CLASS[row.state]}`}>
                {t(`cleanup.state.${row.state}` as MessageKey, { due: formatDay(row.dueAt) })}
              </span>
            )}
          </li>
        ))}
      </ul>
      {(error || isLoadFailed) && (
        <p data-id="cleanup-notice-error" className="text-fine text-error">
          {error ?? t("cleanup.loadFailed")}
        </p>
      )}
      {isTrashed ? (
        <div className="flex items-center gap-3">
          <Link
            href="/settings?tab=trash"
            data-id="cleanup-notice-trash"
            className="inline-flex items-center rounded-sm bg-accent px-3 py-1.5 text-caption text-on-accent hover:bg-accent-focus"
          >
            {t("cleanup.openTrash")}
          </Link>
          <span className="text-fine text-ink-tertiary">{t("cleanup.trashHint")}</span>
        </div>
      ) : (
        open.length > 0 && (
          <button
            type="button"
            data-id="cleanup-notice-keep"
            disabled={busy || chosen.length === 0}
            onClick={() => void handleKeep()}
            className="self-start rounded-sm bg-accent px-3 py-1.5 text-caption font-semibold text-on-accent hover:bg-accent-focus disabled:opacity-40"
          >
            {t("cleanup.keepSelected", { n: chosen.length })}
          </button>
        )
      )}
    </div>
  );
}
