/**
 * Typed query-key factories for the web app.
 *
 * Phase 2 only introduces the factories; existing queries keep their current
 * keys until their domain is migrated in Phase 3. This avoids changing cache
 * behaviour before each domain is verified.
 */
type Filters = Record<string, unknown>;

const list = (root: string, filters?: Filters) => [root, filters ?? {}] as const;

export const queryKeys = {
  auth: {
    all: ["auth"] as const,
    me: () => ["auth", "me"] as const,
    roles: () => ["auth", "roles"] as const,
    permissions: () => ["auth", "permissions"] as const,
  },
  branches: {
    all: () => ["branches"] as const,
  },
  pageAccess: {
    all: () => ["page-access"] as const,
    matrix: () => ["page-access", "matrix"] as const,
  },
  menu: {
    all: () => ["menu"] as const,
    categories: () => ["menu", "categories"] as const,
    items: (filters?: Filters) => ["menu", "items", filters ?? {}] as const,
    item: (id: string) => ["menu", "item", id] as const,
    recipes: () => ["menu", "recipes"] as const,
    addonGroups: () => ["menu", "addon-groups"] as const,
    branchPrices: (itemId: string) => ["menu", "branch-prices", itemId] as const,
    schedules: (itemId: string) => ["menu", "schedules", itemId] as const,
  },
  tables: {
    all: () => ["tables"] as const,
    floors: (branchId?: string | null) => ["tables", "floors", branchId ?? null] as const,
    mergeGroups: (floorId?: string | null) => ["tables", "merge-groups", floorId ?? null] as const,
    byTables: (tableIds: readonly string[]) => ["tables", "orders", [...tableIds]] as const,
    splits: (orderId: string) => ["tables", "splits", orderId] as const,
  },
  orders: {
    all: () => ["orders"] as const,
    list: (filters?: Filters) => ["orders", filters ?? {}] as const,
    detail: (id: string) => ["orders", "detail", id] as const,
    invoice: (id: string) => ["orders", "invoice", id] as const,
    forInvoices: () => ["orders", "invoices"] as const,
    forRefunds: () => ["orders", "refunds"] as const,
    refundHistory: () => ["orders", "refund-history"] as const,
    search: (needle: string) => ["orders", "search", needle] as const,
  },
  kitchen: {
    all: () => ["kitchen"] as const,
    tickets: (branchId?: string | null) => ["kitchen", branchId ?? null] as const,
    stations: () => ["kitchen", "stations"] as const,
    dashboard: (branchId?: string | null) => ["kitchen", "dashboard", branchId ?? null] as const,
  },
  customers: {
    all: () => ["customers"] as const,
    list: (search?: string) => ["customers", search ?? ""] as const,
    detail: (id: string) => ["customers", "detail", id] as const,
    pos: () => ["customers", "pos"] as const,
    search: (needle: string) => ["customers", "search", needle] as const,
  },
  inventory: {
    all: () => ["inventory"] as const,
    ingredients: () => ["inventory", "ingredients"] as const,
    stock: (branchId?: string | null) => ["inventory", "stock", branchId ?? null] as const,
    reorderAlerts: (branchId?: string | null) => ["inventory", "reorder-alerts", branchId ?? null] as const,
    batches: (filters?: Filters) => ["inventory", "batches", filters ?? {}] as const,
    expiringBatches: (filters?: Filters) => ["inventory", "expiring-batches", filters ?? {}] as const,
    suppliers: () => ["inventory", "suppliers"] as const,
    purchaseOrders: () => ["inventory", "purchase-orders"] as const,
    waste: (filters?: Filters) => ["inventory", "waste", filters ?? {}] as const,
  },
  payments: {
    all: () => ["payments"] as const,
    discounts: () => ["payments", "discounts"] as const,
    taxConfigs: () => ["payments", "tax-configs"] as const,
    refunds: (filters?: Filters) => list("refunds", filters),
  },
  reports: {
    all: () => ["reports"] as const,
    dashboard: (filters?: Filters) => ["reports", "dashboard", filters ?? {}] as const,
    sales: (filters?: Filters) => ["reports", "sales", filters ?? {}] as const,
    pagedSales: (filters?: Filters, page?: number, pageSize?: number, search?: string, sort?: string) =>
      ["reports", "sales-paged", filters ?? {}, page ?? 1, pageSize ?? 10, search ?? "", sort ?? ""] as const,
    summary: (filters?: Filters) => ["reports", "summary", filters ?? {}] as const,
    inventory: (filters?: Filters) => ["reports", "inventory", filters ?? {}] as const,
    staff: (filters?: Filters) => ["reports", "staff", filters ?? {}] as const,
    analytics: () => ["reports", "analytics"] as const,
  },
  settings: {
    all: () => ["settings"] as const,
    business: () => ["settings", "business"] as const,
    themeConfig: () => ["settings", "theme-config"] as const,
    themeProfiles: () => ["enterprise", "resources", "themeProfiles"] as const,
  },
  receipts: {
    order: (id: string) => ["invoice", id] as const,
  },
  drafts: {
    all: () => ["pos-drafts"] as const,
  },
  audit: {
    list: (filters?: Filters) => list("audit", filters),
  },
  notifications: {
    all: () => ["shell", "notifications"] as const,
    kitchenTickets: () => ["shell", "notifications", "kitchen-tickets"] as const,
    expiringBatches: () => ["shell", "notifications", "expiring-batches"] as const,
    reportsDashboard: () => ["shell", "notifications", "reports-dashboard"] as const,
  },
  enterprise: {
    resource: (key: string, filters?: Filters) => list(`enterprise/resource/${key}`, filters),
    report: (key: string, filters?: Filters) => list(`enterprise/report/${key}`, filters),
    system: (key: string) => ["enterprise", "system", key] as const,
  },
} as const;

export interface QueryResourcePolicy {
  /** Milliseconds; overrides the client default when the query is migrated. */
  staleTime: number;
  /** Window focus refetch is opt-in per domain, never a global default. */
  refetchOnWindowFocus: boolean;
  refetchOnReconnect: boolean;
}

const policy = (
  staleTime: number,
  refetchOnWindowFocus = false,
  refetchOnReconnect = true,
): QueryResourcePolicy => ({ staleTime, refetchOnWindowFocus, refetchOnReconnect });

/** Policies are declarative only until the matching domain is migrated. */
export const queryPolicy: Record<keyof typeof queryKeys, QueryResourcePolicy> = {
  auth: policy(60_000, true),
  pageAccess: policy(1_000, true),
  branches: policy(5 * 60_000),
  menu: policy(5 * 60_000),
  tables: policy(30_000, true),
  orders: policy(15_000, true),
  kitchen: policy(10_000, true),
  customers: policy(60_000),
  inventory: policy(60_000),
  payments: policy(2 * 60_000),
  reports: policy(60_000),
  settings: policy(5 * 60_000),
  receipts: policy(5 * 60_000),
  drafts: policy(30_000),
  audit: policy(60_000),
  notifications: policy(30_000, true),
  enterprise: policy(60_000),
};

/** Spread into a useQuery options object to apply a domain's policy. */
export function queryOptionsFor(domain: keyof typeof queryKeys) {
  const resource = queryPolicy[domain];
  return {
    staleTime: resource.staleTime,
    refetchOnWindowFocus: resource.refetchOnWindowFocus,
    refetchOnReconnect: resource.refetchOnReconnect,
  } as const;
}
