import api from "@/lib/api";
import type { GridPoint } from "./layout";
import type {
  CreateSplitsPayload,
  DiningTable,
  Floor,
  MergeGroup,
  NumericValue,
  OrderSummary,
  SettleSplitPayload,
  SplitPlan,
  TableStatus,
} from "./types";
import type { CreateTableInput } from "./validation";

export async function fetchFloors(branchId?: string): Promise<Floor[]> {
  return (await api.get<Floor[]>("/floors", { params: { branchId } })).data;
}

export async function createFloor(input: { name: string; branchId?: string }): Promise<Floor> {
  return (await api.post<Floor>("/floors", input)).data;
}

export async function deleteFloor(id: string): Promise<void> {
  await api.delete(`/floors/${id}`);
}

export async function fetchMergeGroups(floorId?: string): Promise<MergeGroup[]> {
  return (await api.get<MergeGroup[]>("/floors/merge-groups", { params: { floorId } })).data;
}

export async function fetchOrdersByTables(tableIds: readonly string[]): Promise<OrderSummary[]> {
  return (await api.get<OrderSummary[]>("/orders/by-tables", { params: { tableIds: tableIds.join(",") } })).data;
}

export interface OrderItemDetail {
  id: string;
  quantity: number;
  total: NumericValue;
  variantName?: string | null;
  menuItem?: { name?: string } | null;
}

export async function fetchOrderDetail(order: OrderSummary): Promise<{ items?: OrderItemDetail[] | null }> {
  // The detail route fails on some live orders; the list route returns the
  // same item rows when filtered by order number.
  const response = (await api.get<{ items?: Array<OrderSummary & { items?: OrderItemDetail[] | null }> }>("/orders", {
    params: { search: order.orderNumber },
  })).data;
  const match = response.items?.find((item) => item.id === order.id) ?? response.items?.[0];
  return { items: match?.items ?? [] };
}

export async function createTable(payload: CreateTableInput): Promise<DiningTable> {
  return (await api.post<DiningTable>("/floors/tables", payload)).data;
}

export async function updateTablePosition(id: string, point: GridPoint): Promise<DiningTable> {
  return (await api.patch<DiningTable>(`/floors/tables/${id}/position`, point)).data;
}

export async function updateTableStatus(id: string, status: TableStatus): Promise<DiningTable> {
  return (await api.put<DiningTable>(`/floors/tables/${id}`, { status })).data;
}

export async function updateTable(id: string, input: Partial<{ number: string; status: TableStatus; capacity: number; posX: number; posY: number; shape: string }>): Promise<DiningTable> {
  return (await api.put<DiningTable>(`/floors/tables/${id}`, input)).data;
}

export async function moveTableToFloor(id: string, floorId: string): Promise<DiningTable> {
  return (await api.patch<DiningTable>(`/floors/tables/${id}/floor`, { floorId })).data;
}

export async function deleteTable(id: string): Promise<void> {
  await api.delete(`/floors/tables/${id}`);
}

export async function mergeTables(input: {
  tableIds: string[];
  primaryTableId: string;
}): Promise<{ group: MergeGroup; tables: DiningTable[] }> {
  return (await api.post<{ group: MergeGroup; tables: DiningTable[] }>("/floors/tables/merge", input)).data;
}

export async function unmergeTables(groupId: string): Promise<MergeGroup> {
  return (await api.post<MergeGroup>("/floors/tables/unmerge", { groupId })).data;
}

export async function transferOrder(orderId: string, toTableId: string): Promise<OrderSummary> {
  return (await api.post<OrderSummary>(`/orders/${orderId}/transfer-table`, { tableId: toTableId })).data;
}

export async function linkOrder(orderId: string, tableId: string): Promise<OrderSummary> {
  return (await api.post<OrderSummary>(`/orders/${orderId}/link-table`, { tableId })).data;
}

export async function unlinkOrder(orderId: string): Promise<OrderSummary> {
  return (await api.post<OrderSummary>(`/orders/${orderId}/unlink-table`, {})).data;
}

export async function fetchSplits(orderId: string): Promise<SplitPlan> {
  return (await api.get<SplitPlan>(`/orders/${orderId}/splits`)).data;
}

export async function createSplits(orderId: string, payload: CreateSplitsPayload): Promise<SplitPlan> {
  return (await api.post<SplitPlan>(`/orders/${orderId}/splits`, payload)).data;
}

export async function settleSplit(orderId: string, splitId: string, payload: SettleSplitPayload): Promise<SplitPlan> {
  return (await api.post<SplitPlan>(`/orders/${orderId}/splits/${splitId}/settle`, payload)).data;
}
