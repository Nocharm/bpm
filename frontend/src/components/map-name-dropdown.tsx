"use client";

// 상단바 맵 이름 드롭다운 — 박스형 트리거 + 드롭다운(검색·최근 맵·새 맵).
// 맵 행은 바로 이동하지 않고 호버/클릭 → 하위메뉴(맵 열기 · 링크노드로 추가) → 확인 모달 순.
// 편집 화면(isEditing)이면 이동 확인 모달에 미저장 손실 안내. 비공개(private) 맵은 목록에서 제외.
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowRight, ChevronDown, ChevronRight, Link2, Network, Plus, Workflow } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { listLibraryProcesses, listMaps, type LibraryProcess, type MapSummary } from "@/lib/api";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { CreateMapDialog } from "@/components/permissions/create-map-dialog";
import { formatKstShort } from "@/lib/datetime";
import { closesCycle } from "@/lib/subprocess-embed";
import { useI18n } from "@/lib/i18n";
import { useInfiniteSlice } from "@/lib/use-infinite-slice";
import { VERSION_STATUS_LABEL } from "@/lib/version-status";
import { runGuardedNavigation } from "@/lib/navigation-guard";

interface MapNameDropdownProps {
  mapId: number;
  mapName: string;
  canToRoot: boolean;
  isEditing: boolean;
  // 이 맵에 이미 링크된(사용중) 맵 — 배경 하이라이트 + 링크 추가 숨김 (미등록 링크 흐름은 프로세스 라이브러리 담당)
  linkedMapIds: Set<number>;
  onToRoot: () => void;
  onAddLinkNode: (linkedMapId: number, name: string) => void;
  // 사용중인 맵 행 클릭 → 캔버스의 해당 subprocess 노드 선택·포커싱
  onFocusLinkedMap?: (linkedMapId: number) => void;
}

type Pending = { kind: "open" | "link"; map: MapSummary };

export function MapNameDropdown({
  mapId,
  mapName,
  canToRoot,
  isEditing,
  linkedMapIds,
  onToRoot,
  onAddLinkNode,
  onFocusLinkedMap,
}: MapNameDropdownProps) {
  const { t } = useI18n();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [maps, setMaps] = useState<MapSummary[] | null>(null);
  // 링크 노드 추가 게이트 — 라이브러리 피커와 동일 소스(서버가 지정 맵만 반환). 실패 시 []=버튼 숨김.
  const [library, setLibrary] = useState<LibraryProcess[] | null>(null);
  const [query, setQuery] = useState("");
  const [activeId, setActiveId] = useState<number | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // 바깥 클릭 시 자동 닫힘 — 백드롭 대신 문서 레벨 리스너(클릭이 아래 UI로 그대로 전달됨).
  // capture 필수: React Flow 캔버스(d3)가 mousedown 전파를 끊어 버블 단계 리스너엔 안 닿는다.
  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
        setActiveId(null);
      }
    };
    document.addEventListener("mousedown", onDown, true);
    return () => document.removeEventListener("mousedown", onDown, true);
  }, [open]);

  // 열 때 1회 지연 로드 + 검색 포커스. Esc로 닫기.
  useEffect(() => {
    if (!open) return;
    if (maps === null) void listMaps().then(setMaps).catch(() => setMaps([]));
    // 편집 중일 때만 필요(링크 추가 버튼 게이트) — 지정 맵 목록 lazy 로드
    if (isEditing && library === null)
      void listLibraryProcesses().then(setLibrary).catch(() => setLibrary([]));
    searchRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, maps, library, isEditing]);

  // 링크 노드 추가 가능 판정 — 지정된 맵(라이브러리 노출분)만 + 순환 참조 차단(라이브러리 피커와 동일 규칙)
  const refsByMap = new Map((library ?? []).map((row) => [row.map_id, row.refs]));
  const canAddLink = (id: number): boolean =>
    (library ?? []).some((row) => row.map_id === id) && !closesCycle(id, mapId, refsByMap);

  const q = query.trim().toLowerCase();
  // 비공개 맵·현재 맵 제외 + 검색어 필터
  const filtered = (maps ?? []).filter(
    (m) => m.id !== mapId && m.visibility !== "private" && (!q || m.name.toLowerCase().includes(q)),
  );
  // 25개씩 증분 렌더 — 맵이 수백 개여도 드롭다운 오픈 부하 없음
  const { visible, hasMore, sentinelRef } = useInfiniteSlice(filtered, q);

  function closeAll() {
    setOpen(false);
    setActiveId(null);
  }

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        className="inline-flex items-center gap-1 rounded-sm border border-hairline px-2.5 py-1 text-caption font-semibold text-ink hover:bg-surface-alt"
        onClick={() => setOpen((v) => !v)}
        title={t("editor.mapMenu")}
      >
        <span className="max-w-[16rem] truncate">{mapName}</span>
        <ChevronDown size={14} strokeWidth={1.5} className="text-ink-tertiary" />
      </button>
      {open && (
        <div
          data-id="map-dropdown-list"
          className="absolute left-0 z-[1001] mt-1 w-80 rounded-md border py-2 glass glass-dense"
        >
            <div className="px-2 pb-2">
              <input
                ref={searchRef}
                className="w-full rounded-sm border border-hairline px-2 py-1.5 text-caption outline-none placeholder:text-ink-tertiary focus:border-accent"
                placeholder={t("editor.loadOtherMap")}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </div>

            {canToRoot && (
              <div className="border-b border-divider pb-1">
                <button
                  type="button"
                  className="block w-full px-3 py-1.5 text-left text-caption text-ink hover:bg-surface-alt"
                  onClick={() => {
                    closeAll();
                    onToRoot();
                  }}
                >
                  {t("editor.toRoot")}
                </button>
              </div>
            )}

            <div className="px-3 pb-1 pt-2 text-fine text-ink-tertiary">{t("editor.recentMaps")}</div>
            <div className="max-h-72 overflow-auto">
              {visible.map((m) => {
                // 사용중(이 맵에 링크됨) — 행 배경 하이라이트 + 클릭 시 캔버스 노드 포커싱
                const alreadyLinked = linkedMapIds.has(m.id);
                const designated = Boolean(m.sp_designated_at);
                const subtitle = [
                  m.latest_version_status ? t(VERSION_STATUS_LABEL[m.latest_version_status]) : null,
                  formatKstShort(m.updated_at),
                ]
                  .filter(Boolean)
                  .join(" · ");
                // 타일 — SP 지정 맵은 서브프로세스 탭 아이콘(Workflow)·보라, 사용중이면 배경까지 보라
                const TileIcon = designated ? Workflow : Network;
                const tile = (
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-sm ${
                      alreadyLinked
                        ? "bg-accent-tint text-accent"
                        : designated
                          ? "bg-surface-alt text-accent"
                          : "bg-surface-alt text-ink-secondary"
                    }`}
                    title={designated ? t("home.spBadgeTip") : undefined}
                  >
                    <TileIcon size={16} strokeWidth={1.5} />
                  </span>
                );
                const text = (
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-caption font-semibold text-ink">{m.name}</span>
                    <span className="block truncate text-fine text-ink-tertiary">{subtitle}</span>
                  </span>
                );

                // 클릭으로만 하위메뉴(맵 열기 · 링크노드 추가) 인라인 펼침(호버 열림 폐기, 한 번에 1개).
                // 우측 flyout은 스크롤 컨테이너 overflow에 잘려 인라인 아코디언으로 처리.
                const active = activeId === m.id;
                return (
                  <div key={m.id}>
                    <button
                      type="button"
                      data-sp={designated ? "true" : undefined}
                      data-linked={alreadyLinked ? "true" : undefined}
                      className={`flex w-full items-center gap-2.5 px-3 py-2 text-left ${
                        alreadyLinked
                          ? active
                            ? "bg-accent-tint/60"
                            : "bg-accent-tint/40 hover:bg-accent-tint/60"
                          : active
                            ? "bg-surface-alt"
                            : "hover:bg-surface-alt"
                      }`}
                      onClick={() => {
                        setActiveId((id) => (id === m.id ? null : m.id));
                        // 사용중인 맵 — 메뉴 펼침과 함께 캔버스의 해당 노드로 자동 포커싱
                        if (alreadyLinked) onFocusLinkedMap?.(m.id);
                      }}
                    >
                      {tile}
                      {text}
                      <ChevronRight
                        size={16}
                        strokeWidth={1.5}
                        className={`shrink-0 text-ink-tertiary transition-transform ${active ? "rotate-90" : ""}`}
                      />
                    </button>
                    {active && (
                      <div className="flex flex-col bg-surface-alt/40 pb-1 pl-14 pr-3">
                        <button
                          type="button"
                          className="flex items-center gap-2 rounded-sm px-2 py-1.5 text-left text-caption text-ink hover:bg-surface-alt"
                          onClick={() => {
                            // 편집 중이 아니면 잃을 변경이 없으니 즉시 이동, 편집 중이면 확인 모달
                            if (!isEditing) {
                              closeAll();
                              runGuardedNavigation(() => router.push(`/maps/${m.id}`));
                              return;
                            }
                            setOpen(false);
                            setPending({ kind: "open", map: m });
                          }}
                        >
                          <ArrowRight size={14} strokeWidth={1.5} className="text-ink-tertiary" />
                          {t("editor.mapGo")}
                        </button>
                        {/* 링크 추가는 지정(designated) 맵만 — 라이브러리 피커와 같은 필터(미지정·순환·이미 링크됨은 숨김) */}
                        {isEditing && !alreadyLinked && canAddLink(m.id) && (
                          <button
                            type="button"
                            className="flex items-center gap-2 rounded-sm px-2 py-1.5 text-left text-caption text-ink hover:bg-surface-alt"
                            onClick={() => {
                              setOpen(false);
                              setPending({ kind: "link", map: m });
                            }}
                          >
                            <Link2 size={14} strokeWidth={1.5} className="text-ink-tertiary" />
                            {t("editor.mapAddLink")}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
              {hasMore && <div ref={sentinelRef} className="h-px" />}
              {maps !== null && filtered.length === 0 && (
                <div className="px-3 py-2 text-caption text-ink-tertiary">{t("editor.noMapsFound")}</div>
              )}
            </div>

            <div className="mt-1 border-t border-divider pt-1">
              {/* 새 맵 — 홈으로 나가지 않고 생성 모달을 띄움 */}
              <button
                type="button"
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-caption font-semibold text-accent hover:bg-surface-alt"
                onClick={() => {
                  closeAll();
                  setShowCreate(true);
                }}
              >
                <Plus size={16} strokeWidth={1.5} />
                {t("editor.newMap")}
              </button>
            </div>
        </div>
      )}

      {pending?.kind === "open" && (
        <ConfirmDialog
          icon={<ArrowRight size={28} strokeWidth={1.5} />}
          title={t("editor.confirmOpenMapTitle")}
          lines={[
            { icon: <ArrowRight size={14} strokeWidth={1.5} />, text: t("editor.confirmOpenMapBody", { name: pending.map.name }) },
            { icon: <AlertTriangle size={14} strokeWidth={1.5} />, text: t("editor.unsavedNotice"), tone: "error" },
          ]}
          confirmLabel={t("common.confirm")}
          cancelLabel={t("common.cancel")}
          onConfirm={() => {
            const target = pending.map.id;
            setPending(null);
            closeAll();
            runGuardedNavigation(() => router.push(`/maps/${target}`));
          }}
          onClose={() => setPending(null)}
        />
      )}
      {pending?.kind === "link" && (
        <ConfirmDialog
          icon={<Link2 size={28} strokeWidth={1.5} />}
          title={t("editor.confirmAddLinkTitle")}
          lines={[
            { icon: <Link2 size={14} strokeWidth={1.5} />, text: t("editor.confirmAddLinkBody", { name: pending.map.name }) },
          ]}
          confirmLabel={t("common.confirm")}
          cancelLabel={t("common.cancel")}
          onConfirm={() => {
            const { id, name } = pending.map;
            setPending(null);
            closeAll();
            onAddLinkNode(id, name);
          }}
          onClose={() => setPending(null)}
        />
      )}
      {showCreate && (
        <CreateMapDialog
          onClose={() => setShowCreate(false)}
          onCreated={() => setShowCreate(false)}
        />
      )}
    </div>
  );
}
