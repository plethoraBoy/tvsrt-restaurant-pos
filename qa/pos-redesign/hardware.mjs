// Verifies that POS printer status and native printing follow the real bridge.
// Usage: node qa/pos-redesign/hardware.mjs --phase=after
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const phaseArg = process.argv.find((arg) => arg.startsWith("--phase="));
const phase = phaseArg ? phaseArg.split("=")[1] : "after";
const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(HERE, "evidence", phase);
mkdirSync(OUT, { recursive: true });
const BASE = process.env.QA_BASE_URL || "http://127.0.0.1:3000";

const FAKE_CHECKOUT = {
  order: {
    id: "qa-native-order",
    orderNumber: "ORD-QA",
    subtotal: "320.00",
    tax: "16.00",
    total: "336.00",
  },
  ticket: {
    orderNumber: "ORD-QA",
    orderType: "COUNTER",
    lines: [
      {
        key: "qa-line",
        menuItemId: "qa-item",
        name: "Butter Chicken",
        nameTa: null,
        addonIds: [],
        addonNames: [],
        unitPriceMinor: 32000,
        addonTotalMinor: 0,
        quantity: 1,
        isVeg: false,
        taxRule: { cgstRate: 9, sgstRate: 9, igstRate: 18, mode: "EXCLUSIVE", interState: false },
      },
    ],
  },
};

function installBridge(config) {
  const state = { ...config };
  window.__hardwareCalls = [];
  const bridge = {
    getStatus: async () => state.status,
    onStatus: (listener) => {
      window.__hardwareListener = listener;
      return () => {
        window.__hardwareListener = null;
      };
    },
    printReceipt: async (request) => {
      window.__hardwareCalls.push({ method: "printReceipt", request });
      return state.status;
    },
    printKitchenTicket: async (request) => {
      window.__hardwareCalls.push({ method: "printKitchenTicket", request });
      return state.status;
    },
  };
  Object.defineProperty(window, "posDesktop", { value: { hardware: bridge }, configurable: true });
}

async function login(page) {
  await page.goto(`${BASE}/en/login`, { waitUntil: "domcontentloaded" });
  await page.locator('input[name="identifier"], input[name="email"], input[type="email"]').first().fill("admin@pos.com");
  await page.locator('input[type="password"]').first().fill("password123");
  await page.locator('button[type="submit"]').first().click();
  await page.waitForFunction(() => !location.pathname.includes("/login"), undefined, { timeout: 30000 });
}

async function openPos(page) {
  await page.goto(`${BASE}/en/pos`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector('[data-pos-printer-status]', { timeout: 15000 });
  await page.waitForTimeout(250);
}

async function readRendered(page) {
  return page.evaluate(() => {
    const status = document.querySelector("[data-pos-printer-status]");
    const text = (document.body.textContent || "").replace(/\s+/g, " ").trim();
    return {
      printerStatus: status?.getAttribute("data-pos-printer-status") ?? null,
      printerLabel: status?.textContent?.replace(/\s+/g, " ").trim() ?? null,
      onlineWords: (text.match(/\bonline\b/gi) ?? []).length,
      offlineWords: (text.match(/\boffline\b/gi) ?? []).length,
      notDetected: /Not detected/i.test(text),
      calls: window.__hardwareCalls ?? [],
    };
  });
}

const browser = await chromium.launch({ headless: true });
const result = { phase, generatedAt: new Date().toISOString(), scenarios: {} };
try {
  // 1. Plain browser: never fabricate printer status.
  {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    await login(page);
    await openPos(page);
    result.scenarios.noBridge = await readRendered(page);
    result.scenarios.noBridge.bridgePresent = await page.evaluate(
      () => Boolean(window.posDesktop?.hardware),
    );
    await context.close();
  }

  // 2. Real bridge reports a ready receipt printer.
  {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await context.addInitScript(installBridge, {
      status: {
        overall: "ready",
        components: [
          {
            id: "receipt",
            kind: "receipt-printer",
            state: "ready",
            message: "USB printer ready",
            lastCheckedAt: "2026-11-23T07:00:00Z",
          },
        ],
      },
    });
    const page = await context.newPage();
    await login(page);
    await openPos(page);
    result.scenarios.ready = await readRendered(page);
    await context.close();
  }

  // 3. Real bridge reports an unavailable printer.
  {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await context.addInitScript(installBridge, {
      status: {
        overall: "unavailable",
        components: [
          {
            id: "receipt",
            kind: "receipt-printer",
            state: "unavailable",
            message: "No printer detected",
            lastCheckedAt: "2026-11-23T07:00:00Z",
          },
        ],
      },
    });
    const page = await context.newPage();
    await login(page);
    await openPos(page);
    result.scenarios.offline = await readRendered(page);
    await context.close();
  }

  // 4. onStatus event must move the indicator without a reload.
  {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await context.addInitScript(installBridge, {
      status: {
        overall: "ready",
        components: [
          {
            id: "receipt",
            kind: "receipt-printer",
            state: "ready",
            lastCheckedAt: "2026-11-23T07:00:00Z",
          },
        ],
      },
    });
    const page = await context.newPage();
    await login(page);
    await openPos(page);
    result.scenarios.eventBefore = await readRendered(page);
    await page.evaluate(() => {
      window.__hardwareListener?.({
        overall: "error",
        components: [
          {
            id: "receipt",
            kind: "receipt-printer",
            state: "error",
            message: "Paper jam",
            lastCheckedAt: "2026-11-23T07:01:00Z",
          },
        ],
      });
    });
    await page.waitForTimeout(150);
    result.scenarios.eventAfter = await readRendered(page);
    await context.close();
  }

  // 5. Native print calls use the bridge and carry authoritative order data.
  {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await context.addInitScript(installBridge, {
      status: {
        overall: "ready",
        components: [
          {
            id: "receipt",
            kind: "receipt-printer",
            state: "ready",
            lastCheckedAt: "2026-11-23T07:00:00Z",
          },
        ],
      },
    });
    await context.addInitScript((checkout) => {
      sessionStorage.setItem("pos_last_checkout_v2", JSON.stringify(checkout));
    }, FAKE_CHECKOUT);
    const page = await context.newPage();
    await login(page);
    await page.route("**/invoices/order/*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          id: "qa-invoice",
          order: { subtotal: "320.00", tax: "16.00", total: "336.00" },
        }),
      });
    });
    await page.route("**/invoices/*/receipt*", async (route) => {
      await route.fulfill({ status: 200, contentType: "text/plain", body: "SKY VIEW RECEIPT" });
    });
    await openPos(page);
    await page.getByRole("button", { name: "Print kitchen ticket (KOT)" }).click();
    await page.getByRole("button", { name: "Print receipt" }).click();
    await page.waitForTimeout(300);
    result.scenarios.printing = await readRendered(page);
    result.scenarios.printing.callMethods = result.scenarios.printing.calls.map((call) => call.method);
    await context.close();
  }
} finally {
  await browser.close().catch(() => {});
}

const ready = result.scenarios.ready;
const offline = result.scenarios.offline;
result.passed =
  result.scenarios.noBridge.bridgePresent === false &&
  result.scenarios.noBridge.printerStatus === "unavailable" &&
  ready.printerStatus === "online" &&
  /online/i.test(ready.printerLabel) &&
  offline.printerStatus === "offline" &&
  /offline/i.test(offline.printerLabel) &&
  result.scenarios.eventAfter.printerStatus === "offline" &&
  result.scenarios.printing.callMethods.includes("printKitchenTicket") &&
  result.scenarios.printing.callMethods.includes("printReceipt");

writeFileSync(resolve(OUT, "hardware.json"), `${JSON.stringify(result, null, 2)}\n`, "utf8");
console.log(JSON.stringify({ passed: result.passed, scenarios: result.scenarios }, null, 2));
