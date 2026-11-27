import { z } from "zod";
import { GRID_COLUMNS, GRID_ROWS } from "./layout";
import { CREATABLE_TABLE_STATUSES, TABLE_SHAPES } from "./types";

const id = z.string().trim().min(1);

export const createTableSchema = z.object({
  floorId: id,
  number: z.string().trim().min(1, "tables.validation.numberRequired").max(20, "tables.validation.numberTooLong"),
  capacity: z.number().int().min(1, "tables.validation.capacityInvalid").max(50, "tables.validation.capacityInvalid"),
  status: z.enum(CREATABLE_TABLE_STATUSES),
  shape: z.enum(TABLE_SHAPES),
  posX: z.number().int().min(0).max(GRID_COLUMNS - 1),
  posY: z.number().int().min(0).max(GRID_ROWS - 1),
});

export const mergeSelectionSchema = z.object({
  tableIds: z.array(id).min(2).max(20).refine((ids) => new Set(ids).size === ids.length, "tables.validation.duplicateTables"),
  primaryTableId: id,
});

export const transferOrderSchema = z.object({
  orderId: id,
  toTableId: id,
});

export const linkOrderSchema = z.object({
  orderId: id,
  tableId: id,
});

export const splitModeSchema = z.enum(["EQUAL", "PERCENTAGE", "CUSTOM"]);

export const splitDraftSchema = z.object({
  label: z.string().trim().max(80).optional(),
  percentage: z.number().min(0).max(100).optional(),
  amountMinor: z.number().int().min(0).optional(),
});

export const createSplitsPayloadSchema = z
  .object({
    mode: splitModeSchema,
    splits: z.array(splitDraftSchema).min(2).max(20),
  })
  .superRefine((value, context) => {
    if (value.mode === "PERCENTAGE" && value.splits.every((split) => (split.percentage ?? 0) <= 0)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "tables.split.invalidPercentage",
        path: ["splits"],
      });
    }
    if (value.mode === "CUSTOM" && value.splits.some((split) => split.amountMinor === undefined)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "tables.split.invalidAmount",
        path: ["splits"],
      });
    }
  });

export const settleSplitPayloadSchema = z.object({
  method: z.enum(["CASH", "UPI", "QR", "CARD", "ONLINE", "BANK_TRANSFER"]),
  reference: z.string().trim().max(120).optional(),
});

export type CreateTableInput = z.infer<typeof createTableSchema>;
export type MergeSelection = z.infer<typeof mergeSelectionSchema>;
export type TransferOrderInput = z.infer<typeof transferOrderSchema>;
export type LinkOrderInput = z.infer<typeof linkOrderSchema>;
export type CreateSplitsPayloadInput = z.infer<typeof createSplitsPayloadSchema>;
export type SettleSplitPayloadInput = z.infer<typeof settleSplitPayloadSchema>;
