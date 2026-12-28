"use client";

// 맵 정리 예고 안내 줄 — 이동 예정일과 "계속 사용" 버튼. 홈 맵 상세와 에디터 상단이 공유한다. (design 2026-12-28)

import { useState } from "react";
import { CalendarClock } from "lucide-react";

import { keepCleanupMaps } from "@/lib/api";
import { humanizeApiError } from "@/lib/api-errors";
import { useI18n } from "@/lib/i18n";
import { formatDay } from "@/lib/map-cleanup";

interface MapCleanupBannerProps {
  mapId: number;
  dueAt: string;
  // editor 이상만 답할 수 있다 — 뷰어에게는 버튼 대신 누구에게 말할지 알린다
  canKeep: boolean;
  onKept: () => void;
  // 에디터 상단은 화면 폭 띠(아래 선만), 홈 상세는 둥근 상자
  isStrip?: boolean;
}

export function MapCleanupBanner({ mapId, dueAt, canKeep, onKept, isStrip = false }: MapCleanupBannerProps) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleKeep = async () => {
    setBusy(true);
    setError(null);
    try {
      const { map_ids: kept } = await keepCleanupMaps([mapId]);
      // 열어 둔 사이 새벽 작업이 옮겼거나 예고가 닫혔으면 빈 목록이 온다 — 남았다고 알리면 7일 뒤 영구 삭제된다
      if (kept.includes(mapId)) onKept();
      else setError(t("cleanup.keepMissed"));
    } catch (err) {
      setError(humanizeApiError(err, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      data-id="map-cleanup-banner"
      className={`flex items-center gap-2 border-notice-border bg-notice text-caption text-warn ${
        isStrip ? "border-b px-4 py-1.5" : "rounded-sm border px-3 py-2"
      }`}
    >
      <CalendarClock size={16} strokeWidth={1.5} className="shrink-0" />
      <span className="shrink-0 font-semibold">{t("cleanup.bannerTitle")}</span>
      <span className="min-w-0 flex-1">
        {error ?? t(canKeep ? "cleanup.bannerBody" : "cleanup.bannerBodyViewer", { due: formatDay(dueAt) })}
      </span>
      {canKeep && (
        <button
          type="button"
          data-id="map-cleanup-keep"
          disabled={busy}
          onClick={() => void handleKeep()}
          className="shrink-0 rounded-sm bg-accent px-3 py-1 text-caption font-semibold text-on-accent hover:bg-accent-focus disabled:opacity-40"
        >
          {t("cleanup.keep")}
        </button>
      )}
    </div>
  );
}
