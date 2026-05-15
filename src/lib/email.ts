import { Resend } from "resend";
import { SITE } from "./site";
import { formatPrice } from "./money";

// Resend transport. Without RESEND_API_KEY all sends mock-log (dev mode); the
// rest of the app calls the same functions and never knows the difference.
const apiKey = process.env.RESEND_API_KEY;
const FROM = process.env.RESEND_FROM ?? `${SITE.name} <onboarding@resend.dev>`;
const resend = apiKey ? new Resend(apiKey) : null;

// Public URL for assets that travel inside email HTML (logo, etc). Mail
// clients fetch images from a public host — localhost / 127.0.0.1 / *.local
// are unreachable from Gmail/Outlook. EMAIL_PUBLIC_URL takes precedence so
// staging+dev can point at the prod CDN. Otherwise fall back to NEXT_PUBLIC_APP_URL,
// then SITE.url, rejecting any localhost-shaped value along the way.
function resolvePublicUrl(): string {
  const candidates = [
    process.env.EMAIL_PUBLIC_URL,
    process.env.NEXT_PUBLIC_APP_URL,
  ];
  for (const c of candidates) {
    if (!c) continue;
    if (/localhost|127\.0\.0\.1|\.local(\b|:)/i.test(c)) continue;
    return c.replace(/\/$/, "");
  }
  return SITE.url.replace(/\/$/, "");
}
const PUBLIC_URL = resolvePublicUrl();

type SendArgs = {
  to: string;
  subject: string;
  html: string;
  // Plain-text alternative — improves deliverability and accessibility
  // (screen-readers, gmail's "view text version", spam scoring).
  text?: string;
};

async function send({ to, subject, html, text }: SendArgs) {
  if (!resend) {
    if (process.env.NODE_ENV !== "production") {
      console.log(
        `[email mock] → ${to} / "${subject}"\n${(text ?? html.replace(/<[^>]+>/g, " ")).slice(0, 240)}…`
      );
    }
    return { ok: true, mocked: true };
  }
  try {
    await resend.emails.send({ from: FROM, to, subject, html, text });
    return { ok: true, mocked: false };
  } catch (e) {
    console.error("[email] send failed:", e);
    return { ok: false, error: String(e) };
  }
}

// ─── Brand shell ────────────────────────────────────────────────────────────
//
// Email-safe HTML: inline styles only, table-based layout (Outlook still
// can't render flexbox). Colors / fonts mirror the site's design system.

const C = SITE.brandColors;

function shell(args: {
  preheader?: string; // hidden preview text shown in inbox list
  heading: string; // big title at the top of the card
  body: string; // pre-rendered HTML for the card body
  ctaUrl?: string;
  ctaLabel?: string;
  footerNote?: string; // optional disclaimer above legal block
}): string {
  const ctaBlock = args.ctaUrl && args.ctaLabel
    ? `
      <tr>
        <td style="padding-top:8px;">
          <table role="presentation" cellspacing="0" cellpadding="0" border="0">
            <tr>
              <td style="background:${C.foreground};border-radius:999px;">
                <a href="${args.ctaUrl}" target="_blank" rel="noopener" style="display:inline-block;padding:14px 28px;color:${C.cream};text-decoration:none;font-family:'Manrope',Arial,sans-serif;font-size:14px;font-weight:600;letter-spacing:0.01em;">
                  ${args.ctaLabel}
                </a>
              </td>
            </tr>
          </table>
        </td>
      </tr>`
    : "";

  return `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${args.heading}</title>
</head>
<body style="margin:0;padding:0;background:${C.cream};font-family:'Manrope','Helvetica Neue',Arial,sans-serif;color:${C.foreground};">
${args.preheader ? `<div style="display:none;max-height:0;overflow:hidden;color:${C.cream};opacity:0;">${args.preheader}</div>` : ""}
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:${C.cream};padding:32px 16px;">
  <tr>
    <td align="center">
      <table role="presentation" width="540" cellspacing="0" cellpadding="0" border="0" style="max-width:540px;">

        <!-- Brand bar -->
        <tr>
          <td align="center" style="padding-bottom:16px;">
            <a href="${SITE.url}" target="_blank" rel="noopener" style="text-decoration:none;color:${C.foreground};">
              <table role="presentation" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td style="vertical-align:middle;padding-right:10px;">
                    <img src="${PUBLIC_URL}${SITE.brandLogoUrl}" alt="${SITE.name}" width="40" height="40" style="display:block;border-radius:8px;" />
                  </td>
                  <td style="vertical-align:middle;font-family:'Unbounded','Manrope',Arial,sans-serif;font-size:18px;font-weight:700;letter-spacing:-0.01em;color:${C.foreground};">
                    ${SITE.name}
                  </td>
                </tr>
              </table>
            </a>
          </td>
        </tr>

        <!-- Card -->
        <tr>
          <td style="background:#ffffff;border:1px solid ${C.border};border-radius:24px;padding:36px 32px;box-shadow:0 1px 2px rgba(0,0,0,0.02);">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
              <tr>
                <td style="padding-bottom:18px;">
                  <h1 style="margin:0;font-family:'Unbounded','Manrope',Arial,sans-serif;font-size:24px;line-height:1.2;font-weight:700;letter-spacing:-0.01em;color:${C.foreground};">
                    ${args.heading}
                  </h1>
                </td>
              </tr>
              <tr>
                <td style="font-size:15px;line-height:1.6;color:${C.foreground};">
                  ${args.body}
                </td>
              </tr>
              ${ctaBlock}
            </table>
          </td>
        </tr>

        ${
          args.footerNote
            ? `<tr>
                 <td style="padding:18px 8px 0;font-size:12px;line-height:1.5;color:${C.muted};">
                   ${args.footerNote}
                 </td>
               </tr>`
            : ""
        }

        <!-- Legal footer -->
        <tr>
          <td style="padding:24px 8px 0;border-top:1px solid ${C.border};margin-top:24px;font-size:12px;line-height:1.6;color:${C.muted};">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top:24px;">
              <tr>
                <td style="padding-bottom:6px;">
                  <strong style="color:${C.foreground};">${SITE.legalName}</strong>
                </td>
              </tr>
              <tr>
                <td style="padding-bottom:4px;">
                  ИНН ${SITE.inn} · ОГРНИП ${SITE.ogrnip}
                </td>
              </tr>
              <tr>
                <td style="padding-bottom:4px;">
                  ${SITE.address} · ${SITE.phone}
                </td>
              </tr>
              <tr>
                <td style="padding-top:10px;">
                  <a href="${SITE.url}/privacy" style="color:${C.muted};text-decoration:underline;">Политика конфиденциальности</a>
                  &nbsp;·&nbsp;
                  <a href="${SITE.url}/account/settings" style="color:${C.muted};text-decoration:underline;">Настройки уведомлений</a>
                </td>
              </tr>
            </table>
          </td>
        </tr>

      </table>
    </td>
  </tr>
</table>
</body>
</html>`;
}

// ─── Email verification — 6-digit code ──────────────────────────────────────

export async function sendVerificationCode(
  to: string,
  recipientName: string,
  code: string
) {
  // Format the digits with a thin space so they're readable both visually
  // and to a screen reader (which tends to read 6 digits as one number).
  const display = `${code.slice(0, 3)} ${code.slice(3)}`;
  return send({
    to,
    subject: `Код подтверждения ${display} — ${SITE.name}`,
    text: `${recipientName}, ваш код подтверждения: ${code}\n\nКод действует 15 минут. Никому его не сообщайте.\n\n${SITE.name}`,
    html: shell({
      preheader: `Ваш код подтверждения: ${display}. Действует 15 минут.`,
      heading: "Подтвердите email",
      body: `
        <p style="margin:0 0 16px;">
          ${recipientName}, спасибо за регистрацию! Мы хотим убедиться,
          что email указан верно.
        </p>
        <p style="margin:0 0 20px;">
          Введите этот код в форме регистрации:
        </p>
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
          <tr>
            <td align="center" style="padding:8px 0 24px;">
              <div style="display:inline-block;background:${C.cream};border:1px solid ${C.border};border-radius:16px;padding:20px 32px;font-family:'Geist Mono','SF Mono',Menlo,monospace;font-size:36px;font-weight:700;letter-spacing:14px;color:${C.foreground};">
                ${display}
              </div>
            </td>
          </tr>
        </table>
        <p style="margin:0 0 8px;color:${C.muted};font-size:13px;">
          Код действует 15 минут. Никому его не сообщайте — сотрудники
          ${SITE.name} никогда не попросят его в письме или по телефону.
        </p>
      `,
      footerNote: `
        Если вы не регистрировались на ${SITE.name} — просто проигнорируйте
        это письмо. Без ввода кода аккаунт не создастся.
      `,
    }),
  });
}

// ─── Order confirmation ─────────────────────────────────────────────────────

type OrderItem = {
  productName: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
};
type OrderEmailData = {
  number: string;
  total: number;
  items: OrderItem[];
  recipientName: string;
  // B2B: presence of invoice link switches CTA from "Открыть заказ" to
  // "Скачать счёт", and adds a hint paragraph about settlement deadlines.
  isLegalEntity?: boolean;
  codAmount?: number | null;
};

export async function sendOrderConfirmation(to: string, order: OrderEmailData) {
  const itemsHtml = order.items
    .map(
      (it) => `
      <tr>
        <td style="padding:10px 0;border-bottom:1px solid ${C.border};font-size:14px;">
          ${it.productName}
          <span style="color:${C.muted};">× ${it.quantity}</span>
        </td>
        <td style="padding:10px 0;border-bottom:1px solid ${C.border};text-align:right;font-size:14px;font-weight:600;white-space:nowrap;">
          ${formatPrice(it.totalPrice)}
        </td>
      </tr>`
    )
    .join("");
  return send({
    to,
    subject: `Заказ ${order.number} принят · ${SITE.name}`,
    text: `${order.recipientName}, ваш заказ ${order.number} принят. Сумма: ${formatPrice(order.total)}.`,
    html: shell({
      preheader: `Заказ ${order.number} оформлен. Сумма ${formatPrice(order.total)}.`,
      heading: `Спасибо за заказ, ${order.recipientName}!`,
      body: `
        <p style="margin:0 0 12px;color:${C.muted};font-size:13px;">
          Номер заказа: <strong style="color:${C.foreground};font-family:'Geist Mono',monospace;">${order.number}</strong>
        </p>
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top:8px;">
          ${itemsHtml}
          <tr>
            <td style="padding-top:14px;font-size:16px;font-weight:700;">Итого</td>
            <td style="padding-top:14px;text-align:right;font-size:18px;font-weight:700;font-family:'Unbounded','Manrope',Arial,sans-serif;">
              ${formatPrice(order.total)}
            </td>
          </tr>
        </table>
        ${
          order.isLegalEntity
            ? `<p style="margin:20px 0 0;color:${C.muted};font-size:13px;">
                 Счёт на оплату по реквизитам сформирован. Срок оплаты — 5 рабочих дней с момента
                 получения письма. После поступления средств мы соберём и отправим заказ.
               </p>`
            : order.codAmount && order.codAmount > 0
              ? `<p style="margin:20px 0 0;color:${C.muted};font-size:13px;">
                   <strong style="color:${C.foreground};">Наложенный платёж — ${formatPrice(order.codAmount)}.</strong>
                   Оплата происходит в пункте выдачи СДЭК при получении посылки.
                 </p>`
              : `<p style="margin:20px 0 0;color:${C.muted};font-size:13px;">
                   Чек по 54-ФЗ направлен ЮKassa автоматически на этот адрес.
                 </p>`
        }
      `,
      ctaUrl: order.isLegalEntity
        ? `${SITE.url}/account/orders/${order.number}/invoice`
        : `${SITE.url}/account/orders/${order.number}`,
      ctaLabel: order.isLegalEntity ? "Скачать счёт" : "Открыть заказ",
    }),
  });
}

// ─── Order status change ────────────────────────────────────────────────────

const STATUS_TITLES: Record<string, string> = {
  PAID: "Заказ оплачен",
  PROCESSING: "Заказ собирается",
  SHIPPED: "Заказ отправлен",
  DELIVERED: "Заказ доставлен",
  CANCELLED: "Заказ отменён",
  REFUNDED: "Возврат завершён",
};

const STATUS_TEXTS: Record<string, string> = {
  PAID: "Оплата подтверждена. Мы начинаем сборку.",
  PROCESSING: "Собираем ваш заказ — обычно это занимает 1-2 рабочих дня.",
  SHIPPED: "Заказ передан в службу доставки. Отслеживайте статус по трек-номеру.",
  DELIVERED: "Спасибо за покупку! Если есть впечатления о товарах — будем благодарны за отзыв.",
  CANCELLED: "Заказ отменён. Если оплата была — вернём средства в течение 3-5 рабочих дней.",
  REFUNDED: "Возврат обработан. Средства поступят на карту в течение 3-5 рабочих дней.",
};

export async function sendOrderStatusChange(
  to: string,
  number: string,
  status: keyof typeof STATUS_TITLES,
  recipientName: string,
  trackingNumber?: string | null
) {
  const title = STATUS_TITLES[status] ?? "Статус заказа изменился";
  const text = STATUS_TEXTS[status] ?? "";
  const trackingBlock = trackingNumber
    ? `<p style="margin:14px 0 0;color:${C.muted};font-size:13px;">
         Трек-номер: <strong style="color:${C.foreground};font-family:'Geist Mono',monospace;">${trackingNumber}</strong>
       </p>`
    : "";

  return send({
    to,
    subject: `${title} · ${number}`,
    text: `${title}. Заказ ${number}. ${text}${trackingNumber ? ` Трек: ${trackingNumber}` : ""}`,
    html: shell({
      preheader: text,
      heading: `${recipientName}, ${title.toLowerCase()}`,
      body: `
        <p style="margin:0 0 12px;color:${C.muted};font-size:13px;">
          Заказ <strong style="color:${C.foreground};font-family:'Geist Mono',monospace;">${number}</strong>
        </p>
        <p style="margin:0;">${text}</p>
        ${trackingBlock}
      `,
      ctaUrl: `${SITE.url}/account/orders/${number}`,
      ctaLabel: "Открыть заказ",
    }),
  });
}

// ─── Welcome ────────────────────────────────────────────────────────────────

export async function sendWelcomeEmail(to: string, recipientName: string) {
  return send({
    to,
    subject: `Добро пожаловать в ${SITE.name} · промокод WELCOME10`,
    text:
      `${recipientName}, добро пожаловать! Дарим скидку 10% по промокоду ` +
      `WELCOME10 на первый заказ. Каталог: ${SITE.url}/catalog`,
    html: shell({
      preheader: "Скидка 10% по промокоду WELCOME10 на первый заказ.",
      heading: `${recipientName}, рады знакомству!`,
      body: `
        <p style="margin:0 0 14px;">
          Аккаунт создан — теперь можно отслеживать заказы, сохранять адреса
          и собирать понравившиеся товары в избранное.
        </p>
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:6px 0 18px;">
          <tr>
            <td align="center" style="padding:18px;background:${C.cream};border:1px dashed ${C.ochre};border-radius:14px;">
              <p style="margin:0 0 6px;font-size:11px;font-weight:600;letter-spacing:1.5px;text-transform:uppercase;color:${C.muted};">
                Подарок на знакомство
              </p>
              <p style="margin:0 0 8px;font-family:'Geist Mono','SF Mono',Menlo,monospace;font-size:24px;font-weight:700;letter-spacing:6px;color:${C.foreground};">
                WELCOME10
              </p>
              <p style="margin:0;font-size:13px;color:${C.muted};">
                −10% на первый заказ. Введите код на странице корзины.
              </p>
            </td>
          </tr>
        </table>
        <p style="margin:0;color:${C.muted};font-size:13px;">
          Доставляем по всему Дальнему Востоку — от Владивостока до Хабаровска.
        </p>
      `,
      ctaUrl: `${SITE.url}/catalog`,
      ctaLabel: "Открыть каталог",
    }),
  });
}

// ─── Password reset ─────────────────────────────────────────────────────────

export async function sendPasswordReset(
  to: string,
  recipientName: string,
  token: string
) {
  const link = `${SITE.url}/reset-password?token=${encodeURIComponent(token)}`;
  return send({
    to,
    subject: `Восстановление пароля · ${SITE.name}`,
    text: `${recipientName}, перейдите по ссылке, чтобы задать новый пароль: ${link}\nСсылка действует 1 час.`,
    html: shell({
      preheader: "Ссылка для сброса пароля действует 1 час.",
      heading: `${recipientName}, сброс пароля`,
      body: `
        <p style="margin:0 0 12px;">
          Перейдите по ссылке ниже, чтобы задать новый пароль.
          Ссылка действует <strong>1 час</strong> и сработает только один раз.
        </p>
        <p style="margin:0;color:${C.muted};font-size:13px;">
          Если запрос не от вас — ничего не делайте. Текущий пароль продолжит
          работать.
        </p>
      `,
      ctaUrl: link,
      ctaLabel: "Сбросить пароль",
      footerNote:
        "Письмо сгенерировано автоматически — не отвечайте на него.",
    }),
  });
}

// ─── Email verification (link variant — for future "change email" flow) ────

export async function sendEmailVerification(
  to: string,
  recipientName: string,
  token: string
) {
  const link = `${SITE.url}/verify-email?token=${encodeURIComponent(token)}`;
  return send({
    to,
    subject: `Подтвердите email · ${SITE.name}`,
    text: `${recipientName}, перейдите по ссылке для подтверждения email: ${link}`,
    html: shell({
      preheader: "Ссылка для подтверждения нового email.",
      heading: `${recipientName}, подтвердите email`,
      body: `
        <p style="margin:0 0 12px;">
          Нажмите кнопку ниже — это подтвердит, что новый адрес принадлежит вам.
        </p>
        <p style="margin:0;color:${C.muted};font-size:13px;">
          Ссылка действует 24 часа. Если вы не запрашивали смену email —
          проигнорируйте письмо.
        </p>
      `,
      ctaUrl: link,
      ctaLabel: "Подтвердить email",
    }),
  });
}

// ─── Stock-notify confirmation (double opt-in) ─────────────────────────────

export async function sendStockNotifyConfirmation(
  to: string,
  args: { productName: string; confirmUrl: string }
) {
  return send({
    to,
    subject: `Подтвердите подписку на «${args.productName}»`,
    text: `Подтвердите подписку: ${args.confirmUrl}`,
    html: shell({
      preheader: `Подтвердите подписку на уведомление о появлении «${args.productName}».`,
      heading: "Подтвердите подписку",
      body: `
        <p style="margin:0 0 12px;">
          Кто-то указал этот email при подписке на уведомление о появлении
          товара <strong>«${args.productName}»</strong>.
        </p>
        <p style="margin:0;color:${C.muted};font-size:13px;">
          Если запрос не от вас — просто проигнорируйте письмо.
          Без подтверждения мы не отправим вам никаких уведомлений.
        </p>
      `,
      ctaUrl: args.confirmUrl,
      ctaLabel: "Подтвердить подписку",
    }),
  });
}

// ─── Stock + price alerts ──────────────────────────────────────────────────

export async function sendStockAlert(
  to: string,
  recipientName: string,
  product: { name: string; slug: string; basePrice: number }
) {
  return send({
    to,
    subject: `«${product.name}» снова в наличии`,
    text: `${recipientName}, товар из избранного снова в продаже: ${SITE.url}/p/${product.slug}`,
    html: shell({
      preheader: `«${product.name}» снова в наличии — ${formatPrice(product.basePrice)}.`,
      heading: "Товар появился на складе",
      body: `
        <p style="margin:0 0 12px;">
          ${recipientName}, ваш товар из избранного снова в наличии:
        </p>
        <p style="margin:0 0 4px;font-weight:600;font-size:16px;">${product.name}</p>
        <p style="margin:0;font-family:'Unbounded','Manrope',Arial,sans-serif;font-size:20px;font-weight:700;color:${C.foreground};">
          ${formatPrice(product.basePrice)}
        </p>
      `,
      ctaUrl: `${SITE.url}/p/${product.slug}`,
      ctaLabel: "Открыть товар",
    }),
  });
}

export async function sendPriceAlert(
  to: string,
  recipientName: string,
  product: { name: string; slug: string; basePrice: number; oldPrice: number }
) {
  const drop = Math.round(
    ((product.oldPrice - product.basePrice) / product.oldPrice) * 100
  );
  return send({
    to,
    subject: `Цена снижена на ${drop}% · ${product.name}`,
    text: `${recipientName}, цена снижена: ${SITE.url}/p/${product.slug}`,
    html: shell({
      preheader: `«${product.name}» — теперь ${formatPrice(product.basePrice)} (-${drop}%).`,
      heading: `Цена снизилась на ${drop}%`,
      body: `
        <p style="margin:0 0 12px;">
          ${recipientName}, у товара из избранного новая цена:
        </p>
        <p style="margin:0 0 6px;font-weight:600;font-size:16px;">${product.name}</p>
        <p style="margin:0;">
          <span style="font-family:'Unbounded','Manrope',Arial,sans-serif;font-size:22px;font-weight:700;">${formatPrice(product.basePrice)}</span>
          <span style="margin-left:10px;color:${C.muted};text-decoration:line-through;">${formatPrice(product.oldPrice)}</span>
        </p>
      `,
      ctaUrl: `${SITE.url}/p/${product.slug}`,
      ctaLabel: "Открыть товар",
    }),
  });
}
