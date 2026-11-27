import { createContext, useContext, type ReactNode } from "react";
import { useSyncEngine, type SyncEngine } from "@/hooks/useSyncEngine";

const SyncContext = createContext<SyncEngine | null>(null);

export function SyncProvider({ children }: { children: ReactNode }) {
  const engine = useSyncEngine();
  return <SyncContext.Provider value={engine}>{children}</SyncContext.Provider>;
}

export function useSync(): SyncEngine {
  const value = useContext(SyncContext);
  if (!value) throw new Error("useSync must be used inside SyncProvider");
  return value;
}
