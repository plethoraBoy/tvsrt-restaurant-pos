export interface ReportFilterState {
  from: string;
  to: string;
  branchId: string;
  categoryId: string;
}

export interface BranchOption {
  id: string;
  name: string;
}

export interface CategoryOption {
  id: string;
  name: string;
  nameTa?: string | null;
}

export interface SalesReport {
  totalSales: number;
  totalOrders: number;
  avgOrderValue: number;
  byDay: Record<string, number>;
  topItems: Array<{ name: string; qty: number; revenue: number }>;
  paymentBreakdown: Record<string, number>;
}

export interface SalesOrderItem {
  id: string;
  quantity: number;
  total: number | string;
  menuItem?: { id: string; name: string; nameTa?: string | null } | null;
}

export interface SalesOrderRecord {
  id: string;
  orderNumber: string;
  createdAt: string;
  total: number | string;
  branch?: { id: string; name: string } | null;
  customer?: { id: string; name: string } | null;
  table?: { id: string; number: string } | null;
  items: SalesOrderItem[];
}

export interface PagedEnvelope<T> {
  data: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface DashboardReport {
  totalSales: number;
  totalOrders: number;
  avgOrderValue: number;
  pending: number;
  completed: number;
  cancelled: number;
  lowStock: Array<{
    id: string;
    quantity: number | string;
    ingredient?: { name: string; nameTa?: string | null; unit: string } | null;
  }>;
  bestSellers: Array<{ name: string; qty: number }>;
  recent: Array<{
    id: string;
    orderNumber: string;
    status: string;
    createdAt: string;
    total: number | string;
    table?: { number: string } | null;
  }>;
}

export interface InventoryReportRow {
  id: string;
  updatedAt: string;
  quantity: number | string;
  ingredient: { name: string; nameTa?: string | null; unit: string; minStock: number | string };
  branch?: { id: string; name: string } | null;
}

export interface StaffReportRow {
  id: string;
  name: string;
  email: string;
  active: boolean;
  createdAt: string;
  role?: { name: string } | null;
  branch?: { id: string; name: string } | null;
}

export interface MetricComparison {
  current: number;
  previous: number;
  delta: number | null;
}

export interface SalesComparison {
  sales: MetricComparison;
  orders: MetricComparison;
  averageOrder: MetricComparison;
}
