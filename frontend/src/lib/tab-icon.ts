// 브라우저 탭 아이콘을 강조색 테마에 맞춘다 — 탭 아이콘은 페이지의 CSS 변수를 못 읽어서, 원본(app/icon.svg)을 받아 s의 색만 바꾼 그림을 링크에 넣는다.

import { ACCENT_THEMES, type AccentThemeId, DEFAULT_ACCENT } from "@/lib/accent-theme";

// app/icon.svg에 적힌 s의 색 — 기본 바이올렛의 밝힌 톤
export const ICON_BASE_COLOR = "#a891ff";
// globals.css --logo-icon-accent와 같은 비율(나머지는 흰색). 올리면 색이 짙어져 검은 바탕에 묻힌다
const ICON_ACCENT_RATIO = 0.581;

let originalHref: string | null = null;
let latestId: AccentThemeId = DEFAULT_ACCENT;

export function getIconColor(id: AccentThemeId): string {
  const hex = ACCENT_THEMES.find((theme) => theme.id === id)?.hex ?? ACCENT_THEMES[0].hex;
  const channels = [1, 3, 5].map((i) =>
    Math.round(parseInt(hex.slice(i, i + 2), 16) * ICON_ACCENT_RATIO + 255 * (1 - ICON_ACCENT_RATIO)),
  );
  return `#${channels.map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}

// Next.js가 같은 아이콘 링크를 둘 만들 때가 있어 전부 바꾼다 — 하나만 바꾸면 브라우저가 남은 쪽을 고를 수 있다
function setIconHref(href: string): void {
  for (const link of document.querySelectorAll<HTMLLinkElement>('link[rel="icon"]')) {
    if (link.href !== href) link.href = href;
  }
}

export async function applyTabIcon(id: AccentThemeId): Promise<void> {
  latestId = id;
  originalHref ??= document.querySelector<HTMLLinkElement>('link[rel="icon"]')?.href ?? null;
  if (originalHref === null) return;
  if (id === DEFAULT_ACCENT) {
    setIconHref(originalHref);
    return;
  }
  const res = await fetch(originalHref);
  if (!res.ok) throw new Error(`tab icon fetch failed: ${res.status} ${originalHref}`);
  const svg = await res.text();
  // 받는 사이 다른 색을 고르면 나중 선택이 이긴다
  if (latestId !== id) return;
  setIconHref(`data:image/svg+xml,${encodeURIComponent(svg.replaceAll(ICON_BASE_COLOR, getIconColor(id)))}`);
}
