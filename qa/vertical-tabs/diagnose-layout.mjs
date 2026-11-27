import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(HERE, "evidence");
mkdirSync(OUT, { recursive: true });

const WIDTHS = [320, 375, 430, 768, 1024, 1366, 1440, 1920];
const browser = await chromium.launch({ headless: true });
const all = [];

for (const width of WIDTHS) {
  const context = await browser.newContext({ viewport: { width, height: width < 768 ? 844 : 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto("http://127.0.0.1:3000/en/login", { waitUntil: "domcontentloaded" });
  await page.locator('input[type="email"], input[name="identifier"]').first().fill("admin@pos.com");
  await page.locator('input[type="password"]').first().fill("password123");
  await page.locator('button[type="submit"]').first().click();
  await page.waitForFunction(() => !location.pathname.includes("/login"), undefined, { timeout: 30000 });
  await page.goto("http://127.0.0.1:3000/en/theme-designer", { waitUntil: "domcontentloaded" });
  await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(400);

  const data = await page.evaluate(() => {
    const rect = (el) => {
      if (!el) return null;
      const b = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return {
        tag: el.tagName.toLowerCase(),
        cls: String(el.className).slice(0, 140),
        aria: el.getAttribute("aria-label") ?? "",
        x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height),
        bg: s.backgroundColor,
        display: s.display,
        minH: s.minHeight,
        padding: s.padding,
      };
    };
    const sections = Array.from(document.querySelectorAll("main section")).map(rect);
    const buttons = Array.from(document.querySelectorAll("main button"))
      .map(rect)
      .filter((b) => b.aria || b.cls.includes("chip"));
    const studio = Array.from(document.querySelectorAll("main section"))
      .find((s) => s.getAttribute("aria-label")?.includes("Component Preview Studio") || s.textContent?.includes("Design categories"));
    const studioChildren = studio
      ? Array.from(studio.children).map(rect)
      : [];
    const categoryRoot = document.querySelector('[aria-label="Design categories"]')?.closest(".tabs");
    return {
      overflowX: document.documentElement.scrollWidth - window.innerWidth,
      scrollHeight: document.documentElement.scrollHeight,
      sections,
      buttons,
      studioChildren,
      categoryOrientation: categoryRoot?.getAttribute("data-orientation") ?? null,
      categoryTabs: categoryRoot?.querySelectorAll('[role="tab"]').length ?? 0,
    };
  });

  await page.screenshot({ path: resolve(OUT, `layout-diagnose-w${width}.png`), fullPage: false });
  const summary = {
    width,
    overflowX: data.overflowX,
    scrollHeight: data.scrollHeight,
    categoryOrientation: data.categoryOrientation,
    categoryTabs: data.categoryTabs,
    sections: data.sections,
    studioChildren: data.studioChildren,
    buttons: data.buttons.filter((b) => b.aria.toLowerCase().includes("tab") || b.cls.includes("chip")).slice(0, 30),
    errors,
  };
  all.push(summary);
  console.log(`${width}: overflow=${data.overflowX} sections=${data.sections.length} studioChildren=${data.studioChildren.length} category=${data.categoryOrientation}/${data.categoryTabs} errors=${errors.length}`);
  await context.close();
}

writeFileSync(resolve(OUT, "layout-diagnose.json"), `${JSON.stringify(all, null, 2)}\n`, "utf8");
await browser.close();
