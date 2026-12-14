// 경량 SVG 프리뷰(ScopePreview) 기하 검증 — 라이브러리 피크 미리보기를 캡처하고 화살촉 id 유일성을 확인한다.
// (임포트 리포트 미리보기 검증은 설정 화면 업로드 제거로 뺐다 — 리포트는 AI 캠페인 등록 단계에서만 열린다.) 산출물은 ../.shots/preview-geometry/ (gitignore).
// 실행(frontend/ 에서): BASE_URL=http://localhost:3054 node scripts/pw-verify-preview-geometry.mjs
// 전제: reset_db 시드 backend + frontend 기동. DB를 바꾸지 않는다.
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const OUT = "../.shots/preview-geometry";
fs.mkdirSync(OUT, { recursive: true });

const results = [];
const check = (name, ok, detail = "") => {
  results.push(ok);
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` - ${detail}` : ""}`);
};

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 2 });
await ctx.addInitScript(() => {
  window.localStorage.setItem("bpm.devUser", "admin.sys");
  window.localStorage.setItem("bpm.lang", "en");
});
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));

// 1) 라이브러리 피크 — 에디터에서 라이브러리 행 클릭
await page.goto(`${BASE}/maps/1`, { waitUntil: "networkidle" });
await page.locator('button[aria-label="Process library"]').click();
await page.waitForSelector('[data-id="process-library-panel"]');
const row = page.locator('[data-id="process-library-panel"] [data-map-id]').first();
if ((await row.count()) > 0) {
  await row.click();
  await page.waitForSelector('[data-id="library-peek"] [data-id="scope-preview-pane"]', { timeout: 10000 });
  await page.waitForTimeout(300);
  await page.locator('[data-id="library-peek"]').screenshot({ path: path.join(OUT, "library-peek.png") });
  check("library peek renders preview", true);
}

// 2) 화살촉 마커 id 유일성 — 열린 프리뷰(라이브러리 피크)의 marker id가 서로 겹치지 않는다
const markerIds = await page.locator('[data-id="scope-preview-pane"] marker').evaluateAll((els) => els.map((el) => el.id));
check("arrow marker ids are unique per instance", new Set(markerIds).size === markerIds.length && markerIds.every((id) => !id.includes(":")), markerIds.join(","));

check("no page errors", errors.length === 0, errors.join(" | ").slice(0, 300));
await browser.close();
console.log(`\n${results.filter(Boolean).length}/${results.length} passed`);
process.exit(results.every(Boolean) ? 0 : 1);
