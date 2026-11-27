// Functional evidence for the cart's Save order and Save & print actions.
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const OUT = "qa/pos-redesign/evidence/cart-save-print";
mkdirSync(OUT, { recursive: true });
const BASE = process.env.QA_BASE_URL || "http://127.0.0.1:3000";

const browser = await chromium.launch({ channel: "chrome", headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "en-US" });
const page = await context.newPage();
const consoleErrors = [];
page.on("console", (message) => {
  if (message.type() === "error") consoleErrors.push(message.text());
});
page.on("pageerror", (error) => consoleErrors.push(error.message));

const lineCount = () =>
  page.locator('[role="region"][aria-label="Current order"] article').count();
async function openHeldSheet() {
  const trigger = page.locator('button[data-pos-held-orders]').first();
  await trigger.click();
  await page.locator('section[aria-label="Held orders"]').waitFor({ state: "visible", timeout: 10000 });
}
const heldCount = async () => {
  await openHeldSheet();
  const count = await page.locator('section[aria-label="Held orders"] li').count();
  await page.keyboard.press("Escape").catch(() => undefined);
  return count;
};

const result = { steps: [], consoleErrors };
try {
  await page.goto(`${BASE}/en/login`, { waitUntil: "domcontentloaded" });
  await page.locator('input[name="identifier"], input[name="email"], input[type="email"]').first().fill("admin@pos.com");
  await page.locator('input[type="password"]').first().fill("password123");
  await page.locator('button[type="submit"]').first().click();
  await page.waitForFunction(() => !location.pathname.includes("/login"), undefined, { timeout: 30000 });
  await page.goto(`${BASE}/en/pos`, { waitUntil: "domcontentloaded" });

  const tile = page.locator('.pos-tile[data-pos-action="quick-add"]:not([disabled])').first();
  await tile.waitFor({ state: "visible", timeout: 20000 });
  const itemName = (await tile.getAttribute("aria-label"))?.split(",")[0] ?? "item";
  await tile.click();
  await page.waitForTimeout(250);
  result.steps.push({ step: "added", cartLines: await lineCount(), itemName });

  await page.locator('button:has-text("Save order")').first().click();
  await page.waitForFunction(() =>
    document.querySelectorAll('[role="region"][aria-label="Current order"] article').length === 0,
    undefined,
    { timeout: 10000 },
  );
  await openHeldSheet();
  const heldAfterSave = await page.locator('section[aria-label="Held orders"] li').count();
  const heldText = await page.locator('section[aria-label="Held orders"]').innerText();
  await page.keyboard.press("Escape").catch(() => undefined);
  result.steps.push({
    step: "save-order",
    cartLines: await lineCount(),
    heldDrafts: heldAfterSave,
    draftHasItem: heldText.includes(itemName),
  });
  await page.screenshot({ path: `${OUT}/after-save.png`, fullPage: false });

  await tile.click();
  await page.waitForTimeout(250);
  const popupPromise = page.waitForEvent("popup", { timeout: 15000 });
  await page.locator('button:has-text("Save & print")').first().click();
  const popup = await popupPromise;
  await popup.waitForLoadState("domcontentloaded").catch(() => undefined);
  const printTitle = await popup.title();
  const printBody = await popup.evaluate(() => document.body.innerText ?? "").catch(() => "");
  await popup.close();
  await page.waitForFunction(() =>
    document.querySelectorAll('[role="region"][aria-label="Current order"] article').length === 0,
    undefined,
    { timeout: 10000 },
  );
  result.steps.push({
    step: "save-and-print",
    cartLines: await lineCount(),
    heldDrafts: await heldCount(),
    printTitle,
    printHasKot: /KOT/i.test(printBody),
    printHasItem: printBody.includes(itemName),
  });
  await page.screenshot({ path: `${OUT}/after-save-print.png`, fullPage: false });

  const [added, save, savePrint] = result.steps;
  result.passed =
    added.cartLines === 1 &&
    save.cartLines === 0 && save.heldDrafts === 1 && save.draftHasItem &&
    savePrint.cartLines === 0 && savePrint.heldDrafts >= 2 &&
    savePrint.printHasKot && savePrint.printHasItem &&
    consoleErrors.length === 0;
} catch (error) {
  result.error = String(error);
  result.passed = false;
} finally {
  await context.close();
  await browser.close();
}

writeFileSync(`${OUT}/verify.json`, `${JSON.stringify(result, null, 2)}\n`, "utf8");
console.log(JSON.stringify(result, null, 2));
if (!result.passed) process.exitCode = 1;
