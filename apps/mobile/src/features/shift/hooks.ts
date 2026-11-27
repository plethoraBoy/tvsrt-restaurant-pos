/** TanStack Query hooks for shift open/close. */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PERMISSIONS } from "@restaurant-pos/shared";
import { posApi } from "@/lib/api/client";
import { useAccess } from "@/providers/AccessProvider";
import { useSessionStore } from "@/store/session";
import { SHIFT_MANAGE_PERMISSION } from "@/features/settings/screenAccess";
import { fetchShifts, postOpenShift, putCloseShift, shiftKeys } from "./balance";

export function useShifts() {
  const { can } = useAccess();
  const authenticated = useSessionStore((state) => state.authenticated);
  return useQuery({
    queryKey: shiftKeys.list(),
    queryFn: ({ signal }) => fetchShifts(posApi, { signal }),
    enabled: authenticated && can(PERMISSIONS.staff.view),
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  });
}

function assertCanManage(can: (permission: string) => boolean) {
  if (!can(SHIFT_MANAGE_PERMISSION)) throw new Error("Your role can't open or close shifts. Ask a manager.");
}

export function useOpenShift() {
  const queryClient = useQueryClient();
  const { can } = useAccess();
  return useMutation({
    mutationFn: (openingCashMinor: number) => {
      assertCanManage(can);
      return postOpenShift(posApi, openingCashMinor);
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: shiftKeys.all }),
  });
}

export function useCloseShift() {
  const queryClient = useQueryClient();
  const { can } = useAccess();
  return useMutation({
    mutationFn: ({ shiftId, closingCashMinor }: { shiftId: string; closingCashMinor: number }) => {
      assertCanManage(can);
      return putCloseShift(posApi, shiftId, closingCashMinor);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: shiftKeys.all });
      void queryClient.invalidateQueries({ queryKey: ["pos", "reports"] });
    },
  });
}
