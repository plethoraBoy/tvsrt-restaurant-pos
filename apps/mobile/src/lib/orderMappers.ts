import type { CreateOrderInput, RecordPaymentInput } from "@restaurant-pos/validation";
import type { CartLine } from "@/stores/cart";

/**
 * The shared validation schema carries minor units and ids. This app also keeps
 * the display names needed by the backend order endpoint alongside the payload.
 */
export type CreateOrderPayload = CreateOrderInput & { clientLines?: CartLine[] };

function sameSelection(
  line: CartLine,
  item: CreateOrderInput["items"][number],
): boolean {
  return (
    line.menuItemId === item.menuItemId &&
    (line.variantId ?? undefined) === (item.variantId ?? undefined) &&
    [...line.addonIds].sort().join(",") === [...item.addonIds].sort().join(",")
  );
}

/** Map a validated shared order input to the backend's order body. */
export function toBackendOrderBody(input: CreateOrderPayload) {
  return {
    branchId: input.branchId,
    tableId: input.tableId,
    customerId: input.customerId,
    type: input.type,
    notes: input.notes,
    discount: (input.orderDiscountMinor ?? 0) / 100,
    serviceCharge: (input.serviceChargeMinor ?? 0) / 100,
    deliveryCharge: (input.deliveryChargeMinor ?? 0) / 100,
    items: input.items.map((item) => {
      const line = input.clientLines?.find((entry) => sameSelection(entry, item));
      // The backend multiplies add-on price by quantity; shared totals add the
      // selected add-ons once per line. Divide here so both totals agree.
      const addonPrice = item.addonTotalMinor / 100 / item.quantity;
      return {
        menuItemId: item.menuItemId,
        variantName: line?.variantName ?? undefined,
        quantity: item.quantity,
        addons:
          addonPrice > 0
            ? [
                {
                  name: line?.addonNames.join(", ") || "Add-ons",
                  price: addonPrice,
                  quantity: 1,
                },
              ]
            : [],
        discount: (item.discountMinor ?? 0) / 100,
        notes: item.notes,
      };
    }),
  };
}

/** Map a validated shared payment input to the backend's payment body. */
export function toBackendPaymentBody(input: RecordPaymentInput) {
  return {
    orderId: input.orderId,
    method: input.method,
    amount: input.amountMinor / 100,
    reference: input.reference,
  };
}
