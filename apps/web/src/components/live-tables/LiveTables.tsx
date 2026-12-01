"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import FloorCanvas from "./FloorCanvas";
import OrderPanel from "./OrderPanel";
import SeatsBar from "./SeatsBar";
import { FLOORS } from "@/lib/live-tables/sample-data";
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

export default function LiveTables() {
  const [activeFloorId, setActiveFloorId] = useState(FLOORS[0].id);
  const [selectedTableId, setSelectedTableId] = useState<string | null>("T-04");
  const now = useSyncExternalStore(subscribeClock, readClock, readServerClock) || null;

  const floor = useMemo(
    () => FLOORS.find((candidate) => candidate.id === activeFloorId) ?? FLOORS[0],
    [activeFloorId],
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

  return (
    <div className="min-h-full bg-live-background">
      <div className="mx-auto w-full rounded-[20px] bg-live-surface p-4 shadow-[0_18px_45px_-30px_rgba(17,24,39,0.45)] sm:p-6">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,72fr)_minmax(320px,28fr)]">
          <section className="min-w-0" aria-label="Floor plan">
            <FloorCanvas
              floor={floor}
              floors={FLOORS}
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
          />
        </div>
      </div>
    </div>
  );
}
