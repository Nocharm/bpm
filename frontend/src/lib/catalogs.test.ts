// 카탈로그 순수 함수 — 시스템 정규화·별칭 매칭·커밋 규칙 (design 2026-09-11 §4.2, 2026-09-12 §1, 2026-12-14)
import { describe, expect, it } from "vitest";

import { commitRole, commitSystem, formatSystem, listReplaceTargets, normalizeToCatalog, OTHER_SYSTEM } from "./catalogs";

const SYSTEMS = [
  { value: OTHER_SYSTEM, aliases: ["기타"] },
  { value: "LIMS", aliases: ["랩정보", "lab info"] },
  { value: "SAP", aliases: [] },
];

// BE app_settings.commit_role과 동치 (design 2026-09-12)
describe("commitRole", () => {
  const ROLES = [{ value: "Buyer", aliases: ["구매 담당자"] }];
  it("maps an alias or case-variant to the canonical role", () => {
    expect(commitRole(" 구매 담당자 ", ROLES)).toBe("Buyer");
    expect(commitRole("buyer", ROLES)).toBe("Buyer");
  });
  it("keeps a trimmed free-text role when nothing matches (no Other fallback for roles)", () => {
    expect(commitRole("  QA reviewer ", ROLES)).toBe("QA reviewer");
    expect(commitRole("", ROLES)).toBe("");
  });
});

describe("normalizeToCatalog", () => {
  it("matches case-insensitively and returns the catalog spelling", () => {
    expect(normalizeToCatalog(" lims ", SYSTEMS)).toBe("LIMS");
    expect(normalizeToCatalog("other", SYSTEMS)).toBe("Other");
  });
  it("returns null for empty or unknown values", () => {
    expect(normalizeToCatalog("", SYSTEMS)).toBeNull();
    expect(normalizeToCatalog("Excel", SYSTEMS)).toBeNull();
  });
  it("matches an alias and returns the canonical value", () => {
    expect(normalizeToCatalog("랩정보", SYSTEMS)).toBe("LIMS");
    expect(normalizeToCatalog(" LAB INFO ", SYSTEMS)).toBe("LIMS");
    expect(normalizeToCatalog("기타", SYSTEMS)).toBe("Other");
  });
});

// BE app_settings.commit_system과 동치 (사용자 결정 2026-12-14)
describe("commitSystem", () => {
  it("empty input clears the system", () => {
    expect(commitSystem("  ", SYSTEMS)).toBe("");
  });
  it("catalog match stores the catalog spelling", () => {
    expect(commitSystem("sap", SYSTEMS)).toBe("SAP");
  });
  it("alias input stores the canonical system", () => {
    expect(commitSystem("랩정보", SYSTEMS)).toBe("LIMS");
    expect(commitSystem("기타", SYSTEMS)).toBe(OTHER_SYSTEM);
  });
  it("unknown value is stored as the trimmed input, not folded into Other", () => {
    expect(commitSystem(" Excel macro ", SYSTEMS)).toBe("Excel macro");
  });
});

describe("formatSystem", () => {
  it("renders Other through the label and passes other values through", () => {
    expect(formatSystem("Other", "기타")).toBe("기타");
    expect(formatSystem("SAP", "기타")).toBe("SAP");
    expect(formatSystem(null, "기타")).toBe("");
  });
});

describe("listReplaceTargets", () => {
  it("drops the reserved Other entry for systems only", () => {
    expect(listReplaceTargets(SYSTEMS, "systems")).toEqual(["LIMS", "SAP"]);
    expect(listReplaceTargets([{ value: OTHER_SYSTEM, aliases: [] }, { value: "검토자", aliases: [] }], "roles")).toEqual([
      OTHER_SYSTEM,
      "검토자",
    ]);
  });
});
