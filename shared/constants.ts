export const ORDER_TYPES = ["DINE_IN", "TAKEAWAY", "PICKUP", "DELIVERY", "COUNTER", "ONLINE"] as const;
export const ORDER_STATUSES = ["PENDING", "ACCEPTED", "PREPARING", "READY", "SERVED", "COMPLETED", "CANCELLED"] as const;
export const PAYMENT_METHODS = ["CASH", "UPI", "CARD", "QR", "ONLINE"] as const;
export const TABLE_STATUSES = ["AVAILABLE", "OCCUPIED", "RESERVED", "CLEANING"] as const;