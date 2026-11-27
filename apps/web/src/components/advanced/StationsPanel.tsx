"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  Badge,
  Button,
  Field,
  Input,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableColumn,
  TableContent,
  TableHeader,
  TableRow,
  useToast,
} from "@restaurant-pos/ui";
import api from "@/lib/api";
import { EmptyState, ErrorState, LoadingState } from "@/components/common/PageStates";
import { usePermissions } from "@/hooks/usePermissions";
import {
  buildStationPayload,
  EMPTY_STATION_FORM,
  normalizeStation,
  sortStations,
  stationErrors,
} from "./stationHelpers";
import type { StationForm, StationRecord } from "./types";
import AccessDenied from "./AccessDenied";

const STATIONS_KEY = ["advanced", "kitchen", "stations"] as const;

export default function StationsPanel() {
  const t = useTranslations("business");
  const tCommon = useTranslations("common");
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { can } = usePermissions();
  const canView = can("stations.view");
  const canManage = can("stations.manage");

  const [editingId, setEditingId] = useState("");
  const [form, setForm] = useState<StationForm>({ ...EMPTY_STATION_FORM });

  const stationsQuery = useQuery({
    queryKey: STATIONS_KEY,
    queryFn: async () => {
      const data = (await api.get("/kitchen/stations")).data as unknown;
      return (Array.isArray(data) ? data : [])
        .map(normalizeStation)
        .filter((station): station is StationRecord => station !== null);
    },
    enabled: canView,
  });

  const errors = stationErrors(form);
  const invalid = Object.keys(errors).length > 0;

  const save = useMutation({
    mutationFn: async () => {
      const payload = buildStationPayload(form);
      if (editingId) return api.put(`/kitchen/stations/${encodeURIComponent(editingId)}`, payload);
      return api.post("/kitchen/stations", payload);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: STATIONS_KEY });
      setEditingId("");
      setForm({ ...EMPTY_STATION_FORM });
      toast({ title: tCommon("states.success"), tone: "success" });
    },
    onError: () => toast({ title: tCommon("states.error"), tone: "error" }),
  });

  if (!canView) return <AccessDenied />;

  const startEdit = (station: StationRecord) => {
    setEditingId(station.id);
    setForm({
      name: station.name,
      code: station.code,
      active: station.active,
      sortOrder: station.sortOrder,
    });
  };

  const stations = sortStations(stationsQuery.data ?? []);

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,var(--layout-table-detail-medium-width))_minmax(0,1fr)]">
      <section className="panel h-fit">
        <div className="panel-header">
          <h2 className="section-title">
            {editingId ? tCommon("actions.edit") : tCommon("actions.add")}
          </h2>
        </div>
        {canManage ? (
          <div className="panel-body space-y-4">
            <Field label={t("common.name")} htmlFor="station-name" error={errors.name}>
              <Input
                id="station-name"
                value={form.name}
                aria-invalid={Boolean(errors.name)}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
              />
            </Field>
            <Field label={t("common.code")} htmlFor="station-code" error={errors.code}>
              <Input
                id="station-code"
                value={form.code}
                aria-invalid={Boolean(errors.code)}
                onChange={(event) => setForm({ ...form, code: event.target.value })}
              />
            </Field>
            <Field label={t("stations.sortOrder")} htmlFor="station-order">
              <Input
                id="station-order"
                type="number"
                className="tabular-nums"
                value={String(form.sortOrder)}
                onChange={(event) =>
                  setForm({ ...form, sortOrder: Number(event.target.value) || 0 })
                }
              />
            </Field>
            <Switch
              label={t("common.status")}
              checked={form.active}
              onCheckedChange={(active) => setForm({ ...form, active })}
            />
            <div className="toolbar border-t border-line pt-4">
              <Button
                type="button"
                className="flex-1"
                isPending={save.isPending}
                disabled={invalid}
                onClick={() => save.mutate()}
              >
                {tCommon("actions.save")}
              </Button>
              {editingId ? (
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1"
                  onClick={() => {
                    setEditingId("");
                    setForm({ ...EMPTY_STATION_FORM });
                  }}
                >
                  {tCommon("actions.cancel")}
                </Button>
              ) : null}
            </div>
          </div>
        ) : (
          <div className="panel-body">
            <EmptyState label={tCommon("states.empty")} />
          </div>
        )}
      </section>

      <section className="space-y-4">
        {stationsQuery.isLoading ? <LoadingState label={tCommon("states.loading")} /> : null}
        {stationsQuery.isError ? <ErrorState label={tCommon("states.error")} /> : null}
        {!stationsQuery.isLoading && !stationsQuery.isError && stations.length === 0 ? (
          <EmptyState label={tCommon("states.empty")} />
        ) : null}
        {stations.length > 0 ? (
          <Table>
            <TableContent>
              <TableHeader>
                <TableRow>
                  <TableColumn>{t("common.name")}</TableColumn>
                  <TableColumn>{t("common.code")}</TableColumn>
                  <TableColumn className="text-right">{t("stations.sortOrder")}</TableColumn>
                  <TableColumn>{t("common.status")}</TableColumn>
                  {canManage ? <TableColumn aria-label={tCommon("actions.edit")} /> : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {stations.map((station) => (
                  <TableRow key={station.id}>
                    <TableCell className="font-medium">{station.name}</TableCell>
                    <TableCell>{station.code}</TableCell>
                    <TableCell className="text-right tabular-nums">{station.sortOrder}</TableCell>
                    <TableCell>
                      <Badge tone={station.active ? "success" : "neutral"}>
                        {station.active ? t("common.active") : t("common.inactive")}
                      </Badge>
                    </TableCell>
                    {canManage ? (
                      <TableCell className="text-right">
                        <Button
                          type="button"
                          size="icon-sm"
                          variant="ghost"
                          aria-label={`${tCommon("actions.edit")} ${station.name}`}
                          onClick={() => startEdit(station)}
                        >
                          <Pencil size={14} aria-hidden />
                        </Button>
                      </TableCell>
                    ) : null}
                  </TableRow>
                ))}
              </TableBody>
            </TableContent>
          </Table>
        ) : null}
      </section>
    </div>
  );
}
