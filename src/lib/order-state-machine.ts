import type { OrderStatus } from "@/generated/prisma/enums";

// Allowed forward transitions for OrderStatus. Defense-in-depth against
// admin-side mistakes (e.g. moving DELIVERED back to PROCESSING) and against
// an attacker who somehow gets to call `changeOrderStatus` and tries
// CREATED → PAID without a real ЮKassa webhook.
const ALLOWED_TRANSITIONS: Record<OrderStatus, ReadonlyArray<OrderStatus>> = {
  PENDING: ["PAID", "PROCESSING", "CANCELLED"],
  PAID: ["PROCESSING", "CANCELLED", "REFUNDED"],
  PROCESSING: ["SHIPPED", "CANCELLED", "REFUNDED"],
  SHIPPED: ["DELIVERED", "REFUNDED"],
  DELIVERED: ["REFUNDED"],
  CANCELLED: [],
  REFUNDED: [],
};

export function isAllowedTransition(
  from: OrderStatus,
  to: OrderStatus
): boolean {
  if (from === to) return true; // re-saving same status is a no-op, allow.
  return ALLOWED_TRANSITIONS[from].includes(to);
}

export function describeBlockedTransition(
  from: OrderStatus,
  to: OrderStatus
): string {
  return `Недопустимый переход «${from}» → «${to}». Этот шаг невозможен из текущего статуса.`;
}
