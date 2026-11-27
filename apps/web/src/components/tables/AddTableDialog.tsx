"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  ErrorMessage,
  Field,
} from "@restaurant-pos/ui";
import { DialogActions } from "@/components/common/DialogActions";
import { useApiErrorMessage } from "@/hooks/useApiErrorMessage";
import { findFreePosition } from "@/lib/tables/layout";
import {
  CREATABLE_TABLE_STATUSES,
  TABLE_SHAPES,
  type CreatableTableStatus,
  type Floor,
  type TableShape,
} from "@/lib/tables/types";
import { createTableSchema, type CreateTableInput } from "@/lib/tables/validation";

interface Props {
  floors: readonly Floor[];
  activeFloorId?: string;
  isSaving: boolean;
  onCreate: (input: CreateTableInput) => Promise<void>;
  onClose: () => void;
}

function responseMessage(error: unknown): string {
  if (!error || typeof error !== "object") return "";
  const data = (error as { response?: { data?: unknown } }).response?.data;
  if (typeof data === "string") return data;
  if (data && typeof data === "object") {
    const message = (data as { message?: unknown }).message;
    if (typeof message === "string") return message;
    if (Array.isArray(message)) {
      return message.filter((entry): entry is string => typeof entry === "string").join("; ");
    }
  }
  return "";
}

export default function AddTableDialog({ floors, activeFloorId, isSaving, onCreate, onClose }: Props) {
  const t = useTranslations();
  const apiError = useApiErrorMessage();
  const [floorId, setFloorId] = useState(activeFloorId ?? floors[0]?.id ?? "");
  const [number, setNumber] = useState("");
  const [capacity, setCapacity] = useState("4");
  const [status, setStatus] = useState<CreatableTableStatus>("AVAILABLE");
  const [shape, setShape] = useState<TableShape>("square");
  const [error, setError] = useState("");

  const selectedFloor = floors.find((floor) => floor.id === floorId);
  const occupied = useMemo(
    () => selectedFloor?.tables.map((table) => ({ id: table.id, posX: table.posX, posY: table.posY })) ?? [],
    [selectedFloor]
  );
  const position = useMemo(() => findFreePosition(occupied, { posX: 0, posY: 0 }), [occupied]);

  const submit = async () => {
    setError("");
    if (!position) {
      setError(t("tables.validation.noFreePosition"));
      return;
    }

    const parsed = createTableSchema.safeParse({
      floorId,
      number,
      capacity: Number(capacity),
      status,
      shape,
      posX: position.posX,
      posY: position.posY,
    });
    if (!parsed.success) {
      const message = parsed.error.issues[0]?.message;
      setError(message ? t(message) : t("tables.validation.invalidInput"));
      return;
    }

    const normalized = number.trim().toLowerCase();
    if (selectedFloor?.tables.some((table) => table.number.trim().toLowerCase() === normalized)) {
      setError(t("tables.validation.tableNumberExists"));
      return;
    }

    try {
      await onCreate(parsed.data);
    } catch (cause) {
      const message = responseMessage(cause);
      if (/already exists|duplicate|unique/i.test(message)) {
        setError(t("tables.validation.tableNumberExists"));
      } else if (/position|occupied/i.test(message)) {
        setError(t("tables.validation.noFreePosition"));
      } else {
        setError(apiError(cause));
      }
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !isSaving) onClose();
      }}
    >
      <DialogContent closeLabel={t("common.actions.close")}>
        <DialogHeader>
          <DialogTitle>{t("tables.addTable")}</DialogTitle>
        </DialogHeader>

        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" && event.target instanceof HTMLInputElement) {
              event.preventDefault();
              void submit();
            }
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("tables.editor.floor")} htmlFor="add-table-floor" required>
              <select
                id="add-table-floor"
                className="control-input w-full min-w-0 w-full min-w-0"
                value={floorId}
                disabled={isSaving}
                onChange={(event) => {
                  setFloorId(event.target.value);
                  setError("");
                }}
              >
                {floors.map((floor) => (
                  <option key={floor.id} value={floor.id}>
                    {floor.name}
                  </option>
                ))}
              </select>
            </Field>

            <Field label={t("tables.create.number")} htmlFor="add-table-number" required>
              <input
                id="add-table-number"
                className="control-input w-full min-w-0 tabular-nums"
                value={number}
                maxLength={20}
                disabled={isSaving}
                aria-invalid={!!error}
                onChange={(event) => {
                  setNumber(event.target.value);
                  setError("");
                }}
              />
            </Field>

            <Field label={t("common.labels.capacity")} htmlFor="add-table-capacity" required>
              <input
                id="add-table-capacity"
                type="number"
                min={1}
                max={50}
                className="control-input w-full min-w-0 tabular-nums"
                value={capacity}
                disabled={isSaving}
                onChange={(event) => {
                  setCapacity(event.target.value);
                  setError("");
                }}
              />
            </Field>

            <Field label={t("common.labels.status")} htmlFor="add-table-status" required>
              <select
                id="add-table-status"
                className="control-input w-full min-w-0 w-full min-w-0"
                value={status}
                disabled={isSaving}
                onChange={(event) => setStatus(event.target.value as CreatableTableStatus)}
              >
                {CREATABLE_TABLE_STATUSES.map((option) => (
                  <option key={option} value={option}>
                    {t(`tables.status.${option}`)}
                  </option>
                ))}
              </select>
            </Field>

            <Field label={t("tables.create.shape")} htmlFor="add-table-shape" required>
              <select
                id="add-table-shape"
                className="control-input w-full min-w-0 w-full min-w-0"
                value={shape}
                disabled={isSaving}
                onChange={(event) => setShape(event.target.value as TableShape)}
              >
                {TABLE_SHAPES.map((option) => (
                  <option key={option} value={option}>
                    {t(`tables.shape.${option}`)}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <p className="field-help">{t("tables.create.autoPosition")}</p>
          {error ? <ErrorMessage>{error}</ErrorMessage> : null}

          <DialogActions
            cancelLabel={t("common.actions.cancel")}
            confirmLabel={t("common.actions.add")}
            onCancel={onClose}
            onConfirm={() => void submit()}
            disabled={isSaving}
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
