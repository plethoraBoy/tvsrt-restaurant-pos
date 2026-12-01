export type TableShape = "square" | "wide" | "tall";

export type TableStatus = "free" | "reserved" | "seated";

export interface OrderItem {
  name: string;
  qty: number;
  amount: number;
  note?: string;
  state: "served" | "in pass";
}

export interface TableOrder {
  number: number;
  openedAt: string;
  items: OrderItem[];
}

export interface Seats {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export interface LiveTable {
  id: string;
  name: string;
  shape: TableShape;
  x: number;
  y: number;
  w: number;
  h: number;
  seats: Seats;
  status: TableStatus;
  guests?: number;
  guestName?: string;
  reservedAt?: string;
  order?: TableOrder;
  /** Bar counters render stools instead of chairs and stay out of seat stats. */
  kind?: "bar";
  stoolsSeated?: number;
  note?: string;
}

export interface ZoneLabel {
  text: string;
  x: number;
  y: number;
}

export interface Floor {
  id: string;
  name: string;
  tables: LiveTable[];
  zoneLabels: ZoneLabel[];
}
