export const KITCHEN_STATIONS = ["MAIN", "GRILL", "BEVERAGES", "DESSERTS", "BAKERY"] as const;

export const KITCHEN_TICKET_STATUSES = [
  "NEW",
  "ACCEPTED",
  "PREPARING",
  "READY",
  "COMPLETED",
] as const;

export type KitchenStation = (typeof KITCHEN_STATIONS)[number];
export type StationSelection = KitchenStation | "";
export type KitchenTicketStatus = (typeof KITCHEN_TICKET_STATUSES)[number];

export interface KitchenOrderItem {
  id: string;
  quantity: number;
  notes?: string | null;
  menuItem?: { name?: string | null } | null;
}

export interface KitchenOrderSummary {
  id: string;
  orderNumber?: string | null;
  table?: { number?: string | number | null } | null;
  items?: KitchenOrderItem[] | null;
  priority?: number | null;
}

export interface KitchenTicket {
  id: string;
  orderId: string;
  station: string;
  status: string;
  priority: number;
  createdAt: string;
  startedAt?: string | null;
  readyAt?: string | null;
  order?: KitchenOrderSummary | null;
}
