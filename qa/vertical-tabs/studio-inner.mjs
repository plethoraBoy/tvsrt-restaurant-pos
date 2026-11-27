import { chromium } from "@playwright/test";

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto("http://127.0.0.1:3000/en/login", { waitUntil: "domcontentloaded" });
await page.locator('input[type="email"], input[name="identifier"]').first().fill("admin@pos.com");
await page.locator('input[type="password"]').first().fill("password123");
await page.locator('button[type="submit"]').first().click();
await page.waitForFunction(() => !location.pathname.includes("/login"), undefined, { timeout: 30000 });
await page.goto("http://127.0.0.1:3000/en/theme-designer", { waitUntil: "domcontentloaded" });
await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => {});
await page.waitForTimeout(300);

const dump = await page.evaluate(() => {
  const r = (el) => {
    if (!el) return null;
    const b = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return {
      tag: el.tagName.toLowerCase(),
      cls: String(el.className).slice(0, 140),
      aria: el.getAttribute("aria-label") ?? "",
      x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height),
      display: s.display,
      gridCols: s.gridTemplateColumns,
      minH: s.minHeight,
      alignItems: s.alignItems,
      overflow: s.overflow,
    };
  };
  const studio = Array.from(document.querySelectorAll("main section"))
    .find((s) => s.getAttribute("aria-label") === "Component preview studio");
  const walk = (el, depth = 0, max = 3) => {
    if (!el || depth > max) return [];
    const out = [{ depth, ...r(el) }];
    for (const child of Array.from(el.children)) out.push(...walk(child, depth + 1, max));
    return out;
  };
  return walk(studio, 0, 3);
});
console.log(JSON.stringify(dump, null, 2));
await browser.close();
