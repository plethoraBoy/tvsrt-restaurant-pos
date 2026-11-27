"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button, Field, Input, TextArea, useToast } from "@restaurant-pos/ui";
import api from "@/lib/api";
import { queryKeys, queryOptionsFor } from "@/lib/query/keys";
import { EmptyState, ErrorState, LoadingState } from "@/components/common/PageStates";
import { usePermissions } from "@/hooks/usePermissions";
import {
  findSetting,
  jsonErrorLabel,
  normalizeSettingsResponse,
  parseJsonValue,
  serializeSettingValue,
} from "./settingsHelpers";
import type { SettingRecord } from "./types";
import AccessDenied from "./AccessDenied";

function toDraftMap(settings: SettingRecord[]): Record<string, string> {
  return settings.reduce<Record<string, string>>((acc, setting) => {
    acc[setting.key] = serializeSettingValue(setting.value);
    return acc;
  }, {});
}

export default function BusinessSettingsPanel() {
  const t = useTranslations("business");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { can } = usePermissions();
  const canView = can("settings.view");
  const canManage = can("settings.manage");

  const [overrides, setOverrides] = useState<Record<string, string>>({});
  const [newKey, setNewKey] = useState("");
  const [newValue, setNewValue] = useState("{}");

  const settingsQuery = useQuery({
    queryKey: queryKeys.settings.business(),
    queryFn: async () => normalizeSettingsResponse((await api.get("/settings")).data),
    enabled: canView,
    ...queryOptionsFor("settings"),
  });

  const settings = useMemo(() => settingsQuery.data ?? [], [settingsQuery.data]);
  const baseDrafts = useMemo(() => toDraftMap(settings), [settings]);
  const drafts = useMemo(() => ({ ...baseDrafts, ...overrides }), [baseDrafts, overrides]);
  const parsedDrafts = useMemo(
    () =>
      Object.entries(drafts).map(([key, raw]) => ({
        key,
        raw,
        original: serializeSettingValue(findSetting(settings, key)?.value),
        result: parseJsonValue(raw),
      })),
    [drafts, settings],
  );
  const newResult = parseJsonValue(newValue);

  const save = useMutation({
    mutationFn: async ({ key, value }: { key: string; value: unknown }) =>
      api.put(`/settings/${encodeURIComponent(key)}`, { value }),
    onSuccess: () => {
      setOverrides({});
      void queryClient.invalidateQueries({ queryKey: queryKeys.settings.business() });
      setNewKey("");
      setNewValue("{}");
      toast({ title: tCommon("states.success"), tone: "success" });
    },
    onError: () => toast({ title: tCommon("states.error"), tone: "error" }),
  });

  if (!canView) return <AccessDenied />;

  return (
    <div className="space-y-4">
      {settingsQuery.isLoading ? <LoadingState label={tCommon("states.loading")} /> : null}
      {settingsQuery.isError ? <ErrorState label={tCommon("states.error")} /> : null}
      {!settingsQuery.isLoading && !settingsQuery.isError && parsedDrafts.length === 0 ? (
        <EmptyState label={tCommon("states.empty")} />
      ) : null}

      <div className="grid gap-4 xl:grid-cols-2">
        {parsedDrafts.map(({ key, raw, original, result }) => {
          const updatedAt = findSetting(settings, key)?.updatedAt;
          return (
          <section key={key} className="panel">
            <div className="panel-header">
              <h2 className="section-title font-mono text-sm">{key}</h2>
              {canManage && result.ok && raw !== original ? (
                <Button
                  type="button"
                  size="sm"
                  isPending={save.isPending}
                  onClick={() => save.mutate({ key, value: result.value })}
                >
                  {tCommon("actions.save")}
                </Button>
              ) : null}
            </div>
            <div className="panel-body space-y-2">
              <Field
                label={t("settings.value")}
                htmlFor={`setting-${key}`}
                error={result.ok ? undefined : jsonErrorLabel(result.error, locale)}
              >
                <TextArea
                  id={`setting-${key}`}
                  className="min-h-32 font-mono text-xs tabular-nums"
                  value={raw}
                  readOnly={!canManage}
                  aria-invalid={!result.ok}
                  onChange={(event) => setOverrides({ ...overrides, [key]: event.target.value })}
                />
              </Field>
              <p className="field-help">
                {t("common.updatedAt")}: {updatedAt ? new Date(updatedAt).toLocaleString() : "—"}
              </p>
            </div>
          </section>
          );
        })}
      </div>

      {canManage ? (
        <section className="panel max-w-2xl">
          <div className="panel-header">
            <h2 className="section-title">{tCommon("actions.add")}</h2>
          </div>
          <div className="panel-body space-y-4">
            <Field label={t("common.key")} htmlFor="new-setting-key">
              <Input
                id="new-setting-key"
                value={newKey}
                placeholder={t("common.key")}
                onChange={(event) => setNewKey(event.target.value)}
              />
            </Field>
            <Field
              label={t("settings.value")}
              htmlFor="new-setting-value"
              error={newResult.ok ? undefined : jsonErrorLabel(newResult.error, locale)}
            >
              <TextArea
                id="new-setting-value"
                className="min-h-32 font-mono text-xs tabular-nums"
                value={newValue}
                aria-invalid={!newResult.ok}
                onChange={(event) => setNewValue(event.target.value)}
              />
            </Field>
            <Button
              type="button"
              isPending={save.isPending}
              disabled={!newKey.trim() || !newResult.ok}
              onClick={() => {
                if (!newResult.ok) return;
                save.mutate({ key: newKey.trim(), value: newResult.value });
              }}
            >
              <Plus size={14} aria-hidden /> {t("settings.save")}
            </Button>
          </div>
        </section>
      ) : null}
    </div>
  );
}
