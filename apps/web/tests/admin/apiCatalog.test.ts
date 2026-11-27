import { describe, expect, it } from "vitest";
import { buildRequestUrl, defaultParameterValues, endpointsFromSpec } from "@/lib/apiCatalog";
import { sampleParameterValues, sampleRequestBody, sampleRequestHeaders } from "@/lib/apiSamples";

describe("admin API catalog", () => {
  it("flattens Swagger operations into runnable endpoints", () => {
    const endpoints = endpointsFromSpec({
      paths: {
        "/api/orders/{id}": {
          parameters: [{ name: "id", in: "path", required: true, example: "42" }],
          get: {
            summary: "Get order",
            tags: ["orders"],
          },
          delete: {
            summary: "Delete order",
            tags: ["orders"],
          },
        },
        "/api/roles": {
          post: {
            summary: "Create role",
            tags: ["roles"],
            requestBody: {},
          },
        },
      },
    });

    expect(endpoints).toHaveLength(3);
    expect(endpoints.map((endpoint) => endpoint.id)).toEqual([
      "DELETE /api/orders/{id}",
      "GET /api/orders/{id}",
      "POST /api/roles",
    ]);

    const getOrder = endpoints.find((endpoint) => endpoint.method === "GET");
    expect(getOrder?.group).toBe("orders");
    expect(getOrder?.parameters).toEqual([
      { name: "id", location: "path", required: true, example: "42" },
    ]);
    expect(getOrder?.safe).toBe(true);

    const createRole = endpoints.find((endpoint) => endpoint.method === "POST");
    expect(createRole?.hasBody).toBe(true);
    expect(createRole?.safe).toBe(false);
  });

  it("infers path parameters omitted by Nest Swagger metadata", () => {
    const [endpoint] = endpointsFromSpec({
      paths: {
        "/api/orders/{id}/splits": {
          get: { parameters: [] },
        },
      },
    });

    expect(endpoint.parameters).toEqual([
      { name: "id", location: "path", required: true },
    ]);
    expect(buildRequestUrl(endpoint, { id: "ord-1" })).toBe("/api/orders/ord-1/splits");
  });

  it("maps discovered record IDs to endpoint path parameters", () => {
    const [endpoint] = endpointsFromSpec({
      paths: {
        "/api/invoices/{id}": { get: {} },
        "/api/invoices/order/{orderId}": { get: {} },
      },
    });
    const invoiceById = endpoint;
    const invoiceByOrder = endpointsFromSpec({
      paths: { "/api/invoices/order/{orderId}": { get: {} } },
    })[0];

    expect(sampleParameterValues(invoiceById, { invoiceId: "inv-1", orderId: "ord-1" })).toEqual({ id: "inv-1" });
    expect(sampleParameterValues(invoiceByOrder, { invoiceId: "inv-1", orderId: "ord-1" })).toEqual({
      orderId: "ord-1",
    });
    expect(sampleParameterValues(invoiceById, {})).toEqual({});
  });

  it("uses the right sample IDs for nested and role-related routes", () => {
    const endpoints = endpointsFromSpec({
      paths: {
        "/api/users/attendance/{id}/clock-out": { post: {} },
        "/api/users/shifts/{id}": { put: {} },
        "/api/orders/{id}/splits/{splitId}/settle": { post: {} },
        "/api/roles/{id}": { put: {} },
      },
    });
    const samples = {
      attendanceId: "att-1",
      shiftId: "shift-1",
      splitId: "split-1",
      roleId: "role-1",
      orderId: "ord-1",
    };

    expect(
      sampleParameterValues(endpoints.find((endpoint) => endpoint.path.includes("clock-out"))!, samples),
    ).toEqual({ id: "att-1" });
    expect(sampleParameterValues(endpoints.find((endpoint) => endpoint.path.includes("shifts"))!, samples)).toEqual({
      id: "shift-1",
    });
    expect(sampleParameterValues(endpoints.find((endpoint) => endpoint.path.includes("settle"))!, samples)).toEqual({
      id: "ord-1",
      splitId: "split-1",
    });
    expect(sampleParameterValues(endpoints.find((endpoint) => endpoint.path.startsWith("/api/roles/"))!, samples)).toEqual({
      id: "role-1",
    });
  });

  it("uses safe record IDs for destructive endpoints", () => {
    const endpoints = endpointsFromSpec({
      paths: {
        "/api/floors/{id}": { delete: {} },
        "/api/ingredients/{id}": { delete: {} },
        "/api/roles/{id}": { delete: {}, put: {} },
      },
    });
    const find = (method: string, path: string) =>
      endpoints.find((endpoint) => endpoint.method === method && endpoint.path === path)!;

    expect(
      sampleParameterValues(find("DELETE", "/api/floors/{id}"), {
        floorId: "floor-with-tables",
        deletableFloorId: "empty-floor",
      }),
    ).toEqual({ id: "empty-floor" });
    expect(
      sampleParameterValues(find("DELETE", "/api/ingredients/{id}"), {
        ingredientId: "ingredient-with-stock",
        deletableIngredientId: "unused-ingredient",
      }),
    ).toEqual({ id: "unused-ingredient" });
    expect(
      sampleParameterValues(find("DELETE", "/api/roles/{id}"), {
        roleId: "assigned-role",
        unusedRoleId: "unused-role",
      }),
    ).toEqual({ id: "unused-role" });
    expect(
      sampleParameterValues(find("PUT", "/api/roles/{id}"), {
        roleId: "assigned-role",
        unusedRoleId: "unused-role",
      }),
    ).toEqual({ id: "assigned-role" });
    expect(sampleParameterValues(find("DELETE", "/api/floors/{id}"), {})).toEqual({});
  });

  it("builds valid sample request bodies instead of empty objects", () => {
    const [branch] = endpointsFromSpec({ paths: { "/api/branches": { post: {} } } });
    const [cancel] = endpointsFromSpec({ paths: { "/api/orders/{id}/cancel": { post: {} } } });
    const [payment] = endpointsFromSpec({ paths: { "/api/payments": { post: {} } } });

    const branchBody = sampleRequestBody(branch, { restaurantId: "res-1", runToken: "abc" });
    expect(branchBody).toBeDefined();
    expect(JSON.parse(branchBody!)).toEqual(
      expect.objectContaining({ restaurantId: "res-1", name: expect.any(String), code: expect.any(String) }),
    );
    expect(sampleRequestBody(branch, {})).toBeUndefined();
    expect(sampleRequestBody(cancel, {})).toBe("");
    const [refund] = endpointsFromSpec({ paths: { "/api/payments/refund": { post: {} } } });
    const paymentKey = sampleRequestHeaders(payment, { runToken: "abc" })["Idempotency-Key"];
    const refundKey = sampleRequestHeaders(refund, { runToken: "abc" })["Idempotency-Key"];
    expect(paymentKey).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
    expect(refundKey).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
    expect(refundKey).not.toBe(paymentKey);
    expect(sampleRequestHeaders(payment, { runToken: "abc" })["Idempotency-Key"]).toBe(paymentKey);
    expect(sampleRequestHeaders(payment, { runToken: "def" })["Idempotency-Key"]).not.toBe(paymentKey);
  });

  it("uses distinct sample names and valid write payloads", () => {
    const endpoints = endpointsFromSpec({
      paths: {
        "/api/customers": { post: {} },
        "/api/customers/{id}": { put: {} },
        "/api/floors/tables": { post: {} },
        "/api/floors/tables/{id}": { put: {} },
        "/api/floors/tables/merge": { post: {} },
        "/api/roles": { post: {} },
        "/api/roles/{id}": { put: {} },
        "/api/ingredients/batches": { post: {} },
        "/api/reservations": { post: {} },
        "/api/menu-csv/import": { post: {} },
      },
    });
    const find = (method: string, path: string) =>
      endpoints.find((endpoint) => endpoint.method === method && endpoint.path === path)!;
    const samples = {
      runToken: "abc",
      branchId: "branch-1",
      floorId: "floor-1",
      tableId: "table-1",
      tablePosition: { posX: 0, posY: 0 },
      mergeTableIds: ["table-1", "table-2"],
      ingredientId: "ingredient-1",
      categoryName: "Biryani",
      csvCategoryName: "Desserts",
    };
    const bodyFor = (method: string, path: string) =>
      JSON.parse(sampleRequestBody(find(method, path), samples)!) as Record<string, unknown>;

    expect(bodyFor("POST", "/api/customers").phone).not.toBe(bodyFor("PUT", "/api/customers/{id}").phone);
    expect(bodyFor("POST", "/api/floors/tables").number).not.toBe(
      bodyFor("PUT", "/api/floors/tables/{id}").number,
    );
    expect(bodyFor("POST", "/api/floors/tables")).toMatchObject({ posX: 0, posY: 0 });
    expect(sampleRequestBody(find("POST", "/api/floors/tables"), { floorId: "floor-1" })).toBeUndefined();
    expect(bodyFor("POST", "/api/roles").name).not.toBe(bodyFor("PUT", "/api/roles/{id}").name);
    expect(bodyFor("POST", "/api/ingredients/batches").expiryDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(bodyFor("POST", "/api/reservations")).not.toHaveProperty("branchId");
    expect(bodyFor("POST", "/api/floors/tables/merge").tableIds).toEqual(["table-1", "table-2"]);
    expect(String(bodyFor("POST", "/api/menu-csv/import").csv)).toContain(",Desserts,");
    expect(sampleRequestBody(find("POST", "/api/floors/tables/merge"), { tableId: "table-1" })).toBeUndefined();
  });

  it("builds request URLs from path and query parameters", () => {
    const [endpoint] = endpointsFromSpec({
      paths: {
        "/api/reports/sales": {
          get: {
            parameters: [
              { name: "branchId", in: "query", required: false },
              { name: "from", in: "query", required: false },
            ],
          },
        },
      },
    });

    expect(defaultParameterValues(endpoint)).toEqual({});
    expect(buildRequestUrl(endpoint, { branchId: " 2 ", from: "2026-01-01" })).toBe(
      "/api/reports/sales?branchId=2&from=2026-01-01",
    );
  });
});
