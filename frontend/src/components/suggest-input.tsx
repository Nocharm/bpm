"use client";

// 단일값 자유입력 + 제안 드롭다운 — 관리 목록(카탈로그) 자동완성 필드의 공용 엔진(역할·시스템).
// 제안은 lib/search filterByQuery 랭킹(부분일치·초성·로마자), 타이핑 중 접두 일치 첫 제안 자동 하이라이트(Enter/Tab 완성),
// ↑↓ 이동·Enter 확정·Esc 되돌림·blur 확정.
// 일치 없으면 입력값 그대로 확정(allowFree). 드롭다운은 body 포털 fixed z-[1400] — 타일 팝오버(1350) 위,
// DataFormPicker와 같은 층. row=인스펙터 행(우측 정렬 w-32) / field=팝오버·폼 전폭.
// 별칭(aliases)으로도 검색되고, 값·별칭 정확 일치 시 정식 표기(value)로 치환해 커밋한다.
// 설계: 2026-09-11-assignee-role-catalog-design.md §3.2, 2026-09-12-catalog-alias-node-swap-design.md §2

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { useI18n } from "@/lib/i18n";
import { filterByQuery } from "@/lib/search";

// 카탈로그 옵션 — 정식 표기 + 선택적 별칭. CatalogEntry가 그대로 만족한다.
export interface SuggestOption {
  value: string;
  aliases?: readonly string[];
}

interface SuggestInputProps {
  value: string;
  options: readonly SuggestOption[];
  // 확정 콜백 — 값이 바뀐 경우에만(trim 적용)
  onCommit: (next: string) => void;
  // 메뉴에서 항목을 고를 때마다(값이 같아도) — 시스템 Other 입구가 이미 Other일 때도 입력칸을 열게 (2026-12-14)
  onPick?: (value: string) => void;
  dataId: string;
  placeholder?: string;
  mode?: "row" | "field";
  maxLength?: number;
  // false면 목록 밖 값은 버리고 이전 값으로 되돌린다
  allowFree?: boolean;
  autoFocus?: boolean;
  ariaLabel?: string;
}

const DROPDOWN_WIDTH = 224;
const MAX_SUGGESTIONS = 8;
const MARGIN = 8; // 뷰포트 가장자리 최소 여백

// 인스펙터 시스템 입력(page.tsx)과 같은 행 문법 / 모달 팝오버 INPUT_CLASS와 같은 필드 문법.
// SystemSuggestInput의 Other 직접 입력칸도 같은 자리에 같은 모양으로 그린다
export const SUGGEST_ROW_CLASS =
  "w-32 min-w-0 truncate rounded-sm border border-hairline bg-surface-alt px-1.5 py-0.5 text-right text-caption text-ink placeholder:italic placeholder:text-ink-tertiary focus:border-accent focus:outline-none";
export const SUGGEST_FIELD_CLASS =
  "w-full rounded-sm border border-hairline bg-surface px-3 py-1.5 text-caption text-ink outline-none placeholder:italic placeholder:text-ink-tertiary focus:border-accent";

export function SuggestInput({
  value, options, onCommit, onPick, dataId, placeholder, mode = "field", maxLength = 100, allowFree = true, autoFocus,
  ariaLabel,
}: SuggestInputProps) {
  const { t } = useI18n();
  const [draft, setDraft] = useState(value);
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(-1);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const menuRef = useRef<HTMLUListElement | null>(null);
  // 바깥 값 변경(다른 노드 선택 등) → 초안 동기화. 편집 중(open)엔 seen·draft 갱신을 함께 미뤄
  // 메뉴가 닫힌 다음 렌더에서 반영한다 — 둘 중 하나만 미루면 열린 동안 온 변경이 소리없이 유실된다.
  // 커밋 직후(resyncPending)에는 값이 안 바뀌었어도 draft를 저장값으로 되돌린다 — 부모가 입력을 다른 값으로
  // 정규화하거나(시스템 Other) 버렸을 때 입력창이 버려진 글자를 계속 보여주지 않게 (review 2026-09-11)
  // (렌더 중 상태 조정, effect 아님)
  const [seen, setSeen] = useState(value);
  const [resyncPending, setResyncPending] = useState(false);
  if (!open && (value !== seen || resyncPending)) {
    setSeen(value);
    setDraft(value);
    if (resyncPending) setResyncPending(false);
  }

  const hits = open
    ? filterByQuery([...options], draft, (item) => [
        { field: "value", text: item.value },
        ...(item.aliases ?? []).map((alias) => ({ field: "alias", text: alias })),
      ])
        .slice(0, MAX_SUGGESTIONS)
        .map((hit) => hit.item)
    : [];
  // 자동완성 느낌 — 타이핑 중이고 첫 제안이 입력의 접두(값 또는 별칭)면 그 항목을 미리 하이라이트해
  // Enter/Tab 한 번으로 완성. 접두가 아닌 부분일치는 자유값 입력을 가로채지 않도록 하이라이트하지 않는다
  // (사용자 결정 2026-09-12). 명시적 ↑↓·호버 하이라이트가 있으면 그쪽이 우선.
  const [typed, setTyped] = useState(false);
  const prefix = draft.trim().toLocaleLowerCase();
  const isPrefixHit = (item: SuggestOption) =>
    item.value.toLocaleLowerCase().startsWith(prefix) ||
    (item.aliases ?? []).some((alias) => alias.toLocaleLowerCase().startsWith(prefix));
  const activeIndex =
    highlight >= 0 ? highlight : typed && prefix !== "" && hits.length > 0 && isPrefixHit(hits[0]) ? 0 : -1;

  const closeMenu = () => {
    setOpen(false);
    setPos(null);
    setHighlight(-1);
    setTyped(false);
  };
  const openMenu = () => {
    const el = inputRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const left = mode === "row" ? rect.right - DROPDOWN_WIDTH : rect.left;
    setPos({
      top: rect.bottom + 4,
      left: Math.max(MARGIN, Math.min(left, window.innerWidth - DROPDOWN_WIDTH - MARGIN)),
    });
    setHighlight(-1);
    setOpen(true);
  };
  const commit = (next: string) => {
    const trimmed = next.trim();
    closeMenu();
    setDraft(trimmed);
    setResyncPending(true);
    if (trimmed !== value.trim()) onCommit(trimmed);
  };
  const pick = (next: string) => {
    commit(next);
    onPick?.(next);
  };
  // Enter(useHighlight=true) — 하이라이트 항목 우선. blur(useHighlight=false)는 하이라이트를
  // 무시한다 — 마우스 호버만으로 highlight가 옮겨져 있을 수 있어(클릭 없이 딴 곳 blur), 그 상태로
  // 하이라이트를 확정하면 타이핑 중이던 draft가 아니라 호버 중이던 항목이 커밋된다.
  // 순서: (Enter만) 하이라이트 항목 > 대소문자 무시 정확 일치(표기 정규화) > 자유값 > 되돌림
  const settle = (useHighlight: boolean) => {
    if (useHighlight && activeIndex >= 0 && activeIndex < hits.length) {
      pick(hits[activeIndex].value);
      return;
    }
    const key = draft.trim().toLocaleLowerCase();
    const exact = options.find(
      (option) =>
        option.value.toLocaleLowerCase() === key ||
        (option.aliases ?? []).some((alias) => alias.toLocaleLowerCase() === key),
    );
    if (exact !== undefined) {
      commit(exact.value); // 별칭 입력도 정식 표기로 (design 2026-09-12 §2)
      return;
    }
    if (allowFree || key === "") {
      commit(draft);
      return;
    }
    setDraft(value);
    closeMenu();
  };

  // 스크롤·리사이즈로 앵커가 움직이면 닫는다(fixed 좌표 드리프트 방지). 메뉴 자체 스크롤은 예외
  useEffect(() => {
    if (!open) return undefined;
    const close = (event?: Event) => {
      if (event?.target instanceof Node && menuRef.current?.contains(event.target)) return;
      setOpen(false);
      setPos(null);
      setHighlight(-1);
    };
    window.addEventListener("resize", close);
    window.addEventListener("scroll", close, true);
    return () => {
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", close, true);
    };
  }, [open]);

  return (
    <>
      <input
        ref={inputRef}
        data-id={dataId}
        role="combobox"
        aria-expanded={open}
        aria-controls={`${dataId}-menu`}
        aria-label={ariaLabel}
        autoFocus={autoFocus}
        autoComplete="off"
        className={mode === "row" ? SUGGEST_ROW_CLASS : SUGGEST_FIELD_CLASS}
        value={draft}
        placeholder={placeholder}
        maxLength={maxLength}
        title={mode === "row" && draft !== "" ? draft : undefined}
        onFocus={openMenu}
        onChange={(event) => {
          setDraft(event.target.value);
          setHighlight(-1);
          setTyped(true);
          if (!open) openMenu();
        }}
        onBlur={() => settle(false)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            if (!open) {
              openMenu();
              return;
            }
            if (hits.length === 0) return;
            const delta = event.key === "ArrowDown" ? 1 : -1;
            // 자동 하이라이트(activeIndex)에서 이어서 이동
            setHighlight((activeIndex + delta + hits.length) % hits.length);
          } else if (event.key === "Enter") {
            event.preventDefault();
            event.stopPropagation(); // 팝오버 전역 Enter 확정·모달 submit과 분리
            settle(true);
          } else if (event.key === "Escape") {
            event.stopPropagation(); // 모달/인스펙터 Esc 닫힘으로 번지지 않게
            setDraft(value);
            closeMenu();
          } else if (event.key === "Tab") {
            // 자동 하이라이트가 있으면 Tab도 완성(자동완성 관례). 없으면 포커스 이동의 blur가 settle
            if (activeIndex >= 0 && activeIndex < hits.length) pick(hits[activeIndex].value);
            else closeMenu();
          }
        }}
      />
      {open &&
        pos !== null &&
        createPortal(
          <ul
            ref={menuRef}
            id={`${dataId}-menu`}
            data-id={`${dataId}-menu`}
            role="listbox"
            className="fixed z-[1400] max-h-56 overflow-y-auto rounded-sm border py-1 glass glass-dense"
            style={{ top: pos.top, left: pos.left, width: DROPDOWN_WIDTH }}
            onMouseLeave={() => setHighlight(-1)}
          >
            {hits.map((item, index) => {
              const aliases = item.aliases ?? [];
              return (
                <li key={item.value} role="option" aria-selected={activeIndex === index}>
                  <button
                    type="button"
                    data-id={`${dataId}-option-${index}`}
                    className={`flex w-full items-center px-2 py-1 text-left text-caption ${
                      activeIndex === index ? "bg-accent-tint text-accent" : "text-ink hover:bg-surface-alt"
                    }`}
                    // mousedown + preventDefault — 포커스가 안 움직여 blur(settle)가 안 나고, 여기서만 확정
                    onMouseDown={(event) => {
                      event.preventDefault();
                      pick(item.value);
                    }}
                    onMouseEnter={() => setHighlight(index)}
                  >
                    <span className="min-w-0 truncate">{item.value}</span>
                    {aliases.length > 0 && (
                      <span
                        className="ml-auto min-w-0 shrink truncate pl-2 text-fine text-ink-tertiary"
                        title={t("suggest.aliasesOf", { list: aliases.join(", ") })}
                      >
                        {aliases.join(", ")}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
            {hits.length === 0 && (
              <li className="px-2 py-1 text-fine text-ink-tertiary">
                {t(allowFree ? "suggest.noMatchFree" : "suggest.noMatch")}
              </li>
            )}
          </ul>,
          document.body,
        )}
    </>
  );
}
