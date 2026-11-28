import { API_ROUTES } from "@restaurant-pos/configuration";
import type { OfflineOperation } from "@restaurant-pos/types";
import type { RecordPaymentInput } from "@restaurant-pos/validation";
import { api } from "./api";
import { toBackendOrderBody, type CreateOrderPayload } from "./orderMappers";
import { postRecordPayment, type PaymentRequestOptions } from "./recordPayment";

interface KitchenStatusPayload {
  ticketId: string;
  status: string;
}

interface TableStatusPayload {
  tableId: string;
  status: string;
  orderId?: string;
}

/** Replay a queued mutation against the shared API client using its original idempotency key. */
export async function dispatchOfflineOperation(
  operation: OfflineOperation,
  options: PaymentRequestOptions = {},
): Promise<void> {
  switch (operation.type) {
    case "CREATE_ORDER":
      await api.post(API_ROUTES.orders, toBackendOrderBody(operation.payload as CreateOrderPayload), {
        headers: { "Idempotency-Key": operation.idempotencyKey },
      });
      return;
    case "RECORD_PAYMENT": {
      const payload = operation.payload as unknown as RecordPaymentInput;
      // The persisted operation key is the identity of this logical attempt.
      await postRecordPayment({ ...payload, idempotencyKey: operation.idempotencyKey }, options);
      return;
    }
    case "UPDATE_KITCHEN_STATUS": {
      const payload = operation.payload as KitchenStatusPayload;
      await api.patch(
        `${API_ROUTES.kitchen}/${payload.ticketId}`,
        { status: payload.status },
        { headers: { "Idempotency-Key": operation.idempotencyKey } },
      );
      return;
    }
    case "UPDATE_TABLE": {
      const payload = operation.payload as TableStatusPayload;
      await api.request(`${API_ROUTES.floors}/tables/${payload.tableId}`, {
        method: "PUT",
        body: { status: payload.status, orderId: payload.orderId },
        headers: { "Idempotency-Key": operation.idempotencyKey },
      });
      return;
    }
    case "STOCK_ADJUSTMENT":
      await api.post(`${API_ROUTES.inventory}/adjust`, operation.payload, {
        headers: { "Idempotency-Key": operation.idempotencyKey },
      });
      return;
  }
}
