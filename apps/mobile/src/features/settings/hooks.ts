/** Reuses the pairing probe to check the saved server from Settings. */

import { useMutation } from "@tanstack/react-query";
import { probeConnection } from "@/features/connection/probe";
import { friendlyMessage } from "@/lib/api/errors";
import { useSessionStore } from "@/store/session";

export interface ServerProbeInput {
  serverUrl: string | null;
  pairingToken: string | null;
}

export function useServerProbe() {
  const setConnectionStatus = useSessionStore((state) => state.setConnectionStatus);
  return useMutation({
    mutationFn: async ({ serverUrl, pairingToken }: ServerProbeInput) => {
      if (!serverUrl) throw new Error("No server is configured. Scan the desktop QR code first.");
      const result = await probeConnection(serverUrl, pairingToken ?? "");
      setConnectionStatus(result.status);
      if (result.status !== "online") {
        throw new Error(
          result.status === "pairing-invalid" ? friendlyMessage("PAIRING_INVALID") : friendlyMessage("NETWORK_ERROR"),
        );
      }
      return result;
    },
  });
}
