"use client";

import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  Input,
  Select,
  Switch,
  useToast,
  type DataTableColumn,
} from "@restaurant-pos/ui";
import { useLocale, useTranslations } from "next-intl";
import { ConfirmationDialog } from "@/components/common/ConfirmationDialog";
import RecordTable from "@/components/automation/RecordTable";
import {
  INTEGRATION_KEYS,
  createConnection,
  deleteConnection,
  syncConnection,
  updateConnection,
} from "./api";
import { INTEGRATION_LABELS, PROVIDER_LABELS } from "./constants";
import { filterConnections, formatTimestamp, isValidSecretRef } from "./helpers";
import { useConnections } from "./hooks";
import { INTEGRATION_PROVIDERS, type ConnectionPayload, type IntegrationConnection, type IntegrationProvider } from "./types";

interface ConnectionsPanelProps {
  canView: boolean;
  canManage: boolean;
  providers?: readonly IntegrationProvider[];
  title?: string;
  showProviderColumn?: boolean;
  variant?: "connections" | "sync";
}

interface ConnectionForm {
  id: string | null;
  provider: IntegrationProvider;
  displayName: string;
  status: string;
  endpoint: string;
  secretRef: string;
  enabled: boolean;
}

function emptyForm(providers?: readonly IntegrationProvider[]): ConnectionForm {
  return {
    id: null,
    provider: providers?.[0] ?? INTEGRATION_PROVIDERS[0],
    displayName: "",
    status: "DISCONNECTED",
    endpoint: "",
    secretRef: "",
    enabled: true,
  };
}

function toForm(connection: IntegrationConnection): ConnectionForm {
  return {
    id: connection.id,
    provider: connection.provider,
    displayName: connection.displayName,
    status: connection.status,
    endpoint: connection.endpoint ?? "",
    secretRef: connection.secretRef ?? "",
    enabled: Boolean(connection.enabled),
  };
}

export function ConnectionsPanel({
  canView,
  canManage,
  providers,
  title = INTEGRATION_LABELS.connections,
  showProviderColumn = true,
  variant = "connections",
}: ConnectionsPanelProps) {
  const common = useTranslations("common");
  const locale = useLocale();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const connectionsQuery = useConnections(canView);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [form, setForm] = useState<ConnectionForm | null>(null);
  const [pendingDelete, setPendingDelete] = useState<IntegrationConnection | null>(null);

  const connections = useMemo(() => connectionsQuery.data ?? [], [connectionsQuery.data]);
  const visible = useMemo(
    () => filterConnections(connections, search, status, providers),
    [connections, search, status, providers],
  );
  const secretRefValid = !form?.secretRef.trim() || isValidSecretRef(form.secretRef);

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: INTEGRATION_KEYS.connections });
    void queryClient.invalidateQueries({ queryKey: INTEGRATION_KEYS.logs });
  };

  const save = useMutation({
    mutationFn: () => {
      if (!form) throw new Error("Missing connection form");
      const payload: ConnectionPayload = {
        provider: form.provider,
        displayName: form.displayName.trim(),
        status: form.status.trim(),
        enabled: form.enabled,
        ...(form.endpoint.trim() ? { endpoint: form.endpoint.trim() } : {}),
        ...(form.secretRef.trim() ? { secretRef: form.secretRef.trim() } : {}),
      };
      return form.id ? updateConnection(form.id, payload) : createConnection(payload);
    },
    onSuccess: () => {
      invalidate();
      setForm(null);
      toast({ title: INTEGRATION_LABELS.connectionSaved, tone: "success" });
    },
  });

  const sync = useMutation({
    mutationFn: (id: string) => syncConnection(id),
    onSuccess: () => {
      invalidate();
      toast({ title: INTEGRATION_LABELS.synced, tone: "success" });
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) => deleteConnection(id),
    onSuccess: () => {
      invalidate();
      setPendingDelete(null);
      toast({ title: INTEGRATION_LABELS.connectionDeleted, tone: "success" });
    },
  });

  const columns: DataTableColumn<IntegrationConnection>[] = [
    {
      id: "displayName",
      header: INTEGRATION_LABELS.displayName,
      cell: (connection) => (
        <div className="min-w-0">
          <div className="truncate font-medium text-foreground">{connection.displayName}</div>
          <div className="truncate font-mono text-xs text-muted">{connection.id}</div>
        </div>
      ),
      value: (connection) => `${connection.displayName} ${connection.id}`,
      sortable: true,
    },
    ...(showProviderColumn
      ? ([
          {
            id: "provider",
            header: INTEGRATION_LABELS.provider,
            cell: (connection: IntegrationConnection) => (
              <Badge tone="info">{PROVIDER_LABELS[connection.provider] ?? connection.provider}</Badge>
            ),
            value: (connection: IntegrationConnection) => connection.provider,
            sortable: true,
          },
        ] satisfies DataTableColumn<IntegrationConnection>[])
      : []),
    {
      id: "status",
      header: INTEGRATION_LABELS.status,
      cell: (connection) => (
        <Badge tone={connection.enabled ? "success" : "neutral"}>{connection.status}</Badge>
      ),
      value: (connection) => connection.status,
    },
    {
      id: "secretRef",
      header: INTEGRATION_LABELS.secretRef,
      cell: (connection) => (
        <span className="font-mono text-xs text-foreground">
          {connection.secretRef ?? "—"}
        </span>
      ),
      value: (connection) => connection.secretRef ?? "",
    },
    {
      id: "endpoint",
      header: INTEGRATION_LABELS.endpoint,
      cell: (connection) => (
        <span className="block max-w-56 truncate text-xs text-muted">
          {connection.endpoint ?? "—"}
        </span>
      ),
      value: (connection) => connection.endpoint ?? "",
    },
    ...(variant === "sync"
      ? ([
          {
            id: "lastSyncAt",
            header: INTEGRATION_LABELS.lastSync,
            cell: (connection: IntegrationConnection) => (
              <span className="whitespace-nowrap tabular-nums">
                {formatTimestamp(connection.lastSyncAt, locale)}
              </span>
            ),
            value: (connection: IntegrationConnection) => connection.lastSyncAt ?? "",
          },
          {
            id: "lastError",
            header: INTEGRATION_LABELS.lastError,
            cell: (connection: IntegrationConnection) => (
              <span className="line-clamp-1 text-xs text-danger">
                {connection.lastError ?? "—"}
              </span>
            ),
            value: (connection: IntegrationConnection) => connection.lastError ?? "",
          },
        ] satisfies DataTableColumn<IntegrationConnection>[])
      : []),
    {
      id: "enabled",
      header: INTEGRATION_LABELS.enabled,
      cell: (connection) => (
        <Switch
          checked={Boolean(connection.enabled)}
          disabled={!canManage}
          label={INTEGRATION_LABELS.enabled}
          onCheckedChange={(enabled) =>
            updateConnection(connection.id, { enabled }).then(invalidate)
          }
        />
      ),
      value: (connection) => (connection.enabled ? "enabled" : "disabled"),
    },
    {
      id: "actions",
      header: INTEGRATION_LABELS.actionsColumn,
      align: "right",
      cell: (connection) =>
        canManage ? (
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              isPending={sync.isPending}
              onClick={() => sync.mutate(connection.id)}
              aria-label={`${INTEGRATION_LABELS.syncNow} ${connection.displayName}`}
            >
              {INTEGRATION_LABELS.syncNow}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setForm(toForm(connection))}
              aria-label={`${common("actions.edit")} ${connection.displayName}`}
            >
              {common("actions.edit")}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="danger"
              onClick={() => setPendingDelete(connection)}
              aria-label={`${common("actions.delete")} ${connection.displayName}`}
            >
              {common("actions.delete")}
            </Button>
          </div>
        ) : null,
    },
  ];

  return (
    <section className="panel" id={`connections-${variant}`}>
      <div className="panel-header">
        <h2 className="section-title">{title}</h2>
        {canManage ? (
          <Button type="button" size="sm" onClick={() => setForm(emptyForm(providers))}>
            {INTEGRATION_LABELS.newConnection}
          </Button>
        ) : null}
      </div>
      <div className="panel-body">
        <RecordTable<IntegrationConnection>
          rows={visible}
          columns={columns}
          getRowId={(connection) => connection.id}
          ariaLabel={title}
          isLoading={connectionsQuery.isLoading}
          isError={connectionsQuery.isError}
          search={search}
          onSearchChange={setSearch}
          filters={[
            {
              id: "status",
              label: INTEGRATION_LABELS.status,
              value: status,
              onChange: setStatus,
              options: [
                { label: INTEGRATION_LABELS.allStatuses, value: "all" },
                { label: INTEGRATION_LABELS.enabledState, value: "enabled" },
                { label: INTEGRATION_LABELS.disabledState, value: "disabled" },
              ],
            },
          ]}
        />
      </div>

      <ConfirmationDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null);
        }}
        onConfirm={() => (pendingDelete ? remove.mutateAsync(pendingDelete.id) : undefined)}
        title={INTEGRATION_LABELS.confirmConnectionDelete}
        description={pendingDelete?.displayName ?? ""}
        recordName={pendingDelete?.displayName ?? "—"}
        recordId={pendingDelete?.id ?? "—"}
        module={INTEGRATION_LABELS.title}
        level="critical"
        confirmLabel={common("actions.delete")}
        cancelLabel={common("actions.cancel")}
        closeLabel={common("actions.close")}
        loading={remove.isPending}
      />

      <Dialog open={form !== null} onOpenChange={(open) => (!open ? setForm(null) : undefined)}>
        <DialogContent closeLabel={common("actions.close")} className="max-w-xl">
          <DialogHeader>
            <DialogTitle>
              {form?.id ? INTEGRATION_LABELS.editConnection : INTEGRATION_LABELS.newConnection}
            </DialogTitle>
          </DialogHeader>
          {form ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={INTEGRATION_LABELS.displayName} htmlFor="integration-display-name">
                <Input
                  id="integration-display-name"
                  value={form.displayName}
                  onChange={(event) => setForm({ ...form, displayName: event.target.value })}
                />
              </Field>
              <Field label={INTEGRATION_LABELS.provider} htmlFor="integration-provider">
                <Select
                  id="integration-provider"
                  value={form.provider}
                  options={(providers?.length ? providers : INTEGRATION_PROVIDERS).map((value) => ({
                    id: value,
                    label: PROVIDER_LABELS[value],
                  }))}
                  onChange={(value) => setForm({ ...form, provider: value as IntegrationProvider })}
                />
              </Field>
              <Field label={INTEGRATION_LABELS.status} htmlFor="integration-status">
                <Input
                  id="integration-status"
                  value={form.status}
                  onChange={(event) => setForm({ ...form, status: event.target.value })}
                />
              </Field>
              <Field label={INTEGRATION_LABELS.endpoint} htmlFor="integration-endpoint">
                <Input
                  id="integration-endpoint"
                  value={form.endpoint}
                  onChange={(event) => setForm({ ...form, endpoint: event.target.value })}
                />
              </Field>
              <Field
                label={INTEGRATION_LABELS.secretRef}
                htmlFor="integration-secret-ref"
                description={INTEGRATION_LABELS.secretRefHelp}
                className="sm:col-span-2"
                error={secretRefValid ? undefined : "Use an environment variable name such as PAYMENT_API_KEY."}
              >
                <Input
                  id="integration-secret-ref"
                  value={form.secretRef}
                  autoComplete="off"
                  spellCheck={false}
                  onChange={(event) => setForm({ ...form, secretRef: event.target.value })}
                />
              </Field>
              <Switch
                checked={form.enabled}
                label={INTEGRATION_LABELS.enabled}
                onCheckedChange={(enabled) => setForm({ ...form, enabled })}
              />
            </div>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => setForm(null)}>
              {common("actions.cancel")}
            </Button>
            <Button
              type="button"
              isPending={save.isPending}
              disabled={!form?.displayName.trim() || !form.status.trim() || !secretRefValid}
              onClick={() => save.mutate()}
            >
              {common("actions.save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

export default ConnectionsPanel;
