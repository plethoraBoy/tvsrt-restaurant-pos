/** Wire types for the advanced business screens. Backend values may be Prisma
 * decimals (strings) or numbers, so every numeric field tolerates both. */
export type AdvancedDecimal = number | string | null | undefined;

export interface NamedRef {
  id?: string;
  name?: string | null;
  nameTa?: string | null;
  code?: string | null;
  batchCode?: string | null;
  unit?: string | null;
  costPerUnit?: AdvancedDecimal;
  price?: AdvancedDecimal;
  minStock?: AdvancedDecimal;
}

export interface RecipeItemRow {
  id?: string;
  ingredientId: string;
  quantity: AdvancedDecimal;
  unit: string;
  ingredient?: NamedRef | null;
  lineCost?: AdvancedDecimal;
  cost?: AdvancedDecimal;
}

export interface RecipeRecord {
  id: string;
  menuItemId: string;
  name?: string | null;
  yield?: AdvancedDecimal;
  items?: RecipeItemRow[] | null;
  ingredients?: RecipeItemRow[] | null;
  menuItem?: NamedRef | null;
  cost?: AdvancedDecimal;
  margin?: AdvancedDecimal;
  estimatedCost?: AdvancedDecimal;
  computedCost?: AdvancedDecimal;
  computedMargin?: AdvancedDecimal;
  updatedAt?: string | null;
}

export interface RecipePayloadItem {
  ingredientId: string;
  quantity: number;
  unit: string;
}

export interface RecipePayload {
  menuItemId: string;
  name?: string;
  items: RecipePayloadItem[];
}

export interface WasteRecord {
  id: string;
  branchId?: string | null;
  branch?: NamedRef | null;
  ingredientId: string;
  ingredient?: NamedRef | null;
  batchId?: string | null;
  batch?: NamedRef | null;
  batchCode?: string | null;
  quantity: AdvancedDecimal;
  reason?: string | null;
  notes?: string | null;
  unit?: string | null;
  inventoryImpact?: AdvancedDecimal;
  impact?: AdvancedDecimal;
  cost?: AdvancedDecimal;
  createdAt?: string | null;
  userId?: string | null;
}

export interface WasteFilters {
  branchId: string;
  ingredientId: string;
  reason: string;
  from: string;
  to: string;
}

export interface WasteForm {
  branchId: string;
  ingredientId: string;
  batchId: string;
  quantity: string;
  reason: string;
}

export interface WastePayload {
  branchId: string;
  ingredientId: string;
  batchId?: string;
  quantity: number;
  reason: string;
}

export interface WasteImpactRow {
  ingredientId: string;
  name: string;
  unit: string;
  quantity: number;
}

export interface LoyaltyConfig {
  earnRate: number;
  redeemRate: number;
  minRedeemPoints: number;
  expiryDays: number;
  active: boolean;
}

export interface AnalyticsCustomerRow {
  customerId?: string;
  customer?: string | null;
  name?: string | null;
  visits?: AdvancedDecimal;
  orders?: AdvancedDecimal;
  spent?: AdvancedDecimal;
  lifetimeValue?: AdvancedDecimal;
  clv?: AdvancedDecimal;
  lastVisit?: string | null;
}

export interface AnalyticsRetentionRow {
  period?: string | null;
  label?: string | null;
  cohort?: string | null;
  retained?: AdvancedDecimal;
  retentionRate?: AdvancedDecimal;
  rate?: AdvancedDecimal;
  customers?: AdvancedDecimal;
}

export interface AnalyticsReorderRow {
  ingredientId?: string;
  ingredient?: string | null;
  name?: string | null;
  unit?: string | null;
  currentStock?: AdvancedDecimal;
  quantity?: AdvancedDecimal;
  suggestedQty?: AdvancedDecimal;
  reorderPoint?: AdvancedDecimal;
  daysToStockout?: AdvancedDecimal;
}

export interface AnalyticsWastage {
  totalQuantity?: AdvancedDecimal;
  totalCost?: AdvancedDecimal;
  cost?: AdvancedDecimal;
  quantity?: AdvancedDecimal;
  records?: number;
}

export interface ReorderAlertRecord {
  id?: string;
  ingredientId?: string;
  ingredient?: NamedRef | null;
  quantity?: AdvancedDecimal;
  minStock?: AdvancedDecimal;
  reorderPoint?: AdvancedDecimal;
  suggestedQty?: AdvancedDecimal;
  suggestedOrderQty?: AdvancedDecimal;
  unit?: string | null;
}

export interface AnalyticsData {
  clv: AnalyticsCustomerRow[];
  retention: AnalyticsRetentionRow[];
  reorder: AnalyticsReorderRow[];
  wastage: AnalyticsWastage;
}

export interface StationRecord {
  id: string;
  name: string;
  code: string;
  active: boolean;
  sortOrder: number;
}

export type StationForm = Omit<StationRecord, "id">;

export interface PosDraftRecord {
  key?: string;
  id?: string;
  idempotencyKey?: string;
  branchId?: string | null;
  deviceId?: string | null;
  status?: string | null;
  payload?: unknown;
  data?: unknown;
  snapshot?: unknown;
  createdAt?: string | number | null;
  updatedAt?: string | number | null;
}

export interface DraftSummary {
  itemCount: number;
  quantity: number;
  notes: string;
  orderType: string;
  preview: string;
}

export interface SettingRecord {
  key: string;
  value: unknown;
  updatedAt?: string | null;
}
