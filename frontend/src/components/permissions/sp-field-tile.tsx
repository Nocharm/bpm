"use client";

// 필드 타일 — 2열 그리드의 단추. 아이콘 + 라벨(작고 톤다운) + 값(우측 강조).
// 값을 표시할 자리가 모자랄 때만 라벨을 생략한다(실측, 사용자 피드백 2026-09-03).
// 클릭한 마우스 좌표를 넘겨 입력 팝오버가 그 자리에 뜬다 (design 2026-09-03 followups §5).
// wide: 두 열을 가로지르는 슬림한 행 타일 — 라벨 좌·값 우, 긴 값도 줄바꿈으로 다 보인다(부서·담당자,
// 사용자 결정 2026-09-03). readOnly: 클릭 없이 값만 보여주는 정적 타일(뷰어·잠금·게시본).

import type { LucideIcon } from "lucide-react";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

interface SpFieldTileProps {
  dataId: string;
  icon: LucideIcon;
  label: string;
  // 표시용 값 — 비어 있으면 라벨만 보인다
  value: string;
  // 값 앞 장식(색 견본·부서 필 등) — 값 문자열과 함께 표시. 값 문자열이 비어도 filled로 친다
  valueNode?: ReactNode;
  // 값이 없을 때 우측에 흐리게 보이는 안내("미입력") — 읽기 목록에서 누락 항목을 감추지 않기 위해
  placeholder?: string;
  // 값 글자 크기 — 문장이 들어오는 필드(시작·종료 조건)는 한 단계 작게 (사용자 피드백 2026-09-03)
  valueSize?: "caption" | "fine";
  disabled?: boolean;
  disabledHint?: string;
  active?: boolean;
  wide?: boolean;
  // wide 타일이 부모 2열 그리드를 가로지를지 — 담당자·역할처럼 한 행을 나눠 쓰는 래퍼 안에서는 false
  spanColumns?: boolean;
  // 값이 있으면 라벨을 생략하고 값만 — 좁은 칸의 역할 타일(아이콘이 뜻을 대신, 사용자 결정 2026-09-12)
  labelHiddenWhenFilled?: boolean;
  readOnly?: boolean;
  // 라벨 고정 — 값이 길어도 라벨을 지우지 않고 값 쪽을 말줄임. 라벨이 있어야 값의 뜻이 통하는 경우
  // (사용자 결정 2026-09-09)
  labelFixed?: boolean;
  onOpen?: (at: { x: number; y: number }) => void;
}

// 아이콘 16 + 간격 8×2 + 좌우 패딩 10×2 — 라벨은 최소 이만큼은 보여야 의미가 있다
const FIXED_WIDTH = 16 + 16 + 20;
const MIN_LABEL_WIDTH = 44;

export function SpFieldTile({
  dataId, icon: Icon, label, value, valueNode, placeholder, valueSize = "caption",
  disabled, disabledHint, active, wide, spanColumns = true, labelHiddenWhenFilled = false, readOnly, labelFixed, onOpen,
}: SpFieldTileProps) {
  const filled = value.trim() !== "" || valueNode != null;
  const buttonRef = useRef<HTMLDivElement | null>(null);
  const valueRef = useRef<HTMLSpanElement | null>(null);
  const [hideLabel, setHideLabel] = useState(false);

  // 값의 실제 폭(scrollWidth)이 라벨 최소 폭까지 잡아먹으면 라벨 생략 — 리사이즈에도 재판정.
  // wide 타일은 라벨을 항상 그린다(값이 줄바꿈으로 내려간다). labelFixed는 라벨 대신 값을 말줄임
  useLayoutEffect(() => {
    const button = buttonRef.current;
    const valueEl = valueRef.current;
    if (!button || !valueEl || !filled || wide || labelFixed) {
      setHideLabel(false);
      return;
    }
    const measure = () => {
      const available = button.clientWidth - FIXED_WIDTH;
      setHideLabel(valueEl.scrollWidth + MIN_LABEL_WIDTH > available);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(button);
    return () => observer.disconnect();
  }, [filled, value, wide, labelFixed]);

  // 호버 = 흰 배경 + 보더 강조(사용자 피드백 2026-09-03). 읽기 타일은 호버 반응 없음
  const tone = readOnly
    ? filled
      ? "border-accent-tint-border bg-accent-tint/40"
      : "border-hairline bg-surface"
    : active
      ? "border-accent bg-accent-tint"
      : filled
        ? "border-accent-tint-border bg-accent-tint/40 hover:border-accent hover:bg-surface"
        : "border-hairline bg-surface hover:border-border-strong";
  // 값은 잘리지 않는다 — 좁으면 라벨이 먼저 줄고, 그래도 모자라면 라벨을 생략(hideLabel)한 뒤에야 값이 잘린다.
  // wide 타일은 라벨을 자연폭으로 고정하고 값이 줄바꿈으로 내려간다(부서 경로처럼 긴 값)
  const body = filled ? (
    <>
      {(wide || !hideLabel) && !labelHiddenWhenFilled && (
        <span className={`text-fine text-ink-tertiary ${wide || labelFixed ? "shrink-0" : "min-w-0 truncate"}`}>{label}</span>
      )}
      <span
        ref={valueRef}
        className={`ml-auto inline-flex items-center gap-1.5 ${valueSize === "fine" ? "text-fine" : "text-caption"} font-semibold text-ink ${wide ? "min-w-0 justify-end text-right break-keep" : hideLabel || labelFixed ? "min-w-0 truncate" : "shrink-0"}`}
      >
        {valueNode}
        {value.trim() !== "" && <span className={wide || hideLabel || labelFixed ? "min-w-0 truncate" : ""}>{value}</span>}
      </span>
    </>
  ) : placeholder ? (
    <>
      <span className={`text-fine text-ink-tertiary ${wide ? "shrink-0" : "min-w-0 truncate"}`}>{label}</span>
      <span className="ml-auto shrink-0 text-caption text-ink-muted">{placeholder}</span>
    </>
  ) : (
    <span className="min-w-0 truncate text-caption text-ink-secondary">{label}</span>
  );

  // overflow-hidden — 라벨 생략 판정이 끝나기 전 프레임이나 긴 라벨이 타일 밖으로 삐져나오지 않게
  const layout = `group flex min-w-0 items-center gap-2 overflow-hidden rounded-sm border px-2.5 text-left transition-[background-color,border-color,scale] duration-150 ${
    wide ? `${spanColumns ? "col-span-2 " : ""}py-1.5` : "py-2"
  } ${tone}`;
  const title = filled ? `${label}: ${value}`.trim().replace(/:$/, "") : label;
  const icon = <Icon size={16} strokeWidth={1.5} className={`shrink-0 ${filled ? "text-accent" : "text-ink-tertiary"}`} />;
  const filledAttr = filled ? "true" : "false";

  if (readOnly) {
    // ref — 읽기 타일도 라벨 생략 판정(긴 값이 타일을 넘지 않게)을 같이 받는다
    return (
      <div ref={buttonRef} data-id={dataId} data-filled={filledAttr} title={title} className={layout}>
        {icon}
        {body}
      </div>
    );
  }
  // 편집 타일은 button이 아니라 role=button div — 안에 부서 필 같은 중첩 버튼이 들어간다
  // (button 안의 button은 무효 HTML). 커서·눌림 피드백은 전역 button base와 같게 직접 준다.
  return (
    <div
      ref={buttonRef}
      role="button"
      tabIndex={disabled ? -1 : 0}
      data-id={dataId}
      data-filled={filledAttr}
      aria-disabled={disabled || undefined}
      title={disabled && disabledHint ? disabledHint : title}
      aria-label={label}
      onClick={(e) => {
        if (disabled) return;
        // 중첩 요소가 띄운 포털(조직 정보 모달 등) 안의 클릭은 React 트리로 여기까지 버블된다 —
        // DOM 포함 여부로 걸러 타일 팝오버가 덩달아 열리지 않게
        if (!e.currentTarget.contains(e.target as Node)) return;
        onOpen?.({ x: e.clientX, y: e.clientY });
      }}
      onKeyDown={(e) => {
        if (disabled || (e.key !== "Enter" && e.key !== " ")) return;
        if (e.target !== e.currentTarget) return; // 중첩 버튼(필)의 키 입력은 그쪽이 처리
        e.preventDefault();
        const rect = e.currentTarget.getBoundingClientRect();
        onOpen?.({ x: rect.left + rect.width / 2, y: rect.bottom });
      }}
      className={`${layout} ${disabled ? "cursor-not-allowed opacity-40" : "cursor-pointer active:scale-[0.97]"}`}
    >
      {icon}
      {body}
    </div>
  );
}
