"use client";

// 필수 항목 표시 — 비었으면 빨간 "필수" 필, 채우면 초록 체크로 바뀐다. 새 맵 만들기 창의 라벨 옆.

import { Check } from "lucide-react";

import { useI18n } from "@/lib/i18n";

interface RequiredBadgeProps {
  filled: boolean;
  dataId: string;
}

export function RequiredBadge({ filled, dataId }: RequiredBadgeProps) {
  const { t } = useI18n();
  if (filled) {
    return (
      <span data-id={dataId} data-filled="true" title={t("perm.requiredDone")} className="inline-flex h-4 items-center text-added">
        <Check size={14} strokeWidth={2} aria-label={t("perm.requiredDone")} />
      </span>
    );
  }
  return (
    <span
      data-id={dataId}
      data-filled="false"
      className="inline-flex h-4 items-center rounded-full bg-error px-1.5 text-[11px] font-semibold leading-none text-on-accent"
    >
      {t("perm.requiredBadge")}
    </span>
  );
}
