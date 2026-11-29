export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export interface ApiParameter {
  name: string;
  location: "path" | "query" | "header";
  required: boolean;
  example?: unknown;
}

export interface ApiEndpoint {
  id: string;
  method: HttpMethod;
  path: string;
  group: string;
  summary: string;
  parameters: ApiParameter[];
  hasBody: boolean;
  safe: boolean;
}

interface SwaggerOperation {
  summary?: string;
  tags?: string[];
  parameters?: Array<{
    name?: string;
    in?: string;
    required?: boolean;
    example?: unknown;
    schema?: { example?: unknown };
  }>;
  requestBody?: unknown;
}

interface SwaggerSpec {
  paths?: Record<string, Record<string, SwaggerOperation | unknown> | unknown>;
}

const METHODS: HttpMethod[] = ["GET", "POST", "PUT", "PATCH", "DELETE"];

function normalizeParameters(
  operation: SwaggerOperation,
  pathLevel: SwaggerOperation["parameters"],
): ApiParameter[] {
  const raw = [...(pathLevel ?? []), ...(operation.parameters ?? [])];
  const seen = new Set<string>();
  return raw.flatMap((parameter) => {
    if (!parameter?.name || !parameter.in) return [];
    const location = parameter.in === "path" || parameter.in === "query" || parameter.in === "header"
      ? parameter.in
      : null;
    if (!location || seen.has(`${location}:${parameter.name}`)) return [];
    seen.add(`${location}:${parameter.name}`);
    return [{
      name: parameter.name,
      location,
      required: Boolean(parameter.required),
      ...(parameter.example !== undefined ? { example: parameter.example } : {}),
      ...(parameter.schema?.example !== undefined ? { example: parameter.schema.example } : {}),
    }];
  });
}

/**
 * NestJS does not always emit Swagger parameter metadata for @Param decorators.
 * Infer path placeholders from the path itself so the runner never sends a
 * literal `{id}`.
 */
function inferPathParameters(path: string): ApiParameter[] {
  const names = [...path.matchAll(/\{([^}]+)\}/g)].map((match) => match[1]);
  return [...new Set(names)].map((name) => ({
    name,
    location: "path",
    required: true,
  }));
}

function mergeParameters(
  documented: ApiParameter[],
  path: string,
): ApiParameter[] {
  const merged = [...documented];
  const known = new Set(merged.map((parameter) => `${parameter.location}:${parameter.name}`));
  for (const parameter of inferPathParameters(path)) {
    const key = `${parameter.location}:${parameter.name}`;
    if (!known.has(key)) {
      merged.push(parameter);
      known.add(key);
    }
  }
  return merged;
}

function groupFor(path: string, tags: string[]): string {
  if (tags.length) return tags[0];
  return path.split("/").filter(Boolean)[0] ?? "other";
}

/** Flatten a Swagger paths object into a list the API runner can execute. */
export function endpointsFromSpec(spec: SwaggerSpec): ApiEndpoint[] {
  const endpoints: ApiEndpoint[] = [];
  for (const [path, pathItem] of Object.entries(spec.paths ?? {})) {
    if (!pathItem || typeof pathItem !== "object") continue;
    const operations = pathItem as Record<string, unknown>;
    const pathLevel = (operations.parameters ?? []) as SwaggerOperation["parameters"];
    for (const method of METHODS) {
      const value = operations[method.toLowerCase()];
      if (!value || typeof value !== "object") continue;
      const operation = value as SwaggerOperation;
      endpoints.push({
        id: `${method} ${path}`,
        method,
        path,
        group: groupFor(path, operation.tags ?? []),
        summary: operation.summary?.trim() || `${method} ${path}`,
        parameters: mergeParameters(normalizeParameters(operation, pathLevel), path),
        hasBody: Boolean(operation.requestBody),
        safe: method === "GET",
      });
    }
  }
  return endpoints.sort((a, b) => a.path.localeCompare(b.path) || a.method.localeCompare(b.method));
}

/** Default values for required path parameters so read-all runs can still reach endpoints. */
export function defaultParameterValues(endpoint: ApiEndpoint): Record<string, string> {
  const values: Record<string, string> = {};
  for (const parameter of endpoint.parameters) {
    if (parameter.location !== "path") continue;
    const example = parameter.example;
    values[parameter.name] =
      typeof example === "string" || typeof example === "number" ? String(example) : "1";
  }
  return values;
}

/** Substitute path parameters and append query parameters to a Swagger path. */
export function buildRequestUrl(endpoint: ApiEndpoint, values: Record<string, string>): string {
  let url = endpoint.path;
  for (const parameter of endpoint.parameters) {
    if (parameter.location !== "path") continue;
    const value = values[parameter.name] ?? "";
    url = url.replace(`{${parameter.name}}`, encodeURIComponent(value));
  }
  const query = new URLSearchParams();
  for (const parameter of endpoint.parameters) {
    if (parameter.location !== "query") continue;
    const value = values[parameter.name]?.trim();
    if (value) query.set(parameter.name, value);
  }
  const suffix = query.toString();
  return suffix ? `${url}?${suffix}` : url;
}

/** Used when the backend Swagger document is unavailable (for example, while it is stopped). */
export const FALLBACK_ENDPOINTS: ApiEndpoint[] = [
  { id: "GET /api/health", method: "GET", path: "/api/health", group: "health", summary: "Health check", parameters: [], hasBody: false, safe: true },
  { id: "GET /api/auth/me", method: "GET", path: "/api/auth/me", group: "auth", summary: "Current user", parameters: [], hasBody: false, safe: true },
  { id: "GET /api/users", method: "GET", path: "/api/users", group: "users", summary: "List staff", parameters: [], hasBody: false, safe: true },
  { id: "GET /api/users/roles", method: "GET", path: "/api/users/roles", group: "users", summary: "List roles", parameters: [], hasBody: false, safe: true },
  { id: "GET /api/roles", method: "GET", path: "/api/roles", group: "roles", summary: "List roles and permissions", parameters: [], hasBody: false, safe: true },
  { id: "GET /api/permissions", method: "GET", path: "/api/permissions", group: "roles", summary: "List permissions", parameters: [], hasBody: false, safe: true },
  { id: "GET /api/branches", method: "GET", path: "/api/branches", group: "branches", summary: "List branches", parameters: [], hasBody: false, safe: true },
  { id: "GET /api/categories", method: "GET", path: "/api/categories", group: "menu", summary: "List categories", parameters: [], hasBody: false, safe: true },
  { id: "GET /api/menu-items", method: "GET", path: "/api/menu-items", group: "menu", summary: "List menu items", parameters: [], hasBody: false, safe: true },
  { id: "GET /api/orders", method: "GET", path: "/api/orders", group: "orders", summary: "List orders", parameters: [], hasBody: false, safe: true },
  { id: "GET /api/kitchen/tickets", method: "GET", path: "/api/kitchen/tickets", group: "kitchen", summary: "Kitchen tickets", parameters: [], hasBody: false, safe: true },
  { id: "GET /api/payments/order/:orderId", method: "GET", path: "/api/payments/order/{orderId}", group: "payments", summary: "Payments for an order", parameters: [{ name: "orderId", location: "path", required: true, example: "1" }], hasBody: false, safe: true },
  { id: "GET /api/ingredients", method: "GET", path: "/api/ingredients", group: "inventory", summary: "List ingredients", parameters: [], hasBody: false, safe: true },
  { id: "GET /api/ingredients/inventory", method: "GET", path: "/api/ingredients/inventory", group: "inventory", summary: "Inventory levels", parameters: [], hasBody: false, safe: true },
  { id: "GET /api/customers", method: "GET", path: "/api/customers", group: "customers", summary: "List customers", parameters: [], hasBody: false, safe: true },
  { id: "GET /api/reports/dashboard", method: "GET", path: "/api/reports/dashboard", group: "reports", summary: "Dashboard metrics", parameters: [], hasBody: false, safe: true },
  { id: "GET /api/reports/sales", method: "GET", path: "/api/reports/sales", group: "reports", summary: "Sales report", parameters: [], hasBody: false, safe: true },
  { id: "GET /api/floors", method: "GET", path: "/api/floors", group: "tables", summary: "List floors", parameters: [], hasBody: false, safe: true },
  { id: "GET /api/reservations", method: "GET", path: "/api/reservations", group: "tables", summary: "List reservations", parameters: [], hasBody: false, safe: true },
  { id: "GET /api/audit", method: "GET", path: "/api/audit", group: "audit", summary: "Audit log", parameters: [], hasBody: false, safe: true },
];

/** Catalog keys for the fallback summaries, so the API tester reads in the active UI language. */
export const FALLBACK_SUMMARY_KEYS: Record<string, string> = {
  "GET /api/health": "apiCatalog.summaries.health",
  "GET /api/auth/me": "apiCatalog.summaries.authMe",
  "GET /api/users": "apiCatalog.summaries.users",
  "GET /api/users/roles": "apiCatalog.summaries.userRoles",
  "GET /api/roles": "apiCatalog.summaries.roles",
  "GET /api/permissions": "apiCatalog.summaries.permissions",
  "GET /api/branches": "apiCatalog.summaries.branches",
  "GET /api/categories": "apiCatalog.summaries.categories",
  "GET /api/menu-items": "apiCatalog.summaries.menuItems",
  "GET /api/orders": "apiCatalog.summaries.orders",
  "GET /api/kitchen/tickets": "apiCatalog.summaries.kitchenTickets",
  "GET /api/payments/order/:orderId": "apiCatalog.summaries.orderPayments",
  "GET /api/ingredients": "apiCatalog.summaries.ingredients",
  "GET /api/ingredients/inventory": "apiCatalog.summaries.inventory",
  "GET /api/customers": "apiCatalog.summaries.customers",
  "GET /api/reports/dashboard": "apiCatalog.summaries.dashboard",
  "GET /api/reports/sales": "apiCatalog.summaries.sales",
  "GET /api/floors": "apiCatalog.summaries.floors",
  "GET /api/reservations": "apiCatalog.summaries.reservations",
  "GET /api/audit": "apiCatalog.summaries.audit",
};
