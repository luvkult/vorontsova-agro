// Russian labels for every database enum that ever shows up in the UI.
// Single source of truth — keep in sync with prisma/schema.prisma. Latin
// codes never reach the user (they belong to the wire format only).

import type {
  OrderStatus,
  PaymentMethod,
  DeliveryMethod,
  UserRole,
  NotificationType,
} from "@/generated/prisma/enums";

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  PENDING: "Ожидает оплаты",
  PAID: "Оплачен",
  PROCESSING: "В обработке",
  SHIPPED: "Отправлен",
  DELIVERED: "Доставлен",
  CANCELLED: "Отменён",
  REFUNDED: "Возврат завершён",
};

export const ORDER_STATUS_DESCRIPTION: Record<OrderStatus, string> = {
  PENDING: "Заказ создан, ждём оплату",
  PAID: "Оплата подтверждена. Передаём заказ в сборку.",
  PROCESSING: "Сборка заказа — обычно 1-2 рабочих дня",
  SHIPPED: "Передан в службу доставки. Отслеживайте по трек-номеру.",
  DELIVERED: "Заказ получен. Ждём ваш отзыв!",
  CANCELLED: "Заказ отменён. Если оплата прошла — вернём средства за 3-5 дней.",
  REFUNDED: "Возврат обработан. Средства поступят за 3-5 дней.",
};

// Tone-specific styling for status badges. Keys mirror OrderStatus.
// `inline-flex` (instead of inline span default) is what actually keeps the
// pill background as a single rectangle — `whitespace-nowrap` alone only
// stops the text from breaking, the bg of an inline element still tears
// across line boxes when the badge wraps within a tight column.
const BADGE_BASE = "inline-flex max-w-full items-center whitespace-nowrap";
export const ORDER_STATUS_TONE: Record<OrderStatus, string> = {
  PENDING: `${BADGE_BASE} bg-warning/15 text-warning`,
  PAID: `${BADGE_BASE} bg-success/15 text-success`,
  PROCESSING: `${BADGE_BASE} bg-brand/15 text-brand`,
  SHIPPED: `${BADGE_BASE} bg-brand/15 text-brand`,
  DELIVERED: `${BADGE_BASE} bg-success/15 text-success`,
  CANCELLED: `${BADGE_BASE} bg-destructive/15 text-destructive`,
  REFUNDED: `${BADGE_BASE} bg-muted text-muted-foreground`,
};

// `paymentStatus` is a free-text column in the DB (legacy of YooKassa flow),
// not a Prisma enum — keep the union here.
export const PAYMENT_STATUS_LABEL: Record<string, string> = {
  pending: "Ожидает оплаты",
  paid: "Оплачен",
  failed: "Не удалось оплатить",
  refunded: "Возвращён",
  cancelled: "Отменён",
};

export function paymentStatusLabel(value: string): string {
  return PAYMENT_STATUS_LABEL[value] ?? value;
}

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  YOOKASSA: "ЮKassa",
  CARD: "Картой онлайн",
  CASH: "Наличные при получении",
  TRANSFER: "Банковский перевод",
};

export const DELIVERY_METHOD_LABEL: Record<DeliveryMethod, string> = {
  PICKUP: "Самовывоз",
  COURIER: "Курьер",
  POST: "Почта России",
  CDEK: "СДЭК",
  BOXBERRY: "Boxberry",
  TRANSPORT: "Транспортная компания",
};

export const USER_ROLE_LABEL: Record<UserRole, string> = {
  CUSTOMER: "Клиент",
  STAFF: "Сотрудник",
  ADMIN: "Администратор",
};

export const NOTIFICATION_TYPE_LABEL: Record<NotificationType, string> = {
  ORDER: "Заказ",
  STOCK_ALERT: "Появился в наличии",
  PRICE_ALERT: "Снижение цены",
  PROMO: "Акция",
  SYSTEM: "Система",
};

// Support ticket status / priority — separate file dependency to avoid
// pulling support enums into every place that imports order labels.
export const SUPPORT_STATUS_LABEL: Record<string, string> = {
  OPEN: "Открыт",
  PENDING: "В работе",
  RESOLVED: "Решён",
  CLOSED: "Закрыт",
};

export const SUPPORT_STATUS_TONE: Record<string, string> = {
  OPEN: "bg-warning/15 text-warning",
  PENDING: "bg-brand/15 text-brand",
  RESOLVED: "bg-success/15 text-success",
  CLOSED: "bg-muted text-muted-foreground",
};

export const SUPPORT_PRIORITY_LABEL: Record<string, string> = {
  LOW: "Низкий",
  NORMAL: "Обычный",
  HIGH: "Высокий",
  URGENT: "Срочный",
};

export const SUPPORT_PRIORITY_TONE: Record<string, string> = {
  LOW: "bg-muted text-muted-foreground",
  NORMAL: "bg-secondary/60 text-foreground",
  HIGH: "bg-warning/15 text-warning",
  URGENT: "bg-destructive/15 text-destructive",
};
