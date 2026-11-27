import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  isPageGrantKey,
  PAGE_ACCESS_ACTIONS,
  PAGE_ACCESS_SUBJECT_TYPES,
  permissionKeyForPage,
} from "@restaurant-pos/shared";

const webRoot = resolve(process.cwd());

describe("page access vocabulary", () => {
  it("maps the eight columns onto existing permission keys", () => {
    expect(PAGE_ACCESS_ACTIONS).toEqual([
      "view", "create", "edit", "delete", "approve", "assign", "revoke", "export",
    ]);
    expect(permissionKeyForPage("orders", "view")).toBe("orders.view");
    expect(permissionKeyForPage("orders", "create")).toBe("orders.create");
    expect(permissionKeyForPage("orders", "edit")).toBe("orders.update");
    expect(permissionKeyForPage("orders", "delete")).toBe("orders.cancel");
    expect(permissionKeyForPage("orders", "approve")).toBe("approvals.manage");
    expect(permissionKeyForPage("orders", "assign")).toBe("access.assign");
    expect(permissionKeyForPage("orders", "revoke")).toBe("access.revoke");
    expect(permissionKeyForPage("orders", "export")).toBe("access.export");
    expect(permissionKeyForPage("reports", "export")).toBe("reports.export");
  });

  it("uses branch as the department/team subject and rejects unrelated keys", () => {
    expect(PAGE_ACCESS_SUBJECT_TYPES).toEqual(["USER", "ROLE", "BRANCH"]);
    expect(isPageGrantKey("orders", "orders.view")).toBe(true);
    expect(isPageGrantKey("orders", "access.assign")).toBe(true);
    expect(isPageGrantKey("orders", "roles.view")).toBe(false);
    expect(isPageGrantKey("unknown", "orders.view")).toBe(false);
  });
});

describe("page access management surface", () => {
  const adminPage = readFileSync(
    resolve(webRoot, "src/app/[locale]/(app)/admin/page.tsx"),
    "utf8",
  );
  const matrix = readFileSync(
    resolve(webRoot, "src/components/admin/PageAccessMatrix.tsx"),
    "utf8",
  );

  it("exposes a permissions tab from the existing role page", () => {
    expect(adminPage).toContain('value="page-access"');
    expect(adminPage).toContain("<PageAccessMatrix />");
    expect(adminPage).toContain('"#permissions"');
  });

  it("uses the shared matrix design system with a sticky first column", () => {
    expect(matrix).toContain("overflow-x-auto");
    expect(matrix).toContain("sticky left-0");
    expect(matrix).toContain('data-state={state}');
    expect(matrix).toContain("<ConfirmationDialog");
    expect(matrix).toContain("/page-access");
    expect(matrix).toContain('queryKeys.auth.me()');
  });
});
