import { readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { routePath } from "../src/routes";

const appDir = path.resolve(__dirname, "../../web/src/app/[locale]");

function pageFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) return pageFiles(full);
    return entry.name === "page.tsx" ? [full] : [];
  });
}

describe("bundled offline pages", () => {
  const files = pageFiles(appDir);
  const routes = files.map((file) => routePath(file.replace(/\\/g, "/")));

  it("bundles every real screen from the shared Next.js app", () => {
    expect(files.length).toBeGreaterThanOrEqual(35);
    expect(routes.filter(Boolean).length).toBeGreaterThanOrEqual(34);
  });

  it("maps only the async enterprise page to the native workspace", () => {
    const excluded = files.filter((file, index) => routes[index] === null);
    expect(excluded).toHaveLength(1);
    expect(excluded[0].replace(/\\/g, "/")).toContain("enterprise/[key]");
  });

  it("keeps the critical POS and offline screens", () => {
    const mapped = new Set(routes.filter(Boolean));
    for (const route of ["/", "/login", "/pos", "/orders", "/kitchen", "/inventory", "/tables", "/settings"]) {
      expect(mapped.has(route)).toBe(true);
    }
  });
});
