import { useMutation } from "@tanstack/react-query";
import { haptic } from "@/components/design-system";
import { posApi, posRequest } from "@/lib/api/client";
import { toPosApiError } from "@/lib/api/errors";
import { useSessionStore } from "@/store/session";
import { toPinLoginRequest, toPinLoginResult, type PinLoginInput, type PinLoginResult } from "./pinRequest";

/** POST /api/auth/pin-login with the pairing header on every attempt. */
export function usePinLogin() {
  const signIn = useSessionStore((state) => state.signIn);

  return useMutation({
    mutationFn: async (input: PinLoginInput): Promise<PinLoginResult> => {
      try {
        const body = toPinLoginRequest(input);
        const response = await posRequest(() =>
          posApi.post<unknown>("/auth/pin-login", body, { skipAuth: true, timeoutMs: 12000 }),
        );
        const result = toPinLoginResult(response);
        await signIn(result);
        haptic("success");
        return result;
      } catch (error) {
        haptic("error");
        throw toPosApiError(error);
      }
    },
  });
}
