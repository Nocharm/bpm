"use client";

import { Fragment, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";

import {
  Handle,
  type NodeProps,
  Position,
  useConnection,
  useNodeId,
  useStore,
  useStoreApi,
  useUpdateNodeInternals,
} from "@xyflow/react";
import {
  AlertTriangle,
  BriefcaseBusiness,
  Building2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  CircleArrowUp,
  ArrowLeftRight,
  Check,
  CornerDownRight,
  Flag,
  Info,
  Link as LinkIcon,
  Link2,
  Lock,
  LogIn,
  LogOut,
  type LucideIcon,
  MessageSquare,
  Pin,
  Play,
  Minus,
  PencilLine,
  Plus,
  RefreshCw,
  Server,
  ShieldCheck,
  TriangleAlert,
  User,
  Workflow,
  Zap,
} from "lucide-react";

import {
  hasBpmAttributes,
  hasCustomTerminalLabel,
  sideFromHandleId,
  NODE_ALT_DELAY_MS,
  type AppNode,
  type HandleSide,
  type ProcessNodeType,
  terminalDisplayLabel,
  toPosition,
} from "@/lib/canvas";
import {
  FIELD_DIFF_BORDER_CLASS,
  FIELD_DIFF_LABEL_CLASS,
  FieldDiffHoverable,
  FieldDiffValues,
  getFieldDiffPillBg,
} from "@/components/compare-field-diff";
import { useI18n } from "@/lib/i18n";
import type { MessageKey } from "@/lib/i18n-messages";
import { FrameworkPeekPill, FrameworkPeekTrigger } from "@/components/framework-peek-pill";
import { type NodeDisplayField, useNodeActions } from "@/lib/node-actions";
import { getOutputGroups, type OutputGroup } from "@/lib/output-rules";
import { ParallelExitIcon } from "@/lib/parallel-icon";
import type { RunNodeStatus } from "@/lib/run-graph";
import {
  collectNodeWarnings,
  hasAssigneeWarning,
  type NodeWarning,
} from "@/lib/node-ref-warnings";
import { HoverTip } from "@/components/hover-tip";
import { clampToViewport } from "@/lib/clamp-viewport";
import type { IoDiffItem, IoDiffSummary } from "@/lib/io-diff";
import type { FieldDiffStatus } from "@/lib/compare-field-diff";
import { PARAM_ICON } from "@/components/param-icons";
import { formatGmp, getGmpBadgeStyle } from "@/lib/gmp";
import { resolveDataForm } from "@/lib/data-forms";
import { getIoLine } from "@/lib/io-items";
import { getConditionCaption, getConditionCaptions } from "@/lib/condition-captions";
import { formatParamValue, PARAM_FIELDS, type ParamField } from "@/lib/params";
import { parseAssignees } from "@/lib/assignee";
import { formatSystem } from "@/lib/catalogs";
import {
  PRIMARY_END_HANDLE,
  subprocessInHandle,
  type SubEnd,
  type SubprocessInSide,
} from "@/lib/subprocess-embed";

const FIELD_ICON: Record<Exclude<NodeDisplayField, "conditions">, LucideIcon> = {
  assignee: User,
  department: Building2,
  system: Server,
  url: LinkIcon,
  // 승격 IO — 인스펙터 I/O & Conditions 카드와 동일 아이콘 (2026-08-20)
  input: LogIn,
  output: LogOut,
};

const NO_WARNINGS: NodeWarning[] = [];

// 노드 1건의 조직 참조 경고 — 부서/담당자가 조직도에 없거나 어긋날 때. refCheck가 null이면
// (디렉터리 미도착·비교/프리뷰 표면) 판정하지 않는다. subprocess는 지정 어트리뷰트를 본다.
function useNodeWarnings(data: AppNode["data"]): NodeWarning[] {
  const { refCheck } = useNodeActions();
  const isSubprocess = data.nodeType === "subprocess";
  if (refCheck === null || (!hasBpmAttributes(data.nodeType) && !isSubprocess)) return NO_WARNINGS;
  return collectNodeWarnings(
    isSubprocess ? data.spDepartment : data.department,
    isSubprocess ? data.spAssignee : data.assignee,
    refCheck,
  );
}

// 캔버스 규범 순서(#10) — 표시 순서는 토글을 켠 순서가 아니라 고정: 속성 → 지표(NodeParams) →
// 조건 → 인풋 → 아웃풋. 속성 줄은 NodeFields, 조건·IO는 NodeIoDetails(지표 뒤)가 담당.
// url 줄은 폐기 — 좌하단 UrlBadge + 액션 바 링크가 전부 (사용자 결정 2026-08-25).
const ATTR_FIELD_ORDER = ["assignee", "department", "system"] as const;

// 노드 속성 줄(담당자/부서/시스템) — 켜진 필드 중 값이 있는 것만, 규범 순서 고정.
// start/end는 BPM 속성 줄을 표시하지 않음. subprocess는 지정 어트리뷰트(sp*, 라이브 참조) (spec 2026-07-06).
// 휴식↔활성 전환(design 2026-09-12 §4): 담당자 줄은 휴식=역할 칩(있으면)·활성(호버/선택 NODE_ALT_DELAY_MS 지속)=
// 담당자 이름. 두 표기를 같은 grid 칸에 겹쳐 opacity로 교차 페이드해 높이가 흔들리지 않는다. 역할이 없으면
// 전환 없이 단일 표기. 시스템 줄은 전환 없음 — 저장값(Other는 i18n 라벨)을 항상 1줄 말줄임.
function NodeFields({ data, active }: { data: AppNode["data"]; active: boolean }) {
  const { displayFields, printDocument = false } = useNodeActions();
  const { t } = useI18n();
  const warnings = useNodeWarnings(data);
  const alt = useDelayedFlag(active, NODE_ALT_DELAY_MS);
  const isSubprocess = data.nodeType === "subprocess";
  if (!hasBpmAttributes(data.nodeType) && !isSubprocess) return null;
  // 경고 줄은 아이콘만 경고색으로 바꾼다(글자색 유지) — 노드가 많아도 캔버스가 경고색으로 안 도배된다
  const warnedFields = {
    department: warnings.some((w) => w.kind === "deptOrphan"),
    assignee: hasAssigneeWarning(warnings),
    system: false,
  };
  const spValues: Record<(typeof ATTR_FIELD_ORDER)[number], string | null | undefined> = {
    assignee: data.spAssignee,
    department: data.spDepartment,
    system: data.spSystem,
  };
  const role = (isSubprocess ? data.spAssigneeRole : data.assignee_role) ?? "";
  const otherLabel = t("system.other");
  return (
    <>
      {ATTR_FIELD_ORDER.filter((field) => displayFields.includes(field)).map((field) => {
        const value = (isSubprocess ? spValues[field] : data[field]) ?? "";
        // 휴식/활성 표기 — 같으면 전환 없음
        let rest: ReactNode = value !== "" ? <span>{value}</span> : null;
        let alternate: ReactNode = rest;
        if (field === "assignee") {
          // 같은 이름이 중복 입력되어도 칩 key 충돌을 막기 위해 정리
          const names = Array.from(new Set(parseAssignees(value)));
          const chips =
            value !== "" ? (
              <span className="flex flex-wrap items-center gap-1">
                {names.map((name) => (
                  <span
                    key={name}
                    data-id="node-assignee-chip"
                    className="inline-flex max-w-full items-center gap-1 rounded-full border border-hairline bg-surface-alt px-1.5 py-0 text-[11px] leading-4 text-ink-secondary"
                  >
                    <User size={10} strokeWidth={1.5} className="shrink-0" />
                    <span className="min-w-0 truncate">{name}</span>
                  </span>
                ))}
              </span>
            ) : null;
          const roleText =
            role !== "" ? (
              <span data-id="node-role-text" className="inline-flex items-center gap-1">
                <BriefcaseBusiness size={12} strokeWidth={1.5} />
                {role}
              </span>
            ) : null;
          rest = roleText ?? chips;
          alternate = chips ?? rest;
        } else if (field === "system") {
          // 저장값 Other만 i18n 라벨로 — 노드에선 항상 1줄 말줄임
          const restText = formatSystem(value, otherLabel);
          rest =
            value !== "" ? (
              <span data-id="node-system-text" className="block min-w-0 truncate">
                {restText}
              </span>
            ) : null;
          alternate = rest;
        }
        if (rest === null) return null;
        const swaps = alternate !== rest;
        // 문서용 출력은 조직 참조 경고(편집 신호)를 빼고 원래 필드 아이콘으로
        const warned = warnedFields[field] && !printDocument;
        const Icon = warned ? TriangleAlert : FIELD_ICON[field];
        // 담당자 줄은 실명·역할 둘 중 하나만 바뀌어도 힌트
        const tint = getDiffTint(data, field, ...(field === "assignee" ? ["assignee_role"] : []));
        return (
          <div
            key={field}
            data-id={`node-${field}-line`}
            data-alt={swaps && alt ? "true" : "false"}
            data-diff={tint ? "true" : undefined}
            className="mt-0.5 text-xs text-ink-tertiary"
          >
            <span className={`inline-flex max-w-full items-start gap-1${tint ? ` rounded-xs px-1 ${tint.bg}` : ""}`}>
              <Icon
                size={12}
                strokeWidth={1.5}
                className={`mt-0.5 shrink-0 ${warned ? "text-warn" : (tint?.icon ?? "")}`}
              />
              {swaps ? (
                // 교차 페이드 — 두 표기를 같은 칸에 겹치고 opacity만 바꾼다(높이=둘 중 큰 쪽).
                // place-items-start로 칩이 여러 줄로 접혀도(높이>role 텍스트) 상단 정렬 유지.
                <span className="grid place-items-start">
                  <span
                    aria-hidden={alt}
                    className={`col-start-1 row-start-1 transition-opacity duration-350 ease-smooth motion-reduce:transition-none ${alt ? "pointer-events-none opacity-0" : "opacity-100"}`}
                  >
                    {rest}
                  </span>
                  <span
                    aria-hidden={!alt}
                    className={`col-start-1 row-start-1 transition-opacity duration-350 ease-smooth motion-reduce:transition-none ${alt ? "opacity-100" : "pointer-events-none opacity-0"}`}
                  >
                    {alternate}
                  </span>
                </span>
              ) : (
                rest
              )}
            </span>
          </div>
        );
      })}
    </>
  );
}

// 활성이 delayMs 이상 지속되면 true, 비활성이면 즉시 false — 타이머는 effect, 즉시 복귀는 render-time adjust
function useDelayedFlag(active: boolean, delayMs: number): boolean {
  const [flag, setFlag] = useState(false);
  const [prevActive, setPrevActive] = useState(active);
  if (active !== prevActive) {
    setPrevActive(active);
    if (!active) setFlag(false);
  }
  useEffect(() => {
    if (!active) return undefined;
    const id = window.setTimeout(() => setFlag(true), delayMs);
    return () => window.clearTimeout(id);
  }, [active, delayMs]);
  return flag;
}

// IO 항목 체크 키 — 링크 항목은 itemId라 미러 인풋 체크 시 원본 아웃풋·형제 미러가 함께 체크된다(#9).
// SP는 지정 IO 상속(로컬 링크 없음)이라 위치 키. NodeIoDetails 행과 분기 아일랜드 칩 하이라이트가 공유
function getIoCheckKey(nodeId: string, data: AppNode["data"], side: "input" | "output", index: number): string {
  if (data.nodeType === "subprocess") return `${nodeId}:${side}:${index}`;
  return side === "input"
    ? getIoLine(data.input_links, index) || `${nodeId}:in:${index}`
    : getIoLine(data.output_ids, index) || getIoLine(data.output_links, index) || `${nodeId}:out:${index}`;
}

// IO 표시 — 지표 뒤 고정 순서(인풋→아웃풋, #10). 조건은 노드 밖 캡션(NodeConditionCaption)이 담당. IO는 체크리스트 영역(#9):
// 체크는 화면 한정(저장 안 함) 상태이고, 키가 링크 itemId면 원본·미러가 동반 체크된다.
function NodeIoDetails({
  nodeId,
  data,
  nodeSelected = true,
  framed = false,
}: {
  nodeId: string;
  data: AppNode["data"];
  // 미선택 노드의 헤더 클릭은 접힘/열림 대신 선택(포커스 이동)만 — 클릭 버블이 RF onNodeClick으로
  // 흘러 선택되고, 선택된 뒤의 클릭부터 토글로 동작한다 (사용자 요청 2026-08-25).
  nodeSelected?: boolean;
  // 분기(decision)처럼 노드 밖(캔버스 위)에 뜰 때 — 배경과 구분되도록 보더/그림자 강조
  framed?: boolean;
}) {
  const { t } = useI18n();
  const {
    displayFields,
    ioChecks,
    onToggleIoCheck,
    ioListStates,
    onSetIoListState,
    ioCheckPulse,
    onHoverIoLink,
    printIoExpanded,
  } = useNodeActions();
  const isSubprocess = data.nodeType === "subprocess";
  if (!hasBpmAttributes(data.nodeType) && !isSubprocess) return null;
  // 비교뷰 ioDiff가 있으면 IO 패널 대신 "I/O +N −M" 요약 — 패널 변은 비운다
  const sides = data.ioDiff
    ? []
    : (["input", "output"] as const).filter((side) => displayFields.includes(side));
  return (
    <>
      {data.ioDiff && <NodeIoDiffSummary ioDiff={data.ioDiff} />}
      {sides.map((side) => {
        const raw = isSubprocess
          ? side === "input"
            ? data.spInput
            : data.spOutput
          : data[side];
        const visible = (raw ?? "")
          .split("\n")
          .map((text, index) => ({ text: text.trim(), index }))
          .filter((item) => item.text !== "");
        if (visible.length === 0) return null;
        const Icon = FIELD_ICON[side];
        // 표시 3단계(#2): collapsed=헤더만 · capped=3.5줄 오버플로 히든 · all=전부. 화면 한정 상태
        const listKey = `${nodeId}:${side}`;
        // 출력 중 펼침이면 접힘·줄 제한 없이 전부(문서에 잘린 목록이 남지 않게)
        const listState = printIoExpanded ? "all" : (ioListStates.get(listKey) ?? "capped");
        const hiddenCount = Math.max(0, visible.length - 3);
        // 단일 항목은 목록 대신 행 하나로 — 헤더 생략, side 구분은 체크박스 자리 호버 아이콘이 담당.
        // 접힘 상태도 무시(헤더가 없어 다시 펼 수 없으므로) (사용자 요청 2026-08-27)
        const isSingle = visible.length === 1;
        return (
          // nodrag/nopan + 전파 차단 — 체크 조작이 드래그·더블클릭(요약 모달)로 새지 않게
          // 입력은 왼쪽 위, 출력은 오른쪽 아래를 사선으로 잘라 모양만으로 구분한다(globals.css .bpm-io-box, 사용자 결정 2026-10-19)
          <div
            key={side}
            data-id={`node-io-list-${side}`}
            className={`group/iobox nodrag nopan bpm-io-box bpm-io-box--${side} mt-1 px-1.5 py-1 ${
              framed ? "bpm-io-box--framed" : ""
            }`}
            onPointerDown={(event) => event.stopPropagation()}
            onDoubleClick={(event) => event.stopPropagation()}
          >
            {/* 헤더 클릭 = 접기(0줄)↔기본(3.5줄) 토글(#2). 미선택 노드에선 토글 없이 선택만(버블). */}
            {!isSingle && (
            <button
              type="button"
              data-id={`node-io-list-${side}-toggle`}
              tabIndex={-1}
              disabled={onSetIoListState === null}
              // 호버 = 행과 같은 배경 하이라이트 + 글자 진하게(클릭 가능 암시). 비활성(비교뷰)은 제외
              className="-mx-0.5 flex w-full items-center gap-1 rounded-xs px-0.5 py-px text-[10px] uppercase tracking-wide text-ink-muted transition-colors duration-150 enabled:hover:bg-surface-alt enabled:hover:text-ink-secondary"
              onClick={() => {
                if (!nodeSelected) return;
                onSetIoListState?.(listKey, listState === "collapsed" ? "capped" : "collapsed");
              }}
            >
              <ChevronRight
                size={10}
                strokeWidth={1.5}
                className={`shrink-0 transition-transform duration-150 ${
                  listState === "collapsed" ? "" : "rotate-90"
                }`}
              />
              <Icon size={10} strokeWidth={1.5} />
              {side === "input" ? "Input" : "Output"}
              <span className="normal-case tracking-normal">({visible.length})</span>
            </button>
            )}
            {(isSingle || listState !== "collapsed") && (
              // 3.5줄 캡 — 4번째 줄이 반쯤 보여 "더 있음"이 드러난다(#2).
              // nowheel+overflow-y-auto — 호버 중 휠은 캔버스 팬 대신 이 목록을 스크롤 (사용자 요청 2026-08-25).
              <div
                // space-y-[3px] — 행 사이 간격으로 항 분리(2줄 클램프 항목이 뭉쳐 보이는 문제).
                // 캡 72px = 새 행 스트라이드(18+3px) 기준 3.5줄 — 4번째 줄이 반쯤 보이는 어포던스 유지.
                className={`space-y-[3px] ${
                  listState === "capped" && hiddenCount > 0
                    ? "nowheel scroll-quiet max-h-[72px] overflow-y-auto"
                    : ""
                }`}
              >
                {visible.map(({ text, index }) => {
                  const checkKey = getIoCheckKey(nodeId, data, side, index);
                  const checked = ioChecks.has(checkKey);
                  // 체크 동기 애니메이션(#3) — key에 논스를 실어 같은 키 재체크도 재생(리마운트)
                  const pulsing = ioCheckPulse !== null && ioCheckPulse.key === checkKey;
                  // 미체크 인풋은 필수/선택을 글자색으로 분류(선택=뮤트), 양식은 아이콘만 맨 뒤
                  // 고정 노출+호버 툴팁 — 긴 이름은 2줄 클램프라 텍스트가 잘려도 아이콘은 남는다
                  const isOptional =
                    !isSubprocess && side === "input" && getIoLine(data.input_flags, index) === "optional";
                  // 링크 항목 판정 — 아웃풋: output_ids=원본·output_links=미러 / 인풋: input_links=미러.
                  // SP는 지정 IO 상속(로컬 링크 필드 없음)이라 표시 제외 — 체크 키 규칙과 동일 (io-linking §3)
                  const linkState = isSubprocess
                    ? "plain"
                    : side === "input"
                      ? getIoLine(data.input_links, index) !== ""
                        ? "mirror"
                        : "plain"
                      : getIoLine(data.output_ids, index) !== ""
                        ? "origin"
                        : getIoLine(data.output_links, index) !== ""
                          ? "mirror"
                          : "plain";
                  // SP는 링크 맵 지정의 sp_*_forms 상속(subprocess_refs 경유) — 플래그는 소비자 로컬이라 없음
                  const formsRaw = isSubprocess
                    ? ((side === "input" ? data.spInputForms : data.spOutputForms) ?? "")
                    : side === "input"
                      ? data.input_forms
                      : data.output_forms;
                  const form = resolveDataForm(getIoLine(formsRaw, index));
                  return (
                    // 빈 체크박스는 행 호버 시에만 노출, 체크된 것은 유지. 체크 텍스트는 accent-tint
                    // 하이라이트+진한 글자 — 취소선·딤 대신 "확인됨" 강조 (사용자 결정 2026-08-23)
                    <label
                      key={pulsing ? `${index}-p${ioCheckPulse.nonce}` : index}
                      // 인풋 행 호버 색으로 필수/선택 구분 — 필수=로즈 틴트·선택=중립(아웃풋·SP도 중립)
                      title={
                        !isSubprocess && side === "input"
                          ? t(isOptional ? "node.ioOptional" : "node.ioRequired")
                          : undefined
                      }
                      // 링크 항목 hover → 상대(원본/미러) 노드·경로 엣지 하이라이트 — 인스펙터 행 hover와 동일 효과
                      onMouseEnter={
                        linkState !== "plain" && onHoverIoLink !== null
                          ? () => onHoverIoLink(nodeId, side, index)
                          : undefined
                      }
                      onMouseLeave={
                        linkState !== "plain" && onHoverIoLink !== null
                          ? () => onHoverIoLink(nodeId, side, null)
                          : undefined
                      }
                      className={`group/iorow -mx-0.5 flex cursor-pointer items-start gap-1 rounded-xs px-0.5 py-px text-xs text-ink-tertiary ${
                        !isSubprocess && side === "input" && !isOptional
                          ? "hover:bg-error/10"
                          : "hover:bg-surface-alt"
                      } ${pulsing ? "bpm-io-pulse" : ""}`}
                    >
                      {isSingle ? (
                        // 단일 항 모드 — 헤더가 없어 side 구분을 이 슬롯이 담당: 휴식=인풋/아웃풋
                        // 아이콘 상시, 호버·체크=체크박스(일반 행과 동일) (사용자 요청 2026-08-27)
                        <span className="relative mt-0.5 h-3 w-3 shrink-0">
                          <input
                            type="checkbox"
                            data-id={`node-io-check-${side}-${index}`}
                            tabIndex={-1}
                            className={`absolute inset-0 h-3 w-3 accent-[var(--color-accent)] transition-opacity duration-150 ${
                              checked ? "" : "opacity-0 group-hover/iorow:opacity-100"
                            }`}
                            checked={checked}
                            disabled={onToggleIoCheck === null}
                            onChange={() => onToggleIoCheck?.(checkKey)}
                          />
                          {!checked && (
                            <Icon
                              size={12}
                              strokeWidth={1.5}
                              className="pointer-events-none absolute inset-0 text-ink-muted transition-opacity duration-150 group-hover/iorow:opacity-0"
                            />
                          )}
                        </span>
                      ) : (
                      <input
                        type="checkbox"
                        data-id={`node-io-check-${side}-${index}`}
                        tabIndex={-1}
                        className={`mt-0.5 h-3 w-3 shrink-0 accent-[var(--color-accent)] transition-opacity duration-150 ${
                          checked ? "" : "opacity-0 group-hover/iorow:opacity-100"
                        }`}
                        checked={checked}
                        disabled={onToggleIoCheck === null}
                        onChange={() => onToggleIoCheck?.(checkKey)}
                      />
                      )}
                      <span
                        className={`line-clamp-2 min-w-0 flex-1 break-words ${
                          checked
                            ? "rounded-xs bg-accent-tint px-0.5 text-ink"
                            : isOptional
                              ? "text-ink-muted"
                              : ""
                        }`}
                      >
                        {text}
                      </span>
                      {/* 링크 항목 표식 — 원본·미러 공통 아이콘, 독립(plain) 항과 구별 (툴팁으로 방향 안내) */}
                      {linkState !== "plain" && (
                        <span
                          data-id={`node-io-linked-${side}-${index}`}
                          title={t(linkState === "origin" ? "node.ioLinkedOrigin" : "node.ioLinkedMirror")}
                          // 첫 줄 높이(h-4=글자 줄 16px) 안에서 세로 가운데 — mt 오프셋은 10px 아이콘이 1px 위로 떴다
                          className="bpm-io-link-mark flex h-4 shrink-0 items-center text-accent"
                        >
                          <Link2 size={10} strokeWidth={1.5} />
                        </span>
                      )}
                      {form && (
                        <span title={form.value} className="flex h-4 shrink-0 items-center text-ink-muted">
                          <form.icon size={10} strokeWidth={1.5} />
                        </span>
                      )}
                    </label>
                  );
                })}
              </div>
            )}
            {listState !== "collapsed" && hiddenCount > 0 && (
              // 전체 펼침↔기본 캡 토글(#2) — 전체 펼침 시 간격 재조정(#1)은 별도 브랜치에서
              // 박스 호버 시에만 노출 — 평상시엔 4번째 반 줄이 "더 있음"을 암시 (사용자 요청 2026-08-23)
              <button
                type="button"
                data-id={`node-io-list-${side}-more`}
                tabIndex={-1}
                disabled={onSetIoListState === null}
                className="mt-0.5 flex w-full items-center gap-0.5 text-left text-[10px] text-accent opacity-0 transition-opacity duration-150 group-hover/iobox:opacity-100"
                onClick={() => onSetIoListState?.(listKey, listState === "all" ? "capped" : "all")}
              >
                {listState === "all" ? (
                  <ChevronUp size={10} strokeWidth={1.5} className="shrink-0" />
                ) : (
                  <ChevronDown size={10} strokeWidth={1.5} className="shrink-0" />
                )}
                {listState === "all" ? t("io.showLess") : `${t("io.showMore")} (+${hiddenCount})`}
              </button>
            )}
          </div>
        );
      })}
    </>
  );
}

// 조건 캡션 — 시작은 노드 위, 종료는 노드 아래 한 줄(사용자 결정 2026-10-13, LR·TB 공통). 절대 배치라
// RF 측정 크기·핸들 앵커는 그대로이고, 위아래 노드와의 간격은 height-shift가 CONDITION_CAPTION_H만큼 벌린다.
// placement: absolute(일반·서브프로세스) · diamond-top(분기 마름모 위) · inline(분기 아래 확장 블록 흐름 안).
// 긴 문구는 말줄임 — 호버 툴팁이 전문(비교 화면은 이전 → 이후)을 보여 준다.
function NodeConditionCaption({
  data,
  side,
  placement = "absolute",
}: {
  data: AppNode["data"];
  side: "start" | "end";
  placement?: "absolute" | "diamond-top" | "inline";
}) {
  const { displayFields } = useNodeActions();
  const { t } = useI18n();
  const nodeId = useNodeId();
  // 캡션이 놓인 변(시작=위·종료=아래)으로 드나드는 연결선이 있으면 그 진입점(가운데)에서 비킨다
  // (사용자 결정 시작 2026-10-14 · 종료 2026-12-23)
  const captionSide = side === "start" ? "top" : "bottom";
  const hasCrossingEdge = useStore(
    (state) =>
      nodeId !== null &&
      state.edges.some(
        (edge) =>
          (edge.target === nodeId && sideFromHandleId(edge.targetHandle, "left") === captionSide) ||
          (edge.source === nodeId && sideFromHandleId(edge.sourceHandle, "right") === captionSide),
      ),
  );
  const caption = getConditionCaption(data, side, displayFields);
  if (caption === null) return null;
  const key = side === "start" ? "start_condition" : "end_condition";
  const tint = getDiffTint(data, key);
  const diff = data.conditionDiffs?.[key];
  const Icon = side === "start" ? Play : Flag;
  const tip = diff ? (
    <span className="flex flex-col gap-0.5 text-caption">
      <span className="text-fine font-semibold text-ink-tertiary">
        {t(side === "start" ? "field.startCondition" : "field.endCondition")}
      </span>
      <span className="break-words text-removed line-through">{diff.before || t("summary.none")}</span>
      <span className="break-words text-ink">→ {diff.after || t("summary.none")}</span>
    </span>
  ) : (
    <span className="break-words text-caption text-ink">{caption.text}</span>
  );
  const body = (
    <HoverTip tip={tip} className="flex min-w-0 max-w-full">
      <span
        data-id={`node-condition-${side}`}
        data-diff={tint ? "true" : undefined}
        // 배경 없이 글자 헤일로(.bpm-node-caption)로 가독성 — 비교 화면 diff 틴트만 칸을 칠한다. 노드 밖이라
        // 반투명이면 연결선이 비쳐서 불투명 바탕을 쓰고(사용자 결정 2026-12-23), 헤일로는 바탕 위에서 번지므로 끈다
        className={`bpm-node-caption flex min-w-0 max-w-full items-center gap-1 whitespace-nowrap text-xs leading-4 ${
          tint ? "rounded-xs px-1" : ""
        }`}
        style={tint ? { background: tint.solidBg, textShadow: "none" } : undefined}
      >
        <Icon size={12} strokeWidth={1.5} className={`shrink-0 ${tint?.icon ?? ""}`} />
        <span className={`min-w-0 truncate ${caption.removed ? "text-removed line-through" : ""}`}>{caption.text}</span>
      </span>
    </HoverTip>
  );
  // inline(분기 아래) — 마름모 꼭짓점 핸들과 떨어지게 위로 6px 띄운다. 아래 꼭짓점에 연결선이 있으면
  // 한 줄 높이(h-4)만 남기고 왼쪽으로 비킨다(아래 블록의 자리는 그대로)
  if (placement === "inline") {
    if (hasCrossingEdge) {
      return (
        <div className="relative mt-1.5 h-4 self-stretch">
          <div className="absolute right-1/2 top-0 mr-3 flex w-max max-w-40 justify-end">{body}</div>
        </div>
      );
    }
    return <div className="mt-1.5 flex max-w-full justify-center">{body}</div>;
  }
  // 분기 마름모 위 — 가운데 꼭짓점으로 연결선이 들어오면 왼쪽으로 비켜 오른쪽 끝을 꼭짓점 앞에서 끊는다
  if (placement === "diamond-top") {
    return (
      <div
        className={
          hasCrossingEdge
            ? "absolute bottom-full right-1/2 mb-2 mr-3 flex w-max max-w-40 justify-end"
            : "absolute bottom-full left-1/2 mb-2 flex w-max max-w-44 -translate-x-1/2 justify-center"
        }
      >
        {body}
      </div>
    );
  }
  // 좌우 12px 들여 코너 배지(코멘트·URL)와 덜 겹치게. 비교 화면 좌상단 diff 배지(변경·추가·삭제)가 있으면 그 위로 올려
  // 다른 노드와 같은 왼쪽 위치를 지킨다. 그 변에 연결선이 있으면 왼쪽 절반만 쓴다.
  // 아래 캡션은 액션 바가 실측하도록 below-extension
  return side === "start" ? (
    <div
      className={`absolute bottom-full left-3 flex ${hasCrossingEdge ? "right-1/2 mr-2" : "right-3"} ${
        data.diffStatus ? "mb-[13px]" : "mb-[3px]"
      }`}
    >
      {body}
    </div>
  ) : (
    <div
      data-id="node-below-extension"
      className={`absolute left-3 top-full mt-[3px] flex ${hasCrossingEdge ? "right-1/2 mr-2" : "right-3"}`}
    >
      {body}
    </div>
  );
}

// 분기 노드 IO 아일랜드 — 쉴 땐 아이콘+개수 알약, 호버·선택하면 같은 자리에서 목록 박스로 늘어나고 벗어나면 줄어든다
// (다이나믹 아일랜드, 사용자 결정 2026-10-14). 호버와 선택이 같은 박스라 크기가 같다. 박스 안 클릭은 체크·접기만 하고
// 노드 선택으로 버블하지 않는다. 마름모 밖 상시 박스는 산만해 쉴 땐 알약만 둔다(2026-10-13 A안).
const ISLAND_CLOSE_DELAY_MS = 120; // 박스 가장자리를 스칠 때 접혔다 펴지는 깜빡임 방지
const ISLAND_LIST_WIDTH = 176; // 펼친 목록 폭(px) — 호버·선택 공통

function DecisionIoIsland({
  nodeId,
  data,
  selected,
}: {
  nodeId: string;
  data: AppNode["data"];
  selected: boolean;
}) {
  const { displayFields, ioChecks, printIoExpanded = false } = useNodeActions();
  const [hovered, setHovered] = useState(false);
  const closeTimer = useRef<number | null>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  // 내용 실측 크기 — 바깥 상자가 이 값으로 width/height 트랜지션(ease-glide: 처음·끝이 느린 대칭 곡선, 되튐 없음).
  // 내용은 absolute w-max라 상자 크기와 무관하게 잰다
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const segments = (["input", "output"] as const)
    .filter((side) => displayFields.includes(side))
    .map((side) => {
      const indexes = (data[side] ?? "")
        .split("\n")
        .map((line, index) => (line.trim() !== "" ? index : -1))
        .filter((index) => index >= 0);
      const checked = indexes.filter((index) => ioChecks.has(getIoCheckKey(nodeId, data, side, index))).length;
      return { side, count: indexes.length, checked };
    })
    .filter(({ count }) => count > 0);
  const hasIsland = segments.length > 0 && !data.ioDiff;
  // 아일랜드가 생길 때 관찰 시작 — 첫 콜백(observe 직후) 전 한 프레임은 auto 크기라 트랜지션 없이 그려진다
  useLayoutEffect(() => {
    const el = contentRef.current;
    if (!hasIsland || !el) return undefined;
    const observer = new ResizeObserver(() => setSize({ width: el.offsetWidth, height: el.offsetHeight }));
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasIsland]);
  useEffect(
    () => () => {
      if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
    },
    [],
  );
  // 비교 화면 ioDiff 요약은 알약 대신 그대로(아일랜드는 IO 목록용)
  if (data.ioDiff) return <NodeIoDetails nodeId={nodeId} data={data} nodeSelected={selected} framed />;
  if (segments.length === 0) return null;
  const expanded = selected || hovered || printIoExpanded;
  const handleEnter = () => {
    if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
    closeTimer.current = null;
    setHovered(true);
  };
  const handleLeave = () => {
    closeTimer.current = window.setTimeout(() => setHovered(false), ISLAND_CLOSE_DELAY_MS);
  };
  return (
    <div
      data-id="decision-io-island"
      data-expanded={expanded ? "true" : "false"}
      // nodrag/nopan + 클릭 전파 차단 — 체크·접기가 노드 선택·드래그·더블클릭(요약 모달)으로 새지 않게
      // 펼침(목록이 상자보다 먼저 커짐)에만 overflow-hidden — 접힌 알약은 내용이 상자보다 작아 필요 없고,
      // 숫자 팝(bpm-count-pop)이 상자 경계에 잘리지 않는다
      // 펼치면 알약 테두리·바탕은 사라지고 Input·Output 독립 박스(framed)만 남는다(사용자 결정 2026-10-14) —
      // 상자가 늘어나는 동안 테두리가 함께 옅어져 확장감은 유지한다
      className={`nodrag nopan relative mt-1 border transition-[width,height,border-radius,border-color,background-color,box-shadow] duration-450 ease-glide motion-reduce:transition-none ${
        expanded
          ? "z-10 overflow-hidden rounded-sm border-transparent bg-transparent shadow-none"
          : "overflow-visible rounded-[9px] border-ink-tertiary/40 bg-surface shadow-sm"
      }`}
      // 출력 펼침은 실측 크기 트랜지션 없이 내용 크기 그대로(캡처가 늘어나는 도중을 찍지 않게)
      style={size && !printIoExpanded ? { width: size.width, height: size.height } : undefined}
      onMouseEnter={handleEnter}
      onMouseLeave={handleLeave}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
    >
      <div ref={contentRef} className={size && !printIoExpanded ? "absolute left-0 top-0 w-max" : "w-max"}>
        {expanded ? (
          // 좌우·아래 여백은 박스 그림자(shadow-sm)가 overflow-hidden에 잘리지 않게
          <div
            key="list"
            className={`${printIoExpanded ? "" : "bpm-island-in "}px-0.5 pb-1`}
            style={{ width: ISLAND_LIST_WIDTH }}
          >
            <NodeIoDetails nodeId={nodeId} data={data} nodeSelected framed />
          </div>
        ) : (
          <div key="pill" data-id="decision-io-chip" className="bpm-island-in flex items-stretch text-[10px] leading-4">
            {segments.map((segment, index) => (
              <IslandSegment key={segment.side} {...segment} divided={index > 0} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// 아일랜드 알약 한 칸 — 아이콘+개수만(글자 없음). 체크가 있으면 "체크/전체"(체크 수만 악센트), 없으면 전체 수.
// 체크 수가 바뀔 때마다 숫자가 커졌다 돌아오는 팝으로 시선을 끈다(사용자 결정 2026-10-14)
function IslandSegment({
  side,
  count,
  checked,
  divided,
}: {
  side: "input" | "output";
  count: number;
  checked: number;
  divided: boolean;
}) {
  const { t } = useI18n();
  // 체크 수 변화 감지(렌더 중 조정) — 마운트 때는 재생하지 않고 바뀔 때만 키를 올려 애니메이션을 다시 건다
  const [prevChecked, setPrevChecked] = useState(checked);
  const [pulseNonce, setPulseNonce] = useState(0);
  if (checked !== prevChecked) {
    setPrevChecked(checked);
    setPulseNonce((nonce) => nonce + 1);
  }
  const Icon = FIELD_ICON[side];
  return (
    <span
      data-id={`decision-io-chip-${side}`}
      data-checked={checked > 0 ? "true" : undefined}
      title={t(side === "input" ? "node.ioChipInput" : "node.ioChipOutput", { count, checked })}
      className={`inline-flex items-center gap-0.5 px-1.5 text-ink-secondary ${divided ? "border-l border-hairline" : ""}`}
    >
      <Icon size={10} strokeWidth={1.5} className={checked > 0 ? "text-accent" : undefined} />
      {checked > 0 ? (
        <span data-id={`decision-io-chip-${side}-count`} className="tabular-nums">
          <span
            key={pulseNonce}
            className={`inline-block font-semibold text-accent ${pulseNonce > 0 ? "bpm-count-pop" : ""}`}
          >
            {checked}
          </span>
          <span className="text-ink-muted">/{count}</span>
        </span>
      ) : (
        <span data-id={`decision-io-chip-${side}-count`} className="tabular-nums">
          {/* 모두 해제로 0이 될 때도 전체 수가 한 번 튀어 변화를 알린다 */}
          <span key={pulseNonce} className={`inline-block ${pulseNonce > 0 ? "bpm-count-pop" : ""}`}>
            {count}
          </span>
        </span>
      )}
    </span>
  );
}

// GMP 필 태그 — 노드 라벨 왼쪽 위 부유(토글 "gmp"). 분류가 색을 확정, null(미분류)은 아이콘만.
// 편집 모드(onEditGmp 제공)에서 클릭하면 해당 노드의 gmp 분류 피커 — SP 노드는 링크 맵 상속이라
// read-only(수정은 링크 맵 설정 Conditions & GMP에서) (design 2026-08-20).
function GmpPill({ nodeId, data, className: extra }: { nodeId: string; data: AppNode["data"]; className?: string }) {
  const { displayFields, onEditGmp } = useNodeActions();
  if (!displayFields.includes("gmp")) return null;
  const isSubprocess = data.nodeType === "subprocess";
  if (!hasBpmAttributes(data.nodeType) && !isSubprocess) return null;
  const value = (isSubprocess ? data.spGmp : data.gmp) ?? "";
  const label = formatGmp(value);
  // 인라인 임베드 자식(scopeId 보유)은 읽기전용 — 피커를 열어도 저장이 없어 잠깐 렌더 후 되돌아가던 문제 차단
  const isEmbeddedChild = data.scopeId != null;
  const editable = !isSubprocess && onEditGmp !== null && !isEmbeddedChild;
  // 미분류(Unclassified)는 공간을 차지하지 않고 기본 숨김 — 노드 호버 시 좌상단에 부유로만 노출
  // (분류 진입점은 유지, 사용자 요청 2026-08-25). 이때 호출부 위치 className(extra)은 무시한다.
  const floating = !label;
  // 미분류인데 수정 불가(SP는 링크 맵 상속·임베드 자식·읽기전용 모드) — 클릭만 유도하는 필이라 아예 미노출
  if (floating && !editable) return null;
  // 노드 안쪽 배치(사용자 결정 2026-08-20) — 배치는 호출부 className이 담당(사각=본문 첫 줄, 마름모=상단 중앙)
  // whitespace-nowrap — 좁은 노드에서 "GMP Indirect"가 두 줄로 꺾이지 않게 (사용자 요청 2026-08-21 #8)
  const className =
    "bpm-gmp-pill nodrag nopan inline-flex items-center gap-0.5 whitespace-nowrap rounded-full border px-1.5 py-0 text-[10px] leading-4 " +
    (label ? "border-transparent " : "border-hairline bg-surface text-ink-muted ") +
    (floating
      ? "absolute -left-2 -top-2 z-10 opacity-0 transition-opacity duration-150 group-hover:opacity-100"
      : (extra ?? ""));
  const body = (
    <>
      <ShieldCheck size={10} strokeWidth={1.5} className="shrink-0" />
      {label && <span>{label}</span>}
    </>
  );
  if (!editable) {
    return (
      <span data-id="node-gmp-pill" className={className} style={label ? getGmpBadgeStyle(value) : undefined} title="GMP">
        {body}
      </span>
    );
  }
  return (
    <button
      type="button"
      data-id="node-gmp-pill"
      // 캔버스 탭 순회에서 제외 — Tab이 노드 대신 GMP 태그를 넘어다니는 문제(#16)
      tabIndex={-1}
      className={`${className} hover:brightness-95`}
      style={label ? getGmpBadgeStyle(value) : undefined}
      title="GMP - click to classify"
      onPointerDown={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onClick={(event) => {
        event.stopPropagation();
        onEditGmp?.(nodeId, event.clientX, event.clientY);
      }}
    >
      {body}
    </button>
  );
}

// 파라미터 칩 — 값이 작성된 파라미터 전부, 라벨 없이 아이콘+숫자 (design 2026-07-11 §2.4, 2026-07-13 §3.2)
// subprocess는 회당 4필드를 지정 어트리뷰트(sp*, 라이브 참조)로, 연간 건수·FTE는 노드 자체 값으로 표시.
// duration은 1h30m, 비용 2필드는 통화기호+천단위 콤마, 나머지는 원문 숫자.
function NodeParams({ data, className }: { data: AppNode["data"]; className?: string }) {
  const { displayFields } = useNodeActions();
  const isSubprocess = data.nodeType === "subprocess";
  // "params" 토글 OFF면 칩 전체 숨김 (맵 탭 노드 표시 정보 — 6필드 일괄 스위치)
  if (!displayFields.includes("params")) return null;
  if (!hasBpmAttributes(data.nodeType) && !isSubprocess) return null;
  const values: Partial<Record<ParamField, string | null | undefined>> = {
    annual_count: data.annual_count,
    fte: data.fte,
    ...(isSubprocess
      ? {
          duration: data.spDuration,
          touch_time: data.spTouchTime,
          cost_krw: data.spCostKrw,
          cost_usd: data.spCostUsd,
          headcount: data.spHeadcount,
        }
      : {
          duration: data.duration,
          touch_time: data.touch_time,
          cost_krw: data.cost_krw,
          cost_usd: data.cost_usd,
          headcount: data.headcount,
        }),
  };
  // 표시형 결과 기준으로 filled 판정 — 무효(레거시 자유텍스트)는 ""가 되어 칩 자체를 숨김
  // (백엔드가 이미 소거하므로 실제로는 도달하지 않는 방어 코드).
  const displayValue = (f: ParamField): string => formatParamValue(f, values[f]);
  const filled = PARAM_FIELDS.filter((f) => displayValue(f));
  if (filled.length === 0) return null;
  return (
    <div
      className={`mt-0.5 flex flex-wrap gap-x-2 gap-y-0.5 text-xs text-ink-tertiary${className ? ` ${className}` : ""}`}
    >
      {filled.map((f) => {
        const Icon = PARAM_ICON[f];
        const tint = getDiffTint(data, f);
        return (
          <span
            key={f}
            data-diff={tint ? "true" : undefined}
            className={`inline-flex items-center gap-1${tint ? ` rounded-xs px-1 ${tint.bg}` : ""}`}
          >
            <Icon size={12} strokeWidth={1.5} className={tint?.icon} />
            {displayValue(f)}
          </span>
        );
      })}
    </div>
  );
}

// 노드 타이틀 — 더블클릭 인라인 편집(editingNodeId 일치 시 입력 모드). 평상시 호버에 I-beam 커서.
// 타이틀 더블클릭만 이름 편집으로 진입(stopPropagation) — 이름 외 영역은 노드 요약창으로.
// displayLabel: 표시 전용(시작/끝의 "Start (라벨)"). 편집 입력은 항상 원본 label을 다룬다.
function NodeTitle({
  id,
  label,
  displayLabel,
  editable = true,
  clamp3 = false,
}: {
  id: string;
  label: string;
  displayLabel?: string;
  // false면 인라인 이름 편집 진입 차단 — subprocess는 링크된 맵 이름 고정 (F5)
  editable?: boolean;
  // 마름모 전용 — 3줄 클램프+말줄임(#4). 전문은 title 툴팁, 인쇄(PNG)는 export 픽스업이 해제
  clamp3?: boolean;
}) {
  const { t } = useI18n();
  const { editingNodeId, onStartRename, onRename, onCancelRename } = useNodeActions();
  // Esc 취소 시 onBlur가 값을 다시 커밋하지 않도록 가드
  const cancelledRef = useRef(false);

  if (editable && editingNodeId === id && onRename) {
    // 내용 높이에 맞춰 늘어나는 자동 높이 — 줄바꿈(Alt/Shift+Enter) 시 잘리지 않게
    const fitHeight = (el: HTMLTextAreaElement) => {
      el.style.height = "0";
      el.style.height = `${el.scrollHeight}px`;
    };
    return (
      <textarea
        autoFocus
        defaultValue={label}
        rows={1}
        maxLength={200}
        // 줄바꿈 단축키 안내(#7) — 캔버스 인라인은 공간이 없어 title 툴팁으로
        title={t("hint.newline")}
        // nodrag — 입력 중 React Flow가 노드를 끌지 않게
        className="nodrag w-full resize-none overflow-hidden rounded-xs border border-accent bg-surface px-1 text-center text-sm text-ink"
        ref={(el) => {
          if (el) fitHeight(el);
        }}
        onInput={(event) => fitHeight(event.currentTarget)}
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => event.stopPropagation()}
        onDoubleClick={(event) => event.stopPropagation()}
        onBlur={(event) => {
          if (cancelledRef.current) {
            cancelledRef.current = false;
            return;
          }
          // 끝쪽 줄바꿈만 정리 — Alt/Shift+Enter 후 그대로 커밋하면 빈 줄이 남는다
          onRename(id, event.target.value.replace(/\n+$/, ""));
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            if (event.altKey || event.shiftKey) {
              // Alt/Shift+Enter = 줄바꿈 삽입 (Enter는 커밋) — 비제어 입력이라 setRangeText로 충분
              const el = event.currentTarget;
              el.setRangeText("\n", el.selectionStart, el.selectionEnd, "end");
              fitHeight(el);
            } else {
              event.currentTarget.blur();
            }
          } else if (event.key === "Escape") {
            event.preventDefault();
            cancelledRef.current = true;
            onCancelRename?.();
          }
        }}
      />
    );
  }
  return (
    <span
      className={`whitespace-pre-wrap ${clamp3 ? "bpm-decision-title line-clamp-3" : ""} ${
        editable && onStartRename ? "cursor-text" : ""
      }`}
      title={clamp3 ? (displayLabel ?? label) : undefined}
      onDoubleClick={
        editable && onStartRename
          ? (event) => {
              // 타이틀 더블클릭 = 이름 편집 (노드 더블클릭=요약창으로 버블되지 않게 차단)
              event.stopPropagation();
              onStartRename(id);
            }
          : undefined
      }
    >
      {displayLabel ?? label}
    </span>
  );
}

// 타입별 기본 stroke — data.color 미지정(빈 값) 시 사용. 세련된 무채도 톤(데이터/출력 예외 → raw hex 허용).
// subprocess는 사용자가 못 고르는 고정색이라 악센트 테마를 따른다(globals.css --color-subprocess)
const DEFAULT_COLORS: Record<ProcessNodeType, string> = {
  process: "#6e84a3", // slate (E3)
  decision: "#c7a062", // amber
  start: "#84a07c", // sage
  end: "#c2849a", // rose
  subprocess: "var(--color-subprocess)",
};

// data.color 우선, 없으면 타입별 기본 stroke — 미니맵 등에서 실제 노드 색 재사용.
// subprocess는 단일색 고정이라 저장 color 무시 (spec 2026-07-06 §9)
export function resolveNodeStroke(color: string, nodeType: ProcessNodeType): string {
  if (nodeType === "subprocess") return DEFAULT_COLORS.subprocess;
  return color || DEFAULT_COLORS[nodeType];
}

// 파스텔 fill — 저장된 stroke color에서 파생(데이터 모델 무변경)
function deriveFill(color: string): string {
  return `color-mix(in srgb, ${color} 18%, white)`;
}

// 비교 화면 diff — 노드 자기색 대신 diff색으로 테두리/틴트/뱃지 (에디터에선 diffStatus 미설정).
type DiffStatus = "added" | "removed" | "changed";
const DIFF_COLOR: Record<DiffStatus, string> = {
  added: "var(--color-added)",
  removed: "var(--color-removed)",
  changed: "var(--color-diff-changed)",
};
const DIFF_BADGE_KEY: Record<DiffStatus, MessageKey> = {
  added: "compare.legendAdded",
  removed: "compare.legendRemoved",
  changed: "compare.legendChanged",
};
const DIFF_BADGE_BG: Record<DiffStatus, string> = {
  added: "bg-added",
  removed: "bg-removed",
  changed: "bg-diff-changed",
};

// 비교 화면 무변경 노드 — 회색 테두리·회색 바탕(노드 고유색 없음). 바탕은 캔버스(#f6f6f8)보다 확실히 어둡게 —
// 6%는 캔버스보다 밝아 흰 노드로 보였다(사용자 피드백 2026-10-14). 글자 톤은 globals.css .bpm-diff-muted
function mutedNodeStyle(): CSSProperties {
  return {
    borderColor: "color-mix(in srgb, var(--color-ink-muted) 75%, white)",
    borderWidth: "1.5px",
    background: "color-mix(in srgb, var(--color-ink-muted) 22%, white)",
    "--nc": "var(--color-ink-muted)",
  } as unknown as CSSProperties;
}

// diff 노드 스타일 — diff색 테두리(삭제=점선)+연한 틴트 fill. --nc는 호버 강조 링용.
function diffNodeStyle(status: DiffStatus): CSSProperties {
  const c = DIFF_COLOR[status];
  return {
    borderColor: c,
    borderWidth: "1.5px",
    borderStyle: status === "removed" ? "dashed" : "solid",
    background: `color-mix(in srgb, ${c} 12%, white)`,
    "--nc": c,
  } as unknown as CSSProperties;
}

// 상태 뱃지 아이콘 — 색을 구분하기 어려운 사용자도 모양으로 추가·변경·삭제를 가린다(사용자 결정 2026-10-14)
const DIFF_BADGE_ICON: Record<DiffStatus, LucideIcon> = {
  added: Plus,
  changed: PencilLine,
  removed: Minus,
};

// 상태 뱃지(상단) — opacity .7로 내용 안 가림. 위치는 className으로(마름모는 상단중앙).
function DiffBadge({ status, className = "-top-2.5 left-2.5" }: { status: DiffStatus; className?: string }) {
  const { t } = useI18n();
  const Icon = DIFF_BADGE_ICON[status];
  return (
    <span
      className={`absolute z-10 inline-flex items-center gap-0.5 whitespace-nowrap rounded-full px-1.5 text-[11px] font-semibold leading-5 text-on-accent opacity-70 ${DIFF_BADGE_BG[status]} ${className}`}
    >
      <Icon size={11} strokeWidth={2.25} className="shrink-0" />
      {t(DIFF_BADGE_KEY[status])}
    </span>
  );
}

// 필 배경은 노드 fill과 동일한 불투명 틴트 — 뒤로 지나는 엣지(우회 아크)가 비쳐 변경 내용을 가리지 않게.
const CHANGED_PILL_BG = "color-mix(in srgb, var(--color-diff-changed) 12%, white)";

// 비교뷰 변경 힌트 — 바뀐 필드의 아이콘 색·배경 틴트(added/removed/changed 상태색). 에디터(diffFieldStatus 없음)는 무색.
// bg는 노드 안(흰 바탕) 줄용 반투명, solidBg는 노드 밖 캡션용 불투명(CHANGED_PILL_BG와 같은 농도).
type DiffTint = { icon: string; bg: string; solidBg: string };
const DIFF_TINT: Record<FieldDiffStatus, DiffTint> = {
  added: { icon: "text-added", bg: "bg-added/10", solidBg: "color-mix(in srgb, var(--color-added) 12%, white)" },
  removed: { icon: "text-removed", bg: "bg-removed/10", solidBg: "color-mix(in srgb, var(--color-removed) 12%, white)" },
  changed: { icon: "text-diff-changed", bg: "bg-diff-changed/10", solidBg: CHANGED_PILL_BG },
};
function getDiffTint(data: AppNode["data"], ...fields: string[]): DiffTint | null {
  for (const field of fields) {
    const status = data.diffFieldStatus?.[field];
    if (status) return DIFF_TINT[status];
  }
  return null;
}

// 비교뷰 입출력 요약 — 노드엔 "I/O +N −M" 한 줄(추가/삭제 없으면 호출부가 아예 안 넘김), 호버 시 입력·출력을
// 한 툴팁에 항목별 +/−로 펼친다 (사용자 요청 2026-09-18). 툴팁은 body 포털·fixed(z 1400, 툴팁 사다리).
const IO_DIFF_ITEM_CLASS: Record<IoDiffItem["status"], string> = {
  added: "text-added",
  removed: "text-removed line-through",
  unchanged: "text-ink-secondary",
};
const IO_DIFF_ITEM_MARK: Record<IoDiffItem["status"], string> = { added: "+", removed: "−", unchanged: "" };

function NodeIoDiffSummary({ ioDiff }: { ioDiff: IoDiffSummary }) {
  const { t } = useI18n();
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const sides = (["input", "output"] as const).filter((side) => ioDiff[side].length > 0);
  return (
    <div className="mt-0.5 text-xs text-ink-tertiary" data-id="node-io-diff">
      {/* title=""로 노드 래퍼의 네이티브 툴팁("변경: 시스템")을 이 줄에선 억제 — 통합 툴팁과 겹치지 않게.
          호버 이펙트: 배경 틴트 + 글자색 상승 (사용자 요청 2026-09-18) */}
      <span
        title=""
        className="-mx-1 inline-flex cursor-default items-center gap-1 rounded-xs px-1 transition-colors duration-150 ease-smooth hover:bg-accent-tint hover:text-accent"
        onMouseEnter={(event) => setPos(clampToViewport(event.clientX + 12, event.clientY + 14, 320, 240))}
        onMouseLeave={() => setPos(null)}
      >
        <ArrowLeftRight size={12} strokeWidth={1.5} />
        {t("node.ioSummary")}
        {ioDiff.added > 0 && <span className="font-semibold text-added">+{ioDiff.added}</span>}
        {ioDiff.removed > 0 && <span className="font-semibold text-removed">−{ioDiff.removed}</span>}
      </span>
      {pos &&
        createPortal(
          <div
            data-id="node-io-diff-tip"
            className="pointer-events-none fixed z-[1400] w-max max-w-[320px] rounded-md border border-hairline bg-surface p-2.5 shadow-lg"
            style={{ left: pos.left, top: pos.top }}
          >
            {sides.map((side) => (
              <div key={side} className={side === "output" && sides.length > 1 ? "mt-2" : ""}>
                <div className="mb-0.5 text-fine font-semibold text-ink-tertiary">
                  {t(side === "input" ? "field.input" : "field.output")}
                </div>
                <ul className="flex flex-col gap-0.5 text-caption">
                  {ioDiff[side].map((item, index) => (
                    <li key={`${item.text}-${index}`} className={`flex items-baseline gap-1 ${IO_DIFF_ITEM_CLASS[item.status]}`}>
                      <span className="w-2 shrink-0 text-center font-semibold">{IO_DIFF_ITEM_MARK[item.status]}</span>
                      <span className="min-w-0 break-words">{item.text}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>,
          document.body,
        )}
    </div>
  );
}

// 변경 필드 before→after 필 — 노드 아래에 절대배치(레이아웃 영향 없음). changed 노드만.
// 최대 3줄 + "+N more"로 캡(다필드 변경 시 아래 노드 침범 방지). 값은 폭 제한 truncate.
// 필드 단위 상태색·부분 강조·잘림 호버 팝오버는 목록 행과 공용(compare-field-diff).
// belowCaption — 노드 아래 종료 조건 캡션이 있으면 그 줄(CONDITION_CAPTION_H)만큼 내려 겹치지 않게.
// inline — 분기 노드처럼 아래 확장 블록(캡션·속성·입출력 요약) 흐름 안에 순서대로 쌓을 때(절대 배치 안 함)
function DiffFieldPills({
  fields,
  belowCaption = false,
  inline = false,
}: {
  fields: NonNullable<AppNode["data"]["diffFields"]>;
  belowCaption?: boolean;
  inline?: boolean;
}) {
  const { t } = useI18n();
  const shown = fields.slice(0, 3);
  const extra = fields.length - shown.length;
  return (
    <div
      className={
        inline
          ? "mt-1.5 flex flex-col items-center gap-1"
          : `absolute left-0 top-full z-10 flex flex-col items-start gap-1 ${belowCaption ? "mt-[26px]" : "mt-1.5"}`
      }
    >
      {shown.map((field) => (
        <FieldDiffHoverable
          key={field.label}
          row={field}
          className={`flex max-w-[220px] items-center gap-1 whitespace-nowrap rounded-xs border px-1.5 py-0.5 text-[11px] ${FIELD_DIFF_BORDER_CLASS[field.status]}`}
          style={{ backgroundColor: getFieldDiffPillBg(field.status) }}
        >
          <span className={`shrink-0 font-semibold ${FIELD_DIFF_LABEL_CLASS[field.status]}`}>
            {field.label}
          </span>
          <FieldDiffValues row={field} truncate />
        </FieldDiffHoverable>
      ))}
      {extra > 0 && (
        <span
          className="rounded-xs border border-diff-changed/30 px-1.5 py-0.5 text-[11px] font-semibold text-diff-changed"
          style={{ backgroundColor: CHANGED_PILL_BG }}
        >
          {t("compare.moreFields", { n: extra })}
        </span>
      )}
    </div>
  );
}

// 미해결 코멘트 수 뱃지 (에디터 전용)
// className — 위치 오버라이드: 마름모(분기)는 사각 경계 코너가 도형에서 멀어 안쪽 오프셋 사용 (batch2 ⑬)
function UnresolvedCommentBadge({
  count,
  className = "-left-2 -top-2",
}: {
  count: number;
  className?: string;
}) {
  const { t } = useI18n();
  return (
    <span
      className={`bpm-node-badge absolute ${className} rounded-full bg-removed px-1 text-[10px] leading-4 text-on-accent`}
      title={t("node.unresolvedAria", { n: count })}
    >
      <span className="inline-flex items-center gap-0.5">
        <MessageSquare size={10} strokeWidth={1.5} />
        {count}
      </span>
    </span>
  );
}

// URL 배지 — url 지정 노드 좌하단 표시 전용(반투명 액센트, 클릭 없음). 좌상단은 코멘트 배지,
// 우상·우하단은 경고/펼침이 사용 — 좌하단이 에디터·비교뷰 통틀어 유일하게 빈 모서리.
// 비교뷰는 노드 data에 url 미탑재(compare/page.tsx buildNodes)라 자동 미표시. (batch2 ⑧)
function UrlBadge({ url, className = "-bottom-2 -left-2" }: { url: string; className?: string }) {
  return (
    <span
      data-id="node-url-badge"
      className={`bpm-node-badge absolute ${className} rounded-xs border border-accent-tint-border bg-accent-tint/80 p-0.5 text-accent opacity-70`}
      title={url}
    >
      <LinkIcon size={12} strokeWidth={1.5} />
    </span>
  );
}

// 하위 계층에 변경이 있음을 알리는 뱃지 (비교 화면 전용)
function DescendantChangeBadge({ className = "-right-2 -top-2" }: { className?: string }) {
  const { t } = useI18n();
  return (
    <span
      className={`bpm-node-badge absolute ${className} rounded-full bg-diff-changed px-1 text-[10px] leading-4 text-on-accent`}
      title={t("node.childChangedTitle")}
    >
      <Zap size={10} strokeWidth={1.5} />
    </span>
  );
}

const WARNING_REASON: Record<NodeWarning["kind"], MessageKey> = {
  deptOrphan: "nodeWarn.deptOrphan",
  assigneeOrphan: "nodeWarn.assigneeOrphan",
  assigneeNoAccess: "nodeWarn.assigneeNoAccess",
  assigneeDrift: "nodeWarn.assigneeDrift",
};

// 조직 참조 경고 배지 — 건수 + 호버 시 내역. 종전 AssigneeWarningBadge(단일 title "부서 불일치")를
// 대체한다: 담당자 미등재·열람권한 없음·부서 드리프트가 한 문구로 뭉쳐 있어 이유를 알 수 없었다.
// 드리프트는 확인 필요(경고)보다 약한 정보라 톤을 낮춘다 (2026-09-10).
function NodeWarningBadge({
  data,
  className = "-bottom-2 -right-2",
}: {
  data: AppNode["data"];
  className?: string;
}) {
  const { t } = useI18n();
  const warnings = useNodeWarnings(data);
  if (warnings.length === 0) return null;
  const tip = (
    <div className="flex flex-col gap-1" data-id="node-warning-tip">
      <span className="border-b border-hairline pb-1 text-fine font-semibold text-ink-tertiary">
        {`${t("nodeWarn.title")} ${warnings.length}`}
      </span>
      {warnings.map((w) => (
        <span
          key={`${w.kind}:${w.value}`}
          className={`flex items-start gap-1 text-fine ${
            w.kind === "assigneeDrift" ? "text-ink-tertiary" : "text-warn"
          }`}
        >
          {w.kind === "assigneeDrift" ? (
            <Info size={12} strokeWidth={1.5} className="mt-0.5 shrink-0" />
          ) : (
            <TriangleAlert size={12} strokeWidth={1.5} className="mt-0.5 shrink-0" />
          )}
          <span className="min-w-0">
            <b className="font-semibold text-ink">{w.value}</b>
            {` · ${t(WARNING_REASON[w.kind])}`}
            {w.personDept ? ` (${w.personDept})` : ""}
          </span>
        </span>
      ))}
    </div>
  );
  return (
    <HoverTip tip={tip} className={`bpm-node-badge absolute ${className} z-10`}>
      <span
        data-id="node-warning-badge"
        className="flex items-center gap-0.5 rounded-full border border-hairline bg-surface px-1 py-0.5 text-fine font-semibold text-warn shadow-sm"
      >
        <TriangleAlert size={12} strokeWidth={1.5} />
        {warnings.length}
      </span>
    </HoverTip>
  );
}

// 잠긴 하위프로세스 뱃지 — 권한 없는 링크맵은 펼침/드릴 대신 자물쇠 표시(봉인 박스). 펼침 버튼 자리를 대체.
function LockedBadge() {
  const { t } = useI18n();
  return (
    <span
      className="bpm-node-badge absolute -right-2 -top-2 rounded-xs border border-hairline bg-surface p-0.5 text-ink-secondary shadow-sm"
      title={t("subprocess.locked")}
    >
      <Lock size={16} strokeWidth={1.5} />
    </span>
  );
}

// Ctrl/⌘+드래그 사본 배지 — 이 노드를 놓으면 원위치에 사본이 남는다는 신호(잔상과 세트, 드래그 중만 표시).
function CopyDragBadge({ className = "-right-2 -top-2" }: { className?: string }) {
  return (
    <span className={`absolute ${className} rounded-full bg-accent p-0.5 text-on-accent shadow-sm`}>
      <Plus size={14} strokeWidth={1.5} />
    </span>
  );
}

// 실행 상태 배지 — 진행 중 ▶·완료 ✓·문제 !·대기 자물쇠(목업 BADGE), 진행 가능·건너뜀은 색만으로 충분해 없다
const RUN_BADGE: Partial<Record<RunNodeStatus, { icon: LucideIcon; color: string; filled?: boolean }>> = {
  active: { icon: Play, color: "var(--color-accent)", filled: true },
  done: { icon: Check, color: "var(--color-run-done)" },
  problem: { icon: AlertTriangle, color: "var(--color-run-problem)" },
  waiting: { icon: Lock, color: "var(--color-run-wait-badge)" },
};

// 실행 모드 노드 오른쪽 위 14px 원 — 상태 이름은 툴팁
function RunStatusBadge({ status, className = "-right-1.5 -top-1.5" }: { status: RunNodeStatus; className?: string }) {
  const { t } = useI18n();
  const badge = RUN_BADGE[status];
  if (!badge) return null;
  const Icon = badge.icon;
  return (
    <span
      data-id="run-node-badge"
      data-run-status={status}
      title={t(`run.status.${status}`)}
      className={`bpm-node-badge absolute ${className} flex h-3.5 w-3.5 items-center justify-center rounded-full border border-surface text-on-accent`}
      style={{ background: badge.color }}
    >
      <Icon size={9} strokeWidth={1.5} fill={badge.filled ? "currentColor" : "none"} aria-hidden />
    </span>
  );
}

// 실행 모드 바깥 테두리 — 먼저 끝낼 단계 안내 중 점선(runHint), 이동해 왔거나 새로 열린 노드의 두 번 반짝임(runFlash,
// 모션 축소면 없음). 기본은 바디 테두리 상자를 덮고 모서리를 물려받는다 — 마름모는 회전한 바디와 같은 상자를 넘긴다
function RunNodeRing({
  hint,
  flash,
  className = "-inset-[1.5px] rounded-[inherit]",
  style,
}: {
  hint: boolean;
  flash: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  if (!hint && !flash) return null;
  return (
    <span
      aria-hidden
      data-id="run-node-ring"
      data-run-hint={hint ? "" : undefined}
      data-run-flash={flash ? "" : undefined}
      className={`pointer-events-none absolute ${className} ${hint ? "bpm-run-hint-ring" : ""} ${flash ? "bpm-run-flash-ring" : ""}`}
      style={style}
    />
  );
}

const SUBPROCESS_IN_SIDES: { side: SubprocessInSide; position: Position }[] = [
  { side: "left", position: Position.Left },
  { side: "right", position: Position.Right },
  { side: "top", position: Position.Top },
  { side: "bottom", position: Position.Bottom },
];

// 하위프로세스 노드의 핸들 — 들어오는 문(target)은 네 변(좌=레거시 `in`, 그 외 `in:<side>`), 우측 끝 노드별 출력
// (끝 없으면 단일 PRIMARY_END_HANDLE). 우측 `in:right`는 대표 끝과 같은 픽셀에 겹친다(일반 노드 s-/t- 겹침과 동일).
// connectable — 노드 레벨 connectable(임베드 읽기전용 자식 false)을 Handle에 전달해야 실제로 끌기가 막힌다 (F3)
// anchorTop — 좌·우 인핸들·단일 대표출력을 세로 중앙 대신 라벨 라인 높이(px)에 고정. 다중 끝 핸들은
// 종료 지점별 분산 배치가 기능이라 유지 (사용자 요청 2026-08-25 — 프로세스 노드 18px 고정과 정합).
function SubprocessHandles({
  ends,
  connectable,
  anchorTop,
}: {
  ends: SubEnd[];
  connectable: boolean;
  anchorTop?: number;
}) {
  const anchorStyle = anchorTop !== undefined ? { top: anchorTop } : undefined;
  // 들어오는 문은 연결을 받기만 한다 — 평소엔 숨기고 클릭도 통과(노드 드래그), 연결 드래그 중에만 드롭 대상으로 드러낸다.
  // 시작 가능하면 target에서 출발한 역방향 연결이 되어, 끌어간 노드가 SP의 입력으로 붙던 문제(사용자 리포트 2026-10-01).
  const isConnecting = useConnection((connection) => connection.inProgress);
  const inHiddenStyle = isConnecting ? undefined : { opacity: 0, pointerEvents: "none" as const };
  // 끝 핸들은 링크 맵 resolved가 도착한 뒤 늘어난다 — RF는 핸들 추가를 스스로 재측정하지 않아(handleBounds 스테일)
  // 보조 끝(반려 등)으로 나가는 저장 엣지가 로드 직후 조용히 안 그려진다. 끝 키 집합이 바뀔 때 내부 측정을 갱신한다.
  const nodeId = useNodeId();
  const updateNodeInternals = useUpdateNodeInternals();
  const endKeys = ends.map((end) => end.key).join("\u0000");
  useEffect(() => {
    if (nodeId) {
      updateNodeInternals(nodeId);
    }
  }, [nodeId, endKeys, updateNodeInternals]);
  return (
    <>
      {SUBPROCESS_IN_SIDES.map(({ side, position }) => (
        <Handle
          key={side}
          id={subprocessInHandle(side)}
          type="target"
          position={position}
          isConnectable={connectable}
          isConnectableStart={false}
          style={{ ...(side === "left" || side === "right" ? anchorStyle : undefined), ...inHiddenStyle }}
        />
      ))}
      {ends.length === 0 ? (
        <Handle
          id={PRIMARY_END_HANDLE}
          type="source"
          position={Position.Right}
          isConnectable={connectable}
          style={anchorStyle}
        />
      ) : (
        // 출구는 우측 한 점 — 끝마다 핸들을 두되(엣지 앵커·끝 키 보존) 전부 라벨 라인에 겹쳐 놓고, 대표 끝 하나만
        // 보이고 잡힌다(DOM 마지막=최상단). 끝 ≥2에서 끌어 놓으면 page.tsx가 출구 목록으로 끝을 고른다.
        // 세로 분산은 우측 폭 조절 그립과 겹쳐 폐기 (사용자 결정 2026-10-01)
        [...ends].reverse().map((end) => (
          <Handle
            key={end.key}
            id={end.key}
            type="source"
            position={Position.Right}
            style={
              end.key === ends[0].key
                ? anchorStyle
                : { ...anchorStyle, opacity: 0, pointerEvents: "none" }
            }
            title={ends.length === 1 ? end.title : undefined}
            isConnectable={connectable}
          />
        ))
      )}
    </>
  );
}

// 이 노드의 출구별 엣지 그룹(lib/output-rules) — RF 스토어에서 이 노드 출력만 문자열로 뽑아(원시값 비교)
// 드래그 중 재렌더를 막는다. SP 끝 배지·병렬 호버 배지가 공유.
// 비교 화면의 삭제 엣지(diffRemoved)는 대상 버전 갈래가 아니라 세지 않는다 — 에디터는 이 표시를 쓰지 않는다.
function useNodeOutputGroups(nodeId: string, nodeType: string, parallelOutputs?: string[]): OutputGroup[] {
  const outputSig = useStore((state) =>
    state.edges
      .filter((edge) => edge.source === nodeId && edge.data?.diffRemoved !== true)
      .map((edge) => `${edge.sourceHandle ?? ""}\u0001${(edge.data?.gateway as string | null | undefined) ?? ""}`)
      .join("\u0000"),
  );
  const edges = outputSig
    ? outputSig.split("\u0000").map((entry) => {
        const [sourceHandle, gateway] = entry.split("\u0001");
        return { source: nodeId, sourceHandle, gateway };
      })
    : [];
  return getOutputGroups({ id: nodeId, nodeType, parallelOutputs }, edges);
}

// 병렬 출구 호버 배지 — 노드 위에 '동시 N갈래'(SP는 끝 제목 앞에). 엣지 펄스(lib/edge-pulse)와 짝, 분기 노드엔 없음.
// 출구 그룹은 ProcessNode가 한 번만 구독해 배지·링·SP 끝 배지에 나눠 준다(노드마다 스토어 셀렉터 하나).
function ParallelHoverBadge({
  outputGroups,
  ends,
  visible,
}: {
  outputGroups: OutputGroup[];
  ends?: SubEnd[];
  visible: boolean;
}) {
  const { t } = useI18n();
  const groups = outputGroups.filter((group) => group.parallel && group.count >= 2);
  if (groups.length === 0) return null;
  const titleOf = (key: string): string | null =>
    (ends?.length ?? 0) >= 2 ? (ends?.find((end) => end.key === key)?.title ?? key) : null;
  return (
    <div
      data-id="node-parallel-badge"
      className={`pointer-events-none absolute -top-6 left-0 flex gap-1 transition-opacity duration-150 ease-smooth ${
        visible ? "opacity-100" : "opacity-0"
      }`}
    >
      {groups.map((group) => {
        const endTitle = titleOf(group.key);
        return (
          <span
            key={group.key}
            className="inline-flex items-center gap-0.5 whitespace-nowrap rounded-full border border-accent-tint-border bg-accent-tint px-1.5 py-px text-fine text-accent"
          >
            <ParallelExitIcon size={11} strokeWidth={1.5} className="shrink-0" />
            {endTitle ? `${endTitle} · ` : ""}
            {t("node.parallelCount", { count: group.count })}
          </span>
        );
      })}
    </div>
  );
}

// 병렬 노드 안쪽 링 — 기존 테두리 안쪽에 노드색(--nc) 옅은 1px 선을 한 겹 더해 병렬임을 약하게 드러낸다
// (사용자 요청 2026-10-02). 병렬 속성을 켰으면 연결 전에도 링(사용자 요청 2026-10-06), 그 외엔 호버 배지와 같은
// 출구 그룹 판정(병렬 ∧ 엣지 ≥2 — 레거시 gateway 도출·시작 팬아웃). 분기 노드엔 쓰지 않는다.
// 노드 박스 자신의 outline(음수 offset)으로 그린다 — 별도 요소는 캔버스 줌 배율에서 테두리와 따로 픽셀 스냅돼
// 변마다 간격이 1px씩 엇갈렸다(사용자 리포트 2026-10-06). outline은 border-radius를 따라 휘어 모양별 곡률 계산이 필요 없다.
function getParallelRingStyle(outputGroups: OutputGroup[], parallelOutputs?: string[]): CSSProperties | null {
  const isParallel =
    (parallelOutputs?.length ?? 0) > 0 || outputGroups.some((group) => group.parallel && group.count >= 2);
  if (!isParallel) return null;
  // offset -3.5 = 테두리 바깥 끝에서 안쪽으로 2.5~3.5px 띠(테두리 1~1.5px + 간격)
  return { outline: "1px solid color-mix(in srgb, var(--nc) 40%, transparent)", outlineOffset: "-3.5px" };
}

// SP 끝 개수 배지 — 제목 끝에 인라인으로 붙는 알약 하나(제목 폭을 따로 먹지 않게). 끝 ≥2면 `출구 사용량/끝 수`(병렬 출구는 1로 셈),
// 한 출구에 엣지가 넘치면 끝 1개여도 같은 알약이 에러 톤 `+N`이 되고 호버 시 틴트 그대로 `출구 사용량/끝 수`(예: 4/3)로 페이드(사용자 결정 2026-10-01).
function SpOutputBadge({ outputGroups: groups, ends }: { outputGroups: OutputGroup[]; ends: SubEnd[] }) {
  const { t } = useI18n();
  const excess = groups.reduce((sum, group) => sum + (group.parallel ? 0 : Math.max(0, group.count - 1)), 0);
  const total = Math.max(1, ends.length);
  // 분자 = 출구 사용량 — 병렬 출구는 엣지가 여럿이어도 1(정상), 일반 출구는 엣지 수 그대로라
  // 초과면 끝 수를 넘어(예: 4/3) 정상(3/3)과 구분된다
  const connected = groups.reduce((sum, group) => sum + (group.parallel ? 1 : group.count), 0);
  if (ends.length < 2 && excess === 0) return null;
  const ratio = `${connected}/${total}`;
  const pillBase = "bpm-node-badge ml-1 inline-grid rounded-xs border px-1 py-px align-[1px] text-fine leading-none";
  if (excess === 0) {
    return (
      <span
        data-id="sp-output-count"
        title={t("subprocess.outputCount", { connected, total })}
        className={`${pillBase} border-hairline bg-surface-alt text-ink-tertiary`}
      >
        {ratio}
      </span>
    );
  }
  // 두 글자를 같은 칸에 겹쳐 크로스페이드 — 폭은 둘 중 긴 쪽으로 고정돼 호버 때 제목 줄이 흔들리지 않는다
  return (
    <span
      data-id="sp-output-excess"
      title={`${t("subprocess.outputExcess", { count: excess })} ${t("subprocess.outputCount", { connected, total })}`}
      className={`${pillBase} group/sp-out border-error/40 bg-error/10 text-error`}
    >
      <span className="col-start-1 row-start-1 text-center transition-opacity duration-150 ease-smooth group-hover/sp-out:opacity-0">
        +{excess}
      </span>
      <span className="col-start-1 row-start-1 text-center opacity-0 transition-opacity duration-150 ease-smooth group-hover/sp-out:opacity-100">
        {ratio}
      </span>
    </span>
  );
}

const NODE_SIDES: HandleSide[] = ["left", "right", "top", "bottom"];

// 4변 각각에 source·target 핸들(총 8개) — 엣지가 어느 변에든 붙도록. 어느 핸들에 붙을지는 엣지가 id로 지정.
// connectable — SubprocessHandles와 동일하게 노드 레벨 값을 명시 전달(기본 true로 무시되는 것 방지) (F3)
// sideAnchorTop — 좌/우 핸들을 노드 세로 중앙 대신 제목 라인 높이에 고정(px). 키 큰 노드에서 엣지가
// 몸통 중앙이 아니라 라벨 옆에 붙고, 모든 노드가 같은 높이라 이웃 간 엣지가 수평 유지(사용자 요청 2026-08-24).
function NodeHandles({ connectable, sideAnchorTop }: { connectable: boolean; sideAnchorTop?: number }) {
  return (
    <>
      {NODE_SIDES.map((side) => {
        const style =
          sideAnchorTop !== undefined && (side === "left" || side === "right")
            ? { top: sideAnchorTop }
            : undefined;
        return (
          <Fragment key={side}>
            <Handle
              id={`t-${side}`}
              type="target"
              position={toPosition(side)}
              isConnectable={connectable}
              style={style}
            />
            <Handle
              id={`s-${side}`}
              type="source"
              position={toPosition(side)}
              isConnectable={connectable}
              style={style}
            />
          </Fragment>
        );
      })}
    </>
  );
}

// 노드 테두리/배경 + 호버 강조 링용 노드색 CSS 변수(--nc). @types/react가 커스텀 속성 인덱스
// 시그니처를 갖지 않아 unknown 경유 캐스팅(런타임은 React가 그대로 전달).
function nodeStyle(color: string, fill: string): CSSProperties {
  return {
    borderColor: color,
    borderWidth: "1.5px",
    borderStyle: "solid",
    background: fill,
    "--nc": color,
  } as unknown as CSSProperties;
}

// SP 노드 폭 조절 — 기본 180px가 최소, 우측 그립 드래그로 120%(216px)까지 (사용자 요청 2026-08-30).
// 표시 전용(저장 없음) — 새로고침 시 기본 폭 복귀. 드래그 환산은 시작 시점 zoom으로 나눈다.
const SP_BASE_WIDTH = 180;
const SP_MAX_WIDTH = SP_BASE_WIDTH * 1.2;

// F/U 필요 SP 공통 바디 — 점선+에러 톤 (사용자 선정 2026-08-29, 통일 2026-08-30).
// 미등록 플레이스홀더(linked 없음)와 지정해제/삭제 링크(undesignated)가 같은 언어를 쓴다.
function placeholderNodeStyle(): CSSProperties {
  return {
    borderColor: "var(--color-error)",
    borderWidth: "1.5px",
    borderStyle: "dashed",
    background: "color-mix(in srgb, var(--color-error) 7%, white)",
    "--nc": "var(--color-error)",
  } as unknown as CSSProperties;
}

// 연계 캔버스 외부 L6 — 흰 바디+헤어라인 보더, L5 색은 좌측 탭·아이콘·배지로만 (사용자 선정 2026-08-29 C안).
function externalSpNodeStyle(color: string): CSSProperties {
  return {
    borderColor: "var(--color-hairline)",
    borderWidth: "1.5px",
    borderStyle: "solid",
    background: "var(--color-surface)",
    "--nc": color,
  } as unknown as CSSProperties;
}

// 실행 상태별 채움·테두리 — 목업 buildStatusPalette() 그대로(토큰 globals.css --color-run-*).
// 진행 가능은 흰 채움 + 악센트 점선 테두리(목업·범례와 같이 진행 중과 구분), 대기·건너뜀은 테마 쪽 회색
const RUN_NODE_LOOK: Record<RunNodeStatus, { stroke: string; fill: string }> = {
  waiting: { stroke: "var(--color-run-wait-stroke)", fill: "var(--color-run-wait-fill)" },
  ready: { stroke: "var(--color-accent)", fill: "var(--color-surface)" },
  active: { stroke: "var(--color-accent)", fill: "var(--color-run-active-fill)" },
  done: { stroke: "var(--color-run-done)", fill: "var(--color-run-done-fill)" },
  problem: { stroke: "var(--color-run-problem)", fill: "var(--color-run-problem-fill)" },
  skipped: { stroke: "var(--color-run-skip-stroke)", fill: "var(--color-run-skip-fill)" },
};

// 실행 모드 노드 바디 — 노드 색·diff·SP 상태보다 앞선다(실행 화면에선 상태가 유일한 신호). 범례 견본도 같은 값을 쓴다
export function runNodeStyle(status: RunNodeStatus): CSSProperties {
  const look = RUN_NODE_LOOK[status];
  const style = nodeStyle(look.stroke, look.fill);
  if (status === "ready") return { ...style, borderStyle: "dashed" };
  if (status === "skipped") return { ...style, opacity: 0.55 };
  return style;
}

// 프로세스 단계 노드 — node_type별 모양(사각/마름모/알약), 좌(입력)/우(출력) 핸들로 선후 연결.
// isConnectable — 노드 레벨 connectable(임베드 자식 false)이 여기로 전달됨. Handle에 명시 forward 필수 (F3).
export function ProcessNode({ id, data, isConnectable, selected }: NodeProps<AppNode>) {
  const { t } = useI18n();
  const {
    ctrlDragIds,
    onConnectPlaceholder,
    onResizeNode,
    displayFields,
    printDocument = false,
    printing = false,
  } = useNodeActions();
  // 노드 아래 종료 조건 캡션 유무 — 비교 화면 diff 필을 그 아래로 내린다
  const hasEndCaption = (getConditionCaptions(data, displayFields)?.end ?? "") !== "";
  const showCopyBadge = ctrlDragIds.has(id);
  // SP 폭 조절 — 드래그 중엔 로컬(전 캔버스 리렌더 방지), 종료 시 onResizeNode로 영속.
  // zoom은 구독 없이 드래그 시작 때 스토어에서 읽는다(줌 변경마다 전 노드 리렌더 금지).
  const rfStore = useStoreApi();
  // 휴식↔활성 배선 — 호버 또는 선택이면 활성(NodeFields의 NODE_ALT_DELAY_MS 카운트 시작 트리거)
  const [hovered, setHovered] = useState(false);
  const fieldsActive = hovered || (selected ?? false);
  // 출구 그룹 — 병렬 배지·안쪽 링·SP 끝 배지 공용 구독 하나(드래그 중 엣지 스토어 갱신마다 셀렉터가 돈다)
  const outputGroups = useNodeOutputGroups(id, data.nodeType, data.parallelOutputs);
  const [spDragWidth, setSpDragWidth] = useState<number | null>(null);
  const spResizeRef = useRef<{ pointerId: number; startX: number; startWidth: number; zoom: number } | null>(null);
  // 표시 폭 — 드래그 로컬 > 저장값 > 기본. 저장값도 렌더에서 클램프(경계 밖 값 방어)
  const spStoredWidth =
    data.nodeWidth != null ? Math.min(SP_MAX_WIDTH, Math.max(SP_BASE_WIDTH, data.nodeWidth)) : null;
  const spWidth = spDragWidth ?? spStoredWidth;
  // subprocess는 단일색 고정 — 과거 저장된 color도 렌더에서 무시(데이터 무변경) (spec 2026-07-06 §9).
  // 예외: 연계 캔버스의 외부 L6(spOriginPath 주입)는 홈 L5별 색을 그대로 쓴다 (2026-08-28 개선)
  const color =
    data.nodeType === "subprocess"
      ? (data.spOriginPath ? data.color : "") || DEFAULT_COLORS.subprocess
      : data.color || DEFAULT_COLORS[data.nodeType];
  const fill = deriveFill(color);
  const commentCount = data.commentCount ?? 0;
  // 비교화면 diff — diff색 테두리/틴트/뱃지로 표시(에디터에선 diffStatus 미설정 → 자기색). 선택 링은 오버레이 담당.
  const diff = data.diffStatus;
  // SP 바디 상태 — 미등록(명시 null만: linkedMapId 미전달 표면 오적용 방지)=점선 에러, 외부 L6=뉴트럴+컬러 탭
  const spPlaceholder = data.nodeType === "subprocess" && data.linkedMapId === null;
  // 지정해제·삭제된 링크도 같은 F/U 룩 — 에러 배너+삼각 배지 혼합을 플레이스홀더 언어로 통일 (2026-08-30)
  const spUndesignated = data.nodeType === "subprocess" && !!data.undesignated;
  // 슬롯 미싱 3상태 — 해제·이양·삭제 모두 플레이스홀더와 같은 점선 에러 룩 (spec 2026-09-06 §7.1)
  const spMissing =
    spUndesignated ||
    data.spSlotState === "unassigned" ||
    data.spSlotState === "superseded" ||
    data.spSlotState === "deleted";
  const spExternal = data.nodeType === "subprocess" && !!data.spOriginPath && !spPlaceholder;
  // 외부 L6의 홈 L5 색(탭·아이콘·출처 배지) — 문서용 출력은 테마의 하위프로세스 톤(Word 변수, 비교 문서용은 보조 글자색)
  const spAccent = printDocument ? "var(--word-sp-bar, var(--cmp-doc-sub))" : color;
  // 출처 배지 경로 — 외부 L6는 라이브 파생(spOriginPath), 플레이스홀더는 저장된 출처 L5 (design §10.1)
  const originPath =
    data.spOriginPath ?? (spPlaceholder ? (data.placeholderCategoryPath ?? null) : null);
  const style = data.runStatus
    ? runNodeStyle(data.runStatus)
    : diff
    ? diffNodeStyle(diff)
    : data.diffMuted
      ? mutedNodeStyle()
      : spPlaceholder || spMissing
      ? placeholderNodeStyle()
      : spExternal
        ? externalSpNodeStyle(color)
        : nodeStyle(color, fill);
  const diffFields = data.diffFields ?? [];
  // 병렬 링 — 비교 화면(diff)엔 없고, SP는 끝 핸들 없이 변 핸들로 그리는 비교 화면(sideHandles)에서도 뺀다
  const ringStyle = diff ? null : getParallelRingStyle(outputGroups, data.parallelOutputs);
  const spRingStyle = data.sideHandles === true ? null : ringStyle;

  if (data.nodeType === "subprocess") {
    return (
      // justify-start — 라벨을 상단 고정해 좌/우 핸들 라벨 라인 앵커(18px)와 정합 (사용자 요청 2026-08-25)
      <div
        className="group bpm-node-emph relative flex min-h-[64px] w-[180px] flex-col justify-start rounded-sm px-3 py-2 text-sm transition-all duration-150"
        style={{ ...style, ...(spWidth !== null ? { width: spWidth } : null), ...spRingStyle }}
        data-shell="subprocess"
        data-diff-status={diff}
        data-parallel-ring={spRingStyle ? "" : undefined}
        title={data.diffNote}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      >
        {/* 폭 조절 그립 — 우측 경계 전체 높이, 노드 호버 시 히트박스 표시→그립 호버 시 강조 (2026-08-30 #5·#6).
            DOM 첫 자식 배치라 뒤에 오는 출력 핸들이 자연히 위에 얹혀 연결 드래그와 공존한다. */}
        {onResizeNode !== null && data.sideHandles !== true && !diff && (
          <div
            data-id="sp-resize-grip"
            title={t("node.resizeHint")}
            onPointerDown={(event) => {
              event.stopPropagation();
              event.currentTarget.setPointerCapture(event.pointerId);
              spResizeRef.current = {
                pointerId: event.pointerId,
                startX: event.clientX,
                startWidth: spWidth ?? SP_BASE_WIDTH,
                zoom: rfStore.getState().transform[2] || 1,
              };
            }}
            onPointerMove={(event) => {
              const drag = spResizeRef.current;
              if (drag === null || drag.pointerId !== event.pointerId) return;
              const next = drag.startWidth + (event.clientX - drag.startX) / drag.zoom;
              setSpDragWidth(Math.round(Math.min(SP_MAX_WIDTH, Math.max(SP_BASE_WIDTH, next))));
            }}
            onPointerUp={(event) => {
              const drag = spResizeRef.current;
              spResizeRef.current = null;
              event.currentTarget.releasePointerCapture(event.pointerId);
              if (drag === null) return;
              // 확정 — 기본 폭이면 null 소거(저장 안 함), 아니면 영속. 로컬은 데이터가 이어받는다.
              const final = spDragWidth ?? drag.startWidth;
              onResizeNode(id, final <= SP_BASE_WIDTH ? null : final);
              setSpDragWidth(null);
            }}
            // top-7(28px) — 우측 출력 핸들(anchorTop 18, 11px → 세로 12.5~23.5px) 아래에서 시작해
            // 경계 위에 그대로 두고도 히트박스가 안 겹친다 (사용자 정정 2026-08-30: 수평 이동 금지)
            className="nodrag nopan absolute bottom-1 right-0 top-7 w-1.5 cursor-ew-resize rounded-l-xs bg-ink/10 opacity-0 transition-all duration-150 hover:bg-accent/60 group-hover:opacity-100"
          />
        )}
        {diff && <DiffBadge status={diff} />}
        {diffFields.length > 0 && <DiffFieldPills fields={diffFields} belowCaption={hasEndCaption} />}
        {/* 좌측 컬러 탭(C안) — 보더 위를 덮도록 음수 오프셋, 홈 L5 색 표시 (2026-08-29) */}
        {spExternal && !diff && (
          <span
            aria-hidden
            className="pointer-events-none absolute rounded-l-sm"
            style={{ left: -1.5, top: -1.5, bottom: -1.5, width: 5, background: spAccent }}
          />
        )}
        {/* 비교 화면 SP는 끝 핸들 없이 변 핸들로 그려 끝 키가 사라진다 — SpOutputBadge와 같은 가드 */}
        {!diff && data.sideHandles !== true && (
          <>
            <ParallelHoverBadge outputGroups={outputGroups} ends={data.subEnds} visible={hovered} />
          </>
        )}
        <div className="mb-0.5 empty:hidden"><GmpPill nodeId={id} data={data} /></div>
        {/* SP 마크는 라벨 앞에만 — 아래 줄들(필드·IO)이 노드 전체 폭을 쓴다 (사용자 요청 2026-08-23) */}
        <div className="flex items-center gap-1.5 font-medium text-ink">
          <Workflow
            size={16}
            strokeWidth={1.5}
            className="shrink-0 text-ink-secondary"
            style={spExternal ? { color: spAccent } : undefined}
          />
          <div className="min-w-0">
            {/* 타이틀 = 링크된 맵 이름 고정 — 인라인 이름 편집 차단 (F5) */}
            <NodeTitle id={id} label={data.label} editable={false} />
            {!diff && data.sideHandles !== true && (
              <SpOutputBadge outputGroups={outputGroups} ends={data.subEnds ?? []} />
            )}
          </div>
          {/* 업무체계 필 — 일반 맵에서 링크맵이 프레임워크 소속일 때, 3초 호버로 체계 피크 (2026-08-30) */}
          {data.spFrameworkCategoryId != null && data.linkedMapId != null && (
            <FrameworkPeekPill
              categoryId={data.spFrameworkCategoryId}
              linkedMapId={data.linkedMapId}
              path={data.spFrameworkPath ?? ""}
            />
          )}
        </div>
        {data.spRecentHandover && (
          <span
            data-id="node-recent-handover"
            className="mt-0.5 self-start rounded-xs border border-accent-tint-border bg-accent-tint px-1 py-px text-xs text-accent"
          >
            {t("framework.recentHandover")}
          </span>
        )}
        {/* 외부 L5 출신 배지 — 연계 캔버스에서 링크맵의 현 소속이 이 캔버스 L5와 다를 때(라이브 파생).
            마지막 2세그먼트만 표시, 전체 경로는 툴팁 (design 2026-08-28 §8) */}
        {originPath &&
          (spExternal && data.spOriginCategoryId != null && data.linkedMapId != null ? (
            // 외부 L6 출처 배지 — 클릭 시 출신 L5 드릴인 피크(FrameworkChip 재활용) (사용자 요청 2026-08-30)
            <FrameworkPeekTrigger
              dataId="node-origin-badge"
              categoryId={data.spOriginCategoryId}
              linkedMapId={data.linkedMapId}
              title={originPath}
              className="nodrag nopan mt-0.5 inline-block max-w-full cursor-pointer self-start truncate rounded-xs border px-1 py-px text-xs transition-opacity duration-150 hover:opacity-80"
              style={
                printDocument
                  ? {
                      // GMP 필과 같은 문서 톤(globals.css .bpm-export-word .bpm-gmp-pill)
                      background: "transparent",
                      borderColor: "var(--word-pill-stroke, var(--cmp-doc-label-stroke))",
                      color: "var(--word-pill-ink, var(--cmp-doc-sub))",
                    }
                  : {
                      background: `color-mix(in srgb, ${color} 12%, white)`,
                      borderColor: `color-mix(in srgb, ${color} 38%, white)`,
                      color: `color-mix(in srgb, ${color} 72%, var(--color-ink))`,
                    }
              }
            >
              {originPath.split("/").slice(-2).join("/")}
            </FrameworkPeekTrigger>
          ) : (
            <div
              data-id="node-origin-badge"
              title={originPath}
              className={`mt-0.5 max-w-full self-start truncate rounded-xs border px-1 py-px text-xs ${
                // 플레이스홀더는 바디와 동톤(에러) — 외부 L6는 위 트리거 분기가 담당
                spPlaceholder
                  ? "border-error/40 bg-error/10 text-error"
                  : "border-hairline bg-surface-alt text-ink-tertiary"
              }`}
            >
              {originPath.split("/").slice(-2).join("/")}
            </div>
          ))}
        {/* 지정 어트리뷰트 줄 — 표시 필드 설정(displayFields)을 따르고, 미지정이면 sp* 비어 자동 생략 */}
        <NodeFields data={data} active={fieldsActive} />
        <NodeParams data={data} />
        <NodeIoDetails nodeId={id} data={data} nodeSelected={selected ?? false} />
        <NodeConditionCaption data={data} side="start" />
        <NodeConditionCaption data={data} side="end" />
        {/* 버전 추적 배너(하단) — 새 발행본이 우선(핀 고정을 함의), 아니면 핀 고정 안내만.
            점+텍스트보다 가시성 강화: 전체 폭 틴트 배너 (사용자 요청 2026-08-23).
            문서용 출력엔 편집 안내라 전부 뺀다(lib/export도 캡처 때 숨기지만, 출력 보기에서 빼야 노드 크기가 출력과 같다) */}
        {printDocument ? null : data.updateAvailable ? (
          // 배너는 한 줄 고정(짧은 문구+truncate) — 전문은 툴팁 (사용자 요청 2026-08-23)
          <div
            data-id="sp-banner-update"
            title={t("subprocess.updateAvailable")}
            className="mt-1 flex items-center gap-1 rounded-xs border border-accent-tint-border bg-accent-tint px-1.5 py-0.5 text-xs text-accent"
          >
            <CircleArrowUp size={12} strokeWidth={1.5} className="shrink-0" />
            <span className="truncate">{t("subprocess.updateBanner")}</span>
          </div>
        ) : data.spSlotState === "unassigned" ||
          data.spSlotState === "superseded" ||
          data.spSlotState === "deleted" ? (
          <button
            type="button"
            data-id="sp-banner-slot-missing"
            title={t("framework.replaceCta")}
            className="nodrag nopan mt-1 flex w-full items-center gap-1 rounded-xs border border-error/40 bg-error/10 px-1.5 py-0.5 text-left text-xs text-error transition-colors duration-150 hover:border-error"
            onClick={(event) => {
              event.stopPropagation();
              onConnectPlaceholder?.(id);
            }}
          >
            <TriangleAlert size={12} strokeWidth={1.5} className="shrink-0" />
            <span className="truncate">
              {data.spSlotState === "superseded"
                ? data.spSuccessorName
                  ? t("framework.slotState.superseded", { name: data.spSuccessorName })
                  : t("framework.slotState.supersededNoName")
                : data.spSlotState === "deleted"
                  ? t("framework.slotState.deleted")
                  : t("framework.slotState.unassigned")}
            </span>
          </button>
        ) : data.undesignated ? (
          data.spLinkDeleted && onConnectPlaceholder ? (
            // 스테일 링크(삭제·이양된 맵) 교체 CTA — 연결 다이얼로그 재사용, 후계자 추천 동반 (2026-08-30)
            <button
              type="button"
              data-id="sp-banner-undesignated"
              title={t("framework.replaceCta")}
              onClick={(event) => {
                event.stopPropagation();
                onConnectPlaceholder(id);
              }}
              className="nodrag nopan mt-1 flex w-full items-center gap-1 rounded-xs border border-error/40 bg-error/10 px-1.5 py-0.5 text-xs text-error transition-colors duration-150 hover:border-error"
            >
              <Link2 size={12} strokeWidth={1.5} className="shrink-0" />
              <span className="truncate">{t("framework.replaceCta")}</span>
            </button>
          ) : (
            // 지정 해제 — 점선 바디와 같은 에러 톤으로 사유를 글로도 안내 (사용자 요청 2026-08-25)
            <div
              data-id="sp-banner-undesignated"
              title={t("subprocess.undesignated")}
              className="mt-1 flex items-center gap-1 rounded-xs border border-error/40 bg-error/10 px-1.5 py-0.5 text-xs text-error"
            >
              <AlertTriangle size={12} strokeWidth={1.5} className="shrink-0" />
              <span className="truncate">{t("subprocess.undesignatedBanner")}</span>
            </div>
          )
        ) : data.linkedMapId == null && data.hideLinkBanner !== true ? (
          spPlaceholder && onConnectPlaceholder ? (
            // 후차 연결 CTA — 배너 자체가 진입점(연계 캔버스 편집 모드 전용) (design §10.1, 2026-08-29)
            <button
              type="button"
              data-id="sp-banner-placeholder"
              title={t("framework.connectCta")}
              onClick={(event) => {
                event.stopPropagation();
                onConnectPlaceholder(id);
              }}
              className="nodrag nopan mt-1 flex w-full items-center gap-1 rounded-xs border border-error/40 bg-error/10 px-1.5 py-0.5 text-xs text-error transition-colors duration-150 hover:border-error"
            >
              <Link2 size={12} strokeWidth={1.5} className="shrink-0" />
              <span className="truncate">{t("framework.connectCta")}</span>
            </button>
          ) : (
            // 플레이스홀더(링크 미지정) — 셋업 미완 앰버 톤(해제=에러와 강도 구분) (사용자 요청 2026-08-25)
            <div
              data-id="sp-banner-placeholder"
              title={t("subprocess.placeholderNotice")}
              className={`mt-1 flex items-center gap-1 rounded-xs border px-1.5 py-0.5 text-xs ${
                // 바디가 점선 에러 톤일 때(명시 null) 배너도 동톤 — 미전달 표면(undefined)은 기존 앰버 유지
                spPlaceholder ? "border-error/40 bg-error/10 text-error" : "border-changed/40 bg-changed/10 text-changed"
              }`}
            >
              <AlertTriangle size={12} strokeWidth={1.5} className="shrink-0" />
              <span className="truncate">{t("subprocess.placeholderBanner")}</span>
            </div>
          )
        ) : data.followLatest === false ? (
          <div
            data-id="sp-banner-pinned"
            title={t("subprocess.pinnedNotice")}
            className="mt-1 flex items-center gap-1 rounded-xs border border-hairline bg-surface-alt px-1.5 py-0.5 text-xs text-ink-secondary"
          >
            <Pin size={12} strokeWidth={1.5} className="shrink-0" />
            <span className="truncate">{t("subprocess.pinnedBanner")}</span>
          </div>
        ) : data.followLatest === true && !printing ? (
          // 최신본 추종 중(기본 상태) — 박스 없는 강조 글자 한 줄. 기본 상태가 배너 박스까지 두르면
          // 과해서 가장 조용한 표현으로: 색은 조치 필요 상태에만, 정보 박스는 핀 고정까지만
          // (사용자 결정 2026-08-25). 위에서 미지정/해제를 걸렀으니 여기 오면 실링크+지정 유효.
          <div
            data-id="sp-banner-following"
            title={t("subprocess.followingNotice")}
            className="mt-1 flex items-center gap-1 text-xs font-semibold text-ink-secondary"
          >
            <RefreshCw size={12} strokeWidth={1.5} className="shrink-0" />
            <span className="truncate">{t("subprocess.followingBanner")}</span>
          </div>
        ) : null}
        {data.hasDescendantChange && <DescendantChangeBadge />}
        {commentCount > 0 && <UnresolvedCommentBadge count={commentCount} />}
        {data.runStatus && <RunStatusBadge status={data.runStatus} />}
        <RunNodeRing hint={data.runHint === true} flash={data.runFlash === true} />
        {data.spUrl && <UrlBadge url={data.spUrl} />}
        <NodeWarningBadge data={data} />
        {/* 미지정 상태는 점선 바디+배너가 신호 — 코너 삼각 배지는 제거, 잠금 배지도 그동안 억제 (2026-08-30 통일) */}
        {!data.undesignated && data.locked ? <LockedBadge /> : null}
        {/* 핸들은 잠금 무관 유지 — 호스트의 입력/대표출력 엣지가 살아있어야 봉인 박스가 흐름에 연결됨.
            비교뷰는 모든 엣지를 4변 핸들로 재매핑하므로 diff 여부와 무관하게 NodeHandles 필요
            (unchanged subprocess가 SubprocessHandles를 렌더하면 엣지가 앵커 실패 — F1). */}
        {diff || data.sideHandles ? (
          <NodeHandles connectable={isConnectable ?? true} />
        ) : (
          <SubprocessHandles ends={data.subEnds ?? []} connectable={isConnectable ?? true} anchorTop={18} />
        )}
      </div>
    );
  }

  if (data.nodeType === "decision") {
    return (
      <div
        className="group relative flex h-24 w-[116px] items-center justify-center"
        title={data.diffNote}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
      >
        {/* 마름모는 회전한 정사각형 + 화면축 scaleX(1.2)로 가로가 살짝 긴 1:1.2 비율(사용자 요청 2026-08-23).
            텍스트는 회전하지 않은 레이어에 둔다. 박스 폭 116은 canvas.ts nodeSizeOf와 동기화 필수 */}
        <div
          className="bpm-node-emph absolute left-1/2 top-1/2 h-[72px] w-[72px] rounded-sm transition-all duration-150"
          style={{ ...style, transform: "translate(-50%, -50%) scaleX(1.2) rotate(45deg)" }}
          data-shell="decision"
          data-diff-status={diff}
        />
        <RunNodeRing
          hint={data.runHint === true}
          flash={data.runFlash === true}
          className="left-1/2 top-1/2 h-[72px] w-[72px] rounded-sm"
          style={{ transform: "translate(-50%, -50%) scaleX(1.2) rotate(45deg)" }}
        />
        {diff && <DiffBadge status={diff} className="-top-1 left-1/2 -translate-x-1/2" />}
        {/* GMP 태그는 왼쪽 위 바깥쪽(#4) — 가운데 3줄 제목·우상단 코멘트 배지와 겹치지 않게 */}
        <GmpPill nodeId={id} data={data} className="absolute -left-2 top-0 z-10" />
        <div className="bpm-decision-title-box relative max-w-24 text-center text-xs font-medium text-ink">
          <NodeTitle id={id} label={data.label} clamp3 />
          {data.hasChildren && (
            <div className="inline-flex items-center gap-0.5 text-[10px] text-accent">
              <CornerDownRight size={12} strokeWidth={1.5} />
              {t("node.childBadge")}
            </div>
          )}
        </div>
        {/* 시작 조건 캡션 — 마름모 위(일반 노드와 같은 자리 규칙) */}
        <NodeConditionCaption data={data} side="start" placement="diamond-top" />
        {/* 종료 조건·어트리뷰트·파라미터·IO — 마름모 박스(h-24 w-[116px])를 넘치지 않게 아래 절대배치 캡션으로.
            절대배치라 React Flow 측정 크기가 불변 → 핸들·엣지 앵커 무영향.
            IO는 미선택이면 개수 칩(호버 카드), 선택하면 전체 박스 (사용자 결정 2026-10-13 A안). */}
        {/* data-id: 액션 바(node-action-bar)가 이 확장 블록 높이를 실측해 겹치지 않게 내려간다 */}
        <div
          data-id="node-below-extension"
          className="absolute left-1/2 top-full flex w-max max-w-44 -translate-x-1/2 flex-col items-center"
        >
          <NodeConditionCaption data={data} side="end" placement="inline" />
          <NodeFields data={data} active={fieldsActive} />
          <NodeParams data={data} className="justify-center" />
          <DecisionIoIsland nodeId={id} data={data} selected={selected ?? false} />
          {/* 비교 diff 필 — 마름모 바로 아래 절대 배치는 캡션·입출력 요약을 덮었다. 블록 맨 아래에 이어 쌓는다 */}
          {diffFields.length > 0 && <DiffFieldPills fields={diffFields} inline />}
        </div>
        {/* 배지는 박스 진짜 코너로 — 마름모 내접 3줄 제목을 가리지 않게 아래·바깥으로 이동(#5) */}
        {data.hasDescendantChange && <DescendantChangeBadge className="right-3 top-3" />}
        {commentCount > 0 && <UnresolvedCommentBadge count={commentCount} className="right-0 top-0" />}
        {data.runStatus && <RunStatusBadge status={data.runStatus} className="right-3 top-3" />}
        {data.url && <UrlBadge url={data.url} className="bottom-0 left-0" />}
        <NodeWarningBadge data={data} className="bottom-0 right-0" />
        {showCopyBadge && <CopyDragBadge className="right-3 top-3" />}
        <NodeHandles connectable={isConnectable ?? true} />
      </div>
    );
  }

  const isTerminal = data.nodeType === "start" || data.nodeType === "end";
  // 터미널 커스텀 라벨 — 타입 필("Start"/"End") + 라벨 본문 분리, 왼쪽 정렬(일반 노드와 동일 결).
  // 설명(노트)은 캔버스에 노출하지 않는다 — 다른 노드처럼 인스펙터·편집 모달에서만 (사용자 결정 2026-08-24).
  const customTerminal = isTerminal && hasCustomTerminalLabel(data.label);
  // 긴 라벨은 max-w-[240px](canvas.ts NODE_MAX_WIDTH 동기화)에서 wrap — break-words로 무공백 토큰도 분절
  // 터미널 곡률은 rounded-full 대신 한 줄 높이의 반지름 고정(19px) — 내용이 늘어나 키가 커져도
  // 타원이 계란형으로 변하지 않고 같은 곡률의 둥근 사각형이 된다(사용자 요청 2026-08-24).
  // 기본 라벨(Start/End 한 단어) 알약만 가운데 정렬 유지 — 좁은 알약에서 좌정렬은 쏠려 보인다.
  return (
    <div
      className={`group bpm-node-emph relative break-words px-3 py-2 text-sm transition-all duration-150 ${
        isTerminal
          ? `min-w-[90px] max-w-[240px] rounded-[19px] ${customTerminal ? "text-left" : "text-center"}`
          : "min-w-[150px] max-w-[240px] rounded-sm"
      }`}
      style={ringStyle ? { ...style, ...ringStyle } : style}
      data-shell={data.nodeType}
      data-parallel-ring={ringStyle ? "" : undefined}
      title={data.diffNote}
      data-diff-status={diff}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {diff && <DiffBadge status={diff} />}
      {diffFields.length > 0 && <DiffFieldPills fields={diffFields} belowCaption={hasEndCaption} />}
      {!diff && (
        <>
          <ParallelHoverBadge outputGroups={outputGroups} visible={hovered} />
        </>
      )}
      <div className="mb-0.5 empty:hidden"><GmpPill nodeId={id} data={data} /></div>
      {customTerminal && (
        // 타입 필 — GMP 필과 같은 자리(본문 첫 줄 좌측). 노드색 테두리+틴트로 소속을 드러낸다.
        <div className="mb-0.5 flex justify-start">
          <span
            data-id="node-terminal-pill"
            className="inline-flex items-center gap-0.5 whitespace-nowrap rounded-full border px-1.5 py-0 text-[10px] font-semibold leading-4"
            style={{ borderColor: color, background: "var(--color-surface)", color }}
          >
            {/* 아이콘은 화면 전용 — 문서용 출력은 글자만(사용자 결정 2026-10-19) */}
            {printDocument ? null : data.nodeType === "start" ? (
              <Play size={10} strokeWidth={1.5} className="shrink-0" />
            ) : (
              <Flag size={10} strokeWidth={1.5} className="shrink-0" />
            )}
            {data.nodeType === "start" ? "Start" : "End"}
          </span>
        </div>
      )}
      <div className="font-medium text-ink">
        <NodeTitle
          id={id}
          label={data.label}
          displayLabel={
            isTerminal && !customTerminal
              ? terminalDisplayLabel(data.nodeType, data.label)
              : undefined
          }
        />
      </div>
      <NodeFields data={data} active={fieldsActive} />
      <NodeParams data={data} />
      <NodeIoDetails nodeId={id} data={data} nodeSelected={selected ?? false} />
      <NodeConditionCaption data={data} side="start" />
      <NodeConditionCaption data={data} side="end" />
      {data.hasChildren && (
        <div className="mt-0.5 inline-flex items-center gap-0.5 text-xs text-accent">
          <CornerDownRight size={12} strokeWidth={1.5} />
          {t("node.openChildTitle")}
        </div>
      )}
      {data.hasDescendantChange && <DescendantChangeBadge />}
      {commentCount > 0 && <UnresolvedCommentBadge count={commentCount} />}
      {/* 시작·끝은 흐름이 지나가며 계산되는 노드라 배지 없이 색만(목업과 같다) */}
      {data.runStatus && !isTerminal && <RunStatusBadge status={data.runStatus} />}
      <RunNodeRing hint={data.runHint === true} flash={data.runFlash === true} />
      {data.url && <UrlBadge url={data.url} />}
      <NodeWarningBadge data={data} />
      {showCopyBadge && <CopyDragBadge />}
      {/* 좌/우 핸들 = 제목 라인 높이(py-2 8px + text-sm 줄높이 20의 절반 = 18px).
          터미널(알약)은 단일 라인 중앙 정렬이라 기본 50% 유지 */}
      <NodeHandles connectable={isConnectable ?? true} sideAnchorTop={isTerminal ? undefined : 18} />
    </div>
  );
}
