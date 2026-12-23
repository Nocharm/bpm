// 화면 밖으로 밀어 숨기는 서랍 소스 검사 — 닫힌 서랍의 그림자가 화면 끝에 번지고 Tab이 보이지 않는 버튼으로 가던 회귀 방지.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const SRC = join(process.cwd(), "src");
const drawers = readdirSync(SRC, { recursive: true, encoding: "utf8" })
  .filter((path) => path.endsWith(".tsx"))
  .map((path) => ({ path, source: readFileSync(join(SRC, path), "utf8") }))
  .filter(({ source }) => source.includes('"translate-x-full"'));

describe("off-canvas drawers", () => {
  it("finds the drawers it is meant to guard", () => {
    expect(drawers.length).toBeGreaterThan(0);
  });

  it.each(drawers)("$path stays unreachable and casts no shadow while closed", ({ source }) => {
    expect(source, "closed drawer keeps focusable controls: add inert={!open} to the panel").toContain("inert={!open}");
    expect(source, "closed drawer leaks its shadow: move shadow-* into the open branch next to translate-x-0").toMatch(
      /"translate-x-0 shadow-\w+"/,
    );
  });
});
