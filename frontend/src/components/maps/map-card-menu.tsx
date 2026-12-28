"use client";

// 홈 맵 카드 우클릭 메뉴 — 맵 설정·삭제. 동작과 권한(삭제는 오너만)은 맵 상세 하단 버튼과 같다.

import { useRouter } from "next/navigation";
import { Settings, Trash2 } from "lucide-react";

import type { MapSummary } from "@/lib/api";
import { ContextMenu } from "@/components/context-menu";
import { useI18n } from "@/lib/i18n";

interface MapCardMenuProps {
  map: MapSummary;
  x: number;
  y: number;
  onDelete: (map: MapSummary) => void;
  onClose: () => void;
}

export function MapCardMenu({ map, x, y, onDelete, onClose }: MapCardMenuProps) {
  const { t } = useI18n();
  const router = useRouter();
  return (
    <ContextMenu
      x={x}
      y={y}
      onClose={onClose}
      items={[
        { title: map.name },
        { label: t("perm.settingsTitle"), icon: Settings, onSelect: () => router.push(`/maps/${map.id}/settings`) },
        ...(map.my_role === "owner"
          ? [{ label: t("home.delete"), icon: Trash2, danger: true, onSelect: () => onDelete(map) }]
          : []),
      ]}
    />
  );
}
