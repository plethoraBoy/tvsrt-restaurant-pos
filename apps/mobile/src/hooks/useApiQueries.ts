import { API_ROUTES } from "@restaurant-pos/configuration";
import type { RecordPaymentInput } from "@restaurant-pos/validation";
import type { DiningTable, OrderStatus, TaxRule } from "@restaurant-pos/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { resolveRequestBranchId } from "@/lib/branchScope";
import { useAuth } from "@/providers/AuthProvider";
import { toBackendOrderBody, type CreateOrderPayload } from "@/lib/orderMappers";
import { postRecordPayment } from "@/lib/recordPayment";
import { usePreferencesStore } from "@/stores/preferences";

export interface DashboardData {
  totalSales: number;
  totalOrders: number;
  avgOrderValue: number;
  pending: number;
  completed: number;
  cancelled: number;
  lowStock: Record<string, unknown>[];
  bestSellers: { name: string; qty: number }[];
  recent: OrderRecord[];
}

export interface MenuItemRecord {
  id: string;
  categoryId: string;
  name: string;
  nameTa?: string | null;
  description?: string | null;
  price: number | string;
  cost?: number | string;
  taxRate: number | string;
  isVeg: boolean;
  available: boolean;
  isBestseller?: boolean;
  station?: string;
  prepTime?: number;
  imageUrl?: string | null;
  category?: { id: string; name: string; nameTa?: string | null } | null;
  variants?: { id: string; name: string; priceDelta: number | string; available: boolean }[];
  addonGroups?: {
    id: string;
    name: string;
    addons: { id: string; name: string; price?: number | string; priceMinor?: number | string }[];
  }[];
}

export interface CategoryRecord {
  id: string;
  name: string;
  nameTa?: string | null;
  sortOrder: number;
  active?: boolean;
}

export interface FloorRecord {
  id: string;
  name: string;
  sortOrder: number;
  tables: DiningTable[];
}

export interface OrderRecord {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  type: string;
  total: number | string;
  subtotal?: number | string;
  tax?: number | string;
  createdAt: string;
  table?: { number?: string } | null;
  customer?: { name?: string } | null;
  items?: Record<string, unknown>[];
  payments?: Record<string, unknown>[];
}

export interface KitchenTicket {
  id: string;
  orderId: string;
  station: string;
  status: string;
  createdAt: string;
  startedAt?: string | null;
  readyAt?: string | null;
  order?: OrderRecord & { table?: { number?: string } | null };
}

export interface CustomerRecord {
  id: string;
  name: string;
  phone?: string | null;
  email?: string | null;
  loyaltyPoints?: number | null;
  createdAt?: string;
}

export interface InventoryRecord {
  id: string;
  ingredientId: string;
  quantity: number | string;
  ingredient?: { name: string; unit?: string; minStock?: number | string } | null;
}

export interface StaffRecord {
  id: string;
  name: string;
  email: string;
  active: boolean;
  role?: { name: string } | null;
  branch?: { name: string } | null;
}

export interface BranchRecord {
  id: string;
  name: string;
  code?: string;
}

interface TaxConfig {
  id: string;
  cgst: number | string;
  sgst: number | string;
  igst: number | string;
  active: boolean;
}

const keys = {
  dashboard: (branchId?: string) => ["dashboard", branchId ?? "all"] as const,
  menu: ["menu-items"] as const,
  categories: ["categories"] as const,
  floors: ["floors"] as const,
  orders: (status?: string) => ["orders", status ?? "all"] as const,
  kitchen: (station?: string) => ["kitchen", station ?? "all"] as const,
  customers: (search: string) => ["customers", search] as const,
  inventory: (branchId?: string) => ["inventory", branchId ?? "all"] as const,
  staff: ["staff"] as const,
  branches: ["branches"] as const,
  taxConfigs: ["tax-configs"] as const,
  payments: (orderId: string) => ["payments", orderId] as const,
};

function useBranchId(): string | undefined {
  const preferredBranchId = usePreferencesStore((state) => state.branchId);
  const { user } = useAuth();
  // Branch-bound accounts cannot widen a report or inventory filter by changing
  // a locally persisted preference.
  return resolveRequestBranchId(user?.branchId, preferredBranchId);
}

export function useDashboard() {
  const branchId = useBranchId();
  return useQuery({
    queryKey: keys.dashboard(branchId),
    queryFn: () =>
      api.get<DashboardData>(`${API_ROUTES.reports.dashboard}${branchId ? `?branchId=${branchId}` : ""}`),
  });
}

export function useMenuItems() {
  return useQuery({ queryKey: keys.menu, queryFn: () => api.get<MenuItemRecord[]>(API_ROUTES.menuItems) });
}

export function useCategories() {
  return useQuery({
    queryKey: keys.categories,
    queryFn: () => api.get<CategoryRecord[]>(API_ROUTES.categories),
  });
}

export function useFloors() {
  return useQuery({ queryKey: keys.floors, queryFn: () => api.get<FloorRecord[]>(API_ROUTES.floors) });
}

export function useOrders(status?: OrderStatus) {
  return useQuery({
    queryKey: keys.orders(status),
    queryFn: () =>
      api.get<OrderRecord[]>(
        `${API_ROUTES.orders}${status ? `?status=${status}` : ""}`,
      ),
  });
}

export function useOrderPayments(orderId: string) {
  return useQuery({
    queryKey: keys.payments(orderId),
    queryFn: () => api.get<Record<string, unknown>[]>(`${API_ROUTES.payments}/order/${orderId}`),
    enabled: Boolean(orderId),
  });
}

export function useKitchenTickets(station?: string) {
  return useQuery({
    queryKey: keys.kitchen(station),
    queryFn: () =>
      api.get<KitchenTicket[]>(
        `${API_ROUTES.kitchen}${station ? `?station=${station}` : ""}`,
      ),
  });
}

export function useCustomers(search: string) {
  return useQuery({
    queryKey: keys.customers(search),
    queryFn: () =>
      api.get<CustomerRecord[]>(
        `${API_ROUTES.customers}${search ? `?search=${encodeURIComponent(search)}` : ""}`,
      ),
  });
}

export function useInventory() {
  const branchId = useBranchId();
  return useQuery({
    queryKey: keys.inventory(branchId),
    queryFn: () =>
      api.get<InventoryRecord[]>(
        `${API_ROUTES.inventory}${branchId ? `?branchId=${branchId}` : ""}`,
      ),
  });
}

export function useStaff() {
  return useQuery({ queryKey: keys.staff, queryFn: () => api.get<StaffRecord[]>(API_ROUTES.users) });
}

export function useBranches() {
  return useQuery({
    queryKey: keys.branches,
    queryFn: () => api.get<BranchRecord[]>(API_ROUTES.branches),
  });
}

function useTaxConfigs() {
  return useQuery({
    queryKey: keys.taxConfigs,
    queryFn: () => api.get<TaxConfig[]>(`${API_ROUTES.payments}/tax-configs`),
    staleTime: 5 * 60_000,
  });
}

/** GST rule used by shared business logic for every cart calculation. */
export function useDefaultTaxRule(): TaxRule {
  const { data } = useTaxConfigs();
  const active = data?.find((config) => config.active) ?? data?.[0];
  if (!active) {
    return { cgstRate: 9, sgstRate: 9, igstRate: 18, mode: "EXCLUSIVE", interState: false };
  }
  return {
    cgstRate: Number(active.cgst),
    sgstRate: Number(active.sgst),
    igstRate: Number(active.igst),
    mode: "EXCLUSIVE",
    interState: false,
  };
}

export function useCreateOrder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateOrderPayload) =>
      api.post<OrderRecord>(API_ROUTES.orders, toBackendOrderBody(input), {
        headers: { "Idempotency-Key": input.idempotencyKey },
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["orders"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
}

export function useRecordPayment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: RecordPaymentInput) => postRecordPayment(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["orders"] });
      void queryClient.invalidateQueries({ queryKey: ["payments"] });
    },
  });
}

export function useUpdateKitchenStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ ticketId, status }: { ticketId: string; status: string }) =>
      api.patch<KitchenTicket>(`${API_ROUTES.kitchen}/${ticketId}`, { status }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["kitchen"] }),
  });
}

export function useUpdateOrderStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ orderId, status }: { orderId: string; status: OrderStatus }) =>
      api.patch<OrderRecord>(`${API_ROUTES.orders}/${orderId}/status`, { status }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["orders"] }),
  });
}

export function useUpdateTableStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ tableId, status }: { tableId: string; status: string }) =>
      api.request<DiningTable>(`${API_ROUTES.floors}/tables/${tableId}`, {
        method: "PUT",
        body: { status },
      }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["floors"] }),
  });
}
