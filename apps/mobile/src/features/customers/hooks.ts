/** Source: apps/web/src/app/[locale]/(app)/customers/page.tsx and packages/validation/src/index.ts. */

import { API_ROUTES } from "@restaurant-pos/configuration";
import { customerSchema } from "@restaurant-pos/validation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { ACTION_PERMISSIONS } from "@/lib/access";
import { posApi, posRequest } from "@/lib/api/client";
import { translateKnownMessage } from "@/lib/messages";
import { useAccess } from "@/providers/AccessProvider";
import { useLocale } from "@/providers/LocaleProvider";
import { useCustomers, type CustomerRecord } from "@/hooks/useApiQueries";

export interface CustomerFormInput {
  name: string;
  phone: string;
  email: string;
}

/** Ported validation: customerSchema is the same shared schema the old route used. */
export function useCustomerFormValidator() {
  const { locale } = useLocale();
  return useCallback(
    (input: CustomerFormInput): { data?: ReturnType<typeof customerSchema.parse>; error?: string } => {
      const parsed = customerSchema.safeParse({
        name: input.name,
        phone: input.phone.trim() || undefined,
        email: input.email.trim() || undefined,
      });
      if (!parsed.success) {
        return {
          error: translateKnownMessage(locale, parsed.error.issues[0]?.message, "validation.name.required"),
        };
      }
      return { data: parsed.data };
    },
    [locale],
  );
}

export function useCustomersScreenData(search: string) {
  const queryClient = useQueryClient();
  const { can } = useAccess();
  const canManage = can(ACTION_PERMISSIONS.manageCustomers);
  const customers = useCustomers(search);
  const validate = useCustomerFormValidator();

  const invalidate = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ["customers"] });
  }, [queryClient]);

  const create = useMutation({
    mutationFn: (payload: unknown) => posRequest(() => posApi.post<CustomerRecord>(API_ROUTES.customers, payload)),
    onSuccess: invalidate,
  });

  const update = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: unknown }) =>
      posRequest(() =>
        posApi.request<CustomerRecord>(`${API_ROUTES.customers}/${id}`, { method: "PUT", body: payload }),
      ),
    onSuccess: invalidate,
  });

  // Both endpoints already exist on the backend and require customers.manage.
  const loyalty = useMutation({
    mutationFn: ({ customerId, points, type }: { customerId: string; points: number; type: "EARN" | "REDEEM" }) =>
      posRequest(() =>
        posApi.post<CustomerRecord>(`${API_ROUTES.customers}/${customerId}/loyalty`, { points, type }),
      ),
    onSuccess: invalidate,
  });

  const feedback = useMutation({
    mutationFn: ({ customerId, rating, comment }: { customerId: string; rating: number; comment: string }) =>
      posRequest(() =>
        posApi.post(`${API_ROUTES.customers}/feedback`, { customerId, rating, comment }),
      ),
  });

  return { canManage, customers, validate, create, update, loyalty, feedback };
}
