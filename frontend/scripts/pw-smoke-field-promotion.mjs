// 필드 승격 스모크 — QA 문서(docs/qa/2026-08-20-field-promotion-qa.md) 항목 1~22 자동 체크([7] 노트·[9] 원문 폴백·[19]·[21]은 기능 제거로 삭제).
// 실행(frontend/ 에서): BASE_URL=http://localhost:3000 node scripts/pw-smoke-field-promotion.mjs
// 전제: backend(8000, DEV_ENFORCE_PERMISSIONS=true BPM_SYSADMINS=admin.sys)+frontend(3000) 기동,
// reset_db 시드만(임포트는 이 스크립트가 API로 수행). docs/lessons/browser-verification.md 준수.
import { chromium } from "playwright-core";
import path from "node:path";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const API = process.env.API_URL ?? "http://localhost:8000";
const ADMIN = "admin.sys";
const SAMPLE_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../docs/samples/consultant-interview-sample",
);

// 인터뷰 샘플(calibration-l5.json) 고정값 — pw-smoke-framework.mjs와 동일 소스
const CHAIN = ["EPCV", "Facility", "계측 보전", "Calibration 기획 및 운영", "Calibration 수행 및 결과 보고"];
const MAP_NAME = "교정 준비";

const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` - ${detail}` : ""}`);
};

const api = async (p, init = {}) => {
  const res = await fetch(`${API}/api${p}`, {
    ...init,
    headers: { "Content-Type": "application/json", "X-Dev-User": ADMIN, ...init.headers },
  });
  if (!res.ok) throw new Error(`${init.method ?? "GET"} ${p} -> ${res.status} ${await res.text()}`);
  return res.json();
};

// 홈 드릴다운 행(하위 열 L1~L4)·형제 열은 이름 텍스트로 고른다 — 한 레벨만 렌더되므로 오매칭이 없다
const rowByName = (page, name) => page.locator('[data-id^="framework-row-"]').filter({ hasText: name });
const sibByName = (page, name) => page.locator('[data-id^="framework-sib-"]').filter({ hasText: name });

// 인스펙터 IO "+" — IO 연결 배선이 붙은 표면에선 메뉴가 열린다(없으면 바로 한 행 추가)
async function addIoRow(page, side) {
  await page.locator(`[data-id="inspector-detail-${side}-add"]`).click();
  await page.locator(`[data-id="inspector-detail-${side}-add-new"]`)
    .click({ timeout: 3000 }).catch(() => {});
}

// 설정 화면 업로드 UI는 PwC 다이어트(2026-12-14)로 제거 — 임포트는 API(apply=false가 dry-run)로 수행한다.
async function importApi(apply) {
  return api("/categories/import-interview", {
    method: "POST",
    body: JSON.stringify({
      files: ["calibration-l5.json", "utility-l5.json"].map((n) => ({
        name: n, content: JSON.parse(readFileSync(path.join(SAMPLE_DIR, n), "utf8")),
      })),
      apply,
    }),
  });
}
const countRows = (res, action) => res.rows.filter((r) => r.action === action).length;

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const consoleErrors = [];

try {
  const ctx = await browser.newContext({ viewport: { width: 1560, height: 950 } });
  await ctx.addInitScript((user) => {
    window.localStorage.setItem("bpm.devUser", user);
    window.localStorage.setItem("bpm.lang", "en");
    window.localStorage.setItem("bpm.paramsCollapsed", "0"); // Parameters 기본 펼침 — 행 단언 안정화
    window.localStorage.setItem("bpm.detailsCollapsed", "0"); // I/O & Conditions 기본 펼침 — 행 단언 안정화
    window.localStorage.setItem("bpm.attrsCollapsed", "0"); // BPM attributes 기본 펼침 — 시스템 힌트 단언 안정화
  }, ADMIN);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => consoleErrors.push(`pageerror: ${e.message}`));

  // ── [1][2] 임포트: dry-run → apply → 재dry-run 멱등 ─────────────────────
  // 0.5 샘플 기준 — calibration 5 + utility 4 = 9맵
  const dry = await importApi(false);
  check("[1] dry-run: 2 files OK + Created 9",
    dry.files.length === 2 && dry.files.every((f) => f.ok) && countRows(dry, "created") === 9,
    `ok=${dry.files.filter((f) => f.ok).length} created=${countRows(dry, "created")}`);
  const applied = await importApi(true);
  check("[1b] apply succeeded", applied.applied === true);
  const again = await importApi(false);
  check("[2] re-dry-run Unchanged 9 (idempotent)", countRows(again, "unchanged") === 9, `unchanged=${countRows(again, "unchanged")}`);

  // ── 임포트 결과 API 대조 — 맵/버전/그래프 ────────────────────────────────
  const maps = await api("/maps");
  const calMap = maps.find((m) => m.consultant_code === "smp-cal-task-0001");
  if (!calMap) throw new Error("imported map smp-cal-task-0001 not found");
  const calDetail = await api(`/maps/${calMap.id}`);
  const publishedId = calDetail.versions.filter((v) => v.status === "published")
    .reduce((max, v) => (max === null || v.id > max ? v.id : max), null);
  const calGraph = await api(`/versions/${publishedId}/graph`);
  const a01 = calGraph.nodes.find((n) => n.title === "작업지시 확인");
  // dataForm은 유일한 산출물의 자료 형식(output_forms)으로 착지 — 노드 레벨 data_form 폐기 (2026-09-03).
  // 시스템은 카탈로그 커밋 — 목록 밖 값은 적은 그대로 저장된다(Other+원문 폴백 폐기, 2026-12-14).
  check("[3] node landing: input/output/output_forms/system as typed",
    a01?.input === "그 주 작업지시" && a01?.output === "대상 계측기와 측정 범위"
      && a01?.output_forms === "structured" && a01?.data_form === undefined && a01?.system === "EAM");
  // Quote 줄은 어댑터 키 제거로 더는 생기지 않는다 — 구조화된 필드가 설명에 KV로 새지 않는지만 본다
  const descOk = !/Input:|Output:|System:|Data form:|Quote:/.test(a01?.description ?? "");
  check("[4] node description has no KV lines", descOk, (a01?.description ?? "").slice(0, 60));
  // artifact_role 잔류 복원 (점검 2026-08-24) — 기록성 키 2종만 [Interview]에 남는다
  check("[5] map [Interview] = Owner role + Artifact role",
    calDetail.description === "[Interview]\nOwner role: 교정 담당자\nArtifact role: deliverable",
    calDetail.description);
  check("[landing] map fields: conditions/touch/system",
    calDetail.sp_start_condition?.startsWith("교정 주기 도래")
      && calDetail.sp_end_condition === "준비 목록 나오면 끝"
      && calDetail.sp_touch_time === "1"  // 60분 → 1.00 → 응답 경계 정규화가 "1"로 표준화
      && calDetail.sp_gmp === null
      && calDetail.sp_system === "EAM");

  // ── [17][18][19] 설정 서브프로세스 섹션 타일(종전 Conditions & GMP 카드, 2026-10-01 통합) ──────
  await page.goto(`${BASE}/maps/${calMap.id}/settings`, { waitUntil: "networkidle" });
  const cardVisible = await page.locator('[data-id="subprocess-designation-panel"]')
    .waitFor({ state: "visible", timeout: 10000 }).then(() => true).catch(() => false);
  const startPrefill = (await page.locator('[data-id="sp-tile-start"]').getAttribute("title")) ?? "";
  check("[17] settings tiles render with imported prefill",
    cardVisible && startPrefill.includes("교정 주기 도래"), startPrefill.slice(0, 40));
  await page.locator('[data-id="sp-tile-gmp"]').hover();
  await page.locator('[data-id="sp-tile-gmp"]').click();
  await page.locator('[data-id="sp-gmp-option-direct"]').click();
  await page.keyboard.press("Enter");
  await page.waitForTimeout(800);
  const afterGmp = await api(`/maps/${calMap.id}`);
  check("[18] gmp tile popover saves via PATCH", afterGmp.sp_gmp === "direct");

  // ── [6][18b] 홈 상세 카드 — 조건/터치타임 행 + GMP 배지 ─────────────────
  // 홈은 L5 포커스 드릴다운(2026-09-19) — L1은 형제 열, L2~L4는 하위 열, L5는 카드,
  // 소속 맵은 우측 요약 카드(category-summary-map-row)에서 연다.
  await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await page.locator('[data-id="home-view-toggle"] button', { hasText: "Framework" }).click();
  await page.waitForSelector('[data-id="framework-drill"]', { timeout: 10000 });
  await sibByName(page, CHAIN[0]).first().click();
  await page.locator('[data-id="framework-drill-title"]', { hasText: CHAIN[0] }).waitFor({ timeout: 10000 });
  for (let i = 1; i < 4; i += 1) {
    await rowByName(page, CHAIN[i]).first().click();
    await page.locator('[data-id="framework-drill-title"]', { hasText: CHAIN[i] }).waitFor({ timeout: 10000 });
  }
  await page.locator('[data-id^="framework-l5-"]').filter({ hasText: CHAIN[4] }).first().click();
  const summaryRow = page.locator('[data-id="category-summary-map-row"]', { hasText: MAP_NAME });
  await summaryRow.first().waitFor({ state: "visible", timeout: 10000 });
  await summaryRow.first().click();
  await page.waitForSelector('[data-id="map-detail-sp-section"]:visible', { timeout: 10000 });
  const ioText = (await page.locator('[data-id="map-detail-sp-section"]:visible').first().textContent()) ?? "";
  check("[6] detail card rows: conditions + touch time",
    ioText.includes("Start condition") && ioText.includes("준비 목록 나오면 끝") && ioText.includes("1h"));
  check("[18b] detail card GMP badge", ioText.includes("GMP Direct"));

  // ── [8][10] 에디터(published 읽기) — Details·배지·힌트·파라미터 7행 ────
  await page.goto(`${BASE}/maps/${calMap.id}`, { waitUntil: "networkidle" });
  await page.locator(".react-flow__node", { hasText: "작업지시 확인" }).first().click();
  const details = page.locator('[data-id="inspector-details"]');
  await details.waitFor({ state: "visible", timeout: 10000 });
  const detailsText = (await details.textContent()) ?? "";
  // 산출물 항목의 자료 형식은 IO 행의 폼 필로 보인다(노드 레벨 data_form 행 폐기, 2026-09-03)
  check("[8] inspector Details shows imported IO + output form pill",
    detailsText.includes("그 주 작업지시") && detailsText.includes("structured"));
  const touchRow = await page.locator('[data-id="inspector-param-touch_time"]').count();
  check("[10] Parameters exposes touch_time row", touchRow > 0, `count=${touchRow}`);

  // ── 편집용 맵 준비(API) — 신규 맵 + 노드 시드 + 체크아웃 ────────────────
  const dir = await api("/directory");
  const dept = dir.departments[0]?.name ?? dir.departments[0]; // directory 항목은 {id,name,...} 객체
  const newMap = await api("/maps", { method: "POST", body: JSON.stringify({ name: `FP smoke map ${Date.now()}`, owning_department: dept }) });
  const draftId = newMap.versions[0].id;
  const seeded = await api(`/versions/${draftId}/graph`);
  const start = seeded.nodes.find((n) => n.node_type === "start");
  const end = seeded.nodes.find((n) => n.node_type === "end");
  const work = {
    id: "fp-node-1", title: "작업 단계", description: "", node_type: "process", color: "",
    assignee: "", department: "", system: "", duration: "", cost_krw: "", cost_usd: "",
    headcount: "", annual_count: "", fte: "", touch_time: "", input: "", output: "",
    start_condition: "", end_condition: "",
    url: "", url_label: "", pos_x: 380, pos_y: 220, sort_order: 1,
    group_ids: [], linked_map_id: null, follow_latest: true, linked_version_id: null,
    is_primary_end: false,
  };
  await api(`/versions/${draftId}/checkout`, { method: "POST", body: "{}" });
  await api(`/versions/${draftId}/graph`, {
    method: "PUT",
    body: JSON.stringify({
      nodes: [start, work, end],
      edges: [
        { id: "fp-e1", source_node_id: start.id, target_node_id: work.id, label: "", source_side: "right", target_side: "left", source_handle: null, target_handle: null, line_style: "" },
        { id: "fp-e2", source_node_id: work.id, target_node_id: end.id, label: "", source_side: "right", target_side: "left", source_handle: null, target_handle: null, line_style: "" },
      ],
      groups: [],
    }),
  });

  // ── [11]~[15] 에디터 편집 플로우 ─────────────────────────────────────────
  await page.goto(`${BASE}/maps/${newMap.id}`, { waitUntil: "networkidle" });
  await page.locator(".react-flow__node", { hasText: "작업 단계" }).first().click();
  await page.locator('[data-id="inspector-details"]').waitFor({ state: "visible", timeout: 10000 });
  // [11] IO add 2건 — "+"는 메뉴(새로 추가·다른 노드에서 불러오기)를 연다(io-linking) → 새 항목을 고른다
  await addIoRow(page, "input");
  await page.locator('[data-id="inspector-detail-input-row-0"]').fill("작업지시");
  await page.keyboard.press("Enter");
  await addIoRow(page, "input");
  await page.locator('[data-id="inspector-detail-input-row-1"]').fill("표준기 목록");
  await page.keyboard.press("Enter");
  // 항목별 데이터 폼 — 첫 항목에만 지정. 피커 전환(행 호버 아이콘→자동완성 Enter 선택, 2026-08-20)
  await page.locator('[data-id="inspector-detail-input-row-0"]').hover();
  await page.locator('[data-id="inspector-detail-input-form-0-open"]').click();
  await page.locator('input[data-id="inspector-detail-input-form-0"]').fill("document");
  await page.keyboard.press("Enter"); // 최상위 후보(document) 선택
  await page.locator('[data-id="inspector-details-save"]').click(); // 레이지 세이브 — 명시 Save
  await page.waitForTimeout(2600); // autosave 디바운스
  let g = await api(`/versions/${draftId}/graph`);
  let node = g.nodes.find((n) => n.id === "fp-node-1");
  check("[11] IO add x2 + item form → newline-joined save",
    node?.input === "작업지시\n표준기 목록" && node?.input_forms === "document",
    `${JSON.stringify(node?.input)} forms=${JSON.stringify(node?.input_forms)}`);
  // [12] remove 두 번째 항목
  await page.locator('[data-id="inspector-detail-input-remove-1"]').click();
  await page.locator('[data-id="inspector-details-save"]').click();
  await page.waitForTimeout(2600);
  g = await api(`/versions/${draftId}/graph`);
  node = g.nodes.find((n) => n.id === "fp-node-1");
  check("[12] IO remove → server reflects, first item form survives",
    node?.input === "작업지시" && node?.input_forms === "document", JSON.stringify(node?.input));
  // [13] 조건 입력 저장 (노드 레벨 data_form 행은 폐기 — 자료 형식은 IO 항목별 폼만, 2026-09-03)
  const legacyDataFormHidden =
    (await page.locator('[data-id="inspector-detail-data-form"]').count()) === 0;
  await page.locator('[data-id="inspector-detail-start-condition"]').fill("주기 도래");
  await page.locator('[data-id="inspector-detail-end-condition"]').fill("목록 확정");
  await page.locator('[data-id="inspector-details-save"]').click();
  await page.waitForTimeout(2600);
  g = await api(`/versions/${draftId}/graph`);
  node = g.nodes.find((n) => n.id === "fp-node-1");
  check("[13] conditions saved + no node-level data_form row",
    legacyDataFormHidden && node?.start_condition === "주기 도래" && node?.end_condition === "목록 확정");
  // [14] touch_time 정규화
  await page.locator('input[data-id="inspector-param-touch_time"]').fill("1.75");
  await page.keyboard.press("Enter");
  await page.locator('[data-id="inspector-params-save"]').click(); // 레이지 세이브 — 명시 Save
  await page.waitForTimeout(2600);
  g = await api(`/versions/${draftId}/graph`);
  node = g.nodes.find((n) => n.id === "fp-node-1");
  check("[14] touch_time 1.75 → 2.15 (H.MM carry)", node?.touch_time === "2.15", JSON.stringify(node?.touch_time));
  // [15] 시스템 Other 선택 → 직접 입력칸이 열리고 적은 글이 값이 된다(원문 폴백 폐기, 2026-12-14)
  const systemInput = page.locator('[data-id="inspector-field-system"]');
  await systemInput.click();
  await systemInput.fill("Other");
  await page.keyboard.press("Enter");
  const otherInput = page.locator('[data-id="inspector-field-system-other"]');
  await otherInput.waitFor({ state: "visible", timeout: 5000 });
  await otherInput.fill("EAM(스모크 직접입력)");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(2600);
  g = await api(`/versions/${draftId}/graph`);
  node = g.nodes.find((n) => n.id === "fp-node-1");
  check("[15] Other input → typed system stored", node?.system === "EAM(스모크 직접입력)", JSON.stringify(node?.system));

  // ── [16] SP 노드 — Details read-only 상속 ────────────────────────────────
  let spChecked = false;
  for (const m of maps) {
    if (spChecked) break;
    const d = await api(`/maps/${m.id}`).catch(() => null);
    if (!d) continue;
    // SP 데모는 draft 버전에만 있을 수 있다 — 전 버전 스캔 후 해당 버전 딥링크로 진입
    let sp = null;
    let verId = null;
    for (const v of d.versions) {
      const gr = await api(`/versions/${v.id}/graph`).catch(() => null);
      const hit = gr?.nodes.find((n) => n.node_type === "subprocess" && n.linked_map_id != null);
      if (hit) { sp = hit; verId = v.id; break; }
    }
    if (!sp) continue;
    await page.goto(`${BASE}/maps/${m.id}?version=${verId}`, { waitUntil: "networkidle" });
    const spNode = page.locator(".react-flow__node", { hasText: sp.title }).first();
    if ((await spNode.count()) === 0) continue;
    await spNode.click();
    const visible = await page.locator('[data-id="inspector-details"]')
      .waitFor({ state: "visible", timeout: 8000 }).then(() => true).catch(() => false);
    const text = visible ? (await page.locator('[data-id="inspector-details"]').textContent()) ?? "" : "";
    check("[16] SP node Details renders read-only inherited card",
      visible && text.includes("Input"), text.slice(0, 40));
    spChecked = true;
  }
  if (!spChecked) check("[16] SP node Details renders read-only inherited card", false, "no subprocess node in seed");

  // ── [20] 재임포트 — gmp 선정 보존 ─────────────────────────────────────────
  const reDry = await importApi(false);
  const stillUnchanged = countRows(reDry, "unchanged") === 9; // 0.5 샘플 기준 9맵([2]와 같은 수)
  const gmpKept = (await api(`/maps/${calMap.id}`)).sp_gmp === "direct";
  check("[20] gmp selection survives re-dry-run as Unchanged", stillUnchanged && gmpKept);
  // [21] gmp_fallback 수정 후 Updated 재감지는 원문 폴백 폐기(2026-12-14)로 삭제

  const errFree = consoleErrors.length === 0;
  check("[22] no page errors", errFree, errFree ? "" : consoleErrors.join(" | "));
} finally {
  await browser.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
if (failed.length > 0) process.exit(1);
