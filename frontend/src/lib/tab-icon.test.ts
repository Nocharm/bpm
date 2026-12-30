import { readFileSync } from "node:fs";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { applyTabIcon, getIconColors } from "./tab-icon";

const ICON_SVG = readFileSync(join(process.cwd(), "src/app/icon.svg"), "utf8");

const ICON_LINK = '<link rel="icon" href="http://localhost/icon.svg" type="image/svg+xml">';

// Next.js가 링크를 둘 만드는 경우까지 — 둘이 다르면 합쳐진 값이 하나가 아니라서 실패한다
const getHref = () => {
  const hrefs = new Set(Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="icon"]'), (link) => link.href));
  return Array.from(hrefs, decodeURIComponent).join(" | ");
};

beforeEach(() => {
  document.head.innerHTML = ICON_LINK + ICON_LINK;
  vi.stubGlobal("fetch", vi.fn(async () => new Response(ICON_SVG)));
});

afterEach(() => {
  vi.unstubAllGlobals();
  document.head.innerHTML = "";
});

describe("tab icon", () => {
  it("icon.svg is drawn in the colors the default accent resolves to", () => {
    expect(ICON_SVG).toContain(getIconColors("violet").accent);
    expect(ICON_SVG).toContain(getIconColors("violet").background);
  });

  it("recolors the icon for a chosen accent and restores the file for the default", async () => {
    await applyTabIcon("ocean");
    expect(getHref()).toContain(getIconColors("ocean").accent);
    expect(getHref()).toContain(getIconColors("ocean").background);
    expect(getHref()).not.toContain(" | ");
    expect(getHref()).not.toContain(getIconColors("violet").accent);
    expect(getHref()).not.toContain(getIconColors("violet").background);

    await applyTabIcon("violet");
    expect(getHref()).toBe("http://localhost/icon.svg");
  });

  it("keeps the latest choice when an earlier one finishes loading later", async () => {
    const slow = applyTabIcon("plum");
    await applyTabIcon("violet");
    await slow;

    expect(getHref()).toBe("http://localhost/icon.svg");
  });
});
