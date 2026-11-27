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
  TextArea,
  useToast,
  type DataTableColumn,
} from "@restaurant-pos/ui";
import { useLocale, useTranslations } from "next-intl";
import { ConfirmationDialog } from "@/components/common/ConfirmationDialog";
import { AUTOMATION_KEYS, createApproval, decideApproval } from "./api";
import { AUTOMATION_LABELS } from "./constants";
import {
  approvalRequester,
  approvalStatus,
  approvalTitle,
  filterApprovals,
  formatTimestamp,
} from "./helpers";
import { useApprovals } from "./hooks";
import RecordTable from "./RecordTable";
import type { WorkflowApproval } from "./types";

interface ApprovalsPanelProps {
  canView: boolean;
  canManage: boolean;
  canDecide: boolean;
}

const STATUS_OPTIONS = [
  { label: AUTOMATION_LABELS.allStatuses, value: "all" },
  { label: "Pending", value: "PENDING" },
  { label: "Approved", value: "APPROVED" },
  { label: "Rejected", value: "REJECTED" },
];

function parseRequest(value: string): { ok: true; value: Record<string, unknown> } | { ok: false } {
  try {
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return { ok: false };
    return { ok: true, value: parsed as Record<string, unknown> };
  } catch {
    return { ok: false };
  }
}

export function ApprovalsPanel({ canView, canManage, canDecide }: ApprovalsPanelProps) {
  const common = useTranslations("common");
  const locale = useLocale();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const approvalsQuery = useApprovals(canView);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [requestOpen, setRequestOpen] = useState(false);
  const [requestText, setRequestText] = useState("{}");
  const [comment, setComment] = useState("");
  const [pendingReject, setPendingReject] = useState<WorkflowApproval | null>(null);

  const approvals = useMemo(() => approvalsQuery.data ?? [], [approvalsQuery.data]);
  const visible = useMemo(
    () => filterApprovals(approvals, search, status),
    [approvals, search, status],
  );
  const request = parseRequest(requestText);

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: AUTOMATION_KEYS.approvals });
    void queryClient.invalidateQueries({ queryKey: AUTOMATION_KEYS.rules });
  };

  const decide = useMutation({
    mutationFn: ({
      approval,
      decision,
    }: {
      approval: WorkflowApproval;
      decision: "APPROVE" | "REJECT";
    }) => decideApproval(approval.id, decision, comment),
    onSuccess: () => {
      invalidate();
      setComment("");
      setPendingReject(null);
      toast({ title: AUTOMATION_LABELS.approvalDecided, tone: "success" });
    },
  });

  const create = useMutation({
    mutationFn: () => createApproval(request.ok ? request.value : {}),
    onSuccess: () => {
      invalidate();
      setRequestOpen(false);
      setRequestText("{}");
      toast({ title: AUTOMATION_LABELS.requestCreated, tone: "success" });
    },
  });

  const columns: DataTableColumn<WorkflowApproval>[] = [
    {
      id: "title",
      header: AUTOMATION_LABELS.newRequest,
      cell: (approval) => (
        <div className="min-w-0">
          <div className="truncate font-medium text-foreground">{approvalTitle(approval)}</div>
          <div className="truncate font-mono text-xs text-muted">{approval.id}</div>
        </div>
      ),
      value: (approval) => `${approvalTitle(approval)} ${approval.id}`,
    },
    {
      id: "requester",
      header: AUTOMATION_LABELS.requestedBy,
      cell: (approval) => approvalRequester(approval),
      value: (approval) => approvalRequester(approval),
    },
    {
      id: "status",
      header: AUTOMATION_LABELS.status,
      cell: (approval) => {
        const value = approvalStatus(approval);
        const lower = value.toLowerCase();
        return (
          <Badge
            tone={
              lower.includes("approve")
                ? "success"
                : lower.includes("reject")
                  ? "danger"
                  : "warning"
            }
          >
            {value}
          </Badge>
        );
      },
      value: (approval) => approvalStatus(approval),
    },
    {
      id: "createdAt",
      header: AUTOMATION_LABELS.lastUpdated,
      cell: (approval) => (
        <span className="whitespace-nowrap tabular-nums">
          {formatTimestamp(approval.createdAt, locale)}
        </span>
      ),
      value: (approval) => approval.createdAt,
    },
    {
      id: "actions",
      header: AUTOMATION_LABELS.actionsColumn,
      align: "right",
      cell: (approval) =>
        canDecide ? (
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              isPending={decide.isPending}
              onClick={() => decide.mutate({ approval, decision: "APPROVE" })}
            >
              {AUTOMATION_LABELS.approve}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="danger"
              onClick={() => {
                setComment("");
                setPendingReject(approval);
              }}
            >
              {AUTOMATION_LABELS.reject}
            </Button>
          </div>
        ) : null,
    },
  ];

  return (
    <section className="panel" id="automation-approvals-table">
      <div className="panel-header">
        <h2 className="section-title">{AUTOMATION_LABELS.approvalRequests}</h2>
        {canManage ? (
          <Button type="button" size="sm" onClick={() => setRequestOpen(true)}>
            {AUTOMATION_LABELS.newRequest}
          </Button>
        ) : null}
      </div>
      <div className="panel-body space-y-4">
        <Field label={AUTOMATION_LABELS.comment} htmlFor="automation-approval-comment">
          <TextArea
            id="automation-approval-comment"
            value={comment}
            disabled={!canDecide}
            onChange={(event) => setComment(event.target.value)}
          />
        </Field>
        <RecordTable<WorkflowApproval>
          rows={visible}
          columns={columns}
          getRowId={(approval) => approval.id}
          ariaLabel={AUTOMATION_LABELS.approvalRequests}
          isLoading={approvalsQuery.isLoading}
          isError={approvalsQuery.isError}
          search={search}
          onSearchChange={setSearch}
          filters={[{ id: "status", label: AUTOMATION_LABELS.status, value: status, onChange: setStatus, options: STATUS_OPTIONS }]}
        />
      </div>

      <ConfirmationDialog
        open={pendingReject !== null}
        onOpenChange={(open) => {
          if (!open) setPendingReject(null);
        }}
        onConfirm={() =>
          pendingReject ? decide.mutateAsync({ approval: pendingReject, decision: "REJECT" }) : undefined
        }
        title={AUTOMATION_LABELS.rejectApproval}
        description={pendingReject ? approvalTitle(pendingReject) : ""}
        recordName={pendingReject ? approvalTitle(pendingReject) : "—"}
        recordId={pendingReject?.id ?? "—"}
        module={AUTOMATION_LABELS.title}
        level="warning"
        confirmLabel={AUTOMATION_LABELS.reject}
        cancelLabel={common("actions.cancel")}
        closeLabel={common("actions.close")}
        loading={decide.isPending}
      />

      <Dialog open={requestOpen} onOpenChange={setRequestOpen}>
        <DialogContent closeLabel={common("actions.close")} className="max-w-xl">
          <DialogHeader>
            <DialogTitle>{AUTOMATION_LABELS.newRequest}</DialogTitle>
          </DialogHeader>
          <Field
            label={AUTOMATION_LABELS.requestDetails}
            htmlFor="automation-request-json"
            description={AUTOMATION_LABELS.requestDetailsHelp}
          >
            <TextArea
              id="automation-request-json"
              className="font-mono text-xs"
              value={requestText}
              onChange={(event) => setRequestText(event.target.value)}
            />
          </Field>
          {!request.ok ? (
            <p className="text-xs text-danger" role="alert">
              {AUTOMATION_LABELS.invalidJson}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => setRequestOpen(false)}>
              {common("actions.cancel")}
            </Button>
            <Button
              type="button"
              isPending={create.isPending}
              disabled={!request.ok}
              onClick={() => create.mutate()}
            >
              {common("actions.submit")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

export default ApprovalsPanel;
