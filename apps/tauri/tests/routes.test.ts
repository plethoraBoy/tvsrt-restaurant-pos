import { describe, expect, it } from "vitest";
import { routePath, routeRegex } from "../src/routes";

describe("Tauri router mapping", () => {
  it("maps the root page and locale groups", () => {
    expect(routePath("../../web/src/app/[locale]/(app)/page.tsx")).toBe("/");
    expect(routePath("../../web/src/app/[locale]/login/page.tsx")).toBe("/login");
    expect(routePath("../../web/src/app/[locale]/(app)/pos/page.tsx")).toBe("/pos");
  });

  it("keeps the theme-builder alias on its real screen", () => {
    expect(routePath("../../web/src/app/[locale]/(app)/theme-builder/page.tsx")).toBe("/theme-designer");
  });

  it("excludes the async enterprise page handled by the Tauri workspace", () => {
    expect(routePath("../../web/src/app/[locale]/(app)/enterprise/[key]/page.tsx")).toBeNull();
  });

  it("matches exact app paths with an optional trailing slash", () => {
    expect(routeRegex("/pos").test("/pos")).toBe(true);
    expect(routeRegex("/pos").test("/pos/")).toBe(true);
    expect(routeRegex("/pos").test("/pos-tail")).toBe(false);
  });
});
