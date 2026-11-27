"use client";

import { useCallback, useEffect, useState } from "react";
import {
  getPosHardwareBridge,
  printerStatusMessage,
  resolvePrinterStatus,
  type HardwareStatusView,
  type PrinterStatus,
} from "@/lib/pos/hardware";

export interface PosHardwareStatus {
  bridgeAvailable: boolean;
  printer: PrinterStatus;
  message?: string;
  refresh: () => Promise<void>;
}

const UNAVAILABLE: PosHardwareStatus = {
  bridgeAvailable: false,
  printer: "unavailable",
  refresh: async () => undefined,
};

/** Reads real desktop hardware state. No bridge means no claimed printer status. */
export function usePosHardwareStatus(): PosHardwareStatus {
  const [status, setStatus] = useState<HardwareStatusView | null>(null);
  const [bridgeAvailable, setBridgeAvailable] = useState(false);

  const refresh = useCallback(async () => {
    const bridge = getPosHardwareBridge();
    if (!bridge) {
      setBridgeAvailable(false);
      setStatus(null);
      return;
    }
    setBridgeAvailable(true);
    try {
      setStatus(await bridge.getStatus());
    } catch {
      setStatus(null);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const bridge = getPosHardwareBridge();
    if (!bridge) {
      queueMicrotask(() => {
        if (!active) return;
        setBridgeAvailable(false);
        setStatus(null);
      });
      return () => {
        active = false;
      };
    }
    queueMicrotask(() => {
      if (active) setBridgeAvailable(true);
    });
    void bridge.getStatus().then(
      (value) => {
        if (active) setStatus(value);
      },
      () => {
        if (active) setStatus(null);
      },
    );
    const unsubscribe = bridge.onStatus((value) => {
      if (active) setStatus(value);
    });
    return () => {
      active = false;
      if (typeof unsubscribe === "function") unsubscribe();
    };
  }, []);

  if (!bridgeAvailable) return { ...UNAVAILABLE, refresh };
  return {
    bridgeAvailable: true,
    printer: resolvePrinterStatus(status),
    message: printerStatusMessage(status),
    refresh,
  };
}
