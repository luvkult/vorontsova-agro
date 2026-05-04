// Minimal YooKassa client. With YOOKASSA_SHOP_ID/YOOKASSA_SECRET_KEY set we
// hit the real API; otherwise we return a mock payment for demo/test mode.
// Docs: https://yookassa.ru/developers/api

type CreatePaymentInput = {
  orderId: string;
  orderNumber: string;
  amount: number; // kopecks
  currency: string; // RUB
  description: string;
  returnUrl: string;
  customerEmail?: string;
  customerPhone?: string;
  // Override the deterministic idempotence key — resume-payment uses
  // `attempt:<timestamp>` so YooKassa mints a fresh payment instead of
  // returning the existing one (which can already be in `canceled` state
  // from the previous abandoned redirect).
  idempotenceKey?: string;
};

export type PaymentResult = {
  paymentId: string;
  confirmationUrl: string;
  status: "pending" | "succeeded" | "test_mock";
};

const SHOP_ID = process.env.YOOKASSA_SHOP_ID;
const SECRET = process.env.YOOKASSA_SECRET_KEY;
const isConfigured = Boolean(SHOP_ID && SECRET);

export function isYookassaConfigured() {
  return isConfigured;
}

export async function createPayment(
  input: CreatePaymentInput
): Promise<PaymentResult> {
  if (!isConfigured) {
    return {
      paymentId: `test_${input.orderId}`,
      confirmationUrl: `${input.returnUrl}?orderId=${input.orderId}&mock=1`,
      status: "test_mock",
    };
  }

  const body = {
    amount: {
      value: (input.amount / 100).toFixed(2),
      currency: input.currency,
    },
    capture: true,
    confirmation: {
      type: "redirect",
      return_url: input.returnUrl,
    },
    description: `Заказ ${input.orderNumber}`,
    metadata: { orderId: input.orderId, orderNumber: input.orderNumber },
    receipt: input.customerEmail
      ? {
          customer: {
            email: input.customerEmail,
            ...(input.customerPhone ? { phone: input.customerPhone.replace(/\D/g, "") } : {}),
          },
          items: [
            {
              description: `Заказ ${input.orderNumber}`,
              quantity: "1",
              amount: {
                value: (input.amount / 100).toFixed(2),
                currency: input.currency,
              },
              vat_code: 1,
              payment_subject: "commodity",
              payment_mode: "full_payment",
            },
          ],
        }
      : undefined,
  };

  // Default key: deterministic from orderId — protects against double
  // submit on the original checkout. Resume-payment overrides with a
  // unique attempt key so YooKassa creates a fresh payment instead of
  // re-returning the abandoned one (or 400'ing if status changed).
  const idempotenceKey = input.idempotenceKey ?? `order:${input.orderId}`;

  const response = await fetch("https://api.yookassa.ru/v3/payments", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Idempotence-Key": idempotenceKey,
      Authorization:
        "Basic " + Buffer.from(`${SHOP_ID}:${SECRET}`).toString("base64"),
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`ЮKassa: ${response.status} ${text}`);
  }
  const data = (await response.json()) as {
    id: string;
    status: string;
    confirmation: { confirmation_url: string };
  };
  return {
    paymentId: data.id,
    confirmationUrl: data.confirmation.confirmation_url,
    status: data.status === "succeeded" ? "succeeded" : "pending",
  };
}
