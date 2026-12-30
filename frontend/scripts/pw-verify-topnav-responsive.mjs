// 상단 네비 4단계 반응형 실구동 검증 — top-nav.tsx가 폭 실측 기반(pickDisplayStage)으로
// S0(현행) → S1(탭 비활성 아이콘만) → S2(피드백 아이콘만) → S3(언어 1버튼) → S4(이름→User 아이콘)
// → S5(버전·활성 탭 글자 숨김)
// 순으로 누적 강등되며, 줄바꿈·좌우그룹 충돌·가로 넘침·문서 오버플로 없이 전환되는지 확인
// (Task 3, T9 교훈 준수). 문서 오버플로 체크는 코드리뷰 발견 픽스(측정 복제 클리핑 래퍼) 회귀 가드.
//
// 실행 (frontend/ 에서): node scripts/pw-verify-topnav-responsive.mjs
// 전제: backend :8000 + frontend :3000 기동, playwright-core 설치.
//
// 앵커 폭은 시드 데이터(admin.sys="System Admin", 표준 EN/KO 라벨) 실측값이다. 2026-12-31 글자 이름이
// 로고로 바뀌며 41px 넓어져 S1은 760 → 900, S4는 600 → 740으로 옮겼고, 로고는 글자처럼 접히지 않아
// 600px에서는 S5(버전·활성 탭 글자 숨김)까지 내려간다. 로고와 버전의 밑선·측정 복제의 로고 폭도 함께 본다.
import { chromium } from "playwright-core";

const CHROME =
  process.env.CHROME_PATH ??
  (process.platform === "win32"
    ? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"
    : "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome");
const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const SHOT_DIR =
  process.env.SHOT_DIR ??
  "/private/tmp/claude-501/-Users-hyeonjin-Documents-bpm/52181cf7-17a0-4fb1-bdd6-38f77defa103/scratchpad";

const WIDTHS = [1440, 1200, 1000, 900, 760];
const S1_WIDTH = 900; // S1 구간 en 861~938px·ko 844~937px의 안쪽
const S4_WIDTH = 740; // S4 구간 704~776px의 안쪽
const S5_WIDTH = 600; // S5 구간 약 568~702px의 안쪽(그 아래는 다 접어도 넘친다)
const LANGS = ["en", "ko"];

const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` - ${detail}` : ""}`);
};
const section = (title) => console.log(`\n=== ${title} ===`);

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
const consoleErrors = [];
page.on("console", (m) => {
  if (m.type() === "error") consoleErrors.push(m.text());
});
page.on("pageerror", (e) => consoleErrors.push(`pageerror: ${e.message}`));

// nav 바로 아래 실제 자식 중 가시(측정용 aria-hidden 복제 제외 + offsetWidth>0)만 —
// nav.scrollWidth는 쓰지 않는다: aria-hidden 복제 4개(S0~S3)가 position:absolute로 같은 nav의
// 자식이라 invisible이어도 scrollWidth 계산에 얹혀 항상 최대(S0) 폭을 반영한다(T9 교훈).
async function measure(label) {
  const nav = page.locator("nav").first();
  const navRect = await nav.evaluate((el) => el.getBoundingClientRect());
  const data = await nav.evaluate((el) => {
    const out = [];
    const walk = (node) => {
      for (const child of node.children) {
        if (child.getAttribute("aria-hidden") === "true") continue; // 측정 복제 제외
        const r = child.getBoundingClientRect();
        if (r.width > 0 || r.height > 0) {
          out.push({ tag: child.tagName, top: r.top, right: r.right, midY: r.top + r.height / 2 });
        }
      }
    };
    const groups = Array.from(el.children).filter(
      (g) => g.tagName === "DIV" && g.getAttribute("aria-hidden") !== "true",
    );
    for (const group of groups) walk(group);
    // 좌그룹(브랜드+탭)·우그룹(아이콘류) 두 최상위 컨테이너 — 충돌(가로 겹침) 판정용.
    const [left, right] = groups.map((g) => g.getBoundingClientRect());
    return { visible: out, leftRight: left?.right ?? 0, rightLeft: right?.left ?? 0 };
  });
  const midYs = data.visible.map((r) => r.midY);
  const minMidY = Math.min(...midYs);
  const maxMidY = Math.max(...midYs);
  const maxRight = Math.max(...data.visible.map((r) => r.right));
  const overflowPx = maxRight - navRect.right;
  const collisionPx = data.leftRight - data.rightLeft; // 양수면 좌그룹이 우그룹을 침범(겹침)
  check(
    `${label}: no vertical wrap (all visible nav children share one line)`,
    maxMidY - minMidY <= 1,
    `count=${data.visible.length} midYs=[${midYs.map((v) => v.toFixed(1)).join(",")}]`,
  );
  check(
    `${label}: no left/right group collision (tabs don't overlap icon cluster)`,
    collisionPx <= 1,
    `collisionPx=${collisionPx.toFixed(2)} leftRight=${data.leftRight.toFixed(1)} rightLeft=${data.rightLeft.toFixed(1)}`,
  );
  check(
    `${label}: no horizontal overflow (rightmost element stays within nav)`,
    overflowPx <= 1,
    `overflowPx=${overflowPx.toFixed(2)} navRight=${navRect.right.toFixed(1)} maxRight=${maxRight.toFixed(1)}`,
  );
  // 문서 오버플로 가드(코드리뷰 발견) — w-max로 자연폭을 살린 측정 복제(S0~S3)는 visibility:hidden이라
  // 페인트는 안 되지만 조상의 스크롤 가능 오버플로엔 반영된다. nav 자체엔 overflow-hidden을 걸 수
  // 없으므로(유저메뉴·벨 드롭다운이 nav 아래로 나가야 함) 전용 클리핑 래퍼로 복제만 가뒀는지, 그
  // 결과 문서 전체에 실제 가로 스크롤이 생기지 않는지 확인한다.
  const doc = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  const docOverflowPx = doc.scrollWidth - doc.innerWidth;
  check(
    `${label}: no document horizontal overflow (clip wrapper contains the w-max clones)`,
    docOverflowPx <= 0,
    `docScrollWidth=${doc.scrollWidth} innerWidth=${doc.innerWidth} overflowPx=${docOverflowPx}`,
  );
  return { count: data.visible.length, midYs, overflowPx, collisionPx, docOverflowPx };
}

// 로고 — 글자 밑선(viewBox y=100)이 버전 글자의 밑선과 맞는지, 측정 복제의 로고가 보이는 로고와 같은 크기인지.
async function checkLogo(label) {
  const logo = await page.evaluate(() => {
    const size = (el) => {
      const r = el.getBoundingClientRect();
      return { width: r.width, height: r.height };
    };
    const link = document.querySelector('[data-id="nav-brand"]');
    const svg = link.querySelector("svg");
    const box = svg.viewBox.baseVal;
    const rect = svg.getBoundingClientRect();
    // 폭·높이 0인 inline-block의 아래 변이 그 줄의 밑선이다
    const probe = document.createElement("span");
    probe.style.cssText = "display:inline-block;width:0;height:0";
    document.querySelector('[data-id="nav-app-version"]').appendChild(probe);
    const versionBaseline = probe.getBoundingClientRect().bottom;
    probe.remove();
    return {
      name: link.textContent,
      live: size(svg),
      clones: Array.from(document.querySelectorAll("nav > [aria-hidden] > div")).map((c) => size(c.querySelector("svg"))),
      baselineGap: rect.top + ((100 - box.y) / box.height) * rect.height - versionBaseline,
    };
  });
  check(`${label}: logo keeps the text name for screen readers`, logo.name === "Business Process Map", logo.name);
  check(`${label}: logo height 22.5px`, Math.abs(logo.live.height - 22.5) < 0.1, `height=${logo.live.height}`);
  check(
    `${label}: measurement clones use the same logo`,
    logo.clones.length === 5 && logo.clones.every((c) => Math.abs(c.width - logo.live.width) < 0.1),
    `live=${logo.live.width} clones=[${logo.clones.map((c) => c.width).join(",")}]`,
  );
  check(`${label}: version sits on the logo baseline`, Math.abs(logo.baselineGap) <= 0.5, `gap=${logo.baselineGap.toFixed(2)}`);
}

async function shot(name) {
  await page.screenshot({ path: `${SHOT_DIR}/topnav-${name}.png` }).catch(() => {});
}

// 탭 라벨 offsetWidth>0 개수 — 비활성 아이콘만(S1+)인지 라벨 노출(S0)인지 판정.
async function countVisibleTabLabels() {
  return page.evaluate(() => {
    const links = document.querySelectorAll('nav > div:first-child a[href]:not([data-id="nav-brand"])');
    let n = 0;
    for (const link of links) {
      const span = link.querySelector("span");
      if (span && span.offsetWidth > 0) n += 1;
    }
    return n;
  });
}

async function feedbackLabelVisible() {
  return page.evaluate(() => {
    const btn = Array.from(document.querySelectorAll("nav button")).find((b) =>
      b.querySelector("svg.lucide-message-square"),
    );
    if (!btn) return false;
    return Array.from(btn.childNodes).some(
      (n) => n.nodeType === Node.TEXT_NODE && n.textContent.trim().length > 0,
    );
  });
}

async function langButtonCount() {
  return page.evaluate(() => document.querySelectorAll("nav div.border-hairline.bg-surface-alt button").length);
}

async function userShowsIcon() {
  return page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll("nav button"));
    const userBtn = btns.find((b) => b.className.includes("text-caption"));
    if (!userBtn) return false;
    const hasSvg = userBtn.querySelector("svg") !== null;
    const hasText = Array.from(userBtn.querySelectorAll("span")).some(
      (s) => s.textContent.trim().length > 0 && s.querySelector("svg") === null,
    );
    return hasSvg && !hasText;
  });
}

async function userShowsNameText() {
  return page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll("nav button"));
    const userBtn = btns.find((b) => b.className.includes("text-caption") && b.querySelector("svg") === null);
    return userBtn !== undefined && userBtn.textContent.trim().length > 0;
  });
}

// ── 서버 프로브 ────────────────────────────────────────────────────
try {
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded", timeout: 15000 });
} catch {
  console.error(`FATAL frontend not reachable at ${BASE}`);
  await browser.close();
  process.exit(1);
}
const backendStatus = await page.evaluate(async () => {
  try {
    const res = await fetch("/api/maps", { headers: { "X-Dev-User": "admin.sys" } });
    return res.status;
  } catch {
    return 0;
  }
});
if (backendStatus !== 200) {
  console.error(`FATAL backend not reachable through ${BASE}/api (GET /api/maps → ${backendStatus})`);
  await browser.close();
  process.exit(1);
}

try {
  for (const lang of LANGS) {
    section(`lang=${lang}`);
    await page.evaluate(
      ({ lang }) => {
        window.localStorage.setItem("bpm.devUser", "admin.sys");
        window.localStorage.setItem("bpm.lang", lang);
      },
      { lang },
    );
    await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
    await page.waitForSelector("nav");
    await page.waitForTimeout(300); // RAF + ResizeObserver 첫 산정 대기

    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      await page.waitForTimeout(400); // ResizeObserver 재산정 대기
      await measure(`${lang}@${width}px`);

      if (width === 1440) {
        await checkLogo(`${lang}@1440px`);
        // S0 앵커: 탭 라벨 3개 모두 노출 + 피드백 라벨 노출 + 언어 버튼 2개 + 유저 이름 텍스트.
        const tabLabels = await countVisibleTabLabels();
        check(`${lang}@1440px: S0 - 3 tab labels visible`, tabLabels === 3, `tabLabels=${tabLabels}`);
        check(`${lang}@1440px: S0 - feedback label visible`, await feedbackLabelVisible());
        const langCount = await langButtonCount();
        check(`${lang}@1440px: S0 - 2 lang buttons`, langCount === 2, `count=${langCount}`);
        check(`${lang}@1440px: S0 - user name text (no icon)`, await userShowsNameText());
      }

      if (width === S1_WIDTH) {
        // S1 앵커(위 헤더 각주 참고): 탭만 강등(비활성 아이콘만), 피드백/언어/이름은 아직 S0 그대로.
        const tabLabels = await countVisibleTabLabels();
        check(`${lang}@${S1_WIDTH}px: S1 - exactly 1 tab label (only active)`, tabLabels === 1, `tabLabels=${tabLabels}`);
        check(`${lang}@${S1_WIDTH}px: S1 - feedback label still visible (not yet S2)`, await feedbackLabelVisible());
        const langCount = await langButtonCount();
        check(`${lang}@${S1_WIDTH}px: S1 - still 2 lang buttons (not yet S3)`, langCount === 2, `count=${langCount}`);
        check(`${lang}@${S1_WIDTH}px: S1 - user still shows name text (not yet S4)`, await userShowsNameText());
      }

      await shot(`${lang}-${width}`);
    }

    // S4: 이름이 아이콘으로, 버전과 활성 탭 글자는 아직 보인다.
    section(`lang=${lang} - S4 (${S4_WIDTH}px)`);
    await page.setViewportSize({ width: S4_WIDTH, height: 900 });
    await page.waitForTimeout(600); // 라벨 접힘 트랜지션(350ms)까지
    await measure(`${lang}@${S4_WIDTH}px`);
    check(`${lang}@${S4_WIDTH}px: S4 - exactly 1 tab label`, (await countVisibleTabLabels()) === 1);
    check(`${lang}@${S4_WIDTH}px: S4 - no feedback label`, !(await feedbackLabelVisible()));
    check(`${lang}@${S4_WIDTH}px: S4 - 1 lang button`, (await langButtonCount()) === 1);
    check(`${lang}@${S4_WIDTH}px: S4 - user renders svg icon not name text`, await userShowsIcon());
    check(`${lang}@${S4_WIDTH}px: S4 - version visible`, (await page.locator('[data-id="nav-app-version"]').count()) === 1);
    await shot(`${lang}-${S4_WIDTH}-s4`);

    // S5: 로고가 접히지 않으므로 버전과 활성 탭 글자를 숨겨 넘침을 막는다.
    section(`lang=${lang} - S5 (${S5_WIDTH}px)`);
    await page.setViewportSize({ width: S5_WIDTH, height: 900 });
    await page.waitForTimeout(600);
    await measure(`${lang}@${S5_WIDTH}px`);
    check(`${lang}@${S5_WIDTH}px: S5 - no tab label`, (await countVisibleTabLabels()) === 0);
    check(`${lang}@${S5_WIDTH}px: S5 - version hidden`, (await page.locator('[data-id="nav-app-version"]').count()) === 0);
    await shot(`${lang}-${S5_WIDTH}-s5`);
  }

  // S1 인터랙션 sanity — S1_WIDTH(위에서 실측 확인된 S1 경계)에서 비활성(아이콘만) 탭을 클릭하면
  // 실제로 이동하는지. 홈('/')이 활성이므로 비활성 탭(/notices)을 클릭.
  section("S1 interaction sanity");
  await page.evaluate(() => {
    window.localStorage.setItem("bpm.devUser", "admin.sys");
    window.localStorage.setItem("bpm.lang", "en");
  });
  await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await page.setViewportSize({ width: S1_WIDTH, height: 900 });
  await page.waitForTimeout(400);
  const tabLabelsAtS1 = await countVisibleTabLabels();
  check("S1 interaction sanity: precondition - S1 (icon-only inactive tabs)", tabLabelsAtS1 === 1, `tabLabels=${tabLabelsAtS1}`);
  await page.locator('nav a[href="/notices"]').click();
  await page.waitForURL(/\/notices/, { timeout: 5000 }).catch(() => {});
  check(
    "S1 interaction sanity: clicking icon-only inactive tab navigates",
    page.url().includes("/notices"),
    `url=${page.url()}`,
  );
} catch (err) {
  results.push({ name: "fatal", ok: false });
  console.error(`FATAL ${err instanceof Error ? err.message : String(err)}`);
  await shot("fatal-state");
}

console.log(`\nconsole errors: ${consoleErrors.length}`);
consoleErrors.slice(0, 5).forEach((e) => console.log("  " + e.slice(0, 160)));
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
await browser.close();
process.exit(failed.length === 0 && consoleErrors.length === 0 ? 0 : 1);
