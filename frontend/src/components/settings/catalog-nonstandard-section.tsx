"use client";

// 카탈로그 비표준 값 구역 — 목록과 표기가 다른 저장값을 건수와 함께 보이고, 목록 값으로 모든 버전에서 일괄로 바꾸거나 목록 초안에 추가한다 (design 2026-12-14 §E).
// sysadmin 전용(호출자가 비sysadmin에게는 그리지 않는다). 바꾸기는 카드 초안이 저장된 상태에서만 — 바꾸기 뒤 목록을 다시 읽으면
// 카드가 서버 값으로 초안을 맞춰 미저장 변경이 사라진다.

import { Replace, X } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { CheckInput } from "@/components/check-input";
import { ModalBackdrop } from "@/components/modal-backdrop";
import { SearchSelect } from "@/components/search-select";
import {
  listCatalogNonstandardValues,
  replaceCatalogValue,
  type CatalogKind,
  type CatalogNonstandardValue,
  type CatalogReplaceResult,
} from "@/lib/api";
import { humanizeApiError } from "@/lib/api-errors";
import { useI18n } from "@/lib/i18n";

const ROW_BUTTON =
  "inline-flex shrink-0 items-center gap-1 rounded-sm border border-hairline px-2 py-1 text-fine text-ink hover:bg-surface disabled:opacity-40";

export interface CatalogDraftApi {
  addToDraft: (value: string) => void;
  isInDraft: (value: string) => boolean;
  // 카드에 미저장 변경이 있으면 바꾸기를 막는다(바꾸기 뒤 재조회가 초안을 덮는다)
  isDirty: boolean;
}

interface CatalogNonstandardSectionProps {
  kind: CatalogKind;
  // 바꾸기 대상 — 저장된 목록의 정식 표기(lib/catalogs listReplaceTargets)
  targets: string[];
  draft: CatalogDraftApi;
  // 카드 저장·바꾸기마다 올라가는 값 — 목록에 추가한 값이 저장되거나 바뀐 값이 사라지므로 다시 읽는다
  reloadKey: number;
  onReplaced: () => void;
  onToast: (message: string) => void;
}

export function CatalogNonstandardSection({ kind, targets, draft, reloadKey, onReplaced, onToast }: CatalogNonstandardSectionProps) {
  const { t } = useI18n();
  const [rows, setRows] = useState<CatalogNonstandardValue[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [replacing, setReplacing] = useState<CatalogNonstandardValue | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let alive = true;
    void listCatalogNonstandardValues(kind)
      .then((next) => {
        if (!alive) return;
        setRows(next);
        setError(null);
      })
      .catch((err: unknown) => {
        if (alive) setError(err);
      });
    return () => {
      alive = false;
    };
  }, [kind, reloadKey, retryKey]);

  const dataId = `catalog-nonstandard-${kind}`;
  return (
    <section data-id={dataId} className="flex flex-col gap-2 rounded-md border border-hairline bg-surface-alt p-3">
      <div className="flex flex-col gap-0.5">
        <h3 className="text-caption-title text-ink">
          {t("catalog.nonstandard.title")}
          {rows !== null && rows.length > 0 && <span className="ml-1.5 text-caption-strong text-ink-tertiary">{rows.length}</span>}
        </h3>
        <p className="text-fine text-ink-tertiary">{t("catalog.nonstandard.hint")}</p>
      </div>
      {error !== null ? (
        <div className="flex items-center gap-2">
          <p data-id={`${dataId}-error`} className="text-caption text-error">{humanizeApiError(error, t)}</p>
          <button
            type="button"
            data-id={`${dataId}-retry`}
            className={ROW_BUTTON}
            onClick={() => {
              setError(null);
              setRetryKey((n) => n + 1);
            }}
          >
            {t("catalog.nonstandard.retry")}
          </button>
        </div>
      ) : rows === null ? (
        <p data-id={`${dataId}-loading`} className="text-caption text-ink-tertiary">{t("catalog.nonstandard.loading")}</p>
      ) : rows.length === 0 ? (
        <p data-id={`${dataId}-empty`} className="text-caption text-ink-tertiary">{t("catalog.nonstandard.empty")}</p>
      ) : (
        <ul data-id={`${dataId}-list`} className="scroll-soft flex max-h-80 flex-col overflow-y-auto">
          {rows.map((row) => {
            // 별칭·대소문자로 맞는 값(suggested)은 이미 목록에 있는 항목의 다른 표기라 목록 추가 대상이 아니다
            const canAdd = row.suggested === null && !draft.isInDraft(row.value);
            return (
              <li
                key={row.value}
                data-id={`${dataId}-row`}
                data-value={row.value}
                className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 border-t border-divider px-1 py-1.5 first:border-t-0"
              >
                <div className="flex min-w-0 flex-col">
                  <span title={row.value} className="truncate text-caption text-ink">{row.value}</span>
                  {row.suggested !== null && (
                    <span className="truncate text-fine text-ink-tertiary">{t("catalog.nonstandard.suggested", { value: row.suggested })}</span>
                  )}
                </div>
                <span className="text-fine tabular-nums text-ink-tertiary">
                  {t("catalog.nonstandard.usage", { nodes: row.node_count, maps: row.map_count })}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    data-id={`${dataId}-replace`}
                    data-value={row.value}
                    className={ROW_BUTTON}
                    disabled={draft.isDirty || targets.length === 0}
                    title={draft.isDirty ? t("catalog.nonstandard.saveFirst") : undefined}
                    onClick={() => setReplacing(row)}
                  >
                    <Replace size={14} strokeWidth={1.5} />
                    {t("catalog.nonstandard.replace")}
                  </button>
                  {canAdd && (
                    <button
                      type="button"
                      data-id={`${dataId}-add`}
                      data-value={row.value}
                      className={ROW_BUTTON}
                      onClick={() => draft.addToDraft(row.value)}
                    >
                      {t("catalog.nonstandard.addToList")}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {replacing !== null && (
        <CatalogReplaceDialog
          kind={kind}
          row={replacing}
          targets={targets}
          onClose={() => setReplacing(null)}
          onDone={(result) => {
            setReplacing(null);
            onToast(t("catalog.nonstandard.done", { nodes: result.nodes, maps: result.maps, versions: result.versions }));
            onReplaced(); // 호출자가 reloadKey를 올려 이 목록도 다시 읽는다
          }}
        />
      )}
    </section>
  );
}

interface CatalogReplaceDialogProps {
  kind: CatalogKind;
  row: CatalogNonstandardValue;
  targets: string[];
  onClose: () => void;
  onDone: (result: CatalogReplaceResult) => void;
}

function CatalogReplaceDialog({ kind, row, targets, onClose, onDone }: CatalogReplaceDialogProps) {
  const { t } = useI18n();
  const [target, setTarget] = useState(row.suggested !== null && targets.includes(row.suggested) ? row.suggested : "");
  const [addAlias, setAddAlias] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 단일 닫기 경로 — X·백드롭 mousedown·Esc. 적용 중에 닫으면 늦게 온 응답이 언마운트 뒤 상태를 건드린다
  const handleClose = () => {
    if (busy) return;
    onClose();
  };
  const apply = async () => {
    if (target === "") return;
    setBusy(true);
    setError(null);
    try {
      const result = await replaceCatalogValue(kind, { value: row.value, to: target, add_alias: addAlias });
      onDone(result);
    } catch (err) {
      setError(humanizeApiError(err, t));
      setBusy(false);
    }
  };

  return createPortal(
    <ModalBackdrop onClose={handleClose} className="fixed inset-0 z-[1200] flex items-center justify-center bg-ink/20 px-4 backdrop-blur-sm">
      <div
        data-id="catalog-nonstandard-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="catalog-nonstandard-dialog-title"
        className="summary-card-in flex w-full max-w-md flex-col gap-4 rounded-md border p-6 glass glass-dense"
      >
        <div className="flex items-start justify-between gap-2">
          <h2 id="catalog-nonstandard-dialog-title" className="text-body-strong text-ink">{t("catalog.nonstandard.dialogTitle")}</h2>
          <button
            type="button"
            data-id="catalog-nonstandard-dialog-close"
            aria-label={t("summary.close")}
            className="shrink-0 rounded-xs p-0.5 text-ink-tertiary hover:bg-surface-alt"
            onClick={handleClose}
          >
            <X size={14} strokeWidth={1.5} />
          </button>
        </div>
        <p data-id="catalog-nonstandard-dialog-value" className="rounded-sm border border-hairline bg-surface px-2 py-1 text-caption text-ink [overflow-wrap:anywhere]">
          {row.value}
        </p>
        <div className="flex flex-col gap-1.5 text-caption text-ink" data-id="catalog-nonstandard-dialog-target">
          {t("catalog.nonstandard.target")}
          <SearchSelect
            value={target}
            options={targets.map((value) => ({ value, label: value }))}
            emptyLabel={t("catalog.nonstandard.targetEmpty")}
            placeholder={t("field.searchPlaceholder")}
            onChange={setTarget}
          />
        </div>
        <label className="flex items-center gap-2 text-caption text-ink">
          <CheckInput
            data-id="catalog-nonstandard-dialog-alias"
            checked={addAlias}
            onChange={() => setAddAlias((prev) => !prev)}
          />
          {t("catalog.nonstandard.addAlias")}
        </label>
        <p data-id="catalog-nonstandard-dialog-impact" className="text-fine text-ink-secondary">
          {t("catalog.nonstandard.impact", { nodes: row.node_count, maps: row.map_count, versions: row.version_count })}
        </p>
        {error !== null && <p data-id="catalog-nonstandard-dialog-error" className="text-caption text-error">{error}</p>}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            data-id="catalog-nonstandard-dialog-cancel"
            className="rounded-sm border border-hairline px-3 py-1.5 text-caption text-ink-secondary hover:bg-surface-alt"
            onClick={handleClose}
          >
            {t("catalog.nonstandard.cancel")}
          </button>
          <button
            type="button"
            data-id="catalog-nonstandard-dialog-apply"
            disabled={busy || target === ""}
            className="rounded-sm bg-accent px-3 py-1.5 text-caption font-semibold text-on-accent hover:bg-accent-focus disabled:opacity-40"
            onClick={() => void apply()}
          >
            {t("catalog.nonstandard.apply")}
          </button>
        </div>
      </div>
    </ModalBackdrop>,
    document.body,
  );
}
