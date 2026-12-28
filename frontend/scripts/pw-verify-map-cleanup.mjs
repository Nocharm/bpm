// 맵 정리 검증 — 후보 선택·유예 변경·예고 보내기, 사람당 알림 한 건과 체크박스 "계속 사용", 홈·에디터 배너, 새벽 작업 뒤 휴지통 알림.
// 실행(frontend/ 에서):
//   bash       BASE_URL=http://localhost:3047 API_URL=http://localhost:8048 node scripts/pw-verify-map-cleanup.mjs
//   PowerShell $env:BASE_URL="http://localhost:3047"; $env:API_URL="http://localhost:8048"; node scripts\pw-verify-map-cleanup.mjs
// 전제: backend는 DEV_ENFORCE_PERMISSIONS=true BPM_SYSADMINS=admin.sys, DB는 ../backend/dev.db(sqlite3 명령 필요 — 맵 시각을 과거로 돌린다).
// 새벽 작업은 PYTHON(기본 ../backend/.venv/bin/python)으로 한 번 돌린다. 만든 맵은 끝에 영구삭제한다. 산출물은 .shots/cleanup-*.png.
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";

import { chromium } from "playwright-core";

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const BASE = process.env.BASE_URL ?? "http://localhost:3047";
const API = process.env.API_URL ?? "http://localhost:8048";
const DB = process.env.DB_PATH ?? "../backend/dev.db";
const PYTHON = process.env.PYTHON ?? ".venv/bin/python";
const OUT = "../.shots";
const ADMIN = "admin.sys";
const OWNER = "yuna.jung";
const EDITOR = "woojin.choi";
const TAG = `CLN ${Date.now().toString(36)}`;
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
const sql = (query) => execFileSync("sqlite3", ["-cmd", ".timeout 5000", DB, query], { encoding: "utf8" }).trim();
const addDays = (n) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date(Date.now() + n * 86_400_000));
const id = (name) => `[data-id="${name}"]`;

const dept = (await api("GET", "/directory")).departments[0].id;
const names = ["빈 맵 하나", "신규 절차 연습", "구매 요청 테스트 아주 길게 적은 이름이라 목록에서 말줄임으로 보여야 하는 맵", "공유한 맵"];
const maps = [];
for (const name of names) {
  maps.push(await api("POST", "/maps", { name: `${TAG} ${name}`, description: "", visibility: "public", owning_department: dept }, OWNER));
}
const [empty, practice, , shared] = maps;
await api("POST", `/maps/${shared.id}/permissions`, { principal_type: "user", principal_id: EDITOR, role: "editor" }, OWNER);
const ids = maps.map((m) => m.id).join(",");
const past = `${addDays(-40)} 10:00:00.000000`;
sql(`update process_maps set created_at='${past}', updated_at='${past}' where id in (${ids});
update map_versions set created_at='${past}', updated_at='${past}', content_edited_at='${past}' where map_id in (${ids});
update version_events set created_at='${past}' where version_id in (select id from map_versions where map_id in (${ids}));`);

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
const cleanupInbox = async (user, type) => (await api("GET", "/notifications", undefined, user)).filter((n) => n.type === type && n.payload.maps.some((m) => m.name.startsWith(TAG)));

try {
  // ── 1) 관리자 화면 ──
  const plain = await openPage(OWNER, "/settings");
  await plain.locator(id("settings-tab-refs")).waitFor();
  check("tab is hidden from regular users", (await plain.locator(id("settings-tab-cleanup")).count()) === 0);

  const admin = await openPage(ADMIN, "/settings");
  await admin.locator(id("settings-tab-cleanup")).click();
  await admin.locator(id(`cleanup-row-${empty.id}`)).waitFor();
  const isPicked = (m) => admin.locator(id(`cleanup-check-${m.id}`)).isChecked();
  check("empty maps are preselected", (await Promise.all(maps.map(isPicked))).every(Boolean));
  await admin.screenshot({ path: `${OUT}/cleanup-admin.png` });

  await admin.locator(id("cleanup-filter-test_name")).click();
  const filtered = await admin.locator('[data-id^="cleanup-row-"]').allInnerTexts();
  check("reason filter narrows the list", filtered.some((x) => x.includes("연습")) && !filtered.some((x) => x.includes("빈 맵 하나")), `${filtered.length} rows`);
  await admin.locator(id("cleanup-filter-all")).click();
  await admin.locator(id("cleanup-sort-name")).click();
  const sorted = (await admin.locator('[data-id^="cleanup-map-"]').allInnerTexts()).filter((x) => x.startsWith(TAG));
  check("name sort orders rows", JSON.stringify(sorted) === JSON.stringify([...sorted].sort((a, b) => a.localeCompare(b, "ko"))));

  // 내가 만든 네 개만 고른다 — 데모 데이터의 다른 후보는 건드리지 않는다
  const all = admin.locator(id("cleanup-check-all"));
  if (!(await all.isChecked())) await all.click();
  await all.click();
  for (const m of maps) await admin.locator(id(`cleanup-check-${m.id}`)).click();
  check("selection count", (await admin.locator(id("cleanup-selected")).innerText()) === "4개 선택");
  check("grace defaults to 14 days", (await admin.locator(id("cleanup-grace-days")).inputValue()) === "14" && (await admin.locator(id("cleanup-due-hint")).innerText()).includes(addDays(15)));
  await admin.locator(id("cleanup-grace-days")).fill("0");
  check("invalid grace blocks sending", await admin.locator(id("cleanup-send")).isDisabled());
  await admin.locator(id("cleanup-grace-days")).fill("21");
  check("grace change moves the date", (await admin.locator(id("cleanup-due-hint")).innerText()).includes(addDays(22)));
  await admin.locator(id("cleanup-send")).click();
  await admin.getByText("맵 4개에 정리 예고를 보낼까요?").waitFor();
  await admin.waitForTimeout(400);
  await admin.screenshot({ path: `${OUT}/cleanup-confirm.png` });
  await admin.getByRole("button", { name: "정리 예고 보내기" }).last().click();
  await admin.locator(id(`cleanup-scheduled-${empty.id}`)).waitFor();
  check("sent maps leave candidates", (await admin.locator(id(`cleanup-row-${empty.id}`)).count()) === 0);
  await admin.locator(id(`cleanup-scheduled-${empty.id}`)).scrollIntoViewIfNeeded();
  await admin.screenshot({ path: `${OUT}/cleanup-scheduled.png` });

  // ── 2) 받은 사람의 알림 ──
  const ownerRows = await cleanupInbox(OWNER, "map_cleanup_scheduled");
  const editorRows = await cleanupInbox(EDITOR, "map_cleanup_scheduled");
  check("owner gets one notification for four maps", ownerRows.length === 1 && ownerRows[0].payload.maps.length === 4);
  check("editor gets one notification for the shared map", editorRows.length === 1 && editorRows[0].payload.maps.length === 1);
  const inbox = await openPage(OWNER, `/inbox?notification=${ownerRows[0].id}`);
  const seen = (name) => inbox.locator(`${id(name)}:visible`);
  await seen(`cleanup-notice-row-${empty.id}`).waitFor();
  check("nothing is picked at first", await seen("cleanup-notice-keep").isDisabled());
  await seen(`cleanup-notice-check-${practice.id}`).click();
  await seen(`cleanup-notice-check-${shared.id}`).click();
  await inbox.waitForTimeout(500);
  await inbox.screenshot({ path: `${OUT}/cleanup-inbox.png` });
  await seen("cleanup-notice-keep").click();
  await seen(`cleanup-notice-row-${practice.id}`).getByText("계속 사용").waitFor();
  check("unpicked maps stay scheduled", (await seen(`cleanup-notice-row-${empty.id}`).innerText()).includes(addDays(22)));
  check("kept maps can no longer be picked", await seen(`cleanup-notice-check-${practice.id}`).isDisabled());
  await inbox.waitForTimeout(500);
  await inbox.screenshot({ path: `${OUT}/cleanup-inbox-kept.png` });

  // ── 3) 홈 카드·상세, 에디터 배너 ──
  const home = await openPage(OWNER, "/");
  await home.locator('input[type="text"], input[type="search"]').first().fill(TAG);
  const card = home.locator(id("map-card")).filter({ hasText: "아주 길게" });
  check("card warns about the schedule", ((await card.locator(id("map-card-warnings")).getAttribute("data-kinds")) ?? "").includes("cleanup"));
  await card.click();
  const banner = home.locator(`${id("map-cleanup-banner")}:visible`);
  await banner.waitFor();
  await home.screenshot({ path: `${OUT}/cleanup-home.png` });
  await banner.locator(id("map-cleanup-keep")).click();
  await banner.waitFor({ state: "detached" });
  await card.locator(id("map-card-warnings")).waitFor({ state: "detached" });
  check("keep in home clears banner and card warning", true);

  const editor = await openPage(OWNER, `/maps/${empty.id}`);
  await editor.locator(id("map-cleanup-banner")).waitFor();
  await editor.waitForTimeout(12_000); // 체크아웃 폴링(10초)이 한 번 더 돈 뒤에도 예고가 남아야 한다
  check("opening the editor does not cancel the notice", (await api("GET", `/maps/${empty.id}`, undefined, OWNER)).cleanup_due_at !== null);
  await editor.screenshot({ path: `${OUT}/cleanup-editor.png` });

  // ── 4) 새벽 작업 ──
  sql(`update map_cleanup_notices set due_at='${addDays(-1)} 00:00:00.000000' where status='open' and map_id in (${ids})`);
  const job = execFileSync(PYTHON, ["-c", "import asyncio\nfrom app.clock import now\nfrom app.db import SessionLocal\nfrom app.map_cleanup import run_map_cleanup\nasync def main():\n    async with SessionLocal() as s:\n        print((await run_map_cleanup(s, now())).format_detail())\nasyncio.run(main())"], { cwd: "../backend", encoding: "utf8" }).trim();
  check("job moves only the unanswered map", job.startsWith("trashed 1"), job);
  const [trashed] = await cleanupInbox(OWNER, "map_cleanup_trashed");
  await inbox.goto(`${BASE}/inbox?notification=${trashed.id}`);
  await seen("cleanup-notice-trash").waitFor();
  await seen(`cleanup-notice-row-${empty.id}`).getByText("휴지통", { exact: true }).waitFor();
  await inbox.waitForTimeout(700);
  await inbox.screenshot({ path: `${OUT}/cleanup-inbox-trashed.png` });
  await seen("cleanup-notice-trash").click();
  await inbox.waitForURL("**/settings?tab=trash");
  await inbox.locator("main").getByText(`${TAG} 빈 맵 하나`).first().waitFor();
  check("trash link opens the trash tab with the map", true);
} finally {
  await browser.close();
  for (const m of maps) {
    await api("DELETE", `/maps/${m.id}`).catch(() => undefined); // 이미 휴지통이면 404
    await api("DELETE", `/maps/${m.id}/permanent`);
  }
  for (const user of [OWNER, EDITOR]) {
    for (const type of ["map_cleanup_scheduled", "map_cleanup_trashed"]) {
      for (const n of await cleanupInbox(user, type)) await api("DELETE", `/notifications/${n.id}`, undefined, user);
    }
  }
}
console.log(failures === 0 ? "ALL PASS" : `${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);
