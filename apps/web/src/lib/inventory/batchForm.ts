export interface BatchFormState {
  batchCode: string;
  ingredientId: string;
  expiryDate: string;
  quantity: string;
  unitCost: string;
  supplierId: string;
  purchaseOrderId: string;
}

export interface CreateBatchPayload {
  branchId: string;
  ingredientId: string;
  batchCode: string;
  expiryDate: string;
  quantity: string;
  unitCost?: string;
  supplierId?: string;
  purchaseOrderId?: string;
}

export interface RecordUsagePayload {
  quantity: string;
  usageType: BatchUsageType;
}

export const BATCH_USAGE_TYPES = ["USAGE", "WASTAGE", "SPOILAGE"] as const;
export type BatchUsageType = (typeof BATCH_USAGE_TYPES)[number];

export type BatchFormReason =
  | "missing-branch"
  | "invalid-form"
  | "invalid-date"
  | "invalid-quantity"
  | "invalid-cost";

export type BatchFormResult =
  | { ok: true; payload: CreateBatchPayload }
  | { ok: false; reason: BatchFormReason };

export type UsageFormResult =
  | { ok: true; payload: RecordUsagePayload }
  | { ok: false; reason: "invalid-quantity" };

export function emptyBatchForm(): BatchFormState {
  return {
    batchCode: "",
    ingredientId: "",
    expiryDate: "",
    quantity: "",
    unitCost: "",
    supplierId: "",
    purchaseOrderId: "",
  };
}

function optionalIdentifier(value: string): string | undefined {
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

export function isValidDateOnly(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function isValidPositiveDecimal(value: string, places: number): boolean {
  const trimmed = value.trim();
  const pattern = new RegExp(`^\\d+(?:\\.\\d{1,${places}})?$`);
  if (!pattern.test(trimmed)) return false;
  return Number(trimmed) > 0;
}

export function buildCreateBatchPayload(
  branchId: string | null | undefined,
  draft: BatchFormState,
): BatchFormResult {
  const resolvedBranchId = branchId?.trim();
  if (!resolvedBranchId) return { ok: false, reason: "missing-branch" };

  const ingredientId = optionalIdentifier(draft.ingredientId);
  const batchCode = optionalIdentifier(draft.batchCode);
  if (!ingredientId || !batchCode || batchCode.length > 64) {
    return { ok: false, reason: "invalid-form" };
  }
  if (!isValidDateOnly(draft.expiryDate)) return { ok: false, reason: "invalid-date" };
  if (!isValidPositiveDecimal(draft.quantity, 3)) {
    return { ok: false, reason: "invalid-quantity" };
  }

  const unitCost = optionalIdentifier(draft.unitCost);
  if (unitCost !== undefined) {
    if (!/^\d+(?:\.\d{1,2})?$/.test(unitCost)) return { ok: false, reason: "invalid-cost" };
  }

  return {
    ok: true,
    payload: {
      branchId: resolvedBranchId,
      ingredientId,
      batchCode,
      expiryDate: draft.expiryDate,
      quantity: draft.quantity.trim(),
      ...(unitCost !== undefined ? { unitCost } : {}),
      ...(optionalIdentifier(draft.supplierId) !== undefined
        ? { supplierId: optionalIdentifier(draft.supplierId) }
        : {}),
      ...(optionalIdentifier(draft.purchaseOrderId) !== undefined
        ? { purchaseOrderId: optionalIdentifier(draft.purchaseOrderId) }
        : {}),
    },
  };
}

export function buildRecordUsagePayload(
  quantity: string,
  usageType: BatchUsageType,
): UsageFormResult {
  if (!isValidPositiveDecimal(quantity, 3)) return { ok: false, reason: "invalid-quantity" };
  return { ok: true, payload: { quantity: quantity.trim(), usageType } };
}
