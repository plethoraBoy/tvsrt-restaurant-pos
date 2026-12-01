export type NumericValue = number | string;

/** Statuses a table can have, including the derived status used by merge groups. */
export const TABLE_STATUSES = ["AVAILABLE", "OCCUPIED", "RESERVED", "CLEANING", "MERGED"] as const;
/** Statuses that can be assigned directly to a table (MERGED is derived). */
export const CREATABLE_TABLE_STATUSES = ["AVAILABLE", "OCCUPIED", "RESERVED", "CLEANING"] as const;
export const TABLE_SHAPES = ["square", "round", "rectangle", "rectangle-vertical"] as const;

export type TableStatus = (typeof TABLE_STATUSES)[number];
export type CreatableTableStatus = (typeof CREATABLE_TABLE_STATUSES)[number];
export type TableShape = (typeof TABLE_SHAPES)[number];

export interface DiningTable {
  id: string;
  floorId: string;
  number: string;
  capacity: number;
  status: TableStatus;
  posX: number;
  posY: number;
  shape: string;
}

export interface Floor {
  id: string;
  branchId: string;
  name: string;
  sortOrder: number;
  tables: DiningTable[];
}

export interface MergeGroup {
  id: string;
  branchId: string;
  floorId: string;
  tableIds: string[];
  primaryTableId: string;
  createdAt: string;
}

export interface OrderSummary {
  id: string;
  orderNumber: string;
  status: string;
  type: string;
  total: NumericValue;
  subtotal?: NumericValue;
  discount?: NumericValue;
  tax?: NumericValue;
  serviceCharge?: NumericValue;
  tableId: string | null;
  createdAt: string;
  itemCount: number;
}

export type SplitMode = "EQUAL" | "PERCENTAGE" | "CUSTOM";

export type PaymentMethod = "CASH" | "UPI" | "QR" | "CARD" | "ONLINE" | "BANK_TRANSFER";

export interface SplitDraft {
  label?: string;
  percentage?: number;
  amountMinor?: number;
}

export interface Split {
  id: string;
  label: string | null;
  amountMinor: number;
  percentage: number | null;
  settled: boolean;
  method: PaymentMethod | string | null;
  reference: string | null;
  settledAt: string | null;
}

export interface SplitPlan {
  orderId: string;
  totalMinor: number;
  splits: Split[];
  createdAt: string;
  updatedAt: string;
}

export interface CreateSplitsPayload {
  mode: SplitMode;
  splits: SplitDraft[];
}

export interface SettleSplitPayload {
  method: PaymentMethod;
  reference?: string;
}
