import type { ApiEndpoint } from "@/lib/apiCatalog";
import { useAuthStore } from "@/store/authStore";

export interface ApiSamples {
  addonGroupId?: string;
  addonId?: string;
  attendanceId?: string;
  batchId?: string;
  branchId?: string;
  categoryId?: string;
  categoryName?: string;
  csvCategoryName?: string;
  customerId?: string;
  deletableFloorId?: string;
  deletableIngredientId?: string;
  editableUserId?: string;
  email?: string;
  floorId?: string;
  ingredientId?: string;
  invoiceId?: string;
  menuItemId?: string;
  mergeGroupId?: string;
  mergeTableIds?: string[];
  orderId?: string;
  orderItemId?: string;
  paidOrderAmount?: number;
  paidOrderId?: string;
  password?: string;
  phoneSeed?: string;
  refreshToken?: string;
  restaurantId?: string;
  roleId?: string;
  reservationId?: string;
  runToken?: string;
  scheduleId?: string;
  shiftId?: string;
  splitId?: string;
  supplierId?: string;
  tableId?: string;
  tablePosition?: { posX: number; posY: number };
  taxConfigId?: string;
  ticketId?: string;
  unusedRoleId?: string;
  userId?: string;
  variantId?: string;
}

type JsonRecord = Record<string, unknown>;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asArray(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  if (!isRecord(value)) return [];
  for (const key of ["data", "items", "results"]) {
    if (Array.isArray(value[key])) return value[key] as unknown[];
  }
  return [];
}

function idOf(value: unknown): string | undefined {
  if (typeof value === "string" || typeof value === "number") return String(value);
  if (!isRecord(value)) return undefined;
  for (const key of ["id", "invoiceId", "orderId", "categoryId", "branchId"]) {
    const candidate = value[key];
    if (typeof candidate === "string" || typeof candidate === "number") return String(candidate);
  }
  return undefined;
}

function textOf(value: unknown, fallback = ""): string {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

function positiveNumber(value: unknown): number | undefined {
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

function roleName(value: unknown): string {
  if (!isRecord(value)) return "";
  if (typeof value.role === "string") return value.role;
  if (isRecord(value.role) && typeof value.role.name === "string") return value.role.name;
  return textOf(value.name);
}

function isSuperAdminName(value: string): boolean {
  const compact = value.toLowerCase().replace(/[\s_-]+/g, "");
  return compact === "superadmin" || compact === "superadministrator";
}

function storedUser(): JsonRecord | undefined {
  try {
    const raw = localStorage.getItem("user");
    return raw ? (JSON.parse(raw) as JsonRecord) : undefined;
  } catch {
    return undefined;
  }
}

async function fetchList(path: string): Promise<unknown[]> {
  try {
    // Tokens are memory-only; the legacy localStorage keys are erased at boot.
    const token = useAuthStore.getState().accessToken ?? undefined;
    const response = await fetch(path, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      cache: "no-store",
      signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) return [];
    return asArray(await response.json());
  } catch {
    return [];
  }
}

/**
 * Discover real record IDs and write payloads so the API runner can exercise
 * endpoints with meaningful values instead of literal `{id}` or `{}`.
 */
export async function collectApiSamples(): Promise<ApiSamples> {
  const [
    branches,
    categories,
    menuItems,
    orders,
    floors,
    customers,
    reservations,
    users,
    ingredients,
    batches,
    tickets,
    addonGroups,
    suppliers,
    roles,
    userRoles,
    shifts,
    attendance,
    mergeGroups,
    taxConfigs,
  ] = await Promise.all([
    fetchList("/api/branches"),
    fetchList("/api/categories"),
    fetchList("/api/menu-items"),
    fetchList("/api/orders"),
    fetchList("/api/floors"),
    fetchList("/api/customers"),
    fetchList("/api/reservations"),
    fetchList("/api/users"),
    fetchList("/api/ingredients"),
    fetchList("/api/ingredients/batches"),
    fetchList("/api/kitchen/tickets"),
    fetchList("/api/menu-items/addon-groups"),
    fetchList("/api/ingredients/suppliers"),
    fetchList("/api/roles"),
    fetchList("/api/users/roles"),
    fetchList("/api/users/shifts"),
    fetchList("/api/users/attendance"),
    fetchList("/api/floors/merge-groups"),
    fetchList("/api/payments/tax-configs"),
  ]);

  const firstBranch = isRecord(branches[0]) ? branches[0] : undefined;
  const firstCategory = isRecord(categories[0]) ? categories[0] : undefined;
  const firstMenu = isRecord(menuItems[0]) ? menuItems[0] : undefined;
  const firstOrder = isRecord(orders[0]) ? orders[0] : undefined;
  const firstFloor = isRecord(floors[0]) ? floors[0] : undefined;
  const firstAddonGroup = isRecord(addonGroups[0]) ? addonGroups[0] : undefined;
  const tables = floors.flatMap((floor) => asArray(isRecord(floor) ? floor.tables : undefined));
  const paidOrder =
    orders.find((order) =>
      asArray(isRecord(order) ? order.payments : undefined).some(
        (payment) => positiveNumber(isRecord(payment) ? payment.amount : undefined) !== undefined,
      ),
    ) ?? orders.find((order) => positiveNumber(isRecord(order) ? order.total : undefined) !== undefined) ?? firstOrder;
  const invoiceOrder =
    orders.find((order) => idOf(isRecord(order) ? order.invoice : undefined)) ?? paidOrder ?? firstOrder;
  const menuItemId = idOf(firstMenu);
  const currentUserId = idOf(storedUser());
  const assignableUser =
    users.find((user) => {
      const id = idOf(user);
      return id !== currentUserId && !isSuperAdminName(roleName(user));
    }) ?? users.find((user) => !isSuperAdminName(roleName(user)));
  const assignableRole =
    [...roles, ...userRoles].find((role) => !isSuperAdminName(roleName(role))) ?? undefined;
  const usedRoleIds = new Set(
    users.map((user) => idOf(isRecord(user) ? user.roleId : undefined) ?? idOf(isRecord(user) ? user.role : undefined)),
  );
  const unusedRole =
    [...roles, ...userRoles].find(
      (role) => !isSuperAdminName(roleName(role)) && !usedRoleIds.has(idOf(role)),
    ) ?? undefined;
  const primaryFloorId = idOf(firstFloor);
  const deletableFloor = floors.find(
    (floor) => asArray(isRecord(floor) ? floor.tables : undefined).length === 0 && idOf(floor) !== primaryFloorId,
  );
  const batchIngredientIds = new Set(batches.map((batch) => idOf(isRecord(batch) ? batch.ingredientId : undefined)));
  const deletableIngredient = ingredients.find(
    (ingredient) =>
      asArray(isRecord(ingredient) ? ingredient.inventories : undefined).length === 0 &&
      !batchIngredientIds.has(idOf(ingredient)),
  );
  const mergedTableIds = new Set(
    mergeGroups.flatMap((group) => asArray(isRecord(group) ? group.tableIds : undefined).map(idOf)),
  );
  const mergeTableIds =
    floors
      .map((floor) =>
        asArray(isRecord(floor) ? floor.tables : undefined)
          .filter((table) => {
            const id = idOf(table);
            return (
              id &&
              !mergedTableIds.has(id) &&
              textOf(isRecord(table) ? table.status : undefined) !== "MERGED"
            );
          })
          .map(idOf)
          .filter((id): id is string => Boolean(id)),
      )
      .find((ids) => ids.length >= 2)
      ?.slice(0, 2) ?? [];
  const csvCategory = categories.slice(1).find(isRecord) ?? firstCategory;
  const occupiedPositions = new Set(
    asArray(isRecord(firstFloor) ? firstFloor.tables : undefined).map((table) => {
      const record = isRecord(table) ? table : {};
      return `${record.posX},${record.posY}`;
    }),
  );
  let tablePosition: { posX: number; posY: number } | undefined;
  for (let posY = 0; posY <= 240 && !tablePosition; posY += 10) {
    for (let posX = 0; posX <= 240; posX += 10) {
      if (!occupiedPositions.has(`${posX},${posY}`)) {
        tablePosition = { posX, posY };
        break;
      }
    }
  }

  let scheduleId: string | undefined;
  if (menuItemId) {
    const schedules = await fetchList(`/api/menu-items/${menuItemId}/schedules`);
    scheduleId = idOf(schedules[0]);
  }

  let splitId: string | undefined;
  const sampleOrderId = idOf(firstOrder);
  if (sampleOrderId) {
    const splits = await fetchList(`/api/orders/${sampleOrderId}/splits`);
    splitId = idOf(splits[0]);
  }

  const now = Date.now();
  const runToken = `${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const invoiceRecord = isRecord(invoiceOrder) ? invoiceOrder.invoice : undefined;
  const firstPayment = isRecord(paidOrder) ? asArray(paidOrder.payments)[0] : undefined;
  const firstBranchRestaurant = firstBranch ? firstBranch.restaurant : undefined;

  return {
    addonGroupId: idOf(firstAddonGroup),
    addonId: idOf(asArray(firstAddonGroup?.addons)[0]),
    attendanceId: idOf(attendance[0]),
    batchId: idOf(batches[0]),
    branchId: idOf(firstBranch) ?? idOf(firstOrder?.branchId),
    categoryId: idOf(firstCategory),
    categoryName: textOf(firstCategory?.name, "Starters"),
    csvCategoryName: textOf(csvCategory?.name, "Starters"),
    customerId: idOf(customers[0]),
    deletableFloorId: idOf(deletableFloor),
    deletableIngredientId: idOf(deletableIngredient),
    editableUserId: idOf(assignableUser),
    email: textOf(storedUser()?.email, "admin@pos.com"),
    floorId: idOf(firstFloor),
    ingredientId: idOf(ingredients[0]),
    invoiceId: idOf(invoiceRecord),
    menuItemId,
    mergeGroupId: idOf(mergeGroups[0]),
    mergeTableIds,
    orderId: sampleOrderId,
    orderItemId: idOf(asArray(firstOrder?.items)[0]),
    paidOrderAmount: positiveNumber(
      (isRecord(firstPayment) ? firstPayment.amount : undefined) ?? (isRecord(paidOrder) ? paidOrder.total : undefined),
    ),
    paidOrderId: idOf(paidOrder),
    password: "password123",
    phoneSeed: now.toString().slice(-10),
    refreshToken: useAuthStore.getState().refreshToken ?? undefined,
    restaurantId:
      idOf(firstBranch?.restaurantId) ?? idOf(isRecord(firstBranchRestaurant) ? firstBranchRestaurant : undefined),
    roleId: idOf(assignableRole),
    reservationId: idOf(reservations[0]),
    runToken,
    scheduleId,
    shiftId: idOf(shifts[0]),
    splitId,
    supplierId: idOf(suppliers[0]),
    tableId: idOf(tables[0]),
    tablePosition,
    taxConfigId: idOf(taxConfigs[0]),
    ticketId: idOf(tickets[0]),
    unusedRoleId: idOf(unusedRole),
    userId: idOf(users[0]),
    variantId: idOf(asArray(firstMenu?.variants)[0]),
  };
}

function sampleKeyFor(
  endpoint: ApiEndpoint,
  parameterName: string,
): keyof ApiSamples | undefined {
  const path = endpoint.path;
  const key = `${endpoint.method} ${path}`;
  if (key === "DELETE /api/floors/{id}") return "deletableFloorId";
  if (key === "DELETE /api/ingredients/{id}") return "deletableIngredientId";
  if (key === "DELETE /api/roles/{id}") return "unusedRoleId";
  if (path.startsWith("/api/users/attendance/")) return "attendanceId";
  if (path.startsWith("/api/users/shifts/")) return "shiftId";
  if (path.startsWith("/api/users/")) return "editableUserId";
  if (path.startsWith("/api/roles/")) return "roleId";
  if (path.startsWith("/api/payments/tax-configs/")) return "taxConfigId";
  if (path.startsWith("/api/branches")) return "branchId";
  if (path.startsWith("/api/categories")) return "categoryId";
  if (path.startsWith("/api/floors/tables")) return "tableId";
  if (path.startsWith("/api/floors")) return "floorId";
  if (path.startsWith("/api/invoices")) return parameterName === "orderId" ? "orderId" : "invoiceId";
  if (path.startsWith("/api/kitchen/tickets")) return "ticketId";
  if (path.startsWith("/api/menu-items")) {
    if (parameterName === "branchId") return "branchId";
    if (parameterName === "gid") return "addonGroupId";
    if (parameterName === "aid") return "addonId";
    if (parameterName === "vid") return "variantId";
    if (parameterName === "scheduleId") return "scheduleId";
    return "menuItemId";
  }
  if (path.startsWith("/api/orders")) {
    if (parameterName === "splitId") return "splitId";
    if (parameterName === "itemId") return "orderItemId";
    return "orderId";
  }
  if (path.startsWith("/api/payments/order")) return "orderId";
  if (path.startsWith("/api/ingredients/batches")) return "batchId";
  if (path.startsWith("/api/ingredients")) return "ingredientId";
  if (path.startsWith("/api/customers")) return "customerId";
  if (path.startsWith("/api/reservations")) return "reservationId";
  return undefined;
}

/** Values for path parameters, using discovered IDs where available. */
export function sampleParameterValues(
  endpoint: ApiEndpoint,
  samples: ApiSamples,
): Record<string, string> {
  const values: Record<string, string> = {};
  for (const parameter of endpoint.parameters) {
    if (parameter.location !== "path") continue;
    const key = sampleKeyFor(endpoint, parameter.name);
    const value = key ? samples[key] : undefined;
    if (typeof value === "string" && value) values[parameter.name] = value;
  }
  return values;
}

function json(value: Record<string, unknown>): string {
  return JSON.stringify(value, null, 2);
}

/** Sample JSON body for a write endpoint, or undefined when it cannot be constructed safely. */
export function sampleRequestBody(endpoint: ApiEndpoint, samples: ApiSamples): string | undefined {
  const key = `${endpoint.method} ${endpoint.path}`;
  const endpointTag = endpoint.id.replace(/[^a-zA-Z0-9]+/g, "").slice(-10);
  const suffix = `${samples.runToken ?? "sample"}-${endpointTag}`;
  const endpointNumber =
    Array.from(endpoint.id).reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) >>> 0, 0) % 10000;
  const phone = `${(samples.phoneSeed ?? "9000000000").slice(0, 6)}${String(endpointNumber).padStart(4, "0")}`;
  const email = samples.email ?? "admin@pos.com";
  const password = samples.password ?? "password123";

  switch (key) {
    case "POST /api/orders/{id}/cancel":
    case "POST /api/orders/{id}/unlink-table":
    case "POST /api/users/attendance/{id}/clock-out":
    case "POST /api/menu-items/{id}/addon-groups/{gid}":
      return "";
    case "POST /api/auth/login":
      return json({ email, password });
    case "POST /api/auth/password-reset/request":
      return json({ email });
    case "POST /api/auth/refresh":
    case "POST /api/auth/logout":
      return samples.refreshToken ? json({ refreshToken: samples.refreshToken }) : undefined;
    case "POST /api/auth/password-reset/confirm":
      // Requires a one-time code that only the mail service can provide.
      return undefined;

    case "POST /api/branches":
      return samples.restaurantId
        ? json({ restaurantId: samples.restaurantId, name: `API Branch ${suffix}`, code: `API-${suffix}`.slice(0, 40) })
        : undefined;
    case "PUT /api/branches/{id}":
      return json({ name: `API Branch ${suffix}` });

    case "POST /api/categories":
      return json({ name: `API Category ${suffix}`, nameTa: `API வகை ${suffix}`, sortOrder: 99, active: true });
    case "PUT /api/categories/{id}":
      return json({ name: `API Category ${suffix}`, sortOrder: 99, active: true });
    case "PUT /api/categories/{categoryId}/image":
      return json({ imageUrl: null, imageAlt: `API image ${suffix}`, imageCredit: "API explorer" });

    case "POST /api/customers":
      return json({ name: `API Customer ${suffix}`, phone, email: `api-${suffix}@example.com` });
    case "PUT /api/customers/{id}":
      return json({ name: `API Customer ${suffix}`, phone });
    case "POST /api/customers/{id}/loyalty":
      return samples.orderId ? json({ points: 10, type: "EARN", orderId: samples.orderId }) : undefined;
    case "POST /api/customers/feedback":
      return json({ customerId: samples.customerId, orderId: samples.orderId, rating: 5, comment: `API feedback ${suffix}` });

    case "POST /api/floors":
      return samples.branchId ? json({ branchId: samples.branchId, name: `API Floor ${suffix}`, sortOrder: 99 }) : undefined;
    case "PUT /api/floors/{id}":
      return json({ name: `API Floor ${suffix}`, sortOrder: 99 });
    case "POST /api/floors/tables":
      return samples.floorId && samples.tablePosition
        ? json({
            floorId: samples.floorId,
            number: `A-${suffix}`.slice(0, 20),
            capacity: 4,
            status: "AVAILABLE",
            shape: "square",
            ...samples.tablePosition,
          })
        : undefined;
    case "PUT /api/floors/tables/{id}":
      return json({ number: `A-${suffix}`.slice(0, 20), capacity: 4, status: "AVAILABLE", shape: "square", posX: 10, posY: 10 });
    case "PATCH /api/floors/tables/{id}/position":
      return json({ posX: 20, posY: 20, shape: "square" });
    case "PATCH /api/floors/tables/{id}/floor":
      return samples.floorId ? json({ floorId: samples.floorId }) : undefined;
    case "PUT /api/floors/tables/layout":
      return samples.floorId && samples.tableId
        ? json({ floorId: samples.floorId, positions: [{ id: samples.tableId, posX: 30, posY: 30, shape: "square" }] })
        : undefined;
    case "POST /api/floors/tables/merge":
      return samples.mergeTableIds?.length === 2
        ? json({ tableIds: samples.mergeTableIds, primaryTableId: samples.mergeTableIds[0] })
        : undefined;
    case "POST /api/floors/tables/unmerge":
      return samples.mergeGroupId ? json({ groupId: samples.mergeGroupId }) : undefined;

    case "POST /api/ingredients":
      return json({ name: `API Ingredient ${suffix}`, nameTa: `API பொருள் ${suffix}`, unit: "kg", minStock: 1, costPerUnit: 100 });
    case "PUT /api/ingredients/{id}":
      return json({ name: `API Ingredient ${suffix}`, unit: "kg", minStock: 1, costPerUnit: 100 });
    case "POST /api/ingredients/inventory/adjust":
      return samples.branchId && samples.ingredientId
        ? json({ branchId: samples.branchId, ingredientId: samples.ingredientId, quantity: 1, type: "ADJUSTMENT", reason: `API adjust ${suffix}` })
        : undefined;
    case "POST /api/ingredients/inventory/set":
      return samples.branchId && samples.ingredientId
        ? json({ branchId: samples.branchId, ingredientId: samples.ingredientId, quantity: 10 })
        : undefined;
    case "POST /api/ingredients/purchase-orders":
      return samples.supplierId && samples.branchId && samples.ingredientId
        ? json({
            supplierId: samples.supplierId,
            branchId: samples.branchId,
            status: "DRAFT",
            items: [{ ingredientId: samples.ingredientId, quantity: 10, unitCost: 60 }],
          })
        : undefined;
    case "POST /api/ingredients/suppliers":
      return json({ name: `API Supplier ${suffix}`, contact: "API Explorer", email: `supplier-${suffix}@example.com`, phone, address: "Chennai" });
    case "POST /api/ingredients/batches":
      return samples.branchId && samples.ingredientId
        ? json({
            branchId: samples.branchId,
            ingredientId: samples.ingredientId,
            batchCode: `BATCH-${suffix}`.slice(0, 64),
            expiryDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
            quantity: 10,
            unitCost: 60,
          })
        : undefined;
    case "POST /api/ingredients/batches/{id}/usage":
      return json({ quantity: 1, usageType: "USAGE", reason: `API usage ${suffix}` });

    case "PATCH /api/kitchen/tickets/{id}":
      return json({ status: "PREPARING" });

    case "POST /api/menu-csv/import":
      return samples.csvCategoryName
        ? json({ csv: `id,category,name,description,price,cost,taxRate,station,available,veg\n,${samples.csvCategoryName},API CSV ${suffix},,99,0,0,MAIN,true,true\n`, dryRun: false })
        : undefined;

    case "POST /api/menu-items":
      return samples.categoryId ? json({ categoryId: samples.categoryId, name: `API Item ${suffix}`, price: 199, isVeg: true, available: true, station: "MAIN" }) : undefined;
    case "PUT /api/menu-items/{id}":
      return json({ name: `API Item ${suffix}`, price: 199, available: true });
    case "POST /api/menu-items/{id}/variants":
      return json({ name: "Large", priceDelta: 50, available: true, sku: `SKU-${suffix}`.slice(0, 40) });
    case "PUT /api/menu-items/variants/{vid}":
      return json({ name: "Large", priceDelta: 50, available: true });
    case "PUT /api/menu-items/{itemId}/image":
      return json({ imageUrl: null, imageAlt: `API image ${suffix}`, imageCredit: "API explorer" });
    case "PUT /api/menu-items/{itemId}/branch-prices/{branchId}":
      return json({ price: 199, active: true });
    case "POST /api/menu-items/{itemId}/schedules":
      return json({ dayOfWeek: 1, startMinute: 600, endMinute: 1200, enabled: true });
    case "PUT /api/menu-items/{itemId}/schedules/{scheduleId}":
      return json({ dayOfWeek: 2, startMinute: 600, endMinute: 1200, enabled: true });
    case "POST /api/menu-items/addon-groups":
      return json({ name: `API Addons ${suffix}`, required: false, minSelect: 0, maxSelect: 1 });
    case "PUT /api/menu-items/addon-groups/{gid}":
      return json({ name: `API Addons ${suffix}`, required: false, minSelect: 0, maxSelect: 1 });
    case "POST /api/menu-items/addon-groups/{gid}/addons":
      return json({ name: `API Addon ${suffix}`, price: 10, available: true });
    case "PUT /api/menu-items/addons/{aid}":
      return json({ name: `API Addon ${suffix}`, price: 10, available: true });

    case "POST /api/orders":
      return samples.branchId && samples.menuItemId
        ? json({ branchId: samples.branchId, type: "COUNTER", items: [{ menuItemId: samples.menuItemId, quantity: 1 }] })
        : undefined;
    case "PATCH /api/orders/{id}/status":
      return json({ status: "ACCEPTED" });
    case "PATCH /api/orders/{id}/items/{itemId}/status":
      return json({ status: "PREPARING" });
    case "POST /api/orders/{id}/link-table":
    case "POST /api/orders/{id}/transfer-table":
      return samples.tableId ? json({ tableId: samples.tableId }) : undefined;
    case "POST /api/orders/{id}/splits":
      return json({ mode: "EQUAL", splits: [{ label: "A" }, { label: "B" }] });
    case "POST /api/orders/{id}/splits/{splitId}/settle":
      return json({ method: "CASH", reference: `API-${suffix}` });

    case "POST /api/payments":
      return samples.orderId ? json({ orderId: samples.orderId, method: "CASH", amount: 10 }) : undefined;
    case "POST /api/payments/refund":
      return samples.paidOrderId && samples.paidOrderAmount
        ? json({ orderId: samples.paidOrderId, amount: Math.min(1, samples.paidOrderAmount), reason: `API refund ${suffix}` })
        : undefined;
    case "POST /api/payments/discounts":
      return json({ name: `API Discount ${suffix}`, type: "PERCENT", value: 5, active: true });
    case "POST /api/payments/tax-configs":
      return json({ name: `API Tax ${suffix}`, cgst: 2.5, sgst: 2.5, igst: 0, serviceCharge: 0, active: true });
    case "PUT /api/payments/tax-configs/{id}":
      return json({ name: `API Tax ${suffix}`, cgst: 2.5, sgst: 2.5, igst: 0, serviceCharge: 0, active: true });

    case "POST /api/reservations":
      return samples.tableId
        ? json({
            customerName: `API Guest ${suffix}`,
            phone,
            partySize: 2,
            time: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
            status: "BOOKED",
            tableId: samples.tableId,
          })
        : undefined;
    case "PUT /api/reservations/{id}":
      return json({ customerName: `API Guest ${suffix}`, phone, partySize: 2, status: "BOOKED" });

    case "POST /api/roles":
      return json({ name: `API Role ${suffix}`, description: "Created by API explorer", permissionKeys: [] });
    case "PUT /api/roles/{id}":
      return json({ name: `API Role ${suffix}`, description: "Updated by API explorer" });
    case "PUT /api/roles/{id}/permissions":
      return json({ permissionKeys: [] });

    case "POST /api/users":
      return samples.roleId && samples.branchId
        ? json({
            name: `API Staff ${suffix}`,
            email: `staff-${suffix}@example.com`,
            username: `api.${suffix}`.replace(/[^a-z0-9._-]/gi, "").slice(0, 30),
            password: "password123",
            roleId: samples.roleId,
            branchId: samples.branchId,
            active: true,
          })
        : undefined;
    case "PUT /api/users/{id}":
      return json({ name: `API Staff ${suffix}`, phone });
    case "POST /api/users/attendance/clock-in":
      return json({ userId: samples.userId });
    case "POST /api/users/shifts":
      return samples.userId && samples.branchId
        ? json({
            userId: samples.userId,
            branchId: samples.branchId,
            startTime: new Date().toISOString(),
            openingCash: 0,
            status: "OPEN",
          })
        : undefined;
    case "PUT /api/users/shifts/{id}":
      return json({ openingCash: 0, status: "OPEN" });

    default:
      break;
  }

  if (["POST", "PUT", "PATCH"].includes(endpoint.method)) return undefined;
  return "";
}

/**
 * Deterministic RFC 4122-shaped UUID. API Explorer retries in the same run
 * reuse the same key, while a new run token produces a new logical attempt.
 */
function stableUuidFromSeed(seed: string): string {
  const bytes = Array.from({ length: 16 }, (_, index) => {
    let hash = (0x811c9dc5 + index * 0x01000193) >>> 0;
    const input = `${seed}:${index}`;
    for (let position = 0; position < input.length; position += 1) {
      hash = Math.imul(hash ^ input.charCodeAt(position), 0x01000193) >>> 0;
    }
    return hash & 0xff;
  });
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join("-");
}

/** Extra headers required by idempotent write endpoints. */
export function sampleRequestHeaders(endpoint: ApiEndpoint, samples: ApiSamples): Record<string, string> {
  const needsKey = [
    "POST /api/orders",
    "POST /api/payments",
    "POST /api/payments/refund",
    "POST /api/orders/{id}/splits/{splitId}/settle",
  ].includes(`${endpoint.method} ${endpoint.path}`);
  if (!needsKey) return {};
  const seed = `${samples.runToken ?? "api"}-${endpoint.id.replace(/[^a-zA-Z0-9]+/g, "-")}`;
  return { "Idempotency-Key": stableUuidFromSeed(seed) };
}
