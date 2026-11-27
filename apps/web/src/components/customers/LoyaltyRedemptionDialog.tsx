"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  ErrorMessage,
  Field,
  Input,
} from "@restaurant-pos/ui";
import { DialogActions } from "@/components/common/DialogActions";
import api from "@/lib/api";
import { queryKeys } from "@/lib/query/keys";
import {
  availablePoints,
  validateRedemption,
  type RedemptionError,
} from "@/lib/customers/loyalty";
import type { CustomerSummary } from "@/lib/customers/types";

const errorKeys: Record<RedemptionError, string> = {
  selectCustomer: "customers.redeem.errorSelect",
  invalidPoints: "customers.redeem.errorInvalid",
  nonPositivePoints: "customers.redeem.errorNonPositive",
  insufficientPoints: "customers.redeem.errorInsufficient",
};

interface Props {
  customers: CustomerSummary[];
  initialCustomerId?: string;
  onClose: () => void;
  onSuccess: () => void;
}

export default function LoyaltyRedemptionDialog({
  customers,
  initialCustomerId,
  onClose,
  onSuccess,
}: Props) {
  const t = useTranslations();
  const queryClient = useQueryClient();
  const [customerId, setCustomerId] = useState(initialCustomerId ?? "");
  const [points, setPoints] = useState("");
  const [validationError, setValidationError] = useState<RedemptionError | null>(null);

  const selected = customers.find((customer) => customer.id === customerId) ?? null;

  const redeem = useMutation({
    mutationFn: async (payload: { customerId: string; points: number }) =>
      (await api.post<CustomerSummary>(`/customers/${payload.customerId}/loyalty`, {
        points: payload.points,
        type: "REDEEM",
      })).data,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.customers.all() });
      onSuccess();
      onClose();
    },
  });

  const submit = () => {
    const result = validateRedemption(points, selected);
    if (!result.ok) {
      setValidationError(result.error);
      return;
    }
    setValidationError(null);
    redeem.mutate({ customerId, points: result.payload.points });
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent closeLabel={t("common.actions.close")}>
        <DialogHeader>
          <DialogTitle>{t("customers.redeem.title")}</DialogTitle>
        </DialogHeader>

        <div className="grid gap-4">
          <Field label={t("customers.fields.selectCustomer")} htmlFor="redeem-customer">
            <select
              id="redeem-customer"
              className="control-input w-full min-w-0 w-full min-w-0"
              value={customerId}
              onChange={(event) => {
                setCustomerId(event.target.value);
                setValidationError(null);
              }}
            >
              <option value="">{t("customers.fields.selectCustomer")}</option>
              {customers.map((customer) => (
                <option key={customer.id} value={customer.id}>
                  {customer.name}
                </option>
              ))}
            </select>
          </Field>

          <div className="rounded-[var(--radius-md)] border border-line bg-surface px-3 py-2">
            <p className="field-help mb-0 tabular-nums">
              {t("customers.redeem.available", { points: availablePoints(selected) })}
            </p>
          </div>

          <Field label={t("customers.fields.loyaltyPoints")} htmlFor="redeem-points">
            <Input
              id="redeem-points"
              type="number"
              min={1}
              step={1}
              className="tabular-nums"
              value={points}
              onChange={(event) => {
                setPoints(event.target.value);
                setValidationError(null);
              }}
            />
          </Field>
        </div>

        {validationError && (
          <ErrorMessage>{t(errorKeys[validationError])}</ErrorMessage>
        )}
        {redeem.isError && (
          <ErrorMessage>{t("customers.redeem.errorFailed")}</ErrorMessage>
        )}

        <DialogActions
          cancelLabel={t("common.actions.cancel")}
          confirmLabel={t("customers.redeem.confirm")}
          onCancel={onClose}
          onConfirm={submit}
          disabled={redeem.isPending}
        />
      </DialogContent>
    </Dialog>
  );
}
