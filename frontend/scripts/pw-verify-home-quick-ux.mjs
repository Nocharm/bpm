// 홈 카드 우클릭 메뉴(설정·삭제, 삭제는 오너만) · 새 맵 필수 표시(필수 필 → 체크, 남은 항목) · 공지 게시기간 확인 창(시작일 빈 채 게시 → 오늘 제안·수정 후 게시, 무제한에서도 시작일 선택) 검증.
// 실행(frontend/ 에서):
//   bash       BASE_URL=http://localhost:3047 API_URL=http://localhost:8048 node scripts/pw-verify-home-quick-ux.mjs
//   PowerShell $env:BASE_URL="http://localhost:3047"; $env:API_URL="http://localhost:8048"; node scripts\pw-verify-home-quick-ux.mjs
// 전제: backend는 DEV_ENFORCE_PERMISSIONS=true BPM_SYSADMINS=admin.sys. 맵 하나와 공지 둘을 만들고 끝에 지운다. 산출물은 .shots/quick-ux-*.png.
import { mkdirSync } from "node:fs";

import { chromium } from "playwright-core";

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const BASE = process.env.BASE_URL ?? "http://localhost:3047";
const API = process.env.API_URL ?? "http://localhost:8048";
const OUT = "../.shots";
const ADMIN = "admin.sys";
const TAG = `QUX ${Date.now().toString(36)}`;
mkdirSync(OUT, { recursive: true });
let failures = 0;
const check = (name, ok, detail = "") => {
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` - ${detail}` : ""}`);
};
async function api(method, path, body, user = ADMIN) {
  const res = await fetch(`${API}/api${path}`, {
    method,
    headers: { "Content-Type": "application/json", "X-Dev-User": user },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${await res.text()}`);
  return res.status === 204 ? null : res.json();
}
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
const addDays = (n) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date(Date.now() + n * 86_400_000));

const dept = (await api("GET", "/directory")).departments[0].id;
const map = await api("POST", "/maps", { name: `${TAG} map`, description: "", visibility: "public", owning_department: dept });
const viewer = (await api("GET", "/directory")).users.find((u) => u.id !== ADMIN && !(u.org_path ?? "").startsWith(dept)).id;

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
async function openPage(user, path) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.addInitScript((u) => {
    localStorage.setItem("bpm.devUser", u);
    localStorage.setItem("bpm.lang", "ko");
  }, user);
  const page = await context.newPage();
  page.on("pageerror", (error) => check("page error", false, error.message));
  await page.goto(`${BASE}${path}`);
  return page;
}
const id = (name) => `[data-id="${name}"]`;

try {
  // ── 1) 카드 우클릭 메뉴 ──
  const home = await openPage(ADMIN, "/");
  await home.locator('input[type="text"], input[type="search"]').first().fill(TAG);
  const card = home.locator(id("map-card")).filter({ hasText: TAG });
  await card.click({ button: "right" });
  const menu = home.locator(id("context-menu"));
  check("owner menu shows settings and delete", (await menu.innerText()).includes("맵 설정") && (await menu.innerText()).includes("삭제"));
  await home.screenshot({ path: `${OUT}/quick-ux-menu.png` });
  await menu.getByText("맵 설정").click();
  await home.waitForURL(`**/maps/${map.id}/settings`);
  check("settings item opens map settings", true);

  const other = await openPage(viewer, "/");
  await other.locator('input[type="text"], input[type="search"]').first().fill(TAG);
  await other.locator(id("map-card")).filter({ hasText: TAG }).click({ button: "right" });
  const otherText = await other.locator(id("context-menu")).innerText();
  check("viewer menu has no delete", otherText.includes("맵 설정") && !otherText.includes("삭제"), viewer);

  // ── 2) 새 맵 필수 표시 ──
  await home.goto(`${BASE}/`);
  await home.locator(id("map-card")).first().waitFor();
  await home.getByRole("button", { name: "새 맵" }).first().click();
  if (!(await home.locator(id("create-map-name")).isVisible().catch(() => false))) {
    await home.getByRole("menuitem").or(home.locator('[data-id*="create"]')).first().click();
  }
  await home.locator(id("create-map-name")).waitFor();
  check("three required badges are unfilled", (await home.locator('[data-id^="create-map-required-"][data-filled="false"]').count()) === 3);
  await home.screenshot({ path: `${OUT}/quick-ux-required.png` });
  await home.locator(id("create-map-name")).fill("x");
  check("name badge turns into a check", (await home.locator(id("create-map-required-name")).getAttribute("data-filled")) === "true");
  const missing = await home.locator(id("create-map-missing")).innerText();
  check("footer lists only what is left", missing.includes("주관 부서") && missing.includes("승인자") && !missing.includes("이름"), missing);
  await home.screenshot({ path: `${OUT}/quick-ux-required-partial.png` });

  // ── 3) 공지 게시기간 ──
  const settings = await openPage(ADMIN, "/settings");
  await settings.locator(id("settings-tab-notices")).click();
  const openNew = async (title) => {
    await settings.getByRole("button", { name: "새 공지" }).click();
    await settings.getByRole("dialog").locator("input").first().fill(title);
  };
  await openNew(`${TAG} notice A`);
  await settings.getByRole("dialog").getByText("무제한 게시").first().click();
  check("calendar stays in no-end-date mode", await settings.getByText("종료일 없이 게시해요").isVisible());
  await settings.screenshot({ path: `${OUT}/quick-ux-notice-unlimited.png` });
  await settings.locator(id("notice-publish")).click();
  const confirm = settings.locator(id("notice-period-confirm"));
  await confirm.waitFor();
  check("confirm suggests today", (await confirm.locator(id("notice-confirm-start")).inputValue()) === today);
  await settings.screenshot({ path: `${OUT}/quick-ux-notice-confirm.png` });
  await settings.keyboard.press("Escape");
  check("Esc closes only the confirm", !(await confirm.isVisible()) && (await settings.locator(id("notice-publish")).isVisible()));
  await settings.locator(id("notice-publish")).click();
  await confirm.locator(id("notice-confirm-start")).fill(addDays(3));
  await confirm.getByRole("button", { name: "게시", exact: true }).click();
  await confirm.waitFor({ state: "detached" });
  await settings.locator(id("notice-publish")).waitFor({ state: "detached" });
  const savedA = (await api("GET", "/notices/manage")).find((n) => n.title === `${TAG} notice A`);
  check("edited start date is published", savedA?.starts_at.startsWith(addDays(3)) && savedA.ends_at === null, savedA?.starts_at);

  await openNew(`${TAG} notice B`);
  await settings.locator(id("notice-publish")).click();
  const publishInConfirm = confirm.getByRole("button", { name: "게시", exact: true });
  check("an end date is still needed without no-end-date", await publishInConfirm.isDisabled());
  await confirm.locator(id("notice-confirm-end")).fill(addDays(5));
  await publishInConfirm.click();
  await settings.locator(id("notice-publish")).waitFor({ state: "detached" });
  const savedB = (await api("GET", "/notices/manage")).find((n) => n.title === `${TAG} notice B`);
  check("today to picked end is published", savedB?.starts_at.startsWith(today) && savedB.ends_at?.startsWith(addDays(5)), `${savedB?.starts_at} ~ ${savedB?.ends_at}`);

  // ── 4) 메뉴에서 삭제 ──
  await home.goto(`${BASE}/`);
  await home.locator('input[type="text"], input[type="search"]').first().fill(TAG);
  await card.click({ button: "right" });
  await menu.getByText("삭제").click();
  await home.locator(id("delete-map-confirm")).click();
  await card.waitFor({ state: "detached" });
  check("delete moves the map to trash", (await api("GET", "/maps/deleted/list")).some((m) => m.id === map.id));
} finally {
  await browser.close();
  for (const notice of (await api("GET", "/notices/manage")).filter((n) => n.title.startsWith(TAG))) await api("DELETE", `/notices/${notice.id}`);
  if (!(await api("GET", "/maps/deleted/list")).some((m) => m.id === map.id)) await api("DELETE", `/maps/${map.id}`);
  await api("DELETE", `/maps/${map.id}/permanent`);
}
console.log(failures === 0 ? "ALL PASS" : `${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);
