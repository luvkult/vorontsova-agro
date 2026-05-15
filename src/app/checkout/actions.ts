"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { createPayment } from "@/lib/yookassa";
import { sendOrderConfirmation } from "@/lib/email";
import { createNotification } from "@/lib/notifications";
import { ADMIN_CHANNEL, publish } from "@/lib/support";
import { SITE } from "@/lib/site";
import * as cdek from "@/lib/cdek";
import * as boxberry from "@/lib/boxberry";
import * as pochta from "@/lib/pochta";
import { DeliveryMethod, PaymentMethod } from "@/generated/prisma/enums";

// Hard caps mirror cart-store/CART_LIMITS so client and server agree.
// `quantity` is bounded both for UX (no funny "100×" bulk discount loopholes)
// and to keep zod type-safe ints away from JS Number.MAX_SAFE_INTEGER.
const checkoutSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Введите имя")
    .max(120, "Имя слишком длинное"),
  email: z.string().email("Корректный email").max(200),
  phone: z
    .string()
    .trim()
    .min(10, "Корректный телефон")
    .max(20, "Телефон слишком длинный")
    .regex(/^[+\d\s\-()]+$/, "Только цифры и + - ( )"),
  countryCode: z.string().min(2).max(3),
  cityName: z.string().trim().min(2, "Введите город").max(80),
  region: z.string().trim().max(120).optional(),
  street: z.string().trim().max(120).optional().or(z.literal("").transform(() => undefined)),
  house: z.string().trim().max(20).optional(),
  apartment: z.string().trim().max(20).optional(),
  postalCode: z
    .string()
    .trim()
    .max(10)
    .optional()
    .or(z.literal("").transform(() => undefined)),
  comment: z.string().trim().max(2000).optional(),
  cityId: z.string().min(1, "Выберите город").max(40),
  pickupPointId: z
    .string()
    .min(1)
    .max(60)
    .optional()
    .or(z.literal("").transform(() => undefined)),
  deliveryMethod: z.nativeEnum(DeliveryMethod),
  paymentMethod: z.nativeEnum(PaymentMethod),
  couponCode: z
    .string()
    .trim()
    .toUpperCase()
    .min(2)
    .max(40)
    .optional()
    .or(z.literal("").transform(() => undefined)),
  items: z
    .array(
      z.object({
        productId: z.string().min(1).max(40),
        variantId: z.string().min(1).max(40).optional().nullable(),
        quantity: z.number().int().min(1).max(99, "Максимум 99 шт."),
      })
    )
    .min(1, "Корзина пуста")
    .max(50, "В корзине не больше 50 разных товаров"),
  // B2B-блок: появляется когда покупатель — юр.лицо и платит безналом.
  // Все поля приходят опционально; рефайн ниже проверяет их обязательность
  // при isLegalEntity + paymentMethod = TRANSFER.
  isLegalEntity: z
    .union([z.boolean(), z.literal("on"), z.literal("true"), z.literal("false")])
    .optional()
    .transform((v) => v === true || v === "on" || v === "true"),
  legalName: z.string().trim().max(200).optional().or(z.literal("").transform(() => undefined)),
  legalInn: z
    .string()
    .trim()
    .regex(/^\d{10}$|^\d{12}$/, "ИНН: 10 (юрлицо) или 12 (ИП) цифр")
    .optional()
    .or(z.literal("").transform(() => undefined)),
  legalKpp: z
    .string()
    .trim()
    .regex(/^\d{9}$/, "КПП: ровно 9 цифр")
    .optional()
    .or(z.literal("").transform(() => undefined)),
  legalAddress: z.string().trim().max(300).optional().or(z.literal("").transform(() => undefined)),
  legalBankName: z.string().trim().max(200).optional().or(z.literal("").transform(() => undefined)),
  legalBankAccount: z
    .string()
    .trim()
    .regex(/^\d{20}$/, "Расчётный счёт: ровно 20 цифр")
    .optional()
    .or(z.literal("").transform(() => undefined)),
  legalBankBik: z
    .string()
    .trim()
    .regex(/^\d{9}$/, "БИК: ровно 9 цифр")
    .optional()
    .or(z.literal("").transform(() => undefined)),
})
.superRefine((data, ctx) => {
  // Юрлицо обязательно сейчас только при безналичной оплате — иначе
  // менеджеру некуда выставлять счёт.
  if (data.isLegalEntity && data.paymentMethod !== "TRANSFER") {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["paymentMethod"],
      message: "Для оплаты от юр.лица выберите способ «Безнал по реквизитам».",
    });
  }
  if (data.paymentMethod === "TRANSFER" && data.isLegalEntity) {
    const required: Array<[keyof typeof data, string]> = [
      ["legalName", "Название организации"],
      ["legalInn", "ИНН"],
      ["legalAddress", "Юридический адрес"],
    ];
    for (const [field, label] of required) {
      if (!data[field]) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [field as string],
          message: `${label} обязательно`,
        });
      }
    }
    // КПП требуется только если ИНН 10 цифр (юрлицо). У ИП (12 цифр) КПП нет.
    if (data.legalInn && data.legalInn.length === 10 && !data.legalKpp) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["legalKpp"],
        message: "КПП обязателен для юр.лица",
      });
    }
  }
});

export type CheckoutState = {
  ok?: boolean;
  error?: string;
  fieldErrors?: Record<string, string>;
};

type DeliveryCalcInput = {
  method: DeliveryMethod;
  city: { cdekCode: number | null; boxberryCode: string | null; isFarEast: boolean };
  subtotalKopecks: number;
  weightGrams: number;
  postalCode?: string;
  pickupPoint: { source: "OWN" | "CDEK" | "BOXBERRY"; externalCode: string | null } | null;
};

async function calculateDeliveryCostKopecks(input: DeliveryCalcInput): Promise<number> {
  const { method, city, subtotalKopecks, weightGrams } = input;
  if (method === "PICKUP") return 0;
  if (method === "COURIER") {
    if (subtotalKopecks >= SITE.freeDeliveryFrom) return 0;
    return SITE.deliveryFlatRub * 100;
  }
  if (method === "CDEK" && city.cdekCode) {
    try {
      const tariff = await cdek.calculateTariff({
        fromCityCode: cdek.SENDER_CITY_CODE,
        toCityCode: city.cdekCode,
        toPostalCode: input.postalCode,
        packages: [{ weight: Math.max(500, weightGrams), length: 30, width: 20, height: 15 }],
        tariffCode: cdek.TARIFF.DOOR_TO_PVZ,
      });
      if (!tariff.errors?.length && tariff.delivery_sum > 0) {
        return Math.ceil(tariff.delivery_sum) * 100;
      }
    } catch {
      // fall through to default
    }
  }
  if (method === "BOXBERRY" && city.boxberryCode && boxberry.isBoxberryConfigured()) {
    const result = await boxberry.calculateTariff({
      toCityCode: city.boxberryCode,
      weight: Math.max(500, weightGrams),
      declaredValue: Math.ceil(subtotalKopecks / 100),
    });
    if (result) return Math.ceil(result.price) * 100;
  }
  if (method === "POST" && input.postalCode) {
    const result = pochta.calculateTariff({
      postalCode: input.postalCode,
      weightGrams: Math.max(500, weightGrams),
    });
    if (result) return result.price * 100;
  }
  // Conservative fallback when API is unreachable — flat 390 RUB.
  return SITE.deliveryFlatRub * 100;
}

export async function createOrderAction(
  _prev: CheckoutState,
  formData: FormData
): Promise<CheckoutState> {
  const session = await auth();
  if (!session?.user?.id) redirect("/sign-in?next=/checkout");

  // Verify the session user still exists in the DB. After a seed reset
  // (or admin-side user deletion) the JWT cookie in the browser may point
  // to a vanished User row, which would later throw P2003 on Order.userId.
  // Kick those sessions back to /sign-in instead of crashing.
  const userExists = await db.user.findUnique({
    where: { id: session.user.id },
    select: { id: true },
  });
  if (!userExists) redirect("/sign-in?next=/checkout&stale=1");

  const itemsRaw = formData.get("items");
  let parsedItems: unknown;
  try {
    parsedItems = JSON.parse(typeof itemsRaw === "string" ? itemsRaw : "[]");
  } catch {
    return { error: "Корзина повреждена" };
  }

  const parsed = checkoutSchema.safeParse({
    fullName: formData.get("fullName"),
    email: formData.get("email"),
    phone: formData.get("phone"),
    countryCode: formData.get("countryCode") || "RU",
    cityName: formData.get("cityName"),
    region: formData.get("region") || undefined,
    street: formData.get("street") || "—",
    house: formData.get("house") || undefined,
    apartment: formData.get("apartment") || undefined,
    postalCode: formData.get("postalCode") || undefined,
    comment: formData.get("comment") || undefined,
    cityId: formData.get("cityId") || "",
    pickupPointId: formData.get("pickupPointId") || undefined,
    deliveryMethod: formData.get("deliveryMethod"),
    paymentMethod: formData.get("paymentMethod"),
    couponCode: formData.get("couponCode") || undefined,
    items: parsedItems,
    isLegalEntity: formData.get("isLegalEntity") || undefined,
    legalName: formData.get("legalName") || undefined,
    legalInn: formData.get("legalInn") || undefined,
    legalKpp: formData.get("legalKpp") || undefined,
    legalAddress: formData.get("legalAddress") || undefined,
    legalBankName: formData.get("legalBankName") || undefined,
    legalBankAccount: formData.get("legalBankAccount") || undefined,
    legalBankBik: formData.get("legalBankBik") || undefined,
  });

  if (!parsed.success) {
    return {
      error: "Проверьте корректность полей",
      fieldErrors: Object.fromEntries(
        parsed.error.issues.map((i) => [i.path[0] ?? "form", i.message])
      ),
    };
  }
  const data = parsed.data;

  // City required — server is the source of truth for tariff calc.
  const city = await db.city.findUnique({
    where: { id: data.cityId },
    select: {
      id: true,
      slug: true,
      name: true,
      cdekCode: true,
      boxberryCode: true,
      isFarEast: true,
      region: true,
    },
  });
  if (!city) {
    return { error: "Выберите город из списка." };
  }

  // Re-fetch products from DB to prevent client-side price tampering.
  const productIds = data.items.map((i) => i.productId);
  const products = await db.product.findMany({
    where: { id: { in: productIds }, isActive: true, deletedAt: null },
    include: { variants: true },
  });
  if (products.length === 0) {
    return {
      error:
        "Корзина устарела — товары больше недоступны. Откройте каталог и добавьте заново.",
    };
  }

  const resolvedLines = data.items.flatMap((line) => {
    const product = products.find((p) => p.id === line.productId);
    if (!product) return [];
    const variant = line.variantId
      ? product.variants.find((v) => v.id === line.variantId)
      : product.variants[0];
    if (!variant) return [];
    const unitPrice = product.basePrice + variant.priceDelta;
    return [
      {
        productId: product.id,
        variantId: variant.id,
        productName: product.name,
        productSku: product.sku,
        variantName: variant.name,
        unitPrice,
        quantity: line.quantity,
        totalPrice: unitPrice * line.quantity,
        weightGrams: product.weightGrams ?? 1500,
      },
    ];
  });

  if (resolvedLines.length === 0) {
    return { error: "Не удалось собрать заказ" };
  }

  const subtotal = resolvedLines.reduce((s, i) => s + i.totalPrice, 0);
  const totalWeight = resolvedLines.reduce(
    (s, i) => s + i.weightGrams * i.quantity,
    0
  );

  // Resolve pickup point if relevant — needed for ПВЗ-based methods.
  let pickupPoint: {
    id: string;
    address: string;
    source: "OWN" | "CDEK" | "BOXBERRY";
    externalCode: string | null;
  } | null = null;
  const needsPickup =
    data.deliveryMethod === "PICKUP" ||
    data.deliveryMethod === "CDEK" ||
    data.deliveryMethod === "BOXBERRY";
  if (needsPickup) {
    if (!data.pickupPointId) {
      return { error: "Выберите пункт выдачи." };
    }
    if (data.pickupPointId.startsWith("cdek-") || data.pickupPointId.startsWith("boxberry-")) {
      // Synthesised id from courier API — derive externalCode + source.
      const [src, ...rest] = data.pickupPointId.split("-");
      pickupPoint = {
        id: data.pickupPointId,
        address: formData.get("pickupPointAddress")?.toString() || "—",
        source: src === "cdek" ? "CDEK" : "BOXBERRY",
        externalCode: rest.join("-"),
      };
    } else {
      const own = await db.pickupPoint.findUnique({
        where: { id: data.pickupPointId },
      });
      if (!own || !own.isActive) {
        return { error: "Этот пункт выдачи недоступен." };
      }
      pickupPoint = {
        id: own.id,
        address: own.address,
        source: own.source as "OWN" | "CDEK" | "BOXBERRY",
        externalCode: own.externalCode,
      };
    }
  }

  // For COURIER/POST require a real street address.
  if (
    (data.deliveryMethod === "COURIER" || data.deliveryMethod === "POST") &&
    !data.street
  ) {
    return { error: "Введите адрес доставки." };
  }
  if (data.deliveryMethod === "POST" && !data.postalCode) {
    return { error: "Для Почты России нужен почтовый индекс." };
  }

  // Real tariff calc — server-side, can't be tampered with client-side.
  const deliveryCost = await calculateDeliveryCostKopecks({
    method: data.deliveryMethod,
    city,
    subtotalKopecks: subtotal,
    weightGrams: totalWeight,
    postalCode: data.postalCode,
    pickupPoint,
  });

  const year = new Date().getFullYear();

  type OrderTxResult =
    | { ok: true; orderId: string; number: string }
    | { ok: false; reason: "out_of_stock"; productName: string }
    | { ok: false; reason: "coupon_invalid"; message: string };

  // Atomic checkout: stock check+decrement, counter increment, address & order
  // creation all in one transaction. If any line is short on stock the whole
  // operation rolls back so we never get a half-created order.
  const result = await db.$transaction<OrderTxResult>(async (tx) => {
    for (const line of resolvedLines) {
      const updated = await tx.productVariant.updateMany({
        where: { id: line.variantId, stock: { gte: line.quantity } },
        data: { stock: { decrement: line.quantity } },
      });
      if (updated.count === 0) {
        return {
          ok: false as const,
          reason: "out_of_stock" as const,
          productName: line.productName,
        };
      }
    }

    // Coupon redemption — happens inside the transaction so two parallel
    // checkouts can never push `usageCount` past `usageLimit`. The check is
    // an atomic compare-and-swap via `updateMany` with a usage-limit
    // predicate; if no rows match, we know somebody beat us to it and the
    // transaction rolls back the stock decrement above.
    let discount = 0;
    let couponId: string | null = null;
    if (data.couponCode) {
      const coupon = await tx.coupon.findUnique({
        where: { code: data.couponCode },
      });
      const now = new Date();
      const invalid =
        !coupon ||
        !coupon.isActive ||
        (coupon.validFrom && coupon.validFrom > now) ||
        (coupon.validTo && coupon.validTo < now) ||
        subtotal < coupon.minOrderTotal;
      if (invalid) {
        return {
          ok: false as const,
          reason: "coupon_invalid" as const,
          message: "Промокод недействителен или не прошёл условия. Уберите его и оформите заказ.",
        };
      }
      // Per-user limit check.
      if (coupon.perUserLimit !== null && coupon.perUserLimit !== undefined) {
        const usedByUser = await tx.order.count({
          where: { userId: session.user!.id, couponId: coupon.id },
        });
        if (usedByUser >= coupon.perUserLimit) {
          return {
            ok: false as const,
            reason: "coupon_invalid" as const,
            message: "Вы уже использовали этот промокод максимально допустимое число раз.",
          };
        }
      }
      // Atomic global usage-limit increment. Only adds the count-comparison
      // when a limit is actually set — passing Number.MAX_SAFE_INTEGER as a
      // sentinel overflows Postgres Int4 (P2020 ValueOutOfRange).
      const incrementResult = await tx.coupon.updateMany({
        where: {
          id: coupon.id,
          isActive: true,
          ...(coupon.usageLimit !== null && {
            usageCount: { lt: coupon.usageLimit },
          }),
        },
        data: { usageCount: { increment: 1 } },
      });
      if (incrementResult.count === 0) {
        return {
          ok: false as const,
          reason: "coupon_invalid" as const,
          message: "Промокод исчерпан другим заказом, попробуйте без него.",
        };
      }
      discount =
        coupon.type === "PERCENT"
          ? Math.min(
              Math.round((subtotal * coupon.value) / 100),
              coupon.maxDiscount ?? Number.MAX_SAFE_INTEGER
            )
          : coupon.value;
      discount = Math.min(discount, subtotal);
      couponId = coupon.id;
    }

    const total = subtotal - discount + deliveryCost;

    // Self-heal the per-year counter against existing Order rows. Reseeds
    // and dev-time DB resets can leave the OrderCounter row missing or
    // stuck at 0 while real orders with higher numbers still exist —
    // re-using "VA-2026-00001" then trips the unique constraint (P2002).
    // First call for a year scans MAX existing number; subsequent calls
    // just increment.
    const existingCounter = await tx.orderCounter.findUnique({
      where: { year },
    });
    let counter;
    if (!existingCounter) {
      const lastOrder = await tx.order.findFirst({
        where: { number: { startsWith: `VA-${year}-` } },
        orderBy: { number: "desc" },
        select: { number: true },
      });
      const lastNum = lastOrder
        ? Number(lastOrder.number.slice(`VA-${year}-`.length)) || 0
        : 0;
      counter = await tx.orderCounter.create({
        data: { year, lastNumber: lastNum + 1 },
      });
    } else {
      counter = await tx.orderCounter.update({
        where: { year },
        data: { lastNumber: { increment: 1 } },
      });
      // Belt-and-suspenders for legacy data where a counter exists but
      // some orders ahead of it survived a dev reset. If the candidate
      // number already exists, fast-forward past the highest extant
      // number and use that.
      const candidate = `VA-${year}-${String(counter.lastNumber).padStart(5, "0")}`;
      const collision = await tx.order.findUnique({
        where: { number: candidate },
        select: { id: true },
      });
      if (collision) {
        const lastOrder = await tx.order.findFirst({
          where: { number: { startsWith: `VA-${year}-` } },
          orderBy: { number: "desc" },
          select: { number: true },
        });
        const lastNum = lastOrder
          ? Number(lastOrder.number.slice(`VA-${year}-`.length)) || 0
          : 0;
        counter = await tx.orderCounter.update({
          where: { year },
          data: { lastNumber: lastNum + 1 },
        });
      }
    }
    const number = `VA-${year}-${String(counter.lastNumber).padStart(5, "0")}`;

    const isPickupMethod =
      data.deliveryMethod === "PICKUP" ||
      data.deliveryMethod === "CDEK" ||
      data.deliveryMethod === "BOXBERRY";

    // Address book best-practice (matches Wildberries / Ozon / Yandex Market):
    //   * Pickup orders don't pollute the user's address book — pickup point
    //     details snapshot directly on `Order.pickupPointAddress`.
    //   * Courier orders dedupe by (userId, cityId, street, house, apartment,
    //     postalCode) — repeating the same address re-uses the existing row
    //     instead of cluttering /account/addresses with copies.
    //   * First courier address gets `isDefault=true` so it pre-fills next time.
    let shippingAddressId: string | null = null;
    if (!isPickupMethod) {
      const street = (data.street || "—").trim();
      const house = data.house?.trim() || null;
      const apartment = data.apartment?.trim() || null;
      const postalCode = data.postalCode?.trim() || null;
      const existing = await tx.address.findFirst({
        where: {
          userId: session.user!.id,
          cityId: city.id,
          street,
          house,
          apartment,
          postalCode,
        },
        select: { id: true },
      });
      if (existing) {
        shippingAddressId = existing.id;
      } else {
        const otherCount = await tx.address.count({
          where: { userId: session.user!.id },
        });
        const created = await tx.address.create({
          data: {
            userId: session.user!.id,
            fullName: data.fullName,
            phone: data.phone,
            countryCode: data.countryCode,
            cityId: city.id,
            cityName: data.cityName,
            region: data.region,
            street,
            house: house ?? undefined,
            apartment: apartment ?? undefined,
            postalCode: postalCode ?? undefined,
            comment: data.comment,
            isDefault: otherCount === 0,
          },
        });
        shippingAddressId = created.id;
      }
    }

    // Persist the OWN pickup point id directly. CDEK/BOXBERRY-sourced ids
    // are synthesised in the API layer and may not exist in our table; for
    // those we keep `pickupPointAddress` as a snapshot.
    const ownPickupPointId =
      pickupPoint && pickupPoint.source === "OWN" ? pickupPoint.id : null;

    const courierLabel: string | null = isPickupMethod
      ? pickupPoint?.source === "CDEK"
        ? "CDEK"
        : pickupPoint?.source === "BOXBERRY"
          ? "BOXBERRY"
          : "OWN"
      : data.deliveryMethod === "COURIER"
        ? "OWN"
        : data.deliveryMethod === "POST"
          ? "POST"
          : null;

    // Cash-on-delivery: CDEK collects payment from the recipient at the PVZ.
    // Snapshot the amount (kopecks) so the admin invoice and CDEK API both
    // see the same number even after follow-up totals changes.
    const codAmount =
      data.paymentMethod === "CASH" && data.deliveryMethod === "CDEK"
        ? total
        : null;

    const created = await tx.order.create({
      data: {
        number,
        userId: session.user!.id,
        status: "PENDING",
        paymentMethod: data.paymentMethod,
        paymentStatus: "pending",
        deliveryMethod: data.deliveryMethod,
        deliveryCost,
        courier: courierLabel ?? undefined,
        shippingAddressId: shippingAddressId ?? undefined,
        cityId: city.id,
        pickupPointId: ownPickupPointId ?? undefined,
        pickupPointAddress: pickupPoint?.address ?? undefined,
        subtotal,
        discount,
        couponId: couponId ?? undefined,
        total,
        currency: "RUB",
        customerNote: data.comment,
        guestEmail: data.email,
        guestPhone: data.phone,
        // B2B-снимок (заполнены только при isLegalEntity + TRANSFER).
        isLegalEntity: data.isLegalEntity,
        legalName: data.legalName,
        legalInn: data.legalInn,
        legalKpp: data.legalKpp,
        legalAddress: data.legalAddress,
        legalBankName: data.legalBankName,
        legalBankAccount: data.legalBankAccount,
        legalBankBik: data.legalBankBik,
        codAmount,
        items: { create: resolvedLines.map(({ weightGrams: _w, ...rest }) => rest) },
        history: {
          create: {
            status: "PENDING",
            comment: "Заказ создан клиентом",
            changedBy: session.user!.id,
          },
        },
      },
    });
    return { ok: true as const, orderId: created.id, number };
  });

  if (!result.ok) {
    if (result.reason === "out_of_stock") {
      return {
        error: `«${result.productName}» — на складе закончилось, пока вы оформляли заказ. Уберите товар или уменьшите количество.`,
      };
    }
    return { error: result.message };
  }

  const order = await db.order.findUniqueOrThrow({
    where: { id: result.orderId },
    include: { items: true },
  });

  // Async — don't block redirect on email delivery (Resend takes ~300ms).
  void sendOrderConfirmation(data.email, {
    number: order.number,
    total: order.total,
    items: order.items.map((it) => ({
      productName: it.productName,
      quantity: it.quantity,
      unitPrice: it.unitPrice,
      totalPrice: it.totalPrice,
    })),
    recipientName: data.fullName,
    isLegalEntity: order.isLegalEntity,
    codAmount: order.codAmount,
  });
  void createNotification({
    userId: session.user.id,
    type: "ORDER",
    title: "Заказ принят",
    body: `Заказ ${order.number} оформлен. Мы пришлём уведомление при изменении статуса.`,
    link: `/account/orders/${order.number}`,
  });

  // Real-time push to every admin/staff currently looking at /admin/*
  // (cross-page listener picks this up and chimes).
  void publish(ADMIN_CHANNEL, {
    type: "order.created",
    order: {
      id: order.id,
      number: order.number,
      total: order.total,
      customerName: data.fullName,
      city: city.name,
    },
  });

  if (data.paymentMethod === "YOOKASSA" || data.paymentMethod === "CARD") {
    const payment = await createPayment({
      orderId: order.id,
      orderNumber: order.number,
      amount: order.total,
      currency: "RUB",
      description: `Заказ ${order.number} — Воронцова Агро`,
      // Direct YooKassa returnUrl to /checkout/success so the client-side
      // <CartCleanup /> wipes the cart store. Going straight to the order
      // page (as before) bypassed cleanup — user came back to /cart still
      // full of the items they just paid for.
      returnUrl: `${SITE.url}/checkout/success?orderId=${order.id}`,
      customerEmail: data.email,
      customerPhone: data.phone,
    });

    await db.order.update({
      where: { id: order.id },
      data: { paymentId: payment.paymentId },
    });

    if (payment.status === "test_mock") {
      // Test mode: mark as paid immediately for demo flow.
      await db.order.update({
        where: { id: order.id },
        data: {
          paymentStatus: "paid",
          status: "PROCESSING",
          paidAt: new Date(),
          history: {
            create: {
              status: "PAID",
              comment: "Оплата (тестовый режим — без реального ЮKassa)",
            },
          },
        },
      });
      redirect(`/checkout/success?orderId=${order.id}`);
    }
    redirect(payment.confirmationUrl);
  }

  redirect(`/checkout/success?orderId=${order.id}`);
}
