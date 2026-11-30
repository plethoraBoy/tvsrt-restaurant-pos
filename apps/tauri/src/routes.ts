/** Converts an App Router page path into the in-app path used by the Tauri router. */
export function routePath(file: string): string | null {
  const relative = file.split("/app/[locale]/")[1];
  if (!relative) return null;
  const withoutGroup = relative.replace(/^\(app\)\//, "");
  if (withoutGroup === "page.tsx") return "/";
  if (!withoutGroup.endsWith("/page.tsx")) return null;
  let path = withoutGroup.slice(0, -"/page.tsx".length);
  if (path.includes("[key]")) return null;
  if (path === "dashboard") path = "";
  if (path === "theme-builder") path = "theme-designer";
  return path ? `/${path}` : "/";
}

export function routeRegex(path: string): RegExp {
  const escaped = path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\\\[([^\\\]]+)\\\]/g, "([^/]+)");
  return new RegExp(`^${escaped}/?$`);
}
