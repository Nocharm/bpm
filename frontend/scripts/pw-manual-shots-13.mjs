// 매뉴얼 13차 캡처(2026-12-25, v1.12.2) — 사용자·관리자 덱의 앱 화면 전체를 한 번에 다시 찍는다(용어 통일·새 글꼴·닫힌 서랍 그림자 제거 반영).
// 데모 맵·알림·공지·피드백을 언어별로 API에 시드하므로 덱마다 같은 이야기(구매 요청 처리)가 이어진다.
// 병렬 출구·끝별 출구는 pw-manual-shots-8, 이탈 확인·HR 카드는 -10, Run·Run 설정·매뉴얼·공지 창은 -11, 내보내기 창은
// pw-png-export-word·pw-compare-png-export·pw-excel-export-print·pw-smoke-csv-export-dialog, AI 캠페인은 pw-fw-consult(-external/-ux)가 찍는다.
// 실행(frontend/ 에서): PW_LANG=ko|en BASE_URL=http://localhost:3047 BACKEND_URL=http://localhost:8048 node scripts/pw-manual-shots-13.mjs
//   ONLY=home,compare 이면 그 단계만 다시 찍는다(시드는 <OUT>/seed-<lang>.json을 이어 쓴다). CLEAN=1 이면 그 언어의 시드 맵을 지우고 끝낸다.
//   산출물은 저장소 루트 .shots/manual13/<lang>-*.jpg (gitignore).
// 전제: 캡처 전용 DB(reset_db + seed_compare_demo + seed_ref_audit_demo), 가짜 AI, 백엔드 DEV_ENFORCE_PERMISSIONS=true·BPM_SYSADMINS=admin.sys(꺼 두면 전원이 시스템 관리자로 보인다),
//   프런트는 `next build` 산출물(개발 서버는 왼쪽 아래 배지가 찍힌다).
import fs from "node:fs";
import path from "node:path";

import { chromium } from "playwright-core";

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const BASE = process.env.BASE_URL ?? "http://localhost:3047";
const BACKEND = process.env.BACKEND_URL ?? "http://localhost:8048";
const LANG = process.env.PW_LANG ?? "ko";
const ONLY = (process.env.ONLY ?? "").split(",").filter(Boolean);
const OUT = "../.shots/manual13";
const SEED_FILE = `${OUT}/seed-${LANG}.json`;
const ADMIN = "admin.sys";
const APPROVER = "bora.hong";
const REQUESTER = "hana.lee";
const ko = LANG === "ko";
const L = (k, e) => (ko ? k : e);
fs.mkdirSync(OUT, { recursive: true });

const failures = [];
async function api(method, p, body, user = ADMIN) {
  const r = await fetch(`${BACKEND}/api${p}`, {
    method,
    headers: { "X-Dev-User": user, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`${method} ${p} ${r.status} ${(await r.text()).slice(0, 300)}`);
  return r.status === 204 ? null : r.json();
}

// ── 시드 ──
const tag = Date.now().toString(36);
const nid = (key) => `m13-${LANG}-${tag}-${key}`;
const node = (key, title, x, y, extra = {}) => ({ id: nid(key), title, node_type: "process", pos_x: x, pos_y: y, ...extra });
const edge = (key, source, target, extra = {}) => ({ id: nid(`e-${key}`), source_node_id: nid(source), target_node_id: nid(target), label: "", ...extra });

async function createMap(name, owning, { user = ADMIN, visibility = "public", description = "" } = {}) {
  const map = await api("POST", "/maps", { name, owning_department: owning, visibility, description }, user);
  const draft = (await api("GET", `/maps/${map.id}`, undefined, user)).versions.find((v) => v.status === "draft");
  return { mapId: map.id, versionId: draft.id };
}
async function putGraph(versionId, nodes, edges, groups = [], user = ADMIN) {
  await api("POST", `/versions/${versionId}/checkout`, { force: true }, user);
  await api("PUT", `/versions/${versionId}/graph`, { nodes, edges, groups }, user);
}
async function publish({ mapId, versionId }, user = ADMIN) {
  await api("PUT", `/maps/${mapId}/approvers`, { user_ids: [ADMIN] }, user);
  await api("POST", `/versions/${versionId}/submit`, {}, user);
  await api("POST", `/versions/${versionId}/approve`, {});
  await api("POST", `/versions/${versionId}/publish`, {}, user);
}

function buildVendorGraph() {
  return [
    [
      node("v-s", "Start", 0, 100, { node_type: "start" }),
      node("v-a", L("등록 서류 접수", "Receive documents"), 220, 100, { assignee_role: L("구매 담당", "Buyer") }),
      node("v-b", L("신용·품질 평가", "Credit and quality check"), 480, 100, { assignee_role: L("품질 담당", "Quality reviewer"), system: "SAP ERP" }),
      node("v-e", "End", 740, 100, { node_type: "end", is_primary_end: true }),
    ],
    [edge("v1", "v-s", "v-a"), edge("v2", "v-a", "v-b"), edge("v3", "v-b", "v-e")],
  ];
}

function buildPurchaseGraph(vendorMapId, dept) {
  const group = { id: nid("g"), label: L("요청 부서", "Requesting team"), color: "#5f7fa8" };
  const nodes = [
    node("s", "Start", 0, 160, { node_type: "start" }),
    node("a", L("구매 요청 작성", "Write purchase request"), 210, 160, {
      assignee_role: L("요청자", "Requester"), department: dept, duration: "0.30", group_ids: [group.id],
      input: L("견적서", "Quotation"), output: L("구매 요청서", "Purchase request form"),
    }),
    node("b", L("예산 검토", "Review budget"), 470, 160, {
      description: L("요청 금액이 부서 예산 안에 있는지 확인하고 예산 코드를 지정합니다.", "Check that the amount fits the team budget and assign the budget code."),
      assignee_role: L("예산 담당", "Budget owner"), department: dept, system: "SAP ERP", duration: "2", touch_time: "1.30",
      cost_krw: "50000", headcount: "2", annual_count: "240", fte: "0.4", group_ids: [group.id], gmp: "non_gmp",
      url: "https://wiki.example.com/budget-check", url_label: L("예산 검토 기준", "Budget checklist"),
      input: L("구매 요청서\n예산 현황", "Purchase request form\nBudget status"), output: L("검토 의견\n예산 코드", "Review notes\nBudget code"),
      start_condition: L("구매 요청서가 접수됨", "Purchase request received"), end_condition: L("예산 코드가 지정됨", "Budget code assigned"),
    }),
    node("d", L("1억 원 초과?", "Over the limit?"), 750, 150, { node_type: "decision" }),
    node("x", L("임원 승인", "Executive approval"), 990, 30, { assignee_role: L("담당 임원", "Executive"), duration: "4" }),
    node("sp", L("공급업체 등록", "Vendor registration"), 990, 220, { node_type: "subprocess", linked_map_id: vendorMapId, follow_latest: true }),
    node("o", L("발주서 발송", "Send purchase order"), 1260, 160, { assignee_role: L("구매 담당", "Buyer"), system: "SAP ERP", duration: "1" }),
    node("e", "End", 1520, 160, { node_type: "end", is_primary_end: true }),
  ];
  const edges = [
    edge("1", "s", "a"), edge("2", "a", "b"), edge("3", "b", "d"),
    edge("4", "d", "x", { label: L("예", "Yes") }), edge("5", "d", "sp", { label: L("아니오", "No") }),
    edge("6", "x", "o"), edge("7", "sp", "o", { source_handle: "__primary__" }), edge("8", "o", "e"),
  ];
  return [nodes, edges, [group]];
}

async function purgeMaps(names) {
  const wanted = new Set(names);
  for (const m of (await api("GET", "/maps")).filter((x) => wanted.has(x.name))) await api("DELETE", `/maps/${m.id}`).catch(() => undefined);
  for (const m of (await api("GET", "/maps/deleted/list")).filter((x) => wanted.has(x.name))) await api("DELETE", `/maps/${m.id}/permanent`).catch(() => undefined);
}
const SEED_NAMES = [
  "구매 요청 처리", "공급업체 등록", "교정 준비", "문서 개정 요청", "출장비 정산", "비품 신청", "자재 입고 확인",
  "Purchase request", "Vendor registration", "Calibration prep", "Document change request", "Travel expense claim", "Office supply request", "Material receipt check",
];

async function seed() {
  await purgeMaps([...SEED_NAMES, ...["승인 데모 - 권한·가시성", "승인 데모 - 점유권 이전", "승인 데모 - 버전 승인 A", "승인 데모 - 버전 승인 B"]]);
  const dir = await api("GET", "/directory");
  const orgPath = (id) => dir.users.find((u) => u.id === id).org_path;
  const deptName = (id) => dir.users.find((u) => u.id === id).department;
  const owning = orgPath(ADMIN);
  const dept = deptName(ADMIN);
  const state = {};
  state.vendor = await createMap(L("공급업체 등록", "Vendor registration"), orgPath(APPROVER), { description: L("새 공급업체를 평가하고 시스템에 등록합니다.", "Assess a new vendor and register it in the system.") });
  await putGraph(state.vendor.versionId, ...buildVendorGraph());
  await publish(state.vendor);
  await api("PUT", `/maps/${state.vendor.mapId}/subprocess-designation`, {
    department: deptName(APPROVER), assignee_role: L("구매 담당", "Buyer"), system: "SAP ERP", duration: "24", touch_time: "3", cost_krw: "120000", headcount: "2",
    start_condition: L("등록 서류가 접수됨", "Documents received"), end_condition: L("공급업체 코드가 발급됨", "Vendor code issued"),
    input: L("사업자 등록증\n품질 인증서", "Business license\nQuality certificate"), output: L("공급업체 코드", "Vendor code"),
  });
  state.main = await createMap(L("구매 요청 처리", "Purchase request"), owning, { description: L("구매 요청부터 발주까지의 표준 절차입니다.", "Standard flow from purchase request to order.") });
  const [nodes, edges, groups] = buildPurchaseGraph(state.vendor.mapId, dept);
  await putGraph(state.main.versionId, nodes, edges, groups);
  for (const [id, role] of [[APPROVER, "editor"], [REQUESTER, "viewer"], ["jia.seo", "viewer"]]) {
    await api("POST", `/maps/${state.main.mapId}/permissions`, { principal_type: "user", principal_id: id, role }).catch((e) => console.log("skip permission", String(e).slice(0, 120)));
  }
  await publish(state.main);
  const v2 = await api("POST", `/maps/${state.main.mapId}/versions`, { label: "To-Be", source_version_id: state.main.versionId });
  state.main.draftId = v2.id;
  await api("POST", `/versions/${v2.id}/checkout`, { force: true });
  const g2 = await api("GET", `/versions/${v2.id}/graph`);
  state.nodes = Object.fromEntries(nodes.map((n) => [n.id.split("-").pop(), g2.nodes.find((x) => x.title === n.title && x.node_type === n.node_type)?.id]));

  // 결재 대기: 게시본이 있는 맵의 새 버전 → 승인자 bora.hong
  state.landing = await createMap(L("교정 준비", "Calibration prep"), owning);
  const prep = (p, extra = []) => [
    [node(`${p}s`, "Start", 0, 100, { node_type: "start" }), node(`${p}a`, L("작업지시 확인", "Check work order"), 220, 100), node(`${p}b`, L("표준기 선정", "Select standard"), 480, 100),
      ...extra.map((t, i) => node(`${p}x${i}`, t, 740 + i * 260, 100)), node(`${p}e`, "End", 740 + extra.length * 260, 100, { node_type: "end", is_primary_end: true })],
    [edge(`${p}1`, `${p}s`, `${p}a`), edge(`${p}2`, `${p}a`, `${p}b`), ...(extra.length ? [edge(`${p}3`, `${p}b`, `${p}x0`), edge(`${p}4`, `${p}x0`, `${p}e`)] : [edge(`${p}3`, `${p}b`, `${p}e`)])],
  ];
  await putGraph(state.landing.versionId, ...prep("k"));
  await publish(state.landing);
  const pend = await api("POST", `/maps/${state.landing.mapId}/versions`, { label: "To-Be", source_version_id: state.landing.versionId });
  await putGraph(pend.id, ...prep("q", [L("유효기간 점검", "Check validity date")]));
  await api("PUT", `/maps/${state.landing.mapId}/approvers`, { user_ids: [APPROVER] });
  await api("POST", `/versions/${pend.id}/submit`, { comment: L("유효기간 점검 단계를 더했습니다.", "Added the validity date check.") });
  state.landing.pendingId = pend.id;

  // 결재함·승인 큐: 다른 사람이 낸 요청(승인자 admin.sys)
  for (const [k, name, requester] of [["p1", L("문서 개정 요청", "Document change request"), REQUESTER], ["p2", L("출장비 정산", "Travel expense claim"), APPROVER]]) {
    const m = await createMap(name, orgPath(requester), { user: requester });
    await putGraph(m.versionId, ...prep(k), [], requester);
    await api("PUT", `/maps/${m.mapId}/approvers`, { user_ids: [ADMIN] }, requester);
    await api("POST", `/versions/${m.versionId}/submit`, {}, requester);
  }
  const vis = await createMap(L("비품 신청", "Office supply request"), orgPath(REQUESTER), { user: REQUESTER, visibility: "private" });
  await api("PUT", `/maps/${vis.mapId}/approvers`, { user_ids: [ADMIN] }, REQUESTER);
  await api("POST", `/maps/${vis.mapId}/visibility-request`, { to_visibility: "public" }, REQUESTER).catch((e) => console.log("skip visibility", String(e).slice(0, 160)));
  const trash = await createMap(L("자재 입고 확인", "Material receipt check"), owning);
  await api("DELETE", `/maps/${trash.mapId}`);

  // 공지·피드백은 언어마다 새로
  for (const n of await api("GET", "/notices/manage").catch(() => api("GET", "/notices"))) await api("DELETE", `/notices/${n.id}`).catch(() => undefined);
  const now = new Date(Date.now() - 3600_000).toISOString();
  await api("POST", "/notices", { title: L("정기 점검 안내: 1월 9일(토) 22:00~24:00", "Scheduled maintenance: Jan 9 (Sat) 22:00-24:00"), body_md: L("점검 시간에는 접속이 잠시 끊길 수 있습니다.", "The service may be briefly unavailable."), importance: "normal", starts_at: now, notify_all: true });
  await api("POST", "/notices", { title: L("업데이트 안내: v1.12.2", "Release notes: v1.12.2"), body_md: L("## 화면 용어를 맞췄습니다\n\n- **공개 범위**, **서브프로세스**, **업무 체계**로 통일했습니다.\n- 버전 상태는 언제나 영어로 표시합니다.\n\n> 자세한 사용법은 상단 **사용 매뉴얼**을 참고하세요.", "## Terms are now consistent\n\n- Version statuses always appear in English.\n- Deleting a map moves it to the trash for 7 days.\n\n> See the **manual** at the top for details."), importance: "important", starts_at: now, notify_all: true });
  for (const f of (await api("GET", "/feedback")).items ?? []) await api("DELETE", `/feedback/${f.id}`).catch(() => undefined);
  await api("POST", "/feedback", { kind: "suggestion", body: L("노드 검색에서 담당자 이름으로도 찾을 수 있으면 좋겠습니다.", "It would help to search nodes by assignee name."), context: { path: `/maps/${state.main.mapId}` } }, REQUESTER);
  const fb = await api("POST", "/feedback", { kind: "bug", body: L("비교 화면에서 긴 설명이 잘려 보입니다. 전체 내용을 볼 방법이 있으면 좋겠어요.", "Long descriptions look cut off on the compare screen. Is there a way to see the full text?"), context: { path: `/maps/${state.main.mapId}/compare` } }, APPROVER);
  await api("PATCH", `/feedback/${fb.id}`, { status: "in_progress", reply: L("잘린 값에 마우스를 올리면 전체 내용이 열립니다.", "Hover over the cut-off value to see the full text.") });

  // 업무 체계: 더미 인터뷰 5종(플레이스홀더 포함) + 정제수 L5
  const read = (f) => ({ name: path.basename(f), content: JSON.parse(fs.readFileSync(f, "utf-8")) });
  const dummy = "../docs/samples/framework-linkage-dummy";
  const files = [...fs.readdirSync(dummy).filter((f) => f.endsWith(".json")).map((f) => read(path.join(dummy, f))), read("../docs/samples/consultant-interview-sample/utility-l5.json"), read("../docs/samples/consultant-interview-sample/calibration-l5.json")];
  const allMaps = await api("GET", "/maps");
  if (!allMaps.some((m) => m.mode === "framework")) await api("POST", "/categories/import-interview", { files, apply: true });
  fs.writeFileSync(SEED_FILE, JSON.stringify(state, null, 1));
  return state;
}

if (process.env.CLEAN === "1") {
  await purgeMaps(SEED_NAMES);
  process.exit(0);
}
const S = ONLY.length && fs.existsSync(SEED_FILE) ? JSON.parse(fs.readFileSync(SEED_FILE, "utf-8")) : await seed();
console.log("seed ready", JSON.stringify(S).slice(0, 300));

// ── 브라우저 ──
const browser = await chromium.launch({ executablePath: CHROME, headless: true });
async function openPage(user = ADMIN, viewport = { width: 1456, height: 837 }) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1.25 });
  await ctx.addInitScript(([u, lang]) => {
    if (u) window.localStorage.setItem("bpm.devUser", u);
    window.localStorage.setItem("bpm.lang", lang);
    window.localStorage.setItem("bpm.runIntroSeen", "1");
  }, [user, LANG]);
  return ctx.newPage();
}
let page = await openPage();
const id = (v) => page.locator(`[data-id="${v}"]`);
const sleep = (ms) => page.waitForTimeout(ms);
async function shot(name, clip) {
  await sleep(500);
  await page.screenshot({ path: `${OUT}/${LANG}-${name}.jpg`, type: "jpeg", quality: 82, clip });
  console.log(`shot ${LANG}-${name}`);
}
async function step(name, fn) {
  if (ONLY.length && !ONLY.includes(name)) return;
  try {
    await fn();
  } catch (e) {
    failures.push(name);
    console.log(`FAIL ${name}: ${String(e).split("\n").slice(0, 6).join(" | ").slice(0, 600)}`);
    await page.screenshot({ path: `${OUT}/fail-${LANG}-${name}.png` }).catch(() => undefined);
  }
}
async function openEditor(mapId, versionId) {
  await page.goto(`${BASE}/maps/${mapId}${versionId ? `?version=${versionId}` : ""}`, { waitUntil: "domcontentloaded" });
  await page.locator(".react-flow__node").first().waitFor({ timeout: 30000 });
  await sleep(4500); // Run 소개 말풍선(3초)이 사라진 뒤
}
const fit = async () => {
  await page.locator('button[title^="화면 맞춤"], button[title^="Fit to view"]').first().click();
  await sleep(700);
};
const nodeEl = (nodeId) => page.locator(`.react-flow__node[data-id="${nodeId}"]`);
const readScale = () => page.evaluate(() => new DOMMatrixReadOnly(getComputedStyle(document.querySelector(".react-flow__viewport")).transform).a);
async function zoomTo(target, at) {
  await page.mouse.move(at.x, at.y);
  await page.keyboard.down("Control");
  for (let i = 0; i < 80; i++) {
    const s = await readScale();
    if (Math.abs(s - target) < 0.04) break;
    await page.mouse.wheel(0, s < target ? -12 : 12);
    await sleep(60);
  }
  await page.keyboard.up("Control");
  await sleep(400);
}
const centerOf = async (loc) => {
  const b = await loc.boundingBox();
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};
const paneCenter = () => centerOf(page.locator(".react-flow").first());
const graphCenter = () =>
  page.evaluate(() => {
    const r = [...document.querySelectorAll(".react-flow__node")].map((n) => n.getBoundingClientRect());
    return { x: (Math.min(...r.map((b) => b.left)) + Math.max(...r.map((b) => b.right))) / 2, y: (Math.min(...r.map((b) => b.top)) + Math.max(...r.map((b) => b.bottom))) / 2 };
  });
const selectNode = async (nodeId) => {
  await nodeEl(nodeId).click({ position: { x: 10, y: 10 }, force: true });
  await sleep(600);
};
const inspectorTab = (k, e) => page.locator(`button[aria-label="${L(k, e)}"]`).first();
const goHome = async () => {
  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  await id("home-filter-row").waitFor({ timeout: 20000 });
  // 이전 단계의 검색어·보기 선택이 세션에 남는다 — 늘 부서 보기·빈 검색에서 시작한다
  await page.locator('input[placeholder*="검색"], input[placeholder*="earch"]').first().fill("");
  await id("home-view-toggle").locator("button").first().click();
  await id("home-dashboard").waitFor({ timeout: 20000 });
  await sleep(1200);
};
const openCard = async (name) => {
  await page.locator('input[placeholder*="검색"], input[placeholder*="earch"]').first().fill(name);
  await sleep(700);
  await page.locator('[data-id="map-card"]', { hasText: name }).first().locator('[data-id="map-card-name"]').click();
  await id("map-detail-aside").first().waitFor({ timeout: 10000 });
  await sleep(900);
};
const MAIN = L("구매 요청 처리", "Purchase request");
const { main: M, landing: P, nodes: N, vendor: V } = S;

// ── 사용자 덱 ──
await step("login", async () => {
  const p = page;
  page = await openPage(null);
  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await id("login-card").waitFor({ timeout: 15000 });
  await shot("login");
  page = p;
});
await step("home", async () => {
  await page.goto(BASE);
  const maps = await api("GET", "/maps");
  const mine = [M.mapId, V.mapId, P.mapId, ...maps.filter((m) => m.name.includes("비교 데모")).map((m) => m.id)];
  await page.evaluate((ids) => localStorage.setItem("bpm.recentMaps", JSON.stringify(ids.map((x, i) => ({ id: x, at: Date.now() - i * 3600000 })))), mine);
  await goHome();
  await shot("home-overview");
  await id("home-filter-row-2").locator("button", { hasText: "Type" }).first().click();
  await shot("home-filters");
  await id("home-filter-row-2").locator("button", { hasText: "Type" }).first().click();
  await sleep(300);
  await id("home-recent").locator('[data-id="dashboard-map-row"]').first().hover();
  await sleep(800);
  await shot("home-dashboard");
  await page.mouse.move(2, 2);
  await openCard(MAIN);
  await shot("home-detail");
  await page.locator('[data-id="map-card-owner"]:visible').first().hover();
  await id("person-hover-card").waitFor({ timeout: 6000 });
  await shot("home-detail-person");
  await page.mouse.move(2, 2);
  await sleep(500);
  await page.locator('[data-id="map-detail-category"]:visible').first().click();
  await id("framework-assign-modal").waitFor({ timeout: 10000 });
  for (let i = 0; i < 5; i++) {
    const rows = id("framework-assign-modal").locator('button[aria-expanded="false"]');
    if (!(await rows.count())) break;
    await rows.first().click();
    await sleep(350);
  }
  await shot("home-slot-modal");
  await page.keyboard.press("Escape");
});
await step("create", async () => {
  await goHome();
  await page.getByRole("button", { name: L("새 맵 만들기", "New map") }).first().click();
  await id("create-map-name").waitFor({ timeout: 8000 });
  await id("create-map-name").fill(L("자재 구매 승인", "Material purchase approval"));
  await id("create-map-description").fill(L("자재 구매 요청을 검토하고 승인합니다.", "Review and approve material purchase requests."));
  await shot("create-map");
});
await step("copy", async () => {
  await goHome();
  await openCard(L("공급업체 등록", "Vendor registration"));
  await page.locator('[data-id="map-detail-copy"]:visible').first().click();
  await id("copy-retire-checkbox").waitFor({ timeout: 8000 });
  await id("copy-retire-checkbox").click({ force: true });
  await sleep(500);
  await shot("copy-map");
});
await step("settings", async () => {
  await page.goto(`${BASE}/maps/${M.mapId}/settings`, { waitUntil: "domcontentloaded" });
  await page.locator('[data-id^="settings-nav-"]').first().waitFor({ timeout: 15000 });
  await sleep(1500);
  console.log("settings nav", await page.locator('[data-id^="settings-nav-"]').evaluateAll((els) => els.map((e) => e.dataset.id)));
  for (const [nav, name] of [["collaborators", "settings-collab"], ["visibility", "settings-visibility"], ["versions", "settings-versions"], ["subprocess", "settings-subprocess"]]) {
    await id(`settings-nav-${nav}`).click();
    await sleep(1200);
    await shot(name);
  }
  await page.goto(`${BASE}/maps/${V.mapId}/settings`, { waitUntil: "domcontentloaded" });
  await id("settings-nav-subprocess").waitFor({ timeout: 15000 });
  await sleep(1200);
  await id("settings-nav-subprocess").click();
  await sleep(1000);
  await shot("settings-sp-designated");
});
await step("editor", async () => {
  await openEditor(M.mapId, M.draftId);
  await fit();
  await zoomTo(0.52, await graphCenter());
  await shot("editor-overview");
  await zoomTo(0.8, await centerOf(nodeEl(N.d)));
  await shot("editor-canvas");
  await fit();
  const c = await paneCenter();
  await page.mouse.click(c.x, c.y + 190, { button: "right" });
  await sleep(500);
  await shot("editor-add-node");
  await page.keyboard.press("Escape");
  await sleep(300);
  // 연결 드래그 중간
  await zoomTo(0.8, await centerOf(nodeEl(N.x)));
  const from = await nodeEl(N.x).locator('.react-flow__handle[data-handleid*="ottom"], .react-flow__handle-bottom').first().boundingBox();
  const to = await centerOf(nodeEl(N.sp));
  if (from) {
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x - 30, to.y - 60, { steps: 12 });
    await sleep(300);
    await shot("editor-connect");
    await page.mouse.move(c.x, c.y + 230, { steps: 4 });
    await page.mouse.up();
    await sleep(400);
    await page.keyboard.press("Escape");
  }
});
await step("flow", async () => {
  await openEditor(M.mapId, M.draftId);
  await fit();
  await selectNode(N.d);
  await zoomTo(0.72, await centerOf(nodeEl(N.d)));
  await page.locator('input[placeholder*="노드 검색"], input[placeholder*="earch nodes"]').first().fill(L("승인", "approval")).catch(() => undefined);
  await sleep(500);
  await shot("editor-flow");
});
await step("node", async () => {
  await openEditor(M.mapId, M.draftId);
  await fit();
  await selectNode(N.b);
  await zoomTo(0.85, await centerOf(nodeEl(N.b)));
  const ensureOpen = async (toggle) => {
    const b = id(toggle).first();
    if ((await b.getAttribute("aria-expanded")) === "false") await b.click();
    await sleep(300);
  };
  const ensureClosed = async (toggle) => {
    const b = id(toggle).first();
    if ((await b.getAttribute("aria-expanded")) === "true") await b.click();
    await sleep(300);
  };
  await ensureOpen("inspector-attrs-toggle");
  await ensureClosed("inspector-params-toggle");
  await ensureClosed("inspector-details-toggle");
  await shot("node-attrs");
  await ensureClosed("inspector-attrs-toggle");
  await ensureOpen("inspector-params-toggle");
  await shot("node-params");
  await ensureClosed("inspector-params-toggle");
  await ensureOpen("inspector-details-toggle");
  await id("inspector-details").first().scrollIntoViewIfNeeded().catch(() => undefined);
  await shot("node-io");
  await ensureClosed("inspector-details-toggle");
  await ensureOpen("inspector-attrs-toggle");
  await nodeEl(N.b).dblclick({ position: { x: 90, y: 60 }, force: true });
  await id("node-summary-card").first().waitFor({ timeout: 8000 });
  await sleep(700);
  await shot("node-modal");
  await page.keyboard.press("Escape");
  await sleep(500);
  // 시스템 목록의 Other → 그 자리 입력칸
  await page.locator('[data-id="inspector-field-system"]').first().click();
  await sleep(500);
  await page.keyboard.press("Meta+A");
  await page.keyboard.type("Other");
  await page.keyboard.press("Enter");
  const other = id("inspector-field-system-other");
  await other.waitFor({ timeout: 6000 });
  await other.fill(L("부서 예산 엑셀", "Team budget sheet"));
  const box = await id("inspector-field-system-other").boundingBox();
  await shot("system-other", { x: 1100, y: Math.max(60, box.y - 250), width: 356, height: 300 });
  await page.keyboard.press("Escape");
});
await step("library", async () => {
  await openEditor(M.mapId, M.draftId);
  await fit();
  await zoomTo(0.7, await graphCenter());
  const c = await paneCenter();
  await page.mouse.click(c.x + 40, c.y + 220, { button: "right" });
  await sleep(400);
  await page.keyboard.press("s");
  const panel = id("process-library-panel");
  await panel.waitFor({ timeout: 10000 });
  await sleep(800);
  await id("library-filter-open").click();
  await shot("library-filter");
  await id("library-unregistered-toggle").first().click();
  await sleep(900);
  await shot("library-unregistered");
  await id("library-unregistered-toggle").first().click();
  await id("library-filter-open").click();
  await sleep(500);
  await panel.getByText("Incident Response", { exact: true }).first().click();
  await id("library-peek").waitFor({ timeout: 10000 });
  await sleep(900);
  await shot("peek-node");
  await id("library-peek-tab-details").click();
  await shot("peek-details");
});
await step("expand", async () => {
  await openEditor(M.mapId, M.draftId);
  await fit();
  await selectNode(N.sp);
  await id("node-action-expand").click();
  await sleep(1800);
  await fit();
  await zoomTo(0.62, await centerOf(nodeEl(N.sp)));
  await shot("expand");
});
await step("landing", async () => {
  const p = page;
  page = await openPage(APPROVER);
  await openEditor(P.mapId, P.versionId);
  await inspectorTab("승인", "Approval").click();
  await id("approval-pending-for-me-go").waitFor({ timeout: 10000 });
  await fit();
  await shot("approver-landing");
  page = p;
});
await step("inbox", async () => {
  await page.goto(`${BASE}/inbox`, { waitUntil: "domcontentloaded" });
  await sleep(2500);
  await page.getByRole("button", { name: new RegExp(L("^승인 대기", "^Approvals")) }).last().click();
  await sleep(1200);
  await page.getByText(L("문서 개정 요청", "Document change request")).first().click();
  await sleep(800);
  await shot("inbox-approvals");
  await page.getByRole("button", { name: new RegExp(L("^알림", "^Notifications")) }).last().click();
  await sleep(1200);
  await shot("inbox-notifications");
});
await step("notices", async () => {
  await page.goto(`${BASE}/notices`, { waitUntil: "domcontentloaded" });
  await sleep(2000);
  await page.getByText("v1.12.2").last().click();
  await sleep(900);
  await shot("notices");
});
await step("feedback", async () => {
  await goHome();
  await page.locator("header button, nav button").filter({ hasText: L("피드백", "Feedback") }).first().click();
  await sleep(900);
  await page.locator("textarea").last().fill(L("비교 화면의 AI 요약이 결재에 도움이 됩니다. 제출 코멘트 초안 버튼도 좋아요.", "The AI summary on the compare screen helps approval. The submit-note draft button is handy too."));
  await shot("feedback");
});
await step("compare", async () => {
  const cmp = (await api("GET", "/maps")).find((m) => m.name.includes("비교 데모"));
  await page.goto(`${BASE}/maps/${cmp.id}/compare`, { waitUntil: "domcontentloaded" });
  await page.locator(".react-flow__node").first().waitFor({ timeout: 20000 });
  await sleep(1500);
  await zoomTo(0.5, await paneCenter());
  await id("compare-node-display-float-toggle").first().click();
  await shot("compare-open");
  await id("compare-node-display-float-toggle").first().click();
  await sleep(300);
  await page.getByText("결제 처리").first().click();
  await sleep(1500);
  await shot("compare-diff");
  await id("compare-inspector-tab-summary").click();
  await shot("compare-summary");
  await id("compare-inspector-tab-ai").click();
  await id("compare-ai-report").waitFor({ timeout: 60000 });
  await sleep(700);
  await shot("compare-ai");
});
await step("csv", async () => {
  await openEditor(M.mapId, M.draftId);
  await id("toolbar-import-csv").first().click().catch(async () => {
    await page.locator('button[aria-label*="CSV"], button[title*="CSV"]').first().click();
  });
  await sleep(700);
  await shot("csv-import");
});
await step("chat", async () => {
  await openEditor(M.mapId, M.draftId);
  await fit();
  await page.route("**/ai/models", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ models: ["GLM-5.3"] }) }));
  await page.route("**/ai/chat", (r) =>
    r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
      kind: "answer", session_id: null, nodes: [], edges: [], groups: [], ops: [], steps: [], findings: [], model: "",
      message: L("이 맵은 구매 요청부터 발주까지의 흐름입니다.\n\n1. 요청자가 구매 요청서를 작성합니다.\n2. 예산 담당이 예산을 검토합니다.\n3. 1억 원을 넘으면 임원이 승인하고, 아니면 공급업체 등록으로 이어집니다.\n4. 구매 담당이 발주서를 보냅니다.", "This map covers the flow from purchase request to order.\n\n1. The requester writes the purchase request.\n2. The budget owner reviews the budget.\n3. Over the limit, an executive approves. Otherwise it goes to vendor registration.\n4. The buyer sends the purchase order."),
    }) }));
  await id("ai-menu").click();
  await id("ai-menu-chat").click();
  await sleep(1500);
  const ask = page.locator('textarea[placeholder*="순서도"], textarea[placeholder*="flowchart" i], [data-id="ai-input-ring"] textarea').first();
  await ask.fill(L("이 맵을 짧게 설명해 줘", "Explain this map briefly"));
  await page.keyboard.press("Enter");
  await sleep(2500);
  await shot("ai-chat");
});
await step("framework", async () => {
  await goHome();
  await id("home-view-toggle").locator("button").nth(1).click();
  await sleep(1200);
  await id("framework-sibs").getByText("EPCV", { exact: true }).first().click();
  await sleep(800);
  for (const seg of ["Facility", "유틸리티 운전", "정제수 시스템 운전"]) {
    await id("framework-drill-list").getByText(seg, { exact: true }).first().click();
    await sleep(800);
  }
  await id("framework-drill-list").getByText("정제수 일상 점검", { exact: true }).first().click();
  await sleep(1500);
  await shot("framework-view");
  await id("framework-explorer-open").first().click();
  await id("framework-explorer-modal").waitFor({ timeout: 8000 });
  await sleep(900);
  await id("framework-explorer-mode").locator("button").nth(1).click();
  await sleep(1200);
  await shot("framework-explorer");
  await page.keyboard.press("Escape");
  await id("home-view-toggle").locator("button").first().click();
});

// ── L5 캔버스 ──
const fwMaps = (await api("GET", "/maps")).filter((m) => m.mode === "framework");
const graphOf = async (m) => {
  const v = (await api("GET", `/maps/${m.id}`)).versions.find((x) => x.status === "draft");
  return { map: m, version: v, graph: await api("GET", `/versions/${v.id}/graph`) };
};
const fwMain = fwMaps.find((m) => m.name.includes("정제수")) ?? fwMaps[0];
await step("l5", async () => {
  const g = await graphOf(fwMain);
  await openEditor(fwMain.id, g.version.id);
  await fit();
  await shot("l5-canvas");
  await inspectorTab("승인", "Approval").click();
  await sleep(1000);
  await shot("l5-approval");
  await inspectorTab("속성", "Properties").click();
  const c = await paneCenter();
  await page.mouse.click(c.x, c.y + 230, { button: "right" });
  await sleep(400);
  await page.keyboard.press("s");
  await sleep(1300);
  await shot("l5-picker");
  await id("l5-explorer-toggle").click();
  await id("framework-l5-explorer").waitFor({ timeout: 8000 });
  await sleep(900);
  await shot("l5-explorer");
  await page.goto(`${BASE}/maps/${fwMain.id}/settings`, { waitUntil: "domcontentloaded" });
  await id("settings-framework-access").waitFor({ timeout: 15000 });
  await page.locator('[data-id^="settings-nav-"]', { hasText: L("편집 가능자", "Who can edit") }).first().click();
  await sleep(1200);
  await shot("l5-settings");
});
await step("placeholder", async () => {
  for (const m of fwMaps) {
    const g = await graphOf(m);
    const ph = g.graph.nodes.find((n) => n.placeholder_category_id != null);
    if (!ph) continue;
    await openEditor(m.id, g.version.id);
    await fit();
    await selectNode(ph.id);
    await id("sp-banner-placeholder").first().evaluate((el) => el.click());
    await id("framework-connect-dialog").waitFor({ timeout: 8000 });
    await sleep(1200);
    await shot("l5-placeholder");
    return;
  }
  throw new Error("no placeholder node");
});
await step("stale", async () => {
  const live = new Set((await api("GET", "/maps")).map((m) => m.id));
  let target = null;
  for (const m of fwMaps) {
    const g = await graphOf(m);
    const n = g.graph.nodes.find((x) => x.linked_map_id && !live.has(x.linked_map_id));
    if (n) { target = { ...g, node: n }; break; }
  }
  if (!target) {
    const g = await graphOf(fwMain);
    const n = g.graph.nodes.find((x) => x.linked_map_id);
    await api("POST", `/maps/${n.linked_map_id}/slot-changes`, { action: "delete", note: "" });
    target = { ...g, node: n };
  }
  await openEditor(target.map.id, target.version.id);
  await fit();
  await zoomTo(0.75, await centerOf(nodeEl(target.node.id))); // 작을 때 누르면 교체 배너가 눌린다
  await selectNode(target.node.id);
  await id("sp-banner-slot-missing").first().waitFor({ timeout: 8000 });
  await shot("l5-stale");
});

// ── 관리자 덱 ──
const openSettings = async (tab) => {
  await page.goto(`${BASE}/settings?tab=${tab}`, { waitUntil: "domcontentloaded" });
  await id(`settings-tab-${tab}`).waitFor({ timeout: 15000 });
  await id(`settings-tab-${tab}`).click();
  await sleep(1800);
};
for (const [stepName, tab, name] of [
  ["a-rail", "notices", "admin-rail"], ["a-kb", "kb", "admin-kb"], ["a-aichat", "aiChat", "admin-ai-chat"], ["a-employees", "employees", "admin-employees"],
  ["a-depts", "depts", "admin-depts"], ["a-refs", "refs", "admin-refs"], ["a-queue", "queue", "admin-queue"],
  ["a-groups", "groups", "admin-groups"], ["a-trash", "trash", "admin-trash"], ["a-dash", "dashboard", "admin-dashboard"],
]) {
  await step(stepName, async () => {
    if (tab === "kb") {
      await openSettings(tab);
      if (!(await id("kb-doc-row").count())) {
        await id("kb-file-input").setInputFiles(path.resolve("../docs/samples/csv-sample-01-procurement.csv"));
        await sleep(4000);
        await id("kb-refresh").click();
        await sleep(1200);
      }
    } else await openSettings(tab);
    if (tab === "queue") {
      const more = page.locator('main button[aria-expanded="false"]');
      if (await more.count()) await more.first().click();
      await sleep(600);
    }
    if (tab === "dashboard") await sleep(2000);
    await shot(name);
  });
}
await step("a-feedback", async () => {
  await page.goto(`${BASE}/feedback`, { waitUntil: "domcontentloaded" });
  await sleep(2000);
  await page.getByText(L("비교 화면에서 긴 설명이", "Long descriptions look")).first().click();
  await sleep(900);
  await shot("admin-feedback");
});
await step("a-tables", async () => {
  await openSettings("tables");
  await page.locator("button", { hasText: /^\s*notifications/ }).first().click();
  await sleep(1300);
  await shot("admin-tables");
});
await step("a-framework", async () => {
  await openSettings("framework");
  await id("framework-admin-search").fill("정제수 일상 점검");
  await id("framework-admin-search-results").locator("button, li").first().click();
  await page.mouse.move(2, 2); // 트리 위에 커서가 있으면 다른 가지가 흐려진다
  await sleep(1500);
  await shot("admin-framework");
  await page.getByRole("button", { name: L("연계 권한자", "Linkage admins") }).first().click();
  await id("framework-perms-modal").waitFor({ timeout: 8000 });
  const search = id("framework-perms-modal").locator("input").first();
  await search.fill("Hana");
  await sleep(1000);
  await shot("admin-linkage-admins");
  await page.keyboard.press("Escape");
  await openSettings("framework");
  await page.getByRole("button", { name: L("현황", "Status"), exact: true }).first().click();
  await sleep(1500);
  await shot("admin-status");
});

await browser.close();
console.log(failures.length ? `FAILED: ${failures.join(", ")}` : "all steps ok");
process.exit(failures.length ? 1 : 0);
