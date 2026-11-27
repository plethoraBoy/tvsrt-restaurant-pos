import { expect, test } from "@playwright/test";

const webBaseUrl = process.env.POS_WEB_BASE_URL;
const apiBaseUrl = process.env.POS_E2E_BASE_URL ?? webBaseUrl;
const locale = process.env.POS_E2E_LOCALE ?? "en";
const email = process.env.POS_E2E_EMAIL ?? "admin@pos.com";
const password = process.env.POS_E2E_PASSWORD ?? "password123";

const describeOffline = webBaseUrl ? test.describe : test.describe.skip;
const trim = (value: string) => value.replace(/\/$/, "");

interface OutboxRow {
  id: string;
  status: string;
  attempts: number;
  idempotencyKey: string;
}

async function readOutbox(page: import("@playwright/test").Page): Promise<OutboxRow[]> {
  return page.evaluate(async () => {
    const open = indexedDB.open("pos-offline-queue");
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    try {
      const tx = db.transaction("operations", "readonly");
      const request = tx.objectStore("operations").getAll();
      const rows = await new Promise<Record<string, unknown>[]>((resolve, reject) => {
        request.onsuccess = () => resolve(request.result as Record<string, unknown>[]);
        request.onerror = () => reject(request.error);
      });
      return rows.map((row) => ({
        id: String(row.id),
        status: String(row.status),
        attempts: Number(row.attempts),
        idempotencyKey: String(row.idempotencyKey),
      }));
    } finally {
      db.close();
    }
  });
}

async function login(page: import("@playwright/test").Page): Promise<string> {
  // Wait for hydration: on later tabs in the same context the login form can
  // remount once the remembered-session store settles, clearing early fills.
  await page.goto(`${trim(webBaseUrl!)}/${locale}/login`, { waitUntil: "networkidle" });
  await page.locator('input[name="identifier"]').first().fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(`**/${locale}`, { timeout: 20_000 });
  const response = await page.request.post(`${trim(apiBaseUrl!)}/api/auth/login`, {
    data: { identifier: email, password },
  });
  expect(response.ok()).toBeTruthy();
  const token = ((await response.json()) as { accessToken?: string }).accessToken;
  expect(token).toBeTruthy();
  return token!;
}

async function orderCount(token: string): Promise<number> {
  const response = await fetch(`${trim(apiBaseUrl!)}/api/orders`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(response.ok).toBeTruthy();
  const rows = (await response.json()) as unknown[];
  return rows.length;
}

describeOffline("offline POS workflow", () => {
  test("queues an order offline and syncs it exactly once after reconnect", async ({ page }) => {
    const token = await login(page);
    const before = await orderCount(token);

    // Tokens are memory-only, so navigate inside the SPA rather than reloading.
    await page.getByRole("link", { name: /POS Terminal/ }).first().click();
    await page.waitForURL(`**/${locale}/pos`, { timeout: 20_000 });
    const cart = page.getByRole("complementary", { name: "Current order" });
    const tile = page.locator('.pos-tile[data-pos-action="quick-add"]:not([disabled])').first();
    await expect(tile).toBeVisible({ timeout: 20_000 });
    await tile.click();
    const dialog = page.getByRole("dialog");
    const hasDialog = await dialog
      .waitFor({ state: "visible", timeout: 1_500 })
      .then(() => true, () => false);
    if (hasDialog) {
      for (const group of await dialog.locator("fieldset").all()) {
        const checkbox = group.locator('input[type="checkbox"]:not([disabled])').first();
        if (await checkbox.count()) await checkbox.check({ force: true });
      }
      await dialog.getByRole("button", { name: /Add item/ }).click();
      await expect(dialog).toBeHidden({ timeout: 10_000 });
    }
    await expect(cart.locator("article").first()).toBeVisible();

    // Simulate a failed request deterministically: abort the POST and report
    // navigator.onLine === false so the POS onError path enqueues the draft.
    await page.route("**/api/orders", (route) => route.abort("failed"));
    await page.evaluate(() => {
      Object.defineProperty(navigator, "onLine", { configurable: true, get: () => false });
    });
    await page.getByRole("button", { name: /Place order/ }).click();
    await expect(cart.locator("article")).toHaveCount(0, { timeout: 15_000 });

    const queued = await readOutbox(page);
    const pending = queued.filter((row) => row.status === "pending");
    expect(pending.length).toBeGreaterThan(0);
    const key = pending[0]?.idempotencyKey;
    expect(key).toBeTruthy();

    await page.evaluate(() => {
      Object.defineProperty(navigator, "onLine", { configurable: true, get: () => true });
      window.dispatchEvent(new Event("online"));
    });
    await page.unroute("**/api/orders");
    await expect
      .poll(async () => (await readOutbox(page)).find((row) => row.idempotencyKey === key)?.status, {
        timeout: 30_000,
      })
      .toBe("synced");

    await expect.poll(async () => orderCount(token), { timeout: 20_000 }).toBe(before + 1);
    await page.waitForTimeout(2_000);
    expect(await orderCount(token)).toBe(before + 1);
  });

  test("double-submitting places exactly one order", async ({ page }) => {
    const token = await login(page);
    const before = await orderCount(token);
    await page.getByRole("link", { name: /POS Terminal/ }).first().click();
    await page.waitForURL(`**/${locale}/pos`, { timeout: 20_000 });

    const tile = page.locator('.pos-tile[data-pos-action="quick-add"]:not([disabled])').first();
    await expect(tile).toBeVisible({ timeout: 20_000 });
    await tile.click();
    const dialog = page.getByRole("dialog");
    const hasDialog = await dialog
      .waitFor({ state: "visible", timeout: 1_500 })
      .then(() => true, () => false);
    if (hasDialog) {
      for (const group of await dialog.locator("fieldset").all()) {
        const checkbox = group.locator('input[type="checkbox"]:not([disabled])').first();
        if (await checkbox.count()) await checkbox.check({ force: true });
      }
      await dialog.getByRole("button", { name: /Add item/ }).click();
      await expect(dialog).toBeHidden({ timeout: 10_000 });
    }

    const statuses: number[] = [];
    page.on("response", (response) => {
      if (
        response.url().includes("/api/orders") &&
        response.request().method() === "POST"
      ) {
        statuses.push(response.status());
      }
    });

    await page.evaluate(() => {
      const button = Array.from(document.querySelectorAll("button")).find((candidate) =>
        candidate.textContent?.includes("Place order"),
      );
      button?.click();
      button?.click();
    });

    await expect.poll(() => statuses.length, { timeout: 20_000 }).toBe(1);
    expect(statuses[0]).toBe(201);
    await expect.poll(async () => orderCount(token), { timeout: 20_000 }).toBe(before + 1);
  });

  test("two tabs queue offline and sync without duplicates", async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    try {
      const token = await login(await context.newPage());
      const before = await orderCount(token);
      const pages = [await context.newPage(), await context.newPage()];
      const firstPage = pages[0];
      if (!firstPage) throw new Error("failed to create the first POS page");

      for (const page of pages) {
        await login(page);
        await page.getByRole("link", { name: /POS Terminal/ }).first().click();
        await page.waitForURL(`**/${locale}/pos`, { timeout: 20_000 });
        const tile = page.locator('.pos-tile[data-pos-action="quick-add"]:not([disabled])').first();
        await expect(tile).toBeVisible({ timeout: 20_000 });
        await tile.click();
        const dialog = page.getByRole("dialog");
        const hasDialog = await dialog
          .waitFor({ state: "visible", timeout: 1_500 })
          .then(() => true, () => false);
        if (hasDialog) {
          for (const group of await dialog.locator("fieldset").all()) {
            const checkbox = group.locator('input[type="checkbox"]:not([disabled])').first();
            if (await checkbox.count()) await checkbox.check({ force: true });
          }
          await dialog.getByRole("button", { name: /Add item/ }).click();
          await expect(dialog).toBeHidden({ timeout: 10_000 });
        }
      }

      for (const page of pages) {
        await page.route("**/api/orders", (route) => route.abort("failed"));
        await page.evaluate(() => {
          Object.defineProperty(navigator, "onLine", { configurable: true, get: () => false });
        });
        await page.getByRole("button", { name: /Place order/ }).click();
        await expect(
          page.getByRole("complementary", { name: "Current order" }).locator("article"),
        ).toHaveCount(0, { timeout: 15_000 });
      }

      const queued = await readOutbox(firstPage);
      expect(queued.filter((row) => row.status === "pending").length).toBe(2);

      for (const page of pages) {
        await page.evaluate(() => {
          Object.defineProperty(navigator, "onLine", { configurable: true, get: () => true });
          window.dispatchEvent(new Event("online"));
        });
        await page.unroute("**/api/orders");
      }

      await expect
        .poll(async () => (await readOutbox(firstPage)).filter((row) => row.status === "synced").length, {
          timeout: 30_000,
        })
        .toBe(2);
      await expect.poll(async () => orderCount(token), { timeout: 20_000 }).toBe(before + 2);
      await firstPage.waitForTimeout(2_000);
      expect(await orderCount(token)).toBe(before + 2);
    } finally {
      await context.close();
    }
  });
});
