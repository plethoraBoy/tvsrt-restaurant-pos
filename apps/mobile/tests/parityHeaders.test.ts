import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relative: string) => fs.readFileSync(path.join(root, relative), "utf8");

const PORTED_MODULES = [
  "src/features/kitchen/hooks.ts",
  "src/features/tables/hooks.ts",
  "src/features/inventory/hooks.ts",
  "src/features/customers/hooks.ts",
  "src/features/sell/cart.ts",
  "src/features/checkout/CheckoutScreen.tsx",
  "src/features/offline/queue.ts",
  "src/features/offline/worker.ts",
  "src/lib/api/orders.ts",
  "src/lib/api/payments.ts",
  "src/lib/money.ts",
  "src/lib/paymentAmount.ts",
  "src/lib/paymentIdempotency.ts",
] as const;

describe("ported logic source headers", () => {
  it("names the web or shared source for every mirrored module", () => {
    for (const file of PORTED_MODULES) {
      const head = read(file).slice(0, 400);
      expect(head, file).toMatch(/Source:|Ported/);
      expect(head, file).toMatch(/apps\/web\/src|packages\//);
    }
  });
});
