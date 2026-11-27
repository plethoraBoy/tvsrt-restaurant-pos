import { useEffect } from "react";
import { AppState } from "react-native";
import { useSessionStore } from "@/store/session";
import { probeConnection } from "./probe";

/**
 * Apply saved pairing details on launch and re-probe when the app returns to
 * the foreground. Failures only change the badge — never the current screen.
 */
export function useAutoReconnect(): void {
  const status = useSessionStore((state) => state.status);
  const configured = useSessionStore((state) => state.configured);
  const serverUrl = useSessionStore((state) => state.serverUrl);
  const pairingToken = useSessionStore((state) => state.pairingToken);
  const setConnectionStatus = useSessionStore((state) => state.setConnectionStatus);

  useEffect(() => {
    if (status !== "ready" || !configured || !serverUrl) return;
    let active = true;
    const probe = () => {
      void probeConnection(serverUrl, pairingToken).then((result) => {
        if (active) setConnectionStatus(result.status);
      });
    };
    probe();
    const subscription = AppState.addEventListener("change", (next) => {
      if (next === "active") probe();
    });
    return () => {
      active = false;
      subscription.remove();
    };
  }, [configured, pairingToken, serverUrl, setConnectionStatus, status]);
}
