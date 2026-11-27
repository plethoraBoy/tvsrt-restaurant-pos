import { useMutation } from "@tanstack/react-query";
import { haptic } from "@/components/design-system";
import { friendlyMessage, type PosErrorCode } from "@/lib/api/errors";
import { useSessionStore } from "@/store/session";
import { probeConnection, type ProbeStatus } from "./probe";

function statusError(status: ProbeStatus): PosErrorCode {
  if (status === "pairing-invalid") return "PAIRING_INVALID";
  return "NETWORK_ERROR";
}

/** Connect action used by the pairing screen; keeps the live badge in sync. */
export function useConnection() {
  const configureConnection = useSessionStore((state) => state.configureConnection);
  const setConnectionStatus = useSessionStore((state) => state.setConnectionStatus);

  return useMutation({
    mutationFn: async (input: { serverUrl: string; pairingToken: string }) => {
      await configureConnection(input);
      const result = await probeConnection(input.serverUrl, input.pairingToken);
      setConnectionStatus(result.status);
      if (result.status !== "online") {
        haptic("error");
        throw new Error(friendlyMessage(statusError(result.status)));
      }
      haptic("success");
      return result;
    },
  });
}
