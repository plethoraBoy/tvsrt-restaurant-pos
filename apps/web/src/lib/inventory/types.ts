export type DecimalLike = number | string | null | undefined;

export interface IngredientRecord {
  id: string;
  name: string;
  unit: string;
  minStock: DecimalLike;
  costPerUnit?: DecimalLike;
}

export interface InventoryRecord {
  id?: string;
  branchId?: string;
  ingredientId: string;
  quantity: DecimalLike;
  ingredient?: Pick<IngredientRecord, "id" | "name" | "unit" | "minStock"> | null;
}

export interface SupplierRecord {
  id: string;
  name: string;
  contact?: string | null;
  email?: string | null;
  phone?: string | null;
}

export interface PurchaseOrderItemRecord {
  id: string;
  ingredientId: string;
  quantity: DecimalLike;
  unitCost?: DecimalLike;
  receivedQty?: DecimalLike;
  ingredient?: Pick<IngredientRecord, "id" | "name" | "unit"> | null;
}

export interface PurchaseOrderRecord {
  id: string;
  branchId?: string;
  supplierId?: string;
  supplier?: SupplierRecord | null;
  status?: string;
  total?: DecimalLike;
  items?: PurchaseOrderItemRecord[] | null;
  createdAt?: string;
}

export interface BatchReferenceRecord {
  id: string;
  name?: string | null;
  unit?: string | null;
  status?: string | null;
  ingredientId?: string;
}

export interface IngredientBatchRecord {
  id: string;
  batchCode: string;
  branchId: string;
  branch?: BatchReferenceRecord | null;
  ingredientId: string;
  ingredient: BatchReferenceRecord;
  quantity: DecimalLike;
  expiryDate: string;
  supplierId?: string | null;
  supplier?: BatchReferenceRecord | null;
  purchaseOrderId?: string | null;
  purchaseOrder?: BatchReferenceRecord | null;
  purchaseOrderItemId?: string | null;
  purchaseOrderItem?: BatchReferenceRecord | null;
  unitCost?: DecimalLike;
  receivedAt?: string | null;
  notes?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export type BatchExpiryStatus = "expired" | "today" | "soon";

export interface ExpiringBatchRecord extends IngredientBatchRecord {
  daysUntilExpiry: number;
  expiryStatus: BatchExpiryStatus;
}

export interface BatchUsageRecord {
  id: string;
  batchId: string;
  quantity: DecimalLike;
  usageType: "USAGE" | "WASTAGE" | "SPOILAGE";
  reason?: string | null;
  userId?: string | null;
  createdAt: string;
}

export interface BatchUsageResult {
  batch: IngredientBatchRecord;
  usage: BatchUsageRecord;
}
