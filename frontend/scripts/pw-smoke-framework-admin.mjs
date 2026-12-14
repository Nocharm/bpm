// 설정 Framework 탭 스모크 — 인터뷰 임포트(API)로 시드 후 카테고리 CRUD(추가/개명/삭제·삭제 거부).
// 실행(frontend/ 에서): BASE_URL=http://localhost:3000 node scripts/pw-smoke-framework-admin.mjs
// 전제: backend(8000)+frontend(3000) 네이티브 기동, reset_db 시드만(임포트는 이 스크립트가 API로 수행).
// docs/lessons/browser-verification.md 준수(시스템 Chrome·playwright-core, node는 frontend/ cwd).
import { chromium } from "playwright-core";
import path from "node:path";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const ADMIN = "admin.sys";
const SAMPLE_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../docs/samples/consultant-interview-sample",
);

const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` - ${detail}` : ""}`);
};

const adminNode = (page, name) =>
  page.locator('[data-id^="framework-admin-node-"]').filter({ hasText: name }).first();

// 행 액션은 2026-09-22 설계에서 우측 상세 패널로 옮겼다 — 행 이름을 눌러 선택한 뒤 패널 버튼을 누른다.
async function selectRow(page, catId) {
  await page.locator(`[data-id="framework-admin-pick-${catId}"]`).click();
  await page.locator(`[data-id="framework-admin-node-${catId}"][aria-current="true"]`).waitFor({ timeout: 8000 });
}
const detailAction = (page, key) => page.locator(`[data-id="framework-admin-action-${key}"]`);

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const consoleErrors = [];

try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript((user) => {
    window.localStorage.setItem("bpm.devUser", user);
    window.localStorage.setItem("bpm.lang", "en");
  }, ADMIN);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => consoleErrors.push(`pageerror: ${e.message}`));

  // ── 1) 설정 → Framework 탭 노출·진입 ───────────────────────────────────
  await page.goto(`${BASE}/settings`, { waitUntil: "networkidle" });
  const tabBtn = page.getByRole("button", { name: "Categories & import" }).first();
  const tabVisible = await tabBtn.waitFor({ state: "visible", timeout: 10000 }).then(() => true).catch(() => false);
  check("settings Framework tab visible (sysadmin)", tabVisible);
  await tabBtn.click();
  await page.waitForSelector('[data-id="framework-admin-tree"]', { timeout: 8000 });

  // ── 2) 인터뷰 임포트로 시드(멱등이라 기적재 상태여도 안전) ──
  // 설정 화면의 파일 업로드는 PwC 다이어트(2026-12-14)로 제거돼 API로 직접 적재한다(멱등).
  const seedRes = await fetch(`${BASE}/api/categories/import-interview`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Dev-User": ADMIN },
    body: JSON.stringify({
      files: ["calibration-l5.json", "utility-l5.json"].map((n) => ({
        name: n, content: JSON.parse(readFileSync(path.join(SAMPLE_DIR, n), "utf8")),
      })),
      apply: true,
    }),
  });
  check("seeded via interview import API", seedRes.ok, `status=${seedRes.status}`);
  await page.reload({ waitUntil: "networkidle" });
  await tabBtn.click();
  await page.waitForSelector('[data-id="framework-admin-tree"]', { timeout: 8000 });
  const rootAfterApply = await adminNode(page, "EPCV").waitFor({ state: "visible", timeout: 15000 })
    .then(() => true).catch(() => false);
  check("interview import populates admin category tree (EPCV visible)", rootAfterApply);

  // ── 3) 카테고리 CRUD — 추가/개명/삭제 ──────────────────────────────────
  await page.locator('[data-id="framework-admin-add-root"]').click();
  await page.locator('[data-id="prompt-dialog-input"]').fill("Smoke Cat");
  await page.locator('[data-id="prompt-dialog-confirm"]').click();
  const added = await adminNode(page, "Smoke Cat").waitFor({ state: "visible", timeout: 8000 })
    .then(() => true).catch(() => false);
  check("add top-level category", added);

  const rowId = await adminNode(page, "Smoke Cat").getAttribute("data-id");
  const catId = rowId?.replace("framework-admin-node-", "");
  await selectRow(page, catId);
  await detailAction(page, "rename").click();
  await page.locator('[data-id="prompt-dialog-input"]').fill("Smoke Cat R");
  await page.locator('[data-id="prompt-dialog-confirm"]').click();
  const renamed = await adminNode(page, "Smoke Cat R").waitFor({ state: "visible", timeout: 8000 })
    .then(() => true).catch(() => false);
  check("rename category", renamed);

  // 이름 변경 후에도 선택 id는 그대로 — 상세 패널은 childrenByParent에서 다시 찾아 갱신된다
  await selectRow(page, catId);
  await detailAction(page, "delete").click();
  await page.locator('[data-id="confirm-dialog-confirm"]').click();
  await page.waitForTimeout(800);
  const goneCount = await page.locator('[data-id^="framework-admin-node-"]').filter({ hasText: "Smoke Cat R" }).count();
  check("delete empty category", goneCount === 0, `rows=${goneCount}`);

  // ── 4) 연결 맵 있는 카테고리 삭제 거부(409 사유 표시) ───────────────────
  const rootId = (await adminNode(page, "EPCV").getAttribute("data-id"))?.replace("framework-admin-node-", "");
  await selectRow(page, rootId);
  await detailAction(page, "delete").click();
  await page.locator('[data-id="confirm-dialog-confirm"]').click();
  const refused = await page.locator('[data-id="confirm-dialog"]').getByText(/child categories|maps are linked/).first()
    .waitFor({ state: "visible", timeout: 8000 }).then(() => true).catch(() => false);
  check("delete refused for non-empty category (reason shown)", refused);
  await page.locator('[data-id="confirm-dialog-cancel"]').click();

  const errFree = consoleErrors.length === 0;
  check("no page errors", errFree, errFree ? "" : consoleErrors.join(" | "));
} finally {
  await browser.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
