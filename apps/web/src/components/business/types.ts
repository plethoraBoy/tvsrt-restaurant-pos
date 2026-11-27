/** Shared client-side shapes for the Phase 1 business screens. */

export type NumericValue = string | number | null | undefined;

export interface RestaurantRecord {
  id: string;
  name: string;
  gstin?: string | null;
}

export interface BranchRecord {
  id: string;
  name: string;
  code: string;
  restaurantId: string;
  address?: string | null;
  phone?: string | null;
  restaurant?: RestaurantRecord | null;
  floors?: unknown[];
  createdAt?: string;
}

export interface DiscountRecord {
  id: string;
  name: string;
  type: string;
  value: NumericValue;
  active: boolean;
  createdAt?: string;
}

export interface InvoiceRecord {
  id: string;
  invoiceNumber: string;
  subtotal: NumericValue;
  total: NumericValue;
  cgst?: NumericValue;
  sgst?: NumericValue;
  igst?: NumericValue;
  createdAt?: string;
}

export interface OrderPaymentRecord {
  id: string;
  method: string;
  amount: NumericValue;
  reference?: string | null;
  status?: string;
  createdAt?: string;
}

export interface OrderWithInvoiceRecord {
  id: string;
  orderNumber: string;
  status?: string;
  type?: string;
  total: NumericValue;
  createdAt?: string;
  branchId?: string;
  invoice?: InvoiceRecord | null;
  payments?: OrderPaymentRecord[];
  customer?: { name?: string } | null;
}

export interface RefundRecord {
  id: string;
  orderId: string;
  amount: NumericValue;
  reason?: string | null;
  userId?: string | null;
  createdAt?: string;
}

export interface IngredientRecord {
  id: string;
  name: string;
  unit?: string | null;
  costPerUnit?: NumericValue;
}

export interface SupplierRecord {
  id: string;
  name: string;
  contact?: string | null;
  phone?: string | null;
}

export interface PurchaseOrderItemRecord {
  id: string;
  ingredientId: string;
  quantity: NumericValue;
  unitCost: NumericValue;
  receivedQty?: NumericValue;
  ingredient?: IngredientRecord | null;
}

export interface PurchaseOrderRecord {
  id: string;
  supplierId: string;
  branchId: string;
  status: string;
  total: NumericValue;
  createdAt?: string;
  supplier?: SupplierRecord | null;
  items?: PurchaseOrderItemRecord[];
}

export interface DiningTableRecord {
  id: string;
  number: string;
  capacity?: number;
  floorId?: string;
}

export interface ReservationRecord {
  id: string;
  customerName: string;
  phone?: string | null;
  partySize: number;
  time: string;
  tableId?: string | null;
  status: string;
  notes?: string | null;
  createdAt?: string;
  table?: DiningTableRecord | null;
}

export interface AuditUserRecord {
  id: string;
  name?: string;
  email?: string;
}

export interface AuditLogRecord {
  id: string;
  action: string;
  entity: string;
  entityId?: string | null;
  user?: AuditUserRecord | null;
  userId?: string | null;
  details?: string | null;
  createdAt: string;
  ip?: string | null;
}

export interface StaffUserRecord {
  id: string;
  name: string;
  email?: string;
  role?: { name?: string } | null;
}

export interface ShiftRecord {
  id: string;
  userId: string;
  branchId: string;
  startTime: string;
  endTime?: string | null;
  openingCash: NumericValue;
  closingCash?: NumericValue;
  status: string;
  createdAt?: string;
  user?: StaffUserRecord | null;
  branch?: BranchRecord | null;
}

export interface TaxConfigRecord {
  id: string;
  name: string;
  cgst: NumericValue;
  sgst: NumericValue;
  igst: NumericValue;
  serviceCharge: NumericValue;
  active: boolean;
}
