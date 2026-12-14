"use client";

// 버전 히스토리 — 좌측 타임라인 노드 + 버전 카드(상태·현재·시각). 평소 이벤트 칩 2줄,
// 박스 클릭 시 칩 대신 이벤트별 상세 행(단계 필·이름·아이디·시간)으로 펼침. 여러 개 동시 펼침 가능 (H3).
// 펼침 상태는 부모(map-detail-card)가 보유 — '모두 접기' 공유.

import { useState } from "react";

import { ArrowRight, BadgeCheck, Check, ChevronRight, Clock, GitCommit, Layers, Link2, type LucideIcon, MessageSquare, MousePointerClick, Plus, Replace, Send, TimerOff, Undo2, Upload, X } from "lucide-react";

import type { VersionDetail, VersionEvent } from "@/lib/api";
import { CommentHistoryModal } from "@/components/version/comment-history-modal";
import { ContextMenu } from "@/components/context-menu";
import { PersonHoverCard } from "@/components/person-hover-card";
import { formatKst } from "@/lib/datetime";
import { useDirectory } from "@/lib/directory";
import { formatVersionMarker } from "@/lib/version-name";
import { useI18n } from "@/lib/i18n";
import type { MessageKey } from "@/lib/i18n-messages";
import { VERSION_STATUS_LABEL, VERSION_STATUS_STYLE } from "@/lib/version-status";

const EVENT_LABEL: Record<string, MessageKey> = {
  created: "home.verEvent.created",
  submitted: "home.verEvent.submitted",
  approved: "home.verEvent.approved",
  rejected: "home.verEvent.rejected",
  published: "home.verEvent.published",
  confirmed: "home.verEvent.confirmed",
  withdrawn: "home.verEvent.withdrawn",
  expired: "home.verEvent.expired",
  external_linked: "home.verEvent.external_linked",
  // 관리자 카탈로그 값 일괄 표준화 — note에 "system: 옛 값 → 목록 값" (design 2026-12-14 §E)
  value_standardized: "home.verEvent.value_standardized",
};

// 이벤트 칩/단계 아이콘 / icon per event type.
function EventIcon({ type }: { type: string }) {
  if (type === "created") return <Plus size={12} strokeWidth={1.5} />;
  if (type === "submitted") return <Send size={12} strokeWidth={1.5} />;
  if (type === "approved") return <Check size={12} strokeWidth={1.5} />;
  if (type === "rejected") return <X size={12} strokeWidth={1.5} />;
  if (type === "published") return <Upload size={12} strokeWidth={1.5} />;
  if (type === "confirmed") return <BadgeCheck size={12} strokeWidth={1.5} />;
  if (type === "withdrawn") return <Undo2 size={12} strokeWidth={1.5} />;
  if (type === "external_linked") return <Link2 size={12} strokeWidth={1.5} />;
  if (type === "expired") return <TimerOff size={12} strokeWidth={1.5} />;
  if (type === "value_standardized") return <Replace size={12} strokeWidth={1.5} />;
  return <GitCommit size={12} strokeWidth={1.5} />;
}

// 이벤트 칩/단계 필 색 — 생성=중립 · 승인요청=accent · 승인/게시=green · 반려=red · 담당자확정=액센트 틴트(게시 green과 구분).
const EVENT_CHIP: Record<string, string> = {
  created: "border-hairline bg-surface-alt text-ink-secondary",
  submitted: "border-accent-tint-border bg-accent-tint text-accent",
  approved: "border-added/40 bg-added/10 text-added",
  published: "border-added/40 bg-added/10 text-added",
  confirmed: "border-accent-tint-border bg-accent-tint text-accent",
  rejected: "border-error/40 bg-error/10 text-error",
  withdrawn: "border-changed/40 bg-changed/10 text-changed",
  expired: "border-hairline bg-surface-alt text-ink-tertiary", // 만료 — 상태 필(expired)과 같은 중립 톤
  external_linked: "border-accent-tint-border bg-accent-tint text-accent",
  value_standardized: "border-hairline bg-surface-alt text-ink-secondary", // 내용 정리 — 생성과 같은 중립 톤
};

// 만료 버전의 타임라인 노드 — 중립 테두리 + TimerOff(홈 최근 변경 카드의 만료 아이콘과 동일, 게시 Upload와 구분)
const EXPIRED_NODE: { cls: string; Icon: LucideIcon } = { cls: "border-hairline bg-surface-alt text-ink-tertiary", Icon: TimerOff };

// 타임라인 노드 — 최신 이벤트 기준 색·아이콘(승인/게시=채움 green, 담당자확정=채움 액센트).
function nodeFor(eventType: string | undefined): { cls: string; Icon: LucideIcon } {
  switch (eventType) {
    case "created":
      return { cls: "border-accent bg-surface text-accent", Icon: Plus };
    case "submitted":
      return { cls: "border-changed bg-surface text-changed", Icon: Clock };
    case "approved":
      return { cls: "border-added bg-added text-on-accent", Icon: Check };
    case "published":
      return { cls: "border-added bg-added text-on-accent", Icon: Upload };
    case "confirmed":
      return { cls: "border-accent bg-accent text-on-accent", Icon: BadgeCheck };
    case "rejected":
      return { cls: "border-error bg-surface text-error", Icon: X };
    case "withdrawn":
      return { cls: "border-changed bg-surface text-changed", Icon: Undo2 };
    default:
      return { cls: "border-hairline bg-surface text-ink-tertiary", Icon: GitCommit };
  }
}

// created_at(ISO) → "YYYY-MM-DD HH:mm" KST.
const formatStamp = formatKst;

// nameById 미제공 시 모달에 넘길 공유 빈 맵 — 렌더마다 새 Map 생성 방지.
const EMPTY_NAME_MAP = new Map<string, string>();

export function VersionTimeline({
  versions,
  nameById,
  expandedIds,
  onToggle,
  onGoToVersion,
  currentVersionId,
  groupByMajor = false,
}: {
  versions: VersionDetail[];
  // login_id → 표시명 / id→name.
  nameById?: Map<string, string>;
  // 펼친 버전 id 집합(부모 보유) / expanded version ids (parent-owned).
  expandedIds: Set<number>;
  onToggle: (id: number) => void;
  // 이 버전으로 전환 — 지정 시 펼친 카드에 "이 버전으로 가기" 버튼 노출(현재 보는 버전 제외).
  onGoToVersion?: (id: number) => void;
  // 현재 보고 있는 버전 — 그 카드엔 버튼 숨김.
  currentVersionId?: number | null;
  // 연계 캔버스 — vX.Y 스냅샷을 메이저 단위로 묶음(마이너 2개↑만), 클릭 시 펼침 (2026-08-29)
  groupByMajor?: boolean;
}) {
  const { t, lang } = useI18n();
  const users = useDirectory();
  // 언어설정 기준 표시명 — ko는 한글명(없으면 영문 폴백), en은 영문. 디렉터리 로딩 전엔 nameById 폴백.
  const nameOf = (id: string) => {
    const user = users.get(id);
    const english = user?.name || nameById?.get(id) || id;
    return lang === "ko" ? user?.korean_name || english : english;
  };
  // 최근 3개만 기본 노출 — 나머지는 더보기로 접어둠 (2026-07-11 요청)
  const [showAll, setShowAll] = useState(false);
  // 코멘트 이력 모달 — 클릭한 버전 + 클릭 지점(등장 애니 시작점). 설정 패널과 동일 모달 재사용.
  const [commentsFor, setCommentsFor] = useState<{
    version: VersionDetail;
    origin: { x: number; y: number };
  } | null>(null);
  // 버전 카드 우클릭 메뉴 — 이 버전으로 가기 · 코멘트 보기 (feedback 2026-08-14)
  const [cardMenu, setCardMenu] = useState<{
    version: VersionDetail;
    x: number;
    y: number;
  } | null>(null);
  // 메이저 그룹 펼침 — 그룹핑 모드에서만 사용, 기본 접힘.
  const [openMajors, setOpenMajors] = useState<Set<number>>(new Set());
  function toggleMajor(major: number) {
    setOpenMajors((prev) => {
      const next = new Set(prev);
      if (next.has(major)) next.delete(major);
      else next.add(major);
      return next;
    });
  }

  const ordered = [...versions].reverse(); // idx 0 = 최신 = Current
  const newestId = ordered[0]?.id ?? null;
  // 표시 아이템 — 기본은 버전 카드 나열. 그룹핑 모드에선 vX.Y(메이저 동일) 연속 구간을
  // 마이너 2개↑일 때 그룹 헤더로 접고, 펼치면 멤버 카드를 헤더 뒤에 평면 삽입한다 (2026-08-29).
  type TimelineItem =
    | { kind: "version"; version: VersionDetail; indent?: boolean }
    | { kind: "group"; major: number; members: VersionDetail[] };
  const FW_LABEL = /^v(\d+)\.(\d+)$/;
  const items: TimelineItem[] = [];
  if (!groupByMajor) {
    for (const version of ordered) items.push({ kind: "version", version });
  } else {
    let i = 0;
    while (i < ordered.length) {
      const head = ordered[i];
      const headMatch = FW_LABEL.exec(head.label);
      if (!headMatch) {
        items.push({ kind: "version", version: head });
        i += 1;
        continue;
      }
      const major = Number(headMatch[1]);
      const members: VersionDetail[] = [head];
      let j = i + 1;
      while (j < ordered.length) {
        const next = FW_LABEL.exec(ordered[j].label);
        if (next && Number(next[1]) === major) {
          members.push(ordered[j]);
          j += 1;
        } else break;
      }
      if (members.length >= 2) {
        items.push({ kind: "group", major, members });
      } else {
        items.push({ kind: "version", version: head });
      }
      i = j;
    }
  }
  // 더보기(3개 클램프)는 최상위(그룹=1개) 기준 — 그룹을 펼쳐도 예산을 안 먹는다 (사용자 피드백 2026-08-29).
  const visibleTop = showAll ? items : items.slice(0, 3);
  const hiddenCount = items.length - 3;
  // 펼친 그룹의 하위(멤버)는 슬라이스와 무관하게 전부 — 헤더 뒤에 들여쓰기로 평면 삽입.
  const visibleItems: TimelineItem[] = [];
  for (const item of visibleTop) {
    visibleItems.push(item);
    if (item.kind === "group" && openMajors.has(item.major)) {
      for (const member of item.members) {
        visibleItems.push({ kind: "version", version: member, indent: true });
      }
    }
  }

  return (
    <div data-id="version-timeline" className="relative flex flex-col gap-3">
      {/* 좌측 세로 연결선 / left timeline rail */}
      <span aria-hidden className="absolute bottom-3 left-[11px] top-3 w-px bg-hairline" />
      {/* 최신 버전이 위로 — idx 0 = 최신 = Current / newest first. */}
      {visibleItems.map((item) => {
        if (item.kind === "group") {
          const { major, members } = item;
          const groupOpen = openMajors.has(major);
          const latestMember = members[0];
          return (
            <div key={`major-${major}`} className="relative flex gap-2.5">
              <span className="z-[1] mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 border-hairline bg-surface text-ink-tertiary">
                <Layers size={13} strokeWidth={2} />
              </span>
              <button
                type="button"
                data-id={`version-major-group-${major}`}
                aria-expanded={groupOpen}
                onClick={() => toggleMajor(major)}
                className="min-w-0 flex-1 rounded-md border border-hairline bg-surface p-2.5 text-left transition-colors hover:bg-surface-alt"
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <ChevronRight
                      size={14}
                      strokeWidth={1.5}
                      className={`shrink-0 text-ink-tertiary transition-transform duration-150 ${groupOpen ? "rotate-90" : ""}`}
                    />
                    <span className="text-caption-title text-ink">{t("home.verMajorGroup", { n: major })}</span>
                    <span className="rounded-full border border-hairline bg-surface-alt px-1.5 text-fine text-ink-secondary">
                      {members.length}
                    </span>
                    {!groupOpen && (
                      <span className="rounded-full border border-added/40 bg-added/10 px-1.5 text-fine font-semibold text-added">
                        {latestMember.label}
                      </span>
                    )}
                  </span>
                  <span className="shrink-0 text-fine text-ink-tertiary">{formatStamp(latestMember.created_at)}</span>
                </span>
              </button>
            </div>
          );
        }
        const version = item.version;
        const isNewest = version.id === newestId;
        const indentClass = item.indent ? " ml-7" : "";
        // 최신 이벤트가 앞으로 — 노드는 최신 이벤트 기준 / events newest-first.
        // 회수는 백엔드에서 조건부 기록(승인 1건 이상일 때만) — 남아 있으면 그대로 표시.
        const events: VersionEvent[] = [...version.events].reverse();
        // 접힘 칩 — 게시는 우측 고정·이름 생략(툴팁으로), 나머지 승인내역은 1줄만 (2026-07-11 요청)
        const publishedEvt = events.find(
          (evt) => evt.event_type === "published" || evt.event_type === "confirmed",
        );
        // 다음 버전이 게시되면 이 버전은 expired(백엔드가 expired 이벤트 기록) — 우측 고정 필은 만료가 되고, 게시는 칩 줄 맨 앞(최신순)으로 돌아간다.
        // 구 데이터처럼 expired 이벤트 없이 상태만 expired여도 우측은 만료 필(이벤트 없음 = 행위자 툴팁 생략)
        const isExpired = version.status === "expired";
        const expiredEvt = events.find((evt) => evt.event_type === "expired");
        const rightEvt = isExpired ? expiredEvt : publishedEvt;
        const rightType = isExpired ? "expired" : (publishedEvt?.event_type ?? "published");
        const rightLabel = EVENT_LABEL[rightType] ? t(EVENT_LABEL[rightType]) : rightType;
        const chipEvents = isExpired
          ? events.filter((evt) => evt.event_type !== "expired")
          : events.filter((evt) => evt.event_type !== "published" && evt.event_type !== "confirmed");
        // 상세행 — 날짜/시각 분리. 같은 날짜 연속이면 날짜 박스 1개가 그 행들 높이만큼 span(rowspan), 날짜 윗 정렬 (H3)
        const rawRows = events.map((evt) => {
          const full = formatStamp(evt.created_at);
          const sep = full.indexOf(" ");
          return {
            evt,
            date: sep >= 0 ? full.slice(0, sep) : full,
            time: sep >= 0 ? full.slice(sep + 1) : "",
          };
        });
        const detailRows = rawRows.map((r, i) => {
          if (i > 0 && rawRows[i - 1]?.date === r.date) return { ...r, dateSpan: 0 };
          let span = 1;
          while (i + span < rawRows.length && rawRows[i + span]?.date === r.date) span += 1;
          return { ...r, dateSpan: span };
        });
        // 만료 버전은 마지막 이벤트(게시)와 무관하게 만료 노드 — 우측 Expired 필과 같은 톤·아이콘
        const node = isExpired ? EXPIRED_NODE : nodeFor(events[0]?.event_type);
        const NodeIcon = node.Icon;
        // 코멘트(note) 있는 이벤트 수 — 0건이면 버튼 숨김(설정 패널과 동일 규칙)
        const commentCount = version.events.filter((evt) => evt.note).length;
        const open = expandedIds.has(version.id);
        // sticky 1열 배경 = 카드 배경(현재 카드 연보라)에 맞춤 — 흰 열로 튀지 않게, hover도 동기화
        const cardBg =
          isNewest
            ? "bg-accent-tint/30 group-hover/vercard:bg-accent-tint/50"
            : "bg-surface group-hover/vercard:bg-surface-alt";
        return (
          <div key={version.id} className={`relative flex gap-2.5${indentClass}`}>
            <span
              className={`z-[1] mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${node.cls}`}
            >
              <NodeIcon size={13} strokeWidth={2} />
            </span>
            <div
              role="button"
              tabIndex={0}
              aria-expanded={open}
              onClick={() => onToggle(version.id)}
              // 우클릭 — 이 버전으로 가기·코멘트 보기 메뉴 (feedback 2026-08-14)
              onContextMenu={(e) => {
                e.preventDefault();
                setCardMenu({ version, x: e.clientX, y: e.clientY });
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onToggle(version.id);
                }
              }}
              // 네임드 그룹 — 인스펙터의 <details class="group"> 조상과 충돌해 호버 리빌이 오작동하던 것 교정(R5-2와 동일 함정)
              className={`group/vercard min-w-0 flex-1 cursor-pointer rounded-md border p-2.5 transition-colors ${
                isNewest
                  ? "border-accent-tint-border bg-accent-tint/30 hover:bg-accent-tint/50"
                  : "border-hairline bg-surface hover:bg-surface-alt"
              }`}
            >
              {/* 우측 날짜는 제목과 세로 중앙정렬 (items-center) */}
              <div className="flex items-center justify-between gap-2">
                <span className="flex min-w-0 flex-1 items-center gap-1.5">
                  {/* 버전 마커 + 이름 — 버전 필과 동일(번호 작게 회색·이름 강조). 좁아지면 이름 말줄임.
                      flex-1 없음 — 상태 필이 이름 바로 우측에 붙는다. */}
                  <span className="min-w-0 truncate">
                    <span className="text-fine text-ink-tertiary">{formatVersionMarker(version, versions)}</span>{" "}
                    <span className="text-caption-strong text-ink">{version.label}</span>
                  </span>
                  {/* 상태 필 ↔ 호버 스왑 — 같은 자리에 겹쳐 두고 카드 호버 시 페이드 교체(map-card recent-badge 패턴).
                      펼침: "이 버전으로 가기" 버튼(이동 가능 카드만) / 접힘: "클릭=상세" 안내 필.
                      상태 필은 pointer-events-none — opacity<1이 스태킹 컨텍스트를 만들어 투명해진 필이
                      버튼 좌측 클릭을 삼키던 버그 방지. */}
                  {(() => {
                    const canGo = open && !!onGoToVersion && version.id !== currentVersionId;
                    const showHint = !open; // 접힘 카드 — 클릭하면 펼쳐진다는 안내
                    return (
                      <span className="grid shrink-0 items-center justify-items-start">
                        {/* 크로스페이드 700ms(토큰 최장) — 호버 초반에 상태 필이 남아 있어 상태를 인지하고 스왑된다 */}
                        <span
                          className={`pointer-events-none col-start-1 row-start-1 whitespace-nowrap rounded-xs border px-1.5 py-0.5 text-fine transition-opacity duration-700 ease-smooth ${
                            VERSION_STATUS_STYLE[version.status]
                          } ${canGo || showHint ? "group-hover/vercard:opacity-0" : ""}`}
                        >
                          {t(VERSION_STATUS_LABEL[version.status])}
                        </span>
                        {canGo && onGoToVersion && (
                          /* 페이드는 래퍼(700ms), 버튼 자체의 색 호버는 분리해 빠릿하게(150ms) */
                          <span className="pointer-events-none col-start-1 row-start-1 opacity-0 transition-opacity duration-700 ease-smooth group-hover/vercard:pointer-events-auto group-hover/vercard:opacity-100">
                            <button
                              type="button"
                              data-id={`version-go-${version.id}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                onGoToVersion(version.id);
                              }}
                              className="inline-flex items-center gap-1 whitespace-nowrap rounded-xs border border-accent/40 bg-accent-tint px-1.5 py-0.5 text-fine text-accent transition-colors duration-150 hover:border-accent hover:bg-accent hover:text-on-accent"
                            >
                              <ArrowRight size={12} strokeWidth={1.5} />
                              {t("home.goToVersion")}
                            </button>
                          </span>
                        )}
                        {showHint && (
                          <span
                            data-id={`version-hint-${version.id}`}
                            className="pointer-events-none col-start-1 row-start-1 inline-flex items-center gap-1 whitespace-nowrap rounded-xs border border-hairline bg-surface-alt px-1.5 py-0.5 text-fine text-ink-secondary opacity-0 transition-opacity duration-700 ease-smooth group-hover/vercard:opacity-100"
                          >
                            <MousePointerClick size={12} strokeWidth={1.5} />
                            {t("home.verClickHint")}
                          </span>
                        )}
                      </span>
                    );
                  })()}
                </span>
                <span className="flex shrink-0 items-center gap-1.5">
                  {commentCount > 0 && (
                    <button
                      type="button"
                      data-id={`version-timeline-comments-${version.id}`}
                      title={t("wf.viewComments")}
                      // 카드 호버 시에만 노출 — 평상시 헤더 밀도 유지 (feedback 2026-08-14)
                      className="inline-flex items-center gap-1 rounded-sm border border-hairline px-1.5 py-0.5 text-fine text-ink-secondary opacity-0 transition-opacity duration-150 hover:bg-surface-alt focus-visible:opacity-100 group-hover/vercard:opacity-100"
                      onClick={(e) => {
                        // 카드 펼침 토글로 번지지 않게 — 기존 "이 버전으로 가기" 버튼과 동일 패턴
                        e.stopPropagation();
                        setCommentsFor({ version, origin: { x: e.clientX, y: e.clientY } });
                      }}
                    >
                      <MessageSquare size={14} strokeWidth={1.5} />
                      {commentCount}
                    </button>
                  )}
                  <span className="text-fine text-ink-tertiary">{formatStamp(version.created_at)}</span>
                </span>
              </div>

              {events.length > 0 && (
                <>
                  {/* 평소: 이벤트 칩 2줄 — 펼치면 접힘(상세 펼침과 동시 전환 → 높이가 줄었다 커지지 않음) / chips collapse as detail expands */}
                  <div
                    className={`grid transition-all duration-300 ease-in-out ${
                      open ? "grid-rows-[0fr] opacity-0" : "grid-rows-[1fr] opacity-100"
                    }`}
                  >
                    <div className="overflow-hidden">
                      {/* 1줄 고정(칩 높이 18px) — 안 들어가는 칩은 통째로 숨은 둘째 줄로 넘어가 반쯤 잘린 칩이 남지 않는다.
                          칩 하나가 줄보다 넓을 때만 이름 말줄임. 우측 고정 필(게시, 만료 버전이면 만료)은 이름 생략(이름은 툴팁) */}
                      <div className="mt-1.5 flex items-center gap-1.5">
                        <div className="flex h-[18px] min-w-0 flex-1 flex-wrap gap-x-1.5 gap-y-2 overflow-hidden">
                          {chipEvents.map((evt) => (
                            <span
                              key={evt.id}
                              data-id={`version-event-${evt.id}`}
                              className={`inline-flex min-w-0 max-w-full items-center gap-1 rounded-sm border [&>svg]:shrink-0 px-1.5 py-0.5 text-fine ${
                                EVENT_CHIP[evt.event_type] ?? "border-hairline bg-surface-alt text-ink-secondary"
                              }`}
                              title={`${EVENT_LABEL[evt.event_type] ? t(EVENT_LABEL[evt.event_type]) : evt.event_type} - ${nameOf(evt.actor)}`}
                            >
                              <EventIcon type={evt.event_type} />
                              <span className="truncate">{nameOf(evt.actor)}</span>
                            </span>
                          ))}
                        </div>
                        {(isExpired || publishedEvt) && (
                          <span
                            data-id={rightEvt ? `version-event-${rightEvt.id}` : `version-expired-${version.id}`}
                            title={rightEvt ? `${rightLabel} - ${nameOf(rightEvt.actor)}` : rightLabel}
                            className={`inline-flex shrink-0 items-center gap-1 rounded-sm border px-1.5 py-0.5 text-fine ${EVENT_CHIP[rightType] ?? EVENT_CHIP.published}`}
                          >
                            <EventIcon type={rightType} />
                            {rightLabel}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* 펼침: 이벤트별 상세 행(단계 필·이름·아이디·시간) — 칩이 접히는 만큼 동시에 펼침 / detail expands as chips collapse */}
                  <div
                    className={`grid transition-all duration-300 ease-in-out ${
                      open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
                    }`}
                  >
                    <div className="overflow-hidden">
                      {/* 좁은 사이드바 대응 — 가로 스크롤(스크롤바 숨김), 1열(단계 필) sticky 고정으로 시간대 확인.
                          넓은 폭(홈 상세)에선 w-full로 채워 이름 열이 늘어나 날짜/시간이 우측 정렬. */}
                      <div className="mt-1.5 overflow-x-auto scrollbar-hidden">
                      <table className="w-full min-w-max border-separate border-spacing-x-2 border-spacing-y-1 text-fine">
                        <tbody>
                          {detailRows.map(({ evt, date, time, dateSpan }) => (
                            <tr key={evt.id} className="align-middle">
                              <td className={`sticky left-0 z-[1] w-24 ${cardBg}`}>
                                <span
                                  className={`inline-flex w-24 items-center justify-center gap-1 rounded-sm border px-1.5 py-0.5 ${
                                    EVENT_CHIP[evt.event_type] ?? "border-hairline bg-surface-alt text-ink-secondary"
                                  }`}
                                >
                                  <EventIcon type={evt.event_type} />
                                  {EVENT_LABEL[evt.event_type] ? t(EVENT_LABEL[evt.event_type]) : evt.event_type}
                                </span>
                              </td>
                              {/* 이름 + 아이디(작게, 바로 옆) — 최대폭 말줄임으로 사이드바 가로 스크롤 억제 */}
                              <td className="text-ink">
                                <span className="flex min-w-0 items-baseline gap-1">
                                  <span className="max-w-[7rem] truncate">{nameOf(evt.actor)}</span>
                                  {/* 아이디 hover 0.7초 → 인물 카드(이름 한/영·메신저·조직 경로) */}
                                  <PersonHoverCard
                                    userId={evt.actor}
                                    className="max-w-[5rem] shrink-0 truncate text-[10px] text-ink-tertiary"
                                  >
                                    {evt.actor}
                                  </PersonHoverCard>
                                </span>
                              </td>
                              {dateSpan > 0 && (
                                <td
                                  rowSpan={dateSpan}
                                  className="w-24 whitespace-nowrap rounded-xs border border-border-strong px-1.5 py-0.5 text-center align-top text-ink-tertiary"
                                >
                                  {/* 박스 = td 테두리(rowspan 높이) → 여러 행을 덮되 상단·하단이 첫/마지막 시간 박스와 정렬. 날짜 텍스트는 박스 위쪽(align-top). */}
                                  {date}
                                </td>
                              )}
                              {/* 시간 박스 = td 테두리(행 높이 채움) → 날짜 박스와 상하 정확히 정렬. 폭 고정. */}
                              <td className="w-14 whitespace-nowrap rounded-xs border border-border-strong px-1.5 py-0.5 text-center align-middle text-ink-tertiary">
                                {time}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        );
      })}
      {/* 4개 이상이면 접어두고 더보기 — 노드 열 폭만큼 들여쓰기해 카드와 정렬 */}
      {hiddenCount > 0 && (
        <button
          type="button"
          data-id="version-show-more"
          className="z-[1] ml-9 self-start text-fine text-accent hover:underline"
          onClick={() => setShowAll((v) => !v)}
        >
          {showAll ? t("home.verShowLess") : t("home.verShowMore", { count: hiddenCount })}
        </button>
      )}
      {commentsFor && (
        <CommentHistoryModal
          label={commentsFor.version.label}
          events={commentsFor.version.events}
          nameById={nameById ?? EMPTY_NAME_MAP}
          origin={commentsFor.origin}
          onClose={() => setCommentsFor(null)}
        />
      )}
      {cardMenu && (
        <ContextMenu
          x={cardMenu.x}
          y={cardMenu.y}
          onClose={() => setCardMenu(null)}
          items={[
            {
              label: t("home.goToVersion"),
              icon: ArrowRight,
              // 현재 보는 버전이거나 전환 핸들러 없는 표면(설정 등)이면 비활성
              disabled: !onGoToVersion || cardMenu.version.id === currentVersionId,
              onSelect: () => onGoToVersion?.(cardMenu.version.id),
            },
            {
              label: t("wf.viewComments"),
              icon: MessageSquare,
              disabled: cardMenu.version.events.filter((evt) => evt.note).length === 0,
              onSelect: () =>
                setCommentsFor({
                  version: cardMenu.version,
                  origin: { x: cardMenu.x, y: cardMenu.y },
                }),
            },
          ]}
        />
      )}
    </div>
  );
}
