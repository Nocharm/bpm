// 브라우저 탭 아이콘을 강조색 테마에 맞춘다 — 탭 아이콘은 페이지의 CSS 변수를 못 읽어서, 원본(app/icon.svg)을 받아 색만 바꾼 그림을 링크에 넣는다.

import { ACCENT_THEMES, type AccentThemeId, DEFAULT_ACCENT } from "@/lib/accent-theme";

// globals.css --logo-icon-bg와 같은 비율(나머지는 흰색). 내리면 밝은 탭에서 바탕이 안 보인다
const ICON_BG_RATIO = 0.2;

let originalHref: string | null = null;
let latestId: AccentThemeId = DEFAULT_ACCENT;

export interface IconColors {
  accent: string;
  background: string;
}

export function getIconColors(id: AccentThemeId): IconColors {
  const accent = ACCENT_THEMES.find((theme) => theme.id === id)?.hex ?? ACCENT_THEMES[0].hex;
  const channels = [1, 3, 5].map((i) =>
    Math.round(parseInt(accent.slice(i, i + 2), 16) * ICON_BG_RATIO + 255 * (1 - ICON_BG_RATIO)),
  );
  return { accent, background: `#${channels.map((c) => c.toString(16).padStart(2, "0")).join("")}` };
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
  // icon.svg에는 기본 바이올렛의 두 색이 적혀 있다
  const base = getIconColors(DEFAULT_ACCENT);
  const next = getIconColors(id);
  const recolored = svg.replaceAll(base.accent, next.accent).replaceAll(base.background, next.background);
  setIconHref(`data:image/svg+xml,${encodeURIComponent(recolored)}`);
}
