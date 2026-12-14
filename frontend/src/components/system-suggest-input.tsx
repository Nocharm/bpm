"use client";

// 시스템 입력 — SuggestInput(관리 목록 자동완성) + 커밋 정규화(commitSystem): 목록 일치=정식 표기, 그 밖은 적은 그대로.
// Other를 고르면 같은 자리에 직접 입력칸이 열리고, 적은 글이 시스템 값이 된다. 적지 않고 닫으면 Other가 남는다
// (사용자 결정 2026-12-14 — 원문 메모와 교체/추가/취소 선택창 폐기).
// 인스펙터 시스템 행·노드 편집 모달·SP 지정 모달 시스템 팝오버·설정 서브프로세스 패널 시스템 타일 팝오버가 공유.

import { useState } from "react";

import { SUGGEST_FIELD_CLASS, SUGGEST_ROW_CLASS, SuggestInput } from "@/components/suggest-input";
import { commitSystem, OTHER_SYSTEM, useCatalogs } from "@/lib/catalogs";
import { useI18n } from "@/lib/i18n";

interface SystemSuggestInputProps {
  system: string;
  mode: "row" | "field";
  dataId: string;
  autoFocus?: boolean;
  onCommit: (system: string) => void;
}

export function SystemSuggestInput({ system, mode, dataId, autoFocus, onCommit }: SystemSuggestInputProps) {
  const { t } = useI18n();
  const { systems } = useCatalogs();
  // Other 직접 입력칸 — 값이 Other일 때만 그린다(다른 노드로 바뀌면 저절로 닫힘)
  const [specifying, setSpecifying] = useState(false);
  const [draft, setDraft] = useState("");

  const openSpecify = () => {
    setDraft("");
    setSpecifying(true);
  };
  // Other는 먼저 저장해 둔다 — 입력칸을 적지 않고 닫거나 팝오버째 닫혀도 Other가 남는다
  const handleCommit = (raw: string) => {
    const next = commitSystem(raw, systems);
    onCommit(next);
    if (next === OTHER_SYSTEM) openSpecify();
  };
  const finishSpecify = () => {
    setSpecifying(false);
    const typed = draft.trim();
    if (typed !== "") onCommit(commitSystem(typed, systems));
  };

  if (specifying && system === OTHER_SYSTEM) {
    return (
      <input
        data-id={`${dataId}-other`}
        aria-label={t("field.system")}
        autoFocus
        autoComplete="off"
        className={mode === "row" ? SUGGEST_ROW_CLASS : SUGGEST_FIELD_CLASS}
        value={draft}
        placeholder={t("catalog.systemOtherPlaceholder")}
        maxLength={100}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={finishSpecify}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            event.stopPropagation(); // 팝오버 전역 Enter 확정·모달 submit과 분리(SuggestInput과 같다)
            finishSpecify();
          } else if (event.key === "Escape") {
            event.stopPropagation(); // 모달/인스펙터 Esc 닫힘으로 번지지 않게 — 입력칸만 닫고 Other를 남긴다
            setSpecifying(false);
          }
        }}
      />
    );
  }

  return (
    <SuggestInput
      mode={mode}
      dataId={dataId}
      value={system}
      options={systems}
      maxLength={100}
      autoFocus={autoFocus}
      placeholder={t("catalog.systemPlaceholder")}
      ariaLabel={t("field.system")}
      onCommit={handleCommit}
      onPick={(value) => {
        if (value === OTHER_SYSTEM) openSpecify();
      }}
    />
  );
}
