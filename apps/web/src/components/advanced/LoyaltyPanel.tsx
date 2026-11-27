"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Button, Field, Input, Switch, useToast } from "@restaurant-pos/ui";
import api from "@/lib/api";
import { ErrorState, LoadingState } from "@/components/common/PageStates";
import { usePermissions } from "@/hooks/usePermissions";
import {
  DEFAULT_LOYALTY_CONFIG,
  normalizeLoyaltyConfig,
  normalizeLoyaltyFormValue,
  validateLoyaltyConfig,
} from "./loyaltyHelpers";
import type { LoyaltyConfig } from "./types";
import AccessDenied from "./AccessDenied";

const LOYALTY_KEY = ["advanced", "loyalty", "config"] as const;

type NumericField = Exclude<keyof LoyaltyConfig, "active">;

export default function LoyaltyPanel() {
  const t = useTranslations("business");
  const tCommon = useTranslations("common");
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { can } = usePermissions();
  const canView = can("loyalty.view");
  const canConfigure = can("loyalty.configure");

  const [override, setOverride] = useState<LoyaltyConfig | null>(null);

  const configQuery = useQuery({
    queryKey: LOYALTY_KEY,
    queryFn: async () => normalizeLoyaltyConfig((await api.get("/loyalty/config")).data),
    enabled: canView,
  });

  const form = override ?? configQuery.data ?? DEFAULT_LOYALTY_CONFIG;
  const updateField = (field: keyof LoyaltyConfig, value: number | boolean) => {
    setOverride({ ...form, [field]: value } as LoyaltyConfig);
  };

  const errors = validateLoyaltyConfig(form);
  const invalid = Object.keys(errors).length > 0;

  const save = useMutation({
    mutationFn: async () => (await api.put<LoyaltyConfig>("/loyalty/config", form)).data,
    onSuccess: (saved) => {
      setOverride(null);
      queryClient.setQueryData(LOYALTY_KEY, normalizeLoyaltyConfig(saved));
      void queryClient.invalidateQueries({ queryKey: LOYALTY_KEY });
      toast({ title: tCommon("states.success"), tone: "success" });
    },
    onError: () => toast({ title: tCommon("states.error"), tone: "error" }),
  });

  if (!canView) return <AccessDenied />;

  const numericFields: Array<{ field: NumericField; label: string; step: string }> = [
    { field: "earnRate", label: t("loyalty.earnRate"), step: "0.01" },
    { field: "redeemRate", label: t("loyalty.redeemRate"), step: "0.01" },
    { field: "minRedeemPoints", label: t("loyalty.minRedeem"), step: "1" },
    { field: "expiryDays", label: t("loyalty.expiryDays"), step: "1" },
  ];

  return (
    <section className="panel max-w-3xl">
      <div className="panel-header">
        <h2 className="section-title">{t("loyalty.subtitle")}</h2>
      </div>
      <div className="panel-body space-y-4">
        {configQuery.isLoading ? <LoadingState label={tCommon("states.loading")} /> : null}
        {configQuery.isError ? <ErrorState label={tCommon("states.error")} /> : null}

        <div className="grid gap-4 sm:grid-cols-2">
          {numericFields.map(({ field, label, step }) => (
            <Field key={field} label={label} htmlFor={`loyalty-${field}`} error={errors[field]}>
              <Input
                id={`loyalty-${field}`}
                type="number"
                step={step}
                className="tabular-nums"
                value={String(form[field])}
                disabled={!canConfigure}
                aria-invalid={Boolean(errors[field])}
                onChange={(event) =>
                  updateField(field, normalizeLoyaltyFormValue(field, event.target.value))
                }
              />
            </Field>
          ))}
        </div>

        <div className="rounded-[var(--radius-md)] border border-line bg-surface p-3">
          <Switch
            label={t("common.status")}
            description={canConfigure ? tCommon("actions.edit") : undefined}
            checked={form.active}
            disabled={!canConfigure}
            onCheckedChange={(active) => updateField("active", active)}
          />
        </div>

        {canConfigure ? (
          <div className="toolbar border-t border-line pt-4">
            <Button
              type="button"
              isPending={save.isPending}
              disabled={invalid || configQuery.isLoading}
              onClick={() => save.mutate()}
            >
              {tCommon("actions.save")}
            </Button>
          </div>
        ) : null}
      </div>
    </section>
  );
}
