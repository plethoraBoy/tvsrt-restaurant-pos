"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import FloorCanvas from "./FloorCanvas";
import OrderPanel from "./OrderPanel";
import SeatsBar from "./SeatsBar";
import { FLOORS } from "@/lib/live-tables/sample-data";
import type { Floor, OrderItem } from "@/lib/live-tables/types";
import { floorStats } from "@/lib/live-tables/utils";

/** Minute clock. An external store keeps the tick out of effect setState, and
 * the server snapshot of 0 means times only render after mount. */
let clock = 0;
let clockTimer: ReturnType<typeof setInterval> | undefined;
const clockListeners = new Set<() => void>();

function subscribeClock(listener: () => void) {
  clockListeners.add(listener);
  if (!clockTimer) {
    clock = Date.now();
    clockTimer = setInterval(() => {
      clock = Date.now();
      clockListeners.forEach((notify) => notify());
    }, 60_000);
  }
  listener();
  return () => {
    clockListeners.delete(listener);
    if (!clockListeners.size && clockTimer) {
      clearInterval(clockTimer);
      clockTimer = undefined;
    }
  };
}

const readClock = () => clock;
const readServerClock = () => 0;

function mergeOrderItem(items: OrderItem[], incoming: OrderItem): OrderItem[] {
  const idx = items.findIndex((item) => item.name.toLowerCase() === incoming.name.toLowerCase());
  if (idx < 0) return [...items, incoming];
  return items.map((item, i) => {
    if (i !== idx) return item;
    const unit = item.qty > 0 ? item.amount / item.qty : incoming.amount / Math.max(1, incoming.qty);
    const qty = item.qty + incoming.qty;
    return {
      ...item,
      qty,
      amount: Math.round(unit * qty),
      note: item.note ?? incoming.note,
      state: item.state === "in pass" || incoming.state === "in pass" ? "in pass" : "served",
    };
  });
}

export default function LiveTables() {
  const [floors, setFloors] = useState<Floor[]>(FLOORS);
  const [activeFloorId, setActiveFloorId] = useState(FLOORS[0].id);
  const [selectedTableId, setSelectedTableId] = useState<string | null>("T-04");
  const now = useSyncExternalStore(subscribeClock, readClock, readServerClock) || null;

  const floor = useMemo(
    () => floors.find((candidate) => candidate.id === activeFloorId) ?? floors[0],
    [floors, activeFloorId],
  );
  const stats = useMemo(() => floorStats(floor), [floor]);
  const selectedTable = useMemo(
    () => floor.tables.find((table) => table.id === selectedTableId) ?? null,
    [floor, selectedTableId],
  );

  const changeFloor = (floorId: string) => {
    setActiveFloorId(floorId);
    setSelectedTableId(null);
  };

  const addItemToTable = (tableId: string, incoming: OrderItem) => {
    setFloors((current) =>
      current.map((f) => ({
        ...f,
        tables: f.tables.map((table) => {
          if (table.id !== tableId) return table;
          const order = table.order
            ? { ...table.order, items: mergeOrderItem(table.order.items, incoming) }
            : { number: 0, openedAt: new Date().toISOString(), items: [incoming] };
          return { ...table, status: "seated" as const, order };
        }),
      })),
    );
  };

  return (
    <div className="min-h-full bg-live-background">
      <div className="mx-auto w-full rounded-[20px] bg-live-surface p-4 shadow-[0_18px_45px_-30px_rgba(17,24,39,0.45)] sm:p-6">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,72fr)_minmax(320px,28fr)]">
          <section className="min-w-0" aria-label="Floor plan">
            <FloorCanvas
              floor={floor}
              floors={floors}
              selectedTableId={selectedTableId}
              now={now}
              onSelectTable={setSelectedTableId}
              onFloorChange={changeFloor}
            />
            <SeatsBar stats={stats} />
          </section>
          <OrderPanel
            table={selectedTable}
            now={now}
            onClose={() => setSelectedTableId(null)}
            onAddItem={addItemToTable}
          />
        </div>
      </div>
    </div>
  );
}
