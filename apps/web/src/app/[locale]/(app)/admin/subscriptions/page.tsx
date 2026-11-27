"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Button, Field, Input, Select } from "@restaurant-pos/ui";
import api from "@/lib/api";
import { usePermissions } from "@/hooks/usePermissions";
import { useApiErrorMessage } from "@/hooks/useApiErrorMessage";
import { BusinessPageHeader } from "@/components/business/BusinessPageHeader";
import { EmptyState, ErrorState, LoadingState } from "@/components/common/PageStates";
import { StatusBadge } from "@/components/business/StatusBadge";

interface PlanFeature {
  featureKey: string;
  limitValue: number | null;
}

interface Plan {
  id: string;
  code: string;
  name: string;
  description: string | null;
  priceMinor: number;
  interval: string;
  active: boolean;
  features: PlanFeature[];
}

interface Subscription {
  id: string;
  status: string;
  plan: Plan;
  currentPeriodEnd: string | null;
}

interface RegisteredDevice {
  id: string;
  deviceId: string;
  label: string | null;
  role: string | null;
  active: boolean;
  lastSeenAt: string | null;
}

interface Tenant {
  id: string;
  slug: string;
  name: string;
  status: string;
  subscriptions: Subscription[];
  devices: RegisteredDevice[];
}

const emptyPlan = { code: "", name: "", priceMinor: "12000" };
const emptyTenant = { slug: "", name: "", billingEmail: "" };

export default function SubscriptionsPage() {
  const nav = useTranslations("nav");
  const common = useTranslations("common");
  const apiError = useApiErrorMessage();
  const queryClient = useQueryClient();
  const { can } = usePermissions();
  const canManage = can("roles.update");
  const [plan, setPlan] = useState(emptyPlan);
  const [tenant, setTenant] = useState(emptyTenant);
  const [selectedPlan, setSelectedPlan] = useState<Record<string, string>>({});
  const [featureDraft, setFeatureDraft] = useState<Record<string, string>>({});
  const [deviceDraft, setDeviceDraft] = useState<Record<string, string>>({});
  const [error, setError] = useState("");

  const plansQuery = useQuery({
    queryKey: ["saas", "plans"],
    queryFn: async () => (await api.get<Plan[]>("/plans")).data,
    enabled: can("roles.view"),
  });
  const tenantsQuery = useQuery({
    queryKey: ["saas", "tenants"],
    queryFn: async () => (await api.get<Tenant[]>("/tenants")).data,
    enabled: can("roles.view"),
  });

  const createPlan = useMutation({
    mutationFn: async () =>
      (
        await api.post("/plans", {
          code: plan.code.trim().toUpperCase(),
          name: plan.name.trim(),
          priceMinor: Math.round(Number(plan.priceMinor) * 100),
        })
      ).data,
    onSuccess: async () => {
      setPlan(emptyPlan);
      setError("");
      await queryClient.invalidateQueries({ queryKey: ["saas", "plans"] });
    },
    onError: (mutationError) => setError(apiError(mutationError)),
  });

  const createTenant = useMutation({
    mutationFn: async () => (await api.post("/tenants", tenant)).data,
    onSuccess: async () => {
      setTenant(emptyTenant);
      setError("");
      await queryClient.invalidateQueries({ queryKey: ["saas", "tenants"] });
    },
    onError: (mutationError) => setError(apiError(mutationError)),
  });

  const setSubscription = useMutation({
    mutationFn: async ({ tenantId, planId }: { tenantId: string; planId: string }) =>
      (await api.put(`/tenants/${tenantId}/subscription`, { planId })).data,
    onSuccess: async () => queryClient.invalidateQueries({ queryKey: ["saas", "tenants"] }),
    onError: (mutationError) => setError(apiError(mutationError)),
  });

  const saveFeatures = useMutation({
    mutationFn: async ({ planId, keys }: { planId: string; keys: string }) =>
      (
        await api.put(`/plans/${planId}/features`, {
          features: keys
            .split(",")
            .map((key) => key.trim())
            .filter(Boolean)
            .map((featureKey) => ({ featureKey, limitValue: null })),
        })
      ).data,
    onSuccess: async () => {
      setError("");
      setFeatureDraft({});
      await queryClient.invalidateQueries({ queryKey: ["saas", "plans"] });
    },
    onError: (mutationError) => setError(apiError(mutationError)),
  });

  const registerDevice = useMutation({
    mutationFn: async ({ tenantId, deviceId }: { tenantId: string; deviceId: string }) =>
      (await api.post(`/tenants/${tenantId}/devices`, { deviceId, label: deviceId })).data,
    onSuccess: async () => {
      setDeviceDraft({});
      setError("");
      await queryClient.invalidateQueries({ queryKey: ["saas", "tenants"] });
    },
    onError: (mutationError) => setError(apiError(mutationError)),
  });

  if (!can("roles.view")) {
    return (
      <div className="mx-auto w-full max-w-[var(--layout-content-max-width)] space-y-5">
        <BusinessPageHeader title={nav("subscriptionManagement")} subtitle="Plan and tenant administration" />
        <ErrorState label={common("states.error")} />
      </div>
    );
  }

  if (plansQuery.isPending || tenantsQuery.isPending) return <LoadingState label={common("states.loading")} />;
  if (plansQuery.isError || tenantsQuery.isError) return <ErrorState label={apiError(plansQuery.error)} />;

  const plans = plansQuery.data ?? [];
  const tenants = tenantsQuery.data ?? [];

  return (
    <div className="mx-auto w-full max-w-[var(--layout-content-max-width)] space-y-6">
      <BusinessPageHeader title={nav("subscriptionManagement")} subtitle="Plan and tenant administration" />
      {error ? (
        <div className="rounded-lg border border-destructive bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      ) : null}

      <section className="grid gap-5 lg:grid-cols-2">
        <div className="space-y-4 rounded-xl border border-border bg-card p-5">
          <h2 className="text-base font-semibold">Plans</h2>
          {canManage ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Code">
                <Input value={plan.code} onChange={(event) => setPlan({ ...plan, code: event.target.value })} placeholder="BASE" />
              </Field>
              <Field label="Name">
                <Input value={plan.name} onChange={(event) => setPlan({ ...plan, name: event.target.value })} placeholder="Base Plan" />
              </Field>
              <Field label="Monthly price (₹)">
                <Input value={plan.priceMinor} onChange={(event) => setPlan({ ...plan, priceMinor: event.target.value })} inputMode="numeric" />
              </Field>
              <div className="flex items-end">
                <Button
                  onClick={() => createPlan.mutate()}
                  disabled={!plan.code.trim() || !plan.name.trim() || createPlan.isPending}
                >
                  Add plan
                </Button>
              </div>
            </div>
          ) : null}
          <div className="space-y-2">
            {plans.length ? (
              plans.map((item) => (
                <div key={item.id} className="space-y-2 rounded-lg border border-border px-3 py-2">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{item.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {item.code} · ₹{(item.priceMinor / 100).toFixed(2)}/{item.interval.toLowerCase()}
                      </p>
                    </div>
                    <StatusBadge status={item.active ? "ACTIVE" : "INACTIVE"} />
                  </div>
                  {canManage ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <Input
                        className="min-w-48 flex-1"
                        value={featureDraft[item.id] ?? item.features.map((feature) => feature.featureKey).join(", ")}
                        onChange={(event) => setFeatureDraft({ ...featureDraft, [item.id]: event.target.value })}
                        placeholder="pos.sell, reports.view"
                        aria-label={`${item.name} features`}
                      />
                      <Button
                        variant="secondary"
                        disabled={saveFeatures.isPending}
                        onClick={() =>
                          saveFeatures.mutate({
                            planId: item.id,
                            keys: featureDraft[item.id] ?? item.features.map((feature) => feature.featureKey).join(", "),
                          })
                        }
                      >
                        Save features
                      </Button>
                    </div>
                  ) : null}
                </div>
              ))
            ) : (
              <EmptyState label="No plans configured" />
            )}
          </div>
        </div>

        <div className="space-y-4 rounded-xl border border-border bg-card p-5">
          <h2 className="text-base font-semibold">Tenants</h2>
          {canManage ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Slug">
                <Input value={tenant.slug} onChange={(event) => setTenant({ ...tenant, slug: event.target.value })} placeholder="acme-restaurants" />
              </Field>
              <Field label="Name">
                <Input value={tenant.name} onChange={(event) => setTenant({ ...tenant, name: event.target.value })} placeholder="Acme Restaurants" />
              </Field>
              <Field label="Billing email">
                <Input value={tenant.billingEmail} onChange={(event) => setTenant({ ...tenant, billingEmail: event.target.value })} />
              </Field>
              <div className="flex items-end">
                <Button
                  onClick={() => createTenant.mutate()}
                  disabled={!tenant.slug.trim() || !tenant.name.trim() || createTenant.isPending}
                >
                  Add tenant
                </Button>
              </div>
            </div>
          ) : null}
          <div className="space-y-2">
            {tenants.length ? (
              tenants.map((item) => {
                const active = item.subscriptions[0];
                const planId = selectedPlan[item.id] ?? active?.plan.id ?? plans[0]?.id ?? "";
                return (
                  <div key={item.id} className="space-y-2 rounded-lg border border-border px-3 py-2">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{item.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {item.slug} · {active?.plan.name ?? "No subscription"}
                        </p>
                      </div>
                      <StatusBadge status={item.status} />
                    </div>
                    {canManage && plans.length ? (
                      <div className="flex items-center gap-2">
                        <Select value={planId} onChange={(value) => setSelectedPlan({ ...selectedPlan, [item.id]: value })}>
                          {plans.map((option) => (
                            <option key={option.id} value={option.id}>
                              {option.name}
                            </option>
                          ))}
                        </Select>
                        <Button
                          variant="secondary"
                          disabled={setSubscription.isPending}
                          onClick={() => setSubscription.mutate({ tenantId: item.id, planId })}
                        >
                          Save plan
                        </Button>
                      </div>
                    ) : null}
                    <div className="space-y-2 border-t border-border pt-2">
                      <p className="text-xs font-medium text-muted-foreground">
                        Registered floor devices ({item.devices.length})
                      </p>
                      {item.devices.map((device) => (
                        <div key={device.id} className="flex items-center justify-between gap-2 text-xs">
                          <span className="truncate font-mono">{device.deviceId}</span>
                          <StatusBadge status={device.active ? "ACTIVE" : "INACTIVE"} />
                        </div>
                      ))}
                      {canManage ? (
                        <div className="flex items-center gap-2">
                          <Input
                            className="min-w-48 flex-1"
                            value={deviceDraft[item.id] ?? ""}
                            onChange={(event) => setDeviceDraft({ ...deviceDraft, [item.id]: event.target.value })}
                            placeholder="Device ID from the mobile app"
                            aria-label={`Register device for ${item.name}`}
                          />
                          <Button
                            variant="secondary"
                            disabled={registerDevice.isPending || !deviceDraft[item.id]?.trim()}
                            onClick={() =>
                              registerDevice.mutate({ tenantId: item.id, deviceId: deviceDraft[item.id].trim() })
                            }
                          >
                            Register
                          </Button>
                        </div>
                      ) : null}
                    </div>
                  </div>
                );
              })
            ) : (
              <EmptyState label="No tenants configured" />
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
