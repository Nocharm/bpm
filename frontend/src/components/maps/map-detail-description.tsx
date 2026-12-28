"use client";

// 홈 맵 상세 — 설명 섹션. 헤더(아이콘·제목) + 고정 높이 클립(넘치면 페이드·펼치기). 상단 전체 폭 (목업 v5, 옆 노트 섹션은 2026-12-14 제거).

import { AlignLeft } from "lucide-react";
import { useState } from "react";

import { ClipBody, ClipToggle, useClipOverflow } from "@/components/clip-body";
import { SectionHeader } from "@/components/section-header";
import { useI18n } from "@/lib/i18n";

// 접힘 본문 높이(px) — 처음 안의 절반(사용자 지시 2026-09-09). 바꾸면 홈 상세에서 서브프로세스 정보가 시작하는 높이가 달라진다
export const DETAIL_CLIP_HEIGHT_PX = 136;

interface MapDetailDescriptionProps {
  description: string | null | undefined;
  // 접힘은 부모(map-detail-card)가 통제
  collapsed: boolean;
  onToggle: () => void;
}

export function MapDetailDescription({ description, collapsed, onToggle }: MapDetailDescriptionProps) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const { ref, overflowing } = useClipOverflow(DETAIL_CLIP_HEIGHT_PX);

  return (
    <section
      data-id="map-detail-description-section"
      // shrink-0: 부모가 세로 flex 스크롤이라, 줄어들 수 있으면 아래 서브프로세스를 펼칠 때 이 카드만 눌려 글이 밖으로 나온다
      className="flex shrink-0 flex-col rounded-md border border-hairline bg-surface p-3"
    >
      <SectionHeader
        dataId="map-detail-description-toggle"
        icon={AlignLeft}
        title={t("field.description")}
        collapsed={collapsed}
        onToggle={onToggle}
        right={
          !collapsed && overflowing ? (
            <ClipToggle dataId="map-detail-description-expand" open={open} onToggle={() => setOpen((v) => !v)} />
          ) : undefined
        }
      />
      {!collapsed && (
        <ClipBody bodyRef={ref} maxHeight={DETAIL_CLIP_HEIGHT_PX} open={open} overflowing={overflowing} className="mt-2">
          <div data-id="map-detail-description" className="whitespace-pre-wrap text-caption text-ink [overflow-wrap:anywhere]">
            {description ? description : <span className="text-ink-tertiary">{t("home.descEmpty")}</span>}
          </div>
        </ClipBody>
      )}
    </section>
  );
}
