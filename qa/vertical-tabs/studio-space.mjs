import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(HERE, "evidence");
mkdirSync(OUT, { recursive: true });

const WIDTHS = [320, 375, 430, 768, 1024, 1366, 1440, 1920];
const browser = await chromium.launch({ headless: true });
const records = [];

for (const width of WIDTHS) {
  const context = await browser.newContext({ viewport: { width, height: width < 768 ? 844 : 900 } });
  const page = await context.newPage();
  await page.goto("http://127.0.0.1:3000/en/login", { waitUntil: "domcontentloaded" });
  await page.locator('input[type="email"], input[name="identifier"]').first().fill("admin@pos.com");
  await page.locator('input[type="password"]').first().fill("password123");
  await page.locator('button[type="submit"]').first().click();
  await page.waitForFunction(() => !location.pathname.includes("/login"), undefined, { timeout: 30000 });
  await page.goto("http://127.0.0.1:3000/en/theme-designer", { waitUntil: "domcontentloaded" });
  await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(300);

  const probe = () => {
    const r = (el) => {
      if (!el) return null;
      const b = el.getBoundingClientRect();
      return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) };
    };
    const root = document.querySelector('[aria-label="Design categories"]')?.closest(".tabs");
    const nav = root?.parentElement;
    const toggle = nav?.querySelector('button[aria-label*="tabs"]');
    return {
      categoryTabs: root?.getAttribute("data-orientation") ?? null,
      categoryTabCount: root?.querySelectorAll('[role="tab"]').length ?? 0,
      navRect: r(nav),
      overflowX: document.documentElement.scrollWidth - window.innerWidth,
      toggleLabel: toggle?.getAttribute("aria-label") ?? null,
    };
  };

  const horizontal = await page.evaluate(probe);
  await page.screenshot({ path: resolve(OUT, `studio-categories-w${width}-horizontal.png`), fullPage: false });

  const toggle = page.locator('button[aria-label*="tabs"]').first();
  if (await toggle.count()) {
    await toggle.click();
    await page.waitForTimeout(250);
  }
  const vertical = await page.evaluate(probe);
  await page.screenshot({ path: resolve(OUT, `studio-categories-w${width}-vertical.png`), fullPage: false });

  records.push({ width, horizontal, vertical });
  console.log(`${width}: horizontal nav=${horizontal.navRect?.h}px vertical nav=${vertical.navRect?.h}px overflow=${horizontal.overflowX}/${vertical.overflowX}`);
  await context.close();
}

writeFileSync(resolve(OUT, "studio-categories.json"), `${JSON.stringify({ records }, null, 2)}\n`, "utf8");
await browser.close();
